const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT',id='SK_FF7_EC_AERT_C_01B';
const click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:false});p.setDefaultTimeout(10000);const errors=[],exports=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/review-zip|download/i,r=>{exports.push(r.request().url());return r.abort()});
await p.goto(root+'?unit='+uid);const ready=()=>p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);await ready();
await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable break and interrupt QA');await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
const d=p.locator('dialog[open]').last(),nav=p.getByRole('group',{name:'Unit dossier categories'});
const open=async()=>{await p.locator('#kitTab').click();await click(p.locator('#kit'),'Unit');await nav.getByRole('button',{name:/^Active Abilities/}).click();const card=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();await click(card,'Edit ability');await click(d,'Effects');return card;};
const state=()=>p.evaluate(id=>{const k='Skill:'+id,r=data.records[k].raw,c=copies[variants[unit.id]?.kit[k]],m=materializeFullFork(unit);return {base:r,raw:c?m['Skill:'+c.iname]:r};},id);
const before=await state();a.equal(before.base.barrier,undefined);
const bbrk=d.locator('select[data-path*=bbrk]'),interrupt=d.locator('select[data-path*=ctbreak]'),spikes=d.locator('select[data-path*=csbrk]');
await open();
for(const field of [bbrk,spikes]){
 a.deepEqual(await field.locator('option').allTextContents(),['None','All damage','Physical damage','Magic damage']);
 a.deepEqual(await field.locator('option').evaluateAll(options=>options.map(o=>o.value)),['0','1','2','3']);
}
await bbrk.selectOption('3');await interrupt.selectOption({label:'On'});await spikes.selectOption('2');await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready();
const after=await state();a.deepEqual({...after.raw,iname:before.base.iname},{...before.base,bbrk:3,ctbreak:1,csbrk:2});a.deepEqual(after.base,before.base);a.equal(after.raw.barrier,undefined);
await open();a.equal(await bbrk.inputValue(),'3');a.equal(await interrupt.inputValue(),'1');a.equal(await spikes.inputValue(),'2');await bbrk.selectOption({label:'None'});await interrupt.selectOption({label:'Off'});await spikes.selectOption('0');await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready();
const restored=await state();a.deepEqual({...restored.raw,iname:before.base.iname},before.base);a.deepEqual(errors,[]);a.deepEqual(exports,[]);console.log('PASS Ray native Magic barrier break, cast interrupt, physical counter-shield break, exact field removal, original and Target effects unchanged; no barrier grant or export.');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
