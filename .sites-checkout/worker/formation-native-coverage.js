// Report provenance only. An imported Mastery replacement is not a native
// effect of the receiving unit. Recognize an owner only when the record
// names that exact variant and the variant also carries the same record.
function formationMasteryEchoIndex(records,skills){
  const owners=new Map();
  const identifiers=unit=>unit?.masteryAbilityIds??unit?.archive?.masteryAbilityIds??[];
  for(const unit of records){
    const match=/^UN_(.+?)_P_(.+)$/.exec(unit.id??'');
    if(!match)continue;
    const base='SK_MA_'+match[1]+'_'+match[2];
    for(const id of identifiers(unit)){
      const tail=id.startsWith(base)?id.slice(base.length):null;
      if(tail===null||tail&&!/^_(?:2|3|4)$/.test(tail)||skills[id]?.data?.slot!==7)continue;
      if(!owners.has(id))owners.set(id,new Set());
      owners.get(id).add(unit.id);
    }
  }
  const cache=new Map();
  return unit=>{
    if(cache.has(unit.id))return cache.get(unit.id);
    const blocked=new Set();
    for(const mastery of identifiers(unit)){
      const owner=owners.get(skills[mastery]?.patchSourceId??mastery);
      if(owner?.size!==1||owner.has(unit.id))continue;
      for(const replacement of skills[mastery]?.data?.replace??[])
        if(replacement.skill_after)blocked.add(replacement.skill_after);
    }
    cache.set(unit.id,blocked);
    return blocked;
  };
}
function formationCoverageReportAbility(unit,raw,echoes){
  const resolved=unit.resolvedAbilityIds?.[raw]||raw;
  if(!echoes?.has(resolved))return resolved;
  return echoes.has(raw)?null:raw;
}
// This report identifies archived options, not battle sequences or guaranteed uptime.
function formationNativeCoverage(unit,skills,effects,mode,echoes){
  const removals=new Map(), overlap=new Map();
  const add=(key,source)=>{if(!removals.has(key))removals.set(key,source);};
  const ids=[...new Set([...(unit?.archive?.abilityIds??unit?.abilityIds??[]),...(unit?.formationAbilityIds?.mainActives??[]),unit?.formationAbilityIds?.limit].filter(Boolean))];
  if(!Array.isArray(ids)||!ids.length)return {known:false,removals,overlap};
  let known=true;
  const entries=[...new Set(ids)].map(id=>({id:formationCoverageReportAbility(unit,id,echoes),original:id}));
  for(const {id,original} of entries){
    if(!id)continue;
    const record=skills[id]||skills[original];
    if(!record?.data){known=false;continue;}
    const d=record.data;
    const base=skills[original]?.data??d;
    if(base.type!==1||![1,2,6].includes(base.slot)&&original!==unit.formationAbilityIds?.limit)continue;
    const name=abilityNames[id]||abilityNames[original]||record.name;
    if(!name||name===id)continue;
    for(const row of damageMoveRemovals(record,effects)){
      if(row.conditional)continue;
      if(row.effect==='barrier')add('barrier:'+row.scope,name);
      else if(['reraise','courage','haste','protect','shell','dispel'].includes(row.effect))add(row.effect,name);
    }
    for(const seal of damageMoveSeals(record,effects)){
      const key='seal:'+seal.effect;
      if(!seal.conditional&&Object.hasOwn(formationCoverageLabels,key))add(key,name+' ('+seal.turns+'T on contact)');
    }
    for(const linked of formationCoverageLinkedSeals(record,skills,effects)){
      const key="seal:"+linked.effect; if(Object.hasOwn(formationCoverageLabels,key))add(key,name+" ("+linked.turns+"T; "+linked.trigger+")");
    }
    // Shared archive record + identical action targeting are positive evidence
    // of matching effect values, not proof that two casts are redundant.
    if(![2,10].includes(d.target))continue;
    for(const effectId of new Set(record.effectIds?.target??[])){
      const effect=effects[effectId];
      if(!effect?.data)continue;
      for(const row of sourceEffectFields(effect)){
        if(![95,105,106,113,104].includes(row.type)||![1,11,30].includes(row.calc)||row.linkedId||
          !row.turns||row.conditions.length||row.tags.length||effect.data.chktgt)continue;
        const typeName={95:'Haste',105:'Protect',106:'Shell',113:'Courage',104:'Reraise'}[row.type];
        const key=JSON.stringify([effectId,row.type,d.target,d.range??null,d.area??null,d.reach??null]);
        if(!overlap.has(key))overlap.set(key,{typeName,turns:row.turns,name});
      }
    }
  }
  return {known,removals,overlap};
}
const formationCoverageLabels={'barrier:any':'Barrier Break (any type)','barrier:all':'All-type Barrier Break','barrier:physical':'Break Physical Barrier','barrier:magical':'Break Magic Barrier',
  reraise:'Remove Reraise',courage:'Remove Courage',haste:'Remove Haste',protect:'Remove Protect',shell:'Remove Shell',dispel:'Dispel All Buffs',
  'seal:barrierBreak':'Seal Barrier Destruction','seal:courage':'Seal Courage Removal','seal:reraise':'Seal Reraise Removal',
  'seal:haste':'Seal Haste Removal','seal:protect':'Seal Protect Removal','seal:shell':'Seal Shell Removal','seal:dispel':'Seal Remove All Buffs',
  'seal:followUp':'Seal Follow-up','seal:hpAbsorption':'Seal HP Absorption'};
function formationCoverageMatch(removals,key){
  const options=key==='barrier:any'?['barrier:all','barrier:physical','barrier:magical']:
    key==='barrier:physical'||key==='barrier:magical'?[key,'barrier:all']:[key];
  const scope=options.find(option=>removals.has(option));
  return scope?{scope,move:removals.get(scope)}:null;
}
function formationCoverageCovers(removals,key){return !!formationCoverageMatch(removals,key);}
function formationSwapGroups(params){
  const allowed=new Set(rosterJobGroupLabels());
  return [...new Set(params.getAll('swap-group').slice(0,40))].filter(group=>allowed.has(group));
}
function formationSwapCardProof(members,outgoing,unit,rules,mode,effects,skills){
  if(members.length!==3||members.some(row=>!row.items.unit||row.errors?.length))return false;
  const party=members.map(withoutDuplicateSelections);
  const cards=party.flatMap(row=>['card1','card2'].map(field=>row.items[field]?.id));
  if(cards.length!==6||cards.some(id=>!id)||new Set(cards).size!==6)return false;
  return (mode===4?[2,3]:[mode]).every(battleMode=>party.every(owner=>{
    const candidate=owner.number===outgoing.number?{...owner,items:{...owner.items,unit}}:owner;
    const rows=teamCardRows([candidate],unit,rules,battleMode,effects,skills,true);
    return ['Main VC','Sub VC'].every(layer=>rows.some(row=>row.layer===layer&&!row.note&&Number.isFinite(row.value)&&row.value>0));
  }));
}
function renderFormationNativeCoverage(members,records,equipment,rules,skills,effects,mode,league,commander,params=new URLSearchParams(),cards={},espers={}){
  const groups=formationSwapGroups(params);
  const goalGroups=[['Break and strip',['barrier:all','courage','reraise','haste','protect','shell','dispel']],
    ['Seals (prevent removal)',['seal:barrierBreak','seal:courage','seal:reraise','seal:haste','seal:protect','seal:shell','seal:dispel']],
    ['Seals (prevent effects)',['seal:followUp','seal:hpAbsorption']]];
  const lookupGroups=[['Break and strip',['barrier:any','barrier:physical','barrier:magical',...goalGroups[0][1]]],...goalGroups.slice(1)];
  const goals=lookupGroups.flatMap(([,options])=>options);
  const requested=params.get('swap-goal'),key=goals.includes(requested)?requested:'barrier:any';
  const goal=formationCoverageLabels[key];
  const occupied=members.filter(member=>member.items.unit);
  const ownGroups=new Set(occupied.flatMap(member=>unitJobGroups(member.items.unit)));
  const groupOrder=group=>groups.includes(group)?0:ownGroups.has(group)?1:2;
  const goalPicker='<div data-native-swap-config><div class="pc-goal-options" aria-label="Coverage goal">'+
    lookupGroups.map(([label,options])=>'<fieldset><legend>'+e(label)+'</legend>'+options.map(value=>
      '<label class="pc-goal-chip"><input type="radio" name="pc-coverage-goal" data-swap-goal value="'+e(value)+'"'+(value===key?' checked':'')+'><span>'+e(formationCoverageLabels[value])+'</span></label>').join('')+'</fieldset>').join('')+
    '</div></div>';
  const groupPicker='<fieldset class="pc-swap-groups" data-swap-group-picker><legend>Allowed swap groups</legend><div class="pc-filter-chips">'+
    rosterJobGroupLabels().slice().sort((a,b)=>groupOrder(a)-groupOrder(b)||a.localeCompare(b,'en')).map(group=>
      '<label class="pc-goal-chip" title="'+e(group+(ownGroups.has(group)?' · On team':''))+'"'+(ownGroups.has(group)?' data-pc-team-group':'')+'><input type="checkbox" data-swap-group aria-label="'+e(group+(ownGroups.has(group)?' · On team':''))+'" value="'+e(group)+'"'+
      (groups.includes(group)?' checked':'')+'><span class="pc-swap-group-icon" aria-hidden="true">'+jobGroupIcon(group,true)+(ownGroups.has(group)?'<span class="pc-team-group-mark">●</span>':'')+'</span></label>').join('')+'</div></fieldset>';
  const memo=new Map(), echoes=formationMasteryEchoIndex(records,skills);
  const read=unit=>{
    if(!memo.has(unit.id))memo.set(unit.id,formationNativeCoverage(unit,skills,effects,mode,echoes(unit)));
    return memo.get(unit.id);
  };
  const rows=occupied.map(member=>({member,unit:member.items.unit,...read(member.items.unit)}));
  const selectedSlot=Number(params.get('swap-out'));
  const outgoingRow=rows.find(row=>row.member.number===selectedSlot);
  const outgoingPicker='<fieldset class="pc-swap-out"><legend>Who would you replace?</legend><div class="pc-filter-chips">'+
    '<label class="pc-goal-chip"><input type="radio" name="pc-outgoing-unit" data-swap-out value=""'+(!outgoingRow?' checked':'')+'><span>Just look up units</span></label>'+
    rows.map(({unit,member})=>'<label class="pc-goal-chip"><input type="radio" name="pc-outgoing-unit" data-swap-out value="'+member.number+'"'+
      (selectedSlot===member.number?' checked':'')+'><span>'+formationCoveragePortrait(unit)+' '+e(teamName(unit))+' <small>'+e(itemRarities[unit.rarityId]||'')+'</small></span></label>').join('')+'</div></fieldset>';
  const names=row=>teamName(row.unit);
  const lines=(items,empty)=>items.length?'<ul>'+items.map(line=>'<li>'+e(line)+'</li>').join('')+'</ul>':'<p>'+e(empty)+'</p>';
  const shared=new Map();
  for(const row of rows)for(const [key,{name,...entry}] of row.overlap){
    if(!shared.has(key))shared.set(key,{...entry,sources:[]});
    shared.get(key).sources.push(names(row)+' · '+name);
  }
  const overlaps=[...shared.values()].filter(row=>row.sources.length>1).slice(0,6).map(row=>
    row.typeName+' ('+row.turns+' turns): '+row.sources.join('; ')+'. Potential overlap; matching recipients and real cast windows are not verified.');
  const covering=rows.filter(row=>formationCoverageCovers(row.removals,key));
  const scoped=rows.flatMap(row=>[...row.removals].filter(([k])=>k.startsWith('barrier:')&&k!==key).map(([k,name])=>names(row)+' · '+name+' ('+formationCoverageLabels[k]+')'));
  const taken=new Set([...rows.map(row=>row.unit.id),commander].filter(Boolean));
  const candidates=records.filter(unit=>unit.jobs?.length&&!taken.has(unit.id)&&
    (league?wbelRoster[unit.id]?.eligible===true:Number.isInteger(unit.cost)&&unit.workshop?.slug&&catalog.get(unit.workshop.slug)&&
      !isCustomRosterUnit(catalog.get(unit.workshop.slug))&&!groupFor(catalog.get(unit.workshop.slug))));
  const maxExtraCost=25;
  const effectCostFits=(from,to)=>Number.isInteger(from)&&Number.isInteger(to)&&to<=from+maxExtraCost;
  const providers=candidates.flatMap(unit=>{
    if(outgoingRow&&!league&&!effectCostFits(outgoingRow.unit.cost,unit.cost))return [];
    const unitGroups=unitJobGroups(unit);
    if(groups.length&&!unitGroups.some(group=>groups.includes(group)))return [];
    const match=formationCoverageMatch(read(unit).removals,key);
    return match?[{unit,unitGroups,...match,teamGroup:unitGroups.some(group=>ownGroups.has(group))}]:[];
  }).sort((a,b)=>Number(b.teamGroup)-Number(a.teamGroup)||teamName(a.unit).localeCompare(teamName(b.unit),'en'));
  const outgoingRole=outgoingRow?unitKitDeclaration(outgoingRow.unit,skills,effects).role:null;
  const providerWarning=unit=>{
    if(!outgoingRow)return '';
    const checks=[],role=unitKitDeclaration(unit,skills,effects).role;
    if(!role||!outgoingRole)checks.push('Kit role not verified');
    else if(role!==outgoingRole)checks.push('Different kit role');
    if(!league&&Number.isInteger(outgoingRow.unit.cost)&&unit.cost>outgoingRow.unit.cost){
      const extra=unit.cost-outgoingRow.unit.cost;
      checks.push('+'+extra+' unit cost · additional investment');
    }
    return checks.length?'<small class="pc-provider-warning">'+e(checks.join(' · '))+'</small>':'';
  };
  const providerList='<section class="pc-effect-providers"><h4>Other units with this effect <small>'+providers.length+'</small></h4>'+
    (providers.length?'<p>Kit matches'+(groups.length?' in the chosen groups':'')+(outgoingRow&&!league?' within +25 unit cost':'')+'; not checked as swaps.</p><ul class="pc-kit-sources">'+providers.slice(0,8).map(({unit,unitGroups,move,scope})=>
      '<li>'+formationCoveragePortrait(unit)+'<div><span>'+e(teamName(unit))+' <small>'+e([itemRarities[unit.rarityId],...unitGroups].filter(Boolean).join(' · '))+'</small></span><strong>'+e(move)+'</strong>'+
      (scope.startsWith('barrier:')?'<small>'+e(formationCoverageLabels[scope])+'</small>':'')+providerWarning(unit)+'</div></li>').join('')+'</ul>'+
      (providers.length>8?'<p>Showing 8 of '+providers.length+'. Select a job group to narrow the list.</p>':''):'<p>No archived kit match'+(groups.length?' in the chosen groups':'')+'.</p>')+'</section>';
  let advice='<p>No eligible replacement for this slot under its role, group or six-card fit, and cost rules. Kit matches are listed separately.</p>';
  if(outgoingRow&&members.some(member=>member.errors?.length)){
    advice='<p>Fix the current Formation errors before checking a swap.</p>';
  }else if(outgoingRow&&league&&rows.some(row=>wbelRoster[row.unit.id]?.eligible!==true||!Number.isInteger(wbelRoster[row.unit.id]?.cost))){
    advice='<p>Swap withheld: one or more current units lack verified WBEL eligibility or cost.</p>';
  }else if(outgoingRow){
    const baselineRoles=new Map([[outgoingRow.unit.id,outgoingRole]]);
    let selected=null;
    const alternatives=[];
    for(const unit of candidates){
      const added=read(unit);
      const match=formationCoverageMatch(added.removals,key);
      if(!match)continue;
      const {scope,move}=match;
      const role=unitKitDeclaration(unit,skills,effects).role;
      if(!role)continue;
      for(const outgoing of [outgoingRow]){
        if(baselineRoles.get(outgoing.unit.id)!==role||!league&&!effectCostFits(outgoing.unit.cost,unit.cost))continue;
        const matches=unitJobGroups(unit).filter(group=>groups.includes(group));
        const fit=matches.length?'Selected group: '+matches.join(', '):formationSwapCardProof(members,outgoing.member,unit,rules,mode,effects,skills)?'Verified 6/6 equipped Vision Cards':null;
        if(!fit)continue;
        const others=rows.filter(row=>row!==outgoing);
        const lost=[...outgoing.removals.keys()].filter(k=>!formationCoverageCovers(added.removals,k)&&
          !others.some(row=>formationCoverageCovers(row.removals,k)));
        const score=lost.length;
        if(league){
          alternatives.push({slot:outgoing.member.number,from:outgoing.unit.id,to:unit.id,rarityGap:unit.rarityId===outgoing.unit.rarityId?0:1,
            fromName:names(outgoing),toName:teamName(unit),fromArt:partyUnitPortrait(outgoing.unit),toArt:partyUnitPortrait(unit),move,goal:scope.startsWith("barrier:")?formationCoverageLabels[scope]:goal,fit,lost:lost.map(k=>formationCoverageLabels[k]),role:formationRecommendationRoles[role]});
        }else {
          const rarityGap=unit.rarityId===outgoing.unit.rarityId?0:1;
          if(!selected||rarityGap<selected.rarityGap||rarityGap===selected.rarityGap&&(score<selected.score||score===selected.score&&unit.cost<selected.unit.cost))
            selected={outgoing,unit,move,scope,lost,score,role,fit,rarityGap};
        }
      }
    }
    if(league){
      alternatives.sort((a,b)=>a.lost.length-b.lost.length||
        (wbelRoster[a.to].cost-wbelRoster[a.from].cost)-(wbelRoster[b.to].cost-wbelRoster[b.from].cost)||a.toName.localeCompare(b.toName,'en'));
      const serialized=JSON.stringify(alternatives.slice(0,120)).replaceAll('<','\\u003c');
      advice='<div data-native-wbel-swap><p>Validating possible swaps against the current WBEL draft core, flex usage and event cap in this browser.</p></div>'+
        '<script type="application/json" data-native-wbel-candidates>'+serialized+'</script>';
    }else if(selected){
      const {outgoing,unit,move,scope,lost,role,fit}=selected;
      const unitLabel=unit=>[itemRarities[unit.rarityId],...unitJobGroups(unit)].filter(Boolean).join(' · ');
      const identity=(unit,caption)=>'<div class="pc-swap-person">'+formationCoveragePortrait(unit)+'<div><small>'+e(caption)+'</small><strong>'+e(teamName(unit))+'</strong><small>'+e(unitLabel(unit))+'</small></div></div>';
      const delta=unit.cost-outgoing.unit.cost;
      const capText=params.get('swap-cost-cap')??'', cap=/^\d{1,4}$/.test(capText)?Number(capText):null;
      const capScope=params.get('swap-cost-scope');
      let budget='';
      if(cap!==null&&['units','total','totalWithEspers'].includes(capScope)){
        const costs=formationCostSummary(members);
        const target=costs[capScope]+delta;
        const partial=costs.missingUnits||(capScope!=='units'&&costs.missingCards)||(capScope==='totalWithEspers'&&costs.missingEspers);
        const over=target-cap;
        const message='Projected cost with the rest of the loadout unchanged: '+target+' / '+cap+(partial?' (partial)':'')+
          (over>0?' · '+(partial?'at least ':'')+over+' over the limit.':partial?' · Fit not verified.':over===0?' · At the limit.':' · '+(-over)+' remaining.');
        let cutMarkup='';
        if(over>0&&!partial){
          const cuts=[];
          for(const peer of rows.filter(x=>x!==outgoing)){
            if(capScope!=='units'){
              for(const field of (capScope==='totalWithEspers'?['card1','card2','esper']:['card1','card2'])){
                const item=peer.member.items[field];
                if(!item||peer.member.loadoutConflicts?.[field])continue;
                const saving=field==='esper'?item.cost:item.data?.cost;
                if(Number.isInteger(saving)&&saving>0)cuts.push({slot:peer.member.number,cost:saving,label:'Unequip '+(item.name||item.data?.name||item.id)+' from '+teamName(peer.unit),groups:[(field==='esper'?'Esper':'Vision Card')+' effects']});
              }
            }
            if(capScope==='units'){
              const peers=candidates.filter(next=>next.id!==unit.id&&next.cost<peer.unit.cost&&
                unitKitDeclaration(next,skills,effects).role===unitKitDeclaration(peer.unit,skills,effects).role&&
                unitJobGroups(next).some(group=>unitJobGroups(peer.unit).includes(group))&&
                [...peer.removals.keys()].every(k=>formationCoverageCovers(read(next).removals,k)||
                  formationCoverageCovers(read(unit).removals,k)||rows.some(x=>x!==peer&&x!==outgoing&&formationCoverageCovers(x.removals,k))));
              for(const next of peers)cuts.push({slot:peer.member.number,cost:peer.unit.cost-next.cost,label:teamName(peer.unit)+' → '+teamName(next),groups:['Recheck equipment, bestowed effects and matchup']});
            }
          }
          const suggestions=[];
          for(let i=0;i<cuts.length;i++){
            const a=cuts[i];if(a.cost>=over){suggestions.push([a]);continue;}
            for(let j=i+1;j<cuts.length;j++){const b=cuts[j];if(a.cost+b.cost>=over&&capScope!=='units')suggestions.push([a,b]);}
          }
          const saving=items=>items.reduce((n,x)=>n+x.cost,0);
          suggestions.sort((a,b)=>a.length-b.length||saving(a)-saving(b));
          cutMarkup=suggestions.length?'<h5>Ways to fit the cap</h5><ul class="pc-budget-cuts">'+suggestions.slice(0,3).map(items=>'<li>'+e(items.map(x=>x.label+' (−'+x.cost+')').join(' + '))+' · <strong>'+(target-saving(items))+' / '+cap+'</strong><small> · '+e([...new Set(items.flatMap(x=>x.groups))].join('; '))+'</small></li>').join('')+'</ul>':'<p>No verified one- or two-slot cut fits this budget. Free up '+over+' cost or choose a cheaper alternative.</p>';
        }
        budget='<section class="pc-swap-budget"><p>'+e(message)+'</p>'+cutMarkup+'</section>';
      }
      advice='<article class="pc-effect-swap" data-effect-candidate="'+e(unit.id)+'" data-effect-slot="'+outgoing.member.number+'"><div class="pc-effect-swap-pair">'+identity(outgoing.unit,'Slot '+outgoing.member.number)+'<span aria-hidden="true">→</span>'+identity(unit,'Alternative')+'</div>'+
        '<ul class="pc-effect-swap-chips"><li>✓ '+e(scope.startsWith('barrier:')?formationCoverageLabels[scope]:goal)+' <strong>'+e(move)+'</strong></li><li>'+e(fit)+'</li><li>Same role: '+e(formationRecommendationRoles[role])+'</li><li>Cost '+outgoing.unit.cost+' → '+unit.cost+(delta>0?' (+'+delta+' additional investment)':'')+'</li></ul>'+budget+
        (lost.length?'<ul class="pc-effect-swap-chips pc-effect-loss">'+lost.map(k=>'<li>− '+e(formationCoverageLabels[k])+' <small>Only source lost</small></li>').join('')+'</ul>':'<p>No unique tracked effect lost.</p>')+
        '<p class="pc-foot">Preview only. Check the loadout and matchup before swapping.</p></article>';

    }
  }
  const decision=renderFormationCoverageDecision(members,records,rules,skills,effects,mode,league,params,cards,echoes,espers,equipment,goalGroups);
  const selectedSources=covering.map(row=>'<li>'+formationCoveragePortrait(row.unit)+'<div><span>'+e(names(row))+'</span><strong>'+e(formationCoverageMatch(row.removals,key)?.move)+'</strong>'+(key==='barrier:any'?'<small>'+e(formationCoverageLabels[formationCoverageMatch(row.removals,key)?.scope])+'</small>':'')+'</div></li>');
  const heading='<header class="formation-recommendation-heading"><div><h2 id="formation-coverage" tabindex="-1" data-pc-title>Party Coverage</h2><p>Shows what your team brings. Load an opponent in Matchup Lab to see which effects answer that team.</p></div></header>';
  if(!occupied.length)return '<div data-native-coverage>'+heading+'<p>Add a unit to inspect party coverage.</p></div>';
  const noSource=key==='barrier:all'?'No all-type Barrier Break verified.':'No '+goal+' verified.';
  return '<div data-native-coverage>'+heading+(decision?.body||'')+'<section class="pc-advanced pc-kit-workbench" aria-label="Look up alternatives by effect"><h3>Look up alternatives by effect</h3>'+
    '<p>Find a source for a specific effect. This is a kit lookup, not a recommendation for the whole team. It does not verify equipped skills or turn timing.</p>'+
    goalPicker+'<div class="pc-selected-sources">'+(selectedSources.length?'<h4>'+e(goal)+' already represented on this team</h4>':'')+
    (selectedSources.length?'<ul class="pc-kit-sources">'+selectedSources.join('')+'</ul>':'<p>'+e(noSource)+(rows.some(row=>!row.known)?' Some archive abilities are incomplete.':'')+'</p>')+
    (key==='barrier:all'&&scoped.length?'<h5>Type-specific Barrier Break</h5>'+lines(scoped,''):'')+'</div>'+
    outgoingPicker+(outgoingRow?'<div class="pc-swap-answer"><h4>Alternatives for '+e(teamName(outgoingRow.unit))+'</h4><div data-native-swap-result>'+advice+'</div></div>':'')+
    groupPicker+providerList+(overlaps.length?'<h3>Effect overlap</h3>'+lines(overlaps,''):'')+
    '</section>'+(decision?.history||'')+'</div>';

}

// WOTV-Stats: manually verified fresh-team 3★ rows, by region and observed
// battle-log date. These are limited observed windows, not historical peaks.
const formationCoverageHistory=[
 {region:'GL',date:'2025-05-29',ids:['UN_LW_P_STRN_02','UN_FF5_P_BATZ','UN_LW_P_HLNA_03'],ranks:[506,506,506,506],example:[['UN_LW_S_ODIN','VC_LW_LCIO_02','VC_FF14_MV3'],['UN_LW_S_BHMT','VC_LW_MDEN','VC_LW_BAHM_01'],['UN_LW_S_BAHM','VC_FF14_MV6','VC_LW_GRZA_01']],url:'https://www.wotv-stats.com/#/unit/201'},
 {region:'JP',date:'2026-05-15',ids:['UN_LW_P_STRN_02','UN_FF5_P_BATZ','UN_LW_P_JEDN'],ranks:[254],example:[['UN_LW_S_ODIN','VC_LW_LCIO_02','VC_FF14_MV3'],['UN_LW_S_BHMT','VC_LW_BAHM_01','VC_FFT_MV1'],['UN_LW_S_ANIM_01','VC_LW_BAHM','VC_LW_JEDN_01']],url:'https://www.wotv-stats.com/jp#/unit/201'}
];
function formationCoverageRankWeight(rank){
  return !Number.isInteger(rank)||rank<1?null:rank<=10?100:rank<=50?50:rank<=500?1:.5;
}
function formationCoveragePortrait(record,kind='unit'){
  const art=kind==='unit'?partyUnitPortrait(record):kind==='espers'?catalogIcon('esper-battle',record.id):catalogIcon(kind,record.id);
  const name=teamName(record);
  return '<span class="pc-portrait" title="'+e(name)+'">'+(art?
    '<img src="'+e(art)+'" width="38" height="38" alt="'+e(name)+'" loading="lazy">':
    '<span role="img" aria-label="'+e(name)+'">'+e(name.slice(0,2))+'</span>')+'</span>';
}
function formationCoverageProfiles(unit,skills,effects){
  return unitKitDeclaration(unit,skills,effects);
}
function formationCoverageLinkedSeals(record,skills,effects){
  const out=[];
  for(const ref of new Set([...(record.effectIds?.self??[]),...(record.effectIds?.target??[])])){
    const buff=effects[ref],b=buff?.data;
    if(!b||b.chktgt||b.conds?.length||b.rate>0&&b.rate<100)continue;
    for(const row of sourceEffectFields(buff)){
      const grant=mapGrantedOnHitSeal(row,b);
      if(grant){out.push({effect:grant.lane,turns:grant.sealTurns,trigger:'buff, then hit'});continue;}
      if(row.type===552&&row.calc===30&&row.linkedId&&!row.conditions.length&&!row.tags.length&&
        b.timing===2&&b.chktiming===2&&b.rate===200&&row.turns&&skills[row.linkedId]?.data?.type===1)
        for(const child of damageMoveSeals(skills[row.linkedId],effects))
          if(!child.conditional)out.push({...child,trigger:'follow-up hit'});
    }
  }
  return out;
}

function formationCoverageCardSets(cards,rules,mode,skills,effects){
  const available=Object.values(cards).filter(card=>!card.pickerHidden&&rules.cards[card.id]?.length);
  const battleModes=mode===4?[2,3]:[mode];
  const memo=new Map();
  return unit=>{
    if(memo.has(unit.id))return memo.get(unit.id);
    const result=new Set();
    for(const card of available){
      const entries=rules.cards[card.id];
      if(battleModes.every(m=>entries.some(([conditionId,rows])=>{
        const definition=rules.cardConditions[conditionId];
        return !(conditionId&&!definition)&&teamCondition(definition,unit,rules,m,true)===true&&
          rows.some(([type,calc,value,conditional,buff])=>value>0&&(
            teamEffectLabels[type]&&formationJob25Standing(effects[buff],type,calc,value)&&
              (!conditional||staticElementCardEffect(definition,effects[buff],type,calc,value))||
            isCoverageManEater(effects[buff],type,calc,value,definition)));
      })))result.add(card.id);
    }
    memo.set(unit.id,result);
    return result;
  };
}
function formationCoverageSharedCounts(candidate,teammates){
  const counts=Array(8).fill(0);
  for(const id of candidate){
    let mask=0;
    teammates.forEach((row,i)=>{if(row.has(id))mask|=1<<i;});
    counts[mask]++;
  }
  return Array.from({length:8},(_,n)=>counts.reduce((sum,val,mask)=>
    sum+(mask&&(mask&n)===n?val:0),0));
}
function formationCoverageMoves(unit,skills,effects,echoes){
  const result=new Map(), ids=new Set([...(unit.archive?.abilityIds??unit.abilityIds??[]),...(unit.formationAbilityIds?.mainActives??[]),unit.formationAbilityIds?.limit].filter(Boolean));
  const save=(key,move)=>{const previous=result.get(key);if(!previous||move.range>previous.range||move.range===previous.range&&Number(move.area)>Number(previous.area))result.set(key,move);};
  for(const raw of ids){
    const id=formationCoverageReportAbility(unit,raw,echoes); if(!id)continue; const record=skills[id]||skills[raw],d=record?.data,base=skills[raw]?.data??d;
    if(!d||base.type!==1||![1,2,6].includes(base.slot)&&raw!==unit.formationAbilityIds?.limit)continue;
    const name=abilityNames[id]||abilityNames[raw]||record.name;
    if(!name||name===id)continue;
    const move={id:record.id||id,name,range:Number(d.range_l)||0,area:d.eff_l>0||d.range_s===10,before:false};
    for(const remove of damageMoveRemovals(record,effects)){
      if(remove.conditional)continue;
      save(remove.effect==='barrier'?'barrier:'+remove.scope:remove.effect,{...move,before:remove.timing==='before'});
    }
    for(const seal of damageMoveSeals(record,effects))if(!seal.conditional)
      save('seal:'+seal.effect,{...move,turns:seal.turns});
    for(const seal of formationCoverageLinkedSeals(record,skills,effects))
      save('seal:'+seal.effect,{...move,turns:seal.turns,trigger:seal.trigger});
    for(const stat of damageMoveCrushes(record,effects))if(!stat.conditional)
      save(stat.effect,{...move,before:stat.timing==='before'});
    // Shadowblade's upgrade uses a linked percentage rather than a flat stat row.
    // The archived action and localized description agree on the timing and lane.
    if(unit.id==='UN_FFT_P_GFGR'&&/^Shadowblade\+?$/.test(name)&&
      /lowers target.s Unit Attack Res by a set percentage, then deals Dmg/i.test(record.description??''))
      save('uar',{...move,before:true});
    for(const ref of record.effectIds?.target??[]){
      const buff=effects[ref], data=buff?.data;
      if(data?.timing!==1||data.chktgt||data.rate>0&&data.rate<100)continue;
      for(const row of sourceEffectFields(buff)){
        if(row.type===310&&[1,50].includes(row.calc)&&row.value<0&&!row.linkedId&&!row.conditions.length&&!row.tags.length)
          save('uar',{...move,before:true});
      }
    }
  }
  return result;
}
function formationCoverageHistoryRows(ids,region='',start='',end='',history=formationCoverageHistory){
  if(ids.length!==3||new Set(ids).size!==3)return [];
  return history.filter(row=>(!region||region===row.region)&&(!start||row.date>=start)&&(!end||row.date<=end))
    .map(row=>({...row,match:row.ids.filter(id=>ids.includes(id)).length,weight:row.ranks.reduce((total,rank)=>total+(formationCoverageRankWeight(rank)??0),0)}))
    .filter(row=>row.match>=2).sort((a,b)=>b.match-a.match||b.weight-a.weight||b.date.localeCompare(a.date));
}
function formationCoverageModeStats(members,mode,rules,skills,effects){
  const party=members.map(withoutDuplicateSelections);
  return new Map((mode===4?[2,3]:[mode]).flatMap(m=>party.filter(row=>row.items.unit).map(member=>{
    const rows=teamWinners(teamCardRows(party,member.items.unit,rules,m,effects,skills,true).filter(row=>!row.note&&Number.isFinite(row.value)));
    const current=new Map();
    for(const row of rows){const key=row.type+'|'+row.calc;current.set(key,{...row,value:row.value+(current.get(key)?.value??0)});}
    return [partyModeName(m)+'|'+member.number,current];
  })));
}
function formationCoverageCardOptions(members,slot,field,mode,rules,skills,effects,cards,limit=3){
  const holder=members.find(row=>row.number===slot), equipped=new Set(members.flatMap(row=>['card1','card2'].map(key=>row.items[key]?.id)).filter(Boolean));
  if(!holder?.items.unit)return [];
  const battleModes=mode===4?[2,3]:[mode], eligible=[];
  const roles=new Map(members.map(row=>[row.number,formationCoverageProfiles(row.items.unit,skills,effects).role]));
  const weights={dps:67,tank:17,healer:16};
  const multiplicities=new Map();
  for(const role of roles.values())multiplicities.set(role,(multiplicities.get(role)??0)+1);
  const weighted=(slot,rows)=>{const role=roles.get(slot);return rows.filter(row=>row.roleRelevant)
    .reduce((sum,row)=>sum+(row.better?1:-1)*(weights[role]??0)/(multiplicities.get(role)||1),0);};
  const defensive=new Set(['Max HP','DEF','SPR','Unit Attack Res','Area Attack Res','Physical Dmg Reduction','Magic Dmg Reduction']);
  for(const card of Object.values(cards)){
    if(equipped.has(card.id)||card.pickerHidden)continue;
    const audiences=formationRecommendationAudience(card,rules,skills);
    if(!battleModes.every(m=>formationRecommendationFitsAudience(audiences,holder.items.unit,rules,m)))continue;
    const clone={...holder,items:{...holder.items,card1:null,card2:null,[field]:card},
      elder:field==='card2'?elderOnCard(card,holder.params,holder.params.get(teamKey(slot,'sub-rank'))):holder.elder};
    const match=members.filter(member=>member.items.unit&&battleModes.every(m=>teamCardRows([clone],member.items.unit,rules,m,effects,skills,true).some(row=>!row.note&&row.value>0)));
    if(match.length!==members.length)continue;
    const report=formationCardSwapForecast(members,slot,field,card,mode,rules,skills,effects);
    const all=report.units.flatMap(row=>row.modes.flatMap(m=>m.changes.map(change=>({...change,slot:row.slot,unit:row.name,mode:m.mode}))));
    const wins=all.filter(change=>change.better&&change.roleRelevant&&(!defensive.has(change.label)||
      report.units.every(row=>row.modes.every(m=>m.changes.some(peer=>peer.key===change.key&&peer.better)))));
    if(!wins.length)continue;
    const losses=report.units.flatMap(row=>row.modes.flatMap(m=>m.changes.filter(change=>!change.better).map(change=>({...change,unit:row.name,mode:m.mode}))));
    // Without a simulated payoff, do not trade away a relevant DPS offensive lane.
    const directOffense=new Set([21,23,50,61,62,63,64,65,314,319,321,323,325,327,329,368,369,372,373]);
    if(losses.some(change=>change.roleRelevant&&members.some(row=>row.items.unit&&teamName(row.items.unit)===change.unit&&roles.get(row.number)==="dps")&&directOffense.has(Number(change.key.split("|")[0]))))continue;
    const relevantWins=new Set(wins.map(row=>row.slot+'|'+row.mode+'|'+row.key));
    const score=report.units.reduce((sum,row)=>sum+row.modes.reduce((acc,m)=>acc+weighted(row.slot,m.changes
      .filter(change=>!change.better||relevantWins.has(row.slot+'|'+m.mode+'|'+change.key))),0)/row.modes.length,0);
    if(score>0)eligible.push({card,wins,losses,score});
  }
  return eligible.sort((a,b)=>b.score-a.score||teamName(a.card).localeCompare(teamName(b.card),'en')).slice(0,limit);
}
const formationCoverageRushdownIds=['UN_LW_P_STRN_02','UN_FFT_P_GFGR','UN_FF5_P_LENA'];
const formationCoverageBartz='UN_FF5_P_BATZ';
// Familiar unit first. A default association is not an equip restriction or a move.
const formationDiscoveryDefaults={'AF_LW_SWO_037':'UN_LW_P_STRN_02'};
function formationCoverageGearFinds(members,equipment,rules,mode,skills,effects){
  const modes=mode===4?[2,3]:[mode], entries=new Map();
  const active=members.filter(m=>m.items.unit);

  for(const member of active){
    const unit=member.items.unit, picks=[];
    for(const id of preferredEquipmentIds(equipment)){
      const item=equipment[id], tiers=rules.gear[id], conditions=item?.data.passives_condition??[];
      if(!item||item.data.trust||!tiers?.length||!gearFits(item,unit,rules))continue;
      const named=conditions.some(ref=>{
        const rule=rules.gearConditions[ref];
        return rule?.units?.includes(unit.id)&&modes.some(m=>teamCondition(rule,unit,rules,m,true)===true);
      });
      const signature=unitNamedWeapon(id,unit.id), preferred=formationDiscoveryDefaults[id]===unit.id;
      if(!named&&!signature&&!preferred)continue;
      const draft={...member,items:{...member.items,gear1:item},raw:member.raw??{},loadoutConflicts:{},params:new URLSearchParams()};
      const useful=new Map();
      const add=(line,m,priority)=>{const entry=useful.get(line)??{modes:new Set(),priority};entry.modes.add(m);useful.set(line,entry);};
      const standing=new Map();
      for(const m of modes)for(const row of teamGearRows(draft,rules,m,effects,['gear1']).rows){
        const skill=skills[row.abilityId], kind=skill?.data?.type;
        if(row.bestowedEligibility==='ineligible'||Number.isFinite(kind)&&![3,6].includes(kind))continue;
        if(row.bestowedEligibility==='unknown'){add('Wearer eligibility not verified',m,9);continue;}
        const label=teamEffectLabel(row.type,row.calc)||gearOtherEffects[row.type]||({532:'Physical Damage Reduction for Wider Attack Area'})[row.type];
        if(row.conditional||row.type===151){
          const trigger=teamConditionalEffectSummary(row,skills,effects);
          if(trigger){add(trigger,m,0);continue;}
          if(label&&Number.isFinite(row.value)){
            add(label+' '+teamEffectString(row.type,row.calc,row.value)+' · '+(row.conditionText||(row.type===151?'at battle start':'conditional')),m,1);continue;
          }
          if(row.type===509){add('Grants a linked attack effect · exact effect not in the archive',m,1);continue;}
          add(skill?.description||skill?.name||'Linked bestowed effect · archive incomplete',m,9);continue;
        }
        if(label&&Number.isFinite(row.value)){
          add(label+' '+teamEffectString(row.type,row.calc,row.value),m,[372,373].includes(row.type)?0:2);
          if(Number.isFinite(kind)&&[3,6].includes(kind)&&row.value>0){
            const key=label+' '+teamEffectString(row.type,row.calc,row.value);
            const included=standing.get(key)??new Set();included.add(m);standing.set(key,included);
          }
        }else add(skill?.description||skill?.name||'Linked bestowed effect · archive incomplete',m,9);
      }
      if(![...standing.values()].some(seen=>seen.size===modes.length))continue;
      const facts=[...useful].sort((a,b)=>a[1].priority-b[1].priority).map(([line,{modes:seen}])=>
        line+(seen.size<modes.length?' · '+[...seen].map(partyModeName).join(' / '):''));
      if(!facts.length)continue;
      picks.push({item,unit,slot:member.number,facts,priority:preferred?0:signature?1:2,preferred});
    }
    picks.sort((a,b)=>a.priority-b.priority||teamName(a.item).localeCompare(teamName(b.item),'en'));
    for(const pick of picks.slice(0,2)){
      const prior=entries.get(pick.item.id);
      if(!prior||pick.priority<prior.priority)entries.set(pick.item.id,pick);
    }
  }
  return [...entries.values()].sort((a,b)=>a.priority-b.priority).slice(0,4);
}
function renderFormationCoverageDecision(members,records,rules,skills,effects,mode,league,params,cards,echoes,espers,equipment,goalGroups){
  if(members.length!==3||members.some(row=>!row.items.unit))return '';
  const recordsById=new Map(records.map(unit=>[unit.id,unit])), ids=members.map(row=>row.items.unit.id);
  const sample=formationCoverageRushdownIds.every(id=>ids.includes(id));
  const r=members.map(member=>({member,unit:member.items.unit,...formationCoverageProfiles(member.items.unit,skills,effects),moves:formationCoverageMoves(member.items.unit,skills,effects,echoes(member.items.unit))}));
  const modeLabel=partyModeName(mode);
  const itemIcon=(item,kind)=>item?formationCoveragePortrait(item,kind):'<span class="pc-empty" aria-label="Empty">×</span>';
  const tracked=goalGroups.map(([label,keys],i)=>[label,i===0?[...keys,'barrier:physical','barrier:magical']:keys]);
  const lineup='<p data-pc-role-empty role="status" hidden>No units use that role in this Formation.</p>'+
    '<div class="pc-lineup formation-job25-grid">'+r.map(({member,unit,role,archetype,moves})=>{
      const {roles}=formationKitProfile(member,skills,effects),coverage=tracked.map(([label,keys])=>({label,keys}));
      const total=coverage.reduce((n,g)=>n+g.keys.length,0),verified=coverage.reduce((n,g)=>n+g.keys.filter(key=>moves.has(key)).length,0);
      const known=formationCoverageVisual({'covered':verified,'mode-specific':0,'missing':total-verified},[['covered','Verified'],['mode-specific','Mode-specific'],['missing','Not verified']]);
      const art=catalogIcon('unit',unit.id)||partyUnitPortrait(unit);
      const body=coverage.map(({label,keys})=>{
        const shown=keys.filter(key=>moves.has(key));
        if(!shown.length)return '';
        return '<section class="formation-stat-group"><h4>'+e(label)+' <small>'+shown.length+'/'+keys.length+'</small></h4>'+
          '<ul class="pc-role-effects">'+shown.map(key=>{const move=moves.get(key);return '<li><span>'+e(formationCoverageLabels[key])+
            '</span><strong>'+e(move.name)+'</strong>'+(move.trigger||move.turns?'<small>'+e([move.trigger,move.turns?move.turns+' turns':''].filter(Boolean).join(' · '))+'</small>':'')+'</li>';}).join('')+'</ul></section>';
      }).join('');
      return '<section class="pc-unit-entry formation-job25-unit" data-pc-role-unit="'+e(roles.join(' '))+'"><div class="formation-recommendation-unit-head">'+
        (art?'<span class="formation-equip-portrait"><img src="'+e(art)+'" width="88" height="88" loading="lazy" decoding="async" alt=""></span>':'')+
        '<div class="formation-recommendation-identity"><div class="formation-recommendation-name"><h3>'+e(teamName(unit))+'</h3><span class="formation-role-label">'+
        e(roles.map(key=>formationRecommendationRoles[key]).join(' / ')||'Unclassified')+'</span></div>'+
        (archetype?'<small>'+e(archetype)+'</small>':'')+
        '<div class="pc-gear" aria-label="Equipped Esper, Main and Sub Vision Cards">'+itemIcon(member.items.esper,'espers')+itemIcon(member.items.card1,'vision-card-reference')+itemIcon(member.items.card2,'vision-card-reference')+'</div></div></div>'+
        '<div class="formation-recommendation-coverage"><p>'+verified+' of '+total+' tracked effects verified</p>'+known+'</div>'+body+
        '</section>';
    }).join('')+'</div>';
  const moveLine=(move,plain,kind='covered')=>'<li class="pc-capability"><span class="pc-cap-mark pc-cap-'+kind+'" aria-hidden="true">'+(kind==='loss'?'−':'✓')+'</span><span><strong>'+e(move.name)+'</strong> '+e(plain)+'</span></li>';
  const lane=sample?'Physical slash rushdown':(r.filter(x=>/^Physical (Attacker|Bruiser)$/.test(x.archetype)).length>=2?'Physical pressure':r.filter(x=>x.archetype==='Magic Attacker').length>=2?'Magic pressure':'Mixed coverage');
  const strengths=[];
  const getMove=(rows,key)=>rows.flatMap(row=>row.moves.has(key)?[{unit:row.unit,move:row.moves.get(key)}]:[])
    .sort((a,b)=>b.move.range-a.move.range||Number(b.move.area)-Number(a.move.area))[0];
  const isMagic=lane==='Magic pressure';
  const breakLabel=isMagic?'magic barrier':'physical barrier';
  const bestBreak=getMove(r,isMagic?'barrier:magical':'barrier:physical')??getMove(r,'barrier:all');
  const courage=getMove(r,'courage'),reraise=getMove(r,'reraise');
  if(bestBreak)strengths.push(moveLine(bestBreak.move,'breaks '+breakLabel+' at range '+bestBreak.move.range+'.'));
  if(courage)strengths.push(moveLine(courage.move,'removes Courage'+(courage.move.area?' in an area':'')+'.'));
  if(reraise)strengths.push(moveLine(reraise.move,'removes Reraise.'));
  if(!strengths.length)strengths.push('<li>No matching barrier break, Courage removal or Reraise removal verified in these kits.</li>');
  let swap='',post=r;
  if(sample&&!league&&!members.some(member=>member.errors?.length)){
    const out=r.find(row=>row.unit.id==='UN_FFT_P_GFGR'),unit=recordsById.get(formationCoverageBartz),groups=formationSwapGroups(params);
    const sharedGroup=unit&&unitJobGroups(unit).some(group=>unitJobGroups(out.unit).includes(group));
    if(unit&&(groups.length?unitJobGroups(unit).some(group=>groups.includes(group))||formationSwapCardProof(members,out.member,unit,rules,mode,effects,skills):
      sharedGroup||unit.elementIds?.some(element=>out.unit.elementIds?.includes(element))||sample)){
      const moves=formationCoverageMoves(unit,skills,effects,echoes(unit)), physical=moves.get('barrier:physical')??moves.get('barrier:all'), courageMove=moves.get('courage');
      if(physical&&courageMove&&(!bestBreak||physical.range>bestBreak.move.range)){
        const draft=members.map(member=>member.number===out.member.number?{...member,items:{...member.items,unit}}:member);
        const pre=formationCoverageModeStats(members,mode,rules,skills,effects), next=formationCoverageModeStats(draft,mode,rules,skills,effects);
        const changeRows=new Map();
        for(const [key,prior] of pre){
          if(!key.endsWith('|'+out.member.number))continue;
          const newRows=next.get(key)??new Map();
          for(const stat of new Set([...prior.keys(),...newRows.keys()])){
            const oldRow=prior.get(stat),newRow=newRows.get(stat),row=oldRow??newRow;
            const from=oldRow?.value??0,to=newRow?.value??0,label=formationJob25Label(row.type,row.calc);
            if(!label||from===to)continue;
            const amounts=teamEffectString(row.type,row.calc,from)+' → '+teamEffectString(row.type,row.calc,to);
            const entry=changeRows.get(stat)??{label,lanes:new Map()};
            (entry.lanes.get(amounts)??(entry.lanes.set(amounts,[]),entry.lanes.get(amounts))).push(key.split('|')[0]);
            changeRows.set(stat,entry);
          }
        }
        const modeTotal=[...pre.keys()].filter(key=>key.endsWith('|'+out.member.number)).length;
        const differences=[...changeRows.values()].map(({label,lanes})=>'<li><strong>'+e(label)+'</strong><span>'+
          [...lanes].map(([amounts,modes])=>'<span>'+e(amounts)+(modeTotal>1&&modes.length<modeTotal?' <small>'+e(modes.join(' / '))+'</small>':'')+'</span>').join('')+'</span></li>');
        const alternatives=['card1','card2'].flatMap((field)=>formationCoverageCardOptions(draft,out.member.number,field,mode,rules,skills,effects,cards,2)
          .slice(0,1).map(option=>({field,...option})));
        const vc=alternatives.length?'<ul class="pc-card-list">'+alternatives.map(({field,card,wins,losses})=>'<li>'+formationCoveragePortrait(card,'vision-card-reference')+
          '<div><strong>'+e(teamName(card))+'</strong><small>'+e((field==='card1'?'Main':'Sub')+' · 3/3 eligible · '+[...new Set(wins.map(x=>x.unit+' '+x.label+' '+x.fromText+' → '+x.toText))].slice(0,4).join(' · '))+'</small>'+
          (losses.length?'<small>'+e('Trade-off: '+losses.slice(0,3).map(x=>x.unit+' '+x.label+' '+x.fromText+' → '+x.toText).join(' · '))+'</small>':'')+'</div></li>').join('')+'</ul>':'<p>Keep your current cards until a swap improves the team without weakening a relevant DPS stat.</p>';
        post=r.map(row=>row===out?{...row,unit,moves}:row);
        const lostBreak=!getMove(post,'uar')&&(out.moves.get('uar')??{name:'Shadowblade+'});
        swap='<section class="pc-swap"><h3>Suggested team swap</h3><div class="pc-swap-label">'+formationCoveragePortrait(out.unit)+'<span aria-hidden="true">→</span>'+formationCoveragePortrait(unit)+
          '<strong>'+e(teamName(out.unit)+' → '+teamName(unit))+'</strong></div><ul>'+
          moveLine(courageMove,'adds'+(courageMove.area?' area':'')+' Courage removal.')+
          moveLine(physical,'breaks physical barriers at range '+physical.range+(physical.before?' before damage.':'.'))+
          (lostBreak?moveLine(lostBreak,'Unit Attack Res reduction is lost.','loss'):'')+'</ul>'+
          (differences.length?'<section><h4>Changes with your current cards</h4>'+(modeTotal>1?'<p>Unlabeled changes apply in both modes.</p>':'')+'<ul class="pc-swap-deltas">'+differences.join('')+'</ul></section>':'')+
          '<h4>Alternative Vision Cards</h4>'+vc+'<p class="pc-foot">Choose one slot. Try the swap in Matchup Lab before changing your formation.</p></section>';
      }
    }
  }
  const needs=[
    {key:'seal:reraise',label:'Seal Reraise Removal on hit',detail:'Protects your Reraise against removal.'},
    {key:'dispel',label:'Dispel All Buffs',detail:'Strip several buffs with one action.'},
    {key:'protect',label:'Dispel Protect',detail:'Remove physical mitigation.'}
  ];
  const missing=needs.filter(need=>!getMove(post,need.key)&&!(need.key==='protect'&&getMove(post,'dispel')));
  const lookup=missing.length?records.filter(unit=>!post.some(row=>row.unit.id===unit.id)
    && unit.workshop?.slug&&(!league||wbelRoster[unit.id]?.eligible===true)):[];
  const byCards=formationCoverageCardSets(cards,rules,mode,skills,effects);
  const teamSets=post.map(({unit})=>byCards(unit));
  const lookupMoves=new Map();
  const found=unit=>{if(!lookupMoves.has(unit.id))lookupMoves.set(unit.id,formationCoverageMoves(unit,skills,effects,echoes(unit)));return lookupMoves.get(unit.id);};
  const pockets=!league&&missing.length?'<div class="pc-venn-buttons" aria-label="Shared Vision Cards filter"><strong>Shared Vision Cards</strong>'+
    post.map(({unit},i)=>'<button type="button" data-pc-vc-bit="'+(1<<i)+'" aria-pressed="false">'+formationCoveragePortrait(unit)+
      '<span>'+e(teamName(unit))+'</span></button>').join('')+
    '<small>Pick portraits to count only cards that benefit the candidate and every selected teammate. With none picked, count cards shared with anyone. Party effects only.</small></div>':'';
  const needsHtml=missing.length?'<ol class="pc-gaps">'+missing.map(({key,label,detail})=>{
    const providers=league?[]:lookup.flatMap(unit=>{
      const move=found(unit).get(key);
      return !move?[]:[{unit,move,counts:formationCoverageSharedCounts(byCards(unit),teamSets)}];
    }).sort((a,b)=>b.counts[0]-a.counts[0]||b.counts[7]-a.counts[7]||b.move.range-a.move.range||Number(b.move.area)-Number(a.move.area)||teamName(a.unit).localeCompare(teamName(b.unit),'en'));
    return '<li data-pc-gap><div class="pc-gap-heading"><div><h4>'+e(label)+'</h4><p>'+e(detail)+'</p></div>'+
      (providers.length>3?'<button type="button" class="pc-more-providers" data-pc-more aria-expanded="false">Show all sources</button>':'')+'</div>'+
      (providers.length?'<div class="pc-providers" aria-label="Ranked kit sources, not swap recommendations">'+providers.map(({unit,move,counts},i)=>
        '<span data-pc-provider="'+counts.join(',')+'" data-pc-rank="'+i+'"'+(i>=3?' hidden':'')+'>'+formationCoveragePortrait(unit)+'<span class="pc-provider-info"><a href="/pages/'+e(unit.workshop.slug)+'">'+e(teamName(unit))+'</a><strong>'+e(move.name)+'</strong>'+
        (move.trigger?'<small>'+e(move.trigger)+'</small>':'')+'</span><small data-pc-count>'+e(counts[0])+' shared</small></span>').join('')+
        '</div><p data-pc-no-matches hidden>No sources share a card across this selection.</p>':'')+'</li>';
  }).join('')+'</ol>':'<p>These coverage gaps are filled.</p>';
  const history=formationCoverageHistoryRows(ids).map(row=>({...row,proposed:false}));
  if(post!==r){
    const known=new Set(history.map(row=>row.region+'|'+row.date+'|'+row.ids.join('|')));
    for(const row of formationCoverageHistoryRows(post.map(row=>row.unit.id)))
      if(!known.has(row.region+'|'+row.date+'|'+row.ids.join('|')))history.push({...row,proposed:true});
  }
  const visibleHistory=history.filter(row=>row.ids.every(id=>recordsById.has(id)));
  const example=row=>{
    if(!row.example?.every(([esper,main,sub])=>espers[esper]&&cards[main]&&cards[sub]))return '';
    const params=new URLSearchParams({mode:'4'});
    row.example.forEach(([esper,main,sub],i)=>{
      const prefix=i?'p'+(i+1)+'-':'';
      for(const [field,id] of [['unit',row.ids[i]],['esper',esper],['card1',main],['card2',sub]])params.set(prefix+field,id);
    });
    return '<a class="pc-history-example-link" href="/party-formation?'+e(params.toString())+'">Open modern example</a>';
  };
  const historical=visibleHistory.length?'<ul class="pc-history">'+visibleHistory.map(row=>'<li><div class="pc-history-meta"><div><a href="'+e(row.url)+'">'+e(row.region+' · '+row.date)+'</a><small>'+e(row.match===3?(row.proposed?'Exact proposed trio':'Exact current trio'):row.match+'/3 of '+(row.proposed?'proposed':'current')+' trio')+'</small></div>'+('<div class="pc-history-team">'+row.ids.map(id=>{
    const unit=recordsById.get(id);return '<span>'+formationCoveragePortrait(unit)+'<span>'+e(teamName(unit))+'</span></span>';
  }).join('')+'</div>')+'<div><strong>'+e(row.ranks.length+' clear'+(row.ranks.length===1?'':'s')+' · 3★')+'</strong><small>'+e('Guild rank '+row.ranks[0])+'</small></div></div><div class="pc-history-example-action">'+example(row)+'</div></li>').join('')+'</ul>':
    '<p>No exact trio or two-unit match in the verified WOTV-Stats sample.</p>';
  return {body:'<div class="pc-decision" data-pc-decision><p class="pc-kicker">'+e(lane+' · '+modeLabel)+'</p>'+lineup+
    '<div class="pc-workspace"><section><h3>How your team secures the KO</h3><ul>'+strengths.join('')+'</ul></section>'+swap+'</div>'+
    '<section><h3>'+e(swap?'What we still need after the swap':'What we still need')+'</h3>'+pockets+needsHtml+'</section></div>',
    history:!league&&(mode===3||mode===4)?'<section class="pc-decision pc-history-compact"><h3>Historical fresh-team clears</h3>'+
      (!history.some(row=>!row.proposed&&row.match===3)&&visibleHistory.length?'<p>No exact clear for this trio in the verified sample.</p>':'')+
      historical+(visibleHistory.some(row=>row.example)?'<p>Modern examples are suggested loadouts, not the recorded gear.</p>':'')+'</section>':''};
}

function renderFormationUnitBestowed(member,equipment,rules,skills,effects,mode,discoveries,equippedGear){
  const inlineBestowed=html=>html.replace('<details class="team-report"><summary>In-game descriptions</summary>','<section class="team-report"><strong>In-game descriptions</strong>').replace('</ul></details>','</ul></section>');
  const unit=member.items.unit;
  if(!unit)return '';
    const sections=[],modes=mode===4?[2,3]:[mode],gear=['gear1','gear2','gear3'],reported=new Set();
    const renderItem=(item,state,body)=>'<section class="pc-bestowed-item" data-pc-bestowed-item="'+e(item.id)+'">'+
      '<header>'+formationCoveragePortrait(item,'equipment')+'<div><a href="'+e(itemPath('equipment',item))+'">'+e(statSlotName(item))+'</a><small>'+e(state)+
      (formationDiscoveryDefaults[item.id]===unit.id?' · Nightmare difficulty acquisition quest':'')+'</small></div></header>'+body+'</section>';
    const renderAcross=(target,field)=>{
      const known=modes.map(m=>inlineBestowed(renderPartyBestowedItem(target,field,rules,m,skills,effects,true)));
      if(!known.some(block=>block.includes('<section')||block.includes('does not map')))return '';
      const trim=block=>block.replace('<p>Effects are listed before stacking with other sources. Conditional and in-battle effects are not permanent stats.</p>','');
      return known.every(block=>block===known[0])?trim(known[0]):known.map((block,i)=>'<h5>'+e(partyModeName(modes[i]))+'</h5>'+trim(block)).join('');
    };
    for(const field of gear){
      const item=member.items[field];
      if(!item||member.loadoutConflicts?.[field]||!gearFits(item,unit,rules))continue;
      const body=renderAcross(member,field);
      if(!body)continue;
      sections.push(renderItem(item,'Equipped gear',body));reported.add(item.id);
    }
    if(member.items.card1||member.items.card2){
      const effectsBySlot=new Map();
      for(const m of modes)for(const row of teamPersonalCardRows(withoutDuplicateSelections(member),rules,m,skills,effects)){
        const label=teamEffectLabel(row.type,row.calc);
        if(row.note||!label||!Number.isFinite(row.value)||row.value===0)continue;
        const key=[row.source,row.layer,label,teamEffectString(row.type,row.calc,row.value)].join('|');
        const saved=effectsBySlot.get(key)??{source:row.source,layer:row.layer,label,amount:teamEffectString(row.type,row.calc,row.value),modes:new Set()};
        saved.modes.add(m);effectsBySlot.set(key,saved);
      }
      const cards=new Map();
      for(const hit of effectsBySlot.values()){
        const heading=hit.source+' · '+hit.layer;
        if(!cards.has(heading))cards.set(heading,[]);
        cards.get(heading).push(hit.label+' '+hit.amount+(hit.modes.size<modes.length?' · '+[...hit.modes].map(partyModeName).join(' / '):''));
      }
      for(const [heading,values] of cards)sections.push('<section><strong>'+e(heading)+'</strong><ul>'+values.map(line=>'<li>'+e(line)+'</li>').join('')+'</ul></section>');
    }
    const match=signatureWeapon(unit,equipment,rules);
    const additions=[...discoveries.filter(pick=>pick.slot===member.number).map(pick=>pick.item),...(match?[match.item]:[])];
    for(const item of additions){
      if(reported.has(item.id)||equippedGear.has(item.id))continue;
      const draft={number:member.number,items:{unit,gear1:item},raw:{},params:new URLSearchParams()};
      const body=renderAcross(draft,'gear1');
      if(!body)continue;
      sections.push(renderItem(item,'Gear to consider · not equipped',body));reported.add(item.id);
    }
    return sections.length?'<section class="pc-bestowed" data-pc-bestowed-unit><h4>Bestowed effects</h4><p>Before stacking. Conditional effects are not permanent.</p>'+sections.join('')+'</section>':'<p>No mapped equipped or signature bestowed effects.</p>';
}
