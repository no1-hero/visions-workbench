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
const {previewMapAction,resolveMapAction,effectiveReport}=await import(url(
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
for(const [id,duration] of [['SK_LW_MNK_S_4',4],['SK_LW_MNK_S_4_SUB',4],
 ['SK_NIER_P_ADAM_4',4],['SK_NIER_P_EVE_4',4],['SK_LW_EC_MNK_C_03B',3]]){
 const m=compile(id), a=body('a','a',1,2,m), b=body('b','b',2,2), c=body('c','b',3,2);
 assert.equal(m.battle.effectsFullyModeled,true,id);
 assert.deepEqual(m.battle.manualStatus,{key:'doom',name:'Doom',turns:duration});
 m.statuses=[{id:m.record.effectIds.target[0],name:'Doom',key:'cdo',rate:50,turns:duration}];
 const state={units:[a,b,c],terrain,activeKey:'a',phase:'action',casting:[]};
 const action={moveId:id,targetKey:'b',statusOutcomes:{b:'landed'}};
 assert.equal(previewMapAction(state,action).targets[0].manualStatus.chance,97);
 assert.ok(!resolveMapAction(state,{...action,targetKey:'c'}).used,'out of reach');
 assert.ok(!resolveMapAction(state,{...action,targetKey:'a'}).used,'no self aim');
 for(const [remaining,expected] of [[1,1],[6,duration]]){
  const prior={...b,status:{doom:{turns:remaining,source:'Other Doom'}}};
  const refreshed=resolveMapAction({...state,units:[a,prior,c]},action);
  assert.ok(refreshed.used,refreshed.error);
  const update=patch(refreshed,'b');
  assert.equal(update.status.doom.turns,expected);
  assert.equal(effectiveReport({...prior,...update},state).stats.atk,40);
 }
 const prior={...b,status:{doom:{turns:1,source:'Other Doom'}}};
 const resisted=resolveMapAction({...state,units:[a,prior,c]},{...action,statusOutcomes:{b:'resisted'}});
 assert.ok(resisted.used,resisted.error);
 assert.equal(patch(resisted,'b'),undefined,'a resisted reapplication leaves existing Doom alone');
 for(const choice of ['landed','resisted']){
  const result=resolveMapAction(state,{...action,statusOutcomes:{b:choice}});
  assert.ok(result.used,result.error);
  const ap=patch(result,'a'), bp=patch(result,'b'), caster={...a,...ap}, target={...b,...bp};
  assert.equal(ap.tp,80); assert.equal(ap.uses[id],1);
  assert.equal(effectiveReport(caster,state).stats.mov,4);
  assert.ok(Object.values(caster.status).some(entry=>entry.turns===3&&entry.delta===1));
  assert.equal(target.status?.doom?.turns,choice==='landed'?duration:undefined);
  assert.equal(effectiveReport(target,state).stats.atk,choice==='landed'?40:100);
  assert.equal(effectiveReport(target,state).stats.mag,choice==='landed'?40:100);
  assert.equal(effectiveReport({...target,status:{...target.status,doom:undefined}},state).stats.atk,100);
  assert.equal(patch(result,'c'),undefined);
 }
}
console.log('Countdown: one TP/use payment, independent caster Move, three- and four-turn Doom, live ATK/MAG gates, and invalid target rejection passed.');
