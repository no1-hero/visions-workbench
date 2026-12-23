import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const source=await readFile(new URL('../dist/server/index.js',import.meta.url));
const data=text=>'data:text/javascript;base64,'+Buffer.from(text).toString('base64');
const {default:worker}=await import(data(source));
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
async function get(path){const response=await worker.fetch(new Request('https://workshop.test'+path),{DB});assert.equal(response.status,200,path);return response;}
const actionText=await (await get('/map-turn-actions.v10.js')).text();
const damage=data(await (await get('/damage-calc.map-parity-v4.js')).text());
const turnInputs=data(await (await get('/calculator-inputs.js')).text());
const calculations=data((await (await get('/battle-calculators.js')).text()).replace("'./calculator-inputs.js'",JSON.stringify(turnInputs)));
const turnMath=data((await (await get('/turn-calculator.js')).text()).replace("'./calculator-inputs.js'",JSON.stringify(turnInputs)));
const actions=await import(data(actionText.replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(damage)).replace("'./battle-calculators.js'",JSON.stringify(calculations))));
const engine=await import(data((await (await get('/map-turn-engine.v19.js')).text()).replace("'./turn-calculator.js'",JSON.stringify(turnMath))));
const {previewMapAction,resolveMapAction,prepareMapCast,resolvePendingMapCast,effectiveReport}=actions;
const {createTurnState,advanceBattle,applyActionResult,activeMapCast,beginMapCast,moveActiveUnit,finishFacing,finishMapCast}=engine;

// Disposable synthetic board with the same three real archive records as the
// Workshop mock team. No formation, account, or opponent data is modified.
const squad=await(await get('/party-formation?mode=1&unit=UN_LW_P_SAKR&p2-unit=UN_DQTC_P_SLIM&p3-unit=UN_LW_P_FINA_01&view=damage-inputs&battle=map')).json();
const members=squad.attackers;
assert.deepEqual(members.map(m=>m.id),['UN_LW_P_SAKR','UN_DQTC_P_SLIM','UN_LW_P_FINA_01']);
const unit=(member,key,side,x,y,ct=0)=>({key,side,x,y,ct,hp:1000,maxHp:1000,agi:80,move:3,jump:1,ap:100,tp:100,maxAp:100,maxTp:100,label:member.name,report:{...member,moves:member.mapMoves}});
const terrain=Array.from({length:20},(_,i)=>({x:i%5,y:Math.floor(i/5),z:0}));
const own=(state,key)=>state.units.find(row=>row.key===key);
const make=()=>advanceBattle(createTurnState({terrain,units:[
  unit(members[2],'fina','a',1,1,100),unit(members[1],'slime','a',1,2),unit(members[0],'sakura','a',3,1),unit(members[0],'rival','b',4,1),
]}));
const wall={moveId:'SK_LW_FINA_01_M_2B',targetKey:'fina'};
let state=make();
const wallPreview=previewMapAction(state,wall);
assert.deepEqual(wallPreview.targets.map(t=>t.key),['fina','slime']);
assert.ok(wallPreview.targets.find(t=>t.key==='fina').buffEffects.some(v=>v.includes('Courage')));
assert.ok(wallPreview.targets.find(t=>t.key==='slime').buffEffects.length);
assert.ok(!wallPreview.targets.find(t=>t.key==='slime').buffEffects.some(v=>v.includes('Courage')));
assert.equal(own(state,'fina').status.courage,undefined,'Forecast does not change the actual turn');
const wallResult=resolveMapAction(state,wall);
assert.equal(wallResult.used,true,wallResult.error);
state=applyActionResult(state,wallResult);
assert.ok(own(state,'fina').status.courage);
assert.ok(own(state,'fina').status.protect);
assert.ok(own(state,'slime').status['map-stat:mag']);
assert.equal(own(state,'slime').status.courage,undefined);
assert.equal(own(state,'sakura').status['map-stat:mag'],undefined);
const heal=members[1].mapMoves.find(m=>m.name==='Hustle Dance');
assert.ok(heal);
const healing=previewMapAction({...state,activeKey:'slime',phase:'action',acted:false},{moveId:heal.id,targetKey:'slime'});
assert.ok(healing.targets.some(t=>t.key==='fina'));
assert.ok(healing.targets.every(t=>t.key!=='rival'));

let serpent=moveActiveUnit(make(),null);
const cast=prepareMapCast(serpent,{moveId:'SK_LW_EC_FINA_01_A_01',targetKey:'fina'});
assert.equal(cast.used,true,cast.error);
serpent=beginMapCast(serpent,cast);
assert.equal(own(serpent,'fina').status.reraise,undefined);
assert.equal(serpent.casting[0].dueTick,3);
serpent=advanceBattle(finishFacing(serpent,'east'));
assert.equal(serpent.phase,'cast');
const activated=resolvePendingMapCast(serpent,activeMapCast(serpent));
assert.equal(activated.used,true,activated.error);
serpent=finishMapCast(serpent,activated);
const fina=own(serpent,'fina');
assert.equal(fina.status.reraise.rate,20);
for(const [hp,delta] of [[690,0],[700,40],[710,40]]){
  assert.equal((effectiveReport({...fina,hp}).stats.aar??0)-(fina.report.stats.aar??0),delta);
}
const afterExpiry=structuredClone(fina);
delete afterExpiry.status['map-stat:aar:hp-70'];
assert.equal(effectiveReport({...afterExpiry,hp:1000}).stats.aar??0,fina.report.stats.aar??0);

const rebel=members[0].mapMoves.find(m=>m.id==='SK_LW_SAKR_M_3');
assert.ok(rebel);
const close={...state,activeKey:'rival',phase:'action',acted:false,units:state.units.map(row=>row.key==='fina'?{...row,hp:1}:row)};
const intent={moveId:rebel.id,targetKey:'fina',hitOutcome:'hit'};
assert.equal(previewMapAction(close,intent).targets.find(t=>t.key==='fina').endingHp,0);
// The same archive move with removal deliberately omitted is the survival control.
const without={...close,units:close.units.map(row=>row.key==='rival'?{...row,report:{...row.report,moves:row.report.moves.map(m=>
  m.id===rebel.id?{...m,removals:[],kitRemovals:[]}:m)}}:row)};
assert.equal(previewMapAction(without,intent).targets.find(t=>t.key==='fina').endingHp,1);
const release=origin=>{
  const prepared=prepareMapCast(origin,intent);assert.equal(prepared.used,true,prepared.error);
  const charging=beginMapCast(origin,prepared);
  const result=resolvePendingMapCast(charging,charging.casting.at(-1),{hitOutcome:'hit'});
  assert.equal(result.used,true,result.error);
  assert.notEqual(result.fizzle,true,result.log.join(' '));
  return result.changes.find(row=>row.key==='fina').patch;
};
assert.equal(release(close).hp,0);
assert.deepEqual([release(without).hp,release(without).status.courage],[1,false]);
console.log('Archive trio: Enfer Wall footprint and self-only survival, allied healing, charged Reraise, exact HP threshold, and Sakura pre-hit Courage removal.');

// Chance forecasts must distinguish resistance from outcome sequencing.
const kiss=members[2].mapMoves.find(row=>row.id==='SK_LW_FINA_01_S_3');
assert.ok(kiss,'Demon’s Kiss is in the default command set');
assert.deepEqual(kiss.statuses.map(({key,rate,turns})=>[key,rate,turns]),[['cpa',25,3],['cpe',10,1]]);
const statusView=advanceBattle(createTurnState({terrain,units:[
  unit({...members[2],stats:{...members[2].stats,fai:97}},'caster','b',0,0,100),
  unit({...members[0],stats:{...members[0].stats,fai:97,cpa:0,cpe:0}},'ally','b',1,0),
  unit({...members[0],stats:{...members[0].stats,fai:97,cpa:10,cpe:100}},'enemy','a',3,0),
  unit(members[0],'far','a',4,3)]}));
const options=actions.battleActionOptions(statusView);
const option=options.find(row=>row.id===kiss.id);
assert.ok(option.previewOnly&&!option.disabled);
assert.deepEqual(option.targets.map(row=>row.key),['ally','enemy'],'Either side but no self or out-of-range target');
const statusFor=key=>previewMapAction(statusView,{moveId:kiss.id,targetKey:key}).targets[0];
assert.deepEqual(statusFor('ally').statusChances.map(row=>row.chance),[48,19]);
assert.deepEqual(statusFor('enemy').statusChances.map(row=>row.chance),[29,0]);
assert.equal(statusFor('ally').hitChance,null);
assert.equal(statusFor('ally').statusChances[0].ifAttackHits,false);
const attempted=resolveMapAction(statusView,{moveId:kiss.id,targetKey:'enemy'});
assert.equal(attempted.used,false);
assert.deepEqual(attempted.changes,[]);
assert.equal(own(statusView,'caster').tp,100);
const absent={...statusView,units:statusView.units.map(row=>row.key!=='enemy'?row:{...row,
  report:{...row.report,stats:{...row.report.stats,cpa:undefined}}})};
assert.equal(previewMapAction(absent,{moveId:kiss.id,targetKey:'enemy'}).targets[0].statusChances[0].chance,null);
assert.equal(options.find(row=>row.id==='SK_LW_FINA_01_M_2B').autoTargetSelf,true);
for(const [id,expected] of [['UN_LW_P_HYOO',['slash-pen','area-pen']]]){
  const profile=(await(await get('/party-formation?mode=4&view=damage-inputs&battle=map&unit='+id)).json()).attacker;
  const attack=profile.mapMoves.find(row=>row.isLimitBreak);
  assert.deepEqual(attack.battle.timedSelfPiercing.map(row=>row.key),expected,profile.name);
  const frame=advanceBattle(createTurnState({terrain,units:[
    unit(profile,'caster','a',0,0,100),{...unit(members[0],'defender','b',2,0),hp:20000,maxHp:20000}]}));
  const caster=own(frame,'caster'),move={moveId:attack.id,targetKey:'defender'};
  const forecast=previewMapAction(frame,move);
  assert.ok(forecast.targets[0]?.damage>0,id+' '+JSON.stringify({forecast,attack}));
  assert.deepEqual(caster.status,{});
  const hit=resolveMapAction(frame,{...move,hitOutcome:'hit'});
  assert.ok(hit.used,hit.error);
  let resolved=applyActionResult(frame,hit);
  assert.deepEqual(hit.refreshedStatuses,expected.map(key=>'map-stat:'+key));
  for(const key of expected){
    const unit=own(resolved,'caster');
    assert.equal(unit.status['map-stat:'+key].turns,3);
    assert.equal(effectiveReport(unit).stats[key],(caster.report.stats[key]??0)+40);
  }
  assert.equal(hit.outcomes.find(o=>o.key==='defender').damage,forecast.targets[0].damage);
  resolved=finishFacing({...resolved,phase:'facing'},'east');
  assert.ok(expected.every(key=>own(resolved,'caster').status['map-stat:'+key].turns===3));
  const strong={...frame,units:frame.units.map(row=>row.key!=='caster'?row:{...row,status:Object.fromEntries(expected.map(key=>['map-stat:'+key,{delta:55,turns:2}]))})};
  const stacked=applyActionResult(strong,resolveMapAction(strong,{...move,hitOutcome:'hit'}));
  assert.ok(expected.every(key=>own(stacked,'caster').status['map-stat:'+key].delta===55),'Stronger active grant does not double-stack');
  const miss=resolveMapAction(frame,{...move,hitOutcome:'miss'});
  assert.ok(miss.used);
  assert.ok(!miss.changes.find(row=>row.key==='caster')?.patch.status);
  assert.match(miss.log.join(' '),/complete miss is unverified/);
}
const nines=(await(await get('/party-formation?mode=4&view=damage-inputs&battle=map&unit=UN_NIER_P_N9TS')).json()).attacker;
const hacking=nines.mapMoves.find(row=>row.isLimitBreak);
assert.deepEqual(hacking.battle.timedSelfPiercing.map(row=>row.key),['def-pen']);
assert.equal(hacking.attackType,0,'Neural Hacking explicitly has no weapon-type lane');
const ninesBoard=member=>advanceBattle(createTurnState({terrain,units:[unit(member,'caster','a',0,0,100),unit(members[0],'target','b',2,0)]}));
const hackingAim={moveId:hacking.id,targetKey:'target'};
assert.ok(previewMapAction(ninesBoard(nines),hackingAim).targets[0]?.damage>0);
const unverifiedNines={...nines,mapMoves:nines.mapMoves.map(m=>m.id===hacking.id?{...m,attackType:null}:m)};
assert.match(previewMapAction(ninesBoard(unverifiedNines),hackingAim).error,/Damage type/,'Missing metadata must not be treated as the explicit no-type record');
console.log('Verified status targeting and separate chances; timed archive penetration persists without double-stacking.');
