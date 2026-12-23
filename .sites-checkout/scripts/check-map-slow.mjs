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
const {battleActionOptions,previewMapAction,resolveMapAction,mapPossibleAttacks}=await import(mod(
  (await asset(file)).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
async function member(params,map=true){
  const query=new URLSearchParams({mode:'2',view:'damage-inputs',...(map?{battle:'map'}:{}),...params});
  return (await (await get('/party-formation?'+query)).json()).attacker;
}
const {mapMoves}=await member({unit:'UN_FFX2_P_PAIN'});
const shot=mapMoves.find(move=>move.name==='Delay Attack');
assert.equal(shot?.battle?.manualStatus?.key,'slow');
assert.equal(shot.battle.manualStatus.turns,3);
assert.equal(shot.battle.effectsFullyModeled,true);
const terrain=Array.from({length:36},(_,i)=>({x:i%6,y:Math.floor(i/6),z:0}));
const stats={hp:10000,atk:1000,mag:700,brv:97,fai:97,def:0,mnd:0,dex:200,luk:200,spd:100,hit:0,avd:0,csw:0};
const body=(key,side,x,y)=>({key,side,x,y,z:0,hp:10000,maxHp:10000,tp:100,maxTp:100,ap:100,maxAp:100,
  facing:'west',agi:100,move:3,jump:2,turns:0,ct:100,status:{},report:{stats,moves:[shot]}});
const attacker=body('a1','a',1,1), target=body('b1','b',3,1);
const state={terrain,activeKey:'a1',phase:'action',units:[attacker,target],sides:['a','b'],statusTouched:[],log:[],tick:0,casting:[],evocation:{a:0,b:0}};
const aim={moveId:shot.id,targetKey:'b1',hitOutcome:'hit'};
const expected=previewMapAction(state,aim).targets[0];
assert.ok(expected.manualStatus.chance>0);
assert.deepEqual(resolveMapAction(state,aim).changes,[]);
const proc=resolveMapAction(state,{...aim,statusOutcomes:{b1:'landed'}});
assert.equal(proc.used,true,proc.error);
const hit=proc.changes.find(r=>r.key==='b1').patch;
assert.deepEqual(hit.status.slow,{turns:3,source:shot.name});
assert.equal(hit.hp,expected.endingHp);
assert.equal(proc.changes.find(r=>r.key==='a1').patch.ap,100-shot.battle.ap);
const resisted=resolveMapAction(state,{...aim,statusOutcomes:{b1:'resisted'}});
assert.ok(resisted.used&&!resisted.changes.find(r=>r.key==='b1').patch.status?.slow);
const miss=resolveMapAction(state,{...aim,hitOutcome:'miss',statusOutcomes:{b1:'landed'}});
assert.ok(miss.used&&!miss.changes.find(r=>r.key==='b1'));
const hasted={...state,units:[attacker,{...target,status:{haste:2}}]};
const overwrite=resolveMapAction(hasted,{...aim,statusOutcomes:{b1:'landed'}});
assert.ok(overwrite.used,overwrite.error);
assert.equal(overwrite.changes.find(r=>r.key==='b1').patch.status.haste,undefined);
assert.equal(overwrite.changes.find(r=>r.key==='b1').patch.status.slow.turns,3);
const keepHaste=resolveMapAction(hasted,{...aim,statusOutcomes:{b1:'resisted'}});
assert.ok(keepHaste.used,keepHaste.error);
assert.equal(keepHaste.changes.find(r=>r.key==='b1').patch.status.haste,2);
for(const blocked of [{...state,casting:[{casterKey:'b1'}]},
  {...state,units:[attacker,{...target,status:{slow:{turns:2}}}]}]){
  assert.ok(previewMapAction(blocked,aim).targets[0].manualStatus.blocked);
  assert.deepEqual(resolveMapAction(blocked,{...aim,statusOutcomes:{b1:'landed'}}).changes,[]);
}
const engine=build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1];
const turn=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const {applyActionResult,finishFacing,advanceBattle}=await import(mod(
  (await asset(engine)).replace("'./turn-calculator.js'",JSON.stringify(turn))));
let next=applyActionResult(state,proc);
const start={...next,phase:'advance',activeKey:null,units:next.units.map(u=>({...u,ct:0}))};
const after=advanceBattle(start);
assert.equal(after.tick,10);
assert.equal(after.activeKey,'a1');
assert.equal(after.units.find(u=>u.key==='b1').ct,50);
for(let i=0;i<3;i++)next=finishFacing({...next,phase:'facing',activeKey:'b1',statusTouched:[]},'south');
assert.ok(!next.units.find(u=>u.key==='b1').status.slow);
console.log(shot.name+': verified Slow, CT gain, expiry and fail-closed outcomes.');
