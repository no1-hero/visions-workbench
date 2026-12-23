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

const roster=(key,side,x,y,brv,m)=>({key,side,x,y,z:0,hp:1000,maxHp:1000,ct:100,status:{haste:3},tp:100,maxTp:100,
 ap:40,maxAp:100,report:{stats:{fai:97,...(brv===undefined?{}:{brv})},moves:m?[m]:[]}});
const patch=(r,k)=>r.changes.find(x=>x.key===k)?.patch;
for(const [id,amount] of [['SK_LW_SAM_S_3',20],['SK_LW_SAM_S_3_PSAR',20],['SK_LW_SAM_S_3_INIT',20],['SK_LW_VIK_S_3',10]]){
 const m=compile(id),area=amount===20;
 assert.equal(m.battle.effectsFullyModeled,true,id);
 assert.equal(m.battle.effectsPlan[0].amount,amount);
 const a=roster('a','a',2,2,43,m),near=roster('near','a',3,2,86),edge=roster('edge','a',2,3,95),
  far=roster('far','a',6,2,50),enemy=roster('enemy','b',1,2,60);
 const state={units:[a,near,edge,far,enemy],terrain,activeKey:a.key,phase:'action',casting:[]};
 const result=resolveMapAction(state,{moveId:id,targetKey:'a'});
 assert.ok(result.used,result.error);
 assert.equal(patch(result,'a').battleBravery,43+amount);
 assert.equal(patch(result,'a').tp,area?80:88);
 assert.equal(patch(result,'a').uses[id],1);
 assert.equal(patch(result,'near')?.battleBravery,area?100:undefined);
 assert.equal(patch(result,'edge')?.battleBravery,area?100:undefined);
 assert.equal(patch(result,'far'),undefined);
 assert.equal(patch(result,'enemy'),undefined);
 assert.equal(effectiveReport({...a,...patch(result,'a')},state).stats.brv,43+amount);
 assert.equal(a.report.stats.brv,43);
 const defaultBrv={...a,report:{...a.report,stats:{fai:97}}};
 const retry=resolveMapAction({...state,units:[defaultBrv,...state.units.slice(1)]},{moveId:id,targetKey:'a'});
 assert.ok(retry.used,retry.error);
 assert.equal(patch(retry,'a').battleBravery,100);
}
{
 const id='SK_FFT_RAMZ_S_4',steel=compile(id),a=roster('a','a',2,2,43,steel),
  ally=roster('ally','a',5,2,73),enemy=roster('enemy','b',1,2,50);
 const state={units:[a,ally,enemy],terrain,activeKey:a.key,phase:'action',casting:[]};
 assert.equal(steel.battle.effectsFullyModeled,true);
 const result=resolveMapAction(state,{moveId:id,targetKey:'ally'});
 assert.ok(result.used,result.error);
 assert.equal(patch(result,'ally').battleBravery,83);
 assert.equal(patch(result,'a').battleBravery,undefined);
 assert.equal(patch(result,'a').tp,88);
 assert.ok(!resolveMapAction(state,{moveId:id,targetKey:'enemy'}).used);
}
const roar=compile('SK_LW_DRG_M_1').model;
assert.equal(roar.effectsFullyModeled,false);
assert.deepEqual(roar.effectsPlan.map(x=>[x.op,x.amount]),[['lower-bravery',-43]]);
assert.ok(roar.unmodeledEffects.some(x=>x.includes('Faith-scaled')));
console.log('Five shared Bravery records: cast, area, allegiance, cap, default, cost, damage input and formation immutability verified.');
