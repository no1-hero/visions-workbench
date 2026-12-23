const workshopMatchupKey='visions-workshop:matchup-lab:v1';
function matchupSnapshot(input,result,labels,scenario,health,states){
  const stages={};
  for(const hit of result.hits){
    for(const {label,value} of hit.stages)stages[label]=(stages[label]??0)+value;
    stages['Chains']=(stages['Chains']??0)+hit.beforeCap;
  }
  stages['Dmg Limit']=result.total;
  return {name:labels.attacker,move:labels.move,target:labels.target,mode:labels.mode,scope:scenario,
    total:result.total,hitDamage:result.hits.map(h=>h.damage),stages,
    effective:result.resistance,health:health?[health.current,health.remaining]:null,
    states:states.map(row=>row.label),approximate:labels.approximate,...(labels.assumptions?.length?{assumptions:labels.assumptions}:{})};
}
function validMatchupSnapshot(row){
  const max=1e12, num=x=>Number.isSafeInteger(x)&&Math.abs(x)<=max;
  const str=(x,max)=>typeof x==='string'&&x.length<=max;
  const numbers=(r,n)=>r&&typeof r==='object'&&!Array.isArray(r)&&Object.entries(r).length<=n&&Object.entries(r).every(([k,v])=>str(k,54)&&num(v));
  return row&&str(row.name,150)&&str(row.move,180)&&str(row.target,180)&&str(row.mode,40)&&
    Array.isArray(row.scope)&&row.scope.length<=59&&row.scope.every(x=>x===null||typeof x==='boolean'||num(x)||typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=max||str(x,1200))&&num(row.total)&&
    Array.isArray(row.hitDamage)&&row.hitDamage.length>=1&&row.hitDamage.length<=20&&row.hitDamage.every(num)&&row.hitDamage.reduce((a,b)=>a+b,0)===row.total&&
    numbers(row.stages,20)&&row.stages['Dmg Limit']===row.total&&numbers(row.effective,5)&&
    (row.health===null||Array.isArray(row.health)&&row.health.length===2&&row.health.every(num))&&
    Array.isArray(row.states)&&row.states.length<=5&&row.states.every(x=>str(x,100))&&
    (row.assumptions===undefined||Array.isArray(row.assumptions)&&row.assumptions.length<=8&&row.assumptions.every(x=>str(x,160)));
}
function matchupSameTarget(a,b){return JSON.stringify(a.scope)===JSON.stringify(b.scope);}
function matchupShareHash(a,b){
  if(!validMatchupSnapshot(a)||!validMatchupSnapshot(b)||!matchupSameTarget(a,b))return '';
  return '#matchup='+encodeURIComponent(JSON.stringify({v:1,a,b}));
}
function readMatchupHash(hash){
  if(!hash.startsWith('#matchup=')||hash.length>12000)return null;
  try{const result=JSON.parse(decodeURIComponent(hash.slice(9)));
    return result.v===1&&validMatchupSnapshot(result.a)&&validMatchupSnapshot(result.b)&&matchupSameTarget(result.a,result.b)?result:null;
  }catch{return null;}
}
function initMatchupLab(page){
  const panel=page.querySelector('[data-matchup-lab]');
  if(!panel)return null;
  const pin=panel.querySelector('[data-matchup-pin]'),clear=panel.querySelector('[data-matchup-clear]'),
    share=panel.querySelector('[data-matchup-share]'),link=panel.querySelector('[data-matchup-link]'),
    status=panel.querySelector('[data-matchup-status]'), cards=panel.querySelector('[data-matchup-cards]'),
    breakdown=panel.querySelector('[data-matchup-breakdown]'),differences=panel.querySelector('[data-matchup-differences]');
  const fmt=new Intl.NumberFormat('en-US'),signed=n=>(n>0?'+':'')+fmt.format(n);
  let shared=readMatchupHash(location.hash),baseline=shared?.a??null,current=null;
  if(!baseline)try{const row=JSON.parse(sessionStorage.getItem(workshopMatchupKey)||'null');if(validMatchupSnapshot(row))baseline=row;}catch{}
  function create(tag,text,cls){const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node;}
  function card(label,row){
    const box=create('article',null,'matchup-card');
    box.append(create('h3',label));
    if(!row){box.append(create('p','No matching forecast yet.'));return box;}
    box.append(create('p',row.name+' · '+row.move),create('strong',fmt.format(row.total)+' damage'),
      create('p',row.hitDamage.map(n=>fmt.format(n)).join(' + ')+' · '+row.hitDamage.length+(row.hitDamage.length===1?' hit':' hits')));
    if(row.health)box.append(create('p',fmt.format(row.health[1])+' / '+fmt.format(row.health[0])+' starting HP left before survival effects'));
    if(row.states.length)box.append(create('p',row.states.join(' · ')));
    if(row.assumptions?.length)box.append(create('p','Estimate: '+row.assumptions.join(' '),'source-note'));
    else if(row.approximate)box.append(create('p','Some inputs use estimates or manual values.','source-note'));
    return box;
  }
  function paint(){
    const b=shared?.b??current, ok=Boolean(baseline&&b&&matchupSameTarget(baseline,b));
    pin.disabled=!current;clear.hidden=!baseline;share.disabled=!ok;
    cards.replaceChildren(card('A · Pinned',baseline),card('B · '+(shared?'Shared':'Current'),baseline&&!ok?null:b));
    breakdown.hidden=!ok;
    if(!baseline)status.textContent='Set up a forecast below, then pin it as Build A.';
    else if(b&&!ok)status.textContent='The target or battle setup changed. Restore it or pin a new Build A.';
    else if(!b)status.textContent='Build A is pinned. Change the attacker, attack, or a build stat to see Build B.';
    else status.textContent=baseline.target+' · '+baseline.mode+' · '+signed(b.total-baseline.total)+' damage for B'+(shared?' · Shared snapshot':'');
    differences.replaceChildren();
    if(!ok)return;
    const rows=new Set([...Object.keys(baseline.stages),...Object.keys(b.stages)]);
    for(const label of rows){
      const av=baseline.stages[label],bv=b.stages[label];
      if(av===bv&&label!=='Dmg Limit')continue;
      const tr=create('tr'),th=create('th',label);th.scope='row';tr.append(th,
        create('td',av==null?'—':fmt.format(av)),create('td',bv==null?'—':fmt.format(bv)),
        create('td',av==null||bv==null?'—':signed(bv-av)));
      differences.append(tr);
    }
  }
  function cleanLink(){link.hidden=true;link.value='';}
  function removeShared(){
    if(!shared)return;
    shared=null;history.replaceState(null,'',location.pathname+location.search);
  }
  pin.addEventListener('click',()=>{
    if(!current)return;
    removeShared();baseline=current;
    try{sessionStorage.setItem(workshopMatchupKey,JSON.stringify(baseline));}catch{}
    cleanLink();paint();status.textContent='Build A pinned. Change the attacker, attack, or a build stat below; leave the target and battle setup alone.';
  });
  clear.addEventListener('click',()=>{
    removeShared();baseline=null;
    try{sessionStorage.removeItem(workshopMatchupKey);}catch{}
    cleanLink();paint();
  });
  share.addEventListener('click',async()=>{
    const hash=matchupShareHash(baseline,shared?.b??current);
    if(!hash)return;
    const url=new URL(location.pathname,location.origin);url.hash=hash;
    link.value=url.href;
    try{await navigator.clipboard.writeText(url.href);status.textContent='Comparison link copied.';}
    catch{link.hidden=false;link.focus();link.select();status.textContent='Copy the comparison link from the field below.';}
  });
  paint();
  return row=>{current=validMatchupSnapshot(row)?row:null;cleanLink();paint();};
}
