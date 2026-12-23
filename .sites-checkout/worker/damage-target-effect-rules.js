// Forecast only effects whose timing and applicability are known. No assumed
// status potency, revive HP, or protection defaults.
export const damageTargetEffectLabels = Object.freeze({
  barrier: 'Barrier', courage: 'Courage', reraise: 'Reraise', haste: 'Haste',
  protect: 'Protect', shell: 'Shell'
});

// High-impact on-hit categories with directly verified archive identifiers.
export const damageAttackSealTypes = Object.freeze({
  531:'barrierBreak', 538:'debuffs', 539:'dispel', 540:'courage', 541:'reraise',
  542:'protect', 543:'shell', 544:'haste', 553:'followUp', 557:'spikeBreak', 567:'hpAbsorption'
});
const onHitSealTargets = Object.freeze({
  barrierBreak:'Barrier Break', spikeBreak:'Spike Destruction', debuffs:'Debuffs',
  dispel:'Remove All Buffs', courage:'Remove Courage', reraise:'Remove Reraise',
  haste:'Remove Haste', protect:'Remove Protect', shell:'Remove Shell',
  followUp:'Follow-up', hpAbsorption:'HP Absorption'
});
const onHitDefenseTargets = Object.freeze({
  def:'DEF', mnd:'SPR', asl:'Slash Res', api:'Pierce Res', abl:'Strike Res',
  ash:'Missile Res', ama:'Magic Res', efi:'Fire Res', eic:'Ice Res', ewi:'Wind Res',
  eea:'Earth Res', eth:'Lightning Res', ewa:'Water Res', esh:'Light Res',
  eda:'Dark Res', uar:'Unit Attack Res', aar:'Area Attack Res'
});
export const damageAttackEffectChoices = Object.freeze({
  seal:onHitSealTargets,
  remove:Object.freeze({...damageTargetEffectLabels,dispel:'All Buffs','physical-boost':'Physical Damage Boost','magic-boost':'Magic Damage Boost'}),
  reduce:onHitDefenseTargets,
  crush:onHitDefenseTargets
});
const attackOperation = row => row?.operation ?? 'remove';
const attackRuleKey = row => [attackOperation(row),row.effect,row.timing,row.effect==='barrier'?(row.scope??'all'):''].join(':');
export function damageAttackEffectLabel(row) {
  const op=attackOperation(row),label=damageAttackEffectChoices[op]?.[row.effect];
  if(!label)return '';
  if(op==='seal')return 'Seal '+label;
  if(op==='remove'&&row.effect==='barrier')return row.scope==='physical'?'Break Physical Barrier':row.scope==='magical'?'Break Magic Barrier':'Barrier Break';
  if(op==='remove'&&row.effect==='dispel')return 'Dispel All Buffs';
  if(op==='reduce'||op==='crush')return (op==='reduce'?'Reduce ':'Crush ')+label+' ('+row.amount+(op==='reduce'?' pts':'% remains')+')';
  return 'Remove '+label;
}

// Do not stack simultaneous reductions to the same stat: report the strongest
// chosen effective value. A conditional rule never masks an unconditional one.
export function combineDamageAttackRules(...groups) {
  const unique=new Map();
  for(const rows of groups)for(const row of rows??[]){
    if(!row||!['before','after'].includes(row.timing)||!damageAttackEffectLabel(row))continue;
    const key=attackRuleKey(row),existing=unique.get(key);
    if(!existing||existing.conditional&&!row.conditional||
       Boolean(existing.conditional)===Boolean(row.conditional)&&
       ((attackOperation(row)==='crush'?row.amount<existing.amount:(row.amount??0)>(existing.amount??0))||(row.turns??0)>(existing.turns??0)))
      unique.set(key,row);
  }
  return [...unique.values()];
}
export function normalizeCustomDamageAttackEffect(row) {
  const operation=row?.operation;
  if(!Object.hasOwn(damageAttackEffectChoices,operation??'')||
     !Object.hasOwn(damageAttackEffectChoices[operation],row?.effect??'')||
     !['before','after'].includes(row.timing))return null;
  const normalized={operation,effect:row.effect,timing:row.timing,source:'Custom'};
  // Only numeric input is trusted from persisted custom rows.
  if(operation==='seal'){
    if(!Number.isInteger(row.turns)||row.turns<1||row.turns>20)return null;
    normalized.turns=row.turns;
  }
  if(operation==='remove'&&row.effect==='barrier')normalized.scope=scopeOf(row.scope);
  if(operation==='reduce'||operation==='crush'){
    if(!Number.isFinite(row.amount)||row.amount<(operation==='crush'?0:Number.MIN_VALUE)||row.amount>(operation==='crush'?100:1000))return null;
    normalized.amount=row.amount;
  }
  return normalized;
}

// The archive's type-509 links are verified directly in the December 6 archive Buff table:
// RTAL_M_3_2_EN (113 / before), LB_RTAL_3_EN (541 / after, 3 turns),
// KSHE_M_2_T_3_EN1 (95 / after) and EN2 (539, 544–546 / after, 3 turns).
// These commands can grant their effect to allies but don't prove they were cast.
const formationDamageGrantSources=Object.freeze({
  UN_LW_P_RTAL:[
    {id:'paired-intrepidity',name:'Paired Intrepidity',description:'Removes Courage before damage',rules:[{operation:'remove',effect:'courage',timing:'before'}]},
    {id:'undying-court',name:'Undying Court',description:'Seals Remove Reraise for 3 turns on hit',rules:[{operation:'seal',effect:'reraise',timing:'after',turns:3}]}
  ],
  UN_LW_P_KSHE:[
    {id:'twin-blessing',name:'Twin Blessing',description:'Removes Haste and seals Remove All Buffs for 3 turns on hit',rules:[
      {operation:'remove',effect:'haste',timing:'after'},{operation:'seal',effect:'dispel',timing:'after',turns:3}]}
  ]
});
export function formationDamageGrantChoices(attackers,currentAttacker,isFormation) {
  if(!isFormation||!currentAttacker)return [];
  const sources=new Map();
  for(const row of [...(attackers??[]),currentAttacker]){
    if(!row?.id||sources.has(row.id)||!Object.hasOwn(formationDamageGrantSources,row.id))continue;
    sources.set(row.id,row);
  }
  return [...sources].flatMap(([id,row])=>formationDamageGrantSources[id].map(grant=>({...grant,
    caster:row.name||id,rules:grant.rules.map(rule=>({...rule,source:grant.name}))})));
}

const scopes = new Set(['all', 'physical', 'magical']);
const statusKeys = Object.keys(damageTargetEffectLabels).filter(key => key !== 'barrier');
const buffDispelKeys = new Set(['haste', 'protect', 'shell']);
const scopeOf = scope => scopes.has(scope) ? scope : 'all';
const copies = state => ({...state, barrier: state.barrier ? {...state.barrier} : null});
const effectRow = (effect, extra = {}) => ({effect, label: damageTargetEffectLabels[effect], ...extra});

// Installation data uses a numeric percent and number of remaining hit charges.
// A zero-rate or spent barrier is inactive, not a protection buff to report.
export function normalizeDamageTargetBarrier(barrier) {
  if (!barrier || typeof barrier !== 'object') return null;
  const {reduction, hits, turns, capacity} = barrier;
  if(Number.isSafeInteger(capacity)&&capacity>0)return {capacity,scope:scopeOf(barrier.scope)};
  if (!Number.isFinite(reduction) || reduction <= 0 || reduction > 100 ||
      (turns==null?(!Number.isInteger(hits)||hits<1):(!Number.isInteger(turns)||turns<1))) return null;
  return {reduction,...(turns==null?{hits}:{turns}),scope:scopeOf(barrier.scope)};
}

function barrierMatchesHit(barrier, damageClass) {
  return barrier && (barrier.scope === 'all' || barrier.scope === damageClass);
}

// A magic barrier break also removes a shared physical/magic barrier.
// Keep physical-only break matching unchanged until its shared interaction is verified.
function barrierMatchesBreak(barrier, breakScope) {
  return barrier && (scopeOf(breakScope) === 'all' || barrier.scope === breakScope ||
    (breakScope === 'magical' && barrier.scope === 'all'));
}

/**
 * active: {barrier:{reduction,hits,scope?}, courage,reraise,haste,protect,shell}
 * removals: game-verified {effect,timing:'before'|'after',scope?,conditional?}.
 * options.damageClass: 'physical'|'magical' for scoped barriers.
 * options.hitCount: projected successful hits; omit to leave charges unspent.
 * options.dispelEffects: explicitly known extra ordinary buffs eligible for removal.
 * Snapshots are fresh objects. beforeHit represents defenses during damage;
 * afterHit accounts for projected charges used and post-damage removals.
 */
export function resolveDamageTargetEffects(active = {}, removals = [], options = {}) {
  const state = {barrier: normalizeDamageTargetBarrier(active.barrier)};
  for (const key of statusKeys) state[key] = active[key] === true;
  const removed = [], applied = [], consumed = [], sealed = [], blocked = [];
  let dispelGuard=Number.isInteger(active.dispelGuard)&&active.dispelGuard>0?active.dispelGuard:0;
  // Haste is explicitly named as dispellable by the game's publisher:
  // https://players.wotvffbe.com/6897/. Do not infer that Protect, Shell,
  // Courage, Reraise, or barriers are removed by the generic effect.
  const dispellable = new Set(['haste', ...(options.dispelEffects ?? []).filter(key => buffDispelKeys.has(key))]);
  const applyRemovals = timing => {
    for (const rule of removals) {
      if (!rule || rule.timing !== timing || rule.conditional) continue;
      const operation=attackOperation(rule);
      if(operation==='seal'){
        if(onHitSealTargets[rule.effect])sealed.push({effect:rule.effect,label:onHitSealTargets[rule.effect],timing,
          turns:rule.turns??null,source:rule.source??null});
        continue;
      }
      if(operation!=='remove')continue;
      const source = rule.effect;
      if(source==='dispel'&&dispelGuard>0){
        blocked.push({effect:'dispel',timing,left:--dispelGuard});
        continue;
      }
      const keys = source === 'dispel' ? [...dispellable] : [source];
      for (const key of keys) {
        if (!Object.hasOwn(state, key) || !state[key]) continue;
        if (key === 'barrier' && !barrierMatchesBreak(state.barrier, rule.scope)) continue;
        state[key] = key === 'barrier' ? null : false;
        removed.push(effectRow(key, {timing, source}));
      }
    }
  };
  applyRemovals('before');
  const beforeHit = copies(state);
  const hitCount = Number.isInteger(options.hitCount) ? Math.max(0, options.hitCount) : 0;
  if (barrierMatchesHit(state.barrier, options.damageClass) && hitCount > 0 && !state.barrier.capacity) {
    const hits = state.barrier.turns>0?hitCount:Math.min(state.barrier.hits,hitCount);
    applied.push(effectRow('barrier', {reduction: state.barrier.reduction, hits, scope: state.barrier.scope}));
    if(state.barrier.turns==null)state.barrier = state.barrier.hits > hits ? {...state.barrier, hits: state.barrier.hits - hits} : null;
    if (!state.barrier) consumed.push(effectRow('barrier', {hits}));
  }
  applyRemovals('after');
  const afterHit = copies(state);
  const retained = Object.keys(damageTargetEffectLabels).filter(key => state[key])
    .map(key => effectRow(key, key === 'barrier' ? {...state.barrier} : {}));
  if(active.dispelGuard>0)afterHit.dispelGuard=dispelGuard;
  return {beforeHit, afterHit, removed, retained, applied, consumed, sealed, blocked};
}

/** Reduce a nonnegative hit amount when the barrier covers this zero-based hit. */
export function applyDamageTargetBarrier(damage, barrier, hitIndex, damageClass) {
  const normalized = normalizeDamageTargetBarrier(barrier);
  if (!Number.isInteger(hitIndex) || hitIndex < 0 ||
      !barrierMatchesHit(normalized, damageClass) || (normalized.turns==null&&!normalized.capacity&&hitIndex>=normalized.hits)) return damage;
  if(normalized.capacity)return Math.max(0,damage-normalized.capacity);
  return Math.floor(damage * (100 - normalized.reduction) / 100);
}


// Mixed damage checks each scope on each hit. A shared barrier has priority;
// otherwise choose the lower actual damage, not the higher reduction rate
// (integer damage can tie), and spend both active typed charges.
export function resolveMixedDamageBarrierHit(damage, active = {}, spendCharges = true) {
  if (!Number.isSafeInteger(damage) || damage < 0) throw new RangeError('Mixed barrier damage must be a nonnegative integer.');
  const left = {};
  for (const scope of ['all','physical','magical']) {
    const barrier = normalizeDamageTargetBarrier(active[scope]);
    if (barrier && barrier.scope === scope) left[scope] = barrier;
  }
  const after = {...left}, used = left.all ? ['all'] : ['physical','magical'].filter(scope => left[scope]);
  let selected = null, result = damage;
  for (const scope of used) {
    const value = applyDamageTargetBarrier(damage, left[scope], 0, scope);
    if (!selected || value <= result) { selected = scope; result = value; }
    if(left[scope].capacity){
      const remaining=left[scope].capacity-(damage-value);
      if(remaining>0)after[scope]={...left[scope],capacity:remaining};
      else delete after[scope];
      continue;
    }
    if(left[scope].turns>0||!spendCharges)continue;
    if (left[scope].hits > 1) after[scope] = {...left[scope], hits:left[scope].hits-1};
    else delete after[scope];
  }
  return {damage:result, selected, spent:used, after};
}
