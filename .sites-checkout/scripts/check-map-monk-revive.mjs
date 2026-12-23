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

const terrain=Array.from({length:25},(_,i)=>({x:i%5,y:Math.floor(i/5),z:0}));
const unit=(key,side,x,hp,fai,m)=>({key,side,x,y:1,z:0,hp,maxHp:5000,ct:100,status:{},tp:100,maxTp:100,ap:30,maxAp:100,
 report:{stats:{mag:100,fai,hp:5000},moves:m?[m]:[]}});
for(const id of ['SK_LW_MNK_S_5','SK_LW_MNK_S_5_SUB']){
 const m=compile(id);
 assert.equal(m.battle.kind,'revive',id);
 assert.equal(m.battle.reviveBaseRate,50);
 assert.equal(m.battle.reviveHpPercent,50);
 assert.equal(m.battle.cast,'instant');
 const a=unit('a','a',1,100,97,m), b=unit('b','a',2,0,97), e=unit('e','b',0,0,97);
 const state={units:[a,b,e],terrain,phase:'action',activeKey:a.key};
 const action={moveId:id,targetKey:b.key};
 const p=previewMapAction(state,action).targets[0];
 assert.equal(p.reviveChance,97);
 assert.equal(p.endingHp,2500);
 const miss=resolveMapAction(state,{...action,hitOutcome:'miss'});
 assert.ok(miss.used,miss.error);
 const payer=miss.changes.find(r=>r.key===a.key).patch;
 assert.equal(payer.tp,68);
 assert.equal(payer.uses[id],1);
 assert.equal(miss.changes.find(r=>r.key===b.key),undefined);
 const hit=resolveMapAction(state,{...action,hitOutcome:'hit'});
 assert.ok(hit.used,hit.error);
 assert.equal(hit.changes.find(r=>r.key===b.key).patch.hp,2500);
 assert.equal(resolveMapAction(state,{...action,targetKey:e.key,hitOutcome:'hit'}).used,false);
 const low={...state,units:[a,{...b,report:{stats:{fai:30}}},e]};
 assert.equal(previewMapAction(low,action).targets[0].reviveChance,63);
 assert.equal(a.tp,100);
}
console.log('Verified both instant Monk Revive records: chance uses both Faith stats, 50% Max HP, one TP/use, miss and KO-ally-only targeting.');
