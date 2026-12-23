// Unit Browser uses the same archive effect IDs and source unit joins as the
// Effects Guide. It intentionally never searches page prose, gear or VC data.
const rosterEffectRoles={
  target:'Applied to targets',self:'Received by the caster',ally:'Received by allies',
  resist:'Changes resistance',innate:'Innate resistance',immune:'Nullifies',remove:'Removes',
  conditional:'Conditional application'
};
const rosterEffectLabelKey=value=>String(value??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en');
const rosterEffectKey=value=>String(value).normalize('NFKD').replace(/\p{Diacritic}/gu,'')
  .toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const rosterEffectUnitId=row=>String(row?.slug??'').replaceAll('-','_').toUpperCase();
// A match means at least one archived kit effect in the stated groups.
const unitKitEffectFamilies=[
  ['offensive','Offensive',['Guaranteed Hit','Reaction Block Rate']],
  ['defensive','Defensive',['Barrier','Protect','Shell']],
  ['utility','Utility',['Haste','Quicken','Regen','AP Auto-Restore','Buff Turn Extension']]
];
function unitKitEffectFamilyFacet(params){
  const index=rosterEffectIndex??=buildRosterEffectIndex(effectsGuideArchive());
  const requested=new Set(params.getAll('kit-family').flatMap(value=>value.split(',')));
  const values=unitKitEffectFamilies.filter(([id])=>requested.has(id)).map(([id])=>id);
  return {key:'kit-family',label:'Kit effects',value:values.join(','),values,
    match:row=>[...(index.families.get(rosterEffectUnitId(row))||[])]};
}
function unitKitEffectFamilyChips(facet,showScope=false){
  const options=unitKitEffectFamilies.map(([id,label,groups])=>
    '<label class="unit-picker-radio-option" title="'+e(groups.join(', '))+'"><input type="checkbox" name="kit-family" value="'+id+
    '" aria-label="'+label+' kit effects"'+(facet.values.includes(id)?' checked':'')+'><span>'+label+'</span></label>').join('');
  return '<fieldset class="unit-picker-inline-facet" data-unit-kit-families><legend>Kit effects</legend><div class="unit-picker-radio-options">'+
    options+'</div><small>Matches listed kit effects, not unit roles. Select any; none shows all.</small>'+
    (showScope?'<p class="sub"><small>'+unitKitEffectFamilies.map(([,label,names])=>'<strong>'+e(label)+':</strong> '+e(names.join(', '))+'.').join(' ')+' Use Effect for a specific effect or recipient. A link is not always a grant.</small></p>':'')+'</fieldset>';
}
function buildRosterEffectIndex(archive){
  const byKey=new Map(),byLabel=new Map(),byUnit=new Map(),families=new Map();
  const add=(key,label,codes,alternatives=[])=>{
    if(!codes.length)return;
    byKey.set(key,label);
    for(const alias of [label,...alternatives]){
      const normalized=rosterEffectLabelKey(alias);
      if(!byLabel.has(normalized))byLabel.set(normalized,new Set());
      byLabel.get(normalized).add(key);
    }
    for(const code of codes){
      const unit=archive.unitIds[code];
      if(!unit)continue;
      if(!byUnit.has(unit))byUnit.set(unit,new Set());
      byUnit.get(unit).add(key);
    }
  };
  for(const [category,rows] of archive.categories){
    const categoryKey=rosterEffectKey(category);
    for(const [name,,,,,,evidence] of rows){
      // Category-qualified keys are stable and don't collapse different effect rows
      // sharing a normalized name in another group.
      const base=categoryKey+'/'+rosterEffectKey(name);
      let key=base;
      for(let n=2;byKey.has(key);n++)key=base+'-'+n;
      const units=evidence.unitIndices??[...new Set((evidence.abilities||[]).flatMap(i=>archive.abilityRefs[i]?.slice(1)||[]))];
      for(const [family,,names] of unitKitEffectFamilies)if(names.includes(name))
        for(const code of units){
          const id=archive.unitIds[code];if(!id)continue;
          if(!families.has(id))families.set(id,new Set());
          families.get(id).add(family);
        }
      const isDmgLimit=name==='Damage Limit';
      const display=isDmgLimit?'Dmg Limit':name;
      add(key,display,units,[rosterEffectKey(name),...(isDmgLimit?['Damage Limit','Dmg Cap','Damage Cap']:[])]);
      for(const [role,codes] of Object.entries(evidence.roleUnitIndices||{})){
        if(!Object.hasOwn(rosterEffectRoles,role))continue;
        add(key+'/'+role,display+' — '+rosterEffectRoles[role],codes,isDmgLimit?[name+' — '+rosterEffectRoles[role]]:[]);
      }
    }
  }
  return {byKey,byLabel,byUnit,families,options:[...byKey].sort(([a,labelA],[b,labelB])=>labelA.localeCompare(labelB,'en',{numeric:true})||a.localeCompare(b,'en'))};
}
let rosterEffectIndex;
function rosterEffectFacet(rows,params,archive=effectsGuideArchive()){
  const index=archive===effectsGuideArchive()?(rosterEffectIndex??=buildRosterEffectIndex(archive)):buildRosterEffectIndex(archive);
  const {byKey,byLabel,byUnit,options}=index;
  const raw=String(params.get('effect')??'').trim().slice(0,180);
  const normalized=rosterEffectLabelKey(raw);
  const named=byLabel.get(normalized);
  const value=byKey.has(normalized)?normalized:named?.size===1?[...named][0]:raw;
  const inputValue=byKey.get(value)||raw;
  const present=new Set();
  for(const row of rows)for(const key of byUnit.get(rosterEffectUnitId(row))||[])present.add(key);
  return {key:'effect',label:'Kit effect',options:options.filter(([key])=>present.has(key)||key===value),
    value,inputValue,match:row=>[...(byUnit.get(rosterEffectUnitId(row))||[])],
    unmatched:Boolean(raw&&!byKey.has(value))};
}

// Advanced unit-kit search operates on archive IDs, not on displayed prose.
function unitKitSearchParse(raw){
  const text=String(raw??'').normalize('NFKC').trim();
  if(!text.startsWith('!'))return null;
  const command=/^!([a-z_]+)\s*=\s*(.+)$/i.exec(text);
  if(!command)return {error:'Use !option=value for an advanced unit search.'};
  const op=command[1].toLowerCase(),value=rosterEffectLabelKey(command[2]);
  const accepted={stat_res:['poison'],buff:['poison_res','poison_atk'],break:['poison_res'],skill_name:null};
  if(!Object.hasOwn(accepted,op))return {error:'Unknown advanced unit search command.'};
  if(!value||accepted[op]&&!accepted[op].includes(value))return {error:'That value is not supported by this search.'};
  return {op,value};
}
function buildUnitKitSearchIndex(units,abilities,effects){
  const byUnit=new Map(),cache=new Map();
  function scan(root){
    if(cache.has(root))return cache.get(root);
    const results=[],seen=new Set(),stack=[{id:root,via:[]}];
    while(stack.length){
      const {id,via}=stack.pop();
      if(seen.has(id))continue;
      seen.add(id);
      if(Object.hasOwn(abilities,id)){
        const refs=abilities[id].effectIds;
        for(const scope of ['self','target'])for(const next of refs?.[scope]||[]){
          if(Object.hasOwn(effects,next))stack.push({id:next,via:[...via,id]});
        }
      }else if(Object.hasOwn(effects,id)){
        const data=effects[id].data||{};
        for(const f of Object.keys(data)){
          const match=/^type(\d+)$/.exec(f);
          if(!match)continue;
          const n=match[1],calc=data['calc'+n],value=data['val'+n+'1']??data['val'+n];
          if(data[f]===526&&calc===30){
            const next=data['id'+n];
            if(typeof next==='string'&&(Object.hasOwn(abilities,next)||Object.hasOwn(effects,next)))
              stack.push({id:next,via:[...via,id]});
          }
          if(data[f]!==84)continue;
          const lane=calc===21?'buff:poison_atk':[1,3].includes(calc)&&Number.isFinite(value)&&value!==0?
            (value>0?'buff':'break')+':poison_res':'';
          if(lane)results.push({lane,effectId:id,via,calc,...(lane.endsWith(':poison_res')?{value}:{})});
        }
      }
    }
    cache.set(root,results);
    return results;
  }
  for(const unit of Object.values(units)){
    const witnesses=new Map();
    const add=(key,row)=>{
      if(!witnesses.has(key))witnesses.set(key,[]);
      witnesses.get(key).push(row);
    };
    const raw=unit.statsByTier?.at(-1)?.cpo;
    if(Number.isFinite(raw)&&raw>=1)add('stat_res:poison',{stat:'cpo',value:raw});
    const roots=new Set();
    for(const spec of [unit.abilityIds,unit.masteryAbilityIds,unit.dreamEnhancements?.abilityIds,
      ...Object.values(unit.formationAbilityIds||{}),Object.values(unit.resolvedAbilityIds||{})])
      for(const id of Array.isArray(spec)?spec:typeof spec==='string'?[spec]:[])if(typeof id==='string')roots.add(id);
    for(const id of roots){
      if(!Object.hasOwn(abilities,id))continue;
      const name=String(abilities[id].name||'').trim();
      const localized=name&&name!==id&&!/^(?:SK|BUFF|UN)_/i.test(name)?name:'';
      const proof={abilityId:id,...(localized?{name:localized}:{})};
      if(localized)add('skill_name:'+rosterEffectLabelKey(localized),proof);
      for(const {lane,...row} of scan(id))add(lane,{...proof,...row});
    }
    byUnit.set(unit.id,witnesses);
  }
  return byUnit;
}
let unitKitSearchPromise;
function loadUnitKitSearchIndex(){
  return unitKitSearchPromise??=(Promise.all(['units','abilities','effects'].map(tableData))
    .then(([units,abilities,effects])=>buildUnitKitSearchIndex(units,abilities,effects))
    .catch(error=>{unitKitSearchPromise=null;throw error;}));
}
function unitKitSearchProof(index,id,query){
  return query&&!query.error?index?.get(id)?.get(query.op+':'+query.value)||[]:[];
}
function unitKitSearchLabels(proofs,query){
  return [...new Set(proofs.map(proof=>{
    if(query.op==='stat_res')return 'Innate Poison Res +'+proof.value;
    const label=proof.name||proof.abilityId;
    if(query.op==='skill_name')return label;
    if(query.value==='poison_atk')return label+' · Inflicts Poison';
    return label+' · Poison Res '+(proof.value>0?'+':'')+proof.value;
  }))];
}

function unitKitSearchHelp(){
  return '<details class="unit-kit-search-help"><summary>Advanced unit search</summary><dl>'+
    '<dt>Innate Poison Res</dt><dd><code>!stat_res=poison</code></dd>'+
    '<dt>Grants Poison Res</dt><dd><code>!buff=poison_res</code></dd>'+
    '<dt>Inflicts Poison</dt><dd><code>!buff=poison_atk</code></dd>'+
    '<dt>Lowers Poison Res</dt><dd><code>!break=poison_res</code></dd>'+
    '<dt>Exact English ability name</dt><dd><code>!skill_name=Bio</code></dd></dl></details>';
}
