import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const w=(await import(url(await readFile('dist/server/index.js')))).default;
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=p=>w.fetch(new Request('https://workshop.test'+p),{DB});
const asset=async p=>(await get('/'+p)).text();
const calc=url(await asset('damage-calc.map-parity-v4.js'));
const commons=url(await asset('calculator-inputs.js'));
const healing=url((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(commons)));
const turns=url((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(commons)));
const build=await readFile('worker/build.mjs','utf8');
const {resolveMapAction,previewMapAction,resolvePendingMapCast,effectiveReport}=await import(url((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
 .replace("'./battle-calculators.js'",JSON.stringify(healing)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const {createTurnState,applyActionResult,finishFacing,advanceBattle}=await import(url((await asset(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1]))
 .replace("'./turn-calculator.js'",JSON.stringify(turns))));
const response=await get('/party-formation?unit=UN_FF10_P_ARON&subjob=JB_LW_BEA_ICE&mode=4&view=damage-inputs&battle=map');
const {attacker}=await response.json();
const skill=attacker.mapMoves.find(m=>m.name==='Iron Body Stance');
assert.equal(skill.id,'SK_LW_BEA_S_2');
assert.equal(skill.battle.effectsFullyModeled,true);
const terrain=Array.from({length:16},(_,i)=>({x:i%4,y:Math.floor(i/4),z:0}));
const make=(key,side,x,hp=5000)=>({key,side,x,y:1,hp,maxHp:5000,ap:20,maxAp:100,tp:100,maxTp:100,
 ct:100,agi:60,move:3,jump:2,facing:'east',report:{...attacker,moves:attacker.mapMoves}});
const start=()=>({...createTurnState({terrain,units:[make('auron','a',1,3500),make('opponent','b',2)]}),
 phase:'action',activeKey:'auron',turnStartCt:100});
const unit=(state,key='auron')=>state.units.find(u=>u.key===key);
const begin=state=>advanceBattle({...state,phase:'advance',units:state.units.map(x=>({...x,ct:x.key==='auron'?100:0}))});
const base=start();
assert.equal(resolveMapAction(base,{moveId:skill.id,targetKey:'opponent'}).used,false);
const cap=resolveMapAction(base,{moveId:skill.id,targetKey:'auron'});
assert.equal(cap.used,true,cap.error);
const applied=applyActionResult(base,cap);
assert.equal(unit(applied).maxHp,6000);
assert.equal(unit(applied).hp,4500);
assert.equal(unit(applied).tp,80);
assert.equal(unit(applied).uses[skill.id],1);
assert.equal(unit(applied,'opponent').maxHp,5000);
const {snapshotStudyState,restoreStudyState}=await import(url(await readFile('worker/map-turn-study.js')));
const saved=snapshotStudyState({...applied,units:applied.units.map(row=>row.key==='auron'?{...row,hp:5800}:row)});
const loaded=restoreStudyState(base,saved);
assert.equal(unit(loaded).maxHp,6000);
assert.equal(unit(loaded).hp,5800);
assert.throws(()=>restoreStudyState(base,{...saved,units:saved.units.map(row=>row.key==='auron'?{...row,status:{}}:row)}),/no longer matches/);

assert.equal(effectiveReport(unit(applied)).stats.def,(attacker.stats.def??0)+15);
const next=begin(finishFacing(applied,'east'));
const forcedAction={...next,phase:'action'};
const recast=resolveMapAction(forcedAction,{moveId:skill.id,targetKey:'auron'});
const refreshed=applyActionResult(forcedAction,recast);
assert.equal(unit(refreshed).maxHp,6000);
assert.equal(unit(refreshed).hp,4500);
assert.equal(unit(refreshed).status['map-max-hp'].turns,3);
for(const hp of [4500,5800]){
 let clock=finishFacing({...refreshed,units:refreshed.units.map(row=>row.key==='auron'?{...row,hp}:row)},'east');
 for(let i=1;i<=3;i++){
  const turn=begin(clock);
  assert.equal(unit(turn).maxHp,6000);
  clock=finishFacing({...turn,phase:'facing'},'east');
  assert.equal(unit(clock).maxHp,i<3?6000:5000);
  assert.equal(unit(clock).hp,i<3?hp:Math.min(5000,hp));
 }
}
const doomed=begin({...applied,units:applied.units.map(row=>row.key==='auron'?{...row,status:{...row.status,doom:{turns:1},reraise:{rate:25}}}:row)});
assert.equal(unit(doomed).maxHp,5000);
assert.equal(unit(doomed).hp,1250);
assert.equal(unit(doomed).status['map-max-hp'],undefined);
console.log('Max HP: Iron Body Stance archive, TP and uses, recipient, exact heal, non-stacking refresh, expiry clamp and Doom/Reraise tested.');
const tidus=(await (await get('/party-formation?unit=UN_FF10_P_TIDU&subjob=JB_LW_PLD_WATER&mode=4&view=damage-inputs&battle=map')).json()).attacker;
const circle={...createTurnState({terrain,units:[
 {...make('tidus','a',1,3500),report:{...tidus,moves:tidus.mapMoves}},
 make('ally','a',2,4500),
 {...make('far','a',3,4500),y:3},
 {...make('enemy','b',0,4500),y:1}
]}),phase:'action',activeKey:'tidus',turnStartCt:100};
const area=resolveMapAction(circle,{moveId:'SK_LW_PLD_S_2',targetKey:'tidus'});
assert.equal(area.used,true,area.error);
const afterCircle=applyActionResult(circle,area);
for(const [key,hp,cap] of [['tidus',4500,6000],['ally',5500,6000],['far',4500,5000],['enemy',4500,5000]]){
 assert.equal(unit(afterCircle,key).hp,hp,key);
 assert.equal(unit(afterCircle,key).maxHp,cap,key);
}
assert.equal(unit(afterCircle,'tidus').tp,80);
console.log('Divine Grace: affects caster and nearby allies; excludes enemies and allies outside the area.');
const viga=(await (await get('/party-formation?unit=UN_LW_P_BIGA&mode=4&view=damage-inputs&battle=map')).json()).attacker;
const jealousy=viga?.mapMoves.find(m=>m.id==='SK_LW_BIGA_S_4');
assert.ok(jealousy,'Viga has Unfailing Jealousy in the archive');
assert.equal(jealousy.battle.effectsFullyModeled,false,'the ability enhancement is still unmodeled');
const jealousyBoard={...start(),units:start().units.map(row=>row.key==='auron'?{...row,report:{...viga,moves:viga.mapMoves}}:row)};
const jealous=resolveMapAction(jealousyBoard,{moveId:jealousy.id,targetKey:'auron'});
assert.ok(jealous.used,jealous.error);
const jealousState=applyActionResult(jealousyBoard,jealous);
const jealousyHp=jealousy.battle.effects.find(row=>row.status==='map-max-hp').percent;
assert.equal(unit(jealousState).hp,3500+50*jealousyHp);
assert.equal(unit(jealousState).maxHp,5000+50*jealousyHp);
assert.equal(unit(jealousState).tp,100-jealousy.battle.tp);
console.log('Unfailing Jealousy: the shared Max HP and heal execute without marking the linked enhancement complete.');
const cmdReport=async id=>(await (await get('/party-formation?unit='+id+'&mode=4&view=damage-inputs&battle=map')).json()).attacker;
const [lameiga,oldoa,ayaka,perrene]=await Promise.all(['UN_LW_P_LMIG','UN_LW_P_ORDR_01','UN_LW_P_AYKA','UN_LW_P_PRNE'].map(cmdReport));
const reportWithMoves=report=>({...report,moves:report.mapMoves});
const command=(report,id)=>report.mapMoves.find(m=>m.id===id);
const steelpaw=command(lameiga,'SK_LW_EC_BEA_C_03C_B');
const steelState={...start(),units:start().units.map(u=>u.key==='auron'?{...u,hp:3000,report:reportWithMoves(lameiga)}:u)};
const steelResult=resolveMapAction(steelState,{moveId:steelpaw.id,targetKey:'auron'});
assert.equal(steelResult.used,true,steelResult.error);
const steel=applyActionResult(steelState,steelResult);
assert.deepEqual([unit(steel).hp,unit(steel).maxHp,unit(steel).status['map-max-hp'].turns,unit(steel).tp,unit(steel).uses[steelpaw.id]],
  [5000,7000,4,80,1]);
assert.equal(steelpaw.battle.effectsFullyModeled,false,'the duration-based ability change is not covered by Max HP');
assert.equal(unit(steel,'opponent').maxHp,5000);
console.log('Steelpaw Stance uses the confirmed 3,000/5,000 → 5,000/7,000 result, not a cap-only grant.');

const virtue=command(oldoa,'SK_LW_ORDR_01_S_3');
assert.equal(virtue.battle.effectsFullyModeled,true);
const virtueState={...circle,units:circle.units.map(u=>u.key==='tidus'?{...u,report:reportWithMoves(oldoa)}:u.key==='ally'?{...u,hp:2500,maxHp:4000}:u)};
const virtueResult=resolveMapAction(virtueState,{moveId:virtue.id,targetKey:'tidus'});
assert.equal(virtueResult.used,true,virtueResult.error);
const virtued=applyActionResult(virtueState,virtueResult);
assert.deepEqual([unit(virtued,'tidus').hp,unit(virtued,'tidus').maxHp,unit(virtued,'ally').hp,unit(virtued,'ally').maxHp],
  [4750,6250,3500,5000]);
assert.equal(unit(virtued,'enemy').maxHp,5000);
assert.equal(unit(virtued,'far').maxHp,5000);
assert.equal(effectiveReport(unit(virtued,'ally')).stats.eic,(effectiveReport(unit(virtueState,'ally')).stats.eic??0)+25);
assert.equal(effectiveReport(unit(virtued,'ally')).stats.ewi,(effectiveReport(unit(virtueState,'ally')).stats.ewi??0)+25);
assert.equal(unit(virtued,'tidus').tp,68);
console.log("Virtue's Blessing uses each legal ally's own HP cap at impact, plus the two archived elemental resistances.");

const angel=command(ayaka,'SK_LB_LW_AYKA_C');
assert.equal(angel.battle.effectsFullyModeled,true);
const angelState={...circle,units:circle.units.map(u=>u.key==='tidus'?{...u,ap:90,report:reportWithMoves(ayaka)}:u.key==='ally'?
  {...u,hp:100,status:{stop:{turns:2}}}:u.key==='far'?{...u,x:3,y:3,status:{stop:{turns:2}}}:u)};
const angelResult=resolveMapAction(angelState,{moveId:angel.id,targetKey:'ally'});
assert.equal(angelResult.used,true,angelResult.error);
const graced=applyActionResult(angelState,angelResult), healed=angelResult.outcomes.find(r=>r.key==='ally'&&r.healed>0)?.healed;
assert.ok(healed>0);
assert.equal(unit(graced,'ally').hp,100+healed+1000,'the actual heal and Max HP gain are distinct');
assert.equal(unit(graced,'ally').maxHp,6000);
assert.equal(unit(graced,'ally').status.stop,undefined);
assert.equal(unit(graced,'ally').status['map-stat:cst']?.delta,25);
assert.equal(unit(graced,'ally').status['map-stat:uar']?.delta,25);
assert.equal(unit(graced,'far').status.stop.turns,2);
assert.equal(unit(graced,'enemy').maxHp,5000);
assert.equal(unit(graced,'tidus').ap,21);

const briar=await cmdReport('UN_LW_P_HLNA_03');
const briarId='SK_LW_HLNA_03_S_1';
const stopChance=state=>{
  const candidate={...state,activeKey:'enemy',phase:'action',units:state.units.map(u=>u.key==='enemy'?
    {...u,ap:90,tp:100,report:{...reportWithMoves(briar),stats:{...briar.stats,fai:50}}}:u.key==='ally'?
    {...u,report:{...u.report,stats:{...u.report.stats,cst:0,fai:50}}}:u)};
  return previewMapAction(candidate,{moveId:briarId,targetKey:'ally'}).targets.find(t=>t.key==='ally')?.statusChances?.find(t=>t.key==='cst')?.chance;
};
assert.ok(stopChance(angelState)>0);
assert.equal(stopChance(graced),Math.max(0,stopChance(angelState)-25));
console.log('Angelic Grace keeps healing, Stop removal, Stop Res and Max HP gain separate on legal allies.');

const punishment=command(perrene,'SK_LB_LW_PRNE_B');
assert.equal(punishment.battle.effectsFullyModeled,true);
const puniState={...start(),units:start().units.map(u=>u.key==='auron'?{...u,ap:90,report:reportWithMoves(perrene)}:u)};
const missedPunishment=resolveMapAction(puniState,{moveId:punishment.id,targetKey:'opponent',hitOutcome:'miss'});
assert.equal(missedPunishment.used,true,missedPunishment.error);
const punished=applyActionResult(puniState,missedPunishment);
assert.deepEqual([unit(punished).hp,unit(punished).maxHp,unit(punished).status.haste,unit(punished).status['map-stat:healing-power']?.delta], [5500,7000,3,25]);
assert.equal(unit(punished,'opponent').hp,5000);
assert.equal(unit(punished).ap,57);
console.log('Motherly Punishment still applies independent caster HP/Haste and pre-damage Healing Power on a miss.');

const minwu=await cmdReport('UN_LW_P_MINU');
const teachings=command(minwu,'SK_LW_SCR_M_2_MINU');
assert.equal(teachings.battle.effectsFullyModeled,true);
const minwuState={...circle,units:circle.units.map(u=>u.key==='tidus'?{...u,report:reportWithMoves(minwu)}:u)};
const booked=resolveMapAction(minwuState,{moveId:teachings.id,targetKey:'ally'});
assert.equal(booked.used,true,booked.error);
assert.ok(booked.cast);
const paid=applyActionResult(minwuState,booked);
assert.deepEqual([unit(paid,'tidus').tp,unit(paid,'ally').maxHp],[70,5000]);
const teachingsImpact=resolvePendingMapCast(paid,booked.cast);
assert.equal(teachingsImpact.used,true,teachingsImpact.error??teachingsImpact.fizzle);
const minwuPatch=teachingsImpact.changes.find(row=>row.key==='tidus')?.patch;
const allyPatch=teachingsImpact.changes.find(row=>row.key==='ally')?.patch;
assert.deepEqual([allyPatch.hp,allyPatch.maxHp,allyPatch.status['map-max-hp'].turns],[6500,7000,4]);
assert.equal(minwuPatch.tp,undefined,'the queued cast reserved payment once');
assert.ok(minwuPatch.status.courage);
assert.equal(teachingsImpact.changes.find(row=>row.key==='enemy'),undefined);
console.log('Minwu reserves cost once and grants the new cap only at the queued cast impact, with distinct caster Courage.');
