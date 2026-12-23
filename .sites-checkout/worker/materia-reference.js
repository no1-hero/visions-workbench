// Public read-only reference; Party Builder keeps using the exact same stone records.
const materiaRollOrder=['hp','mp','ap','atk','mag','def','mnd','spd','dex','luk','hit','avd','crt','crta'];
const materiaRollLabel=key=>statLabels[key]||key;
const materiaRollRank=key=>{const rank=materiaRollOrder.indexOf(key);return rank<0?99:rank;};
const materiaSide=position=>materiaPositions.indexOf(position)<3?'left':'right';
const materiaSideName={left:'Left',right:'Right'};
const materiaGameOrder=['HP','TP','DF','MDF','LCK','AVO','CAV','AP','ATK','MGK','DEX','SPD','HIT','CRT'].map(key=>'MTT_'+key);
const materiaSetIcon=(group,className='materia-set-icon')=>materiaGameOrder.includes(group)?
  '<img class="'+className+'" src="/art/materia-set-'+group.slice(4).toLowerCase()+'.png" alt="" width="46" height="46">':'';
const materiaSetSearchAliases={MTT_TP:'Mental TP',MTT_AP:'AP',MTT_CAV:'Critical Evasion',MTT_DEX:'Dexterity'};
const materiaSetEffect=([type,calc,n])=>{
  const label={HP:'Max HP',TP:'Max TP',AP:'Max AP',EVADE:'Evasion',CRITIC_RATE:'Critical Hit Rate',
    CRITIC_DAMAGE:'Critical Dmg',ALL_ELEMENTS_RES:'All-Elem Attack Res',AP_CONSUMPTION:'AP Cost Rate'}[type]||materiaType(type);
  return label+' '+materiaValue(calc,type==='AP_CONSUMPTION'?-Math.abs(n):n);
};
const materiaNumber=n=>Number(n).toLocaleString('en-US');
const materiaRange=(low,high,calc)=>low===high?(calc?materiaValue(calc,high):materiaNumber(high)):
  (calc?materiaValue(calc,low)+' to '+materiaValue(calc,high):materiaNumber(low)+'–'+materiaNumber(high));
function materiaRangeTiers(row,calc) {
  const min=Array.isArray(row.min)?row.min:[row.min];
  const max=Array.isArray(row.max)?row.max:[row.max];
  return Array.from({length:Math.max(min.length,max.length)},(_,i)=>{
    const low=min[i]??min.at(-1),high=max[i]??max.at(-1);
    return Number.isFinite(low)&&Number.isFinite(high)?materiaRange(low,high,calc):'—';
  }).join(' / ');
}
const materiaStatPairs=stats=>Object.entries(stats).sort(([a],[b])=>materiaRollRank(a)-materiaRollRank(b));
function materiaStatChip(key,value,highlight=false) {
  return '<span class="materia-stat-chip'+(highlight?' materia-stat-focus':'')+'"><span>'+e(materiaRollLabel(key))+
    '</span> <strong>'+e(materiaValue(null,value))+'</strong></span>';
}
function materiaStoneReference(stone,{shared={},sortStat='',showForm=false}={}) {
  const {mainStat,subStats}=stone.reference||{mainStat:[],subStats:[]};
  const rolls=[...mainStat.map(row=>['Main',materiaType(row.type),materiaRangeTiers(row)]),
    ...subStats.flatMap(rows=>rows.map(row=>['Sub',materiaType(row.type),materiaRangeTiers(row)]))];
  const remaining=materiaStatPairs(stone.stats).filter(([key])=>!Object.hasOwn(shared,key));
  const positions='<span class="materia-position-badge" aria-label="Position '+e(stone.slot)+'">'+e(stone.slot)+'</span>';
  const focus=sortStat?(Number.isFinite(stone.stats[sortStat])?materiaStatChip(sortStat,stone.stats[sortStat],true):
    '<span class="materia-stat-chip materia-stat-focus"><span>'+e(materiaRollLabel(sortStat))+'</span> <strong aria-label="No recorded roll">—</strong></span>'):'';
  const rest=remaining.filter(([key])=>key!==sortStat).map(([key,value])=>materiaStatChip(key,value)).join('');
  return '<details class="materia-stone" data-materia-position="'+e(stone.slot)+'" data-materia-form="'+e(stone.group)+'"><summary>'+
    '<span class="materia-stone-ident">'+positions+(showForm?materiaSetIcon(stone.group,'materia-stone-form-icon')+
      '<strong>'+e(materiaGroup(stone.group))+'</strong><small>'+e(materiaSideName[materiaSide(stone.slot)])+'</small>':'')+'</span>'+
    '<span class="materia-stat-chips">'+focus+rest+(!focus&&!rest?'<span class="materia-no-rolls">'+
      (Object.keys(shared).length?'Same as shared stats':'No recorded stats')+'</span>':'')+'</span>'+
    '<span class="materia-stone-caret" aria-hidden="true">⌄</span></summary>'+
    '<div class="materia-stone-detail"><p>'+stone.maxSkill+' perk '+(stone.maxSkill===1?'slot':'slots')+
    ' · Main and sub rolls listed separately</p>'+teamTable(['Roll','Stat','Min–max'],rolls,'Recorded stat roll ranges')+'</div></details>';
}
function materiaStoneGroups(stones,sortStat) {
  if(sortStat)return '<p class="materia-section-note">Compared by max '+e(materiaRollLabel(sortStat))+
    '. A dash means that stone has no recorded roll for this stat.</p><div class="materia-ranked-stones">'+
    stones.map(stone=>materiaStoneReference(stone,{sortStat,showForm:true})).join('')+'</div>';
  const byForm=new Map();
  for(const stone of stones){
    if(!byForm.has(stone.group))byForm.set(stone.group,[]);
    byForm.get(stone.group).push(stone);
  }
  return '<p class="materia-section-note">Shared max stats appear once per form. Each position shows its other max stats. Open a position for roll ranges.</p>'+
    ['left','right'].map(side=>{
      const forms=[...byForm].filter(([,rows])=>materiaSide(rows[0].slot)===side);
      if(!forms.length)return '';
      const positions=side==='left'?'I / F / W':'H / O / S';
      return '<section class="materia-stone-side"><h3>'+materiaSideName[side]+' side <span>'+positions+'</span></h3>'+
        '<div class="materia-stone-grid">'+forms.map(([group,rows])=>{
          const shared=rows.length>1?Object.fromEntries(materiaStatPairs(rows[0].stats).filter(([key,value])=>
            rows.every(stone=>stone.stats[key]===value))):{};
          const baseline=Object.keys(shared).length?'<div class="materia-shared-rolls"><span>Shared max stats</span>'+
            '<div class="materia-stat-chips">'+materiaStatPairs(shared).map(([key,value])=>materiaStatChip(key,value)).join('')+'</div></div>':'';
          return '<article class="materia-stone-group" data-materia-stone-group="'+e(group)+'"><h4>'+materiaSetIcon(group)+
            e(materiaGroup(group))+'</h4>'+baseline+rows.map(stone=>materiaStoneReference(stone,{shared})).join('')+'</article>';
        }).join('')+'</div></section>';
    }).join('');
}
const materiaAbilityKey=effects=>effects.map(row=>row.type+'|'+row.calcType).join(',');
function materiaAbilityOptions(data,stones) {
  const values=new Map();
  for(const stone of stones)for(const id of stone.skills){
    const effects=data.skillReference[id]?.effects;
    if(!effects?.length)continue;
    const key=materiaAbilityKey(effects),name=effects.map(row=>materiaType(row.type)).join(' / ');
    values.set(key,{key,name,category:materiaPerkGroup(effects[0].type)});
  }
  const counts=new Map();
  for(const option of values.values())counts.set(option.name,(counts.get(option.name)||0)+1);
  for(const option of values.values())if(counts.get(option.name)>1)option.name+=option.key.endsWith('|percent')?' (%)':' (points)';
  return values;
}
function materiaAbilitySelector(label,field,active,abilities) {
  const sections=materiaPerkGroups.map(category=>{
    const options=[...abilities.values()].filter(option=>option.category===category).sort((a,b)=>a.name.localeCompare(b.name,'en'));
    return options.length?'<optgroup label="'+e(category)+'">'+options.map(option=>'<option value="'+e(option.key)+'"'+(active===option.key?' selected':'')+'>'+e(option.name)+'</option>').join('')+'</optgroup>':'';
  });
  return '<label>'+label+'<select name="'+field+'"><option value="">Any perk</option>'+sections.join('')+'</select></label>';
}
function materiaRollCompare(a,b,key,order){
  if(key){
    const ax=a.stats[key],bx=b.stats[key];
    if(Number.isFinite(ax)!==Number.isFinite(bx))return Number.isFinite(ax)?-1:1;
    if(Number.isFinite(ax)&&ax!==bx)return (order==='asc'?1:-1)*(ax-bx);
  }
  return materiaGroup(a.group).localeCompare(materiaGroup(b.group),'en')||materiaPositions.indexOf(a.slot)-materiaPositions.indexOf(b.slot);
}
function materiaPerkReference(data,stones,groupFilter,match,abilityFilters=[]) {
  // Collect complete variant eligibility. Equal effect signatures share a row,
  // but different ranges and their eligible rarities/positions remain explicit.
  const eligible=new Map();
  for(const stone of stones)for(const id of stone.skills){
    if(!data.skillReference[id]?.effects.length)continue;
    if(!eligible.has(id))eligible.set(id,new Map());
    const slots=eligible.get(id);
    if(!slots.has(stone.slot))slots.set(stone.slot,new Set());
    slots.get(stone.slot).add(stone.rarity);
  }
  const families=new Map();
  for(const [id,slots] of eligible){
    const detail=data.skillReference[id];
    const group=materiaPerkGroup(detail.effects[0].type);
    if(groupFilter&&group!==groupFilter)continue;
    const name=detail.effects.map(row=>materiaType(row.type)).join(' / ');
    const range=detail.effects.map(row=>materiaRange(row.minValue,row.maxValue,row.calcType)).join(' / ');
    if(!match([name,group,range].join(' ')))continue;
    const key=materiaAbilityKey(detail.effects);
    if(abilityFilters.length&&!abilityFilters.includes(key))continue;
    if(!families.has(key))families.set(key,{name,group,variants:[]});
    const applies=materiaPositions.filter(pos=>slots.has(pos));
    families.get(key).variants.push({range,peak:detail.effects.map(row=>materiaValue(row.calcType,row.maxValue)).join(' / '),
      strength:Math.max(...detail.effects.map(row=>Math.abs(row.maxValue))),applies,maxLevel:detail.maxLevel});
  }
  return [...families.values()].sort((a,b)=>a.name.localeCompare(b.name,'en')).map(row=>({...row,
    variants:row.variants.sort((a,b)=>b.strength-a.strength||a.range.localeCompare(b.range,'en'))}));
}
async function materiaReference(url) {
  const data=await tableData('materia'), path='/materia', p=url.searchParams;
  const q=(p.get('q')||'').trim().slice(0,110);
  const terms=gearTerms(q),match=value=>gearTextMatch(value,terms);
  const rollStat=materiaRollOrder.includes(p.get('rollStat'))?p.get('rollStat'):'';
  const side=Object.hasOwn(materiaSideName,p.get('side'))?p.get('side'):'';
  const forms=new Set([...p.getAll('form'),p.get('set')].filter(form=>Object.hasOwn(data.sets,form)));
  const position=materiaPositions.includes(p.get('slot'))?p.get('slot'):'';
  const group=materiaPerkGroups.includes(p.get('perkGroup'))?p.get('perkGroup'):'';
  const kind=['stones','sets','perks'].includes(p.get('kind'))?p.get('kind'):'';
  const order=p.get('rollOrder')==='asc'?'asc':'desc';
  const ur=Object.values(data.stones).filter(s=>s.rarity==='UR');
  const abilities=materiaAbilityOptions(data,ur);
  const selectedAbilities=[p.get('ability1'),p.get('ability2')].map(ability=>abilities.has(ability)?ability:'');
  const abilityFilters=[...new Set(selectedAbilities.filter(Boolean))];
  const stones=ur.filter(s=>(!side||materiaSide(s.slot)===side)&&(!forms.size||forms.has(s.group))&&(!position||s.slot===position)&&
    (!abilityFilters.length||(()=>{
      const keys=new Set(s.skills.flatMap(id=>data.skillReference[id]?.effects.length?[materiaAbilityKey(data.skillReference[id].effects)]:[]));
      return abilityFilters.every(key=>keys.has(key));
    })()));
  const stoneResults=(kind==='sets'||kind==='perks'||group?[]:stones.filter(stone=>{
    const setBonuses=Object.values(data.sets[stone.group]||{}).flatMap(id=>(data.skills[id]||[]).flatMap(row=>[materiaSetEffect(row),materiaLabel(row)]));
    const matches=stone.skills.flatMap(id=>data.skillReference[id]?.effects.map(row=>materiaType(row.type))||[]);
    return match([materiaGroup(stone.group),materiaSetSearchAliases[stone.group],stone.slot,materiaSideName[materiaSide(stone.slot)],...Object.keys(stone.stats).map(materiaRollLabel),...setBonuses,...matches].join(' '));
  })).sort((a,b)=>materiaRollCompare(a,b,rollStat,order));
  const bySet=new Map();
  if(!['perks','stones'].includes(kind)&&!group)for(const stone of stones){
    if(!bySet.has(stone.group))bySet.set(stone.group,[]);
    bySet.get(stone.group).push(stone);
  }
  const sets=[...bySet].map(([id,rows])=>({id,name:materiaGroup(id),side:materiaSide(rows[0].slot),stones:rows,
    availablePositions:materiaPositions.filter(pos=>ur.some(stone=>stone.group===id&&stone.slot===pos)),
    upgrades:Object.entries(data.sets[id]||{}).map(([size,skill])=>[size,(data.skills[skill]||[]).map(materiaSetEffect)])}))
    .filter(row=>match([row.name,materiaSetSearchAliases[row.id],materiaSideName[row.side],...row.upgrades.flatMap(([,labels])=>labels),
    ...row.stones.flatMap(stone=>Object.keys(stone.stats).map(key=>statLabels[key]||key))].join(' ')))
    .sort((a,b)=>materiaGameOrder.indexOf(a.id)-materiaGameOrder.indexOf(b.id));
  const perks=['sets','stones'].includes(kind)?[]:materiaPerkReference(data,stones,group,match,abilityFilters);
  const stoneSection=stoneResults.length?'<section id="materia-stones" class="reference-result-group"><h2>Stones <small>'+stoneResults.length+'</small></h2>'+
    materiaStoneGroups(stoneResults,rollStat)+'</section>':'';
  const setSection=sets.length?'<section id="materia-sets" class="reference-result-group materia-sets"><h2>Set bonuses <small>'+sets.length+'</small></h2>'+
    ['left','right'].map(side=>sets.some(row=>row.side===side)?'<section class="materia-side"><h3>'+materiaSideName[side]+' side · '+(side==='left'?'I / F / W':'H / O / S')+
      '</h3><div class="materia-set-grid">'+sets.filter(row=>row.side===side).map(row=>'<article class="workshop-item materia-set-card" data-materia-set="'+e(row.id)+'"><h4>'+materiaSetIcon(row.id)+e(row.name)+'</h4>'+
      '<dl class="materia-set-bonuses">'+row.upgrades.map(([size,labels])=>'<div><dt>Set of '+e(size)+'</dt><dd>'+e(labels.join(' / '))+'</dd></div>').join('')+
      '</dl><p class="materia-set-positions">Set positions: '+e(row.availablePositions.join(' / '))+'</p>'+
      (row.stones.length!==row.availablePositions.length?'<p class="materia-set-positions materia-filtered-positions">Matching filters: '+
        e(row.stones.map(stone=>stone.slot).join(' / '))+'</p>':'')+'</article>').join('')+'</div></section>':'').join('')+'</section>':'';
  const perkSection=perks.length?'<section id="materia-perks" class="reference-result-group materia-perks"><h2>Perks</h2>'+
    materiaPerkGroups.map(category=>{
      const rows=perks.filter(perk=>perk.group===category);
      if(!rows.length)return '';
      return '<section class="materia-perk-group"><h3>'+e(category)+'</h3><div class="materia-perk-grid">'+rows.map(perk=>{
        const best=perk.variants[0];
        return '<details class="materia-perk"><summary><span class="materia-perk-summary"><span>'+e(perk.name)+'</span> <strong aria-label="Peak recorded roll '+e(best.peak)+'">'+e(best.peak)+'</strong></span></summary>'+
          teamTable(['Roll range','Max level','Positions'],perk.variants.map(v=>[v.range,v.maxLevel,v.applies.join('; ')]),perk.name+' perk tiers')+'</details>';
      }).join('')+'</div></section>';
    }).join('')+'</section>':'';
  const summary=sets.length+' '+(sets.length===1?'set':'sets')+' · '+stoneResults.length+' '+(stoneResults.length===1?'stone':'stones')+' · '+perks.length+' '+(perks.length===1?'perk':'perks');
  const sideConflict=side&&position&&materiaSide(position)!==side;
  const compatible=new URLSearchParams(p);compatible.delete('view');compatible.delete('side');
  const visual=workshopCatalogBars('Stone position spread','Matching UR Truststones only',
    workshopCountBy(stoneResults,stone=>stone.slot),stoneResults.length,materiaPositions);
  const html=visual+((stoneSection||setSection||perkSection)?'<nav class="party-report-jump" aria-label="Jump to Truststones sections">'+
    (stoneSection?'<a href="#materia-stones">Stones <span>'+stoneResults.length+'</span></a>':'')+
    (setSection?'<a href="#materia-sets">Set bonuses <span>'+sets.length+'</span></a>':'')+
    (perkSection?'<a href="#materia-perks">Perks <span>'+perks.length+'</span></a>':'')+'</nav>'+stoneSection+setSection+perkSection:
    sideConflict?'<div class="empty reference-empty-recovery"><p>Position '+e(position)+' is on the '+e(materiaSideName[materiaSide(position)].toLowerCase())+
      ' side. It can’t match your '+e(materiaSideName[side].toLowerCase())+'-side filter.</p><a class="button client-enamel" href="'+path+'?'+e(compatible.toString())+'">Keep position '+e(position)+' and clear side filter</a>'+referenceFilterResetLink(path)+'</div>':
    referenceEmptyResults(path,'No Truststones, sets, or perks match these filters.'));
  if(p.get('view')==='results')return json({summary,html});
  const tabs='<nav class="materia-position-tabs" aria-label="Filter stone position">'+[['','All'],...materiaPositions.map(pos=>[pos,pos])].map(([value,label])=>{
    const query=new URLSearchParams(p);query.delete('view');
    if(value)query.set('slot',value);else query.delete('slot');
    return '<a class="button client-enamel" href="'+path+(query.size?'?'+e(query.toString()):'')+'" data-filter-key="slot" data-filter-value="'+value+'"'+
      (position===value?' aria-current="true"':'')+' aria-label="'+(value?'Position '+value+' · '+materiaSideName[materiaSide(value)]:'All positions')+'">'+label+'</a>';
  }).join('')+'</nav><input type="hidden" name="slot" value="'+e(position)+'">';
  const formOptions=Object.keys(data.sets).map(id=>[id,materiaGroup(id)]).sort((a,b)=>a[1].localeCompare(b[1],'en'));
  const controls=tabs+'<div class="vc-main-controls materia-main-controls"><label>Search Materia<input type="search" name="q" maxlength="110" value="'+e(q)+'" placeholder="e.g. Stop Res, Luck, Speed"></label>'+
    referenceSelect('kind','Show',kind,[['','All reference sections'],['stones','Stones only'],['sets','Sets only'],['perks','Perks only']])+
    referenceSelect('rollStat','Sort stones by',rollStat,[['','Form name'],...materiaRollOrder.map(key=>[key,materiaRollLabel(key)])])+
    referenceSelect('rollOrder','Stat sort direction',order,[['desc','Highest first'],['asc','Lowest first']],'desc')+'</div>'+
    '<details class="gear-filters" open><summary>Filter</summary><div class="gear-filter-grid materia-ability-filters">'+
    referenceSelect('side','Side',side,[['','Both sides'],['left','Left · I / F / W'],['right','Right · H / O / S']])+
    materiaAbilitySelector('Additional Ability 1','ability1',selectedAbilities[0],abilities)+
    materiaAbilitySelector('Additional Ability 2','ability2',selectedAbilities[1],abilities)+
    referenceSelect('perkGroup','Perk category',group,[['','Any category'],...materiaPerkGroups.map(name=>[name,name])])+'</div>'+
    '<fieldset class="materia-form-filters"><legend>Form</legend>'+formOptions.map(([id,name])=>
      '<label><input type="checkbox" name="form" value="'+e(id)+'"'+(forms.has(id)?' checked':'')+'><span>'+e(name)+'</span></label>').join('')+'</fieldset>'+
    '<p class="gear-filter-note">Select multiple forms to show any of them. If you set both Additional Abilities, each stone must support both.</p>'+
    (selectedAbilities[0]&&selectedAbilities[0]===selectedAbilities[1]?'<p class="gear-filter-note">The same ability is selected twice; it counts as one requirement.</p>':'')+'</details>';
  return layout(workshopDestinationNames[path], '<div class="canvas reference-catalog materia-reference"><section class="listing">'+workshopReferenceHeading(path,workshopDestinationNames[path])+
    referenceCatalogBody(path,controls,html,summary,'Perks and set values verified against the game archive · <a href="/party-formation">'+e(workshopDestinationNames['/party-formation'])+'</a>')+
    '<p class="materia-footnote">Values are recorded roll limits, not your inventory. Open a perk to see its ranges and eligible positions.</p></section></div>',path);
}
