import {newDraft,nextPick,seatCore,addPick,pickProblem,restoreDraft,firstQueued} from './wbel-draft.v1.js';
import {wbelUnitPicker,wbelUnitTile,wbelChoiceButtons} from './wbel-unit-picker.v1.js';
const root=document.querySelector('[data-wbel-draft]');
if(root){
  const q=s=>root.querySelector(s), roster=JSON.parse(q('[data-draft-roster]').textContent);
  const key='visions-workshop:wbel-draft:v1', coreKey='visions-workshop:wbel-core:v1';
  const status=q('[data-draft-status]'), dialog=q('#wbel-draft-picker'), picker=wbelUnitPicker(dialog);
  const msg=t=>{status.textContent=t;q('[data-draft-picker-feedback]').textContent=dialog.open?t:'';};
  const el=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
  const button=(title,action,focusKey)=>{const b=el('button',title);b.type='button';
    if(focusKey)b.dataset.draftFocus=focusKey;
    b.classList.add('button','client-enamel');b.addEventListener('click',action);return b;};
  let state=newDraft(8,'snake'), queues={}, names={}, observedSeat=null, maxRows=24, heldSavedBoard=false;
  const cleanName=x=>typeof x==='string'?x.replace(/[\r\n\t]/g,' ').trim().slice(0,40):'';
  const display=seat=>names[seat]||'Team '+seat;
  const safeRoster=(input,size)=>Object.fromEntries(Array.from({length:size},(_,i)=>[i+1,cleanName(input?.[i+1])]).filter(([,v])=>v));
  const safeQueues=(input,size)=>Object.fromEntries(Array.from({length:size},(_,i)=>[i+1,Array.isArray(input?.[i+1])?[...new Set(input[i+1].filter(id=>typeof id==='string'&&Object.hasOwn(roster,id)&&roster[id].eligible===true))].slice(0,100):[]]));
  try{
    const raw=JSON.parse(localStorage.getItem(key)||'null');
    if(raw){state=restoreDraft(raw.state,roster);names=safeRoster(raw.names,state.size);queues=safeQueues(raw.queues,state.size);}
  }catch{heldSavedBoard=true;msg('Saved board held: one or more picks no longer pass draft rules. Export the original before starting a new board or importing a corrected backup.');}
  const persist=()=>{if(heldSavedBoard)return;try{localStorage.setItem(key,JSON.stringify({state,queues,names}));}catch{msg('This browser could not save the board. Export a backup.');}};
  const rows=Object.entries(roster).sort(([,a],[,b])=>a.name.localeCompare(b.name));
  function commit(id){try{state=addPick(state,roster,id);msg('Picked '+roster[id].name+'.');persist();paint();return true;}catch(err){msg(err.message);return false;}}
  const view=q('[data-draft-seat]'), search=picker.input, availability=()=>q('input[name="draft-availability"]:checked')?.value||'legal', setup=q('[data-draft-setup]'), seatName=q('[data-draft-seat-name]');
  const syncSeatChoice=wbelChoiceButtons(view,'Team roster');
  const hasLocalDraftChanges=()=>heldSavedBoard||state.picks.length>0||state.size!==8||state.order!=='snake'||
    Object.values(names).some(Boolean)||Object.values(queues).some(queue=>queue.length);
  function paint(){
    const previous=document.activeElement;
    const focusKey=root.contains(previous)?previous?.dataset?.draftFocus:null;
    const n=nextPick(state), seat=observedSeat??n?.seat??1, core=seatCore(state,seat), queue=queues[seat]??[];
    q('[data-draft-turn]').textContent=n?'Round '+n.round+' of 6 · Pick '+n.number+' · '+display(n.seat)+' on the clock':'Draft complete · '+state.picks.length+' picks';
    q('[data-draft-undo]').disabled=heldSavedBoard||!state.picks.length;
    q('[data-draft-open-picker]').disabled=heldSavedBoard;
    seatName.disabled=heldSavedBoard;
    if(view.options.length!==state.size)view.replaceChildren(...Array.from({length:state.size},(_,i)=>new Option('Team '+(i+1),String(i+1))));
    for(const opt of view.options)opt.textContent=display(Number(opt.value));
    view.value=String(seat);syncSeatChoice();
    seatName.value=names[seat]??'';q('[data-draft-follow]').disabled=observedSeat===null;
    const eligible=rows.filter(([,row])=>row.eligible===true);
    const limits=[2,3].flatMap(t=>eligible.filter(([,row])=>row.tier===t).length<state.size?['Tier '+t+' supply below '+state.size+' seats']:[]);
    if(eligible.length<state.size*6)limits.unshift('Insufficient eligible units for '+state.size*6+' picks');
    q('[data-draft-capacity]').textContent=state.size+' seats × 6 picks · '+eligible.length+' eligible units'+(limits.length?' · '+limits.join(' · '):' · Capacity check only, not a guarantee.');
    setup.elements.seats.value=state.size; setup.elements.order.value=state.order;
    const list=q('[data-draft-core]');list.replaceChildren(...Array.from({length:6},(_,i)=>el('li',core[i]?roster[core[i]].name+' · Tier '+roster[core[i]].tier:'Open slot')));
    const meter=q('[data-draft-meter]');meter.replaceChildren(...[1,2,3].map(t=>{const k=core.filter(id=>roster[id].tier===t).length;const label=el('label','Tier '+t+': '+k+' / 6 slots');const p=el('progress');p.value=k;p.max=6;p.setAttribute('aria-label','Tier '+t+' picks');label.append(p);return label;}));
    q('[data-draft-formation]').disabled=core.length<6;
    q('[data-draft-pick-queue]').disabled=!n||seat!==n.seat||!firstQueued(state,roster,queue);
    q('[data-draft-queue]').replaceChildren(...queue.map(id=>{const li=el('li',roster[id].name+' ');const remove=button('Remove',()=>{queues[seat]=queue.filter(u=>u!==id);msg('Removed '+roster[id].name+' from the queue.');persist();paint();},'remove:'+id);
      remove.setAttribute('aria-label','Remove '+roster[id].name+' from the queue');li.append(remove);return li;}));
    const history=q('[data-draft-log]');history.start=state.picks.length;history.replaceChildren(...state.picks.slice(-10).reverse().map(p=>el('li','Round '+p.round+' · '+display(p.seat)+' · '+roster[p.unit].name)));
    if(dialog.open){
      picker.context.textContent=(n?'Pick for '+display(n.seat)+' (on the clock). ':'The board is complete. ')+'Queue for '+display(seat)+'.';
      const drafted=new Set(state.picks.map(p=>p.unit));
      const searchResult=picker.searchRows(roster,()=>{if(dialog.open)paint();});
      const matches=searchResult.rows.filter(([id])=>
        availability()==='all'||(availability()==='drafted'?drafted.has(id):!pickProblem(state,roster,id)));
      picker.status.textContent=searchResult.error||(searchResult.pending?'Searching…':matches.length?matches.length+' units · '+matches.filter(([id])=>!pickProblem(state,roster,id)).length+' legal for this pick':'No units match these filters.');
      const pool=picker.list;
      pool.replaceChildren(...matches.slice(0,maxRows).map(([id,r])=>{
        const reason=pickProblem(state,roster,id), row=el('div');row.className='wbel-draft-picker-row';
        const detail=[r.tier?'Tier '+r.tier:'',Number.isInteger(r.cost)?r.cost+' WBEL cost':'',r.job,...(r.kitEvidence||[]),reason].filter(Boolean).join(' · ');
        const pick=wbelUnitTile(r,{label:'Pick '+r.name+', '+detail,detail,disabled:Boolean(reason),
          onChoose:()=>{if(commit(id))picker.close();},focusKey:'pick:'+id});
        const queued=button(queue.includes(id)?'Queued':'Queue',()=>{
          // Queueing has the same eligibility and seat ownership checks as before.
          if(r.eligible!==true||queue.includes(id)||queue.length>=100||drafted.has(id))return;
          queues[seat]=[...queue,id];msg('Queued '+r.name+' for '+display(seat)+'.');persist();paint();
        },'queue:'+id);
        queued.disabled=r.eligible!==true||queue.includes(id)||queue.length>=100||drafted.has(id);
        queued.setAttribute('aria-label','Queue '+r.name+' for '+display(seat));
        row.append(pick,queued);return row;
      }));
      if(maxRows<matches.length)pool.append(button('Show more units',()=>{
        const prior=maxRows;maxRows+=24;paint();
        const appended=[...pool.querySelectorAll('[data-wbel-pick-choice]')].slice(prior);
        (appended.find(item=>!item.disabled)||search).focus({preventScroll:true});
      },'more'));
    }
    if(focusKey&&!previous.isConnected){
      const key=focusKey.split(':',1)[0];
      const same=Array.from(root.querySelectorAll('[data-draft-focus]')).find(node=>node.dataset.draftFocus===focusKey&&!node.disabled);
      const next=q(key==='remove'?'[data-draft-queue] button:not(:disabled)':
        key==='queue'?'[data-draft-pool] button:not(:disabled)[data-draft-focus^="queue:"]':
        '[data-draft-pool] button:not(:disabled)[data-draft-focus^="pick:"]');
      (same??next??(key==='remove'?view:search))?.focus({preventScroll:true});
    }
  }
  const openPicker=q('[data-draft-open-picker]');
  openPicker.addEventListener('click',()=>{
    q('[data-draft-picker-feedback]').textContent='';
    picker.open(openPicker);paint();
  });
  view.addEventListener('change',()=>{observedSeat=Number(view.value);paint();});
  seatName.addEventListener('change',()=>{const seat=Number(view.value);names[seat]=cleanName(seatName.value);persist();paint();});
  q('[data-draft-follow]').addEventListener('click',()=>{observedSeat=null;paint();});
  const repaintFilters=()=>{maxRows=24;paint();};
  picker.onFiltersChange(repaintFilters);
  dialog.querySelectorAll('input[name="draft-availability"]').forEach(choice=>choice.addEventListener('input',repaintFilters));
  q('[data-draft-undo]').addEventListener('click',()=>{if(state.picks.length){state={...state,picks:state.picks.slice(0,-1)};msg('Last pick undone.');persist();paint();}});
  q('[data-draft-pick-queue]').addEventListener('click',()=>{const n=nextPick(state);if(n){const id=firstQueued(state,roster,queues[n.seat]??[]);if(id)commit(id);}});
  setup.addEventListener('submit',e=>{e.preventDefault();if(hasLocalDraftChanges()&&!window.confirm('Replace this local board? Export a backup first if you need it.'))return;
    heldSavedBoard=false;state=newDraft(Number(setup.elements.seats.value),setup.elements.order.value);queues={};names={};observedSeat=null;msg('New local board ready.');persist();paint();});
  q('[data-draft-save]').addEventListener('click',()=>{const a=el('a');a.download='wbel-draft.json';a.href=URL.createObjectURL(new Blob([(heldSavedBoard?localStorage.getItem(key):JSON.stringify({state,queues,names},null,2))],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);});
  q('[data-draft-load]').addEventListener('change',async e=>{const f=e.target.files?.[0];if(!f)return;
    try{if(f.size>250000)throw new Error('Draft backups must be under 250 KB.');const input=JSON.parse(await f.text());const incoming=restoreDraft(input?.state??input,roster);
      if(hasLocalDraftChanges()&&!window.confirm('Replace this local board with the verified backup?'))return;
      heldSavedBoard=false;state=incoming;queues=safeQueues(input?.queues,state.size);names=safeRoster(input?.names,state.size);observedSeat=null;msg('Backup restored.');persist();paint();
    }catch(err){msg('Import rejected: '+err.message);}finally{e.target.value='';}});
  q('[data-draft-formation]').addEventListener('click',()=>{const core=seatCore(state,Number(view.value));if(core.length!==6)return;
    try{const prior=JSON.parse(localStorage.getItem(coreKey)||'{}')??{};if(prior.core?.some(Boolean)&&!window.confirm('Replace the core in your WBEL Formation? Your flex history and cap stay unchanged.'))return;
      localStorage.setItem(coreKey,JSON.stringify({...prior,core}));window.location.assign('/wbel/formation');
    }catch{msg('Could not save the core in this browser.');}});
  paint();
}
