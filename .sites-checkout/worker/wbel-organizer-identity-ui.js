(() => {
  const ui=document.querySelector('[data-roster-identity]'),draft=document.querySelector('[data-roster-drafts]');
  if(!ui||!draft)return;
  const planKey='visions-workshop:wbel-event-plan:v1';
  const keyFor=plan=>JSON.stringify([plan.title,typeof plan.season==='string'?plan.season:'']);
  const read=(key,fallback)=>JSON.parse(localStorage.getItem(key)??fallback);
  const norm=s=>String(s??'').trim().normalize('NFKC').toLowerCase();
  const clean=s=>s.trim().normalize('NFC');
  const safe=s=>s.length<=64&&!/[\x00-\x1f\x7f]/.test(s)&&!/^<?@*[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}>?$/.test(s);
  const identity=(kind,s)=>norm(s).replace(kind==='discord'?/^@/:/^(?!)$/,'');
  const q=(root,selector)=>root.querySelector(selector);
  let event;
  try{const p=read(planKey,'null');if(!p||p.version!==1||!p.title?.trim())return;event=keyFor(p);}catch{return;}
  const rosterKey='visions-workshop:wbel-organizer-roster:v1:'+event, linkKey='visions-workshop:wbel-organizer-identity:v1:'+event;
  const feedback=q(ui,'[data-link-feedback]'),draftFeedback=q(draft,'[data-draft-feedback]'),
    output=q(draft,'[data-draft-output]'),area=q(output,'textarea'),copy=q(draft,'[data-draft-copy]');
  const current=()=>{const p=read(planKey,'null');if(!p||keyFor(p)!==event)throw Error('Event changed. Reload before continuing.');return p;};
  const roster=()=>{const raw=read(rosterKey,'[]');return Array.isArray(raw)?raw:raw?.version===2&&Array.isArray(raw.players)?raw.players:[];};
  const links=()=>read(linkKey,'[]');
  const exact=(handle,rows)=>rows.filter(r=>norm(r.name)===norm(handle));
  const render=()=>{
    const list=q(ui,'[data-link-list]');list.replaceChildren();
    for(const r of links()){
      const li=document.createElement('li');
      li.textContent=r.local+' · '+[r.challonge?'Challonge: '+r.challonge:'',r.discord?'Discord: '+r.discord:''].filter(Boolean).join(' · ');
      list.append(li);
    }
  };
  function forgetDraft(){copy.hidden=true;output.hidden=true;area.value='';}
  function toPlain(s){return s.replace(/[@<>\x00-\x1f\x7f]+/g,'').trim();}
  function compose(handle){
    const p=current(), matches=exact(handle,roster());
    if(matches.length!==1)throw Error('Enter one exact roster handle from this event.');
    const r=matches[0];
    if(r.wait&&!r.confirmed)return 'You are currently on the waitlist for '+toPlain(p.title)+'. Please let the organizer know if your availability changes. This is not a confirmed seat.';
    if(r.rsvp&&!r.confirmed)return 'Could you confirm whether you can play in '+toPlain(p.title)+'? An RSVP is not a confirmed seat.';
    if(r.confirmed&&!r.checked)return 'Your seat is confirmed for '+toPlain(p.title)+'. Please check in using the event instructions, or tell the organizer if you can no longer play.';
    throw Error('No confirmation or check-in follow-up needed for this player.');
  }
  q(ui,'form').addEventListener('submit',e=>{
    e.preventDefault();const f=e.currentTarget,challonge=clean(f.elements.challonge.value),discord=clean(f.elements.discord.value);
    try{
      current();const matched=exact(f.elements.roster.value,roster()),old=links();
      if(matched.length!==1)throw Error('Enter one exact roster handle from this event.');
      if(![challonge,discord].some(Boolean)||![challonge,discord].every(safe)||discord&&!identity('discord',discord))throw Error('Enter at least one valid alias or Discord handle. Do not use email addresses.');
      const name=matched[0].name, k=norm(name), prior=old.find(x=>norm(x.local)===k);
      const next={local:name,challonge:challonge||prior?.challonge||'',discord:discord||prior?.discord||''};
      for(const field of ['challonge','discord'])if(next[field]&&old.some(r=>norm(r.local)!==k&&identity(field,r[field])===identity(field,next[field])))
        throw Error('This '+(field==='discord'?'Discord handle':'Challonge alias')+' already links to another roster name. Nothing changed.');
      localStorage.setItem(linkKey,JSON.stringify([...old.filter(r=>norm(r.local)!==k),next]));
      render(); f.reset(); feedback.textContent='Link saved for '+name+' in this browser.';
    }catch(e){feedback.textContent=e.message;}
  });
  let staged=null;
  q(draft,'form').addEventListener('input',()=>{staged=null;forgetDraft();draftFeedback.textContent='';});
  q(draft,'form').addEventListener('submit',e=>{
    e.preventDefault();forgetDraft();staged=null;
    const handle=e.currentTarget.elements.recipient.value;
    try{const body=compose(handle);staged={handle,body};area.value=body;output.hidden=false;copy.hidden=false;draftFeedback.textContent='Draft ready. Review it before copying.';}
    catch(e){draftFeedback.textContent=e.message;}
  });
  copy.addEventListener('click',async()=>{
    try{
      if(!staged||compose(staged.handle)!==staged.body)throw Error('Roster state changed. Draft again before copying.');
      try{await navigator.clipboard.writeText(staged.body);draftFeedback.textContent='Draft copied. Nothing sent.';}
      catch{area.focus();area.select();draftFeedback.textContent='Clipboard unavailable; text selected for manual copy. Nothing sent.';}
    }catch(e){forgetDraft();staged=null;draftFeedback.textContent=e.message;}
  });
  try{render();}catch{feedback.textContent='Saved identity links could not be read.';}
})();
