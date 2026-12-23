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
const {battleActionOptions,previewMapAction,resolveMapAction,prepareMapCast,resolvePendingMapCast}=await import(mod(
  (await asset(file)).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
async function member(params,map=true){
  const query=new URLSearchParams({mode:'2',view:'damage-inputs',...(map?{battle:'map'}:{}),...params});
  return (await (await get('/party-formation?'+query)).json()).attacker;
}
const terrain=Array.from({length:16},(_,i)=>({x:i%4,y:Math.floor(i/4),z:0}));
const engineFile=build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1];
const turn=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const {applyActionResult,createTurnState,advanceBattle}=await import(mod(
  (await asset(engineFile)).replace("'./turn-calculator.js'",JSON.stringify(turn))));
const getMove=(row,name)=>{
  const move=row.mapMoves.find(x=>x.name.match(name));
  assert.ok(move,JSON.stringify(row.mapMoves.map(x=>x.name)));
  return move;
};
const sterne=await member({unit:'UN_LW_P_STRN'});
const hazard=getMove(sterne,/^Hazard (Break|Destruction)$/);
assert.equal(hazard.battle.hpCostPercent,10);
const stat={hp:5000,atk:1000,mag:500,brv:97,fai:97,def:40,mnd:40,dex:200,luk:200,spd:90,hit:0,avd:0};
const make=(key,side,x,y,hp, moves=[])=>({key,side,x,y,hp,maxHp:5000,tp:100,maxTp:150,ap:100,maxAp:150,facing:'west',
  move:3,jump:1,agi:90,ct:key==='lead'?100:0,report:{stats:stat,moves}});
const state={...advanceBattle(createTurnState({terrain,units:[make('lead','a',1,1,1400,[hazard]),make('b1','b',2,1,4900),make('b2','b',3,1,4900)]})),phase:'action'};
const options=st=>battleActionOptions(st).find(row=>row.id===hazard.id);
const patch=(r,key)=>r.changes.find(x=>x.key===key)?.patch;
const aim={moveId:hazard.id,targetKey:'b1',hitOutcome:'hit'};
assert.equal(options(state).disabled,false,options(state).reason);
assert.equal(options(state).hpCostPercent,10);
const forecast=previewMapAction(state,aim);
assert.match(forecast.effect,/Costs 500 HP \(10% of Max HP\) once before the effects/);
assert.equal(forecast.targets.length,2);
assert.equal(state.units[0].hp,1400,'Preview never spends HP');
const result=resolveMapAction(state,aim);
assert.ok(result.used,result.error);
assert.ok(!result.fizzle);
assert.equal(patch(result,'lead').hp,900);
assert.equal(patch(result,'lead').ap,100-hazard.battle.ap);
assert.equal(patch(result,'lead').uses[hazard.id],1);
assert.ok(result.log[0].includes('spends 500 HP'),'Cost is before the hit');
for(const target of forecast.targets)assert.equal(target.endingHp,patch(result,target.key).hp);
const after=applyActionResult(state,result);
assert.equal(after.units[0].hp,900);
assert.equal(after.units[0].uses[hazard.id],1);
assert.equal(resolveMapAction(after,aim).used,false,'Cannot spend again on the same turn');
const miss=resolveMapAction(state,{...aim,hitOutcome:'miss'});
assert.ok(miss.used,miss.error);
assert.equal(patch(miss,'lead').hp,900,'Complete miss still pays once');
assert.equal(miss.outcomes.filter(x=>x.hit===false).length,2);
const unspecified=resolveMapAction(state,{moveId:hazard.id,targetKey:'b1',hitOutcomes:{b1:'hit'}});
assert.equal(unspecified.used,false);
assert.deepEqual(unspecified.changes,[],'A failed second target rolls back the entire payment');
const changed=change=>({...state,units:[{...state.units[0],...change},...state.units.slice(1)]});
for(const [change,reason] of [
  [{hp:500},/Low-HP/],[{maxHp:5001},/Fractional/],[{maxHp:undefined},/Max HP/],[{ap:0},/Not enough known AP/]
]){
  const denied=changed(change);
  assert.match(options(denied).reason,reason);
  assert.deepEqual(resolveMapAction(denied,aim).changes,[]);
}
const damagedBonus={...hazard,damageState:{rules:[{key:'hpMissing',op:'percent',max:100,value:100}],unresolved:[]}};
const startsFull=changed({hp:5000,report:{stats:stat,moves:[damagedBonus]}});
const forecastPaid=previewMapAction(startsFull,aim).targets[0];
const ordinary=previewMapAction(changed({hp:5000}),aim).targets[0];
assert.equal(forecastPaid.calculation.modifier-ordinary.calculation.modifier,10,'Forecast reads HP after payment');
const paidDamage=resolveMapAction(startsFull,aim);
assert.equal(paidDamage.outcomes[0].damage,forecastPaid.damage,'Execution also reads HP after payment');
const charged={...hazard,battle:{...hazard.battle,cast:'pending',castSpeed:30}};
const pending=changed({report:{stats:stat,moves:[charged]}});
assert.match(options(pending).reason,/payment timing/);
assert.deepEqual(prepareMapCast(pending,aim).changes,[]);
const exdeath=await member({unit:'UN_FF5_P_EXDT',subjob:'JB_LW_MKN_DARK'});
const spell=getMove(exdeath,/^Hazard Spell$/);
assert.equal(spell.battle.hpCostPercent,10);
const buffState=changed({report:{...exdeath,stats:stat,moves:[spell]}});
const buff=resolveMapAction(buffState,{moveId:spell.id,targetKey:'lead'});
assert.ok(buff.used,buff.error);
assert.equal(patch(buff,'lead').hp,900);
assert.equal(patch(buff,'lead').tp,100-spell.battle.tp);
assert.equal(patch(buff,'lead').uses[spell.id],1);
assert.ok(Object.keys(patch(buff,'lead').status).some(k=>k.startsWith('map-stat:mag')));
console.log('Archived HP costs: AoE hits, miss, before-damage state, atomic rejection and self buff.');
