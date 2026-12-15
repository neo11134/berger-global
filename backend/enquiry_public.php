<?php
declare(strict_types=1);
umask(0077);
require_once __DIR__.'/enquiry_lib.php';
header('Cache-Control: no-store');
header('Content-Type: application/json; charset=UTF-8');
header('X-Content-Type-Options: nosniff');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");
function reply(int $status,array $body): never {http_response_code($status);echo json_encode($body,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);exit;}
$policy=getenv('BERGER_ENQUIRY_POLICY')?:'';$operator=getenv('BERGER_ENQUIRY_OPERATOR')?:'';$policyUrl=getenv('BERGER_ENQUIRY_POLICY_URL')?:'';$secret=getenv('BERGER_ENQUIRY_HMAC')?:'';
$parts=parse_url($policyUrl);
if(getenv('BERGER_ENQUIRY_ENABLE')!=='1'||empty($_SERVER['HTTPS'])||$_SERVER['HTTPS']==='off'||!preg_match('/^[A-Za-z0-9._-]{1,48}$/D',$policy)||trim($operator)===''||strlen($operator)>500||!preg_match('//u',$operator)||!preg_match('/^[a-fA-F0-9]{64}$/D',$secret)||!is_array($parts)||($parts['scheme']??'')!=='https'||($parts['host']??'')!=='berger-global.com'||empty($parts['path'])||isset($parts['user'])||isset($parts['pass'])||isset($parts['port']))reply(404,['available'=>false]);
try{$db=enquiryOpen(getenv('BERGER_ACCOUNT_STATE')?:'');}catch(Throwable $e){reply(503,['available'=>false]);}
$method=$_SERVER['REQUEST_METHOD']??'';
if($method==='GET')reply(200,['available'=>true,'operator'=>$operator,'policy'=>$policy,'policy_url'=>$policyUrl,'retention_days'=>90]);
if($method!=='POST')reply(405,['ok'=>false]);
if(($_SERVER['HTTP_ORIGIN']??'')!=='https://berger-global.com'||isset($_SERVER['HTTP_SEC_FETCH_SITE'])&&$_SERVER['HTTP_SEC_FETCH_SITE']!=='same-origin')reply(403,['ok'=>false]);
if(strtolower(trim(explode(';',$_SERVER['CONTENT_TYPE']??'')[0]))!=='application/json')reply(415,['ok'=>false]);
if((int)($_SERVER['CONTENT_LENGTH']??0)>10000)reply(413,['ok'=>false]);
$body=file_get_contents('php://input',false,null,0,10001);
if($body===false||strlen($body)>10000)reply(413,['ok'=>false]);
try{
 $raw=json_decode($body,true,16,JSON_THROW_ON_ERROR);if(!is_array($raw)||array_is_list($raw))throw new InvalidArgumentException('Invalid payload');
 // Only server connection address; do not trust user-supplied forwarding headers.
 $ip=$_SERVER['REMOTE_ADDR']??'unknown';$token=hash_hmac('sha256',$ip,hex2bin($secret));
 $id=enquirySubmit($db,$raw,$policy,$token,time());reply(201,['ok'=>true,'id'=>$id]);
}catch(OverflowException $e){reply(429,['ok'=>false]);}catch(InvalidArgumentException|JsonException $e){reply(400,['ok'=>false]);}catch(Throwable $e){reply(503,['ok'=>false]);}
