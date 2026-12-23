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
const [alaya,tidus,aranea]=await Promise.all([
 find('UN_LW_P_ALIA_03'),find('UN_FF10_P_TIDU'),find('UN_FF15_P_ARNT','JB_LW_LLN_ICE')
]);
const terrain=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:0}));
const unit=(r,key,side,x,y,status={})=>({key,side,x,y,z:0,hp:40000,maxHp:40000,ap:100,maxAp:100,tp:100,maxTp:100,ct:100,
 facing:side==='a'?'east':'west',status,report:{...r,criticalDamage:{raw:25,effective:25,cap:100},stats:{...r.stats,fai:97,cur:0,csl:0,cslw:0,cdm:0},moves:r.mapMoves}});
const test=(report,name,foeX=3)=>{
 const move=report.mapMoves.find(row=>row.name===name);
 assert.ok(move?.battle?.manualCritical,name);
 const actor=unit(report,'a1','a',2,2), foe=unit(tidus,'b1','b',foeX,2);
 const state={activeKey:'a1',phase:'action',terrain,units:[actor,foe]};
 const aim={moveId:move.id,targetKey:foe.key};
 return {move,forecast:previewMapAction(state,aim).targets[0],run:(hitOutcome,statusOutcomes)=>resolveMapAction(state,{...aim,hitOutcome,statusOutcomes})};
};
for(const [r,m,key,turns] of [[alaya,'Curse Strike','curse',3],[tidus,'Sleep Buster','sleep',3],[tidus,'Delay Buster','slow',3]]){
 const {move,forecast,run}=test(r,m);
 assert.equal(move.battle.effectsFullyModeled,true,m);
 const aff=forecast.manualStatuses.find(x=>x.key===key);
 assert.equal(aff.criticalOnly,true);
 assert.equal(aff.turns,turns);
 assert.ok(forecast.criticalDamage>forecast.damage);
 const normal=run('hit',{b1:'landed'});
 assert.ok(normal.used,normal.error);
 assert.equal(normal.changes.find(row=>row.key==='b1').patch.status?.[key],undefined);
 const decline=run('critical',{b1:'resisted'});
 assert.ok(decline.used,decline.error);
 assert.equal(decline.changes.find(row=>row.key==='b1').patch.status?.[key],undefined);
 const landed=run('critical',{b1:'landed'});
 assert.ok(landed.used,landed.error);
 assert.equal(landed.changes.find(row=>row.key==='b1').patch.status[key].turns,turns);
}
const binding=test(aranea,'Binding Javelin',4);
assert.ok(binding.move.battle.postHitPowerDebuffs.some(row=>row.key==='healing-power'&&row.criticalOnly));
for(const [kind,apply] of [['hit',false],['critical',true]]){
 const result=binding.run(kind,{b1:'resisted'});
 assert.ok(result.used,result.error);
 assert.equal(Boolean(result.changes.find(row=>row.key==='b1')?.patch.status?.['map-stat:healing-power:down']),apply);
}
console.log('Critical-only Curse, Sleep, Slow and Healing Power Down resolve with independent normal/critical and ailment choices.');
