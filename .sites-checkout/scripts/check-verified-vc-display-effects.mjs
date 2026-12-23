import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const readWorker=async path=>{
  const source=await readFile(path,'utf8');
  return import('data:text/javascript;base64,'+Buffer.from(source+
    '\nexport {cardIndex,vcPickerHiddenKind,tableData};').toString('base64'));
};
const {default:worker,cardIndex,vcPickerHiddenKind,tableData}=await readWorker('dist/server/index.js');
const {records}=await cardIndex();
const DB={prepare(){return {bind(){return this;},async first(){return null;},async all(){return {results:[]};}};},
  async batch(rows){return rows.map(()=>({results:[]}));}};
const get=(path,params={})=>worker.fetch(new Request('https://workshop.test'+path+'?'+new URLSearchParams(params)),{DB});
const indicators=[
  ['VC_LW_TITN','Raging Earth, Titan','party','Physical Man Eater',126,25,13,15],
  ['VC_LW_SCAL','Blossoms in the Dark','party','Magic Man Eater',130,25,13,15],
  ['VC_LW_ODIN','Realm Reaver, Odin','bestowed','Man Eater',120,10,5,6],
  ['VC_FFCC_MV1','Keepers of the Crystal','bestowed','DEF',22,10,5,6],
  ['VC_FF5_MV1','Love for Hiryu','party','Physical Man Eater',126,30,15,18]
];
for(const [id,name,scope,label,type,main,standard,elder] of indicators){
  const lines=records[id].effects.filter(row=>row.effectType===type&&row.scope[0]===scope&&row.name===label);
  assert.equal(lines.length,1,name);
  assert.equal(lines[0].value,main,name+' rank components are merged once');
  assert.equal(lines[0].percent,false,name+' is display points, not a fabricated percentage');
  assert.equal(lines[0].trigger,false,name);
  assert.equal(lines[0].targetSpeciesTag,type===22?undefined:101,name);
  const detail=await get('/vision-cards/'+id);
  assert.equal(detail.status,200,name);
  const html=await detail.text();
  assert.match(html,new RegExp('<span>'+label+'</span><strong>\\+'+main+'</strong>'),name);
  for(const [slot,mode,expected] of [['card1','0',main],['card2','0',standard],['card2','1',elder]]){
    const response=await get('/party-formation',{view:'party-picks',q:name,slot,'elder-awoken':mode});
    assert.equal(response.status,200,name);
    const item=(await response.json()).items.find(item=>item.id===id);
    const matches=item?.mechanics.filter(row=>row.name===label&&row.scope===scope&&row.effectType===type);
    assert.equal(matches?.length,1,name+' '+slot+' Elder '+mode);
    assert.equal(matches[0].amount,'+'+expected,name+' '+slot+' Elder '+mode);
  }
}
const exposedDemon=records.VC_BLES_MV1.effects.find(e=>e.effectType===120&&e.targetSpeciesTag===104);
assert.equal(exposedDemon?.name,'Demon Killer');
assert.equal(exposedDemon?.value,25);
assert.equal(records.VC_LW_LATER.effects.some(e=>e.effectType===120||e.effectType===511),false);
assert.equal(vcPickerHiddenKind(records.VC_BLES_MV1),'elemental');
assert.equal(vcPickerHiddenKind(records.VC_LW_LATER),'job-points');
assert.deepEqual(records.VC_LW_ANIM_01.effects.filter(e=>[565,566].includes(e.effectType)).map(e=>[e.name,e.value,e.mainCardOnly]),[
  ['Physical Damage Taken Up',10,true],['Magic Damage Taken Up',10,true]
]);
const match=(row)=>JSON.stringify([row.scope[0],row.conditionId,row.effectType,row.calculation]);
const marked=Object.values(records).flatMap(card=>card.effects.filter(e=>e.archiveDisplayOnly).map(row=>[card.id,row]));
assert(marked.every(([,e])=>[22,120,126,130].includes(e.effectType)));
const counts={};
for(const [,row] of marked)counts[row.effectType]=(counts[row.effectType]||0)+1;
assert.deepEqual(counts,{22:21,120:27,126:25,130:17});
if(process.env.VC_BASELINE_WORKER){
  const {default:beforeWorker,cardIndex:beforeIndex,vcPickerHiddenKind:beforeHidden}=await readWorker(process.env.VC_BASELINE_WORKER);
  const {records:before}=await beforeIndex();
  const restored={};
  const cards=new Set();
  for(const [id,card] of Object.entries(records)){
    assert.equal(vcPickerHiddenKind(card),beforeHidden(before[id]),id+' discovery');
    const previous=before[id].effects;
    const existing=new Set(previous.map(match));
    for(const row of card.effects){
      if(!existing.has(match(row))){
        assert(row.archiveDisplayOnly,id+' outside the approved families');
        restored[row.effectType]=(restored[row.effectType]||0)+1;
        cards.add(id);
      }
    }
    assert.deepEqual(card.effects.filter(row=>!row.archiveDisplayOnly),previous.filter(row=>!card.effects.some(current=>current.archiveDisplayOnly&&match(current)===match(row))),id+' unrelated effects');
  }
  assert.deepEqual(restored,{22:21,120:27,126:24,130:16});
  // Same equipment/units/mode with the restored package: damage inputs must be identical.
  const cases=[
    {unit:'UN_LW_P_STRN_10',card1:'VC_LW_TITN',card2:'VC_LW_SCAL'},
    {unit:'UN_LW_P_STRN_10',card1:'VC_LW_ODIN',card2:'VC_FFCC_MV1'}
  ];
  for(const form of cases){
    const url='https://workshop.test/party-formation?'+new URLSearchParams({...form,mode:'4',view:'damage-inputs',battle:'map'});
    const [baseline,candidate]=await Promise.all([beforeWorker,worker].map(w=>w.fetch(new Request(url),{DB}).then(r=>r.json())));
    assert.deepEqual(candidate,baseline,'display patch cannot change combat inputs');
  }
  console.log('Restored '+Object.values(restored).reduce((a,b)=>a+b,0)+' missing groups on '+cards.size+' cards; all discovery flags, unrelated rows, and combat inputs unchanged.');
}
console.log('Verified killer/DEF groups: '+JSON.stringify(counts)+' (includes two previously displayed controls). Catalog and Formation Main/Standard/Elder checks passed.');
