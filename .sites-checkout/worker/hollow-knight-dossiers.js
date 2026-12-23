function hollowKnightRosterRows() {
  return Object.entries(hollowKnightKits).map(([slug,kit])=>({
    kind:'unit',slug,title:kit.name,
    category:[kit.element,kit.rarity,kit.cost==null?'':'Cost '+kit.cost].filter(Boolean).join(' · '),
    summary:kit.mainJob,body:'Jobs: '+[kit.mainJob,...kit.info.filter(([label])=>/^Subjob [12]$/.test(label)).map(([,job])=>job)].join(' / ')
  }));
}
function rosterUnitFor(page,unitRows) {
  const kit=hollowKnightKits[page.slug];
  return kit?{proposalGroup:kit.weaponGroup,jobs:[{name:kit.mainJob}]}:unitRows[apiId(page.slug)];
}
const hollowKnightAbilityViews={attack:'Active Abilities',buff:'Non-Attack Abilities',reaction:'Reaction Abilities'};
const hollowKnightAbilityAnchor=name=>'ability-'+wikiSlug(name);
function hollowKnightSearchRows(kit,skills){
  return [
    ...kit.abilities.filter(item=>item.kind!=='reaction'||item.name!=='Reaction (name not specified)').map(item=>
      [item.name,hollowKnightAbilityAnchor(item.name),hollowKnightAbilityViews[hollowKnightSlotIsSubjob(item)?'attack':item.kind],item.subjob||kit.mainJob]),
    ...(kit.inheritedJobs||[]).flatMap(({job,records})=>Object.entries(records).map(([id,kind])=>[skills[id].name,hollowKnightAbilityAnchor(skills[id].name),hollowKnightAbilityViews[kind],job])),
    ...kit.supports.flatMap(({job,items})=>items.map(([name])=>[name,hollowKnightAbilityAnchor(name),'Support Abilities',job]))
  ];
}
async function hollowKnightInheritedEntries(kit) {
  if(!kit.inheritedJobs)return [];
  const [profiles,units,skills,effects,links]=await Promise.all(
    ['unit-pages','units','abilities','effects','mastery-links'].map(tableData));
  return kit.inheritedJobs.flatMap(({job,unit,records})=>{
    const indexed=new Map((profiles[unit]?.sections||[]).flatMap(s=>s.entries||[])
      .map(entry=>[entry.raw?.abilityId,entry]));
    return Object.entries(records).map(([id,kind])=>{
      const source=indexed.get(id);
      if(!source?.ability||!skills[id])throw Error('Missing inherited ability '+id+' in '+unit);
      const entry=structuredClone(source);
      entry.ability.name=skills[id].name;
      entry.ability.anchor=hollowKnightAbilityAnchor(entry.ability.name);
      entry.ability.subjobLabel=job;
      entry.ability.details=(entry.ability.details||[]).filter(([label])=>label!=='Hit');
      entry.ability.details.push(['Source',job+' · standard job reference']);
      if(kind==='reaction'){
        const {eff_rate,eff_rate1}=skills[id].data;
        if(Number.isFinite(eff_rate1))entry.ability.details.push(['Activation chance',
          eff_rate===eff_rate1?eff_rate1+'%':eff_rate+'% to '+eff_rate1+'% at max level']);
      }
      // Use the normal dossier compiler for the inherited record, not a cloned unit.
      attachSourceEffectReport([{title:kind==='attack'?'Attack Abilities':hollowKnightAbilityViews[kind],entries:[entry]}],units[apiId(unit)],skills,effects,links,id=>skills[id]?.name);
      return {kind,entry};
    });
  });
}
const hollowKnightSlotIsSubjob=item=>/^Subjob Ability [12]$/.test(item.slot??'');
function hollowKnightTargetingFacts(item){
  const rows=item.rangeFields?.map(pair=>[...pair])??(typeof item.range==='string'?item.range.split(/\s+&\s+/).flatMap(part=>{
    const m=part.match(/^(range height|area height|range shape|area shape|shape|range|target)\s*:?\s+(.+)$/i);
    if(!m)return [['Range',part]];
    const key=m[1].toLowerCase();
    const name={'shape':'Range Shape','range shape':'Range Shape','area shape':'Area Shape','range height':'Range Height','area height':'Area Height',range:'Range',target:'Target'}[key];
    return [[name,m[2].replace(/^./,ch=>ch.toUpperCase())]];
  }):[]);
  if(item.target)rows.push(['Targets',item.target]);
  return rows;
}
// Authoring sheets sometimes omit a numerical effect radius. Show the
// authored facts even when the exact panel diagram cannot be drawn.
function hollowKnightTargetingPreview(rows){
  const fields=new Map(rows),dist=fields.get('Range'),rh=Number(fields.get('Range Height'));
  const height=Number.isFinite(rh)&&fields.has('Range Height')?{rangeHeight:rh}:{};
  const target=fields.get('Targets')??'';
  if(/^self$/i.test(dist)&&!fields.has('Area Shape')&&!fields.has('Range Shape')&&!/area|within range/i.test(target))
    return {range:0,rangeShape:'single',area:0,areaShape:'single',...height};
  const range=Number(dist),rangeShape=String(fields.get('Range Shape')??'').toLowerCase();
  if(!Number.isInteger(range)||range<1||range>6||!['line','diamond'].includes(rangeShape)||!target)return;
  const directional=rangeShape==='line'&&/^all (?:enemies|targets)/i.test(target);
  if(!directional&&!/single|(?:up to|select) 2/i.test(target))return;
  if(!directional&&fields.has('Area Shape'))return;
  const areaHeight=fields.has('Area Height')?Number(fields.get('Area Height')):undefined;
  return {range,rangeShape,area:directional?range:0,areaShape:directional?'line':'single',...height,
    ...(Number.isFinite(areaHeight)?{areaHeight}:{}),...(/(?:up to|select) 2/i.test(target)?{targets:2}:{})};
}
function hollowKnightMoveElements(item,element){
  if(item.facts?.elements)return item.facts.elements;
  if(item.kind!=='attack'||item.name!=='Normal Attack'&&!/\b(?:Dmg|Damage)\b/i.test(item.effects??''))return [];
  // Explicit workbook damage type overrides the unit's native element.
  const damage=(item.effects??'').match(/\b(Non-elemental|Fire|Ice|Wind|Earth|Lightning|Water|Light|Dark)(?: (?:Slash|Pierce|Strike|Missile|Magic|ATK-based|MAG-based)){0,3} (?:Dmg|Damage)\b/i)?.[1];
  if(damage?.toLowerCase()==='non-elemental')return [0];
  const code=elements.findIndex(name=>name.toLowerCase()===(damage||element).toLowerCase())+1;
  return code?[code]:[];
}

async function hollowKnightHornetEquipment(kit,revised){
  const [equipment,rules,index]=await Promise.all(['equipment','team-rules'].map(tableData).concat(equipmentIndex()));
  const group=({id,title,desc,cards=''})=>'<section class="dossier-equipment-group" data-dossier-'+id+'><h3>'+e(title)+'</h3>'+
    '<p class="dossier-equipment-note">'+e(desc)+'</p>'+cards+'</section>';
  const tag=(label,code)=>'<span class="dossier-equipment-scope" data-equipment-scope="'+e(code)+'">'+e(label)+'</span>';
  const scopes=(...tags)=>'<div class="dossier-equipment-scopes">'+tags.join('')+'</div>';
  const list=(rows,code)=>rows?.length?'<ul class="dossier-equipment-benefits" data-benefit-scope="'+e(code)+'">'+rows.map(row=>'<li>'+e(row)+'</li>').join('')+'</ul>':'';
  const art=(name,src)=>'<h4><a href="'+e(src)+'">'+e(name)+'</a></h4>';
  const proposalLink='/equipment/'+kit.weapon.slug;
  const candidateLink='/hollow-knight/implementation#un-hk-p-horn';
  const needle='<article class="unit-entry dossier-equipment-item" data-hornet-signature><div class="dossier-equipment-info">'+
    art(kit.weapon.name,proposalLink)+scopes(tag('Proposal weapon','proposal'),tag(kit.weapon.type,'class'))+
    '<h5>General benefit</h5>'+list(kit.weapon.general,'general')+
    '<h5>Hornet-only benefits</h5>'+list(kit.weapon.exclusive,'unit')+
    (revised?.weapon?.length?'<details><summary>Revised TEST weapon</summary>'+list(revised.weapon,'revised')+
      '<p><a class="wiki-link" href="'+e(candidateLink)+'">Full revised proposal</a></p></details>':'')+
    '</div></article>';
  // Proposal-only rule: Princess Protector inherits standard Katana weapon
  // eligibility from Hornet's authored KAT group. Do not add Hornet to the
  // live AEC_KATANA allowlist or inherit a named-unit restriction.
  const families=new Map();
  for(const item of Object.values(equipment)){
    if(kit.weaponGroup!=='KAT'||!isBuildEquipment(item)||item.data.type!==0||!item.data.cat?.includes(4)||!gearFitsSlot(item,'gear1'))continue;
    const {key,upgrade}=dossierEquipmentFamily(item);
    if(!Object.hasOwn(workshopReliquaryEquipment.items,key)||!item.data.rtype||item.data.rtype!==equipment[key]?.data.rtype)continue;
    if(!families.has(key)||families.get(key).upgrade<upgrade)families.set(key,{item,upgrade,key});
  }
  const candidates=[...families.values()].sort((a,b)=>statSlotName(a.item).localeCompare(statSlotName(b.item),'en')).map(({item,key})=>{
    const summary=index[item.id],source=workshopReliquaryEquipment.items[key],rule=equipmentConfirmedRule(item);
    const hasNamedRestriction=Boolean(rule?.unit||rules.gearEquipConditions?.[item.data.equip]?.units?.length);
    // Never propose a named-unit-only piece as a generic weapon-family choice.
    if(hasNamedRestriction||item.data.equip!=='AEC_KATANA')return '';
    return '<article class="unit-entry dossier-equipment-item" data-hornet-reliquary-proposal><div class="dossier-equipment-info">'+
      art(statSlotName(item),'/equipment/'+item.id)+scopes(tag('Reliquary weapon','reliquary'),tag('Eligible in proposal','proposal-eligible'))+
      '<p>'+e(source.wave)+' · Standard Katana eligibility for Princess Protector.</p>'+
      list((summary?.effects||[]).filter(row=>!row.conditionId).map(row=>gearEffectDisplay(row)), 'general')+
      '</div></article>';
  }).filter(Boolean).join('');
  return '<div class="dossier-equipment-layout">'+
    group({id:'priority-weapons',title:'Unit-specific weapons',desc:'Workbook proposal, not a playable equipment record.',cards:needle})+
    group({id:'reliquary',title:'Legendary Reliquary weapons',desc:'Princess Protector uses standard Katana eligibility in this proposal.',cards:candidates})+
    group({id:'tmr',title:'Trust Master Reward',desc:'No Trust Master Reward is specified for Hornet in the proposal.'})+
    group({id:'related',title:'Unit & main-job equipment',desc:'No additional equipment with an exact Hornet or Princess Protector benefit is confirmed.'})+
    '</div>';
}

async function hollowKnightDossier(page,url,owner=false,rosterNav='') {
  const kit=hollowKnightKits[page.slug];
  const render=section=>profileSection(section,false,undefined,true);
  const main=kit.mainJob;
  const inherited=await hollowKnightInheritedEntries(kit);
  function abilityEntry(item) {
    const {name,cast,effects,slot,subjob,facts}=item;
    const targetingFacts=hollowKnightTargetingFacts(item);
    const targeting=hollowKnightTargetingPreview(targetingFacts);
    const asCommand=item.kind==='attack'||hollowKnightSlotIsSubjob(item);
    const details=[...(!asCommand?targetingFacts:[]),...(!kit.dossierParity&&slot?[['Workbook slot',slot]]:[])];
    const workbookDescription=kit.useDamageTierDefaults?proposalDamageDescription(effects):effects;
    return {ability:{name,anchor:hollowKnightAbilityAnchor(name),details,subjobLabel:subjob||(hollowKnightSlotIsSubjob(item)?main:undefined),archiveDescription:workbookDescription,
      ...(asCommand?{targetingFacts}:{}),...(targeting?{targeting}:{}),
      attackFacts:{...facts,elements:hollowKnightMoveElements(item,kit.element),useProposalModifier:Boolean(kit.useDamageTierDefaults),...(cast?{activation:cast,activationType:1}:{})}},
      rows:[['Effects',workbookDescription]]};
  }
  const supportNote=kit.supports[1].job!==new Map(kit.info).get('Subjob 1')?
    'The worksheet lists Samurai in Unit Info but records a Soldier passive in the Subjob 1 block. Its availability is not confirmed.':'';
  const sections=[{title:'Support Abilities',pilot:true,note:supportNote,jobGroups:kit.supports.map(({job,items},i)=>
    [job,items.map(([name,effects])=>abilityEntry({name,effects})),i+1])}];
  for(const [kind,title] of Object.entries(hollowKnightAbilityViews)){
    const entries=[...kit.abilities.filter(item=>(hollowKnightSlotIsSubjob(item)?'attack':item.kind)===kind).map(abilityEntry),...inherited.filter(item=>item.kind===kind).map(({entry})=>entry)];
    const note=kind==='reaction'&&!entries.length?'No standalone reaction is listed in this design.':kind==='attack'?
      'Limit Break: '+kit.limitBreak.toLowerCase()+'. '+(kit.dossierParity?'AP/TP costs and uses are not specified for Princess Protector.':'Exact damage modifiers, AP and TP costs, and uses are not listed.') :
      kind==='reaction'&&kit.dossierParity?'Standard subjob reactions are listed below. No separate Princess Protector reaction is specified.':'';
    const lead=kind==='attack'&&kit.useDamageTierDefaults?
      '<p class="section-note">Princess Protector uses the <a class="wiki-link" href="/effects-guide/damage-tiers">Workshop damage tier defaults</a>. Inherited moves use their own archive values.</p>':'';
    sections.push({title,entries,attackJob:main,note,lead});
  }
  const weaponLink='<p class="section-note">Signature weapon: <a class="wiki-link" href="/equipment/'+e(kit.weapon.slug)+'">'+e(kit.weapon.name)+'</a> · '+e(kit.weapon.type)+'</p>';
  const hornet=page.slug==='un-hk-p-horn';
  const revised=hollowKnightBalance.units[page.slug];
  if(hornet)sections.push({title:'Equipment',lead:await hollowKnightHornetEquipment(kit,revised),rows:[]});
  else if(!kit.dossierParity)sections.push({title:'Equipment',lead:weaponLink+'<p class="section-note">Weapon artwork pending.</p>',rows:[]});
  const views=[...reportViewNames.keys()].flatMap(title=>{
    const section=sections.find(row=>row.title===title);
    return section?[{title,id:reportAnchor(title),content:render({...section,quietHeading:true})}]:[];
  });
  if(revised&&!hornet)views.push({title:'Revised kit',id:'report-revised-kit',content:
    '<section class="unit-section hk-revised-kit" id="report-revised-kit"><h2>Revised kit proposal · TEST</h2>'+
    '<p class="section-note">Workshop TEST specification at Lv. 20, not a playable server record. The other tabs show the original workbook kit'+
    (inherited.length?' and its linked standard subjobs':'')+'.</p>'+
    hollowKnightRevisedKit(revised)+'</section>'});
  const info=render({title:'Unit Details',heading:'Unit Info',lead:kit.dossierParity?weaponLink:'',rows:[['Main Job',main],...(!kit.dossierParity?[['Weapon type',kit.weapon.type]]:[]),...kit.info,...unitDeclarationRows(null,{}, {},apiId(page.slug))]});
  const basic=render({title:'BASE STATS',rows:kit.stats,pilot:true,statsLink:true});
  const resistance=(title,rows)=>({title,rows,...(rows.length?{}:{lead:'<p class="section-note">Not listed in this design.</p>'})});
  const extra=new Map(kit.stats);
  const other=[['Critical Hit Rate',extra.get('CRIT RATE')],['Critical Damage',extra.get('CRIT DAMAGE')]].filter(([,v])=>v!=null);
  const advanced=render({title:'Advanced Statistics',heading:'Workbook stats',note:'Unlisted values are not assumed to be zero.',entries:[
    resistance('Type Res',kit.attackRes),
    ...(kit.dossierParity?[resistance('Elemental Res',[])]:[]),
    resistance('Status Ailment Res',kit.statusRes),
    ...(other.length?[{title:'Other Combat Stats',rows:other}]:[])
  ]});
  const master=render({title:'MASTER ABILITY & ENHANCEMENTS',heading:'Master Ability & Enhancements',
    lead:kit.dossierParity?profileAbility({name:'Master Ability',archiveDescription:kit.master.join('\n')},[['Effects',kit.master.join(' ')]],'',false,true):'',rows:[
    ...(!kit.dossierParity?[['Master Ability · Allies',kit.master[0]],['Master Ability · Self',kit.master[1]]]:[]),['Dream Enhancement',kit.dream],
    ['EX Job / Ability Board Enhancements',kit.board||'Not listed']
  ]});
  return layout(page.title,`<div class="canvas unit-canvas unit-dossier status-draft wotv-report client-frame custom-unit-dossier dossier-style hk-dossier">
    <div class="client-titlebar"><a class="button client-enamel" href="${e(rosterReturn('/custom-units',url,owner))}">Custom Units Browser</a>
      ${unitIdentity(page,rosterUnitFor(page,{}),rosterNav)}
      <a class="button client-enamel custom-report-jump" href="#report-active-abilities">Abilities</a>
    </div>
    <div class="client-columns">
      <div class="client-summary" role="region" aria-label="Unit status" tabindex="0">
        <section class="hero profile-hero profile-hero-with-info"><div class="hero-inner"><div class="profile-identity-strip"><span class="category art-labels">${kit.cost==null?'Cost not listed':'Cost '+e(kit.cost)}</span></div>${info}</div>${dossierArt(page)}</section>
        <div class="unit-overview">${basic}</div><div class="client-view">${master}</div>
      </div>
      <div class="client-inspector" role="region" aria-label="Unit abilities" tabindex="0" id="unit-abilities" data-default-report-view="report-active-abilities">
        <p class="source-note">Unofficial Hollow Knight fan proposal · Workbook baseline, not a playable server record. ${hornet?'':'<a class="wiki-link" href="#report-revised-kit">Revised kit in this dossier</a> · '}<a class="wiki-link" href="/hollow-knight/implementation#${e(page.slug)}">Full comparison &amp; downloads</a> · <a class="wiki-link" href="/hollow-knight/power-budget#${e(page.slug)}">Power budget</a>.</p>
        <div class="client-commandbar">${reportTabs(views)}</div>
        ${views.map(view=>`<div class="client-view" data-report-view="${view.id}">${view.content}</div>`).join('')}
      </div>
    </div>
    <dialog class="client-stats-dialog" id="unit-stats-dialog" aria-labelledby="client-stats-title" closedby="any">
      <div class="client-modal-title"><h2 id="client-stats-title">Stats Details</h2><form method="dialog"><button class="button client-enamel" aria-label="Close Stats Details" autofocus>Close</button></form></div>
      <div class="client-modal-body">${advanced}</div>
    </dialog>
  </div>`,'/custom-units',200,true);
}
