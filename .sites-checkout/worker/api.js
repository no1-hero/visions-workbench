const apiBase = '/api/v1';
const apiTables = new Map();
const masteryArchiveOverrides=new Map();
const mcpResources = ['manifest','units','abilities','effects','mastery-abilities','dream-enhancements','equipment','vision-cards','penetration','test-unit-versions','revision','changelog','espers','jobs','search','unit-kit','unit-stats','loadout-rules','esper-board','equipment-search','vision-card-search'];
const piercingTypes = {
  314:'def', 319:'spr', 321:'slashRes', 323:'pierceRes', 325:'strikeRes', 327:'missileRes', 329:'magicRes', 368:'unitAttackRes', 369:'areaAttackRes',372:'physDmgReduction',373:'magicDmgReduction'
};
const json = (value, status = 200, headers = {}) => Response.json(value, {
  status, headers:{'cache-control':'private, no-store','x-content-type-options':'nosniff',...headers}
});
const apiError = (message, status = 400, headers) => json({error:message},status,headers);
// User-confirmed live changes layered over the separately fingerprinted Dec. 6 archive.
// Keep this small and remove entries when a later Verified export contains them.
const leonisLiveBalance = {
  date:'2026-12-08',
  provenance:'Live patch announcement and confirmed proposal values; not present in the Dec. 6 archive.'
};
function applyLeonisLiveBalance(name, table) {
  applyMontLiveBalance(name,table,leonisLiveBalance);
  const patch=(id,update)=>{
    const row=table[id];
    if(!row)return;
    update(row);
    row.liveBalance=leonisLiveBalance;
  };
  if(name==='abilities'){
    for(const id of ['SK_LW_STRN_10_M_2','SK_LW_STRN_10_EN_A_01'])patch(id,row=>{
      if(row.data.hit===50)row.data.hit=30;
      row.description=row.description.replace('with high accuracy','with high accuracy (+30 Accuracy)');
      if(id.endsWith('EN_A_01'))row.description=row.description.replace('own Area Atk Res Piercing Rate','own Area Attack Res Piercing Rate (+40)');
    });
    patch('SK_LW_STRN_10_P_2',row=>{
      row.description='Raises own Accuracy Rate (+20), Luck (+25%), AGI (+12%), Phys Dmg Reduction (12%), Magic Dmg Reduction (12%), and Dmg Reduction for Wider Attack Area (20%). At the start of battle, puts up a barrier that reduces Dmg taken by 50% (4 hits).';
    });
    for(const id of ['SK_LB_LW_STRN_10','SK_LB_LW_STRN_10_B'])patch(id,row=>{
      row.description=row.description.replace('removes all buffs, Boost, Shell and Magic Dmg Reduction by Area','removes all buffs and Boost')
        .replace('nullifies buff removal (2 times)','nullifies buff removal (1 time)');
    });
    patch('SK_LW_STRN_10_S_4',row=>{
      row.description=row.description.replace('recovers HP (L), bestows Phys/Magic Dmg Reduction (20%, removed after 3 hits) for 3 turns and raises own Magic Dmg (20%) for 4 turns','recovers 70% of own Max HP');
    });
    patch('SK_LW_STRN_10_S_4_KO',row=>{
      row.effectIds.target=row.effectIds.target.filter(id=>!['BUFF_LW_STRN_10_S_4_CUT','BUFF_LW_STRN_10_S_4_KO_MD'].includes(id));
    });
  }else if(name==='effects'){
    patch('BUFF_LW_STRN_10_P_2',({data})=>{
      for(const [i,value] of [[1,20],[2,25],[4,12],[5,12],[6,20],[7,20]])data['val'+i]=data['val'+i+'1']=value;
    });
    patch('BUFF_LB_LW_STRN_10_S2',({data})=>{data.val1=data.val11=1;});
    patch('BUFF_LB_LW_STRN_10_T1',({data})=>{
      if(data.type1===142&&data.type2===106&&data.type3===533)for(const key of ['type2','calc2','type3','calc3'])delete data[key];
    });
    patch('BUFF_LW_STRN_10_EN_A_01_S',({data})=>{data.val1=data.val11=40;});
  }
  return table;
}
// Workshop-only playtest. Never modify the shared Pugilist support or archive blobs.
const queenPlaytestSupport = 'SK_WORKSHOP_PRS5_QUNT_PHANTOM_SPIRIT';
const queenPlaytestSupportBase = 'SK_LW_BEA_P_2';
const queenPlaytestSupportName = 'Phantom Thieves’ Spirit';
function applyQueenWorkshopPlaytest(name, table) {
  const supportEffect = 'BUFF_WORKSHOP_PRS5_QUNT_PHANTOM_SPIRIT';
  const masteryEffect = 'BUFF_WORKSHOP_PRS5_QUNT_MAGIC_PIERCE';
  const provenance = 'Workshop playtest for Queen (TEST); not a live game update.';
  if(name==='units'){
    const unit=table.UN_PRS5_P_QUNT;
    if(unit?.resolvedAbilityIds?.[queenPlaytestSupportBase]===queenPlaytestSupportBase)
      unit.resolvedAbilityIds[queenPlaytestSupportBase]=queenPlaytestSupport;
  }else if(name==='abilities'){
    const base=table[queenPlaytestSupportBase], mastery=table.SK_MA_PRS5_QUNT;
    if(base) table[queenPlaytestSupport]={...base,id:queenPlaytestSupport,name:queenPlaytestSupportName,
      description:'Raises own Max HP (+12%), ATK (+24%), MAG (+24%), and Strike Attack Res Piercing Rate (+40).',
      effectIds:{self:[supportEffect],target:[]},workshopPlaytest:provenance};
    if(mastery) table[mastery.id]={...mastery,
      description:mastery.description+' / own Magic Attack Res Piercing Rate +20. Upgrades Warrior’s Spirit to '+queenPlaytestSupportName+'.',
      effectIds:{...mastery.effectIds,self:[...mastery.effectIds.self,masteryEffect]},
      data:{...mastery.data,replace:[...(mastery.data.replace||[]),{skill_base:queenPlaytestSupportBase,skill_after:queenPlaytestSupport}]},
      workshopPlaytest:provenance};
  }else if(name==='effects'){
    const base=table.BUFF_LW_BEA_P_2;
    if(base) table[supportEffect]={...base,id:supportEffect,name:queenPlaytestSupportName,
      data:{...base.data,type3:23,calc3:2,val3:0,val31:24,type4:325,calc4:1,val4:0,val41:40},workshopPlaytest:provenance};
    table[masteryEffect]={id:masteryEffect,name:'Queen (TEST) Master Ability',description:'',
      data:{timing:0,chktgt:0,chktiming:0,type1:329,calc1:1,val1:20,val11:20},conditions:null,workshopPlaytest:provenance};
  }
  return table;
}
const tableData = name => {
  if (!apiTables.has(name)) {
    const load = (async () => {
      const bytes = Uint8Array.from(atob(apiBlobs[name]), c => c.charCodeAt(0));
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      const table=JSON.parse(await new Response(stream).text());
      if(name==='abilities'&&table.SK_MA_PRS5_QUNT)
        masteryArchiveOverrides.set('SK_MA_PRS5_QUNT',structuredClone(table.SK_MA_PRS5_QUNT));
      return applyDec12Patch(name,applyQueenWorkshopPlaytest(name,applyLeonisLiveBalance(name,applyApprovedBsuStats(name,table))));
    })();
    apiTables.set(name,load);
    load.catch(() => apiTables.delete(name));
  }
  return apiTables.get(name);
};
const apiId = id => id?.toUpperCase().replaceAll('-','_');
const apiFields = {
  espers:['id','name','variants','source','note'],
  jobs:['id','name','equipmentCategoryIds','source'],
  'esper-board':['id','name','source','budgets','nodes','edges'],
  'unit-kit':['unit','abilities','mastery','dream','unitStatsPath','equipmentCategoryIds','resolutionFlags','note'],
  'unit-stats':['unitId','kind','tier','source','raw','groups','unmapped','fieldMappingReference','signatureWeapon','note'],
  'loadout-rules':['source','modeIds','slotCount','effectRule','effectTypeLabels','subEffects','subRawStatRatios','notCalculated'],
  'party-preview':['kind','mode','inspectedSlot','inspectedUnit','members','rawStats','equipmentWinners','partyBonuses','effects','warnings','source','note','notCalculated','builderPath'],
  units:['archive','id' ,'name','description','statSource','statsByTier','jobs','elementIds','rarityId','cost','abilityIds','masteryAbilityIds','dreamEnhancements','customGroup','relation','workshop'],
  abilities:['id','name','description','damageModifier','effectIds','data','effects','liveBalance'],
  effects:['id','name','description','data','conditions','liveBalance'],
  'mastery-abilities':['unitId','abilityIds','abilities','latest','comparison','evidence'],
  'dream-enhancements':['unitId','id','statsByTier','abilityIds','abilities','data'],
  equipment:['id','name','description','data','abilityIds'],
  'vision-cards':['id','name','description','data','abilityIds'],
  penetration:['unitId','effectIds','rank','totals','contributions','recognizedEffectTypes','method','hitScope','warnings','unrecognizedEffectTypes','excludedEffectIds'],
  'test-unit-versions':['id','name','profileId','customGroup','characterId','animationId','source','statsByTier','abilityIds'],
  revision:['apiVersion','snapshot','workshopVersion','workshopRevision','latestChangeAt','loadoutSha256'],
  changelog:['id','slug','action','recordedAt','version','category','description']
};
const descriptions = {
  'esper-board':'Exact Esper board nodes, path connections, awakening gates and max SP by stage.',
  'equipment-search':'Find gear by recorded stat, exact or partial effect name, and equipment metadata.',
  'vision-card-search':'Find cards by cost, stored stats, party or bestowed effects and their matching restrictions.',
  espers:'Max-level Esper stats by awakening stage, from the verified export.',
  jobs:'Job names where available and their raw equipment-category eligibility.',
  'unit-kit':'Linked ability variants, Master Abilities, Dream Enhancement and equipment category IDs for an exact unit.',
  'unit-stats':'Highest listed raw export stats and mapped resistances, not final client values.',
  'loadout-rules':'Source-specific loadout model rules and explicit sub Vision Card ratios.',
  search:'Search for exact IDs across the Workshop data by name or ID.',
  'party-preview':'Preview the same raw stat and card-layer calculations as the Party Builder without writing changes.',
  'records':'Fetch one to six exact records in one request, returning a status for each reference.',
  units:'Playable units and their raw server stat tiers. Workshop annotations are included from the current unit page.',
  abilities:'Abilities referenced by the units, equipment, and Vision Cards in this snapshot. Detail includes linked self and target effects.',
  effects:'Server effect records linked directly to the indexed abilities.',
  'mastery-abilities':'Master Abilities linked by the unit table’s mstskl field.',
  'dream-enhancements':'Dream stat tiers and abilities joined through the unit’s extra-star skill set.',
  equipment:'Artifact records, including available stat variants and linked ability IDs.',
  'vision-cards':'Vision Card stat tiers, self and party ability references, and source condition identifiers.',
  penetration:'Report penetration sources by recipient and activation. With unitId, effectIds and hitScope=unit or area, only compatible standing self grants can be subtotaled; this is not a complete hit forecast.',
  'test-unit-versions':'Current profiles in the Custom Units section, including separately keyed server variants. The source export does not contain a historical test-version series.',
  revision:'Fixed source export fingerprint and the current public Workshop version. workshopRevision is the public version number without the dot; latestChangeAt is the published release date, not an overlay timestamp.',
  changelog:'Curated public Workshop release notes. Private unit-page activity is excluded.'
};
const collectionResources = ['units','abilities','effects','equipment','vision-cards','test-unit-versions','changelog','espers','jobs'];
const detailResources = ['units','abilities','effects','mastery-abilities','dream-enhancements','equipment','vision-cards','test-unit-versions','espers','jobs','unit-kit','unit-stats','esper-board'];
const apiParam = (name, description, type = 'string', where = 'query') => ({name,in:where,required:where === 'path',description,schema:{type}});
const pagingParams = [
  apiParam('q','Case-insensitive search on record ID, name or change action.'),
  {...apiParam('offset','Zero-based row offset.','integer'),schema:{type:'integer',minimum:0,default:0}},
  {...apiParam('limit','Rows per response.','integer'),schema:{type:'integer',minimum:1,maximum:100,default:25}}
];
function apiManifest() {
  const refs = Object.fromEntries(Object.entries(apiFields).map(([key,fields]) => [
    key, {type:'object',properties:Object.fromEntries(fields.map(field => [field,key==='test-unit-versions'&&field==='source'?{type:'string'}:fieldShape(field)]))}
  ]));
  const paths = {};
  const summary = {type:'object',required:['id','name'],properties:{id:{type:'string'},name:{type:'string'},description:{type:'string'}}};
  const collectionSchema = item=>({type:'object',required:['items','total','offset','limit','nextOffset'],
    properties:{items:{type:'array',items:item},total:{type:'integer'},offset:{type:'integer'},limit:{type:'integer'},nextOffset:{type:['integer','null']}}});
  const operation = (key, params, schema) => ({
    operationId:key, description:descriptions[key.split('-list')[0]] || descriptions[key.split('-get')[0]],
    parameters:params, responses:{
      200:{description:'Read-only response',content:{'application/json':{schema}}},
      400:{description:'Invalid query'}, 401:{description:'Authentication required'}, 403:{description:'Access denied'}, 404:{description:'Record unavailable'}, 413:{description:'Request body exceeds the size limit'}
    }
  });
  for (const key of collectionResources) {
    const item = ['units','test-unit-versions','changelog'].includes(key) ? {'$ref':'#/components/schemas/'+key} : summary;
    paths[apiBase+'/'+key] = {get:operation(key+'-list',pagingParams,collectionSchema(item))};
  }
  for (const key of detailResources) {
    paths[apiBase+'/'+key+'/{id}'] = {get:operation(key+'-get',[apiParam('id','Exact server iname or unit page slug.','string','path')],{'$ref':'#/components/schemas/'+key})};
  }
  paths[apiBase+'/penetration'] = {get:operation('penetration',[
    apiParam('unitId','Optional unit ID to find candidate effects when no explicit effects are selected.'),
    apiParam('effectIds','Comma-separated exact effect IDs for the unit.'),
    {...apiParam('hitScope','Unit or Area of the chosen hit; these lanes never combine.'),schema:{type:'string',enum:['unit','area']}},
    {...apiParam('rank','Read minimum or maximum stored value.'),schema:{type:'string',enum:['min','max'],default:'max'}}
  ],{'$ref':'#/components/schemas/penetration'})};
  paths[apiBase+'/search'] = {get:operation('search',[{...pagingParams[0],required:true},
    {...apiParam('kind','Limit to one collection.'),schema:{type:'string',enum:designLookups}},...pagingParams.slice(1)],
    {type:'object',properties:{items:{type:'array',items:{type:'object',properties:{resource:{type:'string'},id:{type:'string'},name:{type:'string'},description:{type:'string'},path:{type:'string'}}}},
      total:{type:'integer'},offset:{type:'integer'},limit:{type:'integer'},nextOffset:{type:['integer','null']}}})};
  paths[apiBase+'/loadout-rules'] = {get:operation('loadout-rules',[],{'$ref':'#/components/schemas/loadout-rules'})};
  for (const [key,schema,result] of [['party-preview',partyArgsSchema,{'$ref':'#/components/schemas/party-preview'}],['records',multiRecordSchema,{type:'object',properties:{items:{type:'array',items:{type:'object',properties:{resource:{type:'string'},id:{type:'string'},status:{type:'integer'},record:{type:['object','null']},error:{type:['string','null']}}}}}}]]) {
    paths[apiBase+'/'+key] = {post:{...operation(key,[],result),requestBody:{required:true,content:{'application/json':{schema}}}}};
  }
  paths[apiBase+'/equipment-search'] = {get:operation('equipment-search',[...pagingParams,
    apiParam('category','weapon, armor, accessory, or tmr'),apiParam('subtype','Equipment type, such as Spear or Clothing'),
    apiParam('rarity','Recorded rarity ID'),apiParam('upgrade','Recorded + grade'),apiParam('stat','Server stat key, e.g. spd for AGI'),
    apiParam('min','Minimum recorded stat value'),apiParam('effect','Filter by a sourced effect name'),apiParam('scope','direct, conditional, limited, or active'),
    apiParam('sort','name, subtype, rarity, upgrade or stat key'),apiParam('order','asc or desc')],collectionSchema({type:'object',additionalProperties:true}))};
  paths[apiBase+'/vision-card-search'] = {get:operation('vision-card-search',[...pagingParams,
    apiParam('cost','Exact card cost'),apiParam('stat','Source stat key'),apiParam('min','Minimum recorded stat value'),
    apiParam('effect','Effect name'),apiParam('scope','party, bestowed or active'),
    apiParam('element','Element restriction ID'),apiParam('job','Exact job ID'),apiParam('mainOnly','1 for main-job-only restrictions'),
    apiParam('mode','Mode-specific bonus ID'),apiParam('mastery','yes or no'),apiParam('rarity','Recorded rarity ID'),
    apiParam('sort','name, cost, namedTargets, rarity or stat key'),apiParam('order','asc or desc')],collectionSchema({type:'object',additionalProperties:true}))};
  paths[apiBase+'/revision'] = {get:operation('revision',[],{'$ref':'#/components/schemas/revision'})};
  paths[apiBase+'/manifest'] = {get:{operationId:'manifest',description:'This OpenAPI manifest.',responses:{200:{description:'OpenAPI 3.1 document',content:{'application/json':{schema:{type:'object'}}}}}}};
  return {openapi:'3.1.0',info:{title:'Visions Workshop read-only API',version:apiVersion,
    description:'These endpoints expose the public, read-only Workshop catalog and curated release notes. The Sites-verified owner can use separate protected MCP tools for notes and overlay backups. Collection results for units omit stat tiers and profile descriptions; use the detail endpoint. For model clients, start with search, then use records or unit-kit and unit-stats. Export stat keys are preserved; null is not zero.'},
    'x-mcp-endpoint':'/mcp',
    'x-mcp-tools':['workshop_read','workshop_search','workshop_get_records','workshop_preview_party'],
    'x-owner-mcp-tools':['workshop_balance_notes','workshop_export_overlays','workshop_current_work'],
    'x-stat-keys': {hp:'HP',mp:'TP',ap:'AP',atk:'ATK',def:'DEF',mag:'MAG',mnd:'SPR',dex:'DEX',spd:'AGI',luk:'LUCK',mov:'Move',jmp:'Jump',dmax:'Damage cap'},
    paths,components:{schemas:refs}};
}
function fieldShape(field) {
  if (['tier','mode','inspectedSlot','slotCount','cost','rarityId','workshopRevision'].includes(field)) return {type:['integer','null']};
  if (['abilityIds','masteryAbilityIds','excludedEffectIds','warnings','notCalculated','resolutionFlags'].includes(field)) return {type:'array',items:{type:'string'}};
  if (field==='damageModifier') return {type:['number','null'],description:'Max-level base damage modifier percent; null for non-damage or unreported records.'};
  if (['budgets','nodes','edges','effects','abilities','jobs','statsByTier','contributions','variants','groups','mastery','members','rawStats','partyBonuses'].includes(field)) return {type:'array',items:{type:'object'}};
  if (['elementIds','unrecognizedEffectTypes','equipmentCategoryIds'].includes(field)) return {type:'array',items:{type:'integer'}};
  if (['data','conditions','dreamEnhancements','workshop','snapshot','totals','recognizedEffectTypes','effectIds','source','raw','unmapped','unit','dream','latest','comparison','evidence','modeIds','effectTypeLabels','subEffects','subRawStatRatios','inspectedUnit','equipmentWinners','signatureWeapon','archive'].includes(field)) {
    if (field === 'effectIds') return {oneOf:[{type:'array',items:{type:'string'}},{type:'object',properties:{self:{type:'array',items:{type:'string'}},target:{type:'array',items:{type:'string'}}}}]};
    return {type:['object','null'],additionalProperties:true};
  }
  if (field === 'id') return {type:['string','integer']};
  return {type:['string','null']};
}
function pageResults(items, params) {
  const q = (params.get('q') || '').toLowerCase().slice(0,100);
  const filtered = q ? items.filter(row => [row.id,row.slug,row.name,row.action,...(row.action==='released'?[row.version,row.category,row.description]:[])].join(' ').toLowerCase().includes(q)) : items;
  const offset = Math.min(filtered.length,Math.max(0,Number.parseInt(params.get('offset'),10) || 0));
  const limit = Math.max(1,Math.min(100,Number.parseInt(params.get('limit'),10) || 25));
  return json({items:filtered.slice(offset,offset+limit),total:filtered.length,offset,limit,
    nextOffset:offset+limit<filtered.length ? offset+limit : null});
}
function unitResult(raw, page) {
  const slug = page.slug;
  return {...raw,archive:raw?{name:raw.name,jobs:raw.jobs,abilityIds:raw.abilityIds,sourceSha256:apiSource.sourceSha256}:null,id:raw?.id || slug,name:page.title,statsByTier:raw?.statsByTier || [],
    jobs:(raw?.jobs || []).map(job=>({...job,name:customJobNames[job.id]||job.name})),abilityIds:[...new Set((raw?.abilityIds || []).map(id=>raw.resolvedAbilityIds?.[id]).filter(Boolean))],masteryAbilityIds:raw?.masteryAbilityIds || [],
    dreamEnhancements:raw?.dreamEnhancements || null,customGroup:groupFor(page) || null,relation:relationFor(page) || null,
    // D1 updated_at also changes on private balance-note edits. Keep the legacy
    // public field but never disclose that private write chronology.
    workshop:{slug,category:page.category,summary:page.summary,updatedAt:null}};
}
async function apiUnit(db,id) {
  const slug = id.toLowerCase().replaceAll('_','-');
  const page = await getUnit(db,slug);
  return page ? unitResult((await tableData('units'))[apiId(slug)],page) : null;
}
async function listApiUnits(db) {
  const [data,[{results:edits},{results:hidden}]] = await Promise.all([tableData('units'),db.batch([
    db.prepare("SELECT * FROM pages WHERE kind = 'unit'"),
    db.prepare('SELECT slug FROM hidden_catalog_units')
  ])]);
  const removed = new Set(hidden.map(row => row.slug));
  const rows = new Map(roster.filter(page => !removed.has(page.slug)).map(page => [page.slug,page]));
  for (const edit of edits) rows.set(edit.slug,edit);
  return [...rows.values()].map(page=>unitResult(data[apiId(page.slug)],page));
}
const testVersion = unit => ({id:unit.id,name:unit.name,profileId:unit.workshop.slug,customGroup:unit.customGroup,
  characterId:unit.characterId || null,animationId:unit.animationId || null,source:'current-server-export',
  statsByTier:unit.statsByTier,abilityIds:unit.abilityIds});
// Amount provenance and source activation are separate: a patched ability can
// still point to an unchanged archive amount. Neither is a loadout total.
function penetrationProvenance(record){
  if(record?.workshopPlaytest)return {layer:'test',date:null};
  if(record?.liveBalance)return {layer:'confirmed-overlay',date:record.liveBalance.date??null};
  return {layer:'archive',date:apiSource.exportDate??null};
}
function penetrationSourceContext(ability,buff,scope,sourceKind,equippedSupport,gates){
  const b=buff?.data??{}, attack=abilityDamageModifier(ability.data)!=null;
  const cast=[0,1,7,8].includes(ability.data.type);
  const phase=cast?(attack&&b.timing===1?'before-damage':attack&&b.timing===2?'after-damage':'cast'):
    sourceKind==='reincarnation'?'unlock':scope==='permanent'?(equippedSupport?'equipped-support':'standing'):'conditional';
  let mode=null;
  if(b.conds?.includes(25)&&sourceKind==='mastery'){
    const text=ability.description??'', quest=/\bQuests? only:/i.test(text),
      pvp=/\b(?:Guild Battles?|Guild Wars?|Duels?|Arena)\b[^:\n,.]*\bonly:/i.test(text),mixed=quest&&pvp;
    const paired=Object.hasOwn(masteryMixedModes,ability.id);
    const archiveScope=mixed&&paired?(masteryMixedModes[ability.id].includes(buff.id)?'pvp-only':'quest-only'):
      mixed?'unclassified':quest?'quest-only':pvp?'pvp-only':'unclassified';
    const applied=[1,2,3].filter(mode=>masteryModeEligibility(ability,buff.id,mode));
    mode={archiveScope,workshopScope:applied.length===3?'all-workshop-modes':
      applied.length===1&&applied[0]===1?'quest-only':'needs-confirmation'};
  }
  return {phase,sourceKind,durationTurns:Number.isSafeInteger(b.turn)&&b.turn>0&&b.turn<100?b.turn:null,
    ...(mode?{mode}:{}),abilityProvenance:penetrationProvenance(ability),
    ...(phase==='conditional'&&!gates.length&&!mode?{verification:'needs-confirmation'}:{})};
}
async function penetration(db, params) {
  const rank = params.get('rank') || 'max';
  if (!['min','max'].includes(rank)) return apiError('rank must be min or max');
  const hitScope=params.get('hitScope');
  if(hitScope&&!['unit','area'].includes(hitScope))return apiError('hitScope must be unit or area');
  const id = params.get('unitId');
  const unit = id ? await apiUnit(db,id) : null;
  if (id && !unit) return apiError('Unit not found',404);
  const explicit = params.has('effectIds');
  if (!explicit && !unit) return apiError('Provide unitId to find candidates or effectIds to calculate a subtotal');
  const effects = await tableData('effects');
  let ids = [...new Set((params.get('effectIds') || '').split(',').map(value=>value.trim().toUpperCase()).filter(Boolean))];
  if (explicit && (!ids.length || ids.length>60)) return apiError('Provide 1–60 effectIds');
  const contexts = {};
  if (unit) {
    const [abilities,links]=await Promise.all([tableData('abilities'),tableData('mastery-links')]);
    const mastery=unit.resolvedAbilityIds?.[unit.masteryAbilityIds.at(-1)];
    const dreams=(unit.dreamEnhancements?.abilityIds??[]).map(id=>unit.resolvedAbilityIds[id]).filter(Boolean);
    const inherent=[mastery,...dreams].filter(Boolean);
    for (const abilityId of new Set([...unit.abilityIds,...inherent])) {
      const ability = abilities[abilityId];
      if (!ability) continue;
      for (const [recipient, linked] of Object.entries(ability.effectIds)) for (const effectId of linked) {
        const buff = effects[effectId]?.data || {};
        const type = ability.data.type;
        const effectiveRecipient=ability.data.target===0?'self':recipient;
        const gates=inherent.includes(abilityId)?masteryGate(ability,effectId,effects[effectId],null,links):[];
        const conditional=type===2||buff.conds?.length||buff.turn>0||buff.continues?.length||buff.chktiming||buff.chktgt||gates.length;
        const scope=[0,1].includes(type)?'cast-only':conditional?'conditional':'permanent';
        const equippedSupport=type===3&&ability.data.slot===3&&!inherent.includes(abilityId);
        const sourceKind=abilityId===mastery?'mastery':dreams.includes(abilityId)?'dream':
          abilityId.startsWith('SK_UES_')?'reincarnation':equippedSupport?'support':type===2?'reaction':'ability';
        (contexts[effectId] ||= []).push({abilityId,ability:abilityNames[abilityId]||ability.name,recipient:effectiveRecipient,scope,gates,equippedSupport,
          ...penetrationSourceContext(ability,effects[effectId],scope,sourceKind,equippedSupport,gates)});
      }
    }
    if (!explicit) ids = Object.keys(contexts);
  }
  const missing = ids.filter(id => !Object.hasOwn(effects,id));
  if (explicit && missing.length) return apiError('Unknown effectIds: '+missing.join(', '),404);
  const totals = {}, sourcesByStat=new Map();
  const contributions = [];
  const ignored = new Set();
  for (const id of ids) {
    const raw = effects[id]?.data || {};
    for (const key of Object.keys(raw).filter(key=>/^type\d+$/.test(key))) {
      const code = raw[key];
      const index = key.slice(4);
      const stat = Object.hasOwn(piercingTypes,code) ? piercingTypes[code] : null;
      if (!stat) { ignored.add(code); continue; }
      const amount = raw['val'+index+(rank === 'max' ? '1' : '')] ?? raw['val'+index] ?? 0;
      if (raw['calc'+index] !== 1 || typeof amount !== 'number') { ignored.add(code); continue; }
      const sources=contexts[id]??[];
      const hitLane=stat==='unitAttackRes'?'unit':stat==='areaAttackRes'?'area':null;
      const eligibility=!unit?'Unit not selected':amount<=0?'Reduction, not a grant':
        hitLane&&hitLane!==hitScope?(hitScope?'Other hit scope':'Choose Unit or Area'):
        !sources.some(c=>c.recipient==='self')?'Not a documented self grant':
        !sources.some(c=>c.recipient==='self'&&c.scope==='permanent'&&!c.equippedSupport)
          ?'Requires a cast, condition, or equipped support':'Standing self grant';
      const item={id,contexts:sources,effectType:code,stat,amount,hitLane,eligibility,condition:effects[id].conditions||null,
        amountProvenance:penetrationProvenance(effects[id]),rank,
        operation:amount>0?'grant':amount<0?'reduce-piercing':'no-change'};
      contributions.push(item);
      if(explicit&&unit&&hitScope&&eligibility==='Standing self grant'){
        if(!sourcesByStat.has(stat))sourcesByStat.set(stat,[]);
        sourcesByStat.get(stat).push(item);
      }
    }
  }
  const warnings=[];
  for(const [stat,rows] of sourcesByStat){
    if(rows.length===1)totals[stat]=rows[0].amount;
    else{
      warnings.push('Multiple standing sources for '+stat+'; stacking is not inferred.');
      for(const row of rows)row.eligibility='Multiple sources; stacking not established';
    }
  }
  if(!explicit||!unit||!hitScope)warnings.push('No subtotal without a unit, selected records, and a Unit or Area hit.');
  const used = new Set(contributions.map(row=>row.id));
  return json({unitId:unit?.id||null,effectIds:explicit?ids:[...used],rank,hitScope,totals:Object.keys(totals).length?totals:null,
    contributions,warnings,recognizedEffectTypes:piercingTypes,unrecognizedEffectTypes:[...ignored].sort((a,b)=>a-b),
    excludedEffectIds:explicit?ids.filter(id=>!used.has(id)):[],
    method:explicit&&unit&&hitScope?'selected-standing-self-subtotal':'unstacked-candidates'});
}
function publicReleaseEvents() {
  return workshopReleaseDays.flatMap(([day,groups])=>groups.flatMap(([category,entries],groupIndex)=>
    entries.map(([version,description],entryIndex)=>({
      id:[day,groupIndex+1,entryIndex+1].join(':'),
      slug:version?version.toLowerCase().replaceAll('.','-'):'workshop-launch',
      action:'released',recordedAt:day,version:version||null,category,description
    }))));
}
async function readApi(request,db) {
  const url = new URL(request.url);
  const [resource,rawId,...extra] = url.pathname.slice(apiBase.length+1).split('/');
  if (['party-preview','records'].includes(resource)&&!rawId&&!extra.length) {
    if (request.method!=='POST') return apiError('Use POST with the JSON input described in the manifest',405,{allow:'POST'});
    let args;
    try {args=await apiJsonArgs(request);} catch(error) {
      if(error?.status===413)return apiError('Workshop JSON request too large',413);
      throw error;
    }
    return resource==='records'?requestRecords(args,db,request.url):reportFromPartyArgs(args,db,request.url);
  }
  if (request.method !== 'GET') return apiError('Use GET for this endpoint',405,{allow:'GET'});
  let id;
  try {id=rawId?decodeURIComponent(rawId):'';} catch {return apiError('Invalid record identifier');}
  if (id&&!/^[a-z0-9_-]{1,120}$/i.test(id)) return apiError('Invalid record identifier');
  if (extra.length || !mcpResources.includes(resource) || (id && !detailResources.includes(resource))) return apiError('Endpoint not found',404);
  if (!id && !collectionResources.includes(resource) && detailResources.includes(resource)) return apiError('A unit ID is required');
  if (resource === 'manifest') return json(apiManifest());
  if (resource === 'search') return designSearch(db,url.searchParams);
  if (['equipment-search','vision-card-search'].includes(resource)) {
    const index=resource==='equipment-search'?await equipmentIndex():(await cardIndex()).records;
    const matches=gearFind(Object.values(index),gearParams(url.searchParams));
    const paging=new URLSearchParams(url.searchParams);
    paging.delete('q');
    return pageResults(matches,paging);
  }
  if (resource === 'loadout-rules') return designRules();
  if (resource === 'unit-kit') return designUnitKit(db,id);
  if (resource === 'esper-board') {
    const [data,rules]=await Promise.all([tableData('esper-boards'),tableData('team-rules')]);
    const esper=Object.hasOwn(rules.espers,apiId(id))?rules.espers[apiId(id)]:null;
    const board=esper&&esperBoard(data,esper);
    if(!board)return apiError('Esper board not found',404);
    if(url.searchParams.has('stage')||url.searchParams.has('nodes')){
      const stage=Number(url.searchParams.get('stage')), raw=url.searchParams.get('nodes')??'';
      if(!Number.isInteger(stage)||!board.budgets[stage-1]||raw.length>400||raw&&!/^[1-9]\d*(?:,[1-9]\d*)*$/.test(raw))
        return apiError('Invalid Esper board preview',400);
      const plan=calculateBoard(board,raw?raw.split(',').map(Number):[],stage);
      return json({...plan,totals:plan.totals.map(row=>({...row,displayValue:boardEffectValue(row.type,row.calc,row.value)}))});
    }
    return json(board);
  }
  if (resource === 'unit-stats') {
    const unit=await apiUnit(db,id);
    if (!unit) return apiError('Unit not found',404);
    const {report,defaultWeapon,signature}=await statLoadoutData(unit,new URLSearchParams(),{autoEquip:Boolean(unit.customGroup)});
    return json({...extractUnitStats(unit),signatureWeapon:defaultWeapon?{id:defaultWeapon.id,name:statSlotName(defaultWeapon),match:signature.match,
      stats:defaultWeapon.data.status.at(-1),effects:report.effects,rawStatsWithWeapon:report.rawStats}:null});
  }
  if (['espers','jobs'].includes(resource)) {
    if (id) return designRecord(resource,id);
    const items=Object.values(await designCatalog(resource,db)).map(({id,name})=>({id,name}));
    return pageResults(items,url.searchParams);
  }
  if (resource === 'revision') {
    return json({apiVersion,snapshot:apiSource,workshopVersion:workshopReleaseVersion,
      workshopRevision:Number(workshopReleaseVersion.replaceAll('.','')),latestChangeAt:workshopReleaseDays[0]?.[0]??null,
      loadoutSha256:(await tableData('team-rules')).sha256, ...(activeDec12Patch()?{serverNoteOverlay:{date:dec12Patch.date,basis:dec12Patch.basis,counts:dec12Patch.counts}}:{})});
  }
  if (resource === 'changelog') return pageResults(publicReleaseEvents(),url.searchParams);
  if (resource === 'penetration') return penetration(db,url.searchParams);
  if (['units','test-unit-versions','mastery-abilities','dream-enhancements'].includes(resource)) {
    if (!id) {
      const units = await listApiUnits(db);
      const items = resource === 'units' ? units : units.filter(unit=>unit.customGroup).map(testVersion);
      // Keep collection responses concise. Exact-unit lookups include raw stat tiers.
      if (resource === 'units') return pageResults(items.map(({statsByTier,description,archive,...unit})=>unit),url.searchParams);
      return pageResults(items,url.searchParams);
    }
    const unit = await apiUnit(db,id);
    if (!unit) return apiError('Unit not found',404);
    if (resource === 'units') return json(unit);
    if (resource === 'test-unit-versions') return unit.customGroup ? json(testVersion(unit)) : apiError('Custom unit version not found',404);
    const abilities = await tableData('abilities');
    if (resource === 'mastery-abilities') {
      const [effects,links]=await Promise.all([tableData('effects'),tableData('mastery-links')]);
      const latest=storedMastery(unit,abilities,effects,links,id=>abilityNames[id]||abilities[id]?.name||null);
      return json({unitId:unit.id,abilityIds:unit.masteryAbilityIds,abilities:unit.masteryAbilityIds.map(key=>abilities[key]),latest,
        comparison:masteryRankComparison(unit,abilities,effects,links),evidence:masteryReportEvidence(unit),...(unit.workshopServerPatch?{serverNoteOverlay:unit.workshopServerPatch}:{})});
    }
    if (!unit.dreamEnhancements) return apiError('No Dream Enhancement data for this unit',404);
    return json({unitId:unit.id,...unit.dreamEnhancements,abilities:unit.dreamEnhancements.abilityIds.map(key=>abilities[key])});
  }
  if (id&&['vision-cards','equipment'].includes(resource)) return designRecord(resource,id);
  const table = await tableData(resource);
  if (!id) {
    const items = Object.values(table).map(({id,name,description})=>({id,name,description}));
    return pageResults(items,url.searchParams);
  }
  const key = apiId(id);
  if (!Object.hasOwn(table,key)) return apiError('Record not found',404);
  const item = table[key];
  if (resource !== 'abilities') return json(item);
  const effects = await tableData('effects');
  return json(apiAbility(item,effects));
}
const writeNotesTool = {
  name:'workshop_balance_notes',
  description:'Read or save the balance notes on an existing Workshop unit page. For a save, first read the current note and pass it verbatim as expectedNotes. A save changes the Workshop overlay only.',
  annotations:{readOnlyHint:false,destructiveHint:true,idempotentHint:true,openWorldHint:false},
  inputSchema:{type:'object',required:['slug'],additionalProperties:false,dependentRequired:{notes:['expectedNotes'],expectedNotes:['notes']},properties:{
    slug:{type:'string',pattern:'^[a-z0-9-]+$',maxLength:100,description:'Exact Workshop unit page slug.'},
    notes:{type:'string',maxLength:20000,description:'Replacement note. Omit to read.'},
    expectedNotes:{type:'string',maxLength:20000,description:'Exact note returned by the read, including whitespace.'}
  }}
};

const exportTool = {
  name:'workshop_export_overlays',
  description:'Export private Workshop page overlays or hidden baseline slugs as backup JSON. Start each section without an offset. For subsequent pages pass nextOffset and the same revision. Restart if the revision changes.',
  annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false},
  inputSchema:{type:'object',required:['section'],additionalProperties:false,properties:{
    section:{type:'string',enum:['pages','hidden']},offset:{type:'integer',minimum:0},revision:{type:'integer',minimum:0}
  }}
};

async function exportOverlays(db,{section,offset=0,revision}) {
  if (!['pages','hidden'].includes(section) || !Number.isSafeInteger(offset) || offset < 0 ||
      (offset > 0 && revision === undefined) || (revision !== undefined && (!Number.isSafeInteger(revision) || revision < 0))) {
    return apiError('Specify an export section and, when continuing, its offset and revision');
  }
  const size = section === 'pages' ? 1 : 100;
  const sql = section === 'pages' ? 'SELECT * FROM pages WHERE kind = \'unit\' ORDER BY slug' : 'SELECT slug FROM hidden_catalog_units ORDER BY slug';
  const [{results:[metadata]},{results}] = await db.batch([
    db.prepare('SELECT COALESCE(MAX(id),0) AS revision FROM unit_change_log'),
    db.prepare(sql+' LIMIT ? OFFSET ?').bind(size+1,offset)
  ]);
  if (revision !== undefined && revision !== metadata.revision) return apiError('Workshop data changed. Restart the export.',409);
  return json({format:'visions-workshop-overlays-v1',source:apiSource,section,revision:metadata.revision,items:results.slice(0,size),
    nextOffset:results.length > size ? offset+size : null});
}

async function balanceNotes(db, args) {
  const {slug,notes,expectedNotes} = args;
  const saving = Object.hasOwn(args,'notes');
  if (typeof slug !== 'string' || !/^[a-z0-9-]{1,100}$/.test(slug) ||
      saving !== Object.hasOwn(args,'expectedNotes') ||
      (saving && [notes,expectedNotes].some(value=>typeof value !== 'string' || value.length > 20000))) {
    return apiError('Provide an exact page slug and, for saves, both notes and expectedNotes');
  }
  const page = await getUnit(db,slug);
  if (!page) return apiError('Unit page not found',404);
  const current = page.details ?? '';
  if (!saving) return json({slug,notes:current});
  if (current === notes) return json({slug,notes,changed:false});
  if (current !== expectedNotes) return apiError('Balance notes changed. Read the current notes and reconcile before saving.',409);

  const baseline = catalog.get(slug);
  // Only a visible baseline with the expected note can acquire a new overlay.
  // For an existing overlay, the conflict clause compares and changes only notes.
  const result = await db.prepare(`
    INSERT INTO pages (slug, kind, title, category, summary, body, details)
    SELECT ?, 'unit', ?, ?, ?, ?, ?
    WHERE EXISTS (SELECT 1 FROM pages WHERE slug = ? AND kind = 'unit')
       OR (? = 1 AND NOT EXISTS (SELECT 1 FROM hidden_catalog_units WHERE slug = ?))
    ON CONFLICT(slug) DO UPDATE SET details = excluded.details, updated_at = CURRENT_TIMESTAMP
    WHERE pages.kind = 'unit' AND COALESCE(pages.details, '') = ?
  `).bind(slug,page.title,page.category ?? '',page.summary ?? '',page.body ?? '',notes,slug,
    Number(Boolean(baseline) && (baseline.details ?? '') === expectedNotes),slug,expectedNotes).run();
  if (!result.meta.changes) return apiError('Unit page or balance notes changed. Read again before saving.',409);
  return json({slug,notes,changed:true});
}

// These identity headers are injected by Sites dispatch, not supplied by the app.
function isWorkshopOwner(request,env) {
  const email=request.headers.get('oai-authenticated-user-email')?.toLowerCase();
  return Boolean(env.WORKSHOP_OWNER_EMAIL && email === env.WORKSHOP_OWNER_EMAIL.toLowerCase());
}

async function handleMcp(request,env) {
  const db = env.DB;
  if (request.method !== 'POST') return apiError('MCP requires POST',405,{allow:'POST'});
  let rpc;
  let body;
  try {
    body=await (await boundedWorkshopRequest(request,64000)).text();
  } catch(error) {
    if(error?.status===413)return apiError('MCP request too large',413);
    return json({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}},400);
  }
  try {rpc=JSON.parse(body);} catch {return json({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}},400);}
  const send = result => json({jsonrpc:'2.0',id:rpc?.id ?? null,result});
  const fail = (code,message) => json({jsonrpc:'2.0',id:rpc?.id ?? null,error:{code,message}});
  if (typeof rpc?.method!=='string'||rpc.jsonrpc!=='2.0'||Array.isArray(rpc)) return fail(-32600,'Invalid Request');
  const toolResult = async response => {
    const result = await response.json();
    return send({content:[{type:'text',text:JSON.stringify(result)}],structuredContent:result,isError:!response.ok});
  };
  const tools = [{
    name:'workshop_read',description:'Read current Visions Workshop data. Use manifest to discover parameters and record formats. Results never change the site.',
    annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false},
    inputSchema:{type:'object',required:['resource'],additionalProperties:false,properties:{
      resource:{type:'string',enum:mcpResources},id:{type:'string',description:'Exact record ID or unit page slug.'},
      q:{type:'string'},kind:{type:'string',enum:designLookups},category:{type:'string'},subtype:{type:'string'},rarity:{type:'string'},upgrade:{type:'string'},stat:{type:'string'},min:{type:'number'},cost:{type:'integer'},mastery:{type:'string'},element:{type:'integer'},job:{type:'string'},mainOnly:{type:'integer'},mode:{type:'integer'},effect:{type:'string'},scope:{type:'string'},sort:{type:'string'},order:{type:'string',enum:['asc','desc']},limit:{type:'integer',minimum:1,maximum:100},offset:{type:'integer',minimum:0},
      unitId:{type:'string'},effectIds:{type:'string'},hitScope:{type:'string',enum:['unit','area']},rank:{type:'string',enum:['min','max']}
    }}
  }];
  if (rpc?.method === 'server/discover') return send({supportedVersions:['2026-07-28'],capabilities:{tools:{}}});
  if (rpc?.method === 'initialize') return send({protocolVersion:['2025-11-25','2025-06-18','2025-03-26'].includes(rpc.params?.protocolVersion)?rpc.params.protocolVersion:'2025-06-18',capabilities:{tools:{}},serverInfo:{name:'Visions Workshop',version:apiVersion}});
  if (['notifications/initialized','notifications/cancelled'].includes(rpc?.method)) return new Response(null,{status:202});
  if (rpc?.method === 'ping') return send({});
  if (rpc?.method === 'tools/list') return send({tools:[...tools,...designTools,...(isWorkshopOwner(request,env)?[writeNotesTool,exportTool,currentWorkTool]:[])]});
  if (rpc?.method !== 'tools/call') return fail(-32601,'Method not found');
  const args = rpc.params?.arguments ?? {};
  if (typeof args!=='object'||args===null||Array.isArray(args)) return fail(-32602,'Arguments must be an object');
  if (designTools.some(tool=>tool.name===rpc.params?.name)) return toolResult(await dispatchDesignTool(rpc.params.name,args,request,db));
  if ([writeNotesTool.name,exportTool.name,currentWorkTool.name].includes(rpc.params?.name)) {
    if (!isWorkshopOwner(request,env)) {
      return toolResult(apiError('This tool requires the Workshop owner account',403));
    }
    if(rpc.params.name===currentWorkTool.name)return toolResult(await updateCurrentWork(db,args));
    return toolResult(await (rpc.params.name === exportTool.name ? exportOverlays(db,args) : balanceNotes(db,args)));
  }
  if (rpc.params?.name !== 'workshop_read' || !mcpResources.includes(args.resource)) return fail(-32602,'Unknown tool or resource');
  if (args.id!==undefined&&!/^[a-zA-Z0-9_-]{1,120}$/.test(args.id)) return fail(-32602,'Invalid record identifier');
  const url = new URL(apiBase+'/'+args.resource+(args.id ? '/'+encodeURIComponent(args.id) : ''),request.url);
  for (const key of ['q','kind','limit','offset','unitId','effectIds','hitScope','rank','category','subtype','rarity','upgrade','stat','min','effect','scope','sort','order','cost','mastery','element','job','mainOnly','mode']) {
    if (typeof args[key] === 'string' || Number.isSafeInteger(args[key])) url.searchParams.set(key,String(args[key]));
  }
  if ((collectionResources.includes(args.resource)||['equipment-search','vision-card-search'].includes(args.resource)) && !args.id && !url.searchParams.has('limit')) url.searchParams.set('limit','10');
  return toolResult(await readApi(new Request(url),db));
}
