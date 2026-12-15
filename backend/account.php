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
    CREATE TABLE IF NOT EXISTS trade_contracts(id TEXT PRIMARY KEY,quote_id TEXT NOT NULL REFERENCES trade_quotes(id),reference TEXT NOT NULL UNIQUE,stage TEXT NOT NULL,due TEXT NOT NULL,notes TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,updated INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS expo_profiles(user_id INTEGER PRIMARY KEY REFERENCES users(id),company TEXT NOT NULL DEFAULT '',hall INTEGER NOT NULL DEFAULT 0,description TEXT NOT NULL DEFAULT '',theme TEXT NOT NULL DEFAULT 'navy',stage TEXT NOT NULL DEFAULT 'draft',version INTEGER NOT NULL DEFAULT 1,updated INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS expo_products(id TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES expo_profiles(user_id),title TEXT NOT NULL,description TEXT NOT NULL,created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS expo_materials(id TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES expo_profiles(user_id),name TEXT NOT NULL,mime TEXT NOT NULL,bytes INTEGER NOT NULL,data BLOB NOT NULL,created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS expo_inquiries(id TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES expo_profiles(user_id),subject TEXT NOT NULL,body TEXT NOT NULL,stage TEXT NOT NULL DEFAULT 'new',created INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS expo_inquiries_user ON expo_inquiries(user_id,created);
    CREATE TABLE IF NOT EXISTS expo_control_plans(code TEXT PRIMARY KEY, monthly_minor INTEGER NOT NULL,enabled INTEGER NOT NULL DEFAULT 1,version INTEGER NOT NULL DEFAULT 1);
    INSERT OR IGNORE INTO expo_control_plans(code,monthly_minor) VALUES ('STANDARD',1500000),('PREMIUM',3500000),('EXCLUSIVE',10000000);
    CREATE TABLE IF NOT EXISTS expo_control_places(id TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES expo_profiles(user_id),hall INTEGER NOT NULL,slot INTEGER NOT NULL,plan TEXT NOT NULL REFERENCES expo_control_plans(code),rate_minor INTEGER NOT NULL,agreed_minor INTEGER NOT NULL,start_day TEXT NOT NULL,end_day TEXT NOT NULL,state TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,created INTEGER NOT NULL);
    CREATE UNIQUE INDEX IF NOT EXISTS expo_control_slot ON expo_control_places(hall,slot) WHERE state IN ('reserved','confirmed');
    CREATE UNIQUE INDEX IF NOT EXISTS expo_control_owner ON expo_control_places(user_id) WHERE state IN ('reserved','confirmed');
    CREATE TABLE IF NOT EXISTS expo_control_cash(id TEXT PRIMARY KEY,place_id TEXT NOT NULL REFERENCES expo_control_places(id),kind TEXT NOT NULL,amount_minor INTEGER NOT NULL,reference TEXT NOT NULL UNIQUE,day TEXT NOT NULL,created INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS expo_control_cash_place ON expo_control_cash(place_id);
    CREATE TABLE IF NOT EXISTS expo_control_events(id TEXT PRIMARY KEY,title TEXT NOT NULL,hall INTEGER NOT NULL,day TEXT NOT NULL,clock TEXT NOT NULL,duration INTEGER NOT NULL,state TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS media_editorial(id TEXT PRIMARY KEY,title TEXT NOT NULL,body TEXT NOT NULL,category TEXT NOT NULL,kind TEXT NOT NULL,language TEXT NOT NULL,link TEXT NOT NULL DEFAULT '',credit TEXT NOT NULL DEFAULT '',ad_label TEXT NOT NULL DEFAULT '',state TEXT NOT NULL DEFAULT 'draft',version INTEGER NOT NULL DEFAULT 1,created INTEGER NOT NULL,updated INTEGER NOT NULL,published INTEGER);
    CREATE INDEX IF NOT EXISTS media_editorial_state ON media_editorial(state,published);
    CREATE TABLE IF NOT EXISTS media_editorial_photo(article_id TEXT PRIMARY KEY REFERENCES media_editorial(id),data BLOB NOT NULL,bytes INTEGER NOT NULL)");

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


const EXPO_HALLS=['Робототехника','Автомобильная отрасль','Мебель и интерьер','Медицина и стоматология','Строительство','Технологии'];
const EXPO_THEMES=['navy'=>'Тёмно-синий','white'=>'Светлый','gold'=>'Песочно-золотой'];
const EXPO_STAGES=['draft'=>'Черновик','review'=>'На рассмотрении','changes'=>'На доработке','approved'=>'Одобрен для дальнейшей подготовки'];
function expoProfile(int $uid): array {
    $r=query('SELECT * FROM expo_profiles WHERE user_id=?',[$uid])->fetch();
    if(!$r)throw new InvalidArgumentException('Exhibitor access required');
    return $r;
}
function expoGrant(int $uid): void {
    if(!query('SELECT 1 FROM users WHERE id=? AND enabled=1 AND NOT EXISTS(SELECT 1 FROM admins WHERE user_id=users.id)',[$uid])->fetchColumn())throw new InvalidArgumentException('Eligible customer required');
    query('INSERT INTO expo_profiles(user_id,updated) VALUES(?,?) ON CONFLICT(user_id) DO NOTHING',[$uid,time()]);
}
function expoEdit(int $uid,array $raw): void {
    global $db;
    $name=tradeText($raw,'company',240,true);$description=tradeText($raw,'description',3000,true);$theme=tradeText($raw,'theme',10,true);
    $hall=filter_var($raw['hall']??null,FILTER_VALIDATE_INT,['options'=>['min_range'=>0,'max_range'=>5]]);
    $version=filter_var($raw['version']??null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
    if(!isset(EXPO_THEMES[$theme])||$hall===false||$version===false)throw new InvalidArgumentException('Invalid profile');
    $db->beginTransaction();try{
      $n=query("UPDATE expo_profiles SET company=?,description=?,theme=?,hall=?,stage='draft',version=version+1,updated=? WHERE user_id=? AND version=?",[$name,$description,$theme,$hall,time(),$uid,$version])->rowCount();
      if($n!==1)throw new InvalidArgumentException('Invalid or stale exhibitor');
      audit('exhibitor:'.$uid,'expo:profile-edit',(string)$uid);$db->commit();
    }catch(Throwable $x){if($db->inTransaction())$db->rollBack();throw $x;}
}
function expoChangeStage(int $uid,string $stage,string $actor,int $version,bool $admin): void {
    global $db;
    $db->beginTransaction();try{
      $r=expoProfile($uid);$old=$r['stage'];
      $allowed=$admin?['review'=>['approved','changes']]:['draft'=>['review'],'changes'=>['review']];
      if(!in_array($stage,$allowed[$old]??[],true)||(int)$r['version']!==$version||$r['company']===''||$r['description']==='')throw new InvalidArgumentException('Invalid transition');
      if(query('UPDATE expo_profiles SET stage=?,version=version+1,updated=? WHERE user_id=? AND version=?',[$stage,time(),$uid,$version])->rowCount()!==1)throw new InvalidArgumentException('Stale profile');
      audit($actor,'expo:'.$old.'->'.$stage,(string)$uid);$db->commit();
    }catch(Throwable $x){if($db->inTransaction())$db->rollBack();throw $x;}
}
function expoReset(int $uid): void {query("UPDATE expo_profiles SET stage='draft',version=version+1,updated=? WHERE user_id=?",[time(),$uid]);}
function expoProduct(int $uid,array $raw): string {
    global $db;
    $title=tradeText($raw,'title',240,true);$desc=tradeText($raw,'description',2400,true);$id=bin2hex(random_bytes(16));
    $db->beginTransaction();try{
      expoProfile($uid);
      if((int)query('SELECT COUNT(*) FROM expo_products WHERE user_id=?',[$uid])->fetchColumn()>=20)throw new InvalidArgumentException('Product limit');
      query('INSERT INTO expo_products VALUES(?,?,?,?,?)',[$id,$uid,$title,$desc,time()]);expoReset($uid);audit('exhibitor:'.$uid,'expo:product-add',$id);$db->commit();return $id;
    }catch(Throwable $x){if($db->inTransaction())$db->rollBack();throw $x;}
}
function expoMaterial(int $uid,string $name,string $bytes): string {
    global $db;
    $size=strlen($bytes);
    if($size<12||$size>4194304||strlen($name)>160||!preg_match('/^[A-Za-z0-9][A-Za-z0-9_.-]*\.(pdf|jpg|jpeg|png)$/Di',$name))throw new InvalidArgumentException('Invalid file');
    $ext=strtolower(pathinfo($name,PATHINFO_EXTENSION));$mime=(new finfo(FILEINFO_MIME_TYPE))->buffer($bytes);
    if($ext==='pdf'){if($mime!=='application/pdf'||!str_starts_with($bytes,'%PDF-'))throw new InvalidArgumentException('Invalid PDF');}
    else{$info=@getimagesizefromstring($bytes);$expect=$ext==='png'?'image/png':'image/jpeg';if(!$info||$mime!==$expect||($info['mime']??'')!==$expect||$info[0]>6000||$info[1]>6000||$info[0]*$info[1]>20000000)throw new InvalidArgumentException('Invalid image');}
    $id=bin2hex(random_bytes(16));$db->beginTransaction();try{
      expoProfile($uid);$quota=query('SELECT COUNT(*) AS n,COALESCE(SUM(bytes),0) AS size FROM expo_materials WHERE user_id=?',[$uid])->fetch();
      if((int)$quota['n']>=8||(int)$quota['size']+$size>12582912)throw new InvalidArgumentException('Material quota');
      $s=$db->prepare('INSERT INTO expo_materials VALUES(?,?,?,?,?,?,?)');
      $s->bindValue(1,$id);$s->bindValue(2,$uid,PDO::PARAM_INT);$s->bindValue(3,$name);$s->bindValue(4,$mime);$s->bindValue(5,$size,PDO::PARAM_INT);$s->bindValue(6,$bytes,PDO::PARAM_LOB);$s->bindValue(7,time(),PDO::PARAM_INT);$s->execute();
      expoReset($uid);audit('exhibitor:'.$uid,'expo:material-add',$id);$db->commit();return $id;
    }catch(Throwable $x){if($db->inTransaction())$db->rollBack();throw $x;}
}
function expoRemove(int $uid,string $id,string $type): void {
    global $db;
    if(!preg_match('/^[a-f0-9]{32}$/D',$id)||!in_array($type,['product','material'],true))throw new InvalidArgumentException('Invalid record');
    $table=$type==='product'?'expo_products':'expo_materials';
    $db->beginTransaction();try{
      expoProfile($uid);if(query("DELETE FROM $table WHERE id=? AND user_id=?",[$id,$uid])->rowCount()!==1)throw new InvalidArgumentException('Record not found');
      expoReset($uid);audit('exhibitor:'.$uid,'expo:'.$type.'-remove',$id);$db->commit();
    }catch(Throwable $x){if($db->inTransaction())$db->rollBack();throw $x;}
}
function expoReadMaterial(int $uid,string $id,bool $admin): array {
    if(!preg_match('/^[a-f0-9]{32}$/D',$id))throw new InvalidArgumentException('Invalid material');
    $r=query('SELECT name,bytes,data FROM expo_materials WHERE id=?'.($admin?'':' AND user_id=?'),$admin?[$id]:[$id,$uid])->fetch();
    if(!$r||!is_string($r['data'])||strlen($r['data'])!==(int)$r['bytes'])throw new InvalidArgumentException('Material unavailable');
    return $r;
}
function expoInquiry(int $uid,array $raw,string $actor): string {
    $subject=tradeText($raw,'subject',240,true);$body=tradeText($raw,'body',2400,true);expoProfile($uid);
    if((int)query('SELECT COUNT(*) FROM expo_inquiries WHERE user_id=?',[$uid])->fetchColumn()>=500)throw new InvalidArgumentException('Inquiry limit');
    $id=bin2hex(random_bytes(16));query("INSERT INTO expo_inquiries VALUES(?,?,?,?,'new',?)",[$id,$uid,$subject,$body,time()]);audit($actor,'expo:inquiry-add',$id);return $id;
}
function expoInquiryDone(int $uid,string $id): void {
    if(!preg_match('/^[a-f0-9]{32}$/D',$id)||query("UPDATE expo_inquiries SET stage='reviewed' WHERE id=? AND user_id=? AND stage='new'",[$id,$uid])->rowCount()!==1)throw new InvalidArgumentException('Unknown inquiry');
    audit('exhibitor:'.$uid,'expo:inquiry-reviewed',$id);
}
function expoHidden(string $csrf,string $action): void {echo '<input type="hidden" name="csrf" value="'.e($csrf).'"><input type="hidden" name="action" value="'.e($action).'">';}


const EXPO_CONTROL_PLANS=['STANDARD','PREMIUM','EXCLUSIVE'];
const EXPO_PLACE_STATES=['reserved'=>'Резерв','confirmed'=>'Подтверждено оператором','finished'=>'Завершено','cancelled'=>'Отменено'];
const EXPO_EVENT_STATES=['draft'=>'Черновик','scheduled'=>'Подтверждено оператором','completed'=>'Проведено','cancelled'=>'Отменено'];
function expoControlInt(array $raw,string $k,int $min,int $max): int {
    $v=filter_var($raw[$k]??null,FILTER_VALIDATE_INT,['options'=>['min_range'=>$min,'max_range'=>$max]]);
    if($v===false||$v===null)throw new InvalidArgumentException('Invalid integer');return $v;
}
function expoControlId(array $raw): string {
    $id=tradeText($raw,'id',32,true);
    if(!preg_match('/^[a-f0-9]{32}$/D',$id))throw new InvalidArgumentException('Invalid ID');return $id;
}
function expoControlPlan(array $raw,string $actor): void {
    global $db;
    $code=tradeText($raw,'code',16,true);$amount=tradeMoney($raw,'rate');$enabled=expoControlInt($raw,'enabled',0,1);$version=expoControlInt($raw,'version',1,2147483647);
    if(!in_array($code,EXPO_CONTROL_PLANS,true)||$amount<=0)throw new InvalidArgumentException('Invalid plan');
    $db->beginTransaction();try{
      if(query('UPDATE expo_control_plans SET monthly_minor=?,enabled=?,version=version+1 WHERE code=? AND version=?',[$amount,$enabled,$code,$version])->rowCount()!==1)throw new InvalidArgumentException('Stale plan');
      audit($actor,'expo-control:plan',$code);$db->commit();
    }catch(Throwable $x){if($db->inTransaction())$db->rollBack();throw $x;}
}
function expoControlPlace(array $raw,string $actor): string {
    global $db;
    $uid=expoControlInt($raw,'target',1,2147483647);$slot=expoControlInt($raw,'slot',1,4);$plan=tradeText($raw,'plan',16,true);
    $start=tradeDate($raw,'start');$end=tradeDate($raw,'end');$agreed=tradeMoney($raw,'agreed');
    if($start===''||$end===''||$end<$start||!in_array($plan,EXPO_CONTROL_PLANS,true)||$agreed<=0)throw new InvalidArgumentException('Invalid placement');
    $id=bin2hex(random_bytes(16));$db->beginTransaction();try{
      $r=expoProfile($uid);$rate=query('SELECT monthly_minor FROM expo_control_plans WHERE code=? AND enabled=1',[$plan])->fetchColumn();
      if($r['stage']!=='approved'||$rate===false||!query('SELECT 1 FROM users WHERE id=? AND enabled=1',[$uid])->fetchColumn())throw new InvalidArgumentException('Approved active exhibitor and enabled plan required');
      if(query("SELECT 1 FROM expo_control_places WHERE state IN ('reserved','confirmed') AND (user_id=? OR (hall=? AND slot=?))",[$uid,$r['hall'],$slot])->fetchColumn())throw new InvalidArgumentException('Slot or exhibitor already reserved');
      query("INSERT INTO expo_control_places VALUES(?,?,?,?,?,?,?,?,?,'reserved',1,?)",[$id,$uid,(int)$r['hall'],$slot,$plan,(int)$rate,$agreed,$start,$end,time()]);
      audit($actor,'expo-control:reserve',$id);$db->commit();return $id;
    }catch(Throwable $x){if($db->inTransaction())$db->rollBack();if($x instanceof PDOException&&$x->getCode()==='23000')throw new InvalidArgumentException('Placement conflict');throw $x;}
}
function expoControlState(array $raw,string $actor,bool $event=false): void {
    global $db;
    $id=expoControlId($raw);$version=expoControlInt($raw,'version',1,2147483647);$state=tradeText($raw,'state',20,true);
    $table=$event?'expo_control_events':'expo_control_places';
    $allowed=$event?['draft'=>['scheduled','cancelled'],'scheduled'=>['completed','cancelled']]:['reserved'=>['confirmed','cancelled'],'confirmed'=>['finished','cancelled']];
    $db->beginTransaction();try{
      $r=query("SELECT * FROM $table WHERE id=?",[$id])->fetch();
      if(!$r||(int)$r['version']!==$version||!in_array($state,$allowed[$r['state']]??[],true))throw new InvalidArgumentException('Invalid transition');
      if(!$event&&$state==='confirmed'){
        $profile=expoProfile((int)$r['user_id']);
        if($profile['stage']!=='approved'||(int)$profile['hall']!==(int)$r['hall']||!query('SELECT 1 FROM users WHERE id=? AND enabled=1',[$r['user_id']])->fetchColumn())throw new InvalidArgumentException('Review current exhibitor first');
      }
      if(query("UPDATE $table SET state=?,version=version+1 WHERE id=? AND version=?",[$state,$id,$version])->rowCount()!==1)throw new InvalidArgumentException('Stale record');
      audit($actor,'expo-control:'.($event?'event':'place').':'.$state,$id);$db->commit();
    }catch(Throwable $x){if($db->inTransaction())$db->rollBack();throw $x;}
}
function expoControlCash(array $raw,string $actor): string {
    global $db;
    $place=tradeText($raw,'place',32,true);$kind=tradeText($raw,'kind',10,true);$amount=tradeMoney($raw,'amount');$ref=tradeText($raw,'reference',120,true);$day=tradeDate($raw,'day');
    if(!preg_match('/^[a-f0-9]{32}$/D',$place)||!in_array($kind,['receipt','refund'],true)||$amount<=0||$day===''||$day>gmdate('Y-m-d'))throw new InvalidArgumentException('Invalid cash record');
    $id=bin2hex(random_bytes(16));$db->beginTransaction();try{
      $r=query('SELECT * FROM expo_control_places WHERE id=?',[$place])->fetch();
      if(!$r||query('SELECT 1 FROM expo_control_cash WHERE reference=?',[$ref])->fetchColumn())throw new InvalidArgumentException('Unknown placement or duplicate reference');
      $net=(int)query("SELECT COALESCE(SUM(CASE WHEN kind='receipt' THEN amount_minor ELSE -amount_minor END),0) FROM expo_control_cash WHERE place_id=?",[$place])->fetchColumn();
      if($kind==='receipt'&&(!in_array($r['state'],['confirmed','finished'],true)||$net+$amount>(int)$r['agreed_minor']))throw new InvalidArgumentException('Receipt exceeds agreement or placement not confirmed');
      if($kind==='refund'&&$amount>$net)throw new InvalidArgumentException('Refund exceeds net recorded receipts');
      query('INSERT INTO expo_control_cash VALUES(?,?,?,?,?,?,?)',[$id,$place,$kind,$amount,$ref,$day,time()]);
      audit($actor,'expo-control:'.$kind,$id);$db->commit();return $id;
    }catch(Throwable $x){if($db->inTransaction())$db->rollBack();if($x instanceof PDOException&&$x->getCode()==='23000')throw new InvalidArgumentException('Duplicate cash reference');throw $x;}
}
function expoControlEvent(array $raw,string $actor): string {
    global $db;
    $title=tradeText($raw,'title',240,true);$hall=expoControlInt($raw,'hall',0,5);$day=tradeDate($raw,'day');$clock=tradeText($raw,'clock',5,true);$duration=expoControlInt($raw,'duration',5,480);
    if($day===''||!preg_match('/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/D',$clock))throw new InvalidArgumentException('Invalid event date or time');
    $id=bin2hex(random_bytes(16));$db->beginTransaction();try{query("INSERT INTO expo_control_events VALUES(?,?,?,?,?,?,'draft',1,?)",[$id,$title,$hall,$day,$clock,$duration,time()]);audit($actor,'expo-control:event-create',$id);$db->commit();return $id;}
    catch(Throwable $x){if($db->inTransaction())$db->rollBack();throw $x;}
}
function expoControlDispatch(string $action,array $raw,string $actor): void {
    switch($action){
      case 'control_plan':expoControlPlan($raw,$actor);break;
      case 'control_place':expoControlPlace($raw,$actor);break;
      case 'control_place_state':expoControlState($raw,$actor);break;
      case 'control_cash':expoControlCash($raw,$actor);break;
      case 'control_event':expoControlEvent($raw,$actor);break;
      case 'control_event_state':expoControlState($raw,$actor,true);break;
      default:throw new InvalidArgumentException('Unknown action');
    }
}


const MEDIA_CATEGORIES=['ai'=>'ИИ','robotics'=>'Робототехника','automotive'=>'Автомобили','medical'=>'Медицина и стоматология','architecture'=>'Архитектура','interiors'=>'Мебель и интерьер','engineering'=>'Инженерия','trade'=>'Мировая торговля','investment'=>'Экономика и инвестиции','expo'=>'Выставки','berger'=>'BERGER GROUP'];
const MEDIA_KINDS=['article'=>'Статья','news'=>'Новости BERGER','interview'=>'Интервью','partner'=>'Партнёрский материал','advert'=>'Рекламный материал'];
const MEDIA_STATES=['draft'=>'Черновик','review'=>'На проверке','published'=>'Разрешено к публикации','archived'=>'Снято с публикации'];
function mediaEditorialLink(array $raw): string {
    $url=tradeText($raw,'link',1000);
    if($url==='')return '';
    $parts=parse_url($url);
    if(!filter_var($url,FILTER_VALIDATE_URL)||!is_array($parts)||($parts['scheme']??'')!=='https'||empty($parts['host'])||isset($parts['user'])||isset($parts['pass'])||isset($parts['port'])&&$parts['port']!==443)throw new InvalidArgumentException('HTTPS link required');
    return $url;
}
function mediaEditorialSave(array $raw,string $actor): string {
    global $db;
    $title=tradeText($raw,'title',360,true);$body=tradeText($raw,'body',24000,true);
    $cat=tradeText($raw,'category',20,true);$kind=tradeText($raw,'kind',20,true);$lang=tradeText($raw,'language',2,true);
    $link=mediaEditorialLink($raw);$credit=tradeText($raw,'credit',400);$ad=tradeText($raw,'ad_label',400);
    if(!isset(MEDIA_CATEGORIES[$cat],MEDIA_KINDS[$kind])||!in_array($lang,['ru','en','zh'],true))throw new InvalidArgumentException('Invalid category, type or language');
    $id=tradeText($raw,'id',32);$now=time();
    $db->beginTransaction();try{
      if($id===''){
        $id=bin2hex(random_bytes(16));
        query("INSERT INTO media_editorial(id,title,body,category,kind,language,link,credit,ad_label,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?)",[$id,$title,$body,$cat,$kind,$lang,$link,$credit,$ad,$now,$now]);
      }else{
        $version=expoControlInt($raw,'version',1,2147483647);
        if(!preg_match('/^[a-f0-9]{32}$/D',$id)||query("UPDATE media_editorial SET title=?,body=?,category=?,kind=?,language=?,link=?,credit=?,ad_label=?,version=version+1,updated=? WHERE id=? AND version=? AND state='draft'",[$title,$body,$cat,$kind,$lang,$link,$credit,$ad,$now,$id,$version])->rowCount()!==1)throw new InvalidArgumentException('Draft required or stale version');
      }
      audit($actor,'media:save',$id);$db->commit();return $id;
    }catch(Throwable $x){if($db->inTransaction())$db->rollBack();throw $x;}
}
function mediaEditorialState(array $raw,string $actor): void {
    global $db;
    $id=expoControlId($raw);$version=expoControlInt($raw,'version',1,2147483647);$state=tradeText($raw,'state',20,true);
    $allowed=['draft'=>['review','archived'],'review'=>['draft','published','archived'],'published'=>['archived'],'archived'=>['draft']];
    $db->beginTransaction();try{
      $r=query('SELECT * FROM media_editorial WHERE id=?',[$id])->fetch();
      if(!$r||(int)$r['version']!==$version||!in_array($state,$allowed[$r['state']]??[],true))throw new InvalidArgumentException('Invalid editorial transition');
      if($state==='published'){
        if(($raw['rights']??'')!=='1'||($raw['checked']??'')!=='1')throw new InvalidArgumentException('Rights and review confirmation required');
        if(in_array($r['kind'],['partner','advert'],true)&&trim($r['ad_label'])==='')throw new InvalidArgumentException('Sponsor disclosure required');
        if(query('SELECT 1 FROM media_editorial_photo WHERE article_id=?',[$id])->fetchColumn()&&trim($r['credit'])==='')throw new InvalidArgumentException('Photo attribution required');
      }
      if(query('UPDATE media_editorial SET state=?,version=version+1,updated=?,published=? WHERE id=? AND version=?',[$state,time(),$state==='published'?time():null,$id,$version])->rowCount()!==1)throw new InvalidArgumentException('Stale editorial record');
      audit($actor,'media:'.$state,$id);$db->commit();
    }catch(Throwable $x){if($db->inTransaction())$db->rollBack();throw $x;}
}
function mediaEditorialPhoto(array $raw,string $bytes,string $actor): void {
    global $db;
    $id=expoControlId($raw);$version=expoControlInt($raw,'version',1,2147483647);
    if(strlen($bytes)<12||strlen($bytes)>4194304||!extension_loaded('gd'))throw new InvalidArgumentException('JPEG/PNG and GD required');
    $info=@getimagesizefromstring($bytes);
    if(!$info||!in_array($info['mime']??'',['image/jpeg','image/png'],true)||$info[0]<1||$info[1]<1||$info[0]>5000||$info[1]>5000||$info[0]*$info[1]>12000000)throw new InvalidArgumentException('Invalid image');
    // Re-encode to JPEG, removing original metadata, active content and trailing data.
    $src=@imagecreatefromstring($bytes);if(!$src)throw new InvalidArgumentException('Invalid image');
    $scale=min(1,1600/max($info[0],$info[1]));$w=max(1,(int)round($info[0]*$scale));$h=max(1,(int)round($info[1]*$scale));
    $dst=imagecreatetruecolor($w,$h);if(!$dst){imagedestroy($src);throw new InvalidArgumentException('Image allocation');}
    imagefill($dst,0,0,imagecolorallocate($dst,255,255,255));imagecopyresampled($dst,$src,0,0,0,0,$w,$h,$info[0],$info[1]);
    ob_start();$ok=imagejpeg($dst,null,86);$clean=ob_get_clean();imagedestroy($dst);imagedestroy($src);
    if(!$ok||!is_string($clean)||strlen($clean)>1500000)throw new InvalidArgumentException('Image encode failed');
    $db->beginTransaction();try{
      if(query("UPDATE media_editorial SET version=version+1,updated=? WHERE id=? AND version=? AND state='draft'",[time(),$id,$version])->rowCount()!==1)throw new InvalidArgumentException('Draft required or stale version');
      $s=$db->prepare('INSERT INTO media_editorial_photo(article_id,data,bytes) VALUES(?,?,?) ON CONFLICT(article_id) DO UPDATE SET data=excluded.data,bytes=excluded.bytes');
      $s->bindValue(1,$id);$s->bindValue(2,$clean,PDO::PARAM_LOB);$s->bindValue(3,strlen($clean),PDO::PARAM_INT);$s->execute();
      audit($actor,'media:photo',$id);$db->commit();
    }catch(Throwable $x){if($db->inTransaction())$db->rollBack();throw $x;}
}
function mediaEditorialRemovePhoto(array $raw,string $actor): void {
    global $db;
    $id=expoControlId($raw);$version=expoControlInt($raw,'version',1,2147483647);
    $db->beginTransaction();try{
      if(query("UPDATE media_editorial SET version=version+1,updated=? WHERE id=? AND version=? AND state='draft'",[time(),$id,$version])->rowCount()!==1)throw new InvalidArgumentException('Draft required or stale version');
      query('DELETE FROM media_editorial_photo WHERE article_id=?',[$id]);audit($actor,'media:photo-remove',$id);$db->commit();
    }catch(Throwable $x){if($db->inTransaction())$db->rollBack();throw $x;}
}
function mediaEditorialFields(array $r): void {
    ?>
<label>Заголовок<input name="title" maxlength="180" required value="<?=e($r['title']??'')?>"></label>
<label>Рубрика<select name="category"><?php foreach(MEDIA_CATEGORIES as $key=>$name):?><option value="<?=e($key)?>" <?=($r['category']??'berger')===$key?'selected':''?>><?=e($name)?></option><?php endforeach;?></select></label>
<label>Тип материала<select name="kind"><?php foreach(MEDIA_KINDS as $key=>$name):?><option value="<?=e($key)?>" <?=($r['kind']??'article')===$key?'selected':''?>><?=e($name)?></option><?php endforeach;?></select></label>
<label>Язык оригинала<select name="language"><?php foreach(['ru'=>'Русский','en'=>'English','zh'=>'中文'] as $key=>$name):?><option value="<?=$key?>" <?=($r['language']??'ru')===$key?'selected':''?>><?=e($name)?></option><?php endforeach;?></select></label>
<label>Текст (обычный текст, без HTML)<textarea name="body" rows="9" maxlength="12000" required><?=e($r['body']??'')?></textarea></label>
<label>Ссылка на источник или оригинальное интервью / видео (HTTPS, необязательно)<input type="url" name="link" maxlength="1000" value="<?=e($r['link']??'')?>"></label>
<label>Авторство и права на фото / материал<input name="credit" maxlength="200" value="<?=e($r['credit']??'')?>"></label>
<label>Рекламодатель, маркировка и идентификатор при необходимости (для рекламы/партнёрского материала)<input name="ad_label" maxlength="200" value="<?=e($r['ad_label']??'')?>"></label>
<?php
}

function orderStateLabel(string $state): string {return ['new'=>'Новая','review'=>'На рассмотрении','accepted'=>'Согласована','closed'=>'Закрыта','cancelled'=>'Отменена'][$state]??'Неизвестно';}
if(PHP_SAPI==='cli'){
    $cmd=$argv[1]??'';
    if($cmd==='invite-exhibitor'){
        $email=strtolower(trim($argv[2]??''));$uid=query('SELECT id FROM users WHERE email=?',[$email])->fetchColumn();
        if(!$uid)fail(400,'Existing customer required');
        try{expoGrant((int)$uid);}catch(InvalidArgumentException $x){fail(400,'Eligible customer required');}
        audit('cli','expo:grant',(string)$uid);echo "Exhibitor access granted\n";exit;
    }
    if($cmd==='media-editorial-test'){
        if(getenv('BERGER_MEDIA_EDITORIAL_TEST')!=='1'||(int)query('SELECT COUNT(*) FROM media_editorial')->fetchColumn()!==0)fail(400,'Disposable editorial database required');
        $raw=['title'=>'Synthetic editorial','body'=>"Example\nText",'category'=>'ai','kind'=>'advert','language'=>'en','link'=>'https://example.invalid/video'];
        $id=mediaEditorialSave($raw,'test');
        try{mediaEditorialState(['id'=>$id,'version'=>'1','state'=>'published','rights'=>'1','checked'=>'1'],'test');exit(1);}catch(InvalidArgumentException $x){}
        $raw['id']=$id;$raw['version']='1';$raw['ad_label']='Synthetic sponsor';$raw['credit']='Synthetic image';
        mediaEditorialSave($raw,'test');try{mediaEditorialSave($raw,'test');exit(1);}catch(InvalidArgumentException $x){}
        $version=2;
        if(extension_loaded('gd')){
          $im=imagecreatetruecolor(2,2);ob_start();imagepng($im);$png=ob_get_clean();imagedestroy($im);
          mediaEditorialPhoto(['id'=>$id,'version'=>'2'],$png,'test');$version++;
          $jpeg=query('SELECT data FROM media_editorial_photo WHERE article_id=?',[$id])->fetchColumn();if(substr($jpeg,0,2)!=="\xff\xd8")exit(1);
        }
        mediaEditorialState(['id'=>$id,'version'=>(string)$version,'state'=>'review'],'test');$version++;
        try{mediaEditorialState(['id'=>$id,'version'=>(string)$version,'state'=>'published'],'test');exit(1);}catch(InvalidArgumentException $x){}
        mediaEditorialState(['id'=>$id,'version'=>(string)$version,'state'=>'published','rights'=>'1','checked'=>'1'],'test');$version++;
        if(query('SELECT state FROM media_editorial WHERE id=?',[$id])->fetchColumn()!=='published')exit(1);
        $raw['version']=(string)$version;try{mediaEditorialSave($raw,'test');exit(1);}catch(InvalidArgumentException $x){}
        mediaEditorialState(['id'=>$id,'version'=>(string)$version,'state'=>'archived'],'test');
        if(query("SELECT COUNT(*) FROM media_editorial WHERE state='published'")->fetchColumn()!=0)exit(1);
        echo "Editorial lifecycle and approval checks passed\n";exit;
    }
    if($cmd==='expo-control-test'){
        if(getenv('BERGER_EXPO_CONTROL_TEST')!=='1'||(int)query('SELECT COUNT(*) FROM expo_control_places')->fetchColumn()!==0)fail(400,'Disposable EXPO database required');
        $uid=(int)query('SELECT id FROM users WHERE email=?',['customer@example.invalid'])->fetchColumn();
        $r=expoProfile($uid);expoChangeStage($uid,'review','test',(int)$r['version'],false);
        $r=expoProfile($uid);expoChangeStage($uid,'approved','test',(int)$r['version'],true);
        $raw=['target'=>(string)$uid,'slot'=>'1','plan'=>'STANDARD','start'=>'2027-01-01','end'=>'2027-01-31','agreed'=>'15000'];
        $id=expoControlPlace($raw,'test');
        try{expoControlPlace($raw,'test');exit(1);}catch(InvalidArgumentException $x){}
        $cash=['place'=>$id,'kind'=>'receipt','amount'=>'10000','reference'=>'TEST-CASH','day'=>gmdate('Y-m-d')];
        try{expoControlCash($cash,'test');exit(1);}catch(InvalidArgumentException $x){}
        expoControlState(['id'=>$id,'state'=>'confirmed','version'=>'1'],'test');
        try{expoControlState(['id'=>$id,'state'=>'finished','version'=>'1'],'test');exit(1);}catch(InvalidArgumentException $x){}
        expoControlCash($cash,'test');try{expoControlCash($cash,'test');exit(1);}catch(InvalidArgumentException $x){}
        $cash['kind']='refund';$cash['reference']='TEST-REFUND';$cash['amount']='2000';expoControlCash($cash,'test');
        $cash['reference']='TEST-OVER';$cash['amount']='9000';try{expoControlCash($cash,'test');exit(1);}catch(InvalidArgumentException $x){}
        expoControlPlan(['code'=>'STANDARD','rate'=>'17000','enabled'=>'1','version'=>'1'],'test');
        if((int)query('SELECT rate_minor FROM expo_control_places WHERE id=?',[$id])->fetchColumn()!==1500000)exit(1);
        $ev=expoControlEvent(['title'=>'Synthetic conference','hall'=>'1','day'=>'2027-02-01','clock'=>'10:30','duration'=>'30'],'test');
        expoControlState(['id'=>$ev,'state'=>'scheduled','version'=>'1'],'test',true);
        if(query('SELECT state FROM expo_control_events WHERE id=?',[$ev])->fetchColumn()!=='scheduled')exit(1);
        echo "EXPO control placement, cash, tariff and event checks passed\n";exit;
    }
    if($cmd==='expo-test'){
        if(getenv('BERGER_EXPO_TEST')!=='1'||(int)query('SELECT COUNT(*) FROM expo_profiles')->fetchColumn()!==0)fail(400,'Disposable EXPO database required');
        $uid=(int)query('SELECT id FROM users WHERE email=?',['customer@example.invalid'])->fetchColumn();
        $aid=(int)query('SELECT id FROM users WHERE email=?',['admin@example.invalid'])->fetchColumn();
        expoGrant($uid);
        try{expoGrant($aid);exit(1);}catch(InvalidArgumentException $x){}
        expoEdit($uid,['company'=>'Synthetic exhibitor','description'=>'Example','theme'=>'navy','hall'=>'1','version'=>'1']);
        $id=expoProduct($uid,['title'=>'Test product','description'=>'Example only']);
        try{expoRemove($aid,$id,'product');exit(1);}catch(InvalidArgumentException $x){}
        $pdf="%PDF-1.4\n% synthetic fixture\n%%EOF\n";
        $mid=expoMaterial($uid,'catalog.pdf',$pdf);
        try{expoReadMaterial($uid+999,$mid,false);exit(1);}catch(InvalidArgumentException $x){}
        if(expoReadMaterial($uid,$mid,false)['data']!==$pdf)exit(1);
        $r=expoProfile($uid);expoChangeStage($uid,'review','test',(int)$r['version'],false);
        $r=expoProfile($uid);expoChangeStage($uid,'approved','test',(int)$r['version'],true);
        expoRemove($uid,$mid,'material');if(expoProfile($uid)['stage']!=='draft')exit(1);
        $qid=expoInquiry($uid,['subject'=>'Synthetic enquiry','body'=>'No real contact'],'test');expoInquiryDone($uid,$qid);
        if(query('SELECT stage FROM expo_inquiries WHERE id=?',[$qid])->fetchColumn()!=='reviewed')exit(1);
        echo "EXPO exhibitor access, private materials, review and inquiry checks passed\n";exit;
    }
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
    }elseif($user&&(int)$user['is_admin']===1&&in_array($action,['enquiry_state','enquiry_remove'],true)){
        if(!is_file(__DIR__.'/enquiry_lib.php'))fail(503,'Enquiry module not installed');
        require_once __DIR__.'/enquiry_lib.php';
        try{$edb=enquiryOpen($dir);enquiryAdminChange($edb,$_POST,$action==='enquiry_remove');audit('admin:'.$user['id'],$action,(string)$_POST['id']);}catch(InvalidArgumentException $x){fail(400,'Invalid or stale enquiry');}catch(Throwable $x){fail(503,'Enquiry registry unavailable');}
        header('Location: /account.php#businessEnquiries',true,303);exit;
    }elseif($user&&(int)$user['is_admin']===1&&is_string($action)&&str_starts_with($action,'media_')){
        try{
          if($action==='media_save')mediaEditorialSave($_POST,'admin:'.$user['id']);
          elseif($action==='media_state')mediaEditorialState($_POST,'admin:'.$user['id']);
          elseif($action==='media_remove_photo')mediaEditorialRemovePhoto($_POST,'admin:'.$user['id']);
          elseif($action==='media_photo'){
            $f=$_FILES['photo']??null;
            if(!is_array($f)||($f['error']??null)!==UPLOAD_ERR_OK||!is_string($f['tmp_name']??null)||!is_uploaded_file($f['tmp_name'])||($f['size']??0)>4194304)throw new InvalidArgumentException('Invalid upload');
            $bytes=file_get_contents($f['tmp_name'],false,null,0,4194305);if($bytes===false)throw new InvalidArgumentException('Invalid upload');
            mediaEditorialPhoto($_POST,$bytes,'admin:'.$user['id']);
          }else throw new InvalidArgumentException('Unknown action');
        }catch(InvalidArgumentException $x){fail(400,'Invalid or stale editorial record; check fields, permissions and publication confirmations.');}
        header('Location: /account.php#mediaEditorial',true,303);exit;
    }elseif($user&&(int)$user['is_admin']===1&&is_string($action)&&str_starts_with($action,'control_')){
        try{expoControlDispatch($action,$_POST,'admin:'.$user['id']);}catch(InvalidArgumentException $x){fail(400,'Invalid or stale EXPO control record. Check status, slot, date and amounts.');}
        header('Location: /account.php#expoControl',true,303);exit;
    }elseif($user&&is_string($action)&&str_starts_with($action,'expo_')){
        $uid=(int)$user['id'];$admin=(int)$user['is_admin']===1;
        try{
          if($action==='expo_download'){
            if(!$admin)expoProfile($uid);
            $r=expoReadMaterial($uid,tradeText($_POST,'id',32,true),$admin);
            header('Content-Type: application/octet-stream');header('Content-Disposition: attachment; filename="'.$r['name'].'"');header('Content-Length: '.(int)$r['bytes']);echo $r['data'];exit;
          }
          if($admin){
            $target=filter_var($_POST['target']??null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
            if($target===false)throw new InvalidArgumentException('Invalid target');
            if($action==='expo_grant'){expoGrant($target);audit('admin:'.$uid,'expo:grant',(string)$target);}
            elseif($action==='expo_review')expoChangeStage($target,tradeText($_POST,'stage',20,true),'admin:'.$uid,(int)($_POST['version']??0),true);
            elseif($action==='expo_inquiry')expoInquiry($target,$_POST,'admin:'.$uid);
            else throw new InvalidArgumentException('Unknown action');
          }else{
            expoProfile($uid);
            if($action==='expo_edit')expoEdit($uid,$_POST);
            elseif($action==='expo_submit')expoChangeStage($uid,'review','exhibitor:'.$uid,(int)($_POST['version']??0),false);
            elseif($action==='expo_product')expoProduct($uid,$_POST);
            elseif($action==='expo_upload'){
              $f=$_FILES['material']??null;
              if(!is_array($f)||($f['error']??null)!==UPLOAD_ERR_OK||!is_string($f['tmp_name']??null)||!is_uploaded_file($f['tmp_name'])||!is_string($f['name']??null)||($f['size']??0)>4194304)throw new InvalidArgumentException('Upload failed or exceeds limit');
              $bytes=file_get_contents($f['tmp_name'],false,null,0,4194305);if($bytes===false)throw new InvalidArgumentException('Upload failed');expoMaterial($uid,$f['name'],$bytes);
            }elseif($action==='expo_remove')expoRemove($uid,tradeText($_POST,'id',32,true),tradeText($_POST,'type',16,true));
            elseif($action==='expo_inquiry_done')expoInquiryDone($uid,tradeText($_POST,'id',32,true));
            else throw new InvalidArgumentException('Unknown action');
          }
        }catch(InvalidArgumentException $x){fail(400,'Invalid, stale or unauthorized EXPO request. Check fields and file limits.');}
        header('Location: /account.php#expo',true,303);exit;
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
?><!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title><?=($user&&(int)$user['is_admin']===1)?'BERGER CONTROL — кабинет руководителя':'BERGER — закрытый кабинет'?></title><style>body{margin:0;background:#eff4f8;color:#102a43;font:16px/1.5 system-ui}header{background:#102a43;color:#fff;padding:22px}main{max-width:900px;margin:auto;padding:20px}section{background:white;border:1px solid #d5e0e9;padding:24px;margin:16px 0}label{display:block;margin:10px 0}input:not([type=checkbox]){width:100%;box-sizing:border-box;padding:12px;border:1px solid #aab9c8}textarea,select{width:100%;box-sizing:border-box;padding:10px;border:1px solid #aab9c8;font:inherit}details{margin:12px 0}summary{cursor:pointer;font-weight:600}button{background:#226b9b;color:white;border:0;padding:12px 20px;font:inherit;cursor:pointer}small{color:#52697d}a{color:inherit}article{border-top:1px solid #d5e0e9;padding:12px 0;overflow-wrap:anywhere}.control-dashboard{border-top:3px solid #b89965}.control-kicker{font-size:11px;letter-spacing:.14em;color:#52697d}.control-dashboard h2{font-family:Georgia,serif;font-weight:400;font-size:36px;margin:8px 0}.control-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}.control-grid a{display:grid;gap:8px;border:1px solid #d5e0e9;background:#f4f6f7;padding:15px;text-decoration:none}.control-grid strong{font-size:27px}.control-grid span{font-size:12px}.control-links{display:flex;flex-wrap:wrap;gap:10px;margin-top:18px}.control-links a{border:1px solid #d5e0e9;padding:7px 10px;font-size:13px}section{scroll-margin-top:12px}@media(max-width:480px){main{padding:10px}section{padding:15px}.control-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.control-grid a{padding:10px}}</style></head><body><header><a href="/">BERGER GLOBAL</a><h1><?=($user&&(int)$user['is_admin']===1)?'BERGER CONTROL':'Закрытый кабинет'?></h1></header><main>
<?php if(!$user):?><section><h2>Вход по приглашению</h2><p>Доступ предоставляется командой BERGER. Самостоятельная регистрация пока закрыта.</p><?php if($error):?><p role="alert"><?=e($error)?></p><?php endif;?><form method="post"><input type="hidden" name="csrf" value="<?=$csrf?>"><input type="hidden" name="action" value="login"><label>Email<input type="email" name="email" required maxlength="254" autocomplete="username"></label><label>Пароль<input type="password" name="password" required autocomplete="current-password"></label><button>Войти</button></form></section>
<?php else:?><section><p><?=e($user['email'])?></p><form method="post"><input type="hidden" name="csrf" value="<?=$csrf?>"><input type="hidden" name="action" value="logout"><button>Выйти</button></form></section><?php if((int)$user['is_admin']===1):?>
<section id="bergerControl" class="control-dashboard"><p class="control-kicker">BERGER GROUP / PRIVATE MANAGEMENT</p><h2>BERGER CONTROL</h2><p>Единая панель руководителя. Сводка внутренних записей, не подтверждение договоров или банковских поступлений.</p><div class="control-grid">
<a href="#businessEnquiries"><small>Входящие заявки</small><strong><?php if(is_file(__DIR__.'/enquiry_lib.php')&&is_file($dir.'/enquiries.sqlite')){try{require_once __DIR__.'/enquiry_lib.php';$roll=enquiryOpen($dir);enquiryPurge($roll,time());echo (int)enquiryRun($roll,"SELECT COUNT(*) FROM enquiries WHERE state='new'")->fetchColumn();}catch(Throwable $x){echo '—';}}else{echo '—';}?></strong><span>Реестр обращений</span></a>
<a href="#crm"><small>Компании CRM</small><strong><?=(int)query('SELECT COUNT(*) FROM crm_companies')->fetchColumn()?></strong><span>Контакты и переговоры</span></a>
<a href="#trade"><small>Предложения</small><strong><?=(int)query('SELECT COUNT(*) FROM trade_quotes')->fetchColumn()?></strong><span>Коммерческие предложения</span></a>
<a href="#contracts"><small>Договоры</small><strong><?=(int)query('SELECT COUNT(*) FROM trade_contracts')->fetchColumn()?></strong><span>Реестр договоров</span></a>
<a href="#expoControl"><small>EXPO</small><strong><?=(int)query("SELECT COUNT(*) FROM expo_control_places WHERE state IN ('reserved','confirmed')")->fetchColumn()?> / 24</strong><span>Занятые слоты</span></a>
<a href="#mediaEditorial"><small>MEDIA</small><strong><?=(int)query("SELECT COUNT(*) FROM media_editorial WHERE state='review'")->fetchColumn()?></strong><span>Материалы на проверке</span></a>
</div><nav class="control-links"><a href="#expoAnalytics">Аналитика EXPO</a><a href="#expo">Экспоненты</a><a href="#mediaEditorial">Редакция</a><a href="/">Публичный сайт</a></nav><p><small>Данные не являются полноценной финансовой отчётностью. Публичный приём заявок и размещение материалов подключаются отдельно.</small></p></section>
<section id="expoControl"><h2>BERGER EXPO ADMIN CONTROL</h2><p>Закрытый операционный центр. Внутренние записи не меняют публичную выставку, не бронируют реальную встречу и не являются договором, счётом или банковской оплатой.</p>
<p><a href="#expoAnalytics">Аналитика</a> · <a href="#expo">Экспоненты и материалы</a> · <a href="#expoPlaces">Размещение</a> · <a href="#expoEvents">Мероприятия</a> · <a href="#expoCash">Финансы</a> · <a href="#expoPlans">Тарифы</a></p>
<?php $controlActive=query("SELECT hall,slot,COUNT(*) AS n FROM expo_control_places WHERE state IN ('reserved','confirmed') GROUP BY hall,slot")->fetchAll();$controlOccupied=[];foreach($controlActive as $r)$controlOccupied[$r['hall'].'-'.$r['slot']]=true;
$controlFinance=query("SELECT COALESCE(SUM(CASE WHEN kind='receipt' THEN amount_minor ELSE 0 END),0) AS receipts,COALESCE(SUM(CASE WHEN kind='refund' THEN amount_minor ELSE 0 END),0) AS refunds FROM expo_control_cash")->fetch();
$controlPlanned=(int)query("SELECT COALESCE(SUM(agreed_minor),0) FROM expo_control_places WHERE state='reserved'")->fetchColumn();
$controlConfirmed=(int)query("SELECT COALESCE(SUM(agreed_minor),0) FROM expo_control_places WHERE state IN ('confirmed','finished')")->fetchColumn();?>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px"><article>Занятые слоты<h3><?=count($controlOccupied)?> / 24</h3></article><article>Подтверждённые мероприятия<h3><?=(int)query("SELECT COUNT(*) FROM expo_control_events WHERE state='scheduled'")->fetchColumn()?></h3></article><article>План по резервам<h3><?=e(tradeFormat($controlPlanned))?> ₽</h3></article><article>Согласованная сумма участия<h3><?=e(tradeFormat($controlConfirmed))?> ₽</h3></article><article>Внесённые поступления<h3><?=e(tradeFormat((int)$controlFinance['receipts']))?> ₽</h3></article><article>Внесённые возвраты<h3><?=e(tradeFormat((int)$controlFinance['refunds']))?> ₽</h3></article><article>Чистые поступления<h3><?=e(tradeFormat((int)$controlFinance['receipts']-(int)$controlFinance['refunds']))?> ₽</h3></article></div>
<p>Итоги за всё время; RUB, ручной учёт отдельно от продаж ПО. Суммы резервов и согласований не являются выручкой. Чистые поступления не являются прибылью.</p>
<h3 id="expoPlaces">План размещения — 6 павильонов</h3><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><thead><tr><th>Павильон</th><?php for($i=1;$i<=4;$i++):?><th>0<?=$i?></th><?php endfor;?></tr></thead><tbody><?php foreach(EXPO_HALLS as $i=>$name):?><tr><td><?=e($name)?></td><?php for($j=1;$j<=4;$j++):?><td style="padding:6px;border:1px solid #d5e0e9;background:<?=isset($controlOccupied[$i.'-'.$j])?'#dce7f0':'#fff'?>"><?=isset($controlOccupied[$i.'-'.$j])?'Занят':'Свободен'?></td><?php endfor;?></tr><?php endforeach;?></tbody></table></div>
<?php $controlEligible=query("SELECT p.user_id,p.company,p.hall FROM expo_profiles p JOIN users u ON u.id=p.user_id WHERE p.stage='approved' AND u.enabled=1 AND NOT EXISTS(SELECT 1 FROM expo_control_places c WHERE c.user_id=p.user_id AND c.state IN ('reserved','confirmed')) ORDER BY p.updated DESC LIMIT 100")->fetchAll();$controlPlans=query('SELECT * FROM expo_control_plans ORDER BY monthly_minor')->fetchAll();$controlEnabled=array_values(array_filter($controlPlans,fn($r)=>(int)$r['enabled']===1));?>
<?php if($controlEligible&&$controlEnabled):?><details><summary>Зарезервировать место</summary><form method="post"><?php expoHidden($csrf,'control_place');?><label>Одобренный экспонент<select name="target"><?php foreach($controlEligible as $r):?><option value="<?=(int)$r['user_id']?>"><?=e($r['company'].' / '.EXPO_HALLS[$r['hall']])?></option><?php endforeach;?></select></label><label>Номер стенда (в отрасли экспонента)<select name="slot"><?php for($i=1;$i<=4;$i++):?><option value="<?=$i?>">0<?=$i?></option><?php endfor;?></select></label><label>Тариф<select name="plan"><?php foreach($controlEnabled as $r):?><option value="<?=e($r['code'])?>"><?=e($r['code'].' — '.tradeFormat((int)$r['monthly_minor']))?> ₽/мес.</option><?php endforeach;?></select></label><label>Начало<input type="date" name="start" required></label><label>Окончание<input type="date" name="end" required></label><label>Согласованная сумма за весь период, ₽ (вручную)<input name="agreed" inputmode="decimal" required></label><button>Создать внутренний резерв</button></form></details><?php else:?><p>Для нового резерва необходим одобренный свободный экспонент и действующий тариф.</p><?php endif;?>
<?php $cp=filter_var($_GET['control_page']??1,FILTER_VALIDATE_INT,['options'=>['min_range'=>1,'max_range'=>10000]])?:1;
$places=query('SELECT c.*,p.company FROM expo_control_places c JOIN expo_profiles p ON p.user_id=c.user_id ORDER BY c.created DESC,c.id LIMIT 26 OFFSET '.(($cp-1)*25))->fetchAll();$cMore=count($places)>25;$places=array_slice($places,0,25);$pStates=['reserved'=>['confirmed','cancelled'],'confirmed'=>['finished','cancelled']];foreach($places as $r):?><article><strong><?=e($r['company'])?> · <?=e(EXPO_HALLS[$r['hall']])?> / 0<?=(int)$r['slot']?></strong><p><?=e($r['plan'])?> · <?=e($r['start_day'].' — '.$r['end_day'])?> · <?=e(EXPO_PLACE_STATES[$r['state']])?></p><p>Сумма периода: <?=e(tradeFormat((int)$r['agreed_minor']))?> ₽; тариф при резерве: <?=e(tradeFormat((int)$r['rate_minor']))?> ₽/мес.</p>
<?php $net=(int)query("SELECT COALESCE(SUM(CASE WHEN kind='receipt' THEN amount_minor ELSE -amount_minor END),0) FROM expo_control_cash WHERE place_id=?",[$r['id']])->fetchColumn();?><p>Чистые внесённые поступления: <?=e(tradeFormat($net))?> ₽</p>
<?php if(isset($pStates[$r['state']])):?><form method="post"><?php expoHidden($csrf,'control_place_state');?><input type="hidden" name="id" value="<?=e($r['id'])?>"><input type="hidden" name="version" value="<?=(int)$r['version']?>"><select name="state"><?php foreach($pStates[$r['state']] as $st):?><option value="<?=e($st)?>"><?=e(EXPO_PLACE_STATES[$st])?></option><?php endforeach;?></select><button>Сохранить статус</button></form><?php endif;?>
<?php if(in_array($r['state'],['confirmed','finished'],true)||$net>0):?><details><summary>Внести поступление или возврат</summary><form method="post"><?php expoHidden($csrf,'control_cash');?><input type="hidden" name="place" value="<?=e($r['id'])?>"><label>Операция<select name="kind"><?php if(in_array($r['state'],['confirmed','finished'],true)):?><option value="receipt">Поступление</option><?php endif;?><?php if($net>0):?><option value="refund">Возврат</option><?php endif;?></select></label><label>Сумма ₽<input name="amount" inputmode="decimal" required></label><label>Уникальный номер банковского документа (без реквизитов)<input name="reference" maxlength="60" required></label><label>Дата фактической операции<input type="date" name="day" required></label><button>Записать подтверждённую вручную операцию</button></form></details><?php endif;?></article><?php endforeach;?>
<p><?php if($cp>1):?><a href="?control_page=<?=$cp-1?>#expoPlaces">← Назад</a> · <?php endif;?>Страница <?=$cp?><?php if($cMore):?> · <a href="?control_page=<?=$cp+1?>#expoPlaces">Далее →</a><?php endif;?></p><p>Резерв блокирует слот независимо от дат до отмены или завершения. EXCLUSIVE здесь только тарифная запись, отдельное VIP-пространство согласовывается вручную.</p>
<h3 id="expoEvents">Реестр мероприятий (МСК, UTC+3)</h3><details><summary>Создать мероприятие</summary><form method="post"><?php expoHidden($csrf,'control_event');?><label>Название<input name="title" maxlength="120" required></label><label>Отрасль<select name="hall"><?php foreach(EXPO_HALLS as $i=>$name):?><option value="<?=$i?>"><?=e($name)?></option><?php endforeach;?></select></label><label>Дата<input type="date" name="day" required></label><label>Время МСК<input type="time" name="clock" required></label><label>Продолжительность, минут<input type="number" name="duration" min="5" max="480" value="30" required></label><button>Создать черновик мероприятия</button></form></details>
<?php $ep=filter_var($_GET['control_event_page']??1,FILTER_VALIDATE_INT,['options'=>['min_range'=>1,'max_range'=>10000]])?:1;$events=query('SELECT * FROM expo_control_events ORDER BY day DESC,clock DESC,id LIMIT 26 OFFSET '.(($ep-1)*25))->fetchAll();$eMore=count($events)>25;$events=array_slice($events,0,25);$eStates=['draft'=>['scheduled','cancelled'],'scheduled'=>['completed','cancelled']];foreach($events as $r):?><article><strong><?=e($r['title'])?></strong><p><?=e($r['day'].' '.$r['clock'])?> МСК · <?=e(EXPO_HALLS[$r['hall']])?> · <?=(int)$r['duration']?> мин · <?=e(EXPO_EVENT_STATES[$r['state']])?></p><?php if(isset($eStates[$r['state']])):?><form method="post"><?php expoHidden($csrf,'control_event_state');?><input type="hidden" name="id" value="<?=e($r['id'])?>"><input type="hidden" name="version" value="<?=(int)$r['version']?>"><select name="state"><?php foreach($eStates[$r['state']] as $st):?><option value="<?=e($st)?>"><?=e(EXPO_EVENT_STATES[$st])?></option><?php endforeach;?></select><button>Сохранить статус</button></form><?php endif;?></article><?php endforeach;?>
<p><?php if($ep>1):?><a href="?control_event_page=<?=$ep-1?>#expoEvents">← Назад</a> · <?php endif;?>Страница <?=$ep?><?php if($eMore):?> · <a href="?control_event_page=<?=$ep+1?>#expoEvents">Далее →</a><?php endif;?></p><p>Не публикуется на EXPO LIVE автоматически; проверка пересечений, приглашения и видеосвязь не подключены.</p>
<h3 id="expoCash">Журнал финансовых операций</h3><p>Ручные записи по документам. Нет банковской интеграции, фискализации и автоматических платежей. Записи неизменяемые; возврат учитывается отдельно.</p>
<?php $fp=filter_var($_GET['control_cash_page']??1,FILTER_VALIDATE_INT,['options'=>['min_range'=>1,'max_range'=>10000]])?:1;$cashRows=query('SELECT c.*,p.company FROM expo_control_cash c JOIN expo_control_places x ON x.id=c.place_id JOIN expo_profiles p ON p.user_id=x.user_id ORDER BY c.day DESC,c.created DESC,c.id LIMIT 51 OFFSET '.(($fp-1)*50))->fetchAll();$fMore=count($cashRows)>50;foreach(array_slice($cashRows,0,50) as $r):?><article><?=e($r['day'].' · '.$r['company'].' · '.$r['reference'])?><br><?=e($r['kind']==='receipt'?'Поступление':'Возврат')?> — <?=e(tradeFormat((int)$r['amount_minor']))?> ₽</article><?php endforeach;?><p><?php if($fp>1):?><a href="?control_cash_page=<?=$fp-1?>#expoCash">← Назад</a> · <?php endif;?>Страница <?=$fp?><?php if($fMore):?> · <a href="?control_cash_page=<?=$fp+1?>#expoCash">Далее →</a><?php endif;?></p>
<h3 id="expoPlans">Внутренние тарифы</h3><p>Изменения применяются к новым резервам, не меняют ранее согласованные суммы или публичную страницу. Публичные цены обновляются отдельно после согласования.</p>
<?php foreach($controlPlans as $r):?><details><summary><?=e($r['code'])?> — <?=e(tradeFormat((int)$r['monthly_minor']))?> ₽/мес. · <?=(int)$r['enabled']===1?'Активен':'Выключен'?></summary><form method="post"><?php expoHidden($csrf,'control_plan');?><input type="hidden" name="code" value="<?=e($r['code'])?>"><input type="hidden" name="version" value="<?=(int)$r['version']?>"><label>Новый тариф, ₽/мес.<input name="rate" value="<?=e(str_replace(' ','',tradeFormat((int)$r['monthly_minor'])))?>" inputmode="decimal" required></label><label>Доступность<select name="enabled"><option value="1" <?=(int)$r['enabled']===1?'selected':''?>>Активен</option><option value="0" <?=(int)$r['enabled']===0?'selected':''?>>Выключен</option></select></label><button>Сохранить внутренний тариф</button></form></details><?php endforeach;?></section>
<section id="expoAnalytics"><h2>BERGER EXPO ANALYTICS</h2><p>События с добровольным включением статистики. Просмотры не равны уникальным посетителям; черновики не равны отправленным заявкам. Счётчики не защищены от накрутки. Данные в UTC, за последние 30 дней.</p>
<?php $statsPath=$dir.'/expo_stats.sqlite';$analyticsRows=[];$analyticsAvailable=false;
if(is_file($statsPath)&&!is_link($statsPath)){try{$adb=new PDO('sqlite:'.$statsPath,null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);$adb->exec('PRAGMA query_only=ON; PRAGMA busy_timeout=3000');$stmt=$adb->prepare('SELECT event,hall,booth,SUM(n) AS n FROM counts WHERE day>=? GROUP BY event,hall,booth');$stmt->execute([gmdate('Y-m-d',time()-29*86400)]);$analyticsRows=$stmt->fetchAll();$analyticsAvailable=true;}catch(Throwable $x){}}
if(!$analyticsAvailable):?><p>Сбор статистики ещё не подключён или данных нет.</p><?php else:
$eventNames=['view'=>'Просмотры EXPO','hall'=>'Входы в павильоны','booth'=>'Просмотры стендов','market'=>'Работа с каталогом','guide'=>'Запросы помощнику','studio'=>'Запросы на дизайн','live'=>'Запросы EXPO LIVE','draft'=>'Подготовленные письма'];$totals=array_fill_keys(array_keys($eventNames),0);
foreach($analyticsRows as $r){if(isset($totals[$r['event']]))$totals[$r['event']]+=(int)$r['n'];}
?><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px"><?php foreach($eventNames as $k=>$label):?><article><small><?=e($label)?></small><h3><?=number_format($totals[$k],0,',',' ')?></h3></article><?php endforeach;?></div>
<h3>Интерес к павильонам</h3><?php foreach(EXPO_HALLS as $i=>$name):$n=0;foreach($analyticsRows as $r)if($r['event']==='hall'&&(int)$r['hall']===$i)$n+=(int)$r['n'];?><p><?=e($name)?> — <?=$n?></p><progress value="<?=$n?>" max="<?=max(1,$totals['hall'])?>" style="width:100%"></progress><?php endforeach;?>
<h3>Популярность стендов</h3><?php $booths=array_values(array_filter($analyticsRows,fn($r)=>$r['event']==='booth'));usort($booths,fn($a,$b)=>(int)$b['n']<=>(int)$a['n']);foreach(array_slice($booths,0,10) as $r):?><p><?=e(EXPO_HALLS[(int)$r['hall']]??'')?> / STAND 0<?=1+(int)$r['booth']?> — <?=(int)$r['n']?></p><?php endforeach;endif;?>
<h3>Реестр экспонентов</h3><p>Подключённые кабинеты: <?=(int)query('SELECT COUNT(*) FROM expo_profiles')->fetchColumn()?> · Одобрены для подготовки: <?=(int)query("SELECT COUNT(*) FROM expo_profiles WHERE stage='approved'")->fetchColumn()?></p><p>Запросы, внесённые оператором: <?=(int)query('SELECT COUNT(*) FROM expo_inquiries')->fetchColumn()?>. Это отдельный реестр за всё время, не автоматически полученные письма.</p><p>Статистика конкретного реального производителя пока не измеряется: публичные стенды демонстрационные.</p></section>
<section id="expo"><h2>BERGER EXPO — управление экспонентами</h2><p>Доступ предоставляется существующим клиентам вручную. Одобрение не публикует стенд автоматически. Материалы не проверены на вредоносный код; не открывайте непроверенные файлы.</p>
<?php $eligible=query('SELECT users.id,email FROM users WHERE enabled=1 AND NOT EXISTS(SELECT 1 FROM admins WHERE user_id=users.id) AND NOT EXISTS(SELECT 1 FROM expo_profiles WHERE user_id=users.id) ORDER BY users.id DESC LIMIT 100')->fetchAll();if($eligible):?><form method="post"><?php expoHidden($csrf,'expo_grant');?><label>Предоставить доступ<select name="target"><?php foreach($eligible as $r):?><option value="<?=(int)$r['id']?>"><?=e($r['email'])?></option><?php endforeach;?></select></label><button>Открыть кабинет экспонента</button></form><?php endif;?>
<?php $xp=filter_var($_GET['expo_page']??1,FILTER_VALIDATE_INT,['options'=>['min_range'=>1,'max_range'=>10000]])?:1;
$expos=query('SELECT expo_profiles.*,users.email FROM expo_profiles JOIN users ON users.id=expo_profiles.user_id ORDER BY updated DESC,user_id LIMIT 26 OFFSET '.(($xp-1)*25))->fetchAll();$xm=count($expos)>25;$expos=array_slice($expos,0,25);
foreach($expos as $r):?><article><strong><?=e($r['company']?:'Новый экспонент')?> · <?=e($r['email'])?></strong><p><?=e(EXPO_HALLS[$r['hall']])?> · <?=e(EXPO_STAGES[$r['stage']])?></p><details><summary>Стенд и материалы</summary><p><?=e($r['description'])?></p><?php foreach(query('SELECT title,description FROM expo_products WHERE user_id=? ORDER BY created',[$r['user_id']])->fetchAll() as $pr):?><p><strong><?=e($pr['title'])?></strong> — <?=e($pr['description'])?></p><?php endforeach;?>
<?php foreach(query('SELECT id,name,bytes FROM expo_materials WHERE user_id=?',[$r['user_id']])->fetchAll() as $m):?><form method="post"><?php expoHidden($csrf,'expo_download');?><input type="hidden" name="id" value="<?=e($m['id'])?>"><button>Скачать <?=e($m['name'])?> (<?=(int)ceil($m['bytes']/1024)?> КБ)</button></form><?php endforeach;?>
<?php if($r['stage']==='review'):?><form method="post"><?php expoHidden($csrf,'expo_review');?><input type="hidden" name="target" value="<?=(int)$r['user_id']?>"><input type="hidden" name="version" value="<?=(int)$r['version']?>"><select name="stage"><option value="approved">Одобрить для подготовки</option><option value="changes">Вернуть на доработку</option></select><button>Сохранить решение</button></form><?php endif;?></details>
<details><summary>Передать входящий запрос вручную</summary><form method="post"><?php expoHidden($csrf,'expo_inquiry');?><input type="hidden" name="target" value="<?=(int)$r['user_id']?>"><label>Тема<input name="subject" required maxlength="120"></label><label>Деловое описание<textarea name="body" required maxlength="1200"></textarea></label><button>Добавить запрос в кабинет</button></form></details></article><?php endforeach;?>
<?php if(!$expos):?><p>Экспоненты ещё не подключены.</p><?php endif;?><p><?php if($xp>1):?><a href="?expo_page=<?=$xp-1?>#expo">← Назад</a> · <?php endif;?>Страница <?=$xp?><?php if($xm):?> · <a href="?expo_page=<?=$xp+1?>#expo">Далее →</a><?php endif;?></p></section>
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
<section id="businessEnquiries"><h2>BERGER / BUSINESS ENQUIRIES</h2><p>Закрытый реестр серверных обращений. Публичный приём включается отдельно после проверки оператора, политики, HTTPS и защиты данных.</p>
<?php if(is_file(__DIR__.'/enquiry_lib.php')&&is_file($dir.'/enquiries.sqlite')):require_once __DIR__.'/enquiry_lib.php';try{$edb=enquiryOpen($dir);enquiryPurge($edb,time());$ep=filter_var($_GET['enquiry_page']??1,FILTER_VALIDATE_INT,['options'=>['min_range'=>1,'max_range'=>10000]])?:1;$erows=enquiryRun($edb,'SELECT id,email,company,topic,message,policy,state,version,created FROM enquiries ORDER BY created DESC,id LIMIT 21 OFFSET '.(($ep-1)*20))->fetchAll();}catch(Throwable $ex){$erows=[];$ep=1;echo '<p>Реестр временно недоступен.</p>';}?>
<?php foreach(array_slice($erows,0,20) as $er):?><article><h3><?=e($er['company']?:$er['email'])?></h3><p><?=e($er['email'])?> · <?=e($er['topic'])?> · <?=e(ENQUIRY_STATES[$er['state']])?> · <?=e(gmdate('Y-m-d H:i',(int)$er['created']))?> UTC</p><p class="small">ID: <?=e($er['id'])?> · Версия согласия: <?=e($er['policy'])?></p><details><summary>Текст обращения</summary><p style="white-space:pre-wrap;overflow-wrap:anywhere"><?=e($er['message'])?></p></details>
<?php if($er['state']!=='closed'):?><form method="post"><?php expoHidden($csrf,'enquiry_state');?><input type="hidden" name="id" value="<?=e($er['id'])?>"><input type="hidden" name="version" value="<?=(int)$er['version']?>"><input type="hidden" name="state" value="<?=$er['state']==='new'?'review':'closed'?>"><button><?=$er['state']==='new'?'Взять в работу':'Завершить'?></button></form><?php endif;?>
<form method="post"><?php expoHidden($csrf,'enquiry_remove');?><input type="hidden" name="id" value="<?=e($er['id'])?>"><input type="hidden" name="version" value="<?=(int)$er['version']?>"><label><input type="checkbox" name="confirm" value="1" required> Подтвердить удаление обращения</label><button>Удалить</button></form></article><?php endforeach;?>
<?php if(!$erows):?><p>Обращений нет.</p><?php endif;?><p><?php if($ep>1):?><a href="?enquiry_page=<?=$ep-1?>#businessEnquiries">Назад</a> · <?php endif;?>Страница <?=$ep?><?php if(count($erows)>20):?> · <a href="?enquiry_page=<?=$ep+1?>#businessEnquiries">Далее</a><?php endif;?></p>
<?php else:?><p>Серверный приём пока не подключён.</p><?php endif;?></section>
<section id="mediaEditorial"><h2>BERGER MEDIA EDITORIAL CONTROL</h2><p>Закрытая редакция. В этом кабинете готовятся оригинальные статьи, интервью и партнёрские материалы. Публичный канал требует отдельного подключения; статус «Разрешено к публикации» сам по себе не подтверждает доступность на сайте.</p>
<?php foreach(MEDIA_STATES as $key=>$label):?><p><?=e($label)?>: <?=(int)query('SELECT COUNT(*) FROM media_editorial WHERE state=?',[$key])->fetchColumn()?></p><?php endforeach;?>
<details><summary>Создать материал</summary><form method="post"><?php expoHidden($csrf,'media_save');mediaEditorialFields([]);?><button>Сохранить черновик</button></form></details>
<form method="get"><label>Статус<select name="media_filter"><option value="">Все</option><?php foreach(MEDIA_STATES as $key=>$label):?><option value="<?=e($key)?>" <?=($_GET['media_filter']??'')===$key?'selected':''?>><?=e($label)?></option><?php endforeach;?></select></label><button>Показать</button></form>
<?php $mf=$_GET['media_filter']??'';if(!is_string($mf)||($mf!==''&&!isset(MEDIA_STATES[$mf])))fail(400,'Invalid media filter');
$mp=filter_var($_GET['media_page']??1,FILTER_VALIDATE_INT,['options'=>['min_range'=>1,'max_range'=>10000]])?:1;
$mrows=query('SELECT a.*,EXISTS(SELECT 1 FROM media_editorial_photo p WHERE p.article_id=a.id) AS photo FROM media_editorial a '.($mf===''?'':'WHERE state=? ').'ORDER BY updated DESC,id LIMIT 21 OFFSET '.(($mp-1)*20),$mf===''?[]:[$mf])->fetchAll();$mmore=count($mrows)>20;
foreach(array_slice($mrows,0,20) as $r):?><article><h3><?=e($r['title'])?></h3><p><?=e(MEDIA_CATEGORIES[$r['category']].' · '.MEDIA_KINDS[$r['kind']].' · '.$r['language'].' · '.MEDIA_STATES[$r['state']])?></p><p>Обновлено: <?=e(gmdate('Y-m-d H:i',(int)$r['updated']))?> UTC · Фото: <?=(int)$r['photo']===1?'добавлено':'нет'?></p>
<details><summary>Предпросмотр текста</summary><?php if(in_array($r['kind'],['advert','partner'],true)):?><p><strong><?=e(MEDIA_KINDS[$r['kind']])?>: <?=e($r['ad_label'])?></strong></p><?php endif;?><p style="white-space:pre-wrap;overflow-wrap:anywhere"><?=e($r['body'])?></p><p><?=e($r['credit'])?></p><?php if($r['link']!==''):?><a href="<?=e($r['link'])?>" target="_blank" rel="noopener noreferrer">Оригинальный источник / видео</a><?php endif;?></details>
<?php if($r['state']==='draft'):?><details><summary>Редактировать</summary><form method="post"><?php expoHidden($csrf,'media_save');?><input type="hidden" name="id" value="<?=e($r['id'])?>"><input type="hidden" name="version" value="<?=(int)$r['version']?>"><?php mediaEditorialFields($r);?><button>Сохранить</button></form></details>
<?php if(extension_loaded('gd')):?><details><summary>Добавить или заменить фото</summary><form method="post" enctype="multipart/form-data"><?php expoHidden($csrf,'media_photo');?><input type="hidden" name="id" value="<?=e($r['id'])?>"><input type="hidden" name="version" value="<?=(int)$r['version']?>"><label>JPEG или PNG, до 4 МБ<input type="file" name="photo" accept="image/jpeg,image/png" required></label><button>Сохранить фото</button></form></details><?php else:?><p>Загрузка фото недоступна: требуется PHP GD.</p><?php endif;?>
<?php if((int)$r['photo']===1):?><form method="post"><?php expoHidden($csrf,'media_remove_photo');?><input type="hidden" name="id" value="<?=e($r['id'])?>"><input type="hidden" name="version" value="<?=(int)$r['version']?>"><button>Удалить фото из черновика</button></form><?php endif;?>
<?php endif;?>
<?php $actions=['draft'=>['review','archived'],'review'=>['draft','published','archived'],'published'=>['archived'],'archived'=>['draft']];foreach($actions[$r['state']] as $st):?><form method="post"><?php expoHidden($csrf,'media_state');?><input type="hidden" name="id" value="<?=e($r['id'])?>"><input type="hidden" name="version" value="<?=(int)$r['version']?>"><input type="hidden" name="state" value="<?=e($st)?>">
<?php if($st==='published'):?><p>Публикуется только материал, права на который подтверждены. Проверьте факты, рекламную маркировку, согласия и отсутствие персональных/закрытых данных.</p><label><input type="checkbox" name="rights" value="1" required> Права и согласия подтверждены</label><label><input type="checkbox" name="checked" value="1" required> Текст, источник, реклама и данные проверены</label><?php endif;?><button><?=e(MEDIA_STATES[$st])?></button></form><?php endforeach;?></article><?php endforeach;?>
<p><?php if($mp>1):?><a href="?media_filter=<?=e($mf)?>&amp;media_page=<?=$mp-1?>#mediaEditorial">Назад</a> · <?php endif;?>Страница <?=$mp?><?php if($mmore):?> · <a href="?media_filter=<?=e($mf)?>&amp;media_page=<?=$mp+1?>#mediaEditorial">Далее</a><?php endif;?></p></section>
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
<?php else:?><?php $ex=query('SELECT * FROM expo_profiles WHERE user_id=?',[$user['id']])->fetch();if($ex):?>
<section id="expo"><h2>BERGER EXPO — кабинет экспонента</h2><p>Статус: <?=e(EXPO_STAGES[$ex['stage']])?>. Черновики и материалы закрыты; автоматической публикации нет. Не загружайте персональные или конфиденциальные данные.</p>
<form method="post"><?php expoHidden($csrf,'expo_edit');?><input type="hidden" name="version" value="<?=(int)$ex['version']?>"><label>Название компании<input name="company" required maxlength="120" value="<?=e($ex['company'])?>"></label><label>Павильон<select name="hall"><?php foreach(EXPO_HALLS as $i=>$h):?><option value="<?=$i?>" <?=(int)$ex['hall']===$i?'selected':''?>><?=e($h)?></option><?php endforeach;?></select></label><label>Стиль стенда<select name="theme"><?php foreach(EXPO_THEMES as $k=>$label):?><option value="<?=e($k)?>" <?=$ex['theme']===$k?'selected':''?>><?=e($label)?></option><?php endforeach;?></select></label><label>Описание компании<textarea name="description" required maxlength="1500"><?=e($ex['description'])?></textarea></label><button>Сохранить стенд</button></form>
<?php $bg=['navy'=>'#102a43','white'=>'#e7edf3','gold'=>'#d5bb94'][$ex['theme']]??'#102a43';$fg=$ex['theme']==='navy'?'#fff':'#102a43';?>
<div style="margin-top:20px;padding:24px;background:<?=$bg?>;color:<?=$fg?>;border:1px solid #aab9c8"><small style="color:inherit">BERGER EXPO / PRIVATE PREVIEW</small><h2><?=e($ex['company']?:'Ваш стенд')?></h2><p><?=e($ex['description'])?></p></div>
<h3>Карточки продукции</h3><form method="post"><?php expoHidden($csrf,'expo_product');?><label>Название<input name="title" required maxlength="120"></label><label>Описание<textarea name="description" required maxlength="1200"></textarea></label><button>Добавить товар</button></form>
<?php foreach(query('SELECT id,title,description FROM expo_products WHERE user_id=? ORDER BY created DESC',[$user['id']])->fetchAll() as $r):?><article><strong><?=e($r['title'])?></strong><p><?=e($r['description'])?></p><form method="post"><?php expoHidden($csrf,'expo_remove');?><input type="hidden" name="type" value="product"><input type="hidden" name="id" value="<?=e($r['id'])?>"><button>Удалить карточку</button></form></article><?php endforeach;?>
<h3>Фотографии и каталоги</h3><p>PDF, JPEG, PNG. Имена файлов латиницей, до 4 МБ каждый; максимум 8 файлов и 12 МБ суммарно. Файлы доступны только для скачивания владельцу и администратору. Проверка формата не заменяет антивирус.</p>
<form method="post" enctype="multipart/form-data"><?php expoHidden($csrf,'expo_upload');?><label>Материал<input type="file" name="material" accept=".pdf,.jpg,.jpeg,.png" required></label><button>Загрузить в закрытое хранилище</button></form>
<?php foreach(query('SELECT id,name,bytes FROM expo_materials WHERE user_id=? ORDER BY created DESC',[$user['id']])->fetchAll() as $m):?><article><?=e($m['name'])?> · <?=(int)ceil($m['bytes']/1024)?> КБ<form method="post"><?php expoHidden($csrf,'expo_download');?><input type="hidden" name="id" value="<?=e($m['id'])?>"><button>Скачать</button></form><form method="post"><?php expoHidden($csrf,'expo_remove');?><input type="hidden" name="type" value="material"><input type="hidden" name="id" value="<?=e($m['id'])?>"><button>Удалить</button></form></article><?php endforeach;?>
<?php if(in_array($ex['stage'],['draft','changes'],true)&&$ex['company']!==''&&$ex['description']!==''):?><form method="post"><?php expoHidden($csrf,'expo_submit');?><input type="hidden" name="version" value="<?=(int)$ex['version']?>"><button>Передать на проверку</button></form><?php endif;?>
<h3>Входящие запросы</h3><p>Запросы вручную передаются администратором. Автоматического приёма сообщений и ответов нет.</p><?php foreach(query('SELECT id,subject,body,stage FROM expo_inquiries WHERE user_id=? ORDER BY created DESC LIMIT 100',[$user['id']])->fetchAll() as $r):?><article><strong><?=e($r['subject'])?></strong><p><?=e($r['body'])?></p><?php if($r['stage']==='new'):?><form method="post"><?php expoHidden($csrf,'expo_inquiry_done');?><input type="hidden" name="id" value="<?=e($r['id'])?>"><button>Отметить просмотренным</button></form><?php else:?><small>Просмотрен</small><?php endif;?></article><?php endforeach;?></section><?php endif;?>
<section><h2>Новая заявка</h2><p>Цены предварительные. Заявка не является оплатой или подтверждённым договором.</p><form method="post"><input type="hidden" name="csrf" value="<?=$csrf?>"><input type="hidden" name="action" value="order"><input type="hidden" name="request_id" value="<?=bin2hex(random_bytes(16))?>"><?php foreach(PRODUCTS as $id=>$price):?><label><input type="checkbox" name="products[]" value="<?=e($id)?>"> BERGER <?=e(str_replace('_',' ',$id))?> — <?=number_format($price,0,',',' ')?> ₽</label><?php endforeach;?><p>Все 10 программ — 49 990 ₽.</p><button>Создать заявку</button></form></section><section><h2>Мои заявки</h2><?php $orders=query('SELECT id,products,total,status,created FROM orders WHERE user_id=? ORDER BY created DESC LIMIT 100',[$user['id']])->fetchAll();$names=['new'=>'Новая','review'=>'На рассмотрении','accepted'=>'Согласована','closed'=>'Закрыта','cancelled'=>'Отменена'];if(!$orders):?><p>Заявок пока нет.</p><?php endif;foreach($orders as $o):?><article><strong><?=e($o['id'])?></strong><p><?=e(gmdate('Y-m-d H:i',$o['created']))?> UTC · <?=e($names[$o['status']]??'Неизвестно')?></p><p><?=e(implode(', ',json_decode($o['products'],true,512,JSON_THROW_ON_ERROR)))?></p><p><?=number_format($o['total'],0,',',' ')?> ₽</p><p><?=e(paymentLabel($o['id']))?></p><details><summary>Сведения для запроса счёта</summary><p>Номер заявки: <?=e($o['id'])?></p><p>Продавец: уточняется оператором BERGER. Сумма предварительная до согласования договора. Это не счёт, не чек и не платёжная инструкция.</p><p>Для получения счёта обратитесь через контакты на главной странице.</p></details></article><?php endforeach;?></section><section><h2>Мои лицензии</h2><p>Загрузка появляется только для действующей лицензии после подтверждения оплаты и регистрации коммерческой версии оператором.</p><?php $licenses=query('SELECT licenses.*,orders.status FROM licenses JOIN orders ON orders.id=licenses.order_id WHERE orders.user_id=? ORDER BY issued DESC LIMIT 100',[$user['id']])->fetchAll();if(!$licenses):?><p>Лицензий пока нет.</p><?php endif;foreach($licenses as $l):?><article><strong>BERGER <?=e(str_replace('_',' ',$l['product']))?></strong><p>Номер записи: <?=e($l['id'])?></p><p><?=e(gmdate('Y-m-d',$l['issued']))?> · <?=($l['revoked']!==null||$l['status']==='cancelled'?'Отозвана':'Активная запись')?></p><?php $release=entitledRelease((int)$user['id'],$l['product']);if($l['revoked']===null&&$l['status']!=='cancelled'&&$release):?><form method="post"><input type="hidden" name="csrf" value="<?=$csrf?>"><input type="hidden" name="action" value="download"><input type="hidden" name="product" value="<?=e($l['product'])?>"><button>Скачать версию <?=e($release['version'])?> (ZIP)</button></form><?php else:?><small>Загрузка для этой записи недоступна.</small><?php endif;?></article><?php endforeach;?></section><?php endif;?><?php endif;?><small>Не вводите медицинские и иные конфиденциальные данные.</small></main></body></html>