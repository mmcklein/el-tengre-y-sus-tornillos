#!/usr/bin/env python3
"""Servidor local de El Tengre. Solo biblioteca estándar de Python."""
from datetime import datetime
from zoneinfo import ZoneInfo
from contextlib import contextmanager
import re
import argparse, hashlib, hmac, json, secrets, sqlite3, time
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from http.cookies import SimpleCookie
ROOT = Path(__file__).resolve().parent
DATA = ROOT / 'data'

@contextmanager
def connect():
    c = sqlite3.connect(DATA / 'tengre.sqlite3', timeout=10)
    c.execute('PRAGMA journal_mode=WAL')
    try:
        with c:
            yield c
    finally:
        c.close()

def password_hash(password, salt):
    return hashlib.pbkdf2_hmac('sha256', password.encode(), bytes.fromhex(salt), 310000).hex()

def init():
    DATA.mkdir(mode=0o700, exist_ok=True)
    with connect() as c:
        c.executescript('CREATE TABLE IF NOT EXISTS users (name TEXT PRIMARY KEY, salt TEXT, hash TEXT, role TEXT NOT NULL DEFAULT "admin"); CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, username TEXT, expires REAL); CREATE TABLE IF NOT EXISTS state(id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER, body TEXT); CREATE TABLE IF NOT EXISTS history(revision INTEGER PRIMARY KEY, date REAL, actor TEXT, body TEXT);')

ROLES = {'admin', 'supervisor', 'specialist', 'cashier', 'reader'}

def validate_contacts(old, new):
    for collection in ('customers','suppliers'):
        previous={p['id']:p for p in old.get(collection,[])}
        for party in new.get(collection,[]):
            if party==previous.get(party.get('id')): continue
            doc=str(party.get('document','')).strip()
            kind=party.get('documentType') or ('RUC' if len(doc)==11 else 'DNI')
            if kind not in ('DNI','RUC'): raise ValueError('Selecciona DNI o RUC.')
            if doc and not re.fullmatch(r'[0-9]{11}' if kind=='RUC' else r'[0-9]{8}',doc):
                raise ValueError('DNI debe tener 8 dígitos y RUC 11, sin letras.')
            phone=re.sub(r'[ ()-]','',str(party.get('phone','')).strip())
            if phone and not re.fullmatch(r'(?:\+51)?9[0-9]{8}',phone):
                raise ValueError('Celular peruano inválido: +51 y 9 dígitos que empiecen con 9.')

def validate_access(role, old, new):
    changed={k for k in old.keys() | new.keys() if old.get(k, []) != new.get(k, [])}
    allowed={
        'cashier': {'sales','products','movements','customers','quotes','cashSessions','cashMoves','audit'},
        'specialist': {'products','movements','suppliers','purchases','closures','audit'},
        'supervisor': set(old) | set(new) - {'settings'},
        'admin': set(old) | set(new),
        'reader': set(),
    }[role]
    if role=='supervisor': allowed.discard('settings')
    if changed-allowed: raise ValueError('Tu rol no permite modificar: '+', '.join(sorted(changed-allowed)))
    if role=='cashier' and 'products' in changed:
        # El cajero descuenta stock por ventas; no edita el catálogo ni el costo.
        before={p['id']:p for p in old.get('products',[])}
        after={p['id']:p for p in new.get('products',[])}
        if before.keys()!=after.keys(): raise ValueError('El cajero no puede crear o eliminar productos.')
        for pid,p in before.items():
            if {k:v for k,v in p.items() if k!='stock'} != {k:v for k,v in after[pid].items() if k!='stock'}:
                raise ValueError('El cajero no puede editar el catálogo.')
            if after[pid]['stock']>p['stock']: raise ValueError('El cajero no puede aumentar stock.')
    if role=='cashier' and 'movements' in changed:
        previous=old.get('movements',[]); current=new.get('movements',[])
        if current[:len(previous)]!=previous or any(m.get('kind')!='VENTA' for m in current[len(previous):]):
            raise ValueError('El cajero solo puede agregar movimientos de venta.')
    if role=='specialist' and 'purchases' in changed:
        before={p['id']:p for p in old.get('purchases',[])}
        for p in new.get('purchases',[]):
            if p.get('payments',[])!=before.get(p['id'],{}).get('payments',[]):
                raise ValueError('Los pagos a proveedores corresponden al supervisor o administrador.')
    if role=='cashier' and 'sales' in changed:
        previous=old.get('sales',[]); current=new.get('sales',[])
        if len(current)<len(previous): raise ValueError('No puedes borrar ventas.')
        for i,sale in enumerate(previous):
            edited=current[i]
            for k,v in sale.items():
                if k not in {'payments','delivery','deliveries','items'} and edited.get(k)!=v:
                    raise ValueError('No puedes modificar una venta registrada.')
            if len(sale.get('items',[]))!=len(edited.get('items',[])): raise ValueError('No puedes modificar líneas registradas.')
            for a,b in zip(sale.get('items',[]),edited.get('items',[])):
                if {k:v for k,v in a.items() if k!='delivered'}!={k:v for k,v in b.items() if k!='delivered'}:
                    raise ValueError('Solo puedes registrar entregas sobre una venta existente.')
    today=datetime.now(ZoneInfo('America/Lima')).date().isoformat()
    closed=next((c for c in old.get('closures',[]) if c.get('day')==today and not c.get('reopenedAt')),None)
    if closed and changed-{'closures','audit'}:
        raise ValueError('El día está cerrado. Un supervisor o administrador debe reabrirlo.')
    if 'closures' in changed:
        previous=old.get('closures',[]); current=new.get('closures',[])
        if len(current)<len(previous): raise ValueError('No se pueden eliminar cierres.')
        for i,c in enumerate(previous):
            if c!=current[i]:
                reopening=not c.get('reopenedAt') and current[i].get('reopenedAt')
                if not reopening or role not in {'admin','supervisor'}:
                    raise ValueError('Solo supervisor o administrador pueden reabrir el día.')
                if any(current[i].get(k)!=v for k,v in c.items()):
                    raise ValueError('No se puede modificar el resumen histórico del cierre.')
        for c in current[len(previous):]:
            if role not in {'admin','supervisor','specialist'}: raise ValueError('No puedes aprobar el cierre diario.')
            if c.get('day')!=today or closed: raise ValueError('Cierre diario inválido o duplicado.')
            if any(not sh.get('closed') for sh in new.get('cashSessions',[])): raise ValueError('Cierra todos los turnos antes del cierre diario.')
            if changed-{'closures','audit'}: raise ValueError('El cierre debe guardarse separado de otras operaciones.')

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw): super().__init__(*a, directory=str(ROOT), **kw)
    def log_message(self, fmt, *args): pass
    def end_headers(self):
        if not self.path.startswith("/api/"):
            self.send_header("Cache-Control", "no-store")
        super().end_headers()
    def reply(self, code, body, cookie=None):
        payload=json.dumps(body).encode()
        self.send_response(code); self.send_header('Content-Type','application/json; charset=utf-8'); self.send_header('Cache-Control','no-store'); self.send_header('Content-Length',str(len(payload)))
        if cookie: self.send_header('Set-Cookie',cookie)
        self.end_headers(); self.wfile.write(payload)
    def user(self):
        ck=SimpleCookie(self.headers.get('Cookie','')); token=ck.get('session')
        if not token: return None
        with connect() as c:
            row=c.execute('SELECT username FROM sessions WHERE token=? AND expires>?',(hashlib.sha256(token.value.encode()).hexdigest(),time.time())).fetchone()
        return row[0] if row else None
    def do_GET(self):
        if self.headers.get('Host','').split(':')[0] not in ('127.0.0.1','localhost'): return self.reply(403,{'error':'Host no permitido.'})
        if self.path=='/api/users':
            if not self.user(): return self.reply(401,{'error':'Inicia sesión.'})
            with connect() as c: rows=c.execute('SELECT name,role FROM users').fetchall()
            return self.reply(200,{'users':[{'name':r[0],'role':r[1]} for r in rows]})
        if self.path=='/api/session':
            with connect() as c: setup=not c.execute('SELECT 1 FROM users LIMIT 1').fetchone()
            user=self.user()
            with connect() as c: row=c.execute('SELECT role FROM users WHERE name=?',(user,)).fetchone()
            return self.reply(200,{'user':user,'setup':setup,'role':row[0] if row else None})
        if self.path=='/api/state':
            if not self.user(): return self.reply(401,{'error':'Inicia sesión.'})
            with connect() as c: row=c.execute('SELECT revision,body FROM state WHERE id=1').fetchone()
            return self.reply(200,{'revision':row[0] if row else 0,'data':json.loads(row[1]) if row else None})
        if self.path.split('?')[0] not in ['/', '/index.html','/app.js','/business.js','/bootstrap.js','/styles.css']:
            return self.send_error(404)
        super().do_GET()
    def do_POST(self):
        if self.headers.get('Host','').split(':')[0] not in ('127.0.0.1','localhost'): return self.reply(403,{'error':'Host no permitido.'})
        # Custom header plus same-origin fetch prevents cross-origin form requests.
        if self.headers.get('X-Tengre')!='1': return self.reply(403,{'error':'Solicitud no permitida.'})
        try:
            length=int(self.headers.get('Content-Length','0'))
            if length>10_000_000: return self.reply(413,{'error':'Datos demasiado grandes.'})
            data=json.loads(self.rfile.read(length))
            if self.path in ['/api/setup','/api/login']:
                name=str(data.get('name','')).strip(); password=str(data.get('password',''))
                with connect() as c:
                    c.execute('BEGIN IMMEDIATE')
                    if self.path=='/api/setup':
                        if c.execute('SELECT 1 FROM users LIMIT 1').fetchone(): return self.reply(409,{'error':'La cuenta ya está configurada.'})
                        if not name or len(password)<12: return self.reply(400,{'error':'Usuario obligatorio y contraseña de al menos 12 caracteres.'})
                        salt=secrets.token_hex(16); c.execute('INSERT INTO users(name,salt,hash) VALUES(?,?,?)',(name,salt,password_hash(password,salt)))
                    row=c.execute('SELECT salt,hash FROM users WHERE name=?',(name,)).fetchone()
                    if not row or not hmac.compare_digest(row[1],password_hash(password,row[0])):
                        return self.reply(401,{'error':'Usuario o contraseña incorrectos.'})
                    token=secrets.token_urlsafe(32)
                    c.execute('DELETE FROM sessions WHERE expires<?',(time.time(),))
                    c.execute('INSERT INTO sessions VALUES(?,?,?)',(hashlib.sha256(token.encode()).hexdigest(),name,time.time()+8*3600))
                return self.reply(200,{'user':name},f'session={token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800')
            actor=self.user()
            if not actor: return self.reply(401,{'error':'La sesión venció. Inicia sesión de nuevo.'})
            if self.path=='/api/logout':
                ck=SimpleCookie(self.headers.get('Cookie',''))
                with connect() as c: c.execute('DELETE FROM sessions WHERE token=?',(hashlib.sha256(ck['session'].value.encode()).hexdigest(),))
                return self.reply(200,{},'session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0')
            with connect() as c: user_role=c.execute('SELECT role FROM users WHERE name=?',(actor,)).fetchone()[0]
            if user_role=='reader': return self.reply(403,{'error':'Tu cuenta es de consulta; no puede modificar datos.'})
            if self.path=='/api/users':
                if user_role!='admin': return self.reply(403,{'error':'Solo el administrador crea usuarios.'})
                name=str(data.get('name','')).strip(); password=str(data.get('password','')); role=data.get('role')
                if not name or len(password)<12 or role not in ROLES: return self.reply(400,{'error':'Usuario, contraseña de 12 caracteres y rol válido obligatorios.'})
                salt=secrets.token_hex(16)
                with connect() as c:
                    if c.execute('SELECT 1 FROM users WHERE name=?',(name,)).fetchone(): return self.reply(409,{'error':'Ese usuario ya existe.'})
                    c.execute('INSERT INTO users VALUES(?,?,?,?)',(name,salt,password_hash(password,salt),role))
                return self.reply(200,{'ok':True})
            if self.path!='/api/state': return self.reply(404,{'error':'Ruta desconocida.'})
            body=data.get('data'); revision=data.get('revision')
            if not isinstance(body,dict) or any(not isinstance(body.get(k),list) for k in ['products','sales','movements','closures','audit']):
                return self.reply(400,{'error':'Estructura de datos inválida.'})
            for p in body['products']:
                if not isinstance(p.get('stock'),(int,float)) or p['stock']<0: return self.reply(400,{'error':'Stock inválido.'})
            serialized=json.dumps(body,allow_nan=False)
            with connect() as c:
                c.execute('BEGIN IMMEDIATE')
                row=c.execute('SELECT revision,body FROM state WHERE id=1').fetchone(); actual=row[0] if row else 0
                if revision!=actual: return self.reply(409,{'error':'Otra ventana guardó cambios. Recarga para trabajar con los datos actuales.'})
                try:
                    old=json.loads(row[1]) if row else {}
                    validate_access(user_role,old,body)
                    validate_contacts(old,body)
                except ValueError as e: return self.reply(403,{'error':str(e)})
                if row: c.execute('INSERT OR REPLACE INTO history VALUES(?,?,?,?)',(actual,time.time(),actor,row[1]))
                c.execute('INSERT OR REPLACE INTO state VALUES(1,?,?)',(actual+1,serialized))
                c.execute('DELETE FROM history WHERE revision < ?',(actual-99,))
            return self.reply(200,{'revision':actual+1})
        except (ValueError,TypeError,KeyError): self.reply(400,{'error':'Solicitud inválida.'})
        except Exception: self.reply(500,{'error':'No se pudo guardar. La operación no fue confirmada.'})

if __name__=='__main__':
    parser=argparse.ArgumentParser(); parser.add_argument('--port',type=int,default=8000); args=parser.parse_args()
    init(); print(f'El Tengre: http://127.0.0.1:{args.port}',flush=True)
    ThreadingHTTPServer(('127.0.0.1',args.port),Handler).serve_forever()
