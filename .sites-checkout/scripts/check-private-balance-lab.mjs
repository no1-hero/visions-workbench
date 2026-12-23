import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {privateLabFetch,readLabRecipes} from './private-balance-lab.mjs';

const data=text=>'data:text/javascript;base64,'+Buffer.from(text).toString('base64');
const worker=(await import(data(await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8')))).default;
const recipes=await readLabRecipes(process.argv[2]);
const DB={prepare(){return {bind(){return this;},async first(){return null;}};},async batch(rows){return rows.map(()=>({results:[]}));}};
const base=req=>worker.fetch(req,{DB});
const lab=privateLabFetch(base,recipes);
const get=(path,serve=lab)=>serve(new Request('http://localhost'+path));
const asset=async name=>{const r=await get('/'+name);assert.equal(r.status,200,name);return r.text();};
const calcAsset='damage-calc.map-parity-v3.js';
const calcUrl=data(await asset(calcAsset));
const {calculateWorkshopDamage,abilityStartingInputs}=await import(calcUrl);
const healing=data((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(data(await asset('calculator-inputs.js')))));
const {battleActionOptions,previewMapAction,resolveMapAction}=await import(data((await asset('map-turn-actions.v47.js'))
  .replace("'./"+calcAsset+"'",JSON.stringify(calcUrl)).replace("'./battle-calculators.js'",JSON.stringify(healing))));
const {applyActionResult,createTurnState,advanceBattle,finishFacing}=await import(data((await asset('map-turn-engine.v19.js')).replace("'./turn-calculator.js'",JSON.stringify(data((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(data(await asset('calculator-inputs.js')))))))));
const path=(id,map=false)=>'/party-formation?mode=4&view=damage-inputs&unit='+id+(map?'&battle=map':'');
const report=async (id,map)=>{const res=await get(path(id,map));assert.equal(res.status,200,id);const out=await res.json();assert.deepEqual(out.unresolvedSlots,[]);return out.attacker;};
assert.equal((await get('/__private-balance-lab',base)).status,404);
assert.equal((await get('/__private-balance-lab')).status,200);
assert.equal((await get(path('UN_LAB_UNKNOWN'))).status,404);
const foe=await report('UN_LW_P_ENBT',true);
const calcFoe=await report('UN_LW_P_ENBT',false);
const team={};
const forecasts={};
for(const recipe of recipes.values()){
  const map=await report(recipe.id,true), orig=await report(recipe.base,true), calc=await report(recipe.id,false);
  assert.equal(calc.id,recipe.id);
  assert.equal(map.lab.tag,'unconfirmed');
  assert.equal(orig.id,recipe.base);
  assert.equal(orig.lab,undefined);
  assert.equal(map.battle.initialAp,orig.battle.initialAp+(recipe.initialApDelta??0));
  assert.equal(map.battle.initialApPercent,orig.battle.initialApPercent);
  const pub=await (await get(path(recipe.id),base)).json();
  assert.equal(pub.attacker,null,'Published Worker cannot resolve private variants.');
  team[recipe.id]={map,orig};
  const lb=calc.moves.find(x=>x.isLimitBreak)||calc.moves.find(x=>x.id.startsWith('SK_LB_'));
  assert.ok(lb?.formulaKnown,recipe.name+' has a Calculator LB');
  const inputs=abilityStartingInputs(calc,lb,calcFoe);
  const n=calculateWorkshopDamage(inputs).total;
  assert.ok(Number.isFinite(n)&&n>0,recipe.name+' has a numeric Calculator forecast');
  forecasts[recipe.name]={ability:lb.name,damage:n};
}
const tile=(x,y)=>({x,y,z:0});
const terrain=Array.from({length:4},(_,x)=>Array.from({length:4},(_,y)=>tile(x,y))).flat();
const unit=(r,key,side,x,y)=>({key,side,label:r.name,x,y,agi:r.stats.spd,move:r.stats.mov,jump:r.stats.jmp,
 hp:r.stats.hp,maxHp:r.stats.hp,ap:r.battle.initialAp,maxAp:r.stats.ap,tp:r.stats.mp,maxTp:r.stats.mp,
 facing:side==='b'?'west':'east',report:{...r,moves:r.mapMoves}});
const setup=(r,distance=1)=>advanceBattle(createTurnState({terrain,units:[{...unit(r,'a1','a',0,0),ct:100},unit(foe,'b1','b',distance,0)]}));
const actor=s=>s.units.find(u=>u.key==='a1');
const options=(s,id)=>battleActionOptions(s).find(x=>x.id===id);
const apGate=(s,id)=>{const row=options(s,id);assert.ok(row,id+' not present');return !row.disabled;};
function action(s,id,target='b1'){
  const plan={moveId:id,targetKey:target,hitOutcome:'hit'};
  const preview=previewMapAction(s,plan);
  assert.ok(preview.targets.length,JSON.stringify(preview));
  const result=resolveMapAction(s,plan);
  assert.equal(result.used,true,JSON.stringify(result));
  let next=applyActionResult(s,result);
  if(next.phase==='move')next=moveSkip(next);
  return {s:next,result};
}
// The fixture waits out enemy turns without adding AP, haste or a second action.
const moveSkip=s=>({...s,phase:'facing'});
function nextTurn(s){
  let next=advanceBattle(finishFacing(s,'east'));
  while(next.activeKey!=='a1'){
    next=advanceBattle(finishFacing(moveSkip(next),'west'));
  }
  return next;
}
const id={
 b:'SK_LB_NIER_N2TB_B',j:'SK_NIER_EC_N2TB_A_01B',a:'SK_LB_NIER_N2TA',
 p:'SK_LB_NIER_N2TB_01',t:'SK_NIER_EC_N2TB_01_C_02B',n:'SK_LB_NIER_N9TS_B'
};
const results={};
{
 const {map,orig}=team.UN_LAB_NIER_2B;
 let o=nextTurn(action(setup(orig),id.j).s);
 assert.equal(actor(o).ap,20);
 assert.equal(apGate(o,id.b),false);
 let s=setup(map);
 const first=action(s,id.j);
 const second=action(nextTurn(first.s),id.b);
 assert.equal(actor(first.s).ap,35);
 assert.equal(actor(second.s).ap,7);
 results['2B (TEST)']={open:actor(s).ap,afterShockWavePlus:actor(first.s).ap,afterLimit:actor(second.s).ap,originalAfterShockWavePlus:actor(o).ap};
}
{
 const {map,orig}=team.UN_LAB_NIER_A2;
 let s=setup(map), o=setup(orig);
 const move=map.mapMoves.find(m=>m.name==='Survival Field');
 const barrier=map.mapMoves.find(m=>m.name==='Barrier Deployment');
 const barrierReason=options(s,barrier.id).reason;
 assert.equal(options(s,id.a).ap,44);
 assert.equal(apGate(s,id.a),false);
 const a=action(s,move.id,'a1'), b=action(o,move.id,'a1');
 const after=nextTurn(a.s), before=nextTurn(b.s);
 assert.equal(apGate(before,id.a),true);
 const lb=action(after,id.a);
 assert.equal(actor(lb.s).ap,7);
 results['A2 (TEST)']={open:actor(s).ap,afterSurvivalField:actor(after).ap,afterLimit:actor(lb.s).ap,originalAfterSurvivalField:actor(before).ap,barrierReason,unsupported:lb.result.unsupported};
}
{
 const {map}=team.UN_LAB_NIER_2P;
 const s=setup(map), first=action(s,id.t,'a1'), second=action(nextTurn(first.s),id.p);
 assert.equal(actor(first.s).ap,44);
 assert.equal(actor(second.s).ap,1);
 results['2P (TEST)']={open:actor(s).ap,afterTracer:actor(first.s).ap,afterLimit:actor(second.s).ap,unsupported:first.result.unsupported};
}
{
 const {map}=team.UN_LAB_NIER_9S;
 const s=setup(map), lb=options(s,id.n);
 assert.equal(lb.ap,28);
 assert.ok(actor(s).ap>=lb.ap);
 assert.equal(map.mapMoves.find(m=>m.id===id.n).attackType,0);
 const used=action(s,id.n);
 assert.equal(actor(used.s).ap,4);
 const target=used.s.units.find(row=>row.key==='b1');
 assert.equal(target.chains.type,null,'Type-free damage does not build a type chain.');
 assert.equal(target.chains.element?.key,'eth','Lightning still builds its elemental chain.');
 results['9S (TEST)']={open:actor(s).ap,limitCost:lb.ap,afterLimit:actor(used.s).ap,unsupported:used.result.unsupported};
}
console.log(JSON.stringify({forecasts,results},null,2));
