import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const url=source=>'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
const bundle=await readFile('dist/server/index.js','utf8');
const {default:worker,tableData,workshopHealingAction,mapBattleAbilityMeta,mapBattleSupport,mapDirectEffectPlan,mapIndependentSelection}=await import(url(bundle+
  '\nexport {tableData,workshopHealingAction,mapBattleAbilityMeta,mapBattleSupport,mapDirectEffectPlan,mapIndependentSelection};'));
const [skills,effects]=await Promise.all(['abilities','effects'].map(tableData));
const build=await readFile('worker/build.mjs','utf8');
const paths=build.match(/'\/(map-turn-actions\.v\d+\.js)'/);
const fetchText=async path=>(await worker.fetch(new Request('https://workshop.test/'+path),{})).text();
const hp=url((await fetchText('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(url(await fetchText('calculator-inputs.js')))));
const {battleActionOptions,previewMapAction,resolveMapAction,prepareMapCast,resolvePendingMapCast,mapPendingCastFootprint}=await import(url(
  (await fetchText(paths[1])).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(url(await fetchText('damage-calc.map-parity-v4.js'))))));
function compile(id){
  const r=skills[id],d=r.data,meta=mapBattleAbilityMeta(d,d.eff_type===4?'buff':null);
  const support=mapBattleSupport(r,d,effects,meta,skills);
  return {id,name:r.name,record:r,model:support,battle:{...meta,...support},
    targeting:{range:{shape:d.range_s??0,radius:d.range_l??0,height:d.range_h??0,minimum:d.range_m??0},
      area:{shape:d.eff_s??0,radius:d.eff_l??0,height:d.eff_h??0},maxTargets:d.selectable_target_num??null}};
}

const terrain=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:0}));

const id='SK_LW_DMC_S_4',m=compile(id);
assert.equal(m.battle.effectsFullyModeled,false);
assert.equal(mapIndependentSelection(m.record.data,m.battle,m.record.description),true);
m.battle.multiTargetVerified=true;
m.statuses=[{id:m.record.effectIds.target[0],name:'Toad',key:'cfr',rate:25,turns:3}];
const u=(key,side,x,y,m)=>({key,side,x,y,z:0,hp:1000,maxHp:1000,ct:50,status:{},tp:100,maxTp:100,ap:40,maxAp:100,
 report:{stats:{fai:97,cfr:0},moves:m?[m]:[]}});
const patch=(r,k)=>r.changes.find(x=>x.key===k)?.patch;
const a=u('a','a',2,2,m),b=u('b','a',4,2),c=u('c','b',2,4),other=u('other','b',3,3);
const board={units:[a,b,c,other],terrain,activeKey:a.key,phase:'action',casting:[]};
assert.equal(prepareMapCast(board,{moveId:id,targetKeys:['b','b']}).used,false);
assert.equal(prepareMapCast(board,{moveId:id,targetKeys:['b','c','other']}).used,false);
for(const keys of [['b'],['b','c']]){
 const prepared=prepareMapCast(board,{moveId:id,targetKeys:keys});
 assert.ok(prepared.used,prepared.error);
 assert.equal(patch(prepared,'a').tp,78);
 assert.equal(patch(prepared,'a').uses[id],1);
 const queued={...board,units:[{...a,...patch(prepared,'a')},b,c,other]};
 assert.deepEqual(mapPendingCastFootprint(queued,prepared.cast).targets.map(t=>t.key),keys);
 const result=resolvePendingMapCast(queued,prepared.cast,{statusOutcomes:{b:'landed',c:'resisted'}});
 assert.ok(result.used&&!result.fizzle,result.error??result.log.join(' '));
 assert.deepEqual(patch(result,'b').status.toad,{turns:3,source:m.name});
 assert.equal(patch(result,'c'),undefined);
 assert.equal(patch(result,'other'),undefined);
 assert.equal(patch(result,'a')?.tp,undefined);
 const extended=[...terrain,{x:9,y:2,z:0}];
 const changed={...queued,terrain:extended,units:queued.units.map(t=>t.key==='b'?{...t,x:9}:t)};
 assert.deepEqual(mapPendingCastFootprint(changed,prepared.cast).footprint,keys.map(k=>k==='b'?{x:9,y:2}:{x:2,y:4}));
 const tracked=resolvePendingMapCast(changed,prepared.cast,{statusOutcomes:{b:'landed',c:'landed'}});
 assert.ok(tracked.used,tracked.error);
 assert.equal(patch(tracked,'b')?.status?.toad?.turns,3);
 assert.equal(patch(tracked,'c')?.status?.toad?.turns,keys.length===2?3:undefined);
 assert.equal(patch(tracked,'other'),undefined);
 assert.equal(patch(tracked,'a')?.tp,undefined);
 assert.equal(prepareMapCast({...board,terrain:extended,units:changed.units},{moveId:id,targetKeys:['b']}).used,false,'range is enforced at selection');
}
console.log('Toad × Toad: separate mixed-team locks follow their units beyond cast range; no splash or second payment.');
