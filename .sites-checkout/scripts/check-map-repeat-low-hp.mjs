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
const {resolveMapAction,previewMapAction}=await import(url((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
 .replace("'./battle-calculators.js'",JSON.stringify(healing)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const {createTurnState,applyActionResult,finishFacing,advanceBattle}=await import(url((await asset(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1]))
 .replace("'./turn-calculator.js'",JSON.stringify(turns))));
const root='/party-formation?mode=4&view=damage-inputs&battle=map';
async function report(query){
 const v=(await (await get(root+query)).json()).attacker;
 return {...v,moves:v.mapMoves};
}
const [zazan,plain,zEnemy]=await Promise.all([
 report('&unit=UN_LW_P_ZZAN_01&support1=SK_LW_ZZAN_P_2B'),
 report('&unit=UN_LW_P_ZZAN_01'),report('&unit=UN_FF10_P_ARON')
]);
const keyHeal='map-repeat-low-hp:SK_LW_ZZAN_P_2B_AD2';
const keyCourage='map-repeat-low-hp:SK_LW_ZZAN_P_2B_AD1';
assert.deepEqual(zazan.battle.openingDamageTriggers?.map(x=>[x.threshold,x.charges,x.payload.kind,x.payload.amount]),[[30,3,'courage',undefined],[30,3,'heal-percent',70]]);
assert.equal(plain.battle.openingDamageTriggers,undefined);
const terrain=Array.from({length:16},(_,i)=>({x:i%4,y:Math.floor(i/4),z:0}));
const unit=(report,key,side,x,hp,maxHp,status={})=>({report,key,side,x,y:1,hp,maxHp,ap:30,maxAp:100,tp:100,maxTp:100,
 ct:100,agi:80,move:3,jump:1,facing:'east',status});
const attack=zEnemy.moves.find(m=>m.battle.normal);
assert.ok(attack);
const command={moveId:attack.id,targetKey:'zazan',hitOutcome:'hit',criticalOutcome:'normal'};
const setup=(hp,maxHp,status={},enemy=zEnemy)=>createTurnState({terrain,units:[unit(enemy,'attacker','a',1,maxHp,maxHp),unit(zazan,'zazan','b',2,hp,maxHp,status)]});
const act=(state,key='attacker')=>({...state,phase:'action',activeKey:key,acted:false,turnStartCt:100});
const own=(state,key='zazan')=>state.units.find(u=>u.key===key);
function apply(state,cmd=command,key='attacker'){
 const s=act(state,key), r=resolveMapAction(s,cmd);
 assert.equal(r.used,true,r.error??r.log.join(' '));
 return {state:applyActionResult(s,r),r};
}
const sample=apply(setup(100000,100000));
const dmg=sample.r.outcomes.find(x=>x.key==='zazan'&&x.hit).damage;
assert.ok(dmg>0);
const big=Math.max(1000,dmg*20),limit=Math.floor(big*0.3);
const at=setup(limit+dmg,big);
const missed=apply(at,{...command,hitOutcome:'miss'}).state;
assert.equal(own(missed).status[keyHeal].remaining,3);
assert.equal(own(missed).hp,limit+dmg);
const tooHigh=apply(setup(limit+dmg+1,big)).state;
assert.equal(own(tooHigh).status[keyHeal].remaining,3);
const exact=apply(at).state;
assert.equal(own(exact).hp,limit+Math.floor(big*0.7));
assert.equal(own(exact).status[keyHeal].remaining,2);
assert.equal(own(exact).status[keyCourage].remaining,2);
assert.ok(own(exact).status.courage);
const multi={...attack,hits:3,hitRate:100/3,battle:{...attack.battle,equalHitSharesVerified:true}};
const multiEnemy={...zEnemy,moves:[multi]};
let repeated=setup(limit,big,{curse:{turns:3}},multiEnemy);
for(let i=1;i<=3;i++){
 const step=apply(repeated);
 assert.equal(own(step.state).status[keyHeal]?.remaining,i===3?undefined:3-i);
 assert.equal(own(step.state).status[keyCourage]?.remaining,i===3?undefined:3-i);
 assert.equal(own(step.state).damageInstancesTaken,i);
 assert.ok(own(step.state).hp<own(repeated).hp);
 repeated=step.state;
}
assert.equal(own(apply(repeated).state).status[keyHeal],undefined);
const dot=setup(limit,big,{poison:{turns:3,potency:10}});
const afterPoison=finishFacing({...act(dot,'zazan'),phase:'facing'},'east');
assert.equal(own(afterPoison).status[keyHeal].remaining,3);
assert.ok(own(afterPoison).hp<limit);
console.log('Zazan: selected passive only; threshold includes exactly 30%; miss/Poison spend nothing; multi-hit spends one charge per damage instance, and later hits can trigger without re-crossing.');
const leela=await report('&unit=UN_LW_P_RYER_02');
const leelaMove=leela.moves.find(m=>m.id==='SK_LW_EC_RYER_C_01C');
assert.ok(leelaMove);

const leelaBoard={...createTurnState({terrain,units:[
 unit(leela,'leela','b',2,1000,1000),unit(zEnemy,'attacker','a',1,1000,1000)
]}),activeKey:'leela',phase:'action',turnStartCt:100};
const leelaResult=resolveMapAction(leelaBoard,{moveId:leelaMove.id,targetKey:'leela'});
assert.equal(leelaResult.used,true,leelaResult.error);
const prepared=applyActionResult(leelaBoard,leelaResult);
assert.equal(own(prepared,'leela').ap,50+(leelaMove.battle.baseTpAp??0));
for(const [id,kind,value] of [['B','heal-percent',50],['C','courage',undefined]]){
 const listener=own(prepared,'leela').status['map-repeat-low-hp:SK_LW_RYER_S_2B_'+id];
 assert.deepEqual([listener?.threshold,listener?.remaining,listener?.payload?.kind,listener?.payload?.amount],[20,3,kind,value]);
}
console.log('Little Leela: the cast arms both three-charge listeners on its caster, and its AP restoration executes.');
const lameiga=await report('&unit=UN_LW_P_LMIG');
const stance=lameiga.moves.find(m=>m.id==='SK_LW_EC_BEA_C_03C_B');
assert.ok(stance);
const lb={...createTurnState({terrain,units:[
 unit(lameiga,'lameiga','b',2,1000,1000),unit(zEnemy,'attacker','a',1,1000,1000)
]}),activeKey:'lameiga',phase:'action',turnStartCt:100};
const lbResult=resolveMapAction(lb,{moveId:stance.id,targetKey:'lameiga'});
assert.equal(lbResult.used,true,lbResult.error);
const listener=own(applyActionResult(lb,lbResult),'lameiga').status['map-repeat-low-hp:SK_LW_BEA_S_2_INIT_LMIG_AD'];
assert.deepEqual([listener?.threshold,listener?.remaining,listener?.payload?.kind,listener?.payload?.amount],[50,3,'ap',15]);
console.log('Steelpaw Stance: the active cast installs three AP restoration charges.');
const normalAsAttack={...attack,battle:{...attack.battle,normal:false,unlimited:true}};
const withFollow=setup(limit,big,{curse:{turns:3}},{...zEnemy,moves:[normalAsAttack]});
withFollow.units[0].status['map-follow-up:personal']={lane:'personal',turns:3,command:attack};
const followed=apply(withFollow);
assert.equal(followed.r.outcomes.filter(row=>row.key==='zazan'&&row.followUp).length,1);
assert.equal(own(followed.state).status[keyHeal].remaining,1);
assert.equal(own(followed.state).damageInstancesTaken,2);
console.log('An ordinary attack followed by a separate follow-up spends two charges, not one.');
const larmed=own(applyActionResult(lb,lbResult),'lameiga');
const lcase=createTurnState({terrain,units:[unit(zEnemy,'attacker','a',1,100000,100000),
 {...larmed,hp:40000,maxHp:100000,ap:94}]});
const hitStance=apply(lcase,{moveId:attack.id,targetKey:'lameiga',hitOutcome:'hit',criticalOutcome:'normal'});
assert.equal(own(hitStance.state,'lameiga').ap,100);
assert.equal(own(hitStance.state,'lameiga').status['map-repeat-low-hp:SK_LW_BEA_S_2_INIT_LMIG_AD'].remaining,2);
console.log('A qualifying hit restores only the missing AP and spends one charge.');
