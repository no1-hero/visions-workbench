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
const {resolveMapAction,previewMapAction,effectiveReport,prepareMapCast,resolvePendingMapCast,mapPendingCastFootprint}=await import(url((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
 .replace("'./battle-calculators.js'",JSON.stringify(healing)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const {finishFacing,applyActionResult,advanceBattle,effectiveAgi,createTurnState,beginMapCast,moveActiveUnit}=await import(url((await asset(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1]))
 .replace("'./turn-calculator.js'",JSON.stringify(turns))));




const id='SK_LW_BELS_M_1_B';
const subject=(await (await get('/party-formation?unit=UN_LW_P_BELS&mode=4&view=damage-inputs&battle=map&coverage=components')).json()).attacker;
const m=subject.mapMoves.find(x=>x.id===id);
assert.ok(m&&!m.battle.unsupported,JSON.stringify(m?.battle));
assert.deepEqual([m.battle.tp,m.battle.uses,m.battle.castSpeed,m.battle.effectsFullyModeled],[26,3,360,false]);
const terrain=Array.from({length:63},(_,i)=>({x:i%9,y:Math.floor(i/9),z:0}));
terrain.find(t=>t.x===4&&t.y===3).z=2;
terrain.find(t=>t.x===2&&t.y===3).z=3;
const units=[['caster','a',1,2],['anchor','a',4,2],['friend','a',5,2],['foe','b',4,1],['far','a',8,5],['diag','a',5,1],
 ['high','a',4,3,2],['castHigh','a',2,3,3]].map(([key,side,x,y,z=0])=>({key,side,x,y,z,hp:4000,maxHp:4000,
 ap:60,maxAp:100,tp:100,maxTp:100,ct:50,agi:120,move:3,jump:2,facing:'east',turns:0,status:{},
 report:{stats:{fai:97,ewi:10},moves:key==='caster'?[m]:[]}}));
const board={units,terrain,activeKey:'caster',phase:'action',casting:[],log:[],statusTouched:[],evocation:{a:0,b:0},sides:['a','b']};
const action={moveId:id,targetKey:'anchor'},patch=(r,key)=>r.changes?.find(v=>v.key===key)?.patch;
for(const pick of [{tile:{x:4,y:2}},{targetKey:'far'},{targetKey:'castHigh'},{targetKey:'caster'},{targetKey:'foe'}]){
 const bad=prepareMapCast(board,{moveId:id,...pick});
 assert.equal(bad.used,false);assert.deepEqual(bad.changes,[]);
}
function charged(state){
 const prep=prepareMapCast(state,action);assert.ok(prep.used,prep.error);
 assert.deepEqual([patch(prep,'caster').tp,patch(prep,'caster').uses[id],patch(prep,'caster').ct,patch(prep,'caster').status],[74,1,undefined,undefined]);
 return {cast:prep.cast,pending:{...state,units:state.units.map(u=>({...u,...patch(prep,u.key)}))}};
}
const {cast,pending}=charged(board);
assert.deepEqual(mapPendingCastFootprint(pending,cast).targets.map(x=>x.key).sort(),['anchor','friend']);
const res=resolvePendingMapCast(pending,cast);
assert.ok(res.used&&!res.fizzle,res.error??res.log.join(' '));
for(const key of ['caster','anchor','friend']){
 const s=patch(res,key).status;
 assert.deepEqual([s.haste,s['map-stat:ewi'].delta,s['map-stat:ewi'].turns],[4,20,4]);
 assert.equal(patch(res,key).ct,undefined);
}
for(const key of ['foe','diag','high','far','castHigh'])assert.equal(patch(res,key),undefined);
assert.equal(patch(res,'caster').tp,undefined);
const landed=applyActionResult(pending,res);
for(const key of ['caster','anchor','friend'])assert.equal(effectiveReport(landed.units.find(x=>x.key===key),landed).stats.ewi,30);
let t=landed;
for(let i=1;i<=4;i++){
 t=finishFacing({...t,activeKey:'anchor',phase:'facing',turnStartCt:100,statusTouched:[]},'east');
 const s=t.units.find(x=>x.key==='anchor').status;
 assert.equal(s['map-stat:ewi']?.turns,Math.max(0,4-i)||undefined);
 assert.equal(s.haste,Math.max(0,4-i)||undefined);
}
const inside=charged({...board,units:units.map(u=>u.key==='caster'?{...u,x:3}:u)});
assert.deepEqual(inside.cast.areaReleaseAim.map(x=>x.key).sort(),['anchor','caster','friend']);
const once=resolvePendingMapCast(inside.pending,inside.cast);assert.ok(once.used,once.error);
assert.equal(once.outcomes.filter(x=>x.key==='caster').flatMap(x=>x.appliedEffects).length,2,'Only two caster grants');
assert.equal(patch(once,'caster').status['map-stat:ewi'].delta,20);
const overlap=resolvePendingMapCast({...pending,units:pending.units.map(u=>u.key==='friend'?{...u,status:{haste:2}}:u)},cast);
assert.equal(overlap.used,false);assert.match(overlap.error,/Refreshing existing Haste/);assert.deepEqual(overlap.changes,[]);
const changed=resolvePendingMapCast({...pending,units:pending.units.map(u=>u.key==='friend'?{...u,x:6}:u)},cast);
assert.equal(changed.held,true);assert.deepEqual(changed.changes,[]);
const opposite=resolvePendingMapCast({...pending,units:pending.units.map(u=>u.key==='anchor'?{...u,status:{slow:{turns:2}}}:u)},cast);
assert.ok(opposite.used,opposite.error);assert.equal(patch(opposite,'anchor').status.slow,undefined);
// Check that the granted Haste actually changes turn order, using equal CT/AGI.
const hasted=landed.units.find(u=>u.key==='anchor'), foe=landed.units.find(u=>u.key==='foe');
const race=state=>advanceBattle(createTurnState({terrain,units:[{...hasted,ct:50,status:state},{...foe,ct:50}]}));
const accelerated=race(hasted.status),normal=race({});
assert.equal(accelerated.activeKey,'anchor');
assert.ok(accelerated.tick<normal.tick,[accelerated.tick,normal.tick]);
console.log('Stars of Swiftness: unit-locked ally cross plus distinct caster packet, four turns, once-only payment, no duplicate caster, and changed or overlapping Haste cases held.');
