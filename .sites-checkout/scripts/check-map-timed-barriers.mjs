import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const mod=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const worker=(await import(mod(await readFile('dist/server/index.js')))).default;
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
async function get(path){
  const r=await worker.fetch(new Request('https://workshop.test'+path),{DB});
  assert.equal(r.status,200,path);
  return r;
}
const asset=async path=>(await get('/'+path)).text();
const build=await readFile('worker/build.mjs','utf8');
const calc=mod(await asset('damage-calc.map-parity-v4.js'));
const inputs=mod(await asset('calculator-inputs.js'));
const hp=mod((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(inputs)));
const {resolveMapAction,previewMapAction}=await import(mod((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
  .replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const turns=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(inputs)));
const {finishFacing}=await import(mod((await asset(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1]))
 .replace("'./turn-calculator.js'",JSON.stringify(turns))));
const {resolveMixedDamageBarrierHit}=await import(calc.replace('javascript:', 'javascript:'));
const find=async unit=>(await(await get('/party-formation?'+new URLSearchParams({unit,mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;
const [twoB,ail,cecil]=await Promise.all([find('UN_NIER_P_N2TB'),find('UN_LW_P_AILT'),find('UN_FF4_P_CECL')]);
const terrain=Array.from({length:25},(_,i)=>({x:i%5,y:Math.floor(i/5),z:0}));
const actor=(r,key,side,x)=>({key,side,x,y:1,z:0,hp:20000,maxHp:20000,ap:100,maxAp:100,tp:100,maxTp:100,
 ct:100,agi:100,move:3,jump:2,turns:0,status:{},facing:'east',report:{...r,moves:r.mapMoves}});
const caster=actor(twoB,'a1','a',1), foe=actor(twoB,'b1','b',2);
const stage=(units,key='a1')=>({terrain,sides:['a','b'],activeKey:key,phase:'action',units,log:[],casting:[],statusTouched:[]});
const shield=twoB.mapMoves.find(x=>x.name==='Armor Deployment');
assert.equal(shield?.battle.effectsFullyModeled,true);
assert.deepEqual(shield.battle.effectsPlan.find(s=>s.op==='grant-barrier').turns,3);
const grant=resolveMapAction(stage([caster,foe]),{moveId:shield.id});
assert.ok(grant.used,grant.error);
const key='map-timed-barrier:physical', status=grant.changes.find(x=>x.key==='a1').patch.status;
assert.deepEqual(status[key],{scope:'physical',reduction:30,turns:3});
const baseAttack=twoB.mapMoves.find(x=>x.battle.normal);
const aim={moveId:baseAttack.id,targetKey:'a1',hitOutcome:'hit'};
const without=previewMapAction(stage([caster,foe],'b1'),aim).targets[0];
const guarded=resolveMapAction(stage([{...caster,status},foe],'b1'),aim);
assert.ok(guarded.used,guarded.error);
assert.ok(guarded.outcomes.find(x=>x.hit).damage<without.damage);
assert.equal(guarded.changes.find(x=>x.key==='a1').patch.status[key].turns,3,'damage does not spend a timed barrier charge');
let time={...stage([{...caster,status},foe]),phase:'facing',turnStartCt:100};
for(let i=0;i<3;i++)time=finishFacing({...time,phase:'facing',activeKey:'a1',statusTouched:[]},'east');
assert.equal(time.units.find(x=>x.key==='a1').status[key],undefined);
const mixed=resolveMixedDamageBarrierHit(100,{physical:status[key],magical:{scope:'magical',reduction:50,hits:2}});
assert.equal(mixed.damage,50);assert.equal(mixed.after.physical.turns,3);assert.equal(mixed.after.magical.hits,1);
const guard=cecil.mapMoves.find(x=>x.name==='Devoted Guard');
assert.equal(guard?.battle.effectsFullyModeled,true);
const paladin=actor(cecil,'a1','a',1), friend=actor(twoB,'a2','a',2);
const cast=resolveMapAction(stage([paladin,friend,actor(twoB,'b1','b',3)]),{moveId:guard.id,targetKey:'a2'});
assert.ok(cast.used,cast.error);
assert.equal(cast.changes.find(x=>x.key==='a2').patch.status.barrier.scope,'magical');
assert.ok(cast.changes.find(x=>x.key==='a1').patch.hp<paladin.hp);
const drill=ail.mapMoves.find(x=>x.name==='Drill Impact');
assert.ok(drill?.battle.postEventPlan?.some(s=>s.effect?.status==='courage'));
console.log('Armor Deployment persists through physical and mixed hits, expires on time, and Devoted Guard pays HP to protect only the chosen ally. Drill Impact compiles its separate Courage grant.');
const queen=await find('UN_PRS5_P_QUEN');
const flare=queen.mapMoves.find(m=>m.name==='Atomic Flare');
const haste=flare?.battle.postEventPlan?.find(s=>s.effect?.status==='haste');
assert.equal(haste?.effect.turns,3);
const queenCast=resolveMapAction(stage([actor(queen,'a1','a',1),foe]),{moveId:flare.id,targetKey:'b1',hitOutcome:'hit'});
assert.ok(queenCast.used,queenCast.error);
assert.equal(queenCast.changes.find(r=>r.key==='a1').patch.status.haste,3);
console.log('Atomic Flare applies Queen’s archived 3-turn Haste grant to the caster.');
const vivi=(await(await get('/party-formation?'+new URLSearchParams({unit:'UN_FF9_P_VIVI',
  subjob:'JB_LW_MSM_DARK',mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;
const capacityMove=vivi.mapMoves.find(m=>m.id==='SK_LW_MSM_M_3_VIVI');
assert.equal(capacityMove?.battle.effectsFullyModeled,true);
const capacityCast=resolveMapAction(stage([actor(vivi,'a1','a',1),foe]),{moveId:capacityMove.id,targetKey:'a1'});
assert.equal(capacityCast.used,true,capacityCast.error);
const viviBarrier=capacityCast.changes.find(row=>row.key==='a1').patch.status.barrier;
assert.deepEqual(viviBarrier,{scope:'magical',capacity:7500});
const {calculateWorkshopDamage,forecastTargetEffectInput}=await import(calc);
const incoming={mode:'magical',faith:100,base:5000,modifier:100,hits:1,
  targetBarrier:true,barrierCapacity:viviBarrier.capacity,barrierScope:viviBarrier.scope};
const forecast=cfg=>calculateWorkshopDamage({...cfg,targetEffects:forecastTargetEffectInput(cfg,null)});
const first=forecast(incoming),second=forecast({...incoming,barrierCapacity:first.capacityBarrierAfter.capacity});
assert.deepEqual([first.total,first.capacityBarrierAfter.capacity,second.total,second.capacityBarrierAfter],[0,2500,2500,null]);
console.log('Vivi’s Banishing Barrier: successive 5,000-damage hits deal 0 and 2,500.');
const [zack,tifa,kadaj]=await Promise.all([find('UN_FF7R_P_ZACK'),find('UN_FF7AC_P_TIFA'),find('UN_FF7AC_P_KDAJ')]);
const ally=actor(twoB,'a2','a',0);
let tifaGuarded;
for(const [report,id,scope] of [[zack,'SK_FF7R_ZACK_S_2','all'],[tifa,'SK_FF7AC_EC_TIFA_C_02B','physical'],[kadaj,'SK_FF7AC_EC_KDAJ_C_01C_B','physical']]){
  const move=report.mapMoves.find(m=>m.id===id);
  const holder=actor(report,'a1','a',1);
  assert.ok(move,id);
  const st=stage([holder,ally,foe]);
  const cast=resolveMapAction(st,{moveId:id,targetKey:'a1'});
  assert.ok(cast.used,id+': '+cast.error);
  const own=cast.changes.find(x=>x.key==='a1').patch;
  assert.equal(own.tp,holder.tp-move.battle.tp);
  assert.deepEqual(own.status.barrier,{scope,reduction:50,hits:4});
  assert.equal(cast.changes.find(x=>x.key==='a2')?.patch.status?.barrier,undefined);
  assert.equal(cast.changes.find(x=>x.key==='b1')?.patch.status?.barrier,undefined);
  if(id==='SK_FF7AC_EC_TIFA_C_02B'){
    tifaGuarded={...holder,...own};
    const friendStatus=cast.changes.find(x=>x.key==='a2')?.patch.status;
    assert.ok(Object.keys(friendStatus??{}).some(k=>k.includes('element-chain-res')));
  }
  const retry=resolveMapAction(stage([{...holder,status:own.status},ally,foe]),{moveId:id,targetKey:'a1'});
  assert.ok(!retry.used&&/Replacing an active barrier/.test(retry.error));
  assert.ok(!retry.changes?.length);
}
const strikeStage=u=>stage([u,foe],'b1');
const strikeTarget={...tifaGuarded,status:{}};
const baseline=resolveMapAction(strikeStage(strikeTarget),aim);
assert.ok(baseline.outcomes.find(x=>x.hit).damage>0);
let guardedTifa=tifaGuarded;
const miss=resolveMapAction(strikeStage(guardedTifa),{...aim,hitOutcome:'miss'});
assert.equal(miss.changes.find(x=>x.key==='a1')?.patch.status?.barrier?.hits??guardedTifa.status.barrier.hits,4);
const magic={id:'barrier-magic',name:'Test magic hit',mode:'magical',formulaKnown:true,baseStat:'mag',weights:[0,0,0],hits:1,
  attackType:5,element:0,modifier:100,size:'unit',battle:{kind:'damage',targetSide:'enemy',cast:'instant',ap:0,tp:0,uses:2},
  targeting:{range:{shape:1,minimum:1,radius:3,height:1}}};
const mage={...foe,report:{stats:{atk:100,mag:100,brv:50,fai:50},moves:[magic]}};
const magicAim={...aim,moveId:magic.id};
const unshielded=resolveMapAction(stage([strikeTarget,mage],'b1'),magicAim);
const wrongLane=resolveMapAction(stage([tifaGuarded,mage],'b1'),magicAim);
assert.ok(unshielded.outcomes.find(x=>x.hit).damage>0);
assert.equal(wrongLane.outcomes.find(x=>x.hit).damage,unshielded.outcomes.find(x=>x.hit).damage);
assert.equal(wrongLane.changes.find(x=>x.key==='a1').patch.status.barrier.hits,4);
for(let hits=3;hits>=0;hits--){
  const hit=resolveMapAction(strikeStage(guardedTifa),aim);
  const p=hit.changes.find(x=>x.key==='a1').patch;
  assert.equal(p.status.barrier?.hits??0,hits);
  if(hits===3)assert.ok(hit.outcomes.find(x=>x.hit).damage<baseline.outcomes.find(x=>x.hit).damage);
  guardedTifa={...guardedTifa,...p,hp:tifaGuarded.hp};
}
assert.equal(guardedTifa.status.barrier??null,null);
console.log('Zack, Tifa and Kadaj grant only the archived self barrier; Tifa still buffs her ally and spends charges only on physical hits.');

// Same lane, same lifetime class: higher reduction wins. Rejected weaker
// grant still casts, without refreshing the incumbent nor disturbing Spikes.
const timedTrial=(reduction,turns=2)=>resolveMapAction(stage([{...caster,status:{
  'map-timed-barrier:physical':{scope:'physical',reduction,turns},
  'map-spikes':{scope:'physical',name:'Spikes',reduction:50,returnRate:40,hits:2}
}},foe]),{moveId:shield.id});
const stronger=timedTrial(20),weaker=timedTrial(40),equal=timedTrial(30);
assert.ok(stronger.used,stronger.error);
const newStatus=stronger.changes.find(x=>x.key==='a1').patch.status;
assert.deepEqual(newStatus[key],{scope:'physical',reduction:30,turns:3});
assert.equal(newStatus['map-spikes'].hits,2);
assert.ok(weaker.used,weaker.error);
assert.equal(weaker.changes.find(x=>x.key==='a1').patch.status?.[key],undefined,'do not refresh stronger incumbent');
assert.equal(equal.used,false,'equal-strength refresh remains unresolved');
assert.match(equal.error,/Replacing an active barrier/);
const contrary=resolveMapAction(stage([{...caster,status:{barrier:{scope:'physical',reduction:20,hits:2}}},foe]),{moveId:shield.id});
assert.equal(contrary.used,false,'timed vs hit-count replacement still held');
console.log('Same-lane barriers of matching lifetimes keep the stronger grant; weaker casts do not refill or erase Spikes.');
const magicGrant=guard.battle.effectsPlan.find(step=>step.op==='grant-barrier');
assert.equal(magicGrant.scope,'magical');
assert.ok(magicGrant.reduction>1&&magicGrant.reduction<100);
const cecilTrial=reduction=>resolveMapAction(stage([paladin,{...friend,status:{
  barrier:{scope:'magical',reduction,hits:1}
}},actor(twoB,'b1','b',3)]),{moveId:guard.id,targetKey:'a2'});
const spellShield=cecilTrial(magicGrant.reduction-1);
assert.ok(spellShield.used,spellShield.error);
assert.deepEqual(spellShield.changes.find(x=>x.key==='a2').patch.status.barrier,
  {scope:'magical',reduction:magicGrant.reduction,hits:magicGrant.hits});
const heldShield=cecilTrial(magicGrant.reduction+1);
assert.ok(heldShield.used,heldShield.error);
assert.ok(heldShield.changes.find(x=>x.key==='a1').patch.hp<paladin.hp,'weaker shield still pays Cecil’s HP cost');
assert.equal(heldShield.changes.find(x=>x.key==='a2')?.patch.status,undefined,'stronger hit-count ward is not refilled');
console.log('Devoted Guard replaces a weaker hit-count ward and pays its HP cost even when a stronger ward stays.');
