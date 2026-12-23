// Native WOTV-Game SkillParam.Deserialize IL_18DB–IL_19F5 sets area flag 8;
// SkillDamageExecuter.CalcDamage IL_0956 and IL_2EF3 select the corresponding resistance and piercing lane.
// RangeMapUtility.IsLaser treats shapes 10 through 14 as one directional-area family.
function nativeAttackResistanceClass(d){
  return (d?.eff_l??0)>0||[90,100].includes(d?.eff_s)||[10,11,12,13,14].includes(d?.range_s)?'area':'unit';
}
function damageUnitPortrait(unit) {
  const slug=unit.workshop?.slug;
  const filename=slug&&rosterPortraitFor({slug});
  return filename?'/art/'+filename:null;
}
// Read direct hostile status applications from the resolved max-rank ability.
const damageAilments={...permanentAilments,111:['insta','Instant Death'],502:['frz','Frostbite']};
const kitDefenseRemovalTypes={364:'distance:physical',365:'distance:magical',527:'stat:pdr',528:'stat:mdr',532:'wide:physical',533:'wide:magical'};
// Unlike the calculator's editable resistance toggles, these remove only
// live timed map statuses, never innate/gear stats or distinct layers.
const mapTypedRemovalLanes={83:'ap-auto-restore',364:'distance:physical',365:'distance:magical',
  527:'stat:pdr',528:'stat:mdr',532:'wide:physical',533:'wide:magical',509:'attack-grants',558:'multi-hit-reaction',559:'boost'};
function mapTypedRemovalLane(row,b){
  const lane=mapTypedRemovalLanes[row.type];
  if(!lane||!b||![1,2].includes(b.timing)||![1,2].includes(b.chktiming)||
    b.turn||b.chktgt||b.continues?.length||b.rate!=null&&b.rate!==100||
    row.conditions.length||row.tags.length||row.linkedId||
    !(row.calc===31||[364,365].includes(row.type)&&row.calc===32))return null;
  return row.type===558&&(b.timing!==1||b.chktiming!==1||row.value!=null)?null:lane;
}
function mapTypedAttackRemovals(record,effects){
  return [...new Set(record.effectIds?.target??[])].flatMap(sourceId=>{
    const buff=effects[sourceId];
    if(!buff||buff.conditions)return [];
    return sourceEffectFields(buff).flatMap(row=>{
      const effect=mapTypedRemovalLane(row,buff.data);
      return effect?[{effect,timing:buff.data.timing===1?'before':'after',sourceId,archiveType:row.type}]:[];
    });
  });
}
function damageKitRemovalKeys(record,effects) {
  const found=new Set();
  for(const id of record.effectIds?.target??[]){
    const buff=effects[id],d=buff?.data;
    if(!d||d.timing!==1||d.conds?.length||d.chktgt||d.rate>0&&d.rate<100)continue;
    for(const row of sourceEffectFields(buff)){
      const key=kitDefenseRemovalTypes[row.type];
      if(key&&[31,32].includes(row.calc)&&!row.conditions.length&&!row.tags.length)found.add(key);
    }
  }
  return [...found];
}
function damageMoveStatuses(record,effects){
  const data=record.data;
  const chanceVariant=data.strength?.some(row=>row.dst===8||row.dst===21&&row.exc);
  return [...new Set(record.effectIds?.target??[])].flatMap(id=>{
    const buff=effects[id], d=buff?.data;
    if(!d)return [];
    return sourceEffectFields(buff).flatMap(row=>{
      const ailment=damageAilments[row.type];
      if(!ailment||![21,30].includes(row.calc)||row.linkedId)return [];
      const [key,name]=ailment;
      // Stop uses the battle clock; the raw turn=30 is not 30 unit turns.
      // Doom has a KO countdown, not an ordinary timed status duration.
      const turns=[97,102,111].includes(row.type)?null:row.turns;
      const requiresCritical=d.timing===4;
      const conditional=Boolean(row.conditions.length||row.tags.length||d.chktgt||
        d.continues?.length||data.invtag?.length||record.conditions||
        data.strength?.some(item=>item.dst===21&&item.exc)||![1,2,4].includes(d.timing));
      const clockTicks=row.type===97&&row.calc===30&&d.chktiming===10&&d.timing===2&&
        Number.isSafeInteger(row.turns)&&row.turns>0&&!conditional?row.turns:null;
      const poisonTickPct=row.type===84&&row.calc===21&&d.chktiming===2&&[2,4].includes(d.timing)&&
        Number.isSafeInteger(row.value)&&row.value>0&&row.value<=100&&Number.isSafeInteger(turns)&&turns>0&&turns<=10
        ?row.value:null;
      const frostbiteTickPct=row.type===502&&row.calc===21&&d.chktiming===2&&d.timing===2&&
        row.value===10&&[2,3].includes(turns)?10:null;
      const doomCount=row.type===102&&row.calc===30&&d.chktiming===1&&d.timing===2&&
        Number.isSafeInteger(row.value)&&row.value>=1&&row.value<=5&&row.turns===row.value+1?row.value:null;
      return [{key,name,rate:Number.isFinite(d.rate)?d.rate:null,turns,...(clockTicks?{clockTicks}:{}),
        ...(poisonTickPct?{poisonTickPct}:{}),...(frostbiteTickPct?{frostbiteTickPct}:{}),...(doomCount?{doomCount}:{}),
        timing:d.timing===1?'Before damage':requiresCritical?'On critical hit':d.timing===2?'On hit':'Conditional timing',
        requiresCritical,conditional,variableRate:Boolean(chanceVariant),id}];
    });
  });
}
// Only the high-impact effects authorized for picker chips. Keep actual
// timing/scope separate from the short labels used to scan the picker.
const damageRemovalTypes={95:'haste',104:'reraise',105:'protect',106:'shell',113:'courage',142:'dispel'};
function damageMoveRemovals(record,effects){
  const breakScope=({1:'all',2:'physical',3:'magical'})[record.data.bbrk];
  const rows=breakScope?[{effect:'barrier',timing:'before',scope:breakScope}]:[];
  for(const id of new Set(record.effectIds?.target??[])){
    const buff=effects[id],data=buff?.data;
    if(!data)continue;
    for(const row of sourceEffectFields(buff)){
      const boost=row.calc===31?({517:'physical-boost',518:'magic-boost'})[row.type]:null;
      const effect=boost??damageRemovalTypes[row.type];
      if(!effect||row.linkedId||row.calc!==(effect==='dispel'?32:31)||![1,2].includes(data.timing))continue;
      const timing=data.timing===1?'before':'after';
      const conditional=Boolean(row.conditions.length||row.tags.length||data.chktgt||data.rate>0&&data.rate<100);
      if(!rows.some(rule=>rule.effect===effect&&rule.timing===timing&&Boolean(rule.conditional)===conditional))
        rows.push({effect,timing,conditional});
    }
  }
  return rows;
}
// Verified direct attack seals from the Dec 8 archive. Broad Remove All
// Buffs uses 539 plus companion flags; report its one named seal only.
const moveSealTypes={531:'barrierBreak',538:'debuffs',539:'dispel',540:'courage',541:'reraise',
  542:'protect',543:'shell',544:'haste',553:'followUp',557:'spikeBreak',567:'hpAbsorption'};
function damageMoveSeals(record,effects){
  const seals=[];
  for(const id of new Set(record.effectIds?.target??[])){
    const buff=effects[id],data=buff?.data;
    if(!data||![1,2].includes(data.timing))continue;
    const rows=sourceEffectFields(buff), broad=rows.some(row=>row.type===539&&row.calc===30);
    for(const row of rows){
      const effect=moveSealTypes[row.type];
      if(!effect||row.linkedId||row.calc!==30||!row.turns||row.type===544&&broad)continue;
      const timing=data.timing===1?'before':'after';
      const conditional=Boolean(row.conditions.length||row.tags.length||data.chktgt||data.rate>0&&data.rate<100);
      if(!seals.some(rule=>rule.effect===effect&&rule.timing===timing&&rule.turns===row.turns&&rule.conditional===conditional))
        seals.push({operation:'seal',effect,timing,turns:row.turns,conditional});
    }
  }
  return seals;
}
// Archive calc 50 is Crush. These three stat IDs are verified in Buff;
// gate unresolved conditions rather than treating them as guaranteed hits.
const moveCrushTypes={22:'def',310:'uar',311:'aar'};
function damageMoveCrushes(record,effects){
  return [...new Set(record.effectIds?.target??[])].flatMap(id=>{
    const buff=effects[id],data=buff?.data;
    if(!data||![1,2].includes(data.timing))return [];
    return sourceEffectFields(buff).flatMap(row=>{
      const effect=moveCrushTypes[row.type];
      if(!effect||row.calc!==50||row.linkedId||!Number.isFinite(row.value)||row.value<0||row.value>100)return [];
      const conditional=Boolean(row.conditions.length||row.tags.length||data.chktgt||
        data.continues?.length||data.rate!=null&&data.rate!==100);
      return [{operation:'crush',effect,timing:data.timing===1?'before':'after',amount:row.value,conditional}];
    });
  });
}
// Resolve direct max-rank piercing applied to the caster before the damage.
function damageMoveSelfPiercing(record,effects){
  const piercing={};
  for(const id of new Set(record.effectIds?.self??[])){
    const buff=effects[id],d=buff?.data;
    if(!d||d.timing!==1||d.chktgt||d.continues?.length||d.rate!=null&&d.rate!==100)continue;
    for(const row of sourceEffectFields(buff)){
      const lane=permanentCombat[row.type];
      if(!lane?.[0].endsWith('-pen')||row.calc!==lane[1]||row.linkedId||row.conditions.length||row.tags.length||!(row.value>0))continue;
      piercing[lane[0]]=Math.max(piercing[lane[0]]??0,row.value);
    }
  }
  return piercing;
}
// Archive-linked, explicitly timed self-grants on connecting attacks.
// Keep other grants out until their application order is verified.
const timedAttackPiercingSources=new Map([
  ['SK_VC_LW_THLA_02_PVA',new Set(['BUFF_VC_LW_THLA_02_PVA_S_1'])],
  ['SK_LB_LW_HYOO',new Set(['BUFF_LB_LW_HYOO'])],
  ['SK_LB_LW_HYOO_B',new Set(['BUFF_LB_LW_HYOO','BUFF_LB_LW_HYOO_B'])],
  ['SK_LB_NIER_N9TS',new Set(['BUFF_LB_NIER_N9TS'])],
  ['SK_LB_NIER_N9TS_B',new Set(['BUFF_LB_NIER_N9TS'])]
]);
function mapTimedAttackPiercing(record,effects){
  const verified=timedAttackPiercingSources.get(record.id);
  const text=record.description??'',damageAt=text.search(/\bdeals?\b/i);
  const setup=damageAt>0?text.slice(0,damageAt):'';
  const generic=!record.conditions&&!record.liveBalance?.confirmedEffects?.length&&
    /\b(?:raises?|increases?) (?:own )?[^&.]{0,120}\bPiercing Rate\b[^&.]*\bfor [1-6] turns?\b/i.test(setup)&&
    !/\b(?:chance|when|if|upon|depending|based on|on hit|critically|only)\b/i.test(setup);
  if(!generic&&!verified)return [];
  return [...new Set(record.effectIds?.self??[])].flatMap(id=>{
    const buff=effects[id],d=buff?.data;
    const legacy=verified?.has(id);
    if(!(legacy||generic)||!d||d.timing!==1||d.chktgt||d.chktiming!==2||buff.conditions||
      !Number.isInteger(d.turn)||d.turn<1||d.turn>6||d.continues?.length||d.rate!=null&&d.rate!==100)return [];
    return sourceEffectFields(buff).flatMap(row=>{
      const lane=permanentCombat[row.type];
      if(!lane?.[0].endsWith('-pen')||row.calc!==lane[1]||row.linkedId||
        row.conditions.length||row.tags.length||!Number.isInteger(row.value)||row.value<1||row.value>100||
        (!generic&&(row.value!==40||d.turn!==3)))return [];
      return [{status:'stat',key:lane[0],name:lane[2],amount:row.value,turns:row.turns,sourceId:id,...(generic&&!legacy?{persistOnMiss:true}:{})}];
    });
  });
}
// Use the same equipped command set for the move picker and kit report.
function* formationDamageActions(member,skills,visionActions=[],includeDamageReactions=false) {
  const unit=member.items.unit;
  const command=member.combat?.subjob?.id||unit.jobs?.[0]?.id;
  const subIndex=(unit.jobs?.findIndex(job=>job.id===command)??-1)+1;
  const main=new Set(unit.formationAbilityIds?.mainActives||[]),limit=unit.formationAbilityIds?.limit;
  const ids=new Set([...(unit.archive?.abilityIds||unit.abilityIds||[]),...main,limit].filter(Boolean));
  const seen=new Set();
  for(const original of ids){
    const id=unit.resolvedAbilityIds?.[original]||original;
    const record=skills[id]||skills[original],d=record?.data,base=skills[original]?.data||d;
    const job=unit.abilityJobIndices?.[original];
    if(!d||seen.has(record.id))continue;
    const reaction=includeDamageReactions&&base.type===2&&d.type===2&&d.atk_base===102&&d.slot===4&&d.timing===5&&[1,2].includes(d.atk_type)&&[2,3].includes(d.eff_type)&&!d.eff_dst&&d.atk_formula==null&&[d.atk_formula_t1,d.atk_formula_t2,d.atk_formula_t3].every(x=>x==null)&&unit.formationReactionBaseProof?.engineSha256==='1b4df6b4767bbde54add7b11951e2e999eaebe6ea25d7f07a21bb3188c2ee323';
    if(!reaction&&base.type!==0&&!(base.type===1&&(base.slot===6||original===limit||
      base.slot===1&&(job===1||main.has(original))||base.slot===2&&subIndex&&job===subIndex)))continue;
    seen.add(record.id);
    const name=record.workbenchDisplayName||abilityNames[record.id]||(record.name&&record.name!==record.id?record.name:(base.type===0?'Normal attack':record.id));
    yield {record,d,name,isLimitBreak:base.slot===6||original===limit,...(reaction?{source:{kind:'reaction',name:'After taking damage'},reactionBase:{rate:unit.formationReactionBaseProof[d.atk_type===1?'atkRate':'magRate'],stat:d.atk_type===1?'ATK':'MAG',absorbs:d.eff_type===3}}:{})};
  }
  for(const {id,name,source} of visionActions){
    const record=skills[id],d=record?.data;
    const granted=source?.kind==='esper'?d?.type===1&&d.slot===5:source?.kind==='equipment'?d?.type===1:[7,8].includes(d?.type);
    if(!granted||seen.has(record.id))continue;
    seen.add(record.id);
    yield {record,d,name,isLimitBreak:false,source};
  }
}
const kitDefenseStatus=new Set([104,105,106,113,114,115,522,563]);
const kitOffenseStats={21:'atk',23:'mag',25:'dex',26:'spd',27:'luk',155:'hit',312:'dmax'};
const kitTargetStats={22:'def',24:'mnd',310:'uar',311:'aar',...permanentResistanceFields};
function damageAttackerKitSetup(row,data,where,hostile,depth,record){
  const {type,calc,value,turns,linkedId,conditions,tags}=row;
  if(depth||linkedId||conditions.length||tags.length||data?.chktgt||data?.continues?.length||
    data?.rate!=null&&data.rate!==100||where.includes('Conditional')||where.includes('On critical hit')||
    where.includes('Another ally')||where==='Affected allies'&&record.data.selfsel!==1||![1,2].includes(data?.timing))return null;
  if(!hostile){
    if(!(Number.isFinite(value)&&value>0))return null;
    const stat=kitOffenseStats[type],pen=permanentCombatKey(type,calc);
    const key=stat||((pen?.endsWith('-pen')||type>=42&&type<=49&&calc===1||type>=61&&type<=65&&calc===1)?
      pen||permanentAttackModifiers[type]?.[0]:null);
    const autoMove=where.startsWith('Before damage')?record.id:null;
    if(!turns&&!autoMove)return null;
    if([517,518].includes(type)&&calc===30)return {kind:'boost',mode:type===517?'physical':'magical',value,autoMove,turns};
    if(!key||stat&&![1,2].includes(calc)||calc===2&&![21,23,25,26,27].includes(type))return null;
    return {kind:calc===2?'percent':'stat',key,value,autoMove,turns};
  }
  const target=kitTargetStats[type];
  if(target&&turns&&value<0&&calc===([22,24,310,311].includes(type)?1:3))
    return {kind:'rule',rule:{operation:'reduce',effect:target,amount:-value,timing:'before'},carryover:true};
  if(moveCrushTypes[type]&&calc===50&&turns&&Number.isFinite(value)&&value>=0&&value<=100)
    return {kind:'rule',rule:{operation:'crush',effect:moveCrushTypes[type],amount:value,timing:'before'},carryover:true};
  const removal=damageRemovalTypes[type];
  if(removal&&calc===(removal==='dispel'?32:31))
    return {kind:'rule',rule:{operation:'remove',effect:removal,timing:'before'},carryover:true};
  if(moveSealTypes[type]&&calc===30&&turns)
    return {kind:'rule',rule:{operation:'seal',effect:moveSealTypes[type],turns,timing:'before'},carryover:true};
  return null;
}

function formationDamageKit(member,skills,effects,links,visionActions=[]){
  const attacker={party:[],self:[],attacks:[]}, defender={party:[],self:[],attacks:[]};
  for(const {record,d,name} of formationDamageActions(member,skills,visionActions)){
    const attacking=abilityDamageModifier(d)>0&&!d.eff_dst&&d.target!==0;
    if(!attacking&&d.eff_type!==4)continue;
    const party=[2,10].includes(d.target);
    const moves={party:new Map(),self:new Map(),attacks:new Map()};
    const add=(group,label,scope,defensive=false,setup=null,attackSetup=null)=>{
      if(!label)return;
      const key=scope+'|'+label;
      if(!moves[group].has(key))moves[group].set(key,{label,scope,defensive,setup,attackSetup});
    };
    function fields(group,rows,id,scope,hostile=false,depth=0,inheritedTurns=null,chance=null,data=null){
      for(const raw of rows){
        const row={...raw,turns:raw.turns??inheritedTurns}, {type,calc,value,linkedId}=row;
        const conditional=(row.conditions.length||row.tags.length)&&!scope.includes('Conditional')?' · Conditional':'';
        const where=scope+conditional, duration=row.turns?' · '+row.turns+(row.turns===1?' turn':' turns'):'';
        const defensive=!hostile&&((kitDefenseStatus.has(type)&&[1,11,30].includes(calc))||
          calc===40&&Boolean(permanentAilments[type])||
          value>0&&(([1,22,24,156,159,200,310,311,364,365,527,528,532,533].includes(type)&&(type!==1||[1,2].includes(calc)))||calc===3&&
          (Boolean(permanentResistanceFields[type])||[50,70].includes(type)||Boolean(permanentAilments[type]))));
        if(depth<2&&linkedId){
          if([509,514,515,559,564].includes(type)&&calc===30){
            const linked=effects[linkedId];
            const triggerSkill=skills[linkedId];
            const liveChildren=triggerSkill&&[...(triggerSkill.effectIds?.self??[]),...(triggerSkill.effectIds?.target??[])]
              .map(child=>effects[child]?.data).filter(Boolean);
            const children=linked?[linked.data]:triggerSkill?(liveChildren??[]):links?.triggered?.[linkedId]??[];
            const next=type===509?'Granted on-hit effect':type===515?'After reviving':
              type===514?'Conditional trigger':type===564?'At start of own turn'+duration:where;
            for(const child of children)fields(type===509?'attacks':group,sourceEffectFields({data:child}),child.iname??linkedId,next,type===509||hostile,depth+1,type===559?row.turns:null,chance);
            continue;
          }
          if(type===512&&calc===30&&skills[linkedId]){
            add(group,'Bestows follow-up'+duration,where);
            const follow=skills[linkedId];
            for(const eid of follow.effectIds?.target??[]){
              const data=effects[eid]?.data;
              fields('attacks',sourceEffectFields(effects[eid]),eid,
                data?.timing===1?'Follow-up · Before damage':'Follow-up · On hit',true,depth+1,null,data?.rate);
            }
            continue;
          }
        }
        const ailment=damageAilments[type]?.[1];
        const moveSeal=moveSealTypes[type];
        const label=hostile&&moveSeal&&calc===30&&!row.turns?null:
          hostile&&calc===50&&moveCrushTypes[type]&&Number.isFinite(value)?
          'Crushes '+({def:'DEF',uar:'Unit Attack Res',aar:'Area Attack Res'})[moveCrushTypes[type]]+' by '+value+'%'+duration:
          hostile&&moveSeal&&calc===30&&row.turns&&!linkedId?
          'Seals '+({barrierBreak:'Barrier Break',debuffs:'debuffs',dispel:'Remove All Buffs',courage:'Courage',reraise:'Reraise',protect:'Protect',shell:'Shell',haste:'Haste',followUp:'follow-up',spikeBreak:'Spikes removal',hpAbsorption:'HP Absorption'})[moveSeal]+duration:
          hostile&&damageRemovalTypes[type]&&calc===(type===142?32:31)&&!linkedId?
          (type===142?'Removes all buffs':'Removes '+spellStatusNames[type]):
          hostile&&ailment&&[21,30].includes(calc)&&!linkedId?ailment+(Number.isFinite(chance)&&chance<100?' · '+chance+'% base chance':'')+
            ([97,102,111].includes(type)?'':duration):
          type===114||type===115?(!hostile&&calc===30?'Perfect '+(type===114?'physical':'magic')+' evasion'+duration:null):
          (type===364||type===365)?(calc===1&&value>0?recordSpellEffect(row,id,links)?.text:null):
          recordSpellEffect(row,id,links)?.text;
        let setup=null;
        const eligible=defensive&&!where.includes('Another ally')&&!where.includes('Conditional')&&
          !where.includes('After reviving')&&!where.includes('On critical hit')&&
          (!where.startsWith('Affected allies')||d.selfsel===1);
        if(eligible){
          const toggle={104:'targetReraise',105:'targetProtect',106:'targetShell',113:'targetCourage',563:'targetDispelGuard'}[type];
          const field={105:'protectRate',106:'shellRate',563:'dispelGuardCharges'}[type];
          if(toggle&&(!field||value>0&&value<1000))setup={kind:'flag',toggle,field,value};
          const stat=({22:'def',24:'mnd',156:'avd',310:'uar',311:'aar',527:'pdr',528:'mdr'})[type]||
            (calc===3?permanentResistanceFields[type]:null);
          if(stat&&value>0&&([22,24,156,310,311].includes(type)?calc===1:[527,528].includes(type)?calc===30:calc===3))
            setup={kind:'stat',stats:[stat],value};
          if(calc===3&&[50,70].includes(type)&&value>0){
            const keys=Object.entries(permanentResistanceFields).filter(([id])=>type===50?Number(id)<61:Number(id)>=61).map(([,key])=>key);
            setup={kind:'stat',stats:keys,value};
          }
          const range=links?.distance?.[linkedId];
          if(range&&calc===1&&value>0&&(type===364||type===365))setup={kind:'distance',lane:type===364?'physical':'magical',
            start:range.reduce_dmg_dist_min,full:range.reduce_dmg_dist_max,rate:value};
          if([532,533].includes(type)&&calc===30&&value>0)setup={kind:'wide',lane:type===532?'physical':'magical',value};
          if(type===522&&calc===30)setup={kind:'flag',toggle:'nullifyGuaranteed'};
        }
        const display=label&&[105,106].includes(type)&&value>0?label.replace(/^(Protect|Shell)/,'$1 ('+value+'% reduction)'):label;
        add(group,display,where,defensive,setup,damageAttackerKitSetup(row,data,where,hostile,depth,record));
      }
    }
    for(const recipient of ['self','target']){
      const hostile=attacking&&recipient==='target',self=recipient==='self'||d.target===0;
      const group=attacking?'attacks':self?'self':party?'party':null;
      if(!group)continue;
      for(const id of record.effectIds?.[recipient]??[]){
        const buff=effects[id], timing=buff?.data?.timing;
        const scope=attacking?(timing===1?'Before damage':timing===2?'On hit':timing===4?'On critical hit':'Conditional timing')+
          (self?' · Self':' · Target'):self?'Self':d.target===2&&d.selfsel===0?'Another ally':'Affected allies';
        fields(group,sourceEffectFields(buff),id,scope,hostile,0,null,buff?.data?.rate,buff?.data);
      }
    }
    if(record.id==='SK_LW_STRN_10_S_4'&&record.description?.includes('raises Area Attack Res (25) and MAG (30%)')){
      add('party','Area Attack Res (+25) · 4 turns','Affected allies',true,{kind:'stat',stats:['aar'],value:25});
      add('party','MAG (+30%) · 4 turns','Affected allies',false,null,{kind:'percent',key:'mag',value:30,turns:4});
      if(record.description.includes("lowers target's Area Attack Res by 60%")){
        add('attacks','Crushes Area Attack Res by 60% · 3 turns','Granted on-hit effect');
        add('attacks','Raises Magic Dmg Taken by Area (+20%) · 3 turns','Granted on-hit effect');
        add('attacks','Seals Reraise removal · 3 turns','Granted on-hit effect');
      }
    }
    const barrier=d.barrier;
    if(Number.isFinite(barrier?.val)&&barrier.val>0&&[barrier.scut,barrier.ecut].some(rate=>rate>0)){
      const rates=barrier.scut===barrier.ecut?barrier.scut+'% reduction':
        [barrier.scut>0?barrier.scut+'% physical':null,barrier.ecut>0?barrier.ecut+'% magic':null].filter(Boolean).join(' / ');
      add(attacking?'attacks':party&&!barrier.self?'party':'self','Barrier · '+rates+' · '+barrier.val+(barrier.val===1?' hit':' hits'),
        attacking?'Self':party&&!barrier.self?'Affected allies':'Self',true,
        !party||barrier.self||d.selfsel===1?{kind:'barrier',physical:barrier.scut??0,magical:barrier.ecut??0,hits:barrier.val}:null);
    }
    for(const row of damageMoveRemovals(record,effects)){
      if(row.effect!=='barrier')continue;
      add('attacks','Breaks '+(row.scope==='all'?'':row.scope+' ')+'barriers','Before damage',false,null,{kind:'rule',rule:{operation:'remove',effect:'barrier',scope:row.scope,timing:'before'},carryover:true});
    }
    for(const effect of record.liveBalance?.confirmedEffects??[])
      if(effect.trigger==='on-attack'&&effect.stat==='areaAttackRes')
        add('attacks','Lowers target’s Area Attack Res by '+Math.abs(effect.change)+' · Granted for '+effect.durationTurns+' turns','Granted on-hit effect · Before damage');
    for(const [group,map] of Object.entries(moves)){
      const rows=[...map.values()];
      const normalize=({label,scope})=>({label:normalizeWorkshopCombatWording(label),scope});
      if(rows.length)attacker[group].push({id:record.id,name,rows:rows.map(row=>({...normalize(row),
        id:record.id+':'+group+':'+row.scope+'|'+row.label,...(row.attackSetup?{attackSetup:row.attackSetup}:{})}))});
      const defensive=rows.filter(row=>row.defensive);
      if(defensive.length)defender[group].push({name,rows:defensive.map((row,i)=>({...normalize(row),id:record.id+':'+group+':'+i,...(row.setup?{setup:row.setup}:{})}))});
    }
  }
  for(const side of [attacker,defender])for(const rows of Object.values(side))rows.sort((a,b)=>a.name.localeCompare(b.name,'en'));
  return {attacker,defender};
}
// The Map Browser uses these verified December 11 TEST records. Keep the
// older catalog projection intact and pass the same records to the runtime
// compiler and its per-effect coverage proof.
function mapVerifiedAileenRecords(unit,skills,effects){
  if(unit.id!=='UN_LW_P_AILT')return {skills,effects};
  const soilId='SK_LW_AILT_M_2', subsidenceId='SK_LW_AILT_M_4', soilEffectId='BUFF_LW_AILT_M_2_T';
  const soil=skills[soilId],subsidence=skills[subsidenceId],effect=effects[soilEffectId];
  if(effect?.data?.type2===159&&effect.data.calc2===1&&effect.data.val21===-25&&
      soil?.effectIds?.target?.length===1&&soil.effectIds.target[0]===soilEffectId){
    effects={...effects,[soilEffectId]:{...effect,data:{...effect.data,type2:22}}};
    skills={...skills,[soilId]:{...soil,description:'Lowers Earth Res (20) and DEF (25) for 3 turns, then deals Earth Pierce Dmg (M) around the selected panel and knocks landed targets back 1 panel.'}};
  }
  if(subsidence?.effectIds?.self?.length===1&&subsidence.effectIds.self[0]==='BUFF_LW_AILT_M_4_S'){
    skills={...skills,[subsidenceId]:{...subsidence,
      description:'Removes Physical Dmg Reduction for Wider Attack Area from targets on the selected line, then deals Earth Pierce Dmg (L).',
      effectIds:{...subsidence.effectIds,self:[]}}};
  }
  const limitId='SK_LW_AILT_M_3', limit=skills[limitId], d=limit?.data, sourceId='BUFF_LW_AILT_M_3_T';
  // The raw resource destination and Pierce flag do not express the owner-
  // verified compound command: selected unit, normal HP hit, flat AP loss.
  // The December 11 skill no longer links the older crit AP refund.
  const removal=effects[sourceId]?.data;
  if(d?.eff_dst===2&&d.eff_type===2&&d.target===12&&d.pierce===1&&d.bbrk===2&&d.cost_ap===20&&d.count===5&&
    d.range_s===0&&d.range_l===5&&d.range_h===3&&d.eff_val1===65&&d.atk_det===2&&!d.line&&!d.eff_l&&
    limit.effectIds?.target?.length===1&&limit.effectIds.target[0]===sourceId&&
    (limit.effectIds?.self??[]).every(id=>id==='BUFF_LW_AILT_M_3_S')&&
    removal?.type1===364&&removal.calc1===31&&removal.timing===1){
    skills={...skills,[limitId]:{...limit,data:{...d,pierce:0,eff_dst:undefined},
      confirmedMapResourceHit:{pool:'ap',amount:20},
      description:'Removes Physical Proximity-Based Resistance and breaks physical barriers on the selected target before dealing Earth Pierce damage. On hit, reduces the target’s AP by 20.',
      effectIds:{...limit.effectIds,self:[]}}};
  }
  return {skills,effects};
}
// Move records resolved against the equipped command sets, not the whole skill catalog.
function mapBattleAbilityMeta(d,kind,description,abilityId){
  const n=v=>Number.isFinite(v)&&v>=0?v:null;
  const ap=n(d.cost_ap??0),tp=n(d.cost_mp??0);
  const speed=d.ct_spd1??d.ct_spd??0;
  const charge=Number.isFinite(speed)&&speed>=0?speed:null;
  const normal=d.type===0;
  const excludesFloat=kind==='damage'&&d.invtag?.includes(301)&&/does not affect targets with Float status/i.test(description??'');
  // Archived own-HP costs are a Max HP percentage, not damage. Only the
  // observed immediate command form is classified; never guess a cast phase.
  const hpCostPercent=charge===0&&d.type===1&&Number.isInteger(d.hp_cost)&&d.hp_cost>0&&d.hp_cost<=100&&
    /^Consumes (?:significant amount of )?own HP\b/i.test(description??'')?d.hp_cost:null;
  const hpDrainPercent=directHpAbsorbPercent(d,description);
  const displacement=d.kback, motionText=description??'';
  const approachThenPush=d.move?.ismov===1&&d.move.type===2&&d.move.flock===2&&
    [11,12].includes(d.target)&&d.range_s===1&&!d.eff_dst&&!d.eff_l&&!d.pierce&&!d.range_w&&
    d.selfsel!==1&&!(d.selectable_target_num>1)&&displacement?.dir===0&&displacement.val===1&&
    /after movement to target panel[^.]*1[- ]panel knockback/i.test(motionText);
  const targetMotion=kind==='damage'&&d.eff_type===2&&d.timing===0&&charge===0&&(!d.move?.ismov||approachThenPush)&&
    displacement?.rate===100&&[0,1].includes(displacement.ds)&&(
      displacement.dir===1&&displacement.val===1&&d.eff_l>0&&/\b(?:draws? targets? 1 panel inwards|pulls? (?:them|targets?) 1 (?:tile|panel|square))\b/i.test(motionText)||
      displacement.dir===0&&[1,2].includes(displacement.val)&&(!d.eff_l||
        displacement.val===1&&d.target===11&&!d.range_l&&d.eff_s===0&&/targets within area around self/i.test(motionText))&&
        /\b(?:knockback|knocks? back)\b/i.test(motionText)
    )?{kind:displacement.dir===1?'pull':'push',panels:displacement.val}:null;
  // Owner-confirmed Aileen TEST shapes disambiguate the identical raw
  // pierce flag: Soil Works uses the chosen center, Subsidence ends there.
  const selectedTileLine=abilityId==='SK_LW_AILT_M_4'&&kind==='damage'&&d.target===12&&
    d.range_s===0&&d.range_l===4&&d.range_h===1&&d.pierce===1&&d.eff_s===0&&d.eff_l===1&&d.eff_h===2&&
    d.eff_type===2&&d.type===1&&d.timing===0&&charge===0&&!displacement&&!d.move;
  const selectedTileSplash=abilityId==='SK_LW_AILT_M_2'&&kind==='damage'&&d.target===12&&
    d.range_s===0&&d.range_l===3&&d.range_h===1&&d.pierce===1&&d.eff_s===0&&d.eff_l===1&&d.eff_h===1&&
    d.eff_type===2&&d.type===1&&d.timing===0&&charge===0&&!d.move&&
    displacement?.dir===0&&displacement.rate===100&&displacement.val===1&&displacement.ds===0;
  // WotV-Calc's formatRange grid uses a forward lane for range shape 10:
  // lateral offsets are strictly less than range_w, bounded by range_l.
  const piercingAp=kind==='damage'&&mapPiercingPhysicalApDamage(d,description);
  const directionReady=kind==='damage'&&[2,3].includes(d.eff_type)&&[11,12].includes(d.target)&&
    (!d.eff_dst||piercingAp)&&d.selfsel!==1&&!d.eff_l&&(!d.kback||targetMotion?.kind==='push')&&!(d.selectable_target_num>1)&&
    Number.isInteger(d.range_l)&&d.range_l>0&&Number.isInteger(d.range_h??0)&&(d.range_h??0)>=0;
  const sweep=directionReady&&d.range_s===10&&[undefined,0,1,2,3].includes(d.range_w);
  const fan=directionReady&&[11,13].includes(d.range_s)&&!d.line&&!d.pierce&&
    [undefined,0,1].includes(d.range_w)&&d.range_m==null&&/\b(?:targets|enemies) within range\b/i.test(description??'');
  // The archived T is one panel wide on the stem and three at the far end.
  // Only the documented range/width combination is verified.
  const directionalT=directionReady&&d.range_s===14&&d.range_l===3&&d.range_w===2&&
    !d.line&&!d.pierce&&!d.range_m&&!d.kback&&/\b(?:targets|enemies) within range\b/i.test(description??'');
  const through=directionReady&&d.pierce===1&&d.line===1&&[0,1].includes(d.range_s)&&!d.range_w;
  const selectedPiercing=kind==='damage'&&d.eff_type===2&&[11,12].includes(d.target)&&!d.eff_dst&&
    d.pierce===1&&d.line===1&&d.selectable_target_num===2&&!d.selfsel&&!d.eff_l&&!d.range_w&&
    !d.move?.ismov&&(!d.kback||targetMotion?.kind==='push')&&charge===0&&[0,1].includes(d.range_s)&&
    Number.isInteger(d.range_l)&&d.range_l>0&&Number.isInteger(d.range_h)&&d.range_h>=0&&
    /\bup to (?:2|two) (?:targets|enemies)\b/i.test(description??'');
  // Movement type 2 / recipient mode 2 is the single-target approach.
  // Empty-panel leaps, movement buffs, compound hits, and knockback stay guarded.
  const approachAttack=kind==='damage'&&d.eff_type===2&&d.move?.ismov===1&&d.move.type===2&&d.move.flock===2&&
    Number.isInteger(d.move.height)&&d.move.height>=0&&[11,12].includes(d.target)&&d.timing===0&&charge===0&&
    !d.eff_dst&&!d.eff_l&&(!d.kback||approachThenPush&&targetMotion?.kind==='push')&&!d.pierce&&!d.range_w&&
    !(d.selectable_target_num>1)&&d.selfsel!==1;
  // Empty-panel movement is independent of the payload. Type 3 / flock 3
  // is a verified exact-tile self-buff, not an occupied-unit approach.
  const exactSelfLanding=d.move?.ismov===1&&d.move.type===3&&d.move.flock===3&&
    d.eff_type===4&&d.target===0&&!d.eff_l&&!d.line&&!d.kback&&!d.pierce&&d.timing===0&&charge===0&&
    d.range_s===1&&Number.isInteger(d.range_l)&&d.range_l>0&&Number.isInteger(d.range_h)&&
    Number.isInteger(d.move.height)&&d.move.height>=0&&/after movement to target panel/i.test(description??'')
    ?{height:d.move.height,landOnly:true}:null;
  // Hero approved the ally-only fix for Love Tap. Its raw any-unit selector
  // is intentionally not used here; unrelated relocation buffs keep their own rules.
  const allyApproach=kind==='buff'&&abilityId==='SK_FFX2_P_LBLN_4'&&d.eff_type===4&&d.target===12&&
    d.move?.ismov===1&&d.move.type===2&&d.move.flock===2&&d.move.height===1&&
    d.timing===0&&charge===0&&d.range_s===1&&d.range_l===3&&d.range_h===2&&
    !d.eff_l&&!d.line&&!d.kback&&!d.pierce?{height:1,targetOnly:true}:null;
  // Verified approach strikes use the selected panel as the footprint anchor,
  // independently of the adjacent panel occupied by the caster at impact.
  const panelApproach=kind==='damage'&&['SK_FF7_TIFA_M_3','SK_FF7_EC_TIFA_C_01B'].includes(abilityId)&&
    d.eff_type===2&&d.target===1&&d.move?.ismov===1&&d.move.type===2&&d.move.flock===2&&
    d.move.height===1&&d.timing===0&&charge===0&&d.range_s===1&&d.range_l===4&&d.range_h===1&&
    [0,2].includes(d.eff_s)&&d.eff_l===1&&d.eff_h===1&&!d.kback&&!d.pierce&&!d.line
    ?{height:d.move.height,approachTile:true}:null;
  // Confirmed exact empty-panel landing, distinct from flock 2 (unit
  // approach) and flock 3. The recipient roll is compiled separately.
  const exactAllyAreaLanding=kind==='buff'&&abilityId==='SK_LW_YSTL_S_2'&&d.type===1&&d.eff_type===4&&d.target===10&&
    d.move?.ismov===1&&d.move.type===2&&d.move.flock===1&&d.move.height===2&&d.line===1&&
    d.range_s===1&&d.range_l===4&&d.range_h===2&&d.eff_s===0&&d.eff_l===1&&d.eff_h===1&&
    d.timing===0&&charge===0&&!d.kback&&!d.pierce&&!d.selfsel&&!d.selectable_target_num&&
    /allies within range after movement to target panel/i.test(description??'')?{height:2,landOnly:true}:null;
  const landingSupport=exactSelfLanding||exactAllyAreaLanding||allyApproach||panelApproach||(d.move?.ismov===1&&d.move.type===2&&d.move.flock===3&&
    ((d.eff_type===0&&d.target===90&&!d.eff_l)||(d.eff_type===4&&d.target===10&&d.eff_l>0))&&
    [0,1].includes(d.range_s??0)&&Number.isInteger(d.range_l)&&d.range_l>0&&Number.isInteger(d.range_h)&&
    Number.isInteger(d.move.height)&&d.move.height>=0&&charge===0&&d.timing===0&&!d.kback&&!d.pierce&&
    /after movement to target panel/i.test(description??'')?{height:d.move.height,landOnly:d.target===90}:null);
  // Destination-centered attacks relocate first, then strike the archived
  // footprint around the landing. The documented empty-panel aim must not
  // borrow the separate, occupied-target approach rule of movement flock 2.
  const landingAttack=kind==='damage'&&d.type===1&&d.eff_type===2&&!d.eff_dst&&d.move?.ismov===1&&
    d.move.type===2&&d.move.flock===3&&[1,11].includes(d.target)&&d.timing===0&&charge===0&&
    [0,1].includes(d.range_s)&&Number.isInteger(d.range_l)&&d.range_l>0&&Number.isInteger(d.range_h)&&d.range_h>=0&&
    Number.isInteger(d.move.height)&&d.move.height>=0&&[0,1,2,5].includes(d.eff_s)&&Number.isInteger(d.eff_l)&&
    d.eff_l>0&&Number.isInteger(d.eff_h)&&d.eff_h>=0&&!d.kback&&!d.pierce&&!d.range_w&&!d.invtag?.length&&
    !(d.selectable_target_num>1)&&/\b(?:mov(?:es?|ing) to (?:the )?target(?:['’]s square| panel)|movement to target panel)\b/i.test(description??'')
    ?{height:d.move.height,landOnly:true}:null;
  const unsupported=d.move?.ismov&&!approachAttack&&!landingSupport&&!landingAttack?'This ability moves the caster during resolution.':
    displacement&&!targetMotion&&!selectedTileSplash?'This move’s forced target movement is not verified.':
    d.pierce===1&&!sweep&&!through&&!selectedPiercing&&!selectedTileLine&&!selectedTileSplash?'Through-target attacks require a separate line-resolution rule.':
    d.hp_cost!=null&&d.hp_cost!==0&&hpCostPercent===null?'The move’s HP cost or payment timing has not been verified.':
    d.range_w>1&&!sweep&&!directionalT?'Wide line targeting is not yet modeled.':
    d.eff_type===3&&d.eff_dst===1?'TP absorption is not modeled.':
    d.eff_type===3&&d.eff_dst===2?'AP absorption is not modeled.':
    d.eff_type===3&&hpDrainPercent===null&&!fixedRecoveryNotHpAbsorb(abilityId,d,description)?'This HP absorption rate is not modeled.':null;
  return {ap,tp,...(hpCostPercent!==null?{hpCostPercent}:{}),uses:normal?null:n(d.count),normal,kind,
    ...(approachAttack?{approachAttack:{height:d.move.height}}:{}),...(landingSupport||landingAttack?{landingSupport:landingSupport??landingAttack}:{}),...(targetMotion?{targetMotion,...(targetMotion.kind==='pull'&&d.target===12?{tileAim:true}:{})}:{}),
    cast:charge>0?'pending':charge===0?'instant':null,castSpeed:charge,
    targetSide:kind==='damage'&&!d.eff_dst&&[11,12].includes(d.target)?(d.target===12?'any':'enemy'):d.target===0&&kind!=='damage'?'self':d.target===10&&kind==='buff'?'ally':null,
    ...(kind==='damage'&&[11,12].includes(d.target)&&!d.eff_dst?{affectedSide:d.target===12?'any':'enemy',allowAffectSelf:d.target===12&&d.selfsel===1}:{}),
    ...(landingAttack||panelApproach?{targetSide:d.target===11?'enemy':'any',affectedSide:d.target===11?'enemy':'any',allowAffectSelf:false}:{}),
    ...(d.reftar===1?{reflectEligible:true}:{}),
    baseTpAp:tp>0?Math.floor(tp/2):0,requiresLineCheck:d.line===1&&!through&&!selectedPiercing,
    ...(d.range_buff===1&&d.range_bns>0?{rangeBoostApplies:true}:{}),
    ...(kind==='damage'&&hpDrainPercent!==null?{hpDrainPercent}:{}),
    excludeSelf:d.selfsel===2,...(excludesFloat?{excludesFloat:true}:{}),
    ...(sweep||fan||directionalT||through||selectedPiercing?{directionalLine:true,...(through||selectedPiercing?{throughTarget:true}:{}),...(selectedPiercing?{selectedPiercing:true,multiTargetVerified:true}:{})}:{}),
    ...(selectedTileLine?{directionalLine:true,throughTarget:true,selectedLineEnd:true}:{}),
    ...(selectedTileSplash?{tileAim:true,selectedTileSplash:true,targetMotion:{kind:'push',panels:1}}:{}),
    ...(piercingAp&&through?{resourcePiercingLine:true}:{}),...(unsupported?{unsupported}:{})};
}
// Independent selection is a targeting family, not splash damage. Require
// agreement between the archive's footprint/count and English targeting text.
function mapIndependentSelection(d,battle,description){
  const limit=d.selectable_target_num;
  const damage=battle.kind==='damage'&&[2,3].includes(d.eff_type)&&[11,12].includes(d.target)&&!d.selfsel;
  const support=['heal','buff'].includes(battle.kind)&&battle.targetSide==='ally'&&[2,10].includes(d.target)&&[4,10].includes(d.eff_type);
  // The JP ability text says allies where the English archive says targets.
  // Limit this reconciliation to the mixed-language Regen pair signature.
  const pairedRegen=support&&d.target===10&&d.selfsel===1&&d.eff_type===4&&limit===2&&
    d.strength?.length===1&&d.strength[0].exc==='SKE_LW_BFM_M_3'&&
    /^Bestows Regen on up to 2 targets for 3 turns & additional effect: raises Physical\/Magic Dmg while Regen is in effect\.$/i.test(description??'');
  const ailment=battle.manualAilments?.length===1?battle.manualAilments[0]:null;
  const status=battle.kind==='status'&&battle.targetSide==='any'&&d.target===12&&
    (d.eff_type===5&&battle.directSelectedNamedRemovals===true&&battle.cast==='instant'||limit===2&&
      (d.eff_type===13&&battle.directTwoTargetDispel===true&&battle.cast==='instant'||
        d.eff_type===5&&(battle.directTwoTargetStatus===true&&battle.cast==='instant'||ailment?.key==='toad'&&d.reftar===1||
          ailment?.key==='stop'&&ailment.clock==='ticks'&&battle.cast==='instant'&&!d.reftar&&!d.line&&!d.range_m&&!d.selfsel)));
  const charged=battle.cast==='pending'&&d.ct_type===1&&[1,2].includes(d.ct_lock);
  if(![2,3,4,5].includes(limit)||battle.unsupported||battle.cast!=='instant'&&!charged||
    (!damage&&!support&&!status)||d.timing!==0||d.eff_dst||
    ![0,1].includes(d.range_s)||!Number.isInteger(d.range_l)||d.range_l<1||
    !Number.isInteger(d.range_h)||d.range_h<0||d.eff_l||d.range_w||![undefined,0,1,2].includes(d.line)||d.pierce||
    d.kback&&!battle.targetMotion||d.move||![undefined,0,1].includes(d.reftar))return false;
  const evidence=String(description??'').match(/\bup to (2|3|4|5|two|three|four|five) (targets|allies|enemies)\b/i);
  if(!evidence||!(damage||status?['targets',...(battle.targetSide==='enemy'?['enemies']:[])]:pairedRegen||battle.selectedAllyRecovery===true?['targets','allies']:['allies']).includes(evidence[2].toLowerCase()))return false;
  const count=evidence[1].toLowerCase();
  return (Number(count)||({two:2,three:3,four:4,five:5})[count])===limit;
}
function mapEvocationMeta(d,base){
  return {...base,ap:0,tp:0,baseTpAp:0,evocation:true,
    ...(d.wth?{weatherOmitted:true}:{}),
    ...(d.atk_rev?{specialScaling:true}:{})};
}
function mapBattleTargeting(d,abilityId){
  const height=abilityId==='SK_LB_LW_MACR_C'&&d.range_s===0&&d.range_l===1&&d.range_h==null?1:d.range_h;
  return {...abilityTrajectoryData(d),range:{shape:d.range_s??0,radius:d.range_l??0,height:height??(d.range_l&&![2,10,11,13,14].includes(d.range_s)&&!(d.range_s===0&&d.line===1&&d.pierce===1)?null:0),minimum:d.range_m??0,...(d.range_w>1?{width:d.range_w}:{})},
    area:{shape:d.eff_s??0,radius:d.eff_l??0,height:d.eff_h??(d.eff_l?null:0),...(d.eff_w>0?{width:d.eff_w}:{})},maxTargets:d.selectable_target_num??null};
}
// Match immediate, direct HP rows from the archive; do not approximate regen,
// drains, revivals, conditional triggers or ambiguous combinations.
function workshopHealingAction(record,d,effects){
  if(![1,7,8].includes(d.type)||d.timing!==0)return null;
  const hpRows=[];
  let riders=Boolean(d.barrier||d.strength?.length||record.liveBalance?.confirmedEffects?.length),unknown=false;
  for(const kind of ['target','self']){
    for(const id of new Set(record.effectIds?.[kind]??[])){
      const buff=effects[id], b=buff?.data;
      if(!b){unknown=true;continue;}
      for(const row of sourceEffectFields(buff)){
        if(row.type!==1||![10,11,12].includes(row.calc)){riders=true;continue;}
        hpRows.push({row,b,kind,id});
      }
    }
  }
  const healLabel=/\b(?:restores?|recovers?)\b[^.]{0,50}\bHP\b|\bheal(?:s|ing)?\b/i.test(record.description??'');
  if(!hpRows.length&&!(d.eff_type===10&&healLabel))return null;
  const scope=d.target===0?'self':[2,10,12].includes(d.target)?'ally':null;
  const allowSelf=!(d.target===2&&d.selfsel!==1)&&d.selfsel!==2;
  const unsupported=text=>({target:scope,unsupported:text});
  if(scope&&d.barrier&&d.eff_type===1&&hpRows.length)return unsupported('This barrier action has a linked heal. The Calculator does not forecast that combination yet.');
  if(!scope||d.eff_dst||![4,10].includes(d.eff_type))return unsupported('This move restores HP conditionally or uses a different targeting rule. Its healing is not calculated.');
  if(hpRows.length!==1||unknown)return unsupported('There is no single verified HP recovery amount for this move.');
  const {row,b,kind,id}=hpRows[0];
  if((scope==='ally'&&kind==='self')||b.timing!==2||b.chktgt||b.turn||b.continues?.length||
    b.rate!=null&&b.rate!==100||row.conditions.length||row.tags.length||row.linkedId||!Number.isInteger(row.value)||row.value<=0)
    return unsupported('This HP recovery depends on a trigger, condition or other archive rule that is not modeled.');
  // The Paladin main/sub records share this exact archived HP recovery row.
  // Confirmed in-game: it uses ordinary MAG/Faith healing despite atk_type 1.
  const confirmedPaladinHeal=id==='BUFF_LW_PLD_M_1_S'&&scope==='self'&&kind==='target'&&
    d.type===1&&d.eff_type===10&&d.atk_type===1&&d.selfsel===1&&
    !(d.range_l||d.eff_l||d.ct_type||d.strength?.length||riders)&&
    b.chktiming===1&&b.val1===90&&b.val11===120&&row.value===120;
  if(row.calc===10||row.calc===12&&d.atk_type!==2&&!confirmedPaladinHeal||row.calc===11&&row.value>100)
    return unsupported('This move uses a healing formula that is not modeled.');
  return {target:scope,allowSelf,kind:row.calc===12?'mag':'maxhp',value:row.value,riders,sourceId:id,area:d.eff_l>0,maxTargets:d.selectable_target_num??null};
}
function mapTripleReaperKoCt(record,skills,effects){
  if(record.id!=='SK_VC_LW_THLA_02_PVA')return null;
  const id='BUFF_VC_LW_THLA_02_PVA_S_2',trigger=record.effectIds?.self?.includes(id)&&effects[id]?.data;
  if(!trigger||trigger.type1!==516||trigger.calc1!==30||trigger.val11!==1||trigger.timing!==2||trigger.rate!==200)return null;
  const linked=skills[trigger.id1];
  const row=linked?.data?.strength?.[0];
  const effectId=linked?.effectIds?.target?.[0]??linked?.effectIds?.self?.[0];
  const effect=effects[effectId]?.data;
  if(!row||row.type!==101||row.formula!==40||row.dst!==7||row.calc!==0||row.val1!==2||row.rate1!==200||
    effect?.type1!==4||effect.calc1!==10||effect.val11!==0||effect.conds?.length!==1||effect.conds[0]!==24)return null;
  return {perEnemy:row.rate1/10,maxEnemies:row.val1};
}
// Verified KO-count curve from Triple Reaper, shared by linked self cash-outs.
function mapKoRecovery(record,skills,effects){
  if(!/\b(?:when (?:an? )?enem(?:y|ies) (?:is|are) KO(?:'d|’d|ed)?|when defeating (?:an? )?enemy)\b/i.test(record.description??''))return [];
  return [...new Set(record.effectIds?.self??[])].flatMap(sourceId=>{
    const parent=effects[sourceId], b=parent?.data, fields=sourceEffectFields(parent);
    if(!fields.length||parent.conditions||b.rate!==200||b.timing!==2||b.chktiming!==2||
      b.chktgt||b.continues?.length)return [];
    return fields.flatMap(link=>{
    if(link.type!==516||link.calc!==30||link.value!==1||link.turns||
      !link.linkedId||link.conditions.length||link.tags.length)return [];
    const child=skills[link.linkedId], d=child?.data, ids=[...(child?.effectIds?.target??[]),...(child?.effectIds?.self??[])];
    if(!d||d.type!==1||d.timing!==0||d.eff_type!==10||d.target!==0||d.selfsel!==1||
      d.eff_l||d.ct_spd||d.ct_spd1||d.cost_ap||d.cost_mp||d.barrier||d.move||d.kback||
      d.strength?.length!==1||ids.length!==1||child.conditions)return [];
    const curve=d.strength[0], payload=effects[ids[0]], data=payload?.data, rows=sourceEffectFields(payload), [value]=rows;
    if(curve.type!==101||curve.formula!==40||curve.dst!==7||curve.calc!==0||
      !Number.isInteger(curve.val1)||curve.val1<1||curve.val1>10||!Number.isInteger(curve.rate1)||curve.rate1<1||
      rows.length!==1||data.timing!==2||data.chktiming!==1||data.chktgt||data.turn||data.continues?.length||
      data.rate!=null&&data.rate!==100||payload.conditions||value.value!==0||value.linkedId||value.tags.length||
      value.conditions.length!==1||value.conditions[0]!==24)return [];
    const base={sourceId,linkedId:child.id,maxEnemies:curve.val1,recipient:'caster',timing:'on-resolve'};
    if(value.type===4&&value.calc===10&&curve.rate1*curve.val1<=1000)return [{...base,op:'raise-ct',perEnemy:curve.rate1/10}];
    if([2,3].includes(value.type)&&value.calc===10)return [{...base,op:'restore-resource',pool:value.type===3?'ap':'tp',perEnemy:curve.rate1}];
    if(value.type===1&&((value.calc===11&&curve.rate1*curve.val1<=100)||value.calc===12))
      return [{...base,op:'restore-hp',unit:value.calc===11?'maxhp':'mag',perEnemy:curve.rate1}];
    return [];
    });
  });
}
function archiveMapBarrier(barrier,description,recipient='self',implicitSelf=false){
  const scope=({1:'all',2:'physical',3:'magical'})[barrier?.tar];
  const text=String(description??'').replace(/\b(Phys|Mag)\.\s+Dmg\b/ig,'$1 Dmg');
  const matched=text.split(/&|\.(?=\s|$)/).find(clause=>/\bbarrier\b/i.test(clause)&&
    (recipient==='ally'?/\ball(?:y|ies)\b/i.test(clause):/\b(?:on self|self a)\b/i.test(clause)||
      implicitSelf&&/^\s*bestows (?:a|an) barrier that (?:reduces|negates)\b/i.test(clause)&&!/\ball(?:y|ies)\b/i.test(clause))&&
    !/\b(?:destroy|remov|seal|nullif|chance|when|if|while)\w*\b/i.test(clause));
  if(scope&&matched&&barrier.type===2&&Number.isSafeInteger(barrier.slife)&&barrier.slife>0&&
     Number.isSafeInteger(barrier.elife)&&barrier.elife>=barrier.slife&&
     /(?:until|taking|takes|receive)[^&.;]*?(?:dmg|damage)|(?:certain|fixed|set|amount)[^&.;]*?(?:dmg|damage)|(?:dmg|damage)[^&.;]*?(?:amount|threshold|limit)/i.test(matched)){
    const typed=/\bphys(?:ical)?\s+(?:dmg|damage)\b/i.test(matched)?'physical':
      /\b(?:mag|magic|magical)\s+(?:dmg|damage)\b/i.test(matched)?'magical':'all';
    if(typed===scope)return {op:'grant-barrier',timing:'on-resolve',scope,capacity:barrier.elife};
  }
  if(!scope||!matched||![3,5].includes(barrier.type)||!Number.isInteger(barrier.val)||barrier.val<1||barrier.val>10||
    !Number.isInteger(barrier.scut)||!Number.isInteger(barrier.ecut)||barrier.scut<1||barrier.ecut<barrier.scut||barrier.ecut>100)return null;
  const physical=/\bphys(?:ical)?(?:\s+(?:dmg|damage|barrier))/i.test(matched);
  const magical=/\b(?:mag|magic|magical)(?:\s+(?:dmg|damage|barrier))/i.test(matched);
  if(scope==='all'&&(physical||magical)||scope==='physical'&&!physical||scope==='magical'&&!magical)return null;
  if(barrier.type===5&&Number(matched.match(/\bfor (\d+) turns?\b/i)?.[1])!==barrier.val)return null;
  return {op:'grant-barrier',timing:'on-resolve',scope,reduction:barrier.ecut,...(barrier.type===5?{turns:barrier.val}:{hits:barrier.val})};
}
// Keep shield recipients tied to archive targeting rather than the recipients
// of neighboring buffs. The barrier compiler rejects conditional and spike lanes.
function mapSupportBarrier(d,description){
  const barrier=d.barrier;
  if(!barrier||d.target===0&&(d.selfsel!==1||!(d.eff_type===1||d.eff_type===4&&!d.eff_l&&!d.range_l)))return null;
  const self=d.target===0;
  if(self&&d.eff_type===4&&barrier.type===5&&barrier.val===4&&barrier.tar===2&&
    barrier.scut===25&&barrier.ecut===50&&
    /recovers? .*HP \(S\) and AP when taking 2\+ instances of damage at once \(3 time\(s\)\)/i.test(description??'')&&
    /(?:a physical barrier and Boost .* for 4 turns|for 4 turns, a physical barrier, Boost)/i.test(description??''))
    return {op:'grant-barrier',timing:'on-resolve',recipient:'affected',scope:'physical',reduction:50,turns:4};
  const allied=[2,10].includes(d.target)&&(d.target===2?d.selfsel!==1||/\b(?:excluding|other than) self\b/i.test(description??''):d.selfsel===1)&&
    [1,4,10].includes(d.eff_type)&&(d.range_l>0||d.eff_l>0);
  if(!self&&!allied||!self&&barrier.self!=null&&barrier.self!==1)return null;
  const caster=self||barrier.self===1;
  const implicitSelf=self&&d.eff_type===1&&!d.range_l&&!d.eff_l&&[2,3].includes(barrier.type);
  // An explicit opening, complete-negation barrier can share a prose
  // clause with a later conditional rider without inheriting that gate.
  const independent=implicitSelf&&barrier.type===3&&barrier.tar===1&&barrier.scut===100&&barrier.ecut===100?
    /^(Bestows on self a barrier that completely blocks damage \(\d+ times?\)),/i.exec(description??''):null;
  const isolated=Number(independent?.[1]?.match(/\d+/)?.[0])===barrier.val?independent[1]:description;
  const step=archiveMapBarrier(barrier,isolated,caster?'self':'ally',implicitSelf);
  return step?{...step,recipient:!self&&caster?'caster':'affected'}:null;
}
// Spikes have a separate status and return packet. Only their explicit
// direct mitigation grant is enabled until the return basis is verified.
function mapSupportSpikes(d,description){
  const b=d.barrier, scope=({1:'all',2:'physical',3:'magical'})[b?.tar];
  if(!scope||![9,11].includes(b.type)||!Number.isInteger(b.val)||b.val<1||b.val>10||
    !Number.isInteger(b.ecut)||b.ecut<1||b.ecut>=100||!Number.isInteger(b.eref)||b.eref<1||b.eref>100||
    ![1,4].includes(d.eff_type)||d.selfsel!==1||d.target!==0&&!(d.target===10&&b.self===1)||
    !/bestows(?:(?![.&]).){0,28}spikes/i.test(description??''))return null;
  const match=(description??'').match(/(?:((?:Physical|Magic|Magical)) )?Spikes(?: \((\d+) times?\))?/i);
  const described=match?.[1]?.toLowerCase();
  if(!match||scope!==(described==='physical'?'physical':described?'magical':'all')||
    b.type===9&&Number(match[2])!==b.val||b.type===11&&!new RegExp('for '+b.val+' turns','i').test(description??''))return null;
  return {op:'grant-spikes',timing:'on-resolve',recipient:'caster',scope,reduction:b.ecut,returnRate:b.eref,
    ...(b.type===9?{hits:b.val}:{turns:b.val})};
}
// Poison’s tick potency is separate from its displayed chance to land.
const mapLinkedStatuses={81:'regen',83:'map-ap-auto-restore',84:'poison',85:'blind',86:'sleep',87:'silence',
  88:'paralysis',89:'confusion',90:'charm',95:'haste',96:'slow',97:'stop',98:'stun',99:'immobilize',100:'disable',
  101:'berserk',102:'doom',104:'reraise',105:'protect',106:'shell',110:'float',113:'courage',92:'toad',502:'frostbite',549:'curse'};
function mapPairedStandingStatPlan(condition,ids,d,effects,record){
  if(!Array.isArray(condition)||condition.length!==2||new Set(condition).size!==2||!ids?.length||
    d.type!==1||d.eff_type!==4||d.target!==0||d.selfsel!==1||d.timing!==0||
    d.range_l||d.eff_l||d.move||d.ct_type||d.hp_cost||d.invtag?.length||
    record?.conditions||record?.liveBalance?.confirmedEffects?.length||record?.effectIds?.self?.length||
    !ids.every(id=>record?.effectIds?.target?.includes(id)))return null;
  const gate=condition.map(t=>mapLinkedStatuses[t]);
  if(gate.some(x=>!['courage','regen','protect','shell','map-ap-auto-restore'].includes(x)))return null;
  // Presence-only SkillExc checks on this self command refer to its sole
  // recipient. Both statuses must be ordinary direct grants from the move.
  const statuses=(record.effectIds.target??[]).filter(id=>!ids.includes(id)).flatMap(id=>{
    const entry=effects[id],data=entry?.data;
    if(!data||entry.conditions||data.timing!==2||data.chktgt||data.continues?.length)return [];
    return sourceEffectFields(entry).flatMap(row=>{
      const status=mapOrdinarySurvival(row,data,record.description)??mapSimpleTimedBuffRow(row,data);
      return status?[status.status]:[];
    });
  });
  if(!gate.every(key=>statuses.includes(key)))return null;
  const steps=[];
  const ordinary={155:['hit','Accuracy Rate',1],311:['aar','Area Attack Res',1],314:['def-pen','DEF Piercing Rate',1],
    316:['ap-cost-reduction','AP Consumption Down',1],356:['type-chain-res','Type Chain Res',1],
    527:['physical-dr','Physical Damage Reduction',30],528:['magic-dr','Magic Damage Reduction',30]};
  for(const sourceId of ids){
    const entry=effects[sourceId],data=entry?.data,rows=sourceEffectFields(entry);
    if(!data||entry.conditions||data.timing!==2||data.chktiming||data.chktgt||data.turn||data.continues?.length||
      ![undefined,null,100,200].includes(data.rate)||!rows.length)return null;
    for(const row of rows){
      const label=ordinary[row.type];
      if(!label||label[2]!==row.calc||row.linkedId||row.conditions.length||row.tags.length||
        !Number.isSafeInteger(row.value)||row.value<1||row.value>100)return null;
      steps.push({op:'apply-status-linked',recipient:'caster',timing:'on-resolve',gate,
        sourceId,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,
        effect:{status:'stat',key:label[0],name:label[1],amount:row.value,percent:false,turns:null,probability:100}});
    }
  }
  return steps;
}
function mapStatusLinkedPlan(d,effects,record){
  const plan=[],sources=new Set(),consumed=new Set(),missing=new Set();
  for(const strength of d.strength??[]){
    if(strength.dst!==21||strength.type!==100||strength.formula!==5||strength.calc!==0||strength.rate1!==100)continue;
    const [condition,ids]=(typeof mapStatusLinkedIndex==='undefined'?{}:mapStatusLinkedIndex)[strength.exc]??[];
    // Direct self commands may grant one stat packet under either of two
    // ordinary statuses. Scope this to matched archive packets; don't infer
    // shared conditions for an opposing unit or for linked attacks.
    const paired=mapPairedStandingStatPlan(condition,ids,d,effects,record);
    if(paired){
      plan.push(...paired);
      for(const id of ids)sources.add(id);
      consumed.add(strength);
      continue;
    }
    const gate=mapLinkedStatuses[condition];
    if(!gate||!ids?.length)continue;
    // Apex Defense's untimed child depends on the source Courage grant.
    // Keep its known ordinary parent packets playable without promoting HP
    // Absorption or assuming another grant of Courage can trigger it.
    if(strength.exc==='SKE_LW_ORDR_01_S_2_3'&&gate==='courage'&&d.target===0&&d.selfsel===1&&
      d.eff_type===4&&d.count===2&&ids.length===1&&ids[0]==='BUFF_LW_ORDR_01_S_2_3'&&
      /^Will survive fatal Dmg to self 1 time.*absorption of portion of HP Dmg dealt while Courage is in effect[.]$/i.test(record?.description??'')){
      const id=ids[0],buff=effects[id],b=buff?.data,rows=sourceEffectFields(buff),r=rows[0];
      if(record.effectIds?.target?.includes(id)&&!record.effectIds?.self?.includes(id)&&!buff?.conditions&&
        rows.length===1&&b?.timing===2&&b.rate===200&&!b.turn&&!b.chktgt&&!b.chktiming&&!b.continues?.length&&
        r.type===501&&r.calc===30&&r.value===30&&!r.linkedId&&!r.conditions.length&&!r.tags.length){
        sources.add(id);consumed.add(strength);
        missing.add('Absorb HP 30% while this Courage grant is in effect');
        continue;
      }
    }
    const steps=[];
    let complete=true, apLane=false, courageUnitResLane=false;
    const courageAreaSupport=gate==='courage'&&d.target===10&&d.selfsel===1&&!(d.range_l>0)&&d.eff_l>0&&
      /raises Unit Attack Res & nullifies Remove All Buffs while under Courage/i.test(record?.description??'');
    const omissions=[];
    // Unlike a positive AP discount on the caster, this signed archive
    // lane raises the affected unit's costs only while it remains Charmed.
    const charmCostIncrease=gate==='charm'&&strength.exc==='SKE_LW_LATH_02_S_4'&&
      ids.join('|')==='BUFF_LW_LATH_02_S_4_2|BUFF_LW_LATH_02_S_4_3'&&
      d.type===1&&d.target===12&&d.eff_type===5&&d.timing===0&&!d.eff_l&&
      d.range_s===1&&d.range_l===4&&d.range_h===1&&d.cost_mp===18&&d.count===3&&
      !record?.conditions&&!record?.liveBalance?.confirmedEffects?.length&&
      /^Chance of inflicting Charm on target for 3 turns & additional effect: raises AP Consumption & increases Phys\/Magic Dmg while charmed\.$/i.test(record?.description??'');
    const charmAttackRider=gate==='charm'&&strength.exc==='SKE_LW_THI_S_3_VADM'&&
      d.target===12&&d.eff_type===5&&!d.eff_l&&/on hit while Charmed/i.test(record?.description??'');
    for(const id of ids){
      const effect=effects[id],b=effect?.data,rows=sourceEffectFields(effect);
      if(!b||b.turn||b.chktiming||b.chktgt||b.continues?.length||b.rate!=null&&b.rate!==100&&b.rate!==200||!rows.length){
        complete=false;break;
      }
      // SkillExc confirms the gate; the parent reference confirms the
      // recipient. An enemy status's sibling is never a caster buff.
      const self=record?.effectIds?.self?.includes(id), target=record?.effectIds?.target?.includes(id);
      const bladeLink=gate==='reraise'&&d.target===0&&Boolean(target)&&!self&&b.timing===2&&b.rate===200&&
        ['BUFF_LW_SWD_M_2_2','BUFF_LW_SWD_C_01B_1'].includes(id)&&
        /DEF Piercing Rate.*Debuff Reduction Rate Down.*while Reraise is in effect/i.test(record?.description??'');
      const attritionLink=gate==='protect'&&d.target===0&&Boolean(target)&&!self&&b.timing===2&&
        id==='BUFF_LW_MHA_S_2_S'&&strength.exc==='SKE_LW_MHA_S_2_INIT'&&rows.length===1&&
        /DEF Debuff Res while Protect is in effect/i.test(record?.description??'');
      const apGroup=rows.some(row=>row.type===316)&&['courage','reraise','haste','regen','blind','charm'].includes(gate)&&self!==target&&Boolean(self||target);
      // This untimed pair is driven by the archive Courage predicate, not
      // an ordinary turn timer. Both playable variants share the same child.
      const courageAccuracy=gate==='courage'&&d.target===0&&d.selfsel===1&&target&&!self&&b.timing===2&&
        rows.length===2&&rows.some(row=>row.type===155)&&rows.some(row=>row.type===159)&&
        /raises Accuracy Rate\/Critical Evasion Rate while Courage is in effect/i.test(record?.description??'');
      const couragePhysical=strength.exc==='SKE_FMAM_BRDL_S_2'&&gate==='courage'&&d.target===0&&d.selfsel===1&&target&&!self&&
        b.timing===2&&b.rate===200&&rows.length===1&&
        /(?:raises Phys Dmg while Courage is in effect|Physical Dmg Boost while under Courage)/i.test(record?.description??'')&&
        rows[0].type===517&&rows[0].calc===30&&rows[0].value===20;
      const recipient=bladeLink||apGroup&&(self||d.target===0)||courageAreaSupport&&self&&!target?'caster':'affected';
      for(const row of rows){
        if(charmAttackRider&&target&&!self&&b.timing===2&&b.rate===200&&row.type===509&&row.calc===30&&
          row.value===1&&row.linkedId==='BUFF_LW_THI_S_3_VADM_EN'&&!row.conditions.length&&!row.tags.length){
          omissions.push('Charm spread on the Charmed unit’s hits (30% base chance; 3 turns)');
          continue;
        }
        const attached={...row,turns:1};
        const ctBlock=row.type===534&&row.calc===40&&row.value==null&&!row.linkedId&&!row.conditions.length&&!row.tags.length;
        // Positive archive value reduces cost. Increases use a separate
        // rule and are not promoted by this pass.
        const ap=apGroup&&recipient==='caster'&&row.type===316&&row.calc===1&&
          !row.linkedId&&!row.conditions.length&&!row.tags.length&&Number.isInteger(row.value)&&row.value>0&&row.value<100
          ?{status:'stat',key:'ap-cost-reduction',amount:row.value,percent:false,probability:100,name:'AP Consumption Down'}:
          charmCostIncrease&&recipient==='affected'&&target&&!self&&id==='BUFF_LW_LATH_02_S_4_3'&&
          b.timing===2&&b.rate==null&&rows.length===1&&row.type===316&&row.calc===1&&row.value===-50&&
          !row.linkedId&&!row.conditions.length&&!row.tags.length
            ?{status:'stat',key:'ap-cost-reduction',amount:row.value,percent:false,probability:100,name:'AP Consumption Up'}:null;
        const immune=gate==='courage'&&d.target===0&&Boolean(target)&&!self&&b.timing===2&&
          [88,89].includes(row.type)&&row.calc===40&&row.value==null&&!row.linkedId&&!row.conditions.length&&!row.tags.length&&
          /nullifies Paralysis\/Confusion while Courage is in effect/i.test(record?.description??'');
        const dragoonKin=record?.id==='SK_LW_DRG_M_3_INIT_ALIM'&&id==='BUFF_LW_DRG_M_3_INIT_ALIM_3'&&
          strength.exc==='SKE_LW_DRG_M_3_INIT_ALIM'&&/DEF Piercing Rate\/Critical Hit Rate & significantly raises Reaction Block Rate while under Protect/i.test(record.description);
        const linkedCrit=gate==='protect'&&d.target===0&&Boolean(target)&&!self&&b.timing===2&&
          row.type===158&&row.calc===1&&row.value===25&&!row.linkedId&&!row.conditions.length&&!row.tags.length&&
          (dragoonKin||strength.exc==='SKE_LW_DRG_M_3_S_3'&&
            /Critical Hit Rate & significantly raises Reaction Block Rate while Protect is in effect/i.test(record?.description??''))
          ?{status:'stat',key:'crt',amount:row.value,percent:false,probability:100,name:'Critical Hit Rate'}:null;
        if(bladeLink&&row.type===509&&row.calc===30&&row.value===1&&
          row.linkedId==='BUFF_LW_SWD_M_2_2_EN'&&!row.conditions.length&&!row.tags.length){
          // Full archive: type 363/calc 1, max -30; timing 1 is
          // SkillBefore, chktiming 6 is SkillAfter, not a recipient turn.
          steps.push({op:'apply-status-linked',recipient:'caster',timing:'on-resolve',gate,
            effect:{status:'attack-local-weakening',amount:-30,turns:null,name:'Debuff Reduction Rate Down'},
            sourceId:id,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,linkedId:row.linkedId});
          continue;
        }
        const linkedDefRes=attritionLink&&row.type===203&&row.calc===1&&row.value===50&&
          !row.linkedId&&!row.conditions.length&&!row.tags.length
          ?{status:'stat',key:'def-debuff-res',amount:row.value,percent:false,probability:100,name:'DEF Debuff Res'}:null;
        const survivalStat=courageAccuracy&&[155,159].includes(row.type)&&row.calc===1&&row.value===30&&
          !row.linkedId&&!row.conditions.length&&!row.tags.length
          ?{status:'stat',key:row.type===155?'hit':'crta',name:row.type===155?'Accuracy Rate':'Critical Evasion Rate',
            amount:row.value,percent:false,probability:100}:null;
        const hasteWeakening=gate==='haste'&&d.target===10&&target&&!self&&b.timing===2&&
          strength.exc==='SKE_LW_EC_TIM_A_02B_B'&&id==='BUFF_LW_EC_TIM_A_02B_B_3'&&
          row.type===363&&row.calc===1&&row.value===30&&!row.linkedId&&!row.conditions.length&&!row.tags.length
          ?{status:'stat',key:'debuff-weakening',name:'Debuff Weakening',amount:30,percent:false,probability:100}:null;
        const withCourage=courageAreaSupport&&self&&!target&&b.timing===2&&rows.length===1&&
          !row.linkedId&&!row.conditions.length&&!row.tags.length;
        const courageUnitRes=withCourage&&row.type===310&&row.calc===1&&Number.isInteger(row.value)&&row.value>0&&row.value<=100
          ?{status:'stat',key:'uar',amount:row.value,percent:false,probability:100,name:'Unit Attack Res'}:null;
        if(withCourage&&row.type===563&&row.calc===30&&row.value===9999&&b.rate===200){
          omissions.push('Courage-linked Nullify Remove All Buffs');continue;
        }
        courageUnitResLane||=Boolean(courageUnitRes);
        const stat=courageUnitRes??ap??linkedCrit??linkedDefRes??survivalStat??hasteWeakening??(ctBlock?{status:'ct-up-block'}:
          immune?{status:'linked-ailment-immunity',key:permanentAilments[row.type][0],name:permanentAilments[row.type][1]+' immunity'}:
          apGroup&&[316,350].includes(row.type)?null:mapFinalDamageDebuff(attached,b,true)??mapSimpleTimedBuffRow(attached,b));
        if(!['stat','ct-up-block','linked-ailment-immunity'].includes(stat?.status)){
          if(apGroup&&recipient==='caster'){omissions.push(mapSupportGapLabel(row));continue;}
          complete=false;break;
        }
        apLane||=Boolean(ap);
        steps.push({op:'apply-status-linked',recipient,timing:'on-resolve',
          gate,effect:{...stat,turns:null},sourceId:id,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,
          ...(survivalStat||couragePhysical||courageUnitRes?{requiresNewStatus:true,verifyPriorSurvival:true}:{})});
      }
      if(!complete)break;
    }
    const bladePen=steps.some(step=>step.gate==='reraise'&&step.recipient==='caster'&&step.effect.key==='def-pen'&&
      step.sourceType===314&&step.sourceCalc===1&&step.sourceValue===30&&
      ['BUFF_LW_SWD_M_2_2','BUFF_LW_SWD_C_01B_1'].includes(step.sourceId));
    if(complete&&steps.length&&(!omissions.length||apLane||bladePen||courageUnitResLane||charmAttackRider)){
      const needsOwnStatus=apLane||bladePen||steps.some(step=>['ct-up-block','linked-ailment-immunity'].includes(step.effect.status));
      plan.push(...steps.map(step=>needsOwnStatus?{...step,requiresNewStatus:true}:step));for(const id of ids)sources.add(id);consumed.add(strength);
      for(const reason of omissions)missing.add(reason);
    }
  }
  return {plan,sources,consumed,missing:[...missing]};
}
function mapDamagePoison(record,d,effects,battle,hits,linked){
  if(d.type!==1||d.eff_type!==2||d.timing!==0||battle.unsupported||hits!==1||
    !['instant','pending'].includes(battle.cast)||(d.strength??[]).some(row=>!linked?.consumed.has(row))||d.move||d.kback||d.pierce||
    d.invtag?.length||record.conditions||record.effectIds?.self?.length||
    !/chance of inflicting Poison for 3 turns/i.test(record.description??''))return null;
  const ids=(record.effectIds?.target??[]).filter(id=>!linked?.sources.has(id));
  if(ids.length!==1)return null;
  const buff=effects[ids[0]],b=buff?.data,rows=sourceEffectFields(buff),r=rows[0];
  if(rows.length!==1||b?.timing!==2||b.chktiming!==2||b.chktgt||b.continues?.length||
    !Number.isInteger(b.rate)||b.rate<1||b.rate>100||r.type!==84||r.calc!==21||
    r.turns!==3||!Number.isInteger(r.value)||r.value<1||r.value>100||r.conditions.length||r.tags.length||r.linkedId)return null;
  return {key:'poison',name:'Poison',turns:r.turns,potency:r.value,sourceId:ids[0]};
}
// Only exact on-hit, single-hit status grants with no other archive rider.
function mapAfterHitManualAilment(record,d,effects,battle,hits){
  const ids=record.effectIds?.target??[];
  const buff=ids.length===1?effects[ids[0]]:null, data=buff?.data, rows=sourceEffectFields(buff), [row]=rows;
  if(d.type!==1||d.eff_type!==2||d.timing!==0||
    battle.cast!=='instant'&&!(battle.cast==='pending'&&row?.type===98)||battle.unsupported||
    hits!==1||d.strength?.length||d.move||d.kback||d.pierce||d.range_w||d.selectable_target_num>1||
    d.barrier||d.invtag?.length&&!battle.excludesFloat||record.conditions||record.liveBalance?.confirmedEffects?.length||
    record.effectIds?.self?.length||ids.length!==1)return null;
  if(data?.timing!==2||data.chktgt||data.continues?.length||
    !Number.isInteger(data.rate)||data.rate<1||data.rate>100||
    rows.length!==1||![89,96,98,99,100].includes(row.type)||row.calc!==30||row.conditions.length||row.tags.length||row.linkedId||
    !Number.isInteger(row.turns)||row.turns<1||row.turns>4)return null;
  // At max skill level, standard Slow reduces CT gain by 50%. Its start-check
  // is distinct from the effect's on-hit application timing (timing: 2).
  if(row.type===96?(data.chktiming!==1||data.val11!==50):data.chktiming!==2)return null;
  const [,name]=damageAilments[row.type],key=({89:'confusion',96:'slow',98:'stun',99:'immobilize',100:'disable'})[row.type];
  const described=String(record.description??'').match(/\bchance of inflicting (Confusion|Slow|Stun|Immobilize|Disable) for (\d+) turns?\b/i);
  if(!described||described[1].toLowerCase()!==name.toLowerCase()||Number(described[2])!==row.turns||
    /\badditional effect\b/i.test(record.description))return null;
  return {key,name,turns:row.turns,sourceId:ids[0]};
}
// Ordinary damage actions use the same per-target ailment resolver as
// status actions. Compile only archive signatures with modeled turn behavior.
// Separate the two tracks. A retained track still breaks on a later
// incompatible hit; this only suppresses the target's usual turn-start reset.
function mapChainRetention(record,d,effects,battle){
  if(battle.unsupported||battle.resourceDrain||d.invtag?.length||record.conditions||record.liveBalance?.confirmedEffects?.length)return [];
  return [...new Set(record.effectIds?.target??[])].flatMap(sourceId=>{
    const buff=effects[sourceId],b=buff?.data;
    if(!b||buff.conditions||b.timing!==2||b.chktiming!==2||b.chktgt||b.continues?.length||
      b.rate!==100||!Number.isInteger(b.turn)||b.turn<1||b.turn>3)return [];
    return sourceEffectFields(buff).flatMap(row=>{
      const track=({519:'type',520:'element'})[row.type];
      if(!track||row.calc!==30||row.value||row.linkedId||row.tags.length||row.conditions.length)return [];
      return [{track,turns:b.turn,sourceId,sourceType:row.type,sourceCalc:row.calc}];
    });
  });
}
function mapImpactAilments(record,d,effects,battle,targetCountEffects=[],allowCritical=false,statusLinked=null){
  if(battle.unsupported||battle.resourceDrain||d.invtag?.length||record.conditions||record.liveBalance?.confirmedEffects?.length)return [];
  const chanceCurves=d.strength?.filter(row=>row.dst===8)??[];
  if(chanceCurves.length>1||chanceCurves.length&&!targetCountEffects.some(row=>row.dst===8)||
    d.strength?.some(row=>row.dst===21&&row.exc&&!statusLinked?.consumed.has(row)))return [];
  const rows=[];
  const possible=new Set([84,86,96,97,98,99,100,102,502,549]);
  const seen=new Set(), duplicates=new Set();
  for(const sourceId of new Set(record.effectIds?.target??[])){
    const buff=effects[sourceId],b=buff?.data;
    if(!b||b.timing!==2&&!(allowCritical&&b.timing===4)||b.chktgt||b.continues?.length||buff.conditions||!Number.isInteger(b.rate)||b.rate<1||b.rate>100)continue;
    for(const row of sourceEffectFields(buff)){
      if(!possible.has(row.type)||row.calc!==([84,502].includes(row.type)?21:30)||row.conditions.length||row.tags.length||row.linkedId||
        b.chktiming!==(row.type===97?10:[96,102].includes(row.type)?1:2)||
        row.type===97&&(b.timing!==2||b.turn!==30)||
        row.type===96&&row.value!==50||
        row.type===502&&(b.timing!==2||row.value!==10||![2,3].includes(b.turn))||
        row.type===84&&(!Number.isInteger(row.value)||row.value<1||row.value>100))continue;
      const key=mapLinkedStatuses[row.type], name=damageAilments[row.type]?.[1];
      const turns=row.type===102?row.value:row.turns;
      if(!name||!key||!Number.isInteger(turns)||turns<1||turns>(row.type===97?30:5)||
        (row.type===102&&b.turn!==turns+1))continue;
      if(seen.has(key)){duplicates.add(key);continue;}
      seen.add(key);
      rows.push({key,name,turns,sourceId,sourceType:row.type,sourceCalc:row.calc,...(row.type===97?{clock:'ticks'}:{}),...(b.timing===4?{criticalOnly:true}:{}),...([84,502].includes(row.type)?{potency:row.value}:{})});
    }
  }
  return rows.filter(row=>!duplicates.has(row.key));
}
function mapNeutralMaxHp(d,description,battle){
  return d.eff_type===3&&d.eff_dst===0&&d.atk_base===52&&d.atk_type==null&&d.atk_det===0&&
    d.elem?.length===1&&d.elem[0]===0&&d.crt_hit===-100&&d.timing===0&&battle?.cast==='instant'&&
    !d.eff_l&&!d.combo_num&&!d.strength?.length&&!d.move?.ismov&&!d.kback&&d.target===12&&
    /\bbased on own Max HP\b/i.test(description??'')&&battle.hpDrainPercent===100;
}
function mapResolveCasterResources(record,d,effects,battle){
  const description=record.description??'';
  const fixedLegacy=fixedRecoveryNotHpAbsorb(record.id,d,description);
  if(battle.unsupported||battle.resourceDrain||d.eff_type!==2&&!fixedLegacy||d.timing!==0||
    !['instant','pending'].includes(battle.cast)||record.conditions||
    record.liveBalance?.confirmedEffects?.length&&!fixedLegacy||
    d.strength?.some(row=>row.dst===8||row.dst===21||row.dst===22))return [];
  const out=[];
  for(const pool of ['ap','tp']){
    const text=pool.toUpperCase(), pattern=new RegExp('^(?:also )?(?:recovers?|restores?) (?:the )?(?:own|caster[’\']s|user[’\']s) '+text+'(?: *\\([^)]*\\))?$', 'i');
    // Only a standalone unconditional self-recovery clause. A KO, hit,
    // critical, drain or per-target rider is a different trigger.
    if(!description.split(/&|[.;]/).some(clause=>pattern.test(clause.trim())))continue;
    const rows=[];
    let ambiguous=false;
    for(const id of new Set(record.effectIds?.self??[])){
      const buff=effects[id],b=buff?.data;
      for(const row of sourceEffectFields(buff)){
        if(row.type!==(pool==='ap'?3:2))continue;
        if(b.timing!==2||b.chktiming!==1||b.chktgt||b.turn||b.continues?.length||buff.conditions||
          b.rate!=null&&b.rate!==100||row.conditions.length||row.tags.length||row.linkedId||
          ![10,11].includes(row.calc)||!Number.isInteger(row.value)||row.value<=0||(row.calc===11?row.value>100:row.value>999)){
          ambiguous=true;continue;
        }
        rows.push({op:'restore-resource',pool,amount:row.value,percent:row.calc===11,recipient:'caster',timing:'on-resolve',sourceId:id});
      }
    }
    if(!ambiguous&&rows.length===1)out.push(rows[0]);
  }
  const hpText=/^\s*(?:also )?(?:recovers?|restores?) (?:a set percentage of )?own HP(?: *\([^)]*\)| by \d+%)?\s*$/i;
  if(fixedLegacy||description.split(/&|[.;]/).some(clause=>hpText.test(clause))){
    const rows=[];
    for(const id of new Set(record.effectIds?.self??[])){
      const buff=effects[id],b=buff?.data;
      if(!b||b.timing!==2||b.chktiming!==1||b.chktgt||b.turn||b.continues?.length||
        b.rate!=null&&b.rate!==100||buff.conditions)continue;
      for(const row of sourceEffectFields(buff)){
        if(row.type!==1||row.calc!==11||row.conditions.length||row.tags.length||row.linkedId||
          !Number.isInteger(row.value)||row.value<1||row.value>100)continue;
        rows.push({op:'restore-hp',unit:'maxhp',amount:row.value,recipient:'caster',timing:'on-resolve',sourceId:id,sourceType:1,sourceCalc:11,sourceValue:row.value});
      }
    }
    if(rows.length===1)out.push(rows[0]);
  }
  return out;
}

function mapOrdinarySurvival(row,b,description,oneUse=false){
  if(!b||b.timing!==2||b.chktgt||b.continues?.length||
    row.conditions.length||row.tags.length||row.linkedId||b.turn&&!row.turns)return null;
  const existing=b.rate===200&&!b.chktiming;
  const timed=[undefined,null,100,200].includes(b.rate)&&b.chktiming===1&&
    Number.isInteger(row.turns)&&row.turns>=1&&row.turns<=6;
  if(!existing&&!timed)return null;
  if(row.type===113&&row.calc===30&&row.value==null)
    return {status:'courage',turns:row.turns,probability:100};
  if(row.type===104&&row.calc===11&&Number.isInteger(row.value)&&row.value>0&&row.value<=100&&
    /\breraise\b/i.test(description??'')&&(!row.turns||row.turns<=6))
    return {status:'reraise',rate:row.value,turns:row.turns,probability:100,...(oneUse?{oncePerBattle:true}:{})};
  return null;
}
function mapPreDamageCasterAccuracy(record,d,effects,battle){
  if(battle.unsupported||battle.resourceDrain||d.timing!==0||record.conditions||
    record.liveBalance?.confirmedEffects?.length||d.invtag?.length)return [];
  const prose=record.description??'', split=prose.search(/\bdeals?\b/i);
  if(split<1)return [];
  const setup=prose.slice(0,split).split(/&|\.(?=\s|$)/).filter(clause=>
    /^\s*(?:significantly )?raises? own\b/i.test(clause)&&/\bAccuracy(?: Rate)?\b/i.test(clause)&&
    /\bfor [1-6] turns?\b/i.test(clause)&&!/\b(?:chance|when|while|if|on hit)\b/i.test(clause));
  if(!setup.length)return [];
  return [...new Set(record.effectIds?.self??[])].flatMap(sourceId=>{
    const buff=effects[sourceId],b=buff?.data;
    if(!b||buff.conditions||b.timing!==1||b.chktgt||b.chktiming!==2||
      b.continues?.length||b.rate!=null&&b.rate!==100)return [];
    return sourceEffectFields(buff).flatMap(row=>
      row.type===155&&row.calc===1&&Number.isSafeInteger(row.value)&&row.value>0&&row.value<=100&&
      row.turns&&row.turns<=6&&!row.linkedId&&!row.conditions.length&&!row.tags.length?
      [{status:'stat',key:'hit',name:'Accuracy',amount:row.value,turns:row.turns,
        sourceId,sourceType:row.type,sourceCalc:row.calc}]:[]);
  });
}
// Ordinary caster buffs whose archive timing and prose place them before damage.
// Match an explicit pre-damage clause and the archive timing. Preserve
// separately verified legacy piercing and exclude conditional grants.
const mapOpeningDirectBoosts={517:['physical-boost',/\bbestows? Physical Dmg Boost on self\b/i],
  518:['magic-boost',/\bbestows? Magic Dmg Boost on self\b/i]};
const mapOpeningCasterStats={347:['healing-power',1,/\bHealing Power\b/i],21:['atk',2,/\bATK\b/i],23:['mag',2,/\bMAG\b/i],
  27:['luk',2,/\bLuck\b/i],157:['crit-dmg',1,/\bCritical (?:Dmg|Damage)\b(?! Res)/i],61:['atk-type-1',1,/\bSlash (?:ATK|Attack)\b/i]};
function mapPreDamageCasterStats(record,d,effects,battle){
  if(battle.unsupported||battle.resourceDrain||d.timing!==0||record.conditions||
    record.liveBalance?.confirmedEffects?.length||d.invtag?.length)return [];
  const prose=record.description??'',split=prose.search(/\bdeals?\b/i);
  if(split<1)return [];
  const phases=prose.slice(0,split).split(/&|\.(?=\s|$)/).filter(clause=>
    /^\s*(?:\[Chain \d+\]\s*)?(?:(?:significantly )?raises? own\b|bestows? (?:Physical|Magic) Dmg Boost on self\b)/i.test(clause)&&
    !/\b(?:chance|when|while|if|on hit)\b/i.test(clause));
  if(!phases.length)return [];
  return [...new Set(record.effectIds?.self??[])].flatMap(sourceId=>{
    const buff=effects[sourceId],b=buff?.data;
    if(!b||buff.conditions||b.timing!==1||b.chktgt||b.chktiming!==2||
      b.continues?.length||b.rate!=null&&b.rate!==100&&b.rate!==200)return [];
    return sourceEffectFields(buff).flatMap(row=>{
      const boost=mapOpeningDirectBoosts[row.type];
      if(b.rate===200&&!(boost&&row.calc===30))return [];
      const lane=permanentCombat[row.type],legacy=timedAttackPiercingSources.get(record.id)?.has(sourceId);
      const piercing=!legacy&&lane?.[0].endsWith('-pen')?lane:null;
      const piercingText=piercing?.[2].replace(/Attack Res/g,'(?:(?:Attack|Atk) )?Res').replace(/Damage Reduction/g,'(?:Damage|Dmg) Reduction');
      const spec=boost?[boost[0],30,boost[1]]:piercing?
        [piercing[0],piercing[1],new RegExp('\\b'+piercingText+'\\b','i')]:mapOpeningCasterStats[row.type];
      if(!spec||row.calc!==spec[1]||!Number.isSafeInteger(row.value)||row.value<=0||row.value>100||
        row.linkedId||row.conditions.length||row.tags.length)return [];
      const signal=phases.filter(clause=>spec[2].test(clause));
      if(row.type===157&&row.turns===null&&b.turn==null&&signal.some(clause=>!(/\b(?:for|until)\b/i.test(clause)))){
        // An opening grant with no duration is part of this damage window only.
        return [{status:'stat',key:'crit-dmg',name:'Critical Damage',amount:row.value,percent:false,
          turns:null,damageWindowOnly:true,sourceId,sourceType:row.type,sourceCalc:row.calc}];
      }
      if(!row.turns||row.turns>6||!signal.some(clause=>new RegExp('\\bfor '+row.turns+' turns?\\b','i').test(clause)))return [];
      const compiled=mapSimpleTimedBuffRow(row,b);
      if(compiled?.status!=='stat'||compiled.key!==spec[0])return [];
      return [{...compiled,sourceId,sourceType:row.type,sourceCalc:row.calc}];
    });
  });
}
function mapDamageCasterGrants(record,d,effects,battle){
  if(battle.unsupported||battle.resourceDrain||d.timing!==0||record.conditions||
    record.liveBalance?.confirmedEffects?.length||d.invtag?.length)return [];
  const description=record.description??'';
  const damageAt=description.search(/\bdeals?\b/i);
  const text=damageAt<0?'':description.slice(damageAt);
  const phases=text.split(/&|\.(?=\s|$)/).filter(clause=>
    !/\b(?:upon|on a hit|on hit|when|while|if|additional effect|chance|critical|removed after|until)\b/i.test(clause));
  const safeCourage=phases.some(clause=>/\b(?:bestows? .*\bCourage\b|will survive fatal Dmg to self)\b/i.test(clause)&&!/\b(?:targets?|enemies|allies)\b[^,]*\bCourage\b/i.test(clause));
  const safeReraise=phases.some(clause=>/\bbestows? .*\bReraise\b.*\bon self\b/i.test(clause));
  const signal={
     spd:/\b(?:AGI|Agility)\b/i,atk:/\bATK\b/i,mag:/\bMAG\b/i,def:/\bDEF\b(?! Piercing)/i,
     mnd:/\bSPR\b(?! Piercing)/i,uar:/\bUnit Attack Res\b(?! Piercing)/i,aar:/\bArea Attack Res\b(?! Piercing)/i,
     hit:/\bAccuracy\b/i,avd:/(?<!Critical )\bEvasion\b/i,
     range:/\bRange\b/i,crt:/\bCritical Hit Rate\b/i,crta:/\bCritical Evasion Rate\b/i,'crit-dmg':/\bCritical (?:Dmg|Damage)\b(?! Res)/i,
     'physical-boost':/\bPhys(?:ical)? Dmg\b(?! Reduction)/i,'magic-boost':/\bMagic Dmg\b(?! Reduction)/i,
     'def-pen':/\bDEF Piercing Rate\b/i,'spr-pen':/\bSPR Piercing Rate\b/i,
     'slash-pen':/\bSlash Attack Res Piercing Rate\b/i,'pierce-pen':/\bPierce Attack Res Piercing Rate\b/i,
     'unit-pen':/\bUnit Attack Res Piercing Rate\b/i,'area-pen':/\bArea Attack Res Piercing Rate\b/i,'physical-dr':/\bPhys(?:ical)? Dmg Reduction\b(?! Piercing| for Wider)/i,
     'magic-dr':/\bMagic Dmg Reduction\b(?! Piercing| for Wider)/i
  };
  const out=[];
  for(const id of new Set(record.effectIds?.self??[])){
    const buff=effects[id],b=buff?.data;
    if(!b||b.timing!==2||b.chktgt||b.continues?.length||buff.conditions||![null,undefined,100,200].includes(b.rate))continue;
    for(const row of sourceEffectFields(buff)){
      const survival=(safeCourage&&row.type===113||safeReraise&&row.type===104)?mapOrdinarySurvival(row,b,description,d.count===1):null;
      const stat=[1,2].includes(b.chktiming)&&row.turns&&row.turns<=6&&
        (b.rate!==200&&row.value>0||row.type===522)?mapSimpleTimedBuffRow(row,b):null;
      const protection=stat?.status==='nullifyGuaranteed'&&phases.some(clause=>
        /\bnullifies Guaranteed Hit against self\b/i.test(clause));
      const accepted=stat?.status==='stat'&&signal[stat.key]&&phases.some(clause=>
        /^\s*(?:also )?(?:significantly )?raises?\s/i.test(clause)&&
        !/\b(?:targets?|all(?:y|ies)|enemies|enemy|behind)\b/i.test(clause)&&
        (!/\bCritical\b/i.test(clause)||['crt','crta','crit-dmg'].includes(stat.key))&&signal[stat.key].test(clause));
      const stance=stat&&['haste','protect','shell','regen'].includes(stat.status)&&phases.some(clause=>{
        if(!/^\s*(?:for \d+ turns?,? )?(?:also )?bestows?\b/i.test(clause))return false;
        const keyword=stat.status==='haste'?/\bHaste\b/i:stat.status==='protect'?/\bProtect\b/i:stat.status==='regen'?/\bRegen\b/i:/\bShell\b/i;
        return keyword.test(clause)&&!/\b(?:target|all(?:y|ies)|enemies|enemy)\b/i.test(clause);
      });
      const lowersCost=stat?.key==='ap-cost-reduction'&&b.chktiming===2&&phases.some(clause=>
        /^\s*(?:also )?lowers? own AP Consumption for \d+ turns?\s*$/i.test(clause));
      const maxHp=!battle.hpDrainPercent&&phases.some(clause=>/\braises? (?:own )?[^.;]{0,75}\bMax HP\b/i.test(clause)&&
        !/\b(?:target|all(?:y|ies)|enemy|enemies)\b/i.test(clause))?mapMatchedMaxHp(row,b,text):null;
      const effect=mapChargeDispelGuard(row,b,description)??survival??maxHp??(accepted||stance||protection||lowersCost?stat:null);
      if(effect)out.push({op:'apply-timed',recipient:'caster',timing:'on-resolve',sourceId:id,
        sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,effect});
    }
  }
  return out;
}
function mapDirectRearCritical(record,d,effects,battle,hits){
  if(battle.unsupported||battle.cast!=='instant'||d.eff_type!==2||d.atk_det!==1||d.eff_l||hits!==1||d.strength?.length||d.barrier||d.move||d.kback||d.invtag?.length||record.conditions||
    !/when attacking from behind: lowers Slash Res(?:\/DEF)? before dealing Dmg & Guaranteed Critical Hit\.$/i.test(record.description??''))return null;
  const self=record.effectIds?.self??[],target=record.effectIds?.target??[];
  if(self.length!==1||target.length!==1)return null;
  const sameGate=row=>row.conditions.length===1&&row.conditions[0]===19&&!row.tags.length&&!row.linkedId;
  const flags=sourceEffectFields(effects[self[0]]);
  if(flags.length!==2||flags.map(row=>row.type).sort().join(',')!=='116,117'||!flags.every(row=>sameGate(row)&&row.timing===1&&row.calc===30))return null;
  const rows=sourceEffectFields(effects[target[0]]);
  if(!rows.length||rows.length>2||!rows.every(row=>sameGate(row)&&row.timing===1&&row.turns===1&&
    (row.type===61&&row.calc===3||row.type===22&&row.calc===1)&&Number.isInteger(row.value)&&row.value<0))return null;
  return rows.map(row=>({status:'stat',key:row.type===61?'asl':'def',amount:row.value,turns:row.turns,
    name:row.type===61?'Slash Res':'DEF',probability:100}));
}
// This archive form changes the AP pool along a straight Pierce ray. The
// linked records for a generic AP hit still have to be compiled independently.
function mapPiercingPhysicalApDamage(d,description){
  return d.eff_type===2&&d.eff_dst===2&&d.target===12&&d.atk_base===1&&d.atk_type===1&&d.atk_det===2&&
    d.atk_formula===0&&[d.atk_formula_t1,d.atk_formula_t2,d.atk_formula_t3].every(Number.isFinite)&&d.atk_formula_t4==null&&
    d.elem_pri===1&&!d.elem?.length&&d.timing===0&&(d.ct_spd1??d.ct_spd??0)===0&&
    [0,1].includes(d.range_s)&&d.line===1&&d.pierce===1&&Number.isInteger(d.range_l)&&d.range_l>0&&
    Number.isInteger(d.range_h)&&!d.range_w&&!d.eff_l&&!d.selfsel&&!(d.selectable_target_num>1)&&
    !d.combo_num&&!d.move?.ismov&&!d.kback&&!d.barrier&&!d.bbrk&&!d.invtag?.length&&!d.strength?.length&&
    /^Reduces target.s AP & Piercing\.?$/i.test(description??'');
}
function mapPhysicalApDamage(record,d,battle){
  const absorbs=d.eff_type===3, prose=record.description??'';
  if(!record.conditions&&battle?.cast==='instant'&&mapPiercingPhysicalApDamage(d,prose))return true;
  return [2,3].includes(d.eff_type)&&d.eff_dst===2&&d.atk_base===1&&d.atk_type===1&&d.atk_det===1&&
    d.atk_formula===1&&Number.isFinite(d.atk_formula_t1)&&d.elem?.length===1&&d.elem[0]===0&&
    d.timing===0&&battle?.cast==='instant'&&!d.eff_l&&!d.combo_num&&!d.move?.ismov&&!d.kback&&
    !d.barrier&&!d.invtag?.length&&d.target===12&&!record.conditions&&
    /^Reduces target.s AP/i.test(prose)&&
    (absorbs?/absorbs portion of Dmg dealt/i.test(prose):!d.strength?.length);
}
// Same physical resource operator as AP Break, sent to the TP pool.
// The only linked payload is a separate deterministic current-CT reduction.
function mapPhysicalTpBreak(record,d,battle){
  return d.type===1&&d.eff_type===2&&d.eff_dst===1&&d.target===12&&d.atk_base===1&&d.atk_type===1&&d.atk_det===1&&
    d.atk_formula===1&&Number.isFinite(d.atk_formula_t1)&&d.elem?.length===1&&d.elem[0]===0&&d.timing===0&&
    battle?.cast==='instant'&&!d.eff_l&&!d.combo_num&&!d.move&&!d.kback&&!d.barrier&&!d.invtag?.length&&!d.strength?.length&&
    !d.line&&!d.pierce&&!d.selectable_target_num&&!record.conditions&&!record.effectIds?.self?.length&&
    record.effectIds?.target?.length===1&&/^Reduces target.s TP & lowers CT \(M\)\.$/i.test(record.description??'');
}
// Non-elemental, target-locked magical TP absorption. Match the complete
// archive shape, not the English name or the TP destination alone.
function mapMagicalTpDrain(record,d,battle){
  return d.type===1&&d.eff_type===3&&d.eff_dst===1&&d.atk_base===3&&d.atk_type===2&&d.atk_det===5&&
    d.atk_formula===0&&[d.atk_formula_t1,d.atk_formula_t2,d.atk_formula_t3].every(Number.isFinite)&&d.atk_formula_t4==null&&
    d.elem?.length===1&&d.elem[0]===0&&!d.elem_pri&&d.timing===0&&battle?.cast==='pending'&&d.ct_type===1&&d.ct_lock===1&&
    [0,1].includes(d.range_s)&&Number.isInteger(d.range_l)&&d.range_l>0&&Number.isInteger(d.range_h)&&d.range_h>=0&&
    !d.eff_l&&!d.combo_num&&!d.strength?.length&&!d.move?.ismov&&!d.kback&&!d.hp_cost&&!d.barrier&&!d.bbrk&&
    !d.line&&!d.pierce&&!d.range_w&&!d.selfsel&&!(d.selectable_target_num>1)&&!d.invtag?.length&&!d.cost_mp&&
    d.target===12&&/^Absorbs target.s TP\.$/i.test(record.description??'')&&
    !record.effectIds?.target?.length&&!record.effectIds?.self?.length&&!record.conditions;
}
function mapNeutralMaxAp(record,d,battle){
  return d.eff_type===3&&d.eff_dst===2&&d.atk_base===60&&d.atk_type==null&&d.atk_det==null&&
    d.elem?.length===1&&d.elem[0]===0&&d.crt_hit===-100&&d.timing===0&&battle?.cast==='instant'&&
    !d.eff_l&&!d.combo_num&&!d.strength?.length&&!d.move?.ismov&&!d.kback&&!d.hp_cost&&!d.barrier&&
    d.target===12&&/^Absorbs target.s AP\.$/i.test(record.description??'')&&
    !record.effectIds?.target?.length&&!record.effectIds?.self?.length&&!record.conditions;
}
function mapNeutralMaxTp(record,d,battle){
  return d.eff_type===3&&d.eff_dst===1&&d.atk_base===56&&d.atk_type==null&&[undefined,0].includes(d.atk_det)&&
    d.elem?.length===1&&d.elem[0]===0&&d.timing===0&&battle?.cast==='instant'&&
    !d.eff_l&&!d.combo_num&&!d.strength?.length&&!d.move?.ismov&&!d.kback&&!d.hp_cost&&!d.barrier&&
    !d.cost_mp&&d.target===12&&/^Absorbs target.s TP\.$/i.test(record.description??'')&&
    !record.effectIds?.target?.length&&!record.effectIds?.self?.length&&!record.conditions;
}
// Deterministic stat rows with verified live consumers. A lane's compiled
// store is shared by support buffs, pre-hit riders, and after-hit riders.
const mapDamageDefenseStatTypes={366:['crit-dmg-res',1],50:['all-element-res',3],356:['type-chain-res',1],357:['element-chain-res',1],22:['def',1],24:['mnd',1],310:['uar',1],311:['aar',1],
  ...Object.fromEntries(Object.entries(permanentResistanceFields).map(([type,key])=>[type,[key,3]]))};
const mapAfterHitStatDebuffTypes={...mapDamageDefenseStatTypes,
  21:['atk',2],23:['mag',2],25:['dex',2],26:['spd',2],27:['luk',2],
  155:['hit',1],156:['avd',1],192:['brv',1],193:['fai',1],157:['crit-dmg',1],158:['crt',1],159:['crta',1],152:['range',1],
  ...Object.fromEntries(Object.entries(permanentCombat).filter(([,a])=>a[0].endsWith('-pen')).map(([type,a])=>[type,[a[0],a[1]]])),
  347:['healing-power',1],356:['type-chain-res',1],357:['element-chain-res',1],28:['mov',1],29:['jmp',1]};
// These are outgoing/incoming final-damage debuffs, not stat resistance or DR.
function mapFinalDamageDebuff(row,b,statusLinked=false){
  const spec=({536:['physical-damage-down','Physical Dmg Down',-1,2],
    537:['magic-damage-down','Magic Dmg Down',-1,2],
    565:['physical-taken-up','Physical Dmg Taken Up',1,1],
    566:['magic-taken-up','Magic Dmg Taken Up',1,1]})[row.type];
  if(!spec||row.calc!==30||row.conditions.length||row.tags.length||row.linkedId||
    !Number.isInteger(row.value)||row.value<1||row.value>100||!Number.isInteger(row.turns)||row.turns<1||
    b.rate!==200||b.chktgt||b.continues?.length||
    (statusLinked?Boolean(b.chktiming)||b.timing!==2:
      b.chktiming!==spec[3]||!(spec[2]<0?b.timing===2:[1,2].includes(b.timing))))return null;
  return {status:'stat',key:spec[0],name:spec[1],amount:row.value*spec[2],archiveAmount:row.value,
    percent:false,turns:row.turns,probability:100};
}
function mapTimedDamageDebuffs(record,effects,timing){
  if(record.conditions||record.liveBalance?.confirmedEffects?.length)return [];
  const lanes=timing===1?mapDamageDefenseStatTypes:mapAfterHitStatDebuffTypes;
  const out=[];
  for(const sourceId of new Set(record.effectIds?.target??[])){
    const buff=effects[sourceId],b=buff?.data;
    if(!b||b.timing!==timing||!(timing===1?[1]:[1,2]).includes(b.chktiming)||b.chktgt||b.continues?.length||buff.conditions||
      ![undefined,null,100,200].includes(b.rate))continue;
    for(const row of sourceEffectFields(buff)){
      if([1,2].includes(timing)&&row.type===363&&row.calc===1&&b.chktiming===1&&b.rate!==200&&
        Number.isInteger(row.value)&&row.value<0&&row.value>=-100&&
        Number.isInteger(row.turns)&&row.turns>=1&&row.turns<=4&&
        !row.conditions.length&&!row.tags.length&&!row.linkedId){
        out.push({status:'stat',key:'debuff-weakening',name:'Debuff Weakening Down',amount:row.value,percent:false,
          turns:row.turns,probability:100,sourceId,sourceType:row.type,sourceCalc:row.calc});
        continue;
      }
      // The cap reduction uses its own live HP transaction, but still
      // participates in ordinary post-hit stat-debuff resistance and cleanse.
      if(timing===2&&row.type===1&&row.calc===2&&b.chktiming===1&&
        Number.isInteger(row.value)&&row.value<0&&row.value>-100&&
        Number.isInteger(row.turns)&&row.turns>=1&&row.turns<=4&&
        !row.conditions.length&&!row.tags.length&&!row.linkedId){
        out.push({status:'stat',key:'max-hp',name:'Max HP Down',amount:row.value,percent:true,
          turns:row.turns,probability:100,sourceId,sourceType:row.type,sourceCalc:row.calc});
        continue;
      }
      const finalDebuff=mapFinalDamageDebuff(row,b);
      if(finalDebuff){
        out.push({...finalDebuff,sourceId,sourceType:row.type,sourceCalc:row.calc});
        continue;
      }
      if(timing===1&&b.rate===200)continue;
      const spec=timing===2&&row.calc===1&&permanentAttackModifiers[row.type]?
        [permanentAttackModifiers[row.type][0],1]:lanes[row.type];
      if(!spec||row.calc!==spec[1]||!Number.isInteger(row.value)||row.value>=0||row.value<-100)continue;
      // Resistance source and attack-type source share archive type numbers.
      // The calculation tag above is authoritative; keep the resistance lane.
      const compiled=mapSimpleTimedBuffRow(row,timing===4?{...b,timing:2}:b);
      if(!compiled||compiled.turns>4)continue;
      const resistance=row.calc===3?permanentResistanceFields[row.type]:null;
      out.push({...compiled,key:spec[0],...(resistance?{name:(permanentResLabels[resistance]??compiled.name)+' Down'}:{}),
        sourceId,sourceType:row.type,sourceCalc:row.calc,...(timing===4?{criticalOnly:true}:{})});
    }
  }
  return out;
}
function mapPostHitStatDebuffs(record,d,effects,battle){
  return battle.unsupported||battle.resourceDrain||d.invtag?.length?[]:mapTimedDamageDebuffs(record,effects,2);
}
// Compile the linked command, rather than borrowing parameters from the parent.
function mapFollowUpCommand(child, effects) {
  const d=child?.data, weights=[d?.atk_formula_t1,d?.atk_formula_t2,d?.atk_formula_t3];
  if(!d||d.type!==1||d.timing!==0||d.eff_type!==2||d.eff_dst||d.target!==12||
    !(d.elem?.length===1&&d.elem[0]===0)||![1,2].includes(d.atk_type)||
    ![0,1,2,3,4,5].includes(d.atk_det)||![1,3].includes(d.atk_base)||
    d.cost_ap||d.cost_mp||d.eff_l||d.combo_num||d.ct_spd||d.ct_spd1||d.bbrk||d.barrier||
    d.strength?.length||d.move||d.kback||d.hp_cost||d.pierce||d.selectable_target_num>1||
    d.atk_formula!==0||d.atk_formula_t4!=null||!weights.every(Number.isFinite)||child.conditions||
    !(abilityDamageModifier(d)>0))return null;
  const preHitElementDebuffs=mapTimedDamageDebuffs(child,effects,1),down={};
  for(const id of child.effectIds?.target??[]){
    const fields=sourceEffectFields(effects[id]);
    if(!fields.length||!fields.every(row=>row.type===310&&row.calc===1&&preHitElementDebuffs.some(compiled=>
      compiled.sourceId===id&&compiled.sourceType===row.type&&compiled.amount===row.value)))return null;
    for(const row of fields)down.uarDown=Math.max(down.uarDown??0,-row.value);
  }
  const selfPiercing={};let drain=0;
  for(const id of child.effectIds?.self??[]){
    const effect=effects[id], b=effect?.data,fields=sourceEffectFields(effect);
    if(!fields.length||b.timing!==1||b.chktiming!==2||b.chktgt||b.turn||b.continues?.length||effect.conditions||
      ![null,undefined,100,200].includes(b.rate))return null;
    for(const row of fields){
      if(row.conditions.length||row.tags.length||row.linkedId||!Number.isInteger(row.value)||row.value<=0||row.value>100)return null;
      if(row.type===368&&row.calc===1&&!selfPiercing['unit-pen'])selfPiercing['unit-pen']=row.value;
      else if(row.type===501&&row.calc===30&&!drain)drain=row.value;
      else return null;
    }
  }
  return {id:child.id,name:/^(?:SK|BUFF)_/.test(child.name??'')?'Follow-up':child.name||'Follow-up',
    mode:d.atk_type===1?'physical':'magical',attackType:0,element:0,size:'unit',hits:1,
    modifier:abilityDamageModifier(d),baseStat:d.atk_base===1?'atk':'mag',weights,formulaKnown:true,down,selfPiercing,
    battle:{kind:'damage',ap:0,tp:0,cast:'instant',targetSide:'enemy',ignoresChains:true,ignoresAttackTypeBonus:true,
      ...(preHitElementDebuffs.length?{preHitElementDebuffs}:{}),...(drain?{hpDrainPercent:drain}:{})}};
}
function mapFollowUpStep(row,b,skills,effects,description){
  if(row.calc!==30||!row.linkedId||row.conditions.length||row.tags.length||
    b.rate!==200||b.timing!==2||b.chktiming!==2||b.chktgt||b.continues?.length)return null;
  const child=skills[row.linkedId];
  if(row.type===512&&row.value==null&&row.turns>0&&
    /additional Dmg effect when using an attack ability/i.test(description)&&/does not affect chains/i.test(description)){
    const command=mapFollowUpCommand(child,effects);
    if(command)return {op:'grant-follow-up',lane:'personal',turns:row.turns,command};
  }
  const d=child?.data, ids=child?.effectIds?.target??[];
  if(row.type!==516||row.value!==1||row.turns||
    !/triggers a follow-up .+ when allies excluding self within area around self/i.test(description)||
    !/\(1 time\)/i.test(description)||!d||d.type!==1||d.timing!==0||d.eff_type!==4||
    d.target!==2||d.eff_s!==1||d.range_l||d.cost_ap||d.cost_mp||d.strength?.length||d.barrier||
    child.conditions||child.effectIds?.self?.length||ids.length!==1||
    !Number.isInteger(d.eff_l)||d.eff_l<1||!Number.isInteger(d.eff_h)||d.eff_h<0)return null;
  const payload=effects[ids[0]],p=payload?.data,fields=sourceEffectFields(payload),grant=fields[0];
  if(fields.length!==1||p.rate!==200||p.timing!==2||p.chktiming!==2||p.chktgt||p.continues?.length||payload.conditions||
    grant.type!==552||grant.calc!==30||grant.value!==1||!grant.turns||grant.conditions.length||grant.tags.length)return null;
  const command=mapFollowUpCommand(skills[grant.linkedId],effects);
  return command?{op:'grant-follow-up',lane:'ally',turns:grant.turns,area:{shape:1,radius:d.eff_l,height:d.eff_h},command}:null;
}
// Own CT is a fixed amount on the 0–1000 archive gauge, not a
// percentage of current CT and not a separate grant for each target.
function mapOnHitCasterCt(record,d,effects,battle){
  if(battle.unsupported||battle.cast!=='instant'||d.timing!==0||d.eff_dst||d.strength?.length||
    d.invtag?.length||record.conditions||record.liveBalance?.confirmedEffects?.length||
    !/\braises? (?:own|user.s|caster.s) CT\b/i.test(record.description??'')||
    /\b(?:CT[^.;]{0,40}on (?:a )?critical|upon Critical Hit|if (?:an |the )?enemy (?:is )?KO)/i.test(record.description??''))return null;
  const lanes=[];
  for(const sourceId of new Set(record.effectIds?.self??[])){
    const buff=effects[sourceId],b=buff?.data;
    for(const row of sourceEffectFields(buff)){
      if(row.type!==4)continue;
      if(!b||b.timing!==2||b.chktiming!==1||b.chktgt||b.turn||b.continues?.length||
        b.rate!=null&&b.rate!==100||buff.conditions||row.conditions.length||row.tags.length||row.linkedId||
        row.calc!==10||!Number.isInteger(row.value)||row.value<=0||row.value>1000)return null;
      lanes.push({op:'raise-ct',recipient:'caster',timing:'on-resolve',amount:row.value/10,sourceId});
    }
  }
  return lanes.length===1?lanes[0]:null;
}
// Archive calc 22 reduces the recipient's current CT by max-rank percent.
function mapPreHitElementDebuffs(record,effects){
  return mapTimedDamageDebuffs(record,effects,1);
}
function mapActionLocalDefenseBreaks(record,effects,battle){
  if(battle.unsupported||battle.resourceDrain||record.conditions||record.liveBalance?.confirmedEffects?.length)return [];
  const text=record.description??'',split=text.search(/\bthen deals?\b/i);
  if(split<1)return [];
  const opening=text.slice(0,split);
  if(/\b(?:if|when|chance|on hit|for \d+ turns?)\b/i.test(opening))return [];
  return [...new Set(record.effectIds?.target??[])].flatMap(sourceId=>{
    const buff=effects[sourceId],b=buff?.data;
    if(!b||buff.conditions||b.timing!==1||b.chktiming!==6||b.chktgt||b.turn||
      ![undefined,null,100].includes(b.rate)||b.continues?.length)return [];
    return sourceEffectFields(buff).flatMap(row=>{
      const lane={22:['defDown','DEF'],24:['sprDown','SPR']}[row.type];
      if(!lane||row.calc!==1||row.linkedId||row.conditions.length||row.tags.length||
        !Number.isInteger(row.value)||row.value>=0||row.value< -100||
        !new RegExp("\\blowers? (?:the )?targets?['’]s? "+lane[1]+"\\b",'i').test(opening))return [];
      return [{sourceId,sourceType:row.type,sourceCalc:row.calc,amount:-row.value,key:lane[0]}];
    });
  });
}
// Exact archived diagonal, target-centered physical Spike destruction with
// the existing ordinary HP-absorption path. Other footprints stay held.
function mapDiagonalDrainSpikeBreak(record,d,battle){
  const opening=(record.description??'').split(/\b(?:then )?deals?\b/i);
  if(d.csbrk!==2||d.type!==1||d.eff_type!==3||d.eff_dst||d.timing!==0||d.atk_type!==1||
    d.target!==12||d.range_s!==1||d.range_w||d.eff_s!==5||d.eff_l!==1||
    !Number.isInteger(d.eff_h)||d.eff_h<0||d.eff_z||d.line||d.pierce||d.kback||d.move?.ismov||
    d.selfsel||d.selectable_target_num>1||d.combo_num>1||d.invtag?.length||
    battle.kind!=='damage'||battle.cast!=='instant'||battle.unsupported||battle.resourceDrain||
    battle.directionalLine||battle.casterArea||battle.casterAttackArea||
    record.conditions||record.liveBalance?.confirmedEffects?.length||opening.length<2||
    !/^destroys physical spikes (?:of|from|on) targets within range\b/i.test(opening[0].trim())||
    !/\babsorbs? (?:an? )?(?:portion of )?(?:Dmg|damage) dealt\b/i.test(record.description??'')||
    !Number.isInteger(battle.hpDrainPercent)||battle.hpDrainPercent<=0||
    battle.hpDrainPercent!==directHpAbsorbPercent(d,record.description))return null;
  return 'physical';
}
// Target-centered diamond packets with an explicit archived magic Spike
// destruction before damage. Damage category does not decide the Spike lane.
function mapDiamondMagicSpikeBreak(record,d,battle){
  const opening=(record.description??'').split(/\b(?:then )?deals?\b/i);
  const isSerial=/^sequential use\s*1\s*:/i.test(opening[0].trim());
  const seq=mapSequenceIndex.active[record.id];
  // Do not infer the order of a linked action from its damage category or
  // from a generic "Sequence" label. The primary description and the exact
  // proved serial dispatch both have to agree.
  const verifiedSerial=isSerial&&d.combo_num===2&&seq?.length===1&&seq[0].kind==='sequence'&&
    seq[0].verifiedSerialDispatchRef&&d.strength?.length===1&&d.strength[0].type===103&&
    Object.keys(d.strength[0]).length===2&&d.strength[0].exc===seq[0].verifiedSerialDispatchRef&&
    mapSequenceForAction(record.id)?.every(step=>step.executable&&!step.plan?.unmodeled?.length);
  if(d.csbrk!==3||d.type!==1||d.eff_type!==2||d.timing!==0||d.target!==12||
    d.range_s!==1||d.eff_s!==1||![1,2].includes(d.eff_l)||!Number.isInteger(d.eff_h)||d.eff_h<0||
    d.eff_dst||d.range_w||d.eff_z||d.line||d.pierce||d.kback||d.move?.ismov||d.selfsel||
    d.selectable_target_num>1||(isSerial||d.combo_num>1)&&!verifiedSerial||d.invtag?.length||
    battle.kind!=='damage'||battle.cast!=='instant'||battle.unsupported||battle.resourceDrain||
    battle.directionalLine||battle.casterArea||battle.casterAttackArea||battle.sequenceActions?.length||
    record.conditions||opening.length<2||
    !/\bdestroys? (?:barriers and )?magic(?:al)? spikes?\b/i.test(opening[0]))return null;
  return 'magical';
}
function mapProofForDamageRiders(record,d,effects,battle,grants,targetCountEffects=[],damageState,statusLinked=null){
  const countStrength=d.strength??[];
  const verifiedStatusLink=step=>!step.requiresNewStatus||battle.impactAilments?.some(ailment=>ailment.key===step.gate);
  const provedStrength=countStrength.every(row=>{
    if(row.type===103&&Object.keys(row).length===2&&row.exc===mapSequenceIndex.active[record.id]?.[0]?.verifiedSerialDispatchRef)
      return mapSequenceForAction(record.id)?.every(step=>step.executable&&!step.plan?.unmodeled?.length)===true;
    if(row.type===99&&row.formula===50&&row.dst===9&&row.calc===1&&Object.keys(row).length===5)
      return d.eff_type===3&&!d.eff_dst&&Number.isInteger(row.rate1)&&row.rate1<0&&row.rate1>-100&&
        battle.hpDrainPercent===100+row.rate1;
    if(statusLinked?.consumed.has(row))return battle.postHitStatusLinked?.length&&battle.postHitStatusLinked.every(verifiedStatusLink);
    if([51,71].includes(row.type)&&row.dst===0&&row.formula===0&&row.calc===0)
      return damageState?.rules.some(rule=>rule.key===(row.type===51?'hitsTaken':'enemyHitsTaken')&&rule.max===row.val1&&rule.value===row.rate1)&&!damageState.unresolved.length;
    if(row.type===78&&row.dst===8)return targetCountEffects.some(step=>step.input==='debuffs'&&step.conditionRef===row.exc&&
      battle.impactAilments?.some(ailment=>ailment.sourceId===step.id));
    if(verifiedMapHitListRamp(record,row))
      return battle.casterAttackArea===true&&battle.affectedSide==='enemy'&&
        damageState?.rules.some(rule=>rule.key==='targets'&&rule.op==='beyond'&&
          rule.start===row.val1-1&&rule.max===row.val2&&rule.value===row.rate1)&&!damageState.unresolved.length;
    if((battle.affectedSide??battle.targetSide)!=='enemy'||row.type!==75||row.calc!==0)return false;
    if(row.dst===0)return damageState?.rules.some(rule=>rule.key==='targets'&&rule.curve?.formula===row.formula&&
      rule.curve?.breakpoint===row.val1&&rule.curve?.rate===row.rate1)&&!damageState.unresolved.length;
    if(row.dst===7)return targetCountEffects.some(step=>step.dst===7&&
      (step.lane&&battle.preHitElementDebuffs?.some(r=>r.sourceId===step.id)||
        step.label==='Healing Power'&&battle.postHitPowerDebuffs?.some(r=>r.sourceId===step.id)));
    return false;
  });
  if(battle.unsupported||battle.resourceDrain||(d.barrier&&!battle.postHitBarrier)||d.kback&&!(battle.targetMotion&&(battle.selectedTileSplash||battle.casterAttackArea&&battle.targetMotion.kind==='push'&&countStrength.some(row=>verifiedMapHitListRamp(record,row))))||d.move?.ismov&&!battle.approachAttack&&!battle.landingSupport?.approachTile||!provedStrength||
    d.invtag?.length||record.conditions||record.liveBalance?.confirmedEffects?.length)return false;
  const rows=[...(battle.preHitElementDebuffs??[]),...(battle.postHitPowerDebuffs??[])];
  const self=record.effectIds?.self??[],target=record.effectIds?.target??[];
  if(!self.length&&!target.length&&!battle.postHitBarrier&&!countStrength.length)return false;
  if(self.some(id=>{
    const buff=effects[id],data=buff?.data,fields=sourceEffectFields(buff);
    if(!data||!fields.length||data.chktgt||data.continues?.length||buff.conditions||
      data.rate!=null&&data.rate!==100&&data.rate!==200)return true;
    return fields.some(row=>{
      if(row.conditions.length||row.tags.length)return true;
      if(row.linkedId)return !battle.preDamageBoosts?.some(step=>step.sourceId===id&&step.linkedId===row.linkedId)&&!battle.koRecovery?.some(step=>step.sourceId===id&&step.linkedId===row.linkedId)&&!battle.postEventPlan?.some(step=>step.sourceId===id&&step.linkedId===row.linkedId&&(step.op.startsWith('grant-attack-')||step.op==='grant-on-hit-seal'||step.op==='grant-follow-up'||step.op==='grant-post-event'||step.op==='apply-timed'&&step.effect?.layer==='boost'));
      if([...(battle.preDamageCasterAccuracy??[]),...(battle.preDamageCasterStats??[])].some(step=>step.sourceId===id&&step.sourceType===row.type&&step.sourceCalc===row.calc&&step.amount===row.value))return false;
      if(battle.postEventPlan?.some(step=>step.sourceId===id&&step.sourceType===522&&row.type===522&&
        step.effect?.status==='nullifyGuaranteed'&&step.effect.turns===row.turns))return false;
      if(row.type===563&&battle.postEventPlan?.some(step=>step.sourceId===id&&step.sourceType===563&&step.effect?.charges===row.value))return false;
      if(data.rate===200)return true;
      if(grants.some(g=>g.sourceId===id&&g.key===permanentCombat[row.type]?.[0]&&g.amount===row.value))return false;
      if(battle.casterCleanses?.some(step=>step.sourceId===id&&step.fields.some(([type,calc])=>type===row.type&&calc===row.calc)))return false;
      if(battle.postHitCasterCt?.sourceId===id&&row.type===4&&row.calc===10&&
        battle.postHitCasterCt.amount===row.value/10)return false;
      if(battle.postEventPlan?.some(step=>step.sourceId===id&&step.sourceType===row.type&&step.sourceCalc===row.calc&&step.sourceValue===row.value))return false;
      if(battle.casterResourcesOnResolve?.some(step=>step.sourceId===id&&(
        step.op==='restore-hp'?row.type===step.sourceType&&row.calc===step.sourceCalc&&row.value===step.sourceValue:
        row.type===(step.pool==='ap'?3:2)&&row.calc===(step.percent?11:10)&&row.value===step.amount)))return false;
      const lane=permanentCombat[row.type];
      // An action-local increase is already passed to the shared damage
      // engine; a multi-turn self grant is a separate state change.
      return !(data.timing===1&&!data.turn&&lane?.[0].endsWith('-pen')&&row.calc===lane[1]&&
        Number.isInteger(row.value)&&row.value>0&&row.value<=100);
    });
  }))return false;
  // Audit proof is per field, not per effect record. A partially mapped
  // multi-field record does not count as complete.
  return target.every(id=>{
    const buff=effects[id],data=buff?.data;
    const fields=sourceEffectFields(buff);
    if(!data||!fields.length||data.chktgt||data.continues?.length||buff.conditions)return false;
    return fields.every(row=>{
      if(row.conditions.length||row.tags.length||row.linkedId)return false;
      if(rows.some(step=>step.sourceId===id&&step.sourceType===row.type&&step.sourceCalc===row.calc&&(step.archiveAmount??step.amount)===row.value))return true;
      if(battle.actionLocalDefenseBreaks?.some(step=>step.sourceId===id&&step.sourceType===row.type&&
        step.sourceCalc===row.calc&&step.amount===-row.value))return true;
      if(battle.impactAilments?.some(step=>step.sourceId===id&&step.sourceType===row.type&&step.sourceCalc===row.calc)||
        battle.postHitStatusLinked?.some(step=>verifiedStatusLink(step)&&step.sourceId===id&&step.sourceType===row.type&&step.sourceCalc===row.calc&&step.sourceValue===row.value))return true;
      if(row.calc===30&&battle.directSeals?.some(step=>step.sourceId===id&&step.type===row.type&&step.turns===row.turns))return true;
      if(battle.postHitPreventions?.some(step=>step.sourceId===id&&step.sourceType===row.type&&step.sourceCalc===row.calc))return true;
      if(battle.chainRetention?.some(step=>step.sourceId===id&&step.sourceType===row.type&&step.sourceCalc===row.calc))return true;
      if(battle.typedAttackRemovals?.some(rule=>rule.sourceId===id&&rule.archiveType===row.type))return true;
      if(data.turn||data.chktiming!==1||data.rate!=null&&data.rate!==100)return false;
      if(battle.targetCtSource===id&&data.timing===2&&row.type===4&&row.calc===22&&
        battle.onHitCurrentCtReduction===row.value)return true;
      const lane=({95:'haste',104:'reraise',105:'protect',106:'shell',113:'courage',142:'dispel',517:'physical-boost',518:'magic-boost'})[row.type];
      if(!lane||row.calc!==(lane==='dispel'?32:31))return false;
      return data.timing===1||data.timing===2||data.timing===4&&battle.criticalRemovalRules?.includes(lane);
    });
  });
}
function mapCurrentCtReduction(record,effects){
  const text=record.description??'';
  if(record.conditions||record.liveBalance?.confirmedEffects?.length||
    !/\b(?:(?:lowers?|reduces?) (?:the )?(?:targets?['’]s? )?CT\b|halves? (?:the )?(?:targets?['’]s? )?CT\b)/i.test(text)||
    /\b(?:chance (?:of|to)|if|when|based on|per target)\b[^.&]{0,60}\b(?:lower|reduce|halve)[^.&]{0,30}\bCT\b/i.test(text))return null;
  const rows=[];
  for(const id of new Set(record.effectIds?.target??[])){
    const effect=effects[id],b=effect?.data;
    for(const row of sourceEffectFields(effect)){
      if(row.type!==4)continue;
      if(!b||b.timing!==2||b.chktiming!==1||b.chktgt||b.turn||b.continues?.length||
        b.rate!=null&&b.rate!==100||effect.conditions||row.conditions.length||row.tags.length||row.linkedId||
        row.calc!==22||!Number.isInteger(row.value)||row.value<=0||row.value>100)return null;
      rows.push({amount:row.value,sourceId:id});
    }
  }
  return rows.length===1?rows[0]:null;
}
function calculatorAttackCard(record,d,unit,skills,effects,hydration=null){
  const damageModifier=hydration?null:abilityDamageModifier(d);
  const direct=hydration?dossierDirectHealRows({...record,data:d},effects):[];
  const heal=direct[0];
  const directHeal=heal&&[11,12].includes(heal.calc)&&direct.every(row=>row.calc===heal.calc&&row.value===heal.value)?heal:null;
  const attack=archiveAttackCardFacts(d,record.description,unit,Number.isFinite(damageModifier));
  const tags=attackTagSpecs({attackFacts:attack,gameEffects:{damageModifier,directHeal}})
    .filter(({style})=>style!=='piercing'&&style!=='type');
  if(d.atk_type===3)tags.push({style:'scaling',label:'Hybrid',detail:'Physical and magical attack mode'});
  const sequence=mapSequenceForAction(record.id);
  if(sequence?.length)tags.push({style:'scaling',label:'Sequence',detail:'Linked steps: '+sequence.map(row=>row.name).join(' → ')});
  else if(mapSequenceIndex.wrappers[record.id]?.length)tags.push({style:'scaling',label:'Sequence upgrade',detail:'This upgrade affects a sequenced ability.'});
  const effectsShown=archiveAbilityValues({...record,data:d},skills,effects,null,false)
    .filter(row=>row.kind!=='unresolved')
    .map(row=>{
      const duration=row.turns?row.turns+(row.turns===1?' turn':' turns'):'';
      const amount=[row.label,row.value].filter(Boolean).join(' ');
      return {key:'effect:'+row.label,facetLabel:row.label,label:[amount,duration].filter(Boolean).join(' · '),
        detail:[row.scope,amount,duration].filter(Boolean).join(' · '),style:'effect'};
    });
  const ct=d.eff_type===2||d.eff_type===3?mapCurrentCtReduction(record,effects):null;
  if(ct){
    const duplicate=effectsShown.findIndex(effect=>effect.key==='effect:Current CT reduction');
    if(duplicate>=0)effectsShown.splice(duplicate,1);
    effectsShown.unshift({key:'effect:CT Down',facetLabel:'CT Down',label:'CT Down '+ct.amount+'%',detail:'Reduces current CT on a landed hit',style:'tempo'});
  }
  const searchEffects=ct?[{label:'CT Down',aliases:['Lower CT','Reduce CT','Current CT']}]:[];
  return {searchEffects,isNormalAttack:d.type===0,cardTags:tags,cardEffects:effectsShown};

}

function formationDamageMoves(member,skills,effects,visionActions=[],mapBattle=false,onlyIds=null,links,includeDamageReactions=false) {
  const unit=member.items.unit;
  const moves=new Map();
  for(const {record,d:archived,name,isLimitBreak,source,reactionBase} of formationDamageActions(member,skills,visionActions,includeDamageReactions)){
    if(onlyIds&&!onlyIds.has(record.id))continue;
    // User-approved Workshop TEST targeting override. Damage, scaling, cost,
    // accuracy and status effects continue to use the TEST record.
    const piercerSingle=mapBattle&&record.id==='SK_FF15_PRMT_M_1';
    // These two archived Sword basics omit the modifier offset. Their
    // verified base is 100%; preserve explicit offsets (e.g. Agrias -30).
    const fftSwordBasic=mapBattle&&['SK_FFT_GFGR_ATK','SK_FFT_ORND_ATK'].includes(record.id)&&
      archived.type===0&&archived.eff_type===2&&archived.target===12&&archived.timing===0&&
      archived.atk_type===1&&archived.atk_base===1&&archived.atk_det===1&&archived.range_s===0&&
      archived.range_l===1&&archived.range_h===1&&archived.def_wep==='AF_LW_SWO_INIT'&&
      archived.eff_val==null&&archived.eff_val1==null&&!archived.strength?.length&&
      !record.effectIds?.self?.length&&!record.effectIds?.target?.length;
    const d=piercerSingle?{...archived,pierce:0,selectable_target_num:undefined}:
      fftSwordBasic?{...archived,eff_val1:0}:archived;
    if(source?.kind==='equipment'||abilityDamageModifier(d)<=0||![2,3].includes(d.eff_type)||d.eff_dst&&!(mapBattle&&[mapNeutralMaxAp,mapNeutralMaxTp,mapPhysicalApDamage,mapPhysicalTpBreak,mapMagicalTpDrain].some(classify=>classify(record,d,{cast:(d.ct_spd1??d.ct_spd??0)===0?'instant':'pending'})))){
      const heal=!mapBattle&&workshopHealingAction(record,d,effects);
      if(heal)moves.set(record.id,{id:record.id,name,isLimitBreak,heal,...calculatorAttackCard(record,d,unit,skills,effects,heal),
        description:record.workbenchDisplayDescription??cleanReportText(record.description??''),targeting:mapBattleTargeting(d,record.id),...(source?{source}:{})});
      continue;
    }
    const weights=[d.atk_formula_t1,d.atk_formula_t2,d.atk_formula_t3];
    const hybrid=d.atk_type===3&&[1,3].includes(d.atk_base)&&
      (includeDamageReactions||mapBattle&&(/Kotetsu/i.test(name)||member.items.unit?.id==='UN_PRS5_P_QUNT'));
    let baseStat=reactionBase?'receivedHpDamage':({1:'atk',3:'mag'})[d.atk_base];
    const usableWeights=d.atk_formula===0&&weights.every(Number.isFinite)&&d.atk_formula_t4==null;
    const baseBonus=d.atk_formula===1&&Number.isFinite(weights[0])?weights[0]:0;
    let formulaKnown=Boolean(baseStat&&(usableWeights||d.atk_formula===1&&Number.isFinite(weights[0])||d.atk_formula==null&&weights.every(v=>v==null)));
    const hits=Number.isInteger(d.combo_num)&&d.combo_num>1?d.combo_num:1;
    const elements=d.elem_pri===1?unit.elementIds:d.elem;
    const knownElement=elements?.length===1&&Number.isInteger(elements[0])&&elements[0]>=0&&elements[0]<=8?elements[0]:!elements?.length&&d.elem_pri!==1?0:null;
    const down={};
    const combatDown={22:'defDown',24:'sprDown',61:'aslDown',62:'apiDown',63:'ablDown',64:'ashDown',65:'amaDown',
      42:'efiDown',43:'eicDown',44:'ewiDown',45:'eeaDown',46:'ethDown',47:'ewaDown',48:'eshDown',49:'edaDown',310:'uarDown',311:'aarDown'};
    for(const buffId of record.effectIds?.target??[]){
      const buff=effects[buffId]?.data;
      if(!buff||buff.timing!==1||buff.conds?.length||buff.rate!=null&&buff.rate!==100)continue;
      for(const row of sourceEffectFields({data:buff})){
        const key=combatDown[row.type], expected=row.type===22||row.type===24||row.type===310||row.type===311?1:3;
        if(key&&row.calc===expected&&Number.isFinite(row.value)&&row.value<0&&!row.linkedId&&!row.tags.length)
          down[key]=Math.max(down[key]??0,-row.value);
      }
    }
    const damageState=damageStateRules({...record,data:d,...(reactionBase?{workbenchReactionBase:reactionBase}:{})},damageSkillConditions,mapBattle);
    const conditional=Boolean(damageState.rules.length||damageState.unresolved.length);
    const targetCountEffects=[...compileTargetCountEffects({...record,data:d},effects),
      ...compileDebuffCountEffects({...record,data:d},effects,mapDebuffCountLinks)];
    const statusLinked=mapBattle?mapStatusLinkedPlan(d,effects,record):null;
    const battle=mapBattle?mapBattleAbilityMeta(d,'damage',record.description,record.id):null;
    if(battle&&!battle.unsupported&&record.confirmedMapResourceHit)battle.resourceHit=record.confirmedMapResourceHit;
    const neutralHp=mapNeutralMaxHp(d,record.description,battle), neutralAp=mapNeutralMaxAp(record,d,battle);
    const neutralTp=mapNeutralMaxTp(record,d,battle),neutral=neutralHp||neutralAp||neutralTp;
    if(mapPhysicalApDamage(record,d,battle)){
      Object.assign(battle,{unsupported:null,targetSide:'any',affectedSide:'any',
        resourceDrain:'ap',physicalApDamage:true,restoresResource:d.eff_type===3,manualCritical:true});
      const ids=record.effectIds?.target??[], b=ids.length===1?effects[ids[0]]:null, rows=sourceEffectFields(b);
      const row=rows.length===1?rows[0]:null;
      if(b?.data?.timing===2&&b.data.chktiming===2&&!b.data.chktgt&&!b.data.continues?.length&&
        (b.data.rate==null||b.data.rate===100)&&row?.type===190&&row.calc===2&&row.turns===3&&row.value===-50&&
        !row.conditions.length&&!row.tags.length&&!row.linkedId)
        battle.apAcquiredDebuff={status:'stat',key:'acquired-ap',amount:row.value,percent:false,turns:row.turns,probability:100,name:'Acquired AP Down'};
    }
    const physicalTpBreak=mapBattle&&mapPhysicalTpBreak(record,d,battle);
    if(physicalTpBreak){
      const ct=mapCurrentCtReduction(record,effects);
      if(ct?.amount===25&&sourceEffectFields(effects[ct.sourceId]).length===1)Object.assign(battle,{
        unsupported:null,targetSide:'any',affectedSide:'any',allowSelf:false,
        resourceDrain:'tp',formulaResourceDamage:'physical',restoresResource:false,manualCritical:true,
        onHitCurrentCtReduction:ct.amount,targetCtSource:ct.sourceId,effectsFullyModeled:true});
    }
    if(mapBattle&&mapMagicalTpDrain(record,d,battle))Object.assign(battle,{unsupported:null,targetSide:'any',affectedSide:'any',allowSelf:false,
      resourceDrain:'tp',formulaResourceDamage:'magical',restoresResource:true,manualCritical:true,followLockedUnits:true,effectsFullyModeled:true});
    if(neutral){baseStat=neutralHp?'hp':neutralTp?'tp':'ap';formulaKnown=true;}
    if(neutralAp||neutralTp)Object.assign(battle,{unsupported:null,targetSide:'any',affectedSide:'any',resourceDrain:neutralTp?'tp':'ap',
      ...(neutralTp?{manualCritical:true}:{})});
    if(battle){
      if(source?.kind!=='esper'&&mapIndependentSelection(d,battle,record.description)){
        battle.multiTargetVerified=true;
      }
      // A damage command must explicitly target its caster with a fixed
      // barrier. Leave miss/overwrite behavior and unrelated riders out.
      const description=record.description??'';
      // A zero-range enemy-only diamond uses the caster as its center, not
      // as a damage recipient. Do not infer friendly fire from target code 1.
      if(!battle.unsupported&&battle.cast==='instant'&&d.timing===0&&d.target===11&&d.selfsel===1&&
        !(d.range_l>0)&&!d.pierce&&!d.line&&!d.selectable_target_num&&
        (d.eff_s===1&&!d.kback&&/\benemies within area around self\b/i.test(description)||
          d.eff_s===0&&battle.targetMotion?.kind==='push'&&/\btargets within area around self\b/i.test(description))&&
        Number.isInteger(d.eff_l)&&d.eff_l>0&&Number.isInteger(d.eff_h)&&d.eff_h>=0&&!/\bfloat\b/i.test(description)){
        Object.assign(battle,{targetSide:'self',affectedSide:'enemy',casterAttackArea:true});
      }
      // The self selection is the aim origin; the cast hits other eligible
      // units, ally or enemy, as established by the target record and prose.
      if(!battle.unsupported&&battle.cast==='instant'&&d.timing===0&&d.target===1&&d.selfsel===1&&
        !(d.range_l>0)&&!d.pierce&&!d.line&&!d.kback&&!d.selectable_target_num&&
        [0,1,2,5].includes(d.eff_s)&&Number.isInteger(d.eff_l)&&d.eff_l>0&&Number.isInteger(d.eff_h)&&d.eff_h>=0&&
        /\btargets within (?:area around self|range)\b/i.test(description)&&(!/\bfloat\b/i.test(description)||battle.excludesFloat)){
        Object.assign(battle,{targetSide:'self',affectedSide:'any',allowAffectSelf:false,casterAttackArea:true});
      }
      if(!battle.unsupported&&battle.cast==='instant'&&d.timing===0&&/\bbestows AP Auto-Restore\b/i.test(description)&&!(/upon (?:a )?hit|on (?:successful )?hit/i.test(description))){
        const restore=(record.effectIds?.self??[]).flatMap(id=>{
          const buff=effects[id],b=buff?.data;
          if(!b||b.continues?.length)return [];
          return sourceEffectFields(buff).filter(row=>row.type===83).flatMap(row=>{
            const effect=mapSimpleTimedBuffRow(row,b);
            return effect?[effect]:[];
          });
        });
        if(restore.length===1)battle.casterApAutoRestore=restore[0];
      }
      const criticalRow=[...(record.effectIds?.self??[]),...(record.effectIds?.target??[])].some(id=>effects[id]?.data?.timing===4);
      // The chosen normal/critical outcome is available only for an ordinary
      // single hit, not auto-critical records or crit-gated riders.
      if(hits===1&&!neutral&&!d.crt_hit&&!d.crit_hit&&!criticalRow&&!/critical (?:hit|dmg|damage)\b(?!\s+res\b)|on crit/i.test(description)&&
        source?.kind!=='esper')battle.manualCritical=true;
      // Start with archived plain multi-hit attacks, not critical riders,
      // nested attacks, or skills with special guaranteed-critical behavior.
      if(hits>1&&!battle.unsupported&&!neutral&&!hybrid&&[1,2].includes(d.atk_type)&&battle.cast==='instant'&&
        !d.crt_hit&&!d.crit_hit&&!d.strength?.length&&!d.invtag?.length&&!d.kback&&!d.barrier&&
        !conditional&&!targetCountEffects.length&&!record.conditions&&!record.liveBalance?.confirmedEffects?.length&&
        ![...(record.effectIds?.self??[]),...(record.effectIds?.target??[])].length&&
        !/critical|follow.up|sequence|additional (?:strike|attack)/i.test(description)&&source?.kind!=='esper')
        battle.manualMultiHitCritical=true;
      const groupedDispels=mapGroupedAttackDispel(record,effects);
      if(groupedDispels.length)battle.groupedAttackDispels=groupedDispels;
      if(d.reftar===1&&d.eff_type===2&&d.atk_type===2&&!d.eff_dst&&!d.barrier&&!d.bbrk&&!d.move&&!d.kback&&
        !d.strength?.length&&(!d.invtag?.length||d.invtag.length===1&&d.invtag[0]===301&&battle.excludesFloat)&&
        !record.conditions&&!record.liveBalance?.confirmedEffects?.length&&!record.effectIds?.self?.length&&
        !record.effectIds?.target?.length)battle.reflectPlainDamage=true;
      const sealSteps=mapDirectAttackSeals(record,d,effects,battle);
      if(sealSteps.length)battle.directSeals=sealSteps;
      const prevent=mapOnHitPrevention(record,d,effects,battle);
      if(prevent.length)battle.postHitPreventions=prevent;
      const postHit=mapPostHitStatDebuffs(record,d,effects,battle);
      if(postHit.length){
        battle.postHitPowerDebuffs=postHit;
        const ids=record.effectIds?.target??[];
        if(!d.barrier&&!d.strength?.length&&!record.effectIds?.self?.length&&!d.kback&&ids.length&&
          ids.every(id=>sourceEffectFields(effects[id]).length===postHit.filter(row=>row.sourceId===id).length))battle.effectsFullyModeled=true;
      }
      const criticalRemovalRules=(record.effectIds?.target??[]).flatMap(id=>{
        const buff=effects[id],data=buff?.data;
        if(data?.timing!==4||data.chktiming!==1||data.chktgt||data.turn||data.rate!=null&&data.rate<100)return [];
        return sourceEffectFields(buff).flatMap(row=>{
          const effect=({95:'haste',142:'dispel',517:'physical-boost',518:'magic-boost'})[row.type];
          return effect&&row.calc===(effect==='dispel'?32:31)&&!row.conditions.length&&!row.tags.length&&!row.linkedId?[effect]:[];
        });
      });
      if(criticalRemovalRules.length&&hits===1&&!d.crt_hit&&!d.crit_hit&&!neutral&&source?.kind!=='esper'){
        battle.manualCritical=true;
        battle.criticalDispel=criticalRemovalRules.includes('dispel');
        battle.criticalRemovalRules=[...new Set(criticalRemovalRules)];
      }
      const rear=mapDirectRearCritical(record,d,effects,battle,hits);
      if(rear){battle.directRearCritical=rear;battle.effectsFullyModeled=true;}
      if(!battle.unsupported&&!battle.resourceDrain&&d.eff_type===2&&!record.conditions&&!record.liveBalance?.confirmedEffects?.length){
        const grants=[...new Set(record.effectIds?.self??[])].flatMap(id=>{
          const buff=effects[id];
          if(!buff?.data||buff.conditions)return [];
          return sourceEffectFields(buff).flatMap(row=>{
            const step=mapGrantedAttackStep(row,buff.data,links,description)??mapFollowUpStep(row,buff.data,skills,effects,description)??
              (row.type===514&&mapPostEventStep(row,buff.data,skills,effects,description));
            return step?[{...step,linkedId:row.linkedId,sourceId:id,recipient:'caster',timing:'on-resolve'}]:[];
          });
        });
        if(grants.length)battle.postEventPlan=[...(battle.postEventPlan??[]),...grants];
      }
      const casterBoosts=mapDamageCasterBoosts(record,effects);
      if(casterBoosts.length){
        battle.preDamageBoosts=casterBoosts.filter(step=>step.timing==='before-resolution');
        battle.postEventPlan=[...(battle.postEventPlan??[]),...casterBoosts.filter(step=>step.timing==='on-resolve')];
      }
      const casterCleanses=mapDamageCasterCleanses(record,effects);
      if(casterCleanses.length){
        battle.casterCleanses=casterCleanses;
        battle.postEventPlan=[...(battle.postEventPlan??[]),...casterCleanses.filter(row=>row.timing==='on-resolve')];
      }
      const openingAccuracy=mapPreDamageCasterAccuracy(record,d,effects,battle);
      if(openingAccuracy.length)battle.preDamageCasterAccuracy=openingAccuracy;
      const openingStats=mapPreDamageCasterStats(record,d,effects,battle);
      if(openingStats.length)battle.preDamageCasterStats=openingStats;
      // An exact unconditional opening Critical Damage bonus does not itself
      // force a critical or introduce an unmodeled critical-triggered rider.
      if(openingStats.some(row=>row.key==='crit-dmg')&&hits===1&&!neutral&&!d.crt_hit&&!d.crit_hit&&!criticalRow&&
        source?.kind!=='esper'&&!/critical hit|on crit|upon crit|when crit|guaranteed crit/i.test(description))
        battle.manualCritical=true;
      const casterGrants=mapDamageCasterGrants(record,d,effects,battle);
      const linkedCaster=statusLinked.plan.filter(step=>step.recipient==='caster');
      if(casterGrants.length||linkedCaster.length)battle.postEventPlan=[...(battle.postEventPlan??[]),...casterGrants,...linkedCaster];
      if(statusLinked.missing.length){
        battle.unmodeledEffects=[...(battle.unmodeledEffects??[]),...statusLinked.missing];
        battle.effectsFullyModeled=false;
      }
      const preDamageSpikeBreak=mapDiagonalDrainSpikeBreak(record,d,battle)??mapDiamondMagicSpikeBreak(record,d,battle);
      if(preDamageSpikeBreak){
        battle.preDamageSpikeBreak=preDamageSpikeBreak;
        battle.unmodeledEffects=[...(battle.unmodeledEffects??[]),'Typed Spike destruction against all-damage Spikes'];
      }
      const typedAttackRemovals=mapTypedAttackRemovals(record,effects);
      if(typedAttackRemovals.length)battle.typedAttackRemovals=typedAttackRemovals;
      const casterResources=mapResolveCasterResources(record,d,effects,battle);
      if(casterResources.length)battle.casterResourcesOnResolve=casterResources;
      const manualStatus=mapAfterHitManualAilment(record,d,effects,battle,hits)??mapDamagePoison(record,d,effects,battle,hits,statusLinked);
      if(manualStatus){
        battle.manualStatus=manualStatus;
        battle.effectsFullyModeled=manualStatus.key!=='confusion';
        if(manualStatus.key==='confusion')battle.unmodeledEffects=['automatic actions on a Confused turn'];
      }
      const ordinaryManualCritical=hits===1&&!neutral&&!d.crt_hit&&!d.crit_hit&&source?.kind!=='esper';
      const impactAilments=mapImpactAilments(record,d,effects,battle,targetCountEffects,ordinaryManualCritical,statusLinked);
      const chainRetention=mapChainRetention(record,d,effects,battle);
      if(chainRetention.length)battle.chainRetention=chainRetention;
      const criticalTimed=ordinaryManualCritical&&!battle.unsupported&&!battle.resourceDrain&&!d.invtag?.length?
        mapTimedDamageDebuffs(record,effects,4):[];
      if(criticalTimed.length){
        battle.postHitPowerDebuffs=[...(battle.postHitPowerDebuffs??[]),...criticalTimed];
        battle.manualCritical=true;
      }
      if(impactAilments.some(row=>row.criticalOnly))battle.manualCritical=true;
      if(impactAilments.length&&(!manualStatus||impactAilments.length>1)){
        battle.impactAilments=impactAilments;
        battle.manualAilments=impactAilments;
        battle.manualStatus=impactAilments[0];
        // Opaque or unmapped siblings still remain partial.
        battle.effectsFullyModeled=false;
        if(impactAilments.some(row=>row.key==='frostbite'))
          battle.unmodeledEffects=[...(battle.unmodeledEffects??[]),'Frostbite reapplication and special AP transfer interactions'];
        if(impactAilments.some(row=>row.key==='stop'&&(row.clock!=='ticks'||row.turns!==30)))
          battle.unmodeledEffects=[...(battle.unmodeledEffects??[]),'Unverified Stop clock or reapplication duration'];
      }
      const linkedOnHit=statusLinked.plan.filter(step=>step.recipient==='affected');
      if(linkedOnHit.length)battle.postHitStatusLinked=linkedOnHit;
      const damageText=description.search(/\bdeals?\b/i);
      const barrierText=description.search(/\b(?:bestows?|grants?)\b[^&.;]{0,85}\bbarrier\b[^&.;]{0,85}\bon self\b|\b(?:bestows?|grants?) on self a barrier\b/i);
      const barrier=d.timing===0&&d.barrier?.self===1&&damageText>=0&&barrierText>damageText?
        archiveMapBarrier(d.barrier,description):null;
      if(barrier){
        battle.postHitBarrier={...barrier,recipient:'caster'};
        const clause=description.slice(barrierText).split(/[&.]/,1)[0];
        if(!/\b(?:on (?:a |successful )?hit|upon (?:a |successful )?hit|if|when)\b/i.test(clause))
          battle.casterBarrierOnResolve=true;
      }
      const grants=mapTimedAttackPiercing(record,effects).filter(grant=>!openingStats.some(row=>row.sourceId===grant.sourceId&&row.key===grant.key));
      if(grants.length){
        battle.timedSelfPiercing=grants;
        battle.effectsFullyModeled=!d.barrier&&!d.strength?.length&&!record.effectIds?.target?.length&&
          (record.effectIds?.self??[]).every(id=>sourceEffectFields(effects[id]).length>0&&sourceEffectFields(effects[id]).length===grants.filter(grant=>grant.sourceId===id).length);
      }
      const casterCt=source?.kind==='esper'?null:mapOnHitCasterCt(record,d,effects,battle);
      if(casterCt)battle.postHitCasterCt=casterCt;
      if(!battle.unsupported&&battle.cast==='instant'&&targetCountEffects.some(row=>row.label==='Caster CT'&&row.timing===2))
        battle.targetCountCasterCt=true;
      const targetCt=battle.kind==='damage'&&!battle.resourceDrain?mapCurrentCtReduction(record,effects):null;
      if(targetCt){battle.onHitCurrentCtReduction=targetCt.amount;battle.targetCtSource=targetCt.sourceId;}
      const preElements=battle.kind==='damage'&&!battle.resourceDrain&&!d.invtag?.length?mapPreHitElementDebuffs(record,effects):[];
      if(preElements.length)battle.preHitElementDebuffs=preElements;
      const localBreaks=mapActionLocalDefenseBreaks(record,effects,battle);
      if(localBreaks.length){
        battle.actionLocalDefenseBreaks=localBreaks;
        for(const row of localBreaks)down[row.key]=Math.max(down[row.key]??0,row.amount);
      }
      const koRecovery=mapKoRecovery(record,skills,effects);
      if(koRecovery.length)battle.koRecovery=koRecovery;
      if(!impactAilments.some(row=>row.key==='frostbite')&&!statusLinked.missing.length&&mapProofForDamageRiders(record,d,effects,battle,grants,targetCountEffects,damageState,statusLinked))battle.effectsFullyModeled=true;
      const koCt=mapTripleReaperKoCt(record,skills,effects);
      if(koCt)battle.koCt=koCt;
      if(record.id==='SK_VC_LW_THLA_02_PVA'&&battle.hpDrainPercent===50&&koCt&&grants.length===1&&
        (record.effectIds?.target??[]).every(id=>id==='BUFF_VC_LW_THLA_02_PVA_T')){
        battle.effectsFullyModeled=true;
        battle.tileAim=true;
      }
      if(battle.directSeals?.some(step=>step.lane==='apply-debuffs')){
        battle.effectsFullyModeled=false;
        battle.unmodeledEffects=[...(battle.unmodeledEffects??[]),'Exact stat-debuff lanes blocked by Seal Debuffs'];
      }
    }
    // Explicit archive 0 means no attack-type lane; missing or unknown values still fail closed.
    moves.set(record.id,{id:record.id,name,mode:neutral?'skip':hybrid?'mixed':({1:'physical',2:'magical'})[d.atk_type]||null,attackType:neutralAp||neutralTp||reactionBase&&d.atk_det==null?0:d.atk_det===0||spellAttackNames[d.atk_det]?d.atk_det:null,
      isLimitBreak,
      ...(!mapBattle?{...calculatorAttackCard(record,d,unit,skills,effects),comparisonTargeting:mapBattleTargeting(d,record.id),...(record.workbenchDisplayDescription!==undefined?{description:record.workbenchDisplayDescription}:{})}:{}),
      ...(source?{source,targeting:mapBattleTargeting(d,record.id)}:{}),
      ...(mapBattle?{description:cleanReportText(piercerSingle?
        (record.description??'').replace(' & Piercing',''):
        record.description??''),targeting:{...mapBattleTargeting(d,record.id),
          ...(battle.selectedLineEnd?{trajectory:'straight',piercing:true,area:{shape:0,radius:0,height:0}}:{}),
          ...(battle.selectedTileSplash?{trajectory:null,piercing:false}:{})},battle:source?.kind==='esper'?mapEvocationMeta(d,battle):battle}:{}),
      element:knownElement,size:nativeAttackResistanceClass(d),hits,modifier:abilityDamageModifier(d),
      accuracyBonus:d.hit===100?0:Number.isFinite(d.hit)?d.hit:0,guaranteedHit:d.hit===100, baseStat,baseBonus,formulaKnown,weights:usableWeights?weights:formulaKnown?[0,0,0]:null,
      hitRate:hits>1&&d.combo_rate>0&&d.combo_rate<100?100-d.combo_rate:null,
      ...(mapPreHitElementDebuffs(record,effects).some(row=>row.key==='crit-dmg-res')?
        {criticalDamageResDown:Math.max(0,...mapPreHitElementDebuffs(record,effects).filter(row=>row.key==='crit-dmg-res').map(row=>-row.amount))}:{}),
      down,conditional,...(targetCountEffects.length?{targetCountEffects}:{}),...(conditional?{damageState}:{}),kitRemovals:damageKitRemovalKeys(record,effects),selfPiercing:damageMoveSelfPiercing(record,effects),removals:damageMoveRemovals(record,effects),seals:damageMoveSeals(record,effects),crushes:damageMoveCrushes(record,effects),statuses:damageMoveStatuses(statusLinked?.consumed.size?{...record,data:{...d,strength:d.strength.filter(row=>!statusLinked.consumed.has(row))}}:record,effects),hasEffects:Boolean(record.effectIds?.self?.length||record.effectIds?.target?.length),
      bypassBarrier:Boolean(d.bbrk),specialHits:hits>1,
    });
  }
  return [...moves.values()].sort((a,b)=>a.name.localeCompare(b.name,'en'));
}
// Model a whole command only when its effect shape is understood. Active
// direct healing below is selected by archive structure, not by skill name.
const mapFlatBuffStats={22:'def',24:'mnd',26:'spd',28:'mov',29:'jmp',155:'hit',156:'avd',310:'uar',311:'aar',
  356:'type-chain-res',357:'element-chain-res',517:'physical-boost',518:'magic-boost',347:'healing-power'};
const mapBasicBuffStats={21:'atk',23:'mag',25:'dex',26:'spd',27:'luk'};
// Each linked effect is bound to its verified parent archive record.
function mapFlowerBlessing(record,d,effects,meta){
  const enhanced=record.id==='SK_LW_EC_ALIA_01_C_02B';
  if(!enhanced&&record.id!=='SK_LW_ALIA_01_M_2')return null;
  const areaId=enhanced?'BUFF_LW_EC_ALIA_01_C_02B_T':'BUFF_LW_ALIA_01_M_2_T_1';
  const base='BUFF_LW_ALIA_01_M_2_';
  const targetIds=record.effectIds?.target??[], selfIds=record.effectIds?.self??[];
  if(meta.unsupported||meta.cast!=='instant'||meta.tp!==30||meta.ap!==0||meta.uses!==(enhanced?3:2)||
    d.target!==10||d.selfsel!==1||d.range_l||d.eff_s!==0||d.eff_l!==1||d.eff_h!==1||
    d.strength?.length!==1||d.strength[0].exc!=='SKE_LW_ALIA_01_M_2'||targetIds.length!==2||selfIds.length!==3||
    ![areaId,base+'T_2'].every(id=>targetIds.includes(id))||
    !['S_1','S_2','S_3'].every(id=>selfIds.includes(base+id)))return null;
  const area=effects[areaId]?.data, removal=effects[base+'T_2']?.data, courage=effects[base+'S_1']?.data,
    physical=effects[base+'S_2']?.data, hate=effects[base+'S_3']?.data;
  if(area?.type1!==311||area.turn!==3||(area.val11??area.val1)!==(enhanced?30:20)||
    (enhanced&&(area.type2!==61||(area.val21??area.val2)!==20))||
    removal?.type1!==509||removal.turn!==3||removal.id1!==base+'T_2_EN'||
    courage?.type1!==113||physical?.type1!==517||(physical.val11??physical.val1)!==20||
    hate?.type1!==514||hate.id1!=='SK_LW_ALIA_01_M_2_B')return null;
  return {kind:'buff',targetSide:'ally',allowSelf:true,casterArea:true,effectsFullyModeled:true,effects:[
    {status:'stat',key:'aar',amount:enhanced?30:20,turns:3,probability:100,name:'Area Attack Res'},
    ...(enhanced?[{status:'stat',key:'asl',amount:20,turns:3,probability:100,name:'Slash Res'}]:[]),
    {status:'pre-reraise-removal',turns:3,probability:100},
    {status:'courage',turns:null,probability:100,recipient:'caster'},
    {status:'stat',key:'physical-boost',amount:20,turns:null,requiresCourage:true,probability:100,recipient:'caster',name:'Physical Damage Boost'},
    {status:'flower-hate-trigger',turns:null,probability:100,recipient:'caster'}
  ]};
}
// A non-damaging hostile TP command can still spend TP, affect opponents and
// change subsequent forecasts. Admit only complete, unconditional stat rows.
function mapHostileTpStats(record,d,effects,meta){
  if(meta.unsupported||!['instant','pending'].includes(meta.cast)||meta.ap!==0||!(meta.tp>0)||
    ![11,12].includes(d.target)||d.eff_type!==5||d.type!==1||d.timing!==0||d.eff_dst||
    d.barrier||d.strength?.length||record.liveBalance?.confirmedEffects?.length||d.selectable_target_num>1||
    record.effectIds?.self?.length||!record.effectIds?.target?.length)return null;
  const rows=[];
  let holdSupportWeakening=false;
  for(const id of new Set(record.effectIds.target)){
    const buff=effects[id], b=buff?.data;
    if(b?.timing!==2||!Number.isInteger(b.turn)||b.turn<1||b.chktgt||b.continues?.length||
      b.rate!=null&&b.rate!==100&&b.rate!==200)return null;
    const entries=sourceEffectFields(buff);
    if(!entries.length)return null;
    // Rate-200 composite support has a shared non-Faith stat outcome.
    // Admit only the verified mixed elemental / two incoming-damage lanes.
    const elementalRow=row=>row.calc===3&&row.type>=42&&row.type<=49;
    const combined=meta.cast==='instant'&&b.rate===200&&b.chktiming===1&&!buff.conditions&&
      entries.length===3&&entries.filter(elementalRow).length===1&&
      new Set(entries.filter(row=>mapFinalDamageDebuff(row,b)).map(row=>row.type)).size===2;
    holdSupportWeakening||=combined;
    for(const row of entries){
      const {type,calc,value}=row;
      const final=combined&&mapFinalDamageDebuff(row,b);
      if(final){rows.push({...final,sourceId:id,sourceType:type,sourceCalc:calc});continue;}
      const percent=calc===2&&Object.hasOwn(mapBasicBuffStats,type);
      // Break Runes lower one elemental resistance without dealing damage.
      // Keep the archive's target selection and reject non-elemental calc 3.
      const elemental=elementalRow(row)&&b.chktiming===1&&
        (b.rate==null||b.rate===100||combined)&&!buff.conditions?permanentResistanceFields[type]:null;
      const key=percent?mapBasicBuffStats[type]:calc===1?mapFlatBuffStats[type]:elemental;
      if(!key||row.linkedId||row.conditions.length||row.tags.length||!Number.isInteger(value)||value>=0)return null;
      rows.push({status:'stat',key,amount:value,percent,turns:b.turn,probability:100,sourceId:id,
        name:(elemental?permanentResLabels[elemental]:spellEffectName(type,calc))??(key==='mnd'?'SPR':key.toUpperCase())});
    }
  }
  return {kind:'buff',targetSide:d.target===11?'enemy':'any',effectsFullyModeled:!holdSupportWeakening,effects:rows,
    ...(holdSupportWeakening?{holdSupportWeakening,unmodeledEffects:['Debuff Weakening on a combined non-damaging resistance and damage taken debuff']}:{})};
}
// The live Special Spellcasting buff accelerates only attack spells.
function mapActivationEffect(record,id,row){
  return record.id==='SK_FF9_VIVI_S_2'&&id==='BUFF_FF9_VIVI_S_2_1'&&row.type===184?{...row,type:183}:row;
}
// Archive nullification is a timed prevention, not resistance or cleansing.
function mapTimedAilmentImmunity(row,b,recipient){
  const [key,label]=(row.type===502?damageAilments[row.type]:permanentAilments[row.type])??[];
  if(!key||row.calc!==40||row.value!=null||!Number.isInteger(row.turns)||row.turns<1||row.turns>6||
    b.timing!==2||b.chktiming!==1||b.chktgt||b.continues?.length||![null,undefined,100].includes(b.rate)||
    row.conditions.length||row.tags.length||row.linkedId)return null;
  return {status:'ailment-immunity',key,name:label+' immunity',turns:row.turns,probability:100,...(recipient?{recipient}:{})};
}
// Nullify is a prevention on new grants, not an alternate Dispel phase.
function mapTimedApplicationPrevention(row,b,sourceId){
  const lane={95:['haste','Haste'],112:['quicken','Quicken'],534:['ct-up','CT Up']}[row.type];
  if(!lane||row.calc!==40||row.value!=null||row.linkedId||row.conditions.length||row.tags.length||
    b.timing!==2||b.chktiming!==2||b.chktgt||b.continues?.length||![undefined,null,100,200].includes(b.rate)||
    !Number.isSafeInteger(row.turns)||row.turns<1||row.turns>6)return null;
  const [key,name]=lane;
  return {op:'apply-timed',recipient:'affected',timing:'on-resolve',sourceId,sourceType:row.type,sourceCalc:40,
    effect:{status:'map-prevent-application',key,name,turns:row.turns,probability:100}};
}
function mapOnHitPrevention(record,d,effects,battle){
  if(battle.unsupported||d.type!==1||d.timing!==0||d.eff_type!==2||record.conditions||
    record.liveBalance?.confirmedEffects?.length||d.invtag?.length||!/[Nn]ullifies/.test(record.description??''))return [];
  return (record.effectIds?.target??[]).flatMap(sourceId=>{
    const buff=effects[sourceId];
    if(!buff?.data||buff.conditions)return [];
    return sourceEffectFields(buff).flatMap(row=>{
      const step=mapTimedApplicationPrevention(row,buff.data,sourceId);
      return step&&new RegExp('\\b'+step.effect.name+'\\b','i').test(record.description)?[step]:[];
    });
  });
}
function mapSimpleTimedBuffRow(row,b,recipient){
  const {type,calc,value,turns}=row;
  const immunity=mapTimedAilmentImmunity(row,b,recipient);
  if(immunity)return immunity;
  const finalDebuff=mapFinalDamageDebuff(row,b);
  if(finalDebuff)return {...finalDebuff,...(recipient?{recipient}:{})};
  if(row.conditions.length||row.tags.length||row.linkedId||!Number.isInteger(turns)||turns<1)return null;
  const scope=recipient?{recipient}:{};
  const statRes={202:['atk','ATK'],203:['def','DEF'],204:['mag','MAG'],205:['mnd','SPR'],
    277:['attack-type','All Attack Type Res'],278:['element','All Elemental Res']}[type];
  if(statRes&&calc===1&&b.timing===2&&b.chktiming===1&&!b.chktgt&&!b.continues?.length&&
    (b.rate==null||b.rate===100)&&Number.isInteger(value)&&value>0&&value<=100&&turns<=6)
    return {status:'stat',key:statRes[0]+'-debuff-res',name:statRes[1]+' Debuff Res',amount:value,
      percent:false,turns,probability:100,...scope};
  const ailmentRes=permanentAilments[type];
  if(ailmentRes&&calc===3&&b.timing===2&&b.chktiming===1&&!b.chktgt&&!b.continues?.length&&
    (b.rate==null||b.rate===100)&&Number.isSafeInteger(value)&&value>0&&value<=100&&turns<=6)
    return {status:'stat',key:ailmentRes[0],name:ailmentRes[1]+' Res',amount:value,percent:false,turns,probability:100,...scope};
  if(type===316&&calc===1&&b.timing===2&&[1,2].includes(b.chktiming)&&!b.chktgt&&!b.continues?.length&&
    (b.rate==null||b.rate===100)&&Number.isInteger(value)&&value>0&&value<100&&turns<=6)
    return {status:'stat',key:'ap-cost-reduction',amount:value,percent:false,turns,probability:100,name:'AP Consumption Down',...scope};
  if([183,184].includes(type)&&calc===1&&b.timing===2&&b.chktiming===1&&!b.chktgt&&
    (b.rate==null||b.rate===100)&&Number.isSafeInteger(value)&&value!==0)
    return {status:'stat',key:type===183?'attack-cast-time':'support-cast-time',amount:value,
      percent:false,turns,probability:100,name:type===183?'Attack Cast Time':'Non-Attack Cast Time',...scope};
  if(archiveBraveFaithPoints(type,calc)&&b.timing===2&&[1,2].includes(b.chktiming)&&!b.chktgt&&!b.continues?.length&&
    (b.rate==null||b.rate===100||b.rate===200&&value<0)&&Number.isSafeInteger(value)&&value!==0)
    return {status:'stat',key:type===192?'brv':'fai',amount:value,percent:false,turns,probability:100,name:spellEffectName(type,calc),...scope};
  // Scope these to ordinary timed archive modifiers. Their values are
  // consumed by the targeting and damage forecasts, not just the status UI.
  const combatLane={152:['range','Range'],157:['crit-dmg','Critical Damage'],158:['crt','Critical Hit Rate'],159:['crta','Critical Evasion Rate']}[type];
  if(combatLane&&calc===1&&b.timing===2&&[1,2].includes(b.chktiming)&&!b.chktgt&&!b.continues?.length&&
    (b.rate==null||b.rate===100||b.rate===200&&value<0)&&Number.isSafeInteger(value)&&value!==0)
    return {status:'stat',key:combatLane[0],amount:value,percent:false,turns,probability:100,name:combatLane[1],...scope};
  if(type===350&&calc===1&&b.timing===2&&!b.chktgt&&Number.isInteger(value)&&value>0&&value<=100)
    return {status:'stat',key:'reaction-block',amount:value,percent:false,turns,probability:100,name:'Reaction Block Rate',...scope};
  // The ordinary Regen family uses the recipient's Max HP and End
  // timing (e.g. Veritas of the Earth's Chakra). Conditioned variants
  // still need their own activation gate.
  if(type===522&&calc===30&&value==null&&b.timing===2&&b.chktiming===1&&
    !b.chktgt&&!b.continues?.length&&[100,200].includes(b.rate)&&turns<=6)
    return {status:'nullifyGuaranteed',turns,probability:100,...scope};
  if(type===81&&calc===11&&b.timing===2&&b.chktiming===2&&!b.chktgt&&!b.continues?.length&&
    [null,undefined,100,200].includes(b.rate)&&Number.isInteger(value)&&value>0&&value<=100&&turns<=6)
    return {status:'regen',rate:value,turns,probability:100,...scope};
  if(type===83&&calc===11&&b.timing===2&&b.chktiming===2&&!b.chktgt&&
    (b.rate==null||b.rate===100)&&Number.isInteger(value)&&value>0&&value<=100&&turns<=4)
    return {status:'map-ap-auto-restore',rate:value,turns,probability:100,...scope};
  if(type===70&&calc===3&&b.timing===2&&b.chktiming===1&&!b.chktgt&&Number.isInteger(value)&&value>0&&value<=100&&turns<=6)
    return {status:'stat',key:'all-attack-res',amount:value,percent:false,turns,probability:100,name:'All Attack Res',...scope};
  if(type===50&&calc===3&&([1,2].includes(b.timing))&&b.chktiming===1&&!b.chktgt&&Number.isInteger(value)&&value!==0&&Math.abs(value)<=100&&turns<=4)
    return {status:'stat',key:'all-element-res',amount:value,percent:false,turns,probability:100,name:'All Element Res',...scope};
  if(type===110&&calc===30&&b.timing===2&&b.chktiming===1&&!b.chktgt&&(b.rate==null||b.rate===100)&&turns<=4)
    return {status:'float',turns,probability:100,...scope};
  if(type===95&&calc===30&&turns===3&&(b.rate==null||b.rate===100))
    return {status:'haste',turns,probability:100,...scope};
  if([105,106].includes(type)&&calc===30&&Number.isInteger(value)&&value>0&&value<=100)
    return {status:type===105?'protect':'shell',rate:value,turns,probability:100,...scope};
  if([532,533].includes(type)&&calc===30&&b.timing===2&&b.chktiming===1&&!b.chktgt&&Number.isInteger(value)&&value>0&&value<=100)
    return {status:'stat',key:type===532?'physical-wide':'magical-wide',amount:value,percent:false,turns,probability:100,
      name:(type===532?'Physical':'Magic')+' Dmg Reduction for Wider Attack Area',...scope};
  const percent=calc===2&&Object.hasOwn(mapBasicBuffStats,type);
  const fixed=calc===1&&((type!==517&&type!==518)&&mapFlatBuffStats[type]||permanentCombatKey(type,calc)||permanentAttackModifiers[type]?.[0]);
  const key=percent?mapBasicBuffStats[type]:fixed||(calc===3?permanentResistanceFields[type]:null)||
    (calc===30?[517,518].includes(type)?mapFlatBuffStats[type]:permanentCombatKey(type,calc):null);
  if(!key||!Number.isFinite(value)||!value)return null;
  return {status:'stat',key,amount:value,percent,turns,probability:100,
    name:spellEffectName(type,calc)??permanentCombatLabels[key]??(key==='physical-boost'?'Physical Damage Boost':key==='magic-boost'?'Magic Damage Boost':key.toUpperCase()),...scope};
}
// Only the untimed, charge-limited direct grant. Conditional, timed and
// opening/passive records have different lifetimes and stay out of this lane.
function mapChargeDispelGuard(row,b,description=''){
  const charges=row.value;
  if(row.type!==563||row.calc!==30||![1,2].includes(charges)||row.linkedId||
    row.conditions.length||row.tags.length||b.timing!==2||b.chktiming!==1||b.rate!==200||
    b.turn!==9999||b.chktgt||b.continues?.length)return null;
  const text=new RegExp('(?:Nullify Remove All Buffs|nullifies Buff removal)\\s*\\('+charges+' times?\\)','i');
  return text.test(description)?{status:'dispelGuard',charges,turns:null,probability:100}:null;
}
function mapSupportGapLabel(row){
  if(row.type===503&&row.calc===30)return 'Temporary skill replacement';
  if(row.type===563&&row.calc===30)return 'Nullify Remove All Buffs';
  const immunity=row.calc===40&&damageAilments[row.type]?.[1];
  return immunity?immunity+' immunity':row.linkedId?
    (({509:'Granted attack effect',512:'Follow-up',514:'Conditional trigger',526:'Aura',559:'Boost',560:'KO trigger'})[row.type]??
      spellEffectName(row.type,row.calc)??'Linked support effect'):
    spellEffectName(row.type,row.calc)??'Unrecognized support effect';
}
function mapMatchedMaxHp(row,b,description){
  // These ordinary positive rows add the HP gained, including Steelpaw
  // Stance, whose verified behavior does not depend on a separate heal clause.
  // Keep threshold, HP-cost, signed debuff and linked passive rows separate.
  if(row.type!==1||row.calc!==2||b.timing!==2||b.chktiming!==1||b.chktgt||b.continues?.length||
    ![null,undefined,100].includes(b.rate)||!Number.isInteger(row.turns)||row.turns<1||row.turns>6||
    row.conditions.length||row.tags.length||row.linkedId||!Number.isInteger(row.value)||row.value<1||row.value>100)return null;
  const prose=description??'';
  const explicit=/raises? (?:own |allies[’']? |target[’']s )?max hp[^.]*?recovers? the amount of hp raised/i.test(prose);
  const direct=prose.replace(/ & (?=Max HP\b)/gi,'/').split(/[&.]|\bthen\b/i).some(clause=>{
    if(!/\braises?\b[^,;.]{0,95}\bMax HP\b/i.test(clause)||
      /\b(?:if|when|while|upon|after|unless|depending|based on|on hit|chance|consum(?:e|es|ing)|lowers?|enemy|enemies)\b/i.test(clause)||
      /(?:\d+%|of own|of target.?)\s+(?:of\s+)?Max HP\b/i.test(clause))return false;
    const duration=clause.match(/\bfor (\d+) turns?\b/i);
    // Explicit healing can supply the semantic verification even when
    // localized prose omits the duration; the archive still governs it.
    return duration?Number(duration[1])===row.turns:/recovers? the amount of hp raised/i.test(prose);
  });
  return explicit||direct?{status:'map-max-hp',percent:row.value,turns:row.turns,probability:100}:null;
}
function mapImmediateSupportResource(row,b){
  const pool={2:'tp',3:'ap'}[row.type], percent=row.calc===11;
  return pool&&b.timing===2&&b.chktiming===1&&!b.turn&&b.rate!==200&&[10,11].includes(row.calc)&&
    !row.conditions.length&&!row.tags.length&&!row.linkedId&&Number.isInteger(row.value)&&row.value>0&&row.value<=(percent?100:999)
    ?{op:'restore-resource',pool,amount:row.value,percent}:null;
}
function mapHasDirectFrostbiteWard(record,effects){
  return (record.effectIds?.target??[]).some(id=>{
    const buff=effects[id];
    return buff?.data&&!buff.conditions&&sourceEffectFields(buff).some(row=>row.type===502&&mapTimedAilmentImmunity(row,buff.data));
  });
}
// Type 503 is a temporary skill replacement, not a general damage-up lane.
// Only collapse a replacement to its potency delta when the two native
// records are otherwise identical, leaving shape/cost/riders/uses untouched.
function mapPotencyOnlyReplacement(row,b,d,skills){
  if(row.type!==503||row.calc!==30||b.timing!==2||b.chktiming!==2||b.rate!==200||
    !Number.isInteger(row.turns)||row.turns<1||row.turns>6||row.linkedId||row.conditions.length||row.tags.length||
    d.target!==0||d.range_l||d.eff_l||!Array.isArray(d.replace)||!d.replace.length||
    new Set(d.replace.map(pair=>pair.skill_base)).size!==d.replace.length)return null;
  const skip=new Set(['iname','eff_val','eff_val1']);
  const rows=d.replace.map(({skill_base,skill_after})=>{
    if(!/^SK_[A-Z0-9_]+$/.test(skill_base)||skill_base===skill_after)return null;
    const from=skills[skill_base],to=skills[skill_after];
    if(!from?.data||!to?.data||from.conditions||to.conditions||from.liveBalance||to.liveBalance)return null;
    // Runtime records normalize native t_buffs/s_buffs into effectIds.
    if(JSON.stringify(from.effectIds)!==JSON.stringify(to.effectIds))return null;
    const {data:a}=from,{data:z}=to;
    if([...new Set([...Object.keys(a),...Object.keys(z)])].some(k=>!skip.has(k)&&JSON.stringify(a[k])!==JSON.stringify(z[k])))return null;
    const low=abilityDamageModifier(a),high=abilityDamageModifier(z);
    if(!Number.isFinite(low)||!Number.isFinite(high)||high<=low)return null;
    return {status:'stat',key:'skill-potency-'+skill_base,amount:high-low,percent:false,turns:row.turns,probability:100,
      name:(from.name||'Linked skill')+' damage modifier'};
  });
  return rows.every(Boolean)?rows:null;
}
function mapBattleStatBuff(record,d,effects,meta,skills,links){
  // The upgraded party buff has a verified Courage grant and a separate, unverified linked Stop bonus.
  const partialEnferWall=record.id==='SK_LW_FINA_01_M_2B'&&
    d.strength?.length===1&&d.strength[0].exc==='SKE_LW_FINA_01_M_2B';
  if(d.eff_type!==4||meta.unsupported||!['instant','pending'].includes(meta.cast)||![1,7,8].includes(d.type)||
    d.timing!==0||![0,10].includes(d.target)||d.selfsel!==1||!meta.tp||meta.ap!==0||
    d.strength?.length&&!partialEnferWall||d.eff_dst)return null;
  const serpent=record.id==='SK_LW_EC_FINA_01_A_01';
  const gaps=new Set();
  if(d.strength?.length)gaps.add(partialEnferWall?'conditional Stop infliction bonus':'Conditional strength');
  const archivedAllyWard=meta.cast==='pending'&&d.ct_lock===1&&d.target===10&&d.selfsel===1&&d.range_s===1&&d.range_l>0&&
    mapHasDirectFrostbiteWard(record,effects);
  const barrier=(meta.cast==='instant'||archivedAllyWard)&&!d.hp_cost&&!d.strength?.length&&!d.move&&!d.kback&&
    !d.invtag?.length&&!record.conditions&&!record.liveBalance?.confirmedEffects?.length&&!(d.selectable_target_num>1)
    ?mapSupportBarrier(d,record.description):null;
  if(d.barrier&&!barrier)gaps.add('Barrier');
  if(archivedAllyWard&&barrier)gaps.add('Charge target moves outside the original cast range');
  if(record.liveBalance?.confirmedEffects?.length)gaps.add('Additional balance effects');
  const rows=[],postEventPlan=barrier?[barrier]:[];
  for(const side of ['self','target'])for(const id of new Set(record.effectIds?.[side]??[])){
    const buff=effects[id], b=buff?.data;
    const conditionalArea=serpent&&side==='target'&&id==='BUFF_LW_EC_FINA_01_A_01_2'&&b?.continues?.length===1&&b.continues[0]===177;
    if(!b||b.timing!==2||b.chktgt||b.continues?.length&&!conditionalArea||
      b.rate!=null&&b.rate!==100&&b.rate!==200){
      const fields=sourceEffectFields(buff);
      if(fields.length)for(const field of fields)gaps.add(mapSupportGapLabel(field)+' with unverified timing or conditions');
      else gaps.add('Unrecognized support effect');
      continue;
    }
    for(const row of sourceEffectFields(buff)){
      const {type,calc,value,turns}=row;
      const replacement=mapPotencyOnlyReplacement(row,b,d,skills);
      if(replacement){rows.push(...replacement.map(effect=>({...effect,sourceId:id,sourceType:type,sourceCalc:calc,sourceValue:value})));continue;}
      const guard=mapChargeDispelGuard(row,b,record.description);
      if(guard){rows.push({...guard,...(side==='self'&&d.target!==0?{recipient:'caster'}:{}),sourceId:id,sourceType:type,sourceCalc:calc,sourceValue:value});continue;}
      const maxHp=mapMatchedMaxHp(row,b,record.description);
      if(maxHp){rows.push({...maxHp,...(side==='self'&&d.target!==0?{recipient:'caster'}:{}),sourceId:id,sourceType:type,sourceCalc:calc,sourceValue:value});continue;}
      // Direct caster HP Absorption is a separate timed grant alongside the party packet.
      if((side==='self'||d.target===0)&&type===501&&calc===30&&b.rate===200&&b.chktiming===2&&
        !buff.conditions&&!row.conditions.length&&!row.tags.length&&!row.linkedId&&
        Number.isInteger(turns)&&turns>=1&&turns<=6&&Number.isInteger(value)&&value>=1&&value<=100&&
        /bestow(?:s)? (?:the )?(?:absorption of (?:a )?portion of HP Dmg dealt|HP Absorption)/i.test(record.description??'')){
        postEventPlan.push({op:'grant-hp-absorb',recipient:'caster',timing:'on-resolve',amount:value,turns,verifyPrior:true,
          sourceId:id,sourceType:type,sourceCalc:calc,sourceValue:value});
        gaps.add('Overlapping HP Absorption grants');continue;
      }
      const exact=mapOneShotHitEffects(row,b,skills,effects,record.description)??mapRepeatedDamageTrigger(row,b,skills,effects,record.description)??mapImmediateSupportResource(row,b);
      if(exact){postEventPlan.push({...exact,recipient:side==='self'?'caster':'affected',sourceId:id,timing:'on-resolve'});continue;}
      const attackGrant=mapGrantedAttackStep(row,b,links,record.description);
      if(attackGrant){
        postEventPlan.push({...attackGrant,recipient:attackGrant.recipientOverride??(side==='self'?'caster':'affected'),sourceId:id,timing:'on-resolve'});
        if(attackGrant.unverified)gaps.add(attackGrant.unverified);
        continue;
      }
      const boost=/\bBoost\b/i.test(record.description??'')?
        mapBoostStep(row,b,effects,side==='self'?'caster':'affected'):null;
      if(boost){postEventPlan.push({...boost,sourceId:id});continue;}
      // A self-centered aura is owned by the recipient, not copied to the
      // allies in its current footprint. Retain only fully parsed children.
      const aura=d.target===0&&!d.eff_l&&!d.range_l?mapAuraStep(row,b,skills,effects):null;
      if(aura){postEventPlan.push({...aura,recipient:'caster',timing:'on-resolve',sourceId:id});continue;}
      const simple=!row.conditions.length&&!row.tags.length&&!row.linkedId;
      if(simple&&partialEnferWall&&side==='self'&&id==='BUFF_LW_FINA_01_M_2B_S_2'&&type===113&&calc===30&&b.rate===200&&!b.turn){
        rows.push({status:'courage',turns:null,probability:100,recipient:'caster'});continue;
      }
      if(simple&&serpent&&side==='target'&&id==='BUFF_LW_EC_FINA_01_A_01_1'&&type===104&&calc===11&&b.rate===200&&!b.turn&&Number.isInteger(value)&&value>0&&value<=100){
        rows.push({status:'reraise',rate:value,turns:null,probability:100,oncePerBattle:true});continue;
      }
      if(simple&&conditionalArea&&type===311&&calc===1&&turns===3&&Number.isInteger(value)&&value>0){
        rows.push({status:'stat',key:'aar',amount:value,percent:false,turns,minHpPercent:70,probability:100,name:'Area Attack Res'});continue;
      }
      const survival=mapOrdinarySurvival(row,b,record.description,d.count===1);
      if(survival){
        rows.push({...survival,...(side==='self'&&d.target!==0?{recipient:'caster'}:{}),
          sourceId:id,sourceType:type,sourceCalc:calc,sourceValue:value});
        continue;
      }
      if(conditionalArea||row.conditions.length||row.tags.length||row.linkedId||!Number.isInteger(turns)||turns<1){
        gaps.add(mapSupportGapLabel(row));continue;
      }
      const timed=mapSimpleTimedBuffRow(mapActivationEffect(record,id,row),b,side==='self'&&d.target!==0?'caster':undefined);
      if(timed)rows.push({...timed,sourceId:id,sourceType:type,sourceCalc:calc,sourceValue:value});
      else gaps.add(mapSupportGapLabel(row));
    }
  }
  return rows.length?{kind:'buff',targetSide:d.target===0?'self':'ally',allowSelf:true,
    casterArea:d.target===10&&!(d.range_l>0)&&d.eff_l>0,effects:rows,
    ...(postEventPlan.length?{postEventPlan}:{}),
    effectsFullyModeled:!gaps.size,
    ...(gaps.size?{unmodeledEffects:[...gaps]}:{})}:null;
}
function mapSlimeEmergencyHeal(record,d,effects,skills,meta){
  if(record.id!=='SK_DQTC_SLIM_M_2'||d.eff_type!==4||d.target!==0||d.selfsel!==1||meta.cast!=='instant'||meta.unsupported)return null;
  const refs=record.effectIds?.target??[];
  const trigger=refs.length===1&&effects[refs[0]]?.data;
  if(!trigger||trigger.type1!==514||trigger.calc1!==30||trigger.val11!==1||trigger.rate!==200||
    trigger.turn!==9999||trigger.timing!==2||trigger.chktiming!==1)return null;
  const linked=skills[trigger.id1];
  const heals=linked?.effectIds?.target??[];
  const heal=heals.length===1&&effects[heals[0]]?.data;
  if(!heal||linked.data?.target!==0||heal.type1!==1||heal.calc1!==11||heal.timing!==2||
    heal.conds?.length!==1||heal.conds[0]!==205||!Number.isInteger(heal.val11)||heal.val11<1||heal.val11>100)return null;
  return {kind:'buff',targetSide:'self',effectsFullyModeled:true,
    effects:[{status:'after-hit-heal',rate:heal.val11,threshold:50,probability:100,turns:null}]};
}
function mapDirectRevive(record,d,effects,meta){
  // Monk Revive is instant and ally-only, with the same revival operator as
  // Raise. Its ordinary success coefficient is separate from restored HP.
  const instantAllyRevive=d.target===20&&meta.cast==='instant'&&!d.atk_type&&d.range_s===0&&
    d.range_l===1&&d.range_h===1&&d.type===1&&!d.move&&!d.invtag?.length&&!record.conditions&&
    /^Chance of recovering ally from KO status and recovering HP \(L\)\.$/i.test(record.description??'');
  // Ordinary ally Revival without a probability field differs from Monk
  // Revive: the archive and its non-chance prose specify a deterministic Raise.
  const allyDeterministic=d.target===20&&['instant','pending'].includes(meta.cast)&&d.type===1&&d.atk_type===2&&
    d.range_s===1&&d.range_l===4&&d.range_h===2&&d.selfsel==null&&!d.move&&!d.invtag?.length&&
    !d.reflec&&!d.reftar&&!record.conditions&&
    /^(?:Recovers ally from KO status & recovers HP \(S\)|Bestows Raise \(M\) on an ally)\.$/i.test(record.description??'');
  const reflect=d.reflec;
  const reviveWithReflect=d.target===22&&d.type===1&&d.atk_type===2&&d.range_s===1&&
    d.range_l===6&&d.range_h===2&&d.ct_type===1&&d.ct_lock===1&&meta.cast==='pending'&&meta.castSpeed===200&&
    meta.tp===51&&meta.ap===0&&meta.uses===1&&!d.reftar&&!d.move&&!d.invtag?.length&&!record.conditions&&
    reflect?.type===3&&reflect.turn===3&&reflect.scnt===1&&reflect.ecnt===1&&reflect.scut===0&&reflect.ecut===0&&
    /^Revives target \(full HP\) & bestows Reflect \(1 times\) for 3 turns\.$/i.test(record.description??'');
  const selfIds=record.effectIds?.self??[];
  const independentReraise=d.target===20&&d.type===1&&d.atk_type===2&&d.range_s===1&&
    d.range_l===4&&d.range_h===2&&d.ct_type===1&&d.ct_lock===1&&meta.cast==='pending'&&[200,400].includes(meta.castSpeed)&&
    meta.tp===51&&meta.ap===0&&(meta.castSpeed===200?meta.uses===1:meta.uses===2)&&!reflect&&!d.reftar&&!d.move&&!d.invtag?.length&&!record.conditions&&
    !record.liveBalance?.confirmedEffects?.length&&selfIds.length===1&&
    /^Chance of recovering target from KO status and recovering HP \(L\) & bestows Reraise on self, allows unit to automatically recover from KO status once per battle \(HP recovery \(Min\)\)\.$/i.test(record.description??'');
  if(d.eff_type!==20||d.target!==22&&!instantAllyRevive&&!allyDeterministic&&!independentReraise||d.timing!==0||meta.unsupported||d.eff_l||d.strength?.length||
    d.barrier||selfIds.length&&!independentReraise||record.effectIds?.target?.length!==1)return null;
  const buff=effects[record.effectIds.target[0]],b=buff?.data,rows=sourceEffectFields(buff);
  const [row]=rows;
  if(!b||b.timing!==2||b.chktgt||b.turn||b.continues?.length||rows.length!==1||row.type!==103||row.calc!==11||
    buff.conditions||row.conditions.length||row.tags.length||row.linkedId||!Number.isInteger(row.value)||row.value<1||row.value>100||
    instantAllyRevive&&(b.chktiming!==0||b.rate!==50||row.value!==50))return null;
  if(allyDeterministic||reviveWithReflect){
    if(b.chktiming!==0||b.rate!=null||!(reviveWithReflect?row.value===100:[25,40].includes(row.value)))return null;
    return {kind:'revive',targetSide:'ko-ally',reviveHpPercent:row.value,reviveSourceId:buff.id,reviveBaseRate:100,reviveGuaranteed:true,
      ...(reviveWithReflect?{onRevivePlan:[{op:'grant-reflect',recipient:'affected',timing:'on-resolve',
        turns:reflect.turn,charges:reflect.ecnt}]}:{}),
      effectsFullyModeled:false,unmodeledEffects:['Corpse expiry and game-specific CT/status after revival',
        ...(reviveWithReflect?['Reflect on unsupported spells and interactions after revival']:[])]};
  }
  if(independentReraise){
    const sourceId=selfIds[0],self=effects[sourceId],sr=sourceEffectFields(self);
    const reraise=sr.length===1&&!self?.conditions&&mapOrdinarySurvival(sr[0],self?.data,record.description,true);
    if(b.chktiming!==0||b.rate!==50||row.value!==60||reraise?.status!=='reraise'||reraise.rate!==20||reraise.turns!=null)return null;
    return {kind:'revive',targetSide:'ko-ally',reviveHpPercent:row.value,reviveSourceId:buff.id,reviveBaseRate:b.rate,
      onReviveResolvePlan:[{op:'apply-timed',recipient:'caster',timing:'on-resolve',sourceId,sourceType:104,sourceCalc:11,
        sourceValue:sr[0].value,holdActiveReraise:true,effect:{...reraise,grantKey:sourceId}}],
      effectsFullyModeled:false,unmodeledEffects:['Corpse expiry and game-specific CT/status after ally revival',
        'Replacement of an active caster Reraise grant']};
  }
  if(reflect||!Number.isInteger(b.rate)||b.rate<1||b.rate>100)return null;
  return {kind:'revive',targetSide:'ko-ally',reviveHpPercent:row.value,reviveSourceId:buff.id,reviveBaseRate:b.rate,effectsFullyModeled:true};
}
// The archive uses either one removal per ailment or its standard Esuna bundle.
const mapCleansableStates={
  84:['poison','Poison'],85:['blind','Blind'],86:['sleep','Sleep'],87:['silence','Silence','mute'],
  88:['paralysis','Paralysis'],89:['confusion','Confusion'],90:['charm','Charm'],91:['petrify','Petrify'],
  92:['toad','Toad'],96:['slow','Slow'],97:['stop','Stop'],98:['stun','Stun'],99:['immobilize','Immobilize'],
  100:['disable','Disable'],101:['berserk','Berserk'],102:['doom','Doom'],
  148:['gradualPetrify','Gradual Petrify'],502:['frostbite','Frostbite'],549:['curse','Curse']
};
const mapEsunaStatuses=[84,549,502,85,86,87,88,89,91,148,92,99,100,101,98];
function mapStatusRemovalOperation(row,b){
  if(row.calc!==31||b.turn||b.rate===200)return null;
  return row.type===140?mapEsunaStatuses.map(type=>mapCleansableStates[type]):
    Object.hasOwn(mapCleansableStates,row.type)?[mapCleansableStates[row.type]]:null;
}
// Compile direct commands from archive operators instead of skill IDs. The
// plan carries the recipient, timing, and source for each effect. Unknown
// rows fail the entire plan; a known heal never silently drops an unknown rider.
// Known linked aura stat grants use a live centered footprint. Parse every
// child field, rather than treating the parent grant as a one-off party buff.
function mapAuraStep(row,b,skills,effects,{innate=false}={}){
  if(row.type!==526||row.calc!==30||!row.linkedId||row.conditions.length||row.tags.length||
    b.rate!==200||(innate?b.timing!==0||b.chktiming||row.turns:b.timing!==2||![1,2].includes(b.chktiming)||!row.turns))return null;
  const child=skills[row.linkedId], d=child?.data;
  const isOperationSeal=d?.eff_type===5&&d.target===11;
  if(!d||d.type!==1||d.timing!==0||d.eff_type!==4&&!isOperationSeal||innate&&!isOperationSeal||d.range_l||d.eff_s!==1||
    !Number.isInteger(d.eff_l)||d.eff_l<1||!Number.isInteger(d.eff_h)||d.eff_h<0||
    ![2,10,11].includes(d.target)||d.selectable_target_num>1||d.strength?.length||d.move||
    d.eff_dst||d.barrier||d.cost_ap||d.cost_mp||
    child.conditions||child.effectIds?.self?.length||!child.effectIds?.target?.length)return null;
  const grants=[];
  const sealLanes=[];
  for(const id of child.effectIds.target){
    const buff=effects[id], data=buff?.data;
    if(!data||data.timing!==20||data.chktgt||data.chktiming||data.turn||data.continues?.length||
      ![null,undefined,100,200].includes(data.rate))return null;
    const fields=sourceEffectFields(buff);
    if(!fields.length)return null;
    if(isOperationSeal){
      if(child.effectIds.target.length!==1||data.rate!==200||buff.conditions||
        fields.some(field=>field.calc!==30||field.turns||field.value!=null||field.linkedId||
          field.conditions.length||field.tags.length))return null;
      const [field]=fields;
      const single={529:'barrier:physical',531:'barrier',540:'courage',541:'reraise',542:'protect',543:'shell',544:'haste',
        553:'followUp',557:'spikeBreak',567:'hpAbsorption'}[field.type];
      // Bundled Remove All Buffs is one operation, not four separate seals.
      const tuple=fields.map(row=>row.type).sort((a,b)=>a-b).join(',');
      const lane=fields.length===1?single:tuple==='539,544,545,546'?'dispel':null;
      if(!lane)return null;
      sealLanes.push(lane);
      continue;
    }
    for(const field of fields){
      const names={155:['hit','Accuracy',1],156:['avd','Evasion Rate',1],527:['physical-dr','Physical DR',30],528:['magic-dr','Magic DR',30],
        532:['physical-wide','Physical Wider Area DR',30],533:['magical-wide','Magical Wider Area DR',30]};
      const [key,name,calc]=names[field.type]??[];
      if(!key||field.calc!==calc||field.conditions.length||field.tags.length||field.linkedId||
        !Number.isInteger(field.value)||field.value===0||Math.abs(field.value)>100||
        (d.target===11?field.value>0:field.value<0)||grants.some(grant=>grant.key===key))return null;
      grants.push({key,name,amount:field.value});
    }
  }
  return {op:'grant-aura',turns:row.turns,side:d.target===11?'enemy':'ally',allowSelf:d.target===10&&d.selfsel!==2,
    area:{shape:1,radius:d.eff_l,height:d.eff_h},grants,...(sealLanes.length?{sealLanes}:{}),linkedId:row.linkedId};
}
function mapBoundedAfterHitHeal(row,b,skills,effects,description){
  if(row.type!==514||row.calc!==30||row.value!==1||!row.linkedId||
    row.conditions.length||row.tags.length||b.rate!==200||b.timing!==2||b.chktgt||b.continues?.length)return null;
  const hp=archiveDamageThreshold(description);
  const lasting=row.turns>0&&b.chktiming===1;
  const one=/\(1 time(?:\(s\))?\)/i;
  const singleUntimed=hp&&(!b.turn&&b.chktiming===0&&one.test(description)||
    b.turn===9999&&b.chktiming===1&&one.test(description.slice(description.indexOf(hp.text)+hp.text.length).trimStart().split('&')[0]));
  if(!lasting&&!singleUntimed)return null;
  const child=skills[row.linkedId], d=child?.data;
  const ids=child?.effectIds?.target??[];
  if(d?.target!==0||d.selfsel!==1||d.timing!==0||d.eff_l||d.range_l||d.strength?.length||
    d.barrier||child.conditions||child.effectIds?.self?.length||ids.length!==1)return null;
  const data=effects[ids[0]]?.data, fields=sourceEffectFields(effects[ids[0]]), [heal]=fields;
  if(data?.timing!==2||data.chktgt||data.turn||data.continues?.length||
    data.rate!=null&&data.rate!==100||fields.length!==1||heal.type!==1||heal.calc!==11||
    heal.conditions.length!==1||heal.tags.length||heal.linkedId||
    !Number.isInteger(heal.value)||heal.value<1||heal.value>100)return null;
  const text=String(description??''),threshold=hp?.amount??50;
  const inclusive=hp?.inclusive??/falls to 50% or below/i.test(text);
  if(threshold<10||threshold>90||heal.conditions[0]!==200+threshold/10||
    !hp&&!inclusive&&!/falls below 50%/i.test(text))return null;
  return {status:'after-hit-heal',rate:heal.value,threshold,inclusive,probability:100,turns:row.turns};
}
// Two archive lanes share the Calculator's panel ramp. Require the parent
// description to corroborate its linked start and full-strength panels.
function mapDistanceStep(row,b,links,description){
  const lane={364:'physical',365:'magical'}[row.type];
  if(!lane||row.calc!==1||!row.turns||row.conditions.length||row.tags.length||!row.linkedId||
    b.timing!==2||b.chktiming!==1||!Number.isInteger(row.value)||row.value<1||row.value>100)return null;
  const record=links?.distance?.[row.linkedId];
  const start=record?.reduce_dmg_dist_min,full=record?.reduce_dmg_dist_max;
  if(!Number.isInteger(start)||!Number.isInteger(full)||start<=0||full<start||
    (full-start+1)*row.value>100)return null;
  const prose=String(description??'').replace(/[–−]/g,'-');
  const span=prose.match(/from (\d+) (?:panels?|squares?) away and beyond; max(?:imum)? effect at (\d+) (?:panels?|squares?)/i)||
    prose.match(/(?:Dmg|Damage) reduction by distance \((\d+)\s*-\s*(\d+) (?:panels?|squares?)\)/i);
  if(!span||Number(span[1])!==start||Number(span[2])!==full)return null;
  return {op:'grant-distance-dr',lane,turns:row.turns,rule:{lane,start,full,rate:row.value,direction:'far'}};
}
// Verified paired, separately removable distance-DR Boost wrapper.
function mapDistanceBoostSteps(row,b,links,description){
  if(row.type!==559||row.calc!==30||row.value!=null||!row.linkedId||
    row.conditions.length||row.tags.length||b.timing!==2||b.chktiming!==1||b.chktgt||
    b.rate!==200||!Number.isInteger(row.turns)||row.turns<1||row.turns>6)return null;
  const span=String(description??'').replace(/[–−]/g,'-')
    .match(/\bBoost for (\d+) turns? \(Dmg Reduction by Distance \((\d+)\s*-\s*(\d+) (?:squares?|panels?)\)\)/i);
  const wrapped=links?.linkedBuffs?.[row.linkedId],d=wrapped?.data;
  if(!span||Number(span[1])!==row.turns||!d||wrapped.conditions||d.chktgt||d.continues?.length||
    d.rate!=null&&d.rate!==100||d.turn!==row.turns)return null;
  const fields=sourceEffectFields(wrapped);
  if(fields.length!==2||!fields.some(f=>f.type===364)||!fields.some(f=>f.type===365)||
    fields[0].linkedId!==fields[1].linkedId)return null;
  const steps=fields.map(field=>mapDistanceStep(field,d,links,description));
  if(steps.some(step=>!step||step.rule.start!==Number(span[2])||step.rule.full!==Number(span[3])))return null;
  return steps.map(step=>({...step,layer:'boost',linkedId:row.linkedId,
    sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value}));
}
// The parent installs a one-shot listener; the linked record supplies its
// condition, recipients and payload. Unknown children must remain unmodeled.
// Bounded attack-damage listeners must run in the damage transaction, not
// in the action-end reducer (a follow-up is already a second damage instance).
// Compile independently archived one-shot damage-state child payloads.
// The parent owns the listener duration; a timed child owns its own duration.
function mapOneShotHitEffects(row,b,skills,effects,description){
  const hp=archiveDamageThreshold(description);
  if(!hp||row.type!==514||row.calc!==30||row.value!==1||!row.linkedId||row.conditions.length||row.tags.length||
    b.rate!==200||b.timing!==2||b.chktiming!==1||b.chktgt||b.continues?.length||
    !(b.turn===9999||Number.isInteger(row.turns)&&row.turns>=1&&row.turns<=6)||
    !/(?:\(1 time(?:\(s\))?(?:,|\)))/i.test(description??''))return null;
  const child=skills[row.linkedId],d=child?.data,ids=child?.effectIds?.target??[],buff=effects[ids[0]],data=buff?.data;
  if(!d||d.target!==0||d.timing!==0||d.selfsel!==1||d.cost_ap||d.cost_mp||d.range_l||d.eff_l||
    d.move||d.barrier||d.strength?.length||child.conditions||child.effectIds?.self?.length||ids.length!==1||
    !data||buff.conditions||data.timing!==2||data.chktgt||data.continues?.length||data.rate!=null)return null;
  const rows=sourceEffectFields(buff);
  if(!rows.length||rows.length>2||rows.some(r=>r.conditions.join(',')!==String(200+hp.amount/10)||r.linkedId||r.tags.length))return null;
  const mutations=rows.map(r=>{
    if(r.type===180&&r.calc===1&&data.chktiming===0&&!r.turns&&Number.isInteger(r.value)&&r.value<0&&r.value>=-20&&
      /lowers (?:own )?Hate/i.test(description))return {kind:'hate',amount:r.value};
    if(r.type===3&&r.calc===10&&data.chktiming===1&&!r.turns&&Number.isInteger(r.value)&&r.value>0&&r.value<=100&&
      /recovers (?:own )?AP/i.test(description))return {kind:'ap',amount:r.value};
    if(r.type===1&&r.calc===11&&data.chktiming===1&&Number.isInteger(r.value)&&r.value>0&&r.value<=100&&
      /recovers a set percentage/i.test(description))return {kind:'heal-percent',amount:r.value};
    if(r.type===26&&r.calc===2&&data.chktiming===1&&Number.isInteger(r.value)&&r.value>0&&r.value<=100&&
      Number.isInteger(r.turns)&&r.turns>=1&&r.turns<=6&&/raises (?:own )?AGI/i.test(description))
      return {kind:'agi-percent',amount:r.value,turns:r.turns};
    return null;
  });
  if(mutations.some(step=>!step)||new Set(mutations.map(step=>step.kind)).size!==mutations.length||
    mutations.length===1&&mutations[0].kind==='heal-percent')return null;
  return {op:'grant-post-event',linkedId:row.linkedId,sourceType:514,sourceCalc:30,sourceValue:1,
    trigger:{event:'damage-low-hp',threshold:hp.amount,inclusive:hp.inclusive,key:row.linkedId,charges:1,
      turns:row.turns??null,payload:{kind:'armed-effects',mutations}}};
}
function mapRepeatedDamageTrigger(row,b,skills,effects,description=''){
  const threshold=archiveDamageThreshold(description), charges=row.value;
  if(row.type!==514||row.calc!==30||!row.linkedId||row.conditions.length||row.tags.length||
    ![0,2].includes(b.timing)||b.rate!==200||b.chktiming!==1||b.turn!==9999||!threshold||
    !Number.isInteger(charges)||charges<2||charges>8||
    !description.slice(description.indexOf(threshold.text)+threshold.text.length).trimStart().startsWith('('+charges+' time'))return null;
  const child=skills[row.linkedId], d=child?.data, ids=child?.effectIds?.target??[];
  if(!d||d.target!==0||d.timing!==0||d.range_l||d.eff_l||d.cost_ap||d.cost_mp||d.barrier||d.move||
    d.strength?.length||child.conditions||child.effectIds?.self?.length||ids.length!==1)return null;
  const buff=effects[ids[0]],data=buff?.data,fields=sourceEffectFields(buff), f=fields[0];
  if(!data||fields.length!==1||data.timing!==2||data.turn||data.chktgt||data.continues?.length||
    f.conditions.length!==1||(f.conditions[0]-200)*10!==threshold.amount||f.tags.length||f.linkedId)return null;
  let payload;
  if(f.type===113&&f.calc===30&&data.rate===200&&data.chktiming===0)payload={kind:'courage'};
  if(data.chktiming===1&&[undefined,null,100].includes(data.rate)&&Number.isInteger(f.value)&&f.value>0){
    if(f.type===1&&f.calc===11&&f.value<=100)payload={kind:'heal-percent',amount:f.value};
    if(f.type===3&&f.calc===10&&f.value<=999)payload={kind:'ap',amount:f.value};
    if(f.type===4&&f.calc===10&&f.value<=1000)payload={kind:'ct',amount:f.value/10};
  }
  return payload?{op:'grant-post-event',linkedId:row.linkedId,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,
    trigger:{event:'damage-low-hp',threshold:threshold.amount,inclusive:threshold.inclusive,key:row.linkedId,charges,payload}}:null;
}
// An unconditional Master Ability emitter belongs to the unit's native
// kit: do not clone it onto the target or give it a timed status.
function mapStartingOperationAuras(member,skills,effects){
  const mastery=resolvedMasterAbility(member.items?.unit,skills);
  if(mastery?.data?.type!==3||mastery.conditions||
    !/seals [^./\n]+ by enemies within area around self/i.test(mastery.description??''))return [];
  return (mastery.effectIds?.self??[]).flatMap(id=>{
    const wrapper=effects[id],b=wrapper?.data;
    if(b?.timing!==0||b.rate!==200||b.turn||b.chktgt||b.chktiming||b.continues?.length)return [];
    // The Nov. 17 server update removed Guild Battle/Duel-only limits
    // from Master Abilities. The legacy text/condition remains archived.
    // Reuse the mastery eligibility rule, never widen a different gate.
    if(b.conds?.length||wrapper.conditions){
      const cond=wrapper.conditions;
      if(b.conds?.join(',')!=='25'||cond?.iname!==id||cond.content_condtions?.join(',')!=='1,2,3'||
        Object.keys(cond).some(k=>!['iname','content_condtions'].includes(k))||!masteryModeEligibility(mastery,id,4))return [];
    }
    return sourceEffectFields(wrapper).flatMap(row=>{
      const aura=mapAuraStep(b.conds?.length?{...row,conditions:[]}:row,b,skills,effects,{innate:true});
      return aura?.sealLanes?.length?[{...aura,sourceId:mastery.id,source:'Master Ability'}]:[];
    });
  });
}
// Enemy-wide seals on KO are one event payload, not an attack or an
// aura. Both passive and bestowed parents reference the same child shape.
function mapGlobalKoSeal(row,b,skills,effects){
  if(!b||![0,2].includes(b.timing)||b.rate!==200||b.turn||b.chktgt||b.chktiming||b.continues?.length||
    row.type!==560||row.calc!==30||row.value!==9999||!row.linkedId||row.conditions.length||row.tags.length)return null;
  const child=skills[row.linkedId],d=child?.data,ids=child?.effectIds?.target??[];
  if(!d||d.type!==1||d.timing!==0||d.eff_type!==5||d.target!==11||d.eff_s!==100||d.eff_h!==99||d.selfsel!==1||
    d.eff_l||d.range_l||d.move||d.cost_ap||d.cost_mp||d.strength?.length||child.conditions||child.effectIds?.self?.length||ids.length!==1)return null;
  const buff=effects[ids[0]],data=buff?.data,fields=sourceEffectFields(buff);
  if(buff?.conditions||data?.rate!==200||data.timing!==2||data.chktiming!==2||data.chktgt||data.continues?.length)return null;
  const [seal]=mapArchiveSealRows(fields,data);
  if(fields.length!==1||seal?.turns!==3||!['spikeBreak','courage'].includes(seal.lane))return null;
  return {kind:'seal-operation',lane:seal.lane,turns:seal.turns};
}
// A lethal hit still counts as a KO if Reraise restores HP; Courage
// prevents that KO. Trigger dispatch is shared with bestowed listeners.
function mapStartingKoOperationSeals(member,skills,effects){
  const mastery=resolvedMasterAbility(member.items?.unit,skills);
  if(mastery?.data?.type!==3||mastery.conditions||
    !/when self is KO.d, bestows Dmg Down and Spike Destruction Seal on enemies for 3 turns/i.test(mastery.description??''))return [];
  return (mastery.effectIds?.self??[]).flatMap(id=>{
    const parent=effects[id];
    if(parent?.conditions||parent?.data?.timing!==0)return [];
    return sourceEffectFields(parent).flatMap(row=>{
      const seal=mapGlobalKoSeal(row,parent.data,skills,effects);
      return seal?.lane==='spikeBreak'?[{key:row.linkedId,sourceId:mastery.id,source:'Master Ability · Spike Destruction Seal',lane:seal.lane,turns:seal.turns}]:[];
    });
  });
}
function mapStartingDamageTriggers(member,skills,effects){
  return (member.supports??[]).flatMap(support=>{
    const skill=skills[support?.id];
    if(skill?.data?.type!==3)return [];
    return (skill.effectIds?.self??[]).flatMap(id=>{
      const row=effects[id],b=row?.data;
      if(b?.timing!==0||b.chktgt||b.continues?.length||row.conditions)return [];
      return sourceEffectFields(row).flatMap(field=>{
        const step=mapRepeatedDamageTrigger(field,b,skills,effects,skill.description);
        return step?[{...step.trigger,source:skill.name}]:[];
      });
    });
  });
}
// These exact Master Ability records have an unconditional, self-only
// two-packet reaction. Mode-gated or multi-effect records are not inferred.
const mapOpeningMasteryRecovery={
  SK_MA_FMAM_EDWD_3:'BUFF_MA_FMAM_EDWD_S_3_2',
  SK_MA_LW_ALIA_02_3:'BUFF_MA_LW_ALIA_02_S_3_1',
  SK_MA_LW_DRIO_01_2:'BUFF_MA_LW_DRIO_01_2_S_2',
  SK_MA_LW_DRIO_01_3:'BUFF_MA_LW_DRIO_01_2_S_2'
};
const mapOpeningRecoveryChildren=[
  'SK_LW_EC_GRSR_04_C_02B_B','SK_MA_FMAM_EDWD_3_B','SK_MA_LW_ALIA_02_3_B','SK_MA_LW_DRIO_01_2_B'
];
// Install only the independently verified HP-only linked payload. The same
// passive's low-HP Haste and damage-driven Boost are separate archive riders.
function mapStartingMultiHitRecovery(member,skills,effects){
  const noctis=member.supports?.find(s=>s?.id==='SK_FF15_NCTT_P_1');
  if(noctis){
    const skill=skills[noctis.id],id='BUFF_FF15_NCTT_P_1_HIT',childId='SK_FF15_NCTT_P_1_B';
    const record=effects[id],b=record?.data,[row]=sourceEffectFields(record).filter(x=>x.type===558);
    const child=skills[childId], d=child?.data, reward=effects['BUFF_FF15_NCTT_P_1_B'];
    const signature=sourceEffectFields(reward).map(x=>[x.type,x.calc,x.value]);
    if(skill?.data?.type===3&&!skill.conditions&&skill.effectIds?.self?.includes(id)&&!record.conditions&&
      b?.timing===0&&b.chktiming===1&&b.rate===200&&b.turn===9999&&!b.chktgt&&!b.continues?.length&&
      row?.calc===30&&row.value===3&&row.linkedId===childId&&!row.conditions.length&&!row.tags.length&&
      d?.type===1&&d.target===0&&d.selfsel===1&&d.timing===0&&d.eff_type===10&&!child.conditions&&
      !child.effectIds?.self?.length&&child.effectIds?.target?.length===1&&child.effectIds.target[0]===reward?.id&&
      !reward.conditions&&reward.data.timing===2&&reward.data.chktiming===1&&!reward.data.chktgt&&!reward.data.turn&&
      signature.length===3&&JSON.stringify(signature)==='[[1,11,20],[3,10,20],[4,10,150]]'&&
      sourceEffectFields(reward).every(x=>!x.linkedId&&!x.conditions.length&&!x.tags.length))
      return {hpPercent:20,ap:20,ct:15,remaining:row.value,source:skill.name,sourceId:skill.id};
  }
  const mastery=resolvedMasterAbility(member.items?.unit,skills);
  const masteryId=mastery?.id, effectId=mapOpeningMasteryRecovery[masteryId], effect=effects[effectId];
  if(effectId&&mastery?.data?.type===3&&!mastery.conditions&&mastery.effectIds?.self?.includes(effectId)&&
    effect?.data&&!effect.conditions&&!effect.data.conds?.length&&!effect.data.continues?.length){
    const rows=sourceEffectFields(effect);
    const grant=mapMultiHitRecoveryGrant(rows,effect.data,skills,effects,mastery.description,{opening:true});
    if(grant)return {hpPercent:grant.hpPercent,ap:grant.ap,remaining:grant.charges,source:mastery.name,sourceId:masteryId};
  }
  if(!(member.supports??[]).some(s=>s?.id==='SK_LW_EC_GRSR_04_C_02B'))return null;
  const skill=skills['SK_LW_EC_GRSR_04_C_02B'];
  if(skill?.data?.type!==3||skill.conditions)return null;
  const id='BUFF_LW_EC_GRSR_04_C_02B_1';
  const record=(skill.effectIds?.self??[]).includes(id)?effects[id]:null;
  if(!record?.data||record.conditions||record.data.continues?.length)return null;
  const fields=sourceEffectFields(record).filter(row=>row.type===558);
  const grant=mapMultiHitRecoveryGrant(fields,record.data,skills,effects,skill.description,{opening:true});
  return grant?{hpPercent:grant.hpPercent,ap:grant.ap,remaining:grant.charges,source:skill.name}:null;
}
// 243/244 check damage taken as a share of Max HP, not remaining HP.
function mapImpactDamageHeal(row,b,skills,effects,description){
  const text=String(description??'');
  const match=text.match(/when taking (?:Dmg|damage) of (30|40)% or more of Max HP/i);
  if(!match||row.type!==551||row.calc!==30||!row.linkedId||row.conditions.length||row.tags.length||
    b.timing!==2||b.rate!==200||b.turn!==9999||b.chktiming!==1||b.chktgt||b.continues?.length||
    ![2,3].includes(row.value)||!text.slice(match.index+match[0].length).includes('('+row.value+' time'))return null;
  const child=skills[row.linkedId],d=child?.data,ids=child?.effectIds?.target??[];
  if(!d||d.target!==0||d.selfsel!==1||d.timing!==0||d.eff_type!==4||d.range_l||d.eff_l||
    d.cost_ap||d.cost_mp||d.barrier||d.move||d.strength?.length||child.conditions||child.effectIds?.self?.length||ids.length!==1)return null;
  const buff=effects[ids[0]],data=buff?.data,fields=sourceEffectFields(buff),[heal]=fields;
  const threshold=Number(match[1]);
  if(!data||buff.conditions||data.timing!==2||data.chktiming!==1||data.turn||data.chktgt||data.continues?.length||
    ![undefined,null,100].includes(data.rate)||fields.length!==1||heal.type!==1||heal.calc!==11||
    heal.conditions.length!==1||heal.conditions[0]!==240+threshold/10||heal.tags.length||heal.linkedId||
    !Number.isInteger(heal.value)||heal.value<1||heal.value>100)return null;
  return {op:'grant-post-event',linkedId:row.linkedId,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,
    trigger:{event:'damage-max-hp-share',threshold,inclusive:true,key:row.linkedId,charges:row.value,
      payload:{kind:'heal-percent',amount:heal.value}}};
}
function mapPostEventStep(row,b,skills,effects,description=''){
  if(![514,560].includes(row.type)||row.calc!==30||!row.linkedId||
    row.conditions.length||row.tags.length||b.rate!==200||b.timing!==2)return null;
  const repeated=mapOneShotHitEffects(row,b,skills,effects,description)??mapRepeatedDamageTrigger(row,b,skills,effects,description);
  if(repeated)return repeated;
  const koSeal=/when self is KO.d[^.]*seals enemies. Courage removal for 3 turns/i.test(description)
    ?mapGlobalKoSeal(row,b,skills,effects):null;
  if(koSeal)return {op:'grant-post-event',trigger:{event:'ko',key:row.linkedId,side:'enemy',mutations:[koSeal],turns:null}};
  const child=skills[row.linkedId], d=child?.data, ko=row.type===560;
  const ids=child?.effectIds?.target??[];
  const side=d?.target===0?'self':d?.eff_s===100&&d.target===10?'ally':d?.eff_s===100&&d.target===11?'enemy':null;
  if(!side||!ko&&side!=='self'||!d||d.timing!==0||d.range_l||d.cost_ap||d.cost_mp||d.barrier||
    d.strength?.length||d.move||child.conditions||child.effectIds?.self?.length||!ids.length)return null;
  if(ko?(b.chktiming!==0||![1,9999].includes(row.value)):(row.value!==1||b.chktiming!==1))return null;
  const mutations=[], hpThreshold=archiveDamageThreshold(description);
  // The archive uses 9999 for a listener held until it fires, e.g.
  // Emergency Meditation. Require the explicit single damage-triggered use.
  const untilTriggered=!ko&&b.turn===9999&&hpThreshold&&/\(1 time(?:\(s\))?\)/i.test(description);
  let threshold=null;
  for(const id of ids){
    const buff=effects[id],data=buff?.data, fields=sourceEffectFields(buff);
    if(!data||data.timing!==2||data.chktgt||data.continues?.length||!fields.length)return null;
    for(const field of fields){
      const {type,calc,value,conditions,tags,linkedId,turns}=field;
      if(tags.length||linkedId||(ko?conditions.length!==0:conditions.length!==1))return null;
      if(!ko){
        const numericThreshold=(conditions[0]-200)*10;
        if(!Number.isInteger(numericThreshold)||numericThreshold<10||numericThreshold>90||
          (threshold!==null&&threshold!==numericThreshold)||
          (hpThreshold?hpThreshold.amount!==numericThreshold:numericThreshold!==10))return null;
        threshold=numericThreshold;
      }
      if(type===1&&calc===11&&!turns&&Number.isInteger(value)&&value>=1&&value<=100){
        mutations.push({kind:'heal-percent',value});continue;
      }
      if(type===4&&calc===10&&!turns&&Number.isInteger(value)&&value>=1&&value<=1000){
        mutations.push({kind:'ct',value:value/10});continue;
      }
      if([2,3].includes(type)&&[10,11].includes(calc)&&!turns&&Number.isInteger(value)&&value>=1&&
        value<=(calc===11?100:999)){mutations.push({kind:'resource-restore',pool:type===2?'tp':'ap',value,percent:calc===11});continue;}
      if(type===112&&calc===30&&!turns){mutations.push({kind:'quicken'});continue;}
      if(type===113&&calc===30&&!turns){mutations.push({kind:'courage'});continue;}
      // A global allied KO child grants an ordinary one-use Reraise to
      // living allies. A same-hit revival of the provider is a separate
      // unresolved event boundary, not a committed KO.
      if(ko&&side==='ally'&&type===104&&calc===11&&!data.turn&&data.rate===200&&data.chktiming===0&&
        Number.isInteger(value)&&value>=1&&value<=100){mutations.push({kind:'reraise',value});continue;}
      const timed=mapSimpleTimedBuffRow({...field,conditions:[]},data);
      if(timed?.status==='stat'&&!timed.percent){mutations.push({kind:'stat',key:timed.key,value:timed.amount,turns:timed.turns,name:timed.name});continue;}
      return null;
    }
  }
  // Leave the existing immediate one-shot heal handlers intact. This wider
  // threshold path covers resource/CT payloads (and their supported siblings).
  const oneShotHealth=untilTriggered&&ids.length===1&&mutations.length===1&&
    mutations[0].kind==='heal-percent';
  if(!ko&&threshold!==10&&!oneShotHealth&&!mutations.some(step=>step.kind==='resource-restore'||step.kind==='ct'))return null;
  return {op:'grant-post-event',trigger:{event:ko?'ko':'low-hp',threshold,inclusive:hpThreshold?.inclusive??true,
    ...(hpThreshold&&!ko?{hpLossEvent:true}:{}),key:row.linkedId,side,mutations,turns:oneShotHealth?null:row.turns}};
}
// This pair of child records is a single self reaction with one shared use,
// not one independent HP use and one independent AP use.
function mapMultiHitRecoveryGrant(fields,b,skills,effects,description,{opening=false}={}){
  const hpOnly=fields.length===1&&(opening?mapOpeningRecoveryChildren.includes(fields[0].linkedId):
    ['SK_LW_LAN_S_2_ELDE_B','SK_LW_EC_TIM_A_02_B_EN'].includes(fields[0].linkedId))&&
    /recovers a set percentage of HP \(S\) when taking 2\+ instances of damage at once \(3 time\(s\)\)/i.test(description??'');
  const hpAndAp=fields.length===2&&
    /recovers? .*HP \(S\) and AP when taking 2\+ instances of damage at once \(3 time\(s\)\)/i.test(description??'');
  if(!(hpOnly||!opening&&hpAndAp)||b.timing!==(opening?0:2)||b.chktiming!==1||b.chktgt||b.rate!==200||b.turn!==9999)return null;
  const payload={};
  for(const row of fields){
    if(row.type!==558||row.calc!==30||row.value!==3||!row.linkedId||row.conditions.length||row.tags.length)return null;
    const child=skills[row.linkedId],d=child?.data;
    if(!d||d.type!==1||d.target!==0||d.timing!==0||d.eff_type!==10||d.selfsel!==1||
      d.barrier||d.cost_ap||d.cost_mp||d.strength?.length||d.move||d.range_l||d.eff_l||
      child.conditions||child.effectIds?.self?.length||child.effectIds?.target?.length!==1)return null;
    const buff=effects[child.effectIds.target[0]],data=buff?.data,rows=sourceEffectFields(buff);
    if(rows.length!==1||!data||buff.conditions||data.timing!==2||data.chktiming!==1||
      data.chktgt||data.turn||data.rate!=null&&data.rate!==100||data.continues?.length)return null;
    const effect=rows[0],kind=effect.type===1&&effect.calc===11&&effect.value===30?'hp':
      effect.type===3&&effect.calc===10&&effect.value===10?'ap':null;
    if(!kind||Object.hasOwn(payload,kind)||effect.linkedId||effect.conditions.length||effect.tags.length)return null;
    payload[kind]=effect.value;
  }
  return payload.hp&&(hpOnly?!payload.ap:payload.ap)?{op:'grant-multi-hit-recovery',hpPercent:payload.hp,ap:payload.ap??0,charges:3,
    sourceType:558,sourceCalc:30,sourceValue:3,linkedIds:fields.map(row=>row.linkedId)}:null;
}
// This is a charged listener, not Spikes already active when casting Chaos Charge.
function mapMultiHitSpikeGrant(fields,b,skills,description){
  const [row]=fields;
  if(fields.length!==1||b.timing!==2||b.chktiming!==1||b.chktgt||b.rate!==200||b.turn!==9999||
    row.type!==558||row.calc!==30||row.value!==3||row.linkedId!=='SK_F13L_SNOW_S_2_B'||
    row.conditions.length||row.tags.length||
    !/Spikes \(2 times\) when taking 2\+ instances of damage at once \(3 time\(s\)\)/i.test(description??''))return null;
  const child=skills[row.linkedId],d=child?.data, shield=d?.barrier;
  if(!d||d.type!==1||d.target!==0||d.timing!==0||d.eff_type!==1||d.selfsel!==1||
    d.cost_ap||d.cost_mp||d.strength?.length||d.move||d.range_l||d.eff_l||child.conditions||
    child.effectIds?.self?.length||child.effectIds?.target?.length||
    shield?.type!==9||shield.tar!==1||shield.val!==2||shield.scut!==30||shield.ecut!==50||
    shield.sref!==30||shield.eref!==60)return null;
  return {op:'grant-multi-hit-spikes',charges:row.value,scope:'all',hits:shield.val,
    reduction:shield.ecut,returnRate:shield.eref,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,
    linkedIds:[row.linkedId]};
}
// Battle Bravery is a resource, not a timed debuff. The archive and
// firsthand tests agree on the loss, but disagree on the roll formula.
function mapDirectBraveryLoss(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||d.type!==1||d.timing!==0||d.eff_type!==5||d.target!==12||
    d.range_s!==1||d.range_l!==3||d.range_h!==1||d.eff_s!==0||d.eff_l!==1||d.eff_h!==0||
    d.strength?.length||record.conditions||d.selfsel||d.invtag?.length||d.move||d.kback||d.pierce||d.barrier||d.reftar||
    record.effectIds?.self?.length||record.effectIds?.target?.length!==1||
    !/^Chance of lowering Bravery of targets within range\.$/i.test(record.description??''))return null;
  const [sourceId]=record.effectIds.target,buff=effects[sourceId],b=buff?.data,rows=sourceEffectFields(buff),[row]=rows;
  if(!b||buff.conditions||b.timing!==2||b.chktiming!==0||b.chktgt||b.continues?.length||b.turn||b.rate!==25||
    rows.length!==1||row.type!==181||row.calc!==1||row.value!==-43||row.conditions.length||row.tags.length||row.linkedId)return null;
  return {kind:'status',targetSide:'any',affectedSide:'any',allowSelf:false,allowAffectSelf:false,tileAim:true,
    manualStatus:{key:'bravery-loss',name:'Bravery loss'},effectsFullyModeled:false,
    unmodeledEffects:['Whether the Bravery-loss roll is flat or Faith-scaled','Chicken turn behavior after dropping below 10 Bravery'],
    effectsPlan:[{op:'lower-bravery',recipient:'affected',timing:'on-resolve',amount:row.value,sourceId,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value}]};
}
// A two-condition SkillExc links a single DEF break to either status.
function mapDirectEitherStatusBreak(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.ap!==0||d.type!==1||d.timing!==0||
    d.eff_type!==5||d.target!==12||d.selfsel||d.reftar||d.eff_l||d.eff_dst||d.line||d.range_m||
    d.move||d.pierce||d.kback||d.barrier||d.hp_cost||d.selectable_target_num>1||
    d.invtag?.length||record.conditions||record.liveBalance?.confirmedEffects?.length||
    record.effectIds?.self?.length||record.effectIds?.target?.length!==2||
    !/^Chance of inflicting status ailments \(Immobilize\/Disable\) on target for 3 turns & additional effect: lowers DEF while immobilized\/disabled\.$/i.test(record.description??''))return null;
  const [strength]=d.strength??[];
  if(d.strength?.length!==1||strength.type!==100||strength.formula!==5||strength.dst!==21||
    strength.calc!==0||strength.val1!==1||strength.rate1!==100)return null;
  const [conditions,childIds]=(typeof mapStatusLinkedIndex==='undefined'?{}:mapStatusLinkedIndex)[strength.exc]??[];
  const [statusId,breakId]=record.effectIds.target;
  if(!Array.isArray(conditions)||conditions.join(',')!=='99,100'||childIds?.length!==1||childIds[0]!==breakId)return null;
  const packets=record.effectIds.target.map(sourceId=>{
    const buff=effects[sourceId],b=buff?.data,rows=sourceEffectFields(buff);
    return b?.timing===2&&!b.chktgt&&!b.continues?.length&&!buff.conditions&&rows.length&&
      rows.every(r=>!r.linkedId&&!r.conditions.length&&!r.tags.length)?{b,rows}:null;
  });
  if(!packets.every(Boolean))return null;
  const [status,def]=packets,[row]=def.rows;
  if(status.b.chktiming!==2||status.b.rate!==25||status.b.turn!==3||
    status.rows.map(r=>[r.type,r.calc,r.value??''].join(':')).join(',')!=='99:30:,100:30:'||
    def.b.chktiming||def.b.turn||def.b.rate!=null||def.rows.length!==1||row.type!==22||row.calc!==1||row.value!==-30)return null;
  const ailments=status.rows.map(r=>({key:mapLinkedStatuses[r.type],name:damageAilments[r.type][1],turns:r.turns,sourceId:statusId}));
  const gates=ailments.map(r=>r.key);
  return {kind:'status',targetSide:'any',affectedSide:'any',allowSelf:false,allowAffectSelf:false,
    manualStatus:ailments[0],manualAilments:ailments,holdExistingAilmentGate:gates,holdLinkedDebuffRes:true,
    ailmentConditionOnlyExc:strength.exc,
    effectsPlan:[...ailments.map(ailment=>({op:'apply-ailment',recipient:'affected',timing:'on-resolve',ailment,linked:[]})),
      {op:'apply-status-linked',recipient:'affected',timing:'on-resolve',gate:gates,sourceId:breakId,
        sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,
        effect:{status:'stat',key:'def',name:'DEF',amount:row.value,percent:false,turns:null,probability:100}}],
    effectsFullyModeled:false,unmodeledEffects:['Existing Immobilize/Disable and their interaction with a new Confine',
      'DEF Down interaction with active Debuff Resistance','Whether the two status rolls share randomness']};
}
// Direct non-damaging applications use a status outcome, never an attack roll.
function mapDirectLinkedAilment(record,d,effects,meta){
  const line=d.pierce===1&&d.line===1&&[0,1].includes(d.range_s)&&!d.range_w&&!d.eff_l;
  const prose=record.description??'';
  // The owner confirmed selected-panel aim for the archive's height Disable
  // footprint, not the localized around-self wording.
  const [strength]=d.strength??[], modulus=prose.match(/inflicting Disable[^.]*Height is a multiple of (2|3)\./i);
  const heightDisable=d.strength?.length===1&&strength.type===72&&strength.formula===22&&strength.dst===8&&strength.calc===0&&
    strength.rate1===20&&strength.rate2===0&&!strength.exc&&modulus&&strength.val1===Number(modulus[1])&&
    d.range_s===1&&d.range_l===4&&d.range_h===5&&d.eff_s===1&&d.eff_l===2&&d.eff_h===1&&d.target===12
    ?{mode:'multiple',by:strength.val1,bonus:strength.rate1}:null;
  const centeredConfusion=d.target===1&&d.selfsel===1&&!d.range_l&&d.eff_s===0&&d.eff_l===1&&
    !d.strength?.length&&/^Chance of inflicting Confusion to targets within area around self for 3 turns\.$/i.test(prose);
  // Poison Mist resolves from the origin, then uses a separately aimed
  // exact panel. Its displayed move effect does not spend the movement lane.
  const originPoison=meta.cast==='instant'&&d.target===1&&d.selfsel===1&&d.timing===0&&
    d.move?.type===3&&d.move.flock===1&&!d.move.ismov&&d.range_s===1&&d.range_l===4&&d.range_h===1&&
    d.eff_s===1&&d.eff_l===2&&d.eff_h===1&&!d.strength?.length&&!d.reftar&&
    /^Chance of inflicting Poison on targets within area around self for 3 turns, then moves user to target panel\.$/i.test(prose);
  // The archive proves the Sleep payload but public observations do not
  // reconcile with the precise action-count coefficients. Keep that roll
  // manual, as for other variable status rates without an exact formula.
  const actionCountSleep=meta.cast==='instant'&&d.target===1&&d.selfsel!==1&&d.timing===0&&d.reftar===1&&
    d.range_s===1&&d.range_l===4&&d.range_h===2&&d.eff_s===0&&d.eff_l===1&&d.eff_h===0&&
    d.strength?.length===1&&strength.type===50&&strength.formula===1&&strength.dst===8&&strength.calc===0&&
    strength.val1===6&&strength.rate1===24&&!strength.exc&&
    /^Chance of inflicting Sleep on targets within range excluding self for 3 turns & increased chance of effect for fewer actions taken in battle\.$/i.test(prose);
  const twoToad=d.selectable_target_num===2&&d.target===12&&d.eff_type===5&&d.reftar===1&&
    d.ct_lock===1&&d.ct_type===1&&meta.cast==='pending'&&d.range_s===1&&d.range_l===4&&d.range_h===2&&!d.eff_l&&
    /^Chance of inflicting Toad on up to 2 targets for 3 turns\.$/i.test(prose);
  const twoStop=d.selectable_target_num===2&&d.target===12&&d.eff_type===5&&!d.reftar&&!d.line&&!d.range_m&&!d.selfsel&&
    meta.cast==='instant'&&meta.tp===20&&meta.ap===0&&d.count===3&&d.type===1&&d.timing===0&&
    d.range_s===1&&d.range_l===4&&d.range_h===1&&!d.eff_l&&!d.range_w&&!d.hp_cost&&
    !d.strength?.length&&!record.liveBalance?.confirmedEffects?.length&&
    /^Chance of inflicting Stop on up to (?:2|two) targets\.$/i.test(prose);
  // Countdown has one independent caster grant, plus two target stat
  // children attached to the newly inflicted Doom.
  const [selfId]=record.effectIds?.self??[], selfBuff=effects[selfId], selfData=selfBuff?.data;
  const selfRows=sourceEffectFields(selfBuff), [selfRow]=selfRows;
  const doomDuration=Number(prose.match(/^Chance of inflicting Doom on target \(KO['’]d in ([34]) turns\) & additional effect: significantly lowers ATK\/MAG while Doom is in effect & raises own Move by 1 for 3 turns\.$/i)?.[1]);
  const [doomGate]=d.strength??[];
  const countdown=doomDuration&&d.target===12&&d.type===1&&d.timing===0&&d.eff_type===5&&
    meta.cast==='instant'&&meta.tp===20&&meta.ap===0&&d.count===4&&!d.selfsel&&
    !d.eff_l&&d.range_s===0&&d.range_l===1&&d.range_h===1&&record.effectIds?.self?.length===1&&
    d.strength?.length===1&&doomGate.type===100&&doomGate.formula===5&&doomGate.dst===21&&
    doomGate.calc===0&&doomGate.val1===1&&doomGate.rate1===100&&doomGate.exc==='SKE_LW_MNK_S_4'&&
    selfId==='BUFF_LW_MNK_S_4_S'&&selfRows.length===1&&!selfBuff?.conditions&&selfData.timing===2&&
    selfData.chktiming===2&&!selfData.chktgt&&selfData.rate==null&&!selfData.continues?.length&&
    selfRow.type===28&&selfRow.calc===1&&selfRow.value===1&&selfRow.turns===3
    ?mapSimpleTimedBuffRow(selfRow,selfData,'caster'):null;
  if(meta.unsupported&&!(line&&meta.unsupported==='Through-target attacks require a separate line-resolution rule.')||
    !(meta.cast==='instant'||meta.cast==='pending'&&d.ct_lock===1)||d.eff_type!==5||!([11,12].includes(d.target)||centeredConfusion||originPoison||actionCountSleep)||
    d.selectable_target_num>1&&!twoToad&&!twoStop||d.move&&!originPoison||d.kback||d.pierce&&!line||d.barrier||d.invtag?.length||record.conditions||record.effectIds?.self?.length&&!countdown)return null;
  const linked=mapStatusLinkedPlan(d,effects,record);
  if(countdown&&(linked.plan.length!==2||![21,23].every(type=>linked.plan.some(step=>
    step.gate==='doom'&&step.sourceType===type&&step.sourceCalc===2&&step.sourceValue===-60))))return null;
  if(!heightDisable&&!actionCountSleep&&(d.strength??[]).some(row=>!linked.consumed.has(row)))return null;
  const linkedStop=d.target===12&&d.ct_type===1&&d.ct_lock===1&&meta.cast==='pending'&&
    !d.eff_l&&d.reftar===1&&linked.plan.length===1&&linked.plan[0].gate==='stop'&&
    linked.plan[0].sourceType===311&&linked.plan[0].sourceCalc===1&&linked.plan[0].sourceValue===-20&&
    /^Chance of inflicting Stop on target & additional effect: lowers Area Attack Res while stopped\.$/i.test(prose);
  const chargedStop=d.ct_type===1&&d.ct_lock===1&&meta.cast==='pending'&&meta.castSpeed===280&&
    meta.tp===22&&d.count===3&&d.range_h===2;
  const instantStop=!d.ct_type&&meta.cast==='instant'&&meta.tp===26&&d.count===4&&d.range_h===1;
  const areaStop=d.target===12&&(chargedStop||instantStop)&&meta.ap===0&&d.type===1&&d.timing===0&&
    d.range_s===1&&d.range_l===3&&d.eff_s===0&&d.eff_l===1&&d.eff_h===1&&
    d.reftar===1&&!d.selfsel&&!d.strength?.length&&!linked.plan.length&&
    /^Chance of inflicting Stop on targets within range\.$/i.test(prose);
  const ids=[...new Set((record.effectIds?.target??[]).filter(id=>!linked.sources.has(id)))];
  const ailments=[];
  // Owner-confirmed: each status in this archived wrapper rolls separately.
  // Do not infer the same rule for other multi-status wrappers or a winner
  // when the two rolls both succeed.
  const parallelControl=d.target===12&&d.type===1&&d.timing===0&&meta.cast==='instant'&&
    meta.tp===19&&meta.ap===0&&d.count===4&&d.range_s===1&&d.range_l===4&&d.range_h===2&&
    !d.eff_l&&!d.selfsel&&d.reftar===1&&!d.line&&!d.eff_dst&&!d.strength?.length&&
    !record.liveBalance?.confirmedEffects?.length&&ids.length===1&&
    /^Chance of inflicting status ailments \(Paralysis\/Confusion\) on target for 3 turns\.$/i.test(prose);
  if(countdown&&(ids.length!==1||ids[0]!==({3:'BUFF_LW_EC_MNK_C_03B',4:'BUFF_LW_MNK_S_4_T'})[doomDuration]))return null;
  for(const id of ids){
    const buff=effects[id],b=buff?.data,fields=sourceEffectFields(buff);
    if(!b||b.timing!==2||b.chktgt||b.continues?.length||!(b.rate>0&&b.rate<=100)||!fields.length)return null;
    if(parallelControl&&(buff.conditions||b.rate!==25||b.chktiming!==2||
      fields.map(row=>[row.type,row.calc,row.value??'',row.turns].join(':')).join(',')!=='88:30:80:3,89:30::3'))return null;
    for(const row of fields){
      const directParalysis=parallelControl&&row.type===88||row.type===88&&fields.length===1&&ids.length===1&&d.target===12&&
        b.rate===25&&b.chktiming===2&&row.turns===3&&row.value===80&&
        /^Chance of inflicting Paralysis on targets?(?: within range)? for 3 turns\.$/i.test(prose);
      const directStop=(linkedStop||areaStop||twoStop)&&row.type===97&&fields.length===1&&ids.length===1&&
        b.rate===25&&b.chktiming===10&&b.turn===30&&(!twoStop||row.value==null&&row.turns===30&&!buff.conditions&&!linked.plan.length);
      if((areaStop||twoStop)&&!directStop)return null;
      if(countdown&&(fields.length!==1||row.type!==102||row.value!==doomDuration||b.rate!==50||b.turn!==doomDuration+1||b.chktiming!==1))return null;
      const directPoison=originPoison&&row.type===84&&fields.length===1&&ids.length===1&&
        row.calc===21&&row.value===15&&row.turns===3&&b.rate===50&&b.chktiming===2;
      if(originPoison&&!directPoison)return null;
      if(actionCountSleep&&(fields.length!==1||ids.length!==1||row.type!==86||b.rate!==25||b.chktiming!==2||row.turns!==3))return null;
      if(!directPoison&&(!directStop&&!directParalysis&&![85,86,87,89,90,92,96,98,99,100,102].includes(row.type)||row.calc!==30)||row.conditions.length||row.tags.length||row.linkedId||
        heightDisable&&(row.type!==100||b.rate!==15||b.chktiming!==2||fields.length!==1||ids.length!==1)||twoToad&&(row.type!==92||b.rate!==25||b.chktiming!==2||fields.length!==1||ids.length!==1)||centeredConfusion&&row.type!==89)return null;
      const key=mapLinkedStatuses[row.type],name=damageAilments[row.type]?.[1];
      if(!key||!name)return null;
      const turns=row.type===102?row.value:row.turns;
      if(!Number.isInteger(turns)||turns<1||turns>(directStop?30:10)||ailments.some(a=>a.key===key))return null;
      ailments.push({key,name,turns,...(parallelControl?{sourceId:id}:{}),...(directStop?{clock:'ticks'}:{}),...(directParalysis||directPoison?{potency:row.value}:{})});
    }
  }
  if(!ailments.length||linked.plan.some(step=>!ailments.some(a=>a.key===step.gate)))return null;
  const partial=[...linked.missing,...(linked.plan.some(step=>step.gate==='charm'&&step.sourceId==='BUFF_LW_LATH_02_S_4_3')?['Charm reapplication']:[]),...ailments.flatMap(a=>({charm:['Charmed turn allegiance and AI'],
    confusion:['Confused-unit automatic actions'],paralysis:['Paralysis movement/action roll and timing'],toad:['Whether Frog Lick changes weapon range or attack type'],blind:['Blind-specific accuracy scaling'],silence:['Silence command restrictions']})[a.key]??[]),
    ...(heightDisable&&d.reftar===1?['Competing Reflect grants or Reflect already on the original caster']:[]),
    ...((centeredConfusion||twoToad||linkedStop||areaStop)&&d.reftar===1?['Reflect on this status spell']:[]),
    ...(linkedStop?['Charge target moves outside the original cast range']:[]),
    ...(areaStop&&chargedStop?['Charged area when the caster or any recipient moves or changes eligibility']:[]),
    ...(actionCountSleep?['Exact Sleep chance by caster action count','Reflect on this status spell']:[]),
    ...(parallelControl?['Reflect on this status spell','Paralysis and Confusion landing together or overlapping an active status']:[]),
    ...(twoToad?['Charged target eligibility after KO and revival','Toad applied to a target already in Toad']:[])];
  return {kind:'status',targetSide:centeredConfusion?'self':d.target===11?'enemy':'any',allowSelf:!centeredConfusion&&d.selfsel===1,allowAffectSelf:!centeredConfusion&&d.selfsel===1,
    ...(centeredConfusion?{affectedSide:'any',casterAttackArea:true}:{}),
    ...(twoToad?{followLockedUnits:true}:{}),
    ...(parallelControl?{holdStatusReflect:true,holdPairedAilments:['paralysis','confusion']}:{}),
    ...(linked.plan.some(step=>step.gate==='charm'&&step.sourceId==='BUFF_LW_LATH_02_S_4_3')?{holdStatusRefresh:'charm'}:{}),
    ...(areaStop?{affectedSide:'any',holdChangedArea:chargedStop,holdStatusReflect:true}:{}),
    ...(actionCountSleep?{tileAim:true,affectedSide:'any',allowAffectSelf:false}:{}),
    ...(originPoison?{affectedSide:'any',allowSelf:false,allowAffectSelf:false,landingSupport:{landOnly:true,height:d.range_h,effectBeforeLanding:true,allowsImmobilized:true}}:{}),...(heightDisable?{tileAim:true,heightStatusCurve:heightDisable,...(d.reftar===1?{reflectStatusAreaToCaster:true}:{})}:{}),
    ...(line?{unsupported:null,directionalLine:true,throughTarget:true,requiresLineCheck:false}:{}),
    manualStatus:ailments[0],manualAilments:ailments,effectsFullyModeled:!partial.length,...(partial.length?{unmodeledEffects:partial}:{}),
    effectsPlan:[...ailments.map(ailment=>({op:'apply-ailment',recipient:'affected',timing:'on-resolve',ailment,linked:linked.plan.filter(step=>step.gate===ailment.key)})),
      ...(countdown?[{op:'apply-timed',recipient:'caster',timing:'on-resolve',effect:countdown,sourceId:selfId,sourceType:28,sourceCalc:1,sourceValue:1}]:[])]};
}
function mapGrantedOnHitSeal(row,b){
  const [lane,sealTurns]=mapGrantedSealIndex[row.linkedId]??[];
  if(row.type!==509||row.calc!==30||row.value!==1||b.timing!==2||b.chktiming!==2||b.rate!==200||
    row.conditions.length||row.tags.length||!row.turns||!lane||!sealTurns)return null;
  return {op:'grant-on-hit-seal',lane,turns:row.turns,sealTurns,linkedId:row.linkedId};
}
function mapGrantedRemovalStep(row,b){
  if(row.type!==509||row.calc!==30||row.value!==1||b.timing!==2||b.chktiming!==2||b.rate!==200||
    row.conditions.length||row.tags.length||!row.turns)return null;
  const [timing,lanes]=mapGrantedRemovalIndex[row.linkedId]??[];
  return lanes?.length?{op:'grant-attack-removals',removalTiming:timing,lanes,turns:row.turns,linkedId:row.linkedId}:null;
}
function mapGrantedDebuffStep(row,b){
  const child=mapGrantedDebuffIndex[row.linkedId];
  if(row.type!==509||row.calc!==30||row.value!==1||b.timing!==2||b.chktiming!==2||b.rate!==200||
    b.chktgt||b.continues?.length||row.conditions.length||row.tags.length||!row.turns||!child?.length)return null;
  return {op:'grant-attack-debuff',linkedId:row.linkedId,turns:row.turns,rows:child};
}
function mapCriticalResourceStep(row,b){
  const child=mapCriticalResourceIndex[row.linkedId];
  if(row.type!==509||row.calc!==30||row.value!==1||b.timing!==2||b.chktiming!==2||b.rate!==200||
    b.chktgt||b.continues?.length||row.conditions.length||row.tags.length||![3,4].includes(row.turns)||!child)return null;
  const [pool,amount]=child;
  return {op:'grant-attack-critical-resource',linkedId:row.linkedId,turns:row.turns,pool,amount};
}
// A seal prevents the named operation; the same decoder feeds direct
// and bestowed seals. The Remove All Buffs tuple is one named operation.
function mapArchiveSealRows(fields,d){
  const types=new Set(fields.filter(f=>f.calc===30&&!f.linkedId&&!f.conditions.length&&!f.tags.length&&
    f.value==null&&Number.isInteger(f.turns)&&f.turns>=1&&f.turns<=6).map(f=>f.type));
  const broad=[539,544,545,546].every(type=>types.has(type));
  const debuffCleanse=[568,569,570,571,572].every(type=>types.has(type));
  const lanes={529:'barrier:physical',531:'barrier',538:'apply-debuffs',539:'dispel',540:'courage',541:'reraise',
    542:'protect',543:'shell',544:'haste',553:'followUp',557:'spikeBreak',567:'hpAbsorption'};
  return fields.flatMap(row=>{
    if(!types.has(row.type)||row.calc!==30||row.value!=null||row.linkedId||row.conditions.length||row.tags.length||
      row.turns<1||row.turns>6)return [];
    const lane=lanes[row.type]??(broad&&[545,546].includes(row.type)?'dispel':debuffCleanse&&row.type>=568&&row.type<=572?'debuffs':null);
    if(!lane)return [];
    return [{lane:broad&&row.type===544?'dispel':lane,turns:row.turns,type:row.type}];
  });
}
// An ally aura grants a contact effect; it does not directly seal anyone
// in the provider's area. Only the exact nested archive phase is decoded.
function mapArchiveAllyAuraSeals(row,b,skills,effects,links){
  if(row.type!==526||row.calc!==30||row.value!=null||!row.linkedId||
    row.conditions.length||row.tags.length||row.turns!==4||b.rate!==200||b.timing!==2||b.chktiming!==2)return null;
  const linked=skills[row.linkedId],d=linked?.data,ids=linked?.effectIds?.target??[];
  if(!d||d.type!==1||d.timing!==0||d.eff_type!==4||d.target!==10||d.range_l||
    d.eff_s!==1||d.eff_l!==4||d.eff_h!==2||d.eff_dst||d.move||d.selectable_target_num>1||
    d.barrier||d.cost_ap||d.cost_mp||d.strength?.length||linked.conditions||linked.effectIds?.self?.length||ids.length!==1)return null;
  const source=effects[ids[0]]??links?.linkedBuffs?.[ids[0]],mid=source?.data,fields=sourceEffectFields(source),[grant]=fields;
  if(!mid||source.conditions||mid.timing!==20||mid.rate!==200||mid.chktgt||mid.chktiming||mid.turn||mid.continues?.length||
    fields.length!==1||grant.type!==509||grant.calc!==30||grant.value!==1||!grant.linkedId||
    grant.conditions.length||grant.tags.length||grant.turns)return null;
  const target=effects[grant.linkedId]??links?.linkedBuffs?.[grant.linkedId],packet=target?.data,rows=sourceEffectFields(target);
  if(!packet||target.conditions||packet.timing!==2||packet.chktiming!==2||packet.rate!==200||packet.turn!==3||
    packet.chktgt||packet.continues?.length||!rows.length||rows.some(r=>r.turns!==3))return null;
  const seals=mapArchiveSealRows(rows,packet),lanes=[...new Set(seals.map(seal=>seal.lane))];
  if(seals.length!==rows.length||lanes.length!==1)return null;
  return {op:'grant-aura',turns:row.turns,side:'ally',allowSelf:d.selfsel!==2,area:{shape:1,radius:d.eff_l,height:d.eff_h},
    grants:[],contactSeal:{lane:lanes[0],turns:packet.turn},linkedId:row.linkedId};
}
function mapDirectAttackSeals(record,d,effects,battle){
  if(battle.unsupported||battle.resourceDrain||d.type!==1||d.timing!==0||![2,3].includes(d.eff_type)||d.eff_dst||record.conditions||
    record.liveBalance?.confirmedEffects?.length||d.invtag?.length)return [];
  return (record.effectIds?.target??[]).flatMap(sourceId=>{
    const buff=effects[sourceId], b=buff?.data;
    if(!b||buff.conditions||b.chktgt||b.continues?.length||
      !(b.timing===1&&b.chktiming===1||b.timing===2&&b.chktiming===2)||
      ![undefined,null,100,200].includes(b.rate))return [];
    return mapArchiveSealRows(sourceEffectFields(buff),b).map(row=>({...row,sourceId,
      phase:b.timing===1?'before':'after'}));
  });
}
// Timing 1 on a bestowed child still requires a landed hit. These
// compound rows use check 1 on the parent, not the ordinary after-hit packet.
function mapArchiveBeforeContactSeals(row,b,links,description){
  if(row.type!==509||row.calc!==30||row.value!==1||b.timing!==2||b.chktiming!==1||b.rate!==200||
    b.chktgt||b.continues?.length||row.conditions.length||row.tags.length)return null;
  const child=links?.linkedBuffs?.[row.linkedId],d=child?.data,fields=sourceEffectFields(child);
  if(!d||child.conditions||d.timing!==1||d.chktiming!==1||d.chktgt||d.continues?.length||d.rate!==200||
    d.turn!==3||fields.some(f=>f.turns!==3||f.linkedId||f.conditions.length||f.tags.length))return null;
  const signature=fields.map(f=>[f.type,f.calc,f.value??''].join(':')).join(',');
  const barrier=row.turns===3&&signature==='531:30:'&&/effect on hit that seals target.s Barrier Destruction/i.test(description??'');
  const reraise=row.turns===4&&signature==='311:50:60,562:30:20,541:30:'&&
    /effect on hit that lowers target.s Area Attack Res by 60%, raises Magic Dmg Taken by Area \(20%\) and seals Reraise removal for 3 turns/i.test(description??'');
  if(!barrier&&!reraise)return null;
  const seals=mapArchiveSealRows(fields,d);
  if(seals.length!==1||seals[0].lane!==(barrier?'barrier':'reraise'))return null;
  return {op:'grant-on-hit-seal',lanes:[seals[0].lane],turns:row.turns,sealTurns:3,sealPhase:'before',linkedId:row.linkedId,
    ...(reraise?{heldRiders:['Area Attack Res crush (60%) on landed contact','Magic Dmg Taken by Area (20%) on landed contact']}: {})};
}
function mapArchiveGrantedSeals(row,b,links,description){
  const firstContact=row.linkedId==='BUFF_FF15_EC_ARNT_A_01_SEAL_EN'&&
    /pre-damage effect.*Protect\/Shell\/Courage Remove Sealing.*targets this unit wins first strike against/i.test(description??'');
  if(row.type!==509||row.calc!==30||row.value!==1||b.timing!==2||b.chktiming!==2||b.rate!==200||
    b.chktgt||b.continues?.length||row.conditions.length||row.tags.length||!Number.isInteger(row.turns)||row.turns<1||row.turns>6||
    !firstContact&&!/(?:on hit|on successful attacks|to successful attacks|when attacking|before attacking|on attack)/i.test(description??''))return null;
  const child=links?.linkedBuffs?.[row.linkedId],d=child?.data,fields=sourceEffectFields(child);
  if(!d||d.timing!==2||d.chktiming!==2||d.chktgt||d.continues?.length||d.rate!==200||!Number.isInteger(d.turn)||
    d.turn<1||d.turn>6||!fields.length||fields.some(f=>f.calc!==30||f.value!=null||f.turns!==d.turn||
    f.linkedId||f.conditions.length||f.tags.length))return null;
  const seals=mapArchiveSealRows(fields,d);
  if(seals.length!==fields.length)return null;
  const lanes=[...new Set(seals.map(seal=>seal.lane))];
  if(firstContact&&lanes.join(',')!=='protect,shell,courage')return null;
  return {op:'grant-on-hit-seal',lanes,turns:row.turns,sealTurns:d.turn,linkedId:row.linkedId,
    ...(firstContact?{firstContact:true,sealPhase:'before',unverified:'Aerial Supremacy: repeat contact, reversed first hit, or prior indirect contact'}:{})};
}
// Shared directly linked attack payloads: use the child, not the
// parent grant's duration or the order of English fragments.
function mapArchiveAttackPayload(row,b,links,description){
  if(row.type!==509||row.calc!==30||row.value!==1||b.timing!==2||b.chktiming!==2||b.rate!==200||
    b.chktgt||b.continues?.length||row.conditions.length||row.tags.length||!Number.isInteger(row.turns)||row.turns<1||row.turns>6||
    !/\b(?:on hit|on Critical Hit|on successful attacks|to successful attacks|before attacking|after attacking|on attack|to attacks|to own attacks|to own successful attacks|when using attack abilities|before a Critical Hit)\b/i.test(description??''))return null;
  const child=links?.linkedBuffs?.[row.linkedId],d=child?.data,fields=sourceEffectFields(child);
  if(!d||!fields.length||d.continues?.length)return null;
  const first=fields.length===1?fields[0]:null;
  // Linked distance bounds gate the per-panel incoming statistic. Keep
  // attack-local Corwell and persistent Jayden on the same damage lane.
  const distanceTaken=first&&{364:'physical',365:'magic'}[first.type];
  const distanceBounds=distanceTaken&&links?.distance?.[first.linkedId];
  if(distanceTaken&&distanceBounds?.reduce_dmg_dist_min===4&&distanceBounds.reduce_dmg_dist_max===7&&
    first.calc===1&&first.value===-8&&!first.conditions.length&&!first.tags.length&&d.timing===1&&d.rate==null&&
    /(?:Phys|Magic) Dmg Taken Up by Distance \(4-7 squares\)[^.;&]*before attacking/i.test(description??'')){
    const local=d.chktiming===6&&d.chktgt===1&&first.turns===1;
    const timed=d.chktiming===1&&!d.chktgt&&first.turns===3;
    if(local||timed)return {op:'grant-attack-debuff',linkedId:row.linkedId,turns:row.turns,
      rows:[[distanceTaken+'-taken-distance',(distanceTaken==='physical'?'Physical':'Magic')+' Dmg Taken Up by Distance',
        -first.value,first.turns,'before',false,local]]};
  }
  // Wider-area vulnerability is a typed incoming statistic, not a flat
  // move multiplier. These children differ only in attack-window vs timed.
  if(d.timing===1&&d.rate===200&&/Dmg Taken Up for Wider Attack Area[^.;&]*before attacking/i.test(description??'')&&
    fields.every(f=>[561,562].includes(f.type)&&f.calc===30&&Number.isSafeInteger(f.value)&&f.value>0&&
      f.value<=100&&!f.linkedId&&!f.conditions.length&&!f.tags.length)&&new Set(fields.map(f=>f.type)).size===fields.length){
    const local=d.chktiming===6&&d.chktgt===1&&d.turn===1;
    const timed=d.chktiming===1&&!d.chktgt&&Number.isSafeInteger(d.turn)&&d.turn>=1&&d.turn<=6;
    if((local||timed)&&fields.every(f=>f.turns===d.turn)){
      const approvedCurve=timed&&row.linkedId==='BUFF_LW_RYER_S_2B_T_2_EN1'&&d.turn===3&&
        fields.length===2&&fields.every(f=>f.value===15);
      return {op:'grant-attack-debuff',linkedId:row.linkedId,turns:row.turns,
        ...(!approvedCurve?{unverified:'Wider Attack Area Damage Taken Up: panel scaling coefficient and cap'}:{}),
        rows:fields.map(f=>[(f.type===561?'physical':'magic')+'-taken-wide'+(approvedCurve?'-curve':''),
          (f.type===561?'Physical':'Magic')+' Dmg Taken Up for Wider Attack Area',f.value,f.turns,'before',false,local])};
    }
  }
  // Both records modify the same Critical Dmg Res lane for this attack
  // only. Violet adds a critical gate; neither leaves a timed stat drop.
  if(first?.type===366&&first.calc===1&&d.timing===1&&d.rate==null&&!first.linkedId&&!first.tags.length&&
    Number.isSafeInteger(first.value)&&first.value<0&&first.value>=-100){
    const critOnly=d.chktiming===6&&d.chktgt===1&&first.turns===1&&first.conditions.join(',')==='23'&&
      /lowers target.s Critical Dmg Res before a Critical Hit/i.test(description??'');
    const ordinary=d.chktiming===1&&!d.chktgt&&first.turns==null&&!first.conditions.length&&
      /lowers target.s Critical Dmg Res before attacking/i.test(description??'');
    if(critOnly||ordinary)return {op:'grant-attack-debuff',linkedId:row.linkedId,turns:row.turns,
      rows:[['crit-dmg-res','Critical Dmg Res',first.value,1,critOnly?'before-critical':'before',false,true]]};
  }
  // Earth Build grants its own Courage. The linked target child supplies
  // two distinct chain-resistance lanes; neither is raw damage taken up.
  if(row.linkedId==='BUFF_LW_AILT_S_1_CH_EN'&&d.timing===1&&d.chktiming===6&&d.chktgt===1&&d.rate===200&&d.turn===3&&
    fields.map(f=>f.type).join(',')==='356,357'&&fields.every(f=>f.calc===1&&f.value===-50&&f.turns===3&&!f.linkedId&&!f.conditions.length&&!f.tags.length)&&
    /Courage on self.*While Courage:.*when using attack abilities.*Type Chain Res.*Elemental Chain Res/i.test(description??''))
    return {op:'grant-attack-debuff',linkedId:row.linkedId,turns:row.turns,requiresOwnCourage:true,recipientOverride:'caster',
      rows:[['type-chain-res','Type Chain Res',-50,3,'before',false,false],
        ['element-chain-res','Elemental Chain Res',-50,3,'before',false,false]]};
  // The embedded +Area Attack Res Piercing grant belongs to the acting
  // wearer for this attack window. No extra buff is left on them or a target.
  if(first?.type===369&&first.calc===1&&d.timing===1&&!d.chktgt&&[2,6].includes(d.chktiming)&&d.rate==null&&
    !first.linkedId&&!first.tags.length&&first.conditions.join(',')==='23'&&
    (d.chktiming===2&&first.turns==null||d.chktiming===6&&first.turns===1)&&[30,40].includes(first.value)&&
    /Area Attack Res Piercing Rate[^.&]*before attacking/i.test(description??''))
    return {op:'grant-attack-opening-stat',linkedId:row.linkedId,turns:row.turns,lane:'area-pen',
      stat:'Area Attack Res Piercing Rate',amount:first.value};
  if(first?.type===26&&first.calc===2&&d.timing===4&&!d.chktgt&&d.chktiming===1&&d.rate==null&&
    !first.linkedId&&!first.tags.length&&first.conditions.join(',')==='23'&&first.turns===3&&first.value===40&&
    /bestows AGI Up for 3 turns on Critical Hit/i.test(description??''))
    return {op:'grant-attack-caster-critical-stat',linkedId:row.linkedId,turns:row.turns,
      effect:{status:'stat',key:'spd',name:'AGI',amount:40,percent:true,turns:3,probability:100}};
  // Tag 101 binds Species Resistance to incoming Human attacks.
  // The same lane handles application before damage or after contact.
  if(first?.type===511&&first.calc===30&&[1,2].includes(d.timing)&&d.chktiming===1&&!d.chktgt&&d.rate===200&&
    !first.linkedId&&!first.conditions.length&&first.tags.join(',')==='101'&&
    Number.isSafeInteger(first.value)&&first.value<0&&first.value>=-100&&
    Number.isSafeInteger(first.turns)&&first.turns>=1&&first.turns<=6&&
    /lowers target.s Human Res/i.test(description??''))
    return {op:'grant-attack-debuff',linkedId:row.linkedId,turns:row.turns,
      rows:[['human-res','Human Res',first.value,first.turns,d.timing===1?'before':'after',false,false]]};
  // Man Eater is an outgoing modifier, not Species Res. Tag 101 is
  // the human lane; preserve the on-hit packet and its own duration.
  if(first?.type===120&&first.calc===30&&d.timing===2&&d.chktiming===2&&!d.chktgt&&d.rate===200&&
    !first.linkedId&&!first.conditions.length&&first.tags.join(',')==='101'&&
    Number.isSafeInteger(first.value)&&first.value<0&&first.value>=-100&&
    Number.isSafeInteger(first.turns)&&first.turns>=1&&first.turns<=6&&
    /on hit that lowers target.s Man Eater/i.test(description??''))
    return {op:'grant-attack-debuff',linkedId:row.linkedId,turns:row.turns,
      rows:[['man-eater','Man Eater',first.value,first.turns,'after',false,false]]};
  if(fields.some(f=>f.linkedId||f.conditions.length||f.tags.length))return null;
  // SkillBefore + SkillAfter is an attack window. The parent duration
  // lives on the grantee; the child affects only this attack's targets.
  const windowOnly=d.timing===1&&d.chktiming===6&&(d.chktgt===0||d.chktgt===1)&&d.turn===1&&
    /(?:target.s|targets.)[^.;&]{0,100}before attacking/i.test(description??'');
  if(d.chktgt&&!windowOnly)return null;
  const base={turns:row.turns,linkedId:row.linkedId};
  // Confirmed Summer Sky Blessing routes this named removal before damage;
  // its separate barrier-destruction seal retains the archived on-hit phase.
  if(row.linkedId==='BUFF_LW_RSNC_02_M_2_2_2_EN'&&d.timing===2&&d.chktiming===2&&!d.turn&&d.rate===200&&
    fields.map(f=>f.type).join(',')==='512,525,552'&&fields.every(f=>f.calc===31&&f.value==null)&&
    /Additional Dmg effect removal/i.test(description??''))
    return {...base,op:'grant-attack-removals',removalTiming:'before',lanes:['follow-up']};
  if(d.timing===2&&d.chktiming===1&&!d.turn&&d.rate==null&&
    fields.map(f=>f.type).join(',')==='514,551,558'&&fields.every(f=>f.calc===31&&f.value==null)&&
    /on hit that removes target.s effects with when-damaged conditions/i.test(description??''))
    return {...base,op:'grant-attack-removals',removalTiming:'after',lanes:['when-damaged']};
  const single=fields.length===1?fields[0]:null;
  if(single&&d.timing===2&&d.chktiming===1&&d.rate==null&&!d.turn&&Number.isSafeInteger(single.value)&&
    single.value>0&&single.value<=100){
    const resource=single.type===4&&single.calc===22&&/(?:lowers?|reduces?) [^.&]*\bCT\b/i.test(description??'')?
      'ct-current-percent':single.type===3&&single.calc===20&&/(?:lowers?|reduces?) [^.&]*\bAP\b/i.test(description??'')?'ap-flat':null;
    if(resource)return {...base,op:'grant-attack-resource-loss',resource,amount:single.value};
  }
  const ailmentType=single?.type;
  if(single&&d.timing===2&&d.chktiming===2&&d.rate===40&&d.turn===3&&single.turns===3&&
    /(?:inflict|chance of)[^.&]*Poison\/Sleep|inflict[^.&]*Sleep\/Poison/i.test(description??'')&&
    (ailmentType===84&&single.calc===21&&single.value===25||ailmentType===86&&single.calc===30&&single.value==null)){
    const [resKey,name]=damageAilments[ailmentType],key=mapLinkedStatuses[ailmentType];
    return {...base,op:'grant-attack-ailment',ailment:{key,name,turns:3,sourceId:row.linkedId,grantOnly:true,
      ...(key==='poison'?{potency:25}:{})},
      status:{key:resKey,name,id:row.linkedId,rate:40,turns:3,timing:'On hit',...(key==='poison'?{poisonTickPct:25}:{})}};
  }
  const prevent=fields.map(f=>mapTimedApplicationPrevention(f,d,row.linkedId)?.effect);
  if(prevent.every(Boolean)&&/nullifie[sd]/i.test(description??''))
    return {...base,op:'grant-attack-prevention',preventions:prevent};
  if((d.timing===2&&[1,2].includes(d.chktiming)||d.timing===1&&d.chktiming===1&&/before attacking/i.test(description??''))&&
    !d.turn&&d.rate==null&&fields.every(f=>f.calc===31&&f.value==null)){
    const direct={83:'ap-auto-restore',95:'haste',104:'reraise',105:'protect',106:'shell',113:'courage',501:'hp-absorb'};
    const types=new Set(fields.map(f=>f.type));
    const followUp=[512,525,552].every(type=>types.has(type))&&/(?:additional Dmg|follow.up)/i.test(description??'');
    const lanes=fields.map(f=>direct[f.type]??(followUp&&[512,525,552].includes(f.type)?'follow-up':null));
    if(lanes.every(Boolean)&&/(?:removes?|removal)/i.test(description??''))
      return {...base,op:'grant-attack-removals',removalTiming:d.timing===1?'before':'after',lanes:[...new Set(lanes)]};
  }
  const critical=d.timing===4&&[1,2].includes(d.chktiming)&&
    /on critical hit/i.test(description??'')&&fields.every(f=>f.value<0&&[26,347].includes(f.type));
  if(![1,2].includes(d.timing)&&!critical||!windowOnly&&![1,2].includes(d.chktiming)||
    ![undefined,null,200].includes(d.rate)||d.rate===200&&!fields.every(f=>[536,537].includes(f.type))||
    !/(?:lowers?|Down)/i.test(description??''))return null;
  const debuffs=fields.map(f=>{
    const openingAttackType=f.type===65&&f.calc===1&&f.value<0&&f.value>=-100&&f.turns>=1&&f.turns<=6?
      {status:'stat',key:'atk-type-5',name:'Magic Attack',amount:f.value,turns:f.turns,percent:false}:null;
    if(openingAttackType)return openingAttackType;
    const damageDown=mapFinalDamageDebuff(f,d);
    if(damageDown)return damageDown;
    const exact={363:['debuff-weakening','Debuff Reduction Rate'],366:['crit-dmg-res','Critical Damage Res'],
      350:['reaction-block','Reaction Block Rate']}[f.type];
    if(exact&&f.calc===1&&f.value<0&&f.value>=-100&&Number.isInteger(f.turns)&&f.turns>=1&&f.turns<=6)
      return {status:'stat',key:exact[0],name:exact[1],amount:f.value,turns:f.turns,percent:false};
    return mapSimpleTimedBuffRow(f,{...d,timing:2});
  });
  if(!debuffs.every(f=>f?.status==='stat'&&f.amount<0&&
    (windowOnly?['asl','api','abl','ash','ama','uar','aar','crit-dmg-res']:
      ['asl','api','abl','ash','ama','uar','aar','healing-power','debuff-weakening','crit-dmg-res','reaction-block','spd','physical-damage-down','magical-damage-down','crt','atk-type-5']).includes(f.key)))return null;
  return {...base,op:'grant-attack-debuff',rows:debuffs.map(f=>[f.key,f.name,f.amount,f.turns,critical?'critical':d.timing===1?'before':'after',f.percent===true,windowOnly])};
}
function mapGrantedAttackStep(row,b,links,description){
  if(!b||b.chktgt||b.continues?.length)return null;
  return mapArchiveGrantedSeals(row,b,links,description)??mapGrantedOnHitSeal(row,b)??mapGrantedRemovalStep(row,b)??
    mapGrantedDebuffStep(row,b)??mapCriticalResourceStep(row,b)??mapArchiveAttackPayload(row,b,links,description);
}
const mapDebuffCleanseTypes=new Set([536,537,565,566]);
function mapDebuffCleanseField(row,b,fields){
  if(!b||![1,2].includes(b.timing)||![1,2].includes(b.chktiming)||b.chktgt||b.turn||
    b.continues?.length||![null,undefined,100].includes(b.rate)||row.conditions.length||row.tags.length||row.linkedId)return false;
  return row.type===142&&row.calc===33||
    mapDebuffCleanseTypes.has(row.type)&&row.calc===31&&fields.some(other=>other.type===142&&other.calc===33);
}
function mapDamageCasterCleanses(record,effects){
  const description=record.description??'';
  if(record.conditions||record.liveBalance?.confirmedEffects?.length||
    !/\bremoves? all debuffs(?: from self)?(?=\s*(?:[&,.]|$))/i.test(description)||
    /\b(?:chance (?:of|to)|when|while|if|upon)[^.&]{0,50}\bremov\w* all debuffs\b/i.test(description))return [];
  return [...new Set(record.effectIds?.self??[])].flatMap(sourceId=>{
    const buff=effects[sourceId], b=buff?.data, fields=sourceEffectFields(buff);
    if(!b||buff.conditions||!fields.some(row=>row.type===142&&mapDebuffCleanseField(row,b,fields)))return [];
    return [{op:'clear-buff-layer',layer:'debuffs',recipient:'caster',
      timing:b.timing===1?'before-resolution':'on-resolve',sourceId,
      fields:fields.filter(row=>mapDebuffCleanseField(row,b,fields)).map(row=>[row.type,row.calc])}];
  });
}
// The wrapper controls duration and phase; its linked row holds the
// numerical effect. Do not turn a conditional or nested child into a flat buff.
const supportedTimedSupportLanes=new Set(['range','crit-dmg','crit-dmg-res','crt','crta','brv','fai']);
const supportedMapBoostLanes=new Set(['atk','mag','spd','dex','luk','hit','avd','def','mnd','uar','aar',
  'pdr','mdr','physical-dr','magic-dr','physical-boost','magic-boost','physical-wide','magical-wide',
  'type-chain-res','element-chain-res',
  ...Object.values(permanentResistanceFields),...Object.values(permanentAttackModifiers).map(row=>row[0]),
  ...Object.values(permanentCombat).map(row=>row[0]).filter(key=>key.endsWith('-pen'))]);
function mapBoostStep(row,b,effects,recipient){
  if(row.type!==559||row.calc!==30||!row.linkedId||!row.turns||row.turns>6||
    row.conditions.length||row.tags.length||b.rate!==200||![1,2].includes(b.timing)||
    ![1,2].includes(b.chktiming)||b.chktgt||b.continues?.length)return null;
  const linked=effects[row.linkedId]??(typeof mapBoostIndex==='undefined'?null:{data:mapBoostIndex[row.linkedId]});
  const data=linked?.data, rows=sourceEffectFields(linked);
  if(!data||linked.conditions||data.turn!==row.turns||![1,2].includes(data.timing)||data.chktgt||
    ![1,2].includes(data.chktiming)||data.continues?.length||![undefined,null,100,200].includes(data.rate)||rows.length!==1)return null;
  const field=rows[0];
  if(!Number.isInteger(field.value)||field.value<=0||field.value>100)return null;
  // The child timing is local to the wrapper; keep the actual phase on the step.
  let effect=mapSimpleTimedBuffRow(field,{...data,timing:2});
  if([532,533].includes(field.type)&&field.calc===30&&!field.linkedId&&!field.conditions.length&&!field.tags.length)
    effect={status:'stat',key:field.type===532?'physical-wide':'magical-wide',amount:field.value,turns:field.turns,
      percent:false,probability:100,name:(field.type===532?'Physical':'Magic')+' Wider-Area Damage Reduction'};
  if(effect?.status!=='stat'||!supportedMapBoostLanes.has(effect.key))return null;
  return {op:'apply-timed',effect:{...effect,layer:'boost',boostSource:row.linkedId},
    recipient,timing:b.timing===1?'before-resolution':'on-resolve',linkedId:row.linkedId};
}
function mapDamageCasterBoosts(record,effects){
  if(record.conditions||record.liveBalance?.confirmedEffects?.length||!/\bBoost\b/i.test(record.description??''))return [];
  return [...new Set(record.effectIds?.self??[])].flatMap(sourceId=>{
    const buff=effects[sourceId], b=buff?.data;
    if(!b||buff.conditions)return [];
    return sourceEffectFields(buff).flatMap(row=>{
      const step=mapBoostStep(row,b,effects,'caster');
      return step?[{...step,sourceId}]:[];
    });
  });
}
function mapDirectRemovalLayer(row,b,fields=[]){
  if(mapDebuffCleanseField(row,b,fields))return "debuffs";
  const typed=mapTypedRemovalLane(row,b);
  if(typed)return typed;
  if(b.turn||b.chktiming!==1||b.rate===200)return null;
  if(row.type===142&&row.calc===32)return 'dispel';
  if(row.calc!==31)return null;
  return ({95:'haste',104:'reraise',105:'protect',106:'shell',113:'courage',517:'physical-boost',518:'magic-boost'})[row.type]??null;
}
// Known formula-51 ramp, restricted to the exact HP recovery child
// identified by SkillExc. It never scales the sibling AP grant.
function mapDistanceHealingCurve(record,d,heal){
  if(heal?.kind!=='mag'||d.strength?.length!==1)return null;
  const [r]=d.strength,index=typeof mapHealDistanceIndex==='undefined'?{}:mapHealDistanceIndex;
  if(r.type!==76||r.formula!==51||r.dst!==7||r.calc!==0||index[r.exc]!==heal.sourceId||
    !Number.isSafeInteger(r.val1)||!Number.isSafeInteger(r.val2)||r.val1<0||r.val2<=r.val1||
    !Number.isSafeInteger(r.rate1)||r.rate1<=0||
    !/\b(?:healing|recovers?|recovery)\b[^.]*\b(?:beyond distance|based on distance|f[au]rther away)\b/i.test(record.description??''))return null;
  return {start:r.val1,end:r.val2,perPanel:r.rate1};
}
// Type 72 has separate destinations. This is exactly the confirmed HP
// recovery lane; the same numeric field on resist buffs is not healing.
function mapHeightHealingCurve(record,d,heal){
  if(heal?.kind!=='mag'||d.eff_type!==10||d.target!==10||d.strength?.length!==1)return null;
  const [r]=d.strength, prose=record.description??'';
  if(r.type!==72||r.dst!==7||r.calc!==0||r.exc)return null;
  const modulus=prose.match(/increases effect on targets whose Height is a multiple of (2|3)\./i);
  if(r.formula===22&&modulus&&Number(modulus[1])===r.val1&&r.rate1===90&&r.rate2===0)
    return {mode:'multiple',by:r.val1,bonus:r.rate1};
  if(r.formula===1&&r.val1===15&&r.rate1===-120&&/^Recovers ally[’']s HP \(S\) & increases effect based on target[’']s Height\.$/i.test(prose))
    return {mode:'linear',perHeight:r.val1};
  return null;
}
// Type 515 wraps several unrelated triggered families. Only compile named
// self-targeted children whose effects and post-Reraise timing are explicit.
function mapAfterReraisePayload(row,b,skills,effects,description){
  if(row.type!==515||row.calc!==30||row.value!==1||row.turns||row.conditions.length||row.tags.length||
    b.rate!==200||b.timing!==2||b.chktiming||b.chktgt||b.turn)return null;
  const child=skills[row.linkedId], d=child?.data, prose=description??'';
  const direct=child?.name==='CT Up after Reraise'&&
    /(?:\braises? (?:own )?CT\b[^&.]*\bafter reviving (?:with|via|by|from) Reraise\b|\bafter reviving (?:with|via|by|from) Reraise\b[^&.]*\braises? (?:own )?CT\b)/i.test(prose)?'ct':
    child?.name==='AP Recovery after Reraise'&&/\brecovers? (?:own )?AP\b[^&.]*\bafter reviving (?:with|via|by|from) Reraise\b/i.test(prose)?'ap':null;
  const patterns={
    'Protect after Reraise':[/\bProtect\b/i,[[105,30,1]]],
    'Shell after Reraise':[/\bShell\b/i,[[106,30,1]]],
    'Haste after Reraise':[/\bHaste\b/i,[[95,30,1]]],
    'Area Attack Res Up after Reraise':[/\bArea Attack Res\b/i,[[311,1,1]]],
    'All Element Res Up after Reraise':[/\bAll Element Res\b/i,[[50,3,1]]],
    'MAG Significantly Up after Reraise':[/\bMAG\b/i,[[23,2,2]]],
    'AGI/Accuracy Rate Up after Reraise':[/\bAGI\/Accuracy Rate\b/i,[[26,2,1],[155,1,2]]],
    'Guaranteed Hit Nullify after Reraise':[/\bnullifies Guaranteed Hit\b/i,[[522,30,1]]],
  };
  const timed=!direct&&Object.hasOwn(patterns,child?.name)?patterns[child.name]:null;
  // Match the named effect in the same sentence/clause as Reraise timing,
  // rather than accepting a matching word elsewhere in the parent kit.
  const confirms=timed&&prose.split(/[.!;]|&(?=\s*(?:bestows|raises|lowers|recovers)\b)/i).some(clause=>
    /\bafter reviving (?:with|via|by|from) Reraise\b/i.test(clause)&&timed[0].test(clause)&&/\bfor [1-6] turns?\b/i.test(clause));
  if(!direct&&!confirms||!d||d.timing!==0||d.target!==0||d.selfsel!==1||d.type!==1||d.eff_type!==4||
    d.range_l||d.eff_l||d.cost_mp||d.ct_type||d.strength?.length||child.conditions||child.effectIds?.self?.length||
    child.effectIds?.target?.length!==(direct?1:timed[1].length))return null;
  const result=[];
  for(const id of child.effectIds.target){
    const buff=effects[id], data=buff?.data, fields=sourceEffectFields(buff);
    if(!data||fields.length!==1||buff.conditions||data.timing!==2||data.chktgt||
      data.rate!=null&&data.rate!==100&&!(timed&&data.rate===200)||data.continues?.length)return null;
    const el=fields[0];
    if(el.conditions.length||el.tags.length||el.linkedId)return null;
    if(direct){
      if(data.chktiming!==1||data.turn||el.type!==(direct==='ct'?4:3)||el.calc!==10||el.turns||
        !Number.isInteger(el.value)||el.value<1||el.value>(direct==='ct'?1000:100))return null;
      return {kind:direct,amount:direct==='ct'?el.value/10:el.value};
    }
    if(!timed[1].some(([type,calc,check])=>el.type===type&&el.calc===calc&&data.chktiming===check)||
      !Number.isInteger(el.turns)||el.turns<1||el.turns>6)return null;
    const effect=mapSimpleTimedBuffRow(el,data);
    if(!effect||effect.status==='stat'&&!['mag','spd','hit','aar','all-element-res'].includes(effect.key))return null;
    result.push({kind:'timed:'+(effect.key??effect.status),effect});
  }
  if(!result.length||new Set(result.map(x=>x.kind)).size!==result.length)return null;
  return {kind:'timed',entries:result};
}
function mapRevivalPayloadFields(entries){
  const rows=entries.flatMap(entry=>entry.kind==='timed'?entry.entries:[entry]);
  if(!rows.length||new Set(rows.map(entry=>entry.kind)).size!==rows.length)return null;
  const timed=rows.filter(x=>x.effect).map(x=>x.effect);
  return {...Object.fromEntries(rows.filter(x=>!x.effect).map(({kind,amount})=>[kind==='ct'?'afterReraiseCt':'afterReraiseAp',amount])),
    ...(timed.length?{afterReraiseTimed:timed}:{})};
}
const mapHateGaps=['Hate decay for area, reaction and additional damage','Full Auto Hate priority across move and target choices'];
function mapSignedHateRow(row,b,description){
  if(row.type!==180||row.calc!==1||!Number.isSafeInteger(row.value)||!row.value||Math.abs(row.value)>100||
    b.timing!==2||b.chktiming||b.chktgt||b.turn||b.continues?.length||![null,undefined,100,200].includes(b.rate)||
    row.turns||row.conditions.length||row.tags.length||row.linkedId)return null;
  const indicated=row.value<0?/lower[s]? (?:own )?Hate|decreas\w* [^.]*chance of being targeted/i:
    /rais\w* (?:own )?Hate|increas\w* [^.]*being targeted/i;
  return indicated.test(description??'')?{op:'adjust-hate',amount:row.value,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value}:null;
}
// Read the independent Sleep, Boost and heal packets behind the same
// pre-use HP condition. Neither Sleep success nor healed HP gates its siblings.
function mapThresholdSelfSleepRecovery(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.ap!==0||meta.tp!==20||meta.uses!==1||
    d.eff_type!==10||d.type!==1||d.timing!==0||d.target!==0||d.selfsel!==1||d.range_l||d.eff_l||
    d.move||d.barrier||d.hp_cost||d.reftar||d.strength?.length||d.invtag?.length||record.conditions||
    record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length||
    record.effectIds?.target?.length!==3||
    !/^When own HP is 50% or below, recovers a set percentage of HP [(]L[)] & inflicts Sleep for 3 turns & Boost for 4 turns [(]raises Unit Attack Res & Physical Dmg Boost[)][.]$/i.test(record.description??''))return null;
  const packets=record.effectIds.target.map(id=>{
    const source=effects[id],b=source?.data,r=sourceEffectFields(source);
    return b&&!source.conditions&&!b.chktgt&&!b.continues?.length&&r.length&&
      r.every(f=>f.conditions.join()===String(205)&&!f.tags.length)?{id,b,r}:null;
  });
  if(packets.some(x=>!x))return null;
  const [sleep,boost,heal]=packets;
  const sig=packet=>packet.r.map(f=>[f.type,f.calc,f.value,f.turns].join(':')).join(',');
  if(sleep.b.timing!==1||sleep.b.chktiming!==2||sleep.b.rate!==500||sig(sleep)!=='86:30::3'||sleep.r[0].linkedId||
    boost.b.timing!==1||boost.b.chktiming!==1||boost.b.rate!==200||sig(boost)!=='559:30::4,559:30::4'||
    heal.b.timing!==2||heal.b.chktiming!==1||heal.b.rate!=null||heal.b.turn||sig(heal)!=='1:11:70:'||heal.r[0].linkedId)return null;
  const step=sourceId=>({sourceId,recipient:'affected',timing:'on-resolve',maxInitialHpPercent:50});
  const lanes=boost.r.map(f=>{
    const child=f.linkedId&&(effects[f.linkedId]?.data??mapBoostIndex[f.linkedId]);
    if(!child||child.conds?.join()!=='205')return null;
    // Gate both the wrapper and exact children together, once, against the
    // original recipient. Reuse normal timed Boost storage and competition.
    const local={...effects,[f.linkedId]:{data:{...child,conds:[]}}};
    const layer=mapBoostStep({...f,conditions:[]},boost.b,local,'affected');
    return layer&&{...layer,...step(boost.id)};
  });
  if(lanes.map(s=>s&&[s.effect.key,s.effect.amount,s.effect.turns].join(':')).join()!=='uar:25:4,physical-boost:25:4')return null;
  return {kind:'heal',targetSide:'self',allowSelf:true,healMaxHpPercent:70,healPacketMaxInitialHpPercent:50,effects:[],
    effectsPlan:[{...step(sleep.id),op:'apply-self-sleep',turns:3,baseRate:500},...lanes,
      {...step(heal.id),op:'restore-hp',unit:'maxhp',amount:70,sourceType:1,sourceCalc:11,sourceValue:70}],
    effectsFullyModeled:false,unmodeledEffects:['Self-Sleep at Faith or Sleep Resistance values that give a non-guaranteed roll']};
}
// Gate the packets, not the command: the cast pays even when the initial
// HP is above half. Both archives attach condition 205 to every payload.
function mapThresholdCompoundRecovery(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.ap!==0||meta.tp!==24||d.eff_type!==10||
    d.type!==1||d.timing!==0||d.target!==0||d.selfsel!==1||d.eff_l||d.range_l||d.barrier||
    d.hp_cost||d.move||d.kback||d.invtag?.length||d.strength?.length||
    record.conditions||record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length)return null;
  const text=record.description??'';
  const rest=/^When own HP is 50% or below, removes all Debuffs, then recovers a set percentage of HP \(L\) & raises CT \(M\)[.]$/i.test(text);
  const mantle=/^When own HP is at 50% or below: recovers a set percentage of own HP \(L\) & increases chance of being targeted & significantly raises DEF\/Critical Evasion Rate for 3 turns & raises Area Attack Res for 3 turns[.]$/i.test(text);
  if(!rest&&!mantle)return null;
  const steps=[],seen=new Set(),expected=rest?new Map([[1,50],[4,300],[142,null],[536,null],[537,null],[565,null],[566,null]]) :
    new Map([[1,50],[180,12],[22,40],[159,50],[311,25]]);
  for(const sourceId of new Set(record.effectIds?.target??[])){
    const buff=effects[sourceId],b=buff?.data,fields=sourceEffectFields(buff);
    if(!b||b.chktgt||b.continues?.length||buff.conditions||!fields.length||b.rate!=null&&b.rate!==100)return null;
    for(const f of fields){
      const {type,calc,value,turns}=f;
      if(f.conditions.length!==1||f.conditions[0]!==205||f.linkedId||f.tags.length||
        !expected.has(type)||expected.get(type)!==(value??null)||seen.has(type))return null;
      seen.add(type);
      const packet={sourceId,recipient:'affected',timing:b.timing===1?'before-resolution':'on-resolve',
        maxInitialHpPercent:50,sourceType:type,sourceCalc:calc,sourceValue:value};
      if(type===1&&calc===11&&b.timing===2&&b.chktiming===1&&!turns){steps.push({...packet,op:'restore-hp',unit:'maxhp',amount:value});continue;}
      if(type===4&&calc===10&&b.timing===1&&b.chktiming===1&&!turns){steps.push({...packet,op:'raise-ct',amount:value/10});continue;}
      if(type===180&&b.timing===1){
        const step=mapSignedHateRow({...f,conditions:[]},{...b,timing:2},text);if(!step)return null;
        steps.push({...packet,...step});continue;
      }
      if(rest&&(type===142||mapDebuffCleanseTypes.has(type))&&mapDebuffCleanseField({...f,conditions:[]},b,fields)){
        if(type===142)steps.push({...packet,op:'clear-buff-layer',layer:'debuffs'});
        continue;
      }
      if(mantle&&b.timing===1&&b.chktiming===1&&turns===3){
        const effect=mapSimpleTimedBuffRow({...f,conditions:[]},{...b,timing:2});
        if(effect&&['def','crta','aar'].includes(effect.key)){steps.push({...packet,op:'apply-timed',effect});continue;}
      }
      return null;
    }
  }
  if(seen.size!==expected.size||steps.length!==(rest?3:5))return null;
  steps.sort((a,b)=>Number(a.timing==='on-resolve')-Number(b.timing==='on-resolve'));
  return {kind:'heal',targetSide:'self',allowSelf:true,healMaxHpPercent:50,effects:[],
    effectsPlan:steps,effectsFullyModeled:true,healPacketMaxInitialHpPercent:50};
}
// Normalize exact archive recovery packets and reuse the standard execution
// plan for payment, MAG/Faith healing, cleanse, resource restoration and CT.
function mapCompoundRecovery(record,d,effects,meta){
  if(meta.unsupported||d.eff_type!==10||d.timing!==0||d.type!==1||d.move||
    d.kback||d.strength?.length||d.invtag?.length||record.conditions||record.liveBalance?.confirmedEffects?.length)return null;
  const text=record.description??'';
  const cast=meta.cast;
  const chant=cast==='instant'&&d.target===10&&d.selfsel==null&&d.hp_cost===10&&d.hp_cost_rate===100&&
    d.range_l===1&&d.range_h===2&&!d.eff_l&&d.atk_base===3&&/^Consumes own HP to restore ally's HP \(M\)[.]$/i.test(text);
  const aura=cast==='pending'&&d.target===10&&d.selfsel===1&&d.ct_lock===2&&!d.range_l&&d.eff_s===0&&d.eff_l===1&&d.eff_h===1&&
    /^Recovers HP \(S\) of allies within area around self[.]$/i.test(text);
  const pact=cast==='pending'&&d.target===10&&d.selfsel==null&&d.ct_lock===2&&d.range_s===1&&d.range_l===4&&d.range_h===2&&!d.eff_l&&
    /^Recovers own and ally's HP \(M\) & recovers AP[.]$/i.test(text);
  const miracle=cast==='instant'&&d.target===2&&d.selfsel===1&&!d.range_l&&d.eff_s===1&&d.eff_l===2&&d.eff_h===1&&meta.ap===58&&
    /^Recovers HP \(L\) of allies within area around self & recovers AP of allies excluding self[.]$/i.test(text);
  const potage=cast==='instant'&&d.target===2&&d.selfsel!==1&&d.range_s===1&&d.range_l===5&&d.range_h===2&&!d.eff_l&&
    /^Recovers a set percentage of HP \(M\) and AP of an ally other than self & bestows Quicken[.]$/i.test(text);
  const soul=cast==='instant'&&d.target===0&&d.selfsel===1&&!d.range_l&&!d.eff_l&&
    /^Recovers a set percentage of own HP \(L\) & removes Poison\/Frostbite\/Blind\/Slow & raises CT \(M\) if HP was 30% or below before recovery[.]$/i.test(text);
  const prayer=cast==='pending'&&d.target===10&&d.selfsel===1&&d.ct_lock===1&&d.range_s===1&&d.range_l===3&&d.range_h===2&&d.eff_s===0&&d.eff_l===1&&d.eff_h===1&&
    /^Raises own MAG for 3 turns, then recovers HP \(M\) of allies within range[.]$/i.test(text);
  const summerWard=cast==='instant'&&d.target===10&&d.selfsel===1&&d.range_s===1&&d.range_l===4&&d.range_h===2&&
    d.eff_s===1&&d.eff_l===2&&d.eff_h===1&&d.barrier?.type===3&&d.barrier.tar===3&&d.barrier.val===2&&d.barrier.ecut===50&&
    /^Recovers HP \(M\) of allies within range & bestows a barrier that reduces Magic Dmg \(2 times\)[.]$/i.test(text);
  const chaos=cast==='instant'&&d.target===0&&d.selfsel===1&&!d.range_l&&!d.eff_l&&
    /^Decreases own chance of being targeted & recovers HP \(M\) & raises CT \(M\) if HP is below 30% prior to HP recovery[.]$/i.test(text);
  if(![chant,aura,pact,miracle,potage,soul,prayer,summerWard,chaos].some(Boolean)||d.barrier&&!summerWard)return null;
  const steps=[],gaps=[];
  for(const side of ['target','self'])for(const sourceId of new Set(record.effectIds?.[side]??[])){
    const buff=effects[sourceId],data=buff?.data,fields=sourceEffectFields(buff),recipient=side==='self'?'caster':'affected';
    if(!data||!fields.length||data.chktgt||data.continues?.length||buff.conditions)return null;
    for(const field of fields){
      const {type,calc,value,turns}=field;
      const packet={sourceId,recipient,timing:data.timing===1?'before-resolution':'on-resolve',sourceType:type,sourceCalc:calc,sourceValue:value};
      if(field.linkedId||field.tags.length)return null;
      if(chaos&&type===180){
        const hate=mapSignedHateRow(field,data,text);
        if(!hate||hate.amount!==-3)return null;
        steps.push({...packet,...hate});continue;
      }
      if((soul||chaos)&&data.timing===2&&data.chktiming===1&&!data.turn&&type===4&&calc===10&&value===300&&
        field.conditions.length===1&&field.conditions[0]===203){
        steps.push({...packet,op:'raise-ct',amount:30,maxInitialHpPercent:30});continue;
      }
      if(field.conditions.length)return null;
      if(prayer&&side==='self'&&data.timing===1&&data.chktiming===2&&type===23&&calc===2&&value===40&&turns===3){
        steps.push({...packet,op:'apply-timed',effect:{status:'stat',key:'mag',name:'MAG',amount:40,percent:true,turns:3,probability:100}});continue;
      }
      if(data.timing!==2)return null;
      if(potage&&type===112&&calc===30&&value==null&&data.chktiming===2&&data.rate===200&&turns===1){
        steps.push({...packet,op:'quicken'});continue;
      }
      if(data.chktiming!==1||data.rate!=null&&data.rate!==100||data.turn&&!(aura&&data.turn===1))return null;
      if(soul&&[84,502,85,96].includes(type)&&calc===31){
        steps.push({...packet,op:'clear-status',states:[mapCleansableStates[type]]});continue;
      }
      if(type===1&&[11,12].includes(calc)&&Number.isInteger(value)&&value>0&&(calc===12||value<=100)){
        if(miracle&&side==='self')continue; // already covered by the caster-centered HP area
        steps.push({...packet,op:'restore-hp',unit:calc===12?'mag':'maxhp',amount:value});continue;
      }
      if([pact,miracle,potage].some(Boolean)&&type===3&&calc===10&&Number.isInteger(value)&&value>0&&value<=100){
        steps.push({...packet,op:'restore-resource',pool:'ap',amount:value,percent:false,...(miracle?{excludeCaster:true}:{})});continue;
      }
      return null;
    }
  }
  const heals=steps.filter(s=>s.op==='restore-hp');
  if(heals.length!==(pact?2:1)||steps.length!==(soul?6:pact?4:potage||chaos?3:prayer||miracle?2:1))return null;
  if(summerWard){
    const barrier=mapSupportBarrier(d,text.replace('bestows a barrier','bestows on those allies a barrier'));
    if(!barrier||heals[0].unit!=='mag'||heals[0].amount!==210)return null;
    steps.push(barrier);
    gaps.push('Replacement when the new magical barrier is equally strong or stronger');
  }
  if(chant)gaps.push('Fractional HP-cost rounding');
  if(pact)gaps.push('Caster’s independent recovery if the locked ally is KO’d before release');
  if(prayer)gaps.push('Charged target moves beyond the initial range and optional archive stat weights');
  steps.sort((a,b)=>Number(a.timing==='on-resolve')-Number(b.timing==='on-resolve'));
  return {kind:'heal',targetSide:soul||miracle||aura||chaos?'self':'ally',allowSelf:soul||aura||miracle||prayer||summerWard||chaos,
    allowAffectSelf:miracle||aura||prayer||summerWard||chaos,...(miracle||aura?{casterAttackArea:true,affectedSide:'ally'}:{}),
    ...(potage?{quicken:true}:{}),...(pact?{followLockedUnits:true}:{}),
    ...(chant?{rejectLethalHpCost:true}:{}),
    ...(heals[0].unit==='mag'?{healMagModifier:heals[0].amount}:{healMaxHpPercent:heals[0].amount}),
    effectsPlan:steps,effects:[],effectsFullyModeled:!gaps.length,...(gaps.length?{unmodeledEffects:gaps}:{})};
}
// Formula 22 also applies to this specific resistance packet. Never
// reuse the HP curve on an unrelated buff or scale every effect on the move.
function mapResistivityHeightPlan(record,d,meta,effects){
  const variant={SK_LW_EC_CAL_A_01:[3,false],SK_LW_EC_CAL_A_01_B:[2,false],
    SK_LW_EC_CAL_A_01_C:[3,true],SK_LW_EC_CAL_A_01_D:[2,true]}[record.id];
  if(!variant)return null;
  const [by,split]=variant,curve=d.strength?.length===1&&d.strength[0],sourceId='BUFF_LW_EC_CAL_A_01';
  if(meta.unsupported||meta.cast!=='instant'||meta.ap!==0||meta.tp!==34||meta.uses!==3||d.type!==1||
    d.eff_type!==4||d.timing!==0||d.target!==(split?2:10)||d.selfsel!==1||d.range_s!==1||d.range_l!==3||d.range_h!==3||
    d.eff_s!==0||d.eff_l!==1||d.eff_h!==1||record.conditions||record.liveBalance?.confirmedEffects?.length||
    d.eff_dst||d.barrier||d.move||d.invtag?.length||d.selectable_target_num>1||
    curve?.type!==72||curve.formula!==22||curve.dst!==7||curve.calc!==0||curve.val1!==by||curve.rate1!==20||curve.rate2!==0||curve.exc||
    record.effectIds?.target?.join('|')!==sourceId||(record.effectIds?.self??[]).join('|')!==(split?sourceId:'')||
    !record.description?.includes('whose Height is a multiple of '+by+'.')||
    (split&&!record.description.includes('self/allies')))return null;
  const buff=effects[sourceId],b=buff?.data,rows=sourceEffectFields(buff);
  if(buff?.conditions||b?.timing!==2||b.chktiming!==1||b.turn!==3||b.chktgt||b.continues?.length||
    b.rate!=null&&b.rate!==100||rows.length!==3||![62,63,64].every(type=>rows.some(row=>row.type===type)))return null;
  const effectsPlan=[];
  for(const row of rows){
    if(row.calc!==3||row.value!==15||row.turns!==3||row.linkedId||row.conditions.length||row.tags.length)return null;
    const effect=mapSimpleTimedBuffRow(row,b);
    if(effect?.status!=='stat'||!['api','abl','ash'].includes(effect.key))return null;
    for(const recipient of split?['caster','affected']:['affected'])effectsPlan.push({op:'apply-timed',recipient,
      timing:'on-resolve',sourceId,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,effect,
      recipientHeightMultiple:{by,bonus:20},...(split&&recipient==='affected'?{excludeCaster:true}:{})});
  }
  return {kind:'buff',targetSide:'ally',allowSelf:true,allowAffectSelf:true,effectsPlan,
    effects:effectsPlan.filter(step=>step.recipient==='affected').map(step=>step.effect),
    effectsFullyModeled:true};
}
function mapDirectEffectPlan(record,d,effects,meta,skills={},links,{allowPartial=false}={}) {
  const resistivity=mapResistivityHeightPlan(record,d,meta,effects);
  if(resistivity)return resistivity;
  const barrier=d.barrier,description=record.description;
  const metaCastPending=meta.cast==='pending';
  const faithGrant=metaCastPending&&meta.castSpeed===360&&meta.tp===18&&meta.uses===3&&
    d.target===10&&d.selfsel===1&&d.eff_type===4&&d.ct_type===1&&
    (record.id==='SK_LW_MST_M_3'&&d.ct_lock===2&&!d.range_l&&d.eff_s===1&&d.eff_l===2&&d.eff_h===1?
      {id:'BUFF_LW_MST_M_3',amount:12}:record.id==='SK_LW_FINA_S_5'&&d.ct_lock===1&&d.range_s===1&&
      d.range_l===3&&d.range_h===2&&!d.eff_l?{id:'BUFF_LW_FINA_S_5_T_3',amount:6}:null);
  const independent=mapIndependentSelection(d,{...meta,kind:'heal',targetSide:'ally'},description);
  // Require the written recipient to agree with the archive flag. A self
  // barrier on a party buff is not copied to all affected allies.
  const statusLinked=mapStatusLinkedPlan(d,effects,record);
  const heal=workshopHealingAction(record,d,effects), distanceCurve=mapDistanceHealingCurve(record,d,heal), heightCurve=mapHeightHealingCurve(record,d,heal);
  // Exact SkillExc-linked heals with independent stored CT. Archive target 12
  // admits more than allies in other actions; stage the verified ally path.
  const distanceCtHeal=Boolean(distanceCurve&&d.eff_type===10&&d.target===12&&d.selfsel===1&&
    !d.eff_l&&meta.cast==='instant'&&meta.tp===12&&meta.uses===8&&
    ['BUFF_LW_BFM_S_1_INIT_CHRZ_T_1','BUFF_LW_CLR_S_1_KADI_2'].includes(heal.sourceId));
  const splitDistanceCtHeal=distanceCtHeal&&heal.sourceId==='BUFF_LW_BFM_S_1_INIT_CHRZ_T_1';
  const explicitOther=d.target===2&&/\b(?:excluding|other than) self\b/i.test(description??'');
  // Live-confirmed recipient for this archived barrier whose prose omits it.
  const landingBarrier=meta.landingSupport&&record.id==='SK_FF15_NCTT_M_3'&&
    barrier?.type===3&&barrier.tar===1&&barrier.val===4&&barrier.scut===50&&barrier.ecut===50
    ?{op:'grant-barrier',timing:'on-resolve',scope:'all',reduction:barrier.ecut,hits:barrier.val}:null;
  const directCtHalve=d.eff_type===5&&d.target===12&&!d.eff_l&&meta.cast==='instant'&&
    /^Halves target.s CT & raises own AGI for 3 turns\.$/i.test(description??'');
  const fixedBarrier=landingBarrier?{...landingBarrier,recipient:'caster'}:mapSupportBarrier(d,description);
  const spikes=mapSupportSpikes(d,description),fixedDefense=fixedBarrier??spikes;
  const areaErase=d.eff_type===13&&d.target===12&&d.selfsel===1&&d.ct_lock===1&&meta.cast==='pending'&&
    d.range_s===1&&d.range_l===4&&d.range_h===2&&d.eff_s===0&&d.eff_l===1&&d.eff_h===1&&
    record.effectIds?.target?.length===1&&record.effectIds?.self?.length===1&&
    /^Removes all Debuffs from targets within range & raises own CT \(M\)\.$/i.test(description??'');
  if(meta.unsupported||!['instant','pending'].includes(meta.cast)||![1,7,8].includes(d.type)||
    d.timing!==0||(!fixedDefense&&(![4,10,11,13].includes(d.eff_type)&&!directCtHalve||barrier))||![0,2,10,12].includes(d.target)||d.eff_dst||
    (!distanceCurve&&!heightCurve&&(d.strength??[]).some(row=>!statusLinked.consumed.has(row)))||d.invtag?.length||record.conditions||
    record.liveBalance?.confirmedEffects?.length||d.selectable_target_num>1&&!independent||d.target===2&&d.selfsel===1&&!explicitOther)return null;
  const structuredSelf=d.target===0&&d.selfsel===1&&d.eff_type===4&&!d.eff_l&&!d.range_l;
  const guardHasteja=record.id==='SK_LW_EC_TIM_A_02B_B'&&metaCastPending&&meta.tp===36&&meta.ap===0&&meta.castSpeed===280&&
    d.target===10&&d.selfsel===1&&d.ct_lock===1&&d.eff_type===4&&d.range_s===1&&d.range_l===3&&d.range_h===1&&
    d.eff_s===0&&d.eff_l===1&&d.eff_h===1&&[...(record.effectIds?.self??[]),...(record.effectIds?.target??[])].join('|')===
      'BUFF_LW_EC_TIM_A_02B|BUFF_LW_EC_TIM_A_02B_B_1|BUFF_LW_EC_TIM_A_02B_B_2|BUFF_LW_EC_TIM_A_02B_B_3';
  if(heal?.unsupported&&!structuredSelf)return null;
  const target=distanceCtHeal?'ally':{0:'self',2:'ally',10:'ally',12:'any'}[d.target];
  const allowSelf=!splitDistanceCtHeal&&(target==='self'||d.target!==2&&d.selfsel!==2&&d.selfsel===1);
  // Partial execution is a last resort for reversible, ordinary unit buffs.
  // Never reserve a heal, movement, reaction, targeted debuff or unknown cost
  // by relying on a subset of its mechanics.
  const bladeReraise=structuredSelf&&statusLinked.plan.some(step=>step.gate==='reraise'&&step.effect.key==='def-pen'&&
    ['BUFF_LW_SWD_M_2_2','BUFF_LW_SWD_C_01B_1'].includes(step.sourceId));
  const dragoonProtectFamily=structuredSelf&&['SK_LW_EC_DRG_C_08C','SK_LW_DRG_M_3_INIT_ALIM'].includes(record.id)&&
    statusLinked.plan.some(step=>step.gate==='protect'&&step.effect.key==='crt'&&step.effect.amount===25)&&
    statusLinked.plan.some(step=>step.gate==='protect'&&step.effect.key==='reaction-block'&&step.effect.amount===100);
  const linkedDefRes=structuredSelf&&statusLinked.plan.some(step=>step.effect.key==='def-debuff-res'&&step.gate==='protect'&&
    step.sourceId==='BUFF_LW_MHA_S_2_S');
  const linkedAreaCourageRes=d.target===10&&allowSelf&&!d.range_l&&d.eff_l>0&&
    statusLinked.plan.some(step=>step.gate==='courage'&&step.recipient==='caster'&&step.effect.key==='uar'&&step.verifyPriorSurvival);
  const linkedCouragePhysical=structuredSelf&&statusLinked.plan.some(step=>step.gate==='courage'&&
    step.effect.key==='physical-boost'&&step.verifyPriorSurvival);
  const hateRows=new Map();
  for(const id of new Set([...(record.effectIds?.target??[]),...(record.effectIds?.self??[])])){
    const buff=effects[id];
    if(buff?.data&&!buff.conditions){
      const rows=sourceEffectFields(buff).filter(row=>row.type===180);
      const step=rows.length===1?mapSignedHateRow(rows[0],buff.data,description):null;
      if(step)hateRows.set(id,step);
    }
  }
  const knownHateStacking=hateRows.size===1&&[2,3].includes(d.dupli)&&!/stacks? up to|stackable/i.test(description??'');
  const allyHateBarrier=knownHateStacking&&d.target===2&&!d.eff_l&&d.range_l>0&&
    fixedBarrier?.recipient==='affected'&&/\bbarrier on an? ally excluding self\b/i.test(description??'');
  const partialSupportKind=meta.kind==='buff'||fixedDefense&&(d.target===0||allyHateBarrier)&&d.eff_type===1&&meta.kind==null;


  if(allowPartial&&(![0,2,10].includes(d.target)||!fixedDefense&&d.eff_type!==4||!partialSupportKind||meta.cast!=='instant'||
    meta.ap!==0||!(meta.tp>0)||d.hp_cost||d.move||d.kback||barrier&&!fixedDefense||heal||d.dupli>1&&!knownHateStacking||
    d.strength?.length&&(!bladeReraise&&!linkedDefRes&&!linkedCouragePhysical&&!linkedAreaCourageRes&&!statusLinked.plan.some(step=>step.effect?.key==='ap-cost-reduction')||
      d.strength.some(row=>!statusLinked.consumed.has(row)))||d.selectable_target_num>1))return null;
  const effectsPlan=[], gaps=new Set(statusLinked.missing), afterRevival=[];
  const omit=(fields,label)=>{
    if(!allowPartial)return false;
    const names=fields.map(mapSupportGapLabel);
    if(names.length)for(const name of names)gaps.add(name+label);
    else gaps.add(label.trim()||'Unrecognized support effect');
    return true;
  };
  for(const side of ['target','self'])for(const id of new Set(record.effectIds?.[side]??[])){
    if(statusLinked.sources.has(id))continue;
    const buff=effects[id], b=buff?.data;
    const fields=sourceEffectFields(buff);
    if(!b||![1,2].includes(b.timing)||b.chktgt||b.continues?.length||
      b.rate!=null&&b.rate!==100&&b.rate!==200||!fields.length){
      if(omit(fields,' with unverified timing or conditions'))continue;
      return null;
    }
    const recipient=side==='self'&&target!=='self'?'caster':'affected';
    const multiHitSpikes=structuredSelf&&!buff.conditions?mapMultiHitSpikeGrant(fields,b,skills,description):null;
    if(multiHitSpikes){
      effectsPlan.push({...multiHitSpikes,sourceId:id,recipient,timing:'on-resolve'});
      gaps.add('Multi-hit Spike grant with absorbed packets, survival, or an overlapping defense or damage reaction');
      continue;
    }
    const guardRecovery=guardHasteja&&id==='BUFF_LW_EC_TIM_A_02B_B_1'&&recipient==='affected'&&!buff.conditions;
    const multiHitRecovery=structuredSelf||guardRecovery?mapMultiHitRecoveryGrant(fields,b,skills,effects,description):null;
    if(multiHitRecovery){
      effectsPlan.push({...multiHitRecovery,sourceId:id,recipient,timing:'on-resolve',...(guardRecovery?{allyArea:true}:{})});
      gaps.add('Multi-hit recovery with absorbed packets, survival or recovery suppression');
      continue;
    }
    for(const row of fields){
      const timing=b.timing===1?'before-resolution':'on-resolve',meta={recipient,timing,sourceId:id};
      if(row.type===180&&hateRows.has(id)&&!(d.dupli>1&&!knownHateStacking)){
        effectsPlan.push({...meta,...hateRows.get(id)});
        for(const gap of mapHateGaps)gaps.add(gap);
        if(metaCastPending)gaps.add('Charge target moves outside the original cast range');
        continue;
      }

      const impactHeal=target!=='any'&&(structuredSelf||recipient==='caster')&&mapImpactDamageHeal(row,b,skills,effects,description);
      if(impactHeal){
        effectsPlan.push({...meta,...impactHeal});
        gaps.add('Damage-threshold healing: indirect damage and provisional Reraise ordering');
        continue;
      }
      const guard=target!=='any'&&mapChargeDispelGuard(row,b,description);
      if(guard){effectsPlan.push({...meta,op:'apply-timed',effect:guard,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value});continue;}
      const revive=target!=='any'&&mapAfterReraisePayload(row,b,skills,effects,description);
      if(revive){afterRevival.push({...meta,...revive});continue;}
      const healAfterHit=target!=='any'&&mapBoundedAfterHitHeal(row,b,skills,effects,description);
      if(healAfterHit&&!effectsPlan.some(step=>step.effect?.status==='after-hit-heal'&&step.recipient===recipient)){
        effectsPlan.push({...meta,op:'apply-timed',effect:healAfterHit,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,linkedId:row.linkedId});
        continue;
      }
      if(dragoonProtectFamily&&record.id==='SK_LW_EC_DRG_C_08C'&&id==='BUFF_LW_EC_DRG_C_08C'&&
        row.type===116&&row.calc===30&&row.value==null&&!row.linkedId&&!row.conditions.length&&!row.tags.length&&
        b.timing===2&&b.chktiming===2&&b.rate===200&&row.turns===3&&/bestows Guaranteed Hit for 3 turns/i.test(description)){
        gaps.add('Three-turn Guaranteed Hit buff and its interaction with Nullify Guaranteed Hit');
        continue;
      }
      const boost=/\bBoost\b/i.test(description??'')?mapBoostStep(row,b,effects,recipient):null;
      if(boost){effectsPlan.push({...meta,...boost});continue;}
      const aura=structuredSelf?mapAuraStep(row,b,skills,effects):null;
      if(aura){effectsPlan.push({...meta,...aura});continue;}
      if(row.type===363&&row.calc===1&&b.timing===2&&b.chktiming===1&&b.rate!==200&&
        !row.linkedId&&!row.conditions.length&&!row.tags.length&&
        Number.isInteger(row.value)&&row.value>0&&row.value<=100&&Number.isInteger(row.turns)&&row.turns>=1&&row.turns<=6){
        effectsPlan.push({...meta,op:'apply-timed',sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,
          effect:{status:'stat',key:'debuff-weakening',name:'Debuff Weakening',amount:row.value,percent:false,turns:row.turns,probability:100}});
        gaps.add('Debuff Weakening cap and unverified effect lanes');
        continue;
      }
      const maxHp=mapMatchedMaxHp(row,b,description);
      if(maxHp){
        effectsPlan.push({...meta,op:'apply-timed',effect:maxHp,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value});
        continue;
      }
      const distanceBoost=structuredSelf?mapDistanceBoostSteps(row,b,links,description):null;
      if(distanceBoost){
        effectsPlan.push(...distanceBoost.map(step=>({...meta,...step})));
        gaps.add('Distance-based Boost for unverified attack geometry or overlapping layers');
        continue;
      }
      // The upgraded Poise adds separately sourced packets. Execute only the
      // verified core if those packets cannot be compiled end to end.
      if(linkedCouragePhysical&&record.id==='SK_FMAM_BRDL_S_2_B'&&row.calc===30&&
        !row.conditions.length&&!row.tags.length&&b.timing===2&&b.chktiming===1&&b.rate===200){
        if(row.type===559&&row.value==null&&row.turns===4&&row.linkedId==='BUFF_FMAM_BRDL_S_2_B_2_AD'){
          if(omit([],'Four-turn distance-based damage reduction, at 3–6 panels'))continue;
          return null;
        }
      }
      if(allowPartial){
        // An independently verified immediate resource restore is safe even
        // when another rider of this action is still partial.
        const restore=mapImmediateSupportResource(row,b);
        if(restore){effectsPlan.push({...restore,...meta});continue;}
        // Each indexed grant already has its own targeting and attack phase.
        // Preserve those rules even when a different rider is not executable.
        const attackGrant=mapGrantedAttackStep(row,b,links,description);
        if(attackGrant){
          effectsPlan.push({...meta,...attackGrant,recipient:attackGrant.recipientOverride??meta.recipient});
          if(attackGrant.unverified)gaps.add(attackGrant.unverified);
          continue;
        }
        // The full archive's type 3/calc 20 child is absent from the
        // compact export: Attritional Protection grants a flat 20 AP loss.
        if(id==='BUFF_LW_MHA_S_2_T'&&row.linkedId==='BUFF_LW_MHA_S_2_T_EN'&&row.type===509&&row.calc===30&&row.value===1&&row.turns===3&&
          !row.conditions.length&&!row.tags.length&&b.timing===2&&!b.chktgt&&!b.continues?.length&&
          /Bestows AP reduction to own successful attacks for 3 turns/i.test(description??'')){
          effectsPlan.push({...meta,op:'grant-on-hit-ap-loss',linkedId:row.linkedId,amount:20,turns:3,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value});
          continue;
        }
        const trigger=row.type===514&&mapPostEventStep(row,b,skills,effects,description);
        if(trigger){
          if(trigger.trigger.mutations?.some(step=>step.kind==='reraise')&&
            !omit([row],' when the provider immediately revives'))return null;
          effectsPlan.push({...meta,...trigger});continue;
        }
        const immune=allyHateBarrier&&/nullifies Charm\/Frostbite/i.test(description??'')&&[90,502].includes(row.type)&&
          mapTimedAilmentImmunity(row,b);
        if(immune){
          effectsPlan.push({...meta,op:'apply-timed',effect:immune,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value});
          if(row.type===502)gaps.add('Frostbite immunity against unmodeled Frostbite application paths');
          continue;
        }
        const survival=mapOrdinarySurvival(row,b,description,d.count===1);
        if(survival){
          effectsPlan.push({...meta,op:'apply-timed',effect:survival,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value});
          continue;
        }
        const step=b.timing===2&&row.turns<=6&&
          (row.type===522||row.value>0&&(b.chktiming===1&&b.rate!==200||row.type===81&&b.chktiming===2))?
          mapSimpleTimedBuffRow(mapActivationEffect(record,id,row),b):null;
        // These ordinary defenses already apply in the turn engine. An
        // unrelated unmodeled rider must not suppress the verified grant.
        const ordinaryDefense=b.chktiming===1&&(b.rate==null||b.rate===100)&&(
          [105,106].includes(row.type)&&['protect','shell'].includes(step?.status)||
          [356,357].includes(row.type)&&step?.status==='stat'&&['type-chain-res','element-chain-res'].includes(step.key));
        if(ordinaryDefense||['regen','nullifyGuaranteed'].includes(step?.status)||step?.status==='stat'&&(supportedMapBoostLanes.has(step.key)||supportedTimedSupportLanes.has(step.key))){
          effectsPlan.push({...meta,op:'apply-timed',effect:step,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value});
          continue;
        }
        omit([row],'');
        continue;
      }
      if(recipient==='caster'||target==='self'||target==='ally'&&row.type===514){
        const trigger=mapPostEventStep(row,b,skills,effects,description);
        if(trigger){
          if(trigger.trigger.mutations?.some(step=>step.kind==='reraise')&&
            !omit([row],' when the provider immediately revives'))return null;
          effectsPlan.push({...meta,...trigger});continue;
        }
      }
      if(structuredSelf&&(row.type===526||row.type===514)){
        const trigger=mapBoundedAfterHitHeal(row,b,skills,effects,description);
        if(!trigger||effectsPlan.some(step=>step.effect?.status==='after-hit-heal'))return null;
        effectsPlan.push({...meta,op:'apply-timed',effect:trigger});continue;
      }
      if(structuredSelf&&[364,365].includes(row.type)){
        const step=mapDistanceStep(row,b,links,description);
        if(!step||effectsPlan.some(prior=>prior.op===step.op&&prior.lane===step.lane))return null;
        effectsPlan.push({...meta,...step});continue;
      }
      const beforeAttackRemove=target==='self'&&/removes target.s Courage before attacking/i.test(description??'')&&
        mapGrantedRemovalStep(row,b);
      if(beforeAttackRemove?.removalTiming==='before'&&beforeAttackRemove.lanes.join(',')==='courage'){
        effectsPlan.push({...meta,...beforeAttackRemove,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value});
        continue;
      }
      const onHitSeal=mapGrantedAttackStep(row,b,links,description)??
        ((target==='self'||recipient==='caster')?mapFollowUpStep(row,b,skills,effects,description):null);
      if(onHitSeal){
        effectsPlan.push({...meta,...onHitSeal,recipient:onHitSeal.recipientOverride??meta.recipient});
        if(onHitSeal.unverified)gaps.add(onHitSeal.unverified);
        continue;
      }
      if(row.conditions.length||row.tags.length||row.linkedId)return null;
      const removed=mapDirectRemovalLayer(row,b,fields);
      if(removed){
        if(!effectsPlan.some(step=>step.op==='clear-buff-layer'&&step.layer===removed&&step.recipient===recipient&&step.timing===timing))
          effectsPlan.push({op:'clear-buff-layer',layer:removed,...meta});
        continue;
      }
      const cleared=mapStatusRemovalOperation(row,b);
      if(cleared){
        const last=effectsPlan.at(-1);
        if(last?.op==='clear-status'&&last.recipient===recipient&&last.timing===timing){
          for(const state of cleared)if(!last.states.some(current=>current[0]===state[0]))last.states.push(state);
          if(!last.sourceIds.includes(id))last.sourceIds.push(id);
        }else effectsPlan.push({op:'clear-status',states:[...cleared],sourceIds:[id],...meta});
        continue;
      }
      if(b.timing!==2){
        const before=heal&&!heal.unsupported&&b.chktiming===1&&b.rate!==200&&row.turns&&row.turns<=6&&row.value>0?
          mapSimpleTimedBuffRow(row,b):null;
        if(before?.status!=='stat'||!['spd','type-chain-res','element-chain-res'].includes(before.key))return null;
        effectsPlan.push({...meta,op:'apply-timed',effect:before});
        continue;
      }
      if(row.type===112&&row.calc===30&&b.rate===200&&row.turns===1&&b.chktiming===2&&
        target==='ally'&&/\bBestows Quicken on (?:an? )?ally\b/i.test(description??'')){
        effectsPlan.push({op:'quicken',...meta});continue;
      }
      if(heal&&id===heal.sourceId&&row.type===1&&[11,12].includes(row.calc)){
        effectsPlan.push({op:'restore-hp',unit:heal.kind,amount:heal.value,...(distanceCurve?{distanceCurve}:{}),...(heightCurve?{heightCurve}:{}),...meta});
        continue;
      }
      if(directCtHalve&&recipient==='affected'&&row.type===4&&row.calc===22&&b.chktiming===1&&!b.turn&&row.value===50){
        effectsPlan.push({op:'halve-ct',...meta});continue;
      }
      // Immediate CT Up uses the archive's 0..1000 gauge. Quicken,
      // CT Down, probability gates and turn triggers use different rules.
      if((target!=='any'||areaErase&&recipient==='caster')&&row.type===4&&row.calc===10&&b.chktiming===1&&!b.turn&&b.rate!==200&&
        Number.isInteger(row.value)&&row.value>0&&row.value<=1000){
        effectsPlan.push({op:'raise-ct',amount:row.value/10,...meta});
        continue;
      }
      if(faithGrant&&id===faithGrant.id&&recipient==='affected'&&row.type===182&&row.calc===1&&
        !b.chktiming&&!b.turn&&b.rate!==200&&!row.turns&&row.value===faithGrant.amount){
        effectsPlan.push({op:'raise-faith',amount:row.value,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,...meta});
        continue;
      }
      // Type 181 is a battle-only Bravery change, not a timed stat buff.
      // Only the positive, guaranteed, direct form is verified here.
      if(d.eff_type===4&&target!=='any'&&row.type===181&&row.calc===1&&!b.chktiming&&!b.turn&&
        b.rate!==200&&!row.turns&&Number.isInteger(row.value)&&row.value>0&&row.value<=100){
        effectsPlan.push({op:'raise-bravery',amount:row.value,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,...meta});
        continue;
      }
      // calc 10 is a flat amount; calc 11 is a portion of the maximum.
      const pool={2:'tp',3:'ap'}[row.type],percent=row.calc===11;
      if(pool&&!b.turn&&b.rate!==200&&[10,11].includes(row.calc)&&Number.isInteger(row.value)&&row.value>0&&
        (!percent||row.value<=100)){
        effectsPlan.push({op:'restore-resource',pool,amount:row.value,percent,...meta});
        continue;
      }
      // A one-use command can grant the archive's undated, single-use Reraise.
      // Reapplying Reraise from repeatable abilities and duration-based variants
      // are separate rules; do not infer them from this record.
      const bladeOnce=bladeReraise&&id==='BUFF_LW_SWD_M_2_1'&&d.count===2&&row.value===20&&
        /automatically recover from KO status once per battle/i.test(description??'');
      // This charged self barrier explicitly grants a single Reraise per battle despite two casts.
      const undyingWall=target==='self'&&fixedBarrier?.scope==='all'&&fixedBarrier.hits===3&&fixedBarrier.reduction===50&&
        metaCastPending&&d.ct_lock===2&&d.count===2&&id==='BUFF_LW_EC_RUFF_C_01B_1'&&
        row.value===20&&/automatically recover from KO status once per battle/i.test(description??'');
      const reraise=row.type===104&&row.calc===11&&b.rate===200&&!b.turn&&(d.count===1||bladeOnce||undyingWall)&&
        Number.isInteger(row.value)&&row.value>0&&row.value<=100;
      const timedReraise=landingBarrier&&recipient==='caster'&&row.type===104&&row.calc===11&&b.turn===3&&row.value===25;
      const courage=row.type===113&&row.calc===30&&b.rate===200&&!b.turn&&!b.chktiming&&row.value==null&&target!=='any';
      const ordinarySurvival=mapOrdinarySurvival(row,b,description,d.count===1);
      const guardHaste=guardHasteja&&id==='BUFF_LW_EC_TIM_A_02B_B_2'&&row.type===95&&row.calc===30&&row.value===42&&
        b.turn===4&&b.timing===2&&b.chktiming===1&&!row.linkedId&&!row.conditions.length&&!row.tags.length&&!buff.conditions&&
        [null,undefined,100].includes(b.rate)?{status:'haste',turns:4,probability:100}:null;
      const timed=guardHaste??(timedReraise?{status:'reraise',rate:row.value,turns:b.turn,probability:100}:courage?{status:'courage',turns:null,probability:100}:reraise?{status:'reraise',rate:row.value,turns:null,probability:100,oncePerBattle:true,...(bladeOnce?{grantKey:id}:{})}:
        ordinarySurvival??mapSimpleTimedBuffRow(mapActivationEffect(record,id,row),b,recipient==='caster'?'caster':undefined));
      if(!timed)return null;
      effectsPlan.push({op:'apply-timed',effect:timed,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,...meta});
      if(undyingWall)gaps.add('Replacing an active Reraise or competing barrier on Undying Wall release');
    }
  }
  for(const recipient of new Set(afterRevival.map(x=>x.recipient))){
    const grant=effectsPlan.filter(step=>step.recipient===recipient&&step.effect?.status==='reraise');
    const payload=mapRevivalPayloadFields(afterRevival.filter(x=>x.recipient===recipient));
    if(grant.length!==1||!payload){
      if(!omit([],'After-Reraise effect has an unmatched grant'))return null;
      continue;
    }
    grant[0].effect={...grant[0].effect,...payload,
      ...(/once per battle/i.test(description??'')?{oncePerBattle:true}:{})};
  }
  for(const linked of statusLinked.plan){
    const gates=Array.isArray(linked.gate)?linked.gate:[linked.gate];
    if(linked.recipient==='caster'&&!gates.some(gate=>effectsPlan.some(step=>step.effect?.status===gate&&
      (step.recipient==='caster'||target==='self')))){
      if(!allowPartial)return null;
      gaps.add(linked.effect.name??'Linked status effect');
      continue;
    }
    effectsPlan.push(linked);
    if(linked.effect.key==='reaction-block')gaps.add('Reaction Block during counter resolution');
    if(linked.effect.key==='def-debuff-res')gaps.add('Protect-linked DEF Debuff Res in the stat-down roll');
    if(bladeReraise&&linked.effect.key==='def-pen')gaps.add('Applying the Reraise-linked effects over an existing Reraise grant');
    if(linked.verifyPriorSurvival){
      if(!effectsPlan.some(step=>step.recipient===linked.recipient&&step.effect?.status===linked.gate))return null;
      gaps.add('Whether this linked stat bonus attaches to a pre-existing or replacement Courage grant');
    }
    if(linked.effect.status==='linked-ailment-immunity'){
      gaps.add('Ailment timing on the hit that consumes Courage');
      gaps.add('Casting while a different Courage grant is active');
    }
  }
  if(fixedBarrier){
    effectsPlan.push(fixedBarrier);
    if(metaCastPending&&mapHasDirectFrostbiteWard(record,effects))gaps.add('Charge target moves outside the original cast range');
  }
  if(spikes){
    effectsPlan.push(spikes);
    gaps.add('Spike return that would KO the attacker or faces competing protection');
    gaps.add('Spike stacking, destruction and area/reaction/follow-up interactions');
  }

  if(bladeReraise&&!effectsPlan.some(step=>step.effect?.status==='reraise'&&step.effect.grantKey==='BUFF_LW_SWD_M_2_1')||
     linkedDefRes&&!effectsPlan.some(step=>step.effect?.status==='protect'&&step.sourceId==='BUFF_LW_MHA_S_2'))return null;
  if(directCtHalve&&(effectsPlan.length!==2||!effectsPlan.some(step=>step.op==='halve-ct')||!effectsPlan.some(step=>step.recipient==='caster'&&step.effect?.key==='spd')))return null;
  if(effectsPlan.some(step=>step.op==='adjust-hate')&&!effectsPlan.some(step=>step.op!=='adjust-hate'))return null;
  if(!effectsPlan.length||heal&&!effectsPlan.some(step=>step.op==='restore-hp')||
    areaErase&&(effectsPlan.length!==2||!effectsPlan.some(step=>step.op==='clear-buff-layer'&&step.layer==='debuffs'&&step.recipient==='affected')||
      !effectsPlan.some(step=>step.op==='raise-ct'&&step.recipient==='caster'&&step.amount===40)))return null;
  effectsPlan.sort((a,b)=>Number(a.timing==='on-resolve')-Number(b.timing==='on-resolve'));
  if(guardHasteja){
    if(!effectsPlan.some(step=>step.op==='grant-multi-hit-recovery'&&step.allyArea&&step.ap===0)||
      !effectsPlan.some(step=>step.op==='apply-timed'&&step.effect?.status==='haste'&&step.effect.turns===4)||
      ![22,363].every(type=>effectsPlan.some(step=>step.op==='apply-status-linked'&&step.gate==='haste'&&step.sourceType===type)))return null;
    gaps.add('Guard Hasteja overlap with an active grant, and movement or allegiance changes while casting');
  }
  if(gaps.has('Absorb HP 30% while this Courage grant is in effect')){
    const proven=effectsPlan.filter(step=>step.op==='apply-timed'&&step.recipient==='affected');
    if(proven.length!==4||!proven.some(step=>step.sourceId==='BUFF_LW_ORDR_01_S_2_2'&&step.effect.status==='courage')||
      !['protect','shell'].every(status=>proven.some(step=>step.sourceId==='BUFF_LW_ORDR_01_S_2_1'&&step.effect.status===status&&step.effect.turns===3))||
      !proven.some(step=>step.sourceId==='BUFF_LW_ORDR_01_S_2_1'&&step.effect.key==='aar'&&step.effect.turns===3&&step.effect.amount===20))return null;
  }
  if(distanceCtHeal){
    const ct=effectsPlan.filter(step=>step.op==='raise-ct');
    if(splitDistanceCtHeal){
      if(effectsPlan.length!==3||ct.length!==2||!['affected','caster'].every(recipient=>
        ct.some(step=>step.recipient===recipient&&step.amount===30)))return null;
      gaps.add('Supplication self-targeting with overlapping target and caster CT grants');
    }else if(effectsPlan.length!==3||ct.length!==1||ct[0].recipient!=='affected'||ct[0].amount!==10||
      !effectsPlan.some(step=>step.op==='clear-buff-layer'&&step.layer==='debuffs'&&step.timing==='before-resolution'))return null;
    gaps.add('Distance healing and CT targeting on an opposing unit');
  }
  if(dragoonProtectFamily){
    if(!effectsPlan.some(step=>step.effect?.status==='protect'&&step.effect.rate===25))return null;
    if(record.id==='SK_LW_DRG_M_3_INIT_ALIM'&&(
      !effectsPlan.some(step=>step.gate==='protect'&&step.effect.key==='def-pen'&&step.effect.amount===40)||
      effectsPlan.filter(step=>step.op==='grant-distance-dr').length!==2))return null;
    gaps.add('Replacing Protect or reattaching linked stats under a different Protect grant');
  }
  if(faithGrant){
    if(!effectsPlan.some(step=>step.op==='raise-faith'))return null;
    gaps.add('Charged Faith grant when the caster or intended recipients change panels or eligibility');
  }
  const quicken=effectsPlan.some(step=>step.op==='quicken');
  // Area buffs with an explicit caster packet and an excluding-self ally
  // packet anchor on the caster, but never apply the ally packet to them.
  const splitCasterArea=target==='ally'&&explicitOther&&!d.range_l&&d.eff_l>0&&
    effectsPlan.some(step=>step.op==='adjust-hate'&&step.recipient==='affected')&&effectsPlan.some(step=>step.recipient==='caster');
  const allowCasterOnlyArea=splitCasterArea&&d.target===2&&/^Increases chance of allies within area around self \(excluding self\) being targeted & raises SPR\/Area Attack Res of allies within area around self for 3 turns[.]$/i.test(description??'');
  if(splitCasterArea&&!allowCasterOnlyArea)gaps.add('Caster-only use when no other ally is in range');
  if(allowCasterOnlyArea)for(const step of effectsPlan)if(step.recipient==='affected')step.excludeCaster=true;

  return {kind:heal?'heal':'buff',targetSide:splitCasterArea?'self':target,allowSelf,allowAffectSelf:allowSelf,
    ...(splitCasterArea?{casterAttackArea:true,affectedSide:'ally',allowCasterOnlyArea}:{}),...(quicken?{quicken:true}:{}),
    ...(areaErase?{tileAim:true,followLockedArea:true}:{}),
    casterArea:!splitCasterArea&&target==='ally'&&!(d.range_l>0)&&d.eff_l>0,
    ...(heal?(heal.kind==='mag'?{healMagModifier:heal.value}:{healMaxHpPercent:heal.value}):{}),
    ...(heal?{healSourceId:heal.sourceId}:{}),...(dragoonProtectFamily?{holdActiveProtect:true}:{}),
    ...(faithGrant?{holdChangedArea:true}:{}),effectsPlan,
    effects:effectsPlan.flatMap(step=>step.op==='apply-timed'?[heal?{...step.effect,sourceId:step.sourceId}:step.effect]:[]),
    effectsFullyModeled:!gaps.size,...(gaps.size?{unmodeledEffects:[...gaps]}:{})};
}
function mapLandingDebuffRes(record,d,effects,meta){
  if(!meta.landingSupport?.landOnly||d.move?.type!==3||d.target!==0||
    (record.effectIds?.self??[]).length!==1||record.effectIds?.target?.length)return null;
  const sourceId=record.effectIds.self[0], buff=effects[sourceId], b=buff?.data, rows=sourceEffectFields(buff), r=rows[0];
  if(rows.length!==1||!b||b.timing!==2||b.chktiming!==1||b.chktgt||b.continues?.length||
    ![null,undefined,100].includes(b.rate)||r.type!==200||r.calc!==1||r.linkedId||r.conditions.length||r.tags.length||
    !Number.isInteger(r.turns)||r.turns<1||r.turns>6||!Number.isInteger(r.value)||r.value<1||r.value>100)return null;
  const effect={status:'stat',key:'debuff-res',name:'Debuff Resistance',amount:r.value,turns:r.turns,probability:100,percent:false};
  return {kind:'buff',targetSide:'self',allowSelf:true,effects:[effect],effectsFullyModeled:false,
    unmodeledEffects:['Debuff Resistance coverage for other effect paths'],
    effectsPlan:[{op:'apply-timed',effect,recipient:'caster',timing:'on-resolve',sourceId}]};
}
function mapLandingCtBuff(record,d,effects,meta){
  if(!meta.landingSupport?.landOnly||!/^Raises own CT/i.test(record.description??'')||
    (record.effectIds?.self??[]).length!==1||record.effectIds?.target?.length)return null;
  const id=record.effectIds.self[0],effect=effects[id],b=effect?.data,rows=sourceEffectFields(effect),r=rows[0];
  if(rows.length!==1||b.timing!==2||b.chktgt||b.chktiming!==1||b.rate!=null&&b.rate!==100||b.continues?.length||
    r.type!==4||r.calc!==10||r.conditions.length||r.tags.length||r.linkedId||!Number.isInteger(r.value)||r.value<1||r.value>1000)return null;
  return {kind:'buff',targetSide:'ally',allowSelf:true,effects:[],effectsFullyModeled:true,
    effectsPlan:[{op:'raise-ct',recipient:'caster',timing:'on-resolve',amount:r.value/10,sourceId:id}]};
}
// Charged Haste upgrades share a status-linked ward. Compile only the exact
// self-locked action and its independently sourced duration packets.
function mapChargedHasteWard(record,d,effects,meta){
  const match=/^For (8|10) turns, significantly shortens own Activation Time and bestows Haste & the additional effect "nullifies Remove All Buffs while under Haste" & bestows Courage on self[.]$/i.exec(record.description??'');
  if(!match||meta.unsupported||meta.cast!=='pending'||meta.castSpeed!==200||meta.ap!==0||meta.tp!==30||meta.uses!==2||
    d.type!==1||d.target!==0||d.selfsel!==1||d.eff_type!==4||d.timing!==0||d.ct_type!==1||d.ct_lock!==2||
    d.range_l||d.eff_l||d.move||d.barrier||d.hp_cost||d.invtag?.length||record.conditions||
    record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length||record.effectIds?.target?.length!==4)return null;
  const [ref]=d.strength??[],[gate,links]=mapStatusLinkedIndex[ref?.exc]??[];
  if(d.strength?.length!==1||ref.type!==100||ref.formula!==5||ref.dst!==21||ref.calc!==0||ref.val1!==1||ref.rate1!==100||
     gate!==95||links?.length!==1)return null;
  const packets=record.effectIds.target.map(id=>{
    const source=effects[id],b=source?.data,r=sourceEffectFields(source);
    return b?.timing===2&&!b.chktgt&&!b.continues?.length&&!source.conditions&&r.length&&
      r.every(f=>!f.conditions.length&&!f.tags.length&&!f.linkedId)?{id,b,r}:null;
  });
  if(packets.some(x=>!x))return null;
  const [activation,haste,ward,survival]=packets,turns=Number(match[1]), duration=turns+1;
  if(activation.b.chktiming!==1||activation.b.rate!=null||activation.r.map(f=>[f.type,f.calc,f.value,f.turns].join(':')).join(',')!==
      '183:1:-350:'+duration+',184:1:-350:'+duration||
    haste.b.chktiming!==1||haste.b.rate!=null||haste.r.length!==1||haste.r[0].type!==95||haste.r[0].calc!==30||
    haste.r[0].turns!==turns||haste.r[0].value!==42||
    ward.id!==links[0]||ward.b.chktiming!==0||ward.b.rate!==200||ward.b.turn||ward.r.length!==1||
    ward.r[0].type!==563||ward.r[0].calc!==30||ward.r[0].value!==9999||
    survival.b.chktiming!==0||survival.b.rate!==200||survival.b.turn||survival.r.length!==1)return null;
  const courage=mapOrdinarySurvival(survival.r[0],survival.b,record.description);
  const cast=activation.r.map(f=>mapSimpleTimedBuffRow(f,activation.b));
  if(courage?.status!=='courage'||cast.some(x=>!x))return null;
  const step=(packet,effect,extra={})=>({sourceId:packet.id,recipient:'caster',timing:'on-resolve',op:'apply-timed',effect,...extra});
  const effectsPlan=[...cast.map(effect=>step(activation,{...effect,expiryPhase:'start'})),
    step(haste,{status:'haste',turns,probability:100,linkedDispelWard:ward.id},{holdActiveHaste:true}),
    step(survival,courage,{holdActiveCourage:true})];
  return {kind:'buff',targetSide:'self',allowSelf:true,effects:effectsPlan.map(x=>x.effect),effectsPlan,
    effectsFullyModeled:false,unmodeledEffects:['Protected Haste refresh']};
}
// Devout family: a unit-locked support cast, with separate caster and ally fields.
// A charged, unit-locked ally buff may list the same rows under both
// recipients. Compile each side once, and attach the Haste rider only to a
// recipient that actually receives Haste. Do not let the caster self-target.
function mapSharedChargedAllyBuff(record,d,effects,meta,links){
  const text=record.description??'';
  const fastCast=/Activation Time of self and an ally and bestows Physical\/Magic Dmg Boost, Haste.*raises Unit Attack Res while under Haste.*physical barrier that blocks a set amount of damage on self/i.test(text)&&
    meta.tp===37&&meta.castSpeed===280&&d.count===3&&d.range_s===1&&d.range_l===3&&d.range_h===2&&
    d.barrier?.type===2&&d.barrier?.self===1&&d.barrier?.tar===2;
  if(meta.unsupported||meta.kind!=='buff'||meta.cast!=='pending'||meta.ap!==0||!(meta.tp>0)||
    d.type!==1||d.eff_type!==4||d.timing!==0||d.target!==2||d.selfsel||d.eff_l||d.ct_type!==1||d.ct_lock!==1||
    d.hp_cost||d.move||d.kback||d.invtag?.length||record.conditions||record.liveBalance?.confirmedEffects?.length||
    (!fastCast&&(d.barrier||!/Activation Time of self and an ally, raises DEF and bestows Dmg Reduction by Distance.*raises Unit Attack Res while under Haste.*Courage on self/i.test(text))))return null;
  const ally=[...new Set(record.effectIds?.target??[])], self=[...new Set(record.effectIds?.self??[])];
  const local=self.filter(id=>!ally.includes(id));
  const [strength]=d.strength??[];
  const [condition,linkedIds]=(typeof mapStatusLinkedIndex==='undefined'?{}:mapStatusLinkedIndex)[strength?.exc]??[];
  if(ally.length!==(fastCast?4:5)||self.length!==(fastCast?4:6)||local.length!==(fastCast?0:1)||!ally.every(id=>self.includes(id))||
    d.strength?.length!==1||strength.type!==100||strength.formula!==5||strength.dst!==21||strength.calc!==0||
    strength.rate1!==100||condition!==95||linkedIds?.length!==1||!ally.includes(linkedIds[0]))return null;
  const plan=[],gaps=new Set(fastCast?['Replacing an existing physical barrier or handling overlapping mitigation during the cast']:
    ['Distance protection for unsupported geometry, overlapping layers, or displacement during casting']);
  const flags=new Set();
  for(const id of self){
    const buff=effects[id],b=buff?.data,fields=sourceEffectFields(buff);
    if(!b||buff.conditions||b.timing!==2||b.chktgt||b.continues?.length||!fields.length)return null;
    for(const row of fields){
      const packet={sourceId:id,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,timing:'on-resolve'};
      if(row.conditions.length||row.tags.length||flags.has(row.type))return null;
      flags.add(row.type);
      const shared=ally.includes(id), rec=shared?['affected','caster']:['caster'];
      if(id===linkedIds[0]){
        if(row.type!==310||row.calc!==1||row.turns||b.chktiming||row.linkedId||!Number.isSafeInteger(row.value)||row.value<1||row.value>100)return null;
        plan.push(...rec.map(recipient=>({...packet,recipient,op:'apply-status-linked',gate:'haste',
          effect:{status:'stat',key:'uar',name:'Unit Attack Res',amount:row.value,percent:false,probability:100,turns:null}})));
        continue;
      }
      if(!shared){
        const effect=mapOrdinarySurvival(row,b,text);
        if(effect?.status!=='courage')return null;
        plan.push({...packet,recipient:'caster',op:'apply-timed',effect});
        continue;
      }
      if([364,365].includes(row.type)){
        const step=mapDistanceStep(row,b,links,text);
        if(step)plan.push(...rec.map(recipient=>({...packet,recipient,...step,linkedId:row.linkedId})));
        else gaps.add('Linked distance reduction data');
        continue;
      }
      if(fastCast&&[517,518].includes(row.type)){
        if(row.calc!==30||row.turns!==4||row.value!==20||b.rate!==200||b.chktiming!==2||row.linkedId)return null;
        const effect=mapSimpleTimedBuffRow(row,b);
        if(!effect)return null;
        plan.push(...rec.map(recipient=>({...packet,recipient,op:'apply-timed',effect})));
        continue;
      }
      if(![22,95,183,184].includes(row.type)||![null,undefined,100].includes(b.rate)||b.chktiming!==1||row.linkedId)return null;
      const effect=row.type===95&&row.calc===30&&row.turns===4&&row.value===42?
        {status:'haste',turns:row.turns,probability:100}:mapSimpleTimedBuffRow(row,b);
      if(!effect||[183,184].includes(row.type)&&!(row.value<0&&row.turns===5))return null;
      plan.push(...rec.map(recipient=>({...packet,recipient,op:'apply-timed',
        effect:[183,184].includes(row.type)?{...effect,expiryPhase:'start'}:effect})));
    }
  }
  if(!(fastCast?[95,183,184,310,517,518]:[22,95,113,183,184,310,364,365]).every(type=>flags.has(type)))return null;
  if(fastCast){
    // "Physical barrier" identifies the archived lane even though the next
    // clause only says "damage". Reuse the established fixed-capacity path.
    const shield=archiveMapBarrier(d.barrier,text.replace('a physical barrier that blocks a set amount of damage',
      'a barrier that blocks a set amount of physical damage'),'self');
    if(!shield||shield.scope!=='physical'||shield.capacity!==7500)return null;
    plan.push({...shield,recipient:'caster',sourceId:record.id});
  }
  plan.sort((a,b)=>Number(a.op==='apply-status-linked')-Number(b.op==='apply-status-linked'));
  return {kind:'buff',targetSide:'ally',allowSelf:false,allowAffectSelf:false,followLockedUnits:true,effectsPlan:plan,
    effects:plan.flatMap(step=>step.op==='apply-timed'?[step.effect]:[]),effectsFullyModeled:false,unmodeledEffects:[...gaps]};
}
function mapDevoutTeachings(record,d,effects,meta){
  if(meta.unsupported||meta.kind!=='buff'||meta.cast!=='pending'||d.ct_type!==1||d.ct_lock!==1||
    d.eff_type!==4||d.type!==1||d.timing!==0||d.target!==10||d.selfsel||d.eff_l||d.eff_dst||
    d.range_s!==1||d.range_l<1||d.range_h!==1||meta.tp!==30||meta.ap!==0||
    d.hp_cost||d.move||d.kback||d.line||d.pierce||d.barrier||d.strength?.length||
    d.invtag?.length||d.selectable_target_num>1||record.conditions||record.liveBalance?.confirmedEffects?.length)return null;
  const sides=Object.fromEntries(['self','target'].map(side=>[side,
    (record.effectIds?.[side]??[]).flatMap(id=>sourceEffectFields(effects[id]).map(field=>({id,field,data:effects[id].data})))]));
  const safe=({field:r,data:b})=>r.calc===1&&!r.conditions.length&&!r.tags.length&&!r.linkedId&&
    b.timing===2&&!b.chktgt&&!b.continues?.length&&(b.rate==null||b.rate===100);
  if(sides.self.length!==2||new Set(sides.self.map(x=>x.field.type)).size!==2||
    !sides.self.every(x=>safe(x)&&[183,184].includes(x.field.type)&&
      (x.data.chktiming===1&&x.field.turns===4||x.data.chktiming===2&&x.field.turns===3)&&x.field.value<0)||
    new Set(sides.self.map(x=>x.data.chktiming)).size!==1)return null;
  if(!sides.target.every(x=>safe(x)&&x.field.turns===3&&x.field.value>0&&
    ([200,310].includes(x.field.type)&&[1,2].includes(x.data.chktiming)||
      x.data.chktiming===2&&([42,43,44,45,46,47,48,49,316].includes(x.field.type)))))return null;
  if(sides.target.filter(x=>x.field.type===200&&x.data.chktiming===1).length!==1||
     sides.target.filter(x=>x.field.type>=42&&x.field.type<=49).length!==1)return null;
  const plan=[];
  for(const [side,fields] of Object.entries(sides))for(const {id,field,data} of fields){
    const effect=field.type===200?{status:'stat',key:'debuff-res',name:'Debuff Resistance',amount:field.value,
      turns:field.turns,probability:100,percent:false}:side==='self'&&data.chktiming===2?{status:'stat',
      key:field.type===183?'attack-cast-time':'support-cast-time',amount:field.value,turns:field.turns,
      percent:false,probability:100,name:field.type===183?'Attack Cast Time':'Non-Attack Cast Time'}:mapSimpleTimedBuffRow(field,data);
    if(!effect)return null;
    plan.push({op:'apply-timed',recipient:side==='self'?'caster':'affected',timing:'on-resolve',
      sourceId:id,sourceType:field.type,sourceCalc:field.calc,sourceValue:field.value,
      effect:side==='self'&&data.chktiming===1?{...effect,expiryPhase:'start'}:effect});
  }
  return {kind:'buff',targetSide:'ally',allowSelf:false,allowAffectSelf:false,followLockedUnits:true,
    effectsPlan:plan,effects:plan.map(step=>step.effect),effectsFullyModeled:false,
    unmodeledEffects:['Debuff Resistance coverage for other effect paths']};
}
// Untimed signed Hate uses a battle counter, not a timed stat buff.
function mapDirectHide(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.ap!==0||meta.tp!==24||d.count!==2||
    d.type!==1||d.timing!==0||d.eff_type!==4||d.target!==0||d.selfsel!==1||d.dupli!==2||
    d.range_l||d.eff_l||d.move||d.kback||d.barrier||d.strength?.length||d.invtag?.length||
    record.conditions||record.effectIds?.self?.length||record.effectIds?.target?.length!==1||
    !/^Decreases chance of being targeted\.$/i.test(record.description??''))return null;
  const [sourceId]=record.effectIds.target,buff=effects[sourceId],b=buff?.data,rows=sourceEffectFields(buff),[row]=rows;
  if(!b||buff.conditions||b.timing!==2||b.chktiming||b.chktgt||b.rate!=null||b.turn||b.continues?.length||
    rows.length!==1||row.type!==180||row.calc!==1||row.value!==-8||row.linkedId||row.conditions.length||row.tags.length)return null;
  return {kind:'buff',targetSide:'self',allowSelf:true,effectsFullyModeled:false,
    unmodeledEffects:mapHateGaps,
    effectsPlan:[{...mapSignedHateRow(row,b,record.description),recipient:'caster',timing:'on-resolve',sourceId}]};
}
// Keep known direct Hate separate from the target-side aura and
// stat-specific Debuff Res, which use different runtime lanes.
function mapDirectAttractWall(record,d,effects,meta,skills){
  const prose=record.description??'';
  if(meta.unsupported||meta.cast!=='instant'||meta.ap!==0||meta.tp!==20||d.count!==2||
    d.type!==1||d.timing!==0||d.eff_type!==4||d.target!==0||d.selfsel!==1||d.dupli!==2||
    d.range_l||d.eff_l||d.move||d.kback||d.barrier||d.strength?.length||d.invtag?.length||
    record.conditions||record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length||
    (record.effectIds?.target??[]).join('|')!=='BUFF_LW_CRLT_S_1_1|BUFF_LW_CRLT_S_1_C_1|BUFF_LW_CRLT_S_1_C_2'||
    !/^Raises own Hate & significantly raises DEF Debuff Res, SPR Debuff Res and All Element Res Debuff Res for 4 turns & for 4 turns, bestows an effect that seals Protect\/Shell removal by enemies within area around self/i.test(prose))return null;
  const [sourceId,resId,auraId]=record.effectIds.target;
  const hate=effects[sourceId],hrows=sourceEffectFields(hate),step=hrows.length===1&&!hate?.conditions&&mapSignedHateRow(hrows[0],hate.data,prose);
  const res=effects[resId],aura=effects[auraId];
  if(step?.amount!==12||res?.data?.no_dupli!==1||aura?.data?.no_dupli!==1||aura.data.rate!==200||
    sourceEffectFields(res).map(r=>[r.type,r.calc,r.value,r.turns].join(':')).join(',')!=='203:1:100:4,205:1:100:4,278:1:100:4')return null;
  const rows=sourceEffectFields(aura),children=['SK_LW_CRLT_S_1_C_B','SK_LW_CRLT_S_1_C_C'];
  if(rows.length!==2||!rows.every((r,i)=>r.type===526&&r.calc===30&&r.turns===4&&r.linkedId===children[i]&&!r.conditions.length&&!r.tags.length))return null;
  if(!children.every((id,i)=>{
    const child=skills[id],m=child?.data,ids=child?.effectIds?.target??[];
    const b=effects[ids[0]]?.data, fields=sourceEffectFields(effects[ids[0]]);
    return child&&m?.eff_s===1&&m.eff_l===5&&m.eff_h===2&&m.target===11&&
      ids.length===1&&b?.timing===20&&b.rate===200&&fields.length===1&&fields[0].type===542+i&&fields[0].calc===30;
  }))return null;
  return {kind:'buff',targetSide:'self',allowSelf:true,effectsFullyModeled:false,
    unmodeledEffects:[...mapHateGaps,'Four-turn +100 DEF, SPR and All Element Res Debuff Res in the matching stat-down rolls',
      'Four-turn Protect/Shell-removal seal aura: timing, range entry/exit and active-removal interaction'],
    effectsPlan:[{...step,recipient:'caster',timing:'on-resolve',sourceId}]};
}
// A charged selection's ally packets and caster barrier have distinct
// recipients. Accept only the direct piercing/absorb/after-hit grant tuple.
function mapPairedAttackGrantSupport(record,d,effects,meta){
  const description=record.description??'';
  if(meta.kind!=='buff'||meta.cast!=='pending'||d.eff_type!==4||d.target!==10||d.selfsel!=null||
    d.ct_lock!==1||d.selectable_target_num!==2||meta.ap!==0||meta.tp<=0||record.conditions||
    record.liveBalance?.confirmedEffects?.length||d.strength?.length||record.effectIds?.self?.length||
    !/raises DEF Piercing Rate\/SPR Piercing Rate of up to 2 allies other than self and bestows HP Absorption and an effect on hit that removes target's Haste/i.test(description)||
    !mapIndependentSelection(d,{...meta,targetSide:'ally'},description))return null;
  const barrier=d.barrier?.self===1?archiveMapBarrier(d.barrier,description,'self'):null;
  const ids=record.effectIds?.target??[];
  const sourceId=ids[0],buff=effects[sourceId],b=buff?.data,rows=sourceEffectFields(buff);
  if(!barrier||barrier.scope!=='all'||barrier.reduction!==100||barrier.hits!==1||ids.length!==1||
    !b||buff.conditions||b.timing!==2||b.chktiming!==2||b.rate!==200||b.chktgt||b.continues?.length||
    b.turn!==4||rows.length!==4)return null;
  const effectsPlan=[],ordinary=[];
  for(const row of rows){
    if(row.tags.length||row.conditions.length)return null;
    const packet={sourceId,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,recipient:'affected',timing:'on-resolve'};
    if((row.type===314||row.type===319)&&row.calc===1&&row.value===50&&!row.linkedId){
      const effect=mapSimpleTimedBuffRow(row,b);
      if(!effect||!['def-pen','spr-pen'].includes(effect.key)||ordinary.some(x=>x.key===effect.key))return null;
      ordinary.push(effect);effectsPlan.push({...packet,op:'apply-timed',effect});
    }else if(row.type===501&&row.calc===30&&row.value===30&&!row.linkedId){
      effectsPlan.push({...packet,op:'grant-hp-absorb',amount:row.value,turns:row.turns,verifyPrior:true});
    }else{
      const grant=mapGrantedRemovalStep(row,b);
      if(!grant||grant.removalTiming!=='after'||grant.lanes.length!==1||grant.lanes[0]!=='haste')return null;
      effectsPlan.push({...packet,...grant});
    }
  }
  if(ordinary.length!==2||!effectsPlan.some(x=>x.op==='grant-hp-absorb')||!effectsPlan.some(x=>x.op==='grant-attack-removals'))return null;
  effectsPlan.push({...barrier,recipient:'caster',verifyPrior:true});
  return {kind:'buff',targetSide:'ally',allowSelf:false,allowAffectSelf:false,effectsPlan,effects:ordinary,
    effectsFullyModeled:false,unmodeledEffects:['Charged selection moves or changes eligibility before release','Replacing an active caster barrier','Overlapping HP Absorption grants']};
}
// Protect/Shell has a specialized direct-defense path. Feed its
// conditional children through the same standing-stat OR compiler rather
// than bypassing it or treating them as ordinary three-turn stats.
const mapDualDefenseChildren={
  SKE_SK_FF5_EC_FRIS_EN_A_01:'BUFF_FF5_EC_FRIS_EN_A_01_2',
  SKE_SK_FF5_EC_FRIS_EN_A_01B:'BUFF_FF5_EC_FRIS_EN_A_01_2B',
  SKE_LW_RESL_S_2:'BUFF_LW_RESL_S_2_2'
};
function mapDualDefenseSupport(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.kind!=='buff'||meta.ap!==0||!(meta.tp>0)||d.count!==2||
    d.target!==0||d.selfsel!==1||d.timing!==0||d.type!==1||d.eff_type!==4||d.range_l||d.eff_l||
    d.move||d.barrier||d.hp_cost||d.kback||d.invtag?.length||d.selectable_target_num>1||
    record.conditions||record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length||
    !/bestows status effects \(Protect\/Shell\) on self for 3 turns.*while Protect\/Shell is in effect\.$/i.test(record.description??''))return null;
  const [gate]=d.strength??[], ids=record.effectIds?.target??[];
  const childId=gate&&Object.hasOwn(mapDualDefenseChildren,gate.exc)?mapDualDefenseChildren[gate.exc]:null;
  if(!childId||d.strength.length!==1||gate.type!==100||gate.formula!==5||gate.dst!==21||gate.calc!==0||
    gate.val1!==1||gate.rate1!==100||![2,3].includes(ids.length)||new Set(ids).size!==ids.length||!ids.includes(childId))return null;
  const plan=[], gaps=[], seen=new Set();
  const [rule,linkedIds]=mapStatusLinkedIndex[gate.exc]??[];
  const linked=linkedIds?.length===1&&linkedIds[0]===childId?mapPairedStandingStatPlan(rule,linkedIds,d,effects,record):null;
  const labels={155:'Accuracy Rate',311:'Area Attack Res',316:'AP Consumption Down'};
  for(const id of ids){
    const buff=effects[id], b=buff?.data, rows=sourceEffectFields(buff);
    if(!b||b.timing!==2||b.chktgt||b.continues?.length||buff.conditions||b.rate!=null&&b.rate!==100||
      !rows.length||rows.some(f=>f.conditions.length||f.tags.length||f.linkedId))return null;
    if(id===childId){
      if(b.turn||b.chktiming!==0||!rows.some(f=>f.type===316)||
        !rows.every(f=>Object.hasOwn(labels,f.type)&&f.calc===1&&!f.turns&&f.value>0))return null;
      if(!linked)gaps.push('Protect/Shell-linked '+rows.map(f=>labels[f.type]).join(', ')+' (partial dispel and replacement)');
      continue;
    }
    if(b.turn!==3||b.chktiming!==1)return null;
    const types=rows.map(f=>f.type).sort((a,b)=>a-b).join(',');
    if(types!=='105,106'&&types!=='159,363')return null;
    for(const row of rows){
      if(seen.has(row.type)||row.turns!==3||row.value<=0)return null;
      seen.add(row.type);
      if(row.type===363&&row.calc===1){gaps.push('Debuff Reduction Rate');continue;}
      if(row.calc!==(row.type===159?1:30))return null;
      const effect=mapSimpleTimedBuffRow(row,b);
      if(!effect)return null;
      plan.push({op:'apply-timed',recipient:'caster',timing:'on-resolve',sourceId:id,
        sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,effect});
    }
  }
  if(!seen.has(105)||!seen.has(106))return null;
  return {kind:'buff',targetSide:'self',allowSelf:true,effects:plan.map(step=>step.effect),effectsPlan:[...plan,...(linked??[])],
    effectsFullyModeled:!gaps.length,...(gaps.length?{unmodeledEffects:gaps}:{})};
}
// Direct Regen and caster Courage are independent grant packets. The
// localized immediate heal has no amount in the active or its direct buffs;
// the conditional post-hit HP/AGI child is not an immediate heal.
function mapRegroupSupport(record,d,effects,meta,skills){
  if(meta.unsupported||meta.cast!=='instant'||meta.ap!==0||meta.tp!==36||d.count!==2||
    d.type!==1||d.timing!==0||d.eff_type!==1||d.target!==10||d.selfsel!==1||
    d.range_s!==1||d.range_l!==4||d.range_h!==1||d.eff_s!==0||d.eff_l!==1||d.eff_h!==1||
    d.ct_type||d.move||d.kback||d.barrier||d.hp_cost||d.strength?.length||d.invtag?.length||
    d.selectable_target_num>1||record.conditions||record.liveBalance?.confirmedEffects?.length||
    !/^Restores HP of allies within area & bestows HP Regen for 3 turns & .*when HP falls below 50% when taking damage .* & bestows Courage on self \(1 time\)\.$/i.test(record.description??''))return null;
  const ids=record.effectIds?.target??[],self=record.effectIds?.self??[];
  if(ids.length!==2||new Set(ids).size!==2||self.length!==1)return null;
  const plan=[];
  const read=id=>{
    const buff=effects[id],b=buff?.data,rows=sourceEffectFields(buff);
    if(!b||b.timing!==2||b.chktgt||b.continues?.length||buff.conditions||rows.length!==1||
      rows[0].conditions.length||rows[0].tags.length)return null;
    return {b,row:rows[0]};
  };
  const courage=read(self[0]),survival=courage&&mapOrdinarySurvival(courage.row,courage.b,record.description);
  if(survival?.status!=='courage'||survival.turns)return null;
  const add=(id,row,recipient,effect)=>plan.push({op:'apply-timed',recipient,timing:'on-resolve',sourceId:id,
    sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,effect});
  add(self[0],courage.row,'caster',survival);
  let trigger=false;
  for(const id of ids){
    const field=read(id);
    if(!field)return null;
    const {b,row}=field;
    if(row.type===81&&row.turns===3&&row.value===10){
      const effect=mapSimpleTimedBuffRow(row,b);
      if(effect?.status!=='regen'||plan.some(x=>x.effect?.status==='regen'))return null;
      add(id,row,'affected',effect);continue;
    }
    if(!trigger&&row.type===514&&row.calc===30&&row.value===1&&row.turns===3&&b.rate===200&&
      b.chktiming===1&&skills[row.linkedId]?.data?.target===0){
      const step=mapOneShotHitEffects(row,b,skills,effects,record.description);
      if(!step)return null;
      plan.push({...step,recipient:'affected',timing:'on-resolve',sourceId:id});
      trigger=true;continue;
    }
    return null;
  }
  if(!trigger||plan.length!==3)return null;
  return {kind:'buff',targetSide:'ally',affectedSide:'ally',allowSelf:true,allowAffectSelf:true,
    effects:plan.flatMap(x=>x.effect?[x.effect]:[]),effectsPlan:plan,effectsFullyModeled:false,
    unmodeledEffects:['Immediate HP recovery amount is not present in the archive','One-time below-50%-HP reaction when recovery is prevented or survival effects overlap']};
}
function mapDirectReflect(record,d,effects,meta){
  const r=d.reflec;
  if(!r||r.type!==3||r.turn!==3||r.ecnt!==1||r.scnt!==1||r.scut!==0||r.ecut!==0||
    meta.unsupported||meta.cast!=='pending'||meta.castSpeed!==320||meta.tp!==50||meta.ap!==0||meta.uses!==1||
    d.type!==1||d.timing!==0||d.eff_type!==1||d.target!==10||d.selfsel!==1||d.range_s!==1||
    d.range_l!==3||d.range_h!==1||d.eff_l||d.ct_type!==1||d.ct_lock!==1||d.move||d.barrier||
    d.invtag?.length||d.strength?.length||record.conditions||record.liveBalance?.confirmedEffects?.length||
    record.effectIds?.target?.length||record.effectIds?.self?.length!==1||
    !/^Bestows Reflect \(1 spell only\) on ally for 3 turns & raises own Healing Power for 3 turns\.$/i.test(record.description??''))return null;
  const sourceId=record.effectIds.self[0],buff=effects[sourceId],b=buff?.data,rows=sourceEffectFields(buff),[row]=rows;
  if(!b||buff.conditions||rows.length!==1||b.timing!==2||b.chktiming!==2||b.chktgt||b.continues?.length||
    b.rate!=null||row.type!==347||row.calc!==1||row.turns!==3||row.value!==30||
    row.conditions.length||row.tags.length||row.linkedId)return null;
  const effect=mapSimpleTimedBuffRow(row,b);
  if(effect?.key!=='healing-power')return null;
  return {kind:'buff',targetSide:'ally',allowSelf:true,allowAffectSelf:true,effects:[effect],
    effectsPlan:[{op:'grant-reflect',recipient:'affected',timing:'on-resolve',turns:r.turn,charges:r.ecnt},
      {op:'apply-timed',recipient:'caster',timing:'on-resolve',sourceId,sourceType:347,sourceCalc:1,sourceValue:30,effect}],
    effectsFullyModeled:false,unmodeledEffects:['Reflect on status or conditional spells, or a lethal return']};
}
// Archive-native Runic variants: permission to intercept reflectable
// magic is keyed by the spell's explicit Reflect flag, not its damage type.
function mapDirectRunic(record,d,effects,meta){
  const g=d.mafuken;
  if(!g||g.type!==3||g.turn!==3||![1,2].includes(g.ecnt)||g.ecnt!==g.scnt||
    !Number.isSafeInteger(g.etake)||g.etake!==80||g.stake!==50||
    meta.unsupported||meta.cast!=='instant'||meta.tp!==40||meta.ap!==0||meta.uses!==2||
    d.type!==1||d.timing!==0||d.eff_type!==1||d.target!==0||d.selfsel!==1||d.eff_l||d.range_l||
    d.move||d.barrier||d.invtag?.length||d.strength?.length||record.conditions||record.liveBalance?.confirmedEffects?.length||
    record.effectIds?.self?.length||record.effectIds?.target?.length!==1||
    !/Bestows Runic Blade effect on self for 3 turns that negates any reflectable magic/i.test(record.description??''))return null;
  const sourceId=record.effectIds.target[0],buff=effects[sourceId],b=buff?.data,rows=sourceEffectFields(buff);
  if(!b||buff.conditions||b.timing!==2||b.chktiming!==1||b.chktgt||b.turn!==3||b.rate!=null||b.continues?.length||
    rows.map(r=>r.type).join(',')!==(g.ecnt===2?'105,106':'106'))return null;
  const buffs=rows.map(row=>mapSimpleTimedBuffRow(row,b));
  if(buffs.some(effect=>effect?.rate!==25))return null;
  const effectsPlan=buffs.map((effect,i)=>({op:'apply-timed',recipient:'affected',timing:'on-resolve',sourceId,
    sourceType:rows[i].type,sourceCalc:30,sourceValue:25,effect}));
  effectsPlan.push({op:'grant-runic',recipient:'caster',timing:'on-resolve',turns:g.turn,charges:g.ecnt,absorption:g.etake});
  return {kind:'buff',targetSide:'self',allowSelf:true,effects:buffs,effectsPlan,effectsFullyModeled:false,
    unmodeledEffects:['Runic after Reflect, competing Runic holders, and friendly or nondamaging magic']};
}
// Parallel caster/other-ally survival grants, with a private caster
// Range rider tied to the newly granted Courage, not the ally's charge.
function mapSplitCourageRange(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.tp!==22||meta.ap!==0||meta.uses!==2||
    d.type!==1||d.slot!==1||d.timing!==0||d.eff_type!==4||d.target!==2||d.selfsel||
    d.range_s!==1||d.range_l!==2||d.range_h!==1||d.eff_l||d.range_m||d.line||d.reftar||d.move||d.kback||
    d.hp_cost||d.barrier||d.invtag?.length||d.selectable_target_num>1||record.conditions||record.liveBalance?.confirmedEffects?.length||
    !/^Bestows survival of fatal Dmg to self and ally 1 time & bestows Magic Damage reduction for 4 turns & additional effect: raises own Range by 1 while Courage is in effect\.$/i.test(record.description??''))return null;
  const targets=record.effectIds?.target??[],own=record.effectIds?.self??[],strength=d.strength?.[0];
  const [courage,damage]=targets,[gate,ids]=mapStatusLinkedIndex[strength?.exc]??[];
  const range=own[2];
  if(targets.length!==2||own.length!==3||own[0]!==courage||own[1]!==damage||
    d.strength?.length!==1||strength.type!==100||strength.formula!==5||strength.dst!==21||
    strength.calc!==0||strength.val1!==1||strength.rate1!==100||gate!==113||ids?.length!==1||ids[0]!==range)return null;
  const read=(id,timing,rate)=>{
    const buff=effects[id],b=buff?.data,rows=sourceEffectFields(buff),row=rows[0];
    return !b||buff.conditions||rows.length!==1||b.timing!==2||b.chktiming!==timing||b.rate!==rate||b.chktgt||
      b.continues?.length||row.linkedId||row.conditions.length||row.tags.length?null:{b,row};
  };
  const survival=read(courage,0,200),dr=read(damage,1,200),bonus=read(range,0,undefined);
  const protect=survival&&mapOrdinarySurvival(survival.row,survival.b,record.description),
    reduction=dr&&mapSimpleTimedBuffRow(dr.row,dr.b);
  if(protect?.status!=='courage'||protect.turns!=null||dr?.row.type!==528||dr.row.calc!==30||
    reduction?.key!=='magic-dr'||reduction.amount!==25||reduction.turns!==4||
    bonus?.row.type!==152||bonus.row.calc!==1||bonus.row.value!==1||bonus.row.turns!=null)return null;
  const effectsPlan=['caster','affected'].flatMap(recipient=>{
    const packet={recipient,timing:'on-resolve',...(recipient==='affected'?{excludeCaster:true}:{})};
    return [{...packet,op:'apply-timed',sourceId:courage,sourceType:113,sourceCalc:30,effect:protect,holdActiveCourage:true},
      {...packet,op:'apply-timed',sourceId:damage,sourceType:528,sourceCalc:30,sourceValue:25,effect:reduction}];
  });
  effectsPlan.push({recipient:'caster',timing:'on-resolve',op:'apply-status-linked',gate:'courage',requiresNewStatus:true,
    sourceId:range,sourceType:152,sourceCalc:1,sourceValue:1,
    effect:{status:'stat',key:'range',name:'Range',amount:1,percent:false,probability:100,turns:null}});
  return {kind:'buff',targetSide:'ally',allowSelf:false,allowAffectSelf:false,effects:[protect,reduction],
    effectsPlan,effectsFullyModeled:false,unmodeledEffects:['Casting this Courage-linked Range grant over existing Courage']};
}
// The two advanced Kotodama Wall variants share one exact defense and
// trigger packet. The archive does not resolve when the paired trigger fires.
function mapChargedKotodamaWall(record,d,effects,meta,skills){
  const lifewall=record.id==='SK_LW_EC_MMC_C_01B_B';
  if(!lifewall&&record.id!=='SK_LW_MMC_M_2_MORE')return null;
  if(meta.unsupported||meta.cast!=='pending'||meta.castSpeed!==320||meta.tp!==40||meta.ap!==0||meta.uses!==2||
    d.ct_type!==1||d.ct_lock!==2||d.type!==1||d.timing!==0||d.eff_type!==1||d.target!==0||d.selfsel!==1||
    d.range_l||d.eff_l||d.strength?.length||d.move||d.kback||d.hp_cost||d.invtag?.length||d.selectable_target_num>1||
    record.conditions||record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length)return null;
  const ids=record.effectIds?.target??[], defense='BUFF_LW_MMC_M_2_MORE_1', threshold='BUFF_LW_MMC_M_2_MORE_2';
  const [shell,regen]=['BUFF_LW_EC_MMC_C_01_1','BUFF_LW_EC_MMC_C_01_2'];
  if(ids.join('|')!==(lifewall?[shell,regen,defense,threshold]:[defense,threshold]).join('|'))return null;
  const barrier=mapSupportBarrier(d,record.description);
  if(barrier?.scope!=='magical'||barrier.hits!==4||barrier.reduction!==50)return null;
  const read=(id,turn,check,rate)=>{
    const buff=effects[id],b=buff?.data;
    if(!b||buff.conditions||b.timing!==2||b.chktiming!==check||b.chktgt||b.rate!==rate||b.turn!==turn||b.continues?.length)return null;
    const rows=sourceEffectFields(buff);
    return rows.some(r=>r.conditions.length||r.tags.length||r.turns!==(turn===9999?null:turn))?null:{b,rows};
  };
  const trigger=read(threshold,9999,1,200);
  if(!trigger||trigger.rows.length!==2||!trigger.rows.every((r,i)=>r.type===514&&r.calc===30&&r.value===1&&
    r.linkedId==='SK_LW_MMC_M_2_MORE_EN_'+(i+1)&&skills[r.linkedId]?.data?.target===0))return null;
  const effectsPlan=[{...barrier,verifyPrior:true}];
  const [healField,hasteField]=trigger.rows;
  // Both exact children have the same HP state condition. Reuse the
  // once-per-damage-instance dispatcher on the ordinary paired path.
  const heal=mapBoundedAfterHitHeal(healField,trigger.b,skills,effects,record.description);
  const child=skills[hasteField.linkedId], cd=child?.data, [hasteId]=child?.effectIds?.target??[];
  const hasteBuff=effects[hasteId],hd=hasteBuff?.data,hasteRows=sourceEffectFields(hasteBuff),[haste]=hasteRows;
  if(!heal||!cd||cd.type!==1||cd.target!==0||cd.timing!==0||cd.selfsel!==1||cd.cost_mp||cd.cost_ap||
    cd.range_l||cd.eff_l||child.conditions||child.effectIds?.target?.length!==1||child.effectIds?.self?.length||
    !hd||hasteBuff.conditions||hd.timing!==2||hd.chktiming!==1||hd.chktgt||hd.continues?.length||
    hasteRows.length!==1||haste.type!==95||haste.calc!==30||haste.turns!==3||haste.value!==42||
    haste.linkedId||haste.tags.length||haste.conditions.join(',')!=='205')return null;
  effectsPlan.push({op:'grant-post-event',recipient:'affected',timing:'on-resolve',sourceId:threshold,
    linkedIds:trigger.rows.map(row=>row.linkedId),
    trigger:{event:'damage-low-hp',threshold:heal.threshold,inclusive:heal.inclusive,key:threshold,charges:1,
      payload:{kind:'heal-haste',amount:heal.rate,hasteTurns:haste.turns}}});
  for(const [id,turn,check,rate,expected] of [[defense,4,1,200,[[311,1,20,'aar'],[24,1,30,'mnd'],[528,30,25,'magic-dr']]],
    ...(lifewall?[[shell,3,1,undefined,[[106,30,25,'shell']]],[regen,3,2,undefined,[[81,11,10,'regen']]]]:[])]){
    const packet=read(id,turn,check,rate);
    if(!packet||packet.rows.length!==expected.length)return null;
    for(const [type,calc,value,key] of expected){
      const r=packet.rows.find(r=>r.type===type&&r.calc===calc&&r.value===value&&!r.linkedId);
      const effect=r&&mapSimpleTimedBuffRow(r,packet.b);
      if(!effect||(effect.key??effect.status)!==key)return null;
      effectsPlan.push({op:'apply-timed',timing:'on-resolve',recipient:'affected',sourceId:id,
        sourceType:type,sourceCalc:calc,sourceValue:value,effect});
    }
  }
  return {kind:'buff',targetSide:'self',allowSelf:true,effects:effectsPlan.flatMap(step=>step.effect?[step.effect]:[]),
    effectsPlan,effectsFullyModeled:false,
    unmodeledEffects:['Paired HP recovery and Haste trigger when either grant is prevented, or Courage/Reraise overlaps']};
}
// Charged self support: the timed barrier and on-hit HP absorption are
// independent archive grants. Keep unresolved refresh behavior visible.
function mapTimedBarrierAbsorption(record,d,effects,meta){
  if(meta.unsupported||meta.kind!=='buff'||meta.cast!=='pending'||meta.ap!==0||meta.tp<=0||
    d.ct_type!==1||d.ct_lock!==2||d.type!==1||d.timing!==0||d.eff_type!==4||d.target!==0||
    d.selfsel!==1||d.eff_l||d.range_l||d.strength?.length||d.move||d.kback||d.hp_cost||
    d.invtag?.length||d.selectable_target_num>1||record.conditions||record.liveBalance?.confirmedEffects?.length||
    record.effectIds?.self?.length||record.effectIds?.target?.length!==1||
    !/^Bestows a barrier on self that reduces Dmg for [1-6] turns & bestows absorption of portion of HP Dmg dealt\.$/i.test(record.description??''))return null;
  const barrier=mapSupportBarrier(d,record.description);
  if(barrier?.scope!=='all'||!barrier.turns)return null;
  const [sourceId]=record.effectIds.target, buff=effects[sourceId], b=buff?.data, rows=sourceEffectFields(buff), [row]=rows;
  if(!b||rows.length!==1||buff.conditions||b.timing!==2||b.chktiming!==2||b.chktgt||b.rate!==200||b.continues?.length||
    row.type!==501||row.calc!==30||!Number.isInteger(row.value)||row.value<=0||row.value>100||
    row.turns!==barrier.turns||row.linkedId||row.conditions.length||row.tags.length)return null;
  return {kind:'buff',targetSide:'self',allowSelf:true,effectsPlan:[
    {...barrier,recipient:'caster',verifyPrior:true},
    {op:'grant-hp-absorb',recipient:'caster',timing:'on-resolve',sourceId,sourceType:501,sourceCalc:30,
      sourceValue:row.value,amount:row.value,turns:row.turns,verifyPrior:true}
  ],effectsFullyModeled:false,unmodeledEffects:['Refreshing or replacing an overlapping HP Absorption grant or incompatible barrier']};
}
// Type 12 is a timed prevent-grant here, not damage, a status roll,
// or a cleanse. Match the full archive bundle before enabling it.
function mapCenteredPrevention(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.ap!==0||meta.tp!==30||d.count!==3||
    d.type!==1||d.timing!==0||d.eff_type!==12||d.target!==10||d.selfsel!==1||
    d.range_l||d.eff_s!==0||d.eff_l!==1||d.eff_h!==1||d.move||d.kback||d.hp_cost||
    d.barrier||d.strength?.length||d.invtag?.length||record.conditions||record.liveBalance?.confirmedEffects?.length||
    record.effectIds?.self?.length||record.effectIds?.target?.length!==1)return null;
  const text=record.description??'';
  const terra=/^Nullifies Silence, Confusion, Charm and Disable of allies within area around self for 3 turns\.$/i.test(text);
  const pep=/^Nullifies Frostbite, Sleep, Confusion, Petrify, and Gradual Petrify for allies within area around self for 3 turns\.$/i.test(text);
  if(!terra&&!pep)return null;
  const [sourceId]=record.effectIds.target,buff=effects[sourceId],b=buff?.data,rows=sourceEffectFields(buff);
  if(!b||buff.conditions||b.turn!==3||b.timing!==2||b.chktiming!==1||b.chktgt||b.rate!=null&&b.rate!==100||b.continues?.length||
    rows.map(r=>r.type).sort((a,b)=>a-b).join(',')!==(terra?'87,89,90,100':'86,89,91,148,502'))return null;
  const plan=[],gaps=new Set();
  for(const row of rows){
    if(row.calc!==40||row.value!=null||row.turns!==3||row.linkedId||row.conditions.length||row.tags.length)return null;
    if(row.type===148){
      // Ordinary Petrify and the separate gradual countdown are distinct.
      gaps.add('Gradual Petrify prevention');continue;
    }
    const effect=mapTimedAilmentImmunity(row,b);
    if(!effect)return null;
    if(row.type===502)gaps.add('Frostbite prevention for unmodeled application paths');
    plan.push({op:'apply-timed',recipient:'affected',timing:'on-resolve',sourceId,
      sourceType:row.type,sourceCalc:row.calc,effect});
  }
  return {kind:'buff',targetSide:'self',casterAttackArea:true,allowAffectSelf:true,affectedSide:'ally',allowSelf:true,
    effectsPlan:plan,effects:plan.map(r=>r.effect),effectsFullyModeled:!gaps.size,
    ...(gaps.size?{unmodeledEffects:[...gaps]}:{})};
}
// A single archived dispel packet includes explicit status and Boost lanes.
function mapGroupedDirectDispel(rows,b,sourceId){
  if(![1,2].includes(b.timing)||b.turn||![100,null,undefined].includes(b.rate)||
    rows.some(r=>r.linkedId||r.value!=null||r.turns||r.conditions.length||r.tags.length))return null;
  const lanes=rows.map(r=>mapDirectRemovalLayer(r,b,rows));
  return lanes.join(',')==='dispel,haste,physical-boost,magic-boost'
    ?{op:'clear-buff-layer',layer:'dispel',groupedDispelLanes:lanes,recipient:'affected',timing:'on-resolve',sourceId}:null;
}
// Separate the ordinary grouped Dispel packet from prevention even
// when both are delivered by the same command.
function mapDirectDispelPrevention(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.ap!==0||meta.tp!==23||meta.uses!==3||
    d.type!==1||d.timing!==0||d.eff_type!==13||d.target!==12||d.selfsel||d.selectable_target_num>1||
    d.range_s!==1||d.range_l!==4||d.range_m!==2||d.range_h!==5||d.line!==2||d.eff_l||d.reftar||
    d.move||d.kback||d.hp_cost||d.barrier||d.strength?.length||d.invtag?.length||
    record.conditions||record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length||
    record.effectIds?.target?.length!==2||!/^Removes all Buffs from target & nullifies Haste\/Quicken\/CT Up for 3 turns\.$/i.test(record.description??''))return null;
  const [stripId,guardId]=record.effectIds.target,stripped=effects[stripId],guard=effects[guardId];
  if(!stripId||!guardId||!stripped?.data||stripped.conditions||stripped.data.chktgt||stripped.data.continues?.length||
    !guard?.data||guard.conditions)return null;
  const group=mapGroupedDirectDispel(sourceEffectFields(stripped),stripped.data,stripId);
  const rows=sourceEffectFields(guard);
  if(!group||rows.map(row=>row.type).join(',')!=='95,112,534'||guard.data.turn!==3)return null;
  const plan=rows.map(row=>mapTimedApplicationPrevention(row,guard.data,guardId));
  if(plan.some(step=>!step))return null;
  return {kind:'status',targetSide:'any',allowSelf:false,allowAffectSelf:false,effects:[],
    effectsPlan:[group,...plan],effectsFullyModeled:true};
}
// Some damaging commands carry the same exact four-field dispel
// packet. Independent named removals elsewhere remain independent.
function mapGroupedAttackDispel(record,effects){
  const found=[];
  for(const ref of record.effectIds?.target??[]){
    const buff=effects[ref], b=buff?.data, rows=sourceEffectFields(buff);
    if(!b||buff.conditions||b.continues?.length||b.chktgt||![1,2].includes(b.timing))continue;
    const remove=rows.filter(r=>['dispel','haste','physical-boost','magic-boost'].includes(mapDirectRemovalLayer(r,b,rows)));
    const group=mapGroupedDirectDispel(remove,b,ref);
    found.push({ref,timing:b.timing===1?'before':'after',group,lanes:remove.map(r=>mapDirectRemovalLayer(r,b,rows))});
  }
  return ['before','after'].flatMap(timing=>{
    const stage=found.filter(row=>row.timing===timing),groups=stage.filter(row=>row.group);
    if(groups.length!==1||stage.some(row=>!row.group&&row.lanes.includes('dispel')))return [];
    return [{timing,lanes:groups[0].lanes,independent:[...new Set(stage.filter(row=>!row.group).flatMap(row=>row.lanes))]}];
  });
}
// Select-up-to-two removes each target's buff lanes independently before
// rolling Slow. The distance grant is once per command and caster-only.
function mapSelectedDispelSlow(record,d,effects,meta,links){
  const prose=record.description??'';
  if(meta.unsupported||meta.cast!=='instant'||meta.ap!==0||meta.tp!==20||d.count!==4||
    d.type!==1||d.eff_type!==5||d.timing!==0||d.target!==12||d.selfsel||d.selectable_target_num!==2||
    d.reftar!==1||d.range_s!==1||d.range_l!==4||d.range_h!==2||d.eff_l||
    d.move||d.kback||d.pierce||d.barrier||d.hp_cost||d.strength?.length||d.invtag?.length||d.eff_dst||
    record.conditions||record.liveBalance?.confirmedEffects?.length||
    !/^Removes all Buffs from up to 2 targets & chance of inflicting Slow for 3 turns & bestows distance-based Dmg reduction effect .* on self for 3 turns\.$/i.test(prose))return null;
  const ids=record.effectIds?.target??[], self=record.effectIds?.self??[];
  if(ids.length!==2||new Set(ids).size!==2||self.length!==1)return null;
  const exact=id=>{
    const buff=effects[id],b=buff?.data,rows=sourceEffectFields(buff);
    return b&&b.timing===2&&b.chktiming===1&&!b.chktgt&&!b.continues?.length&&!buff.conditions&&
      rows.length&&!rows.some(row=>row.conditions.length||row.tags.length)?{b,rows}:null;
  };
  const plan=[], selected=[];
  let ailment;
  for(const id of ids){
    const parsed=exact(id);if(!parsed)return null;
    const {b,rows}=parsed;
    const packet={recipient:'affected',timing:'on-resolve',sourceId:id};
    if(rows.length===4&&!b.turn&&(b.rate==null||b.rate===100)&&rows.every(r=>!r.linkedId&&r.value==null)){
      const layers=rows.map(row=>mapDirectRemovalLayer(row,b,rows));
      if(layers.join(',')!=='dispel,haste,physical-boost,magic-boost')return null;
      selected.push(...layers.map(layer=>({...packet,op:'clear-buff-layer',layer})));
      continue;
    }
    const [r]=rows;
    if(rows.length!==1||r.type!==96||r.calc!==30||r.value!==50||r.turns!==3||r.linkedId||b.rate!==25||ailment)return null;
    ailment={key:'slow',name:'Slow',turns:r.turns,sourceId:id};
  }
  if(selected.length!==4||!ailment)return null;
  const caster=exact(self[0]);
  if(!caster||caster.rows.map(r=>r.type).join(',')!=='364,365')return null;
  for(const row of caster.rows){
    const reduction=mapDistanceStep(row,caster.b,links,prose);
    if(!reduction||reduction.turns!==3)return null;
    plan.push({...reduction,recipient:'caster',timing:'on-resolve',sourceId:self[0],
      sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value});
  }
  return {kind:'status',targetSide:'any',allowSelf:false,allowAffectSelf:false,multiTargetVerified:true,
    manualStatus:ailment,manualAilments:[ailment],
    effectsPlan:[...selected,{op:'apply-ailment',recipient:'affected',timing:'on-resolve',ailment,linked:[]},...plan],
    effectsFullyModeled:false,unmodeledEffects:['Reflect on this spell','Slow reapplication and pending-cast timing','Overlapping distance reductions']};
}
// The archived CT drain is a fixed proportion of current CT, not a
// percentage speed change or a condition on the subsequent Slow roll.
function mapHalveCtAndSlow(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.tp!==24||meta.ap!==0||d.count!==3||
    d.target!==12||d.eff_type!==5||d.timing!==0||d.type!==1||d.selfsel||d.reftar||
    d.range_s!==1||d.range_l!==3||d.range_h!==1||d.eff_l||d.move||d.pierce||d.kback||d.barrier||d.hp_cost||
    d.selectable_target_num>1||d.invtag?.length||d.strength?.length||record.conditions||
    record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length||
    record.effectIds?.target?.length!==2||
    !/^Halves target['’]s CT & chance of inflicting Slow for 3 turns\.$/i.test(record.description??''))return null;
  let drain,ailment;
  for(const sourceId of record.effectIds.target){
    const buff=effects[sourceId],b=buff?.data,rows=sourceEffectFields(buff),[row]=rows;
    if(!b||buff.conditions||b.timing!==2||b.chktiming!==1||b.chktgt||b.continues?.length||rows.length!==1||
      row.linkedId||row.conditions.length||row.tags.length)return null;
    if(!drain&&row.type===4&&row.calc===22&&row.value===50&&!row.turns&&!b.turn&&(b.rate==null||b.rate===100)){
      drain={op:'halve-ct',recipient:'affected',timing:'on-resolve',sourceId,
        sourceType:4,sourceCalc:22,sourceValue:50};continue;
    }
    if(!ailment&&row.type===96&&row.calc===30&&row.value===50&&row.turns===3&&b.rate===25){
      ailment={key:'slow',name:'Slow',turns:3,sourceId};continue;
    }
    return null;
  }
  if(!drain||!ailment)return null;
  return {kind:'status',targetSide:'any',allowSelf:false,allowAffectSelf:false,
    manualStatus:ailment,manualAilments:[ailment],effectsPlan:[drain,{op:'apply-ailment',recipient:'affected',
      timing:'on-resolve',ailment,linked:[]}],
    effectsFullyModeled:false,unmodeledEffects:['Slow reapplication and pending-cast timing']};
}
// A locked hostile area spell with ordinary removals, signed timed breaks,
 // and a separate reduction of stored CT. Geometry changes are held.
function mapChargedAreaDispelBreak(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='pending'||meta.castSpeed!==360||meta.tp!==24||meta.ap!==0||
    d.count!==4||d.ct_type!==1||d.ct_lock!==1||d.type!==1||d.timing!==0||d.eff_type!==5||d.target!==12||
    d.range_s!==1||d.range_l!==6||d.range_h!==2||d.eff_s!==0||d.eff_l!==1||d.eff_h!==1||
    d.reftar||d.selfsel||d.selectable_target_num>1||d.pierce||d.move||d.kback||d.barrier||d.hp_cost||
    d.strength?.length||d.invtag?.length||record.conditions||record.liveBalance?.confirmedEffects?.length||
    record.effectIds?.self?.length||record.effectIds?.target?.length!==2||
    !/Removes all Buffs from targets within range/i.test(record.description??'')||
    !/lowers (?:their )?CT/i.test(record.description??''))return null;
  const [statId,stripId]=record.effectIds.target;
  const read=id=>{
    const buff=effects[id],b=buff?.data, rows=sourceEffectFields(buff);
    return b&&b.timing===2&&b.chktiming===1&&!b.chktgt&&(!b.rate||b.rate===100)&&!buff.conditions&&
      !b.continues?.length&&rows.every(row=>!row.linkedId&&!row.conditions.length&&!row.tags.length)?{b,rows}:null;
  };
  const stat=read(statId),strip=read(stripId);
  if(!stat||!strip||stat.b.turn!==3||strip.b.turn||
    stat.rows.map(x=>[x.type,x.calc,x.value,x.turns].join(':')).join(',')!=='26:2:-25:3,311:1:-15:3')return null;
  const [ct,...removals]=strip.rows;
  if(!ct||ct.type!==4||ct.calc!==22||ct.value!==10||ct.turns||
    removals.some(x=>x.value!=null||x.turns)||
    removals.map(x=>mapDirectRemovalLayer(x,strip.b,strip.rows)).join(',')!=='dispel,haste,physical-boost,magic-boost')return null;
  const packet=(sourceId)=>({sourceId,recipient:'affected',timing:'on-resolve'});
  const stats=stat.rows.map(x=>mapSimpleTimedBuffRow(x,stat.b));
  if(!stats.every(Boolean))return null;
  return {kind:'status',targetSide:'any',affectedSide:'any',allowSelf:false,allowAffectSelf:false,holdChangedArea:true,
    holdDebuffResistance:true,
    effects:stats,
    effectsPlan:[...removals.map(row=>({...packet(stripId),op:'clear-buff-layer',layer:mapDirectRemovalLayer(row,strip.b,strip.rows)})),
      {...packet(stripId),op:'reduce-current-ct',amount:ct.value,sourceType:4,sourceCalc:22,sourceValue:ct.value},
      ...stats.map(effect=>({...packet(statId),op:'apply-timed',effect}))],
    effectsFullyModeled:false,unmodeledEffects:['Charged area when the caster or any recipient moves or changes eligibility',
      'Order of Dispel and new stat breaks against active Debuff Resistance']};
}
// Up to two unit-centered grouped dispels; the separate timed self
// packet applies once regardless of how many recipients lose buffs.
function mapIndependentDispelAndSelfBuff(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.ap!==0||meta.tp!==25||meta.uses!==3||
    d.type!==1||d.eff_type!==13||d.timing!==0||d.target!==12||d.selfsel||d.selectable_target_num!==2||
    d.range_s!==1||d.range_l!==5||d.range_h!==2||d.range_m||d.range_w||d.eff_l||d.eff_dst||
    d.reftar||d.line||d.move||d.pierce||d.kback||d.barrier||d.hp_cost||d.invtag?.length||d.strength?.length||
    record.conditions||record.liveBalance?.confirmedEffects?.length||
    record.effectIds?.target?.length!==1||record.effectIds?.self?.length!==1||
    !/^Removes all Buffs from up to 2 targets & raises own Accuracy and bestows Magic Dmg Boost for 3 turns\.$/i.test(record.description??''))return null;
  const [stripId]=record.effectIds.target,[selfId]=record.effectIds.self;
  const strip=effects[stripId],self=effects[selfId],b=self?.data;
  if(!strip?.data||strip.conditions||strip.data.timing!==2||strip.data.chktiming!==1||
    strip.data.chktgt||strip.data.continues?.length||!b||self.conditions||b.chktgt||b.continues?.length||
    b.timing!==2||b.chktiming!==2||b.rate!==200||b.turn!==3)return null;
  const grouped=mapGroupedDirectDispel(sourceEffectFields(strip),strip.data,stripId),rows=sourceEffectFields(self);
  if(!grouped||rows.map(r=>[r.type,r.calc,r.value,r.turns].join(':')).join(',')!=='155:1:30:3,518:30:20:3')return null;
  const stats=rows.map(r=>mapSimpleTimedBuffRow(r,b,'caster'));
  if(stats.some(effect=>!effect))return null;
  const battle={...meta,kind:'status',targetSide:'any',affectedSide:'any',allowSelf:false,allowAffectSelf:false,
    directTwoTargetDispel:true};
  if(!mapIndependentSelection(d,battle,record.description))return null;
  return {...battle,effects:stats,effectsPlan:[grouped,
    ...stats.map((effect,i)=>({op:'apply-timed',recipient:'caster',timing:'on-resolve',sourceId:selfId,
      sourceType:rows[i].type,sourceCalc:rows[i].calc,sourceValue:rows[i].value,effect}))],effectsFullyModeled:true};
}
// Named removals are not a grouped Remove All Buffs attempt. A seal on
// the caster only prevents its own lane; the affected Evasion packet stays separate.
function mapSelectedNamedRemovalsAndEvasion(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.ap!==0||meta.tp!==20||meta.uses!==3||
    d.type!==1||d.eff_type!==5||d.timing!==0||d.target!==12||d.selfsel||d.selectable_target_num!==3||
    d.range_s!==1||d.range_l!==5||d.range_h!==1||d.range_m||d.eff_l||d.eff_dst||d.reftar||d.line||
    d.move||d.pierce||d.kback||d.barrier||d.hp_cost||d.invtag?.length||d.strength?.length||
    record.conditions||record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length||
    record.effectIds?.target?.length!==2||!/^Removes Haste\/Protect\/AP Auto-Restore from up to 3 targets & significantly lowers Evasion Rate for 3 turns\.$/i.test(record.description??''))return null;
  const [removalId,evasionId]=record.effectIds.target;
  const [removal,evasion]=[removalId,evasionId].map(id=>{
    const record=effects[id],b=record?.data,rows=sourceEffectFields(record);
    return b&&!record.conditions&&!b.chktgt&&!b.continues?.length&&b.timing===2&&b.chktiming===1&&
      [null,undefined,100].includes(b.rate)&&rows.every(row=>!row.linkedId&&!row.conditions.length&&!row.tags.length)?{b,rows}:null;
  });
  if(!removal||removal.b.turn||!evasion||evasion.b.turn!==3)return null;
  if(removal.rows.map(row=>[row.type,row.calc,row.value??''].join(':')).join(',')!=='95:31:,105:31:,83:31:'||
    evasion.rows.map(row=>[row.type,row.calc,row.value].join(':')).join(',')!=='156:1:-50')return null;
  const lanes=removal.rows.map(row=>mapDirectRemovalLayer(row,removal.b,removal.rows));
  const [row]=evasion.rows,effect=mapSimpleTimedBuffRow(row,evasion.b);
  if(lanes.join(',')!=='haste,protect,ap-auto-restore'||!effect)return null;
  const battle={...meta,kind:'status',targetSide:'any',affectedSide:'any',allowSelf:false,allowAffectSelf:false,
    directSelectedNamedRemovals:true};
  if(!mapIndependentSelection(d,battle,record.description))return null;
  return {...battle,previewIndependentStats:true,effects:[effect],effectsPlan:[
    ...lanes.map(layer=>({op:'clear-buff-layer',layer,recipient:'affected',timing:'on-resolve',sourceId:removalId})),
    {op:'apply-timed',recipient:'affected',timing:'on-resolve',sourceId:evasionId,
      sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,effect}],effectsFullyModeled:true};
}
// Independently selected stat breaks with a separate current-CT operation.
function mapIndependentCtStatBreak(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.ap!==0||meta.tp<1||d.type!==1||d.timing!==0||
    d.eff_type!==5||d.target!==12||d.selectable_target_num!==2||d.selfsel||
    d.range_s!==1||d.range_m||d.range_w||d.eff_l||d.eff_dst||d.line||d.move||d.pierce||
    d.kback||d.barrier||d.hp_cost||d.strength?.length||d.invtag?.length||record.conditions||
    record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length||record.effectIds?.target?.length!==4||
    !/lowers Debuff Reduction Rate of up to 2 targets, then lowers CT/i.test(record.description??''))return null;
  const read=sourceId=>{
    const buff=effects[sourceId],b=buff?.data,rows=sourceEffectFields(buff);
    return b&&!buff.conditions&&!b.continues?.length&&(b.rate==null||b.rate===100)&&
      rows.every(row=>!row.linkedId&&!row.conditions.length&&!row.tags.length)?{
      b,rows,shape:rows.map(row=>[row.type,row.calc,row.value,row.turns??0].join(':')).join(','),
      packet:{sourceId,recipient:'affected',timing:'on-resolve'}}:null;
  };
  const [pre,ct,luck,other]=record.effectIds.target.map(read);
  if(!pre||!ct||!luck||!other||pre.b.timing!==1||pre.b.chktiming!==6||pre.b.chktgt!==1||
    pre.shape!=='363:1:-100:1'||
    ct.b.timing!==2||ct.b.chktiming!==1||ct.b.chktgt||ct.shape!=='4:22:25:0'||
    luck.b.timing!==2||luck.b.chktiming!==2||luck.b.chktgt||luck.shape!=='27:2:-25:3'||
    other.b.timing!==2||other.b.chktiming!==1||other.b.chktgt||
    other.shape!=='26:2:-25:3,156:1:-50:3,65:3:-25:3,366:1:-20:3')return null;
  const steps=[luck,other].flatMap(({rows,b,packet})=>rows.map(row=>({...packet,op:'apply-timed',
    effect:mapSimpleTimedBuffRow(row,b)??(row.type===366?{status:'stat',key:'crit-dmg-res',name:'Critical Dmg Res',
      amount:row.value,percent:false,turns:row.turns,probability:100}:null),
    sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value})));
  if(steps.some(step=>!step.effect))return null;
  const battle={...meta,kind:'status',targetSide:'any',affectedSide:'any',allowSelf:false,allowAffectSelf:false,
    directTwoTargetStatus:true,holdStatusReflect:d.reftar===1,
    holdDebuffResistance:'This spell’s stat-break result against active Debuff Reduction or Debuff Resistance is not verified.'};
  if(!mapIndependentSelection(d,battle,record.description))return null;
  return {...battle,multiTargetVerified:true,effects:steps.map(step=>step.effect),
    effectsPlan:[{...ct.packet,op:'reduce-current-ct',amount:25,sourceType:4,sourceCalc:22,sourceValue:25},...steps],
    effectsFullyModeled:false,unmodeledEffects:['One-turn Debuff Reduction Rate before the stat breaks',
      ...(d.reftar===1?['Reflect and Runic on this nondamaging spell']:[])]};
}
// Non-damaging independent dispel followed by a distinct outgoing-damage break.
function mapIndependentDispelBreak(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.ap!==0||!meta.tp||d.type!==1||d.eff_type!==5||
    d.target!==12||d.timing!==0||d.selectable_target_num!==2||d.selfsel||d.reftar||d.line||
    d.range_s!==1||d.range_m||d.eff_l||d.eff_dst||d.move||d.pierce||d.kback||d.barrier||d.hp_cost||
    d.invtag?.length||d.strength?.length||record.conditions||record.liveBalance?.confirmedEffects?.length||
    record.effectIds?.self?.length||record.effectIds?.target?.length!==2||
    !/^Removes all Buffs from up to 2 targets, then lowers Buff Enhancement Rate & bestows Dmg Down for 3 turns\.$/i.test(record.description??''))return null;
  const [stripId,breakId]=record.effectIds.target;
  const packets=[stripId,breakId].map(id=>{
    const buff=effects[id],b=buff?.data,rows=sourceEffectFields(buff);
    return b&&!b.chktgt&&!b.continues?.length&&!buff.conditions&&
      rows.every(r=>!r.linkedId&&!r.conditions.length&&!r.tags.length)?{b,rows}:null;
  });
  if(!packets.every(Boolean))return null;
  const [strip,down]=packets;
  const grouped=mapGroupedDirectDispel(strip.rows,strip.b,stripId);
  if(!grouped||strip.b.timing!==1||
    down.b.timing!==2||down.b.chktiming!==2||down.b.rate!==200||down.b.turn!==3||
    down.rows.map(r=>[r.type,r.calc].join(':')).join(',')!=='367:1,536:30,537:30')return null;
  const out=down.rows.slice(1).map(r=>mapFinalDamageDebuff(r,down.b));
  if(!out.every(Boolean))return null;
  const battle={...meta,kind:'status',targetSide:'any',affectedSide:'any',allowSelf:false,allowAffectSelf:false,
    directTwoTargetStatus:true};
  if(!mapIndependentSelection(d,battle,record.description))return null;
  return {...battle,previewIndependentStats:true,effects:out,
    effectsPlan:[grouped,
      ...out.map(effect=>({op:'apply-timed',recipient:'affected',timing:'on-resolve',sourceId:breakId,effect}))],
    effectsFullyModeled:false,unmodeledEffects:['Buff Enhancement Rate Down: effect on existing and subsequent buffs']};
}
// Independent ordinary stat and ailment packets on non-damage commands.
function mapDirectBreakAndAilment(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.ap!==0||d.type!==1||d.eff_type!==5||d.target!==12||d.timing!==0||
    d.selfsel||d.reftar!=null&&d.reftar!==1||d.range_s!==1||d.selectable_target_num>1||d.move||d.pierce||d.kback||d.barrier||d.hp_cost||
    d.invtag?.length||d.strength?.length||record.conditions||record.liveBalance?.confirmedEffects?.length||
    record.effectIds?.self?.length||record.effectIds?.target?.length!==2)return null;
  const prose=record.description??'';
  const footprint=[meta.tp,d.count,d.range_l,d.range_h,d.eff_s??0,d.eff_l??0,d.eff_h??0].join(',');
  let spec;
  if(footprint==='20,3,3,1,0,1,1'&&/^Inflicts Phys Dmg Reduction effect on targets with(?:in)? range for 3 turns & chance of inflicting Slow for 3 turns\.$/i.test(prose))
    spec={stats:'536:30:20',statTiming:2,statRate:200,key:'slow',name:'Slow',type:96,value:50,timing:1};
  if(footprint==='18,3,3,1,0,0,0'&&/^Significantly lowers target's Evasion Rate\/Critical Evasion Rate for 3 turns & chance of inflicting Paralysis for 3 turns\.$/i.test(prose))
    spec={stats:'156:1:-50,159:1:-50',statTiming:1,key:'paralysis',name:'Paralysis',type:88,value:80,timing:2};
  if(footprint==='15,3,4,2,0,1,1'&&/^Jump -2 for targets within range for 3 turns \(Jump minimum 1\) & chance of inflicting Slow for 3 turns\.$/i.test(prose))
    spec={stats:'29:1:-2',statTiming:2,key:'slow',name:'Slow',type:96,value:50,timing:1,jumpMinimum:1};
  // These two archive packets are independent. A resisted Slow
  // does not undo the stat down from its separate source.
  if(d.reftar===1&&footprint==='20,4,3,1,0,0,0'&&/^Lowers target's ATK for 3 turns & chance of inflicting Slow for 3 turns\.$/i.test(prose))
    spec={stats:'21:2:-40',statTiming:2,key:'slow',name:'Slow',type:96,value:50,timing:1};
  if(d.reftar===1&&footprint==='20,4,4,1,0,1,1'&&/^Lowers All Attack Type Res of targets within range for 3 turns & chance of inflicting Slow for 3 turns\.$/i.test(prose))
    spec={stats:'70:3:-15',statTiming:1,key:'slow',name:'Slow',type:96,value:50,timing:1,allAttackDown:true};
  if(d.reftar===1&&footprint==='22,3,3,1,0,1,1'&&/^Significantly lowers Evasion Rate of targets within range for 3 turns & chance of inflicting Curse for 3 turns\.$/i.test(prose))
    spec={stats:'156:1:-50',statTiming:1,key:'curse',name:'Curse',type:549,timing:2};
  if(!spec||d.reftar===1&&spec.key!=='curse'&&!['20,4,3,1,0,0,0','20,4,4,1,0,1,1'].includes(footprint))return null;
  let stats,ailment;
  for(const sourceId of record.effectIds.target){
    const buff=effects[sourceId],b=buff?.data,rows=sourceEffectFields(buff),[row]=rows;
    if(!b||buff.conditions||b.timing!==2||b.chktgt||b.continues?.length||!rows.length||
      rows.some(x=>x.linkedId||x.conditions.length||x.tags.length||x.turns!==3))return null;
    if(!stats&&rows.map(x=>[x.type,x.calc,x.value].join(':')).join(',')===spec.stats&&
      b.chktiming===spec.statTiming&&(spec.statRate!=null?b.rate===spec.statRate:[null,undefined,100].includes(b.rate))){
      stats=rows.map(x=>{
        const effect=spec.allAttackDown?{status:'stat',key:'all-attack-res',name:'All Attack Type Res',amount:x.value,percent:false,turns:3,probability:100}:mapSimpleTimedBuffRow(x,b);
        return effect&&{op:'apply-timed',recipient:'affected',timing:'on-resolve',effect:{...effect,...(spec.jumpMinimum?{jumpMinimum:spec.jumpMinimum}:{})},
          sourceId,sourceType:x.type,sourceCalc:x.calc,sourceValue:x.value};
      });
      if(!stats.every(Boolean))return null;
    }else if(!ailment&&rows.length===1&&row.type===spec.type&&row.calc===30&&row.value===spec.value&&b.rate===25&&b.chktiming===spec.timing){
      ailment={key:spec.key,name:spec.name,turns:3,sourceId,...(spec.key==='paralysis'?{potency:spec.value}:{})};
    }else return null;
  }
  if(!stats||!ailment)return null;
  const gaps=spec.key==='slow'?['Slow reapplication and pending-cast timing']:[spec.name+' reapplication'];
  if(d.reftar===1)gaps.push('Reflect returns the status and independent debuff to the eligible recipient');
  return {kind:'status',holdStatusReflect:d.reftar===1,...(spec.key==='curse'?{holdStatusRefresh:'curse'}:{}),targetSide:'any',affectedSide:'any',allowSelf:false,allowAffectSelf:false,
    manualStatus:ailment,manualAilments:[ailment],previewIndependentStats:true,effects:stats.map(step=>step.effect),
    effectsPlan:[...stats,{op:'apply-ailment',recipient:'affected',timing:'on-resolve',ailment,linked:[]}],
    effectsFullyModeled:false,unmodeledEffects:gaps};
}
// Bounded area control: turn-based Sleep and tick-based Stop are separate
// packets. If they would overlap on one unit, do not invent their order.
function mapDirectSleepStopBreak(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.tp!==20||meta.ap!==0||d.count!==3||
    d.type!==1||d.eff_type!==5||d.target!==12||d.timing!==0||d.selfsel||d.reftar||
    d.range_s!==1||d.range_l!==3||d.range_h!==1||d.eff_s!==0||d.eff_l!==1||d.eff_h!==1||
    d.selectable_target_num>1||d.move||d.pierce||d.kback||d.barrier||d.hp_cost||
    d.invtag?.length||d.strength?.length||record.conditions||record.liveBalance?.confirmedEffects?.length||
    record.effectIds?.self?.length||record.effectIds?.target?.length!==3||
    !/^Lowers AGI of targets within range for 3 turns & chance of inflicting Sleep for 3 turns & chance of inflicting Stop\.$/i.test(record.description??''))return null;
  const ailments=[], plan=[];
  for(const sourceId of record.effectIds.target){
    const buff=effects[sourceId],b=buff?.data,rows=sourceEffectFields(buff),[row]=rows;
    if(!b||buff.conditions||b.timing!==2||b.chktgt||b.continues?.length||rows.length!==1||
      row.linkedId||row.conditions.length||row.tags.length)return null;
    const packet={recipient:'affected',timing:'on-resolve',sourceId,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value};
    if(row.type===26&&row.calc===2&&row.value===-20&&row.turns===3&&b.chktiming===1&&(b.rate==null||b.rate===100)){
      const effect=mapSimpleTimedBuffRow(row,b);
      if(!effect)return null;
      plan.push({...packet,op:'apply-timed',effect});continue;
    }
    if(row.calc!==30||row.value!=null||b.rate!==25)return null;
    const ailment=row.type===86&&row.turns===3&&b.chktiming===2?{key:'sleep',name:'Sleep',turns:3,sourceId}:
      row.type===97&&row.turns===30&&b.chktiming===10?{key:'stop',name:'Stop',turns:30,clock:'ticks',sourceId}:null;
    if(!ailment)return null;
    ailments.push(ailment);
    plan.push({...packet,op:'apply-ailment',ailment,linked:[]});
  }
  if(plan.map(x=>x.sourceType).join(',')!=='26,86,97')return null;
  return {kind:'status',targetSide:'any',affectedSide:'any',allowSelf:false,allowAffectSelf:false,
    manualStatus:ailments[0],manualAilments:ailments,previewIndependentStats:true,holdControlOverlap:true,
    effects:[plan[0].effect],effectsPlan:plan,
    effectsFullyModeled:false,unmodeledEffects:['Sleep and Stop landing together or overlapping an active Sleep or Stop']};
}
// Type 3 / calc 20 here is a flat deduction from current AP, as in
// the archived on-hit AP loss child. Never infer Reflect or line selection.
function mapDirectApCtLoss(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.tp!==0||meta.ap!==22||d.count!==3||
    d.type!==1||d.eff_type!==5||d.target!==12||d.timing!==0||d.selfsel||d.reftar!==1||
    d.range_s!==1||d.range_l!==3||d.range_h!==1||d.eff_s!==0||d.eff_l!==1||d.eff_h!==1||
    d.line||d.range_m||d.selectable_target_num>1||d.move||d.pierce||d.kback||d.barrier||d.hp_cost||d.eff_dst||
    d.strength?.length||d.invtag?.length||record.conditions||record.liveBalance?.confirmedEffects?.length||
    record.effectIds?.self?.length||record.effectIds?.target?.length!==1||
    !/^Lowers AP of targets within range & lowers CT \(S\)\.$/i.test(record.description??''))return null;
  const sourceId=record.effectIds.target[0],buff=effects[sourceId],b=buff?.data,rows=sourceEffectFields(buff);
  if(!b||buff.conditions||b.timing!==2||b.chktiming!==1||b.chktgt||b.turn||b.continues?.length||
    (b.rate!=null&&b.rate!==100)||rows.some(r=>r.linkedId||r.conditions.length||r.tags.length||r.turns)||
    rows.map(r=>[r.type,r.calc,r.value].join(':')).join(',')!=='3:20:30,4:22:20')return null;
  const packet={sourceId,recipient:'affected',timing:'on-resolve'};
  return {kind:'status',targetSide:'any',affectedSide:'any',allowSelf:false,allowAffectSelf:false,holdResourceLossReflect:true,
    effects:[],effectsPlan:[{...packet,op:'reduce-resource',pool:'ap',amount:30,sourceType:3,sourceCalc:20,sourceValue:30},
      {...packet,op:'reduce-current-ct',amount:20,sourceType:4,sourceCalc:22,sourceValue:20}],
    effectsFullyModeled:false,unmodeledEffects:['Reflect on this spell']};
}
// Flat AP loss and current-CT reduction are independent of the Poison roll.
function mapDirectApCtBreakAndPoison(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.tp!==0||meta.ap!==20||d.count!==3||
    d.type!==1||d.eff_type!==5||d.target!==12||d.timing!==0||d.selfsel||d.reftar!==1||
    d.range_s!==1||d.range_l!==3||d.range_h!==1||d.eff_l||d.line||d.range_m||d.range_w||
    d.selectable_target_num>1||d.move||d.pierce||d.kback||d.barrier||d.hp_cost||d.eff_dst||
    d.strength?.length||d.invtag?.length||record.conditions||record.liveBalance?.confirmedEffects?.length||
    record.effectIds?.self?.length||record.effectIds?.target?.length!==3||
    !/^Reduces target's AP & lowers CT \(M\) & lowers All Attack Type Res for 3 turns & chance of inflicting Poison for 3 turns\.$/i.test(record.description??''))return null;
  const source=record.effectIds.target.map(sourceId=>{
    const buff=effects[sourceId],b=buff?.data,rows=sourceEffectFields(buff);
    return b?.timing===2&&!buff.conditions&&!b.chktgt&&!b.continues?.length&&rows.length&&
      rows.every(r=>!r.linkedId&&!r.conditions.length&&!r.tags.length)?{
        b,sourceId,shape:rows.map(r=>[r.type,r.calc,r.value,r.turns??0].join(':')).join(','),
        packet:{sourceId,recipient:'affected',timing:'on-resolve'}}:null;
  });
  const one=(shape,check,rate)=>{const matches=source.filter(s=>s?.shape===shape&&s.b.chktiming===check&&(s.b.rate??100)===rate);
    return matches.length===1?matches[0]:null;};
  const loss=one('3:20:20:0,4:22:25:0',1,100),res=one('70:3:-15:3',1,100),poison=one('84:21:15:3',2,50);
  if(!loss||!res||!poison)return null;
  const effect={status:'stat',key:'all-attack-res',name:'All Attack Type Res',amount:-15,percent:false,turns:3,probability:100};
  const ailment={key:'poison',name:'Poison',turns:3,potency:15,sourceId:poison.sourceId};
  return {kind:'status',targetSide:'any',affectedSide:'any',allowSelf:false,allowAffectSelf:false,
    holdResourceLossReflect:true,holdStatusRefresh:'poison',manualStatus:ailment,manualAilments:[ailment],previewIndependentStats:true,
    effects:[effect],effectsPlan:[
      {...loss.packet,op:'reduce-resource',pool:'ap',amount:20,sourceType:3,sourceCalc:20,sourceValue:20},
      {...loss.packet,op:'reduce-current-ct',amount:25,sourceType:4,sourceCalc:22,sourceValue:25},
      {...res.packet,op:'apply-timed',effect,sourceType:70,sourceCalc:3,sourceValue:-15},
      {...poison.packet,op:'apply-ailment',ailment,linked:[],sourceType:84,sourceCalc:21,sourceValue:15}],
    effectsFullyModeled:false,unmodeledEffects:['Reflect on this spell','Poison reapplication']};
}
// A flat AP loss keyed to either existing survival status, then separate named strips.
function mapStatusGatedApAndNamedRemovals(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.ap!==0||meta.tp!==20||meta.uses!==2||
    d.type!==1||d.eff_type!==13||d.target!==12||d.timing!==0||d.selfsel||d.reftar||d.line||
    d.range_s!==1||d.range_l!==3||d.range_h!==1||d.eff_s!==1||d.eff_l!==2||d.eff_h!==1||
    d.range_m||d.selectable_target_num>1||d.move||d.pierce||d.kback||d.barrier||d.hp_cost||d.eff_dst||
    d.invtag?.length||record.conditions||record.liveBalance?.confirmedEffects?.length||
    record.effectIds?.self?.length||record.effectIds?.target?.length!==2||
    !/^Reduces AP of targets affected by Courage\/Reraise within range & removes Courage\/Reraise\.$/i.test(record.description??''))return null;
  const [formula]=d.strength??[];
  if(d.strength?.length!==1||!formula||formula.type!==100||formula.formula!==40||
    formula.dst!==7||formula.calc!==0||formula.val1!==1||formula.rate1!==20)return null;
  const gates=damageSkillConditions[formula.exc]??[];
  if(gates.map(r=>[r.tar,r.type,r.calc].join(':')).join(',')!=='1:113:4,1:104:4')return null;
  const [resourceId,stripId]=record.effectIds.target;
  const [resource,strip]=[resourceId,stripId].map(id=>{
    const src=effects[id],b=src?.data,rows=sourceEffectFields(src);
    return b&&!src.conditions&&b.timing===2&&b.chktiming===1&&!b.chktgt&&!b.turn&&!b.continues?.length&&
      (b.rate==null||b.rate===100)&&rows.every(r=>!r.linkedId&&!r.conditions.length&&!r.tags.length&&!r.turns)?{b,rows}:null;
  });
  if(!resource||!strip||resource.rows.map(r=>[r.type,r.calc,r.value].join(':')).join(',')!=='3:20:0'||
    strip.rows.map(r=>[r.type,r.calc,r.value??''].join(':')).join(',')!=='113:31:,104:31:')return null;
  const lanes=strip.rows.map(r=>mapDirectRemovalLayer(r,strip.b,strip.rows));
  if(lanes.join(',')!=='courage,reraise')return null;
  const base={recipient:'affected',timing:'on-resolve'};
  return {kind:'status',targetSide:'any',affectedSide:'any',allowSelf:false,allowAffectSelf:false,
    effects:[],effectsPlan:[
      {...base,op:'reduce-resource',pool:'ap',amount:formula.rate1,requiresAnyPriorStatus:lanes,sourceId:resourceId,
        sourceType:3,sourceCalc:20,sourceValue:0,sourceConditionId:formula.exc},
      ...lanes.map(layer=>({...base,op:'clear-buff-layer',layer,sourceId:stripId}))],effectsFullyModeled:true};
}
function mapDirectApLoss(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.tp!==0||d.type!==1||d.eff_type!==5||d.target!==12||
    d.timing!==0||d.selfsel||d.reftar||d.line||d.range_m||d.selectable_target_num>1||
    d.move||d.pierce||d.kback||d.barrier||d.hp_cost||d.strength?.length||d.invtag?.length||
    record.conditions||record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length)return null;
  const ids=record.effectIds?.target??[], footprint=[meta.ap,d.count,d.range_s,d.range_l,d.range_h,d.eff_s??0,d.eff_l??0,d.eff_h??0].join(',');
  const single=ids.length===1&&footprint==='17,3,0,6,1,0,0,0';
  const withParalysis=ids.length===2&&footprint==='18,4,1,3,1,0,1,1';
  if(!single&&!withParalysis)return null;
  let payment,ailment;
  for(const sourceId of ids){
    const buff=effects[sourceId],b=buff?.data,rows=sourceEffectFields(buff),[row]=rows;
    if(!b||buff.conditions||b.timing!==2||b.chktgt||b.continues?.length||rows.length!==1||
      row.linkedId||row.conditions.length||row.tags.length)return null;
    const details={sourceId,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,recipient:'affected',timing:'on-resolve'};
    if(!payment&&b.chktiming===1&&!b.turn&&!row.turns&&(b.rate==null||b.rate===100)&&
      row.type===3&&row.calc===20&&row.value===(single?30:15)){
      payment={...details,op:'reduce-resource',pool:'ap',amount:row.value};continue;
    }
    if(withParalysis&&!ailment&&b.chktiming===2&&b.rate===25&&row.type===88&&row.calc===30&&row.value===80&&row.turns===3){
      ailment={...details,op:'apply-ailment',ailment:{key:'paralysis',name:'Paralysis',turns:3,potency:80,sourceId},linked:[]};continue;
    }
    return null;
  }
  if(!payment||withParalysis!==Boolean(ailment))return null;
  return {kind:'status',targetSide:'any',affectedSide:'any',allowSelf:false,allowAffectSelf:false,
    effects:[],effectsPlan:ailment?[payment,ailment]:[payment],
    ...(ailment?{manualStatus:ailment.ailment,manualAilments:[ailment.ailment],effectsFullyModeled:false,
      unmodeledEffects:['Paralysis reapplication']}: {effectsFullyModeled:true})};
}
// Enemy-only selected area with three independent packets: stored CT,
// a timed Area Attack Res break, and a separate Sleep roll.
function mapDirectAreaCtBreakAndSleep(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.tp!==22||meta.ap!==0||d.count!==3||
    d.type!==1||d.eff_type!==5||d.target!==11||d.timing!==0||d.selfsel||d.reftar||d.line||
    d.range_s!==1||d.range_l!==5||d.range_h!==1||d.eff_s!==1||d.eff_l!==2||d.eff_h!==1||
    d.range_m||d.selectable_target_num>1||d.move||d.pierce||d.kback||d.barrier||d.hp_cost||
    d.invtag?.length||d.strength?.length||record.conditions||record.liveBalance?.confirmedEffects?.length||
    record.effectIds?.self?.length||record.effectIds?.target?.length!==3||
    !/^Lowers CT \(M\) of enemies within range & significantly lowers their Area Attack Res for 3 turns & chance of inflicting Sleep for 3 turns\.$/i.test(record.description??''))return null;
  const plan=[];let sleep,areaRes;
  for(const sourceId of record.effectIds.target){
    const buff=effects[sourceId],b=buff?.data,rows=sourceEffectFields(buff),[row]=rows;
    if(!b||buff.conditions||b.timing!==2||b.chktgt||b.continues?.length||rows.length!==1||
      row.linkedId||row.conditions.length||row.tags.length)return null;
    const packet={sourceId,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,recipient:'affected',timing:'on-resolve'};
    const ordinary=b.chktiming===1&&(b.rate==null||b.rate===100);
    if(ordinary&&row.type===4&&row.calc===22&&row.value===25&&!row.turns&&!b.turn)
      plan.push({...packet,op:'reduce-current-ct',amount:25});
    else if(ordinary&&row.type===311&&row.calc===1&&row.value===-50&&row.turns===3){
      areaRes=mapSimpleTimedBuffRow(row,b);
      if(!areaRes)return null;
      plan.push({...packet,op:'apply-timed',effect:areaRes});
    }else if(row.type===86&&row.calc===30&&row.value==null&&row.turns===3&&b.chktiming===2&&b.rate===35){
      sleep={key:'sleep',name:'Sleep',turns:3,sourceId};
      plan.push({...packet,op:'apply-ailment',ailment:sleep,linked:[]});
    }else return null;
  }
  if(plan.map(x=>x.sourceType).join(',')!=='4,311,86')return null;
  return {kind:'status',targetSide:'enemy',affectedSide:'enemy',allowSelf:false,allowAffectSelf:false,
    previewIndependentStats:true,manualStatus:sleep,manualAilments:[sleep],effects:[areaRes],effectsPlan:plan,
    effectsFullyModeled:false,unmodeledEffects:['Sleep reapplication']};
}
// An adjacent-ally CT grant can include a separate caster-only HP-gated stat.
function mapSplitCtThresholdSupport(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||!meta.tp||meta.ap!==0||d.count!==1||
    d.type!==1||d.eff_type!==10||d.target!==2||d.timing!==0||d.selfsel||d.reftar||d.line||
    d.range_s!==0||d.range_l!==1||d.range_h!==1||d.range_m||d.eff_l||d.eff_dst||
    d.selectable_target_num>1||d.move||d.pierce||d.kback||d.barrier||d.hp_cost||
    d.invtag?.length||d.strength?.length||record.conditions||record.liveBalance?.confirmedEffects?.length||
    record.effectIds?.self?.length!==2||record.effectIds?.target?.length!==1)return null;
  const prose=/^Raises own and ally's CT [(]S[)] & significantly raises own Area Attack Res for 3 turns when HP is 70% or above[.]$/i;
  if(!prose.test(record.description??''))return null;
  const [ctId]=record.effectIds.target;
  if(!record.effectIds.self.includes(ctId))return null;
  const guardId=record.effectIds.self.find(id=>id!==ctId);
  const ct=effects[ctId],guard=effects[guardId],c=ct?.data,g=guard?.data;
  const cr=sourceEffectFields(ct),gr=sourceEffectFields(guard);
  if(!c||!g||ct.conditions||guard.conditions||cr.length!==1||gr.length!==1||
    [c,g].some(b=>b.timing!==2||b.chktiming!==1||b.chktgt||b.rate!=null&&b.rate!==100)||
    [...cr,...gr].some(r=>r.conditions.length||r.tags.length||r.linkedId)||
    c.continues?.length||c.turn!==1||cr[0].type!==4||cr[0].calc!==10||cr[0].value!==250||
    g.continues?.length!==1||g.continues[0]!==177||gr[0].type!==311||
    gr[0].calc!==1||gr[0].value!==40||gr[0].turns!==3)return null;
  const effect={status:'stat',key:'aar',amount:40,percent:false,turns:3,minHpPercent:70,probability:100,name:'Area Attack Res'};
  const ctSteps=['caster','affected'].map(recipient=>({op:'raise-ct',recipient,timing:'on-resolve',
    sourceId:ctId,sourceType:4,sourceCalc:10,sourceValue:250,amount:25}));
  return {kind:'buff',targetSide:'ally',affectedSide:'ally',allowSelf:false,allowAffectSelf:false,effects:[effect],
    effectsPlan:[...ctSteps,{op:'apply-timed',recipient:'caster',timing:'on-resolve',sourceId:guardId,
      sourceType:311,sourceCalc:1,sourceValue:40,effect}],
    effectsFullyModeled:true};
}
// Short-range-excluding area status: the minimum applies to the aim
// panel, while the archived square and height govern affected tiles.
function mapAreaCtAndChainBreak(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.tp!==28||meta.ap!==0||d.count!==2||
    d.type!==1||d.eff_type!==5||d.target!==12||d.timing!==0||d.selfsel||d.reftar||d.line||
    d.range_s!==1||d.range_m!==2||d.range_l!==4||d.range_h!==2||
    d.eff_s!==2||d.eff_l!==1||d.eff_h!==1||d.selectable_target_num>1||
    d.move||d.pierce||d.kback||d.barrier||d.hp_cost||d.eff_dst||d.invtag?.length||
    d.strength?.length||record.conditions||record.liveBalance?.confirmedEffects?.length||
    record.effectIds?.self?.length||record.effectIds?.target?.length!==2||
    !/^Lowers CT \(M\) of targets within range & lowers Elemental Chain Res for 3 turns[.]$/i.test(record.description??''))return null;
  const [ctId,chainId]=record.effectIds.target;
  const ct=mapLandingGuardRows(effects,ctId,'4:22:25:'),chain=mapLandingGuardRows(effects,chainId,'357:1:-30:3');
  if(!ct||!chain)return null;
  const br=mapSimpleTimedBuffRow(chain.rows[0],chain.b);
  if(br?.key!=='element-chain-res'||br.amount!==-30||br.turns!==3)return null;
  const packet={recipient:'affected',timing:'on-resolve'};
  return {kind:'status',targetSide:'any',affectedSide:'any',allowSelf:false,allowAffectSelf:false,
    effects:[br],effectsPlan:[
      {...packet,op:'reduce-current-ct',amount:25,sourceId:ctId,sourceType:4,sourceCalc:22,sourceValue:25},
      {...packet,op:'apply-timed',effect:br,sourceId:chainId,sourceType:357,sourceCalc:1,sourceValue:-30}],
    effectsFullyModeled:true};
}
// Split destination-centered ally effects from independent caster packets.
// Affected-only stat packets do not speculate about the caster overlap.
function mapLandingGuardRows(effects,sourceId,signature,rate,linked=false){
  const buff=effects[sourceId],b=buff?.data,rows=sourceEffectFields(buff);
  if(!b||buff.conditions||b.timing!==2||b.chktiming!==1||b.chktgt||b.continues?.length||
    (rate===200?b.rate!==200:b.rate!=null&&b.rate!==100)||
    rows.some(r=>Boolean(r.linkedId)!==linked||r.conditions.length||r.tags.length)||
    rows.map(r=>[r.type,r.calc,r.value,r.turns].join(':')).join(',')!==signature)return null;
  return {b,rows,sourceId};
}
function mapLandingGuardStats(packet,recipient,convert=mapSimpleTimedBuffRow){
  return packet?.rows.map(r=>{
    const effect=convert(r,packet.b,recipient);
    return effect?{op:'apply-timed',recipient,timing:'on-resolve',sourceId:packet.sourceId,sourceType:r.type,sourceCalc:r.calc,sourceValue:r.value,
      effect,...(recipient==='affected'?{excludeCaster:true}:{})}:null;
  });
}
function mapLandingMixedStatBarrier(record,d,effects,meta,links){
  const barrier=d.barrier,prose=record.description??'';
  if(meta.unsupported||meta.cast!=='instant'||!meta.landingSupport||d.type!==1||d.eff_type!==4||
    d.target!==10||d.timing!==0||d.reftar||d.line||d.selfsel||d.hp_cost||d.pierce||d.kback||d.range_m||
    d.move?.type!==2||d.move.flock!==3||!d.move.ismov||d.move.height!==1||
    d.range_s!==1||d.range_h!==1||d.eff_s!==0||d.eff_l!==1||d.eff_h!==1||
    meta.tp!==36||meta.ap!==0||d.count!==3||d.strength?.length||d.invtag?.length||
    d.selectable_target_num>1||record.conditions||record.liveBalance?.confirmedEffects?.length||
    barrier?.self!==1||barrier.type!==3||barrier.tar!==1)return null;
  const selfIds=record.effectIds?.self??[],allyIds=record.effectIds?.target??[];
  const shield=archiveMapBarrier(barrier,prose,'self');
  if(!shield)return null;
  let self,allies;
  const grants=[];
  const gaps=['Whether allied stat buffs also affect the caster','Barrier overlap on landing'];
  const read=(id,sig,rate,linked)=>mapLandingGuardRows(effects,id,sig,rate,linked);
  const caster=(id,sig,convert)=>mapLandingGuardStats(read(id,sig),'caster',convert);
  if(d.range_l===4&&selfIds.length===1&&allyIds.length===1&&barrier.val===2&&barrier.scut===100&&barrier.ecut===100&&
    /^Raises ATK\/MAG\/AGI of allies within area around self for 3 turns after movement to target panel & bestows a barrier on self that fully negates Dmg \(2 times\) & raises own Luck\/Evasion Rate for 2 turns\.$/i.test(prose)){
    self=caster(selfIds[0],'27:2:40:2,156:1:60:2');
    allies=mapLandingGuardStats(read(allyIds[0],'21:2:20:3,23:2:20:3,26:2:20:3'),'affected');
  }else if(d.range_l===3&&selfIds.length===2&&allyIds.length===3&&barrier.val===4&&barrier.scut===50&&barrier.ecut===50&&
    /^Raises DEF\/SPR & significantly raises DEF\/SPR Debuff Res of allies within area around self for 3 turns after movement to target panel & bestows on them Phys\/Magic Dmg Reduction of Wider Attack Area \(20%\) for 3 turns & on them and self an effect on hit that seals target's Barrier Destruction for 3 turns & bestows Protect and Reraise \(S\) on self for 3 turns & puts up a barrier on self that reduces Dmg by 50% \(4 hits\)\.$/i.test(prose)){
    const resist=read(allyIds[0],'24:1:20:3,22:1:20:3,203:1:100:3,205:1:100:3');
    const wide=mapLandingGuardStats(read(allyIds[2],'532:30:20:3,533:30:20:3',200),'affected');
    const seal=read(allyIds[1],'509:30:1:3',200,true);
    const guard=caster(selfIds[0],'105:30:25:3');
    const revive=caster(selfIds[1],'104:11:25:3',(r,b)=>mapOrdinarySurvival(r,b,prose));
    if(!resist||!wide||seal?.rows[0].linkedId!=='BUFF_FF15_GLDS_M_3_HIT'||!guard||!revive)return null;
    const defense=mapLandingGuardStats({...resist,rows:resist.rows.slice(0,2)},'affected');
    self=[...guard,...revive];allies=[...defense,...wide];
    const source=effects[allyIds[1]],before=!source.conditions&&mapArchiveBeforeContactSeals(seal.rows[0],source.data,links,prose);
    if(before)grants.push({...before,recipient:'affected',timing:'on-resolve',sourceId:allyIds[1],sourceType:509,sourceCalc:30,sourceValue:1});
    else gaps.push('Granted Barrier Destruction seal timing (pre-damage or actual landed hit)');
    gaps.push('DEF/SPR-specific Debuff Res in the landing roll','Reraise overlap with an already-active grant');
  }
  if(!self?.every(Boolean)||!allies?.every(Boolean))return null;
  return {kind:'buff',targetSide:'ally',affectedSide:'ally',allowSelf:true,allowAffectSelf:true,
    landingSupport:{...meta.landingSupport,landOnly:true},effects:[...self,...allies].map(x=>x.effect),
    effectsPlan:[...allies,...self,...grants,{...shield,recipient:'caster',verifyPrior:true}],
    effectsFullyModeled:false,unmodeledEffects:gaps};
}
// Locked ally-area support with a caster-only buff and two explicit
// recipient-owned Reraise children. Reuse the same revive and stat paths
// as other source-verified triggers; do not fire children at cast time.
function mapChargedLinkedElementReraise(record,d,effects,meta,skills){
  if(meta.unsupported||meta.cast!=='pending'||meta.castSpeed!==360||meta.tp!==30||meta.ap!==0||meta.uses!==4||
    d.type!==1||d.timing!==0||d.eff_type!==4||d.target!==10||d.selfsel!==1||d.ct_type!==1||d.ct_lock!==1||
    d.range_s!==1||d.range_l!==3||d.range_h!==1||d.eff_s!==0||d.eff_l!==1||d.eff_h!==1||
    d.hp_cost||d.move||d.kback||d.barrier||d.invtag?.length||d.selectable_target_num>1||record.conditions||
    record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length!==1||record.effectIds?.target?.length!==4||
    !/^Bestows Reraise [(]XS[)] on allies within range & the additional effect "raises All Element Res while under Reraise" & raises Max HP, DEF and SPR for 4 turns & after reviving via Reraise, raises own CT [(]M[)] and All Element Res for 3 turns & raises own Healing Power for 4 turns[.]$/i.test(record.description??''))return null;
  const [ref]=d.strength??[],[gate,ids]=mapStatusLinkedIndex[ref?.exc]??[];
  if(d.strength?.length!==1||ref.type!==100||ref.formula!==5||ref.dst!==21||ref.calc!==0||ref.val1!==1||ref.rate1!==100||
    gate!==104||ids?.length!==1)return null;
  const read=id=>{
    const f=effects[id],b=f?.data,rows=sourceEffectFields(f);
    return !f?.conditions&&b?.timing===2&&!b.chktgt&&!b.continues?.length&&rows.length&&
      rows.every(r=>!r.conditions.length&&!r.tags.length)?{id,b,rows}:null;
  };
  const [revive,linked,stats,children]=record.effectIds.target.map(read), heal=read(record.effectIds.self[0]);
  if(!revive||!linked||!stats||!children||!heal||linked.id!==ids[0]||
    [revive,linked,stats,heal].some(p=>p.rows.some(f=>f.linkedId)))return null;
  const fields=p=>p.rows.map(f=>[f.type,f.calc,f.value??0,f.turns??0].join(':')).join(',');
  if(fields(revive)!=='104:11:20:0'||revive.b.rate!==200||revive.b.chktiming!==0||revive.b.turn||
    fields(linked)!=='50:3:20:0'||linked.b.rate!=null||linked.b.chktiming!==0||linked.b.turn||
    fields(stats)!=='1:2:20:4,22:1:30:4,24:1:30:4'||stats.b.chktiming!==1||stats.b.rate!=null||
    fields(children)!=='515:30:1:0,515:30:1:0'||children.b.rate!==200||children.b.chktiming!==0||children.b.turn||
    fields(heal)!=='347:1:30:4'||heal.b.chktiming!==2||heal.b.rate!=null)return null;
  const reviveRule=mapOrdinarySurvival(revive.rows[0],revive.b,record.description);
  const health=mapMatchedMaxHp(stats.rows[0],stats.b,record.description);
  const def=stats.rows.slice(1).map(f=>mapSimpleTimedBuffRow(f,stats.b));
  const power=mapSimpleTimedBuffRow(heal.rows[0],heal.b);
  const childrenPlans=children.rows.map(f=>mapAfterReraisePayload(f,children.b,skills,effects,record.description));
  if(childrenPlans.some(x=>!x))return null;
  const payload=mapRevivalPayloadFields(childrenPlans);
  if(!reviveRule||!health||def.some(x=>!x)||power?.key!=='healing-power'||payload?.afterReraiseCt!==30||
    payload.afterReraiseTimed?.length!==1||payload.afterReraiseTimed[0].key!=='all-element-res'||
    payload.afterReraiseTimed[0].amount!==20||payload.afterReraiseTimed[0].turns!==3)return null;
  const packet=(p,f)=>({sourceId:p.id,sourceType:f.type,sourceCalc:f.calc,sourceValue:f.value,timing:'on-resolve'});
  const timed=(p,f,effect,recipient='affected',extra={})=>({...packet(p,f),recipient,op:'apply-timed',effect,...extra});
  const standing={status:'stat',key:'all-element-res',amount:20,percent:false,turns:null,probability:100,name:'All Element Res'};
  const effectsPlan=[timed(revive,revive.rows[0],{...reviveRule,...payload},'affected',{holdActiveReraise:true,
      revivalSource:{id:children.id,children:children.rows.map(f=>f.linkedId)}}),
    {...packet(linked,linked.rows[0]),recipient:'affected',op:'apply-status-linked',conditionRef:ref.exc,gate:'reraise',requiresNewStatus:true,effect:standing},
    timed(stats,stats.rows[0],health),...def.map((f,i)=>timed(stats,stats.rows[i+1],f)),
    timed(heal,heal.rows[0],power,'caster')];
  // Same unit-lock and diamond-area release as the confirmed Cleric Erase
  // path, but recipient allegiance and range are this record's own.
  return {kind:'buff',targetSide:'ally',affectedSide:'ally',allowSelf:true,allowAffectSelf:true,followLockedArea:true,holdChangedArea:true,
    effects:effectsPlan.filter(step=>step.op==='apply-timed').map(step=>step.effect),effectsPlan,effectsFullyModeled:false,
    unmodeledEffects:['Replacing an already-active Reraise; a changed panel-aimed area is unverified']};
}
// Independently verified Reraise with an Area Res child gated on this
// grant. The subsequent reaction stays out of the cast-time packet.
function mapReraiseLinkedAreaSupport(record,d,effects,meta,skills){
  if(meta.unsupported||meta.cast!=='instant'||meta.tp!==26||meta.ap!==0||d.count!==2||
    d.type!==1||d.eff_type!==4||d.target!==0||d.selfsel!==1||d.timing!==0||d.range_l||d.eff_l||
    d.move||d.barrier||d.hp_cost||d.invtag?.length||record.conditions||record.liveBalance?.confirmedEffects?.length||
    record.effectIds?.self?.length||record.effectIds?.target?.length!==2||
    !/^Bestows Reraise \(L\) on self & the additional effect "raises Area Attack Res while under Reraise" & bestows Spikes \(4 times\) on self after reviving via Reraise\.$/i.test(record.description??''))return null;
  const [strength]=d.strength??[];
  const [gate,ids]=(typeof mapStatusLinkedIndex==='undefined'?{}:mapStatusLinkedIndex)[strength?.exc]??[];
  if(d.strength?.length!==1||strength.type!==100||strength.formula!==5||strength.dst!==21||strength.calc!==0||
    strength.val1!==1||strength.rate1!==100||gate!==104||ids?.length!==1||!record.effectIds.target.includes(ids[0]))return null;
  const childId=ids[0],sourceId=record.effectIds.target.find(id=>id!==childId);
  const parent=effects[sourceId],child=effects[childId],pb=parent?.data,cb=child?.data;
  const rows=sourceEffectFields(parent),linked=sourceEffectFields(child),[revive,reaction]=rows,[area]=linked;
  if(!pb||!cb||parent.conditions||child.conditions||rows.length!==2||linked.length!==1||
    pb.turn||pb.chktiming!==0||pb.rate!==200||cb.turn||cb.timing!==2||cb.chktiming!==0||cb.chktgt||
    cb.continues?.length||cb.rate!=null&&cb.rate!==100||
    revive.type!==104||revive.calc!==11||revive.value!==50||reaction.type!==515||reaction.calc!==30||
    reaction.value!==1||reaction.conditions.length||reaction.tags.length||
    area.type!==311||area.calc!==1||area.value!==15||area.linkedId||area.conditions.length||area.tags.length)return null;
  const shield=skills?.[reaction.linkedId];
  const b=shield?.data?.barrier;
  if(!shield||shield.conditions||shield.data.target!==0||shield.data.selfsel!==1||shield.data.timing!==0||
    shield.effectIds?.self?.length||shield.effectIds?.target?.length||shield.data.strength?.length||
    b?.type!==9||b.tar!==1||b.val!==4||b.ecut!==50||b.eref!==40)return null;
  const effect=mapOrdinarySurvival(revive,pb,record.description);
  const defense=mapSimpleTimedBuffRow({...area,turns:1},cb);
  if(!effect||!defense)return null;
  const step=(f,id)=>({recipient:'caster',timing:'on-resolve',sourceId:id,
    sourceType:f.type,sourceCalc:f.calc,sourceValue:f.value});
  return {kind:'buff',targetSide:'self',allowSelf:true,effects:[effect],effectsPlan:[
    {op:'apply-timed',...step(revive,sourceId),effect},
    {op:'apply-status-linked',...step(area,childId),gate:'reraise',requiresNewStatus:true,effect:{...defense,turns:null}}],
    effectsFullyModeled:false,unmodeledEffects:['Four-hit Spikes after a successful Reraise (reaction and overlapping mitigation)',
      'Replacement of an already-active Reraise','Removing Reraise before Area Res is evaluated']};
}
// This checked unit-centered form is not the same effect type as the
// panel-aimable Cleric Erase. Preserve the cast reservation if the area changes.
function mapChargedAreaCleanseResistance(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='pending'||meta.castSpeed!==360||meta.tp!==18||meta.ap!==0||
    d.ct_type!==1||d.ct_lock!==1||d.type!==1||d.eff_type!==4||d.target!==12||d.timing!==0||d.selfsel!==1||
    d.count!==4||d.range_s!==1||d.range_l!==4||d.range_h!==2||d.eff_s!==0||d.eff_l!==1||d.eff_h!==1||
    d.line||d.reftar||d.range_m||d.move||d.pierce||d.kback||d.hp_cost||d.barrier||d.eff_dst||
    d.strength?.length||d.invtag?.length||d.selectable_target_num>1||record.conditions||record.liveBalance?.confirmedEffects?.length||
    record.effectIds?.target?.length!==2||record.effectIds?.self?.length!==1||
    !/^Removes all Debuffs from targets within range & significantly raises Debuff Res for 3 turns & raises own CT \(M\)\.$/i.test(record.description??''))return null;
  const [stripId,guardId]=record.effectIds.target,[ctId]=record.effectIds.self;
  const read=id=>{
    const buff=effects[id],b=buff?.data,rows=sourceEffectFields(buff);
    return b&&b.timing===2&&b.chktiming===1&&!b.chktgt&&!buff.conditions&&
      !b.continues?.length&&(b.rate==null||b.rate===100)&&rows.length&&
      rows.every(r=>!r.linkedId&&!r.conditions.length&&!r.tags.length)?{b,rows}:null;
  };
  const clear=read(stripId),ward=read(guardId),ct=read(ctId);
  if(!clear||!ct||!ward||ward.rows.length!==1||ct.rows.length!==1||
    clear.rows.map(r=>[r.type,r.calc].join(':')).join(',')!=='142:33,536:31,537:31,565:31,566:31'||
    clear.rows.some(r=>r.value!=null||!mapDebuffCleanseField(r,clear.b,clear.rows)))return null;
  const [g]=ward.rows,[c]=ct.rows;
  if(g.type!==200||g.calc!==1||g.value!==50||g.turns!==3||
    c.type!==4||c.calc!==10||c.value!==400||c.turns||ct.b.turn)return null;
  const packet=(sourceId,recipient='affected')=>({sourceId,recipient,timing:'on-resolve'});
  const effect={status:'stat',key:'debuff-res',name:'Debuff Resistance',amount:50,turns:3,probability:100,percent:false};
  return {kind:'buff',targetSide:'any',affectedSide:'any',allowSelf:true,allowAffectSelf:true,holdChangedArea:true,
    effects:[effect],effectsPlan:[
      {...packet(stripId),op:'clear-buff-layer',layer:'debuffs',fields:clear.rows.map(r=>[r.type,r.calc])},
      {...packet(guardId),op:'apply-timed',effect,sourceType:200,sourceCalc:1,sourceValue:50},
      {...packet(ctId,'caster'),op:'raise-ct',amount:40,sourceType:4,sourceCalc:10,sourceValue:400}],
    effectsFullyModeled:false,unmodeledEffects:['Charged release after movement or recipient changes',
      'Explicit panel targeting for this variant','Debuff Resistance coverage for other effect paths']};
}
// A charged ally area plus a separately declared caster buff. This
// alternate record uses the same source on both sides, not two stacks.
function mapChargedAreaHasteResistance(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='pending'||meta.castSpeed!==360||meta.tp!==26||meta.ap!==0||
    d.ct_type!==1||d.ct_lock!==1||d.type!==1||d.eff_type!==4||d.target!==2||d.timing!==0||d.selfsel||
    d.count!==3||d.range_s!==1||d.range_l!==3||d.range_h!==2||d.eff_s!==0||d.eff_l!==1||d.eff_h!==1||
    d.line||d.reftar||d.range_m||d.move||d.pierce||d.kback||d.hp_cost||d.barrier||d.eff_dst||
    d.strength?.length||d.invtag?.length||d.selectable_target_num>1||record.conditions||record.liveBalance?.confirmedEffects?.length||
    record.effectIds?.target?.length!==1||record.effectIds?.self?.length!==1||
    record.effectIds.self[0]!==record.effectIds.target[0]||
    !/^Bestows Haste on self and allies within range for 4 turns & raises Wind Res for 4 turns\.$/i.test(record.description??''))return null;
  const sourceId=record.effectIds.target[0];
  const packet=mapLandingGuardRows(effects,sourceId,'95:30:42:4,44:3:20:4');
  if(!packet)return null;
  const shared=[{status:'haste',turns:4,probability:100},mapSimpleTimedBuffRow(packet.rows[1],packet.b)];
  if(shared[1]?.key!=='ewi')return null;
  const effectsPlan=['affected','caster'].flatMap(recipient=>packet.rows.map((row,i)=>({
    op:'apply-timed',recipient,timing:'on-resolve',sourceId,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,
    effect:shared[i],...(recipient==='affected'?{excludeCaster:true}:{})
  })));
  return {kind:'buff',targetSide:'ally',affectedSide:'ally',allowSelf:false,allowAffectSelf:false,holdChangedArea:true,
    effects:shared,effectsPlan,effectsFullyModeled:false,
    unmodeledEffects:['Charged release after movement or recipient changes']};
}
// Independently targeted non-damaging AP deduction and chance-to-Confuse.
function mapSelectedApLossAndConfusion(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.ap!==20||meta.tp!==0||meta.uses!==4||
    d.type!==1||d.eff_type!==5||d.timing!==0||d.target!==12||d.selfsel||d.reftar!==undefined&&d.reftar!==0||
    d.selectable_target_num!==2||d.range_s!==1||d.range_l!==4||d.range_h!==2||d.range_m!==2||
    d.line!==1||d.range_buff!==1||d.range_bns||d.eff_l||d.eff_dst||d.range_w||d.pierce||
    d.move||d.kback||d.barrier||d.hp_cost||d.strength?.length||d.invtag?.length||record.conditions||
    record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length||record.effectIds?.target?.length!==2||
    !/^Reduces AP of up to 2 targets & chance of inflicting Confusion for 3 turns\.$/i.test(record.description??''))return null;
  const [apId,ailmentId]=record.effectIds.target;
  const pair=[apId,ailmentId].map(id=>{
    const src=effects[id],b=src?.data,rows=sourceEffectFields(src),[row]=rows;
    return b&&b.timing===2&&!src.conditions&&!b.chktgt&&!b.continues?.length&&rows.length===1&&
      !row.linkedId&&!row.conditions.length&&!row.tags.length?{b,row}:null;
  });
  const [ap,confusion]=pair;
  if(!ap||!confusion||ap.b.chktiming!==1||ap.b.turn||ap.row.turns||
    ap.b.rate!=null&&ap.b.rate!==100||ap.row.type!==3||ap.row.calc!==20||ap.row.value!==15||
    confusion.b.chktiming!==2||confusion.b.rate!==25||confusion.row.type!==89||confusion.row.calc!==30||
    confusion.row.turns!==3||confusion.row.value!=null)return null;
  const spec={key:'confusion',name:'Confusion',turns:3,sourceId:ailmentId};
  const base={recipient:'affected',timing:'on-resolve'};
  return {kind:'status',targetSide:'any',affectedSide:'any',allowSelf:false,allowAffectSelf:false,
    directTwoTargetStatus:true,holdStatusRefresh:'confusion',manualStatus:spec,manualAilments:[spec],
    effectsPlan:[{...base,op:'reduce-resource',sourceId:apId,pool:'ap',amount:ap.row.value,sourceType:3,sourceCalc:20,sourceValue:15},
      {...base,op:'apply-ailment',sourceId:ailmentId,ailment:spec,linked:[]}],
    effectsFullyModeled:false,unmodeledEffects:['Confusion reapplication to an already Confused target']};
}
// Bounded direct status packets roll independently for each effect and recipient.
function mapSelectedIndependentAilments(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.tp!==20||meta.ap!==0||
    d.type!==1||d.eff_type!==5||d.timing!==0||d.target!==12||d.selfsel||
    d.range_s!==1||
    d.line||d.range_m||d.range_w||d.range_buff||d.eff_l||d.eff_dst||d.pierce||
    d.move||d.kback||d.barrier||d.hp_cost||d.strength?.length||d.invtag?.length||record.conditions||
    record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length||record.effectIds?.target?.length!==2)return null;
  const prose=record.description??'';
  const pair=meta.uses===3&&d.selectable_target_num===2&&d.range_l===4;
  let expected,refresh,gaps,overlap;
  if(pair&&d.range_h===1&&!d.reftar&&/^Chance of inflicting Poison\/Paralysis on up to 2 targets for 3 turns\.$/i.test(prose)){
    expected=[
      {type:84,calc:21,rate:50,value:15,potency:15,key:'poison',name:'Poison',turns:3,check:2},
      {type:88,calc:30,rate:25,value:80,potency:80,key:'paralysis',name:'Paralysis',turns:3,check:2}
    ];
    refresh=['poison','paralysis'];
    gaps=['Poison or Paralysis reapplication','Paralysis movement/action roll and timing'];
  }else if(pair&&d.range_h===2&&d.reftar===1&&/^Chance of inflicting Doom & chance of inflicting Immobilize on up to 2 targets for 3 turns\.$/i.test(prose)){
    // For Doom the archive count is 4; raw turn=5 is its container.
    expected=[
      {type:102,calc:30,rate:25,value:4,key:'doom',name:'Doom',turns:4,rawTurns:5,check:1},
      {type:99,calc:30,rate:25,key:'immobilize',name:'Immobilize',turns:3,check:2}
    ];
    refresh=['immobilize'];
    gaps=['Reflect on this selected status pair','Immobilize reapplication'];
  }else if(meta.uses===4&&!d.selectable_target_num&&d.range_l===3&&d.range_h===2&&d.reftar===1&&
    /^Chance of inflicting Paralysis\/Petrify on target\.$/i.test(prose)){
    expected=[
      {type:88,calc:30,rate:25,value:80,potency:80,key:'paralysis',name:'Paralysis',turns:3,check:2},
      {type:91,calc:30,rate:10,key:'petrify',name:'Petrify',turns:null,rawTurns:1,check:1,persistent:true}
    ];
    refresh=['paralysis','petrify'];
    overlap=refresh;
    gaps=['Simultaneous Paralysis and Petrify; Paralysis movement/action rolls and refresh',
      'Reflect and Petrify against committed casts or the last surviving side'];
  }else return null;
  const sources=record.effectIds.target.map(sourceId=>{
    const src=effects[sourceId],b=src?.data,rows=sourceEffectFields(src),[row]=rows;
    return b&&b.timing===2&&!src.conditions&&!b.chktgt&&!b.continues?.length&&rows.length===1&&
      !row.linkedId&&!row.conditions.length&&!row.tags.length?{sourceId,b,row}:null;
  });
  if(sources.some(row=>!row))return null;
  const ailments=expected.map(spec=>{
    const match=sources.filter(({b,row})=>b.chktiming===spec.check&&b.rate===spec.rate&&
      row.type===spec.type&&row.calc===spec.calc&&row.value===spec.value&&row.turns===(spec.rawTurns??spec.turns));
    return match.length===1?{key:spec.key,name:spec.name,turns:spec.turns,sourceId:match[0].sourceId,
      ...(spec.potency!=null?{potency:spec.potency}:{}),...(spec.persistent?{persistent:true}:{})}:null;
  });
  if(ailments.some(spec=>!spec))return null;
  return {kind:'status',targetSide:'any',affectedSide:'any',allowSelf:false,allowAffectSelf:false,
    ...(pair?{directTwoTargetStatus:true}:{}),holdStatusRefresh:refresh,...(overlap?{holdPairedAilments:overlap}:{}),...(d.reftar===1?{holdStatusReflect:true}:{}),
    manualStatus:ailments[0],manualAilments:ailments,effectsPlan:ailments.map((ailment,i)=>({op:'apply-ailment',
      recipient:'affected',timing:'on-resolve',sourceId:ailment.sourceId,sourceType:expected[i].type,sourceCalc:expected[i].calc,
      sourceValue:expected[i].value,ailment,linked:[]})),effectsFullyModeled:false,
    unmodeledEffects:gaps};
}
// These independently selected unit spells share one bounded archive schema.
function mapTwoTargetStatus(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||!(meta.tp>0)||meta.ap!==0||d.type!==1||d.timing!==0||
    d.eff_type!==5||d.target!==12||d.selectable_target_num!==2||d.range_s!==1||d.range_l!==4||
    ![1,2].includes(d.range_h)||d.selfsel||d.eff_l||d.eff_dst||d.range_m||d.range_w||d.line||
    d.move||d.kback||d.barrier||d.pierce||d.hp_cost||d.strength?.length||d.invtag?.length||record.conditions||
    record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length||record.effectIds?.target?.length!==1||
    ![undefined,0,1].includes(d.reftar))return null;
  const sourceId=record.effectIds.target[0],buff=effects[sourceId],b=buff?.data,rows=sourceEffectFields(buff),[row]=rows;
  if(!b||buff.conditions||b.timing!==2||b.chktiming!==2||b.chktgt||b.continues?.length||rows.length!==1||
    row.calc!==30||row.linkedId||row.conditions.length||row.tags.length)return null;
  const names={88:['paralysis','Paralysis',3,40],90:['charm','Charm',3,25],98:['stun','Stun',1,25],100:['disable','Disable',3,25]};
  const spec=names[row.type];
  if(!spec)return null;
  const [key,name,turns,rate]=spec;
  if(row.turns!==turns||b.rate!==rate||!String(record.description??'').match(new RegExp(
    '^Chance of inflicting '+name+' on up to (2|two) targets for '+turns+' turns?\\.$','i'))||
    (key==='paralysis'?row.value!==80:row.value!=null))return null;
  const ailment={key,name,turns,sourceId,...(key==='paralysis'?{potency:row.value}:{})};
  const gaps=[name+' reapplication'];
  if(d.reftar===1)gaps.push('Reflect on this status spell');
  if(key==='charm')gaps.push('Charmed turn allegiance and AI');
  if(key==='paralysis')gaps.push('Paralysis movement/action roll and timing');
  return {kind:'status',targetSide:'any',allowSelf:false,allowAffectSelf:false,directTwoTargetStatus:true,
    holdStatusReflect:d.reftar===1,holdStatusRefresh:key,manualStatus:ailment,manualAilments:[ailment],
    effectsPlan:[{op:'apply-ailment',recipient:'affected',timing:'on-resolve',ailment,linked:[]}],
    effectsFullyModeled:false,unmodeledEffects:gaps};
}
// Owner-confirmed ordinary Petrify has no natural expiry. The compact
// archive's turn=1 is not a duration for this exact status application.
function mapPetrifyCast(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='pending'||meta.castSpeed!==360||meta.ap!==0||meta.tp!==20||
    d.type!==1||d.timing!==0||d.count!==4||d.target!==12||d.eff_type!==5||d.ct_type!==1||d.ct_lock!==1||
    d.reftar!==1||d.selfsel||d.range_s!==1||d.range_l!==3||d.range_h!==1||d.eff_l||d.range_m||d.eff_dst||
    d.line||d.pierce||d.move||d.kback||d.barrier||d.hp_cost||d.selectable_target_num>1||d.strength?.length||
    d.invtag?.length||record.conditions||record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length||
    record.effectIds?.target?.length!==1||!/^Chance of inflicting Petrify on target\.$/i.test(record.description??''))return null;
  const sourceId=record.effectIds.target[0],buff=effects[sourceId],b=buff?.data,rows=sourceEffectFields(buff),[row]=rows;
  if(!b||buff.conditions||b.timing!==2||b.chktiming!==1||b.chktgt||b.continues?.length||b.rate!==15||
    rows.length!==1||row.type!==91||row.calc!==30||row.turns!==1||row.value!=null||row.linkedId||row.conditions.length||row.tags.length)return null;
  const ailment={key:'petrify',name:'Petrify',turns:null,sourceId,persistent:true};
  return {kind:'status',targetSide:'any',allowSelf:false,allowAffectSelf:false,holdChangedArea:true,
    holdStatusReflect:true,holdStatusRefresh:'petrify',manualStatus:ailment,manualAilments:[ailment],
    effectsPlan:[{op:'apply-ailment',recipient:'affected',timing:'on-resolve',ailment,linked:[]}],
    effectsFullyModeled:false,unmodeledEffects:['Petrified side battle-end rules, interactions other than cleansing, and casts already committed by the recipient',
      'Reflect on this spell and charged release after movement or recipient changes']};
}
// The charged Wizard family and Melnia's immediate line share only the
// archive-proven Berserk packet. Aim geometry and charge remain per record.
function mapDirectBerserk(record,d,effects,meta){
  const charged=meta.cast==='pending'&&meta.castSpeed===360&&meta.tp===17&&d.count===5&&
    d.ct_type===1&&d.ct_lock===1&&d.reftar===1&&d.range_l===3&&!d.range_m&&!d.line;
  const line=record.id==='SK_LW_MLNA_S_4'&&meta.cast==='instant'&&meta.tp===18&&d.count===4&&
    !d.ct_type&&!d.ct_lock&&!d.reftar&&d.line===1&&d.range_l===4&&d.range_m===2&&d.range_buff===1&&!d.range_bns;
  if(meta.unsupported||(!charged&&!line)||meta.ap!==0||
    d.type!==1||d.timing!==0||d.target!==12||d.eff_type!==5||
    d.selfsel||d.range_s!==1||d.range_h!==2||d.eff_l||d.eff_dst||d.range_w||
    d.pierce||d.move||d.kback||d.barrier||d.hp_cost||d.selectable_target_num>1||d.strength?.length||
    d.invtag?.length||record.conditions||record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length||
    record.effectIds?.target?.length!==1||!/^Chance of inflicting Berserk on target for 3 turns\.$/i.test(record.description??''))return null;
  const sourceId=record.effectIds.target[0],buff=effects[sourceId],b=buff?.data,rows=sourceEffectFields(buff),[row]=rows;
  if(!b||buff.conditions||b.timing!==2||b.chktiming!==2||b.chktgt||b.continues?.length||b.rate!==25||
    rows.length!==1||row.type!==101||row.calc!==30||row.turns!==3||row.value!=null||
    row.linkedId||row.conditions.length||row.tags.length)return null;
  const ailment={key:'berserk',name:'Berserk',turns:3,sourceId};
  return {kind:'status',targetSide:'enemy',allowSelf:false,allowAffectSelf:false,...(charged?{holdChangedArea:true}:{}),
    holdStatusReflect:true,holdStatusRefresh:'berserk',manualStatus:ailment,manualAilments:[ailment],
    effectsPlan:[{op:'apply-ailment',recipient:'affected',timing:'on-resolve',ailment,linked:[]}],
    effectsFullyModeled:false,unmodeledEffects:['Automatic Berserk movement and target selection',
      charged?'Reflect, changed charge targets, and active Berserk reapplication':'Reflect, active Berserk reapplication, and non-base range bonuses']};
}
// Follow-up Style carries independent caster and ally effects. Compile the
// sourced caster payload without treating Hunt Down as an ordinary one-use grant.
function mapTargetedMultiHitCtSupport(record,d,effects,meta,skills,links){
  const ctId='BUFF_FF7R_ELNA_S_2_S_1',distanceId='BUFF_FF7R_ELNA_S_2_S_2',allyId='BUFF_FF7R_ELNA_S_2_T';
  if(record.id!=='SK_FF7R_ELNA_S_2'||meta.unsupported||meta.cast!=='instant'||meta.tp!==28||meta.ap!==0||meta.uses!==3||
    d.timing!==0||d.type!==1||d.eff_type!==4||d.target!==2||d.selfsel||d.eff_l||d.range_s!==1||d.range_l!==3||d.range_h!==1||
    d.barrier||d.strength?.length||d.move||record.conditions||
    record.effectIds?.self?.join('|')!==ctId+'|'+distanceId||record.effectIds?.target?.join('|')!==allyId||
    !/bestows on self CT Up \(S\) when taking 2\+ instances of damage at once \(3 time\(s\)\)/i.test(record.description??''))return null;
  const source=effects[ctId],b=source?.data,rows=sourceEffectFields(source),row=rows[0];
  if(!b||source.conditions||b.timing!==2||b.chktiming!==1||b.chktgt||b.rate!==200||b.turn!==9999||b.continues?.length||
    rows.length!==1||row.type!==558||row.calc!==30||row.value!==3||row.linkedId!=='SK_FF7R_ELNA_S_2_EN'||row.conditions.length||row.tags.length)return null;
  const child=skills[row.linkedId],c=child?.data,reward=effects['BUFF_FF7R_ELNA_S_2_EN'],r=reward?.data,fields=sourceEffectFields(reward),ct=fields[0];
  if(!c||c.type!==1||c.timing!==0||c.eff_type!==4||c.target!==0||c.selfsel!==1||c.range_l||c.eff_l||c.cost_ap||c.cost_mp||
    c.strength?.length||c.barrier||child.conditions||child.effectIds?.self?.length||child.effectIds?.target?.join('|')!==reward?.id||
    !r||reward.conditions||r.timing!==2||r.chktiming!==1||r.chktgt||r.turn||r.continues?.length||fields.length!==1||
    ct.type!==4||ct.calc!==10||ct.value!==200||ct.conditions.length||ct.tags.length||ct.linkedId)return null;
  const dist=effects[distanceId],df=sourceEffectFields(dist);
  if(!dist?.data||dist.conditions||df.length!==2||df.map(f=>f.type).join('|')!=='364|365')return null;
  const distance=df.map(f=>mapDistanceStep(f,dist.data,links,record.description));
  if(distance.some(step=>!step||step.turns!==4||step.rule.start!==3||step.rule.full!==6))return null;
  return {kind:'buff',targetSide:'ally',allowSelf:false,allowAffectSelf:false,effects:[],effectsFullyModeled:false,
    unmodeledEffects:['Ally-linked Hunt Down follow-up and its Debuff Reduction Rate Down',
      'Multi-hit CT grant with absorbed packets, survival, overlapping reactions, or prevented CT gain'],
    effectsPlan:[{op:'grant-multi-hit-recovery',hpPercent:0,ap:0,ct:ct.value/10,charges:row.value,
      linkedIds:[row.linkedId],sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,sourceId:ctId,recipient:'caster',timing:'on-resolve'},
      ...distance.map(step=>({...step,recipient:'caster',timing:'on-resolve',sourceId:distanceId}))]};
}
// Compile the known packets of a charged, self-only Courage and Boost
// support. A linked before-attack rider is never a standing stat.
function mapChargedCourageBoostSupport(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='pending'||meta.castSpeed!==360||meta.tp!==26||meta.ap!==0||meta.uses!==2||
    d.type!==1||d.target!==0||d.selfsel!==1||d.eff_type!==4||d.timing!==0||d.ct_type!==1||d.ct_lock!==2||
    d.range_l||d.eff_l||d.move||d.barrier||d.hp_cost||d.invtag?.length||record.conditions||
    record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length||record.effectIds?.target?.length!==5||
    !/^Bestows Courage on self & the additional effect "raises Unit Attack Res Piercing Rate before attacking while under Courage[/]Protect" & shortens Activation Time and bestows Magic Dmg Boost for 4 turns & Boost [(]raises Accuracy Rate[/]Unit Attack Res Piercing Rate[)][.]$/i.test(record.description??''))return null;
  const [conditional]=d.strength??[];
  if(d.strength?.length!==1||conditional.type!==100||conditional.formula!==5||conditional.dst!==21||
    conditional.calc!==0||conditional.val1!==1||conditional.rate1!==100||!conditional.exc)return null;
  const packets=record.effectIds.target.map(id=>{
    const source=effects[id], b=source?.data,r=sourceEffectFields(source);
    return b&&b.timing===2&&!b.chktgt&&!b.continues?.length&&!source.conditions&&r.length&&
      r.every(f=>!f.conditions.length&&!f.tags.length)?{id,b,r}:null;
  });
  if(packets.some(x=>!x))return null;
  const [survival,rider,castTime,damage,boost]=packets;
  const courage=survival.r.length===1&&mapOrdinarySurvival(survival.r[0],survival.b,record.description);
  if(courage?.status!=='courage'||survival.b.rate!==200||survival.b.turn||
    rider.r.length!==1||rider.r[0].type!==509||rider.r[0].calc!==30||rider.r[0].value!==1||
    !rider.r[0].linkedId||rider.b.rate!==200||rider.b.chktiming||rider.b.turn||
    castTime.r.map(f=>[f.type,f.calc,f.value,f.turns].join(':')).join(',')!=='183:1:-300:5,184:1:-300:5'||
    damage.r.map(f=>[f.type,f.calc,f.value,f.turns].join(':')).join(',')!=='518:30:20:4'||
    damage.b.rate!==200||damage.b.chktiming!==2||boost.r.length!==2)return null;
  const step=(effect,sourceId,extra={})=>({op:'apply-timed',recipient:'caster',timing:'on-resolve',sourceId,effect,...extra});
  const castSteps=castTime.r.map(f=>mapSimpleTimedBuffRow(f,castTime.b));
  const magic=mapSimpleTimedBuffRow(damage.r[0],damage.b);
  const layers=boost.r.map(f=>mapBoostStep(f,boost.b,effects,'caster'));
  if(castSteps.some(x=>!x)||magic?.key!=='magic-boost'||layers.some(x=>!x)||
    layers.map(x=>[x.effect.key,x.effect.amount,x.effect.turns].join(':')).join(',')!=='hit:30:4,unit-pen:40:4')return null;
  const effectsPlan=[step(courage,survival.id,{holdActiveCourage:true}),
    ...castSteps.map(effect=>step({...effect,expiryPhase:'start'},castTime.id)),step(magic,damage.id),
    ...layers.map(layer=>({...layer,sourceId:boost.id}))];
  return {kind:'buff',targetSide:'self',allowSelf:true,effects:effectsPlan.map(s=>s.effect),effectsPlan,
    effectsFullyModeled:false,unmodeledEffects:['Before-attack Unit Attack Res Piercing while under Courage or Protect',
      'Replacement of an active Courage grant']};
}
// Direct, non-damaging team Evocation Gauge fill. Attack-affixed gains
// have different hit/timing requirements and are not part of this family.
function mapSelfGaugeRecovery(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.ap!==0||meta.tp!==30||d.count!==1||
    d.type!==1||d.timing!==0||d.eff_type!==10||d.target!==0||d.selfsel!==1||
    d.eff_dst||d.range_l||d.eff_l||d.line||d.reftar||d.move||d.pierce||d.kback||d.barrier||d.hp_cost||
    d.invtag?.length||d.strength?.length||d.selectable_target_num>1||record.conditions||
    record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length||
    record.effectIds?.target?.length!==1||!/^Fills portion of Evocation Gauge\.$/i.test(record.description??''))return null;
  const [sourceId]=record.effectIds.target,buff=effects[sourceId],b=buff?.data,rows=sourceEffectFields(buff),[row]=rows;
  if(!b||buff.conditions||b.turn||b.timing!==2||b.chktiming!==1||b.chktgt||b.rate!=null||b.continues?.length||
    rows.length!==1||row.type!==5||row.calc!==10||row.value!==250||row.linkedId||row.conditions.length||row.tags.length)return null;
  return {kind:'buff',targetSide:'self',allowSelf:true,allowAffectSelf:true,gaugeRecovery:row.value/10,
    gaugeRecoverySource:sourceId,effects:[],effectsFullyModeled:false,
    unmodeledEffects:['Using direct Evocation Gauge recovery when the gauge is already full',
      'Effect of Evocation Gauge Boost on direct recovery']};
}
// The timed, self-owned aura is an independent child of these support
// commands. Attach it even when a specialized support dispatcher skips the
// general aura loop. Never treat unrelated siblings as verified.
function mapCompleteOperationSealAuras(support,record,d,effects,meta,skills,links){
  if(meta.unsupported||meta.evocation||!['instant','pending'].includes(meta.cast)||d.type!==1||
    d.timing!==0||![1,4].includes(d.eff_type)||d.target!==0||d.selfsel!==1||d.eff_l||d.range_l||
    d.eff_dst||d.move||d.hp_cost||d.invtag?.length||d.selectable_target_num>1||record.conditions||
    record.liveBalance?.confirmedEffects?.length||mapSequenceIndex.active[record.id]?.length)return support;
  const description=record.description??'';
  const enemyAura=/(?:seals |Seal on )[^.]*enemies within area around self/i.test(description);
  const allyAura=/effect on hit that seals target.s/i.test(description)&&/on allies within area around self/i.test(description);
  if(!enemyAura&&!allyAura)return support;
  const known=[...(support?.effectsPlan??[]),...(support?.postEventPlan??[])];
  const auraSteps=[];
  const gaps=new Set();
  if(d.barrier)gaps.add('Conditional magic barrier');
  if(d.strength?.length)gaps.add('Linked conditional support effects');
  for(const sourceId of new Set([...(record.effectIds?.target??[]),...(record.effectIds?.self??[])])){
    const source=effects[sourceId],fields=sourceEffectFields(source);
    if(!fields.length)gaps.add('Unrecognized support effect');
    for(const row of fields){
      const aura=source?.data&&!source.conditions&&!source.data.chktgt&&!source.data.continues?.length
        ?(enemyAura?mapAuraStep(row,source.data,skills,effects):null)??
          (allyAura?mapArchiveAllyAuraSeals(row,source.data,skills,effects,links):null):null;
      if(aura?.sealLanes?.length||aura?.contactSeal){
        if(!known.some(step=>step.op==='grant-aura'&&step.linkedId===aura.linkedId))
          auraSteps.push({...aura,recipient:'caster',timing:'on-resolve',sourceId,sourceType:row.type,sourceCalc:row.calc});
      }else gaps.add(mapSupportGapLabel(row));
    }
  }
  if(!auraSteps.length)return support;
  if(support){
    if(support.kind!=='buff'||support.targetSide!=='self'||support.unsupported)return support;
    const key=support.effectsPlan?.length?'effectsPlan':'postEventPlan';
    return {...support,[key]:[...(support[key]??[]),...auraSteps]};
  }
  return {kind:'buff',targetSide:'self',allowSelf:true,allowAffectSelf:true,effects:[],effectsPlan:auraSteps,
    effectsFullyModeled:false,unmodeledEffects:[...gaps]};
}
// Some compound party supports reach a conditional wrapper before the
// general decoder. Rescue only the independently proven caster-side KO
// seal. Leave all other payloads explicitly partial.
function mapRecoverKoSealSupport(support,record,d,effects,meta,skills){
  if(support||meta.unsupported||meta.cast!=='instant'||d.type!==1||d.timing!==0||d.eff_type!==4||d.target!==10||d.selfsel!==1||
    d.range_l||d.eff_s!==2||d.eff_l!==1||d.eff_h!==1||d.move||d.barrier||d.hp_cost||d.selectable_target_num>1||
    record.conditions||record.liveBalance?.confirmedEffects?.length||mapSequenceIndex.active[record.id]?.length||
    !/when self is KO.d[^.]*seals enemies. Courage removal for 3 turns/i.test(record.description??''))return support;
  const steps=[],gaps=new Set(['Linked conditional support effects']);
  for(const recipient of ['self','target'])for(const sourceId of record.effectIds?.[recipient]??[]){
    const buff=effects[sourceId];
    for(const row of sourceEffectFields(buff)){
      const seal=recipient==='self'&&!buff.conditions&&buff.data?.timing===2?mapGlobalKoSeal(row,buff.data,skills,effects):null;
      if(seal?.lane==='courage')steps.push({op:'grant-post-event',recipient:'caster',timing:'on-resolve',sourceId,
        sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,
        trigger:{event:'ko',side:'enemy',key:row.linkedId,turns:null,mutations:[seal]}});
      else gaps.add(mapSupportGapLabel(row));
    }
  }
  if(steps.length!==1)return support;
  return {kind:'buff',targetSide:'ally',casterArea:true,allowSelf:true,allowAffectSelf:true,effects:[],effectsPlan:steps,
    effectsFullyModeled:false,unmodeledEffects:[...gaps]};
}
// Independently proved type-509 seal children can run even if their
// compound parent is held. Keep every other archive row explicitly partial.
function mapRecoverGrantedSealSupport(support,record,d,effects,meta,links){
  const text=record.description??'';
  const sealHeal=d.target===10&&d.eff_type===10&&d.range_s===1&&d.range_l===3&&d.range_h===2&&
    d.eff_s===1&&d.eff_l===2&&d.eff_h===1&&meta.ap===69&&meta.tp===0&&meta.uses===1&&
    /^Recovers HP \(L\) of allies within range & bestows a barrier that reduces Dmg \(2 times\) & bestows debuff effect \(Barrier Destroy Sealing for 3 turns\) to successful attacks for 3 turns/i.test(text);
  if(support||meta.unsupported||meta.cast!=='instant'||meta.evocation||!sealHeal&&(meta.ap!==0||!(meta.tp>0))||
    !(meta.uses>0)||d.type!==1||d.timing!==0||d.selfsel!==1||d.eff_dst||d.move||d.line||d.pierce||
    d.hp_cost||d.invtag?.length||d.selectable_target_num>1||d.reftar||record.conditions||
    record.liveBalance?.confirmedEffects?.length||mapSequenceIndex.active[record.id]?.length||
    !/(?:effect on hit that (?:seals (?:and nullifies )?target.s |lowers target.s Area Attack Res by 60%, raises Magic Dmg Taken by Area \(20%\) and seals Reraise removal)|bestows debuff effect \((?:Courage Remove|Barrier Destroy) Sealing for 3 turns\) to successful attacks|bestows debuff effect \(seals target.s additional Dmg effects for 3 turns\) to successful attacks)/i.test(text))return support;
  const selfOnly=d.target===0&&[1,4].includes(d.eff_type)&&!d.range_l&&!d.eff_l;
  const allyArea=[2,10].includes(d.target)&&d.eff_type===4&&(d.range_l??0)<=1&&
    (!d.range_l||d.range_s===0&&d.range_h===1)&&d.eff_s===0&&d.eff_l===1&&d.eff_h===1;
  if(!selfOnly&&!allyArea&&!sealHeal)return support;
  let heal=null;
  const self=new Set(record.effectIds?.self??[]), affected=new Set(record.effectIds?.target??[]);
  const effectsPlan=[],gaps=new Set();
  if(d.barrier)gaps.add('Barrier');
  if(d.strength?.length)gaps.add('Linked conditional support effects');
  for(const sourceId of new Set([...self,...affected])){
    const source=effects[sourceId],rows=sourceEffectFields(source);
    if(!rows.length)gaps.add('Unrecognized support effect');
    for(const row of rows){
      const buff=source?.data;
      if(sealHeal&&affected.has(sourceId)&&!source?.conditions&&buff?.timing===2&&buff.chktiming===1&&
        !buff.chktgt&&!buff.turn&&!buff.continues?.length&&(buff.rate==null||buff.rate===100)&&rows.length===1&&
        row.type===1&&row.calc===12&&row.value===310&&!row.linkedId&&!row.conditions.length&&!row.tags.length){
        heal={op:'restore-hp',unit:'mag',amount:row.value,recipient:'affected',timing:'on-resolve',
          sourceId,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value};
        continue;
      }
      const seal=source?.data&&!source.conditions?(mapArchiveGrantedSeals(row,source.data,links,record.description)??
        mapArchiveBeforeContactSeals(row,source.data,links,record.description)):null;
      if(seal&&!seal.firstContact){
        const recipient=selfOnly||!affected.has(sourceId)?'caster':'affected';
        const {heldRiders,...grant}=seal;
        for(const gap of heldRiders??[])gaps.add(gap);
        effectsPlan.push({...grant,recipient,timing:'on-resolve',sourceId,sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value});
      }else gaps.add(mapSupportGapLabel(row));
    }
  }
  if(!effectsPlan.length||sealHeal&&!heal)return support;
  if(heal)effectsPlan.unshift(heal);
  return {kind:heal?'heal':'buff',targetSide:selfOnly?'self':'ally',allowSelf:true,allowAffectSelf:true,
    ...(heal?{healMagModifier:heal.amount}:{}),...(allyArea&&!d.range_l?{casterArea:true}:{}),effects:[],effectsPlan,effectsFullyModeled:false,
    unmodeledEffects:[...gaps]};
}
// This exact SkillExc pair is presence-only Regen OR Reraise for both
// linked rows. The separate ordinary Haste is not part of the condition.
function mapPairedContactSupport(record,d,effects,meta,links){
  if(meta.unsupported||meta.cast!=='instant'||meta.ap!==0||meta.tp!==23||meta.uses!==2||
    d.type!==1||d.eff_type!==4||d.target!==0||d.selfsel!==1||d.timing!==0||d.move||d.ct_type||
    d.range_l||d.eff_l||d.barrier||d.hp_cost||d.invtag?.length||record.conditions||
    record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length||
    !/Bestows status effects \(Regen\/Haste\) on self for 4 turns.*lowers AP Consumption.*Barrier Destroy Sealing for 3 turns.*while Regen\/Reraise is in effect/i.test(record.description??''))return null;
  const [rule]=d.strength??[],ids=record.effectIds?.target??[];
  if(d.strength?.length!==1||rule.type!==100||rule.formula!==5||rule.dst!==21||rule.calc!==0||rule.val1!==1||rule.rate1!==100||ids.length!==4)return null;
  const [condition,packets]=mapStatusLinkedIndex[rule.exc]??[];
  if(condition?.join?.(',')!=='81,104'||packets?.length!==2||!packets.every(id=>ids.includes(id))||new Set(ids).size!==4)return null;
  const gate=condition.map(key=>mapLinkedStatuses[key]),direct=[],linked=[];
  for(const id of ids){
    const source=effects[id],b=source?.data,fields=sourceEffectFields(source),[f]=fields;
    if(!b||source.conditions||b.timing!==2||b.chktgt||b.continues?.length||fields.length!==1||f.conditions.length||f.tags.length)return null;
    const step={recipient:'caster',timing:'on-resolve',sourceId:id,sourceType:f.type,sourceCalc:f.calc,sourceValue:f.value};
    if(!packets.includes(id)){
      if(b.turn!==4||f.turns!==4||f.linkedId||b.rate!=null)return null;
      const ordinary=f.type===81&&f.value===10?mapSimpleTimedBuffRow(f,b):
        f.type===95&&f.calc===30&&f.value===42&&b.chktiming===1?{status:'haste',turns:4,probability:100}:null;
      if(!ordinary)return null;
      direct.push({...step,op:'apply-timed',effect:ordinary});continue;
    }
    if(b.turn||b.chktiming||f.turns)return null;
    if(f.type===316&&f.calc===1&&f.value===30&&!f.linkedId&&b.rate==null){
      linked.push({...step,op:'apply-status-linked',gate,
        effect:{status:'stat',key:'ap-cost-reduction',name:'AP Consumption Down',amount:f.value,percent:false,turns:null,probability:100}});
      continue;
    }
    if(f.type!==509||f.calc!==30||f.value!==1||!f.linkedId||b.rate!==200)return null;
    const child=effects[f.linkedId]??links?.linkedBuffs?.[f.linkedId],d=child?.data,rows=sourceEffectFields(child);
    if(!d||child.conditions||d.timing!==2||d.chktiming!==2||d.chktgt||d.continues?.length||d.rate!==200||d.turn!==3||rows.length!==1)return null;
    const [seal]=mapArchiveSealRows(rows,d);
    if(seal?.lane!=='barrier'||seal.turns!==3)return null;
    linked.push({...step,op:'apply-status-linked',gate,linkedId:f.linkedId,
      effect:{status:'linked-contact-seal',lane:seal.lane,sealTurns:seal.turns,turns:null}});
  }
  if(direct.map(s=>s.effect.status).sort().join(',')!=='haste,regen'||
    linked.map(s=>s.effect.status).sort().join(',')!=='linked-contact-seal,stat')return null;
  return {kind:'buff',targetSide:'self',allowSelf:true,allowAffectSelf:true,effects:direct.map(x=>x.effect),
    effectsPlan:[...direct,...linked],effectsFullyModeled:false,
    unmodeledEffects:['Reapplying Regen or Reraise after both original gate statuses have ended']};
}
// Calc 40 prevents application of the named seal, not the underlying
// operation or any seal already applied. Keep its prerequisite live.
function mapCompleteLinkedSealImmunity(support,record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.ap!==0||![22,26].includes(meta.tp)||meta.uses!==2||
    d.type!==1||d.eff_type!==4||d.target!==0||d.selfsel!==1||d.timing!==0||
    d.range_l||d.eff_l||d.move||d.ct_type||d.barrier||d.hp_cost||d.invtag?.length||
    record.conditions||record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length)return support;
  const [rule]=d.strength??[],ids=record.effectIds?.target??[];
  if(d.strength?.length!==1||rule.type!==100||rule.formula!==5||rule.dst!==21||rule.calc!==0||rule.val1!==1||rule.rate1!==100)return support;
  const [cond,targets]=mapStatusLinkedIndex[rule.exc]??[];
  const text=record.description??'';
  const courage=cond===113&&/^Bestows Courage on self .*nullifies Remove Reraise Seal while under Courage/i.test(text);
  const paired=cond?.join?.(',')==='113,106'&&/^Bestows Protect\/Shell on self for 4 turns .*nullifies Remove Reraise Seal and reduces target.s AP on hit while under Courage\/Shell/i.test(text);
  if(!courage&&!paired||targets?.length!==1||!ids.includes(targets[0])||ids.length!==(courage?4:3))return support;
  if(support&&(support.unsupported||support.kind!=='buff'||support.targetSide!=='self'))return support;
  const [kid]=targets,buff=effects[kid],b=buff?.data,rows=sourceEffectFields(buff);
  if(!b||buff.conditions||b.timing!==2||b.turn||b.chktgt||b.chktiming||b.continues?.length||
    (courage?b.rate!=null:b.rate!==200)||rows.length!==(courage?1:2)||
    rows.some(r=>r.conditions.length||r.tags.length||r.turns))return support;
  const seal=rows.find(r=>r.type===541&&r.calc===40&&r.value==null&&!r.linkedId);
  if(!seal||paired&&!rows.some(r=>r.type===509&&r.calc===30&&r.value===1&&r.linkedId))return support;
  const ordinary=ids.flatMap(id=>{
    if(id===kid)return [];
    const source=effects[id],b=source?.data;
    if(!b||source.conditions||b.timing!==2||b.chktgt||b.continues?.length)return [];
    return sourceEffectFields(source).flatMap(row=>{
      const effect=courage&&row.type===113?mapOrdinarySurvival(row,b,text):
        paired&&[105,106].includes(row.type)&&row.turns===4&&row.value===25&&b.chktiming===1&&b.rate==null?
          mapSimpleTimedBuffRow(row,b):null;
      return effect?[{op:'apply-timed',recipient:'caster',timing:'on-resolve',sourceId:id,sourceType:row.type,
        sourceCalc:row.calc,sourceValue:row.value,effect,...(courage?{holdActiveCourage:true}:{})}]:[];
    });
  });
  if(ordinary.map(s=>s.effect.status).sort().join(',')!==(courage?'courage':'protect,shell'))return support;
  const field={op:'apply-status-linked',recipient:'caster',timing:'on-resolve',
    sourceId:kid,sourceType:541,sourceCalc:40,gate:courage?'courage':cond.map(t=>mapLinkedStatuses[t]),
    effect:{status:'linked-seal-immunity',lane:'reraise',name:'Nullify Reraise Removal Seal',turns:null}};
  const plan=support?.effectsPlan??[];
  const add=ordinary.filter(s=>!plan.some(x=>x.effect?.status===s.effect.status));
  return {...support,kind:'buff',targetSide:'self',allowSelf:true,allowAffectSelf:true,
    effects:[...(support?.effects??[]),...add.map(x=>x.effect)],effectsPlan:[...add,...plan,field],effectsFullyModeled:false,
    unmodeledEffects:courage?['Replacement of an active Courage grant','Below-half-HP heal and mitigation','Triggered reaction and Boost effects']:
      (support?.unmodeledEffects??[]).filter(label=>!['Linked conditional support effects','Protect','Shell','Unrecognized support effect','Granted attack effect'].includes(label))
        .concat('AP loss on hit while Courage or Shell is active')};
}
// Separate named Seal immunity from the unlike Royal Guard charge or
// Earth Build's actual removal protection. Both may use calc 40.
function mapCompleteSiblingSealImmunities(support,record,d,effects,meta){
  if(!support||support.unsupported||meta.unsupported||support.kind!=='buff'||meta.cast!=='instant'||meta.ap||meta.uses!==2||
    d.type!==1||d.eff_type!==4||d.timing!==0||d.selfsel!==1||d.move||d.barrier||d.range_l||d.invtag?.length||
    record.conditions||record.liveBalance?.confirmedEffects?.length)return support;
  const text=record.description??'';
  const self=record.effectIds?.self??[],target=record.effectIds?.target??[];
  if(d.target===0&&!d.eff_l&&meta.tp===20&&!d.strength?.length&&!self.length&&
    /for 4 turns.*nullifies Remove Courage\/Reraise Seal/i.test(text)){
    const sourceId='BUFF_LW_SAM_S_1_ROBB_3',buff=effects[sourceId],b=buff?.data,rows=sourceEffectFields(buff);
    if(!target.includes(sourceId)||!b||buff.conditions||b.timing!==2||b.chktiming!==1||b.turn!==4||b.chktgt||
      b.rate!=null||b.continues?.length||rows.map(f=>f.type).sort().join(',')!=='540,541'||
      rows.some(f=>f.calc!==40||f.value!=null||f.turns!==b.turn||f.linkedId||f.conditions.length||f.tags.length))return support;
    return {...support,effectsPlan:[...(support.effectsPlan??[]),{op:'grant-timed-seal-immunity',recipient:'caster',
      timing:'on-resolve',sourceId,sourceType:540,sourceCalc:40,lanes:['courage','reraise'],turns:b.turn}]};
  }
  if(d.target!==10||d.eff_l!==1||d.eff_s!==2||d.eff_h!==1||meta.tp!==34||!support.effectsPlan?.some(s=>s.trigger?.event==='ko')||
    !/bestows Reraise \(XS\).*nullifies Barrier Destruction Seal while under Reraise/i.test(text))return support;
  const [rule]=d.strength??[];
  if(d.strength?.length!==1||rule.type!==100||rule.formula!==5||rule.dst!==21||rule.calc!==0||rule.val1!==1||rule.rate1!==100)return support;
  const [condition,ids]=mapStatusLinkedIndex[rule.exc]??[];
  const [sourceId]=ids??[];
  if(condition!==104||ids?.length!==1||!self.includes(sourceId))return support;
  const buff=effects[sourceId],b=buff?.data,rows=sourceEffectFields(buff),[r]=rows;
  if(!b||buff.conditions||b.timing!==2||b.chktiming||b.chktgt||b.rate!=null||b.turn||b.continues?.length||
    rows.length!==1||r.type!==531||r.calc!==40||r.value!=null||r.linkedId||r.conditions.length||r.tags.length)return support;
  const heals=self.flatMap(id=>{
    const source=effects[id],data=source?.data;
    return data&&!source.conditions?sourceEffectFields(source).flatMap(row=>{
      const effect=mapOrdinarySurvival(row,data,text);
      return effect?.status==='reraise'&&effect.rate===20?[{op:'apply-timed',recipient:'caster',timing:'on-resolve',
        sourceId:id,sourceType:104,sourceCalc:11,sourceValue:20,effect,holdActiveReraise:true}]:[];
    }):[];
  });
  if(heals.length!==1||support.effectsPlan.some(s=>s.effect?.status==='reraise'))return support;
  return {...support,effects:[...(support.effects??[]),heals[0].effect],
    effectsPlan:[...heals,...support.effectsPlan,{op:'apply-status-linked',recipient:'caster',timing:'on-resolve',
      sourceId,sourceType:531,sourceCalc:40,gate:'reraise',
      effect:{status:'linked-seal-immunity',lane:'barrier',name:'Nullify Barrier Destruction Seal',turns:null}}],
    effectsFullyModeled:false,unmodeledEffects:[...(support.unmodeledEffects??[]),
      'Replacement of an active Reraise grant and its additional trigger packets']};
}
// The conditional wider-area curve is not yet verified; do not flatten it
// into a constant guard or block this cast's three independently proven effects.
function mapFortitudeAndRebirth(record,d,effects,meta){
  if(record.id!=='SK_LW_KSHE_S_2'||meta.unsupported||meta.cast!=='instant'||meta.tp!==36||meta.ap!==0||meta.uses!==2||
    d.type!==1||d.slot!==1||d.timing!==0||d.eff_type!==4||d.target!==2||d.selfsel||
    d.range_s!==1||d.range_l!==3||d.range_h!==1||d.eff_l||d.range_m||d.line||d.reftar||d.move||d.kback||
    d.hp_cost||d.barrier||d.invtag?.length||d.selectable_target_num>1||record.conditions||record.liveBalance?.confirmedEffects?.length)return null;
  const revive='BUFF_LW_KSHE_S_2_T';
  const [courage,protect,wide]=['BUFF_LW_KSHE_S_2_S_1','BUFF_LW_KSHE_S_2_S_2','BUFF_LW_KSHE_S_2_S_3'];
  const [rule]=d.strength??[];
  if(record.effectIds?.target?.join('|')!==revive||record.effectIds?.self?.join('|')!==[courage,protect,wide].join('|')||
    d.strength?.length!==1||rule.type!==100||rule.formula!==5||rule.dst!==21||rule.calc!==0||
    rule.val1!==1||rule.rate1!==100||rule.exc!=='SKE_LW_KSHE_S_2')return null;
  const read=(id,check,rate,turn,type,calc,value)=>{
    const buff=effects[id],b=buff?.data,rows=sourceEffectFields(buff),[row]=rows;
    return b&&!buff.conditions&&b.timing===2&&b.chktiming===check&&b.rate===rate&&b.turn===turn&&
      !b.chktgt&&!b.continues?.length&&rows.length===1&&!row.conditions.length&&!row.tags.length&&!row.linkedId&&
      row.type===type&&row.calc===calc&&(row.value??null)===value?{row,b}:null;
  };
  const r=read(revive,0,200,undefined,104,11,20),c=read(courage,0,200,undefined,113,30,null),
    p=read(protect,1,undefined,4,105,30,25),w=read(wide,0,200,undefined,533,30,25);
  if(!r||!c||!p||!w)return null;
  const rr=mapOrdinarySurvival(r.row,r.b,record.description),cr=mapOrdinarySurvival(c.row,c.b,record.description),
    pt=mapSimpleTimedBuffRow(p.row,p.b);
  if(rr?.status!=='reraise'||cr?.status!=='courage'||pt?.status!=='protect')return null;
  const step=(id,f,recipient,effect,extra={})=>({op:'apply-timed',recipient,timing:'on-resolve',sourceId:id,
    sourceType:f.row.type,sourceCalc:f.row.calc,sourceValue:f.row.value,effect,...extra});
  return {kind:'buff',targetSide:'ally',allowSelf:false,allowAffectSelf:false,effects:[rr,cr,pt],
    effectsPlan:[step(revive,r,'affected',rr,{excludeCaster:true,holdActiveReraise:true}),
      step(courage,c,'caster',cr,{holdActiveCourage:true}),step(protect,p,'caster',pt)],
    effectsFullyModeled:false,unmodeledEffects:['Magic Dmg Reduction for Wider Attack Area while under Courage or Protect (curve not verified)',
      'Replacement of an already-active Reraise, Courage, or Protect']};
}
// Preserve the distinction between standing Courage defenses and
// attack-linked packets. The latter need their own triggers and targeting.
function mapIndomitablePursuit(record,d,effects,meta){
  if(record.id!=='SK_LW_JEDN_04_S_2'||meta.unsupported||meta.cast!=='instant'||meta.tp!==32||meta.ap!==0||
    meta.uses!==2||d.type!==1||d.slot!==1||d.timing!==0||d.eff_type!==4||d.target!==0||d.selfsel!==1||
    d.range_l||d.eff_l||d.ct_type||d.move||d.barrier||d.hp_cost||d.invtag?.length||
    record.conditions||record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length)return null;
  const ids=[1,2,3,4].map(n=>'BUFF_LW_JEDN_04_S_2_'+n),[rule]=d.strength??[];
  const [gate,children]=mapStatusLinkedIndex[rule?.exc]??[];
  if(record.effectIds?.target?.join('|')!==ids.join('|')||d.strength?.length!==1||
    rule.type!==100||rule.formula!==5||rule.dst!==21||rule.calc!==0||rule.val1!==1||rule.rate1!==100||
    rule.exc!=='SKE_LW_JEDN_04_S_2'||gate!==113||children?.length!==1||children[0]!==ids[1])return null;
  const read=(id,check,turn)=>{
    const buff=effects[id],b=buff?.data,rows=sourceEffectFields(buff);
    return b&&!buff.conditions&&b.timing===2&&b.chktiming===check&&b.rate===200&&b.turn===turn&&
      !b.chktgt&&!b.continues?.length&&rows.every(row=>!row.conditions.length&&!row.tags.length)?{b,rows}:null;
  };
  const c=read(ids[0],0),g=read(ids[1],0),h=read(ids[2],2,4),j=read(ids[3],1,4);
  if(!c||!g||!h||!j||c.rows.length!==1||h.rows.length!==1||j.rows.length!==1||
    h.rows[0].type!==509||h.rows[0].calc!==30||h.rows[0].value!==1||h.rows[0].linkedId!==ids[2]+'_EN'||
    j.rows[0].type!==525||j.rows[0].calc!==30||j.rows[0].value!==4||j.rows[0].linkedId!==record.id+'_AD'||
    g.rows.some(row=>row.linkedId||row.turns!=null)||
    g.rows.map(row=>[row.type,row.calc,row.value].join(':')).join(',')!=='363:1:30,527:30:20,528:30:20')return null;
  const courage=mapOrdinarySurvival(c.rows[0],c.b,record.description);
  if(courage?.status!=='courage')return null;
  const lanes=[['debuff-res','Debuff Reduction Rate'],['physical-dr','Physical Damage Reduction'],['magic-dr','Magic Damage Reduction']];
  const plan=[{op:'apply-timed',recipient:'caster',timing:'on-resolve',sourceId:ids[0],sourceType:113,sourceCalc:30,
    effect:courage,holdActiveCourage:true},...g.rows.map((row,i)=>({op:'apply-status-linked',recipient:'caster',
      timing:'on-resolve',gate:'courage',requiresNewStatus:true,sourceId:ids[1],sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,
      effect:{status:'stat',key:lanes[i][0],name:lanes[i][1],amount:row.value,percent:false,turns:null,probability:100}}))];
  return {kind:'buff',targetSide:'self',allowSelf:true,effects:[courage],effectsPlan:plan,effectsFullyModeled:false,
    unmodeledEffects:['Critical-hit Debuff Reduction Rate Down','Area follow-up and its HP absorb','Replacement of active Courage']};
}
// Exact direct stat/resource and separate ailment packets use the same
// archive matcher. Do not treat a resisted ailment as a failed command.
function mapIndependentArchiveSupportPacket(record,effects,id,{check,turn,rate=100,shape}){
  const effect=effects[id],b=effect?.data,rows=sourceEffectFields(effect);
  if(!record.effectIds?.target?.includes(id)||!b||effect.conditions||b.timing!==2||b.chktiming!==check||
    (b.turn??0)!==turn||(b.rate??100)!==rate||b.chktgt||b.continues?.length||
    !rows.length||rows.some(r=>r.conditions.length||r.tags.length||r.linkedId)||
    rows.map(r=>[r.type,r.calc,r.value??''].join(':')).join(',')!==shape)return null;
  return {b,rows,step:{sourceId:id,recipient:'affected',timing:'on-resolve'}};
}
function mapSelfHpBerserkSupport(record,d,effects,meta){
  if(record.id!=='SK_LW_MURG_S_3'||meta.unsupported||meta.cast!=='instant'||meta.tp!==22||meta.ap!==0||
    meta.uses!==2||meta.hpCostPercent!==15||d.type!==1||d.timing!==0||d.eff_type!==4||d.target!==0||
    d.selfsel!==1||d.range_l||d.eff_l||d.move||d.barrier||d.strength?.length||d.invtag?.length||
    record.conditions||record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length||
    record.effectIds?.target?.length!==2||
    !/^Consumes own HP to significantly raise own Debuff Res & chance of entering Berserk\.$/i.test(record.description??''))return null;
  const s=mapIndependentArchiveSupportPacket(record,effects,'BUFF_LW_MURG_S_3_1',{check:1,turn:3,shape:'200:1:100'});
  const a=mapIndependentArchiveSupportPacket(record,effects,'BUFF_LW_MURG_S_3_2',{check:2,turn:3,rate:25,shape:'101:30:'});
  if(!s||!a)return null;
  const effect={status:'stat',key:'debuff-res',name:'Debuff Reduction Rate',amount:100,percent:false,turns:3,probability:100};
  const ailment={key:'berserk',name:'Berserk',turns:3,sourceId:a.step.sourceId};
  return {kind:'status',targetSide:'self',allowSelf:true,holdStatusRefresh:'berserk',previewIndependentStats:true,
    manualStatus:ailment,manualAilments:[ailment],effects:[effect],effectsPlan:[
      {...s.step,op:'apply-timed',effect,sourceType:200,sourceCalc:1,sourceValue:100},
      {...a.step,op:'apply-ailment',ailment,linked:[],sourceType:101,sourceCalc:30}],
    effectsFullyModeled:false,unmodeledEffects:['Automatic Berserk movement and target choice','Existing Berserk refresh']};
}
function mapChargedToadWithIndependentDebuffs(record,d,effects,meta){
  if(record.id!=='SK_LW_EC_BLM_C_03C'||meta.unsupported||meta.cast!=='pending'||meta.castSpeed!==360||
    meta.tp!==15||meta.ap!==0||meta.uses!==4||d.type!==1||d.eff_type!==5||d.timing!==0||d.target!==12||
    d.selfsel!==1||d.ct_type!==1||d.ct_lock!==1||d.reftar!==1||d.range_s!==1||d.range_l!==7||d.range_h!==2||
    d.eff_l||d.move||d.barrier||d.invtag?.length||record.conditions||record.liveBalance?.confirmedEffects?.length||
    record.effectIds?.self?.length||record.effectIds?.target?.length!==4)return null;
  const [gate]=d.strength??[],[type,children]=mapStatusLinkedIndex[gate?.exc]??[];
  if(d.strength?.length!==1||gate.type!==100||gate.formula!==5||gate.dst!==21||gate.calc!==0||gate.val1!==1||
    gate.rate1!==100||gate.exc!=='SKE_LW_BLM_M_3_MICE'||type!==92||children?.join('|')!=='BUFF_LW_BLM_M_3_MICE_2')return null;
  const a=mapIndependentArchiveSupportPacket(record,effects,'BUFF_LW_EC_BLM_C_03B_1',{check:2,turn:3,rate:50,shape:'92:30:'});
  const s=mapIndependentArchiveSupportPacket(record,effects,'BUFF_LW_EC_BLM_C_03B_2',{check:1,turn:3,shape:'24:1:-25,26:2:-25'});
  const c=mapIndependentArchiveSupportPacket(record,effects,'BUFF_LW_BLM_M_3_MICE_1',{check:1,turn:0,shape:'4:22:25'});
  const held=mapIndependentArchiveSupportPacket(record,effects,children[0],{check:0,turn:0,shape:'156:1:-50,70:3:-20'});
  if(!a||!s||!c||!held)return null;
  const ailment={key:'toad',name:'Toad',turns:3,sourceId:a.step.sourceId};
  const effectsList=s.rows.map(r=>mapSimpleTimedBuffRow(r,s.b));
  if(effectsList.some(e=>!e))return null;
  return {kind:'status',targetSide:'any',allowSelf:false,allowAffectSelf:false,followLockedUnits:true,
    holdStatusReflect:true,holdStatusRefresh:'toad',previewIndependentStats:true,manualStatus:ailment,manualAilments:[ailment],
    effects:effectsList,effectsPlan:[
      {...c.step,op:'reduce-current-ct',amount:25,sourceType:4,sourceCalc:22,sourceValue:25},
      ...effectsList.map((effect,i)=>({...s.step,op:'apply-timed',effect,sourceType:s.rows[i].type,sourceCalc:s.rows[i].calc,sourceValue:-25})),
      {...a.step,op:'apply-ailment',ailment,sourceType:92,sourceCalc:30,linked:held.rows.map((row,i)=>({
        ...held.step,op:'apply-status-linked',gate:'toad',sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,
        effect:{status:'stat',key:i?'all-attack-res':'avd',name:i?'All Attack Type Res':'Evasion Rate',
          amount:row.value,percent:false,turns:null,probability:100,requiresToadSource:record.name}}))}],
    effectsFullyModeled:false,unmodeledEffects:['Reflect, existing Toad refresh, and self-target behavior for this upgrade']};
}
function mapSelfLinkedRecoverySupport(record,d,effects,meta,links){
  const haste=record.id==='SK_LW_VRHW_S_2',shell=record.id==='SK_LW_SMG_S_2';
  if(!haste&&!shell||meta.unsupported||meta.cast!=='instant'||meta.tp!==(haste?24:20)||meta.ap!==0||
    meta.uses!==2||d.type!==1||d.eff_type!==4||d.timing!==0||d.target!==0||d.selfsel!==1||d.range_l||d.eff_l||
    d.move||d.barrier||d.invtag?.length||record.conditions||record.liveBalance?.confirmedEffects?.length||
    record.effectIds?.self?.length||record.effectIds?.target?.length!==3)return null;
  const [g]=d.strength??[],ref=haste?'SKE_LW_VRHW_S_2':'SKE_LW_SMG_S_2';
  if(d.strength?.length!==1||g.exc!==ref||g.type!==100||g.formula!==5||g.dst!==21||g.calc!==0||g.val1!==1||g.rate1!==100)return null;
  const plan=[],effectsList=[],gaps=[];
  const timed=(p,effect,extra={})=>{effectsList.push(effect);plan.push({...p.step,op:'apply-timed',effect,...extra});};
  if(haste){
    const [gate,children]=mapStatusLinkedIndex[ref]??[];
    if(gate!==95||children?.join('|')!=='BUFF_LW_VRHW_S_2_3'||
      !/^Bestows a damage reduction effect on self that reduces damage taken the larger the attack range & bestows Haste for 3 turns & additional effect: significantly raises Debuff Reduction Rate while Haste is in effect\.$/i.test(record.description??''))return null;
    const wide=mapIndependentArchiveSupportPacket(record,effects,'BUFF_LW_VRHW_S_2_1',{check:1,turn:3,rate:200,shape:'532:30:25,533:30:25'});
    const h=mapIndependentArchiveSupportPacket(record,effects,'BUFF_LW_VRHW_S_2_2',{check:1,turn:3,shape:'95:30:42'});
    const linked=mapIndependentArchiveSupportPacket(record,effects,children[0],{check:0,turn:0,shape:'363:1:40'});
    if(!wide||!h||!linked)return null;
    timed(h,{status:'haste',turns:3,probability:100},{holdActiveHaste:true,sourceType:95,sourceCalc:30});
    plan.push({...linked.step,op:'apply-status-linked',gate:'haste',requiresNewStatus:true,sourceType:363,sourceCalc:1,sourceValue:40,
      effect:{status:'stat',key:'debuff-weakening',name:'Debuff Reduction Rate',turns:null,amount:40,percent:false,probability:100}});
    wide.rows.forEach((row,i)=>timed(wide,{status:'stat',key:(i?'magical':'physical')+'-wide-linear',name:(i?'Magic':'Physical')+
      ' Wider Attack Area Reduction (estimated below 13 panels)',amount:row.value,percent:false,turns:3,probability:100},
      {sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value}));
    gaps.push('Wider Attack Area reduction below 13 panels is an estimate','Existing Haste reapplication');
  }else{
    if(!/^Raises own MAG & bestows Shell for 4 turns & additional effect: bestows debuff effect \(Unit Attack Res Down for 3 turns\) to attacks \(activates before attacking\) for 4 turns while Courage\/Shell is in effect\.$/i.test(record.description??''))return null;
    const mag=mapIndependentArchiveSupportPacket(record,effects,'BUFF_LW_SMG_S_2_1',{check:2,turn:4,shape:'23:2:40'});
    const sh=mapIndependentArchiveSupportPacket(record,effects,'BUFF_LW_SMG_S_2_2',{check:1,turn:4,shape:'106:30:25'});
    const sourceId='BUFF_LW_SMG_S_2_3',link='BUFF_LW_SMG_S_2_3_EN',p=effects[sourceId],b=p?.data,rows=sourceEffectFields(p),[f]=rows;
    const child=links?.linkedBuffs?.[link],c=child?.data,fields=sourceEffectFields(child),[row]=fields;
    if(!mag||!sh||!record.effectIds.target.includes(sourceId)||!b||p.conditions||b.timing!==2||b.chktiming||b.turn||b.chktgt||
      b.rate!==200||b.continues?.length||rows.length!==1||f.type!==509||f.calc!==30||f.value!==1||f.linkedId!==link||f.conditions.length||f.tags.length||
      !c||child.conditions||c.timing!==1||c.chktiming!==1||c.chktgt||c.turn!==3||(c.rate??100)!==100||c.continues?.length||
      fields.length!==1||row.type!==310||row.calc!==1||row.value!==-15||row.linkedId||row.conditions.length||row.tags.length)return null;
    timed(mag,mapSimpleTimedBuffRow(mag.rows[0],mag.b),{sourceType:23,sourceCalc:2,sourceValue:40});
    timed(sh,mapSimpleTimedBuffRow(sh.rows[0],sh.b),{sourceType:106,sourceCalc:30,sourceValue:25});
    if(effectsList.some(e=>!e))return null;
    plan.push({op:'grant-attack-debuff',recipient:'caster',timing:'on-resolve',sourceId,sourceType:509,sourceCalc:30,sourceValue:1,
      linkedId:link,turns:4,requiresAnyStatus:['courage','shell'],rows:[['uar','Unit Attack Res',-15,3,'before',false]]});
    gaps.push('Overlap with other Unit Attack Res Down grants and nonstandard attack or miss ordering');
  }
  return {kind:'buff',targetSide:'self',allowSelf:true,effects:effectsList,effectsPlan:plan,effectsFullyModeled:false,unmodeledEffects:gaps};
}
// Independent ally AoE and direct caster packets must never share a
// Reraise gate. The boost is tied to this cast's once-per-battle grant.
function mapUndyingLion(record,d,effects,meta,links){
  if(record.id!=='SK_LW_ELDE_S_2'||meta.unsupported||meta.cast!=='instant'||meta.tp!==32||meta.ap!==0||
    meta.uses!==2||d.type!==1||d.eff_type!==4||d.timing!==0||d.target!==10||d.selfsel!==1||d.range_l||
    d.eff_s!==0||d.eff_l!==1||d.eff_h!==1||d.move||d.barrier||d.invtag?.length||
    record.conditions||record.liveBalance?.confirmedEffects?.length)return null;
  const [r]=d.strength??[],[gate,children]=mapStatusLinkedIndex[r?.exc]??[];
  const own=[1,2,3,4].map(n=>'BUFF_LW_ELDE_S_2_S_'+n),party='BUFF_LW_ELDE_S_2_T';
  if(d.strength?.length!==1||r.type!==100||r.formula!==5||r.dst!==21||r.calc!==0||r.val1!==1||r.rate1!==100||
    r.exc!=='SKE_LW_ELDE_S_2'||gate!==104||children?.join('|')!==own[1]||
    record.effectIds?.self?.join('|')!==own.join('|')||record.effectIds?.target?.join('|')!==party)return null;
  const read=(id,check,turn,rate,shape)=>{
    const e=effects[id],b=e?.data,rows=sourceEffectFields(e);
    return b&&!e.conditions&&b.timing===2&&b.chktiming===check&&(b.turn??0)===turn&&(b.rate??100)===rate&&!b.chktgt&&
      !b.continues?.length&&rows.every(row=>!row.conditions.length&&!row.tags.length)&&
      rows.map(row=>[row.type,row.calc,row.value].join(':')).join(',')===shape?{b,rows}:null;
  };
  const revive=read(own[0],0,0,200,'104:11:20'),boost=read(own[1],0,0,200,'517:30:20'),
    distance=read(own[2],1,3,100,'364:1:10,365:1:10'),ap=read(own[3],2,3,100,'83:11:10'),area=read(party,1,3,100,'311:1:20');
  if(!revive||!boost||!distance||!ap||!area||[revive,boost,ap,area].some(p=>p.rows.some(row=>row.linkedId)))return null;
  const reraise=mapOrdinarySurvival(revive.rows[0],revive.b,record.description,true),
    apRestore=mapSimpleTimedBuffRow(ap.rows[0],ap.b),areaRes=mapSimpleTimedBuffRow(area.rows[0],area.b);
  const distances=distance.rows.map(row=>mapDistanceStep(row,distance.b,links,record.description));
  if(!reraise||apRestore?.status!=='map-ap-auto-restore'||areaRes?.key!=='aar'||
    distances.some(step=>!step||step.rule.start!==4||step.rule.full!==7))return null;
  const direct=(effect,sourceId,recipient='caster',extra={})=>({op:'apply-timed',recipient,timing:'on-resolve',effect,sourceId,...extra});
  return {kind:'buff',targetSide:'self',casterAttackArea:true,allowSelf:true,allowAffectSelf:true,affectedSide:'ally',
    effects:[areaRes,reraise,apRestore],effectsPlan:[
      direct(areaRes,party,'affected'),direct(reraise,own[0],'caster',{holdActiveReraise:true}),
      {op:'apply-status-linked',recipient:'caster',timing:'on-resolve',gate:'reraise',requiresNewStatus:true,
        requireOwnReraise:true,sourceId:own[1],sourceType:517,sourceCalc:30,sourceValue:20,
        effect:{status:'stat',key:'physical-boost',name:'Physical Damage Boost',turns:null,amount:20,percent:false,probability:100}},
      ...distances.map(step=>({...step,sourceId:own[2],recipient:'caster',timing:'on-resolve'})),
      direct(apRestore,own[3])],effectsFullyModeled:false,
    unmodeledEffects:['Existing caster Reraise replacement','Distance geometry and overlapping guards outside the verified scope']};
}
// Named regional reworks use the matching archive, not legacy Global
// prose. A missing linked condition remains held, never guessed from text.
// The archive names any one of three ailments as the standing accuracy
// condition. Use the existing linked-stat engine for fresh, unambiguous
// outcomes; do not infer simultaneous/reapplication behavior from the rate.
function mapDirectAilmentsWithLinkedAccuracy(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.tp!==22||meta.ap!==0||
    meta.uses!==4||d.type!==1||d.eff_type!==5||d.timing!==0||d.target!==12||
    d.range_s!==0||d.range_l!==1||d.range_h!==2||d.eff_s||d.eff_l||d.eff_h||d.selfsel||
    d.reftar||d.move||d.barrier||d.eff_dst||d.kback||d.pierce||d.hp_cost||d.selectable_target_num||
    d.invtag?.length||record.conditions||record.liveBalance?.confirmedEffects?.length||
    record.effectIds?.self?.length||record.effectIds?.target?.length!==2||
    !/^Chance of inflicting status ailments [(]Poison[/]Paralysis[/]Immobilize[)] on target for 3 turns & additional effect: significantly lowers Accuracy Rate while poisoned[/]paralyzed[/]immobilized[.]$/i.test(record.description??''))return null;
  const [r]=d.strength??[];
  if(d.strength?.length!==1||!r.exc||r.type!==100||r.formula!==5||r.dst!==21||r.calc!==0||r.val1!==1||r.rate1!==100)return null;
  const [statusId,accuracyId]=record.effectIds.target;
  const status=mapIndependentArchiveSupportPacket(record,effects,statusId,{check:2,turn:3,rate:25,shape:'88:30:80,84:21:25,99:30:'});
  const accuracy=mapIndependentArchiveSupportPacket(record,effects,accuracyId,{check:0,turn:0,shape:'155:1:-50'});
  if(!status||!accuracy)return null;
  const ailments=status.rows.map(row=>({key:mapLinkedStatuses[row.type],name:damageAilments[row.type][1],turns:row.turns,
    sourceId:statusId,...(row.value!=null?{potency:row.value}:{})}));
  const gates=ailments.map(a=>a.key),[hit]=accuracy.rows;
  return {kind:'status',targetSide:'any',affectedSide:'any',allowSelf:false,allowAffectSelf:false,
    holdPairedAilments:gates,holdExistingAilmentGate:gates,
    holdExistingAilmentGateReason:'Using this ability on a target already affected by Poison, Paralysis, or Immobilize is not verified.',
    holdDebuffResistance:'This linked Accuracy Rate Down against active Debuff Resistance is not verified.',
    manualStatus:ailments[0],manualAilments:ailments,ailmentConditionOnlyExc:r.exc,
    effectsPlan:[...ailments.map((ailment,i)=>({...status.step,op:'apply-ailment',ailment,linked:[],
      sourceType:status.rows[i].type,sourceCalc:status.rows[i].calc,sourceValue:status.rows[i].value})),
      {...accuracy.step,op:'apply-status-linked',gate:gates,conditionRef:r.exc,sourceType:hit.type,sourceCalc:hit.calc,sourceValue:hit.value,
        effect:{status:'stat',key:'hit',name:'Accuracy Rate',amount:hit.value,percent:false,turns:null,probability:100}}],
    effectsFullyModeled:false,unmodeledEffects:['Overlapping or existing Poison, Paralysis, or Immobilize',
      'Accuracy Rate Down against active Debuff Resistance','Paralysis action timing and shared status-roll behavior']};
}
// Separate archived Blind and Doom rolls share a standing OR debuff.
function mapSelectedBlindOrDoom(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.tp!==18||meta.ap!==0||meta.uses!==4||
    d.type!==1||d.eff_type!==5||d.timing!==0||d.target!==12||d.selectable_target_num!==2||
    d.range_s!==1||d.range_l!==4||d.range_h!==1||d.reftar!==1||
    d.selfsel||d.move||d.line||d.kback||d.pierce||d.eff_dst||d.eff_l||d.barrier||d.hp_cost||d.invtag?.length||
    record.conditions||record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length||
    record.effectIds?.target?.length!==3||
    !/^Chance of inflicting Doom \(Count 4\) on up to 2 targets & Blind for 3 turns & bestows the additional effect "Dmg Down while Blinded\/Doomed"\.$/i.test(record.description??''))return null;
  const [r]=d.strength??[],[gate,children]=mapStatusLinkedIndex[r?.exc]??[];
  if(d.strength?.length!==1||r.type!==100||r.formula!==5||r.dst!==21||r.calc!==0||r.val1!==1||r.rate1!==100||
    !Array.isArray(gate)||gate.join(',')!=='85,102'||children?.length!==1)return null;
  const [blindId,doomId,downId]=record.effectIds.target;
  if(children[0]!==downId)return null;
  const blind=mapIndependentArchiveSupportPacket(record,effects,blindId,{check:2,turn:3,rate:25,shape:'85:30:50'});
  const doom=mapIndependentArchiveSupportPacket(record,effects,doomId,{check:1,turn:5,rate:25,shape:'102:30:4'});
  const down=mapIndependentArchiveSupportPacket(record,effects,downId,{check:0,turn:0,rate:200,shape:'536:30:20,537:30:20'});
  if(!blind||!doom||!down||down.rows.some(row=>row.turns!=null))return null;
  const packets=[blind,doom],gates=gate.map(type=>mapLinkedStatuses[type]);
  const ailments=packets.map((p,i)=>({key:gates[i],name:damageAilments[gate[i]][1],
    turns:i?p.rows[0].value:p.rows[0].turns,sourceId:p.step.sourceId}));
  return {kind:'status',targetSide:'any',affectedSide:'any',allowSelf:false,allowAffectSelf:false,
    directTwoTargetStatus:true,holdStatusReflect:true,holdPairedAilments:gates,holdExistingAilmentGate:gates,
    holdExistingAilmentGateReason:'Using this ability on a target with active Blind or Doom is not verified.',
    holdDebuffResistance:'The linked damage reduction against active Debuff Resistance is not verified.',
    manualStatus:ailments[0],manualAilments:ailments,ailmentConditionOnlyExc:r.exc,effectsFullyModeled:false,
    effectsPlan:[...ailments.map((ailment,i)=>({...packets[i].step,op:'apply-ailment',ailment,linked:[],
      sourceType:gate[i],sourceCalc:30,sourceValue:packets[i].rows[0].value})),
      ...down.rows.map((row,i)=>({...down.step,op:'apply-status-linked',gate:gates,conditionRef:r.exc,
        sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,
        effect:{status:'stat',key:i?'magic-damage-down':'physical-damage-down',
          name:i?'Magic Dmg Down':'Physical Dmg Down',amount:-row.value,percent:false,turns:null,probability:100}}))],
    unmodeledEffects:['Simultaneous or existing Blind and Doom','Reflect and active Debuff Resistance',
      'Blind-specific accuracy scaling']};
}
function mapRegionalHypesthesia(record,d,effects,meta){
  if(record.id!=='SK_LW_MORE_S_4'||meta.unsupported||meta.cast!=='instant'||meta.tp!==24||meta.ap!==0||
    meta.uses!==3||d.type!==1||d.eff_type!==5||d.timing!==0||d.target!==12||d.reftar!==1||
    d.range_s!==1||d.range_l!==4||d.range_h!==1||d.eff_s!==0||d.eff_l!==1||d.eff_h!==1||
    d.move||d.barrier||d.invtag?.length||record.conditions||record.liveBalance?.confirmedEffects?.length||
    record.effectIds?.self?.length||record.effectIds?.target?.length!==2)return null;
  const [r]=d.strength??[];
  if(d.strength?.length!==1||r.exc!=='SKE_LW_MORE_S_4'||r.type!==100||r.formula!==5||r.dst!==21||r.calc!==0||r.val1!==1||r.rate1!==100)return null;
  const active=mapIndependentArchiveSupportPacket(record,effects,'BUFF_LW_MORE_S_4_1',{check:2,turn:3,rate:25,shape:'88:30:80,99:30:'});
  const held=mapIndependentArchiveSupportPacket(record,effects,'BUFF_LW_MORE_S_4_2',{check:0,turn:0,rate:200,shape:'536:30:20,537:30:20'});
  if(!active||!held)return null;
  const ailments=[{key:'paralysis',name:'Paralysis',turns:3,potency:80},{key:'immobilize',name:'Immobilize',turns:3}]
    .map(a=>({...a,sourceId:active.step.sourceId}));
  return {kind:'status',targetSide:'any',affectedSide:'any',allowSelf:false,allowAffectSelf:false,
    holdStatusReflect:true,holdPairedAilments:['paralysis','immobilize'],
    manualStatus:ailments[0],manualAilments:ailments,ailmentConditionOnlyExc:r.exc,
    archiveDescription:'Chance to inflict Paralysis and Immobilize in the selected area for 3 turns. The archive also lists Physical and Magic Dmg Down (20); their trigger is not yet modeled.',
    effectsPlan:ailments.map((ailment,i)=>({...active.step,op:'apply-ailment',ailment,linked:[],sourceType:active.rows[i].type,sourceCalc:30})),
    effectsFullyModeled:false,unmodeledEffects:['Physical and Magic Dmg Down: linked condition and duration not verified',
      'Coupled outcomes, status refresh and Reflect on the reworked spell']};
}
function mapAlayaSilverWaveCheer(record,d,effects,meta,links){
  if(record.id!=='SK_LW_ALIA_03_M_2'||meta.unsupported||meta.cast!=='instant'||meta.tp!==32||meta.ap!==0||
    meta.uses!==2||d.type!==1||d.eff_type!==4||d.timing!==0||d.target!==10||d.selfsel!==1||
    d.eff_s!==0||d.eff_l!==1||d.eff_h!==1||d.range_l||d.move||d.barrier||d.invtag?.length||
    record.conditions||record.liveBalance?.confirmedEffects?.length)return null;
  const [r]=d.strength??[],[gate,children]=mapStatusLinkedIndex[r?.exc]??[], id='BUFF_LW_ALIA_03_M_2_T';
  const self=[1,2,3,4].map(n=>'BUFF_LW_ALIA_03_M_2_S_'+n);
  if(d.strength?.length!==1||r.exc!=='SKE_LW_ALIA_03_M_2'||r.type!==100||r.formula!==5||r.dst!==21||
    r.calc!==0||r.val1!==1||r.rate1!==100||gate!==113||children?.join('|')!==self[2]||
    record.effectIds?.self?.join('|')!==self.join('|')||record.effectIds?.target?.join('|')!==id)return null;
  const get=i=>{const e=effects[i],b=e?.data;return b?.timing===2&&!e.conditions&&!b.chktgt&&!b.continues?.length?
    {b,rows:sourceEffectFields(e)}:null;};
  const packets=self.map(get),parent=get(id);
  if(!parent||packets.some(p=>!p||p.rows.length!==1)||
    packets.map(p=>[p.rows[0].type,p.rows[0].calc,p.rows[0].value??'',p.b.chktiming??0,p.b.turn??0].join(':')).join(',')!==
      '563:30:2:1:9999,113:30::0:0,200:1:100:0:0,95:30:42:1:4'||
    packets.some(p=>p.rows[0].conditions.length||p.rows[0].tags.length||p.rows[0].linkedId)||
    parent.rows.length!==2||parent.b.chktiming!==2||parent.b.rate!==200||parent.b.turn!==4)return null;
  const [crit,grant]=parent.rows, child=links?.linkedBuffs?.[grant.linkedId], b=child?.data, rows=sourceEffectFields(child),[wide]=rows;
  if(crit.type!==157||crit.calc!==1||crit.value!==20||crit.linkedId||grant.type!==509||grant.calc!==30||
    grant.value!==1||grant.linkedId!==id+'_EN'||parent.rows.some(f=>f.conditions.length||f.tags.length)||
    !b||child.conditions||b.timing!==1||b.chktiming!==1||b.turn!==3||b.rate!==200||b.chktgt||b.continues?.length||
    rows.length!==1||wide.type!==562||wide.calc!==30||wide.value!==30||wide.linkedId||wide.conditions.length||wide.tags.length)return null;
  const guard=mapChargeDispelGuard(packets[0].rows[0],packets[0].b,record.description),
    courage=mapOrdinarySurvival(packets[1].rows[0],packets[1].b,record.description);
  if(!guard||!courage)return null;
  const timed=(sourceId,recipient,effect,add={})=>({sourceId,recipient,timing:'on-resolve',op:'apply-timed',effect,...add});
  const critUp={status:'stat',key:'crit-dmg',name:'Critical Damage',amount:20,percent:false,turns:4,probability:100};
  return {kind:'buff',targetSide:'self',casterAttackArea:true,affectedSide:'ally',allowSelf:true,allowAffectSelf:true,
    effects:[critUp,guard,courage],effectsPlan:[timed(id,'affected',critUp),
      timed(self[0],'caster',guard),timed(self[1],'caster',courage,{holdActiveCourage:true}),
      {sourceId:self[2],recipient:'caster',timing:'on-resolve',op:'apply-status-linked',gate:'courage',requiresNewStatus:true,
        effect:{status:'stat',key:'debuff-res',name:'Debuff Reduction Rate',amount:100,turns:null,percent:false,probability:100}},
      timed(self[3],'caster',{status:'haste',turns:4,probability:100}),
      {sourceId:id,recipient:'affected',timing:'on-resolve',op:'grant-attack-debuff',linkedId:grant.linkedId,turns:4,
        rows:[['magic-taken-wide-curve','Magic Dmg Taken Up for Wider Attack Area',30,3,'before',false]]}],
    effectsFullyModeled:false,unmodeledEffects:['Overlapping wider-area vulnerability and unsupported attack geometry']};
}
// A unit-selected recovery packet and the caster's separate Haste are
// independent. Type 140 is the existing Esuna bundle, not the type-142
// stat-debuff cleanse, despite the localization saying "all debuffs".
function mapSelectedAllyRecovery(record,d,effects,meta){
  if(meta.unsupported||meta.cast!=='instant'||meta.ap!==0||!(meta.tp>0)||
    d.type!==1||d.eff_type!==4||d.timing!==0||d.target!==10||d.selfsel!=null||
    d.selectable_target_num!==2||d.range_s!==1||d.range_l!==4||d.range_h!==2||
    d.eff_l||d.eff_dst||d.reftar||d.move||d.pierce||d.kback||d.barrier||d.hp_cost||
    d.strength?.length||d.invtag?.length||record.conditions||record.liveBalance?.confirmedEffects?.length||
    !/^Removes all debuffs from up to 2 targets, then bestows Protect and Shell for 3 turns & recovers HP \(M\) & bestows Haste on self[.]$/i.test(record.description??''))return null;
  const ids=record.effectIds?.target??[], self=record.effectIds?.self??[];
  if(ids.length!==3||self.length!==1||new Set([...ids,...self]).size!==4)return null;
  const packet=(sourceId,timing,turn,expected)=>{
    const buff=effects[sourceId], b=buff?.data, rows=sourceEffectFields(buff);
    return b&&!buff.conditions&&b.timing===timing&&b.chktiming===1&&!b.chktgt&&
      !b.continues?.length&&(b.rate==null||b.rate===100)&&(b.turn??null)===turn&&
      rows.every(r=>!r.linkedId&&!r.conditions.length&&!r.tags.length)&&
      JSON.stringify(rows.map(r=>[r.type,r.calc,r.value??null]))===JSON.stringify(expected)?{b,rows}:null;
  };
  const [clearId,wardId,healId]=ids,[hasteId]=self;
  const clear=packet(clearId,1,null,[[140,31,null]]), ward=packet(wardId,2,3,[[105,30,null],[106,30,null]]),
    heal=workshopHealingAction(record,d,effects),
    haste=packet(hasteId,2,3,[[95,30,42]]);
  if(!clear||!ward||!haste||heal?.unsupported||heal?.kind!=='maxhp'||heal.sourceId!==healId)return null;
  const states=mapStatusRemovalOperation(clear.rows[0],clear.b), effect=mapSimpleTimedBuffRow(haste.rows[0],haste.b,'caster');
  if(!states?.length||effect?.status!=='haste')return null;
  // Owner ruling 2026-12-16 11:19 CST: both rates are 25 at max rank
  // for this exact Suzuran packet. Do not default any other missing rate.
  const confirmedWard=record.id==='SK_LW_STRN_10_M_3'&&wardId==='BUFF_LW_STRN_10_M_3_T2';
  const wards=confirmedWard?ward.rows.map(row=>mapSimpleTimedBuffRow({...row,value:25},ward.b)):[];
  if(wards.some(row=>!row))return null;
  return {kind:'heal',targetSide:'ally',allowSelf:false,allowAffectSelf:false,selectedAllyRecovery:true,healMaxHpPercent:heal.value,
    healSourceId:healId,effects:[...wards,effect],effectsPlan:[
      {op:'clear-status',recipient:'affected',timing:'before-resolution',sourceId:clearId,sourceIds:[clearId],states},
      ...wards.map(effect=>({op:'apply-timed',recipient:'affected',timing:'on-resolve',sourceId:wardId,effect})),
      {op:'restore-hp',recipient:'affected',timing:'on-resolve',sourceId:healId,unit:'maxhp',amount:heal.value},
      {op:'apply-timed',recipient:'caster',timing:'on-resolve',sourceId:hasteId,effect}],
    effectsFullyModeled:confirmedWard,...(confirmedWard?{}:{unmodeledEffects:['Protect and Shell: the archive does not specify their reduction rates']})};
}
// A charged self shield applies before either ally-only aura contributes.
 // Compile the independently verified direct lanes and keep aura behavior
 // visibly partial until the wider-area and granted-contact paths are proven.
function mapChargedShieldWithAllyAuras(record,d,effects,meta,skills,links){
  if(meta.unsupported||meta.cast!=='pending'||meta.castSpeed!==320||meta.ap!==0||meta.tp!==40||meta.uses!==2||
    d.ct_type!==1||d.ct_lock!==2||d.type!==1||d.timing!==0||d.eff_type!==1||d.target!==0||
    d.selfsel!==1||d.range_l||d.eff_l||d.move||d.kback||d.hp_cost||d.strength?.length||d.invtag?.length||
    record.conditions||record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length||
    record.effectIds?.target?.length!==2||
    !/^Bestows a powerful physical barrier \(4 times\) on self & significantly raises Unit Attack Res for 4 turns & for 4 turns, bestows Dmg Reduction for Wider Attack Area and an effect on hit that lowers target's Unit Attack Res Piercing Rate for 3 turns on allies within area around self excluding self/i.test(record.description??''))return null;
  const barrier=mapSupportBarrier(d,record.description);
  if(barrier?.scope!=='physical'||barrier.reduction!==70||barrier.hits!==4)return null;
  const [wardId,auraId]=record.effectIds.target, ward=effects[wardId], aura=effects[auraId];
  const [wardRow,...extra]=sourceEffectFields(ward), auraRows=sourceEffectFields(aura);
  if(!ward?.data||ward.conditions||extra.length||wardRow?.type!==310||wardRow.calc!==1||
    wardRow.value!==40||wardRow.turns!==4||ward?.data?.timing!==2||ward.data.chktiming!==1||ward.data.chktgt||
    ward.data.continues?.length||ward.data.rate!=null&&ward.data.rate!==100)return null;
  const effect=mapSimpleTimedBuffRow(wardRow,ward.data);
  if(effect?.key!=='uar'||!aura?.data||aura.conditions||aura.data.timing!==2||aura.data.chktiming!==1||
    aura.data.chktgt||aura.data.continues?.length||aura.data.rate!==200||auraRows.length!==2||
    auraRows.some(r=>r.type!==526||r.calc!==30||r.turns!==4||r.conditions.length||r.tags.length||!r.linkedId))return null;
  const wide=mapAuraStep(auraRows[0],aura.data,skills,effects);
  const child=skills[auraRows[1].linkedId], childIds=child?.effectIds?.target??[];
  const trigger=sourceEffectFields(effects[childIds[0]]), payload=links?.linkedBuffs?.[trigger[0]?.linkedId];
  const [pen]=sourceEffectFields(payload);
  if(wide?.allowSelf!==false||wide.side!=='ally'||wide.area?.radius!==5||wide.area.height!==2||
    wide.grants?.map(r=>r.key+':'+r.amount).join(',')!=='physical-wide:25,magical-wide:25'||
    child?.data?.target!==2||child.data.eff_s!==1||child.data.eff_l!==5||child.data.eff_h!==2||
    childIds.length!==1||trigger.length!==1||trigger[0].type!==509||trigger[0].calc!==30||
    pen?.type!==368||pen.calc!==1||pen.value!==-30||pen.turns!==3)return null;
  return {kind:'buff',targetSide:'self',allowSelf:true,effects:[effect],effectsPlan:[
    {...barrier,recipient:'caster',verifyPrior:true},
    {op:'apply-timed',recipient:'caster',timing:'on-resolve',sourceId:wardId,effect}],
    effectsFullyModeled:false,unmodeledEffects:['Ally-only wider-area reduction aura and the linked on-hit Unit Attack Res Piercing Rate Down aura']};
}
// Separate the verified direct Shell/defense packets from SkillExc-linked
// attack changes. This keeps the ordinary cast playable without assigning
// its unresolved condition to the party or treating a strip as a hit seal.
function mapCenteredShellAndSurvival(record,d,effects,meta,links){
  if(meta.unsupported||meta.cast!=='instant'||meta.ap!==0||meta.tp!==34||meta.uses!==2||
    d.type!==1||d.timing!==0||d.eff_type!==4||d.target!==10||d.selfsel!==1||
    d.range_l||d.eff_s!==0||d.eff_l!==1||d.eff_h!==1||d.move||d.barrier||d.hp_cost||d.invtag?.length||
    record.conditions||record.liveBalance?.confirmedEffects?.length||
    !/^Bestows Shell on allies within area around self for 4 turns & will survive fatal Dmg to self 1 time .*while Courage[/]Shell is in effect & bestows Phys Dmg reduction for 4 turns/i.test(record.description??''))return null;
  const [shellId]=record.effectIds?.target??[],own=record.effectIds?.self??[];
  const [gate]=d.strength??[];
  if(record.effectIds?.target?.length!==1||own.length!==4||new Set([shellId,...own]).size!==5||
    d.strength?.length!==1||gate.type!==100||gate.formula!==5||gate.dst!==21||gate.calc!==0||
    gate.val1!==1||gate.rate1!==100||!gate.exc)return null;
  const read=(id,type,calc,value,turn,check,rate)=>{
    const x=effects[id],b=x?.data,rs=sourceEffectFields(x),[r]=rs;
    return b&&!x.conditions&&b.timing===2&&!b.chktgt&&!b.continues?.length&&
      (b.turn??null)===turn&&b.chktiming===check&&(b.rate??100)===rate&&rs.length===1&&
      r.type===type&&r.calc===calc&&(r.value??null)===value&&!r.conditions.length&&!r.tags.length?{r,b}:null;
  };
  const shell=read(shellId,106,30,25,4,1,100);
  const [courageId,drId,uarId,stripId]=own;
  const survival=read(courageId,113,30,null,null,0,200), dr=read(drId,527,30,25,4,1,200);
  const uar=read(uarId,310,1,25,null,0,100), strip=read(stripId,509,30,1,null,0,200);
  if(!shell||!survival||!dr||!uar||!strip||[shell,survival,dr,uar].some(({r})=>r.linkedId)||!strip.r.linkedId)return null;
  const child=links?.linkedBuffs?.[strip.r.linkedId], fields=sourceEffectFields(child), [removal]=fields;
  if(!child?.data||child.conditions||child.data.timing!==1||child.data.chktiming!==1||child.data.chktgt||child.data.turn||
    fields.length!==1||removal.type!==105||removal.calc!==31)return null;
  const ward=mapSimpleTimedBuffRow(shell.r,shell.b),courage=mapOrdinarySurvival(survival.r,survival.b,record.description);
  if(!ward||!courage)return null;
  const defense={status:'stat',key:'physical-dr',name:'Physical Dmg Reduction',amount:25,percent:false,turns:4,probability:100};
  const timed=(sourceId,recipient,effect,opts={})=>({op:'apply-timed',sourceId,recipient,effect,timing:'on-resolve',...opts});
  return {kind:'buff',targetSide:'self',casterAttackArea:true,affectedSide:'ally',allowSelf:true,allowAffectSelf:true,
    effects:[ward,courage,defense],effectsPlan:[timed(shellId,'affected',ward),timed(courageId,'caster',courage,{holdActiveCourage:true}),
      timed(drId,'caster',defense)],
    effectsFullyModeled:false,unmodeledEffects:['Courage/Shell-linked Unit Attack Res and before-attacking Protect removal','Replacement of active Courage']};
}
// Both ranks of Cardinal Sign share an independent direct defense packet.
 // Keep the missing SkillExc mapping separate from those timed grants.
function mapCardinalSignDefense(record,d,effects,meta){
  const upgraded=record.id==='SK_LW_RAMD_02_S_2B';
  if(!upgraded&&record.id!=='SK_LW_RAMD_02_S_2'||meta.unsupported||meta.cast!=='instant'||
    meta.tp!==22||meta.ap!==0||meta.uses!==2||d.type!==1||d.eff_type!==4||d.timing!==0||d.target!==0||
    d.selfsel!==1||d.range_l||d.eff_l||d.move||d.kback||d.barrier||d.hp_cost||d.invtag?.length||
    record.conditions||record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length)return null;
  const [r]=d.strength??[], ids=record.effectIds?.target??[];
  const direct='BUFF_LW_RAMD_02_S_2_1', conditional='BUFF_LW_RAMD_02_S_2_2', boostId='BUFF_LW_RAMD_02_S_2B';
  if(d.strength?.length!==1||r.exc!=='SKE_LW_RAMD_02_S_2'||r.type!==100||r.formula!==5||r.dst!==21||
    r.calc!==0||r.val1!==1||r.rate1!==100||ids.join()!==[direct,conditional,...(upgraded?[boostId]:[])].join())return null;
  const core=mapIndependentArchiveSupportPacket(record,effects,direct,{check:1,turn:4,rate:200,shape:'528:30:25,105:30:25'});
  const held=mapIndependentArchiveSupportPacket(record,effects,conditional,{check:0,turn:0,rate:200,shape:'549:1:25,369:1:30'});
  if(!core||!held)return null;
  const plan=core.rows.map(row=>({...core.step,recipient:'caster',op:'apply-timed',
    sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,effect:mapSimpleTimedBuffRow(row,core.b)}));
  if(plan[0].effect?.key!=='magic-dr'||plan[1].effect?.status!=='protect')return null;
  if(upgraded){
    const b=effects[boostId],fields=sourceEffectFields(b),[row]=fields;
    if(!b?.data||b.conditions||fields.length!==1||row.linkedId!==boostId+'_AD')return null;
    const boost=mapBoostStep(row,b.data,effects,'caster');
    if(boost?.effect?.key!=='physical-boost'||boost.effect.amount!==20||boost.effect.turns!==4)return null;
    plan.push({...boost,sourceId:boostId,sourceType:row.type,sourceCalc:row.calc});
  }
  return {kind:'buff',targetSide:'self',allowSelf:true,effectsPlan:plan,effects:plan.map(s=>s.effect),
    effectsFullyModeled:false,unmodeledEffects:['Courage/Protect-linked Curse infliction and Area Attack Res Piercing Rate: exact conditional mapping not verified']};
}
// Archive condition 2 also gates a separately named male-only Charm.
 // Never infer eligibility from a name, artwork, faction or party slot.
function mapMaleAllyBuff(record,d,effects,meta){
  if(record.id!=='SK_FFT_AGRA_S_4'||meta.unsupported||meta.cast!=='instant'||meta.tp!==18||meta.ap!==0||
    meta.uses!==3||d.type!==1||d.eff_type!==4||d.timing!==0||d.target!==10||d.selfsel||
    d.range_s!==1||d.range_l!==4||d.range_h!==2||d.eff_s||d.eff_l||d.eff_h||
    d.move||d.barrier||d.hp_cost||d.strength?.length||d.invtag?.length||d.selectable_target_num||
    record.conditions||record.liveBalance?.confirmedEffects?.length||record.effectIds?.self?.length||
    record.effectIds?.target?.join()!=='BUFF_FFT_AGRA_S_4')return null;
  const [sourceId]=record.effectIds.target, buff=effects[sourceId], b=buff?.data, rows=sourceEffectFields(buff);
  if(!b||buff.conditions||b.conds?.join()!=='2'||b.turn!==3||b.timing!==2||b.chktiming!==2||b.chktgt||
    b.continues?.length||(b.rate??100)!==100||rows.some(r=>r.linkedId||r.tags.length)||
    rows.map(r=>[r.type,r.calc,r.value].join(':')).join(',')!=='21:2:30,23:2:30')return null;
  const plan=rows.map(row=>({op:'apply-timed',recipient:'affected',timing:'on-resolve',sourceId,
    sourceType:row.type,sourceCalc:row.calc,sourceValue:row.value,
    effect:mapSimpleTimedBuffRow({...row,conditions:[]},b)}));
  if(plan.some(s=>!s.effect))return null;
  return {kind:'buff',targetSide:'ally',affectedSide:'ally',allowSelf:false,allowAffectSelf:false,recipientCondition:'male-ally',
    archiveDescription:"Raises one male ally's ATK and MAG by 30% for 3 turns.",
    effects:plan.map(s=>s.effect),effectsPlan:plan,effectsFullyModeled:true};
}
// Exact archive shape: the two shared packets occur once on each side of
// the cast, not in an area. Leave the separate SkillExc rider unresolved.
function mapRefinedForging(record,d,effects,meta){
  const effectStem='BUFF_LW_VRRF_M_3_', ids=['T_1','T_2','S_1','S_2','S_3'].map(s=>effectStem+s);
  const [gate]=d.strength??[];
  if(record.id!=='SK_LW_VRRF_M_3'||meta.unsupported||meta.cast!=='instant'||meta.tp!==30||meta.ap!==0||
    meta.uses!==3||d.type!==1||d.eff_type!==4||d.timing!==0||d.target!==2||d.selfsel||
    d.range_s!==1||d.range_l!==3||d.range_h!==1||d.eff_s||d.eff_l||d.eff_h||d.move||d.pierce||
    d.kback||d.barrier||d.hp_cost||d.selectable_target_num||d.invtag?.length||record.conditions||
    record.liveBalance?.confirmedEffects?.length||record.effectIds?.target?.join()!==ids.slice(0,2).join()||
    record.effectIds?.self?.join()!==ids.join()||d.strength?.length!==1||gate.type!==100||gate.formula!==5||
    gate.dst!==21||gate.calc!==0||gate.val1!==1||gate.rate1!==100||gate.exc!=='SKE_LW_VRRF_M_3')return null;
  const read=(id,phase,turn,rate,shape)=>{
    const e=effects[id],b=e?.data, rows=sourceEffectFields(e);
    return b&&!e.conditions&&b.timing===2&&b.chktiming===phase&&(b.turn??0)===turn&&
      (b.rate??100)===rate&&!b.chktgt&&!b.continues?.length&&rows.every(r=>!r.conditions.length&&!r.linkedId)&&
      rows.map(r=>[r.type,r.calc,r.value??'',r.tags.join('|')].join(':')).join(',')===shape?{b,rows}:null;
  };
  const man=read(ids[0],2,4,200,'120:30:25:101'),slash=read(ids[1],1,4,100,'61:3:25:'),
    boost=read(ids[2],2,4,200,'517:30:20:'),life=read(ids[3],0,0,200,'113:30::'),
    wider=read(ids[4],0,0,200,'532:30:35:,533:30:35:');
  if(!man||!slash||!boost||!life||!wider)return null;
  const resolved=[
    {status:'stat',key:'man-eater',name:'Man Eater',amount:25,percent:false,turns:4,probability:100},
    mapSimpleTimedBuffRow(slash.rows[0],slash.b),mapSimpleTimedBuffRow(boost.rows[0],boost.b),
    mapOrdinarySurvival(life.rows[0],life.b,record.description)
  ];
  if(resolved[1]?.key!=='asl'||resolved[2]?.key!=='physical-boost'||resolved[3]?.status!=='courage')return null;
  const timed=(i,recipient)=>({op:'apply-timed',recipient,effect:resolved[i],sourceId:ids[i],
    sourceType:[120,61,517,113][i],sourceCalc:i===1?3:30,timing:'on-resolve',...(i===3?{holdActiveCourage:true}:{})});
  return {kind:'buff',targetSide:'ally',affectedSide:'ally',allowSelf:false,allowAffectSelf:false,effects:resolved,
    effectsPlan:[timed(0,'affected'),timed(1,'affected'),timed(0,'caster'),timed(1,'caster'),timed(2,'caster'),timed(3,'caster')],
    effectsFullyModeled:false,unmodeledEffects:['Courage/Physical Dmg Boost-linked wider-area reduction: activation, duration and panel curve not verified','Replacement of existing Courage']};
}
// Protect and Regen are direct, independent grants. The granted reaction
// and conditionally granted reductions need exact semantics of their own.
function mapBladeSpiritIbuki(record,d,effects,meta){
  const prefix='BUFF_LW_OOOO_01_S_2_',ids=['1','2','3','4'].map(n=>prefix+n),[gate]=d.strength??[];
  if(record.id!=='SK_LW_OOOO_01_S_2'||meta.unsupported||meta.cast!=='instant'||meta.tp!==26||meta.ap!==0||
    meta.uses!==2||d.type!==1||d.eff_type!==4||d.timing!==0||d.target!==0||d.selfsel!==1||
    d.range_s||d.range_l||d.range_h||d.eff_s||d.eff_l||d.eff_h||d.move||d.pierce||d.barrier||
    d.hp_cost||d.selectable_target_num||d.invtag?.length||record.conditions||record.liveBalance?.confirmedEffects?.length||
    record.effectIds?.self?.length||record.effectIds?.target?.join()!==ids.join()||d.strength?.length!==1||
    gate.type!==100||gate.formula!==5||gate.dst!==21||gate.calc!==0||gate.val1!==1||
    gate.rate1!==100||gate.exc!=='SKE_LW_OOOO_01_S_2')return null;
  const regen=mapIndependentArchiveSupportPacket(record,effects,ids[1],{check:2,turn:4,shape:'81:11:10'});
  const protect=mapIndependentArchiveSupportPacket(record,effects,ids[2],{check:1,turn:4,shape:'105:30:25'});
  const held=mapIndependentArchiveSupportPacket(record,effects,ids[3],{check:0,turn:0,rate:200,shape:'527:30:25,528:30:25,316:1:30'});
  const grant=effects[ids[0]],gb=grant?.data, gr=sourceEffectFields(grant);
  if(!regen||!protect||!held||!gb||grant.conditions||gb.turn!==4||gb.timing!==2||
    gb.chktiming!==1||gb.chktgt||gb.rate!==200||gb.continues?.length||gr.length!==1||
    gr[0].type!==523||gr[0].calc!==30||gr[0].linkedId!=='SK_LW_OOOO_01_R_2'||
    gr[0].conditions.length||gr[0].tags.length)return null;
  const recover=mapSimpleTimedBuffRow(regen.rows[0],regen.b), ward=mapSimpleTimedBuffRow(protect.rows[0],protect.b);
  if(recover?.status!=='regen'||ward?.status!=='protect')return null;
  return {kind:'buff',targetSide:'self',allowSelf:true,effects:[recover,ward],
    effectsPlan:[[regen,recover],[protect,ward]].map(([source,effect])=>({...source.step,recipient:'caster',op:'apply-timed',
      effect,sourceType:source.rows[0].type,sourceCalc:source.rows[0].calc,sourceValue:source.rows[0].value})),
    effectsFullyModeled:false,unmodeledEffects:['Granted Slash/Magic reaction: hit response and absorption timing not yet modeled',
      'Protect/Regen-linked Physical and Magic Dmg Reduction and AP Consumption Down: activation order and duration not verified']};
}
function mapBattleSupport(record,d,effects,meta,skills,links){
  const ibuki=mapBladeSpiritIbuki(record,d,effects,meta);
  if(ibuki)return ibuki;
  const forging=mapRefinedForging(record,d,effects,meta);
  if(forging)return forging;
  const maleAlly=mapMaleAllyBuff(record,d,effects,meta);
  if(maleAlly)return maleAlly;
  const cardinal=mapCardinalSignDefense(record,d,effects,meta);
  if(cardinal)return cardinal;
  const centeredShell=mapCenteredShellAndSurvival(record,d,effects,meta,links);
  if(centeredShell)return centeredShell;
  const chargedShield=mapChargedShieldWithAllyAuras(record,d,effects,meta,skills,links);
  if(chargedShield)return chargedShield;
  const selectedRecovery=mapSelectedAllyRecovery(record,d,effects,meta);
  if(selectedRecovery)return selectedRecovery;
  const statusAccuracy=mapDirectAilmentsWithLinkedAccuracy(record,d,effects,meta)??mapSelectedBlindOrDoom(record,d,effects,meta);
  if(statusAccuracy)return statusAccuracy;
  const regional=mapRegionalHypesthesia(record,d,effects,meta)??mapAlayaSilverWaveCheer(record,d,effects,meta,links);
  if(regional)return regional;
  const undyingLion=mapUndyingLion(record,d,effects,meta,links);
  if(undyingLion)return undyingLion;
  const selfLinkedRecovery=mapSelfLinkedRecoverySupport(record,d,effects,meta,links);
  if(selfLinkedRecovery)return selfLinkedRecovery;
  const independent=mapSelfHpBerserkSupport(record,d,effects,meta)??mapChargedToadWithIndependentDebuffs(record,d,effects,meta);
  if(independent)return independent;
  const pursuit=mapIndomitablePursuit(record,d,effects,meta);
  if(pursuit)return pursuit;
  const fortitude=mapFortitudeAndRebirth(record,d,effects,meta);
  if(fortitude)return fortitude;
  const pairedContact=mapPairedContactSupport(record,d,effects,meta,links);
  if(pairedContact)return pairedContact;
  const gauge=mapSelfGaugeRecovery(record,d,effects,meta);
  if(gauge)return gauge;
  const courageBoost=mapChargedCourageBoostSupport(record,d,effects,meta);
  if(courageBoost)return courageBoost;
  const thresholdCt=mapSplitCtThresholdSupport(record,d,effects,meta);
  if(thresholdCt)return thresholdCt;
  const multiHitCt=mapTargetedMultiHitCtSupport(record,d,effects,meta,skills,links);
  if(multiHitCt)return multiHitCt;
  const berserk=mapDirectBerserk(record,d,effects,meta);
  if(berserk)return berserk;
  const petrify=mapPetrifyCast(record,d,effects,meta);
  if(petrify)return petrify;
  const twoTargetStatus=mapSelectedApLossAndConfusion(record,d,effects,meta)??mapSelectedIndependentAilments(record,d,effects,meta)??mapTwoTargetStatus(record,d,effects,meta);
  if(twoTargetStatus)return twoTargetStatus;
  const hasteRes=mapChargedAreaHasteResistance(record,d,effects,meta);
  if(hasteRes)return hasteRes;
  const chargedCleanse=mapChargedAreaCleanseResistance(record,d,effects,meta);
  if(chargedCleanse)return chargedCleanse;
  const reviveGuard=mapChargedLinkedElementReraise(record,d,effects,meta,skills)??mapReraiseLinkedAreaSupport(record,d,effects,meta,skills);
  if(reviveGuard)return reviveGuard;
  const landingMixed=mapLandingMixedStatBarrier(record,d,effects,meta,links);
  if(landingMixed)return landingMixed;
  const ctBreakAndSleep=mapDirectAreaCtBreakAndSleep(record,d,effects,meta)??mapAreaCtAndChainBreak(record,d,effects,meta);
  if(ctBreakAndSleep)return ctBreakAndSleep;
  const apLoss=mapStatusGatedApAndNamedRemovals(record,d,effects,meta)??mapDirectApLoss(record,d,effects,meta)??mapDirectApCtLoss(record,d,effects,meta)??mapDirectApCtBreakAndPoison(record,d,effects,meta);
  if(apLoss)return apLoss;
  const sleepStopBreak=mapDirectSleepStopBreak(record,d,effects,meta);
  if(sleepStopBreak)return sleepStopBreak;
  const breakAndAilment=mapDirectBreakAndAilment(record,d,effects,meta);
  if(breakAndAilment)return breakAndAilment;
  const preventDispel=mapDirectDispelPrevention(record,d,effects,meta);
  if(preventDispel)return preventDispel;
  const independentCtBreak=mapIndependentCtStatBreak(record,d,effects,meta);
  if(independentCtBreak)return independentCtBreak;
  const independentDispel=mapIndependentDispelBreak(record,d,effects,meta)??mapIndependentDispelAndSelfBuff(record,d,effects,meta)??mapSelectedNamedRemovalsAndEvasion(record,d,effects,meta);
  if(independentDispel)return independentDispel;
  const chargedAreaDispel=mapChargedAreaDispelBreak(record,d,effects,meta);
  if(chargedAreaDispel)return chargedAreaDispel;
  const halveCtAndSlow=mapHalveCtAndSlow(record,d,effects,meta);
  if(halveCtAndSlow)return halveCtAndSlow;
  const selectedDispelSlow=mapSelectedDispelSlow(record,d,effects,meta,links);
  if(selectedDispelSlow)return selectedDispelSlow;
  const prevention=mapCenteredPrevention(record,d,effects,meta);
  if(prevention)return prevention;
  const reflect=mapDirectReflect(record,d,effects,meta);
  if(reflect)return reflect;
  const runic=mapDirectRunic(record,d,effects,meta);
  if(runic)return runic;
  const splitCourage=mapSplitCourageRange(record,d,effects,meta);
  if(splitCourage)return splitCourage;
  const kotodamaWall=mapChargedKotodamaWall(record,d,effects,meta,skills);
  if(kotodamaWall)return kotodamaWall;
  const timedBarrierAbsorption=mapTimedBarrierAbsorption(record,d,effects,meta);
  if(timedBarrierAbsorption)return timedBarrierAbsorption;
  const regroup=mapRegroupSupport(record,d,effects,meta,skills);
  if(regroup)return regroup;
  const dualDefense=mapDualDefenseSupport(record,d,effects,meta);
  if(dualDefense)return dualDefense;
  const hide=mapDirectHide(record,d,effects,meta)??mapDirectAttractWall(record,d,effects,meta,skills);
  if(hide)return hide;
  // CT averaging is a group operation, not an ordinary CT Up grant.
  if(d.ctave===1&&d.type===1&&d.eff_type===4&&d.target===1&&d.selfsel===1&&
    d.timing===0&&meta.cast==='instant'&&!meta.unsupported&&d.range_s===1&&d.range_l===4&&d.range_h===5&&
    d.eff_s===1&&d.eff_l===2&&d.eff_h===1&&!d.strength?.length&&!d.move&&!d.barrier&&!d.invtag?.length&&
    !d.eff_dst&&!record.conditions&&!record.liveBalance?.confirmedEffects?.length&&
    !record.effectIds?.target?.length&&!record.effectIds?.self?.length&&
    /^Averages CT of targets within range, excluding self\.$/i.test(record.description??''))
    return {kind:'buff',targetSide:'any',affectedSide:'any',allowAffectSelf:false,tileAim:true,averageCt:true,
      effectsFullyModeled:true,effects:[],effectsPlan:[{op:'average-ct',recipient:'affected',timing:'on-resolve'}]};
  if(record.id==='SK_LW_YSTL_S_2'&&meta.landingSupport?.landOnly&&!meta.unsupported&&
    meta.tp===28&&meta.uses===3&&!d.strength?.length&&!d.barrier&&!record.conditions&&
    !record.effectIds?.self?.length&&record.effectIds?.target?.length===1){
    const id=record.effectIds.target[0],buff=effects[id],b=buff?.data,rows=sourceEffectFields(buff),row=rows[0];
    if(rows.length===1&&b.timing===2&&b.chktiming===1&&!b.chktgt&&!buff.conditions&&!b.continues?.length&&
      b.rate===50&&row.type===4&&row.calc===10&&row.value===250&&!row.linkedId&&!row.conditions.length&&!row.tags.length)
      return {kind:'buff',targetSide:'ally',allowSelf:true,allowAffectSelf:true,effects:[],effectsFullyModeled:true,
        sharedCtRoll:{chance:b.rate},
        effectsPlan:[{op:'raise-ct',recipient:'affected',timing:'on-resolve',amount:row.value/10,sourceId:id}]};
  }
  const teachings=mapDevoutTeachings(record,d,effects,meta);
  if(teachings)return teachings;
  if(!meta.unsupported&&d.chang===1&&d.target===12&&d.eff_type===0&&d.timing===0&&d.type===1&&
    meta.cast==='pending'&&d.ct_lock===1&&d.range_l>0&&!d.eff_l&&!d.strength?.length&&!d.move&&!d.barrier&&
    !record.conditions&&!record.effectIds?.target?.length&&!record.effectIds?.self?.length&&
    /^Switches own location with target\.$/i.test(record.description??''))
    return {kind:'buff',targetSide:'any',allowSelf:false,swapPositions:true,followLockedUnits:true,effectsFullyModeled:false,
      unmodeledEffects:['Swapping while Immobilized'],
      effectsPlan:[{op:'swap-positions',recipient:'affected',timing:'on-resolve'}]};
  const directBraveryLoss=mapDirectBraveryLoss(record,d,effects,meta);
  if(directBraveryLoss)return directBraveryLoss;
  const directAilment=mapDirectEitherStatusBreak(record,d,effects,meta)??mapDirectLinkedAilment(record,d,effects,meta);
  if(directAilment)return directAilment;
  const directRevive=mapDirectRevive(record,d,effects,meta);
  if(directRevive)return directRevive;
  const allyApproach=meta.landingSupport?.targetOnly;
  if(allyApproach){
    const sourceId=record.effectIds?.target?.[0],buff=effects[sourceId],b=buff?.data;
    const fields=sourceEffectFields(buff),row=fields[0];
    if(record.effectIds?.target?.length!==1||record.effectIds?.self?.length||record.conditions||
      d.barrier||d.strength?.length||d.invtag?.length||d.selectable_target_num>1||
      fields.length!==1||!b||b.timing!==2||b.chktiming!==1||b.chktgt||buff.conditions||b.continues?.length||
      b.rate!=null&&b.rate!==100||row.type!==95||row.calc!==30||row.turns!==3||
      row.conditions.length||row.tags.length||row.linkedId)return null;
    const effect={status:'haste',probability:100,turns:row.turns};
    return {kind:'buff',targetSide:'ally',allowSelf:false,effects:[effect],effectsFullyModeled:true,
      effectsPlan:[{op:'apply-timed',effect,recipient:'affected',timing:'on-resolve',sourceId}]};
  }
  // Keep independently verified revival usable without inventing duration or
  // a dispel lane for Shell attached to that particular revival.
  if(meta.cast==='instant'&&meta.ap===0&&meta.tp>0&&d.target===0&&d.selfsel===1&&!d.range_l&&!d.eff_l&&
    !record.conditions&&!record.liveBalance?.confirmedEffects?.length&&!d.barrier&&!d.move&&!d.invtag?.length&&
    /once per battle.*bestows Shell while Reraise is in effect/i.test(record.description??'')){
    const ids=record.effectIds?.target??[],[strength]=d.strength??[];
    const [gate,linked]=(typeof mapStatusLinkedIndex==='undefined'?{}:mapStatusLinkedIndex)[strength?.exc]??[];
    if(ids.length===2&&!record.effectIds?.self?.length&&d.strength.length===1&&strength.type===100&&
      strength.formula===5&&strength.dst===21&&strength.calc===0&&strength.rate1===100&&gate===104&&
      linked?.length===1&&ids.includes(linked[0])){
      const sourceId=ids.find(id=>id!==linked[0]),parent=effects[sourceId],child=effects[linked[0]];
      const rows=sourceEffectFields(parent),shell=sourceEffectFields(child);
      const effect=rows.length===1&&!parent?.conditions?mapOrdinarySurvival(rows[0],parent.data,record.description,true):null;
      if(effect?.status==='reraise'&&!child?.conditions&&shell.length===1&&shell[0].type===106&&shell[0].calc===30&&
        !shell[0].turns&&!shell[0].linkedId&&!shell[0].conditions.length&&!shell[0].tags.length){
        return {kind:'buff',targetSide:'self',allowSelf:true,effects:[effect],
          effectsPlan:[{op:'apply-timed',recipient:'caster',effect,sourceId,sourceType:104,sourceCalc:11,
            sourceValue:rows[0].value,timing:'on-resolve'}],effectsFullyModeled:false,
          unmodeledEffects:['Shell linked to this Reraise: removal, replacement, and lethal-hit ordering']};
      }
    }
  }
  const sharedCharge=mapChargedHasteWard(record,d,effects,meta)??mapSharedChargedAllyBuff(record,d,effects,meta,links);
  if(sharedCharge)return sharedCharge;
  const paired=mapPairedAttackGrantSupport(record,d,effects,meta);
  if(paired)return paired;
  const landing=mapLandingCtBuff(record,d,effects,meta)??mapLandingDebuffRes(record,d,effects,meta);
  if(landing)return landing;
  const recovery=mapThresholdSelfSleepRecovery(record,d,effects,meta)??mapThresholdCompoundRecovery(record,d,effects,meta)??mapCompoundRecovery(record,d,effects,meta);
  if(recovery)return recovery;
  const plan=mapDirectEffectPlan(record,d,effects,meta,skills,links);
  if(plan)return meta.landingSupport?{...plan,allowSelf:true,allowAffectSelf:true}:plan;
  // The ordinary Courage fallback would otherwise shadow the independently
  // verified Snow reaction. Do not promote unverified Boost or Aura rows.
  if(record.id==='SK_F13L_SNOW_S_2'||['SK_LW_LAN_S_2_ELDE','SK_LW_EC_LAN_C_01B_ELDE'].includes(record.id)){
    const partial=mapDirectEffectPlan(record,d,effects,meta,skills,links,{allowPartial:true});
    if(record.id==='SK_F13L_SNOW_S_2'?partial?.effectsPlan?.some(step=>step.op==='grant-multi-hit-spikes')&&
      partial.effectsPlan.some(step=>step.effect?.status==='courage'):
      partial?.effectsPlan?.some(step=>step.op==='grant-multi-hit-recovery'&&step.ap===0))return partial;
  }
  if(d.target===10&&d.selfsel===1&&!d.range_l&&d.eff_l>0&&
    /raises Unit Attack Res & nullifies Remove All Buffs while under Courage/i.test(record.description??'')){
    const partial=mapDirectEffectPlan(record,d,effects,meta,skills,links,{allowPartial:true});
    if(partial?.effectsPlan?.some(step=>step.op==='apply-status-linked'&&step.gate==='courage'&&step.effect.key==='uar'&&step.recipient==='caster'))
      return partial;
  }
  const buffs=mapSlimeEmergencyHeal(record,d,effects,skills,meta)||mapFlowerBlessing(record,d,effects,meta)||mapHostileTpStats(record,d,effects,meta)||mapBattleStatBuff(record,d,effects,meta,skills,links);
  if(buffs){
    // Keep a separately verified caster trigger on an already executable
    // partial buff; the other missing effects must still be reported.
    const reviveGroups=['self','target'].map(side=>{
      const ids=record.effectIds?.[side]??[];
      const links=ids.flatMap(id=>{
        const buff=effects[id];
        return buff?.data?sourceEffectFields(buff).map(row=>
          mapAfterReraisePayload(row,buff.data,skills,effects,record.description)).filter(Boolean):[];
      });
      return {ids,links};
    });
    const reviveEffects=(buffs.effects??[]).map(effect=>{
      if(effect.status!=='reraise'||!effect.sourceId)return effect;
      const matching=reviveGroups.filter(group=>group.ids.includes(effect.sourceId));
      const payload=matching.length===1?mapRevivalPayloadFields(matching[0].links):null;
      if(!payload||
        buffs.effects.filter(row=>row.status==='reraise'&&matching[0].ids.includes(row.sourceId)).length!==1)return effect;
      return {...effect,...payload,
        ...(/once per battle/i.test(record.description??'')?{oncePerBattle:true}:{})};
    });
    if(reviveEffects.some(effect=>effect.afterReraiseCt!=null||effect.afterReraiseAp!=null||effect.afterReraiseTimed?.length))buffs.effects=reviveEffects;
    const triggerRefs=[...(record.effectIds?.self??[]),...(buffs.targetSide==='self'?record.effectIds?.target??[]:[])];
    const triggers=[...new Set(triggerRefs)].flatMap(id=>{
      const buff=effects[id];
      return sourceEffectFields(buff).flatMap(row=>{
        const step=mapPostEventStep(row,buff.data,skills,effects,record.description)??mapFollowUpStep(row,buff.data,skills,effects,record.description??'');
        return step&&!buffs.postEventPlan?.some(prior=>prior.sourceId===id&&prior.trigger?.key&&prior.trigger.key===step.trigger?.key)
          ?[{...step,recipient:'caster',sourceId:id,timing:'on-resolve'}]:[];
      });
    });
    return triggers.length?{...buffs,postEventPlan:[...(buffs.postEventPlan??[]),...triggers]}:buffs;
  }
  if(!meta.evocation&&!mapSequenceIndex.active[record.id]?.length)
    return mapDirectEffectPlan(record,d,effects,meta,skills,links,{allowPartial:true});
  return null;
}
// Linked sequence children have independent targeting. Do not borrow the
// parent's footprint, turn, or costs for them, and do not imply execution.
function mapSequenceForAction(id){
  const stages=mapSequenceIndex.active[id];
  if(!stages?.length)return null;
  return stages.map(row=>({kind:row.kind,
    name:/^(?:SK_|SKE_|BUFF_)/.test(row.name??'')?'Linked action':row.name||'Linked action',
    recipient:({0:'self',2:'ally',10:'ally',11:'enemy',12:'any'})[row.targeting.target]??null,
    targeting:mapBattleTargeting(row.targeting),quicken:row.isQuicken===true,...(row.id==='SK_LB_FF13_FANG_AD'?{reactionWindow:'first-step-only'}:{}),
    executable:stages.length===1&&Boolean(row.plan?.effects?.length||row.plan?.aim==='primary-impact-area'),...(row.plan?{plan:row.plan}:{})}));
}
function mapBattleFormationMoves(member,skills,effects,visionActions,damage,links,traceCoverage=false){
  const hold=new Set(damage.map(move=>move.id));
  const extras=[];
  for(const {record,d,name,source,isLimitBreak} of formationDamageActions(member,skills,visionActions)){
    const ordinaryMeta=mapBattleAbilityMeta(d,d.eff_type===4?'buff':null,record.description,record.id);
    const meta=source?.kind==='esper'?mapEvocationMeta(d,ordinaryMeta):ordinaryMeta;
    if(hold.has(record.id)){
      // Some non-damage commands already traveled through the damage-source
      // dispatcher because they carry an attack type. Only rescue generic
      // blockers whose separate KO or contact seal child is proven.
      const prior=damage.find(move=>move.id===record.id);
      if([null,'buff'].includes(prior?.battle?.kind)&&prior.battle.unsupported==='The simulator can’t yet apply all of this action’s effects.'&&
        !['equipment','esper'].includes(source?.kind)){
        const resourceStatus=mapIndependentCtStatBreak(record,d,effects,meta)??mapSelectedApLossAndConfusion(record,d,effects,meta)??mapSelectedIndependentAilments(record,d,effects,meta);
        if(resourceStatus&&mapIndependentSelection(d,{...meta,...resourceStatus},record.description)){
          extras.push({...prior, statuses:damageMoveStatuses({...record,data:d},effects),
            battle:{...meta,...resourceStatus,multiTargetVerified:true}});
          continue;
        }
        const partial=mapCenteredShellAndSurvival(record,d,effects,meta,links)??mapChargedLinkedElementReraise(record,d,effects,meta,skills)??mapChargedHasteWard(record,d,effects,meta)??mapSharedChargedAllyBuff(record,d,effects,meta,links)??mapCompleteLinkedSealImmunity(null,record,d,effects,meta)??
          mapPairedContactSupport(record,d,effects,meta,links)??
          mapRecoverKoSealSupport(null,record,d,effects,meta,skills)??
          mapRecoverGrantedSealSupport(null,record,d,effects,meta,links)??
          mapCompleteOperationSealAuras(null,record,d,effects,meta,skills,links);
        if(partial)extras.push({...prior,battle:{...meta,...mapCompleteSiblingSealImmunities(partial,record,d,effects,meta)}});
      }
      continue;
    }
    // Equipment changes which commands are available, not how they resolve.
    // Require a complete shared plan; do not enable partial-buff fallbacks,
    // explicit stacking or unverified equipment targeting.
    const equipment=source?.kind==='equipment';
    const equipmentBlocked=equipment&&(d.dupli>1?'This equipment ability stacks; its stacking rule is not yet modeled.':
      ![0,2,10].includes(d.target)?'This equipment ability’s targeting is not yet verified.':null);
    const support=equipment?(equipmentBlocked?null:mapSelfGaugeRecovery(record,d,effects,meta)??mapDirectEffectPlan(record,d,effects,meta,skills,links)):
      mapCompleteSiblingSealImmunities(mapCompleteLinkedSealImmunity(mapRecoverGrantedSealSupport(mapRecoverKoSealSupport(
        mapCompleteOperationSealAuras(mapBattleSupport(record,d,effects,meta,skills,links),record,d,effects,meta,skills,links),
        record,d,effects,meta,skills),record,d,effects,meta,links),record,d,effects,meta),record,d,effects,meta);
    const independent=Boolean(support&&source?.kind!=='esper'&&mapIndependentSelection(d,{...meta,...support},record.description));
    // Cure-style unit-lock recovery follows the selected living ally.
    // Preserve the established Twin Healing match; no inference for AoE,
    // support buffs, offensive magic, or other multi-select lock signatures.
    const plainUnitHeal=d.ct_lock===1&&d.eff_type===10&&[10,12].includes(d.target)&&d.selfsel===1&&
      d.range_s===1&&d.timing===0&&!d.line&&!d.pierce&&!d.move&&!d.selectable_target_num&&
      /^Recovers? (?:target|ally)['’]s HP \([A-Za-z]+\)\.?$/i.test(record.description??'');
    const followLockedUnits=support?.kind==='heal'&&meta.cast==='pending'&&d.ct_type===1&&d.range_l>0&&!d.eff_l&&
      (plainUnitHeal||(record.id==='SK_LW_KSHE_M_1'&&d.ct_lock===2&&independent));
    const statuses=record.id==='SK_LW_FINA_01_S_3'&&d.eff_type===5&&d.target===12&&d.selfsel!==1&&meta.cast==='instant'?
      damageMoveStatuses({...record,data:d},effects):[];
    const statusPreview=statuses.length===2&&statuses.some(row=>row.key==='cpa'&&row.rate===25&&row.turns===3)&&
      statuses.some(row=>row.key==='cpe'&&row.rate===10&&row.turns===1);
    if(statusPreview&&!support){
      extras.push({id:record.id,name,isLimitBreak,description:cleanReportText(record.description??''),
        targeting:mapBattleTargeting(d,record.id),statuses,battle:{...meta,kind:'status',targetSide:'any',previewOnly:true,
          unmodeledEffects:['combined status resolution and their effects on turns']}});
      continue;
    }
    // Unverified action structure still blocks payment. Known partial effects are disclosed before resolution.
    extras.push({id:record.id,name,isLimitBreak,description:support?.archiveDescription??(meta.landingSupport?.targetOnly?'Moves next to a selected ally and bestows Haste for 3 turns.':cleanReportText(record.description??'')),...(source?{source}:{}),targeting:mapBattleTargeting(d,record.id),...(support?.manualStatus?{statuses:damageMoveStatuses({...record,data:{...d,strength:(d.strength??[]).filter(row=>!mapStatusLinkedPlan(d,effects,record).consumed.has(row)&&
      !(row.dst===21&&row.exc&&row.exc===support.ailmentConditionOnlyExc))}},effects).filter(row=>(support.manualAilments??[support.manualStatus]).some(a=>row.name===a.name))}:{}),battle:{...meta,
      ...(support||{unsupported:meta.unsupported||equipmentBlocked||'The simulator can’t yet apply all of this action’s effects.'}),
      ...(independent?{multiTargetVerified:true}:{}),...(followLockedUnits?{followLockedUnits:true}:{})}});
  }
  const byId=new Map([...damage,...extras].map(move=>{
    let b=move.battle;
    if(b.typedAttackRemovals?.some(step=>step.effect==='multi-hit-reaction')){
      // The only currently represented type-558 grant is Forel's paired
      // HP/AP recovery. A category removal cannot attest to other grants.
      b={...b,effectsFullyModeled:false,unmodeledEffects:[...new Set([...(b.unmodeledEffects??[]),
        'Removing other kinds of multi-hit reactions'])]};
      move={...move,battle:b};
    }
    const sequence=mapSequenceForAction(move.id);
    if(!sequence?.length)return [move.id,move];
    const wholeSequence=sequence.every(step=>step.executable&&!step.plan?.unmodeled?.length);
    const source=skills[move.id],dispatch=source?.data?.strength;
    const proof=mapSequenceIndex.active[move.id]?.[0]?.serialOnlyPrimaryRef;
    const simpleSerialPrimary=Boolean(proof&&b.kind==='damage'&&b.cast==='instant'&&!b.unsupported&&!move.hasEffects&&
      !b.unmodeledEffects?.length&&b.effectsFullyModeled!==false&&!move.conditional&&!source?.conditions&&!source?.liveBalance&&
      !move.statuses?.length&&!move.removals?.length&&!move.seals?.length&&move.hits===1&&move.formulaKnown===true&&
      dispatch?.length===1&&dispatch[0].type===103&&dispatch[0].exc===proof&&Object.keys(dispatch[0]).length===2);
    const wholePrimary=b.effectsFullyModeled===true||simpleSerialPrimary;
    const dispatchRef=mapSequenceIndex.active[move.id]?.[0]?.verifiedSerialDispatchRef;
    const verifiedDispatch=sequence.every(step=>step.executable)&&dispatchRef&&dispatch?.some(row=>row.type===103&&row.exc===dispatchRef&&Object.keys(row).length===2);
    const battle={...move.battle,sequence,...(verifiedDispatch?{verifiedSerialDispatch:dispatchRef}:{}),
      effectsFullyModeled:wholeSequence&&wholePrimary,
      unmodeledEffects:[...new Set([...(move.battle?.unmodeledEffects??[]),
        ...(!wholeSequence?['linked Sequence actions']:!wholePrimary?['other effects on the primary action']:[]),
        ...sequence.flatMap(step=>step.plan?.unmodeled??[])])]};
    return [move.id,{...move,battle}];
  }));
  return [...formationDamageActions(member,skills,visionActions)].flatMap(({record})=>{
    const move=byId.get(record.id);
    if(!move)return [];
    if(traceCoverage==='components')return [{...move,components:mapEffectCoverage(move,record,skills,effects,links)}];
    if(traceCoverage==='gaps'&&(move.battle?.unsupported||move.battle?.effectsFullyModeled!==true&&(move.hasEffects||move.battle?.unmodeledEffects?.length))){
      const missing=mapEffectCoverage(move,record,skills,effects,links).filter(row=>row.coverage!=='modeled'&&row.effect!=='Primary blocker');
      if(missing.length)return [{...move,components:missing}];
    }
    return [move];
  });
}
