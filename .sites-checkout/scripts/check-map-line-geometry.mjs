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
const [fang,zoma,yuna,veritas,sglaciella]=await Promise.all([
  'UN_FF13_P_FANG','UN_DQTC_P_ZOMA','UN_FF10_P_YUNA','UN_LW_P_VRRE','UN_LW_P_GRSR_04'
].map(unit=>member({unit})));
const tile=(x,y,z=0)=>({x,y,z});
const field=Array.from({length:81},(_,i)=>tile(i%9,Math.floor(i/9)));
const stub=(key,side,x,y,hp=5000)=>({key,side,x,y,hp,maxHp:5000,ap:100,maxAp:100,tp:100,maxTp:100,
  report:{stats:{hp:5000,atk:500,mag:500,brv:97,fai:97},moves:[]}});
const state=(m,move,units,terrain=field)=>({phase:'action',activeKey:'caster',terrain,units:[
  {...stub('caster','a',4,6),report:{...m,moves:[move]}},...units]});
const keys=preview=>preview.targets.map(row=>row.key).sort();
const attacks=(r)=>{assert.ok(r.outcomes,JSON.stringify(r));return r.outcomes.filter(row=>row.hit).map(row=>row.key).sort();};
const breakThrust=fang.mapMoves.find(m=>m.name==='Break Thrust');
assert.ok(breakThrust.battle.throughTarget);
const thrustUnits=[stub('near','b',4,5),stub('middle','a',4,4),stub('selected','b',4,3),
  stub('side','b',5,4),stub('out','b',4,2),stub('ko','b',4,4,0)];
const thrustState=state(fang,breakThrust,thrustUnits);
const thrust={moveId:breakThrust.id,targetKey:'selected'};
assert.ok(battleActionOptions(thrustState)[0].targets.some(row=>row.key==='selected'),
  'Intervening units do not block a through-target attack');
assert.deepEqual(keys(previewMapAction(thrustState,thrust)),['middle','near','selected']);
assert.deepEqual(attacks(resolveMapAction(thrustState,{...thrust,hitOutcome:'hit'})),['middle','near','selected']);
assert.equal(resolveMapAction(thrustState,{...thrust,targetKey:'side',hitOutcome:'hit'}).used,false);
const thrustEnemy={...breakThrust,battle:{...breakThrust.battle,targetSide:'enemy',affectedSide:'enemy'}};
assert.deepEqual(keys(previewMapAction(state(fang,thrustEnemy,thrustUnits),thrust)),['near','selected']);

const blizzard=zoma.mapMoves.find(m=>m.name==='Freezing Blizzard');
assert.equal(blizzard.targeting.range.width,2);
const wideUnits=[stub('front','b',4,4),stub('left','b',3,5),stub('right','a',5,3),
  stub('far','b',4,2),stub('outside','b',6,5),stub('tall','b',5,4)];
const wideState=state(zoma,blizzard,wideUnits,field.map(t=>t.x===5&&t.y===4?{...t,z:10}:t));
const wide={moveId:blizzard.id,targetKey:'front'};
assert.deepEqual(keys(previewMapAction(wideState,wide)),['front','left','right']);
const start=resolveMapAction(wideState,wide);
assert.equal(start.changes[0].patch.ap,100-blizzard.battle.ap);
const wideResult=resolvePendingMapCast(wideState,start.cast,{hitOutcome:'hit'});
assert.deepEqual(attacks(wideResult),['front','left','right']);
assert.equal(wideResult.changes.find(x=>x.key==='caster')?.patch.ap,undefined);
const withoutCenter={...wideState,units:wideState.units.filter(x=>x.key!=='front')};
const empty={moveId:blizzard.id,tile:{x:4,y:4}};
assert.ok(battleActionOptions(withoutCenter)[0].aimTiles.some(row=>row.x===4&&row.y===4));
assert.deepEqual(keys(previewMapAction(withoutCenter,empty)),['left','right']);
assert.ok(mapPossibleAttacks({...withoutCenter,units:withoutCenter.units.map(x=>({...x,side:x.side==='a'?'b':'a'}))},'left').attackers
  .some(x=>x.attacks.some(m=>m.id===blizzard.id)));

const ray=yuna.mapMoves.find(m=>m.name==='Energy Ray');
assert.equal(ray.targeting.area.shape,3);
assert.equal(ray.targeting.area.width,2);
const rayUnits=[stub('center','b',4,3),stub('left','b',3,3),stub('up-right','b',5,2),
  stub('behind','b',4,4),stub('far-aside','b',6,3),stub('tall','b',3,2)];
const rayState=state(yuna,ray,rayUnits,field.map(t=>t.x===3&&t.y===2?{...t,z:5}:t));
assert.deepEqual(keys(previewMapAction(rayState,{moveId:ray.id,targetKey:'center'})),['center','left','up-right']);
const rotated=state(yuna,ray,rayUnits.map(u=>({...u,x:4+6-u.y,y:6+u.x-4})),
 field.map(t=>t.x===8&&t.y===5?{...t,z:5}:t));
assert.deepEqual(keys(previewMapAction(rotated,{moveId:ray.id,targetKey:'center'})),['center','left','up-right'],
 'Rotation preserves the strip and its height exclusions');

const wall=veritas.mapMoves.find(m=>m.name==='Demon Wall');
assert.equal(wall?.targeting.range.width,3);
const fate=sglaciella.mapMoves.find(m=>m.name==='Fate of an Inherited Life');
assert.equal(fate.targeting.area.shape,6);
const inherited=state(sglaciella,fate,[stub('center','b',4,3),stub('inner','b',5,4),stub('tip','b',2,1),
  stub('outer-edge','b',6,3),stub('outside','b',1,1)]);
inherited.units[0].ct=100;
const fateAim={moveId:fate.id,targetKey:'center'};
const fatePreview=previewMapAction(inherited,fateAim);
assert.deepEqual(keys(fatePreview),['center','inner','tip']);
assert.match(fatePreview.effect,/Caster CT \+70% for 3 targets/);
const fateImpact=resolveMapAction(inherited,{...fateAim,hitOutcomes:{center:'hit',inner:'miss',tip:'hit'}});
assert.ok(fateImpact.used,fateImpact.error);
assert.deepEqual(attacks(fateImpact),['center','tip']);
assert.equal(fateImpact.changes.find(row=>row.key==='caster').patch.ct,170);
console.log('Fate of an Inherited Life: inner box and diagonal tips, and an evading target still counts for caster CT.');
console.log('Archive-backed cardinal piercing, width-2/3 forward lines, sideways strip, height and legal recipient checks passed.');

const [prompto,originalPrompto]=await Promise.all(['UN_FF15_P_PRMT','UN_FF15_P_PRMP'].map(unit=>member({unit})));
const piercer=prompto.mapMoves.find(m=>m.name==='Piercer'), originalPiercer=originalPrompto.mapMoves.find(m=>m.name==='Piercer');
assert.deepEqual(piercer.targeting,originalPiercer.targeting);
assert.deepEqual(piercer.targeting.range,{shape:1,radius:5,height:1,minimum:2});
assert.equal(piercer.targeting.maxTargets,null);
assert.equal(piercer.targeting.trajectory,'straight');
assert.equal(piercer.targeting.piercing,false);
assert.ok(!piercer.battle.throughTarget&&piercer.battle.requiresLineCheck);
assert.equal(piercer.accuracyBonus,30);
assert.doesNotMatch(piercer.description,/& Piercing/);
const pierceState=state(prompto,piercer,[stub('chosen','b',4,3),stub('far','b',4,2),stub('aside','b',6,4)]);
const aim={moveId:piercer.id,targetKey:'chosen'};
assert.deepEqual(keys(previewMapAction(pierceState,aim)),['chosen']);
const impact=resolveMapAction(pierceState,{...aim,hitOutcome:'hit'});
assert.deepEqual(attacks(impact),['chosen']);
assert.equal(impact.changes.find(row=>row.key==='caster').patch.ap,100-piercer.battle.ap);
assert.equal(impact.changes.find(row=>row.key==='caster').patch.uses[piercer.id],1);
assert.ok(!battleActionOptions(pierceState)[0].targets.some(row=>row.key==='far'));
assert.equal(resolveMapAction(pierceState,{...aim,targetKeys:['chosen','aside'],hitOutcome:'hit'}).used,false);
const rising=state(originalPrompto,originalPiercer,[stub('height-one','b',4,3)],field.map(t=>
  t.x===4&&t.y===3?{...t,z:1}:t));
const risingAim={moveId:originalPiercer.id,targetKey:'height-one'};
assert.deepEqual(keys(previewMapAction(rising,risingAim)),['height-one']);
assert.equal(previewMapAction({...rising,terrain:rising.terrain.map(t=>t.x===4&&t.y===5?{...t,z:1}:t)},risingAim).targets.length,0);
console.log('Prompto (TEST) Piercer matches Original targeting and leaves all other units untouched.');

const psaro=await member({unit:'UN_DQTC_P_PSAR'});
const crimson=psaro.mapMoves.find(m=>m.name==='Crimson Cuts');
assert.equal(crimson.targeting.range.shape,14);
assert.equal(crimson.size,'area');
const t={moveId:crimson.id};
for(const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]]){
  const pos=(front,side=0)=>({x:4+dx*front-dy*side,y:4+dy*front+dx*side});
  const unit=(key,side,front,wing=0,hp=5000)=>{const {x,y}=pos(front,wing);return stub(key,side,x,y,hp);};
  const stage={...state(psaro,crimson,[unit('near','b',1),unit('stem','b',2),unit('left','a',3,-1),
    unit('right','b',3,1),unit('early-wing','b',2,1),unit('tall','b',3),unit('past','b',4),
    unit('ko','b',1,0,0)],field.map(c=>c.x===pos(3).x&&c.y===pos(3).y?{...c,z:2}:c))};
  stage.units[0]={...stage.units[0],x:4,y:4};
  assert.ok(battleActionOptions(stage)[0].targets.some(row=>row.key==='left'));
  const aim={...t,targetKey:'left'};
  assert.deepEqual(keys(previewMapAction(stage,aim)),['left','near','right','stem']);
  const hit=resolveMapAction(stage,{...aim,hitOutcome:'hit'});
  assert.deepEqual(attacks(hit),['left','near','right','stem']);
  const payable=hit.changes.find(x=>x.key==='caster').patch;
  assert.equal(payable.ap,70); assert.equal(payable.uses[crimson.id],1);
  assert.equal(resolveMapAction(stage,{...t,targetKey:'early-wing',hitOutcome:'hit'}).used,false);
  const empty={...stage,units:stage.units.filter(x=>x.key!=='stem')};
  assert.deepEqual(keys(previewMapAction(empty,{...t,tile:pos(2)})),['left','near','right']);
}
console.log('Crimson Cuts: four rotated five-panel T footprints, height, allies, empty aim, and one AP payment.');

const dossier=await (await get('/pages/un-dqtc-p-psar')).text();
const details=[...dossier.matchAll(/<details\b[\s\S]*?<\/details>/g)].map(m=>m[0]).find(s=>s.includes('data-skill-name="Crimson Cuts"'));
assert.ok(details,'Crimson Cuts report found on Psaro’s unit page');
assert.match(details,/3 tiles \(directional T\)/);
assert.match(details,/Five tiles in the selected direction/);
const grid=details.match(/class="ability-tile-grid"[^>]*>(.*?)<\/div>/s)[1];
const styles=[...grid.matchAll(/tile-([a-z]+)/g)].map(m=>m[1]);
assert.equal(styles.length,169);
assert.deepEqual(styles.flatMap((kind,i)=>kind==='effect'?[i]:[]),[44,45,46,58,71]);
console.log('Psaro’s ability report previews the same five-tile T.');

const gunner=await member({unit:'UN_FFX2_P_YUNA'});
const scatter=gunner.mapMoves.find(m=>m.name==='Scatterburst');
assert.ok(scatter?.battle.selectedPiercing);
assert.equal(scatter.targeting.trajectory,'straight');
assert.equal(scatter.targeting.piercing,true);
const doubleRay=state(gunner,scatter,[stub('a1','b',4,4),stub('a2','b',4,3),stub('a3','b',4,2),stub('side','b',5,2)]);
const sameLine={moveId:scatter.id,targetKeys:['a1','a2']};
assert.deepEqual(keys(previewMapAction(doubleRay,sameLine)),['a1','a2','a3']);
const resolvedRay=resolveMapAction(doubleRay,{...sameLine,hitOutcome:'hit'});
assert.deepEqual(attacks(resolvedRay),['a1','a2','a3']);
assert.ok(resolvedRay.outcomes.filter(row=>row.hit).every(row=>row.hits.length===2));
assert.equal(resolvedRay.changes.find(row=>row.key==='caster').patch.ap,100-scatter.battle.ap);
console.log('Scatterburst: overlapping aims hit each recipient once with the original two-hit move.');

const moore=await member({unit:'UN_LW_P_MORE_02'});
const javelin=moore.mapMoves.find(m=>m.name==='Dual Javelin');
assert.equal(javelin?.targeting.trajectory,'arc');
assert.equal(javelin?.targeting.piercing,false);

const shieldedFate={...inherited,units:inherited.units.map(u=>u.key==='inner'?
  {...u,status:{barrier:{scope:'physical',reduction:50,hits:3}}}:u.key==='tip'?
  {...u,status:{barrier:{scope:'magical',reduction:50,hits:3}}}:u)};
const allMiss=resolveMapAction(shieldedFate,{...fateAim,hitOutcome:'miss'});
assert.ok(allMiss.used,allMiss.error);
assert.equal(allMiss.changes.find(row=>row.key==='inner').patch.status.barrier,null);
assert.equal(allMiss.changes.find(row=>row.key==='inner').patch.hp,undefined);
assert.equal(allMiss.changes.find(row=>row.key==='tip')?.patch.status?.barrier,undefined);
assert.equal(allMiss.changes.find(row=>row.key==='caster').patch.ct,170);

const zack=await member({unit:'UN_FF7R_P_ZACK'});
const dreams=zack.mapMoves.find(m=>m.name==='Embrace Your Dreams');
assert.ok(dreams?.battle.preHitElementDebuffs?.some(effect=>effect.key==='esh'));
const untouched=state(zack,dreams,[stub('target','b',4,4)]);
const replaced=state(zack,dreams,[{...stub('target','b',4,4),status:{'map-stat:esh:down':{delta:-15,turns:2}}}]);
const dreamsAim={moveId:dreams.id,targetKey:'target'};
assert.equal(previewMapAction(untouched,dreamsAim).targets[0].damage,previewMapAction(replaced,dreamsAim).targets[0].damage,'the existing weaker Light Res Down does not stack');
for(const fixture of [untouched,replaced]){
  const preview=previewMapAction(fixture,dreamsAim);
  assert.ok(preview.targets[0].forecastNotes.includes('+10 damage modifier from live conditions.'),'the pre-hit imperil counts exactly once');
  const miss=resolveMapAction(fixture,{...dreamsAim,hitOutcome:'miss'});
  assert.ok(miss.used,miss.error);
  assert.equal(miss.changes.find(row=>row.key==='target').patch.status['map-stat:esh:down'].delta,-30);
  assert.equal(miss.changes.find(row=>row.key==='target').patch.hp,undefined);
}
console.log('Before-damage effects survive a miss; replacing Zack’s Light Res Down counts once.');

const gilgamesh=await member({unit:'UN_LW_P_GLMS'});
const kotetsu=gilgamesh.mapMoves.find(m=>/^Kotetsu/.test(m.name));
assert.equal(kotetsu?.mode,'mixed');
assert.ok(Number.isFinite(gilgamesh.equipmentStats.mag));
const target={...stub('shielded','b',4,4,5000),status:{barriers:{
  physical:{scope:'physical',reduction:50,hits:3},
  magical:{scope:'magical',reduction:30,hits:3}}}};
const hybrid=state({...gilgamesh,stats:{...gilgamesh.stats,brv:97,fai:97},equipmentStats:{...gilgamesh.equipmentStats,mag:100}},kotetsu,[target]);
const hybridAim={moveId:kotetsu.id,targetKey:'shielded',hitOutcome:'hit'};
const fx=previewMapAction(hybrid,hybridAim);
assert.ok(fx.targets[0]?.damage>0,JSON.stringify(fx));
const stages=fx.targets[0].calculation.stages[0];
const bravery=stages.findIndex(s=>s.label==='Bravery'), faith=stages.findIndex(s=>s.label==='Faith');
assert.ok(bravery>0&&faith===bravery+1,'Fallible intermediate rounding is applied at each of the two hybrid factors');
const outcome=resolveMapAction(hybrid,hybridAim);
assert.ok(outcome.used,outcome.error);
const spent=outcome.changes.find(row=>row.key==='shielded').patch.status.barriers;
assert.equal(spent.physical.hits,2);assert.equal(spent.magical.hits,2);
const queen=await member({unit:'UN_PRS5_P_QUNT'});
assert.ok(queen.mapMoves.some(m=>m.name==='Mafreidyne'&&m.mode==='mixed'));
console.log('Kotetsu and Queen (TEST) use the shared hybrid recipe; both typed shields spend charges on the same hit.');

const singlePhysical={...pierceState,units:pierceState.units.map(unit=>unit.key==='chosen'?{...unit,status:target.status}:unit)};
const ordinaryShield=resolveMapAction(singlePhysical,{...aim,moveId:piercer.id,targetKey:'chosen',hitOutcome:'hit'});
assert.ok(ordinaryShield.used,ordinaryShield.error);
const ordinarySpent=ordinaryShield.changes.find(row=>row.key==='chosen').patch.status.barriers;
assert.equal(ordinarySpent.physical.hits,2);
assert.equal(ordinarySpent.magical.hits,3);
console.log('Ordinary single-type hits leave the unmatched typed shield untouched.');

const protectedHybrid={...hybrid,units:hybrid.units.map(u=>u.key==='shielded'?{...u,status:{protect:{rate:25,turns:3},shell:{rate:25,turns:3}}}:u)};
const protectionStages=previewMapAction(protectedHybrid,hybridAim).targets[0]?.calculation?.stages[0]??[];
const protectStep=protectionStages.findIndex(row=>row.label==='Protect'),shellStep=protectionStages.findIndex(row=>row.label==='Shell');
assert.ok(protectStep>0&&shellStep===protectStep+1);
assert.equal(protectionStages[protectStep].value,Math.floor(protectionStages[protectStep-1].value*.75));
assert.equal(protectionStages[shellStep].value,Math.floor(protectionStages[protectStep].value*.75));
console.log('Hybrid hits apply active Protect and Shell sequentially at full potency.');
