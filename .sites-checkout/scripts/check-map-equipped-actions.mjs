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
const ramza='UN_FFT_P_RAMZ', outfit='AF_ARM_FFT_RAMZ_1', entrust='SK_ARM_FFT_RAMZ_1_1';
const bells='AF_ACC_LW_ZIZA_1', revitalize='SK_ACC_LW_ZIZA_1_1';
const geared=await member({unit:ramza,gear3:outfit});
const move=geared.mapMoves.find(x=>x.id===entrust);
assert.equal(move?.source?.id,outfit);
assert.equal(move.source.slot,'gear3');
assert.equal(move.battle.effectsFullyModeled,true);
const naked=await member({unit:ramza});
const swapped=await member({unit:ramza,gear3:bells});
const wrongSlot=await member({unit:ramza,gear1:outfit});
for(const report of [naked,swapped,wrongSlot])assert.ok(!report.mapMoves.some(x=>x.id===entrust));
assert.equal(swapped.mapMoves.find(x=>x.id===revitalize)?.battle.effects[0].rate,25);
const duplicate=await member({unit:ramza,gear3:'AF_ACC_LW_MONT_1'});
assert.match(duplicate.mapMoves.find(x=>x.id==='SK_ACC_LW_MONT_1_1')?.battle.unsupported??'',/stacks/);
const staff='AF_LW_ROD_004', cura='SK_LW_ROD_004_5';
const mage={unit:'UN_LW_P_MDNA',gear1:staff};
const caster=await member(mage);
assert.equal(caster.mapMoves.find(x=>x.id===cura)?.source.id,staff);
assert.equal((await member(mage,false)).moves.find(x=>x.id===cura)?.heal?.value,120);
const terrain=Array.from({length:36},(_,i)=>({x:i%6,y:Math.floor(i/6),z:0}));
const body=(key,side,x,y)=>({key,side,x,y,hp:500,maxHp:5000,tp:30,maxTp:120,ap:20,maxAp:100,
  report:{stats:{mag:500,fai:97},moves:[]}});
const stateFor=m=>({terrain,activeKey:'lead',phase:'action',units:[
  {...body('lead','a',1,1),report:{...m,stats:{mag:500,fai:97},moves:m.mapMoves}},
  body('ally','a',2,1),body('splash','a',2,2),body('far','a',5,5),body('enemy','b',3,1)]});
const patch=(r,key)=>r.changes.find(x=>x.key===key)?.patch;
const state=stateFor(geared);
assert.deepEqual(battleActionOptions(state).find(x=>x.id===entrust).targets.map(x=>x.key).sort(),['ally','splash']);
const result=resolveMapAction(state,{moveId:entrust,targetKey:'ally'});
assert.equal(result.used,true,result.error);
assert.equal(patch(result,'ally').tp,55);
assert.equal(patch(result,'lead').tp,10);
assert.equal(patch(result,'lead').uses[entrust],1);
for(const key of ['splash','enemy','far'])assert.equal(patch(result,key),undefined);
const stage=stateFor(caster);
stage.units[0].tp=44;
const aim={moveId:cura,targetKey:'ally'};
const forecast=previewMapAction(stage,aim);
const cast=prepareMapCast(stage,aim);
assert.equal(cast.used,true,cast.error);
assert.equal(patch(cast,'lead').tp,13);
assert.equal(patch(cast,'ally'),undefined);
const healed=resolvePendingMapCast(stage,cast.cast,{});
assert.equal(healed.used,true,healed.error);
for(const key of ['ally','splash']){
  assert.ok(patch(healed,key).hp>500);
  assert.equal(patch(healed,key).hp,forecast.targets.find(x=>x.key===key).endingHp);
}
assert.equal(patch(healed,'enemy'),undefined);
assert.equal(patch(healed,'lead')?.tp,undefined);
console.log('Equipment provenance, legality, use and TP spending, Entrust, charged Cura, and unsupported stacking/tick behavior verified.');

const tc=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const enginePath=build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1];
const {createTurnState,advanceBattle,applyActionResult,finishFacing}=await import(mod(
  (await asset(enginePath)).replace("'./turn-calculator.js'",JSON.stringify(tc))));
const rev=swapped.mapMoves.find(x=>x.id===revitalize);
const turnUnit={...body('lead','a',1,1),agi:100,move:3,jump:1,ct:100,maxAp:103,ap:0,report:{...swapped,moves:[rev]}};
const ready=advanceBattle(createTurnState({terrain,units:[turnUnit]}));
const revCast=resolveMapAction(ready,{moveId:rev.id,targetKey:'lead'});
assert.ok(revCast.used,revCast.error);
assert.equal(patch(revCast,'lead').ap,Math.floor(rev.battle.tp/2));
assert.equal(patch(revCast,'lead').status['map-ap-auto-restore'].turns,3);
const spent=finishFacing({...applyActionResult(ready,revCast),phase:'facing'},'south');
let turn=spent;
for(let i=1;i<=4;i++){
  const start=advanceBattle(turn);
  assert.equal(start.units[0].ap,turn.units[0].ap+(i<=3?25:0));
  turn=finishFacing({...start,phase:'facing'},'south');
}
const pre={...ready,units:[{...ready.units[0],status:{'map-ap-auto-restore':{rate:90,turns:2,source:'fixture'}}}]};
assert.equal(patch(resolveMapAction(pre,{moveId:rev.id,targetKey:'lead'}),'lead').status['map-ap-auto-restore'].rate,25);
assert.equal(advanceBattle({...spent,units:[{...spent.units[0],ap:99}]}).units[0].ap,103);
const nine=await member({unit:'UN_NIER_P_N9TS'});
const neural=nine.mapMoves.find(row=>row.name==='Neural Hacking');
assert.equal(neural?.battle.casterApAutoRestore?.rate,10);
const nstate={...stateFor(nine),units:stateFor(nine).units.map(x=>x.key==='lead'?{...x,ap:100,facing:'east'}:{...x,facing:'west'})};
const nmiss=resolveMapAction(nstate,{moveId:neural.id,targetKey:'enemy',hitOutcome:'miss'});
assert.ok(nmiss.used,nmiss.error);
assert.equal(patch(nmiss,'lead').status['map-ap-auto-restore'].turns,3);
assert.equal(patch(nmiss,'lead').status.barrier,undefined);
assert.equal(patch(nmiss,'enemy'),undefined);
console.log('AP Auto-Restore: Revitalize pulses three times; overwrite, floor and cap; Neural Hacking grants even on a miss.');
