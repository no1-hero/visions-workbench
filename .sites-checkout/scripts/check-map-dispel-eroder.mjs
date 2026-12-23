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
 agi:10,move:3,jump:2,report:{stats,basicStats:{spd:key==='b'?80:100},moves:m?[m]:[]},...extra});
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const reply=await (await worker.fetch(new Request('https://workshop.test/party-formation?unit=UN_LW_P_CHEL&subjob=JB_LW_GRM_ICE&mode=4&view=damage-inputs&battle=map&coverage=components'),{DB})).json();
const id='SK_LW_EC_GRM_C_03C';
const m=reply.attacker?.mapMoves?.find(row=>row.id===id);
assert.ok(m,JSON.stringify(compile(id).battle)+' '+reply.attacker?.mapMoves?.map(r=>r.id));
assert.equal(m.battle.unsupported,undefined,JSON.stringify(m.battle));
assert.deepEqual([m.battle.castSpeed,m.battle.tp,m.battle.uses,m.battle.effectsFullyModeled],[360,24,4,false]);
const a=u('a','a',0,m), b=u('b','b',4), c=u('c','a',5), d=u('d','b',6), high=u('high','b',4,null,{y:1,z:2});
terrain.find(t=>t.x===4&&t.y===1).z=2;
const targets=[a,b,c,d,high], setup=createTurnState({terrain,units:targets});
const acting=moveActiveUnit(advanceBattle(setup),null);
const command={moveId:id,targetKey:'b'};
for(const key of ['a'])assert.equal(prepareMapCast(acting,{...command,targetKey:key}).used,false);
assert.equal(prepareMapCast({...acting,units:acting.units.map(x=>x.key==='a'?{...x,tp:23}:x)},command).used,false);
assert.equal(prepareMapCast({...acting,units:acting.units.map(x=>x.key==='a'?{...x,uses:{[id]:4}}:x)},command).used,false);
const plan=prepareMapCast(acting,command);
assert.ok(plan.used,plan.error);
const queue=beginMapCast(acting,plan);
assert.equal(queue.units[0].tp,76);assert.equal(queue.units[0].uses[id],1);
const ready=advanceBattle(finishFacing(queue,'east'));
assert.equal(ready.phase,'cast');
const {snapshotStudyState,restoreStudyState}=await import(url(await readFile('worker/map-turn-study.js','utf8')));
const restored=restoreStudyState(setup,JSON.parse(JSON.stringify(snapshotStudyState(ready))));
const row=restored.casting[0];
assert.deepEqual(row.areaReleaseAim.map(x=>x.key),['a','b','c']);
assert.deepEqual(mapPendingCastFootprint(ready,row).targets.map(x=>x.key),['b','c']);
const buff={haste:{turns:2},'map-stat:atk':{delta:20,turns:2},'map-stat:physical-boost':{delta:20,turns:2},
  'map-stat:magic-boost':{delta:20,turns:2},'map-stat:mag:down':{delta:-20,turns:2},
  barrier:{scope:'all',reduction:30,hits:2}};
const board={...ready,units:ready.units.map(x=>x.key==='b'?{...x,ct:81,agi:100,status:buff}:
  x.key==='c'?{...x,ct:49,agi:120,status:{...buff,dispelGuard:{charges:2}}}:x)};
const preview=previewPendingMapCast(board,row);
assert.deepEqual(preview.targets.map(r=>r.buffEffects.find(x=>x.startsWith('CT '))),['CT 81 → 73','CT 49 → 45']);
const result=resolvePendingMapCast(board,row);
assert.ok(result.used&&!result.fizzle,result.error??result.log?.join(' '));
assert.deepEqual(result.changes.find(x=>x.key==='a')?.patch,{ap:100});
const done=finishMapCast(board,result), get=k=>done.units.find(x=>x.key===k);
assert.equal(get('a').tp,76);assert.equal(get('a').uses[id],1);
for(const [key,ct,agi,guard] of [['b',73,80,undefined],['c',45,95,1]]){
 const x=get(key), s=x.status;
 assert.equal(x.ct,ct);
 assert.equal(x.agi,key==='b'?100:120);
 assert.equal(s['map-stat:spd:down'].delta,agi-x.agi);
 assert.equal(s['map-stat:spd:down'].turns,3);
 assert.equal(s['map-stat:aar:down'].turns,3);
 assert.equal(s['map-stat:aar:down'].delta,-15);
 for(const lane of ['haste','map-stat:physical-boost','map-stat:magic-boost'])assert.equal(s[lane],undefined);
 assert.equal(s['map-stat:atk']?.delta,guard?20:undefined);
 assert.equal(s.dispelGuard?.charges,guard);
 assert.deepEqual(s.barrier,buff.barrier);
 assert.equal(s['map-stat:mag:down'].delta,-20);
}
for(const key of ['d','high'])assert.equal(result.changes.find(x=>x.key===key),undefined);
for(const [extra,why] of [[{stop:{turns:30,clock:'ticks'}},/active Stop/],[{'map-stat:debuff-res':{delta:50,turns:2}},/Debuff Resistance/]]){
 const overlap={...board,units:board.units.map(x=>x.key==='b'?{...x,status:{...x.status,...extra}}:x)};
 const held=resolvePendingMapCast(overlap,row);
 assert.equal(held.retry,true);
 assert.match(held.error,why);
 assert.deepEqual(held.changes,[]);
}
const moved={...board,units:board.units.map(x=>x.key==='c'?{...x,y:3}:x)};
assert.equal(resolvePendingMapCast(moved,row).held,true);
let elapsed=done;
for(let end=1;end<=3;end++){
  elapsed=finishFacing({...elapsed,phase:'facing',activeKey:'b',turnStartCt:100,statusTouched:[]},'east');
  const s=elapsed.units.find(x=>x.key==='b').status;
  assert.equal(s['map-stat:spd:down']?.turns,end<3?3-end:undefined);
  assert.equal(s['map-stat:aar:down']?.turns,end<3?3-end:undefined);
}
console.log('Dispel [Eroder]: charged cross, 24 TP once, per-recipient removal and current CT, 3T AGI/area resistance breaks, guarded overlaps.');
