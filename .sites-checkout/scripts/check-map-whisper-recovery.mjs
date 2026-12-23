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
const whisper=await member({unit:'UN_LW_P_WHIS_01',mode:'4',coverage:'components'});
const oberon=await member({unit:'UN_LW_P_OBRN_01',mode:'4',coverage:'components'});
const grant=whisper.mapMoves.find(row=>row.id==='SK_LW_EC_WHIS_01_C_01B')??
 whisper.mapMoves.find(row=>row.id==='SK_LW_WHIS_01_S_2');
const recipe=grant?.battle?.effectsPlan?.find(step=>step.op==='grant-multi-hit-recovery');
assert.ok(recipe,JSON.stringify(grant?.battle));
assert.deepEqual([recipe.hpPercent,recipe.ap,recipe.charges],[30,10,3]);
assert.ok(grant.components.some(c=>c.effect==='Grant a multi-hit damage reaction'&&c.coverage==='modeled'));
assert.equal(grant.battle.effectsFullyModeled,false);
const blitz=oberon.mapMoves.find(row=>row.id==='SK_LW_EC_OBRN_01_C_01C');
assert.ok(blitz.battle.typedAttackRemovals.some(x=>x.effect==='multi-hit-reaction'&&x.timing==='before'));
const terrain=Array.from({length:64},(_,i)=>({x:i%8,y:Math.floor(i/8),z:0}));
const u=(key,side,x,y,extra={})=>({key,side,x,y,z:0,agi:50,move:3,jump:2,ct:100,ap:30,maxAp:100,tp:100,maxTp:100,hp:18000,maxHp:24000,facing:'east',status:{},...extra});
const key='map-multi-hit-recovery';
const patch=(r,k)=>r.changes.find(x=>x.key===k)?.patch;
const withMove=(report,move)=>({...report,moves:[move]});
const W=u('whisper','b',4,2,{report:withMove(whisper,grant)});
const grantState={phase:'action',activeKey:'whisper',terrain,units:[W,u('foe','a',2,2,{report:oberon})]};
const granted=resolveMapAction(grantState,{moveId:grant.id,targetKey:'whisper'});
assert.ok(granted.used,granted.error);
const listener=patch(granted,'whisper').status[key];
assert.deepEqual([listener.hpPercent,listener.ap,listener.remaining],[30,10,3]);
assert.equal(patch(granted,'whisper').tp,100-grant.battle.tp);
assert.deepEqual([patch(granted,'whisper').status['map-timed-barrier:physical']?.reduction,
 patch(granted,'whisper').status['map-timed-barrier:physical']?.turns],[50,4]);
const repeat=resolveMapAction({...grantState,units:[{...W,status:{[key]:listener}},grantState.units[1]]},{moveId:grant.id,targetKey:'whisper'});
assert.equal(repeat.used,false);assert.deepEqual(repeat.changes,[]);
const defensive={...W,status:{[key]:listener}};
const onlyDamage={...blitz,battle:{...blitz.battle,sequence:[],typedAttackRemovals:[],preDamageSpikeBreak:undefined}};
const one={...onlyDamage,hits:1};
const action=(move,who=defensive,extra={})=>{
 const caster=u('oberon','a',2,2,{ap:100,report:withMove(oberon,move)});
 return resolveMapAction({phase:'action',activeKey:caster.key,terrain,units:[caster,who]},{
  moveId:move.id,targetKey:'whisper',hitOutcome:'hit',...extra});
};
const positive=r=>r.outcomes.find(x=>x.key==='whisper'&&x.hit);
let target=defensive;
for(let i=0;i<2;i++){
 const hit=action(one,target);assert.ok(hit.used,hit.error);
 assert.equal(positive(hit).hits.filter(x=>x>0).length,1);
 assert.equal(patch(hit,'whisper').ap,undefined);
 target={...target,...patch(hit,'whisper')};
 assert.equal(target.status[key].remaining,3,'two different attacks do not accumulate toward the trigger');
}
const two=action(onlyDamage);assert.ok(two.used,two.error);
const hit=positive(two);
assert.equal(hit.hits.filter(x=>x>0).length,2);
const recovered=patch(two,'whisper');
assert.equal(recovered.hp,Math.min(W.maxHp,W.hp-hit.damage+7200));
assert.equal(recovered.ap,40);
assert.equal(recovered.status[key].remaining,2);
assert.equal(recovered.damageInstancesTaken,1,'the general per-command counter is unchanged');
for(const [remaining,ap] of [[2,96],[1,99]]){
 const x=action(onlyDamage,{...defensive,ap,status:{[key]:{...listener,remaining}}});
 assert.ok(x.used,x.error);assert.equal(patch(x,'whisper').ap,100);
 assert.equal(patch(x,'whisper').status[key]?.remaining,remaining===1?undefined:remaining-1);
}
const missed=action(onlyDamage,defensive,{hitOutcome:'miss'});assert.ok(missed.used,missed.error);
assert.equal(patch(missed,'whisper'),undefined);
for(const outcome of ['hit','miss']){
 const removed=action(blitz,defensive,{hitOutcome:outcome,sequenceTargetKey:'oberon'});
 assert.ok(removed.used,removed.error);
 assert.equal(patch(removed,'whisper').ap,undefined);
 assert.equal(patch(removed,'whisper').status[key],undefined);
 assert.ok(removed.outcomes.some(row=>row.key==='whisper'&&row.impact?.removed?.some(it=>it.name==='multi-hit damage reaction'&&it.timing==='before')));
}
const suppressed=action(onlyDamage,{...defensive,status:{...defensive.status,curse:{turns:2}}});
assert.equal(suppressed.used,false);
assert.deepEqual(suppressed.changes,[]);
assert.match(suppressed.error,/recovery is suppressed/);
const shielded=action(onlyDamage,{...defensive,status:{...defensive.status,barrier:{scope:'all',capacity:1000000}}});
assert.equal(shielded.used,false,shielded.error);assert.deepEqual(shielded.changes,[]);
assert.match(shielded.error,/packet is absorbed/);
const killed=action(onlyDamage,{...defensive,hp:1});
assert.ok(killed.used,killed.error);assert.equal(patch(killed,'whisper').hp,0);assert.equal(patch(killed,'whisper').ap,undefined);
console.log('Forel’s actual archived grant: two positive HP packets recover 30% max HP and 10 AP once, three uses, no separate-hit accumulation, exact before-hit/miss removal and held suppression.');
