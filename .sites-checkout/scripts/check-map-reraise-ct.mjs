import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const mod=x=>'data:text/javascript;base64,'+Buffer.from(x).toString('base64');
const origin=process.env.WORKSHOP_ORIGIN??'https://workshop.test';
const worker=process.env.WORKSHOP_ORIGIN?null:(await import(mod(await readFile('dist/server/index.js')))).default;
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
async function get(path){
 const req=new Request(origin+path),res=worker?await worker.fetch(req,{DB}):await fetch(req,{signal:AbortSignal.timeout(35000)});
 assert.equal(res.status,200,path);return res;
}
const asset=async p=>(await get('/'+p)).text();
const build=await readFile('worker/build.mjs','utf8');
const calc=mod(await asset('damage-calc.map-parity-v4.js'));
const hp=mod((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const {resolveMapAction,resolvePendingMapCast,prepareMapCast}=await import(mod((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
 .replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const find=async(unit,subjob='')=>(await(await get('/party-formation?'+new URLSearchParams({unit,subjob,mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;
const {createTurnState,advanceBattle,finishFacing,applyActionResult,beginMapCast,finishMapCast,activeMapCast}=await import(mod((await asset(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1])).replace("'./turn-calculator.js'",JSON.stringify(mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))))))));

const [aerith,addison,exdeath]=await Promise.all([find('UN_FF7_P_AERT'),find('UN_ADSN_P_ADSN'),find('UN_FF5_P_EXDT')]);
const spell=aerith.mapMoves.find(m=>m.name==='Reraise+');
assert.ok(spell?.battle.effectsFullyModeled,JSON.stringify(spell?.battle));
assert.ok(exdeath.mapMoves.some(m=>m.battle.effects?.some(x=>x.afterReraiseCt===30&&x.oncePerBattle)),
  JSON.stringify(exdeath.mapMoves.filter(m=>/Reraise/.test(m.name)).map(m=>[m.name,m.battle])));
const terrain=Array.from({length:16},(_,i)=>({x:i%4,y:Math.floor(i/4),z:0}));
const c=(report,key,side,x,y,ct=0,status={})=>({key,side,x,y,agi:80,move:3,jump:1,hp:100,maxHp:100,ap:100,maxAp:100,tp:100,maxTp:100,ct,
  facing:'east',status,report:{...report,stats:{...report.stats,hp:100,atk:2000,mag:2000},moves:report.mapMoves}});
const caster=c(aerith,'aerith','a',0,0,100), ally=c(aerith,'ally','a',1,0,40), foe=c(addison,'foe','b',2,0,100);
const board={...createTurnState({terrain,units:[caster,ally,foe]}),phase:'action',activeKey:'aerith',turnStartCt:100};
assert.equal(prepareMapCast(board,{moveId:spell.id,targetKey:'foe'}).used,false);
const start=prepareMapCast(board,{moveId:spell.id,targetKey:'ally'});
assert.equal(start.used,true,start.error);
const ended=finishFacing(beginMapCast(board,start),'east'),cast=ended.casting[0];
const releasing={...ended,phase:'cast',activeKey:'aerith',activeCastId:cast.id,tick:cast.dueTick};
assert.equal(activeMapCast(releasing),cast);
const release=resolvePendingMapCast(releasing,cast);
assert.equal(release.used,true,release.error);
const granted=finishMapCast(releasing,release);
const ready=granted.units.find(x=>x.key==='ally');
assert.equal(ready.ct,40,'no grant on cast itself');
assert.deepEqual([ready.status.reraise.rate,ready.status.reraise.afterReraiseCt],[40,20]);
assert.equal(granted.units.find(x=>x.key==='aerith').status.reraise,undefined);

const unit=(extra={})=>({...ready,hp:1,...extra});
const combat=(target)=>({...granted,phase:'action',activeKey:'foe',units:[caster,target,foe]});
const hit=addison.mapMoves.find(m=>m.name==='Rhythmic Fake');
const attack=target=>resolveMapAction(combat(target),{moveId:hit.id,targetKey:'ally',hitOutcome:'hit'});
const result=attack(unit()), patch=result.changes.find(r=>r.key==='ally')?.patch;
assert.equal(result.used,true,result.error);
assert.deepEqual([patch.hp,patch.ct,patch.status.reraise,patch.survivalUses[spell.id]],[40,60,false,true]);
const deadAgain=attack(unit({...patch,hp:1})).changes.find(r=>r.key==='ally').patch;
assert.deepEqual([deadAgain.hp,deadAgain.ct],[0,undefined]);
const courage=attack(unit({status:{courage:{source:'Fixture'}}})).changes.find(r=>r.key==='ally').patch;
assert.deepEqual([courage.hp,courage.ct],[1,undefined]);

const poisoned=unit({ct:100,status:{...ready.status,poison:{turns:3,potency:10}}});
const end=finishFacing({...granted,units:[caster,poisoned,foe],phase:'facing',activeKey:'ally',
  turnStartCt:100,moved:true,acted:true,statusTouched:[]},'east').units[1];
assert.deepEqual([end.hp,end.ct,end.status.reraise],[40,20,false]);
const doomed=unit({ct:100,status:{...ready.status,doom:{turns:1},courage:{source:'Fixture'}}});
const doom=advanceBattle({...granted,units:[{...caster,ct:0},doomed,{...foe,ct:0}]}).units[1];
assert.deepEqual([doom.hp,doom.ct,doom.status.reraise,!!doom.status.courage],[40,120,false,false]);
console.log('Reraise+ applies +20 CT only after revived HP, for hit, Poison, and Doom. Recipient, once-per-battle and Courage isolation passed.');

const noel=await find('UN_F13L_P_NOEL');
for(const [report, name] of [[noel,"Hunter's Pride"]]){
  const action=report.mapMoves.find(m=>m.name===name);
  assert.ok(action?.battle.effects?.some(e=>e.status==='reraise'&&e.afterReraiseAp===20),JSON.stringify(action?.battle));
  const source=c(report,'reviver','a',1,0,100);
  const castState={...createTurnState({terrain,units:[source,{...caster,ct:0},foe]}),phase:'action',activeKey:'reviver'};
  const grant=resolveMapAction(castState,{moveId:action.id,targetKey:'reviver'});
  assert.ok(grant.used,grant.error);
  const bystander=grant.changes.find(r=>r.key==='aerith')?.patch;
  assert.equal(bystander?.status?.reraise,undefined,'the AP rider and its Reraise stay on the correct recipient');
  const reraise=grant.changes.find(r=>r.key==='reviver').patch.status.reraise;
  assert.equal(reraise.afterReraiseAp,20);
  for(const [ap,expected] of [[35,55],[95,100],[100,100]]){
    const enemyHit=resolveMapAction(combat(unit({ap,status:{reraise}})),{moveId:hit.id,targetKey:'ally',hitOutcome:'hit'});
    assert.ok(enemyHit.used,enemyHit.error);
    const revived=enemyHit.changes.find(r=>r.key==='ally').patch;
    assert.equal(revived.status.reraise,false);
    assert.equal(revived.ap??ap,expected);
  }
}
const resourceGrant={rate:40,afterReraiseAp:20};
const poisonAp=unit({ap:30,ct:100,status:{reraise:resourceGrant,poison:{turns:3,potency:10}}});
const endAp=finishFacing({...granted,units:[caster,poisonAp,foe],phase:'facing',activeKey:'ally',turnStartCt:100,moved:true,acted:true,statusTouched:[]},'east').units[1];
assert.equal(endAp.ap,50);
const doomAp=unit({ap:90,ct:100,status:{reraise:resourceGrant,doom:{turns:1}}});
assert.equal(advanceBattle({...granted,units:[{...caster,ct:0},doomAp,{...foe,ct:0}]}).units[1].ap,100);
console.log('Post-Reraise AP uses the correct recipient, restores up to the AP cap, and resolves on attack, Poison, and Doom.');

const [lightning,kefka,a2]=await Promise.all([find('UN_F13L_P_LTNG'),find('UN_FF6_P_KFKA'),find('UN_NIER_P_N2TA')]);
const timedFixtures=[
  [lightning,"Liberator's Protection",[['protect',25],['shell',25]]],
  [kefka,"I just can't believe it!",[['mag',60]]],
  [a2,'Survival Field',[['spd',25],['hit',40]]],
];
for(const [report,name,expected] of timedFixtures){
  const action=report?.mapMoves.find(m=>m.name===name);
  const compiled=action?.battle.effects?.find(e=>e.status==='reraise'&&e.afterReraiseTimed?.length);
  assert.ok(compiled,name+' did not compile: '+JSON.stringify(action?.battle));
  assert.deepEqual(compiled.afterReraiseTimed.map(e=>[e.key??e.status,e.amount??e.rate]),expected);
  const source=c(report,'reviver','a',1,0,100);
  const setup={...createTurnState({terrain,units:[source,{...caster,ct:0},foe]}),phase:'action',activeKey:'reviver'};
  const grant=resolveMapAction(setup,{moveId:action.id,targetKey:'reviver'});
  assert.ok(grant.used,grant.error);
  const patch=grant.changes.find(r=>r.key==='reviver')?.patch;
  assert.ok(patch?.status?.reraise?.afterReraiseTimed?.length);
  const bystander=grant.changes.find(r=>r.key==='aerith')?.patch;
  assert.equal(bystander?.status?.reraise,undefined);
  const timedKeys=compiled.afterReraiseTimed.map(e=>e.key?'map-stat:'+e.key:e.status);
  for(const key of timedKeys){
    if(name==='Survival Field'&&key==='map-stat:spd'){
      assert.ok(patch.status[key]?.delta>0,'A2 also grants ordinary party AGI on cast');
      continue;
    }
    assert.equal(patch.status[key],undefined,'the independent post-revival grant is dormant until revival');
  }
  const reraise=patch.status.reraise;
  const victim={...unit({status:{reraise}}),report:{...ready.report,basicStats:{...ready.report.basicStats,mag:200,spd:80}}};
  const actual=attack(victim).changes.find(r=>r.key==='ally').patch;
  for(const key of timedKeys)assert.equal(actual.status[key].turns,3);
  if(name.includes('Liberator')){
    const stronger=attack({...victim,status:{reraise,protect:{rate:40,turns:2}}}).changes.find(r=>r.key==='ally').patch;
    assert.equal(stronger.status.protect.rate,25,'the previous stronger Protect clears on death before the new linked Protect');
  }
  if(name.includes('believe'))assert.equal(actual.status['map-stat:mag'].delta,120,'buff scales from Basic MAG');
  if(name==='Survival Field')assert.deepEqual([actual.status['map-stat:spd'].delta,actual.status['map-stat:hit'].delta],[20,40]);
  const poison={...victim,ct:100,status:{reraise,poison:{turns:2,potency:10}}};
  const next=finishFacing({...granted,units:[caster,poison,foe],activeKey:'ally',phase:'facing',turnStartCt:100,moved:true,acted:true,statusTouched:[]},'east');
  for(const key of timedKeys)assert.equal(next.units[1].status[key].turns,3,'Poison revival does not spend a fresh buff at that turn end');
  let elapsed=next;
  for(let turns=2;turns>=0;turns--){
    elapsed=finishFacing({...elapsed,activeKey:'ally',phase:'facing',turnStartCt:100,moved:true,acted:true,statusTouched:[]},'east');
    for(const key of timedKeys)assert.equal(elapsed.units[1].status[key]?.turns,turns||undefined,
      'fresh post-revival buffs expire after three recipient turns');
  }
  const doomed={...victim,ct:100,status:{reraise,doom:{turns:1}}};
  const onDoom=advanceBattle({...granted,units:[{...caster,ct:0},doomed,{...foe,ct:0}]}).units[1];
  for(const key of timedKeys)assert.equal(onDoom.status[key].turns,3,'Doom also applies the linked revival rider');
}
console.log('After-Reraise timed defenses and stats resolve after revival only, with correct stacking and turn-end duration.');

const [tidus,elena]=await Promise.all([find('UN_FF10_P_TIDU'),find('UN_FF7R_P_ELNA')]);
const haste=tidus?.mapMoves.find(m=>m.name==='Hastega');
assert.ok(haste,JSON.stringify(tidus?.mapMoves.map(m=>m.name)));
const slow={turns:2,source:'Delay Attack'};
const quick=c(tidus,'haste','a',0,0,100,{slow}), slowAlly=c(tidus,'near','a',0,1,15,{slow});
const slowBoard={...createTurnState({terrain,units:[quick,slowAlly,foe]}),activeKey:'haste',phase:'action',turnStartCt:100};
const hasteStart=prepareMapCast(slowBoard,{moveId:haste.id,targetKey:'haste'});
assert.ok(hasteStart.used,hasteStart.error);
const hasteEnd=finishFacing(beginMapCast(slowBoard,hasteStart),'east'), hasteCast=hasteEnd.casting[0];
const hasteRelease={...hasteEnd,activeKey:'haste',activeCastId:hasteCast.id,phase:'cast',tick:hasteCast.dueTick};
const hasteResult=resolvePendingMapCast(hasteRelease,hasteCast);
assert.ok(hasteResult.used,hasteResult.error);
for(const key of ['haste','near']){
  const status=hasteResult.changes.find(r=>r.key===key).patch.status;
  assert.deepEqual([status.haste,status.slow],[3,undefined]);
}
const turks=elena?.mapMoves.find(m=>/^The Turks (Never Lose|Get Serious)!$/.test(m.name));
const eGrant=turks?.battle.effects?.find(e=>e.status==='reraise'&&e.afterReraiseTimed?.some(row=>row.status==='haste'));
assert.ok(eGrant,JSON.stringify(turks?.battle));
const tempo={'map-stat:healing-power':{delta:20,turns:3},floatInnate:true,regen:{turns:3,rate:10},slow,
  protect:{rate:20,turns:2},reraise:{rate:eGrant.rate,afterReraiseTimed:eGrant.afterReraiseTimed}};
const dead=attack(unit({status:tempo})).changes.find(r=>r.key==='ally').patch;
assert.deepEqual([dead.status.haste,dead.status.slow,dead.status.protect,dead.status.regen],[3,undefined,undefined,undefined]);
assert.equal(dead.status.floatInnate,true,'intrinsic Float is not an applied status');
assert.equal(dead.status['map-stat:healing-power']?.delta,20,'healing-power exception lane remains unchanged pending the precise rule');
const courageRetains=attack(unit({status:{courage:true,haste:2}})).changes.find(r=>r.key==='ally').patch;
assert.equal(courageRetains.status.haste,2,'Courage prevents actual death and does not clear buffs');
const fatal=applyActionResult(combat(unit({status:{haste:2,floatInnate:true}})),attack(unit({status:{haste:2,floatInnate:true}})));
assert.deepEqual(fatal.units.find(x=>x.key==='ally').status,{floatInnate:true});
console.log('Confirmed Haste and Slow opposites, old effects clear before post-Reraise Haste, and Courage preserves buffs.');

// Confirmed negative Healing Power reduces the recipient’s Reraise heal;
// stronger ordinary reductions win, and unrelated debuffs still clear.
const weakened={'map-stat:healing-power:down':{delta:-50,turns:2},
  'map-stat:healing-power:down:other':{delta:-20,turns:3},
  'map-stat:atk:down':{delta:-200,turns:2},reraise:{...ready.status.reraise}};
const weak=unit({status:weakened});
const weakAttack=attack(weak).changes.find(r=>r.key==='ally').patch;
assert.deepEqual([weakAttack.hp,weakAttack.ct],[20,60]);
assert.equal(weakAttack.status['map-stat:healing-power:down'].delta,-50);
assert.equal(weakAttack.status['map-stat:atk:down'],undefined);
assert.equal(attack(unit({status:{...weakened,'map-stat:healing-power:down':{delta:-50,turns:0}}}))
  .changes.find(r=>r.key==='ally').patch.hp,32,'only the active 20-point reduction applies');
const weakPoison={...weak,ct:100,status:{...weakened,poison:{turns:2,potency:10}}};
assert.equal(finishFacing({...granted,units:[caster,weakPoison,foe],activeKey:'ally',phase:'facing',
  turnStartCt:100,moved:true,acted:true,statusTouched:[]},'east').units[1].hp,20);
const weakDoom={...weak,ct:100,status:{...weakened,doom:{turns:1}}};
assert.equal(advanceBattle({...granted,units:[{...caster,ct:0},weakDoom,{...foe,ct:0}]}).units[1].hp,20);
console.log('Active Healing Power Down is resolved on the recipient for a hit, Poison, and Doom before revival grants.');
