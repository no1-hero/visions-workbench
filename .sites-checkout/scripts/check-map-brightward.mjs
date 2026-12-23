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



const id='SK_LW_EC_CLR_C_03B';
const report=async unit=>(await (await get('/party-formation?unit='+unit+'&mode=4&view=damage-inputs&battle=map&coverage=components')).json()).attacker;
const m=(await report('UN_LW_P_KADI')).mapMoves.find(x=>x.id===id);
const another=(await report('UN_LW_P_SLVA')).mapMoves.find(x=>x.id===id);
assert.ok(m&&!m.battle.unsupported,JSON.stringify(m?.battle));
assert.ok(another&&!another.battle.unsupported,JSON.stringify(another?.battle));
for(const x of [m,another])assert.deepEqual([x.battle.tp,x.battle.uses,x.battle.castSpeed,x.battle.effectsFullyModeled],[18,4,360,false]);
const terrain=Array.from({length:63},(_,i)=>({x:i%9,y:Math.floor(i/9),z:0}));
terrain.find(t=>t.x===4&&t.y===3).z=2;
terrain.find(t=>t.x===3&&t.y===4).z=3;
const status={'map-stat:def:down':{turns:3,delta:-20},'map-stat:physical-damage-down:down':{turns:3,delta:-15},
 'map-stat:magic-taken-up':{turns:3,delta:25},'map-stat:hit':{turns:3,delta:15},poison:{turns:3,potency:5},haste:3};
const units=[['caster','a',1,2],['anchor','a',4,2],['friend','a',5,2],['foe','b',4,1],['far','b',8,5],['diag','b',5,1],
 ['high','a',4,3,2],['castHigh','a',3,4,3]].map(([key,side,x,y,z=0])=>({key,side,x,y,z,hp:4000,maxHp:4000,
 ap:60,maxAp:100,tp:100,maxTp:100,ct:50,agi:120,move:3,jump:2,facing:'east',turns:0,status,
 report:{stats:{fai:97},moves:key==='caster'?[m]:[]}}));
const board={units,terrain,activeKey:'caster',phase:'action',casting:[],log:[],statusTouched:[],evocation:{a:0,b:0},sides:['a','b']};
const action={moveId:id,targetKey:'anchor'},patch=(r,key)=>r.changes?.find(v=>v.key===key)?.patch;
for(const pick of [{tile:{x:4,y:2}},{targetKey:'far'},{targetKey:'castHigh'}]){
 const bad=prepareMapCast(board,{moveId:id,...pick});
 assert.equal(bad.used,false);assert.deepEqual(bad.changes,[]);
}
const prep=prepareMapCast(board,action);assert.ok(prep.used,prep.error);
assert.deepEqual([patch(prep,'caster').tp,patch(prep,'caster').uses[id],patch(prep,'caster').ct],[82,1,undefined]);
const pending={...board,units:units.map(u=>({...u,...patch(prep,u.key)}))};
assert.deepEqual(mapPendingCastFootprint(pending,prep.cast).targets.map(x=>x.key).sort(),['anchor','foe','friend']);
const res=resolvePendingMapCast(pending,prep.cast);
assert.ok(res.used&&!res.fizzle,res.error??res.log.join(' '));
assert.deepEqual([patch(res,'caster').ct,patch(res,'caster').tp,patch(res,'caster').uses],[90,undefined,undefined]);
for(const key of ['anchor','foe','friend']){
 const s=patch(res,key).status;
 for(const k of ['map-stat:def:down','map-stat:physical-damage-down:down','map-stat:magic-taken-up'])assert.equal(s[k],undefined);
 assert.equal(s.haste,3);assert.equal(s.poison, status.poison);assert.equal(s['map-stat:hit'],status['map-stat:hit']);
 assert.deepEqual([s['map-stat:debuff-res'].delta,s['map-stat:debuff-res'].turns],[50,3]);
 assert.equal(patch(res,key).ct,undefined);
}
for(const key of ['diag','high','far','castHigh'])assert.equal(patch(res,key),undefined);
const landed=applyActionResult(pending,res);
let t=landed;
for(let i=1;i<=3;i++){
 t=finishFacing({...t,activeKey:'anchor',phase:'facing',turnStartCt:100,statusTouched:[]},'east');
 assert.equal(t.units.find(x=>x.key==='anchor').status['map-stat:debuff-res']?.turns,Math.max(0,3-i)||undefined);
}
for(const targets of [
 pending.units.map(u=>u.key==='anchor'?{...u,y:3,z:2}:u),
 pending.units.map(u=>u.key==='friend'?{...u,x:6}:u),
 pending.units.map(u=>u.key==='caster'?{...u,status:{...u.status,sleep:{turns:1}}}:u),
]){
 const blocked=resolvePendingMapCast({...pending,units:targets},prep.cast);
 assert.ok(blocked.fizzle||blocked.held,JSON.stringify(blocked));
 assert.equal(patch(blocked,'caster')?.ct,undefined);
 for(const key of ['anchor','foe','friend'])assert.equal(patch(blocked,key),undefined);
}
// Minimum counterexample: the caster overlaps the selected unit's area.
const near={...board,units:units.map(u=>u.key==='caster'?{...u,x:3,y:2}:u)};
const nearCast=prepareMapCast(near,action);assert.ok(nearCast.used,nearCast.error);
assert.deepEqual(nearCast.cast.areaReleaseAim.map(x=>x.key).sort(),['anchor','caster','foe','friend']);
const nearResult=resolvePendingMapCast({...near,units:near.units.map(u=>({...u,...patch(nearCast,u.key)}))},nearCast.cast);
assert.ok(nearResult.used,nearResult.error);
assert.deepEqual([patch(nearResult,'caster').status['map-stat:debuff-res'].delta,patch(nearResult,'caster').ct],[50,90]);
assert.equal(patch(nearResult,'caster').status['map-stat:def:down'],undefined);
// The verified cast can be restored when the caster is its only area recipient.
const seed=createTurnState({terrain,units:[{...units[0],ct:100},units.find(u=>u.key==='far')]});
const acting=moveActiveUnit(advanceBattle(seed),null);
const selfPrep=prepareMapCast(acting,{moveId:id,targetKey:'caster'});
assert.ok(selfPrep.used,selfPrep.error);
assert.deepEqual(selfPrep.cast.areaReleaseAim.map(row=>row.key),['caster']);
const queued=beginMapCast(acting,selfPrep);
const {snapshotStudyState,restoreStudyState}=await import(url(await asset(build.match(/'\/(map-turn-study\.v\d+\.js)'/)[1])));
const cert=JSON.parse(JSON.stringify(snapshotStudyState(queued)));
const restored=restoreStudyState(seed,cert);
const selfResult=resolvePendingMapCast(restored,restored.casting[0]);
assert.equal(selfResult.used,true,selfResult.error);
assert.equal(patch(selfResult,'caster').status['map-stat:debuff-res'].delta,50);
assert.equal(patch(selfResult,'caster').ct,140);
const forged=structuredClone(cert);
forged.casting[0].areaReleaseAim.push(forged.casting[0].areaReleaseAim[0]);
assert.throws(()=>restoreStudyState(seed,forged),/checkpoint no longer matches/);
console.log('Erase [Brightward]: both archived owners, pay once, exact mixed-team cross, cleanse only the verified debuffs, timed resistance and CT only at unchanged release.');
