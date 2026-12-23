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
const {resolveMapAction,previewMapAction,effectiveReport,prepareMapCast,resolvePendingMapCast}=await import(mod((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
 .replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const find=async(unit,subjob='')=>(await(await get('/party-formation?'+new URLSearchParams({unit,subjob,mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;
const [ignis,noctis,enemy]=await Promise.all([find('UN_FF15_P_IGNS'),find('UN_FF15_P_NCTT'),find('UN_F13L_P_SNOW')]);
const mark=ignis.mapMoves.find(m=>m.name==='Mark');
const power=noctis.mapMoves.find(m=>m.name==='Power of the True King'||m.name==='Power of Kings');
const body=(report,key,side,x,y)=>({key,side,x,y,facing:'east',ap:99,maxAp:100,tp:99,maxTp:100,
 hp:20000,maxHp:21000,status:{},ct:100,report:{...report,moves:report.mapMoves}});
const terrain=Array.from({length:25},(_,i)=>({x:i%5,y:Math.floor(i/5),z:0}));
const a1=body(ignis,'a1','a',0,0), a2=body(noctis,'a2','a',0,1), b1=body(enemy,'b1','b',2,0), b2=body(enemy,'b2','b',2,1);
let state={activeKey:'a1',phase:'action',terrain,units:[a1,a2,b1,b2]};
const apply=(r,activeKey)=>{assert.equal(r.used,true,r.error);
 state={...state,activeKey,units:state.units.map(u=>({...u,...r.changes.find(c=>c.key===u.key)?.patch}))};};
assert.ok(mark?.battle.postEventPlan?.some(op=>op.op==='grant-follow-up'),JSON.stringify(mark?.battle));
assert.ok((power?.battle.effectsPlan??power?.battle.postEventPlan)?.some(op=>op.op==='grant-follow-up'),JSON.stringify(power?.battle));
apply(resolveMapAction(state,{moveId:mark.id,targetKey:'b1',hitOutcome:'hit'}),'a2');
assert.equal(state.units[0].status['map-follow-up:ally'].turns,3);
assert.equal(state.units[2].status['map-stat:type-chain-res:down'].delta,-40);
apply(resolveMapAction(state,{moveId:power.id,targetKey:'a2'}),'a2');
assert.equal(state.units[1].status['map-follow-up:personal'].turns,3);
for(const [index,lane] of [[0,'ally'],[1,'personal']]){
 const payload=state.units[index].status['map-follow-up:'+lane].command;
 assert.deepEqual([payload.attackType,payload.element],[0,0]);
}
const core=noctis.mapMoves.find(m=>m.name==='Warp-Strike'||m.name==='Warp-Strike+');
assert.ok(core?.battle&&!core.battle.unsupported);
const test={...core,id:'fixture:fup-aoe',guaranteedHit:false,targeting:{range:{shape:1,radius:4,height:1},area:{shape:1,radius:1,height:1}},battle:{...core.battle,requiresLineCheck:false,directionalLine:false,throughTarget:false,attackMovement:null,approachAttack:null,move:null,cast:'instant',targetSide:'enemy',affectedSide:'enemy'},size:'area'};
state={...state,units:state.units.map(u=>u.key==='a2'?{...u,report:{...u.report,moves:[test]}}:u)};
const before=state;
const snowGrant=enemy.mapMoves.find(m=>m.name==='Chaos Charge');
const p=resolveMapAction({...before,activeKey:'b1'},{moveId:snowGrant.id,targetKey:'b1'});assert(p.used,p.error);
const listener=p.changes.find(row=>row.key==='b1').patch.status['map-multi-hit-spikes'];
const one={...test,hits:1,hitRate:100};
const defense=(existing=null,useFollowUp=true)=>({...before,units:before.units.filter(u=>u.key!=='a1').map(u=>u.key==='b1'?{...u,status:{'map-multi-hit-spikes':listener,...(existing?{'map-spikes':existing}:{})}}:u.key==='a2'?{...u,status:useFollowUp?u.status:{},report:{...u.report,moves:[one]}}:u)});
const act={moveId:one.id,targetKey:'b1',hitOutcome:'hit',hitOutcomes:{b1:'hit',b2:'miss'}};
const getSnow=r=>r.changes.find(x=>x.key==='b1')?.patch;
const single=resolveMapAction(defense(null,false),act);assert(single.used,single.error);assert.equal(getSnow(single).status?.['map-spikes'],undefined);
const combined=resolveMapAction(defense(),act);assert(combined.used,combined.error);
assert.equal(combined.outcomes.filter(x=>x.key==='b1'&&x.damage>0).length,2);
assert.equal(getSnow(combined).status['map-spikes'].hits,2);
assert.equal(getSnow(combined).status['map-multi-hit-spikes'].remaining,2);
assert.equal(combined.outcomes.some(x=>x.spikeReturn),false,'fresh charges do not affect their triggering sequence');
const old={scope:'all',hits:2,reduction:50,returnRate:60,name:'Spikes',source:'Chaos Charge',sourceKind:'multi-hit-reaction'};
const rearmed=resolveMapAction(defense(old),act);assert(rearmed.used,rearmed.error);
assert.equal(getSnow(rearmed).status['map-spikes'].hits,2);assert.equal(getSnow(rearmed).status['map-multi-hit-spikes'].remaining,2);
assert.equal(rearmed.outcomes.filter(x=>x.spikeReturn).length,2,'old charges reflect on both damage instances');
assert.equal(getSnow(resolveMapAction(defense(),{...act,hitOutcome:'miss',hitOutcomes:{b1:'miss',b2:'miss'}}))?.status?.['map-spikes'],undefined);

const equipped=(await(await get('/party-formation?unit=UN_FF15_P_NCTT&mode=4&view=damage-inputs&battle=map&support1=SK_FF15_NCTT_P_1')).json()).attacker;
assert.equal(noctis.battle.openingMultiHitRecovery,undefined,'unequipped support does not arm');
assert.deepEqual(equipped.battle.openingMultiHitRecovery,{hpPercent:20,ap:20,ct:15,remaining:3,source:'Heir to the Lucian Throne',sourceId:'SK_FF15_NCTT_P_1'});
const enginePath=build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1];
const turn=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const {createTurnState}=await import(mod((await asset(enginePath)).replace("'./turn-calculator.js'",JSON.stringify(turn))));
const noctisDefense={...defense(),units:defense().units.map(u=>({...u,agi:75,move:3,jump:2,...(u.key==='b1'?{report:equipped,ap:10,ct:40,status:{}}:{})}))};
const seeded=createTurnState(noctisDefense);
assert.equal(seeded.units.find(u=>u.key==='b1').status['map-multi-hit-recovery'].remaining,3);
const proc=resolveMapAction({...seeded,phase:'action',activeKey:'a2'},act);assert(proc.used,proc.error);
const without={...seeded,phase:'action',activeKey:'a2',units:seeded.units.map(u=>u.key==='b1'?{...u,status:{}}:u)};
const spent=resolveMapAction(without,act);assert(spent.used,spent.error);
const reward=getSnow(proc),unassisted=getSnow(spent);
assert.equal(reward.hp,unassisted.hp+4200);assert.equal(reward.ap,30);assert.equal(reward.ct,55);
assert.equal(reward.status['map-multi-hit-recovery'].remaining,2);
console.log('Shared damage sequence: native multi-hit and 1+1 follow-up; Snow reflects existing charges only and Noctis gains HP/AP/CT once.');
const miss=resolveMapAction(before,{moveId:test.id,targetKey:'b1',hitOutcome:'miss'});
assert.equal(miss.used,true,miss.error);
assert.equal(miss.outcomes.filter(o=>o.followUp).length,0);
assert.equal(miss.changes.find(c=>c.key==='a1'),undefined);
const hit=resolveMapAction(state,{moveId:test.id,targetKey:'b1',hitOutcomes:{b1:'hit',b2:'hit'},hitOutcome:'hit'});
assert.equal(hit.used,true,hit.error);
assert.deepEqual(hit.outcomes.filter(o=>o.followUp).map(o=>[o.source,o.key]),[['a2','b1'],['a2','b2'],['a1','b1'],['a1','b2']]);
assert.equal(hit.changes.find(c=>c.key==='a1').patch.status['map-follow-up:ally'],undefined);
assert.ok(hit.changes.find(c=>c.key==='a1').patch.hp>20000);
const noFup={...before,units:before.units.map(u=>({...u,status:Object.fromEntries(Object.entries(u.status).filter(([k])=>!k.startsWith('map-follow-up:')))}))};
const baseline=resolveMapAction(noFup,{moveId:test.id,targetKey:'b1',hitOutcome:'hit'});
assert.equal(baseline.used,true,baseline.error);
for(const key of ['b1','b2']){
 assert.deepEqual(hit.changes.find(c=>c.key===key).patch.chains,baseline.changes.find(c=>c.key===key).patch.chains);
 assert.equal(hit.changes.find(c=>c.key===key).patch.damageInstancesTaken,
   baseline.changes.find(c=>c.key===key).patch.damageInstancesTaken+2);
}
console.log('Mark and Power of the True King: linked grants, miss preserves charge, personal before ally, per-hit targets, one ally charge, HP absorb, and chains unchanged.');

const child=before.units.find(u=>u.key==='a2').status['map-follow-up:personal'].command;
assert.equal(child.id,'SK_FF15_NCTT_S_2_AD_B');
assert.ok(child.battle.preHitElementDebuffs.some(r=>r.sourceId==='BUFF_FF15_NCTT_S_2_AD_B'&&r.amount===-20));
const openingStatus='map-stat:uar:down';
const protectedBoard={...before,units:before.units.map(u=>u.side==='b'?{...u,status:{
  ...u.status,'map-stat:debuff-res':{delta:30,turns:3}}}:u)};
const choice={moveId:test.id,targetKey:'b1',hitOutcomes:{b1:'hit',b2:'miss'}};
const pending=resolveMapAction(protectedBoard,choice);
assert.equal(pending.used,false);
assert.deepEqual(pending.changes,[]);
const required=pending.awaitingFollowUpDebuff;
assert.equal(required?.targetKey,'b1');
assert.equal(required.chance,70);
assert.match(required.key,/follow-up:a2:personal:SK_FF15_NCTT_S_2_AD_B/);
assert.equal(resolveMapAction(protectedBoard,{...choice,statusOutcomes:{
 'b1:stat-down:before:BUFF_FF15_NCTT_S_2_AD_B':'landed'}}).used,false,'a main-attack outcome must not satisfy the child');
const chosenKey=required.targetKey+':'+required.key;
const resist=resolveMapAction(protectedBoard,{...choice,statusOutcomes:{[chosenKey]:'resisted'}});
const land=resolveMapAction(protectedBoard,{...choice,statusOutcomes:{[chosenKey]:'landed'}});
assert.equal(resist.used,true,resist.error);assert.equal(land.used,true,land.error);
const outcome=(r,followUp,from)=>r.outcomes.find(o=>o.key==='b1'&&Boolean(o.followUp)===followUp&&(!from||from===o.source)&&o.damage>0);
assert.equal(outcome(resist,false).damage,outcome(land,false).damage,'child effect cannot change the primary attack');
assert.ok(outcome(land,true,'a2').damage>outcome(resist,true,'a2').damage,'the landed penalty changes the child hit');
assert.equal(resist.changes.find(c=>c.key==='b1')?.patch.status?.[openingStatus],undefined);
assert.deepEqual([land.changes.find(c=>c.key==='b1').patch.status[openingStatus].delta,
 land.changes.find(c=>c.key==='b1').patch.status[openingStatus].turns],[-20,3]);
assert.equal(land.changes.find(c=>c.key==='a2').patch.uses[test.id],1);
assert.ok(!land.outcomes.some(o=>o.followUp&&o.key==='b2'));
const immune={...protectedBoard,units:protectedBoard.units.map(u=>u.key==='b1'?{...u,status:{...u.status,
 'map-stat:debuff-res':{delta:100,turns:3}}}:u)};
const immuneHit=resolveMapAction(immune,{...choice,statusOutcomes:{[chosenKey]:'landed'}});
assert.equal(immuneHit.used,true,immuneHit.error);
assert.equal(immuneHit.changes.find(c=>c.key==='b1')?.patch.status?.[openingStatus],undefined);
assert.equal(outcome(immuneHit,true,'a2').damage,outcome(resist,true,'a2').damage);
const slain={...protectedBoard,units:protectedBoard.units.map(u=>u.key==='b1'?{...u,hp:1}:u)};
assert.equal(resolveMapAction(slain,choice).awaitingFollowUpDebuff,undefined,'no roll on an enemy KO’d by primary damage');
console.log('A real follow-up’s opening Unit Attack Res Down has a separate 70% decision, honors immunity, and cannot change the primary hit.');

const charge={...test,id:'fixture:charged-follow-up',battle:{...test.battle,cast:'pending',castSpeed:360}};
const charging={...protectedBoard,units:protectedBoard.units.map(u=>u.key==='a2'?{...u,report:{...u.report,moves:[charge]}}:u)};
const reserve=prepareMapCast(charging,{moveId:charge.id,targetKey:'b1'});
assert.equal(reserve.used,true,reserve.error);
const afterReserve={...charging,units:charging.units.map(u=>({...u,...reserve.changes.find(c=>c.key===u.key)?.patch}))};
const held=resolvePendingMapCast(afterReserve,reserve.cast,choice);
assert.equal(held.used,false);
assert.equal(held.retry,true);
assert.deepEqual(held.awaitingFollowUpDebuff,required);
assert.deepEqual(held.changes,[]);
const release=resolvePendingMapCast(afterReserve,reserve.cast,{...choice,statusOutcomes:{[chosenKey]:'resisted'}});
assert.equal(release.used,true,release.error);
assert.equal(release.changes.find(c=>c.key==='a2')?.patch.uses,undefined,'charged resolution cannot reserve a second use');
assert.ok(release.outcomes.some(o=>o.followUp&&o.key==='b1'));
console.log('Pending casts wait for the child decision without fizzling or reserving a second cost.');
