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

const report=await member({unit:'UN_FF15_P_IGNS',mode:'4',coverage:'components'});
const move=report.mapMoves.find(x=>x.id==='SK_FF15_EC_IGNS_A_01');
assert.ok(move);
assert.equal(move.battle.unsupported,undefined);
assert.equal(move.battle.effectsFullyModeled,false);
assert.deepEqual(move.battle.effectsPlan.map(x=>[x.recipient,x.effect.status]),[['caster','courage'],['affected','regen']]);
assert.match(move.battle.unmodeledEffects.join(' '),/Immediate HP recovery amount/);
assert.match(move.battle.unmodeledEffects.join(' '),/below-50%-HP/);
const make=(key,side,x,y,z=0)=>({key,side,x,y,z,hp:500,maxHp:1000,tp:60,maxTp:100,ap:50,maxAp:100,
  ct:100,agi:80,move:3,jump:2,turns:0,facing:'east',status:{},report:{...report,moves:[move]}});
const actor=make('actor','a',0,1),center=make('center','a',4,1),near=make('near','a',5,1);
const enemy=make('enemy','b',4,2),high=make('high','a',4,0,2),far=make('far','a',6,1);
const terrain=Array.from({length:21},(_,i)=>({x:i%7,y:Math.floor(i/7),z:i===4?2:0}));
const arena={sides:['a','b'],phase:'action',activeKey:actor.key,terrain,
  units:[actor,center,near,enemy,high,far],log:[],casting:[],statusTouched:[],tick:1};
const use=(targetKey,unit=actor)=>resolveMapAction({...arena,units:[unit,...arena.units.slice(1)]},{moveId:move.id,targetKey});
for(const illegal of ['enemy','near','high','far'])assert.equal(use(illegal).used,false,illegal);
assert.equal(use('center',{...actor,tp:35}).used,false);
assert.equal(use('center',{...actor,uses:{[move.id]:2}}).used,false);
const result=use('center');
assert.ok(result.used,result.error);
assert.deepEqual(result.changes.map(r=>r.key).sort(),['actor','center','near']);
const live=applyActionResult(arena,result);
const getUnit=(state,key)=>state.units.find(x=>x.key===key);
assert.deepEqual([getUnit(live,'actor').tp,getUnit(live,'actor').uses[move.id]],[24,1]);
assert.deepEqual(getUnit(live,'actor').status.courage,{source:'Regroup'});
assert.equal(getUnit(live,'actor').status.regen,undefined);
for(const key of ['center','near']){
  const ally=getUnit(live,key);
  assert.deepEqual(ally.status.regen,{rate:10,turns:3,source:'Regroup'});
  assert.equal(ally.status.courage,undefined);
  assert.equal(Object.keys(ally.status).some(x=>x.startsWith('map-post-event:')),false);
  assert.equal(ally.hp,500,'No invented immediate heal');
}
assert.ok(use('actor').used,'legal self-selected center');
let next=live;
for(let end=1;end<=3;end++){
  next=finishFacing({...next,phase:'facing',activeKey:'center',turnStartCt:100,statusTouched:[]},'east');
  const ally=getUnit(next,'center');
  assert.equal(ally.hp,500+100*end);
  assert.equal(ally.status.regen?.turns,end===3?undefined:3-end);
}
const cursed=finishFacing({...live,phase:'facing',activeKey:'center',turnStartCt:100,statusTouched:[],
  units:live.units.map(x=>x.key==='center'?{...x,status:{...x.status,curse:{turns:2}}}:x)},'east');
assert.equal(getUnit(cursed,'center').hp,500);
const enemyReport=await member({unit:'UN_ADSN_P_ADSN',mode:'4'});
const hit=enemyReport.mapMoves.find(x=>x.name==='Rhythmic Fake');
assert.ok(hit?.battle?.kind==='damage');
const attacker={...enemy,x:1,y:1,report:{...enemyReport,stats:{...enemyReport.stats,mag:1800,atk:1800},moves:[hit]}};
const strike=target=>{
  const action=resolveMapAction({...arena,activeKey:attacker.key,units:[target,attacker]},
    {moveId:hit.id,targetKey:target.key,hitOutcome:'hit'});
  assert.ok(action.used,action.error);
  return action.changes.find(x=>x.key===target.key).patch;
};
const fragile={...getUnit(live,'actor'),hp:1};
const survived=strike(fragile);
assert.equal(survived.hp,1);
assert.equal(survived.status.courage,false);
assert.equal(strike({...fragile,...survived}).hp,0);

console.log('Regroup: 36 TP, 2 uses; area allies get 10% Regen for three turns, caster gets Courage. No direct heal or threshold reaction guessed.');
