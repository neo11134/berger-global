<?php
declare(strict_types=1);
// Optional public read-only endpoint; deploy only after owner review and HTTPS tests.
function mediaPublicFail(int $code): never {http_response_code($code);header('Content-Type: application/json; charset=UTF-8');echo '{"available":false}';exit;}
header('Cache-Control: no-store');header('X-Content-Type-Options: nosniff');header('Content-Security-Policy: default-src \'none\'; frame-ancestors \'none\'');
if(getenv('BERGER_MEDIA_PUBLIC')!=='1'||($_SERVER['REQUEST_METHOD']??'')!=='GET'||empty($_SERVER['HTTPS'])||$_SERVER['HTTPS']==='off')mediaPublicFail(404);
$root=realpath($_SERVER['DOCUMENT_ROOT']??'');$dir=realpath(getenv('BERGER_ACCOUNT_STATE')?:'/nonexistent');
if(!$root||!$dir||$dir===$root||str_starts_with($dir,$root.DIRECTORY_SEPARATOR)||(fileperms($dir)&0077)!==0||!is_file($dir.'/accounts.sqlite')||is_link($dir.'/accounts.sqlite'))mediaPublicFail(503);
try{
  if(!defined('PDO::SQLITE_ATTR_OPEN_FLAGS')||!defined('PDO::SQLITE_OPEN_READONLY'))mediaPublicFail(503);
  $db=new PDO('sqlite:'.$dir.'/accounts.sqlite',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::SQLITE_ATTR_OPEN_FLAGS=>PDO::SQLITE_OPEN_READONLY]);
  $db->exec('PRAGMA query_only=ON; PRAGMA busy_timeout=2000');
  if(isset($_GET['photo'])){
    $id=$_GET['photo'];if(!is_string($id)||!preg_match('/^[a-f0-9]{32}$/D',$id))mediaPublicFail(404);
    $s=$db->prepare("SELECT p.data,p.bytes FROM media_editorial_photo p JOIN media_editorial a ON a.id=p.article_id WHERE a.id=? AND a.state='published'");$s->execute([$id]);$r=$s->fetch();
    if(!$r||!is_string($r['data'])||strlen($r['data'])!==(int)$r['bytes']||strlen($r['data'])>1500000||substr($r['data'],0,2)!=="\xff\xd8")mediaPublicFail(404);
    header('Content-Type: image/jpeg');header('Content-Length: '.strlen($r['data']));echo $r['data'];exit;
  }
  $rows=$db->query("SELECT a.id,a.title,a.body,a.category,a.kind,a.language,a.link,a.credit,a.ad_label,a.published,EXISTS(SELECT 1 FROM media_editorial_photo p WHERE p.article_id=a.id) AS photo FROM media_editorial a WHERE a.state='published' AND a.published IS NOT NULL ORDER BY a.published DESC,a.id LIMIT 30")->fetchAll();
  header('Content-Type: application/json; charset=UTF-8');
  echo json_encode(['available'=>true,'items'=>$rows],JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
}catch(Throwable $e){mediaPublicFail(503);}
