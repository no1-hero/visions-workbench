const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const origin=new URL(process.env.WORKSHOP_ORIGIN||'http://127.0.0.1:4200').origin;
assert.equal(new URL(origin).hostname,'127.0.0.1','Run only against the local review');
const unit='UN_LW_P_IBRA', routes=['/party-formation','/wbel/formation'];
const fixture='?unit=UN_LW_P_MONT&p2-unit=UN_FF10_P_YUNA&p3-unit=UN_LW_P_BELS&mode=4';
const version=async()=> (await fetch(origin)).headers.get('x-workshop-local-revision');
(async()=>{
const before=await version();
assert.ok(before,'Local build revision required');
const browser=await chromium.launch({headless:true,...(process.env.WORKSHOP_CHROMIUM?{executablePath:process.env.WORKSHOP_CHROMIUM}:{})});
try {
 const ids=async(route,q)=>{
 const r=await fetch(origin+route+'?'+new URLSearchParams(q));
 assert.equal(r.status,200,route);assert.equal(r.headers.get('x-workshop-local-revision'),before);
 const data=await r.json();
 return data.items?data.items.map(x=>x.id):[...new Set([...data.html.matchAll(/href="\/pages\/(un-[a-z0-9-]+)[?"#]/g)].map(m=>m[1].replace(/-/g,'_').toUpperCase()))];
 };
 for(const [element,expected] of [['Lightning',[unit]],['Dark',[]]]) {
 const query={q:'Ibara',element};
 assert.deepEqual(await ids('/units',{...query,view:'results'}),expected);
 for(const route of routes)assert.deepEqual(await ids(route,{...query,slot:'unit',view:'party-picks'}),expected);
 }
 for(const width of [320,390,1920]) for(const route of routes){
 const context=await browser.newContext({viewport:{width,height:900},isMobile:width<600,hasTouch:width<600});
 try {
 const page=await context.newPage();page.setDefaultTimeout(15000);
 const response=await page.goto(origin+route+fixture,{waitUntil:'load'});
 const tag=route+' '+width+'px';
 assert.equal(response.status(),200,tag);assert.equal(response.headers()['x-workshop-local-revision'],before,tag);
 const opener=page.locator('[data-party-formation-field="unit"]:visible').first();
 await opener.press('Enter');
 const dialog=page.locator('dialog[open]').first();await dialog.waitFor({state:'visible'});
 assert.ok(await dialog.evaluate(e=>e.contains(document.activeElement)),tag+' focus enters picker');
 const search=dialog.locator('[data-party-pick-query]');
 const grid=dialog.locator('[data-party-pick-grid]');
 const reset=dialog.locator('[data-party-pick-reset]');
 await search.fill('Ibara');await grid.getByText('Ibara',{exact:true}).first().waitFor();
 await search.fill('zz-no-archived-unit-zz');await dialog.getByText(/No matching units/).waitFor();
 assert.equal(await grid.locator('[data-party-pick-result]').count(),0);
 assert.equal(await reset.isEnabled(),true);await reset.click();
 assert.equal(await search.inputValue(),'');await grid.locator('[data-party-pick-result]').first().waitFor();
 const fit=await dialog.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=-1&&r.right<=document.documentElement.clientWidth+1;});
 assert.ok(fit,tag+' picker fits viewport');
 await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
 assert.ok(await opener.evaluate(e=>document.activeElement===e),tag+' focus restores');
 assert.equal(new URL(page.url()).searchParams.get('unit'),'UN_LW_P_MONT',tag+' no selection applied');
 console.log('PASS',before,tag);
 }finally{await context.close();}
 }
 assert.equal(await version(),before,'Build changed mid-test; rerun.');
 console.log('PASS exact matched ID and near miss across catalog and both Formation routes.');
}finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
