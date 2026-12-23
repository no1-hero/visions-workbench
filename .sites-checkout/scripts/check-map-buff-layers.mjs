import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const mod=x=>'data:text/javascript;base64,'+Buffer.from(x).toString('base64');
const origin=process.env.WORKSHOP_ORIGIN??'https://workshop.test';
const worker=process.env.WORKSHOP_ORIGIN?null:(await import(mod(await readFile('dist/server/index.js')))).default;
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
async function get(path){
 const req=new Request(origin+path),res=worker?await worker.fetch(req,{DB}):await fetch(req,{signal:AbortSignal.timeout(30000)});
 assert.equal(res.status,200,path);return res;
}
const asset=async p=>(await get('/'+p)).text();
const build=await readFile('worker/build.mjs','utf8');
const calc=mod(await asset('damage-calc.map-parity-v4.js'));
const hp=mod((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const {resolveMapAction,prepareMapCast,resolvePendingMapCast}=await import(mod(
 (await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1])).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const report=async (unit,subjob='')=>(await(await get('/party-formation?'+new URLSearchParams({unit,subjob,mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;
const [rinoa,ystola]=await Promise.all([report('UN_FF8_P_RINA'),report('UN_FF14_P_YSTL','JB_LW_GRM_FIRE')]);
const terrain=Array.from({length:36},(_,i)=>({x:i%6,y:Math.floor(i/6),z:0}));
const status={haste:{turns:2},courage:true,reraise:{rate:50},barrier:{scope:'all',hits:2,reduction:50},
 'map-stat:mag':{delta:30,turns:2},'map-stat:mag:down':{delta:-15,turns:2},'map-stat:physical-boost':{delta:10,turns:2},'map-stat:magic-boost':{delta:10,turns:2}};
for(const [r,name,removeCourage] of [[rinoa,'Sorcerous Dispel',true],[ystola,'Dispel',false]]){
 const move=r.mapMoves.find(m=>m.name===name);assert.ok(move?.battle?.effectsFullyModeled,name);
 const actor={key:'a',side:'a',x:0,y:1,hp:10000,ap:100,tp:100,report:{...r,moves:[move]}};
 const enemy={key:'b',side:'b',x:2,y:1,hp:10000,status,report:r};
 const state={activeKey:'a',phase:'action',terrain,units:[actor,enemy]};
 const action={moveId:move.id,targetKey:'b'};
 let result;
 if(move.battle.cast==='pending'){
   const pending=prepareMapCast(state,action);assert.ok(pending.used,pending.error);
   result=resolvePendingMapCast({...state,phase:'cast'},pending.cast);
 }else result=resolveMapAction(state,action);
 assert.ok(result.used,result.error);
 const changed=result.changes.find(x=>x.key==='b')?.patch;
 assert.ok(changed?.status);
 assert.equal(changed.hp,undefined);
 for(const k of ['haste','map-stat:mag','map-stat:magic-boost','map-stat:physical-boost'])assert.equal(changed.status[k],undefined,k);
 assert.deepEqual(changed.status.barrier,status.barrier);
 assert.deepEqual(changed.status.reraise,status.reraise);
 assert.deepEqual(changed.status['map-stat:mag:down'],status['map-stat:mag:down']);
 assert.equal(Boolean(changed.status.courage),!removeCourage);
}
console.log('Immediate Sorcerous Dispel and charged Dispel clear only their archived buff layers.');
