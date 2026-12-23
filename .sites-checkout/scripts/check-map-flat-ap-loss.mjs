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
for(const [unit,subjob,id,cost,amount,area] of [
 ['UN_LW_P_ASTR','JB_LW_ASTR','SK_LW_ASTR_S_3',17,30,false],
 ['UN_LW_P_VNLA_02','JB_LW_VNLA_02','SK_LW_VNLA_02_S_3',18,15,true]
]){
 const report=await resolve(unit,subjob), command=report.mapMoves.find(m=>m.id===id);
 assert.ok(command&&!command.battle.unsupported,JSON.stringify(command?.battle??report.mapMoves.map(m=>m.id)));
 assert.deepEqual([command.battle.ap,command.battle.tp,command.battle.effectsFullyModeled],[cost,0,!area]);
 assert.equal(command.battle.effectsPlan[0].amount,amount);
 const terrain=Array.from({length:45},(_,i)=>({x:i%9,y:Math.floor(i/9),z:0}));
 terrain.find(t=>t.x===4&&t.y===1).z=2;
 const make=(key,side,x,y,ap,maxAp,z=0,status={})=>({key,side,x,y,z,hp:4000,maxHp:4000,ap,maxAp,tp:100,maxTp:100,
  ct:key==='a'?100:81,agi:120,move:3,jump:2,facing:'east',turns:0,status,report:{...report,stats:{...report.stats,fai:80,cpa:0},moves:report.mapMoves}});
 const a=make('a','a',1,2,100,100),b=make('b','b',4,2,21,180),c=make('c','a',5,2,12,90),
  d=make('d','b',6,3,0,90),h=make('h','b',4,1,21,100,2);
 const board={terrain,units:[a,b,c,d,h],activeKey:'a',phase:'action',sides:['a','b'],log:[],casting:[],statusTouched:[],evocation:{a:0,b:0},tick:5};
 const cmd={moveId:id,targetKey:'b'};
 const seen=previewMapAction(board,cmd);
 assert.deepEqual(seen.targets.map(t=>[t.key,t.forecastNotes[0].split(' AP ')[1]]),
   area?[['b','21 → 6.'],['c','12 → 0.']]:[['b','21 → 0.']]);
 const statusOutcomes=area?{'b:paralysis':'resisted','c:paralysis':'landed'}:{};
 assert.equal(resolveMapAction(board,{...cmd,targetKey:'a',statusOutcomes}).used,false);
 assert.equal(resolveMapAction(board,{...cmd,targetKey:'h',statusOutcomes}).used,false);
 const short=resolveMapAction({...board,units:[{...a,ap:cost-1},b,c,d,h]},{...cmd,statusOutcomes});
 assert.equal(short.used,false);assert.deepEqual(short.changes,[]);
 const spent=resolveMapAction({...board,units:[{...a,uses:{[id]:command.battle.uses}},b,c,d,h]},{...cmd,statusOutcomes});
 assert.equal(spent.used,false);assert.deepEqual(spent.changes,[]);
 const patch=(r,key)=>r.changes.find(x=>x.key===key)?.patch;
 if(area){
  const preview=previewMapAction(board,cmd);assert.deepEqual(preview.targets.map(t=>t.key),['b','c']);
  assert.deepEqual(preview.targets.map(t=>t.manualStatuses.map(s=>s.name)),[['Paralysis'],['Paralysis']]);
  const noRoll=resolveMapAction(board,cmd);assert.equal(noRoll.used,false);assert.deepEqual(noRoll.changes,[]);
  const active=resolveMapAction({...board,units:[a,b,{...c,status:{paralysis:{turns:2}}},d,h]},{...cmd,statusOutcomes});
  assert.equal(active.used,false);assert.match(active.error,/Refreshing active Paralysis/);assert.deepEqual(active.changes,[]);
 }
 const used=resolveMapAction(board,{...cmd,statusOutcomes});assert.ok(used.used,used.error);
 assert.deepEqual([patch(used,'a').ap,patch(used,'a').uses[id]],[100-cost,1]);
 assert.equal(patch(used,'b').ap,Math.max(0,21-amount));
 assert.equal(patch(used,'b').status?.paralysis,undefined);
 for(const key of ['a','b','c','d','h'])for(const attr of ['hp','ct','tp','chains'])assert.equal(patch(used,key)?.[attr],undefined);
 for(const key of ['d','h'])assert.equal(patch(used,key),undefined);
 if(area){
  assert.equal(patch(used,'c').ap,0);
  assert.deepEqual(patch(used,'c').status.paralysis,{turns:3,source:command.name,potency:80});
 }else{
  assert.equal(patch(used,'c'),undefined);
  const nonClamped=resolveMapAction({...board,units:[a,{...b,ap:50},c,d,h]},cmd);
  assert.ok(nonClamped.used,nonClamped.error);
  assert.equal(patch(nonClamped,'b').ap,20,'flat 30, not 30% of current or maximum AP');
  const zero=resolveMapAction({...board,units:[a,{...b,ap:0},c,d,h]},cmd);
  assert.ok(zero.used,zero.error);assert.equal(patch(zero,'b')?.ap,undefined);
  const tooFar=resolveMapAction({...board,units:[a,{...b,x:8},c,d,h]},cmd);
  assert.equal(tooFar.used,false);assert.deepEqual(tooFar.changes,[]);
 }
}
console.log('Direct flat AP loss: legal targets only, clamped current AP, independent Paralysis, one AP payment and use, no damage, CT loss, or restoration.');
