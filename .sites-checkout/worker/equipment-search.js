// Shared equipment finder: the Worker checks the export; the picker filters the same projected records locally.
const gearStatNames={hp:'HP',mp:'TP',ap:'AP',atk:'ATK',mag:'MAG',def:'DEF',mnd:'SPR',spd:'AGI',dex:'DEX',luk:'Luck',
  hit:'Accuracy',avd:'Evasion',crt:'Critical Rate',crta:'Critical Evasion',mov:'Move',jmp:'Jump',dmax:'Damage Cap'};
const gearCategories={weapon:'Weapon',armor:'Armor',accessory:'Accessory',tmr:'TMR',other:'Other'};
const gearSubtypes={1:'Dagger',2:'Sword',3:'Greatsword',4:'Katana',5:'Staff',6:'Ninja Blade',7:'Bow',8:'Axe',10:'Spear',
  14:'Gun',15:'Mace',16:'Fists',17:'Shield',18:'Armor',19:'Hat',20:'Helm',21:'Clothing',22:'Accessory',23:'Gloves',24:'Book',
  25:'Boomerang',26:'4-Point Shuriken',27:'Blaster Edge',28:'Vessel'};
const gearScopes={direct:'Always-on bestowed',conditional:'Conditional bestowed',limited:'Unit / job / element limited',active:'Activated ability'};
const gearOtherEffects={81:'Regen',95:'Haste',103:'Revive',104:'Reraise',105:'Protect',106:'Shell',110:'Float',112:'Quicken',113:'Courage',
  151:'Initial AP',152:'Range',180:'Hate',194:'Acquired JP',200:'Debuff Resistance',310:'Unit Attack Res',311:'Area Attack Res',
  356:'Type Chain Res',357:'Elemental Chain Res',363:'Debuff Weakening'};
const gearNamedStatus=new Set([81,95,103,104,105,106,110,112,113]);
const gearOtherPercent=new Set([501,517,518,527,528,532,533]);
const gearResistance={61:'Slash',62:'Pierce',63:'Strike',64:'Missile',65:'Magic',42:'Fire',43:'Ice',44:'Wind',45:'Earth',46:'Lightning',
  47:'Water',48:'Light',49:'Dark',50:'All Elemental',84:'Poison',85:'Blind',86:'Sleep',87:'Silence',88:'Paralysis',89:'Confusion',90:'Charm',
  91:'Petrify',92:'Toad',96:'Slow',97:'Stop',98:'Stun',99:'Immobilize',100:'Disable',101:'Berserk',102:'Doom',502:'Frostbite',549:'Curse'};
// Exact native English witnesses: Charm of the Pure Heart, Starry Veil,
// Tri-Protection, Presence of the Dragon, Arrowfall, and other status operations.
const gearNullifiableStatus={84:'Poison',85:'Blind',86:'Sleep',87:'Silence',88:'Paralysis',89:'Confusion',90:'Charm',91:'Petrify',92:'Toad',95:'Haste',96:'Slow',97:'Stop',98:'Stun',99:'Immobilize',100:'Disable',101:'Berserk',102:'Doom',112:'Quicken',113:'Courage',148:'Gradual Petrify',502:'Frostbite',549:'Curse'};
function gearNativeStatusOperation(type,calc){
  if(type===501&&calc===30)return 'HP Absorption';
  if(type===531&&calc===30)return 'Barrier Destruction Seal';
  if(type===531&&calc===40)return 'Barrier Destruction Nullification';
  const name=gearNullifiableStatus[type];
  if(!name)return null;
  if(calc===40)return name+' Nullification';
  if(calc===1&&[84,85,86,87,88,89,90,91,92,96,97,98,99,100,101,102,502,549].includes(type))return name+' Activation Rate';
  if(calc===31&&![102,112].includes(type))return 'Removes '+name;
  return null;
}
function gearLex(value=''){
  return lookupFold(value)
    .replace(/\b(?:staves|staffs)\b/g,'staff').replace(/\brods\b/g,'rod')
    .replace(/\b(?:a[\s.]?o[\s.]?e|aoe)\b/g,'area')
    .replace(/\b(?:dmg|damage)\s+red(?:uction)?\b/g,'damage reduction')
    .replace(/\b(?:acc|hit rate)\b/g,'accuracy').replace(/\b(?:eva|evade|evasion)\b/g,'evasion')
    .replace(/\b(?:spd|speed|agility)\b/g,'agi').replace(/\b(?:resistances?|resist)\b/g,'res')
    .replace(/\b(auto revive|auto life|re raise)\b/g,'reraise').replace(/\b(?:pen|piercing rate|piercing)\b/g,'pierce')
    .replace(/\bfollow[ -]?ups?\b/g,'follow up')
    .replace(/(?<=\p{L})-(?=\p{L})/gu,' ').replace(/[^\p{L}\p{N}+-]+/gu,' ').trim();
}
const gearTerms=value=>gearLex(value).split(/\s+/).filter(Boolean);
const gearTextMatch=(value,terms)=>terms.every(term=>gearLex(value).includes(term));
const gearEffectSearchMatch=(row,terms)=>gearTextMatch([row.name,row.value??'',row.trigger,...(row.searchAliases||[])].join(' '),terms);
const gearDescending=(sort)=> sort!=='name'&&sort!=='subtype';
const equipmentJobKey=name=>lookupFold(name).replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'');
let equipmentJobFamiliesPromise;
function equipmentJobFamilies(){
  if(!equipmentJobFamiliesPromise)equipmentJobFamiliesPromise=Promise.all([designCatalog('jobs'),tableData('units')]).then(([jobs,units])=>{
    const playable=Object.values(units).filter(unit=>unit.id.includes('_P_')&&unit.jobs?.[0]?.id);
    const membersByJob=Object.create(null);
    for(const unit of playable)(membersByJob[unit.jobs[0].id]??=[]).push(unit);
    const mainIds=Object.keys(membersByJob);
    const names=new Map();
    for(const id of mainIds){
      const job=jobs[id],key=equipmentJobKey(job?.name??'');
      if(!key||job.name===id||!job.equipmentCategoryIds?.length)continue;
      const group=names.get(key);
      const types=new Set(job.equipmentCategoryIds);
      if(group){
        for(const known of group.types)if(!types.has(known))group.types.delete(known);
        group.members.push(...membersByJob[id]);
      } else names.set(key,{label:job.name,art:inlineMainJobArt({id}),types,members:[...membersByJob[id]]});
    }
    return names;
  }).catch(err=>{equipmentJobFamiliesPromise=null;throw err;});
  return equipmentJobFamiliesPromise;
}
const equipmentTypesFit=(types,categories)=>Array.isArray(categories)&&categories.some(code=>Array.isArray(types)?types.includes(code):types?.has(code));
const ordinaryEquipmentRules=new Set(['AEC_ACCE','AEC_SWORD','AEC_ROD','AEC_LANCE','AEC_BSWORD','AEC_GUN','AEC_KATANA','AEC_CLOTH',
  'AEC_BOW','AEC_HAND','AEC_DAGGER','AEC_MACE','AEC_ARM','AEC_GLOVE','AEC_AXE','AEC_BOOK','AEC_HELM','AEC_HAT',
  'AEC_NINJA','AEC_SIELD','AEC_GUNBLADE','AEC_BOOM','AEC_BLAST']);
// Owner-confirmed private-server restriction for this exact equip-rule record.
const workshopConfirmedEquipRules={AEC_FF5_ROD_001:{unit:'UN_FF5_P_EXDT',label:'Exdeath only'}};
const equipmentConfirmedRule=item=>workshopConfirmedEquipRules[item?.data?.equip]??null;
const equipmentHasExtraRule=item=>Boolean(item?.data?.equip&&!ordinaryEquipmentRules.has(item.data.equip));
function equipmentJobFacet(groups){
  return [...groups].sort((a,b)=>a[1].label.localeCompare(b[1].label,'en')).map(([key,{label}])=>[key,label]);
}
function gearFind(rows,params={}) {
  const words=gearTerms(params.q);
  const jobGroups=Array.isArray(params.jobGroups)?params.jobGroups:[];
  const elementIds=Array.isArray(params.elementIds)?params.elementIds:params.element?[Number(params.element)]:[];
  const effectQuery=lookupFold(params.effect);
  const amount=effectQuery.match(/(?:^|\s)([+-]\d+(?:\.\d+)?|\d+(?:\.\d+)?(?=%))(%?)$/);
  const effectName=amount?effectQuery.slice(0,amount.index):effectQuery;
  const effects=gearTerms(effectName), literalEffect=params.literalEffect?gearLex(effectName):'';
  const filterStat=Object.hasOwn(gearStatNames,params.stat)?params.stat:null;
  const minText=String(params.min??'').trim();
  const min=filterStat&&/^[+-]?\d{1,6}(?:\.\d{1,4})?$/.test(minText)?Number(minText):null;
  const statRules=workshopStatRules(params['stat-rule'],Object.keys(gearStatNames));
  const quickEffects=params.effectFeatures??(params.effectFeature?[params.effectFeature]:[]);
  let items=rows.flatMap(item=>{
    const stats=item.statValues||{};
    if(!statRules.match(stats))return [];
    const staffRequest=Array.isArray(item.equipCategories)&&words.length===1&&['staff','rod'].includes(words[0]);
    const nameMatches=staffRequest?item.equipCategories.includes(5):!words.length||gearTextMatch([item.name,item.id,item.searchText,...(item.abilityNames||[])].join(' '),words);
    if(!nameMatches&&(staffRequest||!item.category))return [];
    if(params.category&&item.category!==params.category)return [];
    if(params.equipTypes&&(!equipmentTypesFit(params.equipTypes,item.equipCategories)||item.extraEquipRule))return [];
    if(params.subtype&&!item.subtypes?.includes(params.subtype))return [];
    if(params.rarity!==undefined&&params.rarity!==''&&String(item.rarity)!==String(params.rarity))return [];
    if(params.upgrade!==undefined&&params.upgrade!==''){
      const browse=Object.hasOwn(item,'preferredUpgrade');
      if(!(browse&&params.upgrade==='all')){
        const matches=browse&&params.upgrade==='6'?item.preferredUpgrade:String(item.upgrade)===(params.upgrade==='exact6'?'6':params.upgrade);
        if(!matches)return [];
      }
    }
    if(filterStat&&(!Number.isFinite(stats[filterStat]) || (min===null ? stats[filterStat]===0 : stats[filterStat]<min)))return [];
    if(params.cost&&String(item.cost)!==params.cost)return [];
    if(params.mastery==='yes'&&!item.mastery||params.mastery==='no'&&item.mastery)return [];
    const allowedRow=row=>{
      if(params.scope&&!row.scope.includes(params.scope))return false;
      if(effects.length){
        // A named Vision Card effect is a record label, not a search against
        // adjacent mechanics, values, triggers, or individual words.
        const matches=params.literalEffectKind==='job-points'?vcIsJobPointEffect(row):
          params.literalEffectKind==='elemental'?row.effectType===50&&row.calculation===1:
          literalEffect?[row.name,...(row.searchAliases||[])].some(name=>gearLex(name)===literalEffect):
          gearEffectSearchMatch(row,effects);
        if(!matches)return false;
      }
      if(!nameMatches&&!gearEffectSearchMatch(row,words))return false;
      if(amount&&(row.value!==Number(amount[1])||amount[2]&&!row.percent))return false;
      if(elementIds.length&&!(params.elementLogic==='or'?elementIds.some(id=>row.elementIds?.includes(id)):
        elementIds.every(id=>row.elementIds?.includes(id))))return false;
      if(params.job&&(!row.mainJobs?.includes(params.job)&&(params.mainOnly==='1'||!row.jobs?.includes(params.job))))return false;
      if(params.mainOnly==='1'&&!row.mainJobs?.length)return false;
      if(jobGroups.length){
        const groups=params.mainOnly==='1'?row.mainJobGroups||[]:row.jobGroups||[];
        const matched=params.jobLogic==='or'?jobGroups.some(group=>matchesJobGroup(groups,group)):jobGroups.every(group=>matchesJobGroup(groups,group));
        if(!matched)return false;
      }
      if(params.mode&&row.mode!==Number(params.mode))return false;
      if(params.applies==='1'&&!row.eligible?.includes(Number(params.mode||2)))return false;
      return true;
    };
    const eligible=(item.effects||[]).filter(allowedRow);
    const featureMatches=(key,row)=>!(params.subCard&&row.mainCardOnly)&&vcFeaturedEffect(key,row);
    const hasFeature=key=>eligible.some(row=>featureMatches(key,row));
    if(quickEffects.length&&!(params.featureLogic==='or'?quickEffects.some(hasFeature):quickEffects.every(hasFeature)))return [];
    const links=quickEffects.length?eligible.filter(row=>quickEffects.some(key=>featureMatches(key,row))):eligible;
    const byEffect=!!(params.showBestowed||!nameMatches||effects.length||amount||params.scope||quickEffects.length||elementIds.length||params.job||jobGroups.length||params.mainOnly||params.mode||params.applies);
    if(byEffect&&!links.length)return [];
    return [{...item,matchEffects:byEffect?links:params.previewBestowed?eligible.filter(row=>!row.scope.includes('active')):[]}];
  });
  const sort=params.sort||'name';
  const dir=params.order==='asc'?1:params.order==='desc'?-1:gearDescending(sort)?-1:1;
  const numeric=item=>sort==='rarity'?item.rarity:sort==='upgrade'?item.upgrade:sort==='cost'?item.cost:sort==='namedTargets'?item.namedTargets:Object.hasOwn(gearStatNames,sort)?item.statValues?.[sort]:undefined;
  items.sort((a,b)=>{
    const av=numeric(a),bv=numeric(b);
    if(sort==='category')return Object.keys(gearCategories).indexOf(a.category)-Object.keys(gearCategories).indexOf(b.category)
      ||(params.order==='asc'?1:-1)*((a.rarity??-1)-(b.rarity??-1))||a.name.localeCompare(b.name,'en',{numeric:true});
    if(sort==='subtype')return dir*(a.subtypes?.[0]||'').localeCompare(b.subtypes?.[0]||'','en')||a.name.localeCompare(b.name,'en')||a.id.localeCompare(b.id);
    const compared=Number.isFinite(av)||Number.isFinite(bv)
      ? Number.isFinite(av)&&Number.isFinite(bv)?dir*(av-bv):Number.isFinite(av)?-1:1 : 0;
    return compared||(sort==='name'?dir:1)*a.name.localeCompare(b.name,'en')||a.id.localeCompare(b.id,'en',{numeric:true});
  });
  return items;
}
function gearFacets(rows,{equipmentBrowse=false}={}) {
  const order=(names,keys)=>Object.keys(names).filter(key=>keys.has(key)).map(key=>[key,names[key]]);
  const effects=new Set();
  const scopes=new Set();
  for(const item of rows)for(const row of item.effects||[]) {
    if(row.name)effects.add(row.name);
    row.scope.forEach(s=>scopes.add(s));
  }
  return {equipmentBrowse,stats:order(gearStatNames,new Set(rows.flatMap(row=>Object.keys(row.statValues||{})))),
    categories:order(gearCategories,new Set(rows.map(row=>row.category))),
    subtypes:[...new Set(rows.flatMap(row=>row.subtypes||[]))].sort((a,b)=>a.localeCompare(b,'en')).map(s=>[s,s]),
    rarities:[...new Set(rows.map(row=>row.rarity).filter(Number.isFinite))].sort((a,b)=>b-a).map(r=>[String(r),['N','R','SR','MR','UR'][r]||String(r)]),
    upgrades:[...new Set(rows.map(row=>row.upgrade).filter(Number.isFinite))].sort((a,b)=>b-a).map(r=>[String(r),r?'+'+r:'Base / unnumbered']),
    scopes:order(gearScopes,scopes),
    effects:[...effects].sort((a,b)=>a.localeCompare(b,'en'))};
}
function gearParams(params) {
  return {'stat-rule':(params.get('stat-rule')||'').slice(0,workshopStatRuleLength+1),...Object.fromEntries(['q','sort','order','category','subtype','rarity','stat','min','effect','scope','upgrade','cost','mastery','element','job','mainOnly','mode','applies','equipJob'].map(key=>[key,(params.get(key)||'').slice(0,120)]))};
}
let equipmentIndexPromise;
function gearVerifiedLocalizedEffects(ability){
  // An omitted linked buff can still be searchable when the source text names the mechanic.
  const follow=(ability?.description||'').match(/\bseals? (?:the )?target['’]s follow[- ]?up(?: attacks?)? for (\d+) turns? on hit\b/i);
  return follow?[{name:'Seals Follow-up Attacks',trigger:'On hit · '+follow[1]+' '+(follow[1]==='1'?'turn':'turns'),
    aliases:['nullify follow up','nullifies follow up','block follow up','follow up sealing']}]:[];
}
/** Display only: linked payloads never become independently permanent bestowed rows. */
function gearDisplayEffectRows(rows,targetBuffs,abilities,buffs){
  const out=[],seen=new Set();
  const triggerFor=(type,calc,value)=>calc===30&&[514,551].includes(type)?'When taking damage'+(value===1?' (once)':''):
    calc===30&&type===509?'On attacking':'Linked effect (native '+type+'/'+calc+')';
  const scan=(row,inherited='',path=new Set())=>{
    const [type,calc,value,conditional,id]=row,raw=buffs[id]?.data;
    let hint=inherited;
    if(hint&&raw?.conds?.includes(207)&&hint.includes('When taking damage'))hint=hint.replace('When taking damage','When damage lowers HP below 70%');
    if(hint&&raw?.conds?.includes(243)&&hint.includes('When taking damage'))hint=hint.replace('When taking damage','When taking damage of at least 30% max HP');
    const key=JSON.stringify([type,calc,value,conditional,id,hint]);
    if(seen.has(key))return;
    seen.add(key);
    const linked=[];
    if(raw&&!path.has(id)){
      for(let i=1;i<=8;i++){
        if(raw['type'+i]!==type||raw['calc'+i]!==calc||(raw['val'+i+'1']??raw['val'+i]??null)!==value)continue;
        const child=raw['id'+i],skill=abilities[child]?.data;
        if(buffs[child]?.data)linked.push(child);
        else if(skill)linked.push(...(skill.s_buffs||[]),...(skill.t_buffs||[]));
      }
    }
    const children=[...new Set(linked)].filter(child=>!path.has(child)&&child!==id&&buffs[child]?.data);
    out.push([type,calc,value,conditional||!!hint,id,hint,children.length>0]);
    if(!children.length)return;
    const nextPath=new Set([...path,id]),trigger=(hint?hint+' / ':'')+triggerFor(type,calc,value);
    for(const child of children){
      const data=buffs[child].data;
      for(let i=1;i<=8;i++)if(Number.isInteger(data['type'+i])&&Number.isInteger(data['calc'+i]))
        scan([data['type'+i],data['calc'+i],data['val'+i+'1']??data['val'+i]??null,true,child],trigger,nextPath);
    }
  };
  for(const row of rows)scan(row);
  return out;
}
function gearIndexedEffects(item,rules,abilities,buffs,expansion=rules.gear[item.id]?.at(-1)||[]){
 const d=item.data,category=d.trust?'tmr':d.type===0?'weapon':d.type===1?'armor':d.type===2?'accessory':'other';
 const effectRows=[];
 const abilityNames=new Set();
 const seen=new Set();
 const push=(name,value,scopes,calc,trigger,conditionId,searchAliases)=>{
   const label=cleanReportText(name||'').replace(/\s+/g,' ').trim().slice(0,100);
   if(!label||/^(?:SK|BUFF)_|^(?:Raises Stats|Bestows Ability)\b/i.test(label))return;
   const row={name:label,value,scope:scopes,...(trigger?{trigger}:{}),...(conditionId?{conditionId}:{}),
     ...(searchAliases?.length?{searchAliases}:{})};
   if(calc===2||calc===3)row.percent=true;
   const key=JSON.stringify(row);
   if(!seen.has(key)){seen.add(key);effectRows.push(row);}
 };
 (expansion||[]).forEach(([abilityId,rows,targetBuffs],index)=>{
   const ability=abilities[abilityId];
   // Artifact skills typed as an active ability are separate from bestowed passives.
   const active=Number.isFinite(ability?.data?.type)&&ability.data.type!==6&&ability.data.type!==3;
   const conditionId=d.passives_condition?.[index];
   const limited=!!conditionId&&Object.hasOwn(rules.gearConditions,conditionId);
   for(const [type,calc,value,conditional,id,linkedTrigger,hasLinkedChildren] of gearDisplayEffectRows(rows,targetBuffs,abilities,buffs)) {
     const scopes=[active?'active':conditional||targetBuffs.includes(id)?'conditional':'direct'];
     if(limited)scopes.push('limited');
     const source=buffs[id];
     const operation=gearNativeStatusOperation(type,calc);let label=operation||(calc===3&&Object.hasOwn(gearResistance,type)?gearResistance[type]+' Res':null);
     if(!label&&calc===1&&type>=42&&type<=49)label=gearResistance[type]+' Attack';
     if(!label)label=gearOtherEffects[type]||teamEffectLabel(type,calc);
     if(id==='BUFF_LW_SPE_STRN_10_1'&&type===509)push('Removes Haste on hit',null,scopes,null,null,conditionId);
     if(label) {
       const numerical=[1,2,3].includes(calc)||gearOtherPercent.has(type);
       const status=gearNamedStatus.has(type);
       const titled=operation|| (status&&calc===40?'Linked '+label:label);
       const trigger=[linkedTrigger,gearHpThreshold(type,calc,source?.data,targetBuffs.includes(id))].filter(Boolean).join(' / ');
       push(titled,numerical&&!status&&Number.isFinite(value)?value:null,scopes,gearOtherPercent.has(type)?2:calc,trigger,conditionId);
     }
     if(source?.name&&source.name!==source.id&&!label&&!hasLinkedChildren)push(source.name,null,scopes,null,linkedTrigger,conditionId);
     // Localized single named effect or linked buff; avoid copying unrelated prose into the facet options.
     const inline=source?.data && Object.keys(source.data).find(key=>/^type\d+$/.test(key)&&source.data[key]===type);
     const linked=inline?source.data['id'+inline.slice(4)]:null;
     const linkedBuff=buffs[linked];
     if(!label&&!hasLinkedChildren&&linkedBuff?.name&&linkedBuff.name!==linkedBuff.id)push(linkedBuff.name,null,scopes,null,linkedTrigger,conditionId);
     // Read the named low-HP CT trigger only from matching skill and
     // child effect records; a CT grade is not a percentage guess.
     if(!label&&type===514&&calc===30&&Number.isInteger(value)&&value>0){
       const command=abilities[linked];
       const child=buffs[command?.effectIds?.target?.[0]];
       const named=child?.name?.match(/^CT Up \(([SML])\) when Below (\d+)% HP$/i);
       if(named&&command.data?.target===0&&child.data?.type1===4&&child.data?.calc1===10&&child.data?.conds?.length===1)
         push('CT Up ('+named[1]+')',null,scopes,null,'Below '+named[2]+'% HP · '+(value===1?'once':'up to '+value+' times'),conditionId);
     }
   }
   if(ability?.name&&ability.name!==ability.id&&(!rows.length||active)){
     if(category!=='tmr')push(ability.name,null,limited?['active','limited']:['active'],null,null,conditionId);
     else abilityNames.add(ability.name);
   }
   if(active&&category==='tmr')
     for(const effect of gearVerifiedLocalizedEffects(ability))
       push(effect.name,null,limited?['active','limited']:['active'],null,effect.trigger,conditionId,effect.aliases);
 });
 return {effects:effectRows,abilityNames:[...abilityNames]};
}
async function equipmentIndex() {
  if(equipmentIndexPromise)return equipmentIndexPromise;
  equipmentIndexPromise=Promise.all([tableData('equipment'),tableData('team-rules'),tableData('abilities'),tableData('effects')])
    .then(([gear,rules,abilities,buffs])=>{
    const indexes=Object.create(null);
    for(const item of Object.values(gear)) {
      if(!isBuildEquipment(item))continue;
      const d=item.data;
      const statValues=Object.fromEntries(Object.entries(d.status?.at(-1)||{}).filter(([k,v])=>Object.hasOwn(gearStatNames,k)&&Number.isFinite(v)&&v!==0));
      const category=d.trust?'tmr':d.type===0?'weapon':d.type===1?'armor':d.type===2?'accessory':'other';
      const subtypes=(d.cat||[]).filter(id=>Object.hasOwn(gearSubtypes,id)).map(id=>gearSubtypes[id]);
      const suffix=item.name.match(/\s\+(\d+)(?:\s+\([^)]*\))?$/);
      const idSuffix=item.id.match(/_(\d)$/);
      const upgrade=suffix?Number(suffix[1]):idSuffix&&gear[item.id.slice(0,-2)]?.data.rtype===d.rtype?Number(idSuffix[1]):0;
      const {effects:effectRows,abilityNames}=gearIndexedEffects(item,rules,abilities,buffs);
      const name=teamName(item);
      indexes[item.id]={id:item.id,name:name==='Unlocalized record'?item.id:name,category,subtypes,rarity:d.rare??null,upgrade,statValues,
        abilityNames:[...abilityNames],equipCategories:d.cat??[],extraEquipRule:equipmentHasExtraRule(item),equipRestriction:equipmentConfirmedRule(item)?.label??null,
        searchText:[gearCategories[category],...subtypes,...(d.cat?.includes(5)?['Staff','Rod']:[])].join(' '),
        stats:Object.entries(statValues).map(([key,value])=>[gearStatNames[key],value]),equipmentTypes:equipmentTypeOptions(item),effects:effectRows,
        icon:catalogIcon('equipment',item.id)};
    }
    return indexes;
  });
  equipmentIndexPromise.catch(()=>{equipmentIndexPromise=null;});
  return equipmentIndexPromise;
}

// This is only a presentation policy: keep every exact record in the API and in existing loadouts.
const preferredEquipmentCache=new WeakMap();
function preferredEquipmentIds(equipment) {
  if(preferredEquipmentCache.has(equipment))return preferredEquipmentCache.get(equipment);
  const numbered=new Set();
  const families=new Map();
  for(const item of Object.values(equipment)){
    const match=item.id.match(/^(.+)_([1-6])(?:_[A-Z])?$/);
    if(!match)continue;
    const [,family,level]=match;
    if(!isBuildEquipment(item))continue;
    const base=equipment[family];
    if(!base)continue;
    const named=item.name?.match(/\s\+(\d+)(?:\s+\([^)]*\))?$/)?.[1]===level;
    const untranslated=item.name===item.id&&item.data.rtype&&item.data.rtype===base.data.rtype;
    if(!named&&!untranslated)continue;
    numbered.add(item.id);
    if(!families.has(family))families.set(family,new Map());
    const versions=families.get(family);
    const current=versions.get(level);
    if(!current||item.id===family+'_'+level||(current!==family+'_'+level&&item.id<current))
      versions.set(level,item.id);
  }
  const ids=new Set(Object.keys(equipment).filter(id=>isBuildEquipment(equipment[id])&&!numbered.has(id)&&!families.has(id)));
  for(const versions of families.values()){
    for(let level=6;level>0;level--){
      const record=versions.get(String(level));
      if(record){ids.add(record);break;}
    }
  }
  preferredEquipmentCache.set(equipment,ids);
  return ids;
}

function equipmentCategoryControls(options,selected){
  const checked=new Set(selected??options.map(([value])=>value));
  return '<fieldset class="equipment-categories" data-equipment-categories aria-labelledby="equipment-category-title"><legend>'+
    '<span class="equipment-category-heading"><span id="equipment-category-title">Categories</span>'+
    '<span class="equipment-category-actions" data-equipment-category-actions hidden>'+
    '<button type="button" data-equipment-category-set="all">Select all</button>'+
    '<button type="button" data-equipment-category-set="none">Clear all</button></span></span></legend>'+
    '<input type="hidden" name="category-mode" value="checked" data-filter-default="checked">'+
    '<div class="equipment-category-options">'+options.map(([value,label])=>
      '<label><input type="checkbox" name="category" value="'+e(value)+'" aria-label="'+e(label)+'"'+
      (checked.has(value)?' checked':'')+'><span>'+e(label)+'</span></label>').join('')+'</div>'+
    '</fieldset>';
}
function gearControls(facets,params={},uid='gear',isPicker=false,actions='') {
  const partyEquipment=isPicker==='party-equipment';
  const partyCard=isPicker==='party-card',dossierCard=isPicker==='dossier-card',dossierGear=isPicker==='dossier-gear';
  const dossier=dossierCard||dossierGear;
  const option=(key,label,values,first)=>(partyCard||dossier?vcPickerChoice:referenceSelect)(key,label,params[key]??'',
    [...(first?[['',first]]:[]),...values],facets.filterDefaults?.[key],partyCard&&['stat','rarity','cost'].includes(key));
  const sorts=[...(facets.catalogEquipment||partyEquipment?[['category','Category, then rarity']]:[]),...(facets.scrollCard?[['rarity','Rarity'],['release','Release order']]:[]),['name','Name'],...facets.stats,...(!facets.scrollCard&&facets.rarities.length?[['rarity','Rarity']]:[]),
    ...(facets.subtypes.length?[['subtype','Equipment type']]:[]),...(!partyEquipment&&facets.upgrades.some(([k])=>k!=='0')?[['upgrade','Upgrade']]:[]),
    ...(facets.costs?.length?[['cost','Cost']]:[]),...(facets.hasNamedTargets?[['namedTargets','Named party targets']]:[])];
  const open=facets.filtersOpen||params['stat-rule']||['category','subtype','rarity','stat','effect','scope','cost','mastery','element','job','mainOnly','mode','applies','equipJob'].some(k=>params[k]);
  const exactUpgrades=facets.upgrades.filter(([value])=>value!=='6');
  const upgradeChoices=facets.catalogEquipment?
    [['all','All upgrades'],['6','Best upgrades'],['exact6','+6'],...exactUpgrades.filter(([value])=>/^[1-5]$/.test(value)),
      ...(params.upgrade==='0'?[['0','Base only']]:[])]:
    [['6','Highest available upgrade'],['all','All'],...exactUpgrades];
  const upgrades=!partyEquipment&&facets.equipmentBrowse?option('upgrade','Upgrade',upgradeChoices,partyEquipment?'Builder default':null):'';
  const sortControls=option('sort','Sort by',sorts,partyEquipment?'Picker default':null)+option('order','Order',[['desc','Descending'],['asc','Ascending']],'Auto');
  const cardControls=option('rarity','Rarity',facets.rarities,'All rarities')+sortControls;
  const select=(key,label,values,first)=>values.length?option(key,label,values,first):'';
  const statControls=facets.stats.length?option('stat','Has stat',facets.stats,'Any')+
    '<label>Minimum stat<input type="number" name="min" data-stat-minimum step="1" value="'+e(params.stat?params.min||'':'')+'"'+
    (params.stat?'':' disabled')+' placeholder="Choose a stat first"></label>'+
    workshopStatRuleInput(params['stat-rule'],facets.stats,facets.scrollCard?'Uses max Main Card raw stats, not party or wearer effects.':
      'Uses recorded raw stats, not bestowed effects.',{showFields:!facets.catalogEquipment}):'';
  const effectControl=(label='Effect or resistance')=>facets.effects.length?
    '<label>'+label+'<input type="search" name="effect"'+(dossier?'':' list="'+uid+'-effects"')+' placeholder="'+(facets.scrollCard?'e.g. Slash Attack':'e.g. Slow Res')+
    '" maxlength="120" value="'+e(params.effect||'')+'">'+(dossier?'':'<datalist id="'+uid+'-effects">'+
    facets.effects.map(name=>'<option value="'+e(name)+'"></option>').join('')+'</datalist>')+'</label>':'';
  const masteryControl=facets.hasMastery?option('mastery','Holo Mastery',[['yes','Has mastery'],['no','No mastery']],'Either'):'';
  const jobRules=facets.jobs?.length?option('mainOnly','Job rules',[['1','Main job only']],'Main or subjob'):'';
  if(facets.scrollCard&&(!isPicker||partyCard||dossierCard)){
    const restrictions='<div class="vc-facet-grid">'+vcElementControls(facets.elements,params,true)+vcJobGroupControls(params,true)+'</div><p class="vc-facet-note">Element filters match explicit restrictions. Bonus and restriction filters match the same effect.</p>';
    const discovery=!isPicker?'<div class="vc-catalog-discovery">'+(facets.discovery||'')+'</div>':'';
    if(partyCard) return vcFormationFilterControls(facets,params,uid,effectControl('Exact effect'));
    const advanced=['stat-rule','stat','scope','cost','mastery','job','mainOnly','mode','applies'].some(key=>params[key]);
    const disclosure='<details class="vc-more-filters"'+(advanced?' open':'')+'><summary>More filters</summary><div class="gear-filter-grid">'+
      statControls+select('scope','Effect source',facets.scopes,'Any')+select('cost','Cost',facets.costs,'All')+
      masteryControl+select('job','Specific job',facets.jobs,'Any')+jobRules+select(partyCard?'card-mode':'mode','Mode-specific bonus',facets.modes,'Any')+
      (dossierCard?option('applies','Applies to this unit',[['1','Applies in preview']],'Any record'):'')+
      '</div><p class="gear-filter-note">Stats are max main-card values, before sub-slot scaling.</p></details>';
    return '<div class="vc-filter-layout"><div class="vc-quick-filters">'+
      (!partyCard&&!dossierCard?'<label>Card name<input type="search" name="q" maxlength="100" placeholder="e.g. Black Rose" value="'+e(params.q||'')+'"></label>':'')+
      effectControl('Exact effect')+cardControls+'</div>'+discovery+
      ((partyCard||dossierCard)?'<div class="picker-eligibility" data-picker-facet-strip>'+restrictions+'</div>':restrictions)+
      (actions?workshopFilterDock(disclosure,actions):disclosure)+'</div>';
  }
  const line1=facets.scrollCard?'<div class="vc-main-controls"><label>Search cards<input type="search" name="q" maxlength="100" placeholder="Name, e.g. Black Rose" value="'+e(params.q||'')+'"></label>'+
    cardControls+'</div>':
    facets.catalogEquipment?'<div class="vc-main-controls reference-equipment-controls"><label>Search equipment<input type="search" name="q" maxlength="100" placeholder="Name or upgrade, e.g. Armor +6" value="'+e(params.q||'')+'"></label>'+
      equipmentCategoryControls(facets.categories,params.categories)+select('equipJob','Main job',facets.equipJobs??[],'Any main job')+sortControls+upgrades+'</div>':
    '<div class="gear-sort-row'+(upgrades?' gear-sort-upgrades':'')+'">'+sortControls+upgrades+'</div>';
  const disclosure='<details class="gear-filters"'+(open?' open':'')+'><summary>'+(partyEquipment?'Equipment filters':partyCard?'Vision Card filters':'Filters')+'</summary><div class="gear-filter-grid">'+
    (partyEquipment?sortControls+upgrades:partyCard?cardControls:'')+
    (!facets.catalogEquipment?select('category','Category',facets.categories,'All'):'')+select('subtype','Equipment type',facets.subtypes,'All')+
    (!facets.scrollCard?select('rarity','Rarity',facets.rarities,'All'):'')+(!facets.equipmentBrowse?select('upgrade','Upgrade',facets.upgrades,'All'):'')+
    statControls+effectControl()+
    select('scope','Effect source',facets.scopes,'Any')+
    (facets.card?select('cost','Cost',facets.costs,'All')+masteryControl+
      (!facets.scrollCard?select('element','Element restriction',facets.elements,'Any'):'')+select('job',facets.scrollCard?'Specific job':'Job restriction',facets.jobs,'Any')+
      jobRules+
      select(partyCard?'card-mode':'mode','Mode-specific bonus',facets.modes,'Any')+(isPicker&&!partyCard?option('applies','Applies to this unit',[['1','Applies in preview']],'Any record'):''):'')+
    '</div>'+(facets.scrollCard?vcElementControls(facets.elements,params)+vcJobGroupControls(params):'')+'<p class="gear-filter-note">'+(partyEquipment?'Shows the highest available upgrade for gear that fits this slot. Choose a gear type to see its stats.':facets.card?'Effect, scope and eligibility filters must match the same row. An element restriction finds effects expressly limited to that element, not unrestricted effects. Values are recorded max main-card bonuses, before sub-slot scaling.':facets.catalogEquipment?'Best upgrades shows the highest recorded version per item, including unnumbered gear. +6 shows only +6 records; All upgrades shows every version.':'Stats use the highest recorded tier of each item shown.')+'</p></details>';
  return (partyEquipment||partyCard?'':line1)+(actions?workshopFilterDock(disclosure,actions):disclosure);
}
function vcIconFacet({title,options,name,logicName,selected,mode,note,compact=false,defaultLogic='and'}) {
  const current=new Set(selected);
  const logic=mode==='or'?'or':'and';
  const toggle=compact?'<fieldset class="vc-job-logic"><legend class="vc-filter-sr">'+title+' matching</legend>':
    '<fieldset class="vc-job-logic"><legend>Match</legend>';
  const matching=toggle+[['and',compact?'All selected':'AND · All selected'],['or',compact?'Any selected':'OR · Any selected']].map(([value,label])=>
      '<label><input type="radio" name="'+logicName+'" value="'+value+'" data-filter-default="'+defaultLogic+'"'+(compact?' aria-label="'+e(title+': '+label)+'"':'')+(logic===value?' checked':'')+'><span>'+label+'</span></label>').join('')+'</fieldset>';
  return '<fieldset class="vc-job-group-filter'+(compact?' vc-icon-facet':'')+'"><legend>'+title+'</legend>'+
    (compact?matching:'')+'<div class="vc-job-options">'+options.map(([value,label,icon])=>
    '<label title="'+e(label)+'"><input type="checkbox" name="'+name+'" value="'+e(value)+'" aria-label="'+e(label)+'"'+(current.has(value)?' checked':'')+'>'+icon+
    (compact?'<span class="vc-filter-sr">'+e(label)+'</span>':'')+'</label>').join('')+
    '</div>'+(compact?'':matching+'<p class="gear-filter-note">'+note+'</p>')+'</fieldset>';
}
function vcElementControls(elements,params,compact=false) {
  return vcIconFacet({title:'Element restrictions',name:'element',logicName:'elementLogic',compact,
    options:elements.map(([id,label])=>[id,label,'<img class="vc-filter-element" alt="" src="/art/'+label.toLowerCase()+'_32.webp" width="26" height="26">']),
    selected:(params.elementIds||[]).map(String),mode:params.elementLogic,
    note:'AND finds one effect explicitly restricted to all selected elements. OR matches any selected element.'});
}
function vcJobGroupControls(params,compact=false) {
  return vcIconFacet({title:'Job groups',name:'jobGroup',logicName:'jobLogic',compact,
    options:rosterJobGroupLabels().map(name=>[name,name,jobGroupIcon(name,true)]),selected:params.jobGroups||[],mode:params.jobLogic,
    note:'AND finds one effect shared by every selected group. OR finds an effect that matches any selected group.'});
}
// The game reports the card's scaled contribution as a whole number.
const cardDisplayValue=value=>Number.isFinite(value)?Math.ceil(value):value;
const cardEffectDisplay=row=>gearEffectDisplay({...row,value:cardDisplayValue(row.value)});
function gearEffectDisplay(row) {
  return row.name+(row.value==null?'':' '+(row.value>0?'+':'')+row.value+(row.percent?'%':''));
}
const gearSearchEffectDisplay=row=>[gearEffectDisplay(row),row.trigger].filter(Boolean).join(' · ');
function vcReleaseCompare(a,b,oldestFirst=false) {
  const ar=vcReleaseOrder.ranks[a.id],br=vcReleaseOrder.ranks[b.id];
  if(ar==null||br==null) {
    if(ar!=null)return -1;
    if(br!=null)return 1;
  }
  return (oldestFirst?-1:1)*((ar??0)-(br??0))||a.name.localeCompare(b.name,'en')||a.id.localeCompare(b.id,'en');
}
const catalogMatchEffect=row=>'<p class="gear-effect-match">'+e(gearSearchEffectDisplay(row))+
  ' <small class="reference-effect-scope">'+e(gearScopes[row.scope[0]]||'')+(row.wearerRefs?.length?' · '+row.wearerRefs.map(ref=>inlineReferenceMarkup(ref.label,ref.art)).join(''):row.wearerLabel?' · '+e(row.wearerLabel):'')+'</small></p>';
function equipmentRelatedRows(items,families,identify){
  const result=[],seen=new Set();
  for(const entry of items){
    if(seen.has(entry))continue;
    const family=identify(entry);
    const related=family&&families.some(group=>group.includes(family))?
      families.find(group=>group.includes(family)).flatMap(key=>items.filter(candidate=>!seen.has(candidate)&&identify(candidate)===key)):[entry];
    for(const candidate of related)seen.add(candidate);
    result.push(related);
  }
  return result;
}
const equipmentStatFamilies=[['def','mnd'],['atk','mag'],['mov','jmp']];
const equipmentEffectFamilies=[['crit-rate','crit-dmg'],['def','spr']];
function equipmentEffectFamily(effect){
  if(/^Critical (?:Hit )?Rate [+-]/i.test(effect))return 'crit-rate';
  if(/^Critical (?:Dmg|Damage) [+-]/i.test(effect))return 'crit-dmg';
  if(/^DEF [+-]/i.test(effect))return 'def';
  if(/^SPR [+-]/i.test(effect))return 'spr';
  return '';
}

const equipmentLaneOrder=['offense','defense','utility'];
function equipmentStatLane(key){
  if(['atk','mag','hit','crt','dex','dmax'].includes(key))return 'offense';
  if(['hp','def','mnd','avd','crta'].includes(key))return 'defense';
  return 'utility';
}
function equipmentEffectLane(phrase){
  // Qualify the effect itself, not its trigger. Pierce and resistance are distinct lanes.
  const effect=phrase.split(' · ')[0];
  if(/Pierc(?:e|ing)|Ignores? (?:DEF|SPR|.*\bRes)/i.test(effect))return 'offense';
  if(/\b(?:Res(?:istance)?|Evasion|Mitigation|Barrier|Protect|Shell|Courage|Reraise)\b|Damage (?:Reduction|Taken)|^HP |^DEF |^SPR /i.test(effect))return 'defense';
  if(/Accuracy|Critical (?:Hit |Dmg|Damage|Rate)|Reaction Block|Damage Cap|Chain(?:ing)? (?:Up|Bonus)|^ATK |^MAG /i.test(effect))return 'offense';
  if(/\b(?:Attack|Human Killer|Man Eater|Damage Dealt|Attack Area)\b/i.test(effect)&&!/Consumption|Activation|Cast Time|Duration|Received/i.test(effect))return 'offense';
  return 'utility';
}
function equipmentLanes(rows,lane,render){
  const columns=equipmentLaneOrder.map(key=>{
    const matching=rows.filter(row=>lane(row[0])===key);
    return matching.length?render(matching,key):'';
  }).filter(Boolean);
  return columns;
}

function equipmentEffectGroups(rows){
  const groups={bestowed:new Set(),limited:new Set()};
  for(const row of rows){
    if(row.scope?.includes('active'))continue;
    const key=row.scope?.includes('limited')?'limited':'bestowed';
    groups[key].add(gearSearchEffectDisplay(row));
  }
  const content=[['bestowed','Bestowed'],['limited','Limited bestowed']].map(([key,label])=>{
    if(!groups[key].size)return '';
    const rows=equipmentRelatedRows([...groups[key]],equipmentEffectFamilies,equipmentEffectFamily);
    const lanes=equipmentLanes(rows,equipmentEffectLane,(entries,lane)=>'<ul data-equipment-lane="'+lane+'" aria-label="'+label+'">'+entries
      .map(row=>'<li class="equipment-effect-line">'+row.map(effect=>'<span class="equipment-effect-value">'+e(effect)+'</span>').join(' ')+'</li>').join('')+'</ul>');
    return '<div class="equipment-effect-group" data-equipment-effect-group="'+key+'"><strong>'+label+
      '</strong><div class="equipment-effect-lanes" data-lane-count="'+lanes.length+'">'+lanes.join('')+'</div></div>';
  }).join('');
  return content?'<div class="equipment-effect-pairs"><div class="equipment-effect-layout">'+content+'</div></div>':'';
}
// One model keeps archive scope, restrictions and rounding consistent across all card surfaces.
function vcMechanicRow(row,conditions,units,override={}){
  const condition=row.conditionId?conditions?.[row.conditionId]:null;
  const icons=[
    ...(row.elementIds||[]).flatMap(id=>elements[id-1]?[{src:'/art/'+elements[id-1].toLowerCase()+'_32.webp',label:elements[id-1]}]:[]),
    ...(row.jobGroups||[]).flatMap(label=>Object.keys(workshopJobGroups.labels).filter(code=>weaponGroupLabel(code)===label)
      .map(code=>({src:'/art/job-group-'+code.toLowerCase()+'.webp',label})))
  ];
  const namedUnits=(condition?.units||[]).map(id=>units?.[id]).filter(unit=>unit?.name);
  const unitsNamed=namedUnits.map(unit=>unit.name);
  const namedPortraits=Object.fromEntries(namedUnits.map(unit=>[unit.name,partyUnitPortrait(unit)]).filter(([,src])=>src));
  const onlyMain=row.mainJobGroups?.length&&!row.jobs?.length;
  const audience=[
    unitsNamed.join(' / '),
    onlyMain?'Main job groups':!row.jobGroups?.length&&(row.jobs?.length||row.mainJobs?.length)?'Specific jobs':'',
    row.conditionId&&!icons.length&&!unitsNamed.length&&!row.jobs?.length&&!row.mainJobs?.length&&!row.mode?
      describeCardRestriction({...row,trigger:false},condition,units||{}):''
  ].filter(Boolean).join(' · ');
  const value=cardDisplayValue(Object.hasOwn(override,'value')?override.value:row.value);
  return {scope:row.scope?.[0],key:vcDisplayKey(row),conditionId:row.conditionId,effectType:row.effectType,name:row.name,
    unitsNamed,namedPortraits,amount:Number.isFinite(value)?(value>0?'+':'')+value+(row.percent?'%':''):'',icons,audience,
    modeLabel:row.mode?partyModeName(row.mode):'',trigger:Boolean(row.trigger),triggerLabel:row.triggerLabel||'',...override};
}
const vcFeatures={
  agi:['Agility',[26],null],unit:['Unit Res',[310],null],area:['Area Res',[311],null],
  'element-res':['Element Res',[42,43,44,45,46,47,48,49,50],3],
  resistance:['Attack Type Res',[61,62,63,64,65],3],
  attack:['ATK',[21],null],magic:['MAG',[23],null],
  'all-element-atk':['All Elemental Attack',[50],1],jp:['Acquired JP (Job Points)',[194],2],
  hp:['Max HP',[1],2],luck:['Luck',[27],2],accuracy:['Accuracy',[155],1],evasion:['Evasion',[156],1],
  crit:['Crit Rate',[158],1],'def-spr':['DEF / SPR',[22,24],1],'acquired-ap':['Acquired AP',[190],2],
  healing:['Healing Power',[347],1],reaction:['Reaction Block',[350],1],
  'debuff-weakening':['Debuff Weakening',[363],1],speed:['AGI up',[26],null],
  'physical-dmg-up':['Physical Dmg Up',[517],30],'magic-dmg-up':['Magic Dmg Up',[518],30],
  'physical-dmg-taken':['Physical Dmg Taken',[565],30],'magic-dmg-taken':['Magic Dmg Taken',[566],30],
  dr:['General',[527,528],30],wide:['Wideguard',[532,533],30],proximity:['Proximity',[364,365],1]
};
function vcFeaturedEffect(key,row){
  const choice=vcFeatures[key];
  return Boolean(choice&&(key!=='speed'||row.value>0)&&choice[1].includes(row.effectType)&&
    (choice[2]===null?[1,2,3].includes(row.calculation):choice[2]===row.calculation));
}
const vcPickerPrimaryEffects=new Set(['agi','hp','attack','magic','accuracy','area']);
function vcPickerChoice(key,label,value,options,defaultValue='',inline=false){
  const long=!inline&&options.length>4;
  const selected=options.find(([id])=>String(id)===String(value))||options[0];
  const buttons=options.map(([id,name])=>{
    const rarity=key==='rarity'&&/^(UR|MR|SR|R|N)$/.test(name);
    return '<label><input type="radio" name="'+e(key)+'" value="'+e(id)+'" data-filter-default="'+e(defaultValue)+
      '" data-vc-choice-label="'+e(name)+'" aria-label="'+e(label+': '+name)+'"'+(String(id)===String(selected?.[0])?' checked':'')+'>'+
      '<span>'+(rarity?'<img src="/art/'+e(name)+'_32.webp" alt="" width="25" height="25">':e(name))+'</span></label>';
  }).join('');
  const group='<fieldset class="party-vc-choice-list"><legend>'+(long?'<span class="vc-filter-sr">'+e(label)+'</span>':e(label))+'</legend><div>'+buttons+'</div></fieldset>';
  return long?'<details class="party-vc-choices" data-party-vc-choices><summary>'+e(label)+
    ': <strong data-party-vc-choice-current>'+e(selected?.[1]||'')+'</strong></summary>'+
    '<label class="party-vc-choice-search-label">Find '+e(label.toLowerCase())+
    '<input type="search" data-party-vc-choice-search autocomplete="off" maxlength="60"></label>'+group+
    '<p data-party-vc-choice-empty role="status" hidden>No choices match.</p></details>':group;
}
// These are shortcuts to specific effects, not card roles or recommendations.
const vcFormationEffectGroups=[
  ['offensive','Offensive',['attack','magic','accuracy','crit','physical-dmg-up','magic-dmg-up','physical-dmg-taken','magic-dmg-taken']],
  ['defensive','Defensive',['hp','unit','area','element-res','resistance','def-spr','evasion','dr','wide','proximity']],
  ['utility','Utility',['speed','luck','acquired-ap','reaction','healing','debuff-weakening']]
];
const formationCardEffectAliases=new Map([['accuracy','Accuracy Rate'],['aim','Accuracy Rate'],['accuracy aim','Accuracy Rate'],['aim accuracy','Accuracy Rate']]);
function formationCardSearch(params,records){
  const search=vcPickerSearch(params);
  if(search.effect||!search.q||records.some(card=>vcPickerExactName(card,search.q)))return search;
  // One box: exact recorded effect labels and aliases take precedence over
  // loose card-name matches; an exact card name remains an exact name.
  const amount=search.q.match(/\s+(?:[+-]\d+(?:\.\d+)?%?|\d+(?:\.\d+)?%)$/);
  const name=gearLex(amount?search.q.slice(0,amount.index):search.q);
  const alias=formationCardEffectAliases.get(name);
  if(alias)return vcPickerSearch({...params,q:'',effect:alias+(amount?.[0]||'')});
  const exact=name&&records.some(card=>card.effects.some(row=>
    [row.name,...(row.searchAliases||[])].some(label=>gearLex(label)===name)));
  return exact?vcPickerSearch({...params,q:'',effect:search.q}):search;
}
// Fallback only when ordinary matching returns nothing. Do not guess on ties,
// short fragments, or numeric constraints, and keep the normal search filters.
function formationCardTypo(search,records){
  if(!search?.q||search.effect||/[0-9%]/.test(search.q))return null;
  const query=gearLex(search.q);
  if(query.length<4||query.length>64||records.some(card=>vcPickerExactName(card,search.q)))return null;
  const max=query.length>=7?2:1;
  const candidates=new Map();
  const add=(label,value,kind)=>{
    if(!label||Math.abs(label.length-query.length)>max)return;
    const key=kind+':'+gearLex(value);
    const distance=formationCardEditDistance(query,label);
    const current=candidates.get(key);
    if(distance>0&&distance<=max&&(!current||distance<current.distance))candidates.set(key,{value,kind,distance});
  };
  for(const [alias,name] of formationCardEffectAliases)add(alias,name,'effect');
  for(const card of records){
    const name=card.canonicalName||card.name;
    add(gearLex(name),name,'card');
    for(const row of card.effects)for(const label of [row.name,...(row.searchAliases||[])])add(gearLex(label),row.name,'effect');
  }
  const ranked=[...candidates.values()].sort((a,b)=>a.distance-b.distance);
  const best=ranked[0];
  if(!best||ranked[1]?.distance===best.distance)return null;
  return {label:best.value,query:vcPickerSearch({...search,q:best.kind==='card'?best.value:'',effect:best.kind==='effect'?best.value:''})};
}
function formationCardEditDistance(a,b){
  let prevPrev=null,prev=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){
    const row=[i];
    for(let j=1;j<=b.length;j++){
      row[j]=Math.min(prev[j]+1,row[j-1]+1,prev[j-1]+(a[i-1]!==b[j-1]?1:0));
      if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])row[j]=Math.min(row[j],prevPrev[j-2]+1);
    }
    prevPrev=prev;prev=row;
  }
  return prev[b.length];
}
function vcFormationFilterControls(facets,params,uid,exactEffect=''){
  const active=new Set(params.effectFeatures||[]);
  const pane=key=>e(uid+'-panel-'+key);
  const buttons=vcFormationEffectGroups.map(([key,label])=>
    '<button type="button" class="button client-enamel" data-party-vc-panel-button="'+key+'" aria-expanded="false" aria-controls="'+pane(key)+'">'+label+'</button>').join('');
  const panels=vcFormationEffectGroups.map(([key,label,features])=>
    '<div id="'+pane(key)+'" class="party-vc-quick" role="group" aria-label="'+label+' effects" data-party-vc-panel="'+key+'" hidden>'+
    features.map(feature=>vcFeatureButton(feature,active.has(feature))).join('')+'</div>').join('');
  return '<div class="vc-filter-layout party-vc-filters">'+
    '<div class="party-vc-advanced">'+exactEffect+
    '<div class="party-vc-quick" role="group" aria-label="Quick effects"><strong>Quick effects</strong>'+buttons+'</div>'+panels+'</div>'+
    '<div class="picker-eligibility" data-picker-facet-strip><div class="vc-facet-grid">'+
    vcElementControls(facets.elements,params,true)+vcJobGroupControls(params,true)+'</div>'+
    '<p class="vc-facet-note">Filters apply to the same effect. Unrestricted effects are not element restrictions.</p></div>'+
    vcDiscoveryControls(params.fit||'all','Team fit ranks cards for the current Formation and does not change All cards.',true)+'</div>';
}
function vcFeatureButton(key,checked){
  return '<label class="vc-feature-choice"><input type="checkbox" name="vc-feature" value="'+key+'" data-vc-feature="'+key+'"'+
    (checked?' checked':'')+'><span class="button client-enamel">'+e(vcFeatures[key][0])+'</span></label>';
}
function vcFeaturedControls(current=[],logic='and',{additional=false}={}){
  const checked=new Set(current);
  const buttons=keys=>keys.filter(key=>!additional||!vcPickerPrimaryEffects.has(key)).map(key=>vcFeatureButton(key,checked.has(key))).join('');
  return '<div class="vc-featured">'+
    '<div class="vc-featured-group" role="group" aria-label="'+(additional?'Additional quick effects':'Quick effect filters')+'"><strong>'+(additional?'More effects':'Quick effects')+'</strong>'+
    buttons(['agi','unit','area','element-res','resistance','attack','magic'])+'</div>'+
    '<div class="vc-featured-group" role="group" aria-label="Stats and utility"><strong>Stats &amp; utility</strong>'+
    buttons(['hp','luck','accuracy','evasion','crit','def-spr','acquired-ap','healing','reaction'])+'</div>'+
    '<div class="vc-featured-group" role="group" aria-label="Damage modifiers"><strong>Damage modifiers</strong>'+
    buttons(['physical-dmg-up','magic-dmg-up','physical-dmg-taken','magic-dmg-taken'])+'</div>'+
    '<div class="vc-featured-group" role="group" aria-label="Damage reduction"><strong>Damage reduction</strong>'+
    buttons(['dr','wide','proximity'])+'</div>'+
    '<fieldset class="vc-effect-logic" aria-label="Quick effect matching"><legend>Match effects</legend>'+
    [['and','AND · All selected'],['or','OR · Any selected']].map(([key,label])=>
      '<label><input type="radio" name="vc-feature-logic" value="'+key+'" data-filter-default="and"'+(logic===key?' checked':'')+'><span>'+label+'</span></label>').join('')+'</fieldset></div>';
}
function vcDiscoveryControls(mode,message,compact=false){
  const options=compact?[['all','All cards'],['team','Team fit']]:[['all','All cards'],['team','Fits my team'],['general','Broad use']];
  return '<fieldset class="vc-discovery"><legend>'+(compact?'View':'Find cards')+'</legend><div class="vc-discovery-options">'+
    options.map(([key,label])=>
      '<label><input type="radio" name="vc-fit" value="'+key+'" data-filter-default="all"'+(key===mode?' checked':'')+'><span>'+label+'</span></label>').join('')+
    '</div><p data-vc-fit-status role="status">'+e(message)+'</p></fieldset>';
}
function vcResultEffects(item,q){
  const selected=new Set((item.matchEffects||[]).map(vcDisplayKey));
  const rows=(item.effects||[]).filter(row=>row.name).map(row=>vcMechanicRow(row,q.conditions,q.units,{
    featured:selected.has(vcDisplayKey(row)),
    recipients:item.teamCoverage?.recipientRows.get([row.scope?.[0],row.conditionId,row.name,row.value,row.trigger].join('|'))||[]
  }));
  const lead=item.teamCoverage?'<p class="vc-result-coverage">'+e(item.teamCoverage.covered+'/'+item.teamCoverage.total+' units get a party bonus'+
    (item.teamCoverage.rankedByRole?' · '+item.teamCoverage.useful+' relevant unit–stat matches':''))+'</p>':'';
  return lead+vcMechanicsMarkup(rows,{compactCatalog:true});
}
const vcBroadPartyBonus=row=>row.scope?.[0]==='party'&&!row.conditionId&&!row.trigger&&Number.isFinite(row.value)&&row.value!==0;
function vcCatalogTileFace(item,q,returnQuery,{heading="h3",compact=false}={}) {
  const rarity=itemRarities[item.rarity]||'';
  const key=Object.hasOwn(gearStatNames,q.sort)?q.sort:q.stat;
  const stat=Number.isFinite(item.statValues[key])?'<span class="vc-ranked-stat">'+e(gearStatNames[key]+' '+item.statValues[key])+'</span>':'';
  const referenceArt=catalogIcon('vision-cards',item.id)||item.icon;
  const art=referenceArt?catalogThumbnail(referenceArt,126):'<span class="vc-art-missing" aria-label="Artwork unavailable">▣</span>';
  return '<a class="card workshop-item vc-catalog-tile" href="'+e(catalogItemPath('vision-cards',item,returnQuery))+'"><div class="vc-tile-art">'+art+'<span class="vc-tile-badges">'+
    (rarity?'<span class="vc-tile-rarity vc-rarity-'+e(rarity)+'"><img width="23" height="23" src="/art/'+e(rarity)+'_32.webp" alt="'+e(rarity)+'"></span>':'')+
    (Number.isFinite(item.cost)?'<span class="vc-tile-cost">Cost '+e(item.cost)+'</span>':'')+
    '</span></div><div class="vc-tile-copy"><'+heading+' class="vc-tile-name" aria-label="'+e(item.name)+'" title="'+e(item.name)+'">'+e(item.name)+'</'+heading+'>'+
    (item.mastery?'<span class="vc-holo-marker">Holo Mastery</span>':'')+(compact?'':stat+catalogCompactStats(item.statValues,key))+'</div></a>';
}
function vcCatalogTile(item,q,returnQuery) {
  return '<article class="catalog-compare-row vc-catalog-row">'+vcCatalogTileFace(item,q,returnQuery)+
    renderCatalogPin(gearCompareSnapshot('vision-cards',item))+'<div class="vc-result-detail">'+vcResultEffects(item,q)+'</div></article>';
}
function vcCatalogResults(result,q,returnQuery) {
  if(!result.length)return referenceEmptyResults('/vision-cards',q.fit==='team'&&!q.teamReady?'No Formation loaded in this browser.':'No Vision Cards match these filters.',
    q.fit==='team'&&!q.teamReady?'Add your units in Party Formation, then come back to see which cards help them.':'Clear a filter or switch to All cards for a wider search.');
  const grid=items=>'<div class="grid vc-catalog-grid">'+items.map(item=>vcCatalogTile(item,q,returnQuery)).join('')+'</div>';
  if(q.sort!=='rarity'||q.fit!=='all')return grid(result);
  const groups=[...new Set(result.map(item=>item.rarity))].map(rarity=>({title:itemRarities[rarity]||'Unrated',
    items:result.filter(item=>item.rarity===rarity)}));
  return (groups.length>1?'<nav class="vc-rarity-jump" aria-label="Jump to rarity">'+
    groups.map(({title,items})=>'<a href="#vc-rarity-'+e(title)+'">'+e(title)+' <span>'+items.length+'</span></a>').join('')+'</nav>':'')+
    groups.map(({title,items})=>'<section class="vc-rarity-section reference-result-group" id="vc-rarity-'+e(title)+'" aria-label="'+e(title+' Vision Cards')+'"><h2>'+e(title)+
      ' <span>'+items.length+'</span></h2>'+grid(items)+'</section>').join('');
}
function vcFilterParams(params) {
  const q=gearParams(params);
  q.sort=q.sort||'rarity';
  const allowed=new Set(rosterJobGroupLabels().concat(legacyNinjaJobGroup));
  const groups=params.getAll('jobGroup').flatMap(value=>value.split(',')).map(value=>value.trim())
    .map(value=>value==='Ninjablade'?'Ninja Blade':value);
  q.jobGroups=[...new Set(groups.filter(group=>allowed.has(group)))];
  q.jobLogic=params.get('jobLogic')==='or'?'or':'and';
  q.elementIds=[...new Set(params.getAll('element').flatMap(value=>value.split(',')).map(value=>value.trim())
    .filter(value=>Object.hasOwn(vcElements,value)).map(Number))];
  q.elementLogic=params.get('elementLogic')==='or'?'or':'and';
  q.effectFeatures=[...new Set(params.getAll('vc-feature').filter(key=>Object.hasOwn(vcFeatures,key)))];
  q.featureLogic=params.get('vc-feature-logic')==='or'?'or':'and';
  return q;
}
function vcFind(cards,q) {
  const result=gearFind(cards,q);
  if(q.sort==='rarity')result.sort((a,b)=>{
    const am=!Number.isFinite(a.rarity),bm=!Number.isFinite(b.rarity);
    return Number(am)-Number(bm)||(q.order==='asc'?-1:1)*((b.rarity??-1)-(a.rarity??-1))||vcReleaseCompare(a,b);
  });
  else if(q.sort==='release')result.sort((a,b)=>vcReleaseCompare(a,b,q.order==='asc'));
  return result;
}
function vcTeamRecommendedPicks(team,skills,effects){
  return new Map(team.map(unit=>{
    const profile=formationKitProfile({items:{unit}},skills,effects);
    return [unit.id,formationJob25Checks(profile).filter(check=>check.roles.includes(profile.role))];
  }));
}
function vcTeamCoverage(card,team,rules,battleModes,q,goals=null){
  const key=row=>[row.scope?.[0],row.conditionId,row.name,row.value,row.trigger].join('|');
  const party=card.effects.filter(row=>row.scope?.[0]==='party'&&!row.trigger&&Number.isFinite(row.value)&&row.value!==0&&
    (!row.conditionId||rules.cardConditions[row.conditionId]));
  const narrow=Boolean((q.effect||q.effectFeatures.length)&&(!q.scope||q.scope==='party'));
  const matches=new Set((card.matchEffects||[]).map(key));
  const candidates=narrow?party.filter(row=>matches.has(key(row))):party;
  const recipientRows=new Map();
  let covered=0,useful=0;
  const wearerFit=!goals||team.some(unit=>battleModes.every(mode=>
    formationRecommendationFitsAudience(card.recommendationAudience||[],unit,rules,mode)));
  for(const unit of team){
    const receive=(row,mode)=>teamCondition(rules.cardConditions[row.conditionId],unit,rules,mode,true)===true;
    if(!battleModes.every(mode=>candidates.some(row=>receive(row,mode))))continue;
    covered++;
    if(goals&&wearerFit){
      useful+=(goals.get(unit.id)||[]).filter(check=>battleModes.every(mode=>
        candidates.some(row=>row.value>0&&check.types.includes(row.effectType)&&check.calcs.includes(row.calculation)&&receive(row,mode)))).length;
    }
    for(const row of party){
      const modes=battleModes.filter(mode=>receive(row,mode));if(!modes.length)continue;
      const id=key(row),names=recipientRows.get(id)||[];
      const name=teamName(unit)+(modes.length===battleModes.length?'':' ('+partyModeName(modes[0])+')');
      if(!names.includes(name))names.push(name);
      recipientRows.set(id,names);
    }
  }
  return {covered,total:team.length,recipientRows,useful,rankedByRole:Boolean(goals)};
}
function vcResolveFormationUnits(members,units){
  const playable=orderedRecords(units).filter(unit=>!unit.id.includes('_E_'));
  const byName=new Map(), byChoice=new Map();
  for(const unit of playable){
    const name=teamName(unit), key=lookupText(name);
    if(!key||key==='unlocalized record')continue;
    if(!byName.has(key))byName.set(key,[]);
    byName.get(key).push(unit);
  }
  for(const [key,group] of byName)group.forEach((unit,index)=>{
    const choice=group.length===1?key:key+' option '+(index+1);
    if(!byChoice.has(choice))byChoice.set(choice,unit);
    else byChoice.set(choice,null);
  });
  return members.map(value=>{
    if(!value||value.length>260)return null;
    const id=(value.match(/\[([A-Z0-9_]+)\]$/i)?.[1]||value).trim().toUpperCase().replaceAll('-','_');
    if(Object.hasOwn(units,id)&&!id.includes('_E_'))return units[id];
    // Match only a full, unambiguous Formation label; never guess a partial name.
    return byChoice.get(lookupText(value))||null;
  }).filter(Boolean);
}
// Filter and sort the whole archive, then bound expensive result markup.
function catalogResultPage(path,params,items,size){
  const pages=Math.max(1,Math.ceil(items.length/size));
  const page=Math.max(1,Math.min(pages,Math.trunc(Number(params.get('page')))||1));
  const start=(page-1)*size;
  const window=items.slice(start,start+size);
  const link=(number,label)=>{
    const next=new URLSearchParams(params);next.delete('view');next.delete('vc-unit');next.delete('vc-mode');
    if(number===1)next.delete('page');else next.set('page',String(number));
    return '<a class="button"'+(label==='Next'?' data-catalog-more':'')+' href="'+e(path+(next.size?'?'+next.toString():'')+'#catalog-results')+'">'+label+'</a>';
  };
  const nav=pages===1?'':'<nav class="catalog-pagination" aria-label="Catalog pages">'+
    (page>1?link(1,'First')+link(page-1,'Previous'):'')+'<span>Page '+page+' of '+pages+'</span>'+
    (page<pages?link(page+1,'Next')+link(pages,'Last'):'')+'</nav>';
  const display=pages===1?'':' · Showing '+(start+1)+'–'+(start+window.length);
  return {page,window,nav,display};
}
async function visionCardCatalog(url) {
  const path='/vision-cards',params=url.searchParams;
  const {records,jobs,rules,conditions,skills,effects}=await cardIndex();
  const cards=Object.values(records);
  const filters=vcFilterParams(params),q=vcPickerSearch(filters);
  q.fit=['team','general'].includes(params.get('vc-fit'))?params.get('vc-fit'):'all';
  q.conditions=conditions;
  q.units=await tableData('units');
  const mode=([1,2,3,4].includes(Number(params.get('vc-mode')))?Number(params.get('vc-mode')):4);
  const members=params.getAll('vc-unit').slice(0,activePartySlots(mode));
  const team=members.length?vcResolveFormationUnits(members,q.units):[];
  q.teamReady=team.length>0;
  // Suppress the two narrowly classified cards in discovery only. Their
  // dossiers, direct links, saved builds, and explicit matching stay intact.
  const available=cards.filter(card=>vcPickerCanShow({...card,pickerHidden:vcPickerHiddenKind(card)},q.q,q.pickerReveal));
  let result=vcFind(available,q);
  let fitLabel='Browse every card, or narrow by team fit or unrestricted bonuses.';
  if(q.fit==='team'){
    // Explicit lookup remains a factual eligibility filter. Only a plain team
    // discovery request applies the editorial shortlist and role-fit ordering.
    const explicit=Boolean(q.q||q.effect||q.scope||q.effectFeatures.length||q.elementIds.length||
      ['rarity','cost','mastery','stat','mode','job','jobGroup','mainJob','target','min','max','attackType'].some(key=>params.get(key))||
      q.sort!=='rarity'||q.order==='asc');
    const goals=!explicit&&q.teamReady?vcTeamRecommendedPicks(team,skills,effects):null;
    const modes=mode===4?[2,3]:[mode];
    fitLabel=q.teamReady?'Current Formation · '+partyModeName(mode)+' · '+team.map(teamName).join(', ')+
      (goals?' · Ranked by useful stats for these units’ roles; current equipment is not compared.':' · Party bonus eligibility.'):'Set up a team in Party Formation to see which cards work for it.';
    result=q.teamReady?result.map(card=>({...card,teamCoverage:vcTeamCoverage(card,team,rules,modes,q,goals)}))
      .filter(card=>card.teamCoverage.covered&&(!goals||card.teamCoverage.useful))
      .sort((a,b)=>goals?b.teamCoverage.useful-a.teamCoverage.useful||b.teamCoverage.covered-a.teamCoverage.covered:0):[];
  }
  if(q.fit==='general'){
    fitLabel='Cards with unrestricted party bonuses. Ranked by how many, not by raw power.';
    result=result.map(card=>({...card,broadCount:card.effects.filter(vcBroadPartyBonus).length,
      broadMatches:!(q.effect||q.effectFeatures.length)||q.scope&&q.scope!=='party'||card.matchEffects.some(vcBroadPartyBonus)}))
      .filter(card=>card.broadCount&&card.broadMatches).sort((a,b)=>b.broadCount-a.broadCount);
  }
  const page=catalogResultPage(path,params,result,36);
  const returnParams=catalogFilterQuery('vision-cards',params);
  if(page.page>1)returnParams.set('page',String(page.page));
  const rarityVisual=workshopCatalogBars('Rarity spread','All cards matching these filters',workshopCountBy(result,row=>itemRarities[row.rarity]),result.length,
    undefined,'','matching cards',workshopCatalogSpreadsFilter('vision-cards',path,params,'rarity',
      new Map(itemRarities.map((label,id)=>[label,String(id)])),q.rarity));
  // Count distinct cards per recorded audience; one card can supply several
  // audiences. These raw scopes never imply recipient eligibility.
  const audiences=new Map();
  const audienceLabels=vcScopes;
  for(const card of result){
    const labels=new Set(card.effects.flatMap(effect=>effect.scope??[]).map(scope=>audienceLabels[scope]).filter(Boolean));
    for(const label of labels)audiences.set(label,(audiences.get(label)??0)+1);
  }
  const audienceVisual=workshopCatalogBars('Effect audience spread','Recorded effect audiences; cards can count in more than one category. This is not an eligibility check.',
    audiences,result.length,Object.values(audienceLabels),'','matching cards');
  const visual=rarityVisual+audienceVisual+(q.fit==='team'&&team.length?
    workshopCatalogBars('Party coverage','All cards matching these filters; recipients per card',workshopCountBy(result,row=>row.teamCoverage.covered+' of '+team.length+' allies'),result.length,
      Array.from({length:team.length+1},(_,i)=>i+' of '+team.length+' allies')):'');
  const spreadCompare=workshopCatalogSpreadCompare({facet:{label:'Rarity',group:row=>itemRarities[row.rarity]},current:result,full:cards,
    caption:'Baseline: all Vision Cards in the catalog archive, regardless of team fit or eligibility.',ordered:Object.values(itemRarities)});
  const html=visual+spreadCompare+vcCatalogResults(page.window,q,returnParams.toString())+page.nav;
  const summary=result.length+' '+(result.length===1?'Vision Card':'Vision Cards')+(result.length!==cards.length?' of '+cards.length:'')+page.display;
  if(params.get('view')==='results')return json({html,summary,fitLabel,total:result.length});
  const controls=gearControls({...vcFacets(cards,jobs),discovery:vcDiscoveryControls(q.fit,fitLabel)+vcFeaturedControls(q.effectFeatures,q.featureLogic),scrollCard:true,filtersOpen:true,filterDefaults:{sort:'rarity'}},{...q,q:filters.q,effect:filters.effect},'library-vc',false);
  return layout('Vision Cards','<div class="canvas vc-catalog reference-catalog"><section class="listing">'+workshopReferenceHeading('/vision-cards','Vision Cards')+
    referenceCatalogBody(path,controls,html,summary,'Release order follows recorded JP dates. Unmatched cards appear last.',false,await sharedCatalogComparison('vision-cards',url))+
    '</section></div>',path);
}

// Match the real wearer requirements, not the item's weapon category or title.
function gearEffectFitsWearer(row,unit,rules,mode){
  if(!row.conditionId)return true;
  const condition=rules.gearConditions[row.conditionId];
  if(!condition)return false;
  const modes=mode===4?[2,3]:[mode??condition.scope];
  return modes.some(value=>teamCondition(condition,unit,rules,value)===true);
}
function gearMainJobBestowed(item,group,rules){
  return item.effects.flatMap(row=>{
    const condition=rules.gearConditions[row.conditionId];
    if(!condition||!row.scope.some(scope=>scope==='direct'||scope==='conditional'))return [];
    const recipients=group.members.filter(unit=>{
      const job=unit.jobs[0].id;
      const expresslyMatched=condition.units?.includes(unit.id)||
        [ ...(condition.mainjobs||[]), ...(condition.jobs||[]) ].some(required=>sameConditionJob(required,job));
      return expresslyMatched&&equipmentTypesFit(rules.jobs[job],item.equipCategories)&&gearEffectFitsWearer(row,unit,rules);
    });
    if(!recipients.length)return [];
    const names=[...new Set(recipients.map(teamName))].sort((a,b)=>a.localeCompare(b,'en'));
    const isJob=recipients.length===group.members.length&&!condition.units;
    const wearer=isJob?group.label:names.join(', ');
    const byName=new Map(recipients.map(unit=>[teamName(unit),unit]));
    const refs=isJob?[{label:group.label,art:group.art}]:names.flatMap((label,i)=>[
      ...(i?[{label:', '}]:[]),{label,art:partyUnitPortrait(byName.get(label))}]);
    if(condition.scope)refs.push({label:' · '+partyModeName(condition.scope)});
    return [{...row,wearerRefs:refs,wearerLabel:[wearer,condition.scope&&partyModeName(condition.scope)].filter(Boolean).join(' · ')}];
  });
}
// A muted eligibility row is display-only. Filtered/equipped effects continue
// to use gearEffectFitsWearer; a restriction shown in the UI grants no stats.
function gearPickerWearerMechanics(item,unit,rules,groups,mode){
  const group=unit&&groups?.get(equipmentJobKey(customJobLabel(unit.jobs?.[0]?.name??'')));
  if(!group||!item)return [];
  return gearMainJobBestowed(item,group,rules).map(row=>{
    const fits=gearEffectFitsWearer(row,unit,rules,mode);
    return {scope:'bestowed',conditionId:row.conditionId,name:row.name,
      amount:Number.isFinite(row.value)?(row.value>0?'+':'')+row.value+(row.percent?'%':''):'',
      audience:'Eligible '+group.label+' wearers: '+row.wearerLabel,
      referenceParts:[{label:'Eligible '},{label:group.label,art:group.art},{label:' wearers: '},...row.wearerRefs],
      status:fits?'Applies to this wearer':'Does not apply to this wearer',muted:!fits};
  });
}
// This list is intentionally narrower than general equipability: only archived
// wearer records keyed to a specific unit or to the unit's actual first job.
function equipmentLedgerRecipients(record,publicUnits,rules){
  if(!record||!isBuildEquipment(record))return [];
  const restriction=equipmentConfirmedRule(record);
  const allowlist=typeof equipmentWearerAllowlists!=='undefined'&&equipmentWearerAllowlists.rules[record.data.equip];
  if(restriction||allowlist)return [...publicUnits.values()].filter(unit=>unit.workshop?.slug&&(
    restriction?unit.id===restriction.unit:allowlist.units?.includes(unit.id)||allowlist.jobs?.includes(unit.jobs?.[0]?.id)))
    .map(unit=>({unit,wearer:true})).sort((a,b)=>a.unit.name.localeCompare(b.unit.name,'en')||a.unit.id.localeCompare(b.unit.id,'en'));
  const conditions=[...new Set(record.data.passives_condition??[])].map(id=>rules.gearConditions[id])
    .filter(rule=>rule&&(rule.units?.length||rule.mainjobs?.length||rule.jobs?.length));
  if(!conditions.length)return [];
  return [...publicUnits.values()].flatMap(unit=>{
    const main=unit.jobs?.[0]?.id;
    if(!main||!unit.workshop?.slug||!gearFits(record,unit,rules))return [];
    let named=false,job=false;
    for(const rule of conditions){
      const namedMatch=Boolean(rule.units?.includes(unit.id));
      const jobMatch=[...(rule.mainjobs??[]),...(rule.jobs??[])].some(id=>sameConditionJob(id,main));
      if((!namedMatch&&!jobMatch)||teamCondition(rule,unit,rules,rule.scope)!==true)continue;
      named||=namedMatch;job||=jobMatch;
    }
    return named||job?[{unit,named,job}]:[];
  }).sort((a,b)=>Number(b.named)-Number(a.named)||a.unit.name.localeCompare(b.unit.name,'en')||a.unit.id.localeCompare(b.unit.id,'en'));
}
function equipmentLedgerPortraits(record,publicUnits,rules){
  const recipients=equipmentLedgerRecipients(record,publicUnits,rules);
  if(!recipients.length)return '<span class="equipment-unknown" title="No named-unit or main-job match recorded" aria-label="No named-unit or main-job match recorded">&ndash;</span>';
  const restricted=recipients[0].wearer===true;
  return '<div class="equipment-eligible-portraits" role="group" aria-label="'+e((restricted?'Can equip ':'Named-unit and main-job effect matches for ')+teamName(record))+'">'+recipients.map(({unit,named,job,wearer})=>{
    const art=partyUnitPortrait(unit);
    const label=unit.name+' / '+(wearer?'can equip':named?(job?'named unit and main job':'named unit'):'main job');
    return '<a class="equipment-eligible-portrait" data-equipment-eligible-unit="'+e(unit.id)+'" href="/pages/'+e(encodeURIComponent(unit.workshop.slug))+
      '" title="'+e(label)+'" aria-label="'+e(label)+'">'+(art?catalogThumbnail(art,46):e(unit.name))+'</a>';
  }).join('')+'</div>';
}
async function equipmentLibrary(url,kind='equipment',db) {
  if(kind==='vision-cards')return visionCardCatalog(url);
  const gear=await Promise.all([equipmentIndex(),tableData('equipment')]).then(([records,equipment])=>{
    const preferred=preferredEquipmentIds(equipment);
    return Object.values(records).map(item=>({...item,preferredUpgrade:preferred.has(item.id)}));
  });
  const path='/'+kind;
  const title=libraryNames[kind];
  const q=gearParams(url.searchParams);
  const categoryKeys=Object.keys(gearCategories);
  const categoryQuery=url.searchParams.getAll('category');
  q.categories=categoryQuery.length||url.searchParams.get('category-mode')==='checked'?
    [...new Set(categoryQuery.filter(value=>categoryKeys.includes(value)))]:null;
  delete q.category;
  if(!q.upgrade)q.upgrade='6';
  if(!q.sort)q.sort='category';
  const equipJobs=await equipmentJobFamilies();
  const job=equipJobs.get(equipmentJobKey(q.equipJob));
  q.equipJob=job?equipmentJobKey(q.equipJob):'';
  const rules=await tableData('team-rules');
  if(job)q.showBestowed=true;
  const proposals=Object.entries(hollowKnightKits).map(([unitSlug,{name,weapon}])=>({
    id:weapon.slug,name:weapon.name,category:'weapon',subtypes:[weapon.type],
    statValues:{},effects:[],preferredUpgrade:true,proposal:{unitSlug,name,weapon},
    searchText:['Hollow Knight',name,weapon.type,'Proposal'].join(' ')
  }));
  const base=job?gear.filter(item=>!item.extraEquipRule).map(item=>({...item,effects:gearMainJobBestowed(item,job,rules)})).filter(item=>item.effects.length):[...gear,...proposals];
  const candidates=q.categories===null?base:base.filter(row=>q.categories.includes(row.category));
  const statKeys=[...new Set([...(Object.hasOwn(gearStatNames,q.stat)?[q.stat]:[]),
    ...(workshopStatRules(q['stat-rule'],Object.keys(gearStatNames)).fieldsUsed??[])])];
  const singleStat=statKeys.length===1?statKeys[0]:'';
  const statHead=singleStat?(()=>{
    const selected=q.sort===singleStat,direction=q.order==='asc'?'ascending':'descending';
    const next=selected&&direction==='descending'?'asc':'desc';
    const query=new URLSearchParams(url.searchParams);
    query.delete('view');query.delete('page');query.set('sort',singleStat);query.set('order',next);
    const label=gearStatNames[singleStat];
    return '<th scope="col" class="equipment-stat-column"'+(selected?' aria-sort="'+direction+'"':'')+'><a href="'+e(path+'?'+query)+
      '" class="equipment-stat-sort" aria-label="'+e('Sort by '+label+', '+(next==='asc'?'ascending':'descending'))+'">'+e(label)+
      ' <span aria-hidden="true">'+(selected?(direction==='ascending'?'&uarr;':'&darr;'):'&varr;')+'</span></a></th>';
  })():statKeys.length?'<th scope="col" class="equipment-stat-column">Matching stats</th>':'';
  const result=gearFind(candidates,q);
  const tmrRecords=await tableData('equipment');
  const publicTmrUnits=new Map((result.length?await listApiUnits(db):[]).map(unit=>[unit.id,unit]));
  const returnParams=catalogFilterQuery(kind,url.searchParams);
  const primaryEquipmentType=item=>(item.subtypes||[]).find(Boolean)||'Other';
  const rowMarkup=item=>{
    const proposed=Boolean(item.proposal);
    const href=catalogItemPath(kind,item,returnParams.toString());
    const icon=proposed?'/art/hk-'+item.id+'.webp':item.icon;
    const statLanes=equipmentLanes(equipmentRelatedRows(statKeys,equipmentStatFamilies,key=>key),equipmentStatLane,(keys,lane)=>
      '<ul class="equipment-reference-stats" data-equipment-lane="'+lane+'">'+keys.map(row=>'<li>'+row.map(key=>{
        const value=item.statValues?.[key];
        return '<span class="equipment-stat-value" data-equipment-stat="'+e(key)+'"><b>'+e(gearStatNames[key])+'</b> '+(Number.isFinite(value)?'<span>'+e(value)+'</span>':
          '<span class="equipment-unknown" aria-label="Not recorded" title="Not recorded">&ndash;</span>')+'</span>';
      }).join(' ')+'</li>').join('')+'</ul>');
    const statMarkup=statLanes.length?'<td data-equipment-cell="Stat" class="equipment-stat-column"><div class="equipment-stat-pairs" role="group" aria-label="'+
      e('Filtered stats for '+item.name)+'"><div class="equipment-stat-lanes" data-lane-count="'+statLanes.length+'">'+statLanes.join('')+'</div></div></td>':'';
    const effects=item.matchEffects?.length?item.matchEffects:item.effects||[];
    const effectMarkup=proposed?'<div class="equipment-effect-group" data-equipment-effect-group="proposal"><strong>Proposed</strong><ul aria-label="Proposed effects"><li>'+
      e(item.proposal.weapon.general[0]||'See proposal')+'</li></ul></div>':
      equipmentEffectGroups(effects)||'<span class="equipment-unknown">No bestowed effects '+(item.matchEffects?.length?'match':'recorded')+'</span>';

    return '<tr class="catalog-compare-row equipment-result-card" data-equipment-record="'+e(item.id)+'"'+(proposed?' data-equipment-proposal':'')+'>'+
      '<th scope="row"><a class="equipment-reference-item" href="'+e(href)+'">'+(icon?catalogThumbnail(icon,48):'')+
      '<span><strong>'+e(item.name)+'</strong><small>'+e([proposed?'Proposal · not equippable':itemRarities[item.rarity],
      ...(item.subtypes||[]),item.equipRestriction].filter(Boolean).join(' · '))+'</small></span></a>'+
      (proposed?'':equipmentTmrMarkup(equipmentTmrSources(tmrRecords[item.id],publicTmrUnits)))+'</th>'+
      '<td data-equipment-cell="Users" class="equipment-eligible-cell">'+(proposed?'<span class="equipment-unknown" aria-label="Not equippable">&ndash;</span>':
        equipmentLedgerPortraits(tmrRecords[item.id],publicTmrUnits,rules))+'</td>'+
      statMarkup+'<td data-equipment-cell="Effects">'+effectMarkup+'</td>'+
      '<td class="equipment-reference-actions">'+(proposed?'':renderCatalogPin(gearCompareSnapshot(kind,item)))+'</td></tr>';
  };
  const gearBaseline=gear.filter(row=>q.upgrade==='all'||(q.upgrade==='6'?row.preferredUpgrade:String(row.upgrade)===(q.upgrade==='exact6'?'6':q.upgrade)));
  const proposalCount=result.filter(row=>row.proposal).length;
  const total=gearBaseline.length+(q.upgrade==='all'||q.upgrade==='6'?proposals.length:0);
  const format=n=>n.toLocaleString('en-US');
  const countSummary=format(result.length)+' '+(result.length===1?'item':'items')+(result.length!==total?' of '+format(total):'')+(proposalCount?' · '+proposalCount+' proposal'+(proposalCount===1?'':'s'):'');
  const empty='<div class="empty equipment-empty"><p>'+(job?'No matching equipment grants a bestowed effect specific to '+inlineReferenceMarkup(job.label,job.art)+' or its users.':'No equipment matches these filters.')+'</p>'+
    (q.upgrade==='6'?(()=>{
      const options=new URLSearchParams(url.searchParams);
      options.delete('view');options.set('upgrade','all');
      return '<p><a class="button" href="'+path+'?'+e(options.toString())+'">Search all upgrades</a> Keeps the current filters.</p>';
    })():'')+
    referenceFilterResetLink(path)+'</div>';
  const categories=Object.keys(gearCategories);
  if(q.order==='desc')categories.reverse();
  const allGroups=categories.map(key=>[key,result.filter(item=>item.category===key).sort((a,b)=>{
    if(Boolean(a.proposal)!==Boolean(b.proposal))return a.proposal?-1:1;
    const typeOrder=primaryEquipmentType(a).localeCompare(primaryEquipmentType(b),'en',{numeric:true});
    if(typeOrder)return typeOrder;
    const tierA=a.rarity??-1,tierB=b.rarity??-1;
    if(tierA<0||tierB<0)return Number(tierA<0)-Number(tierB<0)||a.name.localeCompare(b.name,'en',{numeric:true});
    return (q.order==='asc'?tierA-tierB:tierB-tierA)||a.name.localeCompare(b.name,'en',{numeric:true});
  })]).filter(([,rows])=>rows.length);
  const page=catalogResultPage(path,url.searchParams,q.sort==='category'?allGroups.flatMap(([,rows])=>rows):result,48);
  if(page.page>1)returnParams.set('page',String(page.page));
  const listing=!result.length?empty:
    '<table class="equipment-reference-table" data-equipment-stat-count="'+statKeys.length+'"><caption class="vc-filter-sr">Equipment results: eligible users, '+(statKeys.length?'matching stats, ':'')+'effects and proposals</caption>'+
    '<thead><tr><th scope="col">Equipment</th><th scope="col" title="Recorded equip restrictions or named-unit and main-job effect matches">Eligible users</th>'+statHead+'<th scope="col">Effects</th><th scope="col"><span class="vc-filter-sr">Compare</span></th></tr></thead>'+
    '<tbody>'+page.window.map(rowMarkup).join('')+'</tbody></table>';
  const summary=countSummary+page.display;
  const allHref=new URLSearchParams(url.searchParams);
  allHref.delete('view');allHref.delete('page');allHref.set('upgrade','all');
  const archiveResult=result.filter(row=>!row.proposal);
  const visual=!archiveResult.length?'':workshopCatalogBars('Equipment type spread',job?
    'Matching archive records with effects bestowed for '+job.label:'Matching equipment records at the selected upgrade filter',
    workshopCountBy(archiveResult,row=>gearCategories[row.category]),archiveResult.length,undefined,'','matching archive records',
    workshopCatalogSpreadsFilter('equipment',path,url.searchParams,'category',
      new Map(Object.entries(gearCategories).map(([id,label])=>[label,id])),q.categories?.length===1?q.categories[0]:''))+
    (kind!=='equipment'?'':workshopCatalogBars('Rarity spread','Recorded rarity at the selected upgrade setting',
      workshopCountBy(archiveResult,row=>itemRarities[row.rarity]),archiveResult.length,undefined,'','matching archive records',
      workshopCatalogSpreadsFilter('equipment',path,url.searchParams,'rarity',
        new Map(itemRarities.map((label,id)=>[label,String(id)])),q.rarity)));
  const spreadCompare=kind!=='equipment'||!archiveResult.length||archiveResult.length>=gearBaseline.length?'':workshopCatalogSpreadCompare({facet:{label:'Category',group:row=>gearCategories[row.category]},
    current:archiveResult,full:gearBaseline,caption:'Baseline: all catalog equipment at the selected upgrade setting, regardless of wearer eligibility.',
    ordered:Object.values(gearCategories)});
  const breakdown=visual?'<details class="equipment-result-breakdown" data-workshop-data-viz data-spread-panel="Equipment result breakdown"><summary>Explore result breakdown</summary><p>Select a category or rarity to narrow the current results without clearing your search.</p><div>'+visual+spreadCompare+'</div></details>':'';
  const html='<p class="equipment-coverage">'+format(gear.length)+' equippable records in the archive. '+
    (q.upgrade==='all'?'Showing all upgrade variants.':'<a href="'+path+'?'+e(allHref.toString())+'">Show all upgrade variants</a>')+
    (statKeys.length?' <span>Stats use the max recorded level and awakening.</span>':'')+'</p>'+
    (job?'<p class="gear-filter-note">Showing bestowed effects specific to '+e(job.label)+' or its users, with eligible wearers listed when restricted. Clear the main job to browse general gear.</p>':'')+listing+page.nav+breakdown;
  if(url.searchParams.get('view')==='results')return json({html,summary,total:result.length});
  const controls=gearControls({...gearFacets(gear,{equipmentBrowse:true}),catalogEquipment:true,filtersOpen:true,equipJobs:equipmentJobFacet(equipJobs),
    filterDefaults:{sort:'category',upgrade:'6'}},q,'library-gear',false);
  return layout(title,'<div class="canvas reference-catalog'+(kind==='equipment'?' equipment-catalog':'')+'"><section class="listing">'+(kind==='equipment'?workshopReferenceHeading('/equipment',title):workshopHero(title))+
    referenceCatalogBody(path,controls,html,summary,'',false,await sharedCatalogComparison(kind,url))+
    '</section></div>',path);
}

const vcElements={1:'Fire',2:'Ice',3:'Wind',4:'Earth',5:'Lightning',6:'Water',7:'Light',8:'Dark'};
const vcModes={1:'Quest',2:'Arena',3:'Guild Battle'};
const vcScopes={party:'Party ability',bestowed:'Bestowed on wearer',active:'Granted ability'};
// Exact calc-30 species tags from the archive effects register and Buff labels.
const vcKillerNames={
  101:'Man Eater',102:'Esper Killer',103:'Beast Killer',104:'Demon Killer',
  105:'Dragon Killer',106:'Plantoid Killer',107:'Avian Killer',109:'Aquatic Killer',
  110:'Machina Killer',112:'Reaper Killer'
};
function verifiedCardEffectDisplay(source,type,calc,value,definition){
  const data=source?.data;
  if(!data||!Number.isFinite(value)||value===0||data.timing||data.turn||
    data.chktgt||data.chktiming||data.scnt||data.ecnt)return null;
  const restrictions=(data.conds||[]).length||(data.continues||[]).length;
  if(restrictions){
    const element=masteryAudienceElement(source);
    if(!element||definition?.elem?.length!==1||definition.elem[0]!==element)return null;
  }
  const fields=sourceEffectFields(source).filter(row=>row.type===type&&row.calc===calc&&row.value===value);
  if(!fields.length||fields.some(row=>row.linkedId||row.turns))return null;
  if(type===22&&calc===1&&(!data.rate||data.rate===200)&&fields.every(row=>!row.tags.length))return {label:'DEF'};
  if(calc!==30||data.rate!==200||![120,126,130].includes(type))return null;
  const tag=fields[0].tags[0];
  if(!fields.every(row=>row.tags.length===1&&row.tags[0]===tag))return null;
  if(type===126&&tag===101)return {label:'Physical Man Eater',tag,attack:'Physical attacks against humans',aliases:['Physical Human Killer']};
  if(type===130&&tag===101)return {label:'Magic Man Eater',tag,attack:'Magic attacks against humans',aliases:['Magic Human Killer']};
  if(type===120&&Object.hasOwn(vcKillerNames,tag))return {label:vcKillerNames[tag],tag};
  return null;
}
let cardIndexPromise;
async function cardIndex() {
  if(cardIndexPromise)return cardIndexPromise;
  cardIndexPromise=Promise.all([tableData('vision-cards'),tableData('team-rules'),tableData('abilities'),tableData('effects'),designCatalog('jobs'),tableData('mastery-links')])
    .then(([cards,rules,skills,buffs,jobs,links])=>{
      const result=Object.create(null);
      for(const item of Object.values(cards)){
        const d=item.data;
        const statValues=Object.fromEntries(Object.entries(d.status?.at(-1)||{}).filter(([key,v])=>Object.hasOwn(gearStatNames,key)&&Number.isFinite(v)&&v!==0));
        const effects=[];
        const named=new Set();
        function collect(scope,entries) {
          for(const [conditionId,rows,skillId] of entries){
            if(scope==='bestowed'&&[7,8].includes(skills[skillId]?.data?.type))continue;
            const limited=conditionId?rules.cardConditions[conditionId]||null:null;
            if(scope==='party')for(const id of limited?.units||[])named.add(id);
            // A wildcard job (e.g. Slime) can use all groups; its presence cannot
            // turn one limited Vision Card effect into support for all weapon groups.
            const groupsOf=jobs=>[...new Set(jobs.flatMap(id=>{
              const codes=workshopJobGroups.byJob[id]||[];
              return codes.length===Object.keys(workshopJobGroups.labels).length?[]:codes.map(weaponGroupLabel);
            }).filter(Boolean))];
            const groups=limited?.jobs||[],mainJobs=limited?.mainjobs||[];
            const mainJobGroups=[...new Set([...cardConditionGroups(limited).map(weaponGroupLabel),...groupsOf(mainJobs)])];
            const filters={conditionId:conditionId||null,elementIds:limited?.elem||[],jobs:groups,
              mainJobs,jobGroups:[...new Set([...mainJobGroups,...groupsOf(groups)])],mainJobGroups,mode:limited?.scope??null};
            const values=new Map();
            for(const [type,calc,value,sourceTrigger,id] of rows){
              const source=buffs[id];
              const verifiedDisplay=verifiedCardEffectDisplay(source,type,calc,value,limited);
              const legacyMagicHuman=id==='BUFF_VC_LW_IBRA_GSMAX_2'&&type===130&&calc===30&&verifiedDisplay?.tag===101;
              const trigger=Boolean(sourceTrigger&&(!verifiedDisplay||legacyMagicHuman)&&!staticElementCardEffect(limited,source,type,calc,value));
              let label=(calc===3&&Object.hasOwn(gearResistance,type)?gearResistance[type]+' Res':null)
                ||(calc===1&&type>=42&&type<=49?gearResistance[type]+' Attack':null)
                ||gearOtherEffects[type]||teamEffectLabel(type,calc)||({364:'Physical Proximity Res',365:'Magic Proximity Res',527:'Physical Dmg Reduction',528:'Magic Dmg Reduction',532:'Physical Damage Reduction for Wider Attack Area',533:'Magic Damage Reduction for Wider Attack Area'})[type];
              // Preserve the existing exact card's localized label.
              if(verifiedDisplay)label=legacyMagicHuman?'Human Killer':verifiedDisplay.label;
              if(!label&&source?.name&&source.name!==source.id&&!/^(?:Raises Stats|Bestows Ability)\b/i.test(source.name))label=source.name;
              // Three rank wrappers point to the same granted on-hit debuff.
              if(scope==='bestowed'&&item.id==='VC_LW_ANIM_01'&&conditionId==='VLC_SHINE_DARK'&&
                type===509&&calc===30&&source?.data?.turn===5&&source.data.id1==='BUFF_VC_LW_ANIM_01_P_EN'){
                const child=(buffs[source.data.id1]??links.linkedBuffs?.[source.data.id1])?.data;
                if(child?.timing===2&&child.turn===1&&child.rate===200){
                  for(const [n,effectType,name] of [[1,565,'Physical Damage Taken Up'],[2,566,'Magic Damage Taken Up']]){
                    if(child['type'+n]!==effectType||child['calc'+n]!==30||child['val'+n+'1']!==10)continue;
                    values.set('dark-anima-'+effectType,{name,value:10,percent:true,scope:['bestowed'],
                      trigger:true,triggerLabel:'Main Card only · First 5 turns of battle · After a hit: 1 turn',
                      mainCardOnly:true,effectType,calculation:30,...filters});
                  }
                  continue;
                }
              }
              if(!label||value===0&&!trigger)continue;
              const number=verifiedDisplay||[1,2,3].includes(calc)||gearOtherPercent.has(type);
              const val=Number.isFinite(value)&&number?value:null;
              const gate=trigger?JSON.stringify([source?.data?.conds,source?.data?.continues,source?.data?.turn,
                source?.data?.timing,source?.data?.chktiming,source?.data?.rate,
                sourceEffectFields(source).filter(field=>field.type===type&&field.calc===calc).map(field=>[field.tags,field.linkedId])]):'';
              const k=[type,calc,label,verifiedDisplay?.tag,trigger,gate,Math.sign(val)].join('|');
              const previous=values.get(k);
              if(previous&&val!=null)previous.value=(previous.value||0)+val;
              else values.set(k,{name:label,value:val,percent:calc===2||calc===3||gearOtherPercent.has(type),
                scope:[scope],trigger,triggerLabel:legacyMagicHuman?'On magic attacks':verifiedDisplay?.attack||'',
                ...(verifiedDisplay?{archiveDisplayOnly:true}:{}),...(verifiedDisplay?.tag?{targetSpeciesTag:verifiedDisplay.tag}:{}),
                ...(verifiedDisplay?.aliases?{searchAliases:verifiedDisplay.aliases}:{}),effectType:type,calculation:calc,...filters});
            }
            if(skillId&&!values.size&&skills[skillId]?.name!==skillId&&skills[skillId]?.name) {
              values.set(skillId,{name:skills[skillId].name,value:null,scope:[scope],...filters});
            }
            effects.push(...values.values());
          }
        }
        collect('party',rules.cards[item.id]||[]);
        collect('bestowed',(d.self_buffs||[]).map(row=>[row.cnds_iname||row.buff_cond,
          teamLinkedEffects([row.self_buff,row.add_self_buff_awake,row.add_self_buff_lvmax].filter(Boolean),skills,buffs),row.self_buff]));
        // Vision Card actions have type 7 (VisionAction), not type 1 (unit command).
        // Scope is tied to this card's picked skill; detail supplies the complete record.
        for(const id of new Set(item.abilityIds.filter(id=>[7,8].includes(skills[id]?.data?.type)))){
          const skill=skills[id];
          const label=cleanReportText(skill.name||'');
          if(!label||label===id)continue;
          const source=(d.self_buffs||[]).find(row=>Object.values(row).includes(id));
          const conditionId=source?.cnds_iname||source?.buff_cond||null;
          const restriction=rules.cardConditions[conditionId];
          const groupsOf=jobs=>[...new Set(jobs.flatMap(id=>{
            const codes=workshopJobGroups.byJob[id]||[];
            return codes.length===Object.keys(workshopJobGroups.labels).length?[]:codes.map(weaponGroupLabel);
          }).filter(Boolean))];
          const mainJobs=restriction?.mainjobs||[], jobsList=restriction?.jobs||[];
          const mainJobGroups=[...new Set([...cardConditionGroups(restriction).map(weaponGroupLabel),...groupsOf(mainJobs)])];
          effects.push({name:label,value:null,scope:['active'],abilityId:id,verifiedGrant:Boolean(source),conditionId,elementIds:restriction?.elem||[],jobs:jobsList,mainJobs,
            jobGroups:[...new Set([...mainJobGroups,...groupsOf(jobsList)])],mainJobGroups,mode:restriction?.scope??null});
        }
        result[item.id]={id:item.id,name:teamName(item)==='Unlocalized record'?item.id:teamName(item),rarity:d.rare??null,
          icon:catalogIcon('vision-cards',item.id),cost:d.cost??null,namedTargets:named.size,mastery:d.mastery_id||null,recommendationAudience:formationRecommendationAudience(item,rules,skills),statValues,
          stats:Object.entries(statValues).map(([key,value])=>[gearStatNames[key],value]),effects};
      }
      return {records:result,jobs,conditions:rules.cardConditions,rules,skills,effects:buffs};
    });
  cardIndexPromise.catch(()=>{cardIndexPromise=null;});
  return cardIndexPromise;
}
function vcPickerFacets(rows,jobs){
  const facets=vcFacets(rows.filter(card=>!vcPickerHiddenKind(card)).map(card=>vcPickerEffectView(card,'')),jobs);
  return {...facets,effects:[...new Set([...facets.effects,'Acquired JP','All Elemental Attack'])].sort((a,b)=>a.localeCompare(b,'en'))};
}
function vcFacets(rows,jobs={}) {
  const common=gearFacets(rows);
  const ids=new Set(rows.flatMap(card=>card.effects.flatMap(row=>[...row.jobs,...row.mainJobs])));
  const elements=new Set(rows.flatMap(card=>card.effects.flatMap(row=>row.elementIds)));
  const modes=new Set(rows.flatMap(card=>card.effects.map(row=>row.mode).filter(Number.isFinite)));
  const scopes=new Set(rows.flatMap(card=>card.effects.flatMap(row=>row.scope)));
  return {...common,card:true,scopes:Object.entries(vcScopes).filter(([key])=>scopes.has(key)),
    elements:Object.entries(vcElements).filter(([key])=>elements.has(Number(key))),
    jobs:[...ids].flatMap(j=>{const label=playerArchiveName(jobs[j]?.name,'');return label?[[j,label]]:[];}).sort((a,b)=>a[1].localeCompare(b[1],'en')||a[0].localeCompare(b[0],'en')),
    modes:Object.entries(vcModes).filter(([key])=>modes.has(Number(key))),
    costs:[...new Set(rows.map(row=>row.cost).filter(Number.isFinite))].sort((a,b)=>b-a).map(n=>[String(n),String(n)]),
    hasMastery:rows.some(row=>row.mastery),hasNamedTargets:rows.some(row=>row.namedTargets)};
}
function vcForUnit(card,unit,conditions,rules) {
  return {...card,effects:card.effects.map(row=>({...row,eligible:[1,2,3].filter(mode=>(
    row.conditionId&&conditions[row.conditionId]==null?false:teamCondition(conditions[row.conditionId],unit,rules,mode,true)===true
  ))}))};
}
