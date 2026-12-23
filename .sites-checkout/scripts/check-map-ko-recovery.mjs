import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const w=(await import(url(await readFile('dist/server/index.js')))).default;
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=p=>w.fetch(new Request('https://workshop.test'+p),{DB});
const asset=async p=>(await get('/'+p)).text();
const calc=url(await asset('damage-calc.map-parity-v4.js'));
const healing=url((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(url(await asset('calculator-inputs.js')))));
const build=await readFile('worker/build.mjs','utf8');
const {resolveMapAction}=await import(url((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
  .replace("'./battle-calculators.js'",JSON.stringify(healing)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const find=async unit=>(await(await get('/party-formation?'+new URLSearchParams({unit,mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;
const [ltng,arnt,lath,nicl]=await Promise.all(['UN_FF13_P_LTNG','UN_FF15_P_ARNT','UN_LW_P_LATH_02','UN_LW_P_NICL'].map(find));
const terrain=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:0}));
const base=(r,key,side,x,y,hp,status={})=>({key,side,x,y,z:0,hp,maxHp:10000,ap:90,maxAp:100,tp:100,maxTp:100,ct:100,agi:80,move:3,jump:2,facing:'east',status,report:{...r,moves:r.mapMoves}});
function scenario(report,name,health,hitOutcome='hit',actorStatus={},enemyStatuses=[]){
 const m=report.mapMoves.find(x=>x.name===name),actor=base(report,'a1','a',1,2,2000,actorStatus);
 assert.ok(m.battle.koRecovery?.length,name);
 const units=[actor,...health.map((hp,i)=>base(report,'b'+i,'b',3,2+i,hp,enemyStatuses[i]))];
 const a=resolveMapAction({units,terrain,activeKey:'a1',phase:'action',sides:['a','b'],log:[],casting:[],statusTouched:[]},
   {moveId:m.id,targetKey:'b0',hitOutcome,hitOutcomes:Object.fromEntries(health.map((_,i)=>['b'+i,hitOutcome]))});
 assert.equal(a.used,true,a.error);
 return {m,result:a,actor:a.changes.find(x=>x.key==='a1')?.patch??{}};
}
const reset=scenario(ltng,'Lifesiphon II',[1,1,1]);
assert.equal(reset.result.changes.filter(c=>c.key.startsWith('b')&&c.patch.hp===0).length,3);
assert.equal(reset.actor.ap,Math.min(100,90-reset.m.battle.ap+30));
const resist=scenario(ltng,'Lifesiphon II',[1],'hit',{},[{courage:true}]);
assert.equal(resist.actor.ap,90-resist.m.battle.ap);
assert.equal(resist.result.changes.find(c=>c.key==='b0').patch.hp,1);
const miss=scenario(ltng,'Lifesiphon II',[1],'miss');
assert.equal(miss.actor.ap,90-miss.m.battle.ap);
const restore=scenario(lath,'Square Harvest',[1,1,1]);
assert.equal(restore.actor.hp,6000);
const heal=scenario(nicl,'Aqua Laser',[1]);
assert.ok(heal.actor.hp>2000);
const blocked=scenario(nicl,'Aqua Laser',[1],'hit',{curse:{turns:1}});
assert.equal(blocked.actor.hp,2000);
const ct=scenario(arnt,'Highwind',[1]);
assert.equal(ct.actor.ct,135);
console.log('KO recovery: capped AP and HP from area kills, MAG healing/Curse, no AP on Courage or miss, and +35 CT from Highwind.');

const zack=await find('UN_FF7R_P_ZACK'), snow=await find('UN_F13L_P_SNOW');
const zackReward=zack.mapMoves.find(m=>m.name==='Embrace Your Dreams')?.battle.koRecovery;
assert.deepEqual(zackReward?.map(x=>x.op).sort(),['raise-ct','restore-resource']);
const snowReward=snow.mapMoves.find(m=>m.name==='Devastation')?.battle.koRecovery;
assert.deepEqual(snowReward?.map(x=>x.op).sort(),['restore-hp','restore-resource']);
const dual=scenario(snow,'Devastation',[1]);
assert.ok(dual.actor.hp>2000);
assert.ok(dual.actor.ap>90-dual.m.battle.ap);
assert.equal(dual.result.log.filter(x=>x.includes('HP recovered')).length,1);
console.log('Zack and Snow preserve both independently linked KO rewards from their multi-field parent.');

const tick=url((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(url(await asset('calculator-inputs.js')))));
const {advanceBattle,finishFacing,applyActionResult}=await import(url((await asset(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1]))
  .replace("'./turn-calculator.js'",JSON.stringify(tick))));
const fry=await find('UN_LW_P_FRVA');
const radiance=fry.mapMoves.find(m=>m.id==='SK_LW_FRVA_M_3');
assert.ok(radiance);
assert.equal(radiance.battle.effectsFullyModeled,false,'other riders are not fully proven');
const ctKey='map-post-event:SK_LW_FRVA_M_3_AD1', rrKey='map-post-event:SK_LW_FRVA_M_3_AD2';
const plain={...fry,stats:{hp:10000,atk:100,mag:100,def:0,mnd:0,brv:50,fai:50},mapMoves:[]};
const strike={id:'strike',name:'Strike',mode:'physical',formulaKnown:true,baseStat:'atk',weights:[0,0,0],hits:1,
  attackType:1,element:0,modifier:100,size:'unit',battle:{kind:'damage',targetSide:'enemy',cast:'instant',ap:0,tp:0,uses:5},
  targeting:{range:{shape:1,minimum:1,radius:3,height:1}}};
const owner=base(fry,'a1','a',1,1,10000);
const far={...base(plain,'a2','a',6,6,150),ct:55};
const spared={...base(plain,'a3','a',3,1,10000,{reraise:{rate:40,source:'Existing grant'},slow:{turns:3},
  'map-ct-up-block:fixture':{requiresStatus:'slow'}}),ct:30};
const dead=base(plain,'a4','a',5,6,0);
const foe=base({...plain,mapMoves:[strike]},'b0','b',2,1,10000);
const battle={units:[owner,far,spared,dead,foe],terrain,activeKey:'a1',phase:'action',sides:['a','b'],log:[],casting:[],statusTouched:[]};
const cast=resolveMapAction(battle,{moveId:radiance.id,targetKey:'a1'});
assert.ok(cast.used,cast.error);
const primed=applyActionResult(battle,cast);
const pick=(s,k)=>s.units.find(u=>u.key===k);
assert.equal(pick(primed,'a1').status.reraise.rate,20);
assert.deepEqual(pick(primed,'a1').status[ctKey].mutations,[{kind:'ct',value:20}]);
assert.deepEqual(pick(primed,'a1').status[rrKey].mutations,[{kind:'reraise',value:20}]);
assert.equal(pick(primed,'a2').status.reraise,undefined);
const attackState=(state,status)=>({...state,activeKey:'b0',phase:'action',acted:false,units:state.units.map(u=>
  u.key==='a1'?{...u,hp:1,status:{...u.status,...status}}:u)});
const takeHit=(state,targetKey)=>{
  const result=resolveMapAction(state,{moveId:'strike',targetKey,hitOutcome:'hit'});
  assert.ok(result.used,result.error);
  return applyActionResult(state,result);
};
const withCourage=takeHit(attackState(primed,{courage:true,reraise:false}),'a1');
assert.equal(pick(withCourage,'a1').hp,1);
assert.ok(pick(withCourage,'a1').status[ctKey]);
assert.ok(pick(withCourage,'a1').status[rrKey]);
assert.equal(pick(withCourage,'a2').ct,55);
const hit=takeHit(attackState(primed,{reraise:false}),'a1');
assert.equal(pick(hit,'a1').hp,0);
assert.equal(pick(hit,'a1').status[ctKey],undefined);
assert.equal(pick(hit,'a1').status[rrKey],undefined);
assert.equal(pick(hit,'a2').ct,75);
assert.equal(pick(hit,'a2').status.reraise.rate,20);
assert.equal(pick(hit,'a3').ct,30,'CT Up blocking remains in force');
assert.deepEqual(pick(hit,'a3').status.reraise,spared.status.reraise);
assert.equal(pick(hit,'a4').hp,0);
assert.equal(pick(hit,'a4').status.reraise,undefined);
assert.equal(pick(hit,'b0').status.reraise,undefined);
const next={...hit,phase:'action',activeKey:'b0',acted:false,units:hit.units.map(u=>
 u.key==='b0'?{...u,x:6,y:5}:u.key==='a2'?{...u,hp:1}:u)};
const raised=takeHit(next,'a2');
assert.equal(pick(raised,'a2').hp,2000,'stored Reraise resolves as 20% of the recipient’s max HP on a later lethal hit');
assert.ok(!pick(raised,'a2').status.reraise);
console.log('Fryevia: actual committed KO triggers +20 CT and 20% Reraise on living allies across the map exactly once. Courage, CT Up blocking, and existing Reraise are preserved.');

const revivedOwner=takeHit(attackState(primed,{}),'a1');
assert.equal(pick(revivedOwner,'a1').hp,2000,'net HP increased after the KO and Reraise');
assert.ok(!pick(revivedOwner,'a1').status.reraise,'Fryevia does not give herself another Reraise');
assert.equal(pick(revivedOwner,'a1').status[ctKey],undefined);
assert.equal(pick(revivedOwner,'a2').ct,75);
assert.equal(pick(revivedOwner,'a2').status.reraise.rate,20);
assert.equal(revivedOwner.log.filter(s=>s.includes('triggered')&&s.includes('after being KO')).length,2);
const hitTwice=takeHit(attackState(revivedOwner,{}),'a1');
assert.equal(pick(hitTwice,'a2').ct,75,'the one-shot listeners have already fired');
const poison=attackState(primed,{poison:{turns:2,potency:10}});
const afterPoison=finishFacing({...poison,tick:0,phase:'facing',activeKey:'a1',turnStartCt:100,statusTouched:[]},'east');
assert.equal(pick(afterPoison,'a1').hp,2000);
assert.equal(pick(afterPoison,'a2').ct,75);
const doom=attackState(primed,{doom:{turns:1},courage:true});
const afterDoom=advanceBattle({...doom,tick:0,phase:'advance',activeKey:null,units:doom.units.map(u=>u.key==='a1'?{...u,ct:200}:u.key==='b0'?{...u,ct:0}:u)});
assert.equal(pick(afterDoom,'a1').hp,2000);
assert.equal(pick(afterDoom,'a2').ct,75);
const reviveReward=scenario(ltng,'Lifesiphon II',[1],'hit',{},[{reraise:{rate:20}}]);
assert.equal(reviveReward.result.changes.find(c=>c.key==='b0').patch.hp,2000);
assert.equal(reviveReward.actor.ap,Math.min(100,90-reviveReward.m.battle.ap+reviveReward.m.battle.koRecovery.find(r=>r.pool==='ap').perEnemy));
console.log('Immediate Reraise counts once for ally grants and attacker KO rewards. Hit, Poison and Doom use the same KO event.');
