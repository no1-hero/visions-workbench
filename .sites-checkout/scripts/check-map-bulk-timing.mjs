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
const {resolveMapAction,previewMapAction,effectiveReport}=await import(mod((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
 .replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const find=async(unit,subjob='')=>(await(await get('/party-formation?'+new URLSearchParams({unit,subjob,mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;
const [tidus,snow,delta]=await Promise.all([find('UN_FF10_P_TIDU'),find('UN_F13L_P_SNOW'),find('UN_FFT_P_DELT')]);
const terrain=Array.from({length:25},(_,i)=>({x:i%5,y:Math.floor(i/5),z:0}));
const actor=(r,more)=>({key:'a1',side:'a',x:0,y:0,ap:100,maxAp:100,tp:100,maxTp:100,hp:20000,maxHp:20000,report:{...r,moves:r.mapMoves},...more});
const foe={...actor(snow),key:'b1',side:'b',x:2,y:0,report:{...snow,stats:{...snow.stats,def:40,eic:50,cdo:0,fai:97}}};
const regen={rate:10,turns:2,source:'Existing Regen'};
function run(r,name,outcome,extra={},target=foe){
 const move=r.mapMoves.find(m=>m.name===name);assert.ok(move,name);
 const state={activeKey:'a1',phase:'action',terrain,units:[actor(r),target]};
 const aim={moveId:move.id,targetKey:'b1'};
 const prediction=previewMapAction(state,aim);
 const result=resolveMapAction(state,{...aim,hitOutcome:outcome,...extra});
 assert.ok(result.used,result.error);
 return {move,prediction,result};
}
const pre=run(tidus,'Jecht Shot','miss');
assert.ok(pre.move.battle.effectsFullyModeled);
const before=pre.result.changes.find(x=>x.key==='b1').patch.status;
assert.equal(before['map-stat:def:down'].delta,-30);assert.equal(before['map-stat:def:down'].turns,3);
assert.equal(pre.result.outcomes.find(x=>x.hit===false).damage,0);
const postMiss=run(snow,'Short Uppercut','miss');
assert.ok(postMiss.move.battle.effectsFullyModeled);
assert.equal(postMiss.result.changes.find(x=>x.key==='b1'),undefined);
const postHit=run(snow,'Short Uppercut','hit');
assert.equal(postHit.result.changes.find(x=>x.key==='b1').patch.status['map-stat:eic:down'].delta,-48);
assert.equal(postHit.prediction.targets[0].calculation.resistance.element,50,'on-hit Ice Res does not affect the striking hit');
const dmgdoom=run(delta,'Cleansing Strike','hit',{statusOutcomes:{'b1:doom':'landed'}});
assert.equal(dmgdoom.result.changes.find(x=>x.key==='b1').patch.status.doom.turns,4);
console.log('Jecht Shot persists DEF Down on a miss; Short Uppercut applies Ice Res Down only after a hit; Cleansing Strike applies the archived Doom countdown.');

const irvine=await find('UN_FF8_P_IRVN');
for(const [choice,wantsSleep,wantsPoison] of [
 [{sleep:'landed',poison:'resisted'},true,false],
 [{sleep:'resisted',poison:'landed'},false,true],
 [{sleep:'landed',poison:'landed'},true,true],
]){
 const {move,prediction,result}=run(irvine,'Dark Shot','hit',{statusOutcomes:{'b1:sleep':choice.sleep,'b1:poison':choice.poison}});
 assert.ok(move.battle.effectsFullyModeled);
 assert.deepEqual(prediction.targets[0].manualStatuses.map(row=>row.key).sort(),['poison','sleep']);
 const status=result.changes.find(x=>x.key==='b1').patch.status;
 assert.equal(status?.sleep?.turns,wantsSleep?3:undefined);
 assert.equal(status?.poison?.turns,wantsPoison?3:undefined);
 assert.equal(status?.poison?.potency,wantsPoison?15:undefined);
 assert.equal(result.changes.find(x=>x.key==='a1').patch.ap,79);
}
const regenerating={...foe,status:{regen}};
for(const [hitOutcome,poisonOutcome,hasRegen] of [['hit','landed',false],['hit','resisted',true],['miss','landed',true]]){
 const {result}=run(irvine,'Dark Shot',hitOutcome,{statusOutcomes:{'b1:sleep':'resisted','b1:poison':poisonOutcome}},regenerating);
 const status=result.changes.find(x=>x.key==='b1')?.patch.status??regenerating.status;
 assert.equal(Boolean(status.regen),hasRegen);
 assert.equal(Boolean(status.poison),!hasRegen);
}
assert.equal(regenerating.status.regen,regen,'the preview input is immutable');
const missed=run(irvine,'Dark Shot','miss',{'b1:sleep':'landed','b1:poison':'landed'});
assert.equal(missed.result.changes.find(x=>x.key==='b1'),undefined);
console.log('Dark Shot: Sleep and Poison resolve independently after a hit, and neither applies on a miss.');

const milana=await find('UN_LW_P_MLNA_02');
for(const outcome of ['hit','miss']){
 const {move,result}=run(milana,'Impulse',outcome);
 assert.ok(move.battle.effectsFullyModeled,'the flat self-recovery clause is the entire rider');
 assert.equal(move.battle.casterResourcesOnResolve[0].amount,10);
 assert.equal(result.changes.find(x=>x.key==='a1').patch.ap,Math.min(100,100-move.battle.ap+10));
}
const estinien=await find('UN_FF14_P_ESTN');
const aim=estinien.mapMoves.find(m=>m.name==='Jet-Black Dragonfire Dive');
assert.ok(aim?.battle.postHitPowerDebuffs?.some(row=>row.key==='unit-pen'));
const hitPen=run(estinien,'Jet-Black Dragonfire Dive','hit',{statusOutcomes:{'b1:immobilize':'resisted'}});
const weakened=hitPen.result.changes.find(x=>x.key==='b1').patch.status['map-stat:unit-pen:down'];
assert.deepEqual([weakened.delta,weakened.turns],[-30,3]);
const changed=effectiveReport({...foe,status:{'map-stat:unit-pen:down':weakened},report:{...foe.report,stats:{...foe.report.stats,'unit-pen':60}}});
assert.equal(changed.stats['unit-pen'],30);
assert.equal(run(estinien,'Jet-Black Dragonfire Dive','miss').result.changes.find(x=>x.key==='b1'),undefined);
console.log('Impulse restores 10 AP once after payment even on a miss; Jet-Black Dragonfire Dive lowers live Unit penetration by 30 for three turns only on hit.');
