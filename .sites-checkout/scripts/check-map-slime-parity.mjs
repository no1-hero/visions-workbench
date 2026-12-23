import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const live=process.env.WORKSHOP_ORIGIN;
const worker=live?null:(await import('../dist/server/index.js')).default;

const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}));}};
const get=(path,options)=>live?fetch(live+path,{...options,signal:AbortSignal.timeout(20000)}):worker.fetch(new Request('https://workshop.test'+path,options),{DB});
const data=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const asset=async path=>(await get('/'+path)).text();
const heal=data((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(data(await asset('calculator-inputs.js')))));
const build=await readFile('worker/build.mjs','utf8');
const actionAsset=build.match(/'\/(map-turn-actions\.v\d+\.js)'/)?.[1];
const {battleActionOptions,previewMapAction,resolveMapAction,prepareMapCast,previewPendingMapCast,resolvePendingMapCast}
  =await import(data((await asset(actionAsset)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(data(await asset('damage-calc.map-parity-v4.js')))).replace("'./battle-calculators.js'",JSON.stringify(heal))));
const params=new URLSearchParams({mode:'4',unit:'UN_DQTC_P_SLIM',card2:'VC_LW_THLA_02', 'p2-unit':'UN_F13L_P_SNOW'});
if(process.argv[2]){
  const imported=await get('/unit-builder/import',{method:'POST',body:await readFile(process.argv[2],'utf8'),headers:{'content-type':'application/json'}});
  assert.equal(imported.status,200);
  const wire=await imported.json();
  const saved=new URL(wire.path,'https://workshop.test').searchParams;
  assert.equal(saved.get('p3-unit'),'UN_DQTC_P_SLIM','Exact attached loadout normalized through Workshop import');
  for(const name of [...params.keys()])params.delete(name);
  for(const [key,value] of saved)params.set(key,value);
}
params.set('view','damage-inputs');params.set('battle','map');
const payload=await (await get('/party-formation?'+params)).json();
const slime=payload.attackers.find(a=>a.id==='UN_DQTC_P_SLIM');
const partner=payload.attackers.find(a=>a.id!==slime.id);
assert.ok(slime&&!slime.approximateLoadout);
const {mapMoves:moves}=slime;
const move=id=>moves.find(m=>m.id===id);
const scorch=move('SK_DQTC_EC_SLIM_C_04B'),emergency=move('SK_DQTC_SLIM_M_2'),zing=move('SK_UES_B_DQTC_SLIM'),reaper=move('SK_VC_LW_THLA_02_PVA'),zap=move('SK_DQTC_SLIM_S_2');
assert.ok(scorch&&emergency&&zing&&reaper&&zap);
assert.ok(scorch.battle.directionalLine);
assert.deepEqual([zing.battle.reviveHpPercent,zing.battle.reviveBaseRate,zing.battle.castSpeed,zing.battle.tp],[30,50,280,34]);
assert.equal(reaper.battle.hpDrainPercent,50);
assert.deepEqual(reaper.battle.koCt,{perEnemy:20,maxEnemies:2});
const terrain=[];
for(let y=0;y<7;y++)for(let x=0;x<7;x++)terrain.push({x,y,z:x===6&&y===3?2:0});
const place=(key,x,y,hp=1000,report=partner)=>({key,side:key[0],x,y,hp,maxHp:1000,ap:90,maxAp:100,tp:90,maxTp:100,ct:100,facing:'east',
  report:{...report,stats:{...report.stats,fai:97},moves:report.mapMoves}});
const actor=place('a1',3,3,500,slime),one=place('b1',4,3),two=place('b2',5,3),high=place('b3',6,3),other=place('b4',2,3),corpse=place('a2',3,2,0);
const stage={activeKey:'a1',phase:'action',units:[actor,one,two,high,other,corpse],terrain};
const options=battleActionOptions(stage);
for(const m of [emergency,scorch,zing,reaper])assert.ok(!options.find(row=>row.id===m.id).disabled,m.name);
assert.ok(options.find(row=>row.id===zap.id).unmodeledEffects.some(label=>/Paralysis/.test(label)));
const lane={moveId:scorch.id,targetKey:'b1',hitOutcomes:{b1:'hit',b2:'hit'}};
assert.deepEqual(previewMapAction(stage,lane).targets.map(row=>row.key),['b1','b2'],'No opposite-side tiles, beyond range or outside height');
assert.deepEqual(resolveMapAction(stage,lane).outcomes.map(row=>row.key),['b1','b2']);
assert.equal(resolveMapAction(stage,lane).changes.find(row=>row.key==='a1').patch.ap,65);
const start=prepareMapCast(stage,{moveId:zing.id,targetKey:'a2'});
assert.ok(start.used,start.error);
assert.equal(start.changes.find(row=>row.key==='a1').patch.tp,56);
assert.equal(previewPendingMapCast(stage,start.cast).targets[0].reviveChance,97);
assert.equal(resolvePendingMapCast(stage,start.cast).retry,true);
assert.ok(!resolvePendingMapCast(stage,start.cast,{hitOutcome:'miss'}).changes.some(row=>row.key==='a2'));
const raised=resolvePendingMapCast(stage,start.cast,{hitOutcome:'hit'});
assert.equal(raised.changes.find(row=>row.key==='a2').patch.hp,300);
assert.equal(resolvePendingMapCast({...stage,units:[...stage.units.slice(0,-1),{...corpse,hp:1}]},start.cast).fizzle,true);
const setup=resolveMapAction(stage,{moveId:emergency.id,targetKey:'a1'});
assert.ok(setup.used,setup.error);
const armed={...actor,...setup.changes.find(row=>row.key==='a1').patch,hp:520};
const strike=battleActionOptions({...stage,activeKey:'b1',units:[armed,...stage.units.slice(1)]}).find(row=>row.isBasic&&!row.disabled);
assert.ok(strike,'partner can attack from adjacent tile');
const hit={moveId:strike.id,targetKey:'a1',hitOutcome:'hit'};
const attack=(target,opponent=one)=>resolveMapAction({...stage,activeKey:'b1',units:[target,opponent,...stage.units.slice(2)]},hit);
// Scale the test attacker's power downward without replacing Slime's archived buff or action.
const tiny={...one,report:{...one.report,stats:{...one.report.stats,atk:250,mag:250,dex:0,spd:0,luk:0},offense:{}}};
const baseline=attack({...armed,status:{}},tiny);
const before=baseline.changes.find(x=>x.key==='a1')?.patch.hp;
if(Number.isFinite(before)&&before>0&&before<500){
 const triggered=attack(armed,tiny).changes.find(x=>x.key==='a1').patch;
 assert.equal(triggered.hp,before+400);
 assert.equal(triggered.status['after-hit-heal'],false);
}else{
 // A heavily geared fixture may not fit the default HP window; construct a neutral known-damage hit.
 const simple={...tiny,report:{...tiny.report,stats:{atk:100,brv:50,fai:100},moves:tiny.report.moves.map(m=>m.id===strike.id?{...m,mode:'physical',weights:[0,0,0],baseStat:'atk',baseBonus:0,modifier:100,damageState:undefined}:m)}};
 const target={...armed,report:{...armed.report,stats:{hp:1000,fai:100}}};
 const unarmed=attack({...target,status:{}},simple).changes.find(x=>x.key==='a1')?.patch.hp;
 assert.ok(unarmed>0&&unarmed<500,'emergency-heal regression exercises a surviving hit under 50%');
 const triggered=attack(target,simple).changes.find(x=>x.key==='a1').patch;
 assert.equal(triggered.hp,unarmed+400);
 assert.equal(triggered.status['after-hit-heal'],false);
}
const weakest={...one,hp:1},neighbor={...two,hp:1},third={...place('b5',4,4),hp:1};
const reaperStage={...stage,units:[actor,weakest,neighbor,third,corpse]};
const reap=resolveMapAction(reaperStage,{moveId:reaper.id,targetKey:'b1',hitOutcomes:{b1:'hit',b2:'hit',b5:'hit'}});
assert.ok(reap.used,reap.error);
const self=reap.changes.find(row=>row.key==='a1').patch;
assert.equal(self.ap,60);assert.equal(self.ct,140);
assert.ok(reap.outcomes.reduce((sum,row)=>sum+(row.damage??0),0)>3,'The archived move must deal more than remaining HP');
assert.equal(self.hp,Math.min(actor.maxHp,actor.hp+Math.floor(reap.outcomes.reduce((sum,row)=>sum+(row.damage??0),0)/2)));
assert.equal(self.status['map-stat:spr-pen'].delta,40);
console.log('Slime party: directional targeting, Emergency Meditation, Zing success/failure, and Triple Reaper HP/CT/cost verified.');

// Exercise per-hit Damage Limit using the same archived drain effect with a
// two-hit fixture. Only the configured cap and hit count are synthetic.
const multiMove={...reaper,hits:2,hitRate:50};
const cappedActor={...actor,hp:100,report:{...actor.report,stats:{...actor.report.stats,dmax:100},moves:[multiMove]}};
const cappedTarget={...weakest,hp:1};
const drained={...stage,units:[cappedActor,cappedTarget]};
const aim={moveId:multiMove.id,targetKey:cappedTarget.key};
const forecast=previewMapAction(drained,aim);
assert.match(forecast.effect,/Absorb HP 50%: restores HP from damage dealt after Dmg Limit on each hit/);
assert.deepEqual(forecast.targets[0].hits,[100,100]);
const capped=resolveMapAction(drained,{...aim,hitOutcome:'hit'});
assert.ok(capped.used,capped.error);
assert.deepEqual(capped.outcomes[0].hits,[100,100]);
assert.equal(capped.changes.find(row=>row.key===actor.key).patch.hp,200,'Drain uses both capped hits, not remaining target HP or a second action cap');
const cursed=resolveMapAction({...drained,units:[{...cappedActor,status:{curse:true}},cappedTarget]},{...aim,hitOutcome:'hit'});
assert.equal(cursed.changes.find(row=>row.key===actor.key).patch.hp,undefined,'Curse still prevents drain healing');
