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
 finally:server.terminate();server.wait(timeout=10)
