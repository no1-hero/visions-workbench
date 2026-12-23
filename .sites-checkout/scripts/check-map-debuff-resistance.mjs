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
const {previewMapAction,resolveMapAction,resolvePendingMapCast,effectiveReport}=await import(mod(
  (await asset(file)).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
async function member(params){
  const query=new URLSearchParams({mode:'2',view:'damage-inputs',battle:'map',...params});
  return (await (await get('/party-formation?'+query)).json()).attacker;
}

const archive=await member({unit:'UN_DQTC_P_PSAR',subjob:'JB_DQTC_PSAR'});
const falcon=archive.mapMoves.find(row=>row.name==='Falcon Slash');
assert.ok(falcon,'Falcon Slash from Psaro’s formation');
const accuracy=falcon.battle.postHitPowerDebuffs.find(row=>row.key==='hit');
assert.equal(accuracy.amount,-25);
assert.equal(accuracy.turns,3);
assert.equal(falcon.battle.effectsFullyModeled,true);
const terrain=Array.from({length:36},(_,i)=>({x:i%6,y:Math.floor(i/6),z:0}));
const stats={hp:10000,atk:500,mag:600,spd:100,dex:200,luk:200,hit:20,avd:0,brv:50,fai:50,dmax:9999};
const attacker={key:'a1',side:'a',x:1,y:1,hp:10000,maxHp:10000,ap:100,maxAp:100,tp:100,maxTp:100,facing:'south',
  report:{...archive,stats,element:8,offense:{},moves:[falcon]}};
const target={...attacker,key:'b1',side:'b',x:2,facing:'west',report:{stats,element:8,species:[1],basicStats:{atk:100,mag:100,spd:100,dex:100,luk:100},offense:{'Healing Power':20}}};
const battle=(a=attacker,b=target)=>({terrain,units:[a,b],activeKey:'a1',phase:'action',evocation:{a:0,b:0}});
const aim={moveId:falcon.id,targetKey:'b1',hitOutcome:'hit'};
// Source: confirmed +30 subtracts 30 percentage points, not potency.
const protectedTarget={...target,status:{'map-stat:debuff-res':{delta:30,turns:3}}};
const forecast=(a,b,options={})=>previewMapAction(battle(a,b),{...aim,moveId:a.report.moves[0].id,...options}).targets[0];
const outcomeFor=(v,choice='landed')=>({['b1:'+v.statDebuffs[0].key]:choice});
const resolve=(a,b,options={})=>resolveMapAction(battle(a,b),{...aim,moveId:a.report.moves[0].id,...options});
const base=forecast(attacker,protectedTarget),baseDamage=base.damage;
assert.equal(base.statDebuffs[0].phase,'after');
assert.equal(base.statDebuffs[0].chance,70);
assert.equal(resolve(attacker,protectedTarget).used,false,'uncertain landed hit needs a deliberate roll');
const patch=(r,key='b1')=>r.changes.find(row=>row.key===key)?.patch;
const land=resolve(attacker,protectedTarget,{statusOutcomes:outcomeFor(base)});
assert.ok(land.used,land.error);
assert.equal(patch(land).status['map-stat:hit:down'].delta,-25,'resistance does not weaken the stat amount');
assert.equal(patch(land).status['map-stat:hit:down'].turns,3);
assert.equal(patch(land).hp,10000-baseDamage);
const weak={...protectedTarget,report:{...protectedTarget.report,stats:{...stats,'debuff-weakening':20}}};
const baseWeak=forecast(attacker,weak);
assert.equal(baseWeak.statDebuffs[0].chance,70,'weakening does not reduce the landing chance');
const weakened=resolve(attacker,weak,{statusOutcomes:outcomeFor(baseWeak)});
assert.ok(weakened.used,weakened.error);
assert.equal(patch(weakened).status['map-stat:hit:down'].delta,-20);
assert.equal(patch(weakened).status['map-stat:hit:down'].turns,3);
assert.equal(patch(weakened).hp,10000-baseDamage,'on-hit potency does not change triggering damage');
const variant=(amount)=>({...attacker,report:{...attacker.report,moves:[{...falcon,battle:{...falcon.battle,
  postHitPowerDebuffs:[{...accuracy,amount}]}}]}});
for(const [rate,delta] of [[25,-34],[35,-29]]){
 const fractional={...weak,report:{...weak.report,stats:{...stats,'debuff-weakening':rate}}};
 const v=variant(-45);
 const exact=resolve(v,fractional,{statusOutcomes:outcomeFor(forecast(v,fractional))});
 assert.equal(patch(exact).status['map-stat:hit:down'].delta,delta);
}
// Small synthetic debuff exercises rounding to zero within a normal
// weakening range, not an impossible 100% build.
const tiny=variant(-1), likelyLegal={...weak,report:{...weak.report,stats:{...stats,'debuff-weakening':60}}};
const nullifiedMagnitude=resolve(tiny,likelyLegal,{statusOutcomes:outcomeFor(forecast(tiny,likelyLegal))});
assert.deepEqual([patch(nullifiedMagnitude).status['map-stat:hit:down'].delta,
 patch(nullifiedMagnitude).status['map-stat:hit:down'].landedZeroDebuff],[0,true]);
const tinyResist=resolve(tiny,likelyLegal,{statusOutcomes:outcomeFor(forecast(tiny,likelyLegal),'resisted')});
assert.equal(patch(tinyResist).status?.['map-stat:hit:down'],undefined);

const resist=resolve(attacker,protectedTarget,{statusOutcomes:outcomeFor(base,'resisted')});
assert.ok(resist.used,resist.error);
assert.equal(patch(resist).hp,10000-baseDamage);
assert.equal(patch(resist).status?.['map-stat:hit:down'],undefined);
assert.match(resist.log.join(' '),/resisted .* on hit/);
const miss=resolve(attacker,protectedTarget,{hitOutcome:'miss'});
assert.ok(miss.used,miss.error); assert.equal(patch(miss),undefined);
const zero={...protectedTarget,status:{'map-stat:debuff-res':{delta:100,turns:3}}};
const zeroCase=forecast(attacker,zero);
assert.equal(zeroCase.statDebuffs[0].chance,0);
const never=resolve(attacker,zero,{statusOutcomes:outcomeFor(zeroCase)});
assert.ok(never.used,never.error);assert.equal(patch(never).status?.['map-stat:hit:down'],undefined);
const expired={...protectedTarget,status:{'map-stat:debuff-res':{delta:30,turns:0}}};
assert.equal(forecast(attacker,expired).statDebuffs,undefined);
assert.equal(patch(resolve(attacker,expired)).status['map-stat:hit:down'].delta,-25);
const probabilityFixture={...falcon,battle:{...falcon.battle,postHitPowerDebuffs:[{...accuracy,probability:50}]}};
assert.equal(forecast({...attacker,report:{...attacker.report,moves:[probabilityFixture]}},protectedTarget).statDebuffs[0].chance,20);
const aileen=await member({unit:'UN_LW_P_AILT'});
const opening=aileen.mapMoves.find(r=>r.id==='SK_LW_AILT_M_2');
assert.ok(opening,'Soil Works with archived before-damage DEF Down');
const a={...attacker,report:{...attacker.report,moves:[opening]}};
const unit={...protectedTarget,report:{...protectedTarget.report,stats:{...stats,def:40,eea:25}}};
const preview=forecast(a,unit);
const before=preview.statDebuffs.find(e=>e.phase==='before'&&/DEF/i.test(e.name));
assert.ok(before,JSON.stringify(preview.statDebuffs));assert.equal(before.chance,70);
const picks=Object.fromEntries(preview.statDebuffs.map(row=>['b1:'+row.key,'resisted']));
const withBreak={...picks,['b1:'+before.key]:'landed'};
const broke=resolve(a,unit,{statusOutcomes:withBreak}),didNot=resolve(a,unit,{statusOutcomes:picks});
assert.ok(broke.used,broke.error);assert.ok(didNot.used,didNot.error);
assert.ok(patch(broke).hp<patch(didNot).hp,'only a landed opening break applies to this hit');
assert.ok(patch(broke).status['map-stat:def:down'].delta<0);
assert.equal(patch(didNot).status?.['map-stat:def:down'],undefined);
assert.equal(forecast(a,unit,{statusOutcomes:withBreak}).damage,10000-patch(broke).hp);
assert.equal(forecast(a,unit,{statusOutcomes:picks}).damage,10000-patch(didNot).hp);
const weakenedOpening={...unit,report:{...unit.report,stats:{...unit.report.stats,'debuff-weakening':25}}};
const opened=resolve(a,weakenedOpening,{statusOutcomes:withBreak});
assert.ok(opened.used,opened.error);
const openingUnscaled=patch(broke).status['map-stat:def:down'].delta;
assert.equal(patch(opened).status['map-stat:def:down'].delta,-Math.round(Math.abs(openingUnscaled)*.75));
assert.ok(patch(opened).hp>patch(broke).hp&&patch(opened).hp<patch(didNot).hp,
  'the triggering hit must use the weakened opening amount');
assert.equal(forecast(a,weakenedOpening,{statusOutcomes:withBreak}).damage,10000-patch(opened).hp);

const missedOpening=resolve(a,unit,{statusOutcomes:withBreak,hitOutcome:'miss'});
assert.ok(missedOpening.used,missedOpening.error);
assert.ok(patch(missedOpening).status['map-stat:def:down'].delta<0,'opening break rolls before accuracy');
assert.equal(patch(missedOpening).hp,undefined);
console.log('Debuff Resistance: native before-damage and after-hit rows use points, retain exact landed potency, ignore forged 0% outcomes, and model miss separately.');

// Prompto's real no-hit-roll TP command links DEF and SPR together, separately from ATK and MAG.
const prompto=await member({unit:'UN_FF15_P_PRMT',subjob:'main'});
const stars=prompto.mapMoves.find(m=>m.name==='Starshell');
const tpCaster={...attacker,report:{...attacker.report,moves:[stars]}};
const tpTarget={...protectedTarget,x:3};
const starsPreview=forecast(tpCaster,tpTarget);
assert.equal(starsPreview.statDebuffs.length,2,JSON.stringify(starsPreview));
assert.ok(starsPreview.statDebuffs.every(r=>r.phase==='resolve'&&r.chance===70));
assert.equal(resolve(tpCaster,tpTarget).used,false);
const chooseStars=fn=>Object.fromEntries(starsPreview.statDebuffs.map(r=>['b1:'+r.key,fn(r)]));
const loseTp=resolve(tpCaster,tpTarget,{statusOutcomes:chooseStars(()=> 'resisted')});
assert.ok(loseTp.used,loseTp.error);
assert.equal(patch(loseTp,'a1').tp,100-stars.battle.tp);
assert.equal(patch(loseTp,'a1').uses[stars.id],1);
assert.equal(patch(loseTp),undefined);
const starsLand=resolve(tpCaster,tpTarget,{statusOutcomes:chooseStars(r=>/DEF/i.test(r.name)?'landed':'resisted')});
assert.ok(starsLand.used,starsLand.error);
assert.equal(patch(starsLand).status['map-stat:def:down'].delta,-20);
assert.equal(patch(starsLand).status['map-stat:mnd:down'].delta,-20);
assert.equal(patch(starsLand).status['map-stat:mag:down'],undefined);
assert.equal(patch(starsLand).hp,undefined);

// A one-hit SPR break shares the roll, but must not create a timed status.
const addison=await member({unit:'UN_ADSN_P_ADSN'});
const fake=addison.mapMoves.find(r=>r.name==='Rhythmic Fake');
const cantor={...attacker,report:{...attacker.report,moves:[fake]}};
const magicGuard={...protectedTarget,report:{...protectedTarget.report,stats:{...stats,mnd:55}}};
const fakePreview=forecast(cantor,magicGuard);
assert.match(fakePreview.statDebuffs[0].name,/SPR.*this hit/);
const localLand=resolve(cantor,magicGuard,{statusOutcomes:outcomeFor(fakePreview)});
const localFail=resolve(cantor,magicGuard,{statusOutcomes:outcomeFor(fakePreview,'resisted')});
assert.ok(localLand.used,localLand.error);assert.ok(localFail.used,localFail.error);
assert.ok(patch(localLand).hp<patch(localFail).hp);
assert.ok(!Object.keys(patch(localLand).status??{}).some(k=>k.startsWith('map-stat:mnd')));
assert.equal(fakePreview.damage,10000-patch(localFail).hp);
console.log('Direct TP Debuff Resistance and damage-window-only SPR resistance use the same source-aware outcomes.');

// Rude's real status-linked rider rolls only if Charm lands. Resisting
// the linked stat does not rewind or weaken the independent ailment.
const rude=await member({unit:'UN_FF7R_P_RUDE',subjob:'JB_LW_THI_DARK'});
const heart=rude.mapMoves.find(r=>r.name==='Steal Heart');
const thief={...attacker,report:{...attacker.report,moves:[heart]}};
const charmTarget={...protectedTarget,report:{...protectedTarget.report,stats:{...stats,cch:0}}};
const noCharm=forecast(thief,charmTarget,{statusOutcomes:{b1:'resisted'}});
assert.equal(noCharm.statDebuffs,undefined);
const charmForecast=forecast(thief,charmTarget,{statusOutcomes:{b1:'landed'}});
assert.match(charmForecast.statDebuffs[0].name,/Area Attack Res/i);
assert.equal(charmForecast.statDebuffs[0].chance,70);
const charmLand=resolve(thief,charmTarget,{statusOutcomes:{b1:'landed',...outcomeFor(charmForecast)}});
assert.ok(charmLand.used,charmLand.error);
assert.equal(patch(charmLand).status.charm.turns,3);
const linked=Object.values(patch(charmLand).status).find(s=>s.requiresStatus==='charm');
assert.equal(linked.delta,-15);
const charmOnly=resolve(thief,charmTarget,{statusOutcomes:{b1:'landed',...outcomeFor(charmForecast,'resisted')}});
assert.ok(charmOnly.used,charmOnly.error);
assert.equal(patch(charmOnly).status.charm.turns,3);
assert.ok(!Object.values(patch(charmOnly).status).some(s=>s.requiresStatus==='charm'));
console.log('A linked stat rider rolls only after the triggering ailment lands and cannot undo the ailment when resisted.');

const delita=await member({unit:'UN_FFT_P_DELT',subjob:'main'});
const meditate=delita.mapMoves.find(x=>x.id==='SK_FFT_DELT_S_4');
const meditating={...attacker,report:{...delita,moves:[meditate]}};
assert.ok(meditate?.battle.effectsPlan.some(s=>s.effect?.key==='debuff-weakening'&&s.effect.amount===40&&s.effect.turns===4));
const med=resolveMapAction(battle(meditating,target),{moveId:meditate.id,targetKey:'a1'});
assert.ok(med.used,med.error);
const granted=patch(med,'a1').status['map-stat:debuff-weakening'];
assert.deepEqual([granted.delta,granted.turns],[40,4]);
const afterMeditate={...protectedTarget,status:{...protectedTarget.status,'map-stat:debuff-weakening':granted}};
const benefited=resolve(attacker,afterMeditate,{statusOutcomes:outcomeFor(forecast(attacker,afterMeditate))});
assert.equal(patch(benefited).status['map-stat:hit:down'].delta,-15);
console.log('Debuff Weakening: Meditate grant, exact percentage, complete magnitude nullification, and separate 70% resistance roll.');
const resnick=await member({unit:'UN_LW_P_RSNC_02',subjob:'main'});
const memories=resnick.mapMoves.find(x=>x.id==='SK_LB_LW_RSNC_02_B');
assert.ok(memories,'equipped archive enhancement');
assert.equal(memories.battle.effectsFullyModeled,false);
const beach={...attacker,report:{...resnick,stats,element:8,moves:[memories]}};
const hurt={...target,key:'a2',side:'a',x:2,hp:5000,status:{'map-stat:def:down':{delta:-20,turns:2}}};
const rival={...target,x:3};
const heal=resolveMapAction({...battle(beach,rival),units:[beach,hurt,rival]},{moveId:memories.id,targetKey:'a2'});
assert.ok(heal.used,heal.error);
assert.equal(patch(heal,'a1').ap,31);
assert.equal(patch(heal,'a1').uses[memories.id],1);
assert.ok(patch(heal,'a2').hp>hurt.hp);
assert.equal(patch(heal,'a2').status['map-stat:def:down'],undefined);
const bonus=patch(heal,'a2').status['map-stat:debuff-weakening'];
assert.deepEqual([bonus.delta,bonus.turns],[20,3]);
assert.equal(patch(heal,'b1'),undefined);
console.log('Fleeting Summer Memories: one AP/use payment, allies-only cleanse/heal, timed weakening, and remaining weakness lanes disclosed.');

const leela=await member({unit:'UN_LW_P_RYER_03',subjob:'main'});
const freeze=leela.mapMoves.find(m=>m.id==='SK_LW_RYER_03_EN_A_01');
const weakDown=freeze?.battle.postHitPowerDebuffs?.find(row=>row.key==='debuff-weakening');
assert.deepEqual([weakDown?.sourceId,weakDown?.amount,weakDown?.turns],['BUFF_LW_RYER_03_EN_A_01',-50,3]);
const iceCaster={...attacker,report:{...attacker.report,moves:[freeze]}};
const half={...protectedTarget,x:3,report:{...protectedTarget.report,stats:{...stats,'debuff-weakening':50,def:40,eea:25}}};
const deepAim={moveId:freeze.id,targetKey:'b1',hitOutcome:'hit'};
const deepBoard=battle(iceCaster,half);
const deepForecast=previewMapAction(deepBoard,deepAim).targets[0];
const deepRoll=deepForecast.statDebuffs.find(r=>/Weakening/.test(r.name));
assert.equal(deepRoll.chance,70);
const deep=(outcomes)=>{
  const issued=resolveMapAction(deepBoard,{...deepAim,...outcomes});
  assert.ok(issued.used,issued.error);
  return issued.cast?resolvePendingMapCast(deepBoard,issued.cast,{hitOutcome:'hit',...outcomes}):
    issued;
};
const deepLand=deep({statusOutcomes:{['b1:'+deepRoll.key]:'landed'}});
assert.ok(deepLand.used,deepLand.error);
assert.equal(patch(deepLand).status['map-stat:debuff-weakening:down'].delta,-50);
assert.equal(effectiveReport({...half,...patch(deepLand)}).stats['debuff-weakening'],0);
const deepMiss=deep({hitOutcome:'miss'});
assert.ok(deepMiss.used,deepMiss.error);
assert.equal(patch(deepMiss),undefined);
const deepResist=deep({statusOutcomes:{['b1:'+deepRoll.key]:'resisted'}});
assert.ok(deepResist.used,deepResist.error);
assert.equal(patch(deepResist).status?.['map-stat:debuff-weakening:down'],undefined);
assert.equal(patch(deepLand).hp,patch(deepResist).hp,'on-hit reduction does not retroactively change damage');

const rafale=await member({unit:'UN_LW_P_RFAL',subjob:'main'});
const blade=rafale.mapMoves.find(m=>m.id==='SK_LW_ASS_M_3_RFAL')??rafale.mapMoves.find(m=>m.id==='SK_LW_EC_ASS_C_04C');
const openWeak=blade?.battle.preHitElementDebuffs?.find(row=>row.key==='debuff-weakening');
assert.deepEqual([openWeak?.sourceId,openWeak?.amount,openWeak?.turns],['BUFF_LW_ASS_M_3_RFAL_T_1',-50,3]);
const combo={...opening,battle:{...opening.battle,preHitElementDebuffs:[...opening.battle.preHitElementDebuffs,openWeak]}};
const carrier={...a,report:{...a.report,moves:[combo]}};
const seen=forecast(carrier,half);
const droll=seen.statDebuffs.find(r=>r.phase==='before'&&/DEF/.test(r.name));
const wroll=seen.statDebuffs.find(r=>r.phase==='before'&&/Weakening/.test(r.name));
assert.deepEqual([droll.chance,wroll.chance],[70,70]);
const omitWeak=Object.fromEntries(seen.statDebuffs.map(r=>['b1:'+r.key,r===wroll?'resisted':'landed']));
const bothWeak={...omitWeak,['b1:'+wroll.key]:'landed'};
const down=resolve(carrier,half,{statusOutcomes:bothWeak}), keep=resolve(carrier,half,{statusOutcomes:omitWeak});
assert.ok(down.used,down.error);assert.ok(keep.used,keep.error);
assert.equal(patch(down).status['map-stat:def:down'].delta,openingUnscaled);
assert.equal(patch(keep).status['map-stat:def:down'].delta,-Math.round(-openingUnscaled*.5));
assert.equal(forecast(carrier,half,{statusOutcomes:bothWeak}).damage,10000-patch(down).hp);
assert.ok(patch(down).hp<patch(keep).hp,'same-window landed Weakening Down changes this hit through the DEF break');

const hitCombo={...falcon,battle:{...falcon.battle,postHitPowerDebuffs:[accuracy,weakDown]}};
const postCarrier={...attacker,report:{...attacker.report,moves:[hitCombo]}};
const nearHalf={...half,x:2};
const postRead=forecast(postCarrier,nearHalf);
const postPicks=Object.fromEntries(postRead.statDebuffs.map(r=>['b1:'+r.key,'landed']));
const post=resolve(postCarrier,nearHalf,{statusOutcomes:postPicks});
assert.ok(post.used,post.error);
assert.equal(patch(post).status['map-stat:hit:down'].delta,-25);
assert.equal(patch(post).status['map-stat:debuff-weakening:down'].delta,-50);
console.log('Signed Weakening Down: exact Rafale and Little Leela sources, independent resistance, and before/on-hit sibling ordering.');

const sharedCarrier={...postCarrier,report:{...postCarrier.report,moves:[{...hitCombo,battle:{
 ...hitCombo.battle,postHitPowerDebuffs:[accuracy,{...weakDown,sourceId:accuracy.sourceId}]}}]}};
const sharedRead=forecast(sharedCarrier,nearHalf);
assert.equal(sharedRead.statDebuffs.length,1,'same archive source stays a single roll across the execution split');
const sharedMiss=resolve(sharedCarrier,nearHalf,{statusOutcomes:outcomeFor(sharedRead,'resisted')});
assert.ok(sharedMiss.used,sharedMiss.error);
assert.equal(patch(sharedMiss).status?.['map-stat:hit:down'],undefined);
assert.equal(patch(sharedMiss).status?.['map-stat:debuff-weakening:down'],undefined);
const ramada=await member({unit:'UN_LW_P_RAMD_02',subjob:'main'});
const triad=ramada.mapMoves.find(m=>m.id==='SK_LW_RAMD_02_M_2');
assert.equal(triad?.battle.effectsFullyModeled,true);
const triadUser={...attacker,report:{...attacker.report,moves:[triad]}};
const triadBoard=battle(triadUser,nearHalf);
const triadAim={moveId:triad.id,targetKey:'b1',hitOutcome:'hit'};
const triadRead=previewMapAction(triadBoard,triadAim).targets[0];
assert.deepEqual(triadRead.statDebuffs.map(r=>[r.phase,r.chance]),[['before',70],['after',70]]);
const triadPicks=Object.fromEntries(triadRead.statDebuffs.map(r=>['b1:'+r.key,'landed']));
const triadIssued=resolveMapAction(triadBoard,{...triadAim,statusOutcomes:triadPicks});
assert.ok(triadIssued.used,triadIssued.error);
const triadHit=triadIssued.cast?resolvePendingMapCast(triadBoard,triadIssued.cast,{hitOutcome:'hit',statusOutcomes:triadPicks}):triadIssued;
assert.ok(triadHit.used&&!triadHit.fizzle,triadHit.error??triadHit.log);
assert.equal(patch(triadHit).status['map-stat:crit-dmg-res:down'].delta,-10,'earlier Critical Damage Res break still uses 50% weakening');
assert.equal(patch(triadHit).status['map-stat:debuff-weakening:down'].delta,-40,'later Weakening Down cannot rescale the earlier break');
assert.equal(effectiveReport({...nearHalf,...patch(triadHit)}).stats['debuff-weakening'],10);
console.log('Malefic Triad applies its two effects in distinct windows without rescaling its earlier break.');
