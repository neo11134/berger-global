"""Local synthetic HTTP smoke test; never deployed publicly."""
import http.client,json,os,pathlib,socket,subprocess,tempfile,time
src=pathlib.Path(__file__).with_name('market-api.php').resolve()
with tempfile.TemporaryDirectory() as td:
 p=pathlib.Path(td); root=p/'www'; root.mkdir(); state=p/'private'; state.mkdir(mode=0o700)
 cfg=state/'config.php'; pw='Synthetic-Owner-Password-12345'; origin='https://market.invalid'
 subprocess.run(['php','-r', 'file_put_contents($argv[1], "<?php return ".var_export(["enabled"=>true,"mode"=>"owner","origin"=>"https://market.invalid","admin_hash"=>password_hash($argv[2],PASSWORD_DEFAULT),"salt"=>bin2hex(random_bytes(32))],true).";");chmod($argv[1],0600);',str(cfg),pw],check=True)
 (root/'market-api.php').write_bytes(src.read_bytes())
 router=p/'router.php';router.write_text('<?php $_SERVER["HTTPS"]="on";require '+repr(str(root/'market-api.php'))+';')
 with socket.socket() as sock:
  sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
 server=subprocess.Popen(['php','-S',f'127.0.0.1:{port}','-t',str(root),str(router)],env={**os.environ,'BERGER_MARKET_CONFIG':str(cfg)},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 try:
  for _ in range(60):
   try:
    with socket.create_connection(('127.0.0.1',port),timeout=.1):break
   except OSError:time.sleep(.1)
  cookie=''
  def call(action,data=None,status=200,orig=origin,auth=True):
   global cookie
   h={'Content-Type':'application/json','X-Berger-Market':'1','Origin':orig}
   if auth and cookie:h['Cookie']=cookie
   c=http.client.HTTPConnection('127.0.0.1',port,timeout=10);c.request('POST','/market-api.php?action='+action,json.dumps(data or {}),h);r=c.getresponse();b=r.read();assert r.status==status,(action,r.status,b);v=json.loads(b);new=r.getheader('Set-Cookie');c.close()
   if auth and new:cookie=new.split(';',1)[0]
   return v
  r=call('state');assert r['enabled'] and r['owner_only'] and r['profile'] is None and not r['products']
  call('register',{'login':'factory','password':pw,'company':'Synthetic','consent':True},403)
  call('dashboard',status=401)
  call('login',{'login':'admin','password':pw},403,orig='https://wrong.invalid')
  call('login',{'login':'admin','password':'Incorrect-password'},401)
  call('login',{'login':'admin','password':pw});assert call('dashboard')['admin']
  assert not call('dashboard')['items'];assert call('state')['profile']['login']=='admin'
  call('submit',status=403);call('moderate',status=403)
  call('dashboard',status=401,auth=False)
  call('logout');call('dashboard',status=401)
  print('PASS: closed owner pilot; correct login, unauthenticated denial, origin checks, no registration or publication, logout.')
  # Activate ONLY on this isolated synthetic database. Test roles and visibility.
  call('rfq',{},403)
  call('login',{'login':'admin','password':pw});admin_cookie=cookie
  version=call('state')['version'];call('activate',{'version':version},409)
  call('activate',dict(version=version,documents=True,storage=True,notice=True,security=True));assert not call('state')['owner_only']
  cookie=''
  reg=dict(login='factory',password=pw,company='Synthetic Equipment',email='factory@example.invalid',country='Test country',website='https://example.invalid',consent=True,terms=True,version=version)
  call('register',{**reg,'consent':False},400)
  assert call('register',reg)['profile']['supplier_status']=='pending';factory_cookie=cookie
  product=dict(title='Synthetic CNC',cat='cnc',country='Test country',desc='Synthetic product',rights=True,price='',moq='',website='https://example.invalid')
  (state/'categories.json').write_text('["cnc"]')
  call('submit',product,403);call('dashboard');call('moderate',{},403)
  # Separate browser/session for the second company and the administrator.
  cookie='';call('register',{**reg,'login':'factory2','email':'second@example.invalid'});factory2_cookie=cookie
  cookie=admin_cookie;all_sup=call('dashboard')['suppliers'];assert len(all_sup)==2
  factory_id=next(x['id'] for x in all_sup if x['login']=='factory');call('review_supplier',dict(id=factory_id,status='approved'))
  cookie=factory_cookie;assert call('state')['profile']['supplier_status']=='approved';item_id=call('submit',product)['id'];assert not call('state')['products'];assert len(call('dashboard')['items'])==1
  cookie=factory2_cookie;assert not call('dashboard')['items'];call('preview',dict(id=item_id),404);call('moderate',dict(id=item_id,status='published'),403)
  cookie=admin_cookie;assert len(call('dashboard')['items'])==1;call('moderate',dict(id=item_id,status='published'));assert call('state')['products'][0]['title']=='Synthetic CNC'
  cookie='';request=dict(product='Synthetic CNC',details='Synthetic enquiry',company='Synthetic Buyer',email='buyer@example.invalid',country='Test country',consent=True,version=version)
  call('rfq',{**request,'consent':False},400);rfq=call('rfq',request)['id'];assert call('state')['profile'] is None
  call('dashboard',status=401,auth=False);cookie=factory_cookie;assert not call('dashboard')['requests']
  cookie=admin_cookie;assert call('dashboard')['requests'][0]['id']==rfq;call('rfq_status',dict(id=rfq,status='processing'));call('rfq_status',dict(id=rfq,status='closed'));call('purge_rfq',dict(id=rfq));assert not call('dashboard')['requests']
  call('review_supplier',dict(id=factory_id,status='suspended'));assert not call('state')['products'];call('pause');assert call('state')['owner_only'];call('rfq',request,403)
  print('PASS: activation confirmation, separate consent, supplier approval, private dashboard, listing isolation, moderation, enquiry intake, pause.')
 finally:server.terminate();server.wait(timeout=10)
