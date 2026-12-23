import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const mod=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const worker=(await import(mod(await readFile('dist/server/index.js')))).default;
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
async function get(path){
  const r=await worker.fetch(new Request('https://workshop.test'+path),{DB});
  assert.equal(r.status,200,path);
  return r;
}
const asset=async path=>(await get('/'+path)).text();
const build=await readFile('worker/build.mjs','utf8');
const calc=mod(await asset('damage-calc.map-parity-v4.js'));
const inputs=mod(await asset('calculator-inputs.js'));
const hp=mod((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(inputs)));
const {resolveMapAction,previewMapAction}=await import(mod((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
  .replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const turns=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(inputs)));
const {applyActionResult,finishFacing}=await import(mod((await asset(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1]))
 .replace("'./turn-calculator.js'",JSON.stringify(turns))));
const find=async (unit,subjob='')=>(await(await get('/party-formation?'+new URLSearchParams({unit,subjob,mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;


const terrain=Array.from({length:36},(_,i)=>({x:i%6,y:Math.floor(i/6),z:0}));
const strike={id:'strike',name:'Strike',mode:'physical',formulaKnown:true,baseStat:'atk',weights:[0,0,0],hits:1,
 attackType:1,element:0,modifier:100,size:'unit',battle:{kind:'damage',targetSide:'enemy',cast:'instant',ap:0,tp:0,uses:2},
 targeting:{range:{shape:1,minimum:1,radius:3,height:1}}};
const unit=(key,side,x,y)=>({key,side,x,y,z:0,hp:1000,maxHp:1000,ap:100,maxAp:100,tp:100,maxTp:100,
 ct:100,agi:100,move:3,jump:2,turns:0,status:{},facing:'east',
 report:{stats:{atk:100,mag:100,brv:50,fai:50,def:0,mnd:0},moves:[strike]}});
const ally=unit('a2','a',1,2), far=unit('a3','a',5,5), enemy=unit('b1','b',2,2);
const stage=(units,key='a1')=>({terrain,sides:['a','b'],activeKey:key,phase:'action',units,log:[],casting:[],statusTouched:[]});
const getUnit=(r,k)=>r.find(u=>u.key===k);
async function castGrant(unitId,moveId){
 const source=await find(unitId), move=source.mapMoves.find(x=>x.id===moveId);
 assert.ok(move?.battle,[unitId,moveId]);
 assert.doesNotMatch((move.battle.unmodeledEffects??[]).join(' '),/Critical resource recovery on multi-hit/);
 const caster={...unit('a1','a',1,1),report:{...source,moves:source.mapMoves}};
 const state=stage([caster,ally,far,enemy]);
 const resolved=resolveMapAction(state,{moveId,targetKey:'a1'});
 assert.ok(resolved.used,resolved.error);
 const next=applyActionResult(state,resolved);
 assert.equal(getUnit(next.units,'a1').tp,state.units[0].tp-move.battle.tp);
 assert.equal(getUnit(next.units,'a1').uses[moveId],1);
 return {move,units:next.units};
}
const cloud=await castGrant('UN_FF7_P_CLUD','SK_FF7_CLUD_M_3');
const apKey='map-critical-resource:BUFF_FF7_CLUD_M_3_2B';
const apHolder=getUnit(cloud.units,ally.key);
assert.equal(apHolder.status[apKey]?.turns,3);
assert.equal(getUnit(cloud.units,far.key).status[apKey],undefined);
assert.equal(getUnit(cloud.units,enemy.key).status[apKey],undefined);
const violet=await castGrant('UN_PRS5_P_VOLT','SK_PRS5_VOLT_M_3');
const ctKey='map-critical-resource:BUFF_PRS5_VOLT_M_3_T_B';
const ctHolder=getUnit(violet.units,ally.key);
assert.equal(ctHolder.status[ctKey]?.turns,3);
const paid={...strike,battle:{...strike.battle,ap:5,manualCritical:true}};
const combat=(unit,resources={},move=paid)=>({...unit,...resources,report:{...ally.report,criticalDamage:{effective:25},moves:[move]}});
const act=(holder,outcome,defender=enemy,moveId='strike')=>{
 const state={...stage([holder,defender,far],holder.key),turnStartCt:holder.ct};
 const result=resolveMapAction(state,{moveId,targetKey:defender.key,hitOutcome:outcome});
 assert.ok(result.used,result.error);
 return {state:applyActionResult(state,result),result};
};
const attacker=combat(apHolder,{ap:90});
const prepared=stage([attacker,enemy,far],attacker.key);
previewMapAction(prepared,{moveId:'strike',targetKey:enemy.key});
assert.equal(attacker.ap,90,'forecast is read-only');
const findHolder=r=>getUnit(r.state.units,attacker.key);
assert.equal(findHolder(act(attacker,'critical')).ap,95);
assert.equal(findHolder(act(attacker,'hit')).ap,85);
assert.equal(findHolder(act(attacker,'miss')).ap,85);
assert.equal(findHolder(act({...attacker,ap:99},'critical')).ap,100);
assert.equal(findHolder(act({...attacker,status:{}},'critical')).ap,85);
assert.equal(findHolder(act(attacker,'critical',{...enemy,hp:1})).ap,95);
assert.equal(findHolder(act({...attacker,status:{...attacker.status,test:true}},'critical')).uses.strike,1);
const invalid=resolveMapAction(stage([attacker,{...enemy,x:5,y:5}],attacker.key),{moveId:'strike',targetKey:enemy.key,hitOutcome:'critical'});
assert.equal(invalid.used,false);
assert.equal(attacker.ap,90);
const ctAttacker=combat(ctHolder,{ap:90});
const ctResult=act(ctAttacker,'critical');
assert.equal(findHolder(ctResult).ct,115);
assert.equal(getUnit(finishFacing(ctResult.state,'east').units,attacker.key).ct,35);
const followUp={...paid,id:'fua-test',name:'Follow-up',battle:{...paid.battle,ignoresChains:true}};
const withFollowUp={...ctAttacker,status:{...ctAttacker.status,'map-follow-up:personal':{lane:'personal',turns:2,command:followUp}}};
const follows=act(withFollowUp,'critical');
assert.equal(follows.result.outcomes.filter(x=>x.followUp).length,1);
assert.equal(findHolder(follows).ct,115,'the follow-up does not re-trigger the primary attack’s CT gain');
const followsNormal=act(withFollowUp,'hit');
assert.equal(followsNormal.result.outcomes.filter(x=>x.followUp).length,1);
assert.equal(findHolder(followsNormal).ct,100);
const expired=act({...ctAttacker,status:{[ctKey]:{...ctHolder.status[ctKey],turns:1}}},'critical');
const aged=getUnit(finishFacing(expired.state,'east').units,attacker.key);
assert.equal(aged.status[ctKey],undefined);
assert.equal(findHolder(act({...aged,ct:100,uses:{}},'critical')).ct,100);
const both={...ctAttacker,status:{...ctAttacker.status,...apHolder.status}};
assert.equal(findHolder(act(both,'critical')).ct,115);
assert.equal(findHolder(act(both,'critical')).ap,95);
const blockedCt={...both,status:{...both.status,haste:{turns:2},'map-ct-up-block:fixture':{requiresStatus:'haste'}}};
assert.equal(findHolder(act(blockedCt,'critical')).ct,100);
assert.equal(findHolder(act(blockedCt,'critical')).ap,95,'blocking CT does not block AP');
const dispel={...paid,battle:{...paid.battle,typedAttackRemovals:[{operation:'remove',effect:'attack-grants',timing:'before'}]}};
const result=act(combat(enemy,{},dispel),'hit',both);
assert.equal(getUnit(result.state.units,both.key).status[apKey],undefined);
assert.equal(getUnit(result.state.units,both.key).status[ctKey],undefined);
const area={...paid,size:'area',targeting:{...paid.targeting,area:{shape:1,radius:1,height:1}}};
const adjacent={...enemy,key:'b2',x:3};
const spread=combat(apHolder,{ap:90},area);
const areaBoard=stage([spread,enemy,adjacent],spread.key);
const areaCrit=resolveMapAction(areaBoard,{moveId:'strike',targetKey:enemy.key,hitOutcomes:{[enemy.key]:'critical',[adjacent.key]:'critical'}});
assert.ok(areaCrit.used,areaCrit.error);
assert.equal(areaCrit.outcomes.filter(outcome=>outcome.critical).length,2);
assert.equal(getUnit(applyActionResult(areaBoard,areaCrit).units,spread.key).ap,95,'two simultaneous criticals pay AP once');
const mixedArea=resolveMapAction(areaBoard,{moveId:'strike',targetKey:enemy.key,hitOutcomes:{[enemy.key]:'hit',[adjacent.key]:'critical'}});
assert.ok(mixedArea.used,mixedArea.error);
assert.equal(getUnit(applyActionResult(areaBoard,mixedArea).units,spread.key).ap,95,'the first critical need not be the first target');
const ctSpread=combat(ctHolder,{ap:90},area);
const ctBoard=stage([ctSpread,enemy,adjacent],ctSpread.key);
const twoCt=resolveMapAction(ctBoard,{moveId:'strike',targetKey:enemy.key,hitOutcomes:{[enemy.key]:'critical',[adjacent.key]:'critical'}});
assert.ok(twoCt.used,twoCt.error);
assert.equal(getUnit(applyActionResult(ctBoard,twoCt).units,ctSpread.key).ct,115,'two simultaneous criticals pay CT once');

const overlapping={...both,status:{...both.status,
 'map-critical-resource:overlap-ap':{turns:3,pool:'ap',amount:15,source:'Best AP'},
 'map-critical-resource:overlap-ct':{turns:3,pool:'ct',amount:20,source:'Best CT'}}};
assert.equal(findHolder(act(overlapping,'critical')).ap,100);
assert.equal(findHolder(act(overlapping,'critical')).ct,120);
assert.equal(findHolder(act({...overlapping,ap:75},'critical')).ap,85,'use +15 rather than stack +10 and +15');
assert.equal(findHolder(act(overlapping,'hit')).ct,100);
const usingGrant={...paid,battle:{...paid.battle,postEventPlan:[{...cloud.move.battle.postEventPlan?.find(x=>x.linkedId===apKey.split(':')[1]),op:'grant-attack-critical-resource',linkedId:apKey.split(':')[1],turns:3,amount:10,pool:'ap',recipient:'caster',timing:'on-resolve'}]}};
assert.equal(findHolder(act(combat(ally,{ap:90},usingGrant),'critical')).ap,85,'a fresh grant does not trigger retroactively');
assert.equal(findHolder(act(combat(ally,{ap:90},usingGrant),'critical')).status[apKey].turns,3);
const violetReport=await find('UN_PRS5_P_VOLT');
const pose=violetReport.mapMoves.find(move=>move.id==='SK_PRS5_VOLT_S_3');
assert.ok(pose?.battle.manualMultiHitCritical,'Violet’s archived three-hit attack has manual critical positions');
assert.equal(pose.hits,3);
const defender={...enemy,hp:100000,maxHp:100000,report:{...enemy.report,stats:{...enemy.report.stats,'crit-dmg-res':20}}};
const multiHolder={...combat(both,{ap:90},pose),report:{...violetReport,moves:[pose]}};
const multiBoard=stage([multiHolder,defender,far],multiHolder.key);
const command={moveId:pose.id,targetKey:defender.key};
const normal=resolveMapAction(multiBoard,{...command,hitOutcome:'hit'});
const mid=resolveMapAction(multiBoard,{...command,hitOutcome:'critical:2'});
const all=resolveMapAction(multiBoard,{...command,hitOutcome:'critical:1,2,3'});
for(const result of [normal,mid,all])assert.ok(result.used,result.error);
const read=result=>result.outcomes.find(x=>x.key===defender.key&&x.hit);
assert.deepEqual(read(mid).criticalHits,[2]);
assert.equal(read(mid).hits[0],read(normal).hits[0]);
assert.equal(read(mid).hits[1],read(all).hits[1]);
assert.notEqual(read(mid).hits[1],read(normal).hits[1]);
assert.equal(read(mid).hits[2],read(normal).hits[2]);
const prediction=previewMapAction(multiBoard,{...command,hitOutcomes:{[defender.key]:'critical:2'}}).targets[0];
assert.equal(prediction.criticalHitCount,3);
assert.deepEqual(prediction.hits,read(mid).hits);
assert.deepEqual(prediction.calculation.stages.map(steps=>steps.some(stage=>stage.label==='Critical Dmg Res')),[false,true,false]);
const actorAfter=result=>getUnit(applyActionResult(multiBoard,result).units,multiHolder.key);
for(const result of [mid,all]){
 assert.equal(actorAfter(result).ct,115);
 assert.equal(actorAfter(result).ap,Math.min(100,90-pose.battle.ap+10));
}
for(const hitOutcome of ['critical','critical:0','critical:4','critical:2,2','critical:2,']){
 assert.equal(resolveMapAction(multiBoard,{...command,hitOutcome}).used,false,hitOutcome);
}
const fullBarrier={...defender,status:{barrier:{capacity:100000,scope:'all'}}};
const absorbed=resolveMapAction(stage([multiHolder,fullBarrier,far],multiHolder.key),{...command,hitOutcome:'critical:2'});
assert.ok(absorbed.used,absorbed.error);
assert.deepEqual(read(absorbed).hits,[0,0,0]);
assert.equal(actorAfter(absorbed).ct,115,'fully absorbed landed crit still grants CT');
assert.equal(actorAfter(absorbed).ap,Math.min(100,90-pose.battle.ap+10),'fully absorbed landed crit still grants AP');
const absorbedSingle=act(both,'critical',{...enemy,status:{barrier:{capacity:100000,scope:'all'}}});
assert.equal(findHolder(absorbedSingle).ap,95);
assert.equal(findHolder(absorbedSingle).ct,115);
console.log('Verified AP/CT on real Cloud and Violet grants: exact recipients, payment, miss/normal/critical, cap, turn expiry, no duplicate across targets or after a follow-up, no retroactive award, and manual critical positions on Violet’s real three-hit attack.');
