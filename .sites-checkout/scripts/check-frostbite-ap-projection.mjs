import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const mod=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const {default:worker}=await import(mod(await readFile('dist/server/index.js','utf8')));
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(r){return r.map(()=>({results:[]}))}};
const get=p=>worker.fetch(new Request('https://workshop.test'+p),{DB});
const {forecastFrostbiteTicks}=await import(mod(await (await get('/damage-calc.js')).text()));
assert.deepEqual(forecastFrostbiteTicks({maxAp:209,ap:45,potency:10,turns:3}),{perTurn:20,rows:[
 {turn:1,before:45,after:25,loss:20},{turn:2,before:25,after:5,loss:20},{turn:3,before:5,after:0,loss:5}
]});
assert.deepEqual(forecastFrostbiteTicks({maxAp:200,ap:0,potency:10,turns:2}).rows.map(r=>r.after),[0,0]);
assert.equal(forecastFrostbiteTicks({maxAp:200,ap:201,potency:10,turns:3}),null);
assert.equal(forecastFrostbiteTicks({maxAp:200,ap:30,potency:20,turns:3}),null);
const lookup=async(u,id)=>(await (await get('/party-formation?'+new URLSearchParams({unit:u,mode:4,view:'damage-inputs'}))).json()).attacker.moves.find(m=>m.id===id);
assert.deepEqual((await lookup('UN_LW_P_FRVA','SK_LW_EC_FRVA_C_01B')).statuses.map(s=>[s.key,s.frostbiteTickPct,s.turns]),[['frz',10,3]]);
assert.ok((await lookup('UN_LW_P_STRN_10','SK_LW_STRN_10_EN_A_01')).statuses.some(s=>s.frostbiteTickPct===10&&s.turns===2));
assert.ok((await lookup('UN_FFT_P_DELT','SK_FFT_DELT_M_1')).statuses.some(s=>s.key==='cdo'&&s.doomCount===4));
console.log('AP floors, available-AP clamp, explicit 0 AP, two- and three-turn archive payloads, and Doom count verified.');
