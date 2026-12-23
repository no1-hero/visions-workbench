import {healingEstimate} from './battle-calculators.js';
// Hand-play scenario rules. No mutation, random draws, or hidden damage rules.
import {abilityStartingInputs,archivedDefenses,calculateWorkshopDamage,forecastCriticalDamage,forecastCriticalChance,forecastHitChance,
  forecastTargetEffectInput,moveAttackEffects,evaluateDamageState,evaluateTargetCountEffects,targetCountResDownRules,applyTargetCountStatusRates,statusLandingChance,panelDamageReduction,unitElementAffinity,targetKiller,mixedDamageMitigation,damageContextGuards} from './damage-calc.map-parity-v4.js';

const mapElementResKeys=['efi','eic','ewi','eea','eth','ewa','esh','eda'];
const statReport=unit=>unit?.report?.attacker??unit?.report;
const liveHpGate=(unit,min)=>{
  if(min==null)return true;
  const max=unit.maxHp??unit.maxHP??statReport(unit)?.stats?.hp;
  return Number.isFinite(max)&&max>0&&Number.isFinite(unit.hp)&&unit.hp*100>=max*min;
};
const survivalEffect=key=>key==='courage'||key==='reraise';
const liveSurvival=value=>value===true||Number.isInteger(value)&&value>0||
  Boolean(value&&typeof value==='object'&&(value.turns==null||value.turns>0));
const activeAilment=value=>value===true||value?.turns>0||value?.persistent===true;
function mapControlMode(status){
  const active=mapControlKeys.filter(key=>activeAilment(status?.[key])||Number.isInteger(status?.[key])&&status[key]>0)
    .sort((a,b)=>mapControlOrder(status[b])-mapControlOrder(status[a]));
  if(!active.length)return 'auto';
  // Old checkpoints with coexisting effects may not say which came last.
  if(active.length>1&&mapControlOrder(status[active[0]])===mapControlOrder(status[active[1]]))return 'unknown';
  return active[0];
}
function mapDecisionActor(unit){
  if(!unit)return unit;
  const control=mapControlMode(unit.status);
  return {...unit,control,commandSide:control==='charm'?(unit.side==='a'?'b':'a'):unit.side};
}
function mapPrimaryHpAbsorb(actor,battle,state){
  if(mapOperationSealed(actor,'hpAbsorption',state))return 0;
  const grant=actor.status?.['map-hp-absorb'];
  const bestowed=grant?.turns>0&&Number.isInteger(grant.rate)&&grant.rate>0&&grant.rate<=100?grant.rate:0;
  return Math.max(battle.hpDrainPercent??0,battle.kind==='damage'&&!battle.evocation&&!battle.resourceDrain?bestowed:0);
}
function mapLinkedGate(unit,key){
  if(Array.isArray(key))return key.some(name=>mapLinkedGate(unit,name));
  if(key==='float'&&unit.status?.floatInnate)return true;
  if(key==='courage'||key==='reraise')return liveSurvival(unit.status?.[key]);
  const state=unit.status?.[key];
  return state===true||finite(state)&&state>0||finite(state?.turns)&&state.turns>0;
}
const grantedSealLabels={barrier:'Barrier Destruction','barrier:physical':'Physical Barrier Destruction',debuffs:'Remove All Debuffs','apply-debuffs':'applying Debuffs',
  followUp:'Follow-up',spikeBreak:'Spike Destruction',hpAbsorption:'HP Absorption',courage:'Remove Courage',reraise:'Remove Reraise',
  protect:'Remove Protect',shell:'Remove Shell',haste:'Remove Haste',dispel:'Remove All Buffs',
  'physical-boost':'Remove Physical Damage Boost','magic-boost':'Remove Magic Damage Boost'};
function mapOperationSealed(unit,lane,state){
  if(activeAilment(unit?.status?.['map-remove-seal:'+lane]))return true;
  if(!Object.hasOwn(grantedSealLabels,lane))return false;
  for(const aura of activeMapAuras(state,unit))if(aura.sealLanes?.includes(lane))return true;
  return false;
}
function applyMapSeals(target,rows,source,changes,patchFor,log){
  let status={...(changes.get(target.key)?.status??target.status)};
  const lanes=new Map();
  for(const {lane,turns} of rows){
    if(!Object.hasOwn(grantedSealLabels,lane)||!Number.isSafeInteger(turns)||turns<1||turns>6)continue;
    if((lanes.get(lane)??0)<turns)lanes.set(lane,turns);
  }
  let applied=false;
  for(const [lane,turns] of lanes){
    if(mapSealApplicationNullified(status,lane)){
      log.push(label(target)+' nullifies the '+grantedSealLabels[lane]+' seal.');
      continue;
    }
    applied=true;
    status=withMapTimedOperationSeal(status,lane,turns,source);
    log.push(label(target)+' is sealed from '+grantedSealLabels[lane]+' for '+turns+' turns.');
  }
  if(applied)patchFor(target.key,{status});
}
export const mapDisableReason=unit=>activeAilment(unit?.status?.disable)?'Disable prevents actions, but movement is available.':'';
const activeStatLanes=unit=>{
  const lanes=new Map();
  const toaded=activeAilment(unit.status?.toad);
  for(const [id,row] of Object.entries(unit.status??{}))
    if((id.startsWith('map-stat:')||id.startsWith('map-boost:'))&&(row?.turns>0||row?.requiresCourage&&row.turns==null||row?.requiresStatus&&row.turns==null)&&Number.isFinite(row.delta)&&liveHpGate(unit,row.minHpPercent)&&(!row.requiresCourage||liveSurvival(unit.status?.courage))&&(!row.requiresStatus||mapLinkedGate(unit,row.requiresStatus))&&(!row.requiresProtectSource||unit.status?.protect?.grantMoveId===row.requiresProtectSource)&&(!row.requiresReraiseSource||unit.status?.reraise?.oncePerBattleKey===row.requiresReraiseSource)){
      const key=id.split(':')[1];
      if(toaded&&!(row.requiresToadSource&&unit.status?.toad?.source===row.requiresToadSource&&
        ['avd','all-attack-res'].includes(key)&&row.delta<0))continue;
      const lane=lanes.get(key)??{up:0,ordinaryUp:0,boostUp:0,down:0};
      if(row.delta<0)lane.down=Math.min(lane.down,row.delta);
      else if(id.startsWith('map-boost:'))lane.boostUp=Math.max(lane.boostUp,row.delta);
      else lane.ordinaryUp=Math.max(lane.ordinaryUp,row.delta);
      lane.up=lane.ordinaryUp+lane.boostUp;
      lanes.set(key,lane);
    }
  return lanes;
};
const activeStatBonuses=unit=>Object.fromEntries([...activeStatLanes(unit)].map(([key,{up,down}])=>[key,up+down]));
// All AP consumers use the same integer payment. Buffs applied by this
// command cannot retroactively discount it; a queued command paid on reserve.
function mapApCost(actor,battle){
  if(!nonnegative(battle.ap))return null;
  const reduction=activeStatBonuses(actor)['ap-cost-reduction']??0;
  return battle.ap-Math.floor(battle.ap*Math.min(100,reduction)/100);
}
// Only the provider owns an aura status. Recipients are derived on demand so
// moving either unit, KO, and expiration all update the same forecast.
function* activeMapAuras(state,unit){
  const panel=state&&alive(unit)&&findTile(state,unit);
  if(!panel)return;
  for(const provider of unitsOf(state)){
    if(!alive(provider))continue;
    const origin=findTile(state,provider);
    if(!origin)continue;
    const includes=aura=>shapeValid(aura?.area,[1])&&targetAllowed(provider,unit,aura.side)&&
      (provider.key!==unit.key||aura.allowSelf)&&geometry(origin,panel,aura.area);
    for(const aura of statReport(provider)?.battle?.openingOperationAuras??[])
      if(aura?.turns==null&&aura.side==='enemy'&&aura.sealLanes?.length&&!aura.grants?.length&&includes(aura))yield aura;
    for(const [key,aura] of Object.entries(provider.status??{})){
      if(key.startsWith('map-aura:')&&aura?.turns>0&&includes(aura))yield aura;
    }
  }
}
function auraStatBonuses(state,unit,lanes){
  const bonuses=new Map(),conflicts=new Set();
  for(const aura of activeMapAuras(state,unit)){
    for(const grant of aura.grants??[]){
      // Same-lane aura stacking is not verified. Never approximate it as a
      // sum or strongest-wins when the combat result depends on the lane.
      const own=lanes.get(grant.key);
      if(bonuses.has(grant.key)||grant.amount>0&&own?.ordinaryUp||grant.amount<0&&own?.down)
        conflicts.add(grant.key);
      else bonuses.set(grant.key,grant.amount);
    }
  }
  for(const key of conflicts)bonuses.delete(key);
  return {bonuses,conflicts};
}
const mapHideFlowerOffset=unit=>!activeAilment(unit.status?.toad)&&unit.status?.['flower-hate-down']?.amount===-6?-6:0;
const mapHateBase=unit=>Number.isSafeInteger(unit.battleHate)?unit.battleHate:(statReport(unit)?.stats?.hate??0);
const mapCurrentHate=unit=>mapHateBase(unit)+mapHideFlowerOffset(unit);
export function effectiveReport(unit,state) {
  const report=statReport(unit);
  if(!report?.stats)return report;
  const stats={...report.stats},offense={...report.offense},lanes=activeStatLanes(unit);
  if(Number.isInteger(unit.battleBravery))stats.brv=unit.battleBravery;
  if(Number.isInteger(unit.battleFaith))stats.fai=unit.battleFaith;
  const bonuses=Object.fromEntries([...lanes].map(([key,{up,down}])=>[key,up+down]));
  const auras=activeAilment(unit.status?.toad)?{bonuses:[],conflicts:[]}:auraStatBonuses(state,unit,lanes);
  for(const [key,value] of auras.bonuses)bonuses[key]=(bonuses[key]??0)+value;
  for(const [combined,keys] of [
    ['all-element-res',mapElementResKeys],
    ['all-attack-res',['asl','api','abl','ash','ama']]
  ]){
    const value=bonuses[combined];
    if(!finite(value))continue;
    const all=lanes.get(combined);
    const up=all?.ordinaryUp??Math.max(0,value),down=all?.down??Math.min(0,value);
    delete bonuses[combined];
    for(const key of keys){
      const lane=lanes.get(key);
      bonuses[key]=(bonuses[key]??0)+Math.max(0,up-(lane?.ordinaryUp??0))+Math.min(0,down-(lane?.down??0));
    }
  }
  const aliases={'physical-dr':'pdr','magic-dr':'mdr'};
  for(const [key,bonus] of Object.entries(bonuses)){
    const attribute=({'physical-boost':'Physical Damage Boost','magic-boost':'Magic Damage Boost','healing-power':'Healing Power',
      'type-chain-res':'Type Chain Resistance','element-chain-res':'Elemental Chain Resistance','man-eater':'Man Eater','human-res':'Human Res'})[key];
    const legacy=({'type-chain-res':'Type Chain Res','element-chain-res':'Elemental Chain Res'})[key];
    if(attribute)offense[attribute]=(offense[attribute]??offense[legacy]??0)+bonus;
    else if(key==='brv'||key==='fai')stats[key]=Math.max(0,Math.min(100,(stats[key]??97)+bonus));
    else stats[key]=(stats[key]??stats[aliases[key]]??0)+bonus;
  }
  if(Number.isSafeInteger(unit.battleHate)||mapHideFlowerOffset(unit))stats.hate=mapCurrentHate(unit);
  if(Number.isFinite(unit.agi))stats.spd=unit.agi+(bonuses.spd??0);
  return {...report,stats,offense,auraConflicts:[...auras.conflicts]};
}
const point=(a,b)=>a?.x===b?.x&&a?.y===b?.y;
const finite=Number.isFinite;
const nonnegative=v=>Number.isInteger(v)&&v>=0;
const label=unit=>unit?.name||statReport(unit)?.name||unit?.key||'Unit';
const alive=unit=>finite(unit?.hp)&&unit.hp>0;
const missesFloat=(battle,unit)=>battle.excludesFloat===true&&(unit.status?.floatInnate===true||activeAilment(unit.status?.float));
function mapBarrierLanes(status){
  const original=status?.barrier;
  const timed=Object.fromEntries(['physical','magical','all'].flatMap(scope=>{
    const row=status?.['map-timed-barrier:'+scope];
    return row?.turns>0?[[scope,row]]:[];
  }));
  return {...timed,...(status?.barriers??{}),...((original?.hits>0||original?.capacity>0)?
    {[original.scope??'all']:{...original,scope:original.scope??'all'}}:{})};
}
function mapBarrierStatus(status,lanes){
  const values=Object.values(lanes),hit=values.filter(row=>row.turns==null);
  const {barriers:old,barrier,...rest}=status??{};
  for(const key of Object.keys(rest))if(key.startsWith('map-timed-barrier:'))delete rest[key];
  for(const row of values)if(row.turns>0)rest['map-timed-barrier:'+row.scope]=row;
  return hit.length>1?{...rest,barrier:null,barriers:hit.reduce((all,row)=>({...all,[row.scope]:row}),{})}:
    {...rest,barrier:hit[0]??null,...(old?{barriers:{}}:{})};
}

const unitsOf=state=>Array.isArray(state?.units)?state.units:Object.values(state?.units??{});
const findTile=(state,pos)=>(state?.terrain??[]).find(tile=>point(tile,pos)&&!tile.blocked&&finite(tile.z));
const shape=(type,dx,dy)=>{
  if(type===0||type===10)return dx===0||dy===0?dx+dy:Infinity; // cross of aim directions
  if(type===1)return dx+dy; // diamond
  if(type===2)return Math.max(dx,dy); // square
  if(type===5)return dx===dy?dx:Infinity; // diagonals
  if(type===6)return dx<=1&&dy<=1?Math.max(dx,dy):dx===2&&dy===2?2:Infinity; // 3×3 box and four outer diagonal tips
  return Infinity;
};
const geometry=(source,target,record)=>{
  const dx=Math.abs(source.x-target.x),dy=Math.abs(source.y-target.y),height=Math.abs(source.z-target.z);
  const distance=shape(record.shape,dx,dy);
  return distance<Infinity&&distance>=(record.minimum??0)&&distance<=record.radius&&height<=record.height;
};
const shapeValid=(g,types)=>g&&types.includes(g.shape)&&finite(g.radius)&&g.radius>=0&&finite(g.height)&&g.height>=0;
function clearLine(state,source,target,piercesUnits=false) {
  // Line-of-sight uses occupied cells for straight shots, never arc shots.
  // Endpoint height is already checked by aim geometry. Intervening panels
  // at the caster’s height allow a declared straight line.
  const dx=target.x-source.x,dy=target.y-source.y;
  if(dx&&dy&&Math.abs(dx)!==Math.abs(dy))return false;
  const length=Math.max(Math.abs(dx),Math.abs(dy));
  for(let n=1;n<length;n++){
    const pos={x:source.x+n*Math.sign(dx),y:source.y+n*Math.sign(dy)};
    const tile=findTile(state,pos);
    if(!tile||tile.z!==source.z||!piercesUnits&&unitsOf(state).some(unit=>alive(unit)&&point(unit,pos)))return false;
  }
  return true;
}
// The acting command can have a temporary allegiance. Original teams still
// own victory, gauges, and passives; the underlying unit is never moved.
const commandSide=actor=>actor.commandSide??actor.side;
const commandAlly=(actor,other)=>actor.key===other.key||commandSide(actor)===other.side;
function targetAllowed(actor,other,side,battle){
  if(!['a','b'].includes(other.side))return false;
  if(side==='ko-ally')return commandAlly(actor,other)&&other.hp===0;
  if(!alive(other))return false;
  if(battle?.recipientCondition==='male-ally'&&(typeof mapArchiveMaleAllies==='undefined'||!mapArchiveMaleAllies.has(statReport(other)?.id)))return false;
  if(side==='self')return actor.key===other.key;
  if(side==='ally')return commandAlly(actor,other);
  if(side==='any')return true;
  return side==='enemy'&&actor.key!==other.key&&(!commandAlly(actor,other)||battle?.normal&&actor.control==='confusion');
}
// One resource plan, shared by eligibility, preview and execution. Keep
// fractional costs out and distinguish confirmed rejection from a held case.
function mapHpPayment(actor,battle) {
  const percent=battle.hpCostPercent;
  if(percent==null)return {cost:0};
  if(battle.cast!=='instant'||!Number.isInteger(percent)||percent<1||percent>100)
    return {error:'The move’s HP cost or payment timing has not been verified.'};
  const max=actor.maxHp??actor.maxHP;
  if(!Number.isSafeInteger(max)||max<=0||!Number.isSafeInteger(actor.hp)||actor.hp<1||actor.hp>max||!Number.isSafeInteger(max*percent))
    return {error:'Known current and Max HP are required to use this move.'};
  const cost=max*percent/100;
  if(actor.hp<=cost)return {error:battle.rejectLethalHpCost?'Not enough HP to pay this cost and survive.':
    'Not enough HP to pay this cost and survive. Low-HP payment is not verified.'};
  if(!Number.isSafeInteger(cost))return {error:'Fractional HP-cost rounding is not verified for this Max HP.'};
  return {cost,hp:actor.hp-cost};
}
function withPaidHp(state,actor,targets,payment) {
  if(!payment.cost)return {state,actor,targets};
  const updated={...actor,hp:payment.hp};
  const refresh=unit=>unit.key===actor.key?updated:unit;
  return {actor:updated,state:{...state,units:unitsOf(state).map(refresh)},targets:targets.map(refresh)};
}
function mapGaugeRecoveryReason(actor,battle,gauge){
  const report=statReport(actor);
  if(battle.gaugeRecovery!==25||battle.cast!=='instant'||battle.targetSide!=='self')return 'This Evocation Gauge gain is not verified.';
  if(!finite(gauge)||gauge<0||gauge>100)return 'Set the preview Evocation Gauge to a known value.';
  if(gauge===100)return 'Casting this skill on an already-full Evocation Gauge is not verified.';
  if(report?.battle?.hasEvocationGaugeModifiers!==false||report.approximateLoadout||
    report?.stats?.['evocation-gauge']||activeStatBonuses(actor)['evocation-gauge']||commandSide(actor)!==actor.side)
    return 'Direct recovery with Evocation Gauge Boost or uncertain team ownership is not verified.';
  return '';
}
function activeMoveReason(actor,battle,move,evocationGauge,reserved=false) {
  if(activeAilment(actor.status?.petrify))return 'Petrify prevents actions.';
  if(!reserved&&mapDisableReason(actor))return mapDisableReason(actor);
  if(!reserved&&actor.control==='unknown')return 'The checkpoint does not record which active control status was applied last.';
  if(!reserved&&(actor.control==='confusion'||actor.control==='berserk')&&!battle?.normal)
    return 'Only basic attacks are available under '+(actor.control==='confusion'?'Confusion.':'Berserk.');
  if(!reserved&&activeAilment(actor.status?.sleep))return 'Sleep prevents actions.';
  if(activeAilment(actor.status?.toad)&&!battle?.normal&&battle?.manualStatus?.key!=='toad')
    return 'Toad only allows movement, its basic attack, and the Toad spell.';
  if((battle?.approachAttack||battle?.landingSupport&&!battle.landingSupport.allowsImmobilized)&&activeAilment(actor.status?.immobilize))return 'Relocation while Immobilized is not verified.';
  if(battle?.unsupported)return typeof battle.unsupported==='string'?battle.unsupported:'Part of this move is not modeled.';
  if(!battle)return 'The archive has no battle-action metadata for this move.';
  if(battle.cast!=='instant'&&(battle.cast!=='pending'||!finite(battle.castSpeed)||battle.castSpeed<=0))
    return 'Cast speed has not been verified.';
  if(battle.cast==='pending'&&battle.evocation)return 'Delayed Evocation is not modeled.';
  if(!['damage','heal','buff','status','revive'].includes(battle.kind))return 'This action type has not been mapped.';
  if(!['enemy','ally','self','any','ko-ally'].includes(battle.targetSide)||battle.kind==='damage'&&!['enemy','any'].includes(battle.targetSide)&&!
    (battle.casterAttackArea===true&&battle.targetSide==='self'&&(battle.affectedSide==='enemy'||battle.affectedSide==='any'&&battle.allowAffectSelf===false)&&move.targeting?.area?.radius>0))return 'Target side is not verified for this move.';
  if(!nonnegative(battle.ap)||!nonnegative(battle.tp))return 'The move’s AP/TP cost has not been verified.';
  const hpPayment=mapHpPayment(actor,battle);
  if(hpPayment.error)return hpPayment.error;
  if(!(Number.isInteger(battle.uses)&&battle.uses>0||battle.uses===null&&(battle.unlimited===true||battle.normal===true)))return 'The move’s use limit has not been verified.';
  if(!reserved&&battle.uses!==null&&(actor.uses?.[move.id]??0)>=battle.uses)return 'No uses remaining.';
  const ap=mapApCost(actor,battle);
  if(!reserved&&ap&&(!finite(actor.ap)||actor.ap<ap))return 'Not enough known AP.';
  if(!reserved&&battle.tp&&(!finite(actor.tp)||actor.tp<battle.tp))return 'Not enough known TP.';
  if(battle.evocation&&evocationGauge!==100)return 'Set the preview Evocation Gauge to 100% to use this move.';
  if(battle.gaugeRecovery!=null){const reason=mapGaugeRecoveryReason(actor,battle,evocationGauge);if(reason)return reason;}
  if(battle.holdActiveProtect&&mapLinkedGate(actor,'protect'))return 'Replacing active Protect and its linked effects is not verified.';
  if(move.targeting?.maxTargets>1&&!battle.multiTargetVerified)return 'Independent multi-target selection is not modeled for this move.';
  const {range,area}=move.targeting??{};
  if(battle.targetSide!=='self'&&!shapeValid(range,battle.directionalLine?(battle.throughTarget?[0,1]:[10,11,13,14]):[0,1,2]))return 'Range shape or height has not been verified.';
  if(area?.radius>0&&(!shapeValid(area,[0,1,2,3,5,6])||area.shape===6&&area.radius!==2||area.minimum||area.shape===3&&![undefined,1,2].includes(area.width)))return 'Effect-area shape or height has not been verified.';
  if(battle.kind==='damage'&&(!(['physical','magical','mixed'].includes(move.mode)||move.mode==='skip'&&(move.baseStat==='hp'||['ap','tp'].includes(move.baseStat)&&battle.resourceDrain===move.baseStat))||move.formulaKnown!==true||
    !finite(move.modifier)||!Array.isArray(move.weights)||!Number.isInteger(move.attackType)||move.attackType<0||move.attackType>5||
    !Number.isInteger(move.element)))return 'Damage type, element or weighted scaling has not been verified.';
  if(battle.kind==='damage'&&move.hits>1&&!(finite(move.hitRate)&&move.hitRate>0)&&!battle.equalHitSharesVerified)return 'Per-hit damage shares are not verified.';
  if(battle.kind==='heal'&&!(finite(battle.healMaxHpPercent)&&battle.healMaxHpPercent>0&&battle.healMaxHpPercent<=100)&&
    !(finite(battle.healMagModifier)&&battle.healMagModifier>0&&finite(statReport(actor)?.stats?.mag)))
    return 'Healing potency or scaling has not been verified.';
  if(battle.kind==='revive'&&(!Number.isInteger(battle.reviveHpPercent)||battle.reviveHpPercent<1||battle.reviveHpPercent>100||
    !Number.isInteger(battle.reviveBaseRate)||battle.reviveBaseRate<1||battle.reviveBaseRate>100))return 'Revival potency or base chance is not verified.';
  if(!battle.gaugeRecovery&&(battle.kind==='buff'||battle.kind==='heal'&&battle.effects?.length)&&(!battle.effectsPlan?.length&&!battle.effects?.length||(battle.effects??[]).some(effect=>!['haste','slow','stat','protect','shell','courage','reraise','pre-reraise-removal','flower-hate-trigger','after-hit-heal','map-ap-auto-restore',mapMaxHpEffect,'dispelGuard','regen','float','ailment-immunity','nullifyGuaranteed'].includes(effect.status)||effect.status==='ailment-immunity'&&!effect.key||effect.status==='stat'&&(!effect.key||!finite(effect.amount)||
      effect.minHpPercent!=null&&(effect.key!=='aar'||!Number.isInteger(effect.minHpPercent)||effect.minHpPercent<0||effect.minHpPercent>100))||
    effect.status==='after-hit-heal'&&(!Number.isInteger(effect.rate)||effect.rate<1||effect.rate>100||!Number.isInteger(effect.threshold)||effect.threshold<10||effect.threshold>90)||
    ['protect','shell','reraise'].includes(effect.status)&&(!Number.isInteger(effect.rate)||effect.rate<1||effect.rate>100)||
    !((survivalEffect(effect.status)||['flower-hate-trigger','after-hit-heal','dispelGuard'].includes(effect.status)||effect.requiresCourage===true)&&effect.turns==null)&&(!Number.isInteger(effect.turns)||effect.turns<1)||effect.probability!==100)))
    return 'This buff’s duration or application is not modeled.';
  return '';
}
function actionRange(actor,move){
  const range=move.targeting?.range;
  const bonus=effectiveReport(actor)?.stats?.range;
  return move.battle?.rangeBoostApplies&&range&&finite(bonus)?{...range,radius:Math.max(range.minimum??0,range.radius+bonus)}:range;
}
// Range shape 2 is wider than an orthogonal cross but is not the
// same shape as the square effect area, despite sharing a raw index.
function rangeGeometry(source,target,range) {
  if(range?.shape!==2)return Boolean(range)&&geometry(source,target,range);
  const dx=Math.abs(source.x-target.x),dy=Math.abs(source.y-target.y),distance=Math.max(dx,dy);
  return distance<=range.radius&&distance>=(range.minimum??0)&&Math.min(dx,dy)<=1&&
    Math.abs(source.z-target.z)<=range.height;
}
const isFanRange=range=>[11,13].includes(range?.shape);
const directionalPanelAim=move=>move.battle?.directionalLine&&!move.battle?.selectedPiercing&&(move.battle.selectedLineEnd||isFanRange(move.targeting?.range)||move.targeting?.range?.width>1);
function directionFor(source,anchor,range,panel=false,throughTarget=false) {
  if(!source||!anchor||!range||point(source,anchor)||Math.abs(source.z-anchor.z)>range.height)return null;
  const x=anchor.x-source.x,y=anchor.y-source.y;
  // Piercing follows cardinal and exact diagonal rays; an off-axis anchor
  // must never be redirected to a different tile by using only its signs.
  if(throughTarget){
    const dx=Math.abs(x),dy=Math.abs(y),length=Math.max(dx,dy);
    if(dx&&dy&&(range.shape===0||dx!==dy)||length<(range.minimum??0)||length>range.radius)return null;
    return [Math.sign(x),Math.sign(y)];
  }
  if(range.shape===14){
    const dx=Math.abs(x),dy=Math.abs(y),forward=Math.max(dx,dy),side=Math.min(dx,dy);
    if(range.radius!==3||range.width!==2||forward>range.radius||dx===dy||
      side>(panel||forward<range.radius?0:range.width-1))return null;
    return dx>dy?[Math.sign(x),0]:[0,Math.sign(y)];
  }
  if(!isFanRange(range))return rangeGeometry(source,anchor,range)?[Math.sign(x),Math.sign(y)]:null;
  const dx=Math.abs(x),dy=Math.abs(y),forward=Math.max(dx,dy),side=Math.min(dx,dy);
  // A cardinal empty panel supplies a direction, not another damage recipient.
  // A first-row diagonal of the two-wing shape fits two directions and has
  // no automatic orientation: the player chooses a direction panel instead.
  if(forward>range.radius||forward<(range.minimum??0)||dx===dy||
    (panel?side!==0:range.shape===11?side!==1:false))return null;
  return dx>dy?[Math.sign(x),0]:[0,Math.sign(y)];
}
function inEffectArea(source,center,tile,area){
  if(area.shape!==3)return geometry(center,tile,area);
  // Shape 3 is a sideways line at its aim point; width 2 extends
  // that side-to-side strip forward by the recorded effect radius.
  const dx=Math.sign(center.x-source?.x),dy=Math.sign(center.y-source?.y);
  if(!dx&&!dy||dx&&dy)return false;
  const x=tile.x-center.x,y=tile.y-center.y;
  const forward=x*dx+y*dy, lateral=Math.abs(x*dy-y*dx);
  return Math.abs(center.z-tile.z)<=area.height&&lateral<=area.radius&&forward>=0&&
    forward<=(area.width===2?area.radius:0);
}
function areaRecipients(state,actor,move,center,footprint){
  const source=findTile(state,actor);
  const {battle,targeting:{area}}=move;
  if(footprint)for(const tile of state.terrain??[])
    if(!tile.blocked&&finite(tile.z)&&inEffectArea(source,center,tile,area))footprint.push({x:tile.x,y:tile.y});
  return unitsOf(state).filter(unit=>{
    const side=battle.affectedSide??battle.targetSide;
    if(missesFloat(battle,unit)||!targetAllowed(actor,unit,side)||actor.key===unit.key&&(side==='any'&&battle.allowAffectSelf!==true||side==='ally'&&battle.allowSelf===false))return false;
    const tile=findTile(state,unit);
    return tile&&inEffectArea(source,center,tile,area);
  });
}
// The move's landing panel is on a target-adjacent cardinal edge facing
// the caster. A tied legal panel is picked automatically; keep an explicit,
// stable X-edge first fallback until the live tie ordering is known.
function approachLanding(state,actor,target,move){
  if(!alive(target))return null;
  return approachLandingPanel(state,actor,findTile(state,target),move);
}
function approachLandingPanel(state,actor,dest,move){
  const approach=move.battle.approachAttack??move.battle.landingSupport;
  const source=findTile(state,actor);
  if(!approach||!source||!dest||point(source,dest))return null;
  const dx=Math.sign(source.x-dest.x),dy=Math.sign(source.y-dest.y);
  const choices=[...(dx?[[dx,0]]:[]),...(dy?[[0,dy]]:[])].flatMap(([x,y])=>{
    const tile=findTile(state,{x:dest.x+x,y:dest.y+y});
    if(!tile||Math.abs(tile.z-dest.z)>approach.height||Math.abs(tile.z-source.z)>approach.height||
      unitsOf(state).some(u=>u.key!==actor.key&&point(tile,u)))return [];
    return [{key:actor.key,x:tile.x,y:tile.y,z:tile.z,facing:x>0?'west':x<0?'east':y>0?'north':'south',
      distance:Math.abs(tile.x-source.x)+Math.abs(tile.y-source.y)}];
  }).sort((a,b)=>a.distance-b.distance);
  if(!choices.length)return null;
  const {distance,...landing}=choices[0];
  return landing;
}
function withApproach(state,actor,landing){
  if(!landing)return {state,actor};
  const moved={...actor,...landing};
  return {state:{...state,units:unitsOf(state).map(unit=>unit.key===actor.key?moved:unit)},actor:moved};
}
function supportLanding(state,actor,move,action){
  const rule=move.battle.landingSupport,source=findTile(state,actor);
  if(!rule||!source)return null;
  const range=actionRange(actor,move);
  const target=unitsOf(state).find(u=>u.key===action.targetKey);
  if(rule.approachTile){
    if(action.targetKeys!=null||action.tile&&action.targetKey||action.targetKey&&
      (!target||!targetAllowed(actor,target,move.battle.targetSide,move.battle)||target.key===actor.key))return null;
    const anchor=findTile(state,target??action.tile);
    if(!anchor||!rangeGeometry(source,anchor,range)||(!target&&unitsOf(state).some(u=>alive(u)&&point(u,anchor))))return null;
    return approachLandingPanel(state,actor,anchor,move);
  }
  if(target){
    if(rule.landOnly||action.tile||!targetAllowed(actor,target,'ally')||target.key===actor.key||
      !findTile(state,target)||!rangeGeometry(source,findTile(state,target),range))return null;
    return approachLanding(state,actor,target,move);
  }
  const tile=findTile(state,action.tile);
  if(rule.targetOnly||!tile||action.targetKey||action.targetKeys!=null||!rangeGeometry(source,tile,range)||Math.abs(source.z-tile.z)>rule.height||
    unitsOf(state).some(u=>point(u,tile))||move.battle.requiresLineCheck&&!clearLine(state,source,tile))return null;
  return {key:actor.key,x:tile.x,y:tile.y,z:tile.z,facing:actor.facing??'north'};
}
function supportLandingSelection(state,actor,move,action,footprint){
  const landing=supportLanding(state,actor,move,action);
  if(!landing)return null;
  const rule=move.battle.landingSupport;
  if(rule.effectBeforeLanding)return {landing,state,actor,targets:areaRecipients(state,actor,move,findTile(state,actor),footprint)};
  const adapted=withApproach(state,actor,landing);
  const center=rule.approachTile?findTile(state,action.tile??unitsOf(state).find(u=>u.key===action.targetKey)):landing;
  const targets=rule.targetOnly?unitsOf(adapted.state).filter(unit=>unit.key===action.targetKey):
    move.targeting?.area?.radius>0?areaRecipients(adapted.state,adapted.actor,move,center,footprint):[adapted.actor];
  return {landing,...adapted,targets};
}
function candidateTargets(state,actor,move){
  const battle=move.battle,source=findTile(state,actor);
  if(!source||!battle||battle.landingSupport?.landOnly)return [];
  if(battle.casterAttackArea)return (battle.allowCasterOnlyArea||areaRecipients(state,actor,move,source).length)?
    [{key:actor.key,name:label(actor),x:source.x,y:source.y,hitChance:null,requiresOutcome:true}]:[];
  return unitsOf(state).flatMap(unit=>{
    if(missesFloat(battle,unit)||!targetAllowed(actor,unit,battle.targetSide,battle)||unit.key===actor.key&&(battle.targetSide==='any'&&battle.allowSelf!==true||battle.targetSide==='ally'&&battle.allowSelf===false))return [];
    const tile=findTile(state,unit);
    if(battle.kind==='revive'&&unitsOf(state).some(other=>alive(other)&&point(other,unit)))return [];
    if(!tile||move.targeting?.area?.shape===3&&!inEffectArea(source,tile,tile,move.targeting.area)||battle.targetSide!=='self'&&!(battle.directionalLine?directionFor(source,tile,actionRange(actor,move),false,battle.throughTarget):rangeGeometry(source,tile,actionRange(actor,move)))||
      (battle.requiresLineCheck||battle.resourcePiercingLine||battle.selectedLineEnd)&&!clearLine(state,source,tile,battle.resourcePiercingLine||battle.selectedLineEnd))return [];
    const landing=battle.landingSupport?supportLanding(state,actor,move,{targetKey:unit.key}):
      battle.approachAttack?approachLanding(state,actor,unit,move):null;
    if((battle.approachAttack||battle.landingSupport)&&!landing)return [];
    const adapted=withApproach(state,actor,landing);
    const paid=withPaidHp(adapted.state,adapted.actor,[unit],mapHpPayment(adapted.actor,battle));
    const hit=battle.kind==='damage'?targetAccuracy(paid.state,paid.actor,paid.targets[0],move):null;
    return [{key:unit.key,name:label(unit),x:unit.x,y:unit.y,hitChance:hit?.value??null,
      requiresOutcome:move.battle.kind==='damage'&&hit?.kind!=='guaranteed'}];
  });
}
function getLoggedWarnings(move){
  const battle=move.battle;
  const skipped=[];
  if(battle.unmodeledEffects?.length)skipped.push(...battle.unmodeledEffects);
  else if(battle.kind==='buff'&&!battle.effectsFullyModeled)skipped.push('other effects on this buff');
  if(move.statuses?.length&&!battle.manualStatus||move.seals?.length||move.hasEffects&&!battle.effectsFullyModeled&&!battle.unmodeledEffects?.length)
    skipped.push('unmodeled persistent/status effects');
  if((move.removals??[]).some(row=>row.conditional||!['barrier','protect','shell','haste','courage','reraise'].includes(row.effect)))skipped.push('unmodeled buff removals');
  if(battle.kind==='damage')skipped.push(battle.manualCritical?'automatic critical outcomes, reactions and unsupported follow-up variants':'critical outcomes, reactions and unsupported follow-up variants');
  if(battle.evocation&&battle.specialScaling)skipped.push('Esper-specific scaling (uses the standard caster forecast)');
  if(battle.evocation&&battle.weatherOmitted)skipped.push('weather changes and their effects');
  if(battle.kind==='revive')skipped.push('corpse expiry and game-specific CT/status after revival (sandbox starts at 0 CT with no buffs)');
  if(!battle.evocation)skipped.push('AP gain bonuses from kills, crits or passives');
  return skipped;
}
export function battleActionOptions(state,forcedActor=null){
  const actor=forcedActor?.key===state?.activeKey?forcedActor:mapDecisionActor(unitsOf(state).find(unit=>unit.key===state?.activeKey));
  if(!alive(actor)||!['a','b'].includes(actor.side)||!findTile(state,actor))return [];
  return (statReport(actor)?.moves??[]).map(move=>{
    const battle=move.battle??{};
    const evocationGauge=battle.gaugeRecovery!=null?state.evocation?.[actor.side]:battle.evocation?state.evocation?.[actor.side]??0:null;
    const charging=battle.cast==='pending'&&(state.casting??[]).some(row=>row.casterKey===actor.key);
    const reason=charging?'This unit already has a cast pending.':activeMoveReason(actor,battle===move.battle?battle:null,move,evocationGauge);
    const targets=!reason?candidateTargets(state,actor,move):[];
    const area=!reason&&(battle.landingSupport&&!battle.landingSupport.targetOnly||move.targeting?.area?.radius>0&&battle.tileAim===true||directionalPanelAim(move));
    // Some relocation attacks explicitly permit an empty, targetless footprint.
    const source=area?findTile(state,actor):null;
    const range=source?actionRange(actor,move):null;
    const occupied=new Set(unitsOf(state).filter(alive).map(unit=>unit.x+','+unit.y));
    const aimTiles=range?(state.terrain??[]).filter(tile=>!tile.blocked&&finite(tile.z)&&
      !occupied.has(tile.x+','+tile.y)&&(battle.directionalLine?directionFor(source,tile,range,true,battle.throughTarget):rangeGeometry(source,tile,range))&&((battle.landingSupport?.approachTile||battle.landingSupport?.effectBeforeLanding||battle.sharedCtRoll)?Boolean(supportLanding(state,actor,move,{tile})):aimTargets(state,actor,move,{tile}).length))
      .map(({x,y,z})=>({x,y,z})):[];
    const message=reason||(!targets.length&&!aimTiles.length?(battle.approachAttack?'No target in range with a verified approach panel.':battle.throughTarget?'No eligible target on a verified straight lane.':battle.requiresLineCheck?'No verified clear, level attack lane.':battle.recipientCondition==='male-ally'?'No male ally is in range and height.':'No '+(battle.casterAttackArea?(battle.affectedSide==='any'?'other unit':'enemy'):{enemy:'enemy',ally:'ally',any:'other unit','ko-ally':'KO ally'}[battle.targetSide]??'eligible target')+' is in range and height.'):'');
    return {id:move.id,name:battle.normal&&activeAilment(actor.status?.toad)?'Frog Lick':move.name,ap:mapApCost(actor,battle),tp:battle.tp??null,hpCostPercent:battle.hpCostPercent??null,resourceDrain:battle.resourceDrain??null,
      uses:battle.uses==null?null:Math.max(0,battle.uses-(actor.uses?.[move.id]??0)),
      castSpeed:battle.cast==='instant'?0:battle.castSpeed??null,
      ...(battle.cast==='pending'?{castTimeDelta:mapCastTimeDelta(actor,move)}:{}),
      targetSide:battle.targetSide??null,affectedSide:battle.affectedSide??null,kind:battle.kind??null,targets,
      multiTargetLimit:battle.multiTargetVerified===true?move.targeting.maxTargets:1,
      targeting:move.targeting?{...move.targeting,range:actionRange(actor,move)}:null,isLimitBreak:Boolean(move.isLimitBreak),maxUses:battle.uses??null,
      directionalLine:battle.directionalLine===true,casterArea:battle.casterArea===true,casterAttackArea:battle.casterAttackArea===true,effects:battle.effects??[],unmodeledEffects:[...(battle.unmodeledEffects??[]),...(!battle.previewOnly&&!battle.manualStatus&&move.statuses?.length&&!battle.effectsFullyModeled?['persistent '+[...new Set(move.statuses.map(row=>row.name))].join(', ')+' application']:[])],description:move.description??'',isBasic:battle.normal===true,isEvocation:battle.evocation===true,evocationGauge,canAimTile:Boolean(area),aimTiles,
      requiresOutcome:battle.kind==='damage'&&(!targets.length||targets.some(t=>t.requiresOutcome)||Boolean(area)),
      disabled:Boolean(message),previewOnly:battle.previewOnly===true,
      autoTargetSelf:!message&&targets.some(target=>target.key===actor.key)&&
        (battle.targetSide==='self'||battle.casterArea===true||move.targeting?.range?.radius===0),
      manualStatus:battle.manualStatus?.name??null,sharedCtRoll:Boolean(battle.sharedCtRoll),...(move.components?.length?{components:move.components}:{}),sequence:battle.sequence??null,reason:message};
  });
}
function aimTargets(state,actor,move,action,footprint){
  const candidates=candidateTargets(state,actor,move), permitted=new Set(candidates.map(row=>row.key));
  const battle=move.battle;
  if(battle.landingSupport)return supportLandingSelection(state,actor,move,action,footprint)?.targets??[];
  if(battle.casterAttackArea){
    const center=findTile(state,actor);
    if(!center||action.targetKey!=null&&action.targetKey!==actor.key||
      action.targetKeys!=null&&(!Array.isArray(action.targetKeys)||action.targetKeys.length!==1||action.targetKeys[0]!==actor.key)||
      action.tile&&!point(actor,action.tile))return [];
    const recipients=areaRecipients(state,actor,move,center,footprint);
    return !recipients.length&&battle.allowCasterOnlyArea?[actor]:recipients;
  }
  if(battle.targetSide==='self')return (!action.targetKey||action.targetKey===actor.key)&&
    (!action.targetKeys||action.targetKeys.length===1&&action.targetKeys[0]===actor.key)&&(!action.tile||point(actor,action.tile))?[actor]:[];
  const keys=action.targetKeys??(action.targetKey?[action.targetKey]:[]);
  if(!Array.isArray(keys)||keys.length>1&&(!battle.multiTargetVerified||keys.length>move.targeting?.maxTargets)||
    keys.some(key=>!permitted.has(key))||new Set(keys).size!==keys.length)return [];
  if(battle.multiTargetVerified&&!battle.selectedPiercing){
    if(action.tile||action.targetKey&&keys.length!==1)return [];
    const units=new Map(unitsOf(state).map(unit=>[unit.key,unit]));
    return keys.map(key=>units.get(key)).filter(Boolean);
  }
  const selected=unitsOf(state).filter(unit=>keys.includes(unit.key));
  if(battle.directionalLine){
    if(selected.length>1&&!battle.selectedPiercing||selected.length&&action.tile&&!point(action.tile,selected[0])||
      !selected.length&&(!action.tile||!directionalPanelAim(move)||unitsOf(state).some(unit=>alive(unit)&&point(unit,action.tile))))return [];
    const source=findTile(state,actor),range=actionRange(actor,move);
    const directions=(selected.length?selected:[action.tile]).map(anchor=>{
      const endpoint=findTile(state,anchor);
      const dir=directionFor(source,endpoint,range,!selected.length,battle.throughTarget);
      if(!dir||battle.selectedLineEnd&&!clearLine(state,source,endpoint,true))return null;
      const length=battle.selectedLineEnd?Math.max(Math.abs(endpoint.x-source.x),Math.abs(endpoint.y-source.y)):range.radius;
      return [...dir,length];
    });
    if(directions.some(dir=>!dir))return [];
    // Each selected ray adds panels, not more hit instances. A recipient
    // shared by two aimed lines takes one ordinary set of hits.
    const cells=new Set();
    for(const [dx,dy,length] of directions)for(let i=Math.max(1,range.minimum??0);i<=length;i++){
      const half=range.shape===14?(i===range.radius?range.width-1:0):range.shape===13?i-1:Math.min(range.radius,(range.width??1)-1);
      const sides=range.shape===11?[-1,1]:Array.from({length:half*2+1},(_,n)=>n-half);
      for(const w of sides){
        const tile=findTile(state,{x:source.x+dx*i-dy*w,y:source.y+dy*i+dx*w});
        if(!tile||Math.abs(tile.z-source.z)>range.height||battle.resourcePiercingLine&&!clearLine(state,source,tile,true))continue;
        const key=tile.x+','+tile.y;
        if(cells.has(key))continue;
        cells.add(key);if(footprint)footprint.push({x:tile.x,y:tile.y});
      }
    }
    return unitsOf(state).filter(unit=>unit.key!==actor.key&&cells.has(unit.x+','+unit.y)&&
      !missesFloat(battle,unit)&&targetAllowed(actor,unit,battle.affectedSide??battle.targetSide))
      .sort((u,v)=>Math.abs(u.x-source.x)+Math.abs(u.y-source.y)-Math.abs(v.x-source.x)-Math.abs(v.y-source.y));
  }
  if(battle.casterArea&&(selected[0]?.key!==actor.key||action.tile&&!point(actor,action.tile)))return [];
  const area=move.targeting?.area;
  if(!(area?.radius>0))return selected.filter(unit=>!action.tile||point(unit,action.tile));
  if(selected.length>1)return [];
  const center=findTile(state,action.tile??selected[0]);
  const source=findTile(state,actor);
  if(!center||action.tile&&selected.length&&!point(center,selected[0])||
    !selected.length&&battle.tileAim!==true||!rangeGeometry(source,center,actionRange(actor,move))||
    battle.requiresLineCheck&&!clearLine(state,source,center))return [];
  return areaRecipients(state,actor,move,center,footprint);
}
// Possible attacks from current enemy panels, not a forecast of their turn or AI.
export function mapPossibleAttacks(state,targetKey){
  const units=unitsOf(state), target=units.find(unit=>unit.key===targetKey);
  if(!alive(target)||!findTile(state,target))return {attackers:[],unknown:0};
  const attackers=[];
  let unknown=0;
  for(const actor of units.filter(unit=>alive(unit)&&['a','b'].includes(unit.side)&&unit.side!==target.side&&findTile(state,unit))){
    if(mapDisableReason(actor))continue;
    const attacks=[];
    for(const move of statReport(actor)?.moves??[]){
      const battle=move.battle;
      if(battle?.kind!=='damage'){
        if(!battle?.kind)unknown++;
        continue;
      }
      if(battle.resourceDrain)continue;
      if(battle.cast==='pending'&&(state.casting??[]).some(cast=>cast.casterKey===actor.key))continue;
      const gauge=battle.gaugeRecovery!=null?state.evocation?.[actor.side]:battle.evocation?state.evocation?.[actor.side]??0:null;
      if(Number.isInteger(battle.uses)&&(actor.uses?.[move.id]??0)>=battle.uses||
        finite(actor.ap)&&mapApCost(actor,battle)>actor.ap||finite(actor.tp)&&battle.tp>actor.tp||battle.evocation&&gauge!==100)continue;
      if(battle.previewOnly||activeMoveReason(actor,battle,move,gauge)){unknown++;continue;}
      const area=move.targeting?.area;
      const splash=area?.radius>0||battle.directionalLine;
      const candidates=candidateTargets(state,actor,move);
      let reaches=candidates.some(row=>row.key===targetKey)&&!splash;
      if(!reaches&&splash){
        reaches=candidates.some(row=>aimTargets(state,actor,move,{targetKey:row.key}).some(unit=>unit.key===targetKey));
        if(!reaches&&((battle.tileAim===true||battle.landingSupport)&&area?.radius>0||directionalPanelAim(move))){
          const source=findTile(state,actor),dest=findTile(state,target);
          const range=actionRange(actor,move);
          reaches=(state.terrain??[]).some(tile=>!tile.blocked&&finite(tile.z)&&
            (battle.directionalLine?directionFor(source,tile,range,true,battle.throughTarget):rangeGeometry(source,tile,range))&&(battle.directionalLine||inEffectArea(source,tile,dest,area))&&!units.some(unit=>alive(unit)&&point(unit,tile))&&
            aimTargets(state,actor,move,{tile}).some(unit=>unit.key===targetKey));
        }
      }
      if(reaches)attacks.push({id:move.id,name:move.name??move.id,charged:battle.cast==='pending'});
    }
    if(attacks.length)attackers.push({key:actor.key,name:actor.label||label(actor),attacks});
  }
  return {attackers,unknown};
}

const mapStatPreview=Symbol('stat outcome forecast');
function previewMoveTargets(state,actor,move,aimed,reserved=false,choices,hitOutcomes){
  const payment=reserved?{cost:0}:mapHpPayment(actor,move.battle);
  if(payment.error)return aimed.map(unit=>({key:unit.key,name:label(unit),forecastError:payment.error}));
  const paid=withPaidHp(state,actor,aimed,payment);
  const statusReflect=mapStatusAreaReflect(paid.actor,move,paid.targets);
  if(statusReflect?.error)return aimed.map(unit=>({key:unit.key,name:label(unit),forecastError:statusReflect.error}));
  if(statusReflect?.holder){
    const row=previewTarget(paid.state,paid.actor,paid.actor,move,[paid.actor],choices);
    return [{...row,forecastNotes:['Reflect cancels the original area; only the original caster rolls Disable.']}];
  }
  const rows=paid.targets.map(unit=>previewTarget(paid.state,paid.actor,unit,move,paid.targets,choices,hitOutcomes?.[unit.key]));
  if(!rows.length||move.battle.kind!=='buff'&&!move.battle.effectsPlan?.length)return rows;
  // Forecast with the same pure buff resolution path. These projected patches
  // never reach the turn engine or spend resources.
  const result=resolveAct(state,actor,move,{statusOutcomes:{...choices,[mapStatPreview]:true}},aimed,reserved);
  if(result.awaitingSequence||result.error&&move.battle.manualStatus)return rows;
  if(result.error)return rows.map(row=>({...row,forecastError:result.error}));
  const effectsByUnit=new Map(),healedByUnit=new Map(),debuffsByUnit=new Map();
  for(const outcome of result.outcomes){
    if(finite(outcome.healed)){
      healedByUnit.set(outcome.key,(healedByUnit.get(outcome.key)??0)+outcome.healed);
    }
    if(outcome.statDebuffRolls?.length){
      const unique=debuffsByUnit.get(outcome.key)??new Map();
      for(const roll of outcome.statDebuffRolls){
        const prior=unique.get(roll.key);
        unique.set(roll.key,prior?{...roll,name:[...new Set([...prior.name.split(' / '),...roll.name.split(' / ')])].join(' / ')}:roll);
      }
      debuffsByUnit.set(outcome.key,unique);
    }
    const effects=effectsByUnit.get(outcome.key)??[];
    effects.push(...(outcome.appliedEffects??[]));effectsByUnit.set(outcome.key,effects);
  }
  if(effectsByUnit.has(actor.key)&&!rows.some(row=>row.key===actor.key))
    rows.push({key:actor.key,name:label(actor),x:actor.x,y:actor.y});
  const patches=new Map(result.changes.map(({key,patch})=>[key,patch]));
  return rows.map(row=>({...row,buffEffects:effectsByUnit.get(row.key)??[],
    ...(debuffsByUnit.has(row.key)?{statDebuffs:[...debuffsByUnit.get(row.key).values()]}:{}),
    ...(healedByUnit.has(row.key)?{healed:healedByUnit.get(row.key),endingHp:patches.get(row.key)?.hp,forecastNotes:healedByUnit.get(row.key)>0?row.forecastNotes?.filter(note=>!note.startsWith('Curse prevents')):row.forecastNotes}:{})}));
}
export function previewMapAction(state,action={}){
  const actor=mapDecisionActor(unitsOf(state).find(unit=>unit.key===state?.activeKey));
  const row=battleActionOptions(state).find(option=>option.id===action.moveId);
  if(!row||row.disabled)return {targets:[],error:row?.reason||'Choose an available move.'};
  let move=statReport(actor).moves.find(move=>move.id===row.id);
  const footprint=[];
  const support=move.battle.landingSupport?supportLandingSelection(state,actor,move,action,footprint):null;
  const aimed=support?.targets??aimTargets(state,actor,move,action,footprint);
  move=withMapAttackFootprint(move,footprint);
  const landing=support?.landing??(move.battle.approachAttack&&aimed.length===1?approachLanding(state,actor,aimed[0],move):null);
  const adapted=support??withApproach(state,actor,landing);
  const targets=previewMoveTargets(adapted.state,adapted.actor,move,aimed,false,action.statusOutcomes,action.hitOutcomes);
  const effect=mapActionEffect(move);
  const notes=[];
  if(move.battle.averageCt&&aimed.length){
    const average=mapCtMean(aimed);
    if(average==null)return {targets:[],error:'CT Average needs known CT values for all recipients.'};
    for(const target of targets){
      const unit=aimed.find(unit=>unit.key===target.key);
      const upBlocked=average>unit.ct&&mapCtUpBlocked(unit.status);
      target.forecastNotes=[...(target.forecastNotes??[]),upBlocked?'CT Up nullified; CT remains '+ctDisplay(unit.ct)+'.':
        'CT '+ctDisplay(unit.ct)+' → '+ctDisplay(average)+'.'];
    }
    notes.push('Averages the CT of the selected allies and enemies, excluding the caster.');
  }
  if(move.battle.sharedCtRoll){
    const {chance}=move.battle.sharedCtRoll;
    const amount=move.battle.effectsPlan[0].amount;
    notes.push('One '+chance+'% roll for the whole area: +'+amount+' CT to all eligible allies, including the caster.');
  }
  if(move.battle.targetMotion){
    notes.push(move.battle.targetMotion.kind==='pull'?'Pulls surviving targets one panel toward the area center.':'Knocks surviving targets back '+move.battle.targetMotion.panels+' panel'+(move.battle.targetMotion.panels===1?'':'s')+'.');
    if(targets.length&&targets.every(row=>finite(row.damage))){
      const predicted=mapTargetMotion(adapted.state,adapted.actor,move,action,aimed,targets.map(row=>({...row,hit:true})));
      if(predicted.error)notes.push('If every attack hits: '+predicted.error);
      else for(const destination of predicted.displacements){
        const row=targets.find(candidate=>candidate.key===destination.key);
        row.forecastNotes=[...(row.forecastNotes??[]),'Moves to ('+destination.x+', '+destination.y+') on a hit.'];
      }
    }
  }
  if(move.battle.hpCostPercent)notes.push('Costs '+mapHpPayment(actor,move.battle).cost+' HP ('+move.battle.hpCostPercent+'% of Max HP) once before the effects.');
  const hpAbsorb=mapPrimaryHpAbsorb(adapted.actor,move.battle,adapted.state);
  if(hpAbsorb)notes.push('Absorb HP '+hpAbsorb+'%: restores HP from damage dealt after Dmg Limit.');
  if(move.battle.onHitCurrentCtReduction)notes.push('On hit: reduces target’s current CT by '+move.battle.onHitCurrentCtReduction+'%.');
  if(move.battle.targetCountCasterCt&&aimed.length){
    const ct=evaluateTargetCountEffects(move,{targets:aimed.length}).find(row=>row.label==='Caster CT')?.value;
    if(finite(ct))notes.push('Caster CT +'+ct+'% for '+aimed.length+' target'+(aimed.length===1?'':'s')+' in the area, including misses.');
  }
  if(move.battle.postHitCasterCt)notes.push('Caster CT +'+move.battle.postHitCasterCt.amount+'% once, even if all targets miss.');
  if(move.battle.casterApAutoRestore){
    const {rate,turns}=move.battle.casterApAutoRestore;
    notes.push('Caster restores '+rate+'% Max AP at the start of the next '+turns+' turns, even on a miss.');
  }
  for(const step of move.battle.koRecovery??[]){
    const reward=step.op==='raise-ct'?step.perEnemy+'% CT':step.op==='restore-resource'?step.perEnemy+' '+step.pool.toUpperCase() :
      step.perEnemy+'% '+(step.unit==='mag'?'MAG healing modifier':'Max HP');
    notes.push('Restores '+reward+' per enemy defeated, up to '+step.maxEnemies+'.');
  }
  if(move.battle.koCt&&!move.battle.koRecovery?.some(row=>row.op==='raise-ct'))notes.push('+'+move.battle.koCt.perEnemy+' CT per enemy KO, up to '+move.battle.koCt.maxEnemies+'.');
  const emptyApproach=Boolean(support?.landing&&(move.battle.landingSupport?.approachTile||move.battle.landingSupport?.effectBeforeLanding)&&!targets.length);
  if(emptyApproach)notes.push('No units in the selected area. The caster still moves and spends the action cost.');
  return {targets,...(landing?{landing}:{}),...((targets.length||emptyApproach)&&(effect||notes.length)?{effect:[effect,...notes].filter(Boolean).join(' ')}:{}),...(!targets.length&&!emptyApproach?{error:'Choose an eligible target in range, area and height.'}:{})};
}
// Preserve the real aimed footprint, including empty eligible panels. It
// must not be inferred from the number of units or serialized in the move.
function withMapAttackFootprint(move,footprint){
  if(move?.battle?.kind!=='damage'||!(move.size==='area'||move.battle.directionalLine))return move;
  return {...move,battle:{...move.battle,areaPanelCount:new Set(footprint.map(({x,y})=>x+','+y)).size}};
}
function facing(actor,target){
  const normal=({north:[0,-1],east:[1,0],south:[0,1],west:[-1,0],n:[0,-1],e:[1,0],s:[0,1],w:[-1,0]})[target.facing];
  if(!normal)return null;
  const x=actor.x-target.x,y=actor.y-target.y;
  if(Math.abs(x)===Math.abs(y))return null; // diagonal angle not verified
  const dir=Math.abs(x)>Math.abs(y)?[Math.sign(x),0]:[0,Math.sign(y)];
  const dot=dir[0]*normal[0]+dir[1]*normal[1];
  return dot>0?'front':dot<0?'back':'side';
}
function withDirectRear(actor,target,move){
  const rear=move.battle.directRearCritical, dx=actor.x-target.x,dy=actor.y-target.y;
  if(!rear||dx&&dy||facing(actor,target)!=='back')return {move,critical:false};
  const down={...move.down};
  for(const effect of rear){
    const key=effect.key==='asl'?'aslDown':'defDown';
    down[key]=Math.max(down[key]??0,-effect.amount);
  }
  return {move:{...move,down,battle:{...move.battle,manualCritical:true,
    preHitElementDebuffs:[...(move.battle.preHitElementDebuffs??[]),...rear]}},critical:true};
}
function targetAccuracy(state,actor,target,move){
  actor=withMapOpeningCasterEffects(withMapCasterCleanse(actor,move),move);
  // TP actions skip the attack accuracy layer. A separate status can resist.
  if(move.battle.tp>0)return {kind:'guaranteed',value:100,source:'tp-action'};
  if((state.casting??[]).some(cast=>cast.casterKey===target.key))
    return {kind:'guaranteed',value:100,source:'channeling'};
  const source=effectiveReport(actor,state), defender=effectiveReport(target,state);
  const a=source?.stats??{}, t=defender?.stats??{};
  const angle=facing(actor,target);
  const stripped=target.status?.nullifyGuaranteed&&mapRemovalLayers(activeMapRemovals(state,actor,move,target),'before').includes('dispel')&&!mapDispelCharges(target.status)&&!mapHasteDispelWard(target.status);
  const nullified=Boolean(target.status?.nullifyGuaranteed)&&!stripped;
  if((source?.auraConflicts?.includes('hit')||defender?.auraConflicts?.includes('avd'))&&(!move.guaranteedHit||nullified))return null;
  if(!angle&&(!move.guaranteedHit||nullified))return null;
  const opening=Math.max(0,...(move.battle.preDamageCasterAccuracy??[]).map(row=>row.amount));
  const active=activeStatLanes(actor).get('hit')?.ordinaryUp??0;
  return forecastHitChance({dex:a.dex,luck:a.luk,accuracy:opening&&finite(a.hit)?a.hit+Math.max(0,opening-active):a.hit,targetAgi:t.spd,targetLuck:t.luk,evasion:t.avd,
    bonus:move.accuracyBonus??0,facing:angle??'front',guaranteed:move.guaranteedHit,nullified});
}
function hitFor(state,actor,target,move,outcome){
  const chance=targetAccuracy(state,actor,target,move);
  if(chance?.kind==='guaranteed'){
    if(outcome==='miss')return {error:chance.source==='tp-action'?'TP actions do not roll for attack accuracy.':chance.source==='channeling'?'An attack against a channeling unit has 100% accuracy.':'Guaranteed Hit cannot be declared a miss unless it is nullified.'};
    return {hit:true,chance,reason:chance.source==='tp-action'?'TP action: no accuracy roll':chance.source==='channeling'?'100% accuracy against a channeling target':'Guaranteed Hit'};
  }
  if(outcome==='hit'||outcome==='miss')return {hit:outcome==='hit',chance,reason:'manual '+outcome+' declaration'};
  const roll=outcome?.roll;
  if(finite(roll)&&roll>=0&&roll<100&&chance)return {hit:roll<chance.value,chance,reason:'declared roll '+roll+' vs '+chance.value+'% estimated'};
  return {error:chance?'Declare hit/miss or a roll between 0 and 100.':'Facing or hit stats are missing; declare hit or miss instead of a roll.'};
}
// Values describe this impact, not the loadout or the turn on which a cast
// was queued. Do not use unit turns or remaining skill uses as action counts.
const liveConditionStatuses={83:'apAutoRestore',84:'poison',85:'blind',86:'sleep',87:'silence',88:'paralysis',89:'confusion',
  90:'charm',95:'haste',96:'slow',99:'immobilize',100:'disable',101:'berserk',102:'doom',
  104:'reraise',105:'protect',106:'shell',110:'float',113:'courage',501:'hpAbsorption',512:'followUp',549:'curse'};
const trackedConditionStats={21:'atk',22:'def',23:'mag',24:'mnd',310:'uar',311:'aar',321:'slash-pen',347:'healing-power'};
const activeCondition=value=>value===true||Number.isFinite(value)&&value>0||Number.isFinite(value?.turns)&&value.turns>0;
function trackedCondition(option,actor,target,beforeHit,move) {
  const [side,type,calc]=option.id.split(':').map(Number),unit=side===0?actor:target;
  const name=liveConditionStatuses[type];
  if(calc===4&&name){
    if(side===1&&Object.hasOwn(beforeHit??{},name))return Boolean(beforeHit[name]);
    if(name==='apAutoRestore')return activeCondition(unit.status?.['map-ap-auto-restore'])||activeCondition(unit.status?.apAutoRestore);
    if(name==='float')return unit.status?.floatInnate===true||activeCondition(unit.status?.float);
    if(Object.hasOwn(unit.status??{},name))return survivalEffect(name)?liveSurvival(unit.status[name]):activeCondition(unit.status[name]);
    return ['haste','slow','protect','shell'].includes(name)?false:null;
  }
  // Conditions inspect active combat effects, not the native or gear stat.
  // The attack's own pre-damage break is active at the moment of damage.
  const element=['efi','eic','ewi','eea','eth','ewa','esh','eda'][type-42];
  const key=calc===3?element:[0,1].includes(calc)?trackedConditionStats[type]:null;
  if(key){
    const lane=activeStatLanes(unit).get(key);
    if(calc===0)return (lane?.up??0)>0;
    if(side===1&&mapBeforeDamageDebuffs(actor,move,unit).some(row=>row.key===key&&row.amount<0))return true;
    return (lane?.down??0)<0;
  }
  return null;
}
const mapVerifiedTargetCount=(state,actor,hitList)=>hitList.length&&hitList.every(unit=>unit.side!==actor.side)&&
  !state.rules?.unmodeled?.some(entry=>/battle objects/i.test(entry))?hitList.length:undefined;
// Use the exact archive row ID, not the stat name: unrelated reductions can
// share a lane, and their independent duration/strength must not be replaced.
function mapTimedAttackRows(rows,curves){
  return (rows??[]).map(row=>{
    const match=curves.find(curve=>curve.dst===7&&curve.id===row.sourceId&&
      (curve.lane===row.key||curve.label==='Healing Power'&&row.key==='healing-power'));
    return match?.value!=null?{...row,amount:match.value}:row;
  });
}
function mapDebuffCount(target,opening=[]){
  const down=new Set([...activeStatLanes(target)].filter(([key,lane])=>lane.down<0||lane.up>0&&['physical-taken-up','magic-taken-up'].includes(key)).map(([key])=>'stat:'+key));
  for(const [key,row] of Object.entries(target.status??{}))
    if(key.startsWith('map-stat:')&&row?.turns>0&&row.landedZeroDebuff)down.add('stat:'+key.split(':')[1]);
  for(const row of opening)down.add('stat:'+row.key);
  for(const key of ['poison','curse','frozen','frostbite','blind','sleep','mute','silence','paralysis','confusion','petrification','frog','charm','slow','stop','immobilize','disable','berserk','doom','stun','toad'])
    if(activeCondition(target.status?.[key]))down.add(['mute','silence'].includes(key)?'silence':key==='frog'?'toad':key==='frozen'?'frostbite':key);
  return down.size;
}
export function liveMapDamageState(state,actor,target,move,hitList=[],beforeHit={}){
  const values={};
  // The action being selected counts already. A charged action paid and
  // incremented its counter at reservation, so release must not add it again.
  if(Number.isSafeInteger(actor.actionCount)&&actor.actionCount>=0)
    values.actions=actor.actionCount+(state.phase==='cast'?0:1);
  values.hitsTaken=actor.damageInstancesTaken??0;
  values.enemyHitsTaken=target.damageInstancesTaken??0;
  const max=actor.maxHp??actor.maxHP??statReport(actor)?.stats?.hp;
  if(finite(max)&&max>0&&finite(actor.hp)&&actor.hp>=0&&actor.hp<=max)values.hpMissing=100*(max-actor.hp)/max;
  const ownTeam=unitsOf(state).filter(unit=>unit.side===actor.side&&unit.key!==actor.key);
  if(ownTeam.every(unit=>finite(unit.hp)))values.koAllies=ownTeam.filter(unit=>unit.hp<=0).length;
  const origin=findTile(state,actor),aim=findTile(state,target);
  if(origin&&aim){
    values.distance=Math.abs(origin.x-aim.x)+Math.abs(origin.y-aim.y);
    if(Number.isInteger(aim.z)&&aim.z>=0)values.height=aim.z;
  }
  // The shared curves are calibrated to enemy headcount, not friendly
  // targets or battle objects. A generic action can still have an all-enemy list.
  values.targets=mapVerifiedTargetCount(state,actor,hitList);
  if(move.damageState?.rules?.some(row=>row.key==='debuffs')||move.targetCountEffects?.some(row=>row.input==='debuffs'))
    values.debuffs=mapDebuffCount(target,mapBeforeDamageDebuffs(actor,move,target));
  for(const condition of move.damageState?.rules??[]){
    if(condition.estimate)delete values[condition.key];
    if(condition.op!=='any')continue;
    const matches=condition.options.map(option=>[option,trackedCondition(option,actor,target,beforeHit,move)]);
    const yes=matches.find(([,active])=>active===true);
    if(yes)values[condition.key]=yes[0].id;
    else if(matches.every(([,active])=>active===false))values[condition.key]='none';
  }
  const evaluated=evaluateDamageState(move,values);
  const curves=evaluateTargetCountEffects(move,values);
  const notes=[
    ...(evaluated.bonus?[((evaluated.bonus>0)?'+':'')+evaluated.bonus+' damage modifier from live conditions.']:[]),
    ...(evaluated.missing.length?['Conditions not included: '+evaluated.missing.join(', ')+'.']:[]),
    ...evaluated.unresolved,
    ...(curves.some(row=>row.value==null)?['Conditional scaling not included because its input could not be verified.']:[]),
    ...(curves.some(row=>row.value!=null&&(!row.lane||row.timing!==1)&&
      !(move.battle?.targetCountCasterCt&&row.label==='Caster CT')&&
      !(row.dst===7&&row.label==='Healing Power'&&move.battle?.postHitPowerDebuffs?.some(step=>step.sourceId===row.id))&&
      !(row.dst===8&&move.battle?.impactAilments?.some(step=>step.sourceId===row.id)))?['Other hit-list effects are not simulated.']:[])
  ];
  return {...evaluated,values,curves,notes};
}
function mapCriticalBonus(actor,move){
  const standing=statReport(actor)?.criticalDamage;
  if(!(move.hits===1?move.battle?.manualCritical:move.battle?.manualMultiHitCritical)||!finite(standing?.effective))return null;
  const active=activeStatBonuses(actor)['crit-dmg']??0;
  return active?Math.min(standing.cap??100,(standing.raw??standing.effective)+active):standing.effective;
}
function mapCriticalIndexes(outcome,actor,move){
  if(typeof outcome!=='string'||!outcome.startsWith('critical:'))return null;
  if(!move.battle?.manualMultiHitCritical||mapCriticalBonus(actor,move)===null||
      !/^critical:[1-9]\d*(?:,[1-9]\d*)*$/.test(outcome))return [];
  const indexes=outcome.slice(9).split(',').map(i=>Number(i)-1);
  return new Set(indexes).size===indexes.length&&indexes.every(i=>i<move.hits)?indexes:[];
}
function mapCriticalChance(state,actor,target,move,guaranteed){
  if(!move.battle?.manualCritical||move.hits!==1)return null;
  if(guaranteed)return 100;
  const a=effectiveReport(actor,state)?.stats,t=effectiveReport(target,state)?.stats;
  return forecastCriticalChance({dex:a?.dex,crit:a?.crt,targetLuck:t?.luk,critEvasion:t?.crta})?.value??null;
}
function liveDistanceReduction(state,actor,target,move){
  const key='map-distance-dr:'+move.mode, ordinary=target.status?.[key], boosted=target.status?.[key+':boost'];
  if(!(ordinary?.turns>0)&&!(boosted?.turns>0))return {key,rate:0};
  if(ordinary?.turns>0&&boosted?.turns>0)return {error:'Overlapping distance-based reduction and Boost are not verified.'};
  const status=boosted?.turns>0?boosted:ordinary;
  // The calculator accepts a distance explicitly. Infer it here only when
  // panel distance is unambiguous, with no distinct splash, center or path.
  const a=findTile(state,actor),b=findTile(state,target);
  if(!a||!b||a.z!==b.z||a.x!==b.x&&a.y!==b.y||move.battle.cast!=='instant'||move.size!=='unit'||
    move.battle.multiTargetVerified||move.battle.evocation||move.battle.directionalLine||
    move.battle.requiresLineCheck||move.targeting?.area?.radius>0)
    return {error:'Distance-based reduction is not verified for this attack geometry.'};
  const distance=Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
  if(!distance)return {error:'Distance-based reduction cannot resolve overlapping positions.'};
  if(move.kitRemovals?.includes('distance:'+move.mode))
    return {error:'Removing distance-based reduction during an attack is not yet verified.'};
  const rate=panelDamageReduction(status.rule,distance,move.mode);
  return rate===null?{error:'The active distance rule is not verified.'}:{key,rate,distance};
}
function neutralApDrain(state,actor,target,move,paidAp){
  const report=effectiveReport(actor,state), defender=effectiveReport(target,state);
  const cap=actor.maxAp??actor.maxAP??report?.stats?.ap, affinity=unitElementAffinity(report?.element,defender?.element);
  if(!Number.isSafeInteger(cap)||cap<=0||!Number.isSafeInteger(actor.ap)||actor.ap>cap||
    !Number.isSafeInteger(target.ap)||target.ap<0||affinity===null||!(move.modifier>0))
    return {error:'Neutral AP drain needs known AP pools and unit elements.'};
  const paid=paidAp??actor.ap-mapApCost(actor,move.battle);
  if(paid<0)return {error:'Not enough known AP to use this move.'};
  const value=Math.max(0,Math.trunc(cap*(move.modifier+targetKiller(report,move,defender))/100*affinity));
  // This resource effect is not HP damage and the gain is independent of
  // the AP actually removed (including when the enemy already has 0 AP).
  return {value,loss:Math.min(target.ap,value),gain:Math.min(cap-paid,value),paid};
}
function neutralResourceDrain(state,actor,target,move,critical=false,paidAp){
  if(move.battle.physicalApDamage||['magical','physical'].includes(move.battle.formulaResourceDamage)){
    const magical=move.battle.formulaResourceDamage==='magical',pool=move.battle.resourceDrain, label=pool.toUpperCase();
    const report=effectiveReport(actor,state),defender=effectiveReport(target,state),data=defender?.stats;
    const cap=pool==='tp'?(actor.maxTp??actor.maxTP??report?.stats?.mp):(actor.maxAp??actor.maxAP??report?.stats?.ap);
    const available=actor[pool],paid=pool==='tp'?available:(paidAp??available-mapApCost(actor,move.battle));
    const pureTpLoss=pool==='tp'&&!move.battle.restoresResource;
    const bonus=critical?mapCriticalBonus(actor,move):0;
    if(!data||!pureTpLoss&&(!nonnegative(cap)||!nonnegative(available)||available>cap||paid<0)||!nonnegative(target[pool])||bonus===null)
      return {error:label+' damage needs both '+label+' pools and the attack stats.'};
    const raw=abilityStartingInputs(report,move,{...defender,id:'formation:'+target.key,tiers:[data]},{roleDefaults:false});
    if(!finite(raw.base)||!finite(raw.modifier))return {error:label+' damage attack strength is unknown.'};
    const lane=magical?'magic-dr':'physical-dr';
    const value=calculateWorkshopDamage({...raw,...archivedDefenses(data,{type:raw.targetType,def:raw.targetDef,element:raw.targetElement,size:raw.targetSize}),
      modifier:raw.modifier+bonus,typeLinks:0,elementLinks:0,targetEffects:null,holo:0,other:1,attackBoost:0,
      damageReduction:data[lane]??data[magical?'mdr':'pdr']??0,damageReductionPen:report.stats?.[lane+'-pen']??0}).total;
    return {value,paid,loss:Math.min(target[pool],value),gain:move.battle.restoresResource?Math.min(cap-paid,value):0};
  }
  if(move.battle.resourceDrain==='ap')return critical?{error:'This resource drain cannot critically hit.'}:neutralApDrain(state,actor,target,move,paidAp);
  const report=effectiveReport(actor,state),defender=effectiveReport(target,state);
  const cap=actor.maxTp??actor.maxTP??report?.stats?.mp,affinity=unitElementAffinity(report?.element,defender?.element);
  const bonus=critical?mapCriticalBonus(actor,move):0;
  if(!Number.isSafeInteger(cap)||cap<=0||!Number.isSafeInteger(actor.tp)||actor.tp<0||actor.tp>cap||
    !Number.isSafeInteger(target.tp)||target.tp<0||affinity===null||bonus===null||!(move.modifier>0))
    return {error:'TP drain needs verified TP pools, unit elements and critical damage.'};
  const value=calculateWorkshopDamage({mode:'skip',base:cap,hits:1,other:affinity,
    modifier:move.modifier+targetKiller(report,move,defender)+bonus,size:defender.stats?.uar??0,
    sizePen:report.stats?.['unit-pen']??0}).total;
  return {value,loss:Math.min(target.tp,value),gain:Math.min(cap-actor.tp,value),paid:actor.tp};
}
const removalLaneLabels={haste:'Haste',protect:'Protect',shell:'Shell',courage:'Courage',reraise:'Reraise',debuffs:'timed stat debuffs',
  dispel:'normal buffs',boost:'Boosts','physical-boost':'Physical Damage Boost','magic-boost':'Magic Damage Boost',
  'ap-auto-restore':'AP Auto-Restore','hp-absorb':'Absorb HP','stat:pdr':'Physical Damage Reduction','stat:mdr':'Magic Damage Reduction',
  'distance:physical':'Physical Damage Reduction by Distance','distance:magical':'Magic Damage Reduction by Distance',
  'wide:physical':'Physical Damage Reduction for Wider Attack Area','wide:magical':'Magic Damage Reduction for Wider Attack Area',
  'attack-grants':'granted attack effects','multi-hit-reaction':'multi-hit damage reaction','follow-up':'additional-damage and follow-up grants','when-damaged':'when-damaged reaction grants'};
const typedMapRemovalLanes=new Set(['boost','ap-auto-restore','hp-absorb','stat:pdr','stat:mdr','distance:physical','distance:magical',
  'wide:physical','wide:magical','attack-grants','multi-hit-reaction','follow-up']);
function activeMapRemovals(state,actor,move,target){
  const additions=actor.status?.['pre-reraise-removal']?.turns>0?
    [{operation:'remove',effect:'reraise',timing:'before'}]:[];
  if(!commandAlly(actor,target))for(const [key,row] of Object.entries(actor.status??{})){
    if(!key.startsWith('map-granted-remove:')||!(row?.turns>0))continue;
    const [,timing,...parts]=key.split(':'),effect=parts.join(':');
    if(['before','after'].includes(timing)&&Object.hasOwn(removalLaneLabels,effect))
      additions.push({operation:'remove',effect,timing});
  }
  // Custom calculator lanes deliberately lack these live-status removal rules.
  const extra=[...(move.battle?.typedAttackRemovals??[]),...additions.filter(row=>typedMapRemovalLanes.has(row.effect))];
  const grouped=move.battle?.groupedAttackDispels??[];
  return [...moveAttackEffects(move,additions),...extra].filter(row=>{
    if(row.operation!=null&&row.operation!=='remove')return true;
    if(mapOperationSealed(actor,row.effect,state)||row.effect==='barrier'&&row.scope==='physical'&&mapOperationSealed(actor,'barrier:physical',state))return false;
    const packet=grouped.find(p=>p.timing===row.timing&&p.lanes.includes(row.effect));
    return !packet||!mapOperationSealed(actor,'dispel',state)||packet.independent.includes(row.effect)||
      additions.some(a=>a.timing===row.timing&&a.effect===row.effect);
  });
}
// Strip only the named layer. Timed stat bonuses and Haste are normal
// buffs; damage boosts, debuffs and survival effects are separate.
function removeMapBuffLayer(status,effects){
  const types=new Set(effects);
  if(!types.size)return status;
  return Object.fromEntries(Object.entries(status).filter(([key,value])=>{
    if(key==='map-multi-hit-recovery'||key==='map-multi-hit-spikes')
      return !types.has('multi-hit-reaction')&&!types.has('when-damaged');
    if(types.has('when-damaged')&&(key.startsWith('map-repeat-low-hp:')||key==='after-hit-heal'||key==='flower-hate-trigger'||
      key.startsWith('map-post-event:')&&value?.event==='low-hp'))return false;
    if(key.startsWith('map-boost:'))return !types.has('boost');
    if(key.startsWith('map-immunity:'))return !types.has('dispel');
    if(key.startsWith('map-null:'))return !types.has('debuffs');
    if(key==='haste')return !(types.has('haste')||types.has('dispel'));
    if(key==='regen'||key===mapMaxHpEffect||key==='nullifyGuaranteed'||key==='map-runic'||key==='reflect')return !types.has('dispel');
    if(key==='map-ap-auto-restore')return !types.has('ap-auto-restore');
    if(key==='map-hp-absorb')return !types.has('hp-absorb');
    if(key==='map-follow-up')return !types.has('follow-up');
    if(key.startsWith('map-distance-dr:'))return key.endsWith(':boost')?!types.has('boost'):
      !types.has('distance:'+key.slice('map-distance-dr:'.length));
    if(/^(?:map-granted-remove:|map-granted-prevention:|map-granted-ailment:|map-granted-opening-stat:|map-critical-stat:|map-granted-resource-loss:|map-granted-debuff:|map-critical-resource:|map-on-hit-seal:|map-linked-contact-seal:|map-pre-contact-seal:|map-first-contact-seal:|map-on-hit-ap-loss:|pre-reraise-removal$)/.test(key))
      return !types.has('attack-grants');
    const lane=key.startsWith('map-stat:')?key.split(':')[1]:null;
    if(types.has('debuffs')&&lane&&value?.turns>0&&
      (value.landedZeroDebuff||value.delta<0&&!['attack-cast-time','support-cast-time','ap-cost-reduction'].includes(lane)||
        value.delta>0&&['physical-taken-up','magic-taken-up','attack-cast-time','support-cast-time'].includes(lane)))return false;
    if(!lane||!(value?.delta>0)||['physical-taken-up','magic-taken-up'].includes(lane))return true;
    if(lane==='physical-boost'||lane==='magic-boost')return !types.has(lane);
    const typed=({'physical-dr':'stat:pdr','magic-dr':'stat:mdr','pdr':'stat:pdr','mdr':'stat:mdr',
      'physical-wide':'wide:physical','magical-wide':'wide:magical',
      'physical-wide-linear':'wide:physical','magical-wide-linear':'wide:magical'})[lane];
    if(typed&&types.has(typed))return false;
    return !types.has('dispel')||!(value.turns>0);
  }));
}
const mapRemovalLayers=(rules,timing)=>rules.filter(row=>(row.operation==null||row.operation==='remove')&&!row.conditional&&row.timing===timing)
  .map(row=>row.effect);
// Use the same semantics as the Damage Calculator: one charge blocks one
// ordinary dispel attempt, not each buff. Named removals remain independent.
const mapDispelCharges=status=>[1,2].includes(status?.dispelGuard?.charges)?status.dispelGuard.charges:0;
const mapHasteDispelWard=status=>Boolean(status?.haste?.linkedDispelWard&&mapLinkedGate({status},'haste'));
function mapDispelPhase(status,layers){
  const charges=mapDispelCharges(status);
  if(!layers.includes('dispel'))return {status,layers,blocked:false};
  const linkedHaste=mapHasteDispelWard(status);
  if(!linkedHaste&&!charges)return {status,layers,blocked:false};
  // Workshop ruling: a blanket attempt spends one finite charge even when
  // the linked ward also stops it. Named strips do not spend either ward.
  const next=charges?{...status}:status;
  if(charges>1)next.dispelGuard={...status.dispelGuard,charges:charges-1};
  else if(charges===1)delete next.dispelGuard;
  return {status:next,layers:layers.filter(lane=>lane!=='dispel'),blocked:true,linkedHaste,spentCharge:charges>0};
}
function mapDirectDispelPhase(state,actor,status,step){
  const grouped=step.groupedDispelLanes;
  if(grouped&&(step.layer!=='dispel'||!Array.isArray(grouped)||grouped.join(',')!=='dispel,haste,physical-boost,magic-boost'))return null;
  if(mapOperationSealed(actor,step.layer,state))return {status,layers:[],blocked:false};
  const layers=(grouped??[step.layer]).filter(lane=>!mapOperationSealed(actor,lane,state));
  const guard=mapDispelPhase(status,layers);
  return grouped&&guard.blocked?{...guard,layers:[]}:guard;
}
function mapAttackDispelPhase(state,actor,status,rules,timing,move,critical=[]){
  critical=critical.filter(lane=>!mapOperationSealed(actor,lane,state));
  const phase=mapDispelPhase(status,[...mapRemovalLayers(rules,timing),...critical]);
  const packet=move.battle?.groupedAttackDispels?.find(group=>group.timing===timing);
  const separate=lane=>packet?.independent.includes(lane)||critical.includes(lane)||
    actor.status?.['map-granted-remove:'+timing+':'+lane]?.turns>0;
  const stopped=lane=>phase.blocked&&(lane==='dispel'||packet?.lanes.includes(lane)&&!separate(lane));
  return {...phase,layers:phase.layers.filter(lane=>!stopped(lane)),stopped};
}
const mapBlockedAttackRemoval=(row,timing,phase)=>row.timing===timing&&!row.conditional&&
  (row.operation==null||row.operation==='remove')&&phase.stopped(row.effect);
const mapDispelNote=phase=>phase.linkedHaste
  ?'Nullified Remove All Buffs while Haste is active.'+(phase.spentCharge?' Also used one dispel ward charge ('+mapDispelCharges(phase.status)+' left).':'')
  :'Nullified Remove All Buffs ('+mapDispelCharges(phase.status)+' left).';
function withMapCasterCleanse(actor,move){
  if(!move.battle.casterCleanses?.some(row=>row.timing==='before-resolution')||
    activeAilment(actor.status?.['map-remove-seal:debuffs']))return actor;
  return {...actor,status:removeMapBuffLayer(actor.status??{},['debuffs'])};
}
function withMapOpeningCasterEffects(actor,move){
  const remembered=move.battle.kind==='damage'&&!move.battle.normal&&!move.battle.evocation&&!move.battle.resourceDrain&&
    !activeAilment(actor.status?.toad)?Object.entries(actor.status??{}).flatMap(([key,row])=>
    key.startsWith('map-granted-opening-stat:')&&row.turns>0&&row.lane==='area-pen'&&[30,40].includes(row.amount)?
      [{status:'stat',key:row.lane,name:row.stat,amount:row.amount,percent:false,turns:1,probability:100,damageWindowOnly:true}]:[]):[];
  const effects=[...(move.battle.preDamageBoosts??[]).map(step=>step.effect),...(move.battle.preDamageCasterStats??[]),...remembered];
  if(!effects.length)return actor;
  const patch=new Map();
  applyMapBuff(actor,effects.map(row=>row.damageWindowOnly?{...row,turns:1}:row),move,patch,(key,value)=>patch.set(key,value),[],[]);
  return patch.has(actor.key)?{...actor,...patch.get(actor.key)}:actor;
}
const mapIncomingTakenLanes=new Set(['physical-taken-up','magic-taken-up','physical-taken-wide','magic-taken-wide',
  'physical-taken-distance','magic-taken-distance','physical-taken-wide-curve','magic-taken-wide-curve']);
// Approved capped curve for Little Leela's wider-area vulnerability.
// Interpolate between fixed anchors and preserve the calculator's per-hit flooring.
function mapWiderAreaTakenRate(panels,cap){
  if(!Number.isSafeInteger(panels)||panels<1||![15,30].includes(cap))return null;
  const anchors=[[1,1],[3,2],[5,5],[9,10],[13,15]].map(([tile,value])=>[tile,value*cap/15]);
  for(let i=1;i<anchors.length;i++){
    const [right,high]=anchors[i];
    if(panels<=right){
      const [left,low]=anchors[i-1];
      return low+(panels-left)*(high-low)/(right-left);
    }
  }
  return cap;
}
function mapFinalDamageInputs(report,targetReport,move,opening,state,actor,target){
  const prefix=move.mode==='physical'?'physical':move.mode==='magical'?'magic':null;
  if(!prefix)return {};
  const down=report.stats[prefix+'-damage-down']??0, takenKey=prefix+'-taken-up';
  const strongest=key=>Math.max(0,targetReport.stats[key]??0,...opening.filter(row=>row.key===key).map(row=>row.amount));
  const flat=strongest(takenKey), wide=move.size==='area'?strongest(prefix+'-taken-wide'):0;
  if(wide>0){
    const panels=move.battle.areaPanelCount;
    if(!Number.isSafeInteger(panels)||panels<1)return {error:'Wider Attack Area Damage Taken Up needs a verified panel footprint.'};
    return {error:'Wider Attack Area Damage Taken Up: '+panels+' panels × '+wide+
      '% = '+(panels*wide)+'% before any cap (provisional; damage held).'};
  }
  const curveCap=strongest(prefix+'-taken-wide-curve');
  const singlePanel=move.size==='unit'&&!move.battle.directionalLine&&!(move.targeting?.area?.radius>0);
  const curve=curveCap?mapWiderAreaTakenRate(singlePanel?1:move.battle.areaPanelCount,curveCap):0;
  if(curve===null)return {error:'Wider Attack Area Damage Taken Up needs a verified panel footprint.'};
  const distanceStat=strongest(prefix+'-taken-distance');
  let distance=0;
  if(distanceStat>0){
    const a=findTile(state,actor),b=findTile(state,target);
    if(!a||!b||a.z!==b.z||a.x!==b.x&&a.y!==b.y||move.battle.cast!=='instant'||move.size!=='unit'||
      move.battle.multiTargetVerified||move.battle.evocation||move.battle.directionalLine||
      move.battle.requiresLineCheck||move.targeting?.area?.radius>0)
      return {error:'Distance-based Damage Taken Up is not verified for this attack geometry.'};
    const panels=Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
    if(!panels)return {error:'Distance-based Damage Taken Up needs distinct panels.'};
    if(panels>=4)distance=distanceStat*Math.min(panels,7);
  }
  if([flat,distance,curve].filter(value=>value>0).length>1)return {error:'Overlapping Damage Taken Up statistics are not verified.'};
  const taken=Math.max(flat,distance,curve);
  return {finalDamageDown:Math.abs(down), finalDamageTakenUp:taken};
}
function mapGrantedStatDebuffs(actor,move,target,before=false){
  if(move.battle.kind!=='damage'||commandAlly(actor,target)||activeAilment(actor.status?.toad)||move.battle.resourceDrain||
    before&&(move.battle.normal||move.battle.evocation||move.battle.ignoresAttackTypeBonus&&move.battle.ignoresChains))return [];
  return Object.entries(actor.status??{}).flatMap(([key,grant])=>
    key.startsWith('map-granted-debuff:')&&grant.turns>0&&(!grant.requiresAnyStatus||mapLinkedGate(actor,grant.requiresAnyStatus))&&(!grant.requiresOwnCourage||
      liveSurvival(actor.status?.courage)&&actor.status.courage.source===grant.source)?(grant.rows??[]).flatMap(([lane,name,amount,turns,phase,percent,windowOnly])=>
      (['before','before-critical'].includes(phase))===before?[{status:'stat',key:lane,name,amount,turns,percent:percent===true,damageWindowOnly:windowOnly===true,criticalOnly:phase==='critical'||phase==='before-critical',probability:100,sourceId:key}]:[]):[]);
}
const mapBeforeDamageDebuffs=(actor,move,target)=>[...(move.battle?.preHitElementDebuffs??[]),...(move.battle?.mapGrantedBeforeOverride??mapGrantedStatDebuffs(actor,move,target,true))];
// Stat debuffs roll at the archive effect source, not in the ailment/Faith
// lane. A single source can carry several stat fields with one rate.
function mapStatDebuffRolls(state,actor,target,rows,phase){
  if(actor.key===target.key)return [];
  const stats=effectiveReport(target,state)?.stats??{};
  const resistance=stats['debuff-res']??0;
  if(!finite(resistance))return [];
  const typedKey=lane=>['atk','def','mag','mnd'].includes(lane)?lane:
    ['asl','api','abl','ash','ama','all-attack-res'].includes(lane)?'attack-type':
    mapElementResKeys.includes(lane)||lane==='all-element-res'?'element':null;
  const bySource=new Map();
  for(const row of rows){
    if(row.status!=='stat'||!(row.amount<0||row.amount>0&&mapIncomingTakenLanes.has(row.key))||!finite(row.probability)||row.probability<0||row.probability>100)continue;
    const lane=typedKey(row.key), scoped=lane?(stats[lane+'-debuff-res']??0):0;
    // A fully blocked field does not veto other fields from that source.
    // Don't invent how two nontrivial resistances combine, or how a
    // shared random roll spans different nontrivial field chances.
    const unresolved=resistance!==0&&scoped>0&&scoped<100&&resistance<100;
    const chance=Math.min(100,Math.max(0,row.probability-(scoped>0?Math.max(scoped,resistance):resistance)));
    if(chance===100&&row.probability===100&&!unresolved)continue;
    const source='stat-down:'+phase+':'+(row.sourceId??row.key)+(row.criticalOnly?':critical':'');
    const key=chance===0&&scoped>=100?source+':null:'+lane:source;
    const entry=bySource.get(key)??{key,chance,criticalOnly:Boolean(row.criticalOnly),phase,rows:[]};
    entry.unresolved=entry.unresolved||unresolved||entry.chance!==chance;
    entry.rows.push(row);bySource.set(key,entry);
  }
  return [...bySource.values()];
}
// Type 538 is not a debuff cleanse seal. Ailments are their own route.
const mapSealDebuffGap=(actor,target,rows)=>mapOperationSealed(actor,'apply-debuffs')&&actor.key!==target.key&&
  rows.some(row=>row?.status==='stat'&&(row.amount<0||row.landedZeroDebuff||
    row.amount>0&&mapIncomingTakenLanes.has(row.key)))?'Seal Debuffs: which stat effects it blocks is not verified.':null;
function mapGateStatDebuffs(state,actor,target,rows,phase,choices,preview=false){
  const error=mapSealDebuffGap(actor,target,rows);
  if(error)return {error,rows:[],removed:new Set(),resisted:[],rolls:[]};
  const rolls=mapStatDebuffRolls(state,actor,target,rows,phase);
  const removed=new Set(),resisted=[];
  for(const roll of rolls){
    const name=[...new Set(roll.rows.map(row=>row.name))].join(' / ');
    if(roll.unresolved){
      if(!preview)return {error:'The combined Debuff Resistance roll for '+name+' is not verified.'};
      roll.rows.forEach(row=>removed.add(row));
      continue;
    }
    const picked=choices?.[target.key+':'+roll.key];
    if(roll.chance>0&&roll.chance<100&&!['landed','resisted'].includes(picked)&&!preview)
      return {error:'Choose whether '+name+' lands on '+label(target)+'.',required:{key:roll.key,name,chance:roll.chance}};
    if(roll.chance===0||roll.chance<100&&picked!=='landed'){
      roll.rows.forEach(row=>removed.add(row));resisted.push(name);
    }
  }
  return {rows:rows.filter(row=>!removed.has(row)),removed,resisted,rolls};
}
// Mask only known timed and action-local opening rows that were resisted.
// Unclassified, conditional, and separately sourced values stay intact.
function mapScopedOpeningMove(state,actor,target,move,choices,preview=false,phase='before',criticalContact=false){
  const native=move.battle.preHitElementDebuffs??[], granted=move.battle.mapGrantedBeforeOverride??mapGrantedStatDebuffs(actor,move,target,true);
  const grants=preview||criticalContact?granted:granted.filter(row=>!row.criticalOnly);
  const locals=(move.battle.actionLocalDefenseBreaks??[]).map(row=>({sourceId:row.sourceId,status:'stat',
    key:row.key==='defDown'?'def':'mnd',name:(row.key==='defDown'?'DEF':'SPR')+' Down (this hit)',
    amount:-row.amount,probability:100}));
  const allBaked=[...native,...locals], attackWeakening=mapAttackLocalWeakening(actor,target,move);
  const sealError=mapSealDebuffGap(actor,target,[...allBaked,...grants,...attackWeakening]);
  if(sealError)return {error:sealError,rows:[],rolls:[],move};
  const gated=mapGateStatDebuffs(state,actor,target,[...allBaked,...grants],phase,choices,preview);
  if(gated.error)return gated;
  // A resisted source contributes nothing. A landed eligible source is
  // scaled once, before this hit and before committing its timed status.
  // Runtime strength curves are separate: their scaling order is unverified.
  // Compute from the provisional landed Weakening Down before scaling siblings.
  // The signed lane is not scaled by itself and weaker replacements cannot erase it.
  const weakness=mapProjectedWeakening(state,actor,target,[...gated.rows,...attackWeakening]);
  const scaled=new Map(gated.rows.map(row=>[row,
    move.targetCountEffects?.some(curve=>curve.dst===7&&curve.id===row.sourceId)?row:
      mapWeakeningRow(row,weakness)]));
  const adjusted=row=>scaled.get(row);
  const persistent=gated.rows.filter(row=>!locals.includes(row)).map(adjusted);
  if(granted.length===grants.length&&!gated.removed.size&&gated.rows.every(row=>adjusted(row)===row))return {...gated,rows:persistent,attackWeakening,move};
  const rows=native.filter(row=>scaled.has(row)).map(adjusted), down={...move.down};
  const lanes={def:'defDown',mnd:'sprDown',asl:'aslDown',api:'apiDown',abl:'ablDown',ash:'ashDown',ama:'amaDown',
    efi:'efiDown',eic:'eicDown',ewi:'ewiDown',eea:'eeaDown',eth:'ethDown',ewa:'ewaDown',esh:'eshDown',eda:'edaDown',uar:'uarDown',aar:'aarDown'};
  for(const key of new Set(allBaked.filter(row=>adjusted(row)!==row).map(row=>row.key))){
    const slot=lanes[key];
    if(!slot||!Number.isFinite(down[slot]))continue;
    const nativeMax=Math.max(0,...allBaked.filter(row=>row.key===key).map(row=>-row.amount));
    if(down[slot]===nativeMax)down[slot]=Math.max(0,...allBaked.filter(row=>row.key===key&&scaled.has(row)).map(row=>-adjusted(row).amount));
  }
  const retired=new Set(native.filter(row=>gated.removed.has(row)&&!rows.some(other=>other.sourceId===row.sourceId)).map(row=>row.sourceId).filter(Boolean));
  return {...gated,rows:persistent,attackWeakening,move:{...move,down,targetCountEffects:move.targetCountEffects?.filter(row=>!retired.has(row.id)),
    battle:{...move.battle,preHitElementDebuffs:rows,mapGrantedBeforeOverride:grants.filter(row=>scaled.has(row)).map(adjusted)}}};
}
function mapStatRollDisplay({rows,...roll}){
  return {...roll,name:[...new Set(rows.map(row=>row.name))].join(' / '),
    ...(rows.some(row=>row.key==='spd'&&row.amount<0)?{consequence:'Slower future CT gain; current CT is unchanged.'}:{})};
}
const mapOrdinaryWeakeningLanes=new Set(['atk','mag','def','mnd','hit','avd','spd','dex','luk','uar','aar',
  'asl','api','abl','ash','ama','efi','eic','ewi','eea','eth','ewa','esh','eda','all-element-res',
  'crit-dmg','crit-dmg-res','type-chain-res','element-chain-res','healing-power']);
function mapWeakeningRate(state,actor,target){
  const rate=!commandAlly(actor,target)?effectiveReport(target,state)?.stats?.['debuff-weakening']:0;
  return Number.isInteger(rate)&&rate>0&&rate<=100?rate:0;
}
function mapAttackLocalWeakening(actor,target,move){
  if(commandAlly(actor,target)||move.battle.kind!=='damage'||move.battle.evocation||move.battle.resourceDrain||move.battle.normal||
    activeAilment(actor.status?.toad)||!mapLinkedGate(actor,'reraise'))return [];
  const row=actor.status?.['map-attack-local-weakening:BUFF_LW_SWD_M_2_2_EN'];
  return row?.amount===-30?[{status:'stat',key:'debuff-weakening',amount:row.amount,turns:1}]:[];
}
const mapWeakeningDownRow=row=>row.status==='stat'&&row.key==='debuff-weakening'&&row.amount<0;
function mapProjectedWeakening(state,actor,target,landed){
  const down=landed.filter(mapWeakeningDownRow);
  if(!down.length)return mapWeakeningRate(state,actor,target);
  const status={...target.status},key='map-stat:debuff-weakening:down';
  const current=activeStatLanes(target).get('debuff-weakening')?.down??0;
  const amount=Math.min(...down.map(row=>row.amount));
  if(amount<current)status[key]={delta:amount,turns:down.find(row=>row.amount===amount).turns};
  return mapWeakeningRate(state,actor,{...target,status});
}
function mapWeakeningRow(row,rate){
  if(!rate||row.status!=='stat'||!Number.isInteger(row.amount)||row.amount>=0||
    !mapOrdinaryWeakeningLanes.has(row.key))return row;
  const magnitude=Math.round(-row.amount*(100-rate)/100);
  return {...row,amount:magnitude?-magnitude:0,...(magnitude===0?{landedZeroDebuff:true}:{})};
}
function applyMapStatsWithResistance(state,actor,target,rows,phase,choices,move,changes,patchFor,log,outcomes,attackWeakening=[]){
  const current={...target,...changes.get(target.key)};
  const preview=choices?.[mapStatPreview]===true;
  const gated=mapGateStatDebuffs(state,actor,current,rows,phase,choices,preview);
  if(gated.error)return gated.error;
  if(preview&&gated.rolls.length)outcomes.push({key:target.key,statDebuffRolls:gated.rolls.map(mapStatRollDisplay)});
  for(const name of gated.resisted)log.push(label(target)+' resisted '+name+(phase==='after'?' on hit':phase==='before'?' before damage':' on resolve')+'.');
  const weakening=phase==='after'?mapProjectedWeakening(state,actor,current,[...gated.rows,...attackWeakening]):0;
  const applied=weakening?gated.rows.map(row=>mapWeakeningRow(row,weakening)):gated.rows;
  return applyMapBuff(target,applied,move,changes,patchFor,log,outcomes);
}
function mapApplyRepeatedDamageTriggers(target,patch,impactHp,hpDamage,notes,survival=null){
  const max=target.maxHp??target.maxHP??statReport(target)?.stats?.hp;
  if(!finite(max)||max<=0||impactHp<=0)return;
  let status={...(patch.status??target.status)};
  let resolved=false;
  for(const [key,rule] of Object.entries(status)){
    if(!key.startsWith('map-repeat-low-hp:')||!target.status?.[key]||!mapValidDamageTrigger(rule)||
      !Number.isInteger(rule.remaining)||rule.remaining<1||rule.remaining>rule.charges||
      (rule.event==='damage-max-hp-share'?
        hpDamage*100<max*rule.threshold:
        survival==='reraise'||(rule.inclusive?impactHp*100>max*rule.threshold:impactHp*100>=max*rule.threshold)))continue;
    const {kind,amount,mutations}=rule.payload;
    if(kind==='armed-effects'&&(mutations.some(m=>m.kind==='heal-percent'&&activeAilment(status.curse)||
      m.kind==='ap'&&mapApRecoveryBlocked(status))||survival))
      return 'Overlapping survival or prevented payload on this low-HP reaction is not verified.';
    if(kind==='heal-haste' &&(survival||activeAilment(status.curse)||mapStatusNullified(status,'haste')))
      return 'Whether a prevented effect or overlapping survival spends the paired low-HP trigger is not verified.';
    const remaining=rule.remaining-1;
    if(remaining)status[key]={...rule,remaining};else delete status[key];
    let detail;
    if(kind==='courage'){
      if(!liveSurvival(status.courage))status.courage={source:rule.source};
      detail='Courage';
    }else if(kind==='armed-effects'){
      const applied=[];
      for(const mutation of mutations){
        const value=mutation.amount;
        if(mutation.kind==='heal-percent'){
          const gain=Math.max(0,Math.min(max-patch.hp,Math.floor(max*value/100)));
          patch.hp+=gain;applied.push('restored '+gain+' HP');
        }else if(mutation.kind==='ap'){
          const ap=patch.ap??target.ap,cap=target.maxAp??target.maxAP;
          if(!nonnegative(ap)||!nonnegative(cap)||cap<ap)return 'The low-HP reaction needs a verified AP pool.';
          patch.ap=Math.min(cap,ap+value);applied.push('restored '+(patch.ap-ap)+' AP');
        }else if(mutation.kind==='hate'){
          const hate=mapCurrentHate({...target,...patch,status});
          if(!Number.isSafeInteger(hate))return 'The low-HP reaction needs a verified Hate value.';
          patch.battleHate=hate+value;applied.push('Hate '+value);
        }else if(mutation.kind==='agi-percent'){
          const base=statReport(target)?.basicStats?.spd;
          if(!nonnegative(base))return 'The low-HP reaction needs verified base AGI.';
          const delta=Math.floor(base*value/100),key='map-stat:spd',prior=status[key];
          if(prior?.delta<=delta||!prior)
            status[key]={delta,turns:prior?.delta===delta?Math.max(prior.turns??0,mutation.turns):mutation.turns,name:'AGI',source:rule.source};
          applied.push('AGI +'+value+'%');
        }
      }
      detail=applied.join(', ');
    }else if(kind==='heal-haste'){
      const gain=Math.max(0,Math.min(max-patch.hp,Math.floor(max*amount/100)));
      patch.hp+=gain;
      const previous=status.haste, turns=typeof previous==='number'?previous:previous?.turns??0;
      status=withAppliedMapStatus(status,'haste',previous===true?true:Math.max(turns,rule.payload.hasteTurns));
      detail='restored '+gain+' HP and gained Haste';
    }else if(kind==='heal-percent'){
      const gain=activeAilment(status.curse)?0:Math.min(max-patch.hp,Math.floor(max*amount/100));
      patch.hp+=Math.max(0,gain);
      detail='restored '+Math.max(0,gain)+' HP';
    }else if(kind==='ap'){
      const ap=patch.ap??target.ap, cap=target.maxAp??target.maxAP;
      const gain=!mapApRecoveryBlocked(status)&&finite(ap)&&finite(cap)?Math.max(0,Math.min(cap-ap,amount)):0;
      if(gain)patch.ap=ap+gain;
      detail='restored '+gain+' AP';
    }else if(kind==='ct'){
      const gain=mapCtUpBlocked(status)?0:amount, ct=patch.ct??target.ct;
      if(gain&&finite(ct))patch.ct=ct+gain;
      detail='CT +'+gain+'%';
    }
    notes.push(rule.source+': '+detail+' ('+remaining+' left).');
    resolved=true;
  }
  if(resolved)patch.status=status;
}
// A typed destruction is not generic dispel, barrier destruction or a
// successful-hit rider. All-damage Spike eligibility is unverified.
function mapBeforeTypedSpikeBreak(status,move){
  const scope=move.battle.preDamageSpikeBreak,spike=status['map-spikes'];
  if(!scope||!spike||!(spike.hits>0||spike.turns>0))return {status};
  if(spike.scope==='all')return {error:'Typed Spike destruction against all-damage Spikes is not verified.'};
  if(spike.scope!==scope)return {status};
  const clean={...status};delete clean['map-spikes'];
  return {status:clean,removed:{effect:'typed-spike',label:scope==='magical'?'Magical Spikes':'Physical Spikes',timing:'before'}};
}
function damageOne(state,actor,target,move,hitList,critical=false,sequenceReactions=null){
  actor=withMapOpeningCasterEffects(withMapCasterCleanse(actor,move),move);
  if(target.key===actor.key)target=actor;
  const incoming=activeMapRemovals(state,actor,move,target);
  const originalStatus=target.status??{};
  const spikeBreakSealed=Boolean(move.battle.preDamageSpikeBreak&&mapOperationSealed(actor,'spikeBreak',state));
  const typedSpike=spikeBreakSealed?{status:originalStatus}:mapBeforeTypedSpikeBreak(originalStatus,move);
  if(typedSpike.error)return typedSpike;
  const before=mapAttackDispelPhase(state,actor,typedSpike.status,incoming,'before',move);
  if(before.error)return before;
  const afterWardState=mapHasteDispelWard(before.status)&&before.layers.includes('haste')?
    removeMapBuffLayer(before.status,['haste']):before.status;
  const after=mapAttackDispelPhase(state,actor,afterWardState,incoming,'after',move,critical?move.battle.criticalRemovalRules??[]:[]);
  if(after.error)return after;
  const rules=incoming.filter(row=>!mapBlockedAttackRemoval(row,'before',before)&&!mapBlockedAttackRemoval(row,'after',after));
  // Named pre-hit survival removal resolves through the damage rules below.
  // Hold only the linked Area Res case until its damage evaluation order
  // can be verified; the unit-target and ordinary Reraise paths are unchanged.
  if(move.size==='area'&&before.layers.includes('reraise')&&liveSurvival(before.status.reraise)&&
    before.status['map-stat:aar:linked:reraise:BUFF_LW_SSA_M_3_2']?.requiresStatus==='reraise')
    return {error:'Widened attack damage after removing Reraise-linked Area Attack Res is not verified.'};
  const beforeStatus=removeMapBuffLayer(before.status,before.layers);
  if(beforeStatus!==originalStatus)target=mapWithHpStatus(target,beforeStatus);
  const report=effectiveReport(actor,state),targetReport=effectiveReport(target,state);
  const neutral=move.mode==='skip'&&move.baseStat==='hp';
  const mixed=move.mode==='mixed';
  const reductionLane=move.mode==='magical'?'magic-dr':'physical-dr';
  if(!neutral&&move.size==='area'&&targetReport?.auraConflicts?.some(key=>
    (move.mode==='mixed'||key===move.mode+'-wide')&&['physical-wide','magical-wide'].includes(key)))
    return {error:label(target)+' has overlapping wider-area damage reduction auras.'};
  if(!neutral&&targetReport?.auraConflicts?.includes(reductionLane))
    return {error:label(target)+' has overlapping damage reduction auras; stacking is not verified.'};
  if(!targetReport?.stats||!report?.stats)return {error:'Both units need loaded stat reports.'};
  const status=target.status??{},data=targetReport.stats;

  if(status.limitedDR)return {error:label(target)+' has a damage effect this simulator does not resolve yet.'};
  if(status.damageModifiers||status.distanceReduction||status.widerAreaReduction)return {error:'Active distance/area damage modifiers are not modeled on the map.'};
  if(neutral&&(target.chains?.type?.hits||target.chains?.element?.hits))return {error:'Neutral Drain Force interaction with existing chains is not verified.'};
  const distance=neutral?{rate:0}:liveDistanceReduction(state,actor,target,move);
  if(distance.error)return {error:distance.error};
  const partialWide=['physical','magical'].filter(lane=>(data[lane+'-wide-linear']??0)>0&&
    (move.mode===lane||mixed));
  if(!neutral&&move.size==='area'&&partialWide.length&&
    (!Number.isSafeInteger(move.battle.areaPanelCount)||move.battle.areaPanelCount<1))
    return {error:'Wider Attack Area reduction needs a verified panel footprint.'};
  if(!neutral&&move.size==='area'&&partialWide.some(lane=>(data[lane+'-wide']??0)>0))
    return {error:'Overlapping Wider Attack Area reductions are not verified.'};
  const readWide=lane=>move.size==='area'?Math.max(0,Math.min(100,Math.max(data[lane+'-wide']??0,
    (data[lane+'-wide-linear']??0)*Math.max(0,Math.min(12,(move.battle.areaPanelCount??1)-1))/12))):0;
  if(!neutral&&['physical','magical'].some(lane=>readWide(lane)>0&&move.kitRemovals?.includes('wide:'+lane)&&
    !mapRemovalLayers(rules,'before').includes('wide:'+lane)))
    return {error:'Removing wider-area reduction during an attack is not yet verified.'};
  const defender={...targetReport,id:'formation:'+target.key,tiers:[data]};
  // A temporary absolute piercing buff and the move's own pre-hit grant share a lane;
  // the stronger grant wins rather than applying the bonus twice.
  const ownLanes=activeStatLanes(actor),castPiercing=Object.fromEntries(Object.entries(move.selfPiercing??{}).map(([key,value])=>
    [key,Math.max(0,value-Math.max(0,(ownLanes.get(key)?.ordinaryUp??0)+(ownLanes.get(key)?.down??0)))]));
  const max=actor.maxHp??actor.maxHP??report.stats.hp, affinity=neutral?unitElementAffinity(report.element,targetReport.element):1;
  if(neutral&&(!finite(max)||max<=0||affinity==null))return {error:'The neutral hit needs known Max HP and unit elements.'};
  const attackReport=neutral?{...report,stats:{...report.stats,hp:max}}:move.battle.ignoresAttackTypeBonus?
    {...report,stats:{...report.stats,['atk-type-'+move.attackType]:0}}:report;
  const input=abilityStartingInputs(attackReport,{...move,selfPiercing:castPiercing},defender,{roleDefaults:false});
  if(!finite(input.base)||!finite(input.modifier))return {error:'Both weighted attack power and modifier must be known.'};
  const defense={type:input.targetType,def:input.targetDef,element:input.targetElement,size:input.targetSize};
  const warns=[
    report.approximateLoadout||targetReport.approximateLoadout?'Loadout has unresolved choices.':'',
    Object.values(defense).some(key=>key&&!finite(data[key]))?'Blank archived defenses treated as 0.':'',
    move.mode==='magical'&&(!finite(report.stats.fai)||!finite(data.fai))?'Faith assumed from player defaults (97).':'',
    move.mode==='physical'&&!finite(report.stats.brv)?'Bravery assumed 97.':''
  ].filter(Boolean);
  const previous=target.chains??{};
  const typeKey=input.targetType, elementKey=input.targetElement;
  const starts=(track,key)=>!move.battle.ignoresChains&&key&&track?.key===key?Math.min(20,track.hits):0;
  const chain={
    typeLinks:starts(previous.type,typeKey),
    elementLinks:starts(previous.element,elementKey),
    typeChainRes:targetReport.offense?.['Type Chain Resistance']??targetReport.offense?.['Type Chain Res']??0,
    elementChainRes:targetReport.offense?.['Elemental Chain Resistance']??targetReport.offense?.['Elemental Chain Res']??0
  };
  const opening=mapBeforeDamageDebuffs(actor,move,target);
  const grantedOpening=move.battle.mapGrantedBeforeOverride??mapGrantedStatDebuffs(actor,move,target,true);
  const activeLanes=activeStatLanes(target);
  const strongestOpeningDown=(rows,key)=>Math.max(0,...rows.filter(row=>row.key===key).map(row=>-row.amount));
  for(const [key,lane] of [['type-chain-res','typeChainRes'],['element-chain-res','elementChainRes']])
    chain[lane]+=Math.min(0,-strongestOpeningDown(opening,key)-(activeLanes.get(key)?.down??0));
  const allShields=mapBarrierLanes(status);
  const spike=status['map-spikes'];
  const spikeMatch=spike&&(spike.hits>0||spike.turns>0)&&
    (mixed||!neutral&&(spike.scope==='all'||spike.scope===move.mode));
  // Grants can coexist; hold only attacks where both could mitigate.
  const matchingShield=allShields.all??allShields[move.mode];
  if(spikeMatch&&(mixed||matchingShield||(move.battle.spikeFollowUp&&spike.sourceKind!=='multi-hit-reaction')||
    rules.some(row=>['barrier','dispel'].includes(row.effect))||!spikeBreakSealed&&/spike (?:destruction|break)|destroy[^.]*spikes/i.test(move.description??'')))
    return {error:'Spike interaction with this attack is not verified.'};
  const currentShield=spikeMatch?spike:allShields.all??allShields[move.mode]??status.barrier;
  const finalDamage=mapFinalDamageInputs(report,targetReport,move,opening,state,actor,target);
  if(finalDamage.error)return finalDamage;
  const next={
    ...input,...archivedDefenses(data,defense),...chain,...finalDamage,
    // Hero ruling: Berserk boosts only the acting unit’s basic attack.
    other:affinity*(move.battle.normal&&mapControlMode(actor.status)==='berserk'?1.5:1),
    damageReduction:neutral?0:data[move.mode==='magical'?'magic-dr':'physical-dr']??data[move.mode==='magical'?'mdr':'pdr']??0,
    attackRules:rules,distanceGuard:move.mode==='physical'?0:distance.rate,
    wideguard:neutral||move.mode==='physical'?0:readWide(move.mode),
    physicalDistanceGuard:!neutral&&move.mode==='physical'?distance.rate:0,
    physicalWideGuard:!neutral&&move.mode==='physical'?readWide(move.mode):0,
    // Spikes use the same per-hit barrier calculation as ordinary barriers.
    mapAttackInstance:true,targetBarrier:Boolean(currentShield),barrierRate:currentShield?.reduction,barrierHits:currentShield?.hits,barrierTurns:currentShield?.turns,barrierCapacity:currentShield?.capacity,barrierScope:currentShield?.scope,
    targetProtect:Boolean(status.protect),protectRate:status.protect?.rate??status.protectRate,
    targetShell:Boolean(status.shell),shellRate:status.shell?.rate??status.shellRate,targetHaste:Boolean(status.haste),
    targetCourage:liveSurvival(status.courage),targetReraise:liveSurvival(status.reraise),
  };
  // Existing flat breaks compete with this move’s before-damage break on
  // the same lane. Keep the active break out of the base before comparing.
  const critResKey='crit-dmg-res';
  const critResDown=-strongestOpeningDown(opening,critResKey);
  next.criticalDamageRes=(data[critResKey]??0)+Math.min(0,critResDown-(activeLanes.get(critResKey)?.down??0));
  if(!neutral&&report.species?.includes(1)){
    const key='human-res', openingDown=-strongestOpeningDown(opening,key), activeDown=activeLanes.get(key)?.down??0;
    next.speciesResistance=(targetReport.offense?.['Human Res']??data[key]??0)+Math.min(0,openingDown-activeDown);
  }
  const countCurves=evaluateTargetCountEffects(move,{targets:mapVerifiedTargetCount(state,actor,hitList)});
  const scaledDefense=targetCountResDownRules(countCurves);
  for(const [lane,key] of Object.entries(defense)){
    const scaled=scaledDefense.find(rule=>rule.effect===key);
    if(scaled)next[lane+'Down']=Math.max(next[lane+'Down']??0,scaled.amount);
    const elementLane=lane==='element'&&mapElementResKeys.includes(key);
    const allDown=elementLane?strongestOpeningDown(opening,'all-element-res'):0;
    // These later-attack grants aren't part of the move's baked-in down
    // fields. Add them at the same phase without stacking a matching lane.
    const grantDown=strongestOpeningDown(grantedOpening,key);
    if(grantDown)next[lane+'Down']=Math.max(next[lane+'Down']??0,grantDown);
    const prior=-Math.min(activeLanes.get(key)?.down??0,elementLane?activeLanes.get('all-element-res')?.down??0:0), down=lane+'Down';
    if(allDown)next[down]=Math.max(next[down]??0,allDown);
    if(prior&&next[down]>0){
      next[lane]+=prior;
      next[down]=Math.max(next[down],prior);
    }
  }
  if(mixed){
    // Kotetsu and Mafreidyne share the full equipment MAG term; each keeps its own archived primary basis.
    const equipment=report.equipmentStats?.mag;
    if(!finite(equipment)||!finite(input.brave)||!finite(input.faith))
      return {error:'Mixed damage needs the equipment-only attack layer and known Brave/Faith inputs.'};
    if(![report.stats.brv,report.stats.fai,data.fai].every(finite))warns.push('Missing Brave/Faith uses the Workshop defaults.');
    if(targetReport.auraConflicts?.some(lane=>['physical-dr','magic-dr'].includes(lane)))return {error:'Mixed damage reduction auras overlap.'};
    const mitigation=mixedDamageMitigation(...['physical','magical'].map(lane=>{
      const magical=lane==='magical',key=magical?'mnd':'def', dr=magical?'magic-dr':'physical-dr';
      const penKey=magical?'spr-pen':'def-pen', drKey=magical?'magic-dr-pen':'physical-dr-pen';
      const gap=liveDistanceReduction(state,actor,target,{...move,mode:lane});
      if(gap.error)throw new RangeError(gap.error);
      const actionDown=move.down?.[magical?'sprDown':'defDown']??0,existingDown=-(activeLanes.get(key)?.down??0);
      return {defense:(data[key]??0)+existingDown,down:Math.max(actionDown,existingDown),
        defensePen:Math.max(report.stats[penKey]??0,move.selfPiercing?.[penKey]??0),
        reduction:data[dr]??data[magical?'mdr':'pdr']??0,reductionPen:report.stats[drKey]??0,distance:gap.rate,wide:readWide(lane)};
    }));
    const shields={...allShields};
    for(const row of rules)if(row.timing==='before'&&!row.conditional){
      if(row.effect==='barrier'){
        if(!row.scope||row.scope==='all')for(const key of Object.keys(shields))delete shields[key];
        else delete shields[row.scope];
      }
    }
    Object.assign(next,{base:input.base+equipment,mode:'mixed',brave:input.brave,faith:input.faith,
      def:mitigation.defense,defDown:0,defPen:0,damageReduction:mitigation.reduction,damageReductionPen:0,
      distanceGuard:mitigation.distance,wideguard:mitigation.wide,mixedBarriers:shields,targetBarrier:false});
  }
  next.targetEffects=forecastTargetEffectInput(next,move,rules);
  if(mixed){
    const defended=next.targetEffects.resolution.beforeHit;
    const protection=[{key:'protect',label:'Protect',rate:next.protectRate},{key:'shell',label:'Shell',rate:next.shellRate}]
      .filter(row=>defended[row.key]);
    if(protection.some(row=>!finite(row.rate)||row.rate<=0||row.rate>100))
      return {error:'The target’s active Protect or Shell rate is unknown.'};
    next.mixedProtection=protection;
  }
  if(next.targetEffects.unknownProtection)return {error:'Protect/Shell reduction is unknown for the target.'};
  const conditional=liveMapDamageState(state,actor,target,move,hitList,next.targetEffects.resolution.beforeHit);
  const replacementPotency=activeStatBonuses(actor)['skill-potency-'+move.id]??0;
  next.modifier+=conditional.bonus+replacementPotency;
  next.attackRules=[...rules,...targetCountResDownRules(conditional.curves)];
  const criticalBonus=critical?mapCriticalBonus(actor,move):null;
  const calculate=input=>Array.isArray(critical)?
    (criticalBonus===null?null:calculateWorkshopDamage({...input,criticalIndexes:critical,criticalBonus})):
    critical?forecastCriticalDamage(input,criticalBonus):calculateWorkshopDamage(input);
  const result=calculate(next);
  if(!result)return {error:'A manual critical hit is not supported for this move or loadout.'};
  const spikeCovered=spikeMatch?(next.targetEffects.resolution.applied.find(row=>row.effect==='barrier')?.hits??0):0;
  let spikeReturn=0;
  if(spikeCovered>0&&Number.isInteger(spike.returnRate)&&spike.returnRate>0){
    // Re-run the same attack, including existing defenses, chain links,
    // per-packet rounding and damage limits, without just the Spike shield.
    const unshielded={...next,targetBarrier:false};
    unshielded.targetEffects=forecastTargetEffectInput(unshielded,move,rules);
    // Only packets covered by Spikes contribute to the existing return formula.
    const incoming=calculate(unshielded)?.hits.slice(0,spikeCovered).reduce((sum,hit)=>sum+hit.damage,0)??0;
    spikeReturn=Math.floor(incoming*spike.returnRate/100);
  }
  // One prior hit gives one link to the next matching hit. A mismatch
  // replaces that track only; each target keeps its own tracks.
  const track=(key,start)=>key?{key,hits:Math.min(20,start+result.hits.length)}:null;
  // Spending positive TP is distinct from zero-cost/Esper records that
  // happen to share the archive cost category. TP cannot directly KO enemies.
  const nonlethalTp=move.battle.tp>0&&!commandAlly(actor,target);
  let damageRoom=nonlethalTp?Math.max(0,target.hp-1):Infinity;
  const appliedHits=result.hits.map(hit=>{
    const amount=Math.min(hit.damage,damageRoom);
    damageRoom-=amount;return amount;
  });
  const directHpDamage=appliedHits.reduce((sum,n)=>sum+n,0);
  const patch={hp:Math.max(0,target.hp-directHpDamage),chains:{
    type:track(typeKey,chain.typeLinks),element:track(elementKey,chain.elementLinks)
  }};
  if(move.battle.ignoresChains)delete patch.chains;
  // A multi-hit attack counts once. Follow-ups resolve separately; turn-end Poison bypasses this path.
  const damagingInstance=directHpDamage>0;
  if(damagingInstance)patch.damageInstancesTaken=(target.damageInstancesTaken??0)+1;
  const {beforeHit,afterHit,removed}=next.targetEffects.resolution;
  const remainingSurvival=['courage','reraise'].filter(key=>beforeHit[key]&&(key!=='reraise'||!activeAilment(status.curse)));
  const survivalNotes=[...(before.blocked?[mapDispelNote(before)]:[]),...(after.blocked?[mapDispelNote(after)]:[])];

  if(nonlethalTp&&directHpDamage<result.total)survivalNotes.push('TP abilities cannot directly KO an enemy.');
  let survival=null;
  if(!patch.hp&&remainingSurvival.length){
    if(remainingSurvival.length!==1||
      removed.some(row=>row.timing==='after'&&remainingSurvival.includes(row.effect)))
      return {error:'Lethal survival timing is not verified for overlapping Courage/Reraise or removal after damage.'};
    const [key]=remainingSurvival;
    if(key==='courage')patch.hp=1;
    else{
      const max=mapUnbuffedMaxHp(target)||targetReport.stats.hp,rate=status.reraise?.rate;
      if(!Number.isInteger(rate)||rate<1||rate>100||!finite(max)||max<=0)return {error:'Reraise is active but its restored HP is not verified.'};
      patch.hp=mapReraiseRecovery(max,rate,status);
      survivalNotes.push('Reraise: restored '+patch.hp+' HP.');
    }
    survival=key;
    if(key==='courage')survivalNotes.push('Courage: survived at 1 HP.');
    const grantKey=status[key]?.oncePerBattleKey;
    if(grantKey)patch.survivalUses={...target.survivalUses,[grantKey]:true};
  }
  for(const row of removed)if(survivalEffect(row.effect))
    survivalNotes.push(row.label+' removed '+(row.timing==='before'?'before damage.':'after damage.'));
  if(status.barrier||status.protect||status.shell||status.haste||status.courage||status.reraise){
    const current=next.targetEffects.resolution.afterHit;
    if(!current)return {error:'Could not reconcile active defenses after the hit.'};
    patch.status={...status,
      ...(status.barrier&&!spikeMatch?{barrier:current.barrier?.capacity?result.capacityBarrierAfter:current.barrier}:{}),
      ...(status.protect?{protect:current.protect?status.protect:false}:{}),
      ...(status.shell?{shell:current.shell?status.shell:false}:{}),
      ...(status.haste?{haste:current.haste?status.haste:false}:{}),
      ...(status.courage?{courage:current.courage&&survival!=='courage'?status.courage:false}:{}),
      ...(status.reraise?{reraise:current.reraise&&survival!=='reraise'?status.reraise:false}:{})};
  }
  if(mixed&&Object.keys(allShields).length)patch.status=mapBarrierStatus(patch.status??status,result.mixedBarriersAfter??{});
  else if(!spikeMatch&&(Object.keys(status.barriers??{}).length>0||Object.keys(allShields).length>1||Object.values(allShields).some(row=>row.turns>0||row.capacity>0))){
    const after={...allShields};
    for(const row of rules)if(!row.conditional){
      if(row.effect==='barrier'&&(!row.scope||row.scope==='all'))for(const key of Object.keys(after))delete after[key];
      else if(row.effect==='barrier'){delete after[row.scope];if(row.scope==='magical')delete after.all;}
    }
    if(currentShield){
      let remaining=next.targetEffects.resolution.afterHit.barrier;
      if(remaining?.capacity)remaining=result.capacityBarrierAfter;
      if(remaining)after[currentShield.scope??'all']=remaining;
      else delete after[currentShield.scope??'all'];
    }
    patch.status=mapBarrierStatus(patch.status??status,after);
  }
  // Only real HP attack damage can clear these older statuses. Fixed splash
  // and Poison do not use this path; on-hit payloads can apply a fresh status.
  if(directHpDamage>0&&!nonlethalTp&&move.battle.tp===0){
    const ended=['sleep','charm','confusion'].filter(key=>activeAilment(status[key]));
    if(ended.length){
      const remaining={...(patch.status??status)};
      for(const key of ended){
        delete remaining[key];
        survivalNotes.push(key==='sleep'?'This hit woke '+label(target)+'.':
          'This hit cleared '+(key==='charm'?'Charm':'Confusion')+' on '+label(target)+'.');
      }
      patch.status=remaining;
    }
  }
  if(after.layers.length||beforeStatus!==originalStatus||after.blocked){
    let nextStatus=patch.status??status;
    if(after.blocked){
      nextStatus={...nextStatus};
      if(after.status.dispelGuard)nextStatus.dispelGuard=after.status.dispelGuard;
      else delete nextStatus.dispelGuard;
    }
    patch.status=removeMapBuffLayer(nextStatus,after.layers);
  }
  if(spikeCovered>0&&Number.isInteger(spike.hits)){
    const remaining={...(patch.status??status)};
    const hits=next.targetEffects.resolution.afterHit.barrier?.hits??0;
    if(hits>0)remaining['map-spikes']={...spike,hits};
    else delete remaining['map-spikes'];
    patch.status=remaining;
  }
  if(survival==='reraise')applyMapReraisePayload(target,patch,status,survivalNotes);
  const maxHp=target.maxHp??target.maxHP??targetReport.stats.hp;
  if(status['flower-hate-trigger']&&patch.hp>0&&patch.hp<target.hp&&finite(maxHp)&&maxHp>0&&patch.hp*100<maxHp*20){
    patch.status={...(patch.status??status),'flower-hate-trigger':false,'flower-hate-down':{amount:-6,source:'Flower Blessing'}};
    survivalNotes.push('Flower Blessing: Hate −6 (one-time trigger).');
  }
  const impactHp=patch.hp;
  const emergency=status['after-hit-heal'];
  if(emergency&&patch.hp>0&&patch.hp<target.hp&&!target.status?.curse&&finite(maxHp)&&maxHp>0&&
    (emergency.inclusive?patch.hp*100<=maxHp*emergency.threshold:patch.hp*100<maxHp*emergency.threshold)){
    const recovered=Math.min(maxHp-patch.hp,Math.floor(maxHp*emergency.rate/100));
    patch.hp+=recovered;
    patch.status={...(patch.status??status),'after-hit-heal':false};
    survivalNotes.push(emergency.source+': restored '+recovered+' HP (one-time trigger).');
  }
  const reactionStatus=patch.status??status;
  if(reactionStatus['map-multi-hit-recovery']||reactionStatus['map-multi-hit-spikes']){
    const observation={damageHits:appliedHits.filter(amount=>amount>0).length,packets:appliedHits.length,survival,
      shieldOverlap:Object.keys(allShields).length>0||Boolean(spike&&spike.sourceKind!=='multi-hit-reaction'),
      otherRecovery:Boolean(emergency)||Object.entries(status).some(([key,row])=>key.startsWith('map-repeat-low-hp:')&&row?.remaining>0),
      absorbed:appliedHits.some(amount=>amount<=0),mixed,neutral,nonlethalTp};
    if(sequenceReactions){
      const observations=sequenceReactions.get(target.key)??[];
      observations.push(observation);sequenceReactions.set(target.key,observations);
    }else{
      const reactionError=mapApplyDamageSequenceReactions(target,patch,[observation],survivalNotes);
      if(reactionError)return {error:reactionError};
    }
  }
  if(directHpDamage>0&&impactHp>0){
    const triggerError=mapApplyRepeatedDamageTriggers(target,patch,impactHp,directHpDamage,survivalNotes,survival);
    if(triggerError)return {error:triggerError};
  }
  const guardContext=damageContextGuards(next);
  if(distance.rate)survivalNotes.push(distance.rate+'% '+(move.mode==='magical'?'Magic':'Physical')+
    ' distance-based DR at '+distance.distance+' panels'+(guardContext.distance.typed?' → '+guardContext.distance.effectiveTyped+'% after piercing':'')+' (Workshop estimate).');
  if(guardContext.wide.typed)survivalNotes.push('Physical Wideguard: '+guardContext.wide.typed+'% → '+guardContext.wide.effectiveTyped+'% after piercing.');
  const penetration=[
    [defense.def==='mnd'?'SPR':'DEF',neutral?0:next.defPen],
    [({asl:'Slash',api:'Pierce',abl:'Strike',ash:'Missile',ama:'Magic'})[typeKey]??'Attack type',next.typePen],
    [defense.size==='aar'?'Area':'Unit',next.sizePen],
    [move.mode==='magical'?'Magic DR':'Physical DR',neutral?0:next.damageReductionPen]
  ].filter(([,value])=>finite(value)&&value!==0).map(([name,value])=>({name,value}));
  // Record impact-time lanes, never treat an archived seal or unsupported effect as applied.
  const impact={penetration,removed:removed.filter(row=>['barrier','protect','shell','haste','courage','reraise'].includes(row.effect))
    .map(row=>({name:row.label,timing:row.timing})),unmodeledSeals:(move.seals??[]).some(seal=>!(move.battle.directSeals??[]).some(row=>
      row.phase===seal.timing&&row.turns===seal.turns&&row.lane===({barrierBreak:'barrier',debuffs:'apply-debuffs'}[seal.effect]??seal.effect)))};
  if(typedSpike.removed)impact.removed.unshift({name:typedSpike.removed.label,timing:'before'});
  if((originalStatus['map-multi-hit-recovery']||originalStatus['map-multi-hit-spikes'])&&before.layers.includes('multi-hit-reaction'))
    impact.removed.unshift({name:removalLaneLabels['multi-hit-reaction'],timing:'before'});
  return {patch,impact,damagingInstance,spikeReturn,damage:directHpDamage,hits:appliedHits,warns:[...warns,...conditional.notes,...survivalNotes],survival,
    conditionalNotes:[...conditional.notes,...(replacementPotency?[move.name+' temporary replacement: +'+replacementPotency+' modifier points.']:[]),...survivalNotes],calculation:{base:next.base,modifier:next.modifier,resistance:result.resistance,
      stages:result.hits.map((hit,index)=>spikeMatch?hit.stages.flatMap(stage=>stage.label==='Barrier'?(index<spikeCovered?[{...stage,label:'Spike mitigation'}]:[]):[stage]):hit.stages),beforeCap:result.hits.map(hit=>hit.beforeCap),chains:result.hits.map(hit=>hit.chain)}};
}
// Resolve one reactive proc after all immediate damage on this recipient,
// not once per move record or once per follow-up. Reflection is not an attack.
function mapApplyDamageSequenceReactions(target,patch,parts,notes){
  const status=patch.status??target.status??{};
  const spike=status['map-multi-hit-spikes'], recovery=status['map-multi-hit-recovery'];
  if(!(spike?.remaining>0||recovery?.remaining>0))return;
  const damageHits=parts.reduce((sum,row)=>sum+row.damageHits,0);
  const relevant=predicate=>parts.some(row=>row.damageHits>0&&predicate(row));
  const incomplete=parts.some(row=>row.packets>1&&(row.survival||row.absorbed));
  if(damageHits<2){
    if(incomplete&&spike?.remaining>0&&parts.some(row=>row.shieldOverlap||row.survival))
      return 'Multi-hit Spike grant with absorbed packets, survival, or overlapping defenses and damage reactions is not verified.';
    if(incomplete&&recovery?.remaining>0)return 'Multi-hit recovery while a packet is absorbed, survival triggers, recovery is suppressed, or another recovery competes is not verified.';
    return;
  }
  if(patch.hp<=0)return;
  const spend=(key,listener)=>{
    if(listener.remaining>1)patch.status[key]={...listener,remaining:listener.remaining-1};else delete patch.status[key];
  };
  if(spike?.remaining>0){
    if(recovery?.remaining>0||relevant(row=>row.survival||row.shieldOverlap||row.otherRecovery||row.mixed||row.neutral||row.nonlethalTp)||
      (status['map-spikes']&&status['map-spikes'].sourceKind!=='multi-hit-reaction'))
      return 'Multi-hit Spike grant with absorbed packets, survival, or overlapping defenses and damage reactions is not verified.';
    if(!Number.isSafeInteger(spike.remaining)||spike.remaining>3||!mapExactMultiHitSpikes(spike))
      return 'The multi-hit Spike grant is not verified.';
    const {scope,hits,reduction,returnRate,source}=spike;
    patch.status={...status,'map-spikes':{scope,hits,reduction,returnRate,name:'Spikes',source,sourceKind:'multi-hit-reaction'}};
    spend('map-multi-hit-spikes',spike);notes.push(source+': Spikes armed for the next two hits ('+(spike.remaining-1)+' reaction uses left).');
  }else if(recovery?.remaining>0){
    const pureCt=mapExactMultiHitCt(recovery);
    if(pureCt&&mapCtUpBlocked(status))return 'Whether a prevented multi-hit CT gain spends its charge is not verified.';
    if(relevant(row=>row.survival||row.otherRecovery)||!pureCt&&activeAilment(status.curse)||recovery.ap>0&&mapApRecoveryBlocked(status))
      return 'Multi-hit recovery while a packet is absorbed, survival triggers, recovery is suppressed, or another recovery competes is not verified.';
    const maxHp=patch.maxHp??target.maxHp??target.maxHP??statReport(target)?.stats?.hp;
    const ap=patch.ap??target.ap,maxAp=target.maxAp??target.maxAP;
    const lucian=recovery.sourceId==='SK_FF15_NCTT_P_1'&&recovery.hpPercent===20&&recovery.ap===20&&recovery.ct===15;
    const classic=recovery.hpPercent===30&&[0,10].includes(recovery.ap)&&!recovery.ct;
    if(!Number.isSafeInteger(recovery.remaining)||recovery.remaining>3||(!classic&&!lucian&&!pureCt)||
      ((lucian||pureCt)&&!finite(patch.ct??target.ct))||(!pureCt&&(!finite(maxHp)||maxHp<=0))||recovery.ap>0&&(!nonnegative(ap)||!finite(maxAp)||maxAp<ap))
      return 'Multi-hit recovery needs a verified grant and recipient resource caps.';
    const hpGain=pureCt?0:Math.max(0,Math.min(maxHp-patch.hp,Math.floor(maxHp*recovery.hpPercent/100)));
    const apGain=recovery.ap?Math.min(maxAp-ap,recovery.ap):0;
    const ctGain=(lucian||pureCt)&&!mapCtUpBlocked(status)?recovery.ct:0;
    patch.hp+=hpGain;if(apGain)patch.ap=ap+apGain;if(ctGain)patch.ct=(patch.ct??target.ct)+ctGain;
    patch.status={...status};spend('map-multi-hit-recovery',recovery);
    if(pureCt){notes.push(recovery.source+': CT +'+ctGain+'% ('+(recovery.remaining-1)+' uses left).');return;}
    notes.push(recovery.source+': restored '+hpGain+' HP'+(recovery.ap?' and '+apGain+' AP':'')+(ctGain?'; CT +'+ctGain+'%':'')+' ('+(recovery.remaining-1)+' uses left).');
  }
}
const mapExactMultiHitCt=step=>step.sourceId==='SK_FF7R_ELNA_S_2'&&step.hpPercent===0&&step.ap===0&&step.ct===20;
const mapExactMultiHitSpikes=step=>step.scope==='all'&&step.hits===2&&step.reduction===50&&step.returnRate===60;
function applyMapReraisePayload(target,patch,status,survivalNotes){
  patch.status={...mapStatusAfterKo(patch.status??status),reraise:false};
  patch.chains={type:null,element:null};
  const gain=mapReraiseCtGain(status.reraise,patch.status);
  if(gain&&finite(target.ct)){patch.ct=target.ct+gain;survivalNotes.push('After Reraise: CT +'+gain+'%.');}
  const ap=mapReraiseApGain(status.reraise,target);
  if(ap){patch.ap=target.ap+ap;survivalNotes.push('After Reraise: restored '+ap+' AP.');}
  const timed=mapReraiseTimedStatus(status.reraise,patch.status??status,target);
  if(timed.refreshed.length){
    patch.status=timed.status;
    survivalNotes.push('After Reraise: applied '+timed.refreshed.map(key=>timed.status[key].name??
      ({protect:'Protect',shell:'Shell',nullifyGuaranteed:'Guaranteed Hit nullification'})[key]).join(', ')+'.');
  }
}
// Fixed linked splash is HP damage, not another attack. Only capacity can
// absorb it; ordinary barrier charges, chains, and on-hit listeners stay intact.
function mapFixedSplash(target,damage){
  const status=target.status??{}, lanes=mapBarrierLanes(status);
  const pools=Object.entries(lanes).filter(([scope,lane])=>scope!=='magical'&&lane.capacity>0);
  if(pools.length>1||Object.entries(lanes).some(([scope,lane])=>scope!=='magical'&&lane.turns>0))
    return {error:'overlapping capacity or timed barrier'};
  const patch={}, notes=[];
  if(pools.length){
    const [scope,lane]=pools[0];
    const absorbed=Math.min(damage,lane.capacity);
    damage-=absorbed;
    if(absorbed<lane.capacity)lanes[scope]={...lane,capacity:lane.capacity-absorbed};
    else delete lanes[scope];
    patch.status=mapBarrierStatus(status,lanes);
  }
  patch.hp=Math.max(0,target.hp-damage);
  let survival=null;
  if(patch.hp===0){
    const courage=liveSurvival(status.courage);
    const reraise=liveSurvival(status.reraise)&&!activeAilment(status.curse);
    if(courage&&reraise)return {error:'overlapping Courage and Reraise'};
    if(courage||reraise){
      survival=courage?'courage':'reraise';
      const grant=status[survival];
      if(grant?.oncePerBattleKey)patch.survivalUses={...target.survivalUses,[grant.oncePerBattleKey]:true};
      if(courage){
        patch.hp=1;
        patch.status={...(patch.status??status),courage:false};
        notes.push('Courage: survived at 1 HP.');
      }else{
        const base=mapUnbuffedMaxHp(target)||statReport(target)?.stats?.hp;
        if(!Number.isInteger(grant?.rate)||grant.rate<1||grant.rate>100||!finite(base)||base<=0)
          return {error:'unknown Reraise recovery'};
        patch.hp=mapReraiseRecovery(base,grant.rate,status);
        notes.push('Reraise: restored '+patch.hp+' HP.');
        applyMapReraisePayload(target,patch,status,notes);
      }
    }
  }
  return {patch,damage,survival,notes};
}
function healOne(actor,target,move,step=null,state={}){
  if(activeAilment(target.status?.curse))return {hp:target.hp,healed:0,notes:['Curse prevents HP recovery.']};
  const max=target.maxHP??target.maxHp??statReport(target)?.stats?.hp;
  if(!finite(max)||max<=0||!finite(target.hp)||target.hp>max)return {error:'Target maximum HP is not known.'};
  const source=effectiveReport(actor), defender=effectiveReport(target), battle=move.battle;
  const magicHeal=step?step.unit==='mag':battle.healMagModifier>0;
  const casterFaith=source?.stats?.fai,targetFaith=defender?.stats?.fai;
  if(magicHeal&&!finite(source?.stats?.mag))return {error:'Caster MAG is not known.'};
  let distanceBonus=0;
  if(magicHeal&&step?.distanceCurve){
    const from=findTile(state,actor),to=findTile(state,target),curve=step.distanceCurve;
    if(!from||!to)return {error:'Healing by distance needs valid caster and recipient panels.'};
    const distance=Math.abs(from.x-to.x)+Math.abs(from.y-to.y);
    distanceBonus=Math.max(0,Math.min(distance,curve.end)-curve.start)*curve.perPanel;
  }
  let heightBonus=0;
  if(magicHeal&&step?.heightCurve){
    const tile=findTile(state,target),curve=step.heightCurve;
    if(!tile||tile.z<0)return {error:'Height healing needs a verified nonnegative recipient panel height.'};
    heightBonus=curve.mode==='linear'?tile.z*curve.perHeight:tile.z>0&&tile.z%curve.by===0?curve.bonus:0;
  }
  const amount=magicHeal?healingEstimate({mag:source.stats.mag,modifier:(step?.amount??battle.healMagModifier)+distanceBonus+heightBonus,
    caster:casterFaith??97,target:targetFaith??97,up:source.offense?.['Healing Power']??0,down:0}).mag:
    Math.floor(max*(step?.amount??battle.healMaxHpPercent)/100);
  const hp=Math.min(max,target.hp+amount);
  const notes=magicHeal?['MAG/Faith preview.',...(!finite(casterFaith)||!finite(targetFaith)?['Missing Faith uses 97.']:[])]:[];
  if(amount>hp-target.hp)notes.push((amount-(hp-target.hp))+' HP exceeds the recipient’s missing HP.');
  return {hp,healed:hp-target.hp,notes};
}
function mapAilmentImmunity(unit,key){
  const prefix='map-immunity:'+key;
  return Object.entries(unit.status??{}).find(([id,row])=>id===prefix&&row?.turns>0||
    id.startsWith(prefix+':linked:')&&row?.requiresStatus&&mapLinkedGate(unit,row.requiresStatus))?.[1];
}
function mapSelfSleepChance(unit,step,state){
  if(mapAilmentImmunity(unit,'sle')||mapStatusNullified(unit.status,'sleep'))return 0;
  const stats=effectiveReport(unit,state)?.stats??{};
  return statusLandingChance(step.baseRate,stats.fai*2,stats.sle);
}
function previewStatusChances(actor,unit,move,state={},hitList=[]){
  const a=effectiveReport(actor)?.stats??{},t=effectiveReport(unit)?.stats??{};
  const curves=evaluateTargetCountEffects(move,{targets:mapVerifiedTargetCount(state,actor,hitList),
    debuffs:mapDebuffCount(unit,mapBeforeDamageDebuffs(actor,move,unit))});
  return (applyTargetCountStatusRates(move.statuses,curves)??[]).map(effect=>{
    const persistent=move.battle.manualAilments?.some(row=>row.persistent===true&&row.sourceId===effect.id&&row.name===effect.name);
    const resistance=t[effect.key];
    const immunity=mapAilmentImmunity(unit,effect.key);
    if(immunity)return {key:effect.key,name:effect.name,turns:persistent?null:effect.turns,...(persistent?{persistent:true}:{}),timing:move.battle.kind==='status'?'On use':effect.timing,
      chance:0,immunity:true,reason:immunity.name??'Ailment immunity',ifAttackHits:move.battle.kind==='damage',sourceId:effect.id};
    const heightCurve=effect.key==='cda'?move.battle.heightStatusCurve:null;
    const height=heightCurve?findTile(state,unit)?.z:null;
    const base=effect.rate+(heightCurve&&finite(height)&&height>0&&height%heightCurve.by===0?heightCurve.bonus:0);
    const reason=effect.variableRate&&!heightCurve?'Variable rate not verified':heightCurve&&(!finite(height)||height<0)?'Recipient height not verified':effect.requiresCritical&&!move.battle.impactAilments?.some(row=>row.criticalOnly&&row.sourceId===effect.id&&row.name===effect.name)?'Requires a critical hit':
      effect.conditional?'Application condition not verified':!finite(a.fai)||!finite(t.fai)?'Faith not available':
      !finite(resistance)?'Resistance not available':!finite(effect.rate)||effect.rate>100?'Rate not verified':'';
    return {key:effect.key,name:effect.name,turns:persistent?null:effect.turns,...(persistent?{persistent:true}:{}),timing:move.battle.kind==='status'?'On use':effect.timing,
      chance:reason?null:statusLandingChance(base,a.fai+t.fai,resistance),reason,
      ifAttackHits:move.battle.kind==='damage',sourceId:effect.id};
  });
}
const mapActionEffect=({battle})=>battle.sequence?.[0]?.plan?.aim==='primary-impact-area'?
  'On hit: '+battle.sequence[0].name+' deals '+battle.sequence[0].plan.confirmedPrimaryDamagePercent+
  '% of the primary damage to nearby units, excluding the original target. It does not build chains.':
  battle.sequence?.length?
  'Sequence: '+battle.sequence.map(step=>step.name).join(' → ')+(battle.sequence.every(step=>step.executable)?(battle.sequence.some(step=>['ally','tile'].includes(step.plan.aim))?'. Choose the next recipient after reviewing the first step.'+(battle.sequence[0].plan.castSpeed?' The linked cast follows that unit.':''):'.'):' (second step not simulated).'):battle.quicken?'Quicken moves the recipient to the front after the active turn.':battle.swapPositions?'Swap positions with the selected ally or enemy.':battle.kind==='heal'?(battle.healMagModifier?
  'MAG-based heal · '+battle.healMagModifier+'% modifier':'Restores '+battle.healMaxHpPercent+'% of Max HP'):
  battle.kind==='revive'?'Revives a KO ally at '+battle.reviveHpPercent+'% Max HP'+(battle.reviveGuaranteed?'.':' if successful. Choose the outcome at cast resolution.'):
  battle.postHitBarrier?barrierLabel(battle.postHitBarrier)+(battle.casterBarrierOnResolve?' for caster when the action resolves, even on a miss.':' for caster on a hit.')+' An active barrier in the same scope is preserved.':null;
const barrierLabel=step=>step.capacity?'Barrier: absorbs up to '+step.capacity.toLocaleString('en-US')+' '+({physical:'physical ',magical:'magic '}[step.scope]??'')+'damage total':'Barrier: '+step.reduction+'% '+({physical:'physical ',magical:'magic '}[step.scope]??'')+'damage reduction for '+(step.turns!=null?step.turns+(step.turns===1?' turn':' turns'):step.hits+(step.hits===1?' hit':' hits'));
function reviveForecast(actor,target,battle){
  const a=effectiveReport(actor)?.stats?.fai,b=effectiveReport(target)?.stats?.fai;
  const max=target.maxHp??target.maxHP??statReport(target)?.stats?.hp;
  if(!finite(max)||max<=0)return {error:'The KO ally’s Max HP is unavailable.'};
  return {hp:Math.max(1,Math.floor(max*battle.reviveHpPercent/100)),chance:battle.reviveGuaranteed?100:finite(a)&&finite(b)?statusLandingChance(battle.reviveBaseRate,a+b,0):null};
}
// Only offer concrete landing consequences from an existing verified plan.
function mapKnownAilmentConsequence(ailment){
  switch(ailment.key){
    case 'berserk':return 'Basic attacks only; they deal 1.5× damage.';
    case 'petrify':return ailment.persistent?'Cannot move or act; CT freezes.':null;
    case 'slow':return 'Slower future CT gain; current CT is unchanged.';
    case 'stop':return ailment.clock==='ticks'?'Natural CT gain and turns stop; direct CT Up and Down still work.':null;
    case 'poison':return Number.isInteger(ailment.potency)?'Loses '+ailment.potency+'% Max HP at turn end.':null;
    case 'frostbite':return ailment.potency===10?'Loses 10% Max AP at turn end.':null;
    default:return null;
  }
}
function manualAilmentBlock(state,target,ailment){
  const refreshStop=ailment.key==='stop'&&ailment.clock==='ticks'&&ailment.turns===30&&
    target.status?.stop?.clock==='ticks'&&target.status.stop.turns<=30;
  const ordinarySleep=ailment.key==='sleep'&&!ailment.clock&&!target.status?.sleep?.clock;
  if(!refreshStop&&!ordinarySleep&&!['poison','charm','disable','doom'].includes(ailment.key)&&activeAilment(target.status?.[ailment.key]))return 'Refreshing active '+ailment.name+' is not verified.';
  if(ailment.key==='slow'&&(state.casting??[]).some(row=>row.casterKey===target.key))
    return ailment.name+' timing during a pending cast is not verified.';
  return '';
}
const mapKnownReflect=unit=>unit.status?.reflect===true||activeAilment(unit.status?.reflect)||
  (unit.status?.reflect?.hits??0)>0||(unit.status?.reflect?.charges??0)>0;
const mapDirectCtAfter=(unit,step)=>unit.ct-Math.floor(unit.ct*step.amount/100);
const mapDirectApQualifies=(unit,step)=>!step.requiresAnyPriorStatus||mapLinkedGate(unit,step.requiresAnyPriorStatus);
const directApAfter=(unit,step)=>step?.pool==='ap'&&Number.isSafeInteger(step.amount)&&step.amount>0&&
  Number.isSafeInteger(unit.ap)&&unit.ap>=0?Math.max(0,unit.ap-step.amount):null;
function mapMoveWithGrantedAilments(actor,move){
  const b=move.battle;
  if(b.kind!=='damage'||b.evocation||b.resourceDrain||b.grantedAilmentsJoined||activeAilment(actor.status?.toad))return move;
  const native=b.impactAilments?.length?b.impactAilments:b.manualStatus?[b.manualStatus]:[], names=new Set(native.map(a=>a.key));
  const grants=Object.entries(actor.status??{}).flatMap(([key,grant])=>
    key.startsWith('map-granted-ailment:')&&grant.turns>0&&grant.ailment&&grant.status?[grant]:[])
    .filter(grant=>{if(names.has(grant.ailment.key))return false;names.add(grant.ailment.key);return true;});
  if(!grants.length)return move;
  const ailments=[...native,...grants.map(g=>g.ailment)];
  return {...move,statuses:[...(move.statuses??[]),...grants.map(g=>g.status)],battle:{...b,
    grantedAilmentsJoined:true,impactAilments:ailments,manualAilments:ailments,manualStatus:ailments[0]}};
}
function previewTarget(state,actor,unit,move,hitList,choices,outcome) {
  if(!commandAlly(actor,unit))move=mapMoveWithGrantedAilments(actor,move);
  const rear=withDirectRear(actor,unit,move);
  move=rear.move;
  const isDamage=move.battle.kind==='damage';
  const opening=isDamage?mapScopedOpeningMove(state,actor,unit,move,choices,true):{move,rolls:[]};
  const linked=isDamage?(move.battle.postHitStatusLinked??[]).flatMap(step=>{
    if(step.recipient!=='affected'||step.effect?.status!=='stat')return [];
    const captured=move.battle.manualAilments?.find(row=>row.key===step.gate)??(move.battle.manualStatus?.key===step.gate?move.battle.manualStatus:null);
    const landed=captured&&(choices?.[unit.key+':'+captured.key]??choices?.[unit.key])==='landed';
    return (mapLinkedGate(unit,step.gate)&&!step.requiresNewStatus||landed)?
      [{...step.effect,sourceId:step.sourceId,criticalOnly:captured?.criticalOnly??false}]:[];
  }):[];
  const afterRows=isDamage?[
    ...mapGrantedStatDebuffs(actor,move,unit),...(move.battle.postHitPowerDebuffs??[]),
    ...(move.battle.apAcquiredDebuff?[move.battle.apAcquiredDebuff]:[]),...linked
  ]:[...(move.battle.effects??[]),...(move.battle.effectsPlan??[]).filter(step=>step.recipient==='affected').map(step=>step.effect)];
  const sealError=opening.error??mapSealDebuffGap(actor,unit,afterRows);
  const after=isDamage&&!sealError?mapStatDebuffRolls(state,actor,unit,afterRows,'after'):[];
  const statDebuffs=[...opening.rolls,...after].map(mapStatRollDisplay);
  move=opening.move;
  const hit=isDamage?targetAccuracy(state,actor,unit,move):null;
  const removalRules=isDamage&&move.statuses?.length?activeMapRemovals(state,actor,move,unit):[];
  // Support actions may strip an immunity before an ailment roll. Apply
  // the exact same ordered, sealed, per-attempt removals as execution.
  let supportStatus=unit.status??{};
  if(!isDamage&&move.battle.manualStatus)for(const step of move.battle.effectsPlan??[]){
    if(step.op==='apply-ailment')break;
    if(step.op!=='clear-buff-layer'||step.recipient!=='affected'||mapOperationSealed(actor,step.layer,state))continue;
    const guard=mapDirectDispelPhase(state,actor,supportStatus,step);
    if(!guard||guard.error)break;
    supportStatus=removeMapBuffLayer(guard.status,guard.layers);
  }
  const previewBefore=mapAttackDispelPhase(state,actor,supportStatus,removalRules,'before',move);
  const previewAfter=mapAttackDispelPhase(state,actor,previewBefore.status,removalRules,'after',move,rear.critical?move.battle?.criticalRemovalRules??[]:[]);
  const postRemoval=removeMapBuffLayer(previewAfter.status,[...previewBefore.layers,...previewAfter.layers]);
  const ailmentTarget=postRemoval!==unit.status?{...unit,status:postRemoval}:unit;
  const statuses=move.statuses?.length?previewStatusChances(actor,ailmentTarget,move,state,hitList):[];
  const ailments=move.battle.manualAilments??(move.battle.manualStatus?[move.battle.manualStatus]:[]);
  const manualStatuses=ailments.flatMap(ailment=>{
    const row=statuses.find(x=>x.name===ailment.name&&(!ailment.sourceId||x.sourceId===ailment.sourceId));
    if(ailment.key==='bravery-loss')return [{...ailment,chance:null,timing:'On use',reason:'Bravery-loss probability not verified'}];
    const blocked=move.battle.holdStatusReflect&&mapKnownReflect(ailmentTarget)?'Reflect on this spell is not verified.':
      [].concat(move.battle.holdStatusRefresh??[]).includes(ailment.key)&&activeAilment(ailmentTarget.status?.[ailment.key])?
        'Refreshing active '+ailment.name+' is not verified.':manualAilmentBlock(state,ailmentTarget,ailment);
    return row?[{...row,key:ailment.key,turns:ailment.turns,...(ailment.clock?{clock:ailment.clock}:{}),criticalOnly:Boolean(ailment.criticalOnly),blocked,...(!blocked&&!row.immunity&&row.chance>0?{consequence:mapKnownAilmentConsequence(ailment)}:{})}]:[];
  });
  const result={key:unit.key,name:label(unit),x:unit.x,y:unit.y,hitChance:hit?.value??null,
    criticalChance:isDamage?mapCriticalChance(state,actor,unit,move,rear.critical):null,
    requiresOutcome:isDamage&&hit?.kind!=='guaranteed',...(move.battle.kind==='status'?{endingHp:unit.hp}:{}),
    ...(statDebuffs.length?{statDebuffs}:{}),...(statuses.length?{statusChances:statuses}:{}),...(manualStatuses.length?{manualStatus:manualStatuses[0],manualStatuses}:{})};
  if(sealError)return {...result,forecastError:sealError};
  if(mapPetrifyTargetHeld(unit,move))return {...result,forecastError:'The petrified unit is preserved; only a verified Petrify cleanse can change it.'};
  if(move.battle.kind==='heal'){
    const limit=move.battle.healPacketMaxInitialHpPercent,max=unit.maxHp??unit.maxHP;
    if(limit!=null&&finite(max)&&max>0&&unit.hp*100>max*limit)
      return {...result,healed:0,endingHp:unit.hp,forecastNotes:['Above '+limit+'% HP: costs are paid, but no effects trigger.']};
    const sleep=move.battle.effectsPlan?.find(step=>step.op==='apply-self-sleep');
    const chance=sleep?mapSelfSleepChance(unit,sleep,state):null;
    if(sleep&&chance!==0&&chance!==100)return {...result,forecastError:'The self-Sleep roll at this Faith and Sleep Resistance is not modeled.'};
    const heal=healOne(actor,unit,move,move.battle.effectsPlan?.find(step=>step.op==='restore-hp'),state);
    const effects=sleep?[chance===100?'Self: Sleep (3 turns).':'Self: Sleep does not land.', 'Self: +25 Unit Attack Res and +25 Physical Dmg Boost (4 turns).']:[];
    return {...result,...(heal.error?{forecastError:heal.error}:{healed:heal.healed,endingHp:heal.hp,forecastNotes:[...effects,...heal.notes]})};
  }
  if(move.battle.kind==='revive'){
    const revive=reviveForecast(actor,unit,move.battle);
    return {...result,revive:true,requiresOutcome:!move.battle.reviveGuaranteed,reviveChance:revive.chance,reviveBase:move.battle.reviveBaseRate,
      ...(revive.error?{forecastError:revive.error}:{healed:revive.hp,endingHp:revive.hp,
        ...(move.battle.onRevivePlan?.some(step=>step.op==='grant-reflect')?
          {forecastNotes:['On revival: Reflect for one eligible spell, for 3 turns.']}:
        move.battle.onReviveResolvePlan?.some(step=>step.effect?.status==='reraise')?
          {forecastNotes:['On cast resolution: the caster gains Reraise even if the ally revival fails.']}:{})})};
  }
  if(!isDamage){
    if(move.battle.gaugeRecovery!=null){
      const from=state.evocation?.[actor.side],err=mapGaugeRecoveryReason(actor,move.battle,from);
      return err?{...result,forecastError:err}:{...result,forecastNotes:['On use: team Evocation Gauge '+from+'% → '+Math.min(100,from+move.battle.gaugeRecovery)+'%.']};
    }
    const deduction=move.battle.effectsPlan?.find(step=>step.op==='reduce-resource'&&step.recipient==='affected');
    if(!deduction)return result;
    if(!mapDirectApQualifies(unit,deduction))return {...result,forecastNotes:['No AP loss: no matching starting status.']};
    const after=directApAfter(unit,deduction);
    const ctStep=move.battle.effectsPlan?.find(step=>step.op==='reduce-current-ct'&&step.recipient==='affected');
    if(move.battle.holdResourceLossReflect&&mapKnownReflect(unit))
      return {...result,forecastError:'Reflect on this spell is not verified.'};
    if(ctStep&&!nonnegative(unit.ct))return {...result,forecastError:label(unit)+' has no verified CT.'};
    if(ctStep&&after!==null)return {...result,forecastNotes:['On use: '+label(unit)+' AP '+unit.ap+' → '+after+'.',
      'On use: '+label(unit)+' CT '+ctDisplay(unit.ct)+' → '+ctDisplay(mapDirectCtAfter(unit,ctStep))+'.']};
    return {...result,...(after===null?{forecastError:label(unit)+' has no verified AP deduction.'}:
      {forecastNotes:['On use: '+label(unit)+' AP '+unit.ap+' → '+after+'.']})};
  }
  if(move.battle.resourceDrain){
    const pool=move.battle.resourceDrain, labelPool=pool.toUpperCase();
    const drained=neutralResourceDrain(state,actor,unit,move);
    const crit=move.battle.manualCritical&&mapCriticalBonus(actor,move)!==null?neutralResourceDrain(state,actor,unit,move,true):null;
    return {...result,...(drained.error?{forecastError:drained.error}:{resourceForecast:{pool,loss:drained.loss,gain:drained.gain,
      ...(crit&&!crit.error?{critical:{loss:crit.loss,gain:crit.gain}}:{})},forecastNotes:[
      'On hit: '+label(unit)+' loses '+drained.loss+' '+labelPool+(move.battle.restoresResource===false?'.':'; '+label(actor)+' restores '+drained.gain+' '+labelPool+'.'),
      ...(move.battle.onHitCurrentCtReduction&&finite(unit.ct)?['On hit: '+label(unit)+' loses '+Math.floor(unit.ct*move.battle.onHitCurrentCtReduction/100)+' CT.']:[])
    ]})};
  }
  try{
    const multiple=move.battle.manualMultiHitCritical&&mapCriticalBonus(actor,move)!==null;
    const selected=multiple?mapCriticalIndexes(outcome,actor,move):null;
    const estimate=damageOne(state,actor,unit,move,hitList,selected?.length?selected:rear.critical&&mapCriticalBonus(actor,move)!==null);
    if(estimate.error)return {...result,forecastError:estimate.error};
    const resource=move.battle.resourceHit;
    if(resource&&!nonnegative(unit[resource.pool]))return {...result,forecastError:'The target needs a known '+resource.pool.toUpperCase()+' amount.'};
    const resourceNote=resource?'On hit: loses '+Math.min(unit[resource.pool],resource.amount)+' '+resource.pool.toUpperCase()+' (separate from HP damage).':null;
    const critical=!multiple&&mapCriticalBonus(actor,move)!==null?damageOne(state,actor,unit,move,hitList,true):null;
    const endingHp=(impact,isCrit)=>{
      if(!impact.patch.hp||impact.survival)return impact.patch.hp;
      const current={...unit,...impact.patch};
      const hpRows=(move.battle.postHitPowerDebuffs??[]).filter(row=>row.key==='max-hp'&&(!row.criticalOnly||isCrit));
      const {rows}=mapGateStatDebuffs(state,actor,current,hpRows,'after',choices,true);
      for(const row of rows){
        const projected=projectMapMaxHpDown(current,row,move.name);
        if(projected.patch)Object.assign(current,projected.patch,{status:{...current.status,[mapMaxHpDown]:projected.status}});
      }
      return current.hp;
    };
    return {...result,damage:estimate.damage,endingHp:endingHp(estimate,rear.critical),...(multiple?{criticalHitCount:move.hits}:{}),forecastNotes:[...(rear.critical?['Direct rear hit: guaranteed critical.']:[]),...estimate.conditionalNotes,...(resourceNote?[resourceNote]:[])],
      survival:estimate.survival,hits:estimate.hits,calculation:estimate.calculation,guaranteedCritical:rear.critical,
      ...(critical&&!critical.error?{criticalDamage:critical.damage,criticalEndingHp:endingHp(critical,true),criticalSurvival:critical.survival}:{})};
  }catch{return {...result,forecastError:'Damage forecast could not resolve this target.'};}
}
const fail=error=>({used:false,changes:[],log:[],error});
function reserveCosts(actor,move) {
  const battle=move.battle;
  const ap=mapApCost(actor,battle);
  return {...(ap>0?{ap:actor.ap-ap}:{}),...(battle.tp>0?{tp:actor.tp-battle.tp}:{}),
    ...(battle.uses!==null?{uses:{...actor.uses,[move.id]:(actor.uses?.[move.id]??0)+1}}:{})};
}
function selectedAction(state,action) {
  if(!['move','action'].includes(state?.phase)||state.acted)return {error:'This turn cannot take another action.'};
  const actor=mapDecisionActor(unitsOf(state).find(unit=>unit.key===state.activeKey));
  if(!alive(actor))return {error:'The acting unit was KO’d.'};
  const option=battleActionOptions(state).find(row=>row.id===action.moveId);
  if(!option||option.disabled)return {error:option?.reason||'Choose an available move.'};
  if(option.previewOnly)return {error:'Forecast only. Status resolution is not verified; no resources were spent.'};
  const move=statReport(actor).moves.find(row=>row.id===option.id);
  return {actor,move};
}
// Advanced Options only gates ordinary Auto. Charm uses the unit's profile
// with its flipped allegiance and ignores the player's filters.
const mapAutoMoveEnabled=(unit,id,control='auto')=>control==='charm'||
  !Array.isArray(unit.autoDisabledMoves)||!unit.autoDisabledMoves.includes(id);
// Only make choices this sandbox can verify without rolling or guessing an effect.
export function selectPracticeAutoAction(state){
  const actor=unitsOf(state).find(unit=>unit.key===state.activeKey);
  if(actor?.side!=='b'||!['move','action'].includes(state.phase)||state.acted)return null;
  if(mapDisableReason(actor)||actor.status?.stop||actor.status?.sleep||actor.status?.paralysis||
    actor.status?.confusion||actor.status?.charm||actor.status?.berserk)return null;
  const choices=[];
  let requiredHate=0;
  for(const move of battleActionOptions(state)){
    if(!mapAutoMoveEnabled(actor,move.id)||move.disabled||move.previewOnly||move.sequence?.some(step=>step.executable)||move.manualStatus||move.resourceDrain||move.kind!=='damage'||move.castSpeed!==0||move.isEvocation||move.hpCostPercent||
      move.multiTargetLimit!==1||move.unmodeledEffects?.length||move.canAimTile||move.directionalLine||move.targeting?.area?.radius>0)continue;
    for(const target of move.targets){
      const unit=unitsOf(state).find(u=>u.key===target.key);
      if(!unit||unit.side===actor.side)continue;
      requiredHate=Math.max(requiredHate,mapCurrentHate(unit));
      if(target.requiresOutcome)continue;
      const choice={moveId:move.id,targetKey:target.key}, resolved=resolveMapAction(state,choice);
      const hit=resolved.outcomes?.find(row=>row.key===target.key&&row.hit);
      if(resolved.used&&finite(hit?.damage)&&hit.damage>0){
        const hp=resolved.changes.find(row=>row.key===target.key)?.patch?.hp;
        choices.push({choice,move:move.name,target:unit.label||label(unit),damage:hit.damage,ko:hp===0,
          hate:mapCurrentHate(unit),trackedHate:Number.isSafeInteger(unit.battleHate),
          cost:(move.ap??0)+(move.tp??0)});
      }
    }
  }
  const eligible=requiredHate>0?choices.filter(row=>row.hate===requiredHate):choices;
  const comparedHate=eligible.some(row=>row.trackedHate);
  const attack=eligible.sort((a,b)=>(comparedHate?b.hate-a.hate:0)||Number(b.ko)-Number(a.ko)||b.damage-a.damage||a.cost-b.cost||
    String(a.choice.moveId).localeCompare(String(b.choice.moveId))||a.choice.targetKey.localeCompare(b.choice.targetKey))[0];
  if(attack)return attack;
  // Practice Auto deliberately stays on this panel. Compare actions only;
  // this is not a claim about the game's movement or attack-vs-buff ranking.
  const plan=planMapProfileAuto(state.phase==='move'?{...state,phase:'action'}:state);
  if(!plan?.selected?.buffRank)return null;
  const selected=plan.selected;
  return {choice:selected.choice,move:selected.move,buff:true,target:selected.targets.map(key=>label(unitsOf(state).find(u=>u.key===key))).join(', ')};
}
// The movement engine supplies legal projected states, so this chooser never
// invents pathing or mutates the board. Roll once per distinct target, not
// once per attack panel. The caller supplies a sample for explicit sandbox use.
export function planMapConfusion(state,projectedMoves=[],sample){
  const actor=mapDecisionActor(unitsOf(state).find(u=>u.key===state?.activeKey));
  if(!alive(actor)||actor.control!=='confusion'||!['move','action'].includes(state.phase)||state.acted)return null;
  const paths=[{tile:null,board:state},...(state.phase==='move'?projectedMoves:[])];
  const byTarget=new Map(), seen=new Set();
  for(const {tile,board} of paths){
    const place=tile?tile.x+','+tile.y:'stay';
    if(seen.has(place)||board?.activeKey!==actor.key)continue;
    seen.add(place);
    const move=battleActionOptions(board).find(x=>x.isBasic&&!x.disabled&&!x.previewOnly&&x.kind==='damage'&&
      x.castSpeed===0&&x.multiTargetLimit===1&&!x.canAimTile&&!x.directionalLine);
    if(!move)continue;
    for(const target of move.targets){
      if(target.key===actor.key)continue;
      const entry=byTarget.get(target.key)??{key:target.key,name:unitsOf(state).find(u=>u.key===target.key)?.label||target.name,positions:[]};
      entry.positions.push({tile,moveId:move.id});
      byTarget.set(target.key,entry);
    }
  }
  const candidates=[...byTarget.values()].sort((a,b)=>a.key.localeCompare(b.key));
  if(!candidates.length)return {candidates,selected:null,wait:true};
  const selected=finite(sample)&&sample>=0&&sample<1?candidates[Math.floor(sample*candidates.length)]:null;
  return {candidates,selected,wait:false};
}
// Profile IDs come from Unit.ai. An unrecovered profile is not guessed
// from a unit’s job or kit. Sylvie’s role is confirmed by the server owner.
function autoPerspective(unit){
  const id=statReport(unit)?.id;
  const archive=typeof mapArchiveAiProfiles==='undefined'?null:mapArchiveAiProfiles;
  const [profile,buffPriority,debuffPriority]=archive?.units[id]??[null,null,null];
  const decision=mapDecisionActor(unit);
  return {profile,buffPriority,debuffPriority,role:buffPriority==='BUFFPRI_HEALER'&&debuffPriority==='DEBUFFPRI_HEALER'?'healer':null,
    buffLanes:archive?.priorities[buffPriority]??null,debuffLanes:archive?.priorities[debuffPriority]??null,
    movement:profile==='AI_PLAYER_LW_SLVE'?'anchor':null,
    control:decision.control,side:decision.commandSide};
}
function autoMeaningfulRecipients(result,units){
  // Ignore resource payment and the caster's TP-to-AP refund.
  return result.changes.filter(({key,patch})=>{
    const prior=units.find(x=>x.key===key);
    return prior&&(finite(patch.hp)&&patch.hp>prior.hp||
      patch.status&&JSON.stringify(patch.status)!==JSON.stringify(prior.status??{})||
      finite(patch.ct)&&patch.ct!==prior.ct);
  }).map(change=>change.key);
}
export function planMapProfileAuto(state){
  const base=unitsOf(state).find(unit=>unit.key===state?.activeKey);
  if(!alive(base)||!['a','b'].includes(base.side)||!['move','action'].includes(state.phase)||state.acted)return null;
  const perspective=autoPerspective(base),actor=mapDecisionActor(base),units=unitsOf(state);
  if(['confusion','berserk','unknown'].includes(perspective.control))
    return {...perspective,choices:[],unresolved:[],selected:null,
      reason:perspective.control==='unknown'?'Control order is missing from this checkpoint':'Forced attack movement and target ranking are not verified'};
  const choices=[],unresolved=[];
  let requiredHate=0;
  for(const option of battleActionOptions(state,actor)){
    if(!mapAutoMoveEnabled(actor,option.id,perspective.control)||option.disabled)continue;
    const move=statReport(actor).moves.find(m=>m.id===option.id), battle=move.battle;
    if(option.previewOnly||option.unmodeledEffects.length||battle.evocation||battle.resourceDrain||
      battle.cast!=='instant'||option.directionalLine||option.multiTargetLimit>1||option.canAimTile||
      option.sequence?.length||battle.approachAttack||battle.landingSupport){
      unresolved.push({moveId:move.id,reason:'Action or selection rules still need evidence'});continue;
    }
    for(const anchor of option.targets){
      const choice={moveId:move.id,targetKey:anchor.key};
      const targets=aimTargets(state,actor,move,choice);
      if(!targets.length)continue;
      const hostile=targets.every(t=>!commandAlly(actor,t));
      const beneficial=targets.every(t=>commandAlly(actor,t));
      if(battle.kind==='damage'&&!hostile||['heal','buff','revive'].includes(battle.kind)&&!beneficial||battle.kind==='status'&&!hostile)continue;
      const hitChecks=battle.kind==='damage'?targets.map(t=>targetAccuracy(state,actor,t,move)):[];
      if(hitChecks.length&&hitChecks.every(check=>check?.value===0))continue;
      // Apply Hate to the full hostile footprint, not just the aim anchor.
      // An unresolved roll cannot be used to bypass a legal Hate target.
      const hate=battle.kind==='damage'?Math.max(0,...targets.filter((_,i)=>hitChecks[i]?.value!==0).map(mapCurrentHate)):0;
      requiredHate=Math.max(requiredHate,hate);
      if(hitChecks.some(check=>check?.kind!=='guaranteed')){
        // A move that can hit is not a zero-damage fallback. Its result
        // requires a roll, not a fabricated hit or a free Wait.
        unresolved.push({moveId:move.id,targetKey:anchor.key,reason:'Hit outcome is not fixed'});continue;
      }
      if(battle.kind==='status'){
        const rolls=targets.flatMap(t=>previewTarget(state,actor,t,move,targets).manualStatuses?.map(s=>[t.key,s])??[]);
        if(!rolls.length||rolls.some(([,r])=>!r.blocked&&r.chance!==0&&r.chance!==100)){
          unresolved.push({moveId:move.id,targetKey:anchor.key,reason:'Status outcome is not fixed'});continue;
        }
        if(!rolls.some(([,r])=>!r.blocked&&r.chance===100))continue;
        choice.statusOutcomes=Object.fromEntries(rolls.map(([key,r])=>[key+':'+r.key,!r.blocked&&r.chance===100?'landed':'resisted']));
      }
      const result=resolveAct(state,actor,move,choice,targets);
      if(!result.used){
        unresolved.push({moveId:move.id,targetKey:anchor.key,reason:result.error??'Outcome still needs evidence'});continue;
      }
      const damage=result.outcomes.reduce((total,row)=>total+(row.hit&&finite(row.damage)?row.damage:0),0);
      const recipients=beneficial?autoMeaningfulRecipients(result,units):[];
      if((beneficial&&!recipients.length)||(!beneficial&&battle.kind==='damage'&&damage===0))continue;
      const buffRank=battle.kind==='buff'&&beneficial?(recipients.some(key=>key!==actor.key)?2:1):0;
      choices.push({choice,kind:damage>0?'damage':beneficial?'beneficial':'hostile-utility',move:move.name,
        targets:targets.map(t=>t.key),damage,hate,result,buffRank});
    }
  }
  const damaging=choices.some(row=>row.kind==='damage')||unresolved.some(x=>
    statReport(actor).moves.some(m=>m.id===x.moveId&&m.battle?.kind==='damage'));
  const eligible=choices.filter(row=>(!damaging||row.kind!=='hostile-utility')&&
    (row.kind!=='damage'||requiredHate===0||row.hate===requiredHate));
  // Owner-confirmed support ordering only. Unknown profiles, heals vs buffs,
  // attack vs support, same-priority ties and movement remain undecided.
  const movementPending=state.phase==='move'&&perspective.movement!=='anchor';
  const ranked=perspective.profile&&eligible.length>1&&eligible.every(row=>row.buffRank>0)
    ?eligible.filter(row=>row.buffRank===Math.max(...eligible.map(candidate=>candidate.buffRank))):eligible;
  const selected=ranked.length===1&&!unresolved.length&&!movementPending?ranked[0]:null;
  return {...perspective,choices:eligible,unresolved,selected,
    reason:selected?null:movementPending?'Movement priority is not verified':eligible.length>1?'Profile priorities are not verified':unresolved.length?'Some choices still require rules or outcomes':'No verified useful action'};
}
function mapCastTimeDelta(actor,move){
  const lane=move.battle?.kind==='damage'?'attack-cast-time':'support-cast-time';
  return -((statReport(actor)?.battle?.castTime?.[lane==='attack-cast-time'?'attack':'support']??0)+(activeStatBonuses(actor)[lane]??0));
}
export function prepareMapCast(state,action={}) {
  const selected=selectedAction(state,action);
  if(selected.error)return fail(selected.error);
  const {actor,move}=selected;
  const {cast,castSpeed}=move.battle;
  if(cast!=='pending')return fail('This action does not need a casting queue.');
  if((state.casting??[]).some(row=>row.casterKey===actor.key))return fail('This unit already has a cast pending.');
  const targets=aimTargets(state,actor,move,action);
  if(!targets.length)return fail('Choose a valid target within the move’s range, area and height.');
  const record={moveId:move.id,...(action.targetKey?{targetKey:action.targetKey}:{}),
    ...(action.targetKeys?{targetKeys:[...action.targetKeys]}:{}),
    ...(action.tile?{tile:{x:action.tile.x,y:action.tile.y}}:{}),
    ...(nonnegative(action.manualApGain)?{manualApGain:action.manualApGain}:{})};
  const patch=reserveCosts(actor,move),castTimeDelta=mapCastTimeDelta(actor,move);
  return {used:true,changes:Object.keys(patch).length?[{key:actor.key,patch}]:[],
    cast:{casterKey:actor.key,moveId:move.id,action:record,castSpeed,castTimeDelta,name:move.name,commandSide:commandSide(actor),
      paidCosts:{ap:Math.max(0,(actor.ap??0)-(patch.ap??actor.ap??0)),tp:Math.max(0,(actor.tp??0)-(patch.tp??actor.tp??0))},
      ...(move.battle.multiTargetVerified?{independentAim:[actor,...targets].map(({key,x,y,z})=>({key,x,y,z}))}:{}),
      // The caster is always tracked as the origin, even when also
      // an affected unit. Store each unit once for release comparison.
      ...(move.battle.holdChangedArea?{areaReleaseAim:[actor,...targets.filter(unit=>unit.key!==actor.key)].map(({key,x,y,z})=>({key,x,y,z}))}:{})},
    log:[label(actor)+' begins casting '+move.name+' ('+Math.max(1,castSpeed+castTimeDelta)+' cast CT/tick). AP/TP and uses are reserved now.']};
}
function mapSequenceChildMove(parent,serial){
  return {id:parent.id,name:serial.name,targeting:serial.targeting,battle:{
    kind:serial.plan.effects.some(step=>step.op==='restore-hp')?'heal':'buff',
    targetSide:serial.recipient,allowSelf:serial.plan.allowSelf,effectsPlan:serial.plan.effects}};
}
function pendingSelection(state,cast,footprint) {
  const base=unitsOf(state).find(unit=>unit.key===cast?.casterKey);
  // New effects can alter future decisions, never a committed command.
  const actor=base&&{...base,commandSide:cast?.commandSide??base.side};
  const move=statReport(actor)?.moves?.find(row=>row.id===cast?.moveId);
  if(cast?.sequence===true){
    const serial=move?.battle?.sequence?.length===1?move.battle.sequence[0]:null;
    if(!alive(actor)||!serial?.executable||serial.plan?.castSpeed!==cast.castSpeed||serial.recipient!=='ally'||serial.plan.aim!=='ally')
      return {fizzle:'The caster or linked spell is no longer available.'};
    if(['sleep','stun','stop','silence','mute'].some(key=>activeAilment(actor.status?.[key])))
      return {fizzle:'The caster cannot release the linked spell.'};
    const target=unitsOf(state).find(unit=>unit.key===cast.action?.targetKey);
    if(!alive(target)||!commandAlly(actor,target)||target.key===actor.key&&!serial.plan.allowSelf)
      return {fizzle:'No locked recipient is still eligible when the linked spell resolves.'};
    const panel=findTile(state,target), child=mapSequenceChildMove(move,serial);
    if(!panel)return {fizzle:'The locked recipient no longer occupies a valid panel.'};
    const targets=serial.targeting.area?.radius>0?areaRecipients(state,actor,child,panel,footprint):[target];
    if(footprint&&serial.targeting.area?.radius<=0)footprint.push({x:panel.x,y:panel.y});
    return {actor,move:child,targets,serial};
  }
  if(!alive(actor)||!move||move.battle?.cast!=='pending'||move.battle.castSpeed!==cast.castSpeed)
    return {fizzle:'The caster or equipped skill is no longer available.'};
  if(activeAilment(actor.status?.sleep))return {fizzle:'Sleep canceled the cast.'};
  if(actor.status?.stop||actor.status?.silence||actor.status?.mute)
    return {fizzle:'The caster is stopped or silenced.'};
  const reason=activeMoveReason(actor,move.battle,move,null,true);
  if(reason)return {fizzle:reason};
  if(move.battle.followLockedArea&&!cast.action?.tile){
    const key=cast.action?.targetKey??(cast.action?.targetKeys?.length===1?cast.action.targetKeys[0]:null);
    const locked=unitsOf(state).find(unit=>unit.key===key);
    const center=locked&&targetAllowed(actor,locked,move.battle.targetSide,move.battle)&&findTile(state,locked);
    if(!center)return {fizzle:'No eligible locked unit occupies a panel when the area spell resolves.'};
    const targets=areaRecipients(state,actor,move,center,footprint);
    return targets.length?{actor,move,targets}:{fizzle:'No eligible target remains in the locked area.'};
  }
  if(move.battle.followLockedUnits){
    const picked=cast.action?.targetKeys??(cast.action?.targetKey?[cast.action.targetKey]:[]);
    if(Array.isArray(picked)&&picked.length>0&&picked.length<=(move.targeting?.maxTargets??1)&&
      new Set(picked).size===picked.length&&!cast.action?.tile){
      const targets=picked.map(key=>unitsOf(state).find(unit=>unit.key===key)).filter(unit=>
        unit&&targetAllowed(actor,unit,move.battle.targetSide)&&findTile(state,unit)&&
        (unit.key!==actor.key||move.battle.allowSelf!==false));
      if(!targets.length)return {fizzle:'No locked target is still alive when the cast resolves.'};
      if(footprint)for(const target of targets)footprint.push({x:target.x,y:target.y});
      return {actor,move,targets};
    }
  }
  const targets=aimTargets(state,actor,move,cast.action??{},footprint);
  if(move.battle.holdChangedArea){
    // Do not guess whether a unit-locked area follows a moving anchor,
    // expands to new recipients, or fizzles after eligibility changes.
    const start=cast.areaReleaseAim, now=new Map([actor,...targets].map(u=>[u.key,u]));
    if(!Array.isArray(start)||!targets.length||start.length!==now.size||
      start.some(u=>{const v=now.get(u.key);return !v||v.x!==u.x||v.y!==u.y||v.z!==u.z;}))
      return {held:'This charged area changed position or recipients; its release is not verified. Rewind to before the cast to try another line.'};
  }
  if(move.battle.multiTargetVerified){
    // Unit-follow and panel-lock agree if all original recipients remain legal
    // on the same panels. Never silently retarget, drop a recipient or spend
    // another action when the possible live-game behaviors disagree.
    const start=cast.independentAim;
    const at=[actor,...targets];
    if(!Array.isArray(start)||start.length!==at.length||at.length<2||at.some((u,i)=>
      u.key!==start[i]?.key||i>0&&(u.x!==start[i]?.x||u.y!==start[i]?.y||u.z!==start[i]?.z)))
      return {held:'Charged multi-target retargeting is unverified after a position or eligibility change. Rewind to before the cast to try another line.'};
  }
  if(!targets.length)return {fizzle:'No eligible target remains in range and height at release.'};
  return {actor,move,targets};
}
// Geometry only: queue overlays need the same legal selection as resolution,
// without running the damage forecast for every queued action on redraw.
export function mapPendingCastFootprint(state,cast){
  const footprint=[];
  const {move,targets,fizzle,held}=pendingSelection(state,cast,footprint);
  return held?{held:true,error:held}:fizzle?{fizzle}:{kind:move.battle.kind,footprint,targets:targets.map(({key})=>({key}))};
}
export function previewPendingMapCast(state,cast,outcomes={}) {
  const footprint=[];
  const {actor,move:baseMove,targets,fizzle,held}=pendingSelection(state,cast,footprint);
  const move=withMapAttackFootprint(baseMove,footprint);
  if(held)return {targets:[],held:true,error:held};
  if(fizzle)return {targets:[],fizzle,error:fizzle};
  const effect=mapActionEffect(move);
  return {...(effect?{effect}:{}),targets:previewMoveTargets(state,actor,move,targets,true,outcomes.statusOutcomes,outcomes.hitOutcomes)};
}
export function resolveProjectedQuicken(state,cast){
  const actor=unitsOf(state).find(unit=>unit.key===cast?.casterKey);
  const move=statReport(actor)?.moves?.find(row=>row.id===cast?.moveId);
  if(!move?.battle?.quicken)return null;
  const result=resolvePendingMapCast(state,cast);
  return result.used?result:null;
}
export function resolvePendingMapCast(state,cast,outcomes={}) {
  const footprint=[];
  const {actor,move:baseMove,targets,fizzle,held,serial}=pendingSelection(state,cast,footprint);
  const move=withMapAttackFootprint(baseMove,footprint);
  if(held)return {...fail(held),held:true,retry:true};
  if(fizzle)return {used:true,changes:[],outcomes:[],fizzle:true,log:[(cast?.name??'Cast')+' fizzles: '+fizzle+' Reserved costs are not refunded in this preview.']};
  if(serial){
    const changes=new Map(),log=[label(actor)+' releases '+serial.name+'.'],outcomes=[];
    const patchFor=(key,patch)=>changes.set(key,{...changes.get(key),...patch});
    const error=executeDirectEffectPlan(actor,targets,move,changes,patchFor,log,outcomes,serial.plan.effects,{},state);
    if(error)return {...fail(error),retry:true};
    return {used:true,changes:[...changes].map(([key,patch])=>({key,patch})),log,outcomes};
  }
  const result=resolveAct(state,actor,move,{...cast.action,hitOutcome:outcomes.hitOutcome,hitOutcomes:outcomes.hitOutcomes,statusOutcomes:outcomes.statusOutcomes,sequenceTargetKey:outcomes.sequenceTargetKey,sequenceTile:outcomes.sequenceTile},targets,true,cast.paidCosts);
  if(result.used){result.log.unshift(label(actor)+' releases '+move.name+'.');return result;}
  if(result.retry||result.awaitingSequence)return result;
  return {used:true,changes:[],outcomes:[],fizzle:true,
    log:[move.name+' cannot resolve in this preview: '+result.error+' Reserved costs are not refunded.']};
}
export function resolveMapAction(state,action={}){
  let {actor,move,error}=selectedAction(state,action);
  if(error)return fail(error);
  if(move.battle.cast==='pending')return prepareMapCast(state,action);
  const footprint=[];
  if(move.battle.landingSupport){
    const support=supportLandingSelection(state,actor,move,action,footprint);
    if(!support||move.battle.kind==='damage'&&!support.targets.length&&!move.battle.landingSupport.approachTile)
      return fail('Choose an eligible landing panel in range and height.');
    const result=resolveAct(support.state,support.actor,withMapAttackFootprint(move,footprint),action,support.targets);
    const destination=label(actor)+' lands at '+support.landing.x+', '+support.landing.y;
    return result.used?{...result,relocation:support.landing,log:move.battle.landingSupport.effectBeforeLanding?
      [...result.log,destination+' after '+move.name+'.']:[destination+' before '+move.name+'.',...result.log]}:result;
  }
  const targets=aimTargets(state,actor,move,action,footprint);
  if(!targets.length)return fail('Choose a valid target within the move’s range, area and height.');
  move=withMapAttackFootprint(move,footprint);
  if(!move.battle.approachAttack)return resolveAct(state,actor,move,action,targets);
  const landing=targets.length===1?approachLanding(state,actor,targets[0],move):null;
  if(!landing)return fail('No verified approach panel for this target.');
  const adapted=withApproach(state,actor,landing);
  const result=resolveAct(adapted.state,adapted.actor,move,action,targets);
  if(!result.used)return result;
  return {...result,relocation:landing,log:[label(actor)+' lands at '+landing.x+', '+landing.y+' before '+move.name+'.',...result.log]};
}
function projectMapMaxHpDown(current,effect,source){
  const base=mapUnbuffedMaxHp(current), before=current.maxHp??current.maxHP;
  if(!Number.isSafeInteger(base)||base<1||!Number.isInteger(effect.amount)||effect.amount>=0||effect.amount<=-100||
    !Number.isInteger(effect.turns)||effect.turns<1||effect.turns>4)return {error:'Max HP Down needs a known cap, rate and duration.'};
  const delta=-Math.floor(base*-effect.amount/100), old=mapMaxHpPenalty(current.status);
  if(!delta||old<delta)return {};
  const status={name:effect.name,delta,turns:Math.max(old===delta?current.status[mapMaxHpDown].turns:0,effect.turns),source};
  const cap=base+mapMaxHpBonus(current.status)+delta;
  // Rescale post-hit HP only when the cap changes. A refresh must not
  // round it a second time, nor can a cap change itself KO a living unit.
  const hp=cap===before?current.hp:current.hp>0?Math.max(1,Math.floor(current.hp*cap/before)):0;
  return {status,patch:{maxHp:cap,hp}};
}
function applyMapBuff(target,effects,move,changes,patchFor,log,outcomes) {
  let status={...(changes.get(target.key)?.status??target.status)};
  const applied=[],refreshedStatuses=[];
  let hpPatch={};
  for(const effect of effects){
    if(mapStatusNullified(status,effect.status)){
      log.push(label(target)+': new '+effect.status+' nullified.');
      continue;
    }
    if(effect.status==='map-prevent-application'){
      if(!['haste','quicken','ct-up'].includes(effect.key)||!Number.isInteger(effect.turns)||effect.turns<1||effect.turns>6)
        return 'Nullification needs a known effect and duration.';
      const key='map-null:'+effect.key;
      status[key]={turns:Math.max(status[key]?.turns??0,effect.turns),source:move.name};
      refreshedStatuses.push(key);
      applied.push('Nullifies new '+effect.name+' ('+effect.turns+'T)');
    }else if(effect.status===mapMaxHpEffect){
      const current={...target,...changes.get(target.key),...hpPatch,status};
      const base=mapUnbuffedMaxHp(current), old=mapMaxHpBonus(status);
      if(!Number.isSafeInteger(base)||base<1||!Number.isSafeInteger(effect.percent)||effect.percent<1||effect.percent>100||
        !Number.isSafeInteger(effect.turns)||effect.turns<1||effect.turns>6)return 'Max HP grant needs a known cap, rate and duration.';
      const amount=Math.floor(base*effect.percent/100);
      if(!amount||old>amount)continue;
      status[mapMaxHpEffect]={name:'Max HP Up',amount,turns:Math.max(old===amount?status[mapMaxHpEffect].turns:0,effect.turns),source:move.name};
      const cap=base+mapNetMaxHp(status);
      hpPatch={maxHp:cap,hp:Math.min(cap,current.hp+Math.max(0,amount-old))};
      refreshedStatuses.push(mapMaxHpEffect);
      applied.push('Max HP +'+amount+' ('+effect.turns+'T); restored '+(hpPatch.hp-current.hp)+' HP');
    }else if(effect.status==='stat'&&effect.key==='max-hp'){
      const current={...target,...changes.get(target.key),...hpPatch,status};
      const effectResult=projectMapMaxHpDown(current,effect,move.name);
      if(effectResult.error)return effectResult.error;
      if(!effectResult.patch)continue;
      const {delta}=effectResult.status;
      status[mapMaxHpDown]=effectResult.status;
      hpPatch=effectResult.patch;
      refreshedStatuses.push(mapMaxHpDown);
      applied.push('Max HP '+delta+' ('+effect.turns+'T); '+hpPatch.hp+' / '+hpPatch.maxHp+' HP after the cap change');
    }else if(effect.status==='stat'){
      const base=statReport(target)?.basicStats?.[effect.key];
      if(effect.percent&&!finite(base)){
        log.push(label(target)+': '+effect.name+' not applied because the Basic stat is missing.');
        continue;
      }
      const delta=effect.percent?Math.sign(effect.amount)*Math.floor(base*Math.abs(effect.amount)/100):effect.amount;
      const key=(effect.layer==='boost'?'map-boost:':'map-stat:')+effect.key+(effect.layer==='boost'?':'+effect.boostSource:'')+(delta<0||effect.landedZeroDebuff?':down':'')+(effect.minHpPercent!=null?':hp-'+effect.minHpPercent:'')+(effect.requiresCourage?':courage':'')+(effect.requiresStatus?':linked:'+effect.requiresStatus+':'+effect.linkSource:'');
      const prior=status[key];
      if(!delta&&!effect.landedZeroDebuff||Math.abs(prior?.delta??0)>Math.abs(delta))continue;
      status[key]={delta,turns:effect.turns==null?null:Math.abs(prior?.delta??0)===Math.abs(delta)?Math.max(prior?.turns??0,effect.turns):effect.turns,
        name:effect.name,source:move.name,...(effect.key==='jmp'&&(effect.jumpMinimum===1||prior?.jumpMinimum===1&&prior?.delta===delta)?{jumpMinimum:1}:{}),...(effect.landedZeroDebuff?{landedZeroDebuff:true}:{}),...(effect.expiryPhase==='start'?{expiryPhase:'start'}:{}),...(effect.requiresCourage?{requiresCourage:true}:{}),...(effect.requiresStatus?{requiresStatus:effect.requiresStatus}:{}),...(effect.requiresProtectSource?{requiresProtectSource:effect.requiresProtectSource}:{}),...(effect.requiresReraiseSource?{requiresReraiseSource:effect.requiresReraiseSource}:{}),...(effect.requiresToadSource?{requiresToadSource:effect.requiresToadSource}:{}),...(effect.minHpPercent!=null?{minHpPercent:effect.minHpPercent}:{})};
      refreshedStatuses.push(key);
      applied.push((effect.layer==='boost'?'Boost: ':'')+effect.name+' '+(delta>0?'+':'')+delta+(effect.requiresStatus?' while '+(Array.isArray(effect.requiresStatus)?effect.requiresStatus.join(' or '):effect.requiresStatus)+' is active':effect.requiresCourage?' while Courage is active':' ('+status[key].turns+'T'+(effect.minHpPercent!=null?', HP ≥'+effect.minHpPercent+'%':'')+')'));
    }else if(effect.status==='ailment-immunity'){
      if(!effect.key||!Number.isSafeInteger(effect.turns)||effect.turns<1)return 'Ailment immunity needs a known scope and duration.';
      const key='map-immunity:'+effect.key, prior=status[key];
      status[key]={turns:Math.max(prior?.turns??0,effect.turns),name:effect.name,source:move.name};
      refreshedStatuses.push(key);
      applied.push(effect.name+' ('+status[key].turns+'T)');
    }else if(survivalEffect(effect.status)){
      const key=effect.status, grantKey=effect.oncePerBattle?(effect.grantKey??move.id):null;
      if(grantKey&&target.survivalUses?.[grantKey]){
        log.push(label(target)+': '+move.name+' already used this once-per-battle survival effect.');
        continue;
      }
      if(liveSurvival(status[key]))continue;
      status[key]={source:move.name,...(effect.turns==null?{}:{turns:effect.turns}),
        ...(effect.rate==null?{}:{rate:effect.rate}),...(effect.afterReraiseCt==null?{}:{afterReraiseCt:effect.afterReraiseCt}),
        ...(effect.afterReraiseAp==null?{}:{afterReraiseAp:effect.afterReraiseAp}),
        ...(effect.afterReraiseTimed?.length?{afterReraiseTimed:effect.afterReraiseTimed}:{}),...(grantKey?{oncePerBattleKey:grantKey}:{})};
      refreshedStatuses.push(key);
      applied.push((key==='courage'?'Courage':'Reraise')+' (one lethal hit)');
    }else if(effect.status==='dispelGuard'){
      if(![1,2].includes(effect.charges))return 'Dispel protection requires a known charge count.';
      status.dispelGuard={charges:Math.max(mapDispelCharges(status),effect.charges)};
      applied.push('Nullify Remove All Buffs ('+status.dispelGuard.charges+' left)');
    }else if(effect.status==='nullifyGuaranteed'){
      if(!Number.isInteger(effect.turns)||effect.turns<1)return 'Guaranteed Hit nullification duration is not supported.';
      const key=effect.status;
      status[key]={turns:Math.max(status[key]?.turns??0,effect.turns),source:move.name};
      refreshedStatuses.push(key);
      applied.push('Nullifies Guaranteed Hit ('+status[key].turns+'T)');
    }else if(effect.status==='haste'&&effect.linkedDispelWard){
      if(!Number.isInteger(effect.turns)||![8,10].includes(effect.turns)||effect.linkedDispelWard!=='BUFF_LW_EC_BLM_A_03B_3')
        return 'This Haste-linked Remove All Buffs ward is not verified.';
      if(mapLinkedGate({status},'haste'))return 'Replacing existing Haste with this cast is not verified.';
      status=withAppliedMapStatus(status,'haste',{turns:effect.turns,linkedDispelWard:effect.linkedDispelWard,source:move.name});
      refreshedStatuses.push('haste');
      applied.push('Haste '+effect.turns+'T · Nullifies Remove All Buffs while active');
    }else if(effect.status==='regen'){
      if(!Number.isInteger(effect.rate)||effect.rate<1||effect.rate>100||!Number.isInteger(effect.turns)||effect.turns<1)
        return 'Regen rate or duration is not supported.';
      // A new direct Regen replaces the same named effect; it is not a
      // second concurrent Max HP recovery tick.
      status=withAppliedMapStatus(status,'regen',{rate:effect.rate,turns:effect.turns,source:move.name});
      refreshedStatuses.push('regen');
      applied.push('Regen '+effect.rate+'% Max HP at turn end ('+effect.turns+'T)');
    }else if(effect.status==='map-ap-auto-restore'){
      if(!Number.isInteger(effect.rate)||effect.rate<1||effect.rate>100||!Number.isInteger(effect.turns)||effect.turns<1)
        return 'AP Auto-Restore rate or duration is not supported.';
      status[effect.status]={rate:effect.rate,turns:effect.turns,source:move.name};
      refreshedStatuses.push(effect.status);
      applied.push('AP Auto-Restore '+effect.rate+'% Max AP at turn start ('+effect.turns+'T)');
    }else if(effect.status==='float'){
      status.float={turns:Math.max(status.float?.turns??0,effect.turns),source:move.name};
      refreshedStatuses.push('float');applied.push('Float ('+status.float.turns+'T)');
    }else if(effect.status==='pre-reraise-removal'){
      const key=effect.status;
      status[key]={turns:Math.max(status[key]?.turns??0,effect.turns),source:move.name};
      refreshedStatuses.push(key);applied.push('Remove Reraise before damage ('+status[key].turns+'T)');
    }else if(effect.status==='after-hit-heal'){
      if(status[effect.status]&&status[effect.status].source!==move.name)
        return 'Combining different active one-time recovery effects is not verified.';
      status[effect.status]={threshold:effect.threshold,rate:effect.rate,source:move.name,
        ...(effect.turns!=null?{turns:effect.turns}:{}),...(effect.inclusive?{inclusive:true}:{})};
      refreshedStatuses.push(effect.status);
      applied.push('Restore '+effect.rate+'% Max HP after a hit leaves HP '+(effect.inclusive?'at or below ':'below ')+
        effect.threshold+'% (once'+(effect.turns!=null?' within '+effect.turns+' turns':'')+')');
    }else if(effect.status==='flower-hate-trigger'){
      status[effect.status]={source:move.name};
      refreshedStatuses.push(effect.status);applied.push('Hate −6 after taking damage below 20% HP (once)');
    }else if(effect.status==='protect'||effect.status==='shell'){
      const prior=status[effect.status],priorRate=prior?.rate??status[effect.status+'Rate'];
      if(prior&&priorRate>effect.rate)continue;
      const turns=prior&&priorRate===effect.rate?Math.max(Number(prior.turns)||0,effect.turns):effect.turns;
      status[effect.status]={rate:effect.rate,turns,source:move.name,...(effect.status==='protect'&&move.battle.holdActiveProtect?{grantMoveId:move.id}:{})};
      refreshedStatuses.push(effect.status);
      applied.push((effect.status==='protect'?'Protect':'Shell')+' '+effect.rate+'% ('+turns+'T)');
    }else{
      if(effect.status==='haste'&&mapHasteDispelWard(status))return 'Refreshing Haste that grants dispel protection is not verified.';
      const previous=status[effect.status], prior=typeof previous==='number'?previous:previous?.turns??0;
      status=withAppliedMapStatus(status,effect.status,previous===true?true:Math.max(prior,effect.turns));
      refreshedStatuses.push(effect.status);
      applied.push(effect.status+' '+effect.turns+'T');
    }
  }
  if(applied.length){
    patchFor(target.key,{status,...hpPatch});
    outcomes.push({key:target.key,status,...hpPatch,refreshedStatuses,appliedEffects:applied});
    log.push(move.name+' → '+label(target)+': '+applied.join(', ')+'.');
  }else if(effects.length)log.push(move.name+' gives '+label(target)+' no new verified buff.');
  return null;
}
const ctDisplay=value=>String(Number(value.toFixed(8)));
const mapCtMean=units=>units.length&&units.every(unit=>finite(unit.ct)&&unit.ct>=0)?
  units.reduce((sum,unit)=>sum+unit.ct,0)/units.length:null;
function executeDirectEffectPlan(actor,targets,move,changes,patchFor,log,outcomes,plan=move.battle.effectsPlan,choices={},battleState={},impactTargets=targets,statPhase='resolve'){
  if((move.battle.holdResourceLossReflect||move.battle.holdStatusReflect)&&targets.some(mapKnownReflect))
    return 'Reflect on this spell is not verified.';
  const heldPair=move.battle.holdPairedAilments??(move.battle.holdControlOverlap?['sleep','stop']:null);
  if(heldPair&&plan.some(step=>step.op==='apply-ailment')){
    const names=heldPair.map(key=>plan.find(step=>step.ailment?.key===key)?.ailment.name??key);
    for(const target of targets){
      const selected=heldPair.filter(key=>choices?.[target.key+':'+key]==='landed');
      if(selected.length>1||selected.length===1&&heldPair.some(key=>activeAilment(target.status?.[key])))
        return 'The order of overlapping '+names.join(' and ')+' is not verified on '+label(target)+'.';
    }
  }
  if(move.battle.holdExistingAilmentGate&&targets.some(unit=>mapLinkedGate(unit,move.battle.holdExistingAilmentGate)))
    return move.battle.holdExistingAilmentGateReason??'An existing Immobilize or Disable with this spell is not verified.';
  if(typeof move.battle.holdDebuffResistance==='string'&&targets.some(unit=>{
    const stats=effectiveReport(unit,battleState)?.stats??{};
    return (stats['debuff-weakening']??0)>0||(stats['debuff-res']??0)>0||(stats['attack-type-debuff-res']??0)>0;
  }))return move.battle.holdDebuffResistance;
  if(move.battle.holdDebuffResistance===true&&targets.some(unit=>(activeStatBonuses(unit)['debuff-res']??0)>0))
    return 'This spell’s Dispel and stat-break order against active Debuff Resistance is not verified.';
  for(const step of plan){
    if(!(step.timing==='on-resolve'||step.timing==='before-resolution'&&(['clear-status','clear-buff-layer','raise-ct','adjust-hate'].includes(step.op)||step.op==='apply-timed'&&step.effect?.status==='stat'))||!['caster','affected'].includes(step.recipient))return 'The effect timing or recipient is not supported.';
    if(step.op==='average-ct'){
      const group=targets.filter(unit=>unit.key!==actor.key&&alive(unit)).map(unit=>({...unit,...changes.get(unit.key)}));
      const average=mapCtMean(group);
      if(average==null)return 'CT Average needs at least one eligible unit and verified CT values.';
      for(const unit of group){
        if(average>unit.ct&&mapCtUpBlocked(unit.status)){
          log.push(move.name+' → '+label(unit)+': CT Up nullified.');
          continue;
        }
        if(unit.ct!==average)patchFor(unit.key,{ct:average});
        outcomes.push({key:unit.key,appliedEffects:['CT '+ctDisplay(unit.ct)+' → '+ctDisplay(average)]});
        log.push(move.name+' → '+label(unit)+': '+ctDisplay(unit.ct)+' → '+ctDisplay(average)+' CT.');
      }
      continue;
    }
    for(const target of step.recipient==='caster'?[actor]:targets){
      if(step.excludeCaster&&target.key===actor.key)continue;
      if(step.maxInitialHpPercent!=null){
        const max=target.maxHp??target.maxHP;
        if(!finite(max)||max<=0||!nonnegative(target.hp))return 'The target needs verified pre-effect HP.';
        if(target.hp*100>max*step.maxInitialHpPercent)continue;
      }
      const current={...target,...changes.get(target.key)};
      if(step.op==='quicken'){
        if(mapStatusNullified(current.status,'quicken')){
          log.push(move.name+': new Quicken nullified on '+label(target)+'.');
          continue;
        }
        if(activeAilment(current.status?.stop)){
          log.push(move.name+': '+label(target)+' cannot receive Quicken while stopped.');
          continue;
        }
        patchFor(target.key,{status:{...current.status,'map-quicken':true}});
        outcomes.push({key:target.key,appliedEffects:['Quicken: next turn']});
        log.push(move.name+' moves '+label(target)+' to the front of the turn order.');
      }else if(step.op==='swap-positions'){
        // The engine commits both positions atomically after the plan resolves.
        if(target.key===actor.key)return 'Choose another unit to swap.';
      }else if(step.op==='grant-hp-absorb'){
        if(!Number.isInteger(step.amount)||step.amount<1||step.amount>100||!Number.isInteger(step.turns)||step.turns<1||!step.sourceId)
          return 'The Absorb HP grant is not supported.';
        const key='map-hp-absorb';
        if(step.verifyPrior&&current.status?.[key]?.turns>0)return 'Replacing active Absorb HP is not verified.';
        patchFor(target.key,{status:{...current.status,[key]:{rate:step.amount,turns:step.turns,source:move.name,name:'Absorb HP'}}});
        outcomes.push({key:target.key,refreshedStatuses:[key],appliedEffects:['Absorb HP '+step.amount+'% ('+step.turns+'T)']});
      }else if(step.op==='grant-attack-removals'){
        const status={...current.status},refreshedStatuses=[];
        if(!['before','after'].includes(step.removalTiming)||!Number.isInteger(step.turns)||step.turns<1||
          !step.lanes?.length||step.lanes.some(lane=>!Object.hasOwn(removalLaneLabels,lane)))return 'The attack-removal grant is not supported.';
        for(const lane of step.lanes){
          const key='map-granted-remove:'+step.removalTiming+':'+lane;
          status[key]={turns:Math.max(status[key]?.turns??0,step.turns),source:move.name};
          refreshedStatuses.push(key);
        }
        patchFor(target.key,{status});
        outcomes.push({key:target.key,refreshedStatuses,appliedEffects:step.lanes.map(lane=>
          (step.removalTiming==='before'?'Before damage: remove ':'On hit: remove ')+removalLaneLabels[lane])});
      }else if(step.op==='grant-follow-up'){
        if(!['personal','ally'].includes(step.lane)||!Number.isInteger(step.turns)||step.turns<1||
          !step.command?.battle?.ignoresChains||step.lane==='ally'&&!shapeValid(step.area,[1]))return 'The follow-up grant is not supported.';
        const key='map-follow-up:'+step.lane;
        patchFor(target.key,{status:{...current.status,[key]:{...step,source:move.name}}});
        outcomes.push({key:target.key,refreshedStatuses:[key],appliedEffects:[step.lane==='personal'?'Personal follow-up · '+step.turns+'T':'Ally follow-up · one use · '+step.turns+'T']});
      }else if(step.op==='grant-attack-critical-resource'){
        if(!['ap','ct'].includes(step.pool)||!Number.isInteger(step.amount)||step.amount<=0||step.amount>100||
          ![3,4].includes(step.turns)||!step.linkedId)return 'The critical recovery grant is not supported.';
        const key='map-critical-resource:'+step.linkedId;
        patchFor(target.key,{status:{...current.status,[key]:{turns:step.turns,pool:step.pool,amount:step.amount,source:move.name}}});
        outcomes.push({key:target.key,refreshedStatuses:[key],appliedEffects:['On critical hit: '+step.pool.toUpperCase()+' +'+step.amount+(step.pool==='ct'?'%':'')]});
      }else if(step.op==='grant-attack-ailment'){
        if(!step.linkedId||!Number.isInteger(step.turns)||step.turns<1||!['poison','sleep'].includes(step.ailment?.key)||
          step.ailment.sourceId!==step.linkedId||step.status?.id!==step.linkedId)
          return 'The bestowed ailment is not verified.';
        const key='map-granted-ailment:'+step.linkedId;
        patchFor(target.key,{status:{...current.status,[key]:{turns:step.turns,ailment:step.ailment,status:step.status,source:move.name}}});
        outcomes.push({key:target.key,refreshedStatuses:[key],appliedEffects:['On hit: '+step.ailment.name+' (separate roll)']});
      }else if(step.op==='grant-attack-caster-critical-stat'){
        if(!step.linkedId||!Number.isInteger(step.turns)||step.turns<1||step.effect?.key!=='spd'||
          step.effect.amount!==40||step.effect.turns!==3||step.effect.percent!==true)
          return 'The bestowed critical stat is not verified.';
        const key='map-critical-stat:'+step.linkedId;
        patchFor(target.key,{status:{...current.status,[key]:{turns:step.turns,effect:step.effect,source:move.name}}});
        outcomes.push({key:target.key,refreshedStatuses:[key],appliedEffects:['On critical hit: own AGI +40% (3T)']});
      }else if(step.op==='grant-attack-opening-stat'){
        if(step.lane!=='area-pen'||![30,40].includes(step.amount)||!step.linkedId||!Number.isSafeInteger(step.turns)||step.turns<1)
          return 'The bestowed opening stat is not verified.';
        const key='map-granted-opening-stat:'+step.linkedId;
        const {turns,lane,stat,amount}=step;
        patchFor(target.key,{status:{...current.status,[key]:{turns,lane,stat,amount,source:move.name}}});
        outcomes.push({key:target.key,refreshedStatuses:[key],appliedEffects:['Before damage: '+stat+' +'+amount]});
      }else if(step.op==='grant-attack-resource-loss'){
        if(!step.linkedId||!Number.isInteger(step.turns)||step.turns<1||!Number.isInteger(step.amount)||
          step.amount<1||step.amount>100||!['ct-current-percent','ap-flat'].includes(step.resource))
          return 'The bestowed resource loss is not verified.';
        const key='map-granted-resource-loss:'+step.linkedId;
        const {turns,resource,amount}=step;
        patchFor(target.key,{status:{...current.status,[key]:{turns,resource,amount,source:move.name}}});
        outcomes.push({key:target.key,refreshedStatuses:[key],appliedEffects:['On hit: '+(resource==='ap-flat'?
          '−'+amount+' AP':'−'+amount+'% current CT')]});
      }else if(step.op==='grant-attack-prevention'){
        if(!step.linkedId||!Number.isInteger(step.turns)||step.turns<1||!step.preventions?.length||
          step.preventions.some(e=>e.status!=='map-prevent-application'||!['haste','quicken','ct-up'].includes(e.key)))
          return 'The bestowed prevention is not verified.';
        const key='map-granted-prevention:'+step.linkedId;
        patchFor(target.key,{status:{...current.status,[key]:{turns:step.turns,effects:step.preventions,source:move.name}}});
        outcomes.push({key:target.key,refreshedStatuses:[key],appliedEffects:step.preventions.map(e=>'On hit: nullifies new '+e.name)});
      }else if(step.op==='grant-attack-debuff'){
        const key='map-granted-debuff:'+step.linkedId;
        patchFor(target.key,{status:{...current.status,[key]:{turns:Math.max(current.status?.[key]?.turns??0,step.turns),rows:step.rows,source:move.name,...(step.requiresOwnCourage?{requiresOwnCourage:true}:{}),...(step.requiresAnyStatus?{requiresAnyStatus:step.requiresAnyStatus}:{})}}});
        outcomes.push({key:target.key,refreshedStatuses:[key],appliedEffects:step.rows.map(([,name,amount,turns,phase])=>(phase==='before-critical'?'Before critical damage: ':phase==='before'?'Before damage: ':'On hit: ')+name+' '+amount+' ('+turns+'T)')});
      }else if(step.op==='grant-on-hit-ap-loss'){
        if(!step.linkedId||step.amount!==20||step.turns!==3)return 'The AP loss grant is not verified.';
        const key='map-on-hit-ap-loss:'+step.linkedId;
        patchFor(target.key,{status:{...current.status,[key]:{turns:step.turns,amount:step.amount,source:move.name}}});
        outcomes.push({key:target.key,refreshedStatuses:[key],appliedEffects:['Damaging attack: target loses '+step.amount+' AP ('+step.turns+'T)']});
      }else if(step.op==='grant-reflect'){
        if(step.charges!==1||step.turns!==3)return 'The Reflect grant is not verified.';
        const reflect={turns:Math.max(step.turns,current.status?.reflect?.turns??0),charges:1,source:move.name};
        patchFor(target.key,{status:{...current.status,reflect}});
        outcomes.push({key:target.key,refreshedStatuses:['reflect'],appliedEffects:['Reflect: one eligible spell']});
      }else if(step.op==='grant-runic'){
        if(![1,2].includes(step.charges)||step.turns!==3||step.absorption!==80)
          return 'The Runic grant is not verified.';
        const prior=current.status?.['map-runic'];
        const value={turns:Math.max(step.turns,prior?.turns??0),charges:Math.max(step.charges,prior?.charges??0),
          absorption:step.absorption,source:move.name};
        patchFor(target.key,{status:{...current.status,'map-runic':value}});
        outcomes.push({key:target.key,refreshedStatuses:['map-runic'],appliedEffects:['Runic Blade: '+value.charges+' interception charge(s)']});
      }else if(step.op==='grant-on-hit-seal'){
        const lanes=step.lanes??[step.lane], keys=[],status={...current.status};
        if(!Array.isArray(lanes)||!lanes.length||lanes.some(lane=>!Object.hasOwn(grantedSealLabels,lane))||
          !Number.isInteger(step.turns)||step.turns<1||!Number.isInteger(step.sealTurns)||step.sealTurns<1)
          return 'The bestowed removal seal is not verified.';
        for(const lane of lanes){
          const key=(step.firstContact?'map-first-contact-seal:':step.sealPhase==='before'?'map-pre-contact-seal:':'map-on-hit-seal:')+lane;
          const old=status[key];
          if(!(old?.turns>0)||old.sealTurns<=step.sealTurns)status[key]={turns:step.turns,sealTurns:step.sealTurns,source:move.name};
          keys.push(key);
        }
        patchFor(target.key,{status});
        outcomes.push({key:target.key,refreshedStatuses:keys,appliedEffects:lanes.map(lane=>
          (step.firstContact?'First landed contact: seal ':step.sealPhase==='before'?'Before damage on landed contact: seal ':'On hit: seal ')+grantedSealLabels[lane])});
      }else if(step.op==='reduce-current-ct'){
        if(!nonnegative(current.ct)||!Number.isInteger(step.amount)||step.amount<1||step.amount>100)
          return label(target)+' has no verified current-CT reduction.';
        const after=mapDirectCtAfter(current,step);
        if(after!==current.ct)patchFor(target.key,{ct:after});
        const detail='CT '+ctDisplay(current.ct)+' → '+ctDisplay(after);
        outcomes.push({key:target.key,appliedEffects:[detail]});
        log.push(move.name+' → '+label(target)+': '+detail+'.');
      }else if(step.op==='halve-ct'){
        if(!finite(current.ct))return label(target)+' has no verified CT.';
        patchFor(target.key,{ct:Math.floor(current.ct/2)});
        log.push(move.name+' halved '+label(target)+'’s CT.');
      }else if(step.op==='apply-self-sleep'){
        if(target.key!==actor.key||step.baseRate!==500||step.turns!==3||step.maxInitialHpPercent!==50)
          return 'The self-Sleep packet is not supported.';
        const chance=mapSelfSleepChance(current,step,battleState);
        if(chance===0){
          log.push(label(target)+' resisted Sleep.');
        }else if(chance===100){
          patchFor(target.key,{status:withAppliedMapStatus(current.status,'sleep',{turns:step.turns,source:move.name})});
          outcomes.push({key:target.key,refreshedStatuses:['sleep'],appliedEffects:['Sleep (3T)']});
          log.push(label(target)+' received Sleep.');
        }else return 'The self-Sleep roll at this Faith and Sleep Resistance is not modeled.';
      }else if(step.op==='apply-ailment'){
        const {ailment,linked}=step,{key,name,turns}=ailment;
        if(ailment.grantOnly&&commandAlly(actor,target))continue;
        const forecast=previewStatusChances(actor,current,move,battleState,impactTargets).find(row=>row.name===name&&(!ailment.sourceId||row.sourceId===ailment.sourceId));
        if(!forecast)return 'The '+name+' source could not be verified.';
        const choice=choices?.[target.key+':'+key]??(move.battle.manualAilments?.length>1?undefined:choices?.[target.key]);
        if([].concat(move.battle.holdStatusRefresh??[]).includes(key)&&choice==='landed'&&activeAilment(current.status?.[key]))
          return 'Refreshing active '+name+' is not verified.';
        if(forecast.chance!==0&&!['landed','resisted'].includes(choice)){
          if(move.battle.previewIndependentStats&&choices?.[mapStatPreview])continue;
          return 'Choose whether '+name+' lands on '+label(target)+'.';
        }
        if(choice==='landed'){
          if(forecast.chance===0)return name+' has no chance to land on '+label(target)+'.';
          if(ailment.persistent&&((battleState.casting??[]).some(c=>c.casterKey===target.key)))
            return name+' against a target with a committed cast is not verified.';
          const blocked=manualAilmentBlock(battleState,current,ailment);
          if(blocked)return blocked;
          patchFor(target.key,{status:withAppliedMapStatus(current.status,key,{turns,source:move.name,...(ailment.persistent?{persistent:true}:{}),...(ailment.clock?{clock:ailment.clock}:{}),...(key==='poison'||['paralysis','frostbite'].includes(key)&&finite(ailment.potency)?{potency:ailment.potency}:{})})});
          const failure=executeDirectEffectPlan(actor,[target],move,changes,patchFor,log,outcomes,linked,choices,battleState,impactTargets,statPhase);
          if(failure)return failure;
        }
        log.push(label(target)+(choice==='landed'?' received ':' resisted ')+name+'.');
      }else if(step.op==='grant-timed-seal-immunity'){
        if(!Array.isArray(step.lanes)||!step.lanes.length||!step.sourceId||step.lanes.some(lane=>!Object.hasOwn(grantedSealLabels,lane))||
          !Number.isSafeInteger(step.turns)||step.turns<1||step.turns>6)return 'Timed seal immunity is not verified.';
        const status={...current.status},keys=[];
        for(const lane of step.lanes){
          const key='map-seal-immunity:'+lane+':'+step.sourceId;
          status[key]={lane,turns:Math.max(status[key]?.turns??0,step.turns),source:move.name};
          keys.push(key);
        }
        patchFor(target.key,{status});
        outcomes.push({key:target.key,refreshedStatuses:keys,appliedEffects:step.lanes.map(lane=>'Nullify '+grantedSealLabels[lane]+' seal')});
      }else if(step.op==='apply-status-linked'){
        if(!mapLinkedGate(current,step.gate)||step.requiresNewStatus&&current.status?.[step.gate]===target.status?.[step.gate])continue;
        if(move.battle.holdLinkedDebuffRes){
          const stats=effectiveReport(current,battleState)?.stats;
          if((stats?.['debuff-res']??0)>0||(stats?.['def-debuff-res']??0)>0)
            return 'This linked DEF Down against active Debuff Resistance is not verified.';
        }
        if(step.effect.status==='attack-local-weakening'){
          const key='map-attack-local-weakening:'+step.linkedId;
          patchFor(target.key,{status:{...current.status,[key]:{
            name:step.effect.name,amount:step.effect.amount,source:move.name,requiresStatus:'reraise',turns:null}}});
          outcomes.push({key:target.key,appliedEffects:['Attack only: Debuff Reduction Rate −30 while Reraise is active']});
          continue;
        }
        if(step.effect.status==='linked-seal-immunity'){
          const {lane,name}=step.effect;
          if(!Object.hasOwn(grantedSealLabels,lane)||!step.sourceId)return 'The linked seal immunity is not verified.';
          const key='map-seal-immunity:'+lane+':'+step.sourceId;
          patchFor(target.key,{status:{...current.status,[key]:{name,lane,requiresStatus:step.gate,turns:null,source:move.name}}});
          outcomes.push({key:target.key,appliedEffects:[name+' while '+[].concat(step.gate).join(' or ')+' is active']});
          continue;
        }
        if(step.effect.status==='linked-contact-seal'){
          const {lane,sealTurns}=step.effect;
          if(!Object.hasOwn(grantedSealLabels,lane)||!Number.isSafeInteger(sealTurns)||sealTurns<1||sealTurns>6||!step.linkedId)
            return 'The condition-linked seal is not verified.';
          const key='map-linked-contact-seal:'+lane+':'+step.linkedId;
          patchFor(target.key,{status:{...current.status,[key]:{lane,sealTurns,requiresStatus:step.gate,turns:null,source:move.name}}});
          outcomes.push({key:target.key,appliedEffects:['On hit: seal '+grantedSealLabels[lane]+' while '+[].concat(step.gate).join(' or ')+' is active']});
          continue;
        }
        if(step.effect.status==='linked-ailment-immunity'){
          const key='map-immunity:'+step.effect.key+':linked:'+step.gate+':'+step.sourceId;
          patchFor(target.key,{status:{...current.status,[key]:{
            name:step.effect.name,source:move.name,requiresStatus:step.gate,turns:null}}});
          outcomes.push({key:target.key,appliedEffects:[step.effect.name+' while '+step.gate+' is active']});
          continue;
        }
        if(step.effect.status==='ct-up-block'){
          const key='map-ct-up-block:'+step.gate+':'+step.sourceId;
          patchFor(target.key,{status:{...current.status,[key]:{requiresStatus:step.gate,source:move.name,turns:null}}});
          outcomes.push({key:target.key,appliedEffects:['Nullifies CT Up while '+step.gate+' is active']});
          continue;
        }
        const failure=applyMapStatsWithResistance(battleState,actor,target,
          [{...step.effect,sourceId:step.sourceId,requiresStatus:step.gate,linkSource:step.sourceId,
            ...(step.gate==='protect'&&move.battle.holdActiveProtect?{requiresProtectSource:move.id}:{}),...(step.gate==='reraise'&&step.requireOwnReraise?{requiresReraiseSource:move.id}:{})}],
          statPhase,choices,move,changes,patchFor,log,outcomes);
        if(failure)return failure;
      }else if(step.op==='restore-hp'){
        const heal=healOne({...actor,...changes.get(actor.key)},current,move,step,battleState);
        if(heal.error)return heal.error;
        patchFor(target.key,{hp:heal.hp});
        outcomes.push({key:target.key,healed:heal.healed});
        log.push(move.name+' → '+label(target)+': '+heal.healed+' HP recovered.'+(current.status?.curse?' Curse prevents HP recovery.':''));
      }else if(step.op==='raise-ct'){
        if(mapCtUpBlocked(current.status)){
          log.push(move.name+' → '+label(target)+': CT Up nullified.');
          continue;
        }
        if(!finite(current.ct)||current.ct<0||!finite(step.amount)||step.amount<=0||step.amount>100)
          return label(target)+' has no verified CT value.';
        patchFor(target.key,{ct:current.ct+step.amount});
        const detail='CT +'+step.amount+'%';
        outcomes.push({key:target.key,appliedEffects:[detail]});
        log.push(move.name+' → '+label(target)+': '+detail+'.');
      }else if(step.op==='adjust-hate'){
        const before=mapCurrentHate(current),base=mapHateBase(current);
        if(!Number.isSafeInteger(before)||!Number.isSafeInteger(step.amount)||!step.amount||Math.abs(step.amount)>100||!Number.isSafeInteger(base+step.amount))
          return label(target)+' has no verified Hate value.';
        patchFor(target.key,{battleHate:base+step.amount});
        const detail='Hate '+before+' → '+(before+step.amount);
        outcomes.push({key:target.key,appliedEffects:[detail]});
        log.push(move.name+' → '+label(target)+': '+detail+'.');
      }else if(step.op==='raise-faith'){
        const supplied=current.battleFaith??statReport(current)?.stats?.fai;
        // Use the same explicit sandbox baseline as MAG/Faith healing when
        // the formation report has no Faith. Never quietly replace a bad value.
        const before=supplied??97;
        if(!Number.isInteger(before)||before<0||before>100||!Number.isInteger(step.amount)||step.amount<1||step.amount>100)
          return label(target)+' has no verified Faith value.';
        const after=Math.min(100,before+step.amount),detail='Faith '+before+' → '+after+
          (supplied==null?' (97 starting Faith assumed)':'');
        if(after!==before)patchFor(target.key,{battleFaith:after});
        outcomes.push({key:target.key,appliedEffects:[detail]});
        log.push(move.name+' → '+label(target)+': '+detail+'.');
      }else if(step.op==='raise-bravery'||step.op==='lower-bravery'){
        const lowering=step.op==='lower-bravery';
        if(lowering){
          const outcome=choices?.[target.key+':bravery-loss']??choices?.[target.key];
          if(outcome==='resisted')continue;
          if(outcome!=='landed')return 'Choose whether Bravery loss lands on '+label(target)+'.';
        }
        const before=current.battleBravery??statReport(current)?.stats?.brv??97;
        if(!Number.isInteger(before)||before<0||before>100||!Number.isInteger(step.amount)||(lowering?step.amount>=0||step.amount< -100:step.amount<1||step.amount>100))
          return label(target)+' has no verified Bravery value.';
        const after=Math.max(0,Math.min(100,before+step.amount)),detail='Bravery '+before+' → '+after;
        if(after!==before)patchFor(target.key,{battleBravery:after});
        outcomes.push({key:target.key,appliedEffects:[detail]});
        log.push(move.name+' → '+label(target)+': '+detail+'.');
      }else if(step.op==='reduce-resource'){
        if(!mapDirectApQualifies(target,step))continue;
        const after=directApAfter(current,step);
        if(after===null)return label(target)+' has no verified AP deduction.';
        if(after!==current.ap)patchFor(target.key,{ap:after});
        const detail='AP '+current.ap+' → '+after;
        outcomes.push({key:target.key,appliedEffects:[detail]});
        log.push(move.name+' → '+label(target)+': '+detail+'.');
      }else if(step.op==='restore-resource'){
        if(!['ap','tp'].includes(step.pool)||!Number.isInteger(step.amount)||step.amount<=0)return 'The resource recovery is not supported.';
        const pool=step.pool, name=pool.toUpperCase();
        const max=target['max'+name]??target['max'+name[0]+name[1].toLowerCase()]??statReport(target)?.stats?.[pool==='tp'?'mp':pool];
        if(!nonnegative(max)||!nonnegative(current[pool])||current[pool]>max)return label(target)+' has no verified '+name+' total.';
        const increase=pool==='ap'&&mapApRecoveryBlocked(current.status)?0:step.percent?Math.floor(max*step.amount/100):step.amount;
        const total=Math.min(max,current[pool]+increase), amount=total-current[pool];
        patchFor(target.key,{[pool]:total});
        const detail='Restored '+amount+' '+name;
        outcomes.push({key:target.key,appliedEffects:[detail]});
        log.push(move.name+' → '+label(target)+': '+detail+'.');
      }else if(step.op==='clear-buff-layer'){
        const named={haste:'Haste',courage:'Courage',reraise:'Reraise',protect:'Protect',shell:'Shell'};
        const guard=mapDirectDispelPhase(battleState,actor,current.status??{},step);
        if(!guard)return 'The grouped Dispel is not supported.';
        if(guard.error)return guard.error;
        if(guard.blocked){
          patchFor(target.key,{status:guard.status});
          const detail=mapDispelNote(guard);
          outcomes.push({key:target.key,appliedEffects:[detail]});
          log.push(label(target)+': '+detail);
          continue;
        }
        let status={...current.status};
        if(named[step.layer]){if(guard.layers.includes(step.layer))delete status[step.layer];}
        else if(['dispel','debuffs','physical-boost','magic-boost'].includes(step.layer)||typedMapRemovalLanes.has(step.layer))
          status=removeMapBuffLayer(status,guard.layers);
        else return 'The requested buff layer is not supported.';
        if(Object.keys(status).length<Object.keys(current.status??{}).length){
          patchFor(target.key,{status});
          const detail='Removed '+(named[step.layer]??removalLaneLabels[step.layer]);
          outcomes.push({key:target.key,appliedEffects:[detail]});
          log.push(move.name+' → '+label(target)+': '+detail+'.');
        }
      }else if(step.op==='clear-status'){
        const status={...current.status}, removed=[];
        for(const [key,name,...aliases] of step.states){
          const names=[key,...aliases];
          if(!names.some(k=>Object.hasOwn(status,k)&&status[k]))continue;
          for(const k of names)delete status[k];
          removed.push(name);
        }
        if(removed.length)patchFor(target.key,{status});
        const detail=removed.length?'Removed '+removed.join(', '):null;
        if(detail||plan.length===1){
          outcomes.push({key:target.key,appliedEffects:[detail??'No matching status to remove']});
          if(detail)log.push(move.name+' → '+label(target)+': '+detail+'.');
        }
      }else if(step.op==='grant-spikes'){
        if(!['all','physical','magical'].includes(step.scope)||!Number.isInteger(step.reduction)||step.reduction<1||step.reduction>=100||
          !Number.isInteger(step.returnRate)||step.returnRate<1||step.returnRate>100||
          !Number.isInteger(step.hits??step.turns)||(step.hits??step.turns)<1||(step.hits??step.turns)>10)
          return 'The Spike mitigation amount is not supported.';
        if(current.status?.['map-spikes'])return 'Replacing active Spikes is not verified.';
        const {scope,reduction,returnRate,hits,turns}=step,key='map-spikes';
        const entry={scope,reduction,returnRate,name:'Spikes',source:move.name,...(turns==null?{hits}:{turns})};
        patchFor(target.key,{status:{...current.status,[key]:entry}});
        const detail='Spikes: '+reduction+'% '+scope+' damage mitigation ('+(turns==null?hits+' hits':turns+' turns')+'); reflects damage on covered hits';
        outcomes.push({key:target.key,refreshedStatuses:[key],appliedEffects:[detail]});
        log.push(move.name+' → '+label(target)+': '+detail+'.');
      }else if(step.op==='grant-barrier'){
        if(!['all','physical','magical'].includes(step.scope)||(!Number.isSafeInteger(step.capacity)||step.capacity<=0)&&(!Number.isInteger(step.reduction)||step.reduction<1||step.reduction>100||
          (step.turns==null?(!Number.isInteger(step.hits)||step.hits<1||step.hits>10):(!Number.isInteger(step.turns)||step.turns<1||step.turns>10))))return 'The barrier amount is not supported.';
        const lanes=mapBarrierLanes(current.status);
        const activeBarrier=lanes[step.scope];
        if(step.verifyPrior&&Object.keys(lanes).some(scope=>scope!==step.scope))return 'Replacing an active caster barrier of a different scope is not verified.';
        if(activeBarrier){
          // Hero's strongest-grant rule applies within the same defensive
          // lane and lifetime type. Never compare a fixed HP pool to a
          // percentage, a timed barrier to a hit count, or settle equal refresh.
          const comparable=Number.isInteger(activeBarrier.reduction)&&Number.isInteger(step.reduction)&&
            !activeBarrier.capacity&&!step.capacity&&(
              Number.isInteger(activeBarrier.hits)&&activeBarrier.hits>0&&Number.isInteger(step.hits)&&step.hits>0||
              Number.isInteger(activeBarrier.turns)&&activeBarrier.turns>0&&Number.isInteger(step.turns)&&step.turns>0);
          if(!comparable)return 'Replacing an active barrier has not been verified.';
          if(activeBarrier.reduction>step.reduction)continue;
        }
        const same=activeBarrier?.reduction===step.reduction;
        const lifetime=step.turns==null?'hits':'turns';
        lanes[step.scope]={scope:step.scope,...(step.capacity?{capacity:step.capacity}:{reduction:step.reduction,
          [lifetime]:same?Math.max(step[lifetime],activeBarrier[lifetime]??0):step[lifetime]})};
        const detail=barrierLabel(step);
        patchFor(target.key,{status:mapBarrierStatus(current.status,lanes)});
        outcomes.push({key:target.key,...(step.turns!=null?{refreshedStatuses:['map-timed-barrier:'+step.scope]}:{}),appliedEffects:[detail]});
        log.push(move.name+' → '+label(target)+': '+detail+'.');
      }else if(step.op==='grant-multi-hit-spikes'){
        const key='map-multi-hit-spikes';
        if(actor.key!==target.key||!mapExactMultiHitSpikes(step)||step.charges!==3||
          current.status?.[key]?.remaining>0)return 'Replacing a still-active multi-hit Spikes reaction is not verified.';
        const {scope,hits,reduction,returnRate}=step;
        patchFor(target.key,{status:{...current.status,[key]:{scope,hits,reduction,returnRate,remaining:step.charges,source:move.name}}});
        outcomes.push({key:target.key,appliedEffects:['After two damage packets, arm two-hit Spikes · 3 triggers']});
      }else if(step.op==='grant-multi-hit-recovery'){
        const key='map-multi-hit-recovery';
        const alliedGuard=move.id==='SK_LW_EC_TIM_A_02B_B'&&step.allyArea===true&&step.recipient==='affected'&&step.ap===0&&commandAlly(actor,target);
        const ctOnly=step.recipient==='caster'&&actor.key===target.key&&mapExactMultiHitCt({...step,sourceId:move.id});
        if(actor.key!==target.key&&!alliedGuard||(!ctOnly&&(step.hpPercent!==30||![0,10].includes(step.ap)||step.ct))||step.charges!==3||
          current.status?.[key]?.remaining>0)return ctOnly?'Replacing a still-active multi-hit CT grant is not verified.':'Replacing a still-active multi-hit recovery grant is not verified.';
        patchFor(target.key,{status:{...current.status,[key]:{hpPercent:step.hpPercent,ap:step.ap,remaining:step.charges,source:move.name,
          ...(ctOnly?{sourceId:move.id,ct:step.ct}:{})}}});
        outcomes.push({key:target.key,appliedEffects:[(ctOnly?'CT +20%':'Recover 30% max HP'+(step.ap?' and 10 AP':''))+' after two damage packets · 3 uses']});
      }else if(step.op==='grant-post-event'){
        const trigger=step.trigger, key='map-post-event:'+trigger?.key;
        if(['damage-low-hp','damage-max-hp-share'].includes(trigger?.event)){
          if(!mapValidDamageTrigger(trigger))return 'The repeatable low-HP trigger is not supported.';
          const id='map-repeat-low-hp:'+trigger.key;
          patchFor(target.key,{status:{...current.status,[id]:{...trigger,remaining:trigger.charges,source:move.name}}});
          const detail=(trigger.event==='damage-max-hp-share'?'After taking '+trigger.threshold+'% Max HP damage or more':
            'After taking damage at '+trigger.threshold+'% HP'+(trigger.inclusive?' or below':' (exclusive)'))+' · '+trigger.charges+' charges';
          outcomes.push({key:target.key,appliedEffects:[detail]});
          log.push(move.name+' → '+label(target)+': '+detail+'.');
          continue;
        }
        if(!trigger?.mutations?.length||!['ko','low-hp'].includes(trigger.event))return 'The post-resolution trigger is not supported.';
        patchFor(target.key,{status:{...current.status,[key]:{...trigger,source:move.name}}});
        outcomes.push({key:target.key,refreshedStatuses:[key],appliedEffects:[trigger.event==='ko'?'On KO · once':(trigger.inclusive===false?'Below ':'At or below ')+trigger.threshold+'% HP · once']});
      }else if(step.op==='grant-distance-dr'){
        const key='map-distance-dr:'+step.lane+(step.layer==='boost'?':boost':''), rule=step.rule;
        if(!['physical','magical'].includes(step.lane)||rule?.lane!==step.lane||rule.direction!=='far'||
          panelDamageReduction(rule,rule.start,step.lane)===null||!Number.isInteger(step.turns)||step.turns<1)
          return 'The distance-based reduction is not supported.';
        if(current.status?.[key]?.turns>0&&current.status[key].sourceId!==step.sourceId)
          return 'Combining different active distance-based reduction grants is not verified.';
        patchFor(target.key,{status:{...current.status,[key]:{turns:step.turns,rule,sourceId:step.sourceId,source:move.name}}});
        const detail=(step.layer==='boost'?'Boost: ':'')+(step.lane==='physical'?'Physical':'Magic')+' distance-based DR · '+rule.rate+
          '% per panel step · '+rule.start+'–'+rule.full+' panels · '+step.turns+'T';
        outcomes.push({key:target.key,refreshedStatuses:[key],appliedEffects:[detail]});
        log.push(move.name+' → '+label(target)+': '+detail+'.');
      }else if(step.op==='grant-aura'){
        const seals=step.sealLanes??[],contact=step.contactSeal;
        if(!['ally','enemy'].includes(step.side)||!shapeValid(step.area,[1])||step.area.radius<1||
          !Number.isInteger(step.turns)||step.turns<1||!step.linkedId||!(step.grants?.length||seals.length||contact)||
          contact&&(step.side!=='ally'||seals.length||step.grants?.length||!Object.hasOwn(grantedSealLabels,contact.lane)||
            !Number.isSafeInteger(contact.turns)||contact.turns<1||contact.turns>6)||
          seals.length&&(step.side!=='enemy'||step.allowSelf||seals.length!==1||!Object.hasOwn(grantedSealLabels,seals[0])||step.grants?.length)||
          step.grants.some(grant=>!['hit','avd','physical-dr','magic-dr','physical-wide','magical-wide'].includes(grant.key)||!Number.isInteger(grant.amount)||!grant.amount))
          return 'The aura footprint or its effects are not supported.';
        const key='map-aura:'+step.linkedId;
        const {area,grants,allowSelf,side,turns}=step;
        patchFor(target.key,{status:{...current.status,[key]:{area,grants,allowSelf,side,turns,...(seals.length?{sealLanes:seals}:{}),...(contact?{contactSeal:contact}:{}),source:move.name}}});
        const names=[...grants.map(grant=>grant.name+' '+(grant.amount>0?'+':'')+grant.amount),
          ...seals.map(lane=>'Seal '+grantedSealLabels[lane]),
          ...(contact?['On hit: Seal '+grantedSealLabels[contact.lane]+' ('+contact.turns+'T)']:[])].join(', ');
        const detail=names+' aura · '+turns+'T · '+(side==='enemy'?'enemies':allowSelf?'self and allies':'other allies')+
          ' within '+area.radius+' tiles, height '+area.height;
        outcomes.push({key:target.key,refreshedStatuses:[key],appliedEffects:[detail]});
        log.push(move.name+' → '+label(target)+': '+detail+'.');
      }else if(step.op==='apply-timed'){
        if(step.holdActiveCourage&&step.effect?.status==='courage'&&liveSurvival(current.status?.courage))
          return 'Replacing existing Courage with this cast is not verified.';
        if(step.holdActiveReraise&&step.effect?.status==='reraise'&&liveSurvival(current.status?.reraise))
          return 'Replacing existing Reraise with this cast is not verified.';
        if(step.holdActiveHaste&&step.effect?.status==='haste'&&mapLinkedGate(current,'haste'))
          return 'Replacing existing Haste with this cast is not verified.';
        let effect=step.effect;
        if(step.recipientHeightMultiple){
          const {by,bonus}=step.recipientHeightMultiple,z=findTile(battleState,current)?.z;
          if(![2,3].includes(by)||bonus!==20||effect?.status!=='stat'||!['api','abl','ash'].includes(effect.key)||
            !Number.isInteger(z)||z<0)return 'This resistance buff requires a verified nonnegative panel height.';
          if(z>0&&z%by===0)effect={...effect,amount:effect.amount+bonus};
        }
        const failure=applyMapStatsWithResistance(battleState,actor,target,[{...effect,sourceId:step.sourceId}],
          statPhase,choices,move,changes,patchFor,log,outcomes);
        if(failure)return failure;
      }else return 'The effect is not supported.';
    }
  }
  return null;
}
// Forced movement is a target state change after the hit. One-panel pushes
// can descend freely or rise at most one height; other motion stays guarded.
function mapTargetMotion(state,actor,move,action,targets,outcomes){
  const motion=move.battle.targetMotion;
  if(!motion)return {displacements:[]};
  const selected=unitsOf(state).find(unit=>unit.key===(action.targetKey??action.targetKeys?.[0]));
  const center=findTile(state,motion.kind==='push'||move.battle.casterAttackArea?actor:action.tile??selected);
  if(!center)return {error:'The center for forced movement is unavailable.'};
  const occupied=unitsOf(state), proposed=new Set(), displacements=[];
  for(const target of targets){
    const outcome=outcomes.find(row=>row.key===target.key&&row.hit===true);
    if(!outcome)continue;
    // Courage and Reraise do not cancel the displacement on a landed hit.
    // A landed zero-damage hit is distinct from an evade.
    const stillOnField=finite(outcome.endingHp)?outcome.endingHp>0:outcome.survival||target.hp>outcome.damage;
    if(!stillOnField)continue;
    const origin=findTile(state,target);
    if(!origin||target.key===actor.key)return {error:'The forced movement start panel is unavailable.'};
    const sign=motion.kind==='push'?-1:1;
    const dx=sign*Math.sign(center.x-origin.x),dy=sign*Math.sign(center.y-origin.y);
    if(!dx&&!dy)continue;
    let panel=null;
    const visited=[];
    for(let n=1;n<=motion.panels;n++){
      panel=findTile(state,{x:origin.x+dx*n,y:origin.y+dy*n});
      const key=panel&&panel.x+','+panel.y;
      const heightOk=panel&&(motion.kind==='push'&&motion.panels===1?panel.z-origin.z<=1:panel.z===origin.z);
      if(!heightOk||occupied.some(unit=>unit.key!==target.key&&point(unit,panel))||proposed.has(key)){
        if(motion.kind==='push'&&motion.panels===1){panel=null;break;}
        return {error:'Forced movement across a height change, blocked panel or occupied lane is not verified.'};
      }
      visited.push(key);
    }
    if(!panel)continue;
    for(const key of visited)proposed.add(key);
    displacements.push({key:target.key,x:panel.x,y:panel.y,z:panel.z,kind:motion.kind});
  }
  return {displacements};
}

// Misses still execute archive-confirmed before-damage removals. Compare the
// shared resolver’s beforeHit state only: never spend a damage-hit charge.
function mapPreDamageRemovalsOnMiss(state,actor,target,move){
  const original=target.status??{};
  const incoming=activeMapRemovals(state,actor,move,target).filter(row=>row.timing==='before'&&!row.conditional&&
      (row.operation==null||row.operation==='remove'));
  const typedSpike=mapOperationSealed(actor,'spikeBreak',state)?{status:original}:mapBeforeTypedSpikeBreak(original,move);
  if(typedSpike.error)return typedSpike;
  if(!incoming.length)return typedSpike.removed?{status:typedSpike.status,removed:[typedSpike.removed]}:null;
  const guard=mapAttackDispelPhase(state,actor,typedSpike.status,incoming,'before',move);
  if(guard.error)return guard;
  const status=guard.status,rules=incoming.filter(row=>!mapBlockedAttackRemoval(row,'before',guard));
  const targetEffects=forecastTargetEffectInput({mode:move.mode,hits:1,
    targetBarrier:Boolean(status.barrier),barrierRate:status.barrier?.reduction,barrierHits:status.barrier?.hits,barrierTurns:status.barrier?.turns,barrierCapacity:status.barrier?.capacity,barrierScope:status.barrier?.scope,
    targetProtect:Boolean(status.protect),protectRate:status.protect?.rate??status.protectRate,
    targetShell:Boolean(status.shell),shellRate:status.shell?.rate??status.shellRate,targetHaste:Boolean(status.haste),
    targetCourage:liveSurvival(status.courage),targetReraise:liveSurvival(status.reraise),
  },move,rules).resolution;
  const removed=targetEffects.removed.filter(row=>row.timing==='before');
  // Dispel All can report its generic effect in addition to concrete state
  // transitions. Persist only known states the shared resolver cleared.
  const before=targetEffects.beforeHit;
  const lost=['barrier','protect','shell','haste','courage','reraise'].filter(key=>status[key]&&!before[key]);
  let next={...status,...Object.fromEntries(lost.map(key=>[key,key==='barrier'?null:false]))};
  let removedLane=false;
  if(Object.keys(mapBarrierLanes(status)).length){
    const lanes=mapBarrierLanes(status);
    for(const [scope,shield] of Object.entries(lanes)){
      const result=forecastTargetEffectInput({mode:move.mode,hits:1,targetBarrier:true,
        barrierRate:shield.reduction,barrierHits:shield.hits,barrierTurns:shield.turns,barrierCapacity:shield.capacity,barrierScope:scope},move,rules).resolution;
      if(!result.beforeHit.barrier){
        removedLane=true;delete lanes[scope];
        const effect=result.removed.find(row=>row.effect==='barrier'&&row.timing==='before');
        if(effect&&!removed.some(row=>row.effect===effect.effect&&row.label===effect.label))removed.push(effect);
      }
    }
    if(removedLane)next=mapBarrierStatus(next,lanes);
  }
  const stripped=removeMapBuffLayer(next,mapRemovalLayers(rules,'before'));
  if(typedSpike.removed)removed.unshift(typedSpike.removed);
  if(original['map-multi-hit-recovery']&&!stripped['map-multi-hit-recovery']||original['map-multi-hit-spikes']&&!stripped['map-multi-hit-spikes'])
    removed.unshift({effect:'multi-hit-reaction',label:removalLaneLabels['multi-hit-reaction'],timing:'before'});
  return typedSpike.removed||guard.blocked||lost.length||removedLane||Object.keys(stripped).length!==Object.keys(next).length?{...guard,status:stripped,removed}:null;
}
// The parent establishes the struck list. Each follow-up reuses the regular
// damage transaction on the committed predecessor state and does not recurse.
function resolveGrantedFollowUps(state,actor,move,targets,changes,patchFor,log,outcomes,choices,sequenceReactions,spikeReturns){
  if(move.battle.kind!=='damage'||move.battle.normal||move.battle.resourceDrain||move.battle.evocation)return null;
  const originalHits=new Set(outcomes.filter(o=>o.hit&&o.damage>0).map(o=>o.key));
  if(!originalHits.size)return null;
  const snapshot=()=>({...state,units:unitsOf(state).map(unit=>{
    const patch=changes.get(unit.key);
    if(!patch?.status||Object.hasOwn(patch,'maxHp'))return {...unit,...patch};
    const {status,...fields}=patch;
    return mapWithHpStatus({...unit,...fields},status);
  })});
  const followUpState=snapshot();
  if(mapOperationSealed(actor,'followUp',followUpState))return null;
  const sourcePanel=findTile(followUpState,actor);
  const grants=[];
  if(!activeAilment(actor.status?.toad)&&actor.status?.['map-follow-up:personal']?.turns>0)
    grants.push({key:actor.key,grant:actor.status['map-follow-up:personal']});
  const allies=unitsOf(state).filter(unit=>{
    const grant=unit.status?.['map-follow-up:ally'],panel=findTile(followUpState,unit);
    return alive(unit)&&unit.key!==actor.key&&unit.side===actor.side&&grant?.turns>0&&panel&&sourcePanel&&
      !activeAilment(unit.status?.toad)&&!mapOperationSealed(unit,'followUp',followUpState)&&geometry(panel,sourcePanel,grant.area);
  });
  if(allies.length>1)return 'Ordering multiple ally follow-up providers is not verified.';
  for(const unit of allies)grants.push({key:unit.key,grant:unit.status['map-follow-up:ally']});
  for(const {key,grant} of grants){
    const provider=snapshot().units.find(unit=>unit.key===key);
    if(!alive(provider))continue;
    const struck=targets.filter(target=>originalHits.has(target.key)&&target.side!==provider.side);
    if(!struck.length)continue;
    const affected=struck.filter(target=>alive(snapshot().units.find(unit=>unit.key===target.key)));
    if(grant.lane==='ally'){
      const status={...provider.status};delete status['map-follow-up:ally'];
      patchFor(provider.key,{status});
    }
    const command=grant.command;
    let drainBasis=0;
    for(const {key:targetKey} of affected){
      const next=snapshot(),source=next.units.find(unit=>unit.key===key),target=next.units.find(unit=>unit.key===targetKey);
      // A child can own an opening stat effect. It must not borrow the
      // primary attack's grants or another provider's outcome.
      const child={...command,battle:{...command.battle,mapGrantedBeforeOverride:[],spikeFollowUp:true}};
      const scope='follow-up:'+source.key+':'+grant.lane+':'+command.id;
      const opening=mapScopedOpeningMove(next,source,target,child,choices,false,scope);
      if(opening.error)return {error:opening.error,awaitingFollowUpDebuff:{...opening.required,
        targetKey:target.key,targetName:label(target),sourceName:label(source)}};
      for(const name of opening.resisted)log.push(label(target)+' resisted '+name+' before '+label(source)+'’s follow-up.');
      const impact=damageOne(next,source,target,opening.move,[target],false,sequenceReactions);
      if(impact.error)return impact.error;
      patchFor(target.key,impact.patch);
      if(impact.spikeReturn>0&&source.key!==target.key)spikeReturns.push({owner:target.key,attackerKey:source.key,amount:impact.spikeReturn});
      if(opening.rows.length&&impact.patch.hp>0&&!impact.survival){
        const failure=applyMapBuff(target,opening.rows,command,changes,patchFor,log,outcomes);
        if(failure)return failure;
      }
      drainBasis+=impact.hits.reduce((sum,hit)=>sum+Math.max(0,hit),0);
      outcomes.push({key:target.key,followUp:true,source:provider.key,damage:impact.damage,endingHp:impact.patch.hp,survival:impact.survival,impact:impact.impact});
      log.push(label(provider)+' follows up on '+label(target)+': '+impact.damage+' HP damage.');
    }
    if(command.battle.hpDrainPercent&&!activeAilment(provider.status?.curse)){
      const current=snapshot().units.find(unit=>unit.key===key), max=current.maxHp??current.maxHP??statReport(current)?.stats?.hp;
      if(finite(max)&&current.hp<max&&alive(current)){
        const amount=Math.min(max-current.hp,Math.floor(drainBasis*command.battle.hpDrainPercent/100));
        if(amount>0)patchFor(key,{hp:current.hp+amount});
      }
    }
  }
  return null;
}
function mapPetrifyTargetHeld(unit,move){
  return activeAilment(unit.status?.petrify)&&move.battle.manualStatus?.key!=='petrify'&&
    !(move.battle.effectsPlan?.length&&move.battle.effectsPlan.every(step=>
      step.op==='clear-status'&&step.recipient==='affected'&&step.states?.some(([key])=>key==='petrify')));
}
// Height Disable returns the entire status cast, without a new area.
function mapStatusAreaReflect(actor,move,targets){
  if(!move.battle.reflectStatusAreaToCaster)return null;
  const holders=targets.filter(mapKnownReflect);
  if(!holders.length)return null;
  const [holder]=holders, grant=holder.status?.reflect;
  if(holders.length!==1||mapKnownReflect(actor)||grant?.charges!==1||!Number.isSafeInteger(grant.turns)||grant.turns<1)
    return {error:'Competing or unverified Reflect grants on this status cast.'};
  return {holder};
}
// One reflected instance per protected original recipient. Calculate
// its would-be damage on that recipient, then return that exact number
// once to the caster. Unreflected targets continue on the original footprint.
function mapReflectPlan(state,actor,move,targets,action){
  if(!move.battle.reflectEligible)return null;
  const protectedTargets=targets.filter(mapKnownReflect);
  if(!protectedTargets.length)return null;
  if(!move.battle.reflectPlainDamage||move.battle.kind!=='damage'||Object.keys(mapBarrierLanes(actor.status)).length||
    actor.status?.['map-spikes']||activeAilment(actor.status?.petrify))
    return {error:'Reflect resolves before Runic. This returned spell or caster defense is not modeled yet.'};
  let total=0;
  const reflected=[];
  for(const target of protectedTargets){
    const grant=target.status?.reflect;
    if(actor.key===target.key||grant?.charges!==1||!Number.isSafeInteger(grant.turns)||grant.turns<1||
      Object.keys(mapBarrierLanes(target.status)).length||target.status?.['map-spikes'])
      return {error:'This Reflect charge or overlapping defense is not verified.'};
    const outcome=action.hitOutcomes?.[target.key]??action.hitOutcome;
    if(!['hit','critical'].includes(outcome)||move.hits>1&&outcome==='critical')
      return {error:'The returned damage needs a verified hit outcome.'};
    const impact=damageOne(state,actor,target,move,targets,outcome==='critical');
    if(impact.error||!finite(impact.damage)||impact.damage<0)
      return {error:impact.error??'Reflect could not establish the original damage.'};
    total+=impact.damage;
    reflected.push({target,damage:impact.damage});
  }
  if(total>=actor.hp)return {error:'Lethal reflected damage and cast continuation are not verified.'};
  return {total,reflected,remaining:targets.filter(unit=>!protectedTargets.some(target=>target.key===unit.key))};
}
// Resolve the whole-footprint or independent-target interception before
// the spell's other effects. Reflect is a status step before this dispatcher.
function mapInterceptRunic(state,actor,move,targets){
  if(!move.battle.reflectEligible)return null;
  const independent=move.targeting?.maxTargets>1;
  const own=unitsOf(state).filter(unit=>alive(unit)&&unit.status?.['map-runic']?.turns>0&&
    [1,2].includes(unit.status['map-runic'].charges)&&(!independent||targets.some(target=>target.key===unit.key))&&
    targets.some(target=>!commandAlly(actor,target)&&commandAlly(unit,target)));
  if(!own.length)return null;
  if(own.length>1)return {error:'Competing Runic grants on this spell remain unresolved.'};
  if(targets.some(mapKnownReflect))return {error:'Resolve a Reflect status before spending a Runic charge.'};
  if(move.battle.kind!=='damage')return {error:'Runic on a nondamaging spell is not yet verified.'};
  const holder=own[0];
  const blocked=independent?targets.filter(unit=>unit.key===holder.key):targets;
  return blocked.length?{holder,blocked}:null;
}
function resolveAct(state,actor,move,action,targets,reserved=false,paidCosts){
  move=mapMoveWithGrantedAilments(actor,move);
  if(targets.some(unit=>mapPetrifyTargetHeld(unit,move)))
    return {...fail('The petrified unit is preserved; only a verified Petrify cleanse can change it.'),...(reserved?{retry:true}:{})};
  const battle=move.battle, entry=mapActionEntry(move), {beforeDamage,impact,afterHit}=entry.phases;
  const changes=new Map(),outcomes=[],log=[],hpLoss=[];
  const statusReflect=mapStatusAreaReflect(actor,move,targets);
  if(statusReflect?.error)return {...fail(statusReflect.error),...(reserved?{retry:true}:{})};
  const reflected=statusReflect?null:mapReflectPlan(state,actor,move,targets,action);
  if(reflected?.error)return {...fail(reflected.error),...(reserved?{retry:true}:{})};
  if(statusReflect)targets=[];
  else if(reflected)targets=reflected.remaining;
  const spellGuard=mapInterceptRunic(state,actor,move,targets);
  if(spellGuard?.error)return {...fail(spellGuard.error),...(reserved?{retry:true}:{})};
  const sharedCtRoll=impact.sharedCtRoll;
  const sharedCtChoice=action.statusOutcomes?.['shared-ct'];
  const canReceiveSharedCt=sharedCtRoll&&targets.some(target=>!mapCtUpBlocked(target.status));
  if(canReceiveSharedCt&&!['landed','resisted'].includes(sharedCtChoice)&&!action.statusOutcomes?.[mapStatPreview])
    return {...fail('Choose one CT Up outcome for the area.'),awaitingSharedCt:sharedCtRoll};
  const patchFor=(key,patch)=>changes.set(key,{...changes.get(key),...patch});
  if(!reserved){
    const payment=mapHpPayment(actor,battle);
    if(payment.error)return fail(payment.error);
    const patch=reserveCosts(actor,move);
    if(payment.cost){
      patch.hp=payment.hp;
      hpLoss.push({key:actor.key,kind:'hp-cost'});
      log.push(label(actor)+' spends '+payment.cost+' HP ('+battle.hpCostPercent+'% of Max HP).');
      ({state,actor,targets}=withPaidHp(state,actor,targets,payment));
    }
    if(Object.keys(patch).length)patchFor(actor.key,patch);
  }
  if(statusReflect){
    const {holder}=statusReflect;
    const status={...holder.status};delete status.reflect;
    patchFor(holder.key,{status});
    outcomes.push({key:holder.key,appliedEffects:['Reflect returned the whole cast to '+label(actor)]});
    log.push(label(holder)+' reflects '+move.name+' back to '+label(actor)+'.');
    const failure=executeDirectEffectPlan(actor,[actor],move,changes,patchFor,log,outcomes,impact.support,action.statusOutcomes,state);
    if(failure)return {...fail(failure),...(reserved?{retry:true}:{})};
    return {used:true,changes:[...changes].map(([key,patch])=>({key,patch})),outcomes,log};
  }
  if(reflected){
    for(const {target,damage} of reflected.reflected){
      const status={...target.status};delete status.reflect;
      patchFor(target.key,{status});
      outcomes.push({key:target.key,hit:false,damage:0,appliedEffects:['Reflect sent '+damage+' HP damage back to '+label(actor)]});
      log.push(label(target)+' reflects '+move.name+' for '+damage+' HP damage.');
    }
    const hp=(changes.get(actor.key)?.hp??actor.hp)-reflected.total;
    patchFor(actor.key,{hp});
    actor={...actor,hp};
    if(!targets.length)return {used:true,changes:[...changes].map(([key,patch])=>({key,patch})),outcomes,log};
  }
  if(spellGuard){
    const {holder,blocked}=spellGuard,key='map-runic';
    const grant=holder.status[key],status={...(changes.get(holder.key)?.status??holder.status)},remain=grant.charges-1;
    if(remain)status[key]={...grant,charges:remain};else delete status[key];
    const costs=reserved?paidCosts:{ap:mapApCost(actor,battle),tp:battle.tp};
    const patch={status};
    for(const pool of ['ap','tp']){
      const cost=costs?.[pool],amount=holder[pool],cap=holder[pool==='ap'?'maxAp':'maxTp'];
      if(finite(cost)&&cost>0&&finite(amount)&&finite(cap))
        patch[pool]=Math.min(cap,amount+Math.floor(cost*grant.absorption/100));
    }
    patchFor(holder.key,patch);
    const skipped=new Set(blocked.map(unit=>unit.key));
    targets=targets.filter(unit=>!skipped.has(unit.key));
    for(const unit of blocked)outcomes.push({key:unit.key,hit:false,damage:0,appliedEffects:['Runic Blade intercepted this spell']});
    log.push(label(holder)+' intercepts '+move.name+' with Runic Blade ('+remain+' left).');
    if(!targets.length)return {used:true,changes:[...changes].map(([key,patch])=>({key,patch})),outcomes,log};
  }
  const paidAp=changes.get(actor.key)?.ap??actor.ap;
  const hpAbsorb=mapPrimaryHpAbsorb(actor,battle,state);
  let hitOccurred=false,mainAttackCrit=false,hitAngle=null,drainBasis=0,enemyKOs=0;
  const spikeReturns=[],sequenceReactions=new Map(),pendingDamageRemovals=new Set();
  try{
    const preCleanse=beforeDamage.casterCleanse;
    if(preCleanse.length){
      const failure=executeDirectEffectPlan(actor,targets,move,changes,patchFor,log,outcomes,preCleanse,{},state);
      if(failure)return fail(failure);
      const status=changes.get(actor.key)?.status;
      if(status){
        actor={...actor,status};
        state={...state,units:unitsOf(state).map(row=>row.key===actor.key?actor:row)};
        targets=targets.map(row=>row.key===actor.key?actor:row);
      }
    }
    if(beforeDamage.casterBoosts.length){
      const failure=executeDirectEffectPlan(actor,targets,move,changes,patchFor,log,outcomes,beforeDamage.casterBoosts);
      if(failure)return fail(failure);
    }
    const persistentOpeningStats=beforeDamage.casterStats.filter(row=>!row.damageWindowOnly);
    if(persistentOpeningStats.length){
      const failure=applyMapBuff(actor,persistentOpeningStats,move,changes,patchFor,log,outcomes);
      if(failure)return fail(failure);
    }
    if(impact.support.length){
      if(!sharedCtRoll||canReceiveSharedCt&&sharedCtChoice==='landed'){
        const failure=executeDirectEffectPlan(actor,targets,move,changes,patchFor,log,outcomes,impact.support,action.statusOutcomes,state);
        if(failure)return {...fail(failure),...(reserved?{retry:true}:{})};
      }else if(canReceiveSharedCt&&sharedCtChoice==='resisted'){
        log.push(move.name+': shared CT Up did not trigger.');
      }else if(!canReceiveSharedCt){
        log.push(move.name+': no eligible unit can receive CT Up.');
      }
    }else for(const target of targets){
      if(battle.kind==='damage'){
        const rear=withDirectRear(actor,target,move);
        const outcome=action.hitOutcomes?.[target.key]??action.hitOutcome;
        const criticalContact=outcome!=='miss'&&(rear.critical||outcome==='critical'||Boolean(mapCriticalIndexes(outcome,actor,rear.move)?.size));
        const gatedOpening=mapScopedOpeningMove(state,actor,target,rear.move,action.statusOutcomes,false,'before',criticalContact);
        if(gatedOpening.error)return {...fail(gatedOpening.error),...(reserved?{retry:true}:{})};
        const attack=gatedOpening.move;
        const impactCurves=evaluateTargetCountEffects(attack,{targets:mapVerifiedTargetCount(state,actor,targets)});
        const opening=gatedOpening.rows.filter(row=>!row.damageWindowOnly);
        for(const name of gatedOpening.resisted)log.push(label(target)+' resisted '+name+' before damage.');
        const applyOnHitDebuffs=rows=>applyMapStatsWithResistance(
          state,actor,target,rows,'after',action.statusOutcomes,move,changes,patchFor,log,outcomes,gatedOpening.attackWeakening);
        if(opening.length){
          const failure=applyMapBuff(target,mapTimedAttackRows(opening,impactCurves),attack,changes,patchFor,log,outcomes);
          if(failure)return fail(failure);
        }
        const criticalIndexes=mapCriticalIndexes(outcome,actor,attack);
        if(criticalIndexes?.length===0||outcome==='critical'&&attack.hits>1)
          return {...fail('Choose the individual critical hits for this attack.'),...(reserved?{retry:true}:{})};
        const critical=outcome==='critical'||rear.critical||Boolean(criticalIndexes?.length);
        const hit=hitFor(state,actor,target,attack,criticalIndexes||outcome==='critical'?'hit':outcome);
        if(hit.error)return {...fail(label(target)+': '+hit.error),...(reserved?{retry:true}:{})};
        if(!hit.hit){
          const before=mapPreDamageRemovalsOnMiss(state,actor,{...target,status:changes.get(target.key)?.status??target.status},move);
          if(before?.error)return fail(before.error);
          if(before){
            patchFor(target.key,{status:before.status});
            if(before.blocked)log.push(label(target)+': '+mapDispelNote(before));
            for(const row of before.removed)log.push(label(target)+': '+row.label+' removed before the miss.');
          }
          outcomes.push({key:target.key,hit:false,damage:0,chance:hit.chance?.value??null,
            ...(before?{impact:{removed:before.removed.map(row=>({name:row.label,timing:'before'}))}}:{})});
          log.push(label(actor)+' uses '+move.name+' on '+label(target)+': miss ('+hit.reason+').');
          continue;
        }
        // A seal always needs contact. An early seal still runs before the
        // damage of a landed hit; unlike a named removal it never runs on a miss.
        applyMapSeals(target,beforeDamage.seals,move.name,changes,patchFor,log);
        if(!commandAlly(actor,target)&&!battle.evocation&&!battle.resourceDrain&&!activeAilment(actor.status?.toad)){
          for(const lane of Object.keys(grantedSealLabels)){
            const grant=actor.status?.['map-pre-contact-seal:'+lane];
            if(grant?.turns>0&&grant.sealTurns>0)
              applyMapSeals(target,[{lane,turns:grant.sealTurns}],grant.source,changes,patchFor,log);
          }
          const hasAerial=unit=>statReport(unit)?.moves?.some(candidate=>candidate.id==='SK_FF15_EC_ARNT_A_01');
          if(hasAerial(actor)||hasAerial(target)){
            const landedOnActor=(actor.mapIncomingContact??[]).includes(target.key);
            const landedOnTarget=(target.mapIncomingContact??[]).includes(actor.key);
            if(!battle.normal&&!landedOnActor&&!landedOnTarget)
              for(const lane of Object.keys(grantedSealLabels)){
                const grant=actor.status?.['map-first-contact-seal:'+lane];
                if(grant?.turns>0)
                  applyMapSeals(target,[{lane,turns:grant.sealTurns}],grant.source,changes,patchFor,log);
              }
            if(!landedOnTarget)
              patchFor(target.key,{mapIncomingContact:[...(target.mapIncomingContact??[]),actor.key]});
          }
        }
        if(battle.resourceDrain){
          const pool=battle.resourceDrain,labelPool=pool.toUpperCase();
          const drained=neutralResourceDrain(state,actor,target,move,critical,paidAp);
          if(drained.error)return fail(drained.error);
          patchFor(target.key,{[pool]:target[pool]-drained.loss});
          if(battle.restoresResource!==false)patchFor(actor.key,{[pool]:drained.paid+drained.gain});
          const ctLost=battle.onHitCurrentCtReduction&&finite(target.ct)&&target.ct>=0?
            Math.floor(target.ct*battle.onHitCurrentCtReduction/100):0;
          if(ctLost){patchFor(target.key,{ct:target.ct-ctLost});log.push(move.name+': '+label(target)+' lost '+ctLost+' CT.');}
          outcomes.push({key:target.key,hit:true,resource:pool,[pool+'Lost']:drained.loss,[pool+'Restored']:drained.gain,
            ...(ctLost?{ctLost}:{}),...(critical?{critical:true}:{})});
          if(battle.apAcquiredDebuff){
            const failure=applyOnHitDebuffs([battle.apAcquiredDebuff]);
            if(failure)return {...fail(failure),...(reserved?{retry:true}:{})};
          }
          log.push(move.name+': '+label(target)+' loses '+drained.loss+' '+labelPool+(battle.restoresResource===false?'.':'; '+label(actor)+' restores '+drained.gain+' '+labelPool+'.'));
          continue;
        }
        const normal=critical?damageOne(state,actor,target,attack,targets):null;
        if(normal?.error)return fail(normal.error);
        const damage=damageOne(state,actor,target,attack,targets,criticalIndexes??critical,sequenceReactions);
        if(damage.error)return {...fail(damage.error),...(critical&&reserved?{retry:true}:{})};
        hitOccurred=true;
        if(damage.patch.hp>0&&!commandAlly(actor,target)&&
          actor.status?.['map-granted-remove:after:when-damaged']?.turns>0&&!mapOperationSealed(actor,'when-damaged'))
          pendingDamageRemovals.add(target.key);
        if(!commandAlly(actor,target)&&(!damage.patch.hp||damage.survival==='reraise'))enemyKOs++;
        // Damage Limit applies to each hit before drain. The defender's
        // remaining HP is not a second cap on the damage used for recovery.
        if(hpAbsorb&&target.key!==actor.key)
          drainBasis+=damage.hits.reduce((sum,hit)=>sum+Math.max(0,hit),0);
        hitAngle=facing(actor,target);
        const preparedStatus=changes.get(target.key)?.status;
        if(preparedStatus&&damage.patch.status){
          const impact=damage.patch.status, merged={...preparedStatus}, prior=target.status??{};
          for(const key of new Set([...Object.keys(prior),...Object.keys(impact)])){
            if(!Object.hasOwn(impact,key))delete merged[key];
            else if(impact[key]!==prior[key])merged[key]=impact[key];
          }
          damage.patch.status=merged;
        }
        patchFor(target.key,damage.patch);
        const resourceHit=impact.damage?.resourceHit;
        let resourceOutcome=null;
        if(resourceHit){
          const value=changes.get(target.key)?.[resourceHit.pool]??target[resourceHit.pool];
          if(!nonnegative(value))return fail('The target needs a known '+resourceHit.pool.toUpperCase()+' amount.');
          const loss=Math.min(value,resourceHit.amount);
          patchFor(target.key,{[resourceHit.pool]:value-loss});
          resourceOutcome={[resourceHit.pool+'Lost']:loss};
          log.push(move.name+': '+label(target)+' loses '+loss+' '+resourceHit.pool.toUpperCase()+'.');
        }
        if(damage.patch.hp>0){
          applyMapSeals(target,afterHit.seals,move.name,changes,patchFor,log);
          if(!commandAlly(actor,target)&&!battle.evocation&&!battle.resourceDrain&&!activeAilment(actor.status?.toad)){
            const grants=new Map();
            for(const lane of Object.keys(grantedSealLabels)){
              const grant=actor.status?.['map-on-hit-seal:'+lane];
              if(grant?.turns>0&&grant.sealTurns>0)grants.set(lane,{lane,turns:grant.sealTurns,source:grant.source});
            }
            for(const [key,grant] of Object.entries(actor.status??{})){
              if(key.startsWith('map-linked-contact-seal:')&&grant?.requiresStatus&&mapLinkedGate(actor,grant.requiresStatus)&&
                grant.sealTurns>(grants.get(grant.lane)?.turns??0))
                grants.set(grant.lane,{lane:grant.lane,turns:grant.sealTurns,source:grant.source});
            }
            for(const aura of activeMapAuras(state,actor)){
              const seal=aura.contactSeal;
              if(seal&&seal.turns>(grants.get(seal.lane)?.turns??0))grants.set(seal.lane,{...seal,source:aura.source});
            }
            for(const grant of grants.values())applyMapSeals(target,[grant],grant.source,changes,patchFor,log);
          }
        }
        if(damage.patch.hp>0&&!damage.survival){
          // These rows share the original source-keyed landing decision with
          // any other row from the same record, but their state is applied first.
          const weakeningDown=(afterHit.affectedStats??[]).filter(row=>mapWeakeningDownRow(row)&&(!row.criticalOnly||critical));
          const failure=applyOnHitDebuffs(weakeningDown);
          if(failure)return {...fail(failure),...(reserved?{retry:true}:{})};
        }
        if(damage.patch.hp>0&&!damage.survival&&!commandAlly(actor,target)&&!activeAilment(actor.status?.toad)){
          const grants=mapGrantedStatDebuffs(actor,move,target).filter(row=>!row.criticalOnly||critical);
          const failure=applyOnHitDebuffs(grants);
          if(failure)return {...fail(failure),...(reserved?{retry:true}:{})};
        }
        if(damage.patch.hp>0&&!damage.survival&&!battle.evocation&&!battle.resourceDrain&&
          !commandAlly(actor,target)&&!activeAilment(actor.status?.toad)){
          const grants=Object.entries(actor.status??{}).flatMap(([key,g])=>
            key.startsWith('map-granted-resource-loss:')&&g.turns>0?[g]:[]);
          const pools=new Set(grants.map(g=>g.resource));
          if(pools.size!==grants.length)return fail('Overlapping bestowed losses for the same resource are not verified.');
          for(const g of grants){
            const pool=g.resource==='ap-flat'?'ap':'ct',current=changes.get(target.key)?.[pool]??target[pool];
            if(!finite(current)||current<0)return fail('The target needs a known '+pool.toUpperCase()+' amount.');
            const loss=g.resource==='ap-flat'?Math.min(current,g.amount):Math.floor(current*g.amount/100);
            patchFor(target.key,{[pool]:current-loss});
            log.push(g.source+': '+label(target)+' loses '+loss+' '+pool.toUpperCase()+'.');
          }
        }
        if(battle.onHitCurrentCtReduction&&damage.patch.hp>0&&!damage.survival&&finite(target.ct)&&target.ct>=0){
          const current=changes.get(target.key)?.ct??target.ct;
          const loss=Math.floor(current*battle.onHitCurrentCtReduction/100);
          patchFor(target.key,{ct:current-loss});
          log.push(move.name+': '+label(target)+' lost '+loss+' CT.');
        }
        const grantedPrevention=damage.patch.hp>0&&!damage.survival&&!commandAlly(actor,target)&&!battle.evocation&&
          !battle.resourceDrain&&!activeAilment(actor.status?.toad)?Object.entries(actor.status??{}).flatMap(([key,grant])=>
          key.startsWith('map-granted-prevention:')&&grant.turns>0?grant.effects??[]:[]):[];
        const preventions=[...(battle.postHitPreventions??[]).map(step=>step.effect),...grantedPrevention];
        if(preventions.length&&damage.patch.hp>0&&!damage.survival){
          const failure=applyMapBuff(target,preventions,move,changes,patchFor,log,outcomes);
          if(failure)return {...fail(failure),...(reserved?{retry:true}:{})};
        }
        if(impact.ailments.length&&damage.patch.hp>0&&!damage.survival){
          const plan=impact.ailments.filter(step=>!step.ailment.criticalOnly||critical);
          const failure=executeDirectEffectPlan(actor,[target],move,changes,patchFor,log,outcomes,plan,action.statusOutcomes,state,targets,'after');
          if(failure)return {...fail(failure),...(reserved?{retry:true}:{})};
        }else if(battle.manualStatus&&damage.patch.hp>0&&!damage.survival){
          const ailment=battle.manualStatus,{name,key,turns}=ailment;
          const choice=action.statusOutcomes?.[target.key];
          const current={...target,...changes.get(target.key)};
          const forecast=previewStatusChances(actor,current,move,state,targets).find(row=>row.name===name);
          if(!forecast)return fail('The '+name+' source could not be verified.');
          if(forecast.chance!==0&&!['landed','resisted'].includes(choice))
            return {...fail('Choose whether '+name+' lands on '+label(target)+'.'),...(reserved?{retry:true}:{})};
          if(choice==='landed'){
            if(forecast.chance===0)return fail(name+' has no chance to land on '+label(target)+'.');
            const block=manualAilmentBlock(state,current,ailment);
            if(block)return fail(block);
            const status=changes.get(target.key)?.status??damage.patch.status??target.status??{};
            patchFor(target.key,{status:withAppliedMapStatus(status,key,{turns,source:move.name,...(key==='poison'?{potency:ailment.potency}:{})})});
            log.push(label(target)+' is '+({disable:'Disabled',immobilize:'Immobilized',slow:'Slowed',poison:'Poisoned',stun:'Stunned',confusion:'Confused'})[key]+' for '+turns+' turns.'+
              (key==='slow'?' CT fills half as fast.':key==='poison'?' Takes '+ailment.potency+'% Max HP damage at turn end.':key==='stun'?' Skips the next turn.':''));
          }else log.push(label(target)+' resisted '+name+'.');
        }
        const attritional=actor.status?.['map-on-hit-ap-loss:BUFF_LW_MHA_S_2_T_EN'];
        if(damage.damagingInstance&&attritional?.turns>0&&attritional.amount===20&&!battle.evocation&&!battle.resourceDrain&&
          !commandAlly(actor,target)&&!activeAilment(actor.status?.toad)){
          const available=changes.get(target.key)?.ap??target.ap;
          if(!nonnegative(available))return fail('The target needs a known AP amount.');
          const removed=Math.min(available,attritional.amount);
          if(removed){
            patchFor(target.key,{ap:available-removed});
            log.push(attritional.source+': '+label(target)+' loses '+removed+' AP.');
          }
        }
        // Charge-based barriers, counters and Hate observe one attack
        // instance regardless of the number of its numerical damage packets.
        if(targets.length===1&&!battle.evocation&&!battle.resourceDrain&&
          damage.damagingInstance&&actor.key!==target.key){
          for(const [unit,receiving] of [[actor,false],[target,true]]){
            const current={...unit,...changes.get(unit.key)};
            if(!Number.isSafeInteger(current.battleHate))continue;
            const hate=mapCurrentHate(current);
            const next=receiving&&hate>0?Math.max(0,hate-2):!receiving&&hate<0?Math.min(0,hate+2):hate;
            if(next!==hate)patchFor(unit.key,{battleHate:next-mapHideFlowerOffset(current)});
          }
        }
        if(damage.spikeReturn>0&&actor.key!==target.key)
          spikeReturns.push({owner:target.key,attackerKey:actor.key,amount:damage.spikeReturn});
        outcomes.push({key:target.key,hit:true,damage:damage.damage,...resourceOutcome,...(critical?{critical:true}:{}),...(criticalIndexes?{criticalHits:criticalIndexes.map(i=>i+1)}:{}),hits:damage.hits,survival:damage.survival,endingHp:damage.patch.hp,impact:damage.impact,chance:hit.chance?.value??null});
        log.push(label(actor)+' uses '+move.name+' on '+label(target)+': '+damage.damage+(critical?' critical damage (':' noncritical damage (')+hit.reason+').'+
          (!damage.patch.hp?' KO.':'')+(damage.warns.length?' '+damage.warns.join(' '):''));
        // A landed critical opens the primary resource trigger even if an HP
        // barrier absorbs its entire damage. Rolls and grants remain per action.
        if(critical&&(criticalIndexes?criticalIndexes.length>0:attack.hits===1)&&move.source?.kind!=='esper'&&
          !commandAlly(actor,target)&&!activeAilment(actor.status?.toad))mainAttackCrit=true;
        if(afterHit.chainRetention.length&&damage.patch.hp>0&&!damage.survival){
          const current=changes.get(target.key), status={...(current?.status??target.status)};
          for(const step of afterHit.chainRetention){
            const key='map-keep-chain:'+step.track;
            status[key]={turns:Math.max(status[key]?.turns??0,step.turns),source:move.name};
            log.push(label(target)+' keeps its '+(step.track==='element'?'Element':'Type')+' Chain through its next '+step.turns+(step.turns===1?' turn.':' turns.'));
          }
          patchFor(target.key,{status});
        }
        if(afterHit.statusLinked.length&&damage.patch.hp>0&&!damage.survival){
          const failure=executeDirectEffectPlan(actor,[target],move,changes,patchFor,log,outcomes,afterHit.statusLinked,action.statusOutcomes,state,targets,'after');
          if(failure)return {...fail(failure),...(reserved?{retry:true}:{})};
        }
        if(afterHit.affectedStats.length&&damage.patch.hp>0&&!damage.survival){
          const failure=applyOnHitDebuffs(mapTimedAttackRows(afterHit.affectedStats.filter(row=>!mapWeakeningDownRow(row)&&(!row.criticalOnly||critical)),impactCurves));
          if(failure)return {...fail(failure),...(reserved?{retry:true}:{})};
        }
      }else if(battle.kind==='revive'){
        const outcome=battle.reviveGuaranteed?'hit':action.hitOutcomes?.[target.key]??action.hitOutcome;
        if(!['hit','miss'].includes(outcome))return {...fail('Choose whether the revival succeeds.'),...(reserved?{retry:true}:{})};
        const onResolve=impact.revive?.onResolve??[];
        if(onResolve.length){
          if(onResolve.some(step=>step.holdActiveReraise)&&liveSurvival(actor.status?.reraise))
            return {...fail('Replacing active caster Reraise has not been verified.'),...(reserved?{retry:true}:{})};
          const failure=executeDirectEffectPlan(actor,[target],move,changes,patchFor,log,outcomes,onResolve,undefined,state);
          if(failure)return {...fail(failure),...(reserved?{retry:true}:{})};
        }
        if(outcome==='miss'){
          outcomes.push({key:target.key,revived:false});
          log.push(move.name+' failed to revive '+label(target)+'.');continue;
        }
        const revived=reviveForecast(actor,target,battle);
        if(revived.error)return fail(revived.error);
        patchFor(target.key,{hp:revived.hp,ct:0,status:mapStatusAfterKo(target.status),chains:{type:null,element:null}});
        outcomes.push({key:target.key,revived:true,healed:revived.hp});
        const follow=impact.revive?.onSuccess??[];
        if(follow.length){
          const failure=executeDirectEffectPlan(actor,[target],move,changes,patchFor,log,outcomes,follow,undefined,state);
          if(failure)return {...fail(failure),...(reserved?{retry:true}:{})};
        }
        log.push(move.name+' revived '+label(target)+' with '+revived.hp+' HP.');
      }else if(battle.kind==='heal'){
        const heal=healOne(actor,target,move);
        if(heal.error)return fail(heal.error);
        patchFor(target.key,{hp:heal.hp});
        outcomes.push({key:target.key,healed:heal.healed});
        log.push(label(actor)+' uses '+move.name+' on '+label(target)+': '+heal.healed+' HP recovered.'+
          (heal.notes.length?' '+heal.notes.join(' '):''));
        const effects=(battle.effects??[]).filter(effect=>effect.recipient!=='caster'||target.key===actor.key);
        const failure=applyMapStatsWithResistance(state,actor,target,effects,'resolve',action.statusOutcomes,move,changes,patchFor,log,outcomes);
        if(failure)return {...fail(failure),...(reserved?{retry:true}:{})};
      }else{
        const effects=battle.effects.filter(effect=>effect.recipient!=='caster'||target.key===actor.key);
        if(battle.holdSupportWeakening&&(effectiveReport(target,state)?.stats?.['debuff-weakening']??0)>0)
          return fail('Debuff Weakening for this combined support action is not verified.');
        const failure=applyMapStatsWithResistance(state,actor,target,effects,'resolve',action.statusOutcomes,move,changes,patchFor,log,outcomes);
        if(failure)return {...fail(failure),...(reserved?{retry:true}:{})};
      }
    }
    // Target outcomes are independent, but this trigger belongs to the
    // primary attack. Resolve each pool once before any follow-up or fresh grant.
    if(mainAttackCrit&&alive({...actor,...changes.get(actor.key)})){
      const statGrants=Object.entries(actor.status??{}).filter(([key,rule])=>key.startsWith('map-critical-stat:')&&rule.turns>0);
      for(const [,rule] of statGrants){
        const failure=applyMapBuff(actor,[rule.effect],{...move,name:rule.source},changes,patchFor,log,outcomes);
        if(failure)return fail(failure);
      }
      const held=Object.entries(actor.status??{}).filter(([key,rule])=>key.startsWith('map-critical-resource:')&&rule.turns>0);
      for(const pool of ['ap','ct']){
        const rule=held.reduce((best,[,candidate])=>
          candidate.pool===pool&&nonnegative(candidate.amount)&&candidate.amount>(best?.amount??0)?candidate:best,null);
        if(!rule)continue;
        const current={...actor,...changes.get(actor.key)};
        const maxAp=actor.maxAP??actor.maxAp??statReport(actor)?.stats?.ap;
        if(pool==='ap'&&(!nonnegative(maxAp)||!nonnegative(current.ap)||current.ap>maxAp)||
          pool==='ct'&&(!finite(current.ct)||current.ct<0))continue;
        const failure=executeDirectEffectPlan(actor,targets,{...move,name:rule.source},changes,patchFor,log,outcomes,
          [{...(pool==='ct'?{op:'raise-ct'}:{op:'restore-resource',pool}),amount:rule.amount,recipient:'caster',timing:'on-resolve'}]);
        if(failure)return fail(failure);
      }
    }
    const followUpFailure=resolveGrantedFollowUps(state,actor,move,targets,changes,patchFor,log,outcomes,action.statusOutcomes,sequenceReactions,spikeReturns);
    if(followUpFailure?.awaitingFollowUpDebuff)return {...fail(followUpFailure.error),
      awaitingFollowUpDebuff:followUpFailure.awaitingFollowUpDebuff,...(reserved?{retry:true}:{})};
    if(followUpFailure)return fail(followUpFailure);
    for(const [targetKey,parts] of sequenceReactions){
      const target=targets.find(unit=>unit.key===targetKey), current=changes.get(targetKey);
      if(!target||!current)continue;
      const patch={...current};
      const reactionFailure=mapApplyDamageSequenceReactions(target,patch,parts,log);
      if(reactionFailure)return fail(reactionFailure);
      patchFor(targetKey,patch);
    }
    for(const target of targets.filter(unit=>pendingDamageRemovals.has(unit.key))){
      const current={...target,...changes.get(target.key)};
      const after=removeMapBuffLayer(current.status??{},['when-damaged']);
      patchFor(target.key,{status:after});
      log.push(label(target)+': removed when-damaged reaction grants.');
    }
    if(battle.postEventPlan?.length){
      const failure=executeDirectEffectPlan(actor,targets,move,changes,patchFor,log,outcomes,battle.postEventPlan,{},state);
      if(failure)return fail(failure);
    }
    if(hpAbsorb&&hitOccurred&&!activeAilment((changes.get(actor.key)?.status??actor.status)?.curse)){
      const max=actor.maxHp??actor.maxHP??statReport(actor)?.stats?.hp;
      const current=changes.get(actor.key)?.hp??actor.hp;
      const recovered=finite(max)?Math.min(max-current,Math.floor(drainBasis*hpAbsorb/100)):0;
      if(recovered>0){patchFor(actor.key,{hp:current+recovered});log.push(move.name+': '+label(actor)+' absorbed '+recovered+' HP.');}
    }
    if(enemyKOs>0&&battle.koRecovery?.length){
      const steps=battle.koRecovery.map(row=>({...row,amount:row.perEnemy*Math.min(enemyKOs,row.maxEnemies)}));
      const failure=executeDirectEffectPlan(actor,targets,move,changes,patchFor,log,outcomes,steps);
      if(failure)return fail(failure);
    }
    if(battle.koCt&&enemyKOs>0&&finite(actor.ct)&&!mapCtUpBlocked(changes.get(actor.key)?.status??actor.status)&&!battle.koRecovery?.some(row=>row.op==='raise-ct')){
      const gain=Math.min(enemyKOs,battle.koCt.maxEnemies)*battle.koCt.perEnemy;
      patchFor(actor.key,{ct:(changes.get(actor.key)?.ct??actor.ct)+gain});
      log.push(move.name+': '+label(actor)+' gained '+gain+' CT from enemy KOs.');
    }
    if(battle.kind==='damage'&&battle.targetCountCasterCt){
      const amount=evaluateTargetCountEffects(move,{targets:targets.length}).find(row=>row.label==='Caster CT')?.value;
      const failure=executeDirectEffectPlan(actor,targets,move,changes,patchFor,log,outcomes,
        [{op:'raise-ct',recipient:'caster',timing:'on-resolve',amount}]);
      if(failure)return fail(failure);
    }
    if(battle.kind==='damage'&&battle.postHitCasterCt){
      // This fixed caster grant belongs to the resolved command, not to each hit.
      const failure=executeDirectEffectPlan(actor,targets,move,changes,patchFor,log,outcomes,[battle.postHitCasterCt]);
      if(failure)return fail(failure);
    }
    if(battle.kind==='damage'&&battle.casterResourcesOnResolve?.length){
      const failure=executeDirectEffectPlan(actor,targets,move,changes,patchFor,log,outcomes,battle.casterResourcesOnResolve);
      if(failure)return fail(failure);
    }
    if(battle.kind==='damage'&&battle.casterApAutoRestore){
      const failure=applyMapBuff(actor,[battle.casterApAutoRestore],move,changes,patchFor,log,outcomes);
      if(failure)return fail(failure);
    }
    if(battle.kind==='damage'&&battle.postHitBarrier){
      if(!hitOccurred&&!battle.casterBarrierOnResolve)log.push('No caster barrier applied on a complete miss: this interaction is unverified.');
      else if(mapBarrierLanes(changes.get(actor.key)?.status??actor.status)[battle.postHitBarrier.scope])log.push('The existing caster barrier was preserved: replacement is unverified.');
      else {
        const failure=executeDirectEffectPlan(actor,targets,move,changes,patchFor,log,outcomes,[battle.postHitBarrier]);
        if(failure)return fail(failure);
      }
    }
    if(battle.kind==='damage'&&battle.timedSelfPiercing?.length){
      const applied=hitOccurred?battle.timedSelfPiercing:battle.timedSelfPiercing.filter(row=>row.persistOnMiss);
      const failure=applyMapBuff(actor,applied,move,changes,patchFor,log,outcomes);
      if(failure)return fail(failure);
      if(applied.length<battle.timedSelfPiercing.length)log.push('A remaining caster penetration grant on a complete miss is unverified.');
    }
    if(!battle.effectsPlan?.length&&(battle.kind==='buff'||battle.kind==='heal')&&!targets.some(target=>target.key===actor.key)){
      const failure=applyMapBuff(actor,(battle.effects??[]).filter(effect=>effect.recipient==='caster'),move,changes,patchFor,log,outcomes);
      if(failure)return fail(failure);
    }
  }catch{return fail(reserved?'The calculator could not resolve this pending cast.':'The calculator could not resolve this move; no resources were spent.');}
  const gain=battle.evocation?null:nonnegative(action.manualApGain)?{amount:action.manualApGain,source:'manually entered'}:
    finite(battle.apGain)&&(hitOccurred||battle.apGainOnUse===true)?{amount:battle.apGain,source:'recorded effect'}:
    battle.normal&&hitOccurred?{amount:({front:8,side:14,back:20})[hitAngle]??8,
      source:hitAngle?'sandbox basic-attack '+hitAngle+' baseline':'sandbox assumes front attack for AP'}:
    battle.tp>0?{amount:finite(battle.baseTpAp)?battle.baseTpAp:Math.floor(battle.tp/2),source:'sandbox TP-to-AP baseline'}:null;
  if(gain?.amount>0&&gain.source!=='manually entered'&&mapApRecoveryBlocked(changes.get(actor.key)?.status??actor.status)){
    log.push(label(actor)+' gains no AP from the action while Frostbitten.');
  }else if(gain?.amount>0){
    const cap=actor.maxAP??actor.maxAp??statReport(actor)?.stats?.ap;
    if(finite(cap)&&finite(actor.ap)){
      const previous=changes.get(actor.key)?.ap??actor.ap;
      const acquired=activeStatLanes(actor).get('acquired-ap')?.down??0;
      const adjusted=gain.source.startsWith('sandbox')?Math.floor(gain.amount*Math.max(0,100+acquired)/100):gain.amount;
      const ap=Math.min(cap,previous+adjusted);
      patchFor(actor.key,{ap});
      log.push(label(actor)+' gains '+(ap-previous)+' AP ('+gain.source+').');
    }else log.push('AP gain not applied: current AP or AP cap is unknown.');
  }
  const gaugeBefore=state.evocation?.[actor.side];
  if(impact.gaugeRecovery){
    const reason=mapGaugeRecoveryReason(actor,battle,gaugeBefore);
    if(reason)return fail(reason);
  }
  const charge=impact.gaugeRecovery?Math.min(100,gaugeBefore+impact.gaugeRecovery.percent):null;
  if(charge!==null)log.push('Evocation Gauge: '+gaugeBefore+'% → '+charge+'% for this team.');
  if(battle.evocation)log.push('Evocation Gauge: 100% → 0% for this team.');
  for(const {owner,attackerKey,amount} of spikeReturns){
    const attacker={...unitsOf(state).find(unit=>unit.key===attackerKey),...changes.get(attackerKey)};
    // The verified plain packet is damage, not an additional attack. Hold
    // contested defenses/KO timing rather than silently choosing an order.
    if(amount>=attacker.hp||Object.keys(mapBarrierLanes(attacker.status??{})).length||
      attacker.status?.['map-spikes']){
      log.push('Spikes: return suppressed in this sandbox case; survival or overlapping protection is not verified.');
      continue;
    }
    patchFor(attackerKey,{hp:attacker.hp-amount});
    outcomes.push({key:attackerKey,source:owner,spikeReturn:true,damage:amount,endingHp:attacker.hp-amount});
    log.push('Spikes returned '+amount+' HP damage to '+label(attacker)+'.');
  }
  const swap=battle.swapPositions&&targets.length===1?{targetKey:targets[0].key}:null;
  if(swap&&(activeAilment(actor.status?.immobilize)||activeAilment(targets[0].status?.immobilize)))
    return fail('Transposition while Immobilized is not verified.');
  const forced=mapTargetMotion(state,actor,move,action,targets,outcomes);
  if(forced.error)return fail(forced.error);
  for(const row of forced.displacements){
    const unit=targets.find(target=>target.key===row.key);
    log.push(label(unit)+(row.kind==='pull'?' is drawn in':' is knocked back')+' to ('+row.x+', '+row.y+').');
  }
  // A serial child runs after the first action resolves, even if every
  // target evaded. Only use committed/provisional survivors and their final
  // panels; do not charge the parent costs again or require a primary hit.
  let sequenceCast=null;
  const serial=battle.sequence?.length===1&&battle.sequence[0].executable?battle.sequence[0]:null;
  if(serial?.plan.aim==='primary-impact-area'){
    const impact=outcomes.find(row=>row.hit===true&&!row.followUp&&targets.some(target=>target.key===row.key));
    const primary=targets.find(target=>target.key===impact?.key);
    const center=primary&&findTile(state,primary);
    const damage=Math.floor((impact?.damage??0)*serial.plan.confirmedPrimaryDamagePercent/100);
    const area=serial.targeting.area;
    if(damage>0&&center&&shapeValid(area,[1])){
      const unverified=[];
      for(const unit of unitsOf(state)){
        if(unit.key===primary.key)continue;
        const current={...unit,...changes.get(unit.key)};
        const panel=findTile(state,current);
        if(!alive(current)||!panel||!geometry(center,panel,area))continue;
        const hit=mapFixedSplash(current,damage);
        if(hit.error){unverified.push(label(unit)+' ('+hit.error+')');continue;}
        patchFor(unit.key,hit.patch);
        outcomes.push({key:unit.key,name:serial.name,additionalHit:true,hit:true,damage:hit.damage,
          endingHp:hit.patch.hp,survival:hit.survival});
        log.push(serial.name+' deals '+hit.damage+' damage to '+label(unit)+'.',...hit.notes);
      }
      if(unverified.length)log.push(serial.name+' not resolved against unverified protection: '+unverified.join(', ')+'.');
    }
  }else if(serial){
    const postUnits=unitsOf(state).map(unit=>{
      const displaced=forced.displacements.find(row=>row.key===unit.key);
      return {...unit,...changes.get(unit.key),...(displaced?{x:displaced.x,y:displaced.y,z:displaced.z}:{})};
    });
    const nextActor={...postUnits.find(unit=>unit.key===actor.key),commandSide:commandSide(actor)};
    if(!alive(nextActor))log.push(serial.name+' canceled because the caster was KO’d.');
    else {
      const origin=findTile(state,nextActor), plan=serial.plan;
      const childMove=mapSequenceChildMove(move,serial);
      const snapshot={...state,units:postUnits};
      let recipients;
      if(plan.aim==='self')recipients=[nextActor];
      else if(plan.aim==='caster-area'){
        recipients=origin?areaRecipients(snapshot,nextActor,childMove,origin):[];
      }else if(plan.aim==='tile'){
        const panels=origin?state.terrain.filter(tile=>!tile.blocked&&finite(tile.z)&&
          rangeGeometry(origin,tile,serial.targeting.range)).map(({x,y,z})=>({x,y,z})):[];
        const selected=panels.find(tile=>point(tile,action.sequenceTile));
        if(!selected&&panels.length)return {...fail('Choose a panel for '+serial.name+'.'),
          awaitingSequence:{name:serial.name,tiles:panels},...(reserved?{retry:true}:{})};
        recipients=selected?areaRecipients(snapshot,nextActor,childMove,selected):[];
      }else{
        const candidates=postUnits.filter(unit=>{
          const tile=findTile(state,unit);
          return alive(unit)&&(plan.allowSelf||unit.key!==actor.key)&&commandAlly(nextActor,unit)&&origin&&tile&&
            rangeGeometry(origin,tile,serial.targeting.range);
        });
        const target=candidates.find(unit=>unit.key===action.sequenceTargetKey);
        if(!target&&candidates.length)return {...fail('Choose a recipient for '+serial.name+'.'),
          awaitingSequence:{name:serial.name,targets:candidates.map(unit=>({key:unit.key,name:label(unit)}))},
          ...(reserved?{retry:true}:{})};
        recipients=target?[target]:[];
      }
      if(recipients.length&&plan.castSpeed){
        const targetKey=recipients[0].key;
        sequenceCast={sequence:true,moveId:move.id,name:serial.name,casterKey:actor.key,commandSide:commandSide(actor),action:{moveId:move.id,targetKey},
          castSpeed:plan.castSpeed,castTimeDelta:mapCastTimeDelta(nextActor,childMove)};
      }else if(recipients.length){
        const failure=executeDirectEffectPlan(nextActor,recipients,childMove,changes,patchFor,log,outcomes,plan.effects,{},state);
        if(failure)return fail(failure);
      }else log.push(serial.name+' has no units in its footprint.');
    }
  }
  const unsupported=getLoggedWarnings(move);
  if(state.rules?.hasUnmodeled===true)unsupported.push('unmodeled map rules');
  if(unsupported.length)log.push('Not simulated: '+unsupported.join(', ')+'.');
  return {used:true,changes:[...changes].map(([key,patch])=>({key,patch})),outcomes,log,unsupported,...(hpLoss.length?{hpLoss}:{}),...(sequenceCast?{sequenceCast}:{}),...(swap?{swap}:{}),
    ...(forced.displacements.length?{displacements:forced.displacements}:{}),
    refreshedStatuses:[...new Set(outcomes.filter(row=>row.key===actor.key).flatMap(row=>row.refreshedStatuses??[]))],
    ...(battle.evocation?{evocation:{side:actor.side,value:0}}:
      charge!==null?{evocationCharge:{side:actor.side,from:gaugeBefore,value:charge}}:{})};
}
