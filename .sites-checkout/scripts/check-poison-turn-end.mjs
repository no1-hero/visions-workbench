import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const mod=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const {default:worker}=await import(mod(await readFile('dist/server/index.js','utf8')));
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(r){return r.map(()=>({results:[]}))}};
const get=p=>worker.fetch(new Request('https://workshop.test'+p),{DB});
const {forecastPoisonTicks}=await import(mod(await (await get('/damage-calc.js')).text()));
const data={maxHp:10009,hp:3200,potency:15,turns:3};
assert.deepEqual(forecastPoisonTicks(data),{perTurn:1501,rows:[
 {turn:1,before:3200,after:1699,loss:1501},
 {turn:2,before:1699,after:198,loss:1501},
 {turn:3,before:198,after:0,loss:198}
]});
assert.equal(forecastPoisonTicks({...data,hp:1}).rows.length,1);
assert.equal(forecastPoisonTicks({...data,hp:0}),null);
assert.equal(forecastPoisonTicks({...data,potency:null}),null);
assert.equal(forecastPoisonTicks({...data,maxHp:data.hp-1}),null);
const getMove=async (unit,id)=>(await (await get('/party-formation?'+new URLSearchParams({unit,mode:4,view:'damage-inputs'}))).json()).attacker.moves.find(m=>m.id===id);
const bio=await getMove('UN_LW_P_MDNA','SK_LW_BLM_M_1_INIT');
assert.deepEqual(bio.statuses.map(({key,rate,turns,poisonTickPct})=>[key,rate,turns,poisonTickPct]),[['cpo',50,3,15]]);
const rufus=await getMove('UN_FF7R_P_RFUS','SK_FF7R_EC_RFUS_C_01C');
assert.ok(rufus.statuses.some(row=>row.key==='cpo'&&row.poisonTickPct===25));
console.log('Poison projection uses floored Max HP fraction, stops at zero, and reads each archived potency separately (Bio 15%; Dual Homing+ 25%).');
