import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const w=(await import(url(await readFile('dist/server/index.js')))).default;
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=p=>w.fetch(new Request('https://workshop.test'+p),{DB});
const asset=async p=>(await get('/'+p)).text();
const calc=url(await asset('damage-calc.map-parity-v4.js'));
const commons=url(await asset('calculator-inputs.js'));
const healing=url((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(commons)));
const turns=url((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(commons)));
const build=await readFile('worker/build.mjs','utf8');
const {resolveMapAction,previewMapAction,effectiveReport}=await import(url((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
 .replace("'./battle-calculators.js'",JSON.stringify(healing)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const resolve=async (unit,subjob)=>(await (await get('/party-formation?'+new URLSearchParams({unit,subjob,mode:4,view:'damage-inputs',battle:'map',coverage:'components'}))).json()).attacker;
const uid='UN_LW_P_BELS',id='SK_LW_BELS_S_4';
const report=await resolve(uid,'JB_LW_BELS');
const move=report.mapMoves.find(x=>x.id===id);
assert.ok(move,report.mapMoves.map(x=>x.id).join(', '));
assert.deepEqual([move.battle.ap,move.battle.tp,move.battle.uses,move.battle.effectsFullyModeled],[22,0,3,false]);
const terrain=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:i===25?2:0}));
const u=(key,side,x,y,ct,ap,status={},z=0)=>({key,side,x,y,z,ct,ap,maxAp:100,tp:100,maxTp:100,hp:1000,maxHp:1000,
 agi:80,move:3,jump:2,turns:0,status,facing:'east',report:{...report,moves:report.mapMoves}});
const a=u('a','a',1,2,100,100),b=u('b','b',4,2,81,50),c=u('c','a',3,2,39,14),
  d=u('d','b',5,3,80,60),h=u('h','b',4,3,80,60,{},2);
const s={terrain,units:[a,b,c,d,h],activeKey:'a',phase:'action',sides:['a','b'],log:[],casting:[],statusTouched:[]};
const cmd={moveId:id,targetKey:'b'};
const p=previewMapAction(s,cmd);
assert.deepEqual(p.targets.map(t=>t.key),['b','c']);
assert.match(p.targets[0].forecastNotes.join(' '),/AP 50 → 20.*CT 81 → 65/);
assert.match(p.targets[1].forecastNotes.join(' '),/AP 14 → 0.*CT 39 → 32/);
const result=resolveMapAction(s,cmd);
assert.ok(result.used,result.error);
const patch=(r,k)=>r.changes.find(x=>x.key===k)?.patch;
assert.deepEqual([patch(result,'a').ap,patch(result,'a').uses[id],patch(result,'a').tp],[78,1,undefined]);
assert.deepEqual([patch(result,'b').ap,patch(result,'b').ct,patch(result,'c').ap,patch(result,'c').ct],[20,65,0,32]);
assert.equal(patch(result,'d'),undefined);assert.equal(patch(result,'h'),undefined);
for(const key of ['a','b','c'])assert.equal(patch(result,key).hp,undefined);
for(const [status,label] of [[{stop:{turns:1}},/Stop/],[{reflect:{charges:1}},/Reflect/]]){
 const sample={...s,units:[a,b,{...c,status},d,h]};
 const check=resolveMapAction(sample,cmd);
 assert.equal(check.used,false);assert.deepEqual(check.changes,[]);assert.match(check.error,label);
 assert.match(previewMapAction(sample,cmd).targets.find(x=>x.key==='c').forecastError,label);
}
const insufficient=resolveMapAction({...s,units:[{...a,ap:21},b,c,d,h]},cmd);
assert.equal(insufficient.used,false);assert.deepEqual(insufficient.changes,[]);
for(const key of ['a','h','d'])assert.equal(resolveMapAction(s,{...cmd,targetKey:key}).used,false);
console.log('Lethargic Break (Velis): flat AP and percentage current CT across both teams, exact cost and limits, Reflect/Stop hold.');
