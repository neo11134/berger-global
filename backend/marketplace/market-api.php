<?php
declare(strict_types=1);
// STAGING source: install on REG.RU only after security and hosting acceptance.
ini_set('display_errors','0');umask(0077);
header('X-Content-Type-Options: nosniff');header('Referrer-Policy: no-referrer');header('Cache-Control: no-store');
function reply(array $v,int $code=200):never{http_response_code($code);header('Content-Type: application/json; charset=utf-8');echo json_encode($v,JSON_UNESCAPED_UNICODE|JSON_INVALID_UTF8_SUBSTITUTE);exit;}
function bad(string $code='invalid',int $status=400):never{reply(['error'=>$code],$status);}
function ok(bool $v,string $code='invalid',int $status=400):void{if(!$v)bad($code,$status);}
function q(string $sql,array $p=[]):PDOStatement{global $db;$s=$db->prepare($sql);$s->execute($p);return $s;}
function item(string $sql,array $p=[]):array{return q($sql,$p)->fetch()?:[];}
function f(string $name,int $limit,bool $required=true):string{global $in;$v=$in[$name]??'';ok(is_string($v));$v=trim($v);ok(preg_match('//u',$v)===1&&strlen($v)<=$limit&&(!$required||$v!==''));return $v;}
function newid():string{return bin2hex(random_bytes(16));}
function mustLogin():void{global $uid;ok($uid!=='','login',401);}
function mustAdmin():void{global $admin;ok($admin,'admin',403);}
function picture(string $s):array{
 if($s==='')return ['',''];
 ok(strlen($s)<1400000 && preg_match('~^data:image/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$~D',$s,$m)===1);
 $raw=base64_decode($m[2],true);ok(is_string($raw)&&strlen($raw)<=1048576);
 $i=@getimagesizefromstring($raw);ok(is_array($i)&&($i['mime']??'')==='image/'.$m[1]&&$i[0]>0&&$i[1]>0&&$i[0]<=5000&&$i[1]<=5000);
 return [$raw,'image/'.$m[1]];
}
function product_public(array $r):array{unset($r['owner'],$r['image_blob'],$r['image_type']);$r['image']=!empty($r['has_image'])?'market-api.php?action=image&id='.$r['id']:'';unset($r['has_image']);return $r;}
try{
 $cfgpath=getenv('BERGER_MARKET_CONFIG')?:dirname(__DIR__,2).'/.berger-market/config.php';
 $real=realpath($cfgpath);$root=realpath($_SERVER['DOCUMENT_ROOT']??__DIR__);
 if(!$real||!$root||str_starts_with($real,$root.DIRECTORY_SEPARATOR)||!is_readable($real)||is_link($cfgpath)||(fileperms($real)&0077)||(fileperms(dirname($real))&0077))reply(['enabled'=>false],503);
 $cfg=require $real;$https=!empty($_SERVER['HTTPS'])&&strtolower((string)$_SERVER['HTTPS'])!=='off';
 $origin=(string)($cfg['origin']??'');$policy=(string)($cfg['policy']??'');$ownerOnly=($cfg['mode']??'')==='owner';
 if(!$https||($cfg['enabled']??false)!==true||(!$ownerOnly&&(($cfg['russian_storage_verified']??false)!==true||($cfg['documents_approved']??false)!==true||!str_starts_with($policy,$origin.'/')||empty($cfg['operator'])))||!str_starts_with($origin,'https://')||empty($cfg['admin_hash'])||empty($cfg['salt']))reply(['enabled'=>false],503);
 $db=new PDO('sqlite:'.dirname($real).'/market.sqlite',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_TIMEOUT=>5]);
 $db->exec("PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS market_users(id TEXT PRIMARY KEY, login TEXT UNIQUE NOT NULL, password TEXT NOT NULL, company TEXT NOT NULL, consent_version TEXT NOT NULL, created INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS market_items(id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES market_users(id), title TEXT NOT NULL, company TEXT NOT NULL, cat TEXT NOT NULL, country TEXT NOT NULL, description TEXT NOT NULL, price TEXT NOT NULL DEFAULT '', moq TEXT NOT NULL DEFAULT '', website TEXT NOT NULL DEFAULT '', image_blob BLOB, image_type TEXT NOT NULL DEFAULT '', status TEXT NOT NULL CHECK(status IN ('review','published','rejected')), created INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS market_state_idx ON market_items(status,created);
 CREATE TABLE IF NOT EXISTS market_rate(bucket TEXT PRIMARY KEY,hits INTEGER NOT NULL,expires INTEGER NOT NULL);");
 $action=$_GET['action']??'';ok(is_string($action));
 if($action==='image'){
   ok(!$ownerOnly,'not_found',404);
   ok($_SERVER['REQUEST_METHOD']==='GET');$id=$_GET['id']??'';ok(is_string($id)&&preg_match('/^[a-f0-9]{32}$/D',$id)===1);
   $r=item("SELECT image_blob,image_type FROM market_items WHERE id=? AND status='published'",[$id]);
   ok(!empty($r['image_blob'])&&in_array($r['image_type'],['image/jpeg','image/png','image/webp'],true),'not_found',404);
   header('Content-Type: '.$r['image_type']);header('Cache-Control: public, max-age=600');echo $r['image_blob'];exit;
 }
 ok($_SERVER['REQUEST_METHOD']==='POST'&&str_starts_with($_SERVER['CONTENT_TYPE']??'','application/json'),'method',405);
 ok(($_SERVER['HTTP_X_BERGER_MARKET']??'')==='1'&&($_SERVER['HTTP_ORIGIN']??'')===$origin&&in_array($_SERVER['HTTP_SEC_FETCH_SITE']??'same-origin',['same-origin','none'],true),'origin',403);
 $raw=file_get_contents('php://input',false,null,0,1550001);ok(is_string($raw)&&strlen($raw)<=1550000,'size',413);$in=json_decode($raw,true,15);ok(is_array($in));
 $now=time();$bucket=hash_hmac('sha256',($_SERVER['REMOTE_ADDR']??'').'|'.$action.'|'.intdiv($now,600),(string)$cfg['salt']);
 q('DELETE FROM market_rate WHERE expires<?',[$now]);q('INSERT INTO market_rate VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1',[$bucket,$now+610]);
 ok((int)item('SELECT hits FROM market_rate WHERE bucket=?',[$bucket])['hits']<=match($action){'register','login'=>12,'submit'=>20,default=>200},'rate',429);
 $sessionDir=dirname($real).'/sessions';if(!is_dir($sessionDir)&&!mkdir($sessionDir,0700)&&!is_dir($sessionDir))bad('unavailable',503);ok(!is_link($sessionDir)&&(fileperms($sessionDir)&0077)===0,'unavailable',503);session_save_path($sessionDir);ini_set('session.use_strict_mode','1');ini_set('session.use_only_cookies','1');session_name('BERGERMARKETSESSION');session_set_cookie_params(['lifetime'=>0,'path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Strict']);session_start();
 if(($_SESSION['until']??0)<$now)$_SESSION=[];
 $uid=(string)($_SESSION['id']??'');$admin=$uid==='admin';if(($ownerOnly&&$uid!==''&&!$admin)||($admin&&!hash_equals(hash('sha256',(string)$cfg['admin_hash']),(string)($_SESSION['auth_version']??'')))){$_SESSION=[];$uid='';$admin=false;}
 $profile=$admin?['login'=>'admin','company'=>'BERGER GLOBAL EXPO']:($uid?item('SELECT login,company FROM market_users WHERE id=?',[$uid]):[]);
 if($uid!==''&&!$profile){$_SESSION=[];$uid='';$admin=false;}
 if($action==='state'){
   $rows=$ownerOnly?[]:q("SELECT id,title,company,cat,country,description AS desc,price,moq,website,status,CASE WHEN length(image_blob)>0 THEN 1 ELSE 0 END has_image FROM market_items WHERE status='published' ORDER BY created DESC LIMIT 200")->fetchAll();
   reply(['enabled'=>true,'owner_only'=>$ownerOnly,'policy'=>$ownerOnly?'':$policy,'profile'=>$profile?:null,'products'=>array_map('product_public',$rows)]);
 }
 if($action==='logout'){$_SESSION=[];session_destroy();reply(['ok'=>true]);}
 if($action==='register'||$action==='login'){
   $login=strtolower(f('login',48));$pw=$in['password']??'';ok(is_string($pw)&&strlen($pw)<=72);ok(!$ownerOnly||($action==='login'&&$login==='admin'),'closed',403);ok(preg_match('/^[a-z0-9_.-]{4,48}$/D',$login)===1&&strlen($pw)>=12);
   if($action==='register'){
     ok($login!=='admin'&&($in['consent']??false)===true,'consent');
     $id=newid();$company=f('company',250);$res=q("INSERT OR IGNORE INTO market_users VALUES(?,?,?,?,?,?)",[$id,$login,password_hash($pw,PASSWORD_DEFAULT),$company,(string)($cfg['policy_version']??'1'),$now]);
     ok($res->rowCount()===1,'exists',409);
   }else{
     $u=$login==='admin'?['id'=>'admin','password'=>$cfg['admin_hash'],'company'=>'BERGER GLOBAL EXPO']:item('SELECT id,password,company FROM market_users WHERE login=?',[$login]);
     ok(password_verify($pw,$u['password']??$cfg['admin_hash'])&&!empty($u),'login',401);$id=$u['id'];$company=$u['company'];
   }
   session_regenerate_id(true);$_SESSION=['id'=>$id,'until'=>$now+($id==='admin'?1800:43200),'auth_version'=>$id==='admin'?hash('sha256',(string)$cfg['admin_hash']):''];reply(['ok'=>true,'profile'=>['login'=>$login,'company'=>$company]]);
 }
 mustLogin();
 if($ownerOnly&&$action!=='dashboard')bad('closed',403);
 if($action==='submit'){
   ok(!$admin&&($in['rights']??false)===true,'rights',403);
   $cat=f('cat',60);$categories=json_decode(file_get_contents(dirname($real).'/categories.json'),true,8,JSON_THROW_ON_ERROR);
   ok(is_array($categories)&&in_array($cat,$categories,true));
   $web=f('website',500,false);ok($web===''||(filter_var($web,FILTER_VALIDATE_URL)!==false&&parse_url($web,PHP_URL_SCHEME)==='https'));
   [$rawImg,$mime]=picture(f('image',1400000,false));
   $id=newid();$title=f('title',360);$company=$profile['company'];$country=f('country',240);$desc=f('desc',6000);$price=f('price',240,false);$moq=f('moq',240,false);
   $db->exec('BEGIN IMMEDIATE');ok((int)item('SELECT count(*) n FROM market_items WHERE owner=?',[$uid])['n']<50,'limit',409);
   $s=$db->prepare("INSERT INTO market_items(id,owner,title,company,cat,country,description,price,moq,website,image_blob,image_type,status,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'review',?)");
   $p=[$id,$uid,$title,$company,$cat,$country,$desc,$price,$moq,$web,$rawImg,$mime,$now];
   foreach($p as $j=>$value)$s->bindValue($j+1,$value,$j===10?PDO::PARAM_LOB:($j===12?PDO::PARAM_INT:PDO::PARAM_STR));$s->execute();
   $db->exec('COMMIT');reply(['ok'=>true,'id'=>$id,'status'=>'review']);
 }
 if($action==='dashboard'){
   $sql="SELECT id,title,company,cat,country,description AS desc,status,price,moq,website,created,CASE WHEN length(image_blob)>0 THEN 1 ELSE 0 END has_image FROM market_items";
   $rows=$admin?q($sql.' ORDER BY created DESC LIMIT 500')->fetchAll():q($sql.' WHERE owner=? ORDER BY created DESC LIMIT 100',[$uid])->fetchAll();
   reply(['admin'=>$admin,'items'=>$rows]);
 }
 if($action==='moderate'){
   mustAdmin();$id=f('id',32);$status=f('status',20);ok(preg_match('/^[a-f0-9]{32}$/D',$id)===1&&in_array($status,['published','rejected'],true));
   $s=q("UPDATE market_items SET status=? WHERE id=? AND status='review'",[$status,$id]);ok($s->rowCount()===1,'not_found',404);reply(['ok'=>true]);
 }
 bad('action',404);
}catch(Throwable $e){error_log('BERGER MARKET error '.get_class($e).' line '.$e->getLine());bad('unavailable',503);}
