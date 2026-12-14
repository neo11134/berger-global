#!/usr/bin/env python3
"""Readiness probe for BERGER account staging. Does not publish any files."""
import argparse
import json
import os
import pathlib
import shutil
import subprocess
import tempfile

PROBE = r'''$out=["php"=>PHP_VERSION,"version_ok"=>PHP_VERSION_ID>=80100,
"pdo_sqlite"=>extension_loaded("pdo_sqlite"),"sessions"=>extension_loaded("session"),"sqlite_write"=>false];
try {
  if($out["pdo_sqlite"]){
    $db=new PDO("sqlite:".$argv[1]."/probe.sqlite",null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
    $db->exec("CREATE TABLE probe(id INTEGER PRIMARY KEY, value TEXT)");
    $db->beginTransaction(); $db->exec("INSERT INTO probe(value) VALUES ('synthetic')");
    $db->commit();
    $out["sqlite_write"]=$db->query("SELECT value FROM probe")->fetchColumn()==="synthetic";
  }
} catch(Throwable $e) {}
echo json_encode($out);'''

def check(root, state, binary=None):
    if not root.is_dir() or not state.is_dir():
        raise ValueError("Site or private directory not found")
    if state == root or root in state.parents:
        raise ValueError("Probe state must be outside web root")
    if state.stat().st_mode & 0o077:
        raise ValueError("Private directory must have permissions 0700")
    paths = [binary] if binary else [shutil.which("php")] + [
        "/opt/php/%s/bin/php" % v for v in ("8.5","8.4","8.3","8.2","8.1")]
    results = []
    with tempfile.TemporaryDirectory(prefix="host-probe-", dir=state) as tmp:
        for path in dict.fromkeys(p for p in paths if p):
            if not os.path.isfile(path) or not os.access(path, os.X_OK):
                continue
            try:
                completed = subprocess.run([path,"-r",PROBE,tmp], text=True,
                    stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=15, check=True)
                entry = json.loads(completed.stdout)
                entry["binary"] = path
                entry["cli_ready"] = all(entry.get(k) is True for k in
                    ("version_ok","pdo_sqlite","sessions","sqlite_write"))
            except (OSError,ValueError,subprocess.SubprocessError):
                entry = {"binary":path,"cli_ready":False,"error":"Probe failed"}
            results.append(entry)
    return {"site_directory_ok":True,"private_directory_ok":True,
            "free_disk_mb":shutil.disk_usage(state).free//(1024*1024),
            "php_cli":results,"any_cli_ready":any(r["cli_ready"] for r in results),
            "web_php_verified":False,"https_sessions_verified":False,
            "production_ready":False,
            "note":"CLI check only. No account data, PHP endpoints, or production configuration created."}

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--root",type=pathlib.Path,required=True)
    p.add_argument("--state",type=pathlib.Path,required=True)
    p.add_argument("--php")
    a=p.parse_args()
    try:
        result=check(a.root.resolve(),a.state.resolve(),a.php)
        print(json.dumps(result,ensure_ascii=False,indent=2))
    except (ValueError,OSError) as exc:
        print(json.dumps({"production_ready":False,"error":str(exc)}))
        return 2
    return 0 if result["any_cli_ready"] else 1

if __name__=="__main__":
    raise SystemExit(main())
