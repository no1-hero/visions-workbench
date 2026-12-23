// A provenance-bearing known subtotal, not a full client simulator.
const permanentCore={1:'hp',2:'mp',3:'ap',21:'atk',22:'def',23:'mag',24:'mnd',25:'dex',26:'spd',27:'luk',
  28:'mov',29:'jmp',155:'hit',156:'avd',157:'crit-dmg',158:'crt',159:'crta',312:'dmax'};
// Permanent numeric rows from the in-game Stats Details sheet. The second
// field is the accepted game calculation code, not a generic percent rule.
const permanentCombat={
  347:['healing-power',1,'Healing Power'],
  366:['crit-dmg-res',1,'Critical Dmg Res'],
  314:['def-pen',1,'DEF Piercing Rate'],319:['spr-pen',1,'SPR Piercing Rate'],
  321:['slash-pen',1,'Slash Attack Res Piercing Rate'],323:['pierce-pen',1,'Pierce Attack Res Piercing Rate'],
  325:['strike-pen',1,'Strike Attack Res Piercing Rate'],327:['missile-pen',1,'Missile Attack Res Piercing Rate'],
  329:['magic-pen',1,'Magic Attack Res Piercing Rate'],368:['unit-pen',1,'Unit Attack Res Piercing Rate'],
  369:['area-pen',1,'Area Attack Res Piercing Rate'],372:['physical-dr-pen',1,physicalDmgReductionLabel+' Piercing Rate'],
  373:['magic-dr-pen',1,'Magic Dmg Reduction Piercing Rate'],
  527:['physical-dr',30,physicalDmgReductionLabel],528:['magic-dr',30,'Magic Dmg Reduction']
};
const permanentMateriaPiercing={
  DEFENSE_PENETRATION:314,SPIRIT_PENETRATION:319,RES_SLASH_ATK_PENETRATION:321,RES_PIERCE_ATK_PENETRATION:323,
  RES_STRIKE_ATK_PENETRATION:325,RES_MISSILE_ATK_PENETRATION:327,RES_MAGIC_ATK_PENETRATION:329
};
const permanentCombatLabels=Object.fromEntries(Object.values(permanentCombat).map(([key,,label])=>[key,label]));
const partyPenetrationLabels=new Map(Object.entries(permanentCombatLabels).filter(([key])=>key.endsWith('-pen')).map(([key,label])=>[label,key]));
const permanentCombatKey=(type,calc)=>permanentCombat[type]?.[1]===calc?permanentCombat[type][0]:null;
const permanentAilments={
  84:['cpo','Poison','POISON_RES'],85:['cbl','Blind','BLIND_RES'],86:['csl','Sleep','SLEEP_RES'],
  87:['cmu','Silence','SILENCE_RES'],88:['cpa','Paralysis','PARALYZE_RES'],89:['ccf','Confusion','CONFUSION_RES'],
  90:['cch','Charm','CHARM_RES'],91:['cpe','Petrify','PETRIFY_RES'],92:['cfr','Toad','TOAD_RES'],
  96:['csw','Slow','SLOW_RES'],97:['cst','Stop','STOP_RES'],98:['stn','Stun','STUN_RES'],
  99:['cdm','Immobilize','IMMOBILIZE_RES'],100:['cda','Disable','DISABLE_RES'],101:['cbe','Berserk','BERSERK_RES'],
  102:['cdo','Doom','DOOM_RES'],502:['frz','Frostbite','FROSTBITE_RES'],549:['cur','Curse','CURSE_RES']
};
const permanentResistanceFields={42:'efi',43:'eic',44:'ewi',45:'eea',46:'eth',47:'ewa',48:'esh',49:'eda',
  61:'asl',62:'api',63:'abl',64:'ash',65:'ama'};
const permanentElementalResistanceKeys=Object.values(permanentResistanceFields).slice(0,8);
const permanentAttackModifiers={
  ...Object.fromEntries(Array.from({length:8},(_,i)=>[42+i,['atk-elem-'+(i+1),elements[i]+' Attack']])),
  ...Object.fromEntries(['Slash','Pierce','Strike','Missile','Magic'].map((name,i)=>[61+i,['atk-type-'+(i+1),name+' Attack']]))
};
const permanentCriticalDamageCap=100; // Workshop default; not verified against the running game.
const effectiveCriticalDamage=raw=>Math.min(permanentCriticalDamageCap,raw);
const permanentSheetExtraLabels={'crit-dmg':'Critical Damage',cost:'Cost','debuff-weakening':'Debuff Reduction Rate','reaction-block':'Reaction Block Rate',
  'physical-taken-up':'Phys Dmg Taken Up','magic-taken-up':'Magic Dmg Taken Up',
  ...Object.fromEntries(Object.values(permanentAttackModifiers))};
const permanentMateriaCore={HP:'hp',TP:'mp',AP:'ap',ATK:'atk',DEF:'def',MAG:'mag',SPR:'mnd',DEX:'dex',AGI:'spd',
  LUCK:'luk',ACCURACY:'hit',EVADE:'avd',CRITIC_DAMAGE:'crit-dmg',CRITIC_RATE:'crt',CRITIC_EVADE:'crta',MAX_DAMAGE:'dmax'};
const permanentAilmentLabels={
  ...Object.fromEntries(Object.values(permanentAilments).map(([key,label])=>[key,label+' Res'])),
  frz:'Frostbite Res',insta:'Instant Death Res'
};
const permanentResLabels={uar:'Unit Attack Res',aar:'Area Attack Res',efi:'Fire Res',eic:'Ice Res',ewi:'Wind Res',eea:'Earth Res',eth:'Lightning Res',ewa:'Water Res',esh:'Light Res',eda:'Dark Res',asl:'Slash Res',api:'Pierce Res',abl:'Strike Res',ash:'Missile Res',ama:'Magic Res'};
// Exact shared effect lanes. Raw equipment stats and stone set bonuses are
// separate from equipment bestoweds and individual stone passives.
function materiaBestowedKey(type,calc){
  const core={HP:1,TP:2,ATK:21,MAG:23,DEX:25,LUCK:27,ACCURACY:155,EVADE:156,
    CRITIC_DAMAGE:157,CRITIC_RATE:158,CRITIC_EVADE:159,ATTACK_ACTIVATION_TIME:183,
    ACQUIRED_AP:190,RES_ALL_ELEMENTS_DEBUFF_RES:278,MAX_DAMAGE:312,HEAL_POWER:347,INCREASE_REACTION_BLOCK_CHANCE:350,
    ...permanentMateriaPiercing};
  const attributes=['FIRE','ICE','WIND','EARTH','LIGHTNING','WATER','LIGHT','DARK'];
  const attacks=['SLASH','PIERCE','STRIKE','MISSILE','MAGIC'];
  const named=type.match(/^(.+)_(ATK|RES)$/);
  const attribute=named?attributes.indexOf(named[1]):-1,attack=named?attacks.indexOf(named[1]):-1;
  const attributeId=attribute>=0?42+attribute:attack>=0?61+attack:null;
  if(named&&attributeId&&calc==='resistance')return attributeId+'|3';
  if(named&&attributeId&&calc==='fixe'&&named[2]==='ATK')return attributeId+'|1';
  if(calc==='resistance'){
    const condition=Object.keys(permanentAilments).find(id=>permanentAilments[id][2]===type);
    if(condition)return condition+'|res';
    if(type==='FROSTBITE_RES')return '502|3';
    return null;
  }
  const code=core[type];
  if(!code)return null;
  if(type==='ACQUIRED_AP')return code+'|percent';
  return code+'|'+(calc==='percent'?2:calc==='fixe'?1:'unknown');
}
function resolveEquipmentBestowedOverlap(effectWinners,trust,gear){
  if(!trust?.perks?.some(perk=>perk.counted))return {effective:effectWinners,trust};
  const eligible=new Set(gear.map(row=>row.source));
  const keyFor=row=>row.type+'|'+(permanentAilments[row.type]&&row.calc===3?'res':
    row.type===190&&[1,2,30].includes(row.calc)?'percent':row.calc);
  const winning=new Map();
  for(const row of effectWinners){
    if(row.layer!=='Equipment bestowed'||row.conditional||!eligible.has(row.gearSource??row.source)||!Number.isFinite(row.value)||!row.value)continue;
    const key=keyFor(row)+'|'+Math.sign(row.value),prior=winning.get(key);
    if(!prior||Math.abs(prior.value)<Math.abs(row.value))winning.set(key,row);
  }
  // Hero's live observation: the sword's +10 All Elemental Res must not
  // add to an individual elemental resistance Truststone perk. Keep this
  // narrow: no cross-layer or all-element ring stacking assumptions here.
  const seaDeityRes=winning.get('50|3|1');
  const matchingSword=seaDeityRes?.buff==='BUFF_LW_SWO_045_6_2'?seaDeityRes:null;
  const replaced=new Set();
  const perks=trust.perks.map(perk=>{
    if(!perk.counted)return perk;
    const key=materiaBestowedKey(perk.type,perk.calc);
    const row=key&&winning.get(key+'|'+Math.sign(perk.value));
    if(matchingSword&&perk.value>0&&/^(?:4[2-9])\|3$/.test(key??'')&&matchingSword.value>=perk.value&&
      (!row||matchingSword.value>=row.value)){
      return {...perk,counted:false,note:matchingSword.source+' · All Elemental Res counts instead'};
    }
    if(!row)return perk;
    if(Math.abs(row.value)>=Math.abs(perk.value))return {...perk,counted:false,note:row.source+' counts instead'};
    // If two archive calculation codes map to the same lane, suppress
    // both rather than letting the lower candidate survive a stronger perk.
    for(const effect of effectWinners)if(effect.layer==='Equipment bestowed'&&!effect.conditional&&keyFor(effect)===key&&Math.sign(effect.value)===Math.sign(perk.value)){
      effect.note='Duplicate · Truststone '+perk.slot+' counts';
      replaced.add(effect);
    }
    return perk;
  });
  return {effective:effectWinners.filter(row=>!replaced.has(row)),trust:{...trust,perks}};
}
// The client rounds scaled raw Esper stats upward; a rank-9 Madeen matches all six
// unmodified stats in the reference capture. Its selected board is a separate layer.
function resonanceStat(value,rank){
  return Number.isFinite(value) ? roundStatUp(value*rank,10) : undefined;
}
// Keep the server keys for share links; display the names from the Guild Statues screen.
const accountStatues={SNAKE:'Serpent Stone Statue',COW:'Bull Stone Statue',GIRAFFE:'Kirin Stone Statue',LION:'Lion Stone Statue',HUNT:'Knight Stone Statue'};
function partyAccountSettings(params){
  const all=params.get('account-mastery60')==='1',legacy=!all&&params.get('account-light60')==='1';
  return '<section class="party-account-settings"><h3>Account bonuses</h3><p>Use the bonuses shown in game. Focus a statue and press 0–9, or type 10. 0 turns it off.</p>'+
    '<label class="party-vision-mastery account-mastery-toggle"><input name="account-mastery60" type="checkbox" value="1"'+(all?' checked':'')+'><span>All Elemental Masteries Lv. 60</span></label>'+
    (legacy?'<input name="account-light60" value="1" type="hidden"><small data-legacy-light-mastery>Imported setting: Light Lv. 60 only.</small>':'')+
    '<div class="party-settings-fields party-statue-fields" aria-label="Guild statues">'+Object.entries(accountStatues).map(([key,name])=>{
      const field='statue-'+key.toLowerCase(),current=Number(params.get(field));
      return '<label><span>'+e(name)+'</span><select data-statue-level aria-label="'+e(name)+'" name="'+field+'">'+Array.from({length:11},(_,i)=>
        '<option value="'+(i||'')+'"'+(current===i?' selected':'')+'>'+(i?'Lv. '+i:'Unknown / off')+'</option>').join('')+'</select></label>';
    }).join('')+'</div></section>';
}
function appliedAccountSources(member){
  const rows=[];
  for(const [key,name] of Object.entries(accountStatues)){
    const level=member.params.get('statue-'+key.toLowerCase());
    const buff=level&&Object.hasOwn(accountStatData.statues[key],level)?accountStatData.statues[key][level]:null;
    if(buff)rows.push([buff,'Guild statue · '+name+' Lv. '+level]);
  }
  const all=member.params.get('account-mastery60')==='1',legacy=member.params.get('account-light60')==='1';
  for(const element of new Set(member.items.unit.elementIds||[])){
    if(!all&&!(legacy&&element===7))continue;
    for(const buff of accountStatData.mastery60[element]||[])rows.push([buff,elements[element-1]+' Elemental Mastery · Lv. 60']);
  }
  return rows;
}
function partyPermanentProjection(member,group,effectWinners,skills,effects,visionMastery,commander,subStatus=[],party=[member],mode=4){
  const unit=member.items.unit;
  const stats=new Map(),nullifiers=new Map(),modifiers=[],unresolved=[],percentageWinners=new Map(),guildPercentages=new Map(),estimatedKeys=new Set(),gearOverlapByKey={},statExcluded={};
  const known=(key,value,source)=>{
    if(!key||!Number.isFinite(value))return;
    const list=stats.get(key)||[];
    list.push({source,value});
    stats.set(key,list);
  };
  const modifier=(name,amount,source)=>{
    if(name&&amount!==''&&!modifiers.some(row=>row.name===name&&row.amount===amount&&row.source===source))
      modifiers.push({name,amount,source});
  };
  const job=permanentJobBaseline(unit,member.raw.unit);
  // Add each independent permanent layer once. Archive aggregate rows
  // (such as a max board) are already combined before entering this function.
  // Keep exact existing reconciliations separate from these estimates.
  const estimatePercent=(key,value,source)=>{
    if(!permanentJobStatKeys.includes(key)||!Number.isFinite(job.baseline?.[key])||!Number.isFinite(value)||value<=0)return false;
    if(source.startsWith('Guild statue · ')){
      const rows=guildPercentages.get(key)||new Map();
      rows.set(source,(rows.get(source)||0)+value);
      guildPercentages.set(key,rows);
      return true;
    }
    const layer=/^Light Elemental Mastery · | Elemental Mastery · /.test(source)?'Elemental Mastery':
      /^Truststone perk · /.test(source)?'Truststone perks':
      /^Master Ability · /.test(source)?'Master Ability':
      /^Unit ability board · /.test(source)?'Unit ability board':
      /^EX job board · /.test(source)?'EX job board':
      /^Equipment bestowed · /.test(source)?'Equipment bestowed':
      /^Equipped support · /.test(source)?'Equipped support':
      source;
    const id=key+'|'+layer,previous=percentageWinners.get(id);
    if(!previous||value>previous.value)percentageWinners.set(id,{key,value,source});
    if(previous){
      const loser=value>previous.value?previous:{value,source};
      (statExcluded[key]??=[]).push({value:loser.value,source:loser.source,unit:'%',winnerId:id,layer});
    }
    return true;
  };
  const base=member.raw.unit||{};
  const keys=[...new Set([...teamStatKeys,'brv','fai','range','dmax',...Object.keys(permanentAilmentLabels),...Object.keys(permanentResLabels),...Object.keys(permanentCombatLabels),...Object.keys(permanentSheetExtraLabels)])];
  for(const key of keys){
    known(key,base[key],'Unit record');
    const mobility=unit.formationTestJobMobility?.[key];
    if(mobility&&Number.isSafeInteger(mobility.before)&&Number.isSafeInteger(mobility.after))
      known(key,mobility.after-mobility.before,'TEST main job mobility projection');
    if(job.delta[key])known(key,job.delta[key],unit.formationTestJobGrowth?.[key]?'TEST max job rank projection':'Max job rank projection');
    if(job.playtestDelta?.[key])known(key,job.playtestDelta[key],workshopBasicPlaytestSource);
  }
  if(!Number.isFinite(base['crit-dmg']))known('crit-dmg',25,'Base critical hit bonus');
  if(!Number.isFinite(base.insta))known('insta',base.cdh,'Unit record');
  known('range',permanentUnitBoard.basicAttackRange[unit.id],'Basic attack record');
  known('cost',unit.cost,'Unit record');
  if(!job.baseline)unresolved.push({name:'Job stats',reason:job.reason});
  for(const [key,value] of Object.entries(member.reincarnation?.values||{}))
    known(key,value,member.reincarnation.mode==='max'?'Reincarnation · archive max':'Reincarnation · entered bonuses');
  const unitBoard=job.baseline?permanentUnitBoard.units[unit.id]:null;
  for(const [type,calc,value] of unitBoard?.effects||[]){
    const key=permanentCore[type];
    if(calc===1)known(key,value,'Unit ability board · max job');
    if(calc===2&&!estimatePercent(key,value,'Unit ability board · max job'))modifier(spellEffectName(type,calc),signedAmount(value)+'%','Unit ability board · max job');
  }
  for(const [type,calc,value] of unitBoard?.exEffects||[]){
    const key=permanentCore[type],source='EX job board · max nodes';
    if(calc===1)known(key,value,source);
    if(calc===2&&!estimatePercent(key,value,source))modifier(spellEffectName(type,calc),signedAmount(value)+'%',source);
  }
  if(!unitBoard||unitBoard.excluded)unresolved.push({name:'Unit ability board',reason:unitBoard?'Conditional and non-core bonuses are not included.':'No verified max-job board could be matched for this unit.'});
  if(member.params.get('account-mastery60')!=='1'&&(member.params.get('account-light60')!=='1'||!unit.elementIds?.includes(7)))
    unresolved.push({name:'Account Elemental Mastery',reason:'No Lv. 60 elemental mastery profile is selected for this unit.'});
  if(Object.keys(accountStatues).some(key=>!member.params.get('statue-'+key.toLowerCase())))unresolved.push({name:'Guild statues',reason:'Only selected statue levels are applied. In-battle Affinity is excluded.'});
  if(!member.reincarnation?.mode&&Object.keys(member.reincarnation?.cap||{}).length)
    unresolved.push({name:'Reincarnation',reason:'No reincarnation bonuses are selected for this build.'});
  const presentGear=new Set();
  const gear=group.gear.filter(row=>{
    if(!row.id)return true;
    if(presentGear.has(row.id)||(row.field==='gear3'?!row.trust:row.trust))return false;
    presentGear.add(row.id);
    return true;
  });
  const excludedGear=new Set(group.gear.filter(row=>!gear.includes(row)).map(row=>row.field));
  const untyped=gear.filter(row=>equipmentTypeOptions(member.items[row.field]).length>1&&!member.selectedTypes?.[row.field]&&
    !member.observedKeys?.[row.field]?.length);
  if(untyped.length)unresolved.push({name:'Equipment type not set',reason:
    untyped.map(row=>row.source).join(', ')+': archive maxima may combine stats from different types. Select the type you use in game.'});
  if(excludedGear.size)unresolved.push({name:'Gear selection',reason:'Repeated gear or gear in the wrong slot was not counted.'});
  const resonance=member.esperResonance??10;
  for(const key of keys){
    const sources=gear.flatMap(row=>Number.isFinite(row.stats[key])?[{name:row.source,value:row.stats[key]}]:[]);
    const values=sources.map(row=>row.value);
    if(values.length){
      const observedTmr=member.observedKeys?.gear3?.includes(key);
      const stoneRaw=!observedTmr&&gear.some(row=>row.field==='gear3'&&row.trust)?member.trust?.stats?.[key]||0:0;
      const total=dossierGearTotal(values,key);
      const weights=dossierGearWeights[key]||[100,50,30];
      const entries=[1,-1].flatMap(sign=>sources.filter(row=>Math.sign(row.value)===sign)
        .sort((a,b)=>Math.abs(b.value)-Math.abs(a.value)).map((row,i)=>({...row,weight:weights[i],
          weighted:sign*Math.max(100,Math.abs(row.value)*weights[i])/100})));
      if(entries.length)gearOverlapByKey[key]={entries,total,rounding:key==='crta'||key==='def'?'Rounds down':'Rounds up'};
      if(stoneRaw){
        // Split the contribution without changing how the in-game TMR slot
        // participates in equipment overlap. Raw stones join the TMR once.
        const baseValues=gear.map(row=>Number.isFinite(row.stats[key])?
          row.stats[key]-(row.field==='gear3'?stoneRaw:0):undefined).filter(Number.isFinite);
        const gearWithoutStones=dossierGearTotal(baseValues,key);
        known(key,gearWithoutStones,'Equipment overlap');
        known(key,total-gearWithoutStones,'Truststone raw '+(statLabels[key]||key)+' · in TMR');
      }else{
        const observed=gear.some(row=>member.observedKeys?.[row.field]?.includes(key));
        known(key,total,'Equipment overlap'+(observedTmr&&member.trust?.stoneIds?.some(Boolean)?' · entered TMR includes stones':observed?' · uses entered rolls':''));
      }
    }
    known(key,resonanceStat(member.items.esper?.variants?.[member.esperStage-1]?.stats?.[key],resonance),'Esper · resonance '+resonance);
    known(key,member.raw.card1?.[key],'Main Vision Card');
  }
  if(elderOnCard(member.items.card1,member.params))unresolved.push({name:'Main card Elder stats',reason:'The archive marks eligible main cards but does not provide their Elder flat stat increases.'});
  const sub=member.raw.card2;
  if(member.items.card2){
    const elderStag=member.elder&&member.items.card2.id==='VC_LW_JEDN_01'&&
      sub?.hp===362&&sub?.mag===186&&sub?.dex===46&&sub?.spd===3&&sub?.luk===17;
    if(elderStag){
      const source='Sub Vision Card · verified Elder Stag';
      for(const [key,kind] of [['hp',0],['mag',4],['dex',0],['luk',0]]){
        const ratio=subStatus.find(row=>row.kind===kind)?.ex_ratios?.at(-1);
        if(Number.isFinite(ratio))known(key,Math.trunc(sub[key]*ratio/1000),source);
      }
      // Exact observed value for this card and tier; no global AGI ratio inferred.
      known('spd',1,source);
    }else if(member.elder){
      unresolved.push({name:'Sub card raw stats',reason:'The Elder increase to this card’s own stats is not in the archive.'});
    }else{
      // The standard slot has 50% HP/TP/AP and 30% ATK/MAG classes.
      // Siesta isolates HP/MAG and the standard card class ratios are
      // corroborated by the original Japanese sub-slot stat tests.
      const siesta=member.items.card2.id==='VC_LW_AMNR_01'&&sub?.hp===412&&sub?.mag===128&&sub?.def===3;
      const standardStag=member.items.card2.id==='VC_LW_JEDN_01'&&sub?.hp===362&&sub?.mag===186;
      const source=siesta?'Sub Vision Card · verified Siesta':standardStag?'Sub Vision Card · standard slot ratio':'Sub Vision Card · estimated standard slot ratio';
      const applied=new Set();
      for(const [key,kind] of [['hp',0],['mp',1],['ap',1],['atk',4],['mag',4]]){
        const ratio=subStatus.find(row=>row.kind===kind)?.ratios?.at(-1);
        if(!Number.isFinite(ratio)||!Number.isFinite(sub?.[key]))continue;
        const existing=key==='hp'||key==='mag';
        const floor=!existing||siesta||standardStag;
        const value=floor?Math.trunc(sub[key]*ratio/1000):roundStatUp(sub[key]*ratio,1000);
        known(key,value,source);
        if(!siesta&&!standardStag&&sub[key]*ratio%1000)estimatedKeys.add(key);
        applied.add(key);
      }
      if(siesta){known('def',1,source);applied.add('def');}
      if(Object.entries(sub||{}).some(([key,value])=>value&&!applied.has(key)))
        unresolved.push({name:'Sub card raw stats',reason:'Applied standard HP, TP, AP, ATK and MAG ratios. Other raw stats need a matched game capture.'});
    }
  }
  if(member.trust?.stoneIds?.some(Boolean))unresolved.push({name:'Truststone raw rolls',reason:'Stone stats use the archive’s maximum rolls. Your individual stones may roll lower.'});
  if(member.nodeText&&!member.boardReport?.valid)unresolved.push({name:'Esper board',reason:'This board selection is invalid and its bonuses were not counted.'});
  if(member.boardReport?.valid&&member.boardReport.unresolved.length)unresolved.push({name:'Linked board nodes',reason:'Linked or unmapped board effects are not included.'});
  const nullify=(type,source)=>{
    const key=permanentAilments[type]?.[0];
    if(!key)return;
    const recorded=nullifiers.get(key)||new Set();
    recorded.add(source);
    nullifiers.set(key,recorded);
  };
  const damageOffense=(type,calc,value,source,tags=[])=>{
    const name=dossierOffense(type,calc,tags)?.[1];
    if(!name||!Number.isFinite(value)||!value)return false;
    modifier(name,dossierOtherValue(type,calc,value),source);return true;
  };
  const addMapped=(type,calc,value,source)=>{
    if(calc===40&&permanentAilments[type]){nullify(type,source);return;}

    if(!Number.isFinite(value)||!value)return;
    if(calc===1&&permanentAilments[type]){
      // Native calc 1 is ailment activation chance, not resistance.
      modifier(permanentAilments[type][1]+' Activation Rate',signedAmount(value),source);return;
    }
    if(permanentAilments[type]&&calc===3){
      known(permanentAilments[type][0],value,source);return;
    }
    if(type===50&&calc===3){
      for(const key of permanentElementalResistanceKeys)known(key,value,source);
      return;
    }
    if(permanentResistanceFields[type]&&calc===3){
      known(permanentResistanceFields[type],value,source);return;
    }
    if(calc===1&&type===50){
      for(let i=1;i<=8;i++)known('atk-elem-'+i,value,source);
      return;
    }
    if(calc===1&&permanentAttackModifiers[type]){
      known(permanentAttackModifiers[type][0],value,source);return;
    }
    if(calc===1&&type===363){known('debuff-weakening',value,source);return;}
    if(calc===1&&type===350){known('reaction-block',value,source);return;}
    if(calc===1&&[191,200,202].includes(type)){
      modifier({191:'Evocation Gauge Boost',200:'Debuff Resistance',202:'ATK Debuff Res'}[type],signedAmount(value),source);return;
    }
    if((type===310||type===311)&&calc===1){known(type===310?'uar':'aar',value,source);return;}
    if(permanentCore[type]&&calc===1){known(permanentCore[type],value,source);return;}
    const combatKey=permanentCombatKey(type,calc);
    if(combatKey){known(combatKey,value,source);return;}
    if(calc===2&&source!=='Esper Board'&&estimatePercent(permanentCore[type],value,source))return;
    if(calc===1&&type>=331&&type<=345&&type%2===1){
      modifier(['Fire','Ice','Wind','Earth','Lightning','Water','Light','Dark'][(type-331)/2]+' Res Piercing Rate',signedAmount(value),source);return;
    }
    const name=spellEffectName(type,calc);
    if(name)modifier(name,signedAmount(value)+(calc===2||spellPercent.has(type)?'%':''),source);
  };
  for(const [buff,source] of appliedAccountSources(member)){
    for(const row of sourceEffectFields({data:buff})){
      if(row.linkedId||row.turns||row.timing)continue;
      // Light rank 60 is an explicit player-confirmed package; its MRE
      // activation code is the profile itself. Do not extend this to other buffs.
      if(row.type===120&&row.tags.length===1&&row.tags[0]===101)modifier('Man Eater',signedAmount(row.value),source);
      else if(row.type===191)modifier('Evocation Gauge Boost',signedAmount(row.value),source);
      else if(!row.tags.length)addMapped(row.type,row.calc,row.value,source);
      else damageOffense(row.type,row.calc,row.value,source,row.tags);
    }
  }
  for(const row of visionMastery?.entries||[]){
    if(row.conditional||!Number.isFinite(row.value))continue;
    const source='Vision Mastery · '+(teamName(member.masteryCards?.[row.card])||'Holo Vision Card');
    if(row.tags.length)damageOffense(row.type,row.calc,row.value,source,row.tags);else addMapped(row.type,row.calc,row.value,source);
  }
  // Commander effects are additive across sources, not a competing VC or gear winner.
  for(const row of commander?.entries||[]){
    if(!row.applies||row.conditional||!Number.isFinite(row.value))continue;
    const source='Commander · '+commander.name;
    if(row.stat)known(row.stat,row.value,source);
    else if(row.modeled)addMapped(row.type,row.calc,row.value,source);
    else if(row.name!=='Untranslated effect')modifier(row.name,signedAmount(row.value),source);
  }
  const countedGearNames=new Set(gear.map(row=>row.source));
  // Immunity is a flag, not 100 resistance. Require a direct eligible
  // bestowed effect whose archive record has no duration, trigger or link.
  for(const row of group.rows){
    if(row.calc!==40||row.conditional||row.bestowedEligibility!=='eligible'||!countedGearNames.has(row.gearSource))continue;
    const buff=effects[row.buff];
    if(!buff?.data||buff.data.continues?.length||buff.data.turn>0)continue;
    if(sourceEffectFields(buff).some(item=>item.type===row.type&&item.calc===40&&!item.linkedId&&!item.turns&&!item.timing&&!item.conditions.length&&!item.tags.length))
      nullify(row.type,'Equipment bestowed · '+row.source);
  }
  const conditional=group.rows.filter(row=>row.conditionText&&countedGearNames.has(row.gearSource)).map(row=>({
    name:permanentCombatLabels[permanentCombatKey(row.type,row.calc)],value:row.value,condition:row.conditionText,source:row.source
  }));
  // Captured 18% + 7.5% party-card AGI yields +15 on Basic 59, +14
  // on Basic 56, and +14 on Elsirelle's Basic 53. Round once to nearest.
  // Attribute the rounding remainder to
  // the sub slot so source rows still add to the displayed party bonus.
  const agiPartyWinners=effectWinners.filter(row=>['Main VC','Sub VC'].includes(row.layer)&&row.type===26&&row.calc===2);
  if(Number.isFinite(job.baseline?.spd)&&agiPartyWinners.length){
    let percent=0,previous=0;
    for(const layer of ['Main VC','Sub VC'])for(const row of agiPartyWinners.filter(row=>row.layer===layer)){
      percent+=row.value;
      const total=Math.round(job.baseline.spd*percent/100);
      known('spd',total-previous,row.layer+' · '+row.source+' · '+row.value+'% of Basic, rounded with other slot');
      previous=total;
    }
  }
  for(const row of effectWinners){
    if(agiPartyWinners.includes(row)&&Number.isFinite(job.baseline?.spd))continue;
    if(row.layer==='Equipment bestowed'&&!countedGearNames.has(row.gearSource??row.source))continue;
    const source=row.layer+' · '+row.source;
    // Removing the main card isolated 162 raw + round(463 × .30) = 301 MAG.
    // Use the observed basis for this layer only, not sub or party card percentages.
    if(row.layer==='Main VC bestowed'&&row.type===23&&row.calc===2&&Number.isFinite(job.baseline?.mag))
      known('mag',Math.round(job.baseline.mag*row.value/100),source+' · % of Basic');
    // The two captures differ by 64 in the combined gear column:
    // +36 raw sub-card MAG and +28 from Stag's personal +6%.
    else if(row.layer==='Sub VC bestowed'&&member.elder&&member.items.card2?.id==='VC_LW_JEDN_01'&&row.type===23&&row.calc===2&&row.value===6&&Number.isFinite(job.baseline?.mag))
      known('mag',Math.round(job.baseline.mag*row.value/100),source+' · % of Basic');
    // Captured Elder Stag: 30% MAG and 27% HP are +138 and +1236
    // on displayed Basic 463 and 4579, excluding Unit and EX nodes.
    else if(row.layer==='Sub VC'&&[1,23].includes(row.type)&&row.calc===2&&Number.isFinite(job.baseline?.[permanentCore[row.type]])){
      const key=permanentCore[row.type];
      known(key,Math.floor(job.baseline[key]*row.value/100),source+' · % of Basic');
    }
    else if(!row.tags?.length||!damageOffense(row.type,row.calc,row.value,source,row.tags))addMapped(row.type,row.calc,row.value,source);
  }
  for(const row of member.boardReport?.valid?member.boardReport.totals:[]){
    const key=permanentCore[row.type];
    // Madeen pins the board basis: floor(463 Basic MAG × 20%) = 92.
    // Project the other archive-backed core percentages on the same basis,
    // independently of the Esper's raw affinity-scaled contribution.
    if(row.calc===2&&permanentJobStatKeys.includes(key)&&Number.isFinite(job.baseline?.[key])){
      const value=Math.floor(job.baseline[key]*row.value/100);
      const source='Esper Board · '+statLabels[key]+' % of Basic';
      known(key,value,source+(key==='mag'?'':' · estimated'));
      if(key!=='mag'&&value)estimatedKeys.add(key);
    }else if(!row.tags?.length||!damageOffense(row.type,row.calc,row.value,'Esper Board',row.tags))addMapped(row.type,row.calc,row.value,'Esper Board');
  }
  const mastery=resolvedMasterAbility(unit,skills);
  for(const row of permanentPersonalMasteryRows(mastery,effects,mode))
    addMapped(row.type,row.calc,row.value,'Master Ability · self');

  // Each active unit contributes its own eligible Master Ability once.
  // Account Elemental Mastery is an independent layer, not a party-member bonus.
  const partyMasteryPercentages=[],masteryOwners=new Set();
  for(const owner of [member,...party.filter(owner=>owner!==member)]){
    const ownerUnit=owner.items.unit;
    if(!ownerUnit||masteryOwners.has(ownerUnit.id))continue;
    masteryOwners.add(ownerUnit.id);
    const skill=resolvedMasterAbility(ownerUnit,skills);
    for(const {element,row} of permanentPartyMasteryRows(skill,unit,effects)){
      const source=(owner===member?'Master Ability':'Ally Master Ability · '+(teamName(ownerUnit)||ownerUnit.name))+
        ' · '+(element?elements[element-1]:'All elements')+' eligibility';
      if(row.type===1&&row.calc===2&&Number.isFinite(job.baseline?.hp)){
        // Distinct packages may overlap: the FF15 masters list both an
        // all-allies HP grant and a separate same-element HP grant.
        partyMasteryPercentages.push({source,value:row.value});
      }else if(row.type===502&&row.calc===3){
        // The linked Master Ability localization identifies this as Frostbite Res.
        known('frz',row.value,source);
      }else addMapped(row.type,row.calc,row.value,source);
    }
  }
  let masteryRate=0,masteryPoints=0;
  for(const {source,value} of partyMasteryPercentages){
    masteryRate+=value;
    const points=roundStatUp(job.baseline.hp*masteryRate,100);
    known('hp',points-masteryPoints,source+' · estimated '+value+'% of Basic');
    masteryPoints=points;
  }
  if(masteryPoints)estimatedKeys.add('hp');
  // Dream Enhancement passives are separate from both stat rolls and EX-board nodes.
  // The archive places self-targeted UES passives in either effect list; the
  // skill's self target is explicit. Partial/off tracks don't imply a max unlock.
  if(member.reincarnation?.mode==='max'){
    for(const id of new Set(unit.dreamEnhancements?.abilityIds||[])){
      const skill=skills[id];
      if(skill?.data?.type!==3||skill.data.slot!==3||skill.data.target!==0)continue;
      for(const buffId of new Set([...(skill.effectIds?.self||[]),...(skill.effectIds?.target||[])])){
        const buff=effects[buffId];
        if(!buff?.data||buff.data.continues?.length||buff.data.turn>0)continue;
        for(const row of sourceEffectFields(buff)){
          if(row.linkedId||row.turns||row.conditions.length||row.tags.length||(row.timing!==undefined&&row.timing!==0))continue;
          if([1,2,3].includes(row.calc)||spellPercent.has(row.type)&&row.calc===30)
            addMapped(row.type,row.calc,row.value,'Dream Enhancement · '+(skill.name&&skill.name!==id?skill.name:'max passive'));
        }
      }
    }
  }
  // Only named, equipped supports and directly modeled always-on self effects.
  // Linked, timed and battle-triggered effects stay out of the permanent subtotal.
  let hasExcludedSupport=false;
  for(const choice of (member.supports||[]).filter(Boolean)){
    const skill=skills[choice.id];
    // The archive can put a permanent self-targeted support in the target list.
    const buffs=skill?.data?.target===0?[...(skill.effectIds?.self??[]),...(skill.effectIds?.target??[])]:skill?.effectIds?.self??[];
    for(const id of new Set(buffs)){
      const buff=effects[id];
      if(!buff?.data||buff.data.continues?.length||buff.data.turn>0){hasExcludedSupport=true;continue;}
      for(const row of sourceEffectFields(buff)){
        if(!row.linkedId&&!row.turns&&!row.conditions.length&&row.tags.length&&(row.timing==null||row.timing===0)&&
          damageOffense(row.type,row.calc,row.value,'Equipped support · '+choice.name,row.tags))continue;
        if(row.linkedId||row.turns||row.conditions.length||row.tags.length||(row.timing!==undefined&&row.timing!==0)||
           !([1,2,3].includes(row.calc)||spellPercent.has(row.type)&&row.calc===30||row.calc===40&&permanentAilments[row.type])||
           !spellEffectName(row.type,row.calc)){hasExcludedSupport=true;continue;}
        const source='Equipped support · '+choice.name;
        // The solo AGI capture closes the 7-point gap with 12% of Basic 59.
        // Removing only Oath lost 111 MAG and 12 Area Res: 24% of Basic 463.
        // Floor and nearest agree in both cases. Other stat/layer bases are not inferred.
        const key=row.type===26?'spd':row.type===23?'mag':null;
        if(key&&row.calc===2&&Number.isFinite(job.baseline?.[key]))
          known(key,Math.floor(job.baseline[key]*row.value/100),source+' · % of Basic');
        else addMapped(row.type,row.calc,row.value,source);
      }
    }
    if(skills[choice.id]?.effectIds?.target?.length)hasExcludedSupport=true;
  }
  if(hasExcludedSupport)unresolved.push({name:'Conditional support effects',reason:'Linked, timed, and unmodeled support effects are excluded from permanent stats.'});
  const addTrust=(type,calc,value,source)=>{
    if(!Number.isFinite(value)||!value)return;
    const ailment=Object.values(permanentAilments).find(([, ,label])=>label===type);
    if(ailment&&calc==='resistance'){known(ailment[0],value,source);return;}
    if(calc==='resistance'){
      if(type==='FROSTBITE_RES'){known('frz',value,source);return;}
      if(type==='INSTANT_DEATH_RES'){known('insta',value,source);return;}
      if(type==='ALL_ELEMENTS_RES'||type==='ALL_ATTACKS_RES'){
        const keys=type==='ALL_ELEMENTS_RES'?['efi','eic','ewi','eea','eth','ewa','esh','eda']:['asl','api','abl','ash','ama'];
        for(const key of keys)known(key,value,source);
        return;
      }
      const res=Object.entries(permanentResistanceFields).find(([code])=>lookupText(gearResistance[code]+' Res')===lookupText(materiaType(type)));
      if(res){known(res[1],value,source);return;}
      // Broad resistance or stacking with simultaneous type effects needs a known layer mapping.
      modifier(materiaType(type),materiaValue(calc,value),source);return;
    }
    if(type==='HEAL_POWER'&&calc==='fixe'){known('healing-power',value,source);return;}
    if(type==='INCREASE_REACTION_BLOCK_CHANCE'&&calc==='fixe'){known('reaction-block',value,source);return;}
    if(permanentMateriaPiercing[type]&&calc==='fixe'){
      known(permanentCombatKey(permanentMateriaPiercing[type],1),value,source);return;
    }
    if(permanentMateriaCore[type]&&calc==='fixe')known(permanentMateriaCore[type],value,source);
    else if(!materiaValue(calc,value).endsWith('%')||!estimatePercent(permanentMateriaCore[type],value,source))
      modifier(materiaType(type),materiaValue(calc,value),source);
  };
  for(const row of member.trust?.perks||[])if(row.counted)addTrust(row.type,row.calc,row.value,'Truststone perk · '+row.slot);
  for(const set of member.trust?.sets||[])for(const [type,calc,value] of set.effects)
    addTrust(type,calc,value,'Truststone set · '+set.side+' '+set.name);
  // The client shows +10% HP from two Lv. 5 statues. Add the unlocked rates
  // before converting to points. Retain the estimated Basic/rounding basis.
  for(const [key,rows] of guildPercentages){
    let rate=0,points=0;
    for(const [source,value] of rows){
      rate+=value;
      const next=roundStatUp(job.baseline[key]*rate,100);
      known(key,next-points,source+' · estimated '+value+'% of Basic');
      points=next;
    }
    if(points)estimatedKeys.add(key);
  }
  for(const {key,value,source} of percentageWinners.values()){
    const amount=roundStatUp(job.baseline[key]*value,100);
    if(amount){
      known(key,amount,source+' · estimated '+value+'% of Basic');
      estimatedKeys.add(key);
    }
  }
  if(estimatedKeys.size)unresolved.push({name:'Estimated stat bonuses',reason:'Highest eligible bonus per competing layer; guild statues and eligible units’ Master Abilities add within their own layers. Fractional estimates round up unless an in-game capture shows otherwise.'});
  if(modifiers.length)unresolved.push({name:'Modifier stacking and percentages',reason:'Listed separately where the final stat base, order or cross-layer stacking is not verified.'});
  for(const rows of Object.values(statExcluded))for(const row of rows){
    const winner=percentageWinners.get(row.winnerId);
    row.reason='Competing '+row.layer+' rate; '+winner.source+' takes priority here.';
    delete row.winnerId; delete row.layer;
  }
  const piercingExcluded={},resistanceExcluded={};
  const excluded=(key,value,source,reason,unit,classification)=>{
    if(!key||!Number.isFinite(value)||!reason)return;
    const destination=key.endsWith('-pen')?piercingExcluded:permanentResLabels[key]?resistanceExcluded:statExcluded;
    const entries=destination[key]??=[];
    if(!entries.some(row=>row.value===value&&row.source===source&&row.reason===reason))entries.push({value,source,reason,...(unit?{unit}:{}),...(key.endsWith('-pen')&&classification?{classification}:{})});
  };
  for(const row of group.ledger??[]){
    if(row.conditional||!row.note||!['ineligible','unknown'].includes(row.bestowedEligibility)&&
      !row.note.startsWith('Duplicate · '))continue;
    const {type,calc,value}=row;
    const source=row.layer+' · '+row.source;
    if(calc===3&&type===50){
      for(const key of permanentElementalResistanceKeys)excluded(key,value,source,row.note);
      continue;
    }
    if(calc===1&&type===50){
      for(let i=1;i<=8;i++)excluded('atk-elem-'+i,value,source,row.note);
      continue;
    }
    const key=permanentCombatKey(type,calc)
      || (calc===1&&type===350?'reaction-block':null)
      || (calc===3&&permanentAilments[type]?.[0])
      || (calc===3&&permanentResistanceFields[type])
      || (calc===1&&(type===310?'uar':type===311?'aar':permanentAttackModifiers[type]?.[0]))
      || ((calc===1||calc===2)&&permanentCore[type]);
    const classification=row.bestowedEligibility==='ineligible'?'ineligible':
      row.bestowedEligibility==='unknown'?'unknown':'duplicate';
    excluded(key,value,source,row.note,calc===2?'%':undefined,classification);
  }
  for(const perk of member.trust?.perks??[]){
    if(!perk.counted&&/counts instead$/.test(perk.note??'')){
      const type=Number(materiaBestowedKey(perk.type,perk.calc)?.split('|')[0]);
      const key=permanentCombatKey(permanentMateriaPiercing[perk.type],1)||
        (perk.type==='INCREASE_REACTION_BLOCK_CHANCE'&&perk.calc==='fixe'?'reaction-block':null)||
        (perk.calc==='resistance'?permanentResistanceFields[type]:permanentMateriaCore[perk.type]);
      excluded(key,perk.value,'Truststone · '+perk.slot,perk.note,materiaValue(perk.calc,perk.value).endsWith('%')?'%':undefined,'overlap');
    }
  }
  return {stats:keys.flatMap(key=>{
    const sources=stats.get(key)||[];
    const immunitySources=[...(nullifiers.get(key)||[])];
    if(!sources.length&&!immunitySources.length)return [];
    const value=sources.length?sources.reduce((n,row)=>n+row.value,0):null;
    return [{key,name:permanentAilmentLabels[key]||permanentResLabels[key]||permanentCombatLabels[key]||permanentSheetExtraLabels[key]||(key==='dmax'?'Dmg Limit':statLabels[key])||(key==='range'?'Range':'Stat'),
      value,status:'partial',
      ...(key==='crit-dmg'&&Number.isFinite(value)?{effectiveValue:effectiveCriticalDamage(value),cap:permanentCriticalDamageCap,capAssumed:true}:{}),
      ...(immunitySources.length?{nullified:true,immunitySources}:{}),
      basicKnown:Boolean(job.baseline)||!permanentJobStatKeys.includes(key),
      ...(estimatedKeys.has(key)?{estimated:true}:{}),
      ...((key==='reaction-block'||key.endsWith('-dr')||key.startsWith('atk-type-')||key.startsWith('atk-elem-'))?{unit:'%'}:{}),
      group:Object.hasOwn(permanentAilmentLabels,key)?'ailment':Object.hasOwn(permanentResLabels,key)?'resistance':Object.hasOwn(permanentCombatLabels,key)?'combat':'base',
      detail:sources.filter(row=>row.value!==0).map(row=>row.source).filter((name,i,rows)=>rows.indexOf(name)===i).join(' · '),sources}];
  }),piercingExcluded,resistanceExcluded,statExcluded,gearOverlapByKey,modifiers:modifiers.sort((a,b)=>a.name.localeCompare(b.name,'en')||a.source.localeCompare(b.source,'en')),conditional,unresolved,
    baseline:job.source,unitBoardSource:unitBoard?permanentUnitBoard.sha256:null};
}

const isPermanentBasicSource=source=>['Unit record','Max job rank projection','Basic attack record','Base critical hit bonus',workshopBasicPlaytestSource].includes(source);
// Shared with the formation overview so the delta always uses displayed Basic.
function permanentStatColumns(row){
  const columns={basic:null,equipment:null,esper:null,party:null};
  for(const {source,value} of row?.sources||[]){
    const key=isPermanentBasicSource(source)?'basic':
      /^Esper /.test(source)?'esper':
      /^(?:(Main|Sub) VC · Unit |Commander · )/.test(source)?'party':'equipment';
    columns[key]=(columns[key]??0)+value;
  }
  if(row?.basicKnown===false)columns.basic=null;
  return {...columns,delta:Number.isFinite(columns.basic)?row.value-columns.basic:null};
}

// The builder uses modeled subtotals, not captured client totals. Keep missing
// values distinct from recorded zeroes, and retain per-source evidence below.
function renderPermanentSourceBreakdown(permanent,member,kitPens,equippable=[]){
  if(!permanent?.stats?.length)return '';
  const byKey=new Map(permanent.stats.map(row=>[row.key,row]));
  const names={hit:'ACC',avd:'EVADE',range:'Range',crt:'CRIT',crta:'CEVA',brv:'Bravery',fai:'Faith',dmax:'Dmg Limit'};
  const label=key=>names[key]||byKey.get(key)?.name||permanentCombatLabels[key]||permanentResLabels[key]||permanentAilmentLabels[key]||permanentSheetExtraLabels[key]||statLabels[key]||key;
  const fmt=(n,unit='')=>Number.isFinite(n)?n.toLocaleString('en-US').replace(/^-/,'−')+unit:'—';
  const signed=(n,unit='')=>(n>0?'+':'')+fmt(n,unit);
  const groups=[
    ['Core stats',['hp','mp','ap','atk','mag','def','mnd','hit','avd','spd','dex','luk','brv','fai','mov','jmp','range','crt','crta','dmax']],
    ['Attack resistances',['asl','api','abl','ash','ama','uar','aar']],
    ['Elemental resistances',['efi','eic','ewi','eea','eth','ewa','esh','eda']],
    ['Status resistances',Object.keys(permanentAilmentLabels),'party-status-resistances'],
    ['Piercing and damage reduction',Object.keys(permanentCombatLabels).filter(key=>visiblePartyCombatStat(key,byKey.get(key),kitPens)),'party-piercing-stats'],
    ['Other combat stats',['crit-dmg','physical-taken-up','magic-taken-up','debuff-weakening','reaction-block','cost']],
    ['Attack Type Modifier',Array.from({length:5},(_,i)=>'atk-type-'+(i+1)),'party-attack-modifiers'],
    ['Elemental Ability Attack Modifier',Array.from({length:8},(_,i)=>'atk-elem-'+(i+1))]
  ];
  const represented=new Set([...groups.flatMap(([,keys])=>keys),...Object.keys(permanentCombatLabels)]);
  const extra=[...byKey.keys()].filter(key=>!represented.has(key));
  if(extra.length)groups.push(['Other permanent stats',extra]);
  const statChart=row=>{
    const penetration=row?.key?.endsWith('-pen');
    if(row?.nullified||!row||!Number.isFinite(row.value)||(!penetration&&!['ailment','resistance'].includes(row.group)))return '';
    const value=row.value,expanded=value>100;
    const scale=expanded?150:100;
    const length=Math.min(Math.abs(value),100);
    const extra=expanded?Math.min(value-100,50):0;
    // Penetration is strength, not damage taken: larger positive values earn the higher band.
    const band=penetration?(value<=20?'low':value<=50?'mid':'high'):'';
    // SVG geometry is independent of inline CSS restrictions on the live site.
    return '<div class="party-res-meter'+(penetration?' is-penetration':'')+(value<0?' is-negative':'')+(expanded?' is-overflow':'')+'"'+(band?' data-penetration-band="'+band+'"':'')+' aria-hidden="true">'+
      '<svg class="party-res-track" viewBox="0 0 '+scale+' 8" preserveAspectRatio="none" focusable="false">'+
      '<rect class="party-res-fill" x="'+(value<0?100-length:0)+'" y="0" width="'+length+'" height="8"></rect>'+
      (expanded?'<rect class="party-res-extra" x="100" y="0" width="'+extra+'" height="8"></rect><line class="party-res-tick" x1="100" x2="100" y1="0" y2="8" vector-effect="non-scaling-stroke"></line>':'')+
      (value>150?'<path class="party-res-beyond" d="M 143 1 L 148 4 L 143 7" fill="none"></path>':'')+'</svg>'+
      '<span class="party-res-axis"><span>'+(value<0?'−100':'0')+'</span>'+
      (expanded?'<span class="party-res-100">100</span>':'')+'<span>'+(expanded?'150':value<0?'0':'100')+'</span></span></div>';
  };
  const sourceDetails=(key,row,unit)=>{
    const entries=(row?.sources||[]).filter(item=>Number.isFinite(item.value)&&item.value!==0);
    const immunity=row?.immunitySources||[];
    const excluded=[...(permanent.resistanceExcluded?.[key]||[]),...(permanent.statExcluded?.[key]||[])];
    const gearTrace=permanent.gearOverlapByKey?.[key];
    const overlap=gearTrace?'<p><strong>Gear rolls → '+e(fmt(gearTrace.total,unit))+' after overlap</strong></p><ul>'+
      gearTrace.entries.map(item=>'<li>'+e(item.name)+' <b>'+e(signed(item.value,unit))+'</b> · '+e(item.weight)+'% overlap → '+e(signed(item.weighted,unit))+'</li>').join('')+
      '</ul><p><small>'+e(gearTrace.rounding)+' after combining rolls. The TMR roll can include raw Truststone stats.</small></p>':'';
    if(!entries.length&&!immunity.length&&!excluded.length)return '';
    return '<details class="stats-row-sources"><summary>Sources · '+(entries.length+immunity.length+excluded.length)+'</summary>'+
      (key==='crit-dmg'&&Number.isFinite(row?.effectiveValue)?'<p>Before cap: <strong>'+e(signed(row.value))+'</strong> · Effective: <strong>'+e(signed(row.effectiveValue))+'</strong></p>'+
        '<p>Modifier points on a crit. Includes the base +25 once. Assumes a +100 total cap; temporary and move-specific effects are not included.</p>':'')+
      (entries.length||immunity.length?'<ul>'+
        entries.map(item=>'<li>'+e(item.source)+' <b>'+e(isPermanentBasicSource(item.source)&&item.source==='Unit record'?fmt(item.value,unit):signed(item.value,unit))+'</b></li>').join('')+
        immunity.map(source=>'<li>'+e(source)+' <b>Nullifies status</b></li>').join('')+'</ul>':'')+
      overlap+(excluded.length?'<p><strong>Not counted</strong></p><ul>'+excluded.map(item=>'<li>'+e(item.source)+' <b>'+
        e(signed(item.value,item.unit??unit))+'</b> <small>'+e(item.reason)+'</small></li>').join('')+'</ul>':'')+'</details>';
  };
  const penetrationDetails=(key,row)=>{
    const counted=(row?.sources??[]).filter(item=>Number.isFinite(item.value)&&item.value!==0);
    const excluded=permanent.piercingExcluded?.[key]??[];
    const raw=row?.value, effective=Number.isFinite(raw)?Math.min(100,Math.max(0,raw)):null;
    const labels={duplicate:'Duplicate source',ineligible:'Ineligible for this build',unknown:'Eligibility not verified',overlap:'Overlapping source'};
    const lines=(items,reason)=>'<ul>'+items.map(item=>'<li><span>'+e(item.source)+'</span> <b>'+e(signed(item.value,'%'))+'</b>'+
      (reason?'<small>'+(labels[item.classification]?'<strong>'+e(labels[item.classification])+':</strong> ':'')+e(item.reason)+'</small>':'')+'</li>').join('')+'</ul>';
    return '<details class="stats-row-sources stats-piercing-provenance"><summary><span class="stats-detail-label">'+formationStatIcon(key)+e(label(key))+'</span>'+' <span>Breakdown</span></summary>'+
      '<dl class="stats-piercing-totals"><div><dt>Raw standing total</dt><dd>'+e(fmt(raw,'%'))+'</dd></div>'+
      '<div><dt>Effective baseline</dt><dd>'+e(fmt(effective,'%'))+'</dd></div></dl>'+
      (Number.isFinite(raw)&&raw>100?'<p><strong>Forecast cap: 100%.</strong> '+e(fmt(raw-100,'%'))+' above the cap does not apply.</p>':
        Number.isFinite(raw)&&raw<0?'<p><strong>Forecast floor: 0%.</strong> Negative standing piercing does not apply.</p>':'')+
      '<p>Forecasts clamp piercing to 0–100%; standing totals exclude temporary effects.</p>'+
      (counted.length?'<p><strong>Counted sources</strong></p>'+lines(counted,false):'<p>No nonzero standing source recorded.</p>')+
      (excluded.length?'<p><strong>Not counted in standing total</strong></p>'+lines(excluded,true):'')+
      '<div data-piercing-active hidden></div></details>';
  };
  const headings=['Stat','Known total (change)','Basic','Equipment, Guild Statues, etc.','Esper Effects','Party Abilities'];
  const compact=['Stat','Known total','Basic','Equipment / Guild','Esper','Party'];
  const colLabel=i=>'<span class="stats-mobile-label" aria-hidden="true">'+e(compact[i])+'</span>';
  const data=(value,unit,i)=>'<td role="cell"'+(value<0?' class="stats-loss"':'')+'>'+colLabel(i)+e(fmt(value,unit))+'</td>';
  const tbody=groups.map(([title,keys,id])=>'<tbody role="rowgroup"'+(id?' id="'+id+'" tabindex="-1"':'')+'><tr class="stats-sheet-group" role="row"><th role="rowheader" scope="rowgroup" colspan="6">'+e(title)+'</th></tr>'+
    keys.map(key=>{
      const sourceRow=byKey.get(key);
      const row=['verified','partial'].includes(sourceRow?.status)?sourceRow:null;
      const {basic,equipment,esper,party,delta}=permanentStatColumns(row);
      const total=key==='crit-dmg'&&Number.isFinite(row?.effectiveValue)?signed(row.effectiveValue):fmt(row?.value,row?.unit==='%'?'%':'');
      const unit=row?.unit==='%'?'%':'';
      return '<tr data-stat-detail-row="'+e(key)+'" role="row"><th role="rowheader" scope="row">'+(key.endsWith('-pen')?penetrationDetails(key,row):'<span class="stats-detail-label">'+formationStatIcon(key)+e(label(key))+'</span>'+sourceDetails(key,row,unit))+
        statChart(row)+'</th><td role="cell" class="stats-sheet-total'+(row?.value<0?' stats-loss':'')+'">'+colLabel(1)+
        (row?.nullified?'<span class="stats-nullify">Nullify</span>':
          formationTypePenetrations.has(key)&&!Number.isFinite(row?.value)?
            '<span aria-label="No permanent bonus recorded">—</span>':e((row?.estimated?'≈':'')+total))+
        (key!=='crit-dmg'&&!row?.nullified&&delta?'<small class="'+(delta<0?'stats-loss':'stats-gain')+'" aria-label="'+e('Change from Basic: '+signed(delta,unit))+'">'+e(signed(delta,unit))+'</small>':'')+
        '</td>'+[basic,equipment,esper,party].map((n,i)=>data(n,unit,i+2)).join('')+'</tr>';
    }).join('')+'</tbody>').join('');
  const job=permanentJobBaseline(member?.items?.unit,member?.raw?.unit);
  const playtest=Boolean(Object.keys(job.playtestDelta||{}).length);
  const jobRows=Object.entries(job.delta).map(([key,value])=>[label(key),fmt(member?.raw?.unit?.[key]),signed(value),
    ...(playtest?[job.playtestDelta[key]?signed(job.playtestDelta[key]):'—']:[]),fmt(job.baseline?.[key])]);
  const esperRecord=member?.items?.esper;
  const rank=member?.esperResonance;
  const esperRows=permanent.stats.flatMap(row=>row.sources.filter(source=>source.source.startsWith('Esper · resonance ')).map(source=>[label(row.key),fmt(source.value)]));
  return '<section class="stats-sheet" id="party-stat-sheet" aria-labelledby="party-stat-sheet-title">'+
    '<h4 id="party-stat-sheet-title">Stats Details breakdown</h4>'+
    '<p class="stats-sheet-legend">Standing subtotals include always-on effects, not temporary buffs. Signed changes are the standing subtotal minus that row’s Basic value; no change is shown if Basic is unknown. ≈ marks estimates. — means no amount is verified; 0 is a recorded zero.</p>'+
    '<div class="stats-sheet-table"><table role="table" aria-label="Permanent stat sources"><thead role="rowgroup"><tr role="row">'+
    headings.map(name=>'<th role="columnheader" scope="col">'+e(name)+'</th>').join('')+'</tr></thead>'+tbody+'</table></div>'+
    '<p class="stats-sheet-legend">Basic includes the available maximum Job Lv. Bonus. The equipment column also includes unit board, EX, and reincarnation as modeled. Bravery and Faith are not inferred from the unit archive.</p>'+
    (equippable.length?'<p class="stats-sheet-legend"><strong>Equippable items:</strong> '+e(equippable.join(', '))+'</p>':'')+
    '<details class="team-report" id="party-job-bonus"><summary>Job Lv. Bonus</summary>'+
    (jobRows.length?teamTable(['Stat','Unit export','Job Lv. Bonus',...(playtest?['Workshop playtest']:[]),'Basic'],jobRows,'Job level bonuses'):'<p>'+e(job.reason||'Job level bonuses are not established for this build.')+'</p>')+'</details>'+
    '<details class="team-report" id="party-resonance"><summary>Affinity / Resonance</summary>'+
    '<p>Unit-to-unit Affinity is not calculated in this report. Esper Resonance scales the Esper’s raw stats, not board bonuses.</p>'+
    (esperRecord?'<p><strong>'+e(teamName(esperRecord))+'</strong> · Esper Resonance Lv. '+e(rank??defaultEsperResonance)+'</p>'+
      (esperRows.length?teamTable(['Stat','Resonance-adjusted contribution'],esperRows,'Esper resonance contributions'):''):'<p>No Esper is equipped.</p>')+'</details></section>';
}
