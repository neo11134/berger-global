"""Download licensed Poly Haven assets via the official file manifest.
Only known CC0 asset IDs and HTTPS Poly Haven downloads are accepted.
No production deployment and no credentials required.
"""
import json, hashlib, pathlib, urllib.request, urllib.parse, concurrent.futures
ROOT=pathlib.Path('expo-asset-build')
SRC=ROOT/'source'
MODELS={'plant':'potted_plant_02','chair':'modern_arm_chair_01','table':'modern_coffee_table_01'}
MATERIALS={'marble':'white_marble','leather':'leather_white'}
LIMIT=35*1024*1024
def get(url,limit=LIMIT):
    p=urllib.parse.urlparse(url)
    if p.scheme!='https' or p.hostname not in ('api.polyhaven.com','dl.polyhaven.org'): raise ValueError('Unapproved source '+url)
    with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'BERGER-EXPO-AssetBuilder/1.0'}),timeout=45) as r:
        if urllib.parse.urlparse(r.geturl()).hostname not in ('api.polyhaven.com','dl.polyhaven.org'): raise ValueError('Unapproved redirect')
        b=r.read(limit+1)
    if not b or len(b)>limit: raise ValueError('Invalid asset size')
    return b
def records(o):
    if isinstance(o,dict):
        if isinstance(o.get('url'),str): yield o
        for v in o.values(): yield from records(v)
    elif isinstance(o,list):
        for v in o: yield from records(v)
def manifest(a): return json.loads(get('https://api.polyhaven.com/files/'+a,4*1024*1024))
def save(rec,p):
    b=get(rec['url'])
    if rec.get('md5') and hashlib.md5(b).hexdigest()!=rec['md5']: raise ValueError('Checksum mismatch '+str(p))
    p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(b)
    return b
def model(item):
    key,asset=item;doc=manifest(asset);recs=list(records(doc))
    def filename(r):return urllib.parse.urlparse(r['url']).path.rsplit('/',1)[-1]
    matches=[r for r in recs if filename(r)==asset+'_1k.gltf']
    if not matches: raise ValueError('Missing 1k glTF '+asset)
    path=SRC/key/(asset+'.gltf'); gltf=json.loads(save(matches[0],path))
    deps=[x['uri'] for x in gltf.get('buffers',[])+gltf.get('images',[]) if x.get('uri') and not x['uri'].startswith('data:')]
    for uri in set(deps):
        parsed=urllib.parse.urlparse(uri)
        if parsed.scheme or parsed.netloc or '..' in pathlib.PurePosixPath(uri).parts or uri.startswith('/'): raise ValueError('Unsafe dependency')
        name=pathlib.PurePosixPath(uri).name
        candidates=[r for r in recs if filename(r)==name]
        if not candidates: raise ValueError('Missing dependency '+name)
        save(candidates[0],path.parent/uri)
    return {'type':'model','id':asset,'path':str(path),'dependencies':len(set(deps))}
def material(item):
    key,asset=item;recs=list(records(manifest(asset))); result={}
    for channel in ['diff','nor_gl','rough']:
        name=asset+'_'+channel+'_1k.jpg'
        candidates=[r for r in recs if urllib.parse.urlparse(r['url']).path.endswith('/'+name)]
        if not candidates: raise ValueError('Missing '+name)
        p=SRC/key/(channel+'.jpg');b=save(candidates[0],p)
        if not b.startswith(b'\xff\xd8'):raise ValueError('Not a JPEG')
        result[channel]=str(p)
    return {'type':'material','id':asset,'maps':result}
def main():
    ROOT.mkdir(exist_ok=True)
    jobs=[(model,x) for x in MODELS.items()]+[(material,x) for x in MATERIALS.items()]
    report=[]
    def run(j):
        try:return {'status':'downloaded',**j[0](j[1])}
        except Exception as e:return {'status':'failed','id':j[1][1],'error':str(e)}
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool: report=list(pool.map(run,jobs))
    (ROOT/'source-report.json').write_text(json.dumps(report,indent=2))
    print(json.dumps(report,indent=2))
    if any(x['status']=='failed' for x in report):raise SystemExit('Asset acquisition incomplete; do not deploy')
if __name__=='__main__':main()
