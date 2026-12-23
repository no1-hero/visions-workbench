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
const terrain=Array.from({length:25},(_,i)=>({x:i%5,y:Math.floor(i/5),z:0}));
const body=(key,side,x,y,hp)=>({key,side,x,y,hp,maxHp:20000,tp:100,maxTp:100,ap:100,maxAp:100,
  report:{stats:{hp:20000,def:0,mnd:0,mag:500,atk:500,brv:97,fai:97},moves:[]}});
const cases=[
  ['UN_DQTC_P_ZOMA','SK_DQTC_ZOMA_M_1',30],
  ['UN_F13L_P_NOEL','SK_F13L_NOEL_S_1',100]
];
for(const [unit,id,percent] of cases){
  const report=await member({unit});
  const move=report.mapMoves.find(m=>m.id===id);
  assert.equal(move?.battle?.hpDrainPercent,percent,id);
  const lead={...body('lead','a',2,2,1000),report:{...report,moves:report.mapMoves}};
  const enemy=body('enemy','b',3,2,20000);
  const state={terrain,activeKey:'lead',phase:'action',units:[lead,enemy]};
  const aim={moveId:id,targetKey:'enemy',hitOutcome:'hit'};
  assert.ok(!battleActionOptions(state).find(x=>x.id===id)?.disabled);
  const outcome=resolveMapAction(state,aim);
  assert.ok(outcome.used,outcome.error);
  const damage=outcome.outcomes.find(row=>row.key==='enemy')?.damage;
  assert.ok(damage>0&&damage<19000,JSON.stringify(outcome.outcomes));
  const gained=outcome.changes.find(row=>row.key==='lead')?.patch.hp-1000;
  assert.equal(gained,Math.floor(damage*percent/100));
}
const mage=await member({unit:'UN_LW_P_GRGS',subjob:'JB_LW_BLM_WIND'});
const osmose=mage?.mapMoves.find(m=>m.name==='Osmose');
assert.equal(osmose?.battle?.unsupported,'TP absorption is not modeled.');
assert.equal(osmose?.battle?.hpDrainPercent,undefined);
const thief=await member({unit:'UN_LW_P_VNLA'});
const ap=thief.mapMoves.find(m=>m.name==='Seize AP');
assert.equal(ap?.battle?.unsupported,'AP absorption is not modeled.');
const mont=await member({unit:'UN_LW_P_MONT_10'});
const scourge=mont.mapMoves.find(m=>m.name==='Realmscourge');
assert.equal(scourge?.battle?.unsupported,'This HP absorption rate is not modeled.');
assert.equal(scourge?.battle?.hpDrainPercent,undefined);
console.log('Archived Psycannon and Drain Edge execute with 30% and 100% HP absorption; AP/TP absorption and unclear text stay gated.');
