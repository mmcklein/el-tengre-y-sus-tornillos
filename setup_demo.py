#!/usr/bin/env python3
"""Carga opcional de la demo en una instalación nueva; no sobrescribe registros."""
import json
import secrets
from pathlib import Path
import server

ACCOUNTS = [
    ('admin_prueba', 'TengreDemo2026!', 'admin'),
    ('consulta_prueba', 'ConsultaDemo2026!', 'reader'),
    ('caja_prueba', 'CajaDemo2026!', 'cashier'),
    ('especialista_prueba', 'BodegaDemo2026!', 'specialist'),
    ('supervisor_prueba', 'SupervisorDemo2026!', 'supervisor'),
]

def setup():
    data = json.loads((Path(__file__).parent / 'demo-data.json').read_text())['data']
    server.init()
    with server.connect() as c:
        c.execute('BEGIN IMMEDIATE')
        row = c.execute('SELECT body FROM state WHERE id=1').fetchone()
        if row and any(isinstance(v, list) and v for v in json.loads(row[0]).values()):
            raise SystemExit('La base contiene registros. Usa una instalación nueva; no se modificó nada.')
        for name, password, role in ACCOUNTS:
            if c.execute('SELECT 1 FROM users WHERE name=?', (name,)).fetchone():
                raise SystemExit('Ya existe la cuenta '+name+'. No se modificó nada.')
        for name, password, role in ACCOUNTS:
            salt = secrets.token_hex(16)
            c.execute('INSERT INTO users(name,salt,hash,role) VALUES(?,?,?,?)', (name,salt,server.password_hash(password,salt),role))
        revision = c.execute('SELECT revision FROM state WHERE id=1').fetchone()
        c.execute('INSERT OR REPLACE INTO state VALUES(1,?,?)', (revision[0]+1 if revision else 1,json.dumps(data)))
    print('Demo cargada. Ejecuta python3 server.py. Cuentas públicas de prueba:')
    for name, password, role in ACCOUNTS:
        print(f'{name} / {password} ({role})')

if __name__ == '__main__':
    setup()
