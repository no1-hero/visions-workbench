// Offline diagnostic only. Archive structure tells us what needs exercising,
// not whether the game or simulator handled a mechanic correctly.
const effectFamilies={
  81:'HP regeneration',83:'AP Auto-Restore',95:'Haste',96:'Slow',103:'Revive',104:'Reraise',
  105:'Protect',106:'Shell',110:'Float',112:'Quicken',113:'Courage',142:'Buff removal',
  316:'AP consumption changes',190:'Acquired AP changes',364:'Proximity resistance',365:'Proximity resistance',
  509:'Granted on-hit effect',512:'Follow-up attack',514:'Conditional trigger',515:'After-revive trigger',
  516:'KO trigger',526:'Dynamic aura',527:'Physical/magic damage reduction',528:'Physical/magic damage reduction',
  531:'Removal or prevention seals',532:'Wider-area damage reduction',533:'Wider-area damage reduction',
  538:'Removal or prevention seals',539:'Removal or prevention seals',540:'Removal or prevention seals',
  541:'Removal or prevention seals',542:'Removal or prevention seals',543:'Removal or prevention seals',
  544:'Removal or prevention seals',559:'Timed granted effect',564:'Start-of-turn or action trigger'
};
const runtimeFamilies=[
  [/through-target/i,'Through-target footprint'],[/wide line/i,'Wide-line footprint'],
  [/moves the caster/i,'Caster relocation'],[/absorption rate/i,'HP absorption'],
  [/HP-cost/i,'HP costs'],[/Independent multi-target/i,'Independent targets'],
  [/^Effect-area shape/i,'Area footprint or height'],[/^Range shape/i,'Cast range or height'],
  [/^Target side /i,'Target allegiance'],[/^Damage type/i,'Damage category, element or weighting'],
  [/^Per-hit/i,'Per-hit damage shares'],[/^Cast speed|^Delayed Evocation/i,'Cast timing'],
  [/^Healing potency/i,'HP healing'],[/^Revival potency/i,'Revive'],
  [/^This buff’s duration/i,'Buff duration or application'],
  [/^Conditional damage not modeled:/i,'Conditional damage runtime gap'],
  [/persistent.*application|status effects/i,'Persistent status application'],
  [/can’t yet apply all|Other effects on this support/i,'Unclassified effects'],
  [/Forecast only/i,'Forecast only']
];
const mapReason=reason=>runtimeFamilies.find(([p])=>p.test(reason))?.[1]??reason;
const mapGet=(table,id)=>Object.hasOwn(table,id)?table[id]:null;
const stats=new Set([21,22,23,24,25,26,27,28,29,152,155,156,157,159,180,200,310,311,312,354,356,357]);
const statusIds=new Set([84,85,86,87,88,89,90,91,92,93,94,97,98,99,100,101,102,111,502,549]);

export function indexSkillExceptions(rows){
  if(!Array.isArray(rows)||rows.some(row=>typeof row?.iname!=='string'||!row.iname.startsWith('SKE_')))
    throw Error('Expected the original SkillExc JSON array (with SKE_ iname fields)');
  return Object.fromEntries(rows.map(row=>[row.iname,row]));
}

export function archiveMechanicGraph(actionId,{abilities={},effects={},triggered={},conditions={},skillExceptions=null}={}){
  const evidence=new Map(),visited=new Set();
  const add=(family,path,field,value)=>{
    const rows=evidence.get(family)??[];
    // Keep examples small; difference counts operate on distinct actions.
    if(rows.length<4)rows.push({path,field,value});
    evidence.set(family,rows);
  };
  const visit=(kind,id,node,path)=>{
    const key=kind+':'+id;
    if(visited.has(key))return;
    visited.add(key);
    const d=node?.data;
    if(!d)return;
    if(kind==='ability'){
      for(const [family,field,value] of [
        ['Through-target footprint','pierce',d.pierce===1&&d.pierce],
        ['Wide-line footprint','range_w',d.range_w>1&&d.range_w],
        ['Caster relocation','move.ismov',d.move?.ismov],
        ['Knockback or pull','kback.val',d.kback?.val],
        ['HP costs','hp_cost',d.hp_cost>0&&d.hp_cost],
        ['Independent targets','selectable_target_num',d.selectable_target_num>1&&d.selectable_target_num],
        ['Area footprint or height','eff_s/eff_h',d.eff_l>0&&{shape:d.eff_s??null,height:d.eff_h??null}],
        ['Cast range or height','range_s/range_h',d.range_l>0&&{shape:d.range_s??null,height:d.range_h??null}],
        ['Target allegiance','target',Number.isInteger(d.target)&&[d.target]],
        ['Damage category, element or weighting','atk_type',([2,3].includes(d.eff_type)&&!d.eff_dst)&&d.atk_type],
        ['HP absorption','eff_type',d.eff_type===3&&!d.eff_dst&&d.eff_type],
        ['AP/TP absorption','eff_dst',d.eff_type===3&&d.eff_dst],
        ['Per-hit damage shares','combo_num',d.combo_num>1&&d.combo_num],
        ['Cast timing','ct_spd1/ct_spd',(d.ct_spd1??d.ct_spd)>0&&(d.ct_spd1??d.ct_spd)]
      ])if(value)add(family,path,field,value);
      for(const row of d.strength??[]){
        add(row.type===75?'Target-count scaling':'Conditional strength',path,'strength',{type:row.type,formula:row.formula,destination:row.dst});
        if(row.exc)follow(row.exc,[...path,'strength exception']);
      }
      for(const [side, ids] of Object.entries(node.effectIds??{})){
        for(const other of ids??[])follow(other,[...path,side]);
      }
    }else{
      for(const field of Object.keys(d).filter(key=>/^type\d+$/.test(key))){
        const type=d[field], i=field.slice(4), calc=d['calc'+i];
        const family=type===4?'CT change':type===1&&[10,11,12].includes(calc)?'HP healing':
          [2,3].includes(type)&&[10,11,12].includes(calc)?'AP/TP change':
          statusIds.has(type)?'Persistent status application':stats.has(type)?'Timed stat modifiers':effectFamilies[type];
        const value={type,calc,timing:d.timing??null,duration:d.turn??null};
        if(family)add(family,path,field,value);
        else add('Unclassified archive effect',path,field,value);
        if(d['id'+i])follow(d['id'+i],[...path,field]);
      }
      // Continue arrays are included only when they carry a resolvable archive
      // reference; unresolved arbitrary payload fields are not treated as IDs.
      for(const row of d.continues??[]){
        const ref=typeof row==='string'?row:row?.id??row?.buff??row?.skill;
        if(typeof ref==='string')follow(ref,[...path,'continues']);
      }
    }
  };
  const follow=(id,path)=>{
    if(typeof id!=='string')return;
    const ability=mapGet(abilities,id),effect=mapGet(effects,id),rows=mapGet(triggered,id),next=[...path,id];
    const compiled=mapGet(conditions,id), exception=skillExceptions&&mapGet(skillExceptions,id);
    if(Array.isArray(compiled)||exception){
      if(visited.has('exception:'+id))return;
      visited.add('exception:'+id);
      add('Resolved archive condition record',next,'source',exception?'SkillExc':'Damage Calculator condition index');
      for(const row of exception?.strcnd??compiled??[]){
        add('Conditional strength predicate',next,'strcnd',{recipient:row.tar,type:row.type,comparison:row.calc});
      }
      for(const row of exception?.targetBuff??[]){
        const ref=typeof row==='string'?row:row?.iname;
        add('Conditional granted effect',next,'targetBuff',ref);
        follow(ref,[...next,'targetBuff']);
      }
      for(const ref of [...(exception?.serialSkill??[]),...(exception?.add_skill?[exception.add_skill]:[])]){
        add('Chained or additional action',next,'serialSkill/add_skill',ref);
        follow(ref,[...next,'serialSkill/add_skill']);
      }
      if(exception&&(Number.isFinite(exception.reduce_dmg_dist_min)||Number.isFinite(exception.reduce_dmg_dist_max)))
        add('Proximity resistance',next,'reduce_dmg_dist_min/max',{minimum:exception.reduce_dmg_dist_min,maximum:exception.reduce_dmg_dist_max});
      for(const field of ['addCostRate','HandlingType','content_condtions','target_side','buffParams']){
        if(exception&&Object.hasOwn(exception,field))add('Other archive condition metadata',next,field,exception[field]);
      }
      return;
    }
    if(ability)visit('ability',id,ability,next);
    else if(effect)visit('effect',id,effect,next);
    else if(Array.isArray(rows))rows.forEach((value,i)=>visit('effect',id+'#'+i,{data:value?.data??value},next));
    else if(/^SKE_/.test(id)&&!skillExceptions)add('Condition reference outside loaded extracts',next,'reference',id);
    else if(/^(?:SK_|BUFF_|UFF_|SKE_)/.test(id))add('Reference not found in loaded archive sources',next,'reference',id);
  };
  follow(actionId,[]);
  return Object.fromEntries(evidence);
}

export function buildMechanicInventory(actions,archive,results=[]){
  const rows=new Map();
  function family(name){
    if(!rows.has(name))rows.set(name,{family:name,runtimeBlocked:new Set(),runtimePartial:new Set(),executionFailed:new Set(),
      archivePresent:new Set(),archiveBehindBlocker:new Set(),archiveOnPartial:new Set(),examples:{}});
    return rows.get(name);
  }
  function record(name,kind,action,detail){
    const row=family(name);
    row[kind].add(action.id);
    const examples=row.examples[kind]??=[];
    if(examples.length<3&&!examples.some(x=>x.id===action.id))examples.push({id:action.id,name:action.name,detail});
    row.examples[kind]=examples;
  }
  for(const action of actions){
    // These reason lists are kept distinct by the caller. Legacy reports don't
    // qualify for recursive comparison since aggregated reasons mix both.
    const known=new Set();
    for(const [kind,reasons] of [['runtimeBlocked',action.blockerReasons],['runtimePartial',action.partialReasons]]){
      for(const reason of Object.keys(reasons??{})){
        const f=mapReason(reason);known.add(f);
        record(f,kind,action,reason);
      }
    }
    for(const [f,evidence] of Object.entries(archiveMechanicGraph(action.id,archive))){
      record(f,'archivePresent',action,evidence[0]);
      if(!known.has(f)&&action.blocked)record(f,'archiveBehindBlocker',action,evidence[0]);
      if(!known.has(f)&&action.partial)record(f,'archiveOnPartial',action,evidence[0]);
    }
  }
  for(const row of results)if(row.blocked){
    record('Execution failure in audit fixture','executionFailed',row,{mode:row.pending?'charged':'instant',problem:row.problem});
  }
  return [...rows.values()].map(({family,examples,...sets})=>{
    const counts=Object.fromEntries(Object.entries(sets).map(([k,v])=>[k,v.size]));
    return {family,...counts,examples};
  }).sort((a,b)=>b.runtimeBlocked-a.runtimeBlocked||b.archiveBehindBlocker-a.archiveBehindBlocker||a.family.localeCompare(b.family));
}

export function compareMechanicInventories(before,after){
  if(!Array.isArray(before)||!Array.isArray(after))throw Error('Rebuild both snapshots with recursive inventory enabled.');
  const prev=new Map(before.map(x=>[x.family,x])), next=new Map(after.map(x=>[x.family,x]));
  const columns=['runtimeBlocked','runtimePartial','executionFailed','archivePresent','archiveBehindBlocker','archiveOnPartial'];
  return [...new Set([...prev.keys(),...next.keys()])].map(family=>({family,
    ...Object.fromEntries(columns.map(col=>[col,(next.get(family)?.[col]??0)-(prev.get(family)?.[col]??0)]))
  })).filter(({family,...counts})=>Object.values(counts).some(Boolean));
}
