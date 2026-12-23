import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const url=source=>'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
const bundle=await readFile('dist/server/index.js','utf8');
const {default:worker,tableData,workshopHealingAction,mapBattleAbilityMeta,mapBattleSupport,mapDirectEffectPlan}=await import(url(bundle+
  '\nexport {tableData,workshopHealingAction,mapBattleAbilityMeta,mapBattleSupport,mapDirectEffectPlan};'));
const [skills,effects]=await Promise.all(['abilities','effects'].map(tableData));
const build=await readFile('worker/build.mjs','utf8');
const paths=build.match(/'\/(map-turn-actions\.v\d+\.js)'/);
const fetchText=async path=>(await worker.fetch(new Request('https://workshop.test/'+path),{})).text();
const hp=url((await fetchText('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(url(await fetchText('calculator-inputs.js')))));
const {battleActionOptions,previewMapAction,resolveMapAction,prepareMapCast,previewPendingMapCast,resolvePendingMapCast,mapPendingCastFootprint,effectiveReport}=await import(url(
  (await fetchText(paths[1])).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(url(await fetchText('damage-calc.map-parity-v4.js'))))));
function compile(id){
  const r=skills[id],d=r.data,meta=mapBattleAbilityMeta(d,d.eff_type===4?'buff':null);
  const support=mapBattleSupport(r,d,effects,meta,skills);
  return {id,name:r.name,record:r,model:support,battle:{...meta,...support},
    targeting:{range:{shape:d.range_s??0,radius:d.range_l??0,height:d.range_h??0,minimum:d.range_m??0},
      area:{shape:d.eff_s??0,radius:d.eff_l??0,height:d.eff_h??0},maxTargets:d.selectable_target_num??null}};
}

const terrain=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:0}));

const t=url((await fetchText('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(url(await fetchText('calculator-inputs.js')))));
const {createTurnState,advanceBattle,beginMapCast,finishFacing,finishMapCast,moveActiveUnit}=await import(url(
 (await fetchText(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1])).replace("'./turn-calculator.js'",JSON.stringify(t))));
const stats={hp:4000,def:0,mnd:0,brv:97,fai:97,dex:150,luk:150,hit:0,avd:0,cst:0,aar:15};
const u=(key,side,x,m,extra={})=>({key,side,x,y:2,z:0,hp:4000,maxHp:4000,ap:100,tp:100,maxAp:100,maxTp:100,ct:key==='a'?100:0,
 agi:10,move:3,jump:2,report:{stats,moves:m?[m]:[]},...extra});

const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const report=await (await worker.fetch(new Request('https://workshop.test/party-formation?unit=UN_FF13_P_HOPE&subjob=JB_FF13_HOPE&mode=4&view=damage-inputs&battle=map&coverage=components'),{DB})).json();
const id='SK_FF13_HOPE_S_3';
let m=report.attacker?.mapMoves?.find(move=>move.id===id);
if(!m){
  const fallback=compile(id);
  assert.fail('Stopga is missing from the selected loadout; available '+report.attacker?.mapMoves?.map(x=>x.id).join(',')+' compiler='+JSON.stringify(fallback.model));
}
assert.equal(m.battle.unsupported,undefined);
assert.equal(m.battle.effectsFullyModeled,false);
assert.deepEqual(m.battle.manualStatus,{key:'stop',name:'Stop',turns:30,clock:'ticks'});
assert.match(m.battle.unmodeledEffects.join(' '),/Reflect/);
const a=u('a','a',1,m), primary=u('b','b',4), splash=u('c','a',5), outside=u('d','b',6), high=u('height','b',4,null,{y:1,z:2});
terrain.find(t=>t.x===4&&t.y===1).z=2;
const setup=createTurnState({terrain,units:[a,primary,splash,outside,high]});
const acting=moveActiveUnit(advanceBattle(setup),null);
for(const key of ['a','c','d'])assert.equal(prepareMapCast(acting,{moveId:id,targetKey:key}).used,false);
const readyPlan=prepareMapCast(acting,{moveId:id,targetKey:'b'});
assert.ok(readyPlan.used,readyPlan.error);
const queue=beginMapCast(acting,readyPlan);
assert.equal(queue.units[0].tp,78);assert.equal(queue.units[0].uses[id],1);
const ready=advanceBattle(finishFacing(queue,'east'));
assert.equal(ready.phase,'cast');
const {snapshotStudyState,restoreStudyState}=await import(url(await readFile('worker/map-turn-study.js','utf8')));
const snapshot=snapshotStudyState(ready);
const restored=restoreStudyState(setup,JSON.parse(JSON.stringify(snapshot)));
assert.deepEqual(restored.casting[0].areaReleaseAim.map(x=>x.key),['a','b','c']);
for(const mutate of [
 c=>delete c.areaReleaseAim,
 c=>c.areaReleaseAim[1].key='d',
 c=>c.areaReleaseAim.push(c.areaReleaseAim[1]),
]){
 const edited=structuredClone(snapshot); mutate(edited.casting[0]);
 assert.throws(()=>restoreStudyState(setup,edited),/checkpoint no longer matches/);
}
const row=restored.casting[0], pending=mapPendingCastFootprint(restored,row);
assert.deepEqual(pending.targets.map(x=>x.key),['b','c']);
const {targets}=previewPendingMapCast(ready,row);
assert.deepEqual(targets.map(x=>x.key),['b','c']);
assert.ok(targets.every(x=>x.manualStatus.chance>0&&x.requiresOutcome!==true));
const enemyCast={id:99,casterKey:'b',name:'Enemy spell',dueTick:ready.tick+40};
const board={...ready,casting:[...ready.casting,enemyCast]};
const outcomes={statusOutcomes:{b:'landed',c:'resisted'}};
const result=resolvePendingMapCast(board,row,outcomes);
assert.ok(result.used&&!result.fizzle,result.error??result.log.join(' '));
const done=finishMapCast(board,result), get=k=>done.units.find(x=>x.key===k);
assert.equal(get('a').tp,78);assert.equal(get('a').uses[id],1);
assert.equal(get('b').ct,board.units[1].ct);
assert.deepEqual(get('b').status.stop,{turns:30,clock:'ticks',source:'Stopga'});
for(const key of ['a','c','d','height'])assert.equal(get(key).status.stop,undefined);
assert.equal(done.casting.some(x=>x.id===99),false);
for(const [key,change] of [['b',{x:3}],['c',{y:3}],['a',{x:0}]]){
  const changed={...ready,units:ready.units.map(x=>x.key===key?{...x,...change}:x)};
  assert.equal(mapPendingCastFootprint(changed,row).held,true,key);
  assert.equal(resolvePendingMapCast(changed,row,outcomes).retry,true,key);
}
console.log('Stopga: 22 TP once, exact height and area, separate landed/resisted outcomes, 30-tick Stop and cast cancellation. Changed areas are held.');
