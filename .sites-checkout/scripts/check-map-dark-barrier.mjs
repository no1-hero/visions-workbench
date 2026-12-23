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
const {battleActionOptions,previewMapAction,resolveMapAction,resolvePendingMapCast,resolveProjectedQuicken,prepareMapCast,mapPossibleAttacks,effectiveReport}=await import(mod(
  (await asset(file)).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
async function member(params,map=true){
  const query=new URLSearchParams({mode:'2',view:'damage-inputs',...(map?{battle:'map'}:{}),...params});
  return (await (await get('/party-formation?'+query)).json()).attacker;
}
const ct=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const engineFile=build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1];
const makeModule=async()=>await import(mod((await asset(engineFile)).replace(
  "'./turn-calculator.js'",JSON.stringify(ct))));
const {createTurnState,applyActionResult,beginMapCast,advanceBattle,finishFacing,finishMapCast,upcomingTurns}=await makeModule();

const {moveActiveUnit}=await makeModule();
const report=await member({unit:'UN_FF4_P_GLBZ',mode:'4',coverage:'components'});
const enemyReport=await member({unit:'UN_ADSN_P_ADSN',mode:'4'});
const move=report.mapMoves.find(x=>x.id==='SK_FF4_GLBZ_M_3');
assert.ok(move);
assert.equal(move.battle.unsupported,undefined);
assert.equal(move.battle.effectsFullyModeled,false);
assert.match(move.battle.unmodeledEffects.join(' '),/overlapping/);
const normal=report.mapMoves.find(x=>/_ATK$/i.test(x.id));
const spell=enemyReport.mapMoves.find(x=>x.name==='Rhythmic Fake');
assert.ok(normal?.battle.kind==='damage'&&spell?.battle.kind==='damage');
const body=(key,side,x,source,moves)=>({key,side,x,y:0,z:0,hp:key==='a'?3000:12000,maxHp:12000,
  tp:100,maxTp:100,ap:100,maxAp:100,ct:key==='a'?100:0,agi:80,move:3,jump:2,
  facing:'east',turns:0,status:{},report:{...source,stats:{...source.stats,atk:1400,mag:1400},moves}});
const a=body('a','a',0,report,[move,normal]), b=body('b','b',1,enemyReport,[spell]);
const terrain=[{x:0,y:0,z:0},{x:1,y:0,z:0}];
const setup=createTurnState({terrain,units:[a,b]});
const acting=moveActiveUnit(advanceBattle(setup),null);
assert.equal(prepareMapCast(acting,{moveId:move.id,targetKey:'b'}).used,false);
assert.equal(prepareMapCast({...acting,units:[{...acting.units[0],tp:35},acting.units[1]]},{moveId:move.id,targetKey:'a'}).used,false);
const plan=prepareMapCast(acting,{moveId:move.id,targetKey:'a'});
assert.ok(plan.used,plan.error);
const queue=beginMapCast(acting,plan);
assert.equal(queue.units[0].tp,64);
assert.equal(queue.units[0].uses[move.id],1);
assert.deepEqual(queue.units[0].status,{});
const ready=advanceBattle(finishFacing(queue,'east'));
assert.equal(ready.phase,'cast');
const cast=ready.casting.find(x=>x.casterKey==='a');
const ret=resolvePendingMapCast(ready,cast);
assert.ok(ret.used&&!ret.fizzle,ret.error);
assert.deepEqual(ret.changes.map(x=>x.key),['a']);
let released=finishMapCast(ready,ret);
const getUnit=(state,key='a')=>state.units.find(x=>x.key===key);
const self=getUnit(released);
assert.deepEqual([self.tp,self.uses[move.id]],[64,1]);
assert.deepEqual(self.status['map-timed-barrier:all'],{scope:'all',reduction:30,turns:3});
assert.deepEqual(self.status['map-hp-absorb'],{rate:30,turns:3,source:move.name,name:'Absorb HP'});
const occupied={...ready,units:ready.units.map(u=>u.key==='a'?{...u,status:{'map-hp-absorb':{rate:50,turns:2}}}:u)};
const hold=resolvePendingMapCast(occupied,cast);
assert.equal(hold.used,false);assert.match(hold.error,/Replacing active Absorb HP/);
assert.equal(hold.changes?.length??0,0,'No partial barrier commit on a held grant');
const priorBarrier=(scope,reduction)=>({...ready,units:ready.units.map(u=>u.key==='a'?
 {...u,status:{['map-timed-barrier:'+scope]:{scope,reduction,turns:2}}}:u)});
const stronger=resolvePendingMapCast(priorBarrier('all',40),cast);
assert.ok(stronger.used,stronger.error);
assert.equal(stronger.changes[0].patch.status['map-timed-barrier:all'].reduction,40);
assert.equal(stronger.changes[0].patch.status['map-hp-absorb'].rate,30);
for(const [scope,reduction] of [['all',30],['magical',40]]){
 const pending=resolvePendingMapCast(priorBarrier(scope,reduction),cast);
 assert.equal(pending.used,false);
 assert.equal(pending.changes?.length??0,0);
}

const swing=(attacker,target,moveId,hitOutcome='hit')=>{
  const state={...released,phase:'action',activeKey:attacker.key,units:[attacker,target]};
  return resolveMapAction(state,{moveId,targetKey:target.key,hitOutcome});
};
const incoming=status=>{
  const res=swing(getUnit(released,'b'),{...self,status},spell.id);
  assert.ok(res.used,res.error);
  return res.outcomes.find(x=>x.key==='a').damage;
};
assert.ok(incoming(self.status)<incoming({}));
const hit=swing(self,getUnit(released,'b'),normal.id);
assert.ok(hit.used,hit.error);
const dealt=hit.outcomes.find(x=>x.key==='b').damage;
assert.ok(dealt>0);
assert.equal(hit.changes.find(x=>x.key==='a').patch.hp,self.hp+Math.floor(dealt*0.3));
const cursed=swing({...self,status:{...self.status,curse:{turns:2}}},getUnit(released,'b'),normal.id);
assert.equal(cursed.changes.find(x=>x.key==='a')?.patch.hp,undefined);
for(let end=1;end<=3;end++){
  released=finishFacing({...released,phase:'facing',activeKey:'a',turnStartCt:100,statusTouched:[]},'east');
  const status=getUnit(released).status;
  for(const key of ['map-timed-barrier:all','map-hp-absorb'])assert.equal(status[key]?.turns,end===3?undefined:3-end,key);
}
console.log('Dark Barrier: one payment of 36 TP, self-only, real mitigation and damage lifesteal, both expire after three turns; overlaps held atomically.');
