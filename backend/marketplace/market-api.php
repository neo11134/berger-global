<?php
declare(strict_types=1);
// STAGING source: install on REG.RU only after security and hosting acceptance.
ini_set('display_errors','0');umask(0077);
header('X-Frame-Options: DENY');header('X-Content-Type-Options: nosniff');header('Referrer-Policy: no-referrer');header('Cache-Control: no-store');
function reply(array $v,int $code=200):never{http_response_code($code);header('Content-Type: application/json; charset=utf-8');echo json_encode($v,JSON_UNESCAPED_UNICODE|JSON_INVALID_UTF8_SUBSTITUTE);exit;}
function bad(string $code='invalid',int $status=400):never{reply(['error'=>$code],$status);}
function ok(bool $v,string $code='invalid',int $status=400):void{if(!$v)bad($code,$status);}
function q(string $sql,array $p=[]):PDOStatement{global $db;$s=$db->prepare($sql);$s->execute($p);return $s;}
function item(string $sql,array $p=[]):array{return q($sql,$p)->fetch()?:[];}
function f(string $name,int $limit,bool $required=true):string{global $in;$v=$in[$name]??'';ok(is_string($v));$v=trim($v);ok(preg_match('//u',$v)===1&&strlen($v)<=$limit&&(!$required||$v!==''));return $v;}
function website(string $v):string{ok($v===''||(filter_var($v,FILTER_VALIDATE_URL)!==false&&parse_url($v,PHP_URL_SCHEME)==='https'&&!parse_url($v,PHP_URL_USER)&&!parse_url($v,PHP_URL_PASS)));return $v;}
function audit(string $action,string $target):void{global $uid,$now;q('INSERT INTO market_audit(actor,action,target,created) VALUES(?,?,?,?)',[$uid,$action,$target,$now]);}
function newid():string{return bin2hex(random_bytes(16));}
function mustLogin():void{global $uid;ok($uid!=='','login',401);}
function mustAdmin():void{global $admin;ok($admin,'admin',403);}
function picture(string $s):array{
 if($s==='')return ['',''];
 ok(strlen($s)<1400000 && preg_match('~^data:image/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$~D',$s,$m)===1);
 $raw=base64_decode($m[2],true);ok(is_string($raw)&&strlen($raw)<=1048576);
 $i=@getimagesizefromstring($raw);ok(is_array($i)&&($i['mime']??'')==='image/'.$m[1]&&$i[0]>0&&$i[1]>0&&$i[0]<=3000&&$i[1]<=3000&&$i[0]*$i[1]<=6000000);
 ok(extension_loaded('gd'),'unavailable',503);$im=@imagecreatefromstring($raw);ok($im!==false);ob_start();$success=imagejpeg($im,null,85);$clean=ob_get_clean();imagedestroy($im);ok($success&&is_string($clean)&&strlen($clean)<=1048576);return [$clean,'image/jpeg'];
}
function product_public(array $r):array{unset($r['owner'],$r['image_blob'],$r['image_type']);$r['image']=!empty($r['has_image'])?'market-api.php?action=image&id='.$r['id']:'';unset($r['has_image']);return $r;}
// Text proposed for operator review. Only activated after the owner confirms the actual processing arrangements.
const DOC_VERSION='2026-12-20-v2';
function doc_text(string $kind):array {
 $contact='berger_group@bk.ru';
 return match($kind){
 'policy'=>['Политика обработки персональных данных',[
 ['Оператор и связь','Бергер Неонила Николаевна (физическое лицо), владелец сайта berger-global.com. Для вопросов о данных, запросов на доступ, исправление, прекращение обработки и удаление: '.$contact.'.'],
 ['Цели и данные','Регистрация и ведение кабинетов поставщиков, рассмотрение заявок на размещение, ведение каталога и обработка запросов покупателей. Обрабатываются логин, хеш пароля, корпоративное название, деловой email, страна, сайт компании, сведения о товарах и текст запроса, статус и даты действий, технические сведения о сессиях и ограничении злоупотреблений. Не направляйте документы личности, медицинские данные, платёжные реквизиты или данные третьих лиц.'],
 ['Основания и операции','Согласие пользователя, необходимые действия по его запросу и применимые законные обязанности оператора. Сбор, запись, систематизация, хранение, уточнение, использование, ограничение доступа, удаление и уничтожение; автоматизированная и ручная обработка.'],
 ['Хранение и доступ','База размещается на хостинге REG.RU в Российской Федерации. Административный доступ ограничен. Пароли хранятся в виде хешей; передачи форм осуществляются по HTTPS. Контактные данные заявителей не публикуются и не передаются автоматически производителям или другим покупателям. Публикуются только одобренные сведения о товарах и компаниях. Изображения и внешние ссылки на официальные каталоги могут загружаться с сайтов третьих лиц; их правила применяются отдельно при посещении.'],
 ['Сроки и права','Сведения об активном кабинете сохраняются до прекращения его использования и рассмотрения связанных обращений. Отклонённые регистрации и закрытые запросы подлежат удалению в течение 12 месяцев, если не требуется более длительное хранение по закону. Запросить доступ, исправление, отзыв согласия или удаление можно по указанной почте. Оператор рассматривает обращения и прекращает обработку в предусмотренные законом сроки при отсутствии другого законного основания.'],
 ['Технические данные','Сайт применяет необходимые файлы cookie для авторизации и локальное хранилище для языка, избранного и черновиков. Не вводите личные данные в локальные черновики. Деловые запросы и анкеты отправляются через защищённую форму; никаких рекламных рассылок по данному согласию.'],
 ['Версия','Редакция '.DOC_VERSION.'. Об изменениях существенных условий оператор уведомляет при продолжении работы с формами.']]],
 'consent'=>['Отдельное согласие на обработку персональных данных',[
 ['Кому и для чего','Я добровольно даю Бергер Неониле Николаевне, оператору berger-global.com, согласие на обработку предоставленных мной данных для рассмотрения моей регистрации или делового запроса, ведения кабинета и ответа на обращение.'],
 ['Состав и операции','Мой деловой email, логин и хеш пароля (при регистрации), название компании, страна, сайт, сведения, указанные в запросе или карточке, данные сессии, даты и статусы действий. Допускаются сбор, запись, систематизация, хранение, уточнение, использование, ограничение доступа и уничтожение. Обработка производится вручную и автоматически на сервере в России.'],
 ['Действие согласия','До достижения указанной цели или отзыва, с учётом обязательных сроков хранения. Отзыв направляется на '.$contact.'. Согласие не разрешает рекламные рассылки, автоматическую передачу контактных данных поставщикам или публикацию персональных данных. Я вправе отозвать его и реализовать иные права, предусмотренные законом.'],
 ['Версия',DOC_VERSION]]],
 'terms'=>['Правила размещения и использования каталога',[
 ['Назначение','BERGER GLOBAL — B2B-каталог для выбора оборудования и связи по деловым запросам. Площадка не принимает платежи, не подтверждает наличие товара, не выступает продавцом каждой модели и не гарантирует заключение сделки.'],
 ['Поставщики','Регистрируйте только собственную компанию или компанию, которую вы уполномочены представлять. Данные и права на изображения должны быть достоверными. Не размещайте персональные данные третьих лиц, контрафакт, запрещённые товары и материалы или предложения, нарушающие применимые ограничения.'],
 ['Модерация','Заявки и карточки проверяет владелец. Он может отказать, снять публикацию или ограничить доступ при нарушении правил. Одобрение карточки не является сертификацией товара, проверкой лицензии или гарантией сделки.'],
 ['Запросы','Деловые запросы получает администратор BERGER GLOBAL. Передача сведений другим компаниям требует отдельного законного основания и согласования. Цена, поставка, оплата, возврат, таможенные условия и гарантии согласуются сторонами отдельно.'],
 ['Контакт и версия',$contact.' · '.DOC_VERSION]]],
 default=>['',[]]};
}
function show_document(string $kind):never{
 [$title,$sections]=doc_text($kind);if($title==='')bad('not_found',404);
 header('Content-Type: text/html; charset=utf-8');header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
 $h=fn($v)=>htmlspecialchars($v,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');
 echo '<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'.$h($title).' | BERGER GLOBAL</title><style>body{margin:0;background:#f8f6f2;color:#241e20;font:16px/1.65 system-ui,sans-serif}main{max-width:760px;margin:0 auto;padding:36px 22px 70px}a{color:#56182b}h1{font-size:clamp(28px,5vw,42px);line-height:1.15}h2{font-size:20px;margin-top:30px}.brand{font-weight:800;letter-spacing:.1em;color:#56182b}</style><main><a class="brand" href="/">BERGER GLOBAL</a><h1>'.$h($title).'</h1>';
 foreach($sections as [$label,$body])echo '<h2>'.$h($label).'</h2><p>'.$h($body).'</p>';
 echo '</main></html>';exit;
}

try{
 $cfgpath=getenv('BERGER_MARKET_CONFIG')?:dirname(__DIR__,2).'/.berger-market/config.php';
 $real=realpath($cfgpath);$root=realpath($_SERVER['DOCUMENT_ROOT']??__DIR__);
 if(!$real||!$root||str_starts_with($real,$root.DIRECTORY_SEPARATOR)||!is_readable($real)||is_link($cfgpath)||(fileperms($real)&0077)||(fileperms(dirname($real))&0077))reply(['enabled'=>false],503);
 $cfg=require $real;$https=!empty($_SERVER['HTTPS'])&&strtolower((string)$_SERVER['HTTPS'])!=='off';
 $origin=(string)($cfg['origin']??'');$policy=$origin.'/market-api.php?action=policy';
 $switch=dirname($real).'/live-v2.json';$live=[];
 if(is_file($switch)&&!is_link($switch)&&(fileperms($switch)&0077)===0)$live=json_decode(file_get_contents($switch),true)?:[];
 $ownerOnly=!(($live['version']??'')===DOC_VERSION&&($live['approved']??false)===true);

 if(!$https||($cfg['enabled']??false)!==true||!str_starts_with($origin,'https://')||empty($cfg['admin_hash'])||empty($cfg['salt']))reply(['enabled'=>false],503);
 $action=$_GET['action']??'';ok(is_string($action)&&in_array($action,['policy','consent','terms','state','login','register','logout','dashboard','submit','moderate','image','preview','rfq','review_supplier','rfq_status','purge_rfq','purge_supplier','activate','pause'],true),'action',404);
 if(in_array($action,['policy','consent','terms'],true)){ok($_SERVER['REQUEST_METHOD']==='GET','method',405);show_document($action);}
 $db=new PDO('sqlite:'.dirname($real).'/market.sqlite',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_TIMEOUT=>5]);
 $db->exec("PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS market_users(id TEXT PRIMARY KEY, login TEXT UNIQUE NOT NULL, password TEXT NOT NULL, company TEXT NOT NULL, consent_version TEXT NOT NULL, created INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS market_items(id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES market_users(id), title TEXT NOT NULL, company TEXT NOT NULL, cat TEXT NOT NULL, country TEXT NOT NULL, description TEXT NOT NULL, price TEXT NOT NULL DEFAULT '', moq TEXT NOT NULL DEFAULT '', website TEXT NOT NULL DEFAULT '', image_blob BLOB, image_type TEXT NOT NULL DEFAULT '', status TEXT NOT NULL CHECK(status IN ('review','published','rejected')), created INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS market_state_idx ON market_items(status,created);
 CREATE TABLE IF NOT EXISTS market_rate(bucket TEXT PRIMARY KEY,hits INTEGER NOT NULL,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS market_supplier(user_id TEXT PRIMARY KEY REFERENCES market_users(id), email TEXT NOT NULL, country TEXT NOT NULL, website TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected','suspended')), reviewed INTEGER, terms_version TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS market_rfq(id TEXT PRIMARY KEY, product TEXT NOT NULL, details TEXT NOT NULL, company TEXT NOT NULL,email TEXT NOT NULL, country TEXT NOT NULL, created INTEGER NOT NULL,status TEXT NOT NULL CHECK(status IN ('new','processing','closed')), consent_version TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS market_audit(id INTEGER PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, created INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS market_rfq_status ON market_rfq(status,created);");
 if($action==='image'){
   ok(!$ownerOnly,'not_found',404);
   ok($_SERVER['REQUEST_METHOD']==='GET');$id=$_GET['id']??'';ok(is_string($id)&&preg_match('/^[a-f0-9]{32}$/D',$id)===1);
   $r=item("SELECT image_blob,image_type FROM market_items WHERE id=? AND status='published' AND owner IN (SELECT user_id FROM market_supplier WHERE status='approved')",[$id]);
   ok(!empty($r['image_blob'])&&in_array($r['image_type'],['image/jpeg','image/png','image/webp'],true),'not_found',404);
   header('Content-Type: '.$r['image_type']);header('Cache-Control: public, max-age=600');echo $r['image_blob'];exit;
 }
 ok($_SERVER['REQUEST_METHOD']==='POST'&&str_starts_with($_SERVER['CONTENT_TYPE']??'','application/json'),'method',405);
 ok(($_SERVER['HTTP_X_BERGER_MARKET']??'')==='1'&&($_SERVER['HTTP_ORIGIN']??'')===$origin&&in_array($_SERVER['HTTP_SEC_FETCH_SITE']??'same-origin',['same-origin','none'],true),'origin',403);
 $raw=file_get_contents('php://input',false,null,0,1550001);ok(is_string($raw)&&strlen($raw)<=1550000,'size',413);$in=json_decode($raw,true,15);ok(is_array($in));
 $now=time();$bucket=hash_hmac('sha256',($_SERVER['REMOTE_ADDR']??'').'|'.$action.'|'.intdiv($now,600),(string)$cfg['salt']);
 q('DELETE FROM market_rate WHERE expires<?',[$now]);q('INSERT INTO market_rate VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1',[$bucket,$now+610]);
 ok((int)item('SELECT hits FROM market_rate WHERE bucket=?',[$bucket])['hits']<=match($action){'register','rfq'=>6,'login'=>12,'submit'=>12,default=>120},'rate',429);
 $sessionDir=dirname($real).'/sessions';if(!is_dir($sessionDir)&&!mkdir($sessionDir,0700)&&!is_dir($sessionDir))bad('unavailable',503);ok(!is_link($sessionDir)&&(fileperms($sessionDir)&0077)===0,'unavailable',503);session_save_path($sessionDir);ini_set('session.use_strict_mode','1');ini_set('session.use_only_cookies','1');session_name('BERGERMARKETSESSION');session_set_cookie_params(['lifetime'=>0,'path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Strict']);session_start();
 if(($_SESSION['until']??0)<$now)$_SESSION=[];
 $uid=(string)($_SESSION['id']??'');$admin=$uid==='admin';if(($ownerOnly&&$uid!==''&&!$admin)||($admin&&!hash_equals(hash('sha256',(string)$cfg['admin_hash']),(string)($_SESSION['auth_version']??'')))){$_SESSION=[];$uid='';$admin=false;}
 $profile=$admin?['login'=>'admin','company'=>'BERGER GLOBAL']:($uid?item("SELECT u.login,u.company,COALESCE(s.status,'pending') supplier_status FROM market_users u LEFT JOIN market_supplier s ON s.user_id=u.id WHERE u.id=?",[$uid]):[]);
 if($uid!==''&&!$profile){$_SESSION=[];$uid='';$admin=false;}
 if($action==='state'){
   $rows=$ownerOnly?[]:q("SELECT id,title,company,cat,country,description AS desc,price,moq,website,status,CASE WHEN length(image_blob)>0 THEN 1 ELSE 0 END has_image FROM market_items WHERE status='published' AND owner IN (SELECT user_id FROM market_supplier WHERE status='approved') ORDER BY created DESC LIMIT 200")->fetchAll();
   reply(['enabled'=>true,'owner_only'=>$ownerOnly,'policy'=>$policy,'consent_url'=>$origin.'/market-api.php?action=consent','terms_url'=>$origin.'/market-api.php?action=terms','version'=>DOC_VERSION,'profile'=>$profile?:null,'products'=>array_map('product_public',$rows)]);
 }
 if($action==='logout'){$_SESSION=[];session_destroy();reply(['ok'=>true]);}
 if($action==='register'||$action==='login'){
   $login=strtolower(f('login',48));$pw=$in['password']??'';ok(is_string($pw)&&strlen($pw)<=72);ok(!$ownerOnly||($action==='login'&&$login==='admin'),'closed',403);ok(preg_match('/^[a-z0-9_.-]{4,48}$/D',$login)===1&&strlen($pw)>=12);
   $lb=hash_hmac('sha256','auth|'.$login.'|'.intdiv($now,600),(string)$cfg['salt']);q('INSERT INTO market_rate VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1',[$lb,$now+610]);ok((int)item('SELECT hits FROM market_rate WHERE bucket=?',[$lb])['hits']<=20,'rate',429);
   if($action==='register'){
     ok($login!=='admin'&&($in['consent']??false)===true&&($in['terms']??false)===true&&($in['version']??'')===DOC_VERSION,'consent');
     $id=newid();$company=f('company',250);$email=f('email',254);$country=f('country',240);$web=website(f('website',500,false));ok(filter_var($email,FILTER_VALIDATE_EMAIL)!==false);
     $db->exec('BEGIN IMMEDIATE');ok((int)item('SELECT COUNT(*) n FROM market_users')['n']<5000,'limit',409);ok(!item('SELECT user_id FROM market_supplier WHERE email=? COLLATE NOCASE',[$email]),'exists',409);
     $res=q("INSERT OR IGNORE INTO market_users VALUES(?,?,?,?,?,?)",[$id,$login,password_hash($pw,PASSWORD_DEFAULT),$company,DOC_VERSION,$now]);ok($res->rowCount()===1,'exists',409);
     q("INSERT INTO market_supplier VALUES(?,?,?,?, 'pending',NULL,?)",[$id,$email,$country,$web,DOC_VERSION]);$db->exec('COMMIT');

   }else{
     $u=$login==='admin'?['id'=>'admin','password'=>$cfg['admin_hash'],'company'=>'BERGER GLOBAL']:item('SELECT id,password,company FROM market_users WHERE login=?',[$login]);
     ok(password_verify($pw,$u['password']??$cfg['admin_hash'])&&!empty($u),'login',401);$id=$u['id'];$company=$u['company'];
   }
   session_regenerate_id(true);$_SESSION=['id'=>$id,'until'=>$now+($id==='admin'?1800:43200),'auth_version'=>$id==='admin'?hash('sha256',(string)$cfg['admin_hash']):''];reply(['ok'=>true,'profile'=>['login'=>$login,'company'=>$company,'supplier_status'=>$id==='admin'?'approved':(item('SELECT status FROM market_supplier WHERE user_id=?',[$id])['status']??'pending')]]);
 }
 if($action==='rfq'){
   ok(!$ownerOnly,'closed',403);ok(($in['consent']??false)===true&&($in['version']??'')===DOC_VERSION,'consent');
   $email=f('email',254);ok(filter_var($email,FILTER_VALIDATE_EMAIL)!==false);$product=f('product',600);$details=f('details',6000);$company=f('company',250);$country=f('country',240);
   $id=newid();$db->exec('BEGIN IMMEDIATE');ok((int)item('SELECT count(*) n FROM market_rfq')['n']<5000,'limit',409);q("INSERT INTO market_rfq VALUES(?,?,?,?,?,?,?,'new',?)",[$id,$product,$details,$company,$email,$country,$now,DOC_VERSION]);$db->exec('COMMIT');reply(['ok'=>true,'id'=>$id]);
 }
 mustLogin();
 if($action==='activate'||$action==='pause'){
   mustAdmin();
   if($action==='activate'){
     ok($ownerOnly&&($in['version']??'')===DOC_VERSION&&($in['documents']??false)===true&&($in['storage']??false)===true&&($in['notice']??false)===true&&($in['security']??false)===true,'confirmation',409);
     $tmp=tempnam(dirname($real),'.live-');ok(is_string($tmp),'unavailable',503);chmod($tmp,0600);$written=file_put_contents($tmp,json_encode(['version'=>DOC_VERSION,'approved'=>true,'at'=>$now]),LOCK_EX);if(!$written||!rename($tmp,$switch)){@unlink($tmp);bad('unavailable',503);}
   }else{if(is_file($switch)&&!unlink($switch))bad('unavailable',503);}
   audit($action,'market');reply(['ok'=>true]);
 }
 if($ownerOnly&&!in_array($action,['dashboard','preview','rfq_status','purge_rfq','purge_supplier','review_supplier'],true))bad('closed',403);
 if($action==='review_supplier'){
   mustAdmin();$id=f('id',32);$status=f('status',20);ok(in_array($status,['approved','rejected','suspended'],true));if($ownerOnly&&$status==='approved')bad('closed',403);
   $db->exec('BEGIN IMMEDIATE');$r=q('UPDATE market_supplier SET status=?,reviewed=? WHERE user_id=?',[$status,$now,$id]);ok($r->rowCount()===1,'not_found',404);
   if($status!=='approved')q("UPDATE market_items SET status='rejected' WHERE owner=? AND status='published'",[$id]);audit('supplier-'.$status,$id);$db->exec('COMMIT');reply(['ok'=>true]);
 }
 if($action==='purge_supplier'){
   mustAdmin();$id=f('id',32);$db->exec('BEGIN IMMEDIATE');ok(!!item("SELECT user_id FROM market_supplier WHERE user_id=? AND status IN ('rejected','suspended')",[$id]),'not_found',404);q('DELETE FROM market_items WHERE owner=?',[$id]);q('DELETE FROM market_supplier WHERE user_id=?',[$id]);q('DELETE FROM market_users WHERE id=?',[$id]);audit('purge_supplier',$id);$db->exec('COMMIT');reply(['ok'=>true]);
 }
 if($action==='rfq_status'||$action==='purge_rfq'){
   mustAdmin();$id=f('id',32);if($action==='purge_rfq'){ $r=q('DELETE FROM market_rfq WHERE id=?',[$id]); }else{$status=f('status',20);ok(in_array($status,['new','processing','closed'],true));$r=q('UPDATE market_rfq SET status=? WHERE id=?',[$status,$id]);}ok($r->rowCount()===1,'not_found',404);audit($action,$id);reply(['ok'=>true]);
 }
 if($action==='preview'){
   $id=f('id',32);$r=$admin?item('SELECT image_blob,image_type FROM market_items WHERE id=?',[$id]):item('SELECT image_blob,image_type FROM market_items WHERE id=? AND owner=?',[$id,$uid]);ok(!empty($r['image_blob']),'not_found',404);reply(['image'=>'data:'.$r['image_type'].';base64,'.base64_encode($r['image_blob'])]);
 }
 if($action==='submit'){
   ok(!$admin&&($profile['supplier_status']??'')==='approved','supplier_pending',403);ok(($in['rights']??false)===true,'rights',403);
   $cat=f('cat',60);$categories=json_decode(file_get_contents(dirname($real).'/categories.json'),true,8,JSON_THROW_ON_ERROR);
   ok(is_array($categories)&&in_array($cat,$categories,true));
   $web=website(f('website',500,false));
   [$rawImg,$mime]=picture(f('image',1400000,false));
   $id=newid();$title=f('title',360);$company=$profile['company'];$country=f('country',240);$desc=f('desc',6000);$price=f('price',240,false);$moq=f('moq',240,false);
   $db->exec('BEGIN IMMEDIATE');ok((int)item('SELECT count(*) n FROM market_items WHERE owner=?',[$uid])['n']<50,'limit',409);
   $s=$db->prepare("INSERT INTO market_items(id,owner,title,company,cat,country,description,price,moq,website,image_blob,image_type,status,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'review',?)");
   $p=[$id,$uid,$title,$company,$cat,$country,$desc,$price,$moq,$web,$rawImg,$mime,$now];
   foreach($p as $j=>$value)$s->bindValue($j+1,$value,$j===10?PDO::PARAM_LOB:($j===12?PDO::PARAM_INT:PDO::PARAM_STR));$s->execute();
   audit('submit',$id);$db->exec('COMMIT');reply(['ok'=>true,'id'=>$id,'status'=>'review']);
 }
 if($action==='dashboard'){
   if($admin){$db->exec('BEGIN IMMEDIATE');q("DELETE FROM market_rfq WHERE status='closed' AND created<?",[$now-31536000]);foreach(q("SELECT user_id FROM market_supplier WHERE status='rejected' AND reviewed<?",[$now-31536000])->fetchAll() as $old){$oid=$old['user_id'];q('DELETE FROM market_items WHERE owner=?',[$oid]);q('DELETE FROM market_supplier WHERE user_id=?',[$oid]);q('DELETE FROM market_users WHERE id=?',[$oid]);audit('retention-supplier',$oid);}$db->exec('COMMIT');}

   $sql="SELECT id,title,company,cat,country,description AS desc,status,price,moq,website,created,CASE WHEN length(image_blob)>0 THEN 1 ELSE 0 END has_image FROM market_items";
   $rows=$admin?q($sql.' ORDER BY created DESC LIMIT 500')->fetchAll():q($sql.' WHERE owner=? ORDER BY created DESC LIMIT 100',[$uid])->fetchAll();
   reply(['admin'=>$admin,'items'=>$rows,'suppliers'=>$admin?q('SELECT u.id,u.login,u.company,s.email,s.country,s.website,s.status,u.created FROM market_supplier s JOIN market_users u ON u.id=s.user_id ORDER BY u.created DESC LIMIT 500')->fetchAll():[],'requests'=>$admin?q('SELECT id,product,details,company,email,country,created,status FROM market_rfq ORDER BY created DESC LIMIT 500')->fetchAll():[],'version'=>DOC_VERSION]);
 }
 if($action==='moderate'){
   mustAdmin();$id=f('id',32);$status=f('status',20);ok(preg_match('/^[a-f0-9]{32}$/D',$id)===1&&in_array($status,['published','rejected'],true));
   $s=q("UPDATE market_items SET status=? WHERE id=? AND (status='review' OR status='published' OR status='rejected') AND (?='rejected' OR owner IN (SELECT user_id FROM market_supplier WHERE status='approved'))",[$status,$id,$status]);ok($s->rowCount()===1,'not_found',404);audit('listing-'.$status,$id);reply(['ok'=>true]);
 }
 bad('action',404);
}catch(Throwable $e){error_log('BERGER MARKET error '.get_class($e).' line '.$e->getLine());bad('unavailable',503);}
