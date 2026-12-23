import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const w=(await import(url(await readFile('dist/server/index.js')))).default;
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=p=>w.fetch(new Request('https://workshop.test'+p),{DB});
const asset=async p=>(await get('/'+p)).text();
const calc=url(await asset('damage-calc.map-parity-v4.js'));
const commons=url(await asset('calculator-inputs.js'));
const healing=url((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(commons)));
const turns=url((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(commons)));
const build=await readFile('worker/build.mjs','utf8');
const {resolveMapAction,previewMapAction,effectiveReport}=await import(url((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
 .replace("'./battle-calculators.js'",JSON.stringify(healing)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const {finishFacing}=await import(url((await asset(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1]))
 .replace("'./turn-calculator.js'",JSON.stringify(turns))));
const find=async unit=>(await(await get('/party-formation?'+new URLSearchParams({unit,mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;
const {calculateWorkshopDamage}=await import(calc);
for(const [known,base] of [
  [{attackBoost:20,finalDamageDown:15},1020],
  [{damageReduction:25,finalDamageTakenUp:20},900],
  [{attackBoost:20,damageReduction:25,finalDamageDown:15,finalDamageTakenUp:20},918],
]){
  const result=calculateWorkshopDamage({mode:'skip',base:1000,modifier:100,...known});
  assert.equal(result.total,base);
}
const stepOrder=calculateWorkshopDamage({mode:'skip',base:1003,modifier:100,finalDamageDown:15,finalDamageTakenUp:20});
assert.deepEqual(stepOrder.hits[0].stages.slice(-2),[{label:'Dmg Down',value:852},{label:'Dmg Taken Up',value:1022}]);
const [noel,snow,jayden,fryevia]=await Promise.all(['UN_F13L_P_NOEL','UN_F13L_P_SNOW','UN_LW_P_JEDN_04','UN_LW_P_FRVA'].map(find));
const terrain=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:0}));
const unit=(r,key,side,x,status={})=>({key,side,x,y:2,z:0,hp:100000,maxHp:100000,ap:100,maxAp:100,tp:100,maxTp:100,
 ct:100,agi:80,move:3,jump:2,facing:'east',status,report:{...r,moves:r.mapMoves}});
const state=(a,b)=>({terrain,units:[a,b],activeKey:a.key,phase:'action',sides:['a','b'],log:[],casting:[],statusTouched:[]});
const attacker=unit(snow,'a','a',1), defender=unit(noel,'b','b',2);
const axe=snow.mapMoves.find(v=>v.name==='Brutal Axe');
const dual=noel.mapMoves.find(v=>v.name==='Dual Assault');
const flame=jayden.mapMoves.find(v=>v.name==='Bushido: Flame Vein');
const cmd=v=>({moveId:v.id,targetKey:'b',targetKeys:['b'],tile:{x:2,y:2},hitOutcome:'hit',statusOutcomes:{b:'resisted'}});
assert.deepEqual(dual.battle.postHitPowerDebuffs.filter(r=>r.archiveAmount).map(r=>[r.key,r.amount,r.turns]),
 [['physical-damage-down',-15,3],['magic-damage-down',-15,3]]);
const axeHit=resolveMapAction(state(attacker,defender),cmd(axe));assert.ok(axeHit.used,axeHit.error);
const status=axeHit.changes.find(r=>r.key==='b').patch.status;
assert.equal(status['map-stat:physical-taken-up'].delta,20);
assert.equal(status['map-stat:magic-taken-up'].turns,3);
const forecast=(a,b,v)=>previewMapAction(state(a,b),cmd(v)).targets.find(r=>r.key==='b')?.damage;
const bare=forecast(attacker,defender,axe);
assert.equal(axeHit.outcomes.find(r=>r.key==='b'&&r.damage>0)?.damage,bare);
assert.equal(forecast(attacker,{...defender,status},axe),Math.floor(bare*1.20));
const downs={'map-stat:physical-damage-down:down':{delta:-15,turns:3},'map-stat:magic-damage-down:down':{delta:-15,turns:3}};
assert.equal(forecast({...attacker,status:downs},defender,axe),Math.floor(bare*0.85));
const mage=unit(jayden,'a','a',1);
assert.equal(flame.battle.preHitElementDebuffs.find(x=>x.key==='magic-taken-up')?.amount,20);
const before=forecast(mage,defender,flame);
const without={...flame,battle:{...flame.battle,preHitElementDebuffs:flame.battle.preHitElementDebuffs.filter(x=>!x.archiveAmount)}};
const baseline=forecast({...mage,report:{...mage.report,moves:[without]}},defender,without);
assert.ok(baseline>0,'magical fixture must forecast actual damage');
assert.equal(before,Math.floor(baseline*1.20),'pre-hit damage taken debuff affects the granting hit');
const equal=forecast(mage,{...defender,status},flame);
assert.equal(equal,before,'an existing equal modifier and a pre-hit rider do not double count');
const unmodifiedMage={...mage,report:{...mage.report,moves:[without]}};
assert.equal(forecast({...unmodifiedMage,status:downs},defender,without),Math.floor(baseline*0.85));
const afterTurn=finishFacing({...state(attacker,{...defender,status}),activeKey:'b',phase:'facing',turnStartCt:100},'east');
assert.equal(afterTurn.units.find(r=>r.key==='b').status['map-stat:physical-taken-up'].turns,2);
assert.ok(fryevia.mapMoves.some(v=>v.battle.postHitStatusLinked?.some(r=>
 r.gate==='immobilize'&&r.effect.key==='magic-taken-up'&&r.effect.turns===null)));
const linked={'map-stat:magic-taken-up:linked:immobilize:test':{turns:null,delta:20,requiresStatus:'immobilize'}};
assert.equal(forecast(unmodifiedMage,{...defender,status:linked},without),baseline);
assert.equal(forecast(unmodifiedMage,{...defender,status:{...linked,immobilize:{turns:2}}},without),Math.floor(baseline*1.20));
const stronger={'map-stat:magic-taken-up':{delta:35,turns:3}};
assert.equal(forecast(mage,{...defender,status:stronger},flame),Math.floor(baseline*1.35));
console.log('Final damage: separate arithmetic and rounding, physical and magical lanes, post-hit persistence, pre-hit damage, and no duplicate lane verified.');
