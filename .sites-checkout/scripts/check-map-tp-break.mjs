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

const [whisper,mont]=await Promise.all([
 member({unit:'UN_LW_P_WHIS',subjob:'JB_LW_KNT_DARK'}),
 member({unit:'UN_LW_P_MONT',subjob:'JB_LW_KNT_SOIL'})
]);
const terrain=Array.from({length:36},(_,i)=>({x:i%6,y:Math.floor(i/6),z:0}));
const stats={hp:3000,atk:1000,mag:9999,spd:100,dex:100,luk:100,brv:50,fai:50,dmax:9999,ap:200,mp:500};
const guards={barrier:{scope:'all',hits:2,reduction:100},courage:{rate:1},reraise:{rate:30}};
const patch=(r,key)=>r.changes.find(x=>x.key===key)?.patch;
for(const [report,id] of [[whisper,'SK_LW_KNT_S_2'],[mont,'SK_LW_KNT_S_2_SUB']]){
 const m=report.mapMoves.find(r=>r.id===id);
 assert.ok(m,id+' not found');
 assert.equal(m.battle.resourceDrain,'tp');
 assert.equal(m.battle.formulaResourceDamage,'physical');
 assert.equal(m.battle.onHitCurrentCtReduction,25);
 assert.equal(m.mode,'physical');
 assert.equal(m.modifier,14);
 assert.equal(m.battle.effectsFullyModeled,true);
 const a={key:'a',side:'a',x:1,y:1,z:0,ct:100,hp:3000,maxHp:3000,ap:100,maxAp:200,tp:10,maxTp:500,facing:'east',
  report:{stats,element:2,offense:{},criticalDamage:{effective:25},moves:[m]}};
 const b={key:'b',side:'b',x:3,y:1,z:0,ct:41.65,hp:3000,maxHp:3000,ap:90,maxAp:200,tp:200,maxTp:500,status:guards,facing:'west',
  report:{stats:{...stats,def:0,asl:0,uar:0},element:7}};
 const board={terrain,units:[a,b],activeKey:'a',phase:'action'};
 const aim={moveId:id,targetKey:'b'};
 const preview=previewMapAction(board,aim).targets[0];
 assert.equal(preview.resourceForecast.loss,168);
 assert.equal(preview.resourceForecast.gain,0);
 assert.equal(preview.damage,undefined);
 const hit=resolveMapAction(board,{...aim,hitOutcome:'hit'});
 assert.ok(hit.used,hit.error);
 assert.deepEqual(patch(hit,'a'),{ap:82,uses:{[id]:1}});
 assert.deepEqual(patch(hit,'b'),{tp:32,ct:31.65});
 assert.equal(hit.outcomes[0].ctLost,10);
 const hard={...board,units:[a,{...b,report:{...b.report,stats:{...b.report.stats,def:50}}}]};
 assert.equal(previewMapAction(hard,aim).targets[0].resourceForecast.loss,84);
 const miss=resolveMapAction(board,{...aim,hitOutcome:'miss'});
 assert.ok(miss.used,miss.error);
 assert.equal(patch(miss,'b'),undefined);
 const zero=resolveMapAction({...board,units:[a,{...b,tp:0}]},{...aim,hitOutcome:'hit'});
 assert.ok(zero.used,zero.error);
 assert.deepEqual(patch(zero,'b'),{tp:0,ct:31.65});
 assert.equal(resolveMapAction(board,{...aim,targetKey:'a',hitOutcome:'hit'}).used,false);
}
console.log('Both Knight TP Break records spend 18 AP once, use physical TP damage, and drop a quarter of current CT independently of TP loss.');
