<?php
declare(strict_types=1);
require __DIR__.'/enquiry_lib.php';
$db=enquiryOpen(getenv('BERGER_ACCOUNT_STATE')?:'');
$now=time();$ip=str_repeat('a',64);
$raw=['email'=>'demo@example.invalid','company'=>'Synthetic','topic'=>'trade','message'=>'Example enquiry','policy'=>'test-1','consent'=>true,'request_key'=>str_repeat('b',32),'website'=>''];
$id=enquirySubmit($db,$raw,'test-1',$ip,$now);
if(enquirySubmit($db,$raw,'test-1',$ip,$now)!==$id)exit(1);
try{enquirySubmit($db,array_replace($raw,['message'=>'changed']),'test-1',$ip,$now);exit(1);}catch(InvalidArgumentException $e){}
try{enquirySubmit($db,array_replace($raw,['consent'=>false]),'test-1',$ip,$now);exit(1);}catch(InvalidArgumentException $e){}
for($i=0;$i<4;$i++)enquirySubmit($db,array_replace($raw,['request_key'=>bin2hex(random_bytes(16))]),'test-1',$ip,$now);
try{enquirySubmit($db,array_replace($raw,['request_key'=>bin2hex(random_bytes(16))]),'test-1',$ip,$now);exit(1);}catch(OverflowException $e){}
try{enquiryAdminChange($db,['id'=>$id,'version'=>'1','state'=>'closed']);exit(1);}catch(InvalidArgumentException $e){}
enquiryAdminChange($db,['id'=>$id,'version'=>'1','state'=>'review']);
enquiryAdminChange($db,['id'=>$id,'version'=>'2','state'=>'closed']);
try{enquiryAdminChange($db,['id'=>$id,'version'=>'3'],true);exit(1);}catch(InvalidArgumentException $e){}
enquiryAdminChange($db,['id'=>$id,'version'=>'3','confirm'=>'1'],true);
if((int)$db->query('SELECT COUNT(*) FROM enquiries')->fetchColumn()!==4)exit(1);
enquiryPurge($db,$now+91*86400);if((int)$db->query('SELECT COUNT(*) FROM enquiries')->fetchColumn()!==0)exit(1);
echo "Enquiry consent, duplicate protection, rate limit, lifecycle and retention checks passed\n";
