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
const {prepareMapCast,resolvePendingMapCast,effectiveReport}=await import(url((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
 .replace("'./battle-calculators.js'",JSON.stringify(healing)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const {createTurnState,beginMapCast,finishFacing,finishMapCast,advanceBattle}=await import(url((await asset(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1]))
 .replace("'./turn-calculator.js'",JSON.stringify(turns))));
const fixtures=[
 ['UN_LW_P_FINA_01','DARK','SK_LW_SCR_DARK_S_2',8],['UN_FMAM_P_ROYM','FIRE','SK_LW_SCR_FIRE_S_2',1],
 ['UN_LW_P_ORDR_01','ICE','SK_LW_SCR_ICE_S_2',2],['UN_LW_P_LNAN','THUN','SK_LW_SCR_THUN_S_2',5],
 ['UN_LW_P_SDLE','WIND','SK_LW_SCR_WIND_S_2',3],['UN_MN03_P_CRWZ','FIRE','SK_LW_SCR_FIRE_S_2_CRWZ',1],
 ['UN_DQTC_P_ZOMA','ICE','SK_LW_SCR_ICE_S_2_ZOMA',2],['UN_LW_P_GLZK','SOIL','SK_LW_SCR_SOIL_S_2_INIT',4],
 ['UN_LW_P_RSNC','THUN','SK_LW_EC_SCR_C_03C',5],['UN_LW_P_MINU','FIRE','SK_LW_EC_SCR_C_02B',1]
];
const terrain=Array.from({length:36},(_,i)=>({x:i%6,y:Math.floor(i/6),z:0}));
for(const [uid,side,id,element] of fixtures){
  const params=new URLSearchParams({unit:uid,mode:4,view:'damage-inputs',battle:'map'});
  if(!id.endsWith('_INIT')&&!id.includes('EC_SCR'))params.set('subjob','JB_LW_SCR_'+side);
  const response=await get('/party-formation?'+params);
  const {attacker}=await response.json();
  const move=attacker.mapMoves.find(m=>m.id===id);
  assert.ok(move,uid+' '+id+' not in the selected kit');
  const rite=id==='SK_LW_EC_SCR_C_02B',castBonus=rite?400:300, casterTurns=rite?3:4, elementAttack=rite?45:30;
  assert.deepEqual(move.battle.unmodeledEffects,['Debuff Resistance coverage for other effect paths'],id);
  assert.equal(move.battle.castSpeed,360);
  assert.equal(move.battle.effectsFullyModeled,false);
  const key='atk-elem-'+element;
  const expected=[['affected','debuff-res',30,3],['affected',key,elementAttack,3],['caster','attack-cast-time',-castBonus,casterTurns],['caster','support-cast-time',-castBonus,casterTurns]];
  for(const row of expected) assert.ok(move.battle.effectsPlan.some(step=>JSON.stringify([step.recipient,step.effect.key,step.effect.amount,step.effect.turns])===JSON.stringify(row)),id+' '+row.join('/'));
  const make=(key,side,x,y)=>({key,side,x,y,z:0,hp:2000,maxHp:2000,ap:20,maxAp:100,tp:100,maxTp:100,ct:100,agi:80,move:3,jump:2,facing:'east',status:{},report:{...attacker,moves:attacker.mapMoves}});
  const base={...createTurnState({terrain,carry:true,units:[make('caster','a',1,1),make('ally','a',2,1),make('enemy','b',1,2)]}),phase:'action',activeKey:'caster',turnStartCt:100};
  const target={moveId:id,targetKey:'ally'};
  const getUnit=(s,k)=>s.units.find(u=>u.key===k);
  assert.equal(prepareMapCast(base,{...target,targetKey:'caster'}).used,false);
  assert.equal(prepareMapCast(base,{...target,targetKey:'enemy'}).used,false);
  const start=prepareMapCast(base,target);
  assert.equal(start.used,true,start.error);
  const reserved=beginMapCast(base,start);
  assert.equal(getUnit(reserved,'caster').tp,70);
  assert.equal(getUnit(reserved,'ally').status['map-stat:'+key],undefined);
  const done=finishFacing(reserved,'east'),saved=done.casting[0];
  const ready={...done,phase:'cast',activeKey:'caster',activeCastId:saved.id,tick:saved.dueTick,
    units:done.units.map(u=>u.key==='ally'?{...u,x:5,y:5}:u)};
  const outcome=resolvePendingMapCast(ready,saved);
  assert.equal(outcome.used,true,outcome.error);
  const after=finishMapCast(ready,outcome);
  const ally=getUnit(after,'ally'), caster=getUnit(after,'caster');
  assert.equal(ally.status['map-stat:'+key].delta,elementAttack);
  assert.equal(ally.status['map-stat:'+key].turns,3);
  assert.equal(ally.status['map-stat:debuff-res'].delta,30);
  assert.equal(ally.status['map-stat:debuff-res'].turns,3);
  assert.equal(caster.status['map-stat:debuff-res'],undefined);
  assert.equal(caster.status['map-stat:attack-cast-time:down'].turns,casterTurns);
  assert.equal(caster.status['map-stat:support-cast-time:down'].delta,-castBonus);
  assert.equal(effectiveReport(ally).stats[key],(ally.report.stats[key]??0)+elementAttack);
  assert.equal(getUnit(after,'enemy').status['map-stat:'+key],undefined);
  assert.equal(caster.tp,70);
  let allyClock=after;
  for(let i=1;i<=3;i++){
    const turn=advanceBattle({...allyClock,phase:'advance',tick:allyClock.tick+1,units:allyClock.units.map(u=>
      u.key==='ally'?{...u,ct:100}:{...u,ct:0})});
    assert.equal(turn.activeKey,'ally');
    assert.equal(effectiveReport(getUnit(turn,'ally')).stats['debuff-res'],30);
    allyClock=finishFacing({...turn,phase:'facing'},'west');
  }
  assert.equal(getUnit(allyClock,'ally').status['map-stat:debuff-res'],undefined);
  const faster=prepareMapCast({...after,phase:'action',activeKey:'caster',turnStartCt:100,acted:false,
    units:after.units.map(u=>u.key==='ally'?{...u,x:2,y:1}:u)},target);
  assert.equal(faster.used,true,faster.error);
  assert.equal(faster.cast.castTimeDelta-start.cast.castTimeDelta,castBonus);
  // Ranan's four start checks and Minwu's three end checks both yield
  // three usable accelerated turns after the grant, not four.
  let clock=after;
  for(let i=1;i<=4;i++){
    const turn=advanceBattle({...clock,phase:'advance',tick:clock.tick+1,units:clock.units.map(u=>
      u.key==='caster'?{...u,ct:100}:{...u,ct:0})});
    assert.equal(turn.activeKey,'caster');
    const held=getUnit(turn,'caster').status['map-stat:support-cast-time:down'];
    assert.equal(held?.delta,i<=3?-castBonus:undefined,id+' subsequent turn '+i);
    clock=finishFacing({...turn,phase:'facing'},'east');
  }
}
console.log('Devout: archive recipients, pending target tracking, TP paid once, elemental attack, and both cast-time stats verified.');
