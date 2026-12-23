import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const code=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const DB={prepare(){return{bind(){return this},async first(){return null},async all(){return{results:[]}}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const owner='workshop-owner@example.test';
const cardPanel=html=>html.split('data-party-card-filters hidden>')[1]?.split('party-pick-results-head')[0];
const get=async(path,params={})=>{
 const response=await worker.fetch(new Request('https://workshop.test'+path+'?'+new URLSearchParams(params),{headers:{'oai-authenticated-user-email':owner}}),{DB,WORKSHOP_OWNER_EMAIL:owner});
 assert.equal(response.status,200,path);return response;
};
const form={mode:'4',unit:'UN_PRS5_P_QUEN','p2-unit':'UN_LW_P_IBRA','p3-unit':'UN_LW_P_PHBE'};
for(const path of ['/party-formation','/wbel/formation','/unit-builder']){
 const panel=cardPanel(await (await get(path,form)).text());
 assert.ok(panel,path);
 assert.doesNotMatch(panel,/<select\b|<details\b/,'compact picker has no dropdowns');
 const buttons=[...panel.matchAll(/data-party-vc-panel-button="([^"]+)"/g)].map(x=>x[1]);
 assert.deepEqual(buttons,['offensive','defensive','utility']);
 assert.match(panel,/data-party-vc-panel="utility" hidden>[^]*?value="healing"[^]*?value="debuff-weakening"/);
 for(const id of ['wide','proximity','dr','evasion','physical-dmg-taken','magic-dmg-taken']) assert.ok(panel.includes('data-vc-feature="'+id+'"'),path+' '+id);
 for(const key of buttons)assert.match(panel,new RegExp('data-party-vc-panel="'+key+'" hidden'));
 for(const key of ['element','elementLogic','jobGroup','jobLogic','vc-fit','vc-feature'])
   assert.ok(panel.includes('name="'+key+'"'),path+' '+key);
 assert.match(panel,/value="all"[^>]*checked/,'literal browsing stays the default');
 assert.doesNotMatch(panel,/name="effect"/,'the picker uses one search field');
 assert.match(panel,/aria-label="Element restrictions: Any selected"/);
 assert.match(panel,/aria-label="Job groups: All selected"/);
 const ids=[...panel.matchAll(/name="vc-feature" value="([^"]+)"/g)].map(x=>x[1]);
 assert.equal(ids.length,new Set(ids).size,'sharing a feature panel cannot duplicate inputs');
}
const pick=async(path,slot,extra={})=>(await get(path,{view:'party-picks',slot,member:'1','for-unit':form.unit,...form,...extra})).json();
const cases=[{},{'vc-fit':'team'},{'vc-feature':'accuracy',sort:'name',order:'desc'},{'grants-action':'1'}];
for(const slot of ['card1','card2']){
 for(const query of cases){
  const [normal,wbel]=await Promise.all([pick('/party-formation',slot,query),pick('/wbel/formation',slot,query)]);
  assert.equal(normal.total,wbel.total,slot+' '+JSON.stringify(query));
  assert.deepEqual(wbel.items,normal.items,slot+' '+JSON.stringify(query));
 }
}
const [main,sub]=await Promise.all(['/party-formation','/wbel/formation'].map((path,i)=>pick(path,i?'card2':'card1',{q:'Mad Flames of Gun and Axe',unit:'UN_FFT_P_GFGR','for-unit':'UN_FFT_P_GFGR'})));
for(const result of [main,sub]){
 const item=result.items.find(x=>x.id==='VC_LW_GVR2');
 assert.ok(item,'Gaffgarion exact browse still sees this legal card');
 assert.ok(item.mechanics.some(x=>x.scope==='bestowed'&&/area.*piercing/i.test(x.name)),'factual rider remains available');
}
const client=await readFile(new URL('../worker/party-member-ux.js',import.meta.url),'utf8');
const css=await readFile(new URL('../worker/vc-mechanics.css',import.meta.url),'utf8');
assert.match(client,/workshopMountRadioPickerChoices\(cardFilters\)/);
const choices=await readFile(new URL('../worker/workshop-filter-state.js',import.meta.url),'utf8');
assert.match(client,/data-party-vc-panel-button/);
assert.match(choices,/key==='Enter'&&matches\.length===1/);
assert.match(choices,/matches\[0\]\?\.focus\(\)/);
assert.match(client,/input\.name==='stat'&&\(input\.type!=='radio'\|\|input\.checked\)/);
assert.match(css,/\.party-vc-choice-list label input:focus-visible/);
assert.match(css,/@container \(max-width:34rem\)[^]*\.party-vc-advanced :is\(\.gear-filter-grid,\.vc-facet-grid\)/);
const positiveAgi=await pick('/party-formation','card1',{'vc-feature':'speed',q:'Bloody Moon'});
assert.ok(!positiveAgi.items.some(item=>/Bloody Moon/.test(item.name)),'negative AGI is not a speed bonus');
for(const route of ['/party-formation','/wbel/formation']){
 const exact=await pick(route,'card1',{q:'',effect:'Elemental Chain Res',unit:'UN_FFT_P_GFGR','for-unit':'UN_FFT_P_GFGR'});
 assert.ok(exact.total>0);
 const unified=await pick(route,'card1',{q:'Elemental Chain Res',unit:'UN_FFT_P_GFGR','for-unit':'UN_FFT_P_GFGR'});
 assert.deepEqual(unified.items,exact.items,'one-field exact effect search matches structured filters');
 const accuracy=await pick(route,'card1',{q:'Accuracy Rate'});
 const aim=await pick(route,'card1',{q:'aim'});
 assert.ok(accuracy.total>0);
 assert.deepEqual(aim.items,accuracy.items);
 const typo=await pick(route,'card1',{q:'Acuracy Rate'});
 assert.equal(typo.nearCardMatch,'Accuracy Rate');
 assert.deepEqual(typo.items,accuracy.items);
 const cardTypo=await pick(route,'card2',{q:'Dawntaril'});
 assert.equal(cardTypo.nearCardMatch,'Dawntrail');
 assert.ok(cardTypo.items.some(card=>card.name==='Dawntrail'));
 const rejected=await pick(route,'card1',{q:'Dawntaril',element:'7'});
 assert.equal(rejected.total,0,'fuzzy search must preserve explicit element restriction');
 assert.equal((await pick(route,'card1',{q:'qqxxzzzz'})).total,0);
 const named=await pick(route,'card1',{q:'Love for Hiryu',effect:'Elemental Chain Res',unit:'UN_FFT_P_GFGR','for-unit':'UN_FFT_P_GFGR'});
 assert.ok(named.items.some(card=>card.id==='VC_FF5_MV1'),'an exact effect and card name can be combined');
}
console.log('Compact dropdown-free picker, independent eligibility controls, exact search, signed speed check, and Formation/WBEL Main/Sub parity passed.');
