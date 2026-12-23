import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const url=source=>'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
const bundle=await readFile('dist/server/index.js','utf8');
const {default:worker,tableData,workshopHealingAction,mapBattleAbilityMeta,mapBattleSupport,mapDirectEffectPlan}=await import(url(bundle+
  '\nexport {tableData,workshopHealingAction,mapBattleAbilityMeta,mapBattleSupport,mapDirectEffectPlan};'));
const [skills,effects]=await Promise.all(['abilities','effects'].map(tableData));
const build=await readFile('worker/build.mjs','utf8');
const paths=build.match(/'\/(map-turn-actions\.v\d+\.js)'/);
const fetchText=async path=>(await worker.fetch(new Request('https://workshop.test/'+path),{})).text();
const hp=url((await fetchText('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(url(await fetchText('calculator-inputs.js')))));
const {previewMapAction,resolveMapAction,resolvePendingMapCast,effectiveReport}=await import(url(
  (await fetchText(paths[1])).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(url(await fetchText('damage-calc.map-parity-v4.js'))))));
function compile(id){
  const r=skills[id],d=r.data,meta=mapBattleAbilityMeta(d,d.eff_type===4?'buff':null);
  const support=mapBattleSupport(r,d,effects,meta,skills);
  return {id,name:r.name,record:r,model:support,battle:{...meta,...support},
    targeting:{range:{shape:d.range_s??0,radius:d.range_l??0,height:d.range_h??0,minimum:d.range_m??0},
      area:{shape:d.eff_s??0,radius:d.eff_l??0,height:d.eff_h??0},maxTargets:d.selectable_target_num??null}};
}

const terrain=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:0}));

const body=(key,side,x,y,m,res=0)=>({key,side,x,y,z:0,hp:800,maxHp:800,ct:100,tp:100,maxTp:100,
 ap:40,maxAp:100,status:{},report:{basicStats:{atk:100,mag:100},stats:{fai:97,cdo:res,atk:100,mag:100,mov:3},moves:m?[m]:[]}});
const patch=(r,k)=>r.changes.find(x=>x.key===k)?.patch;
const ids=[
 ['SK_FF6_KFKA_M_3',5,'area'],['SK_FF8_RINA_EN_A_01B',-5,'dual'],
 ['SK_LB_LW_CHRZ_B',-6,'dual'],['SK_LW_EC_PLD_C_04C',12,'self'],
 ['SK_LW_EC_ORDR_01_C_01C',8,'self'],['SK_LW_EC_VRRE_C_01B',8,'self'],['SK_LW_VRWB_S_2_B',-5,'dual']
];
for(const [id,amount,scope] of ids){
 const m=compile(id),a={...body('a','a',2,2,m),ap:100},b=body('b','a',3,2),c=body('c','a',4,2),e=body('e','b',2,3);
 const state={units:[a,b,c,e],terrain,activeKey:'a',phase:'action',casting:[]};
 assert.equal(m.battle.effectsFullyModeled,false,id);
 assert.deepEqual(m.battle.effectsPlan.filter(step=>step.op==='adjust-hate').map(step=>[step.recipient,step.amount]),[[scope==='area'?'affected':scope==='dual'?'caster':'affected',amount]]);
 const choice={moveId:id,targetKey:scope==='dual'?'b':'a'};
 const payment=resolveMapAction(state,choice);
 assert.ok(payment.used,[id,m.battle.cast,payment.error].join(': '));
 const reserved={...a,...patch(payment,'a')};
 const result=payment.cast?resolvePendingMapCast({...state,phase:'cast',units:[reserved,b,c,e]},payment.cast):payment;
 assert.ok(result.used&&!result.fizzle,[id,m.battle.cast,result.error].join(': '));
 const caster=patch(result,'a'), ally=patch(result,'b');
 assert.equal(reserved.uses[id],1);
 if(m.battle.ap)assert.equal(reserved.ap,100-m.battle.ap);
 if(m.battle.tp)assert.equal(reserved.tp,100-m.battle.tp);
 if(payment.cast){
  assert.equal(caster.tp,undefined);
  assert.equal(caster.uses,undefined);
 }
 assert.equal(caster.battleHate,scope==='area'?undefined:amount);
 assert.equal(ally?.battleHate,scope==='area'?amount:undefined);
 assert.equal(patch(result,'e'),undefined);
 assert.equal(patch(result,'c'),undefined);
 assert.ok(!resolveMapAction(state,{...choice,targetKey:'e'}).used);
 if(scope==='dual')assert.ok(!resolveMapAction(state,{...choice,targetKey:'a'}).used);
 if(scope==='area'){
  for(const [unit,patchFor] of [[a,caster],[b,ally]]){
   const stats=effectiveReport({...unit,...patchFor},state).stats;
   assert.equal(stats.mnd,20);assert.equal(stats.aar,20);
  }
  const solo=resolveMapAction({...state,units:[a,e]},choice);
  assert.ok(solo.used,solo.error);
  const only=patch(solo,'a');
  assert.equal(only.tp,66);
  assert.equal(only.uses[id],1);
  assert.equal(only.battleHate,undefined,'the excluded ally lane never leaks to Kefka');
  assert.equal(effectiveReport({...a,...only},state).stats.mnd,20);
  assert.equal(effectiveReport({...a,...only},state).stats.aar,20);
  assert.equal(patch(solo,'e'),undefined);
 }
 if(id==='SK_FF8_RINA_EN_A_01B')for(const buff of [caster,ally])assert.equal(buff.status.haste,3);
 if(id==='SK_LB_LW_CHRZ_B')for(const buff of [caster,ally])assert.equal(buff.status['map-on-hit-seal:courage'].sealTurns,3);
 if(id==='SK_LW_EC_PLD_C_04C')assert.ok(caster.status.courage);
 if(id==='SK_LW_EC_ORDR_01_C_01C')assert.ok(caster.status.barrier);
 if(id==='SK_LW_VRWB_S_2_B')for(const buff of [caster,ally])assert.equal(buff.status.reraise.rate,40);
}
console.log('Compound Hate: positive and negative amounts, separate caster and selected/area allies, real sibling gains, once-only costs, and rejected enemy targeting passed.');
