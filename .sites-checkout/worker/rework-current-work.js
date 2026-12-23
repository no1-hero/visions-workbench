// A single same-day publication slot, independent of the roadmap and deployment.
const workDay=(now=new Date())=>new Intl.DateTimeFormat('sv-SE',{
  timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'
}).format(now);
const currentWorkTable='workshop_current_work';
const currentWorkStates=['In progress','Blocked','Staged','Live'];
async function currentWorkRecord(db,date){
  if(!db)return null;
  try{
    const row=await db.prepare('SELECT day,revision,items,updated_at FROM '+currentWorkTable+' WHERE id=1 AND day=?').bind(date).first();
    if(!row||row.day!==date)return null;
    const items=JSON.parse(row.items);
    return {day:row.day,revision:row.revision,items,updatedAt:row.updated_at};
  }catch(error){
    if(/no such table/i.test(String(error)))return null;
    throw error;
  }
}
const currentWorkTool={
  name:'workshop_current_work',
  description:'Read or replace the single public Today at the Workshop box on Rework Tracker. Owner only. Changes no roadmap entries and does not deploy code. Read today’s date and revision before writing. Publish only short public-ready Workshop status.',
  annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:true,openWorldHint:false},
  inputSchema:{type:'object',additionalProperties:false,required:[],properties:{
    day:{type:'string',pattern:'^\\d{4}-\\d{2}-\\d{2}$'},
    expectedRevision:{type:'integer',minimum:0},
    items:{type:'array',maxItems:6,items:{type:'object',additionalProperties:false,required:['label','state','detail'],properties:{
      label:{type:'string',minLength:1,maxLength:64},state:{type:'string',enum:currentWorkStates},detail:{type:'string',minLength:1,maxLength:200}
    }}}
  }}
};
async function updateCurrentWork(db,args,now=new Date()){
  const day=workDay(now), saving=Object.hasOwn(args,'items');
  if(!db)return apiError('Current-work storage unavailable',503);
  const current=await currentWorkRecord(db,day);
  if(!saving)return json(current??{day,revision:0,items:[],updatedAt:null});
  const {items,expectedRevision}=args;
  if(args.day!==day||!Number.isSafeInteger(expectedRevision)||expectedRevision<0||
    !Array.isArray(items)||items.length>6||items.some(x=>!x||Object.keys(x).length!==3||
      typeof x.label!=='string'||!x.label.trim()||x.label.length>64||!currentWorkStates.includes(x.state)||
      typeof x.detail!=='string'||!x.detail.trim()||x.detail.length>200||
      /[<>\p{Cc}]/u.test(x.label+x.detail)))
    return apiError('Provide today’s Central date, the current revision, and up to six plain-text updates',400);
  const clean=items.map(({label,state,detail})=>({label:label.trim(),state,detail:detail.trim()}));
  if(new Set(clean.map(x=>x.label.toLowerCase())).size!==clean.length)return apiError('Use a single entry per workstream',400);
  if((current?.revision??0)!==expectedRevision)return apiError('The current-work box changed; read again before saving',409);
  if(JSON.stringify(current?.items??[])===JSON.stringify(clean))return json({day,revision:expectedRevision,items:clean,updatedAt:current?.updatedAt??null,changed:false});
  if(!current)await db.prepare('CREATE TABLE IF NOT EXISTS '+currentWorkTable+
    ' (id INTEGER PRIMARY KEY CHECK (id=1), day TEXT NOT NULL, revision INTEGER NOT NULL, items TEXT NOT NULL, updated_at TEXT NOT NULL)').run();
  const updatedAt=now.toISOString();
  const result=await db.prepare('INSERT INTO '+currentWorkTable+
    ' (id,day,revision,items,updated_at) VALUES (1,?,?,?,?) ON CONFLICT(id) DO UPDATE SET'+
    ' day=excluded.day,revision=excluded.revision,items=excluded.items,updated_at=excluded.updated_at'+
    ' WHERE ('+currentWorkTable+'.day=excluded.day AND '+currentWorkTable+'.revision=?) OR ('+currentWorkTable+'.day<excluded.day AND ?=0)')
    .bind(day,expectedRevision+1,JSON.stringify(clean),updatedAt,expectedRevision,expectedRevision).run();
  if(!result.meta.changes)return apiError('The current-work box changed; read again before saving',409);
  return json({day,revision:expectedRevision+1,items:clean,updatedAt,changed:true});
}
async function currentWorkBox(db,now=new Date()){
  const current=await currentWorkRecord(db,workDay(now)).catch(()=>null);
  const time=current?.updatedAt?new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date(current.updatedAt)):'';
  return '<section class="rework-section rework-compact-section rework-current-focus" id="today-workshop" aria-labelledby="today-workshop-title">'+
    '<h2 id="today-workshop-title">Today at the Workshop</h2>'+
    (time?'<p class="rework-compact-caption">Updated <time datetime="'+e(current.updatedAt)+'">'+e(time)+'</time></p>':'')+
    (current?.items?.length?'<ul class="rework-compact-list">'+current.items.map(x=>
      '<li><div class="rework-roadmap-info"><strong>'+e(x.label)+'</strong> <small class="rework-roadmap-state">'+e(x.state)+'</small></div><p>'+e(x.detail)+'</p></li>'
    ).join('')+'</ul>':'<p>No work update yet today.</p>')+'</section>';
}
