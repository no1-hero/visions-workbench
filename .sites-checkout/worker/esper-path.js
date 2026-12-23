// Find the least additional SP route from the board center through already active nodes.
function planEsperPath(board, selected, stage, target, includeRoute=false) {
  const nodes=new Map(board.nodes.map(node=>[node.id,node]));
  const next=new Map([[0,[]],...board.nodes.map(node=>[node.id,[]])]);
  for(const [a,b] of board.edges) {
    next.get(a)?.push(b);
    next.get(b)?.push(a);
  }
  if(!nodes.has(target)||!board.budgets[stage-1])return {available:false,reason:'Node unavailable'};
  const budget=board.budgets[stage-1].sp;
  const spent=[...selected].reduce((sum,id)=>sum+(nodes.get(id)?.sp||0),0);
  const best=new Map([[0,{cost:0,added:[],id:0,route:[]}]]);
  const settled=new Set();
  while(true) {
    const candidate=[...best.values()].filter(p=>!settled.has(p.id))
      .sort((a,b)=>a.cost-b.cost||a.added.length-b.added.length||a.id-b.id)[0];
    if(!candidate)break;
    if(candidate.id===target) {
      const within=spent+candidate.cost<=budget;
      return {available:within,reason:within?'':'Not enough SP for the full path',added:candidate.added,cost:candidate.cost,...(includeRoute?{route:candidate.route}:{})};
    }
    settled.add(candidate.id);
    for(const id of next.get(candidate.id)||[]) {
      const node=nodes.get(id);
      if(settled.has(id)||!node||node.awake>stage)continue;
      const added=selected.has(id)?candidate.added:[...candidate.added,id];
      const cost=candidate.cost+(selected.has(id)?0:node.sp);
      const prior=best.get(id);
      if(!prior||cost<prior.cost||cost===prior.cost&&added.length<prior.added.length)best.set(id,{cost,added,id,route:[...candidate.route,id]});
    }
  }
  return {available:false,reason:nodes.get(target).awake>stage?'Requires '+nodes.get(target).awake+'★':'Path is locked at this awakening'};
}

// Tighten only long on-tile captions. The underlying game name stays in the title and focus text.
function esperTileCaption(name) {
  if (/^AP Consumption Down\b/i.test(name)) return name.replace(/^AP Consumption Down\b/i,'AP Cost Down');
  if (name.length<=22) return name;
  return name
    .replace(/Phys Dmg Reduction for Wider Attack Area\b/gi,'Wide Area Phys DR')
    .replace(/Magic Dmg Reduction for Wider Attack Area\b/gi,'Wide Area Magic DR')
    .replace(/Non-Attack Ability Activation Time Reduction\b/gi,'Non-Attack Cast Down')
    .replace(/Attack Ability Activation Time Reduction\b/gi,'Attack Cast Time Down')
    .replace(/(?:Damage|Dmg) Reduction\b/gi,'DR')
    .replace(/Attack Res Piercing Rate\b/gi,'Res Pierce')
    .replace(/Piercing Rate\b/gi,'Pierce')
    .replace(/Evocation Gauge Acquisition\b/gi,'Evocation Gauge')
    .replace(/AP Acquisition Modifier\b/gi,'AP Acquisition')
    .replace(/Critical Evasion Rate\b/gi,'Crit Evasion')
    .replace(/Debuff Reduction Rate\b/gi,'Debuff Reduction');
}

function esperComparisonRoute(board,selected,stage,target){
  const plan=planEsperPath(board,selected,stage,target,true);
  const budget=board.budgets[stage-1]?.sp, byId=new Map(board.nodes.map(node=>[node.id,node]));
  const spent=[...selected].reduce((sum,id)=>sum+(byId.get(id)?.sp||0),0);
  if(!plan.route)return {...plan,budget,spent};
  return {...plan,budget,spent,remaining:budget-spent-plan.cost,
    route:plan.route.map(id=>{
      const node=byId.get(id);
      return {id,label:node.label,sp:node.sp,purchased:selected.has(id),
        unmodeled:!node.effects?.length||node.effects.some(([,calc,value,linked])=>linked||![1,2,3].includes(calc)||!Number.isFinite(value))};
    })};
}

// Only full, connected, awakening-legal drafts can be compared.
function esperComparableAllocation(board,selected,stage){
  const budget=board.budgets[stage-1]?.sp;
  if(!Number.isInteger(budget)||budget<=0||!selected.size)return null;
  const gcd=(a,b)=>b?gcd(b,a%b):a;
  const increment=board.nodes.filter(node=>node.awake<=stage).reduce((n,node)=>gcd(n,node.sp),0);
  const full=increment?budget-budget%increment:budget;
  const ids=[...selected].sort((a,b)=>a-b), nodes=new Map(board.nodes.map(node=>[node.id,node]));
  const ready=new Set([0]);
  if(ids.some(id=>!nodes.has(id)||nodes.get(id).awake>stage))return null;
  for(let old=-1;old!==ready.size;){
    old=ready.size;
    for(const [a,b] of board.edges){
      if(ready.has(a)&&selected.has(b))ready.add(b);
      if(ready.has(b)&&selected.has(a))ready.add(a);
    }
  }
  const spent=ids.reduce((total,id)=>total+nodes.get(id).sp,0);
  return spent===full&&ids.every(id=>ready.has(id))?{stage,budget,spent,ids}:null;
}
function esperAllocationDeltas(a,b){
  const index=rows=>new Map(rows.map(row=>[row.name,row.displayValue]));
  const base=index(a),alt=index(b);
  return [...new Set([...base.keys(),...alt.keys()])].flatMap(name=>{
    const before=base.get(name)||'0',after=alt.get(name)||'0';
    return before===after?[]:[{name,before,after}];
  });
}
