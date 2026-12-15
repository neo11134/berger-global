const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1');const p=u.pathname==='/'?'index.html':u.pathname.slice(1);if(!/^(index\.html|assets\/(?:style\.css|site\.js|data\.js|logo\.svg|favicon\.svg|earth\.webp|founder\.webp|sector-\d+\.webp))$/.test(p)){res.writeHead(404).end();return;}fs.readFile(p,(err,data)=>{if(err){res.writeHead(404).end();return;}res.setHeader('Content-Type',p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':p.endsWith('.svg')?'image/svg+xml':'image/webp');res.end(data);});});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/index.html';const browser=await chromium.launch();
try{for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
const page=await browser.newPage({viewport}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(url);
assert.equal(await page.locator('#businessEntry article').count(),4);assert.equal(await page.locator('#sectors article').count(),10);
const links=await page.locator('#sectors article .actions a').evaluateAll(a=>a.map(x=>x.href));assert.equal(new Set(links).size,10);
fs.mkdirSync('site-preview',{recursive:true});await page.screenshot({path:'site-preview/home-'+viewport.width+'.png'});
for(const link of links){await page.goto(link);assert.equal(await page.locator('#directionPage').isVisible(),true);assert.equal(await page.locator('#sectors').isVisible(),false);assert.match(await page.locator('#directionPage h1').textContent(),/^BERGER /);assert.equal(await page.locator('#directionForm').count(),1);}
await page.goto(links[2]);await page.locator('#lang').selectOption('1');assert.match(await page.locator('#directionPage').textContent(),/Discuss your project/);
await page.locator('#directionBrief').fill('Synthetic project brief');await page.locator('#directionForm button').click();assert.equal(await page.locator('#enquiryPanel').isVisible(),true);assert.match(await page.locator('#enquiryText').inputValue(),/Synthetic project brief/);await page.locator('#enquiryClose').click();
await page.locator('#lang').selectOption('2');assert.match(await page.locator('#directionPage').textContent(),/洽谈项目/);
await page.screenshot({path:'site-preview/direction-'+viewport.width+'.png'});
assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),'horizontal overflow');
assert.deepEqual(errors,[]);await page.close();
}}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);process.exit(1);});
