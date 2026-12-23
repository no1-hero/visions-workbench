// Read-only model projections. Keep source records separate from Workshop notes.
const apiVersion = '1.1.0';
const designLookups = ['units','abilities','effects','equipment','vision-cards','espers','jobs'];
const statGroups = [
  ['Base Stat Export',{hp:'HP',mp:'TP',ap:'AP',atk:'ATK',mag:'MAG',def:'DEF',mnd:'SPR',spd:'AGI',dex:'DEX',luk:'Luck',hit:'Accuracy',avd:'Evasion',mov:'Move',jmp:'Jump'},''],
  ['Attack Type Resistance',{asl:'Slash',api:'Pierce',abl:'Strike',ash:'Missile',ama:'Magic'},'%'],
  ['Elemental Resistance',{efi:'Fire',eic:'Ice',ewi:'Wind',eea:'Earth',eth:'Lightning',ewa:'Water',esh:'Light',eda:'Dark'},'%'],
  ['Status Ailment Resistance',{cpo:'Poison',frz:'Frostbite',cbl:'Blind',csl:'Sleep',cmu:'Silence',cpa:'Paralysis',ccf:'Confusion',cpe:'Petrify',cfr:'Toad',cch:'Charm',csw:'Slow',cst:'Stop',cdm:'Immobilize',cda:'Disable',cbe:'Berserk',cdo:'Doom',stn:'Stun'},'%'],
  ['Other Exported Stats',{dmax:'Damage cap',crt:'Critical Hit Rate',crta:'Critical Evasion'},'']
];
const statPreviewMissing = ['Job levels and board stats','Esper resonance and board nodes','Trust stones','Conditional combat effects','Final client stat order, damage and hit chance'];
function extractUnitStats(unit) {
  const tier=unit.statsByTier.length;
  const raw=unit.statsByTier.at(-1)||{};
  const groups=statGroups.map(([label,fields,unit])=>({label,stats:Object.entries(fields).map(([key,name])=>
    ({key,name,value:Number.isFinite(raw[key])?raw[key]:null,unit}))}));
  const labeled=new Set([...Object.keys(statLabels),...groups.flatMap(group=>group.stats.map(row=>row.key))]);
  const unmapped=Object.fromEntries(Object.entries(raw).filter(([key])=>!labeled.has(key)));
  return {unitId:unit.id,kind:'unit-export',tier:tier||null,source:unit.statSource?{...apiSource,statOverlay:unit.statSource}:apiSource,raw,groups,unmapped,fieldMappingReference:'https://github.com/krazplay/wotv/blob/master/kraz-wotv-parser.js',
    note:'Highest listed raw Unit.status tier. This is not the in-game Basic total, nor a value after equipment, passive or active abilities. Null means not supplied.'};
}
function dossierResistanceVisual(unit) {
  const data=extractUnitStats(unit);
  const lanes=data.groups.slice(1,3);
  if (!lanes.some(g=>g.stats.some(r=>r.value!==null))) return '';
  const max=Math.max(100,...lanes.flatMap(g=>g.stats.map(r=>Math.abs(r.value??0))));
  const groups=lanes.map(g=>'<section><h4>'+e(g.label)+'</h4><dl>'+g.stats.map(({name,value})=>{
    const state=value===null?'unknown':value===0?'zero':value>0?'positive':'negative';
    const amount=value===null?'Not supplied':(value>0?'+':value<0?'&#8722;':'')+Math.abs(value)+'%';
    return '<div class="dossier-res-row" data-res-state="'+state+'"><dt>'+e(name)+'</dt>'+
      '<dd><span class="dossier-res-track" aria-hidden="true"><i style="--extent:'+
      (value===null?0:Math.abs(value)*50/max)+'%"></i></span><span>'+amount+'</span></dd></div>';
  }).join('')+'</dl></section>').join('');
  return '<section class="dossier-res-visual"><h3>Resistance at a glance</h3>'+
    '<p>Raw unit archive · tier '+data.tier+' · before build or combat effects. Scale: ±'+max+'%.</p>'+
    '<div class="dossier-res-groups">'+groups+'</div></section>';
}
function unitStatsTable(payload) {
  if (!payload.tier) return '';
  const groups=payload.groups.filter(g=>g.stats.some(r=>r.value!=null)).map(g=>
    '<section><h4>'+e(g.label)+'</h4>'+profileFields(g.stats.filter(r=>r.value!=null).map(r=>[r.name,
      r.value+r.unit]),false,g.label.endsWith('Resistance'),true)+'</section>').join('');
  return '<details class="stats-export"><summary>'+ (payload.source.statOverlay?'Raw BSU stat inputs':'Raw archive stat inputs')+'</summary>'+
    '<p class="basic-stat-basis">These inputs exclude Job Lv. Bonus and are not the in-game Basic values.</p><div class="advanced-grid">'+groups+'</div></details>';
}
async function designCatalog(resource,db) {
  if (resource==='units') return Object.fromEntries((await listApiUnits(db)).map(unit=>[apiId(unit.id),unit]));
  if (resource==='espers') return (await tableData('team-rules')).espers;
  if (resource==='jobs') {
    const [rules,units]=await Promise.all([tableData('team-rules'),tableData('units')]);
    const names=new Map(Object.values(units).flatMap(unit=>unit.jobs).filter(job=>job.id!==job.name).map(job=>[job.id,job.name]));
    return Object.fromEntries(Object.entries(rules.jobs).map(([id,equipmentCategoryIds])=>[id,{id,name:customJobNames[id]||names.get(id)||id,equipmentCategoryIds}]));
  }
  return tableData(resource);
}
const searchToken=lookupText;
async function designSearch(db,params) {
  const term=searchToken((params.get('q')||'').trim().slice(0,100));
  const resource=params.get('kind');
  if (!term||resource&&!designLookups.includes(resource)) return apiError('Provide q and an optional valid kind');
  const catalogs=resource?[resource]:designLookups;
  const slices=await Promise.all(catalogs.map(async kind=>{
    const catalog=await designCatalog(kind,db);
    const out=[];
    for (const row of Object.values(catalog)) {
      const label=kind==='abilities'?(abilityNames[row.id]||teamName(row)):teamName(row);
      const n=searchToken(label),i=searchToken(row.id);
      const score=n===term||i===term?0:n.startsWith(term)||i.startsWith(term)?1:
        n.includes(term)||i.includes(term)?2:term.split(' ').every(w=>n.includes(w)||i.includes(w))?3:null;
      if (score===null) continue;
      out.push({resource:kind,id:row.id,name:label,description:cleanReportText(row.description||'').slice(0,180),
        path:apiBase+'/'+kind+'/'+encodeURIComponent(row.id),score});
    }
    return out;
  }));
  const items=slices.flat().sort((a,b)=>a.score-b.score||catalogs.indexOf(a.resource)-catalogs.indexOf(b.resource)||a.name.localeCompare(b.name,'en')||a.id.localeCompare(b.id,'en'));
  const paging=new URLSearchParams(params);
  paging.delete('q');
  return pageResults(items.map(({score,...row})=>row),paging);
}
function apiAbility(ability,effects) {
  return {...ability,name:abilityNames[ability.id]||ability.name,description:ability.description||'',damageModifier:abilityDamageModifier(ability.data),
    effects:Object.entries(ability.effectIds||{}).flatMap(([target,ids])=>
      ids.map(id=>({target,...effects[id],id,available:!!effects[id]})))};
}
function abilityRefs(ids,unit,abilities) {
  return [...new Set(ids)].map(sourceId=>{
    const id=unit?.resolvedAbilityIds?.[sourceId]||sourceId;
    const a=abilities[id];
    return {sourceId,id,name:a?abilityNames[id]||a.name:null,type:a?.data?.type??null,
      slot:a?.data?.slot??null,available:!!a,path:a?apiBase+'/abilities/'+encodeURIComponent(id):null};
  });
}
async function designUnitKit(db,id) {
  const unit=await apiUnit(db,id);
  if (!unit) return apiError('Unit not found',404);
  const [units,abilities,team]=await Promise.all([tableData('units'),tableData('abilities'),tableData('team-rules')]);
  const raw=units[apiId(unit.id)];
  return json({unit:{id:unit.id,name:unit.name,customGroup:unit.customGroup,jobs:unit.jobs,elementIds:unit.elementIds??[],cost:unit.cost??null,
    rarityId:unit.rarityId??null,workshop:unit.workshop,archive:unit.archive,source:raw?apiSource:null},
    abilities:abilityRefs(raw?.abilityIds||[],unit,abilities),
    mastery:abilityRefs(unit.masteryAbilityIds,unit,abilities),
    dream:unit.dreamEnhancements?{id:unit.dreamEnhancements.id,statsByTier:unit.dreamEnhancements.statsByTier,
      abilities:abilityRefs(unit.dreamEnhancements.abilityIds,unit,abilities)}:null,
    unitStatsPath:apiBase+'/unit-stats/'+encodeURIComponent(unit.id),
    equipmentCategoryIds:team.jobs[unit.jobs[0]?.id]||[],
    resolutionFlags:unit.resolutionFlags||[],
    note:'Base/source IDs and resolved variant IDs are separate. Earlier mastery stages are not additional active buffs.'});
}
async function designRecord(resource,id) {
  const [records,rules]=await Promise.all([designCatalog(resource),tableData('team-rules')]);
  if (!Object.hasOwn(records,apiId(id))) return apiError('Record not found',404);
  const item=records[apiId(id)];
  if (resource==='espers') {
    const board=esperBoard(await tableData('esper-boards'),item);
    return json({...item,evocationMagic:esperEvocation(item),recommendedBoardNodes:esperBoardPicks(board),boardNodeGuidance:'General 3v3 examples, not tailored to a unit, build, or matchup.',
      source:{sha256:rules.sha256,evocationSha256:esperCatalogMeta.sourceSha256,boardSha256:board?.source.sha256},
      note:'Stats exclude board bonuses and resonance. Board picks are editorial PvP recommendations, not a game-data ranking.'});
  }
  if (resource==='jobs') return json({...item,source:{sha256:rules.sha256}});
  const abilities=await tableData('abilities');
  const ruleData=resource==='vision-cards'?{
    eligibility:Object.fromEntries([...new Set([...(item.data.card_buffs||[]),...(item.data.self_buffs||[])].map(x=>x.cnds_iname||x.buff_cond).filter(Boolean))]
      .map(key=>[key,rules.cardConditions[key]||null])),
    partyEffectRows:rules.cards[item.id]||[]
  }:{eligibility:Object.fromEntries((item.data.passives_condition||[]).filter(Boolean).map(key=>[key,rules.gearConditions[key]||null])),
    linkedEffectTiers:rules.gear[item.id]||[]};
  return json({...item,name:teamName(item),linkedAbilities:abilityRefs(item.abilityIds,null,abilities),ruleData,source:{base:apiSource,loadoutSha256:rules.sha256}});
}
async function designRules() {
  const {sha256,subBuff,subStatus}=await tableData('team-rules');
  return json({source:{sha256},modeIds:{Quest:1,Arena:2,'Guild Battle':3},slotCount:3,slotCounts:{Quest:5,Arena:3,'Guild Battle':3},
    effectRule:'Keep the strongest eligible contribution once per effect type, calculation type, sign and layer. Main VC party and sub VC party are separate layers. Do not sum other layers into battle stats.',
    effectTypeLabels:teamEffectLabels,subEffects:{denominator:1000,rounding:'truncate toward zero',records:subBuff},
    subRawStatRatios:{status:'Permanent projection applies standard HP, TP, AP, ATK and MAG ratios; other raw-stat mappings are partial.',records:subStatus},notCalculated:statPreviewMissing});
}

const toolRecordTypes=['units','unit-kit','unit-stats','abilities','effects','mastery-abilities','dream-enhancements','equipment','vision-cards','espers','jobs','test-unit-versions','esper-board'];
const readAnnotations={readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false};
const toolString=(description,maxLength=120)=>({type:'string',description,minLength:1,maxLength});
const toolObject=(properties,required=[])=>({type:'object',properties,required,additionalProperties:false});
const bounded=(minimum,maximum)=>({type:'integer',minimum,maximum});
const partyMemberSchema=toolObject({
  unit:toolString('Exact unit ID or slug.'),gear1:toolString('First equipment ID.'),gear2:toolString('Second equipment ID.'),
  gear3:toolString('Third equipment ID.'),esper:toolString('Esper ID.'),card1:toolString('Main Vision Card ID.'),card2:toolString('Sub Vision Card ID.'),
  support1:toolString('First equipped support ability ID.'),support2:toolString('Second equipped support ability ID.'),
  reincarnation:toolString('Defaults to the recorded maximum, when available. Use max, off, or exact flat bonuses such as hp:4500,avd:10.',160),
  esperStage:bounded(1,3),esperResonance:{...bounded(1,10),description:'Esper Resonance level; defaults to 10 when an Esper is equipped.'},
  subRank:{type:'string',enum:['standard','elder']},unitTier:bounded(1,99),gear1Tier:bounded(1,99),
  gear2Tier:bounded(1,99),gear3Tier:bounded(1,99),card1Tier:bounded(1,99),card2Tier:bounded(1,99)
},['unit']);
const partyArgsSchema=toolObject({members:{type:'array',items:{...partyMemberSchema,type:['object','null']},minItems:1,maxItems:5},
  inspect:{...bounded(1,5),default:1},mode:{type:'string',enum:['arena','guild','quest','pvp'],default:'arena'},
  commander:{type:'string',maxLength:95,pattern:'^[A-Za-z0-9_-]+$',description:'Archive unit ID to place in the separate Commander slot.'},
  commanderRank:{type:'string',enum:['120','max'],description:'Commander rank, default max (includes Dream Enhancement).'},
  visionMastery:{type:'boolean',description:'Assume every Holo Vision Mastery for the selected mode is unlocked.'}},['members']);
const lookupReferenceSchema=toolObject({resource:{type:'string',enum:toolRecordTypes},id:{...toolString('Exact ID or unit slug.'),pattern:'^[a-zA-Z0-9_-]+$'}},['resource','id']);
const multiRecordSchema=toolObject({records:{type:'array',items:lookupReferenceSchema,minItems:1,maxItems:6}},['records']);
const designTools=[
  {name:'workshop_search',description:'Search Workshop units, abilities, effects, equipment, Vision Cards, espers and jobs by name or ID. Use returned IDs with workshop_get_records.',inputSchema:toolObject({
    q:toolString('Name or ID, including partial matches.',100),kind:{type:'string',enum:designLookups},
    limit:{...bounded(1,100),default:10},offset:{type:'integer',minimum:0}},['q'])},
  {name:'workshop_get_records',description:'Read up to six exact records at once. Use unit-kit for ability variants and unit-stats for raw stats/resistances. Use abilities to expand linked effects.',inputSchema:multiRecordSchema},
  {name:'workshop_preview_party',description:'Preview a party of up to five in Quest or three in PvP using Party Builder. Returns raw stat sources, Vision Card winners and excluded effects. Does not predict damage or hit chance, and does not save changes.',inputSchema:partyArgsSchema}
].map(tool=>({...tool,annotations:readAnnotations}));

function validToolArgs(value,schema) {
  if (value===null) return Array.isArray(schema.type)&&schema.type.includes('null');
  if (schema.enum) return schema.enum.includes(value);
  if (schema.type==='object'||Array.isArray(schema.type)&&schema.type.includes('object')) return !!value&&typeof value==='object'&&!Array.isArray(value)&&
    (schema.required||[]).every(key=>Object.hasOwn(value,key))&&
    Object.entries(value).every(([key,item])=>Object.hasOwn(schema.properties,key)&&validToolArgs(item,schema.properties[key]));
  if (schema.type==='array') return Array.isArray(value)&&value.length>=schema.minItems&&value.length<=schema.maxItems&&value.every(item=>validToolArgs(item,schema.items));
  if (schema.type==='integer') return Number.isSafeInteger(value)&&value>=(schema.minimum??Number.MIN_SAFE_INTEGER)&&value<=(schema.maximum??Number.MAX_SAFE_INTEGER);
  if (schema.type==='string') return typeof value==='string'&&value.length>=(schema.minLength??0)&&value.length<=(schema.maxLength??32768)&&(!schema.pattern||new RegExp(schema.pattern).test(value));
  return false;
}
async function requestRecords(args,db,base) {
  if (!validToolArgs(args,multiRecordSchema)) return apiError('Provide one to six valid record references');
  const items=await Promise.all(args.records.map(async ref=>{
    const url=new URL(apiBase+'/'+ref.resource+'/'+encodeURIComponent(ref.id),base);
    const response=await readApi(new Request(url),db);
    const data=await response.json();
    return {...ref,status:response.status,record:response.ok?data:null,error:response.ok?null:data.error};
  }));
  return json({items});
}
async function dispatchDesignTool(name,args,request,db) {
  const tool=designTools.find(t=>t.name===name);
  if (!validToolArgs(args,tool.inputSchema)) return apiError('Arguments do not match the tool schema');
  if (name==='workshop_search') return designSearch(db,new URLSearchParams({limit:'10',...args}));
  if (name==='workshop_get_records') return requestRecords(args,db,request.url);
  return reportFromPartyArgs(args,db,request.url);
}
async function reportFromPartyArgs(args,db,base) {
  if (!validToolArgs(args,partyArgsSchema)||args.members.length>(args.mode==='quest'?5:3)||!args.members[(args.inspect||1)-1]) return apiError('Choose up to five members in Quest or three in PvP, and inspect an occupied slot.');
  const url=new URL('/unit-builder',base);
  const aliases={esperStage:'esper-stage',esperResonance:'esper-resonance',subRank:'sub-rank',unitTier:'unit-tier',gear1Tier:'gear1-tier',gear2Tier:'gear2-tier',gear3Tier:'gear3-tier',card1Tier:'card1-tier',card2Tier:'card2-tier'};
  args.members.forEach((member,index)=>{
    if (!member) return;
    for (const [field,value] of Object.entries(member)) url.searchParams.set(teamKey(index+1,aliases[field]||field),value);
  });
  if(args.visionMastery)url.searchParams.set('vision-mastery','1');
  if(args.commander)url.searchParams.set('commander',args.commander);
  if(args.commanderRank)url.searchParams.set('commander-rank',args.commanderRank);
  url.searchParams.set('inspect',args.inspect||1);
  url.searchParams.set('mode',{quest:1,arena:2,guild:3,pvp:4}[args.mode||'arena']);
  return partyBuilder(url,db,true);
}

async function apiJsonArgs(request) {
  let input;
  try {input=await (await boundedWorkshopRequest(request,16000)).text();}
  catch(error){if(error?.status===413)throw error;return null;}
  try {return JSON.parse(input)} catch {return null}
}

const esperElements=row=>(esperCatalogMeta.elementById[row.id]||[]).map(code=>code===0?'Non-elemental':elements[code-1]).filter(Boolean);
const esperMaxStats=esper=>esper.variants.find(stage=>/^3-star max$/i.test(stage.label))?.stats||{};
function esperStatGrid(stats) {
  if(!esperStatOrder.some(key=>Number.isFinite(stats[key])))return '<p class="reference-archive-gap">No 3★ max-level stats recorded.</p>';
  return '<dl class="esper-max-stats">'+esperStatOrder.filter(key=>Number.isFinite(stats[key])).map(key=>
    '<div><dt>'+e(statLabels[key])+'</dt><dd>'+e(stats[key])+'</dd></div>').join('')+'</dl>';
}
function esperEvocationSection(record,skill,skills,effects,links) {
  if(!record)return '';
  const report=sourceAbilityReport(skill,skills,effects,links);
  const modifier=report?.damageModifier;
  const description=skill?.description?.trim()?skill.description:record.description;
  return '<section class="article esper-evocation-detail" id="evocation-magic"><h2>Evocation Magic</h2><h3>'+e(record.name)+'</h3>'+
    catalogAbilityDescription(skill,report,description)+
    (Number.isFinite(modifier)?profileFields([['Damage Modifier',modifier+'%']]):'')+
    (skill?.data?cardActionTargeting(skill.data,{strict:true,description}):'<p>Targeting data is not recorded.</p>')+'</section>';
}
function esperPicksSection(picks) {
  if(!picks.length)return '';
  return '<details class="article esper-board-picks" id="board-picks"><summary>General 3v3 board examples</summary>'+
    '<p>Not tailored to your unit, build, or matchup. Path cost includes prerequisites from a blank board.</p>'+
    '<ol class="esper-pick-list">'+picks.map(pick=>'<li><div><strong>'+e(pick.name)+'</strong><span class="esper-pick-cost">'+
      e(pick.sp)+' SP node'+(pick.pathSp!==pick.sp?' · '+e(pick.pathSp)+' SP from start':'')+'</span></div><p>'+e(pick.reason)+'</p></li>').join('')+
    '</ol></details>';
}
const esperEvocationFacets=[
  ['damage','Deals damage',/deals? (?:[\w-]+ ){0,8}(?:Dmg|damage)\b/i],
  ['map','Map effect',/map effects?/i],
  ['heal','Heals allies',/recovers?.{0,45}HP.{0,20}allies/i],
  ['ailment','Inflicts a status ailment',/(?:chance of inflicting|chance to inflict)/i],
  ['remove','Removes buffs or defenses',/removes?.{0,35}(?:Buffs|Boost|Protect\/Shell|Dmg Reduction)|destroys? any barrier/i],
  ['cleanse','Cleanses status ailments',/removes? status (?:ailments|effects)/i],
  ['multihit','Multi-hit damage',/\d[- ]hit|\d consecutive hits/i],
  ['ct','Changes CT',/halves CT|(?:raises|lowers|reduces|increases) CT/i],
];
const esperBoardBonusName=label=>cleanReportText(label||'').replace(/\s+(?:[+−-]\d+(?:\.\d+)?%?|\d+%?)$/,'');
const esperBoardFlatKeys={22:'def',24:'mnd',26:'spd',84:'poison-activation-rate',151:'initial-ap',
  155:'hit',156:'avd',157:'cdmg',158:'crt',159:'crta',184:'activation-time-down',191:'evocation-gauge',
  310:'unit-res',311:'area-res',312:'damage-limit',313:'evocation-level',314:'def-pen',316:'ap-consumption-down',
  329:'magic-pen',347:'healing-power',350:'reaction-block',357:'elemental-chain-res',363:'debuff-reduction',368:'unit-pen',
  369:'area-pen',372:'physical-dr-pen',373:'magic-dr-pen'};
const esperBoardPercentKeys={1:'hp-pct',2:'mp-pct',3:'ap-pct',21:'atk-pct',23:'mag-pct',27:'luk-pct',190:'ap-acquisition'};
const esperBoardCombatKeys={501:'hp-absorption',511:'human-res',517:'physical-damage',518:'magic-damage',521:'tp-damage-boost',
  528:'magic-dr',532:'physical-wide-dr'};
function esperBoardNumericFields(node){
  const [, , , ,rows,label]=node;
  return rows.flatMap(([type,calc,value])=>{
    if(!Number.isFinite(value)||!value)return [];
    const lane=esperBoardElements[type-42]??esperBoardAttacks[type-61];
    let k=lane&&[1,3].includes(calc)?esperKey(lane)+(calc===3?'-res':'-attack'):
      calc===1?esperBoardFlatKeys[type]:calc===2?esperBoardPercentKeys[type]:
      calc===3?(type===50?'all-elemental-res':esperBoardStatusRes[type]?esperKey(esperBoardStatusRes[type])+'-res':null):
      calc===30?([119,120].includes(type)?esperKey(esperBoardBonusName(label)):esperBoardCombatKeys[type]):null;
    if(!k||!esperStatOrder.includes(k))return [];
    const amount=type===184?Math.abs(value):value;
    return k==='spd'?[[k,amount],['board-agi',amount]]:[[k,amount]];
  });
}
function esperBuildStatTree(board){
  const stage=board.budgets.length,last=board.budgets[stage-1];
  if(!last)return null;
  const nodes=new Map(board.nodes.filter(([, ,aw])=>aw<=stage).map(row=>[row[0],row]));
  const adj=new Map([[0,[]],...[...nodes.keys()].map(id=>[id,[]])]);
  for(const link of board.lines){
    const edge=esperLayout.edges[link];if(!edge)continue;
    const [a,b]=edge;if(!adj.has(a)||!adj.has(b))continue;
    adj.get(a).push(b);adj.get(b).push(a);
  }
  const visited=new Set(),limits={};let cycle=false;
  function visit(id,from){
    if(visited.has(id)){cycle=true;return null;}visited.add(id);
    const node=nodes.get(id),cost=node?.[1]??0;
    const fields=node?esperBoardNumericFields(node):[];
    for(const [k,v] of fields){
      const interval=limits[k]??(limits[k]=[0,0]);
      interval[v<0?0:1]+=v;
    }
    const children=adj.get(id).filter(k=>k!==from).map(k=>visit(k,id)).filter(Boolean);
    return [cost,fields,children,id,node?.[2]??0];
  }
  const root=visit(0,-1);
  return cycle?null:{root,sp:last[1]+last[2],budgets:board.budgets.map(([,base,extra])=>base+extra),limits};
}
let cachedEsperBoardFilters;
async function esperBoardFilters() {
  if(!cachedEsperBoardFilters)cachedEsperBoardFilters=tableData('esper-boards').then(({boards})=>{
    const labels=new Map(),byId=new Map(),details=new Map(),statTrees=new Map();
    for(const [id,board] of Object.entries(boards)) {
      const tree=esperBuildStatTree(board);if(tree)statTrees.set(id,tree);
      const keys=new Set(),matching=new Map();
      for(const [node,sp,,recordId,effects,label] of board.nodes) {
        if(!node||!sp||!effects.some(([type])=>type!==313)||!label)continue;
        const name=esperBoardBonusName(label);
        const key=searchToken(name);
        if(!key)continue;
        keys.add(key);
        const recorded=matching.get(key)||new Set();
        recorded.add(cleanReportText(label)+' · '+sp+' SP');
        matching.set(key,recorded);
        if(!labels.has(key))labels.set(key,name.replace(/^Hp\b/,'HP'));
      }
      byId.set(id,keys);
      details.set(id,matching);
    }
    return {byId,details,statTrees,options:[...labels].sort((a,b)=>a[1].localeCompare(b[1],'en'))};
  });
  return cachedEsperBoardFilters;
}
function esperFilterRecord(item,boardFilters) {
  const spell=esperEvocation(item);
  return {id:item.id,name:teamName(item),statValues:esperMaxStats(item),elements:esperElements(item),
    boardRecorded:boardFilters.byId.has(item.id),statTree:boardFilters.statTrees.get(item.id)??null,
    statStages:item.variants?.map(v=>v.stats??{})??[],evocationRecorded:Boolean(spell?.name),
    evocationName:spell?.name||'',evocationFacets:esperEvocationFacets.filter(([, , pattern])=>pattern.test(spell?.description||'')).map(([key])=>key),
    boardBonuses:Object.fromEntries([...(boardFilters.details.get(item.id)||[])].map(([key,values])=>[key,[...values].slice(0,3)]))};
}
function esperPickerOption(key,label,value,options,defaultValue='',{searchable=false,inputAttr=''}={}) {
  const shown=options.find(([id])=>String(id)===String(value))?.[1]??label;
  return '<div class="esper-picker-choice" data-esper-choice><span class="esper-picker-choice-label">'+e(label)+'</span>'+
    '<input type="hidden"'+(inputAttr?' '+inputAttr:'')+(key?' name="'+e(key)+'"':'')+
    ' aria-label="'+e(label)+'" data-esper-choice-value data-selected-label="'+e(shown)+'" data-filter-default="'+e(defaultValue)+'" value="'+e(value)+'">'+
    '<details><summary aria-label="'+e(label+': '+shown)+'"><span data-esper-choice-current>'+e(shown)+'</span></summary>'+
    '<div class="esper-picker-choice-menu">'+(searchable?'<input type="search" aria-label="'+e('Search '+label.toLowerCase())+'" placeholder="Search choices" data-esper-choice-search>':'')+
    '<div class="esper-picker-choice-options" role="group" aria-label="'+e(label+' choices')+'">'+options.map(([id,text])=>
      '<button type="button" class="button client-enamel" data-esper-choice-option="'+e(id)+'" aria-pressed="'+(String(id)===String(value))+'">'+e(text)+'</button>').join('')+
    '</div>'+(searchable?'<p data-esper-choice-empty hidden>No matching choices.</p>':'')+'</div></details></div>';
}
function esperPickerOrder(order) {
  return '<fieldset class="esper-picker-order"><legend>Order</legend><div class="esper-picker-order-choices">'+
    [['','Auto','Auto'],['asc','Ascending','↑'],['desc','Descending','↓']].map(([value,label,display])=>
      '<label class="esper-picker-element-choice" title="'+e(label)+'"><input type="radio" name="order" value="'+e(value)+'" aria-label="'+e('Order: '+label)+'"'+
      (order===value?' checked':'')+'><span aria-hidden="true">'+e(display)+'</span></label>').join('')+'</div></fieldset>';
}
function esperAdvancedFilterControls({criteria,criterionJoin},{inline=false}={}) {
  const fields=[...esperStatOrder.map(key=>[key,esperStatLabel(key)]),
    ['element','Element'],['recorded-board','Has recorded board'],['recorded-evocation','Has recorded evocation']];
  const choice=(key,label,value,options,defaultValue='',searchable=false)=>inline?
    esperPickerOption(key,label,value,options,defaultValue,{searchable}):referenceSelect(key,label,value,options,defaultValue);
  const rows=criteria.map(({field,op,value},i)=>{
    const n=i+1;
    return '<div class="gear-filter-grid">'+
      choice('esper-field'+n,'Criterion '+n,field,[['','None'],...fields],'',true)+
      choice('esper-op'+n,'Criterion '+n+' operator',op,[['','Choose operator'],...esperCriterionOperators])+
      '<label>Criterion '+n+' value<input name="esper-value'+n+'" type="text" maxlength="32" placeholder="Number, element, yes or no" value="'+e(value)+'"></label></div>';
  });
  const join=choice('esper-join','Match criteria',criterionJoin,[['and','Both (AND)'],['or','Either (OR)']],'and');
  const fieldsMarkup=rows[0]+join+rows[1]+
    '<p class="gear-filter-note">Use Equals or Is not for elements and recorded availability. For availability enter Yes or No. Leave the value blank only with Not recorded.</p>';
  return inline?'<fieldset class="esper-picker-combined"><legend>Combined criteria</legend>'+fieldsMarkup+'</fieldset>':
    '<details class="esper-advanced-filters gear-filters"'+(criteria.some(row=>row.field)?' open':'')+
    '><summary>Combined criteria</summary>'+fieldsMarkup+'</details>';
}
function esperFilterControls(filters,boardFilters,{picker=false,defaultSort='spd',actions=''}={}) {
  const {q,element,stat,min,sort,order,board,evocation,statRule}=filters;
  const options=[...elements,'Non-elemental'].map(x=>[x,x]);
  const stats=esperStatOrder.map(key=>[key,esperStatLabel(key)]);
  const option=(key,label,value,options,defaultValue='',searchable=true)=>picker?
    esperPickerOption(key,label,value,options,defaultValue,{searchable}):referenceSelect(key,label,value,options,defaultValue);
  const criterionOptions=filters.criteria.flatMap(({field,op,value},i)=>[['esper-field'+(i+1),field],['esper-op'+(i+1),op],['esper-value'+(i+1),value]]);
  const activeOptions=[['stat-rule',statRule],['stat',stat],['min',min===null?'':String(min)],['sort',sort===defaultSort?'':sort],['order',order],['board',board],['evocation',evocation],
    ...criterionOptions,['esper-join',filters.criterionJoin==='or'?'or':'']]
    .filter(([,value])=>value).map(([key,value])=>({key,value}));
  const elementControls=picker?'<fieldset class="esper-picker-element" data-picker-facet-strip><legend>Element</legend><div class="esper-picker-element-choices">'+
    [['','All'],...options].map(([key,label])=>{
      const icon=key&&(key==='Non-elemental'?'element_icon_none.webp':key.toLowerCase()+'_32.webp');
      return '<label class="esper-picker-element-choice" title="'+e(label)+'"><input name="element" type="radio" value="'+e(key)+'" aria-label="'+e(key||'All elements')+'"'+(element===key?' checked':'')+'><span>'+
        (icon?'<img src="/art/'+e(icon)+'" width="25" height="25" alt="">':e(label))+'</span></label>';
    }).join('')+'</div></fieldset>':
    '<div class="esper-filters">'+rosterQuickFilters([{key:'element',value:element,options},...activeOptions],q,'/espers')+'</div>';
  const preset=picker?'<fieldset class="esper-picker-quick-stats"><legend>Quick stat filters</legend><div class="esper-picker-presets">'+
    esperQuickStatOptions.map(([key,label])=>'<label class="esper-picker-preset"><input type="checkbox" name="'+e(key)+'" value="1"'+
      (filters.quickStats.includes(key)?' checked':'')+' aria-label="'+e(label)+'" data-esper-quick-stat><span>'+e(label)+'</span></label>').join('')+
    '<button class="button client-enamel esper-picker-pair" type="button" data-esper-quick-pair aria-label="22+ Aim and 19+ AGI" aria-pressed="'+
    (filters.quickStats.length===esperQuickStatOptions.length?'true':'false')+'">22+ Aim · 19+ AGI</button></div></fieldset>':'';
  const sortControls='<div class="vc-main-controls reference-esper-controls'+(picker?' esper-picker-sort':'')+'">'+
    (!picker?'<label>Find an Esper<input name="q" type="search" maxlength="100" placeholder="Esper, evocation, or Aim 22" value="'+e(q)+'"></label>':'')+
    option('sort','Sort by',sort,[['name','Name'],...stats],defaultSort)+(picker?esperPickerOrder(order):option('order','Order',order,[['','Auto'],['asc','Ascending'],['desc','Descending']]))+
    '</div>';
  const compose=picker?'<details class="esper-stat-requirement" data-esper-requirement><summary>+ Add requirement (AND)</summary>'+
    '<div class="gear-filter-grid">'+esperPickerOption('','Stat','',[['','Choose a stat'],...stats],'',{searchable:true,inputAttr:'data-esper-requirement-stat'})+
    esperPickerOption('','Comparison','>=',[[ '>=','At least (≥)'],['>','Greater than (>)'],['=','Equals (=)'],
      ['<=','At most (≤)'],['<','Less than (<)'],['!=','Is not (≠)']],'>=',{inputAttr:'data-esper-requirement-op'})+
    '<label>Value<input data-esper-requirement-value type="text" inputmode="decimal" maxlength="12"></label>'+
    '<button type="button" class="button client-enamel" data-esper-requirement-apply>Add to stat rule</button>'+
    '</div><p data-esper-requirement-feedback role="status"></p></details>':'';
  const basis='Uses the Esper’s 3★ max-level stats plus one board route within its SP budget, not unit stats or resonance.';
  const advanced='<details class="esper-more-filters gear-filters'+(picker?' esper-picker-advanced':'')+'"'+(picker?'':' open')+'><summary>'+ (picker?'Advanced filters':'Filters') +'</summary>'+
    (picker?'<p class="gear-filter-note esper-stat-basis">'+e(basis)+'</p>':'')+'<div class="gear-filter-grid">'+
    option('stat','Minimum stat',stat,[['','Any stat'],...stats])+'<label>Minimum value<input name="min" type="number" data-stat-minimum min="0" max="999999" value="'+e(min??'')+'"'+(stat?'':' disabled')+' placeholder="Choose a stat first"></label>'+
    workshopStatRuleInput(statRule,stats,picker?'Aim is board Accuracy. Selecting a match can apply the required board nodes.':'Aim is board Accuracy. '+basis,{showFields:false,exampleRule:'AGI > 19',label:picker?'Expert stat rule':'Stat rule'})+compose+
    option('board','Board bonus',board,[['','Any board bonus'],...boardFilters.options])+
    option('evocation','Evocation effect',evocation,[['','Any evocation effect'],...esperEvocationFacets.map(([key,label])=>[key,label])])+'</div>'+
    (picker?esperAdvancedFilterControls(filters,{inline:true}):'')+'</details>';
  if(picker)return '<div class="esper-picker-toolbar">'+elementControls+preset+sortControls+advanced+'</div>';
  const catalogDetails=advanced+esperAdvancedFilterControls(filters);
  const catalogDisclosures='<div class="workshop-filter-disclosures">'+catalogDetails+'</div>';
  return sortControls+elementControls+(actions?workshopFilterDock(catalogDisclosures,actions):catalogDisclosures);
}
async function esperLibrary(url,id) {
  const {espers}=await tableData('team-rules');
  if (id) {
    const key=apiId(id);
    const esper=Object.hasOwn(espers,key)?espers[key]:null;
    if (!esper) return layout('Esper not found','<div class="canvas"><h1>Esper not found</h1><a href="/espers">Espers</a></div>','/espers',404);
    const [boards,skills,effects,links]=await Promise.all(['esper-boards','abilities','effects','mastery-links'].map(tableData));
    const board=esperBoard(boards,esper), spell=esperEvocation(esper);
    const comparison=esperCompareSnapshot(esper);
    return layout(teamName(esper),'<div class="canvas"><div class="pagebar"><a href="'+e(catalogReturnPath('espers',url))+'">All Espers</a>'+renderCatalogTry(comparison,'esper')+renderCatalogPin(comparison)+'</div>'+
      workshopHero(teamName(esper),catalogIcon('espers',esper.id))+'<section class="article esper-stats-detail"><h2>3★ Max-level stats</h2><p>Recorded base stats before board bonuses or resonance.</p>'+
      esperStatGrid(esperMaxStats(esper))+'</section>'+esperEvocationSection(spell,skills[spell?.id],skills,effects,links)+(board?'<section class="article esper-board-sandbox" aria-labelledby="esper-board-sandbox-title" data-esper-board-sandbox="'+e(esper.id)+'">'+
      '<h2 id="esper-board-sandbox-title">Ability Board Planner</h2><p>Try an SP allocation without equipping it or changing a saved formation. Board bonuses are shown separately from base stats and resonance.</p>'+
      '<div class="party-board-body" data-esper-sandbox-board><p role="status">Loading ability board...</p></div>'+
      '<div class="stat-bonus-layer" data-esper-sandbox-summary aria-live="polite"></div></section>':'')+
      esperPicksSection(esperBoardPicks(board))+renderCatalogTray('espers',false)+'</div>','/espers');
  }
  const params=url.searchParams;
  const filters=esperFilterSettings(params),{q,element,stat,sort,board:bonus,evocation,order,min}=filters;
  const boardFilters=await esperBoardFilters();
  const returnParams=catalogFilterQuery('espers',params).toString();
  const all=orderedRecords(espers);
  const matched=filterEspers(all.map(item=>esperFilterRecord(item,boardFilters)),filters);
  const matches=matched.map(({id})=>espers[id]),matchedById=new Map(matched.map(row=>[row.id,row]));
  const cards=matches.map(item=>{
    const evocation=esperEvocation(item);
    const boardMatch=bonus?[...boardFilters.details.get(item.id)?.get(bonus)||[]].slice(0,3).join(' / '):'';
    const badges=esperElements(item).map(name=>'<span class="esper-element-tag">'+(elements.includes(name)?
      '<img src="/art/'+name.toLowerCase()+'_32.webp" width="19" height="19" alt="">':'<img src="/art/element_icon_none.webp" width="19" height="19" alt="">')+e(name)+'</span>').join('');
    return '<article class="catalog-compare-row"><a class="card workshop-item esper-catalog-card" href="'+e(catalogItemPath('espers',item,returnParams))+'"><div class="esper-catalog-identity">'+
      catalogThumbnail(catalogIcon('espers',item.id))+'<div><h3>'+e(teamName(item))+'</h3>'+badges+catalogCompactStats(esperMaxStats(item),stat||sort)+'</div></div>'+esperStatGrid(esperMaxStats(item))+
      (matchedById.get(item.id)?.boardStatMatch?'<p class="gear-effect-match" data-esper-board-stat-match>'+e(matchedById.get(item.id).boardStatMatch)+'</p>':'')+
      (boardMatch?'<p class="gear-effect-match">Matching board node: '+e(boardMatch)+'</p>':'')+
      (evocation?'<div class="esper-evocation-preview" title="'+e('Evocation Magic: '+evocation.name)+'"><span aria-hidden="true">✧</span> <span class="esper-preview-label">Evocation Magic: </span>'+e(evocation.name)+'</div>':'')+
      '</a>'+renderCatalogPin(esperCompareSnapshot(item,boardMatch))+'</article>';
  }).join('');
  const filtered=Boolean(q||element||stat||bonus||evocation||sort!=='spd'||order||min!==null||filters.statRule||filters.criteria.some(row=>row.ready));
  const summary=matches.length+' '+(matches.length===1?'Esper':'Espers')+(filtered?' of '+all.length:'');
  const innateElement=item=>{const innate=esperElements(item);return innate.length===1?innate[0]:innate.length?'Multiple elements':'Unknown';};
  const visual=workshopCatalogBars('Element spread','Innate Esper element from the archive',workshopCountBy(matches,innateElement),
    matches.length,[...elements,'Non-elemental','Multiple elements','Unknown'],'','matching Espers',
    workshopCatalogSpreadsFilter('espers','/espers',params,'element',
      new Map([...elements,'Non-elemental'].map(label=>[label,label])),element))+
    workshopCatalogBars('Board and evocation coverage','Recorded board and evocation data for the full set of matching Espers',
      workshopCountBy(matched,row=>row.boardRecorded?row.evocationRecorded?'Board and evocation':'Board only':
        row.evocationRecorded?'Evocation only':'Neither recorded'),matches.length,
      ['Board and evocation','Board only','Evocation only','Neither recorded'],'','matching Espers');
  const spreadCompare=workshopCatalogSpreadCompare({facet:{label:'Element',group:innateElement},current:matches,full:all,
    caption:'Baseline: all Espers in the catalog. Counts use innate elements, not board effects.',ordered:[...elements,'Non-elemental','Multiple elements','Unknown']});
  const html=visual+spreadCompare+(cards?'<div class="grid esper-catalog-grid">'+cards+'</div>':referenceEmptyResults('/espers','No Espers match these filters.'));
  if(params.get('view')==='results')return json({summary,html,total:matches.length});
  const controls=esperFilterControls(filters,boardFilters);
  return layout('Espers','<div class="canvas esper-browser reference-catalog"><section class="listing">'+workshopReferenceHeading('/espers','Espers')+
    referenceCatalogBody('/espers',controls,html,summary,'Base stat cards exclude board bonuses and resonance. Board matches show attainable bonuses. Choose a matching Esper in a loadout picker to equip its nodes.',false,await sharedCatalogComparison('espers',url))+'</section></div>','/espers');
}
