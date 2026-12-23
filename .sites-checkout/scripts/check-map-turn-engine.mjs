import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const data=text=>'data:text/javascript;base64,'+Buffer.from(text).toString('base64');
const source=path=>readFile(new URL('../worker/'+path,import.meta.url),'utf8');
const ctModule=data((await source('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(data(await source('calculator-inputs.js')))));
const {createTurnState,advanceBattle,reachableTiles,moveActiveUnit,applyActionResult,finishFacing,upcomingTurns,beginMapCast,activeMapCast,finishMapCast}=await import(data((await source('map-ct-gain-guard.js'))+'\n'+
  (await source('map-turn-engine.js')).replace("'./turn-calculator.js'",JSON.stringify(ctModule))));

import {simulateTurns} from '../worker/turn-calculator.js';

const tile=(x,y,z=0,blocked=false)=>({x,y,z,blocked});
const unit=(key,x,y,extra={})=>({key,label:key,side:key==='A'?'ally':'enemy',slot:1,x,y,move:3,jump:1,agi:100,
  hp:100,maxHp:100,ap:20,tp:15,...extra});
const make=(units,terrain=[tile(0,0),tile(1,0),tile(2,0)],carry=false)=>createTurnState({terrain,units,carry});
const wait=state=>finishFacing(applyActionResult(moveActiveUnit(state,null)),'east');

const terrain=[
  tile(0,0),tile(1,0,2),tile(2,0,2),tile(3,0,0,true),
  tile(0,1,1),tile(1,1,2),tile(2,1,2),tile(3,1,2),
  tile(0,2,null),tile(1,2,2),tile(2,2,2),tile(3,2,2)
];
const initial=make([unit('A',0,0),unit('B',2,1)],terrain);
let state=advanceBattle(initial);
assert.equal(state.activeKey,'A','same CT and AGI honors existing input order');
assert.equal(state.tick,10);
const heldMoveState={...state,units:state.units.map(u=>u.key==='A'?{...u,status:{...u.status,petrify:{turns:null,persistent:true}}}:u)};
assert.ok(reachableTiles(state).length>0,'same unit and board without Petrify still exposes destinations');
assert.throws(()=>moveActiveUnit(heldMoveState,0,1),/petrified unit cannot move/);
assert.deepEqual(reachableTiles(heldMoveState),[],'a preserved Petrified unit cannot advertise legal movement');
const reachable=reachableTiles(state);
assert.deepEqual(reachable.map(({x,y,distance})=>[x,y,distance]),[[0,1,1],[1,1,2],[1,0,3],[1,2,3]]);
assert.deepEqual(reachable.find(tile=>tile.x===1&&tile.y===0).path,[
  {x:0,y:0,z:0},{x:0,y:1,z:1},{x:1,y:1,z:2},{x:1,y:0,z:2}
], 'BFS respects elevation at each step, not only the landing');
assert.throws(()=>moveActiveUnit(state,2,1),/not reachable/);
assert.throws(()=>moveActiveUnit(state,0,2),/not reachable/);
assert.throws(()=>moveActiveUnit(state,3,0),/not reachable/);
state=moveActiveUnit(state,1,1);
assert.equal(state.phase,'action');
assert.equal(state.units[0].z,2);
assert.equal(state.units[0].facing,'east','facing follows the final route step');
assert.equal(initial.units[0].x,0,'previous state is unmodified');
state=applyActionResult(state,{used:true,changes:[
  {key:'A',patch:{ap:10,uses:{skill:1}}},{key:'B',patch:{hp:65,ct:85,status:{slow:1}}}
],log:['A hits B.']});
state=finishFacing(state,'north');
assert.equal(state.units[0].ct,0,'move + act spends 100');
assert.equal(state.units[0].facing,'north');
assert.equal(state.units[1].hp,65);
assert.equal(state.units[0].ap,10);
assert.deepEqual(state.units[0].uses,{skill:1});
assert.ok(state.log.includes('A hits B.'));
assert.equal(advanceBattle(state).tick,13,'CT changed by the action affects the next tick choice');

const tie=advanceBattle(make([unit('A',0,0,{agi:80,ct:84}),unit('B',2,0,{agi:81,ct:83.8})]));
assert.equal(tie.activeKey,'B','CT tie goes to higher AGI');
assert.equal(advanceBattle(wait(tie)).activeKey,'A','remaining same-tick ready unit goes without another tick');
assert.equal(advanceBattle(wait(tie)).tick,2);

const combatants=[
  {agi:150,status:'haste',start:0,spend:60},
  {agi:100,status:'slow',start:0,spend:60}
];
for(const carry of [false,true]){
  const expected=simulateTurns({combatants,carry,limit:100}).slice(0,8).map(e=>[e.tick,['A','B'][e.unit]]);
  const map=make([unit('A',0,0,{agi:150,status:{haste:true}}),unit('B',2,0,{agi:100,status:'slow'})],undefined,carry);
  assert.deepEqual(upcomingTurns(map,8).map(e=>[e.tick,e.key]),expected);
}

for(const [move,used,remaining] of [[true,false,20],[false,true,20],[false,false,40]]){
  let current=advanceBattle(make([unit('A',0,0,{ct:110}),unit('B',2,0)]));
  current=moveActiveUnit(current,move?1:null,move?0:null);
  current=finishFacing(applyActionResult(current,{used}),'west');
  assert.equal(current.units[0].ct,remaining);
}
const hasted=advanceBattle(make([unit('A',0,0,{ct:100,status:{haste:1}}),unit('B',2,0)]));
assert.equal(wait(hasted).units[0].status.haste,undefined);
const refreshed=finishFacing(applyActionResult(moveActiveUnit(hasted,null),{used:true,
  changes:[{key:'A',patch:{status:{haste:{turns:3}}}}]}),'south');
assert.equal(refreshed.units[0].status.haste.turns,3);
const attacking=moveActiveUnit(hasted,null);
assert.throws(()=>applyActionResult(attacking,{changes:[{key:'missing',patch:{hp:0}}]}),/unknown/i);
assert.throws(()=>finishFacing(applyActionResult(attacking),'diagonal'),/valid facing/);
const finished=finishFacing(applyActionResult(attacking,{used:true,changes:[{key:'B',patch:{hp:0}}]}),'east');
assert.equal(finished.phase,'finished');
assert.equal(finished.winner,'ally');
assert.deepEqual(upcomingTurns(finished),[]);
console.log('Map simulator: Workshop CT parity, carry/wait, turn order, action changes, and orthogonal BFS passed.');
const seeded={type:{key:'asl',hits:2},element:{key:'esh',hits:5}};
const chainStart=advanceBattle(make([unit('A',0,0,{ct:100,chains:seeded}),unit('B',2,0,{chains:seeded})]));
assert.equal(chainStart.units[0].chains,null,'only the active target resets at the start of its turn');
assert.deepEqual(chainStart.units[1].chains,seeded);

const caster=unit('A',0,0,{ct:100});
const opponent=unit('B',2,0,{ct:70});
const castAction=moveActiveUnit(advanceBattle(make([caster,opponent])),null);
const casting=beginMapCast(castAction,{used:true,
  cast:{name:'Fire',moveId:'fire',casterKey:'A',castSpeed:250},
  changes:[{key:'A',patch:{ap:10,uses:{fire:1}}}]});
assert.equal(casting.units[0].ap,10);
assert.equal(casting.units[1].hp,100,'No damage before charge.');
assert.equal(casting.casting[0].dueTick,4);
assert.equal(castAction.casting.length,0,'History snapshot is not mutated.');
const mid=advanceBattle(finishFacing(casting,'east'));
assert.equal(mid.activeKey,'B','Faster unit acts before pending cast.');
assert.equal(mid.tick,3);
// Stop landing cancels at application, before the due tick. A miss or resist
// never installs Stop and leaves the pending cast alone. Its CT/refresh policy
// is independent of this transaction.
const landedStop=applyActionResult(moveActiveUnit(mid,null),{used:true,
  changes:[{key:'A',patch:{status:{stop:{turns:3}}}}],outcomes:[{key:'A',hit:true}]});
assert.equal(landedStop.casting.length,0);
assert.equal(landedStop.units[0].ap,10,'a canceled cast keeps its reserved payment');
assert.ok(landedStop.log.includes('Fire canceled by Stop.'));
const resistedStop=applyActionResult(moveActiveUnit(mid,null),{used:true,outcomes:[{key:'A',hit:false}]});
assert.equal(resistedStop.casting.length,1);
assert.equal(advanceBattle(finishFacing(resistedStop,'east')).phase,'cast');
const cleansed={...landedStop,units:landedStop.units.map(row=>row.key==='A'?{...row,status:{}}:row)};
assert.ok(upcomingTurns(finishFacing(cleansed,'east'),4).every(entry=>entry.cast!=='Fire'));

const stopped=(turns=30)=>({stop:{clock:'ticks',turns,source:'Dystopia'}});
const frozenAtStart=make([unit('A',0,0,{ct:60,status:stopped()}),unit('B',1,0,{ct:100})],undefined,true);
const pokeTick={...frozenAtStart,casting:[{id:1,casterKey:'B',name:'Clock marker',dueTick:29}]};
const tick29=advanceBattle({...pokeTick,units:[pokeTick.units[0],{...pokeTick.units[1],agi:10,ct:0}]});
assert.equal(tick29.tick,29);
assert.equal(tick29.phase,'cast');
assert.equal(tick29.units[0].ct,60);
assert.equal(tick29.units[0].status.stop.turns,1);
assert.equal(frozenAtStart.units[0].status.stop.turns,30,'rewind state is immutable');
const advanced=advanceBattle(finishMapCast(tick29,{used:true}));
assert.equal(advanced.tick,34,'four ordinary CT ticks after expiry, not an immediate gain at tick 30');
assert.equal(advanced.activeKey,'A');
assert.equal(advanced.units[0].status.stop,undefined);
const bothFrozen=make([unit('A',0,0,{ct:115,status:stopped()}),unit('B',1,0,{ct:90,status:stopped(31)})],undefined,true);
const firstAfterStop=advanceBattle(bothFrozen);
assert.equal(firstAfterStop.tick,30);
assert.equal(firstAfterStop.activeKey,'A');
assert.equal(firstAfterStop.turnStartCt,115,'already-ready CT is retained until the expiry boundary');
assert.equal(firstAfterStop.units[1].ct,90);
assert.equal(firstAfterStop.units[1].status.stop.turns,1);
assert.equal(upcomingTurns(bothFrozen,1)[0].tick,30);
const tieStop={...bothFrozen,units:[bothFrozen.units[0],{...bothFrozen.units[1],status:{},agi:10,ct:0}],casting:[{id:9,casterKey:'B',name:'Tie',dueTick:30}]};
assert.equal(advanceBattle(tieStop).phase,'cast','a cast due at expiry still wins the normal tie');
const imported={...bothFrozen,casting:[{id:10,casterKey:'A',name:'Old Fire',dueTick:2}]};
assert.ok(advanceBattle(imported).log.some(row=>row.includes('Old Fire cancelled')));
console.log('Stop clock: no accrual or turns while stopped, expiry ties, every unit stopped, and rewind consistency.');

const beforeImpact=advanceBattle(wait(mid));
assert.equal(beforeImpact.phase,'cast');
assert.equal(activeMapCast(beforeImpact).moveId,'fire');
assert.equal(beforeImpact.tick,4);
const afterImpact=finishMapCast(beforeImpact,{used:true,changes:[{key:'B',patch:{hp:64}}]});
assert.equal(afterImpact.units[0].ap,10);
assert.equal(afterImpact.units[0].turns,1,'Impact is not a second regular turn.');
assert.equal(afterImpact.units[1].hp,64);
assert.equal(afterImpact.casting.length,0);
const equalTick=advanceBattle(finishFacing(beginMapCast(castAction,{used:true,cast:{name:'Fire',casterKey:'A',castSpeed:360}}),'east'));
assert.equal(equalTick.tick,3);
assert.equal(equalTick.phase,'cast','A cast due on the same preview tick goes before the ready unit.');
assert.ok(upcomingTurns(finishFacing(casting,'east'),4).some(entry=>entry.cast==='Fire'&&entry.tick===4));
console.log('Map charge queue: independent cast ticks, interleaved turns, exact costs and immutable rewind snapshots.');

const speedBuff=make([unit('A',0,0,{agi:50,status:{'map-stat:spd':{turns:1,delta:100}}}),unit('B',2,0,{agi:100})]);
const speedy=advanceBattle(speedBuff);
assert.equal(speedy.activeKey,'A','AGI buff is included in turn accrual');
const endedSpeed=wait(speedy);
assert.equal(endedSpeed.units.find(u=>u.key==='A').status['map-stat:spd'],undefined,'AGI expires after recipient turn');


const opening=advanceBattle(make([unit('A',0,0,{ct:100}),unit('B',2,0)]));
const actFirst=applyActionResult(opening,{used:true,log:['A used an action.']});
assert.equal(actFirst.phase,'move');
assert.equal(actFirst.tick,opening.tick);
assert.ok(reachableTiles(actFirst).length);
assert.throws(()=>applyActionResult(actFirst,{used:true}),/another action/);
const both=finishFacing(moveActiveUnit(actFirst,1,0),'east');
assert.equal(both.units[0].ct,0,'action then move spends 100 CT');
assert.equal(both.units[0].x,1);
const onlyAction=finishFacing(moveActiveUnit(actFirst,null),'south');
assert.equal(onlyAction.units[0].ct,20,'action alone spends 80 CT');
const withoutEither=finishFacing(applyActionResult(opening),'south');
assert.equal(withoutEither.units[0].ct,40,'waiting immediately spends 60 CT');
const finishingHit=applyActionResult(opening,{used:true,changes:[{key:'B',patch:{hp:0}}]});
assert.equal(finishingHit.phase,'facing','winning action does not require a move');
assert.equal(finishFacing(finishingHit,'south').winner,'ally');
console.log('Either-order turns: act then move, action only, immediate wait, one-action limit and winning blow passed.');

// Report AGI at each predicted turn, not from the unmodified unit or the UI's current snapshot.
const speedFixture=advanceBattle(make([
  unit('A',0,0,{status:{'map-stat:spd':{turns:1,delta:25},'map-stat:spd:down':{turns:1,delta:-5}}}),
  unit('B',2,0)
]));
assert.equal(speedFixture.activeKey,'A');
assert.deepEqual(upcomingTurns(speedFixture,5).filter(row=>row.key==='A').slice(0,2).map(row=>[row.tick,row.agi]),[[9,120],[15,100]]);

// Selecting the cast shows the same scheduled tick as confirming it, without
// spending AP, touching history, or inserting a real queue entry.
const previewActor=advanceBattle(make([unit('A',0,0,{ct:100,status:{haste:1}}),unit('B',2,0,{ct:100})]));
const draftCast={used:true,cast:{castSpeed:200,casterKey:'A',name:'Draft Cura'},changes:[{key:'A',patch:{ap:12}}]};
const savedState=JSON.stringify(previewActor);
const proposed=upcomingTurns(previewActor,8,{proposedCast:draftCast});
const planned=proposed.find(row=>row.proposed);
assert.ok(planned);
assert.equal(planned.cast,'Draft Cura');
assert.equal(planned.tick,previewActor.tick+Math.ceil(1000/200));
assert.deepEqual(proposed[0].expires,['haste']);
assert.equal(proposed[1].key,'B','same-tick enemy acts before the selected spell resolves');
const committed=upcomingTurns(beginMapCast(previewActor,draftCast),8).find(row=>row.cast==='Draft Cura');
assert.equal(committed.tick,planned.tick);
assert.equal(committed.proposed,undefined);
assert.equal(JSON.stringify(previewActor),savedState);
assert.equal(previewActor.units[0].ap,20);
assert.equal(previewActor.casting.length,0);
console.log('Action Order: selected casts match confirmed timing without spending; modeled effects show projected expiry.');

const defaultOverflow=advanceBattle(createTurnState({terrain:[tile(0,0),tile(1,0),tile(2,0)],units:[unit('A',0,0,{ct:107}),unit('B',2,0)]}));
assert.equal(defaultOverflow.carry,true);
const movedOverflow=moveActiveUnit(defaultOverflow,1,0);
const nextOverflow=finishFacing(applyActionResult(movedOverflow,{used:true}),'east');
assert.equal(nextOverflow.units.find(u=>u.key==='A').ct,7);
assert.equal(simulateTurns({combatants:[{agi:100,status:'normal',start:107,spend:100}],limit:0})[0].after,7);
console.log('Default CT overflow carries in both Map Browser and the CT calculator.');
