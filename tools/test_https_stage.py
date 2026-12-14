#!/usr/bin/env python3
"""One-shot guarded HTTPS staging smoke test; synthetic accounts only."""
import argparse
import hashlib
import http.cookiejar
import os
import pathlib
import re
import secrets
import sqlite3
import sys
import traceback
import urllib.error
import urllib.parse
import urllib.request

HOST = "https://berger-global.com"
SOURCE_BLOB = "80f42ab36235667a82e422d1169b6c04cdab5900"

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def require(condition, label):
    if not condition:
        raise RuntimeError(label)
    print(label + ": OK", flush=True)

def main(root, state):
    if state == root or root in state.parents or state.stat().st_mode & 0o077:
        raise RuntimeError("Private state validation")
    source = (state / "account.php").read_bytes()
    blob = hashlib.sha1(b"blob " + str(len(source)).encode() + b"\x00" + source).hexdigest()
    require(blob == SOURCE_BLOB, "Pinned backend")
    with sqlite3.connect(str(state / "accounts.sqlite")) as db:
        users = db.execute("SELECT email,enabled,EXISTS(SELECT 1 FROM admins WHERE user_id=users.id) FROM users ORDER BY email").fetchall()
    require(users == [("admin@example.invalid",1,1),("client@example.invalid",1,0)], "Synthetic accounts only")
    tag = secrets.token_hex(12)
    route = "/berger-stage-" + tag + ".php"
    url = HOST + route
    token = secrets.token_hex(32)
    token_hash = hashlib.sha256(token.encode()).hexdigest()
    private = state / ("http-test-" + tag + ".php")
    public = root / route[1:]
    body = source.decode("utf-8").replace("/account.php", route).replace("BERGER_ACCOUNT'", "BERGER_STAGE_" + tag + "'")
    wrapper = """<?php
ini_set('display_errors','0');
header('Cache-Control: no-store');
if(time()-filemtime(__FILE__)>300 || !hash_equals('%s',hash('sha256',$_SERVER['HTTP_X_BERGER_STAGE']??''))){http_response_code(404);exit;}
if(!putenv('BERGER_ACCOUNT_STATE=%s')){http_response_code(503);exit;}
require '%s';
""" % (token_hash, str(state), str(private))
    if not all(re.fullmatch(r"/[A-Za-z0-9_./-]+", str(p)) for p in (state, private)):
        raise RuntimeError("Unsupported staging path")
    made_private = made_public = False
    def browser():
        return urllib.request.build_opener(NoRedirect(),urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def request(opener, data=None, expected=200, gate=True):
        headers = {"X-Berger-Stage":token} if gate else {}
        req = urllib.request.Request(url, data=urllib.parse.urlencode(data,doseq=True).encode() if data is not None else None, headers=headers)
        try:
            response=opener.open(req,timeout=15)
        except urllib.error.HTTPError as ex:
            response=ex
        with response:
            status=response.code
            if status!=expected:
                raise RuntimeError("HTTP status %s; expected %s" % (status,expected))
            if status==303:
                if urllib.parse.urljoin(url,response.headers.get("Location",""))!=url:
                    raise RuntimeError("Unexpected redirect")
                return request(opener)
            return response.read(1000000).decode("utf-8",errors="replace")
    def field(page,name):
        m=re.search(r'name="'+re.escape(name)+r'" value="([a-f0-9]+)"',page)
        if not m: raise RuntimeError("Form field missing: "+name)
        return m.group(1)
    def login(role,email):
        b=browser()
        page=request(b)
        require("Вход по приглашению" in page,"Login form "+role)
        password=(state/(role+".pass")).read_text().strip()
        page=request(b,{"csrf":field(page,"csrf"),"action":"login","email":email,"password":password},303)
        return b,page
    try:
        with private.open("x",encoding="utf-8") as f:
            made_private=True
            f.write(body)
        private.chmod(0o600)
        with public.open("x",encoding="utf-8") as f:
            made_public=True
            f.write(wrapper)
        public.chmod(0o644)
        request(browser(),expected=404,gate=False)
        require(True,"Public access denied")
        client,page=login("invite","client@example.invalid")
        require("Мои заявки" in page and "Панель администратора" not in page,"Customer role")
        csrf=field(page,"csrf")
        request(client,{"action":"order","csrf":"bad"},403)
        require(True,"CSRF protection")
        rid=field(page,"request_id")
        post={"csrf":csrf,"action":"order","request_id":rid,"products[]":["OFFICE"]}
        page=request(client,post,303)
        request(client,post,303)
        with sqlite3.connect(str(state/"accounts.sqlite")) as db:
            rows=db.execute("SELECT id,total,status FROM orders WHERE request_id=?",(rid,)).fetchall()
        require(len(rows)==1 and rows[0][1:]==(3990,"new"),"Order price and duplicate prevention")
        oid=rows[0][0]
        request(client,{"csrf":field(page,"csrf"),"action":"admin_status","order_id":oid,"state":"review"},400)
        require(True,"Customer cannot administer orders")
        request(client,{"csrf":field(page,"csrf"),"action":"download","product":"OFFICE"},404)
        require(True,"Unlicensed download denied")
        admin,ap=login("invite-admin","admin@example.invalid")
        require("Панель администратора" in ap and oid in ap,"Administrator order visibility")
        ap=request(admin,{"csrf":field(ap,"csrf"),"action":"admin_status","order_id":oid,"state":"review"},303)
        require("На рассмотрении" in ap,"Administrator status update")
        ap=request(admin,{"csrf":field(ap,"csrf"),"action":"admin_status","order_id":oid,"state":"cancelled"},303)
        with sqlite3.connect(str(state/"accounts.sqlite")) as db:
            require(db.execute("SELECT status FROM orders WHERE id=?",(oid,)).fetchone()==("cancelled",),"Synthetic order closed by cancellation")
        page=request(client)
        page=request(client,{"csrf":field(page,"csrf"),"action":"logout"},303)
        require("Вход по приглашению" in page,"Customer logout")
        ap=request(admin)
        ap=request(admin,{"csrf":field(ap,"csrf"),"action":"logout"},303)
        require("Вход по приглашению" in ap,"Administrator logout")
    finally:
        if made_public and public.exists(): public.unlink()
        if made_private and private.exists(): private.unlink()
        print("Temporary HTTPS endpoint removed",flush=True)
    print("HTTPS STAGING: OK",flush=True)

if __name__=="__main__":
    os.umask(0o077)
    parser=argparse.ArgumentParser()
    parser.add_argument("--root",type=pathlib.Path,required=True)
    parser.add_argument("--state",type=pathlib.Path,required=True)
    args=parser.parse_args()
    try:
        main(args.root.resolve(),args.state.resolve())
    except Exception as exc:
        # Never print request headers, passwords or response bodies.
        print("HTTPS STAGING: FAIL ("+type(exc).__name__+")",file=sys.stderr)
        if isinstance(exc,RuntimeError): print(str(exc),file=sys.stderr)
        for frame in traceback.extract_tb(exc.__traceback__):
            print("Failure location: "+pathlib.Path(frame.filename).name+":"+str(frame.lineno),file=sys.stderr)
        sys.exit(1)
