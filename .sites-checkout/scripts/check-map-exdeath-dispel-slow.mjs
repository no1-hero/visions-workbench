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

const report=await member({unit:'UN_FF5_P_EXDT',subjob:'JB_FF5_EXDT',mode:'4',coverage:'components'});
const move=report.mapMoves.find(x=>x.id==='SK_FF5_EXDT_S_4');
assert.ok(move,report.mapMoves.map(x=>x.id).join(','));
assert.equal(move.battle.unsupported,undefined,JSON.stringify(move.battle));
assert.equal(move.battle.multiTargetVerified,true);
assert.equal(move.battle.effectsFullyModeled,false);
assert.match(move.battle.unmodeledEffects.join(' '),/Reflect/);
const terrain=Array.from({length:24},(_,i)=>({x:i%8,y:Math.floor(i/8),z:0}));
const stats={fai:80,csw:0,hp:4000,mnd:0,atk:900,mag:900,brv:80,luk:150,dex:150,spd:100};
const ward={'map-immunity:csw':{name:'Slow immunity',turns:2},haste:{turns:2},
  'map-stat:atk':{delta:20,turns:2},'map-stat:mag:down':{delta:-20,turns:2},
  'map-stat:physical-boost':{delta:20,turns:2},'map-stat:magic-boost':{delta:20,turns:2},
  barrier:{scope:'all',reduction:30,hits:2}};
const make=(key,side,x,y,status={})=>({key,side,x,y,z:0,hp:4000,maxHp:4000,ap:100,maxAp:100,tp:100,maxTp:100,
  ct:100,agi:85,move:3,jump:2,facing:'east',turns:0,status,report:{...report,stats,moves:[move]}});
const a=make('a','a',0,1),b=make('b','b',3,1,ward),c=make('c','b',4,1,{...ward,dispelGuard:{charges:2}}),d=make('d','a',2,1,ward);
const arena={sides:['a','b'],phase:'action',activeKey:'a',terrain,units:[a,b,c,d],log:[],casting:[],statusTouched:[],tick:1};
const command={moveId:move.id,targetKeys:['b','c']};
const forecast=previewMapAction(arena,command);
assert.deepEqual(forecast.targets.map(x=>[x.key,x.manualStatus?.chance]),[['b',40],['c',0]]);
assert.equal(resolveMapAction(arena,{...command,targetKeys:['a','c'],statusOutcomes:{b:'landed',c:'resisted'}}).used,false);
assert.equal(resolveMapAction(arena,{...command,targetKeys:['b','c','d'],statusOutcomes:{b:'landed',c:'resisted',d:'landed'}}).used,false);
assert.equal(resolveMapAction(arena,{...command,targetKeys:['b','b'],statusOutcomes:{b:'resisted'}}).used,false);
assert.equal(resolveMapAction(arena,{...command,statusOutcomes:{b:'resisted',c:'landed'}}).used,false);
const result=resolveMapAction(arena,{...command,statusOutcomes:{b:'landed',c:'resisted'}});
assert.ok(result.used,result.error);
const patch=key=>result.changes.find(x=>x.key===key)?.patch;
assert.deepEqual([patch('a').tp,patch('a').uses[move.id]],[80,1]);
for(const [key,lane] of [['map-distance-dr:physical','physical'],['map-distance-dr:magical','magical']]){
  assert.equal(patch('a').status[key].turns,3);
  assert.deepEqual(patch('a').status[key].rule,{lane,start:3,full:6,rate:6,direction:'far'});
  assert.equal(patch('b').status[key],undefined);
  assert.equal(patch('c').status[key],undefined);
}
assert.equal(patch('d'),undefined);
assert.equal(patch('b').status.slow.turns,3);
assert.equal(patch('b').status['map-stat:atk'],undefined);
assert.equal(patch('c').status['map-stat:atk'].delta,20);
assert.equal(patch('c').status.dispelGuard.charges,1);
assert.equal(patch('c').status.slow,undefined);
for(const key of ['b','c']){
  assert.equal(patch(key).status.haste,undefined);
  assert.equal(patch(key).status['map-stat:physical-boost'],undefined);
  assert.equal(patch(key).status['map-stat:magic-boost'],undefined);
  assert.deepEqual(patch(key).status.barrier,ward.barrier);
  assert.equal(patch(key).status['map-stat:mag:down'].delta,-20);
}
const solo=resolveMapAction(arena,{moveId:move.id,targetKey:'b',statusOutcomes:{b:'resisted'}});
assert.ok(solo.used,solo.error);
assert.deepEqual([solo.changes.find(x=>x.key==='a').patch.tp,solo.changes.find(x=>x.key==='a').patch.uses[move.id]],[80,1]);
assert.equal(solo.changes.find(x=>x.key==='a').patch.status['map-distance-dr:physical'].turns,3);
let spent=applyActionResult(arena,result);
for(let end=1;end<=3;end++){
  spent=finishFacing({...spent,phase:'facing',activeKey:'a',turnStartCt:100,statusTouched:[]},'east');
  const own=spent.units.find(x=>x.key==='a');
  assert.equal(own.status['map-distance-dr:physical']?.turns,end===3?undefined:3-end);
}
console.log('Back to Nothing: per-target removal and guard, independent Slow rolls, one payment, caster-only three-turn distance reduction.');
