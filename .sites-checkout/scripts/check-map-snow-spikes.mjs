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
const snow=await member({unit:'UN_F13L_P_SNOW',mode:'4',coverage:'components'});
const oberon=await member({unit:'UN_LW_P_OBRN_01',mode:'4',coverage:'components'});
const id='SK_F13L_SNOW_S_2', grant=snow.mapMoves.find(row=>row.id===id);
assert.ok(grant,'Snow has his archived Chaos Charge');
const step=grant.battle.effectsPlan.find(x=>x.op==='grant-multi-hit-spikes');
assert.deepEqual([step.scope,step.hits,step.charges,step.reduction,step.returnRate],['all',2,3,50,60]);
assert.equal(grant.battle.effectsFullyModeled,false);
assert.ok(grant.components.some(x=>x.effect==='Grant a multi-hit damage reaction'&&x.coverage==='modeled'));
assert.ok(grant.components.some(x=>x.coverage!=='modeled'&&/overlapping defense/i.test(x.effect)));
const blitz=oberon.mapMoves.find(row=>row.id==='SK_LW_EC_OBRN_01_C_01C');
assert.ok(blitz.battle.typedAttackRemovals.some(x=>x.effect==='multi-hit-reaction'&&x.timing==='before'));
const terrain=Array.from({length:64},(_,i)=>({x:i%8,y:Math.floor(i/8),z:0}));
const report=(kit,move)=>({...kit,moves:[move]});
const unit=(key,side,x,y,kit,extra={})=>({key,side,x,y,z:0,agi:50,move:3,jump:2,ct:100,ap:100,maxAp:100,tp:100,maxTp:100,hp:150000,maxHp:150000,facing:'east',status:{},report:kit,...extra});
const snowUnit=unit('snow','b',4,2,report(snow,grant));
const grantState={phase:'action',activeKey:'snow',terrain,units:[snowUnit,unit('oberon','a',2,2,oberon)]};
const cast=resolveMapAction(grantState,{moveId:id,targetKey:'snow'});
assert.ok(cast.used,cast.error);
const reaction='map-multi-hit-spikes',spikes='map-spikes';
const patch=(r,key='snow')=>r.changes.find(x=>x.key===key)?.patch;
const grantPatch=patch(cast),listener=grantPatch.status[reaction];
assert.equal(grantPatch.tp,100-grant.battle.tp);
assert.equal(listener.remaining,3);
assert.equal(grantPatch.status[spikes],undefined,'casting does not immediately grant Spikes');
assert.ok(grantPatch.status.courage,'Chaos Charge keeps ordinary Courage');
const two={...blitz,battle:{...blitz.battle,sequence:[],typedAttackRemovals:[],preDamageSpikeBreak:undefined},
 description:'Two ordinary attack packets'};
const one={...two,hits:1};
function attack(move,target,options={},resolve=resolveMapAction){
 const caster=unit('oberon','a',2,2,report(oberon,move));
 return resolve({phase:'action',activeKey:caster.key,terrain,units:[caster,target]},
  {moveId:move.id,targetKey:'snow',hitOutcome:'hit',...options});
}
const actualHit=r=>r.outcomes.find(x=>x.key==='snow'&&x.hit);
const apply=(target,result)=>({...target,...patch(result)});
const base={...snowUnit,status:{[reaction]:listener}};
const noListener={...base,status:{}};
const plain=attack(two,noListener);assert.ok(plain.used,plain.error);
assert.equal(actualHit(plain).hits.filter(x=>x>0).length,2);
const plainSingle=attack(one,noListener);assert.ok(plainSingle.used,plainSingle.error);
const miss=attack(two,base,{hitOutcome:'miss'});
assert.ok(miss.used,miss.error);assert.equal(patch(miss),undefined);
let target=base;
for(let i=0;i<2;i++){
 const action=attack(one,target);assert.ok(action.used,action.error);
 target=apply(target,action);
 assert.equal(target.status[reaction].remaining,3);
 assert.equal(target.status[spikes],undefined);
}
for(let triggers=3;triggers>0;triggers--){
 const blank={...target,status:{}};
 const unarmed=attack(two,blank);
 const fired=attack(two,target);assert.ok(fired.used,fired.error);
 assert.deepEqual(actualHit(fired).hits,actualHit(unarmed).hits,'no retroactive mitigation');
 assert.equal(patch(fired,'oberon').hp,patch(unarmed,'oberon').hp,'no damage return on the triggering attack');
 target=apply(target,fired);
 assert.equal(target.status[reaction]?.remaining,triggers===1?undefined:triggers-1);
 assert.deepEqual([target.status[spikes].hits,target.status[spikes].reduction,target.status[spikes].returnRate],[2,50,60]);
 const competing=attack(two,target);
 assert.ok(competing.used,competing.error);
 assert.equal(patch(competing).status[spikes]?.hits,triggers>1?2:undefined,'old charges are spent; a remaining trigger grants two fresh charges');
 assert.equal(patch(competing).status[reaction]?.remaining,triggers>2?triggers-2:undefined,'one use per sequence');
 const competingBare=attack(two,{...target,status:{}});assert.ok(competingBare.used,competingBare.error);
 assert.equal(patch(competing,'oberon').hp,150000-Math.floor(actualHit(competingBare).damage*0.60));
 if(triggers>1)assert(competing.log.some(line=>/Spikes armed for the next two hits/.test(line)));
 for(let hits=2;hits>0;hits--){
  const unshielded=attack(one,{...target,status:{}});
  const shielded=attack(one,target);
  assert.ok(shielded.used,shielded.error);
  assert.ok(actualHit(shielded).damage<actualHit(unshielded).damage,'later single hit gets mitigation');
  assert.equal(patch(shielded,'oberon').hp,150000-Math.floor(actualHit(unshielded).damage*0.60));
  target=apply(target,shielded);
  assert.equal(target.status[spikes]?.hits,hits===1?undefined:hits-1);
 }
}
const three={...two,hits:3};
const baseline=attack(three,noListener);assert.ok(baseline.used,baseline.error);
const bare=actualHit(baseline).hits;
const shield={scope:three.mode,hits:2,reduction:50,returnRate:60};
const armed={...noListener,status:{[spikes]:shield}};
const protectedHit=attack(three,armed);assert.ok(protectedHit.used,protectedHit.error);
const actual=actualHit(protectedHit);
assert.equal(bare.length,3);assert(actual.hits[0]<bare[0]);assert(actual.hits[1]<bare[1]);assert.equal(actual.hits[2],bare[2]);
assert.equal(patch(protectedHit).status[spikes],undefined);
assert.equal(patch(protectedHit,'oberon').hp,150000-Math.floor((bare[0]+bare[1])*0.60),'uncovered third hit does not reflect');
const forecast=attack(three,armed,{},previewMapAction).targets.find(x=>x.key==='snow');
assert.equal(forecast.damage,actual.damage);
assert.deepEqual(forecast.calculation.stages.map(stages=>stages.some(x=>x.label==='Spike mitigation')),[true,true,false]);
const alternate=three.mode==='physical'?'magical':'physical';
const wrong=attack(three,{...armed,status:{[spikes]:{...shield,scope:alternate}}});assert.ok(wrong.used,wrong.error);
assert.deepEqual(actualHit(wrong).hits,bare);assert.equal(patch(wrong).status?.[spikes]?.hits??2,2);assert.equal(patch(wrong,'oberon').hp,undefined);
const adelard=await member({unit:'UN_LW_P_ADLD_01',mode:'4'});
const magic=adelard.mapMoves.find(move=>move.id==='SK_LW_EC_ADLD_C_01B');assert.equal(magic.mode,'magical');
const mage=unit('oberon','a',3,2,report(adelard,magic));
const magicAttack=target=>resolveMapAction({phase:'action',activeKey:mage.key,terrain,units:[mage,target]},
 {moveId:magic.id,targetKey:'snow',hitOutcome:'hit'});
const magicBare=magicAttack(noListener);assert.ok(magicBare.used,magicBare.error);
const wrongPhysical=magicAttack({...armed,status:{[spikes]:{...shield,scope:'physical'}}});
assert.ok(wrongPhysical.used,wrongPhysical.error);assert.deepEqual(actualHit(wrongPhysical).hits,actualHit(magicBare).hits);
assert.equal(patch(wrongPhysical).status?.[spikes]?.hits??2,2);assert.equal(patch(wrongPhysical,'oberon').hp,undefined);
const activeMiss=attack(three,armed,{hitOutcome:'miss'});assert.ok(activeMiss.used,activeMiss.error);assert.equal(patch(activeMiss),undefined);assert.equal(patch(activeMiss,'oberon').hp,undefined);
const after=attack(two,target);assert.ok(after.used,after.error);assert.equal(patch(after).status?.[spikes],undefined);
for(const outcome of ['hit','miss']){
 const cleared=attack(blitz,base,{hitOutcome:outcome,sequenceTargetKey:'oberon'});
 assert.ok(cleared.used,cleared.error);
 assert.equal(patch(cleared).status[reaction],undefined);assert.equal(patch(cleared).status[spikes],undefined);
}
for(const guarded of [{...base,status:{...base.status,barrier:{scope:'all',capacity:1000000}}},
 {...base,hp:1,status:{...base.status,courage:true}}]){
 const held=attack(two,guarded);assert.equal(held.used,false);assert.deepEqual(held.changes,[]);
 assert.match(held.error,/Spike grant with absorbed packets, survival/);
}
const killed=attack(two,{...base,hp:1});
assert.ok(killed.used,killed.error);assert.equal(patch(killed).hp,0);assert.equal(patch(killed).status?.[spikes],undefined);
console.log('Chaos Charge: three post-attack trigger uses, two-hit Spikes, later return, no retroactive mitigation, typed removal on hit/miss, uncertain overlap held.');
