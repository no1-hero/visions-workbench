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
const {battleActionOptions,previewMapAction,resolveMapAction,resolvePendingMapCast,resolveProjectedQuicken,prepareMapCast,mapPossibleAttacks}=await import(mod(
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
const passive='SK_LW_EC_GRSR_04_C_02B';
const id='UN_LW_P_GRSR_04', key='map-multi-hit-recovery';
const [glaciela,without,oberon]=await Promise.all([
  member({unit:id,support1:passive}),member({unit:id}),member({unit:'UN_LW_P_OBRN_01'})
]);
const listener={hpPercent:30,ap:0,remaining:3,source:"Glaciela's Fate"};
assert.deepEqual(glaciela.battle.openingMultiHitRecovery,listener);
assert.equal(without.battle.openingMultiHitRecovery,undefined,'the archive passive is not an automatic innate effect');
const blitz=oberon.mapMoves.find(row=>row.id==='SK_LW_EC_OBRN_01_C_01C');
const {sequence,typedAttackRemovals,preDamageSpikeBreak,...justDamage}=blitz.battle;
const attack={...blitz,battle:justDamage};
const terrain=Array.from({length:64},(_,i)=>({x:i%8,y:Math.floor(i/8),z:0}));
const u=(key,side,x,y,report,extra={})=>({key,side,x,y,z:0,agi:50,move:3,jump:2,ct:100,ap:100,maxAp:100,tp:100,maxTp:100,hp:45000,maxHp:60000,facing:'east',status:{},report,...extra});
const caster=u('oberon','a',2,2,{...oberon,moves:[attack]});
const spawn=(report,extra={})=>createTurnState({terrain,units:[caster,u('glaciela','b',4,2,report,extra)]});
const initial=spawn(glaciela);
const target=initial.units[1];
assert.deepEqual(target.status[key],listener);
assert.equal(spawn(without).units[1].status[key],undefined);
assert.equal(spawn(glaciela,{hp:0}).units[1].status[key],undefined);
function hit(target,move=attack,hitOutcome='hit'){
  const actor={...caster,report:{...caster.report,moves:[move]}};
  return resolveMapAction({...initial,phase:'action',activeKey:'oberon',units:[actor,target]},
    {moveId:move.id,targetKey:'glaciela',hitOutcome});
}
function patch(r){return r.changes.find(x=>x.key==='glaciela')?.patch??{};}
for(const [r,desc] of [[hit(target,{...attack,hits:1}),'single packet'],[hit(target,attack,'miss'),'miss']]){
  assert.ok(r.used,r.error);assert.equal(patch(r).status?.[key]?.remaining??3,3,desc);
}
let next=target;
for(const remaining of [2,1,0]){
  const r=hit(next);assert.ok(r.used,r.error);
  const o=r.outcomes.find(x=>x.key==='glaciela'&&x.hit);
  assert.equal(o.hits.filter(x=>x>0).length,2);
  const p=patch(r);
  assert.equal(p.hp,Math.min(60000,next.hp-o.damage+18000));
  assert.equal(p.ap,undefined);
  assert.equal(p.status[key]?.remaining??0,remaining);
  next={...next,...p};
}
const fourth=hit(next);assert.ok(fourth.used,fourth.error);
assert.equal(patch(fourth).hp,next.hp-fourth.outcomes.find(x=>x.key==='glaciela'&&x.hit).damage);
const suppressed=hit({...target,status:{...target.status,curse:{turns:2}}});
assert.equal(suppressed.used,false);
assert.deepEqual(suppressed.changes,[]);
console.log('Glaciela equipped opening passive installs only 30% HP recovery for three two-packet hits; miss, single hit, no support, KO and suppression controls pass.');
