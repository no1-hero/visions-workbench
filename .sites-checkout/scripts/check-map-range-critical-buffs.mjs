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
const {resolveMapAction,previewMapAction,effectiveReport,battleActionOptions}=await import(mod((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
 .replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const find=async(unit,subjob='')=>(await(await get('/party-formation?'+new URLSearchParams({unit,subjob,mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;
const cases=await Promise.all([
 find('UN_FF7_P_BART','JB_LW_GUN_ICE'),find('UN_FF9_P_ZDAN'),find('UN_FF10_P_TIDU','JB_LW_SAM_WATER'),find('UN_FF4_P_ROSA')
]);
const terrain=Array.from({length:121},(_,i)=>({x:i%11-5,y:Math.floor(i/11)-5,z:0}));
const unit=(report,key='a',side='a',x=0,y=0)=>({key,side,x,y,hp:50000,maxHp:50000,ap:100,maxAp:100,tp:100,maxTp:100,ct:100,facing:'east',status:{},report:{...report,stats:{...report.stats,crt:0,crta:0},moves:report.mapMoves}});
const state=(actor,...others)=>({activeKey:actor.key,phase:'action',terrain,units:[actor,...others]});
const use=(actor,other,name,key=actor.key)=>{
 const move=actor.report.moves.find(row=>row.name===name);
 assert.ok(move,name);assert.equal(move.battle.effectsFullyModeled,true,name);
 const result=resolveMapAction(state(actor,other),{moveId:move.id,targetKey:key});
 assert.ok(result.used,result.error);
 return result;
};
const [barret,zidane,tidus,rosa]=cases.map(report=>unit(report));
const ally=unit(cases[3],'ally','a',1,0);
const buff=use(barret,ally,'Aimed Fire');
const range=buff.changes.find(x=>x.key==='a').patch.status['map-stat:range'];
assert.deepEqual([range.delta,range.turns],[1,3]);
assert.equal(buff.changes.find(x=>x.key==='ally').patch.status['map-stat:range'].delta,1);
const ranged=rosa.report.moves.find(row=>row.battle.rangeBoostApplies&&!row.battle.unsupported&&row.targeting.range.radius<5&&row.battle.kind==='damage');
assert.ok(ranged);
const far=unit(cases[2],'foe','b',ranged.targeting.range.radius+1,0);
const options=actor=>battleActionOptions(state(actor,far)).find(x=>x.id===ranged.id);
assert.ok(!options(rosa).targets.some(x=>x.key==='foe'));
assert.ok(options({...rosa,status:{'map-stat:range':range}}).targets.some(x=>x.key==='foe'));

const critical=use(zidane,ally,'Critical Air');
const damage=critical.changes.find(x=>x.key==='ally').patch.status['map-stat:crit-dmg'];
assert.deepEqual([damage.delta,damage.turns],[20,3]);
const attack=tidus.report.moves.find(x=>x.battle.manualCritical&&x.battle.kind==='damage'&&x.targeting.range.radius>=1&&!x.battle.unsupported&&!x.battle.resourceDrain&&x.battle.cast==='instant');
assert.ok(attack);
const close=unit(cases[2],'foe','b',1,0);
const forecast=actor=>previewMapAction(state(actor,close),{moveId:attack.id,targetKey:'foe'}).targets[0];
const standing={...tidus,report:{...tidus.report,criticalDamage:{raw:35,effective:35,cap:100}}};
const baseline=forecast(standing);
const buffed=forecast({...standing,status:{'map-stat:crit-dmg':damage}});
assert.equal(buffed.damage,baseline.damage);
assert.ok(buffed.criticalDamage>baseline.criticalDamage);
const capped={...standing,report:{...standing.report,criticalDamage:{raw:100,effective:100,cap:100}}};
assert.equal(forecast(capped).criticalDamage,forecast({...capped,status:{'map-stat:crit-dmg':damage}}).criticalDamage);

const devotion=use(tidus,ally,'Devotion');
const chance=devotion.changes.find(x=>x.key==='a').patch.status['map-stat:crt'];
assert.deepEqual([chance.delta,chance.turns],[15,3]);
assert.ok(forecast({...standing,status:{'map-stat:crt':chance}}).criticalChance>baseline.criticalChance);
assert.equal(effectiveReport({...standing,status:{'map-stat:crt':{...chance,turns:0}}}).stats.crt,0);
console.log('Archive range, critical damage, and critical rate buffs change live forecasts and respect effect scope.');

const psaro=unit(await find('UN_DQTC_P_PSAR','JB_LW_LLN_FIRE'));
const cross=psaro.report.moves.find(x=>x.name==='Cross Break');
assert.ok(cross?.battle?.postHitPowerDebuffs?.some(effect=>effect.key==='crta'&&effect.amount===-30&&effect.turns===3));
const crossArena=state(psaro,close);
const crossAim={moveId:cross.id,targetKey:psaro.key,tile:{x:0,y:0}};
const miss=resolveMapAction(crossArena,{...crossAim,hitOutcome:'miss'});
assert.ok(miss.used,miss.error);
assert.equal(miss.changes.find(x=>x.key==='foe')?.patch.status?.['map-stat:crta:down'],undefined);
const hit=resolveMapAction(crossArena,{...crossAim,hitOutcome:'hit'});
assert.ok(hit.used,hit.error);
const evasion=hit.changes.find(x=>x.key==='foe').patch.status['map-stat:crta:down'];
assert.deepEqual([evasion.delta,evasion.turns],[-30,3]);
const after=previewMapAction(state(standing,{...close,status:{'map-stat:crta:down':evasion}}),{moveId:attack.id,targetKey:'foe'}).targets[0];
assert.ok(after.criticalChance>baseline.criticalChance);
console.log('Cross Break lowers Critical Evasion only on a hit, influencing subsequent forecasts.');
