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
const {resolveMapAction,prepareMapCast,resolvePendingMapCast,effectiveReport}=await import(mod((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
 .replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const find=async(unit,subjob='')=>(await(await get('/party-formation?'+new URLSearchParams({unit,subjob,mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;
const [ayaka,allyReport]=await Promise.all([find('UN_LW_P_AYKA'),find('UN_LW_P_BRWL')]);
const move=ayaka.mapMoves.find(m=>m.name==='Divine Melody');
assert.ok(move?.battle.multiTargetVerified,JSON.stringify(move?.battle));
assert.equal(move.battle.effectsFullyModeled,false);
const terrain=Array.from({length:64},(_,i)=>({x:i%8,y:Math.floor(i/8),z:0}));
const body=(report,key,side,x,y,status={})=>({key,side,x,y,z:0,ap:80,maxAp:100,tp:100,maxTp:100,
 hp:20000,maxHp:30000,ct:100,status,report:{...report,moves:report.mapMoves}});
const a=body(ayaka,'a','a',2,2),b=body(allyReport,'b','a',3,2),c=body(allyReport,'c','a',2,3),
 d=body(allyReport,'d','a',1,2),enemy=body(allyReport,'enemy','b',4,2,{haste:3});
const state={activeKey:'a',phase:'action',terrain,units:[a,b,c,d,enemy]};
const patch=(res,key)=>res.changes.find(x=>x.key===key)?.patch;
for(const targetKeys of [['a'],['enemy'],['b','c','d']])
 assert.equal(prepareMapCast(state,{moveId:move.id,targetKeys}).used,false);
for(const targetKeys of [['b'],['b','c']]){
 const cast=prepareMapCast(state,{moveId:move.id,targetKeys});
 assert.equal(cast.used,true,cast.error);
 assert.equal(patch(cast,'a').tp,74);
 assert.equal(patch(cast,'a').uses[move.id],1);
 assert.equal(patch(cast,'a').status,undefined);
 const prepared={...state,phase:'cast',units:state.units.map(u=>({...u,...patch(cast,u.key)}))};
 const outcome=resolvePendingMapCast(prepared,cast.cast);
 assert.ok(outcome.used&&!outcome.fizzle,outcome.error??outcome.log.join(' '));
 assert.equal(patch(outcome,'a')?.tp,undefined,'No second payment');
 assert.equal(patch(outcome,'a').status['map-granted-remove:after:haste'],undefined);
 assert.ok(Object.values(patch(outcome,'a').status).some(s=>s?.reduction===100&&s?.hits===1));
 for(const key of targetKeys){
  const s=patch(outcome,key).status;
  assert.equal(s['map-stat:def-pen'].delta,50);
  assert.equal(s['map-stat:spr-pen'].delta,50);
  assert.equal(s['map-hp-absorb'].rate,30);
  assert.equal(s['map-granted-remove:after:haste'].turns,4);
  assert.ok(!Object.values(s).some(x=>x?.reduction===100&&x?.hits===1));
 }
 assert.equal(patch(outcome,'d'),undefined);
 const moved={...prepared,units:prepared.units.map(u=>u.key==='b'?{...u,x:5}:u)};
 const holds=resolvePendingMapCast(moved,cast.cast);
 assert.ok(holds.held||!holds.used);
 assert.deepEqual(holds.changes,[]);
 const active={...b,...patch(outcome,'b')},attack=active.report.moves.find(m=>m.battle.normal);
 for(const hitOutcome of ['hit','miss']){
  const hit=resolveMapAction({activeKey:'b',phase:'action',terrain,units:[active,enemy]},
    {moveId:attack.id,targetKey:'enemy',hitOutcome});
  assert.ok(hit.used,hit.error);
  assert.equal(Boolean((patch(hit,'enemy')?.status??enemy.status).haste),hitOutcome==='miss');
  if(hitOutcome==='hit')assert.ok(patch(hit,'b').hp>active.hp,'Actual landed attack absorbs HP');
 }
}
console.log('Paired grant: one payment for 1–2 selected allies, caster-only barrier, landed-only removal and absorb, charged movement guarded.');
