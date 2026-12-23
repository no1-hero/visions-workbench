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
const {battleActionOptions,previewMapAction,resolveMapAction,prepareMapCast,resolvePendingMapCast}=await import(url(
  (await fetchText(paths[1])).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(url(await fetchText('damage-calc.map-parity-v4.js'))))));
function compile(id){
  const r=skills[id],d=r.data,meta=mapBattleAbilityMeta(d,d.eff_type===4?'buff':null);
  const support=mapBattleSupport(r,d,effects,meta,skills);
  return {id,name:r.name,record:r,model:support,battle:{...meta,...support},
    targeting:{range:{shape:d.range_s??0,radius:d.range_l??0,height:d.range_h??0,minimum:d.range_m??0},
      area:{shape:d.eff_s??0,radius:d.eff_l??0,height:d.eff_h??0},maxTargets:d.selectable_target_num??null}};
}

const terrain=Array.from({length:9},(_,i)=>({x:i%3,y:Math.floor(i/3),z:0}));
const make=(key,side,x,hp,move,fai=50,mag=250)=>({key,side,x,y:1,hp,maxHp:5000,
  ap:80,maxAp:100,tp:100,maxTp:100,ct:100,status:{},report:{stats:{mag,fai,hp:5000},moves:move?[move]:[]}});
const ids=['SK_LW_PLD_M_1','SK_LW_PLD_M_1_INIT'];
for(const id of ids){
 const m=compile(id);
 assert.equal(m.battle.effectsFullyModeled,true,id);
 assert.equal(m.battle.healMagModifier,120);
 assert.equal(m.battle.targetSide,'self');
 assert.equal(m.battle.cast,'instant');
 assert.equal(m.battle.tp,12);
 assert.equal(m.battle.uses,8);
 const a=make('a1','a',1,500,m),other=make('b1','b',2,500,null);
 const state={terrain,activeKey:a.key,phase:'action',units:[a,other]};
 const action={moveId:id,targetKey:a.key};
 const finish=(unit=a)=>{
   const r=resolveMapAction({...state,units:[unit,other]},action);
   assert.ok(r.used,r.error);
   assert.equal(r.changes.find(x=>x.key===other.key),undefined);
   return r.changes.find(x=>x.key===a.key).patch;
 };
 const result=finish();
 assert.equal(result.hp,800,'250 MAG × 1.20 × 100 combined Faith');
 assert.equal(result.tp,88);
 assert.equal(result.uses[id],1);
 assert.equal(result.maxHp,undefined);
 assert.equal(finish(make('a1','a',1,500,m,97)).hp,1082);
 assert.equal(finish(make('a1','a',1,500,m,50,500)).hp,1100);
 assert.equal(finish(make('a1','a',1,4990,m)).hp,5000);
 assert.equal(finish({...a,status:{curse:{turns:1}}}).hp,500);
 assert.equal(resolveMapAction(state,{...action,targetKey:other.key}).used,false);
 assert.equal(a.tp,100);
}
console.log('Both Saintly Healing records use MAG and Faith, cap recovery, obey Curse, spend TP/use once, and reject other targets.');
