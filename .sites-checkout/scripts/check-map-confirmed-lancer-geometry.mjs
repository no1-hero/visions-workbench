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
const {battleActionOptions,previewMapAction,resolveMapAction,mapPossibleAttacks,resolvePendingMapCast}=await import(mod(
  (await asset(file)).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
async function member(params,map=true){
  const query=new URLSearchParams({mode:'2',view:'damage-inputs',...(map?{battle:'map'}:{}),...params});
  return (await (await get('/party-formation?'+query)).json()).attacker;
}
const engine=build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1];
const ticks=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const {applyActionResult}=await import(mod((await asset(engine)).replace("'./turn-calculator.js'",JSON.stringify(ticks))));
const terrain=Array.from({length:81},(_,i)=>({x:i%9,y:Math.floor(i/9),z:0}));
const stats={hp:50000,atk:1000,mag:600,brv:97,fai:97,dex:120,spd:100,luk:120,def:0,mnd:0,hit:0,avd:0};
const body=(key,side,x,y)=>({key,side,x,y,z:0,hp:50000,maxHp:50000,ap:100,maxAp:100,tp:100,maxTp:100,
  facing:'south',agi:100,move:3,jump:2,turns:0,ct:100,status:{},report:{stats,moves:[]}});
function fixture(move,positions){
  const attacker={...body('a1','a',1,3),report:{stats,moves:[move]}};
  return {terrain,activeKey:'a1',phase:'action',units:[attacker,...positions.map(([key,x,y])=>body(key,'b',x,y))],
    sides:['a','b'],statusTouched:[],log:[],tick:0,casting:[],evocation:{a:0,b:0}};
}

const aileen=await member({unit:'UN_LW_P_AILT',subjob:'JB_LW_AILT',coverage:'components'});
const soil=aileen.mapMoves.find(r=>r.name==='Soil Works'), sub=aileen.mapMoves.find(r=>r.name==='Subsidence');
assert.ok(soil);assert.ok(sub);
assert.equal(soil.battle.tileAim,true);
assert.equal(soil.battle.directionalLine,undefined);
assert.equal(sub.battle.selectedLineEnd,true);
assert.equal(sub.battle.directionalLine,true);
assert.equal(sub.targeting.trajectory,'straight');
assert.equal(sub.targeting.area.radius,0);
assert.equal(soil.targeting.piercing,false);
assert.equal(soil.battle.effectsFullyModeled,true);
assert.equal(soil.components.some(r=>r.effect==='Critical Evasion Rate'),false);
const soilState=fixture(soil,[['b1',4,2],['b2',4,4],['b3',2,3],['b4',5,3],['b5',4,1]]);
soilState.units.find(u=>u.key==='b4').side='a';
const soilAim={moveId:soil.id,tile:{x:4,y:3},hitOutcomes:{b1:'hit',b2:'miss',b4:'hit'}};
const soilPre=previewMapAction(soilState,soilAim);
assert.deepEqual(soilPre.targets.map(x=>x.key).sort(),['b1','b2','b4']);
const soilResult=resolveMapAction(soilState,soilAim);
assert.equal(soilResult.used,true,soilResult.error);
const soilAfter=applyActionResult(soilState,soilResult);
assert.equal(soilAfter.units.find(u=>u.key==='a1').ap,72);
assert.equal(soilAfter.units.find(u=>u.key==='a1').uses[soil.id],1);
for(const k of ['b1','b2','b4']){
 const unit=soilAfter.units.find(u=>u.key===k);
 assert.equal(unit.status['map-stat:def:down'].delta,-25);
 assert.equal(unit.status['map-stat:eea:down'].delta,-20);
 assert.equal(unit.status['map-stat:crta:down'],undefined);
}
assert.deepEqual(soilResult.displacements.map(r=>r.key).sort(),['b1','b4']);
const line=fixture(sub,[['b1',2,3],['b2',3,3],['b3',4,3],['b4',3,4],['b5',5,3]]);
line.units.find(u=>u.key==='b2').side='a';
for(const u of line.units.slice(1))u.status={'map-stat:physical-wide':{delta:35,turns:3},'map-stat:magical-wide':{delta:33,turns:3}};
const short={moveId:sub.id,targetKey:'b2',hitOutcome:'hit'};
assert.deepEqual(previewMapAction(line,short).targets.map(r=>r.key),['b1','b2']);
const hit=resolveMapAction(line,short);assert.equal(hit.used,true,hit.error);
const after=applyActionResult(line,hit);
assert.equal(after.units[0].ap,64);
assert.equal(after.units[0].uses[sub.id],1);
assert.equal(after.units[0].status['map-stat:crit-dmg'],undefined);
for(const k of ['b1','b2']){
 const u=after.units.find(u=>u.key===k);
 assert.equal(u.status['map-stat:physical-wide'],undefined);
 assert.equal(u.status['map-stat:magical-wide'].delta,33);
}
for(const k of ['b3','b4','b5'])assert.equal(after.units.find(u=>u.key===k).status['map-stat:physical-wide'].delta,35);
const miss=resolveMapAction(line,{...short,hitOutcome:'miss'});
assert.equal(miss.used,true,miss.error);
assert.equal(applyActionResult(line,miss).units[1].status['map-stat:physical-wide'],undefined,'The pre-damage remove also fires on a miss');
const emptyEndpoint={...line,units:line.units.filter(u=>u.key!=='b2')};
assert.deepEqual(previewMapAction(emptyEndpoint,{moveId:sub.id,tile:{x:3,y:3}}).targets.map(r=>r.key),['b1']);
const blocked={...line,terrain:terrain.map(t=>t.x===2&&t.y===3?{...t,blocked:true}:t)};
assert.equal(resolveMapAction(blocked,short).used,false);
console.log('Soil Works hits only selected-panel splash and pushes landed targets; Subsidence pierces only to the selected endpoint and removes only physical wide reduction.');

// Confirmed independent resource payload: 165% HP hit and exactly 20 AP.
// The raw line flag belongs to other actions, not this selected-unit record.
const gather=aileen.mapMoves.find(r=>r.name==='Limit Gather');
assert.ok(gather?.battle.effectsFullyModeled,JSON.stringify(gather?.battle));
assert.equal(gather.modifier,165);
assert.notEqual(gather.targeting.piercing,true);
assert.deepEqual(gather.battle.resourceHit,{pool:'ap',amount:20});
assert.equal(gather.battle.resourceDrain,undefined);
assert.ok(gather.battle.typedAttackRemovals.some(r=>r.effect==='distance:physical'&&r.timing==='before'));
assert.ok(!gather.removals.some(r=>r.effect==='spikes'));
const gatherState=fixture(gather,[['b1',2,3],['b2',3,3],['b3',4,3]]);
const aimGather={moveId:gather.id,targetKey:'b3',hitOutcome:'hit'};
const targetOf=(x,k)=>x.units.find(u=>u.key===k);
const ward={scope:'physical',hits:3,reduction:100};
const wards={barrier:ward,'map-distance-dr:physical':{turns:3,rule:{lane:'physical',direction:'far',start:2,full:3,rate:30}},
  'map-stat:magical-wide':{turns:3,delta:20}};
Object.assign(targetOf(gatherState,'b3'),{status:wards});
const gatherForecast=previewMapAction(gatherState,aimGather);
assert.deepEqual(gatherForecast.targets.map(r=>r.key),['b3']);
assert.ok(gatherForecast.targets[0].damage>0);
assert.match(gatherForecast.targets[0].forecastNotes.join(' '),/loses 20 AP/);
const gatherHit=resolveMapAction(gatherState,aimGather);
assert.ok(gatherHit.used,gatherHit.error);
assert.ok(gatherHit.outcomes.some(r=>r.key==='b3'&&r.hit&&r.apLost===20&&r.damage===gatherForecast.targets[0].damage));
const gathered=applyActionResult(gatherState,gatherHit);
assert.equal(targetOf(gathered,'a1').ap,80);
assert.equal(targetOf(gathered,'a1').uses[gather.id],1);
assert.equal(targetOf(gathered,'b1').ap,100);
assert.equal(targetOf(gathered,'b2').hp,50000);
assert.equal(targetOf(gathered,'b3').ap,80);
assert.ok(!targetOf(gathered,'b3').status.barrier);
assert.equal(targetOf(gathered,'b3').status['map-distance-dr:physical'],undefined);
assert.equal(targetOf(gathered,'b3').status['map-stat:magical-wide'].delta,20);
const capped={...gatherState,units:gatherState.units.map(u=>u.key==='a1'?{...u,report:{...u.report,stats:{...u.report.stats,dmax:1}}}:u)};
assert.ok(resolveMapAction(capped,aimGather).outcomes.some(r=>r.key==='b3'&&r.damage===1&&r.apLost===20));

const gatherMiss=resolveMapAction(gatherState,{...aimGather,hitOutcome:'miss'});
assert.ok(gatherMiss.used,gatherMiss.error);
const missed=applyActionResult(gatherState,gatherMiss);
assert.equal(targetOf(missed,'b3').ap,100);
assert.equal(targetOf(missed,'b3').hp,50000);
assert.ok(!targetOf(missed,'b3').status.barrier);
assert.equal(targetOf(missed,'b3').status['map-distance-dr:physical'],undefined);
const revived={...gatherState,units:gatherState.units.map(u=>u.key==='b3'?{...u,hp:1,ap:13,status:{reraise:{rate:30}}}:u)};
const reraised=resolveMapAction(revived,aimGather);
assert.ok(reraised.used,reraised.error);
assert.ok(reraised.outcomes.some(r=>r.survival==='reraise'&&r.apLost===13));
assert.equal(targetOf(applyActionResult(revived,reraised),'b3').ap,0);
assert.equal(resolveMapAction(gatherState,{...aimGather,targetKey:undefined,tile:{x:5,y:3}}).used,false);
console.log('Limit Gather: selected-unit 165% HP hit plus flat 20 AP loss, independent of HP and Reraise; two pre-damage removals, one cost, and miss verified.');
