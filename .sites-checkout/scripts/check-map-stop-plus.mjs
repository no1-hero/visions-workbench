import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const url=source=>'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
const bundle=await readFile('dist/server/index.js','utf8');
const {default:worker,tableData,workshopHealingAction,mapBattleAbilityMeta,mapBattleSupport,mapDirectEffectPlan}=await import(url(bundle+
  '\nexport {tableData,workshopHealingAction,mapBattleAbilityMeta,mapBattleSupport,mapDirectEffectPlan};'));
const [skills,effects]=await Promise.all(['abilities','effects'].map(tableData));
const build=await readFile('worker/build.mjs','utf8');
const paths=build.match(/'\/(map-turn-actions\.v\d+\.js)'/);
const fetchText=async path=>(await worker.fetch(new Request('https://workshop.test/'+path),{})).text();
const hp=url((await fetchText('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(url(await fetchText('calculator-inputs.js')))));
const {battleActionOptions,previewMapAction,resolveMapAction,prepareMapCast,resolvePendingMapCast,mapPendingCastFootprint,effectiveReport}=await import(url(
  (await fetchText(paths[1])).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(url(await fetchText('damage-calc.map-parity-v4.js'))))));
function compile(id){
  const r=skills[id],d=r.data,meta=mapBattleAbilityMeta(d,d.eff_type===4?'buff':null);
  const support=mapBattleSupport(r,d,effects,meta,skills);
  return {id,name:r.name,record:r,model:support,battle:{...meta,...support},
    targeting:{range:{shape:d.range_s??0,radius:d.range_l??0,height:d.range_h??0,minimum:d.range_m??0},
      area:{shape:d.eff_s??0,radius:d.eff_l??0,height:d.eff_h??0},maxTargets:d.selectable_target_num??null}};
}

const terrain=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:0}));

const t=url((await fetchText('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(url(await fetchText('calculator-inputs.js')))));
const {createTurnState,advanceBattle,beginMapCast,finishFacing,finishMapCast,moveActiveUnit}=await import(url(
 (await fetchText(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1])).replace("'./turn-calculator.js'",JSON.stringify(t))));
const stats={hp:4000,def:0,mnd:0,brv:97,fai:97,dex:150,luk:150,hit:0,avd:0,cst:0,aar:15};
const u=(key,side,x,m,extra={})=>({key,side,x,y:2,z:0,hp:4000,maxHp:4000,ap:100,tp:100,maxAp:100,maxTp:100,ct:key==='a'?100:0,
 agi:10,move:3,jump:2,report:{stats,moves:m?[m]:[]},...extra});
for(const id of ['SK_LW_TIM_S_2','SK_LW_TIM_S_2_SUB','SK_LW_EC_TIM_C_03B']){
 const m=compile(id),ailment=m.battle?.manualStatus;
 assert.equal(ailment?.key,'stop',id);
 assert.equal(ailment.turns,30);
 assert.equal(ailment.clock,'ticks');
 assert.equal(m.battle.effectsFullyModeled,false);
 const step=m.battle.effectsPlan.find(row=>row.op==='apply-ailment').linked[0];
 assert.equal(step.effect.amount,-20);
 assert.equal(step.effect.key,'aar');
 m.statuses=[{id:m.record.effectIds.target[0],key:'cst',name:'Stop',rate:25,turns:null}];
 const setup=createTurnState({terrain,units:[u('a','a',1,m),u('b','b',3),u('extra','b',5)]});
 const acting=moveActiveUnit(advanceBattle(setup),null);
 const reserved=prepareMapCast(acting,{moveId:id,targetKey:'b'});
 assert.ok(reserved.used,reserved.error);
 const queue=beginMapCast(acting,reserved);
 assert.equal(queue.units[0].tp,76);
 assert.equal(queue.units[0].uses[id],1);
 const ready=advanceBattle(finishFacing(queue,'east'));
 assert.equal(ready.phase,'cast');
 const enemyCast={id:99,casterKey:'b',name:'Enemy spell',dueTick:ready.tick+40};
 const board={...ready,casting:[...ready.casting,enemyCast]};
 const resolved=resolvePendingMapCast(board,board.casting[0],{statusOutcomes:{b:'landed'}});
 assert.ok(resolved.used&&!resolved.fizzle,resolved.error??resolved.log.join(' '));
 const stopped=finishMapCast(board,resolved);
 assert.deepEqual(stopped.units[1].status.stop,{turns:30,clock:'ticks',source:m.name});
 assert.equal(stopped.units[1].ct,board.units[1].ct);
 assert.equal(stopped.units[1].hp,4000);
 assert.equal(stopped.units[0].tp,76);
 assert.equal(stopped.units[2].status.stop,undefined);
 assert.equal(stopped.casting.some(row=>row.id===99),false);
 assert.equal(effectiveReport(stopped.units[1],stopped).stats.aar,-5);
 const released={...stopped.units[1],status:Object.fromEntries(Object.entries(stopped.units[1].status).filter(([k])=>k!=='stop'))};
 assert.equal(effectiveReport(released,stopped).stats.aar,15);
 const resisted=finishMapCast(board,resolvePendingMapCast(board,board.casting[0],{statusOutcomes:{b:'resisted'}}));
 assert.equal(resisted.units[1].status.stop,undefined);
 assert.equal(resisted.casting.length,1);
 assert.equal(effectiveReport(resisted.units[1],resisted).stats.aar,15);
}
console.log('All three charged Stop+ records freeze CT for 30 ticks, cancel casts, and apply a linked -20 Area Attack Res only while Stop is active.');
