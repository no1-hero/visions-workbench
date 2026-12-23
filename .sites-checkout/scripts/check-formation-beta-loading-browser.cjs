
'use strict';
const {chromium}=require('playwright'),a=require('node:assert/strict');
// Run against the existing local preview with Playwright on NODE_PATH.
const root='http://127.0.0.1:4200', q='?unit=UN_LW_P_STRN_02&p2-unit=UN_FF5_P_LENA&mode=4&card1=VC_LW_CBVPARTY1&esper=UN_FF01_S_WRMC';
(async()=>{const b=await chromium.launch({executablePath:process.env.WORKSHOP_CHROMIUM});try{
const p=await b.newPage({viewport:{width:1920,height:925}});
const c=p.locator('#beta-choices'), portrait=n=>p.locator('[data-beta-portrait="'+n+'"]');
let release;const hold=new Promise(r=>release=r);
await p.route('**/beta.js',async r=>{await hold;await r.continue()});
await p.goto(root+'/formation-beta'+q,{waitUntil:'commit'});
await p.getByRole('status').filter({hasText:'Loading Formation Beta'}).waitFor();
for (const selector of ['.formation-page-header','.formation-page-tools','.formation-grid'])a.equal(await p.locator(selector).isVisible(),false,selector);
release();await c.waitFor();await p.unroute('**/beta.js');
a.equal(await p.locator('.beta-boot-status').count(),0);
const blocked=await b.newPage();await blocked.route('**/beta.js',r=>r.abort());await blocked.goto(root+'/formation-beta'+q);
a.match(await blocked.locator('.beta-boot-status').innerText(),/could not load/i);a.equal(await blocked.locator('.formation-grid').isVisible(),false);await blocked.close();
console.log('Startup: delayed JS, normal reveal, and failed JS use correct visual states.');

let unblock,entered;const initial=new Promise(r=>entered=r), lag=new Promise(r=>unblock=r);
await p.route('**/dossier.json?*',async route=>{if(route.request().url().includes('un-lw-p-strn-02')){entered(true);await lag;}await route.continue();});
await p.locator('[data-beta-tab=abilities]').click();const slow=await Promise.race([initial,new Promise(r=>setTimeout(()=>r(false),2500))]);a.equal(slow,true,'Failed to intercept exact Sterne dossier');
await portrait(2).click();await c.locator('.beta-native-dossier').waitFor();a.match(await c.locator('.beta-ability-options').innerText(),/Draconic Bond/);unblock();
await p.waitForTimeout(800);a.doesNotMatch(await c.locator('.beta-ability-options').innerText(),/Arc of Alacrity/);a.match(await c.locator('.beta-ability-options').innerText(),/Draconic Bond/);await p.unroute('**/dossier.json?*');
console.log('Delayed Unit 1 dossier cannot replace Unit 2.');

await portrait(1).click();
await p.locator('[data-beta-tab=equipment]').click();await c.locator('.beta-equipment-list button').first().waitFor();
let ungear, sawGear;const gearLag=new Promise(r=>ungear=r), gearStarted=new Promise(r=>sawGear=r);
await p.route('**/equipment.json?*',async route=>{const x=new URL(route.request().url());if(x.searchParams.get('wearer')==='UN_FF5_P_LENA'&&!x.searchParams.has('facets')){sawGear();await gearLag;}try{await route.continue();}catch{}});
await portrait(2).click();await gearStarted;a.equal(await c.locator('.beta-equipment-list button').count(),0);a.match(await c.locator('.beta-wear-context').innerText(),/Lenna/);
await portrait(1).click();await c.locator('.beta-equipment-list button').first().waitFor();ungear();await p.waitForTimeout(700);a.match(await c.locator('.beta-wear-context').innerText(),/Sterne/);await p.unroute('**/equipment.json?*');
console.log('Delayed equipment switch clears old selectable results and discards late response.');

await p.locator('[data-beta-tab=vision]').click();
let local=await p.evaluate(async()=>{
 const times=[];const pos=n=>document.querySelector('[data-beta-portrait="'+n+'"]');
 for(let i=0;i<20;i++){
   const n=i%2?1:2,begin=performance.now();pos(n).click();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   if(document.querySelector('.beta-frame').dataset.betaActiveSlot!==String(n)||document.querySelector('.beta-choice-context').textContent.indexOf('Slot '+n)!==0)throw Error('Stale selected slot');
   times.push(performance.now()-begin);
 }
 times.sort((a,b)=>a-b);return {p95:Math.round(times[18]),max:Math.round(times[19]),samples:times.length};
});a.ok(local.p95<400,JSON.stringify(local));console.log('Local warm selection click through two rendered frames:',local);

const before=p.locator('.beta-party-heading').first();await p.locator('[data-beta-tab=party]').click();a.match(await before.innerText(),/2\/3/);
await portrait(3).click();const picker=p.locator('.party-pick-dialog[open]');await picker.waitFor();
a.match(await picker.locator('h2').innerText(),/Choose Unit for Unit 3/);
await p.keyboard.press('Escape');await picker.waitFor({state:'hidden'});a.match(await before.innerText(),/2\/3/);
await p.locator('[data-beta-tab=vision]').click();await portrait(1).click();await c.locator('.beta-vision-choice').first().waitFor();if(process.env.BETA_UX_SHOT)await p.screenshot({path:process.env.BETA_UX_SHOT,fullPage:false});
console.log('Empty-slot picker opens on Unit 3 and cancel preserves the two-unit party.'); 
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
