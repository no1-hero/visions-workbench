import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const mod=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const origin=process.env.WORKSHOP_ORIGIN??'https://workshop.test';
const worker=process.env.WORKSHOP_ORIGIN?null:(await import(mod(await readFile('dist/server/index.js')))).default;
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
async function get(path){
  const request=new Request(origin+path);
  const response=worker?await worker.fetch(request,{DB}):await fetch(request,{signal:AbortSignal.timeout(18000)});
  assert.equal(response.status,200,path);
  return response;
}
const asset=async path=>(await get('/'+path)).text();
const build=await readFile('worker/build.mjs','utf8');
const file=build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1];
const calc=mod(await asset('damage-calc.map-parity-v4.js'));
const hp=mod((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const {battleActionOptions,previewMapAction,resolveMapAction,resolvePendingMapCast,resolveProjectedQuicken,prepareMapCast,mapPossibleAttacks,effectiveReport}=await import(mod(
  (await asset(file)).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
async function member(params,map=true){
  const query=new URLSearchParams({mode:'2',view:'damage-inputs',...(map?{battle:'map'}:{}),...params});
  return (await (await get('/party-formation?'+query)).json()).attacker;
}
const ct=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const engineFile=build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1];
const makeModule=async()=>await import(mod((await asset(engineFile)).replace(
  "'./turn-calculator.js'",JSON.stringify(ct))));
const {createTurnState,applyActionResult,beginMapCast,advanceBattle,finishFacing,finishMapCast,upcomingTurns,mapCastTicks,effectiveAgi}=await makeModule();
const [rosa,vivi,edea]=await Promise.all([
 member({unit:'UN_FF4_P_ROSA',subjob:'JB_LW_BLM_ICE'}),
 member({unit:'UN_FF9_P_VIVI',subjob:'JB_LW_MSM_DARK'}),
 member({unit:'UN_FF8_P_EDEA'})]);
const terrain=Array.from({length:36},(_,i)=>({x:i%6,y:Math.floor(i/6),z:0}));
const u=(key,side,x,y,more={})=>({key,side,x,y,agi:50,move:3,jump:2,ct:0,ap:100,maxAp:100,tp:100,maxTp:100,hp:20000,maxHp:20000,facing:'east',report:vivi,...more});
function fixture(report,move){
 const s=createTurnState({terrain,units:[u('caster','a',1,1,{ct:100,report:{...report,moves:[move]}}),u('ally','a',1,2),u('enemy','b',3,1),u('enemy2','b',3,2)]});
 return {...s,phase:'action',activeKey:'caster',turnStartCt:100};
}
function cast(state,move,targetKey){
 const start=prepareMapCast(state,{moveId:move.id,targetKey});
 assert.ok(start.used,start.error);
 const pending=finishFacing(beginMapCast(state,start),'east');
 const saved=pending.casting[0];
 return [{...pending,phase:'cast',activeKey:'caster',activeCastId:saved.id,tick:saved.dueTick},saved];
}
const sleep=rosa.mapMoves.find(m=>m.name==='Sleep');
const toad=edea.mapMoves.find(m=>m.name==='Toad');
for(const [report,move,key] of [[rosa,sleep,'sleep'],[edea,toad,'toad']]){
 assert.equal(move?.battle?.manualStatus?.key,key);
 const [release,saved]=cast(fixture(report,move),move,'enemy');
 const resisted=resolvePendingMapCast(release,saved,{statusOutcomes:{enemy:'resisted'}});
 assert.ok(resisted.used,resisted.error);
 assert.equal(resisted.changes.find(x=>x.key==='enemy')?.patch.status?.[key],undefined);
 const landed=resolvePendingMapCast(release,saved,{statusOutcomes:{enemy:'landed'}});
 assert.ok(landed.used,landed.error);
 assert.equal(landed.changes.find(x=>x.key==='enemy').patch.status[key].turns,3);
}
const sleepStart=fixture(rosa,sleep);
const [sleepRelease,sleepCast]=cast(sleepStart,sleep,'enemy');
const other={...sleepCast,id:24,casterKey:'enemy',name:'Flare',dueTick:sleepCast.dueTick+5};
const both={...sleepRelease,casting:[sleepCast,other]};
const sleptWhileCasting=resolvePendingMapCast(both,sleepCast,{statusOutcomes:{enemy:'landed'}});
assert.ok(sleptWhileCasting.used,sleptWhileCasting.error);
const interrupted=finishMapCast(both,sleptWhileCasting);
assert.equal(interrupted.casting.length,0);
assert.ok(interrupted.log.some(line=>line.includes('Flare canceled by Sleep')));
const resistedCast=resolvePendingMapCast(both,sleepCast,{statusOutcomes:{enemy:'resisted'}});
assert.deepEqual(finishMapCast(both,resistedCast).casting,[other]);
const frog=fixture(edea,toad);
const frogState={...frog,units:frog.units.map(x=>x.key==='caster'?{...x,status:{toad:{turns:2}}}:x)};
assert.ok(prepareMapCast(frogState,{moveId:toad.id,targetKey:'enemy'}).used);
const frogBasic=edea.mapMoves.find(m=>m.battle?.normal);
const frogBattle={...frogState,units:frogState.units.map(x=>x.key==='caster'?{...x,report:{...edea,moves:[frogBasic,toad]},
 status:{...x.status,'map-stat:atk':{turns:2,delta:150},'map-stat:spd':{turns:2,delta:40}}}:x.key==='enemy'?{...x,x:2}:x)};
assert.equal(effectiveReport(frogBattle.units[0],frogBattle).stats.atk,edea.stats.atk);
assert.equal(effectiveReport(frogBattle.units[0],frogBattle).equipmentStats.atk,edea.equipmentStats.atk);
assert.equal(effectiveAgi(frogBattle.units[0]),frogBattle.units[0].agi);
assert.equal(battleActionOptions(frogBattle).find(m=>m.id===frogBasic.id).name,'Frog Lick');
assert.ok(resolveMapAction(frogBattle,{moveId:frogBasic.id,targetKey:'enemy',hitOutcome:'hit'}).used);
const spellcasting=vivi.mapMoves.find(m=>m.name==='Special Spellcasting');
assert.ok(spellcasting?.battle?.effects?.some(e=>e.key==='attack-cast-time'&&e.amount===-200));
const castingBuff=fixture(vivi,spellcasting);
const castingGrant=resolveMapAction(castingBuff,{moveId:spellcasting.id,targetKey:'caster'});
assert.ok(castingGrant.used,castingGrant.error);
const castingState=applyActionResult(castingBuff,castingGrant);
const flare=vivi.mapMoves.find(m=>m.name==='Flare'&&m.battle?.cast==='pending'&&!m.battle?.unsupported);
assert.ok(flare);
const ready=(move,status)=>({...fixture(vivi,move),units:fixture(vivi,move).units.map(x=>x.key==='caster'?{...x,status}:x)});
const makeCast=(move,status,key)=>prepareMapCast(ready(move,status),{moveId:move.id,targetKey:key});
const accelerated=makeCast(flare,castingState.units[0].status,'enemy');
assert.ok(accelerated.used,accelerated.error);
assert.equal(accelerated.cast.castTimeDelta,200+(vivi.battle?.castTime?.attack??0)*-1);
const unaffected=makeCast(sleep,castingState.units[0].status,'enemy');
assert.ok(unaffected.used,unaffected.error);
const supportBaseline=makeCast(sleep,{},'enemy').cast.castTimeDelta;
assert.equal(unaffected.cast.castTimeDelta,supportBaseline);
assert.equal(makeCast(sleep,{'map-stat:support-cast-time:down':{turns:2,delta:-200}},'enemy').cast.castTimeDelta,supportBaseline+200);
assert.equal(mapCastTicks(360,400),2);assert.equal(mapCastTicks(360,0),3);
const queued=beginMapCast(ready(flare,castingState.units[0].status),accelerated);
assert.equal(queued.casting[0].dueTick,mapCastTicks(flare.battle.castSpeed,accelerated.cast.castTimeDelta));
const fairy=await member({unit:'UN_LW_P_SDLX_01'});
const iris=fairy.mapMoves.find(m=>m.name==='Iris Slumber');
assert.deepEqual(iris.battle.manualAilments.map(a=>[a.name,a.turns]),[['Doom',4],['Sleep',3]]);
let irisState=fixture(fairy,iris);
irisState={...irisState,units:irisState.units.map(x=>x.key==='enemy2'?{...x,x:4,y:1}:x)};
const irisAction={moveId:iris.id,targetKey:'enemy'};
const irisPreview=previewMapAction(irisState,irisAction);
assert.deepEqual(irisPreview.targets.map(x=>x.key),['enemy','enemy2']);
assert.deepEqual(irisPreview.targets.map(x=>x.manualStatuses.map(s=>s.key)),[['doom','sleep'],['doom','sleep']]);
assert.ok(irisPreview.targets.every(x=>!x.requiresOutcome));
assert.equal(resolveMapAction(irisState,{...irisAction,statusOutcomes:{enemy:'landed'}}).used,false);
const irisLanded=resolveMapAction(irisState,{...irisAction,statusOutcomes:{
 'enemy:doom':'landed','enemy:sleep':'resisted','enemy2:doom':'resisted','enemy2:sleep':'landed'}});
assert.ok(irisLanded.used,irisLanded.error);
assert.equal(irisLanded.changes.find(x=>x.key==='caster').patch.tp,78);
assert.equal(irisLanded.changes.find(x=>x.key==='enemy').patch.status.doom.turns,4);
assert.equal(irisLanded.changes.find(x=>x.key==='enemy2').patch.status.sleep.turns,3);
assert.equal(irisLanded.changes.find(x=>x.key==='enemy2').patch.status.doom,undefined);
const doomed=(count,status={})=>({...irisState,activeKey:null,phase:'advance',units:irisState.units.map(x=>x.key==='enemy'?
 {...x,ct:101,status:{...status,doom:{turns:count}}}:{...x,ct:0})});
const turn=advanceBattle(doomed(4));
assert.equal(turn.activeKey,'enemy');assert.equal(turn.units.find(x=>x.key==='enemy').status.doom.turns,3);
const ended=finishFacing({...turn,phase:'facing'},'east');
assert.equal(ended.units.find(x=>x.key==='enemy').status.doom.turns,3,'Doom does not tick at turn end');
const doomedNoRescue=advanceBattle(doomed(1,{courage:true,barrier:{hits:2,scope:'all',reduction:30}}));
assert.equal(doomedNoRescue.units.find(x=>x.key==='enemy').hp,0);
assert.equal(doomedNoRescue.units.find(x=>x.key==='enemy').status.courage,undefined);
assert.equal(doomedNoRescue.units.find(x=>x.key==='enemy').status.barrier,undefined);
assert.notEqual(doomedNoRescue.activeKey,'enemy');
const doomedRevive=advanceBattle(doomed(1,{courage:true,reraise:{rate:25,oncePerBattleKey:'once'}}));
const revivedByDoom=doomedRevive.units.find(x=>x.key==='enemy');
assert.equal(revivedByDoom.hp,5000);assert.equal(revivedByDoom.status.courage,undefined);
assert.equal(revivedByDoom.status.reraise,false);assert.ok(revivedByDoom.survivalUses.once);
assert.equal(revivedByDoom.status.doom,undefined);
const slate=vivi.mapMoves.find(m=>m.name==='Slate Wiper');
assert.equal(slate?.battle?.criticalDispel,true);
const fresh=fixture(vivi,slate);
const sleepers={...fresh,units:fresh.units.map(x=>x.side==='b'?{...x,status:{sleep:{turns:2},haste:{turns:2},
  'map-stat:magic-boost':{delta:20,turns:2},'map-stat:mag':{delta:20,turns:2},'map-stat:mag:down':{delta:-5,turns:2},
  barrier:{reduction:25,hits:2,scope:'all'},courage:{turns:2},reraise:{turns:2,rate:25}}}:x)};
const slept=resolveMapAction(sleepers,{moveId:slate.id,targetKey:'enemy',hitOutcomes:{enemy:'critical',enemy2:'hit'}});
assert.ok(slept.used,slept.error);
const ea=slept.changes.find(x=>x.key==='enemy').patch.status;
const eb=slept.changes.find(x=>x.key==='enemy2').patch.status;
assert.equal(ea.sleep,undefined);assert.equal(eb.sleep,undefined);
assert.equal(ea.haste,undefined);assert.equal(eb.haste.turns,2);
assert.equal(ea['map-stat:magic-boost'],undefined);assert.equal(eb['map-stat:magic-boost'].turns,2);
assert.equal(ea['map-stat:mag'],undefined);assert.equal(eb['map-stat:mag'].turns,2);
assert.equal(ea['map-stat:mag:down'].turns,2);
assert.equal(ea.barrier.hits,1);assert.equal(ea.courage.turns,2);assert.equal(ea.reraise.turns,2);
const ordinaryOnly={...slate,battle:{...slate.battle,criticalRemovalRules:['dispel']}};
const boostOnly={...slate,battle:{...slate.battle,criticalRemovalRules:['magic-boost']}};
for(const [move,ordinary,boost] of [[ordinaryOnly,false,true],[boostOnly,true,false]]){
 const state={...sleepers,units:sleepers.units.map(u=>u.key==='caster'?{...u,report:{...vivi,moves:[move]}}:u)};
 const hit=resolveMapAction(state,{moveId:move.id,targetKey:'enemy',hitOutcomes:{enemy:'critical',enemy2:'hit'}});
 assert.ok(hit.used,hit.error);
 const st=hit.changes.find(x=>x.key==='enemy').patch.status;
 assert.equal(Boolean(st['map-stat:mag']),ordinary);
 assert.equal(Boolean(st['map-stat:magic-boost']),boost);
 assert.equal(st.barrier.hits,1);
}
const poison=finishFacing({...fresh,phase:'facing',units:fresh.units.map(x=>x.key==='caster'?{...x,status:{sleep:{turns:3},poison:{turns:3,potency:10}}}:x)},'east');
assert.equal(poison.units[0].hp,18000);
assert.equal(poison.units[0].status.sleep.turns,2);
const focus=vivi.mapMoves.find(m=>m.name==='Protect and Focus');
const fstate=fixture(vivi,focus);
const grant=resolveMapAction(fstate,{moveId:focus.id,targetKey:'caster'});
assert.ok(grant.used,grant.error);
const granted=applyActionResult(fstate,grant);
assert.equal(granted.units[0].status['map-on-hit-seal:reraise'].turns,4);
assert.equal(granted.units[1].status['map-on-hit-seal:barrier'].sealTurns,3);
const sealedstate={...fresh,units:fresh.units.map(x=>x.key==='caster'?{...x,status:granted.units[0].status}:x)};
for(const hitOutcomes of [{enemy:'hit',enemy2:'hit'},{enemy:'miss',enemy2:'hit'}]){
 const hit=resolveMapAction(sealedstate,{moveId:slate.id,targetKey:'enemy',hitOutcomes});
 assert.ok(hit.used,hit.error);
 for(const [key,outcome] of Object.entries(hitOutcomes)){
  const unit=hit.changes.find(x=>x.key===key);
  assert.equal(unit?.patch.status?.['map-remove-seal:reraise']?.turns,outcome==='hit'?3:undefined);
  assert.equal(unit?.patch.status?.['map-remove-seal:barrier']?.turns,outcome==='hit'?3:undefined);
 }
}
const moreSeals=Object.fromEntries(['courage','protect','shell','haste','dispel'].map(lane=>
 ['map-on-hit-seal:'+lane,{turns:3,sealTurns:2,source:'Matching archive grant'}]));
const moreState={...fresh,units:fresh.units.map(x=>x.key==='caster'?{...x,status:moreSeals}:x)};
const additional=resolveMapAction(moreState,{moveId:slate.id,targetKey:'enemy',hitOutcomes:{enemy:'miss',enemy2:'hit'}});
assert.ok(additional.used,additional.error);
for(const lane of ['courage','protect','shell','haste','dispel']){
 assert.equal(additional.changes.find(x=>x.key==='enemy')?.patch.status?.['map-remove-seal:'+lane],undefined);
 assert.equal(additional.changes.find(x=>x.key==='enemy2').patch.status['map-remove-seal:'+lane].turns,2);
}
const tp={...slate,battle:{...slate.battle,ap:0,tp:5}};
const tpState=fixture(vivi,tp);
assert.equal(previewMapAction(tpState,{moveId:tp.id,targetKey:'enemy'}).targets[0].requiresOutcome,false);
assert.ok(resolveMapAction(tpState,{moveId:tp.id,targetKey:'enemy'}).used);
assert.match(resolveMapAction(tpState,{moveId:tp.id,targetKey:'enemy',hitOutcome:'miss'}).error,/TP actions do not roll/);
console.log('Sleep/Toad use status chance, Poison does not wake Sleep, direct hits do, Slate Wiper and the Protect and Focus seal roll per target, and TP never rolls attack accuracy.');

console.log('Sleep interrupts queued casts; buff layers remain separate; Toad keeps equipped stats; Vivi modifies attack casts only.');
