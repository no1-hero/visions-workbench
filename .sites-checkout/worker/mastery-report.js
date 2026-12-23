// Source-led translations. Unknown linked mechanics are left in the source disclosure, not guessed.
const spellStatNames={1:'Max HP',2:'Max TP',3:'Max AP',4:'CT',21:'ATK',22:'DEF',23:'MAG',24:'SPR',25:'DEX',26:'AGI',27:'Luck',28:'Move',29:'Jump',
  46:'Lightning Attack',50:'All Elemental Attack',152:'Range',155:'Accuracy Rate',180:'Hate',192:'Bravery',193:'Faith',183:'Attack Ability Activation Time',184:'Non-Attack Ability Activation Time',200:'Debuff Resistance',363:'Debuff Weakening',
  300:'Buff Duration',301:'Debuff Duration',316:'AP Consumption',323:'Pierce Attack Res Piercing Rate',
  532:'Physical Damage Reduction for Wider Attack Area',533:'Magic Damage Reduction for Wider Attack Area',
  354:'Missile Evasion Rate',364:'Physical Proximity Res',365:'Magic Proximity Res',369:'Area Attack Res Piercing Rate'};
const spellPercent=new Set([157,190,200,363,316,517,518,527,528,532,533]);
const spellStatusNames={81:'Regen',95:'Haste',103:'Revive',104:'Reraise',105:'Protect',106:'Shell',110:'Float',112:'Quicken',113:'Courage',
  522:'Nullifies Guaranteed Hit'};
// The delivery category lives in atk_det; atk_type is physical/magical, not Slash/Pierce.
const spellAttackNames={1:'Slash',2:'Pierce',3:'Strike',4:'Missile',5:'Magic'};
// Damage records encode the modifier as a signed offset from 100%.
function abilityDamageModifier(data) {
  if(![2,3].includes(data?.eff_type))return null;
  const max=data.eff_val1??data.eff_val;
  return Number.isFinite(max)?100+max:null;
}
// A direct damage-to-HP transfer starts at 100%; an explicit archive
// Modify Absorb row overrides that base. HP healing, buff grants, and
// transfers to AP or TP are not part of this action family.
function directHpAbsorbPercent(d,description){
  if(d?.eff_type!==3||d.eff_dst!=null&&d.eff_dst!==0)return null;
  const modifiers=(d.strength??[]).filter(row=>row.type===99||row.dst===9);
  if(modifiers.length){
    if(modifiers.length!==1)return null;
    const [row]=modifiers;
    return row.type===99&&row.formula===50&&row.dst===9&&row.calc===1&&
      Number.isInteger(row.rate1)&&row.rate1<0&&row.rate1>-100?100+row.rate1:null;
  }
  return /\babsorbs? (?:an? )?(?:portion of )?(?:Dmg|damage) dealt(?=\s*(?:&|[.,;]|$))/i.test(description??'')?100:null;
}
function fixedRecoveryNotHpAbsorb(id,d,description){
  // Realmscourge carries the legacy absorb type but restores Max HP
  // through Leonis Barrier rather than transferring damage dealt.
  return id==='SK_LW_MONT_10_M_1'&&d?.eff_type===3&&!d.eff_dst&&
    /\brecovers (?:a set percentage of|40% of) own (?:Max )?HP\b/i.test(description??'')&&
    !/\babsorbs?\b/i.test(description??'');
}
const signedAmount=value=>(value>0?'+':'')+String(value).replace(/^-/, '−');
function spellEffectName(type,calc) {
  const finalDamage=({536:'Physical Dmg Down',537:'Magic Dmg Down',565:'Physical Dmg Taken Up',566:'Magic Dmg Taken Up'})[type];
  if(calc===30&&finalDamage)return finalDamage;
  if(type===50&&calc===3)return 'All Elemental Res';
  if(calc===3&&gearResistance[type])return gearResistance[type]+' Res';
  if(type>=42&&type<=49)return vcElements[type-41]+' Attack';
  if(type>=61&&type<=65)return spellAttackNames[type-60]+' Attack';
  return spellStatNames[type]||teamEffectLabel(type,calc)||gearOtherEffects[type]||null;
}
function sourceEffectFields(buff) {
  const data=buff?.data;
  if(!data)return [];
  return Object.entries(data).filter(([k])=>/^type\d+$/.test(k)).map(([key,type])=>{
    const i=key.slice(4);
    return {type,calc:data['calc'+i],value:data['val'+i+'1']??data['val'+i],
      linkedId:data['id'+i]||null,timing:data.timing,turns:Number.isFinite(data.turn)&&data.turn>0&&data.turn<100?data.turn:null,
      conditions:data.conds||[],tags:data['tag'+i]||[]};
  });
}
const verifiedSterneActions={
  'Shadow Art: Higanbana':'SK_LW_STRN_10_S_3','Shadow Art: Suzuran':'SK_LW_STRN_10_M_3',
  Zanshin:'SK_LW_EC_STRN_10_C_01_B','Western Art: Musō':'SK_LW_STRN_10_M_2',
  'Western Art: Fukushū':'SK_LW_EC_STRN_10_C_02_B','Western Art: Shokuzai':'SK_LW_STRN_10_EN_A_01',
  'Forbidden Art: Kokushin':'SK_LB_LW_STRN_10_B','Hidden Art: Shishi':'SK_LW_STRN_10_S_2','Hidden Art: Kurobara':'SK_LW_STRN_10_S_4'
};
// Resource changes and standing pool stats share a type, not an operation.
function archiveResourceRecovery(row){
  if(row.linkedId||![2,3].includes(row.type)||![10,11].includes(row.calc)||!Number.isFinite(row.value)||row.value<=0)return null;
  const pool=row.type===3?'AP':'TP',percent=row.calc===11;
  return {pool,percent,amount:row.value,label:pool+' recovery',display:percent?row.value+'% of Max '+pool:'+'+row.value};
}
function archiveDamageThreshold(description){
  const match=String(description??'').match(/when HP (?:falls|drops) (below|to) (\d+)%( or below)? (?:upon|when) taking (?:damage|Dmg)/i);
  return match&&((match[1].toLowerCase()==='below')!==Boolean(match[3]))?
    {text:match[0],amount:Number(match[2]),inclusive:Boolean(match[3])}:null;
}
const archiveBraveFaithPoints=(type,calc)=>(type===192||type===193)&&[1,2].includes(calc);
function recordSpellEffect(row,buffId,source,isLinked=false) {
  const {type,calc,value,linkedId,timing,turns,conditions,tags}=row;
  const duration=turns?' · '+turns+(turns===1?' turn':' turns'):'';
  if((type===364||type===365)&&Number.isFinite(value)){
    const range=source?.distance?.[linkedId];
    return {text:spellStatNames[type]+' · '+value+'% rate'+(range?' · '+range.reduce_dmg_dist_min+'–'+range.reduce_dmg_dist_max+' panels':'')+duration,special:true};
  }
  if(linkedId==='SK_MA_FF1_WROL_2_EN'){
    const heal=source.triggered?.[linkedId]?.find(r=>r.type1===1&&r.calc1===11);
    if(heal)return {text:'Restores '+(heal.val11??heal.val1)+'% max HP below 50% HP when taking damage (once)',special:true};
  }
  const removable=spellStatusNames[type]||({517:'Physical Damage Boost',518:'Magic Damage Boost',
    527:physicalDmgReductionLabel,528:'Magic Damage Reduction',532:'Physical Damage Reduction for Wider Attack Area',
    533:'Magic Damage Reduction for Wider Attack Area'})[type];
  if(calc===31&&!linkedId)return removable?{text:'Removes '+removable}:null;
  if(type===142&&calc===32&&buffId==='BUFF_LB_LW_STRN_10_T1')return {text:'Removes all buffs'};
  if(type===70&&calc===3&&!linkedId&&Number.isFinite(value))
    return {text:'All attack-type Res ('+signedAmount(value)+'%) · Slash, Pierce, Strike, Missile, Magic'+duration};
  if(calc===40&&!linkedId){
    const ailment=permanentAilments[type]?.[1];
    if(ailment)return {text:'Nullifies '+ailment+duration};
    if(type===110)return {text:'Bestows Float'+duration};
  }
  if(type===567&&calc===30&&!linkedId)return {
    text:'Seals HP Absorption'+duration,scope:timing===1?'Before damage':timing===2?'On hit · Target':null};
  // Kokushin T2 has the correct seal type, but unlike localized lasting seals
  // its target record has no duration. Do not claim a lasting enemy debuff.
  if(type===539&&calc===30&&!linkedId)return {text:buffId==='BUFF_LB_LW_STRN_10_T2'&&!turns?
    'Remove All Buffs seal flag · no duration recorded':'Seals Remove All Buffs'+duration};
  if(type===563&&calc===30&&Number.isFinite(value)&&!linkedId)return {
    text:'Nullifies Remove All Buffs'+(value<9999?' ('+value+(value===1?' time)':' times)'):'')+duration};

  if(type===501&&Number.isFinite(value)&&!linkedId)return {text:'Absorbs '+value+'% of damage dealt'+(buffId==='BUFF_LW_STRN_10_S_1_AB'?'':duration),
    scope:buffId==='BUFF_LW_STRN_10_S_1_AB'?'On hit':null};
  // Alaya's one-use wrapper gates HP absorption; the linked row sets its rate and duration.
  if(buffId==='BUFF_MA_LW_ALIA_01_S_3_2'&&type===514&&calc===30&&value===1&&linkedId==='SK_MA_LW_ALIA_01_3_B'){
    const child=source?.triggered?.[linkedId]?.find(row=>row.type1===501&&row.calc1===30&&
      row.conds?.length===1&&row.conds[0]===205&&Number.isFinite(row.val11??row.val1)&&Number.isFinite(row.turn));
    if(child)return {text:'Absorbs '+(child.val11??child.val1)+'% of damage dealt · '+child.turn+' turns',
      special:true,scope:'When HP falls below 50% from taking damage (once) · Self'};
  }
  const recovered=archiveResourceRecovery(row);
  if(recovered)return {text:'Recovers '+(recovered.percent?recovered.display:recovered.amount+' '+recovered.pool)+duration,special:!!conditions.length};
  if(type===4&&calc===10&&Number.isFinite(value)&&!linkedId)return {text:'CT ('+signedAmount(value/10)+')'+duration,special:!!conditions.length};
  if(spellStatusNames[type]&&[1,2,10,11,30].includes(calc)&&!linkedId){
    return {text:spellStatusNames[type]+(type===104&&calc===11&&Number.isFinite(value)?' ('+value+'% HP restored)':'')+
      (type===522&&buffId==='BUFF_MA_PRS5_VOLT_G'?' at battle start':'')+duration,special:type===522||conditions.length>0};
  }
  if(linkedId&&!isLinked&&source?.triggered?.[linkedId]?.length){
    const values=source.triggered[linkedId].flatMap(next=>sourceEffectFields({data:next}).map(child=>recordSpellEffect(child,next.iname,source,true)?.text).filter(Boolean));
    const exactScope=buffId==='BUFF_LW_STRN_10_S_1'?'On KO':
      buffId==='BUFF_LW_STRN_10_S_4_KOT'?'On KO · Self':buffId==='BUFF_LW_STRN_10_S_2_HPT'?'Below half HP when hit · Self':null;
    if(values.length)return {text:values.join(' / ')+(buffId==='BUFF_LW_STRN_10_S_1'&&linkedId.endsWith('AD2')?' (up to once)':''),special:true,scope:exactScope};
  }
  if(linkedId||![1,2,3,11,30].includes(calc)||!Number.isFinite(value))return null;
  if(calc===30&&!spellPercent.has(type))return null;
  if(calc===11&&type>=1&&type<=3)return {text:'Restores '+value+'% of '+spellStatNames[type]+duration,special:!!conditions.length};
  if(calc===11)return null;
  const label=spellEffectName(type,calc);
  if(!label)return null;
  const delta=type===316?-Math.abs(value):value;
  const amount=signedAmount(delta)+(archiveBraveFaithPoints(type,calc)?'':calc===2||calc===3||spellPercent.has(type)?'%':'');
  return {text:label+' ('+amount+')'+duration,special:!!(tags.length)};
}
function masteryAudienceElement(buff) {
  const data=buff?.data;
  if(!data||data.turn>0||data.timing)return null;
  const conditions=data.conds||[],continuation=data.continues||[];
  if(!conditions.length)return continuation.length?null:0;
  const [condition]=conditions,element=condition-10;
  return conditions.length===1&&element>=1&&element<=8&&continuation.every(value=>value===condition)?element:null;
}
function knownMasteryAudience(buff) {
  const element=masteryAudienceElement(buff);
  return element===null?'Eligible allies':element===0?'Allies':vcElements[element]+' allies';
}
function resolvedMasterAbility(unit,skills) {
  const id=unit?.masteryAbilityIds?.at(-1);
  return id?(skills[unit.resolvedAbilityIds?.[id]||id]||skills[id]):null;
}
// Legacy condition 25 is shared by Quest and PvP. For skills with both
// packages, use archive effect IDs paired to their exact description clauses.
const masteryMixedModes={
  SK_MA_LW_CMLO_3:['BUFF_MA_LW_CMLO_3_S_1'],
  SK_MA_LW_KADI_3:['BUFF_MA_LW_KADI_3_S_3'],
  SK_MA_LW_MIIA_3:['BUFF_MA_LW_MIIA_3_2'],
  SK_MA_LW_RRIR_3:['BUFF_MA_LW_RRIR_3_S_2'],
  SK_MA_LW_SAKR_3:['BUFF_MA_LW_SAKR_3_1','BUFF_MA_LW_SAKR_3_2'],
  SK_MA_LW_SERL_3:[], // The identical direct +5 Accuracy line retains its Quest restriction.
  SK_MA_LW_UNII_3:['BUFF_MA_LW_UNII_3_3','BUFF_MA_LW_UNII_3_4']
};
function masteryModeEligibility(skill,buffId,mode){
  const description=skill.description||'';
  const quest=/\bQuests? only:/i.test(description);
  const pvp=/\b(?:Guild Battles?|Guild Wars?|Duels?|Arena)\b[^:\n,.]*\bonly:/i.test(description);
  if(pvp&&!quest)return true;
  if(quest&&!pvp)return mode===1;
  if(quest&&pvp&&Object.hasOwn(masteryMixedModes,skill.id))
    return masteryMixedModes[skill.id].includes(buffId)||mode===1;
  return false;
}
// Interpret only archive predicates with known semantics. Unknown gates never enter Self.
function masteryGate(ability,id,buff,audienceElement=null,links=null){
  const b=buff?.data??{}, mode=b.conds?.includes(25);
  const terms=[];
  if(mode&&!masteryModeEligibility(ability,id,4))
    terms.push(masteryModeEligibility(ability,id,1)?'Quest only':'Mode restriction not verified');
  const rules=links?.activation?.[ability.id]?.[id]??[];
  if(rules.length){
    const predicate=rules.length===1&&rules[0].length===1?rules[0][0]:null;
    const status=predicate?.tar===1&&predicate.calc===4?spellStatusNames[predicate.type]:null;
    terms.push(status?'While under '+status:'Archive activation condition');
  }
  const threshold=b.continues?.length===1&&b.continues[0]>=201&&b.continues[0]<=209?
    (b.continues[0]-200)*10:null;
  const hp=threshold&&ability.description?.match(new RegExp('when HP is '+threshold+'% or below','i'));
  if(hp)terms.push('When HP is '+threshold+'% or below');
  const elementCondition=audienceElement>0?audienceElement+10:null;
  const unknown=(b.conds??[]).some(c=>c!==25&&c!==elementCondition)||
    (b.continues??[]).some(c=>c!==elementCondition&&!(hp&&c===b.continues[0]));
  if(unknown)terms.push('Archive activation condition');
  return [...new Set(terms)];
}
// A self wrapper can emit a map-wide ally ability. Use the child recipient.
function masteryGrantedAttackEffect(row,links,effects){
  if(row.type!==509||row.calc!==30)return null;
  const child=effects[row.linkedId]??links?.linkedBuffs?.[row.linkedId], b=child?.data;
  if(!b)return null;
  const timing=b.timing===1?'Before damage':b.timing===2?'On hit':b.timing===4?'On critical hit':null;
  if(!timing)return null;
  const conditions=b.conds??[], accepted=conditions.length===0||
    (timing==='On critical hit'&&conditions.length===1&&conditions[0]===23);
  if(!accepted||b.continues?.length)return null;
  const fields=sourceEffectFields(child);
  const recovered=fields.length&&fields.every(row=>archiveResourceRecovery(row));
  const recipient=recovered&&b.chktgt===0?'Self':b.chktgt===1?'Target':null;
  return recipient?{scope:timing+' · '+recipient,recipient,fields}:null;
}
function masteryLinkedAllyEvent(row,skills,effects){
  const child=skills[row.linkedId];
  if(!child||child.data.target!==10||child.data.eff_s!==100)return null;
  const timing=row.type===564&&/at start of action/i.test(child.name)?'At start of each action':
    row.type===547&&/when performing non-damage action/i.test(child.name)?'On a non-damage action':null;
  if(!timing)return null;
  return (child.effectIds.target??[]).map(id=>{
    const effect=effects[id], restricted=effect?.data?.conds?.[0];
    const element=effect?.data?.conds?.length===1&&restricted>=11&&restricted<=18?restricted-10:null;
    return {id,effect,timing,element,audience:element?'All '+vcElements[element]+' allies on the map':'All allies on the map'};
  });
}
// Valtoa's note-backed MA3 inherits the archived opening wrapper and footprint.
// The wrapper is on the caster, while both child skills select nearby allies.
const valtoaDec12Ma3Id='SK_WORKSHOP_DEC12_MA_LW_MGRT_3_LW_P_WLTA';
function valtoaOpeningAura(ability,buff,row,skills,effects){
  if(ability.id!==valtoaDec12Ma3Id||
    buff?.patchSourceId!=='BUFF_MA_LW_MGRT_3_S_2'||row.type!==526||row.calc!==30)return null;
  const child=skills[row.linkedId], d=child?.data;
  if(d?.target!==10||d.eff_s!==1||d.eff_l!==4||d.eff_h!==1||
    child.effectIds.target?.length!==1||child.effectIds.self?.length||row.turns!==5)return null;
  const [effectId]=child.effectIds.target, effect=effects[effectId];
  const fields=sourceEffectFields(effect);
  if(fields.length!==1||fields[0].timing!==20||fields[0].linkedId)return null;
  const [field]=fields;
  const scope='Duel opening aura · Allies within '+d.eff_l+' panels · Diamond · Height '+d.eff_h;
  if(field.type===531&&field.calc===40)
    return {scope,label:'Nullifies Barrier Destruction Seal',value:'Status protection',turns:row.turns,kind:'status'};
  if(field.type===44&&field.calc===3&&Number.isFinite(field.value))
    return {scope,label:spellEffectName(field.type,field.calc),value:signedAmount(field.value)+'%',turns:row.turns,kind:'stat'};
  return null;
}
function permanentPersonalMasteryRows(skill,effects,mode=4) {
  if(!skill)return [];
  const ids=new Set([...(skill.effectIds?.self||[]),...(skill.data.target===0?skill.effectIds?.target||[]:[])]);
  const seenGated=new Set();
  return [...ids].flatMap(id=>{
    const buff=effects[id];
    if(!buff?.data||buff.data.continues?.length||buff.data.turn>0||buff.data.chktiming||buff.data.scnt||buff.data.ecnt)return [];
    return sourceEffectFields(buff).filter(row=>{
      if(row.linkedId||row.turns||row.tags.length||row.timing||
        !([1,2,3].includes(row.calc)||spellPercent.has(row.type)&&row.calc===30))return false;
      if(!row.conditions.length)return true;
      if(row.conditions.length!==1||row.conditions[0]!==25||!masteryModeEligibility(skill,id,mode))return false;
      const key=[row.type,row.calc,row.value].join(':');
      if(seenGated.has(key))return false;
      seenGated.add(key);return true;
    });
  });
}
function permanentPartyMasteryRows(skill,recipient,effects) {
  if(skill?.data.type!==3||skill.data.slot!==7||skill.data.target!==10)return [];
  return [...new Set(skill.effectIds?.target||[])].flatMap(id=>{
    const buff=effects[id],element=masteryAudienceElement(buff);
    if(element===null||element!==0&&!recipient.elementIds?.includes(element))return [];
    const rows=sourceEffectFields(buff).filter(row=>!row.linkedId&&!row.turns&&!row.tags.length&&
      !row.timing&&Number.isFinite(row.value));
    // Only verified, passive party packages. Keep cast-only/linked rows out.
    if(!rows.some(row=>row.type===1&&row.calc===2&&row.value>0))return [];
    return rows.filter(row=>(row.type===1&&row.calc===2&&row.value>0)||
      (row.calc===1&&row.type===(element?41+element:50))||
      (row.calc===3&&(permanentAilments[row.type]||[50,502].includes(row.type)))||
      (row.type===194&&row.calc===2))
      .map(row=>({element,row}));
  });
}
// The December 6 Buff table contains this direct nested record, but the
// standalone effects projection excludes it. Keep the exact values for this
// ability's dossier; they are not inferred from the English description.
const verifiedSterneOathHitBuff={id:'BUFF_LW_STRN_10_P_1_EN',turn:4,area:-30,unit:-30};
// Classify only independently castable HP heals with a direct positive
// payload, not chained heals, damage-drain, or conditional recovery.
function dossierDirectHealRows(skill,effects){
  if(skill?.data?.type!==1||skill.data.eff_type!==10||![1,2,6].includes(skill.data.slot))return [];
  return ['target','self'].flatMap(recipient=>(skill.effectIds?.[recipient]||[]).flatMap(id=>{
    const buff=effects[id],d=buff?.data;
    if(!d||d.chktgt||d.continues?.length||d.turn>0||(d.rate>0&&d.rate<100))return [];
    return sourceEffectFields(buff).filter(row=>row.type===1&&[10,11,12].includes(row.calc)&&
      !row.conditions.length&&!row.linkedId&&row.value>0).map(row=>({...row,recipient}));
  }));
}
function dossierScopeGroups(ability,skills,effects,base,modifier,restoreHp) {
  const d=ability.data;
  const groups=new Map();
  const add=(scope,...values)=>{
    if(!groups.has(scope))groups.set(scope,new Set());
    for(const value of values)groups.get(scope).add(value);
  };
  for(const {scope,values} of base) {
    const audience=d.target===0?'Self':d.target===2&&d.selfsel===0?'Another ally':d.target===10?'Allies':null;
    const label=audience?scope.replace(/Affected targets/g,audience):scope;
    for(const value of values.flatMap(value=>value.split(' / ')))add(label,value);
  }
  // Where a one-use linked rescue is verified, carry the localized HP
  // threshold into its own chip group rather than losing it with the prose.
  const rescueThreshold=ability.description?.match(/when HP (?:falls|drops) to (\d+)% or below upon taking damage/i)?.[1];
  if(rescueThreshold&&restoreHp.size===1) {
    const [amount]=restoreHp, old='Restores '+amount+'% of Max HP';
    let found=false;
    for(const [scope,values] of groups)
      if(scope.startsWith('Conditional')&&values.delete(old))found=true;
    if(found)add('When hit at '+rescueThreshold+'% HP or below · Self','Restores '+amount+'% of max HP (once)');
  }
  if(ability.id==='SK_LB_LW_STRN_10_B') {
    // The localization says AP Auto-Restore, but S3 uses the acquired-AP
    // type (190/2), not the recurring AP-restoration type (83/11).
    if(sourceEffectFields(effects.BUFF_LB_LW_STRN_10_S3).some(row=>row.type===190&&row.calc===2))
      add('Archive wording','Description says AP Auto-Restore; effect record increases AP acquired');
    // The localized dispel package also names Boost. It is not a separate
    // timed effect in the projected record.
    if(groups.get('Before damage')?.has('Removes all buffs'))add('Before damage','Removes Boost');
  }
  if(ability.id==='SK_LW_STRN_10_P_1') {
    const parent=effects.BUFF_LW_STRN_10_P_1?.data;
    if(parent?.type7===509&&parent?.id7===verifiedSterneOathHitBuff.id) {
      const {unit,area,turn}=verifiedSterneOathHitBuff;
      add('On hit · Target','Area Attack Res Piercing Rate ('+signedAmount(area)+') · '+turn+' turns',
        'Unit Attack Res Piercing Rate ('+signedAmount(unit)+') · '+turn+' turns');
    }
    const ko=parent?.type5===550?skills[parent.id5]:null;
    const ct=ko?.effectIds?.target?.flatMap(id=>sourceEffectFields(effects[id])).find(row=>row.type===4&&row.calc===10);
    if(ko?.data?.target===0&&Number.isFinite(ct?.value)){
      const raw='CT ('+signedAmount(ct.value/10)+')';
      groups.get('Conditional · Self')?.delete(raw);
      add('When an ally is KO’d · Self',raw);
    }
  }
  // Direct status applications are not stat deltas. Preserve their archived
  // chance and duration in the dossier rather than relying on removed prose.
  for(const recipient of ['target','self']){
    for(const id of ability.effectIds?.[recipient]||[]){
      const buff=effects[id];
      for(const row of sourceEffectFields(buff)){
        const status=permanentAilments[row.type]?.[1]||(row.type===502?'Frostbite':null);
        if(!status||![21,30].includes(row.calc)||row.linkedId)continue;
        const rate=buff?.data?.rate;
        const chance=Number.isFinite(rate)&&rate>0&&rate<100?' · '+rate+'% chance':'';
        const duration=row.turns?' · '+row.turns+(row.turns===1?' turn':' turns'):'';
        const scope=recipient==='self'||d.target===0?'Self':modifier!=null&&row.timing===2?'On hit · Target':'Affected targets';
        add(scope,status+chance+duration);
      }
    }
  }
  // Calc 12 is the healing modifier, not fixed max-HP recovery.
  for(const {recipient,calc,value} of dossierDirectHealRows(ability,effects)){
    if(calc===11)continue; // Already emitted by the generic percent-HP mapper.
    const scope=recipient==='self'||d.target===0?'Self':d.target===10?'Allies':d.target===2&&d.selfsel===0?'Another ally':'Affected targets';
    add(scope,calc===12?'Healing ('+value+'% modifier)':'Restores '+value+' HP');
  }
  // Carry verified follow-up timing/targeting into the chips when the
  // duplicate prose panel is omitted.
  for(const id of ability.effectIds?.self||[]){
    for(const row of sourceEffectFields(effects[id])){
      if(row.type!==512||!row.linkedId)continue;
      const followUp=skills[row.linkedId],details=followUp?.data;
      if(!details)continue;
      if(row.turns)add('Follow-up · Self','Follow-up on own attacks · '+row.turns+' turns');
      const followDamage=abilityDamageModifier(details);
      if(Number.isFinite(followDamage))
        add('Follow-up · On hit',(details.elem?.includes(0)?'Non-elemental damage':'Damage')+' ('+followDamage+'% modifier)'+(details.atk_base===3?' · MAG-based':''));
      for(const effectId of followUp.effectIds?.target||[]){
        for(const effect of sourceEffectFields(effects[effectId])){
          const field=recordSpellEffect(effect,effectId);
          if(field&&effect.timing===1)add('Follow-up · Before damage',field.text);
        }
      }
      add('Follow-up targeting','Triggers automatically; no separate aiming step');
    }
  }
  if(d.type===3&&d.timing===1&&d.target===0&&d.barrier?.tar===1) {
    const {val,scut,ecut}=d.barrier;
    if(Number.isFinite(val)&&val>0&&Number.isFinite(scut)&&scut===ecut)
      add('At battle start · Self','Damage barrier · '+scut+'% reduction · '+val+' hits');
  }
  if(d.type===2) {
    const rate=d.eff_rate1??d.eff_rate;
    if(Number.isFinite(rate))add('Reaction','Base activation rate '+rate+'%');
    const selfReaction=d.target===0;
    const buffIds=[...(ability.effectIds?.self||[]),...(selfReaction?ability.effectIds?.target||[]:[])];
    const evadeTypes=new Set(buffIds.flatMap(id=>sourceEffectFields(effects[id])).filter(row=>row.calc===30).map(row=>row.type));
    if(evadeTypes.has(114))add('On reaction · Self','Perfect physical evasion');
    if(evadeTypes.has(115))add('On reaction · Self','Perfect magic evasion');
  }
  if(modifier!=null){
    const provided=new Set([...groups.values()].flatMap(values=>[...values]));
    if(d.bbrk===1&&!provided.has('Destroys damage barriers'))add('Before damage','Destroys damage barriers');
  }
  return [...groups].filter(([,values])=>values.size).map(([scope,values])=>({scope,values:[...values]}));
}
// KO wrappers carry an activation limit/sentinel, not a stat amount.
function masteryKoField(row,ability,skills,effects,source) {
  if(![550,560].includes(row.type)||row.calc!==30||!row.linkedId)return null;
  const linked=skills[row.linkedId],target=linked?.data?.target;
  const who=({0:'Self',10:'Allies',11:'Enemies'})[target];
  if(!who)return null;
  const childName=linked.name||'';
  const trigger=row.type===560?'On self KO':/when (?:an? )?ally is KO'd/i.test(childName)?'On ally KO':
    /when (?:an? )?enemy is KO'd/i.test(childName)?'On enemy KO':null;
  if(!trigger)return null;
  const values=[];
  for(const id of new Set([...(linked.effectIds?.target||[]),...(linked.effectIds?.self||[])])){
    const buff=effects[id],fields=sourceEffectFields(buff);
    const rate=buff?.data?.rate;
    const merged=new Set();
    for(const [physicalType,magicType,label] of [[536,537,'Dmg Down'],[565,566,'Dmg Taken Up']]){
      const physical=fields.find(field=>field.type===physicalType&&field.calc===30);
      const magic=fields.find(field=>field.type===magicType&&field.calc===30);
      if(physical?.turns&&physical.turns===magic?.turns&&physical.value===magic.value&&Number.isFinite(physical.value)){
        values.push(label+' ('+physical.value+'% physical & magic) · '+physical.turns+' turns');
        merged.add(physical);merged.add(magic);
      }
    }
    for(const field of fields){
      if(merged.has(field))continue;
      const {type,calc,value,turns}=field;
      const duration=turns?' · '+turns+(turns===1?' turn':' turns'):'';
      const status=type===84&&calc===21?'Poison':type===549&&calc===30?'Curse':null;
      if(status&&Number.isFinite(rate)&&rate>0&&rate<100)values.push(status+' · '+rate+'% base chance'+duration);
      else if([105,106].includes(type)&&calc===30&&Number.isFinite(value))values.push('Powerful '+spellStatusNames[type]+' ('+value+'% reduction)'+duration);
      else if(type===557&&calc===30)values.push('Seals Spike Destruction'+duration);
      else if(type===142&&calc===32)values.push('Removes all buffs');
      else if(type===4&&calc===22&&id==='BUFF_MA_LW_ORDR_01_3_AD2')values.push('Lowers CT (S)'); // Wording confirmed; calc 22 is not additive calc 10.
      else if(type===112&&calc===30)values.push('Quicken');
      else if(id==='BUFF_MA_LW_RART_3_EN4'&&type===509&&field.linkedId==='BUFF_MA_LW_RART_3_EN4_EN')
        values.push('Bestows Phys Dmg Taken Up by Distance (4–9 panels) before attacking'+duration);
      else {
        const reported=recordSpellEffect(field,id,source,true);
        if(reported)values.push(reported.text);
      }
    }
  }
  if(!values.length)return null;
  // Condition 25 marks the restriction; the localized source distinguishes
  // Guild Battle, Duel, and both. Do not change calculation applicability here.
  const mode=row.conditions.includes(25)?ability.description?.match(/(?:^|\n)((?:Guild Battle & Duel|Guild Battle|Duel) only):/i)?.[1]||'Mode restricted':null;
  const limit=Number.isInteger(row.value)&&row.value>0&&row.value<999?
    (row.value===1?' · once':' · up to '+row.value+' times'):'';
  return {scope:trigger+' · '+who+(mode?' · '+mode:''),texts:values.map(value=>value+limit)};
}
// Resolve the wrapper and its linked payload separately. The localized clause
// confirms the HP boundary (strict vs inclusive), not just a numeric condition.
function masteryThresholdField(row,buff,ability,skills,effects,source){
  if(![514,515,551].includes(row.type)||row.calc!==30||!row.linkedId)return null;
  const child=skills[row.linkedId];
  if(child?.data?.target!==0)return null;
  const description=ability.description||'';
  const routed=[...(child.effectIds?.self||[]),...(child.effectIds?.target||[])];
  const read=routed.flatMap(id=>sourceEffectFields(effects[id]).map(field=>({id,field})));
  if(!read.length)return null;
  let scope,match;
  if(row.type===514&&buff?.data?.chktiming===1){
    const thresholds={201:10,203:30,205:50,207:70,208:80};
    const codes=[...new Set(read.flatMap(({field})=>field.conditions))];
    const threshold=codes.length===1?thresholds[codes[0]]:null;
    if(!threshold||read.some(({field})=>!field.conditions.includes(codes[0])))return null;
    match=new RegExp('when HP falls (below|to) '+threshold+'%'+
      '( or below)? (?:when|upon) taking damage','i').exec(description);
    if(!match||match[1].toLowerCase()==='to'&&!match[2])return null;
    scope='When HP falls '+(match[2]?'to '+threshold+'% or below':'below '+threshold+'%')+' from taking damage';
    if(Number.isInteger(row.value)&&row.value>0&&row.value<999)
      scope+=row.value===1?' (once)':' (up to '+row.value+' times)';
  }else if(row.type===551&&read.every(({field})=>field.conditions.length===1&&field.conditions[0]===244)){
    const hit=description.match(/when taking (?:Dmg|damage) of (\d+)% or more of Max HP/i);
    if(!hit)return null;
    scope='When taking damage equal to '+hit[1]+'% or more of Max HP';
    if(Number.isInteger(row.value)&&row.value>0&&row.value<999)
      scope+=row.value===1?' (once)':' (up to '+row.value+' times)';
  }else if(row.type===515&&/after Reraise/i.test(child.name||'')&&/after reviving via Reraise/i.test(description)){
    scope='After reviving via Reraise';
  }else return null;
  const values=[];
  let incomplete=false;
  for(const {id,field} of read){
    const item=recordSpellEffect(field,id,source,true);
    if(item)values.push(item.text);
    else if(field.type===142&&field.calc===33)values.push('Removes all debuffs');
    else incomplete=true;
  }
  if(!values.length)return null;
  if(row.type===514&&/stacks up to \d+ times/i.test(description)&&read.some(({field})=>field.type===156)){
    const cap=description.match(/stacks up to \d+ times/i)?.[0];
    if(cap)values.push('Evasion Rate bonus '+cap);
  }
  // Mode wording is retained as source text, not guessed from a numeric flag.
  return {scope:scope+' · Self',values,incomplete:incomplete||row.conditions.some(code=>code!==25)};
}
// Present the actual effect without exposing its archive key.
function playerArchiveName(name,fallback='Unnamed ability'){
  const text=String(name??'').trim();
  return !text||/^(?:SK|BUFF|UN|JB|AF|VC|EQ|QE|SMN|ESPER|SKE)_[A-Z0-9_]+(?:\s*\+\d+)?$/i.test(text)?fallback:text;
}
function playerArchiveProse(value){
  const code='(?:SK|BUFF|UN|JB|AF|VC|EQ|QE|SMN|ESPER|SKE)_[A-Z0-9_]+';
  return String(value??'').replace(new RegExp(' ?\\('+code+'\\)','gi'),'')
    .replace(new RegExp('\\b'+code+'\\b','gi'),'').replace(/ {2,}/g,' ').trim();
}
function playerTriggeredEffect(row,skills,effects,source,description='',trail=new Set()){
  const id=row?.linkedId;
  if(!id||row.calc!==30||![509,512,514,515,559,564].includes(row.type)||trail.size>=2||trail.has(id))return null;
  const next=new Set([...trail,id]), skill=skills?.[id], hitTiming=effects?.[id]?.data?.timing;
  const threshold=archiveDamageThreshold(description)?.text;
  const when=row.type===509?(hitTiming===1?'Before damage on attacks':hitTiming===2?'On hit':'When attacking'):
    row.type===512?'Follow-up attack':row.type===515?'After reviving':
    row.type===564?'At the start of own turn':row.type===559?'While the boost is active':
    threshold?threshold.charAt(0).toUpperCase()+threshold.slice(1):'When its condition is met';
  const refs=effects?.[id]?[[id,effects[id]]]:skill?
    [...new Set([...(skill.effectIds?.self??[]),...(skill.effectIds?.target??[])])].map(key=>[key,effects?.[key]]):
    (source?.triggered?.[id]??[]).map(data=>[data.iname??id,{data}]);
  const payload=[];
  const modifier=skill?abilityDamageModifier(skill.data):null;
  if(modifier!==null)payload.push((skill.data.combo_num>1?skill.data.combo_num+'-hit ':'')+
    (spellAttackNames[skill.data.atk_det]?spellAttackNames[skill.data.atk_det]+' ':'')+'damage ('+modifier+'% modifier)');
  for(const [key,record] of refs)for(const child of sourceEffectFields(record)){
    const nested=child.linkedId?playerTriggeredEffect(child,skills,effects,source,description,next):null;
    const timed=child.timing===1&&row.type===512?'Before damage · ':child.timing===2&&row.type===512?'On hit · ':'';
    const known=recordSpellEffect(child,key,source,true)?.text;
    const status=damageAilments[child.type]?.[1], rate=record?.data?.rate;
    const ailment=status&&[21,30].includes(child.calc)&&!child.linkedId?(rate>0&&rate<100?rate+'% base chance to inflict ':rate>=100?'Inflicts ':'Can inflict ')+status+
      (child.turns&&child.type!==97?' for '+child.turns+' '+(child.turns===1?'turn':'turns'):''):null;
    if(nested||known||ailment)payload.push(timed+(nested||known||ailment));
  }
  if(!payload.length)return null;
  const limit=[514,515].includes(row.type)&&Number.isInteger(row.value)&&row.value>0&&row.value<100?
    row.value===1?' (once)':' (up to '+row.value+' times)':'';
  return when+limit+': '+[...new Set(payload)].join('; ');
}
// Report confirmed numeric values separately from the localized prose.
// Dossier-only translations. Keep simulation and original records unchanged.
const dossierScalars={
  181:'Bravery',182:'Faith',203:'DEF Debuff Res',204:'MAG Debuff Res',205:'SPR Debuff Res',
  272:'Slash Attack Res Debuff Res',276:'Magic Attack Res Debuff Res',277:'All Attack Type Res Debuff Res',
  339:'Lightning Res Piercing Rate',345:'Dark Res Piercing Rate',348:'Reaction Ability Activation Rate Down',
  352:'Pierce Attack Evasion Rate',355:'Magic Attack Evasion Rate',361:'Missile Damage Limit',362:'Magic Damage Limit',
  366:'Critical Dmg Res',367:'Buff Enhancement Rate Down',370:'Unit Attack Evasion Rate',371:'Area Attack Evasion Rate'
};
const dossierSeals={529:'Physical Barrier Destruction',531:'Barrier Destruction',538:'Debuffs',539:'Remove All Buffs',
  540:'Courage Removal',541:'Reraise Removal',542:'Protect Removal',543:'Shell Removal',544:'Haste Removal',
  553:'Follow-up Removal',557:'Spike Destruction',567:'HP Absorption'};
const dossierStatuses={83:'AP Auto-Restore',95:'Haste',110:'Float',111:'Instant Death',112:'Quicken',124:'CT Change',
  148:'Gradual Petrify',501:'HP Absorption',509:'Granted attack effects',512:'Follow-up',514:'HP threshold effects',
  517:'Physical Damage Boost',518:'Magic Damage Boost',525:'Ally-triggered follow-up',526:'Aura',
  534:'CT Up',535:'CT Down',536:'Physical Dmg Down',537:'Magic Dmg Down',551:'Damage threshold effects',
  552:'Ally follow-up',558:'Effects triggered by multiple hits',565:'Physical Dmg Taken Up',566:'Magic Dmg Taken Up'};
function dossierField(row,b){
  const {type,calc,value,turns,tags,linkedId}=row;
  if(linkedId)return;
  const status=permanentAilments[type]?.[1]||(type===502?'Frostbite':null);
  const known=Number.isFinite(value)&&value!==0;
  if(calc===1&&known){
    if(status)return [status+' Infliction Rate',signedAmount(value)];
    if(dossierScalars[type])return [dossierScalars[type],[348,367].includes(type)?Math.abs(value)+'%':signedAmount(value)];
  }
  if(calc===3&&type===502&&known)return ['Frostbite Res',signedAmount(value)];
  if(calc===31&&dossierStatuses[type])return ['Removes '+dossierStatuses[type],'Archive removal','removal'];
  if(calc===40){
    const name=dossierStatuses[type]||(dossierSeals[type]&&dossierSeals[type]+' Seal');
    if(name)return ['Nullifies '+name,'Status protection','status'];
  }
  if(calc===11&&[82,83].includes(type)&&value>0){
    const pool=type===83?'AP':'TP';
    return [pool+' Auto-Restore',value+'% of Max '+pool,'healing'];
  }
  if(calc===20&&type===3&&value>0)return ['AP reduction','−'+value+' AP','imperil'];
  if(calc===51&&type>=61&&type<=65&&value>0)return [spellAttackNames[type-60]+' Attack Res reduction',value+'% of resistance','imperil'];
  if(calc!==30)return;
  if(dossierSeals[type])return ['Seals '+dossierSeals[type],'Seal','status'];
  const flag={114:'Perfect physical evasion',115:'Perfect magic evasion',116:'Guaranteed Hit',117:'Guaranteed Critical Hit',
    111:'Instant Death',519:'Type Chain continues through target turn',520:'Element Chain continues through target turn'}[type];
  if(flag)return [flag,Number.isFinite(b.rate)&&b.rate<=100?b.rate+'% base chance':'Granted','status'];
  if(!known)return;
  if(type===563)return ['Nullifies Remove All Buffs',value+(value===1?' time':' times'),'status'];
  const percent={501:'HP Absorption',536:'Physical Dmg Down',537:'Magic Dmg Down',561:'Physical Dmg Taken Up for Wider Attack Area',
    562:'Magic Dmg Taken Up for Wider Attack Area',565:'Physical Dmg Taken Up',566:'Magic Dmg Taken Up'}[type];
  if(percent)return [percent,value+'%'];
  if(tags.length!==1)return;
  const tag=tags[0];
  const killer={101:'Man Eater',102:'Esper Killer',106:'Plant Killer',109:'Aquatic Killer',110:'Machina Killer',111:'Spirit Killer',113:'Stone Killer'}[tag];
  if(type===119&&tag>=2&&tag<=9)return [vcElements[tag-1]+' Killer',signedAmount(value)];
  if([120,122,126,130].includes(type)&&killer)return [killer+({126:' on physical attacks',130:' on magic attacks'}[type]||''),signedAmount(value)];
  if(type===144&&tag===401)return ['Man Eater',signedAmount(value)];
  if(type===510&&tag===204)return ['Fennes Res',signedAmount(value)];
  if(type===511&&tag===101)return ['Human Res',signedAmount(value)];
}

function archiveAttackCardFacts(d,description,unit,damaging){
  return {drain:d.eff_type===3&&d.eff_dst>0,hpAbsorbPercent:directHpAbsorbPercent(d,description),uses:d.count,ap:d.cost_ap,tp:d.cost_mp,
    type:damaging?spellAttackNames[d.atk_det]:null,scaling:damaging?({1:'ATK',3:'MAG'})[d.atk_base]:null,
    elements:damaging?(d.elem_pri===1?unit.elementIds:d.elem):[],activation:d.ct_spd1??d.ct_spd,activationType:d.ct_type,
    hits:damaging&&d.combo_num>1?d.combo_num:null,hpCost:d.hp_cost,guaranteed:d.hit===100,
    highAccuracy:Number.isFinite(d.hit)&&d.hit>0&&d.hit<100,piercing:d.pierce===1,
    targetScaling:damaging?(d.strength||[]).find(row=>row.type===75&&row.dst===0&&[0,1].includes(row.formula)&&row.val1>0):null};
}
// Dossier display only. Reuse decoded engine operations where available;
// operators with missing numeric values must not be read as zero.
const dossierStatusNames={82:'TP Auto-Restore',83:'AP Auto-Restore',111:'Instant Death',124:'CT changes',
  ...spellStatusNames};
const dossierDispelNames={501:'HP Absorption',509:'Granted attack effects',512:'Follow-up attacks',
  513:'Spellblade',514:'HP-threshold triggers',525:'Ally-triggered follow-ups',526:'Area buffs and debuffs',
  551:'Damage-threshold triggers',552:'Ally follow-ups',558:'Multi-hit damage triggers',559:'Boost'};
const dossierExtraSpeciesNames={111:'Spirit Killer',113:'Stone Killer'};
const dossierUpgradeText={
  BUFF_LW_ALIA_01_S_2_1:'Raises Normal Attack and Paralyzing Strike damage; increases Paralysis rate for Paralyzing Strike',
  BUFF_FF15_ARNA_S_2_2:'Adds a chance for Dragoon Dive to inflict Frostbite for 3 turns',
  BUFF_FF15_ARNT_S_2_2:'Adds a chance for Dragoon Dive to inflict Frostbite for 3 turns',
  BUFF_LB_FF5_BATZ_2:'Reduces Bladeblitz AP cost and increases its damage',
  BUFF_LW_EC_BEA_C_03B:'Adds physical barrier destruction to Rakshasa Strike and Asura’s Mighty Arm',
  BUFF_LW_OBRN_01_S_4_2:'Raises Blessed Dragon Blade activation rate',
  BUFF_LB_LW_STRN_01_B_2:'Removes the HP cost of Hazard Render',
  BUFF_LW_BIGA_S_4_2:'Improves Give it to me! range, activation rate, and potency, and adds Guaranteed Hit'
};
const dossierSealNames={529:'Physical Barrier Destruction',531:'Barrier Destruction',538:'Debuffs',
  539:'Remove All Buffs',540:'Courage removal',541:'Reraise removal',542:'Protect removal',543:'Shell removal',
  544:'Haste removal',553:'Follow-up attacks',557:'Spikes Destruction',567:'HP Absorption'};
const dossierFlatNames={181:'Bravery',182:'Faith',203:'DEF Debuff Res',204:'MAG Debuff Res',205:'SPR Debuff Res',
  272:'Slash Attack Res Debuff Res',276:'Magic Attack Res Debuff Res',277:'All Attack Res Debuff Res',
  339:'Lightning Res Piercing Rate',345:'Dark Res Piercing Rate',352:'Pierce Attack Evasion Rate',
  355:'Magic Attack Evasion Rate',366:'Critical Dmg Res',367:'Buff Enhancement Rate',
  370:'Unit Attack Evasion Rate',371:'Area Attack Evasion Rate'};
const dossierSpecialPercent={501:'HP Absorption',536:'Physical Damage Dealt',537:'Magic Damage Dealt',
  561:'Physical Damage Taken for Wider Attack Area',562:'Magic Damage Taken for Wider Attack Area',
  565:'Physical Damage Taken',566:'Magic Damage Taken'};
function dossierArchiveOperation(row,b,ability){
  const {type,calc,value,turns,linkedId}=row;
  if(linkedId)return null;
  const make=(label,detail,kind='stat',duration=turns)=>({label,detail,kind,turns:duration});
  const ailment=mapCleansableStates[type]?.[1];
  const desc=ability.description??'';
  const named=dossierStatusNames[type]??ailment;
  if(calc===31||type===142&&[32,33].includes(calc)){
    if(type===140&&calc===31)return make('Removes ailments',mapEsunaStatuses.map(t=>mapCleansableStates[t][1]).join(', '),'removal');
    if(type===142)return make(calc===33?'Removes stat debuffs':'Removes normal buffs','Removes active effects','removal');
    const name=named||dossierDispelNames[type]||({536:'Physical Damage Dealt Down',537:'Magic Damage Dealt Down',565:'Physical Damage Taken Up',566:'Magic Damage Taken Up'})[type]||spellEffectName(type,calc);
    if(name)return make('Removes '+name,'Removes active effects','removal');
  }
  if(calc===40){
    if(type===110)return make('Float','Granted','status');
    if(type===531)return make('Barrier destruction protection','Nullifies Barrier Destruction','status');
    const name=({534:'CT Up',535:'CT Down',517:'Physical Damage Boost',518:'Magic Damage Boost'})[type]||named;
    if(name)return make('Nullifies '+name,'Status protection','status');
    if(dossierSealNames[type])return make('Nullifies seal: '+dossierSealNames[type],'Seal protection','status');
  }
  if(calc===30){
    const species=row.tags.length===1?vcKillerNames[row.tags[0]]??dossierExtraSpeciesNames[row.tags[0]]:null;
    if(Number.isFinite(value)&&value!==0){
      if(species&&[120,122,126,130].includes(type))
        return make((type===126?'Physical ':type===130?'Magic ':'')+species,signedAmount(value));
      if(type===511&&row.tags.length===1&&row.tags[0]===101)return make('Human Res',signedAmount(value));
      // Calc 30 with a permanent element tag is a damage-vs-element
      // stat. Dedicated passive/upgrade prose may only describe its
      // replacement action, so use the same tag names as Stats Details.
      if(type===119&&b?.rate===200&&row.tags.length===1&&row.tags[0]>=2&&row.tags[0]<=9&&dossierKillerNames[row.tags[0]])
        return make(dossierKillerNames[row.tags[0]],signedAmount(value));
      const element=row.tags.length===1?vcElements[row.tags[0]-1]:null;
      if(type===119&&element&&new RegExp(element+' (?:Killer|Eater)','i').test(desc))return make(element+' Killer',signedAmount(value));
      if(type===510&&row.tags.length===1&&row.tags[0]===204&&/Fennes Res/i.test(desc))return make('Fennes Res',signedAmount(value));
      if(type===144&&row.tags.length===1&&row.tags[0]===401){
        const target=/Light Eater/i.test(desc)?'Light Eater':/Man Eater/i.test(desc)?'Man Eater':null;
        if(target)return make(target,signedAmount(value));
      }
    }
    if(type===503&&dossierUpgradeText[b?.iname]&&b?.rate===200)
      return make('Temporary ability change',dossierUpgradeText[b.iname],'stat');
    if(type===504&&/increases (?:Dmg|damage) on consecutive use/i.test(desc))
      return make('Consecutive use','Damage increases on consecutive uses');
    if([539,544,545,546].includes(type)&&
        [539,544,545,546].every(t=>sourceEffectFields({data:b}).some(f=>f.type===t&&f.calc===30&&f.turns===turns)))
      return make('Seals Remove All Buffs','Prevents use of that effect','status');
    if(type>=568&&type<=572&&sourceEffectFields({data:b}).filter(f=>f.type>=568&&f.type<=572&&f.calc===30&&f.turns===turns).length===5&&
        /seals and nullifies target.s Remove All Debuffs/i.test(desc))
      return make('Seals and nullifies Remove All Debuffs','Prevents use of that effect','status');
    if(type===563&&Number.isInteger(value)&&value>0)
      return make('Nullifies Remove All Buffs',value===9999?'Granted':value+(value===1?' charge':' charges'),'status');
    if(dossierSealNames[type])return make('Seals '+dossierSealNames[type],'Prevents use of that effect','status');
    if(type===519||type===520)return make(type===519?'Attack-type chain persists':'Elemental chain persists','Chain continues when the target acts','status');
    if(type===116||type===117)return make(type===116?'Guaranteed Hit':'Guaranteed Critical Hit','Granted','status');
    if(type===111||type===86&&value==null){
      if(b?.rate>0&&b.rate<100)return make(named,b.rate+'% base chance','status');
      if(b?.rate>=100||b?.rate==null&&type===86&&/inflicts Sleep/i.test(ability.description??''))
        return make(named,'Applied','status');
    }
    if(type===114&&/evades? all phys(?:ical)? attacks/i.test(desc))return make('Physical evasion','Evades all physical attacks','status');
    if(type===115&&/evades? all magic attacks/i.test(desc)){
      const limit=desc.match(/removed after taking damage (\d+) times/i)?.[1];
      return make('Magic evasion','Evades all magic attacks'+(limit?' · ends after taking damage '+limit+' times':''),'status');
    }
    if([114,115].includes(type)&&ability.data?.type===2&&Number.isFinite(ability.data.eff_rate1)){
      const detail=ability.data.react_d_det?.map(t=>spellAttackNames[t]).filter(Boolean).join(' / ')||
        (b?.type2===115?'All attacks':type===115?'Magic attacks':'Physical attacks');
      return make('Evasion reaction',ability.data.eff_rate1+'% base activation rate · '+detail,'status');
    }
    const label=dossierSpecialPercent[type];
    if(label&&Number.isFinite(value)&&value!==0)return make(label,
      type===501?'Restores '+value+'% of damage dealt':signedAmount([536,537].includes(type)?-Math.abs(value):value)+'%',
      type===501?'healing':'stat');
  }
  if(calc===11&&[81,82,83].includes(type)&&Number.isFinite(value)&&value>0)
    return make(dossierStatusNames[type],value+'% of Max '+({81:'HP',82:'TP',83:'AP'})[type]+' per turn','healing');
  if(calc===51&&[61,62,63,64,65].includes(type)&&Number.isFinite(value)&&value>0&&value<=100&&
     new RegExp('lowers?[^.&]{0,55}'+spellAttackNames[type-60]+' (?:Attack )?Res|lowers?[^.&]{0,45}'+spellAttackNames[type-60]+'[^.&]{0,30}Attack Res','i').test(desc))
    return make(spellAttackNames[type-60]+' Attack Res reduction',value+'% of the resistance','imperil');
  if(calc===10&&type===5&&Number.isFinite(value)&&value>0&&/Evocation Gauge/i.test(desc))
    return make('Evocation Gauge gain','+'+value+' gauge units');
  if(calc===1&&type===300&&Number.isFinite(value)&&value>0)
    return make('Buff duration',signedAmount(value)+(value===1?' turn':' turns'));
  if(calc===20&&type===3&&value===0&&ability.id==='SK_LW_RSNC_02_S_4'){
    const curve=ability.data.strength?.find(x=>x.type===100&&x.formula===40&&x.dst===7&&x.calc===0&&x.val1===1);
    if(curve&&Number.isFinite(curve.rate1))return make('AP reduction','−'+curve.rate1+' AP on targets with Courage or Reraise','imperil');
  }
  if(calc===20&&[2,3].includes(type)&&Number.isFinite(value)&&value>0)
    return make(type===3?'AP reduction':'TP reduction',signedAmount(-value),'imperil');
  if(calc===1&&Number.isFinite(value)&&value!==0){
    if(type===348)return make('Reaction Ability Activation Rate',signedAmount(-Math.abs(value))+'%','imperil');
    if(ailment)return make(ailment+' infliction rate',signedAmount(value),'stat');
    if(dossierFlatNames[type]){
      const chance=b?.rate>0&&b.rate<100?' · '+b.rate+'% base chance':'';
      return make(dossierFlatNames[type],signedAmount(type===367?-Math.abs(value):value)+chance);
    }
    if([361,362].includes(type))return make(type===361?'Missile Damage Limit':'Magic Damage Limit',signedAmount(value));
  }
  if(calc===3&&type===502&&Number.isFinite(value)&&value!==0)return make('Frostbite Res',signedAmount(value)+'%');
  return null;
}
function archiveSpikesDisplay(barrier){
  const lane={1:'',2:'Physical ',3:'Magic '}[barrier?.tar];
  if(lane===undefined||![9,11].includes(barrier?.type)||!Number.isInteger(barrier.val)||barrier.val<1||
    !Number.isInteger(barrier.ecut)||barrier.ecut<1||barrier.ecut>100||
    !Number.isInteger(barrier.eref)||barrier.eref<1||barrier.eref>100)return null;
  return {label:lane+'Spikes',
    value:barrier.ecut+'% reduction · '+barrier.eref+'% damage return'+
      (barrier.type===9?' · '+barrier.val+(barrier.val===1?' charge':' charges'):''),
    turns:barrier.type===11?barrier.val:null};
}

function archiveProtectionDisplay(d){
  const b=d?.barrier;
  if(!b)return null;
  const spikes=archiveSpikesDisplay(b);
  if(spikes)return spikes;
  const lane={1:'Any damage',2:'Physical',3:'Magic'}[b.tar];
  if(!lane)return null;
  const validRate=Number.isInteger(b.ecut)&&b.ecut>=1&&b.ecut<=100;
  const validLimit=Number.isInteger(b.val)&&b.val>=1;
  if(b.type===2&&Number.isSafeInteger(b.elife)&&b.elife>0)
    return {label:lane+' barrier',value:b.elife.toLocaleString('en-US')+' total damage absorbed',turns:null};
  if(b.type===3&&validRate&&validLimit)
    return {label:lane+' barrier',value:b.ecut+'% reduction · '+b.val+(b.val===1?' hit':' hits'),turns:null};
  if(b.type===5&&validRate&&validLimit)
    return {label:lane+' barrier',value:b.ecut+'% reduction',turns:b.val};
  if(b.type===1&&validRate){
    const chance=Number.isFinite(d.eff_rate1)&&d.eff_rate1>0&&d.eff_rate1<=100?' · '+d.eff_rate1+'% base activation rate':'';
    return {label:'Reaction damage reduction',value:b.ecut+'% reduction · '+(b.tar===1?'any damage':lane+' damage')+chance,turns:null};
  }
  return null;
}
function archiveAbilityValues(ability,skills,effects,links,mastery){
  const out=new Map(), gaps=new Map(), d=ability.data;
  const gap=(where,label='Effect description unavailable')=>gaps.set(where+'\0'+label,(gaps.get(where+'\0'+label)??0)+1);
  const sourceScope=recipient=>recipient==='self'||d.target===0?'Self':
    mastery?'Eligible allies':d.target===10?'Allies':d.target===2&&d.selfsel===0?'Another ally':'Target';
  const add=(scope,label,value,turns,kind)=>{
    if(!label||!value)return;
    const key=JSON.stringify([scope,label,value,turns,kind]);
    if(!out.has(key))out.set(key,{scope,label,value,turns,kind});
  };
  const hpTiming=archiveDamageThreshold(ability.description)?.text;
  const koRecovery=typeof mapKoRecovery==='function'?mapKoRecovery(ability,skills,effects):[];
  for(const k of koRecovery){
    const units=k.op==='raise-ct'?'% CT':k.pool?' '+k.pool.toUpperCase():k.unit==='mag'?'% MAG modifier':'% Max HP';
    add('On enemy KO · Self',k.op==='raise-ct'?'CT gain':k.pool?k.pool.toUpperCase()+' recovery':'HP recovery',
      '+'+k.perEnemy+units+' per KO'+(k.maxEnemies>1?' · up to '+k.maxEnemies+' enemies':''),null,'healing');
  }
  const uses=(n)=>Number.isInteger(n)&&n>0&&n<100?(n===1?' · once':' · up to '+n+' triggers'):'';
  function extract(id,buff,audience,context=[],depth=0,seen=new Set(),record=ability){
    const b=buff?.data;
    if(seen.has(id))return;
    if(!b){gap([...context,audience].join(' · '));return;}
    if(depth>=12){gap([...context,audience].join(' · '),'Additional nested effects not shown');return;}
    const trail=new Set([...seen,id]);
    for(const row of sourceEffectFields(buff)){
      const {type,calc,value,turns,conditions,tags,linkedId,timing}=row;
      const aura=mastery&&depth===0?valtoaOpeningAura(ability,buff,row,skills,effects):null;
      if(aura){add(aura.scope,aura.label,aura.value,aura.turns,aura.kind);continue;}
      const scope=[...context];
      if(depth===0&&abilityDamageModifier(d)!==null){
        if(timing===1&&['Target','Self'].includes(audience))scope.push('Before damage');
        else if(timing===2&&audience==='Target')scope.push('On hit');
      }
      const grant=mastery&&depth===0?masteryGrantedAttackEffect(row,links,effects):null;
      if(grant){
        for(const field of grant.fields){
          const span=([364,365].includes(field.type)&&field.calc===1&&field.value<0)&&links?.distance?.[field.linkedId];
          const distance=span&&Number.isSafeInteger(span.reduce_dmg_dist_min)&&Number.isSafeInteger(span.reduce_dmg_dist_max)?
            {label:(field.type===364?'Physical':'Magic')+' Damage Taken Up by Distance',
             detail:'+'+Math.abs(field.value)+'% rate · '+span.reduce_dmg_dist_min+'–'+span.reduce_dmg_dist_max+' panels',
             turns:field.turns,kind:'imperil'}:null;
          const operation=distance||dossierArchiveOperation(field,null,ability);
          const recovered=archiveResourceRecovery(field), label=spellEffectName(field.type,field.calc);
          const scope=[...context,grant.scope].join(' · ');
          if(operation)add(scope,operation.label,operation.detail,operation.turns,operation.kind);
          else if(recovered)add(scope,recovered.label,recovered.display,field.turns,'healing');
          else if(label&&Number.isFinite(field.value)&&[1,2,3,30].includes(field.calc)&&!field.linkedId)
            add(scope,label,signedAmount(field.value)+([2,3].includes(field.calc)||spellPercent.has(field.type)?'%':''),field.turns,field.value<0?'imperil':'stat');
          else gap(scope);
        }
        continue;
      }
      const conditionTiming=Boolean(b.chktiming&&![1,2].includes(b.chktiming));
      const documentedThreshold=conditions.length===1&&archiveDamageThreshold(ability.description)?.amount===(conditions[0]-200)*10&&conditions[0]>=201&&conditions[0]<=209&&scope.some(label=>label.includes(hpTiming??'\0'));
      const documentedImpact=conditions.length===1&&[243,244].includes(conditions[0])&&
        scope.some(label=>new RegExp('taking (?:Dmg|damage) of '+((conditions[0]-240)*10)+'% or more of Max HP','i').test(label));
      const taggingCondition=tags.length&&!(calc===30&&[119,120,122,126,130,144,510,511].includes(type));
      if(conditions.length&&!documentedThreshold&&!documentedImpact||taggingCondition||conditionTiming||b.chktgt||b.continues?.length){
        const gated=mastery&&conditions.length===1&&conditions[0]===25;
        if(gated&&masteryModeEligibility(ability,id,1)&&!masteryModeEligibility(ability,id,4))scope.push('Quest only');
        else if(!(depth===0&&mastery&&context.length)&&!(depth===0&&mastery&&audience.endsWith(' allies')&&masteryAudienceElement(buff)>0)&&
          (!gated||!masteryModeEligibility(ability,id,4)||tags.length||b.chktiming||b.chktgt||b.continues?.length))
          scope.push('Conditional');
      }
      const where=[...new Set([...scope,audience].filter(Boolean))].join(' · ');
      if(koRecovery.some(k=>k.sourceId===id&&k.linkedId===linkedId))continue;
      if(calc===30&&type===115&&d.type===2&&sourceEffectFields(buff).some(f=>f.type===114&&f.calc===30))continue;
      // Tifa's base and EX buffs replace exactly the same two attacks for
      // three turns. The replacement SK rows, not the flag, supply potency.
      if(type===503&&calc===30&&!linkedId&&b.rate===200&&turns===3&&
        ['BUFF_FF7_TIFA_S_2','BUFF_FF7_EC_TIFA_C_02B'].includes(id)&&
        ['SK_FF7_TIFA_S_2','SK_FF7_EC_TIFA_C_02B'].includes(record.id)&&
        record.data.replace?.length===2){
        const expected={'SK_FF7_TIFA_ATK':'SK_FF7_TIFA_ATK_B','SK_FF7_TIFA_M_2':'SK_FF7_TIFA_M_2_B'};
        const pairs=record.data.replace;
        const attacks=pairs.map(({skill_base,skill_after})=>{
          if(expected[skill_base]!==skill_after)return null;
          const base=skills[skill_base], upgraded=skills[skill_after];
          const from=abilityDamageModifier(base?.data),to=abilityDamageModifier(upgraded?.data);
          return base?.name&&base.name===upgraded?.name&&Number.isFinite(from)&&Number.isFinite(to)&&to>from?
            [base.name,from,to]:null;
        });
        if(new Set(pairs.map(x=>x.skill_base)).size===2&&attacks.every(Boolean)){
          for(const [attack,from,to] of attacks)
            add(where,attack+' base damage modifier',from+'% → '+to+'%',turns,'stat');
          continue;
        }
        gap(where,'Normal Attack and Omnistrike replacement potency');continue;
      }
      const archived=dossierArchiveOperation(row,{...b,iname:id},record);
      if(archived){add(where,archived.label,archived.detail,archived.turns,archived.kind);continue;}
      if(linkedId&&!([364,365].includes(type)&&calc===1)){
        if(type===521&&calc===30&&/TP Consumption effect/.test(ability.description??'')){
          add(where,'TP Consumption','Spends additional TP to increase attack ability potency',turns,'stat');
          continue;
        }
        if(calc!==30||![509,512,514,515,516,523,525,526,547,550,551,552,558,559,560,564].includes(type)){
          gap(where,spellEffectName(type,calc)||'Triggered effect description unavailable');
          continue;
        }
        const next=type===509?'Granted attack effect':type===512?'Follow-up':type===515?'After reviving':
          type===514?(hpTiming||'Conditional trigger')+uses(value):type===525?'Follow-up triggered by an ally':
          type===547?'When performing a non-damage action':
          type===551?(String(ability.description??'').match(/when taking (?:Dmg|damage) of (\d+)% or more of Max HP/i)?.[0]||'When taking qualifying damage')+uses(value):
          type===558?'When taking 2+ instances of damage at once'+uses(value):
          type===560?'When knocked out':type===564?'At start of own turn':
          type===516||type===550?'Conditional trigger':type===552?'Ally follow-up':type===523?'Granted Reaction':
          type===526?'Aura':'While the boost is active';
        const ctx=[...scope,next];
        const indexedBoost=!links?.launcherOnly&&type===559&&typeof mapBoostIndex!=='undefined'&&mapBoostIndex[linkedId];
        if(effects[linkedId]||links?.linkedBuffs?.[linkedId]||indexedBoost){
          const child=effects[linkedId]??links?.linkedBuffs?.[linkedId]??{data:indexedBoost};
          extract(linkedId,child,type===509?'Target':audience,
            [...ctx,...(type===509&&child.data?.timing===1?['Before damage']:type===509&&child.data?.timing===2?['On hit']:[])],depth+1,trail,record);
        }else if(skills[linkedId]){
          const child=skills[linkedId];
          if(abilityDamageModifier(child.data)!=null)add([...ctx,audience].join(' · '),'Damage modifier',abilityDamageModifier(child.data)+'%',null,'damage');
          const linkedAudience=child.data.target===0&&[514,551,558].includes(type)?audience:
            child.data.target===0?'Self':child.data.target===10?'Allies':child.data.target===11?'Enemies':audience;
          const linkedScope=[...ctx,linkedAudience].join(' · '), barrier=child.data.barrier, reflect=child.data.reflec;
          // Some KO wrappers have a nominal turn or own-use flag even though the
          // linked child encodes the magnitude entirely in the KO curve.
          const curve=type===516&&child.data.strength?.length===1&&child.data.strength[0];
          const ko=curve&&curve.type===101&&curve.formula===40&&curve.dst===7&&curve.calc===0&&
            Number.isSafeInteger(curve.val1)&&curve.val1>0&&curve.val1<=10&&Number.isSafeInteger(curve.rate1)&&curve.rate1>0;
          if(ko){
            const ids=[...new Set([...(child.effectIds?.target??[]),...(child.effectIds?.self??[])])];
            const packets=ids.flatMap(id=>sourceEffectFields(effects[id]??links?.linkedBuffs?.[id]));
            const lanes={'1:11':['HP recovery','% of Max HP'],'1:12':['HP recovery','% MAG modifier'],
              '2:10':['TP recovery',' TP'],'3:10':['AP recovery',' AP'],'4:10':['CT gain','% CT']};
            if(packets.length&&packets.every(p=>p.value===0&&!p.linkedId&&(p.conditions.length===1&&
               p.conditions[0]===24||
               !p.conditions.length&&/^SK_LW_BELL_EN_A_01_AD[12]$/.test(child.id)&&child.data.target===10)&&
               !p.tags.length&&lanes[[p.type,p.calc].join(':')])){
              for(const p of packets){
                const [label,unit]=lanes[[p.type,p.calc].join(':')];
                add(['On enemy KO',linkedAudience].join(' · '),label,
                  '+'+(p.type===4?curve.rate1/10:curve.rate1)+unit+' per KO'+(curve.val1>1?' · up to '+curve.val1+' enemies':''),null,'healing');
              }
              continue;
            }
          }
          let structural=false;
          const protection=archiveProtectionDisplay(child.data);
          if(protection){
            const receiver=barrier.self===1||barrier.type===1?'Self':linkedAudience;
            add([...ctx,receiver].join(' · '),protection.label,protection.value,protection.turns,'barrier');structural=true;
          }
          if(reflect&&Number.isInteger(reflect.ecnt)&&reflect.ecnt>0&&Number.isInteger(reflect.turn)){
            add(linkedScope,'Reflect',reflect.ecnt+(reflect.ecnt===1?' spell':' spells'),reflect.turn,'status');structural=true;
          }
          if(!child.effectIds?.target?.length&&!child.effectIds?.self?.length&&abilityDamageModifier(child.data)==null&&!structural){
            const named=playerArchiveName(child.name,'');
            if(named)add(linkedScope,type===523?'Granted Reaction':'Linked ability',named,turns,'stat');
            else gap(linkedScope,'Triggered effect description unavailable');
          }
          for(const side of ['target','self'])for(const eid of child.effectIds?.[side]||[]){
            const effect=effects[eid]??links?.linkedBuffs?.[eid];
            extract(eid,effect,side==='self'&&child.data.target!==0?'Self':linkedAudience,
              [...ctx,...(type===512&&effect?.data?.timing===1?['Before damage']:type===512&&effect?.data?.timing===2?['On hit']:[])],depth+1,trail,child);
          }
        }else gap([...ctx,audience].join(' · '),'Triggered effect description unavailable');
        continue;
      }
      const status=permanentAilments[type]?.[1]||(type===502?'Frostbite':null);
      if(status&&[21,30].includes(calc)){
        const rate=b.rate;
        if(Number.isFinite(rate)&&rate>0&&rate<=100){
          const clock=type===97?' · battle-clock duration':type===102?' · KO countdown':'';
          const potency=type===84&&Number.isFinite(value)&&value>0?' · '+value+'% Max HP per tick':'';
          add(where,status,rate+'% base chance'+clock+potency,[97,102,111].includes(type)?null:turns,'status');
        }else if(rate===200)add(where,status,'Granted', [97,102,111].includes(type)?null:turns,'status');
        else gap(where,status);
        continue;
      }
      if(calc===31||calc===32||type===142&&calc===33){
        const name=type===142?(calc===33?'Stat debuffs':'Normal buffs'):type===559?'Boost':spellStatusNames[type]??(calc===31?status:null)??spellEffectName(type,calc);
        if(name)add(where,'Removes '+name,'Archive removal',null,'removal');
        else gap(where,'Removal target not described');
        continue;
      }
      if(calc===40&&status){add(where,'Nullifies '+status,'Status protection',turns,'status');continue;}
      if(type===1&&[11,12].includes(calc)&&Number.isFinite(value)&&value>0){
        add(where,calc===11?'HP recovery (Max HP)':'HP recovery (MAG modifier)',value+'%',turns,'healing');
        continue;
      }
      const recovered=archiveResourceRecovery(row);
      if(recovered){add(where,recovered.label,recovered.display,turns,'healing');continue;}
      if(type===4&&[10,22].includes(calc)&&Number.isFinite(value)&&value!==0){
        add(where,calc===22?'Current CT reduction':'CT',signedAmount(calc===22?-Math.abs(value):value/10)+'%',turns,'stat');continue;
      }
      if(spellStatusNames[type]&&[1,2,10,11,30].includes(calc)){
        const rate=Number.isFinite(value)&&value>0&&[104,105,106].includes(type)?value+'%':'Granted';
        add(where,spellStatusNames[type],rate,turns,'status');continue;
      }
      if(!Number.isFinite(value)||value===0){
        gap(where,spellEffectName(type,calc)||'Effect description unavailable');
        continue;
      }
      if(calc===50&&moveCrushTypes[type]&&value>=0&&value<=100){
        add(where,(spellEffectName(type,1)||moveCrushTypes[type])+' Crush',value+'%',turns,'imperil');
        continue;
      }
      if([364,365].includes(type)&&calc===1&&value>0){
        const distance=links?.distance?.[linkedId];
        const detail=distance?' · '+distance.reduce_dmg_dist_min+'–'+distance.reduce_dmg_dist_max+' panels':'';
        add(where,spellEffectName(type,calc),value+'% rate'+detail,turns,'stat');
        continue;
      }
      if(!spellEffectName(type,calc)||calc===30&&!spellPercent.has(type)||![1,2,3,30].includes(calc)){
        const field=dossierField(row,b);
        if(field){add(where,field[0],field[1],turns,field[2]||'stat');continue;}
      }
      if(![1,2,3,30].includes(calc)||calc===30&&!spellPercent.has(type)||[4,103,112,142].includes(type)){
        gap(where,spellEffectName(type,calc)||'Effect description unavailable');continue;
      }
      const label=type===70&&calc===3?'All attack-type Res':spellEffectName(type,calc);
      if(!label){gap(where);continue;}
      const delta=type===316?-Math.abs(value):value;
      const pct=!archiveBraveFaithPoints(type,calc)&&(calc===2||calc===3||spellPercent.has(type));
      add(where,label,signedAmount(delta)+(pct?'%':''),turns,delta<0&&audience==='Target'?'imperil':'stat');
    }
  }
  for(const side of ['target','self'])for(const id of ability.effectIds?.[side]||[]){
    const buff=effects[id],element=mastery&&side==='target'?masteryAudienceElement(buff):null;
    const audience=element>0?vcElements[element]+' allies':element===0?'Allies':sourceScope(side);
    const gates=mastery?masteryGate(ability,id,buff,element,links):[];
    const events=mastery?sourceEffectFields(buff).map(row=>masteryLinkedAllyEvent(row,skills,effects)):null;
    if(events?.length&&events.every(event=>event?.length)){
      for(const event of events.flat())for(const row of sourceEffectFields(event.effect)){
        const value=row.type===1&&[11,12].includes(row.calc)&&row.value>0?
          [row.value+'%',row.calc===11?'HP recovery (Max HP)':'HP recovery (MAG modifier)','healing']:
          row.type===26&&row.calc===2&&Number.isFinite(row.value)?
            [signedAmount(row.value)+'%','AGI','stat']:
          row.type===563&&row.calc===30?['('+row.value+(row.value===1?' time)':' times)'),'Nullifies Remove All Buffs','status']:
          row.type===517&&row.calc===30?[signedAmount(row.value)+'%','Physical Damage Boost','stat']:null;
        const scope=[...gates,event.timing,event.audience].join(' · ');
        if(value)add(scope,value[1],value[0],row.turns,value[2]);
        else{
          const display=dossierArchiveOperation(row,event.effect?.data,ability);
          if(display)add(scope,display.label,display.detail,display.turns,display.kind);else gap(scope);
        }
      }
    }else extract(id,buff,audience,gates);
  }
  if(d.barrier){
    const b=d.barrier;
    const mentionsSelf=/\b(?:bestows?|grants?)\s+(?:on self\b[^&.;]{0,55}\b(?:barrier|spikes)|[^&.;]{0,55}\b(?:barrier|spikes)\b[^&.;]{0,35}\bon self\b)/i.test(ability.description??'');
    const who=b.self===1||b.type===1||d.target===0||mentionsSelf?'Self':'Affected allies';
    const protection=archiveProtectionDisplay(d);
    if(protection)add(who,protection.label,protection.value,protection.turns,'barrier');
    else gap(who,'Barrier details unavailable');
  }
  if(d.reflec?.type===3&&Number.isInteger(d.reflec.ecnt)&&d.reflec.ecnt>0&&Number.isInteger(d.reflec.turn)&&d.reflec.turn>0){
    add(sourceScope('target'),'Reflect',d.reflec.ecnt+(d.reflec.ecnt===1?' spell':' spells'),d.reflec.turn,'status');
  }
  for(const [key,count] of gaps){
    const [scope,label]=key.split('\0');
    if(label!=='Effect description unavailable'&&[...out.values()].some(row=>row.scope===scope&&row.label===label))continue;
    add(scope,label,count===1?'Details not verified':count+' effects not described',null,'unresolved');
  }
  return [...out.values()];
}
function archiveAbilityEffectsBlock(report,sourceLabel){
  const rows=report?.archiveValues;
  if(!rows?.length)return '';
  const groups=new Map();
  for(const row of rows){
    if(!groups.has(row.scope))groups.set(row.scope,[]);
    groups.get(row.scope).push(row);
  }
  const order=scope=>scope.includes('Before damage')?0:scope.includes('On hit')?1:scope==='Self'?2:3;
  const basis=sourceLabel||(report.abilityId===valtoaDec12Ma3Id?'Dec. 12 Workshop overlay':'Archive values');
  return '<section class="ability-archive-effects" aria-label="Ability effects"><header class="ability-archive-effects-heading">'+
    '<h4>Ability Effects</h4><span>'+basis+'</span></header>'+
    [...groups.entries()].sort(([a],[b])=>order(a)-order(b)).map(([scope,list])=>
      '<div class="ability-archive-effect-group"><h5 class="ability-effect-context">'+
      scope.split(' · ').map(label=>attackTag(/before damage|on hit|when |after |trigger|follow-up|turn/i.test(label)?'cast':'scope',label,label)).join(' ')+
      '</h5><ul>'+list.map(({label,value,turns,kind})=>{
        const duration=turns?turns+(turns===1?' turn':' turns'):'';
        return '<li class="attack-tag ability-effect-chip" data-effect-kind="'+e(kind)+'"><span>'+e(label)+'</span> '+
          '<strong>'+e(value)+'</strong>'+(duration?' <small>'+e(duration)+'</small>':'')+'</li>';
      }).join('')+'</ul></div>').join('')+'</section>';

}
function sourceAbilityReport(ability,skills,effects,masteryLinks,kind='active',nameFor=()=>null) {
  if(!ability)return null;
  const mastery=kind==='mastery';
  const modifier=mastery?null:abilityDamageModifier(ability.data);
  const grouped=new Map(),audienceElements=new Map();
  const sourceRecords=[];
  const distance=new Map(),restoreHp=new Set();
  let unresolved=0;
  let missingMasteryContext=false;
  const add=(key,text,element=null)=>{
    if(element>0)audienceElements.set(key,element);
    if(!grouped.has(key))grouped.set(key,[]);
    const rows=grouped.get(key);if(!rows.includes(text))rows.push(text);
  };
  const keys=['target','self'];
  for(const recipient of keys){
    for(const id of ability.effectIds?.[recipient]||[]){
      const buff=effects[id];
      const rows=sourceEffectFields(buff);
      sourceRecords.push({recipient,id,conditions:buff?.data?.conds||[],links:rows.flatMap(row=>row.linkedId?[row.linkedId]:[])});
      if(!buff){unresolved++;continue;}
      const group=recipient==='self'||mastery&&ability.data.target===0?'Self':mastery?knownMasteryAudience(buff):'Affected targets';
      const element=mastery&&group!=='Self'?masteryAudienceElement(buff):null;
      const gates=mastery?masteryGate(ability,id,buff,element,masteryLinks):[];
      for(const row of rows){
        const aura=mastery?valtoaOpeningAura(ability,buff,row,skills,effects):null;
        if(aura){
          const value=aura.kind==='stat'?' ('+aura.value+')':'';
          add(aura.scope,aura.label+value+' · '+aura.turns+' turns from battle start');
          continue;
        }
        const attackGrant=mastery?masteryGrantedAttackEffect(row,masteryLinks,effects):null;
        if(attackGrant){
          for(const child of attackGrant.fields){
            const field=recordSpellEffect(child,row.linkedId,masteryLinks,true);
            if(field)add([...gates,attackGrant.scope].join(' · '),field.text);
            else unresolved++;
          }
          continue;
        }
        const allyEvents=mastery?masteryLinkedAllyEvent(row,skills,effects):null;
        if(allyEvents?.length){
          for(const event of allyEvents)for(const child of sourceEffectFields(event.effect)){
            const field=recordSpellEffect(child,event.id,masteryLinks,true);
            if(field)add([...gates,event.timing,event.audience].join(' · '),field.text,event.element);
            else unresolved++;
          }
          continue;
        }
        if(recipient==='self'&&[364,365].includes(row.type)&&!row.conditions.length&&Number.isFinite(row.value)){
          const span=masteryLinks?.distance?.[row.linkedId];
          if(span){
            const min=span.reduce_dmg_dist_min,max=span.reduce_dmg_dist_max;
            const key=[min,max,row.value].join(':');
            if(!distance.has(key))distance.set(key,{min,max,percent:row.value,types:[]});
            const item=distance.get(key);
            if(!item.types.includes(row.type))item.types.push(row.type);
          }
        }
        if(recipient==='self'&&row.type===514&&row.calc===30&&row.value===1){
          for(const child of masteryLinks?.triggered?.[row.linkedId]||[]){
            const hp=child.val11??child.val1;
            if(child.type1===1&&child.calc1===11&&child.conds?.length===1&&child.conds[0]===205&&Number.isFinite(hp))restoreHp.add(hp);
          }
        }
        const ko=mastery?masteryKoField(row,ability,skills,effects,masteryLinks):null;
        if(ko){for(const value of ko.texts)add([...gates,ko.scope].join(' · '),value);continue;}
        const threshold=mastery&&recipient==='self'?masteryThresholdField(row,buff,ability,skills,effects,masteryLinks):null;
        if(threshold){
          for(const value of threshold.values)add([...gates,threshold.scope].join(' · '),value);
          missingMasteryContext ||= threshold.incomplete;
          continue;
        }
        const field=recordSpellEffect(row,id,masteryLinks);
        if(!field){unresolved++;continue;}
        const unifiedPvpMastery=mastery&&row.conditions.length===1&&row.conditions[0]===25&&masteryModeEligibility(ability,id,4);
        if(mastery&&!gates.length&&!field.scope&&(field.special||row.conditions.length&&element==null&&!unifiedPvpMastery)){
          missingMasteryContext=true;
          // Don't turn an unrecognized condition into an unconditional stat.
          if(row.conditions.length&&element==null&&!field.special)continue;
        }
        const prox=row.type===364||row.type===365;
        add(field.scope?[...gates,field.scope].join(' · '):(mastery?(gates.length?[...gates,group].join(' · '):prox?'Proximity-based':field.special?'Conditional · '+group:group):
          (modifier!=null&&recipient==='target'&&row.timing===1?'Before damage':
            field.special||row.conditions.length?'Conditional · '+group:group)),field.text,field.scope||prox?null:element);
      }
    }
  }
  for(const effect of ability.liveBalance?.confirmedEffects??[]){
    if(effect.trigger==='on-attack'&&effect.timing==='before-damage'&&effect.stat==='areaAttackRes')
      add('Attacks by self and affected allies · Before damage','Lowers the target’s Area Attack Res by '+Math.abs(effect.change)+' · Granted for '+effect.durationTurns+' turns');
  }
  if(mastery){
    const upgrades=(ability.data.replace||[]).map(({skill_after,skill_base})=>nameFor(skill_after)||nameFor(skill_base)).filter(Boolean);
    for(const name of upgrades)add('Ability upgrades',name);
  } else {
    const d=ability.data;
    if(modifier!=null){
      if(d.bbrk===1)add('Before damage','Destroys damage barriers');
      if(d.csbrk===2||d.csbrk===3)add('Before damage','Destroys '+(d.csbrk===2?'Physical':'Magic')+' Spikes');
      const tag=(spellAttackNames[d.atk_det]?spellAttackNames[d.atk_det]+' damage':'Damage')+' ('+modifier+'% modifier)';

      const onHit=grouped.get('On hit')||[];
      grouped.set('On hit',[tag,...(d.combo_num>1?[d.combo_num+' hits']:[]),...onHit]);
    }
    if(d.hit===100)add(modifier!=null?'On hit':'Attack','Guaranteed hit');
    if(d.kback?.val)add('Attack',(d.kback.dir===1?'Pull':'Knockback')+' ('+d.kback.val+(d.kback.val===1?' panel)':' panels)'));
  }
  const stage=scope=>scope==='Before damage'?0:scope==='Attack'||scope==='On hit'?1:scope.startsWith('On hit ·')?1:/^On (?:self |ally |enemy )?KO/.test(scope)?3:2;
  const groups=[...grouped.entries()].sort(([a],[b])=>stage(a)-stage(b)).map(([scope,values])=>({scope,values,...(audienceElements.has(scope)?{audienceElement:audienceElements.get(scope)}:{})}));
  const dossierGroups=!mastery?dossierScopeGroups(ability,skills,effects,groups,modifier,restoreHp):null;
  const healRows=mastery?[]:dossierDirectHealRows(ability,effects);
  // When several direct heals use distinct amounts, keep their individual
  // scopes in the details rather than giving the header a misleading total.
  const heal=healRows[0];
  const directHeal=heal&&[11,12].includes(heal.calc)&&healRows.every(row=>row.calc===heal.calc&&row.value===heal.value)?
    {calc:heal.calc,value:heal.value}:null;
  return {abilityId:ability.id,normalAttack:ability.name==='Normal Attack'&&ability.data.type===0&&[2,3].includes(ability.data.eff_type)?{
    style:spellAttackNames[ability.data.atk_det],scaling:({1:'ATK',3:'MAG'})[ability.data.atk_base],
    hits:ability.data.combo_num,modifier}:null,archiveDescription:ability.description,archiveValues:archiveAbilityValues(ability,skills,effects,masteryLinks,mastery),dossierGroups,directHeal,maxLevel:Number.isInteger(ability.data.cap)&&ability.data.cap>0?ability.data.cap:null,damageModifier:modifier,rawMagnitude:ability.data.eff_val1??null,groups,sourceRecords,unresolved,missingMasteryContext,descriptionLinks:{distance:[...distance.values()],restoreHp:[...restoreHp]}};
}
// Sterne's dossier reads from core stats to penetration to defense.
function dossierPenetrationRank(effect){
  const label=effect.replace(/\s+\(.*$/,'');
  if(!/\b(?:piercing|penetration)\b/i.test(label))return null;
  if(/^(?:DEF|Defense)\b/i.test(label))return 0;
  if(/^(?:SPR|Spirit)\b/i.test(label))return 1;
  const type=['Slash','Pierce','Strike','Missile','Magic'].findIndex(name=>new RegExp('^'+name+' (?:Attack (?:Res(?:istance)? )?)?(?:Piercing|Penetration)','i').test(label));
  if(type>=0)return 10+type;
  if(/^Area\b/i.test(label))return 20;
  if(/^Unit\b/i.test(label))return 21;
  if(/^(?:Phys(?:ical)?|Mag(?:ic|ical)?)\b.*(?:Damage Reduction|Dmg Reduction|DR)\b/i.test(label))return /^Phys/i.test(label)?30:31;
  return 40;
}
function dossierEffectRows(values){
  const rows={core:[],penetration:[],defense:[]};
  for(const value of values){
    const rank=dossierPenetrationRank(value);
    if(rank!==null)rows.penetration.push({rank,value});
    else if(/\b(?:Res(?:istance)?|damage reduction|dmg reduction|barriers?|DEF|SPR)\b/i.test(value))rows.defense.push(value);
    else rows.core.push(value);
  }
  if(!rows.penetration.length)return [{key:'effects',values}];
  return [['core',rows.core],['penetration',rows.penetration.sort((a,b)=>a.rank-b.rank).map(p=>p.value)],['defense',rows.defense]]
    .filter(([,items])=>items.length).map(([key,items])=>({key,values:items}));
}
// Use the same tag component as active abilities, but label a confirmed buff
// audience rather than assigning the unit's own element to every effect.
function masteryDescriptionGrid(report,job='',ordered=false){
  if(!report?.groups?.length)return '';
  const effectTag=(value,scope)=>{
    if(scope!=='Ability upgrades'&&areaPenMechanicLabel(value))return areaPenLink(value);
    const fields=value.match(/^(.+?) \(([+−-]\d+(?:\.\d+)?%?)\)(.*)$/);
    return attackTag(scope==='Ability upgrades'?'type':'stat',
      fields?fields[1]+' '+fields[2]+fields[3]:value,value);
  };
  const group=({scope,audienceElement,values})=>{
    const element=elements[(audienceElement??0)-1];
    const icon=element?'<img width="16" height="16" alt="" src="/art/'+element.toLowerCase()+'_32.webp">':'';
    const rows=ordered?dossierEffectRows(values):[{values}];
    const label=ordered&&scope==='Conditional · Allies'?'Allies':scope;
    return '<div class="mastery-effect-group" data-mastery-scope="'+e(scope)+'"><h5>'+
      attackTag(element?'element':'scope',label,label,icon)+'</h5>'+
      rows.map(row=>'<ul class="mastery-effect-grid"'+(row.key?' data-effect-row="'+e(row.key)+'"':'')+'>'+
        row.values.map(value=>'<li>'+effectTag(value,scope)+'</li>').join('')+'</ul>').join('')+'</div>';
  };
  return '<div class="ability-description"><h4 class="ability-description-label">Ability description</h4><div class="ability-description-copy mastery-effect-report">'+
    (job?'<p class="ability-jobname">'+e(job)+'</p>':'')+report.groups.map(group).join('')+'</div></div>';
}
// The pilot uses the shared chips, without repeating them in an accordion.
function dossierAbilityEffectGrid(report,job='') {
  if(!report?.abilityId||report.abilityId.startsWith('SK_MA_'))return '';
  let groups=report.dossierGroups?.length?report.dossierGroups:report.groups;
  // This linked grant has no compact archive rows. These scope labels follow
  // the client wording; do not infer recipient or unexported numerical values.
  if(report.abilityId==='SK_LW_JEDN_04_M_3'&&!groups?.length)groups=[
    {scope:'Allies within range · 4 turns',values:[
      'Boost: raises AGI and Dmg Reduction for Wider Attack Area',
      'Before attacking: removes Reraise and lowers target’s Critical Dmg Res',
      'On Critical Hit: lowers target’s AGI and Healing Power · 3 turns'
    ]},
    {scope:'Self',values:['Damage barrier · 4 hits']},
    {scope:'Granted effect · 4 turns',values:['On hit: seals target’s Courage removal · 3 turns']}
  ];
  return groups?.length?masteryDescriptionGrid({...report,groups},job,true):'';
}
function storedMastery(unit,skills,effects,links,nameFor) {
  const id=unit?.masteryAbilityIds?.at(-1);
  const ability=id?(skills[unit.resolvedAbilityIds?.[id]||id]||skills[id]):null;
  const report=sourceAbilityReport(ability,skills,effects,links,'mastery',nameFor);
  return report?{...report,archiveDescription:ability.description}:null;
}
// Presentation only. Rank order is the unit table's mastery list; never infer
// a rank from its title or apply an older rank to a battle calculation.
function dossierMasteryRanks(unit,skills,effects,links,nameFor=()=>null){
  const abilityName=id=>{
    const name=nameFor(id)||skills[id]?.name;
    return name&&name!==id&&!/^SK_/.test(name)?name:'';
  };
  return (unit?.masteryAbilityIds??[]).map((id,index)=>{
    const resolved=unit.resolvedAbilityIds?.[id]||id;
    const ability=skills[resolved]||skills[id];
    if(!ability)return {rank:index+1};
    const report=sourceAbilityReport(ability,skills,effects,links,'mastery',abilityName);
    const upgrades=(ability.data.replace??[]).map(({skill_base,skill_after})=>({
      before:abilityName(skill_base),after:abilityName(skill_after)
    }));
    return {rank:index+1,report,upgrades};
  });
}
function masteryDossierParts(report){
  const lanes={party:new Map(),self:new Map(),conditional:new Map()};
  // A native elemental grant is the exact, ungated audience group. Never
  // infer that an unrestricted or triggered party effect uses the unit's element.
  const parties=new Map(report.groups.flatMap(group=>
    group.scope==='Allies'?[[group.scope,null]]:
    group.audienceElement&&group.scope===knownMasteryAudienceForElement(group.audienceElement)?[[group.scope,group.audienceElement]]:[]
  ));
  const add=(scope,text,proximity=false,unverified=false)=>{
    if(!scope||!text)return;
    const party=parties.has(scope)&&!unverified;
    const simpleSelf=scope==='Self'&&!proximity&&!unverified;
    const key=party?'party':simpleSelf?'self':'conditional';
    const label=proximity&&scope==='Self'?'Proximity-based · Self':unverified&&scope==='Self'?'Condition or effect not verified · Self':scope;
    const map=lanes[key];
    if(!map.has(label))map.set(label,{label,element:party?parties.get(scope):null,entries:[]});
    const entries=map.get(label).entries;
    if(!entries.some(row=>row.text===text))entries.push({text,unverified});
  };
  for(const row of report.archiveValues??[]){
    const proximity=/^Proximity-based\b/i.test(row.scope)||row.scope==='Self'&&/\b(?:proximity|by distance)\b/i.test(row.label);
    const duration=row.turns?' · '+row.turns+(row.turns===1?' turn':' turns'):'';
    add(row.scope,row.label+' '+row.value+duration,proximity,row.kind==='unresolved');
  }
  if(!report.archiveValues?.length){
    for(const group of report.groups)if(group.scope!=='Ability upgrades')
      for(const value of group.values)add(group.scope,displayMasteryDossierValue(value));
  }
  return lanes;
}
const knownMasteryAudienceForElement=element=>vcElements[element]+' allies';
const displayMasteryDossierValue=text=>text.replace(/^(.+?) \(([+−-]\d+(?:\.\d+)?%?)\)(.*)$/,'$1 $2$3');
function renderDossierMasteryRank({rank,report,upgrades},latest){
  const title='MA'+rank;
  const renderGroup=group=>{
    const element=vcElements[group.element];
    const icon=element?'<img width="16" height="16" alt="" src="/art/'+e(element.toLowerCase())+'_32.webp">':'';
    return '<div class="mastery-rank-scope" data-mastery-scope="'+e(group.label)+'"><h5>'+
      attackTag(element?'element':'scope',group.label,group.label,icon)+'</h5><ul>'+
      group.entries.map(row=>'<li>'+attackTag(row.unverified?'scope':'stat',row.text,row.text)+'</li>').join('')+'</ul></div>';
  };
  const section=(key,label,items,extra='')=>items.size||extra?
    '<div class="mastery-rank-lane" data-mastery-lane="'+key+'"><h4>'+label+'</h4>'+
    [...items.values()].map(renderGroup).join('')+extra+'</div>':'';
  const content=()=>{
    if(!report)return '<p class="source-note">No matching ability record is available for this rank.</p>';
    const lanes=masteryDossierParts(report);
    const upgradeMarkup=upgrades?.length?'<div class="mastery-rank-scope" data-mastery-scope="Ability upgrades"><h5>Ability upgrades</h5><ul>'+
      upgrades.map(({before,after})=>{
        const label=before&&after&&before!==after?before+' → '+after:after?after+' (upgraded)':before?before+' (upgrade name unavailable)':'Upgrade recorded; name unavailable';
        return '<li>'+attackTag('type',label,label)+'</li>';
      }).join('')+'</ul></div>':'';
    const description=report.archiveDescription?foldMasteryCombatModes(report.archiveDescription):'';
    return '<div class="mastery-rank-lanes">'+
      section('party','Elemental &amp; party grants',lanes.party)+
      section('self','Self effects &amp; EX upgrades',lanes.self,upgradeMarkup)+
      section('conditional','Conditional grants',lanes.conditional)+'</div>'+
      (report.missingMasteryContext||report.unresolved?'<p class="source-note mastery-rank-note">Some linked effects or conditions aren’t fully verified in the archive.</p>':'')+
      (description?'<details class="mastery-rank-description"><summary>Game description</summary><p data-archive-ability-description>'+e(description)+'</p></details>':'');
  };
  const heading='<strong>'+title+'</strong><small>Master Ability '+rank+(latest?' · Latest recorded':'')+'</small>';
  return latest?'<div class="mastery-rank mastery-rank-latest" data-mastery-rank="'+rank+'"><h3>'+heading+'</h3>'+content()+'</div>':
    '<details class="mastery-rank" data-mastery-rank="'+rank+'"><summary>'+heading+'</summary>'+content()+'</details>';
}
function renderDossierMasteryRanks(ranks){
  if(!ranks?.length)return '<p class="source-note">No Master Ability is recorded for this unit.</p>';
  return '<div class="mastery-unit-ranks">'+[...ranks].reverse().map((rank,index)=>renderDossierMasteryRank(rank,index===0)).join('')+'</div>';
}
const proseLower = text => text[0].toLowerCase()+text.slice(1);
const proseSentence = text => text ? text[0].toUpperCase()+text.slice(1).replace(/[.!?]$/,'')+'.' : '';
const proseList = values => values.length<2 ? (values[0]||'') : values.length===2 ? values.join(' and ') : values.slice(0,-1).join(', ')+', and '+values.at(-1);
const reviewedSpellProse=new Set(['SK_LB_LW_STRN_10_B','SK_LW_EC_STRN_10_C_01_B','SK_MA_LW_STRN_10_3']);
function effectClause(text) {
  const [core,turns] = text.split(/ · (?=\d+ turns?$)/);
  const duration=turns?' for '+turns:'';
  const signed=core.match(/^(.+?) \(([+−-])(\d+(?:\.\d+)?%?)\)(.*)$/);
  if(signed) {
    const name=/^Max [HTA]P$/.test(signed[1])?'max '+signed[1].slice(4):signed[1];
    return (signed[2]==='+'?'raises ':'lowers ')+name+' by '+signed[3]+duration+signed[4];
  }
  const barrier=core.match(/^Damage barrier · (\d+% reduction) · (\d+ hits?)$/);
  if(barrier)return 'gains a barrier with '+barrier[1]+' for '+barrier[2]+duration;
  if(/^(Removes|Destroys|Seals|Nullifies|Absorbs|Restores|Grants) /i.test(core))return proseLower(core).replace('of Max HP','of max HP')+duration;
  if(/^Pull /.test(core))return 'pulls targets inward '+core.match(/\((.*)\)/)?.[1];
  if(/^Knockback /.test(core))return 'knocks targets back '+core.match(/\((.*)\)/)?.[1];
  return 'applies '+core+duration;
}
function renderSourceAbilityProse(report) {
  const groups=report?.groups||[];
  const result=[];
  for(const {scope,values} of groups) {
    const damage=values.find(value=>/damage \(\d+% modifier\)$/i.test(value));
    const hitCount=values.find(value=>/^\d+ hits$/.test(value));
    const guaranteed=values.includes('Guaranteed hit');
    const clauses=values.filter(value=>![damage,hitCount,'Guaranteed hit'].includes(value)).flatMap(value=>{
      // Nested effects are independent clauses, not one stat with a trailing value.
      return value.split(/ \/ (?=(?:[A-Z][a-z]|CT|HP|AP))/).map(part=>part==='Removes Reraise'&&scope==='Before damage'?
        'removes Reraise from targets':effectClause(part));
    });
    if(damage)clauses.unshift('deals '+damage+(hitCount?' in '+hitCount:''));
    if(guaranteed)clauses.push('is a guaranteed hit');
    if(!clauses.length)continue;
    const phrases=proseList(clauses);
    let cue='', text='';
    if(/^(Before damage|On hit|On KO)(?: · (?:Self|Target))?$/.test(scope)){
      cue=scope.replace(/ · (?:Self|Target)$/,'');
      text=scope.endsWith(' · Target')?proseList(clauses.map(clause=>clause.replace(/^(raises|lowers) /,'$1 the target’s '))):
        cue==='On KO'||scope.endsWith(' · Self')?'the caster '+phrases:phrases;
    } else if(/^On (?:self|ally|enemy) KO · /.test(scope)){
      const [trigger,recipient,...mode]=scope.split(' · ');
      cue=trigger+': '+recipient+(mode.length?' ('+mode.join(', ')+')':'');
      text=phrases;
    } else if(/^(?:When |At battle start|After reviving via Reraise).* · Self$/.test(scope)){
      cue=scope.replace(/ · Self$/,'');
      text='the caster '+phrases;
    } else if(scope==='Attack')text='this attack '+phrases;
    else if(scope==='Ability upgrades')text='upgrades '+proseList(values);
    else if(scope==='Proximity-based') {
      const ranges=new Map(),other=[];
      for(const value of values) {
        const match=value.match(/^(.+?) · (\d+% rate) · (\d+–\d+ panels)$/);
        if(!match){other.push(value);continue;}
        const key=match[2]+' at '+match[3];
        if(!ranges.has(key))ranges.set(key,[]);
        ranges.get(key).push(match[1]);
      }
      text='grants '+proseList([...ranges].map(([range,names])=>proseList(names)+' ('+range+')').concat(other));
    } else if(scope==='Self')text='the caster '+phrases;
    else if(scope==='Below half HP when hit · Self'){cue='When hit below half HP';text='the caster '+phrases;}
    else if(scope==='Conditional · Self')text='when the condition is met, the caster '+phrases;
    else if(scope.startsWith('Conditional · '))text='when the condition is met on '+scope.slice(14).toLowerCase()+', '+phrases;
    else text='for '+(scope==='Affected targets'?'affected targets':scope)+', '+phrases;
    result.push({cue,text:proseSentence(text)});
  }
  return result;
}
const timingPattern = /\b(?:before attacking|before dealing damage|on (?:a )?KO|on (?:a )?(?:critical )?hit|on successful attacks|when (?:an|the) (?:ally|enemy) is KO['’]d|when (?:HP falls|HP drops|taking damage)|at (?:the )?battle start)\b/gi;
function annotateDamage(value,report) {
  const modifier=report?.damageModifier;
  if(!Number.isFinite(modifier)||/% modifier\)/i.test(value))return value;
  const damage=report.groups.flatMap(g=>g.values).find(word=>/damage \(\d+% modifier\)$/i.test(word));
  const type=damage?.match(/^(Slash|Pierce|Strike|Missile|Magic) damage/i)?.[1];
  let changed=false;
  // Only the main direct hit; not a status boost, damage reduction or triggered follow-up.
  let text=value.replace(/(\bdeals?\b[^.!?()]*?(?:\([^()]*\)[^.!?()]*?)*?)(?:(Slash|Pierce|Strike|Missile|Magic) )?(?:Dmg|damage) \((?:X{0,3}[SLM])\)/i,
    (_,prefix,oldType)=>{changed=true;return prefix+((type||oldType)?(type||oldType)+' ':'')+'damage ('+modifier+'% modifier)';});
  if(!changed&&/\bcounterattacks?\b/i.test(text)){
    changed=true;text=text.replace(/\bcounterattacks?\b/i,verb=>verb+' ('+modifier+'% damage modifier)');
  }
  return changed?text:value;
}
const verifiedStatAliases={
  'Accuracy Rate':'(?:Accuracy Rate|Accuracy|ACC)', 'Evasion Rate':'(?:Evasion Rate|Evasion|EVADE)',
  'Critical Hit Rate':'(?:Critical Hit Rate|Critical Rate)', 'Critical Evasion Rate':'(?:Critical Evasion Rate|Critical Evade|Critical Evasion)',
  'Critical Dmg':'Critical (?:Dmg|Damage)', 'Elemental Chain Res':'Element(?:al)? Chain (?:Res(?:istance)?)',
  'Type Chain Res':'(?:Attack )?Type Chain (?:Res(?:istance)?)',
  'Physical Damage Reduction':'(?:Physical|Phys)[ -]*(?:Damage|Dmg) Reduction',
  'Magic Damage Reduction':'Magic(?:al)? (?:Damage|Dmg) Reduction', 'Debuff Reduction Rate':'Debuff (?:Reduction|Res) Rate',
  'Unit Attack Res':'(?:Unit (?:Attack|Atk)|Single[- ]Target) (?:Res(?:istance)?)',
  'Area Attack Res':'(?:Area (?:Attack|Atk)|AoE) (?:Res(?:istance)?)',
  'All Elemental Attack':'All Element(?:al)? (?:Attack|ATK)',
  'AP Consumption':'(?:AP Consumption|AP Cost(?:s)?)'
};
const escapePattern=text=>text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const effectNamePattern=name=>{
  if(verifiedStatAliases[name])return verifiedStatAliases[name];
  const damage=name.match(/^(Slash|Pierce|Strike|Missile|Magic|Fire|Ice|Wind|Earth|Lightning|Water|Light|Dark) (Attack|Res)$/);
  if(damage)return damage[1]+(damage[2]==='Attack'?' (?:Attack|ATK)':' (?:(?:Attack|ATK) )?Res(?:istance)?');
  return escapePattern(name);
};
function annotateLinkedAbilityText(value,report) {
  // A localized placeholder can be resolved only if its own linked effects agree.
  const links=report?.descriptionLinks;
  if(!links)return value;
  const {distance,restoreHp} = links;
  let out=value;
  if(distance?.length===1) {
    const {min,max,percent,types}=distance[0];
    if(types.length===2)out=out.replace(/\b(?:Dmg|Damage) Reduction by Distance \((\d+)[–-](\d+) (?:squares|panels)\)/i,
      (full,from,to)=>Number(from)===min&&Number(to)===max?'physical and magic damage reduction by distance ('+percent+'% rate, '+min+'–'+max+' panels)':full);
  }
  if(restoreHp?.length===1) {
    const amount=restoreHp[0];
    out=out.replace(/\brecovers? a set percentage of HP(?: of (?:the caster|self))? \((?:X{0,3}[SLM])\)(?= when [^.!?]*\bHP (?:falls|drops))/i,
      'restores '+amount+'% of max HP');
    // Keep this condition and its full effect on their own line.
    out=out.replace(/(?: and | & )(restores \d+(?:\.\d+)?% of max HP) (when HP (?:falls|drops) to \d+% or below upon taking damage) \(1 time\(s\)\)/i,
      (_,verb,when)=>'. '+when[0].toUpperCase()+when.slice(1)+', '+verb+' (once)');
  }
  return out;
}
function annotateStats(value,report) {
  // Add a missing number at the point where the localized effect is described.
  // Leave timing, target wording, and already-quantified descriptions intact.
  const stats=new Map();
  for(const group of report?.groups||[])for(const effect of group.values){
    const detail=effect.match(/^([a-z][a-z \/-]+) \(([+−-]\d+(?:\.\d+)?%?)\)(?: · \d+ turns?)?$/i);
    if(!detail)continue;
    if(!stats.has(detail[1]))stats.set(detail[1],new Set());
    stats.get(detail[1]).add(detail[2]);
  }
  let result=value;
  for(const [name,amounts] of [...stats].sort(([a],[b])=>b.length-a.length)) {
    if(amounts.size!==1)continue;
    const alias=effectNamePattern(name);
    const words=new RegExp('(^|[^A-Za-z])('+alias+')(?![A-Za-z])','ig');
    const locations=[...result.matchAll(words)];
    if(locations.length!==1)continue;
    const match=locations[0];
    const end=match.index+match[0].length;
    const next=result.slice(end);
    // Don't match a shorter stat inside a named buff, or cover a nearby value twice.
    if(/^\s*(?:by\s+[+-−]?\d|[+-−]?\d|\([+−-]?\d|\b(?:Up|Down|Piercing Rate|by a set percentage)\b)/i.test(next))continue;
    const prefix=result.slice(0,match.index+match[1].length);
    if(/^(?:ATK|Res|Rate)$/i.test(name)&&/\b(?:Slash|Pierce|Strike|Missile|Magic|Fire|Ice|Wind|Earth|Lightning|Water|Light|Dark)\s+$/i.test(prefix))continue;
    if(!/\b(?:raises?|lowers?|reduces?|increases?|decreases?|boosts?)\b[^.!?]*$/i.test(prefix))continue;
    result=result.slice(0,end)+' ('+[...amounts][0]+')'+next;
  }
  return result;
}
function annotateStatusChance(text,report){
  const rates=new Map();
  for(const group of report?.dossierGroups||report?.groups||[])for(const value of group.values){
    const match=value.match(/^([a-z][a-z -]*) · (\d+)% chance(?: · |$)/i);
    if(!match)continue;
    const [_,name,percent]=match;
    if(!rates.has(name))rates.set(name,new Set());
    rates.get(name).add(percent);
  }
  for(const [name,values] of rates){
    if(values.size!==1)continue;
    const [percent]=values;
    // Only qualify a named, unquantified chance. Do not turn a conditional
    // status grant into an unconditional one or change its recipient/duration.
    const pattern=new RegExp('(?<![\\d%] )\\b(chance) (of inflicting|to inflict) ('+escapePattern(name)+')(?![\\w-])','gi');
    const matches=[...text.matchAll(pattern)];
    if(matches.length===1){
      const m=matches[0];
      if(/(?:\d|%)\s*$/.test(text.slice(0,m.index)))continue;
      text=text.slice(0,m.index)+percent+'% chance '+m[2]+' '+m[3]+text.slice(m.index+m[0].length);
    }
  }
  return text;
}
function narrationDescription(report,rows=[],archiveDescription='',joined=false) {
  if(report?.abilityId==='SK_LB_LW_STRN_10_B'){
    // Name the effect as the game does; the linked numeric AP-acquisition
    // record is not proof that this restores that percentage each turn.
    const groups=report.groups.map(({scope,values})=>({scope,values:values.map(value=>
      /^Acquired AP \(\+30%\) · 4 turns$/.test(value)?'Grants AP Auto-Restore · 4 turns':value)
      .filter(value=>value!=='Remove All Buffs seal flag · no duration recorded')}));
    return renderSourceAbilityProse({...report,groups});
  }
  if(['SK_LW_STRN_10_P_1','SK_LW_STRN_10_P_2'].includes(report?.abilityId)&&report.dossierGroups?.length)
    return renderSourceAbilityProse({...report,groups:report.dossierGroups});
  if(reviewedSpellProse.has(report?.abilityId))return renderSourceAbilityProse(report);
  const items=[];
  const seen=new Set();
  const upgrade=rows.some(([label])=>label==='Resolved upgrade');
  const narrative=upgrade&&archiveDescription?rows.filter(([label])=>!/^Effects?$/i.test(label)).concat([['Effects',archiveDescription]]):rows;
  for(const [label,value] of abilityReportRows(narrative||[])){
    if(/^(?:Cast-only|Conditional|Permanent while equipped) · /.test(label||''))continue;
    for(const line of String(value??'').split('\n')){
      const t=line.trim();
      if(!t||t==='—'||/^(?:SK|BUFF|SKE)_[A-Z0-9_]+$/.test(t)||seen.has(t.toLowerCase()))continue;
      seen.add(t.toLowerCase());
      items.push({cue:label&&!/^(?:Master Ability|Effects?)$/i.test(label)?label.replace(/^Master Ability · /i,''):'',text:t});
    }
  }
  if(!items.length&&archiveDescription)items.push({cue:'',text:cleanReportText(archiveDescription,true)});
  if(!items.length)return renderSourceAbilityProse(report);
  // Mastery scope callouts already describe archived values more completely.
  if(report?.abilityId?.startsWith('SK_MA_')&&report.groups.length){
    const rendered=renderSourceAbilityProse(report);
    const text=rendered.map(({cue,text})=>cue+' '+text).join(' ');
    const contextPatterns=[
      /(?:at|from) (?:the )?(?:start of battle|battle start)|commencement of battle/i,
      /before (?:attacking|damage|dealing damage)/i, /on (?:a )?Critical Hit/i,
      /on hit|on successful attacks/i, /(?:after|while) taking (?:\w+ )?damage/i,
    ];
    const droppedContext=contextPatterns.some(pattern=>pattern.test(archiveDescription)&&!pattern.test(text));
    if((report.unresolved||report.missingMasteryContext||droppedContext)&&archiveDescription?.trim()){
      // The generated summary is not proof of completeness. Keep the source
      // visible and avoid placeholder condition prose when the source names it.
      return rendered.filter(line=>!/^When the condition is met\b/i.test(line.text))
        .concat([{cue:'Archive description',text:cleanReportText(archiveDescription,true)}]);
    }
    // An upgraded skill's trigger lives inside the localized upgrade clause,
    // even when all of the mastery record's own effect rows are recognized.
    const upgradeNotes=archiveDescription.split(/(?:^|[\/\n])(?=\s*Enhances\s)/i).slice(1)
      .map(clause=>clause.split(/\n\s*\n/)[0].trim())
      .filter(clause=>/when HP (?:falls|drops|is)|when (?:self|(?:an? |the )?(?:ally|enemy)) is KO|after reviving via Reraise|before attacking|on Critical Hit|start of battle|on hit|taking damage/i.test(clause));
    if(upgradeNotes.length)return rendered.concat(upgradeNotes.map(text=>({cue:'Linked upgrade',text:cleanReportText(text,true)})));
    return rendered;
  }
  let attachedDamage=false;
  for(const line of items){
    const next=attachedDamage?line.text:annotateDamage(line.text,report);
    if(next!==line.text)attachedDamage=true;
    line.text=annotateLinkedAbilityText(annotateStats(next,report),report);
  }
  if(joined){
    for(const item of items)item.text=annotateStatusChance(item.text,report);
    const text=items.map(item=>item.text).join(' ');
    const reaction=report?.dossierGroups?.find(group=>group.scope==='Reaction')?.values
      .find(value=>/^Base activation rate \d+(?:\.\d+)?%$/.test(value));
    if(reaction&&!/\b(?:chance|activation rate)[^.!?]{0,16}\d+(?:\.\d+)?%|\b\d+(?:\.\d+)?% (?:base )?chance/i.test(text))
      items.unshift({cue:'',text:reaction.replace('rate ','rate: ')+'.'});
    const heal=report?.directHeal;
    if(heal?.calc===12&&!new RegExp('\\b'+heal.value+'% (?:healing )?modifier','i').test(text))
      items.push({cue:'',text:'Base healing modifier: '+heal.value+'%.'});
    if(heal?.calc===11&&!new RegExp('\\b'+heal.value+'%(?: of)? (?:max )?HP','i').test(text))
      items.push({cue:'',text:'The direct heal restores '+heal.value+'% of max HP.'});
    const motion=(report?.groups||[]).find(group=>group.scope==='Attack')?.values.find(value=>/^(?:Pull|Knockback) \(\d+ panels?\)$/.test(value));
    if(motion){
      const [,kind,distance]=motion.match(/^(Pull|Knockback) \((\d+ panels?)\)$/);
      const named=kind==='Pull'?/\b(?:pull\w*|draws?)[^.!?]{0,80}\d+ (?:panels?|tiles?|squares?)\b/i:
        /\b(?:knocks?[^.!?]{0,40}back|knockback)[^.!?]{0,60}\d+ (?:panels?|tiles?|squares?)\b/i;
      if(!named.test(text))items.push({cue:'',text:(kind==='Pull'?'Pulls targets inward by ':'Knocks targets back by ')+distance+'.'});
    }
  }
  if(!attachedDamage&&Number.isFinite(report?.damageModifier)) {
    const damage=renderSourceAbilityProse(report).find(row=>row.cue==='On hit');
    // If the game wording doesn't name the damaging clause, attach just the numerical qualifier.
    if(damage)items.push({cue:'',text:'Base damage modifier: '+report.damageModifier+'%.'});
  }
  return items.flatMap(({cue,text})=>{
    if(cue||!Number.isFinite(report?.damageModifier))return [{cue,text}];
    const separator=text.match(/,?\s*\bthen\s+(?=deals?\b|counterattacks?\b)/i);
    if(!separator||separator.index<7)return [{cue,text}];
    const first=text.slice(0,separator.index).trim();
    if(!/^(?:(?:Significantly|Greatly|Slightly) )?(Removes|Destroys|Lowers|Raises|Reduces|Bestows|Nullifies|Dispels|After removing)/i.test(first))return [{cue,text}];
    return [{cue:'Before damage',text:proseSentence(first)},{cue:'On hit',text:proseSentence(text.slice(separator.index+separator[0].length).replace(/\s+on hit[.!?]?$/i,''))}];
  });
}
// Use the same one-stat-per-line shape for pure, unconditional self modifiers
// regardless of whether localization uses "Raises AGI/Luck" or "Move/Jump +1".
// Mixed effects, timing, targets, and conditions retain their original prose.
function plainAbilityStatLines(report,description) {
  if(description.length!==1||description[0].cue||report?.unresolved||report?.groups?.length!==1)return null;
  const {scope,values}=report.groups[0];
  if(scope!=='Self'||values.length<2)return null;
  const amounts=values.map(value=>value.match(/^([a-z][a-z -]+) \(([+−-]\d+(?:\.\d+)?%?)\)$/i));
  if(amounts.some(value=>!value))return null;
  const [sentence]=description;
  const stripped=sentence.text.replace(/\.\s*$/,'').replace(/^(?:Raises|Increases|Lowers|Reduces|Decreases)\s+(?:own\s+)?/i,'');
  const named=stripped.split(/\s*\/\s*/);
  if(named.length!==amounts.length)return null;
  const remaining=amounts.slice();
  const ordered=[];
  for(const part of named){
    const key=part.match(/^([a-z][a-z -]*?)(?: *(?:\(([+−-]\d+(?:\.\d+)?%?)\)|([+−-]\d+(?:\.\d+)?%?)))?$/i);
    if(!key)return null;
    const match=remaining.findIndex(([,name])=>new RegExp('^(?:'+effectNamePattern(name)+')$','i').test(key[1].trim()));
    if(match<0)return null;
    const [value,name,amount]=remaining.splice(match,1)[0];
    const explicit=key[2]||key[3];
    if(explicit&&explicit.replace('-','−')!==amount.replace('-','−'))return null;
    ordered.push({cue:'',text:value,statTag:name+' '+amount});
  }
  return ordered;
}
// Presentation only: keep the archived restrictions and effect records intact.
function foldMasteryCombatModes(text){
  return text.replace(/(^|[,;][ \t]*|\s)((?:(?:Guild Battles?|Guild Wars?|Duels?|Arena|Quests?)(?:\s*(?:&|\/|and|or)\s*)?)+)\s+only\s*:\s*([a-z])?/gi,
    (match,separator,modes,initial,offset,source)=>{
      if(!/\b(?:Guild Battles?|Guild Wars?|Duels?|Arena)\b/i.test(modes))return match;
      const quest=modes.match(/\bQuests?\b/i)?.[0];
      const before=source.slice(0,offset);
      const join=!before.trim()?'':/^[,;]/.test(separator)?'. ':separator;
      return join+(quest?quest+' only: ':'')+(initial?(quest?initial:initial.toUpperCase()):'');
    });
}
// Keep the localized prose intact. Disclose archive-only details in a
// compact expandable note rather than replacing localization or exposing IDs.
function archiveDescriptionSupplement(report,description=''){
  const rows=report?.archiveValues??[];
  const clean=value=>String(value).toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const prose=clean(description);
  const additions=rows.filter(r=>{
    if(r.kind==='unresolved')return true;
    const title=clean(r.label);
    return !prose||!prose.includes(title)||r.turns&&!new RegExp('\\b'+r.turns+' turns?\\b').test(prose);
  });
  if(!additions.length)return '';
  return '<details class="ability-description-archive"><summary>Additional archive details ('+additions.length+')</summary><ul>'+
    additions.map(row=>'<li><strong>'+e(row.label)+'</strong>: '+e(row.value)+
      (row.turns?' · '+e(row.turns+(row.turns===1?' turn':' turns')):'')+(row.scope?' · '+e(row.scope):'')+'</li>').join('')+'</ul></details>';
}
function abilityDescriptionBlock(report,rows=[],glossary=false,job='',archiveDescription='',joined=true,archiveOnly=false) {
  archiveDescription=archiveDescription||report?.archiveDescription||'';
  // The full localized archive copy is the description. Keep it verbatim
  // (with HTML escaping), not alongside a generated version of the same text.
  if(typeof archiveDescription==='string'&&archiveDescription.trim()){
    const original=report?.abilityId?.startsWith('SK_MA_')?foldMasteryCombatModes(archiveDescription):archiveDescription;
    const prose=original.split(new RegExp('('+timingPattern.source+')','gi'))
      .map((part,i)=>i%2?'<strong class="ability-timing">'+e(part)+'</strong>':e(part)).join('');
    return '<div class="ability-description"><h4 class="ability-description-label">Ability description</h4><div class="ability-description-copy'+
      (joined?' ability-description-joined':'')+'">'+
      (job?'<p class="ability-jobname">'+e(job)+'</p>':'')+
      '<p data-archive-ability-description style="white-space:pre-line">'+prose+'</p>'+archiveDescriptionSupplement(report,original)+'</div></div>'+archiveAbilityEffectsBlock(report);
  }

  if(archiveOnly&&report?.normalAttack){
    const {style,scaling,hits,modifier}=report.normalAttack;
    const facts=[(hits>1?hits+'-hit ':'')+(style?style+' damage':'Damage')+(scaling?' based on '+scaling:''),
      Number.isFinite(modifier)?modifier+'% base damage modifier':null].filter(Boolean).join(' · ');
    return '<div class="ability-description"><h4 class="ability-description-label">Ability description</h4>'+
      '<div class="ability-description-copy">'+(job?'<p class="ability-jobname">'+e(job)+'</p>':'')+
      '<p data-archive-normal-attack-facts>'+e(facts)+'</p></div></div>'+archiveAbilityEffectsBlock(report);
  }
  if(archiveOnly)return '<div class="ability-description"><h4 class="ability-description-label">Ability description</h4>'+
    '<div class="ability-description-copy">'+(job?'<p class="ability-jobname">'+e(job)+'</p>':'')+
    '<p class="source-note" data-archive-description-unavailable>Archive description unavailable.</p>'+archiveDescriptionSupplement(report)+'</div></div>'+archiveAbilityEffectsBlock(report);
  const description=narrationDescription(report,rows,archiveDescription,joined);
  if(report?.abilityId?.startsWith('SK_MA_'))for(const line of description){
    line.text=foldMasteryCombatModes(line.text);
    if(/^(?:Guild Battles?|Guild Wars?|Duels?|Arena)(?:\s*(?:&|\/|and|or)\s*(?:Guild Battles?|Guild Wars?|Duels?|Arena))*$/i.test(line.cue))line.cue='';
  }
  if(!description.length&&joined)description.push({cue:'',text:'No verified effect description is available'});
  if(!description.length&&!job)return '';
  const render=glossary?effectWikiLinks:e;
  const markTiming=text=>String(text).split(new RegExp('('+timingPattern.source+')','gi'))
    .map((part,i)=>i%2?'<strong class="ability-timing">'+render(part)+'</strong>':render(part)).join('');
  const leadTiming=timingPattern.source.replace(/when \(\?:HP falls\|HP drops\|taking damage\)/,
    'when (?:HP falls|HP drops)[^,.!?]*|when taking damage');
  const timingStart=new RegExp('^('+leadTiming+')[,:]\\s+','i');
  const newTiming=new RegExp('(?<=[.!?])\\s+(?=(?:'+leadTiming+')[,:]\\s)','ig');
  const simple=plainAbilityStatLines(report,description);
  const proseStat=joined&&simple?.length?[{cue:'',text:proseSentence(proseList(simple.map(({text})=>effectClause(text))))}]:null;
  const lines=proseStat||simple||description.flatMap(({cue,text})=>text.split(newTiming).flatMap((sentence,i)=>{
    const timing=sentence.match(timingStart);
    if(timing)return [{cue:timing[1][0].toUpperCase()+timing[1].slice(1),text:sentence.slice(timing[0].length)}];
    // Signed stat lists are separate effects; leave fractions and prose slash labels intact.
    const parts=joined?[sentence]:sentence.split(/(?<=\([+−-]\d+(?:\.\d+)?%?\)) \/ (?=[A-Z])/);
    return parts.map((part,j)=>({cue:i===0&&j===0?cue:'',text:part}));
  }));
  const prose=lines.map(({cue,text,statTag})=>{
    const line=(cue?'<strong class="ability-timing">'+e(cue)+':</strong> ':'')+markTiming(/[.!?]$/.test(text)?text:text+'.');
    // Move each labeled timing clause with its full conditions, never just the label.
    return '<span class="ability-description-line">'+(statTag?attackTag('stat',statTag):line)+'</span>';
  }).join(' ');
  return '<div class="ability-description"><h4 class="ability-description-label">'+(prose?'Ability description':'Job')+'</h4><div class="ability-description-copy'+(joined?' ability-description-joined':'')+'">'+
    (job?'<p class="ability-jobname">'+e(job)+'</p>':'')+(prose?'<p>'+prose+'</p>':'')+'</div></div>';
}
function attachSourceEffectReport(sections,unit,skills,effects,links,nameFor) {
  if(!unit)return;
  const active=new Set(unit.abilityIds.flatMap(id=>[id,unit.resolvedAbilityIds?.[id]].filter(Boolean)));
  const lookup=new Map();
  for(const id of active){
    if(!skills[id])continue;
    const label=nameFor(id)||skills[id].name;
    if(!label||label===id)continue;
    if(!lookup.has(label))lookup.set(label,new Set());
    lookup.get(label).add(unit.resolvedAbilityIds?.[id]||id);
  }
  for(const section of sections) {
    if(!['Attack Abilities','Attack-Type Abilities','Buffs & Other Abilities','Non-Attack Abilities','Sub Abilities','Subjob Abilities','Normal Attack','Party Buff','Personal Buff','Ally Buff','Support Abilities','Reaction Abilities'].includes(section.title))continue;
    const rows=[section,...(section.entries||[]),...(section.jobGroups||[]).flatMap(([,entries])=>entries)];
    for(const entry of new Set(rows)) {
      const {ability,raw}=entry;
      if(!ability)continue;
      const exact=raw?.abilityId||(active.has(ability.name)?ability.name:null);
      const byName=lookup.get(ability.name);
      let id=exact||(unit.id==='UN_LW_P_STRN_10'&&active.has(verifiedSterneActions[ability.name])?verifiedSterneActions[ability.name]:null)||(byName?.size===1?[...byName][0]:null);
      if(!id||!skills[id])continue;
      const patched=unit.workshopServerPatch?.boardSkillIds?.[id];
      if(patched&&skills[patched]){
        id=patched;
        ability.name=skills[id].name;
        if(entry.raw)entry.raw={...entry.raw,abilityId:id,parameters:skills[id].data};
        entry.rows=[['Effects',skills[id].description],...(entry.rows??[]).filter(([label])=>label!=='Effects')];
        ability.anchor='ability-'+wikiSlug(ability.name);
      }
      ability.gameEffects=sourceAbilityReport(skills[id],skills,effects,links);
      ability.archiveDescription=skills[id].description;
      // Offer drills only for linked archive moves covered by the calculator.
      const drillId=unit.resolvedAbilityIds?.[id]||id;
      if(unit.id==='UN_FF7R_P_ZACK'&&['SK_FF7R_ZACK_S_4','SK_FF7R_ZACK_EN_A_01B','SK_FF7R_ZACK_M_1'].includes(drillId)){
        const drillRecord=skills[drillId];
        const state=drillRecord&&damageStateRules(drillRecord,damageSkillConditions);
        if(state?.rules.some(row=>row.key==='debuffs')&&!state.unresolved.length)
          ability.practiceHref='/damage-calculator?'+new URLSearchParams({practice:'1',unit:unit.id,ability:drillId,target:'custom'});
      }
      if(['Attack Abilities','Non-Attack Abilities'].includes(section.title)) {
        const d=skills[id].data;
        if(d.range_s===14&&d.range_l===3&&d.range_w===2&&!d.eff_l&&!d.range_m&&Number.isInteger(d.range_h)){
          ability.targeting={rangeShape:'directional-t',range:3,areaShape:'directional-t',area:0,rangeHeight:d.range_h,excludeSelf:true};
          entry.rows=entry.rows?.filter(([label])=>label!=='Range');
        }
        if(d.eff_s===6&&d.eff_l===2&&[0,1].includes(d.range_s)&&Number.isInteger(d.range_h)&&Number.isInteger(d.eff_h))
          ability.targeting={rangeShape:d.range_s===1?'diamond':'plus',range:d.range_l,areaShape:'box-diagonal-tips',area:2,rangeHeight:d.range_h,areaHeight:d.eff_h};
        const flight=abilityTrajectoryData(d);
        if(ability.targeting)Object.assign(ability.targeting,flight);
        else if(Object.keys(flight).length)ability.targetingFlight=flight;
        const damaging=Number.isFinite(ability.gameEffects.damageModifier);
        ability.attackFacts=archiveAttackCardFacts(d,skills[id].description,unit,damaging);
      }
    }
  }
}
