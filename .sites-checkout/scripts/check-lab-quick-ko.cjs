
const assert=require('node:assert/strict');const root='http://127.0.0.1:4200';const b64=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
async function get(path){const r=await fetch(root+path);assert.equal(r.status,200,path);return r.text();}
(async()=>{const turn=b64((await get('/turn-calculator.js')).replaceAll("'./calculator-inputs.js'",JSON.stringify(b64(await get('/calculator-inputs.js')))));const hand=b64(await get('/matchup-map-handoff.v1.js'));const damage=b64(await get('/damage-calc.forecast-assumptions-v1.js'));const raw=(await get('/formation-matchup.v10.js?forecast-context=4')).replace("'/turn-calculator.js'",JSON.stringify(turn)).replace("'/damage-calc.forecast-assumptions-v1.js'",JSON.stringify(damage)).replace("'/matchup-map-handoff.v1.js'",JSON.stringify(hand));const {quickSwapKo}=await import(b64(raw));
 const row=(damage,x={})=>({damage,hp:10000,hit:{value:94},assumptions:[],survival:[],...x});
 assert.deepEqual(quickSwapKo([row(9800),row(10190)]),{before:false,after:true,crossed:true},'3.98% KO flip');
 assert.deepEqual(quickSwapKo([row(10190),row(9800)]),{before:true,after:false,crossed:true});
 for(const extra of [{assumptions:['Unknown DEF']},{unknownDefenseLanes:['spr']},{hit:{value:0}},{hp:0},{hp:12000}])
  assert.deepEqual(quickSwapKo([row(9800),row(10190,extra)]),{before:null,after:null,crossed:false});
 assert.deepEqual(quickSwapKo([row(9800),row(10190,{survival:['Reraise']})]),{before:false,after:null,crossed:false});
 assert.deepEqual(quickSwapKo([row(9900),row(9990)]),{before:false,after:false,crossed:false});
 console.log('Exact served module: sub-5% KO flip/loss; unknown + zero hit + unstable HP + Reraise controls passed.');
})().catch(x=>{console.error(String(x).slice(0,500));process.exitCode=1});
