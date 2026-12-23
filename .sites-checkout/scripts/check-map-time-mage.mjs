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
const {battleActionOptions,previewMapAction,resolveMapAction,resolvePendingMapCast,resolveProjectedQuicken,prepareMapCast,mapPossibleAttacks}=await import(mod(
  (await asset(file)).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
async function member(params,map=true){
  const query=new URLSearchParams({mode:'2',view:'damage-inputs',...(map?{battle:'map'}:{}),...params});
  return (await (await get('/party-formation?'+query)).json()).attacker;
}
const ct=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const engineFile=build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1];
const makeModule=async()=>await import(mod((await asset(engineFile)).replace(
  "'./turn-calculator.js'",JSON.stringify(ct))));
const {createTurnState,applyActionResult,beginMapCast,advanceBattle,finishFacing,finishMapCast,upcomingTurns}=await makeModule();
const hope=await member({unit:'UN_FF13_P_HOPE',subjob:'JB_LW_TIM_SHINE'});
const quicken=hope.mapMoves.find(m=>m.name==='Quicken'),swap=hope.mapMoves.find(m=>m.name==='Transposition');
const terrain=Array.from({length:36},(_,i)=>({x:i%6,y:Math.floor(i/6),z:0}));
const u=(key,side,x,y,more={})=>({key,side,x,y,agi:50,move:3,jump:2,ct:0,ap:60,maxAp:100,tp:100,maxTp:100,hp:2000,maxHp:2000,facing:'east',...more});
function fixture(move){
 const s=createTurnState({terrain,units:[u('hope','a',1,1,{ct:100,report:{...hope,moves:[move]}}),u('ally','a',2,1),u('enemy','b',3,1,{agi:120})]});
 return {...s,phase:'action',activeKey:'hope',turnStartCt:100};
}
function cast(move,target){
 const state=fixture(move);
 const start=prepareMapCast(state,{moveId:move.id,targetKey:target});
 assert.equal(start.used,true,start.error);
 const reserved=beginMapCast(state,start);
 const done=finishFacing(reserved,'east'), saved=done.casting[0];
 const ready={...done,phase:'cast',activeKey:'hope',activeCastId:saved.id,tick:saved.dueTick};
 return {state,start,done,saved,ready};
}
assert.ok(quicken?.battle.quicken,JSON.stringify(quicken?.battle));
const q=cast(quicken,'ally');
assert.equal(q.done.units[0].tp,84);
const stoppedTarget={...q.ready,units:q.ready.units.map(u=>u.key==='ally'?{...u,ct:60,status:{stop:{turns:3}}}:u)};
const stoppedQuicken=resolvePendingMapCast(stoppedTarget,q.saved);
assert.equal(stoppedQuicken.used,true,stoppedQuicken.error);
assert.ok(stoppedQuicken.log.some(s=>s.includes('cannot receive Quicken while stopped')));
const afterStoppedQuicken=finishMapCast(stoppedTarget,stoppedQuicken);
assert.equal(afterStoppedQuicken.units[1].status['map-quicken'],undefined);
assert.equal(afterStoppedQuicken.units[1].ct,60);
assert.equal(afterStoppedQuicken.units[0].tp,84);

const ready={...q.ready,units:q.ready.units.map(u=>u.key==='enemy'?{...u,ct:120}:u)};
const result=resolvePendingMapCast(ready,q.saved);
assert.equal(result.used,true,result.error);
const after=finishMapCast(ready,result);
const next=advanceBattle(after);
assert.equal(next.activeKey,'ally','Quicken beats a unit already at 120 CT');
assert.equal(next.tick,ready.tick);
assert.equal(next.units[1].status['map-quicken'],undefined,'one-shot token used');
assert.equal(next.quickenTurn,true);
const projection=upcomingTurns(ready,3,{resolveProjectedCast:resolveProjectedQuicken});
assert.equal(projection[1].key,'ally');
assert.equal(projection[1].quickened,true);
assert.equal(ready.units[1].status['map-quicken'],undefined,'preview leaves battle untouched');
const active=fixture(quicken);
const activeGrant=applyActionResult(active,{used:true,changes:[{key:'hope',patch:{status:{'map-quicken':true}}}]});
assert.equal(activeGrant.activeKey,'hope');
assert.equal(activeGrant.units[0].ct,100,'Quicken does not restart or refill the current turn');
const otherReady={...activeGrant,units:activeGrant.units.map(u=>u.key==='enemy'?{...u,ct:100}:u)};
const repeat=advanceBattle(finishFacing(otherReady,'east'));
assert.equal(repeat.activeKey,'hope','active recipient takes the next turn');
assert.equal(repeat.tick,0,'does not wait a battle tick');
assert.equal(repeat.units[0].turns,1);
assert.equal(advanceBattle(finishFacing(applyActionResult({...repeat,phase:'action'},{used:true}),'east')).activeKey,'enemy','no third turn');
// VV's live-PvP Quicken example: both scheduled casts resolve before
// any unit moves; B then C then the natural 104 CT contender A. Deliberately
// give C higher AGI so a CT/AGI sort would put it ahead of B.
function sameTickQuickens(secondTarget='c',secondDelay=0){
  const board=createTurnState({terrain,carry:true,units:[
    u('hope','a',1,1,{report:{...hope,moves:[quicken]}}),
    u('second','a',1,2,{report:{...hope,moves:[quicken]}}),
    u('b','a',2,1,{agi:40,ct:20}),u('c','a',2,2,{agi:100,ct:90}),
    u('a','b',3,1,{ct:104})
  ]});
  const scheduled=(casterKey,targetKey,id,delay=0)=>{
    const start=prepareMapCast({...board,phase:'action',activeKey:casterKey,turnStartCt:100},{moveId:quicken.id,targetKey});
    assert.equal(start.used,true,start.error);
    return {...start.cast,id,dueTick:7+delay};
  };
  return {...board,tick:7,casting:[scheduled('hope','b',1),scheduled('second',secondTarget,2,secondDelay)]};
}
function releaseNext(state){
  const castPhase=advanceBattle(state);
  assert.equal(castPhase.phase,'cast');
  const result=resolvePendingMapCast(castPhase,castPhase.casting.find(row=>row.id===castPhase.activeCastId));
  assert.equal(result.used,true,result.error);
  return finishMapCast(castPhase,result);
}
function waitTurn(state){
  return finishFacing(applyActionResult({...state,phase:'action'}),'east');
}
let clock=sameTickQuickens();
const timeline=upcomingTurns(clock,5,{resolveProjectedCast:resolveProjectedQuicken});
assert.deepEqual(timeline.map(r=>r.key),['hope','second','b','c','a']);
assert.deepEqual(timeline.slice(2).map(r=>r.ct),[104,104,104]);
clock=releaseNext(clock);
assert.equal(clock.units.find(x=>x.key==='b').ct,104,'Quicken matches highest ready CT at release');
clock=releaseNext(clock);
let queued=advanceBattle(clock);
assert.equal(queued.activeKey,'b');
queued=advanceBattle(waitTurn(queued));
assert.equal(queued.activeKey,'c');
assert.equal(advanceBattle(waitTurn(queued)).activeKey,'a');

clock=sameTickQuickens('b');
clock=releaseNext(releaseNext(clock));
queued=advanceBattle(clock);
assert.equal(queued.activeKey,'b');
assert.equal(advanceBattle(waitTurn(queued)).activeKey,'a','duplicate Quicken in one tick never grants a second turn');

clock=sameTickQuickens('b',1);
clock=releaseNext(clock);
queued=advanceBattle(clock);
assert.equal(queued.activeKey,'b');
queued=advanceBattle(waitTurn(queued));
assert.equal(queued.activeKey,'a');
clock=releaseNext(waitTurn(queued));
queued=advanceBattle(clock);
assert.equal(queued.activeKey,'b','a later tick can give the same unit a fresh turn');
assert.equal(queued.tick,8);

// A natural turn on the release tick is preempted, not doubled.
function naturalVsRelease(ct,bonus=0){
  const base=fixture(quicken);
  const board={...base,units:base.units.map(unit=>unit.key==='ally'?{...unit,agi:90,ct}:
    unit.key==='hope'&&bonus?{...unit,status:{'map-stat:support-cast-time:down':{turns:2,delta:-bonus}}}:unit)};
  const pending=prepareMapCast(board,{moveId:quicken.id,targetKey:'ally'});
  assert.equal(pending.used,true,pending.error);
  return upcomingTurns(board,7,{proposedCast:pending,resolveProjectedCast:resolveProjectedQuicken})
    .filter(row=>row.cast==='Quicken'||row.key==='ally');
}
assert.deepEqual(naturalVsRelease(73).slice(0,3).map(r=>[r.cast??'turn',r.tick,!!r.quickened]),[
  ['turn',3,false],['Quicken',4,false],['turn',4,true]
]);
assert.deepEqual(naturalVsRelease(64).slice(0,2).map(r=>[r.cast??'turn',r.tick,!!r.quickened]),[
  ['Quicken',4,false],['turn',4,true]
]);
assert.deepEqual(naturalVsRelease(82,100).slice(0,3).map(r=>[r.cast??'turn',r.tick,!!r.quickened]),[
  ['turn',2,false],['Quicken',3,false],['turn',3,true]
]);

assert.ok(swap?.battle.swapPositions,JSON.stringify(swap?.battle));
for(const targetKey of ['ally','enemy']){
 const q=cast(swap,targetKey);
 const moved={...q.ready,units:q.ready.units.map(u=>u.key===targetKey?{...u,y:2}:u)};
 const result=resolvePendingMapCast(moved,q.saved);
 assert.equal(result.used,true,result.error);
 assert.deepEqual(result.swap,{targetKey});
 const after=finishMapCast(moved,result);
 const target=after.units.find(u=>u.key===targetKey),actor=after.units.find(u=>u.key==='hope');
 assert.deepEqual([actor.x,actor.y,actor.tp],[targetKey==='ally'?2:3,2,82]);
 assert.deepEqual([target.x,target.y],[1,1]);
}
console.log('Quicken queue jumps ahead, defers an active recipient, consumes once, matches turn projection, and Transposition swaps allies/enemies.');
const ellshra=await member({unit:'UN_LW_P_ELSI'});
const axis=ellshra.mapMoves.find(x=>x.name==='Annulling Axis');
assert.equal(axis?.battle?.sequence?.[0]?.name,'Time Knot');
assert.equal(axis.battle.sequence[0].recipient,'ally');
assert.deepEqual(axis.battle.sequence[0].targeting.range,{shape:1,radius:3,height:1,minimum:0});
assert.equal(axis.battle.sequence[0].targeting.area.radius,0);
assert.equal(axis.battle.effectsFullyModeled,false);
assert.equal(axis.battle.sequence[0].executable,true);
const gap=cast(swap,'enemy');
const far={...gap.ready,units:gap.ready.units.map(u=>u.key==='enemy'?{...u,x:5,y:4}:u)};
const edge=resolvePendingMapCast(far,gap.saved);
assert.equal(edge.used,true,edge.error);
assert.deepEqual(edge.swap,{targetKey:'enemy'});
const remote=finishMapCast(far,edge);
assert.deepEqual([remote.units[0].x,remote.units[0].y,remote.units[2].x,remote.units[2].y],[5,4,1,1]);

const axisBoard=fixture(axis);
const plane={...axisBoard,units:[...axisBoard.units,u('ally2','a',1,2),u('farAlly','a',5,5)]};
const aim={moveId:axis.id,targetKey:'enemy',hitOutcome:'miss'};
const collect=resolveMapAction(plane,aim);
assert.equal(collect.used,false,'Do not spend AP when the second choice is missing');
assert.deepEqual(collect.changes,[]);
assert.equal(collect.awaitingSequence.name,'Time Knot');
assert.deepEqual(collect.awaitingSequence.targets.map(x=>x.key),['ally','ally2']);
for(const key of ['hope','enemy','farAlly']){
 const wrong=resolveMapAction(plane,{...aim,sequenceTargetKey:key});
 assert.equal(wrong.used,false);
}
const both=resolveMapAction(plane,{...aim,sequenceTargetKey:'ally2'});
assert.equal(both.used,true,both.error);
assert.ok(both.outcomes.filter(x=>x.damage!=null).every(x=>x.hit===false));
assert.equal(both.changes.find(x=>x.key==='hope').patch.ap,60-axis.battle.ap);
assert.equal(both.changes.find(x=>x.key==='ally2').patch.status['map-quicken'],true);
assert.equal(both.changes.find(x=>x.key==='ally')?.patch.status?.['map-quicken'],undefined);
const afterAxis=applyActionResult(plane,both);
assert.equal(advanceBattle(finishFacing(afterAxis,'east')).activeKey,'ally2');
const casterKo={...plane,units:plane.units.map(x=>x.key==='hope'?{...x,hp:0}:x)};
const stopped=resolveMapAction(casterKo,{...aim,sequenceTargetKey:'ally2'});
assert.ok(!stopped.changes.some(x=>x.patch.status?.['map-quicken']),'KO caster must not grant Quicken');
console.log('Transposition tracks beyond range; Time Knot follows an all-miss, targets only the selected valid ally, and spends only the parent AP.');
const rikku=await member({unit:'UN_FFX2_P_RIKK'});
const curtain=rikku.mapMoves.find(r=>r.battle.sequence?.[0]?.name==='Light Curtain');
assert.equal(curtain?.battle?.sequence?.[0]?.plan?.aim,'caster-area');
const start=fixture(curtain);
const board={...start,units:[...start.units,u('farAlly','a',5,5)]};
const protect=resolveMapAction(board,{moveId:curtain.id,targetKey:'enemy',hitOutcome:'miss'});
assert.equal(protect.used,true,protect.error);
assert.equal(protect.changes.find(x=>x.key==='ally')?.patch.status?.protect?.rate,25);
assert.equal(protect.changes.find(x=>x.key==='farAlly')?.patch.status?.protect,undefined);
const lightning=await member({unit:'UN_F13L_P_LTNG'});
const failThenHeal=lightning.mapMoves.find(x=>x.battle.sequence?.[0]?.name==='Potion');
assert.equal(failThenHeal?.battle?.sequence?.[0]?.plan?.aim,'ally');
const startHeal=fixture(failThenHeal);
const boardHeal={...startHeal,units:startHeal.units.map(u=>u.key==='ally'?{...u,hp:1000}:u)};
const potion=resolveMapAction(boardHeal,{moveId:failThenHeal.id,targetKey:'enemy',hitOutcome:'miss',sequenceTargetKey:'ally'});
assert.equal(potion.used,true,potion.error);
assert.equal(potion.changes.find(x=>x.key==='ally')?.patch.hp,1600);
console.log('Light Curtain uses a separate caster-centered footprint and Potion heals a different selected unit after a miss.');
const alone={...axisBoard,units:axisBoard.units.filter(unit=>unit.key!=='ally')};
const empty=resolveMapAction(alone,aim);
assert.equal(empty.used,true,empty.error);
assert.equal(empty.awaitingSequence,undefined);
assert.equal(empty.changes.find(x=>x.key==='hope').patch.ap,60-axis.battle.ap);
assert.match(empty.log.join(' '),/Time Knot has no units in its footprint/);

const adelard=await member({unit:'UN_LW_P_ADLD'});
const sealing=adelard.mapMoves.find(x=>x.name==='Sealing Thrust');
assert.equal(sealing?.battle.sequence?.[0]?.plan?.aim,'tile',JSON.stringify(sealing?.battle.sequence));
const baseCura=fixture(sealing);
const boardCura={...baseCura,units:baseCura.units.map(x=>x.key==='ally'?{...x,hp:500}:x)};
const spell={moveId:sealing.id,targetKey:'enemy',hitOutcome:'miss'};
const collectCura=resolveMapAction(boardCura,spell);
assert.ok(collectCura.awaitingSequence?.tiles.some(x=>x.x===2&&x.y===2),'an empty panel is selectable');
const cura=resolveMapAction(boardCura,{...spell,sequenceTile:{x:2,y:2}});
assert.equal(cura.used,true,cura.error);
assert.ok(cura.changes.find(x=>x.key==='ally')?.patch.hp>500,'Cura heals the ally adjacent to the empty panel');
assert.equal(resolveMapAction(boardCura,{...spell,sequenceTile:{x:5,y:5}}).used,false);
const riesz=await member({unit:'UN_MN03_P_RIES'});
const ww=riesz.mapMoves.find(x=>x.battle.sequence?.[0]?.name==='Poto Oil');
assert.equal(ww?.battle.sequence[0].targeting.range.shape,0);
assert.equal(ww.battle.sequence[0].targeting.range.radius,2);
const rStart=fixture(ww);
const rChoose=resolveMapAction(rStart,{moveId:ww.id,targetKey:'enemy',hitOutcome:'miss'});
assert.ok(rChoose.awaitingSequence?.tiles.some(t=>t.x===1&&t.y===3));
assert.ok(!rChoose.awaitingSequence?.tiles.some(t=>t.x===2&&t.y===2));
const jayden=await member({unit:'UN_LW_P_JEDN_03'});
const stag=jayden.mapMoves.find(x=>x.battle.sequence?.[0]?.name==="Stag's Succor");
assert.equal(stag?.battle.sequence[0].plan.allowSelf,true);
const jStart=fixture(stag);
const jChoice=resolveMapAction(jStart,{moveId:stag.id,targetKey:'enemy',hitOutcome:'miss'});
assert.ok(jChoice.awaitingSequence?.targets.some(t=>t.key==='hope'));
console.log('Empty Time Knot releases its parent, Cura supports empty aim, Poto Oil uses its range-2 line, and Stag’s Succor can choose its caster.');

for(const tp of [5,0]){
 const probe={...axis,size:'unit',targeting:{...axis.targeting,area:{shape:0,radius:0,height:0}},battle:{...axis.battle,ap:tp?0:5,tp,sequence:null}};
 const room=fixture(probe);
 const state={...room,units:room.units.map(unit=>unit.key==='enemy'?{...unit,hp:1,status:{courage:{source:'Test'}},report:hope}:unit)};
 const action={moveId:probe.id,targetKey:'enemy',hitOutcome:'hit'};
 const r=resolveMapAction(state,action);
 assert.equal(r.used,true,r.error);
 const rec=r.outcomes.find(x=>x.key==='enemy'&&x.hit);
 const enemy=r.changes.find(x=>x.key==='enemy').patch;
 assert.equal(enemy.hp,1);
 if(tp){
   assert.equal(rec.damage,0);
   assert.equal(rec.survival,null);
   assert.ok(enemy.status?.courage);
   assert.match(r.log.join(' '),/TP abilities cannot directly KO/);
 }else{
   assert.equal(rec.survival,'courage');
   assert.equal(enemy.status?.courage,false);
 }
}
console.log('Direct TP damage cannot KO an enemy or consume Courage; ordinary AP damage still can.');
