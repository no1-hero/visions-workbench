import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const src=await readFile('dist/server/index.js','utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const DB={prepare(){return{bind(){return this},async first(){return null},async all(){return {results:[]}}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const owner='owner@example.test',env={DB,WORKSHOP_OWNER_EMAIL:owner};
const req=(path,email)=>worker.fetch(new Request('https://workshop.test'+path,{headers:email?{'oai-authenticated-user-email':email}:{}}),env);
const keys=['/wbel','/wbel/units','/wbel/draft','/wbel/formation','/wbel/organizer'];
for(const path of keys){
 const r=await req(path,owner);assert.equal(r.status,200,path);
 assert.match(r.headers.get('cache-control'),/private, no-store/);
 const nav=(await r.text()).match(/<nav class="wbel-links workshop-subnav" aria-label="WBEL tools">([\s\S]*?)<\/nav>/)?.[1];
 assert.ok(nav,path);
 assert.equal([...nav.matchAll(/aria-current="page"/g)].length,1);
 assert.ok(nav.includes('href="'+path+'" aria-current="page"'));
 for(const route of keys)assert.ok(nav.includes('href="'+route+'"'),route);
}
for(const who of [null,'reader@example.test']){
 assert.equal((await req('/wbel',who)).status,404);
 assert.doesNotMatch(await (await req('/',who)).text(),/href="\/wbel/);
}
const org=await (await req('/wbel/organizer?unit=UN_LW_P_HYOO',owner)).text();
assert.match(org,/wbel-evidence-table" role="region" aria-labelledby="wbel-pen-caption" tabindex="0"/);
assert.match(org,/<caption id="wbel-pen-caption">Penetration by stat/);
const draftSource=await (await req('/wbel-draft-ui.v2.js',owner)).text();
assert.match(draftSource,/hasLocalDraftChanges=\(\)=>state\.picks\.length>0[\s\S]*Object\.values\(names\)\.some\(Boolean\)/);
assert.equal([...draftSource.matchAll(/if\(hasLocalDraftChanges\(\)&&!window\.confirm/g)].length,2);
assert.match(draftSource,/previous\.isConnected[\s\S]*preventScroll/);
if(process.argv.includes('--structure-only')){
 console.log('All five owner routes, public privacy, labeled evidence scroller, and browser guards verified at source.');
 process.exit(0);
}
const require=createRequire(import.meta.url), {chromium}=require('playwright');
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const errs=[];page.on('pageerror',e=>errs.push(e.message));
 await page.route('https://workshop.test/**', async route=>{
  const u=new URL(route.request().url()), res=await req(u.pathname+u.search,owner);
  const headers=Object.fromEntries(res.headers.entries());delete headers['content-encoding'];delete headers['content-length'];
  await route.fulfill({status:res.status,headers,body:Buffer.from(await res.arrayBuffer())});
 });
 await page.goto('https://workshop.test/wbel/draft');
 const openPicker=page.locator('[data-draft-open-picker]');
 await openPicker.press('Enter');
 await page.locator('[data-draft-pool] [data-wbel-pick-choice]').first().waitFor();
 assert.ok(await page.locator('[data-wbel-picker-query]').evaluate(e=>e===document.activeElement),'Keyboard opens at search');
 const seq=await page.locator('.wbel-draft-board>section').evaluateAll(rs=>rs.map(r=>r.getBoundingClientRect().top));
 assert.equal(seq.length,2);assert.ok(seq[0]<seq[1],'Mobile visual order agrees with DOM order');
 const queue=page.locator('[data-draft-focus^="queue:"]:enabled').first();
 await queue.press('Enter');
 assert.ok(await page.evaluate(()=>document.activeElement.dataset.draftFocus?.startsWith('queue:')),'Queue restores useful focus');
 await page.locator('[data-wbel-picker-query]').fill('nonempty keyboard test');
 await page.locator('[data-wbel-picker-query]').press('Escape');
 assert.ok(await openPicker.evaluate(e=>e===document.activeElement),'Escape restores opener focus even after typing');
 const remove=page.locator('[data-draft-queue] button').first();
 assert.match(await remove.getAttribute('aria-label'),/^Remove .+ from the queue$/);
 await remove.press('Enter');
 assert.ok(await page.locator('[data-draft-seat]').evaluate(e=>e===document.activeElement),'Removing the last queue row focuses the seat selector');
 const name=page.locator('[data-draft-seat-name]');await name.fill('Foxes');await name.press('Tab');
 let confirmations=0;page.on('dialog',async d=>{confirmations++;await d.dismiss();});
 await page.getByText('Set the draft order or load a saved board').click();
 await page.getByRole('button',{name:'Start new board'}).click();
 assert.equal(confirmations,1,'Named draft with zero picks requires confirmation');
 assert.equal(await name.inputValue(),'Foxes');
 await page.locator('[data-draft-load]').setInputFiles({name:'draft.json',mimeType:'application/json',
   buffer:Buffer.from(JSON.stringify({state:{version:1,size:8,order:'snake',picks:[]},names:{1:'Replacement'},queues:{}}))});
 await page.waitForFunction(()=>document.querySelector('[data-draft-load]').value==='');
 assert.equal(confirmations,2,'A zero-pick named board also requires confirmation before Import');
 assert.equal(await name.inputValue(),'Foxes');
 const navWidth=await page.locator('nav[aria-label="WBEL tools"]').evaluate(nav=>[nav.scrollWidth,nav.clientWidth]);
 assert.ok(navWidth[0]<=navWidth[1]+1,'Private nav wraps at mobile width');

 await openPicker.press('Enter');
 await page.locator('[data-wbel-picker-query]').fill('');
 const pool=page.locator('[data-draft-focus^="pick:"]:enabled').first();
 await pool.press('Enter');
 assert.ok(await openPicker.evaluate(e=>e===document.activeElement),'Picking closes the selector and restores opener focus');
 assert.match(await page.locator('[data-draft-status]').innerText(),/Picked/);
 await page.setViewportSize({width:1200,height:900});
 const wide=await page.locator('.wbel-draft-board>section').evaluateAll(rs=>rs.map(r=>r.getBoundingClientRect().left));
 assert.ok(wide[0]<wide[1],'Desktop draft remains two columns');
 assert.deepEqual(errs,[]);
}finally{await browser.close();}
console.log('WBEL owner navigation and privacy; mobile/desktop layout; named-draft protection and keyboard focus verified.');
