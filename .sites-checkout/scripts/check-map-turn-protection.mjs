import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
const src=await readFile('dist/server/index.js');
const {default:worker}=await import('data:text/javascript;base64,'+src.toString('base64'));
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(q){return q.map(()=>({results:[]}))}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
const params=new URLSearchParams({unit:'UN_FF4_P_ROSA',subjob:'JB_LW_WHM_ICE',mode:4,view:'damage-inputs',battle:'map'});
const casterReport=(await(await get('/party-formation?'+params)).json()).attacker;
const ids=['SK_LW_WHM_S_2','SK_LW_WHM_S_3'];
for(const [i,id] of ids.entries()){
  const move=casterReport.mapMoves.find(row=>row.id===id);
  assert.deepEqual([move.battle.tp,move.battle.uses,move.battle.cast,move.battle.castSpeed,move.battle.targetSide,move.battle.effectsFullyModeled],
    [12,5,'pending',320,'ally',true]);
  assert.deepEqual(move.targeting.range,{shape:1,radius:3,height:2,minimum:0});
  assert.deepEqual(move.battle.effects,[{status:i?'shell':'protect',rate:25,turns:3,probability:100}]);
}
const tmp=await mkdtemp(join(tmpdir(),'map-protection-'));
try{
  await writeFile(join(tmp,'package.json'),'{"type":"module"}');
  for(const name of ['map-turn-actions.js','map-turn-engine.js','battle-calculators.js','battle-critical-math.js','calculator-inputs.js','turn-calculator.js'])
    await writeFile(join(tmp,name),await readFile(new URL('../worker/'+name,import.meta.url)));
  const damage=await get('/damage-calc.map-parity-v3.js');
  assert.equal(damage.status,200);
  await writeFile(join(tmp,'damage-calc.map-parity-v3.js'),await damage.text());
  const {battleActionOptions,prepareMapCast,resolvePendingMapCast,resolveMapAction}=await import(pathToFileURL(join(tmp,'map-turn-actions.js')));
  const {finishFacing,createTurnState,beginMapCast}=await import(pathToFileURL(join(tmp,'map-turn-engine.js')));
  const terrain=[{x:0,y:0,z:0},{x:1,y:0,z:0},{x:2,y:0,z:0}];
  const rosa={key:'a1',side:'a',name:'Rosa',x:0,y:0,hp:1000,ap:0,maxAp:100,tp:30,
    report:{...casterReport,moves:casterReport.mapMoves}};
  const ally={key:'a2',side:'a',name:'Ally',x:1,y:0,hp:1000,maxHp:1000,facing:'east',ct:100,turns:0,
    report:{stats:{hp:1000,def:0,mnd:0,asl:0,ama:0,uar:0,fai:50}}};
  const move=(mode,id)=>({id,name:id,mode,formulaKnown:true,baseStat:mode==='physical'?'atk':'mag',weights:[0,0,0],
    hits:1,attackType:mode==='physical'?1:5,element:0,modifier:100,size:'unit',
    battle:{kind:'damage',targetSide:'enemy',cast:'instant',ap:0,tp:0,uses:2},
    targeting:{range:{shape:1,minimum:1,radius:2,height:1}}});
  const enemy={key:'b1',side:'b',name:'Enemy',x:2,y:0,hp:1000,ap:0,tp:0,report:{stats:{atk:100,mag:100,brv:50,fai:50},
    moves:[move('physical','slash'),move('magical','fire')]}};
  const state={...createTurnState({units:[rosa,ally,enemy].map(unit=>({agi:70,move:3,jump:1,...unit})),terrain}),
    activeKey:'a1',phase:'action'};
  let statuses={};
  for(const [i,id] of ids.entries()){
    const selected=battleActionOptions(state).find(row=>row.id===id);
    assert.equal(selected.disabled,false);
    assert.deepEqual(selected.targets.map(x=>x.key),['a1','a2']);
    const queue=prepareMapCast(state,{moveId:id,targetKey:'a2'});
    assert.equal(queue.used,true);
    assert.equal(queue.cast.castTimeDelta,-(casterReport.battle.castTime.support??0));
    assert.equal(beginMapCast(state,queue).casting[0].dueTick,Math.ceil(1000/(queue.cast.castSpeed+queue.cast.castTimeDelta)));
    assert.deepEqual(queue.changes[0].patch,{tp:18,uses:{[id]:1}});
    assert.equal(queue.changes.some(change=>change.patch.status),false);
    const released=resolvePendingMapCast({...state,phase:'cast',units:[{...rosa,...queue.changes[0].patch},{...ally,status:statuses},enemy]},queue.cast);
    statuses=released.changes.find(change=>change.key==='a2').patch.status;
    assert.deepEqual(statuses[i?'shell':'protect'],{rate:25,turns:3,source:i?'Shell':'Protect'});
  }
  function check(status,id,expected){
    const hit=resolveMapAction({...state,activeKey:'b1',units:[rosa,{...ally,status},enemy]},{moveId:id,targetKey:'a2',hitOutcome:'hit'});
    assert.equal(hit.outcomes[0].damage,expected);
  }
  check({},'slash',100);check({},'fire',100);
  check({protect:statuses.protect},'slash',75);check({protect:statuses.protect},'fire',100);
  check({shell:statuses.shell},'slash',100);check({shell:statuses.shell},'fire',75);
  check(statuses,'slash',75);check(statuses,'fire',75);
  const after=finishFacing({...state,activeKey:'a2',phase:'facing',tick:2,statusTouched:[],turnStartCt:100,
    units:[rosa,{...ally,status:{...statuses,protect:{...statuses.protect,turns:1}}},enemy]},'east');
  assert.equal(after.units[1].status.protect,undefined);
  assert.equal(after.units[1].status.shell.turns,2);
}finally{await rm(tmp,{recursive:true,force:true});}
console.log('Archive-backed Protect/Shell: cast, costs, ally targeting, separate physical/magical reduction, and expiry.');
