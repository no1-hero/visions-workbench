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

const u=(key,side,x,m)=>({key,side,x,y:2,z:0,hp:600,maxHp:1000,ct:50,tp:100,maxTp:100,ap:40,maxAp:100,
 status:{},report:{stats:{hp:1000,fai:97,atk:1000,crt:15,'reaction-block':0},basicStats:{atk:1000},moves:m?[m]:[]}});
const patch=(r,k)=>r.changes.find(x=>x.key===k)?.patch;
for(const id of ['SK_LW_DRG_M_3','SK_LW_DRG_M_3_INIT','SK_LW_EC_DRG_C_02B','SK_LW_EC_DRG_C_08B','SK_LW_EC_DRG_C_10B']){
 const m=compile(id),b=m.battle;
 assert.equal(b.effectsFullyModeled,false,id);
 assert.ok(b.unmodeledEffects.includes('Reaction Block during counter resolution'));
 assert.deepEqual(b.effectsPlan.filter(r=>r.gate==='protect').map(r=>[r.effect.key,r.effect.amount]).sort(),
  [['crt',25],['reaction-block',100]]);
 const a=u('a','a',2,m),other=u('other','a',3),enemy=u('enemy','b',4);
 const board={units:[a,other,enemy],terrain,activeKey:a.key,phase:'action',casting:[]};
 const cast=resolveMapAction(board,{moveId:id,targetKey:'a'});
 assert.ok(cast.used,id+': '+cast.error);
 assert.equal(patch(cast,'a').tp,100-b.tp);
 assert.equal(patch(cast,'a').uses[id],1);
 assert.equal(patch(cast,'other'),undefined);
 assert.equal(patch(cast,'enemy'),undefined);
 const protectedUnit={...a,...patch(cast,'a')},s=effectiveReport(protectedUnit,board).stats;
 assert.equal(protectedUnit.status.protect.rate,25);
 assert.equal(s.crt,40);
 assert.equal(s['reaction-block'],100);
 assert.ok(s.atk>1000);
 const lost={...protectedUnit,status:Object.fromEntries(Object.entries(protectedUnit.status).filter(([k])=>k!=='protect'))};
 const unprotected=effectiveReport(lost,board).stats;
 assert.equal(unprotected.crt,15);
 assert.equal(unprotected['reaction-block'],0);
 assert.equal(unprotected.atk,s.atk);
}
console.log('Five Dragoon linked variants: Protect gates +25 critical rate and +100 Reaction Block data while ordinary ATK persists independently.');
