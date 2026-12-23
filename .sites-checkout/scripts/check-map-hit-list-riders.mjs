import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const {default:worker}=await import('data:text/javascript;base64,'+(await readFile('dist/server/index.js')).toString('base64'));
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(q){return q.map(()=>({results:[]}))}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
const tmp=await mkdtemp(join(tmpdir(),'map-count-effect-fixture-'));
try{
  await writeFile(join(tmp,'package.json'),'{"type":"module"}');
  for(const name of ['map-turn-actions.js','battle-calculators.js','battle-critical-math.js','calculator-inputs.js'])
    await writeFile(join(tmp,name),await readFile(new URL('../worker/'+name,import.meta.url)));
  const damage=await get('/damage-calc.map-parity-v3.js');
  assert.equal(damage.status,200);
  await writeFile(join(tmp,'damage-calc.map-parity-v3.js'),await damage.text());
  const {previewMapAction,resolveMapAction,resolvePendingMapCast,previewPendingMapCast}=await import(pathToFileURL(join(tmp,'map-turn-actions.js')));
  const terrain=Array.from({length:49},(_,i)=>({x:i%7-3,y:Math.floor(i/7)-3,z:0}));
  const tgt=(key,x,y,sleepRes=0,status={})=>({key,side:'b',x,y,hp:50000,maxHp:50000,facing:'west',status,
    report:{stats:{hp:50000,fai:50,mnd:0,def:0,ama:0,eth:0,uar:0,aar:0,spd:60,luk:100,avd:0,sleep:sleepRes,csl:sleepRes}}});
  async function fixture(unit,id,targets){
    const res=await get('/party-formation?'+new URLSearchParams({unit,mode:'4',view:'damage-inputs',battle:'map'}));
    assert.equal(res.status,200);
    const {attacker}=await res.json(), move=attacker.mapMoves.find(m=>m.id===id);
    assert.ok(move,id);
    const actor={key:'a1',side:'a',x:0,y:0,hp:5000,maxHp:5000,ap:200,tp:100,ct:100,facing:'east',
      report:{...attacker,stats:{...attacker.stats,fai:50},moves:[move]}};
    return {move,state:{activeKey:actor.key,phase:'action',terrain,units:[actor,...targets]},aim:{moveId:id,targetKey:targets[0].key}};
  }
  function run(state,aim,choices){
    const result=resolveMapAction(state,{...aim,...choices});
    assert.equal(result.used,true,result.error);
    if(!result.cast)return result;
    const castState={...state,phase:'cast'};
    const impact=resolvePendingMapCast(castState,result.cast,choices);
    assert.equal(impact.used,true,impact.error);
    return impact;
  }
  const one=[tgt('b1',2,0)], two=[...one,tgt('b2',2,1)];
  const [{state:oneA,aim:oneAim},{state:twoA,aim:twoAim}]=await Promise.all([one,two].map(targets=>fixture('UN_LW_P_ALIA_01','SK_LB_LW_ALIA_01_B',targets)));
  const oneMiss=run(oneA,oneAim,{hitOutcome:'miss'});
  assert.equal(oneMiss.changes.find(x=>x.key==='b1').patch.status['map-stat:eth:down'].delta,-46);
  const twoMiss=run(twoA,twoAim,{hitOutcome:'miss'});
  assert.equal(twoMiss.changes.find(x=>x.key==='b1').patch.status['map-stat:eth:down'].delta,-41);
  assert.equal(twoMiss.changes.find(x=>x.key==='b2').patch.status['map-stat:eth:down'].delta,-41);
  const existing=[tgt('b1',2,0,0,{'map-stat:eth:down':{delta:-60,turns:2}})];
  const fx=await fixture('UN_LW_P_ALIA_01','SK_LB_LW_ALIA_01_B',existing);
  const miss=run(fx.state,fx.aim,{hitOutcome:'miss'});
  assert.ok(!miss.changes.find(x=>x.key==='b1')?.patch?.status || miss.changes.find(x=>x.key==='b1').patch.status['map-stat:eth:down'].delta===-60);
  const bug=await fixture('UN_LW_P_SRKN','SK_LW_SRKN_EN_A_01',two);
  const both=run(bug.state,bug.aim,{hitOutcomes:{b1:'hit',b2:'miss'}});
  assert.equal(both.changes.find(x=>x.key==='b1').patch.status['map-stat:healing-power:down'].delta,-60);
  assert.equal(both.changes.find(x=>x.key==='b2')?.patch.status?.['map-stat:healing-power:down'],undefined);
  const rose=await fixture('UN_LW_P_HLNA_03','SK_LW_HLNA_03_M_1',two);
  const rosePreview=previewMapAction(rose.state,rose.aim);
  assert.equal(rosePreview.targets.length,2);
  assert.equal(rosePreview.targets[0].manualStatus.chance,45);
  const sleep=run(rose.state,rose.aim,{hitOutcomes:{b1:'hit',b2:'miss'},statusOutcomes:{'b1:sleep':'landed'}});
  assert.equal(sleep.changes.find(x=>x.key==='b1').patch.status.sleep.turns,3);
  assert.equal(sleep.changes.find(x=>x.key==='b2')?.patch.status?.sleep,undefined);
}finally{await rm(tmp,{recursive:true,force:true});}
console.log('Hit-list status rate and timed strength share the resolved footprint, including declared misses.');
