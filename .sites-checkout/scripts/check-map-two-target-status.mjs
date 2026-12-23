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
const args=[
 ['UN_LW_P_ALIA_03','JB_LW_ALIA_03','SK_LW_ALIA_03_S_4','paralysis',3,20,40,1,true],
 ['UN_LW_P_JUME_01','JB_LW_JUME_01','SK_LW_JUME_01_S_3','disable',3,18,25,1,false],
 ['UN_LW_P_KSHE','JB_LW_KSHE','SK_LW_KSHE_S_4','charm',3,20,25,1,true],
 ['UN_LW_P_LCIO_02','JB_LW_LCIO_02','SK_LW_LCIO_02_S_3','stun',1,18,25,2,false],
];
for (const [uid,job,id,key,duration,cost,rate,height,reflectable] of args){
 const report=await resolve(uid,job),move=report.mapMoves.find(x=>x.id===id);
 assert.ok(move?.battle.directTwoTargetStatus,JSON.stringify(move?.battle));
 assert.deepEqual([move.battle.tp,move.battle.ap,move.battle.multiTargetVerified,move.battle.effectsFullyModeled],[cost,0,true,false]);
 const terrain=Array.from({length:63},(_,i)=>({x:i%9,y:Math.floor(i/9),z:i===22?height:i===36?height+1:0}));
 const unit=(key,side,x,y,z=0,fai=100)=>({key,side,x,y,z,ct:100,ap:25,maxAp:100,tp:100,maxTp:100,hp:1000,maxHp:1000,
  agi:80,move:3,jump:2,turns:0,status:{},facing:'east',report:{...report,moves:report.mapMoves,stats:{fai,[move.statuses[0].key]:0}}});
 const a=unit('a','a',1,2),b=unit('b','b',4,2,height),c=unit('c','a',2,2,0,50),n=unit('n','b',4,3),far=unit('far','b',8,2),high=unit('hi','b',0,4,height+1);
 const s={terrain,units:[a,b,c,n,far,high],activeKey:'a',phase:'action',sides:['a','b'],log:[],casting:[],statusTouched:[]};
 const cmd={moveId:id,targetKeys:['b','c']};
 const p=previewMapAction(s,cmd);
 assert.deepEqual(p.targets.map(t=>t.key),['b','c']);
 assert.equal(p.targets[0].manualStatus.chance,2*rate);
 assert.ok(p.targets[1].manualStatus.chance<p.targets[0].manualStatus.chance);
 const patch=(r,k)=>r.changes.find(x=>x.key===k)?.patch;
 for(const [land,resist] of [['b','c'],['c','b']]){
  const outcome=resolveMapAction(s,{...cmd,statusOutcomes:{[land]:'landed',[resist]:'resisted'}});
  assert.ok(outcome.used,outcome.error);
  assert.equal(patch(outcome,'a').tp,100-cost);assert.equal(patch(outcome,'a').uses[id],1);
  const {turns:remaining,source,potency}=patch(outcome,land).status[key];
  assert.deepEqual([remaining,source,potency],[duration,move.name,key==='paralysis'?80:undefined]);
  for(const other of [resist,'n','far','hi'])assert.equal(patch(outcome,other),undefined);
  assert.equal(patch(outcome,land).hp,undefined);
 }
 const one=resolveMapAction(s,{...cmd,targetKeys:['b'],statusOutcomes:{b:'landed'}});
 assert.ok(one.used,one.error);assert.ok(patch(one,'b').status[key]);assert.equal(patch(one,'c'),undefined);
 for(const picked of [['b','b'],['b','c','n'],['b','far'],['b','hi'],['b','a']]){
  const fail=resolveMapAction(s,{...cmd,targetKeys:picked,statusOutcomes:Object.fromEntries(picked.map(k=>[k,'landed']))});
  assert.equal(fail.used,false,picked);assert.deepEqual(fail.changes,[]);
 }
 const miss=resolveMapAction(s,{...cmd,statusOutcomes:{b:'landed'}});
 assert.equal(miss.used,false);assert.deepEqual(miss.changes,[]);
 const overlap=resolveMapAction({...s,units:s.units.map(x=>x.key==='b'?{...x,status:{[key]:{turns:1}}}:x)},
  {...cmd,statusOutcomes:{b:'landed',c:'resisted'}});
 assert.equal(overlap.used,false);assert.match(overlap.error,/Refreshing active/);
 if(reflectable){
  const withReflect={...s,units:s.units.map(x=>x.key==='c'?{...x,status:{reflect:{charges:1}}}:x)};
  assert.match(previewMapAction(withReflect,cmd).targets.find(x=>x.key==='c').manualStatus.blocked,/Reflect/);
  const guarded=resolveMapAction(withReflect,{...cmd,statusOutcomes:{b:'landed',c:'resisted'}});
  assert.equal(guarded.used,false);assert.match(guarded.error,/Reflect/);assert.deepEqual(guarded.changes,[]);
 }
}
console.log('Four independently selected status spells: per-recipient Faith and outcome, one cost, ally/foe, height/range, no splash, overlap holds.');
