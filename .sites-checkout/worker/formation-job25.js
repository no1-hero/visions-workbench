const formationRecommendationRoles={dps:'DPS',healer:'Healer',tank:'Tank'};
// Exact Workshop declarations are keyed by variant, never borrowed by name.
const unitDeclaredIdentities=Object.freeze({
  UN_NIER_P_N2TB:['dps','Evasive Frontline Attacker'],
  UN_NIER_P_N2TA:['dps','Debuff-Based Tempo DPS'],
  UN_FMAM_P_BRDL:['dps','Buff-Based Tempo DPS'],
  UN_LW_P_STRN_02:['dps','Physical Bruiser'],
  UN_FFT_P_GFGR:['dps','Physical Attacker'],
  UN_FF5_P_LENA:['healer','Healing Support'],
  // Dark Raph has innate Hate and a legal Spellblade taunt; Winter is separate.
  UN_LW_P_RUFF:['tank','Hate Tank'],
  UN_LW_P_MONT:['tank','Frontline Tank'],
  UN_PRS5_P_VOLT:['dps','Evasive Duelist'],
  UN_HK_P_HORN:['dps','Mobile Frontline Breaker'],
  UN_HK_P_LACE:['dps','Evasive Duelist'],
  UN_HK_P_KNGT:['dps','Frontline Hybrid Attacker']
});
function unitKitDeclaration(unit,skills,effects,id=unit?.id,baseline=null){
  const saved=Object.hasOwn(unitDeclaredIdentities,id)?unitDeclaredIdentities[id]:null;
  if(saved)return {role:saved[0],archetype:saved[1],basis:'declared'};
  if(!unit)return {role:'',archetype:'',basis:'unclassified'};
  const commands=(baseline??[...formationDamageActions({items:{unit}},skills)]).filter(({d})=>d.type===1);
  const attacks=commands.filter(({d})=>[2,3].includes(d.eff_type)&&!d.eff_dst&&abilityDamageModifier(d)>0);
  const healing=commands.filter(({record,d})=>workshopHealingAction(record,d,effects)?.target==='ally');
  const tankTargeting=commands.some(({record,d})=>{
    const links=[...(record.effectIds?.self||[]),...(d.target===0?(record.effectIds?.target||[]):[])];
    return links.some(key=>sourceEffectFields(effects[key]).some(row=>row.type===180&&row.value>0&&!row.linkedId));
  });
  if(tankTargeting)return {role:'tank',archetype:'Hate Tank',basis:'base-kit'};
  if(healing.length&&healing.length>=attacks.length)return {role:'healer',archetype:'Healing Support',basis:'base-kit'};
  if(!attacks.length)return {role:'',archetype:'',basis:'unclassified'};
  const mag=attacks.filter(({d})=>d.atk_type===2).length,phys=attacks.filter(({d})=>d.atk_type===1).length;
  const ranged=attacks.filter(({d})=>d.atk_det===4&&Number(d.range_l)>=3).length;
  const archetype=mag>=2&&phys>=2&&Math.min(mag,phys)/attacks.length>=.30?'Hybrid Attacker':
    ranged/attacks.length>.5?'Ranged Attacker':mag>phys?'Magic Attacker':phys>mag?'Physical Attacker':'Attacker';
  return {role:'dps',archetype,basis:'base-kit'};
}
function workshopUnitRoleOptions(){
  return [...Object.entries(formationRecommendationRoles).sort(([,a],[,b])=>a.localeCompare(b,'en')),['unclassified','Not classified']];
}
function workshopUnitRoleKey(unit,skills,effects,id){
  return unitKitDeclaration(unit,skills,effects,id).role||'unclassified';
}
function workshopUnitRoleFacet(params,roleOf){
  const options=workshopUnitRoleOptions(), requested=params.get('kit-role');
  return {key:'kit-role',label:'Role',options,value:options.some(([id])=>id===requested)?requested:'',match:row=>[roleOf(row)]};
}
function unitDeclarationRows(unit,skills,effects,id=unit?.id){
  const {role,archetype}=unitKitDeclaration(unit,skills,effects,id);
  return [['Role',formationRecommendationRoles[role]||'Not classified'],['Archetype',archetype||'Not classified']];
}
const formationRecoveryEvidenceCache=new WeakMap();
function formationRecoveryEvidence(unit,skills,effects){
  if(!unit)return {heals:0,mainHeals:0,limitHeals:0,sustain:0,attack:false};
  const cached=formationRecoveryEvidenceCache.get(unit);if(cached)return cached;
  const lineage=unit.formationAbilityIds||{}, resolve=id=>unit.resolvedAbilityIds?.[id]||id;
  const main=new Set((lineage.mainActives||[]).map(resolve)),limit=resolve(lineage.limit);
  const jobs=unit.jobs||[], commands=new Map();
  for(const job of jobs.length?jobs:[null])
    for(const entry of formationDamageActions({items:{unit},combat:job?{subjob:job}:{}} ,skills))
      if(entry.d.type===1)commands.set(entry.record.id,entry);
  const memo=new Map();
  function recovery(id,seen=new Set(),depth=0){
    if(!id||seen.has(id)||depth>8)return false;
    if(memo.has(id))return memo.get(id);
    const trace=new Set(seen).add(id),skill=skills[id],d=skill?.data;
    if(d&&Number(directHpAbsorbPercent(d,skill.description))>0)return true;
    const links=skill?[...(skill.effectIds?.self||[]),...(skill.effectIds?.target||[]),
      ...(mapSequenceIndex.active[id]||[]).map(step=>step.id)]:[];
    const rows=sourceEffectFields(effects[id]);
    const found=rows.some(row=>
      (row.type===1&&[10,11,12].includes(row.calc)||row.type===501&&row.calc===30)&&
        Number.isFinite(row.value)&&row.value>0||
      row.linkedId&&recovery(row.linkedId,trace,depth+1))||links.some(link=>recovery(link,trace,depth+1));
    if(found||depth===0)memo.set(id,found);
    return found;
  }
  let heals=0,mainHeals=0,limitHeals=0,sustain=0,attack=false;
  for(const {record,d,isLimitBreak} of commands.values()){
    const isMain=main.has(record.id),isLimit=isLimitBreak||record.id===limit;
    if((isMain||isLimit)&&[2,3].includes(d.eff_type)&&!d.eff_dst&&abilityDamageModifier(d)>0)attack=true;
    const heal=workshopHealingAction(record,d,effects);
    if(heal?.target==='ally'&&(!heal.unsupported||recovery(record.id))){heals++;if(isLimit)limitHeals++;else if(isMain)mainHeals++;}
    else if(recovery(record.id))sustain++;
  }
  const innate=[...(unit.abilityIds||[]),...(unit.masteryAbilityIds||[]),...(unit.dreamEnhancements?.abilityIds||[])].map(resolve);
  for(const id of new Set(innate))if(!commands.has(id)&&recovery(id))sustain++;
  const result={heals,mainHeals,limitHeals,sustain,attack};formationRecoveryEvidenceCache.set(unit,result);return result;
}
function formationDisplayRoles(primary,recovery){
  const roles=new Set(primary?[primary]:[]);
  if(recovery.mainHeals||recovery.limitHeals)roles.add('healer');
  if(roles.has('healer')&&recovery.attack)roles.add('dps');
  return [...roles];
}
function formationKitProfile(member,skills,effects){
  const unit=member.items.unit, counts=new Map(), allyHealing=[];
  const direct=[];
  for(const {record,d,name} of formationDamageActions(member,skills)){
    if(d.type===0)continue; // normal attack isn't a kit command for this report
    if([2,3].includes(d.eff_type)&&!d.eff_dst&&abilityDamageModifier(d)>0){
      const label=spellAttackNames[d.atk_det]||(d.atk_det===0?'Untyped':'Unclassified');
      counts.set(label,(counts.get(label)||0)+1);
      direct.push({id:record.id,name,mode:({1:'physical',2:'magical'})[d.atk_type],baseStat:({1:'atk',3:'mag'})[d.atk_base],
        attackType:d.atk_det,element:d.elem_pri===1?unit.elementIds?.[0]:d.elem?.length===1?d.elem[0]:null,
        size:nativeAttackResistanceClass(d),modifier:abilityDamageModifier(d)});
    }else{
      const heal=workshopHealingAction(record,d,effects);
      if(heal?.target==='ally'&&!heal.unsupported)allyHealing.push(heal);
    }
  }
  const j25=new Set(formationAbilityRows(unit,skills).find(([label])=>label==='J25')?.[1].map(row=>row.id));
  const choices=direct.filter(row=>row.baseStat&&row.mode).sort((a,b)=>b.modifier-a.modifier||a.name.localeCompare(b.name,'en'));
  // Prioritize the recorded J25 where it is useful, then use a verified offense lane.
  const move=choices.find(row=>j25.has(row.id))||choices[0];
  // A selected subjob can change the attack mix, not the unit's role.
  const baseline=[...formationDamageActions({items:{unit}},skills)];
  const healing=baseline.filter(({record,d})=>d.type!==0&&workshopHealingAction(record,d,effects)?.target==='ally');
  const {role}=unitKitDeclaration(unit,skills,effects,unit.id,baseline);
  const recovery=formationRecoveryEvidence(unit,skills,effects);
  return {recovery,roles:formationDisplayRoles(role,recovery),attackCounts:[...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'en')),allyHealing,move,role,
    magSupport:healing.some(({record,d})=>workshopHealingAction(record,d,effects)?.kind==='mag')||role==='healer'||allyHealing.some(heal=>heal.kind==='mag')};
}
function isCoverageManEater(buff,type,calc,value,definition){
  const data=buff?.data;
  if(!data||![120,126,130].includes(type)||calc!==30||data.rate!==200||
    data.timing||data.turn||data.chktgt||data.chktiming||data.scnt||data.ecnt)return false;
  const allowedElement=masteryAudienceElement(buff);
  const restrictions=(data.conds||[]).length||(data.continues||[]).length;
  if(restrictions&&(!allowedElement||definition?.elem?.length!==1||definition.elem[0]!==allowedElement||
    (data.conds||[]).length!==1||(data.continues||[]).some(condition=>condition!==data.conds[0])))return false;
  const rows=sourceEffectFields(buff).filter(row=>row.type===type&&row.calc===calc&&row.value===value);
  return rows.length>0&&rows.every(row=>!row.linkedId&&!row.turns&&row.tags.length===1&&row.tags[0]===101);
}
function formationJob25Standing(buff,type,calc,value){
  const data=buff?.data;
  return !!data&&!data.timing&&!data.turn&&!data.chktgt&&!data.chktiming&&!data.scnt&&!data.ecnt&&
    (data.rate==null||data.rate===200)&&sourceEffectFields(buff)
      .some(row=>row.type===type&&row.calc===calc&&row.value===value&&!row.linkedId&&!row.tags.length);
}
const formationAttackIconKeys={1:'attack-slash',2:'attack-pierce',3:'attack-strike',4:'attack-missile',5:'attack-magic'};
function formationRecommendationIcon(key,move){
  const iconKey=({'atk-pct':'atk','mag-pct':'mag','agi':'spd','spr':'mnd','unit-res':'uar','area-res':'aar',
    'attack-type':formationAttackIconKeys[move?.attackType],'def-pen':move?.mode==='physical'?'def-pen':'spr-pen',
    'type-pen':({1:'slash-pen',2:'pierce-pen',3:'strike-pen',4:'missile-pen',5:'magic-pen'})[move?.attackType],
    'damage-reduction-pen':move?.mode==='physical'?'physical-dr-pen':'magic-dr-pen',
    'shape-pen':move?.size==='area'?'area-pen':'unit-pen'})[key]||key;
  if(key==='attack-element'&&move?.element>0&&elements[move.element-1])
    return elements[move.element-1].toLowerCase()+'_32.webp';
  return formationStatIcons[iconKey]||'';
}
function formationJob25Checks(profile){
  const {move,magSupport,allyHealing,recovery:evidence}=profile;
  const make=(key,name,types,calcs)=>({key,name,types,calcs});
  const row=[];
  if(move){
    const {baseStat,mode,attackType,element,size}=move;
    const physical=mode==='physical';
    row.push(make(baseStat+'-pct',baseStat.toUpperCase()+' %',[baseStat==='atk'?21:23],[2]));
    if(spellAttackNames[attackType])row.push(make('attack-type',spellAttackNames[attackType]+' Attack',[60+attackType],[1]));
    if(Number.isInteger(element)&&element>0&&elements[element-1])row.push(make('attack-element',elements[element-1]+' Attack',[41+element,50],[1]));
    row.push(make('man-eater','Man Eater vs humans',[120,physical?126:130],[30]));
    row.push(make('def-pen',permanentCombat[physical?314:319][2],[physical?314:319],[1]));
    const typePen=({1:321,2:323,3:325,4:327,5:329})[attackType];
    if(typePen)row.push(make('type-pen',permanentCombat[typePen][2],[typePen],[1]));
    row.push(make('damage-reduction-pen',permanentCombat[physical?372:373][2],[physical?372:373],[1]));
    const sizePen=size==='area'?369:368;
    row.push(make('shape-pen',permanentCombat[sizePen][2],[sizePen],[1]));
  }
  const offense=row.map(check=>({...check,roles:['dps'],group:'Offense'}));
  const recovery=[
    ...(magSupport?[make('mag-pct','MAG %',[23],[2])]:[]),
    ...(magSupport||allyHealing.length||evidence?.sustain||evidence?.heals?[make('healing-power','Healing Power',[347],[1])]:[])
  ].map(check=>check.key==='healing-power'&&evidence?.sustain&&profile.role&&profile.role!=='healer'?
    {...check,roles:['healer',profile.role],group:'Recovery',groups:{healer:'Recovery',[profile.role]:'Defense'}}:
    {...check,roles:['healer'],group:'Recovery'});
  const defense=[make('hp','Max HP',[1],[1,2]),make('def','DEF',[22],[1]),make('spr','SPR',[24],[1]),
    make('unit-res','Unit Attack Res',[310],[1]),make('area-res','Area Attack Res',[311],[1])]
    .map(check=>({...check,roles:check.key.endsWith('-res')?Object.keys(formationRecommendationRoles):['tank','healer'],group:'Defense'}));
  const checks=[...recovery,...offense,...defense,{...make('agi','AGI',[26],[1,2]),roles:Object.keys(formationRecommendationRoles),group:'Tempo'}];
  // MAG can support healing and serve as a damage stat; don't render that stat twice.
  const unique=new Map();
  for(const check of checks){
    const prev=unique.get(check.key);
    if(prev){prev.roles.push(...check.roles);prev.groups={healer:'Recovery',dps:'Offense'};}
    else unique.set(check.key,check);
  }
  return [...unique.values()].map(check=>({...check,icon:formationRecommendationIcon(check.key,move)}));
}
// Restricted wearer entries signal the card's intended audience. One genuine
// audience match is enough; a generic bonus cannot stand in for that match.
function formationRecommendationAudience(card,rules,skills){
  return [...new Set((card.data.self_buffs||[]).flatMap(entry=>{
    const id=entry.cnds_iname||entry.buff_cond;
    if(!id||[7,8].includes(skills[entry.self_buff]?.data?.type))return [];
    const restriction=rules.cardConditions[id];
    return !restriction||['units','mainjobs','jobs'].some(key=>restriction[key]?.length)?[id]:[];
  }))];
}
function formationRecommendationFitsAudience(audiences,unit,rules,mode){
  return !audiences.length||audiences.some(id=>formationWearerCondition(id,unit,rules,mode)===true);
}
// Resolve the same standing effect rows and slot scaling used for equipped coverage.
function formationJob25Options(cards,member,rules,mode,skills,effects,partyRecipients=null){
  const unit=member.items.unit, out=[];
  for(const {card,audiences} of cards){
    if(!formationRecommendationFitsAudience(audiences,unit,rules,mode))continue;
    const name=teamName(card);
    if(!name||name==='Unlocalized record')continue;
    const grants=[],coverage={};
    for(const [field,slot] of [['card1','Main'],['card2','Sub']]){
      const candidate={number:member.number,items:{unit,[field]:card},
        elder:field==='card2'&&elderOnCard(card,member.params,member.params.get(teamKey(member.number,'sub-rank')))};
      const rows=[
        ...teamCardRows([candidate],unit,rules,mode,effects,skills,true),
        ...teamPersonalCardRows(candidate,rules,mode,skills,effects,true)
      ];
      const best=new Map();
      for(const row of rows){
        if(row.note||!Number.isFinite(row.value)||row.value<=0)continue;
        const scope=row.layer.endsWith('bestowed')?'Wearer':'Party';
        const key=scope+'|'+row.type+'|'+row.calc;
        if(!best.has(key)||best.get(key).value<row.value)
          best.set(key,{type:row.type,calc:row.calc,value:row.value,slot,scope});
      }
      grants.push(...best.values());
      if(partyRecipients&&[...best.values()].some(row=>row.scope==='Party')){
        coverage[slot]=partyRecipients.map(recipient=>({
          number:recipient.number,unit:teamName(recipient.items.unit),art:partyUnitPortrait(recipient.items.unit),
          rows:recipient.number===member.number?[...best.values()].filter(row=>row.scope==='Party'):
            teamCardRows([candidate],recipient.items.unit,rules,mode,effects,skills,true)
              .filter(row=>!row.note&&Number.isFinite(row.value)&&row.value>0)
        }));
      }
    }
    if(grants.length)out.push({id:card.id,name,grants,coverage});
  }
  return out.sort((a,b)=>a.name.localeCompare(b.name,'en')||a.id.localeCompare(b.id));
}
function formationJob25Coverage(party,mode,rules,skills,effects,cardCatalog,league=false){
  const members=party.slice(0,activePartySlots(mode)).map(withoutDuplicateSelections);
  const modes=mode===4?[2,3]:[mode];
  const cards=Object.values(cardCatalog).filter(card=>rules.cards[card.id]?.length||card.data.self_buffs?.length)
    .map(card=>({card,audiences:formationRecommendationAudience(card,rules,skills)}));
  const equipped=new Set(members.flatMap(m=>[m.items.card1?.id,m.items.card2?.id]).filter(Boolean));
  return members.filter(member=>member.items.unit).map(member=>{
    const profile=formationKitProfile(member,skills,effects);
    const winners=modes.map(battleMode=>teamWinners([
      ...teamCardRows(members,member.items.unit,rules,battleMode,effects,skills,true),
      ...teamPersonalCardRows(member,rules,battleMode,skills,effects,true)
    ]).filter(row=>Number.isFinite(row.value)&&row.value>0));
    const recipients=league?members.filter(candidate=>candidate.items.unit):null;
    const available=modes.map(battleMode=>formationJob25Options(cards,member,rules,battleMode,skills,effects,recipients));
    const checks=formationJob25Checks(profile).map(({types,calcs,...check})=>{
      const matches=row=>types.includes(row.type)&&calcs.includes(row.calc);
      return {...check,modes:modes.map((battleMode,i)=>({
        name:partyModeName(battleMode),
        sources:winners[i].filter(matches).map(({source,layer,type,calc,value})=>({source,layer,type,calc,value})),
        options:available[i].flatMap(({id,name,grants,coverage})=>{
          const resolved=grants.filter(matches);
          const equippedSlot=member.items.card1?.id===id?'Main':member.items.card2?.id===id?'Sub':null;
          // Wearer-only buffs do not qualify a card or a recommendation row.
          // This uses the recipient's actual main-job/slot/mode party eligibility, not weapon type.
          const partyMatches=resolved.filter(grant=>grant.scope==='Party'&&(!equippedSlot||grant.slot===equippedSlot));
          if(!partyMatches.length)return [];
          if(!league)return [{id,name,grants:partyMatches,equipped:equipped.has(id),equippedSlot}];
          const placements=(equippedSlot?[equippedSlot]:['Main','Sub']).flatMap(slot=>{
            if(!resolved.some(row=>row.slot===slot&&row.scope==='Party'))return [];
            const actual=(coverage[slot]||[]).filter(({rows})=>rows.some(matches))
              .map(({number,unit,art})=>({number,unit,art}));
            return actual.some(row=>row.number===member.number)?[{slot,actual}]:[];
          }).sort((a,b)=>b.actual.length-a.actual.length);
          return placements.length?[{id,name,grants:resolved.filter(row=>row.scope==='Wearer'||placements.some(p=>p.slot===row.slot)),
            equipped:equipped.has(id),equippedSlot,displaySlot:placements[0].slot,recipients:placements[0].actual}]:[];
        })
      }))};
    }).filter(check=>check.modes.some(row=>row.options.length));
    return {number:member.number,id:member.items.unit.id,unit:teamName(member.items.unit),art:partyUnitPortrait(member.items.unit),profile,checks};
  });
}
function formationJob25Label(type,calc){
  return ({120:'Man Eater',126:'Physical Man Eater',130:'Magic Man Eater'})[type]||teamEffectLabel(type,calc);
}
function formationJob25Amount({type,calc,value}){
  return formationJob25Label(type,calc)+' '+teamEffectString(type,calc,value);
}
function formationCardGrantIcon(type,calc){
  if(type>=61&&type<=65&&calc===1)return formationStatIcons[formationAttackIconKeys[type-60]];
  if(type>=42&&type<=49&&calc===1&&elements[type-42])return elements[type-42].toLowerCase()+'_32.webp';
  return formationStatIcons[({1:'hp',21:'atk',22:'def',23:'mag',24:'mnd',25:'dex',26:'spd',27:'luk',120:'man-eater',126:'man-eater',130:'man-eater',
    310:'uar',311:'aar',314:'def-pen',319:'spr-pen',321:'slash-pen',323:'pierce-pen',325:'strike-pen',
    327:'missile-pen',329:'magic-pen',347:'healing-power',368:'unit-pen',369:'area-pen',
    372:'physical-dr-pen',373:'magic-dr-pen'})[type]]||'';
}
function formationJob25CardTile(card,index,stat,member,statIcon){
  const item=index[card.id]||{id:card.id,name:card.name,statValues:{}};
  const displaySlot=card.displaySlot||card.equippedSlot||(card.grants.some(grant=>grant.slot==='Main')?'Main':'Sub');
  const effects=card.grants.filter(grant=>grant.slot===displaySlot).map(({scope,slot,type,calc,value})=>{
    const label=formationJob25Label(type,calc);
    return {scope:scope==='Party'?'party':'bestowed',modeLabel:slot+' slot',name:label===stat?stat:label,
      amount:teamEffectString(type,calc,value),featured:true,statIcon:label===stat?statIcon:formationCardGrantIcon(type,calc)};
  });
  const meta={id:card.id,name:card.name,member,grants:card.grants.map(grant=>({...grant,amount:teamEffectString(grant.type,grant.calc,grant.value)}))};
  return '<div class="formation-job25-option" data-formation-equip-card="'+e(JSON.stringify(meta))+'">'+vcCatalogTileFace(item,{},'',{heading:'h4',compact:true})+
    (card.equipped?'<small class="formation-job25-equipped">Equipped</small>':'')+
    (card.recipients?'<div class="formation-card-recipient-row" role="group" aria-label="'+e(displaySlot+' party recipients: '+card.recipients.map(row=>row.unit).join(', '))+'">'+
      '<small>'+card.recipients.length+'/3</small>'+card.recipients.map(row=>row.art?
        '<img src="'+e(row.art)+'" alt="'+e(row.unit)+'" title="'+e(row.unit)+'" width="28" height="28" loading="lazy">':
        '<small>'+e(row.unit)+'</small>').join('')+'</div>':'')+
    (effects.length?vcMechanicsMarkup(effects,{compactCatalog:true}):'<small class="formation-job25-equipped">No matching effect in '+e(displaySlot.toLowerCase())+' slot</small>')+'</div>';
}
function formationRecommendationName(name){
  return name.replace(/^Dark\s+(?=Fina\b)/i,'').replace(/^(?:(?:Little|Young|King|Queen|Prince|Princess|Lord|Lady|Sir|Dame|The)\s+(?=\p{L}))+/iu,'')
    .match(/^[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/u)?.[0]||name;
}
const formationCoverageStates=[['covered','Covered'],['mode-specific','Mode-specific'],['missing','Missing']];
function formationCoverageVisual(counts,labels=formationCoverageStates){
  return '<div class="formation-coverage-visual" data-formation-coverage-visual'+(Object.values(counts).some(Boolean)?'':' hidden')+'>'+
    '<div class="formation-coverage-track" aria-hidden="true">'+formationCoverageStates.map(([key])=>
      '<span data-formation-coverage-segment="'+key+'" style="flex-grow:'+counts[key]+'"'+(counts[key]?'':' hidden')+'></span>').join('')+'</div>'+
    '<ul class="formation-coverage-legend">'+labels.map(([key,label])=>
      '<li data-formation-coverage-state="'+key+'"'+(key==='mode-specific'&&!counts[key]?' hidden':'')+'><strong>'+counts[key]+'</strong> '+label+'</li>').join('')+'</ul></div>';
}
function formationRoleButtons(){
  return [['','All roles'],...Object.entries(formationRecommendationRoles)].map(([key,name])=>
    '<button type="button" class="button client-enamel" data-formation-role-filter="'+key+'" aria-pressed="'+(key==='')+'">'+name+'</button>').join('');
}
function renderFormationJob25Coverage(party,mode,rules,skills,effects,cardCatalog,cardIndex,league=false,privateView=false){
  const members=formationJob25Coverage(party,mode,rules,skills,effects,cardCatalog,league);
  if(!members.length)return '<h2>Recommended stats</h2><p>Add a unit to see recommendations.</p>';
  const names=members.map(({unit})=>formationRecommendationName(unit));
  const groups=['Recovery','Offense','Defense','Tempo'];
  return '<header class="formation-recommendation-heading"><div><h2>Recommended stats</h2>'+
    '</div>'+
    '<div class="formation-role-options" role="group" aria-label="Filter Recommended Stats and Party Coverage by role">'+formationRoleButtons()+'</div></header>'+
    '<p data-formation-role-empty role="status" hidden>No units use that role in this Formation.</p>'+
    '<div class="formation-job25-grid">'+members.map(({number,id,unit,art,profile,checks},index)=>{
      const name=privateView?unit:names.filter(candidate=>candidate.toLowerCase()===names[index].toLowerCase()).length>1?unit:names[index];
      const {role,roles,attackCounts}=profile;
      if(privateView)checks=checks.map(check=>({...check,group:check.groups?.healer||check.group,groups:null}));
      const initial=checks.filter(check=>privateView?check.roles.some(key=>roles.includes(key)):check.roles.includes(role));
      const priority={dps:'Offense',tank:'Defense',healer:'Recovery'}[role];
      const needsAttention=new Set(initial.filter(check=>check.modes.some(row=>!row.sources.length))
        .map(check=>check.groups?.[role]||check.group));
      const startGroup=[priority,...groups].find(group=>needsAttention.has(group));
      const covered=initial.filter(check=>check.modes.every(row=>row.sources.length)).length;
      const split=initial.filter(check=>check.modes.some(row=>row.sources.length)&&!check.modes.every(row=>row.sources.length)).length;
      const attackIcon=name=>formationStatIcon(formationAttackIconKeys[Object.keys(spellAttackNames).find(key=>spellAttackNames[key]===name)]);
      const countText=attackCounts.length?attackCounts.map(([name,n])=>'<span class="formation-attack-count">'+
        attackIcon(name)+e(name+' '+n)+'</span>').join(''):'';
      const attackTotal=attackCounts.reduce((sum,[,n])=>sum+n,0);
      const attackChart=attackCounts.length>1&&attackTotal>0?'<figure class="workshop-paired-chart formation-attack-mix" data-formation-attack-chart title="Main job, selected subjob and Limit Burst">'+
        '<figcaption>Attack mix · '+attackTotal+' counted commands</figcaption><ul class="workshop-chart-rows">'+
        attackCounts.map(([type,n])=>'<li class="workshop-chart-category"><div class="workshop-chart-series" data-chart-series="current"><span class="formation-attack-count">'+attackIcon(type)+e(type)+
          '</span><meter min="0" max="'+attackTotal+'" value="'+n+'" aria-hidden="true"></meter><strong>'+n+'</strong></div></li>').join('')+'</ul></figure>':'';
      return '<article class="formation-job25-unit" data-recommendation-unit="'+e(id)+'" data-recommendation-role="'+role+'" data-recommendation-roles="'+roles.join(' ')+'">'+
        '<div class="formation-recommendation-unit-head">'+
        (art?'<span class="formation-equip-portrait"><img src="'+e(art)+'" width="88" height="88" loading="lazy" decoding="async" alt=""></span>':'')+
        '<div class="formation-recommendation-identity"><div class="formation-recommendation-name">'+
        '<h3 title="'+e(unit)+'"><span aria-hidden="true">'+e(name)+'</span><span class="vc-mechanics-sr-only">'+e(unit)+'</span></h3>'+
        (roles.length?'<span class="formation-role-label">'+e(roles.map(key=>formationRecommendationRoles[key]).join(' / '))+'</span>':'')+'</div>'+
        (!attackChart&&countText?'<p class="formation-recommendation-attack" title="Main job, selected subjob and Limit Burst"><strong class="vc-mechanics-sr-only">Attack mix</strong> '+countText+'</p>':'')+'</div></div>'+attackChart+
        '<div class="formation-recommendation-coverage">'+
        '<p data-formation-role-coverage data-split-mode="'+(mode===4?'true':'false')+'">'+(initial.length?covered+' of '+initial.length+' stats covered'+(mode===4?' in both modes':''):'No verified stat recommendations')+'</p>'+
        formationCoverageVisual({'covered':covered,'mode-specific':split,'missing':initial.length-covered-split})+'</div>'+
        '<div class="formation-job25-checks">'+groups.map(group=>{
          const groupChecks=checks.filter(check=>check.group===group||Object.values(check.groups||{}).includes(group));
          if(!groupChecks.length)return '';
          const activeChecks=groupChecks.filter(check=>(privateView?check.roles.some(key=>profile.roles.includes(key)):check.roles.includes(role))&&(check.groups?.[role]||check.group)===group);
          const done=activeChecks.filter(check=>check.modes.every(row=>row.sources.length)).length;
          return '<section class="formation-stat-group" data-formation-stat-group="'+group+'"'+
            (group===startGroup?' data-formation-start-here':'')+(activeChecks.length?'':' hidden')+'>'+
            '<h4>'+group+' '+
            '<small data-formation-group-coverage title="Covered in all selected modes">'+done+'/'+activeChecks.length+'</small></h4>'+groupChecks.map(check=>{
            const roles=check.roles.filter(key=>(check.groups?.[key]||check.group)===group);
            if(!roles.length)return '';
            const active=check.modes.filter(row=>row.sources.length);
            const status=active.length===check.modes.length?'covered':active.length?'mode-specific':'missing';
            const label=status==='covered'?'Covered':status==='missing'?'Missing':'Mode-specific';
            const same=check.modes.length>1&&JSON.stringify([check.modes[0].sources,check.modes[0].options])===
              JSON.stringify([check.modes[1].sources,check.modes[1].options]);
            const modes=same?[{...check.modes[0],name:'Arena and Guild War'}]:check.modes;
            // A MAG row can have a role-dependent group. Use a distinct key only in the second group.
            const key=number+':'+e(check.key)+(group===check.group?'':':'+group.toLowerCase());
            return '<details class="formation-job25-check" data-job25-key="'+key+'" data-job25-state="'+status+'" data-job25-roles="'+roles.join(' ')+'"'+(roles.includes(role)||privateView&&roles.some(key=>profile.roles.includes(key))?'':' hidden')+'>'+
              '<summary><span class="formation-recommendation-stat-label">'+(check.icon?'<img class="formation-stat-icon" src="/art/'+e(check.icon)+'" alt="" width="16" height="16" loading="lazy">':'')+e(check.name)+(privateView?'<small class="formation-recommendation-role-tags">'+e(roles.map(key=>formationRecommendationRoles[key]).join(' · '))+'</small>':'')+'</span><strong>'+label+'</strong></summary>'+
              (check.icon==='stat-area-pen.svg'?'<p class="formation-mechanic-reference">'+areaPenLink('How Area Pen works',id.toLowerCase().replaceAll('_','-'))+'</p>':'')+
              modes.map(({name,sources,options})=>'<div><small>'+e(name)+'</small>'+(sources.length?
                '<ul>'+sources.map(row=>'<li>'+e([row.layer,row.source,formationJob25Amount(row)].join(' · '))+'</li>').join('')+'</ul>':
                '<p>No eligible equipped Vision Card source.</p>')+(options.length?
                (privateView?'<details class="formation-rec-options" data-job25-list="'+e(name)+'"><summary>':'<p class="formation-job25-card-count">')+options.length+(options.length===1?' eligible card':' eligible cards')+(privateView?'</summary>':'</p>')+
                (league?[3,2,1].map(count=>{
                  const group=options.filter(card=>card.recipients?.length===count);
                  return group.length?'<section class="formation-card-coverage-group" data-formation-party-coverage="'+count+'"><h5>'+
                    count+' of 3 party recipients</h5><div class="formation-job25-options">'+group.map(card=>formationJob25CardTile(card,cardIndex,check.name,number,check.icon)).join('')+'</div></section>':'';
                }).join(''):'<div class="formation-job25-options">'+options.map(card=>formationJob25CardTile(card,cardIndex,check.name,number,check.icon)).join('')+'</div>')+(privateView?'</details>':''):'<p>No eligible cards for this mode.</p>')+'</div>').join('')+'</details>';
          }).join('')+'</section>';
        }).join('')+'</div></article>';
    }).join('')+'</div>';
}

// Read-only, archive-backed Vision Card swap. Preserve the live Formation
// aggregator's layer and duplicate rules; Raw/card stats are not included.
function formationCardSwapForecast(members,destination,field,card,mode,rules,skills,effects){
  const battleModes=mode===4?[2,3]:[mode];
  const prior=members.map(withoutDuplicateSelections);
  const next=prior.map(member=>member.number!==destination?member:{...member,items:{...member.items,[field]:card},
    elder:field==='card2'?elderOnCard(card,member.params,member.params.get(teamKey(destination,'sub-rank'))):member.elder});
  const profile=prior.filter(member=>member.items.unit);
  const byUnit=profile.map(member=>{
    const kit=formationKitProfile(member,skills,effects);
    const relevant=formationJob25Checks(kit).filter(check=>check.roles.includes(kit.role));
    const rows=(party,battleMode)=>{
      const m=party.find(row=>row.number===member.number);
      return [...teamCardRows(party,m.items.unit,rules,battleMode,effects,skills,true),
        ...teamPersonalCardRows(m,rules,battleMode,skills,effects,true)].filter(row=>!row.note&&Number.isFinite(row.value));
    };
    const group=rows=>{
      const out=new Map();
      for(const row of teamWinners(rows)){
        const key=row.type+'|'+row.calc;
        const existing=out.get(key)||{type:row.type,calc:row.calc,value:0,sources:[]};
        existing.value+=row.value;
        existing.sources.push(row.layer+' · '+row.source);
        out.set(key,existing);
      }
      return out;
    };
    const modes=battleModes.map(battleMode=>{
      const before=group(rows(prior,battleMode)),after=group(rows(next,battleMode));
      const keys=new Set([...before.keys(),...after.keys()]);
      const changes=[...keys].flatMap(key=>{
        const a=before.get(key),b=after.get(key),r=b||a;
        const from=a?.value||0,to=b?.value||0;
        const label=formationJob25Label(r.type,r.calc);
        return label&&from!==to?[{key,label,from,to,fromText:teamEffectString(r.type,r.calc,from),
          toText:teamEffectString(r.type,r.calc,to),better:to>from,
          roleRelevant:relevant.some(check=>check.types.includes(r.type)&&check.calcs.includes(r.calc)),
          before:a?.sources||[],after:b?.sources||[]}]:[];
      }).sort((a,b)=>Number(b.roleRelevant)-Number(a.roleRelevant)||a.label.localeCompare(b.label,'en'));
      const grants=rows(next,battleMode).filter(row=>row.cardId===card.id&&row.layer.startsWith(field==='card1'?'Main VC':'Sub VC'))
        .flatMap(row=>{const label=formationJob25Label(row.type,row.calc);
          return label?[{key:row.layer+'|'+row.type+'|'+row.calc,label,scope:row.layer.endsWith('bestowed')?'Wearer':'Party',
            amount:teamEffectString(row.type,row.calc,row.value)}]:[];});
      return {mode:partyModeName(battleMode),changes,grants};
    });
    return {slot:member.number,name:teamName(member.items.unit),modes};
  });
  return {card:{id:card.id,name:teamName(card)},slot:destination,field,units:byUnit};
}
