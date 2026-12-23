import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const w=(await import(url(await readFile('dist/server/index.js')))).default;
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const asset=async path=>(await w.fetch(new Request('https://workshop.test/'+path),{DB})).text();
const calc=url(await asset('damage-calc.map-parity-v4.js'));
const inputs=url(await asset('calculator-inputs.js'));
const healing=url((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(inputs)));
const build=await readFile('worker/build.mjs','utf8');
const {planMapProfileAuto,planMapConfusion,selectPracticeAutoAction,battleActionOptions,resolveMapAction,prepareMapCast,resolvePendingMapCast,previewMapAction}=await import(url((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
  .replace("'./battle-calculators.js'",JSON.stringify(healing)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const turns=url((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(inputs)));
const {applyActionResult,createTurnState,beginMapCast,reachableTiles,moveActiveUnit}=await import(url((await asset(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1]))
  .replace("'./turn-calculator.js'",JSON.stringify(turns))));
const rawProfiles=JSON.parse(await readFile('worker/map-ai-profiles.json','utf8'));
assert.equal(Object.keys(rawProfiles.units).length,368);
assert.equal(new Set(Object.values(rawProfiles.units).map(x=>x[0])).size,214);
assert.equal(Object.keys(rawProfiles.priorities).length,14);
const terrain=Array.from({length:25},(_,i)=>({x:i%5,y:(i/5)|0,z:0}));
const range={range:{shape:1,radius:3,minimum:0,height:1}};
const attack={id:'strike',name:'Strike',guaranteedHit:true,mode:'physical',formulaKnown:true,baseStat:'atk',weights:[0,0,0],hits:1,
 attackType:1,element:0,modifier:100,size:'unit',battle:{kind:'damage',targetSide:'enemy',cast:'instant',ap:7,tp:0,uses:2},targeting:range};
const heal={id:'cure',name:'Cure',battle:{kind:'heal',targetSide:'ally',cast:'instant',ap:0,tp:20,uses:2,healMaxHpPercent:30},targeting:range};
const haste={id:'haste',name:'Haste',battle:{kind:'buff',targetSide:'ally',allowSelf:false,cast:'instant',ap:0,tp:20,uses:2,effectsFullyModeled:true,
 effects:[{status:'haste',turns:3,probability:100}]},targeting:range};
const stats={hp:1000,atk:250,mag:200,ap:100,def:0,mnd:0,brv:50,fai:97,cch:0};
const piece=(key,side,x,y,hp)=>({key,side,x,y,z:0,hp,maxHp:1000,ap:100,maxAp:100,tp:100,maxTp:100,ct:100,agi:80,
 move:3,jump:2,turns:0,status:{},facing:'east',report:{stats,moves:[]}});
const sylvie=(moves,charm=true)=>({...piece('a1','a',1,1,1000),status:charm?{charm:{turns:3}}:{},
 report:{id:'UN_LW_P_SLVE',stats,moves}});
const friend=piece('a2','a',1,2,100);
const enemy=piece('b1','b',2,1,200);
const battle=(a,b=enemy,phase='action')=>({terrain,units:[a,friend,b],activeKey:a.key,phase,sides:['a','b'],log:[],casting:[],statusTouched:[]});
const compare=planMapProfileAuto(battle(sylvie([attack,heal])));
assert.deepEqual([compare.profile,compare.buffPriority,compare.debuffPriority,compare.movement,compare.side],
 ['AI_PLAYER_LW_SLVE','BUFFPRI_HEALER','DEBUFFPRI_HEALER','anchor','b']);
assert.deepEqual(compare.buffLanes,[23,22,24]);
assert.deepEqual(compare.choices.map(x=>[x.kind,x.targets]),[['damage',['a2']],['beneficial',['b1']]]);
assert.equal(compare.selected,null,'healer ranking with a possible KO must not be guessed');
const base=battle(sylvie([heal]),enemy,'move');
const cure=planMapProfileAuto(base).selected;
assert.ok(cure,'Sylvie’s confirmed anchor can act without moving');
const healed=applyActionResult(base,cure.result);
assert.equal(healed.units.find(x=>x.key==='b1').hp,500);
assert.equal(healed.units.find(x=>x.key==='a2').hp,100);
assert.equal(healed.units.find(x=>x.key==='a1').tp,80);
assert.equal(healed.units.find(x=>x.key==='a1').side,'a');
const original=planMapProfileAuto(battle(sylvie([heal],false))).selected;
assert.deepEqual(original.targets,['a2']);
const healthy=planMapProfileAuto(battle(sylvie([heal]),{...enemy,hp:1000}));
assert.equal(healthy.choices.length,0,'a full-HP heal is not a beneficial action');
const buff=planMapProfileAuto(battle(sylvie([haste]))).selected;
assert.deepEqual(buff.targets,['b1']);
assert.ok(buff.result.changes.find(r=>r.key==='b1').patch.status.haste);
const ailment={key:'charm',name:'Charm',turns:3,sourceId:'fixture-charm'};
const utility={id:'steal-heart',name:'Steal Heart',targeting:range,statuses:[{id:'fixture-charm',name:'Charm',key:'cch',rate:100,turns:3}],
 battle:{kind:'status',targetSide:'enemy',cast:'instant',ap:0,tp:20,uses:2,manualStatus:ailment,effectsFullyModeled:true,
 effectsPlan:[{op:'apply-ailment',recipient:'affected',timing:'on-resolve',ailment,linked:[]}]}};
const both=planMapProfileAuto(battle(sylvie([utility,attack])));
assert.deepEqual(both.choices.map(x=>x.choice.moveId),['strike'],'status-only offense is a fallback, never chosen over a hit');
const statusOnly=planMapProfileAuto(battle(sylvie([utility])));
assert.equal(statusOnly.selected?.choice.moveId,'steal-heart');
assert.equal(statusOnly.selected.result.changes.find(c=>c.key==='a2').patch.status.charm.turns,3);
const turnedOff={...sylvie([attack,heal],false),autoDisabledMoves:['strike']};
const offBoard=battle(turnedOff,enemy);
assert.equal(planMapProfileAuto(offBoard).selected?.choice.moveId,'cure');
assert.ok(battleActionOptions(offBoard).some(move=>move.id==='strike'&&!move.disabled));
assert.equal(resolveMapAction(offBoard,{moveId:'strike',targetKey:'b1'}).used,true,'Auto Off leaves direct manual execution available');
const charmed=battle({...sylvie([attack]),autoDisabledMoves:['strike']});
const result=planMapProfileAuto(charmed).selected;
assert.equal(result.choice.moveId,'strike','Charm ignores the Auto toggle');
assert.equal(result.choice.targetKey,'a2','Charm sees the original teammate as hostile');
assert.equal(applyActionResult(charmed,result.result).units.find(u=>u.key==='a2').hp,0);
const practice={...offBoard,activeKey:'b1',units:[turnedOff,friend,{...enemy,report:{stats,moves:[attack]}}]};
assert.equal(selectPracticeAutoAction(practice).choice.moveId,'strike');
// A reachable Hate target beats a higher-damage clean KO. A friendly
// character's Hate never constrains the hostile footprint.
const decoy={...piece('a3','a',2,2,1000),battleHate:12,report:{stats:{...stats,def:70},moves:[]}};
const hateBoard={...practice,units:[...practice.units,decoy]};
assert.equal(selectPracticeAutoAction(hateBoard).choice.targetKey,'a3');
const priority=planMapProfileAuto(hateBoard);
assert.deepEqual(priority.choices.filter(x=>x.kind==='damage').map(x=>x.targets),[['a3']]);
const unreachable={...hateBoard,units:hateBoard.units.map(x=>x.key==='a3'?{...x,x:4,y:4}:x)};
assert.notEqual(selectPracticeAutoAction(unreachable).choice.targetKey,'a3');
// The center tile need not be the Hate target if that unit is caught in the area.
const sweep={...attack,id:'sweep',name:'Sweep',size:'area',targeting:{...range,area:{shape:0,radius:1,height:1}}};
const areaBoard={...hateBoard,units:[...hateBoard.units.map(x=>x.key==='b1'?{...x,report:{stats,moves:[sweep]}}:x)]};
const areaPlan=planMapProfileAuto(areaBoard);
assert.ok(areaPlan.choices.some(x=>x.kind==='damage'&&x.choice.targetKey!=='a3'&&x.targets.includes('a3')));
assert.ok(areaPlan.choices.filter(x=>x.kind==='damage').every(x=>x.targets.includes('a3')));
const practiceOff={...practice,units:practice.units.map(u=>u.key==='b1'?{...u,autoDisabledMoves:['strike']}:u)};
assert.equal(selectPracticeAutoAction(practiceOff),null);
const {snapshotStudyState,restoreStudyState}=await import(url(await asset('map-turn-study.v15.js')));
const seed=createTurnState(offBoard);
const saved=snapshotStudyState(seed);
assert.deepEqual(restoreStudyState(seed,saved).units.find(u=>u.key==='a1').autoDisabledMoves,['strike']);
assert.throws(()=>restoreStudyState(seed,{...saved,units:saved.units.map(u=>u.key==='a1'?{...u,autoDisabledMoves:['fake-move']}:u)}),/no longer matches/);

const demon=planMapProfileAuto(battle({...sylvie([attack]),report:{...sylvie([attack]).report,id:'UN_FF9_P_ZDAN_01'}},enemy,'move'));
assert.equal(demon.profile,null);assert.equal(demon.selected,null);
console.log('Archive profile and priority IDs, Sylvie anchor, both allegiance directions, applied healing and buffs, and withheld unknown priorities.');

const basic={...attack,id:'basic',name:'Basic Attack',battle:{...attack.battle,ap:0,uses:null,normal:true}};
const setup=(status,moves=[basic,attack])=>battle({...sylvie(moves,false),status});
const targets=(board,id='basic')=>battleActionOptions(board).find(m=>m.id===id).targets.map(t=>t.key);
const berserk={turns:3,controlOrder:2};
const confusion={turns:3,controlOrder:1};
const charm={turns:3,controlOrder:3};
const berserkBoard=setup({confusion,berserk});
assert.deepEqual(targets(berserkBoard),['b1'],'newer Berserk uses original enemies only');
assert.match(battleActionOptions(berserkBoard).find(x=>x.id==='strike').reason,/Only basic attacks/);
assert.equal(planMapProfileAuto(berserkBoard).control,'berserk');
assert.equal(planMapProfileAuto(berserkBoard).selected,null,'do not invent an automatic decision');
const confusedBoard=setup({berserk,confusion:{...confusion,controlOrder:3}});
assert.deepEqual(targets(confusedBoard).sort(),['a2','b1']);
assert.equal(resolveMapAction(confusedBoard,{moveId:'basic',targetKey:'a2'}).used,true);
assert.equal(resolveMapAction(confusedBoard,{moveId:'strike',targetKey:'b1'}).used,false);
// A near ally is attackable from several panels; the distant enemy is
// reachable only after moving. Both get one slot in the roll, with no bias
// toward the target that has more valid panels or is already in range.
const shortBasic={...basic,targeting:{range:{shape:1,radius:1,minimum:1,height:1}}};
const chooser=setup({confusion},[shortBasic,attack]);
const moveBoard={...chooser,phase:'move',units:[chooser.units[0],chooser.units[1],{...enemy,x:4,y:1}]};
const projections=reachableTiles(moveBoard).map(tile=>({tile:{x:tile.x,y:tile.y},board:moveActiveUnit(moveBoard,tile.x,tile.y)}));
const raw=planMapConfusion(moveBoard,projections,.49), rolled=planMapConfusion(moveBoard,[...projections,projections[0]],.5);
assert.deepEqual(raw.candidates.map(r=>r.key),['a2','b1']);
assert.equal(raw.selected.key,'a2');
assert.ok(raw.selected.positions.some(pos=>pos.tile===null));
assert.equal(rolled.selected.key,'b1');
assert.ok(rolled.selected.positions.every(pos=>pos.tile));
assert.ok(rolled.candidates[0].positions.length>rolled.candidates[1].positions.length);
assert.deepEqual(planMapConfusion(moveBoard,projections,1).selected,null,'no hidden roll');
const from=rolled.selected.positions[0], moved=moveActiveUnit(moveBoard,from.tile.x,from.tile.y);
assert.equal(resolveMapAction(moved,{moveId:from.moveId,targetKey:'b1'}).used,true);
assert.equal(resolveMapAction(moveBoard,{moveId:from.moveId,targetKey:'b1'}).used,false);
assert.equal(planMapConfusion(berserkBoard,[],.5),null);
const nowhere={...moveBoard,phase:'action',units:[moveBoard.units[0],{...friend,x:4,y:4},{...enemy,x:4,y:1}]};
assert.deepEqual(planMapConfusion(nowhere,projections,.5),{candidates:[],selected:null,wait:true});
console.log('Confusion rolls among unique reachable targets across both teams and leaves movement ties to the player.');
const charmBoard=setup({berserk,charm});
assert.deepEqual(targets(charmBoard),['a2']);
assert.ok(previewMapAction(charmBoard,{moveId:'strike',targetKey:'a2'}).targets.length);
assert.equal(resolveMapAction(charmBoard,{moveId:'strike',targetKey:'b1'}).used,false);
assert.equal(resolveMapAction(charmBoard,{moveId:'strike',targetKey:'a2'}).used,true);
assert.deepEqual(targets(setup({berserk,charm:{...charm,turns:0}})),['b1'],'older active control returns after the newer one expires');
assert.equal(planMapProfileAuto(setup({berserk:{turns:3},charm:{turns:2}})).control,'unknown');
const refreshBoard=battle(sylvie([utility],false),{...enemy,status:{charm:{turns:2,controlOrder:1},berserk}});
const refreshed=resolveMapAction(refreshBoard,{moveId:utility.id,targetKey:'b1',statusOutcomes:{'b1:charm':'landed'}});
assert.ok(refreshed.used,refreshed.error);
assert.equal(refreshed.changes.find(row=>row.key==='b1').patch.status.charm.controlOrder,3);
assert.deepEqual(refreshed.changes.find(row=>row.key==='b1').patch.status.berserk,berserk);
const resisted=resolveMapAction(refreshBoard,{moveId:utility.id,targetKey:'b1',statusOutcomes:{'b1:charm':'resisted'}});
assert.ok(resisted.used,resisted.error);
assert.equal(resisted.changes.some(row=>row.key==='b1'&&row.patch.status),false,'resistance does not change precedence');

const castMove={...attack,id:'locked',battle:{...attack.battle,cast:'pending',castSpeed:300,followLockedUnits:true}};
const ground={...attack,id:'ground',targeting:{...range,area:{shape:1,radius:1,height:1}},
  battle:{...attack.battle,cast:'pending',castSpeed:300,tileAim:true}};
const charge=(board,action)=>{
 const state={...createTurnState(board),phase:'action',activeKey:'a1',turnStartCt:100};
 const cast=prepareMapCast(state,action);
 assert.ok(cast.used,cast.error);
 return beginMapCast(state,cast);
};
const committed=charge(setup({},[castMove]),{moveId:castMove.id,targetKey:'b1'});
const flippedAfter={...committed,units:committed.units.map(u=>u.key==='a1'?{...u,status:{charm}}:u)};
assert.deepEqual(resolvePendingMapCast(flippedAfter,flippedAfter.casting[0]).outcomes.map(x=>x.key),['b1']);
const beforeClear=charge(setup({charm},[castMove]),{moveId:castMove.id,targetKey:'a2'});
const clearedAfter={...beforeClear,units:beforeClear.units.map(u=>u.key==='a1'?{...u,status:{}}:u)};
assert.deepEqual(resolvePendingMapCast(clearedAfter,clearedAfter.casting[0]).outcomes.map(x=>x.key),['a2']);
const tileLocked=charge(setup({},[ground]),{moveId:ground.id,tile:{x:2,y:2}});
const tileFlipped={...tileLocked,units:tileLocked.units.map(u=>u.key==='a1'?{...u,status:{charm}}:u)};
const released=resolvePendingMapCast(tileFlipped,tileFlipped.casting[0]);
assert.ok(released.used&&!released.fizzle,released.error??released.log);
assert.deepEqual(released.outcomes.map(x=>x.key),['b1'],'old ground casts pick recipients using the original command allegiance');
const packed=snapshotStudyState(beforeClear);
assert.equal(restoreStudyState(beforeClear,packed).casting[0].commandSide,'b');
assert.throws(()=>restoreStudyState(beforeClear,{...packed,casting:packed.casting.map(c=>({...c,commandSide:'third'}))}),/no longer matches/);
console.log('Control precedence, valid forced basic targets, fresh Charm refresh, and cast-time allegiance through reload.');
