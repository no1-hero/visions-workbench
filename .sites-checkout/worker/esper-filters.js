// Pure selection logic used by the reference, Formation, and dossier pickers.
const esperQuickStatOptions=[['quick-aim','22+ Aim','Aim >= 22'],['quick-agi','19+ AGI','AGI >= 19']];
const esperAimAgiRule=esperQuickStatOptions.map(row=>row[2]).join(' AND ');
const esperBaseStatOrder=['hp','mp','ap','atk','mag','dex','spd','luk'];
const esperBoardElements=['Fire','Ice','Wind','Earth','Lightning','Water','Light','Dark'];
const esperBoardAttacks=['Slash','Pierce','Strike','Missile','Magic'];
const esperBoardStatusRes={84:'Poison',88:'Paralysis',89:'Confusion',90:'Charm',96:'Slow',97:'Stop',99:'Immobilize',549:'Curse'};
const esperKey=label=>label.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const esperExtraFields={
  def:'DEF',mnd:'SPR',hit:'Accuracy',avd:'Evasion',crt:'Critical Hit Rate',crta:'Critical Evasion',cdmg:'Critical Damage',
  'board-agi':'Board AGI','hp-pct':'HP %','mp-pct':'TP %','ap-pct':'AP %','atk-pct':'ATK %','mag-pct':'MAG %','luk-pct':'Luck %',
  'all-elemental-res':'All Elemental Res','poison-activation-rate':'Poison Activation Rate','initial-ap':'Initial AP',
  'activation-time-down':'Activation Time Reduction','ap-acquisition':'Acquired AP','evocation-gauge':'Evocation Gauge Acquisition',
  'unit-res':'Unit Attack Res','area-res':'Area Attack Res','damage-limit':'Damage Limit','def-pen':'DEF Piercing Rate',
  'ap-consumption-down':'AP Consumption Reduction','magic-pen':'Magic Attack Res Piercing Rate','healing-power':'Healing Power',
  'reaction-block':'Reaction Block Rate','elemental-chain-res':'Elemental Chain Res','debuff-reduction':'Debuff Reduction Rate',
  'unit-pen':'Unit Attack Res Piercing Rate','area-pen':'Area Attack Res Piercing Rate','physical-dr-pen':'Physical Damage Reduction Piercing Rate',
  'magic-dr-pen':'Magic Damage Reduction Piercing Rate','hp-absorption':'HP Absorption','human-res':'Human Res',
  'physical-damage':'Physical Damage','magic-damage':'Magic Damage','magic-dr':'Magic Damage Reduction',
  'physical-wide-dr':'Physical Damage Reduction for Wider Attack Area','tp-damage-boost':'Damage Up via TP Consumption',
  'evocation-level':'Evocation Magic Level',
  ...Object.fromEntries(Object.values(esperBoardStatusRes).map(label=>[esperKey(label)+'-res',label+' Res'])),
  ...Object.fromEntries([...esperBoardElements,...esperBoardAttacks].flatMap(label=>[[esperKey(label)+'-attack',label+' Attack'],[esperKey(label)+'-res',label+' Res']])),
  ...Object.fromEntries(esperBoardElements.map(label=>[esperKey(label)+'-eater',label+' Eater'])),
  ...Object.fromEntries(['Man Eater','Esper Killer','Beast Killer','Demon Killer','Dragon Killer','Plantoid Killer','Avian Killer',
    'Aquatic Killer','Machina Killer','Spirit Killer','Reaper Killer','Stone Killer'].map(label=>[esperKey(label),label]))
};
const esperStatOrder=[...esperBaseStatOrder,...Object.keys(esperExtraFields)];
const esperStatLabel=k=>esperExtraFields[k]||({hp:'HP',mp:'TP',ap:'AP',atk:'ATK',mag:'MAG',dex:'DEX',spd:'AGI',luk:'Luck'})[k];
const esperCriterionFields=[...esperStatOrder,'element','recorded-board','recorded-evocation'];
const esperCriterionOperators=[['gte','At least (≥)'],['lte','At most (≤)'],['gt','Greater than (>)'],['lt','Less than (<)'],['eq','Equals / is'],['ne','Does not equal / is not'],['blank','Not recorded']];
const esperCriterionKeys=['esper-join',...['1','2'].flatMap(n=>['esper-field','esper-op','esper-value'].map(key=>key+n))];
const esperCriterionElements=['fire','ice','wind','earth','lightning','water','light','dark','non elemental'];

function esperCriterionSettings(params,n){
  const input=(params.get('esper-field'+n)||'').toLowerCase();
  const field=Object.hasOwn(workshopStatAliases,input)?workshopStatAliases[input]:input,op=params.get('esper-op'+n)||'';
  if(!esperCriterionFields.includes(field))return {field:'',op:'',value:'',ready:false};
  const numeric=esperStatOrder.includes(field);
  const allowed=numeric?esperCriterionOperators.map(([id])=>id):['eq','ne','blank'];
  const value=(params.get('esper-value'+n)||'').trim().slice(0,32);
  if(!allowed.includes(op))return {field,op:'',value,ready:false};
  return {field,op,value,ready:op==='blank'||value!==''};
}
function esperFilterSettings(params,defaultSort='spd'){
  const q=(params.get('q')||'').trim().slice(0,100);
  const statKeys=['name',...esperStatOrder];
  const sort=statKeys.includes(params.get('sort'))?params.get('sort'):defaultSort;
  const input=(params.get('stat')||'').toLowerCase(),lane=Object.hasOwn(workshopStatAliases,input)?workshopStatAliases[input]:input;
  const stat=esperStatOrder.includes(lane)?lane:'';
  const order=['asc','desc'].includes(params.get('order'))?params.get('order'):'';
  const minRaw=(params.get('min')||'').trim();
  const aimAgiPreset=params.get('aim-agi')==='1';
  const quickStats=esperQuickStatOptions.filter(([key])=>aimAgiPreset||params.get(key)==='1').map(([key])=>key);
  return {q,sort,stat,order,quickStats,statRule:(params.get('stat-rule')||'').slice(0,workshopStatRuleLength+1),min:stat&&/^\d{1,6}$/.test(minRaw)?Number(minRaw):null,
    element:(params.get('element')||'').slice(0,30),board:(params.get('board')||'').slice(0,120),evocation:(params.get('evocation')||'').slice(0,30),
    criteria:[esperCriterionSettings(params,1),esperCriterionSettings(params,2)],criterionJoin:params.get('esper-join')==='or'?'or':'and'};
}
function matchEsperCriterion(row,criterion){
  const {field,op,value}=criterion;
  const numeric=esperStatOrder.includes(field);
  if(numeric){
    const recorded=row.statValues?.[field];
    if(op==='blank')return !Number.isFinite(recorded);
    if(!Number.isFinite(recorded)||!/^[+-]?\d{1,6}(?:\.\d{1,2})?$/.test(value))return false;
    const target=Number(value);
    return ({gte:recorded>=target,lte:recorded<=target,gt:recorded>target,lt:recorded<target,eq:recorded===target,ne:recorded!==target})[op]===true;
  }
  if(field==='element'){
    const recorded=(row.elements||[]).map(lookupText).filter(value=>esperCriterionElements.includes(value));
    if(op==='blank')return recorded.length===0;
    const target=lookupText(value);
    if(!recorded.length||!esperCriterionElements.includes(target))return false;
    return op==='eq'?recorded.includes(target):!recorded.includes(target);
  }
  const recorded=field==='recorded-board'?row.boardRecorded:field==='recorded-evocation'?row.evocationRecorded:null;
  if(op==='blank')return typeof recorded!=='boolean';
  const target=value.toLowerCase();
  if(typeof recorded!=='boolean'||!['yes','no'].includes(target))return false;
  return (recorded===(target==='yes'))===(op==='eq');
}
// Board stats are attainable potential, not a change to the user's build.
function esperStatQuery(q){
  const m=String(q??'').trim().match(/^(?:(.*?)\s+)?([a-z][a-z0-9-]*)(?:\s*(>=|<=|!=|==|[=<>])\s*|\s+)([+-]?\d{1,6}(?:\.\d{1,4})?)$/i);
  if(!m)return null;
  const word=m[2].toLowerCase(),key=Object.hasOwn(workshopStatAliases,word)?workshopStatAliases[word]:word;
  return esperStatOrder.includes(key)?{text:m[1]??'',key,op:m[3]??'>=',value:Number(m[4])}:null;
}
function esperBoardMatches(tree,base,accepts,comparisons,wantMax=''){
  if(!tree?.root)return accepts(base)?{values:base,bonus:{},cost:0}:null;
  const initial={...base};
  for(const k of Object.keys(tree.limits))if(!Number.isFinite(initial[k]))initial[k]=0;
  if(!wantMax&&accepts(initial))return {values:initial,bonus:{},cost:0};
  // Comparisons outside the full node sum cannot change on any route.
  // A nonnegative stat only needs a distinct bucket while a future threshold
  // can distinguish it. Keep the actual values in the witness for display.
  const keys=[],limits=[];
  for(const [key,[minus,plus]] of Object.entries(tree.limits)){
    const low=initial[key]+minus,high=initial[key]+plus;
    const tests=comparisons.filter(c=>c.key===key&&c.value>=low&&c.value<=high);
    if(key!==wantMax&&!tests.length)continue;
    keys.push(key);
    limits.push(key===wantMax||minus!==0?Infinity:Math.floor(Math.max(...tests.map(c=>c.value))-initial[key])+1);
  }
  if(!keys.length)return accepts(initial)?{values:initial,bonus:{},cost:0}:null;
  // Find a cheap witness for disjunctions without building the full Cartesian
  // product. Every witness still has to satisfy the original complete rule.
  if(!wantMax&&keys.length>1&&comparisons.some(c=>c.key!==keys[0])){
    let witness=null;
    for(const key of keys){
      const match=esperBoardMatches(tree,base,accepts,comparisons.filter(c=>c.key===key));
      if(match&&(!witness||match.cost<witness.cost))witness=match;
    }
    if(witness)return witness;
  }
  const header=new Map(keys.map((k,i)=>[k,i]));
  const zero=keys.map(()=>0),zeroKey=zero.join(',');
  const signature=values=>values.map((v,i)=>Math.min(v,limits[i])).join(',');
  function fold([cost,effects,children,id]){
    if(cost>tree.sp)return new Map();
    const own=zero.slice();
    for(const [key,value] of effects)if(header.has(key))own[header.get(key)]+=value;
    let states=new Map([[signature(own),[own,cost,id?[id]:[]]]]);
    for(const child of children){
      const branch=fold(child);
      if(!branch.size)continue;
      const next=new Map(states);
      for(const [a,ac,an] of states.values())for(const [b,bc,bn] of branch.values()){
        const c=ac+bc;if(c>tree.sp)continue;
        const vec=a.map((v,i)=>v+b[i]),key=signature(vec);
        if(!next.has(key)||next.get(key)[1]>c)next.set(key,[vec,c,[...an,...bn]]);
      }
      states=next;
    }
    // A non-root branch with no measurable benefit need not be taken.
    if(cost&&states.size===1&&states.has(zeroKey))return new Map();
    return states;
  }
  let best=null;
  for(const [vec,cost,nodes] of fold(tree.root).values()){
    const values={...initial},bonus={};
    keys.forEach((k,i)=>{
      // Zero investment is not the same as an absent or unrecorded stat.
      if(Number.isFinite(initial[k]))values[k]=initial[k]+vec[i];
      if(vec[i])bonus[k]=vec[i];
    });
    if(!accepts(values))continue;
    const n=wantMax?values[wantMax]??-Infinity:0,old=wantMax?best?.values[wantMax]??-Infinity:0;
    if(!best||n>old||n===old&&cost<best.cost)best={values,bonus,cost,nodes};
  }
  return best;
}
function esperBoardEvidence(result){
  if(!result?.cost)return '';
  let parts=Object.entries(result.bonus).filter(([k])=>k!=='board-agi'||!Object.hasOwn(result.bonus,'spd')).map(([k,v])=>{
    const label=k==='board-agi'?'AGI':esperStatLabel(k);
    return k.endsWith('-pct')?label.replace(/ %$/,'')+' +'+v+'%':label+' +'+v;
  });
  return parts.join(' · ')+' on board · '+result.cost+' SP';
}
const esperRouteIds=raw=>{
  if(!raw)return [];
  if(typeof raw!=='string'||raw.length>300||!/^\d{1,3}(?:,\d{1,3}){0,89}$/.test(raw))return null;
  const values=raw.split(',').map(Number);
  return values.every(n=>n>0)&&new Set(values).size===values.length?values.sort((a,b)=>a-b):null;
};
function esperCommitPlan(row,route,current,accepts){
  const tree=row.statTree;
  if(!tree?.budgets?.length||!route?.length)return null;
  const same=current?.id?.toLowerCase()===row.id.toLowerCase();
  const originalStage=same?String(current.stage||''):'';
  const originalNodes=esperRouteIds(same?current.nodes:'');
  const fail=reason=>({reason});
  if(!originalNodes)return fail('The current board is invalid. Open Esper Board to review it.');
  const stage=originalStage?Number(originalStage):tree.budgets.length;
  const budget=tree.budgets[stage-1];
  if(!Number.isInteger(stage)||!Number.isFinite(budget))return fail('This route needs a different awakening. Your board was not changed.');
  const wanted=new Set([...originalNodes,...route]);
  const values={...(row.statStages?.[stage-1]??row.statValues)},found=new Set();
  for(const key of Object.keys(tree.limits))if(!Number.isFinite(values[key]))values[key]=0;
  let cost=0,locked=false;
  function walk([sp,effects,children,id,awake],connected){
    const selected=!id||wanted.has(id);
    if(selected&&connected){
      if(id){found.add(id);cost+=sp;locked||=awake>stage;}
      for(const [key,n] of effects)values[key]=(values[key]??0)+n;
    }
    for(const child of children)walk(child,selected&&connected);
  }
  walk(tree.root,true);
  if(locked)return fail('This route needs a higher awakening. Your board was not changed.');
  if(found.size!==wanted.size)return fail('The route or existing board is disconnected. Your board was not changed.');
  if(cost>budget)return fail('This route would exceed the SP budget with your existing nodes. Your board was not changed.');
  if(!accepts(values))return fail('Your existing nodes change the matched stats. This selection would no longer meet the filter.');
  return {id:row.id,stage,nodes:[...found].sort((a,b)=>a-b),cost,
    expected:{id:String(current?.id||''),stage:String(current?.stage||''),nodes:esperRouteIds(current?.nodes||'')??[]}};
}
function filterEspers(rows,filters,{commit=false,current=null}={}){
  const {q,sort,stat,order,min,element,board,evocation,criteria=[],criterionJoin}=filters;
  const quick=esperStatQuery(q),statRule=workshopStatRules(filters.statRule,esperStatOrder);
  const quickRule=esperQuickStatOptions.filter(([key])=>filters.quickStats?.includes(key)).map(row=>row[2]).join(' AND ');
  const presetMatch=quickRule?workshopStatRules(quickRule,esperStatOrder):null;
  const quickMatch=quick?workshopStatRules(quick.key+' '+quick.op+' '+quick.value,esperStatOrder):null;
  const active=criteria.filter(c=>c.ready);
  const words=lookupText(quick?quick.text:q).split(' ').filter(Boolean);
  const direction=(order||(sort==='name'?'asc':'desc'))==='asc'?1:-1;
  const byName=(a,b)=>a.name.localeCompare(b.name,'en')||a.id.localeCompare(b.id,'en');
  const sortBoard=Object.hasOwn(esperExtraFields,sort);
  const comparisons=[...statRule.comparisons,...(presetMatch?.comparisons??[]),...(quickMatch?.comparisons??[]),
    ...(stat?[{key:stat,op:'>=',value:min??1}]:[]),
    ...active.filter(c=>esperStatOrder.includes(c.field)&&c.op!=='blank'&&/^[+-]?\d{1,6}(?:\.\d{1,2})?$/.test(c.value))
      .map(c=>({key:c.field,op:c.op,value:Number(c.value)}))];
  return rows.flatMap(row=>{
    if(statRule.error||!words.every(word=>lookupText(row.name+' '+(row.evocationName||'')+' '+row.id).includes(word))||
      element&&!row.elements.includes(element)||board&&!Object.hasOwn(row.boardBonuses,board)||evocation&&!row.evocationFacets.includes(evocation))return [];
    const accepts=values=>statRule.match(values)&&(!presetMatch||presetMatch.match(values))&&(!quickMatch||quickMatch.match(values))&&
      (!stat||(values[stat]??-Infinity)>=(min??1))&&(!active.length||(criterionJoin==='or'?
        active.some(c=>matchEsperCriterion({...row,statValues:values},c)):active.every(c=>matchEsperCriterion({...row,statValues:values},c))));
    const boardResult=esperBoardMatches(row.statTree,row.statValues,accepts,comparisons,sortBoard?sort:'');
    if(!boardResult)return [];
    const zero={...row.statValues};
    for(const key of Object.keys(row.statTree?.limits??{}))if(!Number.isFinite(zero[key]))zero[key]=0;
    const boardCommit=commit&&boardResult.nodes?.length&&!accepts(zero)?
      esperCommitPlan(row,boardResult.nodes,current,accepts):null;
    return [{...row,filteredStats:boardResult.values,boardStatMatch:esperBoardEvidence(boardResult),...(boardCommit?{boardCommit}:{})}];
  }).sort((a,b)=>{
    if(sort==='name')return direction*byName(a,b);
    const av=(sortBoard?a.filteredStats:a.statValues)[sort],bv=(sortBoard?b.filteredStats:b.statValues)[sort];
    const hasA=Number.isFinite(av),hasB=Number.isFinite(bv);
    return Number(hasB)-Number(hasA)||(hasA&&hasB?direction*(av-bv):0)||byName(a,b);
  });
}
