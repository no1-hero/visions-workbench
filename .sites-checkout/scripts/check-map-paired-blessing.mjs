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
const {battleActionOptions,previewMapAction,resolveMapAction,prepareMapCast,resolvePendingMapCast,mapPendingCastFootprint,effectiveReport}=await import(url(
  (await fetchText(paths[1])).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(url(await fetchText('damage-calc.map-parity-v4.js'))))));
function compile(id){
  const r=skills[id],d=r.data,meta=mapBattleAbilityMeta(d,d.eff_type===4?'buff':null);
  const support=mapBattleSupport(r,d,effects,meta,skills);
  return {id,name:r.name,record:r,model:support,battle:{...meta,...support},
    targeting:{range:{shape:d.range_s??0,radius:d.range_l??0,height:d.range_h??0,minimum:d.range_m??0},
      area:{shape:d.eff_s??0,radius:d.eff_l??0,height:d.eff_h??0},maxTargets:d.selectable_target_num??null}};
}

const terrain=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:0}));

const u=(key,side,x,y,m)=>({key,side,x,y,z:0,hp:600,maxHp:1000,ct:50,tp:100,maxTp:100,ap:40,maxAp:100,
 status:{},report:{stats:{hp:1000,fai:97},moves:m?[m]:[]}});
const patch=(r,k)=>r.changes.find(x=>x.key===k)?.patch;
for(const id of ['SK_LW_BFM_M_3','SK_LW_BFM_M_3_SUB']){
 const m=compile(id),b=m.battle;
 assert.equal(b.effectsFullyModeled,true,id);
 assert.equal(mapIndependentSelection(m.record.data,b,m.record.description),true);
 b.multiTargetVerified=true;
 assert.equal(b.effectsPlan.find(r=>r.effect?.status==='regen').effect.rate,10);
 assert.deepEqual(b.effectsPlan.filter(r=>r.gate==='regen').map(r=>[r.effect.key,r.effect.amount]).sort(),
  [['magic-boost',20],['physical-boost',20]]);
 const a=u('a','a',2,2,m),ally=u('ally','a',4,2),other=u('other','a',4,3),enemy=u('enemy','b',2,3);
 const board={units:[a,ally,other,enemy],terrain,activeKey:a.key,phase:'action',casting:[]};
 for(const targetKeys of [['ally'],['a','ally'],['ally','other']]){
  const cast=resolveMapAction(board,{moveId:id,targetKeys});
  assert.ok(cast.used,cast.error);
  assert.equal(patch(cast,'a').tp,80);
  assert.equal(patch(cast,'a').uses[id],1);
  for(const key of targetKeys){
   const current={...board.units.find(row=>row.key===key),...patch(cast,key)};
   assert.deepEqual(current.status.regen,{rate:10,turns:3,source:m.name});
   const atk=effectiveReport(current,board).offense;
   assert.equal(atk['Physical Damage Boost'],20);
   assert.equal(atk['Magic Damage Boost'],20);
   const removed={...current,status:Object.fromEntries(Object.entries(current.status).filter(([k])=>k!=='regen'))};
   assert.deepEqual(effectiveReport(removed,board).offense,{});
  }
  assert.equal(patch(cast,'enemy'),undefined);
  if(!targetKeys.includes('other'))assert.equal(patch(cast,'other'),undefined);
 }
 for(const targetKeys of [['ally','ally'],['ally','enemy'],['a','ally','other']])
  assert.equal(resolveMapAction(board,{moveId:id,targetKeys}).used,false);
}
console.log('Paired Blessing: one or two independent allied picks including self, no splash, exact Regen, both live-linked damage bonuses, one cost.');
