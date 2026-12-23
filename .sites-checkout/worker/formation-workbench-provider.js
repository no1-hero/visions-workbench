// Request-local adapter for the canonical Formation Builder. No global table
// mutation, persistence, public routes or draft uploads. The caller must supply
// the exact original and materialized rows from its verified Launcher revision.
function formationNativeActionProvider({unitId, action, replacement, nativeBuffs, exactText, distance={}, upgradeSource}) {
  const fail=message=>{throw Error('Formation TEST: '+message);};
  const isId=id=>typeof id==='string'&&/^[A-Z0-9_]{1,100}$/.test(id);
  if(!isId(unitId)||!isId(action?.iname)||!isId(replacement?.iname)||action.iname===replacement.iname)
    fail('exact original and distinct TEST action IDs are required');
  if(![0,1].includes(action.type)||replacement.type!==action.type||replacement.slot!==action.slot)
    fail('the TEST action must match the receiving ability type and slot');
  if(typeof exactText?.name!=='string'||!exactText.name.trim()||typeof exactText.description!=='string')
    fail('Launcher text is missing');
  const display=exactText.display;
  if(display!==undefined&&(!display||typeof display.name!=='string'||!display.name.trim()||display.name.length>320||
     typeof display.description!=='string'||display.description.length>12000||display.name.includes('\0')||display.description.includes('\0')))
    fail('invalid saved TEST display text');
  const effectsByLane=row=>({self:row.s_buffs??[],target:row.t_buffs??[]});
  const mechanical=row=>Object.fromEntries(Object.entries(row).filter(([key])=>
    !['iname','s_buffs','t_buffs','motion','motnm','effnm'].includes(key)));
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const view=(row)=>({...mechanical(row),iname:row.iname});
  const before=effectsByLane(action), after=effectsByLane(replacement);
  for(const lane of [before.self,before.target,after.self,after.target])
    if(!Array.isArray(lane)||lane.some(id=>!isId(id)||!Object.hasOwn(nativeBuffs,id)||nativeBuffs[id]?.iname!==id))
      fail('an effect link could not be resolved against the Launcher rows');
  return tables=>{
    const unit=tables.unitRecords.find(x=>x.id===unitId);
    if(!unit)fail('the receiving unit is missing from Formation');
    const originals=new Set([...(unit.archive?.abilityIds??unit.abilityIds??[]),
      ...(unit.formationAbilityIds?.mainActives??[]),unit.formationAbilityIds?.limit].filter(Boolean));
    const resolved=id=>unit.resolvedAbilityIds?.[id]||id;
    let slots=[...originals].filter(id=>resolved(id)===action.iname);
    let anchor=action;
    if(!slots.length&&upgradeSource){
      // Older Formation tables can stop at the base or an intermediate rank.
      // Accept only one main/limit origin on a proven Launcher replacement path.
      const {model,receiver}=upgradeSource;
      const {latest}=workbenchUpgradeResolver(model,receiver);
      const roots=new Set([...(unit.formationAbilityIds?.mainActives||[]),unit.formationAbilityIds?.limit].filter(Boolean));
      slots=[...roots].filter(id=>latest(id)===action.iname&&latest(resolved(id))===action.iname);
      if(slots.length===1){
        anchor=model.records['Skill:'+resolved(slots[0])]?.raw;
        if(!anchor||anchor.type!==action.type||anchor.slot!==action.slot)fail('Launcher upgrade does not match the active slot');
      }
    }
    if(slots.length!==1)fail('this edit does not map to exactly one active Formation slot');
    const matchesMechanics=row=>{
      const entry=tables.skills[row.iname];
      return entry&&Object.entries(entry.data).every(([key,value])=>same(row[key],value));
    };
    // The Builder may lag the pinned Launcher's Buff links; each exact Launcher
    // Buff is validated below before it is projected into the private tables.
    if(!matchesMechanics(anchor)||tables.skills[action.iname]&&!matchesMechanics(action)||Object.hasOwn(tables.skills,replacement.iname))
      fail('the canonical Builder action and Launcher source do not match');
    const skillName=[tables.skills[action.iname]?.name,tables.skills[anchor.iname]?.name,exactText.name]
      .find(name=>typeof name==='string'&&name.trim()&&name!==action.iname&&name!==replacement.iname);
    if(!skillName)fail('verified Launcher ability name is missing');
    const nativeEffects={};
    for(const id of new Set([...before.self,...before.target,...after.self,...after.target])){
      const raw=nativeBuffs[id], existing=tables.effects[id];
      if(existing&&Object.entries(existing.data).some(([key,value])=>!same(raw[key],value)))
        fail('the canonical Builder effect and Launcher source do not match: '+id);
      if(!existing&&((raw.conds?.length??0)>0||raw.chktgt))fail('this private projection cannot drop a conditional effect rule: '+id);
      if(!existing)nativeEffects[id]={id,name:id,description:'',data:{...raw}};
    }
    const nextUnit={...unit,name:unit.formationDraftActions?unit.name:unit.name+' (TEST)',
      formationDraftActions:[...(unit.formationDraftActions??[]),replacement.iname],
      formationDraftOriginals:[...(unit.formationDraftOriginals??[]),anchor.iname],
      resolvedAbilityIds:{...unit.resolvedAbilityIds,[slots[0]]:replacement.iname}};
    const previewSkill={id:replacement.iname,name:skillName,description:exactText.description,...(display?{workbenchDisplayName:display.name,workbenchDisplayDescription:display.description}:{}),
      effectIds:after,data:view(replacement),...(exactText.barrierAim?{workbenchBarrierAim:exactText.barrierAim}:{})};
    const previewEffects={...tables.effects,...nativeEffects};
    const activeBuffRows=formationActiveBuffCatalog({[previewSkill.id]:previewSkill},previewEffects,{[unit.id]:nextUnit},{distance})
      .filter(row=>row.mainUnitIds.includes(unit.id));
    nextUnit.formationEffectiveBuffs=[
      ...(unit.formationEffectiveBuffs??[]),{origin:anchor.iname,rows:activeBuffRows}
    ];
    return {...tables,privateTest:true,
      unitRecords:tables.unitRecords.map(x=>x===unit?nextUnit:x),
      skills:{...tables.skills,[replacement.iname]:previewSkill},effects:previewEffects};
  };
}


// Both the local editor and Formation derive this witness from the pinned model.
// Only an existing opposite-side Buff can borrow a matching delivery context.
function workbenchMirrorOwner(model,action,lane,id){
 if(!['s_buffs','t_buffs'].includes(lane)||action.type!==1)return null;
 const other=lane==='s_buffs'?'t_buffs':'s_buffs';
 if(!action[other]?.includes(id))return null;
 function profile(ref){
   const b=model.records['Buff:'+ref],d=b?.raw;
   if(!d||b.missing?.length||d.conds?.length||d.continues?.length||
      model.records['BuffCustomCondition:'+ref]||model.crossKitEffects?.['Buff:'+ref]?.condition)return '';
   const slots=Object.keys(d).filter(k=>/^type[1-8]$/.test(k));
   if(slots.length!==1)return '';
   const i=slots[0].slice(4),link=d['id'+i];
   if(link&&!(d['type'+i]===515&&model.records['Skill:'+link]?.raw))return '';
   const signature=Object.fromEntries(Object.entries(d).filter(([k])=>k!=='iname'&&!/^val[1-8][1-3]?$/.test(k)&&k!=='id'+i));
   return JSON.stringify(signature,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
     Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
 }
 const key=profile(id);
 if(!key)return null;
 return Object.values(model.records).find(x=>x.table==='Skill'&&
   ['type','slot','target','timing','eff_type'].every(k=>x.raw[k]===action[k])&&
   x.raw[lane]?.some(donor=>profile(donor)===key))||null;
}
// Resolve only the max-build owner's board, latest mastery and Dream links.
// The dossier and request-local Formation projection must agree on the terminal row.
function workbenchUpgradeResolver(data,u){
 const raw=data.records['Unit:'+u.id].raw,scope=new Set(u.records);
 const board=data.records['UnitAbilityBoard:'+u.id]?.raw.panels||[];
 const choices=new Map(),families=new Map(),versionRoutes=new Map();
 const rank=raw.mstskl?.at(-1);
 const knownUpgraders=new Map();
 if(rank)knownUpgraders.set(rank,{label:'MA'+raw.mstskl.length,priority:1});
 for(const n of board)if(n.panel_effect_type===1&&!knownUpgraders.has(n.value))
   knownUpgraders.set(n.value,data.records['Skill:'+n.value]?.raw.slot===9?{label:'EX',priority:2}:{label:'Upgrade',priority:0});
 const dreamOwner=raw.ex_star?.skill_set_id;
 for(const id of data.records['UnitExStarSkillSet:'+dreamOwner]?.raw.skills||[]){
   const record=data.records['UnitExStarSkill:'+id];
   for(const f of record?.fields||[])if(f.target==='Skill')knownUpgraders.set(f.before,{label:'Dream',priority:3});
 }
 for(const [owner,route] of knownUpgraders){
   const r=data.records['Skill:'+owner];
   if(!r||!scope.has('Skill:'+owner))continue;
   for(const pair of r.raw.replace||[]){
     if(pair.skill_base===pair.skill_after||!scope.has('Skill:'+pair.skill_base)||!scope.has('Skill:'+pair.skill_after))continue;
     const edges=choices.get(pair.skill_base)||new Map();
     if(!edges.has(pair.skill_after)||edges.get(pair.skill_after).priority<route.priority)edges.set(pair.skill_after,route);
     choices.set(pair.skill_base,edges);
   }
 }
 function latest(base){
   let id=base;const used=new Set(),route=[];
   // At the supported max-build profile, an unlocked EX replacement supersedes the base-only mastery form.
   // Follow MA/Dream on that exact result. Equal-priority forks have no proven active winner.
   while(choices.has(id)&&!used.has(id)){
     const edges=[...choices.get(id)],top=Math.max(...edges.map(([,meta])=>meta.priority));
     const best=edges.filter(([,meta])=>meta.priority===top);
     if(best.length!==1)return base;
     used.add(id);id=best[0][0];route.push(best[0][1].label);
   }
   if(used.has(id)||!route.length)return base;
   const family=new Set(),pending=[base];
   for(let i=0;i<pending.length;i++){
     const node=pending[i];if(family.has(node))continue;
     family.add(node);
     for(const related of choices.get(node)?.keys()||[])pending.push(related);
   }
   family.delete(id);
   const prior=families.get(id)||[];
   if(family.size>prior.length){families.set(id,[...family]);versionRoutes.set(id,[...new Set(route)]);}
   return id;
 }
 return {latest,families,versionRoutes};
}
// Included in the local editor by build-wotv-tactician-workbench.py as well.
// Launcher Skill stores either the owner's element, a singleton array, or
// neither field. In particular an absent field must round-trip separately
// from an explicitly non-elemental attack.
function workbenchElementValue(row){
 const primary=Object.hasOwn(row,'elem_pri'),fixed=Object.hasOwn(row,'elem');
 if(primary)return !fixed&&row.elem_pri===1?'{"elem_pri":1}':null;
 if(!fixed)return '{}';
 const a=row.elem;
 return Array.isArray(a)&&a.length===1&&Number.isInteger(a[0])&&a[0]>=0&&a[0]<=8
   ?JSON.stringify({elem:a}):null;
}
function workbenchDamageOptions(raw){
 if(![2,3].includes(raw.eff_type)||!Number.isFinite(raw.eff_val1??raw.eff_val))return null;
 const before=workbenchElementValue(raw);
 if(before===null)return null;
 const elements=['{"elem_pri":1}',...Array.from({length:9},(_,i)=>JSON.stringify({elem:[i]}))];
 if(before==='{}')elements.unshift(before);
 // Some resource drains have no atk_det. Never infer it from atk_type.
 const types=[0,1,2,3,4,5];
 return {before,elements,types:types.includes(raw.atk_det)?types:[]};
}
function applyWorkbenchElement(row,value){
 delete row.elem_pri;
 delete row.elem;
 Object.assign(row,JSON.parse(value));
}
// Included in the editor too. Bounds describe the observed parameter columns,
// not a claim that every combination has been tested in battle.
// Skill.json, active damage/absorption only. Zero restores absence.
// Preserve the previous TEST critical adjustment interval for existing drafts.
function workbenchHitOptions(d,key){
 if(d.type!==1||d.timing!==0||![1,2,6].includes(d.slot)||![2,3].includes(d.eff_type))return [];
 if(key==='hit')return [0,30,50,70,100];
 if(key!=='crt_hit')return [];
 const values=Number.isInteger(d.crt_hit)&&d.crt_hit!==999?Array.from({length:201},(_,i)=>i-100):[-100,-22,-20,-15,-10,0,30,35,50,100];
 return [...values,999];
}
function workbenchHitLabel(key,value){
 if(!value)return 'Original calculation (no adjustment)';
 if(key==='hit'&&value===100)return 'Guaranteed Hit';
 if(key==='hit'&&value===30)return 'High Accuracy (+30)';
 if(key==='hit'&&value===70)return 'Very High Accuracy (+70)';
 if(key==='crt_hit'&&value===999)return 'Guaranteed Critical Hit';
 return (key==='hit'?'Hit adjustment ':'Critical hit adjustment ')+(value>0?'+':'')+value;
}
const workbenchWeights={atk_formula_t1:40,atk_formula_t2:50,atk_formula_t3:40};
function workbenchStatScaling(row){
 return [2,3].includes(row.eff_type)&&[1,3].includes(row.atk_base);
}
function workbenchFormulaShape(source,row){
 if(!workbenchStatScaling(source)||![0,1].includes(source.atk_formula))return;
 for(const key of ['atk_formula_t2','atk_formula_t3']){
  if(row.atk_formula===0)row[key]??=0;
  else if(source.atk_formula===1&&Object.hasOwn(source,key))row[key]=0;
  else delete row[key];
 }
}
// Scaling columns only. Never import a donor's targeting, costs, Buffs or art.
// Skill.json b493d21957cb9c70, with initial/max native rank values.
const workbenchSpecialBases=[
 [0,'SK_GMK_ATK_KENZAN','Fixed HP damage',1000,1000,{atk_base:100,eff_type:2,atk_type:1,atk_rev:1,atk_det:0}],
 [0,'SK_GMK_ATK_RUBB','Target maximum HP damage',-80,-80,{atk_base:53,eff_type:2,atk_type:1,atk_det:0}],
 [2,'SK_FF4_GLBZ_R_1','Target AP absorption',-90,-80,{atk_base:60,eff_type:3,eff_dst:2}],
 [1,'SK_CACT_M_01','Fixed HP damage',1000,1000,{atk_base:100,eff_type:2,atk_type:1,atk_rev:1,atk_det:0}],
 [1,'SK_DKFN_M_1','Target max HP damage',-75,-75,{atk_base:53,eff_type:2,eff_dst:0,atk_det:0}],
 [1,'SK_LW_SWN_S_2','Caster max HP absorption',-80,-63,{atk_base:52,eff_type:3,eff_dst:0,atk_det:0}],
 [1,'SK_LW_SWN_M_5','Target TP absorption',-80,-60,{atk_base:56,eff_type:3,eff_dst:1,atk_det:0}],
 [1,'SK_LW_MSW_S_3','Target AP absorption',-85,-75,{atk_base:60,eff_type:3,eff_dst:2}],
 [2,'SK_ICGM_R_01','Target AP damage',-85,-75,{atk_base:60,eff_type:2,eff_dst:2}],
 [2,'SK_LW_DRG_R_1','Reaction basis 102 · HP absorption',-85,-50,{atk_base:102,eff_type:3,eff_dst:0,atk_type:1,atk_det:0}],
 [2,'SK_LW_HLNA_R_1','Reaction basis 102 · HP damage',-85,-50,{atk_base:102,eff_type:2,eff_dst:0,atk_type:2,atk_det:0}],
 [1,'SK_LB_FF13_FANG_AD','Parent total HP damage (linked action)',-60,-25,{atk_base:104,eff_type:2,atk_type:1,atk_det:0}]
];

const gearTriggerPath='$ownedGearTrigger';
const gearTriggerParams={accuracy:[1,200],turns:[1,9],radius:[1,9],height:[0,9],clock:[1,2]};
function workbenchGearTriggerEligible(item){
 return item?.trust!==1&&[0,1,2].includes(item?.type)&&Array.from({length:5},(_,i)=>item['skl'+(i+1)])
  .every(a=>Array.isArray(a)&&a.length<6&&a.length>=(item.passives_condition?.length||0))&&!item.skl6?.length;
}
function workbenchGearTriggerConfig(value){
 try{
  const x=JSON.parse(value);
  if(x===null)return {none:true};
  if(!x||Object.keys(x).sort().join()!==Object.keys(gearTriggerParams).sort().join()||
   !Object.entries(gearTriggerParams).every(([k,[lo,hi]])=>Number.isSafeInteger(x[k])&&x[k]>=lo&&x[k]<=hi))return null;
  return x;
 }catch{return null;}
}
function workbenchGearTriggerText(x){
 return 'After a non-damaging action, raises Accuracy by '+x.accuracy+' for self and allies within '+x.radius+
  ' panels for '+x.turns+(x.turns===1?' turn':' turns')+' (counts down at the '+(x.clock===1?'start':'end')+' of each recipient’s turn).';
}
function workbenchOwnedGearTrigger(itemId,unitId,x){
 // Native scaffolds: SK_LW_ROD_023_2 + BUFF_LW_ROD_023_2 (547/30 carrier),
 // SK_MA_LW_IRDL_3_B (caster-anchored payload), BUFF_LW_AILT_M_5_ACC (155/1).
 // All mutable record edges point to owned records; the shared level curve is immutable.
 if(!x||x.none||typeof itemId!=='string'||typeof unitId!=='string')return null;
 const stem='WB_TEST_'+itemId+'_NDA',passive='SK_'+stem,wrapper='BUFF_'+stem,child='SK_'+stem+'_A',buff='BUFF_'+stem+'_ACC';
 const condition={iname:'APC_'+stem,units:[unitId]};
 const rows={
  ['ArtifactPassivesCondition:'+condition.iname]:condition,
  ['Skill:'+passive]:{iname:passive,cap:50,grow:'ARTIFACT_50',lvup_cost_rate:100,type:6,timing:1,eff_type:0,target:0,s_buffs:[wrapper]},
  ['Buff:'+wrapper]:{iname:wrapper,rate:200,timing:0,chktgt:0,chktiming:0,type1:547,calc1:30,val1:9999,val11:9999,id1:child},
  ['Skill:'+child]:{iname:child,slot:1,cap:1,effnm:'ef_com_sta_CT_01',eff_s:1,eff_l:x.radius,eff_h:x.height,selfsel:1,type:1,timing:0,eff_type:4,target:10,t_buffs:[buff]},
  ['Buff:'+buff]:{iname:buff,turn:x.turns,timing:2,chktgt:0,chktiming:x.clock,type1:155,calc1:1,val1:x.accuracy,val11:x.accuracy}
 };
 return {rows,passive,wrapper,child,buff,condition};
}
function workbenchAttachGearTrigger(item,own){
 const ranks=Array.from({length:5},(_,i)=>'skl'+(i+1));
 if(!own||!workbenchGearTriggerEligible(item))return false;
 for(const key of ranks)item[key]=[own.passive,...item[key]];
 item.passives_condition=[own.condition.iname,...(item.passives_condition||[])];
 return true;
}


const privateBestowedPath='$privateBestowedPassive';
function workbenchPrivateBestowedConfig(meta,value){
 try{
   const cfg=JSON.parse(value);
   if(cfg===null)return {none:true};
   if(Object.keys(cfg).sort().join(',')!=='template,units'||!meta?.bestowed?.[cfg.template]||
      !Array.isArray(cfg.units)||!cfg.units.length||new Set(cfg.units).size!==cfg.units.length||
      !cfg.units.every(id=>id==='$owner'||Object.hasOwn(meta.units,id)))return null;
   return cfg;
 }catch{return null;}
}
function workbenchOwnedBestowed(meta,cfg,artifactId,unitId){
 if(!cfg||cfg.none)return null;
 const proof=meta.bestowed[cfg.template];
 if(!proof)return null;
 const stem='WB_TEST_'+artifactId,skill={...structuredClone(proof.skill),iname:'SK_'+stem+'_PASSIVE'};
 const buffs=proof.buffs.map((b,i)=>({...structuredClone(b),iname:'BUFF_'+stem+'_P'+(i+1)}));
 skill.s_buffs=buffs.map(b=>b.iname);
 const condition={...structuredClone(proof.condition),iname:'APC_'+stem,units:[...new Set(cfg.units.map(x=>x==='$owner'?unitId:x))]};
 return {proof,skill,buffs,condition};
}
const privateEquipConditionPath='$privateEquipCondition';
function workbenchPrivateEquipConfig(meta,value){
 try{
   const cfg=JSON.parse(value),source=meta?.equip?.[cfg?.source];
   if(!source||Object.keys(cfg).sort().join(',')!=='jobs,source,units')return null;
   const valid=(list,dict,owner=false)=>list===null||Array.isArray(list)&&list.length>0&&new Set(list).size===list.length&&
     list.every(id=>typeof id==='string'&&(owner&&id==='$owner'||Object.hasOwn(dict,id)));
   if(!valid(cfg.jobs,meta.jobs)||!valid(cfg.units,meta.units,true))return null;
   if(!cfg.jobs&&!cfg.units&&!Object.keys(source).some(k=>!['iname','jobs','units'].includes(k)))return null;
   return cfg;
 }catch{return null;}
}
function workbenchOwnedEquipRow(meta,cfg,id,unitId){
 const out={...structuredClone(meta.equip[cfg.source]),iname:id};
 if(cfg.jobs)out.jobs=[...cfg.jobs];else delete out.jobs;
 if(cfg.units)out.units=[...new Set(cfg.units.map(x=>x==='$owner'?unitId:x))];else delete out.units;
 return out;
}
function workbenchPrivateEquipMatch(meta,unit,source,rows,item,condition){
 if(!unit||!source||!item||!condition)return null;
 if(Object.keys(condition).some(k=>!['iname','jobs','units','sex'].includes(k)))return null;
 function resolve(id,original){
   if(meta.jobs[id])return id;
   const cloned=rows?.['Job:'+id],native=meta.jobs[original];
   if(cloned&&native&&typeof id==='string'&&id.startsWith(original)&&JSON.stringify(cloned.equips||[])===JSON.stringify(native.equips||[])&&
      (cloned.origin??null)===(native.origin??null))return original;
   return null;
 }
 const ex=unit.ccsets||[],prior=source.ccsets||[],main=resolve(unit.jobsets?.[0],source.jobsets?.[0]);
 const jobs=[main,...ex.filter(x=>x.m).map((x,i)=>resolve(x.m,prior.filter(y=>y.m)[i]?.m))];
 if(jobs.some(x=>!x))return null;
 const seen=new Set();
 for(let j of jobs)while(j&&meta.jobs[j]&&!seen.has(j)){seen.add(j);j=meta.jobs[j].origin;}
 if(!meta.jobs[main]?.equips?.some(x=>item.cat?.includes(x)))return false;
 if(condition.jobs&&!condition.jobs.some(id=>seen.has(id)))return false;
 if(condition.units&&!condition.units.includes(unit.iname))return false;
 if(condition.sex!==undefined&&(unit.sex??source.sex)!==condition.sex)return false;
 return true;
}
const workbenchMissingHpContext=row=>JSON.stringify([...['type','slot','timing','eff_type','atk_base'].map(k=>row[k]??null),row.eff_dst??0]);
const nativeDirectCounters={
  actions:{type:50,formula:0,label:'Caster actions',phrase:'The more actions self has taken, the higher the power',match:/more (?:own actions|actions self has taken)|own action count/i},
  enemyHits:{type:71,formula:0,label:'Enemy hits taken',phrase:'The more times the target has taken damage, the higher the power',match:/more times the target has taken damage/i},
  debuffs:{type:78,formula:40,label:'Enemy debuffs',per:true,phrase:'The more debuffs the target has, the higher the power',match:/more debuffs|number of debuffs/i},
  koAllies:{type:1,formula:0,rate2:0,label:"KO'd allies",phrase:"The more allies are KO'd, the higher the power",match:/number of KO'd allies|more allies are KO'd/i}
};
const workbenchCounterPath=(key,part)=>'$nativeCounter_'+key+'_'+part;
const workbenchCounterRow=(row,key)=>row?.type===nativeDirectCounters[key].type&&row.formula===nativeDirectCounters[key].formula&&row.dst===0&&row.calc===0&&
 Object.keys(row).sort().join(',')===(key==='koAllies'?'calc,dst,formula,rate1,rate2,type,val1':'calc,dst,formula,rate1,type,val1')&&(key!=='koAllies'||row.rate2===0);
const workbenchCounter=(raw,key)=>(raw.strength||[]).find(r=>workbenchCounterRow(r,key));
function workbenchSetCounter(raw,key,cap,bonus){
 const shape=nativeDirectCounters[key],list=[...(raw.strength||[])],indices=list.flatMap((r,i)=>r.type===shape.type&&r.formula===shape.formula&&r.dst===0&&r.calc===0?[i]:[]);
 if(indices.length>1||indices.some(i=>!workbenchCounterRow(list[i],key)))return false;
 const at=indices[0];
 if(cap>0){const r={type:shape.type,formula:shape.formula,dst:0,calc:0,val1:cap,rate1:bonus,...(key==='koAllies'?{rate2:0}:{})};if(at===undefined)list.push(r);else list[at]=r;}
 else if(at!==undefined)list.splice(at,1);
 if(list.length)raw.strength=list;else if(at!==undefined)delete raw.strength;
 return true;
}
function workbenchValidCounter(base,next,key,proof){
 const row=workbenchCounter(next,key),prior=workbenchCounter(base,key);
 if(JSON.stringify(row)===JSON.stringify(prior))return true;
 if(!proof?.contexts?.[workbenchMissingHpContext(base)]||workbenchMissingHpContext(next)!==workbenchMissingHpContext(base))return false;
 return !row||Number.isSafeInteger(row.val1)&&row.val1>=1&&row.val1<=proof.maxCount&&Number.isSafeInteger(row.rate1)&&row.rate1>=1&&row.rate1<=proof.maxBonus;
}
const workbenchHitTakenRow=r=>r?.type===51&&r.formula===0&&r.dst===0&&r.calc===0&&
  Object.keys(r).sort().join(',')==='calc,dst,formula,rate1,type,val1';
const workbenchHitTaken=row=>(row.strength||[]).find(workbenchHitTakenRow);
function workbenchSetHitTaken(row,cap,bonus){
 const list=[...(row.strength||[])],indices=list.flatMap((r,i)=>workbenchHitTakenRow(r)?[i]:[]);
 if(indices.length>1)return false;
 const at=indices[0];
 if(cap>0){
   const r={type:51,formula:0,dst:0,calc:0,val1:cap,rate1:bonus};
   if(at===undefined)list.push(r);else list[at]=r;
 }else if(at!==undefined)list.splice(at,1);
 if(list.length)row.strength=list;
 else if(at!==undefined)delete row.strength;
 return true;
}
function workbenchValidHitTaken(base,next,proof){
 const row=workbenchHitTaken(next),prior=workbenchHitTaken(base);
 if(JSON.stringify(row)===JSON.stringify(prior))return true;
 if(!proof?.contexts?.[workbenchMissingHpContext(next)]||(!row&&!prior))return false;
 return !row||Number.isSafeInteger(row.val1)&&row.val1>=1&&row.val1<=proof.maxHits&&
   Number.isSafeInteger(row.rate1)&&row.rate1>=1&&row.rate1<=proof.maxBonus;
}

const specialKeys=['atk_base','atk_type','atk_rev','atk_det','eff_type','eff_dst','atk_formula',...Object.keys(workbenchWeights)];
function specialOptions(raw,proof){
 if(![2,3].includes(raw.eff_type)||!Number.isInteger(raw.eff_val)||!Number.isInteger(raw.eff_val1))return [];
 const candidates=(proof||[]).filter(x=>x[0]===raw.type&&
   (x[5].atk_base!==102||raw.slot===x[6].slot&&raw.timing===x[6].timing)&&
   (x[5].atk_base!==104||raw.atk_base===104&&raw.target===x[6].target&&raw.slot===x[6].slot));
 const equivalent=(a,b)=>a[3]===b[3]&&a[4]===b[4]&&specialKeys.every(k=>a[5][k]===b[5][k]);
 const native=[];for(const e of candidates.sort((a,b)=>Number(b[6].slot===raw.slot)-Number(a[6].slot===raw.slot)))if(!native.some(n=>equivalent(n,e)))native.push(e);
 const legacy=workbenchSpecialBases.filter(x=>x[0]===raw.type&&(x[5].atk_base!==104||raw.atk_base===104&&raw.target===42)&&
   (!proof?.length||![102,104].includes(x[5].atk_base))&&!native.some(n=>equivalent(x,n)));
 return [...native,...legacy];
}
// The TEST percentage editor covers a fraction of one resource pool.
// Unresolved bases keep the exact observed pair. These are editor limits.
// BattleCore.ExecuteSkill calls ExecuteSkillAdditional for a valid command log,
 // then requires positive target HP damage. There is no Limit Break/slot gate.
function nativeAdditionalParentEligible(raw,proof,engine){
 if(!raw||!proof)return false;
 if(Object.entries(proof.context).every(([k,v])=>(raw[k]??null)===v))return true;
 return engine?.engineSha256==='1b4df6b4767bbde54add7b11951e2e999eaebe6ea25d7f07a21bb3188c2ee323'&&
   [0,1,7].includes(raw.type)&&(raw.timing??0)===0&&[2,3].includes(raw.eff_type)&&!(raw.eff_dst??0)&&Number.isInteger(raw.atk_base);
}
function specialRankRange(shape,i,template=null){
 if(shape.atk_base===100)return [0,Number.MAX_SAFE_INTEGER,0];
 if([52,53,56,60].includes(shape.atk_base))return [0,100,100];
 const range=template?.[6]?.range;
 if([102,104].includes(shape.atk_base)&&Array.isArray(range)&&range.length===2&&range.every(Number.isSafeInteger)&&range[0]<=range[1])
   return [range[0]+100,range[1]+100,100];
 const value=shape[i?'eff_val1':'eff_val'];
 return [value+(shape.atk_base===102||shape.atk_base===104?100:0),value+(shape.atk_base===102||shape.atk_base===104?100:0),shape.atk_base===102||shape.atk_base===104?100:0];
}
function specialTemplate(source,shape,proof){
 const matching=specialOptions(source,proof).filter(x=>specialKeys.every(k=>shape[k]===x[5][k]));
 return matching.find(x=>x[3]===shape.eff_val&&x[4]===shape.eff_val1)||matching[0];
}
function validSpecialRanks(template,shape){
 return ['eff_val','eff_val1'].every((k,i)=>{
   const [min,max,offset]=specialRankRange({...template[5],eff_val:template[3],eff_val1:template[4]},i,template);
   return Number.isSafeInteger(shape[k])&&shape[k]+offset>=min&&shape[k]+offset<=max;
 });
}
function applySpecialBasis(row,shape){
 for(const k of specialKeys)delete row[k];
 Object.assign(row,shape);
}
const workbenchCastKeys=['ct_type','ct_spd','ct_spd1'];
const workbenchCastName=type=>({1:'Cast',2:'Jump',3:'Charge'})[type]||'Instant';
const workbenchCastFamily=(row,proof)=>[2,3].includes(row?.ct_type)?proof?.[row.ct_type+':'+row.ct_lock]:null;
function workbenchAvailableCast(row,proof){
 return row?.type===1&&row.timing===0&&
   (row.ct_type===1||workbenchCastKeys.every(k=>!Object.hasOwn(row,k))||
    Boolean(workbenchCastFamily(row,proof)&&Number.isSafeInteger(row.ct_spd)&&row.ct_spd>0&&Number.isSafeInteger(row.ct_spd1)&&row.ct_spd1>0))&&
   !Object.keys(row).some(k=>/^ct_spd[2-9]/.test(k));
}
function workbenchCastShape(row){
 return Object.fromEntries(workbenchCastKeys.filter(k=>Object.hasOwn(row,k)).map(k=>[k,row[k]]));
}
function workbenchCastText(shape){
 return [1,2,3].includes(shape.ct_type)?workbenchCastName(shape.ct_type)+' · '+shape.ct_spd+' initial / '+shape.ct_spd1+' max':'Instant';
}
function workbenchValidCast(row,value,proof){
 if(!workbenchAvailableCast(row,proof)||!value||typeof value!=='object'||Array.isArray(value))return false;
 const family=workbenchCastFamily(row,proof);
 if(family)return Object.keys(value).length===3&&value.ct_type===row.ct_type&&
  Number.isSafeInteger(value.ct_spd)&&value.ct_spd>=family.initialMin&&value.ct_spd<=family.initialMax&&
  Number.isSafeInteger(value.ct_spd1)&&value.ct_spd1>=family.maxMin&&value.ct_spd1<=family.maxMax;
 if(!Object.keys(value).length)return true;
 return Object.keys(value).length===3&&value.ct_type===1&&
   [value.ct_spd,value.ct_spd1].every(v=>Number.isSafeInteger(v)&&v>0);
}
function applyWorkbenchCast(row,value){
 for(const field of workbenchCastKeys)delete row[field];
 Object.assign(row,value);
 // Every cast needs a target lock, or the game never enables Confirm.
 // Launcher casts use 1 with a range and 2 for self-only abilities.
 if(!row.ct_type)delete row.ct_lock;
 else if(!row.ct_lock)row.ct_lock=row.range_l>0?1:2;
}
// Native Jobs with an origin may contain a full 15-rank array or inherit the
// absent ranks. An authored TEST subjob can retain its exact origin and
// materialize the inherited rows without modifying the shared Job.
function workbenchNativeInheritedJobCurve(model,record){
 const raw=record?.raw;
 if(record?.table!=='Job'||!raw?.origin||!Array.isArray(raw.ranks)||raw.ranks.length>=15||
    !model.units.some(u=>model.records['Unit:'+u.id]?.raw.jobsets?.slice(1).includes(raw.iname)))return null;
 const read=id=>model.records['Job:'+id]?.raw||model.jobGrowthOrigins?.['Job:'+id];
 const ranks=[];
 for(let i=0;i<15;i++){
   let row=raw,seen=new Set();
   while(row&&!row.ranks?.[i]&&row.origin&&!seen.has(row.iname)){seen.add(row.iname);row=read(row.origin);}
   if(!row?.ranks?.[i])return null;
   ranks.push(structuredClone(row.ranks[i]));
 }
 return ranks;
}
const workbenchNativeJobFieldProofCache=new WeakMap();
function workbenchNativeInheritedJobFields(model,record){
 const curve=workbenchNativeInheritedJobCurve(model,record);if(!curve)return [];
 let proof=workbenchNativeJobFieldProofCache.get(model);
 if(!proof){proof=new Map();for(const r of Object.values(model.records))if(r.table==='Job')for(const f of r.fields){
   if(f.path[0]!=='ranks'||f.path.length!==3||!r.raw.ranks?.[f.path[1]]||!Number.isSafeInteger(f.min)||!Number.isSafeInteger(f.max))continue;
   const k=JSON.stringify(f.path),prior=proof.get(k);if(prior===undefined)proof.set(k,f);else if(prior&&(prior.min!==f.min||prior.max!==f.max))proof.set(k,null);
 }workbenchNativeJobFieldProofCache.set(model,proof);}
 const fields=[],keys=['hp','mp','ap','atk','mag','dex','spd','luk','iniap'];
 for(let i=record.raw.ranks.length;i<curve.length;i++)for(const key of keys){
   const before=curve[i][key];if(!Number.isSafeInteger(before))continue;
   const path=['ranks',i,key],witness=proof.get(JSON.stringify(path));
   if(!witness||before<witness.min||before>witness.max)continue;
   fields.push({...witness,path,before,nativeInheritedJobRank:true});
 }
 return fields;
}
const privateLauncherModels=new Map();
// Request-local max-build projection: verify the native route before accepting the edited result.
function formationAuthoredUpgrade(model,receiver,key,upgrade){
 const source=model.records[key],owner=model.records[upgrade?.carrier],unit=model.records['Unit:'+receiver.id]?.raw,
       board=model.records['UnitAbilityBoard:'+receiver.id]?.raw;
 if(!source||!owner||!unit||!board||!receiver.records.includes(key)||!receiver.records.includes(upgrade.carrier)||
    source.raw.type!==1||source.raw.timing!==0||![1,2].includes(source.raw.slot)||
    owner.raw.type!==3||owner.raw.timing!==1||owner.raw.eff_type!==0||!owner.raw.replace?.length)return false;
 const direct=n=>n?.panel_effect_type===1&&n.applicable_job===1&&n.get_job===1&&n.unlock_type===4&&Number.isSafeInteger(n.need_level);
 const grant=board.panels.find(n=>direct(n)&&n.value===source.id);
 if(!grant||receiver.records.some(k=>model.records[k]?.raw.replace?.some(p=>p.skill_base===source.id||p.skill_after===source.id)))return false;
 if(upgrade.route==='EX'){
   const grantCarrier=Number.isInteger(upgrade.panel)&&board.panels[upgrade.panel];
   return owner.raw.slot===9&&owner.raw.target===0&&direct(grantCarrier)&&grantCarrier.value===owner.id&&grant.need_level<=grantCarrier.need_level;
 }
 if(upgrade.route==='Dream'){
   const set=model.records['UnitExStarSkillSet:'+unit.ex_star?.skill_set_id]?.raw;
   if(owner.raw.slot!==3||owner.raw.target!==0||!set?.skills?.length||upgrade.tier!==set.skills.length)return false;
   return Boolean(model.records['UnitExStarSkill:'+set.skills[upgrade.tier-1]]?.raw.skills?.includes(owner.id));
 }
 if(upgrade.route==='Mastery')return owner.raw.slot===7&&unit.mstskl?.length===upgrade.rank&&unit.mstskl.at(-1)===owner.id;
 return false;
}
function formationCleanseRecord(model,action,next,lane,source,link,copy){
 const template=model.nativeHealCleanse?.[source],custom=source==='$customCleanseDebuffs'?'debuff':
   source==='$customCleanseStatuses'?'status':'';
 if(!template&&!custom)return null;
 if(link===source&&template&&!copy)return template.raw;
 if(copy?.kind!=='ownedCleanse'||copy.source!==source||!copy.row)return null;
 const family=template?.family||custom,row=copy.row;
 if(link!=='BUFF_'+next.iname+'_CLEANSE_'+(family==='debuff'?'DEBUFF':'STATUS')||row.iname!==link||![1,2].includes(row.timing))return null;
 const heals=(action[lane]||[]).map(id=>model.records['Buff:'+id]?.raw).filter(b=>b&&
   Array.from({length:8},(_,i)=>i+1).some(n=>b['type'+n]===1&&[11,12].includes(b['calc'+n])));
 if(!heals.length||heals.some(b=>(b.chktgt??0)!==row.chktgt||(b.chktiming??1)!==row.chktiming||
     JSON.stringify(b.conds||[])!==JSON.stringify(row.conds||[])))return null;
 const types=[];
 for(let n=1;n<=8;n++){
   if(!Object.hasOwn(row,'type'+n))continue;
   if(n!==types.length+1||!Number.isSafeInteger(row['type'+n])||!Number.isSafeInteger(row['calc'+n]))return null;
   types.push(JSON.stringify([row['type'+n],row['calc'+n]]));
 }
 if(!types.length||Object.keys(row).some(k=>!['iname','timing','chktgt','chktiming','conds'].includes(k)&&!/^(type|calc)[1-8]$/.test(k)))return null;
 if(template){
   const wanted=Array.from({length:8},(_,i)=>i+1).filter(n=>Object.hasOwn(template.raw,'type'+n))
      .map(n=>JSON.stringify([template.raw['type'+n],template.raw['calc'+n]]));
   return JSON.stringify(wanted)===JSON.stringify(types)?row:null;
 }
 const options=new Set();
 for(const t of Object.values(model.nativeHealCleanse||{})){
   if(t.family!==family)continue;
   const n=Array.from({length:8},(_,i)=>i+1).filter(i=>Object.hasOwn(t.raw,'type'+i));
   if(family==='status'&&t.label.split(', ').length!==n.length)continue;
   for(const i of n)if(t.raw['type'+i]!==140)options.add(JSON.stringify([t.raw['type'+i],t.raw['calc'+i]]));
 }
 return new Set(types).size===types.length&&types.every(x=>options.has(x))?row:null;
}
function formationExperimentalRows(model,action,source,link,copy){
 if(copy?.kind!=='experimentalCatalog'||copy.source!==source||typeof workbenchExperimentalEffect!=='function')return null;
 const prefix='BUFF_WB_TEST_'+action.iname.toUpperCase()+'_';
 if(typeof link!=='string'||!link.startsWith(prefix)||!/^[1-9]\d*$/.test(link.slice(prefix.length)))return null;
 const u=new URL('http://127.0.0.1:4200/_offline/wotv-record-workbench/template-search');
 u.searchParams.set('experiment',source);u.searchParams.set('revision',model.revision);
 const pkg=workbenchExperimentalEffect(u,(_,body)=>JSON.parse(body),source);
 if(!pkg?.nodes?.length||pkg.missing.length||pkg.root!=='Buff:'+source||!copy.row)return null;
 const owned=new Map([[pkg.root,link]]),out={};
 let counter=0;
 for(const n of pkg.nodes)if(n.table!=='BuffCustomCondition'&&!owned.has(n.table+':'+n.id))owned.set(n.table+':'+n.id,link+'_R'+(++counter));
 for(const n of pkg.nodes){
   if(n.table!=='Buff')continue;
   const key='Buff:'+n.id,id=owned.get(key),expected={...structuredClone(n.raw),iname:id};
   if(key===pkg.root){
     for(const [k,v] of Object.entries(copy.row)){
       if(/^(?:val[1-8]1?|turn|turn_count|rate)$/.test(k)&&Object.hasOwn(expected,k)&&Number.isSafeInteger(v)&&
          v>=(k.startsWith('val')?-99999:0)&&v<=(k==='rate'?200:99999))expected[k]=v;
     }
   }
   for(const e of n.edges){const parent=e.path.slice(0,-1).reduce((x,k)=>x?.[k],expected);if(!parent||!owned.has(e.to))return null;parent[e.path.at(-1)]=owned.get(e.to);}
   const normalize=o=>JSON.stringify(o,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
      Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
   if(key===pkg.root&&normalize(copy.row)!==normalize(expected))return null;
   out[id]=expected;
 }
 return out[link]?out:null;
}
function formationTestUnitName(name){return String(name||'').trim().replace(/(?:\s*\(TEST\))+$/i,'').trimEnd()+' (TEST)';}

function formationOwnedGearGrantProvider(model,receiver,grant){
 const fail=()=>{throw Error('The private equipment grant could not be verified against the pinned Launcher record.');};
 const source=model.records['Artifact:'+receiver.tmr],donor=model.records[grant?.source],raw=grant?.raw,item=grant?.item;
 const original=source?.raw.skl1?.[0],baseSkill=model.records['Skill:'+original];
 const five=(row,id)=>[1,2,3,4,5].every(n=>Array.isArray(row?.['skl'+n])&&row['skl'+n].length===1&&row['skl'+n][0]===id);
 const identity=(id,stem)=>typeof id==='string'&&typeof stem==='string'&&id.startsWith(stem)&&/^[1-9][0-9]*$/.test(id.slice(stem.length));
 const normalized=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
 if(!source||source.raw.trust!==1||grant.artifact!==receiver.tmr||grant.original!==original||!five(source.raw,original)||
    donor?.table!=='Skill'||donor.id===original||donor.raw.slot!==baseSkill?.raw.slot||donor.raw.type!==baseSkill?.raw.type||
    !model.units.some(u=>five(model.records['Artifact:'+u.tmr]?.raw,donor.id))||
    !raw||!item||!identity(item.iname,receiver.tmr)||!identity(raw.iname,original)||!five(item,raw.iname)||
    raw.slot!==donor.raw.slot||raw.type!==donor.raw.type||raw.replace?.length||
    ['s_buffs','t_buffs'].some(l=>normalized(raw[l])!==normalized(donor.raw[l]))||
    typeof grant.name!=='string'||grant.name.length>320||typeof grant.wording!=='string'||grant.wording.length>12000)fail();
 const exempt=new Set(['iname','status','skl1','skl2','skl3','skl4','skl5']);
 for(const k of new Set([...Object.keys(source.raw),...Object.keys(item)]))
   if(!exempt.has(k)&&normalized(item[k])!==normalized(source.raw[k]))fail();
 if(item.status?.length!==source.raw.status?.length)fail();
 for(let i=0;i<item.status.length;i++){
   if(!item.status[i]||Object.keys(item.status[i]).sort().join('|')!==Object.keys(source.raw.status[i]).sort().join('|'))fail();
   for(const [stat,value] of Object.entries(item.status[i])){
     if(value===source.raw.status[i][stat])continue;
     const f=source.fields.find(x=>JSON.stringify(x.path)===JSON.stringify(['status',i,stat]));
     if(!f||!Number.isSafeInteger(value)||!Number.isSafeInteger(f.min)||!Number.isSafeInteger(f.max)||value<f.min||value>f.max)fail();
   }
 }
 return tables=>{
   const unit= tables.unitRecords.find(u=>u.id===receiver.id),canonical=tables.equipment[receiver.tmr];
   if(!unit||!canonical?.data?.trust||!canonical.abilityIds?.includes(original))fail();
   const gear=structuredClone(unit.formationTestTmr||canonical),skills={...tables.skills},effects={...tables.effects};
   gear.data.status=structuredClone(item.status);
   for(let n=1;n<=5;n++)gear.data['skl'+n]=[raw.iname];
   gear.abilityIds=gear.abilityIds.map(id=>id===original?raw.iname:id);
   for(const id of [...(raw.s_buffs||[]),...(raw.t_buffs||[])]){
     const native=model.records['Buff:'+id];if(native?.table!=='Buff')fail();
     effects[id]={...effects[id],id,name:native.name||id,data:structuredClone(native.raw)};
   }
   skills[raw.iname]={id:raw.iname,name:grant.name,description:grant.wording,data:structuredClone(raw),
     effectIds:{self:[...(raw.s_buffs||[])],target:[...(raw.t_buffs||[])]}};
   const projected={...unit,formationTestTmr:gear,formationCostIds:[...new Set([...(unit.formationCostIds||unit.formationDraftActions||[]),raw.iname])]};
   return {...tables,privateTest:true,skills,effects,unitRecords:tables.unitRecords.map(u=>u===unit?projected:u)};
 };
}

function formationKitEditorGraphProvider(model,receiver,graph){
 const {rows,unitKey,names,active}=graph||{};
 const allowedTable=new Set(['Unit','Skill','Buff','Job','Artifact','SkillExc','BuffCustomCondition','UnitAbilityBoard',
   'UnitExStarSkill','UnitExStarSkillSet','UnitExStar','UnitAwakeRecipe','UnitAwakeCondition','UnitExStarLvup','UnitExStarReincarnation','ArtifactEquipCondition','ArtifactPassivesCondition']);
 const isId=s=>typeof s==='string'&&/^[A-Za-z0-9_]{1,160}$/.test(s);
 const validObject=x=>x&&typeof x==='object'&&!Array.isArray(x);
 if(!validObject(rows)||Object.keys(rows).length>1600||!validObject(names)||!Array.isArray(active)||active.length>512||
    typeof unitKey!=='string'||!unitKey.startsWith('Unit:'+receiver.id)||!rows[unitKey]||!isId(rows[unitKey].iname))
   throw Error('The Workbench sent an incomplete TEST record graph.');
 for(const [key,row] of Object.entries(rows)){
   const i=key.indexOf(':');
   if(!allowedTable.has(key.slice(0,i))||!validObject(row)||!isId(row.iname)||key.slice(i+1)!==row.iname)
     throw Error('Invalid saved record identity in the Workbench graph.');
 }
 const unitRow=rows[unitKey],sourceUnit=model.records['Unit:'+receiver.id]?.raw;
 return tables=>{
   const base=tables.unitRecords.find(u=>u.id===receiver.id);if(!base)return {...tables,privateTest:true};
   const skills={...tables.skills},effects={...tables.effects};
   const unit={...base,name:formationTestUnitName(
       typeof graph.unitName==='string'&&graph.unitName.trim()?graph.unitName.slice(0,320):base.name),
     formationWorkbenchReport:true,formationTestStats:{},
     formationDraftActions:[],formationDraftOriginals:[],resolvedAbilityIds:{...base.resolvedAbilityIds},formationReactionBaseProof:model.nativeReactionBaseProof};
   // A maximum-level Formation uses the reachable EX main job. Project its
   // independently authored native mobility delta without replacing the Unit's
   // own mov/jmp baseline (some native units have an additional innate offset).
   const currentMainJob=row=>[...(row?.ccsets||[])].reverse().find(x=>x?.m)?.m||row?.jobsets?.[0];
   const originalMain=currentMainJob(sourceUnit),testMain=currentMainJob(unitRow);
   const originalJob=model.records['Job:'+originalMain],testJob=rows['Job:'+testMain];
   if(originalJob&&testJob&&testMain!==originalMain&&testMain.startsWith(originalMain)&&
      /^[1-9][0-9]*$/.test(testMain.slice(originalMain.length))){
     const mobility={};
     for(const [native,stat] of [['move','mov'],['jump','jmp']]){
       const before=originalJob.raw[native],after=testJob[native];
       if(before===after)continue;
       const field=originalJob.fields.find(f=>f.path.length===1&&f.path[0]===native);
       const pinned=sourceUnit?.status?.at(-1)?.[stat];
       if(!field||field.before!==before||!Number.isSafeInteger(after)||after<field.min||after>field.max||
          !Number.isSafeInteger(pinned)||base.statsByTier?.at(-1)?.[stat]!==pinned)
         throw Error('Unmatched native TEST main-job mobility: '+native);
       mobility[stat]={before,after,source:originalMain};
     }
     if(Object.keys(mobility).length)unit.formationTestJobMobility=mobility;
   }
   // The native editor already calculates max job ranks and subjob weights.
   // Transfer only proven, individually owned Job deltas to Formation. Keep
   // rank origins and unrelated shared jobs unchanged, and reconcile the
   // pinned native coefficient against the existing historical baseline.
   const originalJobIds=[sourceUnit?.ccsets?.find(x=>x?.m)?.m,...(sourceUnit?.jobsets||[]).slice(1)];
   const editedJobIds=[unitRow.ccsets?.find(x=>x?.m)?.m,...(unitRow.jobsets||[]).slice(1)];
   const archiveJobs=permanentJobData.records[receiver.id]?.jobs;
   const nativeJob=id=>model.records['Job:'+id]?.raw||model.jobGrowthOrigins?.['Job:'+id];
   const growthRow=(id,idx)=>{const seen=new Set();while(id&&!seen.has(id)){seen.add(id);const raw=nativeJob(id);if(!raw)return null;if(raw.ranks?.[idx])return {id,values:raw.ranks[idx]};id=raw.origin;}return null;};
   const growth={};
   if(originalJobIds.length===3&&editedJobIds.length===3&&archiveJobs?.length===3){
     for(const [i,id] of originalJobIds.entries()){
       const nextId=editedJobIds[i],source=model.records['Job:'+id],next=rows['Job:'+nextId];
       if(!source||!next||nextId===id||!nextId.startsWith(id)||!/^[1-9][0-9]*$/.test(nextId.slice(id.length)))continue;
       const idx=i?14:9,originalRank=growthRow(id,idx),archived=archiveJobs[i],weight=i?source.raw.sub_rate:100,nextWeight=i?next.sub_rate:100;
       if(!originalRank||archived.rankJob!==originalRank.id||archived.weight!==weight)continue;
       const inheritedFields=workbenchNativeInheritedJobFields(model,source);
       const valid=(path,before,after)=>{const f=[...source.fields,...inheritedFields].find(x=>JSON.stringify(x.path)===JSON.stringify(path));return f&&f.before===before&&Number.isSafeInteger(after)&&after>=f.min&&after<=f.max;};
       if(nextWeight!==weight&&!valid(['sub_rate'],weight,nextWeight))continue;
       for(const stat of permanentJobStatKeys){
         const before=originalRank.values[stat],after=next.ranks?.[idx]?.[stat]??before;
         if(!Number.isSafeInteger(before)||archived.values[stat]!==before||!Number.isSafeInteger(after)||
            (before!==after&&!valid(['ranks',idx,stat],before,after)))continue;
         const delta=after*nextWeight-before*weight;
         if(delta)growth[stat]=(growth[stat]||0)+delta;
       }
     }
   }
   if(Object.keys(growth).length)unit.formationTestJobGrowth=growth;
   for(const [key,raw] of Object.entries(rows)){
     if(!key.startsWith('Buff:'))continue;
     const label=typeof names[raw.iname]==='string'?names[raw.iname].slice(0,320):raw.iname;
     effects[raw.iname]={id:raw.iname,name:label,description:'',data:raw};
   }
   const linkedSkills=new Set();
   for(const [key,buff] of Object.entries(rows))if(key.startsWith('Buff:')){
     for(let i=1;i<=8;i++){
       const id=buff['id'+i];if(isId(id)&&rows['Skill:'+id])linkedSkills.add(id);
     }
   }
   for(const id of linkedSkills){
     const raw=rows['Skill:'+id];
     skills[id]={id,name:typeof names[id]==='string'?names[id].slice(0,320):id,description:'',data:raw,
       effectIds:{self:Array.isArray(raw.s_buffs)?raw.s_buffs.filter(isId):[],target:Array.isArray(raw.t_buffs)?raw.t_buffs.filter(isId):[]}};
   }
   // Independently copied child Skills are dependency records, never extra learned actions.
   // Make the raw linked effects reachable to report rendering without granting a new slot.
   for(const [key,raw] of Object.entries(rows)){
     if(!key.startsWith('Skill:')||!isId(raw.iname)||skills[raw.iname])continue;
     const label=typeof names[raw.iname]==='string'?names[raw.iname].slice(0,320):raw.iname;
     skills[raw.iname]={id:raw.iname,name:label,description:'',data:raw,
       effectIds:{self:Array.isArray(raw.s_buffs)?raw.s_buffs.filter(isId):[],target:Array.isArray(raw.t_buffs)?raw.t_buffs.filter(isId):[]}};
   }
   const additionalActions=graph.nativeAdditionalActions||[];
   if(!Array.isArray(additionalActions)||additionalActions.length>64)throw Error('Invalid linked native action graph.');
   const canonical=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
   for(const link of additionalActions){
     const proof=model.nativeLinkedAdditionalActions?.templates?.[link?.template],parent=rows['Skill:'+link?.parent],
       child=rows['Skill:'+link?.child],extension=rows['SkillExc:'+link?.extension];
     const stem=link?.parent?.replace(/^SK_/,'');
     if(!proof||!parent||!child||!extension||!active.some(x=>x.edited&&x.id===link.parent)||
       link.child!=='SK_'+stem+'_EXTRA1'||link.extension!=='SKE_'+stem+'_EXTRA1'||
       !nativeAdditionalParentEligible(parent,proof,model.nativeReactionBaseProof)||
       ![child.eff_val,child.eff_val1].every(v=>Number.isSafeInteger(v)&&v>=proof.range[0]&&v<=proof.range[1])||
       canonical(child)!==canonical({...proof.child,iname:link.child,eff_val:child.eff_val,eff_val1:child.eff_val1})||
       canonical(extension)!==canonical({...proof.extension,iname:link.extension,add_skill:link.child})||
       !(parent.strength||[]).some(x=>canonical(x)===canonical({...proof.parentStrength,exc:link.extension})))
       throw Error('The linked native additional action is incomplete.');
     skills[link.child]={id:link.child,name:proof.name,description:proof.description,data:child,effectIds:{self:[],target:[]}};
   }
   const slots=[...(base.archive?.abilityIds||base.abilityIds||[]),...(base.formationAbilityIds?.mainActives||[]),base.formationAbilityIds?.limit].filter(isId);
   for(const entry of active){
     if(!entry?.edited||!isId(entry.id)||!isId(entry.original))continue;
     const raw=rows['Skill:'+entry.id];if(!raw)continue;
     let original=entry.original;
     const binding=entry.assignment;
     if(binding){
       const sourceBoard=model.records['UnitAbilityBoard:'+receiver.id]?.raw?.panels||[];
       const testBoard=rows['UnitAbilityBoard:'+unitRow.iname]?.panels||[];
       const before=sourceBoard.find(p=>p.panel_id===binding.panel),after=testBoard.find(p=>p.panel_id===binding.panel);
       const anchor=before&&model.records['Skill:'+before.value];
       const proof=typeof boardSourceProof==='function'&&!receiver.records.includes(entry.source)?boardSourceProof(model,receiver.id,entry.original):null;
       const lazy=proof&&typeof readWorkbenchArtifactGrantRecords==='function'?readWorkbenchArtifactGrantRecords():null;
       const donor=model.records[entry.source]||lazy?.[entry.source];
       const special=model.nativeSpecialTemplates?.[entry.source];
       const prefix=binding.external?binding.before:donor?.id;
       if(!before||!after||before.panel_effect_type!==1||after.panel_effect_type!==1||
          before.value!==binding.before||after.value!==entry.id||!anchor||!donor||entry.source!=='Skill:'+donor.id||entry.original!==donor.id||
          raw.slot!==anchor.raw.slot||raw.type!==anchor.raw.type||raw.slot!==donor.raw.slot||raw.type!==donor.raw.type||
          !prefix||!entry.id.startsWith(prefix)||!/^[1-9]\d*$/.test(entry.id.slice(prefix.length))||
          (!receiver.records.includes(entry.source)&&!proof&&!special))
         throw Error('Invalid native TEST ability assignment.');
       original=binding.before;
       // Install the exact lazy donor dependencies in this request-local
       // projection, not in shared tables or the recipient's learned slots.
       if(proof&&lazy)for(const address of proof.records){
         const record=lazy[address];if(!record)continue;
         const prior=record.raw,id=record.id;
         if(record.table==='Buff'){
           const condition=lazy['BuffCustomCondition:'+id]?.raw;
           effects[id]={id,name:record.name,description:'',data:prior,...(condition?{conditions:condition}:{})};
         }else if(record.table==='Skill'&&!skills[id]){
           skills[id]={id,name:record.name,description:record.fields.find(f=>f.kind==='text'&&f.table==='SkillExpr')?.before||'',data:prior,
             effectIds:{self:prior.s_buffs||[],target:prior.t_buffs||[]}};
         }
       }
     }else if(!receiver.records.includes(entry.source))continue;
     const text=typeof entry.wording==='string'?entry.wording.slice(0,12000):'';
     const label=typeof entry.name==='string'&&entry.name.trim()?entry.name.slice(0,320):entry.id;
     // No mechanical inference or archive equivalence check: this is the directly saved TEST row.
     skills[entry.id]={id:entry.id,name:label,description:text,data:raw,
       effectIds:{self:Array.isArray(raw.s_buffs)?raw.s_buffs.filter(isId):[],target:Array.isArray(raw.t_buffs)?raw.t_buffs.filter(isId):[]}};
     const lineage=new Set(binding?[original,base.resolvedAbilityIds?.[original]].filter(isId):[entry.original,...(Array.isArray(entry.versions)?entry.versions.filter(isId):[])]);
     for(const id of slots)if(lineage.has(id)||lineage.has(base.resolvedAbilityIds?.[id]))unit.resolvedAbilityIds[id]=entry.id;
     if(binding)unit.resolvedAbilityIds[original]=entry.id;
     unit.formationDraftActions.push(entry.id);unit.formationDraftOriginals.push(original);
   }
   for(const link of additionalActions){
     const parent=skills[link.parent],child=skills[link.child];
     if(!parent||!child)throw Error('Missing linked action projection.');
     (parent.workbenchLinkedAdditional??=[]).push({id:child.id,name:child.name,initial:child.data.eff_val,maximum:child.data.eff_val1});
   }
   const assignments=graph.boardAssignments||[];
   if(!Array.isArray(assignments)||assignments.length>512)throw Error('Invalid native board assignments.');
   const sourcePanels=model.records['UnitAbilityBoard:'+receiver.id]?.raw?.panels||[];
   const testPanels=rows['UnitAbilityBoard:'+unitRow.iname]?.panels||sourcePanels;
   const {latest}=workbenchUpgradeResolver(model,receiver),seenPanels=new Set();
   for(const bind of assignments){
     if(!bind||!Number.isInteger(bind.panel)||seenPanels.has(bind.panel))throw Error('Invalid TEST board assignment identity.');
     seenPanels.add(bind.panel);
     const before=sourcePanels.find(p=>p.panel_id===bind.panel),after=testPanels.find(p=>p.panel_id===bind.panel);
     const source=model.records['Skill:'+bind.before],donor=model.records['Skill:'+bind.after];
     if(!before||!after||before.panel_effect_type!==1||after.panel_effect_type!==1||before.value!==bind.before||after.value!==bind.after||
        bind.before===bind.after||!source||!donor||!receiver.records.includes('Skill:'+bind.after)||
        donor.raw.slot!==source.raw.slot||donor.raw.type!==source.raw.type)
       throw Error('Invalid native TEST slot assignment.');
     const resolvedId=latest(bind.after),record=model.records['Skill:'+resolvedId]||donor,raw=record.raw;
     if(raw.slot!==source.raw.slot||raw.type!==source.raw.type)throw Error('Invalid native upgrade role for TEST assignment.');
     for(const id of [...(raw.s_buffs||[]),...(raw.t_buffs||[])]){
       const effect=model.records['Buff:'+id];if(!effect)continue;
       const condition=model.records['BuffCustomCondition:'+id]?.raw;
       effects[id]={id,name:effect.name,description:'',data:effect.raw,...(condition?{conditions:condition}:{})};
     }
     skills[record.id]={...(skills[record.id]||{}),id:record.id,name:record.name,
       description:record.fields.find(f=>f.kind==='text'&&f.table==='SkillExpr')?.before||skills[record.id]?.description||'',data:raw,
       effectIds:{self:raw.s_buffs||[],target:raw.t_buffs||[]}};
     const lineage=new Set([bind.before,latest(bind.before),base.resolvedAbilityIds?.[bind.before]].filter(isId));
     for(const id of slots)if(lineage.has(id)||lineage.has(base.resolvedAbilityIds?.[id]))unit.resolvedAbilityIds[id]=record.id;
     unit.resolvedAbilityIds[bind.before]=record.id;
     if(!unit.formationDraftActions.includes(record.id))unit.formationDraftActions.push(record.id);
     if(!unit.formationDraftOriginals.includes(bind.before))unit.formationDraftOriginals.push(bind.before);
   }
   const origin=sourceUnit?.status?.at(-1),edited=unitRow.status?.at(-1);
   if(origin&&edited&&base.statsByTier?.length){
     for(const [stat,value] of Object.entries(edited)){
       const before=origin[stat];
       if(value===before||!Number.isSafeInteger(value)||!Number.isSafeInteger(before)||
          !(permanentJobStatKeys.includes(stat)||['def','mnd'].includes(stat)||Object.hasOwn(permanentResLabels,stat)))continue;
       if(unit.statsByTier===base.statsByTier)unit.statsByTier=structuredClone(base.statsByTier);
       unit.statsByTier.at(-1)[stat]=value;
       if(permanentJobStatKeys.includes(stat))unit.formationTestStats[stat]={before,after:value};
     }
   }
    const nativeOnlyGear={};
    if(graph.ordinaryGear?.length){
      if(!Array.isArray(graph.ordinaryGear)||graph.ordinaryGear.length>100)throw Error('Invalid private ordinary equipment graph.');
      const overrides={},normalized=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
      for(const entry of graph.ordinaryGear){
        const id=entry?.source,copy=entry?.copy,source=workbenchOrdinaryArtifactRecord(id),actual=rows['Artifact:'+copy];
        if(!isId(id)||!isId(copy)||!source?.eligibleUnits?.includes(receiver.id)||!actual||overrides[id]||!copy.startsWith(id)||!/^[1-9][0-9]*$/.test(copy.slice(id.length))||source.copySuffixBlocks.includes(copy))throw Error('Invalid independent TEST equipment identity.');
        const expected={...structuredClone(source.raw),iname:copy},ownedGrants=new Map();
        for(const group of source.grantGroups||[]){
          // The authored trigger is rank ordinal zero; native grant paths remain source-relative.
          const values=group.paths.map(path=>actual[path[0]]?.[path[1]+(entry.trigger?1:0)]);
          if(values.every(v=>v===group.grant))continue;
          const target=values[0],record=source.grantRecords?.['Skill:'+group.grant],owned=rows['Skill:'+target];
          if(!isId(target)||!record||!owned||!target.startsWith(group.grant)||!/^[1-9][0-9]*$/.test(target.slice(group.grant.length))||
            record.copySuffixBlocks?.includes(target)||values.some(v=>v!==target)||owned.type!==record.raw.type||owned.slot!==record.raw.slot)
            throw Error('Invalid private equipment grant binding.');
          for(const [rank,ordinal] of group.paths)expected[rank][ordinal]=target;
          // A native Skill may be shared by several equipment ranks. Its TEST
          // identity is scoped to just the edited item grant group.
          for(const buff of [...(owned.s_buffs||[]),...(owned.t_buffs||[])]){
            const native=source.grantRecords?.['Buff:'+buff];
            if(!rows['Buff:'+buff]&&!native&&!effects[buff])throw Error('Missing native equipment grant effect.');
            if(native&&!effects[buff])effects[buff]={id:buff,name:native.name,description:'',data:native.raw};
          }
          const text=record.fields.find(f=>f.kind==='text'&&f.table==='SkillExpr')?.before||'';
          skills[target]={...(skills[group.grant]||{}),id:target,name:record.name,description:text,data:owned,formationPrivateGearGrant:true,effectIds:{self:[...(owned.s_buffs||[])],target:[...(owned.t_buffs||[])]}};
          ownedGrants.set(target,owned);
        }
        for(const field of source.fields){if(field.kind==='reference')continue;
          if(field.path[0]==='$artifactAsset'){
          if(actual.asset!==source.raw.asset&&!field.choices.some(c=>JSON.parse(c.value).asset===actual.asset))throw Error('Invalid native equipment appearance.');
          expected.asset=actual.asset;continue;
        }
          const [,tier,stat]=field.path,value=actual.status?.[tier]?.[stat];
          if(!Number.isSafeInteger(value)||value<field.min||value>field.max)throw Error('Invalid TEST item stat: '+stat);
          expected.status[tier][stat]=value;
        }
        if(entry.trigger){
          const cfg=workbenchGearTriggerConfig(entry.trigger),own=workbenchOwnedGearTrigger(copy,unitRow.iname,cfg);
          if(!workbenchAttachGearTrigger(expected,own)||Object.entries(own.rows).some(([key,row])=>normalized(rows[key])!==normalized(row)))
            throw Error('The TEST equipment trigger does not match its saved records.');
          const native=own.rows['Skill:'+own.passive],child=own.rows['Skill:'+own.child];
          skills[own.passive]={id:own.passive,name:'After non-damaging action: Accuracy',description:workbenchGearTriggerText(cfg),data:native,formationPrivateGearGrant:true,effectIds:{self:[own.wrapper],target:[]}};
          skills[own.child]={id:own.child,name:'Accuracy field',data:child,effectIds:{self:[],target:[own.buff]}};
          for(const bid of [own.wrapper,own.buff])effects[bid]={id:bid,name:bid===own.wrapper?'After non-damaging action':'Accuracy Up',description:'',data:own.rows['Buff:'+bid]};
          ownedGrants.set(own.passive,native);
        }
        if(normalized(actual)!==normalized(expected))throw Error('Unexpected changes to the independent TEST item.');
        const original=tables.equipment[id],rankAbilities=raw=>[...(raw.skl6||raw.skl5||raw.skl4||raw.skl3||raw.skl2||raw.skl1||[])];
        if(!original||!isBuildEquipment(original))nativeOnlyGear[id]={id,name:source.name,displayName:source.name,data:structuredClone(source.raw),abilityIds:rankAbilities(source.raw),formationTestOwner:receiver.id,formationTestEquipEligibility:true};
        const item=nativeOnlyGear[id]||original,equipped={...structuredClone(item),data:structuredClone(actual),abilityIds:rankAbilities(actual)};
        if(ownedGrants.size){
          const sourceExpansion=tables.rules.gear[id]||[];
          const ranks=[actual.skl1||[],rankAbilities(actual)];
          equipped.formationTestGearExpansion=ranks.map((rank,tier)=>rank.map((sid,ordinal)=>{
            const own=ownedGrants.get(sid);
            if(!own){
              const entry=sourceExpansion[tier]?.[ordinal];
              if(entry?.[0]===sid)return structuredClone(entry);
            }
            const native=own||source.grantRecords?.['Skill:'+sid]?.raw;
            if(!native)throw Error('Missing exact native gear-grant source.');
            const targetBuffs=[...(native.t_buffs||[])],entries=[];
            for(const bid of [...(native.s_buffs||[]),...targetBuffs]){
              const buff=rows['Buff:'+bid]||source.grantRecords?.['Buff:'+bid]?.raw||effects[bid]?.data;
              if(!buff)throw Error('Missing private equipment effect.');
              const conditional=buff.type1===547||!([3,6].includes(native.type))||!!(buff.turn||buff.turn_count||buff.conds?.length||buff.continues?.length||buff.chktiming||buff.chktgt||buff.timing);
              for(let n=1;n<=8;n++){
                const type=buff['type'+n],calc=buff['calc'+n],value=buff['val'+n+'1']??buff['val'+n]??null;
                if(Number.isInteger(type)&&Number.isInteger(calc))entries.push([type,calc,Number.isFinite(value)?value:null,conditional,bid]);
              }
            }
            return [sid,entries,targetBuffs];
          }));
        }
        equipped.formationTestArtifactId=actual.iname;equipped.formationTestOwner=receiver.id;equipped.formationTestEquipEligibility=true;equipped.displayName=source.name+' (TEST)';
        const appearance=source.fields.find(f=>f.path[0]==='$artifactAsset')?.choices.find(c=>JSON.parse(c.value).asset===actual.asset);
        if(appearance&&(actual.asset!==source.raw.asset||!original))equipped.formationTestAppearanceSource=appearance.source;
        overrides[id]=equipped;
      }
      if(Object.keys(overrides).length)unit.formationTestEquipment=overrides;
    }
    let projected={...tables,privateTest:true,skills,effects,equipment:{...tables.equipment,...nativeOnlyGear},unitRecords:tables.unitRecords.map(u=>u===base?unit:u)};
    if(graph.itemGrant){
      let grant=graph.itemGrant;
      if(graph.itemCondition||graph.itemPassive){
        const clean=structuredClone(grant.item),original=model.records['Artifact:'+receiver.tmr]?.raw;
        if(graph.itemCondition)clean.equip=original.equip;
        if(graph.itemPassive){for(let n=1;n<=5;n++)clean['skl'+n]=clean['skl'+n].slice(1);if(original.passives_condition)clean.passives_condition=original.passives_condition;else delete clean.passives_condition;}
        grant={...grant,item:clean};
      }
      projected=formationOwnedGearGrantProvider(model,receiver,grant)(projected);
    }
    if(graph.itemCondition){
      const attr=graph.itemCondition,meta=model.nativeItemAttributes,src=model.records['Artifact:'+receiver.tmr]?.raw;
      const actual=rows['Artifact:'+unitRow.trust],cond=actual&&rows['ArtifactEquipCondition:'+actual.equip];
      const cfg=workbenchPrivateEquipConfig(meta,attr.config);
      const normalized=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
      if(!cfg||!src||src.trust!==1||!actual||actual.trust!==1||attr.artifact!==receiver.tmr||
         actual.iname!==unitRow.trust||!actual.iname.startsWith(receiver.tmr)||actual.equip!=='AEC_WB_TEST_'+actual.iname||
         !cond||normalized(cond)!==normalized(workbenchOwnedEquipRow(meta,cfg,actual.equip,unitRow.iname))||
         normalized(actual.cat)!==normalized(src.cat))throw Error('Private equipment restriction does not match the pinned native item.');
      const member=projected.unitRecords.find(u=>u.id===receiver.id),canonical=tables.equipment[receiver.tmr];
      if(!member||!canonical)throw Error('Private TMR restriction has no canonical item.');
      const gear=structuredClone(member.formationTestTmr||canonical);
      gear.data.status=structuredClone(actual.status);gear.data.equip=actual.equip;
      gear.formationTestEquipEligibility=workbenchPrivateEquipMatch(meta,unitRow,sourceUnit,rows,actual,cond);
      gear.formationTestEquipCondition=cond;
      projected={...projected,unitRecords:projected.unitRecords.map(u=>u===member?{...member,formationTestTmr:gear}:u)};
    }
    if(graph.itemPassive){
      const cfg=workbenchPrivateBestowedConfig(model.nativeItemAttributes,graph.itemPassive.config);
      const actual=rows['Artifact:'+unitRow.trust],src=model.records['Artifact:'+receiver.tmr]?.raw;
      const own=actual&&workbenchOwnedBestowed(model.nativeItemAttributes,cfg,actual.iname,unitRow.iname);
      const same=(a,b)=>JSON.stringify(a,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)===JSON.stringify(b,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
      const activeId=graph.itemGrant?.raw?.iname||src?.skl1?.[0];
      if(!src||src.trust!==1||!actual||!own||graph.itemPassive.artifact!==receiver.tmr||!actual.iname.startsWith(receiver.tmr)||
         src.passives_condition?.length||!Array.from({length:5},(_,i)=>i+1).every(n=>src['skl'+n]?.length===1&&same(actual['skl'+n],[own.skill.iname,activeId]))||
         !same(actual.passives_condition,[own.condition.iname])||!same(rows['ArtifactPassivesCondition:'+own.condition.iname],own.condition)||
         !same(rows['Skill:'+own.skill.iname],own.skill)||own.buffs.some(b=>!same(rows['Buff:'+b.iname],b)))throw Error('Private bestowed passive does not match pinned native rows.');
      const member=projected.unitRecords.find(u=>u.id===receiver.id),canonical=tables.equipment[receiver.tmr];
      if(!member||!canonical)throw Error('Private bestowed passive has no canonical item.');
      const gear=structuredClone(member.formationTestTmr||canonical);
      gear.data.status=structuredClone(actual.status);gear.data.passives_condition=[own.condition.iname];
      for(let n=1;n<=5;n++)gear.data['skl'+n]=structuredClone(actual['skl'+n]);
      gear.abilityIds=[own.skill.iname,...gear.abilityIds];
      const entries=own.buffs.flatMap(b=>Array.from({length:8},(_,i)=>i+1).filter(i=>Object.hasOwn(b,'type'+i)).map(i=>{
        const value=b['val'+i+'1']??b['val'+i]??null;
        const conditional=Boolean(b.continues||b.conds||b.rate||b['id'+i]||!Number.isFinite(value));
        return [b['type'+i],b['calc'+i],value,conditional,b.iname];
      }));
      gear.formationTestPassive={entry:[own.skill.iname,entries,[]],condition:own.condition,allowed:own.condition.units.includes(unitRow.iname),owner:unitRow.iname};
      const passiveSkills={...projected.skills};passiveSkills[own.skill.iname]={id:own.skill.iname,name:own.proof.name||own.skill.iname,description:own.proof.description||'',data:own.skill,effectIds:{self:own.skill.s_buffs,target:[]}};
      projected={...projected,skills:passiveSkills,unitRecords:projected.unitRecords.map(u=>u===member?{...member,formationTestTmr:gear}:u)};
    }
    return projected;
 };
}
async function privateFormationResponse(payload,db){
 const origin='http://127.0.0.1:4200';
 const fail=msg=>{throw Error(msg)};
 try{
  const url=new URL('/party-formation',origin);
  url.search=payload.search;
  const source=new URL('/_offline/wotv-record-workbench/data',origin);
  if(/^[A-Za-z0-9_]{1,160}$/.test(payload.unitId||''))source.searchParams.set('units',payload.unitId);
  let model=privateLauncherModels.get(source.search);
  if(!model){
    model=await (await wotvRecordWorkbenchPrototype(source,new Request(source))).json();
    if(privateLauncherModels.size>3)privateLauncherModels.delete(privateLauncherModels.keys().next().value);
    privateLauncherModels.set(source.search,model);
  }
  const {revision,unitId,actions=[],stats=[],gear={},surface}=payload;
  if(surface!==undefined&&!['workbench-component','workbench-calculator'].includes(surface))fail('Unknown Formation surface.');
  if(model.revision!==revision||!Array.isArray(actions)||!Array.isArray(stats))fail('Stale or incomplete TEST draft.');
  const receiver=model.units.find(u=>u.id===unitId);
  if(!receiver)fail('Missing Launcher unit.');
  if(payload.kitEditorGraph&&!payload.original){
   const graph=payload.kitEditorGraph;
   if(surface==='workbench-calculator'){
     const nativeAssignment=Array.isArray(graph.active)&&graph.active.some(x=>x.edited&&x.assignment)||
       Array.isArray(graph.boardAssignments)&&graph.boardAssignments.length>0||Array.isArray(graph.nativeAdditionalActions)&&graph.nativeAdditionalActions.length>0;
     const nativeReaction=Array.isArray(graph.active)&&graph.active.some(entry=>{
       if(!entry.edited||!receiver.records.includes(entry.source))return false;
       const raw=graph.rows?.['Skill:'+entry.id],source=model.records[entry.source]?.raw;
       if(!source||raw?.atk_base!==102||raw.type!==2||raw.slot!==4||raw.timing!==5)return false;
       const template=specialTemplate(source,raw,model.nativeSpecialCalculationFamilies);
       return Boolean(template&&validSpecialRanks(template,raw));
     });
     if(!nativeAssignment&&!nativeReaction&&(!(graph.itemCondition||graph.itemPassive)||!Array.isArray(graph.active)||graph.active.some(x=>x.edited&&x.id!==graph.itemGrant?.raw?.iname)||
        !Array.isArray(payload.comparison)||payload.comparison.some(row=>!Array.isArray(row)||![('Artifact:'+receiver.tmr),graph.itemGrant?.source].includes(row[4]))))
       fail('Calculator cannot model all saved TEST changes together yet. Formation retains the exact records.');
     if(url.searchParams.has('view'))fail('Unexpected calculator view.');
     url.searchParams.set('view','damage-inputs');
     if(!url.searchParams.has('mode'))url.searchParams.set('mode','4');
     url.searchParams.delete('style');
   }
   const project=formationKitEditorGraphProvider(model,receiver,graph);
   const response=await partyBuilder(url,db,false,'',false,project,{formationComponent:surface==='workbench-component'});
   if(surface==='workbench-calculator'){
     if(!response.ok)fail('Cannot load private Calculator inputs.');
     return Response.json({kind:surface,html:workshopDamagePage(false,'',false,true),query:url.searchParams.toString(),inputs:await response.json()},{headers:{'cache-control':'no-store'}});
   }
   if(surface==='workbench-component')return response;
   return Response.json({status:response.status,type:response.headers.get('content-type'),body:await response.text()});
  }
  const providers=actions.map(({key,next,buffs,assignment,previewChain,lanePlan,panel,geometry,authoredUpgrade,removedBarrier,displayText})=>{
   const board=model.records['UnitAbilityBoard:'+unitId]?.raw;
   if(panel!==undefined&&(!Number.isInteger(panel)||'Skill:'+board?.panels[panel]?.value!==key))
     fail('Wrong Launcher ability-board slot.');
   if(!receiver.records.includes(key)&&panel===undefined)fail('Wrong action source.');
   const r=model.records[key],action=r.raw,nativeBuffs={};
   if(authoredUpgrade&&(surface!=='workbench-component'||panel!==undefined||assignment||previewChain||
     !formationAuthoredUpgrade(model,receiver,key,authoredUpgrade)||!next?.iname?.startsWith(action.iname)||
     !/^[1-9][0-9]*$/.test(next.iname.slice(action.iname.length))))
     fail('Unverified authored upgrade carrier or result.');

   const expected=structuredClone(action);
   if(assignment){
    const {witness,lane,remove}=assignment,proof=model.records['Skill:'+witness]?.raw;
    if(!proof||!['s_buffs','t_buffs'].includes(lane)||!Array.isArray(expected[lane]))fail('Missing assignment proof.');
    if(remove===undefined)expected[lane].push(proof[lane].at(-1));
    else if(Number.isInteger(remove)&&remove>=0&&remove<expected[lane].length&&expected[lane].length>1)expected[lane].splice(remove,1);
    else fail('Invalid removal.');
    if(JSON.stringify({...expected,iname:witness})!==JSON.stringify(proof))fail('Assignment does not match the Launcher witness.');
   }
   if(previewChain){
    const {ids,witness,lane}=previewChain,proof=model.records['Skill:'+witness]?.raw;
    const donorRows=Array.isArray(ids)?ids.map(id=>model.records['Buff:'+id]?.raw):[];
    const [heal,spr]=donorRows;
    if(assignment||lane!=='t_buffs'||!action.barrier||(action.t_buffs||[]).length||donorRows.length!==2||!heal||!spr||
       new Set(ids).size!==2||proof?.type!==action.type||proof.slot!==action.slot||proof.target!==action.target||
       JSON.stringify(proof.t_buffs)!==JSON.stringify(ids)||heal.type1!==1||heal.calc1!==12||spr.type1!==24||spr.calc1!==1||
       donorRows.some(b=>b.chktgt||b.conds?.length||b.type2||b.type3||b.timing!==2||b.chktiming!==1)||
       ids.some(id=>!receiver.records.includes('Buff:'+id)||!Object.hasOwn(buffs,id)))
       fail('Formation cannot verify the two-effect preview from the pinned Launcher.');
    expected.t_buffs=[...ids];
   }
   expected.iname=next.iname;
   const numeric=(base,row,pattern,fields)=>{
    for(const k of Object.keys(row)){
     if(!pattern.test(k)||row[k]===base[k])continue;
     const field=fields.find(f=>f.path.length===1&&f.path[0]===k);
     if(!field||field.before!==base[k]||![row[k],field.min,field.max].every(Number.isSafeInteger)||
        row[k]<field.min||row[k]>field.max)fail('Unsupported effect field or value: '+k);
     base[k]=row[k];
    }
   };
   const sourceBuff=id=>model.records['Buff:'+id]?.raw||model.nativeDispelLaneSources?.[id]?.raw;
   if(lanePlan){
    if(assignment||previewChain||Object.keys(lanePlan).some(k=>!['s_buffs','t_buffs'].includes(k)))fail('Invalid effect lane.');
    const presetSources=new Map();
    const isNativeFor=(id,lane)=>{
     if(!presetSources.has(lane)){
      const found=new Set();
      for(const {table,raw} of Object.values(model.records))
       if(table==='Skill'&&raw.type===action.type&&raw.slot===action.slot)
        for(const ref of raw[lane]||[])found.add(ref);
      presetSources.set(lane,found);
     }
     return presetSources.get(lane).has(id)||model.nativeDispelLaneSources?.[id]?.owners.some(o=>
       o.type===action.type&&o.slot===action.slot&&o.lane===lane);
    };
    for(const [lane,list] of Object.entries(lanePlan)){
     if(!Array.isArray(list)||!Array.isArray(next[lane])||list.length!==next[lane].length)fail('Invalid effect list.');
     expected[lane]=list.map((source,i)=>{
      const raw=sourceBuff(source),link=next[lane][i],copy=buffs[link];
      if(surface==='workbench-component'){
       const cleanse=formationCleanseRecord(model,action,next,lane,source,link,copy);
       if(cleanse){nativeBuffs[link]=cleanse;return link;}
       const experiment=formationExperimentalRows(model,action,source,link,copy);
       if(experiment){Object.assign(nativeBuffs,experiment);return link;}
      }
      const witnessed=(action[lane]||[]).includes(source)||isNativeFor(source,lane);
      // Mirroring adds the original ID only. Never accept a substituted payload here.
      if(!raw||(!witnessed&&(link!==source||!workbenchMirrorOwner(model,action,lane,source))))
       fail('Launcher effect does not match the receiving ability type and lane: '+source);
      nativeBuffs[source]=raw;
      if(link===source)return source;
      const row=copy?.row;
      if(copy?.source!==source||!row||row.iname!==link||sourceBuff(link))
       fail('Invalid TEST effect link: '+link);
      const check={...raw,iname:link};
      numeric(check,row,/^(val[1-8][1-3]?|rate|turn|turn_count)$/,model.records['Buff:'+source]?.fields||[]);
      if(JSON.stringify(check)!==JSON.stringify(row))fail('Unsupported TEST effect or source mismatch: '+source);
      nativeBuffs[link]=row;
      return link;
     });
    }
   }
   let editedGeometry=false;
   const rawGeometryKeys=new Set(['target','selfsel','range_s','range_l','range_h','eff_s','eff_l','eff_h']);
   const nativeGeometryKeys=new Set([...rawGeometryKeys,'range_m','range_w','eff_w']);
   if(geometry!==undefined){
    if(action.type!==1||!geometry||Array.isArray(geometry)||typeof geometry!=='object'||
       Object.keys(geometry).some(k=>k!=='template')||typeof geometry.template!=='string')
      fail('Invalid Unit Browser TEST targeting metadata.');
    const template=geometry.template?(model.targetingTemplates||[]).find(t=>t.id===geometry.template):null;
    if(geometry.template&&!template)fail('Unknown Unit Browser targeting template.');
    if(Number.isInteger(next.range_m)&&Number.isInteger(next.range_l)&&next.range_m>next.range_l)
      fail('Minimum cast range exceeds maximum cast range.');
    for(const k of nativeGeometryKeys){
     if(next[k]===action[k])continue;
     const value=next[k],fields=r.fields.find(f=>f.path.length===1&&f.path[0]===k);
     const fromTemplate=template&&!['target','selfsel'].includes(k)&&template.geometry[k]===value;
     const fromEditor=fields?.kind==='choice'?fields.choices.includes(value):
       fields&&Number.isSafeInteger(value)&&Number.isSafeInteger(fields.min)&&value>=fields.min&&value<=fields.max;
     const inline=rawGeometryKeys.has(k)&&Number.isSafeInteger(value)&&value>=0&&value<=(k==='range_l'?9:65535);
     if(!fromTemplate&&!fromEditor&&!inline)fail('Outside the Unit Browser targeting input range: '+k+'.');
     if(value===undefined)delete expected[k];else expected[k]=value;
     editedGeometry=true;
    }
   }
   if(!editedGeometry&&next.eff_l!==action.eff_l){
    const f=r.fields.find(f=>f.path.length===1&&f.path[0]==='eff_l');
    const mk=x=>JSON.stringify(['type','target','selfsel','eff_s','eff_l','eff_h'].map(k=>x[k]??null));
    if(!f||f.before!==action.eff_l||!Number.isSafeInteger(next.eff_l)||next.eff_l<f.min||next.eff_l>f.max||
       !Object.hasOwn(model.formationAreaWitnesses??{},mk({...action,eff_l:next.eff_l})))
       fail('This exact TEST targeting footprint has no native Launcher reference.');
    expected.eff_l=next.eff_l;
   }
   let editedBarrier=false;
   if(removedBarrier===true&&surface==='workbench-component'&&action.barrier?.type===3&&!Object.hasOwn(next,'barrier')){
     delete expected.barrier;editedBarrier=true;
   }
   for(const field of ['ecut','val']){
    if(removedBarrier===true&&editedBarrier)break;
    if(next.barrier?.[field]===action.barrier?.[field])continue;
    const f=r.fields.find(x=>x.path.length===2&&x.path[0]==='barrier'&&x.path[1]===field);
    const value=next.barrier?.[field];
    if(action.barrier?.type!==3||!f||f.before!==action.barrier[field]||!Number.isSafeInteger(value)||
       value<f.min||value>f.max||field==='ecut'&&value<(action.barrier.scut??0))
      fail('Outside the matched Launcher barrier range: '+field);
    expected.barrier[field]=value;editedBarrier=true;
   }
   // Use the pinned editor fields for scalars and selectors, rather than
   // rejecting every action that changes more than cost and area radius.
   const special=surface==='workbench-component'&&
     [...specialKeys,'eff_val','eff_val1'].some(k=>action[k]!==next[k])&&specialTemplate(action,next,model.nativeSpecialCalculationFamilies);
   if(special){
     if(!validSpecialRanks(special,next))fail(next.atk_base===100?'Invalid fixed damage.':'Invalid special scaling ranks.');
     applySpecialBasis(expected,{...special[5],eff_val:next.eff_val,eff_val1:next.eff_val1});
   }
   if(surface==='workbench-component'&&workbenchCastKeys.some(k=>next[k]!==action[k])){
     const shape=workbenchCastShape(next);
     if(workbenchAvailableCast(action,model.nativeCastFamilies)){
       if(!workbenchValidCast(action,shape,model.nativeCastFamilies))fail('Invalid TEST cast timing.');
       applyWorkbenchCast(expected,shape);
     }
   }
   numeric(expected,next,editedGeometry?/^(cost_ap|cost_mp|count|eff_val[1-3]?|ct_spd[1-3]?)$/:
     /^(cost_ap|cost_mp|count|range_l|range_h|eff_h|eff_val[1-3]?|ct_spd[1-3]?)$/,r.fields);
   if(next.hp_bonus!==action.hp_bonus){
     const source=model.nativeMissingHpScaling?.[workbenchMissingHpContext(action)];
     if(!source||workbenchMissingHpContext(next)!==workbenchMissingHpContext(action)||
        (next.hp_bonus!==undefined&&(!Number.isSafeInteger(next.hp_bonus)||next.hp_bonus<=0||next.hp_bonus>source.max)))
       fail('Missing-HP scaling requires a matching native damage delivery and a recorded coefficient range.');
     if(next.hp_bonus===undefined)delete expected.hp_bonus;else expected.hp_bonus=next.hp_bonus;
   }
   if(JSON.stringify(workbenchHitTaken(next))!==JSON.stringify(workbenchHitTaken(action))){
     const hit=workbenchHitTaken(next);
     if(!workbenchValidHitTaken(action,next,model.nativeHitTakenScaling)||
        !workbenchSetHitTaken(expected,hit?.val1??0,hit?.rate1??0))
       fail('Invalid native hit-taken damage scaling.');
   }
   for(const key of Object.keys(nativeDirectCounters)){
     if(JSON.stringify(workbenchCounter(next,key))===JSON.stringify(workbenchCounter(action,key)))continue;
     const v=workbenchCounter(next,key);
     if(!workbenchValidCounter(action,next,key,model.nativeDirectCounterScaling?.[key])||!workbenchSetCounter(expected,key,v?.val1??0,v?.rate1??0))fail('Invalid native '+nativeDirectCounters[key].label+' damage scaling.');
   }
   const nativeSpecial=[52,53,56,60,100,102,104].includes(action.atk_base);
   if(nativeSpecial&&[1,3].includes(next.atk_base)){
    for(const k of specialKeys)delete expected[k];
    expected.atk_base=next.atk_base;
    expected.atk_formula=Number.isInteger(next.atk_formula)?next.atk_formula:0;
    for(const k of ['eff_type','eff_dst','atk_type','atk_rev','atk_det'])
     if(Object.hasOwn(next,k))expected[k]=next[k]; else delete expected[k];
    for(const [k,max] of Object.entries(workbenchWeights)){
     if(next.atk_formula===1&&k!=='atk_formula_t1')continue;
     if(Number.isInteger(next[k])&&next[k]>=0&&next[k]<=max)expected[k]=next[k];
    }
    workbenchFormulaShape(action,expected);
   }
   const scaling=!special&&surface!=='workbench-calculator'&&workbenchStatScaling(action);
   const formulaChanged=next.atk_formula!==action.atk_formula||next.atk_base!==action.atk_base||
     Object.keys(workbenchWeights).some(k=>next[k]!==action[k]);
   if(scaling&&formulaChanged&&[0,1].includes(action.atk_formula)){
    if(![0,1].includes(next.atk_formula))fail('Unknown damage formula.');
    expected.atk_formula=next.atk_formula;
    for(const [k,max] of Object.entries(workbenchWeights)){
     if(next.atk_formula===1&&k!=='atk_formula_t1')continue;
     if(!Number.isInteger(next[k])||next[k]<0||next[k]>max)fail('Invalid damage formula parameter '+k);
     expected[k]=next[k];
    }
    workbenchFormulaShape(action,expected);
   }
   for(const k of ['range_s','eff_s','target','atk_type','atk_base','atk_formula']){
    if(special&&specialKeys.includes(k))continue;
    if(next[k]===action[k]||editedGeometry&&nativeGeometryKeys.has(k))continue;
    if(scaling&&k==='atk_formula'&&[0,1].includes(action.atk_formula))continue;
    if(scaling&&k==='atk_base'&&[1,3].includes(next[k])){expected[k]=next[k];continue;}
    const f=r.fields.find(f=>f.path.length===1&&f.path[0]===k);
    if(!f||f.kind!=='choice'||f.before!==action[k]||!f.choices.includes(next[k]))fail('Outside Launcher editor choices: '+k);
    expected[k]=next[k];
   }
   const element=workbenchElementValue(next),elementChanged=element!==workbenchElementValue(action);
   const damageChanged=elementChanged||next.atk_det!==action.atk_det;
   if(damageChanged&&surface!=='workbench-calculator'){
    const options=workbenchDamageOptions(action);
    if(!options||!options.elements.includes(element)||
       (!special&&next.atk_det!==action.atk_det&&!options.types.includes(next.atk_det)))
      fail('Invalid TEST damage type or element for this Launcher skill.');
    if(elementChanged)applyWorkbenchElement(expected,element);
    if(!special&&next.atk_det!==action.atk_det)expected.atk_det=next.atk_det;
   }
   if(next.line!==action.line||next.pierce!==action.pierce){
    const proof=r.fields.find(f=>f.path.length===1&&f.path[0]==='$piercing');
    if(next.line!==1||next.pierce!==1||!proof?.choices.some(c=>c.value===JSON.stringify({line:1,pierce:1}))||
       ![0,1,10].includes(next.range_s)||![11,12].includes(next.target)||next.eff_l)
     fail('Unsupported TEST through-hit footprint.');
    expected.line=1;expected.pierce=1;
   }
   if(surface==='workbench-component')for(const key of ['hit','crt_hit']){
     if(next[key]===action[key])continue;
     const value=Object.hasOwn(next,key)?next[key]:0;
     if(!workbenchHitOptions(action,key).includes(value)||value===0&&Object.hasOwn(next,key))fail('Unsupported hit adjustment.');
     if(value)expected[key]=value;else delete expected[key];
   }
   for(const [k,values] of [['bbrk',[1,2,3]],['csbrk',[3]],['ctbreak',[1]]]){
    if(next[k]===action[k])continue;
    const hasNative=action.type===1&&(k==='ctbreak'?action.eff_type===2&&[1,2].includes(action.slot):
      (action.eff_type===2&&(k==='bbrk'?[1,2,5,6]:[1,6]).includes(action.slot))||
      (action.eff_type===3&&action.slot===1));
    if(!values.includes(next[k])||!hasNative)fail('No Launcher field reference for '+k+'.');
    expected[k]=next[k];
   }
   for(const lane of ['s_buffs','t_buffs']){
    for(const id of action[lane]||[])nativeBuffs[id]=sourceBuff(id);
    if(lanePlan)continue;
    for(const [i,id] of (expected[lane]||[]).entries()){
     const raw=model.records['Buff:'+id].raw;
     nativeBuffs[id]=raw;
     if(!Object.hasOwn(buffs,id))continue;
     const row=buffs[id],check=structuredClone(raw);
     check.iname=row.iname;
     numeric(check,row,/^(val[1-3][1-3]?|rate|turn|turn_count)$/,model.records['Buff:'+id].fields);
     if(JSON.stringify(check)!==JSON.stringify(row)||model.records['Buff:'+row.iname])fail('Unsupported TEST effect or source mismatch.');
     expected[lane][i]=row.iname;
     nativeBuffs[row.iname]=row;
    }
   }
   const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
     ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
   const mismatched=[...new Set([...Object.keys(expected),...Object.keys(next)])].filter(k=>stable(expected[k])!==stable(next[k]));
   if(mismatched.length||model.records['Skill:'+next.iname])fail(r.name+': unsupported TEST fields'+(mismatched.length?' ('+mismatched.join(', ')+')':'.'));

   const nativeDescription=r.fields.find(f=>f.kind==='text'&&f.path[1].endsWith('Expr'))?.before??'';
   const distance={};
   for(const raw of Object.values(nativeBuffs))for(let n=1;n<=8;n++){
    if(![364,365].includes(raw['type'+n])||raw['calc'+n]!==1)continue;
    const id=raw['id'+n],ext=model.records['SkillExc:'+id]?.raw;
    const lo=ext?.reduce_dmg_dist_min,hi=ext?.reduce_dmg_dist_max;
    if(Number.isInteger(lo)&&Number.isInteger(hi)&&lo<=hi)distance[id]=ext;
   }
   return formationNativeActionProvider({unitId,action,replacement:next,nativeBuffs,distance,
     upgradeSource:surface==='workbench-component'&&panel===undefined?{model,receiver}:null,exactText:{name:r.name,display:displayText,
     description:authoredUpgrade||assignment||previewChain||Object.keys(lanePlan||{}).length||editedGeometry||editedBarrier||damageChanged||formulaChanged||next.hit!==action.hit||next.crt_hit!==action.crt_hit||next.bbrk!==action.bbrk||next.csbrk!==action.csbrk||next.line!==action.line?'':nativeDescription,
     barrierAim:editedGeometry||editedBarrier?workbenchAbilityAim(next,editedGeometry?'':nativeDescription||''):''}});
  });
  providers.push(t=>{
   const base=t.unitRecords.find(u=>u.id===unitId);
   if(!base)fail('No Builder unit.');
   const unit={...base,formationWorkbenchReport:true,formationTestStats:{},name:formationTestUnitName(base.name)};
   for(const [slot,id] of Object.entries(gear)){
    const item=model.formationEquipment[id],canonical=t.equipment[id];
    if(!['gear1','gear2','gear3'].includes(slot)||!item?.eligible?.[unitId]||item.trust!==(slot==='gear3')||
       !canonical||Object.entries(item.stats).some(([k,v])=>canonical.data.status.at(-1)[k]!==v))
      fail('Unmatched Launcher equipment or job restriction: '+id);
   }
   const seenStats=new Set();
   for(const {source,tier,stat,before,after} of stats){
    const address=JSON.stringify([source,tier,stat]);
    if(seenStats.has(address))fail('Duplicate TEST unit or equipment stat.');
    seenStats.add(address);
    const rows=model.records[source]?.raw.status;
    const field=model.records[source]?.fields.find(f=>JSON.stringify(f.path)===JSON.stringify(['status',tier,stat]));
    if(!field||field.before!==before||!Number.isSafeInteger(field.min)||!Number.isSafeInteger(field.max)||
       after<field.min||after>field.max||!rows||tier!==rows.length-1||rows[tier][stat]!==before||!Number.isSafeInteger(before)||!Number.isSafeInteger(after))
     fail('Unverified max-tier stat: '+(field?.name||'record field')+'.');
    const jobStat=permanentJobStatKeys.includes(stat);
    // Flat unit-record defense and resistance values flow through the canonical
    // stat projection directly. They are not job growth or permanent buffs.
    const flatDefense=stat==='def'||stat==='mnd'||Object.hasOwn(permanentResLabels,stat);
    if(source==='Unit:'+unitId&&(jobStat||flatDefense)){
     if(base.statsByTier.at(-1)?.[stat]!==before)
      fail('Launcher and Builder Before values differ for '+field.name+'. No TEST value was substituted.');
     if(unit.statsByTier===base.statsByTier)unit.statsByTier=structuredClone(base.statsByTier);
     unit.statsByTier.at(-1)[stat]=after;
     if(jobStat){
      unit.formationTestStats[stat]={before,after};
      if(!permanentJobBaseline(unit).baseline||workshopBasicPlaytestStats[unitId]?.[stat]!=null)fail('Unmatched job baseline for '+field.name+'.');
     }
    }else if(source==='Artifact:'+receiver.tmr&&gear.gear3===receiver.tmr&&partyRollKeys.has(stat)){
     const item=unit.formationTestTmr??=structuredClone(t.equipment[receiver.tmr]);
     if(!item?.data.trust||item.data.status.at(-1)[stat]!==before)fail('Unmatched TMR stat.');
     item.data.status.at(-1)[stat]=after;
    }else fail('Formation does not project '+field.name+' from this record yet. The saved TEST draft is unchanged.');
   }
   return {...t,privateTest:true,unitRecords:t.unitRecords.map(x=>x===base?unit:x)};
  });
  if(payload.itemGrant&&!payload.original)providers.push(formationOwnedGearGrantProvider(model,receiver,payload.itemGrant));
  if(surface==='workbench-calculator'){
   if(url.searchParams.has('view'))fail('Unexpected calculator view.');
   url.searchParams.set('view','damage-inputs');
   if(!url.searchParams.has('mode'))url.searchParams.set('mode','4');
   url.searchParams.delete('style');
  }
  const response=await partyBuilder(url,db,false,'',false,t=>{
   const projected=providers.reduce((a,p)=>p(a),t);
   if(payload.original!==true)return projected;
   return {...t,privateTest:true,unitRecords:t.unitRecords.map(u=>u.id===unitId?
    {...u,formationWorkbenchReport:true,formationCostIds:actions.map(a=>model.records[a.key].id)}:u)};
  },{formationComponent:surface==='workbench-component'});
  if(surface==='workbench-calculator'){
   if(!response.ok)fail('Cannot load private Calculator inputs.');
   return Response.json({kind:surface,html:workshopDamagePage(false,'',false,true),query:url.searchParams.toString(),inputs:await response.json()},{headers:{'cache-control':'no-store'}});
  }
  if(surface==='workbench-component')return response;
  return Response.json({status:response.status,type:response.headers.get('content-type'),body:await response.text()});
 }catch(e){return Response.json({error:e.message},{status:400});}
}

async function privateFormationBoot(){
 const frame=location.pathname;
 const home=frame.replace(/\/builder$/,'')||'/_offline/wotv-record-workbench';
 const failed=(title,detail,unit=null)=>{
  const main=document.createElement('main'),heading=document.createElement('h1'),status=document.createElement('p'),link=document.createElement('a');
  main.id='private-formation-bootstrap';main.dataset.state='error';heading.textContent=title;
  status.setAttribute('role','alert');status.textContent=detail;link.textContent='Return to Workbench';
  link.href=home+(unit&&/^UN_[A-Z0-9_]+$/.test(unit)?'?unit='+encodeURIComponent(unit):'');
  main.append(heading,status,link);document.body.replaceChildren(main);document.title=title;
 };
 let snapshot;
 try{snapshot=JSON.parse(sessionStorage.getItem('workbench.privateFormation'));}
 catch{failed('Could not read the private Formation draft','Return to Workbench and open Formation View again. Your saved draft was not changed.');return;}
 window.opener=null;
 if(!snapshot){failed('No private Formation draft in this tab','Open Formation View from a saved TEST draft to load the correct unit.');return;}
 const storage=localStorage,tab= sessionStorage;
 const original=snapshot.original===true;
 const calculator=location.hash==='#calculator';
 const storageRevision=snapshot.storageRevision||snapshot.revision;
 const {draftPackId,...previewSnapshot}=snapshot;
 if(draftPackId!=null&&(typeof draftPackId!=='string'||!/^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/.test(draftPackId))){
  failed('Invalid private Formation draft','Return to Workbench and reopen the edit pack.',snapshot.unitId);return;
 }
 const draftKey=draftPackId?'workshop:tactician-edit-pack:'+storageRevision+':'+draftPackId:'workshop:tactician-ff7-draft:'+storageRevision;
 const verify=async()=>{
  const saved=storage.getItem(draftKey);
  const stamp=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(saved)))).join('.');
  if(stamp!==snapshot.stamp)throw Error('Draft changed. Reopen from Workbench.');
 };
 const send=async(search,signal)=>{
  await verify();
  const chosen=calculator&&snapshot.kitEditorGraph?snapshot.calculatorSnapshot:previewSnapshot;
  if(!chosen)throw Error('Calculator cannot model these saved TEST changes. Private Formation still shows them.');
  const headers={'Content-Type':'application/json'};
  if(chosen.kitEditorGraph&&!calculator)headers['X-Workbench-Record-Graph']='1';
  const res=await fetch('/unit-builder/import',{method:'POST',headers,body:JSON.stringify({privateFormation:{...chosen,original,search}}),signal});
  const result=await res.json();
  if(!res.ok)throw Error(result.error);
  return new Response(result.body,{status:result.status,headers:{'Content-Type':result.type}});
 };
 try{
  await verify();
  const query=location.search||'?'+new URLSearchParams({unit:snapshot.unitId,...snapshot.gear});
  let first;
  for(let attempt=0;attempt<2;attempt++){
   const signal=AbortSignal.timeout(15000);
   try{
    first=calculator?await fetch('/damage-calculator',{signal}):await send(query,signal);
    if(first.status>=500&&attempt===0)continue;
    break;
   }catch(error){
    if(attempt||!(error instanceof TypeError||error.name==='TimeoutError'))throw error;
   }
  }
  if(!first.ok)throw Error('Cannot load this TEST party.');
  const html=await first.text();
  document.open();
  for(const key of ['localStorage','sessionStorage']){
   const values=new Map();
   const named='visions-workshop:formation-templates:v1',privateNamed='workbench:private-formation-names:v1:'+snapshot.revision+':'+snapshot.unitId;
   const scoped=k=>key==='localStorage'&&k===named;
   Object.defineProperty(window,key,{configurable:true,value:{getItem:k=>scoped(k)?storage.getItem(privateNamed):values.get(k)??null,
    setItem:(k,v)=>scoped(k)?storage.setItem(privateNamed,String(v)):values.set(k,String(v)),
    removeItem:k=>scoped(k)?storage.removeItem(privateNamed):values.delete(k),clear:()=>values.clear(),get length(){return values.size},key:i=>[...values.keys()][i]}});
  }
  localStorage.setItem('visions-workshop:last-party:v1',query);
  const report=document.createElement('section');
  report.setAttribute('aria-label','Calculator Formation inputs');
  const native=window.fetch.bind(window);
  window.fetch=(input,options)=>{
   const url=new URL(input.url||input,location.href);
   if(url.origin===location.origin&&['/party-formation','/unit-builder',location.pathname].includes(url.pathname))return send(url.search,options?.signal).then(async response=>{
    if(calculator&&response.ok&&url.searchParams.get('view')==='damage-inputs'){
     const {attackers}=await response.clone().json();
     report.replaceChildren();
     for(const actor of attackers||[]){
      const line=document.createElement('div');
      line.textContent='Slot '+actor.slot+' · '+actor.name+' · '+actor.stats.hp+' HP';
      report.append(line);
      for(const move of actor.testCosts||[]){
       const cost=document.createElement('div');
       cost.textContent=move.name+' · '+[move.ap!=null?move.ap+' AP':'',move.tp!=null?move.tp+' TP':''].filter(Boolean).join(' · ')+
        (actor.moves.some(m=>m.id===move.id)?'':' · Cost only, no damage or healing forecast');
       report.append(cost);
      }
     }
    }
    return response;
   });
   return native(input,options);
  };
  document.write(html.replace('action="/party-formation" data-party-form','action="'+location.pathname+'" data-party-form'));
  document.close();
  const style=document.createElement('style');
  style.textContent=`
   .party-formation header.formation-recommendation-heading{height:auto;min-height:0;padding:.5rem 0;position:relative;inset:auto;z-index:1}
   .private-formation-note{margin:.5rem auto;max-width:82rem;border:1px solid #756344;border-radius:.6rem;background:#201f2a;color:#f4eddf;line-height:1.55;font-size:.9rem}
   .private-formation-note button{min-height:44px;margin:.25rem}
   .private-formation-note section{margin-top:.35rem;border-top:1px solid #756344}
   .private-formation-note [data-formation-change-list]{display:flex;gap:.3rem 1rem;flex-wrap:wrap;margin:.35rem 0;padding:0;list-style:none}
   .party-formation [data-private-recommendations] [hidden]{display:none!important}
   .party-formation [data-private-recommendations] summary{cursor:pointer}
   .party-formation [data-private-recommendations] summary>small,.formation-recommendation-role-tags{display:block;font-size:.76em;font-weight:400}
   .party-formation [data-private-recommendations] [data-private-recommendations-fold]>summary{font-size:1.12rem;font-weight:700}
   #workshop-content .team-builder.party-formation .formation-page-tools{justify-content:center;justify-items:center}
   #workshop-content .team-builder.party-formation .formation-page-tools>.formation-tools-actions{margin-inline-start:0;justify-content:center}
   #workshop-content .team-builder.party-formation .formation-slot-action>small{white-space:normal;text-overflow:clip;overflow-wrap:normal;line-height:1.16}
   .team-builder.party-formation .formation-footer-group{min-inline-size:0}
   .team-builder.party-formation .formation-footer-group :is(.formation-battle-commands,.formation-commands){box-sizing:border-box;min-inline-size:0;max-inline-size:100%;display:flex;flex-wrap:wrap;justify-content:center}
   .team-builder.party-formation .formation-footer-group :is(.formation-battle-commands,.formation-commands)>.button{box-sizing:border-box;min-inline-size:0;max-inline-size:100%;white-space:normal}
   .team-builder.party-formation #formation-private-share-note{margin:0;text-align:center;max-inline-size:100%;overflow-wrap:anywhere;font-size:.85em}
   .party-formation [data-private-stat-legend]{margin:.4rem 0;color:inherit}
  `;
  document.head.append(style);
  const banner=document.createElement('aside');
  banner.className='private-formation-note';
  banner.setAttribute('aria-label','Private Formation comparison');

  banner.style.cssText='padding:.6rem;overflow-wrap:anywhere;box-sizing:border-box';
  banner.textContent='Private '+(original?'Original':'TEST')+' · Launcher · Standard Builder estimates · Sharing off ';
  const toggle=document.createElement('button');
  toggle.className='button client-enamel';
  toggle.textContent=original?'Show TEST':'Show Original';
  toggle.onclick=()=>{
   tab.setItem('workbench.privateFormation',JSON.stringify({...snapshot,original:!original}));
   const current=localStorage.getItem('visions-workshop:last-party:v1')||query;
   if(location.search===current)location.reload();
   else location.assign(location.pathname+current+(calculator?'#calculator':''));
  };
  banner.append(toggle);
  const comparison=document.createElement('ul'),technical=document.createElement('details'),summary=document.createElement('summary');
  comparison.dataset.formationChangeList='';summary.textContent='Technical details';technical.append(summary);
  const fieldNames={hp:'HP',mp:'TP',ap:'AP',atk:'ATK',mag:'MAG',dex:'DEX',spd:'AGI',luk:'Luck',def:'DEF',mnd:'SPR',asl:'Slash Res',api:'Pierce Res',abl:'Strike Res',ash:'Missile Res',ama:'Magic Res',cost_mp:'TP cost',cost_ap:'AP cost',t_buffs:'Target effects',s_buffs:'Self effects'};
  for(const [name,field,before,after,source] of snapshot.comparison){
   const line=document.createElement('li'),origin=document.createElement('div'),delta=after-before;
   const label=fieldNames[field.split('.').at(-1)]||({eff_l:'Area radius','barrier.ecut':'Magic barrier reduction (%)','barrier.val':'Barrier hit count',val1:'Initial value',val11:'Max-rank value'})[field]||field;
   line.textContent=(source.startsWith('Unit:')?'':name+' · ')+label+' · Original '+before+' → TEST '+after+(Number.isFinite(delta)?' ('+(delta>0?'+':'')+delta+')':'');
   origin.textContent=name+' · '+field+' · '+source;
   comparison.append(line);technical.append(origin);
  }
  if(comparison.childElementCount)banner.append(comparison,technical);
  if(!calculator&&!original&&snapshot.kitEditorGraph){
   const details=document.createElement('details'),label=document.createElement('summary');
   label.textContent='Effective TEST kit from Workbench';details.append(label);
   for(const entry of [...snapshot.kitEditorGraph.active.filter(r=>r.edited),...snapshot.kitEditorGraph.progress]){
    const heading=document.createElement('h3'),text=document.createElement('p');
    heading.textContent=entry.name||entry.role||entry.id;
    text.textContent=entry.wording||'No verified English wording for this record.';details.append(heading,text);
   }
   banner.append(details);
  }
  if(calculator)banner.append(report);
  (document.querySelector('#workshop-content')||document.body).prepend(banner);
  window.addEventListener('storage',event=>{
   if(event.storageArea===storage&&(!event.key||event.key===draftKey))
    document.body.textContent='Draft changed. Reopen from Workbench.';
  });
  if(calculator){
   const back=document.createElement('button');
   back.type='button';back.className='button client-enamel';back.textContent='Back to Party Formation';
   back.onclick=()=>{history.replaceState(null,'',location.pathname+(localStorage.getItem('visions-workshop:last-party:v1')||query));location.reload();};
   banner.append(back);
  }else{
   const legend=document.createElement('p');
   legend.dataset.privateStatLegend='';
   legend.textContent='Stat key: — unavailable · 0 recorded zero · ≈ estimate.';
   document.querySelector('#formation-loadouts')?.after(legend);
   const download=document.querySelector('[data-private-formation-export]');
   download?.addEventListener('click',async()=>{
    const msg=document.querySelector('[data-formation-feedback]');
    download.disabled=true;
    try{
     const url=document.querySelector('[data-party-form]').workshopBuildUrl();
     url.searchParams.set('view','private-party-export');
     const response=await send(url.search);
     if(!response.ok){const body=await response.json();throw Error(body.error||'Could not export this formation.');}
     const local=URL.createObjectURL(await response.blob()),link=document.createElement('a');
     link.href=local;link.download='workshop-private-formation-loadout.json';
     document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(local),1000);
     if(msg)msg.textContent='Local loadout JSON downloaded. TEST record edits remain in Workbench.';
    }catch(err){if(msg)msg.textContent=err.message||'Could not export this formation.';}
    finally{download.disabled=false;}
   });
  }
  // Canonical navigation must not drop the private snapshot or switch builds.
  for(const link of document.querySelectorAll('a[href="/party-formation"],a[href="/unit-builder"]')){
   link.setAttribute('href',location.pathname+query);
   link.addEventListener('click',event=>{
    event.preventDefault();
    const current=localStorage.getItem('visions-workshop:last-party:v1')||query;
    if(calculator){history.replaceState(null,'',location.pathname+current);location.reload();}
   });
  }
  if(!calculator){
   const launch=document.createElement('button');
   launch.className='button client-enamel';
   launch.textContent=original?'Open Original Calculator':'Open TEST Calculator';
   banner.append(' ',launch);
   const open=()=>{
    const current=localStorage.getItem('visions-workshop:last-party:v1')||query;
    location.assign(location.pathname+current+'#calculator');
    if(location.hash==='#calculator')location.reload();
   };
   launch.onclick=open;
   for(const a of document.querySelectorAll('a[href="/damage-calculator"]'))a.onclick=e=>{e.preventDefault();open()};
  }
  for(const node of document.querySelectorAll('[data-copy-damage-scenario],[data-party-copy],[data-party-import],[data-party-export],[data-formation-lab-pin],[data-formation-command=copy],[data-formation-command=export],[data-formation-command=import]'))node.style.setProperty('display','none','important');
 }catch(e){failed('Private Formation unavailable',e.message||'The draft could not be loaded.',snapshot.unitId);}
}
