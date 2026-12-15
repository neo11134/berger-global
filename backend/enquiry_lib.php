<?php
declare(strict_types=1);
// Private storage module. No personal data in the public repository.
const ENQUIRY_STATES=['new'=>'Новая','review'=>'В работе','closed'=>'Завершена'];
function enquiryOpen(string $dir): PDO {
    $real=realpath($dir);$root=realpath($_SERVER['DOCUMENT_ROOT']??'/nonexistent');
    if(!$real||!is_dir($real)||(fileperms($real)&0077)!==0||($root&&($real===$root||str_starts_with($real,$root.DIRECTORY_SEPARATOR))))throw new RuntimeException('Private state required');
    $path=$real.'/enquiries.sqlite';if(is_link($path))throw new RuntimeException('Unsafe database');
    $db=new PDO('sqlite:'.$path,null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
    $db->exec("PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS enquiries(id TEXT PRIMARY KEY,request_key TEXT NOT NULL UNIQUE,payload_hash TEXT NOT NULL,email TEXT NOT NULL,company TEXT NOT NULL,topic TEXT NOT NULL,message TEXT NOT NULL,policy TEXT NOT NULL,state TEXT NOT NULL DEFAULT 'new',version INTEGER NOT NULL DEFAULT 1,created INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS enquiries_created ON enquiries(created);
    CREATE TABLE IF NOT EXISTS enquiry_limits(bucket TEXT PRIMARY KEY,hour INTEGER NOT NULL,n INTEGER NOT NULL);");
    return $db;
}
function enquiryText(array $a,string $key,int $max,bool $required=true): string {
    $v=$a[$key]??'';
    if(!is_string($v)||strlen($v)>$max||!preg_match('//u',$v)||preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/',$v))throw new InvalidArgumentException('Invalid field');
    $v=trim($v);if($required&&$v==='')throw new InvalidArgumentException('Required field');return $v;
}
function enquiryRun(PDO $db,string $sql,array $args=[]): PDOStatement {$s=$db->prepare($sql);$s->execute($args);return $s;}
function enquiryPurge(PDO $db,int $now): void {
    enquiryRun($db,'DELETE FROM enquiries WHERE created<?',[$now-90*86400]);
    enquiryRun($db,'DELETE FROM enquiry_limits WHERE hour<?',[intdiv($now,3600)-2]);
}
function enquirySubmit(PDO $db,array $raw,string $policy,string $ipToken,int $now): string {
    if(count(array_diff(array_keys($raw),['email','company','topic','message','policy','consent','request_key','website']))||($raw['consent']??null)!==true||($raw['policy']??null)!==$policy||($raw['website']??'')!=='')throw new InvalidArgumentException('Invalid consent or fields');
    $email=enquiryText($raw,'email',254);$company=enquiryText($raw,'company',360,false);
    $topic=enquiryText($raw,'topic',32);$message=enquiryText($raw,'message',6000);$key=enquiryText($raw,'request_key',32);
    if(!filter_var($email,FILTER_VALIDATE_EMAIL)||!in_array($topic,['trade','supplier','expo','ai','engineering','home','tender','media','other'],true)||!preg_match('/^[a-f0-9]{32}$/D',$key)||!preg_match('/^[a-f0-9]{64}$/D',$ipToken))throw new InvalidArgumentException('Invalid enquiry');
    $hash=hash('sha256',json_encode([$email,$company,$topic,$message,$policy],JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR));
    $hour=intdiv($now,3600);$db->exec('BEGIN IMMEDIATE');
    try{
      enquiryPurge($db,$now);
      $prior=enquiryRun($db,'SELECT id,payload_hash FROM enquiries WHERE request_key=?',[$key])->fetch();
      if($prior){if(!hash_equals($prior['payload_hash'],$hash))throw new InvalidArgumentException('Request key conflict');$db->exec('COMMIT');return $prior['id'];}
      foreach(['ip:'.$ipToken=>5,'global'=>100] as $bucket=>$max){
        $r=enquiryRun($db,'SELECT hour,n FROM enquiry_limits WHERE bucket=?',[$bucket])->fetch();
        if($r&&(int)$r['hour']===$hour&&(int)$r['n']>=$max)throw new OverflowException('Rate limit');
        $n=$r&&(int)$r['hour']===$hour?(int)$r['n']+1:1;
        enquiryRun($db,'INSERT INTO enquiry_limits(bucket,hour,n) VALUES(?,?,?) ON CONFLICT(bucket) DO UPDATE SET hour=excluded.hour,n=excluded.n',[$bucket,$hour,$n]);
      }
      $id=bin2hex(random_bytes(16));
      enquiryRun($db,'INSERT INTO enquiries(id,request_key,payload_hash,email,company,topic,message,policy,created) VALUES(?,?,?,?,?,?,?,?,?)',[$id,$key,$hash,$email,$company,$topic,$message,$policy,$now]);
      $db->exec('COMMIT');return $id;
    }catch(Throwable $x){$db->exec('ROLLBACK');throw $x;}
}
function enquiryAdminChange(PDO $db,array $raw,bool $remove=false): void {
    $id=enquiryText($raw,'id',32);$v=$raw['version']??'';
    if(!preg_match('/^[a-f0-9]{32}$/D',$id)||!is_string($v)||!preg_match('/^[1-9][0-9]{0,8}$/D',$v))throw new InvalidArgumentException('Invalid record');
    if($remove){if(($raw['confirm']??'')!=='1'||enquiryRun($db,'DELETE FROM enquiries WHERE id=? AND version=?',[$id,(int)$v])->rowCount()!==1)throw new InvalidArgumentException('Confirm deletion or stale record');return;}
    $state=enquiryText($raw,'state',16);$from=['review'=>'new','closed'=>'review'];
    if(!isset($from[$state])||enquiryRun($db,'UPDATE enquiries SET state=?,version=version+1 WHERE id=? AND version=? AND state=?',[$state,$id,(int)$v,$from[$state]])->rowCount()!==1)throw new InvalidArgumentException('Invalid transition or stale record');
}
