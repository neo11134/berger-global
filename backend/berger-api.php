<?php
declare(strict_types=1);
ini_set('display_errors','0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
umask(0077);
function reply($data=[],int $status=200){http_response_code($status);echo json_encode($data,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);exit;}
function fail($s,$code=400){reply(['error'=>$s],$code);}
function check($ok,$msg='Проверьте поля',$code=400){if(!$ok)fail($msg,$code);}
function field($name,$limit=200,$required=true){global $in;$v=$in[$name]??'';check(is_string($v));$v=trim($v);check((!$required||$v!=='')&&strlen($v)<=$limit);return $v;}
function q($sql,...$params){global $db;$s=$db->prepare($sql);$s->execute($params);return $s;}
function row($sql,...$p){return q($sql,...$p)->fetch()?:[];}
function allRows($sql,...$p){return q($sql,...$p)->fetchAll();}
function uid(){return bin2hex(random_bytes(16));}
function mustLogin(){global $user;check(!!$user,'Войдите в кабинет',401);}
function mustAdmin(){global $admin;check($admin,'Требуются права администратора',403);}
function payRequest($url,$body=null,$key=''){
 global $cfg;
 check(function_exists('curl_init')&&!empty($cfg['shop'])&&!empty($cfg['secret'])&&!empty($cfg['payments']),'Онлайн-оплата пока не подключена',503);
 $ch=curl_init('https://api.yookassa.ru/v3/payments'.$url);
 curl_setopt_array($ch,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_USERPWD=>$cfg['shop'].':'.$cfg['secret'],CURLOPT_TIMEOUT=>14,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_HTTPHEADER=>['Content-Type: application/json','Idempotence-Key: '.$key]]);
 if($body!==null)curl_setopt($ch,CURLOPT_POSTFIELDS,json_encode($body,JSON_UNESCAPED_UNICODE));
 $raw=curl_exec($ch);$status=curl_getinfo($ch,CURLINFO_RESPONSE_CODE);
 check($raw&&$status===200,'Сервис оплаты временно недоступен. Проверьте заказ позже.',502);
 return json_decode($raw,true,32,JSON_THROW_ON_ERROR);
}
function reconcile($order,$res){
 global $cfg;
 check(!empty($res['id'])&&($res['metadata']['order']??'')===$order['id']&&($res['amount']['currency']??'')==='RUB'&&($res['amount']['value']??'')===$order['amount'].'.00'&&(!$order['remote']||$order['remote']===$res['id'])&&($res['test']??null)===$cfg['test'],'Платёж требует проверки',409);
 $st=$res['status']??'';check(in_array($st,['pending','succeeded','canceled','waiting_for_capture'],true));
 if($st==='succeeded')check(($res['paid']??false)===true,'Не подтверждена оплата');
 q("UPDATE orders SET status=?, remote=? WHERE id=? AND status!='succeeded'",$st,$res['id'],$order['id']);
 return $st;
}
try{
 $dir=dirname(__DIR__,2).'/.berger-portal';
 if(!is_file($dir.'/config.php'))fail('Сервер кабинетов ещё не подключён',503);
 $cfg=require $dir.'/config.php';
 $origin=$cfg['origin'];$action=$_GET['action']??'';
 $webhook=$action==='notify';
 if(!$webhook){
 check(($_SERVER['HTTP_X_BERGER_APP']??'')==='1','Неверный запрос',403);
 check(($_SERVER['HTTP_ORIGIN']??$origin)===$origin,'Запрос с другого сайта',403);
 check(in_array($_SERVER['HTTP_SEC_FETCH_SITE']??'same-origin',['same-origin','none'],true),'Неверный источник',403);
 }
 check($_SERVER['REQUEST_METHOD']==='POST'&&str_starts_with($_SERVER['CONTENT_TYPE']??'','application/json'),'Требуется JSON',405);
 $raw=file_get_contents('php://input',false,null,0,20001);check(strlen($raw)<=20000);
 $in=json_decode($raw,true,10);check(is_array($in));
 $db=new PDO('sqlite:'.$dir.'/portal.sqlite',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_TIMEOUT=>5]);
 $db->exec("CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,login TEXT UNIQUE,pass TEXT,company TEXT,created INTEGER);
 CREATE TABLE IF NOT EXISTS cards(id TEXT PRIMARY KEY,owner TEXT,title TEXT,description TEXT,source TEXT,status TEXT,created INTEGER);
 CREATE TABLE IF NOT EXISTS stats(card TEXT,day TEXT,visits INTEGER,PRIMARY KEY(card,day));
 CREATE TABLE IF NOT EXISTS leads(id TEXT PRIMARY KEY,ref TEXT UNIQUE,card TEXT,buyer TEXT,topic TEXT,details TEXT,person TEXT,contact TEXT,status TEXT,created INTEGER,policy TEXT);
 CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,owner TEXT,plan INTEGER,months INTEGER,translation INTEGER,amount INTEGER,status TEXT,remote TEXT UNIQUE,created INTEGER,UNIQUE(owner,id));
 CREATE TABLE IF NOT EXISTS rate(bucket TEXT PRIMARY KEY,hits INTEGER,expires INTEGER);
 CREATE INDEX IF NOT EXISTS leadtime ON leads(created);CREATE INDEX IF NOT EXISTS ownercards ON cards(owner);");
 $now=time();
 $bucket=hash_hmac('sha256',($_SERVER['REMOTE_ADDR']??'').'|'.$action.'|'.intdiv($now,600),$cfg['salt']);
 q('DELETE FROM rate WHERE expires<?',$now);
 q('INSERT INTO rate VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1',$bucket,$now+610);
 check(row('SELECT hits FROM rate WHERE bucket=?',$bucket)['hits']<=match($action){'login','register'=>15,'lead','order'=>25,default=>300},'Слишком часто. Повторите позже.',429);
 if($webhook){
 $remote=$in['object']['id']??'';check(is_string($remote)&&preg_match('/^[a-zA-Z0-9-]{8,70}$/D',$remote));$o=row('SELECT * FROM orders WHERE remote=?',$remote);check($o,'Заказ не найден',404);
 reconcile($o,payRequest('/'.$remote));reply(['ok'=>true]);
 }
 session_name('BERGERSESSION');ini_set('session.use_strict_mode','1');session_set_cookie_params(['lifetime'=>0,'path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Lax']);session_start();
 if(($_SESSION['until']??0)<$now)$_SESSION=[];
 $user=$_SESSION['user']??'';$admin=$user==='admin';
 $policy=!empty($cfg['operator'])&&!empty($cfg['policy'])&&str_starts_with($cfg['policy'],$origin.'/');
 if($action==='logout'){$_SESSION=[];session_destroy();reply(['ok'=>true]);}
 if($action==='login'||$action==='register'){
 $login=strtolower(field('login',48));$password=field('password',72);
 check(preg_match('/^[a-z0-9_.-]{4,48}$/D',$login)&&strlen($password)>=12,'Логин от 4 символов латиницей, пароль от 12 символов');
 if($action==='register'){
 check($login!=='admin'&&$policy&&($in['consent']??false)===true,'Регистрация недоступна без согласия');
 $id=uid();$written=q('INSERT OR IGNORE INTO users VALUES(?,?,?,?,?)',$id,$login,password_hash($password,PASSWORD_DEFAULT),field('company',250),$now);
 check($written->rowCount()===1,'Логин уже занят',409);
 }else{
 $u=$login==='admin'?['id'=>'admin','pass'=>$cfg['adminHash']]:row('SELECT id,pass FROM users WHERE login=?',$login);
 check(password_verify($password,$u['pass']??$cfg['adminHash'])&&!empty($u),'Неверный логин или пароль',401);$id=$u['id'];
 }
 session_regenerate_id(true);$_SESSION=['user'=>$id,'until'=>$now+43200];reply(['ok'=>true]);
 }
 $card=field('card',40,false);
 if($action==='state'){
 $profile=$admin?['company'=>'BERGER GLOBAL','login'=>'admin']:row('SELECT login,company FROM users WHERE id=?',$user);
 reply(['profile'=>$profile?:null,'admin'=>$admin,'operator'=>$policy?$cfg['operator']:null,'policy'=>$policy?$cfg['policy']:null,'payments'=>!empty($cfg['payments'])&&!empty($cfg['shop'])&&!empty($cfg['secret'])&&function_exists('curl_init'),'test'=>$cfg['test'],'cards'=>allRows("SELECT c.id,c.title,c.description,u.company FROM cards c JOIN users u ON u.id=c.owner WHERE c.status='published' ORDER BY c.created DESC LIMIT 100")]);
 }
 if($action==='view'){
 check(row("SELECT 1 FROM cards WHERE id=? AND status='published'",$card),'Карточка недоступна',404);
 if(($_SESSION['view'][$card]??0)<$now-1800){q('INSERT INTO stats VALUES(?,?,1) ON CONFLICT(card,day) DO UPDATE SET visits=visits+1',$card,gmdate('Y-m-d',$now+10800));$_SESSION['view'][$card]=$now;$_SESSION['until']=$now+43200;}
 reply(['ok'=>true]);}
 if($action==='lead'){
 check($policy&&($in['consent']??false)===true,'Нужно согласие на обработку данных');
 if($card)check(row("SELECT 1 FROM cards WHERE id=? AND status='published'",$card),'Карточка недоступна');
 $ref=field('ref',64);check(preg_match('/^[a-f0-9]{32}$/D',$ref));$id=uid();
 q("INSERT OR IGNORE INTO leads VALUES(?,?,?,?,?,?,?,?,'new',?,?)",$id,$ref,$card,$user,field('topic',420),field('details',6000,false),field('person',200),field('contact',300),$now,$cfg['policy']);
 reply(['id'=>row('SELECT id FROM leads WHERE ref=?',$ref)['id']]);
 }
 mustLogin();
 if($action==='password'){
 check(!$admin);$u=row('SELECT pass FROM users WHERE id=?',$user);check(password_verify(field('old',72),$u['pass']),'Неверный текущий пароль');$p=field('password',72);check(strlen($p)>=12);q('UPDATE users SET pass=? WHERE id=?',password_hash($p,PASSWORD_DEFAULT),$user);session_regenerate_id(true);reply(['ok'=>true]);}
 if($action==='save'){
 check(!$admin);$id=$card?:uid();$source=field('source',1000,false);check(!$source||str_starts_with($source,'https://'),'Ссылка должна начинаться с https://');
 $db->exec('BEGIN IMMEDIATE');
 if($card)check(row('SELECT id FROM cards WHERE id=? AND owner=?',$card,$user),'Нет доступа',403);
 else check(row('SELECT count(*) n FROM cards WHERE owner=?',$user)['n']<15,'Достигнут лимит карточек');
 q("INSERT INTO cards VALUES(?,?,?,?,?,'review',?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,description=excluded.description,source=excluded.source,status='review'",$id,$user,field('title',240),field('description',6000),$source,$now);$db->exec('COMMIT');reply(['id'=>$id]);
 }
 if($action==='moderate'){
 mustAdmin();$st=field('state');check(in_array($st,['published','rejected'],true));
 if($st==='published'){
 $db->exec('BEGIN IMMEDIATE');$c=row('SELECT owner FROM cards WHERE id=?',$card);check($c,'Нет карточки');
 $tier=row("SELECT max(plan) level FROM orders WHERE owner=? AND status='succeeded' AND datetime(created,'unixepoch','+'||months||' months')>datetime('now')",$c['owner'])['level']??0;
 check(row("SELECT count(*) n FROM cards WHERE owner=? AND status='published' AND id<>?",$c['owner'],$card)['n']<[1,5,15][$tier],'Превышен лимит тарифа');
 }
 q('UPDATE cards SET status=? WHERE id=?',$st,$card);if($st==='published')$db->exec('COMMIT');reply(['ok'=>true]);
 }
 if($action==='status'){
 mustAdmin();$st=field('state');check(in_array($st,['new','progress','closed'],true));q('UPDATE leads SET status=? WHERE id=?',$st,field('id'));reply(['ok'=>true]);}
 if($action==='dashboard'){
 $d=gmdate('Y-m-d',$now+10800-29*86400);
 reply(['cards'=>allRows("SELECT c.*,u.company,(SELECT coalesce(sum(visits),0) FROM stats WHERE card=c.id AND day>=?) views,(SELECT count(*) FROM leads WHERE card=c.id AND created>=?) requests FROM cards c JOIN users u ON u.id=c.owner WHERE CAST(? AS INTEGER)=1 OR c.owner=? ORDER BY c.created DESC",$d,strtotime($d.' 00:00:00 +0300'),(int)$admin,$user),
 'leads'=>$admin?allRows('SELECT l.*,u.company FROM leads l LEFT JOIN cards c ON c.id=l.card LEFT JOIN users u ON u.id=c.owner ORDER BY l.created DESC LIMIT 500'):allRows('SELECT id,topic,status,created FROM leads WHERE buyer=? ORDER BY created DESC',$user),
 'orders'=>allRows('SELECT o.*,u.company FROM orders o JOIN users u ON u.id=o.owner WHERE CAST(? AS INTEGER)=1 OR owner=? ORDER BY o.created DESC LIMIT 500',(int)$admin,$user)]);
 }
 if($action==='order'||$action==='refresh'){
 check(!$admin);$id=field('id',32);check(preg_match('/^[a-f0-9]{32}$/D',$id));
 if($action==='order'){
 check(!empty($cfg['payments']),'Оплата отключена',503);
 $plan=$in['plan']??0;$months=$in['months']??0;$eng=(int)(($in['eng']??false)===true);
 check(in_array($plan,[1,2],true)&&in_array($months,[1,3,6,12],true));
 $amount=[0,4900,12900][$plan]*$months+3000*$eng;
 q("INSERT OR IGNORE INTO orders VALUES(?,?,?,?,?,?,'created',NULL,?)",$id,$user,$plan,$months,$eng,$amount,$now);
 }
 $o=row('SELECT * FROM orders WHERE id=? AND owner=?',$id,$user);check($o,'Заказ не найден',404);
 if($o['remote'])$res=payRequest('/'.rawurlencode($o['remote']));
 else{
 check($o['created']>$now-82800,'Нужна ручная проверка заказа');
 $res=payRequest('', ['amount'=>['value'=>$o['amount'].'.00','currency'=>'RUB'],'capture'=>true,'confirmation'=>['type'=>'redirect','return_url'=>$origin.'/?payment='.$id],'description'=>'BERGER GLOBAL • '.($o['plan']==1?'Шоурум':'Премьер').' • '.$o['months'].' мес.','metadata'=>['order'=>$id]],$id);
 }
 $st=reconcile($o,$res);reply(['status'=>$st,'url'=>$res['confirmation']['confirmation_url']??null]);
 }
 fail('Операция не найдена',404);
}catch(Throwable $e){error_log('BERGER portal error '.get_class($e).' line '.$e->getLine());fail('Сервис временно недоступен',500);}
