// Unit dossier defaults and editable single-unit loadout. Do not implicitly equip items in Party Builder.
const statLoadoutFields=['gear1','gear2','gear3','esper','card1','card2'];
const statLoadoutSupports=['support1','support2'];
const statLoadoutParams={support1:'stat-support1',support2:'stat-support2',gear1:'stat-gear1',gear2:'stat-gear2',gear3:'stat-gear3',esper:'stat-esper',card1:'stat-main',card2:'stat-sub'};
const statLoadoutSlots={
  gear1:{label:'Equipment 1',icon:'⚔'},gear2:{label:'Equipment 2',icon:'◇'},gear3:{label:'TMR',icon:'✦'},
  support1:{label:'Support 1',icon:'✦'},support2:{label:'Support 2',icon:'✦'},
  esper:{label:'Esper',icon:'✧'},card1:{label:'Main VC',icon:'▣'},card2:{label:'Sub VC',icon:'▤'}
};
const exclusiveCondition=(condition,unitId)=>condition?.units?.length===1&&condition.units[0]===unitId&&Object.keys(condition).every(k=>['iname','units'].includes(k));
const gearFits=(gear,unit,rules)=>{
  if(!isBuildEquipment(gear))return false;
  if(gear.formationTestOwner)return gear.formationTestOwner===unit?.id&&gear.formationTestEquipEligibility===true;
  if(Object.hasOwn(gear,'formationTestEquipEligibility')&&gear.formationTestEquipEligibility!==true)return false;
  const confirmed=equipmentConfirmedRule(gear);
  return (!confirmed||confirmed.unit===unit?.id)&&equipmentTypesFit(rules.jobs[unit?.jobs?.[0]?.id],gear.data.cat);
};
function equipmentPickerContext(item,unit,rules,mode){
  const job=customJobLabel(unit?.jobs?.[0]?.name??'');
  const primary=unit&&gearFits(item,unit,rules)?'Main job: '+job:'';
  const conditions=(item?.data?.passives_condition??[]).map(id=>rules.gearConditions[id]).filter(Boolean);
  const listed=conditions.length>0;
  const eligible=unit&&listed?conditions.map(condition=>teamCondition(condition,unit,rules,mode)):null;
  const bestowed=eligible?.every(result=>result===false)?'Restricted bestowed effects do not apply':
    listed?'Has restricted bestowed effects':'';
  return [primary,equipmentConfirmedRule(item)?.label??(equipmentHasExtraRule(item)?'Check additional equip restrictions':''),bestowed].filter(Boolean).join(' · ');
}
function unitNamedWeapon(itemId,unitId) {
  const [,series,unitCode]=unitId.match(/^UN_([A-Z0-9]+)_P_([A-Z0-9_]+)$/)||[];
  if(!series||!unitCode)return false;
  // Dedicated records use either AF_{category}_{series}_{unitCode} or AF_{series}_{category}_{unitCode}.
  // Match the exact unit stem; never infer ownership from a translated item name.
  const stem=itemId.replace(/_[1-6]$/,'');
  return [itemId,stem].some(id=>id.endsWith('_'+series+'_'+unitCode)||
    id.startsWith('AF_'+series+'_')&&id.endsWith('_'+unitCode));
}
function signatureWeapon(unit,gear,rules) {
  const candidates=[];
  for (const item of Object.values(gear)) {
    if (item.data.type!==0||item.data.trust||!gearFits(item,unit,rules)) continue;
    const conditions=(item.data.passives_condition||[]).map(id=>rules.gearConditions[id]);
    if (conditions.some(c=>c?.units?.some(id=>id!==unit.id))) continue;
    const effectTiers=rules.gear[item.id];
    const exclusive=effectTiers?.at(-1)?.some(([,effects],index)=>effects.length&&exclusiveCondition(conditions[index],unit.id));
    if(!exclusive&&!unitNamedWeapon(item.id,unit.id))continue;
    const match=item.id.match(/_([1-6])(?:_([A-Z]+))?$/);
    candidates.push({item,family:match?item.id.slice(0,match.index):item.id,rank:match?Number(match[1]):0,
      priority:exclusive?2:1,match:exclusive?'unit-exclusive bestowed effect':'unit-specific artifact record'});
  }
  if(!candidates.length)return null;
  const priority=Math.max(...candidates.map(c=>c.priority));
  const strongest=candidates.filter(c=>c.priority===priority).sort((a,b)=>b.rank-a.rank);
  if (new Set(strongest.map(c=>c.family)).size!==1) return null;
  return strongest.length>1&&strongest[0].rank===strongest[1].rank?null:strongest[0];
}
function statSlotName(item) {
  if (!item) return '';
  if (item.name&&item.name!==item.id) return teamName(item);
  if (item.id==='AF_LW_SPE_STRN_10') return 'Lion’s Fang';
  const kind={1:'Dagger',2:'Sword',3:'Greatsword',4:'Katana',10:'Spear',14:'Gun'};
  const rank=item.id.match(/_([1-6])$/)?.[1];
  return [item.data?.type===0?'Personal '+(kind[item.data.cat?.[0]]||'Weapon'):'Unlocalized record',rank&&'+'+rank].filter(Boolean).join(' ');
}
function loadoutArt(field,item) {
  return catalogIcon(field==='esper'?'espers':field.startsWith('card')?'vision-cards':'equipment',item?.id);
}
// Only named, numeric combat modifiers in the verified tables appear here.
const dossierOtherLabels={
  151:'Initial AP', 183:'Attack Activation Time',184:'Non-Attack Activation Time',
  190:'Acquired AP',300:'Buff Duration',301:'Debuff Duration',316:'AP Cost Reduction',
  347:'Healing Power',350:'Reaction Block Rate',356:'Type Chain Resistance',
  357:'Elemental Chain Resistance',363:'Debuff Weakening'
};
const dossierOffenseExtras={
  157:'Critical Damage',312:'Damage Limit',314:'DEF Piercing Rate',319:'SPR Piercing Rate',
  321:'Slash Res Piercing Rate',323:'Pierce Res Piercing Rate',325:'Strike Res Piercing Rate',
  327:'Missile Res Piercing Rate',329:'Magic Res Piercing Rate',368:'Unit Attack Res Piercing Rate',
  369:'Area Attack Res Piercing Rate',372:'Physical Dmg Reduction Piercing Rate',
  373:'Magic Dmg Reduction Piercing Rate',517:'Physical Damage Boost',518:'Magic Damage Boost'
};
const dossierKillerNames={2:'Fire Eater',3:'Ice Eater',4:'Wind Eater',5:'Earth Eater',6:'Lightning Eater',7:'Water Eater',8:'Light Eater',9:'Dark Eater',
  101:'Man Eater',103:'Beast Killer',104:'Demon Killer',107:'Avian Killer',109:'Aquatic Killer',112:'Reaper Killer',301:'Airborne Killer',
  '110+113':'Machina / Stone Killer'};
function dossierOffense(type,calc,tags=[],killerTarget=null) {
  if(killerTarget&&dossierKillerNames[killerTarget])return ['extra',dossierKillerNames[killerTarget]];
  if(calc===1&&type>=61&&type<=65)return ['type',spellAttackNames[type-60]];
  if(calc===1&&type>=42&&type<=50)return ['element',type===50?'All Elements':elements[type-42]];
  if(Object.hasOwn(dossierOffenseExtras,type)&&([1,2].includes(calc)||[517,518].includes(type)&&calc===30))
    return ['extra',dossierOffenseExtras[type]];
  if(calc===30&&type===119&&tags.length===1&&tags[0]<100&&dossierKillerNames[tags[0]])
    return ['extra',dossierKillerNames[tags[0]]];
  if(calc===30&&[120,126,130].includes(type)&&tags.length===1&&tags[0]===101)
    return ['extra','Man Eater'+(type===126?' · Physical':type===130?' · Magic':'')];
  return null;
}
function dossierOtherValue(type,calc,value,confirmedReduction=false) {
  if(type===316)return (confirmedReduction||value>0?Math.abs(value):signedAmount(value))+'%';
  if(type===300||type===301)return signedAmount(value)+' '+(Math.abs(value)===1?'turn':'turns');
  return signedAmount(value)+([157,190,517,518].includes(type)||calc===2?'%':'');
}
function dossierOtherModifiers(unit,skills,effects,report,supports=[]) {
  const selectedSupports=new Set(supports.filter(Boolean).map(row=>row.id));
  const rows=[],seen=new Set();
  const add=({type,calc,value,source,scope,turns,tags,killerTarget,confirmedReduction=false})=>{
    const offense=dossierOffense(type,calc,tags,killerTarget);
    if((!offense&&(!Object.hasOwn(dossierOtherLabels,type)||![1,2].includes(calc)))||!Number.isFinite(value)||value===0)return;
    const name=offense?offense[1]:type===316&&value<0&&!confirmedReduction?'AP Cost Modifier':dossierOtherLabels[type];
    const key=JSON.stringify([type,calc,value,source,scope,turns,name]);
    if(seen.has(key))return;
    seen.add(key);
    rows.push({type,calc,value,name,display:dossierOtherValue(type,calc,value,confirmedReduction),source,scope,turns:turns||null,group:offense?.[0]||'other'});
  };
  const sourceName=(id,skill)=>{
    const slug=unit.id.toLowerCase().replaceAll('_','-');
    return [customKitSource[slug]?.[id]?.name,abilityNames[id],skill.name].find(name=>name&&!/^(?:SK|SKE|BUFF)_/.test(name));
  };
  const fromSkill=(id,sides,source,scope)=>{
    const skill=skills[id];
    if(!skill)return;
    for(const side of sides)for(const buffId of [...new Set(skill.effectIds?.[side]||[])]) {
      for(const row of sourceEffectFields(effects[buffId])){
        if(row.linkedId)continue; // A trigger/linked effect is not a direct modifier.
        const conditional=row.conditions.length||(row.tags.length&&!dossierOffense(row.type,row.calc,row.tags))||(row.timing!==undefined&&row.timing!==0);
        const actual=['Always on','Loadout'].includes(scope)&&(conditional||row.turns)?(scope==='Loadout'?'Conditional loadout':'Conditional'):scope;
        add({...row,source,scope:actual,confirmedReduction:buffId==='BUFF_LW_STRN_10_MA_SELF'});
      }
    }
  };
  const mastery=unit.masteryAbilityIds?.at(-1);
  const masterySkill=unit.resolvedAbilityIds?.[mastery]||mastery;
  const masteryRecord=resolvedMasterAbility(unit,skills);
  fromSkill(masterySkill,masteryRecord?.data.target===0?['self','target']:['self'],'Master Ability','Always on');
  for(const {element,row} of permanentPartyMasteryRows(masteryRecord,unit,effects))
    add({...row,source:'Master Ability · '+(element?elements[element-1]+' allies':'All allies'),scope:'Always on'});
  const [dream,...reincarnation]=unit.dreamEnhancements?.abilityIds||[];
  fromSkill(dream,['self','target'],'Dream Enhancement','Always on');
  for(const id of reincarnation)fromSkill(id,['self','target'],'Reincarnation passive','If unlocked');
  for(const id of new Set((unit.abilityIds||[]).map(id=>unit.resolvedAbilityIds?.[id]||id))) {
    const skill=skills[id];
    if(!skill||![1,3].includes(skill.data.type)||id===mastery||id===dream||reincarnation.includes(id))continue;
    const name=sourceName(id,skill);
    if(!name)continue;
    fromSkill(id,['self'],name,skill.data.type===3?(selectedSupports.has(id)?'Loadout':'If equipped'):'On cast');
    const killers=new Set(skill.data.klsp||[]);
    if(killers.has(110)&&killers.has(113)){killers.delete(110);killers.delete(113);killers.add('110+113');}
    for(const killerTarget of killers)add({type:'attack-killer',calc:1,value:skill.data.klspr,killerTarget,source:name,scope:'That attack only'});
  }
  for(const entry of report.effects){
    if(entry.note?.startsWith('Not eligible')||entry.note?.startsWith('Equipment eligibility')||
       entry.note?.startsWith('Eligibility unresolved')||entry.note?.startsWith('Duplicate')||entry.note?.startsWith('Sub ratio')||
       entry.note?.startsWith('Rounds to 0'))continue;
    if(!entry.counted&&entry.layer.startsWith('Sub VC')&&entry.note?.startsWith('Unlabeled effect'))continue;
    const scope=entry.counted||entry.note?.startsWith('Unlabeled effect')?'Loadout':'Conditional loadout';
    const matches=sourceEffectFields(effects[entry.buff]).filter(row=>row.type===entry.type&&row.calc===entry.calc);
    add({...entry,tags:matches.length===1?matches[0].tags:[],turns:matches.length===1?matches[0].turns:null,source:entry.source+' · '+entry.layer,scope});
  }
  for(const entry of report.esperBoard?.valid?report.esperBoard.totals:[])
    add({...entry,source:report.esperBoard.name+' · Esper Board',scope:'Loadout'});
  for(const entry of report.truststones.perks.filter(row=>row.counted))
    add({...entry,source:'Truststone · '+entry.slot,scope:'Loadout'});
  for(const set of report.truststones.sets)for(const [type,calc,value] of set.effects)
    add({type,calc,value,source:'Truststone set · '+set.name,scope:'Loadout'});
  return rows.sort((a,b)=>a.name.localeCompare(b.name,'en')||a.source.localeCompare(b.source,'en'));
}
function dossierOtherHtml(allRows) {
  const rows=allRows.filter(row=>row.group==='other');
  if(!rows.length)return '<p class="other-modifiers-note">No verified modifiers of this kind for this unit or loadout.</p>';
  const primary=rows.filter(row=>['Always on','Loadout'].includes(row.scope));
  const conditional=rows.filter(row=>!primary.includes(row));
  const table=(items,name)=>teamTable(['Modifier','Amount','Source'],items.map(row=>[
    row.name,row.display,row.source+(row.scope==='Always on'?'':' · '+row.scope)+(row.turns?' · '+row.turns+' '+(row.turns===1?'turn':'turns'):'')
  ]),name);
  return '<p class="other-modifiers-note">Values are shown by source, not as a combined battle total.</p>'+
    (primary.length?table(primary,'Always-on and loadout modifiers'):'')+
    (conditional.length?'<details class="other-modifiers-conditional"><summary>Conditional and unequipped sources ('+conditional.length+')</summary>'+
      table(conditional,'Conditional and unequipped modifiers')+'</details>':'');
}
function dossierOffenseHtml(rows) {
  const groups=[['type','Attack Type Modifier'],['element','Elemental Ability Attack Modifier'],['extra','Other Offensive Modifiers']];
  const icon=name=>elements.includes(name)?'<img class="resistance-element-icon" src="/art/'+name.toLowerCase()+'_32.webp" alt="" width="18" height="18">':'';
  const describe=row=>'<li><strong>'+e(row.display)+'</strong><span>'+e(row.source)+'</span>'+
    (row.scope==='Always on'?'':'<small>'+e(row.scope+(row.turns?' · '+row.turns+' '+(row.turns===1?'turn':'turns'):''))+'</small>')+'</li>';
  return '<p class="other-modifiers-note">Attack modifiers by source. Conditional, equipped and always-on values aren’t added together.</p>'+
    groups.map(([group,title])=>{
      const entries=rows.filter(row=>row.group===group);
      return '<section class="offense-group"><h4>'+e(title)+'</h4>'+
        (entries.length?'<div class="offense-card-list">'+[...new Set(entries.map(row=>row.name))].map(name=>{
          const forName=entries.filter(row=>row.name===name);
          const direct=forName.filter(row=>['Always on','Loadout'].includes(row.scope));
          const optional=forName.filter(row=>!direct.includes(row));
          return '<div class="offense-card"><h5>'+icon(name)+e(name)+'</h5>'+
            (direct.length?'<ul>'+direct.map(describe).join('')+'</ul>':'')+
            (optional.length?'<details><summary>Available in combat ('+optional.length+')</summary><ul>'+optional.map(describe).join('')+'</ul></details>':'')+'</div>';
        }).join('')+'</div>':'<p class="other-modifiers-note">No verified modifiers of this kind for this unit or loadout.</p>')+'</section>';
    }).join('');
}
async function statLoadoutData(unit,search,{autoEquip=false}={}) {
  const [gear,cards,rules,skills,effects,boards,materia]=await Promise.all([
    tableData('equipment'),tableData('vision-cards'),tableData('team-rules'),tableData('abilities'),tableData('effects'),tableData('esper-boards'),tableData('materia')
  ]);
  const signature=autoEquip?signatureWeapon(unit,gear,rules):null;
  const defaultWeapon=signature?.item;
  const catalogs={gear1:gear,gear2:gear,gear3:gear,esper:rules.espers,card1:cards,card2:cards};
  const accepted=(field,item)=> !!item&&(field.startsWith('gear')?gearFits(item,unit,rules)&&Boolean(item.data.trust)===(field==='gear3'):field==='esper'?item.variants?.length:
    item.data.status?.length||item.data.card_buffs?.length);
  const items={unit},raw={unit:unit.statsByTier.at(-1)||{}},errors=[],selectedTypes={};
  const used=new Set();
  for (const field of statLoadoutFields) {
    const key=statLoadoutParams[field];
    const id=(search.get(key)||'').slice(0,120);
    let chosen=search.has(key)?Object.hasOwn(catalogs[field],id)&&catalogs[field][id]:field==='gear1'?defaultWeapon:null;
    if (chosen&&!accepted(field,chosen)) chosen=null;
    if (chosen&&field.startsWith('gear')&&used.has(chosen.id)) {
      errors.push(statSlotName(chosen)+' is already equipped.');
      chosen=null;
    }
    if (!chosen&&id) errors.push(statLoadoutSlots[field].label+': that record cannot be equipped here.');
    if (chosen) used.add(chosen.id);
    items[field]=chosen||null;
    if(field.startsWith('gear'))selectedTypes[field]=equipmentTypeFor(chosen,search.get(key+'-type'));
    raw[field]=selectedTypes[field]?.stats||chosen?.data?.status?.at(-1)||{};
  }
  const supportChoices=partySupportChoices(unit,skills);
  const choicesById=new Map(supportChoices.map(row=>[row.id,row]));
  const equippedSupports=new Set();
  const supports=statLoadoutSupports.map(field=>{
    const id=(search.get(statLoadoutParams[field])||'').slice(0,120);
    if(!id)return null;
    const choice=choicesById.get(id);
    if(!choice||equippedSupports.has(id)){
      errors.push(statLoadoutSlots[field].label+(choice?': '+choice.name+' is already equipped in the other slot.':': that passive cannot be equipped by this unit.'));
      return null;
    }
    equippedSupports.add(id);
    return choice;
  });
  const links=supportChoices.length?await tableData('mastery-links'):null;
  const supportDetails=choice=>choice?partySupportInfo(skills[choice.id],effects,links):null;
  const trust=materiaPreview(materia,search,items.gear3);
  for(const [key,value] of Object.entries(trust.stats)) raw.gear3={...raw.gear3,[key]:(raw.gear3[key]||0)+value};
  errors.push(...trust.errors);
  const preferred=Number(search.get('stat-awake'));
  const stages=items.esper?.variants?.length||0;
  const stage=preferred>=1&&preferred<=stages&&Number.isInteger(preferred)?preferred:stages;
  const member={number:1,items,raw,errors,supports,params:new URLSearchParams(),esperStage:stage,trust,elder:elderCardEligible(items.card2)&&search.get('stat-elder')!=='0',gearRatios:true};
  const report=partyStatsReport([member],1,rules,2,skills,effects,true);
  const board=items.esper?esperBoard(boards,items.esper):null;
  const ids=(search.get('stat-board')||'').slice(0,300).split(',').filter(Boolean).map(Number);
  report.esperBoard=board?calculateBoard(board,ids,stage):null;
  if(report.esperBoard&&!report.esperBoard.valid) report.warnings.push('Esper board is over budget, disconnected or not available at this awakening. No board bonuses applied.');
  report.truststones??=trust;
  report.subElderEligible=elderCardEligible(items.card2);
  for (const effect of report.effects) {
    if (effect.buff==='BUFF_LW_SPE_STRN_10_1'&&effect.type===509) effect.triggerLabel='Removes Haste on hit';
  }
  report.otherModifiers=dossierOtherModifiers(unit,skills,effects,report,supports);
  report.supportPreview=supports.map((choice,index)=>{
    if(!choice)return null;
    const name='Equipped support · '+choice.name;
    const own=source=>source===name||source.startsWith(name+' · ');
    const modeled=(report.permanent?.stats??[]).flatMap(row=>(row.sources??[]).filter(source=>own(source.source))
      .map(source=>[row.name,signedAmount(source.value)+(row.unit||''),source.source===name?'':source.source.slice(name.length+3),Number.isFinite(row.value)?(row.estimated?'≈':'')+row.value+(row.unit||''):'—']));
    const modifiers=(report.permanent?.modifiers??[]).filter(row=>own(row.source)).map(row=>[row.name,row.amount,'Listed separately']);
    return {field:statLoadoutSupports[index],id:choice.id,name:choice.name,...supportDetails(choice),modeled,modifiers};
  });
  const slots=statLoadoutFields.map(field=>{
    const item=items[field];
    return {field,id:item?.id??null,label:statLoadoutSlots[field].label,glyph:statLoadoutSlots[field].icon,name:statSlotName(item)+(selectedTypes[field]?' · '+selectedTypes[field].label:''),defaultSignature:!!item&&item.id===defaultWeapon?.id,
      icon:loadoutArt(field,item)};
  });
  if(supportChoices.length)statLoadoutSupports.forEach((field,index)=>{
    const passive=supports[index];
    slots.push({field,id:passive?.id??null,label:statLoadoutSlots[field].label,glyph:statLoadoutSlots[field].icon,name:passive?.name||''});
  });
  const choices=field=>statLoadoutSupports.includes(field)?
    supportChoices.map(choice=>({...choice,...supportDetails(choice)})):
    !statLoadoutFields.includes(field)?null:Object.values(catalogs[field]).filter(item=>accepted(field,item))
    .map(item=>({id:item.id,name:statSlotName(item),icon:loadoutArt(field,item),
      stats:Object.entries(item.data?.status?.at(-1)||item.variants?.at(-1)?.stats||{}).filter(([key,val])=>val&&statLabels[key]).map(([key,val])=>[statLabels[key],val])})).sort((a,b)=>a.name.localeCompare(b.name,'en')||a.id.localeCompare(b.id));
  const weaponRows=defaultWeapon?teamGearRows({...member,items:{unit,gear1:defaultWeapon},raw:{gear1:defaultWeapon.data.status.at(-1)}},rules,2).rows:[];
  for(const row of weaponRows)if(row.buff==='BUFF_LW_SPE_STRN_10_1'&&row.type===509)row.triggerLabel='Removes Haste on hit';
  return {report,slots,defaultWeapon,signature,weaponRows,choices,board,materia};
}
function statLoadoutResults({report,slots}) {
  const equipped=slots.some(slot=>slot.defaultSignature);
  const armorEffects=report.effects.filter(row=>row.layer==='Equipment bestowed');
  const eligible=armorEffects.filter(row=>row.counted);
  const excluded=armorEffects.filter(row=>!row.counted&&(!row.note?.startsWith('Not eligible')&&!row.note?.startsWith('Equipment eligibility')));
  const effectsTable=rows=>teamTable(['Effect','Amount','Source'],rows.map(row=>[
    row.name,teamEffectString(row.type,row.calc,/^(?:Main|Sub) VC\b/.test(row.layer)?cardDisplayValue(row.value):row.value),row.source+(row.unitExclusive?' · Unit only':'')
  ]),'Equipment effects');
  const personal=report.effects.filter(row=>row.counted&&row.layer.includes('bestowed')&&row.layer!=='Equipment bestowed');
  const showRaw=report.rawStats.filter(row=>[row.equipment,row.esper,row.mainCard,row.subCardRaw].some(x=>x!==null&&x!==0));
  const board=report.esperBoard;
  const trust=report.truststones;
  const tmr=slots.find(s=>s.field==='gear3').id;
  const esper=slots.find(s=>s.field==='esper').id;
  const sub=slots.find(s=>s.field==='card2').id;
  const trustPerkRows=trust.perks.filter(row=>row.counted).map(row=>[materiaLabel([row.type,row.calc,row.value]),row.slot]);
  const trustSetRows=trust.sets.flatMap(row=>row.effects.map(effect=>[materiaLabel(effect),row.side+' · '+row.name+' ('+row.count+' stones)']));
  return '<div class="stat-loadout-report">'+(equipped?'<p class="signature-caption">Signature weapon equipped: <strong>'+e(slots.find(s=>s.defaultSignature).name)+'</strong></p>':'')+
    (report.warnings.length?'<ul class="team-notices">'+report.warnings.map(value=>'<li>'+e(value)+'</li>').join('')+'</ul>':'')+
    '<h4>Stat contributions</h4>'+
    (showRaw.length?teamTable(['Stat','Unit export','Gear','Esper','Main VC','Raw subtotal'],showRaw.map(row=>[
      row.name,row.unit,row.equipment,row.esper,row.mainCard,row.subtotal
    ]),'Stat contributions'):'<p>Choose equipment to see what it adds.</p>')+
    (report.supportPreview.some(Boolean)?'<section class="stat-bonus-layer"><h4>Equipped passives</h4>'+
      report.supportPreview.filter(Boolean).map(row=>'<article><h5>'+e(row.name)+'</h5>'+
        (row.description?'<p>'+e(row.description)+'</p>':'')+
        (row.modeled.length?teamTable(['Stat','This passive','Basis','Known subtotal'],row.modeled,'Modeled passive contributions'):'')+
        (row.effects.length?'<details><summary>Recorded effects</summary><ul>'+row.effects.map(effect=>'<li>'+e(effect)+'</li>').join('')+'</ul></details>':'')+
        (row.modifiers.length?teamTable(['Modifier','Amount','Scope'],row.modifiers,'Passive modifiers listed separately'):'')+
        (!row.description&&!row.effects.length&&!row.modeled.length?'<p>No verified effects are available in the archive.</p>':'')+
        '</article>').join('')+'<p>Known subtotals include all equipped passives and the other modeled loadout effects. Conditional effects aren’t counted there. The raw subtotal above excludes all passives.</p></section>':'')+
    (eligible.length?'<h4>Equipment bestowed effects</h4>'+effectsTable(eligible):'')+
    (excluded.length?'<details class="stat-loadout-triggers"><summary>Conditional and uncounted equipment effects</summary><ul>'+
      excluded.map(row=>'<li>'+e(row.triggerLabel||((row.name||'Unmapped effect')+' · '+row.note))+' <small>'+e(row.source)+'</small></li>').join('')+'</ul></details>':'')+
    (report.partyBonuses.length?'<h4>Vision Card party effects</h4>'+teamTable(['Effect','Main','Sub','Total'],report.partyBonuses.map(row=>[row.name,...[row.main,row.sub,row.total].map(value=>teamEffectString(row.type,row.calculation,cardDisplayValue(value)))]),'Vision Card party effects'):'')+
    (personal.length?'<h4>Vision Card bestowed effects</h4>'+effectsTable(personal):'')+
    (tmr?'<section class="stat-bonus-layer"><div class="stat-picker-heading"><h4>Truststones</h4><button type="button" class="button client-enamel" data-stat-editor="materia">Set Truststones</button></div>'+
      (Object.keys(trust.stats).length?'<p>'+e(Object.entries(trust.stats).map(([key,n])=>(statLabels[key]||key)+' +'+n).join(' · '))+' · already in the TMR gear column</p>':'')+
      (trustSetRows.length?teamTable(['Set bonus','Source'],trustSetRows,'Truststone set bonuses'):'')+
      (trustPerkRows.length?teamTable(['Perk','Stone slot'],trustPerkRows,'Truststone perks'):'')+'</section>':'')+
    (esper&&board?'<section class="stat-bonus-layer"><div class="stat-picker-heading"><h4>Esper Board · '+e(board.name)+'</h4><button type="button" class="button client-enamel" data-stat-editor="board">Open board</button></div>'+
      '<p>'+e(board.spent)+' / '+e(board.budget.sp)+' SP spent · '+e(board.budget.level)+' max level</p>'+
      (board.valid&&board.totals.length?teamTable(['Board bonus','Amount'],board.totals.map(row=>[row.name,boardEffectValue(row.type,row.calc,row.value)]),'Esper Board effects'):'')+
      (board.valid&&board.unresolved.length?'<p>'+board.unresolved.length+' effects aren’t included in these stats.</p>':'')+'</section>':'')+
    (sub&&report.subElderEligible?'<label class="stat-sub-rank"><input type="checkbox" data-stat-elder '+(report.members[0].subRank==='elder'?'checked':'')+'> Elder sub card</label>':'')+
    '<p class="stat-loadout-note">Raw subtotals aren’t battle stats. Board, Truststone abilities and card effects are listed separately. Esper resonance and Sub VC raw stats are not added.</p></div>';
}
function statLoadoutPanel(page,data) {
  const btn=slot=>'<div class="stat-slot-wrap"><button type="button" class="stat-slot'+(slot.id?' equipped':'')+(slot.icon?' has-slot-art':'')+'" data-stat-slot="'+slot.field+'" data-equipped-id="'+e(slot.id||'')+'" aria-label="'+e(statLoadoutSlots[slot.field].label+': '+(slot.name||'empty'))+'"><span class="stat-slot-label">'+e(statLoadoutSlots[slot.field].label)+'</span>'+
    '<span class="stat-slot-icon">'+(slot.icon?'<img src="'+e(slot.icon)+'" alt="">':e(slot.id?statLoadoutSlots[slot.field].icon:'+'))+'</span>'+
    '<span class="stat-slot-name">'+e(slot.name||'Empty')+'</span></button>'+
    '<button type="button" class="loadout-remove-x" data-stat-slot-remove="'+e(slot.field)+'" aria-label="'+e('Remove '+slot.label)+'" title="'+e('Remove '+slot.label)+'"'+(slot.id?'':' hidden')+'>×</button></div>';
  return '<div class="stat-loadout" role="region" aria-label="Unit loadout" data-stat-loadout data-unit-path="'+e(pathFor(page))+'">'+
    '<div class="stat-loadout-edit"><div class="stat-loadout-card"><div class="stat-loadout-portrait">'+portrait(page)+'<span>'+e(page.title)+'</span></div>'+
    '<div class="stat-slot-grid">'+data.slots.map(btn).join('')+'</div></div>'+
    '<div class="stat-slot-picker" data-stat-picker hidden><div class="stat-picker-heading">'+
    '<div class="picker-title-actions"><button class="button client-enamel" type="button" data-stat-picker-remove hidden>× Remove selection</button></div><h4 data-stat-picker-title>Choose equipment</h4><button class="button client-enamel" type="button" data-stat-cancel>Back</button></div>'+
    '<label>Search by name<input type="search" data-stat-search maxlength="100"></label><div class="gear-picker-controls" data-stat-gear-controls hidden></div><div class="stat-picker-summary" data-stat-picker-summary hidden><p class="gear-picker-count" data-stat-gear-count role="status"></p><button type="button" class="button client-enamel" data-stat-reset-filters hidden>Reset filters</button></div>'+
    '<div class="stat-picker-options" data-stat-options></div><button type="button" class="button client-enamel stat-more-choices" data-stat-more hidden>Show more results</button><div class="stat-editor" data-stat-editor-body hidden></div></div></div>'+
    '<div class="stat-loadout-summary"><p class="stat-loadout-hint">Pick equipment, an Esper, a Vision Card, or up to two support passives to preview their effects.</p>'+
    '<div class="stat-loadout-dynamic" data-stat-results>'+statLoadoutResults(data)+'</div></div>'+
    '<p class="stat-loadout-notice" data-stat-status role="status"></p></div>';
}
async function statLoadoutEndpoint(page,url) {
  const unit=(await tableData('units'))[apiId(page.slug)];
  if (!unit) return apiError('No source unit for this stats report',404);
  const data=await statLoadoutData(unit,url.searchParams,{autoEquip:Boolean(groupFor(page))});
  if (url.searchParams.get('statsView')==='choices') {
    const field=url.searchParams.get('slot');
    const items=data.choices(field);
    if(!items)return apiError('Choose a valid loadout slot',400);
    if(field.startsWith('gear')){
      const [index,equipment,rules,gearGroups]=await Promise.all([equipmentIndex(),tableData('equipment'),tableData('team-rules'),equipmentJobFamilies()]);
      const preferred=preferredEquipmentIds(equipment);
      const params={sort:field==='gear3'?'spd':'name',order:field==='gear3'?'desc':'asc',upgrade:'6',previewBestowed:true};
      // Return every eligible version so switching the picker to All is immediate.
      const records=gearFind(items.map(item=>index[item.id]).filter(Boolean),{sort:params.sort,order:params.order})
        .map(({matchEffects,...item})=>({...item,preferredUpgrade:preferred.has(item.id),
          wearerMechanics:gearPickerWearerMechanics(item,unit,rules,gearGroups,2),
          effects:item.effects.filter(row=>gearEffectFitsWearer(row,unit,rules,2)),compatibility:equipmentPickerContext(equipment[item.id],unit,rules,2),
          compatibilityJob:{label:customJobLabel(unit.jobs?.[0]?.name??''),art:inlineMainJobArt(unit.jobs?.[0])}}));
      return json({field,items:records,params,controls:gearControls({...gearFacets(records,{equipmentBrowse:true}),filterDefaults:params},params,'picker-gear','dossier-gear')});
    }
    if(field==='card1'||field==='card2'){
      const [index,units,archiveCards]=await Promise.all([cardIndex(),tableData('units'),tableData('vision-cards')]);
      const sub=field==='card2';
      const previewParams=new URLSearchParams({'elder-awoken':url.searchParams.get('stat-elder')==='0'?'0':'1'});
      const records=items.flatMap(item=>{
        const record=index.records[item.id];if(!record)return [];
        const model=vcForUnit(record,unit,index.conditions,index.rules);
        const card=archiveCards[item.id];
        const context={field,slot:1,params:previewParams,rules:index.rules,units,wearer:unit,members:[unit],formationSlots:[1],battleModes:[2],fit:'all',search:{}};
        const matched={...model,matchEffects:[]};
        const preview=sub?pickerCardPartyPreview(matched,card,context):null;
        const mechanics=sub?[...preview.rows.map(row=>({...row,muted:!row.activeInMode||Boolean(row.amount&&!row.recipients.length&&row.note==null),
          status:!row.activeInMode?'Other mode':row.amount&&!row.recipients.length&&row.note==null?'No confirmed recipient':''})),
          ...pickerCardPersonalPreview(matched,card,{...context,grantedActions:pickerCardGrantedActions(matched,unit,index.rules,[2])})]:
          model.effects.map(row=>vcMechanicRow(row,index.conditions,units,{muted:!row.eligible.length,
            status:row.scope?.[0]==='active'&&!row.verifiedGrant?'Wearer grant not verified':
              !row.eligible.length?'Does not apply to this unit':''}));
        return [{...model,...(vcPickerHiddenKind(record)?{pickerHidden:vcPickerHiddenKind(record)}:{}),icon:catalogIcon('vision-card-reference',item.id)||record.icon,mechanics,
          ...(sub?{subPreview:elderOnCard(card,previewParams)?'Elder Sub Card':'Standard Sub Card'}:{}),
          releaseRank:vcReleaseOrder.ranks[item.id]??null}];
      });
      const params={sort:'rarity'};
      return json({field,items:records,params,controls:vcFeaturedControls()+gearControls(
        {...vcPickerFacets(records,index.jobs),scrollCard:true,filterDefaults:params},params,'picker-vc','dossier-card')});
    }
    if(field==='esper'){
      const [{espers},boardFilters]=await Promise.all([tableData('team-rules'),esperBoardFilters()]);
      const records=items.map(item=>({...item,...esperFilterRecord(espers[item.id],boardFilters)}));
      return json({field,items:records,controls:esperFilterControls(esperFilterSettings(new URLSearchParams(),'name'),boardFilters,{picker:true,defaultSort:'name'})});
    }
    return json({field,items});
  }
  if (url.searchParams.get('statsView')==='board') return data.board?json(data.board):apiError('Equip an esper with a board first',404);
  if (url.searchParams.get('statsView')==='materia') return json(materiaCatalog(data.materia,{rarity:'UR',includeEquipped:data.report.truststones.stoneIds}));
  if (url.searchParams.get('statsView')!=='report') return apiError('Unknown stats report view',404);
  return json({slots:data.slots,html:statLoadoutResults(data),otherHtml:dossierOtherHtml(data.report.otherModifiers),offenseHtml:dossierOffenseHtml(data.report.otherModifiers),report:data.report});
}
