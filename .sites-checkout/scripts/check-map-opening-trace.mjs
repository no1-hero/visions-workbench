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
const oberon=await member({unit:'UN_LW_P_OBRN_01',mode:'4',coverage:'components'});
const blitz=oberon.mapMoves.find(m=>m.id==='SK_LW_EC_OBRN_01_C_01C');
const hit=(phase,effect,status)=>blitz.components.find(c=>c.phase===phase&&c.effect===effect&&c.coverage===status);
assert.ok(hit('before-damage','Typed magical Spike removal','modeled'));
assert.ok(hit('before-damage','Remove multi-hit damage reactions','modeled'));
assert.ok(hit('before-damage','Attack-local Debuff Reduction Rate Down','unverified'));
assert.ok(hit('sequence',"Blessed Dragon's Auspices",'modeled'));
assert.equal(blitz.battle.effectsFullyModeled,false);
assert.ok(blitz.battle.unmodeledEffects.includes('Removing other kinds of multi-hit reactions'));
assert.equal(blitz.battle.preHitElementDebuffs?.some(r=>r.key==='debuff-weakening')??false,false);
const snow=await member({unit:'UN_F13L_P_SNOW',mode:'4',coverage:'components'});
const grant=snow.mapMoves.find(m=>m.id==='SK_F13L_SNOW_S_2');
assert.ok(grant?.components.some(c=>c.effect==='Grant a multi-hit damage reaction'&&c.coverage==='modeled'));
assert.ok(grant.battle.unmodeledEffects.some(x=>/overlapping defense/.test(x)));
assert.equal(grant.battle.effectsFullyModeled,false);
console.log('Blitz credits tested removal but not Debuff Weakening; Snow’s bounded reaction is listed without claiming complete coverage.');
