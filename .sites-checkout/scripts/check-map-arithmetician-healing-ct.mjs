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

const unit=(key,side,x,y,z,move,ct=100,status={})=>({key,side,x,y,z,hp:500,maxHp:5000,ct,status,
  tp:100,maxTp:100,ap:50,maxAp:100,report:{stats:{mag:100,fai:50,hp:5000},moves:move?[move]:[]}});
const state=(units)=>({units,activeKey:units[0].key,phase:'action',
 terrain:Array.from({length:25},(_,i)=>{
   const x=i%5,y=Math.floor(i/5),u=units.find(u=>u.x===x&&u.y===y);
   return {x,y,z:u?.z??units[0].z};
 })});
const patch=(result,key)=>result.changes.find(x=>x.key===key)?.patch;
const tryHeal=(m,z1,z2,condition,bonuses,hc=z1)=>{
 const a=unit('a','a',1,1,hc,m),b=unit('b','a',2,1,z1,null),c=unit('c','a',3,1,z2,null),enemy=unit('e','b',2,2,z1,null);
 const board=state([a,b,c,enemy]);const action={moveId:m.id,targetKey:b.key};
 const fore=previewMapAction(board,action),done=resolveMapAction(board,action);
 assert.ok(done.used,done.error);
 for(const [u,bonus] of [[b,bonuses[0]],[c,bonuses[1]]]){
   if(u===c&&!m.targeting.area.radius){assert.equal(patch(done,u.key),undefined);continue;}
   assert.equal(patch(done,u.key).hp,500+m.battle.healMagModifier+bonus,condition+' '+u.key);
   assert.equal(fore.targets.find(target=>target.key===u.key).endingHp,patch(done,u.key).hp);
 }
 assert.equal(patch(done,enemy.key),undefined);
 assert.equal(patch(done,a.key).tp,100-m.battle.tp);
 assert.equal(patch(done,a.key).uses[m.id],1);
};
for(const [id,by] of [['SK_LW_CAL_M_3_SUB',3],['SK_LW_CAL_M_3_B_SUB',2],
 ['SK_LW_EC_CAL_C_01B',3],['SK_LW_EC_CAL_C_01B_B',2]]){
 const m=compile(id);
 assert.equal(m.battle.effectsFullyModeled,true,id);
 assert.deepEqual(m.battle.effectsPlan.find(s=>s.op==='restore-hp').heightCurve,{mode:'multiple',by,bonus:90});
 tryHeal(m,by,by+1,'mixed qualifying/nonqualifying recipients',[90,0]);
 tryHeal(m,0,1,'zero height gives no bonus',[0,0]);
}
const curve=compile('SK_LW_CAL_S_2');
assert.deepEqual(curve.battle.effectsPlan[0].heightCurve,{mode:'linear',perHeight:15});
for(const height of [0,1,2,8,9])tryHeal(curve,height,height,'linear',[height*15,0],Math.max(0,height-4));
console.log('Verified archived Cure, Cura, and Curaga height healing: positive multiples, linear height 9, mixed areas, no enemies, preview and payment.');
const m=compile('SK_LW_CAL_S_5');
assert.equal(m.battle.effectsFullyModeled,true);
const actor=unit('a','a',1,1,0,m);
const ally=unit('b','a',2,1,0,null,41), enemy=unit('e','b',3,1,0,null,42.3);
const area={moveId:m.id,targetKey:ally.key};
const first=state([actor,ally,enemy]);
const fore=previewMapAction(first,area);
assert.ok(fore.targets.every(t=>t.forecastNotes.some(x=>x.includes('41.65'))));
const done=resolveMapAction(first,area);
assert.ok(done.used,done.error);
assert.equal(patch(done,ally.key).ct,41.65);
assert.equal(patch(done,enemy.key).ct,41.65);
assert.equal(patch(done,actor.key).ct,undefined);
assert.equal(patch(done,actor.key).tp,74);
assert.equal(patch(done,actor.key).uses[m.id],1);
const lower={...ally,ct:40};
const higher={...enemy,ct:80,status:{stop:{turns:30,clock:'tick'}}};
const stopped=resolveMapAction(state([actor,lower,higher]),area);
assert.ok(stopped.used,stopped.error);
assert.equal(patch(stopped,enemy.key).ct,60);
assert.equal(patch(stopped,enemy.key).status,undefined);
const protectedLow={...lower,status:{'map-ct-up-block:fixture':{requiresStatus:'haste'},haste:{turns:2}}};
const protectedHigh={...higher,status:protectedLow.status};
const guard=resolveMapAction(state([actor,protectedLow,protectedHigh]),area);
assert.ok(guard.used,guard.error);
assert.equal(patch(guard,ally.key),undefined);
assert.equal(patch(guard,enemy.key).ct,60);
const single=resolveMapAction(state([actor,ally]),area);
assert.ok(single.used,single.error);
assert.equal(patch(single,ally.key),undefined);
assert.equal(patch(single,actor.key).tp,74);
const empty=resolveMapAction(state([actor]),{moveId:m.id,tile:{x:1,y:1}});
assert.equal(empty.used,false);
assert.equal(actor.tp,100);
assert.equal(resolveMapAction(state([actor,ally,{...enemy,ct:null}]),area).used,false);
console.log('Verified archived CT Average: unrounded mean, mixed teams, stopped/CT Up-nullified recipients, one-target payment and empty rejection.');
