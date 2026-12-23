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
const cure=compile('SK_LW_FINA_S_1'), wind=compile('SK_LB_FF7_AERT'), kuja=compile('SK_FF9_KUJA_S_3'), shot=compile('SK_LW_LLGA_S_5');
for(const m of [cure,wind,kuja,shot]){
  const shared=workshopHealingAction(m.record,m.record.data,effects);
  assert.equal(m.battle.effectsFullyModeled,true);
  assert.equal(m.battle.healSourceId,shared.sourceId);
  assert.equal(m.battle.healMagModifier??m.battle.healMaxHpPercent,shared.value);
}
const scion=compile('SK_FF14_GRHT_S_3');
assert.equal(scion.model?.effectsFullyModeled,true);
assert.deepEqual(scion.model.effects.map(row=>[row.key,row.amount]),[['atk',40],['mag',40]]);
for(const id of ['SK_LW_CAL_S_2','SK_FFT_RAMZ_S_2'])
  assert.equal(compile(id).model,null,id);
const terrain=[];for(let x=0;x<7;x++)for(let y=0;y<6;y++)terrain.push({x,y,z:0});
const place=(key,x,y)=>({key,side:key[0],x,y,hp:500,maxHp:5000,ap:80,maxAp:100,tp:80,maxTp:100,
  report:{stats:{mag:250,fai:97,hp:5000},moves:[]}});
const actor=place('a1',2,2);actor.report.moves=[cure,wind,kuja,shot];
const state={terrain,activeKey:'a1',phase:'action',units:[actor,place('a2',3,2),place('a3',3,3),place('b1',4,2)]};
const get=(actions,key)=>actions.changes.find(row=>row.key===key)?.patch;
assert.ok(battleActionOptions(state).find(o=>o.id===cure.id).targets.some(t=>t.key==='a1'));
assert.ok(!battleActionOptions(state).find(o=>o.id===shot.id).targets.some(t=>t.key==='a1'));
const cast=prepareMapCast(state,{moveId:cure.id,targetKey:'a2'});
assert.ok(cast.used,cast.error);
assert.equal(get(cast,'a1').tp,80-cure.battle.tp);
assert.equal(get(cast,'a2'),undefined);
const done=resolvePendingMapCast(state,cast.cast,{});
assert.ok(done.used,done.error);
assert.ok(get(done,'a2').hp>500);
assert.equal(get(done,'a1')?.tp,undefined);
const action={moveId:wind.id,targetKey:'a2'};
const forecast=previewMapAction(state,action);
const commit=resolveMapAction(state,action);
assert.ok(commit.used,commit.error);
assert.equal(get(commit,'a1').ap,80-wind.battle.ap);
for(const key of ['a2','a3']){
  const patch=get(commit,key);
  assert.equal(patch.hp,forecast.targets.find(t=>t.key===key).endingHp);
  assert.equal(patch.status['map-stat:def'].turns,3);
  assert.equal(patch.status['map-stat:def'].source,wind.name);
}
assert.equal(get(commit,'b1'),undefined);
const bird=resolveMapAction(state,{moveId:kuja.id,targetKey:'a2'});
assert.ok(bird.used,bird.error);
assert.equal(get(bird,'a1').status.haste,3);
assert.ok(get(bird,'a2').hp>500);
assert.equal(get(bird,'a2').status?.haste,undefined);
assert.equal(actor.hp,500);
const ether=compile('SK_FF5_LENA_S_4'), rinoa=compile('SK_FF8_RINA_S_3');
for(const [move,ops] of [[ether,['restore-resource']],[rinoa,['restore-hp','restore-resource']]]){
  assert.deepEqual(move.battle.effectsPlan.map(step=>step.op),ops);
  const record={...move.record,id:'UNRELATED_TEST_ID',name:'No archive name match'};
  assert.deepEqual(mapDirectEffectPlan(record,record.data,effects,move.battle).effectsPlan,move.battle.effectsPlan,
    'Dispatch is based on archive fields, not on a skill ID or name');
  assert.equal(mapDirectEffectPlan({...record,effectIds:{...record.effectIds,target:[...record.effectIds.target,'UNMAPPED_TEST_ROW']}},
    record.data,effects,move.battle),null,'Unknown effect prevents a partial commit');
}
const supportActor={...actor,report:{...actor.report,moves:[ether,rinoa]}};
const tank={...state.units[1],ap:30};
const adjacent={...state.units[2],ap:92};
const supportState={...state,units:[supportActor,tank,adjacent,state.units[3]]};
const etherChoice={moveId:ether.id,targetKey:tank.key};
const etherResult=resolveMapAction(supportState,etherChoice);
assert.ok(etherResult.used,etherResult.error);
assert.equal(get(etherResult,'a2').ap,70);
assert.equal(get(etherResult,'a3').ap,100);
assert.equal(get(etherResult,'b1'),undefined);
assert.ok(previewMapAction(supportState,etherChoice).targets.find(t=>t.key==='a2').buffEffects.includes('Restored 40 AP'));
const rinoaOpen=resolveMapAction(supportState,{moveId:rinoa.id,targetKey:tank.key});
assert.ok(rinoaOpen.used,rinoaOpen.error);
const rinoaResult=rinoaOpen.cast?resolvePendingMapCast(supportState,rinoaOpen.cast,{}):rinoaOpen;
assert.ok(rinoaResult.used,rinoaResult.error);
assert.equal(get(rinoaResult,'a2').ap,40);
assert.ok(get(rinoaResult,'a2').hp>tank.hp);
assert.equal(tank.ap,30);
const rose=compile('SK_LW_HLNA_S_2');
const roseActor={...supportActor,report:{...supportActor.report,moves:[rose]}};
const roseStage={...supportState,units:[roseActor,...supportState.units.slice(1)]};
const roseChoice={moveId:rose.id,targetKey:roseActor.key};
const roseResult=resolveMapAction(roseStage,roseChoice);
assert.ok(roseResult.used,roseResult.error);
assert.equal(get(roseResult,'a1').tp,Math.min(roseActor.maxTp,roseActor.tp-rose.battle.tp+15));
assert.ok(previewMapAction(roseStage,roseChoice).targets[0].buffEffects.includes('Restored 15 TP'));
const bad={...supportState,units:supportState.units.map(u=>u.key===tank.key?{...u,ap:null}:u)};
const refused=resolveMapAction(bad,etherChoice);
assert.equal(refused.used,false);
assert.deepEqual(refused.changes,[],'No partial resource spends or grants on failure');
const esuna=compile('SK_LW_FINA_S_3'),prime=compile('SK_LW_FINA_02_S_1'),superior=compile('SK_LW_EC_FINA_C_01B');
assert.equal(esuna.battle.effectsPlan[0].op,'clear-status');
const patient={...tank,status:{poison:3,frostbite:2,mute:true,curse:1,haste:3,reraise:true}};
const cleanser={...actor,report:{...actor.report,moves:[esuna,prime,superior]}};
const cleanseStage={...state,units:[cleanser,patient,adjacent,state.units[3]]};
function finish(stage,choice){
  const pending=resolveMapAction(stage,choice);
  assert.ok(pending.used,pending.error);
  const result=pending.cast?resolvePendingMapCast(stage,pending.cast,{}):pending;
  assert.ok(result.used&&!result.fizzle,result.error??result.log.join(' '));
  return result;
}
const esunaResult=finish(cleanseStage,{moveId:esuna.id,targetKey:patient.key});
assert.deepEqual(get(esunaResult,'a2').status,{haste:3,reraise:true},'Only Esuna bundle statuses are cleared');
assert.equal(get(esunaResult,'b1'),undefined);
const noCurse={...patient,status:{...patient.status,curse:false,stop:1}};
const primeStage={...cleanseStage,units:[cleanser,noCurse,adjacent,state.units[3]]};
const primeResult=finish(primeStage,{moveId:prime.id,targetKey:patient.key});
assert.equal(get(primeResult,'a2').status.stop,1,'Selective cleanse must not clear unlisted Stop');
assert.equal(get(primeResult,'a2').status.poison,undefined);
assert.ok(get(primeResult,'a2').hp>patient.hp);
const blockedHealing=finish(cleanseStage,{moveId:superior.id,targetKey:patient.key});
assert.equal(get(blockedHealing,'a2').hp,patient.hp,'Same-impact heal resolves before the listed Curse removal');
assert.deepEqual(get(blockedHealing,'a2').status,{haste:3,reraise:true});
assert.match(blockedHealing.log.join(' '),/Curse prevents HP recovery/);
console.log('Cleanses: standard and selective status removal, preserved buffs, HP timing, and source-independent decoding verified.');
console.log('Archive effect plans: skill ID independent, flat AP, mixed HP/AP, preview/commit, costs and atomic rejection.');
console.log('Shared archive healing: costs, charged release, area recipients, caster riders, and unsupported variants verified.');

const reraise=compile('SK_FF10_YUNA_M_1');
assert.equal(reraise.battle.cast,'pending');
assert.equal(reraise.battle.effectsFullyModeled,true);
assert.deepEqual(reraise.battle.effectsPlan[0].effect,{status:'reraise',rate:20,turns:null,probability:100,oncePerBattle:true});
const rrCaster={...actor,report:{...actor.report,moves:[reraise]}};
const rrStage={...state,units:[rrCaster,...state.units.slice(1)]};
const rrChoice={moveId:reraise.id,targetKey:'a2'};
assert.ok(!battleActionOptions(rrStage).find(row=>row.id===reraise.id).targets.some(t=>t.key==='b1'));
const rrPrepared=prepareMapCast(rrStage,rrChoice);
assert.equal(rrPrepared.used,true);
assert.equal(get(rrPrepared,'a1').tp,80-reraise.battle.tp);
assert.equal(get(rrPrepared,'a2'),undefined);
const rrImpact=resolvePendingMapCast(rrStage,rrPrepared.cast,{});
assert.equal(rrImpact.used,true,rrImpact.error);
assert.equal(get(rrImpact,'a2').status.reraise.rate,20);
assert.equal(get(rrImpact,'a2').status.reraise.oncePerBattleKey,reraise.id);
assert.equal(get(rrImpact,'b1'),undefined);
const repeat={...reraise.record,data:{...reraise.record.data,count:2}};
assert.equal(mapDirectEffectPlan(repeat,repeat.data,effects,reraise.battle),null);
console.log('Charged archive-backed Reraise spends TP once and applies on release, never to the enemy.');

const barrier=compile('SK_LW_EC_GUN_A_02');
assert.equal(barrier.battle.effectsFullyModeled,true);
assert.equal(barrier.battle.effectsPlan[0].op,'grant-barrier');
const barrierCaster={...actor,report:{...actor.report,moves:[barrier]}};
const barrierState={...state,units:[barrierCaster,...state.units.slice(1)]};
const barrierChoice={moveId:barrier.id,targetKey:'a1'};
const barrierUsed=resolveMapAction(barrierState,barrierChoice);
assert.ok(barrierUsed.used,barrierUsed.error);
assert.deepEqual(get(barrierUsed,'a1').status.barrier,{scope:'all',reduction:100,hits:1});
assert.equal(get(barrierUsed,'a2'),undefined);
assert.ok(previewMapAction(barrierState,barrierChoice).targets[0].buffEffects.some(text=>text.includes('100% damage reduction')));
const existing={...barrierState,units:[{...barrierCaster,status:{barrier:{scope:'physical',reduction:50,hits:2}}},...barrierState.units.slice(1)]};
const shared=resolveMapAction(existing,barrierChoice);
assert.ok(shared.used,shared.error);
assert.deepEqual(get(shared,'a1').status.barriers,{
  physical:{scope:'physical',reduction:50,hits:2},all:{scope:'all',reduction:100,hits:1}});
const duplicate=resolveMapAction({...existing,units:[{...barrierCaster,status:get(shared,'a1').status},...barrierState.units.slice(1)]},barrierChoice);
assert.equal(duplicate.used,false);
assert.equal(duplicate.changes.length,0);
console.log('Archive-backed self barriers coexist in distinct scopes; same-scope replacement stays guarded.');

for(const [id,scope,reduction] of [['SK_LW_BIGA_S_2','physical',70],['SK_LW_MGK_M_3_SUB','magical',70]]){
  const move=compile(id);
  assert.equal(move.battle.effectsFullyModeled,true,id);
  const caster={...actor,report:{...actor.report,moves:[move]}};
  const result=resolveMapAction({...state,units:[caster,...state.units.slice(1)]},{moveId:id,targetKey:'a1'});
  assert.ok(result.used,result.error);
  assert.deepEqual(get(result,'a1').status.barrier,{scope,reduction,hits:3});
}
console.log('Physical and magical barriers respect archive scope and max-level potency.');
