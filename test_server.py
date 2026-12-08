import importlib.util, tempfile, threading, unittest, urllib.request, urllib.error, http.cookiejar, json
from pathlib import Path
spec=importlib.util.spec_from_file_location('appserver',Path(__file__).with_name('server.py')); server=importlib.util.module_from_spec(spec);spec.loader.exec_module(server)
class ServerTest(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();server.DATA=Path(self.tmp.name);server.init();self.http=server.ThreadingHTTPServer(('127.0.0.1',0),server.Handler);self.thread=threading.Thread(target=self.http.serve_forever,daemon=True);self.thread.start();self.base='http://127.0.0.1:'+str(self.http.server_port);self.client=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
 def tearDown(self):self.http.shutdown();self.http.server_close();self.thread.join();self.tmp.cleanup()
 def req(self,path,data=None,client=None,header=True):
  req=urllib.request.Request(self.base+path,data=json.dumps(data).encode() if data is not None else None,headers={'X-Tengre':'1','Content-Type':'application/json'} if header else {})
  try:
   with (client or self.client).open(req) as r:return r.status,json.loads(r.read())
  except urllib.error.HTTPError as e:
   code=e.code;e.close();return code,{}
 def test_auth_transactions_and_roles(self):
  self.assertEqual(self.req('/api/state')[0],401)
  self.assertEqual(self.req('/api/setup',{'name':'owner','password':'test-password-123'},header=False)[0],403)
  self.assertEqual(self.req('/api/setup',{'name':'owner','password':'test-password-123'})[0],200)
  state={k:[] for k in ['products','sales','movements','closures','audit']}
  self.assertEqual(self.req('/api/state',{'revision':0,'data':state})[0],200)
  self.assertEqual(self.req('/api/state',{'revision':0,'data':state})[0],409)
  self.assertEqual(self.req('/api/state')[1]['revision'],1)
  self.assertEqual(self.req('/api/state',{'revision':1,'data':state})[0],200)
  with server.connect() as c:self.assertEqual(c.execute('SELECT count(*) FROM history').fetchone()[0],1)
  self.assertEqual(self.req('/api/users',{'name':'reader','password':'reader-password-123','role':'reader'})[0],200)
  reader=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
  self.assertEqual(self.req('/api/login',{'name':'reader','password':'reader-password-123'},reader)[0],200)
  self.assertEqual(self.req('/api/state',client=reader)[0],200)
  self.assertEqual(self.req('/api/state',{'revision':2,'data':state},reader)[0],403)
  self.assertEqual(self.req('/data/tengre.sqlite3')[0],404)
  self.assertEqual(self.req('/api/logout',{})[0],200)
  self.assertEqual(self.req('/api/state')[0],401)
class PermissionTest(unittest.TestCase):
 def test_roles_and_daily_lock(self):
  import copy
  base={k:[] for k in ['products','sales','movements','closures','audit','cashSessions']}
  product={'id':'p','sku':'P','stock':10,'avg':1}
  base['products']=[product]
  changed=copy.deepcopy(base);changed['products'][0]['sku']='HACK'
  with self.assertRaises(ValueError):server.validate_access('cashier',base,changed)
  server.validate_access('specialist',base,changed)
  changed=copy.deepcopy(base);changed['settings']={'name':'New'}
  with self.assertRaises(ValueError):server.validate_access('supervisor',base,changed)
  day=server.datetime.now(server.ZoneInfo('America/Lima')).date().isoformat()
  closed=copy.deepcopy(base);closed['closures']=[{'id':'c','day':day}]
  with self.assertRaises(ValueError):server.validate_access('cashier',base,closed)
  server.validate_access('specialist',base,closed)
  changed=copy.deepcopy(closed);changed['sales']=[{'id':'v'}]
  with self.assertRaises(ValueError):server.validate_access('admin',closed,changed)
  reopened=copy.deepcopy(closed);reopened['closures'][0]['reopenedAt']='now'
  with self.assertRaises(ValueError):server.validate_access('specialist',closed,reopened)
  server.validate_access('supervisor',closed,reopened)
  active=copy.deepcopy(base);active['cashSessions']=[{'id':'s'}]
  attempted=copy.deepcopy(active);attempted['closures']=closed['closures']
  with self.assertRaises(ValueError):server.validate_access('admin',active,attempted)

class ContactTest(unittest.TestCase):
 def test_peruvian_contact_formats(self):
  def data(doc,phone,kind='DNI'):
   return {'customers':[{'id':'c','document':doc,'documentType':kind,'phone':phone}]}
  server.validate_contacts({},data('12345678','+51 987654321'))
  server.validate_contacts({},data('20123456789','987654321','RUC'))
  for doc,phone,kind in [('123','987654321','DNI'),('12345678','+91987654321','DNI'),('12345678','887654321','DNI'),('12345678','','RUC')]:
   with self.assertRaises(ValueError):server.validate_contacts({},data(doc,phone,kind))

if __name__=='__main__':unittest.main()
