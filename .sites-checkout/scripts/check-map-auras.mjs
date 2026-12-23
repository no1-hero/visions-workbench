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
const {battleActionOptions,previewMapAction,resolveMapAction,effectiveReport}=await import(mod(
  (await asset(file)).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
async function member(params,map=true){
  const query=new URLSearchParams({mode:'2',view:'damage-inputs',...(map?{battle:'map'}:{}),...params});
  return (await (await get('/party-formation?'+query)).json()).attacker;
}
const report=await member({unit:'UN_LW_P_GRSR_03'});
const maiden=report.mapMoves.find(move=>move.name==='Unfalling Maiden');
assert.ok(maiden?.battle.effectsFullyModeled,JSON.stringify(maiden?.battle));
const auras=maiden.battle.effectsPlan.filter(step=>step.op==='grant-aura');
assert.deepEqual(auras.map(step=>step.grants.map(grant=>[grant.key,grant.amount])),[[['physical-dr',40]],[['hit',40]]]);
assert.ok(auras.every(step=>step.area.height===1&&step.turns===4));
const attack=(await member({unit:'UN_FF7_P_CLUD'})).mapMoves.find(move=>move.name==='Normal Attack');
const terrain=[];
for(let x=0;x<9;x++)for(let y=0;y<8;y++)terrain.push({x,y,z:x===2&&y===3?2:x===1&&y===2?null:0});
const base={stats:{hit:5,pdr:10,hp:10000,atk:1000,mag:500,def:0,mnd:0,dex:200,luk:200,avd:0,spd:100,brv:97,fai:97},moves:[]};
const body=(key,side,x,y)=>({key,side,x,y,hp:10000,maxHp:10000,tp:100,maxTp:100,ap:100,maxAp:100,
  facing:'west',report:base});
const provider={...body('source','a',1,1),report:{...base,moves:[maiden]}};
const close=body('near','a',1,3), high=body('high','a',2,3), far=body('far','a',5,2), enemy={...body('striker','b',1,4),report:{...base,moves:[attack]}};
const opening={terrain,activeKey:provider.key,phase:'action',units:[provider,close,high,far,enemy]};
const choice={moveId:maiden.id,targetKey:provider.key};
assert.equal(battleActionOptions(opening).find(x=>x.id===maiden.id).autoTargetSelf,true);
const preview=previewMapAction(opening,choice);
assert.match(preview.targets[0].buffEffects.join(' '),/Physical DR \+40 aura/);
const cast=resolveMapAction(opening,choice);
assert.equal(cast.used,true,cast.error);
assert.equal(cast.changes.length,1,'No copied recipient statuses');
const patch=cast.changes[0].patch;
assert.equal(patch.tp,64);
assert.equal(patch.uses[maiden.id],1);
assert.ok(patch.status.courage);
assert.deepEqual(patch.status['after-hit-heal'],{threshold:50,rate:40,source:'Unfalling Maiden',turns:3,inclusive:true});
const castState={...opening,units:[{...provider,...patch},...opening.units.slice(1)]};
assert.equal(effectiveReport(close,castState).stats.hit,45,'Missing intervening tile does not block aura');
assert.equal(effectiveReport(close,castState).stats['physical-dr'],50,'Base DR and aura use same stat');
assert.equal(effectiveReport(high,castState).stats.hit,5,'Height holds');
assert.equal(effectiveReport(far,castState).stats.hit,5,'Outside footprint');
assert.equal(effectiveReport(enemy,castState).stats.hit,5,'Enemy outside recipient category');
assert.equal(effectiveReport({...far,x:3,y:1},castState).stats.hit,45,'Entering gains the aura immediately');
assert.equal(effectiveReport({...close,x:7,y:7},castState).stats.hit,5,'Leaving loses the aura immediately');
assert.equal(effectiveReport(close,{...castState,units:[{...provider,...patch,hp:0},...opening.units.slice(1)]}).stats.hit,5,'KO source no longer grants aura');
const sideSwap={...castState,units:[{...provider,status:{'map-aura:enemy':{side:'enemy',turns:4,area:{shape:1,radius:4,height:1},grants:[{key:'hit',amount:-10}]}}},...opening.units.slice(1)]};
assert.equal(effectiveReport(enemy,sideSwap).stats.hit,-5,'Debuff aura affects enemies only');
assert.equal(effectiveReport(close,sideSwap).stats.hit,5);
const attackChoice={moveId:attack.id,targetKey:close.key};
const before=previewMapAction({...opening,activeKey:enemy.key},attackChoice).targets[0];
const after=previewMapAction({...castState,activeKey:enemy.key},attackChoice).targets[0];
assert.ok(after.damage<before.damage,JSON.stringify({before,after}));
const double={...castState,units:[...castState.units,{...provider,...patch,key:'another',x:2,y:1}]};
assert.ok(effectiveReport(close,double).auraConflicts.includes('physical-dr'));
assert.match(previewMapAction({...double,activeKey:enemy.key},attackChoice).targets[0].forecastError,/stacking is not verified/);

const nearSource={...enemy,x:2,y:1};
const sourceChoice={moveId:attack.id,targetKey:provider.key};
let trigger={...castState,activeKey:enemy.key,units:[castState.units[0],...castState.units.slice(1,-1),nearSource]};
const damage=previewMapAction(trigger,sourceChoice).targets[0].damage;
assert.ok(damage>0&&damage<5000);
trigger={...trigger,units:[{...trigger.units[0],hp:5000+damage},...trigger.units.slice(1)]};
const hit=resolveMapAction(trigger,{...sourceChoice,hitOutcome:'hit'});
assert.equal(hit.used,true,hit.error);
const healed=hit.changes.find(x=>x.key===provider.key).patch;
assert.equal(healed.hp,9000,'40% Max HP healed once at exactly 50%');
assert.equal(healed.status['after-hit-heal'],false);
const again={...trigger,units:[{...trigger.units[0],...healed,hp:5000+damage},...trigger.units.slice(1)]};
const second=resolveMapAction(again,{...sourceChoice,hitOutcome:'hit'});
assert.ok(second.changes.find(x=>x.key===provider.key).patch.hp<=5000,'One-use heal does not retrigger');

const turn=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const {applyActionResult,finishFacing}=await import(mod((await asset('map-turn-engine.v19.js')).replace("'./turn-calculator.js'",JSON.stringify(turn))));
let driven={...opening,units:opening.units.map(u=>({...u,agi:100,move:3,ct:100,turns:0,status:{}})),
  sides:['a','b'],evocation:{a:0,b:0},log:[],tick:1,statusTouched:[]};
driven=finishFacing(applyActionResult(driven,cast),'north');
const providerAfter=()=>driven.units.find(u=>u.key===provider.key);
assert.equal(providerAfter().status['after-hit-heal'].turns,3,'Casting does not consume a duration tick');
for(let i=0;i<3;i++)driven=finishFacing({...driven,phase:'facing',activeKey:provider.key,statusTouched:[]},'north');
assert.equal(providerAfter().status['after-hit-heal'],undefined,'Heal expires on provider turns');
assert.equal(effectiveReport(close,driven).stats.hit,45,'Aura outlasts independent heal trigger');
driven=finishFacing({...driven,phase:'facing',activeKey:provider.key,statusTouched:[]},'north');
assert.equal(effectiveReport(close,driven).stats.hit,5,'Aura expires on provider turns');

console.log('Archived Unfalling Maiden verifies live aura proximity without sight, dynamic movement/KO, allegiance, combat mitigation and one-time heal state.');

const summer=await member({unit:'UN_LW_P_AMNR_01'});
const playing=summer.mapMoves.find(move=>move.id==='SK_LW_AMNR_01_S_2');
assert.ok(playing);
assert.equal(playing.battle.effectsFullyModeled,false,'wide-area DR aura is still unsupported');
const bath={...provider,report:{...provider.report,moves:[playing]}};
const beach={...opening,units:[bath,close,high,far,enemy]};
const swimming=resolveMapAction(beach,{moveId:playing.id,targetKey:bath.key});
assert.ok(swimming.used,swimming.error);
assert.equal(swimming.changes.length,1);
const swimPatch=swimming.changes[0].patch;
assert.equal(swimPatch.tp,74);
assert.equal(swimPatch.uses[playing.id],1);
const grant=swimPatch.status['map-aura:SK_LW_AMNR_01_S_2_B'];
assert.deepEqual(grant.grants.map(row=>[row.key,row.amount]),[['physical-dr',40]]);
assert.deepEqual(grant.area,{shape:1,radius:4,height:2});
assert.equal(grant.turns,4);
assert.equal(swimPatch.status['map-aura:SK_LW_AMNR_01_S_2_C'],undefined);
assert.equal(swimPatch.status['map-boost:def:BUFF_LW_AMNR_01_S_2_1_AD1'].delta,25);
const protectedBeach={...beach,units:[{...bath,...swimPatch},...beach.units.slice(1)]};
for(const ally of [close,high])assert.equal(effectiveReport(ally,protectedBeach).stats['physical-dr'],50);
for(const other of [far,enemy])assert.equal(effectiveReport(other,protectedBeach).stats['physical-dr'],undefined);
const attackBeach=(state,hitOutcome)=>{
  const result=resolveMapAction({...state,activeKey:enemy.key}, {...attackChoice,hitOutcome});
  assert.ok(result.used,result.error);
  return result.outcomes[0].damage;
};
assert.ok(attackBeach(protectedBeach,'hit')<attackBeach(beach,'hit'));
const relocated={...protectedBeach,units:protectedBeach.units.map(u=>u.key===bath.key?{...u,x:8,y:7}:u)};
assert.equal(attackBeach(relocated,'hit'),attackBeach(beach,'hit'));
let late={...protectedBeach,sides:['a','b'],log:[],casting:[],statusTouched:[],units:protectedBeach.units.map(u=>
  ({...u,agi:100,move:3,ct:100,turns:0}))};
for(let n=0;n<4;n++)late=finishFacing({...late,phase:'facing',activeKey:bath.key,statusTouched:[]},'north');
assert.equal(late.units.find(u=>u.key===bath.key).status['map-aura:SK_LW_AMNR_01_S_2_B'],undefined);
assert.equal(effectiveReport(close,late).stats['physical-dr'],undefined);
console.log('Playing in the Sea: verified physical DR aura now applies on a partial move; scope, height, actual damage, movement and expiry pass.');
