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


VIDEO_CHANNELS = [{"id":"mit-video","channel":"UCFe-pfe0a9bDvWy74Jd7vFg"},{"id":"boston-video","channel":"UC7vVhkEfw4nOGp8TyDk7RcQ"},{"id":"porsche-video","channel":"UC_BaxRhNREI_V0DVXjXDALA"},{"id":"nist-video","channel":"UCelItQpbih_hBrNSA5cRZyw"}]
YT = "{http://www.youtube.com/xml/schemas/2015}"
ATOM = "{http://www.w3.org/2005/Atom}"

def parse_video(raw, channel, now):
    if len(raw) > LIMIT or re.search(br"<!\s*(DOCTYPE|ENTITY)", raw, re.I):
        raise ValueError("unsafe video XML")
    root = ET.fromstring(raw)
    if root.tag != ATOM+"feed":
        raise ValueError("not Atom")
    found = []
    for entry in root.findall(ATOM+"entry")[:30]:
        vid = entry.findtext(YT+"videoId","")
        cid = entry.findtext(YT+"channelId","")
        title = " ".join(entry.findtext(ATOM+"title","").split())
        published = date(entry.findtext(ATOM+"published",""))
        if cid != channel["channel"] or not re.fullmatch(r"[A-Za-z0-9_-]{11}",vid):
            continue
        if not title or len(title)>220 or not published or published > now+dt.timedelta(hours=6) or published < now-dt.timedelta(days=90):
            continue
        found.append(dict(id=vid,source=channel["id"],title=title,date=published.isoformat()))
    return found[:12]

def fetch_video(channel, now):
    url = "https://www.youtube.com/feeds/videos.xml?channel_id="+channel["channel"]
    req = urllib.request.Request(url,headers={"User-Agent":"BERGER MEDIA video link index/1.0","Accept":"application/atom+xml, application/xml"})
    with urllib.request.build_opener(SafeRedirect(["www.youtube.com","youtube.com"])).open(req,timeout=18) as res:
        if not safe_url(res.geturl(),["www.youtube.com","youtube.com"]):
            raise ValueError("video response host")
        return parse_video(res.read(LIMIT+1),channel,now)

def refresh_videos(previous, now):
    previous=previous or {}
    def one(channel):
        try:
            return channel["id"],fetch_video(channel,now),True
        except Exception as e:
            print(channel["id"],"FAILED",type(e).__name__)
            return channel["id"],[],False
    with ThreadPoolExecutor(max_workers=4) as pool:
        results=list(pool.map(one,VIDEO_CHANNELS))
    successful={sid for sid,_,ok in results if ok}
    old=[x for x in previous.get("items",[]) if x.get("source") not in successful and date(x.get("date","")) and date(x["date"])>=now-dt.timedelta(days=90)]
    merged=old+[x for _,items,_ in results for x in items]
    dedup={}
    for x in sorted(merged,key=lambda x:x["date"],reverse=True):
        dedup.setdefault(x["id"],x)
    print("Successful video feeds:",len(successful),"of",len(VIDEO_CHANNELS),"videos:",len(dedup))
    return {"last_success":now.isoformat() if successful else previous.get("last_success"),"status":{sid:("ok" if ok else "failed") for sid,_,ok in results},"items":list(dedup.values())[:48]}

FX_CODES={"USD","EUR","CNY","AED","GBP","TRY","INR","KZT"}

def parse_fx(raw, now):
    from decimal import Decimal
    if len(raw)>LIMIT or re.search(br"<!\s*(DOCTYPE|ENTITY)",raw,re.I):
        raise ValueError("unsafe currency XML")
    root=ET.fromstring(raw)
    if root.tag!="ValCurs":
        raise ValueError("unexpected currency feed")
    effective=dt.datetime.strptime(root.attrib["Date"],"%d.%m.%Y").date()
    if effective>now.date()+dt.timedelta(days=2) or effective<now.date()-dt.timedelta(days=15):
        raise ValueError("unexpected effective date")
    rates={}
    for node in root.findall("Valute"):
        code=node.findtext("CharCode","")
        if code not in FX_CODES:
            continue
        nominal=Decimal(node.findtext("Nominal","0").replace(",","."))
        value=Decimal(node.findtext("Value","0").replace(",","."))
        if not nominal.is_finite() or not value.is_finite() or nominal<=0 or value<=0:
            raise ValueError("invalid nominal or rate")
        unit=value/nominal
        if not unit.is_finite() or unit>=1000000:
            raise ValueError("invalid unit rate")
        rates[code]=format(unit.quantize(Decimal("0.00000001")),"f")
    if set(rates)!=FX_CODES:
        raise ValueError("incomplete currency feed")
    return {"effective":effective.isoformat(),"fetched_at":now.isoformat(),"status":"ok","rates":rates}

def refresh_fx(previous,now):
    try:
        hosts=["www.cbr.ru","cbr.ru"]
        request=urllib.request.Request("https://www.cbr.ru/scripts/XML_daily.asp",headers={"User-Agent":"BERGER MEDIA reference rates/1.0","Accept":"application/xml,text/xml"})
        with urllib.request.build_opener(SafeRedirect(hosts)).open(request,timeout=18) as res:
            if not safe_url(res.geturl(),hosts):
                raise ValueError("unexpected currency host")
            data=parse_fx(res.read(LIMIT+1),now)
        print("Official FX rates:",len(data["rates"]),"effective",data["effective"])
        return data
    except Exception as e:
        print("FX fetch FAILED",type(e).__name__)
        return dict(previous or {},status="failed")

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
    data={"last_success":now.isoformat() if successful else previous.get("last_success"),"status":status,"items":list(dedup.values())[:240]}
    data["video"]=refresh_videos(previous.get("video"),now)
    data["fx"]=refresh_fx(previous.get("fx"),now)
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
    channel=VIDEO_CHANNELS[0]
    atom=('<feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015"><entry><yt:videoId>abcdefghijk</yt:videoId><yt:channelId>'+channel["channel"]+'</yt:channelId><title>Example video</title><published>2026-12-14T12:00:00Z</published></entry><entry><yt:videoId>bad</yt:videoId><yt:channelId>wrong</yt:channelId><title>Invalid</title><published>2026-12-14T12:00:00Z</published></entry></feed>').encode()
    records=parse_video(atom,channel,now)
    assert len(records)==1 and records[0]["id"]=="abcdefghijk"
    fx=('<ValCurs Date="15.12.2026">'+''.join('<Valute><CharCode>'+c+'</CharCode><Nominal>10</Nominal><Value>123,45</Value></Valute>' for c in sorted(FX_CODES))+'</ValCurs>').encode()
    parsed=parse_fx(fx,now)
    assert parsed["rates"]["CNY"]=="12.34500000" and parsed["effective"]=="2026-12-15"
    try: parse_fx(b'<ValCurs Date="15.12.2026"/>',now)
    except ValueError: pass
    else: raise AssertionError("incomplete currency feed accepted")
    print("Media RSS, video and FX parser checks passed")

if __name__=="__main__":
    test() if "--test" in sys.argv else run()
