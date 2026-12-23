
'use strict';
const {chromium}=require('playwright'),a=require('node:assert/strict');
// Run against the existing local preview with Playwright on NODE_PATH.
const base='http://127.0.0.1:4200';
const params='?unit=UN_LW_P_STRN_02&p2-unit=UN_FF5_P_LENA&mode=4&card1=VC_LW_CBVPARTY1&esper=UN_FF01_S_WRMC&p2-esper=UN_FF01_S_WRMC&gear3=AF_ARM_LW_STRN_01_1&p2-gear3=AF_CLT_FF7_AERT_1';
const url=base+'/formation-beta'+params;
(async()=>{const b=await chromium.launch({executablePath:process.env.WORKSHOP_CHROMIUM});try{
const results=await Promise.allSettled([1920,390,320].map(async width=>{
const p=await b.newPage({viewport:{width,height:925},hasTouch:width<500});p.setDefaultTimeout(13000);
const errors=[];p.on('pageerror',e=>errors.push(e.message));
const c=p.locator('#beta-choices'), left=p.locator('.beta-workbench[data-beta-view=formation]'), portrait=n=>left.locator('[data-beta-portrait="'+n+'"]'), tab=n=>p.locator('[data-beta-tab="'+n+'"]');
const picked=async n=>a.equal(await portrait(n).getAttribute('aria-pressed'),'true');
const clickSlot=async n=>{await portrait(n).click();await picked(n)};
const close=async loc=>{await p.keyboard.press('Escape');await loc.waitFor({state:'hidden'});};
const noOverflow=async()=>a.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
const opened=p.locator('dialog[open]'), stats=p.locator('.party-stats-dialog[open]');
const clickTab=async name=>{await tab(name).click();await c.waitFor();};
const openCard=async n=>{const btn=c.getByRole('button',{name:/^(Choose|Change) Main Vision Card$/});await btn.click();
await opened.waitFor();a.match(await opened.locator('h2').innerText(),new RegExp('Choose Main Vision Card for Unit '+n+'$'));await close(opened);};
const openNativeEdit=async (label,title)=>{await c.getByRole('button',{name:label,exact:true}).click();await opened.waitFor();
a.match(await opened.locator('h2').innerText(),title);await close(opened);};
try{
await p.goto(url);await left.locator('.beta-view-more').waitFor();
const cost=await left.locator('.beta-cost-chip').evaluateAll(xs=>xs.map(x=>{let r=x.getBoundingClientRect(),p=x.parentElement.getBoundingClientRect();return [x.dataset.costKind,Number(x.lastChild.textContent.replace(/,/g,'')),r.top,r.left,r.right,p.left+p.right]}));
const d=Object.fromEntries(cost.map(x=>x.slice(0,2)));a.equal(d.total,d.units+d.cards);a.equal(d.totalWithEspers,d.total+d.espers);a.equal(d.cards,70);
for(const y of new Set(cost.map(x=>x[2]))){const row=cost.filter(x=>x[2]===y);a.ok(Math.abs(row[0][3]+row.at(-1)[4]-row[0][5])<2,JSON.stringify(row));}
if(width===1920)a.equal(new Set(cost.map(x=>x[2])).size,1);
for(const label of ['Move selected unit','Remove selected unit and loadout']){
 const r=await c.getByRole('button',{name:label,exact:true}).boundingBox();a.ok(r.width>=43.9&&r.height>=43.9,JSON.stringify(r));}
if(width<500)a.ok(await left.locator('.beta-ability-link').evaluateAll(es=>es.every(x=>x.offsetWidth>=44&&x.offsetHeight>=44)));
await left.getByRole('button',{name:'View More: Advanced Statistics'}).focus();
await p.keyboard.press('Enter');await stats.waitFor();await close(stats);await p.waitForFunction(()=>document.activeElement.matches('.beta-view-more'));
await clickSlot(2);await left.getByRole('button',{name:'View More: Advanced Statistics'}).click();await stats.waitFor();await stats.locator('[data-party-report-slot="2"]').waitFor();await close(stats);
await clickTab('vision');await openCard(2);
a.doesNotMatch(await c.locator('.beta-vision-choices').innerText(),/Fleeting Blossom Banquet|Sterne/);
await clickSlot(1);a.match(await c.locator('[data-beta-card-field=card1]').innerText(),/Fleeting Blossom Banquet/);await c.locator('[data-beta-card-field=card1]').getByText('Party ability & recipients',{exact:true}).waitFor();await openCard(1);await noOverflow();
await c.getByRole('button',{name:'Choose Sub Vision Card',exact:true}).click();await opened.waitFor();a.match(await opened.locator('h2').innerText(),/Choose Sub Vision Card for Unit 1/);await close(opened);
const position=await c.locator('.beta-vision-choice').evaluateAll(xs=>xs.map(e=>{const r=e.getBoundingClientRect();return [r.x,r.y]}));a.equal(position[0][1]===position[1][1],width===1920);
await clickTab('abilities');await c.locator('.beta-native-dossier').waitFor();a.match(await c.locator('.beta-ability-options').innerText(),/Arc of Alacrity/);
await clickSlot(2);await c.locator('.beta-native-dossier').waitFor();a.match(await c.locator('.beta-ability-options').innerText(),/Draconic Bond/);a.doesNotMatch(await c.locator('.beta-ability-options').innerText(),/Arc of Alacrity/);
await clickTab('passives');await c.locator('.beta-native-dossier').waitFor();a.match(await c.locator('.beta-choice-context').innerText(),/Lenna/);
const support=c.locator('.beta-focused-native button').filter({hasText:'Support 1'}).first();await support.click();await opened.waitFor();a.match(await opened.locator('h2').innerText(),/Choose Support 1/);await close(opened);
await clickSlot(1);await c.locator('.beta-native-dossier').waitFor();await c.locator('.beta-focused-native button').filter({hasText:'Support 1'}).first().click();await opened.waitFor();a.match(await opened.locator('h2').innerText(),/Choose Support 1/);await close(opened);
await clickTab('equipment');await c.locator('.beta-wear-context').waitFor();a.match(await c.locator('.beta-wear-context').innerText(),/Sterne/);
const req=p.waitForRequest(r=>r.url().includes('equipment.json')&&r.url().includes('wearer=UN_FF5_P_LENA')&&!r.url().includes('facets'));
await clickSlot(2);a.match(await c.locator('.beta-wear-context').innerText(),/Lenna/);await req;
await c.locator('.beta-tmr-only').click();await p.waitForFunction(()=>document.querySelector('.beta-tmr-only').getAttribute('aria-pressed')==='true');
const other=p.waitForRequest(r=>r.url().includes('equipment.json')&&r.url().includes('wearer=UN_LW_P_STRN_02')&&r.url().includes('gear-slot=gear3'));
await clickSlot(1);a.match(await c.locator('.beta-wear-context').innerText(),/Sterne/);await other;await noOverflow();
await clickTab('esper');await opened.waitFor();a.match(await opened.locator('h2').innerText(),/Unit 1 · (?:Esper|Death Machine) Board/);await close(opened);
await clickSlot(2);await openNativeEdit('Open Esper Board',/Unit 2 · (?:Esper|Death Machine) Board/);
await clickTab('truststones');await opened.waitFor();a.match(await opened.locator('h2').innerText(),/Unit 2 · Aerith.s Clothing Truststones/i);await close(opened);
await clickSlot(1);await openNativeEdit('Edit Truststones',/Unit 1 · Accursed Armor Truststones/i);
await clickTab('swap');a.match(await p.locator('#beta-swap-preview').innerText(),/Baseline · Sterne/);await clickSlot(2);a.match(await p.locator('#beta-swap-preview').innerText(),/Baseline · Lenna/);await noOverflow();
await clickTab('vision');await clickSlot(3);await opened.waitFor();a.match(await opened.locator('h2').innerText(),/Unit 3/);await close(opened);
a.match(await c.locator('.beta-vision-choices').innerText(),/Add a unit to the selected slot/);a.equal(await left.locator('.beta-view-more').isVisible(),false);
await clickTab('equipment');a.match(await c.locator('.beta-wear-context').innerText(),/Add a unit/);a.equal(await c.locator('.beta-equipment-list button').count(),0);
await clickTab('party');a.equal(await c.getByRole('button',{name:'Add unit',exact:true}).count(),1);
for(const [k,v] of new URLSearchParams(params))a.equal(new URL(p.url()).searchParams.get(k),v,k);await noOverflow();a.deepEqual(errors,[]);
console.log(width,'PASS: all eight views, real native editors, empty slot, cost, focus, no overflow or saved build changes.');
}catch(e){console.log('FAIL',width,e.message,'errors',errors,'urls',p.url());throw e}finally{await p.close()}
}));for(const r of results)if(r.status==='rejected')throw r.reason;}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

