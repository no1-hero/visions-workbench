// The builder separates raw stats from flat/percent/effect layers. No hidden combat assumptions.
const teamEffectLabels = {
  ...dreamEffectNames, 21:'ATK', 23:'MAG', 24:'SPR', 25:'DEX', 27:'Luck',
  155:'Accuracy Rate', 356:'Type Chain Resistance', 312:'Damage Limit', 316:'AP Consumption Reduction', 347:'Healing Power',
  42:'Fire Attack', 43:'Ice Attack', 44:'Wind Attack', 45:'Earth Attack', 46:'Lightning Attack', 47:'Water Attack', 49:'Dark Attack',
  61:'Slash Attack', 62:'Pierce Attack', 63:'Strike Attack', 64:'Missile Attack', 65:'Magic Attack',
  369:'Area Attack Res Piercing Rate', 183:'Attack Ability Activation Time', 184:'Non-Attack Ability Activation Time',
  319:'SPR Piercing Rate', 323:'Pierce Attack Res Piercing Rate', 325:'Strike Attack Res Piercing Rate', 329:'Magic Attack Res Piercing Rate', 372:'Physical Dmg Reduction Piercing Rate', 373:'Magic Dmg Reduction Piercing Rate',
  28:'Move', 190:'Acquired AP', 191:'Evocation Gauge Boost', 200:'Debuff Resistance', 202:'ATK Debuff Res', 278:'All Elemental Res Debuff Res', 363:'Debuff Weakening', 48:'Light Attack', 50:'All Elemental Attack'
};
const teamEffectPercent = new Set([190,517,518,527,528,532,533]);
const teamStatKeys = ['hp','mp','ap','atk','mag','def','mnd','spd','dex','luk','hit','avd','crt','crta','mov','jmp'];
const teamFields = ['unit','gear1','gear2','gear3','esper','card1','card2'];
const uniquePartyGroups={gear3:['gear3'],esper:['esper'],card1:['card1','card2'],card2:['card1','card2']};
const uniquePartyLabel={gear3:'TMR',esper:'Esper',card1:'Vision Card',card2:'Vision Card'};
// Workshop policy for ordinary gear: only an explicit archive cap of 1 can move.
// TMR, Esper and VC copy rules are separate from Artifact.cap.
const isOrdinaryPartyGear=field=>field==='gear1'||field==='gear2';
const isSinglePartyEquipment=(field,item)=>isOrdinaryPartyGear(field)&&item?.data?.cap===1;
const partyCardSlot=field=>field==='card1'?'Main Card':'Sub Card';

const teamNames = {unit:'Unit',gear1:'Equipment 1',gear2:'Equipment 2',gear3:'TMR',esper:'Esper',card1:'Main Vision Card',card2:'Sub Vision Card'};
const teamTypes = {unit:'units',gear1:'equipment',gear2:'equipment',gear3:'equipment',esper:'espers',card1:'cards',card2:'cards'};
const partySlotNumbers=[1,2,3,4,5];
const activePartySlots=mode=>mode===1?5:3;
const teamKey = (slot,key)=>slot === 1 ? key : 'p'+slot+'-'+key;
const teamName = record=>record?.id === 'AF_LW_SPE_STRN_10' ? "Lion’s Fang" : record ? recordName(record) : '';
const defaultEsperResonance=10;
const validEsperResonance=rank=>Number.isInteger(rank)&&rank>=1&&rank<=defaultEsperResonance;

const partySupportFields=['support1','support2'];
const partyCombatLabels={subjob:'Subjob',reaction:'Reaction'};
const partyCombatFields=Object.keys(partyCombatLabels);
function partyCombatChoices(unit,skills){
  const subjob=(unit?.jobs||[]).filter(job=>job.id&&job.name).map(({id,name})=>({id,name}));
  const custom=customKitSource[unit?.workshop?.slug]||{};
  const reactions=new Map();
  for(const original of unit?.archive?.abilityIds||unit?.abilityIds||[]){
    const id=unit.resolvedAbilityIds?.[original]||original;
    const record=skills[id]||skills[original];
    if(record?.data?.type!==2||record.data.slot!==4)continue;
    const name=abilityNames[id]||custom[id]?.name||abilityNames[original]||custom[original]?.name||
      [record.name,skills[original]?.name].find(value=>value&&value!==id&&value!==original);
    if(name)reactions.set(id,{id,name,maxLevel:record.data.cap||null});
  }
  return {subjob,reaction:[...reactions.values()].sort((a,b)=>a.name.localeCompare(b.name,'en'))};
}
function partySupportInfo(record,effects,links){
  const description=record.description||'';
  const rows=Object.entries(record.effectIds??{}).flatMap(([scope,ids])=>ids.flatMap(id=>{
    const effect=effects[id];
    return sourceEffectFields(effect).flatMap(row=>{
      const reported=recordSpellEffect(row,id,links);
      if(!reported)return [];
      const condition=Boolean(row.conditions.length||row.tags.length||effect?.data?.chktgt||
        effect?.data?.continues?.length||Number.isFinite(effect?.data?.rate)&&effect.data.rate>0&&effect.data.rate<100);
      const qualifier=reported.scope||(scope==='self'?'Self':scope==='target'?'Target':'');
      return [reported.text+[qualifier,condition?'Conditional':''].filter(Boolean).map(note=>' · '+note).join('')];
    });
  }));
  return {description,effects:[...new Set(rows)]};
}
function partySupportChoices(unit,skills) {
  if(!unit)return [];
  const custom=customKitSource[unit.workshop?.slug]||{};
  const options=new Map();
  const label=(record,id)=>sterneDisplay.supportNames?.[id]||abilityNames[id]||custom[id]?.name||
    (record?.name!==id?record?.name:'');
  for(const [order,original] of (unit.archive?.abilityIds||unit.abilityIds||[]).entries()){
    const id=unit.resolvedAbilityIds?.[original]||original;
    const record=skills[id],base=skills[original];
    if(record?.data.type!==3||record.data.slot!==3)continue;
    const name=label(record,id)||label(base,original);
    if(name&&!options.has(id)){
      const group=({2:0,3:1,1:2})[unit.abilityJobIndices?.[original]]??3;
      options.set(id,{id,name,maxLevel:record.data.cap||null,pickerOrder:group*10000+order});
    }
  }
  return [...options.values()].sort((a,b)=>a.name.localeCompare(b.name,'en'));
}

function partyMainJobDefaults(unit,skills) {
  const choices=new Map(partySupportChoices(unit,skills).map(row=>[row.id,row]));
  const main=(unit.archive?.abilityIds||unit.abilityIds||[]).flatMap((original,order)=>{
    if(unit.abilityJobIndices?.[original]!==1)return [];
    const row=choices.get(unit.resolvedAbilityIds?.[original]||original);
    if(!row)return [];
    const standard=/_P_([12])(?:_[A-Z0-9]+)?$/.exec(original);
    return [{row,order,rank:standard?Number(standard[1]):3}];
  }).sort((a,b)=>a.rank-b.rank||a.order-b.order);
  return [...new Map(main.map(({row})=>[row.id,row])).values()].slice(0,2);
}

function partyMainCombatDefaults(unit,skills){
  const choices=partyCombatChoices(unit,skills);
  const subjob=choices.subjob.find(row=>row.id===unit.jobs?.[0]?.id)||null;
  const reactions=new Map(choices.reaction.map(row=>[row.id,row]));
  const main=(unit.archive?.abilityIds||unit.abilityIds||[]).flatMap(original=>{
    if(unit.abilityJobIndices?.[original]!==1)return [];
    const reaction=reactions.get(unit.resolvedAbilityIds?.[original]||original);
    return reaction?[{reaction,primary:/_R_1(?:_[A-Z0-9]+)?$/.test(original)}]:[];
  });
  return {subjob,reaction:(main.find(row=>row.primary)||main[0])?.reaction||null};
}

const reincarnationKeys=['hp','mp','ap','atk','mag','hit','avd','dex','crt','crta','luk'];
function reincarnationProfile(unit,requested){
  const tier=unit?.dreamEnhancements?.statsByTier?.at(-1)||{};
  const cap=Object.fromEntries(reincarnationKeys.flatMap(key=>Number.isSafeInteger(tier[key])&&tier[key]>0?[[key,tier[key]]]:[]));
  if(!Object.keys(cap).length)return {cap,values:{},mode:'',invalid:!!requested&&requested!=='off'};
  if(!requested||requested==='max')return {cap,values:cap,mode:'max'};
  if(requested==='off')return {cap,values:{},mode:'off'};
  if(!/^[a-z]+:\d+(?:,[a-z]+:\d+)*$/.test(requested)||requested.length>160)return {cap,values:{},mode:'',invalid:true};
  const values={};
  for(const field of requested.split(',')){
    const [key,count]=field.split(':'),n=Number(count);
    if(!Object.hasOwn(cap,key)||Object.hasOwn(values,key)||!Number.isSafeInteger(n)||n>cap[key])return {cap,values:{},mode:'',invalid:true};
    values[key]=n;
  }
  const mode=reincarnationKeys.filter(key=>Object.hasOwn(values,key)).map(key=>key+':'+values[key]).join(',');
  return {cap,values,mode};
}
function reincarnationControls(member){
  const {cap,values,mode,invalid}=member.reincarnation;
  if(!Object.keys(cap).length)return '';
  return '<details class="party-reincarnation"><summary>Reincarnation <small>'+e(mode==='max'?'Max':mode&&mode!=='off'?'Custom':'Not applied')+
    '</small></summary><p>Uses the unit’s recorded maximum by default. Enter your own bonuses to use a custom roll. Blank stats are not added.</p>'+
    '<div class="party-growth-actions"><button type="button" class="button client-enamel" data-reincarnation-mode="max">Use max</button>'+
    '<button type="button" class="button client-enamel" data-reincarnation-mode="off">Clear bonuses</button></div>'+
    (invalid?'<p role="alert">Reincarnation values must be within this unit’s track caps.</p>':'')+
    '<div class="party-growth-fields">'+Object.entries(cap).map(([key,max])=>'<label>'+e(statLabels[key]||key)+
      ' <input type="number" inputmode="numeric" min="0" max="'+max+'" step="1" placeholder="—" data-reincarnation-stat="'+key+
      '" value="'+e(values[key]??'')+'"><small>Max '+e(max.toLocaleString('en-US'))+'</small></label>').join('')+'</div></details>';
}

const teamEscape = v=>e(v ?? '—');
const teamRaw = (item,params,field)=> {
  const tiers = item?.data?.status || item?.statsByTier || [];
  const wanted = Number(params.get(field+'-tier'));
  const selected=Number.isInteger(wanted) && wanted > 0 && wanted <= tiers.length ? wanted-1 : tiers.length-1;
  const profile=selected===tiers.length-1&&/(?:^|-)gear[123]$/.test(field)?equipmentTypeFor(item,params.get(field+'-type')):null;
  return profile?.stats||tiers[selected]||{};
};
// Player-observed equipment values are local to this build and do not edit the archive.
const partyRollFields=['gear1','gear2','gear3'];
const gearFitsSlot=(item,field)=>Boolean(item)&&Boolean(item.data.trust)===(field==='gear3');
const partyRollKeys=new Set(teamStatKeys.filter(key=>key!=='mov'&&key!=='jmp'));
function parsePartyRoll(text){
  if(typeof text!=='string'||text.length>260||!(/^[A-Za-z0-9_]{1,95}:[a-z]+=-?\d{1,5}(?:,[a-z]+=-?\d{1,5})*$/.test(text)))return null;
  const [id,fields]=text.split(':'),stats={};
  for(const field of fields.split(',')){
    const [key,value]=field.split('=');
    if(!partyRollKeys.has(key)||Object.hasOwn(stats,key))return null;
    stats[key]=Number(value);
  }
  return {id,stats};
}
function partyRollState(member,key){
  const slot=teamKey(member.number,key);
  // Older shared builds still carry exact observations for non-TMR gear.
  // Save them as before, but the only manual editor now lives with Truststones.
  const saved=member.rolls[key]||'';
  return '<input type="hidden" name="'+slot+'-observed" data-observed-gear="'+slot+'" data-observed-id="'+
    e(parsePartyRoll(saved)?.id||'')+'" value="'+e(saved.split(':').at(-1))+'">';
}
function teamTable(headers,rows,label,cells,rowLabel) {
  return '<div class="team-table workshop-table" role="region" aria-label="'+e(label)+'" tabindex="0"><table><thead><tr>'+headers.map(text=>'<th scope="col">'+e(text)+'</th>').join('')+'</tr></thead><tbody>'+
    rows.map(([first,...rest])=>'<tr><th scope="row"'+(rowLabel?' aria-label="'+e(first)+'"':'')+'>'+(rowLabel?rowLabel(first):teamEscape(first))+'</th>'+rest.map((v,i)=>'<td>'+(cells?.(v,i+1)??teamEscape(v))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
// Modern job-group Vision Card IDs encode their supported groups. The
// archive's expanded main-job list can omit legacy jobs in those groups.
const rarityCardJobGroups={
  VLC_R_SR_GRP_1:['SWA','BSW','AXE','LAN'],
  VLC_R_SR_GRP_2:['SWB','BOW','GUN'],
  VLC_R_SR_GRP_3:['FIS','DAG','NIN','KAT'],
  VLC_R_SR_GRP_4:['SWC','RDA','RDB','MAC','GLO','BOK']
};
function cardConditionGroups(condition) {
  if(!condition?.mainjobs?.length||!condition.iname?.startsWith('VLC_'))return [];
  if(Object.hasOwn(rarityCardJobGroups,condition.iname))return rarityCardJobGroups[condition.iname];
  const suffix={1:'Q',2:'D',3:'G'}[condition.scope];
  let codes=condition.iname.replace(/^VLC_(?:GL_)?/,'');
  if(suffix&&codes.endsWith(suffix))codes=codes.slice(0,-1);
  const parts=codes.split('_');
  return parts.every(code=>Object.hasOwn(workshopJobGroups.labels,code))?parts:[];
}
// These elemental Paladin records differ in spell element, not job identity.
const elementalPaladinJobIds=new Set(['JB_LW_PLD',...[
  'FIRE','ICE','WIND','SOIL','THUN','WATER','SHINE','DARK'
].map(element=>'JB_LW_PLD_'+element)]);
const sameConditionJob=(required,actual,forVisionCard=false)=>required===actual||
  !forVisionCard&&elementalPaladinJobIds.has(required)&&elementalPaladinJobIds.has(actual);
function teamCondition(condition, unit, rules, mode, forVisionCard=false) {
  if (!condition) return true;
  if (!unit) return null;
  const supported = new Set(['iname','units','elem','jobs','mainjobs','scope','births']);
  if (Object.keys(condition).some(key=>!supported.has(key))) return null;
  if (condition.scope && condition.scope !== mode) return false;
  if (condition.units && !condition.units.includes(unit.id)) return false;
  if (condition.elem && !condition.elem.some(x=>unit.elementIds.includes(x))) return false;
  if (condition.mainjobs && !condition.mainjobs.some(job=>sameConditionJob(job,unit.jobs[0]?.id,forVisionCard))) {
    const allowed=forVisionCard?cardConditionGroups(condition):[];
    const actual=workshopJobGroups.byJob[unit.jobs[0]?.id]||[];
    if(!actual.some(code=>allowed.includes(code)))return false;
  }
  if (condition.jobs && !condition.jobs.some(job=>unit.jobs.some(x=>sameConditionJob(job,x.id,forVisionCard)))) return false;
  const birth = rules.unitMeta[unit.id]?.[0];
  if (condition.births && birth == null) return null;
  return !condition.births || condition.births.includes(birth);
}
const partyModeName=mode=>({1:'Quest',2:'Arena',3:'Guild War',4:'Guild War / Arena'}[mode]||'Selected mode');
function teamEffectLabel(type,calc) {
  if(calc===1&&type>=331&&type<=345&&type%2===1)return ['Fire','Ice','Wind','Earth','Lightning','Water','Light','Dark'][(type-331)/2]+' Res Piercing Rate';
  if(calc===1&&typeof gearNativeStatusOperation==='function'){const operation=gearNativeStatusOperation(type,calc);if(operation)return operation;}
  if(calc===3&&typeof permanentAilments!=='undefined'&&permanentAilments[type])return permanentAilments[type][1]+' Res';
  if(type===50&&calc===3)return 'All Elemental Res';
  const label=teamEffectLabels[type];
  return calc===3 && label && [42,43,44,45,46,47,48,49,61,62,63,64,65].includes(type) ? label.replace(/ Attack$/,' Res') : label;
}
function teamEffectString(type,calc,value) {
  if (value == null) return '—';
  return (value > 0 ? '+' : '')+String(value)+(calc === 2 || calc === 3 && [42,43,44,45,46,47,48,49,50,61,62,63,64,65].includes(type) || teamEffectPercent.has(type) ? '%' : '');
}
function teamEffectKey(row) { return row.type+'|'+row.calc+'|'+(row.value < 0 ? 'negative' : 'positive'); }
function teamWinners(entries) {
  const winners = new Map();
  for (const row of entries.filter(r=>!r.note)) {
    const k = row.layer+'|'+teamEffectKey(row);
    const best = winners.get(k);
    if (best && Math.abs(row.value) <= Math.abs(best.value)) row.note = 'Duplicate · '+best.source+' counts';
    else {
      if (best) best.note = 'Duplicate · '+row.source+' counts';
      winners.set(k,row);
    }
  }
  return [...winners.values()];
}
// The archive explicitly marks Elder-eligible cards with an awakening item.
const elderCardEligible=card=>Boolean(card?.data?.ex_awake_item_id&&!card?.data?.mastery_id);
const visionMasteryEnabled=params=>!params.has('vision-mastery')||params.get('vision-mastery')==='1';
const elderAwokenEnabled=params=>params.get('elder-awoken')!=='0';
const elderOnCard=(card,params,legacyRank)=>elderCardEligible(card)&&elderAwokenEnabled(params)&&
  (params.get('elder-awoken')==='1'||legacyRank!=='standard');
const inlineMainJobArt=job=>{
  const file=job?.id&&Object.hasOwn(nativeMainJobArt,job.id)?nativeMainJobArt[job.id]:'';
  return file?'/art/'+file:'';
};
const partyUnitPortrait=unit=>{
  const slug=unit?.workshop?.slug||unit?.id?.toLowerCase().replaceAll('_','-');
  const art=slug&&rosterPortraitFor({slug});
  return art?'/art/'+art:'';
};
// Round a fractional slot contribution upward, regardless of the stat it affects.
const roundStatUp=(numerator,denominator=1)=>Math.ceil(numerator/denominator);
// A card may repeat its static element restriction in its permanent buff.
function staticElementCardEffect(definition,buff,type,calc,value){
  const element=masteryAudienceElement(buff);
  if(!element||definition?.elem?.length!==1||definition.elem[0]!==element||
    buff?.data?.turns||buff?.data?.scnt||buff?.data?.ecnt)return false;
  const rows=sourceEffectFields(buff).filter(row=>row.type===type&&row.calc===calc&&row.value===value);
  return rows.length>0&&rows.every(row=>!row.linkedId&&!row.tags.length&&!row.turns);
}
// Use one resolver across Formation totals, pickers, and item details.
// The archive omits an explicit SPR Pen row. Its paired DEF Pen and all
// recorded attack-type piercing rows agree on the curve. For the other
// scanned standing-stat omissions use the archive's untyped default curve.
const subCardStandingFallback=new Set([28,191,200,202]);
function cardSubValue(type,calc,value,rules,elder,wearer=false,byType=null){
  const lookup=key=>byType?byType.get(key):rules.subBuff.find(row=>row.buff===key);
  const partyAgi=!wearer&&type===26&&calc===2;
  const fallback=type===26&&calc===2||calc===1&&subCardStandingFallback.has(type);
  const factorData=lookup(type)??(type===319&&calc===1?lookup(314):null)??
    (fallback?rules.subBuff.find(row=>row.id===0&&row.buff==null):null);
  const field=wearer?(elder?'ex_self_ratios':'self_ratios'):(elder?'ex_card_ratios':'card_ratios');
  const factor=factorData?.[field]?.at(-1);
  if(!Number.isFinite(value)||!Number.isFinite(factor))return null;
  return partyAgi?value*factor/1000:roundStatUp(value*factor,1000);
}
function cardPartySubValue(type,calc,value,rules,elder,byType=null){
  return cardSubValue(type,calc,value,rules,elder,false,byType);
}
function subCardPreviewValue(row,rules,elder,wearer){
  if(!Number.isFinite(row.value))return null;
  // Linked actions are not standing stats. Never pass their encoded counters
  // through a passive multiplier. Fixed numeric triggered effects do scale.
  return cardSubValue(row.effectType,row.calculation,row.value,rules,elder,wearer);
}
// Vision Abilities are granted to the wearer. At max card level both VC slots
// can grant the action; sub-slot stat scaling does not scale the action itself.
function pickerCardGrantedActions(item,wearer,rules,battleModes){
  if(!wearer)return [];
  return item.effects.flatMap(row=>{
    if(row.scope?.[0]!=='active'||!row.verifiedGrant)return [];
    const condition=row.conditionId?rules.cardConditions[row.conditionId]:null;
    if(row.conditionId&&!condition)return [];
    const modes=battleModes.filter(mode=>teamCondition(condition,wearer,rules,mode)===true);
    return modes.length?[{id:row.abilityId,name:row.name,modes:modes.length<battleModes.length?modes.map(partyModeName):[]}]:[];
  });
}
function pickerMatchEffectPayload(rows,format){
  const matches=rows.map(format);
  return {matchEffects:matches.slice(0,2),extraEffectMatches:Math.max(0,matches.length-2),
    ...(matches.length>2?{allMatchEffects:matches}:{})};
}
function pickerCardPersonalPreview(item,record,{field,slot,params,rules,units,wearer,battleModes,grantedActions}){
  const sub=field==='card2',elder=sub&&elderOnCard(record,params,params.get(teamKey(slot,'sub-rank')));
  const matches=new Set(item.matchEffects.map(vcDisplayKey));
  const grants=new Map(grantedActions.map(action=>[action.id,action]));
  return item.effects.filter(row=>row.scope?.[0]!=='party'&&(!sub||!row.mainCardOnly)).map(row=>{
    const condition=row.conditionId?rules.cardConditions[row.conditionId]:null;
    const active=row.scope?.[0]==='active';
    const eligible=wearer?battleModes.filter(mode=>!row.conditionId||condition?teamCondition(condition,wearer,rules,mode,true)===true:false):[];
    const grant=grants.get(row.abilityId);
    const status=active?(grant?'Available to this unit':!row.verifiedGrant?'Wearer grant not verified':wearer?'Not available to this unit in this mode':''):
      wearer&&!eligible.length?(row.conditionId&&!condition?'Wearer eligibility not verified':'Not active for this unit in this mode'):'';
    let value=row.value,note='';
    if(!active&&sub&&Number.isFinite(value)){
      value=subCardPreviewValue(row,rules,elder,true);
      if(value===null)note='Sub wearer value not recorded';
    }
    return vcMechanicRow(row,rules.cardConditions,units,{value,note,status,muted:Boolean(status&&!grant&&wearer),
      featured:matches.has(vcDisplayKey(row))||Boolean(grant)});
  });
}
function pickerCardPartyPreview(item,record,{field,slot,params,rules,units,members,formationSlots,battleModes,fit,search}){
  const sub=field==='card2',elder=sub&&elderOnCard(record,params,params.get(teamKey(slot,'sub-rank')));
  const key=row=>[row.conditionId,row.effectType,row.calculation,row.name,row.value,row.trigger].join('|');
  const matches=new Set(item.matchEffects.map(key));
  const effectNarrow=item.matchEffects.length>0&&(!search.scope||search.scope==='party');
  const narrow=effectNarrow;
  const matching=row=>!narrow||matches.has(key(row));
  const coveredByMode=battleModes.map(()=>new Set());
  const rows=item.effects.filter(row=>row.scope?.[0]==='party').map(row=>{
    const numeric=Number.isFinite(row.value),conditional=Boolean(row.trigger);
    const value=sub&&numeric?subCardPreviewValue(row,rules,elder,false):row.value;
    const scopedValue=numeric&&value!==null&&value!==0&&!conditional&&(!row.conditionId||rules.cardConditions[row.conditionId]);
    const canCount=Boolean(teamEffectLabels[row.effectType])&&scopedValue;
    const canShowRecipients=(canCount||row.archiveDisplayOnly&&scopedValue);
    const condition=rules.cardConditions[row.conditionId];
    const recipients=members.map((unit,i)=>{
      const eligible=canShowRecipients?battleModes.flatMap((mode,j)=>{
        // A mode switch evaluates the active roster, not a union of two mode-only effects.
        if(teamCondition(condition,unit,rules,mode,true)!==true)return [];
        if(canCount&&matching(row))coveredByMode[j].add(i);
        return [mode];
      }):[];
      return eligible.length?teamName(unit)+(eligible.length===battleModes.length?'':' ('+eligible.map(partyModeName).join(' / ')+')'):'';
    }).filter(Boolean);
    const restrictions=row.conditionId?describeCardRestriction(row,condition,units):conditional?'In battle · conditional':'All allies';
    const line=cardEffectDisplay({...row,value});
    return {...vcMechanicRow(row,rules.cardConditions,units,{value}),line,restrictions,recipients,activeInMode:!row.mode||battleModes.includes(row.mode),modeLabel:row.mode?partyModeName(row.mode):'',featured:matches.has(key(row)),broad:canCount&&vcBroadPartyBonus(row),
      ...(sub&&numeric&&value===null?{note:'Sub value not recorded'}:{})};
  });
  rows.sort((a,b)=>Number(b.featured)-Number(a.featured)||
    (fit==='team'?b.recipients.length-a.recipients.length:fit==='general'?Number(b.broad)-Number(a.broad):0));
  const recipients=members.flatMap((unit,i)=>coveredByMode.every(mode=>mode.has(i))?
    [{slot:formationSlots[i],name:teamName(unit),art:partyUnitPortrait(unit)}]:[]);
  return {rows,recipients,coverage:recipients.length,broad:rows.filter(row=>row.broad&&(!narrow||row.featured)).length};
}
function teamConditionalEffectSummary(row,skills,effects){
  return [...new Set(sourceEffectFields(effects[row.buff])
    .filter(field=>field.type===row.type&&field.calc===row.calc&&field.linkedId)
    .map(field=>playerTriggeredEffect(field,skills,effects)).filter(Boolean))].join(' · ')||null;
}
function teamCardRows(party, recipient, rules, mode, effects={},skills={},recommendations=false) {
  const byType = new Map(rules.subBuff.filter(x=>x.buff != null).map(x=>[x.buff,x]));
  const all = [];
  for (const member of party) {
    if (!member.items.unit) continue;
    for (const [field,layer] of [['card1','Main VC'],['card2','Sub VC']]) {
      const card = member.items[field];
      if (!card) continue;
      const source = 'Unit '+member.number+' · '+teamName(card);
      const candidates = new Map();
      for (const [conditionId,rows] of rules.cards[card.id] || []) {
        const definition=rules.cardConditions[conditionId];
        const allowed = conditionId && !definition ? null : teamCondition(definition,recipient,rules,mode,true);
        const consolidations = new Map();
        for (const [type,calc,value,conditional,buff] of rows) {
          if (value === 0 && !conditional) continue;
          const row = {type,calc,value,layer,source,buff,...(recommendations?{cardId:card.id}:{})};
          const manEater=recommendations&&isCoverageManEater(effects[buff],type,calc,value,definition);
          if(recommendations&&!manEater&&!formationJob25Standing(effects[buff],type,calc,value))continue;
          // The archive repeats static elemental eligibility on some flat VC buffs.
          // Keep real triggers conditional, and still run the card’s own eligibility checks.
          if (value == null || conditional&&!manEater&&!staticElementCardEffect(definition,effects[buff],type,calc,value)) row.note='Conditional effect · not counted in standing stats';
          else if (allowed !== true) row.note=allowed === false ? 'Not eligible for this unit or mode' : 'Eligibility unresolved';
          else if (!manEater&&!teamEffectLabels[type]) row.note='Unlabeled effect · not counted';
          if (row.note) { if(conditional)row.effectSummary=teamConditionalEffectSummary(row,skills,effects); all.push(row); continue; }
          const key = teamEffectKey(row);
          if (consolidations.has(key)) consolidations.get(key).value += value;
          else consolidations.set(key,row);
        }
        // A card's explicitly listed awakening/max additions belong to its same effect row.
        for (const [key,row] of consolidations) {
          if (field === 'card2') {
            const scaled=cardPartySubValue(row.type,row.calc,row.value,rules,member.elder,byType);
            if (scaled===null) { row.note='Sub ratio not mapped'; all.push(row); continue; }
            row.value=scaled;
            if (!row.value) {row.note='Rounds to 0 in sub slot';all.push(row);continue;}
          }
          const match = candidates.get(key);
          if (!match || Math.abs(row.value)>Math.abs(match.value)) candidates.set(key,row);
        }
      }
      all.push(...candidates.values());
    }
  }
  return all;
}
// Show equipped party effects from the same resolver as the Formation report.
function formationCardRecipientMatrix(members,mode,rules,skills,effects){
  const party=members.map(withoutDuplicateSelections).filter(member=>member.items.unit);
  const modes=mode===4?[2,3]:[mode];
  const art=url=>url?'<img src="'+e(url)+'" alt="" loading="lazy" width="32" height="32">':'';
  const rows=party.flatMap(owner=>['card1','card2'].flatMap(field=>{
    const card=owner.items[field];
    if(!card)return [];
    const layer=field==='card1'?'Main VC':'Sub VC';
    const name=teamName(card),wearer=teamName(owner.items.unit);
    const lanes=modes.map(battleMode=>{
      const states=party.map(member=>{
        const entries=teamCardRows([owner],member.items.unit,rules,battleMode,effects,skills).filter(row=>row.layer===layer);
        const active=entries.filter(row=>!row.note);
        const uncertain=entries.some(row=>/unresolved|not mapped|conditional|unlabeled/i.test(row.note||''));
        const state=active.length?(entries.some(row=>row.note)?'Some':'Yes'):uncertain?'Check':'No';
        return {member,entries,state};
      });
      const lines=new Map(), unresolved=new Set();
      for(const {member,entries} of states)for(const row of entries){
        // The portrait states and the recipients on each effect already show exclusions.
        if(row.note==='Not eligible for this unit or mode')continue;
        const effectLabel=teamEffectLabel(row.type,row.calc);
        if(row.note&&!row.effectSummary&&!(effectLabel&&Number.isFinite(row.value)&&row.note.startsWith('Conditional effect'))){
          if(row.note!=='Rounds to 0 in sub slot')unresolved.add(member.number);
          continue;
        }
        const label=row.note?(effectLabel?(effectLabel+(Number.isFinite(row.value)&&!row.effectSummary?' '+teamEffectString(row.type,row.calc,row.value):'')):'Triggered effect'):
          (effectLabel||'Party effect')+' '+teamEffectString(row.type,row.calc,row.value);
        const key=JSON.stringify([row.type,row.calc,row.note?null:row.value,label,row.effectSummary||'',Boolean(row.note)]);
        if(!lines.has(key))lines.set(key,{label,source:row.effectSummary||(row.note?'Trigger not mapped':null),conditional:Boolean(row.note),units:new Set()});
        lines.get(key).units.add(member.number);
      }
      return {battleMode,states,lines,unresolved};
    });
    const mLabel=seen=>seen.size===modes.length?'':[...seen].map(partyModeName).join(' / ')+' only';
    const recipientLabel=units=>units.length===party.length?'All units':'Unit '+units.join(', ');
    const indexed=new Map(),unverified=new Set();
    for(const lane of lanes){
      for(const i of lane.unresolved)unverified.add(i);
      for(const [key,line] of lane.lines){
        if(!indexed.has(key))indexed.set(key,{...line,modeByUnit:new Map()});
        const merged=indexed.get(key);
        for(const i of line.units){
          if(!merged.modeByUnit.has(i))merged.modeByUnit.set(i,new Set());
          merged.modeByUnit.get(i).add(lane.battleMode);
        }
      }
    }
    const visible=[...indexed.values()].sort((a,b)=>Number(a.conditional)-Number(b.conditional)).flatMap(entry=>{
      const groups=new Map();
      for(const [i,seen] of entry.modeByUnit){
        const modeText=mLabel(seen);
        if(!groups.has(modeText))groups.set(modeText,[]);
        groups.get(modeText).push(i);
      }
      return [...groups].map(([modeText,units])=>'<li'+(entry.conditional?' class="vc-recip-conditional"':'')+
        '><span>'+e(entry.label)+(entry.source?' · '+e(entry.source):'')+'</span><small>'+
        e([recipientLabel(units.sort((a,b)=>a-b)),modeText,entry.conditional?'conditional':''].filter(Boolean).join(' · '))+'</small></li>');
    });
    const recipients=party.map((member,i)=>{
      const states=lanes.map(lane=>lane.states[i].state);
      const state=states.every(s=>s==='Yes')?'Yes':states.some(s=>s==='Some'||s==='Yes')?'Some':states.includes('Check')?'Check':'No';
      const short={Yes:'&#10003;',Some:'~',No:'X',Check:'?'}[state];
      const title=teamName(member.items.unit)+': '+{Yes:'eligible',Some:'partly eligible',No:'no standing party effect',Check:'conditional or unresolved'}[state];
      return '<li class="vc-recip-person" data-recipient-state="'+state+'" title="'+e(title)+'" aria-label="'+e(title)+'">'+
        art(partyUnitPortrait(member.items.unit))+'<span class="vc-recip-slot" aria-hidden="true">'+member.number+'</span><b aria-hidden="true">'+short+'</b></li>';
    }).join('');
    const visual='<div class="vc-recip-lane"><ul class="vc-recip-portraits" aria-label="Party recipients">'+recipients+
      '</ul><div class="vc-recip-readout"><ul class="vc-recip-effects" aria-label="Exact party effects">'+
      (visible.join('')||'<li class="vc-recip-empty">No verified standing bonuses</li>')+'</ul>'+
      (unverified.size?'<p class="vc-recip-unverified"><strong>?</strong> Additional linked effects are not fully mapped · '+
        e(recipientLabel([...unverified].sort((a,b)=>a-b)))+'</p>':'')+'</div></div>';
    return ['<article class="vc-recip-card" data-vc-recip-id="'+e(card.id)+'" data-vc-recip-slot="'+e(owner.number+'-'+field)+'"><div class="vc-recip-heading">'+art(catalogIcon('vision-card-reference',card.id))+
      '<div><h3>'+e(name)+'</h3><p>'+'<span class="vc-recip-badge">'+(field==='card1'?'Main':'Sub')+'</span> '+e('Unit '+owner.number+' '+wearer)+'</p></div></div>'+
      visual+'</article>'];
  }));
  if(!rows.length)return '';
  return '<section class="vc-recip-panel" aria-label="Vision Card recipients"><h3>Vision Card recipients</h3>'+
    '<p class="vc-recip-legend">Before stacking: &#10003; Eligible · ~ Some effects · X None · ? Conditional or unknown. Only mode-exclusive bonuses are labeled.</p>'+
    '<div class="vc-recip-cards">'+rows.join('')+'</div></section>';
}
function cardCoversFormation(card,field,slot,params,members,rules,mode,effects){
  if(!members.length||members.some(unit=>!unit))return false;
  const candidate={number:slot,items:{unit:members[slot-1], [field]:card},
    elder:field==='card2'&&elderOnCard(card,params,params.get(teamKey(slot,'sub-rank')))};
  if(!candidate.items.unit)return false;
  // Combined mode previews Arena and Guild War separately, not their union.
  return (mode===4?[2,3]:[mode]).every(battleMode=>members.every(unit=>
    teamCardRows([candidate],unit,rules,battleMode,effects).some(row=>!row.note&&Number.isFinite(row.value)&&row.value!==0)));
}
function teamLinkedEffects(ids,skills,effects) {
  return [...new Set(ids)].flatMap(id=>{
    const skill=skills[id];
    const linked=[...(skill?.effectIds?.self || []),...(skill?.effectIds?.target || [])];
    return linked.flatMap(bid=>{
      const b=effects[bid]?.data;
      if (!b) return [];
      return Object.keys(b).filter(k=>/^type\d+$/.test(k)).map(k=>{
        const i=k.slice(4);
        return [b[k],b['calc'+i],b['val'+i+'1'] ?? b['val'+i],
          Boolean(b.conds?.length || b.continues?.length || b.turn || b['tag'+i] || b['id'+i]),bid];
      });
    });
  });
}
// Recommendations must not borrow a wearer effect from a unit's unused subjobs.
function formationWearerCondition(conditionId,unit,rules,mode){
  if(!unit)return false;
  if(!conditionId)return true;
  const definition=rules.cardConditions[conditionId];
  if(!definition)return null;
  return teamCondition(definition,{...unit,jobs:(unit.jobs||[]).slice(0,1)},rules,mode,true);
}
function teamPersonalCardRows(member,rules,mode,skills,effects,recommendations=false) {
  const out=[];
  const byType=new Map(rules.subBuff.filter(x=>x.buff!=null).map(x=>[x.buff,x]));
  for (const [field,layer] of [['card1','Main VC bestowed'],['card2','Sub VC bestowed']]) {
    const card=member.items[field];
    if (!card) continue;
    for (const entry of card.data.self_buffs || []) {
      const id=entry.cnds_iname||entry.buff_cond;
      const allowed=recommendations?formationWearerCondition(id,member.items.unit,rules,mode):
        id && !rules.cardConditions[id] ? null : teamCondition(rules.cardConditions[id],member.items.unit,rules,mode,true);
      const combined=new Map();
      const ids=['self_buff','add_self_buff_awake','add_self_buff_lvmax'].map(x=>entry[x]).filter(Boolean);
      for (const [type,calc,value,conditional,buff] of teamLinkedEffects(ids,skills,effects)) {
        const row={source:teamName(card),layer,type,calc,value,buff,...(recommendations?{cardId:card.id}:{})};
        const manEater=recommendations&&isCoverageManEater(effects[buff],type,calc,value,rules.cardConditions[id]);
        if(recommendations&&!manEater&&!formationJob25Standing(effects[buff],type,calc,value))continue;
        if (value==null||conditional&&!manEater&&!staticElementCardEffect(rules.cardConditions[id],effects[buff],type,calc,value)) row.note='Conditional effect · not counted in standing stats';
        else if (allowed!==true) row.note=allowed===false ? 'Not eligible for this unit or mode' : 'Eligibility unresolved';
        else if (!manEater&&!teamEffectLabels[type]) row.note='Unlabeled effect · not counted';
        if (row.note) {if(conditional)row.effectSummary=teamConditionalEffectSummary(row,skills,effects);out.push(row);continue;}
        const key=teamEffectKey(row);
        if (combined.has(key)) combined.get(key).value+=value;
        else combined.set(key,row);
      }
      for (const row of combined.values()) {
        if (field==='card2') {
          const scaled=cardSubValue(row.type,row.calc,row.value,rules,member.elder,true,byType);
          if (scaled===null) row.note='Sub ratio not mapped';
          else {
            row.value=scaled;
            if (!row.value) row.note='Rounds to 0 in sub slot';
          }
        }
        out.push(row);
      }
    }
  }
  return out;
}
function teamGearRows(member,rules,mode,effects={},fields=partyRollFields) {
  const rows=[], gear=[], alerts=[];
  for (const field of fields) {
    const item=member.items[field];
    if (!item||member.loadoutConflicts?.[field]) continue;
    const label=equippedTypeLabel(member,field),source=teamName(item)+(label?' · '+label:'');
    const stats=member.raw[field];
    const unit=member.items.unit;
    const job=unit?.jobs[0]?.id;
    const types=rules.jobs[job];
    const compatible=item.formationTestEquipEligibility===null?null:types?.length && item.data.cat?.length ? gearFits(item,unit,rules) : null;
    if (compatible !== true) alerts.push(source+' · '+(compatible === false ? 'equipment type not available for this main job' : 'equipment eligibility could not be verified'));
    if (compatible === true) gear.push({source,stats,id:item.id,field,trust:Boolean(item.data.trust)});
    const expansion=item.formationTestGearExpansion||rules.gear[item.id];
    const tier=Number(member.params.get(teamKey(member.number,field)+'-tier')) === 1 ? 0 : 1;
    const nativePassive=item.formationTestPassive;
    const tierEntries=nativePassive?[nativePassive.entry,...(expansion?.[tier]||[])]:expansion?.[tier]||[];
    for (const [i,[abilityId,entries,targetBuffs]] of tierEntries.entries()) {
      const conditionId=item.data.passives_condition?.[i];
      const privateCondition=nativePassive&&conditionId===nativePassive.condition.iname;
      const condition=privateCondition?nativePassive.condition:conditionId&&rules.gearConditions[conditionId];
      const allowed=privateCondition?nativePassive.allowed:conditionId&&!condition?null:teamCondition(condition,unit,rules,mode);
      for (const [type,calc,value,conditional,buff] of entries) {
        const row={source:typeof statSlotName==='function'?statSlotName(item):source,layer:'Equipment bestowed',gearSource:source,type,calc,value,buff,abilityId,bestowedEligibility:compatible===false||allowed===false?'ineligible':compatible!==true||allowed!==true?'unknown':'eligible',conditional:conditional||targetBuffs.includes(buff),unitExclusive:exclusiveCondition(condition,unit?.id)};
        if (compatible !== true) row.note='Equipment eligibility not met or not verified';
        else if (allowed !== true) row.note=allowed === false ? 'Wearer restriction not met' : 'Eligibility unresolved';
        else if (conditional || value == null || targetBuffs.includes(buff)) {
          const data=effects[buff]?.data;
          if(Number.isFinite(value))row.conditionText=gearHpThreshold(type,calc,data,targetBuffs.includes(buff));
          row.note=row.conditionText||'Conditional or skill effect · not counted';
        }
        else if (!teamEffectLabel(type,calc)) row.note='Unlabeled effect · not counted';
        rows.push(row);
      }
    }
  }
  return {rows,gear,alerts};
}
const partyBestowedFields=['gear1','gear2'];
const partyBestowedButton=member=>'<button type="button" class="party-bestowed-open" data-party-bestowed="'+member.number+
  '" aria-label="Equipment Report for Unit '+member.number+'" aria-haspopup="dialog"'+(member.items.unit?'':' hidden')+'>Equipment Report</button>';
function renderPartyBestowedItem(member,field,rules,mode,skills,effects,compact=false) {
  const item=member.items[field];
  const tier=Number(member.params.get(teamKey(member.number,field)+'-tier'))===1?0:1;
  const sourceExpansion=item.formationTestGearExpansion||rules.gear[item.id];
  const expansion=item.formationTestPassive?[item.formationTestPassive.entry,...(sourceExpansion?.[tier]||[])]:sourceExpansion?.[tier];
  if(!expansion?.length){
    const references=item.data.passives_condition?.length||item.abilityIds?.some(id=>{
      const type=skills[id]?.data?.type;return !Number.isFinite(type)||type===3||type===6;
    });
    return '<p>'+(references?'The archive does not map the linked bestowed effects for this equipment.':'No bestowed effects are recorded for this equipment.')+'</p>';
  }
  const {rows}=teamGearRows(member,rules,mode,effects,[field]);
  const groups=new Map([['Permanent on this unit',[]],['Conditional or in battle',[]],['Archive data incomplete',[]]]);
  const descriptions=new Map(),seen=new Set(),renderedLines=new Set();
  const compare=text=>text.toLocaleLowerCase('en').replace(/\b(slash|pierce|strike|missile|magic) atk\b/g,'$1 attack').replace(/\s+/g,'').replace(/[.!]$/,'');
  const add=(group,abilityId,line)=>{
    const key=JSON.stringify([group,abilityId,line]);
    if(seen.has(key))return;
    seen.add(key);renderedLines.add(compare(line));groups.get(group).push('<li>'+e(line)+'</li>');
    const description=skills[abilityId]?.description;
    if(description&&!descriptions.has(abilityId))descriptions.set(abilityId,description);
  };
  const displayRows=rows.flatMap(row=>gearDisplayEffectRows([[row.type,row.calc,row.value,row.conditional,row.buff]],[],skills,effects)
    .map(([type,calc,value,conditional,buff,trigger,hasLinkedChildren])=>({...row,type,calc,value,conditional,buff,hasLinkedChildren,
      conditionText:[row.conditionText,trigger].filter(Boolean).join(' / ')})));
  for(const row of displayRows){
    const skill=skills[row.abilityId],type=skill?.data?.type;
    // Active gear skills are granted abilities, not bestowed passives.
    if(Number.isFinite(type)&&type!==6&&type!==3)continue;
    if(row.bestowedEligibility==='ineligible')continue;
    const operation=gearNativeStatusOperation(row.type,row.calc);
    const nonNumericOperation=operation&&([31,40].includes(row.calc)||row.type===531&&row.calc===30);
    const label=operation||teamEffectLabel(row.type,row.calc)||gearOtherEffects[row.type]||({532:'Physical Damage Reduction for Wider Attack Area'})[row.type];
    if(row.hasLinkedChildren&&!label)continue;
    const mapped=Boolean(nonNumericOperation)||label&&Number.isFinite(row.value);
    const line=row.buff==='BUFF_LW_SPE_STRN_10_1'&&row.type===509?'Removes Haste from the target on hit':
      nonNumericOperation?label:mapped?label+' '+teamEffectString(row.type,gearOtherPercent.has(row.type)?2:row.calc,row.value):null;
    const group=row.bestowedEligibility==='unknown'?'Archive data incomplete':row.conditional||row.type===151?'Conditional or in battle':
      !mapped?'Archive data incomplete':'Permanent on this unit';
    const fallback=skill?.description||'An effect is linked but its exact behavior is not mapped.';
    add(group,row.abilityId,(line||fallback)+(row.conditionText?' · '+row.conditionText:row.type===151?' · At the start of battle':''));
  }
  for(const [abilityId,entries] of expansion){
    if(entries.length)continue;
    const skill=skills[abilityId],type=skill?.data?.type;
    if(Number.isFinite(type)&&type!==6&&type!==3)continue;
    add('Archive data incomplete',abilityId,skill?.description||'A bestowed ability is linked but its effects are not mapped.');
  }
  const sections=Array.from(groups,([title,entries])=>entries.length?'<section class="team-report"><h4>'+e(title)+'</h4><ul>'+entries.join('')+'</ul></section>':'').join('');
  const sources=Array.from(descriptions.values()).filter(d=>!compact||!renderedLines.has(compare(d))).map(d=>'<li>'+e(d)+'</li>').join('');
  return (sections?'<p>Effects are listed before stacking with other sources. Conditional and in-battle effects are not permanent stats.</p>'+sections:
    '<p>No bestowed passive effects are recorded for this equipment.</p>')+
    (sources?'<details class="team-report"><summary>In-game descriptions</summary><ul>'+sources+'</ul></details>':'');
}
function partyOwnGearMatch(gear,unit,rules,mode) {
  // This is the Gear 1/2 catalog, not the Trust Master Reward slot.
  if(!unit||gear?.data?.trust||gear?.trustRewardUnitIds?.length||!gearFits(gear,unit,rules))return null;
  const conditions=(gear.data.passives_condition||[]).map(id=>rules.gearConditions[id]).filter(Boolean);
  const applies=condition=>teamCondition(condition,unit,rules,mode)===true;
  const named=conditions.some(condition=>condition.units?.includes(unit.id)&&applies(condition));
  const job=conditions.some(condition=>(condition.mainjobs?.length||condition.jobs?.length)&&applies(condition));
  const signature=unitNamedWeapon(gear.id,unit.id)&&!conditions.some(condition=>condition.units?.length)&&gear.abilityIds?.length;
  const craftable=signatureWeaponAssociation(gear,unit);
  if(!named&&!job&&!signature&&!craftable)return null;
  return {priority:named?0:signature||craftable?1:2,label:[named?'Unit-specific effects':null,job?'Job-specific effects':null,
    craftable||(signature?'Unit-linked equipment record':null)].filter(Boolean).join(' · ')};
}
function renderPartyBestowed(member,field,equipment,rules,mode,skills,effects) {
  const unit=member.items.unit;
  if(!unit)return '<p>Choose a unit to see its own equipment.</p>';
  const related=[];
  for(const id of preferredEquipmentIds(equipment)){
    const gear=equipment[id],match=partyOwnGearMatch(gear,unit,rules,mode);
    if(!match)continue;
    const equippedMember={...member,items:{unit,[field]:gear},raw:{},params:new URLSearchParams()};
    const report=renderPartyBestowedItem(equippedMember,field,rules,mode,skills,effects);
    related.push({priority:match.priority,name:statSlotName(gear),html:'<details class="team-report"><summary>'+e(statSlotName(gear))+
      ' <small>'+e(match.label)+'</small></summary>'+report+'</details>'});
  }
  related.sort((a,b)=>a.priority-b.priority||a.name.localeCompare(b.name));
  return '<p class="party-report-context">'+e(teamName(unit)+' · '+partyModeName(mode))+'</p>'+
    '<section><h3>Equipment specific to this unit or job</h3>'+
    (related.length?related.map(row=>row.html).join(''):'<p>No matching equipment records were found for this unit or job in the archive.</p>')+'</section>';
}
// Stat overlap weights used in WotV-Calc's loadout report; isolated to the unit dossier.
const dossierGearWeights={def:[100,20,10],mnd:[100,20,10],spd:[100,40,30],avd:[100,30,20]};
function dossierGearTotal(values,key) {
  const weights=dossierGearWeights[key]||[100,50,30];
  const part=group=>group.sort((a,b)=>Math.abs(b)-Math.abs(a)).reduce((sum,value,i)=>sum+Math.sign(value)*Math.max(100,Math.abs(value)*weights[i]),0);
  const weighted=part(values.filter(x=>x>0))+part(values.filter(x=>x<0));
  // The matched Stats Details capture counts 17 CEVA from Maximillian plus
  // 4 from the Hairpin's 9 × 50%, not 5. The DEF capture likewise counts
  // 26 plus 1 from the Hairpin's 6 × 20%, not 2.
  return key==='crta'||key==='def'?Math.floor(weighted/100):roundStatUp(weighted,100);
}
function renderPartyPermanentOverview(permanent,member,kitPens,equippable) {
  const modifiers=(permanent?.modifiers||[]).filter(row=>row?.name&&row.amount!==null&&row.amount!==undefined&&row.amount!=='');
  const conditional=(permanent?.conditional||[]).filter(row=>
    !partyPenetrationLabels.has(row.name)||kitPens?.has(partyPenetrationLabels.get(row.name)));
  const conditionalTotal=row=>{
    const key=['physical-dr','magic-dr'].find(key=>permanentCombatLabels[key]===row.name);
    const base=permanent?.stats?.find(stat=>stat.key===key)?.value;
    if(!key||!Number.isFinite(base)||row.condition!=='When HP is at least 50%'||
      conditional.filter(effect=>effect.name===row.name&&effect.condition===row.condition).length!==1)return '';
    return ' ('+e(base+row.value)+'% with this effect)';
  };
  const unresolved=(permanent?.unresolved||[]).filter(row=>row?.name&&row.reason);
  const category=name=>/penetration|piercing|attack up| attack$|killer|man eater/i.test(name)?'Offense':
    /reduction|\bres\b|resistance|block|weakening|evasion/i.test(name)?'Defense':
    /activation|cast|initial|consumption|cost|recovery|healing/i.test(name)?'Resources & timing':'Stat modifiers';
  const modTable=()=>{
    const grouped=new Map();
    for(const row of modifiers){
      // Localization variants share one display heading; values and source evidence stay independent.
      const label=/^critical (?:damage|dmg)$/i.test(row.name)?'Critical Dmg':row.name;
      const categoryName=category(label);
      if(!grouped.has(categoryName))grouped.set(categoryName,new Map());
      const rows=grouped.get(categoryName);
      if(!rows.has(label))rows.set(label,[]);
      rows.get(label).push(row);
    }
    return ['Offense','Defense','Resources & timing','Stat modifiers'].filter(label=>grouped.has(label)).map(label=>
      '<section class="party-modifier-group"><h5>'+e(label)+'</h5><dl class="party-modifier-list">'+[...grouped.get(label)].map(([name,rows])=>
        '<div><dt>'+e(name)+'</dt><dd><ul>'+rows.map(row=>'<li><b>'+e(row.amount)+'</b><small>'+e(row.source||'')+'</small></li>').join('')+'</ul></dd></div>').join('')+'</dl></section>').join('');
  };
  return '<section id="party-permanent-stats" class="team-report party-permanent-panel" aria-labelledby="party-permanent-heading">'+
    '<h3 id="party-permanent-heading">Permanent Stats</h3><div class="party-permanent-content">'+
    (renderPermanentSourceBreakdown(permanent,member,kitPens,equippable)||'<p>Permanent totals are not yet verified for this build.</p>')+
    (conditional.length?'<h4>Conditional effects</h4><ul>'+conditional.map(row=>
      '<li>'+e(row.name)+' <strong>+'+e(row.value)+'%</strong> · '+e(row.condition)+conditionalTotal(row)+' · '+e(row.source)+'</li>').join('')+'</ul>':'')+
    (modifiers.length?'<h4>Permanent modifiers</h4><p class="party-permanent-explainer">Source values shown individually. Not included in the subtotals above.</p><div class="party-modifier-columns">'+modTable()+'</div>':'')+
    (unresolved.length?'<details class="party-permanent-unverified"><summary>Unverified layers · '+unresolved.length+'</summary><ul>'+
      unresolved.map(row=>'<li><strong>'+e(row.name)+'</strong>: '+e(row.reason)+'</li>').join('')+'</ul></details>':'')+
    '</div></section>';
}
const elderRankMixed=(params,members)=>!['0','1'].includes(params.get('elder-awoken'))&&members.some(member=>
  elderCardEligible(member.items.card2)&&params.get(teamKey(member.number,'sub-rank'))==='standard');
const elderAwokenToggle=(params,mixed=false)=>'<label class="party-vision-mastery"><input type="checkbox" data-party-elder-awoken'+
  (mixed?' data-elder-mixed aria-checked="mixed"':elderAwokenEnabled(params)?' checked':'')+
  '> <span>Elder Awoken</span><small data-elder-help>'+(mixed?'Saved sub-card ranks · select to apply to all':'All eligible Vision Cards')+'</small></label>'+
  '<input type="hidden" name="elder-awoken" value="'+(params.get('elder-awoken')==='0'?'0':params.get('elder-awoken')==='1'?'1':'')+'">';
const visionMasteryToggle=params=>'<label class="party-vision-mastery"><input type="checkbox" data-party-vision-mastery'+
  (visionMasteryEnabled(params)?' checked':'')+'> <span>Vision Mastery</span><small>Assume all Holo masteries unlocked</small></label>'+
  '<input type="hidden" name="vision-mastery" value="'+(visionMasteryEnabled(params)?'1':'0')+'">';
const holoFlat=(type,calc)=>type===50&&calc===3||[310,311].includes(type)&&calc===1||
  Boolean(permanentCombatKey(type,calc)||permanentCore[type]&&calc===1||permanentResistanceFields[type]&&calc===3||permanentAilments[type]&&calc===3);
const holoSpecificEffects={191:'Evocation Gauge Boost',358:'Slash Damage Limit',359:'Pierce Damage Limit',360:'Strike Damage Limit',361:'Missile Damage Limit',362:'Magic Damage Limit'};
function holoMasteryReport(member,mode){
  const enabled=visionMasteryEnabled(member.params);
  const raw=visionMasteryData.modes[mode]||[];
  const entries=enabled?raw.flatMap(([card,id,buff,awakening,data])=>
    sourceEffectFields({data}).map(row=>{
      const usable=Number.isFinite(row.value)&&!row.linkedId&&!row.turns&&!row.timing&&!row.conditions.length;
      const name=dossierOffense(row.type,row.calc,row.tags)?.[1]||
        (row.type===50&&row.calc===3?'All Elemental Res':gearNativeStatusOperation(row.type,row.calc)||holoSpecificEffects[row.type]||spellEffectName(row.type,row.calc));
      return {card,id,buff,awakening,type:row.type,calc:row.calc,value:row.value,tags:row.tags,name:name||'Unmapped effect',
        unit:row.calc===2||row.calc===3||spellPercent.has(row.type)||teamEffectPercent.has(row.type)?'%':'',
        counted:usable&&!row.tags.length&&holoFlat(row.type,row.calc),conditional:!usable,unmapped:!name};
    })):[];
  return {enabled,mode,eligibleCards:raw.length,sourceSha256:visionMasteryData.sha256,entries};
}
function renderHoloMastery(report,cards){
  const grouped=new Map();
  for(const row of report.entries){
    const key=JSON.stringify([row.type,row.calc,row.tags,row.conditional,row.counted]);
    const group=grouped.get(key)||{...row,total:0,count:0};
    group.total+=Number.isFinite(row.value)?row.value:0;group.count++;grouped.set(key,group);
  }
  const label=partyModeName(report.mode);
  const application=row=>row.counted?'Included in Permanent Stats':row.conditional?'Conditional / linked':row.unmapped?'Not translated':'Listed separately';
  const amount=(value,row)=>Number.isFinite(value)?signedAmount(value)+row.unit:'—';
  return '<section class="team-report party-holo-mastery"><h3>Vision Mastery · '+e(label)+'</h3>'+
    (report.enabled?'<p>Assuming '+report.eligibleCards+' Holo card masteries unlocked. Applies without equipping the cards. Percent and combat modifiers are listed separately from calculated stats.</p>'+
      teamTable(['Effect','Total','Use'],[...grouped.values()].sort((a,b)=>a.name.localeCompare(b.name)).map(row=>[
        row.name,amount(row.total,row),application(row)]),'Mode Vision Mastery')+
      '<details><summary>Holo card sources</summary>'+teamTable(['Vision Card','Effect','Amount'],report.entries.map(row=>[
        teamName(cards?.[row.card])||cards?.[row.card]?.name||'Holo Vision Card',row.name,amount(row.value,row)]),'Vision Mastery sources')+'</details>':
      '<p>Off. Turn on Vision Mastery in party settings to preview all '+report.eligibleCards+' Holo masteries for '+e(label)+'.</p>')+'</section>';
}
function withoutDuplicateSelections(member){
  const keys=Object.keys(member.loadoutConflicts||{}).filter(key=>key!=='gear3');
  if(!keys.length)return member;
  const items={...member.items},raw={...member.raw};
  for(const key of keys){items[key]=null;raw[key]={};}
  return {...member,items,raw,...(keys.includes('esper')?{esperStage:0,boardReport:null,nodeText:''}:{})};
}
function partyStatsReport(party,index,rules,mode,skills,effects,structured=false) {
  // Preserve blocked picks on the editing surface but never apply their stats or party effects.
  party=party.map(withoutDuplicateSelections);
  const selected=party[index-1];
  // Preserve an invalid draft's gear and stones for editing, not in totals.
  let unit=selected.tmrConflict?{...selected,trustTmr:null,trust:{stats:{},perks:[],sets:[],stoneIds:[],perkIds:[],errors:[]}}:selected;
  const inspected=unit.items.unit;
  const notice=party.flatMap(member=>member.errors);
  if (!inspected) return '<div class="team-empty"><h2>No unit selected</h2><p>Choose a character in any party slot to see its stats. Other filled slots can contribute party bonuses.</p></div>'+
    (notice.length?'<div class="party-report-notice"><h3>Build choices to check</h3><ul class="team-notices">'+notice.map(v=>'<li>'+e(v)+'</li>').join('')+'</ul></div>':'');
  if(mode===4){
    const arena=partyStatsReport(party,index,rules,2,skills,effects,structured);
    if(structured==='permanent')return arena;
    const guild=partyStatsReport(party,index,rules,3,skills,effects,structured);
    if(structured)return {...arena,mode:4,modeBreakdown:{arena:{partyBonuses:arena.partyBonuses,permanent:arena.permanent,visionMastery:arena.visionMastery,commander:arena.commander},guildWar:{partyBonuses:guild.partyBonuses,permanent:guild.permanent,visionMastery:guild.visionMastery,commander:guild.commander}}};
    // A comparison, not a hypothetical stack of mutually exclusive mode bonuses.
    const permanent=partyStatsReport(party,index,rules,2,skills,effects,'permanent');
    const withoutBuffControls=html=>html.replace(/<button[^>]*data-formation-active-buffs="[^"]*"[^>]*>Active Buffs<\/button>|<section[^>]*data-formation-buff-summary[^>]*><\/section>/g,'');
    const guildAnchors=withoutBuffControls(guild).replace(/(id="|href="#|aria-labelledby=")(party-[a-z0-9-]+)/g,'$1guild-$2');
    return '<p class="party-mode-note">Guild War / Arena comparison. Each report uses only its own rules.</p>'+
      '<nav class="stats-sheet-actions" aria-label="Battle buffs">'+formationBuffTrigger(inspected,index,permanent)+'</nav>'+
      '<section class="formation-buff-summary team-report" data-formation-buff-summary hidden></section>'+
      '<details class="party-compared-mode" open><summary>Arena</summary>'+withoutBuffControls(arena)+'</details>'+
      '<details class="party-compared-mode"><summary>Guild War</summary>'+guildAnchors+'</details>';
  }
  const group=teamGearRows(unit,rules,mode,effects);
  const esper=unit.items.esper?.variants[unit.esperStage-1]?.stats || {};
  const equipment=Object.fromEntries(teamStatKeys.flatMap(k=>{
    const n=group.gear.filter(x=>Number.isFinite(x.stats[k])).sort((a,b)=>b.stats[k]-a.stats[k]);
    return n.length ? [[k,{value:unit.gearRatios?dossierGearTotal(n.map(x=>x.stats[k]),k):n[0].stats[k],source:n[0].source,others:n.slice(1).map(x=>x.source+' '+x.stats[k]).join(', ')}]] : [];
  }));
  const values=teamStatKeys.filter(k=>[unit.raw.unit,unit.raw.card1,unit.raw.card2,esper].some(x=>Object.hasOwn(x,k))||equipment[k]).map(k=>{
    const base=unit.raw.unit[k],gear=equipment[k],summon=esper[k],main=unit.raw.card1[k],sub=unit.raw.card2[k];
    const components=[base,gear?.value,summon,main];
    const subtotal=components.some(Number.isFinite) ? components.reduce((a,b)=>a+(Number.isFinite(b)?b:0),0) : null;
    return [statLabels[k],subtotal,base,gear?.value,summon,main,sub];
  });
  const cardEntries=teamCardRows(party,inspected,rules,mode,effects,skills);
  const personalEntries=teamPersonalCardRows(unit,rules,mode,skills,effects);
  const teamEffects=[...cardEntries,...personalEntries,...group.rows];
  const winners=teamWinners(teamEffects);
  const {effective,trust}=resolveEquipmentBestowedOverlap(winners,unit.trust,group.gear);
  const projectionGroup={...group,ledger:teamEffects};
  if(trust!==unit.trust)unit={...unit,trust};
  const totals=new Map();
  for(const row of effective.filter(r=>r.layer==='Main VC'||r.layer==='Sub VC')) {
    const key=teamEffectKey(row), v=totals.get(key)||{...row};
    v[row.layer]=row.value;totals.set(key,v);
  }
  const visionMastery=holoMasteryReport(unit,mode);
  const commander=commanderReport(unit,party,mode);
  if (structured==='permanent')return partyPermanentProjection(unit,projectionGroup,effective,skills,effects,visionMastery,commander,rules.subStatus,party.slice(0,activePartySlots(mode)),mode);
  if (structured) return {
    kind:'party-preview',mode,inspectedSlot:index,visionMastery,commander,
    inspectedUnit:{id:inspected.id,name:inspected.name},
    members:party.map(member=>({slot:member.number,loadout:Object.fromEntries(Object.entries(member.items).filter(([,item])=>item).map(([key,item])=>[key,item.id])),
      supports:member.supports?.map(row=>row?.id||null)||[null,null],
      subjob:member.combat?.subjob?.id||null,reaction:member.combat?.reaction?.id||null,esperStage:member.esperStage||null,
      esperResonance:member.items.esper?member.esperResonance:null,esperBoardNodes:member.boardReport?.selected||[],subRank:member.elder?'elder':'standard'})),
    rawStats:values.map(([name,subtotal,unit,equipment,esper,mainCard,subCardRaw])=>({
      name,subtotal,unit:unit??null,equipment:equipment??null,esper:esper??null,mainCard:mainCard??null,subCardRaw:subCardRaw??null
    })),
    equipmentWinners:equipment,truststones:unit.trust,
    partyBonuses:[...totals.values()].map(row=>({type:row.type,calculation:row.calc,name:teamEffectLabel(row.type,row.calc),
      main:row['Main VC']??null,sub:row['Sub VC']??null,total:(row['Main VC']||0)+(row['Sub VC']||0)})),
    effects:teamEffects.map(row=>({...row,name:teamEffectLabel(row.type,row.calc)||null,counted:!row.note})),
    warnings:[...notice,...group.alerts],source:{base:apiSource,loadoutSha256:rules.sha256},
    note:'Raw subtotal adds only unit export, eligible equipment winners, selected esper export and main VC raw stats. Sub VC raw stats are displayed but not counted.',
    notCalculated:statPreviewMissing,
    ...(unit.trust?{permanent:partyPermanentProjection(unit,projectionGroup,effective,skills,effects,visionMastery,commander,rules.subStatus,party.slice(0,activePartySlots(mode)),mode)}:{})
  };
  return renderPartyStatsHTML({party,index,mode,unit,inspected,notice,group,equipment,values,effective,totals,teamEffects,
    commander,visionMastery,masteryCards:unit.masteryCards,equippable:[...new Set((rules.jobs[inspected.jobs?.[0]?.id]||[]).map(key=>gearSubtypes[key]).filter(Boolean))],kitPens:formationKitPenetrations(unit,skills,effects),permanent:partyPermanentProjection(unit,projectionGroup,effective,skills,effects,visionMastery,commander,rules.subStatus,party.slice(0,activePartySlots(mode)),mode)});
}
function formationCostSummary(members){
  const rows=members.filter(member=>member.items.unit);
  const units=rows.map(member=>member.items.unit.cost);
  const cards=rows.flatMap(member=>['card1','card2'].filter(key=>member.items[key]&&!member.loadoutConflicts?.[key]).map(key=>member.items[key].data?.cost));
  const espers=rows.filter(member=>member.items.esper&&!member.loadoutConflicts?.esper).map(member=>member.items.esper.cost);
  const sum=values=>values.filter(Number.isFinite).reduce((total,value)=>total+value,0);
  const missing=values=>values.filter(value=>!Number.isFinite(value)).length;
  const unitCost=sum(units),cardCost=sum(cards),esperCost=sum(espers),total=unitCost+cardCost;
  return {total,units:unitCost,cards:cardCost,espers:esperCost,totalWithEspers:total+esperCost,
    missingUnits:missing(units),missingCards:missing(cards),missingEspers:missing(espers)};
}
const equippedTypeSummary=(member,key)=>equippedTypeLabel(member,key)||
  (equipmentTypeOptions(member.items[key]).length>1?'Type not set':'');
function renderFormationTools(members,mode,overview=false,league=false){
  const warning='<aside class="formation-lab-warning" data-formation-lab-warning aria-label="Matchup Lab"><div><strong>Opponent not loaded here</strong><p>Open this formation in Matchup Lab and load an opponent for matchup-specific answers.</p><span role="status" data-formation-lab-feedback></span></div>'+
      '<div class="formation-lab-warning-actions"><a class="button client-enamel" href="#formation-coverage">What do you mean?</a>'+
      '<button type="button" class="button client-enamel" data-formation-lab-pin disabled>Open in Matchup Lab</button></div></aside>';
  const heading=overview?'<h2 id="formation-overview-title">Party Formation</h2>':'<div class="formation-heading-copy'+(league?' wbel-heading-copy':'')+'"><h1>'+ (league?'WBEL Formation':'Party Formation')+'</h1>'+(league?'<p class="workshop-page-lead">Check a three-unit team against WBEL rules.</p>':workshopPageLead('formation'))+'</div>';
  const opening=overview?'<header class="formation-tools"><div class="formation-header-identity">'+heading+'</div>':
    '<header class="formation-page-header formation-header-identity'+(league?' wbel-formation-page-header':'')+'">'+(league?warning:'')+heading+
    (league?wbelNavigation('/wbel/formation'):'</header>');
  return (overview?opening:opening+(league?'<div class="wbel-player-dashboard"><div class="formation-tools formation-page-tools" role="group" aria-labelledby="wbel-team-controls-title"><h2 id="wbel-team-controls-title">Team Controls</h2>':
    '<div class="formation-tools formation-page-tools" role="group" aria-label="Formation controls">'))+
    (league?'':'<div class="formation-mode-row">'+commanderSelect(members[0].params,true)+
    '<label class="formation-mode-control"><span>Mode</span><select data-formation-mode>'+
    [[4,'Guild War / Arena'],[1,'Quest']].map(([n,label])=>
      '<option value="'+n+'"'+(n===mode?' selected':'')+'>'+e(label)+'</option>').join('')+
    '</select></label></div>')+(!overview&&!league?'<details class="formation-saved-fold" data-formation-saved-fold open><summary>Saved formations</summary>':'')+'<div class="formation-template-tools"><label class="formation-save-control"><span>Saved formations</span><select data-formation-template aria-describedby="formation-template-preview"><option value="">Choose a saved formation</option></select></label>'+
    '<button type="button" class="button client-enamel" data-formation-template-load disabled>Load</button>'+
    '<button type="button" class="button client-enamel" data-formation-command="save" aria-haspopup="dialog" title="Saved in this browser. Export JSON to keep a portable backup.">Save a named copy</button>'+
    '<button type="button" class="button client-enamel" data-formation-template-manage aria-haspopup="dialog" disabled>Manage saved</button></div>'+(!overview&&!league?'</details>':'')+
    '<div class="formation-tools-actions">'+(!overview?'<a class="workshop-task-jump" href="#formation-loadouts">Jump to units</a>':'')+partySettingsButton(true)+formationCommand('clear','Disband Party')+
    (overview?formationCommand('copy','Copy party link')+'<form method="dialog"><button class="button client-enamel" autofocus>Close</button></form>':'')+'</div>'+
    (overview?'</header>':'</div>'+(league?wbelMatchDayPanel()+wbelDraftReadinessPanel()+'</div></header>':''))+'<div class="formation-draft-status">'+
    '<p id="formation-template-preview" class="formation-feedback" data-formation-template-preview role="status" hidden></p>'+
    '<p data-formation-draft-status role="status" hidden></p><button type="button" class="button client-enamel" data-formation-draft-adopt hidden>Use as current draft</button>'+
    '<button type="button" class="button client-enamel" data-formation-draft-undo hidden>Undo disband</button>'+
    '<p data-formation-save-status role="status" hidden></p></div>'+
    (!overview&&!league?warning:'');
}
function renderFormationNameDialog(){
  return '<dialog class="client-stats-dialog formation-name-dialog" data-formation-name-dialog aria-labelledby="formation-name-title" closedby="any">'+
    '<header class="client-modal-title"><h2 id="formation-name-title">Save a named formation</h2><form method="dialog"><button class="button client-enamel">Cancel</button></form></header>'+
    '<form class="formation-name-form" data-formation-name-form><label>Formation name<input name="name" type="text" required maxlength="48" autocomplete="off"></label>'+
    '<p>Named saves are stored in this browser. Changes to the current draft won’t edit this copy.</p>'+
    '<p role="alert" data-formation-name-error hidden></p>'+
    '<div class="party-dialog-footer"><button type="submit" class="button client-enamel" data-formation-name-submit>Save copy</button></div></form></dialog>';
}
function renderFormationManageDialog(){
  return '<dialog class="client-stats-dialog formation-name-dialog" data-formation-manage-dialog aria-labelledby="formation-manage-title" closedby="any">'+
    '<header class="client-modal-title"><h2 id="formation-manage-title">Manage saved formation</h2><form method="dialog"><button class="button client-enamel">Close</button></form></header>'+
    '<div class="formation-name-form"><p data-formation-manage-name></p><div class="party-dialog-footer">'+
    '<button type="button" class="button client-enamel" data-formation-template-rename>Rename</button> '+
    '<button type="button" class="button client-enamel" data-formation-template-remove>Remove</button></div></div></dialog>';
}
function renderFormationMoveDialog(){
  return '<dialog class="client-stats-dialog formation-name-dialog formation-move-dialog" data-formation-move-dialog aria-labelledby="formation-move-title" closedby="any">'+
    '<header class="client-modal-title"><h2 id="formation-move-title" tabindex="-1">Move unit</h2><form method="dialog"><button class="button client-enamel">Cancel</button></form></header>'+
    '<div class="formation-name-form"><div class="formation-move-targets" data-formation-move-targets></div></div></dialog>';
}
function renderFormationDisbandDialog(){
  return '<dialog class="client-stats-dialog formation-name-dialog formation-disband-dialog" aria-labelledby="formation-disband-title" aria-describedby="formation-disband-description" closedby="closerequest">'+
    '<header class="client-modal-title"><h2 id="formation-disband-title">Disband current draft?</h2></header>'+
    '<form method="dialog" class="formation-name-form"><p id="formation-disband-description">This clears the current draft. Named saves stay in this browser.</p>'+
    '<div class="party-dialog-footer"><button class="button client-enamel" value="cancel" autofocus>Cancel</button> '+
    '<button class="button client-enamel" value="disband">Disband</button></div></form></dialog>';
}
const partySettingsButton=(mirror=false)=>'<button class="button client-enamel" type="button" '+(mirror?'data-formation-settings-open':'data-party-settings-open')+' aria-haspopup="dialog">Party settings</button>';
const formationCommand=(key,label)=>'<button type="button" class="button client-enamel" data-formation-command="'+key+'"'+(['bonuses','clear'].includes(key)?' aria-haspopup="dialog"':'')+'>'+label+'</button>';
function renderFormationFooter(members,overview=false,league=false,privateView=false){
  const cost=formationCostSummary(members);
  const costNumber=(key,missing)=>'<dd data-formation-cost="'+key+'">'+e(cost[key].toLocaleString('en-US'))+(missing?' (partial)':'')+'</dd>';
  return '<footer class="formation-footer">'+
    '<section class="formation-footer-group formation-footer-cost" aria-labelledby="formation-footer-cost"><h3 id="formation-footer-cost">Cost</h3><dl class="formation-costs" aria-label="Recorded cost"><div class="formation-cost-total"><dt title="Deployed units and equipped Vision Cards; Commander cost is not included">Unit + VC cost</dt>'+
    costNumber('total',cost.missingUnits||cost.missingCards)+'</div><div class="formation-cost-parts"><dt>Units</dt>'+costNumber('units',cost.missingUnits)+
    '<dt>Vision Cards</dt>'+costNumber('cards',cost.missingCards)+'<dt>Espers</dt>'+costNumber('espers',cost.missingEspers)+
    '<dt title="Deployed units, equipped Vision Cards and Espers; Commander cost is not included">Total with Espers</dt>'+
    costNumber('totalWithEspers',cost.missingUnits||cost.missingCards||cost.missingEspers)+'</div></dl><small class="formation-cost-note">Commander cost excluded</small></section>'+
    '<section class="formation-footer-group" aria-labelledby="formation-footer-actions"><h3 id="formation-footer-actions">Party actions</h3><div class="formation-battle-commands">'+formationCommand('bonuses','Party Abilities')+
    '<button type="button" class="button client-enamel" data-formation-command="party-buffs" data-party-buffs-open aria-haspopup="dialog" aria-controls="formation-party-buff-dialog">Party Buffs</button>'+
    '</div></section>'+
    '<section class="formation-footer-group" aria-labelledby="formation-footer-share"><h3 id="formation-footer-share">Share &amp; export</h3><div class="formation-commands">'+
    (privateView?'<button type="button" class="button client-enamel" disabled aria-describedby="formation-private-share-note">Copy share link</button><button type="button" class="button client-enamel" data-private-formation-export>Export JSON locally</button>':
      (overview?'':formationCommand('copy','Copy share link'))+formationCommand('import','Import JSON')+formationCommand('export','Export JSON'))+'</div>'+
    (privateView?'<p id="formation-private-share-note">Link sharing is off for private drafts. Local JSON saves the loadout, not TEST record edits.</p>':'')+'</section>'+
    '<p class="formation-feedback" role="status" data-formation-feedback></p></footer>';
}
// Reuse the unit dossier renderer; cached reports contain only public archive markup.
const formationDossierCache=new Map();
function formationDossierReports(unit){
  const slug=unit?.workshop?.slug;
  if(!slug)return Promise.resolve(new Map());
  const existing=formationDossierCache.get(slug);
  if(existing)return existing;
  const loading=(async()=>{
    const reports=new Map();
    const profile=Object.hasOwn(unitProfiles,slug)?unitProfiles[slug]:(await tableData('unit-pages'))[slug];
    if(profile){
      const page=catalog.get(slug)||{slug,title:unit.name};
      const custom=Boolean(groupFor(page))||isTestVariant(page);
      await profileSections(profile,custom,slug,'','','','',(entry,markup)=>{
        const id=entry.ability.gameEffects?.abilityId||entry.raw?.abilityId;
        if(id&&!reports.has(id))reports.set(id,{name:cleanReportText(entry.ability.name),markup});
      });
    }
    return reports;
  })().catch(error=>{formationDossierCache.delete(slug);throw error;});
  formationDossierCache.set(slug,loading);
  if(formationDossierCache.size>24)formationDossierCache.delete(formationDossierCache.keys().next().value);
  return loading;
}
function formationAbilityRows(unit,skills){
  const lineage=unit.formationAbilityIds||{};
  const localized=customKitSource[unit.workshop?.slug]||{};
  const exactSterneNames=unit.id==='UN_LW_P_STRN_10'?Object.fromEntries(Object.entries(verifiedSterneActions).map(([name,id])=>[id,name])):{};
  const resolve=original=>{
    if(!original)return null;
    const id=unit.resolvedAbilityIds?.[original]||original;
    const skill=skills[id],base=skills[original];
    if(!skill)return null;
    const name=exactSterneNames[id]||exactSterneNames[original]||abilityNames[id]||localized[id]?.name||
      (skill.name!==id?skill.name:null)||(base?.name!==original?base?.name:null);
    return {id,original,name,data:skill.data};
  };
  const main=(lineage.mainActives||[]).map(resolve).filter(Boolean);
  const buffs=main.filter(row=>row.data.eff_type===4);
  const shishi=unit.id==='UN_LW_P_STRN_10'?resolve('SK_LW_STRN_10_S_2'):null;
  return [
    ['Party Buff',buffs.filter(row=>[2,10].includes(row.data.target)&&row.id!==shishi?.id)],
    ['Self Buff',shishi?[shishi]:buffs.filter(row=>row.data.target===0)],
    ['J25',(lineage.j25||[]).map(resolve).filter(Boolean)],
    ['Limit Burst',[resolve(lineage.limit)].filter(Boolean)]
  ];
}
const partySlotRemove=(number,field,label,hasItem,placement)=>'<button type="button" class="loadout-remove-x '+placement+'" data-party-remove-slot="'+number+
  '" data-party-remove-field="'+field+'" aria-label="'+e('Remove '+label)+'" title="'+e('Remove '+label)+'"'+(hasItem?'':' hidden')+'>×</button>';
const formationTypePenetrations=new Set(['slash-pen','pierce-pen','strike-pen','missile-pen','magic-pen']);
function visiblePartyCombatStat(key,row,kitPens){
  return !key.endsWith('-pen')||Boolean(kitPens?.has(key)&&
    (formationTypePenetrations.has(key)||Number.isFinite(row?.value)&&row.value!==0));
}
// Formation shows only penetration that matches an equipped HP-damaging ability.
function formationKitPenetrations(member,skills,effects,visionActions=[]){
  const unit=member.items.unit;
  const selectedSubjob=member.combat?.subjob?.id||unit.jobs?.[0]?.id;
  const subIndex=unit.jobs?.findIndex(job=>job.id===selectedSubjob)+1;
  const attackTypePen={1:'slash-pen',2:'pierce-pen',3:'strike-pen',4:'missile-pen',5:'magic-pen'};
  const accessible=new Set(),visited=new Set();
  function include(id,record){
    if(!record||visited.has(id))return;
    visited.add(id);
    const d=record.data;
    if(abilityDamageModifier(d)>0&&!d.eff_dst){
      if(attackTypePen[d.atk_det])accessible.add(attackTypePen[d.atk_det]);
      if(d.atk_type===1){accessible.add('def-pen');accessible.add('physical-dr-pen');}
      if(d.atk_type===2){accessible.add('spr-pen');accessible.add('magic-dr-pen');}
      // Native resistance lane, independent of piercing and visual target count.
      accessible.add(nativeAttackResistanceClass(d)==='area'?'area-pen':'unit-pen');
    }
    for(const buffId of record.effectIds?.self||[])
      for(const row of sourceEffectFields(effects[buffId]))
        if(row.type===512&&row.calc===30&&row.linkedId)include(row.linkedId,skills[row.linkedId]);
  }
  for(const original of unit.archive?.abilityIds||unit.abilityIds||[]){
    const id=unit.resolvedAbilityIds?.[original]||original;
    const skill=skills[id]||skills[original],data=skills[original]?.data||skill?.data;
    if(!data)continue;
    const job=unit.abilityJobIndices?.[original];
    // Do not advertise a penetration just for a Normal Attack or unequipped subjob.
    const active=data.type===1&&(data.slot===6||data.slot===1&&job===1||data.slot===2&&job===subIndex);
    if(active||member.combat?.reaction?.id===id)include(id,skill);
  }
  for(const {id} of visionActions)include(id,skills[id]);
  return accessible;
}
function renderCalcPartyStats(member,report,skills,effects){
  if(!report)return '';
  const stats=new Map(report.stats.map(row=>[row.key,row]));
  const abbreviations={hit:'ACC',avd:'EVADE',crt:'CRIT',crta:'CEVA',dmax:'Dmg Limit','reaction-block':'Reaction Block',mov:'MOVE',jmp:'JUMP',range:'Range',
    'physical-dr':'Phys DR','magic-dr':'Magic DR','def-pen':'DEF PEN','spr-pen':'SPR PEN','unit-pen':'Unit PEN','area-pen':'Area PEN',
    'slash-pen':'Slash PEN','pierce-pen':'Pierce PEN','strike-pen':'Strike PEN','missile-pen':'Missile PEN','magic-pen':'Magic PEN',
    'physical-dr-pen':'Phys DR PEN','magic-dr-pen':'Magic DR PEN'};
  const kitPens=formationKitPenetrations(member,skills,effects);
  const groups=[
    ['Core stats',['hp','mp','ap','atk','mag','def','mnd','spd','hit','avd','crt','crta','mov','jmp','range','dmax'].filter(key=>showWorkshopPrimaryStat(key,workshopPrimaryRole(member.raw.unit)))],
    ['Attack resistances',['asl','api','abl','ash','ama','uar','aar','physical-dr','magic-dr']],
    ['Elemental resistances',['efi','eic','ewi','eea','eth','ewa','esh','eda']],
    ['Piercing',Object.keys(permanentCombatLabels).filter(key=>key.endsWith('-pen')&&visiblePartyCombatStat(key,stats.get(key),kitPens))]
  ];
  return groups.filter(([,keys])=>keys.length).map(([group,keys])=>'<div class="party-calc-stat-group"><h3>'+group+'</h3><dl>'+
    keys.map(key=>{
      const stat=stats.get(key),value=stat?.value,name=stat?.name||permanentResLabels[key]||permanentCombatLabels[key]||statLabels[key]||key;
      const amount=Number.isFinite(value)?(stat.estimated?'≈':'')+value.toLocaleString('en-US')+(['physical-dr','magic-dr'].includes(key)?'':stat.unit||''):'—';
      return '<div data-calc-stat="'+key+'"><dt title="'+e(name)+'">'+e(abbreviations[key]||name)+'</dt><dd'+(value<0?' class="is-negative"':'')+'>'+e(amount)+'</dd></div>';
    }).join('')+'</dl></div>').join('');
}
function partyStylePath(formationView,params){
  const target=new URLSearchParams(params);
  if(formationView)target.set('style','calc');else target.delete('style');
  return (formationView?'/unit-builder':'/party-formation')+(target.size?'?'+target:'');
}
function formationEquippedEffectBoxes(item,field,member,context,skills,effects){
  if(!context)return {};
  const {rules,cardRecords,units,jobNames}=context;
  const gear=partyRollFields.includes(field),card=field==='card1'||field==='card2';
  if(!gear&&!card)return {};
  const direct=[],limited=[],partyAbility=[],seen=new Set();
  const add=(name,conditionId,condition,trigger='',party=false)=>{
    if(!name)return;
    const groups=cardConditionGroups(condition).map(weaponGroupLabel).filter(Boolean);
    const jobs=[...new Set([
      ...((condition?.jobs||[]).map(id=>playerArchiveName(jobNames.get(id),'Unnamed eligible job'))),
      ...(groups.length?groups.map(name=>name+' (main job)'):(condition?.mainjobs||[]).map(id=>(playerArchiveName(jobNames.get(id),'Unnamed eligible job'))+' (main job)'))
    ])];
    const mode=condition?.scope?partyModeName(condition.scope):'';
    const buckets=[
      ...(condition?.units||[]).map(id=>playerArchiveName(units[id]?.name,'Unnamed eligible unit')),
      ...(party?[]:jobs),
      ...(condition?.elem||[]).map(id=>elements[id-1]).filter(Boolean),
      ...(!party&&mode?[mode]:[]),
      ...(condition?.births?.length?['Origin restriction']:[])
    ];
    const tags=[...new Set(buckets)];
    const tagArt=Object.fromEntries([
      ...(condition?.units||[]).map(id=>[playerArchiveName(units[id]?.name,'Unnamed eligible unit'),partyUnitPortrait(units[id])]),
      ...(condition?.jobs||[]).map(id=>[playerArchiveName(jobNames.get(id),'Unnamed eligible job'),inlineMainJobArt({id})]),
      ...(groups.length?groups.map(name=>{
        const base=Object.keys(workshopJobGroups.labels).find(code=>weaponGroupLabel(code)===name);
        return [name+' (main job)',base?'/art/job-group-'+base.toLowerCase()+'.webp':''];
      }):(condition?.mainjobs||[]).map(id=>[playerArchiveName(jobNames.get(id),'Unnamed eligible job')+' (main job)',inlineMainJobArt({id})]))
    ].filter(([,art])=>art));
    if(conditionId&&!tags.length&&!(party&&(jobs.length||mode)))tags.push('Restricted recipients');
    const line=trigger?name+' · '+trigger:name,key=JSON.stringify([party,line,tags,party?jobs:[],party?mode:'']);
    if(seen.has(key))return;seen.add(key);
    (party?partyAbility:conditionId?limited:direct).push({line,tags,tagArt,...(party?{jobs,mode}:{})});
  };
  if(gear){
    const tier=Number(member.params.get(teamKey(member.number,field)+'-tier'))===1?0:1;
    const privatePassive=item.formationTestPassive;
    const sourceExpansion=item.formationTestGearExpansion||rules.gear[item.id];
    const tierEntries=privatePassive?[privatePassive.entry,...(sourceExpansion?.[tier]||[])]:sourceExpansion?.[tier]||[];
    for(const [index,[id,rows,targetBuffs]] of tierEntries.entries()){
      const skill=skills[id],kind=skill?.data?.type;
      if(Number.isFinite(kind)&&kind!==3&&kind!==6)continue;
      const cond=item.data.passives_condition?.[index];
      const definition=privatePassive&&cond===privatePassive.condition.iname?{...privatePassive.condition,units:privatePassive.condition.units.map(id=>id===privatePassive.owner?member.items.unit.id:id)}:cond&&rules.gearConditions[cond];
      let found=false;
      for(const [type,calc,value,conditional,buff,linkedTrigger,hasLinkedChildren] of gearDisplayEffectRows(rows,targetBuffs,skills,effects)){
        if(value===0&&!conditional)continue;
        const label=gearNativeStatusOperation(type,calc)||teamEffectLabel(type,calc)||spellEffectName(type,calc)||gearOtherEffects[type]||(type===371?'Area Attack Evasion Rate':null);
        const source=effects[buff];
        if(buff==='BUFF_LW_SPE_STRN_10_1'&&type===509){add('Removes Haste on hit',cond,definition);found=true;continue;}
        if(!label)continue;
        const numeric=Number.isFinite(value)&&([1,2,3].includes(calc)||gearOtherPercent.has(type))&&!gearNamedStatus.has(type);
        add(label+(numeric?' '+teamEffectString(type,gearOtherPercent.has(type)?2:calc,value):''),cond,definition,
          linkedTrigger||gearHpThreshold(type,calc,source?.data,targetBuffs.includes(buff))||(conditional||targetBuffs.includes(buff)?'In battle · conditional':''));
        found=true;
      }
      if(!found){
        const description=cleanReportText(skill?.description||'');
        if(description&&!/^(?:Equipment Item |[A-Z0-9_]+$)/.test(description))add(description,cond,definition);
        else if(skill?.name&&skill.name!==id)add(skill.name,cond,definition);
      }
    }
  }else{
    for(const row of cardRecords[item.id]?.effects||[]){
      const party=row.scope.includes('party');
      if(!party&&!row.scope.includes('bestowed'))continue;
      if(field==='card2'&&row.mainCardOnly)continue;
      const sub=field==='card2'&&Number.isFinite(row.value);
      const amount=sub?subCardPreviewValue(row,rules,member.elder,!party):row.value;
      const note=row.trigger?(row.triggerLabel||'In battle · conditional'):sub&&amount===null?'Sub value not recorded':row.triggerLabel||'';
      add(cardEffectDisplay({...row,value:amount}),row.conditionId,rules.cardConditions[row.conditionId],note,party);
    }
  }
  return {bestowed:direct,limitedBestowed:limited,
    ...(field==='gear3'&&item.abilityIds.some(id=>equipmentGrantedAction(item,skills[id]))?
      {targetingLink:'/equipment/'+encodeURIComponent(item.id)+'#active-abilities'}:{}),
    ...(card?{partyAbility,partyAbilityNote:field==='card2'?'Sub Card values at the applicable rank.':''}:{})};
}
function formationBuffContext(unit,slot,permanent,actionIds){
  const basic={},current={};
  for(const row of permanent?.stats||[]){
    const cols=permanentStatColumns(row);
    if(Number.isFinite(cols.basic))basic[row.key]=cols.basic;
    if(Number.isFinite(row.value))current[row.key]=row.value;
  }
  const lineage=unit.formationAbilityIds,mainIds=[...(lineage?.mainActives||[]),lineage?.limit]
    .filter(Boolean).map(id=>unit.resolvedAbilityIds?.[id]||id);
  return {unit:unit.id,label:teamName(unit),slot,basic,current,...(actionIds?{actionIds}:{}),
    ...(unit.formationEffectiveBuffs?.length?{effectiveBuffs:unit.formationEffectiveBuffs,mainIds}:{}),
    jobs:(unit.jobs||[]).map(({id,name})=>({id,name}))};
}
function formationBuffTrigger(unit,index,permanent){
  return '<button type="button" class="button client-enamel stats-active-buffs" data-formation-active-buffs="'+
    e(JSON.stringify(formationBuffContext(unit,index,permanent)))+
    '" aria-haspopup="dialog" aria-controls="formation-active-buff-dialog">Active Buffs</button>';
}
function formationSourceReference(item,field){
  if(field==='unit'){
    const slug=item.workshop?.slug;
    return slug&&catalog.has(slug)?{href:pathFor({slug}),label:'Unit dossier'}:null;
  }
  const reference=field==='esper'?['espers','Esper reference']:
    field==='card1'||field==='card2'?['vision-cards','Vision Card reference']:
    ['equipment','Equipment reference'];
  return {href:'/'+reference[0]+'/'+encodeURIComponent(item.id),label:reference[1]};
}
const formationStatIcons={
    'reaction-block':'stat-reaction-block.svg',
    cpo:'native-condition-poison.webp',cbl:'native-condition-blinded.webp',csl:'native-condition-sleep.webp',cmu:'native-condition-mute.webp',cpa:'native-condition-paralysis.webp',ccf:'native-condition-confusion.webp',cch:'native-condition-charm.webp',cpe:'native-condition-petrification.webp',cfr:'native-condition-frog.webp',csw:'native-condition-slow.webp',cst:'native-condition-stop.webp',stn:'native-condition-stan.webp',cdm:'native-condition-dontmove.webp',cda:'native-condition-dontaction.webp',cbe:'native-condition-berserk.webp',cdo:'native-condition-doom.webp',cur:'native-condition-curse.webp',frz:'native-condition-frozen.webp',
    efi:'fire_32.webp',eic:'ice_32.webp',ewi:'wind_32.webp',eea:'earth_32.webp',eth:'lightning_32.webp',ewa:'water_32.webp',esh:'light_32.webp',eda:'dark_32.webp',
    'attack-slash':'native-attack-slash.webp','attack-pierce':'native-attack-pierce.webp','attack-strike':'native-attack-strike.webp',
    'attack-missile':'native-attack-missile.webp','attack-magic':'native-attack-magic.webp',
    mov:'native-mov.webp',jmp:'native-jmp.webp',range:'stat-range.svg',dmax:'stat-dmax.svg',
    'healing-power':'stat-healing-power.svg','man-eater':'stat-man-eater.svg',
    hp:'materia-set-hp.png',mp:'materia-set-tp.png',ap:'materia-set-ap.png',atk:'materia-set-atk.png',
    mag:'materia-set-mgk.png',spd:'materia-set-spd.png',dex:'materia-set-dex.png',luk:'materia-set-lck.png',
    def:'materia-set-df.png',mnd:'materia-set-mdf.png',hit:'materia-set-hit.png',avd:'materia-set-avo.png',
    crt:'materia-set-crt.png',crta:'materia-set-cav.png','def-pen':'stat-def-pen.svg','spr-pen':'stat-spr-pen.svg',
    asl:'res-slash.webp',api:'res-pierce.webp',abl:'res-blow.webp',ash:'res-shot.webp',ama:'res-magic.webp',
    'slash-pen':'stat-slash-pen.svg','pierce-pen':'stat-pierce-pen.svg','strike-pen':'stat-strike-pen.svg','missile-pen':'stat-missile-pen.svg','magic-pen':'stat-magic-pen.svg',
    'physical-dr':'defense-physical-truststone.svg','magic-dr':'defense-magic-truststone.svg',
    'physical-dr-pen':'stat-physical-dr-pen.svg','magic-dr-pen':'stat-magic-dr-pen.svg',
    uar:'defense-unit-truststone.svg',aar:'defense-area-truststone.svg',
    'unit-pen':'stat-unit-pen.svg','area-pen':'stat-area-pen.svg'
};

function formationStatIcon(key){
  const icon=formationStatIcons[key];
  return icon?'<img class="formation-stat-icon" src="/art/'+icon+'" alt="" width="16" height="16" loading="lazy" decoding="async">':'';
}
function renderPartyFormationCard(member,permanent,skills,effects,reports,bestowedContext,compactQuest=false,standardFormation=false,betaLayers=false){
  const unit=member.items.unit,art=partyUnitPortrait(unit);
  const bestowedId='formation-bestowed-'+member.number;
  const unitBestowed=unit?'<button type="button" class="button client-enamel formation-bestowed-open" data-formation-bestowed-open aria-haspopup="dialog" aria-controls="'+bestowedId+'">Bestowed effects</button>'+
    '<dialog id="'+bestowedId+'" class="client-stats-dialog formation-bestowed-dialog" closedby="any" aria-labelledby="'+bestowedId+'-title"><div class="client-modal-title"><h2 id="'+bestowedId+'-title">'+e(teamName(unit))+' · Bestowed effects</h2><button type="button" class="button client-enamel" data-formation-bestowed-close autofocus>Close</button></div>'+
    '<div class="party-stats-body">'+renderFormationUnitBestowed(member,bestowedContext.equipment,bestowedContext.rules,skills,effects,bestowedContext.mode,bestowedContext.gearDiscoveries,bestowedContext.equippedGear)+'</div></dialog>':'';
  const details='<button type="button" class="button client-enamel" data-party-formation-stats="'+member.number+'">Stats Details</button>';
  const editTarget=field=>' data-party-formation-edit="'+member.number+'" data-party-formation-field="'+field+'" aria-haspopup="dialog"';
  const editControl=(field,label)=>'<button type="button" class="button client-enamel"'+editTarget(field)+'>'+e(label)+'</button>';
  const name=e(unit?teamName(unit):'Empty slot');
  const rarity=unit?itemRarities[unit.rarityId]:null;
  const portrait=art?'<img src="'+e(art)+'" width="88" height="88" alt="">':'<span class="formation-portrait-empty" aria-hidden="true">♙</span>';
  const unitAction=e(unit?'Change Unit '+member.number+': '+teamName(unit):'Choose Unit '+member.number);
  const element=elements[(unit?.elementIds?.[0]||0)-1];
  const jobTags=rosterPortraitGroup(unit);
  const identityBadges=(element||jobTags)?'<span class="formation-nameplate-badges">'+
    (element?'<img class="formation-nameplate-element" src="/art/'+e(element.toLowerCase())+'_32.webp" width="24" height="24" alt="'+e(element)+'">':'')+
    (jobTags?'<span class="formation-nameplate-jobs">'+jobTags+'</span>':'')+'</span>':'';
  const buildLabel=e(unit?teamName(unit)+' unit builds':'Load a saved build into empty slot '+member.number);
  const buildButton='<button type="button" class="formation-unit-name" data-open-unit-builds="'+member.number+'" aria-haspopup="dialog" aria-label="'+buildLabel+'" title="Unit builds">'+(unit?inlineReferenceMarkup(teamName(unit),art):name)+'</button>';
  const actionGrants=unit?['card1','card2'].flatMap(field=>{
    const item=member.items[field],card=item&&bestowedContext.cardRecords[item.id];
    return card&&!member.invalid?.includes(field)&&!member.loadoutConflicts?.[field]?pickerCardGrantedActions(card,unit,bestowedContext.rules,bestowedContext.battleModes).map(x=>({...x,source:{kind:'vision-card'}})):[];
  }):[];
  if(unit){
    for(const field of ['gear1','gear2','gear3']){
      const item=member.items[field];
      if(item&&!member.invalid?.includes(field)&&!member.loadoutConflicts?.[field])
        for(const id of item.abilityIds??[])if(equipmentGrantedAction(item,skills[id]))actionGrants.push({id,source:{kind:'equipment',slot:field,name:teamName(item)}});
    }
    const esper=member.items.esper&&!member.invalid?.includes('esper')&&!member.loadoutConflicts?.esper?esperEvocation(member.items.esper):null;
    if(esper)actionGrants.push({id:esper.id,name:esper.name,source:{kind:'esper',name:teamName(member.items.esper)}});
  }
  const actionIds=unit?[...formationDamageActions(member,skills,actionGrants)].map(x=>x.record.id):[];
  const betaProvides=betaLayers&&unit&&bestowedContext.betaEchoes?formationNativeCoverage(unit,skills,effects,bestowedContext.mode,bestowedContext.betaEchoes(unit)):null;

  const betaKit=betaProvides?(()=>{
    const moves=formationCoverageMoves(unit,skills,effects,bestowedContext.betaEchoes(unit));
    return ' data-beta-kit="'+e(JSON.stringify({known:betaProvides.known,rows:[...betaProvides.removals].map(([key,move])=>{
      const m=moves.get(key),same=Boolean(m&&move.startsWith(m.name)),record=same?skills[m.id]:null,d=record?.data;
      const isLenna=key==='seal:protect'&&m?.id==='SK_FF5_LENA_M_3_B'&&d?.target===10&&d?.selfsel===1&&
        record.effectIds?.target?.includes('BUFF_FF5_LENA_M_3_B_T_2');
      return {key,move,label:formationCoverageLabels[key],source:same?m.name:null,
        timing:same?(m.trigger==='buff, then hit'?'On hit':m.trigger|| (m.before?'Before hit':null)):null,
        turns:same&&Number.isInteger(m.turns)&&m.turns>0?m.turns:null, audience:isLenna?'Lenna’s attacks only':null};
    })}))+'"';
  })():'';

  const betaBuildLayers=betaLayers&&unit?' data-beta-dossier="'+e(unit.workshop?.slug||'')+'" data-beta-build-layers="'+e(JSON.stringify({
    esper:member.boardReport?.valid?{spent:member.boardReport.spent,unresolved:member.boardReport.unresolved.length,rows:member.boardReport.totals.map(x=>[x.name,boardEffectValue(x.type,x.calc,x.value)])}:null,
    truststones:member.trustTmr?{rows:[
      ...Object.entries(member.trust?.stats||{}).flatMap(([key,value])=>Number.isFinite(value)&&value!==0?[[statLabels[key]||key,(value>0?'+':'')+value]]:[]),
      ...(member.trust?.sets||[]).flatMap(x=>x?.name?[[x.name,'Set bonus']]:[]),
      ...(member.trust?.perks||[]).flatMap(x=>x?.name?[[x.name,'Equipped perk']]:[])
    ]}:null
  }))+'"':'';
  const buffContext=unit?' data-formation-buff-context="'+e(JSON.stringify(formationBuffContext(unit,member.number,permanent,actionIds)))+'"':'';
  const headerActions=unit?'<div class="formation-header-actions" role="group" aria-label="Unit '+member.number+' actions">'+
    '<button type="button" class="button client-enamel" data-formation-move="'+member.number+'" aria-haspopup="dialog" aria-label="Move slot" title="Move slot"><span aria-hidden="true">⇆</span></button>'+
    '<button type="button" class="button client-enamel" data-party-remove-slot="'+member.number+'" data-party-remove-field="unit" aria-label="Remove unit and loadout" title="Remove unit and loadout"><span aria-hidden="true">×</span></button></div>':'';
  const banner='<div class="formation-card-title formation-nameplate'+(headerActions?' formation-nameplate-with-actions':'')+'"'+buffContext+betaKit+betaBuildLayers+'><h2><span class="formation-unit-heading"><small>Unit '+
    member.number+'</small>'+
    (rarity?'<img class="formation-nameplate-rarity" src="/art/'+e(rarity)+'_32.webp" width="32" height="32" alt="'+e(rarity)+'">':'')+
    buildButton+identityBadges+'</span></h2>'+headerActions+'</div>';
  const pickerData=payload=>payload?' data-formation-equipped-stats="'+e(JSON.stringify(payload))+'"':'';
  const portraitStats=unit?{name:teamName(unit),variant:unit.jobs?.[0]?.name,art,
    title:'Current unit',reference:formationSourceReference(unit,'unit'),
    stats:(permanent?.stats||[]).filter(row=>['hp','atk','mag','def','mnd','spd','dex','luk','hit','avd','mov','jmp'].includes(row.key)&&Number.isFinite(row.value))
      .map(row=>[statLabels[row.key]||row.name,row.value])}:null;
  const portraitPanel='<div class="formation-portrait-panel"><button type="button" class="formation-unit-action formation-portrait-action"'+editTarget('unit')+pickerData(portraitStats)+
    ' aria-label="'+unitAction+'">'+portrait+(unit?'':'<span class="formation-empty-action">Choose unit</span>')+'</button></div>';
  if(!unit)return banner+portraitPanel;
  const stats=new Map(permanent.stats.map(row=>[row.key,row]));
  const primaryStats=['atk','mag'].filter(key=>showWorkshopPrimaryStat(key,workshopPrimaryRole(member.raw.unit)));
  const bothAttacks=primaryStats.length>1;
  const recovery=formationRecoveryEvidence(unit,skills,effects);
  const recoveryRoles=formationDisplayRoles(unitKitDeclaration(unit,skills,effects,unit.id).role,recovery);
  const heals=recoveryRoles.includes('healer'),dual=heals&&recoveryRoles.includes('dps');
  const healingRelevant=heals||recovery.sustain>0;
  const showReaction=!heals||dual;
  const recoveryBox=standardFormation&&dual?'<div class="formation-recovery-role-box"><strong>Healing / Damage</strong><small>'+
    recovery.heals+' ally heal'+(recovery.heals===1?'':'s')+' · '+recovery.mainHeals+' Main Job · '+recovery.limitHeals+' Limit Burst</small></div>':'';
  // The compact standard Formation grid has two columns. Keep opposed stats
  // adjacent, and put the two hit-formula attributes immediately below them.
  const coreFamilies=standardFormation?[
    ['Resources',['hp','mp','ap']],
    ['Offense',primaryStats],
    ['Defense',['def','mnd',...(healingRelevant?['healing-power']:[]),...(showReaction?['reaction-block']:[])]],
    ['Hit and critical stats',['hit','avd','crt','crta','luk','dex']],
    ['Timing and movement',['spd','mov','jmp']]
  ]:[['Core stats',['hp','spd','mp','ap',...primaryStats,...(bothAttacks?[]:['def']),'luk',...(bothAttacks?['def']:[]),
    'hit','mnd','avd','crt','crta','mov','jmp','range','dmax',...(healingRelevant?['healing-power']:[])]]];
  const core=coreFamilies.flatMap(([,keys])=>keys);
  const abbreviations={...(standardFormation?{dex:'DEX'}:{}),hit:'ACC',avd:'EVADE',crt:'CRIT',crta:'CEVA',uar:'UNIT RES',aar:'AREA RES',dmax:'Dmg Limit',
    'def-pen':'DEF PEN','spr-pen':'SPR PEN','unit-pen':'UNIT PEN','area-pen':'AREA PEN','physical-dr':'PHYS DR','magic-dr':'MAG DR',
    asl:'SLASH RES',api:'PIERCE RES',abl:'STRIKE RES',ash:'MISSILE RES',ama:'MAGIC RES',
    'slash-pen':'SLASH PEN','pierce-pen':'PIERCE PEN','strike-pen':'STRIKE PEN','missile-pen':'MISSILE PEN','magic-pen':'MAGIC PEN',
    'physical-dr-pen':'PHYS DR PEN','magic-dr-pen':'MAG DR PEN'};
  const combatPairs=[
    ['asl','slash-pen'],['api','pierce-pen'],['abl','strike-pen'],['ash','missile-pen'],['ama','magic-pen'],
    ['physical-dr','physical-dr-pen'],['magic-dr','magic-dr-pen'],['uar','unit-pen'],['aar','area-pen']
  ];
  const kitPens=formationKitPenetrations(member,skills,effects);
  const showPen=key=>visiblePartyCombatStat(key,stats.get(key),kitPens);
  const primaryPens=['def-pen','spr-pen'].filter(showPen);
  const role=unit.jobs?.[0]?.name||'Main job unavailable';
  const cost=Number.isFinite(unit.cost)?String(unit.cost):'—';

  const tiles=teamFields.slice(1).map((field,i)=>{
    const item=member.items[field];
    const kind=i<3?'equipment':i===3?'espers':'vision-cards';
    const catalogArt=item?catalogIcon(kind,item.formationTestAppearanceSource||item.id):null;
    const art=field==='esper'&&catalogArt?.startsWith('/art/esper-archive-')?
      catalogArt.replace('/art/esper-archive-','/art/formation-esper-'):catalogArt;
    const label=['Gear 1','Gear 2','TMR','Esper','Main Card','Sub Card'][i];
    const type=item&&i<3?equippedTypeSummary(member,field):'';
    const name=item?[teamName(item),type].filter(Boolean).join(' · '):'Not equipped';
    const valid=item&&!member.loadoutConflicts?.[field]&&(i>=3||gearFitsSlot(item,field));
    const stage=i===3?item?.variants?.[member.esperStage-1]:null;
    const cardTag=i>=4&&item?.data.mastery_id?'Holo Mastery':'';
    const types=valid&&standardFormation&&i<3?equipmentTypeOptions(item):[];
    const equippedStats=valid?{
      itemId:item.id,wearer:member.invalid?.includes(field)?null:{name:teamName(unit),art:partyUnitPortrait(unit),slot:member.number,field},
      name:teamName(item),variant:i===3?(stage?.label||''):i>=4?cardTag:type==='Type not set'?'':type,art,
      title:i===3?'Equipped Esper':i>=4?'Equipped Vision Card':'Equipped item',
      reference:formationSourceReference(item,field),
      ...(types.length>1?{typeEditor:{
        equippedValue:member.input[field],
        current:member.selectedTypes[field]?item.id+':'+member.selectedTypes[field]:'',
        options:types.map(row=>({label:row.label,value:item.id+':'+row.id}))
      }}:{}),
      ...formationEquippedEffectBoxes(item,field,member,bestowedContext,skills,effects),
      stats:Object.entries(i===3?(stage?.stats||{}):teamRaw(item,member.params,teamKey(member.number,field)))
        .filter(([key,value])=>statLabels[key]&&Number.isFinite(value)&&value!==0)
        .map(([key,value])=>[statLabels[key],value])
    }:null;
    return '<li><button type="button" class="formation-slot-action"'+(i<3&&equippedStats?.wearer?' draggable="true" title="Drag to move. Shift-click to copy."':'')+editTarget(field)+
      pickerData(equippedStats)+
      ' aria-label="'+e('Change '+label+' for '+teamName(unit)+': '+name)+'">'+(art?'<img src="'+e(art)+'" width="52" height="52" alt="">':'<span class="formation-slot-empty'+(item?'':' formation-slot-unfilled')+'" aria-hidden="true">'+(item?'◇':'+')+'</span>')+
      (i>=3||unit.formationWorkbenchReport?'<small>'+label+'</small>':'')+'</button>'+
      (item?partySlotRemove(member.number,field,label,true,'formation-remove-x'):'')+'</li>';
  });
  const rows=formationAbilityRows(unit,skills);
  if(unit.formationDraftActions){
    const listed=new Set(rows.flatMap(([,entries])=>entries.map(entry=>entry.id)));
    const extra=[...formationDamageActions(member,skills)].filter(({record})=>
      unit.formationDraftActions.includes(record.id)&&!listed.has(record.id));
    if(extra.length)rows.push(['Active TEST actions',extra.map(({record,name})=>({id:record.id,name}))]);
  }
  if(betaLayers||unit.formationWorkbenchReport){
    const shown=new Set(rows.flatMap(([,records])=>records.flatMap(row=>[row.id,row.original])));
    const granted=actionGrants.filter(x=>['gear1','gear2','gear3'].includes(x.source.slot)||x.source.kind==='esper');
    for(const action of granted)shown.add(action.id);
    const ordinaryGrants=granted.filter(x=>['gear1','gear2'].includes(x.source.slot));
    for(const [label,items] of [['TMR Ability',granted.filter(x=>x.source.slot==='gear3')],['Esper Evocation',granted.filter(x=>x.source.kind==='esper')],...(ordinaryGrants.length?[['Equipment Abilities',ordinaryGrants]]:[])]){
      const byId=new Map(items.map(x=>[x.id,x]));
      rows.push([label,[...byId.values()].map(x=>({id:x.id,name:x.name||skills[x.id]?.name,granted:x}))]);
    }
    const attacks=[...formationDamageActions(member,skills,actionGrants)].filter(({record})=>record?.id&&!shown.has(record.id)).map(({record})=>({id:record.id,name:record.name}));
    for(const row of attacks)shown.add(row.id);
    rows.push(['Attacks',attacks],['Other archived abilities · reference', [...reports].filter(([id])=>!shown.has(id)&&!unit?.formationDraftOriginals?.includes(id)).map(([id,report])=>({id,name:report.name}))]);
  }
  const abilityButtons=records=>records.map(skill=>{
    let report=unit?.formationDraftActions?.includes(skill.id)?null:reports.get(skill.id)||reports.get(skill.original);
    if(!report&&skill.name&&(skill.granted||unit?.formationDraftActions?.includes(skill.id))){
      const record=skills[skill.id],description=record?.description;
      const facts=record?sourceAbilityReport(record,skills,effects):null;
      const privateAction=unit?.formationDraftActions?.includes(skill.id)||record?.formationPrivateGearGrant;
      const nativeCost=privateAction?
        [record.data.cost_ap!=null?record.data.cost_ap+' AP':'',record.data.cost_mp!=null?record.data.cost_mp+' TP':''].filter(Boolean).join(' · '):'';
      const testLabel=nativeCost?'Active TEST action · '+nativeCost:'Active TEST action';
      report={name:skill.name,markup:'<div class="profile-ability client-ability-report"><div class="ability-heading"><h3>'+e(skill.name)+'</h3></div><p>'+e(skill.granted?.source.name||testLabel)+'</p>'+(privateAction?
        catalogAbilityDescription(record,facts,description).replace('Archive values','TEST values')+
        (record.workbenchBarrierAim||cardActionTargeting(record.data,{strict:true,description}))+
        '<p>TEST targeting shown for this draft. Exact in-game outcome unverified.</p>':
        catalogAbilityDescription(record,facts,description)+(record?.data?cardActionTargeting(record.data,{strict:true,description}):''))+'</div>'};
    }
    if(!report)return skill.name?'<span class="formation-report-empty" title="No matching report on the unit page">'+e(skill.name)+'</span>':'';
    return '<button type="button" data-party-ability="'+e(report.name)+'"'+(betaLayers&&skill.granted?' data-beta-granted-action="'+e(skill.id)+'"':'')+' aria-haspopup="dialog">'+e(report.name)+'</button>'+
      '<template data-party-ability-description>'+report.markup+'</template>';
  }).join('');
  const reportRows=entries=>'<dl class="formation-ability-report" aria-label="Ability report rows">'+
    entries.map(([label,records])=>'<div><dt>'+e(label)+'</dt><dd>'+(abilityButtons(records)||
      '<span class="formation-report-empty">'+(records.length?'Report unavailable':'None recorded')+'</span>')+'</dd></div>').join('')+'</dl>';
  const archiveLabel='Other archived abilities · reference';
  const archiveRows=rows.filter(([label])=>label===archiveLabel);
  const archiveCount=archiveRows.reduce((count,[,records])=>count+records.length,0);
  const abilities=unit.formationWorkbenchReport?
    '<div class="formation-ability-menu"><button type="button" class="button client-enamel" data-formation-ability-picker="'+e(teamName(unit))+
    '" aria-haspopup="dialog">Ability report</button><template data-formation-ability-picker-content>'+
    reportRows(rows.filter(([label])=>label!==archiveLabel))+
    (archiveCount?'<details class="formation-ability-archive"><summary>Archived abilities · '+archiveCount+'</summary>'+reportRows(archiveRows)+'</details>':'')+
    '</template></div>':
    '<details class="formation-ability-menu"><summary class="button client-enamel">Ability report</summary>'+reportRows(rows)+'</details>';
  const combatTile=field=>{
    if(!member.combatChoices[field].length)return '';
    const label=partyCombatLabels[field],value=member.combat[field]?.name||'Not set';
    return loadoutTile(field,label,value,'◇',field==='subjob'?inlineMainJobArt(member.combat[field]):'');
  };
  const loadoutTile=(field,label,value,icon,art='')=>'<li><button type="button" class="button client-enamel"'+
    editTarget(field)+(field.startsWith('support')?' data-equipped-passive-inspect aria-keyshortcuts="Shift+F10 ContextMenu"':'')+'>'+
    (art?inlineReferenceMarkup(value,art):'<span class="formation-passive-icon" aria-hidden="true">'+icon+'</span><span>'+e(value)+'</span>')+' <small>'+e(label)+'</small></button></li>';
  const loadoutTiles=combatTile('subjob')+(member.supportChoices.length?partySupportFields.map((field,i)=>
    loadoutTile(field,'Support '+(i+1),member.supports[i]?.name||'Choose a passive','✦')).join(''):'')+combatTile('reaction');
  const formationLoadout=loadoutTiles?'<ul class="formation-supports" aria-label="Ability loadout">'+loadoutTiles+'</ul>':'';
  const renderStat=(key,showDelta,side='',canonical=false)=>{
    const stat=stats.get(key),value=stat?.value;
    const delta=showDelta?permanentStatColumns(stat).delta:null;
    const name=(key==='dmax'?'Dmg Limit':stat?.name)||statLabels[key]||permanentResLabels[key]||permanentCombatLabels[key]||permanentSheetExtraLabels[key]||(key==='range'?'Range':key);
    const short=canonical?null:abbreviations[key],negative=Number.isFinite(value)&&value<0;
    const statLabel=formationStatIcon(key)+e(short||name);
    const displayUnit=key==='physical-dr'||key==='magic-dr'?'':(stat?.unit||'');
    const shown=Number.isFinite(value)?(stat?.estimated?'≈':'')+e(value.toLocaleString('en-US')+displayUnit):
      formationTypePenetrations.has(key)?'<span aria-label="No permanent bonus recorded">—</span>':'—';
    return '<div data-stat-key="'+key+'"'+(side?' data-combat-side="'+side+'"':'')+' data-stat-status="'+(stat?.status==='verified'?'verified':Number.isFinite(value)?'partial':'unavailable')+'"><dt'+
      (short?' title="'+e(name)+'" aria-label="'+e(name)+'"':'')+'>'+statLabel+'</dt><dd'+
      (negative?' class="is-negative"':'')+
      (delta?' title="'+e((delta>0?'+':'−')+Math.abs(delta).toLocaleString('en-US')+' vs Basic')+'"':'')+'>'+shown+
      (delta>0?' <small title="Increase over Basic">+'+e((delta.toLocaleString('en-US')+displayUnit))+'</small>':delta<0?' <small class="is-negative" title="Decrease from Basic">−'+e((Math.abs(delta).toLocaleString('en-US')+displayUnit))+'</small>':'')+'</dd></div>';
  };
  const statActions=(member.items.esper?editControl('esper-affinity','Esper Affinity'):'')+details;
  const loadoutActions=(Object.keys(member.reincarnation.cap).length?editControl('reincarnation','Reincarnation'):'')+
    (member.trustTmr?editControl('truststones','Truststones'):'')+
    (member.items.esper?editControl('esper-board','Esper Board'):'');
  const inlineStats=recoveryBox+'<div class="formation-pane-title"><h3>Core stats</h3>'+
    (unit.formationWorkbenchReport?'':'<small title="Standing totals include always-on effects only. ≈ marks an estimate. Signed changes compare with this stat\'s Basic value.">≈ estimate · +/- vs Basic</small>')+'</div>'+
    coreFamilies.filter(([,keys])=>keys.length).map(([label,keys])=>
      '<dl class="formation-core'+(standardFormation?' formation-core-family':'')+'" aria-label="'+e(label)+'">'+keys.map(key=>renderStat(key,true)).join('')+'</dl>').join('')+
    '';
  const combatGroups=(list,label)=>'<dl class="formation-core formation-combat-stats formation-combat-pairs" aria-label="'+label+'">'+list.map(([res,pen])=>
    renderStat(res,res==='uar'||res==='aar','res')+(showPen(pen)?renderStat(pen,false,'pen'):'')).join('')+'</dl>';
  const primaryMarkup=primaryPens.length?'<dl class="formation-core formation-combat-stats formation-primary-pens" aria-label="Defense and spirit piercing">'+
    primaryPens.map(key=>renderStat(key,false)).join('')+'</dl>':'';
  const combatPanel=(label,content,kind)=>'<div class="formation-stat-panel formation-stat-panel-'+kind+'"><h3>'+e(label)+'</h3>'+content+'</div>';
  const combatStats=standardFormation&&!compactQuest?
    '<section class="formation-combat-strip" aria-label="Resistances and penetration">'+
    combatPanel('Attack type',combatGroups(combatPairs.slice(0,5),'Attack-type resistances and penetration'),'attack')+
    combatPanel('Damage defenses',combatGroups(combatPairs.slice(5),'Damage reduction, unit and area resistance and penetration'),'damage')+
    (primaryMarkup?combatPanel('Defense piercing',primaryMarkup,'piercing'):'')+'</section>':
    '<hr class="formation-stats-divider">'+primaryMarkup+combatGroups(combatPairs,'Resistances and matching piercing');
  const betaDetails=betaLayers?(()=>{
    const gets=key=>Number.isFinite(stats.get(key)?.value);
    const actualPen=key=>gets(key)&&stats.get(key).value>0&&kitPens.has(key);
    const native=(keys,predicate=gets,canonical=false)=>keys.filter(predicate).map(k=>renderStat(k,false,'',canonical));
    const raw=(name,value,qualifier='',source='')=>'<div data-beta-source-stat><dt><span data-beta-exact-stat>'+e(name)+'</span>'+(qualifier?' <small data-beta-condition>'+e(qualifier)+'</small>':'')+(source?' <small data-beta-provenance>'+e(source)+'</small>':'')+'</dt><dd>'+e(value)+'</dd></div>';
    const utilityRows=[['Movement & reach',['mov','jmp','range']],['Healing & reactions',['healing-power','reaction-block']],
      ['Resources & evocation',[]],['Timing',[]]];
    const utilityName=[
      /^Range(?: Bonus| Up)?$/i,
      /^(?:Healing Power|Reaction Ability Activation Rate|Reaction Block Rate)$/i,
      /^(?:Initial AP|Acquired AP|AP Consumption Reduction|Evocation Gauge Boost|AP Auto-Restore|TP Auto-Restore)$/i,
      /^(?:Attack Ability Activation Time|Non-Attack Ability Activation Time)$/i
    ];
    const extraUtilityCodes=new Map([[152,[0,'Range']], [347,[1,'Healing Power']], [190,[2,'Acquired AP']], [316,[2,'AP Consumption Reduction']],
      [191,[2,'Evocation Gauge Boost']], [151,[2,'Initial AP']], [183,[3,'Attack Ability Activation Time']], [184,[3,'Non-Attack Ability Activation Time']]]);
    const drPattern=/^(?:(?:Phys(?:ical)?|Mag(?:ic)?)\s+)?(?:Dmg|Damage) Reduction(?: for Wider Attack Area)? Piercing Rate$|^(?:Physical|Magic) Proximity(?:-Based)? Res(?:istance)? Piercing Rate$/i;
    const elementPattern=/^(Fire|Ice|Wind|Earth|Lightning|Water|Light|Dark) (?:Attack )?Res(?:istance)? Piercing Rate$/i;
    const element=elements[(unit?.elementIds?.[0]||0)-1];
    const positive=value=>typeof value==='number'?Number.isFinite(value)&&value>0:/^\+?\d+(?:\.\d+)?%?$/.test(String(value).trim())&&parseFloat(value)>0;
    const pens=[['Statistic',['def-pen','spr-pen']],['Attack type',['slash-pen','pierce-pen','strike-pen','missile-pen','magic-pen']],
      ['Element',[]],['Scale',['unit-pen','area-pen']],['Damage reduction',['physical-dr-pen','magic-dr-pen']]];
    const standingPens=pens.map(([,keys])=>native(keys,actualPen,true));
    const standingUtil=utilityRows.map(([,keys])=>native(keys));
    const conditionalPens=pens.map(()=>[]),conditionalUtil=utilityRows.map(()=>[]);
    for(const {name,amount,source} of permanent.modifiers||[]){
      if(typeof name!=='string')continue;
      const i=utilityName.findIndex(pattern=>pattern.test(name));
      if(i>=0&&!utilityRows[i][1].some(k=>gets(k)&&stats.get(k)?.name===name))standingUtil[i].push(raw(name,amount,'',source));
      const elem=elementPattern.exec(name)?.[1];
      if(elem===element&&positive(amount))standingPens[2].push(raw(name,amount,'',source));
      if(drPattern.test(name)&&positive(amount)&&/Wider|Proximity/i.test(name))standingPens[4].push(raw(name,amount,'',source));
    }
    for(const {name,value,condition,source} of permanent.conditional||[]){
      if(typeof name!=='string'||!positive(value)||!condition)continue;
      const key=partyPenetrationLabels.get(name);
      const i=key&&kitPens.has(key)?pens.findIndex(([,keys])=>keys.includes(key)):-1;
      if(i>=0)conditionalPens[i].push(raw(name,(value>0?'+':'')+value+'%',condition,source));
    }
    const relevantActions=new Set([...formationAbilityRows(unit,skills).flatMap(([,rows])=>rows.map(row=>row.id)),...actionGrants.map(({id})=>id)]);
    for(const id of relevantActions){
      const skill=skills[id],d=skill?.data;
      if(!d||d.type!==1)continue;
      const buffs=new Set([...(skill.effectIds?.self||[]),...(d.target===0&&d.selfsel===1?skill.effectIds?.target||[]:[])]);
      for(const buff of buffs)for(const field of sourceEffectFields(effects[buff])){
        if(field.linkedId||field.conditions.length||field.tags.length||!field.turns||!Number.isFinite(field.value)||field.value===0)continue;
        const name=cleanReportText(skill.name||id),qualifier=field.turns+(field.turns===1?' turn':' turns');
        const util=extraUtilityCodes.get(field.type);
        if(util&&[1,2,3,30].includes(field.calc))conditionalUtil[util[0]].push(raw(util[1],teamEffectString(field.type,field.calc,field.value),qualifier,name));
        const statKey=permanentCombatKey(field.type,field.calc);
        if(statKey&&kitPens.has(statKey)&&positive(field.value)){
          const i=pens.findIndex(([,keys])=>keys.includes(statKey));
          if(i>=0)conditionalPens[i].push(raw(permanentCombatLabels[statKey],'+'+field.value+'%',qualifier,name));
        }
        // These element names are explicitly decoded in the archive renderer.
        const elementalName=field.calc===1&&([339,345].includes(field.type)?dossierScalars[field.type]:null);
        if(elementalName&&elementPattern.exec(elementalName)?.[1]===element&&positive(field.value))
          conditionalPens[2].push(raw(elementalName,'+'+field.value+'%',qualifier,name));
      }
    }
    const list=(rows,cls='')=>'<dl class="formation-core beta-mirror-rows '+cls+'">'+[...new Set(rows)].join('')+'</dl>';
    const group=(title,standing,conditional,kind)=>!standing.length&&!conditional.length?'':'<section class="beta-stat-group" data-beta-stat-group="'+e(title)+'"><h5>'+e(title)+'</h5>'+
      (standing.length?list(standing):'')+(conditional.length?'<div class="beta-conditional-stats"><small>Conditional</small>'+list(conditional)+'</div>':'')+'</section>';
    const defense=group('Attack-type resistances',native(combatPairs.slice(0,5).map(([key])=>key)),[])+group('Damage defenses',native(combatPairs.slice(5).map(([key])=>key)),[]);
    const utility=utilityRows.map(([title],i)=>group(title,standingUtil[i],conditionalUtil[i])).join('');
    const piercing=pens.map(([title],i)=>group(title,standingPens[i],conditionalPens[i])).join('');
    return '<template data-beta-stats-layout data-beta-kit-pens="'+e([...kitPens].join(' '))+'">'+
      (defense?'<section class="beta-stats-block beta-defense-block"><div class="formation-pane-title"><h3>Defenses</h3></div><div class="beta-defense-groups">'+defense+'</div></section>':'')+
      (utility?'<section class="beta-stats-block beta-utilities-block"><div class="formation-pane-title"><h3>Utilities</h3></div>'+utility+'</section>':'')+
      (piercing?'<section class="beta-stats-block beta-piercing-block"><div class="formation-pane-title"><h3>Piercing</h3></div>'+piercing+'</section>':'')+
      '</template>';
  })():'';
  const compactStats=compactQuest?renderQuestFormationSummary(core,stats):'';
  return banner+betaDetails+'<div class="formation-left">'+portraitPanel+'<p class="formation-unit-meta"><span>'+inlineReferenceMarkup(role,inlineMainJobArt(unit.jobs?.[0]))+'</span><span>Cost <b>'+e(cost)+'</b></span></p>'+
    (compactQuest?compactStats:inlineStats+(standardFormation?'':combatStats))+'</div>'+
    '<div class="formation-right"><div class="formation-pane-title formation-equip-title"><h3>Equipment</h3></div><ul class="formation-slots" aria-label="Equipment">'+tiles.slice(0,3).join('')+'</ul>'+
    '<ul class="formation-slots" aria-label="Esper and Vision Cards">'+tiles.slice(3).join('')+'</ul>'+
    unitBestowed+formationLoadout+abilities+patchMasteryGrantNotice(unit)+'</div>'+(standardFormation&&!compactQuest?combatStats:'')+
    '<div class="formation-action-footer"><div class="formation-card-actions" role="group" aria-label="Unit actions">'+
    statActions+loadoutActions+'</div></div>'+
    (compactQuest?'<details class="formation-quest-stat-breakdown"><summary>Show all core stats &amp; resistances</summary><div>'+inlineStats+combatStats+'</div></details>':'');
}
function renderQuestFormationSummary(core,stats){
  const rows=[['hp','HP'],['spd','AGI'],['atk','ATK'],['mag','MAG'],['def','DEF'],['mnd','SPR']].filter(([key])=>core.includes(key)&&Number.isFinite(stats.get(key)?.value));
  return rows.length?'<dl class="formation-quest-summary" aria-label="Key unit stats">'+rows.map(([key,label])=>{
    const row=stats.get(key);
    return '<div data-stat-key="'+key+'"><dt>'+label+'</dt><dd>'+(row.estimated?'≈':'')+e(row.value.toLocaleString('en-US')+(row.unit||''))+'</dd></div>';
  }).join('')+'</dl>':'';
}
function renderPartyStatsHTML({party,index,mode,unit,inspected,notice,group,equipment,values,effective,totals,teamEffects,permanent,visionMastery,masteryCards,commander,kitPens,equippable}) {
  const modeLabel=partyModeName(mode);
  const effectLabel=row=>row.effectSummary||teamEffectLabel(row.type,row.calc)||'Effect not yet verified';
  const effectSort=(a,b)=>effectLabel(a).localeCompare(effectLabel(b),'en')||a.layer.localeCompare(b.layer,'en');
  const partyWinners=[...totals.values()].sort(effectSort);
  const labels=new Map();
  for(const row of partyWinners)labels.set(effectLabel(row),(labels.get(effectLabel(row))||0)+1);
  const partyRows=partyWinners.map(row=>[
    effectLabel(row)+(labels.get(effectLabel(row))>1?(row.value<0?' · reduction':' · increase')+
      (teamEffectString(row.type,row.calc,row.value).endsWith('%')?' (%)':' (points)'):''),
    teamEffectString(row.type,row.calc,cardDisplayValue(row['Main VC'])),
    teamEffectString(row.type,row.calc,cardDisplayValue(row['Sub VC'])),
    teamEffectString(row.type,row.calc,cardDisplayValue((row['Main VC']||0)+(row['Sub VC']||0)))
  ]);
  const boardReport=unit.boardReport;
  const boardRows=boardReport?.valid?boardReport.totals.map(row=>[row.name,boardEffectValue(row.type,row.calc,row.value)]):[];
  const personalRows=effective.filter(row=>row.layer!=='Main VC'&&row.layer!=='Sub VC').sort(effectSort).map(row=>[
    effectLabel(row),row.layer,teamEffectString(row.type,row.calc,/^(?:Main|Sub) VC\b/.test(row.layer)?cardDisplayValue(row.value):row.value),row.source
  ]);
  const gearSources=teamStatKeys.filter(k=>equipment[k]).map(k=>[statLabels[k],equipment[k].source,equipment[k].value,equipment[k].others||'—']);
  const validSources=teamEffects.filter(row=>!row.note).sort(effectSort);
  const excludedSources=teamEffects.filter(row=>row.note).sort(effectSort);
  const exclusionGroups=[
    ['Duplicate','Duplicate; another copy counts'],
    ['Not eligible|Equipment eligibility','Does not apply to this setup'],
    ['Eligibility unresolved|Unlabeled|not mapped','Not enough game data to apply'],
    ['Conditional','Conditional effects'],
    ['Rounds to 0','Sub slot reduced this effect to zero']
  ];
  const categorized=new Set();
  const finalSources=new Map(effective.map(row=>[row.layer+'|'+teamEffectKey(row),row.source]));
  const treatment=row=>row.note?.startsWith('Duplicate · ')
    ? 'Duplicate · '+(finalSources.get(row.layer+'|'+teamEffectKey(row))||row.source)+' counts'
    : row.note||'Counted separately in this layer';
  const ledger=(label,rows)=>teamTable(['Effect','Layer','Source','Amount','How it was treated'],rows.map(row=>[
    effectLabel(row),row.layer,row.source,row.effectSummary?'—':teamEffectString(row.type,row.calc,/^(?:Main|Sub) VC\b/.test(row.layer)?cardDisplayValue(row.value):row.value),treatment(row)
  ]),label);
  const excluding=exclusionGroups.map(([rx,label])=>{
    const rows=excludedSources.filter(row=>!categorized.has(row)&&new RegExp(rx,'i').test(row.note));
    rows.forEach(row=>categorized.add(row));
    return [label,rows];
  });
  excluding.push(['Other effects not added',excludedSources.filter(row=>!categorized.has(row))]);
  const sources=teamEffects.length?'<section id="party-effect-sources" class="team-report"><h3>Effect sources</h3>'+
    [ ['Counted effects',validSources],...excluding ].filter(([,rows])=>rows.length).map(([label,rows])=>
      '<details><summary>'+e(label)+' · '+rows.length+'</summary>'+ledger(label,rows)+'</details>').join('')+'</section>':'';
  const boardSection=boardRows.length?'<section id="party-board-bonuses" class="team-report"><h3>Esper board · '+boardReport.spent+' SP</h3><p>Board bonuses for this member, shown separately from raw stats.</p>'+
    teamTable(['Board bonus','Value'],boardRows,'Esper board bonuses')+'</section>':'';
  const anyCard=party.some(member=>member.items.unit&&(member.items.card1||member.items.card2));
  const cardEmptyNote=anyCard?'Cards are equipped, but none of their verified party effects apply here. Check the effect sources below when available.':
    'Equip a main or sub Vision Card on any party member to preview its party effects.';
  const personal=personalRows.length?'<section id="party-personal-effects" class="team-report"><h3>Personal bestowed effects</h3><p>These effects apply to this member, not to the whole party. They are kept separate from the raw stat preview.</p>'+
    teamTable(['Effect','Layer','Amount','Source'],personalRows,'Personal bestowed effects')+'</section>':'';
  const trust=unit.trust;
  const stoneCount=trust?.stoneIds.filter(Boolean).length||0;
  const trustSection=unit.trustTmr?'<section id="party-truststone-bonuses" class="team-report"><h3>Truststones · '+e(teamName(unit.trustTmr))+'</h3>'+
    (stoneCount?'<p>'+stoneCount+'/6 UR stones. Raw stone values are included once through the TMR. Set bonuses and perks are added separately.</p>'+
      (Object.keys(trust.stats).length?teamTable(['Stat','Max stone rolls','How applied'],Object.entries(trust.stats).map(([key,n])=>[statLabels[key]||key,n,
        unit.observedKeys?.gear3?.includes(key)?'Included in your entered TMR total':'Added to the TMR before gear overlap']),'Truststone raw stats'):'')+
      (trust.sets.length?teamTable(['Set','Applied bonus'],trust.sets.flatMap(set=>set.effects.map(effect=>[
        set.side+' · '+set.name+' ('+set.count+' stones)',materiaLabel(effect)])),'Truststone set bonuses'):
        '<p>No set bonus: match two or three stones from one set on the same side.</p>')+
      (trust.perks.length?teamTable(['Perk','Position','Applied within Truststones'],trust.perks.map(perk=>[
        materiaLabel([perk.type,perk.calc,perk.value]),perk.slot,perk.counted?'Strongest copy':'Duplicate; not counted'
      ]),'Truststone perks'):''):'<p>Open Truststones next to this member’s TMR to choose the six stone positions.</p>')+'</section>':'';
  const jumps=[['party-raw-stats','Raw stats'],['party-card-bonuses','Party card bonuses'],
    ...(trustSection?[['party-truststone-bonuses','Truststones']]:[]),
    ...(boardSection?[['party-board-bonuses','Esper board']]:[]),...(personal?[['party-personal-effects','Personal effects']]:[]),
    ...(sources?[['party-effect-sources','Effect sources']]:[])];
  const alerts=[...(notice.length?[['Build choices to check',notice]]:[]),...(group.alerts.length?[['Equipment excluded for this member',group.alerts]]:[])];
  const selectedGear=['gear1','gear2','gear3'].filter(key=>unit.items[key]).map(key=>teamName(unit.items[key]));
  const buffPicker=formationBuffTrigger(unit.items.unit,index,permanent);
  return '<h2>Stats Details · '+e(inspected.name)+'</h2>'+
    (permanent?.stats?.length?'<nav class="stats-sheet-actions" aria-label="Stats Details shortcuts">'+
      [['party-status-resistances','Status Resistances'],['party-piercing-stats','Piercing / DR'],
       ['party-attack-modifiers','Attack Modifiers'],['party-job-bonus','Job Lv. Bonus'],['party-resonance','Affinity / Resonance']]
        .map(([id,label])=>'<a class="button client-enamel" href="#'+id+'">'+e(label)+'</a>').join('')+buffPicker+'</nav>':'')+
    '<p class="party-report-context">Unit '+index+' · '+e(modeLabel)+'</p>'+
    (unit.supports?.some(Boolean)?'<p class="party-report-context">Equipped supports: '+e(unit.supports.filter(Boolean).map(row=>row.name).join(' · '))+'</p>':'')+
    alerts.map(([label,items])=>'<div class="party-report-notice"><h3>'+e(label)+'</h3><ul class="team-notices">'+items.map(v=>'<li>'+e(v)+'</li>').join('')+'</ul></div>').join('')+
    '<section class="formation-buff-summary team-report" data-formation-buff-summary hidden></section>'+
    renderPartyPermanentOverview(permanent,unit,kitPens,equippable)+
    '<details class="team-report stats-report-extra"><summary>Commander and Vision Mastery</summary>'+renderCommanderReport(commander)+renderHoloMastery(visionMastery,masteryCards)+'</details>'+
    '<details class="party-evidence" id="party-report-sources"><summary>Sources and calculation notes</summary>'+
    '<nav class="party-report-jump" aria-label="Jump to a stat report section">'+jumps.map(([id,label])=>'<a href="#'+id+'">'+label+'</a>').join('')+'</nav>'+
    '<section id="party-raw-stats" class="team-report"><h3>Raw stat preview</h3>'+
    '<p><strong>Not in-game Basic or battle stats.</strong> Raw subtotal adds the unit export, the highest eligible equipment value per stat, the selected Esper export and the main Vision Card. This is a strongest-gear preview, not the dossier’s equipment overlap calculation.</p>'+
    (values.length?'<p class="party-report-legend">— = no exported value for that source. 0 = recorded zero. Sub VC is shown for reference only.</p>'+
      teamTable(['Stat','Raw subtotal','Unit export','Equipment','Esper','Main VC','Sub VC (not added)'],values,'Raw stat sources'):
      '<p>No exported stats were available for this selection.</p>')+
    (gearSources.length?'<details><summary>Equipment sources · '+gearSources.length+' stats</summary><p>Only the highest eligible value per stat is included. Other values are shown for comparison, not added.</p>'+
      teamTable(['Stat','Source counted','Value','Other sources (not added)'],gearSources,'Equipment stat winners')+'</details>':
      selectedGear.length?'<p>No compatible equipment values were added for this unit.</p>':
      '<p>Choose equipment above to see its stat contribution here.</p>')+'</section>'+
    '<section id="party-card-bonuses" class="team-report"><h3>Party Vision Card bonuses</h3>'+
    '<p>These bonuses are for <strong>'+e(inspected.name)+'</strong> in '+e(modeLabel)+'. One eligible copy of each effect counts per main or sub group. The sub slot uses its selected upgrade tier; neither group is folded into the raw subtotal.</p>'+
    (partyRows.length?teamTable(['Effect','Main group','Sub group','Party bonus'],partyRows,'Party Vision Card bonuses'):'<p>'+e(cardEmptyNote)+'</p>')+'</section>'+
    boardSection+trustSection+personal+sources+
    '<details class="team-report party-report-scope"><summary>What this preview does not calculate</summary><p>Cards use their maximum listed effects. Esper stats use the recorded values at the selected awakening’s max level. Esper Affinity scales only the Esper’s raw stats in Permanent Stats, not its board bonuses. The raw comparison excludes ability-board growth and Truststone effects. Neither view predicts final client totals, combat triggers, damage or hit chance.</p></details></details>';
}

function validWbelFormationSnapshot(raw,unitId){
  if(typeof raw!=='string'||!raw||raw.length>8000||!unitId)return false;
  try{const p=JSON.parse(raw);return p?.v===1&&p.unit===unitId&&['Attacker','Defender'].includes(p.side)&&p.stats&&typeof p.stats==='object'&&!Array.isArray(p.stats);}
  catch{return false;}
}
function renderWbelFormationSnapshot(raw,unit){
  if(!validWbelFormationSnapshot(raw,unit?.id))return '';
  try{
    const p=JSON.parse(raw);
    if(p?.v!==1||p.unit!==unit.id||!['Attacker','Defender'].includes(p.side))return '';
    const names={spd:'AGI',dex:'DEX',luk:'Luck',hit:'Accuracy',avd:'Evasion',ap:'Max AP',availableAp:'Available AP'};
    const statLine=(part,delta=false)=>Object.entries(names).flatMap(([k,name])=>{
      const v=part?.[k];return Number.isInteger(v)&&Math.abs(v)<=20000&&(!delta||v!==0)?[name+' '+(delta&&v>0?'+':'')+v]:[];
    }).join(' · ');
    const asText=(value,length=160)=>typeof value==='string'?value.slice(0,length):'';
    const stats=statLine(p.stats);
    if(!stats)return '';
    const layerRows=(Array.isArray(p.layers)?p.layers:[]).slice(0,32).flatMap(layer=>{
      const label=asText(layer?.label,64),values=statLine(layer?.delta,true);
      return label&&values?['<li><strong>'+e(label)+'</strong>: '+e(values)+(layer.on===true?'':' (off)')+'</li>']:[];
    });
    const notes=(Array.isArray(p.notes)?p.notes:[]).slice(0,10).map(x=>asText(x,250)).filter(Boolean);
    const items=(Array.isArray(p.gear)?p.gear:[]).slice(0,8).map(x=>asText(x,110)).filter(Boolean);
    return '<section class="team-report" data-wbel-build-projection aria-label="WBEL test projection"><h2>WBEL test projection · '+e(teamName(unit))+'</h2>'+
      '<p><strong>'+e(stats)+'</strong></p><p>'+e(p.side+' · '+asText(p.source))+
      '. These are the report totals, not verified in-game equipment stats. Formation calculates equipped stats separately.</p>'+
      (items.length?'<p>Loadout references: '+e(items.join(' · '))+'</p>':'')+
      '<details><summary>Report layers and assumptions</summary><p>Archive baseline: '+e(statLine(p.base))+'</p>'+
      (layerRows.length?'<ul>'+layerRows.join('')+'</ul>':'')+
      notes.map(x=>'<p>'+e(x)+'</p>').join('')+'</details></section>';
  }catch{return '';}
}

const partyBuildFormat='visions-workshop-party';
const partyTierKeys=['unit','gear1','gear2','gear3','card1','card2'];
function partyBoardIds(text) {
  if(!text)return [];
  if(text.length>300||!/^\d{1,3}(,\d{1,3})*$/.test(text))return null;
  const ids=text.split(',').map(Number);
  return ids.length<=90&&ids.every(id=>id>0)&&new Set(ids).size===ids.length?ids.sort((a,b)=>a-b):null;
}
function portableParty(members,mode,inspect,gearUpgrade,sha256) {
  const params=members[0].params,commander=params.get('commander');
  const commanderSetup=commander?{commander:{id:commander,rank:params.get('commander-rank')==='120'?'120':'max',
    mode:[1,2,3].includes(Number(params.get('commander-mode')))?Number(params.get('commander-mode')):null,
    recipients:members.map(m=>params.get(teamKey(m.number,'commander-effects'))||'')}}:{};
  return {format:partyBuildFormat,version:1,...commanderSetup,archiveSha256:sha256,mode,inspect,equipmentSuggestions:gearUpgrade,...(params.get('account-mastery60')==='1'?{elementalMastery60:true}:params.get('account-light60')==='1'?{lightMastery60:true}:{}),
    ...(Object.keys(accountStatues).some(key=>params.get('statue-'+key.toLowerCase()))?
      {statues:Object.fromEntries(Object.keys(accountStatues).flatMap(key=>{const level=Number(params.get('statue-'+key.toLowerCase()));return Number.isInteger(level)&&level>=1&&level<=10?[[key,level]]:[];}))}:{}),
    visionMastery:visionMasteryEnabled(params),
    ...(['0','1'].includes(params.get('elder-awoken'))?{elderAwoken:elderAwokenEnabled(params)}:{}),
    members:members.map(member=>({slot:member.number,
      ...(validWbelFormationSnapshot(params.get(teamKey(member.number,'wb-projection')),member.items.unit?.id)?{wbelProjection:params.get(teamKey(member.number,'wb-projection'))}:{}),
      loadout:Object.fromEntries(teamFields.filter(key=>member.items[key]).map(key=>[key,member.items[key].id])),
      tiers:Object.fromEntries(partyTierKeys.flatMap(key=>{
        const n=Number(member.params.get(teamKey(member.number,key)+'-tier'));
        return member.items[key]&&Number.isInteger(n)&&n>0&&n<=(member.items[key].data?.status||member.items[key].statsByTier||[]).length?[[key,n]]:[];
      })),
      ...(Object.keys(member.selectedTypes||{}).length?{equipmentTypes:member.selectedTypes}:{}),
      ...(Object.keys(member.rolls||{}).length?{observedEquipment:member.rolls}:{}),
      ...(member.reincarnation?.mode?{reincarnation:member.reincarnation.mode}:{}),
      ...(member.supports?.some(Boolean)?{supports:member.supports.map(row=>row?.id||null)}:{}),
      ...Object.fromEntries(partyCombatFields.filter(key=>member.combat[key]).map(key=>[key,member.combat[key].id])),
      subRank:member.elder?'elder':'standard',
      esper:member.items.esper?{awakening:member.esperStage,nodes:member.boardReport?.selected||[],
        ...(member.esperResonance!==defaultEsperResonance?{resonance:member.esperResonance}:{})}:null,
      truststones:member.trust?.stoneIds.some(Boolean)?Object.fromEntries(materiaPositions.map((position,i)=>[position,
        member.trust.stoneIds[i]?{stone:member.trust.stoneIds[i],perks:member.trust.perkIds.slice(i*2,i*2+2).map(id=>id||null)}:null])):null}))};
}
function partyParamsFromBuild(build) {
  const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  if(!object(build)||build.format!==partyBuildFormat||build.version!==1)throw Error('This is not a supported Visions Workshop party file.');
  const maxSlots=activePartySlots(build.mode);
  if(![1,2,3,4].includes(build.mode)||!partySlotNumbers.slice(0,maxSlots).includes(build.inspect)||!['6','all'].includes(build.equipmentSuggestions)||
     !Array.isArray(build.members)||![3,maxSlots].includes(build.members.length))throw Error('The party file is missing valid mode, inspect, or team settings.');
  const q=new URLSearchParams({mode:build.mode,inspect:build.inspect,'gear-upgrade':build.equipmentSuggestions});
  if(build.visionMastery!==undefined&&typeof build.visionMastery!=='boolean')throw Error('Vision Mastery must be on or off.');
  // Legacy v1 exports omitted this setting when it was off.
  q.set('vision-mastery',build.visionMastery?'1':'0');
  if(build.elderAwoken!==undefined){
    if(typeof build.elderAwoken!=='boolean')throw Error('Elder Awoken must be on or off.');
    q.set('elder-awoken',build.elderAwoken?'1':'0');
  }
  if(build.lightMastery60!==undefined&&typeof build.lightMastery60!=='boolean')throw Error('Light Mastery must be on or off.');
  if(build.elementalMastery60!==undefined&&typeof build.elementalMastery60!=='boolean')throw Error('Elemental Mastery must be on or off.');
  if(build.elementalMastery60)q.set('account-mastery60','1');
  else if(build.lightMastery60)q.set('account-light60','1');
  if(build.statues!==undefined){
    if(!object(build.statues)||Object.entries(build.statues).some(([key,level])=>!Object.hasOwn(accountStatues,key)||
       !Number.isInteger(level)||level<1||level>10))throw Error('Guild statue levels must be between 1 and 10.');
    for(const [key,level] of Object.entries(build.statues))q.set('statue-'+key.toLowerCase(),level);
  }

  if(build.commander!==undefined){
    const c=build.commander;
    if(!object(c)||!Object.hasOwn(commanderData.profiles,c.id)||!['120','max'].includes(c.rank)||![null,1,2,3].includes(c.mode)||
       !Array.isArray(c.recipients)||c.recipients.length!==build.members.length||c.recipients.some(x=>typeof x!=='string'||x&&!commanderGroupInput.test(x)))
      throw Error('The Commander choice in this party file is invalid.');
    q.set('commander',c.id); q.set('commander-rank',c.rank);
    if(c.mode)q.set('commander-mode',c.mode);
    c.recipients.forEach((x,i)=>{if(x)q.set(teamKey(i+1,'commander-effects'),x);});
  }
  const seen=new Set();
  const id=/^[A-Za-z0-9][A-Za-z0-9_-]{0,94}$/;
  for(const member of build.members){
    if(!object(member)||!partySlotNumbers.slice(0,build.members.length).includes(member.slot)||seen.has(member.slot)||!object(member.loadout)||!object(member.tiers)||
       !['standard','elder'].includes(member.subRank))throw Error('Each included unit slot must be defined exactly once.');
    seen.add(member.slot);
    const field=key=>teamKey(member.slot,key);
    if(member.reincarnation!==undefined){
      if(typeof member.reincarnation!=='string'||member.reincarnation.length>160)throw Error('Unit '+member.slot+' has invalid reincarnation data.');
      q.set(field('reincarnation'),member.reincarnation||'off');
    }else if(Object.hasOwn(member.loadout,'unit')){
      // Older v1 exports omitted this field for an intentional no-bonus build.
      // New exports write max, off, or the exact roll for every tracked unit.
      q.set(field('reincarnation'),'off');
    }
    for(const key of partyCombatFields){
      const value=member[key];
      if(value==null)continue;
      if(typeof value!=='string'||!id.test(value))throw Error('Unit '+member.slot+' has an invalid '+partyCombatLabels[key]+' selection.');
      q.set(field(key),value);
    }
    if(member.supports!==undefined){
      if(!Array.isArray(member.supports)||member.supports.length!==2||member.supports.some(value=>value!==null&&(typeof value!=='string'||!id.test(value)))||
         (member.supports[0]&&member.supports[0]===member.supports[1]))throw Error('Unit '+member.slot+' must have up to two distinct support abilities.');
      member.supports.forEach((value,i)=>{if(value)q.set(field(partySupportFields[i]),value);});
    }

    for(const [key,value] of Object.entries(member.loadout)){
      if(!teamFields.includes(key)||typeof value!=='string'||!id.test(value))throw Error('Unit '+member.slot+' has an invalid record selection.');
      q.set(field(key),value);
    }
    if(member.equipmentTypes!==undefined){
      if(!object(member.equipmentTypes))throw Error('Invalid equipment types.');
      for(const [key,value] of Object.entries(member.equipmentTypes)){
        if(!partyRollFields.includes(key)||!member.loadout[key]||typeof value!=='string'||!equipmentTypeRules.has(value))
          throw Error('Invalid equipment type for Unit '+member.slot+'.');
        q.set(field(key)+'-type',member.loadout[key]+':'+value);
      }
    }
    if(member.observedEquipment!==undefined){
      if(!object(member.observedEquipment))throw Error('Unit '+member.slot+' has invalid observed equipment stats.');
      for(const [key,text] of Object.entries(member.observedEquipment)){
        if(!partyRollFields.includes(key)||parsePartyRoll(text)?.id!==member.loadout[key]||!member.loadout[key])
          throw Error('Unit '+member.slot+' has observed stats for a different item or an invalid stat entry.');
        q.set(field(key)+'-observed',text);
      }
    }
    for(const [key,value] of Object.entries(member.tiers)){
      if(!partyTierKeys.includes(key)||!Object.hasOwn(member.loadout,key)||!Number.isInteger(value)||value<1||value>99)
        throw Error('Unit '+member.slot+' has an invalid stat tier.');
      q.set(field(key)+'-tier',value);
    }
    if(member.loadout.card2||member.subRank==='elder')q.set(field('sub-rank'),member.subRank);
    // Optional in existing version 1 files. Empty positions and perk indexes are retained.
    if(member.truststones!=null){
      if(!Object.hasOwn(member.loadout,'gear3')||!object(member.truststones)||
         Object.keys(member.truststones).length!==materiaPositions.length||
         !materiaPositions.every(position=>Object.hasOwn(member.truststones,position)))
        throw Error('Unit '+member.slot+' must have a TMR and exactly six Truststone positions.');
      const stones=[],perks=[];
      for(const position of materiaPositions){
        const config=member.truststones[position];
        if(config===null){stones.push('');perks.push('','');continue;}
        if(!object(config)||typeof config.stone!=='string'||!id.test(config.stone)||!Array.isArray(config.perks)||
           config.perks.length!==2||config.perks.some(perk=>perk!==null&&(typeof perk!=='string'||!id.test(perk))))
          throw Error('Unit '+member.slot+' has invalid Truststone '+position+' selections.');
        stones.push(config.stone);perks.push(...config.perks.map(perk=>perk||''));
      }
      if(stones.some(Boolean)){
        q.set(field('trust-stones'),stones.join(','));
        q.set(field('trust-perks'),perks.join(','));
      }
    }

    if(Object.hasOwn(member.loadout,'esper')){
      if(!object(member.esper)||![1,2,3].includes(member.esper.awakening)||!Array.isArray(member.esper.nodes)||
         member.esper.nodes.length>90||member.esper.nodes.some(node=>!Number.isInteger(node)||node<1||node>999)||
         new Set(member.esper.nodes).size!==member.esper.nodes.length)throw Error('Unit '+member.slot+' has an invalid Esper board.');
      q.set(field('esper-stage'),member.esper.awakening);
      if(member.esper.nodes.length)q.set(field('esper-board'),[...member.esper.nodes].sort((a,b)=>a-b).join(','));
      if(member.esper.resonance!==undefined){
        if(!validEsperResonance(member.esper.resonance))throw Error('Unit '+member.slot+' has an invalid Esper Resonance level.');
        q.set(field('esper-resonance'),member.esper.resonance);
      }
    }else if(member.esper!==null)throw Error('Unit '+member.slot+' has a board but no Esper.');
  }
  for(const member of build.members)if(validWbelFormationSnapshot(member.wbelProjection,member.loadout.unit))q.set(teamKey(member.slot,'wb-projection'),member.wbelProjection);
  return q;
}
async function importPartyBuild(request,db) {
  const graphHandoff=new URL(request.url).origin==='http://127.0.0.1:4200'&&
    request.headers.get('X-Workbench-Record-Graph')==='1'&&typeof wotvRecordWorkbenchPrototype==='function';
  const maximum=graphHandoff?2*1024*1024:32768;
  const reader=request.body?.getReader();
  if(!reader)return apiError('Choose or paste a Workshop party JSON export.',400);
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let count=0,text='';
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      count+=value.length;
      if(count>maximum){await reader.cancel();return apiError(graphHandoff?'This private TEST graph exceeds the local transfer limit.':'This party file is too large (32 KB max).',413);}
      text+=decoder.decode(value,{stream:true});
    }
    text+=decoder.decode();
  }catch{return apiError('The party file must be readable UTF-8 JSON.',400);}
  let build;
  try{build=JSON.parse(text);}catch{return apiError('This is not valid JSON.',400);}
  let params;
  if(graphHandoff&&!build?.privateFormation?.kitEditorGraph)return apiError('Expected the saved Kit Editor graph.',400);
  if(build?.privateFormation&&new URL(request.url).origin==='http://127.0.0.1:4200'&&typeof wotvRecordWorkbenchPrototype==='function')
    return privateFormationResponse(build.privateFormation,db);
  try{params=partyParamsFromBuild(build);}catch(err){return apiError(err.message,400);}
  const url=new URL('/unit-builder',request.url);
  url.search=params;
  return partyBuilder(url,db,false,{archiveSha256:build.archiveSha256});
}
function formationUnitPickerFacets(records,params,league=false,rules,roleOf=null){
  const pagesById=new Map(workshopRoster.map(page=>[rosterEffectUnitId(page),page]));
  const rows=records.filter(unit=>!league||wbelRoster[unit.id]?.eligible===true).map(unit=>{
    const page=pagesById.get(unit.id);
    return {slug:page?.slug||unit.id.toLowerCase().replaceAll('_','-'),title:teamName(unit),summary:unit.jobs?.[0]?.name||'',body:page?.body||'',
      category:[elements[(unit.elementIds?.[0]||0)-1],itemRarities[unit.rarityId],Number.isInteger(league?wbelRoster[unit.id]?.cost:unit.cost)?'Cost '+(league?wbelRoster[unit.id].cost:unit.cost):''].filter(Boolean).join(' · '),
      sourcePage:page,unit};
  });
  const facets=getFacets(rows,false,params,row=>unitJobGroups(row.unit));
  if(league)facets.find(facet=>facet.key==='cost').label='WBEL cost';
  facets.push(rosterEffectFacet(rows,params),unitKitEffectFamilyFacet(params));
  const eligibility=unitEligibilityFilters(rows,params,row=>row.unit,rules);
  facets.push(...eligibility.facets);
  if(roleOf)facets.push(workshopUnitRoleFacet(params,row=>roleOf(row.unit)));
  return {rows,facets,evidence:eligibility.evidence};
}
// Unit choice facets retain the same typed query values in all three pickers.
function unitPickerRadioFacet({key,label,options,defaultValue='',inline=false,searchable=false,images=false}){
  const choices=options.map(([value,name])=>{
    const visual=images&&value&&rarities.includes(value)?'<img src="/art/'+e(value)+'_32.webp" width="26" height="26" alt="">':e(name);
    return '<label class="unit-picker-radio-option" title="'+e(name)+'" data-unit-choice-option>'+
      '<input type="radio" name="'+e(key)+'" value="'+e(value)+'" data-filter-default="'+e(defaultValue)+'" aria-label="'+e(label+': '+name)+'"'+(value===defaultValue?' checked':'')+'><span>'+visual+'</span></label>';
  }).join('');
  const choiceList='<div class="unit-picker-radio-options">'+choices+'</div>';
  if(inline)return '<fieldset class="unit-picker-inline-facet"><legend>'+e(label)+'</legend>'+choiceList+'</fieldset>';
  const initial=options.find(([value])=>value===defaultValue)?.[1]||options[0]?.[1]||'';
  return '<details class="unit-picker-choice" data-unit-picker-choice><summary><span>'+e(label)+'</span><small data-unit-choice-value>'+e(initial)+'</small></summary>'+
    (searchable?'<label class="unit-picker-find">Search '+e(key==='sort'?'sort options':label.toLowerCase())+'<input type="search" data-unit-choice-query maxlength="80" autocomplete="off"></label><p class="unit-picker-no-match" data-unit-choice-empty role="status" hidden>No options match.</p>':'')+
    choiceList+'</details>';
}
const unitPickerTierOptions=['1','2','3'];
function unitPickerTierFacet(key='wbel-tier'){
  const options=unitPickerTierOptions.map(t=>'<label class="unit-picker-radio-option" title="Tier '+t+'">'+
    '<input type="checkbox" name="'+e(key)+'" value="'+t+'" aria-label="WBEL tier: Tier '+t+'"><span>Tier '+t+'</span></label>').join('');
  return '<fieldset class="unit-picker-inline-facet"><legend>WBEL tier</legend><div class="unit-picker-radio-options">'+options+
    '</div><small class="wbel-tier-none-hint">No selection shows all eligible tiers.</small></fieldset>';
}
function wbelPickerTierMatches(params,tier){
  const selected=params.getAll('wbel-tier').filter(value=>unitPickerTierOptions.includes(value));
  return !selected.length||selected.includes(String(tier));
}
function formationUnitPickerControls(records,league=false,rules,allowRoleFilter=false){
  const {facets}=formationUnitPickerFacets(records,new URLSearchParams(),league,rules,allowRoleFilter?()=>null:null);
  const byElement=facets.find(facet=>facet.key==='element'), byJob=facets.find(facet=>facet.key==='jobGroup'),
    rarity=facets.find(facet=>facet.key==='rarity'), exactJob=facets.find(facet=>facet.key==='exact-job');
  const element=vcIconFacet({title:'Elements',name:'element',logicName:'elementLogic',compact:true,defaultLogic:'or',
    options:byElement.options.map(([id,label])=>[id,label,'<img src="/art/'+id.toLowerCase()+'_32.webp" alt="" width="26" height="26">']),
    selected:[],mode:'or'});
  const job=vcIconFacet({title:'Main job groups',name:'jobGroup',logicName:'jobLogic',compact:true,
    options:byJob.options.map(([id,label])=>[id,label,jobGroupIcon(label,true)]),selected:[],mode:'and'});
  const sort=unitPickerRadioFacet({key:'sort',label:'Sort by',options:rosterSorts.filter(([key])=>key!=='relation'),
    defaultValue:rosterDefaultSort,searchable:true});
  const more=facets.filter(facet=>![byElement,byJob,rarity].includes(facet)&&!['job-slot','kit-family'].includes(facet.key)).map(facet=>
    facet.key==='effect'?filterSelect(facet):unitPickerRadioFacet({...facet,options:[['',facet.emptyLabel||'All'],...facet.options],searchable:facet.options.length>6})
  ).join('');
  const jobSlot=exactJob?.options.length?unitPickerRadioFacet({key:'job-slot',label:'Exact job slot',inline:true,
    options:[['','Either'],['main','Main job'],['sub','Subjob']]}):'';
  return unitKitEffectFamilyChips(facets.find(facet=>facet.key==='kit-family'))+
    '<div class="formation-unit-filter-grid vc-filter-layout" data-picker-facet-strip>'+element+job+'</div>'+
    '<div class="formation-unit-filter-tools">'+unitPickerRadioFacet({...rarity,options:[['','All'],...rarity.options],inline:true,images:true})+sort+
    '<details class="gear-filters formation-secondary-unit-filters"><summary>More unit filters</summary><div class="unit-picker-advanced-grid">'+
    more+jobSlot+'</div>'+unitKitSearchHelp()+'</details></div>';
}
async function partyBuilder(url,db,structured=false,portable='',allowRoleFilter=false,provideFormationTables=null,{formationComponent=false}={}) {
  const values = await Promise.all([
    listApiUnits(db),tableData('equipment'),tableData('vision-cards'),tableData('team-rules'),tableData('abilities'),tableData('effects'),tableData('esper-boards'),tableData('materia')
  ]);
  const baseline=Object.fromEntries(['unitRecords','equipment','cards','rules','skills','effects','boardData','materia'].map((key,index)=>[key,values[index]]));
  const {unitRecords,equipment,cards,rules,skills,effects,boardData,materia,privateTest=false}=provideFormationTables?provideFormationTables(baseline):baseline;
  if(formationComponent&&(!privateTest||url.origin!=='http://127.0.0.1:4200'||url.pathname!=='/party-formation'||url.searchParams.has('view')))
    return apiError('Workbench Formation component is local-only.',404);
  if(privateTest&&(url.origin!=='http://127.0.0.1:4200'||portable||url.searchParams.has('scenario-archive')||['party-export','lab-pin','matchup-opponent-roster'].includes(url.searchParams.get('view'))))
    return apiError('Private TEST formations cannot be shared or imported as a public party.');
  const roleOf=unit=>workshopUnitRoleKey(unit,skills,effects,unit.id);
  // Public Calculator share resolution is deliberately narrower than the builder.
  // The v1 share path can resolve a public archive unit at its no-gear baseline;
  // it cannot accept profile names, local loadout state, custom units, or TEST rows.
  const publicArchiveUnit=unit=>{
    const page=unit?.workshop?.slug&&catalog.get(unit.workshop.slug);
    return Boolean(page&&!isCustomRosterUnit(page)&&!groupFor(page));
  };
  if(url.pathname==='/party-formation'&&url.searchParams.get('view')==='matchup-opponent-roster')
    return json({units:unitRecords.filter(unit=>unit.jobs?.length&&publicArchiveUnit(unit))
      .map(unit=>({id:unit.id,name:unit.name,mainJob:customJobLabel(unit.jobs[0]?.name||''),groups:unitJobGroups(unit),track:rosterTranscendenceTrack(unit)}))
      .sort((a,b)=>a.name.localeCompare(b.name,'en')||a.mainJob.localeCompare(b.mainJob,'en'))});
  const scenarioArchive=url.searchParams.has('scenario-archive');
  if(scenarioArchive){
    const p=url.searchParams, keys=['view','scenario-archive','unit','mode','vision-mastery'];
    if(url.pathname!=='/party-formation'||structured||portable||p.size!==keys.length||
        !keys.every(key=>p.getAll(key).length===1)||p.get('view')!=='damage-inputs'||
        p.get('scenario-archive')!=='1'||p.get('vision-mastery')!=='0'||!['1','4'].includes(p.get('mode'))||
        !/^UN_[A-Z0-9_]{1,60}$/.test(p.get('unit')??''))return apiError('Invalid Calculator scenario build reference.');
    const unit=unitRecords.find(row=>row.id===p.get('unit'));
    const page=unit?.workshop?.slug&&catalog.get(unit.workshop.slug);
    if(!page||isCustomRosterUnit(page)||Boolean(groupFor(page)))return apiError('Not a public Calculator scenario build.',404);
  }
  if(url.searchParams.get('view')==='damage-roster')return json({jobGroups:rosterJobGroupLabels(),...(allowRoleFilter?{roleOptions:workshopUnitRoleOptions()}:{}),units:unitRecords
    .filter(unit=>unit.jobs?.length)
    .map(unit=>({id:unit.id,name:unit.name,element:unit.elementIds?.[0]||0,cost:unit.cost,mainJob:customJobLabel(unit.jobs[0]?.name||''),jobGroups:unitJobGroups(unit),portrait:damageUnitPortrait(unit),...(allowRoleFilter?{kitRole:roleOf(unit)}:{})})).sort((a,b)=>a.name.localeCompare(b.name,'en'))});
  const params=new URLSearchParams(url.searchParams);
  const league=url.pathname==='/wbel/formation';
  // Seed a fresh Formation with the same account defaults in either view.
  // Explicit URLs, including older shared builds, retain their saved settings.
  if(!structured&&(url.pathname==='/party-formation'||league)&&params.size===0){
    params.set('account-mastery60','1');
    for(const key of Object.keys(accountStatues))params.set('statue-'+key.toLowerCase(),'5');
  }
  const suppressedCommander=league&&Boolean(params.get('commander'));
  if(league){
    params.set('mode','4');
    for(const key of [...params.keys()])if(/^commander(?:-|$)|^p[45]-|^p[2-3]-commander/.test(key))params.delete(key);
  }
  // Web builds always use max Commander progression. Explicit legacy/API
  // rank requests can still be inspected through the structured API.
  if(!structured){
    params.delete('commander-rank');
    params.delete('commander-mode');
    for(const n of partySlotNumbers)params.delete(teamKey(n,'commander-effects'));
  }else if(!params.has('vision-mastery'))params.set('vision-mastery','0');
  const formationView=url.pathname==='/party-formation'||league;
  const requestedMode=Number(params.get('mode'));
  const standaloneMode=structured||['damage-inputs','damage-formation-stats','trial-candidates'].includes(params.get('view'));
  const mode=requestedMode===1?1:standaloneMode&&[2,3].includes(requestedMode)?requestedMode:4;
  // Legacy saved builds and shared URLs map to the combined competitive view.
  if(!standaloneMode&&[2,3].includes(requestedMode))params.set('mode','4');
  const slotCount=activePartySlots(mode);
  const gearUpgrade=params.get('gear-upgrade')==='all'?'all':'6';
  const catalogs={
    units:Object.fromEntries(unitRecords.map(unit=>[unit.id,unit])),
    equipment:Object.fromEntries(Object.entries(equipment).filter(([,item])=>isBuildEquipment(item))),
    espers:rules.espers,
    cards:Object.fromEntries(Object.entries(cards).filter(([,item])=>item.data.status?.length || item.data.card_buffs?.length))
  };
  const normalized=value=>value.trim().normalize('NFKD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[’‘]/g,"'");
  const displays=Object.fromEntries(Object.entries(catalogs).map(([type,rows])=>{
    const labels=new Map(), byName=new Map();
    for(const record of orderedRecords(rows)) {
      const name=teamName(record);
      const key=normalized(name);
      if(!name||key==='unlocalized record')continue;
      if(!byName.has(key))byName.set(key,[]);
      byName.get(key).push(record);
    }
    for(const group of byName.values())group.forEach((record,index)=>{
      const name=teamName(record);
      labels.set(record.id,group.length===1?name:name+' (Option '+(index+1)+')');
    });
    return [type,labels];
  }));
  const lookup=Object.fromEntries(Object.entries(catalogs).map(([type,rows])=>{
    const index=new Map();
    for(const record of Object.values(rows)) {
      const old=teamName(record)+' ['+record.id+']';
      for(const label of [record.id,old,displays[type].get(record.id),...(type==='units'?[record.workshop.slug]:[])])
        if (label) index.set(normalized(label),record);
    }
    return [type,index];
  }));
  const looseLookups=Object.fromEntries(Object.entries(displays).map(([type,labels])=>{
    const index=new Map();
    for(const [id,label] of labels){
      const key=lookupText(label),record=catalogs[type][id];
      if(!key)continue;
      if(!index.has(key))index.set(key,record);
      else if(index.get(key)?.id!==id)index.set(key,null);
    }
    return [type,index];
  }));
  const read=(type,value)=>lookup[type].get(normalized(value))||looseLookups[type].get(lookupText(value))||null;
  // Repair existing browser drafts and shared URLs at the page boundary. Import
  // and data endpoints still reject invalid selections explicitly.
  if(!structured&&!portable&&!params.has('view')){
    const clean=new URL(url);
    let changed=false;
    for(const number of partySlotNumbers)for(const key of partyRollFields){
      const field=teamKey(number,key);
      const item=read('equipment',(params.get(field)||'').slice(0,260));
      if(!item||gearFitsSlot(item,key))continue;
      for(const suffix of ['','-tier','-type','-observed'])clean.searchParams.delete(field+suffix);
      changed=true;
    }
    if(changed)return new Response(null,{status:302,headers:{location:clean.href,'cache-control':'no-store'}});
  }
  if(params.get('view')==='party-picks'){
    const field=params.get('slot'),kind=teamTypes[field];
    if(!teamFields.includes(field))return apiError('Choose a valid party slot',400);
    const unit=read('units',params.get('for-unit')||'');
    const query=jumpQuery((params.get('q')||'').slice(0,100));
    const words=query.split(' ').filter(Boolean);
    const kitQuery=kind==='units'?unitKitSearchParse((params.get('q')||'').slice(0,100)):null;
    const kitIndex=kitQuery&&!kitQuery.error?await loadUnitKitSearchIndex():null;
    const kitProof=id=>unitKitSearchProof(kitIndex,id,kitQuery);
    if(kitQuery?.error)return json({items:[],total:0,page:1,pages:1,queryError:kitQuery.error});
    const ownOnly=partyBestowedFields.includes(field)&&params.get('own-equipment')==='1';
    const taken=new Set(),moveOwners=new Map(),showEquipped=params.get('show-equipped')==='1';
    const pickingSlot=Number(params.get('member')),ordinaryGear=isOrdinaryPartyGear(field);
    const uniqueFields=uniquePartyGroups[field]||(ordinaryGear?['gear1','gear2']:null);
    if(uniqueFields&&pickingSlot>=1&&pickingSlot<=slotCount){
      for(const slot of partySlotNumbers.slice(0,slotCount)){
        const equippedUnit=read('units',(params.get(teamKey(slot,'unit'))||'').slice(0,260));
        if(!equippedUnit)continue;
        for(const equippedField of uniqueFields){
          if(slot===pickingSlot&&equippedField===field)continue;
          const record=read(kind,(params.get(teamKey(slot,equippedField))||'').slice(0,260));
          if(record&&(!ordinaryGear||isSinglePartyEquipment(equippedField,record))&&
            (kind!=='equipment'||gearFitsSlot(record,equippedField)&&gearFits(record,equippedUnit,rules))){
            if(!showEquipped)taken.add(record.id);
            else{
              if(!moveOwners.has(record.id))moveOwners.set(record.id,[]);
              moveOwners.get(record.id).push({slot,field:equippedField,name:teamName(equippedUnit),art:partyUnitPortrait(equippedUnit)});
            }
          }
        }
      }
    }
    let unitMatches=null;
    const unitFilterEvidence=new Map();
    if(kind==='units'){
      const {rows,facets,evidence}=formationUnitPickerFacets(unitRecords,params,league,rules,allowRoleFilter?roleOf:null);
      const requested=params.get('sort');
      const sort=rosterSorts.some(([key])=>key===requested)&&requested!=='relation'?requested:rosterDefaultSort;
      const groupOrder=rosterJobGroupLabels(),groupRank=row=>{
        const indices=unitJobGroups(row.unit).map(group=>groupOrder.indexOf(group)).filter(index=>index>=0);
        return indices.length?Math.min(...indices):Infinity;
      };
      const selections=key=>{
        const valid=new Set(facets.find(facet=>facet.key===key).options.map(([id])=>id));
        return [...new Set(params.getAll(key).slice(0,32).map(value=>key==='jobGroup'&&value==='Ninjablade'?'Ninja Blade':value))]
          .filter(value=>valid.has(value)||key==='jobGroup'&&value===legacyNinjaJobGroup);
      };
      const byElement=selections('element'), byJob=selections('jobGroup');
      const matchSelections=(values,test,useAny)=>!values.length||(useAny?values.some(test):values.every(test));
      const scalar=facets.filter(facet=>!['element','jobGroup','kit-family'].includes(facet.key));
      const kitFamilies=facets.find(facet=>facet.key==='kit-family');
      unitMatches=new Map(rows.filter(row=>scalar.every(facet=>!facet.value||facet.match(row).includes(facet.value))&&
        matchSelections(kitFamilies.values,value=>kitFamilies.match(row).includes(value),true)&&
        matchSelections(byElement,value=>row.unit.elementIds?.includes(elements.indexOf(value)+1),params.get('elementLogic')!=='and')&&
        matchSelections(byJob,value=>matchesJobGroup(unitJobGroups(row.unit),value),params.get('jobLogic')==='or')&&
        (kitQuery?kitProof(row.unit.id).length>0:words.every(word=>jumpQuery([row.title,row.unit.id,row.category,...(row.unit.jobs||[]).map(job=>job.name),
          ...unitJobGroups(row.unit),row.sourcePage?relationFor(row.sourcePage):''].join(' ')).includes(word))))
        .sort((a,b)=>(sort===rosterDefaultSort?Number(jumpQuery(b.title)===query)-Number(jumpQuery(a.title)===query):0)||
          (sort==='job-group'?groupRank(a)-groupRank(b):0)||sortRoster(a,b,sort))
        .map((row,order)=>{
          unitFilterEvidence.set(row.unit.id,[...(kitQuery?unitKitSearchLabels(kitProof(row.unit.id),kitQuery):[]),...evidence(row.unit)]);
          return [row.unit.id,order];
        }));
      // The private draft dialogs use the same search and sort as the Formation
      // picker. Return only stable IDs and source proof, not a second roster.
      if(league&&params.get('draft-search')==='1'){
        const items=[...unitMatches.keys()].filter(id=>wbelRoster[id]?.eligible===true&&
          wbelPickerTierMatches(params,wbelRoster[id].tier))
          .map(id=>({id,...(unitFilterEvidence.get(id)?.length?{kitEvidence:unitFilterEvidence.get(id)}:{})}));
        return json({items,total:items.length});
      }
    }
    const esperSearch=kind==='espers'?esperFilterSettings(params,'name'):null;
    const esperBoards=esperSearch?await esperBoardFilters():null;
    const esperCurrent=esperSearch&&pickingSlot>=1&&pickingSlot<=slotCount?{
      id:read('espers',params.get(teamKey(pickingSlot,'esper'))||'')?.id||'',
      stage:params.get(teamKey(pickingSlot,'esper-stage'))||'',
      nodes:params.get(teamKey(pickingSlot,'esper-board'))||''
    }:null;
    const esperMatches=esperSearch?new Map(filterEspers(Object.values(catalogs.espers).map(item=>esperFilterRecord(item,esperBoards)),esperSearch,{commit:true,current:esperCurrent})
      .map((item,order)=>[item.id,{item,order}])):null;
    const gearSearch=kind==='equipment'?gearParams(params):null;
    const quickType=formationView&&partyBestowedFields.includes(field)&&
      equipmentTypeRules.has(params.get('equip-type'))?params.get('equip-type'):'';
    const pickerCards=kind==='cards'?Object.values((await cardIndex()).records):null;
    const cardSearch=pickerCards?formationCardSearch(vcFilterParams(params),pickerCards):null;
    const findCards=(search,subCard=field==='card2')=>vcFind(pickerCards.flatMap(item=>{
      const pickerHidden=vcPickerHiddenKind(item);
      return vcPickerCanShow({...item,pickerHidden},search.q,search.pickerReveal)
        ?[{...vcPickerEffectView(item,search.q,search.pickerReveal),pickerHidden}]:[];
    }),{...search,subCard,mode:(params.get('card-mode')||'').slice(0,10),applies:'',upgrade:'',category:'',subtype:''});
    let cardMatches=cardSearch?findCards(cardSearch):null,nearCardMatch='',cardNearMatch;
    if(field==='card2'&&cardMatches?.length===0&&cardSearch.q&&cardSearch.effectFeatures.length){
      const exactMain=findCards(cardSearch,false).filter(row=>jumpQuery(teamName(catalogs.cards[row.id]))===jumpQuery(cardSearch.q));
      if(exactMain.length===1)cardNearMatch={name:teamName(catalogs.cards[exactMain[0].id]),reason:'Matches this effect in Main, not Sub.'};
    }
    if(cardMatches?.length===0){
      const close=formationCardTypo(cardSearch,pickerCards);
      if(close){
        const matches=findCards(close.query);
        if(matches.length){cardMatches=matches;nearCardMatch=close.label;}
      }
    }
    const sortLimited=Boolean(cardSearch&&params.get('sort-limited-party')==='1');
    const filterParty=Boolean(cardSearch&&params.get('cover-party')==='1');
    const fit=cardSearch&&['team','general'].includes(params.get('vc-fit'))?params.get('vc-fit'):'all';
    const pickedUnits=cardSearch?partySlotNumbers.slice(0,slotCount).map(slot=>
      read('units',(params.get(teamKey(slot,'unit'))||'').slice(0,260))||((slot===pickingSlot||!pickingSlot&&slot===1)?unit:null)):[];
    const coverageUnits=pickedUnits.filter(Boolean),coverageComplete=coverageUnits.length===slotCount;
    const battleModes=mode===4?[2,3]:[mode];
    const actionOnly=Boolean(cardSearch&&params.get('grants-action')==='1');
    const actionWearer=pickingSlot>0?(pickedUnits[pickingSlot-1]||null):unit||pickedUnits[0];
    const fitMessage=actionOnly?(actionWearer?'Active abilities usable by '+teamName(actionWearer)+' · '+partyModeName(mode)+'.':
      'Choose a unit in this slot to find cards that grant it an active ability.'):fit==='team'?(coverageUnits.length?'Current Formation · '+partyModeName(mode)+' · '+coverageUnits.map(teamName).join(', ')+
      ' · Ranked by party bonus coverage.':'Add a unit to your Formation to see which cards fit.'):
      fit==='general'?'Unrestricted party bonuses. Sorted by number of bonuses.':
      'Browse all cards, find bonuses for this team, or show unrestricted effects.';
    const limitedCount=card=>card.effects.filter(row=>row.scope?.[0]==='party'&&row.conditionId&&rules.cardConditions[row.conditionId]).length;
    const cardMatchesById=cardMatches&&new Map(cardMatches.map((item,order)=>[item.id,{item,order}]));
    const [gearIndex,gearGroups]=gearSearch?await Promise.all([equipmentIndex(),unit?equipmentJobFamilies():null]):[null,null];
    const preferred=gearIndex?preferredEquipmentIds(equipment):null;
    const gearCandidates=[];
    let gearEmptyReason,gearNearMatch,gearRecovery;
    const continuous=(kind==='espers'||kind==='cards')&&params.get('continuous')==='1', chunkSize=24;
    const requestedChunk=Math.max(1,Math.trunc(Number(params.get('page')))||1);
    const equippedId=continuous?read(kind,params.get('equipped')||'')?.id:null;
    let preWindowTotal=null,equippedIndex=-1,rows=[];
    for(const [id,value] of displays[kind]){
      const testItem=privateTest&&kind==='equipment'?unit?.formationTestEquipment?.[id]:null;
      const record=testItem||catalogs[kind][id];
      if(league&&kind==='units'&&(wbelRoster[id]?.eligible!==true||
        !wbelPickerTierMatches(params,wbelRoster[id].tier)))continue;
      const fits=kind!=='equipment'||(gearFitsSlot(record,field) && (!unit||gearFits(record,unit,rules)));
      if(!fits||taken.has(id)||esperMatches&&!esperMatches.has(id)||unitMatches&&!unitMatches.has(id))continue;
      const nativeIndex=testItem&&!gearIndex?.[id]?{id,name:teamName(record),category:record.data.type===0?'weapon':record.data.type===1?'armor':'accessory',subtypes:(record.data.cat||[]).map(x=>gearSubtypes[x]).filter(Boolean),rarity:record.data.rare??null,upgrade:0,statValues:{...record.data.status.at(-1)},abilityNames:[],equipCategories:record.data.cat||[],effects:[],searchText:teamName(record)}:null;
      if(gearIndex&&!gearIndex[id]&&!nativeIndex||cardMatchesById&&!cardMatchesById.has(id))continue;
      if(filterParty&&!coverageComplete)continue;
      const own=ownOnly?partyOwnGearMatch(record,unit,rules,mode):null;
      if(ownOnly&&!own)continue;
      const name=teamName(record);
      const esper=esperMatches?.get(id)?.item;
      const stats=esper?.statValues;
      const tmrAgility=field==='gear3'?record.data.status.at(-1)?.spd??0:0;
      const unitRarity=kind==='units'?itemRarities[record.rarityId]:null;
      const detail=kind==='units'?[unitRarity,customJobLabel(record.jobs?.[0]?.name),
        league?wbelBadge(record):Number.isInteger(record.cost)?'Cost '+record.cost:''].filter(Boolean).join(' · '):
        kind==='equipment'?[testItem?'Private TEST copy / '+id:'',field==='gear3'?'Trust Master Reward':'',...new Set((record.data.cat||[]).map(code=>gearSubtypes[code]).filter(Boolean)),
          field==='gear3'?'AGI '+(tmrAgility>0?'+':'')+tmrAgility:'',equipmentPickerContext(record,unit,rules,mode)].filter(Boolean).join(' · '):
        kind==='espers'?['spd','hp','atk','mag'].flatMap(key=>Number.isFinite(stats[key])?[statLabels[key]+' '+stats[key]]:[]).join(' · '):
        (record.data.mastery_id?'Holo Mastery':'');
      if(kind!=='equipment'&&!cardSearch&&!esperSearch&&!unitMatches&&!words.every(word=>jumpQuery(name+' '+value+' '+detail).includes(word)))continue;
      const types=kind==='equipment'?equipmentTypeOptions(record):[];
      const pickedProfile=quickType?types.find(type=>type.id===quickType):null;
      if(quickType&&!pickedProfile)continue;
      const baseIndexed=gearIndex?(gearIndex[id]||nativeIndex):null;
      const projectedGearIndex=baseIndexed&&testItem?.formationTestGearExpansion?{...baseIndexed,...gearIndexedEffects(record,rules,skills,effects,testItem.formationTestGearExpansion.at(-1))}:baseIndexed;
      if(gearIndex){
        const indexed=projectedGearIndex;
        const effectsForUnit=unit?indexed.effects.filter(row=>gearEffectFitsWearer(row,unit,rules,mode)):indexed.effects;
        gearCandidates.push({...indexed,...(testItem?{statValues:{...indexed.statValues,...record.data.status.at(-1)}}:{}),preferredUpgrade:Boolean(testItem)||preferred.has(id)||showEquipped&&moveOwners.has(id),effects:effectsForUnit});
      }
      const artType={equipment:'equipment',cards:'vision-cards',espers:'espers'}[kind];
      const portraitUrl=kind==='units'?partyUnitPortrait(record):null;
      const relevantJob=kind==='units'?record.jobs?.[0]:kind==='equipment'&&unit&&gearFits(record,unit,rules)?unit.jobs?.[0]:null;
      const relevantJobName=customJobLabel(relevantJob?.name??'');
      const jobDetailLabel=kind==='equipment'&&relevantJobName?'Main job: '+relevantJobName:relevantJobName;
      const detailParts=detail&&(unitRarity||jobDetailLabel)?detail.split(' · ').map(label=>{
        if(unitRarity&&label===unitRarity)return {label,kind:'rarity'};
        if(label===jobDetailLabel)return {label:relevantJobName,prefix:kind==='equipment'?'Main job: ':'',art:inlineMainJobArt(relevantJob)};
        return {label};
      }):null;
      const profile=pickedProfile||(types.length===1?types[0]:null);
      rows.push({id,value,name,...(isSinglePartyEquipment(field,record)?{singleCopy:true}:{}),...(moveOwners.has(id)?{moveFrom:moveOwners.get(id)}:{}),...(unitFilterEvidence.get(id)?.length?{kitEvidence:unitFilterEvidence.get(id)}:{}),...(esper?{stats,evocationName:esper.evocationName,
        ...(esperSearch.board?{matchEffects:esper.boardBonuses[esperSearch.board]}:{}),
        ...(esper.boardStatMatch?{boardStatMatch:esper.boardStatMatch,
          boardRouteStats:{agi:esper.filteredStats.spd,aim:esper.filteredStats.hit}}:{}),
        ...(esper.boardCommit?{boardCommit:esper.boardCommit}:{}),
        ...(!['hp','atk','mag','spd','name'].includes(esperSearch.sort)&&Number.isFinite(stats[esperSearch.sort])?{matchStat:statLabels[esperSearch.sort]+' '+stats[esperSearch.sort]}:{})
      }:{}),...(gearIndex&&unit?{wearerMechanics:gearPickerWearerMechanics(projectedGearIndex,unit,rules,gearGroups,mode)}:{}),detail:own?[detail,own.label].filter(Boolean).join(' · '):detail,...(detailParts?{detailParts:own?[...detailParts,{label:own.label}]:detailParts}:{}),...(profile?{equipmentProfile:{label:profile.label,stats:profile.stats,
        ...(pickedProfile&&types.length>1?{typeValue:id+':'+profile.id}:{})}}:types.length>1?{equipmentTypes:types}:{}),...(kind==='units'?{defaultSupports:partyMainJobDefaults(record,skills),defaultCombat:partyMainCombatDefaults(record,skills),defaultReincarnation:reincarnationProfile(record,'').mode}:{}),art:portraitUrl||(artType?catalogIcon(artType,testItem?.formationTestAppearanceSource||id)||'':null),exact:jumpQuery(name)===query,tmrAgility});
    }
    if(gearSearch){
      const searchable=['name','category','subtype','rarity','upgrade',...Object.keys(gearStatNames)];
      const specified=searchable.includes(gearSearch.sort)?gearSearch.sort:'';
      const sort=specified||(field==='gear3'?'spd':'name');
      const upgrade=/^(?:all|exact6|[0-6])$/.test(gearSearch.upgrade)?gearSearch.upgrade:gearUpgrade;
      const gearFilter={q:gearSearch.q,sort,upgrade,previewBestowed:Boolean(unit),
        order:gearSearch.order,category:gearSearch.category,subtype:gearSearch.subtype,rarity:gearSearch.rarity,
        stat:gearSearch.stat,min:gearSearch.min,'stat-rule':gearSearch['stat-rule'],scope:Object.hasOwn(gearScopes,gearSearch.scope)?gearSearch.scope:'',effect:gearSearch.effect};
      const matches=gearFind(gearCandidates,gearFilter);
      if(!matches.length){
        const catalogMatches=gearFind(Object.values(gearIndex).map(row=>({...row,preferredUpgrade:preferred.has(row.id)})),gearFilter);
        gearEmptyReason=catalogMatches.length?'not-eligible':'no-match';
        // Try dropping only one active catalog chip, while retaining search and every equip restriction.
        const removable={rarity:'Rarity',subtype:'Equipment type',category:'Category',scope:'Effect scope',effect:'Effect'};
        const remedies=Object.entries(removable).filter(([key])=>gearFilter[key]&&!(key==='category'&&field==='gear3'))
          .flatMap(([key,label])=>{
            const total=gearFind(gearCandidates,{...gearFilter,[key]:''}).length;
            return total?[{key,label,total}]:[];
          }).sort((a,b)=>a.total-b.total);
        gearRecovery=remedies[0];
        // Explain a named catalog match, never turn it into a selectable result.
        const q=jumpQuery(gearSearch.q);
        if(q){
          const strong=catalogMatches.filter(row=>jumpQuery(teamName(equipment[row.id]))===q);
          const notes=strong.map(row=>{
            const record=equipment[row.id],name=teamName(record);
            if(!gearFitsSlot(record,field))return {name,reason:record.data.trust?'Trust Master Rewards go in slot 3.':'Slot 3 only accepts Trust Master Rewards.'};
            if(unit&&!gearFits(record,unit,rules))return {name,reason:customJobLabel(unit.jobs?.[0]?.name||'')+' cannot equip this item.'};
            if(taken.has(row.id))return {name,reason:'Already equipped in another slot.'};
            return null;
          });
          if(notes.length&&notes.every(note=>note&&note.reason===notes[0]?.reason))gearNearMatch=notes[0];
        }
      }
      const rowById=new Map(rows.map(row=>[row.id,row]));
      const statKey=Object.hasOwn(gearStatNames,sort)?sort:gearSearch.stat;
      rows=matches.map(item=>({...rowById.get(item.id),
        ...(Object.hasOwn(gearStatNames,statKey)&&Number.isFinite(item.statValues[statKey])?
          {matchStat:gearStatNames[statKey]+' '+item.statValues[statKey]}:{}),
        ...(item.matchEffects.length?pickerMatchEffectPayload(item.matchEffects,row=>gearSearchEffectDisplay(row)+' · '+(gearScopes[row.scope[0]]||'Effect')):{})}));
      if(!specified&&!gearSearch.order)rows.sort((a,b)=>Number(b.exact)-Number(a.exact));
    }else if(cardMatchesById){
      const statKey=Object.hasOwn(gearStatNames,cardSearch.sort)?cardSearch.sort:cardSearch.stat;
      const counts=sortLimited?new Map(rows.map(row=>[row.id,limitedCount(cardMatchesById.get(row.id).item)])):null;
      if(continuous&&fit==='all'&&!sortLimited&&!filterParty&&!actionOnly){
        rows.sort((a,b)=>cardMatchesById.get(a.id).order-cardMatchesById.get(b.id).order);
        preWindowTotal=rows.length;
        if(equippedId)equippedIndex=rows.findIndex(row=>row.id===equippedId);
        const start=(Math.min(requestedChunk,Math.max(1,Math.ceil(rows.length/chunkSize)))-1)*chunkSize;
        rows=rows.slice(start,start+chunkSize);
      }
      rows=rows.flatMap(row=>{
        const {item}=cardMatchesById.get(row.id);
        const preview=pickerCardPartyPreview(item,catalogs.cards[row.id],{field,slot:pickingSlot||1,params,rules,units:catalogs.units,
          members:coverageUnits,formationSlots:pickedUnits.flatMap((unit,i)=>unit?[i+1]:[]),battleModes,fit,search:cardSearch});
        if(fit==='team'&&!preview.coverage||fit==='general'&&!preview.broad||filterParty&&preview.coverage!==slotCount)return [];
        const grantedActions=pickerCardGrantedActions(item,actionWearer,rules,battleModes);
        if(actionOnly&&!grantedActions.length)return [];
        const personal=pickerCardPersonalPreview(item,catalogs.cards[row.id],{field,slot:pickingSlot||1,params,rules,units:catalogs.units,wearer:actionWearer,battleModes,grantedActions});
        const mechanics=[...preview.rows.map(entry=>{
          const muted=!entry.activeInMode||Boolean(coverageUnits.length&&!entry.recipients.length);
          return {...entry,muted,status:!entry.activeInMode?'Other mode':muted?'No confirmed recipient in this formation':''};
        }),...personal];
        return [{...row,...(item.pickerHidden?{pickerHidden:item.pickerHidden}:{}),art:catalogIcon('vision-card-reference',row.id)||row.art,cost:item.cost,rarityLabel:itemRarities[item.rarity]||'',partyAbilities:preview.rows,mechanics,...(grantedActions.length?{grantedActions}:{}),
          ...(sortLimited?{limitedPartyCount:counts.get(row.id)}:{}),
          ...(coverageUnits.length?{partyCoverage:preview.coverage,partySize:coverageUnits.length,partyRecipients:preview.recipients}:{}),
          ...(fit==='general'?{broadPartyCount:preview.broad}:{}),
          ...(Object.hasOwn(gearStatNames,statKey)&&Number.isFinite(item.statValues[statKey])?
            {matchStat:gearStatNames[statKey]+' '+item.statValues[statKey]}:{}),
          ...(item.matchEffects.length?pickerMatchEffectPayload(item.matchEffects,effect=>cardEffectDisplay(effect)+' · '+(vcScopes[effect.scope[0]]||'Effect')):{})}];
      });
      rows.sort((a,b)=>(fit==='team'?b.partyCoverage-a.partyCoverage:fit==='general'?b.broadPartyCount-a.broadPartyCount:0)||
        (counts?counts.get(b.id)-counts.get(a.id):0)||cardMatchesById.get(a.id).order-cardMatchesById.get(b.id).order);
    }else if(unitMatches)rows.sort((a,b)=>unitMatches.get(a.id)-unitMatches.get(b.id));
    else if(esperMatches)rows.sort((a,b)=>esperMatches.get(a.id).order-esperMatches.get(b.id).order);
    else rows.sort((a,b)=>Number(b.exact)-Number(a.exact)||a.name.localeCompare(b.name,'en',{numeric:true}));
    const paginated=!continuous&&kind!=='espers'&&kind!=='cards';
    const size=paginated||continuous?chunkSize:Math.max(1,rows.length);
    const total=preWindowTotal??rows.length;
    if(equippedId&&preWindowTotal===null)equippedIndex=rows.findIndex(row=>row.id===equippedId);
    const pages=Math.max(1,Math.ceil(total/size)),page=Math.min(requestedChunk,pages);
    const visible=preWindowTotal===null?rows.slice((page-1)*size,page*size):rows;
    return json({items:visible.map(({tmrAgility,...row})=>row),total,page,pages,continuous,equippedPage:equippedIndex<0?null:Math.floor(equippedIndex/size)+1,
      sortedBy:field==='gear3'&&!gearSearch.sort&&!gearSearch.order?'agility':null,ownOnly,excludedEquipped:taken.size,paginated,...(gearEmptyReason?{gearEmptyReason}:{}),...(gearNearMatch?{gearNearMatch}:{}),...(gearRecovery?{gearRecovery}:{}),...(filterParty?{coverageMissing:coverageComplete?0:slotCount-coverageUnits.filter(Boolean).length,coverageRequired:slotCount}:{}),filtered:kind==='equipment'&&Boolean(unit),...(gearSearch&&unit?{equipJob:equipmentJobKey(unit.jobs?.[0]?.name??'')}:{}),...(cardSearch?{fitMessage,...(nearCardMatch&&total?{nearCardMatch}:{}),...(!total&&cardNearMatch?{cardNearMatch}:{})}:{})});
  }
  const allMembers=partySlotNumbers.map(number=>{
    const items={},raw={},input={},errors=[],invalid=[],rolls={},observedKeys={},selectedTypes={},loadoutConflicts={},issueFields={};
    const issue=(message,field)=>{const full='Unit '+number+' · '+message;errors.push(full);if(field)issueFields[full]=field;};
    for(const key of teamFields) {
      const field=teamKey(number,key);
      const value=(params.get(field)||'').slice(0,260);
      let item=read(teamTypes[key],value);
      if(privateTest&&['gear1','gear2'].includes(key)&&item?.id&&items.unit?.formationTestEquipment?.[item.id])item=items.unit.formationTestEquipment[item.id];
      input[key]=item ? (displays[teamTypes[key]].get(item.id)||'Unnamed item'):value;
      items[key]=item;
      if(privateTest&&key==='gear3'&&item?.id&&items.unit?.formationTestTmr?.id===item.id){
        items[key]=items.unit.formationTestTmr;
        raw[key]=items[key].data.status.at(-1);
      }else raw[key]=teamRaw(item,params,field);
      if(partyRollFields.includes(key)){
        if(item&&!gearFitsSlot(item,key)){
          const message=key==='gear3'?teamName(item)+' is not a Trust Master Reward. Slot 3 is for TMR gear only.':teamName(item)+' is a Trust Master Reward. Equip it in slot 3 (TMR).';
          loadoutConflicts[key]=message;
          issue(message,field);
          invalid.push(field);
          continue;
        }
        const requested=params.get(field+'-type'),options=equipmentTypeOptions(item);
        const typed=options.find(type=>requested===item.id+':'+type.id);
        if(typed&&options.length>1)selectedTypes[key]=typed.id;
        else if(requested&&item&&requested.startsWith(item.id+':')&&!typed){
          invalid.push(field+'-type');issue(teamNames[key]+': that equipment type is unavailable.',field+'-type');
        }
      }
      if (value && !item) {
        issue(teamNames[key]+': choose a matching record for “'+value+'”.',field);
        invalid.push(field);
      }
    }
    // The picker prevents new illegal gear, but imported/older formations can
    // bypass it. Reuse the same equip predicate for every surface.
    for(const key of partyRollFields){
      const gear=items[key];
      if(!items.unit||!gear||loadoutConflicts[key]||gearFits(gear,items.unit,rules))continue;
      const field=teamKey(number,key);
      const message=teamNames[key]+': '+teamName(items.unit)+' cannot equip '+teamName(gear)+'.'+(gear.formationTestEquipEligibility===null?' Private restriction applicability is unverified.':gear.formationTestEquipEligibility===false?' Private native equip restriction is not met.':'');
      loadoutConflicts[key]=message;
      invalid.push(field);
      issue(message,field);
    }
    const reincarnation=reincarnationProfile(items.unit,params.get(teamKey(number,'reincarnation'))||'');
    if(reincarnation.invalid)errors.push('Unit '+number+' · reincarnation values must be within the unit’s recorded caps.');
    const supportChoices=partySupportChoices(items.unit,skills);
    const usedSupports=new Set();
    const supports=partySupportFields.map(key=>{
      const field=teamKey(number,key),savedId=params.get(field)||'';
      if(!savedId)return null;
      const id=items.unit?.id==='UN_PRS5_P_QUNT'&&savedId===queenPlaytestSupportBase?
        items.unit.resolvedAbilityIds?.[savedId]||savedId:savedId;
      const option=supportChoices.find(row=>row.id===id);
      if(!option||usedSupports.has(id)){
        issue((key==='support1'?'Support 1':'Support 2')+': '+(usedSupports.has(id)?'already selected in the other support slot.':'choose a support available to this unit.'),field);
        invalid.push(field);return null;
      }
      usedSupports.add(id);return option;
    });
    const combatChoices=partyCombatChoices(items.unit,skills);
    const combat=Object.fromEntries(partyCombatFields.map(key=>{
      const field=teamKey(number,key),id=params.get(field);
      const option=id&&combatChoices[key].find(row=>row.id===id);
      if(id&&!option){invalid.push(field);issue(partyCombatLabels[key]+': choose an option available to this unit.',field);}
      return [key,option||null];
    }));
    const trustTmr=items.unit&&gearFitsSlot(items.gear3,'gear3')&&gearFits(items.gear3,items.unit,rules)?items.gear3:null;
    // Stones belong to the formation member, not the selected TMR. Keep
    // them in the draft when the TMR is removed, but don't apply the stats.
    const trust=partyTruststonePreview(materia,trustTmr?params.get(teamKey(number,'trust-stones'))||'':'',trustTmr?params.get(teamKey(number,'trust-perks'))||'':'',trustTmr);
    errors.push(...trust.errors.map(message=>'Unit '+number+' · '+message));
    for(const [key,value] of Object.entries(trust.stats))raw.gear3={...raw.gear3,[key]:(raw.gear3[key]||0)+value};
    for(const key of partyRollFields){
      const field=teamKey(number,key)+'-observed',text=params.get(field)||'';
      if(!text.trim())continue;
      const id=items[key]?.id;
      const bound=text.includes(':')?text:id+':'+text.trim();
      const record=parsePartyRoll(bound);
      if(!id||!record||!gearFitsSlot(items[key],key)||(record.id===id&&items.unit&&!gearFits(items[key],items.unit,rules))){
        errors.push('Unit '+number+' · enter valid observed stats for compatible equipped gear, or clear the field.');
        invalid.push(field);continue;
      }
      // A saved roll is never automatically used on a newly selected item.
      if(record.id!==id){invalid.push(field);errors.push('Unit '+number+' · clear observed stats for the previous item.');continue;}
      rolls[key]=bound;observedKeys[key]=Object.keys(record.stats);
      raw[key]={...raw[key],...record.stats};
    }

    if (!items.unit && teamFields.slice(1).some(key=>items[key]))
      errors.push('Unit '+number+' · choose the unit to apply this loadout.');
    const stages=items.esper?.variants?.length || 0;
    const stageInput=params.get(teamKey(number,'esper-stage'))||'';
    const selected=Number(stageInput);
    const esperStage=selected>=1&&selected<=stages&&Number.isInteger(selected)?selected:stages;
    const resonanceInput=params.get(teamKey(number,'esper-resonance'));
    const hasResonance=resonanceInput!==null&&resonanceInput!=='';
    const legalResonance=/^(?:[1-9]|10)$/.test(resonanceInput??'');
    const esperResonance=legalResonance&&items.esper?Number(resonanceInput):defaultEsperResonance;
    if(hasResonance&&(!legalResonance||!items.esper))
      errors.push('Unit '+number+' · Esper Resonance requires a selected Esper and a level from 1 to 10.');
    const elder=elderOnCard(items.card2,params,params.get(teamKey(number,'sub-rank')));
    const board=items.esper?esperBoard(boardData,items.esper):null;
    const nodeText=params.get(teamKey(number,'esper-board'))||'';
    const boardIds=partyBoardIds(nodeText);
    const boardReport=board&&boardIds?calculateBoard(board,boardIds,esperStage):null;
    if(nodeText&&!boardReport?.valid)errors.push('Unit '+number+' · Esper board exceeds its SP, is disconnected, or contains unavailable nodes.');
    if(stageInput&&(!Number.isInteger(selected)||selected<1||selected>stages))errors.push('Unit '+number+' · Esper awakening is unavailable.');
    for(const key of partyTierKeys){
      const tierInput=params.get(teamKey(number,key)+'-tier');
      if(!tierInput)continue;
      const tier=Number(tierInput),available=(items[key]?.data?.status||items[key]?.statsByTier||[]).length;
      if(!Number.isInteger(tier)||tier<1||tier>available)errors.push('Unit '+number+' · '+teamNames[key]+' stat tier is unavailable.');
    }
    return {number,input,raw,items,params,selectedTypes,masteryCards:cards,errors,issueFields,invalid,loadoutConflicts,tmrConflict:loadoutConflicts.gear3,esperStage,esperResonance,elder,boardReport,nodeText,trust,trustTmr,supportChoices,supports,combatChoices,combat,reincarnation,rolls,observedKeys};
  });
  const members=allMembers.slice(0,slotCount);
  const owners={Equipment:new Map(),TMR:new Map(),Esper:new Map(),'Vision Card':new Map()};
  for(const member of members){
    if(!member.items.unit)continue;
    for(const key of ['gear1','gear2','gear3','esper','card1','card2']){
      const item=key==='gear3'?member.trustTmr:member.items[key];
      if(!item)continue;
      const label=uniquePartyLabel[key]||(isSinglePartyEquipment(key,item)?'Equipment':null);
      if(!label||label==='Equipment'&&(member.loadoutConflicts[key]||member.invalid.includes(teamKey(member.number,key))))continue;
      const previous=owners[label].get(item.id);
      if(!previous){owners[label].set(item.id,{slot:member.number,field:key});continue;}
      const message='Only one copy of '+teamName(item)+' per party. Already equipped by Unit '+previous.slot+
        (label==='Vision Card'?' ('+partyCardSlot(previous.field)+')':'')+'.';
      if(key==='gear3')member.tmrConflict=message;
      (member.loadoutConflicts??={})[key]=message;
      const issue='Unit '+member.number+' · '+teamNames[key]+': '+message;
      member.errors.push(issue);member.issueFields[issue]=teamKey(member.number,key);
      member.invalid.push(teamKey(member.number,key));
    }
  }
  if(params.get('view')==='formation-card-swap'){
    const destination=Number(params.get('swap-member')),field=params.get('swap-slot'),id=params.get('swap-card');
    if(!Number.isInteger(destination)||!members[destination-1]?.items.unit||!['card1','card2'].includes(field)||!id||!Object.hasOwn(cards,id))
      return apiError('Choose an occupied slot and a known Vision Card.',400);
    if(members.some(member=>['card1','card2'].some(key=>member.items[key]?.id===id&&(member.number!==destination||key!==field))))
      return apiError('That Vision Card is already equipped in another slot.',409);
    const same=members[destination-1].items[field];
    return Response.json({...formationCardSwapForecast(members,destination,field,cards[id],mode,rules,skills,effects),
      current:same?teamName(same):null},{headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
  }
  if(params.get('view')==='party-bestowed'){
    const member=members[Number(params.get('member'))-1],field=params.get('slot')||'gear1';
    if(!member||!partyBestowedFields.includes(field))return apiError('Choose an active party member.',400);
    return Response.json({html:renderPartyBestowed(member,field,equipment,rules,mode,skills,effects)},{headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
  }
  if(params.get('view')==='commander-picker')return json(commanderPickerData(members,mode));
  if(params.get('view')==='party-materia'){
    const member=members[Number(params.get('member'))-1];
    if(!member?.trustTmr)return apiError('Equip a compatible TMR before editing Truststones.');
    return json(materiaCatalog(materia,{rarity:'UR'}));
  }
  const selectedCommander=params.get('commander');
  if(selectedCommander){
    if(!Object.hasOwn(commanderData.profiles,selectedCommander))members[0].errors.push('Choose a Commander available in the archive.');
    else if(members.some(member=>member.items.unit?.id===selectedCommander))members[0].errors.push('A unit cannot be both Commander and deployed.');
  }
  const firstUnit=members.find(member=>member.items.unit)?.number||1;
  const requested=Number(params.get('inspect'));
  const requestedSlot=partySlotNumbers.slice(0,slotCount).includes(requested)?requested:0;
  const inspect=structured?(requestedSlot||1):(members[requestedSlot-1]?.items.unit?requestedSlot:firstUnit);
  if(params.get('view')==='trial-candidates'){
    const selected=members[requestedSlot-1],unit=selected?.items.unit;
    if(!unit)return apiError('Choose an occupied active Formation slot.',400);
    const errors=members.flatMap(member=>member.errors);
    if(errors.length)return json({error:'Fix the invalid baseline build first.',details:errors},400);
    const fields=teamFields.filter(field=>field!=='unit');
    const locks=new Set((params.get('locked-slots')||'').split(',').filter(field=>fields.includes(field)));
    const requestedField=params.get('trial-field')||'';
    if(requestedField&&!fields.includes(requestedField))return apiError('Choose a known loadout slot.',400);
    const scope=fields.filter(field=>(!requestedField||requestedField===field)&&selected.items[field]&&!locks.has(field));
    const q=jumpQuery((params.get('q')||'').slice(0,100));
    const words=q.split(' ').filter(Boolean),requestedPage=Math.max(1,Math.trunc(Number(params.get('page')))||1);
    const reserve=params.get('reserve-teammates')!=='0';
    let reservedCount=0;
    const rows=scope.flatMap(field=>{
      const kind=teamTypes[field],current=selected.items[field];
      const ordinaryGear=isOrdinaryPartyGear(field);
      const unique=uniquePartyGroups[field]||(ordinaryGear?['gear1','gear2']:[]);
      const taken=new Set(members.filter(member=>member.items.unit).flatMap(member=>unique
        .filter(key=>member.number!==selected.number||key!==field).map(key=>member.items[key]?.id)
        .filter(id=>id&&(!ordinaryGear||isSinglePartyEquipment(field,equipment[id])))));
      const reserved=new Set(reserve?members.filter(member=>member.number!==selected.number&&member.items.unit).flatMap(member=>
        fields.filter(key=>teamTypes[key]===kind).map(key=>member.items[key]?.id).filter(Boolean)):[]);
      return [...displays[kind]].flatMap(([id,label])=>{
        const item=catalogs[kind][id];
        if(id===current.id||kind==='equipment'&&(!gearFitsSlot(item,field)||!gearFits(item,unit,rules)))return [];
        const name=teamName(item);
        if(words.some(word=>!jumpQuery(name+' '+label+' '+id).includes(word)))return [];
        if(reserved.has(id)){reservedCount++;return [];}
        if(taken.has(id))return [];
        const types=kind==='equipment'?equipmentTypeOptions(item):[];
        const variants=types.length>1?types:[null];
        return variants.map(type=>({field,id,from:current.id,fromName:teamName(current),name,exact:jumpQuery(name)===q||jumpQuery(id)===q,
          ...(params.get('lab-loadout')==='1'&&kind==='equipment'?{art:catalogIcon('equipment',id)||null}:{}),
          ...(type?{type:type.id,profile:type.label}:{})}));
      });
    }).sort((a,b)=>Number(b.exact)-Number(a.exact)||a.name.localeCompare(b.name,'en',{numeric:true})||
      a.field.localeCompare(b.field)||a.id.localeCompare(b.id)||String(a.type||'').localeCompare(String(b.type||'')));
    const size=12,total=rows.length,pages=Math.max(1,Math.ceil(total/size)),page=Math.min(requestedPage,pages);
    // Candidate records are not forecasts. The caller must pass each through
    // the normal Formation validation and reload its actual projected stats.
    return json({items:rows.slice((page-1)*size,page*size).map(({exact,...row})=>row),total,page,pages,slots:scope,reservedCount});
  }
  if(params.get('view')==='matchup-gear'){
    const errors=members.flatMap(member=>member.errors);
    if(!formationView||errors.length)return apiError('Resolve Formation A before comparing gear.',400);
    const slots=members.filter(member=>member.items.unit);
    const itemBrief=item=>({id:item.id,name:teamName(item),art:catalogIcon('equipment',item.formationTestAppearanceSource||item.id)||null});
    const findings=formationCoverageGearFinds(slots,equipment,rules,mode,skills,effects);
    return json({archiveSha256:rules.sha256,findings:findings.map(({item,slot,preferred})=>{
      const member=slots.find(row=>row.number===slot);
      const holders=slots.flatMap(row=>['gear1','gear2','gear3'].flatMap(field=>row.items[field]?.id===item.id?[{slot:row.number,field,name:teamName(row.items.unit)}]:[]));
      const fields=preferred?['gear1','gear2']:['gear1','gear2','gear3'];
      const placements=fields.flatMap(field=>{
        const old=member.items[field];
        if(!old||old.id===item.id||!gearFitsSlot(item,field)||!gearFits(item,member.items.unit,rules))return [];
        const oldRole=old.data.type,newRole=item.data.type;
        if(!Number.isInteger(oldRole)||oldRole!==newRole)return [];
        return [{field,from:itemBrief(old)}];
      });
      return {...itemBrief(item),slot,holders,placements};
    })});
  }
  if(params.get('view')==='catalog-trial'){
    const occupied=members.filter(member=>member.items.unit);
    const fields=teamFields.filter(field=>field!=='unit');
    const inspected=members[inspect-1],selected=inspected?.items.unit;
    const field=params.get('trial-field');
    const errors=members.flatMap(member=>member.errors);
    if(field&&partyRollFields.includes(field)){
      const item=inspected?.items[field];
      if(!selected||!gearFits(item,selected,rules)||!gearFitsSlot(item,field))
        errors.push('Unit '+inspect+' · '+teamNames[field]+': this equipment cannot be equipped in this slot by this unit.');
    }
    const report=selected?partyStatsReport(members,inspect,rules,mode,skills,effects,'permanent'):null;
    return json({
      inspect,mode:partyModeName(mode),
      slots:occupied.map(member=>({number:member.number,unit:teamName(member.items.unit),
        items:{...Object.fromEntries(fields.map(field=>[field,teamName(member.items[field])||null])),
          ...(partySupportFields.includes(field)?{[field]:member.supports[partySupportFields.indexOf(field)]?.name||null}:{})}})),
      errors,
      stats:(report?.stats||[]).filter(row=>Number.isFinite(row.value)).map(({key,name,value,estimated})=>({key,name,value,estimated:Boolean(estimated)}))
    });
  }
  if (params.get('view')==='damage-formation-stats') {
    if(!requestedSlot||!members[requestedSlot-1]?.items.unit)return apiError('Select an occupied Formation slot.');
    return json({html:partyStatsReport(members,requestedSlot,rules,mode,skills,effects)});
  }
  if (params.get('view')==='damage-inputs') {
    const mapBattle=params.get('battle')==='map';
    const unresolvedSlots=members.filter(member=>member.input.unit&&!member.items.unit).map(member=>member.number);
    if(!members.some(member=>member.items.unit))return json({attacker:null,attackers:[],unresolvedSlots});
    const allowed=new Set(['hp','atk','mag','dex','spd','luk','hit','avd','crt','crta','brv','fai','dmax','def','mnd',...Object.keys(permanentResLabels),...Object.keys(permanentAilmentLabels),...Object.keys(permanentCombatLabels),...Object.values(permanentAttackModifiers).map(([key])=>key)]);
    if(mapBattle)for(const key of ['ap','mp','mov','jmp'])allowed.add(key);
    const [kitLinks,visionIndex]=await Promise.all([tableData('mastery-links'),
      members.some(member=>member.items.card1||member.items.card2)?cardIndex():null]);
    const battleModes=mode===4?[2,3]:[mode];
    const attackers=members.filter(member=>member.items.unit).map(member=>{
      const unit=member.items.unit;
      const projection=partyStatsReport(members,member.number,rules,mode,skills,effects,'permanent');
      const criticalDamage=projection.stats.find(row=>row.key==='crit-dmg');
      const visionActions=['card1','card2'].flatMap(field=>{
        const card=member.items[field], indexed=card&&visionIndex?.records[card.id];
        if(!indexed)return [];
        return pickerCardGrantedActions(indexed,unit,rules,battleModes).map(action=>({...action,
          source:{kind:'vision-card',id:card.id,name:indexed.name,slot:field,modes:action.modes}}));
      });
      const offense={};
      for(const {name,amount,source} of projection.modifiers){
        if(name!=='Healing Power'&&!/Eater|Killer|Damage Boost|Chain Resistance|Chain Res/i.test(name)||source.startsWith('Vision Mastery ·')&&/Damage Boost/i.test(name))continue;
        const value=Number(String(amount).replace('−','-').replace(/%$/,''));
        if(Number.isFinite(value))offense[name]=(offense[name]??0)+value;
      }
      const startsFloating=mapBattle&&member.supports.some(support=>{
        const skill=skills[support?.id];
        return skill?.data?.type===3&&(skill.effectIds?.self??[]).some(id=>{
          const buff=effects[id],b=buff?.data;
          return b?.timing===0&&b.rate===200&&!b.chktgt&&!b.chktiming&&!b.turn&&!b.continues?.length&&
            sourceEffectFields(buff).some(row=>row.type===110&&row.calc===30&&!row.conditions.length&&!row.tags.length&&!row.linkedId);
        });
      });
      const hasEvocationGaugeModifiers=mapBattle&&projection.modifiers.some(row=>/^Evocation Gauge (?:Boost|Acquisition)/i.test(row.name)&&
        !/^[+−-]?0%?$/.test(String(row.amount).trim()));
      const openingDamageTriggers=mapBattle?mapStartingDamageTriggers(member,skills,effects):[];
      const openingMultiHitRecovery=mapBattle?mapStartingMultiHitRecovery(member,skills,effects):null;
      const equippedEsper=mapBattle&&!member.loadoutConflicts?.esper?member.items.esper:null;
      const evocation=equippedEsper?esperEvocation(equippedEsper):null;
      const esperPortrait=equippedEsper?(catalogIcon('esper-battle',equippedEsper.id)||catalogIcon('espers',equippedEsper.id)):null;
      const granted=evocation?[...visionActions,{id:evocation.id,name:evocation.name,
        source:{kind:'esper',id:equippedEsper.id,name:teamName(equippedEsper)}}]:visionActions;
      const equipmentActions=['gear1','gear2','gear3'].flatMap(field=>{
        const item=member.items[field];
        if(!item||member.invalid?.includes(field)||member.loadoutConflicts?.[field])return [];
        return [...new Set(item.abilityIds??[])].flatMap(id=>equipmentGrantedAction(item,skills[id])?
          [{id,name:skills[id].name,source:{kind:'equipment',id:item.id,name:teamName(item),slot:field}}]:[]);
      });
      const grantedActions=[...granted,...equipmentActions];
      const contextEsper=!mapBattle&&!member.invalid?.includes('esper')&&!member.loadoutConflicts?.esper&&member.items.esper?esperEvocation(member.items.esper):null;
      const contextGrants=contextEsper?[...grantedActions,{id:contextEsper.id,source:{kind:'esper'}}]:grantedActions;
      const {skills:moveSkills,effects:moveEffects}=mapBattle?mapVerifiedAileenRecords(unit,skills,effects):{skills,effects};
      const moves=formationDamageMoves(member,moveSkills,moveEffects,grantedActions,mapBattle,null,undefined,privateTest&&!mapBattle);
      const mapStats=mapBattle?Object.fromEntries(projection.stats.filter(row=>allowed.has(row.key)&&Number.isFinite(row.value)).map(row=>[row.key,row.value])):null;
      if(mapStats){
        // Archive move geometry already has base range. The permanent report lists
        // effect 152 (flat Range Up) as a modifier, not part of that base range.
        mapStats.range=projection.modifiers.filter(row=>row.name==='Range'&&/^[+−-]?\d+$/.test(String(row.amount)))
          .reduce((total,row)=>total+Number(String(row.amount).replace('−','-')),0);
      }
      const castTime=mapBattle?{attack:0,support:0}:null;
      if(castTime)for(const {name,amount} of projection.modifiers){
        const lane=/^Non-Attack (?:Ability )?Activation Time$/i.test(name)?'support':/^Attack (?:Ability )?Activation Time$/i.test(name)?'attack':null;
        if(lane&&/^[+−-]?\d+$/.test(String(amount)))castTime[lane]+=Number(String(amount).replace('−','-'));
      }
      const initialPercent=mapBattle?mapOpeningJobAp[unit.jobs?.[0]?.id]:undefined;
      const initialBonus=mapBattle?projection.modifiers.filter(x=>x.name==='Initial AP'&&!String(x.amount).includes('%'))
        .map(x=>Number(String(x.amount).replace('−','-'))).filter(Number.isFinite).reduce((a,b)=>a+b,0):0;
      const initialAp=Number.isFinite(initialPercent)&&Number.isFinite(mapStats?.ap)?
        Math.max(0,Math.min(mapStats.ap,Math.floor(mapStats.ap*initialPercent/100)+initialBonus)):null;
      const forecastOmissions=mode!==1&&unit.id==='UN_LW_P_WLTA'&&
        resolvedMasterAbility(unit,skills)?.id===valtoaDec12Ma3Id?
        ['Valtoa’s Duel opening aura (Wind Res and Barrier Destruction Seal protection)']:null;
      return {slot:member.number,id:unit.id,name:teamName(unit),portrait:damageUnitPortrait(unit),element:unit.elementIds?.[0]||0,species:unit.speciesIds??damageUnitSpeciesById[unit.id]??null,quest:mode===1,offense,
        ...(privateTest?{testCosts:[...formationDamageActions(member,moveSkills,contextGrants)]
          .filter(({record})=>(unit.formationCostIds||unit.formationDraftActions)?.includes(record.id))
          .map(({record,d,name})=>({name,id:record.id,ap:d.cost_ap,tp:d.cost_mp}))}:{}),
        approximateLoadout:Boolean(member.errors.length),jobGroups:unitJobGroups(unit),
        ...(!mapBattle&&params.get('lab-loadout')==='1'?{labEquipment:['gear1','gear2','gear3'].flatMap(field=>{
          const item=member.items[field];if(!item||member.invalid?.includes(field)||member.loadoutConflicts?.[field])return [];
          return [{field,id:item.id,name:teamName(item),profile:equippedTypeSummary(member,field),art:catalogIcon('equipment',item.id)||null}];
        })}:{}),
        ...(forecastOmissions?{forecastOmissions}:{}),
        ...(!mapBattle?{mainJob:customJobLabel(unit.jobs?.[0]?.name||'')}:{}),
        ...(!mapBattle?{rawBaseStats:{atk:member.raw.unit.atk,mag:member.raw.unit.mag},buffContext:formationBuffContext(unit,member.number,projection,[...formationDamageActions(member,moveSkills,contextGrants)].map(x=>x.record.id))}:{}),
        ...(Number.isFinite(criticalDamage?.effectiveValue)?{criticalDamage:{raw:criticalDamage.value,effective:criticalDamage.effectiveValue,cap:criticalDamage.cap,capAssumed:true}}:{}),
        ...(privateTest&&!mapBattle?{equipmentStats:{atk:projection.gearOverlapByKey?.atk?.total??0,mag:projection.gearOverlapByKey?.mag?.total??0}}:{}),
        ...(mapBattle?{equipmentStats:{atk:projection.gearOverlapByKey?.atk?.total??0,mag:projection.gearOverlapByKey?.mag?.total??0},battle:{castTime,initialAp,initialApPercent:initialPercent??null,initialApBonus:initialBonus,hasEvocationGaugeModifiers,...(startsFloating?{startsFloating:true}:{}),...(openingDamageTriggers.length?{openingDamageTriggers}:{}),...(openingMultiHitRecovery?{openingMultiHitRecovery}:{}),esper:equippedEsper?{name:teamName(equippedEsper),portrait:esperPortrait}:null},
          mapMoves:mapBattleFormationMoves(member,moveSkills,moveEffects,grantedActions,moves,kitLinks,params.get('coverage'))}:{}),
        lanes:[...formationKitPenetrations(member,skills,effects,visionActions)], moves,kit:formationDamageKit(member,skills,effects,kitLinks,visionActions),
        holo:holoMasteryReport(member,mode===4?2:mode).entries.filter(row=>[517,518,358,359,360,361,362].includes(row.type)&&!row.conditional&&!row.tags.length)
          .reduce((sum,row)=>({...sum,[row.type]:(sum[row.type]??0)+row.value}),{}),
        estimated:projection.stats.filter(row=>allowed.has(row.key)&&row.estimated).map(row=>row.key),
        basicStats:Object.fromEntries(projection.stats.flatMap(row=>{
          const basic=permanentStatColumns(row).basic;
          return allowed.has(row.key)&&Number.isFinite(basic)?[[row.key,basic]]:[];
        })),
        stats:mapStats??Object.fromEntries(projection.stats.filter(row=>allowed.has(row.key)&&Number.isFinite(row.value)).map(row=>[row.key,row.value]))};
    });
    return json({attacker:attackers.find(row=>row.slot===inspect)??attackers[0],attackers,unresolvedSlots,
      ...(scenarioArchive?{scenarioArchive:{version:1,revision:rules.sha256,unit:params.get('unit'),mode}}:{})});
  }
  if(params.get('view')==='lab-pin'){
    if(!formationView||structured||portable||![1,4].includes(mode)||params.getAll('view').length!==1)
      return apiError('Pinning is available in Formation and WBEL Formation.',400);
    const selected=members.filter(member=>member.items.unit);
    if(!selected.length||members.some(member=>member.errors.length))return apiError('Resolve the Formation choices before pinning a baseline.',400);
    const isStandard=member=>{
      const page=catalog.get(member.items.unit.workshop?.slug);
      return page&&!isCustomRosterUnit(page)&&!groupFor(page)&&!isTestVariant(page);
    };
    if(!selected.every(isStandard))return apiError('This Formation includes records not supported by Matchup Lab.',400);
    if(league){
      const lineup=selected.map(member=>member.items.unit.id);
      const tiers=lineup.map(id=>Object.hasOwn(wbelRoster,id)&&wbelRoster[id]?.eligible===true?wbelRoster[id].tier:null);
      if(lineup.length!==3||new Set(lineup).size!==3||tiers.some(tier=>![1,2,3].includes(tier))||suppressedCommander)
        return apiError('Pin three distinct WBEL-eligible units without a Commander.',400);
      if(tiers.filter(tier=>tier===1).length>1||(tiers.includes(1)&&!tiers.includes(3)))
        return apiError('WBEL allows at most one Tier 1, and it must be paired with a Tier 3.',400);
    }
    try{
      const key=partyParamsFromBuild(portableParty(members,mode,inspect,gearUpgrade,rules.sha256));
      const search='?'+key;
      if(search.length>16000)return apiError('This Formation is too large to pin in this tab.',400);
      return json({v:1,mode:String(mode),search,archiveSha256:rules.sha256,...(league?{formation:'/wbel/formation'}:{})});
    }catch{return apiError('Could not verify the exact Formation selections.',400);}
  }
  if(!privateTest&&params.get('view')==='private-party-export')return apiError('This export is available only in the local private Builder.',404);
  if(portable||params.get('view')==='party-export'||params.get('view')==='private-party-export'){
    const errors=members.flatMap(member=>member.errors);
    if(errors.length)return json({error:'Fix the invalid build choices first.',details:errors},400);
    if(!members.some(member=>member.items.unit))return apiError('Choose at least one unit before sharing a party.',400);
    if(portable){
      const parsed=new URLSearchParams(params);
      parsed.set('inspect',String(inspect));
      return json({path:'/unit-builder?'+parsed,mode:partyModeName(mode),
        comparison:portableParty(members,mode,inspect,gearUpgrade,rules.sha256).members,
        archiveDiffers:typeof portable.archiveSha256==='string'&&portable.archiveSha256!==rules.sha256,
        members:members.map(member=>({slot:member.number,name:teamName(member.items.unit)||null,
          esper:teamName(member.items.esper)||null,nodeCount:member.boardReport?.selected.length||0,
          awakening:member.esperStage||null,resonance:member.items.esper?member.esperResonance:null,
          supportCount:member.supports.filter(Boolean).length,stoneCount:member.trust.stoneIds.filter(Boolean).length}))});
    }
    return new Response(JSON.stringify(portableParty(members,mode,inspect,gearUpgrade,rules.sha256),null,2)+'\n',
      {headers:{'content-type':'application/json; charset=utf-8','content-disposition':'attachment; filename="visions-workshop-party.json"',
        'cache-control':'no-store','x-content-type-options':'nosniff'}});
  }
  if (structured) {
    const errors=members.flatMap(member=>member.errors);
    if (errors.length) return json({error:'Loadout contains unknown or ambiguous records',details:errors},400);
    if (!members[inspect-1]?.items.unit) return apiError('Select a valid unit to inspect');
    return json({...partyStatsReport(members,inspect,rules,mode,skills,effects,true),builderPath:url.pathname+(safePartyShareParams(params).size?'?'+safePartyShareParams(params):'')});
  }
  const report=partyStatsReport(members,inspect,rules,mode,skills,effects);
  const inspectOptions=members.map(member=>[member.number,'Unit '+member.number+(member.items.unit?' · '+teamName(member.items.unit):' · empty')]);
  const clearPaths=allMembers.map(member=>{
    const query=safePartyShareParams(params);
    for(const field of [...teamFields,...partySupportFields,...partyCombatFields,'reincarnation','esper-stage','esper-board','esper-resonance','sub-rank','trust-stones','trust-perks','commander-effects']){
      const key=teamKey(member.number,field);
      query.delete(key);query.delete(key+'-tier');query.delete(key+'-observed');query.delete(key+'-type');
    }
    if(Number(query.get('inspect'))===member.number)query.delete('inspect');
    return url.pathname+(query.size?'?'+query:'');
  });
  const invalid=members.flatMap(member=>member.invalid);
  const loadoutConflicts=Object.fromEntries(members.flatMap(member=>Object.entries(member.loadoutConflicts||{}).map(([key,value])=>[teamKey(member.number,key),value])));
  const tmrConflicts=Object.fromEntries(Object.entries(loadoutConflicts).filter(([key])=>key.endsWith('gear3')));
  const validation=members.flatMap(member=>member.errors.map(message=>({slot:member.number,message,field:member.issueFields[message]||null})));
  const formatCheck={mode:partyModeName(mode),slots:slotCount,occupied:members.filter(member=>member.items.unit).length};
  const formationCost=formationCostSummary(members);
  const canShare=!privateTest&&members.some(member=>member.items.unit)&&!validation.length;
  const canonical=safePartyShareParams(params);
  // Save the effective choice, even when an older URL omitted the toggle.
  canonical.set('vision-mastery',visionMasteryEnabled(params)?'1':'0');
  if(mode!==1)for(const key of [...canonical.keys()])if(/^p[45]-/.test(key))canonical.delete(key);
  if(canonical.has('inspect'))canonical.set('inspect',String(inspect));
  for(const member of members)for(const key of teamFields){
    const item=member.items[key];
    if(item)canonical.set(teamKey(member.number,key),item.id);
    if(partyRollFields.includes(key)){
      if(member.selectedTypes[key])canonical.set(teamKey(member.number,key)+'-type',item.id+':'+member.selectedTypes[key]);
      else canonical.delete(teamKey(member.number,key)+'-type');
    }
    if(member.rolls[key])canonical.set(teamKey(member.number,key)+'-observed',member.rolls[key]);
  }
  for(const member of members){
    if(member.reincarnation.mode)canonical.set(teamKey(member.number,'reincarnation'),member.reincarnation.mode);
  }
  const queryString=canonical.size?'?'+canonical:'';
  const sharePath=url.pathname+queryString;
  const copyPath=canShare?await compactPartySharePath(url,canonical.toString()):sharePath;
  const alternatePath=partyStylePath(formationView,canonical);
  const reincarnationSlots=allMembers.map(member=>({id:member.items.unit?.id||'',controls:reincarnationControls(member)}));
  const statProjections=members.map(member=>member.items.unit?partyStatsReport(members,member.number,rules,mode,skills,effects,'permanent'):null);
  const calcStats=formationView?[]:members.map((member,index)=>renderCalcPartyStats(member,statProjections[index],skills,effects));
  const {records:pickerCardRecords,jobs:pickerCardJobs}=await cardIndex();
  const bestowedContext={
    rules,equipment,mode,betaEchoes:url.origin==='http://127.0.0.1:4200'&&params.get('_formation-beta-ui')==='1'?formationMasteryEchoIndex(unitRecords,skills):null,gearDiscoveries:formationCoverageGearFinds(members,equipment,rules,mode,skills,effects),
    equippedGear:new Set(members.flatMap(member=>['gear1','gear2','gear3'].flatMap(field=>member.items[field]&&!member.loadoutConflicts?.[field]?[member.items[field].id]:[]))),
    units:catalogs.units,battleModes:mode===4?[2,3]:[mode],
    jobNames:new Map(unitRecords.flatMap(unit=>unit.jobs||[]).map(job=>[job.id,customJobLabel(job.name)])),
    cardRecords:members.some(member=>member.items.card1||member.items.card2)?pickerCardRecords:{}
  };
  const formationCards=await Promise.all(members.map(async(member,index)=>
    renderPartyFormationCard(member,statProjections[index],skills,effects,await formationDossierReports(member.items.unit).catch(()=>new Map()),bestowedContext,slotCount===5,formationView,url.origin==='http://127.0.0.1:4200'&&params.get('_formation-beta-ui')==='1')));
  const memberGearTypes=member=>member.items.unit?(rules.jobs[member.items.unit.jobs[0]?.id]||[]).join(','):'*';
  const gearTypes=allMembers.map(memberGearTypes);
  const subSlots=allMembers.map(member=>({eligible:elderCardEligible(member.items.card2),elder:member.elder}));
  const unitPortraits=allMembers.map(member=>partyUnitPortrait(member.items.unit));
  const combatSlots=allMembers.map(({combatChoices:choices,combat})=>({choices:{...choices,reaction:choices.reaction.map(row=>{
    const description=skills[row.id]?.description;
    return description?{...row,info:{description,effects:[]}}:row;
  })},selected:Object.fromEntries(partyCombatFields.map(key=>[key,combat[key]?.id||'']))}));
  const supportInfoLinks=allMembers.some(member=>member.supportChoices.length)?await tableData('mastery-links'):null;
  const supportSlots=allMembers.map(member=>({choices:member.supportChoices.map(row=>({...row,
    info:partySupportInfo(skills[row.id],effects,supportInfoLinks)})),selected:member.supports.map(row=>row?.id||'')}));
  const supportInfoBySlot=supportSlots.map(slot=>new Map(slot.choices.map(row=>[row.id,row.info])));
  const clearable=allMembers.map(member=>Object.values(member.input).some(Boolean));
  const boardSlots=allMembers.map(member=>({id:member.items.esper?.id||null,stages:member.items.esper?.variants.length||0,stage:member.esperStage||null,
    resonance:member.items.esper?member.esperResonance:null,
    nodes:member.boardReport?.selected||[],spent:member.boardReport?.spent||0,valid:!member.nodeText||member.boardReport?.valid===true}));
  const trustSlots=allMembers.map(member=>({id:member.trustTmr?.id||null,count:member.trust.stoneIds.filter(Boolean).length,valid:!member.trust.errors.length}));
  const job25Recommendations=renderFormationJob25Coverage(members,mode,rules,skills,effects,catalogs.cards,pickerCardRecords,league,privateTest);
  const vcRecipientMatrix=formationView?formationCardRecipientMatrix(members,mode,rules,skills,effects):'';
  const nativeCoverage=formationView?renderFormationNativeCoverage(members,unitRecords,equipment,rules,skills,effects,mode,league,selectedCommander,params,catalogs.cards,catalogs.espers):'';
  const job25Section=job25Recommendations?'<section class="formation-job25 team-report" aria-label="Recommended stats" data-formation-job25'+(privateTest?' data-private-recommendations':'')+'>'+(privateTest?'<details data-private-recommendations-fold><summary>Recommended stats</summary><div data-private-recommendations-content>'+job25Recommendations+'</div></details>':job25Recommendations)+'</section>':'';
  if (params.get('view')==='party-stats') return Response.json({html:report,job25Recommendations,vcRecipientMatrix,nativeCoverage,...(league?{wbelTeam:members.map(m=>m.items.unit?{id:m.items.unit.id,name:teamName(m.items.unit)}:null)}:{}),inspectOptions,inspect,invalid,validation,formatCheck,tmrConflicts,loadoutConflicts,canShare,elderRankMixed:elderRankMixed(params,members),clearPaths:clearPaths.slice(0,slotCount),sharePath,copyPath,boardSlots:boardSlots.slice(0,slotCount),subSlots:subSlots.slice(0,slotCount),gearTypes:gearTypes.slice(0,slotCount),trustSlots:trustSlots.slice(0,slotCount),observedEquipment:members.map(m=>m.rolls),equippedTypes:members.map(m=>Object.fromEntries(partyRollFields.map(key=>[key,equippedTypeSummary(m,key)]))),unitPortraits:unitPortraits.slice(0,slotCount),clearable:clearable.slice(0,slotCount),supportSlots:supportSlots.slice(0,slotCount),combatSlots:combatSlots.slice(0,slotCount),reincarnationSlots:reincarnationSlots.slice(0,slotCount),formationCost,alternatePath,formationCards,calcStats},{headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
  const select=(label,key,choices,current,invalid,help='Choose a support this unit can equip that isn’t in the other slot.')=>'<label>'+e(label)+'<select name="'+e(key)+'" aria-describedby="party-error-'+e(key)+'"'+
    (invalid?' aria-invalid="true"':'')+'>'+choices.map(([value,text,maxLevel,pickerOrder,info])=>'<option value="'+e(value)+'"'+(maxLevel>1?' data-ability-max':'')+(Number.isInteger(pickerOrder)?' data-ability-order="'+pickerOrder+'"':'')+(info?' data-ability-info="'+e(JSON.stringify(info))+'"':'')+(String(current)===String(value)?' selected':'')+'>'+e(text)+'</option>').join('')+
    '</select><small id="party-error-'+e(key)+'"'+(invalid?'':' hidden')+'>'+e(help)+'</small></label>';
  const choices=(label,key,options,current,hidden=false)=>'<fieldset class="party-control-group"'+(hidden?' hidden':'')+'><legend>'+e(label)+'</legend><div class="party-control-options">'+options.map(([value,name,empty])=>
    '<label class="party-control-choice"><input type="radio" name="'+key+'" value="'+value+'"'+(value===current?' checked':'')+(empty?' disabled':'')+'><span class="button client-enamel"'+(key==='inspect'?' data-party-inspect-label="'+value+'"':'')+'>'+e(name)+'</span></label>').join('')+'</div></fieldset>';
  const abilityPickerButton=(member,key,label,name)=>'<button type="button" class="party-ability-set-open" data-ability-set-slot="'+member.number+
    '" data-ability-set-field="'+key+'"'+(key.startsWith('support')?' data-equipped-passive-inspect aria-keyshortcuts="Shift+F10 ContextMenu"':'')+' aria-haspopup="dialog" title="'+e(name)+'" hidden><small>'+e(label)+'</small> <span>'+e(name)+'</span></button>';
  const combatRow=(member,key)=>'<div data-party-combat-field="'+key+'"'+(!member.combatChoices[key].length?' hidden':'')+'>'+
    select(partyCombatLabels[key],teamKey(member.number,key),[['','Not set'],...combatSlots[member.number-1].choices[key].map((row,index)=>[row.id,row.name,row.maxLevel,key==='subjob'?index:null,row.info])],
      member.combat[key]?.id||'',member.invalid.includes(teamKey(member.number,key)),'Choose an option available to this unit.')+
    abilityPickerButton(member,key,partyCombatLabels[key],member.combat[key]?.name||'Not set')+'</div>';
  const slots=allMembers.map(member=>'<fieldset class="team-member" id="party-member-'+member.number+'" data-party-member="'+member.number+'" data-party-selected-unit="'+e(member.items.unit?.id||'')+'" data-party-gear-types="'+e(memberGearTypes(member))+'"'+(member.number>slotCount?' hidden disabled':'')+'><legend tabindex="-1">Unit '+member.number+'<span data-party-member-name>'+(member.items.unit?' · '+e(teamName(member.items.unit)):'')+'</span></legend>'+
    '<a class="team-clear-member" data-team-clear="'+member.number+'" href="'+e(clearPaths[member.number-1])+'" aria-label="Clear Unit '+member.number+'" title="Clear Unit '+member.number+'"'+(!clearable[member.number-1]?' hidden':'')+'>×</a>'+
    teamFields.map(key=>{
    const field=teamKey(member.number,key);
    const isEquipment=teamTypes[key]==='equipment';
    const list=key==='gear3'?'team-tmr':'team-'+teamTypes[key];
    const browse='<button type="button" class="button client-enamel team-browse" tabindex="-1" title="Browse '+e(teamNames[key])+' (Alt+Down from the field)" data-party-pick="'+key+'" data-party-slot="'+member.number+'" aria-label="Browse '+teamNames[key]+' for Unit '+member.number+'" hidden><span aria-hidden="true">⌄</span></button>';
    const stoneButton='<button type="button" class="button client-enamel party-truststone-button" data-party-truststones="'+member.number+'" data-tmr-id="'+e(member.trustTmr?.id||'')+'"'+
      (!member.trustTmr?' disabled title="Select a compatible TMR first"':'')+'>'+
      (member.trust.errors.length?'Review Truststones':'Truststones'+(member.trust.stoneIds.some(Boolean)?' · '+member.trust.stoneIds.filter(Boolean).length+'/6':''))+'</button>';
    const boardButton='<button type="button" class="button client-enamel" data-party-board="'+member.number+'" data-esper-id="'+e(member.items.esper?.id||'')+'"'+(!member.items.esper?' disabled title="Choose an Esper first"':'')+'>'+
      (member.nodeText&&!member.boardReport?.valid?'Review Esper Board':'Esper Board'+(member.boardReport?.selected.length?' · '+member.boardReport.spent+' SP':''))+'</button>';
    const art=unitPortraits[member.number-1];
    const thumb=key==='unit'?'<span class="party-unit-thumb" data-party-unit-thumb="'+member.number+'" aria-hidden="true"><img width="48" height="48" alt=""'+(art?' src="'+e(art)+'"':' hidden')+'><span'+(art?' hidden':'')+'>♙</span></span>':'';
    const search='<input name="'+field+'" type="search" list="'+list+'"'+(isEquipment&&key!=='gear3'?' data-team-equipment':key==='unit'?' data-party-unit-selection':'')+' value="'+e(member.input[key])+'" maxlength="260" placeholder="Search by name"'+(member.invalid.includes(field)?' aria-invalid="true"':'')+(formationView?'':' aria-label="'+e(teamNames[key]+' for Unit '+member.number)+'"')+' aria-describedby="party-error-'+field+'">';
    const type=isEquipment?'<small data-party-equipped-type'+(equippedTypeSummary(member,key)?'':' hidden')+'>'+e(equippedTypeSummary(member,key))+'</small>':'';
    const clear=key==='unit'?'':partySlotRemove(member.number,key,teamNames[key],!!member.items[key],'party-field-remove-x');
    const action=key==='gear3'?stoneButton:key==='esper'?boardButton:key==='unit'?'<button type="button" class="button client-enamel" data-party-member-stats="'+member.number+'" aria-haspopup="dialog" hidden>Stats Details</button>':'';
    const browseLabel='<button type="button" class="party-picker-label" title="Open '+e(teamNames[key])+' picker" data-party-pick="'+key+'" data-party-slot="'+member.number+'" aria-label="Browse '+e(teamNames[key])+' for Unit '+member.number+'" hidden>'+e(teamNames[key])+'</button>';
    const picker=formationView?'<label>'+teamNames[key]+search+type+'</label>'+clear+browse:
      '<div class="party-compact-picker">'+browseLabel+'<span class="party-picker-fallback" aria-hidden="true">'+e(teamNames[key])+'</span>'+
      '<div class="party-compact-input"><label>'+search+type+'</label>'+clear+'</div></div>';
    const input='<div class="team-pick-row" data-party-field="'+key+'">'+thumb+picker+action+
      '<p class="team-pick-error" id="party-error-'+field+'"'+(member.invalid.includes(field)?'':' hidden')+'>'+e(member.loadoutConflicts?.[key]||'Choose a listed option.')+'</p></div>';
    if(key==='esper') return input+
      '<input type="hidden" name="'+teamKey(member.number,'esper-resonance')+'" value="'+
      (member.items.esper&&member.esperResonance!==defaultEsperResonance?e(member.esperResonance):'')+'">'+
      '<input type="hidden" name="'+teamKey(member.number,'esper-stage')+'" value="'+e(params.get(teamKey(member.number,'esper-stage'))||'')+'">'+
      '<input type="hidden" name="'+teamKey(member.number,'esper-board')+'" value="'+e(params.get(teamKey(member.number,'esper-board'))||'')+'">';
    const typeField=isEquipment?'<input type="hidden" name="'+e(field+'-type')+'" value="'+
      e(member.selectedTypes[key]?member.items[key].id+':'+member.selectedTypes[key]:'')+'">':'';
    if(key==='gear3')return input+typeField+partyRollState(member,key)+
      ['trust-stones','trust-perks'].map(name=>'<input type="hidden" name="'+teamKey(member.number,name)+'" value="'+e(params.get(teamKey(member.number,name))||'')+'">').join('')+
      (params.has(field+'-tier')?'<input type="hidden" name="'+e(field+'-tier')+'" value="'+e(params.get(field+'-tier'))+'">':'');
    if(key==='card2') return input+
      '<input type="hidden" name="'+teamKey(member.number,'sub-rank')+'" value="'+(params.get(teamKey(member.number,'sub-rank'))==='standard'?'standard':'')+'">'+
      (params.has(field+'-tier')?'<input type="hidden" name="'+e(field+'-tier')+'" value="'+e(params.get(field+'-tier'))+'">':'');
    return input+typeField+(partyRollFields.includes(key)?partyRollState(member,key):'')+(params.has(field+'-tier') ? '<input type="hidden" name="'+e(field+'-tier')+'" value="'+e(params.get(field+'-tier'))+'">' : '');
  }).map((field,i)=>i===0?field+(formationView?'':'<details class="party-calc-unit-stats" data-calc-stats-panel="'+member.number+'"'+
    (calcStats[member.number-1]?'':' hidden')+' open><summary>Unit stats</summary><div data-calc-stats="'+member.number+'">'+(calcStats[member.number-1]||'')+'</div></details>'):(i===1?'<details class="team-loadout"'+(member.items.unit||teamFields.slice(1).some(k=>member.input[k])?' open':'')+
    '><summary>Loadout</summary><div class="party-loadout-body">'+combatRow(member,'subjob')+'<div class="party-support-slots" data-party-support-slots="'+member.number+'"'+
      (!member.supportChoices.length?' hidden':'')+'>'+partySupportFields.map((key,i)=>
        select('Support '+(i+1),teamKey(member.number,key),[['','None'],...member.supportChoices.filter(row=>row.id!==member.supports[1-i]?.id).map(row=>[row.id,row.name,row.maxLevel,row.pickerOrder,supportInfoBySlot[member.number-1].get(row.id)])],
          member.supports[i]?.id||'',member.invalid.includes(teamKey(member.number,key)))).join('')+
      partySupportFields.map((key,i)=>abilityPickerButton(member,key,'Support '+(i+1),member.supports[i]?.name||'Choose a passive')).join('')+
      '</div>'+combatRow(member,'reaction')+
      '<input type="hidden" name="'+teamKey(member.number,'reincarnation')+'" value="'+e(member.reincarnation.mode)+'">'+
      '<div data-reincarnation-panel="'+member.number+'" data-reincarnation-unit="'+e(member.items.unit?.id||'')+'">'+
      reincarnationControls(member)+'</div><h3>Equipment</h3>':i===4?'<h3>Esper</h3>':i===5?'<h3>Vision Cards</h3>':'')+
    field+(i===teamFields.length-1?(!formationView?partyBestowedButton(member):'')+'</div></details>':'')).join('')+'</fieldset>').join('');
  const preferredGear=preferredEquipmentIds(equipment);
  // Compact archive choices: enhanced pickers already fetch their own results;
  // native suggestions need option elements only when the corresponding field gets focus.
  const choiceGroups={};
  for(const kind of Object.keys(catalogs)){
    choiceGroups[kind]=[...displays[kind]].filter(([id])=>(kind!=='equipment'||!equipment[id].data.trust)&&(!league||kind!=='units'||wbelRoster[id]?.eligible===true))
      .map(([id,name])=>kind==='units'?[id,name,catalogs.units[id].workshop.slug,(rules.jobs[catalogs.units[id].jobs[0]?.id]||[]).join(',')]:
        kind==='equipment'?[id,name,(equipment[id].data.cat||[]).join(','),preferredGear.has(id)?1:0]:
        kind==='cards'&&vcPickerHiddenKind(pickerCardRecords[id])?[id,name,teamName(cards[id]),vcPickerHiddenKind(pickerCardRecords[id]),pickerCardRecords[id].effects.some(vcIsJobPointEffect)]:[id,name]);
  }
  choiceGroups.tmr=[...displays.equipment].filter(([id])=>equipment[id].data.trust)
    .map(([id,name])=>[id,name,(equipment[id].data.cat||[]).join(',')]);
  const choiceData=JSON.stringify(choiceGroups).replaceAll('<','\\u003c');
  const lists=[...Object.keys(choiceGroups),'equipment-all'].map(label=>'<datalist id="team-'+label+'"></datalist>').join('')+
    '<script type="application/json" data-party-choice-data>'+choiceData+'</script>';
  const title=league?'WBEL Formation':formationView?'Party Formation':'Party Builder · WotV Calc mode';
  const formationTools=renderFormationTools(members,mode,!formationView,league),formationFooter=renderFormationFooter(members,!formationView,league,privateTest);
  const formationGrid='<div class="formation-grid" role="group" aria-label="Party formation" data-formation-size="'+slotCount+'">'+partySlotNumbers.map((number,i)=>
    '<article class="formation-card" data-party-formation-card="'+number+'"'+(number>slotCount?' hidden':'')+'>'+(formationCards[i]||'')+'</article>').join('')+'</div>';
  const summaryText=privateTest?(formatCheck.occupied<formatCheck.slots?'Incomplete formation':'Complete formation')+' · '+formatCheck.occupied+'/'+formatCheck.slots+' units':validation.length?validation.length+' '+(validation.length===1?'issue':'issues'):
    formatCheck.occupied?formatCheck.occupied+'/'+formatCheck.slots+' units · No conflicts found':'No units selected';
  const validationNotice='<details class="party-report-notice party-format-check" data-party-validation data-blocking="'+Boolean(validation.length)+'" data-initial-check="'+e(JSON.stringify({formatCheck,formationCost}))+'"'+(validation.length?' open':'')+
    '><summary>Formation Check <span data-party-format-verdict role="status">'+e(summaryText)+'</span></summary>'+
    '<div class="party-format-body"><p data-party-format-mode>'+e(formatCheck.mode)+' · '+formatCheck.occupied+'/'+formatCheck.slots+' units</p>'+
    (privateTest?'<p data-private-formation-conflicts>'+ (validation.length?validation.length+' build '+(validation.length===1?'conflict':'conflicts'):'No build conflicts')+'</p>':'')+'<ul'+(validation.length?'':' hidden')+'>'+
    validation.map(({slot,message,field})=>'<li><a href="#party-member-'+slot+'" data-party-review-slot="'+slot+'"'+
      (field?' data-party-review-field="'+e(field)+'"':'')+'>'+e(message)+'</a></li>').join('')+'</ul>'+
    '<div class="party-format-controls" hidden><label>Custom cost cap <input type="number" min="0" max="9999" step="1" inputmode="numeric" data-party-format-cap placeholder="Optional"></label>'+
    '<label>Count <select data-party-format-scope><option value="units">Units only</option><option value="total">Units + Vision Cards</option>'+
    '<option value="totalWithEspers">Units + Vision Cards + Espers</option></select></label></div>'+
    '<p data-party-format-cost role="status" hidden></p><p>Checks build rules and your optional cost cap. WBEL uses its own lineup check. Eras tiers (Ubers, OU, RUBL, RU, etc.) are separate labels, not a lineup check.</p></div></details>';


  const pickerUnitFilters=(league?unitPickerTierFacet():'')+formationUnitPickerControls(unitRecords,league,rules,allowRoleFilter);
  const pickerEsperFilters=esperFilterControls(esperFilterSettings(new URLSearchParams(),'name'),await esperBoardFilters(),{picker:true,defaultSort:'name'});
  const pickerGearFilters=gearControls(gearFacets(Object.values(await equipmentIndex()),{equipmentBrowse:true}),{},'party-gear', 'party-equipment');
  const pickerCardFilters=gearControls({...vcPickerFacets(Object.values(pickerCardRecords),pickerCardJobs),scrollCard:true,
    filterDefaults:{sort:'rarity'}},{sort:'rarity'},'party-vc','party-card');
  const formationContent='<div class="canvas team-builder wotv-report client-frame'+(formationView?' party-formation':'')+(league?' wbel-formation-view':'')+'">'+(formationView?'':'<div class="client-titlebar"><a class="button client-enamel" data-party-alternate href="'+e(alternatePath)+'">Formation View</a><h1>'+title+'</h1><button type="button" class="button client-enamel" data-party-copy data-share-path="'+e(copyPath)+'" hidden>Copy party link</button></div>')+
    (formationView?formationTools+(league?wbelCheckPanel(unitRecords,members,suppressedCommander,rules,allowRoleFilter):'')+'<button type="button" data-party-copy data-share-path="'+e(copyPath)+'" hidden>Copy party link</button>'+members.map(member=>renderWbelFormationSnapshot(params.get(teamKey(member.number,'wb-projection')),member.items.unit)).join('')+'<h2 id="formation-loadouts" class="workshop-region-title" tabindex="-1">Units and loadouts</h2>'+formationGrid+formationFooter+job25Section+'<section class="formation-job25 team-report" aria-label="Party Coverage" data-formation-native-coverage>'+nativeCoverage+'</section><details class="party-formation-editor" data-party-formation-editor><summary hidden>Party editor</summary>':
      '<dialog class="client-stats-dialog formation-overview-dialog" closedby="any" aria-labelledby="formation-overview-title">'+formationTools+'<div class="formation-overview-body">'+formationGrid+formationFooter+job25Section+'</div></dialog>')+
    '<form class="team-form" action="'+e(url.pathname)+'" data-party-form '+(league?'data-wbel-formation ':'')+'data-party-shareable="'+canShare+'"'+(privateTest?' data-workbench-private':'')+(canShare?' data-party-canonical-path="'+e(sharePath)+'"':'')+'><div class="team-controls party-setup-bar">'+(league?'<input type="hidden" name="mode" value="4">':commanderSelect(params)+
    choices('Mode','mode',[[4,'Guild War / Arena'],[1,'Quest']],mode,formationView))+

    partySettingsButton()+'</div>'+
    '<dialog class="party-settings-dialog" aria-labelledby="party-settings-title" closedby="any"><header class="client-modal-title"><h2 id="party-settings-title">Party settings</h2>'+
    '<button class="button client-enamel" type="button" data-party-settings-close>Done</button></header><div class="party-settings-body">'+
    (league?'':'<section class="party-view-style" aria-labelledby="party-view-style-title"><h3 id="party-view-style-title">View style</h3>'+
    '<div class="party-view-options">'+(formationView?
      '<span class="button client-enamel" aria-current="true">Formation View</span><a class="button client-enamel" data-party-style="calc" href="'+e(alternatePath)+'">WotV Calc mode</a>':
      '<a class="button client-enamel" data-party-style="formation" href="'+e(alternatePath)+'">Formation View</a><span class="button client-enamel" aria-current="true">WotV Calc mode</span>')+'</div></section>')+
    (league?'<section aria-label="Picker rules"><h3>Picker rules</h3><a class="button client-enamel" data-party-picker-rules href="/party-formation'+e(queryString)+'">Return to standard Formation</a></section>':formationView?'<!-- owner-picker-rules -->':'')+
    '<section aria-labelledby="party-vision-settings-title"><h3 id="party-vision-settings-title">Vision Cards</h3>'+
    visionMasteryToggle(params)+elderAwokenToggle(params,elderRankMixed(params,members))+'</section>'+partyAccountSettings(params)+'</div></dialog>'+
    (!formationView?'<p class="team-footnote party-builder-tip">Select a slot label to browse, or type in an equipment, Esper, or card field. <span data-party-storage>This browser remembers your latest party.</span></p>':'')+
    members.map(member=>{const key=teamKey(member.number,'wb-projection'),raw=params.get(key);return validWbelFormationSnapshot(raw,member.items.unit?.id)?'<input type="hidden" name="'+e(key)+'" value="'+e(raw)+'">':'';}).join('')+
    '<div class="team-members">'+slots+'</div>'+lists+
    '<div class="team-controls party-review-bar"><input type="hidden" name="inspect" value="'+inspect+'">'+
    '<button type="submit" class="button client-enamel" data-party-submit>Preview loadout</button>'+
    (!formationView?formationCommand('bonuses','Party Abilities'):'')+
    '<input type="file" accept=".json,application/json" data-party-file hidden><div class="party-json-actions"><button type="button" class="button client-enamel" data-party-import>Import JSON</button><button type="button" class="button client-enamel" data-party-export>Export JSON</button></div><span class="party-live-caption" role="status" data-party-live></span></div></form>'+(formationView?'</details>':'')+
    '<dialog class="client-stats-dialog formation-equip-card-dialog" data-formation-equip-dialog aria-labelledby="formation-equip-card-title" closedby="any">'+
    '<header class="client-modal-title"><h2 id="formation-equip-card-title">Equip Vision Card</h2><form method="dialog"><button type="submit" class="button client-enamel">Close</button></form></header>'+
    '<div class="formation-equip-card-body"><div data-formation-equip-preview><div data-formation-equip-face></div><section class="formation-equip-reference" data-formation-equip-reference aria-label="Full Vision Card effects" aria-busy="false"><p data-formation-equip-reference-status role="status"></p><div data-formation-equip-reference-content></div></section></div><p data-formation-equip-context></p><div data-formation-equip-slots></div>'+
    '<section class="formation-equip-forecast" data-formation-equip-forecast hidden aria-label="Swap preview"><h3 data-formation-swap-title tabindex="-1">Swap preview</h3><p data-formation-swap-status role="status"></p><div data-formation-swap-result></div><button type="button" class="button client-enamel" data-formation-swap-confirm disabled>Equip this card</button></section>'+
    '<a data-formation-equip-details href="/vision-cards">View full card details</a></div></dialog>'+
    '<dialog class="party-ability-set-dialog" aria-labelledby="party-ability-set-title" aria-describedby="party-ability-set-context" closedby="any"><div class="client-modal-title"><h2 id="party-ability-set-title">Ability Set</h2><form method="dialog"><button class="button client-enamel" aria-label="Close Ability Set">×</button></form></div>'+
    '<div class="party-ability-set-body party-ability-set-layout"><aside class="party-picker-filter-rail party-ability-set-info" aria-label="Current selection"><h3>Current selection</h3><p id="party-ability-set-context" data-ability-set-context></p><p data-ability-set-current></p><p data-ability-set-hint hidden>Press and hold, or use Shift+F10, for recorded passive details.</p>'+
    '<button type="button" class="party-ability-set-clear button client-enamel" data-ability-set-clear>Clear selection</button></aside><section class="party-picker-result-pane party-ability-set-results" aria-label="Available choices"><div class="party-ability-set-grid" data-ability-set-grid></div></section></div></dialog>'+
    '<dialog class="party-ability-set-dialog party-passive-info-dialog" aria-labelledby="party-passive-info-title" closedby="any"><div class="client-modal-title"><h2 id="party-passive-info-title" data-passive-info-title>Passive details</h2><form method="dialog"><button class="button client-enamel" aria-label="Close passive details">×</button></form></div>'+
    '<div class="party-ability-set-body"><p data-passive-info-description hidden></p><h3 data-passive-info-effects-title hidden>Recorded effects</h3><ul data-passive-info-effects hidden></ul></div></dialog>'+
    '<dialog class="client-stats-dialog formation-edit-dialog formation-drawer" aria-labelledby="formation-editor-title" closedby="any"><div class="client-modal-title"><h2 id="formation-editor-title">Party settings</h2><form method="dialog"><button class="button client-enamel">Close</button></form></div><div class="party-stats-body" data-formation-edit-body></div></dialog>'+
    '<dialog class="party-pick-dialog" aria-labelledby="party-pick-title" closedby="any"><div class="client-modal-title"><h2 id="party-pick-title">Choose a party item</h2><div class="picker-title-actions"><button type="button" class="button client-enamel party-pick-remove" data-party-picker-remove hidden>Remove selection</button><form method="dialog"><button class="button client-enamel">Close</button></form></div></div>'+
    '<div class="party-pick-split party-picker-layout"><div class="party-pick-body party-picker-layout-body"><div class="party-picker-filter-rail">'+
    '<div class="party-pick-search-row"><label><span data-party-pick-search-label>Search</span><input type="search" data-party-pick-query maxlength="100" autocomplete="off" aria-describedby="party-pick-keys"></label><button type="button" class="button client-enamel" data-party-pick-reset disabled>Reset filters</button></div><p id="party-pick-keys" class="party-picker-key-hint"><kbd>↓</kbd> moves to results. <kbd>Enter</kbd> selects the only match. <kbd>Esc</kbd> closes.</p><details class="party-picker-current" data-party-picker-fold open><summary>Current selection</summary><aside class="party-equipped-item" data-party-equipped-stats aria-labelledby="party-equipped-title" hidden><h3 id="party-equipped-title">Equipped item</h3><div data-party-equipped-item-body></div></aside></details>'+
    '<details class="party-picker-filters" data-party-picker-fold open><summary>Filters and sort</summary><div class="gear-picker-controls" data-party-unit-filters hidden>'+pickerUnitFilters.replaceAll('name="','name="picker-')+'</div>'+
    '<div class="party-pick-gear-controls" data-party-pick-gear-controls hidden>'+
    (formationView?'<details class="party-gear-preselection" data-party-gear-preselection hidden><summary class="button client-enamel" aria-describedby="party-equip-type-note">Equip as: <span data-party-equip-type-caption>Default</span></summary>'+
      '<input type="hidden" data-party-equip-type value=""><div class="party-equip-type-options" role="group" aria-label="Equipment type">'+
      [['','Default'],...[...equipmentTypeRules.values()].sort((a,b)=>a.label.localeCompare(b.label,'en')).map(({id,label})=>[id,label])].map(([id,label])=>
       '<button type="button" class="button client-enamel" data-party-equip-type-option="'+e(id)+'" aria-pressed="'+String(!id)+'">'+e(label)+'</button>').join('')+
      '</div><p id="party-equip-type-note" class="gear-filter-note">Only gear that supports the selected type is shown.</p></details>':'')+
    '<label data-party-pick-own-label hidden><input type="checkbox" data-party-pick-own> Show own equipment</label><a href="/equipment" data-party-pick-equipment-reference>Equipment catalog</a></div>'+
    '<div class="party-tmr-actions" data-party-tmr-actions role="group" aria-label="Sort TMRs" hidden>'+
    [['spd','Highest AGI'],['hp','Highest HP'],['name','Name A–Z']].map(([value,label])=>
      '<button type="button" class="button client-enamel" data-tmr-sort="'+value+'" aria-pressed="false">'+label+'</button>').join('')+'</div>'+
    '<div class="party-tmr-actions" data-party-gear-sort-actions role="group" aria-label="Quick equipment sorts" hidden>'+
    [['atk','Highest ATK'],['mag','Highest MAG'],['hp','Highest HP'],['name','Name A–Z']].map(([value,label])=>
      '<button type="button" class="button client-enamel" data-gear-quick-sort="'+value+'" aria-pressed="false">'+label+'</button>').join('')+'</div>'+
    '<div class="gear-picker-controls" data-party-equipment-filters hidden>'+pickerGearFilters+'</div>'+
    '<div class="gear-picker-controls" data-party-esper-filters hidden>'+pickerEsperFilters.replaceAll('name="','name="picker-')+'</div>'+
    '<div class="gear-picker-controls" data-party-card-filters hidden>'+pickerCardFilters+'</div>'+
    '</details></div><div class="party-picker-result-pane"><div class="party-pick-results-head"><p role="status" data-party-pick-status></p><button type="button" class="button client-enamel" data-party-pick-current hidden>Go to equipped</button></div><div class="party-pick-grid" data-party-pick-grid></div><div class="party-pick-pages" aria-label="Choice pages"><button class="button client-enamel" type="button" data-party-pick-prev>Previous</button><span data-party-pick-page></span><button class="button client-enamel" type="button" data-party-pick-next>Next</button></div></div></div></div></dialog>'+
    '<dialog class="client-stats-dialog party-unequip-dialog" aria-labelledby="party-unequip-title" aria-describedby="party-unequip-message" closedby="closerequest">'+
    '<div class="client-modal-title"><h2 id="party-unequip-title">Unequip item?</h2></div>'+
    '<div class="party-board-body"><p id="party-unequip-message" data-party-unequip-message></p></div>'+
    '<form method="dialog" class="party-dialog-footer"><button type="submit" class="button client-enamel" value="cancel" data-party-unequip-cancel autofocus>Keep equipped</button><button type="submit" class="button client-enamel" value="unequip" data-party-unequip-accept>Unequip</button><span data-party-move-actions></span></form></dialog>'+
    '<dialog class="party-board-dialog" aria-labelledby="party-board-title" closedby="any"><div class="client-modal-title"><h2 id="party-board-title">Esper Board</h2><form method="dialog"><button class="button client-enamel">Cancel</button></form></div><div class="party-board-body"></div><div class="party-dialog-footer"><span>Changes stay here until you use this board.</span><button type="button" class="button client-enamel" data-party-board-use disabled>Use board</button></div></dialog>'+
    renderCommanderPicker()+'<dialog class="party-affinity-dialog party-board-dialog" aria-labelledby="party-affinity-title" closedby="any"><div class="client-modal-title"><h2 id="party-affinity-title">Esper Affinity</h2><form method="dialog"><button class="button client-enamel">Cancel</button></form></div>'+
    '<div class="party-board-body"><label>Esper Resonance<select data-party-affinity-rank>'+Array.from({length:10},(_,i)=>'<option value="'+(i+1)+'">Lv. '+(i+1)+' · '+((i+1)*10)+'%</option>').reverse().join('')+'</select></label>'+
    '<p>Adjusts the stats granted by this Esper. Board bonuses, nodes, and SP stay the same.</p></div><div class="party-dialog-footer"><button type="button" class="button client-enamel" data-party-affinity-apply>Apply</button></div></dialog>'+
    '<dialog class="party-truststones-dialog" aria-labelledby="party-truststones-title" closedby="any"><div class="client-modal-title"><h2 id="party-truststones-title">Truststones</h2><form method="dialog"><button class="button client-enamel">Cancel</button></form></div>'+
    '<div class="party-truststones-body" data-party-truststones-body></div><div class="party-dialog-footer"><span>Pasting applies immediately.</span><button type="button" class="button client-enamel" data-party-truststones-use disabled>Apply stones</button></div></dialog>'+
    '<dialog class="client-stats-dialog formation-name-dialog" data-unit-builds aria-labelledby="unit-builds-title" closedby="any">'+
    '<header class="client-modal-title"><h2 id="unit-builds-title">Unit builds</h2><form method="dialog"><button class="button client-enamel">Close</button></form></header>'+
    '<div class="formation-name-form"><p>Save a single loadout in this browser. Loading changes only this slot. Usual equipment and party restrictions still apply.</p>'+
    '<label>Saved unit build<select data-unit-build-picker></select></label><div class="unit-build-buttons"><button type="button" class="button client-enamel" data-unit-build-load disabled>Load into this slot</button><button type="button" class="button client-enamel" data-unit-build-remove disabled>Remove saved build</button></div>'+
    '<form data-unit-build-form><label>Save current unit as<input required maxlength="48" autocomplete="off" data-unit-build-name></label><button type="submit" class="button client-enamel">Save unit build</button></form><p data-unit-build-status role="status"></p></div></dialog>'+
    '<dialog class="party-import-dialog" aria-labelledby="party-import-title" closedby="any"><header class="client-modal-title"><h2 id="party-import-title">Import a party</h2><form method="dialog"><button class="button client-enamel">Cancel</button></form></header>'+
    '<div class="party-board-body"><div data-party-import-entry><p id="party-import-hint" class="party-import-hint">Use a Workshop party export (.json, up to 32 KB).</p>'+
    '<div class="party-import-source"><button type="button" class="button client-enamel" data-party-import-browse aria-describedby="party-import-hint">Choose JSON file</button><button type="button" class="button client-enamel" data-party-import-paste-toggle aria-controls="party-import-paste-panel" aria-expanded="false">Paste JSON</button></div>'+
    '<div id="party-import-paste-panel" data-party-import-paste-panel hidden><label for="party-json-paste">Party JSON</label><textarea id="party-json-paste" data-party-json-paste rows="5" spellcheck="false" autocomplete="off" maxlength="32768" placeholder="Paste your party export"></textarea><div class="party-import-paste-actions"><button type="button" class="button client-enamel" data-party-import-check>Preview party</button></div></div></div>'+
    '<p class="party-import-note" role="status" data-party-import-status></p><div data-party-import-preview hidden></div></div><div class="party-dialog-footer" data-party-import-actions hidden><button type="button" class="button client-enamel" data-party-import-back>Back</button><button type="button" class="button client-enamel" data-party-import-confirm>Replace current party</button></div></dialog>'+
    '<dialog class="party-link-dialog" aria-labelledby="party-link-title" closedby="any"><div class="client-modal-title"><h2 id="party-link-title">Copy party link</h2><form method="dialog"><button class="button client-enamel">Close</button></form></div><div class="party-board-body"><label>Workshop party URL<input type="url" readonly data-party-link-text></label><p data-party-link-note>Select and copy this URL to share the build.</p></div></dialog>'+
    '<dialog class="client-stats-dialog party-abilities-dialog" closedby="any" aria-labelledby="party-abilities-title"><div class="client-modal-title"><h2 id="party-abilities-title">Party Abilities</h2><form method="dialog"><button class="button client-enamel" autofocus>Close</button></form></div>'+
    '<div class="party-stats-body"><section data-vc-recipient-matrix>'+vcRecipientMatrix+'</section><div class="formation-role-options party-abilities-inspect" role="group" aria-label="Inspect unit bonuses" data-party-abilities-inspect></div><p data-party-abilities-status role="status"></p><div data-party-abilities-body></div></div></dialog>'+
    '<dialog class="client-stats-dialog party-bestowed-dialog" closedby="any" aria-labelledby="party-bestowed-title"><div class="client-modal-title"><h2 id="party-bestowed-title">Equipment Report</h2><form method="dialog"><button class="button client-enamel" autofocus>Close</button></form></div><div class="party-stats-body" data-party-bestowed-body></div></dialog>'+
    '<dialog class="client-stats-dialog party-stats-dialog" aria-labelledby="party-stats-title" closedby="any"><div class="client-modal-title"><h2 id="party-stats-title">Stats Details</h2><form method="dialog"><button class="button client-enamel" autofocus>Close</button></form></div><div class="party-stats-body" data-party-stats-body></div></dialog>'+renderFormationActiveBuffDialog()+renderFormationPartyBuffDialog()+renderFormationNameDialog()+renderFormationManageDialog()+renderFormationDisbandDialog()+renderFormationMoveDialog()+
    '<section class="team-output" data-party-results data-party-report-slot="'+inspect+'" data-party-report-mode="'+mode+'" data-party-report-unit="'+
    e(members[inspect-1].items.unit?.id||'')+'">'+report+'</section><p class="team-footnote">JSON files and links restore builds in Workshop only. Nothing is written to the game server. <a href="/espers">Esper reference</a>.</p>'+validationNotice+'</div>';
  if(formationComponent)return Response.json({kind:'workbench-formation',title,html:formationContent},{headers:{'cache-control':'no-store'}});
  return layout(title,formationContent,league?'/wbel/formation':'/party-formation',200,true);
}
