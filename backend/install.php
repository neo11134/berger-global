<?php
if(PHP_SAPI!=='cli')exit;
if(PHP_VERSION_ID<80200||!extension_loaded('pdo_sqlite'))exit("Need PHP 8.2+ and PDO SQLite\n");
$root=realpath($argv[1]??'');
if(!$root||!is_file("$root/index.html")||!is_file("$root/expo.html"))exit("Provide site root\n");
$dir=dirname($root,2).'/.berger-portal';
umask(0077);
if(!is_dir($dir))mkdir($dir,0700,true);
if(!is_file("$dir/config.php")){
 $pass=bin2hex(random_bytes(16));
 $config=['origin'=>'https://berger-global.com','operator'=>'','policy'=>'','adminHash'=>password_hash($pass,PASSWORD_DEFAULT),'salt'=>bin2hex(random_bytes(32)),'payments'=>false,'test'=>true,'shop'=>'','secret'=>''];
 file_put_contents("$dir/config.php","<?php return ".var_export($config,true).";\n",LOCK_EX);
 echo "admin • ".$pass."\n";
}
$file=$root.'/berger-api.php';
if(file_exists($file)&&!copy($file,$dir.'/previous-'.date('YmdHis').'.php'))exit("Backup failed\n");
if(!copy(__DIR__.'/berger-api.php',$file.'.new.php')||!rename($file.'.new.php',$file))exit("Copy failed\n");
echo "API installed. Config: $dir/config.php\n";
