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
const {createTurnState,applyActionResult,beginMapCast,advanceBattle,finishFacing,finishMapCast,upcomingTurns}=await makeModule();

const report=await member({unit:'UN_FF6_P_LOCK',subjob:'JB_FF6_LOCK',mode:'4',coverage:'components'});
const move=report.mapMoves.find(x=>x.id==='SK_FF6_LOCK_S_3');
assert.ok(move,report.mapMoves.map(x=>x.id).join(','));
assert.equal(move.battle.unsupported,undefined);
assert.equal(move.battle.effectsFullyModeled,false);
const stats={fai:80,csw:0,spd:100};
const make=(key,side,x)=>({key,side,x,y:0,z:0,hp:1000,maxHp:1000,ap:100,maxAp:100,tp:100,maxTp:100,
  ct:key==='a'?100:81,agi:100,move:3,jump:2,facing:'east',turns:0,status:{},report:{...report,stats,moves:[move]}});
const terrain=Array.from({length:5},(_,x)=>({x,y:0,z:0}));
const a=make('a','a',0), b=make('b','b',2), c=make('c','b',4);
const arena={sides:['a','b'],phase:'action',activeKey:'a',terrain,units:[a,b,c],log:[],casting:[],statusTouched:[],tick:1};
const cast=(choice,changes={},targetKey='b')=>resolveMapAction({...arena,units:[a,{...b,...changes},c]},
 {moveId:move.id,targetKey,statusOutcomes:{[targetKey]:choice}});
assert.equal(previewMapAction(arena,{moveId:move.id,targetKey:'b'}).targets[0].manualStatus.chance,40);
assert.equal(cast('landed',{},'c').used,false);
assert.equal(cast('landed',{},'a').used,false);
const held=cast('resisted',{status:{stop:{turns:30,clock:'ticks'}}});
assert.equal(held.used,false);
assert.match(held.error,/active Stop/);
assert.deepEqual(held.changes,[]);
for(const outcome of ['landed','resisted']){
 const result=cast(outcome);
 assert.ok(result.used,result.error);
 const patch=k=>result.changes.find(x=>x.key===k).patch;
 assert.deepEqual([patch('a').tp,patch('a').uses[move.id]],[76,1]);
 assert.equal(patch('b').ct,40);
 assert.equal(patch('b').status?.slow?.turns,outcome==='landed'?3:undefined);
 assert.equal(patch('b').agi,undefined);
}
const immunity=cast('resisted',{status:{'map-immunity:csw':{turns:2,name:'Slow immunity'}}});
assert.ok(immunity.used);
assert.equal(immunity.changes.find(x=>x.key==='b').patch.ct,40);
console.log('Stranded: 24 TP, 81 → 40 stored CT on either Slow outcome. Slow immunity leaves the separate CT change intact; Stop overlap is held.');
