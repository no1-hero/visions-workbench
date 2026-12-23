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
const id='SK_LW_DRG_M_1',m=compile(id);
assert.equal(m.battle.manualStatus?.key,'bravery-loss');
assert.equal(m.battle.effectsFullyModeled,false);
assert.equal(m.battle.effectsPlan[0].amount,-43);
const a=body('a','a',1,2,m),b={...body('b','b',2,2),battleBravery:80},
 c={...body('c','a',2,3),battleBravery:70},d=body('d','b',3,3);
const state={units:[a,b,c,d],terrain,activeKey:'a',phase:'action',casting:[]};
const action={moveId:id,targetKey:'b',statusOutcomes:{b:'landed',c:'resisted'}};
const view=previewMapAction(state,action);
assert.deepEqual(view.targets.map(x=>x.key),['b','c']);
assert.ok(view.targets.every(x=>x.manualStatus?.chance===null));
const result=resolveMapAction(state,action);
assert.ok(result.used,result.error);
assert.equal(patch(result,'a').tp,88); assert.equal(patch(result,'a').uses[id],1);
assert.equal(patch(result,'b').battleBravery,37);
assert.equal(effectiveReport({...b,...patch(result,'b')},state).stats.brv,37);
for(const k of ['c','d'])assert.equal(patch(result,k)?.battleBravery,undefined);
assert.ok(!resolveMapAction(state,{...action,statusOutcomes:{}}).used);
assert.ok(!resolveMapAction(state,{...action,targetKey:'a'}).used);
const lowered={...state,units:[a,{...b,battleBravery:37},c,d]};
assert.equal(patch(resolveMapAction(lowered,action),'b').battleBravery,0);
console.log('Dragon’s Roar: selected cross, exact 12 TP/use, independent results, and battle Bravery reduction verified. Rate and Chicken remain open.');
