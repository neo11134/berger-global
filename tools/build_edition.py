from pathlib import Path
import base64,re,json
E=Path('edition')
def uri(f):
 p=E/f
 if p.suffix not in ('.woff','.webp','.svg'):return f
 m={'.woff':'font/woff','.webp':'image/webp','.svg':'image/svg+xml'}[p.suffix]
 return 'data:'+m+';base64,'+base64.b64encode(p.read_bytes()).decode()
def css(file):
 s=(E/file).read_text().replace('@import url(fonts.css);',(E/'fonts.css').read_text())
 return re.sub(r'url\(([^)]+)\)',lambda m:'url('+uri(m[1].replace('../assets/','assets/'))+')' if '../assets/' not in m[1] else 'url(assets/earth.webp)',s)
business=Path('business.html').read_text().replace('<link rel="stylesheet" href="edition/portal.css">','<style>'+css('portal.css')+'</style>')
code=(E/'app.js').read_text().replace("$('#cover').style.backgroundImage='url(edition/'+img+'.webp)'","$('#cover').style.backgroundImage='var(--'+img+')'").replace('business.html','index.html').replace("+'index.html'", "+'index.html'").replace('index.html\'+(link','index.html\'+(link')
style=css('style.css')
for n in ('port','fork','clean'):
 u=uri(n+'.webp');style=style.replace('url('+u+')','var(--'+n+')');style+='html{--'+n+':url('+u+')}'
for name,file in [('index','home'),('expo','expo')]:
 s=(E/(file+'.src')).read_text().replace('edition/seal.svg',uri('seal.svg')).replace('<link rel="stylesheet" href="edition/style.css">','<style>'+style+'</style>').replace('business.html','index.html')
 start=s.index('<script>');end=s.index('</script>',start)+9
 route=s[start:end].split('function route')[0].replace('<script>','')
 s=s[:start]+s[end:]
 s=s.replace('<script src="edition/app.js"></script>','')
 desk=business[business.index('<body>')+6:business.index('</body>')]
 intro=business[business.index('<head>')+6:business.index('</head>')]+business[business.index('</head>')+7:business.index('<body>')]
 args=route+"""
 const isDesk=()=>/[?&](media|direction|portal|lang)=/.test(location.search)||routes.includes(location.hash.slice(1));
 """
 if name=='expo':
  out=s.replace('</body>','<script>'+code+'</script></body>')
 else:
  out=s.replace('<style>'+style+'</style>','').replace('<body>','<body><script>'+args+"""if(isDesk()){document.head.innerHTML="""+json.dumps(intro,ensure_ascii=False).replace('</','<\\/')+""";document.write("""+json.dumps(desk,ensure_ascii=False).replace('</','<\\/')+""")}else{document.write("""+json.dumps('<style>'+style+'</style>'+s.split('<body>',1)[1].split('</body>')[0],ensure_ascii=False).replace('</','<\\/')+""");window.addEventListener('hashchange',()=>{if(isDesk())location.reload()});}</script>""").split('\n<header>')[0]+'<script>if(!isDesk()){'+code+'\n}</script></body></html>'
 Path(name+'.html').write_text(out)
