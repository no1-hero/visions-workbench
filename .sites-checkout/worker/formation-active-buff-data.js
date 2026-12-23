// Archive-native temporary effects. Selection means "this effect is active",
// not that an attack, chance, activation condition or route has been simulated.
const formationActiveStatCore={1:'hp',2:'mp',3:'ap',21:'atk',22:'def',23:'mag',24:'mnd',25:'dex',26:'spd',27:'luk',
  28:'mov',29:'jmp',155:'hit',156:'avd',158:'crt',159:'crta',152:'range',192:'brv',193:'fai',312:'dmax'};
const formationPercentBasic=new Set([1,2,3,21,22,23,24,25,26,27]);
const formationActiveCombatStat=(type,calc)=>permanentCombatKey(type,calc)
  ||(calc===1&&{310:'uar',311:'aar'}[type])||(calc===3&&permanentResistanceFields[type])
  ||(calc===1&&permanentAttackModifiers[type]?.[0])||(calc===3&&permanentAilments[type]?.[0]);
const formationActiveKey=(type,calc)=>formationActiveStatCore[type]||formationActiveCombatStat(type,calc)||'effect-'+type+'-'+calc;
const formationActiveBuffIsStanding=row=>!row.attackOnly&&(!row.context||row.context==='Before damage'&&Boolean(row.duration));
const formationActiveTurnText=turns=>turns?turns+' '+(turns===1?'turn':'turns'):'';
function formationActiveEffectContext(record,row,attackOnly,beforeDamage){
  const context=[];
  if(attackOnly)context.push('Before damage · This attack only');
  else if(beforeDamage)context.push('Before damage');
  if(record.conditions||row.conditions?.length||row.tags?.length||(!beforeDamage&&row.timing!==2))context.push('Conditional or triggered');
  const rate=record.data.rate;
  if(Number.isFinite(rate)&&rate>0&&rate<100)context.push(rate+'% base chance');
  return context.join(' · ');
}
function formationActiveEffectRows(effect,id,{beforeOwnAttack=false,skills,effects,links,description=''}={}){
  const stats=[],notes=[];
  for(const row of sourceEffectFields(effect)){
    const {type,calc,value,turns,linkedId}=row;
    // Attacks can change the caster's own stats before damage without
    // granting a multi-turn buff (e.g. Stag Impact's Strike penetration).
    // Accept known, direct positive stat changes, not removal/CT/status flags.
    const beforeDamage=beforeOwnAttack&&row.timing===1;
    const attackOnly=beforeDamage&&!effect.data.turn&&!linkedId&&Number.isFinite(value)&&value>0
      &&[1,2,3].includes(calc)&&type!==4&&Boolean(spellEffectName(type,calc));
    const details=formationActiveEffectContext(effect,row,attackOnly,beforeDamage);
    // Heals, dispels and CT changes are actions, not buffs that remain active.
    if((!turns&&!attackOnly&&calc!==30&&!linkedId)||[4,103,112].includes(type)||[31,32].includes(calc)||archiveResourceRecovery(row)
      ||(calc===11&&type>=1&&type<=3))continue;
    if(!turns&&calc===30&&(effect.data.turn!==9999&&!effect.data.scnt&&!effect.data.ecnt&&!linkedId))continue;
    const note=(linkedId&&playerTriggeredEffect(row,skills,effects,links,description))||recordSpellEffect(row,id,links)?.text;
    const label=spellEffectName(type,calc);
    const knownStatus=spellStatusNames[type];
    if([105,106].includes(type)&&Number.isFinite(value)&&value){
      notes.push(knownStatus+' · '+value+'% damage reduction'+(turns?' · '+formationActiveTurnText(turns):'')+(details?' · '+details:''));
      continue;
    }
    if(!linkedId&&!knownStatus&&Number.isFinite(value)&&value&&label&&[1,2,3,30].includes(calc)
      &&(calc!==30||spellPercent.has(type))){
      const key=formationActiveKey(type,calc);
      const basis=archiveBraveFaithPoints(type,calc)?'flat':calc===2&&formationPercentBasic.has(type)?'base-percent':
        calc===1&&(key===formationActiveStatCore[type]||key===formationActiveCombatStat(type,calc))&&!spellPercent.has(type)
          ||calc===3&&Boolean(formationActiveCombatStat(type,calc))?'flat':'effect-parameter';
      const unit=!archiveBraveFaithPoints(type,calc)&&(calc===2||calc===3||spellPercent.has(type))?'%':'flat';
      const stackRule=[310,311].includes(type)&&calc===1&&turns&&!details&&!attackOnly?'strongest-ordinary':null;
      stats.push({key,label,...(stackRule?{stackRule}:{}),amount:type===316?-Math.abs(value):value,unit,basis,duration:turns,context:details,...(attackOnly?{attackOnly:true}:{})});
      continue;
    }
    const fallback=!linkedId&&(knownStatus||label);
    const labelText=note||fallback&&fallback+(turns?' · '+formationActiveTurnText(turns):'');
    notes.push(labelText?(labelText+(!linkedId&&details?' · '+details:linkedId&&turns?' · Granted for '+formationActiveTurnText(turns):'')):'An additional effect is not included in these stats.');
  }
  return {stats,notes};
}
function formationActiveBuffCatalog(skills,effects,units,links){
  const merged=new Map(), sourceUnits=new Map(), sourceUnitIds=new Map(), sourceJobs=new Map(), mainUnits=new Map();
  if(units)for(const unit of Object.values(units)){
    if(!unit.name||unit.name===unit.id||unit.id.includes('_E_'))continue;
    // Use the same resolved records as Formation's main-job ability report.
    // Job indices alone also include supports, reactions, and older upgrades.
    const lineage=unit.formationAbilityIds;
    const ownActives=new Set([...(lineage?.mainActives||[]),lineage?.limit].filter(Boolean));
    for(const rawId of ownActives){
      const id=unit.resolvedAbilityIds?.[rawId]||rawId;
      if(!mainUnits.has(id))mainUnits.set(id,new Set());
      mainUnits.get(id).add(unit.id);
    }
    for(const rawId of new Set([...(unit.abilityIds||[]),...ownActives])){
      for(const id of new Set([rawId,unit.resolvedAbilityIds?.[rawId]].filter(Boolean))){
        if(!sourceUnits.has(id))sourceUnits.set(id,new Set());
        sourceUnits.get(id).add(unit.name);
        if(!sourceUnitIds.has(id))sourceUnitIds.set(id,new Set());
        sourceUnitIds.get(id).add(unit.id);
        const index=unit.abilityJobIndices?.[rawId];
        const job=unit.jobs?.[index-1];
        if(Number.isInteger(index)&&job?.id&&job.name){
          if(!sourceJobs.has(id))sourceJobs.set(id,new Map());
          sourceJobs.get(id).set(unit.id+':'+job.id,{unit:unit.id,id:job.id,name:job.name,index});
        }
      }
    }
  }
  for(const skill of Object.values(skills)){
    const id=skill.id, d=skill.data;
    if(!id||![1,2,7].includes(d?.type))continue;
    const name=playerArchiveName((typeof abilityNames!=='undefined'&&abilityNames[id])||skill.name);
    const source=[...(sourceUnits.get(id)||[])].sort().join(', ');
    const ownerIds=[...(sourceUnitIds.get(id)||[])], jobs=[...(sourceJobs.get(id)?.values()||[])], mainUnitIds=[...(mainUnits.get(id)||[])];
    const groups=[];
    if(d.target===0)groups.push(['Self',[...new Set([...(skill.effectIds?.target||[]),...(skill.effectIds?.self||[])])]]);
    else{
      if([2,10].includes(d.target))groups.push([d.target===2&&d.selfsel===0?'Another ally':'Affected allies',skill.effectIds?.target||[]]);
      groups.push(['Self',skill.effectIds?.self||[]]);
    }
    for(const [scope,group] of groups){
      const stats=[],notes=[];
      for(const effectId of new Set(group)){
        const result=formationActiveEffectRows(effects[effectId],effectId,{
          skills,effects,links,description:skill.description,
          beforeOwnAttack:scope==='Self'&&[2,3].includes(d.eff_type)&&(skill.effectIds?.self||[]).includes(effectId)
        });
        stats.push(...result.stats);
        notes.push(...result.notes);
      }
      const distinctStats=[...new Map(stats.map(s=>[JSON.stringify(s),s])).values()];
      const distinctNotes=[...new Set(notes)];
      if(!distinctStats.length&&!distinctNotes.length)continue;
      const durations=[...new Set(group.map(value=>effects[value]?.data?.turn).filter(x=>Number.isFinite(x)&&x>0&&x<100))];
      const singleAlly=scope!=='Self'&&!(d.eff_l>0||d.range_s===10);
      const includesCaster=scope==='Affected allies'&&d.selfsel===1;
      const signature=JSON.stringify([name,scope,singleAlly,includesCaster,durations.length===1?durations[0]:null,
        distinctStats.map(stat=>JSON.stringify(stat)).sort(),[...distinctNotes].sort()]);
      const existing=merged.get(signature);
      if(existing){existing.aliases.push(id);if(source&&!existing.sourceNames.includes(source))existing.sourceNames.push(source);
        for(const owner of ownerIds)if(!existing.sourceUnitIds.includes(owner))existing.sourceUnitIds.push(owner);
        for(const owner of mainUnitIds)if(!existing.mainUnitIds.includes(owner))existing.mainUnitIds.push(owner);
        for(const job of jobs)if(!existing.jobs.some(other=>other.unit===job.unit&&other.id===job.id))existing.jobs.push(job);
        continue;}
      merged.set(signature,{id:id+':'+(scope==='Self'?'self':'ally'),name,source,sourceNames:source?[source]:[],sourceUnitIds:ownerIds,mainUnitIds,jobs,scope,duration:durations.length===1?durations[0]:null,
        stats:distinctStats,notes:distinctNotes,aliases:[id],includesCaster,singleAlly});
    }
  }
  return [...merged.values()].map(entry=>({...entry,publicDonors:entry.sourceUnitIds.flatMap(id=>{
      const unit=units?.[id];
      return unit&&id.includes('_P_')&&!/(?:^|\W)TEST(?:\W|$)/i.test(id+' '+unit.name)?[{id,name:unit.name}]:[];
    }),source:entry.sourceNames.slice(0,5).join(' · ')||'Source not listed'}))
    .sort((a,b)=>Number(a.scope==='Self')-Number(b.scope==='Self')||a.name.localeCompare(b.name,'en')||a.id.localeCompare(b.id));
}
function formationActiveBuffDelta(entry,basic){
  return (entry?.stats||[]).map(stat=>{
    const raw=basic?.[stat.key],base=Number.isFinite(raw)?raw:null;
    const sameStat=entry.stats.filter(other=>other.key===stat.key&&Boolean(other.attackOnly)===Boolean(stat.attackOnly)&&other.basis!=='effect-parameter');
    const overlap=stat.basis!=='effect-parameter'&&sameStat.length>1&&!sameStat.every(row=>row.stackRule==='strongest-ordinary');
    const delta=overlap?null:stat.basis==='flat'?stat.amount:
      stat.basis==='base-percent'&&base!==null?Math.floor(base*stat.amount/100):null;
    return {...stat,base,delta,after:base!==null&&delta!==null?base+delta:null,overlap};
  });
}

// Temporary battle projection, never an input to saved builds or permanent stats.
function formationActiveBuffProjection(entries,basic,current){
  const byKey=new Map();
  for(const entry of entries){
    for(const row of formationActiveBuffDelta(entry,basic)){
      if(row.basis==='effect-parameter')continue;
      if(!byKey.has(row.key))byKey.set(row.key,[]);
      byKey.get(row.key).push(row);
    }
  }
  return [...byKey.values()].map(rows=>{
    const {key,label,basis}=rows[0];
    const unit=basis==='base-percent'?'flat':rows[0].unit;
    const before=Number.isFinite(current?.[key])?current[key]:key.endsWith('-pen')?0:null;
    // Match the Map Browser's ordinary Unit/Area Res lane. Other overlaps
    // remain unresolved unless the archive identifies the stacking layer.
    const standing=rows.filter(row=>!row.attackOnly), attack=rows.filter(row=>row.attackOnly);
    const strongest=!attack.length&&standing.length>1&&standing.every(row=>row.stackRule==='strongest-ordinary');
    const overlap=(!strongest&&standing.length>1)||attack.length>1||rows.some(row=>row.overlap);
    const deltas=rows.map(row=>row.delta);
    const delta=!overlap&&deltas.every(Number.isFinite)?strongest?Math.max(0,...deltas)+Math.min(0,...deltas):deltas.reduce((sum,x)=>sum+x,0):null;
    const after=before!==null&&Number.isFinite(delta)?before+delta:null;
    return {key,label,unit,before,delta,overlap,after:after!==null&&['brv','fai'].includes(key)?Math.max(0,Math.min(100,after)):after};
  });
}


// Order by the inspected unit’s job list first. Shared abilities appear once,
// under the best matching source; uncatalogued job links are not guessed.
function formationActiveBuffOrder(entries,context){
  const ownJobs=context?.jobs||[];
  const byText=(a,b)=>a.localeCompare(b,'en');
  const category=row=>{
    const jobs=row.jobs||[];
    for(const [i,job] of ownJobs.entries()){
      if(jobs.some(source=>source.unit===context.unit&&source.id===job.id))
        return {rank:i,key:'own-'+i,title:i===0?'Main job · '+job.name:'Subjob · '+job.name};
    }
    const external=[...jobs].sort((a,b)=>byText(a.name,b.name)||a.index-b.index||byText(a.id,b.id))[0];
    return external?{rank:ownJobs.length,key:'other-'+external.name,title:external.name}:
      {rank:ownJobs.length+1,key:'unlinked',title:'Other effects'};
  };
  return entries.map(row=>({row,group:category(row)})).sort((a,b)=>
    a.group.rank-b.group.rank||byText(a.group.title,b.group.title)||Number(a.row.scope==='Self')-Number(b.row.scope==='Self')||
    byText(a.row.name,b.row.name)||byText(a.row.id,b.row.id));
}


// Keep only this unit's actual main-job set. If the exact same outcome is
// recorded both on Self and on affected allies for a self-selectable move,
// retain one picker row while recognizing old browser-local selection IDs.
function formationMainJobBuffs(catalog,context){
  if(!context?.unit)return [];
  const rows=catalog.filter(row=>row.mainUnitIds?.includes(context.unit));
  const signature=row=>JSON.stringify([row.name,row.duration,
    (row.stats||[]).map(stat=>JSON.stringify(stat)).sort(),[...(row.notes||[])].sort()]);
  const allies=new Map(rows.filter(row=>row.scope==='Affected allies'&&row.includesCaster&&!row.singleAlly).map(row=>[signature(row),row]));
  const redirects=new Map();
  for(const row of rows){
    if(row.scope!=='Self')continue;
    const ally=allies.get(signature(row));
    if(!ally||!row.aliases?.some(id=>ally.aliases?.includes(id)))continue;
    if(!redirects.has(ally.id))redirects.set(ally.id,[]);
    redirects.get(ally.id).push(row.id);
  }
  const excluded=new Set([...redirects.values()].flat());
  return rows.filter(row=>!excluded.has(row.id)).map(row=>({
    ...row, previousIds:redirects.get(row.id)||[]
  }));
}

const formationBuffUnitKey=context=>context.slot+':'+context.unit;
const formationBuffIsActive=(row,ids)=>ids.has(row.id)||(row.previousIds||[]).some(id=>ids.has(id));
function formationBuffRecipients(row,caster,formation){
  return formation.filter(unit=>formationBuffUnitKey(unit)!==formationBuffUnitKey(caster)
    ||row.includesCaster);
}
function formationBuffSingleTarget(row,caster,eligible,stored){
  if(stored!=null)return stored;
  const self=formationBuffUnitKey(caster);
  return eligible.some(unit=>formationBuffUnitKey(unit)===self)?self:
    eligible[0]?formationBuffUnitKey(eligible[0]):null;
}
function formationBuffApplied({recipient,formation,options,selected,targetFor}){
  const result=[];
  const key=formationBuffUnitKey(recipient);
  for(const caster of formation){
    const self=formationBuffUnitKey(caster)===key;
    const ids=selected(caster);
    if(!ids.size)continue;
    for(const row of options(caster)){
      if(!formationBuffIsActive(row,ids))continue;
      if(row.scope==='Self'){
        if(self)result.push({row,caster});
        continue;
      }
      const eligible=formationBuffRecipients(row,caster,formation);
      const stored=targetFor(caster,row);
      const target=row.singleAlly?formationBuffSingleTarget(row,caster,eligible,stored):null;
      const selectedArea=Array.isArray(stored)?stored:null;
      if(eligible.some(unit=>formationBuffUnitKey(unit)===key)&&(row.singleAlly?target===key:!selectedArea||selectedArea.includes(key)))
        result.push({row,caster});
    }
  }
  return result;
}

// The individual report and the team panel share canonical IDs and legacy aliases.
function formationBuffChangeSelection(selected,rows,on){
  const next=new Set(selected);
  for(const row of rows){
    for(const id of row.previousIds||[])next.delete(id);
    if(on)next.add(row.id);else next.delete(row.id);
  }
  return next;
}

// Only explicit, repeatable ally stat effects. A borrowed scenario doesn't
// move the donor into the party or fabricate a cast or a trigger.
function formationOutsidePartyBuffs(catalog,formation) {
  const roster=new Set(formation.map(x=>x.unit));
  const partyActions=new Set(formation.flatMap(x=>x.actionIds??[]));
  return (catalog??[]).flatMap(row=>{
    if(row.scope==='Self'||row.aliases?.some(id=>partyActions.has(id))||row.mainUnitIds?.some(id=>roster.has(id)))return [];
    const donors=(row.publicDonors??[]).filter(d=>!roster.has(d.id));
    const stats=(row.stats??[]).filter(x=>formationActiveBuffIsStanding(x)&&Number.isFinite(x.amount)&&x.amount>0&&
      Number.isInteger(x.duration)&&x.duration>0&&x.duration<100&&['flat','base-percent'].includes(x.basis)&&!x.key.startsWith('effect-'));
    return donors.length&&stats.length?[{...row,donors,stats,notes:[],aliases:[]}]:[];
  });
}
