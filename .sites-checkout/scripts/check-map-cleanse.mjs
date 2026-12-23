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
const {resolveMapAction,previewMapAction,effectiveReport}=await import(url((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
  .replace("'./battle-calculators.js'",JSON.stringify(healing)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const find=async (unit,subjob='')=>(await(await get('/party-formation?'+new URLSearchParams({unit,subjob,mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;
const [celes,seifer,al,dgr]=await Promise.all(['UN_FF6_P_CLES','UN_FF8_P_SIFR','UN_FMAM_P_ALPN','UN_FF9_P_DAGR'].map(id=>find(id)));
const terrain=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:0}));
const buffset={'map-stat:mag:down':{turns:3,delta:-350},'map-stat:mag':{turns:2,delta:50},
 'map-stat:attack-cast-time':{turns:3,delta:-300},'map-stat:physical-taken-up':{turns:2,delta:20},
 poison:{turns:3,potency:10},haste:2,courage:true};
const body=(r,key,side,x,y,status={})=>({key,side,x,y,z:0,hp:9000,maxHp:20000,ap:100,maxAp:100,tp:100,maxTp:100,ct:100,agi:80,
 move:3,jump:2,facing:side==='a'?'east':'west',status,report:{...r,moves:r.mapMoves}});
const stage=(actor,...targets)=>({units:[actor,...targets],terrain,activeKey:actor.key,phase:'action',sides:['a','b'],log:[],casting:[],statusTouched:[]});
const a=body(celes,'a','a',1,2,buffset),enemy=body(seifer,'b','b',2,2);
const before=celes.mapMoves.find(m=>m.name==='Cleansing Blade');
assert.ok(before?.battle.casterCleanses?.length, JSON.stringify(before?.battle));
assert.equal(before.battle.effectsFullyModeled,true);
const aim={moveId:before.id,targetKey:'b',hitOutcome:'hit'};
const hit=resolveMapAction(stage(a,enemy),aim);
assert.equal(hit.used,true,hit.error);
const status=hit.changes.find(u=>u.key==='a').patch.status;
assert.equal(status['map-stat:mag:down'],undefined);
assert.equal(status['map-stat:physical-taken-up'],undefined);
assert.deepEqual(status.poison,buffset.poison);
assert.equal(status.haste,2);assert.equal(status.courage,true);
assert.deepEqual(status['map-stat:attack-cast-time'],buffset['map-stat:attack-cast-time']);
assert.deepEqual(status['map-stat:mag'],buffset['map-stat:mag']);
const clean=previewMapAction(stage(a,enemy),aim).targets.find(t=>t.key==='b');
const other={...before,battle:{...before.battle,casterCleanses:[]}};
const notClean=previewMapAction(stage({...a,report:{...a.report,moves:[other]}},enemy),aim).targets.find(t=>t.key==='b');
assert.ok(clean.damage>notClean.damage,'caster cleanse changes impact damage');
assert.equal(hit.outcomes.find(o=>o.hit).damage,clean.damage);
const miss=resolveMapAction(stage(a,enemy),{...aim,hitOutcome:'miss'});
assert.equal(miss.used,true,miss.error);
assert.equal(miss.changes.find(u=>u.key==='a').patch.status['map-stat:mag:down'],undefined,'before damage cleanse happens even if the attack misses');
const late=al.mapMoves.find(m=>m.name==='Armored Flash Kick');
assert.equal(late?.battle.casterCleanses?.[0]?.timing,'on-resolve');
const kick=resolveMapAction(stage(body(al,'a','a',1,2,buffset),enemy),{moveId:late.id,targetKey:'b'});
assert.equal(kick.used,true,kick.error);
assert.equal(kick.changes.find(u=>u.key==='a').patch.status['map-stat:mag:down'],undefined);
assert.ok(kick.outcomes.findIndex(o=>o.hit)<kick.outcomes.findIndex(o=>o.appliedEffects?.includes('Removed timed stat debuffs')));
const prayer=dgr.mapMoves.find(m=>m.name==='Prayer of Purity');
assert.equal(prayer?.battle.effectsFullyModeled,true,JSON.stringify(prayer?.battle));
const teammate=body(dgr,'ally','a',2,2,buffset);
const heal=resolveMapAction(stage(body(dgr,'a','a',1,2),teammate,{...enemy,x:3}),
 {moveId:prayer.id,targetKey:'ally',tile:{x:2,y:2}});
assert.equal(heal.used,true,heal.error);
const patch=heal.changes.find(u=>u.key==='ally').patch;
assert.equal(patch.status['map-stat:mag:down'],undefined);
assert.deepEqual(patch.status.poison,buffset.poison);
assert.ok(patch.hp>teammate.hp);
for(const key of ['asl','api','abl','ash','ama'])assert.equal(
 effectiveReport({...teammate,...patch}).stats[key],(teammate.report.stats[key]??0)+10);
console.log('Cleanses resolve before a hit or miss, after the named attack, and before ally healing. Poison, beneficial buffs, and survival effects stay intact.');
const noel=await find('UN_F13L_P_NOEL');
const dual=noel.mapMoves.find(m=>m.name==='Dual Assault');
assert.ok(dual?.battle.sequence?.[0]?.executable);
const cure=dual.battle.sequence[0];
assert.deepEqual(cure.plan.effects.map(r=>r.op),['restore-hp','clear-buff-layer']);
const noelState=stage(body(noel,'a','a',1,2),body(dgr,'ally','a',2,1,buffset),{...enemy,x:3});
const chainAim={moveId:dual.id,targetKey:'b',targetKeys:['b'],hitOutcome:'miss',hitOutcomes:{b:'miss'}};
const pending=resolveMapAction(noelState,chainAim);
if(dual.battle.unsupported){
 assert.equal(pending.used,false);
}else{
 assert.equal(pending.awaitingSequence?.name,'Spread Cure',pending.error);
 const resolved=resolveMapAction(noelState,{...chainAim,sequenceTile:{x:2,y:2}});
 assert.equal(resolved.used,true,resolved.error);
 assert.equal(resolved.changes.find(o=>o.key==='a').patch.ap,100-dual.battle.ap);
 const friend=resolved.changes.find(o=>o.key==='ally').patch;
 assert.ok(friend.hp>9000);
 assert.equal(friend.status['map-stat:mag:down'],undefined);
 assert.deepEqual(friend.status.poison,buffset.poison);
}
console.log('Noel’s Spread Cure child compiles the separate Max HP heal and stat cleanse without charging the parent twice.');
