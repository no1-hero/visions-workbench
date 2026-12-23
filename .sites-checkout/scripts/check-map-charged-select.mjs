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
const {battleActionOptions,previewMapAction,resolveMapAction,previewPendingMapCast,resolvePendingMapCast}=await import(mod(
  (await asset(file)).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
async function member(params,map=true){
  const query=new URLSearchParams({mode:'2',view:'damage-inputs',...(map?{battle:'map'}:{}),...params});
  return (await (await get('/party-formation?'+query)).json()).attacker;
}
const {mapMoves}=await member({unit:'UN_FF8_P_RINA'});
const spell=mapMoves.find(move=>move.name==='Twin Strike');
assert.equal(spell?.battle?.cast,'pending');
assert.equal(spell.battle.multiTargetVerified,true);
assert.equal(spell.targeting.maxTargets,2);
assert.equal(spell.size,'unit');
const terrain=Array.from({length:36},(_,i)=>({x:i%6,y:Math.floor(i/6),z:i===10?3:0}));
const stats={hp:10000,atk:1000,mag:700,brv:97,fai:97,def:0,mnd:0,dex:200,luk:200,spd:100,hit:0,avd:0,uar:0,aar:0};
const body=(key,side,x,y,mods={})=>({key,side,x,y,z:0,hp:10000,maxHp:10000,tp:100,maxTp:100,ap:100,maxAp:100,
  facing:'west',agi:100,move:3,jump:2,turns:0,ct:100,status:{},report:{stats:{...stats,...mods},moves:[spell]}});
const caster=body('a1','a',1,1), first=body('b1','b',2,1,{aar:80}), second=body('b2','b',3,1,{uar:65}),
  third=body('b3','b',4,1);
const state={terrain,activeKey:'a1',phase:'action',units:[caster,first,second,third],sides:['a','b'],
  statusTouched:[],log:[],tick:0,casting:[],nextCastId:1,evocation:{a:0,b:0}};
const aim={moveId:spell.id,targetKeys:['b2','b1']};
const forecast=previewMapAction(state,aim).targets;
assert.deepEqual(forecast.map(r=>r.key),aim.targetKeys);
assert.ok(forecast[0].damage<forecast[1].damage,'Unit resistance applies; Area resistance does not');
assert.equal(previewMapAction({...state,units:[caster,{...first,report:{...first.report,stats:{...stats,aar:0}}},second,third]},aim).targets[1].damage,forecast[1].damage);
const queue=resolveMapAction(state,aim);
assert.equal(queue.used,true,queue.error);
assert.deepEqual(queue.changes,[{key:'a1',patch:{ap:100-spell.battle.ap,uses:{[spell.id]:1}}}]);
assert.deepEqual(queue.cast.independentAim.map(u=>u.key),['a1','b2','b1']);
for(const keys of [[],['b1','b1'],['b1','b2','b3'],['b1','a1']]){
  const invalid=resolveMapAction(state,{moveId:spell.id,targetKeys:keys});
  assert.equal(invalid.used,false);
  assert.deepEqual(invalid.changes,[]);
}
assert.equal(resolveMapAction(state,{moveId:spell.id,targetKeys:['b1']}).used,true,'Up to two includes one');
const engine=build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1];
const turn=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const {beginMapCast,finishMapCast}=await import(mod((await asset(engine)).replace("'./turn-calculator.js'",JSON.stringify(turn))));
const begun=beginMapCast(state,queue);
const at={...begun,phase:'cast',activeCastId:1,tick:begun.casting[0].dueTick};
const cast=at.casting[0];
assert.deepEqual(previewPendingMapCast(at,cast).targets.map(r=>r.damage),forecast.map(r=>r.damage));
const strike=resolvePendingMapCast(at,cast,{hitOutcome:'hit'});
assert.equal(strike.used,true,strike.error);
assert.equal(strike.fizzle,undefined);
assert.deepEqual(strike.outcomes.map(r=>r.key),aim.targetKeys);
assert.deepEqual(strike.outcomes.map(r=>r.damage),forecast.map(r=>r.damage));
assert.equal(strike.changes.some(r=>r.key==='a1'&&('ap' in r.patch||'tp' in r.patch||'uses' in r.patch)),false);
assert.equal(strike.changes.some(r=>r.key==='b3'),false);
const finished=finishMapCast(at,strike);
assert.equal(finished.casting.length,0);
assert.equal(finished.units[0].ap,100-spell.battle.ap);
assert.equal(finished.units[0].uses[spell.id],1);
const nearbyCaster={...at,units:at.units.map(u=>u.key==='a1'?{...u,x:1,y:2}:u)};
assert.equal(resolvePendingMapCast(nearbyCaster,cast,{hitOutcome:'hit'}).used,true,'Caster movement alone does not change the selected panels or eligibility');
const distantCaster={...at,units:at.units.map(u=>u.key==='a1'?{...u,x:5,y:5}:u)};
assert.equal(resolvePendingMapCast(distantCaster,cast,{hitOutcome:'hit'}).held,true,'Do not guess whether the game rechecks range when the source moves beyond it');
for(const change of [{x:2,y:2},{hp:0}]){
  const changed={...at,units:at.units.map(u=>u.key==='b1'?{...u,...change}:u)};
  const prediction=previewPendingMapCast(changed,cast);
  assert.equal(prediction.held,true);
  assert.match(prediction.error,/retargeting is unverified/);
  const result=resolvePendingMapCast(changed,cast,{hitOutcome:'hit'});
  assert.equal(result.used,false);
  assert.equal(result.held,true);
  assert.equal(result.fizzle,undefined);
  assert.deepEqual(result.changes,[]);
  assert.throws(()=>finishMapCast(changed,result),/retargeting is unverified/);
}
console.log('Twin Strike resolves two selected targets, uses Unit resistance, reserves costs once, and stops without a guessed retarget or fizzle.');

const heal=mapMoves.find(move=>move.name==='Double Recover');
assert.equal(heal?.battle?.multiTargetVerified,true);
assert.equal(heal.battle.effectsFullyModeled,true);
const medic={...caster,report:{stats,basicStats:{spd:100},moves:[heal]}};
const healStart={...state,units:[medic,{...first,key:'a2',side:'a',hp:1000,report:{stats,basicStats:{spd:100}}},{...second,key:'a3',side:'a',hp:1500,report:{stats,basicStats:{spd:100}}},third]};
const healAim={moveId:heal.id,targetKeys:['a2','a3']};
const healQueue=resolveMapAction(healStart,healAim);
assert.equal(healQueue.used,true,healQueue.error);
assert.deepEqual(healQueue.changes,[{key:'a1',patch:{tp:100-heal.battle.tp,uses:{[heal.id]:1}}}]);
assert.equal(resolveMapAction(healStart,{...healAim,targetKeys:['a2','b3']}).used,false);
const healBegun=beginMapCast(healStart,healQueue);
const healReady={...healBegun,phase:'cast',activeCastId:1,tick:healBegun.casting[0].dueTick};
const recover=resolvePendingMapCast(healReady,healReady.casting[0]);
assert.equal(recover.used,true,recover.error);
assert.deepEqual(recover.changes.filter(r=>r.patch.hp>0).map(r=>r.key),healAim.targetKeys);
for(const row of recover.changes.filter(r=>r.patch.hp>0))assert.equal(row.patch.status['map-stat:spd'].delta,25);
assert.equal(recover.changes.some(r=>r.key==='a1'&&('tp' in r.patch||'uses' in r.patch)),false);
console.log('Double Recover heals and raises AGI for both selected allies with one TP/use reservation.');

const {mapMoves:finaMoves}=await member({unit:'UN_LW_P_FINA'});
const cure=finaMoves.find(move=>move.name==='Cure');
assert.equal(cure?.battle.followLockedUnits,true);
const cureStart={...healStart,units:healStart.units.map(u=>u.key==='a1'?{...u,report:{...u.report,moves:[cure]}}:u)};
const cureQueue=resolveMapAction(cureStart,{moveId:cure.id,targetKey:'a2'});
assert.ok(cureQueue.used,cureQueue.error);
const cureReady={...cureStart,units:cureStart.units.map(u=>u.key==='a2'?{...u,x:5,y:5,z:3}:u),
  terrain:cureStart.terrain.map(t=>t.x===5&&t.y===5?{...t,z:3}:t)};
const cureResult=resolvePendingMapCast(cureReady,cureQueue.cast);
assert.ok(cureResult.used&&!cureResult.fizzle,cureResult.error??cureResult.log?.[0]);
assert.ok(cureResult.changes.find(r=>r.key==='a2')?.patch.hp>1000);

const {mapMoves:karshaMoves}=await member({unit:'UN_LW_P_KSHE'});
const power=karshaMoves.find(move=>move.name==='Twin Power');
assert.equal(power?.battle.cast,'instant','Karsha has the instant upgraded version at max rank');
assert.equal(power.battle.effectsFullyModeled,true);
const twinStart={...healStart,units:healStart.units.map(u=>u.key==='a1'?{...u,report:{...u.report,moves:[power]}}:u)};
const powerHit=resolveMapAction(twinStart,{moveId:power.id,targetKeys:['a2','a3']});
assert.ok(powerHit.used,powerHit.error);
for(const key of ['a2','a3'])assert.equal(powerHit.changes.find(r=>r.key===key).patch.status['map-stat:all-element-res'].delta,20);

// The original Twin Healing is a charge; the max-rank UI exposes Twin Power.
// Exercise the shared charged-support handler without forcing the upgrade to charge.
const chargedTwin={...power,id:'fixture-locked-ally-heal',battle:{...power.battle,cast:'pending',castSpeed:320,followLockedUnits:true}};
const twinCharge={...twinStart,units:twinStart.units.map(u=>u.key==='a1'?{...u,report:{...u.report,moves:[chargedTwin]}}:u)};
const twinQueued=resolveMapAction(twinCharge,{moveId:chargedTwin.id,targetKeys:['a2','a3']});
assert.ok(twinQueued.used,twinQueued.error);
const oneAlive={...twinCharge,units:twinCharge.units.map(u=>u.key==='a2'?{...u,hp:0}:u)};
const twinResult=resolvePendingMapCast(oneAlive,twinQueued.cast);
assert.ok(twinResult.used&&!twinResult.fizzle,twinResult.error);
assert.deepEqual(twinResult.changes.filter(r=>r.patch.hp>0).map(r=>r.key),['a3']);
assert.equal(twinResult.changes.find(r=>r.key==='a3').patch.status['map-stat:all-element-res'].delta,20);
const noneAlive={...oneAlive,units:oneAlive.units.map(u=>u.key==='a3'?{...u,hp:0}:u)};
const fizzle=resolvePendingMapCast(noneAlive,twinQueued.cast);
assert.ok(fizzle.used&&fizzle.fizzle);
assert.deepEqual(fizzle.changes,[]);

const chargingTarget={...state,casting:[{casterKey:'b1',dueTick:10}]};
const aimingAtCharge=previewMapAction(chargingTarget,{moveId:spell.id,targetKeys:['b1']}).targets[0];
assert.equal(aimingAtCharge.hitChance,100);
assert.equal(aimingAtCharge.requiresOutcome,false);
console.log('Unit-locked Cure follows beyond original range and height; locked support skips KO allies, and incoming attacks on channeling units have 100% accuracy.');

const {mapMoves:medienaMoves}=await member({unit:'UN_LW_P_MDNA'});
const bio=medienaMoves.find(move=>move.battle.manualStatus?.key==='poison');
assert.ok(bio?.battle.manualStatus?.potency===15,'Standard charged Bio forecasts status and max-level HP tick');
const poisonedStart={...state,units:[{...caster,report:{...caster.report,moves:[bio]}},first,second,third]};
const bioQueue=resolveMapAction(poisonedStart,{moveId:bio.id,targetKey:'b1'});
assert.ok(bioQueue.used,bioQueue.error);
const bioStarted=beginMapCast(poisonedStart,bioQueue);
const bioReady={...bioStarted,phase:'cast',activeCastId:1,tick:bioStarted.casting[0].dueTick};
const bioCast=bioReady.casting[0];
assert.equal(resolvePendingMapCast(bioReady,bioCast,{hitOutcome:'hit'}).retry,true);
const poisoned=resolvePendingMapCast(bioReady,bioCast,{hitOutcome:'hit',statusOutcomes:{b1:'landed'}});
assert.ok(poisoned.used,poisoned.error);
assert.equal(poisoned.changes.find(r=>r.key==='b1').patch.status.poison.potency,15);
const repro=resolvePendingMapCast({...bioReady,units:bioReady.units.map(u=>u.key==='b1'?
  {...u,status:{poison:{potency:25,turns:2,source:'Other'}}}:u)},bioCast,{hitOutcome:'hit',statusOutcomes:{b1:'landed'}});
assert.deepEqual(repro.changes.find(row=>row.key==='b1').patch.status.poison,{source:bio.name,turns:3,potency:15},
 'A newly landed Poison replaces a different potency and duration.');
const regenStatus={turns:2,rate:10,source:'Existing Regen'};
const regenReady={...bioReady,units:bioReady.units.map(u=>u.key==='b1'?{...u,status:{regen:regenStatus}}:u)};
const replaceRegen=resolvePendingMapCast(regenReady,bioCast,{hitOutcome:'hit',statusOutcomes:{b1:'landed'}});
assert.ok(replaceRegen.used,replaceRegen.error);
const replaced=replaceRegen.changes.find(row=>row.key==='b1').patch.status;
assert.equal(replaced.regen,undefined);
assert.equal(replaced.poison.potency,15);
const bioFinished=finishMapCast(bioReady,poisoned);
const endOfTurn={...bioFinished,phase:'facing',activeKey:'b1'};
const {finishFacing}=await import(mod((await asset(engine)).replace("'./turn-calculator.js'",JSON.stringify(turn))));
const afterPoison=finishFacing(endOfTurn,'west');
const victim=u=>u.units.find(row=>row.key==='b1');
assert.equal(victim(endOfTurn).hp-victim(afterPoison).hp,1500);
assert.equal(victim(afterPoison).status.poison.turns,2);
for(const [survival,hp] of [['courage',1],['reraise',2500],[null,0]]){
 const lethal={...endOfTurn,units:endOfTurn.units.map(u=>u.key==='b1'?{...u,hp:500,status:{...u.status,
   ...(survival?{[survival]:{rate:25}}:{})}}:u)};
 const result=finishFacing(lethal,'west');
 assert.equal(victim(result).hp,hp);
 if(survival)assert.equal(victim(result).status[survival],false);
}
console.log('Poison uses start-to-resolution accuracy choices, ticks max HP at turn end and follows normal lethal survival checks.');

const dualGuard={...endOfTurn,units:endOfTurn.units.map(u=>u.key==='b1'?{
  ...u,hp:500,status:{...u.status,courage:{turns:3},reraise:{turns:3,rate:25}}}:u)};
const oneHp=victim(finishFacing(dualGuard,'west'));
assert.equal(oneHp.hp,1);
assert.equal(oneHp.status.courage,false);
assert.equal(oneHp.status.reraise.rate,25);
console.log('A lethal Poison tick spends Courage first without consuming Reraise.');
