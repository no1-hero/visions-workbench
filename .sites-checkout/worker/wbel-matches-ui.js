import {emptyMatchLedger,latestMatch,parseMatchBackup,recordMatch,changeMatchStatus,mergeMatchBackups,
  matchLedgerMaxBytes} from './wbel-match-ledger.v1.js';
import {wbelChoiceButtons} from './wbel-unit-picker.v1.js';

const root=document.querySelector('[data-match-desk]');
if(root){
  const get=s=>root.querySelector(s),make=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text||''});
  const title=s=>s.charAt(0).toUpperCase()+s.slice(1);
  const key='visions-workshop:wbel-match-ledger:v1';
  const form=get('[data-match-form]'),fields=get('[data-match-fields]'),filter=get('[data-match-filter]');
  const history=get('[data-match-history]'),actions=get('[data-match-actions]');
  const status=get('[data-match-desk-status]'),review=get('[data-match-review]'),decision=get('[data-match-decision]');
  const decisionForm=get('[data-match-decision-form]'),reason=decisionForm.elements.namedItem('reason');
  const newMatch=get('[data-match-new]'),importer=get('[data-match-import]'),download=get('[data-match-export]');
  const inputs=['division','round','match','scheduled','zone','participantA','participantB','scoreA','scoreB','notes'];
  const empty=()=>Object.fromEntries(inputs.map(id=>[id,id==='zone'?eventZone:'']));
  const feedback=text=>{status.textContent=text;};
  let ledger=emptyMatchLedger(),savedRaw=null,selected='',dirty=false,unavailable=false;
  let preview=null,importSequence=0,decisionAction='',decisionOpener=null;
  let eventZone='America/Chicago',eventLabel='';
  const statusLabels={create:'Created',save:'Saved edits',dispute:'Marked disputed',review:'Returned to review',confirm:'Confirmed',reopen:'Reopened'};
  const decisionLabels={confirm:'Confirm saved score',dispute:'Mark as disputed',review:'Return to review',reopen:'Reopen confirmed result'};
  const canonicalTime=value=>value?value.replace('T',' '):'Not scheduled';
  const scoreText=row=>row.scoreA===null?'No scores reported':row.scoreA+'–'+row.scoreB;
  function contextualLabel(row){return [row.division,row.round,row.match].join(' · ');}
  function matchup(row){return row.participantA+' vs '+row.participantB;}
  function active(){return ledger.matches.find(row=>row.id===selected);}
  function actionButton(text,fn){const button=make('button',text);button.type='button';button.className='button client-enamel';button.addEventListener('click',fn);return button;}
  const isId=s=>typeof s==='string'&&s.length>0;
  try{
    const plan=JSON.parse(localStorage.getItem('visions-workshop:wbel-event-plan:v1')||'null');
    if(plan?.version===1&&typeof plan.title==='string'&&plan.title.length<=70&&typeof plan.zone==='string'&&plan.zone.length<=64){
      new Intl.DateTimeFormat('en',{timeZone:plan.zone});eventZone=plan.zone;eventLabel=plan.title;
    }
  }catch{}
  if(eventLabel){const line=get('[data-match-event-context]');line.hidden=false;line.textContent='Event Desk: '+eventLabel+' · Default time zone: '+eventZone+'.';}
  try{
    savedRaw=localStorage.getItem(key);
    if(savedRaw!==null)ledger=parseMatchBackup(savedRaw);
  }catch{unavailable=true;feedback('The saved match ledger could not be read. No browser data was changed.');}
  function store(next){
    if(unavailable||localStorage.getItem(key)!==savedRaw)throw Error('The local ledger changed in another tab or could not be loaded. Reload before saving.');
    if(next===ledger)return;
    const json=JSON.stringify(next);
    localStorage.setItem(key,json);
    savedRaw=json;ledger=next;
  }
  function allowNavigation(){return !dirty||window.confirm('Discard unsaved match edits? Your saved match will not change.');}
  function paintList(){
    const visible=ledger.matches.filter(record=>!filter.value||latestMatch(record).status===filter.value);
    get('[data-match-count]').textContent=visible.length?visible.length+' '+(visible.length===1?'match':'matches'):ledger.matches.length?'No matches have this status.':'No matches saved yet.';
    get('[data-match-list]').replaceChildren(...visible.slice().reverse().map(record=>{
      const row=latestMatch(record),li=make('li'),button=actionButton(contextualLabel(row),()=>{
        if(record.id!==selected&&allowNavigation()){select(record.id);get('[data-match-heading]').focus();}
      });
      button.setAttribute('aria-current',String(record.id===selected));
      button.append(make('span',matchup(row)+' · '+title(row.status)+' · '+scoreText(row)));
      li.append(button);return li;
    }));
    download.disabled=!ledger.matches.length;
  }
  function paintActions(){
    const row=latestMatch(active());
    const possible=row?.status==='reported'?['confirm','dispute']:row?.status==='disputed'?['review']:row?.status==='confirmed'?['reopen']:[];
    actions.replaceChildren(...possible.map(action=>{
      const button=actionButton(decisionLabels[action],()=>openDecision(action,button));
      button.disabled=dirty||unavailable;return button;
    }));
    if(dirty&&possible.length)actions.append(make('small','Save your edits before changing the status.'));
  }
  function paintHistory(record){
    history.hidden=!record;
    history.open=false;
    get('[data-match-history-count]').textContent=record?'· '+record.history.length+' saved '+(record.history.length===1?'revision':'revisions'):'';
    get('[data-match-history-entries]').replaceChildren(...(record?.history||[]).slice().reverse().map(entry=>{
      const row=entry.snapshot,li=make('li');
      li.append(make('strong',statusLabels[entry.action]+' · '+title(row.status)),make('p',entry.at.replace('T',' ').replace(/\.\d{3}Z$/,' UTC')),
        make('p',contextualLabel(row)+'\n'+matchup(row)+' · '+scoreText(row)+'\n'+canonicalTime(row.scheduled)+(row.scheduled?' · '+row.zone:'')));
      if(entry.reason)li.append(make('p','Reason: '+entry.reason));
      if(row.notes)li.append(make('p','Notes: '+row.notes));
      return li;
    }));
  }
  function select(id=''){
    selected=id;dirty=false;
    const record=active(),row=latestMatch(record),values=row||empty();
    for(const name of inputs)form.elements.namedItem(name).value=values[name]??'';
    fields.disabled=unavailable||row?.status==='confirmed';
    get('[data-match-heading]').textContent=row?contextualLabel(row):'New match';
    get('[data-match-current-status]').textContent=row?title(row.status)+' · '+scoreText(row)+
      (row.status==='confirmed'?' · Locked. Reopen with a reason before editing.':''):'Not yet saved';
    paintList();paintActions();paintHistory(record);
  }
  get('[data-match-heading]').tabIndex=-1;
  newMatch.disabled=filter.disabled=importer.disabled=unavailable;
  wbelChoiceButtons(filter,'Filter by status');
  filter.addEventListener('change',paintList);
  newMatch.addEventListener('click',()=>{if(allowNavigation()){select();form.elements.namedItem('division').focus();}});
  form.addEventListener('input',()=>{if(!dirty){dirty=true;paintActions();}});
  form.addEventListener('submit',event=>{
    event.preventDefault();
    try{
      const raw=Object.fromEntries(inputs.map(name=>[name,form.elements.namedItem(name).value]));
      if(Boolean(raw.scoreA)!==Boolean(raw.scoreB))throw Error('Enter both scores to report a result.');
      const previous=latestMatch(active())?.status;
      const status=previous&&previous!=='pending'?previous:raw.scoreA!==''?'reported':'pending';
      const snapshot={...raw,status,scoreA:raw.scoreA===''?null:Number(raw.scoreA),scoreB:raw.scoreB===''?null:Number(raw.scoreB)};
      const id=isId(selected)?selected:crypto.randomUUID(),next=recordMatch(ledger,{id,snapshot,at:new Date().toISOString()});
      store(next);select(id);feedback('Saved '+title(status)+' in this browser. Nothing was shared.');
    }catch(error){feedback('Not saved. '+error.message);}
  });
  function openDecision(action,button){
    const row=latestMatch(active());
    if(!row||dirty||unavailable)return;
    decisionAction=action;decisionOpener=button;
    const confirm=action==='confirm';
    get('[data-match-decision-title]').textContent=decisionLabels[action];
    get('[data-match-decision-context]').textContent=matchup(row)+' · '+scoreText(row)+'. '+
      (confirm?'Confirmation locks these saved scores.':action==='reopen'?'The confirmed revision stays in the history. This moves the match to Disputed.':
        action==='review'?'This returns the match to Reported. A separate confirmation is still required.':'This moves the match out of confirmation review until the dispute is resolved.');
    get('[data-match-reason-label]').hidden=confirm;reason.required=!confirm;reason.value='';
    get('[data-match-decision-apply]').textContent=decisionLabels[action];
    get('[data-match-decision-status]').textContent='';
    decision.showModal();(confirm?get('[data-match-decision-apply]'):reason).focus();
  }
  get('[data-match-decision-cancel]').addEventListener('click',()=>decision.close());
  decision.addEventListener('close',()=>{
    (decisionOpener?.isConnected?decisionOpener:get('[data-match-heading]')).focus({preventScroll:true});
    decisionOpener=null;decisionAction='';
  });
  decisionForm.addEventListener('submit',event=>{
    event.preventDefault();
    try{
      if(dirty)throw Error('Save your match edits before changing its status.');
      const id=selected,next=changeMatchStatus(ledger,{id,action:decisionAction,reason:reason.value,at:new Date().toISOString()});
      store(next);select(id);decision.close();feedback('Saved as '+title(latestMatch(active()).status)+'. The prior revision remains in history.');
    }catch(error){get('[data-match-decision-status]').textContent='Not changed. '+error.message;}
  });
  function clearReview(){preview=null;review.hidden=true;get('[data-match-review-records]').replaceChildren();}
  importer.addEventListener('change',async()=>{
    const file=importer.files?.[0],sequence=++importSequence;clearReview();
    if(!file)return;
    try{
      if(file.size>matchLedgerMaxBytes)throw Error('That match backup is too large.');
      const incoming=parseMatchBackup(await file.text());
      if(sequence!==importSequence)return;
      const merged=mergeMatchBackups(ledger,incoming);
      if(!merged.added&&!merged.extended){feedback('Reviewed the backup. No missing revisions or new matches were found. Nothing was changed.');return;}
      preview=incoming;
      get('[data-match-review-summary]').textContent=merged.added+' new '+(merged.added===1?'match':'matches')+', '+merged.extended+' '+(merged.extended===1?'match':'matches')+
        ' with additional revisions. Nothing has been imported yet.';
      get('[data-match-review-records]').replaceChildren(...incoming.matches.slice(0,12).map(item=>{
        const row=latestMatch(item);return make('li',contextualLabel(row)+' · '+matchup(row)+' · '+title(row.status)+' · '+scoreText(row));
      }));
      if(incoming.matches.length>12)get('[data-match-review-records]').append(make('li','And '+(incoming.matches.length-12)+' more matches.'));
      review.hidden=false;get('[data-match-import-apply]').focus();
    }catch(error){if(sequence===importSequence)feedback('Not imported. '+error.message);}
    finally{if(sequence===importSequence)importer.value='';}
  });
  get('[data-match-import-cancel]').addEventListener('click',()=>{clearReview();importer.focus();feedback('Import canceled. No saved matches changed.');});
  get('[data-match-import-apply]').addEventListener('click',()=>{
    if(!preview||!allowNavigation())return;
    try{
      const {ledger:next,added,extended}=mergeMatchBackups(ledger,preview);
      store(next);clearReview();select(selected);importer.focus();feedback('Merged '+added+' new and '+extended+' updated matches. No history was removed.');
    }catch(error){feedback('Not imported. '+error.message);}
  });
  download.addEventListener('click',()=>{
    if(!ledger.matches.length)return;
    const blob=new Blob([JSON.stringify(ledger)],{type:'application/json'});
    const url=URL.createObjectURL(blob),link=make('a');link.href=url;link.download='wbel-match-ledger-v1.json';
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    feedback('Exported a private copy of the last saved ledger. Nothing was sent.');
  });
  window.addEventListener('storage',event=>{if(event.key===key&&event.newValue!==savedRaw)feedback('The ledger changed in another tab. Reload before editing or exporting.');});
  select();
}
