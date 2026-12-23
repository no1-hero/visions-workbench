const releaseBoardStatuses=['Not started','In progress','Blocked','Staged','Live'];
const releaseNumber=value=>value===''||value==null?null:
  Number.isFinite(Number(value))&&Number(value)>=0&&Number(value)<=100000?Number(value):null;
const releaseTotals=(estimate,budget,used)=>{
  const e=releaseNumber(estimate),b=releaseNumber(budget),u=releaseNumber(used);
  return {remaining:b==null||u==null?null:b-u,variance:e==null||u==null?null:u-e};
};
const releaseValidDate=value=>{
  if(typeof value!=='string'||!/^\d{4}-\d\d-\d\d$/.test(value))return '';
  const d=new Date(value+'T12:00:00Z');return !isNaN(d)&&d.toISOString().slice(0,10)===value?value:'';
};
function releaseDateOffset(value,offset){
  if(!releaseValidDate(value)||!Number.isInteger(offset))return '';
  const d=new Date(value+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10);
}
function releaseFlags({status,due,evidence},today){
  const flags=[];
  if(releaseValidDate(due)&&releaseValidDate(today)&&due<today&&status!=='Live')flags.push('Overdue');
  if(status==='Live'&&!evidence)flags.push('Live label has no deployment evidence');
  return flags;
}
(()=> {
  const root=document.querySelector('[data-release-board]');
  if(!root)return;
  const q=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)], key='visions-workshop:release-board:v1';
  const tabs=all('[data-release-tab]'), panels=all('[data-release-panel]');
  const currentPrefer=root.dataset.releaseDefault;
  const haveTab=id=>tabs.some(tab=>tab.dataset.releaseTab===id);
  const browserState=()=>{try{const v=JSON.parse(localStorage.getItem(key)||'{}');return v&&typeof v==='object'&&!Array.isArray(v)?v:{};}catch{return {};}};
  const local=browserState(),taskEdits=Object.create(null),effort=Object.create(null);
  for(const row of all('[data-release-task]')){
    const id=row.dataset.releaseTask,src=local.taskEdits?.[id]??{};
    taskEdits[id]={due:releaseValidDate(src.due),
      status:releaseBoardStatuses.includes(src.status)?src.status:row.dataset.baseStatus};
  }
  for(const row of all('[data-release-stream]')){
    const id=row.dataset.releaseStream;
    if(!effort[id]){
      const item=local.effort?.[id]??{};
      effort[id]=Object.fromEntries(['estimated','budget','used'].map(k=>[k,releaseNumber(item[k])]));
    }
  }
  let launch=releaseValidDate(local.launch),editing=false;
  const note=q('[data-release-local-status]');
  const save=()=>{try{localStorage.setItem(key,JSON.stringify({taskEdits,effort,launch}));return true;}catch{
    note.textContent='Browser storage is unavailable. Your changes won’t survive a reload.';return false;
  }};
  function selectTab(id){
    if(!haveTab(id))id=haveTab(currentPrefer)?currentPrefer:'workstreams';
    const hrefHash=window.location.hash.slice(1);
    for(const p of panels)p.hidden=p.id!==id;
    for(const button of tabs){
      const active=button.dataset.releaseTab===id;button.setAttribute('aria-selected',String(active));
      button.tabIndex=active?0:-1;button.id='tab-'+button.dataset.releaseTab;
    }
    const currentTarget=document.getElementById(hrefHash);
    if(currentTarget&&currentTarget.id!==id&&currentTarget.closest('[data-release-panel]')?.id===id)
      requestAnimationFrame(()=>currentTarget.scrollIntoView({block:'start'}));
  }
  const tabForHash=()=>{
    const raw=window.location.hash.slice(1);if(haveTab(raw))return raw;
    return document.getElementById(raw)?.closest('[data-release-panel]')?.id??currentPrefer;
  };
  q('.release-tab-bar').setAttribute('role','tablist');
  tabs.forEach((tab,i)=>{
    tab.setAttribute('role','tab');
    tab.setAttribute('aria-controls',tab.dataset.releaseTab);
    tab.addEventListener('click',ev=>{
      ev.preventDefault();const id=tab.dataset.releaseTab;
      if(location.hash!=='#'+id)history.pushState(null,'','#'+id);
      selectTab(id);
    });
    tab.addEventListener('keydown',ev=>{
      const next=ev.key==='ArrowLeft'?(i+tabs.length-1)%tabs.length:ev.key==='ArrowRight'?(i+1)%tabs.length:ev.key==='Home'?0:ev.key==='End'?tabs.length-1:null;
      if(next!==null){ev.preventDefault();tabs[next].focus();tabs[next].click();}
    });
  });
  for(const p of panels){p.setAttribute('role','tabpanel');p.setAttribute('aria-labelledby','tab-'+p.id);}
  addEventListener('hashchange',()=>selectTab(tabForHash()));
  addEventListener('popstate',()=>selectTab(tabForHash()));
  const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const format=n=>n==null?'—':n.toLocaleString('en-US',{maximumFractionDigits:2})+' h';
  function paint(){
    for(const row of all('[data-release-task]')){
      const a=taskEdits[row.dataset.releaseTask];if(!a)continue;
      const text=row.querySelector('[data-release-status-read]');
      text.textContent=a.status;
      row.querySelector('[data-release-due-read]').textContent=a.due||'—';
      const flags=releaseFlags({...a,evidence:row.dataset.releaseEvidence==='1'},today());
      row.querySelector('[data-release-flags]').textContent=flags.join(' · ');
      row.classList.toggle('release-row-warning',flags.includes('Overdue')||flags.includes('Live label has no deployment evidence'));
      for(const input of row.querySelectorAll('[data-release-field]'))if(input!==document.activeElement)input.value=a[input.dataset.releaseField];
    }
    for(const row of all('[data-release-stream]')){
      const s=effort[row.dataset.releaseStream];
      for(const output of row.querySelectorAll('[data-release-effort-read]'))output.textContent=format(s[output.dataset.releaseEffortRead]);
      for(const input of row.querySelectorAll('[data-release-hours]'))if(input!==document.activeElement)input.value=s[input.dataset.releaseHours]??'';
      const totals=releaseTotals(s.estimated,s.budget,s.used);
      for(const output of row.querySelectorAll('[data-release-calc]'))output.textContent=format(totals[output.dataset.releaseCalc]);
    }
    for(const marker of all('[data-release-offset]')){
      const n=Number(marker.dataset.releaseOffset),label=n===0?'Launch day':'T−'+(-n);
      const date=releaseDateOffset(launch,n);
      marker.textContent=date?label+' · '+date:label;
    }
    const launchInput=q('[data-release-target]');
    if(launchInput!==document.activeElement)launchInput.value=launch;
  }
  const toggle=q('[data-release-edit-toggle]');
  toggle.hidden=false;
  toggle.addEventListener('click',()=>{
    editing=!editing;toggle.setAttribute('aria-pressed',String(editing));
    toggle.textContent=editing?'Close personal planning':'Personal planning';
    note.textContent=editing?'Your edits stay in this browser. They do not change the published tracker.':'';
    for(const x of all('.release-edit'))x.hidden=!editing;
    root.classList.toggle('release-editing',editing);
  });
  root.addEventListener('change',ev=>{
    const t=ev.target;
    if(t.matches('[data-release-field]')){
      const a=taskEdits[t.closest('[data-release-task]').dataset.releaseTask],f=t.dataset.releaseField;
      if(f==='due')a.due=releaseValidDate(t.value);
      if(f==='status'&&releaseBoardStatuses.includes(t.value))a.status=t.value;
    }else if(t.matches('[data-release-hours]')){
      if(!t.validity.valid)return;
      const a=effort[t.closest('[data-release-stream]').dataset.releaseStream];a[t.dataset.releaseHours]=releaseNumber(t.value);
    }else if(t.matches('[data-release-target]'))launch=releaseValidDate(t.value);
    else return;
    save();paint();
  });
  selectTab(tabForHash());paint();
})();
