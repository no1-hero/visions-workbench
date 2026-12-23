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
const {calculateWorkshopDamage,forecastCriticalDamage}=await import(calc);
// Calibrate a finished unmodified critical hit of 2,072; this does not
// claim to reconstruct the original party's full stats or equipment.
const exact={mode:'skip',base:1480,modifier:115};
assert.equal(forecastCriticalDamage(exact,25).total,2072);
const exposed={...exact,criticalDamageRes:-20};
const critical=forecastCriticalDamage(exposed,25);
assert.equal(critical.total,2486);
assert.equal(critical.hits[0].stages[0].value,2072);
assert.deepEqual(critical.hits[0].stages.at(-1),{label:'Critical Dmg Res',value:2486});
assert.equal(forecastCriticalDamage(exact,45).total,2368,'wrong model: adding 20 to the critical modifier');
assert.equal(calculateWorkshopDamage(exposed).total,calculateWorkshopDamage(exact).total);
assert.equal(forecastCriticalDamage({...exact,criticalDamageRes:20},25).total,1657);
assert.equal(forecastCriticalDamage({...exposed,damageCap:2300},25).total,2300);
// A late stage takes the result of the ordinary reductions, not vice versa.
const phase=forecastCriticalDamage({...exposed,finalDamageDown:15,finalDamageTakenUp:20},25).hits[0];
assert.deepEqual(phase.stages.slice(-3).map(r=>r.label),['Dmg Down','Dmg Taken Up','Critical Dmg Res']);
const [alaya,cloud,veritas]=await Promise.all(['UN_LW_P_ALIA_03','UN_FF7AC_P_CLUD','UN_LW_P_VRFB'].map(find));
assert.ok(alaya&&cloud&&veritas);
const terrain=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:0}));
const unit=(r,key,side,x,status={})=>({key,side,x,y:2,z:0,hp:100000,maxHp:100000,ap:200,maxAp:200,tp:200,maxTp:200,
 ct:100,agi:80,move:3,jump:2,facing:'west',status,report:{...r,moves:r.mapMoves}});
const state=(a,b)=>({terrain,units:[a,b],activeKey:a.key,phase:'action',sides:['a','b'],log:[],casting:[],statusTouched:[]});
const native=alaya.mapMoves.find(m=>m.id==='SK_LW_EC_ALIA_03_C_02B');
assert.equal(native?.battle.preHitElementDebuffs.find(r=>r.key==='crit-dmg-res')?.amount,-20);
const base={id:'crit-fixture',name:'Crit fixture',mode:'magical',formulaKnown:true,baseStat:'mag',weights:[0,0,0],hits:1,
 attackType:5,element:0,modifier:100,size:'unit',battle:{kind:'damage',targetSide:'enemy',cast:'instant',ap:5,tp:0,uses:4,manualCritical:true},
 targeting:{range:{shape:1,minimum:1,radius:3,height:1}}};
assert.ok(native?.battle.manualCritical,'a target Critical Dmg Res rider must not disable the normal critical branch');
const withBreak={...base,battle:{...base.battle,
  preHitElementDebuffs:native.battle.preHitElementDebuffs.filter(r=>r.key==='crit-dmg-res')}};
const testUnit=fixture=>({...unit(alaya,'a','a',1),report:{...alaya,stats:{...alaya.stats,dmax:999999},moves:[fixture]}});
const enemy=unit(cloud,'b','b',2);
const aim={moveId:base.id,targetKey:'b',hitOutcome:'critical'};
const forecast=(f,e=enemy)=>previewMapAction(state(testUnit(f),e),aim).targets[0];
const realActor=unit(alaya,'a','a',1);
const realHit=resolveMapAction(state(realActor,enemy),{...aim,moveId:native.id,tile:{x:2,y:2}});
assert.ok(realHit.used,realHit.error);
assert.ok(realHit.outcomes.some(r=>r.hit&&r.critical&&r.damage>0));
assert.equal(realHit.changes.find(r=>r.key==='b').patch.status['map-stat:crit-dmg-res:down'].delta,-20);
const old=forecast(base), broken=forecast(withBreak);
assert.ok(old.criticalDamage>0);
assert.equal(broken.damage,old.damage);
assert.equal(broken.criticalDamage,Math.floor(old.criticalDamage*1.2));
const applied=resolveMapAction(state(testUnit(withBreak),enemy),aim);
assert.ok(applied.used,applied.error);
assert.equal(applied.outcomes.find(r=>r.hit&&r.critical)?.damage,broken.criticalDamage);
const status=applied.changes.find(r=>r.key==='b').patch.status;
assert.equal(status['map-stat:crit-dmg-res:down']?.delta,-20);
assert.equal(status['map-stat:crit-dmg-res:down']?.turns,3);
const active={...enemy,status};
assert.equal(forecast(withBreak,active).criticalDamage,broken.criticalDamage,'same lane does not double count');
assert.equal(forecast(base,active).criticalDamage,broken.criticalDamage,'a later ordinary attack sees the timed change');
const miss=resolveMapAction(state(testUnit(withBreak),enemy),{...aim,hitOutcome:'miss'});
assert.ok(miss.used,miss.error);
assert.equal(miss.changes.find(r=>r.key==='b').patch.status['map-stat:crit-dmg-res:down'].delta,-20);
let ended={...state(testUnit(base),active),phase:'facing',activeKey:'b',turnStartCt:100};
for(let i=0;i<3;i++)ended=finishFacing({...ended,phase:'facing',activeKey:'b',statusTouched:[]},'west');
assert.equal(forecast(base,ended.units.find(r=>r.key==='b')).criticalDamage,old.criticalDamage);
const grant=veritas.mapMoves.find(m=>m.name==='Silverite Defense'&&(m.battle.postEventPlan??m.battle.effectsPlan??[])
  .some(r=>r.op==='grant-attack-debuff'&&r.rows.some(x=>x[0]==='crit-dmg-res')));
assert.ok(grant,'archived -15 before-damage weapon grant is runnable');
const grantStep=[...(grant.battle.postEventPlan??[]),...(grant.battle.effectsPlan??[])].find(r=>r.op==='grant-attack-debuff'&&r.rows.some(x=>x[0]==='crit-dmg-res'));
const withGrant={...testUnit(base),status:{['map-granted-debuff:'+grantStep.linkedId]:{turns:4,rows:grantStep.rows}}};
const granted=resolveMapAction(state(withGrant,enemy),aim);
assert.ok(granted.used,granted.error);
assert.equal(granted.outcomes.find(r=>r.hit&&r.critical)?.damage,Math.floor(old.criticalDamage*1.15));
assert.equal(granted.changes.find(r=>r.key==='b').patch.status['map-stat:crit-dmg-res:down'].delta,-15);
console.log('Critical Dmg Res: late reconstruction 2,072 → 2,486 versus 2,368 with a larger crit stub; native Alaya and linked Silverite coverage, noncritical isolation, and expiry.');
// Real Normal Attack command, Alaya and Advent Children Cloud records,
// active Cheer bonus, same target and no chains in both forecast samples.
// Adjust fixture MAG, SPR and Faith to calibrate the supplied base critical.
const basic=alaya.mapMoves.find(r=>r.battle.normal);
const basicAim={...aim,moveId:basic.id};
const basicActor=mag=>{
  const a=unit(alaya,'a','a',1,{'map-stat:crit-dmg':{turns:4,delta:20}});
  return {...a,report:{...a.report,stats:{...a.report.stats,mag}}};
};
const getCrit=(a,b)=>previewMapAction(state(a,b),basicAim).targets[0]?.criticalDamage;
let pair;
for(let fai=97;fai>=87&&!pair;fai--)for(let spr=0;spr<=20&&!pair;spr++){
  const b={...enemy,report:{...enemy.report,stats:{...enemy.report.stats,mnd:spr,fai}}};
  let lo=500,hi=5000;
  while(lo<hi){const mid=(lo+hi)>>1;if(getCrit(basicActor(mid),b)<2072)lo=mid+1;else hi=mid;}
  const a=basicActor(lo);
  if(getCrit(a,b)===2072)pair={a,b};
}
assert.ok(pair,'fixture can calibrate the unmodified 2,072 basic crit');
const flashed=resolveMapAction(state(pair.a,pair.b),{...aim,moveId:native.id,tile:{x:2,y:2}});
assert.ok(flashed.used,flashed.error);
const flashedStatus=flashed.changes.find(r=>r.key==='b').patch.status;
assert.equal(flashedStatus['map-stat:crit-dmg-res:down'].delta,-20);
const afterFlash={...pair.b,status:flashedStatus};
const comparison=resolveMapAction(state(pair.a,afterFlash),basicAim);
assert.ok(comparison.used,comparison.error);
assert.equal(comparison.outcomes.find(x=>x.hit&&x.critical).damage,2486);
console.log('Alaya vs Cloud (FFVIIAC): real Normal Attack critical 2,072 → 2,486 with the Flash Slash debuff at equal chains.');
