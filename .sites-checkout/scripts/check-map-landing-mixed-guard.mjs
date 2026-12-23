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
const {resolveMapAction,previewMapAction,effectiveReport}=await import(url((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
 .replace("'./battle-calculators.js'",JSON.stringify(healing)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const {finishFacing,applyActionResult,advanceBattle,effectiveAgi}=await import(url((await asset(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1]))
 .replace("'./turn-calculator.js'",JSON.stringify(turns))));
const id='SK_FF15_IGNS_M_3';
const report=(await(await get('/party-formation?unit=UN_FF15_P_IGNS&mode=4&view=damage-inputs&battle=map&coverage=components')).json()).attacker;
const move=report.mapMoves.find(m=>m.id===id);
assert.ok(move&&!move.battle.unsupported,JSON.stringify(move?.battle??report.mapMoves.map(m=>m.id)));
assert.deepEqual([move.battle.tp,move.battle.uses,move.battle.effectsFullyModeled],[36,3,false]);
const terrain=Array.from({length:63},(_,i)=>({x:i%9,y:Math.floor(i/9),z:0}));
for(const [x,y] of [[4,4],[3,1]])terrain.find(t=>t.x===x&&t.y===y).z=2;
const units=[['a','a',1,3],['old','a',1,2],['near','a',5,3],['diag','a',5,4],['height','a',4,4,2],['foe','b',4,2]]
 .map(([key,side,x,y,z=0])=>({key,label:key,side,x,y,z,hp:4000,maxHp:4000,ap:100,maxAp:100,tp:100,maxTp:100,
  ct:key==='a'?100:60,agi:120,move:3,jump:2,facing:'east',turns:0,status:{},
  report:{...report,stats:{...report.stats,atk:800,mag:600,luk:300,avd:40},basicStats:{atk:400,mag:300,luk:200,spd:90},moves:report.mapMoves}}));
const board={terrain,units,activeKey:'a',phase:'action',sides:['a','b'],log:[],casting:[],statusTouched:[],evocation:{a:0,b:0},tick:5};
const cmd={moveId:id,tile:{x:4,y:3}};
for(const pos of [{x:5,y:3},{x:3,y:1},{x:8,y:5}]){
 const stop=resolveMapAction(board,{...cmd,tile:pos});assert.equal(stop.used,false);assert.deepEqual(stop.changes,[]);
}
const denied=resolveMapAction({...board,units:units.map(u=>u.key==='a'?{...u,status:{barrier:{scope:'magical',reduction:30,hits:2}}}:u)},cmd);
assert.equal(denied.used,false);assert.match(denied.error,/Replacing an active caster barrier/);assert.deepEqual(denied.changes,[]);
const preview=previewMapAction(board,cmd);
assert.deepEqual(preview.targets.map(t=>t.key).sort(),['a','near']);
const out=resolveMapAction(board,cmd);assert.ok(out.used,out.error);
assert.deepEqual([out.relocation.x,out.relocation.y,out.relocation.z],[4,3,0]);
const result=applyActionResult(board,out),f=k=>result.units.find(u=>u.key===k);
assert.deepEqual([f('a').tp,f('a').uses[id]],[64,1]);
assert.deepEqual(f('a').status.barrier,{scope:'all',hits:2,reduction:100});
assert.equal(f('near').status.barrier,undefined);
assert.deepEqual(['luk','avd'].map(k=>f('a').status['map-stat:'+k].delta),[80,60]);
assert.deepEqual(['atk','mag','spd'].map(k=>f('near').status['map-stat:'+k].delta),[80,60,18]);
for(const k of ['atk','mag','spd'])assert.equal(f('a').status['map-stat:'+k],undefined);
for(const k of ['old','diag','height','foe'])assert.deepEqual(f(k).status,{});
let t=result;for(let i=1;i<=3;i++){
 for(const key of ['a','near'])t=finishFacing({...t,activeKey:key,phase:'facing',turnStartCt:100,statusTouched:[]},'east');
 const status=k=>t.units.find(u=>u.key===k).status;
 assert.equal(status('a')['map-stat:luk']?.turns,Math.max(0,2-i)||undefined);
 assert.equal(status('near')['map-stat:spd']?.turns,Math.max(0,3-i)||undefined);
 assert.equal(status('a').barrier.hits,2,'time does not spend a hit-limited barrier');
}
const solo=resolveMapAction({...board,units:units.filter(u=>u.key==='a'||u.key==='foe')},cmd);
assert.ok(solo.used,solo.error);
console.log('Tactician’s Call: exact landing, distinct ally/caster packets, three/two-turn timers, two-hit caster barrier, and uncertain overlap held.');
