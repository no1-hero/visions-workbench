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
const glacie=await member({unit:'UN_LW_P_GRSR_03'});
const sunscreen=glacie.mapMoves.find(m=>m.id==='SK_LW_GRSR_03_S_1');
assert.ok(sunscreen?.battle.effectsFullyModeled);
const actor={key:'a1',side:'a',x:0,y:0,hp:5000,ap:40,tp:40,maxAp:100,maxTp:100,
  report:{...glacie,offense:{'Elemental Chain Res':10},moves:glacie.mapMoves}};
const state={terrain:[{x:0,y:0,z:0}],activeKey:actor.key,phase:'action',units:[actor]};
assert.equal(battleActionOptions(state).find(x=>x.id===sunscreen.id).autoTargetSelf,true);
const action={moveId:sunscreen.id,targetKey:actor.key};
assert.ok(previewMapAction(state,action).targets[0].buffEffects.some(x=>x.includes('Elemental Chain Res')));
const result=resolveMapAction(state,action);
assert.ok(result.used,result.error);
const patch=result.changes.find(x=>x.key===actor.key).patch;
assert.equal(patch.tp,16);
assert.equal(patch.status.protect.rate,25);
assert.equal(patch.status['map-stat:element-chain-res'].turns,3);
assert.equal(effectiveReport({...actor,...patch}).offense['Elemental Chain Resistance'],90);
const expired={...actor,...patch,status:{...patch.status,'map-stat:element-chain-res':{...patch.status['map-stat:element-chain-res'],turns:0}}};
assert.equal(effectiveReport(expired).offense['Elemental Chain Resistance']??effectiveReport(expired).offense['Elemental Chain Res'],10);
console.log('Summer Glaciela Sunscreen: Elemental Chain Res resolves together with Protect and drops on expiry.');
