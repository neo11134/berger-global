<?php
declare(strict_types=1);
require __DIR__.'/expo_stats.php';
$db=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
$db->exec('CREATE TABLE counts(day TEXT NOT NULL,event TEXT NOT NULL,hall INTEGER NOT NULL,booth INTEGER NOT NULL,n INTEGER NOT NULL,PRIMARY KEY(day,event,hall,booth))');
expoStatsEvent($db,['event'=>'booth','hall'=>2,'booth'=>1]);expoStatsEvent($db,['event'=>'booth','hall'=>2,'booth'=>1]);
if((int)$db->query('SELECT n FROM counts')->fetchColumn()!==2)exit(1);
foreach([['event'=>'booth','hall'=>-1,'booth'=>1],['event'=>'view','hall'=>0,'booth'=>0],['event'=>'draft','hall'=>0,'booth'=>-1,'email'=>'synthetic@example.invalid'],['event'=>'hall','hall'=>'0','booth'=>-1]] as $v){try{expoStatsEvent($db,$v);exit(1);}catch(InvalidArgumentException $x){}}
expoStatsEvent($db,['event'=>'draft','hall'=>0,'booth'=>-1]);
if((int)$db->query('SELECT COUNT(*) FROM counts')->fetchColumn()!==2)exit(1);
echo "EXPO aggregate validation and counters passed\n";
