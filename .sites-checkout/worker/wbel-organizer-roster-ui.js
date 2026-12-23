(() => {
  const root=document.querySelector('[data-organizer-roster]');
  if(!root)return;
  const q=s=>root.querySelector(s), label=q('[data-roster-event]'), status=q('[data-roster-status]');
  const form=q('form'), rows=q('[data-roster-rows]'), search=q('[type=search]'), filters=[...root.querySelectorAll('[data-roster-filter]')];
  const paste=q('[data-roster-paste]'), previewButton=q('[data-roster-preview]'), add=q('[data-roster-add]'),
    importStatus=q('[data-roster-import-status]'), copy=q('[data-roster-copy]'), backup=q('[data-roster-backup]'),
    fallback=q('[data-roster-copy-fallback]');
  let batch=null, statusBatch=null, imported=null;
  const full=q('[data-roster-full-snapshot]'), missingList=q('[data-roster-import-missing]'), exceptionNames=q('[data-roster-import-exceptions]');
  const statusPaste=q('[data-roster-status-paste]'), statusPreview=q('[data-roster-status-preview]'),
    statusApply=q('[data-roster-status-apply]'), statusReport=q('[data-roster-batch-report]'),
    statusDetail=q('[data-roster-batch-detail]'), statusRows=q('[data-roster-batch-rows]'),
    radios=[...root.querySelectorAll('[name=roster-batch-action]')];
  const verbs={confirm:'Confirm seats',check:'Record check-in',wait:'Add to waitlist'};
  const eventKey=plan=>'visions-workshop:wbel-organizer-roster:v1:'+JSON.stringify([plan.title,typeof plan.season==='string'?plan.season:'']);
  const storage=()=>window.localStorage;
  const modes={all:'All players',rsvp:'RSVP’d',confirmed:'Confirmed',checked:'Checked in',wait:'Waitlist',pending:'Needs confirmation',missing:'Awaiting check-in'};
  let roster=[], key='', filter='all', snapshot=null;
  const button=(text,action,pressed)=>{const el=document.createElement('button');el.type='button';el.className='button client-enamel';el.textContent=text;el.setAttribute('aria-pressed',String(pressed));el.addEventListener('click',action);return el;};
  const match=(row,k)=>({all:true,rsvp:row.rsvp,confirmed:row.confirmed,checked:row.checked,wait:row.wait,pending:row.rsvp&&!row.wait&&!row.confirmed,missing:row.confirmed&&!row.checked})[k];
  const normalized=name=>name.trim().normalize('NFKC').toLocaleLowerCase('en-US');
  const legacyTag=name=>/#[0-9]{4}$/.test(name.trim());
  const storedIdentity=name=>legacyTag(name)?'legacy:'+name.trim().normalize('NFC'):normalized(name);
  const identity=name=>storedIdentity(name).replace(/^@(?=[a-z0-9_.]{2,32}$)/,'');
  const searchIdentity=name=>normalized(name).replace(/^@/,'');
  const validName=name=>Boolean(name&&name.length<=64&&!/[\x00-\x1f\x7f]/.test(name)&&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(name)&&!/^<[@#]/.test(name)&&!/^https?:\/\//i.test(name));
  const clean=raw=>raw.trim().normalize('NFC').replace(/^@(?=[a-z0-9_.]{2,32}$)/i,'');
  // Only read an identified player column. Ignore emails, results, seeds,
  // statuses and all other answers. A tabular paste never becomes raw names.
  function pasteNames(raw,allowTable=true){
    const input=raw.replace(/^\uFEFF/,'').replace(/^[\r\n]+|[\r\n]+$/g,'');
    if(!input.trim())return {values:[],format:'list'};
    const first=input.split(/\r?\n/,1)[0], sep=first.includes('\t')?'\t':first.includes(',')?',':null;
    if(!sep)return {values:input.split(/\r?\n/).filter(line=>line.trim()),format:'list'};
    if(!allowTable)return {error:'For status changes, paste only the selected names or tags, one per line. A full export does not confirm or check in anyone.'};
    let field='', row=[], matrix=[], quoted=false, closed=false;
    const cell=()=>{row.push(field);field='';closed=false;};
    const record=()=>{cell();if(row.some(v=>v.trim()))matrix.push(row);row=[];};
    for(let i=0;i<input.length;i++){
      const ch=input[i];
      if(quoted){
        if(ch!=='"'){field+=ch;continue;}
        if(input[i+1]==='"'){field+='"';i++;continue;}
        quoted=false;closed=true;continue;
      }
      if(ch===sep){cell();continue;}
      if(ch==='\r'||ch==='\n'){if(ch==='\r'&&input[i+1]==='\n')i++;record();continue;}
      if(closed){if(ch===' ')continue;return {error:'Malformed export: check quoted fields and paste it again.'};}
      if(ch==='"'){if(field.trim())return {error:'Malformed export: check quoted fields and paste it again.'};field='';quoted=true;continue;}
      field+=ch;
    }
    if(quoted)return {error:'Malformed export: a quoted field was left open.'};
    record();
    const headers=matrix.shift()??[];
    if(!matrix.length||matrix.some(r=>r.length!==headers.length))return {error:'The export needs a header and rows with matching column counts.'};
    const headings=headers.map(x=>normalized(x).replace(/[._-]+/g,' ').replace(/\s+/g,' '));
    const groups=[/(?:^|\s)discord(?:\s|$)/,/^(?:participant|participant name|participant display name|display name|challonge display name|player|player name|name)$/, /^(?:challonge username|username)$/];
    const picked=groups.map(x=>headings.flatMap((v,i)=>x.test(v)?[i]:[])).find(a=>a.length)??[];
    if(picked.length!==1)return {error:'Use one Discord tag or Participant name column (with its header), or paste one handle per line.'};
    return {values:matrix.map(r=>r[picked[0]]),format:'table',column:headers[picked[0]].trim(),columnKey:headings[picked[0]]};
  }
  const linkStorageKey=()=>key.replace('wbel-organizer-roster:v1:','wbel-organizer-identity:v1:');
  function rosterAliases(){
    const raw=storage().getItem(linkStorageKey());
    const links=JSON.parse(raw??'[]');
    if(!Array.isArray(links)||links.length>512)throw Error('Saved identity links are unavailable.');
    const byKey=Map.groupBy(roster,r=>identity(r.name));
    const aliasGroups=new Map();
    for(const item of links){
      if(!item||typeof item.local!=='string')throw Error('Saved identity links are unavailable.');
      const local=byKey.get(identity(item.local));
      if(local?.length!==1)continue;
      for(const field of ['discord','challonge']){
        const alias=item[field];
        if(typeof alias!=='string'||!validName(clean(alias)))continue;
        const k=identity(clean(alias)), list=aliasGroups.get(k)??[];
        list.push({field,name:local[0].name});aliasGroups.set(k,list);
      }
    }
    return {raw,resolve(name,column){
      const k=identity(name), field=column?(column.includes('discord')?'discord':'challonge'):null;
      const available=new Set([...(byKey.get(k)??[]).map(r=>r.name),
        ...(aliasGroups.get(k)??[]).filter(a=>!field||a.field===field).map(a=>a.name)]);
      return available.size>1?null:available.values().next().value??name;
    }};
  }
  function render(){
    for(const control of filters){
      const k=control.dataset.rosterFilter;
      const n=roster.filter(r=>match(r,k)).length;
      control.textContent=modes[k]+' · '+n;control.setAttribute('aria-pressed',String(k===filter));
    }
    const pending=roster.filter(r=>match(r,'pending')).length, missing=roster.filter(r=>match(r,'missing')).length;
    q('[data-roster-followup]').textContent=pending+missing ? pending+' need confirmation · '+missing+' awaiting check-in' : 'Nobody needs confirmation or check-in.';
    copy.disabled=!pending&&!missing;backup.disabled=!roster.length;
    rows.replaceChildren();
    const absent=imported?.missing??[];
    exceptionNames.hidden=!absent.length;missingList.replaceChildren();
    for(const n of absent){const li=document.createElement('li');li.textContent=n;missingList.append(li);}
    const matching=roster.filter(r=>match(r,filter)&&searchIdentity(r.name).includes(searchIdentity(search.value)));
    for(const record of matching){
      const li=document.createElement('li'), title=document.createElement('strong'), group=document.createElement('div');
      title.textContent=record.name;li.append(title,group);
      group.setAttribute('role','group');group.setAttribute('aria-label','Status for '+record.name);
      for(const [field,name] of [['rsvp','RSVP'],['confirmed','Confirmed'],['checked','Checked in'],['wait','Waitlist']]){
        const next=button(name,e=>change(record,field,e.currentTarget),record[field]);
        next.disabled=field==='checked'&&!record.confirmed;
        group.append(next);
      }
      rows.append(li);
    }
    q('[data-roster-empty]').hidden=matching.length!==0;
    q('[data-roster-empty]').textContent=roster.length?'No players match this view.':'No players recorded for this event.';
  }
  function write(next,message,nextImported=imported,previewLinkState){
    try{
      if(previewLinkState!==undefined&&storage().getItem(linkStorageKey())!==previewLinkState){resetPreview();clearStatusBatch();status.textContent='Identity links changed. Preview again; nothing was saved.';return false;}
      if(eventKey(JSON.parse(storage().getItem('visions-workshop:wbel-event-plan:v1')||'{}')||{})!==key||storage().getItem(key)!==snapshot){resetPreview();clearStatusBatch();status.textContent='Event or roster changed in another tab. Reload before editing; nothing was saved.';return false;}
      const value=JSON.stringify(nextImported?{version:2,players:next,imported:nextImported}:next);storage().setItem(key,value);snapshot=value;
    }
    catch{status.textContent='Could not save. No roster changes were made.';return false;}
    roster=next;imported=nextImported; resetPreview(); clearStatusBatch(); render();status.textContent=message;return true;
  }
  function resetPreview(){
    batch=null;add.disabled=true;add.textContent='Add previewed RSVPs';importStatus.textContent='';fallback.hidden=true;
  }
  function stageBulk(){
    resetPreview();
    const parsed=pasteNames(paste.value);
    if(parsed.error){importStatus.textContent=parsed.error;return;}
    let links;try{links=rosterAliases();}catch(error){importStatus.textContent=error.message;return;}
    const rosterIds=new Set(roster.map(r=>identity(r.name))), seen=new Set(), names=[], present=[];
    let dup=0,invalid=0,ambiguous=0;
    for(const raw of parsed.values){
      const input=clean(raw);
      if(!validName(input)){invalid++;continue;}
      const name=links.resolve(input,parsed.columnKey);if(!name){ambiguous++;continue;}
      const k=identity(name);if(seen.has(k)){dup++;continue;}
      seen.add(k);present.push(name);
      if(rosterIds.has(k)){dup++;continue;}
      names.push(name);
    }
    const tooMany=roster.length+names.length>512;
    const summary=names.length+' new · '+dup+' duplicate · '+invalid+' invalid.'+(ambiguous?' '+ambiguous+' ambiguous identity links held.':'');
    const column=parsed.column?' Reading '+parsed.column+' only.':'';
    if(full.checked&&(parsed.format!=='table'||invalid||ambiguous||!present.length)){
      importStatus.textContent=summary+column+' A full snapshot needs a table with a valid identity in every row.';return;
    }
    let latest=null;
    if(full.checked&&imported?.columnKey&&parsed.columnKey!==imported.columnKey){
      importStatus.textContent=summary+column+' Full comparison paused: the identity column differs from the last snapshot. Use the same column, or uncheck full comparison to add only new names.';return;
    }
    if(full.checked){
      const previous=new Map([...(imported?.last??[]),...(imported?.missing??[])].map(n=>[identity(n),n]));
      const missing=[...previous].filter(([k])=>!seen.has(k)).map(([,n])=>n);
      latest={last:present,missing,columnKey:parsed.columnKey};
    }
    importStatus.textContent=summary+column+(tooMany?' Roster limit: 512. Shorten the list.':names.length?' Preview: '+names.slice(0,8).join(', ')+(names.length>8?' and '+(names.length-8)+' more.':'.'):' No new RSVPs.')+
      (latest?' '+latest.missing.length+' from earlier snapshots absent here'+(latest.missing.length?': '+latest.missing.join(', '):'.')+' Existing statuses are kept.':'');
    if((names.length||latest)&&!tooMany){batch={names,latest,links:links.raw};add.disabled=false;}
    add.textContent=latest?'Apply reviewed snapshot':'Add previewed RSVPs';
  }
  function clearStatusBatch(){
    statusBatch=null;statusApply.disabled=true;statusReport.textContent='';statusRows.replaceChildren();statusDetail.hidden=true;
  }
  function stageStatusBatch(){
    clearStatusBatch();
    const action=radios.find(el=>el.checked)?.value;
    if(!Object.hasOwn(verbs,action)){statusReport.textContent='Choose a status before previewing.';return;}
    const records=new Map(), seen=new Set();
    for(const r of roster){const k=identity(r.name);records.set(k,records.has(k)?null:r);}
    let parsed=pasteNames(statusPaste.value,false);
    if(parsed.error){
      const values=statusPaste.value.split(/\r?\n/).filter(line=>line.trim());
      if(values.length&&values.every(v=>records.has(identity(clean(v)))))parsed={values};
      else {statusReport.textContent=parsed.error;return;}
    }
    let links;try{links=rosterAliases();}catch(error){statusReport.textContent=error.message;return;}
    const buckets={Matched:[],Duplicate:[],Invalid:[],Ineligible:[],Nonmatch:[],Unchanged:[]}, edits=new Map();
    for(const raw of parsed.values){
      const input=clean(raw);
      if(!validName(input)){buckets.Invalid.push('Invalid handle');continue;}
      const name=links.resolve(input);if(!name){buckets.Ineligible.push(input+' (ambiguous link)');continue;}
      const k=identity(name);
      if(seen.has(k)){buckets.Duplicate.push(name);continue;}seen.add(k);
      const old=records.get(k);if(!old){(records.has(k)?buckets.Ineligible:buckets.Nonmatch).push(name);continue;}
      if(action==='confirm'&&old.wait||action==='check'&&(!old.confirmed||old.wait)||action==='wait'&&(old.confirmed||old.checked)){
        buckets.Ineligible.push(old.name);continue;
      }
      const field={confirm:'confirmed',check:'checked',wait:'wait'}[action];
      if(old[field]){buckets.Unchanged.push(old.name);continue;}
      buckets.Matched.push(old.name);edits.set(k,{...old,[field]:true});
    }
    statusReport.textContent=verbs[action]+': '+Object.entries(buckets).map(([label,items])=>items.length+' '+label.toLowerCase()).join(' · ')+'. No changes yet.';
    for(const [label,items] of Object.entries(buckets))if(items.length){
      const li=document.createElement('li');li.textContent=label+': '+items.join(', ');statusRows.append(li);
    }
    statusDetail.hidden=!statusRows.childElementCount;
    if(edits.size){statusBatch={action,edits,links:links.raw};statusApply.disabled=false;}
  }
  function change(previous,field,clicked){
    const record={...previous,[field]:!previous[field]};
    if(field==='confirmed'){if(record.confirmed)record.wait=false;else record.checked=false;}
    if(field==='wait'&&record.wait){record.confirmed=false;record.checked=false;}
    if(!write(roster.map(r=>r===previous?record:r),record.name+' updated in this browser.'))return;
    const group=[...rows.querySelectorAll('[role=group]')].find(el=>el.getAttribute('aria-label')==='Status for '+record.name);
    const same=group&&[...group.querySelectorAll('button')].find(el=>el.textContent===clicked.textContent);
    (same&&!same.disabled?same:filters.find(el=>el.dataset.rosterFilter===filter))?.focus();
  }
  try{
    const plan=JSON.parse(storage().getItem('visions-workshop:wbel-event-plan:v1')||'null');
    if(!plan||plan.version!==1||typeof plan.title!=='string'||!plan.title.trim()){label.textContent='Save the event name and season in Event Desk first.';return;}
    const season=typeof plan.season==='string'?plan.season:'';
    key=eventKey(plan);
    snapshot=storage().getItem(key);const saved=JSON.parse(snapshot||'[]');
    const seed=Array.isArray(saved)?saved:saved?.version===2?saved.players:null;
    if(!Array.isArray(saved)){
      const candidate=saved?.imported;
      if(!candidate||!['last','missing'].every(k=>Array.isArray(candidate[k])&&candidate[k].length<=512&&candidate[k].every(n=>typeof n==='string'&&validName(n))))
        throw Error('Invalid source snapshot');
      imported=candidate;
    }
    if(!Array.isArray(seed)||seed.length>512||seed.some(r=>!r||typeof r.name!=='string'||!r.name.trim()||r.name.length>64||
      !['rsvp','confirmed','checked','wait'].every(k=>typeof r[k]==='boolean')||(r.checked&&!r.confirmed)||(r.wait&&r.confirmed))||
      new Set(seed.map(r=>storedIdentity(r.name))).size!==seed.length)throw Error('Invalid saved roster');
    roster=seed;
    label.textContent=[plan.title,season,typeof plan.zone==='string'?plan.zone:''].filter(Boolean).join(' · ');
    if(typeof plan.checkIn==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(plan.checkIn))label.textContent+=' · Check-in closes '+plan.checkIn.replace('T',' ');
  }catch{label.textContent='The saved roster or event is unavailable. No records were changed.';return;}
  q('[data-roster-ready]').hidden=false;
  filters.forEach(control=>control.addEventListener('click',()=>{filter=control.dataset.rosterFilter;render();}));
  search.addEventListener('input',render);
  paste.addEventListener('input',resetPreview);full.addEventListener('change',resetPreview);previewButton.addEventListener('click',stageBulk);
  add.addEventListener('click',()=>{
    if(!batch)return;
    const {names,latest,links}=batch;
    const added=names.map(name=>({name,rsvp:true,confirmed:false,checked:false,wait:false}));
    const message=added.length+' RSVPs recorded in this browser.'+(latest?' Compared full snapshot; '+latest.missing.length+' absent from it.':'');
    if(write([...roster,...added],message,latest??imported,links)){paste.value='';full.checked=false;previewButton.focus();}
  });
  radios.forEach(el=>el.addEventListener('change',clearStatusBatch));
  statusPaste.addEventListener('input',clearStatusBatch);statusPreview.addEventListener('click',stageStatusBatch);
  statusApply.addEventListener('click',()=>{
    if(!statusBatch)return;
    const {action,edits,links}=statusBatch;
    if(write(roster.map(row=>edits.get(identity(row.name))||row),verbs[action]+': '+edits.size+' statuses saved in this browser.',imported,links)){
      statusPaste.value='';statusPreview.focus();
    }
  });
  copy.addEventListener('click',async()=>{
    const headings=[['pending','Needs confirmation'],['missing','Awaiting check-in']];
    const list=headings.flatMap(([mode,title])=>{
      const names=roster.filter(r=>match(r,mode)).map(r=>r.name);
      return names.length?[title+' ('+names.length+')',...names.map(n=>'- '+n),'']:[];
    }).join('\n').trim();
    if(!list)return;
    try{await navigator.clipboard.writeText(list);fallback.hidden=true;status.textContent='Follow-up list copied. Nothing sent.';}
    catch{fallback.hidden=false;const input=fallback.querySelector('textarea');input.value=list;input.focus();input.select();status.textContent='Clipboard unavailable. The follow-up list is selected for manual copy.';}
  });
  backup.addEventListener('click',()=>{
    const escape=value=>'"'+String(value).replace(/^[\s]*[=+@-]/,m=>"'"+m).replace(/"/g,'""')+'"';
    const csv=['Player,RSVP,Confirmed,Checked in,Waitlist',...roster.map(r=>[r.name,r.rsvp,r.confirmed,r.checked,r.wait].map(escape).join(','))].join('\r\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download='wbel-roster.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),500);
    status.textContent='Roster CSV downloaded. Nothing shared.';
  });
  form.addEventListener('submit',event=>{
    event.preventDefault();const name=clean(form.elements.namedItem('player').value);
    if(!validName(name)){status.textContent='Enter a player handle (1–64 characters).';return;}
    if(roster.some(r=>identity(r.name)===identity(name))){status.textContent='This player is already in the roster.';return;}
    if(roster.length>=512){status.textContent='This roster already has 512 players.';return;}
    if(write([...roster,{name,rsvp:true,confirmed:false,checked:false,wait:false}],name+' RSVP recorded in this browser.'))form.reset();
  });
  render();
})();
