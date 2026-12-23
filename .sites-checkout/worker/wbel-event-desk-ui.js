export const planKey='visions-workshop:wbel-event-plan:v1';
const readyKeys=['rulesReady','staffReady','seatsReady','scheduleReady','recoveryReady','commsReady'];
const fields={title:70,season:60,rules:100,zone:64,checkIn:16,draft:16,play:16,matchDeadline:16,matchMap:160,challongeUrl:2048};
const times=['checkIn','draft','play'];
export function validEventPlan(input){
  if(!input||input.version!==1)throw Error('Unrecognized event plan.');
  const plan={version:1};
  for(const [key,limit] of Object.entries(fields)){
    const value=typeof input[key]==='string'?input[key].trim():'';
    if(value.length>limit)throw Error('An event field is too long.');
    plan[key]=value;
  }
  if(!plan.title)throw Error('Enter an event name.');
  if(!plan.zone)throw Error('Enter an IANA time zone, such as America/Chicago.');
  try{new Intl.DateTimeFormat('en',{timeZone:plan.zone});}catch{throw Error('Enter an IANA time zone, such as America/Chicago.');}
  if(plan.challongeUrl){
    let url;try{url=new URL(plan.challongeUrl);}catch{}
    if(!url||url.protocol!=='https:'||!['challonge.com','www.challonge.com'].includes(url.hostname)||url.username||url.password||url.port||url.pathname==='/')
      throw Error('Enter a direct HTTPS link on challonge.com or www.challonge.com.');
    plan.challongeUrl=url.href;
  }
  if(plan.matchMap&&!/^[a-zA-Z0-9_.:~-]+$/.test(plan.matchMap))throw Error('Choose an exact Map Browser variant.');
  if(plan.matchDeadline){
    const ms=Date.parse(plan.matchDeadline+'Z');
    if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(plan.matchDeadline)||!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,16)!==plan.matchDeadline)
      throw Error('Enter a valid match deadline.');
  }
  const chosen=times.map(key=>plan[key]).filter(Boolean);
  for(let i=0;i<chosen.length;i++){
    const value=chosen[i],m=value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
    const ms=Date.parse(value+'Z');
    if(!m||!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,16)!==value)
      throw Error('Enter a valid local date and time.');
    if(i>0&&value<chosen[i-1])throw Error('Check-in, draft, and play must be in order.');
  }
  for(const key of readyKeys)plan[key]=input[key]===true;
  return plan;
}
const form=typeof document!=='undefined'?document.querySelector('[data-event-plan]'):null;
if(form){
  form.querySelector('[type=submit]').disabled=false;
  const feedback=form.querySelector('[data-event-status]');
  const importer=form.querySelector('[data-event-import]');
  importer.disabled=false;
  const knownMap=plan=>!plan.matchMap||Array.from(document.querySelectorAll('#wbel-event-map-choices option')).some(o=>o.value===plan.matchMap);
  const fill=plan=>{
    for(const key of Object.keys(fields))form.elements.namedItem(key).value=plan[key];
    for(const key of readyKeys)form.elements.namedItem(key).checked=plan[key];
  };

  const note=value=>{feedback.textContent=value;};
  const status=plan=>readyKeys.filter(k=>plan[k]).length+' of '+readyKeys.length+' checks marked ready.';
  let current=null;
  try{
    const saved=localStorage.getItem(planKey);
    if(saved){
      current=validEventPlan(JSON.parse(saved));
      fill(current);
      note('Saved event plan loaded. '+status(current));
    }
  }catch{note('The saved plan could not be loaded. No stored plan was replaced.');}
  form.addEventListener('submit',event=>{
    event.preventDefault();
    try{
      const plan=validEventPlan({version:1,
        ...Object.fromEntries(Object.keys(fields).map(key=>[key,form.elements.namedItem(key).value])),
        ...Object.fromEntries(readyKeys.map(key=>[key,form.elements.namedItem(key).checked]))});
      if(!knownMap(plan))throw Error("Choose an exact map variant from the offered list.");
      localStorage.setItem(planKey,JSON.stringify(plan));
      current=plan;
      note('Saved in this browser. '+status(plan));
    }catch(error){note('Not saved. '+error.message);}
  });
  importer.addEventListener('change',async ()=>{
    const file=importer.files?.[0];
    if(!file)return;
    try{
      if(file.size>16384)throw Error('That plan file is too large.');
      const plan=validEventPlan(JSON.parse(await file.text()));
      if(!knownMap(plan))throw Error("The plan refers to a map variant unavailable in this build.");
      // Preview first. Only Save may replace the local record.
      fill(plan);
      note('Imported for review. Your saved plan has not changed.');
    }catch(error){note('Not imported. '+error.message);}
    finally{importer.value='';}
  });
  form.querySelector('[data-event-export]').addEventListener('click',()=>{
    if(!current){note('Save a plan before exporting.');return;}
    const url=URL.createObjectURL(new Blob([JSON.stringify(current,null,2)+'\n'],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download='wbel-event-plan.json';
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),300);
    note('Exported the last saved plan. Nothing was published.');
  });
}
