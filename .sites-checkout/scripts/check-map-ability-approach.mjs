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
const ct=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const engineFile=build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1];
const makeModule=async()=>await import(mod((await asset(engineFile)).replace(
  "'./turn-calculator.js'",JSON.stringify(ct))));
const {createTurnState,applyActionResult,advanceBattle}=await makeModule();
const [wol,noctis]=await Promise.all(['UN_FF1_P_WROL','UN_FF15_P_NCTT'].map(unit=>member({unit})));
const shift=wol.mapMoves.find(x=>x.name==='Shift Attack');
const warp=noctis.mapMoves.find(x=>x.name==='Warp-Strike+');
const bash=noctis.mapMoves.find(x=>x.name==='Warp-Bash');
assert.equal(shift?.battle?.approachAttack?.height,1);
assert.equal(warp?.battle?.approachAttack?.height,1);
assert.equal(bash?.battle?.approachAttack?.height,1);
assert.deepEqual(bash.battle.targetMotion,{kind:'push',panels:1});
const tile=(x,y,z=0,blocked=false)=>({x,y,z,blocked});
const terrain=Array.from({length:36},(_,i)=>tile(i%6,Math.floor(i/6)));
const unit=(key,side,x,y,over={})=>({key,side,x,y,agi:50,move:3,jump:1,ct:0,hp:5000,maxHp:5000,
  ap:100,maxAp:100,tp:100,maxTp:100,facing:'east',report:{stats:{hp:5000,atk:500,def:50,brv:97,fai:97,hit:100,dex:100,luk:100},moves:[]},...over});
const stage=(x,y,report=wol,move=shift,additional=[],area=terrain)=>{
  const prepared=createTurnState({terrain:area,units:[unit('a1','a',0,0,{report:{...report,moves:[move]}}),
    unit('b1','b',x,y,{facing:'west'}),...additional]});
  return {...prepared,activeKey:'a1',phase:'move',acted:false};
};
const action=(move=shift)=>({moveId:move.id,targetKey:'b1',hitOutcome:'hit'});
const base=stage(3,0);
const preview=previewMapAction(base,action()),result=resolveMapAction(base,action());
assert.equal(result.used,true,result.error);
assert.deepEqual(preview.landing,{key:'a1',x:2,y:0,z:0,facing:'east'});
assert.deepEqual(result.relocation,preview.landing);
assert.equal(result.outcomes[0].damage,preview.targets[0].damage);
assert.equal(result.changes.find(x=>x.key==='a1').patch.ap,100-shift.battle.ap);
const applied=applyActionResult(base,result);
assert.deepEqual(applied.units.map(({x,y})=>[x,y]),[[2,0],[3,0]]);
assert.equal(applied.acted,true);
assert.equal(applied.phase,'move','Ability landing does not spend a separate Move command');
assert.deepEqual(base.units.map(({x,y})=>[x,y]),[[0,0],[3,0]]);
assert.throws(()=>applyActionResult(base,{...result,relocation:{...result.relocation,x:3}}),/Invalid ability landing/);
assert.equal(resolveMapAction(base,{...action(),targetKey:'a1'}).used,false);
// Landing is part of launching the action, including when its damage misses.
const missed=resolveMapAction(base,{...action(),hitOutcome:'miss'});
assert.equal(missed.used,true,missed.error);
assert.deepEqual(missed.relocation,result.relocation);
assert.equal(missed.outcomes[0].hit,false);

const diag=stage(2,1);
assert.equal(battleActionOptions(diag)[0].disabled,false);
const tieLanding=previewMapAction(diag,action()).landing;
assert.deepEqual(tieLanding,{key:'a1',x:1,y:1,z:0,facing:'east'});
assert.deepEqual(resolveMapAction(diag,action()).relocation,tieLanding,'An automatic tie choice is used consistently');
const occupied=unit('a2','a',2,0);
const oneLegal=stage(2,1,wol,shift,[occupied]);
assert.deepEqual(previewMapAction(oneLegal,action()).landing,{key:'a1',x:1,y:1,z:0,facing:'east'});
const noFallback=stage(3,0,wol,shift,[unit('a2','a',2,0)]);
assert.deepEqual(resolveMapAction(noFallback,action()).changes,[],'Do not land from the wrong side');
const corpse=stage(3,0,wol,shift,[unit('a2','a',2,0,{hp:0})]);
assert.equal(resolveMapAction(corpse,action()).used,false,'Preserve the engine’s current corpse occupancy');
const high=stage(3,0,wol,shift,[],terrain.map(t=>t.x===2&&t.y===0?{...t,z:2}:t));
assert.equal(resolveMapAction(high,action()).used,false);
assert.deepEqual(previewMapAction(stage(1,0),action()).landing,{key:'a1',x:0,y:0,z:0,facing:'east'});
const warpCase=stage(3,0,noctis,warp);
assert.equal(resolveMapAction(warpCase,action(warp)).relocation.x,2);
const bashCase=stage(3,0,noctis,bash);
const bashHit=resolveMapAction(bashCase,action(bash));
assert.equal(bashHit.used,true,bashHit.error);
assert.equal(bashHit.relocation.x,2);
assert.deepEqual(bashHit.displacements,[{key:'b1',x:4,y:0,z:0,kind:'push'}]);
assert.deepEqual(applyActionResult(bashCase,bashHit).units.map(({x,y})=>[x,y]),[[2,0],[4,0]]);
assert.equal(bashHit.changes.find(r=>r.key==='a1').patch.ap,100-bash.battle.ap);
const bashMiss=resolveMapAction(bashCase,{...action(bash),hitOutcome:'miss'});
assert.equal(bashMiss.used,true,bashMiss.error);
assert.equal(bashMiss.relocation.x,2);
assert.equal(bashMiss.displacements,undefined);

const auraSource=unit('a2','a',2,1,{status:{'map-aura:hit':{side:'ally',turns:4,area:{shape:1,radius:1,height:1},
  grants:[{key:'hit',amount:40}]}}});
const makeAccuracyState=provider=>{
  const placed=stage(3,0,wol,shift,[provider]);
  const tune=(unit,stats)=>({...unit,report:{...unit.report,stats:{...unit.report.stats,...stats}}});
  return {...placed,units:[tune(placed.units[0],{dex:120,luk:120,hit:0}),tune(placed.units[1],{dex:120,luk:120,avd:60,spd:100}),provider]};
};
const withoutAura=makeAccuracyState({...auraSource,status:{}});
const entersAura=makeAccuracyState(auraSource);
const plainHit=previewMapAction(withoutAura,action()).targets[0].hitChance;
const projectedHit=previewMapAction(entersAura,action()).targets[0].hitChance;
assert.ok(projectedHit>plainHit,'Accuracy must include auras at landing, not at the launch panel');
assert.equal(battleActionOptions(entersAura)[0].targets.find(x=>x.key==='b1').hitChance,projectedHit);
assert.equal(resolveMapAction(entersAura,action()).outcomes[0].chance,projectedHit);

console.log('Served Shift Attack and Warp-Strike+ relocate before damage and spend once; tied landings auto-select, while occupied, tall and invalid spots stay guarded.');
const pointWarp=noctis.mapMoves.find(x=>x.name==='Point-Warp');
const regular=await member({unit:'UN_FF15_P_NCTS'});
const regularWarp=regular.mapMoves.find(x=>x.name==='Point-Warp');
const ally=unit('a2','a',2,1);
for(const [report,move,test] of [[noctis,pointWarp,true],[regular,regularWarp,false]]){
  assert.equal(move?.battle?.unsupported,undefined,JSON.stringify(move?.battle));
  const state=stage(4,0,report,move,[ally]);
  const action={moveId:move.id,tile:tile(2,0)};
  const result=resolveMapAction(state,action);
  assert.equal(result.used,true,result.error);
  const after=applyActionResult(state,result),caster=after.units.find(u=>u.key==='a1'),other=after.units.find(u=>u.key==='a2');
  assert.deepEqual([caster.x,caster.y,caster.tp],[2,0,64]);
  assert.equal(caster.status.protect.rate,25);
  assert.equal(caster.status['map-stat:mnd'].delta,20);
  assert.equal(other.status['map-stat:mnd'].delta,20);
  assert.equal(other.status.barrier,undefined);
  assert.equal(other.status.barriers,undefined);
  if(test){
    assert.equal(caster.status.reraise.rate,25);
    assert.equal(other.status.shell.rate,25);
    assert.equal(other.status['map-stat:magical-wide'].delta,25);
    assert.deepEqual(caster.status.barrier,{scope:'all',reduction:50,hits:4});
  }else assert.equal(caster.status.barrier,undefined);
}
const koRule={event:'ko',side:'ally',source:'KO fixture',mutations:[{kind:'heal-percent',value:40}]};
const lowRule={event:'low-hp',threshold:10,side:'self',source:'10% HP fixture',mutations:[{kind:'heal-percent',value:50},{kind:'ct',value:25}]};
const eventKey='map-post-event:fixture';
function eventState(rule){
  const state=stage(4,0,wol,shift,[unit('a2','a',1,1,{hp:1000})]);
  return {...state,units:state.units.map(u=>u.key==='a1'?{...u,status:{[eventKey]:rule}}:u)};
}
const applyHp=(state,hp)=>applyActionResult({...state,phase:'action',acted:false},{changes:[{key:'a1',patch:{hp}}],used:true});
const low=applyHp(eventState(lowRule),500);
assert.equal(low.units.find(u=>u.key==='a1').hp,3000);
assert.equal(low.units.find(u=>u.key==='a1').ct,25);
assert.equal(applyHp(low,200).units.find(u=>u.key==='a1').hp,200);
assert.equal(applyHp(eventState(lowRule),501).units.find(u=>u.key==='a1').hp,501);
const ko=applyHp(eventState(koRule),0);
assert.equal(ko.units.find(u=>u.key==='a2').hp,3000);
assert.equal(ko.units.find(u=>u.key==='a1').status[eventKey],undefined);
assert.equal(applyHp(eventState(koRule),1).units.find(u=>u.key==='a2').hp,1000);
console.log('Point-Warp and post-event family checks passed.');
const aranea=await member({unit:'UN_FF15_P_ARNT'});
const frost=aranea.mapMoves.find(m=>m.name==='Frost Arts');
const frostState=stage(4,0,aranea,frost);
const frostResult=resolveMapAction(frostState,{moveId:frost.id,targetKey:'a1'});
assert.equal(frostResult.used,true,frostResult.error);
const frostArmed=applyActionResult(frostState,frostResult);
const armedCaster=frostArmed.units.find(u=>u.key==='a1');
assert.equal(Object.values(armedCaster.status).filter(s=>s?.event==='low-hp').length,1);
const frostTriggered=applyHp(frostArmed,500);
assert.ok(Number.isInteger(frostTriggered.units.find(u=>u.key==='a1').status['map-quicken']?.order));
assert.equal(advanceBattle({...frostTriggered,phase:'advance',activeKey:null}).activeKey,'a1');
assert.equal(Object.values(frostTriggered.units.find(u=>u.key==='a1').status).filter(s=>s?.event==='low-hp').length,0);
assert.equal(frost.battle.effectsFullyModeled,false);
console.log('Aranea (TEST) Frost Arts arms and spends the archived 10% HP Quicken once; other riders are still partial.');
