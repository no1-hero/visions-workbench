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
const make=(key,side,x,y,ct)=>({key,side,x,y,ct,hp:900,maxHp:5000,tp:100,maxTp:120,ap:20,maxAp:100,
  report:{stats:{mag:500,fai:97},moves:[]}});
const patch=(r,key)=>r.changes.find(x=>x.key===key)?.patch;
const load=async(unit,id)=>{
  const report=await member({unit});
  const move=report.mapMoves.find(x=>x.id===id);
  assert.ok(move?.battle?.effectsFullyModeled,id);
  assert.ok(move.battle.effectsPlan.some(step=>step.op==='raise-ct'),id);
  const units=[{...make('lead','a',1,1,100),report:{...report,stats:{mag:500,fai:97},moves:report.mapMoves}},
    make('ally','a',2,1,35),make('enemy','b',1,2,75)];
  return {state:{terrain,units,activeKey:'lead',phase:'action'},move};
};
const rulgia=await load('UN_LW_P_LLGA','SK_LW_LLGA_S_4');
const aims=battleActionOptions(rulgia.state).find(x=>x.id===rulgia.move.id);
assert.deepEqual(aims.targets.map(x=>x.key),['ally']);
const shot={moveId:rulgia.move.id,targetKey:'ally'};
assert.match(previewMapAction(rulgia.state,shot).targets[0].buffEffects.join(),/CT \+25%/);
const boosted=resolveMapAction(rulgia.state,shot);
assert.equal(boosted.used,true,boosted.error);
assert.equal(patch(boosted,'ally').ct,60);
assert.equal(patch(boosted,'lead').tp,88);
assert.equal(patch(boosted,'lead').uses[rulgia.move.id],1);
assert.equal(patch(boosted,'enemy'),undefined);
const broken={...rulgia.state,units:rulgia.state.units.map(u=>u.key==='ally'?{...u,ct:undefined}:u)};
const rejected=resolveMapAction(broken,shot);
assert.equal(rejected.used,false);
assert.deepEqual(rejected.changes,[]);
const helena=await load('UN_LW_P_HLNA_05','SK_LW_HLNA_05_S_4');
const rosy=resolveMapAction(helena.state,{moveId:helena.move.id,targetKey:'lead'});
assert.equal(rosy.used,true,rosy.error);
assert.equal(patch(rosy,'lead').ct,130);
assert.ok(patch(rosy,'lead').hp>900);
assert.equal(patch(rosy,'lead').tp,82);
const lucielle=await load('UN_LW_P_RTAL','SK_LW_RTAL_S_3');
const cast=prepareMapCast(lucielle.state,{moveId:lucielle.move.id,targetKey:'ally'});
assert.equal(cast.used,true,cast.error);
assert.equal(patch(cast,'lead').tp,75);
assert.equal(patch(cast,'ally'),undefined);
const released=resolvePendingMapCast({...lucielle.state,units:lucielle.state.units.map(u=>u.key==='ally'?{...u,ct:79}:u)},cast.cast);
assert.equal(released.used,true,released.error);
assert.equal(patch(released,'ally').ct,99);
assert.ok(patch(released,'ally').hp>900);
assert.equal(patch(released,'lead')?.tp,undefined);
console.log('Archived direct CT Up verifies recipient legality, one charge, refusal of absent CT, self heal/CT, and charged release.');
