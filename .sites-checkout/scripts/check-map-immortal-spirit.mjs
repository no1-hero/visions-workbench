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

const stat={hp:3000,fai:97,cpa:0,ccf:0,def:0,mnd:0};
const u=(key,side,x,m,extra={})=>({key,side,x,y:2,z:0,hp:3000,maxHp:3000,ct:100,tp:100,maxTp:100,
 ap:40,maxAp:100,agi:10,move:3,jump:2,facing:'east',status:{},report:{stats:stat,moves:m?[m]:[]},...extra});
const patch=(r,k)=>r.changes.find(x=>x.key===k)?.patch;
const bind=compile('SK_LW_ASS_S_2'),confuse=compile('SK_LW_MMC_S_3');
bind.statuses=[{id:bind.record.effectIds.target[0],name:'Paralysis',key:'cpa',rate:25,turns:3}];
confuse.statuses=[{id:confuse.record.effectIds.target[0],name:'Confusion',key:'ccf',rate:25,turns:3}];
for(const id of ['SK_LW_PLD_M_2','SK_LW_PLD_M_2_SUB']){
 const m=compile(id);
 assert.equal(m.battle.effectsFullyModeled,false);
 assert.equal(m.battle.effectsPlan.filter(r=>r.effect?.status==='linked-ailment-immunity').length,2);
 const owner=u('owner','a',2,m),other=u('other','b',3,bind);
 const state={units:[owner,other],terrain,activeKey:'owner',phase:'action',casting:[]};
 const spirit=resolveMapAction(state,{moveId:id,targetKey:'owner'});
 assert.ok(spirit.used,spirit.error);
 assert.equal(patch(spirit,'owner').tp,71);
 assert.equal(patch(spirit,'owner').uses[id],1);
 const protectedUnit={...owner,...patch(spirit,'owner')};
 assert.equal(protectedUnit.status.courage.source,m.name);
 assert.equal(Object.entries(protectedUnit.status).filter(([key,row])=>key.startsWith('map-immunity:')&&row.requiresStatus==='courage').length,2);
 for(const hostile of [bind,confuse]){
  const caster={...other,report:{...other.report,moves:[hostile]}};
  const ownAim=hostile===confuse;
  const battle={...state,units:[protectedUnit,caster],activeKey:'other'};
  const aim={moveId:hostile.id,targetKey:ownAim?'other':'owner'};
  const preview=previewMapAction(battle,aim);
  assert.equal(preview.targets.find(t=>t.key==='owner').manualStatus.chance,0);
  assert.equal(resolveMapAction(battle,{...aim,statusOutcomes:{owner:'landed'}}).used,false);
  const withoutCourage={...protectedUnit,status:Object.fromEntries(Object.entries(protectedUnit.status).filter(([key])=>key!=='courage'))};
  assert.equal(previewMapAction({...battle,units:[withoutCourage,caster]},aim).targets.find(t=>t.key==='owner').manualStatus.chance,48);
 }
 const already={...owner,status:{courage:{source:'Different Courage'}}};
 const noRetrofit=resolveMapAction({...state,units:[already,other]},{moveId:id,targetKey:'owner'});
 assert.ok(noRetrofit.used,noRetrofit.error);
 assert.ok(!Object.keys(patch(noRetrofit,'owner').status??{}).some(k=>k.startsWith('map-immunity:')));
}
console.log('Immortal Spirit grants one Courage and two active-only immunities; no retroactive graft onto another Courage grant.');
