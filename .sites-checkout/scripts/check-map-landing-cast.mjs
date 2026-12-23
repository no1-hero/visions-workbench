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
const {battleActionOptions,previewMapAction,resolveMapAction,resolvePendingMapCast,mapPossibleAttacks}=await import(mod(
  (await asset(file)).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
async function member(params,map=true){
  const query=new URLSearchParams({mode:'2',view:'damage-inputs',...(map?{battle:'map'}:{}),...params});
  return (await (await get('/party-formation?'+query)).json()).attacker;
}
const ct=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const engineFile=build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1];
const makeModule=async()=>await import(mod((await asset(engineFile)).replace(
  "'./turn-calculator.js'",JSON.stringify(ct))));
const {createTurnState,applyActionResult}=await makeModule();
const [wol,noctis]=await Promise.all(['UN_FF1_P_WROL','UN_FF15_P_NCTT'].map(unit=>member({unit})));
const [zazan,razh,yuna]=await Promise.all(['UN_LW_P_ZZAN_01','UN_LW_P_DRND','UN_FF10_P_YUNA'].map(unit=>member({unit})));
const leap=zazan.mapMoves.find(x=>x.id==='SK_LW_ZZAN_S_3');
const cleave=razh.mapMoves.find(x=>x.id==='SK_LW_EC_VIK_A_02');
const cura=yuna.mapMoves.find(x=>x.id==='SK_FF10_YUNA_S_5');
assert.deepEqual(leap?.battle?.landingSupport,{height:1,landOnly:true});
assert.equal(cleave?.battle?.casterAttackArea,true);
assert.equal(cura?.battle?.followLockedUnits,true);
const terrain=Array.from({length:64},(_,i)=>({x:i%8,y:Math.floor(i/8),z:0}));
const stats={hp:50000,atk:1000,mag:600,brv:97,fai:97,dex:120,spd:100,luk:120,def:0,mnd:0,hit:0,avd:0};
const body=(key,side,x,y)=>({key,side,x,y,z:0,hp:5000,maxHp:50000,ap:100,maxAp:100,tp:100,maxTp:100,
  facing:'south',agi:100,move:3,jump:2,turns:0,ct:100,status:{},report:{stats,moves:[]}});
function fixture(record,pos){
 const attacker={...body('a1','a',0,0),report:{stats,moves:[record]}};
 return {terrain,activeKey:'a1',phase:'action',units:[attacker,...pos.map(([key,side,x,y])=>body(key,side,x,y))],
   sides:['a','b'],statusTouched:[],log:[],tick:0,casting:[],evocation:{a:0,b:0}};
}
const stage=fixture(leap,[['b1','b',2,0],['a2','a',1,1],['b2','b',3,1]]);
const aim={moveId:leap.id,tile:{x:1,y:0},hitOutcome:'hit'};
assert.ok(battleActionOptions(stage)[0].aimTiles.some(t=>t.x===1&&t.y===0));
assert.deepEqual(previewMapAction(stage,aim).targets.map(r=>r.key).sort(),['a2','b1']);
const landed=resolveMapAction(stage,aim);
assert.ok(landed.used,landed.error);
assert.deepEqual(landed.outcomes.filter(r=>r.hit).map(r=>r.key).sort(),['a2','b1']);
assert.equal(landed.relocation.x,1);
assert.equal(landed.changes.find(r=>r.key==='a1').patch.ap,100-leap.battle.ap);
assert.equal(landed.changes.find(r=>r.key==='a1').patch.uses[leap.id],1);
for(const spot of [{x:3,y:0},{x:6,y:0},{x:2,y:0}]){
 const result=resolveMapAction(stage,{...aim,tile:spot});
 // 3,0 is legal and may hit the nearby opponents; the others are out of range or occupied.
 assert.equal(Boolean(result.used),spot.x===3,result.error);
}
const noTargets=resolveMapAction(fixture(leap,[]),aim);
assert.ok(!noTargets.used&&!noTargets.changes?.length);
const selfArea=fixture(cleave,[['b1','b',1,1],['a2','a',1,0],['b2','b',2,0]]);
assert.deepEqual(previewMapAction(selfArea,{moveId:cleave.id,targetKey:'a1'}).targets.map(r=>r.key).sort(),['a2','b1']);
const waiting=fixture(cura,[['a2','a',1,0],['a3','a',2,0]]);
const queued=resolveMapAction(waiting,{moveId:cura.id,targetKey:'a2'});
assert.ok(queued.cast,queued.error);
const advanced={...waiting,phase:'cast',units:waiting.units.map(u=>u.key==='a2'?{...u,x:7,y:7}:u)};
const release=resolvePendingMapCast(advanced,queued.cast);
assert.ok(release.used&&!release.fizzle,release.error);
assert.ok(release.outcomes.some(r=>r.key==='a2'&&r.healed>0));
assert.ok(!release.outcomes.some(r=>r.key==='a3'));
const dead={...advanced,units:advanced.units.map(u=>u.key==='a2'?{...u,hp:0}:u)};
assert.ok(resolvePendingMapCast(dead,queued.cast).fizzle);
console.log('Landing attacks strike from the new panel and reject invalid aims; caster centers exclude the caster; direct unit-locked healing follows its recipient without retargeting.');
