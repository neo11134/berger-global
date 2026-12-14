<?php
declare(strict_types=1);
// Staging only. Requires PHP 8.1+, PDO SQLite, HTTPS, private state directory.
umask(0077);
const PRODUCTS = ['DENTAL_PROFIT'=>4990,'DENTAL_CONTROL'=>7990,'AUTO_CONTROL'=>7990,'AUTO_DESIGN'=>3990,'BUSINESS_CONTROL'=>6990,'TENDER'=>5990,'TRADE'=>7990,'BUILD_PRO'=>4990,'OFFICE'=>3990,'EXPO_SYSTEM'=>14990];
const STATES=['new','review','accepted','closed','cancelled'];
function fail(int $code,string $message): never {
    if(PHP_SAPI==='cli'){fwrite(STDERR,$message.PHP_EOL);exit(1);}
    http_response_code($code);header('Content-Type: text/plain; charset=UTF-8');echo $message;exit;
}
function e(string $s): string {return htmlspecialchars($s,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');}
function quote(array $ids): array {
    $ids=array_values(array_unique($ids));sort($ids);
    if(!$ids||count($ids)>count(PRODUCTS))throw new InvalidArgumentException('Choose products');
    $total=0;foreach($ids as $id){if(!is_string($id)||!isset(PRODUCTS[$id]))throw new InvalidArgumentException('Unknown product');$total+=PRODUCTS[$id];}
    return [$ids,count($ids)===count(PRODUCTS)?min($total,49990):$total];
}
if(PHP_SAPI==='cli'&&($argv[1]??'')==='test'){
    if(quote(array_keys(PRODUCTS))[1]!==49990||quote(['DENTAL_PROFIT','DENTAL_CONTROL'])[1]!==12980||quote(['OFFICE','OFFICE'])[1]!==3990)exit(1);
    try{quote(['UNKNOWN']);exit(1);}catch(InvalidArgumentException $x){}
    echo "Pricing checks passed\n";exit;
}
$dir=getenv('BERGER_ACCOUNT_STATE');
$root=realpath($_SERVER['DOCUMENT_ROOT']??'');
if(!$dir||!is_dir($dir)||!($dir=realpath($dir)))fail(503,'Account service not configured');
if(PHP_SAPI!=='cli'&&(!$root||$dir===$root||str_starts_with($dir,$root.DIRECTORY_SEPARATOR)))fail(503,'Private storage required');
if((fileperms($dir)&0077)!==0)fail(503,'Private storage must have permissions 0700');
if(!extension_loaded('pdo_sqlite'))fail(503,'Database driver unavailable');
try{
    $db=new PDO('sqlite:'.$dir.'/accounts.sqlite',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
    $db->exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000');
    $db->exec("CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT NOT NULL UNIQUE,hash TEXT NOT NULL,enabled INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),products TEXT NOT NULL,total INTEGER NOT NULL,status TEXT NOT NULL,created INTEGER NOT NULL,request_id TEXT NOT NULL,UNIQUE(user_id,request_id));
    CREATE TABLE IF NOT EXISTS attempts(bucket TEXT PRIMARY KEY,started INTEGER NOT NULL,count INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS admins(user_id INTEGER PRIMARY KEY REFERENCES users(id));
    CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,actor TEXT NOT NULL,action TEXT NOT NULL,target TEXT NOT NULL,created INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS orders_user_created ON orders(user_id,created);
    CREATE INDEX IF NOT EXISTS orders_status_created ON orders(status,created);
    CREATE TABLE IF NOT EXISTS payment_confirmations(order_id TEXT PRIMARY KEY REFERENCES orders(id), reference TEXT NOT NULL UNIQUE, amount INTEGER NOT NULL, confirmed INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS licenses(id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id), product TEXT NOT NULL, issued INTEGER NOT NULL, revoked INTEGER, UNIQUE(order_id,product));
    CREATE INDEX IF NOT EXISTS licenses_order ON licenses(order_id);
    CREATE TABLE IF NOT EXISTS releases(product TEXT PRIMARY KEY, version TEXT NOT NULL, sha256 TEXT NOT NULL, bytes INTEGER NOT NULL, published INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS refunds(order_id TEXT PRIMARY KEY REFERENCES payment_confirmations(order_id), reference TEXT NOT NULL UNIQUE, amount INTEGER NOT NULL, confirmed INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS crm_companies(id TEXT PRIMARY KEY,company TEXT NOT NULL,kind TEXT NOT NULL,market TEXT NOT NULL,industry TEXT NOT NULL,stage TEXT NOT NULL,next_step TEXT NOT NULL,due TEXT NOT NULL,notes TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,updated INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS crm_stage_updated ON crm_companies(stage,updated);
    CREATE TABLE IF NOT EXISTS trade_quotes(id TEXT PRIMARY KEY,company_id TEXT NOT NULL REFERENCES crm_companies(id),title TEXT NOT NULL,currency TEXT NOT NULL,quantity INTEGER NOT NULL,unit_minor INTEGER NOT NULL,shipping_minor INTEGER NOT NULL,other_minor INTEGER NOT NULL,total_minor INTEGER NOT NULL,valid_until TEXT NOT NULL,notes TEXT NOT NULL,created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS trade_contracts(id TEXT PRIMARY KEY,quote_id TEXT NOT NULL REFERENCES trade_quotes(id),reference TEXT NOT NULL UNIQUE,stage TEXT NOT NULL,due TEXT NOT NULL,notes TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,updated INTEGER NOT NULL)");

}catch(Throwable $x){fail(503,'Account service temporarily unavailable');}
function query(string $sql,array $args=[]): PDOStatement {global $db;$s=$db->prepare($sql);$s->execute($args);return $s;}
function audit(string $actor,string $action,string $target): void {
    query('INSERT INTO audit(actor,action,target,created) VALUES(?,?,?,?)',[$actor,$action,$target,time()]);
}
function changeOrder(string $id,string $state,string $actor): bool {
    global $db;
    if(!preg_match('/^[a-f0-9]{32}$/D',$id)||!in_array($state,STATES,true))return false;
    $allowed=['new'=>['review','cancelled'],'review'=>['accepted','cancelled'],'accepted'=>['closed','cancelled'],'closed'=>[],'cancelled'=>[]];
    $db->beginTransaction();
    try {
        $row=query('SELECT status FROM orders WHERE id=?',[$id])->fetch();
        if(!$row||!in_array($state,$allowed[$row['status']]??[],true)){$db->rollBack();return false;}
        $changed=query('UPDATE orders SET status=? WHERE id=? AND status=?',[$state,$id,$row['status']])->rowCount();
        if($changed!==1){$db->rollBack();return false;}
        if($state==='cancelled'){
            query('UPDATE licenses SET revoked=? WHERE order_id=? AND revoked IS NULL',[time(),$id]);
            audit($actor,'license:revoke-cancelled-order',$id);
        }
        audit($actor,'order:'.$row['status'].'->'.$state,$id);
        $db->commit();return true;
    } catch(Throwable $x){if($db->inTransaction())$db->rollBack();throw $x;}
}
// Manual reconciliation only. A CLI operator must verify actual settlement externally.
function confirmPayment(string $id,string $reference,int $amount): bool {
    global $db;
    if(!preg_match('/^[a-f0-9]{32}$/D',$id)||!preg_match('/^[A-Za-z0-9_.:-]{4,100}$/D',$reference)||$amount<=0)return false;
    $db->beginTransaction();
    try{
        $o=query('SELECT total,status FROM orders WHERE id=?',[$id])->fetch();
        if(!$o||!in_array($o['status'],['accepted','closed'],true)||(int)$o['total']!==$amount){$db->rollBack();return false;}
        $prior=query('SELECT reference,amount FROM payment_confirmations WHERE order_id=?',[$id])->fetch();
        if($prior){$db->rollBack();return $prior['reference']===$reference&&(int)$prior['amount']===$amount;}
        if(query('SELECT 1 FROM payment_confirmations WHERE reference=?',[$reference])->fetchColumn()){$db->rollBack();return false;}
        query('INSERT INTO payment_confirmations(order_id,reference,amount,confirmed) VALUES(?,?,?,?)',[$id,$reference,$amount,time()]);
        audit('cli','payment:manual-confirmation',$id);$db->commit();return true;
    }catch(Throwable $x){if($db->inTransaction())$db->rollBack();throw $x;}
}
// A refund record is an externally verified full refund, not a transfer instruction.
function recordRefund(string $id,string $reference,int $amount): bool {
    global $db;
    if(!preg_match('/^[a-f0-9]{32}$/D',$id)||!preg_match('/^[A-Za-z0-9_.:-]{4,100}$/D',$reference)||$amount<=0)return false;
    $db->beginTransaction();
    try{
        $p=query('SELECT amount,reference FROM payment_confirmations WHERE order_id=?',[$id])->fetch();
        if(!$p||(int)$p['amount']!==$amount||$p['reference']===$reference){$db->rollBack();return false;}
        $prior=query('SELECT reference,amount FROM refunds WHERE order_id=?',[$id])->fetch();
        if($prior){$db->rollBack();return $prior['reference']===$reference&&(int)$prior['amount']===$amount;}
        if(query('SELECT 1 FROM refunds WHERE reference=?',[$reference])->fetchColumn()){$db->rollBack();return false;}
        query('INSERT INTO refunds(order_id,reference,amount,confirmed) VALUES(?,?,?,?)',[$id,$reference,$amount,time()]);
        query('UPDATE licenses SET revoked=? WHERE order_id=? AND revoked IS NULL',[time(),$id]);
        audit('cli','payment:full-refund-recorded',$id);
        $db->commit();return true;
    }catch(Throwable $x){if($db->inTransaction())$db->rollBack();throw $x;}
}
function paymentLabel(string $orderId): string {
    if(query('SELECT 1 FROM refunds WHERE order_id=?',[$orderId])->fetchColumn())return 'Полный возврат подтверждён';
    if(query('SELECT 1 FROM payment_confirmations WHERE order_id=?',[$orderId])->fetchColumn())return 'Оплата подтверждена оператором';
    return 'Оплата не подтверждена';
}
function issueLicenses(string $id): bool {
    global $db;
    if(!preg_match('/^[a-f0-9]{32}$/D',$id))return false;
    $db->beginTransaction();
    try{
        $o=query('SELECT orders.products,orders.status,orders.total,payment_confirmations.amount,users.enabled FROM orders JOIN payment_confirmations ON payment_confirmations.order_id=orders.id JOIN users ON users.id=orders.user_id WHERE orders.id=? AND NOT EXISTS(SELECT 1 FROM refunds WHERE refunds.order_id=orders.id)',[$id])->fetch();
        if(!$o||!in_array($o['status'],['accepted','closed'],true)||(int)$o['enabled']!==1||(int)$o['amount']!==(int)$o['total']){$db->rollBack();return false;}
        $ids=json_decode($o['products'],true,512,JSON_THROW_ON_ERROR);
        [$ids,$ignored]=quote($ids);
        foreach($ids as $product){
            $created=query('INSERT INTO licenses(id,order_id,product,issued) VALUES(?,?,?,?) ON CONFLICT(order_id,product) DO NOTHING',[bin2hex(random_bytes(16)),$id,$product,time()])->rowCount();
            if($created) audit('cli','license:issue:'.$product,$id);
        }
        $db->commit();return true;
    }catch(Throwable $x){if($db->inTransaction())$db->rollBack();throw $x;}
}
function revokeLicense(string $id): bool {
    global $db;
    if(!preg_match('/^[a-f0-9]{32}$/D',$id))return false;
    $db->beginTransaction();
    try{
        $n=query('UPDATE licenses SET revoked=? WHERE id=? AND revoked IS NULL',[time(),$id])->rowCount();
        if($n!==1){$db->rollBack();return false;}
        audit('cli','license:revoke',$id);$db->commit();return true;
    }catch(Throwable $x){if($db->inTransaction())$db->rollBack();throw $x;}
}
// Release files are placed by a trusted operator in the private state directory.
function releasePath(string $product,string $version): ?string {
    global $dir;
    if(!isset(PRODUCTS[$product])||!preg_match('/^[0-9]+(?:\.[0-9]+){1,3}$/D',$version)||strlen($version)>32)return null;
    $folder=$dir.'/packages';
    if(is_link($folder)||!is_dir($folder)||realpath($folder)!==$folder||(fileperms($folder)&0077)!==0)return null;
    $path=$folder.'/'.$product.'-'.$version.'.zip';
    if(is_link($path)||!is_file($path)||realpath($path)!==$path||(fileperms($path)&0077)!==0)return null;
    return $path;
}
function registerRelease(string $product,string $version): bool {
    global $db;
    $path=releasePath($product,$version);if(!$path)return false;
    $size=filesize($path);if($size===false||$size<22||$size>52428800)return false;
    $fp=fopen($path,'rb');if(!$fp)return false;
    $magic=fread($fp,4);fclose($fp);
    if($magic!=="PK\x03\x04")return false;
    $hash=hash_file('sha256',$path);if($hash===false)return false;
    $db->beginTransaction();
    try{
        $previous=query('SELECT version,sha256 FROM releases WHERE product=?',[$product])->fetch();
        if($previous&&$previous['version']===$version&&$previous['sha256']!==$hash){$db->rollBack();return false;}
        query('INSERT INTO releases(product,version,sha256,bytes,published) VALUES(?,?,?,?,?) ON CONFLICT(product) DO UPDATE SET version=excluded.version,sha256=excluded.sha256,bytes=excluded.bytes,published=excluded.published',[$product,$version,$hash,$size,time()]);
        audit('cli','release:register:'.$version,$product);$db->commit();return true;
    }catch(Throwable $x){if($db->inTransaction())$db->rollBack();throw $x;}
}
function entitledRelease(int $uid,string $product): ?array {
    if(!isset(PRODUCTS[$product]))return null;
    $r=query("SELECT releases.* FROM releases WHERE product=? AND EXISTS(
      SELECT 1 FROM licenses JOIN orders ON orders.id=licenses.order_id
      JOIN users ON users.id=orders.user_id
      JOIN payment_confirmations ON payment_confirmations.order_id=orders.id
      WHERE licenses.product=releases.product AND licenses.revoked IS NULL
      AND users.id=? AND users.enabled=1 AND orders.status IN ('accepted','closed')
      AND payment_confirmations.amount=orders.total
      AND NOT EXISTS(SELECT 1 FROM refunds WHERE refunds.order_id=orders.id)
      AND NOT EXISTS(SELECT 1 FROM admins WHERE admins.user_id=users.id))",[$product,$uid])->fetch();
    return $r?:null;
}
function sendRelease(int $uid,string $product): never {
    $r=entitledRelease($uid,$product);
    if(!$r)fail(404,'Download unavailable');
    $path=releasePath($product,$r['version']);
    if(!$path)fail(503,'Package unavailable');
    $fp=fopen($path,'rb');if(!$fp)fail(503,'Package unavailable');
    $st=fstat($fp);
    if(!$st||$st['size']!==(int)$r['bytes']||$st['size']>52428800){fclose($fp);fail(503,'Package integrity check failed');}
    $ctx=hash_init('sha256');hash_update_stream($ctx,$fp);$hash=hash_final($ctx);
    if(!hash_equals($r['sha256'],$hash)||!rewind($fp)){fclose($fp);fail(503,'Package integrity check failed');}
    audit('customer:'.$uid,'release:download:'.$r['version'],$product);
    session_write_close();
    header('Content-Type: application/zip');
    header('Content-Disposition: attachment; filename="BERGER-'.$product.'-'.$r['version'].'.zip"');
    header('Content-Length: '.(int)$r['bytes']);
    fpassthru($fp);fclose($fp);exit;
}

const CRM_KINDS=['buyer'=>'Покупатель','supplier'=>'Производитель / поставщик','partner'=>'Партнёр'];
const CRM_STAGES=['new'=>'Новый контакт','contacted'=>'Связались','negotiating'=>'Переговоры','proposal'=>'Предложение','agreed'=>'Согласовано','closed'=>'Завершено','archived'=>'Архив'];
function crmInput(array $raw): array {
    $out=[];
    foreach(['company'=>240,'kind'=>32,'market'=>200,'industry'=>200,'stage'=>32,'next_step'=>600,'due'=>10,'notes'=>2400] as $key=>$limit){
        $value=$raw[$key]??'';
        if(!is_string($value)||strlen($value)>$limit||!preg_match('//u',$value)||preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/',$value))throw new InvalidArgumentException('Invalid field');
        $out[$key]=trim($value);
    }
    if($out['company']===''||!isset(CRM_KINDS[$out['kind']],CRM_STAGES[$out['stage']]))throw new InvalidArgumentException('Invalid company or stage');
    if($out['due']!==''){
        $d=DateTimeImmutable::createFromFormat('!Y-m-d',$out['due']);
        if(!$d||$d->format('Y-m-d')!==$out['due'])throw new InvalidArgumentException('Invalid date');
    }
    return $out;
}
function crmSave(array $raw,string $actor): string {
    global $db;
    $v=crmInput($raw);$id=$raw['crm_id']??'';
    if(!is_string($id)||($id!==''&&!preg_match('/^[a-f0-9]{32}$/D',$id)))throw new InvalidArgumentException('Invalid ID');
    $values=array_values($v);$db->beginTransaction();
    try{
        if($id===''){
            $id=bin2hex(random_bytes(16));
            query('INSERT INTO crm_companies(id,company,kind,market,industry,stage,next_step,due,notes,updated) VALUES(?,?,?,?,?,?,?,?,?,?)',[$id,...$values,time()]);
            audit($actor,'crm:create',$id);
        }else{
            $version=filter_var($raw['version']??'',FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
            if($version===false)throw new InvalidArgumentException('Invalid version');
            $n=query('UPDATE crm_companies SET company=?,kind=?,market=?,industry=?,stage=?,next_step=?,due=?,notes=?,updated=?,version=version+1 WHERE id=? AND version=?',[...$values,time(),$id,$version])->rowCount();
            if($n!==1)throw new InvalidArgumentException('Record changed or not found');
            audit($actor,'crm:update',$id);
        }
        $db->commit();return $id;
    }catch(Throwable $x){if($db->inTransaction())$db->rollBack();throw $x;}
}
function crmFields(array $r): void {
    foreach(['company'=>'Компания','market'=>'Страна / рынок','industry'=>'Отрасль','next_step'=>'Следующее действие'] as $key=>$label){
        echo '<label>'.e($label).'<input name="'.e($key).'" value="'.e($r[$key]??'').'" '.($key==='company'?'required ':'').'maxlength="'.(['company'=>120,'market'=>100,'industry'=>100,'next_step'=>300][$key]).'"></label>';
    }
    foreach(['kind'=>CRM_KINDS,'stage'=>CRM_STAGES] as $key=>$choices){
        echo '<label>'.($key==='kind'?'Тип':'Этап').'<select name="'.e($key).'">';
        foreach($choices as $k=>$label)echo '<option value="'.e($k).'" '.(($r[$key]??'')===$k?'selected':'').'>'.e($label).'</option>';
        echo '</select></label>';
    }
    echo '<label>Дата следующего действия<input type="date" name="due" value="'.e($r['due']??'').'"></label>';
    echo '<label>Деловые заметки<textarea name="notes" rows="3" maxlength="1200">'.e($r['notes']??'').'</textarea></label>';
}


const TRADE_CURRENCIES=['RUB','USD','EUR','CNY'];
const CONTRACT_STAGES=['draft'=>'Проект','review'=>'Согласование','signed'=>'Подписан вне системы','fulfilled'=>'Исполнен','cancelled'=>'Отменён'];
function tradeText(array $raw,string $key,int $max,bool $required=false): string {
    $v=$raw[$key]??'';
    if(!is_string($v)||strlen($v)>$max||!preg_match('//u',$v)||preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/',$v))throw new InvalidArgumentException('Invalid text');
    $v=trim($v);if($required&&$v==='')throw new InvalidArgumentException('Required field');return $v;
}
function tradeDate(array $raw,string $key): string {
    $v=tradeText($raw,$key,10);
    if($v!==''){$d=DateTimeImmutable::createFromFormat('!Y-m-d',$v);if(!$d||$d->format('Y-m-d')!==$v)throw new InvalidArgumentException('Invalid date');}
    return $v;
}
// Integer minor units; do not use binary floating-point for money.
function tradeMoney(array $raw,string $key): int {
    $v=tradeText($raw,$key,16,true);
    if(!preg_match('/^(0|[1-9][0-9]{0,7})(?:[.,]([0-9]{1,2}))?$/D',$v,$m))throw new InvalidArgumentException('Invalid amount');
    return (int)$m[1]*100+(int)str_pad($m[2]??'',2,'0');
}
function tradeFormat(int $minor): string {return number_format(intdiv($minor,100),0,',',' ').','.str_pad((string)($minor%100),2,'0',STR_PAD_LEFT);}
function tradeQuote(array $raw,string $actor): string {
    global $db;
    $cid=tradeText($raw,'company_id',32,true);
    $title=tradeText($raw,'title',240,true);
    $currency=tradeText($raw,'currency',3,true);
    $qty=filter_var($raw['quantity']??null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1,'max_range'=>100000]]);
    if(!preg_match('/^[a-f0-9]{32}$/D',$cid)||!in_array($currency,TRADE_CURRENCIES,true)||$qty===false||PHP_INT_SIZE<8)throw new InvalidArgumentException('Invalid quote');
    $unit=tradeMoney($raw,'unit');$shipping=tradeMoney($raw,'shipping');$other=tradeMoney($raw,'other');
    $total=$qty*$unit+$shipping+$other;
    if($unit<=0||$total>99999999999999)throw new InvalidArgumentException('Invalid total');
    $until=tradeDate($raw,'valid_until');$notes=tradeText($raw,'notes',2400);
    $id=bin2hex(random_bytes(16));$db->beginTransaction();
    try{
        if(!query("SELECT 1 FROM crm_companies WHERE id=? AND stage<>'archived'",[$cid])->fetchColumn())throw new InvalidArgumentException('Unknown company');
        query('INSERT INTO trade_quotes VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',[$id,$cid,$title,$currency,$qty,$unit,$shipping,$other,$total,$until,$notes,time()]);
        audit($actor,'trade:quote-create',$id);$db->commit();return $id;
    }catch(Throwable $x){if($db->inTransaction())$db->rollBack();throw $x;}
}
function tradeContract(array $raw,string $actor): string {
    global $db;
    $qid=tradeText($raw,'quote_id',32,true);$id=tradeText($raw,'contract_id',32);
    $ref=tradeText($raw,'reference',160,true);$stage=tradeText($raw,'stage',32,true);
    $due=tradeDate($raw,'due');$notes=tradeText($raw,'notes',2400);
    if(!preg_match('/^[a-f0-9]{32}$/D',$qid)||($id!==''&&!preg_match('/^[a-f0-9]{32}$/D',$id))||!isset(CONTRACT_STAGES[$stage]))throw new InvalidArgumentException('Invalid contract');
    $db->beginTransaction();
    try{
        if(!query('SELECT 1 FROM trade_quotes WHERE id=?',[$qid])->fetchColumn())throw new InvalidArgumentException('Unknown quote');
        if(query('SELECT 1 FROM trade_contracts WHERE reference=? AND id<>?',[$ref,$id])->fetchColumn())throw new InvalidArgumentException('Duplicate contract reference');
        if($id===''){
            if($stage!=='draft')throw new InvalidArgumentException('Start with draft');
            $id=bin2hex(random_bytes(16));query('INSERT INTO trade_contracts(id,quote_id,reference,stage,due,notes,updated) VALUES(?,?,?,?,?,?,?)',[$id,$qid,$ref,$stage,$due,$notes,time()]);
            audit($actor,'trade:contract-create',$id);
        }else{
            $version=filter_var($raw['version']??null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
            $prior=query('SELECT stage FROM trade_contracts WHERE id=? AND quote_id=? AND version=?',[$id,$qid,$version])->fetch();
            $allowed=['draft'=>['draft','review','cancelled'],'review'=>['review','draft','signed','cancelled'],'signed'=>['signed','fulfilled','cancelled'],'fulfilled'=>['fulfilled'],'cancelled'=>['cancelled']];
            if($version===false||!$prior||!in_array($stage,$allowed[$prior['stage']]??[],true))throw new InvalidArgumentException('Invalid or stale transition');
            $n=query('UPDATE trade_contracts SET reference=?,stage=?,due=?,notes=?,updated=?,version=version+1 WHERE id=? AND quote_id=? AND version=?',[$ref,$stage,$due,$notes,time(),$id,$qid,$version])->rowCount();
            if($n!==1)throw new InvalidArgumentException('Stale record');
            audit($actor,'trade:contract-update',$id);
        }
        $db->commit();return $id;
    }catch(Throwable $x){if($db->inTransaction())$db->rollBack();throw $x;}
}

function orderStateLabel(string $state): string {return ['new'=>'Новая','review'=>'На рассмотрении','accepted'=>'Согласована','closed'=>'Закрыта','cancelled'=>'Отменена'][$state]??'Неизвестно';}
if(PHP_SAPI==='cli'){
    $cmd=$argv[1]??'';
    if($cmd==='trade-test'){
        if(getenv('BERGER_TRADE_TEST')!=='1'||(int)query('SELECT COUNT(*) FROM trade_quotes')->fetchColumn()!==0)fail(400,'Disposable trade database required');
        $cid=crmSave(['company'=>'Synthetic trade company','kind'=>'buyer','stage'=>'new'],'test');
        $q=['company_id'=>$cid,'title'=>'Test equipment','currency'=>'CNY','quantity'=>'3','unit'=>'12.35','shipping'=>'2.10','other'=>'0.25','valid_until'=>'2027-01-15'];
        $id=tradeQuote($q,'test');
        if((int)query('SELECT total_minor FROM trade_quotes WHERE id=?',[$id])->fetchColumn()!==3940)exit(1);
        $q['unit']='1e6';try{tradeQuote($q,'test');exit(1);}catch(InvalidArgumentException $x){}
        $r=['quote_id'=>$id,'reference'=>'TEST-001','stage'=>'draft'];
        $k=tradeContract($r,'test');try{tradeContract($r,'test');exit(1);}catch(InvalidArgumentException $x){}
        $r['contract_id']=$k;$r['version']=1;$r['stage']='signed';
        try{tradeContract($r,'test');exit(1);}catch(InvalidArgumentException $x){}
        $r['stage']='review';tradeContract($r,'test');$r['version']=2;$r['stage']='signed';tradeContract($r,'test');
        try{tradeContract($r,'test');exit(1);}catch(InvalidArgumentException $x){}
        if(query('SELECT stage FROM trade_contracts WHERE id=?',[$k])->fetchColumn()!=='signed'||(int)query('SELECT COUNT(*) FROM trade_quotes')->fetchColumn()!==1)exit(1);
        echo "Trade money, quote, contract transitions and conflict checks passed\n";exit;
    }
    if($cmd==='crm-test'){
        if(getenv('BERGER_CRM_TEST')!=='1'||(int)query('SELECT COUNT(*) FROM crm_companies')->fetchColumn()!==0)fail(400,'Disposable CRM database required');
        $raw=['company'=>'Synthetic company','kind'=>'supplier','market'=>'Test market','industry'=>'Robotics','stage'=>'new','next_step'=>'Request catalogue','due'=>'2027-01-15','notes'=>'Test only'];
        $id=crmSave($raw,'test');
        $row=query('SELECT * FROM crm_companies WHERE id=?',[$id])->fetch();
        if(!$row||$row['stage']!=='new'||(int)$row['version']!==1)exit(1);
        $raw['crm_id']=$id;$raw['version']=1;$raw['stage']='negotiating';
        crmSave($raw,'test');
        try{crmSave($raw,'test');exit(1);}catch(InvalidArgumentException $x){}
        $raw['version']=2;$raw['due']='2027-02-31';
        try{crmSave($raw,'test');exit(1);}catch(InvalidArgumentException $x){}
        $row=query('SELECT * FROM crm_companies WHERE id=?',[$id])->fetch();
        if($row['stage']!=='negotiating'||(int)$row['version']!==2||(int)query("SELECT COUNT(*) FROM audit WHERE actor='test' AND target=?",[$id])->fetchColumn()!==2)exit(1);
        echo "CRM creation, update, conflict and validation checks passed\n";exit;
    }
    if($cmd==='init'){echo "Database initialized\n";exit;}
    if($cmd==='invite'||$cmd==='invite-admin'){
        $email=strtolower(trim($argv[2]??''));
        if(!filter_var($email,FILTER_VALIDATE_EMAIL)||strlen($email)>254)fail(400,'Invalid email');
        // Password is read from stdin, never argv. Provision using a secure non-echoing input method.
        $password=rtrim((string)fgets(STDIN),"\r\n");
        if(strlen($password)<14||strlen($password)>72)fail(400,'Password must be 14–72 bytes');
        $db->beginTransaction();
        try{
            query('INSERT INTO users(email,hash) VALUES(?,?)',[$email,password_hash($password,PASSWORD_DEFAULT)]);
            $id=(int)$db->lastInsertId();
            if($cmd==='invite-admin')query('INSERT INTO admins(user_id) VALUES(?)',[$id]);
            audit('cli',$cmd,(string)$id);$db->commit();
        }catch(Throwable $x){if($db->inTransaction())$db->rollBack();fail(400,'Account could not be created');}
        echo "Account created\n";exit;
    }
    if($cmd==='status'){
        $id=$argv[2]??'';$state=$argv[3]??'';
        if(!in_array($state,STATES,true)||!preg_match('/^[a-f0-9]{32}$/D',$id))fail(400,'Invalid status or order ID');
        if(!changeOrder($id,$state,'cli'))fail(400,'Invalid transition or unknown order');
        echo "Updated: 1\n";exit;
    }
    if($cmd==='disable'||$cmd==='enable'){
        $email=strtolower(trim($argv[2]??''));
        $row=query('SELECT id FROM users WHERE email=?',[$email])->fetch();
        if(!$row)fail(400,'Unknown account');
        $db->beginTransaction();
        try{query('UPDATE users SET enabled=? WHERE id=?',[$cmd==='enable'?1:0,$row['id']]);audit('cli',$cmd,(string)$row['id']);$db->commit();}
        catch(Throwable $x){if($db->inTransaction())$db->rollBack();throw $x;}
        echo "Updated\n";exit;
    }
    if($cmd==='confirm-payment'){
        $amount=filter_var($argv[4]??'',FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
        if($amount===false||!confirmPayment($argv[2]??'',$argv[3]??'',$amount))fail(400,'Invalid or conflicting payment confirmation');
        echo "Manual payment confirmation recorded\n";exit;
    }
    if($cmd==='record-refund'){
        $amount=filter_var($argv[4]??'',FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
        if($amount===false||!recordRefund($argv[2]??'',$argv[3]??'',$amount))fail(400,'Invalid or conflicting full refund record');
        echo "External full refund recorded; future downloads revoked\n";exit;
    }
    if($cmd==='payment-summary'){
        $paid=(int)query('SELECT COALESCE(SUM(amount),0) FROM payment_confirmations')->fetchColumn();
        $returned=(int)query('SELECT COALESCE(SUM(amount),0) FROM refunds')->fetchColumn();
        echo json_encode(['currency'=>'RUB','confirmed_payments'=>$paid,'confirmed_full_refunds'=>$returned,'net_confirmed'=>$paid-$returned],JSON_THROW_ON_ERROR)."\n";exit;
    }
    if($cmd==='issue-licenses'){
        if(!issueLicenses($argv[2]??''))fail(400,'Order not eligible for license issuance');
        echo "License records created (or already exist)\n";exit;
    }
    if($cmd==='revoke-license'){
        if(!revokeLicense($argv[2]??''))fail(400,'License not active or not found');
        echo "License revoked\n";exit;
    }
    if($cmd==='register-release'){
        if(!registerRelease($argv[2]??'',$argv[3]??''))fail(400,'Package missing, invalid or changed without new version');
        echo "Release registered\n";exit;
    }
    if($cmd==='withdraw-release'){
        $product=$argv[2]??'';if(!isset(PRODUCTS[$product]))fail(400,'Unknown product');
        $db->beginTransaction();try{query('DELETE FROM releases WHERE product=?',[$product]);audit('cli','release:withdraw',$product);$db->commit();}catch(Throwable $x){if($db->inTransaction())$db->rollBack();throw $x;}
        echo "Release withdrawn\n";exit;
    }
    fail(400,'Commands: test, init, invite, invite-admin, status, disable, enable, confirm-payment, record-refund ORDER_ID REFERENCE RUBLES, payment-summary, issue-licenses, revoke-license, register-release PRODUCT VERSION, withdraw-release PRODUCT');
}
if(($_SERVER['HTTPS']??'')!=='on'&&($_SERVER['HTTPS']??'')!=='1')fail(403,'HTTPS required');
header('Cache-Control: no-store, private');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
header('Content-Type: text/html; charset=UTF-8');
if(!is_dir($dir.'/sessions')&&!mkdir($dir.'/sessions',0700,true)&&!is_dir($dir.'/sessions'))fail(503,'Session storage unavailable');
ini_set('session.use_strict_mode','1');ini_set('session.use_only_cookies','1');ini_set('session.gc_maxlifetime','1800');
session_save_path($dir.'/sessions');session_name('BERGER_ACCOUNT');
session_set_cookie_params(['lifetime'=>0,'path'=>'/account.php','secure'=>true,'httponly'=>true,'samesite'=>'Strict']);
session_start();
if(isset($_SESSION['last'])&&time()-(int)$_SESSION['last']>1800){$_SESSION=[];session_regenerate_id(true);}
$_SESSION['last']=time();$_SESSION['csrf']??=bin2hex(random_bytes(32));
function redirect(): never {header('Location: /account.php',true,303);exit;}
function throttle(string $bucket): bool {
    global $db;$now=time();
    $db->exec('BEGIN IMMEDIATE');
    try{
        query('DELETE FROM attempts WHERE started < ?',[$now-900]);
        $row=query('SELECT count FROM attempts WHERE bucket=?',[$bucket])->fetch();
        if($row&&(int)$row['count']>=10){$db->exec('COMMIT');return false;}
        query('INSERT INTO attempts(bucket,started,count) VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET count=count+1',[$bucket,$now]);
        $db->exec('COMMIT');return true;
    }catch(Throwable $x){$db->exec('ROLLBACK');throw $x;}
}
$user=isset($_SESSION['uid'])?query('SELECT id,email,EXISTS(SELECT 1 FROM admins WHERE user_id=users.id) AS is_admin FROM users WHERE id=? AND enabled=1',[(int)$_SESSION['uid']])->fetch():false;
if(!$user)unset($_SESSION['uid']);
$error='';
if($_SERVER['REQUEST_METHOD']==='POST'){
    if(!is_string($_POST['csrf']??null)||!hash_equals($_SESSION['csrf'],$_POST['csrf']))fail(403,'Invalid request');
    $action=$_POST['action']??'';
    if($action==='login'&&!$user){
        $email=is_string($_POST['email']??null)?strtolower(trim($_POST['email'])):'';
        $password=is_string($_POST['password']??null)?$_POST['password']:'';
        if(strlen($email)>254||strlen($password)>72)fail(400,'Invalid request');
        $ip=hash('sha256','ip:'.($_SERVER['REMOTE_ADDR']??'unknown'));
        $account=hash('sha256','account:'.$email);
        if(!throttle($ip)||!throttle($account))fail(429,'Too many attempts. Try later.');
        $row=query('SELECT id,hash FROM users WHERE email=? AND enabled=1',[$email])->fetch();
        $hash=$row?$row['hash']:'$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2uheWG/igi.';
        $ok=password_verify($password,$hash);
        if($row&&$ok){session_regenerate_id(true);$_SESSION=['uid'=>(int)$row['id'],'last'=>time(),'csrf'=>bin2hex(random_bytes(32))];redirect();}
        $error='Неверный email или пароль.';
    }elseif($action==='logout'&&$user){
        $_SESSION=[];session_destroy();setcookie(session_name(),'', ['expires'=>time()-3600,'path'=>'/account.php','secure'=>true,'httponly'=>true,'samesite'=>'Strict']);redirect();
    }elseif(in_array($action,['trade_quote','trade_contract'],true)&&$user&&(int)$user['is_admin']===1){
        try{if($action==='trade_quote')tradeQuote($_POST,'admin:'.$user['id']);else tradeContract($_POST,'admin:'.$user['id']);}catch(InvalidArgumentException $x){fail(400,'Invalid or stale trade record. Reload and verify fields.');}
        header('Location: /account.php#trade',true,303);exit;
    }elseif($action==='crm_save'&&$user&&(int)$user['is_admin']===1){
        try{crmSave($_POST,'admin:'.$user['id']);}catch(InvalidArgumentException $x){fail(400,'Invalid or stale CRM record. Reload and verify fields.');}
        header('Location: /account.php#crm',true,303);exit;
    }elseif($action==='admin_status'&&$user&&(int)$user['is_admin']===1){
        $id=$_POST['order_id']??null;$state=$_POST['state']??null;
        if(!is_string($id)||!is_string($state)||!changeOrder($id,$state,'admin:'.$user['id']))fail(400,'Invalid order transition');
        redirect();
    }elseif($action==='download'&&$user&&(int)$user['is_admin']===0){
        $product=$_POST['product']??null;if(!is_string($product))fail(400,'Invalid product');
        sendRelease((int)$user['id'],$product);
    }elseif($action==='order'&&$user&&(int)$user['is_admin']===0){
        $items=$_POST['products']??[];$rid=$_POST['request_id']??'';
        if(!is_array($items)||count($items)>10||!is_string($rid)||!preg_match('/^[a-f0-9]{32}$/D',$rid)||count(array_filter($items,'is_string'))!==count($items))fail(400,'Invalid order');
        try{[$ids,$total]=quote($items);}catch(InvalidArgumentException $x){fail(400,'Invalid product selection');}
        if((int)query('SELECT COUNT(*) FROM orders WHERE user_id=? AND created>?',[$user['id'],time()-86400])->fetchColumn()>=20)fail(429,'Order limit reached');
        query('INSERT INTO orders(id,user_id,products,total,status,created,request_id) VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id,request_id) DO NOTHING',[bin2hex(random_bytes(16)),$user['id'],json_encode($ids,JSON_THROW_ON_ERROR),$total,'new',time(),$rid]);
        redirect();
    }else fail(400,'Unknown action');
}elseif($_SERVER['REQUEST_METHOD']!=='GET')fail(405,'Method not allowed');
$csrf=e($_SESSION['csrf']);
?><!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>BERGER — кабинет клиента</title><style>body{margin:0;background:#eff4f8;color:#102a43;font:16px/1.5 system-ui}header{background:#102a43;color:#fff;padding:22px}main{max-width:900px;margin:auto;padding:20px}section{background:white;border:1px solid #d5e0e9;padding:24px;margin:16px 0}label{display:block;margin:10px 0}input:not([type=checkbox]){width:100%;box-sizing:border-box;padding:12px;border:1px solid #aab9c8}textarea,select{width:100%;box-sizing:border-box;padding:10px;border:1px solid #aab9c8;font:inherit}details{margin:12px 0}summary{cursor:pointer;font-weight:600}button{background:#226b9b;color:white;border:0;padding:12px 20px;font:inherit;cursor:pointer}small{color:#52697d}a{color:inherit}article{border-top:1px solid #d5e0e9;padding:12px 0;overflow-wrap:anywhere}</style></head><body><header><a href="/">BERGER GLOBAL</a><h1>Кабинет клиента</h1></header><main>
<?php if(!$user):?><section><h2>Вход по приглашению</h2><p>Доступ предоставляется командой BERGER. Самостоятельная регистрация пока закрыта.</p><?php if($error):?><p role="alert"><?=e($error)?></p><?php endif;?><form method="post"><input type="hidden" name="csrf" value="<?=$csrf?>"><input type="hidden" name="action" value="login"><label>Email<input type="email" name="email" required maxlength="254" autocomplete="username"></label><label>Пароль<input type="password" name="password" required autocomplete="current-password"></label><button>Войти</button></form></section>
<?php else:?><section><p><?=e($user['email'])?></p><form method="post"><input type="hidden" name="csrf" value="<?=$csrf?>"><input type="hidden" name="action" value="logout"><button>Выйти</button></form></section><?php if((int)$user['is_admin']===1):?>
<section id="crm"><h2>BERGER CRM — международные партнёры</h2><p>Внутренний реестр компаний и переговоров. Не вводите персональные контакты, пароли, медицинские или платёжные данные. Суммы договоров и поступлений здесь не рассчитываются.</p>
<?php $crmStats=query("SELECT stage,COUNT(*) AS n FROM crm_companies GROUP BY stage")->fetchAll();foreach($crmStats as $s):?><p><?=e(CRM_STAGES[$s['stage']]??'Неизвестно')?>: <?=(int)$s['n']?></p><?php endforeach;?>
<?php $today=gmdate('Y-m-d');$dueCount=(int)query("SELECT COUNT(*) FROM crm_companies WHERE due<>'' AND due<=? AND stage NOT IN ('closed','archived')",[$today])->fetchColumn();?><p><strong>Действия на сегодня и просроченные (UTC): <?=$dueCount?></strong></p>
<details><summary>Добавить компанию</summary><form method="post"><input type="hidden" name="csrf" value="<?=$csrf?>"><input type="hidden" name="action" value="crm_save"><?php crmFields([]);?><button>Сохранить компанию</button></form></details>
<form method="get" action="/account.php#crm"><label>Этап <select name="crm_stage"><option value="">Все</option><?php foreach(CRM_STAGES as $k=>$label):?><option value="<?=e($k)?>" <?=($_GET['crm_stage']??'')===$k?'selected':''?>><?=e($label)?></option><?php endforeach;?></select></label><button>Показать</button></form>
<?php $cf=$_GET['crm_stage']??'';if(!is_string($cf)||($cf!==''&&!isset(CRM_STAGES[$cf])))fail(400,'Invalid CRM filter');
$cp=filter_var($_GET['crm_page']??1,FILTER_VALIDATE_INT,['options'=>['min_range'=>1,'max_range'=>10000]])?:1;
$cr=query('SELECT * FROM crm_companies '.($cf===''?'':'WHERE stage=? ')."ORDER BY CASE WHEN due='' THEN 1 ELSE 0 END,due ASC,updated DESC,id LIMIT 26 OFFSET ".(($cp-1)*25),$cf===''?[]:[$cf])->fetchAll();$cmore=count($cr)>25;$cr=array_slice($cr,0,25);
if(!$cr):?><p>Компаний в этой выборке пока нет.</p><?php endif;foreach($cr as $r):?>
<article><strong><?=e($r['company'])?></strong><p><?=e(CRM_KINDS[$r['kind']]??'')?> · <?=e(CRM_STAGES[$r['stage']]??'')?> · <?=e($r['market'])?></p><p><?=e($r['next_step'])?> <?=e($r['due'])?></p><details><summary>Карточка и редактирование</summary><form method="post"><input type="hidden" name="csrf" value="<?=$csrf?>"><input type="hidden" name="action" value="crm_save"><input type="hidden" name="crm_id" value="<?=e($r['id'])?>"><input type="hidden" name="version" value="<?=(int)$r['version']?>"><?php crmFields($r);?><button>Сохранить изменения</button></form></details></article>
<?php endforeach;?><p><?php if($cp>1):?><a href="?crm_stage=<?=e(rawurlencode($cf))?>&amp;crm_page=<?=$cp-1?>#crm">← Назад</a> · <?php endif;?>Страница <?=$cp?><?php if($cmore):?> · <a href="?crm_stage=<?=e(rawurlencode($cf))?>&amp;crm_page=<?=$cp+1?>#crm">Далее →</a><?php endif;?></p></section>
<section id="trade"><h2>BERGER TRADE — коммерческие расчёты</h2><p>Предварительный расчёт одной товарной позиции: количество × цена + доставка + дополнительные расходы. Все суммы в одной выбранной валюте. НДС, пошлины и конвертация не рассчитываются автоматически; учтите их отдельно при необходимости. Это не счёт, оферта или подтверждение оплаты.</p>
<?php $companies=query("SELECT id,company FROM crm_companies WHERE stage<>'archived' ORDER BY company,id LIMIT 500")->fetchAll();?>
<?php if($companies):?><details><summary>Создать коммерческий расчёт</summary><form method="post"><input type="hidden" name="csrf" value="<?=$csrf?>"><input type="hidden" name="action" value="trade_quote"><label>Компания из CRM<select name="company_id"><?php foreach($companies as $c):?><option value="<?=e($c['id'])?>"><?=e($c['company'])?></option><?php endforeach;?></select></label><label>Продукция / предложение<input name="title" maxlength="120" required></label><label>Валюта<select name="currency"><?php foreach(TRADE_CURRENCIES as $cur):?><option><?=e($cur)?></option><?php endforeach;?></select></label><label>Количество (ед.)<input type="number" min="1" max="100000" name="quantity" value="1" required></label><?php foreach(['unit'=>'Цена за единицу','shipping'=>'Доставка','other'=>'Прочие расходы'] as $key=>$label):?><label><?=e($label)?><input name="<?=e($key)?>" inputmode="decimal" maxlength="16" value="0" required></label><?php endforeach;?><label>Действительно до<input name="valid_until" type="date"></label><label>Условия и деловые примечания<textarea name="notes" maxlength="1200"></textarea></label><button>Рассчитать и сохранить</button></form></details><?php else:?><p>Сначала добавьте компанию в CRM.</p><?php endif;?>
<?php $qp=filter_var($_GET['quote_page']??1,FILTER_VALIDATE_INT,['options'=>['min_range'=>1,'max_range'=>10000]])?:1;
$quotes=query('SELECT trade_quotes.*,crm_companies.company FROM trade_quotes JOIN crm_companies ON crm_companies.id=trade_quotes.company_id ORDER BY created DESC,trade_quotes.id DESC LIMIT 26 OFFSET '.(($qp-1)*25))->fetchAll();$qm=count($quotes)>25;$quotes=array_slice($quotes,0,25);
foreach($quotes as $q):?><article><strong><?=e($q['company'])?> — <?=e($q['title'])?></strong><p>Расчёт № <?=e($q['id'])?></p><p><?=e((string)$q['quantity'])?> × <?=tradeFormat((int)$q['unit_minor'])?> + доставка <?=tradeFormat((int)$q['shipping_minor'])?> + расходы <?=tradeFormat((int)$q['other_minor'])?> <?=e($q['currency'])?></p><h3><?=tradeFormat((int)$q['total_minor'])?> <?=e($q['currency'])?></h3><p>Действительно до: <?=e($q['valid_until']?:'не указано')?></p><p><?=e($q['notes'])?></p><small>Зафиксированный предварительный расчёт; при изменении условий создайте новый.</small>
<details><summary>Создать карточку договора по расчёту</summary><form method="post"><input type="hidden" name="csrf" value="<?=$csrf?>"><input type="hidden" name="action" value="trade_contract"><input type="hidden" name="quote_id" value="<?=e($q['id'])?>"><input type="hidden" name="stage" value="draft"><label>Внутренний номер договора<input name="reference" maxlength="80" required></label><label>Контрольная дата<input type="date" name="due"></label><label>Деловые примечания<textarea name="notes" maxlength="1200"></textarea></label><button>Создать карточку</button></form></details></article><?php endforeach;?>
<?php if(!$quotes):?><p>Расчётов пока нет.</p><?php endif;?><p><?php if($qp>1):?><a href="?quote_page=<?=$qp-1?>#trade">← Назад</a> · <?php endif;?>Страница <?=$qp?><?php if($qm):?> · <a href="?quote_page=<?=$qp+1?>#trade">Далее →</a><?php endif;?></p></section>
<section id="contracts"><h2>Реестр договоров</h2><p>Внутренний контроль согласования, исполнения и сроков. Карточка не является текстом договора; статус подписания отмечается вручную после фактического подписания вне системы. Электронная подпись и отправка документов не подключены.</p>
<?php $dp=filter_var($_GET['contract_page']??1,FILTER_VALIDATE_INT,['options'=>['min_range'=>1,'max_range'=>10000]])?:1;
$contracts=query('SELECT trade_contracts.*,trade_quotes.title,trade_quotes.currency,trade_quotes.total_minor,crm_companies.company FROM trade_contracts JOIN trade_quotes ON trade_quotes.id=trade_contracts.quote_id JOIN crm_companies ON crm_companies.id=trade_quotes.company_id ORDER BY trade_contracts.updated DESC,trade_contracts.id DESC LIMIT 26 OFFSET '.(($dp-1)*25))->fetchAll();$dm=count($contracts)>25;$contracts=array_slice($contracts,0,25);
foreach($contracts as $d):?><article><strong><?=e($d['reference'])?> · <?=e($d['company'])?></strong><p><?=e($d['title'])?> — предварительно <?=tradeFormat((int)$d['total_minor'])?> <?=e($d['currency'])?></p><p><?=e(CONTRACT_STAGES[$d['stage']])?> · <?=e($d['due']?:'без контрольной даты')?></p><details><summary>Редактировать карточку</summary><form method="post"><input type="hidden" name="csrf" value="<?=$csrf?>"><input type="hidden" name="action" value="trade_contract"><input type="hidden" name="contract_id" value="<?=e($d['id'])?>"><input type="hidden" name="quote_id" value="<?=e($d['quote_id'])?>"><input type="hidden" name="version" value="<?=(int)$d['version']?>"><label>Номер<input name="reference" value="<?=e($d['reference'])?>" maxlength="80" required></label><label>Статус<select name="stage"><?php foreach(CONTRACT_STAGES as $k=>$label):?><option value="<?=e($k)?>" <?=$d['stage']===$k?'selected':''?>><?=e($label)?></option><?php endforeach;?></select></label><label>Контрольная дата<input type="date" name="due" value="<?=e($d['due'])?>"></label><label>Деловые примечания<textarea name="notes" maxlength="1200"><?=e($d['notes'])?></textarea></label><button>Сохранить</button></form></details></article><?php endforeach;?>
<?php if(!$contracts):?><p>Карточек договоров пока нет.</p><?php endif;?><p><?php if($dp>1):?><a href="?contract_page=<?=$dp-1?>#contracts">← Назад</a> · <?php endif;?>Страница <?=$dp?><?php if($dm):?> · <a href="?contract_page=<?=$dp+1?>#contracts">Далее →</a><?php endif;?></p></section>
<section><h2>Панель администратора</h2><p>Заявки на приобретение. Суммы не являются поступившей оплатой.</p>
<?php $stats=query('SELECT status,COUNT(*) AS n FROM orders GROUP BY status')->fetchAll();foreach($stats as $stat):?><p><?=e(orderStateLabel($stat['status']))?>: <?=(int)$stat['n']?></p><?php endforeach;?>
</section><section><h2>Заявки клиентов</h2>
<form method="get"><label>Статус <select name="filter"><option value="">Все</option><?php foreach(STATES as $st):?><option value="<?=e($st)?>" <?=($_GET['filter']??'')===$st?'selected':''?>><?=e(orderStateLabel($st))?></option><?php endforeach;?></select></label><button>Показать</button></form>
<?php $filter=$_GET['filter']??'';if(!is_string($filter)||($filter!==''&&!in_array($filter,STATES,true)))fail(400,'Invalid filter');
$page=filter_var($_GET['page']??1,FILTER_VALIDATE_INT,['options'=>['min_range'=>1,'max_range'=>10000]])?:1;
$offset=($page-1)*50;$params=$filter===''?[]:[$filter];
$rows=query('SELECT orders.*,users.email FROM orders JOIN users ON users.id=orders.user_id '.($filter===''?'':'WHERE orders.status=? ').'ORDER BY orders.created DESC,orders.id DESC LIMIT 51 OFFSET '.(int)$offset,$params)->fetchAll();
$more=count($rows)>50;$rows=array_slice($rows,0,50);
$allowed=['new'=>['review','cancelled'],'review'=>['accepted','cancelled'],'accepted'=>['closed','cancelled'],'closed'=>[],'cancelled'=>[]];
if(!$rows):?><p>Заявок нет.</p><?php endif;foreach($rows as $o):?>
<article><strong><?=e($o['email'])?></strong><p><?=e($o['id'])?> · <?=e(gmdate('Y-m-d H:i',$o['created']))?> UTC</p><p><?=e(implode(', ',json_decode($o['products'],true,512,JSON_THROW_ON_ERROR)))?> — <?=number_format($o['total'],0,',',' ')?> ₽</p><p><?=e(orderStateLabel($o['status']))?></p>
<?php if(!empty($allowed[$o['status']])):?><form method="post"><input type="hidden" name="csrf" value="<?=$csrf?>"><input type="hidden" name="action" value="admin_status"><input type="hidden" name="order_id" value="<?=e($o['id'])?>"><label>Новый статус <select name="state"><?php foreach($allowed[$o['status']] as $st):?><option value="<?=e($st)?>"><?=e(orderStateLabel($st))?></option><?php endforeach;?></select></label><button>Изменить статус</button></form><?php endif;?></article><?php endforeach;?>
<p><?php if($page>1):?><a href="?filter=<?=e(rawurlencode($filter))?>&amp;page=<?=$page-1?>">← Назад</a> · <?php endif;?>Страница <?=$page?><?php if($more):?> · <a href="?filter=<?=e(rawurlencode($filter))?>&amp;page=<?=$page+1?>">Далее →</a><?php endif;?></p></section>
<section><h2>Клиенты</h2><p>Последние 100 учётных записей. Создание и блокировка выполняются оператором через защищённую командную строку.</p><?php foreach(query('SELECT users.id,email,enabled,EXISTS(SELECT 1 FROM admins WHERE user_id=users.id) AS is_admin FROM users ORDER BY id DESC LIMIT 100')->fetchAll() as $u):?><article><?=e($u['email'])?> · <?=((int)$u['is_admin']===1?'Администратор':'Клиент')?> · <?=((int)$u['enabled']===1?'Активен':'Отключён')?></article><?php endforeach;?></section>
<section><h2>Учёт платежей</h2><?php $paid=(int)query('SELECT COALESCE(SUM(amount),0) FROM payment_confirmations')->fetchColumn();$returned=(int)query('SELECT COALESCE(SUM(amount),0) FROM refunds')->fetchColumn();?><p>Подтверждённые поступления: <?=number_format($paid,0,',',' ')?> ₽</p><p>Подтверждённые полные возвраты: <?=number_format($returned,0,',',' ')?> ₽</p><p>Разница поступлений и возвратов: <?=number_format($paid-$returned,0,',',' ')?> ₽</p><p>Это внутренний учёт ручной сверки, не банковская выписка и не бухгалтерский отчёт.</p><?php $payments=query('SELECT orders.id,users.email,payment_confirmations.amount,payment_confirmations.confirmed FROM payment_confirmations JOIN orders ON orders.id=payment_confirmations.order_id JOIN users ON users.id=orders.user_id ORDER BY payment_confirmations.confirmed DESC LIMIT 100')->fetchAll();foreach($payments as $p):?><article><?=e($p['email'])?> · <?=e($p['id'])?> · <?=number_format($p['amount'],0,',',' ')?> ₽<p><?=e(paymentLabel($p['id']))?></p></article><?php endforeach;?></section><section><h2>Учёт оплаты и лицензий</h2><p>Подтверждение оплаты, выпуск и отзыв лицензий, регистрация коммерческих архивов выполняются оператором через CLI. Автоматического приёма платежей нет.</p>
<?php $ls=query('SELECT licenses.*,orders.status,users.email,users.enabled FROM licenses JOIN orders ON orders.id=licenses.order_id JOIN users ON users.id=orders.user_id ORDER BY issued DESC LIMIT 100')->fetchAll();if(!$ls):?><p>Лицензий пока нет.</p><?php endif;foreach($ls as $l):?><article><?=e($l['email'])?> · BERGER <?=e(str_replace('_',' ',$l['product']))?><p><?=e($l['id'])?> · <?=($l['revoked']!==null||$l['status']==='cancelled'?'Отозвана':((int)$l['enabled']===1?'Активная запись':'Доступ приостановлен'))?></p></article><?php endforeach;?></section><section><h2>Журнал действий</h2><?php foreach(query('SELECT actor,action,target,created FROM audit ORDER BY id DESC LIMIT 50')->fetchAll() as $a):?><article><?=e(gmdate('Y-m-d H:i',$a['created']))?> UTC · <?=e($a['actor'])?> · <?=e($a['action'])?> · <?=e($a['target'])?></article><?php endforeach;?></section>
<?php else:?><section><h2>Новая заявка</h2><p>Цены предварительные. Заявка не является оплатой или подтверждённым договором.</p><form method="post"><input type="hidden" name="csrf" value="<?=$csrf?>"><input type="hidden" name="action" value="order"><input type="hidden" name="request_id" value="<?=bin2hex(random_bytes(16))?>"><?php foreach(PRODUCTS as $id=>$price):?><label><input type="checkbox" name="products[]" value="<?=e($id)?>"> BERGER <?=e(str_replace('_',' ',$id))?> — <?=number_format($price,0,',',' ')?> ₽</label><?php endforeach;?><p>Все 10 программ — 49 990 ₽.</p><button>Создать заявку</button></form></section><section><h2>Мои заявки</h2><?php $orders=query('SELECT id,products,total,status,created FROM orders WHERE user_id=? ORDER BY created DESC LIMIT 100',[$user['id']])->fetchAll();$names=['new'=>'Новая','review'=>'На рассмотрении','accepted'=>'Согласована','closed'=>'Закрыта','cancelled'=>'Отменена'];if(!$orders):?><p>Заявок пока нет.</p><?php endif;foreach($orders as $o):?><article><strong><?=e($o['id'])?></strong><p><?=e(gmdate('Y-m-d H:i',$o['created']))?> UTC · <?=e($names[$o['status']]??'Неизвестно')?></p><p><?=e(implode(', ',json_decode($o['products'],true,512,JSON_THROW_ON_ERROR)))?></p><p><?=number_format($o['total'],0,',',' ')?> ₽</p><p><?=e(paymentLabel($o['id']))?></p><details><summary>Сведения для запроса счёта</summary><p>Номер заявки: <?=e($o['id'])?></p><p>Продавец: уточняется оператором BERGER. Сумма предварительная до согласования договора. Это не счёт, не чек и не платёжная инструкция.</p><p>Для получения счёта обратитесь через контакты на главной странице.</p></details></article><?php endforeach;?></section><section><h2>Мои лицензии</h2><p>Загрузка появляется только для действующей лицензии после подтверждения оплаты и регистрации коммерческой версии оператором.</p><?php $licenses=query('SELECT licenses.*,orders.status FROM licenses JOIN orders ON orders.id=licenses.order_id WHERE orders.user_id=? ORDER BY issued DESC LIMIT 100',[$user['id']])->fetchAll();if(!$licenses):?><p>Лицензий пока нет.</p><?php endif;foreach($licenses as $l):?><article><strong>BERGER <?=e(str_replace('_',' ',$l['product']))?></strong><p>Номер записи: <?=e($l['id'])?></p><p><?=e(gmdate('Y-m-d',$l['issued']))?> · <?=($l['revoked']!==null||$l['status']==='cancelled'?'Отозвана':'Активная запись')?></p><?php $release=entitledRelease((int)$user['id'],$l['product']);if($l['revoked']===null&&$l['status']!=='cancelled'&&$release):?><form method="post"><input type="hidden" name="csrf" value="<?=$csrf?>"><input type="hidden" name="action" value="download"><input type="hidden" name="product" value="<?=e($l['product'])?>"><button>Скачать версию <?=e($release['version'])?> (ZIP)</button></form><?php else:?><small>Загрузка для этой записи недоступна.</small><?php endif;?></article><?php endforeach;?></section><?php endif;?><?php endif;?><small>Не вводите медицинские и иные конфиденциальные данные.</small></main></body></html>