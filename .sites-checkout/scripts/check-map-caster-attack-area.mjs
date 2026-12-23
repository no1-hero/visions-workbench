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
const terrain=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:i===23?3:0}));
const body=(key,side,x,y,hp=5000)=>({key,side,x,y,hp,maxHp:5000,tp:100,maxTp:100,ap:100,maxAp:100,
  report:{stats:{hp:5000,mag:500,atk:500,brv:97,fai:97},moves:[]}});
for(const [unit,id] of [
  ['UN_FF7_P_CLUD','SK_FF7_EC_CLUD_A_01B'],
  ['UN_LW_P_AMNR_01','SK_LW_AMNR_01_M_3']
]){
  const report=await member({unit});
  const move=report.mapMoves.find(m=>m.id===id);
  assert.ok(move?.battle?.casterAttackArea,id);
  assert.equal(move.size,'area');
  assert.equal(move.battle.affectedSide,'enemy');
  const lead={...body('lead','a',2,2),report:{...report,moves:report.mapMoves}};
  const state={terrain,activeKey:'lead',phase:'action',units:[lead,
    body('ally','a',2,1),body('b1','b',4,2),body('b2','b',3,1),
    body('too-high','b',2,3),body('far','b',5,2),body('ko','b',1,2,0)]};
  const chosen=battleActionOptions(state).find(x=>x.id===id);
  assert.equal(chosen.disabled,false);
  assert.equal(chosen.autoTargetSelf,true);
  assert.deepEqual(chosen.targets.map(x=>x.key),['lead']);
  const aim={moveId:id,targetKey:'lead'};
  const forecast=previewMapAction(state,aim);
  assert.deepEqual(forecast.targets.map(x=>x.key),['b1','b2']);
  assert.ok(forecast.targets.every(x=>x.damage>0),JSON.stringify(forecast));
  const result=resolveMapAction(state,{...aim,hitOutcome:'hit'});
  assert.equal(result.used,true,result.error);
  assert.deepEqual(result.outcomes.filter(x=>x.hit).map(x=>x.key),['b1','b2']);
  assert.equal(result.changes.find(x=>x.key==='lead').patch.ap,100-move.battle.ap);
  assert.equal(result.changes.find(x=>x.key==='lead').patch.uses[id],1);
  for(const target of forecast.targets)assert.equal(result.changes.find(x=>x.key===target.key).patch.hp,target.endingHp);
  assert.ok(mapPossibleAttacks(state,'b1').attackers.some(x=>x.attacks.some(m=>m.id===id)));
  assert.ok(!mapPossibleAttacks(state,'too-high').attackers.some(x=>x.attacks.some(m=>m.id===id)));
  for(const bad of [{targetKey:'b1'},{targetKey:'ally'},{targetKey:'lead',tile:{x:3,y:2}},{targetKeys:['lead','b1']}])
    assert.deepEqual(resolveMapAction(state,{moveId:id,...bad,hitOutcome:'hit'}).changes,[]);
  const alone={...state,units:state.units.filter(x=>!['b1','b2'].includes(x.key))};
  assert.match(battleActionOptions(alone).find(x=>x.id===id).reason,/No enemy is in range and height/);
}
console.log('Caster-centered enemy-only area, elevation, allies/KO exclusion, forecasts, threats and once-per-use AP verified.');

const psaro=await member({unit:'UN_DQTC_P_PSAR',subjob:'JB_LW_SAM_FIRE'});
const night=psaro.mapMoves.find(m=>m.name==='Nightveil');
assert.equal(night.battle.affectedSide,'any');
assert.equal(night.battle.allowAffectSelf,false);
const lead={...body('lead','a',2,2),report:{...psaro,moves:[night]}};
const state={terrain,activeKey:'lead',phase:'action',units:[lead,
  body('ally','a',2,1),body('enemy','b',3,2),body('too-high','b',2,3),body('far','b',4,2),body('ko','b',1,2,0)]};
const option=battleActionOptions(state)[0];
assert.equal(option.autoTargetSelf,true);
assert.equal(option.affectedSide,'any');
const aim={moveId:night.id,targetKey:'lead'};
const preview=previewMapAction(state,aim);
assert.deepEqual(preview.targets.map(x=>x.key),['ally','enemy']);
const result=resolveMapAction(state,{...aim,hitOutcome:'hit'});
assert.equal(result.used,true,result.error);
assert.deepEqual(result.outcomes.filter(x=>x.hit).map(x=>x.key),['ally','enemy']);
assert.equal(result.changes.find(x=>x.key==='lead').patch.hp,undefined);
assert.equal(result.changes.find(x=>x.key==='lead').patch.ap,100-night.battle.ap);
console.log('Nightveil: caster anchors the area; allies and enemies can be hit, never the caster.');

const exdeath=await member({unit:'UN_FF5_P_EXDT'});
const earth=exdeath.mapMoves.find(m=>m.name==='Earth Shaker');
assert.ok(earth?.battle.casterAttackArea&&earth.battle.excludesFloat);
const floating={...body('floating','b',2,1),status:{float:{turns:2}}};
const innate={...body('innate','b',3,2),status:{floatInnate:true}};
const ordinary=body('grounded','b',2,0);
const floatState={...state,units:[{...lead,report:{...exdeath,moves:[earth]}},floating,innate,ordinary]};
const earthAim={moveId:earth.id,targetKey:'lead'};
assert.deepEqual(previewMapAction(floatState,earthAim).targets.map(x=>x.key),['grounded']);
assert.deepEqual(resolveMapAction(floatState,{...earthAim,hitOutcome:'hit'}).outcomes.filter(x=>x.hit).map(x=>x.key),['grounded']);
assert.deepEqual(previewMapAction({...floatState,units:[lead,floating,innate,ordinary]},aim).targets.map(x=>x.key),['floating','innate']);
console.log('Explicit archive Float exclusion skips both timed and innate Float; ordinary geometry is unaffected.');
