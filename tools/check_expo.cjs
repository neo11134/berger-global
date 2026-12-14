const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{const browser=await chromium.launch({headless:true});
try{for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
const page=await browser.newPage({viewport});const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('file://'+path.resolve('expo.html'));
await page.locator('#tourHall').selectOption('3');
assert.match(await page.locator('#tourHallTitle').textContent(),/04/);
assert.equal(await page.locator('#tourBooths button').count(),4);
await page.locator('[data-tour-move=forward]').click();
assert.ok(await page.evaluate(()=>tour.z>1.6));
await page.locator('#tourBooths button').nth(2).click();
assert.equal(await page.locator('#tourDetail').isVisible(),true);
assert.equal(await page.evaluate(()=>tour.booth),2);
await page.locator('[data-lang=en]').click();
assert.equal(await page.locator('#tourProduct').textContent(),'Materials');
await page.locator('#tourAsk').click();
assert.equal(await page.locator('#role').inputValue(),'1');
assert.equal(await page.locator('#sector').inputValue(),'3');
assert.match(await page.locator('[name=message]').inputValue(),/Materials/);
await page.locator('[data-hall="1"]').click();
await page.locator('#hallTour').click();
assert.equal(await page.locator('#tourHall').inputValue(),'1');
await page.waitForTimeout(300);
assert.ok(await page.evaluate(()=>{const c=document.querySelector('#tourCanvas');return c.width>300&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4!==3&&v>0);}));
assert.deepEqual(errors,[]);
await page.close();}
console.log('EXPO 3D desktop/mobile interaction checks passed');}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1);});
