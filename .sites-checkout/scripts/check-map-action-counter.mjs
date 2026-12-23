import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const {default:worker}=await import('data:text/javascript;base64,'+(await readFile('dist/server/index.js')).toString('base64'));
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(q){return q.map(()=>({results:[]}))}};
const tmp=await mkdtemp(join(tmpdir(),'map-count-counter-fixture-'));
try{
  await writeFile(join(tmp,'package.json'),'{"type":"module"}');
  for(const name of ['map-turn-actions.js','map-turn-engine.js','turn-calculator.js','battle-calculators.js','battle-critical-math.js','calculator-inputs.js'])
    await writeFile(join(tmp,name),await readFile(new URL('../worker/'+name,import.meta.url)));
  const damage=await worker.fetch(new Request('https://workshop.test/damage-calc.map-parity-v3.js'),{DB});
  assert.equal(damage.status,200);
  await writeFile(join(tmp,'damage-calc.map-parity-v3.js'),await damage.text());
  const {liveMapDamageState}=await import(pathToFileURL(join(tmp,'map-turn-actions.js')));
  const {createTurnState,applyActionResult,finishFacing,beginMapCast,finishMapCast}=await import(pathToFileURL(join(tmp,'map-turn-engine.js')));
  const terrain=[{x:0,y:0,z:0},{x:1,y:0,z:0}];
  const initial=createTurnState({terrain,units:[
    {key:'a',side:'a',x:0,y:0,hp:500,maxHp:500,agi:90,move:3,jump:1,ct:100},
    {key:'b',side:'b',x:1,y:0,hp:500,maxHp:500,agi:80,move:3,jump:1,ct:80},
  ]});
  const turn={...initial,phase:'action',activeKey:'a'};
  const move={battle:{targetSide:'enemy'},damageState:{unresolved:[],rules:[{key:'actions',label:'Actions',op:'ramp',max:3,value:30}]}};
  const delta=state=>liveMapDamageState(state,state.units[0],state.units[1],move,[state.units[1]]);
  assert.equal(delta(turn).bonus,10,'the opening action counts at damage time');
  const acted=applyActionResult(turn,{used:true});
  assert.equal(acted.units[0].actionCount,1);
  assert.equal(finishFacing(acted,'east').units[0].actionCount,1,'normal end turn does not count again');
  const waited=finishFacing({...turn,phase:'facing'},'east');
  assert.equal(waited.units[0].actionCount,1,'Wait counts once even with no action button');
  const cast=beginMapCast(turn,{used:true,cast:{casterKey:'a',castSpeed:500,castTimeDelta:0}});
  assert.equal(cast.units[0].actionCount,1,'reservation counts once');
  const impact={...cast,phase:'cast',activeCastId:1};
  assert.equal(delta(impact).bonus,10,'a queued spell release reuses the committed count');
  assert.equal(finishMapCast(impact,{used:true}).units[0].actionCount,1,'the charged release does not count twice');
}finally{await rm(tmp,{recursive:true,force:true});}
console.log('Caster action count includes the current action and Wait, with no charge-release double count.');
