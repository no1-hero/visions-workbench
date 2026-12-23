import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const mod=x=>'data:text/javascript;base64,'+Buffer.from(x).toString('base64');
const origin=process.env.WORKSHOP_ORIGIN??'https://workshop.test';
const worker=process.env.WORKSHOP_ORIGIN?null:(await import(mod(await readFile('dist/server/index.js')))).default;
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
async function get(path){
 const req=new Request(origin+path),res=worker?await worker.fetch(req,{DB}):await fetch(req,{signal:AbortSignal.timeout(35000)});
 assert.equal(res.status,200,path);return res;
}
const asset=async p=>(await get('/'+p)).text();
const build=await readFile('worker/build.mjs','utf8');
const calc=mod(await asset('damage-calc.map-parity-v4.js'));
const hp=mod((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const {resolveMapAction,previewMapAction,effectiveReport,battleActionOptions}=await import(mod((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
 .replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const find=async(unit,subjob='')=>(await(await get('/party-formation?'+new URLSearchParams({unit,subjob,mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;
const engineArgs=JSON.stringify(mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js'))))));
const {applyActionResult,finishFacing}=await import(mod((await asset(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1])).replace("'./turn-calculator.js'",engineArgs)));
const report=await find('UN_FFT_P_RAMZ');
const shout=report.mapMoves.find(x=>x.name==='Shout+');
assert.ok(shout&&!shout.battle.unsupported);
const make=(key,side,x,y)=>({key,side,x,y,z:0,hp:10000,maxHp:10000,ap:30,maxAp:100,tp:100,maxTp:100,ct:50,
  agi:80,move:3,jump:2,facing:'east',status:{},report:{...report,stats:{...report.stats,brv:65},moves:report.mapMoves}});
const arena={activeKey:'a1',phase:'action',terrain:Array.from({length:100},(_,i)=>({x:i%10,y:Math.floor(i/10),z:0})),
 units:[make('a1','a',2,2),make('a2','a',2,3),make('a3','a',9,9),make('b1','b',3,2)],log:[],casting:[],statusTouched:[]};
assert.equal(shout.battle.effectsFullyModeled,true,JSON.stringify(shout.battle.unmodeledEffects));
const cast=resolveMapAction(arena,{moveId:shout.id,targetKey:'a1'});
assert.ok(cast.used,cast.error);
const prepared=applyActionResult(arena,cast);
const member=key=>prepared.units.find(u=>u.key===key);
const key=Object.keys(member('a2').status).find(key=>key.startsWith('map-post-event:'));
assert.equal(member('a2').status[key].threshold,60);
assert.equal(member('a2').status[key].turns,4);
assert.ok(member('a1').status[key]);
assert.ok(!member('a3').status[key]&&!member('b1').status[key]);
assert.equal(effectiveReport(member('a2')).stats.brv,85);
assert.equal(member('a2').ap,30);
assert.equal(member('a2').ct,50);
assert.equal(member('a1').tp,64);
const apply=(start,hp,hit=true)=>applyActionResult({...start,activeKey:'b1',phase:'action',acted:false},{
 used:true,changes:[{key:'a2',patch:{hp}}],outcomes:hit?[{key:'a2',hit:true,damage:10000-hp}]:[],
});
const received=s=>s.units.find(unit=>unit.key==='a2');
assert.equal(received(apply(prepared,6000)).ap,30,'below is strict');
assert.equal(received(apply(prepared,5999,false)).ap,30,'unclassified HP change is not a loss event');
const hpCost={id:'hp-cost',name:'HP cost',battle:{kind:'buff',targetSide:'self',cast:'instant',ap:0,tp:0,uses:1,hpCostPercent:41,effects:[{status:'haste',turns:3,probability:100}]},
  targeting:{range:{shape:0,radius:0,height:0}}};
const ready={...prepared,activeKey:'a2',phase:'action',acted:false,units:prepared.units.map(u=>u.key==='a2'?{...u,report:{...u.report,moves:[hpCost]}}:u)};
const paid=resolveMapAction(ready,{moveId:hpCost.id,targetKey:'a2'});
assert.ok(paid.used,paid.error);
assert.deepEqual(paid.hpLoss,[{key:'a2',kind:'hp-cost'}]);
assert.equal(received(applyActionResult(ready,paid)).ap,50,'HP cost crossing the threshold qualifies');
const poisoned={...ready,sides:['a','b'],phase:'facing',units:ready.units.map(u=>u.key==='a2'?{...u,hp:6400,status:{...u.status,poison:{turns:1,potency:10}}}:u)};
assert.equal(received(finishFacing(poisoned,'east')).ap,50,'Poison crossing the threshold qualifies');

const first=apply(prepared,5999);
assert.equal(received(first).ap,50);
assert.equal(received(first).ct,80);
assert.equal(received(first).status[key],undefined,'listener consumed before executing recovery');
assert.equal(received(apply(first,5000)).ap,50);
console.log('Shout+ grants allies +20 Bravery, then restores 20 AP and +30% CT once after that recipient takes damage below 60%.');
