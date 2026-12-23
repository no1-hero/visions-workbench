
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await b.newPage({viewport:{width:1440,height:900}}),c=process.env.WBCAND,err=[];p.on('pageerror',e=>err.push(e.message));
if(!process.env.WBTEST_LIVE){await p.route(root+'?**',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));}
await p.goto(root+'?unit=UN_FF7_P_AERT');const ds=p.locator('.unit-dossier-editor'),dlg=p.getByRole('dialog');
const chips=(root)=>root.locator('.unit-dossier-chip').evaluateAll(xs=>xs.map(e=>[e.dataset.chip,e.textContent]));
const open=async(id)=>{
 const row=ds.locator('[data-dossier-skill="'+id+'"]');
 await row.locator('summary').waitFor();const expected=await chips(row.locator('summary'));
 if(!await row.getAttribute('open')&&await row.getAttribute('open')===null)await row.locator('summary').click();
 await row.getByRole('button',{name:'Open in TEST editor'}).click();
 assert.deepEqual(await chips(dlg.locator('.test-edit-chips')),expected);
 return expected;
};
assert((await open('SK_LB_FF7_AERT')).some(([,v])=>v==='Heal 310%'));await p.keyboard.press('Escape');
assert((await open('SK_FF7_AERT_M_1')).some(([,v])=>v==='34 TP'));
const tp=dlg.locator('input[data-path=\'["cost_mp"]\']');
await tp.fill('35');assert((await chips(dlg.locator('.test-edit-chips'))).some(([,v])=>v==='35 TP'));
await p.keyboard.press('Escape');assert((await open('SK_FF7_AERT_M_1')).some(([,v])=>v==='34 TP'));
await tp.fill('35');await dlg.getByRole('button',{name:'Save to TEST'}).click();
assert((await open('SK_FF7_AERT_M_1')).some(([,v])=>v==='35 TP'));await p.keyboard.press('Escape');
assert.equal(await p.evaluate(()=>data.records['Skill:SK_FF7_AERT_M_1'].raw.cost_mp),34);
await ds.getByRole('searchbox',{name:'Search unit dossier'}).fill('healback');
assert((await open('SK_FF7_AERT_R_1')).some(([,v])=>v==='Healback'));await p.keyboard.press('Escape');
await ds.getByRole('button',{name:'Edit TEST stats',exact:true}).click();
assert.equal((await chips(dlg.locator('.test-edit-chips'))).length,0);
await p.keyboard.press('Escape');assert.deepEqual(err,[]);
console.log('Same chips and colors by type: Heal, Healback, and cast/cost; unsaved preview, Cancel, and TEST-only save passed.');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

