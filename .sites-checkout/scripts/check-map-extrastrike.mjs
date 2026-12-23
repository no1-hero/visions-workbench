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
const {resolveMapAction,previewMapAction,resolvePendingMapCast,effectiveReport}=await import(url((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
 .replace("'./battle-calculators.js'",JSON.stringify(healing)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const {createTurnState,applyActionResult,finishFacing,advanceBattle}=await import(url((await asset(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1]))
 .replace("'./turn-calculator.js'",JSON.stringify(turns))));
const report=async id=>(await (await get('/party-formation?'+new URLSearchParams({unit:id,mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;
const [fang,celes]=await Promise.all(['UN_FF13_P_FANG','UN_FF6_P_CLES'].map(report));
const highwind=fang.mapMoves.find(m=>m.id==='SK_LB_FF13_FANG');
assert.ok(highwind, 'Highwind is available');
const child=highwind.battle.sequence[0];
assert.equal(child.executable,true);
assert.deepEqual(child.targeting.area,{shape:1,radius:2,height:1});
assert.equal(child.plan.confirmedPrimaryDamagePercent,40);
assert.equal(child.plan.sourceRef,'SKE_LB_FF13_FANG_1');
assert.equal(highwind.battle.effectsFullyModeled,false,'unverified protection remains partial');
const tiles=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:i===2*7+3?2:0}));
const chain={type:{key:'api',hits:3},element:{key:'eth',hits:2}};
const body=(key,side,x,y,r=celes,more={})=>({key,side,x,y,hp:8000,maxHp:8000,ap:100,maxAp:100,tp:100,maxTp:100,
 agi:60,move:3,jump:2,ct:60,facing:'east',report:{...r,moves:r.mapMoves},...more});
const buildState=(guard={},primaryGuard={})=>({...createTurnState({terrain:tiles,units:[
 body('fang','a',1,3,fang),body('primary','b',3,3,celes,primaryGuard),body('friend','a',2,3),
 body('other','b',3,4,celes,{chains:chain,...guard,report:{...celes,stats:{...celes.stats,'physical-dr':25},moves:celes.mapMoves}}),
 body('high','b',3,2),body('outside','b',6,3)
]}),phase:'action',activeKey:'fang',turnStartCt:100});
const aim={moveId:highwind.id,targetKey:'primary',hitOutcome:'hit'};
const run=(state=buildState(),action=aim)=>{
 const result=resolveMapAction(state,action);
 assert.ok(result.used,result.error);
 return [applyActionResult(state,result),result];
};
const [post,result]=run();
const main=result.outcomes.find(o=>o.key==='primary'&&o.hit);
assert.ok(main.damage>0);
const splash=result.outcomes.filter(o=>o.additionalHit);
assert.deepEqual(splash.map(o=>o.key).sort(),['fang','friend','other']);
assert.ok(splash.every(o=>o.damage===Math.floor(main.damage*0.40)),'damage reduction on the other unit does not apply again');
assert.deepEqual(post.units.find(x=>x.key==='other').chains,chain);
assert.equal(post.units[0].ap,57);
assert.equal(post.units[0].uses[highwind.id],1);
assert.equal(result.sequenceCast,undefined);
const miss=run(buildState(),{...aim,hitOutcome:'miss'})[1];
assert.ok(!miss.outcomes.some(o=>o.additionalHit));
assert.equal(resolveMapAction(buildState(),{...aim,targetKey:'high'}).used,false);
const physicalBarrier={hits:1,reduction:50,scope:'physical'};
const [shielded,physical]=run(buildState({status:{barrier:physicalBarrier}}));
assert.equal(physical.outcomes.find(o=>o.key==='other'&&o.additionalHit).damage,Math.floor(main.damage*0.40));
assert.deepEqual(shielded.units.find(x=>x.key==='other').status.barrier,physicalBarrier,'fixed splash does not consume a physical barrier charge');

const other=state=>state.units.find(x=>x.key==='other');
const extra=result=>result.outcomes.find(o=>o.key==='other'&&o.additionalHit);
const dealt=Math.floor(main.damage*0.40);
const allBarrier={hits:1,reduction:50,scope:'all'};
const [allShielded,all]=run(buildState({status:{barrier:allBarrier}}));
assert.equal(extra(all).damage,dealt);
assert.deepEqual(other(allShielded).status.barrier,allBarrier,'all-scope hit-count barrier bypassed without spending a charge');
const capacity={scope:'all',capacity:500};
const [pooled,poolResult]=run(buildState({status:{barrier:capacity}}));
assert.equal(extra(poolResult).damage,Math.max(0,dealt-500));
assert.equal(other(pooled).status.barrier?.capacity??0,Math.max(0,500-dealt));
const [fullyShielded,fully]=run(buildState({status:{barrier:{scope:'all',capacity:dealt+200}}}));
assert.equal(extra(fully).damage,0);
assert.equal(other(fullyShielded).status.barrier.capacity,200);
assert.equal(other(fullyShielded).hp,8000);
const [,absorbedPrimary]=run(buildState({},{status:{barrier:{scope:'all',capacity:99999}}}));
assert.ok(!absorbedPrimary.outcomes.some(o=>o.additionalHit),'no splash when primary does zero HP damage');
const [primaryKo,overkill]=run(buildState({},{hp:500}));
assert.equal(primaryKo.units.find(x=>x.key==='primary').hp,0);
assert.equal(extra(overkill).damage,dealt,'use full damage despite the 500 HP on the original target');
const status={
 'map-post-event:low':{event:'low-hp',threshold:100,source:'Fixture threshold',damageOnly:true,side:'self',
  mutations:[{kind:'ct',value:20}]},
};
for(const key of ['sleep','charm','confusion']){
 const [after,hit]=run(buildState({status:{...status,[key]:3}}));
 assert.equal(other(after).damageInstancesTaken,0);
 assert.equal(other(after).status[key],3,key+' stays active after fixed splash');
 assert.ok(other(after).status['map-post-event:low'],'primary-hit threshold listener stays armed');
 assert.equal(other(after).ct,60);
 assert.equal(extra(hit).damage,dealt);
}
const courage={source:'Test Courage',oncePerBattleKey:'trial'};
const [survived,courageHit]=run(buildState({hp:100,status:{courage}}));
assert.equal(extra(courageHit).survival,'courage');
assert.equal(other(survived).hp,1);
assert.equal(other(survived).survivalUses.trial,true);
assert.ok(!other(survived).status.courage);
const koListener={event:'ko',source:'Fixture KO',side:'ally',mutations:[{kind:'ct',value:20}]};
const [knocked]=run(buildState({hp:100,status:{'map-post-event:ko':koListener}}));
assert.equal(other(knocked).hp,0);
assert.equal(knocked.units.find(x=>x.key==='high').ct,80,'ordinary KO event fires once');
const [raised,raiseHit]=run(buildState({hp:100,status:{reraise:{rate:30},sleep:3,'map-post-event:ko':koListener}}));
assert.equal(extra(raiseHit).survival,'reraise');
assert.equal(other(raised).hp,2400);
assert.ok(!other(raised).status.reraise&&!other(raised).status.sleep);
assert.equal(raised.units.find(x=>x.key==='high').ct,80,'KO event is preserved through immediate Reraise');
const [,guarded]=run(buildState({hp:100,status:{courage,reraise:{rate:30}}}));
assert.ok(!extra(guarded));
assert.ok(guarded.log.some(l=>l.includes('overlapping Courage and Reraise')));
console.log('Highwind: archive footprint, full overkill basis, capacity depletion, no hit charges/listeners, and isolated Courage/Reraise/KO.');
