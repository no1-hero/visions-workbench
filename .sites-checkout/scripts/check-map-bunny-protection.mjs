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
const owner=await member({unit:'UN_LW_P_SLVE',mode:'4',coverage:'components'});
const move=owner.mapMoves.find(x=>x.id==='SK_LW_SLVE_S_2');
assert.equal(move.battle.unsupported,undefined);
assert.equal(move.battle.effectsFullyModeled,false);
assert.match(move.battle.unmodeledEffects.join(' '),/Shell/);
const actor={key:'a1',side:'a',x:0,y:0,z:0,hp:1000,maxHp:1000,tp:60,ap:60,ct:100,
  status:{},report:{...owner,moves:[move]}};
const target={...actor,key:'a2',x:1};
const terrain=[{x:0,y:0,z:0},{x:1,y:0,z:0}];
const state={terrain,phase:'action',activeKey:actor.key,units:[actor,target]};
const use=(unit,targetKey='a1')=>resolveMapAction({...state,units:[unit,target]},{moveId:move.id,targetKey});
assert.equal(use(actor,'a2').used,false);
assert.equal(use({...actor,tp:23}).used,false);
const cast=use(actor);
assert.ok(cast.used,cast.error);
const p=cast.changes.find(x=>x.key==='a1').patch;
assert.equal(p.tp,36);
assert.deepEqual(p.status.reraise,{source:"Bunny's Protection",rate:20,oncePerBattleKey:move.id});
assert.equal(p.status.shell,undefined);
const spent=use({...actor,survivalUses:{[move.id]:true}});
assert.equal(spent.changes[0]?.patch.status?.reraise,undefined);
console.log('Bunny’s Protection: 24 TP, self-only archive 20% one-use Reraise; Shell is deliberately not granted or claimed.');
const enemyReport=await member({unit:'UN_ADSN_P_ADSN',mode:'4'});
const hit=enemyReport.mapMoves.find(x=>x.name==='Rhythmic Fake');
const foe={...target,key:'b1',side:'b',report:{...enemyReport,stats:{...enemyReport.stats,mag:2000,atk:2000},moves:[hit]}};
const strike=unit=>{
 const r=resolveMapAction({...state,activeKey:foe.key,units:[unit,foe]}, {moveId:hit.id,targetKey:unit.key,hitOutcome:'hit'});
 assert.ok(r.used,r.error);return r.changes.find(c=>c.key===unit.key).patch;
};
const healed=strike({...actor,...p,hp:1});
assert.deepEqual([healed.hp,healed.status.reraise,healed.survivalUses[move.id]],[200,false,true]);
assert.equal(strike({...actor,...p,...healed,hp:1}).hp,0);
console.log('Lethal hit restores 200 of 1,000 Max HP, consumes the grant, and the next lethal hit KOs.');
