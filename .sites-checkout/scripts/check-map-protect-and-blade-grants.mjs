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
for(const id of ['SK_LW_MHA_S_2_INIT','SK_LW_MHA_S_2']){
 const m=compile(id), actor=body('a','a',1,2,m), ally=body('b','a',2,2);
 const state={units:[actor,ally],terrain,activeKey:'a',phase:'action',casting:[]};
 assert.equal(m.battle.effectsFullyModeled,false,id);
 assert.ok(!m.battle.unmodeledEffects.some(x=>x.includes('Granted attack')),id);
 assert.ok(m.battle.unmodeledEffects.some(x=>x.includes('stat-down roll')),id);
 const result=resolveMapAction(state,{moveId:id,targetKey:'a'});
 assert.ok(result.used,result.error);
 const a=patch(result,'a'), unit={...actor,...a};
 assert.equal(a.tp,76); assert.equal(a.uses[id],1);
 assert.deepEqual(a.status.protect,{turns:3,rate:25,source:m.name});
 const grant=a.status['map-on-hit-ap-loss:BUFF_LW_MHA_S_2_T_EN'];
 assert.deepEqual([grant.amount,grant.turns],[20,3]);
 const three={id:'three',name:'Three',mode:'physical',formulaKnown:true,baseStat:'atk',weights:[0,0,0],hits:3,hitRate:100/3,attackType:1,element:0,modifier:100,size:'unit',
  battle:{kind:'damage',targetSide:'enemy',cast:'instant',ap:0,tp:0,uses:2},targeting:{range:{shape:1,minimum:1,radius:3,height:1}}};
 const attacker={...unit,status:{...unit.status,protect:undefined},report:{...unit.report,moves:[three],stats:{...unit.report.stats,brv:97,hit:100,dex:100,luk:100}}};
 const foe={...ally,side:'b',ap:40,report:{...ally.report,stats:{...ally.report.stats,brv:97,def:0,avd:0,dex:100,luk:100}}};
 const shot={moveId:three.id,targetKey:foe.key,hitOutcome:'hit'};
 const hit=resolveMapAction({...state,units:[attacker,foe]},shot);
 assert.ok(hit.used,hit.error);assert.equal(patch(hit,'b').ap,20,'three-hit attack takes 20 once, independent of Protect');
 assert.equal(patch(resolveMapAction({...state,units:[attacker,{...foe,ap:5}]},shot),'b').ap,0);
 assert.equal(patch(resolveMapAction({...state,units:[attacker,foe]},{...shot,hitOutcome:'miss'}),'b')?.ap,undefined);
 assert.equal(effectiveReport(unit,state).stats['def-debuff-res'],50);
 assert.equal(effectiveReport({...unit,status:{...unit.status,protect:undefined}},state).stats['def-debuff-res'],undefined);
 assert.equal(effectiveReport(unit,state).stats['debuff-res'],undefined);
 assert.equal(patch(result,'b'),undefined);
 assert.ok(!resolveMapAction(state,{moveId:id,targetKey:'b'}).used);
}
const strike={id:'strike',name:'Strike',mode:'physical',formulaKnown:true,baseStat:'atk',weights:[0,0,0],hits:1,
 attackType:1,element:0,modifier:100,size:'unit',battle:{kind:'damage',targetSide:'enemy',cast:'instant',ap:0,tp:0,uses:2},
 targeting:{range:{shape:1,minimum:1,radius:3,height:1}}};
for(const id of ['SK_LW_SWD_M_2','SK_LW_SWD_M_2_SUB','SK_LW_EC_SWD_C_01B']){
 const m=compile(id), actor=body('a','a',1,2,m), enemy=body('e','b',2,2);
 const state={units:[actor,enemy],terrain,activeKey:'a',phase:'action',casting:[]};
 assert.equal(m.battle.effectsFullyModeled,false,id);
 assert.ok(m.battle.effectsPlan.some(x=>x.effect?.status==='attack-local-weakening'),id);
 const result=resolveMapAction(state,{moveId:id,targetKey:'a'});
 assert.ok(result.used,result.error);
 const a=patch(result,'a'), unit={...actor,...a};
 assert.equal(a.tp,64); assert.equal(a.uses[id],1);
 assert.deepEqual(a.status.reraise,{rate:20,source:m.name,oncePerBattleKey:'BUFF_LW_SWD_M_2_1'});
 assert.equal(effectiveReport(unit,state).stats['def-pen'],30);
 assert.equal(unit.status['map-attack-local-weakening:BUFF_LW_SWD_M_2_2_EN'].amount,-30);
 assert.equal(effectiveReport({...unit,status:{...unit.status,reraise:undefined}},state).stats['def-pen'],undefined);
 assert.deepEqual(a.status['map-granted-debuff:BUFF_LW_SWD_M_2_3_EN']?.rows,[['atk-type-1','Slash Attack',-30,3]]);
 assert.equal(a.status['map-granted-debuff:BUFF_LW_SWD_M_2_3_EN'].turns,4);
 assert.equal(a.status['map-on-hit-seal:reraise']?.sealTurns,id.endsWith('01B')?3:undefined);
 assert.equal(effectiveReport(unit,state).stats['ap-cost-reduction'],id.endsWith('01B')?30:undefined);
 const attackActor={...unit,report:{...unit.report,moves:[strike],stats:{...unit.report.stats,brv:97,hit:100,dex:100,luk:100}}};
 const defender={...enemy,hp:2500,maxHp:2500,report:{...enemy.report,stats:{...enemy.report.stats,def:0,avd:0,dex:100,luk:100,brv:97}}};
 const hitState={...state,units:[attackActor,defender]}, hitCmd={moveId:strike.id,targetKey:'e'};
 const hit=resolveMapAction(hitState,{...hitCmd,hitOutcome:'hit'});
 assert.ok(hit.used,hit.error);
 assert.ok(Object.entries(patch(hit,'e').status).some(([key,value])=>key.startsWith('map-stat:atk-type-1:down')&&value.delta===-30&&value.turns===3));
 const resistant={...defender,status:{'map-stat:debuff-weakening':{delta:50,turns:3}}};
 const withStat={...strike,battle:{...strike.battle,postHitPowerDebuffs:[{status:'stat',key:'atk',name:'ATK',amount:-30,turns:3,probability:100}]}};
 const testWith=attacker=>resolveMapAction({...hitState,units:[{...attacker,report:{...attacker.report,moves:[withStat]}},resistant]},{...hitCmd,hitOutcome:'hit'});
 const vs=unit=>Object.entries(patch(unit,'e').status).find(([k])=>k.startsWith('map-stat:atk:down'))?.[1]?.delta;
 const active=testWith(attackActor);
 const expired=testWith({...attackActor,status:{...attackActor.status,reraise:undefined}});
 assert.ok(active.used&&expired.used,active.error??expired.error);
 assert.equal(vs(active),-24,'opening -30 weakens the active 50% reduction to 20%, before the same attack applies ATK Down');
 assert.equal(vs(expired),-15,'after Reraise is gone, the attack loses its temporary weakening lane');
 assert.equal(patch(active,'e').status['map-stat:debuff-weakening'].delta,50);
 assert.equal(patch(active,'e').status['map-stat:debuff-weakening:down'],undefined,'opening reduction never persists');

 const miss=resolveMapAction(hitState,{...hitCmd,hitOutcome:'miss'});
 assert.ok(miss.used,miss.error);
 assert.ok(!Object.keys(patch(miss,'e')?.status??{}).some(key=>key.startsWith('map-stat:atk-type-1:down')));
 assert.ok(!resolveMapAction(state,{moveId:id,targetKey:'e'}).used);
 const exhausted={...actor,survivalUses:{BUFF_LW_SWD_M_2_1:true}};
 const replay=resolveMapAction({...state,units:[exhausted,enemy]},{moveId:id,targetKey:'a'});
 assert.ok(replay.used,replay.error);
 assert.equal(patch(replay,'a').status.reraise,undefined);
 assert.equal(effectiveReport({...exhausted,...patch(replay,'a')},state).stats['def-pen'],undefined);
}
console.log('Attritional Protection and Blade Knight: exact costs, self scope, status gates, shared Reraise key and timed granted attack effects verified.');
