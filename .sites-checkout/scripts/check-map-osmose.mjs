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
const {battleActionOptions,previewMapAction,resolveMapAction,prepareMapCast,previewPendingMapCast,resolvePendingMapCast,mapActionEntry}=await import(mod(
  (await asset(file)).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
async function member(params,map=true){
  const query=new URLSearchParams({mode:'2',view:'damage-inputs',...(map?{battle:'map'}:{}),...params});
  return (await (await get('/party-formation?'+query)).json()).attacker;
}
const [rosa,mediena,roy]=await Promise.all([
  member({unit:'UN_FF4_P_ROSA',subjob:'JB_LW_BLM_ICE'}),
  member({unit:'UN_LW_P_MDNA',subjob:'JB_LW_BLM_ICE'}),
  member({unit:'UN_FMAM_P_ROYM',subjob:'JB_LW_BLM_FIRE'})
]);
const osmose=report=>report.mapMoves.find(r=>r.id==='SK_LW_BLM_M_2');
const move=osmose(rosa);
for(const row of [move,osmose(mediena),osmose(roy)]){
  assert.equal(row?.battle?.resourceDrain,'tp');
  assert.equal(row.mode,'magical');
  assert.equal(row.baseStat,'mag');
  assert.equal(row.modifier,20);
  assert.deepEqual(row.weights,[30,20,10]);
  assert.equal(row.battle.castSpeed,360);
  assert.equal(row.battle.uses,6);
  assert.equal(row.battle.effectsFullyModeled,true);
  assert.equal(mapActionEntry(row).phases.impact.damage.formulaResourceDamage,'magical');
}
const terrain=Array.from({length:36},(_,i)=>({x:i%6,y:Math.floor(i/6),z:0}));
const stats={hp:3000,atk:9999,mag:500,spd:100,dex:100,luk:100,brv:0,fai:50,dmax:9999,ap:200,mp:500};
const guards={barrier:{scope:'all',hits:2,reduction:100},courage:{rate:1},reraise:{rate:30}};
const actor={key:'a',side:'a',x:1,y:1,hp:3000,maxHp:3000,ap:100,maxAp:200,tp:10,maxTp:500,facing:'east',
  report:{stats,element:2,offense:{},criticalDamage:{effective:25},moves:[move]}};
const target={key:'b',side:'b',x:3,y:1,hp:3000,maxHp:3000,ap:90,maxAp:200,tp:3,maxTp:500,status:guards,facing:'west',
  report:{stats:{...stats,def:100,mnd:0,ama:0,uar:0},element:7}};
const state={terrain,units:[actor,target],activeKey:'a',phase:'action'};
const action={moveId:move.id,targetKey:'b'};
assert.equal(prepareMapCast(state,{...action,targetKey:'a'}).used,false);
assert.equal(prepareMapCast({...state,units:[{...actor,ap:11},target]},action).used,false);
assert.equal(prepareMapCast({...state,units:[actor,{...target,x:5}]},action).used,false,'out-of-range at queue');
assert.equal(prepareMapCast({...state,units:[{...actor,uses:{[move.id]:6}},target]},action).used,false);
const queued=prepareMapCast(state,action);
assert.equal(queued.used,true,queued.error);
assert.deepEqual(queued.changes,[{key:'a',patch:{ap:88,uses:{[move.id]:1}}}]);
const paid={...actor,...queued.changes[0].patch};
const relocated={...target,x:5};
const release={...state,units:[paid,relocated]};
const base=previewPendingMapCast(release,queued.cast).targets[0];
assert.equal(base.resourceForecast.loss,3);
assert.equal(base.resourceForecast.gain,112,'(500 MAG + 30 DEX + 20 AGI + 10 Luck) × 20% × 100% combined Faith');
assert.equal(base.damage,undefined);
const cast=(st,hitOutcome)=>resolvePendingMapCast(st,queued.cast,{hitOutcome});
const hit=cast(release,'hit');assert.equal(hit.used,true,hit.error);
assert.deepEqual(hit.changes,[{key:'b',patch:{tp:0}},{key:'a',patch:{tp:122}}]);
assert.deepEqual(cast(release,'miss').changes,[]);
const extra=previewPendingMapCast({...release,units:[paid,{...relocated,tp:0}]},queued.cast).targets[0].resourceForecast;
assert.equal(extra.gain,112);assert.equal(extra.loss,0);
const cap={...paid,tp:490};
assert.equal(cast({...release,units:[cap,{...relocated,tp:0}]},'hit').changes.find(r=>r.key==='a').patch.tp,500);
const hardened={...relocated,report:{...relocated.report,stats:{...relocated.report.stats,mnd:50}}};
assert.equal(previewPendingMapCast({...release,units:[paid,hardened]},queued.cast).targets[0].resourceForecast.gain,56);
assert.equal(cast({...release,units:[paid,{...relocated,hp:0}]},'hit').fizzle,true);
console.log('Osmose executes Black Mage MAG/SPR TP drain across valid loadouts, follows its locked target, spends once, caps both pools and leaves HP, AP, chains, barriers and survival alone.');
