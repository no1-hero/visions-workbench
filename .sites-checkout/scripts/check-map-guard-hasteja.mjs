import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const mod=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const origin=process.env.WORKSHOP_ORIGIN??'https://workshop.test';
const worker=process.env.WORKSHOP_ORIGIN?null:(await import(mod(await readFile('dist/server/index.js')))).default;
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
async function get(path){
  const request=new Request(origin+path);
  const response=worker?await worker.fetch(request,{DB}):await fetch(request,{signal:AbortSignal.timeout(18000)});
  assert.equal(response.status,200,path);
  return response;
}
const asset=async path=>(await get('/'+path)).text();
const build=await readFile('worker/build.mjs','utf8');
const file=build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1];
const calc=mod(await asset('damage-calc.map-parity-v4.js'));
const hp=mod((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const {battleActionOptions,previewMapAction,resolveMapAction,resolvePendingMapCast,resolveProjectedQuicken,prepareMapCast,mapPossibleAttacks,effectiveReport}=await import(mod(
  (await asset(file)).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
async function member(params,map=true){
  const query=new URLSearchParams({mode:'2',view:'damage-inputs',...(map?{battle:'map'}:{}),...params});
  return (await (await get('/party-formation?'+query)).json()).attacker;
}
const ct=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const engineFile=build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1];
const makeModule=async()=>await import(mod((await asset(engineFile)).replace(
  "'./turn-calculator.js'",JSON.stringify(ct))));
const {createTurnState,applyActionResult,beginMapCast,advanceBattle,finishFacing,finishMapCast,upcomingTurns}=await makeModule();
const owner=await member({unit:'UN_LW_P_LMRE',mode:'4',coverage:'components'});
const spell=owner.mapMoves.find(row=>row.id==='SK_LW_EC_TIM_A_02B_B');
assert.ok(spell,'archived Guard Hasteja');
assert.equal(spell.battle.unsupported,undefined,JSON.stringify(spell.components));
const plan=spell.battle.effectsPlan;
assert.equal(spell.battle.effectsFullyModeled,false);
assert.deepEqual(plan.filter(step=>step.op==='apply-status-linked').map(step=>[step.gate,step.effect.key,step.effect.amount]),[['haste','def',15],['haste','debuff-weakening',30]]);
assert.ok(plan.some(step=>step.op==='grant-multi-hit-recovery'&&step.hpPercent===30&&step.ap===0&&step.charges===3&&step.allyArea));
const grid=Array.from({length:64},(_,i)=>({x:i%8,y:Math.floor(i/8),z:0}));
const report={...owner,moves:[spell]};
const unit=(key,side,x,y)=>({key,side,x,y,z:0,agi:55,move:3,jump:2,ct:100,ap:30,maxAp:100,tp:100,maxTp:100,hp:18000,maxHp:24000,facing:'east',status:{},report});
const caster=unit('caster','a',2,2), ally=unit('ally','a',4,2), near=unit('near','a',4,3), outside=unit('outside','a',6,2), foe=unit('foe','b',4,1);
const st={phase:'action',activeKey:caster.key,terrain:grid,units:[caster,ally,near,outside,foe]};
assert.equal(prepareMapCast(st,{moveId:spell.id,targetKey:foe.key}).used,false);
const prep=prepareMapCast(st,{moveId:spell.id,targetKey:ally.key});
assert.ok(prep.used,prep.error);
assert.equal(prep.changes[0].patch.tp,64);
assert.equal(prep.changes.length,1);
assert.equal(prep.changes[0].patch.status?.haste,undefined);
const release=resolvePendingMapCast({...st,phase:'cast',units:[{...caster,...prep.changes[0].patch},...st.units.slice(1)]},prep.cast);
assert.ok(release.used,release.error);
const apply=key=>release.changes.find(x=>x.key===key)?.patch;
for(const key of ['ally','near']){
 const st=apply(key).status;
 assert.equal(st.haste,4,JSON.stringify(st));
 const recovery=st['map-multi-hit-recovery'];
 assert.deepEqual([recovery.hpPercent,recovery.ap,recovery.remaining],[30,0,3]);
 assert.ok(Object.values(st).some(row=>row?.requiresStatus==='haste'&&row?.delta===15),JSON.stringify(st));
 assert.ok(Object.values(st).some(row=>row?.requiresStatus==='haste'&&row?.delta===30),JSON.stringify(st));
}
for(const key of ['outside','foe'])assert.equal(apply(key),undefined);
assert.equal(apply('caster')?.status?.haste,undefined);
assert.equal(apply('caster')?.tp,undefined);
assert.equal(apply('caster')?.battleHate,-4);
const affected={...ally,...apply('ally')};
const buffed=effectiveReport(affected,st).stats;
const withoutHaste={...affected,status:{...affected.status}};
delete withoutHaste.status.haste;
const expired=effectiveReport(withoutHaste,st).stats;
assert.equal(buffed.def-expired.def,15);
assert.equal(buffed['debuff-weakening']-(expired['debuff-weakening']??0),30);
const oberon=await member({unit:'UN_LW_P_OBRN_01',mode:'4',coverage:'components'});
const {sequence,typedAttackRemovals,preDamageSpikeBreak,...damageBattle}=oberon.mapMoves.find(row=>row.id==='SK_LW_EC_OBRN_01_C_01C').battle;
const atk={...oberon.mapMoves.find(row=>row.id==='SK_LW_EC_OBRN_01_C_01C'),battle:damageBattle};
const enemy={...unit('attacker','b',2,2),ap:100,report:{...oberon,moves:[atk]}};
const hitState={phase:'action',activeKey:enemy.key,terrain:grid,units:[enemy,affected]};
const hit=resolveMapAction(hitState,{moveId:atk.id,targetKey:'ally',hitOutcome:'hit'});
assert.ok(hit.used,hit.error);
const damaged=hit.outcomes.find(x=>x.key==='ally'&&x.hit);
assert.equal(damaged.hits.filter(x=>x>0).length,2);
const healed=hit.changes.find(x=>x.key==='ally').patch;
assert.equal(healed.hp,Math.min(affected.maxHp,affected.hp-damaged.damage+7200));
assert.equal(healed.ap,undefined);
assert.equal(healed.status['map-multi-hit-recovery'].remaining,2);

console.log('Guard Hasteja reserves once; exact allied area releases Haste and HP-only recovery with Haste-gated defense, and excludes the enemy/outside tiles.');
