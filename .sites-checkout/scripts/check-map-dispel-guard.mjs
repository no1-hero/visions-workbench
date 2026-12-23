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
const {resolveMapAction,previewMapAction,resolvePendingMapCast}=await import(url((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
 .replace("'./battle-calculators.js'",JSON.stringify(healing)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const {createTurnState,applyActionResult,finishFacing,beginMapCast}=await import(url((await asset(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1]))
 .replace("'./turn-calculator.js'",JSON.stringify(turns))));
const root='/party-formation?mode=4&view=damage-inputs&battle=map';
async function report(query){
 const v=(await (await get(root+query)).json()).attacker;
 return {...v,moves:v.mapMoves};
}
const [lameiga,attackReport]=await Promise.all([report('&unit=UN_LW_P_LMIG'),report('&unit=UN_FF10_P_ARON')]);
const stance=lameiga.moves.find(m=>m.id==='SK_LW_EC_BEA_C_03C_B');
assert.ok(stance);
const attack=attackReport.moves.find(m=>m.battle.normal);
const terrain=Array.from({length:16},(_,i)=>({x:i%4,y:Math.floor(i/4),z:0}));
const unit=(report,key,side,x,status={})=>({report,key,side,x,y:1,hp:50000,maxHp:50000,ap:80,maxAp:100,tp:100,maxTp:100,
 ct:100,agi:80,move:3,jump:1,facing:'east',status});
const act=(state,key)=>({...state,phase:'action',activeKey:key,acted:false,turnStartCt:100});
const resolve=(state,key,cmd)=>{
 const s=act(state,key), out=resolveMapAction(s,cmd);
 assert.ok(out.used,out.error);
 return {state:applyActionResult(s,out),out};
};
const removal=(effect,timing)=>({operation:'remove',effect,timing});
const testAttack=(id,removals,extra={})=>({...attack,id,guaranteedHit:false,removals,battle:{
 ...attack.battle,normal:false,unlimited:true,...extra}});
const before=testAttack('before',[removal('dispel','before'),removal('dispel','before'),removal('protect','before')]);
const after=testAttack('after',[removal('dispel','after')]);
const critical=testAttack('crit',[],{criticalRemovalRules:['dispel']});
const plain=testAttack('plain',[]);
const ordinary={haste:{turns:3}, protect:{turns:3,rate:20},'map-stat:def':{delta:10,turns:3},
 'map-boost:magic-boost:test':{delta:20,turns:3}};
const setup=(status=ordinary)=>createTurnState({terrain,units:[
 unit(lameiga,'lameiga','a',1,status),unit({...attackReport,moves:[before,after,critical,plain]},'enemy','b',2)
]});
const own=state=>state.units.find(x=>x.key==='lameiga');
const cast=resolve(setup(),'lameiga',{moveId:stance.id,targetKey:'lameiga'});
assert.equal(own(cast.state).status.dispelGuard?.charges,2,'real archive grant is caster-only');
assert.equal(cast.state.units[1].status.dispelGuard?.charges,undefined);
assert.equal(own(cast.state).tp,100-stance.battle.tp);
assert.equal(resolveMapAction(act(setup(),'lameiga'),{moveId:stance.id,targetKey:'enemy'}).used,false);
const hit=(state,id,hitOutcome='hit',criticalOutcome='normal')=>
 resolve(state,'enemy',{moveId:id,targetKey:'lameiga',hitOutcome,criticalOutcome});
const retained=own(hit(cast.state,plain.id).state);
assert.equal(retained.status.dispelGuard?.charges,2);
assert.ok(retained.hp<50000,'guard does not block damage');
const pre=hit(cast.state,before.id,'miss');
assert.equal(own(pre.state).status.dispelGuard?.charges,1,'same-phase duplicate dispel references cost one');
assert.ok(own(pre.state).status.haste);
assert.equal(Boolean(own(pre.state).status.protect),false,'explicit Protect removal still executes');
assert.equal(own(pre.state).hp,50000,'before-phase removal still fires on a miss, with no damage');
assert.equal(own(hit(pre.state,after.id,'miss').state).status.dispelGuard?.charges,1,'after-phase dispel does not fire on a miss');
const spent=hit(pre.state,after.id);
assert.equal(own(spent.state).status.dispelGuard?.charges,undefined);
assert.ok(own(spent.state).status.haste);
assert.ok(own(spent.state).status['map-stat:def']);
const removed=own(hit(spent.state,after.id).state).status;
assert.ok(!removed.haste);
assert.ok(!removed['map-stat:def']);
assert.ok(removed['map-boost:magic-boost:test']);
const noCrit=hit(pre.state,critical.id);
assert.equal(own(noCrit.state).status.dispelGuard?.charges,1);
assert.ok(own(noCrit.state).status.haste);
const crit=hit(pre.state,critical.id,'critical');
assert.equal(own(crit.state).status.dispelGuard?.charges,undefined);
assert.ok(own(crit.state).status.haste);
const empty=own(hit(setup({dispelGuard:{charges:1}}),after.id).state);
assert.equal(empty.status.dispelGuard?.charges,undefined,'attempt semantics match Damage Calculator even without an eligible buff');
let elapsed=cast.state;
for(let i=0;i<6;i++)elapsed=finishFacing({...act(elapsed,'lameiga'),phase:'facing',statusTouched:[]},'east');
assert.equal(own(elapsed).status.dispelGuard?.charges,2,'does not expire on turns');
const fresh=resolve(pre.state,'lameiga',{moveId:stance.id,targetKey:'lameiga'});
assert.equal(own(fresh.state).status.dispelGuard?.charges,2,'reapplied granted charge pool does not add to current pool');
const nearKo=setup({dispelGuard:{charges:2},reraise:{rate:20}});
own(nearKo).hp=1;
const revived=own(hit(nearKo,plain.id).state);
assert.equal(revived.hp,10000);
assert.equal(revived.status.dispelGuard?.charges,undefined);
console.log('Dispel guard: real grant, targeting and cost; ordinary, named, before/after, miss and critical removal; no turn expiry, nonstacking refresh and KO through Reraise.');
const exia=await report('&unit=UN_LW_P_EXIA');
const future=exia.moves.find(m=>m.id==='SK_LB_LW_EXIA_B');
assert.equal(future.name,'The Future God Envisions');
const supportBoard=createTurnState({terrain,units:[
 unit(exia,'exia','a',1),unit(lameiga,'ally','a',2),unit(attackReport,'enemy','b',3)
]});
const exiaCast=resolve(supportBoard,'exia',{moveId:future.id,targetKey:'exia'});
assert.equal(exiaCast.state.units.find(x=>x.key==='ally').status.dispelGuard?.charges,1);
assert.equal(exiaCast.state.units.find(x=>x.key==='enemy').status.dispelGuard,undefined);
const direct={...after,id:'direct',name:'Direct Dispel fixture',battle:{kind:'buff',targetSide:'enemy',cast:'instant',
 ap:0,tp:0,uses:5,effectsFullyModeled:true,effectsPlan:[{op:'clear-buff-layer',layer:'dispel',recipient:'affected',timing:'on-resolve'}]}};
const directBoard=setup({...ordinary,dispelGuard:{charges:1}});
directBoard.units[1].report={...attackReport,moves:[direct]};
const defended=own(hit(directBoard,direct.id).state);
assert.equal(defended.status.dispelGuard,undefined);
assert.ok(defended.status.haste);
assert.equal(defended.hp,50000);
console.log('Exia: one charge on an affected ally, not an enemy; support-form Remove All Buffs spends a charge without dealing damage.');
const grace=await report('&unit=UN_LW_P_PRAY');
const curaga=grace.moves.find(m=>m.id==='SK_LW_EC_WHM_C_05C');
assert.ok(curaga.battle.effectsFullyModeled);
const preCast=act(createTurnState({terrain,units:[
 unit(grace,'grace','a',0),{...unit(lameiga,'ally','a',2),hp:1000},unit(attackReport,'enemy','b',3)
]}),'grace');
const queued=resolveMapAction(preCast,{moveId:curaga.id,targetKey:'ally'});
assert.equal(queued.used,true,queued.error);
assert.deepEqual(queued.changes,[{key:'grace',patch:{tp:100-34,uses:{[curaga.id]:1}}}]);
const pending=beginMapCast(preCast,queued), castRecord=pending.casting[0];
const ready={...pending,phase:'cast',activeCastId:castRecord.id,tick:castRecord.dueTick};
const curagaRelease=resolvePendingMapCast(ready,castRecord);
assert.equal(curagaRelease.used,true,curagaRelease.error);
const restored=curagaRelease.changes.find(row=>row.key==='ally').patch;
assert.ok(restored.hp>1000);
assert.equal(restored.status.dispelGuard.charges,1);
assert.deepEqual([restored.status['map-stat:aar'].delta,restored.status['map-stat:aar'].turns],[15,3]);
assert.deepEqual([restored.status['map-stat:all-attack-res'].delta,restored.status['map-stat:all-attack-res'].turns],[50,3]);
assert.ok(!curagaRelease.changes.some(row=>row.key==='enemy'||row.key==='grace'&&('tp' in row.patch||'uses' in row.patch)));
console.log('Grace: Curaga [Perseverant] reserves once, then heals and applies all three riders to affected allies.');
