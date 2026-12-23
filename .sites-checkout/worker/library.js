const cosmeticPrefix=/^\s*cosmetic\s*:\s*/i;
// Some client display-only weapons omit the localized Cosmetic: prefix.
const cosmeticPlaceholder=/\bspecific\b|^\s*for\s+\S/i;
const isCosmeticEquipment=item=>!item?.trustRewardUnitIds?.length &&
  (item?.displayModelOnly===true || cosmeticPrefix.test(item?.name||'') || cosmeticPlaceholder.test(item?.name||''));
// An Apprentice/fallback model (negative type) is not a selectable Artifact.
const isBuildEquipment=item=>Boolean(item?.data?.status?.length&&item.data.type>=0&&!isCosmeticEquipment(item));
const cosmeticTitle=item=>(item.name||'').replace(cosmeticPrefix,'').trim()||'Unnamed cosmetic';
const libraryNames = {equipment:'Equipment','vision-cards':'Vision Cards'};
const itemRarities = ['N','R','SR','MR','UR'];
const statLabels = {hp:'HP',mp:'TP',ap:'AP',atk:'ATK',def:'DEF',mag:'MAG',mnd:'SPR',dex:'DEX',spd:'AGI',luk:'Luck',mov:'Move',jmp:'Jump',dmax:'Damage cap',hit:'Accuracy',avd:'Evasion',crt:'Critical rate',crta:'Critical evasion'};
const recordName = item => item.displayName||(item.name && item.name !== item.id ? item.name : 'Unlocalized record');
const orderedRecords = records => Object.values(records).sort((a,b)=>recordName(a).localeCompare(recordName(b),'en') || a.id.localeCompare(b.id));
const itemPath = (kind,item) => '/'+kind+'/'+encodeURIComponent(item.id);
// Preserve only public catalog controls. Formation member IDs and request-only
// parameters used by the results endpoint never travel onto dossier links.
function catalogFilterQuery(kind,params) {
  const common=['q','sort','order','rarity','stat','min','stat-rule','effect','scope','page'];
  const extra=kind==='vision-cards'?['cost','mastery','element','elementLogic','job','jobGroup','jobLogic','mainOnly','mode','vc-fit','vc-feature','vc-feature-logic']:
    kind==='equipment'?['category','category-mode','subtype','upgrade','equipJob']:kind==='espers'?['element','board','evocation',...esperCriterionKeys]:[];
  const safe=new URLSearchParams();
  if(!extra.length)return safe;
  for(const key of [...common,...extra]){
    const multiple=(kind==='equipment'&&key==='category')||(kind==='vision-cards'&&(key==='element'||key==='jobGroup'||key==='vc-feature'));
    for(const value of params.getAll(key).slice(0,multiple?24:1)){
      if(!value.trim()||value.length>(key==='stat-rule'?workshopStatRuleLength:120))continue;
      const next=new URLSearchParams(safe);
      next.append(key,value);
      if(next.toString().length<=1400)safe.append(key,value);
    }
  }
  return safe;
}
function catalogItemPath(kind,item,returnQuery) {
  return itemPath(kind,item)+(returnQuery?'?'+new URLSearchParams({fromCatalog:returnQuery}):'');
}
function catalogReturnPath(kind,url) {
  const state=(url.searchParams.get('fromCatalog')||'').slice(0,1400);
  const safe=catalogFilterQuery(kind,new URLSearchParams(state));
  return '/'+kind+(safe.size?'?'+safe:'');
}

function catalogIcon(kind,id) {
  const file=catalogArtIds[kind]?.[id];
  if(file)return '/art/'+file;
  return kind==='equipment'&&id==='AF_LW_SPE_STRN_10'?'/art/lions-fang.png':null;
}
const catalogThumbnail=(url,size=60)=>url?'<img class="catalog-thumbnail" src="'+e(url)+'" alt="" width="'+size+'" height="'+size+'" loading="lazy" decoding="async">':'';
const workshopHero = (title,icon,lead='') => '<section class="hero"><div class="hero-inner">'+catalogThumbnail(icon,72)+(lead?'<div class="workshop-hero-heading">':'')+'<h1>'+e(title)+'</h1>'+lead+(lead?'</div>':'')+'</div></section>';

// Artifact.status is the untyped archive row, not every client equipment type.
// Compare both upgrade records to the December 6 archive before using JP typed caps.
const equipmentClientProfiles = {
  AF_LW_SWO_041: {label:'Assault',expected:{hp:52,atk:204,mag:264,crt:20},stats:{hp:31,atk:204,mag:132,crt:5}},
  AF_LW_SWO_041_1: {label:'Assault',expected:{hp:57,atk:245,mag:290,crt:22},stats:{hp:34,atk:245,mag:145,crt:5}},
  AF_LW_ARM_039: {label:'Shield',expected:{hp:1942,def:22,mnd:12,crta:15},stats:{hp:1359,def:22,mnd:6,crta:15}},
  AF_LW_ARM_039_1: {label:'Shield',expected:{hp:2136,def:26,mnd:18,crta:17},stats:{hp:1495,def:26,mnd:9,crta:17}},
  AF_LW_ACC_077: {label:'Shield',expected:{hp:718,atk:120,def:18,mag:120,mnd:16,crt:65},stats:{hp:502,atk:60,def:18,mag:60,mnd:8,crt:16}},
  AF_LW_ACC_077_1: {label:'Shield',expected:{hp:790,atk:144,def:20,mag:144,mnd:18,crt:72},stats:{hp:553,atk:72,def:20,mag:72,mnd:9,crt:18}}
};
function equipmentClientProfile(item) {
  const profile=equipmentClientProfiles[item?.id];
  const archived=item?.data?.status?.at(-1);
  return profile&&Object.keys(archived||{}).length===Object.keys(profile.expected).length&&
    Object.entries(profile.expected).every(([key,value])=>archived[key]===value)?profile:null;
}
const equipmentTypeRules=new Map(equipmentTypeData.types.map(type=>[type.id,type]));
function equipmentTypeOptions(item) {
  const archived=item?.data?.status?.at(-1);
  if(!archived||equipmentTypeData.archiveSha256!==apiSource.sourceSha256)return [];
  return (equipmentTypeData.lots[item.data.rtype]||[]).map(id=>{
    const rule=equipmentTypeRules.get(id);
    const verified=equipmentClientProfile(item);
    return {id,label:rule.label,stats:verified?.label===rule.label?verified.stats:
      Object.fromEntries(Object.entries(archived).map(([key,value])=>[key,(Math.trunc(value*(rule.rates[key]??100)/100)||0)]))};
  });
}
function equipmentTypeFor(item,value) {
  const options=equipmentTypeOptions(item);
  return options.length===1?options[0]:options.find(type=>item.id+':'+type.id===value)||null;
}
function equippedTypeLabel(member,key) {
  return equipmentTypeFor(member.items[key],member.params.get(teamKey(member.number,key)+'-type'))?.label||'';
}

function equipmentClientProfileQuery(item,profile,field) {
  return new URLSearchParams({[field]:item.id}).toString();
}
function equipmentTypeSuffix(item) {
  const profile=equipmentClientProfile(item);
  return profile?' · '+profile.label:'';
}

// Continuation 175 also appears in Bartz's localized HP-threshold Magic DR.
function gearHpThreshold(type,calc,buff,targetsOthers) {
  if(!targetsOthers&&[527,528].includes(type)&&calc===30&&buff?.continues?.length===1&&
    buff.continues[0]===175&&!buff.conds?.length&&!buff.turn&&!buff.timing) return 'When HP is at least 50%';
}
function tierTable(sources) {
  const keys = new Set(sources.flatMap(source=>Object.keys(source.stats)));
  const shown = [...Object.keys(statLabels), ...[...keys].filter(key=>!Object.hasOwn(statLabels,key))].filter(key=>keys.has(key));
  if (!shown.length) return '<p>No stat values in the source record.</p>';
  const headers = sources.map(source=>'<th scope="col">'+e(source.label)+'</th>').join('');
  const rows = shown.map(key=>'<tr><th scope="row">'+e(statLabels[key] || key)+'</th>'+sources.map(({stats})=>{
    const value = stats[key];
    return '<td'+(value < 0 ? ' class="negative-stat"' : '')+'>'+e(value ?? '—')+'</td>';
  }).join('')+'</tr>').join('');
  return '<div class="workshop-table" tabindex="0" role="region" aria-label="Exported stat tiers"><table><thead><tr><th scope="col">Stat</th>'+headers+'</tr></thead><tbody>'+rows+'</tbody></table></div>';
}

function describeCardRestriction(row,condition,units) {
  const parts=[];
  const named=(condition?.units||[]).map(id=>units[id]?.name).filter(Boolean);
  if(named.length)parts.push(named.join(' / '));
  if(row.elementIds?.length)parts.push(row.elementIds.map(id=>elements[id-1]).filter(Boolean).join(' / '));
  if(row.jobGroups?.length)parts.push(row.jobGroups.join(' / ')+(row.mainJobGroups?.length&&!row.jobs?.length?' (main job)':''));
  else if(row.jobs?.length||row.mainJobs?.length)parts.push('Specific jobs');
  if(row.mode)parts.push(partyModeName(row.mode));
  if(row.trigger)parts.push('In battle · conditional');
  return parts.filter(Boolean).join(' · ')||'Restricted recipients';
}
// Use the same archive shape keys as the unit-report targeting renderer.
// Unmapped compound shapes keep their recorded text rather than a fake grid.
function cardActionTargeting(data,{strict=false,description=''}={}){
  const {range_l:range=0,eff_l:area=0,range_h:rangeHeight,eff_h:areaHeight,
    selectable_target_num:targets}=data;
  const flight=abilityTrajectoryData(data);
  const rangeShape=({0:'plus',1:'diamond',10:'line'})[data.range_s??(strict&&range?undefined:0)];
  const areaShapes={0:'plus',1:'diamond',5:'x'};
  const recordedArea=areaShapes[data.eff_s??(strict&&area?undefined:0)];
  const areaShape=data.range_s===10?'line':area?recordedArea:strict&&!recordedArea?null:'single';
  const cost=[['AP Cost',data.cost_ap],['TP Cost',data.cost_mp],['Uses',data.count]].filter(([,n])=>Number.isFinite(n));
  const casterArea=strict&&range===0&&area>0&&/within (?:the )?area around (?:self|the caster)/i.test(description);
  const mapTarget=strict&&range===0&&data.eff_s===100?
    description.match(/\ball (enemies|allies) on the map\b/i)?.[1]:null;
  const knownSelf=range>0||data.target===0||data.selfsel===1||casterArea;
  const exactGrid=rangeShape&&areaShape&&knownSelf&&(!strict||(range+area<=6&&!(data.range_s===10&&data.range_w>1)));
  const aim=mapTarget
    ?'<div class="vc-action-targeting-fallback">'+profileFields([['Target Area','All '+mapTarget.toLowerCase()+' on the map']])+
      (cost.length?attackCostPanel(cost):'')+'</div>'
    :exactGrid
    ?abilityTargeting({...flight,rangeShape,range,areaShape,area,rangeHeight,areaHeight,targets:targets>1?targets:undefined},cost)
    :'<div class="vc-action-targeting-fallback">'+profileFields([
      ...(range>0?[['Range',range+' tiles']]:[]),
      ...(Number.isFinite(rangeHeight)?[['Range Height',rangeHeight]]:[]),
      ...(Number.isFinite(areaHeight)&&(!strict||areaHeight<99)?[['Area Height',areaHeight]]:[]),
      ...(strict&&area>0?[['Area size',area+' tiles from the center']]:[]),
      ...abilityTrajectoryRows(flight),
      ...(targets>1?[['Targets','Up to '+targets]]:[]),
      ['Target Area',range>0?'Targets within range · exact tile pattern not verified':'Exact tile pattern not verified']])+
      (cost.length?attackCostPanel(cost):'')+'</div>';
  return '<div class="vc-action-targeting"><h4>Targeting</h4>'+aim+'</div>';
}
function equipmentGrantedAction(item,skill){
  return Boolean(item&&skill?.data?.type===1&&skill.name&&skill.name!==skill.id&&
    (item.data?.trust||skill.data.slot===1&&Number.isFinite(skill.data.count)&&skill.data.count>0));
}
// Catalog effects are normally summarized beside the item. Archive prose is
// retained when it adds information, while data-only sources get one compact
// verified effect display instead of a no-description placeholder.
function catalogAbilityDescription(skill,report,description=skill?.description){
  const prose=typeof description==='string'?description.trim():'';
  const uncovered=prose&&report?.archiveValues?report.archiveValues.filter(row=>
    row.turns||!catalogEffectKey(prose).includes(catalogEffectKey(row.label+' '+row.value))):report?.archiveValues;
  return (prose?'<p class="prose catalog-ability-copy" data-archive-ability-description>'+e(prose)+'</p>':'')+
    archiveAbilityEffectsBlock({...report,archiveValues:uncovered});
}
const catalogEffectKey=text=>String(text).normalize('NFKC').toLowerCase().trim()
  .replace(/\batk\b/g,'attack').replace(/\baccuracy rate\b/g,'accuracy')
  .replace(/[−–]/g,'-').replace(/\s+/g,' ').replace(/[.]$/,'');
function catalogLinkedPassive(skill,report,recorded){
  const prose=skill.description?.trim();
  const matches=row=>recorded.has(catalogEffectKey(row.label+' '+row.value));
  const values=report?.archiveValues||[];
  // Only drop localized prose if it is literally the already shown stat line.
  if(prose&&!recorded.has(catalogEffectKey(prose)))return catalogAbilityDescription(skill,report);
  return archiveAbilityEffectsBlock({...report,archiveValues:values.filter(row=>row.turns||!matches(row))});
}
function equipmentTmrSources(item,publicUnits){
  const ids=[...new Set(item?.trustRewardUnitIds??[])];
  if(!item?.data?.trust&&!ids.length)return null;
  const rows=ids.map(id=>publicUnits.get(id)).filter(unit=>unit?.name&&unit.workshop?.slug);
  return {rows,unverified:rows.length!==ids.length||!ids.length};
}
function equipmentTmrMarkup(info,links=false){
  if(!info)return '';
  const names=info.rows.map(unit=>links?'<a href="/pages/'+e(encodeURIComponent(unit.workshop.slug))+'">'+e(unit.name)+'</a>':e(unit.name));
  if(info.unverified)names.push(names.length?'Other source not verified':'Source not verified');
  return '<p class="prose" data-equipment-tmr-source><strong>Trust Master Reward:</strong> '+names.join(' · ')+'</p>';
}
async function listedQuestRewardMarkup(kind,itemId){
  const snapshot=await tableData('listed-quest-rewards');
  const rows=snapshot.rows?.[kind]?.[itemId];
  if(!rows?.length)return '';
  return '<section class="article" aria-labelledby="listed-quest-rewards" data-listed-quest-rewards>'+
    '<h2 id="listed-quest-rewards">Listed quest rewards</h2>'+
    '<p>From the December 11, 2026 archive. This shows a listed reward, not a repeatable drop or proof that the quest is currently open.</p>'+
    teamTable(['Quest','Quantity'],rows.map(row=>[row.title+' ('+row.questId+')','×'+row.quantity]),'Listed quest rewards')+'</section>';
}
async function itemLibrary(url,kind,id,db) {
  if(!id)return equipmentLibrary(url,kind,db);
  const table = await tableData(kind);
  const title = libraryNames[kind];
  const path = '/'+kind;
  if (id) {
    const item = Object.hasOwn(table,apiId(id)) && table[apiId(id)];
    if(kind==='equipment'&&isCosmeticEquipment(item))return redirect('/cosmetics?q='+encodeURIComponent(cosmeticTitle(item)));
    if (!item) return layout('Record not found','<div class="canvas"><h1>Record not found</h1><a href="'+path+'">'+title+'</a></div>',path,404);
    const data = item.data;
    const [abilities,buffs,links,units]=await Promise.all(['abilities','effects','mastery-links','units'].map(tableData));
    const linked = [...new Set(item.abilityIds)].map(key=>abilities[key]).filter(skill=>skill && skill.name && skill.name !== skill.id);
    const isGrantedAction=skill=>kind==='vision-cards'?[7,8].includes(skill.data?.type):kind==='equipment'&&equipmentGrantedAction(item,skill);
    const cards=kind==='vision-cards'?await cardIndex():null;
    const [indexed,gearConditions]=cards?[cards.records[item.id],null]:await Promise.all([
      equipmentIndex().then(index=>index[item.id]),tableData('team-rules').then(rules=>rules.gearConditions)]);

    const recorded=new Set((indexed?.effects||[]).filter(row=>Number.isFinite(row.value)).map(row=>
      catalogEffectKey(row.name+' '+signedAmount(cards?cardDisplayValue(row.value):row.value)+(row.percent?'%':''))));
    const renderLinked=skill=>{
      const report=sourceAbilityReport(skill,abilities,buffs,links);
      const active=isGrantedAction(skill);
      const description=active?catalogAbilityDescription(skill,report):catalogLinkedPassive(skill,report,recorded);
      if(!active&&!description)return '';
      return '<li'+(active?' class="vc-active-ability"':'')+'><h3>'+e(skill.name)+'</h3>'+description+
        (active?cardActionTargeting(skill.data,{strict:kind==='equipment',description:skill.description}):'')+'</li>';
    };
    const activeAbilities=linked.filter(isGrantedAction).map(renderLinked).join('');
    const effects=linked.filter(skill=>!isGrantedAction(skill)).map(renderLinked).join('');
    const restrictionRefs=new Map();
    const rows=[...new Map((indexed?.effects||[]).map(row=>{
      const scope=row.scope.map(key=>(kind==='equipment'?gearScopes:vcScopes)[key]).filter(Boolean).join(' · ');
      const definition=cards?.conditions[row.conditionId]??gearConditions?.[row.conditionId];
      const recipients=row.conditionId?describeCardRestriction(kind==='equipment'?{...row,trigger:null}:row,definition,units):'';
      const namedUnits=(definition?.units||[]).map(id=>units[id]).filter(unit=>unit?.name);
      const plain=namedUnits.map(unit=>unit.name).join(' / ');
      const condition=[recipients,kind==='equipment'?row.trigger:!row.conditionId&&row.trigger?'In battle · conditional':''].filter(Boolean).join(' · ');
      if(plain&&condition.startsWith(plain))restrictionRefs.set(condition,namedUnits.map(unit=>
        inlineReferenceMarkup(unit.name,partyUnitPortrait(unit))).join(' / ')+e(condition.slice(plain.length)));
      const value=cards?cardDisplayValue(row.value):row.value;
      const tuple=[row.name,Number.isFinite(value)?(value>0?'+':'')+value+(row.percent?'%':''):'—',scope,condition||'—'];
      return [JSON.stringify(tuple),tuple];
    })).values()];
    const effectTable=cards&&indexed?.effects?.length?'<section class="article item-effects-report vc-detail-report" data-vc-reference-panel="effects" data-vc-reference-id="'+e(item.id)+'"><h2>Recorded effects</h2><p>Max recorded Main Card values, before loadout stacking.</p>'+
      vcMechanicsMarkup(indexed.effects.map(row=>vcMechanicRow(row,cards.conditions,units)))+
      (indexed.effects.some(row=>areaPenMechanicLabel(row.name))?'<p>'+areaPenLink('Explore Area Pen')+'</p>':'')+'</section>':rows.length?'<section class="article item-effects-report"><h2>Recorded effects</h2><p>Values are from this exact record, before loadout stacking. A dash means no number is recorded for that effect.</p>'+
      teamTable(['Effect','Amount','Applies as','Restriction'],rows,'Recorded effects',(text,column)=>column===3?restrictionRefs.get(text):undefined)+'</section>':'';
    const tmrSource=kind==='equipment'&&(data.trust||item.trustRewardUnitIds?.length)?
      equipmentTmrSources(item,new Map((await listApiUnits(db)).map(unit=>[unit.id,unit]))):null;
    const facts = [itemRarities[data.rare] && ['Rarity',itemRarities[data.rare]],data.cost !== undefined && ['Cost',data.cost]].filter(Boolean);
    const field = kind === 'equipment' ? (data.trust?'gear3':'gear1') : 'card1';
    const canEquip=kind!=='equipment'||isBuildEquipment(item);
    const stats=data.status||[];
    const clientProfile=kind==='equipment'?equipmentClientProfile(item):null;
    const comparison=indexed?gearCompareSnapshot(kind,indexed):null;
    const typedOption=clientProfile&&equipmentTypeOptions(item).find(option=>option.label===clientProfile.label);
  const listedQuestRewards=await listedQuestRewardMarkup(kind,item.id);
    if(kind==='equipment'){
      const art=catalogIcon(kind,item.id);
      const types=equipmentTypeOptions(item);
      const statRows=stats.length?[{label:data.rtype?'Archive (untyped)':'Max recorded',stats:stats.at(-1)},
        ...types.map(type=>({label:type.label+(clientProfile?.label===type.label?' · Lv. 50 ('+(item.id==='AF_LW_ARM_039_1'?'in game':'JP reference')+')':' (estimate)'),stats:type.stats}))]:[];
      const jobs=await equipmentJobFamilies();
      const jobLabels=indexed?.extraEquipRule?[]:[...jobs.values()].filter(group=>equipmentTypesFit(group.types,indexed?.equipCategories)).sort((a,b)=>a.label.localeCompare(b.label,'en'));
      const wear=jobLabels.length?'<section class="equipment-detail-section"><h2>Equippable main-job families</h2><ul class="equipment-detail-jobs">'+
        jobLabels.map(group=>'<li>'+inlineReferenceMarkup(group.label,group.art)+'</li>').join('')+'</ul></section>':'';
      return layout(recordName(item),'<div class="canvas equipment-detail-reference"><div class="pagebar"><a href="'+e(catalogReturnPath(kind,url))+'">Equipment</a>'+
        (canEquip&&comparison?renderCatalogTry(comparison,field):'')+(comparison?renderCatalogPin(comparison):'')+'</div>'+
        '<div class="equipment-detail-ledger"><section class="equipment-detail-identity"><h1>'+e(recordName(item))+'</h1>'+
        (art?'<img src="'+e(art)+'" width="152" height="152" alt="">':'')+
        profileFields([...facts,...(indexed?.subtypes?.length?[['Type',indexed.subtypes.join(' / ')]]:[]),
          ...(indexed?.equipRestriction?[['Restriction',indexed.equipRestriction]]:[])])+
        equipmentTmrMarkup(tmrSource,true)+(!canEquip?'<p>Not selectable in a loadout.</p>':'')+'</section>'+
        '<div class="equipment-detail-information"><section class="equipment-detail-section"><h2>Equipment stats</h2>'+tierTable(statRows)+
        (types.some(type=>clientProfile?.label!==type.label)?'<p>Growth-type estimates use the recorded archive values. They aren’t verified client caps.</p>':'')+
        (typedOption&&comparison?renderCatalogTry(comparison,field,typedOption):'')+
        (stats.length>1?'<details><summary>All exported stat tiers</summary>'+tierTable(stats.map((values,index)=>({label:'Tier '+(index+1),stats:values})))+'</details>':'')+'</section>'+
        wear+effectTable+
        (activeAbilities?'<section class="equipment-detail-section vc-active-abilities" id="active-abilities"><h2>Active abilities</h2><ul class="workshop-abilities">'+activeAbilities+'</ul></section>':'')+
        (effects?'<section class="equipment-detail-section"><h2>Linked abilities</h2><ul class="workshop-abilities">'+effects+'</ul></section>':'')+
        listedQuestRewards+(item.description?'<details class="equipment-detail-lore"><summary>Lore</summary><p>'+e(item.description)+'</p></details>':'')+
        '</div></div>'+(comparison?renderCatalogTray(kind,false):'')+'</div>',path);
    }
    return layout(recordName(item), '<div class="canvas"><div class="pagebar"><a href="'+e(catalogReturnPath(kind,url))+'">'+title+'</a>'+
      (canEquip&&comparison?renderCatalogTry(comparison,field):'')+(comparison?renderCatalogPin(comparison):'')+'</div>'+
      workshopHero(recordName(item),kind==='vision-cards'?(catalogIcon('vision-card-reference',item.id)||catalogIcon(kind,item.id)):catalogIcon(kind,item.id))+(item.description ? '<p class="prose">'+e(item.description)+'</p>' : '')+
      (facts.length ? '<section class="article">'+profileFields(facts)+'</section>' : '')+
      equipmentTmrMarkup(tmrSource,true)+listedQuestRewards+
      (kind==='equipment'&&!canEquip?'<p class="prose">Built-in fallback record. This item is not selectable in a loadout.</p>':'')+
      '<section class="article"'+(cards?' data-vc-reference-panel="stats" data-vc-reference-id="'+e(item.id)+'"':'')+'><h2>Max recorded stats</h2>'+
      (kind==='equipment'&&data.rtype?'<p>Archive values are not necessarily the max stats of a specific crafted type.</p>':'')+
      tierTable(stats.length?[...(clientProfile?[{label:clientProfile.label+' · Lv. 50 ('+(item.id==='AF_LW_ARM_039_1'?'in game':'JP reference')+')',stats:clientProfile.stats}]:[]),
        {label:kind==='equipment'&&data.rtype?'Archive (untyped)':'Max recorded',stats:stats.at(-1)}]:[])+
      (typedOption&&comparison?renderCatalogTry(comparison,field,typedOption):'')+
      (stats.length>1?'<details><summary>All exported stat tiers</summary>'+tierTable(stats.map((stats,index)=>({label:'Tier '+(index+1),stats})))+'</details>':'')+'</section>'+
      (activeAbilities?'<section class="article vc-active-abilities" id="active-abilities"'+(cards?' data-vc-reference-panel="active" data-vc-reference-id="'+e(item.id)+'"':'')+'><h2>Active abilities</h2><ul class="workshop-abilities">'+activeAbilities+'</ul></section>':'')+effectTable+(effects ? '<section class="article"'+(cards?' data-vc-reference-panel="linked" data-vc-reference-id="'+e(item.id)+'"':'')+'><h2>Linked abilities</h2><ul class="workshop-abilities">'+effects+'</ul></section>' : '')+(comparison?renderCatalogTray(kind,false):'')+
      '</div>',path);
  }
}

function referenceSelect(key,label,value,options,defaultValue='') {
  return '<label>'+e(label)+'<select name="'+e(key)+'"'+(defaultValue?' data-filter-default="'+e(defaultValue)+'"':'')+'>'+
    options.map(([id,name])=>'<option value="'+e(id)+'"'+(String(id)===String(value)?' selected':'')+'>'+e(name)+'</option>').join('')+'</select></label>';
}
function referenceFilterResetLink(path) {
  return '<a class="button" data-result-filter-clear href="'+e(path)+'">Reset filters</a>';
}
function referenceEmptyResults(path,message,hint='') {
  return '<div class="empty equipment-empty"><p>'+e(message)+'</p>'+
    (hint?'<p>'+e(hint)+'</p>':'')+referenceFilterResetLink(path)+'</div>';
}

// Stable heading survives automatic result replacement and works without JS.

const workshopResultsStatus=(id,summary,note='')=>'<div class="workshop-results-heading"><h2 id="'+e(id)+'" tabindex="-1">Results</h2>'+
  '<p data-roster-count role="status">'+e(summary)+'</p><span class="workshop-results-progress" data-results-progress hidden>Updating results…</span>'+
  (note?'<span class="workshop-results-note">'+note+'</span>':'')+'</div>';
const referenceCatalogActions=path=>'<div class="filter-actions workshop-action-row"><button type="submit" data-filter-submit>Search</button><a class="button" data-filter-clear href="'+e(path)+'">Reset filters</a></div>';
const workshopFilterDock=(advanced,actions)=>'<div class="workshop-filter-dock">'+advanced+actions+'</div>';
function referenceCatalogBody(path,controls,html,summary,note='',guide=false,shared=null) {
  const equipment=path==='/equipment';
  const railBefore=equipment?'<div class="equipment-filter-rail">':'';
  const railAfter=equipment?'<aside class="equipment-filter-footer" aria-label="Equipment filter preferences" data-equipment-filter-footer><p>'+
    e(workshopReferenceLead[path])+'</p></aside></div>':'';
  return '<div class="browser-filter-workspace">'+railBefore+'<form class="gear-search-form reference-catalog-filters workshop-filter-panel workshop-master-filters" role="search" aria-labelledby="workshop-master-filter-title" action="'+e(path)+'" data-live-filters data-reference-filters>'+
    '<div class="workshop-master-filter-head" data-catalog-filter-head><h2 id="workshop-master-filter-title">Filters</h2>'+
    '<div class="workshop-master-filter-meta" data-catalog-filter-meta>'+referenceCatalogActions(path)+
    '</div></div>'+controls+'</form>'+railAfter+'<div class="browser-filter-results">'+
    workshopResultsStatus('catalog-results-heading',summary,note)+
    (Object.hasOwn(catalogCompareKinds,path.slice(1))?renderCatalogTray(path.slice(1),true,shared):'')+
    '<p data-filter-error role="status" hidden></p><div id="catalog-results" data-roster-results'+(guide?' data-effect-guide-results':'')+'>'+html+'</div></div></div>';
}

async function cosmeticGallery(url) {
  const path='/cosmetics';
  const params=url.searchParams;
  const q=(params.get('q')||'').trim().slice(0,100);
  const term=lookupText(q).split(' ').filter(Boolean);
  const artMode=['yes','no'].includes(params.get('art'))?params.get('art'):'';
  const items=Object.values(await tableData('equipment')).filter(isCosmeticEquipment).map(item=>({name:cosmeticTitle(item),art:catalogIcon('equipment',item.id)}))
    .filter(item=>(!artMode||(artMode==='yes')===Boolean(item.art))&&term.every(word=>lookupText(item.name).includes(word)))
    .sort((a,b)=>a.name.localeCompare(b.name,'en'));
  const summary=items.length+' '+(items.length===1?'cosmetic':'cosmetics');
  const illustrated=items.filter(item=>item.art), missing=items.filter(item=>!item.art);
  const visual=workshopCatalogBars('Artwork coverage','Artwork presence in the archive',
    workshopCountBy(items,item=>item.art?'Artwork available':'Artwork not in archive'),items.length,
    ['Artwork available','Artwork not in archive']);
  const html=visual+(items.length?
    (illustrated.length?'<div class="grid cosmetic-grid">'+illustrated.map(({name,art})=>
      '<article class="card workshop-item cosmetic-card"><div class="cosmetic-art"><img src="'+e(art)+'" alt="'+e(name)+
      ' cosmetic artwork" width="150" height="150" loading="lazy" decoding="async"></div><h3>'+e(name)+'</h3></article>').join('')+'</div>':'')+
    (missing.length?'<section class="cosmetic-unillustrated"><h2>Artwork not in the archive <small>'+missing.length+'</small></h2><ul>'+
      missing.map(({name})=>'<li>'+e(name)+'</li>').join('')+'</ul></section>':''):
    referenceEmptyResults(path,artMode==='yes'?'No matching cosmetics have artwork in the archive.':
      artMode==='no'?'No matching cosmetics are missing artwork.':'No cosmetics match these filters.'));
  if(params.get('view')==='results')return json({html,summary});
  const controls='<div class="vc-main-controls cosmetic-controls"><label>Search cosmetics<input type="search" name="q" maxlength="100" value="'+e(q)+'" placeholder="Search by cosmetic name"></label>'+
    referenceSelect('art','Artwork',artMode,[['','All records'],['yes','With artwork'],['no','Unillustrated only']])+'</div>';
  return layout('Cosmetics','<div class="canvas reference-catalog"><section class="listing">'+workshopReferenceHeading('/cosmetics','Cosmetics')+
    referenceCatalogBody(path,controls,html,summary,'Artwork only. Cosmetics do not affect builds.')+'</section></div>',path);
}

// Confirmed craftable associations. They do not grant effects or restrict who can equip them.
const workshopSignatureCraftables=Object.freeze({
  // Square Enix identifies 紫電 as Lasswell’s katana and a craftable WOTV weapon;
  // this association adds discovery only, not unit-exclusive effects.
  // https://www.jp.square-enix.com/FFBE/character/season2/chara10.html
  // https://jp.finalfantasy.com/news/3079/
  UN_LW_P_LSWL:'AF_LW_KAT_008',
  UN_PRS5_P_JOKR:'AF_PRS5_DAG_000',UN_PRS5_P_JOKT:'AF_PRS5_DAG_000',
  UN_PRS5_P_QUEN:'AF_PRS5_FIS_000',UN_PRS5_P_QUNT:'AF_PRS5_FIS_000',
  UN_PRS5_P_VOLT:'AF_PRS5_SWO_000',UN_PRS5_P_VLTT:'AF_PRS5_SWO_000'
});
function signatureWeaponAssociation(item,unit){
  if(!item||!unit?.id)return '';
  const belongs=family=>item.id===family||(/_[1-6]$/.test(item.id)&&item.id.slice(0,-2)===family);
  const craftable=workshopSignatureCraftables[unit.id];
  if(craftable&&belongs(craftable))return 'Signature craftable';
  const native=workshopNativeSignatureWeapons.units[unit.id];
  return native&&Object.keys(native).some(belongs)?'Signature weapon':'';
}
// Dossier relevance is a benefit explicitly keyed to this exact unit or its
// recorded main job, not mere equipability, an element, or a weapon group.
function dossierEquipmentMatch(item,unit,rules,skills){
  if(!isBuildEquipment(item)||item.data.trust||item.trustRewardUnitIds?.length||!gearFits(item,unit,rules))return null;
  const mainJob=unit.jobs?.[0]?.id, entries=[];
  for(const [index,[abilityId,rows]] of (rules.gear[item.id]?.at(-1)||[]).entries()){
    const conditionId=item.data.passives_condition?.[index];
    const condition=rules.gearConditions[conditionId];
    if(!condition)continue;
    const named=condition.units?.includes(unit.id);
    const main=mainJob&&condition.mainjobs?.some(required=>sameConditionJob(required,mainJob));
    if(!named&&!main||teamCondition(condition,unit,rules,condition.scope)!==true)continue;
    if(!rows.length&&!equipmentGrantedAction(item,skills[abilityId]))continue;
    entries.push({conditionId,scope:named?'Unit-specific benefit':'Main-job benefit',abilityId});
  }
  return entries.length?entries:null;
}
function dossierEquipmentFamily(item){
  const rank=String(item.name).match(/\s\+(\d+)(?=\s*(?:\(|$))/);
  return rank?{key:item.id.replace(/_\d+(?:_[A-Z])?$/,''),upgrade:Number(rank[1])}:{key:item.id,upgrade:0};
}
// Two exact recipient lists identify these weapon families without inferring acquisition.
function dossierPriorityWeapon(item,rules){
  const d=item.data,stem=/^AF_LW_([A-Z]+_\d+)$/.exec(item.id)?.[1];
  if(!stem||d.type!==0||d.rare!==4||d.cap!==1||!['AEC_'+stem,'AEC_LW_'+stem].includes(d.equip))return false;
  return new Set((d.passives_condition??[]).filter(id=>rules.gearConditions[id]?.units?.length)).size===2;
}
async function renderDossierEquipment(unit){
  const [equipment,rules,skills,effects,links,index]=await Promise.all(
    ['equipment','team-rules','abilities','effects','mastery-links'].map(tableData).concat(equipmentIndex()));
  const rewards=[],related=new Map(),reliquaryWeapons=new Map(),priorityWeapons=[];
  for(const item of Object.values(equipment)){
    if(!isBuildEquipment(item))continue;
    if(item.trustRewardUnitIds?.includes(unit.id)){rewards.push(item);continue;}
    const match=dossierEquipmentMatch(item,unit,rules,skills)||[];
    const signature=gearFits(item,unit,rules)?signatureWeaponAssociation(item,unit):'';
    if(match.some(row=>row.scope==='Unit-specific benefit')&&dossierPriorityWeapon(item,rules)){
      priorityWeapons.push({item,match});
      continue;
    }
    const {key,upgrade}=dossierEquipmentFamily(item);
    const reliquary=Object.hasOwn(workshopReliquaryEquipment.items,key)&&item.data.type===0&&gearFits(item,unit,rules)&&
      gearFitsSlot(item,'gear1')&&item.data.rtype&&item.data.rtype===equipment[key]?.data.rtype;
    if(reliquary){
      if(!reliquaryWeapons.has(key)||upgrade>reliquaryWeapons.get(key).upgrade)reliquaryWeapons.set(key,{item,match,upgrade});
      continue;
    }
    if(!match.length&&!signature)continue;
    if(!related.has(key)||upgrade>related.get(key).upgrade)related.set(key,{item,match,upgrade,signature});
  }
  const render=(item,match=[],{signature=false,reward=false,reliquary=false}={})=>{
    const icon=catalogIcon('equipment',item.id);
    const name=statSlotName(item);
    const conditionIds=new Set(match.map(row=>row.conditionId));
    const summary=index[item.id];
    const benefits=(summary?.effects||[]).filter(row=>conditionIds.has(row.conditionId)||reliquary&&!row.conditionId);
    const abilityIds=reliquary?(rules.gear[item.id]?.at(-1)||[]).flatMap(([id],i)=>{
      const condition=item.data.passives_condition?.[i];
      return !condition||conditionIds.has(condition)?[id]:[];
    }):match.length?match.map(row=>row.abilityId):item.abilityIds;
    const actions=[...new Set(abilityIds)].map(id=>skills[id]).filter(skill=>equipmentGrantedAction(item,skill));
    const tags=[...new Set([...(reliquary?['Reliquary weapon']:[]),...(signature?[signature]:[]),...match.map(row=>row.scope)])];
    const info='<div class="dossier-equipment-info"><h4><a href="/equipment/'+e(item.id)+'">'+
      (icon?'<img src="'+e(icon)+'" width="44" height="44" alt="" loading="lazy">':'')+'<span>'+e(name)+'</span></a></h4>'+
      (tags.length?'<div class="dossier-equipment-scopes">'+tags.map(tag=>'<span class="dossier-equipment-scope">'+inlineReferenceMarkup(tag,
        tag==='Main-job benefit'?inlineMainJobArt(unit.jobs?.[0]):tag==='Unit-specific benefit'?partyUnitPortrait(unit):'')+'</span>').join('')+'</div>':'')+
      (!match.length&&summary?.stats?.length?profileFields(summary.stats.map(([label,value])=>[label,String(value)])):'')+
      (benefits.length?'<ul class="dossier-equipment-benefits">'+benefits.map(row=>'<li>'+e([gearEffectDisplay(row),row.trigger,rules.gearConditions[row.conditionId]?.scope?
        partyModeName(rules.gearConditions[row.conditionId].scope):''].filter(Boolean).join(' · '))+'</li>').join('')+'</ul>':'')+'</div>';
    const active=actions.map(skill=>'<div class="vc-active-ability dossier-equipment-action"><h5>'+e(skill.name)+'</h5>'+
      catalogAbilityDescription(skill,sourceAbilityReport(skill,skills,effects,links))+
      cardActionTargeting(skill.data,{strict:true,description:skill.description})+'</div>').join('');
    return '<article class="unit-entry dossier-equipment-item'+(reward?' dossier-equipment-reward':'')+'">'+info+
      (active?'<div class="dossier-equipment-actions">'+active+'</div>':'')+'</article>';
  };
  const byName=(a,b)=>statSlotName(a.item).localeCompare(statSlotName(b.item),'en');
  const grid=rows=>rows.length===1?rows[0]:'<div class="dossier-equipment-grid">'+rows.join('')+'</div>';
  const group=({title,cards,empty='',help='',attr=''})=>'<section class="dossier-equipment-group"'+attr+'><h3>'+e(title)+'</h3>'+
    (help?'<p class="dossier-equipment-note">'+e(help)+'</p>':'')+(cards.length?grid(cards):'<p class="dossier-equipment-empty">'+e(empty)+'</p>')+'</section>';
  const priority=priorityWeapons.length?group({title:'Unit-specific weapons',attr:' data-dossier-priority-weapons',
    help:'These weapons have bonuses for this unit.',cards:priorityWeapons.sort(byName).map(({item,match})=>render(item,match))}):'';
  const reliquary=reliquaryWeapons.size?group({title:'Legendary Reliquary weapons',attr:' data-dossier-reliquary',
    help:'Equippable rewards from Legendary Reliquary waves.',cards:[...reliquaryWeapons.values()].sort(byName)
      .map(({item,match})=>render(item,match,{reliquary:true}))}):'';
  const personal=group({title:'Trust Master Reward',empty:'No Trust Master Reward is linked in the archive.',
    cards:rewards.map(item=>render(item,[],{reward:true}))});
  const other=group({title:'Unit & main-job equipment',
    help:'Shows signature weapons and equipment with a bonus for this unit or its main job.'+([...related.values()].some(row=>row.signature)?' Signature associations do not change equip restrictions.':''),
    empty:'No other equipment with a matching unit or main-job bonus was found.',
    cards:[...related.values()].sort((a,b)=>Number(Boolean(b.signature))-Number(Boolean(a.signature))||Number(!a.match.some(row=>row.scope==='Unit-specific benefit'))-
      Number(!b.match.some(row=>row.scope==='Unit-specific benefit'))||byName(a,b)).map(({item,match,signature})=>render(item,match,{signature}))});
  return '<div class="dossier-equipment-layout">'+priority+reliquary+personal+other+'</div>';
}
