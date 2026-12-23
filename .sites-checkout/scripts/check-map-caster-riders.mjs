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
const {resolveMapAction,previewMapAction}=await import(url((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
  .replace("'./battle-calculators.js'",JSON.stringify(healing)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const find=async (unit,subjob='')=>(await(await get('/party-formation?'+new URLSearchParams({unit,subjob,mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;
const [irvine,soll]=await Promise.all([find('UN_FF8_P_IRVN'),find('UN_LW_P_SOLL','JB_LW_MKN_FIRE')]);
const terrain=Array.from({length:25},(_,i)=>({x:i%5,y:Math.floor(i/5),z:0}));
const base=(r,key,side,x,status={},stat={})=>({key,side,x,y:1,z:0,hp:18000,maxHp:20000,ap:100,maxAp:100,tp:100,maxTp:100,
 ct:100,agi:90,move:3,jump:2,facing:side==='a'?'east':'west',status,report:{...r,stats:{...r.stats,...stat},moves:r.mapMoves}});
const stage=(actor,target)=>({terrain,units:[actor,target],activeKey:'a1',phase:'action',sides:['a','b'],log:[],casting:[],statusTouched:[]});
const hyper=irvine.mapMoves.find(m=>m.name==='Hyper Shot');
assert.equal(hyper.battle.preDamageCasterAccuracy[0]?.amount,40);
const attacker=base(irvine,'a1','a',1,{}, {hit:0,dex:100,luk:100}), target=base(irvine,'b1','b',3,{}, {avd:30,luk:100});
const aim={moveId:hyper.id,targetKey:'b1',tile:{x:3,y:1}};
const preview=previewMapAction(stage(attacker,target),aim).targets.find(x=>x.key==='b1');
const controlMove={...hyper,battle:{...hyper.battle,preDamageCasterAccuracy:[]}};
const control=previewMapAction(stage({...attacker,report:{...attacker.report,moves:[controlMove]}},target),aim).targets.find(x=>x.key==='b1');
assert.ok(preview.hitChance>control.hitChance);
const already={...attacker,status:{'map-stat:hit':{turns:2,delta:55}}};
const expected=previewMapAction(stage({...already,report:{...already.report,moves:[controlMove]}},target),aim).targets.find(x=>x.key==='b1');
assert.equal(previewMapAction(stage(already,target),aim).targets.find(x=>x.key==='b1').hitChance,expected.hitChance);
const miss=resolveMapAction(stage(attacker,target),{...aim,hitOutcome:'miss'});
assert.equal(miss.used,true,miss.error);
assert.equal(miss.changes.find(x=>x.key==='a1').patch.status['map-stat:hit'].delta,40);
assert.equal(miss.changes.find(x=>x.key==='a1').patch.status['map-stat:hit'].turns,3);
assert.equal(miss.outcomes.some(x=>x.damage>0),false);
const drain=soll.mapMoves.find(m=>m.name==='Drain Evocation');
assert.ok(drain.battle.postEventPlan.some(x=>x.effect?.key==='mag'&&x.effect.turns===1));
assert.ok(drain.battle.postEventPlan.some(x=>x.effect?.key==='slash-pen'&&x.effect.turns===3));
const cast=resolveMapAction(stage(base(soll,'a1','a',1),target),{moveId:drain.id,targetKey:'b1',hitOutcome:'hit'});
assert.equal(cast.used,true,cast.error);
const patch=cast.changes.find(x=>x.key==='a1').patch;
assert.equal(patch.status['map-stat:mag'].turns,1);
assert.equal(patch.status['map-stat:slash-pen'].delta,40);
console.log('Hyper Shot uses Accuracy immediately, preserves a stronger active buff, and applies the grant on miss. Drain Evocation uses its separate MAG and Slash-piercing durations.');

// Before-damage caster stats use the exact archived amount and Basic-stat
// formula in both preview and execution, and survive a manual miss.
const [hope,rafale]=await Promise.all([find('UN_FF13_P_HOPE'),find('UN_LW_P_RFAL')]);
const guiding=hope.mapMoves.find(m=>m.name==='Guiding Light');
const mag=guiding?.battle.preDamageCasterStats?.find(row=>row.key==='mag');
assert.ok(mag?.amount>0);
assert.equal(mag.percent,true);
assert.equal(mag.turns,3);
assert.equal(guiding.battle.effectsFullyModeled,true);
const caster=base(hope,'a1','a',1),enemy=base(irvine,'b1','b',3);
const guidedAim={moveId:guiding.id,targetKey:'b1',tile:{x:3,y:1}};
const justDamage={...guiding,battle:{...guiding.battle,preDamageCasterStats:[]}};
const forecastWith=actor=>previewMapAction(stage(actor,enemy),guidedAim).targets.find(x=>x.key==='b1');
const guide=forecastWith(caster);
const guideWithout=forecastWith({...caster,report:{...caster.report,moves:[justDamage]}});
assert.ok(guide.damage>guideWithout.damage);
const amount=Math.floor(caster.report.basicStats.mag*mag.amount/100);
const guideMiss=resolveMapAction(stage(caster,enemy),{...guidedAim,hitOutcome:'miss'});
assert.ok(guideMiss.used,guideMiss.error);
assert.equal(guideMiss.changes.find(x=>x.key==='a1').patch.status['map-stat:mag'].delta,amount);
assert.equal(guideMiss.changes.find(x=>x.key==='a1').patch.ap,100-guiding.battle.ap);
assert.equal(guideMiss.outcomes.some(x=>x.damage>0),false);
const landed=resolveMapAction(stage(caster,enemy),{...guidedAim,hitOutcome:'hit'});
assert.ok(landed.used,landed.error);
assert.equal(landed.outcomes.find(x=>x.key==='b1'&&x.damage>0)?.damage,guide.damage);
const stronger={...caster,status:{'map-stat:mag':{turns:2,delta:amount+100}}};
assert.equal(forecastWith(stronger).damage,forecastWith({...stronger,report:{...stronger.report,moves:[justDamage]}}).damage);
const cleave=rafale.mapMoves.find(m=>m.name==='Armor Cleaver');
assert.ok(cleave?.battle.preDamageCasterStats?.some(row=>row.key==='luk'&&row.turns===3));
console.log('Guiding Light uses its MAG grant before damage, preserves stronger MAG and applies on miss; Armor Cleaver has the archived opening Luck.');

// A move whose archived Critical Damage grant has no duration uses it for
// the opening damage window, after approach, and does not leave a buff.
const tidus=await find('UN_FF10_P_TIDU');
const spiral=tidus.mapMoves.find(x=>x.name==='Spiral Cut');
const window=spiral?.battle.preDamageCasterStats?.find(x=>x.key==='crit-dmg');
assert.ok(window?.damageWindowOnly);
assert.equal(window.turns,null);
assert.equal(window.amount,30);
assert.equal(spiral.battle.effectsFullyModeled,true);
const scenario=move=>stage({...base(tidus,'a1','a',1),report:{...tidus,criticalDamage:{raw:25,effective:25,cap:100},moves:[move]}},target);
const neutralSpiral={...spiral,battle:{...spiral.battle,preDamageCasterStats:[]}};
const spiralAim={moveId:spiral.id,targetKey:'b1',tile:{x:3,y:1}};
const f1=previewMapAction(scenario(spiral),spiralAim).targets.find(x=>x.key==='b1');
const f0=previewMapAction(scenario(neutralSpiral),spiralAim).targets.find(x=>x.key==='b1');
assert.ok(f1?.criticalDamage>f0?.criticalDamage);
assert.equal(f1.damage,f0.damage);
const confirmed=resolveMapAction(scenario(spiral),{...spiralAim,hitOutcome:'critical'});
assert.ok(confirmed.used,confirmed.error);
assert.equal(confirmed.outcomes.find(row=>row.key==='b1').damage,f1.criticalDamage);
for(const verdict of ['critical','miss']){
  const actionResult=resolveMapAction(scenario(spiral),{...spiralAim,hitOutcome:verdict});
  assert.ok(actionResult.used,actionResult.error);
  assert.equal(actionResult.changes.find(row=>row.key==='a1')?.patch.status?.['map-stat:crit-dmg'],undefined);
}
console.log('Tidus Spiral Cut: archived +30 affects this critical hit after relocation; regular damage and lingering status are unchanged.');
