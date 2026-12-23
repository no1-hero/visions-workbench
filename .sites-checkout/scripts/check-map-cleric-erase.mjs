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
const debuff={'map-stat:def':{turns:3,delta:-20},haste:3},u=(key,side,x,y,m,status=debuff)=>({key,side,x,y,z:0,
 hp:1000,maxHp:1000,ct:50,status,tp:100,maxTp:100,ap:40,maxAp:100,report:{stats:{fai:97},moves:m?[m]:[]}});
const patch=(r,k)=>r.changes.find(x=>x.key===k)?.patch;
for(const id of ['SK_LW_CLR_S_5','SK_LW_CLR_S_5_SUB']){
 const m=compile(id);
 assert.equal(m.battle.effectsFullyModeled,true,id);
 assert.equal(m.battle.followLockedArea,true);
 const a=u('a','a',1,1,m,{}),b=u('b','a',3,1), old=u('old','b',3,2), fresh=u('new','b',5,2);
 const board={units:[a,b,old,fresh],terrain,activeKey:a.key,phase:'action',casting:[]};
 const prepared=prepareMapCast(board,{moveId:id,targetKey:b.key});
 assert.ok(prepared.used,prepared.error);
 assert.equal(patch(prepared,'a').tp,82);
 assert.equal(patch(prepared,'a').uses[id],1);
 const moved={...board,units:[{...a,...patch(prepared,'a')},{...b,x:5},old,fresh]};
 const preview=mapPendingCastFootprint(moved,prepared.cast);
 assert.deepEqual(preview.targets.map(r=>r.key).sort(),['b','new']);
 const r=resolvePendingMapCast(moved,prepared.cast);
 assert.ok(r.used&&!r.fizzle,r.error??r.log.join(' '));
 assert.deepEqual(patch(r,'b').status,{haste:3});
 assert.deepEqual(patch(r,'new').status,{haste:3});
 assert.equal(patch(r,'old'),undefined);
 assert.equal(patch(r,'a').ct,90);
 assert.equal(patch(r,'a').tp,undefined);
 const fixed=prepareMapCast(board,{moveId:id,tile:{x:3,y:1}});
 assert.ok(fixed.used,fixed.error);
 const result=resolvePendingMapCast(moved,fixed.cast);
 assert.ok(result.used&&!result.fizzle,result.error??result.log.join(' '));
 assert.deepEqual(patch(result,'old').status,{haste:3});
 assert.equal(patch(result,'new'),undefined);
 assert.equal(patch(result,'a').ct,90);
}
console.log('Both Erase records cleanse the correct mixed-team footprint at release, follow a locked unit but not an explicit panel, award caster CT only, and pay once.');
