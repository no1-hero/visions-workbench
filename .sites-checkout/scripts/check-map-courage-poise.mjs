import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const url=source=>'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
const bundle=await readFile('dist/server/index.js','utf8');
const {default:worker,tableData,workshopHealingAction,mapBattleAbilityMeta,mapBattleSupport,mapDirectEffectPlan}=await import(url(bundle+
  '\nexport {tableData,workshopHealingAction,mapBattleAbilityMeta,mapBattleSupport,mapDirectEffectPlan};'));
const [skills,effects,links]=await Promise.all(['abilities','effects','mastery-links'].map(tableData));
const build=await readFile('worker/build.mjs','utf8');
const paths=build.match(/'\/(map-turn-actions\.v\d+\.js)'/);
const fetchText=async path=>(await worker.fetch(new Request('https://workshop.test/'+path),{})).text();
const hp=url((await fetchText('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(url(await fetchText('calculator-inputs.js')))));
const {previewMapAction,resolveMapAction,resolvePendingMapCast,effectiveReport,mapApplyRepeatedDamageTriggers,liveDistanceReduction,removeMapBuffLayer}=await import(url(
  (await fetchText(paths[1])).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(url(await fetchText('damage-calc.map-parity-v4.js'))))+'\nexport {mapApplyRepeatedDamageTriggers,liveDistanceReduction,removeMapBuffLayer};'));
function compile(id){
  const r=skills[id],d=r.data,meta=mapBattleAbilityMeta(d,d.eff_type===4?'buff':null);
  const support=mapBattleSupport(r,d,effects,meta,skills,links);
  return {id,name:r.name,record:r,model:support,battle:{...meta,...support},
    targeting:{range:{shape:d.range_s??0,radius:d.range_l??0,height:d.range_h??0,minimum:d.range_m??0},
      area:{shape:d.eff_s??0,radius:d.eff_l??0,height:d.eff_h??0},maxTargets:d.selectable_target_num??null}};
}

const terrain=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:0}));

const body=(key,side,x,y,m,res=0)=>({key,side,x,y,z:0,hp:800,maxHp:800,ct:100,tp:100,maxTp:100,
 ap:40,maxAp:100,status:{},report:{basicStats:{atk:100,mag:100},stats:{fai:97,cdo:res,atk:100,mag:100,mov:3},moves:m?[m]:[]}});
const patch=(r,k)=>r.changes.find(x=>x.key===k)?.patch;
for(const id of ['SK_FMAM_BRDL_S_2','SK_FMAM_BRDL_S_2_B']){
 const move=compile(id),a=body('a','a',2,2,move),b=body('b','a',2,3);
 const state={units:[a,b],terrain,activeKey:'a',phase:'action',casting:[]};
 const choice={moveId:id,targetKey:'a'};
 assert.equal(move.battle.effectsFullyModeled,false,id);
 assert.ok(move.battle.effectsPlan.some(x=>x.effect?.status==='courage'),id);
 assert.ok(move.battle.effectsPlan.some(x=>x.gate==='courage'&&x.effect?.key==='physical-boost'&&x.effect.amount===20),id);
 if(id.endsWith('_B')){
  const trigger=move.battle.effectsPlan.find(step=>step.trigger?.event==='damage-max-hp-share')?.trigger;
  assert.deepEqual([trigger?.threshold,trigger?.charges,trigger?.payload?.amount],[40,2,35]);
  assert.ok(move.battle.unmodeledEffects.some(x=>/unverified attack geometry/.test(x)));
  assert.deepEqual(move.battle.effectsPlan.filter(x=>x.op==='grant-distance-dr')
    .map(x=>[x.lane,x.layer,x.rule.start,x.rule.full,x.rule.rate,x.turns]),
    [['physical','boost',3,6,10,4],['magical','boost',3,6,10,4]]);
 }
 const r=resolveMapAction(state,choice);
 assert.ok(r.used,r.error);
 const p=patch(r,'a');
 assert.equal(p.tp,71);
 assert.equal(p.uses[id],1);
 assert.equal(p.ap,64); // 40 start + 14 from TP action + 10 flat.
 assert.ok(p.status.courage);
 const boost=status=>effectiveReport({...a,status},state).offense['Physical Damage Boost']??0;
 assert.equal(boost(p.status),20);
 assert.equal(boost({...p.status,courage:false}),0);
 assert.equal(patch(r,'b'),undefined);
 assert.ok(!resolveMapAction(state,{...choice,targetKey:'b'}).used);
}
console.log('Poise: both command records; pool and use payment, +10 AP, self-target and gated +20% physical damage. Upgrade gaps remain explicit.');

const id='SK_FMAM_BRDL_S_2_B',key='map-repeat-low-hp:SK_FMAM_BRDL_S_2_B_AD';
const actor={...body('a','a',2,2,compile(id)),maxHp:1000,hp:200};
const cast=resolveMapAction({units:[actor],terrain,activeKey:'a',phase:'action',casting:[]},{moveId:id,targetKey:'a'});
const status=patch(cast,'a').status;
const apply=(damage,hp,statusOverride=status,survival=null)=>{
 const patch={hp,status:statusOverride};mapApplyRepeatedDamageTriggers({...actor,status:statusOverride},patch,hp,damage,[],survival);return patch;
};
assert.equal(apply(399,1).hp,1);
const boundary=apply(400,1);assert.equal(boundary.hp,351);assert.equal(boundary.status[key].remaining,1);
const courage=apply(500,1);assert.equal(courage.hp,351);assert.equal(courage.status[key].remaining,1);
const revive=apply(500,200,status,'reraise');assert.equal(revive.hp,550);assert.equal(revive.status[key].remaining,1);
assert.equal(apply(500,0).hp,0);
assert.equal(apply(500,1,courage.status).status[key],undefined);
console.log('Hit-size threshold 399 vs 400, Courage to 351, provisional Reraise, KO and charge depletion.');

const protectedTarget={...actor,x:0,y:2,status},defend={terrain,units:[protectedTarget]};
for(const mode of ['physical','magical']){
 const key='map-distance-dr:'+mode+':boost', ordinary=key.replace(':boost',''), attack={mode,size:'unit',battle:{cast:'instant'}};
 for(const [distance,rate] of [[2,0],[3,10],[4,20],[5,30],[6,40]])
  assert.equal(liveDistanceReduction(defend,{x:distance,y:2},protectedTarget,attack).rate,rate);
 assert.match(liveDistanceReduction(defend,{x:4,y:3},protectedTarget,attack).error,/geometry/);
 const both={...status,[ordinary]:status[key]};
 assert.match(liveDistanceReduction(defend,{x:3,y:2},{...protectedTarget,status:both},attack).error,/Overlapping/);
 assert.ok(removeMapBuffLayer(both,['dispel'])[key]);
 assert.equal(removeMapBuffLayer(both,['boost'])[key],undefined);
 assert.equal(removeMapBuffLayer(both,['boost'])[ordinary],both[ordinary]);
 assert.equal(liveDistanceReduction(defend,{x:4,y:2},{...protectedTarget,status:{[key]:{...status[key],turns:0}}},attack).rate,0);
}
console.log('Restored archive distance Boost: paired lanes, 3–6 panel ramp, isolated removal and expiry.');
