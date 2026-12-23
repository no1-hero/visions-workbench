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
const {battleActionOptions,previewMapAction,resolveMapAction}=await import(mod(
  (await asset(file)).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
async function member(params,map=true){
  const query=new URLSearchParams({mode:'2',view:'damage-inputs',...(map?{battle:'map'}:{}),...params});
  return (await (await get('/party-formation?'+query)).json()).attacker;
}
const {mapMoves}=await member({unit:'UN_FFT_P_MSTD'});
const shot=mapMoves.find(move=>move.name==='Leg Shot'&&move.battle?.manualStatus) ??
  mapMoves.find(move=>move.battle?.manualStatus);
assert.ok(shot?.battle?.manualStatus,JSON.stringify(mapMoves.map(m=>[m.name,m.battle?.unsupported,m.battle?.manualStatus])));
assert.equal(shot.battle.manualStatus.turns,3);
assert.equal(shot.battle.effectsFullyModeled,true);
const terrain=Array.from({length:36},(_,i)=>({x:i%6,y:Math.floor(i/6),z:0}));
const stats={hp:10000,atk:1000,mag:700,brv:97,fai:97,def:0,mnd:0,dex:200,luk:200,spd:100,hit:0,avd:0,cdm:0};
const body=(key,side,x,y)=>({key,side,x,y,z:0,hp:10000,maxHp:10000,tp:100,maxTp:100,ap:100,maxAp:100,
  facing:'west',agi:100,move:3,jump:2,turns:0,ct:100,status:{},report:{stats,moves:[shot]}});
const attacker=body('a1','a',1,1), target=body('b1','b',3,1);
const state={terrain,activeKey:'a1',phase:'action',units:[attacker,target],sides:['a','b'],statusTouched:[],log:[],tick:1,evocation:{a:0,b:0}};
const aim={moveId:shot.id,targetKey:'b1',hitOutcome:'hit'};
const expected=previewMapAction(state,aim).targets[0];
assert.ok(expected.manualStatus.chance>0);
const incomplete=resolveMapAction(state,aim);
assert.equal(incomplete.used,false);assert.deepEqual(incomplete.changes,[]);
assert.match(incomplete.error,/Choose whether Immobilize/);
const proc=resolveMapAction(state,{...aim,statusOutcomes:{b1:'landed'}});
assert.equal(proc.used,true,proc.error);
assert.equal(proc.changes.find(row=>row.key==='a1').patch.ap,100-shot.battle.ap);
assert.equal(proc.changes.find(row=>row.key==='a1').patch.uses[shot.id],1);
const hit=proc.changes.find(row=>row.key==='b1').patch;
assert.equal(hit.hp,expected.endingHp);
assert.deepEqual(hit.status.immobilize,{turns:3,source:shot.name});
const miss=resolveMapAction(state,{...aim,hitOutcome:'miss',statusOutcomes:{b1:'landed'}});
assert.equal(miss.used,true,miss.error);
assert.ok(!miss.changes.find(row=>row.key==='b1'),'Miss never applies the proc');
const resisted=resolveMapAction(state,{...aim,statusOutcomes:{b1:'resisted'}});
assert.ok(resisted.used&&!resisted.changes.find(row=>row.key==='b1').patch.status?.immobilize);
const immune={...state,units:[attacker,{...target,report:{...target.report,stats:{...stats,cdm:100}}}]};
assert.equal(previewMapAction(immune,aim).targets[0].manualStatus.chance,0);
assert.ok(resolveMapAction(immune,aim).used);
assert.equal(resolveMapAction(immune,{...aim,statusOutcomes:{b1:'landed'}}).used,false);
const existing={...state,units:[attacker,{...target,status:{immobilize:{turns:2}}}]};
assert.equal(resolveMapAction(existing,{...aim,statusOutcomes:{b1:'landed'}}).used,false);
const ko={...state,units:[attacker,{...target,hp:1}]};
assert.ok(resolveMapAction(ko,aim).used);
assert.ok(!resolveMapAction(ko,aim).changes.find(row=>row.key==='b1').patch.status?.immobilize);
const engine=build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1];
const turn=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const {applyActionResult,finishFacing,moveActiveUnit,reachableTiles}=await import(mod(
  (await asset(engine)).replace("'./turn-calculator.js'",JSON.stringify(turn))));
let next={...applyActionResult(state,proc),phase:'move',activeKey:'b1',acted:false};
assert.deepEqual(reachableTiles(next),[],'Cannot move during Immobilize');
assert.throws(()=>moveActiveUnit(next,2,2),/not reachable/);
assert.equal(moveActiveUnit(next,null).phase,'action','Can still act without moving');
assert.ok(!battleActionOptions(next).find(row=>row.id===shot.id).disabled,'Immobilize does not disable attacks');
for(let i=0;i<3;i++)next=finishFacing({...next,phase:'facing',activeKey:'b1',statusTouched:[]},'south');
assert.ok(!next.units.find(u=>u.key==='b1').status.immobilize);
assert.ok(reachableTiles({...next,phase:'move',activeKey:'b1'}).length,'Movement returns after expiry');
console.log(shot.name+': verified independent manual Immobilize, turn expiry, movement-only gating and atomic costs.');
