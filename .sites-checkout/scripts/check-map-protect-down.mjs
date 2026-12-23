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
const [ries,snow,jayden]=await Promise.all(['UN_MN03_P_RIES','UN_F13L_P_SNOW','UN_LW_P_JEDN_04'].map(find));
const move=ries.mapMoves.find(v=>v.id==='SK_MN03_RIES_S_4');
assert.equal(move.battle.kind,'buff');assert.equal(move.battle.targetSide,'any');
assert.deepEqual(move.battle.effects.map(({key,amount,turns})=>[key,amount,turns]),[
 ['ewi',-48,3],['physical-taken-up',20,3],['magic-taken-up',20,3]]);
const terrain=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:(i%7===3&&Math.floor(i/7)===3)?2:0}));
const piece=(r,key,side,x,y=2,z=0,mod={})=>({key,side,x,y,z,hp:100000,maxHp:100000,ap:100,maxAp:100,tp:100,maxTp:100,
 ct:100,agi:80,move:3,jump:2,facing:'east',status:{},report:{...r,stats:{...r.stats,'debuff-res':0,'debuff-weakening':0,...mod},moves:r.mapMoves}});
const actor=piece(ries,'a','a',1),ally=piece(ries,'ally','a',2),foe=piece(ries,'foe','b',3,2,0,{'debuff-res':30}),
 outer=piece(ries,'outer','b',4,3),high=piece(ries,'high','b',3,3,2),far=piece(ries,'far','b',6);
const state=(active,units)=>({terrain,units,activeKey:active.key,phase:'action',sides:['a','b'],log:[],casting:[],statusTouched:[]});
const scene=state(actor,[actor,ally,foe,outer,high,far]);
const cmd={moveId:move.id,targetKey:'foe'};
const forecast=previewMapAction(scene,cmd);
assert.deepEqual(forecast.targets.map(r=>r.key).sort(),['ally','foe']);
let rolls=forecast.targets.find(r=>r.key==='foe').statDebuffs;
assert.equal(rolls.length,1); assert.equal(rolls[0].chance,70);
assert.match(rolls[0].name,/Wind Res.*Physical Dmg Taken Up.*Magic Dmg Taken Up/);
const noPick=resolveMapAction(scene,cmd);assert.equal(noPick.used,false);assert.deepEqual(noPick.changes,[]);
const outcome=v=>resolveMapAction(scene,{...cmd,statusOutcomes:{['foe:'+rolls[0].key]:v}});
const landed=outcome('landed'),resisted=outcome('resisted');
assert.ok(landed.used,landed.error);assert.ok(resisted.used,resisted.error);
const patch=(result,key)=>result.changes.find(r=>r.key===key)?.patch;
for(const r of [landed,resisted]){
 assert.equal(patch(r,'a').tp,80);assert.equal(patch(r,'a').uses[move.id],1);
 assert.equal(patch(r,'a').status,undefined);
 assert.equal(patch(r,'ally').status['map-stat:ewi:down'].delta,-48);
}
assert.equal(patch(resisted,'foe'),undefined);
const s=patch(landed,'foe').status;
assert.equal(patch(landed,'foe').hp,undefined);
assert.equal(s['map-stat:physical-taken-up'].delta,20);
assert.equal(s['map-stat:magic-taken-up'].delta,20);
assert.equal(effectiveReport({...foe,status:s}).stats.ewi,foe.report.stats.ewi-48);
for(const key of ['a','high','far']){
 const bad=resolveMapAction(scene,{...cmd,targetKey:key});
 assert.ok(!bad.used,bad.error);assert.deepEqual(bad.changes,[]);
}
const adjacent=previewMapAction(scene,{...cmd,targetKey:'ally'});
assert.deepEqual(adjacent.targets.map(r=>r.key).sort(),['ally','foe']);
const weak=piece(ries,'foe','b',3,2,0,{'debuff-weakening':25});
const held=resolveMapAction(state(actor,[actor,ally,weak]),cmd);
assert.equal(held.used,false);assert.match(held.error,/Weakening/);assert.deepEqual(held.changes,[]);
for(const [r,name] of [[snow,'Brutal Axe'],[jayden,'Bushido: Flame Vein']]){
 const raw=r.mapMoves.find(v=>v.name===name);
 const skill={...raw,battle:{...raw.battle,preHitElementDebuffs:(raw.battle.preHitElementDebuffs??[]).filter(x=>!x.archiveAmount)}};
 const a=piece({...r,mapMoves:[skill]},'attacker','a',2);
 const calc=t=>previewMapAction(state(a,[a,t]),{moveId:skill.id,targetKey:t.key,tile:{x:3,y:2}}).targets[0]?.damage;
 const clean=calc(foe); assert.ok(clean>0,name);
 assert.equal(calc({...foe,status:s}),Math.floor(clean*1.2),name);
}
let advanced=state(foe,[actor,{...foe,status:s}]);
for(let i=0;i<3;i++)advanced=finishFacing({...advanced,activeKey:'foe',phase:'facing',statusTouched:[],turnStartCt:100},'west');
const expired=advanced.units.find(u=>u.key==='foe');
assert.equal(expired.status['map-stat:physical-taken-up'],undefined);
assert.equal(expired.status['map-stat:magic-taken-up'],undefined);
assert.equal(effectiveReport(expired).stats.ewi,foe.report.stats.ewi);
console.log('Protect Down+: shared resistance roll, mixed-team cross, cost, separate damage lanes and recipient-turn expiry verified.');
