<?php
declare(strict_types=1);
// Optional, disabled by default. Keep the aggregate SQLite file outside the web root.
const EXPO_EVENTS=['view','hall','booth','market','guide','studio','live','draft'];
function expoStatsDb(): PDO {
    $dir=getenv('BERGER_ACCOUNT_STATE');$root=realpath($_SERVER['DOCUMENT_ROOT']??'');
    if(!$dir||!($dir=realpath($dir))||!is_dir($dir)||(fileperms($dir)&0077)!==0)throw new RuntimeException('Private directory required');
    if(PHP_SAPI!=='cli'&&(!$root||$dir===$root||str_starts_with($dir,$root.DIRECTORY_SEPARATOR)))throw new RuntimeException('Private directory required');
    $path=$dir.'/expo_stats.sqlite';
    if(is_link($path))throw new RuntimeException('Invalid storage');
    umask(0077);
    $db=new PDO('sqlite:'.$path,null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
    $db->exec('PRAGMA busy_timeout=3000');
    $db->exec('CREATE TABLE IF NOT EXISTS counts(day TEXT NOT NULL,event TEXT NOT NULL,hall INTEGER NOT NULL,booth INTEGER NOT NULL,n INTEGER NOT NULL,PRIMARY KEY(day,event,hall,booth))');
    return $db;
}
function expoStatsEvent(PDO $db,array $v): void {
    $keys=array_keys($v);sort($keys);
    if($keys!==['booth','event','hall']||!is_string($v['event'])||!in_array($v['event'],EXPO_EVENTS,true)||!is_int($v['hall'])||!is_int($v['booth']))throw new InvalidArgumentException('Invalid event');
    $event=$v['event'];$hall=$v['hall'];$booth=$v['booth'];
    if($hall< -1||$hall>5||$booth< -1||$booth>3||($booth>=0&&$hall<0))throw new InvalidArgumentException('Invalid location');
    if($event==='booth'){if($hall<0||$booth<0)throw new InvalidArgumentException('Invalid booth');}
    elseif($event==='hall'){if($hall<0||$booth!==-1)throw new InvalidArgumentException('Invalid hall');}
    elseif($event==='draft'){if($hall<0||$booth!==-1)throw new InvalidArgumentException('Invalid draft');}
    elseif($hall!==-1||$booth!==-1)throw new InvalidArgumentException('Invalid aggregate');
    $day=gmdate('Y-m-d');$db->beginTransaction();
    try{
      $s=$db->prepare('DELETE FROM counts WHERE day<?');$s->execute([gmdate('Y-m-d',time()-89*86400)]);
      // Fixed cardinality and a daily cap per bucket; this is not bot detection.
      $s=$db->prepare('INSERT INTO counts VALUES(?,?,?,?,1) ON CONFLICT(day,event,hall,booth) DO UPDATE SET n=MIN(n+1,100000)');$s->execute([$day,$event,$hall,$booth]);$db->commit();
    }catch(Throwable $x){if($db->inTransaction())$db->rollBack();throw $x;}
}
function expoStatsEndpoint(): never {
    header('Cache-Control: no-store');header('X-Content-Type-Options: nosniff');
    if(getenv('BERGER_EXPO_ANALYTICS')!=='1'){http_response_code(404);exit;}
    if(!in_array($_SERVER['HTTPS']??'',['on','1'],true)){http_response_code(403);exit;}
    // An explicit opt-in client requests status before sending events. No cookies are needed.
    if($_SERVER['REQUEST_METHOD']==='GET'){header('Content-Type: application/json');echo '{"enabled":true}';exit;}
    if($_SERVER['REQUEST_METHOD']!=='POST'||($_SERVER['HTTP_ORIGIN']??'')!=='https://berger-global.com'||($_SERVER['HTTP_SEC_FETCH_SITE']??'same-origin')!=='same-origin'){http_response_code(403);exit;}
    if(strtolower(trim(explode(';',$_SERVER['CONTENT_TYPE']??'')[0]))!=='application/json'){http_response_code(415);exit;}
    $raw=file_get_contents('php://input',false,null,0,513);
    if($raw===false||strlen($raw)>512){http_response_code(413);exit;}
    try{$v=json_decode($raw,true,8,JSON_THROW_ON_ERROR);if(!is_array($v))throw new InvalidArgumentException('Invalid payload');expoStatsEvent(expoStatsDb(),$v);http_response_code(204);}
    catch(InvalidArgumentException|JsonException $x){http_response_code(400);}
    catch(Throwable $x){http_response_code(503);}exit;
}
if(PHP_SAPI!=='cli'&&defined('BERGER_EXPO_STATS_ENDPOINT'))expoStatsEndpoint();
