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
const {battleActionOptions,previewMapAction,resolveMapAction}=await import(url(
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
 ap:40,maxAp:100,status:{},report:{basicStats:{atk:100,mag:100},stats:{fai:97,cpo:res,atk:100,mag:100,mov:3},moves:m?[m]:[]}});
const patch=(r,k)=>r.changes.find(x=>x.key===k)?.patch;
const id='SK_LW_NIN_M_3', m=compile(id);
assert.deepEqual(m.battle.manualStatus,{key:'poison',name:'Poison',turns:3,potency:15});
assert.equal(m.battle.effectsFullyModeled,true);
m.statuses=[{id:m.record.effectIds.target[0],name:'Poison',key:'cpo',rate:50,turns:3}];
const a={...body('a','a',1,2,m),status:{immobilize:{turns:2}}}, b=body('b','b',2,2), c=body('c','a',1,3), d=body('d','b',5,3);
const land={x:5,y:2};
const state={units:[a,b,c,d],terrain,activeKey:'a',phase:'action',casting:[]};
const action={moveId:id,tile:land,statusOutcomes:{b:'landed',c:'resisted'}};
const forecast=previewMapAction(state,action);
assert.deepEqual(forecast.targets.map(u=>u.key),['b','c']);
assert.equal(forecast.targets[0].manualStatus.chance,97);
const result=resolveMapAction(state,action);
assert.ok(result.used,result.error);
assert.equal(patch(result,'a').tp,70);
assert.equal(patch(result,'a').status?.poison,undefined,'the caster cannot poison themself');
assert.equal(patch(result,'a').uses[id],1);
assert.deepEqual(patch(result,'b').status.poison,{turns:3,source:m.name,potency:15});
assert.equal(patch(result,'c')?.status?.poison,undefined);
assert.equal(patch(result,'d'),undefined);
assert.deepEqual({x:result.relocation.x,y:result.relocation.y},land);
assert.match(result.log.at(-1),/after Poison Mist/);
for(const tile of [{x:2,y:2},{x:6,y:2},{x:1,y:2}]){
 assert.ok(!resolveMapAction(state,{...action,tile}).used);
}
const raised={...state,terrain:terrain.map(t=>t.x===5&&t.y===2?{...t,z:2}:t)};
assert.ok(!resolveMapAction(raised,action).used,'Height above tolerance');
const nobody={...state,units:[a,d]};
assert.ok(battleActionOptions(nobody)[0].aimTiles.some(t=>t.x===land.x&&t.y===land.y));
assert.equal(previewMapAction(nobody,action).error,undefined);
const empty=resolveMapAction(nobody,action);
assert.ok(empty.used,empty.error); assert.equal(patch(empty,'a').tp,70);
assert.deepEqual({x:empty.relocation.x,y:empty.relocation.y},land);
console.log('Poison Mist: origin recipients, independent rolls, 15% potency, relocation through Immobilize, one payment, empty area, and illegal landing rejection passed.');
