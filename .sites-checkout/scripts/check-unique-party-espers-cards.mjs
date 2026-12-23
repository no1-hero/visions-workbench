import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const db={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
const call=(path,query={},init)=>
  worker.fetch(new Request('https://workshop.test'+path+'?'+new URLSearchParams(query),init),{DB:db});
const json=async(path,query)=>(await call(path,query)).json();
const esper='UN_LW_S_MDEN',card='VC_NIER_MV2';
const base={mode:2,unit:'UN_LW_P_STRN_10','p2-unit':'UN_LW_P_BELL',esper,card1:card};
const owners={...base,'p2-esper':'Madeen','p2-esper-stage':3,'p2-esper-board':'1,2',
  'p2-esper-resonance':9,'p2-card2':'A2 the Deserter'};
const formationStats=html=>[...html.matchAll(/<dl class="formation-core(?: [^"]*)?"[^>]*>[\s\S]*?<\/dl>/g)].map(x=>x[0]).join("");
for(const path of ['/unit-builder','/party-formation']){
  const report=await json(path,{...owners,view:'party-stats',inspect:2});
  const legal=await json(path,{...base,view:'party-stats',inspect:2});
  assert.equal(report.canShare,false);
  assert.equal(legal.canShare,true);
  assert.deepEqual(report.invalid,['p2-esper','p2-card2']);
  assert.match(report.loadoutConflicts['p2-esper'],/Madeen.*Unit 1/);
  assert.match(report.loadoutConflicts['p2-card2'],/A2 the Deserter.*Unit 1 \(Main Card\)/);
  assert.equal(report.boardSlots[1].id,esper);
  assert.deepEqual(report.boardSlots[1].nodes,[1,2]);
  assert.equal(report.boardSlots[1].resonance,9,'legacy edits are not erased');
  const details=html=>html.match(/<section class="stats-sheet"[\s\S]*?<\/section>/)?.[0];
  assert.ok(details(report.html));
  assert.equal(details(report.html),details(legal.html),'blocked choices do not change the detailed stat sheet either');
  for(let i=0;i<2;i++){
    assert.ok(formationStats(report.formationCards[i]));
    assert.equal(formationStats(report.formationCards[i]),formationStats(legal.formationCards[i]),
      'blocked choices do not add raw stats, board bonuses, card bestowed effects or party effects');
  }
  const picks=(slot,member,state=base)=>json(path,{...state,view:'party-picks',slot,member,q:slot==='esper'?'Madeen':'A2 the Deserter'});
  assert.equal((await picks('esper',1)).items[0]?.id,esper);
  assert.equal((await picks('esper',2)).total,0);
  for(const slot of ['card1','card2']){
    assert.equal((await picks(slot,2)).total,0);
    assert.equal((await picks(slot==='card1'?'card2':'card1',1,{...base,card1:'',card2:slot==='card2'?card:'',[slot]:card})).total,0,
      'cannot use the same record in the other card slot of the same unit');
  }
  assert.equal((await picks('card1',1)).items[0]?.id,card);
  for(const field of ['card2','p2-card1','p2-card2']){
    assert.equal((await call(path,{...base,[field]:card,view:'party-export'})).status,400);
  }
  const reserve={...base,esper:'',card1:'','p4-unit':'UN_LW_P_JEDN_04','p4-esper':esper,'p4-card2':card};
  assert.equal((await picks('esper',2,reserve)).items[0]?.id,esper);
  assert.equal((await picks('card1',2,reserve)).items[0]?.id,card);
  assert.equal((await picks('esper',2,{...reserve,mode:1})).total,0);
  assert.equal((await picks('card1',2,{...reserve,mode:1})).total,0);
  const duplicateReserve={...base,'p4-unit':'UN_LW_P_JEDN_04','p4-esper':esper,'p4-card2':card};
  assert.equal((await json(path,{...duplicateReserve,view:'party-stats'})).canShare,true);
  assert.equal((await json(path,{...duplicateReserve,mode:1,view:'party-stats'})).canShare,false);
}
const legal=await json('/unit-builder',{...base,view:'party-export'});
const post=(path,body)=>call(path,{}, {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
for(const [key,value] of [['esper',esper],['card2',card]]){
  const bad=structuredClone(legal);
  bad.members[1].loadout[key]=value;
  if(key==='esper')bad.members[1].esper=structuredClone(bad.members[0].esper);
  const response=await post('/unit-builder/import',bad);
  assert.equal(response.status,400);
  assert.match(await response.text(),/Only one copy/);
}
const preview=await post('/api/v1/party-preview',{mode:'arena',members:[
  {unit:base.unit,card1:card,esper},{unit:base['p2-unit'],card2:card,esper}
]});
assert.equal(preview.status,400);
assert.match(await preview.text(),/Only one copy/);
console.log('Unique Espers and Vision Cards: both pickers, same-unit and cross-unit card slots, active modes, stat exclusion, API, and portable files passed.');
