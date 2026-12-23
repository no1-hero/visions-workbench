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
const oelde=await member({unit:'UN_LW_P_ELDE',mode:'4',coverage:'components'});
const oberon=await member({unit:'UN_LW_P_OBRN_01',mode:'4',coverage:'components'});
const grant=oelde.mapMoves.find(row=>['SK_LW_EC_LAN_C_01B_ELDE','SK_LW_LAN_S_2_ELDE'].includes(row.id));
assert.ok(grant,'Oelde has archived Sharp Spear');
const recipe=grant.battle.effectsPlan?.find(step=>step.op==='grant-multi-hit-recovery');
assert.ok(recipe,JSON.stringify(grant.battle));
assert.deepEqual([recipe.hpPercent,recipe.ap,recipe.charges],[30,0,3]);
assert.equal(grant.battle.effectsFullyModeled,false);
assert.ok(grant.components.some(c=>c.effect==='Grant a multi-hit damage reaction'&&c.coverage==='modeled'));
const blitz=oberon.mapMoves.find(row=>row.id==='SK_LW_EC_OBRN_01_C_01C');
const {sequence,typedAttackRemovals,preDamageSpikeBreak,...justDamage}=blitz.battle;
const attack={...blitz,battle:justDamage};
const terrain=Array.from({length:64},(_,i)=>({x:i%8,y:Math.floor(i/8),z:0}));
const u=(key,side,x,y,report,extra={})=>({key,side,x,y,z:0,agi:50,move:3,jump:2,ct:100,ap:30,maxAp:100,tp:100,maxTp:100,hp:18000,maxHp:24000,facing:'east',status:{},report,...extra});
const report=(kit,move)=>({...kit,moves:[move]});
const base=u('oelde','b',4,2,report(oelde,grant));
const caster=u('oberon','a',2,2,report(oberon,attack),{ap:100});
const state=(actor,units)=>({phase:'action',activeKey:actor.key,terrain,units});
const cast=resolveMapAction(state(base,[base,caster]),{moveId:grant.id,targetKey:'oelde'});
assert.ok(cast.used,cast.error);
const patch=(x,k='oelde')=>x.changes.find(x=>x.key===k)?.patch;
assert.equal(patch(cast).tp,100-grant.battle.tp);
const listener=patch(cast).status['map-multi-hit-recovery'];
assert.deepEqual([listener.hpPercent,listener.ap,listener.remaining],[30,0,3]);
const receiver={...base,status:{'map-multi-hit-recovery':listener}};
function hit(target,move=attack,extras={}){
 const source={...caster,report:report(oberon,move)};
 return resolveMapAction(state(source,[source,target]),{moveId:move.id,targetKey:'oelde',hitOutcome:'hit',...extras});
}
const actual=hit(receiver);assert.ok(actual.used,actual.error);
const outcome=actual.outcomes.find(x=>x.key==='oelde'&&x.hit);
assert.equal(outcome.hits.filter(x=>x>0).length,2);
assert.equal(patch(actual).hp,Math.min(24000,18000-outcome.damage+7200));
assert.equal(patch(actual).ap,undefined);
assert.equal(patch(actual).status['map-multi-hit-recovery'].remaining,2);
for(const [r,opts] of [[hit(receiver,{...attack,hits:1}),{}],[hit(receiver,attack,{hitOutcome:'miss'}),{}]]){
 assert.ok(r.used,r.error);assert.equal(patch(r)?.status?.['map-multi-hit-recovery']?.remaining??3,3);
}
const removed=hit(receiver,blitz,{sequenceTargetKey:'oberon'});
assert.ok(removed.used,removed.error);
assert.equal(patch(removed).status['map-multi-hit-recovery'],undefined);
assert.equal(patch(removed).hp,18000-removed.outcomes.find(x=>x.key==='oelde'&&x.hit).damage);
const frostbitten=hit({...receiver,status:{...receiver.status,frostbite:{turns:2}}});
assert.ok(frostbitten.used,frostbitten.error);
assert.equal(patch(frostbitten).hp,patch(actual).hp,'AP suppression does not suppress an HP-only grant');
const blocked=hit({...receiver,status:{...receiver.status,curse:{turns:2}}});
assert.equal(blocked.used,false);assert.deepEqual(blocked.changes,[]);
console.log('Sharp Spear verifies its own 30% recovery, no AP grant, one shared use, and cutoff/removal.');
