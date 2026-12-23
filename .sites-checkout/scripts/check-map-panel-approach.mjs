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
const {battleActionOptions,previewMapAction,resolveMapAction,mapPossibleAttacks}=await import(mod(
  (await asset(file)).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
async function member(params,map=true){
  const query=new URLSearchParams({mode:'2',view:'damage-inputs',...(map?{battle:'map'}:{}),...params});
  return (await (await get('/party-formation?'+query)).json()).attacker;
}
const ct=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const engineFile=build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1];
const makeModule=async()=>await import(mod((await asset(engineFile)).replace(
  "'./turn-calculator.js'",JSON.stringify(ct))));
const {createTurnState,applyActionResult,advanceBattle}=await makeModule();

const tifa=await member({unit:'UN_FF7_P_TIFA'});
const move=tifa.mapMoves.find(row=>row.name==='Overpower+');
assert.equal(move?.battle?.landingSupport?.approachTile,true,JSON.stringify(move?.battle));
assert.equal(move.battle.targetSide,'any');
assert.deepEqual(move.targeting.area,{shape:2,radius:1,height:1});
const tile=(x,y,z=0,blocked=false)=>({x,y,z,blocked});
const terrain=Array.from({length:36},(_,i)=>tile(i%6,Math.floor(i/6)));
const unit=(key,side,x,y,over={})=>({key,side,x,y,agi:50,move:3,jump:1,ct:0,hp:5000,maxHp:5000,
  ap:100,maxAp:100,tp:100,maxTp:100,facing:'west',report:{stats:{hp:5000,atk:500,def:50,brv:97,fai:97,hit:100,dex:100,luk:100},moves:[]},...over});
const stage=(others,area=terrain)=>{
  const prepared=createTurnState({terrain:area,units:[unit('a1','a',0,0,{facing:'east',report:{...tifa,moves:[move]}}),...others]});
  return {...prepared,activeKey:'a1',phase:'move',acted:false};
};
const aim={moveId:move.id,tile:tile(3,0)};
const state=stage([unit('b1','b',4,1),unit('a2','a',3,1),unit('b2','b',1,1)]);
const preview=previewMapAction(state,aim);
assert.deepEqual(preview.targets.map(x=>x.key).sort(),['a2','b1']);
assert.deepEqual(preview.landing,{key:'a1',x:2,y:0,z:0,facing:'east'});
const hit=resolveMapAction(state,{...aim,hitOutcomes:{a2:'miss',b1:'hit'}});
assert.equal(hit.used,true,hit.error);
assert.deepEqual(hit.relocation,preview.landing);
assert.deepEqual(hit.outcomes.filter(r=>typeof r.hit==="boolean").map(r=>[r.key,r.hit]).sort(),[['a2',false],['b1',true]]);
const after=applyActionResult(state,hit);
assert.equal(after.units.find(u=>u.key==='b1').status['map-stat:hit:down'].delta,-25);
assert.equal(after.units.find(u=>u.key==='b1').status['map-stat:hit:down'].turns,3);
assert.equal(after.units.find(u=>u.key==='a2').status?.['map-stat:hit:down'],undefined);
assert.equal(after.units.find(u=>u.key==='a1').ap,68);
assert.equal(after.units.find(u=>u.key==='a1').uses[move.id],1);
const noTargets=stage([unit('b2','b',1,1)]);
assert.ok(battleActionOptions(noTargets)[0].aimTiles.some(p=>p.x===3&&p.y===0));
assert.equal(previewMapAction(noTargets,aim).error,undefined);
const empty=resolveMapAction(noTargets,aim);
assert.equal(empty.used,true,empty.error);
assert.deepEqual(empty.outcomes,[]);
assert.equal(applyActionResult(noTargets,empty).units[0].ap,68);
assert.equal(applyActionResult(noTargets,empty).units[0].x,2);
assert.equal(applyActionResult(noTargets,empty).units[0].uses[move.id],1);
const occupied=stage([unit('a2','a',2,0),unit('b2','b',1,1)]);
assert.equal(resolveMapAction(occupied,aim).used,false);
assert.equal(resolveMapAction(noTargets,{...aim,tile:tile(5,0)}).used,false);
const chosen=stage([unit('b1','b',3,0),unit('a2','a',3,1),unit('b2','b',1,1)]);
assert.equal(resolveMapAction(chosen,aim).used,false,'Choose an occupied panel through its unit.');
assert.deepEqual(previewMapAction(chosen,{moveId:move.id,targetKey:'b1'}).targets.map(r=>r.key).sort(),['a2','b1']);
console.log('Overpower+ passes selected-panel aim, both allegiances, no caster damage, after-hit Accuracy Down, missed rider, empty landing/spend, occupied and out-of-range rejection.');
