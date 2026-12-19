const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
if(fs.readFileSync('expo.html','utf8').includes('expo-immersive.js'))require('./legacy_atrium.cjs');
else (async()=>{
 const b=await chromium.launch();
 try{
 fs.mkdirSync('expo-preview',{recursive:true});
 for(const width of [390,1280]){
 const page=await b.newPage({viewport:{width,height:844}}), errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(require('node:url').pathToFileURL(path.resolve('expo.html')).href);
 assert.ok(await page.locator('#expo').isVisible());
 assert.equal(await page.locator('#catalog .card').count(),4);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
 await page.screenshot({path:'expo-preview/catalog-'+width+'.png'});
 await page.locator('#tabs button').nth(1).click();assert.equal(await page.locator('#catalog .card').count(),1);
 await page.locator('#catalog .card').click();await page.locator('.modes button').nth(2).click();assert.match(await page.locator('#caption').textContent(),/ярус/);await page.locator('.close').click();
 await page.locator('.offers button').nth(1).click();await page.selectOption('#period','3');await page.check('#translation');await page.click('#order');
 assert.match((await page.locator('textarea').inputValue()).replace(/\s/g,''),/17700/);await page.locator('.close').click();
 await page.locator('#partners button').first().click();assert.ok(await page.locator('#maker').isVisible());
 assert.deepEqual(errors,[]);await page.close();
 }
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
