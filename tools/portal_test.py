import os,subprocess,tempfile,pathlib,time,http.client,json,shutil,secrets,socket
p=pathlib.Path
with tempfile.TemporaryDirectory() as temp:
 root=p(temp)/'www'/'test'
 root.mkdir(parents=True)
 for f in ['index.html','expo.html']:(root/f).touch()
 password=subprocess.check_output(['php','backend/install.php',str(root)],text=True).splitlines()[0].split()[-1]
 conf=p(temp)/'.berger-portal'/'config.php'
 conf.write_text(conf.read_text().replace("'operator' => ''","'operator' => 'TEST'").replace("'policy' => ''","'policy' => 'https://berger-global.com/policy'"))
 with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
 server=subprocess.Popen(['php','-S','127.0.0.1:'+str(port),'-t',str(root)],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 try:
  time.sleep(.6)
  cookies={}
  def go(actor,op,status=200,**data):
   c=http.client.HTTPConnection('127.0.0.1',port,timeout=6)
   c.request('POST','/berger-api.php?action='+op,json.dumps(data),{'Content-Type':'application/json','X-Berger-App':'1','Cookie':cookies.get(actor,''),'Origin':'https://berger-global.com'})
   r=c.getresponse();b=r.read()
   if r.getheader('Set-Cookie'):cookies[actor]=r.getheader('Set-Cookie').split(';')[0]
   assert r.status==status,(op,r.status,b[:140])
   return json.loads(b)
  go('guest','dashboard',401)
  for n in ('alpha','bravo'):go(n,'register',login=n,password='syntheticPassword1',company=n,consent=True)
  c=go('alpha','save',title='sample',description='robot')['id']
  go('bravo','save',403,card=c,title='x',description='y')
  go('admin','login',login='admin',password=password)
  go('bravo','moderate',403,card=c,**{'state':'published'})
  go('admin','moderate',card=c,state='published')
  assert go('guest','state')['cards'][0]['title']=='sample'
  go('guest','view',card=c);go('guest','view',card=c)
  lead=dict(ref=secrets.token_hex(16),topic='demo',card=c,person='TEST',contact='test@example.invalid',consent=True)
  assert go('guest','lead',**lead)==go('guest','lead',**lead)
  assert go('bravo','dashboard')['cards']==[]
  dash=go('alpha','dashboard')
  assert dash['cards'][0]['views']==1 and dash['cards'][0]['requests']==1 and dash['leads']==[]
  assert len(go('admin','dashboard')['leads'])==1
  go('alpha','order',503,id=secrets.token_hex(16),plan=1,months=3)
  go('alpha','logout');go('alpha','dashboard',401)
  print('Portal: isolation, moderation, telemetry, deduplication, billing off and logout OK')
 finally:server.terminate();server.wait()
