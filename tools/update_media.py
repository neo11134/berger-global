#!/usr/bin/env python3
"""Public RSS link index, no full articles, no third-party pictures, no credentials."""
import datetime as dt
import email.utils
import html
import json
import pathlib
import re
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parents[1]
START = "// BEGIN BERGER MEDIA GENERATED\n"
END = "\n// END BERGER MEDIA GENERATED"
LIMIT = 2_000_000

def safe_url(url, hosts):
    try:
        p = urllib.parse.urlsplit(url)
        return p.scheme == "https" and p.hostname in hosts and not p.username and not p.password and p.port in (None, 443) and len(url) <= 1500
    except ValueError:
        return False

class SafeRedirect(urllib.request.HTTPRedirectHandler):
    def __init__(self, hosts):
        self.hosts = hosts
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not safe_url(newurl, self.hosts):
            raise ValueError("unapproved redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)

def date(value):
    try:
        d = email.utils.parsedate_to_datetime(value)
    except (ValueError, TypeError, OverflowError):
        try:
            d = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
        except (ValueError, AttributeError):
            return None
    if not d or d.tzinfo is None:
        return None
    return d.astimezone(dt.timezone.utc)

def parse(raw, source, now):
    if len(raw) > LIMIT or re.search(br"<!\s*(DOCTYPE|ENTITY)", raw, re.I):
        raise ValueError("unsafe or excessive XML")
    root = ET.fromstring(raw)
    nodes = root.findall("./channel/item") if root.tag == "rss" else root.findall("{http://www.w3.org/2005/Atom}entry")
    if not nodes:
        raise ValueError("empty or unsupported feed")
    records = []
    for node in nodes[:100]:
        def text(name):
            elem = node.find(name)
            if elem is None:
                elem = node.find("{http://www.w3.org/2005/Atom}"+name)
            return "".join(elem.itertext()).strip() if elem is not None else ""
        title = " ".join(re.sub(r"<[^>]*>", "", html.unescape(text("title"))).split())
        link = text("link")
        if not link:
            el = node.find("{http://www.w3.org/2005/Atom}link[@rel='alternate']")
            if el is None:
                el = node.find("{http://www.w3.org/2005/Atom}link")
            link = el.get("href", "") if el is not None else ""
        link = urllib.parse.urljoin(source["home"], link)
        # Some official RSS feeds use plain HTTP canonical URLs. Upgrade on known hosts only.
        if link.startswith("http://"):
            link = "https://" + link[7:]
        if not safe_url(link, source["hosts"]) or not title or len(title)>220:
            continue
        d = date(text("pubDate") or text("published") or text("updated"))
        if not d or d > now + dt.timedelta(hours=6) or d < now - dt.timedelta(days=90):
            continue
        records.append(dict(source=source["id"],category=source["category"],title=title,url=link,date=d.isoformat()))
    return records[:20]

def fetch(source, now):
    if not safe_url(source["url"], source["hosts"]):
        raise ValueError("source URL")
    request = urllib.request.Request(source["url"],headers={"User-Agent":"BERGER MEDIA RSS link index/1.0", "Accept":"application/rss+xml, application/atom+xml, application/xml, text/xml"})
    with urllib.request.build_opener(SafeRedirect(source["hosts"])).open(request,timeout=18) as res:
        if not safe_url(res.geturl(),source["hosts"]):
            raise ValueError("unapproved response URL")
        raw = res.read(LIMIT+1)
    return parse(raw,source,now)

def run():
    sources=json.loads((ROOT/"tools/media_sources.json").read_text())
    path=ROOT/"assets/data.js"
    original=path.read_text()
    before,tail=original.split(START)
    block,after=tail.split(END)
    previous=json.loads(block.removeprefix("const MEDIA_FEED=").removesuffix(";"))
    now=dt.datetime.now(dt.timezone.utc)
    def one(s):
        try:
            return s["id"],fetch(s,now),True
        except Exception as e:
            print(s["id"],"FAILED",type(e).__name__)
            return s["id"],[],False
    with ThreadPoolExecutor(max_workers=4) as pool:
        results=list(pool.map(one,sources))
    status={sid:("ok" if ok else "failed") for sid,_,ok in results}
    successful={sid for sid,_,ok in results if ok}
    old=[x for x in previous.get("items",[]) if x.get("source") not in successful and date(x.get("date","")) and date(x["date"])>=now-dt.timedelta(days=90)]
    merged=old+[x for _,items,_ in results for x in items]
    dedup={}
    for x in sorted(merged,key=lambda x:x["date"],reverse=True):
        dedup.setdefault(x["url"],x)
    data={"last_success":now.isoformat() if successful else previous.get("last_success"),"status":status,"items":list(dedup.values())[:120]}
    # JSON in a standalone JavaScript file. UI uses textContent, never remote HTML.
    new=before+START+"const MEDIA_FEED="+json.dumps(data,ensure_ascii=True,separators=(",",":"))+";"+END+after
    path.write_text(new)
    print("Successful feeds:",len(successful),"of",len(sources),"items:",len(data["items"]))

def test():
    now=dt.datetime(2026,12,15,tzinfo=dt.timezone.utc)
    source={"id":"test","category":"ai","home":"https://example.invalid/","hosts":["example.invalid"]}
    rss=b'<rss version="2.0"><channel><item><title>Test &amp; research</title><link>https://example.invalid/news</link><pubDate>Mon, 14 Dec 2026 10:00:00 GMT</pubDate></item><item><title>Bad</title><link>https://other.invalid/a</link><pubDate>Mon, 14 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>'
    result=parse(rss,source,now)
    assert len(result)==1 and result[0]["title"]=="Test & research"
    assert not safe_url("https://example.invalid@other.invalid/",source["hosts"])
    try: parse(b'<!DOCTYPE x><rss/>',source,now)
    except ValueError: pass
    else: raise AssertionError("DTD accepted")
    print("Media RSS parser checks passed")

if __name__=="__main__":
    test() if "--test" in sys.argv else run()
