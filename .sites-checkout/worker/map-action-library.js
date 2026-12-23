// Compile one entry per equipped action variant. The battle descriptor remains
// compatible with older reports; the grouped entry is the dispatch contract.
const mapActionLibraryCache=new WeakMap();
const mapGroupList=(value)=>Array.isArray(value)?value:[];
function mapActionEntry(move){
  if(!move||typeof move!=='object')return null;
  const cached=mapActionLibraryCache.get(move);
  if(cached)return cached;
  const b=move.battle??{};
  const phases={
    payment:{ap:b.ap,tp:b.tp,hpPercent:b.hpCostPercent,uses:b.uses,unlimited:b.unlimited??b.normal},
    targeting:{side:b.targetSide,affectedSide:b.affectedSide,geometry:move.targeting,recipientCondition:b.recipientCondition,
      multiTargetVerified:b.multiTargetVerified,requiresLineCheck:b.requiresLineCheck,throughTarget:b.throughTarget,selectedLineEnd:b.selectedLineEnd,
      landing:b.landingSupport,approach:b.approachAttack,forced:b.targetMotion},
    cast:{kind:b.cast,speed:b.castSpeed,followLockedUnits:b.followLockedUnits},
    beforeDamage:{
      casterCleanse:mapGroupList(b.casterCleanses).filter(row=>row.timing==='before-resolution'),
      casterBoosts:mapGroupList(b.preDamageBoosts),
      casterStats:[...mapGroupList(b.preDamageCasterAccuracy),...mapGroupList(b.preDamageCasterStats)],
      affectedStats:mapGroupList(b.preHitElementDebuffs),seals:mapGroupList(b.directSeals).filter(row=>row.phase==='before')
    },
    impact:{
      support:mapGroupList(b.effectsPlan),sharedCtRoll:b.sharedCtRoll,buffs:mapGroupList(b.effects),
      gaugeRecovery:b.gaugeRecovery==null?null:{percent:b.gaugeRecovery,sourceId:b.gaugeRecoverySource},
      ...(b.kind==='revive'?{revive:{hpPercent:b.reviveHpPercent,baseRate:b.reviveBaseRate,
        guaranteed:b.reviveGuaranteed===true,sourceId:b.reviveSourceId,onSuccess:mapGroupList(b.onRevivePlan),onResolve:mapGroupList(b.onReviveResolvePlan)}}:{}),
      damage:b.kind==='damage'?{
        mode:move.mode,element:move.element,attackType:move.attackType,modifier:move.modifier,size:move.size,hits:move.hits,
        baseStat:move.baseStat,weights:move.weights,hitRate:move.hitRate,guaranteedHit:move.guaranteedHit,manualCritical:b.manualCritical,
        resourceDrain:b.resourceDrain,formulaResourceDamage:b.formulaResourceDamage,resourceHit:b.resourceHit
      }:null,
      criticalRemovals:mapGroupList(b.criticalRemovalRules),typedRemovals:mapGroupList(b.typedAttackRemovals),
      ailments:mapGroupList(b.impactAilments).map(ailment=>({op:'apply-ailment',recipient:'affected',timing:'on-resolve',ailment,linked:[]})),
      legacyAilment:b.manualStatus,onHitCtReduction:b.onHitCurrentCtReduction,statusSources:mapGroupList(move.statuses)
    },
    afterHit:{seals:mapGroupList(b.directSeals).filter(row=>row.phase==='after'),chainRetention:mapGroupList(b.chainRetention),effectCurves:mapGroupList(move.targetCountEffects).filter(row=>row.timing===2),statusLinked:mapGroupList(b.postHitStatusLinked),affectedStats:mapGroupList(b.postHitPowerDebuffs)},
    afterAction:{events:mapGroupList(b.postEventPlan),resources:mapGroupList(b.casterResourcesOnResolve),
      koRecovery:mapGroupList(b.koRecovery),koCt:b.koCt,followUpDrain:b.hpDrainPercent,
      ct:b.postHitCasterCt,targetCountCt:b.targetCountCasterCt,
      apAutoRestore:b.casterApAutoRestore,barrier:b.postHitBarrier,timedSelfPiercing:mapGroupList(b.timedSelfPiercing)},
    sequence:mapGroupList(b.sequence)
  };
  const entry={id:move.id,name:move.name,kind:b.kind,phases,
    blocked:b.unsupported??(b.previewOnly?'Forecast only':null),
    missing:mapGroupList(b.unmodeledEffects),components:mapGroupList(move.components)};
  mapActionLibraryCache.set(move,entry);
  return entry;
}
// Internal audit export: proc chances, scope and data are preserved; no
// derived outcomes are claimed from the presence of a plan.
export {mapActionEntry};
