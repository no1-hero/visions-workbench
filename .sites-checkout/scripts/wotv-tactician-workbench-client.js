
'use strict';
const $=selector=>document.querySelector(selector), root='/_offline/wotv-record-workbench';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const button=(name,act)=>{const b=el('button',name);b.type='button';b.onclick=act;return b};
const editPackPrefix='workshop:tactician-edit-pack:';
const workbenchViewKey='workshop:record-workbench:last-view';
const workbenchViews=new Set(['kit','editor','review','source','formation','existing-test']);
let activeEditPack=null,packDraftStamp=null,packWriteFailed=false;
// This append-only draft scope was checked across all 1,129 exact scoped raw records.
const draftStorageRevision=()=>data.revision==='311aa900413fdc832e8cb5300ed0ac3ca6e8f6deb332d210fc414f7caa579793'?'bf7c65cf9016cc5b8be64a70c06fd1b237b641e5b418bb4eec3a4eb352bc5a17':data.revision;
const editPackKey=id=>editPackPrefix+draftStorageRevision()+':'+id;
function openEditPack(id=''){
 const url=new URL(root,location.origin);
 if(id)url.searchParams.set('pack',id);
 if(unit)url.searchParams.set('unit',unit.id);
 location.assign(url.href);
}
// Units outside the default roster are loaded when they're picked or when a
// saved draft, pack or project uses them.
const unitID=/^UN_[A-Za-z0-9_]{1,120}$/;
function requestedUnits(){
 const q=new URLSearchParams(location.search),ids=new Set([q.get('unit')||'',...(q.get('also')||'').split(',')]);
 try{
   for(let i=0;i<localStorage.length;i++){
     const k=localStorage.key(i);if(!k?.startsWith('workshop:tactician-'))continue;
     for(const m of (localStorage.getItem(k)||'').matchAll(/"unit":"(UN_[A-Za-z0-9_]{1,120})"/g))ids.add(m[1]);
   }
 }catch{}
 return [...ids].filter(id=>unitID.test(id));
}
function openWithUnits(ids,unitId){
 const url=new URL(location.href);
 if(unitId)url.searchParams.set('unit',unitId);
 if(ids.length)url.searchParams.set('also',ids.join(','));else url.searchParams.delete('also');
 location.assign(url.href);
}
function unloadedProjectUnits(project){
 const loaded=new Set(data.units.map(u=>u.id)),known=new Set((data.roster||[]).map(u=>u.id));
 return [...new Set([...Object.values(project?.state?.copies||{}),...Object.values(project?.state?.draft||{})].map(x=>x?.unit))].filter(id=>known.has(id)&&!loaded.has(id));
}
function rosterPicker(){
 const box=el('span',undefined,'bar'),input=el('input'),names=el('datalist'),loaded=new Set(data.units.map(u=>u.id));
 names.id='rosterNames';input.type='search';input.placeholder='Find another unit ('+data.roster.length+')';input.setAttribute('list',names.id);input.setAttribute('aria-label','Find another unit');
 for(const u of data.roster){const o=el('option');o.value=u.name+' · '+u.id;names.append(o);}
 const go=()=>{
   const value=input.value.trim();if(!value)return;
   const named=data.roster.filter(u=>u.name.toLowerCase()===value.toLowerCase());
   const hit=data.roster.find(u=>value===u.name+' · '+u.id||value===u.id)||(named.length===1?named[0]:null);
   if(!hit)return;
   if(loaded.has(hit.id)){input.value='';chooseUnit(findUnit(hit.id));}else openWithUnits([],hit.id);
 };
 input.onchange=go;input.onkeydown=e=>{if(e.key==='Enter')go();};
 box.append(input,names);return box;
}
// Portable projects are pinned snapshots, never distribution packs.
const redoStack=[];
const projectState=()=>({draft,copies,variants,formation});
const canonicalProject=value=>JSON.stringify(value,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)
 ?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
function projectRecords(){
 const records=Object.create(null);
 for(const u of data.units){
   if(!variants[u.id])continue;
   const material=materializeFullFork(u);
   if(!material)throw Error('Unit:'+u.id+' · unresolved TEST links');
   for(const [id,row] of Object.entries(material)){
     if(records[id])throw Error(id+' · duplicate TEST identity');
     records[id]=row;
   }
 }
 for(const c of Object.values(copies)){
   const id=c.source.split(':')[0]+':'+c.iname;
   if(!records[id])throw Error(id+' · copy is outside the materialized graph. Retained in browser.');
 }
 return records;
}
function portableProject(){
 if(sourceHeld.length||reviewLoadIssues.length)throw Error('Resolve held draft entries first. The browser draft is unchanged.');
 const existing={};
 for(const u of data.existingTests||[]){
   const entries=readExistingTestChanges(u);
   if(Object.keys(entries).length)existing[u.id]=entries;
 }
 return {format:'wotv-workbench',version:1,revision:data.revision,source:data.source,
   title:activeEditPack?.title||'Workbench project',state:projectState(),records:projectRecords(),existing,
   undo:undoStack.map(x=>JSON.parse(x)),redo:redoStack.map(x=>JSON.parse(x))};
}
function checkProjectState(state,expected){
 const prior=projectState(),held=sourceHeld.slice(),ids=[...sourceHeldIDs],issues=reviewLoadIssues.slice(),
       loaded=loadedWorkBenchKey,message=phaseStatus;
 try{
   for(const [k,c] of Object.entries(state.copies)){
     if(!data.records[c.source]&&!data.crossKitEffects?.[c.source])throw Error(c.source+' · '+k+'.source missing native record');
   }
   for(const d of Object.values(state.draft)){
     const c=state.copies[d.key],r=data.records[c?.source],field=r?.fields.find(f=>fieldsKey(f.path)===fieldsKey(d.path));
     const at=(c?.source||d.key)+' · '+d.path.join('.');
     if(!field||field.before!==d.before)throw Error(at+' · baseline differs');
     if(field.kind==='reference'&&String(d.after).startsWith('copy:')&&!state.copies[d.after])throw Error(at+' · missing '+field.target+' '+d.after);
   }
   draft={};copies={};variants={};formation=[null,null,null];phaseStatus='';
   readDraft(state);
   if(phaseStatus||reviewLoadIssues.length||sourceHeld.length||canonicalProject(projectState())!==canonicalProject(state))
     throw Error('Draft validation would change a field, link or TEST ID. Project retained without migration.');
   for(const [k,c] of Object.entries(copies)){
     if(sourceFor(k)?.table!=='Buff')continue;
     const pair=pairedCondition(sourceFor(k),draft[entryKey(c.unit,k,['$trigger'])]?.after);
     if(pair?.invalid||pair?.required&&c.conditionPair?.iname!==c.iname)
       throw Error('BuffCustomCondition:'+c.iname+' · companion does not match '+c.source+'.$trigger');
   }
   if(expected){
     const actual=projectRecords();
     for(const id of new Set([...Object.keys(actual),...Object.keys(expected)])){
       if(!actual[id]||!Object.hasOwn(expected,id))throw Error(id+' · missing typed row (iname)');
       for(const f of new Set([...Object.keys(actual[id]),...Object.keys(expected[id])]))
         if(canonicalProject(actual[id][f])!==canonicalProject(expected[id][f]))throw Error(id+' · '+f+' differs from the pinned graph');
     }
   }
 }finally{
   ({draft,copies,variants,formation}=prior);loadedWorkBenchKey=loaded;phaseStatus=message;
   sourceHeld.splice(0,sourceHeld.length,...held);sourceHeldIDs.clear();for(const id of ids)sourceHeldIDs.add(id);
   reviewLoadIssues.splice(0,reviewLoadIssues.length,...issues);
 }
}
function importProject(project){
 if(project.format!=='wotv-workbench'||project.version!==1||!project.records||typeof project.title!=='string'||!project.title.trim())throw Error('Unsupported Workbench project');
 if(project.revision!==data.revision||project.source!==data.source)throw Error('Launcher revision '+project.revision+' differs from '+data.revision+'. Open with its pinned source.');
 if(!Array.isArray(project.undo)||!Array.isArray(project.redo)||project.undo.length+project.redo.length>24)throw Error('Invalid command history');
 checkProjectState(project.state,project.records);
 for(const snapshot of [...project.undo,...project.redo])checkProjectState(snapshot);
 const id=crypto.randomUUID(),target=editPackKey(id),writes=[];
 for(const [uid,values] of Object.entries(project.existing)){
   const u=data.existingTests?.find(x=>x.id===uid);
   if(!u)throw Error('Unit:'+uid+' · missing owned TEST');
   validateExistingValues(u,values);
   writes.push([target+':existing:'+uid,JSON.stringify(values)]);
 }
 writes.push([target,JSON.stringify({...project.state,packTitle:project.title,projectRevision:data.revision,
    history:{undo:project.undo,redo:project.redo}})]);
 const created=[];
 try{
   for(const [key,value] of writes){
     if(localStorage.getItem(key)!==null)throw Error('Project already exists');
     localStorage.setItem(key,value);created.push(key);
   }
 }catch(e){for(const k of created)localStorage.removeItem(k);throw e;}
 return id;
}
function projectControls(controls){
 const held=el('details'),file=el('input'),notice=el('span');held.hidden=true;notice.setAttribute('role','status');
 file.type='file';file.accept='.json';file.hidden=true;file.setAttribute('aria-label','Workbench project');
 file.onchange=async()=>{
   let incoming;
   held.replaceChildren();held.hidden=true;
   try{
     const selected=file.files[0];if(!selected)return;
     if(selected.size>16000000)throw Error('Project exceeds the 16 MB local reader limit');
     const project=JSON.parse(await selected.text(),(key,value)=>{
       if(['__proto__','prototype','constructor'].includes(key))throw Error('Invalid project key');
       return value;
     });
     const missing=unloadedProjectUnits(project);
     if(missing.length){
       const names=missing.map(id=>data.roster.find(u=>u.id===id).name).join(', ');
       try{sessionStorage.setItem('workshop:project-units',names);}catch{}
       openWithUnits(missing,missing[0]);return;
     }
     incoming=project;openEditPack(importProject(project));
   }catch(e){
     notice.textContent=e.message;file.value='';
     if(incoming?.format==='wotv-workbench'){
       held.hidden=false;
       held.append(el('summary','Inspect held project · read-only'),
         el('p','The current pack stays active. This file was not rebased or merged. Distribution exports for this file are unavailable.'));
       const raw=el('pre');raw.style.maxHeight='20rem';raw.style.overflow='auto';
       held.ontoggle=()=>{if(held.open)raw.textContent=JSON.stringify(incoming,null,2);};
       held.append(raw);
     }
   }
 };
 controls.append(button('Save project',()=>{
   try{
     const project=portableProject();
     checkProjectState(project.state,project.records);
     for(const snapshot of [...project.undo,...project.redo])checkProjectState(snapshot);
     const link=el('a');link.download='Workbench.wotv.json';
     link.href=URL.createObjectURL(new Blob([canonicalProject(project)],{type:'application/json'}));
     link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
     notice.textContent='Project prepared locally. Distribution exports are separate.';
   }catch(e){notice.textContent=e.message;}
 }),button('Open project',()=>file.click()),file,notice,held);
 const redo=button('Redo',()=>{
   if(!redoStack.length)return;
   undoStack.push(testTargetState());restoreTestTargetState(redoStack.pop());
   if(!validScope(unit,key))key='Unit:'+unit.id;
   persist();editing=false;paint();
 });redo.id='redoDraft';redo.hidden=!redoStack.length;$('#undoDraft').after(redo);
}
// All new writes are verified before the source is cleared. A failed write
// restores the original storage values; there is no intentionally duplicated draft.
function moveDraftToEditPack(title){
 if(packWriteFailed||sourceHeld.length||reviewLoadIssues.length)throw Error('Resolve held or unsaved proposals before moving this draft.');
 if(activeEditPack&&localStorage.getItem(storeKey)!==packDraftStamp)throw Error('The current pack changed in another tab. Reload before moving it.');
 const id=crypto.randomUUID(),target=editPackKey(id),state=projectState();
 const sourceRaw=localStorage.getItem(storeKey);
 const remainingFormation=state.formation.map(x=>x?.test?{id:x.id,test:false,tmr:findUnit(x.id)?.tmr||null}:x);
 const clearSource=JSON.stringify({draft:{},copies:{},variants:{},formation:remainingFormation,...(activeEditPack?{packTitle:activeEditPack.title}:{})});
 const create=[[target,JSON.stringify({...state,packTitle:title})]];
 const clear=[[storeKey,clearSource,sourceRaw]];
 for(const u of data.existingTests||[]){
   const key=existingTestStorage(u),raw=localStorage.getItem(key);if(raw===null)continue;
   const fields=readExistingTestChanges(u);if(!Object.keys(fields).length)continue;
   create.push([target+':existing:'+u.id,JSON.stringify(fields)]);
   clear.push([key,null,raw]);
 }
 const prior=[];
 try{
   for(const [k,v] of create){
     if(localStorage.getItem(k)!==null)throw Error('That pack ID already exists.');
     localStorage.setItem(k,v);prior.push([k,null]);
     if(localStorage.getItem(k)!==v)throw Error('Could not verify all proposals in the new pack.');
   }
   for(const [k,,expected] of clear)if(localStorage.getItem(k)!==expected)throw Error('The source changed in another tab.');
   for(const [k,v,expected] of clear){
     if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v);
     prior.push([k,expected]);
     if(localStorage.getItem(k)!==v)throw Error('Could not confirm the source was cleared.');
   }
 }catch(error){
   for(const [k,v] of prior.reverse()){if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v);}
   throw error;
 }
 return id;
}
function mountPackControls(){
 const controls=el('div',undefined,'bar');
 controls.setAttribute('aria-label','Edit packs');controls.id='workbench-pack-tools';
 const field=el('input');field.type='text';field.maxLength=80;field.placeholder='Pack name';field.setAttribute('aria-label','New edit pack name');
 const start=button('Start edit pack',()=>{
  const title=field.value.trim();
  if(!title){status('Name the new edit pack first.',true);field.focus();return;}
  try{
   const id=moveDraftToEditPack(title);openEditPack(id);
  }catch(error){status('Could not start the edit pack. '+error.message,true);}
 });
 field.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();start.click();}});
 const select=el('select');select.setAttribute('aria-label','Saved edit packs');
 const hint=el('option','Choose a saved pack');hint.value='';select.append(hint);
 try{
  const prefix=editPackPrefix+draftStorageRevision()+':';
  for(let i=0;i<localStorage.length;i++){
   const k=localStorage.key(i);if(!k?.startsWith(prefix))continue;
   const id=k.slice(prefix.length);if(!/^[a-f0-9-]{36}$/.test(id))continue;
   try{const saved=JSON.parse(localStorage.getItem(k));if(!saved?.packTitle)continue;
   const option=el('option',saved.packTitle);option.value=id;select.append(option);}catch{}
  }
 }catch{}
 const reopen=button('Open edit pack',()=>{if(select.value)openEditPack(select.value);});
 const remove=button('Delete edit pack',()=>{
   const id=select.value;if(!/^[a-f0-9-]{36}$/.test(id))return;
   const key=editPackKey(id),saved=localStorage.getItem(key);
   try{
     const title=saved&&JSON.parse(saved)?.packTitle;
     if(!title)throw Error('The selected pack no longer exists.');
     if(!window.confirm('Delete the edit pack “'+title+'” and its saved proposals? General drafts and other packs will not change.'))return;
     if(localStorage.getItem(key)!==saved)throw Error('This pack changed in another tab. Reload before deleting it.');
     for(const u of data.existingTests||[])localStorage.removeItem(key+':existing:'+u.id);
     localStorage.removeItem(key);
     if(localStorage.getItem(key)!==null)throw Error('The browser did not remove the selected pack.');
     if(activeEditPack?.id===id){openEditPack();return;}
     select.querySelector('option[value="'+id+'"]')?.remove();select.value='';sync();status('Deleted '+title+'.');
   }catch(error){status(error.message,true);}
 });
 const sync=()=>{reopen.disabled=!select.value||select.value===activeEditPack?.id;remove.disabled=!select.value;};
 select.addEventListener('change',sync);select.value=activeEditPack?.id||'';sync();
 controls.append(el('strong',activeEditPack?'Pack: '+activeEditPack.title:'General drafts'),field,start,
   select,reopen,remove);
 if(activeEditPack)controls.append(button('Review whole pack',()=>{view='review';reviewScope='';paint();}),button('Back to general drafts',()=>openEditPack()));
 projectControls(controls);
 $('#views').closest('.toolbar').after(controls);
 const compact=el('div',undefined,'mobile-review-tools');compact.setAttribute('role','group');compact.setAttribute('aria-label','Review navigation');
 function reveal(label,field,id){
   const b=button(label,()=>{
     const shown=document.body.dataset[field]==='open';
     document.body.dataset[field]=shown?'closed':'open';
     b.setAttribute('aria-expanded',String(!shown));
   });
   b.setAttribute('aria-controls',id);b.setAttribute('aria-expanded','false');b.dataset.mobileReviewToggle=field;
   return b;
 }
 compact.append(reveal('Units','mobileReviewUnits','units'),reveal('Edit packs','mobileReviewPacks','workbench-pack-tools'));
 controls.before(compact);
}
const format=x=>typeof x==='string'?x:JSON.stringify(x);
const copyTables=new Set(['Unit','Skill','Buff','Job','JobLvTbl','JobMaterialItem','SkillExc','UnitExStar','UnitExStarSkill','UnitExStarLvup','UnitExStarReincarnation','UnitAwakeRecipe','Artifact','UnitAbilityBoard','UnitExStarSkillSet']);
const MAX_TEST_RECORDS=3000;
function presetDisplay(f,value){
 const index=f.choices.findIndex(c=>c.value===value),choice=f.choices[index];
 if(choice?.label!=null)return choice.label;
 if(choice&&f.presetText)return f.presetText(choice,index);
 if(typeof value!=='string'||!value.trimStart().startsWith('{'))return String(value??'');
 return presetLabel(value);
}
function presetLabel(value){
 const fields=JSON.parse(value),{native,companion}=fields,p=[];
 if(!native){
  const code=prefix=>Object.entries(fields).find(([k])=>k.startsWith(prefix))?.[1];
  const values=Object.entries(fields).filter(([k])=>k.startsWith('val')).map(([,v])=>v);
  return 'Type '+code('type')+' / Calc '+code('calc')+' · Values '+values.join(' / ');
 }
 if(native.conds?.length)p.push('Trigger '+native.conds.join('/'));
 if(native.continues?.length)p.push('Continue '+native.continues.join('/'));
 if(native.chktgt!==undefined)p.push('Check target '+native.chktgt);
 if(native.chktiming!==undefined)p.push('Check timing '+native.chktiming);
 if(companion?.content_condtions)p.push('Content '+companion.content_condtions.join('/'));
 return p.join(' · ')||'No recorded trigger';
}
function presetOptions(input,f){
 for(const [i,choice] of f.choices.entries()){
  if(choice.legacy)continue;
  const {value,source}=choice;
  if(choice.label!=null){const o=el('option',choice.label);o.value=value;input.append(o);continue;}
  if(f.presetText){const o=el('option',f.presetText(choice,i));o.value=value;input.append(o);continue;}
  const donor=recordPresentation(sourceFor('Buff:'+source));const o=el('option',presetDisplay(f,value)+' · '+donor.name);o.value=value;input.append(o);
 }
}
const status=(s,bad=false)=>{$('#status').textContent=s;$('#status').className=bad?'bad':'sub'};
const setPressed=(b,on)=>b.setAttribute('aria-pressed',String(on));
const groupOrder=['All','Stats','Jobs','Abilities','L. Break','Passives / MA','Effects','Board','Dream','Text','Copies'];
let data,unit,group='All',key,view='kit',editing=false,fieldQuery='',draft={},copies={},storeKey,phaseStatus='';
const recordPageSize=12,fieldPageSize=24,undoStack=[];
let variants={},formation=[null,null,null],activeSlot=0,formSearch='',formPick='',formSeries='ff7',clipboard=null;
let recordPage=0,fieldPage=0,allRecords=false,allFields=false,reviewScope='',phoneIndexOpen=false;
const fieldsKey=p=>JSON.stringify(p);
const entryKey=(u,k,p)=>JSON.stringify([u,k,p]);
const sourceFor=k=>experimentalEffectRecord(copies[k])||data.records[k]||data.crossKitEffects?.[k]||data.records[copies[k]?.source]||data.crossKitEffects?.[copies[k]?.source];

const recordTypeNames={Unit:'Unit',Job:'Job',Skill:'Ability',Buff:'Effect',SkillExc:'Ability extension',BuffCustomCondition:'Effect condition',JobLvTbl:'Job level-up costs',JobMaterialItem:'Level-up material curve',UnitAbilityBoard:'Ability board',UnitAwakeRecipe:'Awakening requirements',UnitAwakeCondition:'Awakening conditions',UnitExStar:'Dream Enhancement',UnitExStarLvup:'Dream level-up costs',UnitExStarSkill:'Dream ability',UnitExStarSkillSet:'Dream ability set',UnitExStarReincarnation:'Reincarnation',Artifact:'Equipment'};
const hitTakenCapPath='$hitTakenCap',hitTakenBonusPath='$hitTakenBonus';
const exactRecordText=(r,part)=>r.fields.find(f=>f.kind==='text'&&f.path[1].endsWith(part))?.before;
const hasEnglishName=r=>r&&r.name!==r.id&&!r.name.endsWith(' · '+r.id);
const recordOwnersCache=new Map();
function recordOwners(r,u=unit){
 const key=(u?.id||'')+'|'+r.table+':'+r.id;
 if(recordOwnersCache.has(key))return recordOwnersCache.get(key);
 const allowedKeys=new Set(u?.records||[]);
 const seen=new Set([r.table+':'+r.id]),found=[];
 let q=[...r.incoming||[]];
 while(q.length&&seen.size<128&&found.length<8){
   const k=q.shift();if(!allowedKeys.has(k)||seen.has(k))continue;
   seen.add(k);const x=data.records[k];if(!x)continue;
   if(hasEnglishName(x)&&['Skill','Job','Unit','Artifact'].includes(x.table))found.push(x);
   else q.push(...x.incoming||[]);
 }
 recordOwnersCache.set(key,found);return found;
}
function recordPresentation(r,u=unit){
 if(!r)return {name:'Linked record unavailable',description:'',context:''};
 if(r.id===healingWindShellId)return {name:'Shell (3 turns)',description:'Bestows Shell on ally for 3 turns.',context:'Standalone native Shell template'};
 const own=exactRecordText(r,'Expr'),type=recordTypeNames[r.table]||r.table;
 const owners=recordOwners(r,u),anchor=owners[0],ownerNames=[...new Set(owners.map(o=>o.name))];
 const guard=owners.find(o=>o.id==='SK_LW_TIM_M_1'&&o.name==='Guard Haste'&&/raises DEF while Haste is in effect/i.test(exactRecordText(o,'Expr')||''));
 const guardKind=guard&&{'BUFF_LW_TIM_M_1_T_2':'Guard Haste · Conditional DEF Up','BUFF_LW_TIM_M_1_T':'Guard Haste · Haste','SKE_LW_TIM_M_1':'Guard Haste · Conditional DEF extension'}[r.id];
 const name=guardKind||(r.table==='Buff'&&({'BUFF_LW_TIM_S_3_T':'Immobilize+ · Immobilize infliction','BUFF_LW_TIM_S_3_T_2':'Immobilize+ · AGI Down'}[r.id]))|| (hasEnglishName(r)?r.name:anchor?anchor.name+' · '+type:type);
 const fallback=anchor&&exactRecordText(anchor,'Expr');
 const context=ownerNames.length?'Used by '+ownerNames.join(', '):'';
 return {name,description:own||(fallback?'Linked '+recordTypeNames[anchor.table].toLowerCase()+' description: '+fallback:''),context};
}
function referenceText(target,id,u=unit){
 const r=sourceFor(copies[id]?id:target+':'+id);
 const p=recordPresentation(r,u);
 return {...p,name:p.name+(copies[id]?' (TEST draft)':'')};
}
const displayEnglish=s=>s.replace(/<br\s*\/?>/gi,'\n');
function recordIntro(parent,r,{directOnly=false}={}){
 const p=recordPresentation(r),description=directOnly?exactRecordText(r,'Expr'):p.description;
 if(description)parent.append(el('p',displayEnglish(description),'record-description'));
 else if(!hasEnglishName(r)&&!directOnly)parent.append(el('p','No verified English description for this record.','sub'));
 if(p.context)parent.append(el('p',p.context,'sub'));
}

const normalize=s=>String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function matchQuery(s,q){const hay=normalize(s);return normalize(q).split(/\s+/).every(t=>hay.includes(t));}
function rememberUndo(){pushTestUndo(testTargetState());}
function updateUndo(){
 if($('#redoDraft'))$('#redoDraft').hidden=!redoStack.length;
 const b=$('#undoDraft');b.hidden=!undoStack.length;b.onclick=()=>{
   if(!undoStack.length)return;
   const restoreFocus=view==='review'&&document.activeElement===b&&undoStack.length===1;
   const prior=restoreFocus?new Set(Object.keys(draft)):null;
   redoStack.push(testTargetState());const old=JSON.parse(undoStack.pop());draft=old.draft;copies=old.copies;
   variants=old.variants||{};formation=old.formation||[null,null,null];
   if(!validScope(unit,key))key='Unit:'+unit.id;
   persist();editing=false;status('Undid the last browser draft action.');paint();
   if(restoreFocus){
     const panel=$('#review');
     const restored=[...panel.querySelectorAll('[data-review-discard]')].find(node=>!prior.has(node.dataset.reviewDiscard));
     (restored||panel.querySelector('.review-summary button[aria-pressed="true"]')||$('#reviewTab')).focus();
   }
 };
}
function setPhoneIndex(on){phoneIndexOpen=on;$('#indexBody').dataset.phoneOpen=String(on);const b=$('#toggleIndex');b.setAttribute('aria-expanded',String(on));b.textContent=(on?'Hide':'Browse')+' records';}
function resetRecordWindow(){recordPage=0;allRecords=false;}
function resetFieldWindow(){fieldPage=0;allFields=false;}
function pager(host,total,size,page,all,change,toggle,label){
  const count=Math.max(1,Math.ceil(total/size));host.replaceChildren();host.hidden=total<=size;if(host.hidden)return;
  if(!all){const prev=button('Previous',()=>change(page-1)),next=button('Next',()=>change(page+1));prev.disabled=page===0;next.disabled=page>=count-1;prev.setAttribute('aria-label','Previous '+label+' page');next.setAttribute('aria-label','Next '+label+' page');host.append(prev,el('span',String(page+1)+' / '+count,'sub'),next);}
  host.append(button(all?'Show pages':'Show all',toggle));
}
const validScope=(u,k)=>u?.records.includes(k)||copies[k]?.unit===u?.id&&(u?.records.includes(copies[k]?.source)||validCrossKitCopy(u,copies[k])||validForeignAbilityCopy(u,copies[k])||validReplacementCopy(u,copies[k]));
const skillGroup=r=>r.id.startsWith('SK_MA_')||r.raw.slot===2||r.raw.slot===3 ? 'Passives / MA':r.id.startsWith('SK_LB_')?'L. Break':'Abilities';
function groupFor(r){if(!r)return '';if(r.table==='Skill')return skillGroup(r);
 if(r.table==='Unit')return 'Stats';if(r.table.startsWith('Job')||r.table.startsWith('UnitAwake')||r.table==='Artifact')return 'Jobs';if(r.table==='UnitAbilityBoard')return 'Board';
 if(r.table.startsWith('UnitExStar'))return 'Dream';if(['Buff','BuffCustomCondition','SkillExc'].includes(r.table))return 'Effects';return 'All';}
function persist(){try{
 if(activeEditPack&&localStorage.getItem(storeKey)!==packDraftStamp){status('This pack changed in another tab. Reload before saving more edits.',true);return false;}
 const history=activeEditPack?.portable?{projectRevision:data.revision,history:{undo:undoStack.map(x=>JSON.parse(x)),redo:redoStack.map(x=>JSON.parse(x))}}:{};
 const value=JSON.stringify({...projectState(),sourceHeld,...history,...(activeEditPack?{packTitle:activeEditPack.title}:{})});
 localStorage.setItem(storeKey,value);if(activeEditPack){packDraftStamp=value;packWriteFailed=false;}return true;
 }catch{if(activeEditPack)packWriteFailed=true;phaseStatus='Browser storage unavailable. Drafts are kept for this tab.';status(phaseStatus,true);return false;}}
// A unit owns its board slot. It does not own the shared ability that slot points to.
function boardAssignmentSlot(r,f){
 if(r?.table!=='UnitAbilityBoard'||f?.kind!=='reference'||f.target!=='Skill'||f.path.length!==3||f.path[0]!=='panels'||f.path[2]!=='value')return null;
 const n=r.raw.panels?.[f.path[1]],d=data.records['Skill:'+f.before]?.raw;
 const group=n?.get_job??n?.applicable_job;
 if(n?.panel_effect_type!==1||![1,2,3].includes(group)||n.value!==f.before)return null;
 const kind=d?.slot===4&&d.type===2?'Reactions':d?.slot===3&&d.type===3?'Supports':[1,2].includes(d?.slot)&&d.type===1?'Actions':null;
 return kind?{node:n,group,kind,type:d.type,slot:d.slot}:null;
}
function boardAssignmentCandidate(u,r,f,v){
 const board=boardAssignmentSlot(r,f);
 if(!board||r.id!==u.id)return false;
 const donor=copies[v]?data.records[copies[v].source]:data.records['Skill:'+v];
 return donor?.table==='Skill'&&donor.raw.slot===board.slot&&donor.raw.type===board.type&&
   (copies[v]?isTestTarget(u,v)&&(!copies[v].externalSkillFor||copies[v].externalSkillFor.panel===board.node.panel_id):u.records.includes('Skill:'+v));
}
function boundEffectOwner(u,source,iname){
 const parent=Object.values(copies).find(c=>c.unit===u?.id&&c.source===source&&c.iname===iname&&c.externalSkillFor);
 return parent&&validForeignAbilityCopy(u,parent)?parent:null;
}
function boundEffectAssignment(u,key,f,value){
 const parent=copies[key],child=copies[value],slot=child?.effectSlotFor;
 return Boolean(parent?.externalSkillFor&&slot?.ownerIname===parent.iname&&slot.owner===parent.source&&
   f.kind==='reference'&&f.target==='Buff'&&fieldsKey(f.path)===fieldsKey(slot.path)&&validReplacementCopy(u,child));
}
function refOptions(u,f,editKey){
 if(!u||f.kind!=='reference')return [];
 const source=data.records[f.target+':'+f.before],owner=sourceFor(editKey);
 const board=boardAssignmentSlot(owner,f);
 const candidates=[
  ...u.records.map(k=>data.records[k]),
  ...Object.entries(copies).filter(([k,c])=>c.unit===u.id&&k!==editKey&&!c.externalFor&&(!c.externalSkillFor||board||gearAbilityAssignment(u,owner,f,k))&&(!c.effectSlotFor||c.effectSlotFor.owner==='Skill:'+owner?.id&&fieldsKey(c.effectSlotFor.path)===fieldsKey(f.path)&&(!c.effectSlotFor.ownerIname||c.effectSlotFor.ownerIname===copies[editKey]?.iname))).map(([k,c])=>({...data.records[c.source],id:k,baseId:data.records[c.source].id,name:data.records[c.source].name+' (TEST draft)'}))
 ];
 return candidates.filter(r=>r?.table===f.target&&(!board||boardAssignmentCandidate(u,owner,f,r.id))&&
  (f.target!=='Skill'||(source?.raw.slot===r.raw.slot&&(sourceFor(editKey)?.table!=='Buff'||(r.baseId||r.id)===f.before)))&&
  (!['JobLvTbl','JobMaterialItem','SkillExc','UnitExStarSkill'].includes(f.target)||(r.baseId||r.id)===f.before)&&
  (f.target!=='Job'||(source?.raw.type===r.raw.type&&Boolean(source?.raw.origin)===Boolean(r.raw.origin)))&&
  (f.target!=='Buff'||(r.baseId||r.id)===f.before||
    (JSON.stringify(source?.raw.conds??[])===JSON.stringify(r.raw.conds??[])&&
     JSON.stringify(source?.raw.timing??null)===JSON.stringify(r.raw.timing??null)&&
     (!source?.links.some(k=>k.startsWith('BuffCustomCondition:'))||r.links.some(k=>k.startsWith('BuffCustomCondition:'))))));
}
function allowed(u,k,f,v){
 if(!validScope(u,k)||copies[k]?.externalSkillFor&&f.kind==='reference'&&!boundEffectAssignment(u,k,f,v))return false;
 if(f.path[0]===gearTriggerPath){const item=sourceFor(k);return item?.table==='Artifact'&&item.eligibleUnits?.includes(u.id)&&workbenchGearTriggerEligible(item.raw)&&Boolean(workbenchGearTriggerConfig(v));}
 if(f.path[0]===privateBestowedPath)return sourceFor(k)?.table==='Artifact'&&sourceFor(k).raw.trust===1&&Boolean(workbenchPrivateBestowedConfig(data.nativeItemAttributes,v));
 if(f.path[0]===privateEquipConditionPath)return sourceFor(k)?.table==='Artifact'&&sourceFor(k).raw.trust===1&&Boolean(workbenchPrivateEquipConfig(data.nativeItemAttributes,v));
 if(f.path[0]===rawTargetingPath)return validRawTargeting(v);
 if(f.path[0]===nativeAdditionalPath)return Boolean(nativeAdditionalConfig(sourceFor(k),v));
 if(f.path[0]===linkedProximityPath)return Boolean(proximityDraft(sourceFor(k),v));
 if(f.path[0]===castTempoPath){
   try{return workbenchValidCast(sourceFor(k)?.raw,JSON.parse(v),data.nativeCastFamilies);}catch{return false;}
 }
 if(f.path[0]===specialScalingPath)return validSpecialScaling(sourceFor(k),f,v);
 if(f.kind==='reference')return typeof v==='string'&&refOptions(u,f,k).some(r=>r.id===v);
 if(f.kind==='preset')return typeof v==='string'&&f.choices.some(x=>x.value===v);
 if(f.kind==='choice')return Number.isSafeInteger(v)&&f.choices.includes(v);
 if(f.kind==='text')return typeof v==='string'&&v.trim().length>0&&v.length<=12000&&!v.includes(' ');
 return Number.isSafeInteger(v)&&v>=f.min&&v<=f.max;
}
const protectiveCastPath='$protectiveCast',castAnchorPath='$castAnchor',targetingTemplatePath='$targetingTemplate';
const nativeTargetingKeys=['range_s','range_l','range_m','range_h','range_w','eff_s','eff_l','eff_h','eff_w'];
const targetingPreviewKeys=['target','selfsel',...nativeTargetingKeys,'selectable_target_num','eff_type','eff_dst','line','pierce'];
function targetingPreviewSnapshot(raw){
 return Object.fromEntries(targetingPreviewKeys.map(key=>[key,Number.isSafeInteger(raw[key])?raw[key]:null]));
}
const rawTargetingPath='$rawTargeting',rawTargetingKeys=['target','selfsel','range_s','range_l','range_h','eff_s','eff_l','eff_h'];
function validRawTargeting(value){
 try{
   if(typeof value!=='string'||value.length>300)return false;
   const obj=JSON.parse(value);
   return obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.entries(obj).every(([k,v])=>
     rawTargetingKeys.includes(k)&&Number.isSafeInteger(v)&&v>=0&&(!['range_s','eff_s'].includes(k)||Object.hasOwn(nativeShapes,v)));
 }catch{return false;}
}
function rawTargetingField(r){return r?.fields.find(f=>f.path[0]===rawTargetingPath);}
function rawTargetingValue(r,k,u=unit){
 const f=rawTargetingField(r),raw=f&&forkValue(u,k,f);
 return raw&&validRawTargeting(raw)?JSON.parse(raw):{};
}
function targetingTemplateField(r){return r?.fields.find(f=>f.path[0]===targetingTemplatePath);}
function activeTargetingTemplate(r,k,u=unit){
 const f=targetingTemplateField(r),key=f?forkValue(u,k,f):'';
 return key?data.targetingTemplates?.find(o=>o.id===key):null;
}
function geometryTemplateText(g){
 const patterns={0:'Plus',1:'Diamond',2:'Square',3:'Sideways line',5:'Diagonal X',6:'Box with corner tips',10:'Line',11:'Two wings',13:'Fan',14:'Directional T',100:'Map-wide'};
 const radius=g.range_l??0,area=g.eff_l??0;
 const width=(value,label)=>value==null?'':' · '+label+' '+value;
 return (g.range_s===100?'Map-wide cast'+width(g.range_h,'height'):radius?'Cast '+radius+' '+(g.range_s===2?'cross with side strips':patterns[g.range_s]||'pattern '+g.range_s)+width(g.range_h,'height')+width(g.range_m,'min')+width(g.range_w,'width'):'Self / no cast distance')+
   ' | '+(area?(patterns[g.eff_s]||'Pattern '+g.eff_s)+' area '+area+width(g.eff_h,'height')+width(g.eff_w,'width'):(g.eff_s===100?'Map-wide area':g.eff_s===90?'Area code 90 (footprint unresolved)':'No area radius'));
}
let templateFieldChoices;
function canEditCastAnchor(raw){
 return raw?.type===1&&raw.timing===0&&raw.target===10&&raw.selfsel===1&&Number.isInteger(raw.eff_l)&&raw.eff_l>0&&
   ['range_s','range_l','range_h','range_m','range_w'].every(k=>!Object.hasOwn(raw,k));
}
function castAnchorField(r){return r?.fields.find(f=>f.path[0]===castAnchorPath);}
function castAnchorChoice(r,k,u=unit){
 const f=castAnchorField(r);
 return f?.choices.find(o=>o.value===forkValue(u,k,f))?.distance||'';
}
const protectiveCastKeys=['range_s','range_l','range_h','eff_s','eff_l','eff_h','eff_type','target'];
function protectiveCastField(r){return r?.fields.find(f=>f.path[0]===protectiveCastPath);}
function protectiveCastChoice(r,k,u=unit){
 const f=protectiveCastField(r);
 return f?.choices.find(o=>o.value===forkValue(u,k,f))?.distance||'';
}
function rangeIssue(min,max){
 return Number.isInteger(min)&&Number.isInteger(max)&&min>max?
   'Minimum cast range ('+min+') exceeds cast range ('+max+'). Lower the minimum or increase the cast range.':'';
}
function allowedCombination(u,k,r,f,v,transaction=null){
 const current=x=>transaction?.get(fieldsKey(x.path))?.value??forkValue(u,k,x);
 const cast=protectiveCastField(r);
 if(cast&&v!==f.before){
   if(f===cast&&r.fields.some(x=>protectiveCastKeys.includes(x.path[0])&&current(x)!==x.before))return false;
   if(protectiveCastKeys.includes(f.path[0])&&current(cast)!==cast.before)return false;
 }
 const profile=r.fields.find(x=>x.lane&&['val'+x.lane,'val'+x.lane+'1'].includes(f.path.at(-1)));
 if(v!==f.before&&profile&&current(profile)!==profile.before)return false;
 if(v!==f.before&&f.lane&&r.fields.some(x=>['val'+f.lane,'val'+f.lane+'1'].includes(x.path.at(-1))&&current(x)!==x.before))return false;
 if(v!==f.before&&f.kind==='preset'&&r.fields.some(x=>x!==f&&x.kind==='preset'&&(x.lane||f.lane)&&current(x)!==x.before))return false;
 if(r.table==='Skill'&&['range_l','range_m'].includes(f.path[0])){
  const other=r.fields.find(x=>x.path.length===1&&x.path[0]===(f.path[0]==='range_l'?'range_m':'range_l'));
  if(other&&(f.path[0]==='range_l'?v<current(other):v>current(other)))return false;
 }
 return true;
}
function geometryOptions(r,f,current,selected){
 if(!f.geometryRadius)return f.choices;
 const distance=r.fields.find(x=>x.path.length===1&&x.path[0]===f.geometryRadius);
 const radius=distance?current(distance):r.raw[f.geometryRadius];
 return [...new Set([...f.choices,f.before,selected])]
   .filter(Number.isSafeInteger).sort((a,b)=>a-b);
}
function populateGeometryChoices(input,r,f,current,selected){
 input.replaceChildren();
 for(const value of geometryOptions(r,f,current,selected)){
   const label=f.choiceText?f.choiceText(value):String(value);
   const o=el('option',label);
   o.value=String(value);input.append(o);
 }
 input.value=String(selected);
 input.disabled=input.options.length<2;
}
function exactDeliveryGeometrySeen(r,f,v,current){
 const selector=f.geometryRadius?f:r.fields.find(x=>x.geometryRadius===f.path[0]);
 if(!selector)return true;
 const radius=r.fields.find(x=>x.path.length===1&&x.path[0]===selector.geometryRadius);
 const distance=selector===f?(radius?current(radius):r.raw[selector.geometryRadius]):v;
 const shape=selector===f?v:current(selector);
 return shape===selector.before||Boolean(selector.byRadius?.[String(distance??null)]?.includes(shape));
}
const sourceHeld=[],sourceHeldIDs=new Set();
const attachmentLanes={s_buffs:'Self effect',t_buffs:'Target effect',replace:'Upgrade'};
const attachmentTemplates=new Map();
function matchingAbilityBuff(owner,lane,donor){
 const skill=data.records[owner],buff=data.records[donor];
 return skill?.table==='Skill'&&buff?.table==='Buff'&&['s_buffs','t_buffs'].includes(lane);
}
function newAttachmentOptions(u,owner,lane){
 return attachmentSpec(u,owner,lane).options;
}
function crossKitAnchor(u,owner,lane,donor){
 const r=data.records[owner],d=data.crossKitEffects?.[donor];
 if(donor==='Buff:'+healingWindShellId){
   const anchor='Buff:'+r?.raw?.t_buffs?.at(-1);
   return d&&u&&safeHealingWindShell(r,lane)&&u.records.includes(anchor)&&forkGraph(u).has(owner)?anchor:'';
 }
 if(!d||!u||r?.table!=='Skill'||!u?.records.includes(owner)||!forkGraph(u).has(owner)||
   !['s_buffs','t_buffs'].includes(lane))return '';
 // Derive the new ID from this ability's existing native Buff stem, never from the donor.
 const candidate='BUFF_'+r.id.slice(3), anchor='Buff:'+candidate;
 return [...r.raw.s_buffs||[],...r.raw.t_buffs||[]].includes(candidate)&&u.records.includes(anchor)?anchor:'';
}
const experimentalEffectTables=new Set(['Buff','Skill','SkillExc','BuffCustomCondition']);
function verifiedExperimentalEffect(pkg){
 if(!pkg||pkg.revision!==data.revision||typeof pkg.name!=='string'||pkg.name.length>280||
    !Array.isArray(pkg.missing)||pkg.missing.length||!Array.isArray(pkg.nodes)||!pkg.nodes.length||pkg.nodes.length>64||
    JSON.stringify(pkg).length>160000)return false;
 const byKey=new Map();
 for(const n of pkg.nodes){
   if(!n||!experimentalEffectTables.has(n.table)||typeof n.id!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(n.id)||
      n.raw?.iname!==n.id||!Array.isArray(n.edges)||n.edges.length>80)return false;
   const key=n.table+':'+n.id;
   if(byKey.has(key))return false;
   byKey.set(key,n);
 }
 if(!pkg.root?.startsWith('Buff:')||!byKey.has(pkg.root))return false;
 for(const n of byKey.values()){
   for(const e of n.edges){
     if(!Array.isArray(e?.path)||!byKey.has(e.to))return false;
     const [field,i,leaf]=e.path;
     const legal=n.table==='Buff'&&e.path.length===1&&/^id[1-8]$/.test(field)||
       n.table==='Skill'&&['s_buffs','t_buffs'].includes(field)&&e.path.length===2&&Number.isSafeInteger(i)&&i>=0&&byKey.get(e.to).table==='Buff'||
       n.table==='Skill'&&field==='replace'&&e.path.length===3&&Number.isSafeInteger(i)&&i>=0&&['skill_base','skill_after'].includes(leaf)&&byKey.get(e.to).table==='Skill'||
       n.table==='Skill'&&field==='strength'&&e.path.length===3&&Number.isSafeInteger(i)&&i>=0&&leaf==='exc'&&byKey.get(e.to).table==='SkillExc'||
       n.table==='SkillExc'&&field==='targetBuff'&&e.path.length===3&&Number.isSafeInteger(i)&&i>=0&&leaf==='iname'&&byKey.get(e.to).table==='Buff'||
       n.table==='SkillExc'&&field==='serialSkill'&&e.path.length===2&&Number.isSafeInteger(i)&&i>=0&&byKey.get(e.to).table==='Skill'||
        n.table==='SkillExc'&&field==='add_skill'&&e.path.length===1&&byKey.get(e.to).table==='Skill';
     if(!legal||e.path.reduce((o,k)=>o?.[k],n.raw)!==byKey.get(e.to).id)return false;
   }
 }
 return true;
}
// Build an independent draft from one native operation. Keep record-wide
// delivery and same-ID condition companions, and only reachable children.
function nativeOperationPackage(source,lane){
 if(!verifiedExperimentalEffect(source))return null;
 const pkg=structuredClone(source),nodes=new Map(pkg.nodes.map(n=>[n.table+':'+n.id,n]));
 const root=nodes.get(pkg.root),raw=root.raw;
 const selected=Array.isArray(lane)?[...new Set(lane)].sort((a,b)=>a-b):[lane];
 if(!selected.length||selected.some(i=>!effectLanes({raw}).includes(i))||Object.keys(raw).some(k=>/^tag\d+$/.test(k)&&(!/^tag[1-8]$/.test(k)||!Object.hasOwn(raw,"type"+k.slice(3)))))return null;
 const projected={};
 for(const [key,value] of Object.entries(raw)){
   const field=/^(type|calc|val|id|tag)([1-8])(1?)$/.exec(key);
   if(!field)projected[key]=value;
   else if(selected.includes(Number(field[2])))projected[field[1]+(selected.indexOf(Number(field[2]))+1)+field[3]]=value;
 }
 root.raw=projected;
 root.edges=root.edges.filter(e=>selected.some(i=>e.path[0]==='id'+i)).map(e=>({...e,path:['id'+(selected.indexOf(Number(e.path[0].slice(2)))+1)]}));
 const keep=new Set();
 function visit(key){
   if(keep.has(key))return;
   keep.add(key);
   const node=nodes.get(key);
   if(node.table==='Buff'&&nodes.has('BuffCustomCondition:'+node.id))visit('BuffCustomCondition:'+node.id);
   for(const edge of node.edges)visit(edge.to);
 }
 visit(pkg.root);
 pkg.nodes=pkg.nodes.filter(n=>keep.has(n.table+':'+n.id));
 pkg.name=(source.name||'Native effect').slice(0,240)+' · selected operations';
 pkg.parents=[];
 return verifiedExperimentalEffect(pkg)?pkg:null;
}
const linkedHitStatCap='$linkedHitStatCap',linkedHitStatBonus='$linkedHitStatBonus';
const linkedStatTrigger=type=>({
  50:{label:'Actions taken',noun:'actions',phrase:'actions taken'},
  51:{label:'Damage taken',noun:'hits',phrase:'damage taken'},
  57:{label:'Casts completed',noun:'casts',phrase:'casts completed'}
})[type]||{label:'Native trigger',noun:'events',phrase:'native trigger'};
function linkedStatCopyLabel(c){return linkedStatTrigger(linkedHitStatProof(c)?.w.strength.type).phrase;}

const linkedHitStatContext=raw=>JSON.stringify(['type','slot','timing','eff_type'].map(k=>raw?.[k]??null));
function linkedHitStatWitnesses(owner,pkg){
 const all=data.nativeLinkedHitStatRamps?.contexts?.[linkedHitStatContext(owner)]||[];
 const node=pkg?.nodes?.find(n=>n.table==='Buff'&&'Buff:'+n.id===pkg.root);
 if(!node||!all.length)return [];
 const actual=node.raw,condition=pkg.nodes.find(n=>n.table==='BuffCustomCondition'&&n.id===node.id)?.raw||null;
 const exact=all.filter(w=>conditionValueKey(w.buff)===conditionValueKey(actual)&&conditionValueKey(w.condition||null)===conditionValueKey(condition));
 if(exact.length)return exact.map(w=>({w,exact:true}));
 // Local TEST composition: a native ordinary static Self stat payload can
 // be independently targeted by the verified native targetBuff structure.
 // This does not declare a never-seen payload battle-verified.
 const ordinary=linkedHitStatContext(owner)==='[3,3,1,0]'&&pkg.nodes.length===1&&
   actual.timing===0&&(actual.chktgt??0)===0&&(actual.chktiming??0)===0&&!actual.conds?.length&&!actual.continues?.length&&!actual.turn&&
   effectLanes({raw:actual}).length>0&&effectLanes({raw:actual}).every(n=>{
     const spec=effectValueSpec(actual['type'+n],actual['calc'+n]);
     return spec&&!spec.operation&&!spec.chance&&!spec.distance&&!actual['id'+n]&&
       Number.isSafeInteger(actual['val'+n+'1']??actual['val'+n]);
   });
 if(!ordinary)return [];
 const donor=all.find(w=>w.strength.type===51&&w.buff.type1===22&&w.buff.calc1===1&&effectLanes({raw:w.buff}).length===1&&!w.condition);
 return donor?[{w:donor,exact:false}]:[];
}
function linkedHitStatProof(c){
 if(!c?.linkedHitStatRamp||c.externalFor?.lane!=='s_buffs')return null;
 const owner=data.records[c.externalFor.owner]?.raw;
 return linkedHitStatWitnesses(owner,c.experimental).find(x=>x.w.source===c.linkedHitStatRamp)||null;
}
function linkedHitStatMax(owner,type){
 const all=(data.nativeLinkedHitStatRamps?.contexts?.[linkedHitStatContext(owner)]||[]).filter(w=>w.strength.type===type);
 return {cap:Math.max(0,...all.map(w=>w.strength.val1)),bonus:Math.max(0,...all.map(w=>w.strength.rate1))};
}
function triggeredStatPayoffField(pkg,child){
 const raw=child.raw,root=pkg.nodes.find(x=>x.table+':'+x.id===pkg.root);
 if(!root||![514,551].includes(root.raw.type1)||root.raw.calc1!==30||raw.timing!==2||!raw.turn||raw.turn>=9999||raw.type2||raw.id1)return null;
 const linked=pkg.nodes.find(x=>x.table==='Skill'&&x.id===root.raw.id1);
 if(!linked||!linked.edges.some(e=>e.to==='Buff:'+child.id))return null;
 const spec=effectValueSpec(raw.type1,raw.calc1);
 if(![1,2,3].includes(raw.calc1)||!spec?.signed||spec.operation||spec.chance||spec.distance||!Number.isSafeInteger(raw.val1)||!Number.isSafeInteger(raw.val11))return null;
 const before=JSON.stringify({type1:raw.type1,calc1:raw.calc1,val1:raw.val1,val11:raw.val11});
 const choices=[{value:before,label:spec.name+' (original payoff)'}];
 for(const list of Object.values(data.nativeTriggeredStatPayoffs||{})){
   const donor=list.filter(x=>effectValueSpec(x.payload.type1,x.payload.calc1)?.signed&&!effectValueSpec(x.payload.type1,x.payload.calc1)?.distance)
     .sort((a,b)=>Math.abs(a.payload.val11-raw.val11)-Math.abs(b.payload.val11-raw.val11)||a.id.localeCompare(b.id))[0];
   if(!donor||donor.payload.type1===raw.type1&&donor.payload.calc1===raw.calc1)continue;
   const n=effectValueSpec(donor.payload.type1,donor.payload.calc1);
   choices.push({value:JSON.stringify(donor.payload),label:n.name+' - '+donor.payload.val1+'/'+donor.payload.val11+(n.suffix||''),witness:donor.id});
 }
 return choices.length>1?{path:['$experimentalChild',child.id,'$payoff'],name:'Triggered stat payoff',kind:'preset',before,choices,experimentalChild:true,experimentalChildPayoff:true,childLabel:'Triggered stat payoff',presetText:c=>c.label}:null;
}
// Orphen ability_rules.json, buff_timing. Timing belongs to the whole row.
const nativeTimingLabels={0:'Quest start',1:'Before damage',2:'After damage',3:'Skill reaction',4:'Critical hit',5:'Damage',10:'Weather',20:'Movement'};
function effectTimingLabel(value){return nativeTimingLabels[value]||'Native timing '+value;}
const nativeBuffEnums={
 timing:['Effect timing',nativeTimingLabels],
 chktiming:['Duration check',{'-1':'None',0:'Eternal',1:'Action start',2:'Action end',6:'After skill',10:'Clock tick',20:'Weather',30:'Conditional'}],
 chktgt:['Check on',{0:'Target',1:'Caster'}],
 no_dupli:['Prevent duplicate application',{0:'Off',1:'On'}]
};
let operationEnums;
function operationFields(raw,child){
 // Use engine names for unknown semantics. Top and Last are enum boundaries.
 if(!operationEnums){
   const types=Object.entries(engineBuffTypes).filter(([,name])=>!/(?:Top|Last)$/.test(name)).map(([key])=>Number(key));
   operationEnums={type:types,calc:Object.keys(engineBuffCalcs).map(Number)};
 }
 const result=[];
 for(const n of effectLanes({raw})){
   for(const kind of ['type','calc']){
     const key=kind+n,before=raw[key];
     if(!Number.isInteger(before))continue;
     const values=operationEnums[kind];
     const field={path:[key],name:'Operation '+n+' '+(kind==='type'?'effect':'calculation'),before,kind:'choice',buffEnum:key,operationKind:kind,
       choices:values.includes(before)?values:[before,...values]};
     if(child)Object.assign(field,{path:['$experimentalChild',child.id,key],name:child.label+' \u00b7 '+field.name,experimentalChild:true,childLabel:child.label});
     result.push(field);
   }
 }
 return result;
}
function buffEnumLabel(f,value){
 if(f.operationKind){
   const table=f.operationKind==='type'?engineBuffTypes:engineBuffCalcs;
   const name=table[value];
   if(!name)return 'Unresolved native value '+value;
   return name.replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/\bDmg\b/g,'Damage').replace(/\bSpd\b/g,'AGI').replace(/\bMnd\b/g,'SPR');
 }
 return nativeBuffEnums[f.buffEnum][1][value]??('Native value '+value);
}
function buffEnumFields(raw,child){
 const fields=operationFields(raw,child);
 for(const [key,[name,labels]] of Object.entries(nativeBuffEnums)){
   const before=raw[key]??(key==='no_dupli'?0:null);
   if(!Number.isInteger(before))continue;
   const field={path:[key],name,before,kind:'choice',buffEnum:key,
     choices:[...new Set([...Object.keys(labels).map(Number),before])]};
   if(child)Object.assign(field,{path:['$experimentalChild',child.id,key],name:child.label+' \u00b7 '+name,experimentalChild:true,childLabel:child.label});
   fields.push(field);
 }
 return fields;
}
function registerBuffControls(record){
 for(const field of buffEnumFields(record.raw)){
   const i=record.fields.findIndex(f=>f.path.length===1&&f.path[0]===field.buffEnum);
   if(i<0)record.fields.push(field);else record.fields[i]=field;
 }
 for(const f of record.fields)if(!f.kind&&f.path.length===1&&/^(?:val[1-8]1?|turn|turn_count|rate)$/.test(f.path[0])){
   f.min=Number.MIN_SAFE_INTEGER;f.max=Number.MAX_SAFE_INTEGER;
 }
 return record;
}
function experimentalEffectRecord(c){
 const pkg=c?.experimental,node=pkg?.nodes?.find(n=>n.table+':'+n.id===pkg.root);
 if(!node)return null;
 const fields=Object.entries(node.raw).filter(([key,v])=>/^(?:val[1-8]1?|turn|turn_count|rate)$/.test(key)&&
   Number.isSafeInteger(v)).map(([key,before])=>({path:[key],name:key==='turn'?'Duration (turns)':
     key==='turn_count'?'Turn count':key==='rate'?'Application rate (native value)':
     key.length===5?'Max-rank value '+key.charAt(3):'Initial value '+key.charAt(3),
     before,min:Number.MIN_SAFE_INTEGER,max:Number.MAX_SAFE_INTEGER}));
 fields.push(...buffEnumFields(node.raw));
 const rateField=fields.find(f=>f.path[0]==='rate'),rateProof=data.nativeStatusChanceBounds;
 if(rateField&&rateProof?.count&&node.raw.rate>=rateProof.min&&node.raw.rate<=rateProof.max&&
    effectLanes({raw:node.raw}).some(i=>effectValueSpec(node.raw['type'+i],node.raw['calc'+i])?.chance)){
   rateField.name='Base chance (%)';
 }
 for(const child of pkg.nodes){
   if(child.table!=='Buff'||'Buff:'+child.id===pkg.root)continue;
   const raw=child.raw,lanes=effectLanes({raw}),specs=lanes.map(i=>effectValueSpec(raw['type'+i],raw['calc'+i]));
   const payoff=triggeredStatPayoffField(pkg,child);
   const childLabel=payoff?'Triggered stat payoff':lanes.map((i,n)=>specs[n]?.name||nativeOperationLabel(raw['type'+i],raw['calc'+i])||('Type '+raw['type'+i]+' / calc '+(raw['calc'+i]??'—'))).join(' / ');
   if(payoff)fields.push(payoff);
   fields.push(...buffEnumFields(raw,{id:child.id,label:childLabel}));
   for(const key of Object.keys(raw)){
     const before=raw[key],m=/^val([1-8])(1?)$/.exec(key);
     if(!Number.isSafeInteger(before)||(!m&&!['turn','turn_count','rate'].includes(key)))continue;
     const spec=m?effectValueSpec(raw['type'+m[1]],raw['calc'+m[1]]):null;
     const name=m?(payoff?'Payoff '+(m[2]?'max-rank':'initial')+' value':(spec?.name||nativeOperationLabel(raw['type'+m[1]],raw['calc'+m[1]])||('Native type '+raw['type'+m[1]]+' / calc '+(raw['calc'+m[1]]??'—')))+' '+(m[2]?'max-rank':'initial')+' value'+(spec?.suffix?' ('+spec.suffix+')':'')):
       childLabel+' '+({turn:'duration (turns)',turn_count:'turn count',rate:'application rate'})[key];
     fields.push({path:['$experimentalChild',child.id,key],name,before,min:Number.MIN_SAFE_INTEGER,max:Number.MAX_SAFE_INTEGER,
       experimentalChild:true,experimentalChildPayoffValue:Boolean(payoff&&m&&['val1','val11'].includes(key)),childLabel});
   }
 }
   for(const f of fields){
     if(f.path.length!==1)continue;
     const match=/^val([1-8])(1?)$/.exec(f.path[0]);if(!match)continue;
     const spec=effectValueSpec(node.raw['type'+match[1]],node.raw['calc'+match[1]]);
     if(spec&&!spec.operation&&!spec.chance){
       f.name=spec.name+' '+(match[2]?'max-rank':'initial')+' value'+(spec.suffix?' ('+spec.suffix+')':'');
     }
   }
 const statProof=linkedHitStatProof(c);
 if(statProof){
   const owner=data.records[c.externalFor.owner]?.raw,max=linkedHitStatMax(owner,statProof.w.strength.type),trigger=linkedStatTrigger(statProof.w.strength.type);
   fields.push({path:[linkedHitStatCap],name:(statProof.w.strength.type===51?'Hits taken':trigger.label)+' for maximum stat bonus',before:statProof.w.strength.val1,min:1,max:max.cap,linkedHitStat:true},
     {path:[linkedHitStatBonus],name:'Maximum native stat increase from '+(statProof.w.strength.type===51?'hits taken':trigger.phrase),before:statProof.w.strength.rate1,min:1,max:max.bonus,linkedHitStat:true});
 }
 return {table:'Buff',id:node.id,name:c.experimentalName||pkg.name,raw:node.raw,fields};
}
function experimentalIdStem(owner){
 return 'BUFF_WB_TEST_'+owner.slice('Skill:'.length).toUpperCase()+'_';
}
function validExperimentalCopy(u,c){
 const {owner,lane,ownerIname}=c.externalFor||{},r=data.records[owner];
 const stem=typeof owner==='string'?experimentalIdStem(owner):'',bound=ownerIname&&boundEffectOwner(u,owner,ownerIname);
 return Boolean(u&&r?.table==='Skill'&&(ownerIname?bound:u.records.includes(owner)&&forkGraph(u).has(owner))&&['s_buffs','t_buffs'].includes(lane)&&
   stem&&c.iname?.startsWith(stem)&&/^[1-9]\d*$/.test(c.iname.slice(stem.length))&&
   !data.records['Buff:'+c.iname]&&c.source===c.experimental?.root&&verifiedExperimentalEffect(c.experimental)&&(!c.linkedHitStatRamp||linkedHitStatProof(c)));
}
// Presentation provenance stays outside native rows and persisted drafts.
const materialSources=new WeakMap();
function experimentalGraphMaterial(u,k,c,root,output){
 const packageRows=c.experimental.nodes;
 const ids=new Map([[c.experimental.root,c.iname]]);
 let n=0;
 for(const row of packageRows){
   const key=row.table+':'+row.id;
   if(row.table!=='BuffCustomCondition'&&!ids.has(key))ids.set(key,c.iname+'_R'+(++n));
 }
 for(const row of packageRows){
   const key=row.table+':'+row.id;
   const id=ids.get(row.table==='BuffCustomCondition'?'Buff:'+row.id:key);
   if(!id)return false;
   const raw=key===c.experimental.root?root:structuredClone(row.raw);
   if(row.table==='Buff'&&key!==c.experimental.root){
     const fields=experimentalEffectRecord(c).fields.filter(f=>f.experimentalChild&&f.path[1]===row.id);
     const payoff=fields.find(f=>f.experimentalChildPayoff);
     if(payoff){
       const value=forkValue(u,k,payoff);
       if(!payoff.choices.some(x=>x.value===value))return false;
       Object.assign(raw,JSON.parse(value));
     }
     for(const f of fields){
       if(f.experimentalChildPayoff)continue;
       if(f.experimentalChildPayoffValue&&payoff&&!draft[entryKey(u.id,k,f.path)])continue;
       const value=forkValue(u,k,f);
       if(!Number.isSafeInteger(value)||(f.buffEnum&&!f.choices.includes(value)))return false;
       if(value!==f.before||f.experimentalChildPayoffValue)raw[f.path[2]]=value;
     }
   }
   raw.iname=id;
   for(const edge of row.edges){
     const value=ids.get(edge.to);
     if(!value)return false;
     const root=edge.path.slice(0,-1).reduce((o,k)=>o?.[k],raw);
     if(!root)return false;
     root[edge.path.at(-1)]=value;
   }
   if(output[row.table+':'+id])return false;
   materialSources.set(raw,row.id);
   output[row.table+':'+id]=raw;
 }
 return true;
}
function validCrossKitCopy(u,c){
 if(c?.experimental)return validExperimentalCopy(u,c);
 if(!c?.externalFor)return false;
 const {owner,lane}=c.externalFor,anchor=crossKitAnchor(u,owner,lane,c.source);
 const prefix=data.records[anchor]?.id;
 // Honor the exact earlier owner-scoped clone while reading. The allocator
 // never issues this old generic ID; rewiring requires an explicit save.
 if(prefix&&legacyGenericHealingWindShell(c))return !data.records['Buff:'+c.iname];
 return Boolean(prefix&&typeof c.iname==='string'&&c.iname.startsWith(prefix)&&
   /^[1-9]\d*$/.test(c.iname.slice(prefix.length))&&!data.copySuffixBlocks?.[anchor]?.includes(c.iname)&&
   !data.records['Buff:'+c.iname]&&!data.crossKitEffects?.['Buff:'+c.iname]);
}
function attachmentSpec(u,source,lane){
 const token=fieldsKey([u.id,source,lane]);
 if(attachmentTemplates.has(token))return attachmentTemplates.get(token);
 const r=data.records[source], options=new Map(),graph=forkGraph(u);
 if(r?.table!=='Skill'||!attachmentLanes[lane])return {cap:0,options};
 // The eight-operation limit is per Buff row, independent of Skill link count.
 const cap=Number.MAX_SAFE_INTEGER;
 if(!graph.has(source))return {cap,options};
 if(lane==='replace'){
   for(const owner of Object.values(data.records)){
     if(owner.table!=='Skill')continue;
     for(const row of owner.raw.replace||[]){
     const from='Skill:'+row.skill_base,donor='Skill:'+row.skill_after;
     if(from===donor||source===from||source===donor||!graph.has(from)||!graph.has(donor))continue;
     if((r.raw.replace||[]).some(x=>x.skill_base===row.skill_base))continue;
     const id=fieldsKey([from,donor]);
     options.set(id,{from,donor,label:recordPresentation(data.records[from],u).name+' → '+recordPresentation(data.records[donor],u).name});
     }
   }
 }else{
   for(const owner of u.records.filter(k=>k.startsWith('Skill:')).map(k=>data.records[k]))for(const id of [...owner.raw.s_buffs||[],...owner.raw.t_buffs||[]]){
     const donor='Buff:'+id;if(!graph.has(donor))continue;
     const br=data.records[donor],pair=pairedCondition(br);
     if(pair?.required&&!pair.companion)continue;
     options.set(donor,{donor,label:reviewRecordName(donor,u)+' · '+owner.name});
   }
 }
 const spec={cap,options};attachmentTemplates.set(token,spec);return spec;
}
const templateAliases={defense:'def',defence:'def',spirit:'spr',healing:'heal'};
function templateOneEdit(a,b){
 if(Math.abs(a.length-b.length)>1)return false;
 if(a.length>b.length)[a,b]=[b,a];
 let i=0,j=0,edits=0;
 while(i<a.length&&j<b.length){
   if(a[i]===b[j]){i++;j++;continue;}
   if(++edits>1)return false;
   if(a.length===b.length)i++;
   j++;
 }
 return edits+(b.length-j)<=1;
}
function templateMatch(template,query){
 const donor=data.records[template.donor],base=data.records[template.from];
 const hay=normalize([template.label,donor?.id,base?.id,donor?.name,base?.name,
   exactRecordText(donor,'Expr'),base&&exactRecordText(base,'Expr')].filter(Boolean).join(' '));
 const words=hay.split(' ');
 return normalize(launcherEffectQuery(query)).split(/\s+/).filter(Boolean).every(raw=>{
   const term=Object.hasOwn(templateAliases,raw)?templateAliases[raw]:raw;
   return hay.includes(term)||term.length>=5&&words.some(w=>templateOneEdit(term,w));
 });
}
function templatePreview(template){
 const donor=data.records[template.donor],base=data.records[template.from];
 if(!donor)return '';
 if(base){
   const {summary}=readableAbilityUpgrade(base,donor,compareAbilityPair(base,donor));
   return typeof summary==='string'?summary:[summary.text,summary.values].filter(Boolean).join(' · ');
 }
 return abilityEffectText(template.donor).description||'Native Launcher effect. English description not supplied.';
}
const nativeEffectOrigins=new Map();
function nativeEffectOriginsFor(r,lane){
 if(r?.table!=='Skill'||!['s_buffs','t_buffs'].includes(lane)||!Array.isArray(r.raw[lane]))return [];
 const token=fieldsKey([r.id,lane]);
 if(nativeEffectOrigins.has(token))return nativeEffectOrigins.get(token);
 const comparable=x=>conditionValueKey(Object.fromEntries(Object.entries(x).filter(([k])=>k!=='iname'&&k!==lane)));
 const shape=comparable(r.raw),prefix=r.raw[lane];
 const matches=Object.values(data.records).filter(x=>x.table==='Skill'&&x.id!==r.id&&
   x.raw[lane]?.length===prefix.length+1&&prefix.every((id,i)=>x.raw[lane][i]===id)&&comparable(x.raw)===shape)
   .sort((a,b)=>a.id.localeCompare(b.id,'en'));
 nativeEffectOrigins.set(token,matches);return matches;
}
function nativeEffectRemoval(r,lane,index){
 if(r?.table!=='Skill'||!['s_buffs','t_buffs'].includes(lane)||!Number.isInteger(index))return null;
 // The original record supplies provenance. Only this TEST lane is spliced.
 return Array.isArray(r.raw[lane])&&r.raw[lane][index]?r:null;
}
function validEffectRemoval(u,k,proposal=copies[k]?.effectRemoval){
 const c=copies[k],r=sourceFor(k);
 if(!proposal||!r||!isTestTarget(u,k)||c.externalSkillFor||c.attachments?.length||
   !variants[u.id]?.copyOnWrite||!forkGraph(u).has(c.source)||
   r.raw[proposal.lane]?.[proposal.index]!==proposal.before||
   Object.values(draft).some(d=>d.unit===u.id&&d.key===k&&d.path[0]===proposal.lane))return null;
 return nativeEffectRemoval(r,proposal.lane,proposal.index);
}
function genericEffectPresets(u,r,lane){
 const options=newAttachmentOptions(u,'Skill:'+r.id,lane),list=[];
 for(const twin of nativeEffectOriginsFor(r,lane)){
   const key='Buff:'+twin.raw[lane].at(-1),b=data.records[key],n=b&&effectLanes(b);
   if(!options.has(key)||n?.length!==1||b.missing?.length||b.raw.conds?.length||pairedCondition(b)?.required)continue;
   const d=b.raw,idx=n[0],type=d['type'+idx],calc=d['calc'+idx];
   const family=type===99&&calc===30?'Immobilize':type===3&&calc===20?'AP Reduction':effectLaneName(b,idx);
   if(!family||list.some(x=>x.label===family))continue;
   const fields=b.fields.filter(f=>Number.isSafeInteger(f.before)&&Number.isSafeInteger(f.min)&&Number.isSafeInteger(f.max)&&!f.kind&&f.path.length===1&&['rate','turn','turn_count','val'+idx,'val'+idx+'1'].includes(f.path[0]));
   list.push({key,label:family,fields});
 }
 return list.sort((a,b)=>a.label.localeCompare(b.label,'en'));
}
// Draft copies reuse intact native Buff mechanics. The user authors the numeric
// values; the source record is never written or linked as the added effect.
function customEffectTemplate(u,r,lane,key){
 if(!r||!['s_buffs','t_buffs'].includes(lane)||!newAttachmentOptions(u,'Skill:'+r.id,lane).has(key))return null;
 const b=data.records[key],raw=b?.raw,lanes=b&&effectLanes(b);
 if(lanes?.length!==1||b.missing?.length||raw.conds?.length||pairedCondition(b)?.required||
    Object.keys(raw).some(k=>/^id[1-9]$/.test(k)&&raw[k])||
    b.fields.some(f=>f.kind==='reference')||!effectLaneDisplay(raw,lanes[0]))return null;
 const i=lanes[0], fields=b.fields.filter(f=>Number.isSafeInteger(f.before)&&Number.isSafeInteger(f.min)&&Number.isSafeInteger(f.max)&&
    f.min<f.max&&!f.kind&&f.path.length===1&&['rate','turn','turn_count','val'+i,'val'+i+'1'].includes(f.path[0])&&
    !(f.path[0]==='rate'&&f.before>100));
 const bounded=fields.map(f=>f.path[0]==='rate'?{...f,min:Math.max(0,f.min),max:Math.min(100,f.max)}:f)
   .filter(f=>f.min<f.max);
 if(!bounded.length)return null;
 return {key,label:effectLaneDisplay(raw,i),fields:bounded};
}
function validCustomEffectField(f,name,value){
 return f.path[0]===name&&Number.isSafeInteger(value)&&value>=f.min&&value<=f.max;
}
// A new EX replacement belongs to an unlocked board carrier, not to its cast action.
function exGrantedRecord(u,record){
 const board='UnitAbilityBoard:'+u.id,source=data.records[board],key=variants[u.id]?.kit[board]||board;
 if(!source)return null;
 for(const [i,panel] of source.raw.panels.entries()){
   if(panel.panel_effect_type!==1||panel.applicable_job!==1||panel.get_job!==1||panel.unlock_type!==4||
      !Number.isSafeInteger(panel.need_level))continue;
   const f=source.fields.find(x=>x.kind==='reference'&&x.path[0]==='panels'&&x.path[1]===i&&x.path[2]==='value');
   if(!f)continue;
   const value=forkValue(u,key,f);
   if((copies[value]?.source||'Skill:'+value)===record)return {panel,i,record};
 }
 return null;
}
function eligibleEXCarrier(u,from,carrier){
 const base=data.records[from],owner=data.records[carrier],board=exGrantedRecord(u,carrier),grant=exGrantedRecord(u,from);
 if(!grant||!board||!base||!owner||base.raw.type!==1||![1,2].includes(base.raw.slot)||base.raw.timing!==0||
    owner.raw.type!==3||owner.raw.slot!==9||owner.raw.timing!==1||owner.raw.eff_type!==0||owner.raw.target!==0||
    grant.panel.need_level>board.panel.need_level||!owner.raw.replace?.length||
    !forkGraph(u).has(carrier)||!forkGraph(u).has(from))return null;
 // Covers simple add-on paths. Existing native replacement graphs retain their own resolver.
 if(u.records.some(key=>data.records[key]?.raw.replace?.some(edge=>edge.skill_base===base.id||edge.skill_after===base.id)))return null;
 return board;
}
function authoredEXOptions(u,from){
 return u.records.filter(k=>data.records[k]?.raw.slot===9&&data.records[k]?.raw.type===3)
   .flatMap(k=>{const proof=eligibleEXCarrier(u,from,k);return proof?[proof]:[];});
}
function eligibleDreamCarrier(u,from,carrier){
 const base=data.records[from],owner=data.records[carrier],grant=exGrantedRecord(u,from);
 if(!grant||!base||base.raw.type!==1||![1,2].includes(base.raw.slot)||base.raw.timing!==0||
    !owner||owner.raw.type!==3||owner.raw.slot!==3||owner.raw.timing!==1||owner.raw.eff_type!==0||owner.raw.target!==0||
    !owner.raw.replace?.length||!forkGraph(u).has(carrier)||!forkGraph(u).has(from))return null;
 if(u.records.some(key=>data.records[key]?.raw.replace?.some(edge=>edge.skill_base===base.id||edge.skill_after===base.id)))return null;
 const unitKey='Unit:'+u.id,unitRecord=data.records[unitKey],setID=unitRecord?.raw.ex_star?.skill_set_id,set='UnitExStarSkillSet:'+setID;
 const tierIDs=data.records[set]?.raw.skills||[],tiers=[];
 if(!setID||!forkGraph(u).has(set))return null;
 for(const [index,id] of tierIDs.entries()){
   const key='UnitExStarSkill:'+id;
   if(!forkGraph(u).has(key))continue;
   if(data.records[key]?.raw.skills?.includes(owner.id))tiers.push(index+1);
 }
 return tiers.length?{record:carrier,set,tiers}:null;
}
function authoredDreamOptions(u,from){
 return u.records.filter(k=>data.records[k]?.raw.slot===3&&data.records[k]?.raw.type===3)
   .flatMap(k=>{const proof=eligibleDreamCarrier(u,from,k);return proof?[proof]:[];});
}
function eligibleMasteryCarrier(u,from,carrier){
 const base=data.records[from],owner=data.records[carrier],unitRecord=data.records['Unit:'+u.id];
 const rank=unitRecord?.raw.mstskl?.length||0;
 if(!rank||carrier!=='Skill:'+unitRecord.raw.mstskl[rank-1]||!base||!owner||!exGrantedRecord(u,from)||
    base.raw.type!==1||![1,2].includes(base.raw.slot)||base.raw.timing!==0||
    owner.raw.type!==3||owner.raw.slot!==7||owner.raw.timing!==1||owner.raw.eff_type!==0||
    !owner.raw.replace?.length||!forkGraph(u).has(carrier)||!forkGraph(u).has(from))return null;
 if(u.records.some(key=>data.records[key]?.raw.replace?.some(edge=>edge.skill_base===base.id||edge.skill_after===base.id)))return null;
 return {record:carrier,rank};
}
function authoredMasteryOptions(u,from){
 const unitRecord=data.records['Unit:'+u.id],id=unitRecord?.raw.mstskl?.at(-1);
 const proof=id&&eligibleMasteryCarrier(u,from,'Skill:'+id);
 return proof?[proof]:[];
}
function authoredEXLinks(u,from,route='EX'){
 return Object.entries(copies).flatMap(([key,c])=>c.unit===u.id?
   (c.attachments||[]).filter(a=>(route==='Dream'?a.authoredDream===true:route==='Mastery'?a.authoredMastery===true:route==='any'?(a.authoredEX===true||a.authoredDream===true||a.authoredMastery===true):a.authoredEX===true)&&
     a.from===from).map(link=>({key,link,source:c.source})):[]);
}

function scanAttachments(u,k,list=copies[k]?.attachments){
 const c=copies[k],r=sourceFor(k),good=[],bad=[],used=new Set();
 if(!Array.isArray(list))return {good,bad};
 for(const a of list){
   const x=a&&copies[a.to],spec=attachmentSpec(u,c?.source,a?.lane);
   const donor=x?.source,choice=a?.lane==='replace'?fieldsKey([a?.from,donor]):donor;
   const dream=a?.authoredDream===true,mastery=a?.authoredMastery===true;
   const authored=a?.authoredEX===true||dream||mastery;
   const reachable=authored&&[a.authoredEX===true,dream,mastery].filter(Boolean).length===1&&
     (mastery?eligibleMasteryCarrier(u,a?.from,c?.source):dream?eligibleDreamCarrier(u,a?.from,c?.source):eligibleEXCarrier(u,a?.from,c?.source));
   const template=authored?reachable&&a.lane==='replace'&&(x?.source===a.from||x?.externalSkillFor?.upgradeBase===a.from&&validForeignAbilityCopy(u,x))&&
     authoredEXLinks(u,a.from,'any').every(entry=>entry.key===k&&entry.link.to===a.to):
     x?.externalFor?x.externalFor.owner===c?.source&&x.externalFor.lane===a?.lane&&(!x.externalFor.ownerIname||x.externalFor.ownerIname===c?.iname)&&validCrossKitCopy(u,x):spec.options.get(choice);
   const n=(validEffectOrder(r,c?.effectOrder)&&Array.isArray(c.effectOrder[a?.lane])?c.effectOrder[a.lane].length:r?.raw[a?.lane]?.length||0)+good.filter(x=>x.lane===a?.lane).length;
   const id=a?.lane==='replace'?a?.from:a?.to;
   const pair=x?.experimental?null:pairedCondition(x&&sourceFor(a.to),draft[entryKey(u.id,a?.to,['$trigger'])]?.after);
   if(!isTestTarget(u,k)||!isTestTarget(u,a?.to)||a.to===k||!template||(!authored&&!x?.experimental&&n>=spec.cap)||used.has(id)||pair?.invalid||
      (pair?.required&&x.conditionPair?.iname!==x.iname)){
     bad.push(a);continue;
   }
   if(a.localCustom){
     const preset=customEffectTemplate(u,r,a.lane,donor);
     if(!preset||x.externalFor||preset.fields.some(f=>{
       const value=draft[entryKey(u.id,a.to,f.path)]?.after??f.before;
       return !validCustomEffectField(f,f.path[0],value);
     })){bad.push(a);continue;}
   }
   used.add(id);good.push(a.lane==='replace'?{lane:a.lane,to:a.to,from:a.from,...(authored?(mastery?{authoredMastery:true}:dream?{authoredDream:true}:{authoredEX:true}):{})}:{lane:a.lane,to:a.to,...(a.localCustom===true?{localCustom:true}:{})});
 }
 return {good,bad};
}
function makeAttachment(u,k,lane,choice,external=false,condition,genericValues,localCustom=false,experimental=null,experimentalName='',linkedHitStatRamp=null,experimentalEdits=[]){
 const c=copies[k];
 if(!isTestTarget(u,k)||c.effectRemoval)return false;
 const pick=external||experimental?{donor:choice}:newAttachmentOptions(u,c.source,lane).get(choice);
 if(!pick)return false;
 let to;
 if(experimental){
   if(!verifiedExperimentalEffect(experimental)||experimental.root!==choice||!['s_buffs','t_buffs'].includes(lane)||
      Object.keys(copies).length>=MAX_TEST_RECORDS)return false;
   const stem=experimentalIdStem(c.source);
   let n=1;while(Object.values(copies).some(x=>x.iname===stem+n)||data.records['Buff:'+stem+n])n++;
   to='copy:'+(Math.max(0,...Object.keys(copies).map(x=>Number(x.slice(5))))+1);
   copies[to]={unit:u.id,source:choice,iname:stem+n,externalFor:{owner:c.source,lane,...(c.externalSkillFor?{ownerIname:c.iname}:{})},
     experimental,experimentalName:experimentalName.trim().slice(0,160)||u.name+' · '+experimental.name,...(linkedHitStatRamp?{linkedHitStatRamp}:{})};
 }else if(external){
   const anchor=crossKitAnchor(u,c.source,lane,choice),r=data.crossKitEffects?.[choice];
   const iname=anchor&&effectCopyName(anchor);
   if(!iname||Object.keys(copies).length>=MAX_TEST_RECORDS)return false;
   to='copy:'+(Math.max(0,...Object.keys(copies).map(x=>Number(x.slice(5))))+1);
   copies[to]={unit:u.id,source:choice,iname,externalFor:{owner:c.source,lane}};
   syncConditionPair(to);
   if(condition!==undefined&&!stage(to,['$trigger'],condition,false))return false;
 }else to=allocateTestCopy(u,pick.donor);
 if(!to)return false;
 const link={lane,to,...(lane==='replace'?{from:pick.from}:{}),...(localCustom?{localCustom:true}:{})};
 const list=[...(c.attachments||[]),link],final=scanAttachments(u,k,list);
 if(final.bad.length)return false;
  c.attachments=final.good;
  normalizeMixedOrder(c,data.records[c.source]);
 if(experimental){
   for(const {path,value} of experimentalEdits)if(!stage(to,path,value,false))return false;
 }else if(genericValues){
   const preset=localCustom?customEffectTemplate(u,data.records[c.source],lane,choice):
     genericEffectPresets(u,data.records[c.source],lane).find(x=>x.key===choice);
   if(external||!preset||!Object.entries(genericValues).every(([name,value])=>
     preset.fields.some(f=>validCustomEffectField(f,name,value))&&stage(to,[name],value,false)))return false;
 }
 return true;
}
function detachTestAttachment(u,k,link){
 const c=copies[k];if(!isTestTarget(u,k)||!scanAttachments(u,k).good.some(x=>x.lane===link.lane&&x.to===link.to))return false;
 c.attachments=c.attachments.filter(x=>x.lane!==link.lane||x.to!==link.to);
  if(!c.attachments.length)delete c.attachments;
  normalizeMixedOrder(c,data.records[c.source]);
const variant=variants[u.id],target=copies[link.to];
 if(target?.unit===u.id&&variant?.key!==link.to&&!Object.values(variant?.kit||{}).includes(link.to)
     &&!Object.values(copies).some(x=>x.attachments?.some(a=>a.to===link.to))
     &&!Object.values(draft).some(d=>d.key!==link.to&&d.after===link.to)){
   for(const [id,d] of Object.entries(draft))if(d.unit===u.id&&d.key===link.to)delete draft[id];
   delete copies[link.to];
 }
 return true;
}
const workbenchDraftCount=()=>Object.keys(draft).length+Object.values(copies).reduce((n,c)=>n+(c.attachments?.length||0)+Number(Boolean(c.effectRemoval))+Object.keys(c.effectOrder||{}).length+Object.keys(c.mixedEffectOrder||{}).length,0);
const workbenchCountLabel=n=>n+(n===1?' proposal':' proposals');
const workbenchReviewTabLabel=()=> 'Review drafts ('+workbenchCountLabel(workbenchDraftCount())+')';
const forkGraphCache=new Map();
function forkGraph(u){
 if(forkGraphCache.has(u.id))return forkGraphCache.get(u.id);
 const start='Unit:'+u.id, graph=new Map(), scope=new Set(u.records);
 function visit(k,optionalSubjob=false,optionalGear=false){
   if(graph.has(k)||!scope.has(k))return;
   const r=data.records[k];if(!r||!copyTables.has(r.table))return;
   const edges=[],paths=new Map();
   graph.set(k,{edges,paths,optionalSubjob,optionalGear});
   const candidates=new Map();
   for(const link of r.links){
     if(!scope.has(link)||!copyTables.has(data.records[link]?.table)||link.startsWith('UnitAbilityBoard:'))continue;
     const id=data.records[link].id;
     (candidates.get(id)||candidates.set(id,[]).get(id)).push(link);
   }
   function walk(x,path=[]){
     if(x&&typeof x==='object'){
       for(const [i,child] of Object.entries(x)){
         if(!path.length&&i==='iname')continue;
         walk(child,[...path,Array.isArray(x)?Number(i):i]);
       }
     }else if(typeof x==='string'&&candidates.has(x)){
       const keys=candidates.get(x);
       const explicit=r.fields.find(f=>f.kind==='reference'&&fieldsKey(f.path)===fieldsKey(path));
       const target=explicit?explicit.target+':'+x:keys.length===1?keys[0]:'';
       if(!target)throw Error('Ambiguous Launcher link: '+k+' '+path.join('.'));
       const isSubjob=r.table==='Unit'&&(path[0]==='jobsets'&&path[1]>0||path[0]==='ccsets'&&path[2]!=='m');
       const node=r.table==='UnitAbilityBoard'&&path[0]==='panels'?r.raw.panels[path[1]]:null;
       const privateSubjob=r.table==='Unit'&&path[0]==='jobsets'&&path.length===2&&path[1]>0&&data.records[target]?.table==='Job';
       const shared=optionalGear||optionalSubjob||isSubjob||Boolean(node&&node.panel_effect_type===1&&[2,3].includes(node.get_job??node.applicable_job));
       const edge={path,target,shared,privateSubjob};edges.push(edge);paths.set(fieldsKey(path),edge);
     }
   }
   walk(r.raw);
   for(const edge of edges){if(!edge.shared)visit(edge.target);else if(edge.privateSubjob)visit(edge.target,true);}
   if(k===start)visit('UnitAbilityBoard:'+u.id);
 }
 visit(start);
 for(const k of scope)if(k.startsWith('Artifact:')&&k!=='Artifact:'+u.tmr&&data.records[k]?.eligibleUnits?.includes(u.id))visit(k,false,true);
 forkGraphCache.set(u.id,graph);return graph;
}
function forkFieldEdge(u,k,f){
 const c=copies[k],v=variants[u.id];
 return c&&(v?.fullFork||v?.copyOnWrite)?forkGraph(u).get(c.source)?.paths.get(fieldsKey(f.path)):null;
}
function allowForkField(u,k,f,value){
 const e=forkFieldEdge(u,k,f);
   if(boundEffectAssignment(u,k,f,value))return true;
   if(copies[value]?.externalSkillFor?.artifact)return gearAbilityAssignment(u,sourceFor(k),f,value);
   const owned=copies[value]?.effectSlotFor;
  if(owned&&(!e||owned.owner!==copies[k]?.source||fieldsKey(owned.path)!==fieldsKey(f.path)||!validReplacementCopy(u,copies[value])))return false;
  if(!e)return true;
 const r=sourceFor(k);
 if(boardAssignmentSlot(r,f))return boardAssignmentCandidate(u,r,f,value);
 if(e.shared)return value===f.before;
 return f.kind!=='reference'||Boolean(copies[value]?.unit===u.id&&forkGraph(u).has(copies[value].source))||
   Boolean(variants[u.id]?.copyOnWrite&&!copies[value]&&data.records[f.target+':'+value]);
}
function forkValue(u,k,f){
 const edit=draft[entryKey(u.id,k,f.path)];
 const edge=forkFieldEdge(u,k,f);
 const v=variants[u.id];
 if(edit&&(boundEffectAssignment(u,k,f,edit.after)||gearAbilityAssignment(u,sourceFor(k),f,edit.after)))return edit.after;
 if((f.hitTakenRamp||f.nativeCounter)&&!edit&&f.legacyPath){
   const prior=draft[entryKey(u.id,k,f.legacyPath)];
   if(prior)return prior.after;
 }
 if(edit&&boardAssignmentCandidate(u,sourceFor(k),f,edit.after)){
   const mapped=v?.kit?.['Skill:'+edit.after];
   return mapped&&isTestTarget(u,mapped)?mapped:edit.after;
 }
 if(edge?.shared)return edge.privateSubjob&&v?.kit[edge.target]&&isTestTarget(u,v.kit[edge.target])?v.kit[edge.target]:f.before;
 if(edit&&(!edge||allowForkField(u,k,f,edit.after)))return edit.after;
 return edge?v.kit[edge.target]||f.before:f.before;
}
function formationLaunchFeedback(message=''){
 let panel=$('#formation-launch-feedback');
 if(!panel){
   panel=el('p','','bad');panel.id='formation-launch-feedback';
   panel.setAttribute('role','alert');panel.setAttribute('aria-atomic','true');
   $('#views').closest('.toolbar').after(panel);
 }
 panel.hidden=!message;panel.textContent=message;
}
let inlineFormation=null,formationControllerLoad;
const inlineFormationStates=new Map();
const formationStamp=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).join('.');
function leaveInlineFormation(){
 if(!inlineFormation)return;
 inlineFormation.request?.abort();inlineFormation.dispose?.();inlineFormation=null;
}
function openFormationFromWorkbench(){
 formationLaunchFeedback();if(!unit||view==='existing-test')return;
 view='formation';paint();
}
async function mountInlineFormation(panel,u){
 if(inlineFormation?.unit===u&&inlineFormation.panel===panel)return;
 leaveInlineFormation();
 const instance={unit:u,panel,dispose:null,request:null};
 inlineFormation=instance;
 const heading=el('h2','Formation View');heading.tabIndex=-1;
 const controls=el('div',undefined,'bar'),notice=el('p','Loading Formation...','sub'),host=el('div');
 notice.setAttribute('role','status');host.dataset.workbenchFormationMount='';
 const shadow=host.attachShadow({mode:'open'});
 panel.replaceChildren(heading,controls,notice,host);heading.focus({preventScroll:true});
 const hasTest=Boolean(variants[u.id]),saved=localStorage.getItem(storeKey),prior=inlineFormationStates.get(u.id);
 const state=prior?.saved===saved?prior:{saved,original:!hasTest,search:prior?.search||null,local:new Map(),session:new Map()};
 inlineFormationStates.set(u.id,state);
 const bindStore=(map,key,boardKey)=>{
   const persistent=k=>k==='visions-workshop:formation-templates:v1'?key:
     k==='visions-workshop:esper-board-plans:v1'?boardKey:null;
   return {
     getItem:k=>persistent(k)?localStorage.getItem(persistent(k)):map.get(k)??null,
     setItem:(k,v)=>persistent(k)?localStorage.setItem(persistent(k),String(v)):map.set(k,String(v)),
     removeItem:k=>persistent(k)?localStorage.removeItem(persistent(k)):map.delete(k)
   };
 };
 const store=next=>{if(['/party-formation','/unit-builder'].includes(next.pathname))state.search=next.search;};
 store.local=bindStore(state.local,'workbench:private-formation-names:v1:'+data.revision+':'+u.id,
   storeKey+':private-esper-boards:v1');
 store.session=bindStore(state.session);
 let snapshot,originalSnapshot,calculatorSnapshot,projectionBlock='';
 const live=()=>inlineFormation===instance&&view==='formation'&&unit===u;
 const stable=()=>live()&&localStorage.getItem(storeKey)===saved;
 const send=async(search,{surface,signal}={})=>{
   if(!stable())throw Error('The saved draft changed. Reopen Formation to load the current draft.');
   if(calculator&&!state.original&&!calculatorSnapshot)calculatorSnapshot=await buildPrivateFormationSnapshot(u);
   const active=state.original?originalSnapshot:calculator?calculatorSnapshot:snapshot;
   const headers={'Content-Type':'application/json'};
   if(active.kitEditorGraph)headers['X-Workbench-Record-Graph']='1';
   const response=await fetch('/unit-builder/import',{method:'POST',headers,
     body:JSON.stringify({privateFormation:{...active,original:state.original,search,surface}}),signal});
   const result=await response.json();
   if(!response.ok)throw Error(result.error||'Formation could not load.');
   return surface?result:new Response(result.body,{status:result.status,headers:{'Content-Type':result.type}});
 };
 let calculator=false;
 const terminal=()=>{
   if(calculator)return;
   if(!stable()){notice.hidden=false;notice.textContent='The draft changed. Reopen Formation before using Calculator.';return;}
   const form=shadow.querySelector('[data-party-form]');
   const next=form?.workshopBuildUrl?.();
   if(next)state.search=next.search;
   calculator=true;void request();
 };
 const back=()=>{calculator=false;void request();};
 // Workbench CSP permits same-origin fetch and inline styles, but blocks link stylesheets.
 const stylesheet=async(path,signal)=>{
   const response=await fetch(path,{signal,mode:'same-origin'});
   if(!response.ok||!/^text\/css\b/i.test(response.headers.get('content-type')||''))throw Error('Formation styles unavailable.');
   const css=await response.text();
   if(!css.trim())throw Error('Formation stylesheet is empty.');
   return el('style',css.replace(/:root\b/g,':host').replace(/\bbody\.workshop-shell\b/g,'.workshop-shell'));
 };
 const request=async()=>{
   instance.request?.abort();const current=new AbortController();instance.request=current;
   notice.hidden=false;notice.textContent='Loading '+(state.original?'Original':'TEST')+(calculator?' Calculator...':' Formation...');controls.replaceChildren();
   const address=new URL('/party-formation',location.origin);
   address.search=state.search||'?'+new URLSearchParams({unit:u.id,...(state.original?originalSnapshot:snapshot).gear});
   try{
     const result=await send(address.search,{surface:calculator?'workbench-calculator':'workbench-component',signal:AbortSignal.any([current.signal,AbortSignal.timeout(17000)])});
     if(!live()||instance.request!==current)return;
     if(result.kind!==(calculator?'workbench-calculator':'workbench-formation')||typeof result.html!=='string')throw Error('Expected the shared Formation view.');
     const signal=AbortSignal.any([current.signal,AbortSignal.timeout(15000)]);
     const sheets=instance.sheets||await Promise.all(['/archive.inline-reference-v1.css?ux=space107&r=6.30','/workshop-unified.v8.css?ux=3'].map(path=>stylesheet(path,signal)));
     if(!live()||instance.request!==current)return;
     instance.sheets=sheets;
     instance.dispose?.();instance.dispose=null;
     const frame=el('div',undefined,'workshop-shell workshop-unified workshop-client workshop-formation-shell'),content=el('main');
     if(calculator)frame.classList.remove('workshop-formation-shell');
     content.id='workshop-content';content.innerHTML=result.html;frame.append(content);
     if(!calculator&&!state.original)appendFormationKitGraph(frame,snapshot.kitEditorGraph);
     const report=el('details'),summary=el('summary','Formation inputs');
     report.append(summary);
     const showInputs=inputs=>{
       report.replaceChildren(summary);
       for(const actor of inputs.attackers||[]){
         report.append(el('div','Slot '+actor.slot+' | '+actor.name+' | '+actor.stats.hp+' HP'));
         for(const move of actor.testCosts||[])report.append(el('div',move.name+' '+[move.ap!=null?move.ap+' AP':'',move.tp!=null?move.tp+' TP':''].filter(Boolean).join(' ')+(actor.moves.some(m=>m.id===move.id)?'':' (cost only)')));
       }
     };
     if(calculator){
       showInputs(result.inputs);
       for(const action of content.querySelectorAll('[data-calculator-share],[data-copy-damage-scenario],[data-damage-copy-equipped]'))action.disabled=true;
     }
     const style=el('style',':host{display:block;min-width:0;--bg:#11101a;--panel:#1b1928;--border:#353149;--ink:#f4efff;--muted:#bab1cd;--lav:#ccb5ff;color:var(--ink);color-scheme:dark} #workshop-content{width:100%;min-width:0;margin:0;padding:0} .workshop-shell.workshop-unified{display:block;margin:0;padding:0;min-width:0} [hidden]{display:none!important} [data-party-style],[data-formation-lab-pin],[data-party-copy],[data-party-export],[data-party-import]{display:none!important}');
     if(calculator)style.textContent+='@media(max-width:600px){.damage-calc .damage-healing-inputs>.damage-control{display:grid;grid-template-columns:minmax(0,1fr)}.damage-calc select[name=healRecipient]{width:100%;max-width:none}}';
     shadow.replaceChildren(...sheets,style,frame);
     const transport=(input,options)=>{
       const url=new URL(input.url||input,address);
       if(url.origin!==location.origin)throw Error('Only local Workshop data is available here.');
       if(['/party-formation','/unit-builder'].includes(url.pathname)){
         if(!url.searchParams.has('view')||['party-export','lab-pin','matchup-opponent-roster'].includes(url.searchParams.get('view')))throw Error('Only private Formation view data is available here.');
         if(calculator&&url.searchParams.get('view')==='damage-inputs'){

           if(result.query===url.searchParams.toString()&&stable()){
             showInputs(result.inputs);
             return Response.json(result.inputs);
           }
           return send(url.search,{signal:options.signal}).then(async response=>{
             if(response.ok&&!options.signal.aborted)showInputs(await response.clone().json());
             return response;
           });
         }
         return send(url.search,{signal:options.signal});
       }
       return fetch(input,options);
     };
     const navigate=next=>{if(calculator)return back();state.search=next.search;void request();},events=new AbortController();
     instance.dispose=()=>events.abort();
     content.addEventListener('click',event=>{
       const link=event.target.closest?.('a[href]');if(!link||event.defaultPrevented)return;
       if(calculator&&link.getAttribute('href').startsWith('#')){
         event.preventDefault();shadow.getElementById(link.hash.slice(1))?.scrollIntoView();return;
       }
       const url=new URL(link.href);if(url.origin!==location.origin)return;
       if(url.pathname==='/damage-calculator'){event.preventDefault();terminal();}
       else if(['/party-formation','/unit-builder'].includes(url.pathname)){event.preventDefault();navigate(url);}
       else if(url.pathname==='/matchup-lab'||url.pathname.startsWith('/wbel/formation'))event.preventDefault();
     },{signal:events.signal});
     content.querySelector('[data-private-formation-export]')?.addEventListener('click',async event=>{
       const action=event.currentTarget,feedback=content.querySelector('[data-formation-feedback]');action.disabled=true;
       try{
         const url=content.querySelector('[data-party-form]').workshopBuildUrl();url.searchParams.set('view','private-party-export');
         const response=await send(url.search,{signal:events.signal});if(!response.ok)throw Error('Could not export this loadout.');
         const ref=URL.createObjectURL(await response.blob()),link=el('a');link.href=ref;link.download='workshop-private-formation-loadout.json';content.append(link);link.click();link.remove();
         setTimeout(()=>URL.revokeObjectURL(ref),1000);if(feedback)feedback.textContent='Local loadout JSON downloaded.';
       }catch(e){if(feedback)feedback.textContent=e.message;}
       finally{action.disabled=false;}
     },{signal:events.signal});
     let scopedStore=store;
     if(calculator){
       // One forecast per Original/TEST lane, scoped to the exact loadout and saved draft.
       const key=state.original?'original':'test',query=new URLSearchParams(address.search);
       query.sort();
       const search=query.toString(),forecasts=state.forecasts??=new Map();
       let memory=forecasts.get(key);
       if(memory?.search!==search){
         memory={search,local:new Map(),session:new Map()};
         forecasts.set(key,memory);
       }
       scopedStore=Object.assign(()=>{},{local:bindStore(memory.local),session:bindStore(memory.session)});
       scopedStore.local.setItem('visions-workshop:last-party:v1',address.search);
     }
     const mountURL=calculator?new URL(root+'/builder',location.origin):address;
     const destroy=window.mountWorkbenchFormation(shadow,content,mountURL,{transport,navigate,store:scopedStore,terminal,calculator});
     heading.textContent=calculator?'Calculator':'Formation View';
     heading.focus({preventScroll:true});
     instance.dispose=()=>{events.abort();destroy();};
     notice.hidden=!state.original||!projectionBlock;
     if(!notice.hidden)notice.textContent='Original shown. TEST preview unavailable: '+projectionBlock;
     controls.append(el('span',state.original?'Original Launcher':'Private TEST | Sharing off','tag'));
     if(hasTest)controls.append(button(state.original?'Show TEST':'Show Original',async()=>{
       const next=content.querySelector('[data-party-form]')?.workshopBuildUrl?.();if(next)state.search=next.search;
       if(state.original&&!snapshot){
         try{snapshot=await buildKitEditorFormationSnapshot(u);projectionBlock='';}
         catch(e){projectionBlock=e.message||'This TEST draft cannot be previewed.';notice.hidden=false;notice.textContent='Original shown. TEST preview unavailable: '+projectionBlock;return;}
       }
       if(!live())return;
       state.original=!state.original;void request();
     }));
     if(calculator)controls.append(button('Back to Party Formation',back),report);
     else controls.append(button(state.original?'Open Original Calculator':'Open TEST Calculator',terminal));
     if(!state.original&&snapshot?.comparison.length){
       const evidence=el('details');evidence.append(el('summary','Original to TEST changes'));
       for(const [name,field,before,after] of snapshot.comparison){
         const label={mnd:'SPR',asl:'Slash Res',ama:'Magic Res',eff_l:'Area radius'}[field.split('.').at(-1)]||field;
         evidence.append(el('p',name+' | '+label+' | '+before+' to '+after));
       }
       controls.append(evidence);
     }
   }catch(e){
     if(!live()||instance.request!==current||e.name==='AbortError')return;
     instance.dispose?.();instance.dispose=null;shadow.replaceChildren();
     if(!calculator&&!state.original&&snapshot?.kitEditorGraph){const exact=el('div');appendFormationKitGraph(exact,snapshot.kitEditorGraph);shadow.append(exact);}
     notice.textContent=(calculator?'Calculator preview unavailable: ':'Formation estimates unavailable: ')+(e.message||'Preview could not load.');
     controls.append(button(calculator?'Retry Calculator':'Retry Formation',()=>void request()));
     if(calculator)controls.append(button('Back to Party Formation',back));
     if(hasTest&&!calculator)controls.append(button('Open separate private preview',()=>void openPrivateFormation(u)));
   }
 };
 try{
   originalSnapshot={revision:data.revision,unitId:u.id,actions:[],stats:[],gear:{},comparison:[],stamp:await formationStamp(saved)};
   snapshot=originalSnapshot;
   if(hasTest){
     try{snapshot=await buildKitEditorFormationSnapshot(u);}
     catch(e){if(!state.original)throw e;snapshot=null;projectionBlock=e.message||'This TEST draft cannot be previewed.';}
   }
   if(!window.mountWorkbenchFormation){
     formationControllerLoad??=new Promise((resolve,reject)=>{
       const script=el('script');script.src='/workbench-formation-component.v1.js';
       script.onload=resolve;script.onerror=()=>reject(Error('Formation controls could not load.'));document.head.append(script);
     }).catch(error=>{formationControllerLoad=null;throw error;});
     await formationControllerLoad;
   }
   if(live())await request();
 }catch(e){if(live()){notice.textContent=e.message;controls.append(button('Retry Formation',()=>{leaveInlineFormation();void mountInlineFormation(panel,u);}));}}
}

const testUnitDisplayName=name=>String(name||'').trim().replace(/(?:\s*\(TEST\))+$/i,'').trimEnd()+' (TEST)';
function effectiveSkillText(u,key,r,suffix){
 const f=r.fields.find(x=>x.kind==='text'&&x.table==='Skill'+suffix);
 return f&&copies[key]?.unit===u.id?displayEnglish(forkValue(u,key,f)):suffix==='Name'?r.name:exactRecordText(r,suffix)||'';
}
// A single duration in a native compound title can cover several payloads.
// Only split it when the original operation order and duration are unambiguous.
function linkedSkillTitle(source,skill,material){
 const native=data.linkedSkillTitles?.[source];
 if(!native)return '';
 const {name,parts}=native;
 const match=/^(.+?) for (\d+) turns?(\b.*)$/i.exec(name);
 if(!match||!parts.length||!skill)return name;
 const payload=[...(skill.s_buffs||[]),...(skill.t_buffs||[])].map(id=>material?.['Buff:'+id]||data.records['Buff:'+id]?.raw);
 if(parts.length!==payload.length||parts.some(([type,calc,turn],i)=>{
   const row=payload[i];
   return !row||row.type1!==type||row.calc1!==calc||row.type2||turn!==Number(match[2])||!Number.isSafeInteger(row.turn);
 }))return name;
 const duration=n=>' for '+n+(n===1?' turn':' turns');
 const values=payload.map(row=>row.turn);
 if(values.every(v=>v===Number(match[2])))return name;
 if(values.every(v=>v===values[0]))return match[1]+duration(values[0])+match[3];
 const clauses=match[1].split(' & ');
 return clauses.length===values.length?clauses.map((clause,i)=>clause+duration(values[i])).join(' & ')+match[3]:name;
}
// Run the export carrier selection on a disposable view. The native learned
// IDs and the saved board are never rewritten to produce a description.
const masterySnapshots=new WeakMap();
function projectedMastery(u,record,material,action){
 if(!material||!u||record?.raw.slot!==7)return action;
 let view=masterySnapshots.get(material);
 if(!view){
   view=new Map();
   const snapshot=structuredClone(material),origins=new Map();
   for(const [key,c] of Object.entries(copies)){
     if(c.unit!==u.id)continue;
     const record=sourceFor(key);
     if(record&&snapshot[record.table+':'+c.iname])origins.set(record.table+':'+c.iname,record.id);
   }
   for(const item of projectDirectSkillUpgrades(u,snapshot,origins)){
     const address='Skill:'+item.carrier;
     if(item.route==='Mastery')view.set(origins.get(address),snapshot[address]);
   }
   masterySnapshots.set(material,view);
 }
 return view.get(record.id)||action;
}
function effectiveSkillPresentation(u,key,r,action,material,{onUnresolved}={}){
 if(copies[key]?.externalSkillFor?.upgradeBase)r=sourceFor(key);
 const wording=exactRecordText(r,'Expr')||'',name=effectiveSkillText(u,key,r,'Name');
 const authored=effectiveSkillText(u,key,r,'Expr');
 action=projectedMastery(u,r,material,action);
 let automatic=workbenchAbilityDescription(action,id=>workbenchDescriptionBuff(id,material,action),{baseline:r.raw,wording,onUnresolved,material,owner:u});
 if(action.atk_type===3&&r.raw.atk_type!==3)automatic+=(automatic?' ':'')+'Hybrid (physical and magical) attack mode.';
 const field=nativeAdditionalField(r),cfg=field&&key?nativeAdditionalConfig(r,forkValue(u,key,field)):null;
 if(cfg&&!cfg.clear&&forkValue(u,key,field)!==field.before)automatic+=(automatic?' ': '')+'Additional action: '+cfg.proof.name+' (after dealing HP damage).';
 // Mechanical TEST edits always use the live native-effect renderer, including
 // linked Buff changes and copied upgrade carriers. Previously authored prose
 // remains in the draft and is displayed separately; text-only edits keep
 // their explicit custom description. A stale custom description must never
 // mask a newly edited ability's generated wording in the exported localization.
 const shape=row=>row&&Object.fromEntries(Object.entries(row).filter(([k])=>k!=='iname'));
 const changed=conditionValueKey(shape(action))!==conditionValueKey(shape(r.raw))||
    ['s_buffs','t_buffs','ct_buffs','cs_buffs'].some(lane=>(action[lane]||[]).some((id,at)=>{
      const original=r.raw[lane]?.[at];
      return conditionValueKey(shape(workbenchDescriptionBuff(id,material,action)))!==conditionValueKey(shape(workbenchDescriptionBuff(original,null,r.raw)));
    }));
 return {name,wording:changed?automatic:(authored!==displayEnglish(wording)?authored:automatic),automatic,mechanicallyEdited:changed,authored};
}
function effectiveTestUnitName(u){
 const source=data.records['Unit:'+u.id],f=source?.fields.find(f=>f.table==='UnitName'&&f.kind==='text');
 const key=variants[u.id]?.key,value=f&&key?kitVal(key,f):null;
 return testUnitDisplayName((typeof value==='string'&&value.trim()?value:null)||u.name);
}

function newGearGrantSnapshot(u,rows){
 const entry=Object.entries(copies).find(([,c])=>c.unit===u.id&&c.externalSkillFor?.artifact===u.tmr);
 if(!entry)return null;
 const [key,c]=entry,v=variants[u.id],artifact=copies[v?.kit['Artifact:'+u.tmr]],raw=rows['Skill:'+c.iname],item=rows['Artifact:'+artifact?.iname],r=sourceFor(key);
 if(!item||!raw||!validGearAbilityCopy(u,c))throw Error('The saved private item grant is incomplete.');
 const {name,wording}=effectiveSkillPresentation(u,key,r,raw,rows);
 return {artifact:u.tmr,original:c.externalSkillFor.grant,source:c.source,raw,item,name,wording};
}

async function buildKitEditorFormationSnapshot(u){
 const rows=materializeFullFork(u),v=variants[u.id];
 if(!rows||!v||!copies[v.key])throw Error('The saved TEST record graph is incomplete. Reopen the edit pack to recover its missing records.');
 const source='Unit:'+u.id,unitKey='Unit:'+copies[v.key].iname;
 const byName=new Map(Object.entries(copies).filter(([,c])=>c.unit===u.id).map(([k,c])=>[c.source.split(':')[0]+':'+c.iname,k]));
 const active=unitDossierSourceRows(u,rows,byName,true).map(x=>{
   const key=x.assignedCopy||v.kit[x.key],copy=copies[key],next=copy&&rows['Skill:'+copy.iname]||x.r.raw;
   const {name,wording}=effectiveSkillPresentation(u,key,x.r,next,rows);
   const baseBoard=data.records['UnitAbilityBoard:'+u.id]?.raw?.panels||[];
   const testBoard=rows['UnitAbilityBoard:'+copies[v.key].iname]?.panels||[];
   const panel=copy&&testBoard.find(p=>p.panel_effect_type===1&&p.value===copy.iname&&
     (!copy.externalSkillFor?.panel||copy.externalSkillFor.panel===p.panel_id));
   const before=panel&&baseBoard.find(p=>p.panel_id===panel.panel_id);
   const assignment=before&&before.value!==panel.value&&(copy.externalSkillFor?.panel||copy.source!=='Skill:'+before.value)?{panel:panel.panel_id,before:before.value,external:Boolean(copy.externalSkillFor?.panel)}:null;
   return {source:x.key,original:x.id,id:next.iname,versions:x.versions||[],name,wording,
     raw:next,edited:Boolean(copy),role:x.tab,...(assignment?{assignment}:{})};
 });
 const changes=Object.values(draft).filter(d=>d.unit===u.id).map(d=>{
   const row=sourceFor(d.key);
   const field=row?.fields.find(f=>fieldsKey(f.path)===fieldsKey(d.path));
   const format=v=>typeof v==='string'&&v.startsWith('copy:')?recordPresentation(sourceFor(v),u).name:v;
   return [row?.name||'Record',field?.name||d.path.join('.'),format(d.before),format(d.after),copies[d.key]?.source||source];
 });
 const names=Object.fromEntries(Object.entries(rows).filter(([key])=>key.startsWith('Buff:')).map(([key,raw])=>{
   const copy=byName.get(key);return [raw.iname,copy?sourceFor(copy)?.name||nativeBuffLabel(raw.iname,rows):nativeBuffLabel(raw.iname,rows)];
 }));
 for(const entry of active.filter(r=>r.edited)){
   const base=data.records[entry.source]?.raw,after=entry.raw;
   if(!base)continue;
   for(const [lane,label] of [['s_buffs','Self effects'],['t_buffs','Target effects']]){
     const before=base[lane]||[],next=after[lane]||[];
     if(conditionValueKey(before)!==conditionValueKey(next))changes.push([entry.name,label,
       before.map(id=>nativeBuffLabel(id)).join('; ')||'None',
       next.map(id=>nativeBuffLabel(id,rows)||names[id]).join('; ')||'None',entry.source]);
   }
   for(const k of nativeTargetingKeys){
     if(base[k]===after[k])continue;
     const meaning=(raw,k)=>targetMeaning({...data.records[entry.source],raw},k,raw[k])??
       (raw[k]==null?'Not recorded':String(raw[k]));
     changes.push([entry.name,targetingLabels[k]||k,meaning(base,k),meaning(after,k),entry.source]);
   }
   if(base.barrier&&!after.barrier)changes.push([entry.name,'Barrier','Original barrier','Removed',entry.source]);
 }
 const progress=[
   ...(rows[unitKey]?.mstskl||[]).map((id,i)=>({role:'Master Ability '+(i+1),id})),
   ...((rows['UnitExStarSkillSet:'+rows[unitKey]?.ex_star?.skill_set_id]||
    data.records['UnitExStarSkillSet:'+rows[unitKey]?.ex_star?.skill_set_id]?.raw)?.skills||[]).flatMap((id,i)=>{
     const stage=rows['UnitExStarSkill:'+id]||data.records['UnitExStarSkill:'+id]?.raw;
     return (stage?.skills||[]).map(skill=>({role:'Dream tier '+(i+1),id:skill}));
   })
 ].map(entry=>{
   const key='Skill:'+entry.id,copy=byName.get(key),r=sourceFor(copy||key);
   if(!r)return entry;const raw=rows[key]||r.raw,wording=exactRecordText(r,'Expr')||'';
   const shown=effectiveSkillPresentation(u,copy,r,raw,rows);
   return {...entry,name:shown.name,raw,wording:shown.wording};
 });
 const nativeAdditionalActions=[];
 for(const [key,copy] of Object.entries(copies)){
   if(copy.unit!==u.id)continue;const r=sourceFor(key),f=nativeAdditionalField(r);if(!f)continue;
   const value=forkValue(u,key,f);if(value===f.before)continue;
   const own=nativeAdditionalRows(copy,r,value);if(!own)continue;
   if(rows['Skill:'+own.child]&&rows['SkillExc:'+own.extension]){
     names[own.child]=own.cfg.proof.name;
     nativeAdditionalActions.push({parent:copy.iname,child:own.child,extension:own.extension,template:own.cfg.template});
   }
 }
 const sourceBoard=data.records['UnitAbilityBoard:'+u.id]?.raw?.panels||[];
 const testBoard=rows['UnitAbilityBoard:'+copies[v.key].iname]?.panels||sourceBoard;
 const boardAssignments=sourceBoard.flatMap(p=>{
   const after=testBoard.find(x=>x.panel_id===p.panel_id);
   if(p.panel_effect_type!==1||!after||p.value===after.value||!data.records['Skill:'+after.value])return [];
   // Shared unchanged native ability assigned to a private board. The
   // record itself is not copied until the user actually edits its fields.
   return [{panel:p.panel_id,before:p.value,after:after.value}];
 });
 const gear={};
 const item=data.records['Artifact:'+u.tmr];
 if(item&&v.kit['Artifact:'+u.tmr]&&data.formationEquipment?.[u.tmr]?.eligible?.[u.id])gear.gear3=u.tmr;
 return {revision:data.revision,unitId:u.id,actions:[],stats:[],gear,comparison:changes,
   storageRevision:draftStorageRevision(),stamp:await formationStamp(localStorage.getItem(storeKey)),
   kitEditorGraph:{unitKey,unitName:effectiveTestUnitName(u),rows,names,active,progress,boardAssignments,nativeAdditionalActions,itemGrant:newGearGrantSnapshot(u,rows),
     ordinaryGear:Object.entries(v.kit).flatMap(([source,key])=>{
       const record=data.records[source],copy=copies[key];
       if(record?.table!=='Artifact'||!record.eligibleUnits?.includes(u.id)||!copy)return [];
       const field=record.fields.find(f=>f.path[0]===gearTriggerPath),value=field&&forkValue(u,key,field);
       return [{source:record.id,copy:copy.iname,...(value&&value!=='null'?{trigger:value}:{})}];
     }),
     itemCondition:(()=>{
       const src=data.records['Artifact:'+u.tmr],key=v.kit['Artifact:'+u.tmr],field=src?.fields.find(f=>f.path[0]===privateEquipConditionPath);
       if(!key||!field)return null;const config=forkValue(u,key,field);
       return config===field.before?null:{artifact:u.tmr,config};
     })(),itemPassive:(()=>{
       const src=data.records['Artifact:'+u.tmr],key=v.kit['Artifact:'+u.tmr],field=src?.fields.find(f=>f.path[0]===privateBestowedPath);
       if(!key||!field)return null;const config=forkValue(u,key,field);
       return config===field.before?null:{artifact:u.tmr,config};
     })()}};
}

function appendFormationKitGraph(host,graph){
 if(!graph)return;
 const panel=el('section',undefined,'kit-panel formation-kit-editor-graph');
 panel.setAttribute('aria-label','Effective TEST kit from Workbench');
 panel.append(el('h3','Effective TEST kit'),el('p','From the saved Kit Editor records. This view does not infer unverified battle behavior.','sub'));
 for(const record of [...graph.active.filter(r=>r.edited),...graph.progress,...(graph.itemGrant?[{...graph.itemGrant,role:'Equipment grant'}]:[])]){
   const block=el('details'),title=el('summary',record.name||record.role||record.id);
   if(record.role&&record.name)title.append(el('small',' · '+record.role,'sub'));
   block.append(title);
   if(record.wording)block.append(el('p',record.wording,'record-description'));
   const raw=record.raw;
   if(raw){
     for(const [lane,label] of [['s_buffs','Caster'],['t_buffs','Ability targets']]){
       const list=raw[lane]||[];
       if(!list.length)continue;
       block.append(el('h5',label));
       const ul=el('ul');
       for(const id of list){
         const effect=graph.rows['Buff:'+id]||data.records['Buff:'+id]?.raw;
         const facts=effect&&effectLanes({raw:effect}).map(n=>effectLaneDisplay(effect,n,{material:graph.rows})).filter(Boolean);
         const li=el('li',(graph.names[id]||nativeBuffLabel(id,graph.rows)||'Linked effect')+
           (facts?.length?' · '+facts.join(' / '):''));
         const follow=(parent,buff,seen)=>{
           if(!buff||seen.size>=32||seen.has(buff.iname))return;
           seen.add(buff.iname);
           for(const n of effectLanes({raw:buff})){
             const child=graph.rows['Skill:'+buff['id'+n]];
             if(!child)continue;
             for(const side of ['s_buffs','t_buffs'])for(const childId of child[side]||[]){
               const payload=graph.rows['Buff:'+childId];if(!payload||seen.has(childId))continue;
               const label=effectLanes({raw:payload}).map(i=>effectLaneDisplay(payload,i,{material:graph.rows})).filter(Boolean).join(' / ')||nativeBuffLabel(childId,graph.rows);
               const sub=el('li',label),list=el('ul');list.append(sub);parent.append(list);follow(sub,payload,seen);
             }
           }
         };
         follow(li,effect,new Set());
         const condition=workbenchLinkedCondition(raw,id,graph.rows);if(condition)li.append(el('span',' · '+condition.text,'sub'));
         for(const strength of raw.strength||[]){
           if(![50,51,57].includes(strength.type)||strength.formula!==0||strength.dst!==10||strength.calc!==0)continue;
           const extension=graph.rows['SkillExc:'+strength.exc];
           if(extension?.targetBuff?.some(x=>x.iname===id)){
             const trigger=linkedStatTrigger(strength.type);
             li.append(el('span',' · '+trigger.label+': up to '+strength.val1+' '+trigger.noun+', max native increase '+strength.rate1,'sub'));
           }
         }
         ul.append(li);
       }
       block.append(ul);
     }
     const evidence=el('details');evidence.append(el('summary','Exact saved record'),el('pre',JSON.stringify(raw,null,2)));block.append(evidence);
   }
   panel.append(block);
 }
 host.prepend(panel);
}
async function buildPrivateFormationSnapshot(u){

  const saved=localStorage.getItem(storeKey),v=variants[u.id];
  const stored=saved&&JSON.parse(saved);
  const sameState=stored&&canonicalProject({draft:stored.draft,copies:stored.copies,variants:stored.variants,formation:stored.formation||[null,null,null],sourceHeld:stored.sourceHeld||[]})===
    canonicalProject({draft,copies,variants,formation,sourceHeld});
  if(!sameState||!v?.copyOnWrite||v.level!==140||fullForkStats(u)?.missing.length)
    throw Error('Save and reload a complete level 140 TEST draft first.');
  const rows=materializeFullFork(u);
  if(!rows)throw Error('Refresh the Launcher links before opening Formation.');
  const changes=Object.values(draft).filter(d=>d.unit===u.id);
  const boardCopy=v.kit['UnitAbilityBoard:'+u.id];
  const nativeAssignment=changes.some(d=>d.key===boardCopy&&d.path[0]==='panels'&&d.path[2]==='value'&&
    (copies[d.after]?.source?.startsWith('Skill:')&&copies[d.after].source!=='Skill:'+d.before||
      typeof d.after==='string'&&d.after!==d.before&&Boolean(data.records['Skill:'+d.after])));
  // An independently assigned ability is a private board graph change, not
  // a scalar edit to the old recipient action. Use the same exact graph for
  // Formation and Calculator instead of attempting a donor-matched diff.
  if(nativeAssignment||changes.some(d=>[privateEquipConditionPath,privateBestowedPath,nativeAdditionalPath].includes(d.path[0])||d.path[0]===specialScalingPath&&JSON.parse(d.after).atk_base===102))return buildKitEditorFormationSnapshot(u);
  const actions=[],used=new Set(),stats=[],comparison=[];
  if(sourceHeld.length)throw Error('Resolve held source edits before preview.');
  const slot=formation.find(x=>x?.test&&x.id===u.id);
  const gear={...slot?.gear,...(slot?.tmr?{gear3:slot.tmr}:{})};
  const itemGrant=newGearGrantSnapshot(u,rows);
  if(itemGrant)gear.gear3=u.tmr;
  for(const d of changes){
   const source=copies[d.key]?.source,r=data.records[source];
   if(!r)throw Error('Missing draft source.');
   const [field,tier,stat]=d.path;
   if(itemGrant&&(copies[d.key]?.externalSkillFor?.artifact===u.tmr||
      r.table==='Artifact'&&copies[d.after]?.externalSkillFor?.artifact===u.tmr&&gearAbilityAssignment(u,r,r.fields.find(f=>fieldsKey(f.path)===fieldsKey(d.path)),d.after)))used.add(d);
   if(field==='status'&&tier===r.raw.status.length-1&&d.path.length===3&&
      (source==='Unit:'+u.id||source==='Artifact:'+u.tmr)){
    stats.push({source,tier,stat,before:d.before,after:d.after});
    if(r.table==='Artifact')gear.gear3=u.tmr;
    used.add(d);
   }
   const title=r.table==='Buff'?effectLanes(r).map(n=>effectLaneName(r,n)).filter(Boolean).join(' / '):r.name;
   if(field===damageElementPath)comparison.push([title||source,'Damage element',elementChoiceLabel(d.before),elementChoiceLabel(d.after),source]);
   else if(field==='atk_det')comparison.push([title||source,'Damage type',dossierDamageTypes[d.before],dossierDamageTypes[d.after],source]);
   else if(![castAnchorPath,protectiveCastPath,targetingTemplatePath,rawTargetingPath].includes(field))
     comparison.push([title||r.name||source,d.path.join('.'),d.before,d.after,source]);
  }
  const copyByName=new Map(Object.entries(copies).filter(([,copy])=>copy.unit===u.id).map(([key,copy])=>[copy.iname,[key,copy]]));
  const boardKey='UnitAbilityBoard:'+u.id,board=data.records[boardKey]?.raw;
  const authored=new Map(),testBoard=rows['UnitAbilityBoard:'+copies[v.key]?.iname];
  const tests=new Set((testBoard?.panels||[]).map(x=>x.panel_id));
  const testUnit=rows['Unit:'+copies[v.key]?.iname],testDream=rows['UnitExStarSkillSet:'+testUnit?.ex_star?.skill_set_id];
  for(const {source,unit:owner,attachments} of Object.values(copies)){
    if(owner!==u.id)continue;
    for(const edge of attachments||[]){
      if(!edge.authoredEX&&!edge.authoredDream&&!edge.authoredMastery)continue;
      const tier=testDream?.skills?.length||0,rank=testUnit?.mstskl?.length||0,
        route=edge.authoredMastery?'Mastery':edge.authoredDream?'Dream':'EX';
      const proof=route==='Mastery'?eligibleMasteryCarrier(u,edge.from,source):route==='Dream'?eligibleDreamCarrier(u,edge.from,source):eligibleEXCarrier(u,edge.from,source);
      const active=route==='Mastery'?resolvedAuthoredMastery(u,edge.from,rows,rank):
        route==='Dream'?resolvedAuthoredDream(u,edge.from,rows,tier):resolvedAuthoredEX(u,edge.from,rows,tests);
      if(!proof||active!==edge.to||authored.has(edge.from))
        throw Error('The authored upgrade has no unique reachable result at the current TEST progression.');
      authored.set(edge.from,{key:edge.from,id:edge.to,upgrade:{route,carrier:source,...(route==='Mastery'?{rank}:route==='Dream'?{tier}:{panel:proof.i})}});
    }
  }
  const committed=[...Object.entries(v.kit).filter(([k])=>!authored.has(k)).map(([key,id])=>({key,id})),...authored.values()];
  for(const d of changes){
   const [name,index,field]=d.path,copy=copies[d.after];
   if(d.key!==v.kit[boardKey]||name!=='panels'||field!=='value'||!Number.isInteger(index)||
      !copy?.externalSkillFor||board?.panels[index]?.panel_id!==copy.externalSkillFor.panel||
      board.panels[index].value!==d.before||copy.source!=='Skill:'+d.before)continue;
   committed.push({key:copy.source,id:d.after,panel:index,binding:d});
  }
  for(const {key,id,panel,binding,upgrade} of committed){
   const c=copies[id],r=data.records[key];
   if(r.table!=='Skill'||![0,1].includes(r.raw.type))continue;
   const next=rows['Skill:'+c.iname],buffs={},lanePlan={};
   const direct=changes.filter(d=>d.key===id);
   for(const lane of ['s_buffs','t_buffs']){
    const original=r.raw[lane]||[];
    const links=(next[lane]||[]).map(linked=>{
     const entry=Object.entries(c.ownedCleanses||{}).find(([,x])=>x.raw.iname===linked&&x.lane===lane);
     if(entry){buffs[linked]={source:entry[0],row:rows['Buff:'+linked],kind:'ownedCleanse'};return entry[0];}
     const [copyKey,copy]=copyByName.get(linked)||[];
     if(!copy)return linked;
     if(!copy.source.startsWith('Buff:')||copy.conditionPair)
       throw Error(r.name+': Formation cannot preview this edited condition.');
     const source=copy.source.slice(5);
     buffs[linked]={source,row:rows['Buff:'+linked],...(copy.experimental?{kind:'experimentalCatalog'}:{})};
     changes.filter(d=>d.key===copyKey).forEach(d=>used.add(d));
     return source;
    });
    if(JSON.stringify(original)!==JSON.stringify(links)||
       (next[lane]||[]).some((linked,i)=>linked!==links[i])||
       Object.hasOwn(next,lane)!==Object.hasOwn(r.raw,lane)){
     lanePlan[lane]=links;
     if(JSON.stringify(original)!==JSON.stringify(links))
       comparison.push([r.name,lane==='s_buffs'?'Self effects':'Target effects',
         original.map(x=>nativeBuffLabel(x)).join('; ')||'None',
         (next[lane]||[]).map(x=>nativeBuffLabel(x,rows)).join('; ')||'None',r.id]);
    }
   }
   if(Object.keys(lanePlan).length||direct.length||upgrade){
    if(upgrade)comparison.push([r.name,'Authored '+upgrade.route+' upgrade',r.id,next.iname,upgrade.carrier]);
    direct.forEach(d=>used.add(d));
    if(binding)used.add(binding);
    const geometryKeys=[...new Set([...nativeTargetingKeys,'target','selfsel'])];
    const changedGeometry=geometryKeys.filter(field=>next[field]!==r.raw[field]);
    const template=activeTargetingTemplate(r,id,u);
    for(const field of changedGeometry){
     const meaning=(raw,value)=>Number.isSafeInteger(value)?
       (targetMeaning({...r,raw},field,value)||String(value)):'Not recorded';
     comparison.push([r.name,targetingLabels[field]||field,meaning(r.raw,r.raw[field]),meaning(next,next[field]),r.id]);
    }
    const display=effectiveSkillPresentation(u,id,r,next,rows);
    actions.push({key,next,lanePlan,buffs,panel,displayText:{name:display.name,description:display.wording},...(upgrade?{authoredUpgrade:upgrade}:{}),...(changedGeometry.length?{geometry:{template:template?.id||''}}:{}),
      ...(r.raw.barrier&&!Object.hasOwn(next,'barrier')?{removedBarrier:true}:{})});
   }
  }
  if(used.size!==changes.length)throw Error('Formation currently supports active costs, direct numeric effects and matched max-tier stats. Other edits cannot be previewed.');
  return {revision:data.revision,storageRevision:draftStorageRevision(),unitId:u.id,actions,stats,gear,comparison,itemGrant,stamp:await formationStamp(saved)};
}
async function openPrivateFormation(u){
 try{
  const key='workbench.privateFormation';
  const preview=window.open('about:blank','_blank');
  if(!preview)throw Error('Allow this local preview tab.');
  try{
    preview.document.title='Preparing private Formation';
    preview.document.body.textContent='Reading the saved Kit Editor records…';
    const snapshot=await buildKitEditorFormationSnapshot(u);
    try{snapshot.calculatorSnapshot=await buildPrivateFormationSnapshot(u);}catch{}
    preview.sessionStorage.setItem(key,JSON.stringify({...snapshot,draftPackId:activeEditPack?.id??null}));
    preview.location.replace(root+'/builder');
  }catch(error){preview.close();throw error;}
 }catch(e){formationLaunchFeedback(e.message||'Formation could not open. Your TEST draft is unchanged.');}
}
function fullForkStats(u){
 const v=variants[u.id];if(!v?.fullFork&&!v?.copyOnWrite)return null;
 const graph=forkGraph(u),ids=new Set(),missing=[];
 let external=0;
 for(const [source,node] of graph){
   const target=source==='Unit:'+u.id?v.key:v.kit[source];
   const c=copies[target],r=data.records[source];
   if(!target&&(node.optionalSubjob||node.optionalGear||v.copyOnWrite&&source!=='Unit:'+u.id&&source!=='UnitAbilityBoard:'+u.id&&!v.linkPlan?.roots?.[source])){external++;continue;}
   if(!isTestTarget(u,target)||c.source!==source){missing.push(source);continue;}
   const unique=r.table+':'+c.iname;
   if(ids.has(unique))missing.push(source);ids.add(unique);
   for(const e of node.edges){
     if(e.shared){external++;continue;}
     const f=r.fields.find(x=>x.kind==='reference'&&fieldsKey(x.path)===fieldsKey(e.path));
     const to=f?forkValue(u,target,f):v.kit[e.target];
     const original=f?f.target+':'+to:e.target;
     if(v.copyOnWrite&&(!to&&!f||!copies[to]&&data.records[original]&&(!String(to).startsWith('copy:'))))continue;
     if(!to||!isTestTarget(u,to))missing.push(source+' '+e.path.join('.'));
   }
 }
 return {count:ids.size,external,missing};
}
// Index tokens follow native slots through later TEST rewires. String tokens
// are immutable, typed Buff links witnessed on the selected native lane.

const castTempoPath='$castTempo',castTempoField=r=>r?.fields.find(f=>f.path[0]===castTempoPath);
const nativeAdditionalPath='$nativeLinkedAdditionalAction';
const nativeAdditionalField=r=>r?.fields.find(f=>f.path[0]===nativeAdditionalPath);
function nativeAdditionalOptions(r){
 if(r?.table!=='Skill')return [];
 return Object.entries(data.nativeLinkedAdditionalActions?.templates||{}).filter(([,proof])=>
  nativeAdditionalParentEligible(r.raw,proof,data.nativeReactionBaseProof));
}
function nativeAdditionalOriginal(r){
 return nativeAdditionalOptions(r).find(([,proof])=>(r.raw.strength||[]).some(st=>JSON.stringify(st)===JSON.stringify(proof.parentStrength)));
}
function nativeAdditionalBefore(r){
 const original=nativeAdditionalOriginal(r);
 return original?JSON.stringify({template:original[0],initial:original[1].child.eff_val,maximum:original[1].child.eff_val1}):'null';
}
function nativeAdditionalConfig(r,value){
 try{
   const x=JSON.parse(value);if(x===null)return {clear:true};
   if(!x||Object.keys(x).sort().join(',')!=='initial,maximum,template')return null;
   const proof=nativeAdditionalOptions(r).find(([id])=>id===x.template)?.[1];
   if(!proof||![x.initial,x.maximum].every(v=>Number.isSafeInteger(v)&&v>=proof.range[0]&&v<=proof.range[1]))return null;
   return {...x,proof};
 }catch{return null;}
}
function nativeAdditionalKeys(copy){
 const stem=copy.iname.replace(/^SK_/,'');
 return {child:'SK_'+stem+'_EXTRA1',extension:'SKE_'+stem+'_EXTRA1'};
}
function nativeAdditionalRows(copy,r,value){
 const cfg=nativeAdditionalConfig(r,value);
 if(!cfg||cfg.clear)return null;
 const {child,extension}=nativeAdditionalKeys(copy),proof=cfg.proof;
 if(data.nativeLinkedAdditionalActions.reserved.includes(child)||data.nativeLinkedAdditionalActions.reserved.includes(extension)||
    data.records['Skill:'+child]||data.records['SkillExc:'+extension]||Object.values(copies).some(c=>c!==copy&&[child,extension].includes(c.iname)))return null;
 return {cfg,child,extension,childRaw:{...structuredClone(proof.child),iname:child,eff_val:cfg.initial,eff_val1:cfg.maximum},
   extensionRaw:{...structuredClone(proof.extension),iname:extension,add_skill:child},strength:{...structuredClone(proof.parentStrength),exc:extension}};
}
function materializeNativeAdditional(copy,r,raw,value,result){
 if(value===nativeAdditionalBefore(r))return true;
 const cfg=nativeAdditionalConfig({...r,raw},value);if(!cfg)return false;
 const original=nativeAdditionalOriginal(r),list=[...(raw.strength||[])];
 const index=original?list.findIndex(st=>st.exc===original[1].parentStrength.exc):-1;
 if(original&&index<0)return false;
 if(cfg.clear){if(index>=0)list.splice(index,1);if(list.length)raw.strength=list;else delete raw.strength;return true;}
 const owned=nativeAdditionalRows(copy,r,value);if(!owned||result['Skill:'+owned.child]||result['SkillExc:'+owned.extension])return false;
 if(index>=0)list[index]=owned.strength;else list.push(owned.strength);
 raw.strength=list;result['Skill:'+owned.child]=owned.childRaw;result['SkillExc:'+owned.extension]=owned.extensionRaw;
 return true;
}
const linkedProximityPath='$linkedProximity';
const proximityField=r=>r?.fields.find(f=>f.path[0]===linkedProximityPath);
function proximityOptions(r){
 if(!r?.raw)return [];
 const shape=['type','timing','target','eff_type'].map(k=>r.raw[k]??null);
 return Object.entries(data.nativeLinkedProximity||{}).flatMap(([id,row])=>
   ['t_buffs','s_buffs'].flatMap(lane=>{
     const proof=row.uses.find(x=>x[0]===lane&&x.slice(1,5).every((v,i)=>v===shape[i]));
     return proof?[{id,lane,proof,buff:row.buff,rule:row.rule}]:[];
   }));
}
function proximityDraft(r,value){
 try{
   const entries=JSON.parse(value),options=proximityOptions(r),used=new Set();
   if(!Array.isArray(entries)||entries.length>16)return null;
   for(const x of entries){
     if(!x||Object.keys(x).length!==7||!options.some(o=>o.id===x.donor&&o.lane===x.lane)||
        ![x.initial,x.max,x.turns,x.lo,x.hi].every(Number.isSafeInteger)||
        x.initial < -100||x.initial>100||x.max < -100||x.max>100||x.turns<1||x.turns>99||x.lo<0||x.hi>x.lo+99||x.hi<x.lo||x.hi>99)return null;
     const key=x.lane+':'+x.donor;if(used.has(key))return null;used.add(key);
   }
   return entries;
 }catch{return null;}
}
function materializeProximity(copy,r,raw,value,result){
 const entries=proximityDraft({...r,raw},value);
 if(!entries)return false;
 for(const x of entries){
   const source=data.nativeLinkedProximity[x.donor],suffix=copy.iname+'_PROX_'+(x.lane==='s_buffs'?'SELF_':'TARGET_')+x.donor.replace(/^BUFF_/,'');
   const buff='BUFF_'+suffix,rule='SKE_'+suffix;
   if(result['Buff:'+buff]||result['SkillExc:'+rule]||data.records['Buff:'+buff]||data.records['SkillExc:'+rule])return false;
   result['SkillExc:'+rule]={...source.rule,iname:rule,reduce_dmg_dist_min:x.lo,reduce_dmg_dist_max:x.hi};
   result['Buff:'+buff]={...source.buff,iname:buff,turn:x.turns,val1:x.initial,val11:x.max,id1:rule};
   (raw[x.lane]??=[]).push(buff);
 }
 return true;
}
const healingCleansePath='$healingCleanse';
const healingCleanseFamilies=[['debuff','Cleanse debuffs'],['status','Cleanse statuses']];
const customCleanseIds={debuff:'$customCleanseDebuffs',status:'$customCleanseStatuses'};
const customDebuffOps=[[142,33,'Stat debuffs'],[536,31,'Physical damage dealt down'],[537,31,'Magic damage dealt down'],
 [565,31,'Physical damage taken up'],[566,31,'Magic damage taken up']];
function customCleanseOps(family){
 const ops=new Map();
 if(family==='status'){
   return Object.entries(data.nativeAuthoring.removals)
     .filter(([,op])=>op.status&&op.sources.length)
     .map(([code,op])=>[Number(code),31,op.status]).sort((a,b)=>a[2].localeCompare(b[2]));
 }
 for(const entry of Object.values(data.nativeHealCleanse||{})){
   if(entry.family!==family)continue;
   const lanes=effectLanes({raw:entry.raw});
   for(const n of lanes){
     const type=entry.raw['type'+n],calc=entry.raw['calc'+n];
     const op=customDebuffOps.find(x=>x[0]===type&&x[1]===calc);
     if(op)ops.set(type,op);
   }
 }
 return family==='debuff'?customDebuffOps.filter(x=>ops.has(x[0])):[];
}
function customCleanseOption(id){
 const family=Object.keys(customCleanseIds).find(k=>customCleanseIds[k]===id);
 return family?{id,family,custom:true,raw:{timing:2},label:family==='debuff'?'Choose individual debuffs':'Choose individual statuses'}:null;
}
function customCleanseCodes(family,raw){
 const ops=customCleanseOps(family);
 return effectLanes({raw}).map(n=>ops.find(x=>x[0]===raw['type'+n]&&x[1]===raw['calc'+n])?.[0]);
}
function customCleansePayload(family,codes){
 if(!codes?.length||codes.length>8||new Set(codes).size!==codes.length)return null;
 const ops=customCleanseOps(family).filter(x=>codes.includes(x[0]));
 if(ops.length!==codes.length)return null;
 const raw={};
 for(const [i,[type,calc]] of ops.entries()){raw['type'+(i+1)]=type;raw['calc'+(i+1)]=calc;}
 return {raw,label:ops.map(x=>x[2]).join(', ')};
}
const healingCleanseContext=r=>['type','target','timing','eff_type','selfsel'].map(k=>r[k]??null);
// Slot separates the job/Limit Burst menus, not the recipient or Buff phase.
const healingCleanseWitnessContext=context=>context.filter((_,i)=>i!==1);
function directHealingLinks(raw){
 return ['s_buffs','t_buffs'].flatMap(lane=>(raw[lane]||[]).flatMap(id=>{
   const buff=data.records['Buff:'+id]?.raw;
   return buff&&effectLanes({raw:buff}).some(n=>buff['type'+n]===1&&[11,12].includes(buff['calc'+n]))?[{lane,id,buff}]:[];
 }));
}
// Recipient and trigger come from the heal, not from the cleanse template.
function healingCleanseLane(raw,lane){
 if(!['s_buffs','t_buffs'].includes(lane))return null;
 const heals=directHealingLinks(raw);
 const links=heals.filter(x=>x.lane===lane);
 // Recipient is independent of the heal. Retain the native check clock
 // without copying another recipient's application conditions.
 const independent=()=>heals.length?{chktgt:heals[0].buff.chktgt??0,chktiming:heals[0].buff.chktiming??1,conds:[]}:null;
 if(!links.length)return independent();
 const profile=b=>({chktgt:b.chktgt??0,chktiming:b.chktiming??1,conds:b.conds||[]});
 const first=profile(links[0].buff);
 if(!links.every(x=>conditionValueKey(profile(x.buff))===conditionValueKey(first)))return independent();
 return first;
}
function ownedCleanseId(copy,family){
 return copy?.iname&&'BUFF_'+copy.iname+'_CLEANSE_'+(family==='debuff'?'DEBUFF':'STATUS');
}
function cleanseEffectShape(raw){
 if(!raw||!Number.isSafeInteger(raw.chktgt)||!Number.isSafeInteger(raw.chktiming)||!Number.isInteger(raw.timing)||!Object.hasOwn(nativeTimingLabels,raw.timing)||
   (raw.conds!==undefined&&(!Array.isArray(raw.conds)||!raw.conds.every(Number.isSafeInteger)))||
   Object.keys(raw).some(k=>!['iname','chktgt','chktiming','timing','conds'].includes(k)&&!/^(type|calc)[1-8]$/.test(k)))return false;
 const lanes=effectLanes({raw});
 return lanes.length>0&&lanes.every((n,i)=>n===i+1&&Number.isSafeInteger(raw['type'+n])&&raw['type'+n]>0&&
   (raw['calc'+n]===31||n===1&&raw.type1===142&&raw.calc1===33))&&
   Object.keys(raw).filter(k=>/^(type|calc)/.test(k)).length===2*lanes.length;
}
function validOwnedCleanse(copy,source,row){
 const id=ownedCleanseId(copy,row?.family),sourceAbility=data.records[copy?.source]?.raw;
 const profile=sourceAbility&&healingCleanseLane(sourceAbility,row?.lane||'t_buffs');
 return Boolean(row&&profile&&row.raw&&row.raw.chktgt===profile.chktgt&&row.raw.chktiming===profile.chktiming&&
   conditionValueKey(row.raw.conds||[])===conditionValueKey(profile.conds)&&['debuff','status'].includes(row.family)&&row.source===source&&
   typeof row.label==='string'&&row.label.length>0&&row.label.length<=300&&
   row.raw?.iname===id&&cleanseEffectShape(row.raw)&&
   (customCleanseOption(source)?.family===row.family
     ?customCleansePayload(row.family,customCleanseCodes(row.family,row.raw))?.label===row.label
     :(row.family==='debuff')===(row.raw.type1===142&&row.raw.calc1===33))&&
   !data.records['Buff:'+id]&&!data.nativeHealCleanse?.[id]&&!data.crossKitEffects?.['Buff:'+id]&&
   !Object.values(copies).some(c=>c.iname===id));
}
function snapshotOwnedCleanses(copy,field,value,configs){
 const snapshots=Object.create(null);
 for(const source of JSON.parse(value)){
   const previous=copy.ownedCleanses?.[source],template=field.cleanseOptions.find(x=>x.id===source);
   if(!template)return false;
   const config=configs.get(template.family);
   const rawAbility=data.records[copy.source].raw;
   const lane=config?.lane||previous?.lane||directHealingLinks(rawAbility).at(-1)?.lane;
   const profile=healingCleanseLane(rawAbility,lane);
   if(!profile)return false;
   const custom=template.custom&&customCleansePayload(template.family,config?.codes??(previous?customCleanseCodes(template.family,previous.raw):[]));
   if(template.custom&&!custom)return false;
   const payload={...structuredClone(custom?.raw||previous?.raw||template.raw),iname:ownedCleanseId(copy,template.family),
     timing:config?.timing??previous?.raw?.timing??template.raw.timing,chktiming:profile.chktiming,chktgt:profile.chktgt};
   if(profile.conds.length)payload.conds=structuredClone(profile.conds);else delete payload.conds;
   const row={source,family:template.family,label:custom?.label||previous?.label||template.label,lane,raw:payload};
   if(!validOwnedCleanse(copy,source,row))return false;
   snapshots[source]=row;
 }
 delete copy.ownedCleanseHeld;
 if(Object.keys(snapshots).length)copy.ownedCleanses=snapshots;else delete copy.ownedCleanses;
 return true;
}
function ownedCleanseInfo(id){
 if(typeof id!=='string'||!/_CLEANSE_(DEBUFF|STATUS)$/.test(id))return undefined;
 for(const copy of Object.values(copies))
   for(const row of Object.values(copy.ownedCleanses||{}))if(row.raw.iname===id)return row;
}
function healingCleanseSource(id){return data.nativeHealCleanse?.[id]||ownedCleanseInfo(id)||customCleanseOption(id);}
function healingCleanseRaw(id){return healingCleanseSource(id)?.raw;}
function healingCleanseLabel(entry){return entry.label+' ('+effectTimingLabel(entry.raw.timing)+')';}
function healingCleanseField(r){return r.fields.find(f=>f.path[0]===healingCleansePath);}
function healingCleanseOptions(raw){
 if(!directHealingLinks(raw).length)return [];
 const context=fieldsKey(healingCleanseContext(raw));
 return Object.entries(data.nativeHealCleanse||{}).flatMap(([id,entry])=>{
   const exact=entry.owners.filter(o=>fieldsKey(healingCleanseWitnessContext(o.context))===context);
   const witness=exact.find(o=>o.context[1]===raw.slot)||exact[0]||entry.owners[0];
   return witness?[{id,...entry,witness,matchingDelivery:exact.length>0}]:[];
 });
}
function registerHealingCleanse(r){
 const options=healingCleanseOptions(r.raw);
 if(!options.length)return;
 for(const [family] of healingCleanseFamilies)if(customCleanseOps(family).length)options.push(customCleanseOption(customCleanseIds[family]));
 const choices=[];
 for(const d of ['',...options.filter(x=>x.family==='debuff').map(x=>x.id)])
   for(const s of ['',...options.filter(x=>x.family==='status').map(x=>x.id)]){
     const ids=[d,s].filter(Boolean);
     choices.push({value:JSON.stringify(ids),label:ids.length?ids.map(id=>healingCleanseLabel(healingCleanseSource(id))).join(' + '):'No added cleanse'});
   }
 r.fields.push({path:[healingCleansePath],name:'Added cleansing effects',kind:'preset',before:'[]',choices,cleanseOptions:options});
}

const effectSides={s_buffs:'Self',t_buffs:'Target'};
const laneSources=new Map();
function nativeLaneSources(r,lane){
 const key=fieldsKey([r.raw.slot,r.raw.type,lane]);
 if(laneSources.has(key))return laneSources.get(key);
 const options=new Map();
 for(const owner of Object.values(data.records)){
   if(owner.table!=='Skill')continue;
   for(const id of owner.raw[lane]||[]){
     const b=data.records['Buff:'+id];
     if(!b||options.has(id)||b.missing?.length||!effectLanes(b).length||!effectLanes(b).some(n=>effectLaneDisplay(b.raw,n)||effectLaneName(b,n)))continue;
     const pair=pairedCondition(b);
     if(pair?.required&&!data.records['BuffCustomCondition:'+id])continue;
     if(b.fields.some(f=>f.kind==='reference'&&!data.records[f.target+':'+f.before]))continue;
     options.set(id,owner);
   }
 }
 for(const [id,entry] of Object.entries(data.nativeDispelLaneSources||{})){
   if(options.has(id)||!nativeDispelBundle(entry.raw))continue;
   const from=entry.owners.find(o=>o.lane===lane&&o.slot===r.raw.slot&&o.type===r.raw.type);
   if(from)options.set(id,from);
 }
 laneSources.set(key,options);return options;
}
// An exact effect may occupy both lanes. For an existing Buff whose exact
// ID has not been seen in the opposite lane, look for the same mechanics
// and execution context there. Do not replace its payload, values or trigger.
const mirroredLanes=new Map();
/* Workbench mirror proof */
function mirroredLaneSources(r,lane){
 const key=fieldsKey([r.id,lane]);
 if(mirroredLanes.has(key))return mirroredLanes.get(key);
 const options=new Map(),other=lane==='s_buffs'?'t_buffs':'s_buffs';
 for(const id of r.raw[other]||[]){
   if(nativeLaneSources(r,lane).has(id))continue;
   const owner=workbenchMirrorOwner(data,r.raw,lane,id);
   if(owner)options.set(id,owner);
 }
 mirroredLanes.set(key,options);
 return options;
}
function validEffectOrder(r,order){
 return r?.table==='Skill'&&order&&typeof order==='object'&&!Array.isArray(order)&&Object.entries(order).every(([lane,list])=>
   Object.hasOwn(effectSides,lane)&&Array.isArray(list)&&new Set(list).size===list.length&&
   (list.includes(healingWindShellId)&&safeHealingWindShell(r,lane)?
      list.length===3&&list[0]===0&&list[1]===1&&list[2]===healingWindShellId:
      list.every(x=>Number.isInteger(x)?x>=0&&x<(r.raw[lane]?.length||0):typeof x==='string'&&(nativeLaneSources(r,lane).has(x)||mirroredLaneSources(r,lane).has(x)))));
}
function applyEffectOrder(c,r,raw){
 if(!c.effectOrder)return true;
 if(!validEffectOrder(r,c.effectOrder))return false;
 for(const [lane,list] of Object.entries(c.effectOrder)){
   if(c.effectRemoval?.lane===lane)return false;
   const old=raw[lane]||[];
   if(old.some((id,i)=>id!==r.raw[lane][i]&&!list.includes(i)))return false;
   raw[lane]=list.map(x=>typeof x==='string'?x:old[x]);
 }
 return true;
}

// Stable identities, not Buff IDs: two original slots may share an ID, and an
// independently edited slot may acquire a TEST ID without changing its order.
function mixedBaseTokens(c,r,lane){
 const native=c?.effectOrder?.[lane]||(r.raw[lane]||[]).map((_,i)=>i).filter(i=>c?.effectRemoval?.lane!==lane||c.effectRemoval.index!==i);
 return [...native.map(x=>Number.isInteger(x)?'n:'+x:'d:'+x),...(c?.attachments||[]).filter(a=>a.lane===lane).map(a=>'a:'+a.to)];
}
function validMixedLane(c,r,lane,list){
 if(r?.table!=='Skill'||!Object.hasOwn(effectSides,lane)||c.effectRemoval?.lane===lane||
    !Array.isArray(list))return false;
 const base=mixedBaseTokens(c,r,lane);
 return base.some(x=>x.startsWith('a:'))&&base.some(x=>!x.startsWith('a:'))&&
   list.length===base.length&&new Set(list).size===list.length&&list.every(x=>base.includes(x));
}
function mixedLaneTokens(c,r,lane){
 const list=c?.mixedEffectOrder?.[lane];
 return list&&validMixedLane(c,r,lane,list)?list:mixedBaseTokens(c,r,lane);
}
function normalizeMixedOrder(c,r){
 if(!c?.mixedEffectOrder)return;
 for(const [lane,list] of Object.entries(c.mixedEffectOrder)){
   if(!Object.hasOwn(effectSides,lane)||!Array.isArray(list)){delete c.mixedEffectOrder[lane];continue;}
   const base=mixedBaseTokens(c,r,lane),next=list.filter((x,i)=>base.includes(x)&&list.indexOf(x)===i);
   next.push(...base.filter(x=>!next.includes(x)));
   if(!validMixedLane(c,r,lane,next)||fieldsKey(next)===fieldsKey(base))delete c.mixedEffectOrder[lane];
   else c.mixedEffectOrder[lane]=next;
 }
 if(!Object.keys(c.mixedEffectOrder).length)delete c.mixedEffectOrder;
}
function reorderMixedAttachmentSlots(c,r,pending){
 for(const [lane,list] of Object.entries(c.mixedEffectOrder||{})){
   if(Object.hasOwn(pending,lane))continue;
   const attached=mixedBaseTokens(c,r,lane).filter(x=>x.startsWith('a:'));
   if(attached.length===list.filter(x=>x.startsWith('a:')).length)
     c.mixedEffectOrder[lane]=list.map(x=>x.startsWith('a:')?attached.shift():x);
 }
 normalizeMixedOrder(c,r);
}
function applyMixedEffectOrder(c,r,raw){
 for(const [lane,list] of Object.entries(c.mixedEffectOrder||{})){
   if(!validMixedLane(c,r,lane,list))return false;
   const base=mixedBaseTokens(c,r,lane),ids=raw[lane]||[];
   if(ids.length!==base.length)return false;
   const byToken=new Map(base.map((x,i)=>[x,ids[i]]));
   raw[lane]=list.map(x=>byToken.get(x));
 }
 return true;
}

// Exact compound removal from Tactician SkillExpr (Guaranteed Glitch, Permafrost Spikes).
function nativeDispelBundle(raw){
 if(!raw||![1,2,4].includes(raw.timing)||raw.conds?.length)return '';
 return effectLanes({raw}).length===4&&[[142,32],[95,31],[517,31],[518,31]]
   .every(([t,c],i)=>raw['type'+(i+1)]===t&&raw['calc'+(i+1)]===c)?
   'Dispels buffs ('+({1:'before damage',2:'after damage',4:'on critical hit'})[raw.timing]+')':'';
}
function nativeBuffLabel(id,material){
 const raw=material?.['Buff:'+id]||data.records['Buff:'+id]?.raw||data.nativeDispelLaneSources?.[id]?.raw||healingCleanseRaw(id)||healingWindNativeBuff(id);
 if(raw&&healingWindShellLink(unit,id))return 'Shell ('+raw.turn+' turns)';
 const cleanse=healingCleanseSource(id);if(cleanse)return healingCleanseLabel(cleanse);
 const dispel=nativeDispelBundle(raw);if(dispel)return dispel;
 return raw?effectLanes({raw}).map(n=>effectLaneDisplay(raw,n,{material})||effectLaneName({fields:[],...data.records['Buff:'+id],raw},n)||'Type '+raw['type'+n]).join(' / ')||id:id;
}
let inlineNativeTypeRequest;
function inlineNativeTypePicker(search){
 const details=el('details',undefined,'effect-type-picker');
 details.append(el('summary','Browse effect types'));
 let loaded=false;
 details.addEventListener('toggle',async()=>{
   if(!details.open||loaded)return;
   loaded=true;
   const status=el('p','Loading Launcher types…','sub');
   details.append(status);
   try{
     inlineNativeTypeRequest??=fetch(root+'/template-search?'+new URLSearchParams({facets:'type',revision:data.revision}))
       .then(res=>{if(!res.ok)throw Error();return res.json();}).catch(error=>{inlineNativeTypeRequest=null;throw error;});
     const {types}=await inlineNativeTypeRequest;
     if(!details.isConnected)return;
     const query=el('input'),type=el('select');
     query.type='search';query.placeholder='Filter by type name or code';query.setAttribute('aria-label','Filter Launcher effect types');
     type.setAttribute('aria-label','Launcher effect type');
     function show(){
       const q=query.value.trim().toLowerCase();type.replaceChildren(new Option('Choose an effect type',''));
       for(const r of types){
         if(q&&!(r.label+' '+r.type).toLowerCase().includes(q))continue;
         type.add(new Option((/^Type\s+\d+$/i.test(r.label)?nativeEffectFallbackName(r.type,1):r.label)+' · '+r.total.toLocaleString('en-US')+' records',String(r.type)));
       }
       status.textContent=type.options.length===1?'No effect types match.':(type.options.length-1)+' native types available.';
     }
     type.onchange=()=>{
       if(!type.value)return;
       search.value='type:'+type.value;search.dispatchEvent(new Event('input',{bubbles:true}));
       details.open=false;search.focus();
     };
     query.oninput=show;show();
     details.insertBefore(query,status);details.insertBefore(type,status);
   }catch{
     if(details.isConnected){status.textContent='Type list is unavailable. Close and reopen to retry.';loaded=false;}
   }
 });
 return details;
}
// Recipient selection edits Buff references only. Never change the cast or a Skill-native payload here.
function effectRecipientPicker(parent,lanes,preview,active){
 const region=el('section',undefined,'kit-panel'),search=el('input'),select=el('select'),who=el('select');
 region.setAttribute('aria-label','Add an effect by recipient');
 search.type='search';search.placeholder='Search effects or source abilities';
 search.setAttribute('aria-label','Find an effect to link');
 select.setAttribute('aria-label','Effect to link');who.setAttribute('aria-label','Effect recipient');
 const note=el('p','','sub'),info=el('div'),feedback=el('p','','sub');feedback.setAttribute('role','status');
 const byId=new Map();
 for(const [lane,state] of lanes)for(const [id,owner] of state.options){
   if(!byId.has(id))byId.set(id,{id,label:nativeBuffLabel(id),sources:new Map()});
   byId.get(id).sources.set(lane,owner);
 }
 const candidates=[...byId.values()].sort((a,b)=>a.label.localeCompare(b.label,'en'));
 const add=button('Add linked effect',()=>{
   const id=select.value,keys=who.value.split(',');
   if(!id||!who.value||!keys.every(key=>available(id,key)))return;
   for(const key of keys)lanes.get(key).append(id);
   feedback.textContent='Queued '+byId.get(id).label+' · '+who.selectedOptions[0].text+'. Save to TEST to keep this change.';
   populate();
 });
 const available=(id,key)=>byId.get(id)?.sources.has(key)&&lanes.get(key).available(id);
 function describe(){
   const item=byId.get(select.value);
   who.replaceChildren();info.replaceChildren();add.disabled=true;
   if(!item){who.disabled=true;note.textContent='Choose an effect to see where it can be linked.';return;}
   const self=available(item.id,'s_buffs'),target=available(item.id,'t_buffs');
   const d=active(),ally=d.type===1&&[2,10].includes(d.target)&&!d.eff_l&&d.eff_s!==100;
   const recipient=ally?'Selected target (can be caster if self-targeted)':d.target===10?'Allies in area':d.target===11?'Enemies hit':'Ability targets';
   who.add(new Option('Choose who receives this effect',''));
   if(self)who.add(new Option('Caster only','s_buffs'));
   if(target)who.add(new Option(recipient,'t_buffs'));
   if(self&&target)who.add(new Option('Caster and '+recipient.toLowerCase(),'s_buffs,t_buffs'));
   who.disabled=!self&&!target;
   note.textContent='Only the new effect changes. Cast selection, area, costs and existing effects stay the same. If both links reach the caster, whether the effect applies twice is unverified.';
   for(const [key,owner] of item.sources)info.append(el('p',effectSides[key]+' source · '+(owner.name||owner.id)+' · '+owner.id,'sub'));
   preview(info,item.id);
   info.append(el('small','Links the original effect read-only. TEST can store the link. Delivery and export depend on the receiving skill.'));
 }
 function populate(){
   const words=normalize(search.value).split(/\s+/).filter(Boolean);
   select.replaceChildren(new Option('Choose an effect',''));
   for(const item of candidates){
     if(![...item.sources.keys()].some(key=>available(item.id,key)))continue;
     const names=[...item.sources.values()].map(r=>r.name||r.id).join(' / ');
     const terms=normalize([item.label,item.id,names,...[...item.sources.values()].map(r=>r.id)].join(' '));
     if(words.every(w=>terms.includes(w)))select.add(new Option(item.label+' · '+names,item.id));
   }
   if(select.options.length===2&&words.length)select.selectedIndex=1;
   describe();
   if(select.options.length===1)note.textContent='No matching direct links for these recipients. The full catalog remains searchable below.';
 }
 search.oninput=populate;select.onchange=describe;who.onchange=()=>add.disabled=!who.value;
 const controls=el('div',undefined,'kit-fields');
 for(const [title,input] of [['Search directly linkable effects',search],['Effect',select],['Effect recipient',who]]){
   const label=el('label',undefined,'kit-field');label.append(el('strong',title),input);controls.append(label);
 }
 region.append(el('h4','Add an effect by recipient'),controls,note,info,add,feedback);
 parent.append(region);populate();
}
function orderedEffectControls(parent,u,r,current,onChange,active,removableLinks,laneOrder,mixedFor,onMixedChange,openAuthoring){
 const c=copies[current],material=variants[u.id]?materializeFullFork(u):null;
 const action=material?.['Skill:'+c?.iname]||r.raw;
 const plan=structuredClone(c?.effectOrder||{}),lanes=new Map();
 let refreshCopies=()=>{};
 const preview=(box,id,label='')=>{
   const raw=material?.['Buff:'+id]||data.records['Buff:'+id]?.raw||data.nativeDispelLaneSources?.[id]?.raw||healingCleanseRaw(id)||healingWindNativeBuff(id);
   if(!raw)return;
   box.append(el('p',(label?label+' · ':'')+nativeBuffLabel(id,material)));
   const source=el('details');source.append(el('summary','Native Buff values'),el('code',id),el('p',JSON.stringify(raw)));box.append(source);
   const conditions=Object.fromEntries(['timing','conds','continues','chktgt','chktiming'].filter(k=>Object.hasOwn(raw,k)).map(k=>[k,raw[k]]));
   box.append(el('small',Object.keys(conditions).length?'Timing and conditions · '+JSON.stringify(conditions):'No condition fields on this Buff'));
   const linked=['BuffCustomCondition:'+id,...Object.keys(raw).filter(k=>/^id[1-8]$/.test(k)).map(k=>'SkillExc:'+raw[k])];
   for(const key of linked){
     const row=material?.[key]||data.records[key]?.raw;
     if(row){const detail=el('details');detail.append(el('summary',key),el('p',JSON.stringify(row)));box.append(detail);}
   }
 };
 for(const [lane,title] of Object.entries(effectSides)){
   const panel=el('section',undefined,'kit-panel');panel.dataset.effectLane=lane;parent.append(panel);
   const native=(r.raw[lane]||[]).map((_,i)=>i);
   const initial=plan[lane]||native,items=initial.slice();
   const actual=new Map(initial.map((x,i)=>[x,action[lane]?.[i]]));
   const resolve=x=>typeof x==='number'?actual.get(x):x;
   const options=new Map([...nativeLaneSources(r,lane),...mirroredLaneSources(r,lane)]);
   const locked=c?.effectRemoval?.lane===lane||c?.attachments?.some(x=>x.lane===lane);
   lanes.set(lane,{options,
     ids:()=>locked?(action[lane]||[]):items.map(resolve),
     available:id=>!locked&&!items.some(x=>resolve(x)===id),
     append:id=>{items.push(id);update();}});
   if(!locked)for(const token of initial.filter(x=>typeof x==='string')){
     removableLinks?.set(fieldsKey([lane,token]),()=>{
       const i=items.indexOf(token);if(i<0)return false;
       items.splice(i,1);update();return true;
     });
   }
   let advancedOpen=false;
   function update(){
     if(fieldsKey(items)===fieldsKey(native))delete plan[lane];else plan[lane]=items.slice();
     render();onChange(structuredClone(plan));refreshCopies();
   }
   function render(){
     panel.replaceChildren(el('h4',title+' · '+(locked?action[lane]?.length||0:items.length)));
     const orderRows=[];
     laneOrder?.set(lane,orderRows);
      if(locked){
        const base=mixedBaseTokens(c,r,lane),saved=mixedLaneTokens(c,r,lane);
        const desired=mixedFor?.(lane)||saved;
        if(validMixedLane(c,r,lane,desired)&&
           (action[lane]||[]).length===base.length){
          const byToken=new Map(saved.map((token,i)=>[token,action[lane][i]]));
          panel.dataset.mixedEffectLane=lane;
          const list=el('ol',undefined,'mixed-effect-order');
          const heading=el('h5','Effect order');
          for(const [i,token] of desired.entries()){
            const id=byToken.get(token),row=el('li'),bar=el('div',undefined,'bar');
            row.dataset.mixedEffectToken=token;row.dataset.effectIndex=String(i);
            row.append(el('strong',nativeBuffLabel(id,material)),el('span',token.startsWith('a:')?'TEST copy':'Native slot','tag'));
            for(const [label,step] of [['Move up',-1],['Move down',1]]){
              const move=button(label,()=>{
                const next=desired.slice(),j=i+step;
                if(j<0||j>=next.length)return;
                [next[i],next[j]]=[next[j],next[i]];
                onMixedChange(lane,next);render();
                [...panel.querySelectorAll('[data-mixed-effect-token]')].find(x=>x.dataset.mixedEffectToken===token)?.querySelector('button:not(:disabled)')?.focus();
              });
              move.disabled=i+step<0||i+step>=desired.length;bar.append(move);
            }
            row.append(bar);list.append(row);
          }
          panel.append(heading,list);
        }else{
          (action[lane]||[]).forEach((id,index)=>preview(panel,id,title+' '+(index+1)));
        }
        return;
      }

     const laneSummary=el('ul');
     for(const [i,x] of items.entries())laneSummary.append(el('li',title+' '+(i+1)+': '+(nativeBuffLabel(resolve(x),material)||'Not recorded')));
     if(items.length)panel.append(laneSummary);
     const advanced=el('details',undefined,'effect-native-lane-tools');
     advanced.open=advancedOpen;
     advanced.addEventListener('toggle',()=>advancedOpen=advanced.open);
     advanced.append(el('summary','Advanced '+title.toLowerCase()+' source links'),
       el('p','Reorder existing slots, remove an effect, or create an independent TEST copy.','sub'));
     function choose(index){
       const token=index===null?null:items[index];
       openAuthoring?.(lane,index===null?null:{token,index});
     }
     items.forEach((x,i)=>{
       const row=el('article',undefined,'kit-panel'),bar=el('div',undefined,'bar');
       row.dataset.effectIndex=String(i);row.append(el('strong',title+' '+(i+1)));preview(row,resolve(x));
       const pinned=typeof x==='number'&&resolve(x)!==r.raw[lane][x];
       const summary={token:x,caption:laneSummary.children[i],id:resolve(x),name:nativeBuffLabel(resolve(x),material),moves:[]};
       orderRows.push(summary);
       for(const [label,step] of [['Move up',-1],['Move down',1]]){
         const move=button(label,()=>{const j=i+step;[items[i],items[j]]=[items[j],items[i]];update();});
         move.disabled=i+step<0||i+step>=items.length;bar.append(move);summary.moves.push(move);
       }
       if(!pinned)bar.append(button('Replace',()=>choose(i)),button('Remove',()=>{items.splice(i,1);update();}));
       else bar.append(el('small','Edited TEST link · restore the linked edit before detaching.'));
       row.append(bar);advanced.append(row);
     });
     advanced.append(button('Add TEST '+title.toLowerCase()+' effect',()=>choose(null)));
     panel.append(advanced);
   }
   render();
 }
 if(r.raw.type===1){
   const cross=el('section',undefined,'kit-panel'),list=el('div'),note=el('p','','sub');
   cross.setAttribute('aria-label','Copy effects between caster and targets');note.setAttribute('role','status');
   cross.append(el('h4','Copy effects between caster and targets'),
     el('p','Copy an existing Buff into the other lane. It keeps its values, timing and linked effects. If both lanes reach the caster on a self-cast, stacking is not verified.','sub'),list,note);
   refreshCopies=()=>{
     list.replaceChildren();
     for(const [key,from] of lanes){
       const to=key==='s_buffs'?'t_buffs':'s_buffs',dest=lanes.get(to);
       const name=to==='s_buffs'?'caster':'targets';
       for(const id of from.ids()){
         const label=nativeBuffLabel(id,material),row=el('div',undefined,'bar');
         const known=dest.options.has(id),has=dest.ids().includes(id);
         const control=button(has?'Already applies to '+name:'Copy to '+name,()=>{
           if(!known||!dest.available(id))return;
           dest.append(id);note.textContent=label+' queued for '+name+'. Save to TEST to keep both links.';
           list.querySelector('[data-effect-copy-focus]')?.focus();
         });
         control.setAttribute('aria-label',(has?'Already applies to '+name:'Copy to '+name)+': '+label);
         control.dataset.effectCopyFocus='';control.disabled=!known||!dest.available(id);
         row.append(el('span',effectSides[key]+': '+label),control);
         if(!known)row.append(el('small','No matching native delivery to '+name+' for this effect.'));
         else if(!has&&!dest.available(id))row.append(el('small','This lane already has an incompatible edit mode.'));
         list.append(row);
       }
     }
     cross.hidden=!list.childElementCount;
   };
   parent.append(cross);refreshCopies();
   if(!openAuthoring)effectRecipientPicker(parent,lanes,preview,active);
 }
}
function materializeFullFork(u){
 const stats=fullForkStats(u);
 if(!stats||stats.missing.length)return null;
 const v=variants[u.id],result={};
 const assign=(o,path,value)=>{for(const part of path.slice(0,-1))o=o[part];o[path.at(-1)]=value;};
 const graph=forkGraph(u),pending=[v.key,...Object.values(v.kit)],done=new Set();
 while(pending.length){
   const k=pending.shift(),c=copies[k],source=c?.source,r=sourceFor(k),node=graph.get(source);
   if(done.has(k))continue;done.add(k);
   if((!node&&!c?.externalFor&&!c?.externalSkillFor&&!c?.effectSlotFor)||!isTestTarget(u,k))return null;
   const raw=structuredClone(r.raw);raw.iname=c.iname;
   if(r.table==='Job'&&r.fields.some(f=>f.nativeInheritedJobRank&&forkValue(u,k,f)!==f.before)){
     const curve=workbenchNativeInheritedJobCurve(data,r);if(!curve)return null;raw.ranks=curve;
   }
   const template=activeTargetingTemplate(r,k,u);
   if(template){
     for(const field of nativeTargetingKeys)delete raw[field];
     Object.assign(raw,template.geometry);
   }
   const added=scanAttachments(u,k);if(added.bad.length)return null;
   for(const edge of node?.edges||[]){
     const f=r.fields.find(x=>x.kind==='reference'&&fieldsKey(x.path)===fieldsKey(edge.path));
     if(edge.shared&&!(edge.privateSubjob&&v.kit[edge.target])&&!boardAssignmentSlot(r,f)&&!(f&&boundEffectAssignment(u,k,f,forkValue(u,k,f)))&&!(f&&gearAbilityAssignment(u,r,f,forkValue(u,k,f))))continue;
     const dst=f?forkValue(u,k,f):v.kit[edge.target];
     if(dst){assign(raw,edge.path,copies[dst]?.iname??dst);if((boardAssignmentSlot(r,f)||copies[dst]?.effectSlotFor||gearAbilityAssignment(u,r,f,dst))&&copies[dst])pending.push(dst);}
   }
   for(const f of r.fields){
     if(f.experimentalChild||f.hitTakenRamp||f.nativeCounter||f.linkedHitStat||f.path[0]===gearTriggerPath||f.path[0]===privateBestowedPath||f.path[0]===privateEquipConditionPath||f.kind==='text'||f.path[0]===healingCleansePath||f.path[0]===nativeAdditionalPath||f.path[0]===linkedProximityPath||f.path[0]===castTempoPath||f.path[0]===targetingTemplatePath||f.path[0]===rawTargetingPath||node?.paths.has(fieldsKey(f.path)))continue;
     const actual=forkValue(u,k,f);if(actual===f.before)continue;

     if(f.path[0]===damageElementPath){
       if(!f.choices.some(o=>o.value===actual))return null;
       applyWorkbenchElement(raw,actual);continue;
     }
     if(f.kind==='preset'){
       const shape=JSON.parse(actual);
       if(isTriggerPath(f.path)){
         const prior=JSON.parse(f.before).native;
         for(const name of Object.keys(prior))if(!Object.hasOwn(shape.native,name))delete raw[name];
         Object.assign(raw,shape.native);
        }else if(f.path[0]===specialScalingPath){
          applySpecialBasis(raw,shape);
        }else if(f.nativeAbilityPreset){
          const prior=JSON.parse(f.before);
          for(const name of Object.keys(prior))if(!Object.hasOwn(shape,name))delete raw[name];
          Object.assign(raw,shape);
        }else Object.assign(raw,shape);
     }else {assign(raw,f.path,copies[actual]?.iname??actual);if(f.kind==='reference'&&copies[actual]?.effectSlotFor)pending.push(actual);}
   }
   const barrierState=r.fields.find(f=>f.nativeAbilityPreset==='barrier');
   if(barrierState&&r.raw.barrier&&forkValue(u,k,barrierState)==='{}')delete raw.barrier;
   const castTempo=castTempoField(r);
   if(castTempo){
     const value=forkValue(u,k,castTempo);
     if(value!==castTempo.before){
       const shape=JSON.parse(value);
       if(!workbenchValidCast(r.raw,shape,data.nativeCastFamilies))return null;
       applyWorkbenchCast(raw,shape);
     }
   }
   if(r.table==='Skill')for(const key of ['hit','crt_hit'])if(raw[key]===0&&r.raw[key]!==0)delete raw[key];
   if(r.table==='Skill'&&workbenchStatScaling(raw))workbenchFormulaShape(r.raw,raw);
   Object.assign(raw,rawTargetingValue(r,k,u));
   if(r.table==='Skill'){
     for(const key of ['dupli','hp_bonus']){
       if(raw[key]===0&&!Object.hasOwn(r.raw,key))delete raw[key];
       if(raw[key]!==undefined&&!Number.isSafeInteger(raw[key]))return null;
     }
   }
   if(r.table==='Skill'){
     const cap=r.fields.find(f=>f.path[0]===hitTakenCapPath),bonus=r.fields.find(f=>f.path[0]===hitTakenBonusPath);
     if(cap&&bonus&&[cap,bonus].some(f=>draft[entryKey(u.id,k,f.path)])){
       if(!workbenchSetHitTaken(raw,forkValue(u,k,cap),forkValue(u,k,bonus))||!workbenchValidHitTaken(r.raw,raw,data.nativeHitTakenScaling))return null;
     }
   }
   if(r.table==='Skill'){
     for(const key of Object.keys(nativeDirectCounters)){
       const cap=r.fields.find(f=>f.nativeCounter===key&&f.counterPart==='cap'),bonus=r.fields.find(f=>f.nativeCounter===key&&f.counterPart==='bonus');
       if(cap&&bonus&&[cap,bonus].some(f=>draft[entryKey(u.id,k,f.path)])){
         if(!workbenchSetCounter(raw,key,forkValue(u,k,cap),forkValue(u,k,bonus))||!workbenchValidCounter(r.raw,raw,key,data.nativeDirectCounterScaling?.[key]))return null;
       }
     }
   }
   if(r.table==='Skill'&&c.externalSkillFor){
     const affected=new Map();
     for(const f of r.fields){
       const target=f.kind==='reference'&&f.target==='Buff'&&forkValue(u,k,f);
       if(!target||!boundEffectAssignment(u,k,f,target))continue;
       const occurrences=['s_buffs','t_buffs'].flatMap(l=>r.raw[l]||[]).filter(id=>id===f.before).length;
       if(occurrences!==1&&(r.raw.strength||[]).some(st=>data.records['SkillExc:'+st.exc]?.raw.targetBuff?.some(b=>b.iname===f.before)))return null;
       affected.set(f.before,copies[target].iname);
     }
     const extensions=new Map();
     for(const [i,strength] of (raw.strength||[]).entries()){
       const extension=data.records['SkillExc:'+strength.exc]?.raw;
       if(!extension?.targetBuff?.some(x=>affected.has(x.iname)))continue;
       let id=extensions.get(extension.iname);
       if(!id){
         id='SKE_WB_TEST_'+c.iname+'_C'+(i+1);
         if(result['SkillExc:'+id]||data.records['SkillExc:'+id])return null;
         result['SkillExc:'+id]={...structuredClone(extension),iname:id,
           targetBuff:extension.targetBuff.map(x=>({...x,iname:affected.get(x.iname)||x.iname}))};
         extensions.set(extension.iname,id);
       }
       strength.exc=id;
     }
   }
   if(r.table==='Skill'&&rangeIssue(raw.range_m,raw.range_l))return null;
   if(c.effectRemoval){
     if(!validEffectRemoval(u,k))return null;
     raw[c.effectRemoval.lane].splice(c.effectRemoval.index,1);
   }
   // Native order tokens index original slots only. Append owned copies afterwards.
   if(!applyEffectOrder(c,r,raw))return null;
   for(const link of added.good){
     const to=copies[link.to].iname;
     if(!raw[link.lane])raw[link.lane]=[];
     if(link.lane==='replace')raw.replace.push({skill_base:copies[v.kit[link.from]]?.iname||data.records[link.from].id,skill_after:to});
     else raw[link.lane].push(to);
     const attached=copies[link.to];
     if(attached.linkedHitStatRamp){
       const proof=linkedHitStatProof(attached),fields=sourceFor(link.to)?.fields||[];
       const cap=fields.find(f=>f.path[0]===linkedHitStatCap),bonus=fields.find(f=>f.path[0]===linkedHitStatBonus);
       const n=cap&&forkValue(u,link.to,cap),v=bonus&&forkValue(u,link.to,bonus);
       const id='SKE_'+attached.iname.replace(/^BUFF_/,'');
       if(!proof||!cap||!bonus||!Number.isSafeInteger(n)||n<cap.min||n>cap.max||!Number.isSafeInteger(v)||v<bonus.min||v>bonus.max||
          link.lane!=='s_buffs'||result['SkillExc:'+id]||data.records['SkillExc:'+id]||data.nativeLinkedHitStatRamps.reserved.includes(id))return null;
       if(linkedHitStatContext(raw)!==linkedHitStatContext(r.raw))return null;
       result['SkillExc:'+id]={...structuredClone(proof.w.extension),iname:id,targetBuff:[{iname:to}]};
       raw.strength=[...(raw.strength||[]),{...proof.w.strength,val1:n,rate1:v,exc:id}];
     }
      pending.push(link.to);
    }
    if(!applyMixedEffectOrder(c,r,raw))return null;
    if(r.table==='Artifact'){
      const conditionField=r.fields.find(f=>f.path[0]===privateEquipConditionPath);
      if(conditionField){
        const value=forkValue(u,k,conditionField);
        if(value!==conditionField.before){
          const cfg=workbenchPrivateEquipConfig(data.nativeItemAttributes,value),id='AEC_WB_TEST_'+c.iname;
          if(!cfg||r.raw.trust!==1||data.records['Unit:'+u.id]?.raw.trust!==r.id||
             data.nativeItemAttributes.equip[id]||result['ArtifactEquipCondition:'+id]||!copies[variants[u.id]?.key]?.iname)return null;
          result['ArtifactEquipCondition:'+id]=workbenchOwnedEquipRow(data.nativeItemAttributes,cfg,id,copies[variants[u.id].key].iname);
          raw.equip=id;
        }
      }
      for(const target of Object.values(copies).filter(x=>x.unit===u.id&&x.externalSkillFor?.artifact===r.id)){
        const meta=target.externalSkillFor;
        if(!validGearAbilityCopy(u,target)||!nativeGearGrant(u,r.id,meta.grant,meta.ordinal).fields.every(f=>raw[f.path[0]]?.[f.path[1]]===target.iname))return null;
      }
      const triggerField=r.fields.find(f=>f.path[0]===gearTriggerPath);
      if(triggerField){
        const cfg=workbenchGearTriggerConfig(forkValue(u,k,triggerField));
        if(!cfg)return null;
        if(!cfg.none){
          const owner=copies[v.key]?.iname, own=workbenchOwnedGearTrigger(c.iname,owner,cfg);
          if(!r.eligibleUnits?.includes(u.id)||!workbenchAttachGearTrigger(raw,own))return null;
          for(const [id,row] of Object.entries(own.rows)){
            if(result[id]||data.records[id])return null;
            result[id]=row;
          }
        }
      }
      const passiveField=r.fields.find(f=>f.path[0]===privateBestowedPath);
      if(passiveField){
        const value=forkValue(u,k,passiveField),cfg=workbenchPrivateBestowedConfig(data.nativeItemAttributes,value);
        if(!cfg)return null;
        if(!cfg.none){
          const unitId=copies[variants[u.id]?.key]?.iname,own=unitId&&workbenchOwnedBestowed(data.nativeItemAttributes,cfg,c.iname,unitId);
          if(!own||r.raw.trust!==1||data.records['Unit:'+u.id]?.raw.trust!==r.id||r.raw.passives_condition?.length||
             ![1,2,3,4,5].every(n=>raw['skl'+n]?.length===1))return null;
          const rows=[['Skill',own.skill],['ArtifactPassivesCondition',own.condition],...own.buffs.map(b=>['Buff',b])];
          for(const [table,row] of rows){
            const id=table+':'+row.iname;
            if(result[id]||data.records[id]||data.nativeItemAttributes.passive[row.iname])return null;
            result[id]=row;
          }
          for(let n=1;n<=5;n++)raw['skl'+n]=[own.skill.iname,...raw['skl'+n]];
          raw.passives_condition=[own.condition.iname];
        }
      }
    }
    if(r.table==='Skill'&&!r.raw.barrier&&raw.barrier&&
      !nativeAbilityPresetOptions(r.raw,'barrier').some(o=>conditionValueKey(o.value)===conditionValueKey(raw.barrier)))return null;
    const receivesShell=raw.t_buffs?.some(id=>legacyHealingWindShellLink(u,id))&&!r.raw.t_buffs?.includes(healingWindShellId);
   if(receivesShell&&(!safeHealingWindShell(r,'t_buffs')||nativeBarrierContext(raw)!==nativeBarrierContext(r.raw)))return null;
   const cleanse=healingCleanseField(r);
   if(cleanse){
     const value=forkValue(u,k,cleanse);
     if(!cleanse.choices.some(x=>x.value===value))return null;
     const ids=JSON.parse(value);
     if(ids.length){
       
       if(c.ownedCleanseHeld)return null;
       for(const source of ids){
         const row=c.ownedCleanses?.[source],lane=row?.lane||'t_buffs';
         if(!['s_buffs','t_buffs'].includes(lane))return null;
         raw[lane]=[...(raw[lane]||[])];
         if(!row){if(!raw[lane].includes(source))raw[lane].push(source);continue;}
         if(!validOwnedCleanse(c,source,row)||raw[lane].includes(row.raw.iname)||result['Buff:'+row.raw.iname])return null;
         raw[lane].push(row.raw.iname);
         result['Buff:'+row.raw.iname]=structuredClone(row.raw);
       }
     }
   }
    const additional=nativeAdditionalField(r);
   if(additional&&!materializeNativeAdditional(c,r,raw,forkValue(u,k,additional),result))return null;
   const proximity=proximityField(r);
   if(proximity&&!materializeProximity(c,r,raw,forkValue(u,k,proximity),result))return null;
   if(c.experimental){if(!experimentalGraphMaterial(u,k,c,raw,result))return null;}
   else result[r.table+':'+c.iname]=raw;
   if(c.conditionPair)result['BuffCustomCondition:'+c.iname]={iname:c.iname,...structuredClone(c.conditionPair.fields)};
 }
 return result;
}
const forkParentCache=new Map();
function neededTestAncestors(u,sources){
 let parents=forkParentCache.get(u.id);
 const graph=forkGraph(u),unitKey='Unit:'+u.id,board='UnitAbilityBoard:'+u.id;
 if(!parents){
   parents=new Map([[board,new Set([unitKey])]]);
   for(const [source,node] of graph)for(const e of node.edges){
     if(e.shared||!graph.has(e.target))continue;
     if(!parents.has(e.target))parents.set(e.target,new Set());
     parents.get(e.target).add(source);
   }
   forkParentCache.set(u.id,parents);
 }
 const out=new Set([unitKey,board]),seen=new Set(),queue=[...sources,board];
 while(queue.length){
   const source=queue.pop();
   if(seen.has(source)||!graph.has(source))continue;seen.add(source);out.add(source);
   for(const parent of parents.get(source)||[])queue.push(parent);
 }
 return out;
}
function createSelectiveFork(u,sources=[]){
 const snapshot=testTargetState();
 try{
   const graph=forkGraph(u),unitSource='Unit:'+u.id,board='UnitAbilityBoard:'+u.id;
   if(!graph.has(board))throw Error('The source board could not be verified.');
   if(sources.some(k=>!graph.has(k)))throw Error('This is a shared or unverified record. Use the unit’s Master Ability for a unit-specific override.');
   let v=variants[u.id];
   if(v&&!v.copyOnWrite){
     // Never reinterpret a saved full or legacy draft as a new selective copy.
     return {ok:true,count:1+Object.keys(v.kit).length,unchanged:true};
   }
   if(!v){
     const key=allocateTestCopy(u,unitSource);
     if(!key)throw Error('Could not reserve a unique TEST unit ID.');
     v=variants[u.id]={key,level:140,kit:{},copyOnWrite:true};
   }
   const required=neededTestAncestors(u,sources);
   for(const source of required){
     if(source===unitSource)continue;
     if(v.kit[source]&&!isTestTarget(u,v.kit[source]))throw Error('An existing TEST link is unresolved. Check Review first.');
     if(!v.kit[source]){
       const copy=allocateTestCopy(u,source);
       if(!copy)throw Error('Could not reserve a separate TEST record for this edit.');
       v.kit[source]=copy;expectTestBinding(v,source,copy);
     }
   }
   const stats=fullForkStats(u);
   if(!stats||stats.missing.length||!materializeFullFork(u))throw Error('The TEST links could not be verified against the pinned Launcher data.');
   for(const k of Object.values(v.kit)){
     const r=sourceFor(k);
     if(r?.table==='Buff'){
       const trigger=draft[entryKey(u.id,k,['$trigger'])]?.after,pair=pairedCondition(r,trigger);
       if(pair?.required&&(!pair.companion||copies[k]?.conditionPair?.iname!==copies[k]?.iname))
         throw Error('The pinned Launcher source did not verify a required matching buff condition.');
     }
   }
   return {ok:true,count:stats.count,unchanged:testTargetState()===snapshot};
 }catch(e){restoreTestTargetState(snapshot);return {ok:false,error:e.message};}
}
function trimSelectiveFork(u){
 const v=variants[u.id];if(!v?.copyOnWrite)return;
 const edited=new Set();
 for(const c of Object.values(copies))if(c.unit===u.id&&(c.attachments?.length||c.effectOrder||c.effectRemoval))edited.add(c.source);
 for(const d of Object.values(draft))if(d.unit===u.id){
   if(copies[d.key])edited.add(copies[d.key].source);
   if(copies[d.after])edited.add(copies[d.after].source);
 }
 for(const e of Object.values(v.linkPlan?.edges||{})){
   if(e.ownerSource)edited.add(e.ownerSource);
   if(e.targetSource)edited.add(e.targetSource);
 }
 const keep=neededTestAncestors(u,edited);
 for(const [source,key] of Object.entries(v.kit)){
   if(keep.has(source)||!isTestTarget(u,key))continue;
   delete copies[key];delete v.kit[source];
   if(v.linkPlan?.roots)delete v.linkPlan.roots[source];
 }
}
function makeDossierFork(){
 const snapshot=testTargetState(),r=createSelectiveFork(unit);
 if(!r.ok){status(r.error,true);return;}
 if(!r.unchanged){pushTestUndo(snapshot);persist();}
 paint();status(unit.name+' (TEST), Lv. 140: '+r.count+' separate records. Untouched records and Formation unchanged.');
}
const testTargetState=()=>JSON.stringify(projectState());
function restoreTestTargetState(snapshot){({draft,copies,variants,formation}=JSON.parse(snapshot));}
function pushTestUndo(snapshot){redoStack.length=0;undoStack.push(snapshot);if(undoStack.length>24)undoStack.shift();}
function isTestTarget(u,k){
 const c=copies[k];return Boolean(c?.iname&&c.unit===u?.id&&validScope(u,k)&&(!(variants[u.id]?.fullFork||variants[u.id]?.copyOnWrite)||forkGraph(u).has(c.source)||validCrossKitCopy(u,c)||validForeignAbilityCopy(u,c)||validReplacementCopy(u,c))&&
   (!c.source.startsWith('UnitAbilityBoard:')||copies[variants[u.id]?.key]?.iname===c.iname));
}
function allocateTestCopy(u,source){
 const r=data.records[source];
 if(!u?.records.includes(source)||!r||!copyTables.has(r.table)||Object.keys(copies).length>=MAX_TEST_RECORDS)return '';
 let iname;
 if(r.table==='UnitAbilityBoard'){
   if(source!=='UnitAbilityBoard:'+u.id)return '';
   const v=variants[u.id];iname=copies[v?.key]?.iname;
   if(!iname||data.copySuffixBlocks?.[source]?.includes(iname)||data.records['UnitAbilityBoard:'+iname]||
      Object.values(copies).some(c=>c.iname===iname&&c.source.startsWith('UnitAbilityBoard:')))return '';
 }else iname=effectCopyName(source);
 if(!iname)return '';
 const k='copy:'+(Math.max(0,...Object.keys(copies).map(x=>Number(x.slice(5))))+1);
 copies[k]={unit:u.id,source,iname};
 if(r.table==='Buff')syncConditionPair(k);
 return k;
}
function ensureTestTarget(u,k){
 if(isTestTarget(u,k))return k;
 const r=data.records[k];
 if(copies[k]||!r||!u?.records.includes(k)||!copyTables.has(r.table)||variants[u.id]?.fullFork&&!forkGraph(u).has(k))return '';
 let v=variants[u.id];
 const unitSource='Unit:'+u.id;
 if(!v||v.copyOnWrite){
   const result=createSelectiveFork(u,[k]);
   if(!result.ok)return '';
   v=variants[u.id];
   return k===unitSource?v.key:v.kit[k]||'';
 }
 if(!isTestTarget(u,v.key))return '';
 if(k===unitSource)return v.key;
 if(v.kit[k])return isTestTarget(u,v.kit[k])?v.kit[k]:'';
 const copy=allocateTestCopy(u,k);
 if(copy){v.kit[k]=copy;expectTestBinding(v,k,copy);}
 return copy;
}
function stageTestEdit(k,path,value){
 if(isTestTarget(unit,k))return stage(k,path,value);
 const f=sourceFor(k)?.fields.find(x=>fieldsKey(x.path)===fieldsKey(path));
 if(!f||!allowed(unit,k,f,value))return false;
 const prior=formRecord(k);
 if(value===(draft[entryKey(unit.id,prior,path)]?.after??f.before))return true;
 const saved=testTargetState(),target=ensureTestTarget(unit,k);
 if(!target||!stage(target,path,value,false)){restoreTestTargetState(saved);return false;}
 pushTestUndo(saved);return true;
}
const draftNamespace='workshop:tactician-ff7-draft:';
function savedComparison(entry,storedCopies,revision){
 if(!entry||!/^Unit:|^copy:|^[A-Za-z]+:/.test(entry.key||'')||!Array.isArray(entry.path)||entry.path.length>12||
    !entry.path.every(k=>typeof k==='string'&&k.length<130||Number.isSafeInteger(k)))return null;
 const u=findUnit(entry.unit);if(!u)return null;
 const simple=x=>typeof x==='string'&&x.length<=12000||Number.isSafeInteger(x)||typeof x==='boolean'||x===null;
 if(!simple(entry.before)||!simple(entry.after))return null;
 const copy=entry.key.startsWith('copy:')&&storedCopies?.[entry.key];
 const source=copy&&copy.unit===u.id?copy.source:(!storedCopies&&entry.source?entry.source:entry.key);
 if(!u.records.includes(source)&&!validForeignAbilityCopy(u,copy)&&(data.records[source]||!(/^[A-Za-z]+:[A-Za-z0-9_-]+$/).test(source)))return null;
 // Catalog-only donors carry their verified source fields inside the saved graph.
 const r=copy?.experimental&&copy.unit===u.id&&validExperimentalCopy(u,copy)
   ?experimentalEffectRecord(copy):data.records[source]||(validCrossKitCopy(u,copy)?data.crossKitEffects?.[source]:null);
 const f=r?.fields.find(x=>fieldsKey(x.path)===fieldsKey(entry.path));
 return {unit:u.id,key:entry.key,source,path:entry.path,before:entry.before,after:entry.after,revision,current:f?.before,kind:f?.kind,
  reason:!r?'record-unavailable':!f?'field-unavailable':f.before!==entry.before?'stale-before':entry.targetHeld?'test-target-required':entry.geometryHeld?'geometry-not-witnessed':'matches'};
}
function holdSource(x){
 const identity=fieldsKey([x.unit,x.source,x.key,x.path,x.before,x.after,x.revision]);
 if(sourceHeld.length<10000&&!sourceHeldIDs.has(identity)){
   sourceHeldIDs.add(identity);
   const {unit,key,source,path,before,after,revision}=x;
   sourceHeld.push({unit,key,source,path,before,after,revision,...(x.reason==='test-target-required'?{targetHeld:true}:x.reason==='geometry-not-witnessed'?{geometryHeld:true}:{})});
 }
}
function sourceSnapshotKeys(){
 try{return Array.from({length:localStorage.length},(_,i)=>localStorage.key(i)).filter(k=>k&&k!==storeKey&&k!==loadedWorkBenchKey&&k.startsWith(draftNamespace)&&/^[0-9a-f]{64}$/.test(k.slice(draftNamespace.length))).sort();}
 catch{return [];}
}
let loadedWorkBenchKey='',reviewSourceSnapshot='';
function sourceReviewValue(value,kind){
 if(kind==='preset')return typeof value==='string'?'Recorded preset':'Unavailable';
 if(typeof value==='string'&&value.startsWith('copy:'))return 'TEST copy';
 return value===undefined?'Not available':format(value);
}
function sourceReviewRow(x){
 const u=findUnit(x.unit),r=data.records[x.source],f=r?.fields.find(f=>fieldsKey(f.path)===fieldsKey(x.path));
 const row=el('article',undefined,'source-check-row'),why=x.reason==='record-unavailable'?'Record no longer available':x.reason==='field-unavailable'?'Field no longer available':x.reason==='stale-before'?'Before value changed':x.reason==='test-target-required'?'Not applied: TEST copy required':x.reason==='geometry-not-witnessed'?'Not applied: targeting pattern has no matching Launcher witness':'Before value matches';
 row.dataset.sourceCheck=x.reason;
 const state=el('strong',why),head=el('div'),label=r?reviewHeading(x,r,f):'Record field';
 head.append(state,el('small',u.name+' · '+reviewRecordName(x.source,u)+' · '+label));
 const values=el('div',undefined,'source-check-values');
 for(const [title,val] of [['Draft before',x.before],['Current Launcher',x.current],['Draft proposal',x.after]]){
   const cell=el('div');cell.append(el('small',title),el('strong',sourceReviewValue(val,x.kind)));values.append(cell);
 }
 row.append(head,values,reviewTechnical([['Original ID',r?.id],['Exact field',x.path.join('.')],['Saved source revision',x.revision],['Current source revision',data.revision],
 ['Draft before (exact)',format(x.before)],['Current Launcher (exact)',x.current===undefined?'Not available':format(x.current)],['Draft proposal (exact)',format(x.after)]]));
 return row;
}
function renderSourceReview(parent){
 const keys=activeEditPack?[]:sourceSnapshotKeys();
 const held=sourceHeld.filter(x=>!reviewScope||x.unit===reviewScope).map(x=>savedComparison(x,null,x.revision)).filter(Boolean);
 const panel=el('section',undefined,'panel review-source-check');panel.setAttribute('aria-label','Launcher source check');
 panel.append(el('h3','Launcher source check'));
 panel.append(el('p',held.length?held.length+' saved proposal'+(held.length===1?' is':'s are')+' held out of the active draft. Nothing is automatically rebased.':'No stale Before values in the active snapshot.','sub'));
 if(held.length){
   const list=el('div',undefined,'source-held-rows');
   for(const x of held)list.append(sourceReviewRow(x));panel.append(list);
 }
 if(keys.length){
   const controls=el('details');controls.append(el('summary','Compare a previous workbench snapshot'));
   const selector=el('select');selector.setAttribute('aria-label','Previous Launcher snapshot');
   const blank=el('option','Choose a saved revision');blank.value='';selector.append(blank);
   for(const k of keys){const opt=el('option',k.slice(draftNamespace.length,draftNamespace.length+12));opt.value=k;selector.append(opt);}
   if(keys.includes(reviewSourceSnapshot)){selector.value=reviewSourceSnapshot;controls.open=true;}
   const historic=el('div',undefined,'source-history-rows');
   const redraw=()=>{
     historic.replaceChildren();reviewSourceSnapshot=selector.value;if(!selector.value)return;
     try{
       const old=JSON.parse(localStorage.getItem(selector.value)||'{}'),rev=selector.value.slice(draftNamespace.length);
       const entries=Object.values(old.draft||{}).slice(0,10000).map(x=>savedComparison(x,old.copies,rev)).filter(x=>x&&(!reviewScope||x.unit===reviewScope));
       const conflicts=entries.filter(x=>x.reason!=='matches');
       historic.append(el('p',conflicts.length+' need review · '+(entries.length-conflicts.length)+' still match. This is a read-only comparison; no previous edits were loaded.','note'));
       if(!entries.length)historic.append(el('p','No comparable proposals for this unit in that snapshot.','sub'));
       for(const x of [...conflicts,...entries.filter(x=>x.reason==='matches')])historic.append(sourceReviewRow(x));
     }catch{historic.append(el('p','This older snapshot could not be read. It was not changed.','note'));}
   };
   selector.onchange=redraw;controls.append(selector,historic);panel.append(controls);redraw();
 }
 panel.append(el('small','Compared with the exact Tactician snapshot loaded into this workbench.'));
 parent.append(panel);
}

const reviewLoadIssues=[];
const customConditionNumber=25;
const isTriggerPath=p=>Array.isArray(p)&&p.length===1&&p[0]==='$trigger';
function pairedCondition(r,value){
 if(r?.table!=='Buff')return null;
 if(value!==undefined){
   const preset=r.fields.find(f=>isTriggerPath(f.path));
   if(!preset?.choices.some(c=>c.value===value))return {invalid:true};
   const {native,companion}=JSON.parse(value);
   return {required:[...(native.conds||[]),...(native.continues||[])].includes(customConditionNumber),companion};
 }
 const source=data.records['BuffCustomCondition:'+r.id]?.raw;
 const companion=source?Object.fromEntries(Object.entries(source).filter(([k])=>k!=='iname')):data.crossKitEffects?.['Buff:'+r.id]?.condition||null;
 return {required:[...(r.raw.conds||[]),...(r.raw.continues||[])].includes(customConditionNumber),companion};
}
const conditionValueKey=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
function syncConditionPair(k,value){
 const c=copies[k],pair=pairedCondition(sourceFor(k),value);
 if(!c||!pair||pair.invalid)return;
 if(pair.companion&&c.iname)c.conditionPair={iname:c.iname,fields:pair.companion};
 else delete c.conditionPair;
}
function readDraft(input=null){
 reviewLoadIssues.length=0;
 try{
  const legacy=!activeEditPack&&data.legacyRevision&&data.legacyRevision!==data.revision?'workshop:tactician-ff7-draft:'+data.legacyRevision:null;
  const current=localStorage.getItem(storeKey),previous=!current&&legacy?localStorage.getItem(legacy):null;
  loadedWorkBenchKey=current?storeKey:previous?legacy:'';
  const s=input||JSON.parse(current||previous||'{}');
  sourceHeld.length=0;sourceHeldIDs.clear();
  for(const old of (Array.isArray(s.sourceHeld)?s.sourceHeld:[]).slice(0,10000)){const x=savedComparison(old,null,old.revision);if(x)holdSource(x);}
  for(const [k,c] of Object.entries(s.copies||{}).slice(0,MAX_TEST_RECORDS))if(/^copy:\d+$/.test(k)&&!c.externalSkillFor&&!c.effectSlotFor&&!c.experimental&&data.units.find(u=>u.id===c.unit)?.records.includes(c.source)&&(copyTables.has(data.records[c.source]?.table)||c.source==='UnitAbilityBoard:UN_FF7_P_TIFA'&&c.unit==='UN_FF7_P_TIFA'))copies[k]={unit:c.unit,source:c.source,...(typeof c.iname==='string'&&c.iname.startsWith(data.records[c.source].id)&&/^[1-9]\d*$/.test(c.iname.slice(data.records[c.source].id.length))&&!data.copySuffixBlocks?.[c.source]?.includes(c.iname)&&!data.records[data.records[c.source].table+':'+c.iname]?{iname:c.iname}:{}),...(data.records[c.source].table==='Buff'&&c.conditionPair&&JSON.stringify(c.conditionPair).length<20000?{conditionPair:c.conditionPair}:{})};
  for(const [key,c] of Object.entries(s.copies||{}).slice(0,MAX_TEST_RECORDS)){
    const u=findUnit(c?.unit);
    if(!copies[key]&&/^copy:\d+$/.test(key)&&u&&validForeignAbilityCopy(u,c))
      copies[key]={unit:u.id,source:c.source,iname:c.iname,externalSkillFor:c.externalSkillFor.artifact?{artifact:c.externalSkillFor.artifact,grant:c.externalSkillFor.grant,...(Number.isInteger(c.externalSkillFor.ordinal)?{ordinal:c.externalSkillFor.ordinal}:{})}:{panel:c.externalSkillFor.panel,...(c.externalSkillFor.upgradeBase?{upgradeBase:c.externalSkillFor.upgradeBase}:{})}};
  }
  for(const [key,c] of Object.entries(s.copies||{}).slice(0,MAX_TEST_RECORDS)){
   const u=findUnit(c?.unit);
   if(!copies[key]&&/^copy:\d+$/.test(key)&&u&&validCrossKitCopy(u,c)){
     copies[key]={unit:u.id,source:c.source,iname:c.iname,externalFor:{owner:c.externalFor.owner,lane:c.externalFor.lane,...(c.externalFor.ownerIname?{ownerIname:c.externalFor.ownerIname}:{})}};
     if(c.experimental){copies[key].experimental=c.experimental;copies[key].experimentalName=typeof c.experimentalName==='string'?c.experimentalName.slice(0,320):c.experimental.name;if(c.linkedHitStatRamp)copies[key].linkedHitStatRamp=c.linkedHitStatRamp;}
     if(c.conditionPair&&JSON.stringify(c.conditionPair).length<20000)copies[key].conditionPair=c.conditionPair;
   }
  }
  for(const [key,c] of Object.entries(s.copies||{}).slice(0,MAX_TEST_RECORDS)){
    const u=findUnit(c?.unit);
    if(/^copy:\d+$/.test(key)&&u&&validReplacementCopy(u,c)){
      copies[key]={unit:u.id,source:c.source,iname:c.iname,effectSlotFor:{owner:c.effectSlotFor.owner,path:c.effectSlotFor.path,...(c.effectSlotFor.ownerIname?{ownerIname:c.effectSlotFor.ownerIname}:{})}};
      if(c.conditionPair&&JSON.stringify(c.conditionPair).length<20000)copies[key].conditionPair=c.conditionPair;
    }
  }
  for(const [id,v] of Object.entries(s.variants||{})){
   const u=findUnit(id);
   if(!u||v.level!==140||copies[v.key]?.unit!==id||copies[v.key]?.source!=='Unit:'+id)continue;
   const kit={};
   for(const [src,dst] of Object.entries(v.kit||{}))if(u.records.includes(src)&&copies[dst]?.source===src&&copies[dst]?.unit===id)kit[src]=dst;
   for(const from of Object.keys(v.kit||{}))if(u.records.includes(from)&&!kit[from])reviewLoadIssues.push({unit:id,key:from});
   variants[id]={key:v.key,level:140,kit,...(v.fullFork===true?{fullFork:true}:v.copyOnWrite===true?{copyOnWrite:true}:{}),...(v.linkPlan?{linkPlan:checkedTestPlan(v)}:{})};
  }
  const nameUse=new Set();
  for(const [k,c] of Object.entries(copies)){
   const r=sourceFor(k);if(r.table==='UnitAbilityBoard')continue;
   const identity=r.table+':'+c.iname;
   if(!c.iname||nameUse.has(identity)){
     delete c.iname;
     const id=c.externalFor||c.externalSkillFor||c.effectSlotFor?'':effectCopyName(c.source);if(id)c.iname=id;
   }
   if(c.iname)nameUse.add(r.table+':'+c.iname);
  }
  for(const c of Object.values(copies)){
   if(!c.source.startsWith('UnitAbilityBoard:'))continue;
   const expected=copies[variants[c.unit]?.key]?.iname;
   if(!c.iname||c.iname!==expected)delete c.iname;
  }
  const seen=new Set();
  formation=Array.from({length:3},(_,i)=>{
   const x=s.formation?.[i], u=findUnit(x?.id);
   if(!u||seen.has(u.id))return null;seen.add(u.id);
   const test=Boolean(x.test&&variants[u.id]);
   const tmr=x.tmr===u.tmr?u.tmr:test&&formationGearEligible(u.id,x.tmr,'tmr')?x.tmr:null;
   const gear=test?validFormationEquipment(u.id,x.gear):null;
   return {id:u.id,test,tmr,...(gear&&Object.keys(gear).length?{gear}:{})};
  });
  for(const [key,c] of Object.entries(copies)){
   const attachments=s.copies?.[key]?.attachments;
   if(!Array.isArray(attachments)||!attachments.length)continue;
   // Validate after rehydrating value drafts, including any edited condition companion.
   c.attachments=attachments.slice();
  }
  const savedEntries=Object.values(s.draft||{}).slice(0,10000)
    .sort((a,b)=>Number(Boolean(copies[b?.key]))-Number(Boolean(copies[a?.key])));
  // Resolve range bounds together even if the higher minimum was saved first.
  const pendingRanges=new Map();
  for(const v of savedEntries){
    if(!Array.isArray(v?.path)||v.path.length!==1||!['range_l','range_m'].includes(v.path[0]))continue;
    const u=findUnit(v.unit),r=sourceFor(v.key),f=r?.fields.find(x=>fieldsKey(x.path)===fieldsKey(v.path));
    if(!u||!isTestTarget(u,v.key)||r?.table!=='Skill'||!f||f.before!==v.before||!allowed(u,v.key,f,v.after)||!allowForkField(u,v.key,f,v.after))continue;
    if(!pendingRanges.has(v.key))pendingRanges.set(v.key,new Map());
    pendingRanges.get(v.key).set(fieldsKey(v.path),{value:v.after});
  }
  for(const v of savedEntries){
   if(!v||typeof v.key!=='string')continue;
   const u=data.units.find(u=>u.id===v.unit),r=sourceFor(v.key),f=r?.fields.find(f=>fieldsKey(f.path)===fieldsKey(v.path));
   const compare=savedComparison(v,s.copies,(loadedWorkBenchKey||storeKey).slice(draftNamespace.length));
   if(compare&&compare.reason!=='matches'){holdSource(compare);continue;}
   if(!v||v.after===v.before)continue;
   if(compare&&!isTestTarget(u,v.key)){
     // Old unit-stat proposals can be moved to exactly that unit’s named copy.
     // Do not infer which shared job, ability, or effect instance a legacy row targeted.
     if(v.key==='Unit:'+u.id&&v.path[0]==='status'&&f&&allowed(u,v.key,f,v.after)){
       const saved=testTargetState();
       if(!variants[u.id]){
         const legacyUnit=allocateTestCopy(u,'Unit:'+u.id);
         if(legacyUnit)variants[u.id]={key:legacyUnit,level:140,kit:{}};
       }
       const k=ensureTestTarget(u,v.key),e=entryKey(u.id,k,v.path);
       if(k&&(!draft[e]||draft[e].after===v.after)&&allowedCombination(u,k,r,f,v.after)){
         draft[e]={...v,key:k};continue;
       }
       restoreTestTargetState(saved);
     }
     holdSource({...compare,reason:'test-target-required'});continue;
   }
   if(isTestTarget(u,v.key)&&f&&f.before===v.before&&allowed(u,v.key,f,v.after)&&allowForkField(u,v.key,f,v.after)&&allowedCombination(u,v.key,r,f,v.after,pendingRanges.get(v.key)))draft[entryKey(u.id,v.key,f.path)]=v;
   else if(compare&&r?.table==='Skill'&&['range_s','eff_s','range_l','eff_l','range_m'].includes(v.path[0]))holdSource({...compare,reason:'geometry-not-witnessed'});
   else if(u&&isTriggerPath(v.path)&&v.after!==v.before)reviewLoadIssues.push({unit:u.id,key:v.key,kind:'condition'});
   else if(u&&(f?.kind==='reference'||typeof v.after==='string'&&v.after.startsWith('copy:'))&&v.after!==v.before)reviewLoadIssues.push({unit:u.id,key:v.key,path:f?.path});
  }
  for(const [key,c] of Object.entries(copies)){
    const savedCleanses=s.copies?.[key]?.ownedCleanses;
    if(s.copies?.[key]?.ownedCleanseHeld===true)c.ownedCleanseHeld=true;
    if(savedCleanses){
      const r=sourceFor(key),f=healingCleanseField(r),u=findUnit(c.unit);
      const ids=f&&u?JSON.parse(forkValue(u,key,f)):[];
      const rows=ids.map(id=>[id,savedCleanses[id]]);
      if(ids.length&&Object.keys(savedCleanses).length===ids.length&&rows.every(([id,row])=>validOwnedCleanse(c,id,row)))
        c.ownedCleanses=Object.fromEntries(rows);
      else {c.ownedCleanseHeld=true;reviewLoadIssues.push({unit:c.unit,key,kind:'attachment'});}
    }
    const order=s.copies?.[key]?.effectOrder;
    if(order){
      if(validEffectOrder(sourceFor(key),order))c.effectOrder=order;
      else reviewLoadIssues.push({unit:c.unit,key,kind:'effectOrder'});
    }
    const rm=s.copies?.[key]?.effectRemoval;
    if(!rm)continue;
    const proposal={lane:rm.lane,index:rm.index,before:rm.before},u=findUnit(c.unit);
    if(u&&validEffectRemoval(u,key,proposal))c.effectRemoval=proposal;
    else if(u)reviewLoadIssues.push({unit:c.unit,key,kind:'attachment'});
  }
  for(const [key,c] of Object.entries(copies))if(c.attachments?.length){
    const u=findUnit(c.unit),scan=scanAttachments(u,key);
    c.attachments=scan.good;
     if(scan.bad.length)reviewLoadIssues.push({unit:c.unit,key,kind:'attachment'});
   }
   for(const [key,c] of Object.entries(copies)){
     const saved=s.copies?.[key]?.mixedEffectOrder;
     if(!saved)continue;
     const r=sourceFor(key);
     if(typeof saved==='object'&&!Array.isArray(saved)&&Object.entries(saved).every(([lane,list])=>validMixedLane(c,r,lane,list)))c.mixedEffectOrder=saved;
     else reviewLoadIssues.push({unit:c.unit,key,kind:'effectOrder'});
   }
}catch{phaseStatus='No readable saved draft for this source revision.';}
}
function stage(k,path,value,recordUndo=true,transaction=null){
 if(!isTestTarget(unit,k))return false;
 const r=sourceFor(k),f=r?.fields.find(x=>fieldsKey(x.path)===fieldsKey(path));
 if(!f||copies[k].effectRemoval?.lane===path[0]||!allowed(unit,k,f,value)||!allowForkField(unit,k,f,value))return false;
 if(!allowedCombination(unit,k,r,f,value,transaction))return false;
 if(r.table==='Buff'&&path[0]==='rate'&&(value<0||value>100)&&
    Object.values(copies).some(c=>c.unit===unit.id&&c.attachments?.some(a=>a.to===k&&a.localCustom)))return false;
 const id=entryKey(unit.id,k,path);
 if(recordUndo&&draft[id]?.after!==value&&(draft[id]||value!==f.before||f.legacyPath&&draft[entryKey(unit.id,k,f.legacyPath)]))rememberUndo();
 if((f.hitTakenRamp||f.nativeCounter)&&f.legacyPath)delete draft[entryKey(unit.id,k,f.legacyPath)];
 if(f.nativeCounter&&f.counterPart==='cap'&&value===0){
   const bonus=r.fields.find(x=>x.nativeCounter===f.nativeCounter&&x.counterPart==='bonus');
   if(bonus){delete draft[entryKey(unit.id,k,bonus.path)];if(bonus.legacyPath)delete draft[entryKey(unit.id,k,bonus.legacyPath)];}
 }
 if(f.nativeCounter&&f.counterPart==='bonus'){
   const cap=r.fields.find(x=>x.nativeCounter===f.nativeCounter&&x.counterPart==='cap');
   if(!(cap&&(transaction?.get(fieldsKey(cap.path))?.value??forkValue(unit,k,cap)))){delete draft[id];return true;}
 }
 if(path[0]===hitTakenCapPath&&value===0){
   const bonus=r.fields.find(x=>x.path[0]===hitTakenBonusPath);
   if(bonus){delete draft[entryKey(unit.id,k,bonus.path)];if(bonus.legacyPath)delete draft[entryKey(unit.id,k,bonus.legacyPath)];}
 }
 if(path[0]===hitTakenBonusPath){
   const cap=r.fields.find(x=>x.path[0]===hitTakenCapPath);
   const current=cap&&(transaction?.get(fieldsKey(cap.path))?.value??forkValue(unit,k,cap));
   if(!current){delete draft[id];return true;}
 }
 if(value===f.before)delete draft[id];
 else draft[id]={unit:unit.id,key:k,path,before:f.before,after:value};
 if(isTriggerPath(path))syncConditionPair(k,value===f.before?undefined:value);
 return true;
}
function copyIsContextual(k){
 const c=copies[k];
 return Boolean(c&&(c.externalFor||c.externalSkillFor||c.effectSlotFor||
   Object.values(copies).some(owner=>owner.unit===c.unit&&owner.attachments?.some(a=>a.to===k))));
}
function linkedSourceDraft(source){
 const k=formRecord(source);
 return isTestTarget(unit,k)&&copies[k]?.source===source?k:'';
}
function standaloneSourceCopies(source){
 return Object.keys(copies).filter(k=>copies[k].unit===unit.id&&copies[k].source===source&&!copyIsContextual(k));
}
function draftIndexCaption(k){
 if(!copies[k])return '';
 return linkedSourceDraft(copies[k].source)===k?' · TEST':
   copyIsContextual(k)?' · TEST use-specific':' · TEST unassigned';
}
function scopedRecords(){
 if(group==='Copies')return Object.keys(copies).filter(k=>copies[k].unit===unit.id);
 const keys=unit.records.map(source=>linkedSourceDraft(source)||source);
 return [...new Set(keys)].filter(k=>group==='All'||
   (group==='Text'?sourceFor(k)?.fields.some(f=>f.kind==='text'):groupFor(sourceFor(k))===group));
}
function chooseUnit(u){
 formationLaunchFeedback();
 unit=u;assignedSetJob='';assignedSetOrigin='';abilitySkillSetReturn=null;dossierTab='Active Abilities';dossierQuery='';effectTreePath=[];allEffectsScope=false;searchedRecordReveal=null;formPick='';formSearch='';formSeries=u.series;kitPick='';kitFacet='';kitQuery='';jobAdvanced=false;skillAdvanced=false;group='All';key='Unit:'+u.id;editing=false;fieldQuery='';reviewScope='';resetRecordWindow();resetFieldWindow();$('#recordSearch').value='';
 paint();
}
function pick(k){
 if(!validScope(unit,k))return;
 if(!scopedRecords().includes(k))group='All';
 key=k;view='editor';editing=false;fieldQuery='';resetFieldWindow();$('#recordSearch').value='';recordPage=Math.max(0,Math.floor(scopedRecords().indexOf(k)/recordPageSize));paint();
}
function cloneDraft(from,recordUndo=true,write=true){
 const source=copies[from]?.source||from,r=data.records[source];
 if(!r||!copyTables.has(r.table)||!validScope(unit,from))return '';
 const saved=testTargetState();
 let k;
 if(r.table==='UnitAbilityBoard'){
   k=ensureTestTarget(unit,source);
   if(!isTestTarget(unit,k)){restoreTestTargetState(saved);return '';}
 }else k=allocateTestCopy(unit,source);
 if(!k){restoreTestTargetState(saved);return '';}
 if(k!==from)for(const d of Object.values(draft).filter(d=>d.unit===unit.id&&d.key===from)){
   if(!stage(k,d.path,d.after,false)){restoreTestTargetState(saved);return '';}
 }
 if(k!==from&&copies[from]?.attachments?.length){
   const add=scanAttachments(unit,k,copies[from].attachments);
   if(add.bad.length){restoreTestTargetState(saved);return '';}
   copies[k].attachments=add.good;
 }
 if(recordUndo&&saved!==testTargetState())pushTestUndo(saved);
 if(write)persist();return k;
}

function customCopyRemovalPlan(k){
 const copy=copies[k];if(!copy)return null;
 const own=[],incoming=[];
 for(const [entry,d] of Object.entries(draft)){
   if(d.key===k)own.push(entry);
   else if(d.after===k)incoming.push([entry,d]);
 }
 const v=variants[copy.unit],unitVariant=Boolean(v?.key===k);
 const attached=Object.entries(v?.kit||{}).filter(([,value])=>value===k);
 return {copy,own,incoming,unitVariant,attached};
}
function showCustomCopyRemoval(k){
 if(Object.values(copies).some(c=>c.attachments?.some(e=>e.to===k))){
   status('This TEST copy is attached to an ability. Discard the added link in Review first.',true);return;
 }
 const plan=customCopyRemovalPlan(k);if(!plan)return;
 const r=sourceFor(k),u=findUnit(plan.copy.unit),dialog=el('dialog',undefined,'copy-removal');
 const title=el('h2','Remove custom record?');title.id='copyRemovalTitle';dialog.setAttribute('aria-labelledby',title.id);
 dialog.append(title,el('p',recordPresentation(r,u).name+' · TEST draft'));
 dialog.append(el('p','Only this browser draft is affected. No original game records will be removed.','sub'));
 const affected=el('ul');
 if(plan.own.length)affected.append(el('li',plan.own.length+' edit'+(plan.own.length===1?'':'s')+' on this copy will be discarded.'));
 for(const [,d] of plan.incoming){
   const from=sourceFor(d.key);
   const f=from?.fields.find(f=>fieldsKey(f.path)===fieldsKey(d.path));
   const label=(from?.table==='Unit'&&f?skillAssignmentLabel(f):null)||f?.name||'Linked field';
   const name=f?.kind==='reference'?referenceText(f.target,d.before,u).name:'the original value';
   affected.append(el('li',recordPresentation(from,u).name+' · '+label+' will return to '+name+'.'));
 }
 if(plan.attached.length)affected.append(el('li','This kit slot will return to its original assignment.'));
 if(plan.unitVariant)affected.append(el('li','This unit’s TEST slot will return to the original unit. Other custom records will be kept.'));
 if(affected.children.length)dialog.append(affected);
 const actions=el('div',undefined,'bar');
 const cancel=button('Cancel',()=>dialog.close());
 actions.append(cancel,button('Remove browser copy',()=>{
   const current=customCopyRemovalPlan(k);if(!current){dialog.close();return;}
   rememberUndo();
   for(const id of current.own)delete draft[id];
   for(const [id] of current.incoming)delete draft[id];
   const v=variants[current.copy.unit];
   if(current.unitVariant){
      delete variants[current.copy.unit];
      for(const slot of formation)if(slot?.id===current.copy.unit&&slot.test)slot.test=false;
   }else if(v){
     for(const [source] of current.attached)delete v.kit[source];
     for(const [source,to] of Object.entries(v.linkPlan?.roots||{}))if(to===k)delete v.linkPlan.roots[source];
     for(const [id,edge] of Object.entries(v.linkPlan?.edges||{}))if(edge.owner===k||edge.to===k)delete v.linkPlan.edges[id];
   }
   delete copies[k];
   if(key===k){key=current.copy.source;group='All';editing=false;resetFieldWindow();}
   if(kitPick===k)kitPick=current.copy.source;
   if(formPick===k)formPick=current.copy.source;
   persist();dialog.close();status('Custom browser record removed. Any linked assignments returned to their originals. Undo is available.');paint();
 }));
 dialog.append(actions);document.body.append(dialog);dialog.onclose=()=>dialog.remove();
 dialog.showModal();cancel.focus();
}

function createCopy(){
 const source=copies[key]?.source||key, r=sourceFor(source);
 if(!r||!copyTables.has(r.table)||!unit.records.includes(source))return;
 const prior=testTargetState();
 const existing=linkedSourceDraft(source),standalone=standaloneSourceCopies(source);
 if(!existing&&standalone.length>1){
   status('Several older unassigned drafts exist. Open TEST records to review them; nothing was merged or copied.',true);return;
 }
 const k=existing||standalone[0]||(forkGraph(unit).has(source)?ensureTestTarget(unit,source):cloneDraft(source,false,false));
 if(!k){restoreTestTargetState(prior);return;}
 const changed=prior!==testTargetState();
 if(changed){pushTestUndo(prior);persist();}
 group=linkedSourceDraft(source)===k?'All':'Copies';key=k;editing=false;fieldQuery='';resetFieldWindow();
 recordPage=Math.max(0,Math.floor(scopedRecords().indexOf(k)/recordPageSize));
 status(changed?'Opened the new browser-only TEST draft. Original stays read-only.':'Opened the existing TEST draft. No additional record was created.');paint();
}
let existingTestID='',existingTestReview=false,existingTestStatus='';
const existingTestProfile=id=>(data.existingTests||[]).find(u=>u.id===id);
const existingTestStorage=u=>activeEditPack?storeKey+':existing:'+u.id:'workshop:tactician-existing-test:'+draftStorageRevision()+':'+u.id;
const existingTestFields=u=>u.stats||u.hp.map(f=>({...f,stat:'hp',label:'HP'}));
// Keep the historical HP tier keys verbatim; new stat keys are tier:stat.
const existingStatKey=f=>f.stat==='hp'?String(f.tier):f.tier+':'+f.stat;
function readExistingTestChanges(u){
 const raw=localStorage.getItem(existingTestStorage(u));if(!raw)return {};
 let values;
 try{values=JSON.parse(raw);}catch{throw Error('This saved TEST stat draft could not be read. Nothing was changed.');}
 return validateExistingValues(u,values);
}
function validateExistingValues(u,values){
 if(!values||typeof values!=='object'||Array.isArray(values)||Object.keys(values).some(k=>{
   const f=existingTestFields(u).find(f=>existingStatKey(f)===k),line=values[k];
   return !f||!line||line.before!==f.before||!Number.isSafeInteger(line.after)||line.after===f.before||line.after<f.min||line.after>f.max;
 }))throw Error('A saved value no longer matches the pinned TEST record. Nothing was changed.');
 return values;
}
function existingTestPack(u,metadata){
 const values=readExistingTestChanges(u);
 const changes=existingTestFields(u).filter(f=>Object.hasOwn(values,existingStatKey(f))).map(f=>({
   table:'Unit',iname:u.id,field:'/status/'+f.tier+'/'+f.stat,before:f.before,after:values[existingStatKey(f)].after
 }));
 if(!changes.length)throw Error('There are no existing TEST edits to validate.');
 return {title:metadata.title,...(metadata.author?.trim()?{author:metadata.author.trim()}:{}),notes:metadata.notes,changes,new_rows:[],text:[]};
}
function paintExistingTest(container){
 container.replaceChildren();
 const head=el('div',undefined,'panel');
 head.append(el('h2','Edit existing TEST'),el('p','These TEST records already exist in the pinned Tactician’s Studio. Staging changes keeps the exact record ID. This editor does not copy the unit or change the game.','sub'));
 const pick=el('div',undefined,'bar');pick.setAttribute('aria-label','Existing TEST variants');
 for(const profile of data.existingTests||[]){
  const option=button(profile.name,()=>{existingTestID=profile.id;existingTestReview=false;existingTestStatus='';paint();});
  option.title=profile.id;setPressed(option,profile.id===existingTestID);pick.append(option);
 }
 head.append(pick);container.append(head);
 const u=existingTestProfile(existingTestID);
 if(!u){head.append(el('p',existingTestID?'That exact TEST ID is not available for editing. No other unit was selected.':'Choose the exact TEST variant to edit.','note'));return;}
 const box=el('section',undefined,'panel');
 box.dataset.existingTest=u.id;box.append(el('h3',u.name),el('p','Existing Launcher record: '+u.id,'sub'),
   el('p','Raw unit stats before job, board, Dream, or gear bonuses. Abilities, gear, and shared records are read-only here.','sub'));
 const scope=el('details',undefined,'kit-panel'),scopeSummary=el('summary','What can this TEST record edit?'),scopeList=el('ul');
 const stats=[...new Set(existingTestFields(u).map(f=>f.label))];
 scopeList.append(
   el('li','Editable and supported by the local ZIP checker: '+stats.join(', ')+' on native stat tiers.'),
   el('li','Read-only here: job and board bonuses, totals, Dream progression, text, ability and upgrade links, gear, and shared records.'),
   el('li','Not checked here: whether a ZIP applies in-game or preserves owned-unit progression.'));
 scope.append(scopeSummary,scopeList);box.append(scope);
 let persisted;
 try{persisted=readExistingTestChanges(u);}catch(error){box.append(el('p',error.message,'note'));container.append(box);return;}
 const uiStatus=el('p',existingTestStatus,'sub');uiStatus.setAttribute('role','status');
 const notice=el('p','In-game note from Hero: edits to an existing TEST variant retain what’s already on the unit. If an ability disappears, re-equip it in-game. Workbench does not change account data.','sub');
 const actions=el('div',undefined,'bar');
 if(existingTestReview){
   actions.append(button('Back to stats',()=>{existingTestReview=false;paint();}));
   const listing=el('ul');
   for(const f of existingTestFields(u)){
     const change=persisted[existingStatKey(f)];
     if(change)listing.append(el('li','Raw '+f.label+', tier '+(f.tier+1)+': '+f.before+' → '+change.after));
   }
   box.append(el('h4','Review existing TEST edits'),actions,listing,uiStatus,notice);
   if(!activeEditPack)renderReviewZip(box,u,[],[],[],{force:true,compile:metadata=>existingTestPack(u,metadata),capture:()=>localStorage.getItem(existingTestStorage(u))});
 }else{
   const form=el('form'),fields=el('div'),inputs=new Map(),stamp=localStorage.getItem(existingTestStorage(u));
   const statFields=existingTestFields(u),tiers=[...new Set(statFields.map(f=>f.tier))].sort((a,b)=>a-b);
   for(const [idx,tier] of tiers.entries()){
     const step=el('details',undefined,'kit-panel'),summary=el('summary','Tier '+(tier+1)+(idx===tiers.length-1?' · Highest source tier':''));
     const grid=el('div',undefined,'kit-fields');
     const group=statFields.filter(f=>f.tier===tier);
     step.open=idx===0||group.some(f=>Object.hasOwn(persisted,existingStatKey(f)));
     for(const f of group){
       const key=existingStatKey(f),label=el('label',undefined,'sub'),input=el('input');
       input.name=f.stat+f.tier;input.type='number';input.required=true;input.min=f.min;input.max=f.max;input.step='1';
       input.setAttribute('aria-label','Raw '+f.label+', tier '+(f.tier+1));
       input.value=persisted[key]?.after??f.before;
       label.append(el('span','Raw '+f.label+', tier '+(f.tier+1)),input,el('small','Original '+f.before,'sub'));
       grid.append(label);inputs.set(key,input);
       input.addEventListener('invalid',()=>{step.open=true;});
     }
     step.append(summary,grid);fields.append(step);
   }
   const save=el('button','Save to existing TEST draft');save.type='submit';
   const review=button('Review existing TEST edits',()=>{existingTestReview=true;existingTestStatus='';paint();});
   review.disabled=!Object.keys(persisted).length;
   actions.append(save,review);form.append(fields,actions,uiStatus);
   form.addEventListener('submit',event=>{
     event.preventDefault();
     const next={};
     for(const f of statFields){const key=existingStatKey(f),input=inputs.get(key),n=input.valueAsNumber;
       if(!Number.isSafeInteger(n)||n<f.min||n>f.max){uiStatus.textContent='Check '+f.label+' at tier '+(f.tier+1)+': expected a whole number in the observed range.';return;}
       if(n!==f.before)next[key]={before:f.before,after:n};
     }
     try{
       if(localStorage.getItem(existingTestStorage(u))!==stamp){uiStatus.textContent='This TEST draft changed in another tab. Reopen before saving.';return;}
       localStorage.setItem(existingTestStorage(u),JSON.stringify(next));
       existingTestStatus='Saved browser draft for '+u.id+'. Same TEST ID; no copy created.';paint();
       $('#existingTestPanel button[type=submit]')?.focus({preventScroll:true});
     }catch{uiStatus.textContent='Browser storage is unavailable. Nothing was saved.';}
   });
   box.append(form,notice);
 }
 container.append(box);
}

function paint(){
 if(document.body.dataset.workbenchView!==view){
   document.body.dataset.workbenchView=view;
   if(view==='review'){
     document.body.dataset.mobileReviewUnits='closed';document.body.dataset.mobileReviewPacks='closed';
     for(const b of document.querySelectorAll('[data-mobile-review-toggle]'))b.setAttribute('aria-expanded','false');
   }
 }
 try{sessionStorage.setItem(workbenchViewKey,view);}catch{}
 const toolbar=$('.toolbar'),actions=$('.actions');
 if(actions&&actions.parentElement!==toolbar)toolbar.append(actions);
 const unitBar=$('#units');unitBar.hidden=view==='existing-test';
 let existingButton=$('#existingTestTab'),existingPanel=$('#existingTestPanel');
 if(!existingButton){
   existingButton=button('Edit existing TEST',()=>{view='existing-test';paint();});existingButton.id='existingTestTab';
   $('#views').append(existingButton);
   existingPanel=el('section',undefined,'kit-panel');existingPanel.id='existingTestPanel';
   $('#kit').after(existingPanel);
 }
 existingButton.hidden=!data.existingTests?.length;
 setPressed(existingButton,view==='existing-test');existingPanel.hidden=view!=='existing-test';
 if(!unitBar.firstElementChild)for(const u of data.units){const b=button(u.name+(u.id.endsWith('SPRT')?' · INTERGRADE':''),()=>chooseUnit(u));b.dataset.unit=u.id;unitBar.append(b);}
 if(data.roster&&!document.querySelector('#rosterNames'))unitBar.append(rosterPicker());
 for(const b of unitBar.querySelectorAll('[data-unit]'))setPressed(b,b.dataset.unit===unit.id);
 $('#unitTag').textContent=view==='existing-test'?(existingTestProfile(existingTestID)?.name||'Existing TEST units'):unit.name+' · TEST';updateUndo();setPhoneIndex(phoneIndexOpen);
 for(const b of $('#views').querySelectorAll('button'))b.disabled=false;
 const formationLink=$('#formationViewLink');
 formationLink.disabled=view==='existing-test';
 formationLink.onclick=openFormationFromWorkbench;
 formationLink.title=view==='existing-test'?'Select a supported unit in Kit editor first.':
   variants[unit.id]?'Open the selected unit’s saved TEST draft in a new Builder tab.':'Open the selected Original unit in a new Builder tab.';
 formationLink.title=view==='existing-test'?'Select a supported unit in Kit editor first.':'Open Formation in Workbench.';
 setPressed(formationLink,view==='formation');
 let formationPanel=$('#workbenchFormationPanel');
 if(!formationPanel){formationPanel=el('section');formationPanel.id='workbenchFormationPanel';$('#kit').after(formationPanel);}
 formationPanel.hidden=view!=='formation';
 if(view!=='formation')leaveInlineFormation();
 $('#kitTab').onclick=()=>{view='kit';paint()};
 $('#recordsTab').onclick=()=>{view='editor';paint()};$('#reviewTab').onclick=()=>{view='review';paint()};$('#sourceTab').onclick=()=>{view='source';paint()};
 $('#reviewTab').textContent=workbenchReviewTabLabel();
 [['kit','#kitTab','#kit'],['editor','#recordsTab','#editor'],['review','#reviewTab','#review'],['source','#sourceTab','#sourceView']].forEach(([v,b,s])=>{setPressed($(b),view===v);$(s).hidden=view!==v;});
 if(view==='formation'){void mountInlineFormation(formationPanel,unit);return;}
 if(view==='existing-test'){paintExistingTest(existingPanel);return}
 if(view==='kit'){paintKit();return}
 if(view==='review'){paintReview();return}if(view==='source'){paintSource();return}
 const g=$('#groups');g.replaceChildren();
 const available=new Set(['All','Text',...unit.records.map(k=>groupFor(sourceFor(k)))]);if(Object.values(copies).some(c=>c.unit===unit.id))available.add('Copies');
 for(const cat of groupOrder.filter(c=>available.has(c))){const b=button(cat,()=>{group=cat;editing=false;fieldQuery='';resetRecordWindow();resetFieldWindow();key=scopedRecords()[0]||null;paint()});setPressed(b,cat===group);g.append(b);}
 paintList();paintDetail();
}
function paintList(){
 const search=$('#recordSearch'),q=search.value.trim().toLowerCase(),list=$('#recordList');list.replaceChildren();
 const options=scopedRecords().filter(k=>{const r=sourceFor(k);return matchQuery([recordPresentation(r).name,recordPresentation(r).description,r.id,r.table,groupFor(r),copies[k]?'draft copy':''].join(' '),q)});
 recordPage=Math.max(0,Math.min(recordPage,Math.ceil(options.length/recordPageSize)-1));
 const start=allRecords?0:recordPage*recordPageSize,visible=allRecords?options:options.slice(start,start+recordPageSize);
 for(const k of visible){const r=sourceFor(k);const b=button((r.table==='Skill'&&copies[k]?effectiveSkillText(unit,k,r,'Name'):recordPresentation(r).name)+draftIndexCaption(k),()=>{key=k;editing=false;fieldQuery='';resetFieldWindow();paintDetail();paintList();if(matchMedia('(max-width:730px)').matches){setPhoneIndex(false);$('#detail h2')?.focus({preventScroll:true});}});
  b.dataset.record=k;setPressed(b,k===key);b.append(el('small',recordTypeNames[r.table]||r.table));b.title=recordPresentation(r).description;list.append(b);}
 $('#recordCount').textContent=options.length?(start+1)+'–'+(start+visible.length)+' of '+options.length+(q?' matching records':' records'):'0 matching records';
 pager($('#recordPager'),options.length,recordPageSize,recordPage,allRecords,n=>{recordPage=n;paintList();$('#recordPager button:not([disabled])')?.focus({preventScroll:true});},()=>{allRecords=!allRecords;recordPage=0;paintList();},'record');
 if(!options.length)list.append(el('p','No matches in this unit and category.','sub'));
}
function paintDetail(){
 const panel=$('#detail');panel.replaceChildren();
 if(group==='Text'&&!data.localeProvenance?.bundle){
  const local=el('div');local.append(el('h2','English text'),el('p',data.localeNote,'note'),el('p','Launcher unit label: '+unit.name+' · '+unit.id,'sub'));panel.append(local);return;
 }
 const r=sourceFor(key);
 const currentFields=r?.fields.filter(f=>group==='Text'?f.kind==='text':f.kind!=='text')||[];
 if(!r||!validScope(unit,key)){panel.append(el('h2','Choose a record'),el('p','No record selected in this category.','sub'));return;}
 const wrap=el('div',undefined,'head dev-pane-heading'),info=el('div');
 info.append(el('div',recordTypeNames[r.table]||r.table,'kicker'),el('h2',recordPresentation(r).name),el('code',r.id));
 const title=info.querySelector('h2');title.className='detail-target';title.tabIndex=-1;
 const tools=el('div',undefined,'bar');
 const linked=linkedSourceDraft(r.table+':'+r.id), historical=Boolean(copies[key]&&linked&&linked!==key&&!copyIsContextual(key));
 if(historical)editing=false;
 const edit=button(editing?'Done editing':'Edit TEST draft',()=>{editing=!editing;paintDetail()});edit.className='primary';edit.disabled=!currentFields.length||historical;
 tools.append(edit);
 if(copyTables.has(r.table)&&key!==linked)tools.append(button(linked?'Open linked TEST draft':'Open or create TEST draft',createCopy));
 if(historical)info.append(el('p','Older unassigned draft. Open the linked draft for editing; this record has not been merged or deleted.','sub'));
 if(copies[key])tools.append(button('Remove TEST copy',()=>showCustomCopyRemoval(key)));
 wrap.append(info,tools);panel.append(wrap);
 const band=el('div',undefined,'raw-ability-band');
 const refreshChips=()=>{
   if(r.table!=='Skill')return;
   const chips=abilityRecordChips(formRecord(key),r);
   band.replaceChildren(chips);band.hidden=!chips.childElementCount;
 };
 if(r.table==='Skill'){panel.append(band);refreshChips();}
 const scope=el('p',copies[key]?'Copy source: '+r.id+' · draft ID only. Original stays read-only.':
  'Archive values stay read-only. Edits are scoped to '+unit.name+' (TEST).','note');
 panel.append(scope);recordIntro(panel,r);
 if(r.incomingCount>1)panel.append(el('p',r.incomingCount+' source rows reference this ID across indexed Tactician tables. This is not a complete game dependency count.','sub'));
 if(unit.id==='UN_FF7_P_TIFA'&&data.pilot.length===2&&key==='Unit:'+unit.id){
  const p=button('Preview both Omnistrike range records',()=>{
    const picks=data.pilot.filter(x=>sourceFor(x.record)?.fields.some(f=>fieldsKey(f.path)===fieldsKey(x.path)&&allowed(unit,x.record,f,x.after)));
    if(picks.length!==2){status('The Launcher bounds did not validate both range records. No draft staged.',true);return}
    const saved=testTargetState(),target=ensureTestTarget(unit,'Unit:'+unit.id);
    if(!target||!stageTifaLinkedRange(variants[unit.id])){restoreTestTargetState(saved);return;}
    if(undoStack.length)undoStack[undoStack.length-1]=saved;
    view='review';paint();
  });const bar=el('div',undefined,'bar');bar.append(p);panel.append(bar);
 }
 const links=el('details'),summary=el('summary','Linked records and source checks');links.append(summary);
 const known=r.links.filter(k=>validScope(unit,k));
 const xs=el('div',undefined,'links');for(const k of known){const ref=sourceFor(k),p=recordPresentation(ref),b=button(p.name,()=>pick(k));b.title=p.description||p.context;xs.append(b);}
 if(!known.length)xs.append(el('span','No linked rows in this unit scope.','sub'));
 links.append(xs);
 if(r.missing.length){const ul=el('ul');for(const [field,id] of r.missing)ul.append(el('li',field+' → '+id+' not found in indexed Launcher tables'));links.append(ul)}
 else links.append(el('p','No unresolved references among the indexed combat tables.','good'));
 if(r.table==='UnitAbilityBoard')links.append(el('p','Board nodes and JP are from this exact unit. Copying or assigning another element’s cost tables is not supported.','sub'));
 if(r.table==='Buff')links.append(el('p',known.some(x=>sourceFor(x).table==='BuffCustomCondition')?'Matching BuffCustomCondition found.':'No matching custom condition row in the indexed source; this does not establish that one is required.','sub'));
 if(r.table==='SkillExc')links.append(el('p','SkillExc record shown with its exact ID. Distance or conditional changes remain unverified until orphenlegato’s checker runs.','sub'));
 panel.append(links);
 if(currentFields.length) {
   const search=el('input');search.type='search';search.id='fieldSearch';search.setAttribute('aria-label','Filter editable fields');search.placeholder='Filter fields or node number';search.value=fieldQuery;
   const items=el('div'),fieldCount=el('p',undefined,'sub field-legend'),pages=el('div',undefined,'bar list-tools');pages.setAttribute('aria-label','Field pages');
   const render=()=>{items.replaceChildren();
    const header=el('div',undefined,'kv small');for(const s of ['Field','Source','TEST draft','Observed'])header.append(el('span',s));items.append(header);
    const fields=currentFields.filter(f=>matchQuery([f.name,f.path.join('.')].join(' '),fieldQuery));
    fieldPage=Math.max(0,Math.min(fieldPage,Math.ceil(fields.length/fieldPageSize)-1));
    const start=allFields?0:fieldPage*fieldPageSize,visible=allFields?fields:fields.slice(start,start+fieldPageSize);
    fieldCount.textContent=fields.length?(start+1)+'–'+(start+visible.length)+' of '+fields.length+' fields':'No matching editable fields';
    pager(pages,fields.length,fieldPageSize,fieldPage,allFields,n=>{fieldPage=n;render();pages.querySelector('button:not([disabled])')?.focus({preventScroll:true});},()=>{allFields=!allFields;fieldPage=0;render();},'field');
    for(const f of visible){
     const row=el('div',undefined,'kv');const col=el('span',f.name);col.append(el('small',f.path.join('.')));
     const prior=draft[entryKey(unit.id,formRecord(key),f.path)];row.append(col,el('span',f.kind==='reference'?referenceText(f.target,f.before).name:f.before));
     if(editing){
      const input=el(['choice','reference','preset'].includes(f.kind)?'select':f.kind==='text'?'textarea':'input');
      if(f.kind==='reference'){
        for(const r of refOptions(unit,f,key)){const p=referenceText(f.target,r.id),o=el('option',p.name);o.title=p.description;o.value=r.id;input.append(o);}
      }else if(f.kind==='choice'){for(const value of f.choices){const o=el('option',value);o.value=value;input.append(o);}input.disabled=f.choices.length<2;}
      else if(f.kind==='preset'){presetOptions(input,f);}
      else if(f.kind==='text'){input.rows=4;input.maxLength=12000;input.required=true;input.className='locale-input';}
      else{input.type='number';input.step='1';input.min=f.min;input.max=f.max;input.required=true;}
      input.value=prior?.after??f.before;input.setAttribute('aria-label',f.name);
      input.onchange=()=>{if(!input.value.trim()||!input.checkValidity()||!stageTestEdit(key,f.path,['reference','text','preset'].includes(f.kind)?input.value:f.kind==='choice'?Number(input.value):input.valueAsNumber)){input.value=kitEditVal(key,f);status('Rejected: '+f.name+' does not match the observed Launcher range or an eligible linked record.',true);return;}persist();updateUndo();$('#reviewTab').textContent=workbenchReviewTabLabel();refreshChips();status('Saved browser-only TEST draft. Source row unchanged.');};
      row.append(input);
     }else row.append(el('span',f.kind==='reference'?referenceText(f.target,prior?.after??f.before).name:prior?.after??f.before,prior?'good':'sub'));
     if(f.kind==='text')row.classList.add('locale-row');
     row.append(el('small',f.kind==='text'?f.table:f.kind==='reference'?f.target+' · existing':['choice','preset'].includes(f.kind)?'Observed Launcher choices':f.min===f.max?String(f.min):f.min+' to '+f.max));items.append(row);
    }
    if(!fields.length)items.append(el('p','No field matches. Raw source remains below.','sub'));
   };
   search.oninput=()=>{fieldQuery=search.value;resetFieldWindow();render()};panel.append(search,fieldCount,items,pages);render();
 }else panel.append(el('p','This record is source reference only. There are no supported editable fields here.','note'));
 const raw=el('details');raw.append(el('summary','View exact Launcher row'),el('pre',JSON.stringify(r.raw,null,2)));panel.append(raw);
}
function reviewHeading(d,r,f){
 const [first,index,last]=d.path;
 if(r.table==='Unit'&&first==='status'&&directUnitLabels.has(last))return 'Raw '+directUnitLabels.get(last)+' · tier '+(index+1);
 if(r.table==='Unit'&&f)return skillAssignmentLabel(f)||f.name;
 if(r.table==='Buff'){
   if(first==='$trigger')return 'Status trigger and custom condition';
   if(first==='$effect')return 'Effect profile';
   if(/^val\d+$/.test(first)){
     for(const n of effectLanes(r)){
       const a='val'+n,b=a+'1';
       if(first===a||first===b)return (effectLaneName(r,n)||'Effect '+n)+' · '+(first===a?'first':'second')+' source value';
     }
     return 'Recorded effect value';
   }
   if(/^id\d+$/.test(first))return 'Linked action';
 }
 if(r.table==='Skill'){
   if(first==='s_buffs'||first==='t_buffs')return (first==='s_buffs'?'Self':'Target')+' effect '+(index+1);
   if(f?.kind==='choice')return abilityChoiceFields[first]||'Recorded ability setting';
   if(f?.target==='SkillExc')return 'Ability extension';
   if(abilityPowerOffset(r,f)||abilityVerifiedNativeLabels[first])return abilityField(r,f).name;
 }
 if(r.table==='SkillExc'&&first==='targetBuff')return 'Target effect '+(index+1);
 if(r.table==='SkillExc'&&f?.target==='Skill')return 'Linked action';
 return f?.name||'Recorded value';
}
function reviewRecordName(k,u){
 const r=sourceFor(k);if(!r)return 'Unresolved record';
 const p=recordPresentation(r,u);
 if(r.table==='Skill'&&copies[k])return effectiveSkillText(u,k,r,'Name');
 if(r.table==='Buff'){
   const families=[...new Set(effectLanes(r).map(n=>effectLaneName(r,n)).filter(Boolean))];
   if(families.length)return families.join(' / ');
 }
 return p.name;
}
function reviewValue(d,r,f,value,u){
 if(f?.path[0]===nativeAdditionalPath){const cfg=nativeAdditionalConfig(r,value);return !cfg?'Unresolved native action':cfg.clear?'None':cfg.proof.name+' - '+(100+cfg.initial)+'% to '+(100+cfg.maximum)+'% of parent total HP damage';}
 if(f?.path[0]===castTempoPath)return workbenchCastText(JSON.parse(value));
 if(f?.path[0]===gearTriggerPath){const cfg=workbenchGearTriggerConfig(value);return !cfg?'Unresolved triggered record':cfg.none?'No triggered record':u.name+' (TEST) only: '+workbenchGearTriggerText(cfg);}
 if(f?.path[0]===privateBestowedPath){const cfg=workbenchPrivateBestowedConfig(data.nativeItemAttributes,value);return cfg?.none?'No additional passive':cfg?(data.nativeItemAttributes.bestowed[cfg.template].name||data.nativeItemAttributes.bestowed[cfg.template].skill.iname)+' · '+cfg.units.map(id=>id==='$owner'?'This TEST unit':data.nativeItemAttributes.units[id]?.name||id).join(', '):'Unverified bestowed passive';}
 if(f?.path[0]===privateEquipConditionPath){const cfg=workbenchPrivateEquipConfig(data.nativeItemAttributes,value);return cfg?cfg.source+' · '+(cfg.jobs?.length??'No')+' main-job list / '+(cfg.units?.length??'No')+' named-unit list':'Unknown restriction';}
 if(f?.path[0]===rawTargetingPath&&validRawTargeting(value))return targetingSummary(r,JSON.parse(value));
 if(f?.nativeAbilityPreset||[castAnchorPath,targetingTemplatePath,protectiveCastPath,damageElementPath].includes(f?.path?.[0]))return f.choices.find(o=>o.value===value)?.label||'Original native setting';
 if(f?.kind==='reference'){
   const c=copies[value],k=c?value:f.target+':'+value;
   return reviewRecordName(k,u)+(c?' (TEST copy)':' (original)');
 }
 if(f?.kind==='preset'){
   if(f.path[0]==='$piercing')return value===f.before?'Off — selected tile only':'On — hit through targets';
   const x=JSON.parse(value),n=f.lane;
   if(n){
     const type=x['type'+n],name=effectLaneName(r,n,type,x['calc'+n])||'Recorded effect profile';
     return name+' · '+[x['val'+n],x['val'+n+'1']].filter(Number.isFinite).join(' / ');
   }
   return (value===d.before?'Original trigger':'Selected trigger')+(x.companion?' · Includes matching condition':'');
 }
 if(f?.buffEnum)return buffEnumLabel(f,value);
 if(f?.kind==='choice')return r.table==='Skill'?abilityChoiceText(r,f,value):'Recorded option '+(f.choices.indexOf(value)+1);
 if(Number.isFinite(value)){
   const field=d.path[0];
   if(abilityPowerOffset(r,f))return (100+value)+'% damage modifier';
   if(r.table==='Skill'&&d.path.length===1){
     if(field==='cost_ap'||field==='cost_mp')return value+(field==='cost_ap'?' AP':' TP');
     if(field==='count')return value+(value===1?' use':' uses');
     if(field==='combo_num')return value+(value===1?' hit':' hits');
     if(field==='hp_cost'&&knownOwnHpCost(r))return value+'% of own max HP';
     if(['range_l','range_h','eff_l','eff_h'].includes(field))return value+(value===1?' tile':' tiles');
   }
   if(r.table==='Buff'&&d.path.length===1){
     const lanes=effectLanes(r);
     const unitSpec=n=>effectValueSpec(r.raw['type'+n],r.raw['calc'+n]);
     if(field==='rate'&&lanes.length===1&&unitSpec(lanes[0])?.chance)return value+'% base chance';
     if(field==='turn'&&value>0)return value+(value===1?' turn':' turns');
     for(const n of lanes){
       if(field!=='val'+n&&field!=='val'+n+'1')continue;
       const spec=unitSpec(n);
       if(spec&&!spec.chance&&!spec.operation)return (spec.signed&&value>0?'+':'')+value+spec.suffix;
     }
   }
   if(r.table==='Unit'&&d.path[0]==='status'&&directUnitLabels.has(d.path[2]))return String(value);
   return value+' (raw)';
 }
 return typeof value==='string'?value:format(value);
}
function reviewValues(before,after){
 const vals=el('div',undefined,'review-values');
 const pair=(label,value)=>{
   const stack=el('div',undefined,'review-value');
   stack.append(el('small',label),el('strong',value));return stack;
 };
 vals.append(pair('Before',before),el('span',' → ','review-arrow'),pair('After',after));
 return vals;
}
function reviewTechnical(fields){
 const d=el('details',undefined,'review-technical');d.append(el('summary','Technical details'));
 const list=el('dl');
 for(const [label,value] of fields)if(value!==undefined&&value!==''){list.append(el('dt',label),el('dd',typeof value==='string'?value:format(value)));}
 d.append(list);return d;
}
function checkedTestPlan(v){
 const P=v?.linkPlan;if(!P||typeof P!=='object')return {roots:{},edges:{}};
 const roots={},edges={};
 for(const [from,to] of Object.entries(P.roots||{}).slice(0,300))
   if(data.records[from]&&/^copy:\d+$/.test(to))roots[from]=to;
 for(const e of Object.values(P.edges||{}).slice(0,500)){
   if(!e||!/^copy:\d+$/.test(e.owner)||!/^copy:\d+$/.test(e.to)||!Array.isArray(e.path)||e.path.length>8||!e.path.every(p=>typeof p==='string'||Number.isSafeInteger(p)))continue;
   edges[fieldsKey([e.owner,e.path])]={owner:e.owner,path:e.path,to:e.to,ownerSource:data.records[e.ownerSource]?e.ownerSource:null,targetSource:data.records[e.targetSource]?e.targetSource:null};
 }
 return {roots,edges};
}
function expectTestBinding(v,source,copy){
 const plan=v.linkPlan||(v.linkPlan={roots:{},edges:{}});plan.roots[source]=copy;
}
function expectTestEdge(v,owner,f,to){
 const plan=v.linkPlan||(v.linkPlan={roots:{},edges:{}});
 plan.edges[fieldsKey([owner,f.path])]={owner,path:f.path,to,ownerSource:copies[owner]?.source||null,targetSource:copies[to]?.source||null};
}
function effectiveTestRef(u,owner,f){
 const value=forkValue(u,owner,f);
 return {value,key:typeof value==='string'&&value.startsWith('copy:')?value:f.target+':'+value};
}
function legacyTifaLinkChecks(u,v){
 if(u.id!=='UN_FF7_P_TIFA'||!v)return false;
 return (data.pilot||[]).length===2&&data.pilot.every(p=>{
   const k=v.kit[p.record]||p.record;
   return draft[entryKey(u.id,k,p.path)]?.after===p.after;
 });
}
function reviewTestLinks(u){
 const v=variants[u.id],plan=checkedTestPlan(v),issues=[],unique=new Set(),check=new Set(),visited=new Set(),live=new Set();
 let shared=0;
 function issue(type,label,detail,key){
   const token=fieldsKey([type,label,detail]);if(!unique.has(token)){unique.add(token);issues.push({type,label,detail,key});}
 }
 const safe=k=>validScope(u,k);
 const name=k=>safe(k)?reviewRecordName(k,u):'Required record';
 for(const warning of reviewLoadIssues.filter(w=>w.unit===u.id&&w.kind!=='condition'))issue('missing',name(warning.key)+' · saved link was skipped','It could not be restored against the available TEST records.',warning.key);
 if(v&&!safe(v.key))issue('missing','TEST unit is missing','Create or restore this unit’s TEST copy.');
 const full=fullForkStats(u);
 if(full?.missing.length)issue('missing','Full TEST copy is incomplete',full.missing.length+' copied records or links could not be resolved. Restore them before using this draft.',v.key);
 if(legacyTifaLinkChecks(u,v)){
   const S=x=>'Skill:SK_FF7_'+x,board='UnitAbilityBoard:'+u.id;
   const normal=S('TIFA_M_2'),up=S('TIFA_M_2_B'),base=S('TIFA_S_2'),ex=S('EC_TIFA_C_02'),enh=ex+'B';
   const rows=[[board,[base,normal,ex]],[ex,[base,enh]],[base,[normal,up]],[enh,[normal,up]]];
   for(const [origin,targets] of rows){
     for(const src of [origin,...targets])if(!v.kit[src]&&!plan.roots[src])issue('missing',name(src)+' needs a TEST copy','Restage the linked Omnistrike test to restore this assignment.',src);
     for(const src of targets){
       const owner=v.kit[origin],to=v.kit[src],f=sourceFor(origin)?.fields.find(x=>x.kind==='reference'&&('Skill:'+x.before)===src);
       if(owner&&to&&f&&!plan.edges[fieldsKey([owner,f.path])])plan.edges[fieldsKey([owner,f.path])]={owner,path:f.path,to,ownerSource:origin,targetSource:src};
     }
   }
 }
 for(const [src,expected] of Object.entries(plan.roots)){
   const actual=v?.kit[src];
   if(actual!==expected||!safe(expected)||copies[expected]?.source!==src)
     issue('missing',name(src)+' is not assigned to its TEST copy','The intended TEST kit assignment is missing or has changed.',src);
 }
 for(const [src,to] of Object.entries(v?.kit||{})){
   if(!safe(to)||copies[to]?.source!==src)issue('missing',name(src)+' has a broken kit assignment','Its TEST copy cannot be resolved.',src);
   if(src.startsWith('UnitAbilityBoard:')&&copies[to]?.iname&&copies[v.key]?.iname&&copies[to].iname!==copies[v.key].iname)
     issue('wrong','TEST board ID does not match the TEST unit ID','The copied board must use the same ID as the copied unit.',to);
 }
 for(const e of Object.values(plan.edges)){
   const owner=e.ownerSource||e.owner,target=e.targetSource||e.to,label=name(owner)+' → '+name(target);
   const f=sourceFor(e.owner)?.fields.find(f=>f.kind==='reference'&&fieldsKey(f.path)===fieldsKey(e.path));
   if(!f||!safe(e.owner)||!copies[e.owner]||!safe(e.to)||!copies[e.to]||e.ownerSource&&copies[e.owner].source!==e.ownerSource||e.targetSource&&copies[e.to].source!==e.targetSource){
     issue('missing',label,'A required TEST copy or its link field is missing.',safe(e.owner)?e.owner:owner);continue;
   }
   const active=effectiveTestRef(u,e.owner,f);
   if(active.key!==e.to){
     if(!safe(active.key))issue('missing',label,'The current target does not resolve in this unit’s kit.',e.owner);
     else if(!copies[active.key])issue('original',label,'Still points to the original. This link should use the TEST copy.',e.owner);
     else issue('wrong',label,'Points to a different TEST copy than the one staged for this link.',e.owner);
   }
 }
 function walk(k){
   if(!safe(k)||visited.has(k))return;
   visited.add(k);live.add(k);
   const r=sourceFor(k);
   const attached=scanAttachments(u,k);
   if(attached.bad.length)issue('missing',name(k)+' has an unresolved added link','Restore a valid TEST effect or upgrade copied from Launcher.',k);
   for(const edge of attached.good)walk(edge.to);
   for(const f of r.fields.filter(f=>f.kind==='reference')){
     const token=fieldsKey([k,f.path]);if(check.has(token))continue;check.add(token);
     const ref=effectiveTestRef(u,k,f),t=sourceFor(ref.key),edit=draft[entryKey(u.id,k,f.path)];
     if(copies[k]?.externalSkillFor&&!edit&&!copies[ref.key]&&ref.value===f.before&&t?.table===f.target){shared++;continue;}
     if(!safe(ref.key)||t?.table!==f.target||(edit&&!allowed(u,k,f,ref.value))){
       issue('missing',name(k)+' · '+reviewHeading({path:f.path},r,f),'The target is missing or not valid for this link.',k);continue;
     }
     if(!copies[ref.key])shared++;
     // Only follow copied dependencies. Untouched shared originals are not part of the TEST diff.
     if(copies[ref.key])walk(ref.key);
   }
 }
 for(const key of [v?.key,...Object.values(v?.kit||{})])if(key)walk(key);
 const linkedCopies=new Set(live);
 for(const edit of Object.values(draft).filter(x=>x.unit===u.id)){
   const r=sourceFor(edit.key),f=r?.fields.find(x=>fieldsKey(x.path)===fieldsKey(edit.path));
   if(f?.kind==='reference'&&!check.has(fieldsKey([edit.key,f.path])))walk(edit.key);
   if(v&&copies[edit.key]&&!linkedCopies.has(edit.key))issue('unassigned',name(edit.key)+' has edits but is not linked to the TEST kit','The edited copy is not reachable from the TEST unit or its assigned kit.',edit.key);
 }
 return {issues,checked:check.size,shared,required:Object.keys(plan.edges).length};
}
function renderTestLinkCheck(parent,u){
 const whole=fullForkStats(u);
 const a=reviewTestLinks(u),panel=el('section',undefined,'test-link-check');panel.setAttribute('aria-label','TEST link check');panel.dataset.issues=a.issues.length;
 panel.append(el('h4','TEST link check'));
 if(whole)panel.append(el('p',whole.missing.length?'Full copy incomplete: '+whole.missing.length+' unresolved links.':whole.count+' separate TEST records. Shared subjobs remain inherited.','sub'));
 if(a.issues.length){
   const block=el('ul',undefined,'test-link-issues');
   for(const x of a.issues){
     const row=el('li');row.dataset.linkIssue=x.type;row.append(el('strong',x.label),el('p',x.detail,'sub'));
     if(x.key&&validScope(u,x.key))row.append(button('Open record',()=>{if(unit.id!==u.id)chooseUnit(u);kitJump(x.key);}));
     const v=variants[u.id],missing=v?.linkPlan?.roots?.[x.key];
     const stale=x.type==='missing'&&x.detail==='The intended TEST kit assignment is missing or has changed.'&&
       x.key?.startsWith('Skill:')&&missing&&!copies[missing]&&!v.kit[x.key]&&
       !Object.values(draft).some(d=>d.unit===u.id&&(d.key===missing||d.after===missing));
     if(stale){
       const action=button('Clear removed copy link',()=>{
         if(copies[missing]||v.kit[x.key]||v.linkPlan.roots[x.key]!==missing)return;
         rememberUndo();delete v.linkPlan.roots[x.key];
         for(const [id,edge] of Object.entries(v.linkPlan.edges||{}))if(edge.owner===missing||edge.to===missing)delete v.linkPlan.edges[id];
         persist();paint();status(reviewRecordName(x.key,u)+' uses the original again. Other proposals unchanged.');
       });
       action.setAttribute('aria-label','Clear removed copy link for '+reviewRecordName(x.key,u));row.append(action);
     }
     block.append(row);
   }
   panel.append(el('p',a.issues.length+' '+(a.issues.length===1?'issue':'issues')+' to review','note'),block);
 }else panel.append(el('p',a.checked?'No broken TEST links found.':'No TEST references to check yet.','sub'));
 panel.append(el('p',a.checked+' recorded references checked · '+a.required+' required TEST links · '+a.shared+' shared original references kept.','sub'));
 panel.append(el('small','Checks the browser draft only. It does not verify game loading or server approval.'));
 parent.append(panel);
}

function renderConditionPairCheck(parent,u){
 const rows=[];
 let checked=0,without=0;
 for(const [k,c] of Object.entries(copies)){
   if(c.unit!==u.id||sourceFor(k)?.table!=='Buff')continue;
   const chosen=draft[entryKey(u.id,k,['$trigger'])]?.after;
   const expected=pairedCondition(sourceFor(k),chosen),actual=c.conditionPair;
   const issue=(type,detail)=>rows.push({k,type,detail});
   if(expected?.invalid){issue('trigger','The trigger is not a verified Tactician preset.');continue;}
   if(!expected?.required){
     without++;
     continue;
   }
   checked++;
   if(!c.iname||!actual){issue('missing','The TEST copy is missing its matching custom condition.');continue;}
   if(actual.iname!==c.iname){issue('id','The custom condition must use the copied effect’s TEST ID, not the original or donor ID.');continue;}

 }
 const edits=Object.values(draft).filter(x=>x.unit===u.id&&!copies[x.key]&&isTriggerPath(x.path));
 for(const edit of edits)rows.push({k:edit.key,type:'original',detail:'The trigger edit is on an original record. Use an effect copy so it can carry the correct TEST condition.'});
 for(const w of reviewLoadIssues.filter(x=>x.unit===u.id&&x.kind==='condition')){
   if(!draft[entryKey(u.id,w.key,['$trigger'])])rows.push({k:w.key,type:'trigger',detail:'A saved trigger edit was rejected because it did not match an allowed Tactician pair.'});
 }
 const panel=el('section',undefined,'condition-pair-check');panel.setAttribute('aria-label','Condition-pair check');panel.dataset.issues=rows.length;
 panel.append(el('h4','Condition-pair check'));
 if(rows.length){
   panel.append(el('p',rows.length+' '+(rows.length===1?'issue':'issues')+' to review','note'));
   const list=el('ul',undefined,'test-link-issues');
   for(const x of rows){
     const row=el('li');row.dataset.conditionIssue=x.type;
     const scoped=validScope(u,x.k);
     row.append(el('strong',scoped?reviewRecordName(x.k,u):'Saved effect'),el('p',x.detail,'sub'));
     if(scoped)row.append(button('Open effect',()=>{if(unit.id!==u.id)chooseUnit(u);kitJump(x.k);}));
     list.append(row);
   }
   panel.append(list);
 }else panel.append(el('p',checked?'All copied custom conditions match.':'No copied triggers use a custom condition.','sub'));
 panel.append(el('small',checked+' custom '+(checked===1?'pair':'pairs')+' checked; '+without+' copied '+(without===1?'effect needs':'effects need')+' no companion. Browser draft only.'));
 parent.append(panel);
}

const distanceBounds=['reduce_dmg_dist_min','reduce_dmg_dist_max'];
const isDistanceExtension=r=>r?.table==='SkillExc'&&distanceBounds.some(f=>Object.hasOwn(r.raw,f));
function distanceLinkFields(r){
 if(r?.table!=='Buff')return [];
 return r.fields.filter(f=>f.kind==='reference'&&f.target==='SkillExc'&&
   (isDistanceExtension(data.records['SkillExc:'+f.before])||
     (f.path.length===1&&/^id[1-8]$/.test(f.path[0])&&[364,365].includes(r.raw['type'+f.path[0].slice(2)]))));
}
function renderDistanceEffectCheck(parent,u){
 const issues=[],seen=new Set(),pointed=new Set(),plan=checkedTestPlan(variants[u.id]);
 let checked=0,shared=0;
 function issue(type,k,detail){
   const tag=fieldsKey([type,k,detail]);if(seen.has(tag))return;
   seen.add(tag);issues.push({type,k,detail});
 }
 const entries=Object.entries(copies).filter(([,c])=>c.unit===u.id);
 const effects=new Set(entries.filter(([k])=>sourceFor(k)?.table==='Buff').map(([k])=>k));
 for(const e of Object.values(draft))if(e.unit===u.id&&sourceFor(e.key)?.table==='Buff')effects.add(e.key);
 for(const k of effects){
   const r=sourceFor(k),fields=distanceLinkFields(r),bySource=new Map();
   for(let i=1;i<=8;i++){
     const id=r.raw['id'+i];
     if([364,365].includes(r.raw['type'+i])&&typeof id==='string'&&id.startsWith('SKE_')&&!fields.some(f=>f.path.length===1&&f.path[0]==='id'+i))
       issue('missing',k,'Effect slot '+i+' points to an extension that is missing from the Tactician snapshot.');
   }
   for(const f of fields){
     checked++;
     const edge=plan.edges[fieldsKey([k,f.path])],ref=effectiveTestRef(u,k,f),ext=sourceFor(ref.key);
     const slot=/^id[1-8]$/.test(f.path[0])?'effect slot '+f.path[0].slice(2):'the extension link';
     if(reviewLoadIssues.some(w=>w.unit===u.id&&w.key===k&&w.path&&fieldsKey(w.path)===fieldsKey(f.path))){
       issue('skipped',k,'A saved distance link could not be restored. Review the TEST assignment rather than relying on the original.');
     }
     if(!validScope(u,ref.key)||!isDistanceExtension(ext)){
       issue('missing',k,'A distance effect has no usable ability extension for '+slot+'.');continue;
     }
     if(ext.id!==f.before||edge&&ref.key!==edge.to){
       issue('wrong',k,'This distance effect does not point to its intended TEST or original extension for '+slot+'.');
     }
     if(copies[ref.key]){
       pointed.add(ref.key);
       if(!copies[ref.key].iname)issue('missing-id',ref.key,'This copied distance extension has no TEST ID.');
     }else shared++;
     if(!bySource.has(f.before))bySource.set(f.before,new Set());
     bySource.get(f.before).add(ref.key);
   }
   for(const targets of bySource.values())if(targets.size>1)
     issue('split',k,'Effect slots that share one distance extension in Tactician now point to different records.');
 }
 const extensions=new Set([...pointed,...entries.filter(([k])=>isDistanceExtension(sourceFor(k))).map(([k])=>k)]);
 for(const e of Object.values(draft))if(e.unit===u.id&&isDistanceExtension(sourceFor(e.key))&&distanceBounds.includes(e.path[0])){
   extensions.add(e.key);
   if(!copies[e.key])issue('original',e.key,'This distance edit is on the original extension. Edit a TEST copy linked from the intended effect.');
   else if(!pointed.has(e.key))issue('detached',e.key,'This edited distance extension is not linked from a TEST effect.');
 }
 for(const k of extensions){
   const r=sourceFor(k),[lo,hi]=distanceBounds.map(name=>draft[entryKey(u.id,k,[name])]?.after??r.raw[name]);
   if(!Number.isSafeInteger(lo)||!Number.isSafeInteger(hi)||lo>hi)
     issue('range',k,'The distance extension must have both bounds, with the minimum no greater than the maximum.');
 }
 const panel=el('section',undefined,'distance-effect-check');panel.setAttribute('aria-label','Distance-effect check');panel.dataset.issues=issues.length;
 panel.append(el('h4','Distance-effect check'));
 if(issues.length){
   panel.append(el('p',issues.length+' '+(issues.length===1?'issue':'issues')+' to review','note'));
   const list=el('ul',undefined,'test-link-issues');
   for(const x of issues){
     const row=el('li');row.dataset.distanceIssue=x.type;
     const scoped=validScope(u,x.k);
     row.append(el('strong',scoped?reviewRecordName(x.k,u):'Distance effect'),el('p',x.detail,'sub'));
     if(scoped)row.append(button('Open record',()=>{if(unit.id!==u.id)chooseUnit(u);kitJump(x.k);}));
     list.append(row);
   }
   panel.append(list);
 }else panel.append(el('p',checked?'All explicit distance links match.':'No explicit distance links in these edits.','sub'));
 panel.append(el('small',checked+' explicit '+(checked===1?'link':'links')+' checked; '+shared+' still use the original. Browser draft only.'));
 parent.append(panel);
}

function renderReviewAbilityChips(box,u,entries,variant){
 if(!entries.length&&!Object.keys(variant?.kit||{}).length)return;
 const candidates=new Set(Object.values(variant?.kit||{}));
 for(const [,edit] of entries)candidates.add(edit.key);
 const section=el('section',undefined,'review-ability-chips');section.setAttribute('aria-label','Ability chip changes');
 section.append(el('h4','Ability changes at a glance'),el('p','Changed mechanics are shown here. An unchanged direct heal is labeled as retained.','sub'));
 let count=0;
 for(const key of candidates){
   const r=sourceFor(key);
   if(r?.table!=='Skill'||!isTestTarget(u,key))continue;
   const before=abilityRecordChips(key,r,{u,original:true}),after=abilityRecordChips(key,r,{u});
   const item=n=>JSON.stringify([n.dataset.chip,n.textContent]);
   const old=new Set([...before.children].map(item)),next=new Set([...after.children].map(item));
   const retainedHeal=[...after.children].find(n=>n.dataset.chip==='heal'&&old.has(item(n))&&/^Heal \d+%$/.test(n.textContent));
   for(const n of [...before.children])if(next.has(item(n)))n.remove();
   for(const n of [...after.children])if(old.has(item(n)))n.remove();
   if(!before.childElementCount&&!after.childElementCount&&!(retainedHeal&&(scanAttachments(u,key).good.length||Object.keys(copies[key]?.effectOrder||{}).length)))continue;
   const row=el('article',undefined,'review-ability-chip-row');
   row.append(el('strong',reviewRecordName(key,u)));
   const sides=el('div',undefined,'review-chip-sides');
   for(const [side,label,strip] of [['before','Original',before],['after','TEST draft',after]]){
     const block=el('div',undefined,'review-chip-side');block.dataset.reviewChipSide=side;
     block.append(el('small',label,'sub'));
     if(strip.childElementCount)block.append(strip);else block.append(el('span','No changed mechanics on this side','sub'));
     sides.append(block);
   }
   row.append(sides);
   if(retainedHeal)row.append(el('p','Retained: '+retainedHeal.textContent,'sub'));
   section.append(row);count++;
 }
 if(count)box.append(section);
}

const packCopyTables=new Set(['Unit','UnitAbilityBoard','Skill','Buff','BuffCustomCondition','SkillExc','UnitExStarSkill','UnitExStarSkillSet','Artifact']);
const nativeTmrSource=(u,r)=>r?.table==='Artifact'&&r.raw?.trust===1&&data.records['Unit:'+u.id]?.raw.trust===r.id;
const boardCostElement={1:'FIRE',2:'ICE',3:'WIND',4:'SOIL',5:'THUNDER',6:'WATER',7:'SHIN',8:'DARK'};
function checkPackBoard(u,raw){
 const source=data.records['UnitAbilityBoard:'+u.id]?.raw,owned=data.records['Unit:'+u.id]?.raw?.elem;
 if(!source||!Array.isArray(owned)||!owned.length||!raw||raw.panels?.length!==source.panels.length)return false;
 const allowed=new Set(owned.map(n=>boardCostElement[n])),elements=new Set(Object.values(boardCostElement));
 for(const [i,panel] of source.panels.entries()){
   const copy=raw.panels[i];
   if(!copy||copy.panel_id!==panel.panel_id)return false;
   for(const field of ['open_item_id','lvup_item_id']){
     if(copy[field]!==panel[field])return false;
     const suffix=panel[field]?.split('_').at(-1);
     if(elements.has(suffix)&&!allowed.has(suffix))return false;
   }
 }
 return true;
}
function inspectLocalPackReadiness(u,entries,rows){
 const messages=new Set(),v=variants[u.id],material=v&&(v.fullFork||v.copyOnWrite)?materializeFullFork(u):null;
 if(v&&(v.fullFork||v.copyOnWrite)&&!material)messages.add('The TEST graph contains an unresolved record or link.');
 for(const [key,c] of rows){
   const record=sourceFor(key);
   if(!c.iname||record&&data.records[record.table+':'+c.iname])messages.add('Every new row needs a separate TEST identity.');
   if(record?.table==='UnitAbilityBoard'&&(record.id!==u.id||!checkPackBoard(u,material?.['UnitAbilityBoard:'+c.iname])))
     messages.add('The copied board must keep the unit’s exact element-matched cost IDs.');
 }
 for(const [,edit] of entries){
   const r=sourceFor(edit.key),f=r?.fields.find(x=>fieldsKey(x.path)===fieldsKey(edit.path));
   if(!isTestTarget(u,edit.key)||!f||conditionValueKey(f.before)!==conditionValueKey(edit.before))messages.add('A Before value or TEST identity does not match the pinned source.');
 }
 if(sourceHeld.some(h=>h.unit===u.id))messages.add('Resolve held Before values separately; the draft was not rebased.');
 return [...messages];
}
// Older browser drafts have named TEST records but may not have a copied board
// or a selective closure. Export projects a separate in-memory graph; it never
// upgrades, persists, or renames the actual saved draft.
function projectLegacyReviewPack(u,entries,rows,metadata){
 const saved={draft,copies,variants,formation};
 try{
   draft=structuredClone(saved.draft);copies=structuredClone(saved.copies);
   variants=structuredClone(saved.variants);formation=structuredClone(saved.formation);
   const prior=variants[u.id],base='Unit:'+u.id,board='UnitAbilityBoard:'+u.id;
   if(!prior?.key||copies[prior.key]?.source!==base||!isTestTarget(u,prior.key))
     throw Error('The existing TEST unit could not be verified. No draft was changed.');
   if(reviewLoadIssues.some(w=>w.unit===u.id)||sourceHeld.some(w=>w.unit===u.id))
     throw Error('Resolve held or missing draft records before validation.');
   const owned=new Set(rows.map(([k])=>k)),used=new Set([prior.key]),attached=new Set(),sources=new Set(),plan=checkedTestPlan(prior);
   const requireCopy=k=>{
     if(!owned.has(k)||!isTestTarget(u,k))throw Error('An authored TEST reference is missing or belongs to another unit.');
     used.add(k);
   };
   for(const [,d] of entries){
     requireCopy(d.key);
     if(typeof d.after==='string'&&d.after.startsWith('copy:'))requireCopy(d.after);
   }
   for(const [k,c] of rows)if(c.attachments?.length||c.effectOrder||c.effectRemoval){
     requireCopy(k);
     const links=scanAttachments(u,k);
     if(links.bad.length)throw Error('An authored added effect or upgrade could not be verified.');
     for(const a of links.good){requireCopy(a.to);attached.add(a.to);}
   }
   for(const e of Object.values(plan.edges)){
     requireCopy(e.owner);requireCopy(e.to);
     const f=sourceFor(e.owner)?.fields.find(x=>x.kind==='reference'&&fieldsKey(x.path)===fieldsKey(e.path));
     if(!f||effectiveTestRef(u,e.owner,f).key!==e.to)
       throw Error('An explicitly staged TEST link no longer matches this draft.');
   }
   for(const k of used){
     const src=copies[k].source;
     if(k===prior.key)continue;
     if(prior.kit?.[src]===k)sources.add(src);
     else if(!attached.has(k))throw Error('An authored TEST copy has no verified assignment. No proposal was dropped.');
   }
   const required=neededTestAncestors(u,sources);
   const retained={};
   for(const src of required){
     if(src===base)continue;
     const k=prior.kit?.[src];
     if(!k)continue;
     if(!isTestTarget(u,k)||copies[k].source!==src)throw Error('A required TEST source assignment is inconsistent.');
     retained[src]=k;used.add(k);
   }
   for(const k of owned)if(!used.has(k))delete copies[k];
   variants[u.id]={key:prior.key,level:prior.level,copyOnWrite:true,kit:retained,
     linkPlan:{roots:{...retained},edges:plan.edges}};
   const prepared=createSelectiveFork(u,[...sources]);
   if(!prepared.ok)throw Error(prepared.error);
   if(!variants[u.id].kit[board])throw Error('The native ability board could not be included for this TEST unit.');
   for(const e of Object.values(plan.edges)){
     const f=sourceFor(e.owner)?.fields.find(x=>x.kind==='reference'&&fieldsKey(x.path)===fieldsKey(e.path));
     if(!f||effectiveTestRef(u,e.owner,f).key!==e.to)
       throw Error('An authored TEST link could not be preserved by the export.');
   }
   const projectedRows=Object.entries(copies).filter(([,c])=>c.unit===u.id);
   return compileReviewEditPack(u,Object.entries(draft).filter(([,d])=>d.unit===u.id),projectedRows,metadata);
 }finally{
   ({draft,copies,variants,formation}=saved);
 }
}

function unusedReviewBuffCopy(u,key,c,material=null){
 const r=data.records[c?.source],v=variants[u.id];
 if(r?.table!=='Buff'||!isTestTarget(u,key)||Object.keys(c).some(k=>!['unit','source','iname','effectSlotFor'].includes(k)))return false;
 // Replacement provenance describes an eligible slot, not an actual assignment.
 if(c.effectSlotFor&&!validReplacementCopy(u,c))return false;
 const mentions=x=>x===key||x===c.iname||Boolean(x&&typeof x==='object'&&Object.values(x).some(mentions));
 return !mentions(v)&&!Object.values(draft).some(d=>d.unit===u.id&&mentions(d))&&
   !Object.entries(copies).some(([k,p])=>k!==key&&p.unit===u.id&&mentions(p))&&
   !(material&&mentions(material));
}
function reviewUnassignedBuffSlots(row,u,r){
 if(r?.table!=='Buff')return;
 const mastery=data.records['Unit:'+u.id]?.raw.mstskl||[],slots=[];
 for(const key of u.records){
   const skill=data.records[key];if(skill?.table!=='Skill')continue;
   const rank=mastery.indexOf(skill.id),label=rank<0?recordPresentation(skill,u).name:'Master Ability '+(rank+1);
   for(const lane of ['s_buffs','t_buffs']){
     for(const [index,id] of (skill.raw[lane]||[]).entries()){
       if(id===r.id)slots.push({key,id:skill.id,label,lane,index});
     }
   }
 }
 const detail=el('details',undefined,'review-technical review-native-slots');
 detail.append(el('summary','Native source slots'),
   el('p','These Launcher slots reference the original effect. The TEST copy is not assigned to them. Opening a slot does not change the draft.','sub'));
 const key=row.dataset.copy;
 if(key&&unusedReviewBuffCopy(u,key,copies[key]))detail.append(el('p','This unassigned copy has no edits. It stays in your draft and is not part of the ZIP.','sub'));
 if(!slots.length)detail.append(el('p','No direct ability slot for this original effect was found in the selected unit kit.','sub'));
 for(const slot of slots){
   const b=button('Open '+slot.label+' ('+(slot.lane==='s_buffs'?'Self':'Target')+' slot '+(slot.index+1)+')',()=>{
     if(unit.id!==u.id)chooseUnit(u);
     kitJump(slot.key);
   });
   b.dataset.sourceSlot=slot.id+':'+slot.lane+'.'+slot.index;
   const line=el('div',undefined,'bar');line.append(b,el('code',slot.id+' / '+slot.lane+'.'+slot.index));detail.append(line);
 }
 row.append(detail);
}
function compileReviewEditPack(u,entries,rows,metadata,{offlineBundle=false}={}){
 const variant=variants[u.id];
 if(!variant?.copyOnWrite)return projectLegacyReviewPack(u,entries,rows,metadata);

 if(!entries.length&&!rows.some(([,c])=>c.attachments?.length||c.effectOrder||c.effectRemoval))throw Error('There are no balance proposals to export.');
 if(reviewLoadIssues.some(w=>w.unit===u.id)||sourceHeld.some(w=>w.unit===u.id))throw Error('Resolve held or missing draft records before validation.');
 const issues=inspectLocalPackReadiness(u,entries,rows);
 if(entries.some(([,d])=>d.path[0]===linkedProximityPath))throw Error('Linked distance effects are local TEST only until their companion records are supported by export.');
 if(entries.some(([,d])=>d.path[0]===healingCleansePath))throw Error('Added cleansing effects are local TEST only until the native export checker supports these links.');
 if(issues.length)throw Error(issues.join(' '));
 // The local checker cannot approve a new localized key without an exact Before.
 // Do not silently omit this part of an otherwise exportable proposal.
 if(!offlineBundle&&entries.some(([,d])=>d.path[0]==='$text'))throw Error('This draft includes localization changes. Use Download Offline bundle below to keep them with the server tables. This draft cannot be exported to the maintainer ZIP without losing text.');
 const material=materializeFullFork(u);
 if(!material)throw Error('Could not verify this TEST draft’s linked records.');
 const originals=new Map(),byCopy=new Map(),blockers=[],unreachable=new Set();
 const addSource=(target,source,verified=null)=>{
   const r=verified||data.records[source];if(!r||!packCopyTables.has(r.table))throw Error('No verified source for '+target+'.');
   if(originals.has(target))throw Error('Duplicate TEST target in the draft.');
   originals.set(target,r);
 };
 for(const [key,c] of rows){
   const r=data.records[c.source],id=r?.table+':'+c.iname;
   if(!Object.hasOwn(material,id)&&unusedReviewBuffCopy(u,key,c,material))continue;
   if(!r||!Object.hasOwn(material,id)||!isTestTarget(u,key)){
     const parent=Object.entries(copies).find(([,p])=>p.unit===u.id&&p.attachments?.some(a=>a.to===key));
     const label=r?.name||c.source;
     const relation=parent?'Assigned to '+(sourceFor(parent[0])?.name||parent[1].iname)+' in the draft, but missing or invalid in the pack graph.':
       'No parent ability assignment was found in this draft. See Native source slots under TEST copies for the original references. Review the record’s owning slot without deleting the copy.';
     blockers.push('Unreachable TEST record: '+label+' ('+(r?.table||'Unknown table')+':'+c.iname+'). '+relation);
     unreachable.add(key);continue;
   }
   const trigger=draft[entryKey(u.id,key,['$trigger'])]?.after;
   const twin=trigger&&data.conditionExportTwins?.[c.source]?.[trigger];
   if(twin&&c.conditionPair){
     const compat=twin.effect.iname===twin.companion.iname&&
       conditionValueKey(c.conditionPair.fields)===conditionValueKey(Object.fromEntries(Object.entries(twin.companion).filter(([key])=>key!=='iname')));
     if(!compat)throw Error('The selected condition and its native export template no longer match.');
     addSource(id,c.source,{...r,id:twin.effect.iname,raw:twin.effect});
     addSource('BuffCustomCondition:'+c.iname,'',{table:'BuffCustomCondition',id:twin.companion.iname,raw:twin.companion});
   }else{
     const extra=scanAttachments(u,key).good;
     const shorter=c.effectRemoval&&validEffectRemoval(u,key);
     if(c.effectRemoval&&!shorter)throw Error('The inherited link no longer matches its source.');
     const twin=shorter||r.table==='Skill'&&extra.length===1&&nativeEffectOriginsFor(r,extra[0].lane)
       .find(x=>x.raw[extra[0].lane].at(-1)===data.records[copies[extra[0].to]?.source]?.id);
     addSource(id,c.source,twin?{...r,id:twin.id,raw:twin.raw}:null);
     if(c.conditionPair)addSource('BuffCustomCondition:'+c.iname,'BuffCustomCondition:'+r.id);
   }
   const linkedField=nativeAdditionalField(r);
   if(linkedField){const value=forkValue(u,key,linkedField);
     if(value!==linkedField.before){const owned=nativeAdditionalRows(c,r,value);
       if(owned&&material['Skill:'+owned.child]&&material['SkillExc:'+owned.extension]){
         addSource('Skill:'+owned.child,'',{table:'Skill',id:owned.cfg.proof.child.iname,raw:owned.cfg.proof.child,fields:[]});
         addSource('SkillExc:'+owned.extension,'',{table:'SkillExc',id:owned.cfg.proof.extension.iname,raw:owned.cfg.proof.extension,fields:[]});
       }
     }
   }
   byCopy.set(key,id);
 }
 const same=(a,b)=>conditionValueKey(a)===conditionValueKey(b);
 for(const [,d] of entries){
   if(offlineBundle&&d.path[0]==='$text')continue;
   if(!byCopy.has(d.key)){
     if(!unreachable.has(d.key))blockers.push('A proposal is not attached to an exportable TEST record.');
     continue;
   }
   const target=byCopy.get(d.key),r=originals.get(target),actual=material[target];
   const f=r.fields.find(x=>fieldsKey(x.path)===fieldsKey(d.path));
   if(!f)throw Error('A proposal field could not be verified.');
   if(f.kind!=='preset'){
     const after=forkValue(u,d.key,f),stored=d.path.reduce((v,k)=>v?.[k],actual);
     if(!same(stored,copies[after]?.iname??after))throw Error('A proposed value did not materialize exactly.');
   }
 }
 const new_rows=[];
 for(const [key,raw] of Object.entries(material)){
   const origin=originals.get(key);
   if(!origin||raw.iname!==key.slice(key.indexOf(':')+1)){
     blockers.push('A TEST record identity could not be verified: '+key+'.');continue;
   }
   if(Object.keys(origin.raw).some(k=>!Object.hasOwn(raw,k)))blockers.push('Removing a native field is not part of the verified ZIP format. Record: '+(origin.name||origin.id)+'.');
   const out={table:origin.table,copy_of:origin.id,iname:raw.iname};
   for(const [field,value] of Object.entries(raw)){
     if(field==='iname')continue;
     if(origin.table==='Skill'&&!origin.raw.t_buffs?.includes(healingWindShellId)&&field==='t_buffs'&&Array.isArray(value)&&value.some(id=>legacyHealingWindShellLink(u,id))){
       blockers.push('Added Shell is a Workbench preview only; native export validation has not been verified.');continue;
     }
     if(!Object.hasOwn(origin.raw,field)){
       if(origin.table==='Skill'&&field==='strength'&&origin.fields?.some(f=>f.path[0]===nativeAdditionalPath)&&Array.isArray(value)&&value.some(x=>originals.get('SkillExc:'+x.exc)?.raw?.add_skill)){
         out[field]=value;continue;
       }
       if(origin.table==='Skill'&&['dupli','hp_bonus'].includes(field)&&Number.isSafeInteger(value)){out[field]=value;continue;}
       if(origin.table==='Skill'&&Object.hasOwn(nativeBreakChoices,field)&&nativeBreakChoices[field].includes(value)){out[field]=value;continue;}
       if(origin.table==='Skill'&&field==='barrier'&&!origin.raw.barrier){
         blockers.push('Added Skill barrier is a Workbench preview only; native export validation has not been verified.');continue;
       }
       if(origin.table==='Skill'&&nativeAbilityPresetLabels[field]&&nativeAbilityPresetOptions(origin.raw,field).some(o=>conditionValueKey(o.value)===conditionValueKey(value))){out[field]=value;continue;}
       if(origin.table==='Skill'&&!origin.raw.barrier&&Object.hasOwn(effectSides,field)&&Array.isArray(value)&&
          value.length&&value.every(id=>nativeLaneSources(origin,field).has(id))){out[field]=value;continue;}
       if(origin.table==='Skill'&&['line','pierce'].includes(field)&&value===1&&raw.line===1&&raw.pierce===1&&
          origin.fields?.some(f=>f.path[0]==='$piercing')){out[field]=value;continue;}
       // The checker independently verifies the ordered native pair, receiving barrier family, and TEST ownership.
       if(origin.table==='Skill'&&field==='t_buffs'&&origin.raw.barrier?.type===3&&Array.isArray(value)&&value.length===2){
         const ids=value.map(iname=>originals.get('Buff:'+iname)?.id);
         const ctx=['type','slot','target','timing','selfsel'];
         const candidates=Object.values(data.records).filter(x=>x.table==='Skill'&&ctx.every(k=>x.raw[k]===origin.raw[k]));
         if(ids.every(Boolean)&&new Set(ids).size===2&&
           candidates.some(x=>same(x.raw.t_buffs,ids))){
           out[field]=value;continue;
         }
       }
       blockers.push('Adding the native field '+field+' is not part of the verified ZIP format. Record: '+(origin.name||origin.id)+'.');continue;
     }
     if(!same(value,origin.raw[field]))out[field]=value;
   }
   new_rows.push(out);
 }
 if(blockers.length)throw Error([...new Set(blockers)].join('\n'));
 if(!new_rows.length)throw Error('No TEST records to export.');
 new_rows.sort((a,b)=>a.table.localeCompare(b.table,'en')||a.iname.localeCompare(b.iname,'en'));
 return {title:metadata.title,...(metadata.author?.trim()?{author:metadata.author.trim()}:{}),notes:metadata.notes,changes:[],new_rows,text:[]};
}
window.addEventListener('storage',event=>{
 if(event.storageArea!==localStorage)return;
 for(const section of document.querySelectorAll('.review-zip'))section.checkStoredDraft?.();
});
// Modern records already materialized by the exact TEST graph must not be
// lost merely because the older field-delta adapter cannot encode them.
async function completeMaterializedEnglish(recordGraph,text){
 if(!recordGraph)return text;
 const sourceText=new Map();
 const missing=recordGraph.filter(x=>x.table==='Skill'&&x.copy_of&&(!text.SkillName?.[x.iname]||!text.SkillExpr?.[x.iname]));
 const unique=[...new Set(missing.map(x=>x.copy_of))];
 for(let at=0;at<unique.length;at+=4)await Promise.all(unique.slice(at,at+4).map(async id=>{
   try{
     const response=await fetch(root+'/template-search?'+new URLSearchParams({q:id,lane:'t_buffs',revision:data.revision}),{cache:'no-store'});
     if(!response.ok)return;const page=await response.json(),owner=page.rows?.map(x=>x.owner).find(x=>x?.[0]===id&&x[1]&&x[1]!==id);
     if(owner)sourceText.set(id,{name:owner[1],expression:owner[2]});
   }catch{}
 }));
 for(const row of missing){const value=sourceText.get(row.copy_of);if(!value)continue;
   if(!text.SkillName?.[row.iname]&&value.name)(text.SkillName??={})[row.iname]=value.name;
   if(!text.SkillExpr?.[row.iname]&&value.expression)(text.SkillExpr??={})[row.iname]=displayEnglish(value.expression);
 }
 return text;
}
// Native enhancement projection: keep already learned base Skill IDs and panel
// indices intact. New private results are reached through real enhancement
// carriers. This operates on an export copy, never the saved draft or game.
function projectDirectSkillUpgrades(u,material,origins){
 const sourceUnit=data.records['Unit:'+u.id]?.raw,sourceBoard=data.records['UnitAbilityBoard:'+u.id]?.raw;
 const unitKey=[...origins].find(([key,origin])=>key.startsWith('Unit:')&&origin===u.id)?.[0];
 const unitRow=material[unitKey],board=unitRow&&material['UnitAbilityBoard:'+unitRow.iname];
 if(!sourceUnit||!sourceBoard||!unitRow||!board)return [];
 const nativeSkill=id=>data.records['Skill:'+id]?.raw,rawOf=id=>material['Skill:'+id]||nativeSkill(id);
 const sourcePanels=new Map((sourceBoard.panels||[]).map(p=>[p.panel_id,p]));
 const candidates=[],direct=[],nativeEdges=new Map(),effectiveEdges=new Map();
 const collect=(value,map)=>{for(const e of value?.replace||[]){if(!map.has(e.skill_base))map.set(e.skill_base,new Set());map.get(e.skill_base).add(e.skill_after);}};
 for(const [address] of forkGraph(u)){if(address.startsWith('Skill:'))collect(data.records[address]?.raw,nativeEdges);}
 for(const [address,raw] of Object.entries(material)){if(address.startsWith('Skill:'))collect(raw,effectiveEdges);}
 const consider=(oldId,newId,route,restore)=>{if(typeof oldId!=='string'||typeof newId!=='string'||oldId===newId)return;
   const old=nativeSkill(oldId),result=material['Skill:'+newId],origin=origins.get('Skill:'+newId);
   if(!old||!result||!origin||old.replace?.length||result.slot!==old.slot||result.type!==old.type||![0,1,2,3].includes(old.type))return;
   // Existing native/explicit upgrade chains retain their exact source; never
   // add a competing replacement for the same base. Existing result edits are
   // already linked to the true carrier by the native materializer.
   const effective=effectiveEdges.get(oldId);
   if(effective?.has(newId)){restore();return;}
   if(nativeEdges.get(oldId)?.size||effective?.size)return;
   direct.push({base:oldId,result:newId,route,restore});
 };
 for(const panel of board.panels||[]){
   const original=sourcePanels.get(panel.panel_id);if(!original||original.panel_effect_type!==1)continue;
   const native=typeof original.value==='string'&&nativeSkill(original.value),current=rawOf(panel.value);
   if(native?.slot===9&&native.type===3&&native.timing===1&&native.replace?.length&&current?.replace?.length&&
     (panel.value===original.value||origins.get('Skill:'+panel.value)===original.value)){
     candidates.push({route:'EX',base:original.value,current:panel.value,level:original.need_level??999,panel:panel.panel_id,assign:id=>panel.value=id});continue;
   }
   const ex=original.get_job===1&&Number(original.need_level)>15;
   consider(original.value,panel.value,ex?'EX':'Mastery',()=>panel.value=original.value);
 }
 for(const field of ['atkskl','limit'])consider(sourceUnit[field],unitRow[field],'Mastery',()=>unitRow[field]=sourceUnit[field]);
 // Hero's fallback: untraced/non-EX ordinary edits belong on a Master Ability,
 // even if the native Master Ability did not previously contain a replace list.
 for(let at=0;at<(sourceUnit.mstskl||[]).length;at++){
   const base=sourceUnit.mstskl[at],current=unitRow.mstskl?.[at],native=nativeSkill(base),raw=rawOf(current);
   if(native?.slot===7&&native.type===3&&native.timing===1&&raw&&
       (current===base||origins.get('Skill:'+current)===base))
     candidates.push({route:'Mastery',base,current,level:at,panel:at,assign:id=>unitRow.mstskl[at]=id});
 }
 if(!direct.length||!candidates.length)return [];
 const applied=[];
 for(const route of ['EX','Mastery']){
   const items=direct.filter(item=>item.route===route);if(!items.length)continue;
   const viable=candidates.filter(c=>c.route===route);
   // Reuse an established TEST carrier where possible; otherwise the highest
   // mastery tier, or earliest native EX enhancement node for the EX route.
   viable.sort((a,b)=>Number(!material['Skill:'+a.current])-Number(!material['Skill:'+b.current])||(route==='Mastery'?b.level-a.level:a.level-b.level)||a.panel-b.panel);
   const chosen=viable[0];if(!chosen)continue;
   let id=chosen.current,carrier=material['Skill:'+id];
   if(!carrier){
     const suffix=unitRow.iname.startsWith(u.id)?unitRow.iname.slice(u.id.length):'';
     const occupied=id=>data.records['Skill:'+id]||material['Skill:'+id]||Object.values(copies).some(c=>c.iname===id);
     id=chosen.base+(/^[1-9]\d*$/.test(suffix)?suffix:'_WB_TEST');
     if(occupied(id))id=chosen.base+'_WB_'+unitRow.iname;
     if(occupied(id))continue;
     carrier={...structuredClone(nativeSkill(chosen.base)),iname:id};material['Skill:'+id]=carrier;origins.set('Skill:'+id,chosen.base);
     chosen.assign(id);
   }
   if(!Array.isArray(carrier.replace))carrier.replace=[];
   for(const item of items){
     // Two steps on the SAME acquired carrier have no distinct unlock stage.
     // Preserve an explicitly authored final upgrade rather than asking the
     // engine to resolve two consecutive entries of one replacement list.
     // Separate native carriers retain their existing chains.
     const existing=carrier.replace.filter(e=>e.skill_base===item.result);
     if(existing.length===1&&!carrier.replace.some(e=>e.skill_base===item.base)){
       const final=existing[0].skill_after;
       existing[0].skill_base=item.base;
       item.restore();applied.push({base:item.base,result:final,carrier:id,route,intermediate:item.result});continue;
     }
     if(carrier.replace.some(e=>e.skill_base===item.base&&e.skill_after!==item.result))continue;
     if(!carrier.replace.some(e=>e.skill_base===item.base&&e.skill_after===item.result))carrier.replace.push({skill_base:item.base,skill_after:item.result});
     item.restore();applied.push({base:item.base,result:item.result,carrier:id,route});
   }
 }
 return applied;
}

// A move in another unit's own folder is missing for everyone else, and the game
// stops with "Failed to read file". A borrowed ability plays one of the receiving
// unit's moves instead: a shared job move first, then one of its own.
function useReceiverMoves(u,material){
 const unit=data.records['Unit:'+u.id].raw,kit=u.records.map(k=>data.records[k]).filter(r=>r?.table==='Skill').map(r=>r.raw);
 const folder=raw=>raw.motnm?.includes('/')?raw.motnm.split('/')[0]:'',owner=raw=>folder(raw).replace(/_\d+$/,'');
 const mine=raw=>owner(raw)===unit.charaId.replace(/_\d+$/,''),personal=raw=>data.nativeMoveOwners.includes(owner(raw));
 const known=new Set(kit.map(x=>x.motnm)),foreign=raw=>personal(raw)&&!mine(raw)&&!known.has(raw.motnm);
 const board=new Set([unit.atkskl,...(data.records['UnitAbilityBoard:'+u.id]?.raw.panels||[]).map(p=>p.value)]);
 const own=kit.filter(x=>board.has(x.iname)&&folder(x)&&(!personal(x)||mine(x)));
 for(const [address,raw] of Object.entries(material)){
   if(!address.startsWith('Skill:')||!foreign(raw))continue;
   const score=x=>(x.type===raw.type?8:0)+(personal(x)?0:4)+(x.atk_type===raw.atk_type?2:0)+(x.slot===raw.slot?1:0);
   const move=own.reduce((best,x)=>!best||score(x)>score(best)?x:best,null);
   if(!move)throw Error('No usable move for the borrowed ability '+raw.iname+'.');
   for(const key of ['motnm','effnm','def_wep','collaboType'])if(move[key]===undefined)delete raw[key];else raw[key]=move[key];
 }
}
function compileMaterializedExport(u,entries,rows,metadata){
 const material=materializeFullFork(u);if(!material)throw Error('The linked TEST graph cannot be materialized.');
 if(sourceHeld.some(x=>x.unit===u.id)||reviewLoadIssues.some(x=>x.unit===u.id))throw Error('Resolve held source records first.');
 const origins=new Map(),add=(table,id,source)=>{if(!id||!source)return;const key=table+':'+id;if(material[key])origins.set(key,source);};
 for(const [key,c] of rows){
   const record=sourceFor(key);
   if(c.experimental){
     const ids=new Map([[c.experimental.root,c.iname]]);let serial=0;
     for(const n of c.experimental.nodes){const address=n.table+':'+n.id;if(n.table!=='BuffCustomCondition'&&!ids.has(address))ids.set(address,c.iname+'_R'+(++serial));}
     for(const n of c.experimental.nodes)add(n.table,ids.get(n.table==='BuffCustomCondition'?'Buff:'+n.id:n.table+':'+n.id),n.id);
   }else if(record)add(record.table,c.iname,record.id);
   if(c.conditionPair){
     const trigger=draft[entryKey(u.id,key,['$trigger'])]?.after,twin=trigger&&data.conditionExportTwins?.[c.source]?.[trigger];
     add('BuffCustomCondition',c.iname,twin?.companion?.iname||record?.id);
   }
   for(const [id,owned] of Object.entries(c.ownedCleanses||{})){
     const native=data.nativeHealCleanse?.[id],ops=new Set(effectLanes({raw:owned.raw}).map(n=>owned.raw['type'+n]+':'+owned.raw['calc'+n]));
     const candidates=Object.entries(data.nativeHealCleanse||{}).filter(([,x])=>x.family===owned.family&&x.raw?.iname);
     const overlap=x=>effectLanes({raw:x.raw}).filter(n=>ops.has(x.raw['type'+n]+':'+x.raw['calc'+n])).length;
     candidates.sort((a,b)=>overlap(b[1])-overlap(a[1])||a[0].localeCompare(b[0]));
     add('Buff',owned.raw.iname,native?.raw?.iname||candidates[0]?.[0]||null);
   }
   if(record){
     const triggerField=record.fields.find(f=>f.path[0]===gearTriggerPath);
     const cfg=triggerField&&workbenchGearTriggerConfig(forkValue(u,key,triggerField));
     const own=cfg&&!cfg.none&&workbenchOwnedGearTrigger(c.iname,copies[variants[u.id]?.key]?.iname,cfg);
     if(own){
       add('ArtifactPassivesCondition',own.condition.iname,'APC_LW_ROD_023_2');
       add('Skill',own.passive,'SK_LW_ROD_023_2');add('Skill',own.child,'SK_MA_LW_IRDL_3_B');
       add('Buff',own.wrapper,'BUFF_LW_ROD_023_2');add('Buff',own.buff,'BUFF_LW_AILT_M_5_ACC');
     }
     if(record.table==='Artifact'){
       const attributes=data.nativeItemAttributes,limit=record.fields.find(f=>f.path[0]===privateEquipConditionPath),passive=record.fields.find(f=>f.path[0]===privateBestowedPath);
       const limitCfg=limit&&workbenchPrivateEquipConfig(attributes,forkValue(u,key,limit)),passiveCfg=passive&&workbenchPrivateBestowedConfig(attributes,forkValue(u,key,passive));
       if(limitCfg)add('ArtifactEquipCondition','AEC_WB_TEST_'+c.iname,limitCfg.source);
       const ownPassive=passiveCfg&&!passiveCfg.none&&workbenchOwnedBestowed(attributes,passiveCfg,c.iname,copies[variants[u.id]?.key]?.iname);
       if(ownPassive){
         add('Skill',ownPassive.skill.iname,ownPassive.proof.skill.iname);add('ArtifactPassivesCondition',ownPassive.condition.iname,ownPassive.proof.condition.iname);
         ownPassive.buffs.forEach((b,i)=>add('Buff',b.iname,ownPassive.proof.buffs[i].iname));
       }
     }
     const linked=nativeAdditionalField(record);
     if(linked){const owned=nativeAdditionalRows(c,record,forkValue(u,key,linked));if(owned){add('Skill',owned.child,owned.cfg.proof.child.iname);add('SkillExc',owned.extension,owned.cfg.proof.extension.iname);}}
     const proximity=proximityField(record);
     if(proximity)for(const q of proximityDraft(record,forkValue(u,key,proximity))||[]){
       const template=data.nativeLinkedProximity[q.donor],suffix=c.iname+'_PROX_'+(q.lane==='s_buffs'?'SELF_':'TARGET_')+q.donor.replace(/^BUFF_/,'');
       add('Buff','BUFF_'+suffix,template?.buff?.iname);add('SkillExc','SKE_'+suffix,template?.rule?.iname);
     }
     for(const [index,strength] of (record.raw.strength||[]).entries())add('SkillExc','SKE_WB_TEST_'+c.iname+'_C'+(index+1),strength.exc);
     if(c.linkedHitStatRamp){const proof=linkedHitStatProof(c);add('SkillExc','SKE_'+c.iname.replace(/^BUFF_/,''),proof?.w?.extension?.iname);}
   }
 }
 useReceiverMoves(u,material);
 const directUpgradeLinks=projectDirectSkillUpgrades(u,material,origins);
 // Export projection only: detached edits remain in the saved browser draft.
 // Follow the actual materialized references from independently authored unit/item
 // roots; retain same-ID board and custom-condition companions.
 const roots=Object.entries(material).filter(([address])=>address.startsWith('Unit:')||address.startsWith('Artifact:')).map(([address])=>address);
 const byName=new Map(),keep=new Set(),queue=[...roots];
 for(const [address,raw] of Object.entries(material))(byName.get(raw.iname)||byName.set(raw.iname,[]).get(raw.iname)).push(address);
 const walk=value=>{
   if(typeof value==='string'){for(const address of byName.get(value)||[])queue.push(address);}
   else if(Array.isArray(value)){for(const item of value)walk(item);}
   else if(value&&typeof value==='object'){for(const item of Object.values(value))walk(item);}
 };
 while(queue.length){const address=queue.pop();if(keep.has(address)||!material[address])continue;keep.add(address);
   const raw=material[address],table=address.slice(0,address.indexOf(':'));
   if(table==='Unit')queue.push('UnitAbilityBoard:'+raw.iname);
   if(table==='Buff')queue.push('BuffCustomCondition:'+raw.iname);
   for(const [field,value] of Object.entries(raw))if(field!=='iname')walk(value);
 }
 const recordGraph=Object.entries(material).filter(([address])=>keep.has(address)).map(([address,raw])=>({table:address.slice(0,address.indexOf(':')),copy_of:origins.get(address)||null,iname:raw.iname,raw}));
 const new_rows=recordGraph.map(({table,copy_of,iname})=>({table,copy_of,iname}));
 const text=compileOfflineText({new_rows,recordGraph},entries);
 for(const [key,c] of rows){
   const r=sourceFor(key),field=r?.fields.find(f=>f.path[0]===gearTriggerPath),value=field&&forkValue(u,key,field);
   const cfg=value&&workbenchGearTriggerConfig(value),own=cfg&&!cfg.none&&workbenchOwnedGearTrigger(c.iname,copies[variants[u.id]?.key]?.iname,cfg);
   if(!own||!keep.has('Skill:'+own.passive))continue;
   (text.SkillName??=Object.create(null))[own.passive]='After non-damaging action: Accuracy';
   (text.SkillName??=Object.create(null))[own.child]='Accuracy field';
   (text.SkillExpr??=Object.create(null))[own.passive]=workbenchGearTriggerText(cfg);
   (text.SkillExpr??=Object.create(null))[own.child]='Raises Accuracy of self and allies for '+cfg.turns+(cfg.turns===1?' turn.':' turns.');
   (text.BuffName??=Object.create(null))[own.wrapper]='After non-damaging action: Accuracy';
   (text.BuffName??=Object.create(null))[own.buff]='Accuracy Up';
 }
 // Derive current in-game English descriptions from effective native actions
 // instead of accidentally shipping the untouched template's prose.
 for(const row of recordGraph.filter(x=>x.table==='Skill'&&x.copy_of)){
   const owner=Object.entries(copies).find(([,c])=>c.iname===row.iname&&c.unit===u.id),record=owner?sourceFor(owner[0]):data.records['Skill:'+row.copy_of];
   if(!owner&&materialSources.has(row.raw)){
     const title=linkedSkillTitle(row.copy_of,row.raw,material);
     if(title)(text.SkillName??=Object.create(null))[row.iname]=title;
   }
   if(!record)continue;
   const p=effectiveSkillPresentation(u,owner?.[0],record,row.raw,material);
   if(p.name&&p.name!==record.id&&(owner||!text.SkillName?.[row.iname]))(text.SkillName??=Object.create(null))[row.iname]=p.name;
   if(p.wording)(text.SkillExpr??=Object.create(null))[row.iname]=p.wording;
 }
 return {title:metadata.title,...(metadata.author?.trim()?{author:metadata.author.trim()}:{}),notes:metadata.notes,changes:[],new_rows,text:[],recordGraph,graphText:text};
}
// The original of each copied record, so an export made after a game update can
// say which of them have changed since this page was built.
function exportSources(recordGraph){
 const out={};
 for(const {table,copy_of} of recordGraph||[]){
   if(!copy_of)continue;
   const key=table+':'+copy_of,raw=(data.records[key]||data.crossKitEffects?.[key])?.raw;
   if(raw)out[key]=raw;
 }
 return out;
}
const exportNotice=res=>{try{const text=decodeURIComponent(res.headers.get('x-workbench-notice')||'');return text?' '+text:'';}catch{return '';}};
function wholeEditPack(metadata,options){
 options={...options,materialized:true};
 if(reviewLoadIssues.length||sourceHeld.length)throw Error('Resolve held or missing records in this pack before export.');
 const result={title:metadata.title,...(metadata.author?.trim()?{author:metadata.author.trim()}:{}),notes:metadata.notes,changes:[],new_rows:[],text:[]},seen={changes:new Set(),new_rows:new Set(),text:new Set()};
 function append(profile,pack){
  for(const kind of ['changes','new_rows','text'])for(const record of pack[kind]){
   const id=JSON.stringify(kind==='text'?[record.key]:kind==='changes'?[record.table,record.iname,record.field]:[record.table,record.iname]);
   if(seen[kind].has(id))throw Error(profile.name+': duplicate '+kind+' record '+(record.iname||record.key)+'.');
   seen[kind].add(id);result[kind].push(record);
  }
 }
 for(const profile of data.units){
  const edits=Object.entries(draft).filter(([,d])=>d.unit===profile.id);
  const rows=Object.entries(copies).filter(([,c])=>c.unit===profile.id);
  if(!edits.length&&!rows.some(([,c])=>c.attachments?.length||c.effectOrder||c.effectRemoval))continue;
  try{
    let pack;
    try{pack=(variants[profile.id]?.copyOnWrite||variants[profile.id]?.fullFork)?compileMaterializedExport(profile,edits,rows,metadata):compileReviewEditPack(profile,edits,rows,metadata,options);}
    catch(error){if(!variants[profile.id]?.copyOnWrite)throw error;pack=compileMaterializedExport(profile,edits,rows,metadata);}
    append(profile,pack);
    if(pack.recordGraph){(result.recordGraph??=[]).push(...pack.recordGraph);for(const [table,values] of Object.entries(pack.graphText||{}))Object.assign((result.graphText??={})[table]??={},values);}
  }catch(error){throw Error(profile.name+': '+error.message);}
 }
 for(const profile of data.existingTests||[]){
  try{if(Object.keys(readExistingTestChanges(profile)).length)append(profile,existingTestPack(profile,metadata));}
  catch(error){throw Error(profile.name+': '+error.message);}
 }
 if(!result.changes.length&&!result.new_rows.length&&!result.text.length)throw Error('This edit pack has no changes.');
 return result;
}
function packStorageSnapshot(){
 return JSON.stringify([localStorage.getItem(storeKey),...(data.existingTests||[]).map(u=>localStorage.getItem(existingTestStorage(u)))]);
}
function renderWholePack(panel){
 const box=el('section',undefined,'panel');
 box.append(el('h3',activeEditPack.title),el('p','This ZIP uses all edits made in this pack, regardless of the unit filter below. General drafts and other packs are excluded.','sub'));
 for(const u of data.existingTests||[]){
  try{
   const changes=readExistingTestChanges(u);if(!Object.keys(changes).length)continue;
   const details=el('details'),list=el('ul');details.append(el('summary',u.name+' base-stat changes'));
   for(const f of existingTestFields(u)){const d=changes[existingStatKey(f)];if(d)list.append(el('li',f.label+' (tier '+(f.tier+1)+'): '+d.before+' → '+d.after));}
   details.append(list);box.append(details);
  }catch(error){box.append(el('p',u.name+': '+error.message,'bad'));}
 }
 renderReviewZip(box,{name:activeEditPack.title,id:'edit-pack'},[],[],[],{force:true,title:activeEditPack.title,compile:(metadata,options)=>{
   if(packWriteFailed)throw Error('The pack could not be saved to this browser. Save the pack before exporting.');
   if(localStorage.getItem(storeKey)!==packDraftStamp)throw Error('This pack changed in another tab. Reload Review before validating.');
   return wholeEditPack(metadata,options);
 },capture:packStorageSnapshot});
 panel.append(box);
}
// Orphen: masterparam is server-only; English names/descriptions must be
// applied to client localize files and that folder's matching catalog.
function compileLocalizationHandoff(entries){
 const changes=[],targets=new Set(),profiles=new Map();
 const provenance=data.localeProvenance;
 if(!/^[a-f0-9]{64}$/i.test(provenance?.sha256||''))throw Error('Verified Launcher English provenance is required.');
 if(reviewLoadIssues.length||sourceHeld.length)throw Error('Resolve held draft records before exporting localization.');
 for(const [,edit] of entries){
   if(edit.path[0]!=='$text')continue;
   const u=data.units.find(p=>p.id===edit.unit),r=sourceFor(edit.key),c=copies[edit.key];
   const f=r?.fields.find(x=>x.kind==='text'&&fieldsKey(x.path)===fieldsKey(edit.path));
   const table=edit.path[1];
   if(!u||!r||!c||!f||f.table!==table||!['SkillName','SkillExpr','UnitName','UnitExpr','BuffName','BuffExpr','JobName','JobExpr','ArtifactName','ArtifactExpr','ArtifactFlvr'].includes(table)||
      !isTestTarget(u,edit.key)||f.before!==edit.before||typeof edit.after!=='string'||!edit.after.trim()||edit.before===edit.after)
     throw Error('An English change does not match its pinned source or TEST record.');
   if(!profiles.has(u.id))profiles.set(u.id,materializeFullFork(u));
   if(!profiles.get(u.id)?.[r.table+':'+c.iname])throw Error('TEST record is not linked: '+c.iname+'.');
   const target=table+':'+c.iname;
   if(c.iname===r.id||targets.has(target))throw Error('Duplicate or base localization target: '+target+'.');
   targets.add(target);
   changes.push({unit:u.id,table,source_key:table+':'+r.id,source_text:f.before,target_key:target,text:edit.after});
 }
 if(!changes.length)throw Error('There are no TEST English changes to download.');
 changes.sort((a,b)=>a.target_key.localeCompare(b.target_key,'en'));
 return {format:'workbench-localization-handoff',version:1,launcher_revision:data.revision,localization_bundle_sha256:provenance.sha256,
   use:'Maintainer handoff only. Not an installable game file. Apply these entries to the matching client localization assets and folder catalog.',
   changes};
}
function compileOfflineText(pack,edits){
 const types={Unit:['UnitName','UnitExpr'],Skill:['SkillName','SkillExpr'],Buff:['BuffName','BuffExpr'],Job:['JobName','JobExpr'],Artifact:['ArtifactName','ArtifactExpr','ArtifactFlvr']};
 const files=Object.create(null),keys=new Set();
 // Linked children may be outside the loaded unit. Use their original
 // BuffName, never the Skill label, template summary or generated TEST ID.
 const children=new Set();
 for(const {table,raw} of pack.recordGraph||[]){
   if(table==='Buff')for(let i=1;i<=8;i++)if(raw['id'+i])children.add(raw['id'+i]);
 }
 const add=(table,key,text)=>(files[table]??=Object.create(null))[key]=text;
 for(const row of pack.new_rows){
   const type=types[row.table];if(!type)continue;
   const source=data.records[row.table+':'+row.copy_of];
   for(const table of type){
     keys.add(table+':'+row.iname);
     const additional= row.table==='Skill'&&Object.values(data.nativeLinkedAdditionalActions?.templates||{}).find(x=>x.child.iname===row.copy_of);
     const field=source?.fields.find(f=>f.kind==='text'&&f.table===table)||(additional?{before:table==='SkillName'?additional.name:additional.description}:null);
     if(!field&&table==='BuffName'&&children.has(row.iname)){
       const name=data.nativeBuffNames?.[row.copy_of];
       if(typeof name==='string'&&name.trim()&&name!==row.copy_of){
         if(!/^[a-f0-9]{64}$/i.test(data.localeProvenance?.sha256||''))throw Error('Verified English source is missing.');
         add(table,row.iname,name);
       }
     }
     if(typeof field?.before==='string'&&field.before.trim()){
       if(!/^[a-f0-9]{64}$/i.test(data.localeProvenance?.sha256||''))throw Error('Verified English source is missing.');
       add(table,row.iname,['UnitName','ArtifactName'].includes(table)?testUnitDisplayName(field.before):field.before);
     }
   }
 }
 if(edits.some(([,d])=>d.path[0]==='$text'))for(const change of compileLocalizationHandoff(edits).changes){
   if(!keys.has(change.target_key))throw Error('English edit is not linked to a TEST record in this ZIP.');
   add(change.table,change.target_key.slice(change.table.length+1),['UnitName','ArtifactName'].includes(change.table)?testUnitDisplayName(change.text):change.text);
 }
 return files;
}
const offlineModsPath='data/offline-server/mods/';
function makeOfflineZip(files){
 const enc=new TextEncoder(),members=[],central=[];let offset=0,dirSize=0;
 const record=n=>{const buf=new Uint8Array(n);return [buf,new DataView(buf.buffer)];};
 const u16=(view,pos,v)=>view.setUint16(pos,v,true),u32=(view,pos,v)=>view.setUint32(pos,v,true);
 const crc32=bytes=>{
   let c=-1;for(const byte of bytes){c^=byte;for(let j=0;j<8;j++)c=(c>>>1)^(c&1?0xedb88320:0);}return (~c)>>>0;
 };
 const names=new Set();
 for(const file of files){
   if(!/^(?:data\/offline-server\/mods\/masterparam\/[A-Za-z][A-Za-z0-9]*\.json|edit-pack\.json|localization-handoff\.json|materialized-records\.json|README\.txt)$/.test(file.name)||names.has(file.name))
     throw Error('Invalid or duplicate Offline bundle filename.');
   names.add(file.name);
   const n=enc.encode(file.name),data=file.bytes,crc=crc32(data);
   if(offset+n.length+data.length+30>0xffffffff)throw Error('Offline bundle exceeds ZIP limits.');
   const [local,l]=record(30),[centre,c]=record(46);
   u32(l,0,0x04034b50);u16(l,4,20);u16(l,6,0x800);u16(l,12,33);
   u32(l,14,crc);u32(l,18,data.length);u32(l,22,data.length);u16(l,26,n.length);
   u32(c,0,0x02014b50);u16(c,4,20);u16(c,6,20);u16(c,8,0x800);u16(c,14,33);
   u32(c,16,crc);u32(c,20,data.length);u32(c,24,data.length);u16(c,28,n.length);u32(c,42,offset);
   members.push(local,n,data);central.push(centre,n);offset+=30+n.length+data.length;dirSize+=46+n.length;
 }
 const [end,e]=record(22);u32(e,0,0x06054b50);u16(e,8,names.size);u16(e,10,names.size);u32(e,12,dirSize);u32(e,16,offset);
 return new Blob([...members,...central,end],{type:'application/zip'});
}
function renderReviewZip(box,u,entries,rows,issues,custom){
 if(!custom?.force&&!entries.length&&!rows.some(([,c])=>c.attachments?.length||c.effectOrder||c.effectRemoval))return;
 const section=el('section',undefined,'review-zip'),summary=el('h4','Export TEST edits');
 section.setAttribute('aria-label','Export TEST edits');
 const note=el('p','Choose an Offline bundle or a maintainer edit-pack. Neither sends or installs anything.','sub');
 const form=el('form',undefined,'review-zip-form'),inputs={};
 const message=el('p','','sub');message.setAttribute('role','status');message.style.whiteSpace='pre-line';
 const download=button('Download maintainer ZIP',save);download.disabled=true;
 const validate=el('button','Validate maintainer ZIP');validate.type='submit';
 let validated=null,current=false,exportOffline;
 for(const [key,label,initial,limit] of [['title','Pack title',custom?.title||u.name+' TEST',120],['author','Author (optional)','',120],['notes','Notes','TEST draft reviewed in Workbench.',1000]]){
   const l=el('label',undefined,'sub'),input=el('input');input.type='text';input.name=key;input.value=initial;input.required=key!=='author';input.maxLength=limit;
   l.append(el('span',label),input);form.append(l);inputs[key]=input;
 }
 const actions=el('div',undefined,'bar');actions.append(validate,download);form.append(actions,message);
 const native=el('section',undefined,'native-table-downloads');native.setAttribute('aria-label','Offline game export');
 const nativeActions=el('div',undefined,'bar');nativeActions.hidden=true;
 const install=el('details',undefined,'review-install-info');
 install.append(el('summary','Where Offline files go'),
   el('p','Extract the ZIP into the Tactician’s Studio root. The archive already contains the server table folders. Restart Offline mode to load the changes.','sub'),
   el('code','data\\offline-server\\mods\\masterparam'),
   el('p','Updated Offline builds the client files from the tables and English text in this ZIP.','sub'),
   el('code','data\\offline-server\\mods\\text'));
 native.append(el('h5','Offline export'),nativeActions,install);
 const localizationEntries=custom?.force&&u.id==='edit-pack'?Object.entries(draft):entries;
 const hasLocalization=localizationEntries.some(([,d])=>d.path[0]==='$text');
 {
   const text=el('p','One ZIP for the whole selected pack, ready to extract with the updated Offline Launcher.','sub');
   exportOffline=button('Download Offline bundle (ZIP)',async()=>{
     if(current||!checkStoredDraft())return;
     const stamp=captured(),meta=JSON.parse(stamp).metadata,options={offlineBundle:true};
     if(!meta.title)meta.title='Local TEST draft';
     if(!meta.notes)meta.notes='Offline server table export.';
     current=true;exportOffline.disabled=true;validate.disabled=true;
     try{
       const pack=custom?custom.compile(meta,options):(variants[u.id]?.copyOnWrite||variants[u.id]?.fullFork)?compileMaterializedExport(u,entries,rows,meta):compileReviewEditPack(u,entries,rows,meta,options);
       const offlineText=compileOfflineText(pack,localizationEntries);
       if(pack.graphText)for(const [table,values] of Object.entries(pack.graphText))Object.assign(offlineText[table]??={},values);
       const {recordGraph,graphText,...plainPack}=pack;
       if(recordGraph)await completeMaterializedEnglish(recordGraph,offlineText);
       message.textContent='Checking the complete Offline ZIP.';
       const res=await fetch('/_offline/wotv-record-workbench/review-zip',{
         method:'POST',credentials:'same-origin',headers:{'content-type':'application/json','x-workbench-export':'offline-bundle'},
         body:JSON.stringify({revision:data.revision,pack:plainPack,offlineText,...(recordGraph?{recordGraph,sources:exportSources(recordGraph)}:{})})});
       if(!res.ok){
         const detail=await res.json().catch(()=>null);
         throw Error(detail?.errors?.map(e=>e.detail).slice(0,6).join(' ')||detail?.error||'The Offline ZIP did not pass validation.');
       }
       if(!res.headers.get('content-type')?.startsWith('application/zip'))throw Error('The local checker did not return an Offline ZIP.');
       const blob=await res.blob();
       if(!checkStoredDraft()||stamp!==captured()||!section.isConnected)throw Error('The draft changed while exporting. Reload Review and retry.');
       const url=URL.createObjectURL(blob),link=el('a');
       link.href=url;link.download='wotv-test-offline-bundle.zip';document.body.append(link);link.click();link.remove();
       setTimeout(()=>URL.revokeObjectURL(url),30000);
       message.textContent='Offline ZIP downloaded. Extract it at the Launcher root, then restart Offline.'+exportNotice(res);
     }catch(error){message.textContent=error.message;}
     finally{current=false;if(checkStoredDraft()){exportOffline.disabled=false;validate.disabled=false;}}
   });
   exportOffline.type='button';exportOffline.classList.add('primary');native.insertBefore(text,nativeActions);
 }
 form.prepend(native,el('h5','Maintainer edit-pack'));
 const exportHeader=el('div',undefined,'bar');summary.style.margin='0';summary.style.flex='1';exportHeader.append(summary,exportOffline);section.append(exportHeader,note,form);box.append(section);
 const storageValue=()=>custom?custom.capture():localStorage.getItem(storeKey);
 const storageAtOpen=storageValue();
 let stale=false;
 const staleMessage='This draft changed in another tab. Reload Review before validating or downloading.';
 function checkStoredDraft(){
   if(!stale&&storageValue()===storageAtOpen)return true;
   stale=true;validated=null;nativeActions.hidden=true;validate.disabled=download.disabled=exportOffline.disabled=true;message.textContent=staleMessage;
   return false;
 }
 section.checkStoredDraft=checkStoredDraft;
 const captured=()=>JSON.stringify({state:custom?storageValue():testTargetState(),metadata:Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value.trim()])),revision:data.revision});
 form.addEventListener('input',()=>{validated=null;download.disabled=true;nativeActions.hidden=true;if(checkStoredDraft()&&!current)message.textContent='';});
 if(issues.length)message.textContent='Draft checks found a warning. Validation will hold any edit that cannot be preserved exactly.';
 function save(){
   if(!checkStoredDraft())return;
   if(!validated?.blob||validated.stamp!==captured()){validated=null;download.disabled=true;message.textContent='Draft or pack details changed. Validate again.';return;}
   const url=URL.createObjectURL(validated.blob),link=el('a');link.href=url;link.download=custom?.title?'wotv-'+(custom.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'edit-pack')+'.zip':'wotv-'+u.id.toLowerCase().replaceAll('_','-')+'-test.zip';
   document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   message.textContent=validated?.handoffOnly?'Maintainer handoff downloaded; not an install-ready Offline bundle.':'ZIP downloaded locally. Nothing was submitted or applied.';
 }
 async function saveNative(table){
   if(current||!checkStoredDraft()||!validated||validated.stamp!==captured())return;
   const {pack,stamp}=validated;current=true;validate.disabled=true;
   for(const b of nativeActions.children)b.disabled=true;
   message.textContent='Rechecking the complete pack and building '+table+'.json.';
   try{
     const response=await fetch('/_offline/wotv-record-workbench/review-zip',{method:'POST',credentials:'same-origin',
       headers:{'content-type':'application/json','x-workbench-export':'native-table'},body:JSON.stringify({revision:data.revision,pack,nativeTable:table})});
     if(!response.ok){
       const result=await response.json().catch(()=>null);
       throw Error(result?.errors?.map(e=>e.detail).slice(0,6).join(' ')||result?.error||'Native table download failed.');
     }
     if(response.headers.get('content-type')!=='application/json')throw Error('The local checker did not return an edited JSON file.');
     const blob=await response.blob();
     if(!checkStoredDraft())return;
     if(!blob.size||stamp!==captured()||!section.isConnected)throw Error('The draft or pack details changed. Validate again.');
     const url=URL.createObjectURL(blob),link=el('a');link.href=url;link.download=table+'.json';
     document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
     message.textContent=table+'.json downloaded locally. Not installed or verified in-game.';
   }catch(error){message.textContent=error.message||'Native table download failed.';}
   finally{current=false;if(checkStoredDraft()){validate.disabled=false;for(const b of nativeActions.children)b.disabled=false;}}
 }
 form.addEventListener('submit',async event=>{
   event.preventDefault();if(current||!checkStoredDraft())return;
   validated=null;download.disabled=true;nativeActions.hidden=true;const stamp=captured(),meta=JSON.parse(stamp).metadata;
   try{
     if(!meta.title||!meta.notes)throw Error('Enter a title and notes before validation.');
     const localization=hasLocalization?compileLocalizationHandoff(localizationEntries):null;
     const options=localization?{offlineBundle:true}:undefined;
     const pack=custom?custom.compile(meta,options):(variants[u.id]?.copyOnWrite||variants[u.id]?.fullFork)?compileMaterializedExport(u,entries,rows,meta):compileReviewEditPack(u,entries,rows,meta,options);
     const {recordGraph,graphText,...plainPack}=pack;
     if(recordGraph&&graphText)await completeMaterializedEnglish(recordGraph,graphText);
     const nativeOnly=!recordGraph&&pack.new_rows.some(r=>r.table==='Artifact');
     current=true;validate.disabled=true;message.textContent='Checking this draft against Launcher data…';
     const response=await fetch('/_offline/wotv-record-workbench/review-zip',{method:'POST',credentials:'same-origin',
       headers:{'content-type':'application/json','x-workbench-export':nativeOnly?'validate-native':'validate'},body:JSON.stringify({revision:data.revision,pack:plainPack,...(recordGraph?{recordGraph,graphText:graphText||{},sources:exportSources(recordGraph)}:{}),...(nativeOnly?{nativeOnly:true}:{})})});
     if(!response.ok){
       const result=await response.json().catch(()=>null);
       const details=Array.isArray(result?.errors)?result.errors.slice(0,6).map(e=>e.at+': '+e.detail).join(' '):'';
       if(recordGraph){
         const enc=new TextEncoder(),failure=details||result?.error||'Native validation did not pass.';
         const blob=makeOfflineZip([{name:'edit-pack.json',bytes:enc.encode(JSON.stringify(plainPack,null,2))},{name:'materialized-records.json',bytes:enc.encode(JSON.stringify({recordGraph,text:graphText,validation:failure},null,2))}]);
         if(!checkStoredDraft()||stamp!==captured()||!section.isConnected)throw Error('The draft changed while validating.');
         validated={blob,stamp,pack,handoffOnly:true};download.disabled=false;message.textContent='Maintainer handoff available. '+(failure.startsWith('Launcher checker rejected this ZIP:')?'Orphen’s installed checker rejected the ZIP: '+failure.slice('Launcher checker rejected this ZIP:'.length).trim():'Workbench export preflight failed: '+failure);return;
       }
       throw Error(details||result?.error||'Local ZIP validation is not available.');
     }
     let blob=null;
     if(nativeOnly){if((await response.json())?.nativeOnly!==true)throw Error('The local checker did not verify the Offline-only changes.');}
     else{
       if(response.headers.get('content-type')!=='application/zip')throw Error('The local checker did not return a validated ZIP.');
       blob=await response.blob();if(!blob.size)throw Error('The local checker returned an empty ZIP.');
       if(localization&&!recordGraph){
         // The server validated exactly this record payload. New display keys
         // are a separate handoff, not fabricated native localization assets.
         const enc=new TextEncoder();
         blob=makeOfflineZip([
           {name:'edit-pack.json',bytes:enc.encode(JSON.stringify(pack))},
           {name:'localization-handoff.json',bytes:enc.encode(JSON.stringify(localization,null,2)+'\n')}
         ]);
       }
     }
     if(!checkStoredDraft())return;
     if(stamp!==captured()||!section.isConnected)throw Error('The draft or pack details changed. Validate again.');
     validated={blob,stamp,pack};download.disabled=nativeOnly;
     const tables=[...new Set([...pack.changes,...pack.new_rows].map(r=>r.table))].sort();
     nativeActions.replaceChildren(...tables.map(table=>button('Download '+table+'.json',()=>saveNative(table))));
     nativeActions.hidden=!tables.length;
     const routes=native.querySelector('.workbench-export-identities')||el('ul',undefined,'workbench-export-identities');
     routes.replaceChildren();
     for(const row of pack.new_rows.filter(r=>r.table==='Unit')){
       const li=el('li');li.append('New TEST ID: ',el('code',row.iname),' · Not automatically added to an Offline roster. Use the maintainer’s Offline self-mail workflow separately.');routes.append(li);
     }
     for(const id of new Set(pack.changes.filter(r=>r.table==='Unit').map(r=>r.iname))){
       const li=el('li');li.append('Existing TEST ID: ',el('code',id),' · Reuses its save identity. No new unit or mail needed.');routes.append(li);
     }
     native.append(routes);
     message.textContent=nativeOnly?'Passed local validation for Offline files only. This TMR pack cannot be downloaded as an Orphen ZIP. Not tested in-game.':
       localization?'Ready to download. The ZIP contains validated TEST records and the English text edits as a separate handoff, not game files.':
       'Passed local validation. Download the ZIP for maintainer review. Not tested in-game.'+exportNotice(response);
   }catch(error){message.textContent=error.message||'Local ZIP validation failed.';}
   finally{current=false;if(checkStoredDraft())validate.disabled=false;}
 });
}

function renderLocalPackReadiness(box,u,entries,rows){
 const issues=inspectLocalPackReadiness(u,entries,rows),checks=[...box.querySelectorAll('.test-link-check,.condition-pair-check,.distance-effect-check')];
 if(checks.some(section=>Number(section.dataset.issues)>0))issues.push('Resolve the flagged TEST links, buff conditions, or SkillExc distance links below.');
 const section=el('details',undefined,'local-pack-check');
 section.dataset.issues=String(issues.length);
 section.append(el('summary',issues.length?'Edit-pack checks: needs review':'Edit-pack checks: Launcher snapshot matches'));
 section.append(el('p','One JSON per pack: title, notes; changes (table, iname, field, before, after); new_rows (table, copy_of, iname and only differing fields); text (key, before, after). No deletes, economy or account edits.','sub'));
 if(issues.length){const ul=el('ul');for(const line of issues)ul.append(el('li',line));section.append(ul);}
 section.append(el('p','These are the current draft checks. ZIP validation also checks the pinned local Launcher data. That is not maintainer approval.','sub'));
 box.insertBefore(section,checks[0]||null);
 // The export belongs at the top of the unit review, not under source checks.
}
function paintReview(){
 if(!document.querySelector('#workbench-review-compact-style')){
   const style=el('style');style.id='workbench-review-compact-style';
   style.textContent=`
#review .review-unit .review-zip,#review .review-zip{margin:10px 0 18px;padding:14px;border:1px solid var(--edge);border-radius:8px;background:var(--surface,#342d23)}
#review .review-zip h4{font-size:1.2rem;margin:0 0 8px}#review .review-zip h5{font-size:1rem;margin:4px 0 8px}
#review .review-zip-form>label{display:inline-grid;grid-template-rows:auto auto;gap:4px;margin:4px 10px 8px 0;min-width:150px;max-width:100%}
#review .review-zip-form>label input{min-width:0;width:100%}
#review .review-source-checks{padding:9px 12px;border:1px solid var(--edge);border-radius:7px;margin:9px 0}
#review .review-zip button{min-height:42px;font-size:.95rem;padding:.55rem .85rem}#review .review-install-info{margin:8px 0;color:var(--sub)}
#review .review-columns{display:grid;grid-template-columns:minmax(0,1fr);gap:14px}
#review .review-columns .review-edits,#review .review-columns .review-links{display:block}
#review .review-record-group{min-width:0;margin:9px 0 15px;border:1px solid var(--edge);border-radius:7px;overflow:hidden}
#review .review-record-group h5{font-size:1rem;margin:0;padding:9px 12px;background:#ffffff08;color:var(--gold)}
#review .review-record-group .review-row{display:grid;grid-template-columns:minmax(125px,.65fr) minmax(230px,1.8fr) auto;align-items:center;gap:6px 12px;margin:0;padding:7px 12px;border-width:1px 0 0;border-radius:0}
#review .review-record-group .review-technical{grid-column:1/-1;margin:0}
#review .review-record-group .review-value{padding:4px 7px;text-align:left;min-width:0}
#review .review-record-group .review-value small{display:block}
#review .review-record-group [data-review-long-text] .review-values{align-items:start}
#review .review-record-group [data-review-long-text] .review-comparison{grid-column:1/-1;grid-row:2}
#review .review-record-group [data-review-long-text] .review-row-actions{grid-column:3;grid-row:1}
@media(max-width:700px){
 #review .review-record-group .review-row{grid-template-columns:minmax(0,1fr) auto;gap:6px}
 #review .review-record-group .review-comparison{grid-column:1/-1;grid-row:2}
 #review .review-record-group .review-row-actions,#review .review-record-group [data-review-long-text] .review-row-actions{grid-column:2;grid-row:1}
}
`;
   document.head.append(style);
 }
 const panel=$('#review'),head=el('div',undefined,'dev-pane-heading');
 head.append(el('h2','Review TEST drafts'),el('p','Browser drafts only. The proposal count includes value, text and link edits plus added effects. TEST copies and automatic isolation links are counted separately. Original files are unchanged.','sub'));panel.replaceChildren(head);
 if(formation.some(Boolean))panel.append(el('p',formation.map((slot,i)=>slot?'Slot '+(i+1)+': '+findUnit(slot.id).name+(slot.test?' (TEST) Lv. 140':'')+
   [slot.gear?.gear1,slot.gear?.gear2,slot.tmr].filter(Boolean).map(id=>' · '+formationGearName(id)).join(''):'Slot '+(i+1)+': empty').join(' | '),'note'));
 const summary=el('div',undefined,'review-summary');summary.setAttribute('aria-label','Filter drafts by unit');
 const opts=[['','All units'],...data.units.map(u=>[u.id,u.name])];
 for(const [id,label] of opts){
   const count=Object.values(draft).filter(d=>!id||d.unit===id).length+
     Object.values(copies).filter(c=>!id||c.unit===id).reduce((n,c)=>n+(c.attachments?.length||0)+Number(Boolean(c.effectRemoval))+Object.keys(c.effectOrder||{}).length+Object.keys(c.mixedEffectOrder||{}).length,0);
 const b=button(label+' · '+workbenchCountLabel(count),()=>{reviewScope=id;paintReview()});setPressed(b,reviewScope===id);summary.append(b);
 }
 if(activeEditPack)renderWholePack(panel);
 panel.append(summary);renderSourceReview(panel);
 let shown=0;
 for(const u of data.units){
   if(reviewScope&&reviewScope!==u.id)continue;
   const entries=Object.entries(draft).filter(([,d])=>d.unit===u.id);
   const newRows=Object.entries(copies).filter(([,c])=>c.unit===u.id);
   if(!entries.length&&!newRows.length&&!reviewLoadIssues.some(w=>w.unit===u.id))continue;
   shown++;
   const box=el('section',undefined,'panel review-unit');box.append(el('h3',effectiveTestUnitName(u)));
   const variant=variants[u.id], bindings=Object.entries(variant?.kit||{});
   if(!activeEditPack)renderReviewZip(box,u,entries,newRows,inspectLocalPackReadiness(u,entries,newRows));
   if(variant)box.append(el('p','Lv. '+variant.level+' · Browser TEST kit','sub'));
   renderReviewAbilityChips(box,u,entries,variant);
   renderTestLinkCheck(box,u);renderConditionPairCheck(box,u);renderDistanceEffectCheck(box,u);renderLocalPackReadiness(box,u,entries,newRows);
   const checks=[...box.querySelectorAll(':scope > .local-pack-check,:scope > .test-link-check,:scope > .condition-pair-check,:scope > .distance-effect-check')];
   if(checks.length){
     const issues=checks.reduce((sum,node)=>sum+Number(node.dataset.issues||0),0);
     const disclosure=el('details',undefined,'review-source-checks');disclosure.open=issues>0;
     disclosure.append(el('summary',issues?'Draft checks need attention':'Draft checks passed'),...checks);
     box.append(disclosure);
   }
   const grid=el('div',undefined,'review-columns'),changes=el('section',undefined,'review-edits'),links=el('section',undefined,'review-links');
   changes.append(el('h4','Value and text edits'));links.append(el('h4','Rewired TEST links'));
   let editCount=0,linkCount=0;
   const attachmentTargets=new Set();
   for(const [k,c] of newRows)if(c.effectOrder||c.mixedEffectOrder){
     const material=materializeFullFork(u);
     for(const lane of new Set([...Object.keys(c.effectOrder||{}),...Object.keys(c.mixedEffectOrder||{})])){
       const row=el('article',undefined,'review-binding'),label=ids=>ids?.map(id=>nativeBuffLabel(id,material)+' ('+id+')').join(' → ')||'Empty';
       row.dataset.effectOrder=lane;
       row.append(el('strong',reviewRecordName(k,u)+' · '+effectSides[lane]+' · '+c.iname),
         reviewValues(label(sourceFor(k).raw[lane]||[]),material?label(material['Skill:'+c.iname]?.[lane]):'Unresolved links'));
        if(c.mixedEffectOrder?.[lane])row.append(button('Discard mixed order',()=>{
          rememberUndo();delete c.mixedEffectOrder[lane];
          if(!Object.keys(c.mixedEffectOrder).length)delete c.mixedEffectOrder;
          persist();paint();
        }));
        links.append(row);linkCount++;
      }
    }
    for(const [key,c] of newRows)for(const e of scanAttachments(u,key).good){
     const owner=sourceFor(key),lane=scanAttachments(u,key).good.filter(link=>link.lane===e.lane);
     const index=c.mixedEffectOrder?.[e.lane]?mixedLaneTokens(c,owner,e.lane).indexOf('a:'+e.to):(owner.raw[e.lane]?.length||0)+lane.findIndex(link=>link.to===e.to);
     const row=el('article',undefined,'review-binding');row.dataset.reviewKind='added-link';
     row.append(el('strong',reviewRecordName(key,u)+' · Added '+attachmentLanes[e.lane].toLowerCase()),
       reviewValues('Not assigned',reviewRecordName(e.to,u)+' (new TEST copy)'),
       button('Discard addition',()=>{
         rememberUndo();
         if(!detachTestAttachment(u,key,e))return;
         trimSelectiveFork(u);persist();status('Discarded the TEST link. The source record was not changed.');paint();
       }),
       reviewTechnical([['Table',owner.table],['Original ID',owner.id],['Ability TEST ID',c.iname],['Exact field',e.lane+'.'+index+(e.lane==='replace'?'.skill_after':'')],['Upgrade base',e.from&&sourceFor(e.from)?.id],['Donor table',sourceFor(e.to)?.table],['Copied from',data.records[copies[e.to].source]?.id],['New TEST ID',copies[e.to].iname]]));
     links.append(row);attachmentTargets.add(e.to);linkCount++;
   }
   for(const [key,c] of newRows){
     const rm=c.effectRemoval,twin=rm&&validEffectRemoval(u,key);if(!twin)continue;
     const effect=reviewRecordName('Buff:'+rm.before,u),row=el('article',undefined,'review-binding');
     row.dataset.effectRemoval=c.iname;
     row.append(el('strong',reviewRecordName(key,u)+' · Remove inherited effect'),reviewValues(effect,'Removed from TEST'),
       button('Discard removal',()=>{rememberUndo();delete copies[key].effectRemoval;trimSelectiveFork(u);persist();paint();}),
       reviewTechnical([['Table',sourceFor(key).table],['Original ID',sourceFor(key).id],['Ability TEST ID',c.iname],['Exact field',rm.lane+'.'+rm.index],['Removed effect ID',rm.before]]));
     links.append(row);linkCount++;
   }
   const recordGroups=new Map(),seenGearAssignments=new Set();
   const exactRef=(target,id)=>copies[id]?.iname||(copies[id]?id:sourceFor(target+':'+id)?.id||id);
   for(const [id,d] of entries){
     const r=sourceFor(d.key),field=r.fields.find(f=>fieldsKey(f.path)===fieldsKey(d.path));
     const authoredGear=copies[d.after]?.externalSkillFor?.artifact&&gearAbilityAssignment(u,r,field,d.after);
     if(authoredGear&&seenGearAssignments.has(d.after))continue;
     if(authoredGear)seenGearAssignments.add(d.after);
     const linked=field?.kind==='reference',row=el('article',undefined,'review-row'),title=authoredGear?'Granted ability · all five ranks':reviewHeading(d,r,field);
     const datum=el('div',undefined,'review-datum');
     datum.append(el('strong',title));
     if(linked)datum.append(el('small',reviewRecordName(d.key,u)));
     const right=el('div',undefined,'review-comparison');
     right.append(reviewValues(reviewValue(d,r,field,d.before,u),reviewValue(d,r,field,d.after,u)));
     const tech=reviewTechnical([['Table',r.table],['Original ID',r.id],['TEST ID',copies[d.key]?.iname|| (copies[d.key]?d.key:'')],['Exact field',field?.nativeAbilityPreset||(d.path[0]===damageElementPath?'elem_pri / elem':d.path[0]==='$piercing'?'line + pierce':d.path.join('.'))],['Before',linked?exactRef(field.target,d.before):format(d.before)],['After',linked?exactRef(field.target,d.after):format(d.after)],['Original trigger',field?.kind==='preset'&&!field.lane&&!['$piercing',damageElementPath].includes(field.path[0])?presetDisplay(field,d.before):''],['New trigger',field?.kind==='preset'&&!field.lane&&!['$piercing',damageElementPath].includes(field.path[0])?presetDisplay(field,d.after):'']]);
     const tools=el('div',undefined,'review-row-actions');
     const discard=button('Discard proposal',()=>{
       // Repaint destroys the clicked node. Prefer the next surviving proposal in
       // this column, then the previous one, without jumping to another unit.
       const siblings=[...row.parentElement.querySelectorAll('[data-review-discard]')];
       const at=siblings.indexOf(discard);
       const nearby=[...siblings.slice(at+1),...siblings.slice(0,at).reverse()].map(b=>b.dataset.reviewDiscard);
       rememberUndo();if(authoredGear){if(!restoreGearAbility(u,d.after))return;}else{delete draft[id];if(isTriggerPath(d.path))syncConditionPair(d.key);}
       trimSelectiveFork(u);persist();status('Proposal discarded. You can undo this.');paint();
       const rebuilt=new Map([...panel.querySelectorAll('[data-review-discard]')].map(b=>[b.dataset.reviewDiscard,b]));
       (nearby.map(key=>rebuilt.get(key)).find(Boolean)||panel.querySelector('.review-summary button[aria-pressed="true"]')||$('#reviewTab')).focus();
     });
     discard.dataset.reviewDiscard=id;
     discard.setAttribute('aria-label','Discard proposal: '+title+(r.table==='Unit'?'':' for '+reviewRecordName(d.key,u))+' on '+u.name+' (TEST)');
     tools.append(discard);
     row.dataset.reviewKind=linked?'link':'value';row.append(datum,right,tools,tech);
     if(linked){links.append(row);linkCount++;}
     else{
       if(!recordGroups.has(d.key)){
         const group=el('section',undefined,'review-record-group');
         group.dataset.reviewRecord=d.key;group.append(el('h5',reviewRecordName(d.key,u)));
         changes.append(group);recordGroups.set(d.key,group);
       }
       if(field?.kind==='text')row.dataset.reviewLongText='';
       recordGroups.get(d.key).append(row);editCount++;
     }
   }
   const unchanged=el('details',undefined,'review-unchanged-assignments'),unchangedBody=el('div');
   const plan=checkedTestPlan(variant);
   const explicitlyRewired=new Set();
   for(const [,edit] of entries){
     const source=sourceFor(edit.key);
     if(source?.fields.some(f=>f.kind==='reference'&&fieldsKey(f.path)===fieldsKey(edit.path))){
       explicitlyRewired.add(edit.key);
       if(copies[edit.after])explicitlyRewired.add(edit.after);
     }
   }
   for(const [src,dst] of bindings){
     const row=el('article',undefined,'review-binding');row.dataset.reviewKind='binding';
     const name=reviewRecordName(src,u);
     const auto=(variant?.fullFork||variant?.copyOnWrite)&&plan.roots[src]===dst&&isTestTarget(u,dst)&&copies[dst].source===src&&!explicitlyRewired.has(dst);
     const board=sourceFor(src)?.table==='UnitAbilityBoard';
     const title=auto?(board?'Ability board · automatic TEST copy':name+' · automatic TEST link'):name+' · proposed TEST assignment';
     row.append(el('strong',title),reviewValues(name+' (original)',reviewRecordName(dst,u)+' (TEST copy)'),reviewTechnical([['Table',sourceFor(src)?.table],['Original ID',sourceFor(src)?.id],['TEST ID',copies[dst]?.iname||dst],
       ...Object.values(plan.edges).filter(edge=>edge.to===dst).map(edge=>['Referenced by',copies[edge.owner]?.iname+' / '+edge.path.join('.')]) ]));
     (auto?unchangedBody:links).append(row);
   }
   if(unchangedBody.childElementCount){
     const count=unchangedBody.childElementCount;
     unchanged.append(el('summary',count+' automatic TEST '+(count===1?'link':'links')),
       el('p','These links keep the TEST kit on its own copies. The record IDs change, but an automatic link is not a proposed ability or assignment edit.','sub'),unchangedBody);
     links.append(unchanged);
   }
   if(!editCount)changes.append(el('p','No proposed value or text edits.','sub'));
   if(!linkCount&&!bindings.length)links.append(el('p','No links changed.','sub'));
   grid.append(changes,links);box.append(grid);
   if(newRows.length){
     const list=el('details',undefined,'review-copies');list.append(el('summary','TEST copies ('+newRows.length+')'));list.open=true;
     for(const [k,c] of newRows){
       const copyRow=el('div',undefined,'bar custom-copy-review');copyRow.dataset.copy=k;
       const attached=variant?.key===k||bindings.some(([,x])=>x===k)||entries.some(([,e])=>e.after===k)||attachmentTargets.has(k);
       copyRow.append(el('span',reviewRecordName(k,u)),el('small',attached?'Assigned in this draft':'Unassigned'),button('Remove TEST copy',()=>showCustomCopyRemoval(k)),reviewTechnical([['Table',sourceFor(k)?.table],['Original ID',sourceFor(k)?.id],['TEST ID',c.iname||k]]));
       if(!attached)reviewUnassignedBuffSlots(copyRow,u,sourceFor(k));
       list.append(copyRow);
     }
     box.append(list);
   }
   panel.append(box);
 }
 if(!shown)panel.append(el('p',reviewScope?'No changes for this unit.':'No staged draft changes.','note'));
 panel.append(el('p','Current handoff: a locally validated ZIP for orphenlegato to implement and test on his localized server. Workbench can validate and download supported TEST drafts locally. It does not apply or submit changes. A future isolated offline apply workflow is separate and not verified.','note'));
}

function paintSource(){
 const p=$('#sourceView'),head=el('div',undefined,'dev-pane-heading');
 head.append(el('h2','Source and scope'),el('p',data.source.replace('Tactician Launcher','Tactician’s Studio'),'sub'));
 const facts=el('dl',undefined,'dev-source-facts');
 for(const [label,value] of [['Launcher version',data.launcherVersion],['Units in Workbench',data.units.length],['Indexed records',Object.keys(data.records).length]]){
   const item=el('div');item.append(el('dt',label),el('dd',String(value)));facts.append(item);
 }
 p.replaceChildren(head,facts,el('p',data.namesSource,'sub'),
  el('p','Pinned at '+data.capture+' UTC · '+data.launcherVersion,'sub'),el('code','Source SHA-256: '+data.revision),el('p',data.localeNote,'note'));
 const list=el('ul');for(const u of data.units)list.append(el('li',u.name+' · '+u.variant+' · '+u.id+' · '+u.records.length+' linked rows · '+u.boardNodes+' board nodes'));p.append(list);
 const d=el('details');d.append(el('summary','Exact Tactician file hashes'),el('pre',JSON.stringify(data.files,null,2)));p.append(d);
 if(Object.keys(data.localization||{}).length){const l=el('details');l.append(el('summary','Located localization assets'),el('p',data.localeNote),el('pre',JSON.stringify(data.localeProvenance?.bundle?data.localeProvenance:data.localization,null,2)));p.append(l);}
 p.append(el('p','Bounds reflect observed values in this pinned snapshot, not approval by orphenlegato’s checker. Excluded: all other units, account data, summon/shop/reward tables, and FFT-only map/ROM tools.','note'));
}


const kitSections=[
 ['Stats','Base stats and growth'],['Jobs','Job stats and prerequisites'],['Skill Sets','Ability and passive assignments'],
 ['Abilities','Attack, cost, range and scaling'],
 ['Effects','Buffs, procs and linked conditions'],['Board','Ability board nodes and requirements'],
 ['Dream','Dream Enhancement'],['Equipment','Signature equipment and TMR ability'],['Text','English names and descriptions']
];
// A Workbench view preference, independent of the source revision and all TEST drafts.
const inheritedSubjobPreference='visions-workbench:hide-inherited-subjob-abilities';
function readInheritedSubjobPreference(){
 try{return localStorage.getItem(inheritedSubjobPreference)==='1';}catch{return false;}
}
function setInheritedSubjobsHidden(hidden){
 hideSubjobs=hidden;
 try{localStorage.setItem(inheritedSubjobPreference,hidden?'1':'0');}catch{/* Keep the filter usable for this visit. */}
}
let kitSection='Unit', kitPick='', kitFacet='', kitQuery='', jobAdvanced=false, skillAdvanced=false, hideSubjobs=readInheritedSubjobPreference(), hideSubjobEffects=false;
let dossierTab='Active Abilities',dossierQuery='';
let allEffectsScope=false,searchedRecordReveal=null;

const abilityScopeCache=new Map();
function indexedAbilityScope(u){
 if(abilityScopeCache.has(u.id))return abilityScopeCache.get(u.id);
 const raw=sourceFor('Unit:'+u.id).raw, board=sourceFor('UnitAbilityBoard:'+u.id)?.raw?.panels||[];
 const inScope=new Set(u.records), families=new Map(),todo=[];
 const relevant=new Set(['Skill','SkillExc','Buff','BuffCustomCondition','UnitExStarSkill','UnitExStarSkillSet']);
 const enqueue=(k,kind)=>{if(inScope.has(k))todo.push([k,kind]);};
 for(const id of [raw.atkskl,raw.limit,...raw.mstskl||[]])if(id)enqueue('Skill:'+id,'main');
 for(const n of board){
   if(![1,2,3].includes(n.applicable_job)||!n.value)continue;
   for(const type of ['Skill','Buff'])enqueue(type+':'+n.value,n.applicable_job===1?'main':'sub');
 }
 for(const [slot,id] of (raw.jobsets||[]).entries()){
   for(const k of sourceFor('Job:'+id)?.links||[])if(k.startsWith('Skill:'))enqueue(k,slot===0?'main':'sub');
 }
 for(const row of raw.ccsets||[])for(const k of sourceFor('Job:'+row.m)?.links||[])if(k.startsWith('Skill:'))enqueue(k,'main');
 for(const k of sourceFor('Unit:'+u.id).links||[])if(k.startsWith('UnitExStar:')){
   const dream=sourceFor(k);
   for(const to of dream.links||[])if(relevant.has(sourceFor(to)?.table))enqueue(to,'main');
 }
 for(let i=0;i<todo.length;i++){
   const [k,kind]=todo[i],kinds=families.get(k)||new Set();
   if(kinds.has(kind))continue;kinds.add(kind);families.set(k,kinds);
   for(const to of sourceFor(k)?.links||[])if(relevant.has(sourceFor(to)?.table))enqueue(to,kind);
 }
 abilityScopeCache.set(u.id,families);return families;
}
function provenSubjobOnly(k){
 const kinds=indexedAbilityScope(unit).get(copies[k]?.source||k);
 return kinds?.has('sub')===true&&!kinds.has('main');
}
function visibleAbilityReference(k){
 const active=kitSection==='Abilities'?hideSubjobs:kitSection==='Effects'?hideSubjobEffects:false; return (searchedRecordReveal?.unit===unit.id&&searchedRecordReveal.key===k)||!active||!provenSubjobOnly(k);
}

const kitVal=(k,f)=>forkValue(unit,k,f);
const kitEditVal=(k,f)=>kitVal(copies[k]?k:formRecord(k),f);
const kitFields=(r,test)=>r.fields.filter(test);
const kitPath=(f,...parts)=>parts.every((p,i)=>f.path[i]===p);
function kitRecords(section){
 const local=Object.keys(copies).filter(k=>copies[k].unit===unit.id);
 const rows=[...unit.records,...local].map(k=>[k,sourceFor(k)]);
 return rows.filter(([k,r])=>{
  switch(section){
   case 'Stats':return r.table==='Unit';
   case 'Jobs':return ['Job','JobLvTbl','JobMaterialItem','UnitAwakeRecipe'].includes(r.table);
   case 'Skill Sets':return r.table==='Unit'||r.table==='Job'||r.table==='UnitExStarSkill';
   case 'Abilities':return r.table==='Skill'&&!isMasterySkill(k)&&visibleAbilityReference(k);

   case 'Effects':return ['Buff','BuffCustomCondition','SkillExc'].includes(r.table)&&visibleAbilityReference(k);
   case 'Board':return r.table==='UnitAbilityBoard';
   case 'Dream':return r.table.startsWith('UnitExStar');
   case 'Equipment':return r.table==='Artifact';
   case 'Text':return r.fields.some(f=>f.kind==='text');
  }
 });
}
function setKitSection(section,k='',jobRole=''){
 if(section==='Jobs')kitJobRole=jobRole;
 effectTreePath=[];allEffectsScope=false;if(searchedRecordReveal?.key!==k)searchedRecordReveal=null;kitSection=section;kitPick=k;kitFacet='';kitQuery='';jobAdvanced=section==='Jobs'&&Boolean(k&&!isMasterySkill(k)&&!jobSlots(unit,{drafted:true}).some(x=>x.key===k));skillAdvanced=section==='Skill Sets'&&Boolean(k&&sourceFor(k)?.table!=='Unit');view='kit';paint();
}
function kitJump(k){
 if(!validScope(unit,k))return;
 const r=sourceFor(k);
 const s=r.table==='Skill'?(isMasterySkill(k)?'Jobs':'Abilities'):r.table==='Artifact'?'Equipment':r.table==='Unit'?'Stats':r.table==='UnitAbilityBoard'?'Board':r.table.startsWith('UnitExStar')?'Dream':/^(Job|UnitAwake)/.test(r.table)?'Jobs':'Effects';
 setKitSection(s,k);
 $('#kitDetail h2')?.focus({preventScroll:true});
}
function kitField(k,f,compact=false,onStage=null){
 const row=el('label',undefined,'kit-field');
 const jobNode=forkGraph(unit).get(copies[k]?.source||k);
 // Inactive subjob movement does not change the active main job. Native
 // subjob contribution and direct growth rows are authorable on demand.
 if(sourceFor(k)?.table==='Job'&&(!jobNode&&!isTestTarget(unit,k)||jobNode?.optionalSubjob&&!['sub_rate','ranks'].includes(f.path[0]))){
   row.append(el('strong',compact?f.name.split(' · ').at(-1):f.name),el('span',String(f.before)+' · Shared job (read-only)'));
   return row;
 }
 const active=x=>f.effectAuto?kitVal(k,x):kitEditVal(k,x);
 row.append(el('strong',compact?f.name.split(' · ').at(-1):f.name));
 let input;
 if(f.kind==='reference'){
   input=el('select');
   for(const ref of refOptions(unit,f,k).filter(ref=>ref.id===active(f)||ref.id===f.before||visibleAbilityReference(copies[ref.id]?ref.id:f.target+':'+ref.id))){const p=f.refText?f.refText(ref.id):referenceText(f.target,ref.id),o=el('option',p.name);o.title=p.description;o.value=ref.id;input.append(o);}
 }else if(f.kind==='preset'){
   input=el('select');presetOptions(input,f);
 }else if(f.kind==='choice'){
   input=el('select');
   if(f.geometryRadius)populateGeometryChoices(input,sourceFor(k),f,active,active(f));
   else for(const value of f.choices){const o=el('option',f.choiceText?f.choiceText(value):value);o.value=value;input.append(o);}
 }else if(f.kind==='text'){
   input=el(f.path[1].endsWith('Expr')?'textarea':'input');if(input.tagName==='TEXTAREA')input.rows=3;input.required=true;input.maxLength=12000;
 }else{
   input=el('input');input.type='number';input.min=f.min;input.max=f.max;input.step=1;input.required=true;
 }
 input.value=active(f);input.dataset.path=fieldsKey(f.path);
 const showSource=()=>{const ref=f.kind==='reference'?(f.refText?f.refText(active(f)):referenceText(f.target,active(f))):null;source.textContent=ref?(displayEnglish(ref.description)||ref.context||'No verified English description for this linked record.'):'Source: '+(f.kind==='preset'?(presetDisplay(f,f.before)):f.choiceText?f.choiceText(f.before):f.before);row.classList.toggle('kit-changed',active(f)!==f.before);};
 const source=el('small');input.disabled=f.effectViewOnly||(['reference','choice','preset'].includes(f.kind)?input.options.length<2:f.kind!=='text'&&f.min===f.max);
 input.onchange=()=>{
   const v=['text','reference','preset'].includes(f.kind)?input.value:f.kind==='choice'?Number(input.value):input.valueAsNumber;
   const r=sourceFor(k);
   const counterpart=r.table==='Skill'&&['range_l','range_m'].includes(f.path[0])?r.fields.find(x=>x.path.length===1&&x.path[0]===(f.path[0]==='range_l'?'range_m':'range_l')):null;
   const invalidRange=counterpart&&(f.path[0]==='range_l'?v<active(counterpart):v>active(counterpart));
   
   const result=!input.value.trim()||!input.checkValidity()||invalidRange?{ok:false}:f.effectAuto?saveEffectField(k,f,v):{ok:stageTestEdit(k,f.path,v)};
   if(!result.ok){
     input.value=active(f);
     status(result.error|| (invalidRange?'Minimum range cannot exceed maximum range.':f.kind==='preset'||r.table==='Buff'?'Rejected: restore overlapping effect values or profiles before changing this field.':'Rejected: outside the verified Launcher range or eligible references.'),true);return;
   }
   persist();updateUndo();$('#reviewTab').textContent=workbenchReviewTabLabel();showSource();status(result.copied?'Made and linked a TEST effect copy. Original unchanged.':'Saved to '+unit.name+' (TEST). Original unchanged.');if(result.copied){paint();document.querySelector('.effect-editor input:not(:disabled)')?.focus({preventScroll:true});return;}onStage?.();
 };
 row.append(input.tagName==='SELECT'&&input.disabled&&input.options.length===1
   ?el('span',input.options[0].textContent):input,source);showSource();
 if(f.powerOffset){
   const hint=el('small',damageOffsetHelp(active(f)),'sub');hint.dataset.damageOffsetHelp=f.path[0];
   input.addEventListener('change',()=>{hint.textContent=damageOffsetHelp(active(f));});
   row.append(hint);
 }
 if(f.kind==='reference'){
   const follow=button('Open linked record',()=>{const v=active(f);kitJump(copies[v]?v:f.target+':'+v);});
   row.append(follow);
 }else if(f.kind==='choice')row.append(el('small',f.choiceText?'Only options observed in the same Launcher record shape are available.':'Codes verified for the source skill shape'));
 else if(!['text','preset'].includes(f.kind)&&!input.disabled)row.append(el('small','Observed: '+f.min+' to '+f.max));
 return row;
}
function kitPanel(parent,title,k,fields,compact=false){
 if(!fields.length)return;
 const panel=el('section',undefined,'kit-panel'),grid=el('div',undefined,'kit-fields');
 panel.append(el('h3',title),grid);for(const f of fields)grid.append(kitField(k,f,compact));parent.append(panel);
}
function kitLinks(parent,title,keys,present=null){
 keys=[...new Set(keys)].filter(k=>validScope(unit,k)&&visibleAbilityReference(k));
 if(!keys.length)return;
 const p=el('section',undefined,'kit-panel'),row=el('div',undefined,'links');p.append(el('h3',title),row);
 for(const k of keys){const p=present?present(k):recordPresentation(sourceFor(k)),b=button(p.name,()=>kitJump(k));b.title=p.description||p.context;row.append(b);}
 parent.append(p);
}
function facetButtons(parent,opts,render){
 const bar=el('div',undefined,'bar kit-facets');parent.append(bar);
 const draw=()=>{bar.replaceChildren();for(const [id,label] of opts){const b=button(label,()=>{kitFacet=id;draw();render()});setPressed(b,kitFacet===id);bar.append(b);}};
 if(!opts.some(([id])=>id===kitFacet))kitFacet=opts[0]?.[0]??'';
 draw();render();
}
function kitStatus(parent,k,r,which='status'){
 const array=r.raw[which]||[];
 if(!array.length)return;
 const grid=el('div');
 const render=()=>{grid.replaceChildren();kitPanel(grid,which==='status'?'Stats':'Contribution at this rank',k,kitFields(r,f=>kitPath(f,which,Number(kitFacet))),true);};
 const descriptor=r.table==='Unit'?['Base','Growth 2','Growth 3']:r.table==='Artifact'?[]:[];
 facetButtons(parent,array.map((_,i)=>[String(i),descriptor[i]||(which==='ranks'?'Rank ':'Tier ')+(i+1)]),render);
 parent.append(grid);
}
const commonAbilityPaths=new Set(['cap','lvup_cost_rate','count','cost_ap','cost_mp','charge']);
function abilityLane(f){
 if(f.kind==='text'||f.kind==='reference'||f.kind==='preset')return null;
 return f.path.length===1&&commonAbilityPaths.has(f.path[0])?'common':'specific';
}
const abilityFamily=r=>JSON.stringify(['slot','type','timing','eff_type','cost_type','atk_type'].map(x=>r.raw[x]??null));
function abilityPaste(parent,k,r){
 if(r.table!=='Skill')return;
 const bar=el('div',undefined,'bar form-paste');
 bar.append(button('Copy ability fields',()=>{
   clipboard={name:r.name,family:abilityFamily(r),fields:r.fields.filter(abilityLane).map(f=>({path:f.path,kind:f.kind,lane:abilityLane(f),value:kitVal(k,f)}))};
   status('Copied fields from '+r.name+'. Pick a different TEST ability to paste.');paint();
 }));
 if(copies[k]&&clipboard){
  const matched=clipboard.family===abilityFamily(r);
  for(const [lane,label] of [['common','Paste common'],['specific','Paste specific'],['all','Paste all eligible fields']]){
   const fields=r.fields.filter(f=>abilityLane(f)&&(lane==='all'||abilityLane(f)===lane));
   const map=new Map(clipboard.fields.map(f=>[fieldsKey(f.path),f]));
   const matchedFields=fields.filter(f=>map.get(fieldsKey(f.path))?.kind===f.kind);
   const b=button(label,()=>{
    const prior=JSON.stringify(draft);
    let applied=0;
    const changes=matchedFields.map(f=>[f,map.get(fieldsKey(f.path)).value]).filter(([f,v])=>kitVal(k,f)!==v);
    changes.sort(([a,av],[b,bv])=>{
      const order=(f,v)=>f.path[0]==='range_l'&&v>kitVal(k,f)?-1:f.path[0]==='range_m'&&v<kitVal(k,f)?-1:0;
      return order(a,av)-order(b,bv);
    });
    rememberUndo();
    for(const [f,value] of changes){
      if(!stage(k,f.path,value,false)){draft=JSON.parse(prior);undoStack.pop();status('Paste rejected: a field combination is not valid for this TEST ability. Nothing changed.',true);return;}
      applied++;
    }
    if(!applied){undoStack.pop();status('Those values already match. Nothing changed.');return;}
    persist();status('Pasted '+applied+' fields from '+clipboard.name+' into the TEST copy.');paint();
   });
   b.disabled=(lane!=='common'&&!matched)||!matchedFields.length;bar.append(b);
  }
 }
 parent.append(bar);
 if(clipboard)parent.append(el('small','Clipboard: '+clipboard.name+' · text and linked IDs are not pasted.'));
}


const abilityUnlockCache=new Map();
function abilityUnlocks(r,u=unit){
 if(!r||r.table!=='Skill')return {levels:[],ex:false,masteries:[],limit:false};
 const cacheKey=u.id+'|'+r.id;
 if(abilityUnlockCache.has(cacheKey))return abilityUnlockCache.get(cacheKey);
 const unitRaw=sourceFor('Unit:'+u.id).raw,board=sourceFor('UnitAbilityBoard:'+u.id)?.raw?.panels||[];
 const baseMax=sourceFor('Job:'+unitRaw.jobsets?.[0])?.raw?.ranks?.length;
 const allowed=new Set(u.records),levels=new Map(),masteries=new Set(),seen=new Set();
 let ex=false;
 function collect(id,trace=true){
   if(seen.has(id))return;
   seen.add(id);
   for(const panel of board){
     if(panel.value!==id||!Number.isInteger(panel.need_level)||panel.need_level<=0)continue;
     const job=panel.get_job??panel.applicable_job;
     const l=panel.need_level;levels.set(l+'|'+job,{level:l,job});
     if(job===1&&Number.isInteger(baseMax)&&l>baseMax&&unitRaw.ccsets?.some(x=>x.m))ex=true;
   }
   const m=unitRaw.mstskl?.indexOf(id)??-1;if(m>=0)masteries.add(m+1);
   for(const key of trace?(sourceFor('Skill:'+id)?.incoming||[]):[]){
     if(!allowed.has(key)||!key.startsWith('Skill:'))continue;
     const parent=sourceFor(key);
     for(const change of parent?.raw?.replace||[]){
       if(change.skill_after!==id)continue;
       collect(parent.id,false);
       if(change.skill_base!==id)collect(change.skill_base);
     }
   }
 }
 collect(r.id);
 const ordered=[...levels.values()].sort((a,b)=>a.level-b.level||a.job-b.job);
 const result={levels:ex?ordered.filter(l=>l.job!==1||l.level>baseMax):ordered,ex,masteries:[...masteries].sort(),limit:unitRaw.limit===r.id};
 abilityUnlockCache.set(cacheKey,result);return result;
}
function abilityUnlockTags(r){
 const x=abilityUnlocks(r),row=el('span',undefined,'ability-unlock-tags');
 for(const l of x.levels){
   const tag=el('span','J'+l.level+(l.job===2?' · Subjob 1':l.job===3?' · Subjob 2':''),'ability-unlock-tag');
   tag.title='Board requirement: Job Lv. '+l.level;row.append(tag);
 }
 if(x.ex)row.append(el('span','EX ability','ability-unlock-tag ex'));
 for(const i of x.masteries)row.append(el('span','MA'+i,'ability-unlock-tag'));
 if(x.limit)row.append(el('span','Limit Break','ability-unlock-tag'));
 return row;
}
const nativeRolesByUnit=new WeakMap();
function nativeAbilityRoles(u){
 if(nativeRolesByUnit.has(u))return nativeRolesByUnit.get(u);
 const profile=data.records['Unit:'+u.id].raw,scope=new Set(u.records);
 const roles=new Map(),owners=new Map(),routes=new Map();
 const record=k=>scope.has(k)?data.records[k]:null;
 const board=record('UnitAbilityBoard:'+u.id);
 for(const panel of board?.raw.panels||[])if(panel.panel_effect_type===1&&record('Skill:'+panel.value))
   roles.set(panel.value,0);
 const gear=record('Artifact:'+profile.trust);
 for(let rank=1;rank<=5;rank++)for(const id of gear?.raw['skl'+rank]||[])
   if(record('Skill:'+id))roles.set(id,55);
 const set=record('UnitExStarSkillSet:'+profile.ex_star?.skill_set_id);
 for(const key of set?.raw.skills||[]){
   const link=record('UnitExStarSkill:'+key);
   for(const id of link?.raw.skills||[]){
     const skill=record('Skill:'+id);
     if(skill?.raw.slot!==3||skill.raw.type!==3)continue;
     roles.set(id,50);
     if(!routes.has(id))routes.set(id,[]);
     routes.get(id).push(key);
   }
 }
 for(const key of u.records){
   const r=record(key);
   if(r?.table!=='Skill'||roles.has(r.id)||profile.atkskl===r.id||profile.limit===r.id||profile.mstskl?.includes(r.id))continue;
   const parents=new Map();
   for(const via of r.incoming||[]){
     const node=record(via);
     if(!node)continue;
     const paths=node.fields.filter(f=>f.target==='Skill'&&f.before===r.id);
     if(node.table==='Skill'){
       for(const f of paths)if(f.path[0]==='replace'&&f.path[2]==='skill_after')
         parents.set(node.id,via+' · '+f.path.join('.'));
     }else if(['SkillExc','Buff'].includes(node.table)&&paths.length){
       for(const addr of node.incoming||[]){
         const parent=record(addr);
         if(parent?.table==='Skill'&&parent.links.includes(via))
           parents.set(parent.id,via+' · '+paths[0].path.join('.'));
       }
     }
   }
   if(parents.size)owners.set(r.id,parents);
 }
 const result={roles,owners,routes};nativeRolesByUnit.set(u,result);return result;
}
function abilityAbilityOrder(r){
 const u=abilityUnlocks(r);
 if(r.id===sourceFor('Unit:'+unit.id).raw.atkskl)return -1;
 if(u.limit)return 70;
 if(u.levels.length)return u.levels[0].level;
 if(u.masteries.length)return 40+u.masteries[0];
 const role=nativeAbilityRoles(unit).roles.get(r.id);
 if(role!==undefined)return role;
 return 60;
}
function abilitySectionName(order){
 if(order===-1)return 'Normal attack';
 if(order===0)return 'Starting abilities';
 if(order===50)return 'Reincarnation Passives';
 if(order===55)return 'Equipment abilities';
 if(order<40)return 'Job Lv. '+order;
 if(order<50)return 'Master Ability '+(order-40);
 if(order===70)return '';
 return 'Other linked abilities';
}

const abilityNumericUpgradeLabels={range_s:'Aim pattern',range_m:'Minimum cast range',range_l:'Maximum cast range',range_h:'Cast height',
 eff_s:'Area pattern',eff_l:'Area radius',eff_h:'Area height',cost_ap:'AP cost',cost_mp:'TP cost',count:'Uses',charge:'Cast time',ct_spd1:'Cast speed',hit:'Hit Rate',crt_hit:'Critical Hit Rate',eff_val:'Effect magnitude (initial)',eff_val1:'Effect magnitude (max)',eff_rate:'Application rate (initial)',eff_rate1:'Application rate (max)'};
const abilityAreaKeys=new Set(['eff_s','eff_l','eff_h','eff_type']);
function upgradePairs(k,r){
 return (r.raw.replace||[]).flatMap((pair,i)=>{
   const before=r.fields.find(f=>fieldsKey(f.path)===fieldsKey(['replace',i,'skill_base']));
   const after=r.fields.find(f=>fieldsKey(f.path)===fieldsKey(['replace',i,'skill_after']));
   const from=pair?.skill_base,to=pair?.skill_after;
   return typeof from==='string'&&typeof to==='string'&&from!==to&&
     sourceFor('Skill:'+from)?.table==='Skill'&&sourceFor('Skill:'+to)?.table==='Skill'?
       [{k,before,after,sourceBefore:from,sourceAfter:to}]:[];
 });
}
function compareAbilityPair(before,after){
 const a=before.raw,b=after.raw,skip=new Set(['iname','id','motnm','effnm']);
 const delta=[...new Set([...Object.keys(a),...Object.keys(b)])].filter(key=>!skip.has(key)&&JSON.stringify(a[key])!==JSON.stringify(b[key]));
 const exact=delta.filter(key=>abilityNumericUpgradeLabels[key]&&Number.isFinite(a[key])&&Number.isFinite(b[key]));
 const secondary=delta.filter(key=>!exact.includes(key));
 const captions={
   eff_type:'Area pattern changes',target:'Targeting changes',strength:'Effect parameters change',
   t_buffs:'Target effects change',s_buffs:'Self effects change',count:'Uses change',
   replace:'Linked upgrades change',type:'Action type changes',timing:'Timing changes'};
 const summary=delta.length&&delta.every(key=>abilityAreaKeys.has(key))?'Area shape changes; cast range, potency, and linked effects stay the same.':
   delta.length?'These source records differ in '+delta.length+' gameplay fields.':'No gameplay field differs in the indexed source records.';
 return {delta,exact,secondary,summary,captions};
}
function upgradeEnglishClauses(r){
 const s=exactRecordText(r,'Expr');
 return s?displayEnglish(s).split(/\s+(?:&|and then)\s+|\n+/i).map(x=>x.trim().replace(/\.$/,'')).filter(Boolean):[];
}
function upgradeEffectRows(record){
 const rows=[];
 function visit(key,lane,trail,seen){
   if(seen.has(key)||!validScope(unit,key))return;
   const r=sourceFor(key),path=new Set([...seen,key]);if(!r)return;
   const action=r.table==='Skill'&&hasEnglishName(r)?r.name:null;
   const names=action?[...trail,action]:trail;
   if(r.table==='Buff'){
     const {timing,chktgt,chktiming,rate,dur,turn}=r.raw;
     const kinds=Object.keys(r.raw).filter(k=>/^type\d+$/.test(k)).sort();
     const identity=JSON.stringify([lane,timing,chktgt,chktiming,(r.links||[]).filter(k=>k.startsWith('BuffCustomCondition:')).sort(),kinds.map(k=>[r.raw[k],r.raw['calc'+k.slice(4)]])]);
     const values=Object.fromEntries(Object.entries(r.raw).filter(([k,v])=>/^(val\d+|rate|dur\d*|turn\d*|count\d*)$/.test(k)&&Number.isFinite(v)));
     const actionLink=r.links?.some(k=>k.startsWith('Skill:'));
     if((Object.keys(values).length||namedEffectValues(r).length)&&!actionLink)rows.push({key,lane,identity,values,r,action:names.at(-1),name:hasEnglishName(r)?r.name:null});
   }
   if(r.table==='Skill'){
     for(const [field,scope] of [['s_buffs','Self'],['t_buffs','Target']])
       for(const id of r.raw[field]||[])visit('Buff:'+id,lane||scope,names,path);
     for(const k of r.links||[])if(k.startsWith('SkillExc:'))visit(k,lane||'Extension',names,path);
   }else{
     for(const k of r.links||[])if(/^(Buff|Skill|SkillExc|BuffCustomCondition):/.test(k))visit(k,lane,names,path);
   }
 }
 for(const [field,scope] of [['s_buffs','Self'],['t_buffs','Target']])
   for(const id of record.raw[field]||[])visit('Buff:'+id,scope,[],new Set());
 for(const k of record.links||[])if(k.startsWith('SkillExc:'))visit(k,'Extension',[],new Set());
 return [...new Map(rows.map(row=>[row.lane+'|'+row.action+'|'+row.key,row])).values()];
}
function upgradeEffectDiff(before,after){
 const a=upgradeEffectRows(before),b=upgradeEffectRows(after),usedA=new Set(),usedB=new Set(),out=[];
 const match=(i,j)=>{usedA.add(i);usedB.add(j);const x=a[i],y=b[j];
   if(JSON.stringify(x.values)!==JSON.stringify(y.values))out.push({kind:'change',before:x,after:y});
 };
 for(const [i,x] of a.entries()){
   const j=b.findIndex((y,j)=>!usedB.has(j)&&x.key===y.key&&x.lane===y.lane&&x.action===y.action);if(j>=0)match(i,j);
 }
 for(const [i,x] of a.entries()){
   if(usedA.has(i))continue;
   const signature=y=>y.identity===x.identity&&y.action===x.action;
   const ls=a.filter((y,k)=>!usedA.has(k)&&signature(y)),rs=b.map((y,j)=>[y,j]).filter(([y,j])=>!usedB.has(j)&&signature(y));
   if(ls.length===1&&rs.length===1)match(i,rs[0][1]);
 }
 b.forEach((x,i)=>{if(!usedB.has(i))out.push({kind:'add',after:x});});
 a.forEach((x,i)=>{if(!usedA.has(i))out.push({kind:'remove',before:x});});
 return out;
}
function readableAbilityUpgrade(before,after,compare){
 const original=upgradeEnglishClauses(before),updated=upgradeEnglishClauses(after),added=updated.filter(s=>!original.some(t=>normalize(s)===normalize(t)));
 const notes=[],handled=new Set(),effects=upgradeEffectDiff(before,after);
 const push=(text,values='',key='')=>notes.push({text,values,key});
 const ct=effects.find(d=>d.kind==='add'&&/CT Up after Reraise/i.test(d.after.action||'')&&added.some(t=>/raises CT \(S\) after reviving with Reraise/i.test(t)));
 if(ct){
   const v=ct.after.values;push('Adds CT Up after Reviving (S)',[v.val1,v.val11].every(Number.isFinite)?'CT source values: '+v.val1+' / '+v.val11:'',ct.after.key);handled.add(ct);
   const hp=effects.find(d=>d.kind==='change'&&d.before.r.raw.type1===104&&d.after.r.raw.type1===104&&Number.isFinite(d.after.values.val1));
   const old=original.join(' ').match(/HP recovery \(([^)]+)\)/i),next=updated.join(' ').match(/HP recovery \(([^)]+)\)/i);
   if(hp&&old&&next&&old[1]!==next[1]){
     const x=hp.before.values,y=hp.after.values;
     push('Raises revival HP: '+old[1]+' → '+next[1],'Recovery source values: '+x.val1+' → '+y.val1+'; '+x.val11+' → '+y.val11,hp.after.key);
     handled.add(hp);
   }
 }
 for(const e of effects){
   if(handled.has(e))continue;
   const r=e.after||e.before,label=r.action||r.name;
   const beforeFacts=e.before&&namedEffectValues(e.before.r).join(' / '),afterFacts=e.after&&namedEffectValues(e.after.r).join(' / ');
   const facts=e.kind==='change'&&beforeFacts&&afterFacts?beforeFacts+' → '+afterFacts:beforeFacts||afterFacts;
   if(facts){
     push(r.lane+' effect '+({add:'added',remove:'removed',change:'changed'})[e.kind],facts,r.key);handled.add(e);continue;
   }
   if(!label)continue;
   const fields=['val1','val11'].filter(k=>k in r.values);
   let values=fields.map(k=>e.kind==='change'?(e.before.values[k]+' → '+e.after.values[k]):r.values[k]).join(' / ');
   if(values)values='Source values: '+values;
   push(({add:'Adds ',remove:'Removes ',change:'Changes '})[e.kind]+label,values,r.key);handled.add(e);
 }
 const exact=compare.exact.map(k=>{
   const x=before.raw[k],y=after.raw[k],label=abilityNumericUpgradeLabels[k];
   return {text:label,values:x+' → '+y};
 });
 const array=compare.delta.some(k=>['s_buffs','t_buffs','strength'].includes(k));
 const more=compare.secondary.filter(k=>!['s_buffs','t_buffs','strength'].includes(k)).map(k=>compare.captions[k]).filter(Boolean);
 const unresolved=effects.filter(e=>!handled.has(e));
 const area=compare.delta.length&&compare.delta.every(k=>abilityAreaKeys.has(k));
 const summary=area?compare.summary:notes.length?notes.shift():exact.length?(exact.length===1?exact.shift():'Changes '+exact.map(x=>x.text.toLowerCase()).join(', ')):
   array?'Changes linked effects':more[0]||compare.summary;
 // Keep localization claims explicitly separate from exact recorded value changes.
 return {summary,notes:[...notes,...exact,...[...new Set(more)].filter(x=>x!==summary).map(text=>({text}))],unresolved};
}

function nativeUpgradeRouteProof(u,carrierId){
 const profile=data.records['Unit:'+u.id]?.raw,
   board=data.records['UnitAbilityBoard:'+u.id]?.raw?.panels||[],
   carrier=data.records['Skill:'+carrierId];
 if(!profile||!carrier?.raw.replace?.length)return [];
 const out=[];
 for(const p of board.filter(p=>p.value===carrierId)){
   if(p.panel_effect_type===1&&carrier.raw.slot===9)
     out.push({kind:'ex',panel:p.panel_id,level:p.need_level,item:p.open_item_id||''});
   if(p.panel_effect_type===5&&p.quest_iname&&profile.limit&&carrier.raw.replace.some(e=>e.skill_base===profile.limit))
     out.push({kind:'limit',panel:p.panel_id,level:p.need_level,item:p.open_item_id||'',quest:p.quest_iname});
 }
 const rank=(profile.mstskl||[]).indexOf(carrierId)+1;
 if(rank)out.push({kind:'mastery',rank});
 const tiers=data.records['UnitExStarSkillSet:'+profile.ex_star?.skill_set_id]?.raw.skills||[];
 const dream=tiers.flatMap((key,i)=>data.records['UnitExStarSkill:'+key]?.raw.skills?.includes(carrierId)?[i+1]:[]);
 if(dream.length&&carrier.raw.type===3&&carrier.raw.slot===3)out.push({kind:'dream',tiers:dream});
 if(carrier.raw.type===1&&carrier.raw.timing===0){
   const paths=[];
   for(const p of board){
     const parent=data.records['Skill:'+p.value];
     for(const edge of parent?.raw.replace||[])if(edge.skill_after===carrierId&&edge.skill_base!==carrierId)
       paths.push({from:edge.skill_base,through:parent.id,panel:p.panel_id,level:p.need_level,item:p.open_item_id||''});
   }
   if(paths.length||board.some(p=>p.panel_effect_type===1&&p.value===carrierId))
     out.push({kind:'nested',paths,carrier:carrierId});
 }
 return out;
}
function nativeUpgradeRouteNote(route){
 if(route.kind==='mastery')return 'Master Ability '+route.rank+': this grant replaces the linked action.';
 if(route.kind==='dream')return 'Dream Enhancement: passive in source tier '+route.tiers.join(' and ')+
   '. Minimum runtime reincarnation count is not established by these records.';
 if(route.kind==='nested'){
   const paths=route.paths.map(p=>'panel '+p.panel+' (Job Lv. '+p.level+(p.item?', unlock item required':'')+')');
   return 'Action-linked replacement: the parent action carries these links'+(paths.length?' and is itself upgraded by '+paths.join(' or '):'')+
     '. Having the action unlocked is not proof these replacements are active.';
 }
 const gate='Job Lv. '+route.level+', panel '+route.panel+(route.item?', unlock item required':'');
 if(route.kind==='limit')return 'Limit Burst Enhancement: '+gate+', character quest required. The quest gate stays on the copied board.';
 return 'EX board: '+gate+'. The enhancement replaces the linked action; it is not a cast.';
}
function renderAbilityUpgrade(parent,pair,{editable=false,owner=null}={}){
 const card=el('article',undefined,'ability-upgrade'),brief=el('div');card.append(brief);parent.append(card);
 const get=(f,v)=>f?kitEditVal(pair.k,f):v, lookup=id=>copies[id]?id:'Skill:'+id;
 const redraw=()=>{
   const from=lookup(get(pair.before,pair.sourceBefore)),to=lookup(get(pair.after,pair.sourceAfter));
   const source=sourceFor(from),dest=sourceFor(to);
   brief.replaceChildren();
   if(!source||!dest){brief.append(el('p','The exact source or upgraded ability is not available in this Launcher snapshot.','note'));return;}
   const left=recordPresentation(source).name,right=recordPresentation(dest).name;
   const compare=compareAbilityPair(source,dest),t=el('div',undefined,'bar upgrade-path');
   const leftBtn=button(left+' · Before',()=>kitJump(from)),rightBtn=button(right+' · Upgraded',()=>kitJump(to));leftBtn.append(abilityUnlockTags(source));rightBtn.append(abilityUnlockTags(dest));
   t.append(leftBtn,el('span','→','sub'),rightBtn);
   if(isTestTarget(unit,to)||forkGraph(unit).has(copies[to]?.source||to))t.append(dossierPopupButton('Edit upgraded ability',to));
   const read=readableAbilityUpgrade(source,dest,compare);
   const line=(row,title=false)=>{
     if(typeof row==='string')row={text:row};
     const li=el('div',undefined,title?'upgrade-quick-take':'upgrade-change');
     li.append(el('strong',row.text,title?'upgrade-summary':undefined));
     if(row.values)li.append(el('small',row.values,'upgrade-values'));
     if(row.key)li.append(button('Open effect',()=>kitJump(row.key)));
     return li;
   };
   brief.append(t);
   const readable=el('details',undefined,'upgrade-readable-details');
   readable.append(el('summary','Show upgrade details'),line(read.summary,true));
   const baseline=el('dl',undefined,'unit-fields upgrade-baseline');
   const addBaseline=(label,value)=>{const row=el('div');row.append(el('dt',label),el('dd',value));baseline.append(row);};
   for(const [field,label] of [['cost_ap','AP cost'],['cost_mp','TP cost'],['count','Uses'],['range_l','Maximum cast range'],['range_h','Cast height']]){
     const a=source.raw[field],b=dest.raw[field];if(Number.isFinite(a)&&a===b)addBaseline(label,a+' (unchanged)');
   }
   for(const [field,label] of [['s_buffs','Self effect retained'],['t_buffs','Target effect retained']]){
     for(const id of source.raw[field]||[]){
       if(!(dest.raw[field]||[]).includes(id))continue;
       const facts=namedEffectValues(sourceFor('Buff:'+id));if(facts.length)addBaseline(label,facts.join(' / '));
     }
   }
   if(baseline.childElementCount){
     const context=el('details',undefined,'upgrade-unchanged-context');
     context.append(el('summary','Show unchanged source context'),baseline);readable.append(context);
   }

   if(owner)brief.append(el('small','Granted by '+owner,'sub'));
   const routeOwner=sourceFor(pair.k);
   for(const route of nativeUpgradeRouteProof(unit,routeOwner?.id)){
     const note=el('p',nativeUpgradeRouteNote(route),'sub');note.dataset.upgradeRoute=route.kind;
     readable.prepend(note);
     if(route.kind==='limit')note.title='Source quest: '+route.quest+(route.item?' | Unlock item: '+route.item:'');
   }
   if(read.notes.length){const list=el('div',undefined,'upgrade-delta');for(const note of read.notes)list.append(line(note));readable.append(list);}
   if(read.unresolved.length||compare.delta.length){
     const details=el('details',undefined,'upgrade-source-details');details.append(el('summary','Compare source records'));
     for(const key of compare.delta)details.append(el('p',(abilityNumericUpgradeLabels[key]||compare.captions[key]||key)+': '+JSON.stringify(source.raw[key]??null)+' → '+JSON.stringify(dest.raw[key]??null)));
     for(const e of read.unresolved){
       const x=e.before,y=e.after,rec=y||x,row=el('div');row.append(el('span',rec.lane+' effect ('+e.kind+'): '+(x?JSON.stringify(x.values):'—')+' → '+(y?JSON.stringify(y.values):'—')));
       if(x)row.append(button('Open before effect',()=>kitJump(x.key)));
       if(y)row.append(button('Open upgraded effect',()=>kitJump(y.key)));
       details.append(row);
     }
     brief.append(details);
   }
   const a=exactRecordText(source,'Expr'),b=exactRecordText(dest,'Expr');
   if(a&&b&&a===b)brief.append(el('small','The English ability description is unchanged.','sub'));
   readable.append(el('small','Launcher records: '+source.id+' → '+dest.id+'. This is the source comparison, not a game test or saved TEST values.','sub'));
   brief.insertBefore(readable,brief.querySelector('.upgrade-source-details'));
 };
 redraw();
 if(editable&&(pair.before||pair.after)){
   const d=el('details'),grid=el('div',undefined,'kit-fields');d.append(el('summary','Edit upgrade link'),grid);
   d.dataset.upgradeLinkEditor='true';
   if(pair.before)grid.append(kitField(pair.k,{...pair.before,name:'Before ability'},false,redraw));
   if(pair.after)grid.append(kitField(pair.k,{...pair.after,name:'Upgraded ability'},false,redraw));
   card.append(d);
 }
}
// An upgrade changes an existing command. It cannot grant an unequipped job.
function authoredBasePresent(u,from,material,unlockedPanels){
 const grant=exGrantedRecord(u,from),variant=variants[u.id];
 if(!grant||!material||!variant)return false;
 const board=material['UnitAbilityBoard:'+copies[variant.key]?.iname]||data.records['UnitAbilityBoard:'+u.id]?.raw;
 const panel=board?.panels?.[grant.i];
 return (!unlockedPanels||unlockedPanels.has(grant.panel.panel_id))&&panel&&
   ['panel_id','applicable_job','get_job','panel_effect_type','need_level','unlock_type','unlock_value'].every(k=>panel[k]===grant.panel[k])&&
   panel.value===(copies[variant.kit[from]]?.iname||data.records[from].id);
}
function resolvedAuthoredEX(u,from,material,unlockedPanels){
 const choices=authoredEXLinks(u,from);
 if(choices.length!==1||!authoredBasePresent(u,from,material,unlockedPanels))return '';
 const {key,link,source}=choices[0],proof=eligibleEXCarrier(u,from,source);
 const board=material['UnitAbilityBoard:'+copies[variants[u.id]?.key]?.iname];
 const carrier=copies[key],result=copies[link.to],base=copies[variants[u.id]?.kit[from]]?.iname||data.records[from]?.id;
 if(!proof||!unlockedPanels.has(proof.panel.panel_id)||!carrier||!result||
    board?.panels?.[proof.i]?.value!==carrier.iname||!material['Skill:'+result.iname]||
    material['Skill:'+carrier.iname]?.replace?.filter(x=>x.skill_base===base&&x.skill_after===result.iname).length!==1)return '';
 return link.to;
}
function resolvedAuthoredDream(u,from,material,tier){
 const choices=authoredEXLinks(u,from,'Dream');
 if(choices.length!==1||!authoredBasePresent(u,from,material)||!Number.isSafeInteger(tier)||tier<1)return '';
 const {key,link,source}=choices[0],proof=eligibleDreamCarrier(u,from,source);
 const profile=material['Unit:'+copies[variants[u.id]?.key]?.iname];
 const activeSet=material['UnitExStarSkillSet:'+profile?.ex_star?.skill_set_id];
 const activeTier=material['UnitExStarSkill:'+activeSet?.skills?.[tier-1]];
 const carrier=copies[key],result=copies[link.to],base=copies[variants[u.id]?.kit[from]]?.iname||data.records[from]?.id;
 if(!proof?.tiers.includes(tier)||!carrier||!result||!activeTier?.skills?.includes(carrier.iname)||
    !material['Skill:'+result.iname]||material['Skill:'+carrier.iname]?.replace?.filter(x=>x.skill_base===base&&x.skill_after===result.iname).length!==1)return '';
 return link.to;
}
function resolvedAuthoredMastery(u,from,material,rank){
 const links=authoredEXLinks(u,from,'Mastery');
 if(links.length!==1||!authoredBasePresent(u,from,material)||!Number.isSafeInteger(rank)||rank<1)return '';
 const {key,link,source}=links[0],proof=eligibleMasteryCarrier(u,from,source),carrier=copies[key],result=copies[link.to];
 const profile=material['Unit:'+copies[variants[u.id]?.key]?.iname],base=copies[variants[u.id]?.kit[from]]?.iname||data.records[from]?.id;
 if(!proof||proof.rank!==rank||!carrier||!result||profile?.mstskl?.[rank-1]!==carrier.iname||
    !material['Skill:'+result.iname]||material['Skill:'+carrier.iname]?.replace?.filter(x=>x.skill_base===base&&x.skill_after===result.iname).length!==1)return '';
 return link.to;
}
function eligibleUpgradeResult(u,from,donor){
 const base=data.records[from],result=data.records[donor];
 if(!base||result?.table!=='Skill'||result.missing?.length)return false;
 if(donor===from)return true;
 // Native replacement pairs preserve action role and timing. A native Mont
 // replacement also proves subcommand -> main command is accepted.
 const slot=base.raw.slot===result.raw.slot||base.raw.slot===2&&result.raw.slot===1;
 return base.raw.type===result.raw.type&&base.raw.timing===result.raw.timing&&slot&&!result.raw.replace?.length&&
   (u.records.includes(donor)&&forkGraph(u).has(donor)||eligibleForeignAbility(u,donor));
}
function allocateUpgradeResult(u,from,donor){
 if(!eligibleUpgradeResult(u,from,donor))return '';
 if(donor===from)return allocateTestCopy(u,from);
 const grant=exGrantedRecord(u,from),iname=effectCopyName(from);
 if(!grant||!iname||Object.keys(copies).length>=MAX_TEST_RECORDS)return '';
 const key='copy:'+(Math.max(0,...Object.keys(copies).map(x=>Number(x.slice(5))))+1);
 copies[key]={unit:u.id,source:donor,iname,externalSkillFor:{panel:grant.panel.panel_id,upgradeBase:from}};
 if(!validForeignAbilityCopy(u,copies[key])){delete copies[key];return '';}
 return key;
}
function upgradeSourcePicker(u,from,r,state){
 const box=el('details',undefined,'kit-panel'),summary=el('summary','Upgrade result source · '+recordPresentation(r,u).name);
 const search=el('input'),results=el('div'),pager=el('div',undefined,'bar'),note=el('p','','sub');
 search.type='search';search.placeholder='Find an ability by name or description';search.setAttribute('aria-label','Search upgrade abilities');
 box.append(summary,search,note,results,pager);
 let started=false,entries=[],page=0,run=0;
 const label=x=>x.name&&x.name!==x.id?x.name:'Ability without verified English name';
 const choose=async row=>{
   const key='Skill:'+row.id,ticket=++run;state.loading=true;summary.textContent='Loading '+label(row);
   try{
     if(!data.records[key]||!u.records.includes(key)&&!eligibleForeignAbility(u,key))await hydrateNativeBoardAction(u,row.id);
     if(ticket!==run||!box.isConnected)return;
     if(!eligibleUpgradeResult(u,from,key))throw Error('This action has a different native role from the receiving ability.');
     state.source=key;summary.textContent='Upgrade result source · '+label(row);draw();
   }catch(e){if(ticket===run){summary.textContent='Upgrade result source · '+recordPresentation(data.records[state.source],u).name;note.textContent=e.message;}}
   finally{if(ticket===run)state.loading=false;}
 };
 function draw(){
   const q=normalize(search.value),matches=entries.filter(x=>normalize([x.name,x.id,x.description||''].join(' ')).includes(q));
   results.replaceChildren();pager.replaceChildren();
   for(const x of matches.slice(page*30,page*30+30)){
     const key='Skill:'+x.id,base=data.records[from].raw,compatible=x.id===r.id||(x.type===base.type&&(x.slot===base.slot||base.slot===2&&x.slot===1));
     const pick=button(label(x)+(key===from?' (current ability)':''),()=>choose(x));
     pick.dataset.upgradeTemplate=x.id;pick.disabled=!compatible;setPressed(pick,state.source===key);
     if(!compatible)pick.title='Different native action role; this record cannot be the selected upgrade result.';
     const row=el('div',undefined,'kit-field');row.append(pick);if(x.description)row.append(el('small',displayEnglish(x.description)));results.append(row);
   }
   note.textContent=matches.length+' player ability results';if(page)pager.append(button('Previous abilities',()=>{page--;draw();}));
   if((page+1)*30<matches.length)pager.append(button('More abilities',()=>{page++;draw();}));
 }
 search.oninput=()=>{page=0;draw();};
 box.addEventListener('toggle',async()=>{
   if(!box.open||started)return;started=true;
   // User opens the box before catalog loading. Current action is first.
   entries=[{id:r.id,name:recordPresentation(r,u).name,description:exactRecordText(r,'Expr')||'',type:r.raw.type,slot:r.raw.slot}];draw();search.focus();
   try{
     const reply=await fetch(root+'/board-actions?'+new URLSearchParams({unit:u.id,revision:data.revision}));
     if(!reply.ok)throw Error('Ability catalog could not load.');
     const catalog=await reply.json();if(catalog.revision!==data.revision||!Array.isArray(catalog.rows))throw Error('Ability catalog revision mismatch.');
     const seen=new Set([r.id]);for(const x of catalog.rows)if(!seen.has(x.id)){entries.push(x);seen.add(x.id);}
     for(const raw of Object.values(data.records))if(raw.table==='Skill'&&!seen.has(raw.id)){entries.push({id:raw.id,name:raw.name,description:exactRecordText(raw,'Expr')||'',type:raw.raw.type,slot:raw.raw.slot});seen.add(raw.id);}
     draw();
   }catch(e){note.textContent=e.message;started=false;}
 });
 return box;
}
function authoredEXControls(parent,u,from,r,{route='EX',sourceState={source:from}}={}){
 const dream=route==='Dream',mastery=route==='Mastery',eligible=mastery?eligibleMasteryCarrier:dream?eligibleDreamCarrier:eligibleEXCarrier;
 const options=(mastery?authoredMasteryOptions:dream?authoredDreamOptions:authoredEXOptions)(u,from),existing=authoredEXLinks(u,from,route);
 const conflict=authoredEXLinks(u,from,'any').length>0&&!existing.length;
 if(!options.length&&!existing.length)return;
 const panel=el('section',undefined,'kit-panel');
 panel.setAttribute('aria-label','Authored '+route+' upgrade');
 panel.append(el('h4','Create a linked '+route+' upgrade'),el('p',mastery?'The receiving TEST unit points to its own last Master Ability carrier. The native Master Ability and its other upgrades stay intact.':dream?
   'Use a verified Dream tier carrier. This copies the receiving unit’s Dream set, linked tiers and passive; other abilities and the source stay intact.':
   'Use an existing verified EX board carrier. A new TEST action replaces the base only after that board node unlocks. The original ability and the carrier’s existing upgrades stay intact.','sub'));
 const grant=exGrantedRecord(u,from);
 if(grant)panel.append(el('p',(r.raw.slot===2?'Main job subcommand · equip that subcommand to use this action':'Main command')+
   ' · base node '+grant.panel.panel_id+' · Job Lv. '+grant.panel.need_level,'sub'));
 if(conflict)panel.append(el('p','Remove the other authored upgrade first; two active replacements for the same base have no verified precedence.','sub'));
 for(const {key,link,source} of existing){
   const proof=eligible(u,from,source),row=el('div',undefined,'kit-panel'),result=copies[link.to];
   row.append(el('strong',recordPresentation(r,u).name+' → '+(result?.iname||'Held result')),
     el('p',(recordPresentation(sourceFor(source),u).name||source)+(proof?(mastery?' · Master Ability '+proof.rank:dream?' · Dream tier '+proof.tiers.join(' / '):' · EX main Job Lv. '+proof.panel.need_level+' · node '+proof.panel.panel_id):' · unreachable carrier'),'sub'));
   const preview=el('details');preview.append(el('summary','Unlock preview'),el('p','Before activation: '+r.name+(mastery?'. When the verified Master Ability rank is active: the TEST result.':dream?'. While one of the listed Dream tiers is unlocked and active: the TEST result.':'. After the node and its prerequisites: the TEST result.')+' This is a Workbench graph preview, not a battle result.','sub'));row.append(preview);
   row.append(button('Edit TEST upgrade result',event=>{
     const origin=event.currentTarget,dialog=origin.closest('dialog');
     if(dialog?.querySelector('.test-edit-feedback')?.textContent.trim().match(/unsaved/)){status('Save or cancel the other pending changes before opening the upgraded action.',true);return;}
     if(dialog?.open)dialog.close();popupTestEditor(link.to,origin);
   }),button('Remove authored '+route+' upgrade',event=>{
     const snapshot=testTargetState();
     if(!detachTestAttachment(u,key,link)||!materializeFullFork(u)){restoreTestTargetState(snapshot);status('The remaining TEST links could not be verified.',true);return;}
     trimSelectiveFork(u);pushTestUndo(snapshot);persist();const d=event.currentTarget.closest('dialog');if(d?.open)d.close();paint();status('Removed the authored '+route+' upgrade. Existing native links remain.');
   }));
   panel.append(row);
 }
 if(!existing.length&&!conflict&&options.length){
   const choice=el('select');choice.setAttribute('aria-label',route+' upgrade carrier');
   choice.add(new Option(mastery?'Choose a Master Ability carrier':dream?'Choose a Dream tier carrier':'Choose an EX board carrier',''));
   for(const o of options){
     const owner=sourceFor(o.record);
     choice.add(new Option(recordPresentation(owner,u).name+(mastery?' · Master Ability '+o.rank:dream?' · Dream tier '+o.tiers.join(' / '):' · Job Lv. '+o.panel.need_level+' · node '+o.panel.panel_id+(o.panel.open_item_id?' · unlock item required':'')),o.record));
   }
   const message=el('p','','sub');message.setAttribute('role','status');
   const create=button(mastery?'Create linked TEST Mastery upgrade':dream?'Create linked TEST Dream upgrade':'Create linked TEST upgrade',event=>{
     if(unit!==u||!eligible(u,from,choice.value)||authoredEXLinks(u,from,'any').length)return;
     const origin=event.currentTarget,dialog=origin.closest('dialog');
     if(dialog?.querySelector('.test-edit-feedback')?.textContent.trim().match(/unsaved/)){
       message.textContent='Save or cancel pending edits before creating the upgrade.';return;
     }
     const snapshot=testTargetState(),fork=createSelectiveFork(u,[choice.value]);
     if(sourceState.loading){restoreTestTargetState(snapshot);message.textContent='Wait for the selected ability to load.';return;}
     const carrier=variants[u.id]?.kit[choice.value],target=fork.ok&&carrier?allocateUpgradeResult(u,from,sourceState.source):'';
     if(!target){restoreTestTargetState(snapshot);message.textContent=fork.error||'Could not create a separate TEST result.';return;}
     const link={lane:'replace',from,to:target,...(mastery?{authoredMastery:true}:dream?{authoredDream:true}:{authoredEX:true})};
     copies[carrier].attachments=[...(copies[carrier].attachments||[]),link];
     if(!materializeFullFork(u)){restoreTestTargetState(snapshot);message.textContent='Could not verify the board, carrier and result. Nothing saved.';return;}
     pushTestUndo(snapshot);persist();if(dialog?.open)dialog.close();paint();
     popupTestEditor(target,document.querySelector('#kitTab'));status('Created a separate TEST upgrade behind the verified '+route+' grant.');
   });
   create.disabled=true;choice.onchange=()=>create.disabled=!choice.value;
   panel.append(choice,create,message);
 }
 parent.append(panel);
}
function authoredUpgradePicker(parent,u,from,r){
 const panel=el('section',undefined,'kit-panel ability-upgrade-composer');
 panel.setAttribute('aria-label','Linked upgrades');
 const steps=el('div',undefined,'bar'),body=el('div');
 steps.setAttribute('role','group');steps.setAttribute('aria-label','Upgrade path');
 const sourceState={source:from,loading:false};
 for(const route of ['EX','Dream','Mastery'])authoredEXControls(body,u,from,r,{route,sourceState});
 const routes=[...body.children];
 if(!routes.length)return;
 const buttons=[];
 function select(index){
   for(const [i,view] of routes.entries()){view.hidden=i!==index;setPressed(buttons[i],i===index);}
 }
 for(const [i,view] of routes.entries()){
   const name=(view.getAttribute('aria-label')||'').replace(/^Authored /,'').replace(/ upgrade$/,'');
   const b=button(name,()=>select(i));buttons.push(b);steps.append(b);
 }
 const installed=routes.findIndex(view=>view.querySelector('button[data-remove-authored-upgrade]')||
   [...view.querySelectorAll('button')].some(b=>b.textContent.startsWith('Remove authored ')));
 select(Math.max(0,installed));
 panel.append(el('h3','Linked upgrades'),upgradeSourcePicker(u,from,r,sourceState),steps,body);parent.append(panel);
}
function abilityUpgradeSection(parent,k,r){
 if(r.table!=='Skill')return;
 const own=upgradePairs(k,r);
 if(own.length){
   const section=el('section',undefined,'kit-panel ability-upgrades');section.append(el('h3','Ability upgrades'));parent.append(section);
   for(const pair of own)renderAbilityUpgrade(section,pair,{editable:forkGraph(unit).has(copies[k]?.source||k)||isTestTarget(unit,k)});
 }
 const seen=new Set(),ends=[];
 for(const from of r.incoming||[]){
   if(!validScope(unit,from)||!visibleAbilityReference(from)||!from.startsWith('Skill:')||from===k)continue;
   const owner=sourceFor(from);if(!owner)continue;
   for(const pair of upgradePairs(from,owner)){
     if(pair.sourceBefore!==r.id&&pair.sourceAfter!==r.id)continue;
     const id=from+'|'+pair.sourceBefore+'|'+pair.sourceAfter;
     if(!seen.has(id)){seen.add(id);ends.push([pair,recordPresentation(owner).name]);}
   }
 }
 if(ends.length){
   const section=el('section',undefined,'kit-panel ability-upgrades');section.append(el('h3','This ability’s upgrade path'));parent.append(section);
   for(const [pair,owner] of ends)renderAbilityUpgrade(section,pair,{owner});
 }
}

// Each label has a Tactician English witness tied to the exact effect type.
// These names describe the effect family, not whether a given record adds or removes it.
const effectWitnesses={
 1:['HP','SK_FF7_AERT_M_1',/Recovers HP/i],2:['TP','SK_FF7_AERT_P_1',/Raises Max TP/i],
 3:['AP','SK_FF7_AERT_M_2',/reduces AP/i],4:['CT','SK_FF7_SPRT_EN_A_01',/lowers CT/i],
 21:['ATK','SK_FF7_BART_S_1',/lowers ATK/i],22:['DEF','SK_FF7_BART_M_1',/Lowers target.s DEF/i],
 23:['MAG','SK_LW_MKN_S_2',/raise own MAG/i],26:['AGI','SK_FF7_BART_R_1',/lowering AGI/i],
 47:['Water Res','SK_LW_MKN_WATR_S_4',/Water Res/i],61:['Slash Res','SK_FF7_CLUD_S_1',/Slash Res/i],
 62:['Pierce Res','SK_NIER_EC_N9TS_A_01',/Pierce Res/i],63:['Strike Res','SK_LB_NIER_N2TB_01',/Strike Res/i],
 64:['Missile ATK','SK_FF7_BART_S_4',/Missile ATK/i],84:['Poison','SK_LW_HUN_M_3',/inflicting Poison/i],
 85:['Blind','SK_LW_GUN_M_1',/inflicting Blind/i],86:['Sleep','SK_LW_AXG_M_3_SUB',/inflicting Sleep/i],
 88:['Paralysis','SK_FF7_CLUD_M_1',/inflicting Paralysis/i],89:['Confusion','SK_LB_FF7_BART',/inflicting Confusion/i],
 96:['Slow','SK_LW_TIM_R_1',/inflicting Slow/i],98:['Stun','SK_FF7_CLUD_S_3',/inflicting Stun/i],
 99:['Immobilize','SK_FF7_BART_S_3',/inflicting Immobilize/i],102:['Doom','SK_FF7_SPRT_S_3',/inflicting Doom/i],
 103:['Revive','SK_LW_MNK_S_5',/recovering ally from KO/i],104:['Reraise','SK_FF7_EC_AERT_A_01',/Bestows Reraise/i],
 105:['Protect','SK_LW_SWN_M_4_SUB',/remove Protect/i],110:['Float','SK_LW_TIM_S_4',/Bestows Float/i],
 112:['Quicken','SK_LW_TIM_M_4_SUB',/Bestows Quicken/i],113:['Courage','SK_FF7_EC_BART_A_01',/Removes Courage/i],
 155:['Accuracy','SK_LW_BEA_P_1',/Raises Accuracy/i],156:['Evasion Rate','SK_LW_NIN_M_2_SUB',/Evasion Rate/i],
 159:['Critical Evasion Rate','SK_LB_FF7_CLUD',/Critical Evasion Rate/i],180:['Hate','SK_FF7_BART_P_2',/Raises Hate/i],
 181:['Bravery','SK_LW_SAM_S_3',/Raises Bravery/i],190:['Acquired AP','SK_LW_THI_P_2',/Raises Acquired AP/i],
 310:['Unit Attack Res','SK_CLT_FF7_AERT_1',/Unit Attack Res/i],311:['Area Attack Res','SK_NIER_N2TA_EN_A_01',/Area Attack Res/i],
 314:['DEF Piercing Rate','SK_LB_NIER_N9TS',/DEF Piercing Rate/i],316:['AP Consumption','SK_ACC_FF7_CLUD_1',/AP Consumption/i],
 321:['Slash Attack Res Piercing Rate','SK_FF7_EC_CLUD_A_01B',/Slash Attack Res Piercing Rate/i],
 347:['Healing Power','SK_FF7_BART_M_3',/lowers Healing Power/i],
 348:['Reaction Ability Activation Rate','SK_LW_AXG_S_1',/reaction ability activation rate/i]
};
const effectWitnessCache=new Map();
function verifiedEffectFamily(type){
 if(effectWitnessCache.has(type))return effectWitnessCache.get(type);
 let name=null;const row=effectWitnesses[type];
 if(row){
   const [label,id,re]=row,skill=sourceFor('Skill:'+id);
   const refs=[...(skill?.raw.s_buffs||[]),...(skill?.raw.t_buffs||[])];
   const b=refs.length===1&&sourceFor('Buff:'+refs[0]);
   if(b&&b.raw.type1===type&&!Object.hasOwn(b.raw,'type2')&&re.test(exactRecordText(skill,'Expr')||''))name=label;
 }
 effectWitnessCache.set(type,name);return name;
}
let maxHpLaneVerified;
function verifiedMaxHpLane(){
 if(maxHpLaneVerified!==undefined)return maxHpLaneVerified;
 const skill=sourceFor('Skill:SK_LW_MNK_P_2'),fx=sourceFor('Buff:BUFF_LW_MNK_P_2_S');
 return maxHpLaneVerified=Boolean(skill&&fx&&/^Raises Max HP\.?$/i.test(exactRecordText(skill,'Expr')||'')&&
   skill.raw.s_buffs?.length===1&&skill.raw.s_buffs[0]===fx?.id&&fx.raw.type1===1&&fx.raw.calc1===2&&!Object.hasOwn(fx.raw,'type2'));
}
function effectLanes(r){return Array.from({length:8},(_,i)=>i+1).filter(n=>Object.hasOwn(r.raw,'type'+n));}
// A display label alone must never qualify a payload for a stat trigger.
function nativeOperationLabel(type,calc){
 if(calc===1&&[317,318,319].includes(type))return {
   317:'TP Attack Evasion Rate (quest source)',318:'AP Attack Evasion Rate (quest source)',319:'SPR Piercing Rate'
 }[type];
 if(type===531&&calc===30)return 'Barrier Destruction Seal';
 if(type===531&&calc===40)return 'Barrier Destruction Nullification';
 if(calc===1&&type>=331&&type<=345&&type%2===1)return ['Fire','Ice','Wind','Earth','Lightning','Water','Light','Dark'][(type-331)/2]+' Res Piercing Rate';
 if(calc===1&&type===102)return 'Doom Activation Rate';
 const status=data.nativeAuthoring?.removals?.[type]?.status;
 if(status){
   if(calc===31)return 'Removes '+status;
   if(calc===40)return status+' Nullification';
   if(calc===3)return status+' Res';
   if(calc===1&&type!==148)return status+' Activation Rate';
 }
 if(type>=42&&type<=50&&[1,3].includes(calc)){
   const element=['Fire','Ice','Wind','Earth','Lightning','Water','Light','Dark','All Elemental'][type-42];
   return element+(calc===3?' Res':' Attack');
 }
 return '';
}
function effectLaneName(r,n,type=r.raw['type'+n],calc=r.raw['calc'+n]){
 if(type===515&&calc===30&&type===r.raw['type'+n]&&calc===r.raw['calc'+n]&&r.raw['id'+n]){
   const child=sourceFor('Skill:'+r.raw['id'+n]);
   if(child?.id==='SK_FF7_EC_AERT_A_01B_EN'&&exactRecordText(child,'Name')==='CT Up after Reraise'&&
      child.raw.target===0&&child.raw.t_buffs?.length===1&&child.raw.t_buffs[0]==='BUFF_FF7_EC_AERT_A_01B_EN')
     return 'CT Up after Reraise';
 }
 if(type===1&&calc===2&&verifiedMaxHpLane())return 'Max HP (%)';
 const operation=nativeOperationLabel(type,calc);
 if(operation)return operation;
 if(type===r.raw['type'+n]&&effectLanes(r).length===1){
   const own=exactRecordText(r,'Name');if(own&&!/[+-]\s*\d/.test(own))return own;
   if(r.id==='BUFF_FF7_EC_AERT_A_01B_EN'&&r.incoming?.some(k=>exactRecordText(sourceFor(k),'Name')==='CT Up after Reraise'))return 'CT Up after Reviving';
   if(r.id==='BUFF_LW_TIM_M_1_T_2'&&recordPresentation(r).name.includes('Conditional DEF Up'))return 'DEF Up while Haste is active';
   if(r.id==='BUFF_LW_TIM_M_1_T'&&recordPresentation(r).name.includes('Guard Haste'))return 'Haste';
 }
 return effectValueSpec(type,calc)?.name||verifiedEffectFamily(type)||nativeEffectFallbackName(type,calc);
}
function effectEditor(parent,k,r,{usageAbove=false}={}){
 const editor=el('div',undefined,'effect-editor');
 const routes=effectRouteCandidates(k);
 const scope=copies[k]?(routes.length?'Editing a linked TEST effect.':'Editing an unassigned TEST copy.'):
   routes.length===1?'Edits here create a TEST copy and link it to '+recordPresentation(sourceFor(routes[0])).name+'.':
   routes.length>1?'Pick an ability branch in the Effects tree before editing this shared effect.':'No verified editable path to a TEST ability. Source values are shown for reference.';
 parent.append(el('p',scope,'sub effect-edit-scope'),editor);
 const field=(f,labels={})=>({...f,effectAuto:true,effectViewOnly:!copies[k]&&routes.length!==1,...labels});
 const relabel=f=>{
   const last=f.path.at(-1);
   const names={rate:r.raw.rate===200?'Application flag (source value 200, not a percent)':'Application rate (source value)',turn:'Duration (turns)',turn_count:'Turn count',distance:'Distance value',
    reduce_dmg_dist_min:'Minimum distance value',reduce_dmg_dist_max:'Maximum distance value',id1:'Linked action',id2:'Linked action'};
   return field(f,{name:names[last]||(/^(val\d*)$/.test(last)?'Recorded effect value':f.kind==='reference'?'Linked '+(recordTypeNames[f.target]||'record').toLowerCase():f.name)});
 };
 const profileChoice=(f,n,choice,i)=>{
   const v=JSON.parse(choice.value),name=effectLaneName(r,n,v['type'+n],v['calc'+n])||'Native effect profile '+(i+1);
   const a=v['val'+n],b=v['val'+n+'1'];return name+(Number.isFinite(a)&&Number.isFinite(b)?' · '+a+' / '+b:'')+(choice.value===f.before?' · Original':'');
 };
 const render=()=>{
   const advancedWasOpen=Boolean(editor.querySelector('.advanced-effect-fields')?.open);
   const openSources=new Set([...editor.querySelectorAll('.effect-lane-source[open]')].map(n=>Number(n.closest('[data-effect-lane]').dataset.effectLane)));
   editor.replaceChildren();
   const detail=el('details',undefined,'advanced-effect-fields');detail.append(el('summary','Advanced profiles and triggers'));
   const cfg=r.fields.find(f=>kitPath(f,'$trigger'));
   if(cfg){
     const name=(choice,i)=>{
       if(choice.value===cfg.before)return 'Original trigger';
       const donor=sourceFor('Buff:'+choice.source), own=donor&&exactRecordText(donor,'Name'),v=JSON.parse(choice.value);
       return (own||'Recorded trigger '+(i+1))+(v.companion?' · Includes matching condition':'');
     };
     detail.append(kitField(k,field(cfg,{name:'Trigger and matching condition',presetText:name}),false,render));
   }
   const common=r.fields.filter(f=>!['text','preset'].includes(f.kind)&&!/^val\d*$/.test(f.path.at(-1))).map(relabel);

   if(r.table==='Buff'){
     const shown=effectiveBuffValues(k,r);
     const lanes=effectLanes(r);
     if(lanes.length)editor.append(el('h3','Effect values','effect-values-heading'));
     for(const n of lanes){
       const p=r.fields.find(f=>f.lane===n), selected=p&&kitVal(k,p)!==p.before?JSON.parse(kitVal(k,p)):null;
       const name=effectLaneName(r,n,selected?.['type'+n]??r.raw['type'+n],selected?.['calc'+n]??r.raw['calc'+n]);
       const box=el('section',undefined,'kit-panel effect-lane');box.dataset.effectLane=n;
       box.append(el('h3',name||'Effect '+n+' · English label not verified'));
       const parsed=effectLaneDisplay(shown,n,{rankRange:true});
       if(parsed){const text=el('p',parsed,'sub');text.dataset.parsedEffect='true';box.append(text);}
       const tails=['val'+n,'val'+n+'1'],grid=el('div',undefined,'kit-fields');
       const valueSpec=effectValueSpec(shown['type'+n],shown['calc'+n]);
       if(valueSpec&&parsed){
         const link=el('details',undefined,'effect-lane-source');link.open=openSources.has(n);
         const exact=r.raw;
         link.append(el('summary','Source fields'),el('code','Buff:'+r.id+' · type'+n+'='+exact['type'+n]+' · calc'+n+'='+exact['calc'+n]+' · '+tails.join(' / ')));
         if(exact['type'+n]!==shown['type'+n]||exact['calc'+n]!==shown['calc'+n])
           link.append(el('p','Current TEST profile: type '+shown['type'+n]+', calculation '+shown['calc'+n]+'.','sub'));
         box.append(link);
       }
       for(const [i,tail] of tails.entries()){
         const f=r.fields.find(f=>f.path.length===1&&f.path[0]===tail);
         const label=valueSpec&&parsed&&!valueSpec.chance&&!valueSpec.operation?(name||valueSpec.name)+' · '+(i?'max rank':'initial rank')+(valueSpec.suffix?' ('+valueSpec.suffix.trim()+')':''):(name||'Effect')+' · '+(i?'second':'first')+' source value';
         if(selected&&Number.isFinite(selected[tail])){
           const row=el('div',undefined,'kit-field');row.append(el('strong',label),el('span',String(selected[tail])),el('small','Included in selected profile.'));grid.append(row);
         }else if(f)grid.append(kitField(k,field(f,{name:label})));
       }
       if(grid.childElementCount)box.insertBefore(grid,box.querySelector('.effect-lane-source'));
       editor.append(box);
       if(p){
         detail.append(kitField(k,field(p,{name:'Change '+(name||'effect '+n)+' profile',presetText:(choice,i)=>profileChoice(p,n,choice,i)}),false,render));
         if(r.fields.some(f=>f.path.length===1&&['rate','turn','turn_count'].includes(f.path[0])))
           detail.append(el('small','Changing the effect profile does not copy the donor’s chance or duration.','sub'));
       }
     }
   }else{
     let i=0;
     kitPanel(editor,'Recorded effect values',k,r.fields.filter(f=>/^val\d*$/.test(f.path.at(-1))).map(f=>field(f,{name:'Source value '+(++i)})));
   }
   const timing=common.filter(f=>f.path[0]!=='rate'||r.raw.rate!==200);
   kitPanel(editor,'Timing, chance and related records',k,timing);
   const rawFlags=common.filter(f=>!timing.includes(f));
   kitPanel(detail,'Native flags',k,rawFlags);
   kitPanel(detail,'English name and description',k,r.fields.filter(f=>f.kind==='text').map(relabel));
   if(detail.childElementCount>1){detail.open=advancedWasOpen;editor.append(detail);}
   kitLinks(editor,'Linked conditions and extensions',r.links.filter(link=>['BuffCustomCondition','SkillExc'].includes(sourceFor(link)?.table)));
   if(!usageAbove)kitLinks(editor,'Used by in this unit\'s kit',r.incoming);
 };
 render();
}

function directEffectsWithUpgrade(k,branchParent){
 if(sourceFor(k)?.table!=='Buff')return [];
 return (branchParent?[branchParent]:effectRoots()).filter(owner=>{
   const skill=sourceFor(owner);
   return skill?.table==='Skill'&&upgradePairs(owner,skill).length&&effectOutgoing(owner).some(({f,to})=>
     to===k&&['s_buffs','t_buffs'].includes(f.path[0]));
 });
}
function effectFamilyLabel(r){
 return r.table==='Buff'?(nativeDispelBundle(r.raw)||[...new Set(effectLanes(r).map(n=>effectLaneName(r,n)).filter(Boolean))].join(' / ')):recordTypeNames[r.table];
}
const barrierBreakNames=['None','All damage','Physical damage','Magic damage'];
// Native witnesses: Cyclonic Spearshot+, Annihilation, Fire in the Hole,
// YoRHa Annihilation Assault, Shifting Strike and Perfect Evade: 2P.
// Legacy IDs are read only for migration of previously saved packs.
const healingWindShellId='BUFF_LW_WHM_S_3_T';
function directAllyHeal(raw){
 return raw?.type===1&&[1,2,6].includes(raw.slot)&&raw.timing===0&&raw.eff_type===10&&
   [2,10,12].includes(raw.target)&&directHealingLinks(raw).some(x=>x.lane==='t_buffs'&&x.buff.timing===2)&&
   !healingCleanseLane(raw,'t_buffs')?.conds?.length;
}
function safeHealingWindShell(r,lane){
 return lane==='t_buffs'&&directAllyHeal(r?.raw)&&healingCleanseLane(r.raw,lane)?.chktgt===0&&
   !r.raw.t_buffs.some(id=>effectLanes({raw:data.records['Buff:'+id]?.raw||{}}).some(n=>{
     const raw=data.records['Buff:'+id].raw;return raw['type'+n]===106&&raw['calc'+n]===30;
   }));
}
function healingWindNativeBuff(id){return id===healingWindShellId?data.nativeAuthoring.shell:null;}
function legacyGenericHealingWindShell(c){
 return Boolean(c?.source==='Buff:'+healingWindShellId&&
   c.iname===healingWindShellId+'_1'&&c.externalFor?.owner==='Skill:'+healingWindBase&&c.externalFor?.lane==='t_buffs');
}
// Only the retired specialized raw-link route needs its original healing context.
// Graph-copied native Shell uses the same complete, independently validated
// recipient/attachment graph as any other native effect.
function legacyHealingWindShellLink(u,id){
 return id===healingWindShellId||Object.values(copies).some(c=>c.unit===u.id&&c.iname===id&&c.source==='Buff:'+healingWindShellId&&
   c.externalFor?.lane==='t_buffs'&&!c.experimental);
}
function healingWindShellLink(u,id){
 return id===healingWindShellId||Object.values(copies).some(c=>c.unit===u.id&&c.iname===id&&c.source==='Buff:'+healingWindShellId&&
   c.externalFor?.lane==='t_buffs');
}
function registerHealingWindShellSource(){
 const healingWindShellRaw=data.nativeAuthoring.shell;
 data.crossKitEffects??={};
 const key='Buff:'+healingWindShellId;
 if(!Object.hasOwn(data.crossKitEffects,key))data.crossKitEffects[key]={
   id:healingWindShellId,table:'Buff',name:'Shell (3 turns)',raw:healingWindShellRaw,
   incoming:[],links:[],missing:[],
   fields:[{path:['turn'],name:'Shell duration (turns)',before:3,min:3,max:4}],
   uses:[['t_buffs',2,1]]
 };
}

const healingWindBase='SK_LB_FF7_AERT';

const nativeBarrierContext=raw=>JSON.stringify(['type','slot','timing','eff_type','target','selfsel','atk_type'].map(k=>raw[k]??null));
function nativeHitBarrierOptions(raw){
 const options=[...(data.nativeHitBarriers?.[nativeBarrierContext(raw)]||[])];
 if(directAllyHeal(raw))for(const slot of [1,2,6]){
   if(slot===raw.slot)continue;
   for(const option of data.nativeHitBarriers?.[nativeBarrierContext({...raw,slot})]||[])
     if(option.recipient==='Ability targets'&&!option.value.self)options.push(option);
 }
 return options.filter((item,i)=>options.findIndex(other=>conditionValueKey(other.value)===conditionValueKey(item.value))===i);
}
const nativeSpecialActionLabels={reflec:'Reflect',mafuken:'Runic Blade',chang:'Swap positions',ctave:'Average CT',acbst:'Chain effect',klsp:'Killer / Eater',stl_val:'Item steal effect',invtag:'Float targeting exclusion'};
const nativePairedActionKeys={klsp:['klsp','klspr'],stl_val:['stl_val','stl_val1']};
function nativeAbilityPresetShape(raw,key){
 return Object.fromEntries((nativePairedActionKeys[key]||[key]).filter(k=>Object.hasOwn(raw,k)).map(k=>[k,raw[k]]));
}
const nativeRawFlagLabels={force_eq:'Force equip',range_buff:'Enable range buffs',reftar:'Reflect target'};
function nativeAbilityOptionShape(key,option){return Object.hasOwn(nativeRawFlagLabels,key)&&option.value===null?{}:nativePairedActionKeys[key]?option.value:{[key]:option.value};}
const nativeAbilityPresetLabels={barrier:'Barrier grant',kback:'Target push / pull',move:'Caster movement',react_d_det:'React to attack types',...nativeSpecialActionLabels,...nativeRawFlagLabels};
const nativeAttackTypeNames={1:'Slash',2:'Pierce',3:'Strike',4:'Missile',5:'Magic'};
// Each bucket records a source context, not an eligibility condition.
// Keep the complete native payload, including coupled fields and provenance.
const mechanicOptionsByIndex=new WeakMap();
let barrierGrants,barrierChoices;
function nativeAbilityPresetOptions(raw,key){
 if(key==='barrier')return barrierGrants??=(data.nativeBarrierGrants||[]).map(o=>{
   const v=o.value,recipient=v.self===1?'Caster':'Ability targets';
   const details=[barrierTypes[v.type]||'Barrier',barrierFields.tar[1][v.tar],recipient,
     v.val!=null?v.val+([5,6,11,12].includes(v.type)?' turns':' hits'):'',
     v.ecut!=null?v.scut+' to '+v.ecut+'% reduction':'',v.elife!=null?v.slife+' to '+v.elife+' HP':'',
     v.eref!=null?v.sref+' to '+v.eref+'% counter':'',o.name].filter(Boolean);
   return {...o,recipient,label:details.join(' / ')};
 });
 const index=Object.hasOwn(nativeRawFlagLabels,key)?data.nativeRawFlags:
   Object.hasOwn(nativeSpecialActionLabels,key)?data.nativeSpecialActions:data.nativeAbilityMechanicOptions;
 if(!index)return [];
 if(!mechanicOptionsByIndex.has(index)){
   const groups=new Map();
   for(const [context,options] of Object.entries(index)){
     const field=JSON.parse(context).at(-1);
     if(!groups.has(field))groups.set(field,new Map());
     const group=groups.get(field);
     for(const option of options){
       const token=conditionValueKey(nativeAbilityOptionShape(field,option));
       if(!group.has(token))group.set(token,option);
     }
   }
   mechanicOptionsByIndex.set(index,new Map([...groups].map(([field,group])=>[field,[...group.values()]])));
 }
 return mechanicOptionsByIndex.get(index).get(key)||[];
}
function registerNativeAbilityPresets(r){
 const raw=r.raw;
 for(const [key,name] of Object.entries(nativeAbilityPresetLabels)){
   const options=key==='barrier'&&raw.barrier?[]:nativeAbilityPresetOptions(raw,key);
   if(!options.length&&!(key==='barrier'&&Object.hasOwn(raw,key)))continue;
   const before=JSON.stringify(nativeAbilityPresetShape(raw,key));
   if(key==='barrier'&&!raw.barrier&&barrierChoices){
     r.fields.push({path:['$nativeAbility:'+key],name,kind:'preset',before,choices:barrierChoices,nativeAbilityPreset:key,presetText:choice=>choice.label});
     continue;
   }
   const choices=[{value:before,label:Object.hasOwn(raw,key)?
     (options.find(o=>conditionValueKey(nativeAbilityOptionShape(key,o))===conditionValueKey(nativeAbilityPresetShape(raw,key)))?.label||'Original native setting'):'Not set'}];
   if(Object.hasOwn(raw,key)&&!options.some(o=>!Object.keys(nativeAbilityOptionShape(key,o)).length))
     choices.push({value:'{}',label:key==='barrier'?'None (remove this barrier)':'Not set'});
   for(const o of options){
     if(conditionValueKey(nativeAbilityOptionShape(key,o))===conditionValueKey(nativeAbilityPresetShape(raw,key)))continue;
     choices.push({value:JSON.stringify(nativeAbilityOptionShape(key,o)),label:o.label,...(key==='barrier'?{witness:o.id,recipient:o.recipient}:Object.hasOwn(nativeRawFlagLabels,key)?{witness:o.id}:{})});
   }
   if(key==='barrier'&&!raw.barrier)barrierChoices=choices;
   if(choices.length>1)r.fields.push({path:['$nativeAbility:'+key],name,kind:'preset',before,choices,
     nativeAbilityPreset:key,presetText:choice=>choice.label});
 }
}
function nativeAbilityWitness(raw,key){
 if(!Object.hasOwn(raw,key))return null;
 return nativeAbilityPresetOptions(raw,key).find(o=>conditionValueKey(nativeAbilityOptionShape(key,o))===conditionValueKey(nativeAbilityPresetShape(raw,key)))||null;
}
function nativeAbilityMechanicFacts(raw,description=''){
 const facts=[];
 for(const key of Object.keys(nativeSpecialActionLabels)){
   const witness=nativeAbilityWitness(raw,key);
   if(witness)facts.push([witness.label,'special-action-'+key]);
 }
 if(raw.selectable_target_num>1&&workbenchSelectableSources(raw).some(w=>w.value===raw.selectable_target_num))facts.push(['Up to '+raw.selectable_target_num+(raw.target===10?' allies':' targets'),'multi-select']);
 if(raw.dupli>1)facts.push(['Stack limit: '+raw.dupli,'stack-limit']);
 if(raw.barrier?.type===3){
   const grant=nativeHitBarrierOptions(raw).find(o=>conditionValueKey(o.value)===conditionValueKey(raw.barrier));
   if(grant)facts.push([grant.label,'native-hit-barrier']);
 }
 if(raw.ctbreak===1)facts.push(['Cancel Ability Activation','interrupt-activation']);
 if(raw.csbrk)facts.push(['Destroy Magic Spikes \u00b7 '+barrierBreakNames[raw.csbrk],'spikes-break']);
 if(raw.hit)facts.push([workbenchHitLabel('hit',raw.hit),'move-hit']);
 if(Number.isSafeInteger(raw.crt_hit)&&raw.crt_hit!==0&&raw.crt_hit!==999)
   facts.push(['Critical hit adjustment '+(raw.crt_hit>0?'+':'')+raw.crt_hit,'move-crit']);
 if(raw.crt_hit===999)
   facts.push(['Guaranteed Critical Hit','move-crit']);
 const k=raw.kback;
 const witnessedShove=nativeAbilityWitness(raw,'kback');
 if(witnessedShove)facts.push([witnessedShove.label,'displacement']);
 else if(k&&Number.isSafeInteger(k.val)&&k.val>0&&[0,1].includes(k.dir)&&
    (k.dir===1?/draws? .*inward/i.test(description):/knock[s -]?back|knocks? back/i.test(description)))
   facts.push([(k.dir===1?'Pulls':'Knocks back')+' '+k.val+' '+(k.val===1?'panel':'panels')+(k.rate<100?' ('+k.rate+'%)':''),'displacement']);
 const witnessedMove=nativeAbilityWitness(raw,'move');
 if(witnessedMove)facts.push([witnessedMove.label,'caster-movement']);
 else if(raw.move?.ismov===1&&/after movement to target panel/i.test(description))
   facts.push(['Moves to target panel before attacking','caster-movement']);
 if(Array.isArray(raw.react_d_det)&&raw.react_d_det.length&&raw.react_d_det.every(x=>Object.hasOwn(nativeAttackTypeNames,x)))
   facts.push(['Reacts to '+raw.react_d_det.map(x=>nativeAttackTypeNames[x]).join(' / '),'reaction-filter']);
 return facts;
}
function workbenchSelectableSources(raw){
 // Native selectable_target_num is independent of the donor's action/geometry. Retain exact witnesses first, then expose recorded target counts across selectable action families.
 if(![1,7].includes(raw.type)||![10,11,12].includes(raw.target))return [];
 const groups=data.nativeSelectableTargets||{},key=JSON.stringify(['type','slot','timing','eff_type','target','range_s','eff_s','line','pierce'].map(k=>raw[k]??null));
 const all=[...(groups[key]||[]),...Object.values(groups).flat()];
 return [2,3].map(value=>all.find(w=>w.value===value)).filter(Boolean);
}
// Both break fields use LWARS.EDamageType. Zero is an explicit native None.
const nativeBreakChoices={bbrk:[0,1,2,3],csbrk:[0,1,2,3],ctbreak:[0,1]};
function registerBreakFields(r){
 for(const [key,choices] of Object.entries(nativeBreakChoices)){
   const index=r.fields.findIndex(f=>f.path.length===1&&f.path[0]===key);
   const field={path:[key],name:abilityChoiceFields[key],kind:'choice',choices,before:r.raw[key]??0};
   if(index<0)r.fields.push(field);else r.fields[index]=field;
 }
}
const damageElementPath='$element';
function elementChoiceLabel(value){
 const shape=JSON.parse(value);
 if(shape.elem_pri===1)return 'Use unit element';
 if(shape.elem)return 'Fixed · '+dossierElements[shape.elem[0]];
 return 'Not recorded (original)';
}
function registerDamageFields(r){
 const options=workbenchDamageOptions(r.raw);
 if(!options)return;
 // A single preset replaces both keys together, including when reverting.
 r.fields.push({path:[damageElementPath],kind:'preset',name:'Damage element',before:options.before,
   choices:options.elements.map(value=>({value,label:elementChoiceLabel(value)}))});
 if(options.types.length)r.fields.push({path:['atk_det'],kind:'choice',name:'Damage type',
   before:r.raw.atk_det,choices:options.types,choiceText:value=>dossierDamageTypes[value]});
}
const specialScalingPath='$specialScaling';
const specialScalingKeys=specialKeys;
const nativeSpecialScalingBases={
 52:'Caster maximum HP absorption',
 53:'Target maximum HP damage',
 56:'Target TP absorption',
 60:'Target AP absorption/damage',
 100:'Fixed HP damage',
 102:'Damage received (Damage)',
 104:'Parent total HP damage (SkillDamageValue)'
};
const specialRanks=['eff_val','eff_val1'];
function formatFixedDamage(value){return Number.isSafeInteger(value)?value.toLocaleString('en-US')+' fixed HP damage':'Check fixed amount';}
function validSpecialScaling(r,f,value){
 if(f.choices.some(choice=>choice.value===value))return true; // old drafts continue to resolve unchanged
 try{
   const raw=JSON.parse(value);
   const match=specialTemplate(r.raw,raw,data.nativeSpecialCalculationFamilies);
   return Boolean(match&&Object.keys(raw).every(k=>specialKeys.includes(k)||specialRanks.includes(k))&&validSpecialRanks(match,raw));
 }catch{return false;}
}
function nativeSpecialScalingChoices(r){
 const d=r.raw;
 if(!specialOptions(d,data.nativeSpecialCalculationFamilies).length)return null;
 const ordinary={};
 if([52,53,56,60,100,102,104].includes(d.atk_base)){
  ordinary.atk_base=1;
  ordinary.atk_formula=0;
  for(const k of ['eff_type','eff_dst','eff_val','eff_val1','atk_det','atk_type','atk_rev'])
   if(Object.hasOwn(d,k))ordinary[k]=d[k];
 }else{
  for(const k of ['atk_base','atk_type','atk_rev','atk_det','eff_type','eff_dst','eff_val','eff_val1','atk_formula','atk_formula_t1','atk_formula_t2','atk_formula_t3'])
   if(Object.hasOwn(d,k))ordinary[k]=d[k];
 }
 const choices=[{value:JSON.stringify(ordinary),label:'Ordinary scaling / original formula',legacy:!!nativeSpecialScalingBases[d.atk_base]}];
 const add=(value,label,shape)=>{
  const complete={...shape,eff_val:value[0],eff_val1:value[1]};
  const legacy=!specialTemplate(d,complete,data.nativeSpecialCalculationFamilies);
  choices.push({value:JSON.stringify(complete),label,legacy});
 };
 if(d.type===1||d.type===2){
  add([1000,1000],'Fixed HP damage · 1,000 / 1,000',{atk_base:100,eff_type:2,atk_type:1,atk_rev:1,atk_det:0});
  add([-75,-75],'Target maximum HP damage',{atk_base:53,eff_type:2,eff_dst:0,atk_det:0});
  add([-80,-63],'Caster maximum HP absorption',{atk_base:52,eff_type:3,eff_dst:0,atk_det:0});
  add([-80,-60],'Target TP absorption',{atk_base:56,eff_type:3,eff_dst:1,atk_det:0});
  add([-85,-75],'Target AP absorption',{atk_base:60,eff_type:3,eff_dst:2,atk_det:0});
  add([-85,-75],'Target AP damage',{atk_base:60,eff_type:2,eff_dst:2,atk_det:0});
  add([-85,-50],'Damage received - HP absorption',{atk_base:102,eff_type:3,eff_dst:0,atk_type:1,atk_det:0});
  add([-85,-50],'Damage received - HP damage',{atk_base:102,eff_type:2,eff_dst:0,atk_type:2,atk_det:0});
  add([-60,-25],'Parent total HP damage (linked action)',{atk_base:104,eff_type:2,atk_type:1,atk_det:0});
 }
 for(const [,source,label,first,max,shape,proof] of specialOptions(d,data.nativeSpecialCalculationFamilies)){
   const value=JSON.stringify({...shape,eff_val:first,eff_val1:max});
   const existing=choices.find(x=>conditionValueKey(JSON.parse(x.value))===conditionValueKey(JSON.parse(value)));
   if(existing){existing.source=source;if(proof)existing.label=(nativeSpecialScalingSummary(shape)||'Native scaling')+' · '+label;}
   else choices.push({value,label:proof?(nativeSpecialScalingSummary(shape)||'Native scaling')+' · '+label:label,source});
 }
 return choices;
}
function nativeSpecialScalingSummary(d){
 if(d.atk_base===60)return d.eff_type===3?'Target AP absorption':'Target AP damage';
 if(d.atk_base===102)return d.eff_type===3?'Damage received - HP absorption':'Damage received - HP damage';
 return nativeSpecialScalingBases[d.atk_base]||'';
}
function specialRankText(d){
 const name=nativeSpecialScalingSummary(d);
 if(!name)return '';
 if(d.atk_base===100)return formatFixedDamage(d.eff_val)+' initial / '+formatFixedDamage(d.eff_val1)+' max';
 const rate=specialRankRange(d,0)[2];
 return name+' ? '+(rate?'':'raw ')+specialRanks.map(k=>(d[k]+rate)+(rate?'%':'')).join(' ? ');
}
const nativeShapes={0:'Plus',1:'Diamond',2:'Square',3:'Horizontal line',4:'Vertical line',5:'Diagonal cross',6:'Square and diagonal cross',10:'Laser',11:'Twin laser',12:'Triple laser',13:'Spread laser',14:'T laser',90:'Self',100:'Map-wide'};
const barrierTypes={1:'Guard',2:'Life',3:'Hit count',4:'Hit count and life',5:'Turns',6:'Turns and life',7:'Element',8:'Counter shield life',9:'Counter shield hits',10:'Counter shield hits and life',11:'Counter shield turns',12:'Counter shield turns and life'};
const barrierFields={type:['Barrier kind',barrierTypes],tar:['Damage covered',{1:'All damage',2:'Physical damage',3:'Magic damage'}],self:['Recipient',{0:'Ability recipients',1:'Caster'}],
 val:['Count or turns'],scut:['Initial reduction (%)'],ecut:['Max reduction (%)'],slife:['Initial life'],elife:['Max life'],sref:['Initial counter rate'],eref:['Max counter rate']};
function registerSkillEnums(r){
 const d=r.raw;
 const choice=(key,values)=>{
   if(!Number.isSafeInteger(d[key]))return;
   const i=r.fields.findIndex(f=>f.path.length===1&&f.path[0]===key);
   const field={...r.fields[i],name:abilityChoiceFields[key]||key,path:[key],before:d[key],kind:'choice',
     choices:[...new Set([...values,d[key]])]};
   if(i<0)r.fields.push(field);else r.fields[i]=field;
 };
 if([1,7].includes(d.type)){
   for(const key of ['range_s','eff_s'])choice(key,Object.keys(nativeShapes).map(Number));
   choice('eff_type',[0,1,2,3,4,5,10,11,12,13,14,20]);
 }
 if(d.barrier){
   for(const [k,[label,options]] of Object.entries(barrierFields)){
     const before=d.barrier[k];
     if(!Number.isSafeInteger(before))continue;
     const index=r.fields.findIndex(f=>f.path[0]==='barrier'&&f.path[1]===k);
     const field={path:['barrier',k],before,name:label,barrierParameter:true};
     if(options)Object.assign(field,{kind:'choice',choices:[...new Set([...Object.keys(options).map(Number),before])],choiceText:v=>options[v]||String(v)});
     else Object.assign(field,{min:Number.MIN_SAFE_INTEGER,max:Number.MAX_SAFE_INTEGER});
     if(index<0)r.fields.push(field);else r.fields[index]=field;
   }
 }
}
function registerNativeAbilityControls(records=Object.values(data.records)){
 for(const r of records){
   if(r.table==='Buff'){registerBuffControls(r);continue;}
   if(r.table==='Artifact'&&r.eligibleUnits?.length&&workbenchGearTriggerEligible(r.raw)&&!r.fields.some(f=>f.path[0]===gearTriggerPath))
     r.fields.push({path:[gearTriggerPath],name:'After non-damaging action',kind:'preset',before:'null',choices:[{value:'null',label:'No triggered record'}]});
   if(r.table==='Artifact'&&r.raw.trust===1&&data.nativeItemAttributes?.equip?.[r.raw.equip]){
     const native=data.nativeItemAttributes.equip[r.raw.equip],before=JSON.stringify({source:r.raw.equip,jobs:native.jobs||null,units:native.units||null});
     if(!r.fields.some(f=>f.path[0]===privateEquipConditionPath))r.fields.push({path:[privateEquipConditionPath],name:'Private equipment eligibility',kind:'preset',before,choices:[{value:before,label:'Original native equipment restriction'}]});
   }
   if(r.table==='Artifact'&&r.raw.trust===1&&!r.raw.passives_condition?.length&&
      [1,2,3,4,5].every(n=>r.raw['skl'+n]?.length===1)&&Object.keys(data.nativeItemAttributes?.bestowed||{}).length)
     r.fields.push({path:[privateBestowedPath],name:'Private bestowed passive',kind:'preset',before:'null',choices:[{value:'null',label:'No additional passive'}]});
   if(r.table!=='Skill')continue;
   const d=r.raw;
   registerNativeAbilityPresets(r);
   registerDamageFields(r);
   if([1,7].includes(d.type)&&Number.isSafeInteger(d.target)){
     const field={path:['target'],name:'Targeting',kind:'choice',before:d.target,choices:[...new Set([d.target,...Object.keys(nativeRecipientLabels).map(Number)])].sort((a,b)=>a-b)};
     const index=r.fields.findIndex(f=>f.path.length===1&&f.path[0]==='target');
     if(index<0)r.fields.push(field);else r.fields[index]=field;
   }
   const targetSources=workbenchSelectableSources(d);
   if(targetSources.length&&!r.fields.some(f=>f.path[0]==='selectable_target_num')){
     const before=d.selectable_target_num??0,choices=[...new Set([before,...targetSources.map(s=>s.value)])].sort((a,b)=>a-b);
     if(choices.length>1)r.fields.push({path:['selectable_target_num'],name:'Maximum selected targets',kind:'choice',before,choices,witnesses:targetSources});
   }
   if(!targetSources.length&&d.target===2){
     const allySources=workbenchSelectableSources({...d,target:10});
     if(allySources.length){
       const before=JSON.stringify({target:2}),choices=[{value:before,label:'One selected ally'},...Array.from(new Set(allySources.map(x=>x.value))).map(value=>({value:JSON.stringify({target:10,selectable_target_num:value}),label:'Up to '+value+' allies'}))];
       r.fields.push({path:['$nativeAbility:selectable_target_num'],name:'Maximum selected targets',kind:'preset',nativeAbilityPreset:'selectable_target_num',before,choices,witnesses:allySources,presetText:c=>c.label});
     }
   }
   for(const [key,name] of [['dupli','Stack limit'],['hp_bonus','Missing HP scaling (maximum modifier bonus)']]){
     const field={path:[key],name,before:d[key]??0,min:Number.MIN_SAFE_INTEGER,max:Number.MAX_SAFE_INTEGER};
     const index=r.fields.findIndex(f=>f.path.length===1&&f.path[0]===key);
     if(index<0)r.fields.push(field);else r.fields[index]=field;
   }
   const proof=data.nativeHitTakenScaling,witnesses=proof?.contexts?.[workbenchMissingHpContext(d)];
   const existing=workbenchHitTaken(d),idx=d.strength?.findIndex(workbenchHitTakenRow)??-1;
   if(witnesses?.length&&(d.strength||[]).filter(workbenchHitTakenRow).length<=1){
     for(const f of r.fields)if(idx>=0&&f.path[0]==='strength'&&f.path[1]===idx&&['val1','rate1'].includes(f.path[2]))f.legacyHitRamp=true;
     const field=(path,name,before,min,max,prop)=>({path:[path],name,before,min,max,hitTakenRamp:true,witnesses,...(idx>=0?{legacyPath:['strength',idx,prop]}:{})});
     r.fields.push(field(hitTakenCapPath,'Hits taken for maximum damage bonus (0 disables)',existing?.val1??0,0,proof.maxHits,'val1'));
     r.fields.push(field(hitTakenBonusPath,'Maximum modifier bonus from hits taken',existing?.rate1??witnesses[0].bonus,1,proof.maxBonus,'rate1'));
   }
   for(const [key,shape] of Object.entries(nativeDirectCounters)){
     const proof=data.nativeDirectCounterScaling?.[key],witnesses=proof?.contexts?.[workbenchMissingHpContext(d)],existing=workbenchCounter(d,key);
     const related=(d.strength||[]).filter(v=>v.type===shape.type&&v.formula===shape.formula&&v.dst===0&&v.calc===0);
     if(!witnesses?.length||related.length>1||related.length&&!existing)continue;
     const index=d.strength?.indexOf(existing)??-1;
     if(index>=0)for(const f of r.fields)if(f.path[0]==='strength'&&f.path[1]===index&&['val1','rate1'].includes(f.path[2]))f.legacyHitRamp=true;
     const field=(part,name,before,min,max,prop)=>({path:[workbenchCounterPath(key,part)],name,before,min,max,nativeCounter:key,counterPart:part,witnesses,...(index>=0?{legacyPath:['strength',index,prop]}:{})});
     r.fields.push(field('cap',shape.label+' limit (0 disables)',existing?.val1??0,0,proof.maxCount,'val1'));
     r.fields.push(field('bonus',shape.label+(shape.per?' · modifier per debuff':' · maximum modifier bonus'),existing?.rate1??witnesses[0].bonus,1,proof.maxBonus,'rate1'));
   }
   const specialChoices=nativeSpecialScalingChoices(r);
   if(specialChoices){
    const specialBefore=Object.fromEntries([...specialScalingKeys,'eff_val','eff_val1']
     .filter(k=>Object.hasOwn(d,k)).map(k=>[k,d[k]]));
    if(nativeSpecialScalingBases[d.atk_base])specialChoices.unshift({value:JSON.stringify(specialBefore),label:'Original ? '+specialRankText(d)});
    else if(specialChoices[0].value!==JSON.stringify(specialBefore)){
      specialChoices[0].legacy=true;
      specialChoices.unshift({value:JSON.stringify(specialBefore),label:'Ordinary scaling / original formula'});
    }
    r.fields.push({path:[specialScalingPath],kind:'preset',name:'Special scaling',
     before:JSON.stringify(specialBefore),
     choices:specialChoices,presetText:o=>o.label});
   }
   if(workbenchStatScaling(d)){
     const base=r.fields.find(f=>f.path[0]==='atk_base');
     if(base)base.choices=[...new Set([...base.choices,1,3])];
     const formula=r.fields.find(f=>f.path[0]==='atk_formula');
     if(formula&&[0,1].includes(d.atk_formula)){
       formula.choices=[0,1];
       for(const [key,max] of Object.entries(workbenchWeights))
         r.fields.push({path:[key],name:'Formula T'+key.at(-1)+' value',before:d[key]??0,min:0,max,weight:true});
     }
   }
   registerHealingCleanse(r);
   if(workbenchAvailableCast(d,data.nativeCastFamilies))r.fields.push({path:[castTempoPath],kind:'preset',name:'Cast timing',
     before:JSON.stringify(workbenchCastShape(d)),choices:[]});
    if(nativeAdditionalOptions(r).length)r.fields.push({path:[nativeAdditionalPath],name:'Linked additional action',kind:'preset',before:nativeAdditionalBefore(r),choices:[]});
   if(proximityOptions(r).length)r.fields.push({path:[linkedProximityPath],name:'Linked distance effects',kind:'preset',before:'[]',choices:[]});
   if(r.raw.type===1)r.fields.push({path:[rawTargetingPath],name:'Inline targeting values',kind:'preset',before:'{}',choices:[]});
   if(r.raw.type===1&&data.targetingTemplates?.length){
     templateFieldChoices??=[{value:'',label:'Original geometry'},...data.targetingTemplates.map(o=>({
       value:o.id,label:geometryTemplateText(o.geometry)
     }))];
     r.fields.push({path:[targetingTemplatePath],name:'Targeting template',kind:'preset',before:'',choices:templateFieldChoices});
   }
   if(canEditCastAnchor(r.raw)){
     const choices=Array.from({length:9},(_,i)=>i+1).map(distance=>({distance,
       value:JSON.stringify({range_s:distance===1?0:1,range_l:distance,range_h:1}),label:String(distance)}));
     r.fields.push({path:[castAnchorPath],name:'Cast range',kind:'preset',before:'{}',choices:[{value:'{}',distance:0,label:'Self (caster-centered)'},...choices]});
   }
   if(r.id==='SK_FF7_AERT_M_3'&&data.protectiveFamiliarCastPresets){
     const choices=Object.entries(data.protectiveFamiliarCastPresets).map(([distance,o])=>({
       distance,id:o.id,value:JSON.stringify(o.value),label:'Cast range '+distance
     }));
     if(choices.length)r.fields.push({path:[protectiveCastPath],name:'Cast targeting',kind:'preset',before:'{}',
       choices:[{value:'{}',label:'Original cast controls'},...choices]});
   }
   registerSkillEnums(r);
   registerBreakFields(r);
   for(const key of ['hit','crt_hit']){
     const choices=workbenchHitOptions(d,key);
     if(choices.length&&!r.fields.some(f=>f.path[0]===key))
       r.fields.push({path:[key],kind:'choice',name:abilityChoiceFields[key],choices,before:d[key]??0});
   }
 }
}
const abilityChoiceFields={selectable_target_num:'Maximum selected targets',dupli:'Stack limit',hit:'Hit adjustment',crt_hit:'Critical hit adjustment',bbrk:'Barrier break',ctbreak:'Cancel Ability Activation',csbrk:'Counter-shield break',eff_type:'Effect behavior',target:'Targeting',eff_dst:'Effect destination',range_s:'Aim pattern',eff_s:'Area pattern',range_m:'Minimum cast range',range_mh:'Recorded range-height parameter',atk_type:'Attack mode',atk_det:'Damage type',atk_base:'Scaling stat',atk_formula:'Damage formula'};
const isAutomaticPassive=r=>r.raw.type===3&&r.raw.timing===1&&!r.raw.selfsel&&!r.raw.range_l;
function workbenchAttackTargetLabel(r,value){
 if(!data.targetRelationEvidence?.attackWitnesses?.length||r?.raw.type!==1||![2,3].includes(r.raw.eff_type))return '';
 return value===11?'Enemies only':value===12?'Targets (not enemy-only)':'';
}
const nativeRecipientLabels={0:'Self',1:'Everyone except caster',2:'Other allies (excludes caster)',10:'Allies',11:'Enemies only',12:'Targets (not enemy-only)',20:"KO'd allies",21:"KO'd enemies",22:"All KO'd units",30:'Body',31:'Part',32:'Body and part',40:'Allies excluding center',41:'Enemies excluding center',42:'All targets excluding center',90:'Grid'};
const targetingLabels={target:'Recipients',selfsel:'Self selection',range_s:'Cast pattern',range_l:'Cast range',range_h:'Cast height',eff_s:'Area shape',eff_l:'Area radius',eff_h:'Area height'};
function targetMeaning(r,key,value){
 if(value==null)return 'Not recorded';
 if(key==='target'){
   if(isAutomaticPassive(r))return value===0?'No manual target':value===10?'Allies · automatic passive':'';
   if(![1,7].includes(r.raw.type))return '';
   if(value===10&&(r.raw.eff_l>0||r.raw.eff_s===100))return 'Allies in area';
   return nativeRecipientLabels[value]||'';
 }
 if(key==='selfsel')return ['Off','On'][value]||'';
 if(key==='range_s')return ({0:'Four-direction aim',1:'Diamond',2:'Cross with side strips',10:'Line',11:'Two wings',13:'Fan',14:'Directional T'})[value]||nativeShapes[value]||'';
 if(key==='eff_s')return ({0:'Plus',1:'Diamond',2:'Square',3:'Sideways line',5:'Diagonal X',6:'Box with corner tips',100:'Map-wide'})[value]||nativeShapes[value]||'';
 if(key==='range_l'&&value===0)return 'Self';
 if(['range_l','range_h','eff_l','eff_h'].includes(key))return value+(value===1?' tile':' tiles');
 return '';
}
function targetingSummary(r,patch){
 return Object.entries(patch).map(([key,v])=>targetingLabels[key]+' · '+(targetMeaning(r,key,v)||'Unmapped value '+v)).join(' / ')||'No inline changes';
}
function abilityChoiceText(r,f,value){
 // Describe only the original setting when supported by its record and localization.
 const field=f.path[0];
 if(f.buffEnum)return buffEnumLabel(f,value);
 if(field==='selectable_target_num')return value===0?'One selected target':'Up to '+value+(r.raw.target===10?' allies':' targets');
 if(field==='dupli')return value===0?'No recorded stack limit':value+' native application'+(value===1?'':'s');
 if(field==='hit'||field==='crt_hit')return workbenchHitLabel(field,value);
 const meaning=targetMeaning(r,field,value);if(meaning)return meaning;
 if(field==='atk_formula')return value===0?'Type 0 · Weighted DEX/AGI/Luck':
   value===1?'Type 1 · ATK/MAG with T1 parameter':'Native formula '+value;
 if(field==='atk_det')return dossierDamageTypes[value]||({0:'None',6:'Jump'})[value]||String(value);
 if(field==='bbrk'||field==='csbrk')return barrierBreakNames[value]??String(value);
 if(field==='ctbreak')return value?'On':'Off';
 if(field==='range_s')return targetMeaning(r,'range_s',value)||'Recorded aim pattern '+value;
 if(field==='eff_s')return targetMeaning(r,'eff_s',value)||'Recorded area pattern '+value;
 if(field==='atk_type')return ({1:'Physical',2:'Magical',3:'Hybrid'})[value]||'Native attack mode '+value;
 if(field==='range_m')return value+' '+(value===1?'tile':'tiles');
 if(field==='atk_base'){
   const name={1:'ATK',3:'MAG',52:'Caster maximum HP absorption',53:'Percentage of target max HP',56:'Target TP absorption',60:'Target AP absorption/damage',100:'Fixed HP damage',102:'Damage received',104:'Parent total HP damage'}[value];
   if(name)return name;
 }
 if(field==='eff_dst'&&[1,2].includes(value))return value===1?'TP':'AP';
 if(field==='range_mh')return 'Range height parameter '+value+' (exact rule unresolved)';

 if(field==='target'){const mapped=workbenchAttackTargetLabel(r,value);if(mapped)return mapped;}
 if(field==='eff_type'){
   // Delivery codes do not create payloads. Native witnesses: Summer Sky
   // Blessing (4), Aerith Pray (10), Purification (11), Photolysis (14).
   const delivery={0:'None',2:'Deal damage',3:'Damage with absorption',5:'Apply status effects',20:'Recover from KO',13:'Remove effects',12:'Prevent selected statuses',1:r.raw.barrier?'Grant a barrier':'Skill-native delivery',
     4:'Apply linked effects',10:'Recovery or CT gain',11:'Cleanse statuses',
     14:'Remove debuffs and cleanse selected statuses'};
   if(delivery[value])return delivery[value];
 }
 if(value===f.before){
   const passive=isAutomaticPassive(r);
   const desc=exactRecordText(r,'Expr')||'';
   if(field==='eff_type'){
     if(value===0&&passive)return 'Passive';
     if([2,3].includes(value)&&/\bdeals?\b[^.]*\b(?:Dmg|damage)\b/i.test(desc))return 'Deals damage';
     if(value===1&&/bestows? a barrier/i.test(desc))return 'Grants a barrier';
     if(value===10&&/\brecovers?\b[^.]*\b(?:HP|AP|TP)\b/i.test(desc))return 'Recovery';
     if(value===11&&/^Removes [^.]* from allies/i.test(desc))return 'Removes statuses';
   }
   if(field==='target'){
     if(value===0&&passive)return 'No manual target';
     if(value===10&&/\b(?:of|on|to) all(?:y|ies)\b/i.test(desc))return 'Allies';
     if(value===11&&/\b(?:of|on|to) enemies\b/i.test(desc))return 'Enemies';
   }
 }
 return 'Native code '+value+' (meaning not verified)';
}
// Exact Launcher signatures, not type-only labels. For example, 310/1 is
// Unit Attack Res, but 61/1 is Slash ATK, not the Slash Res of 61/3.
const effectPercentStats={1:'Max HP',2:'Max TP',3:'Max AP',21:'ATK',23:'MAG',26:'AGI'};
const effectFlatStats={21:'ATK',22:'DEF',23:'MAG',24:'SPR',25:'DEX',26:'AGI',27:'Luck',
  155:'Accuracy',156:'Evasion Rate',158:'Critical Hit Rate',159:'Critical Evasion Rate',
  180:'Hate',190:'Acquired AP',310:'Unit Attack Res',311:'Area Attack Res',314:'DEF Piercing Rate',
  321:'Slash Attack Res Piercing Rate',347:'Healing Power',350:'Reaction Block Rate'};
const effectAttackTypes={61:'Slash',62:'Pierce',63:'Strike',64:'Missile',65:'Magic'};
const nativeDistanceReduction={364:'Physical Proximity Res',365:'Magic Proximity Res'};
const nativeDamageReduction={
 527:'Physical Damage Reduction',528:'Magic Damage Reduction',
 532:'Physical Damage Reduction for Wider Attack Area',533:'Magic Damage Reduction for Wider Attack Area'
};
const namedRemovalTargets={95:'Haste',104:'Reraise',105:'Protect',106:'Shell',113:'Courage'};
const effectTimedStatuses={84:'Poison',85:'Blind',86:'Sleep',88:'Paralysis',89:'Confusion',92:'Toad',96:'Slow',98:'Stun',99:'Immobilize'};
// Native engine enum identity from Tactician Launcher/game/wotv_Data/Managed/WOTV-Game.dll SHA256 1b4df6b4767bbde54add7b11951e2e999eaebe6ea25d7f07a21bb3188c2ee323
const engineBuffTypes={"0":"BaseTop","1":"Hp","2":"Mp","3":"Ap","4":"Ct","5":"Sp","6":"BaseLast","20":"StatusTop","21":"Atk","22":"Def","23":"Mag","24":"Mnd","25":"Dex","26":"Spd","27":"Luk","28":"Mov","29":"Jmp","30":"StatusLast","40":"ElemTop","41":"ElemNone","42":"ElemFire","43":"ElemIce","44":"ElemWind","45":"ElemEarth","46":"ElemThunder","47":"ElemWater","48":"ElemShine","49":"ElemDark","50":"ElemAll","51":"ElemLast","60":"AttackTop","61":"AttackSlash","62":"AttackPierce","63":"AttackBlow","64":"AttackShot","65":"AttackMagic","66":"AttackJump","70":"AttackAll","71":"AttackLast","80":"CondTop","81":"CondHealHp","82":"CondHealMp","83":"CondHealAp","84":"CondPoison","85":"CondBlinded","86":"CondSleep","87":"CondMute","88":"CondParalysis","89":"CondConfusion","90":"CondCharm","91":"CondPetrification","92":"CondFrog","93":"CondChicken","94":"CondSneak","95":"CondHaste","96":"CondSlow","97":"CondStop","98":"CondStun","99":"CondDontMove","100":"CondDontAction","101":"CondBerserk","102":"CondDoom","103":"CondRaise","104":"CondReraise","105":"CondProtect","106":"CondShell","107":"CondReflec","108":"CondFaith","109":"CondInnocen","110":"CondLevitate","111":"CondDeath","112":"CondQuick","113":"CondGuts","114":"CondPhyPerfectAvoid","115":"CondMagPerfectAvoid","116":"CondPerfectHit","117":"CondPerfectCritical","118":"CondUnitTag","119":"CondKillerElement","120":"CondKillerSpecies","121":"CondKillerBirth","122":"CondKillerTag","123":"CondEnchant","124":"CondChangeCt","125":"CondKillerElementP","126":"CondKillerSpeciesP","127":"CondKillerBirthP","128":"CondKillerTagP","129":"CondKillerElementM","130":"CondKillerSpeciesM","131":"CondKillerBirthM","132":"CondKillerTagM","133":"CondKillerElementDamage","134":"CondKillerSpeciesDamage","135":"CondKillerBirthDamage","136":"CondKillerTagDamage","140":"CondAllEsuna","141":"CondAllDespell","142":"CondAllStrenResist","143":"CondShield","144":"CondKillerSex","145":"CondKillerSexP","146":"CondKillerSexM","147":"CondKillerSexDamage","148":"CondPetrifiedStare","149":"CondLast","500":"CondTop2","501":"CondAbsorbHp","502":"CondFrozen","503":"CondReplaceSkill","504":"CondBarrageSlash","505":"CondBarragePierce","506":"CondBarrageBlow","507":"CondBarrageShot","508":"CondBarrageMagic","509":"CondEnchantSkill","510":"CondResistBirth","511":"CondResistSpecies","512":"CondEnchantSkillOnly","513":"CondMafuken","514":"CondEnchantAutoDmg","515":"CondEnchantAutoReraise","516":"CondEnchantAutoSkillEnd","517":"CondPhysicalDmgUp","518":"CondMagicalDmgUp","519":"CondChainKeepAttack","520":"CondChainKeepElement","521":"CondAddCostMP","522":"CondCancelPerfectHit","523":"CondAdditionalSkill","524":"CondEnchantAutoSkillDmg","525":"CondEnchantAssistSkillOnly","526":"CondAreaBuff","527":"CondPhysicalDmgDown","528":"CondMagicalDmgDown","529":"CondUnBreakablePhyBarrier","530":"CondUnBreakableMagBarrier","531":"CondUnBreakableAllBarrier","532":"CondReducePhyDmgArea","533":"CondReduceMagDmgArea","534":"CondCtUp","535":"CondCtDown","536":"CondAtkPhyDmgDown","537":"CondAtkMagDmgDown","538":"CondUnableAllDebuff","539":"CondReleaseUnableAllStrnRes","540":"CondReleaseUnableGuts","541":"CondReleaseUnableReraise","542":"CondReleaseUnableProtect","543":"CondReleaseUnableShell","544":"CondReleaseUnableHaste","545":"CondReleaseUnablePhyDmgUp","546":"CondReleaseUnableMagDmgUp","547":"CondEnchantAutoNoAttack","548":"CondEnchantAutoKnockout","549":"CondDisableHeal","550":"CondEnchantAutoSideTakedown","551":"CondEnchantAutoDmgValue","552":"CondEnchantAllySkillOnly","553":"CondDisableAdditionalAttack","554":"CondCounterShield","555":"CondUnBreakablePhyCounterShield","556":"CondUnBreakableMagCounterShield","557":"CondUnBreakableAllCounterShield","558":"CondEnchantAutoMultipleDmg","559":"CondAuraBuff","560":"CondEnchantAutoKnockout2","561":"CondIncreasePhyDmgArea","562":"CondIncreaseMagDmgArea","563":"CondDisableBuffRelease","564":"CondEnchantAutoCommandStart","565":"CondDefPhyDmgUp","566":"CondDefMagDmgUp","567":"CondDisableAbsorbHp","568":"CondReleaseUnableAllDebuff","569":"CondReleaseUnableAtkPhyDmgDown","570":"CondReleaseUnableAtkMagDmgDown","571":"CondReleaseUnableDefPhyDmgUp","572":"CondReleaseUnableDefMagDmgUp","573":"CondLast2","150":"OtherTop","151":"OtherInitAp","152":"OtherEffectRange","153":"OtherEffectScope","154":"OtherEffectHeight","155":"OtherHit","156":"OtherAvoid","157":"OtherCrtRate","158":"OtherCrtHit","159":"OtherCrtAvoid","170":"OtherKillerElement","171":"OtherKillerSpecies","172":"OtherKillerBirth","173":"OtherKillerTag","174":"OtherKillerSex","180":"OtherHate","181":"OtherBrave","182":"OtherFaith","183":"OtherCastTime","184":"OtherAttackCastTime","190":"OtherApGain","191":"OtherSpGain","192":"OtherBraveBonus","193":"OtherFaithBonus","194":"OtherJpGain","200":"OtherDebuffResist","201":"OtherDebuffResistHp","202":"OtherDebuffResistAtk","203":"OtherDebuffResistDef","204":"OtherDebuffResistMag","205":"OtherDebuffResistMnd","206":"OtherDebuffResistDex","207":"OtherDebuffResistSpd","208":"OtherDebuffResistLuk","230":"OtherDebuffResistSlash","231":"OtherDebuffResistPierce","232":"OtherDebuffResistBlow","233":"OtherDebuffResistShot","234":"OtherDebuffResistMagic","260":"OtherDebuffResistHit","261":"OtherDebuffResistAvoid","262":"OtherDebuffResistBrave","263":"OtherDebuffResistFaith","264":"OtherDebuffResistFireR","265":"OtherDebuffResistIceR","266":"OtherDebuffResistWindR","267":"OtherDebuffResistEarthR","268":"OtherDebuffResistThunderR","269":"OtherDebuffResistWaterR","270":"OtherDebuffResistShineR","271":"OtherDebuffResistDarkR","272":"OtherDebuffResistSlashR","273":"OtherDebuffResistPierceR","274":"OtherDebuffResistBlowR","275":"OtherDebuffResistShotR","276":"OtherDebuffResistMagicR","277":"OtherDebuffResistAttackR","278":"OtherDebuffResistElementR","300":"OtherBuffTurn","301":"OtherDebuffTurn","310":"OtherOneAttackResist","311":"OtherRangeAttackResist","312":"OtherDamageMax","313":"OtherAttackSkillRank","314":"OtherPosDefIgnore","315":"OtherNegDefIgnore","316":"OtherApCostCut","317":"OtherTpDmgAvoid","318":"OtherApDmgAvoid","319":"OtherPosMndIgnore","320":"OtherNegMndIgnore","321":"OtherPosSlashIgnore","322":"OtherNegSlashIgnore","323":"OtherPosPierceIgnore","324":"OtherNegPierceIgnore","325":"OtherPosBlowIgnore","326":"OtherNegBlowIgnore","327":"OtherPosShotIgnore","328":"OtherNegShotIgnore","329":"OtherPosMagicIgnore","330":"OtherNegMagicIgnore","331":"OtherPosFireIgnore","332":"OtherNegFireIgnore","333":"OtherPosIceIgnore","334":"OtherNegIceIgnore","335":"OtherPosWindIgnore","336":"OtherNegWindIgnore","337":"OtherPosEarthIgnore","338":"OtherNegEarthIgnore","339":"OtherPosThunderIgnore","340":"OtherNegThunderIgnore","341":"OtherPosWaterIgnore","342":"OtherNegWaterIgnore","343":"OtherPosShineIgnore","344":"OtherNegShineIgnore","345":"OtherPosDarkIgnore","346":"OtherNegDarkIgnore","347":"OtherHealPow","348":"OtherIgnReact","349":"OtherIgnReactResist","350":"OtherStopReactRate","351":"OtherAvoidSlash","352":"OtherAvoidPierce","353":"OtherAvoidBlow","354":"OtherAvoidShot","355":"OtherAvoidMagic","356":"OtherChainRedRateAtk","357":"OtherChainRedRateElem","358":"OtherDamageMaxSlash","359":"OtherDamageMaxPierce","360":"OtherDamageMaxBlow","361":"OtherDamageMaxShot","362":"OtherDamageMaxMagic","363":"OtherDebuffRedRate","364":"OtherReducePhyDmgDist","365":"OtherReduceMagDmgDist","366":"OtherCriDmgResist","367":"OtherBuffRedRate","368":"OtherOneAttackResistIgnore","369":"OtherRangeAttackResistIgnore","370":"OtherAvoidOneAttack","371":"OtherAvoidRangeAttack","372":"OtherPhysicalDmgDownIgnore","373":"OtherMagicalDmgDownIgnore","374":"OtherLast"};
const engineBuffCalcs={"0":"None","1":"Strength","2":"StrengthRate","3":"Resist","4":"ResistRate","10":"Heal","11":"HealMaxRate","12":"HealMagRate","20":"Damage","21":"DamageMaxRate","22":"DamageRate","30":"Grant","31":"Release","32":"ReleaseBuff","33":"ReleaseDebuff","40":"Invalid","50":"StrengthSumRateDown","51":"ResistSumRateDown"};

const nativeDebuffResistanceLabels={202:'ATK Debuff Res',203:'DEF Debuff Res',204:'MAG Debuff Res',205:'SPR Debuff Res',277:'All Attack Type Res Debuff Res'};
const nativeSealLabels={539:'Remove All Buffs',540:'Courage removal',541:'Reraise removal',542:'Protect removal',543:'Shell removal',544:'Haste removal',545:'Physical Damage Up removal',546:'Magic Damage Up removal',568:'Remove All Debuffs'};
const nativeRemovalLabels={142:'stat and resistance debuffs',536:'Physical Attack Damage Down',537:'Magic Attack Damage Down',565:'Physical Damage Taken Up',566:'Magic Damage Taken Up'};
function nativeEffectFallbackName(type,calc){
 if(nativeSealLabels[type]&&calc===30)return 'Seals '+nativeSealLabels[type];
 if(nativeSealLabels[type]&&calc===40)return 'Nullifies '+nativeSealLabels[type]+' seal';
 if(nativeRemovalLabels[type]&&[31,33].includes(calc))return 'Removes '+nativeRemovalLabels[type];
 if(type===557&&calc===30)return 'Spike Destruction Seal';
 if(type===526&&calc===30)return 'Area effect';
 if(type===559&&calc===30)return 'Aura effect';
 if(type===509&&calc===30)return 'Effect on hit';
 if(type===512&&calc===30)return 'Follow-up effect';
 if(type===515&&calc===30)return 'Effect after Reraise';
 // Unknown display: exact Tactician engine identifiers, not a fabricated English localization.
 const symbol=engineBuffTypes[type],operation=engineBuffCalcs[calc];
 const human=s=>s.replace(/^(?:Other|Cond)(?=[A-Z])/,'').replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/Dmg/g,'Damage').replace(/Mnd/g,'SPR').replace(/Spd/g,'AGI').replace(/Luk/g,'Luck').replace(/Phy/g,'Physical').replace(/Mag/g,'Magic').replace(/Crt/g,'Critical').replace(/Atk/g,'Attack').replace(/Def/g,'Defense');
 return symbol?human(symbol)+(operation?' · '+human(operation):''):'Unresolved native effect';
}
function nativeLinkedPayloadText(raw,n,material,depth=0){
 const id=raw['id'+n];if(!id)return '';
 const record=data.records['Skill:'+id]||data.records['Buff:'+id],linked=material?.['Skill:'+id]||material?.['Buff:'+id]||record?.raw;
 if(!linked)return id;
 if(depth>=2)return record?.name||id;
 if(linked.iname?.startsWith('SK')||linked.type!=null){
   const rows=[...(linked.s_buffs||[]),...(linked.t_buffs||[])].map(key=>material?.['Buff:'+key]||data.records['Buff:'+key]?.raw).filter(Boolean);
   const parts=rows.flatMap(b=>effectLanes({raw:b}).map(k=>effectLaneDisplay(b,k,{material,depth:depth+1}))).filter(Boolean);
   return parts.join(' / ')||record?.name||id;
 }
 const parts=effectLanes({raw:linked}).map(k=>effectLaneDisplay(linked,k,{material,depth:depth+1})).filter(Boolean);
 return parts.join(' / ')||record?.name||id;
}
function effectValueSpec(type,calc){
 if(calc===1&&nativeDebuffResistanceLabels[type])return {name:nativeDebuffResistanceLabels[type],suffix:'',signed:true};
 if(calc===1&&type>=321&&type<=329&&type%2===1)return {name:['Slash','Pierce','Strike','Missile','Magic'][(type-321)/2]+' Attack Res Piercing Rate',suffix:'',signed:true};
 if(calc===1&&[368,369,370,371].includes(type))return {name:({368:'Unit Attack Res Piercing Rate',369:'Area Attack Res Piercing Rate',370:'Unit Attack Evasion Rate',371:'Area Attack Evasion Rate'})[type],suffix:'',signed:true};
 if(type===81&&calc===11)return {name:'Regen',suffix:'% max HP'};
 if(type===82&&calc===11)return {name:'TP Auto-Restore',suffix:'% max TP'};
 if(type===83&&calc===11)return {name:'AP Auto-Restore',suffix:'% max AP'};
 if(type===1&&calc===12)return {name:'HP recovery',suffix:'% MAG modifier'};
 if(type===1&&calc===11)return {name:'HP recovery',suffix:'% of max HP'};
 if(calc===2&&effectPercentStats[type])return {name:effectPercentStats[type],suffix:'%',signed:true};
 if(calc===1&&effectFlatStats[type])return {name:effectFlatStats[type],suffix:'',signed:true};
 if(type===28&&calc===1)return {name:'Move',suffix:'',signed:true};
 // These native type/calc pairs have isolated English Skill/Buff witnesses.
 if(type===319&&calc===1)return {name:'SPR Piercing Rate',suffix:'',signed:true};
 if(calc===1&&((type>=331&&type<=345&&type%2===1)||[84,85,86,87,88,89,90,91,92,96,97,98,99,100,101,102,502,549].includes(type))&&nativeOperationLabel(type,calc))
   return {name:nativeOperationLabel(type,calc),suffix:'',signed:true};
 if(type>=42&&type<=50&&[1,3].includes(calc))return {name:nativeOperationLabel(type,calc),suffix:'',signed:true};
 if(calc===3&&[90,91,97,100,101,502,549].includes(type)&&nativeOperationLabel(type,calc))return {name:nativeOperationLabel(type,calc),suffix:'',signed:true};
 if(effectAttackTypes[type]&&[1,3].includes(calc))
   return {name:effectAttackTypes[type]+(calc===3?' Res':' ATK'),suffix:'',signed:true};
 if([2,3].includes(type)&&calc===10)return {name:(type===3?'AP':'TP')+' recovery',suffix:''};
 if([2,3].includes(type)&&calc===11){const pool=type===3?'AP':'TP';return {name:pool+' recovery',suffix:'% of max '+pool};}

 if(type===3&&calc===20)return {name:'AP reduction',suffix:''};
 if(calc===31&&namedRemovalTargets[type])return {name:'Removes '+namedRemovalTargets[type],operation:true};
 if(calc===1&&nativeDistanceReduction[type])return {name:nativeDistanceReduction[type],suffix:'%',distance:true};
 if(type===501&&calc===30)return {name:'HP absorption',suffix:'%',signed:true};
 if(calc===30&&nativeDamageReduction[type])return {name:nativeDamageReduction[type],suffix:'%',signed:true};
 if(calc===3&&effectTimedStatuses[type])return {name:effectTimedStatuses[type]+' Res',suffix:'',signed:true};
 if(type===84&&calc===21)return {name:'Poison',chance:true,poisonPotency:true};
 if(calc===30&&effectTimedStatuses[type])return {name:effectTimedStatuses[type],chance:true};
 return null;
}
// Keep each displayed number tied to its exact native field, even when numbers repeat.
function effectLaneParts(raw,n,{rankRange=false,material,depth=0}={}){
 const type=raw['type'+n],calc=raw['calc'+n],spec=effectValueSpec(type,calc);
 if(type===103&&calc===11){
   const field=Number.isFinite(raw['val'+n+'1'])?'val'+n+'1':'val'+n,parts=['Revive'];
   if(Number.isFinite(raw[field]))parts.push(' · ',{field,text:String(raw[field])},'% max HP');
   if(Number.isFinite(raw.rate))parts.push(' · ',{field:'rate',text:String(raw.rate)},'% base chance');
   return parts;
 }
 if(!spec){
   const name=nativeOperationLabel(type,calc)||nativeEffectFallbackName(type,calc),parts=[name],first='val'+n,last=first+'1',field=Number.isFinite(raw[last])?last:first;
   if(Number.isFinite(raw[field]))parts.push(' ',{field,text:String(raw[field])},calc===2?'%':'');
   if(rankRange&&Number.isFinite(raw[first])&&Number.isFinite(raw[last])&&raw[first]!==raw[last])parts.push(' · initial rank ',{field:first,text:String(raw[first])});
   if(Number.isInteger(raw.turn)&&raw.turn>0)parts.push(' (',{field:'turn',text:String(raw.turn)},raw.turn===1?' turn)':' turns)');
   if(Number.isInteger(raw.rate)&&raw.rate>=0&&raw.rate<=100&&[21,30].includes(calc))parts.push(' · ',{field:'rate',text:String(raw.rate)},'% application rate');
   const payload=nativeLinkedPayloadText(raw,n,material,depth);if(payload)parts.push(' → '+payload);
   return parts;
 }
 if(spec.operation)return raw['id'+n]?[]:[spec.name];
 const number=(field,text=String(raw[field]))=>({field,text});
 const turns=Number.isInteger(raw.turn)&&raw.turn>0?[' (',number('turn'),raw.turn===1?' turn)':' turns)']:[];
 const first='val'+n,last=first+'1',field=Number.isFinite(raw[last])?last:first;
 const range=rankRange&&Number.isFinite(raw[first])&&Number.isFinite(raw[last])&&raw[first]!==raw[last];
 if(spec.chance){
   if(!Number.isFinite(raw.rate)||raw.rate<0||raw.rate>100)return [];
   const potency=spec.poisonPotency&&Number.isFinite(raw[field])?
     [' · ',...(range?[number(first),'–']:[]),number(field),'% max HP per tick']:[];
   return [spec.name+' ',number('rate'),'% base chance',...turns,...potency];
 }
 if(!Number.isFinite(raw[field]))return [];
 const format=k=>[number(k,(spec.signed&&raw[k]>0?'+':'')+raw[k]),spec.suffix||''];
 const key='SkillExc:'+raw['id'+n],distance=spec.distance&&(material?.[key]||data.records[key]?.raw);
 const lo=distance?.reduce_dmg_dist_min,hi=distance?.reduce_dmg_dist_max;
 const proximity=spec.distance?(Number.isInteger(lo)&&Number.isInteger(hi)&&lo<=hi?' · '+lo+'–'+hi+' panels':' · distance link required'):'';
 return [spec.name+' ',...format(field),proximity,...turns,...(range?[' · initial rank ',...format(first)]:[])];
}
function effectLaneDisplay(raw,n,options){
 return effectLaneParts(raw,n,options).map(part=>typeof part==='string'?part:part.text).join('');
}
function namedEffectValues(r,raw=r?.raw,opts){
 return r?.table==='Buff'&&raw?effectLanes(r).map(n=>effectLaneDisplay(raw,n,opts)).filter(Boolean):[];
}
function effectiveBuffValues(k,r){
 const shown={...r.raw};
 for(const f of r.fields)if(f.path.length===1&&!f.kind&&Number.isFinite(f.before))shown[f.path[0]]=kitVal(k,f);
 for(const f of r.fields)if(f.lane&&kitVal(k,f)!==f.before)Object.assign(shown,JSON.parse(kitVal(k,f)));
 return shown;
}
function abilityEffectText(k){
 const r=sourceFor(k),p=recordPresentation(r);
 if(r?.table!=='Buff')return p;
 const names=effectLanes(r).map(n=>{
   const f=r.fields.find(f=>f.lane===n),v=f&&kitVal(k,f)!==f.before?JSON.parse(kitVal(k,f)):null;
   return effectLaneName(r,n,v?.['type'+n]??r.raw['type'+n],v?.['calc'+n]??r.raw['calc'+n])||nativeEffectFallbackName(v?.['type'+n]??r.raw['type'+n],v?.['calc'+n]??r.raw['calc'+n]);
 });
 const shown=effectiveBuffValues(k,r),verified=namedEffectValues(r,shown);
 const detailed=namedEffectValues(r,shown,{rankRange:true});
 const families=[...new Set(names)].join(' / '),own=exactRecordText(r,'Name');
 const specific=!own&&p.name!=='Effect'&&!p.name.endsWith(' · Effect')?p.name:'';
 return {name:verified.length&&verified.length===effectLanes(r).length?verified.join(' / '):own||specific||families||'Linked effect',
   description:verified.length?detailed.join(' / ')+(families&&verified.length!==effectLanes(r).length?' · '+families:''):exactRecordText(r,'Expr')||(families?'Recorded effects: '+families+'.':''),
   context:'Native Launcher effect. English description not supplied.'};
}
function workbenchDamageModifier(d){
 if(![2,3].includes(d.eff_type)||d.eff_dst||!Number.isFinite(d.eff_val1)||!(d.atk_det>0)||d.eff_val1<=-100)return null;
 return 100+d.eff_val1;
}
function abilityPowerOffset(r,f){
 return r?.table==='Skill'&&f?.path.length===1&&['eff_val','eff_val1'].includes(f.path[0])&&workbenchDamageModifier(r.raw)!==null;
}
function damageOffsetHelp(value){
 const n=Number(value);
 return Number.isFinite(n)?'Workbench modifier: 100 '+(n<0?'− ':'+ ')+Math.abs(n)+' = '+(100+n)+'%. Not final damage.':'Enter the raw offset, not a percent.';
}
const abilityVerifiedNativeLabels={ct_spd:'Cast speed (initial rank)',ct_spd1:'Cast speed (max rank)',hit:'Hit adjustment (recorded)',crt_hit:'Critical hit adjustment'};
const abilityCardNumericKeys=new Set([
 'target','range_s','range_m','range_l','range_h','range_w','range_mh',
 'eff_s','eff_l','eff_h','cost_ap','cost_mp','count','eff_val','eff_val1','atk_det',
 'ct_spd','ct_spd1','combo_num','combo_rate','eff_rate','eff_rate1','hp_cost','hp_cost_rate','hp_bonus','hit','crt_hit','dupli','selectable_target_num'
]);
function knownOwnHpCost(r){
 const x=r?.raw;
 return x?.type===1&&x.timing===0&&(x.ct_spd1??x.ct_spd??0)===0&&x.hp_cost_rate===100&&
   /^Consumes (?:significant amount of )?own HP\b/i.test(exactRecordText(r,'Expr')||'');
}
function abilityField(r,f){
 if(f.barrierParameter||f.nativeAbilityPreset||f.hitTakenRamp||f.nativeCounter)return f;
 const [head,index]=f.path;
 if(head==='$piercing')return {...f,presetText:c=>c?.value===f.before?'Off — selected tile only':'On — hit through targets'};
 if(abilityPowerOffset(r,f))return {...f,name:head==='eff_val1'?'Damage power offset (max rank)':'Damage power offset (initial rank)',powerOffset:true};
 if(f.kind==='choice')return {...f,name:abilityChoiceFields[head]||'Recorded ability setting',choiceText:v=>abilityChoiceText(r,f,v)};
 if(f.kind==='reference'&&f.target==='Buff')return {...f,
   name:(head==='s_buffs'?'Self':isAutomaticPassive(r)&&r.raw.target===0?'Direct passive':'Target')+' effect '+(Number(index)+1),
   refText:id=>{const c=copies[id],p=abilityEffectText(c?id:'Buff:'+id);return {...p,name:p.name+(c?' (TEST draft)':'')};}};
 if(f.kind==='reference'&&f.target==='SkillExc')return {...f,name:'Ability extension'};
 const friendly={...abilityVerifiedNativeLabels,eff_s:'Area pattern',eff_l:'Area radius',eff_h:'Area height'};
 return {...f,name:friendly[head]||f.name};
}
function abilityUntranslatedField(f){
 return !['choice','reference','text'].includes(f.kind)&&
   (f.path.length!==1||f.path[0]!=='eff_s'&&!abilityVerifiedNativeLabels[f.path[0]]&&f.name===f.path[0]);
}
function abilityTechnicalSettings(parent,k,r){
 const choices=r.fields.filter(f=>f.kind==='choice'),unknown=r.fields.filter(abilityUntranslatedField);
 if(!choices.length&&!unknown.length)return;
 const detail=el('details',undefined,'ability-technical-settings');detail.append(el('summary','Technical values and untranslated fields'));
 for(const f of choices){
   const [field]=f.path;
   detail.append(el('p',(abilityChoiceFields[field]||'Ability setting')+' ('+field+') · Source '+f.before+' · Allowed: '+f.choices.join(', '),'sub'));
 }
 const technical=unknown.map((f,i)=>({...f,name:'Recorded value '+(i+1)+' ('+f.path.join('.')+')'}));
 kitPanel(detail,'Untranslated numeric fields',k,technical);
 parent.append(detail);
}
function isUpgradeLinkOnly(r){
 const d=r.raw;
 return r.table==='Skill'&&d.type===3&&d.eff_type===0&&d.replace?.length>0&&
   !d.s_buffs?.length&&!d.t_buffs?.length&&!d.strength?.length&&!d.barrier&&!d.reflec;
}
function kitDetail(parent,k,r,{inline=false}={}){
 const directOwners=kitSection==='Effects'?directEffectsWithUpgrade(k,effectTreePath.at(-2)):[];
 const direct=directOwners.length>0;let usageAbove=false;
 const heading=el('h2',(direct?'Direct effects: '+(effectFamilyLabel(r)||recordPresentation(r).name):recordPresentation(r).name)+(copies[k]&&kitSection!=='Abilities'?' (TEST)':''));heading.tabIndex=-1;
 parent.append(heading);if(r.table==='Skill'){
   const tags=abilityUnlockTags(r);if(tags.childElementCount)parent.append(tags);
   const chips=abilityRecordChips(k,r);if(chips.childElementCount)parent.append(chips);
 }
 if(r.table==='Skill'&&isTestTarget(unit,k))renderProgressionWording(parent,unit,k,r,{stats:r.raw.slot===7});
 else recordIntro(parent,r,{directOnly:kitSection==='Effects'});
 if(kitSection==='Effects'){
   const owners=effectReportOwners(k);
   if(owners.length){
     const usage=el('section',undefined,'kit-panel effect-ability-usage');
     usage.append(el('h3','Used by in this unit'),el('p','Only records with a direct native link are listed here. The fields below belong to the selected record.','sub'));
     const links=el('div',undefined,'bar');
     for(const owner of owners){
       const linked=sourceFor(owner),link=button('Open '+recordPresentation(linked).name+(linked.table==='Skill'?' ability':' effect'),()=>kitJump(owner));
       links.append(link);
       if(linked.table==='Skill'&&forkGraph(unit).has(copies[owner]?.source||owner)){
         const edit=button('Edit effects on '+recordPresentation(linked).name,()=>popupTestEditor(owner,edit,{focusEffects:true}));
         links.append(edit);
       }
     }
     usage.append(links);parent.append(usage);usageAbove=true;
   }
 }
 const code=el('details');code.append(el('summary','Technical ID'),el('code',r.table+' · '+r.id));parent.append(code);
 const sharedAbilityEditor=!inline&&kitSection==='Abilities'&&r.table==='Skill';
 const linkOnly=sharedAbilityEditor&&isUpgradeLinkOnly(r);
 if(linkOnly){
   parent.append(el('p','Upgrade link · changes which action is granted. It does not cast.','note'));
 }else if(sharedAbilityEditor){
   const active=copies[k]?k:formRecord(k),canEdit=forkGraph(unit).has(copies[k]?.source||k)||isTestTarget(unit,active);
   const mode=el('p',isTestTarget(unit,active)?'Editing this action uses its existing TEST record.':'Showing the original action. Saving in the editor creates a TEST proposal.','sub');
   parent.append(abilityCardActions(active,{shared:!canEdit}),mode);
   const evidence=el('details',undefined,'ability-action-evidence');
   evidence.setAttribute('aria-label','Action effects and targeting');
   evidence.append(el('summary','Show action details'));
   const sourceInfo=el('div',undefined,'unit-dossier-ability-body'), copy=el('div',undefined,'dossier-ability-copy');
   const material=isTestTarget(unit,active)&&materializeFullFork(unit);
   if(material){
     const byIname=new Map(Object.entries(copies).filter(([,c])=>c.unit===unit.id).map(([key,c])=>[sourceFor(key)?.table+':'+c.iname,key]));
     const current=testDossierChanges({id:r.id,key:copies[k]?.source||k,r},material,byIname);
     if(current)evidence.append(current);
     evidence.append(el('p','Original Launcher effects and targeting below.','sub'));
   }
   sourceInfo.append(copy);evidence.append(sourceInfo);parent.append(evidence);
   mountDossierAbilityDetail(evidence,sourceInfo,copy,r);
 }
 const routedEffect=!inline&&kitSection==='Effects'&&['Buff','SkillExc','BuffCustomCondition'].includes(r.table);
 if(routedEffect&&copies[k])parent.append(button('Remove TEST copy',()=>showCustomCopyRemoval(k)));
 if(!inline&&!sharedAbilityEditor&&!routedEffect&&copyTables.has(r.table)){
   const assigned=formRecord(k),existing=isTestTarget(unit,assigned);
   const make=button(existing?'Edit this TEST record':'Copy to TEST draft',()=>{
     if(existing){popupTestEditor(assigned,make);return;}
     const from=formRecord(k),id=cloneDraft(from);
     if(!id){status('Could not copy this TEST record. Nothing was changed.',true);return;}
     kitPick=id;
     status(id===from?'Opened the existing TEST board.':'Created a TEST copy with the displayed values. Source unchanged.');paint();
   });
   const bar=el('div',undefined,'bar');bar.append(make);if(copies[k])bar.append(button('Remove TEST copy',()=>showCustomCopyRemoval(k)));parent.append(bar);
 }
 if(r.table==='Skill'&&!linkOnly&&(kitSection==='Abilities'||kitSection==='Jobs')){
   const board='UnitAbilityBoard:'+unit.id,slots=sourceFor(board)?skillSetBoardRows(sourceFor(board)):[];
   const exact=copies[k]?.source||k,refs=new Map();
   for(const {f,slot} of slots){
     const current=kitEditVal(board,f);
     if((copies[current]?.source||'Skill:'+current)!==exact)continue;
     const role=slot.group===1?(jobSlots().some(j=>j.type==='ex')?'EX main job':'Original main job'):'Subjob '+(slot.group-1);
     if(!refs.has(role))refs.set(role,[]);refs.get(role).push(slot);
   }
   if(kitSection==='Abilities'&&verifiedTestSlotChoices(k,r).length){
     const entry=button('Assign to TEST slot',()=>showAssignAbilityToTest(k,r,entry));
     entry.dataset.assignTestAbility='true';parent.append(entry);
   }
   if(refs.size){
     const related=el('div',undefined,'bar related-skill-sets');related.append(el('strong','Assigned in'));
     for(const [role,hits] of refs){
       const job=jobSlots(unit,{drafted:true}).find(j=>j.role===role),b=button((job?recordPresentation(sourceFor(job.key)).name+' · ':'')+role,()=>openAssignedSkillSet(role));
       b.title=hits.map(({node,kind})=>kind.replace(/s$/,'')+(node.need_level?' · Job Lv. '+node.need_level:'')).join(', ');related.append(b);
     }
     parent.append(related);
   }
   abilityPaste(parent,k,r);
 }
 const linked=r.links;
 if(r.table==='Skill'&&(kitSection==='Abilities'||kitSection==='Jobs'))abilityUpgradeSection(parent,k,r);
 if(kitSection==='Text'){kitPanel(parent,'Verified English text',k,kitFields(r,f=>f.kind==='text'));return;}
 if(kitSection==='Stats'){kitStatus(parent,k,r);return;}
 if(kitSection==='Skill Sets'){
   kitPanel(parent,r.table==='Unit'?'Main job, subjobs, Master Abilities and Limit Burst':'Existing ability slots',k,kitFields(r,f=>f.kind==='reference'));
   if(r.table==='Job'){
     const assigned=jobSlots().filter(j=>j.id===r.id);
     for(const slot of assigned)parent.append(jobBoardAssignmentLinks(slot));
     kitLinks(parent,'Job-linked skills',linked.filter(x=>x.startsWith('Skill:')));
   }
   if(r.table==='Unit')kitLinks(parent,'Board and Dream skill sets',linked.filter(x=>/^Unit(AbilityBoard|ExStar)/.test(x)));
   if(r.table==='Job'&&!r.fields.some(f=>f.kind==='reference'))parent.append(el('p','This job row has no editable skill slots. The unit board holds its assignments.','note'));
   return;
 }
 if(kitSection==='Board'){
   const nodes=r.raw.panels||[],nav=el('div',undefined,'kit-nodes'),card=el('div');
   const find=el('input');find.type='search';find.placeholder='Find node or skill';find.setAttribute('aria-label','Find board node');
   const all=nodes.map((n,i)=>[n,i]);
   if(!all.some(([,i])=>String(i)===kitFacet))kitFacet='0';
   const render=()=>{
     nav.replaceChildren();card.replaceChildren();
     for(const [n,i] of all.filter(([n])=>matchQuery([n.panel_id,n.value,recordPresentation(sourceFor('Skill:'+n.value)).name,recordPresentation(sourceFor('Buff:'+n.value)).name].join(' '),find.value))){
       const b=button(String(n.panel_id),()=>{kitFacet=String(i);render()});b.title='Node '+n.panel_id;b.setAttribute('aria-label','Node '+n.panel_id);setPressed(b,kitFacet===String(i));nav.append(b);
     }
     const i=Number(kitFacet),n=nodes[i];if(!n)return;
     kitPanel(card,'Node '+n.panel_id+' · cost, requirement and assigned effect',k,kitFields(r,f=>kitPath(f,'panels',i)),true);
     for(const t of ['Skill','Buff'])if(validScope(unit,t+':'+n.value)&&!r.fields.some(f=>kitPath(f,'panels',i,'value')))kitLinks(card,'Source effect',[t+':'+n.value]);
   };
   find.oninput=render;parent.append(find,nav,card);render();return;
 }
 if(kitSection==='Jobs'&&r.table!=='Skill'){
   if(r.table==='Job'){
     kitPanel(parent,'Movement and subjob scaling',k,kitFields(r,f=>f.path.length===1&&f.kind!=='reference'&&f.kind!=='text'));
     kitPanel(parent,'Main and subjob cost assignments',k,kitFields(r,f=>f.kind==='reference'&&f.target==='JobLvTbl'));
     kitStatus(parent,k,r,'ranks');
     kitLinks(parent,'Job level costs',linked.filter(x=>x.startsWith('JobLvTbl:')));
   }else if(r.table==='JobLvTbl'){
     kitPanel(parent,'Cost curve assignments',k,kitFields(r,f=>f.kind==='reference'));
     kitLinks(parent,'Linked material and gil curves',linked.filter(x=>x.startsWith('JobMaterialItem:')));
     parent.append(el('p','Material identities remain fixed to the Launcher recipe. Open a curve to edit the amounts for this TEST draft.','sub'));
   }else{
     const which=r.table==='JobMaterialItem'?'items':'awakes',costs=r.raw[which]||[],grid=el('div');
     facetButtons(parent,costs.map((_,i)=>[String(i),'Step '+(i+1)]),()=>{
       grid.replaceChildren();
       kitPanel(grid,'Amounts at this step',k,kitFields(r,f=>kitPath(f,which,Number(kitFacet))));
       if(!grid.childElementCount)grid.append(el('p','No supported amounts for this step.','sub'));
     });
     parent.append(grid);
   }
   return;
 }
 if(r.table==='Skill'&&(kitSection==='Abilities'||kitSection==='Jobs')){
   if(sharedAbilityEditor){
     const advanced=el('details',undefined,'kit-panel ability-advanced-record-fields');
     advanced.append(el('summary','Advanced record fields'));parent.append(advanced);parent=advanced;
   }
   const use=f=>f.path.length===1&&/^(cost_|count|range_|charge|cap|hp_cost)/.test(f.path[0]);
   const ordinary=f=>!['choice','text','reference'].includes(f.kind)&&!abilityUntranslatedField(f);
   kitPanel(parent,'Use and cast range',k,kitFields(r,f=>ordinary(f)&&use(f)));
   kitPanel(parent,'Targeting and effect behavior',k,r.fields.filter(f=>f.kind==='choice').map(f=>abilityField(r,f)));
   kitPanel(parent,'Potency, hit and effect chance',k,kitFields(r,f=>ordinary(f)&&!use(f)).map(f=>abilityField(r,f)));
   kitPanel(parent,'Self effects',k,kitFields(r,f=>kitPath(f,'s_buffs')).map(f=>abilityField(r,f)));
   kitPanel(parent,isAutomaticPassive(r)&&r.raw.target===0?'Direct passive effects':'Target effects',k,kitFields(r,f=>kitPath(f,'t_buffs')).map(f=>abilityField(r,f)));

   kitPanel(parent,'Extension assignments',k,kitFields(r,f=>f.target==='SkillExc').map(f=>abilityField(r,f)));
   abilityTechnicalSettings(parent,k,r);
   kitPanel(parent,'English name and description',k,kitFields(r,f=>f.kind==='text'));
   kitLinks(parent,'Linked extensions and effects',linked.filter(x=>/^(Buff|SkillExc)/.test(x)),abilityEffectText);
   kitLinks(parent,'Used by in this unit’s kit',r.incoming);
   return;
 }
 if(kitSection==='Effects'){effectEditor(parent,k,r,{usageAbove});return;}
 if(kitSection==='Dream'||kitSection==='Equipment'){
   kitPanel(parent,'Existing linked abilities',k,kitFields(r,f=>f.kind==='reference'));
   kitStatus(parent,k,r);
   if(Array.isArray(r.raw.curve)){
     const grid=el('div');
     facetButtons(parent,r.raw.curve.map((x,i)=>[String(i),'Step '+x.count]),()=>{
       grid.replaceChildren();kitPanel(grid,'Amount at this step',k,kitFields(r,f=>kitPath(f,'curve',Number(kitFacet))));
     });parent.append(grid);
   }
   kitLinks(parent,'Linked records',linked);
 }
}
function findUnit(id){return data.units.find(u=>u.id===id);}
function equipmentRecordKey(id,table){
 return copies[id]&&sourceFor(id)?.table===table?id:table+':'+id;
}
async function hydrateOrdinaryArtifact(u,id){
 const meta=data.formationEquipment?.[id],key='Artifact:'+id;
 if(!u||!meta||meta.trust||!meta.eligible?.[u.id])throw Error('This item is not eligible for the selected TEST unit.');
 let record=data.records[key];
 if(!record){
   const response=await fetch(root+'/artifact-source?'+new URLSearchParams({id,unit:u.id,revision:data.revision}));
   if(!response.ok)throw Error('The native item source could not be loaded.');
   record=await response.json();
   if(record.table!=='Artifact'||record.id!==id||record.raw?.iname!==id||record.raw.trust===1||record.raw.type!==meta.type||record.name!==meta.name||
      !record.eligibleUnits?.includes(u.id)||conditionValueKey(Object.fromEntries(Object.entries(record.raw.status?.at(-1)||{}).filter(([,value])=>value!==0)))!==conditionValueKey(Object.fromEntries(Object.entries(meta.stats||{}).filter(([,value])=>value!==0)))||!Array.isArray(record.fields)||!Array.isArray(record.copySuffixBlocks))
     throw Error('The source item did not match this Launcher revision.');
   const groups=record.grantGroups,closure=record.grantRecords;
   if(!Array.isArray(groups)||!closure||typeof closure!=='object'||Array.isArray(closure))throw Error('Missing native equipment grant proof.');
   const observed=groups.map(g=>({id:g.grant,ordinal:g.ordinal+1,tiers:g.paths.map(p=>Number(p[0].slice(3)))}));
   const expected=(meta.grantTiers||[]).map(({id,ordinal,tiers})=>({id,ordinal,tiers}));
   const order=a=>a.sort((a,b)=>a.id.localeCompare(b.id)||a.ordinal-b.ordinal);
   if(conditionValueKey(order(observed))!==conditionValueKey(order(expected)))throw Error('Native item ranks do not match this Launcher revision.');
   for(const g of groups){
     if(g.condition!==((record.raw.passives_condition||[])[g.ordinal]||null)||!closure['Skill:'+g.grant]||
       !g.paths.every(p=>record.raw[p[0]]?.[p[1]]===g.grant&&p[1]===g.ordinal&&record.fields.some(f=>f.kind==='reference'&&f.target==='Skill'&&f.before===g.grant&&fieldsKey(f.path)===fieldsKey(p))))
       throw Error('Invalid source grant binding.');
   }
   for(const [address,related] of Object.entries(closure)){
     if(!related||address!==related.table+':'+related.id||!['Skill','SkillExc','Buff','BuffCustomCondition'].includes(related.table)||
        related.raw?.iname!==related.id||!Array.isArray(related.fields)||!Array.isArray(related.copySuffixBlocks)||
        data.records[address]&&conditionValueKey(data.records[address].raw)!==conditionValueKey(related.raw))
       throw Error('Native linked grant record does not match this Launcher revision.');
   }
   const added=[];
   for(const [address,related] of Object.entries(closure)){
     if(!data.records[address]){data.records[address]=related;added.push(related);}
     data.copySuffixBlocks[address]=related.copySuffixBlocks;
   }
   registerNativeAbilityControls([...added,record]);
   data.records[key]=record;
   data.copySuffixBlocks[key]=record.copySuffixBlocks;
 }
 if(!record.eligibleUnits?.includes(u.id))throw Error('The source item does not match this wearer.');
 let changed=false;
 for(const address of [key,...Object.keys(record.grantRecords||{})])if(!u.records.includes(address)){u.records.push(address);changed=true;}
 if(changed){forkGraphCache.delete(u.id);forkParentCache.delete(u.id);}
 return key;
}
async function hydrateSavedOrdinaryArtifacts(state){
 const wanted=new Map(),scan=s=>{for(const c of Object.values(s?.copies||{})){
   if(typeof c.source!=='string'||!c.source.startsWith('Artifact:'))continue;
   const id=c.source.slice(9),u=data.units.find(x=>x.id===c.unit),meta=data.formationEquipment?.[id];
   if(u&&meta&&!meta.trust)wanted.set(u.id+'|'+id,[u,id]);
 }};
 scan(state);for(const stack of [state?.history?.undo||[],state?.history?.redo||[]])for(const snapshot of stack)scan(snapshot);
 const list=[...wanted.values()];for(let i=0;i<list.length;i+=6)await Promise.all(list.slice(i,i+6).map(([u,id])=>hydrateOrdinaryArtifact(u,id)));
}
function equipmentOwnedRecords(u){
 return u.records.filter(k=>data.records[k]?.table==='Artifact').sort((a,b)=>Number(a!=='Artifact:'+u.tmr)-Number(b!=='Artifact:'+u.tmr)||data.records[a].name.localeCompare(data.records[b].name,'en'));
}
function equipmentCopyKey(k){
 return copies[k]?.source||k;
}
function equipmentEditButton(label,k,options){
 let b;
 b=button(label,()=>popupTestEditor(k,b,options));
 b.disabled=!sourceFor(k)?.fields.length||!forkGraph(unit).has(equipmentCopyKey(k));
 return b;
}

function restoreGearAbility(u,target){
 const c=copies[target],meta=c?.externalSkillFor;
 if(!meta?.artifact||!validGearAbilityCopy(u,c))return false;
 const v=variants[u.id],owned=v?.kit['Artifact:'+meta.artifact];
 if(!owned)return false;
 const fields=nativeGearGrant(u,meta.artifact,meta.grant,meta.ordinal)?.fields||[];
 for(const f of fields){
   const key=entryKey(u.id,owned,f.path);
   if(draft[key]?.after===target)delete draft[key];
   const edge=fieldsKey([owned,f.path]);
   if(v.linkPlan?.edges?.[edge]?.to===target)delete v.linkPlan.edges[edge];
 }
 for(const [key,edit] of Object.entries(draft))if(edit.unit===u.id&&edit.key===target)delete draft[key];
 delete copies[target];
 trimSelectiveFork(u);
 return true;
}
function showCopyGearAbility(u,artifact,origin,grant=null,ordinal=null){
 const target=nativeGearGrant(u,artifact,grant,ordinal),choices=gearAbilityTemplates(u,artifact,grant,ordinal);
 if(!target||!choices.length)return;
 const d=el('dialog',undefined,'test-edit-popup'),title=el('h2','Copy ability to TEST item');
 title.id='copy-gear-ability-title';d.setAttribute('aria-labelledby',title.id);
 const top=el('header',undefined,'test-edit-head');top.append(title,button('Cancel',()=>d.close()));
 const body=el('div',undefined,'test-edit-body'),search=el('input'),results=el('div'),fields=el('div',undefined,'kit-fields'),feedback=el('p','','test-edit-feedback');
 search.type='search';search.setAttribute('aria-label','Find native item abilities');search.placeholder='Ability, original item owner or ID';
 feedback.setAttribute('role','status');
 let chosen=null,cost=null,name=null,description=null;
 const save=button(target.ordinary?'Save copy to recorded ranks':'Save copy to all five ranks',()=>{
   if(!chosen||unit!==u||[cost,name,description].some(input=>input&&!input.checkValidity()))return;
   const prior=testTargetState();
   try{
     const owner=ensureTestTarget(u,'Artifact:'+artifact),v=variants[u.id];
     if(!owner||!v?.copyOnWrite)throw Error('This needs a private TEST item.');
     if(Object.values(copies).some(c=>c.unit===u.id&&c.externalSkillFor?.artifact===artifact&&(!target.ordinary||c.externalSkillFor.grant===target.grant&&c.externalSkillFor.ordinal===target.ordinal)))throw Error('Restore the current authored grant before assigning another.');
     const c={unit:u.id,source:'Skill:'+chosen.r.id,iname:effectCopyName('Skill:'+target.grant),externalSkillFor:{artifact,grant:target.grant,...(target.ordinary?{ordinal:target.ordinal}:{})}};
     if(!validGearAbilityCopy(u,c)||Object.keys(copies).length>=MAX_TEST_RECORDS)throw Error('Could not reserve the independent ability record.');
     const key='copy:'+(Math.max(0,...Object.keys(copies).map(x=>Number(x.slice(5))))+1);copies[key]=c;
     for(const [input,field] of [[cost,chosen.r.fields.find(f=>f.path[0]==='cost_mp')],[name,chosen.r.fields.find(f=>f.table==='SkillName')],[description,chosen.r.fields.find(f=>f.table==='SkillExpr')]]){
       if(!input||!field)continue;const value=field.kind==='text'?input.value:input.valueAsNumber;
       if(value!==field.before&&!stage(key,field.path,value,false))throw Error('The authored ability value could not be saved.');
     }
     for(const f of target.fields){
       if(!stage(owner,f.path,key,false))throw Error('The native item rank assignment could not be saved.');
       expectTestEdge(v,owner,f,key);
     }
     const graph=materializeFullFork(u),row=graph?.['Artifact:'+copies[owner].iname],skill=graph?.['Skill:'+c.iname];
     if(!row||!skill||!target.fields.every(f=>row[f.path[0]][f.path[1]+(!target.ordinary&&row.passives_condition?.length?1:0)]===c.iname)||!target.ordinary&&graph['Unit:'+copies[v.key].iname]?.trust!==row.iname)
       throw Error('The complete TEST item grant could not be verified.');
     pushTestUndo(prior);if(!persist()){undoStack.pop();throw Error('This draft changed elsewhere; reopen it.');}
     d.close();paint();status('Assigned the independent TEST ability at its recorded native ranks.');
   }catch(e){restoreTestTargetState(prior);feedback.textContent=e.message;}
 });
 save.className='primary';save.disabled=true;
 function choose(x){
   chosen=x;fields.replaceChildren();
   for(const [key,label] of [['cost_mp','TP cost'],['SkillName','English name'],['SkillExpr','English description']]){
     const f=x.r.fields.find(f=>f.path[0]===key||f.table===key);
     if(!f)continue;
     const input=el(key==='SkillExpr'?'textarea':'input'),wrap=el('label',label,'kit-field');
     input.setAttribute('aria-label',label);input.value=f.before;input.required=true;
     if(f.kind!=='text'){input.type='number';input.min=f.min;input.max=f.max;input.step=1;cost=input;}
     else{input.maxLength=12000;if(key==='SkillName')name=input;else description=input;}
     wrap.append(input);fields.append(wrap);
   }
   for(const b of results.querySelectorAll('button'))setPressed(b,b.dataset.gearAbilityTemplate===x.r.id);
   save.disabled=false;feedback.textContent='';
 }
 function draw(){
   results.replaceChildren();const q=search.value.trim();
   for(const x of choices.filter(x=>matchQuery(x.r.name+' '+x.r.id+' '+x.owner.name,q))){
     const b=button(x.r.name+' · '+x.owner.name,()=>choose(x));b.dataset.gearAbilityTemplate=x.r.id;
     setPressed(b,chosen===x);results.append(b);
   }
   if(!results.childElementCount)results.append(el('p','No matching native item abilities.','sub'));
 }
 search.oninput=draw;
 body.append(el('p',target.ordinary?'Copy this native grant to its own TEST Skill at recorded ranks only. Other grants and conditions stay intact.':'Choose a native item ability. Save creates its own TEST Skill and replaces the original grant at all five ranks.','sub'),search,results,fields,feedback);
 const footer=el('footer',undefined,'test-edit-footer');footer.append(save);d.append(top,body,footer);
 d.onclose=()=>{d.remove();if(origin?.isConnected)origin.focus({preventScroll:true});};document.body.append(d);draw();d.showModal();search.focus();
}

function workbenchEquipmentCard(parent,k,{dossier=false,original=false,relationships=true}={}){
 const gear=sourceFor(k);if(gear?.table!=='Artifact')return;
 const scope=unit,base=equipmentCopyKey(k),display=original?base:formRecord(base),card=el('article',undefined,'kit-panel workbench-gear-card');
 card.dataset.workbenchGear=gear.id;parent.append(card);
 const title=el('div',undefined,'head');title.append(el(dossier?'h3':'h2',recordPresentation(gear).name));
 const marks=el('div',undefined,'bar');
 if(scope.tmr===gear.id&&gear.raw.trust)marks.append(el('span','Trust Master Reward','tag'));
 if(copies[display])marks.append(el('span','TEST copy','tag'));
 title.append(marks);card.append(title);
 if(gear.raw.trust)card.append(el('p','This item is linked to the selected unit. That does not mean only this unit can equip it. Supported TMR ability edits can export as Offline tables; Orphen ZIP and item-stat changes are separate.','sub'));
 else {const identity=el('details',undefined,'sub'),appearance=gear.fields.find(f=>f.path[0]==='$artifactAsset');const asset=appearance?JSON.parse(original?appearance.before:sourceValue(display,appearance.path)[1]).asset:gear.raw.asset;identity.append(el('summary','Native item identity'),el('p',workbenchGearTypes[gear.raw.type]+' / '+gear.id),el('p','Asset: '+asset));card.append(identity);}
 const buttons=el('div',undefined,'bar');
  buttons.append(equipmentEditButton('Edit equipment in TEST',display));
  const grant=nativeGearGrant(scope,gear.id),assigned=Object.entries(copies).find(([,c])=>c.unit===scope.id&&c.externalSkillFor?.artifact===gear.id);
  if(grant&&assigned){
    buttons.append(button('Restore original grant',()=>{
      const prior=testTargetState();if(!restoreGearAbility(scope,assigned[0]))return;
      pushTestUndo(prior);persist();paint();
    }));
  }else if(grant&&gearAbilityTemplates(scope,gear.id).length){
    const add=button('Copy ability to TEST item',()=>showCopyGearAbility(scope,gear.id,add));buttons.append(add);
  }
card.append(buttons);
 if(dossier){
   const navigation=el('details',undefined,'sub');
   navigation.append(el('summary','Equipment navigation'),
     button('Open Equipment workspace',()=>setKitSection('Equipment',base)),
     el('p','Browse eligible gear in the Equipment tab. Edit the item here without leaving this card.','sub'));
   card.append(navigation);
 }
 const main=el('div',undefined,'gear-workbench-grid'),stats=el('section'),actions=el('section');
 main.append(stats,actions);card.append(main);
 stats.append(el('h4','Equipment stats'));
 const tiers=gear.raw.status||[],tierButtons=[],tabs=el('div',undefined,'bar'),values=el('dl',undefined,'unit-dossier-stat-grid');
 tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Equipment stat tier');
 values.setAttribute('aria-live','polite');
 const empty=el('p','No verified stats for this tier.','sub');
 const showTier=tier=>{
   values.replaceChildren();
   for(const [id,value] of Object.entries(tiers[tier]||{}).filter(([,v])=>Number.isFinite(v))){
     const row=el('div'),[before,after]=original?[value,value]:sourceValue(display,['status',tier,id]);
     if(!before&&!after)continue;
     row.append(el('dt',sourceStatName(id)),el('dd',sourceNumber(after)));
     if(before!==after){row.classList.add('assignment-changed');row.title='Launcher source: '+before;}
     values.append(row);
   }
   tierButtons.forEach((control,i)=>setPressed(control,i===tier));empty.hidden=!!values.childElementCount;
   values.hidden=!values.childElementCount;
 };
 for(const [i] of tiers.entries()){
   const label=i===tiers.length-1?'Max stats':i===0?'Base stats':'Tier '+(i+1);
   const control=button(label,()=>showTier(i));tierButtons.push(control);tabs.append(control);
 }
 if(tiers.length>1){
   const fingerprint=(tier,i)=>conditionValueKey(Object.fromEntries(Object.keys(tier).map(key=>
     [key,original?tier[key]:sourceValue(display,['status',i,key])[1]])));
   const distinct=new Set(tiers.map(fingerprint)).size;
   if(distinct===1){
     const details=el('details');details.append(el('summary','Base and max stats match'),tabs);stats.append(details);
   }else stats.append(tabs);
 }
 stats.append(values,empty);showTier(tiers.length-1);
 actions.append(el('h4','Granted abilities and effects'));
 const triggerField=gear.fields.find(f=>f.path[0]===gearTriggerPath);
 const trigger=triggerField&&!original&&workbenchGearTriggerConfig(kitVal(display,triggerField));
 if(trigger&&!trigger.none){
   const report=el('section',undefined,'gear-workbench-ability');report.dataset.ownedGearTrigger='';
   report.append(el('h5','After non-damaging action: Accuracy'),el('p',workbenchGearTriggerText(trigger)),el('p',scope.name+' (TEST) only','sub'));
   actions.append(report);
 }
 if(relationships)actions.append(workbenchRecordRelationships('Artifact:'+gear.id,{direction:'outgoing'}));
 const groups=new Map(),ordinary=gear.raw.trust!==1;
 const flds=gear.fields.filter(f=>f.kind==='reference'&&f.target==='Skill'&&/^skl[1-6]$/.test(f.path[0]));
 for(const f of flds){
   const id=original?f.before:kitVal(display,f),to=equipmentRecordKey(id,'Skill');
   if(!validScope(scope,to))continue;
   const signature=ordinary?JSON.stringify([to,f.before,f.path[1]]):to;
   if(!groups.has(signature))groups.set(signature,{to,grant:f.before,ordinal:f.path[1],ranks:new Set()});
   groups.get(signature).ranks.add(Number(f.path[0].slice(3)));
 }
 if(!groups.size)actions.append(el('p','No verified granted ability in the scoped Launcher record.','sub'));
 for(const {to,ranks,grant,ordinal} of groups.values()){
   const rec=sourceFor(to),id=equipmentCopyKey(to),row=el('section',undefined,'gear-workbench-ability');
   if(!rec)continue;
   row.dataset.gearAbility=rec.id;
   if(ordinary){row.dataset.nativeGrant=grant;row.dataset.nativeOrdinal=String(ordinal);}
   const viewKey=original?id:ordinary?to:copies[to]?to:formRecord(id),p=recordPresentation(rec);
   const material=!original&&copies[viewKey]?materializeFullFork(scope):null;
   const shown=effectiveSkillPresentation(scope,original?null:viewKey,rec,material?.['Skill:'+copies[viewKey]?.iname]||rec.raw,material);
   const heading=el('div',undefined,'head');heading.append(el('strong',shown.name||p.name),el('small',!ordinary&&ranks.size===5?'All recorded ranks':'Recorded ranks '+[...ranks].sort((a,b)=>a-b).join(', '),'sub'));row.append(heading);
   if(shown.wording)row.append(el('p',shown.wording,'record-description'));
   if(!ordinary||copies[viewKey]?.externalSkillFor?.artifact===gear.id)row.append(abilityCardActions(viewKey,{equipment:true}));
   if(ordinary&&!original){
     const owned=copies[viewKey]?.externalSkillFor?.artifact===gear.id;
     if(owned)row.append(button('Restore original grant',()=>{const prior=testTargetState();if(restoreGearAbility(scope,viewKey)){pushTestUndo(prior);persist();paint();}}));
     else if(gearAbilityTemplates(scope,gear.id,grant,ordinal).length){
       const control=button('Copy ability to TEST item',()=>showCopyGearAbility(scope,gear.id,control,grant,ordinal));row.append(control);
     }else row.append(el('small','No verified editable grant template for this source.','sub'));
     const group=nativeGearGrant(scope,gear.id,grant,ordinal);
     if(group?.condition)row.append(el('small','Native conditional grant; its original eligibility is preserved.','sub'));
   }
   if(!original&&copies[viewKey]){
     const preview=testDossierChanges({id:rec.id,key:id,r:rec},materializeFullFork(scope),new Map(),{settingsOnly:true});
     if(preview)row.append(preview);
   }
   const linked=el('ul',undefined,'gear-workbench-effects'),live=new Map();
   for(const f of rec.fields.filter(f=>f.kind==='reference'&&['s_buffs','t_buffs'].includes(f.path[0]))){
     const key=equipmentRecordKey(original?f.before:kitVal(viewKey,f),'Buff');
     if(!validScope(scope,key)&&!(copies[viewKey]?.externalSkillFor?.artifact&&data.records[key]?.table==='Buff'))continue;
      const label=f.path[0]==='s_buffs'?'Self effect':'Target effect';
     live.set(label+'|'+key,{key,label});
   }
   for(const att of (original?[]:scanAttachments(scope,viewKey).good.filter(e=>e.lane!=='replace'))){
     const label=att.lane==='s_buffs'?'Self effect':'Target effect';
     live.set(label+'|'+att.to,{key:att.to,label,added:true});
   }
   if(!original&&(copies[viewKey]?.effectOrder||copies[viewKey]?.mixedEffectOrder)){
     const material=materializeFullFork(scope),skill=material?.['Skill:'+copies[viewKey].iname];
     live.clear();
     if(!skill)linked.append(el('li','TEST effect links could not be resolved.'));
     for(const [lane,title] of Object.entries(effectSides))for(const buff of skill?.[lane]||[]){
       const key=Object.keys(copies).find(k=>copies[k].unit===scope.id&&copies[k].iname===buff&&sourceFor(k)?.table==='Buff')||'Buff:'+buff;
       live.set(lane+'|'+live.size,{key,label:title+' effect',value:nativeBuffLabel(buff,material)});
     }
   }
   for(const {key,label,added,value} of live.values()){
     const raw=sourceFor(key),text=value?{name:value}:abilityEffectText(key),line=el('li');
     line.dataset.gearEffect=raw.id;
     line.append(el('span',added?'TEST addition · '+label:label,'tag'),el('strong',text.name));
     if(text.description)line.append(el('small',displayEnglish(text.description),'sub'));
     if(validScope(scope,key)&&forkGraph(scope).has(copies[key]?.source||key))line.append(equipmentEditButton('Edit linked effect in TEST',key));linked.append(line);
   }
   if(linked.childElementCount)row.append(linked);
   const report=el('details');report.append(el('summary','Launcher effects and targeting'));
   const reportBody=el('div',undefined,'unit-dossier-ability-body'),copy=el('div',undefined,'dossier-ability-copy');
   reportBody.append(copy);report.append(reportBody);
   if(!copies[viewKey]?.externalSkillFor?.artifact){mountDossierAbilityDetail(report,reportBody,copy,rec);row.append(report);}
   actions.append(row);
 }
}
const workbenchGearSlots={gear1:'Equipment 1',gear2:'Equipment 2',tmr:'TMR'};
const workbenchGearTypes={0:'Weapon',1:'Armor',2:'Accessory'};
function formationGearName(id){
 return data.formationEquipment?.[id]?.name??data.records['Artifact:'+id]?.name??'Unavailable item';
}
function formationGearEligible(id,gear,field){
 if(typeof gear!=='string'||!Object.hasOwn(workbenchGearSlots,field)||!Object.hasOwn(data.formationEquipment||{},gear))return false;
 const item=data.formationEquipment[gear];
 return Boolean(item?.eligible?.[id])&&item.trust===(field==='tmr');
}
function validFormationEquipment(id,input){
 const out={};
 for(const field of ['gear1','gear2']){
   const v=input?.[field];
   if(formationGearEligible(id,v,field)&&!Object.values(out).includes(v))out[field]=v;
 }
 return out;
}
function formationGearContextReady(u){
 const source=data.records['Unit:'+u.id],target=variants[u.id]?.key;
 if(!source||!target)return false;
 return source.fields.filter(f=>f.kind==='reference'&&f.target==='Job'&&
   (f.path[0]==='jobsets'&&f.path[1]===0||f.path[0]==='ccsets'&&f.path[2]==='m')).every(f=>{
   const current=forkValue(u,target,f);
   return current===f.before||copies[current]?.source==='Job:'+f.before;
 });
}
function workbenchGearAttributeSheet(id,r){
 const panel=el('div',undefined,'gear-attribute-sheet');
 const heading=el('h4','Recorded max-tier stats');
 const vals=Object.entries(r.stats||{}).filter(([,value])=>Number.isFinite(value));
 panel.append(heading);
 if(vals.length){
   const grid=el('div',undefined,'kit-fields');
   grid.setAttribute('role','list');grid.setAttribute('aria-label','Recorded max-tier stats');
   for(const [stat,value] of vals){
     const cell=el('div',undefined,'kit-field');cell.setAttribute('role','listitem');cell.dataset.gearStat=stat;
     cell.append(el('strong',sourceStatName(stat)),el('span',sourceNumber(value)));grid.append(cell);
   }
   panel.append(grid);
 }else panel.append(el('p','No nonzero values are recorded in this snapshot.','sub'));
 panel.append(el('small','Native item values, not a unit’s equipped totals. Omitted values aren’t displayed as zero.','sub'));

 const eligible=data.units.filter(v=>r.eligible?.[v.id]);
 const eligibility=el('div',undefined,'gear-attribute-eligible');
 eligibility.append(el('h4','Eligible Workbench units ('+eligible.length+' of '+data.units.length+')'));
 const list=el('ul');list.setAttribute('aria-label','Eligible Workbench units');
 for(const v of eligible){
   const li=el('li',undefined,'sub');li.dataset.gearEligibleUnit=v.id;
   li.append(el('strong',v.name),document.createTextNode(' · '+r.eligible[v.id].join(' · ')));list.append(li);
 }
 eligibility.append(list,el('small','Equip eligibility only. A restricted bestowed effect may apply to fewer units.','sub'));
 panel.append(eligibility);

 const location=el('div',undefined,'gear-attribute-assignment');
 location.append(el('h4','Assigned in this TEST Formation'));
 const assigned=[];
 for(const [index,slot] of formation.entries()){
   if(!slot?.test)continue;
   for(const [field,label] of Object.entries(workbenchGearSlots)){
     if((field==='tmr'?slot.tmr:slot.gear?.[field])===id)
       assigned.push('Slot '+(index+1)+' · '+(findUnit(slot.id)?.name||'TEST unit')+' · '+label);
   }
 }
 if(assigned.length){const used=el('ul');for(const text of assigned)used.append(el('li',text,'sub'));location.append(used);}
 else location.append(el('p','Not assigned in this browser draft.','sub'));
 panel.append(location);
 const technical=el('details',undefined,'gear-attribute-source');
 technical.append(el('summary','Record source'),el('p','Tactician’s Studio · Artifact · '+id,'sub'));
 panel.append(technical);
 if(r.grantTiers?.length){
   const ranks=el('details',undefined,'gear-grant-ranks');
   ranks.append(el('summary','Native granted abilities by rank'));
   const grants=el('ul');
   for(const grant of r.grantTiers){
     const row=el('li');row.dataset.gearRankGrant=grant.id;
     row.append(el('strong',grant.name||'English name not recorded'),el('small','Recorded ranks '+grant.tiers.join(', ')+' · grant '+grant.ordinal,'sub'));
     const source=el('details');
     source.append(el('summary','Exact grant record'),el('code','Skill:'+grant.id));
     row.append(source);grants.append(row);
   }
   ranks.append(el('p','Native item links, not a claim that any equipped unit receives each grant.','sub'),grants);
   panel.append(ranks);
 }
 return panel;
}
// Reference applicability uses the original native unit and job records, not equip allowlists.
function workbenchGearGrantApplicability(u,grant){
 const condition=grant.elementCondition||grant.mainJobCondition||grant.unitCondition;
 if(!grant.restriction)return ['unrestricted','No bestowed restriction'];
 if(!condition||!Array.isArray(condition.allowed)||!condition.allowed.length)return ['unknown','Applicability to '+u.name+' not verified ('+grant.restriction+')'];
 const original=data.records['Unit:'+u.id]?.raw;
 const result=(scope,match)=>[match?'applies':'nonmatch',scope+' | '+(match?'Applies to ':'Does not apply to ')+u.name];
 if(grant.unitCondition){
   if(!original||original.iname!==u.id)return ['unknown','Named units only | Unit identity not verified'];
   return result('Named units only',condition.allowed.includes(original.iname));
 }
 if(grant.mainJobCondition){
   const base=original?.jobsets?.[0],alternate=(original?.ccsets||[]).map(q=>q.m).filter(Boolean);
   const ids=[base,...alternate];
   if(!base||ids.some(id=>typeof id!=='string'||!data.records['Job:'+id]?.raw))return ['unknown','Main jobs only | Unit main job not verified'];
   // Exact original/EX IDs only; do not grant a limited effect via an equip class or subjob.
   const matches=ids.map(id=>condition.allowed.includes(id));
   if(matches.some(Boolean)&&!matches.every(Boolean))return ['unknown','Main jobs only | Original and EX job match differs; activation not verified'];
   return result('Main jobs only',matches.every(Boolean));
 }
 const elems=original?.elem;
 const elements=['','Fire','Ice','Wind','Earth','Lightning','Water','Light','Dark'];
 const scope=condition.allowed.map(e=>elements[e]).join(' / ')+' only';
 if(!Array.isArray(elems)||elems.length!==1||!elements[elems[0]])return ['unknown',scope+' | Unit element not verified'];
 return result(scope,condition.allowed.includes(elems[0]));
}
function workbenchGearPicker(u,slotIndex=null){
 const initial=slotIndex===null?null:formation[slotIndex];
 if(initial&&(initial.id!==u.id||!initial.test||!formationGearContextReady(u)))return;
 const modal=el('dialog',undefined,'test-edit-popup formation-gear-picker'),header=el('header',undefined,'test-edit-head'),body=el('div',undefined,'test-edit-body');
 const title=el('h2',u.name+' · eligible equipment');title.id='formation-gear-picker-title';
 modal.setAttribute('aria-labelledby',title.id);
 const launching=document.activeElement,close=button('Close',()=>modal.close());
 header.append(title,close);
 const lanes=el('div',undefined,'bar');lanes.setAttribute('aria-label','Equipment slots');
 const controls=el('div',undefined,'bar');
 const query=el('input');query.type='search';query.placeholder='Find an item by name';query.setAttribute('aria-label','Search eligible equipment');
 const count=el('p',undefined,'sub');count.setAttribute('role','status');
 const current=el('p',undefined,'sub'),results=el('div',undefined,'formation-gear-results'),paging=el('div',undefined,'bar');
 const types=el('div',undefined,'bar');types.setAttribute('aria-label','Equipment category');
 const scopes=new Map();
 const gearNames=new Map();
 for(const [id,r] of Object.entries(data.formationEquipment||{}))if(r.eligible?.[u.id]){
   scopes.set(id,r);
   const key=normalize(r.name);gearNames.set(key,(gearNames.get(key)||0)+1);
 }
 let field='gear1',kind='all',page=0;
 const feedback=el('p',undefined,'sub');feedback.setAttribute('role','status');
 const itemIn=(slot,field)=>field==='tmr'?slot?.tmr:slot?.gear?.[field];
 const set=id=>{
   const slot=formation[slotIndex];
   if(slotIndex===null||!slot||slot!==initial||!slot.test||slot.id!==u.id||!formationGearContextReady(u)){feedback.textContent='The TEST slot changed; reopen its equipment picker.';return;}
   if(id&&!formationGearEligible(u.id,id,field)){feedback.textContent='This item does not match the slot or native eligibility.';return;}
   if(id&&Object.keys(workbenchGearSlots).some(f=>f!==field&&itemIn(slot,f)===id)){feedback.textContent='This item is already selected in another slot for this unit.';return;}
   if(itemIn(slot,field)===id)return;
   rememberUndo();
   if(field==='tmr')slot.tmr=id;
   else{
     const gear={...slot.gear};if(id)gear[field]=id;else delete gear[field];
     if(Object.keys(gear).length)slot.gear=gear;else delete slot.gear;
   }
   persist();updateUndo();
   feedback.textContent=id?formationGearName(id)+' equipped in this browser draft.':'Slot cleared in this browser draft.';
   draw();
 };
 const clear=button('Clear this slot',()=>set(null));clear.hidden=slotIndex===null;
 controls.append(query,clear);
 for(const [key,label] of Object.entries(workbenchGearSlots)){
   if(slotIndex===null&&key==='gear2')continue;
   const b=button(key==='gear1'&&slotIndex===null?'Ordinary equipment':label,()=>{field=key;kind='all';page=0;feedback.textContent='';draw(true);});
   b.dataset.formationGearLane=key;lanes.append(b);
 }
 for(const [key,label] of [['all','All categories'],...Object.entries(workbenchGearTypes)]){
   const b=button(label,()=>{kind=key;page=0;draw();});b.dataset.gearCategory=key;types.append(b);
 }
 function draw(focus=false){
   for(const b of lanes.children)setPressed(b,b.dataset.formationGearLane===field);
   for(const b of types.children)setPressed(b,b.dataset.gearCategory===kind);
   const slot=slotIndex===null?null:formation[slotIndex],equipped=itemIn(slot,field);
   current.textContent=slotIndex===null?'Select an eligible item to edit in TEST.':'Currently selected: '+(equipped?formationGearName(equipped):'None');
   clear.disabled=!equipped;
   const matches=[...scopes].filter(([id,r])=>r.trust===(field==='tmr')&&(kind==='all'||String(r.type)===kind)&&matchQuery([r.name,id,workbenchGearTypes[r.type]].join(' '),query.value));
   const q=normalize(query.value);
   matches.sort(([a,x],[b,y])=>Number(normalize(y.name)===q)-Number(normalize(x.name)===q)||x.name.localeCompare(y.name,'en',{numeric:true})||a.localeCompare(b));
   const size=12,pages=Math.max(1,Math.ceil(matches.length/size));
   page=Math.min(page,pages-1);
   results.replaceChildren();paging.replaceChildren();
   count.textContent=matches.length?matches.length+' eligible '+(matches.length===1?'item':'items'):'No verified eligible items match.';
   for(const [id,r] of matches.slice(page*size,(page+1)*size)){
     const item=el('article',undefined,'formation-gear-option');item.dataset.formationGear=id;
     const row=el('div');row.append(el('strong',r.name),el('small',(r.trust?'TMR · ':'')+workbenchGearTypes[r.type]+' · '+r.eligible[u.id].join(' · '),'sub'));
     if(gearNames.get(normalize(r.name))>1){
       const identity=el('small','Exact Launcher ID: '+id,'sub');
       identity.dataset.gearIdentity=id;row.append(identity);
     }
     const vals=Object.entries(r.stats||{}).filter(([,v])=>v!==0).slice(0,5).map(([id,v])=>sourceStatName(id)+' '+sourceNumber(v));
     if(vals.length)row.append(el('small','Recorded stats: '+vals.join(' · '),'sub'));
     if(r.limited)row.append(el('small','Restricted bestowed effects are separate from equip eligibility.','sub'));
     const detail=el('details',undefined,'formation-gear-attributes');
     detail.append(el('summary','Item attributes'));
     detail.append(workbenchGearAttributeSheet(id,r));
     if(r.grants?.length){
       const list=el('ul');
       for(const grant of r.grants){
         const li=el('li');li.append(el('strong',grant.name));
         const [grantState,grantLabel]=workbenchGearGrantApplicability(u,grant);
         li.dataset.gearGrantState=grantState;
         li.append(el('small',(grant.restriction?'Restricted bestowed effect: ':'')+grantLabel,'sub'));
         const condition=grant.elementCondition||grant.mainJobCondition||grant.unitCondition;
         if(condition){
           const provenance=el('details');
           provenance.append(el('summary','Condition source'),el('p','ArtifactPassivesCondition: '+condition.id,'sub'));
           if(!grant.elementCondition)provenance.append(el('p','Exact native allowlist: '+condition.allowed.join(', '),'sub'));
           li.append(provenance);
         }
         if(grant.description)li.append(el('p',displayEnglish(grant.description),'sub'));
         list.append(li);
       }
       detail.append(list);
     }else detail.append(el('p','No verified English ability description in this scope.','sub'));
     row.append(detail);item.append(row);
     if(slotIndex===null&&!r.trust){
       const edit=button('Edit equipment in TEST',async()=>{
         edit.disabled=true;
         try{const key=await hydrateOrdinaryArtifact(u,id);modal.close();setKitSection('Equipment',key);document.querySelector('[data-workbench-gear="'+id+'"] button')?.click();}
         catch(e){feedback.textContent=e.message;edit.disabled=false;}
       });item.append(edit);
     }
     if(slotIndex!==null){
       const taken=Object.keys(workbenchGearSlots).some(f=>f!==field&&itemIn(slot,f)===id);
       const equip=button(equipped===id?'Equipped':taken?'In another slot':'Equip to TEST',()=>set(id));
       equip.disabled=equipped===id||taken;item.append(equip);
     }
     results.append(item);
   }
   if(pages>1){
     const p=button('Previous page',()=>{page--;draw();results.firstElementChild?.setAttribute('tabindex','-1');results.firstElementChild?.focus();});p.disabled=page===0;
     const n=button('Next page',()=>{page++;draw();results.firstElementChild?.setAttribute('tabindex','-1');results.firstElementChild?.focus();});n.disabled=page===pages-1;
     paging.append(p,el('span',(page+1)+' / '+pages,'sub'),n);
   }
   if(focus)query.focus();
 }
 query.oninput=()=>{page=0;draw();};
 body.append(el('p','Verified equipment only. This does not check account inventory or apply any gear to the game.','sub'),lanes,types,controls,current,count,feedback,results,paging);
 modal.append(header,body);document.body.append(modal);modal.addEventListener('close',()=>{
   modal.remove();
   if(launching?.isConnected)launching.focus({preventScroll:true});
   else if(slotIndex!==null)document.querySelector('[data-formation-gear-opener="'+slotIndex+'"]')?.focus({preventScroll:true});
 });
 draw();modal.showModal();query.focus();
}
function directEquipmentSheet(root){
 const keys=equipmentOwnedRecords(unit),nav=el('nav',undefined,'bar gear-workbench-list');
 nav.setAttribute('aria-label','Scoped equipment records');root.append(nav);
 nav.append(button('Browse eligible gear',()=>workbenchGearPicker(unit)));
 const initial=equipmentCopyKey(kitPick),active=keys.includes(initial)?initial:keys[0];
 if(!active){root.append(el('p','No verified unit-linked equipment found.','note'));return;}
 for(const k of keys){
   const r=sourceFor(k),duplicate=keys.filter(x=>sourceFor(x)?.name===r.name).length>1,b=button(r.name,()=>setKitSection('Equipment',k));b.dataset.workbenchGearKey=r.id;if(duplicate)b.append(el('small',' '+r.id,'sub'));setPressed(b,k===active);nav.append(b);
 }
 const body=el('div');body.id='kitDetail';root.append(body);
 workbenchEquipmentCard(body,active);
}
const editableLoadout=u=>u.tmr&&validScope(u,'Artifact:'+u.tmr)?u.tmr:null;
function makeVariant(){
 const id=unit.id;
 if(!variants[id]){
   const snapshot=testTargetState(),result=createSelectiveFork(unit);
   if(!result.ok){status(result.error,true);return;}
   pushTestUndo(snapshot);
   const i=formation.findIndex(s=>s?.id===id);
   if(i>=0)formation[i].test=true;
   else {
    const empty=formation.findIndex(s=>!s);
    if(empty>=0){activeSlot=empty;formation[empty]={id,test:true,tmr:null};}
   }
   persist();status(unit.name+' (TEST), Lv. 140, created as a draft. Original unchanged.');paint();
 }
}
function stageTifaLinkedRange(v){
 if(unit.id!=='UN_FF7_P_TIFA'||!v||!copies[v.key]||!data.copySuffixBlocks)return false;
 const normal='SK_FF7_TIFA_M_2',up=normal+'_B',buff='SK_FF7_TIFA_S_2';
 const enhancement='SK_FF7_EC_TIFA_C_02',enhanced=enhancement+'B',board='UnitAbilityBoard:'+unit.id;
 const match=(k,test)=>sourceFor(k)?.fields.filter(test)||[];
 const skill=id=>'Skill:'+id;
 const plan=[];
 const add=(source,fields,target)=>{
   if(fields.length!==1||!validScope(unit,target))throw Error('A required Tifa link does not match the Launcher source.');
   plan.push({source,field:fields[0],target});
 };
 const saved=JSON.stringify({draft,copies,variants,formation});
 try{
   for(const id of [normal,buff,enhancement])add(board,match(board,f=>f.target==='Skill'&&f.path[0]==='panels'&&f.path[2]==='value'&&f.before===id),skill(id));
   function replacement(owner,base,after){
     const k=skill(owner),r=sourceFor(k);
     const idx=(r?.raw.replace||[]).map((row,i)=>({row,i})).filter(({row})=>row.skill_base===base&&row.skill_after===after);
     if(idx.length!==1)throw Error('A required Tifa replacement pair could not be verified.');
     for(const [key,id] of [['skill_base',base],['skill_after',after]])add(k,match(k,f=>f.target==='Skill'&&kitPath(f,'replace',idx[0].i,key)&&f.before===id),skill(id));
   }
   replacement(enhancement,buff,enhanced);
   replacement(buff,normal,up);
   replacement(enhanced,normal,up);
   if(data.pilot.length!==2||!data.pilot.every(p=>[skill(normal),skill(up)].includes(p.record)&&p.path.length===1&&p.path[0]==='range_l'&&p.before===1&&p.after===2))throw Error('The expected range edits do not match the source.');
   const unitCopy=copies[v.key];
   const suffixes=data.copySuffixBlocks;
   if(!unitCopy.iname)unitCopy.iname=effectCopyName('Unit:'+unit.id);
   if(!unitCopy.iname||suffixes[board]?.includes(unitCopy.iname)||data.records['UnitAbilityBoard:'+unitCopy.iname])throw Error('The TEST unit and board cannot share an available ID.');
   for(const source of new Set(plan.flatMap(e=>[e.source,e.target]))){
     let key=v.kit[source];
     if(!key)key=cloneDraft(source,false,false);
     if(!key||copies[key]?.source!==source||copies[key]?.unit!==unit.id)throw Error('A TEST copy could not be allocated.');
     if(source===board){
       if(copies[key].iname&&copies[key].iname!==unitCopy.iname)throw Error('The existing TEST board is bound to another ID.');
       if(Object.entries(copies).some(([k,c])=>k!==key&&c.iname===unitCopy.iname&&c.source.startsWith('UnitAbilityBoard:')))throw Error('That TEST board ID is already allocated.');
       copies[key].iname=unitCopy.iname;
     }else if(!copies[key].iname){
       const iname=effectCopyName(source);if(!iname)throw Error('A TEST skill ID could not be allocated.');
       copies[key].iname=iname;
     }
     v.kit[source]=key;expectTestBinding(v,source,key);
   }
   for(const {source,field,target} of plan){
     const owner=v.kit[source],value=v.kit[target],previous=kitVal(owner,field);
     if(previous!==field.before&&previous!==value)throw Error('An existing Tifa link edit conflicts with this pilot. Nothing was overwritten.');
     if(!stage(owner,field.path,value,false))throw Error('A TEST link did not pass validation.');
     expectTestEdge(v,owner,field,value);
   }
   for(const p of data.pilot){
     const k=v.kit[p.record],f=sourceFor(k).fields.find(x=>fieldsKey(x.path)===fieldsKey(p.path));
     if(!f||f.before!==p.before||![p.before,p.after].includes(kitVal(k,f)))throw Error('An existing range edit conflicts with this pilot. Nothing was overwritten.');
     if(!stage(k,p.path,p.after,false))throw Error('A Tifa range edit did not pass validation.');
   }
   if(saved!==JSON.stringify({draft,copies,variants,formation})){
     pushTestUndo(saved);
     persist();
   }
   status('Both TEST Omnistrike variants: range 1 → 2. TEST board and self-buff swaps linked. Starting AP unchanged.');paint();return true;
 }catch(e){
   ({draft,copies,variants,formation}=JSON.parse(saved));status(e.message||'No Tifa draft changes were staged.',true);return false;
 }
}

function formRecord(src){
 const v=variants[unit.id];return v?.kit[src]||(src==='Unit:'+unit.id?v?.key:src)||src;
}
function formationPortrait(u){
 if(!u?.portrait)return null;
 const art=el('img');art.className='form-art';art.alt='';art.src=u.portrait;art.onerror=()=>{art.hidden=true};return art;
}
const formationHealingScenarios=new Map();
function workbenchHealingInput(u,entry,material=null,useTest=false){
 if(typeof workshopHealingAction!=='function')return null;
 const source=entry.r,variant=variants[u.id],copy=useTest&&copies[entry.assignedCopy||variant?.kit[entry.key]];
 if(useTest&&!material||copy&&!material?.['Skill:'+copy.iname])return null;
 const skill=copy?material['Skill:'+copy.iname]:source.raw;
 const effectIds={self:skill.s_buffs||[],target:skill.t_buffs||[]},effects=Object.create(null);
 for(const id of [...effectIds.self,...effectIds.target]){
   const rec=sourceFor('Buff:'+id),raw=useTest&&material?.['Buff:'+id]||rec?.raw||healingWindNativeBuff(id);
   if(!raw||raw.conds?.length||data.records['BuffCustomCondition:'+id]||
      useTest&&material?.['BuffCustomCondition:'+id])return null;
   effects[id]={data:raw};
 }
 const estimate=workshopHealingAction({id:skill.iname,description:exactRecordText(source,'Expr'),effectIds},skill,effects);
 return estimate?{estimate,skill:skill.iname}:null;
}
function renderWorkbenchHealingComparison(host,u,entry,material,{showTest=true,open=false}={}){
 const before=workbenchHealingInput(u,entry);
 const after=showTest?workbenchHealingInput(u,entry,material,true):null;
 if(!before?.estimate||before.estimate.unsupported||!['mag','maxhp'].includes(before.estimate.kind))return false;
 const report=el('details',undefined,'team-report stats-report-extra workbench-healing-report');report.open=open;
 report.dataset.formationHealing=entry.id;
 const title=el('summary',entry.r.name+' — Healing comparison');
 const params=formationHealingScenarios.get(u.id)||{mag:'',casterFaith:'97',targetFaith:'50',healingPower:'0',maxHp:'',currentHp:''};
 formationHealingScenarios.set(u.id,params);
 const inputs=el('div',undefined,'kit-fields'),out=el('div'),source=el('p','','sub');
 const withTest=showTest&&Boolean(after?.estimate&&!after.estimate.unsupported&&after.estimate.kind===before.estimate.kind);
 source.textContent='Original source: '+before.estimate.sourceId+'; '+before.estimate.value+
   (before.estimate.kind==='mag'?'% MAG modifier':'% Max HP')+
   (withTest?'. TEST source: '+after.estimate.sourceId+'; '+after.estimate.value+
     (after.estimate.kind==='mag'?'% MAG modifier':'% Max HP')+'.':'.');
 const fields=[['mag','Caster MAG',0,null,'2436'],['casterFaith','Caster Faith',0,100,'97'],
   ['targetFaith','Recipient Faith',0,100,'50'],['healingPower','Healing Power',-100,null,'0'],
   ['maxHp','Recipient Max HP',1,null,'Optional for MAG heals'],['currentHp','Recipient current HP',1,null,'Optional HP cap']];
 const inputIds=new Map();
 function redraw(){
   const opt=Object.fromEntries([...inputIds].map(([key,input])=>[key,input.value===''?undefined:input.valueAsNumber]));
   out.replaceChildren();
   const seed=forecastWorkshopHealing(before.estimate,opt),test=withTest?forecastWorkshopHealing(after.estimate,opt):null;
   if(seed.error){out.append(el('p',seed.error,'sub'));return;}
   if(test?.error){out.append(el('p',test.error,'sub'));return;}
   const vals=x=>x.toLocaleString('en-US');
   const table=el('table',undefined,'stat-source-table'),heading=el('thead'),body=el('tbody'),tr=el('tr');
   const col=['Healing result','Original',...(test?['TEST','Change']:[])];
   for(const name of col){const th=el('th',name);th.scope='col';tr.append(th);}heading.append(tr);
   function result(label,start,end,key){
     const row=el('tr'),name=el('th',label);name.scope='row';row.append(name,el('td',vals(start)));
     if(test){
       const delta=end-start,change=(delta>0?'+':'')+vals(delta);
       row.append(el('td',vals(end)),el('td',change));
       row.dataset.healOriginal=String(start);row.dataset.healTest=String(end);row.dataset.healDelta=String(delta);
     }
     row.dataset.healResult=key;body.append(row);
   }
   result('Potential HP',seed.potential,test?.potential,'potential');
   if(seed.capped)result('Actual HP restored',seed.restored,test?.restored,'restored');
   table.append(heading,body);out.append(table);
 }
 for(const [key,label,min,max,placeholder] of fields){
   if(before.estimate.kind==='maxhp'&&['mag','casterFaith','targetFaith'].includes(key))continue;
   const wrap=el('label',label,'kit-field'),input=el('input');input.type='number';input.step=1;input.min=min;
   if(max!==null)input.max=max;
   input.placeholder=placeholder;input.value=params[key];input.dataset.healInput=key;
   input.addEventListener('input',()=>{params[key]=input.value;redraw();});
   wrap.append(input);inputs.append(wrap);inputIds.set(key,input);
 }
 report.append(title,el('p','Uses the Workshop calculator with the same inputs for both versions. The forecast is not a game test.','sub'),source);
 if(showTest&&!withTest)report.append(el('p','This TEST record does not resolve to the same supported healing formula. No TEST total is shown.','note'));
 if(before.estimate.riders||after?.estimate.riders)report.append(el('p','Other attached effects are not counted as healing.','sub'));
 report.append(inputs,out);host.append(report);redraw();return true;
}
const directUnitGroups=[
 ['Core stats',[['hp','HP'],['mp','TP'],['ap','AP'],['atk','ATK'],['mag','MAG'],['dex','DEX'],['spd','AGI'],['luk','Luck']]],
 ['Defense and mobility',[['def','DEF'],['mnd','SPR'],['mov','Move'],['jmp','Jump'],['dmax','Damage Limit']]],
 ['Attack-type resistance',[['asl','Slash Res'],['api','Pierce Res'],['abl','Strike Res'],['ash','Missile Res'],['ama','Magic Res']]],
 ['Element resistance',[['efi','Fire Res'],['eic','Ice Res'],['ewi','Wind Res'],['eea','Earth Res'],['eth','Lightning Res'],['ewa','Water Res'],['esh','Light Res'],['eda','Dark Res']]],
];
const directUnitLabels=new Map(directUnitGroups.flatMap(([,fields])=>fields));
const dreamStats=['hp','mp','ap','atk','def','mag','mnd','dex','spd','luk','hit','avd','crt','crta'];
const dreamLabels={hit:'Accuracy',avd:'Evasion',crt:'Critical Hit Rate',crta:'Critical Evasion Rate'};
const sourceStatName=id=>directUnitLabels.get(id)||dreamLabels[id]||id;
const sourceNumber=x=>Number.isFinite(x)?x.toLocaleString('en-US'):'Not recorded';
function sourceValue(k,path){
 const r=sourceFor(k),f=r?.fields.find(x=>fieldsKey(x.path)===fieldsKey(path));
 const before=path.reduce((v,key)=>v?.[key],r?.raw);
 return f?[f.before,kitVal(k,f)]:[before,before];
}
function dreamRecords(){
 const source=sourceFor('Unit:'+unit.id),config=source.raw.ex_star||{};
 const link=(table,id)=>source.links.find(x=>x===table+':'+id);
 return {config,stats:link('UnitExStar',config.id),skills:link('UnitExStarSkillSet',config.skill_set_id),
 level:link('UnitExStarLvup',config.lvup_item_id),rein:link('UnitExStarReincarnation',config.re_id)};
}
function boardStatNodes(k,id,drafted){
 const r=sourceFor(k),prefix=sourceStatName(id)+' +';
 return (r?.raw.panels||[]).flatMap((n,i)=>{
   if(n.panel_effect_type!==2)return [];
   const v=sourceValue(k,['panels',i,'value'])[drafted?1:0],key=copies[v]?v:'Buff:'+v,b=sourceFor(key);
   if(!validScope(unit,key)||b?.table!=='Buff'||b.raw.calc1!==1||b.raw.type2!==undefined||b.raw.conds?.length||b.raw.continues?.length||b.raw.turn)return [];
   const name=exactRecordText(b,'Name')||'',number=Number(name.slice(prefix.length));
   if(!name.startsWith(prefix)||!/^\d+$/.test(name.slice(prefix.length))||b.raw.val1!==number||b.raw.val11!==number)return [];
   if(drafted&&b.fields.some(f=>f.lane===1&&kitVal(formRecord(key),f)!==f.before))return [];
   const a=sourceValue(drafted?formRecord(key):key,['val1'])[drafted?1:0],z=sourceValue(drafted?formRecord(key):key,['val11'])[drafted?1:0];
   return Number.isFinite(a)&&a===z?[{id:n.panel_id,amount:a}]:[];
 });
}
const verifiedJobStats=new Set(['hp','mp','ap','atk','mag','spd','dex','luk']);
function jobGrowthRow(key,index){
 let k=key;
 const seen=new Set();
 while(k){
   const base=copies[k]?.source||k;
   if(seen.has(base))return null;
   seen.add(base);
   const source=sourceFor(k)?.raw||data.jobGrowthOrigins?.[base];
   if(!source)return null;
   if(source.ranks?.[index])return {key:k,id:source.iname,values:source.ranks[index],inherited:k!==key};
   k=source.origin?(copies[k]&&(variants[unit.id]?.fullFork||variants[unit.id]?.copyOnWrite)?formRecord('Job:'+source.origin):'Job:'+source.origin):'';
 }
 return null;
}
function jobStatStack(unitKey,drafted){
 const r=sourceFor(unitKey),u=r?.raw;if(!u)return [];
 const read=path=>sourceValue(unitKey,path)[drafted?1:0];
 const exIdx=u.ccsets?.findIndex(x=>typeof x.m==='string')??-1;
 if(exIdx<0||u.jobsets?.length!==3)return [];
 const assigned=[read(['ccsets',exIdx,'m']),read(['jobsets',1]),read(['jobsets',2])];
 const roles=['EX main job','Subjob 1','Subjob 2'];
 return assigned.map((id,i)=>{
   if(!id)return null;
   const key=copies[id]?id:'Job:'+id,k=drafted?formRecord(key):key,record=sourceFor(k),idx=i?14:9;
   if(!record||record.table!=='Job'||(!drafted&&copies[k]))return null;
   // A different TEST EX assignment may be a native Lv. 1-15 job, not the owner's Lv. 16-25 curve.
   // The Jobs view already treats such an EX assignment as unverified; never price its index 9 as Lv. 25 in the stats ledger.
   const matchedRole=i!==0||record.id===u.ccsets[exIdx].m;
   return {key:k,record,idx,level:i?15:25,role:roles[i],row:matchedRole?jobGrowthRow(k,idx):null,unverifiedRole:!matchedRole,weight:i?sourceValue(k,['sub_rate'])[drafted?1:0]:100};
 });
}
function jobCoefficient(x,id,drafted){
 if(!x?.row||!Number.isSafeInteger(x.row.values[id]))return null;
 if(x.row.inherited&&!sourceFor(x.key)?.fields.some(f=>f.nativeInheritedJobRank&&fieldsKey(f.path)===fieldsKey(['ranks',x.idx,id])))return x.row.values[id];
 const v=sourceValue(x.key,['ranks',x.idx,id])[drafted?1:0];
 return Number.isSafeInteger(v)?v:null;
}
function baseJobSubtotal(unitKey,id,drafted,stack=jobStatStack(unitKey,drafted)){
 if(!verifiedJobStats.has(id)||stack.length!==3)return null;
 const r=sourceFor(unitKey),raw=sourceValue(unitKey,['status',r.raw.status.length-1,id])[drafted?1:0];
 if(!Number.isSafeInteger(raw))return null;
 let weighted=1000000;
 for(const j of stack){
   const coeff=jobCoefficient(j,id,drafted);
   if(coeff===null||!Number.isSafeInteger(j.weight))return null;
   weighted+=coeff*j.weight;
 }
 const numerator=raw*weighted;
 return Number.isSafeInteger(numerator)?Math.floor(numerator/1000000):null;
}

function statSourceLedger(parent,unitKey,{showTest=true}={}){
 const box=el('details',undefined,'stat-source-ledger'),label=el('label','Show stat '),select=el('select'),body=el('div');
 select.setAttribute('aria-label','Stat to inspect');
 for(const id of dreamStats){const o=el('option',sourceStatName(id));o.value=id;select.append(o);}
 label.append(select);box.append(el('summary','Lv. 140 stat sources'),el('p','Trace the source values for a stat. These are not a combined combat total.','sub'),label,body);parent.append(box);
 const render=()=>{
   const testKey=showTest?formRecord(unitKey):unitKey;
   const id=select.value,d=dreamRecords(),rows=[],r=sourceFor(unitKey),originalJobs=jobStatStack('Unit:'+unit.id,false),draftJobs=showTest?jobStatStack(testKey,true):originalJobs;
   const add=(name,vals,note,key)=>rows.push({name,vals,note,key});
   add('Raw unit input',sourceValue(testKey,['status',r.raw.status.length-1,id]).map(sourceNumber),'Highest archived tier. No job, board, or gear included.');
   for(let i=0;i<3;i++){
     const o=originalJobs[i],t=draftJobs[i],job=t||o;
     if(!job)continue;
     const v=[jobCoefficient(o,id,false),jobCoefficient(t,id,true)].map(sourceNumber);
     const name=recordPresentation(job.record).name,old=o&&o.record.id!==job.record.id?'; Original job: '+recordPresentation(o.record).name:'';
     const weights=o?.weight===t?.weight?' × '+(t?.weight??o?.weight??'unverified')+'% weight':' · weight '+(o?.weight??'unverified')+'% → '+(t?.weight??'unverified')+'%';
     const inherited=[...new Set([o?.row,t?.row].filter(r=>r?.inherited).map(r=>r.id))];
     add(job.role+' · '+name,v,'Job Lv. '+job.level+weights+'. '+(job.unverifiedRole?'Assigned TEST job has no verified level-25 growth curve.':inherited.length?'Inherited growth curve; source coefficient.':'Source coefficient, not a flat stat.')+old,job.key);
   }
   const subtotal=[baseJobSubtotal('Unit:'+unit.id,id,false,originalJobs),baseJobSubtotal(testKey,id,true,draftJobs)];
   if(subtotal.some(v=>Number.isFinite(v))){
     add('Base + jobs subtotal',subtotal.map(v=>Number.isFinite(v)?sourceNumber(v):'Not verified'),'Max jobs: EX Lv. 25 and both subjobs Lv. 15. Rounded down once, after combining growth. No green bonuses.');
   }else add('Base + jobs subtotal',['Not verified','Not verified'],'No verified max-job formula for this stat or an input is missing.');
   const board=showTest?formRecord('UnitAbilityBoard:'+unit.id):'UnitAbilityBoard:'+unit.id,original=boardStatNodes(board,id,false),active=showTest?boardStatNodes(board,id,true):original;
   const sum=items=>items.length?sourceNumber(items.reduce((n,e)=>n+e.amount,0)):'No verified flat nodes';
   add('Flat board nodes',[sum(original),sum(active)],active.length+' verified flat nodes, assuming all are unlocked. Percentage and conditional nodes excluded.',board);
   if(d.stats){
     const k=formRecord(d.stats),tier=d.config.unlock_count;
     add('Dream Enhancement cap',sourceValue(k,['status',tier,id]).map(sourceNumber),'Tier '+tier+' ceiling. Not an earned bonus.',k);
   }
   add('Master Abilities, passives and active effects',['Not summed','Not summed'],'Depends on kit, conditions and battle state.');
   add('Equipment, esper and vision cards',['Not included','Not included'],'No loadout or party buffs assumed.');
   body.replaceChildren();
   const table=el('table',undefined,'stat-source-table'),head=el('thead'),tr=el('tr'),tb=el('tbody');
   for(const h of ['Layer','Original',...(showTest?['TEST draft']:[])]){const th=el('th',h);th.scope='col';tr.append(th);}
   head.append(tr);table.append(head,tb);
   for(const row of rows){const tr=el('tr'),th=el('th');tr.dataset.statLayer=row.name;th.scope='row';
     th.append(row.key?button(row.name,()=>kitJump(row.key)):el('strong',row.name),el('small',row.note));tr.append(th,...row.vals.slice(0,showTest?2:1).map(x=>el('td',x)));tb.append(tr);}
   body.append(table,el('p','Final combat total: not verified. The Launcher data available here does not establish the client’s full stat calculation and rounding.','note'));
   const displayedBoard=showTest?active:original;
   if(displayedBoard.length){const more=el('details'),list=el('ul');more.append(el('summary','Counted board nodes'));for(const n of displayedBoard)list.append(el('li',sourceStatName(id)+' +'+sourceNumber(n.amount)+' · node '+n.id));more.append(list);body.append(more);}
 };
 select.onchange=render;render();return render;
}
function directDreamSheet(root){
 const d=dreamRecords(),k=d.stats&&formRecord(d.stats),r=sourceFor(k);if(!r)return false;
 const panel=el('article',undefined,'panel dream-sheet'),n=Math.min(d.config.unlock_count||0,(r.raw.status||[]).length-1);
 if(n<1)return false;
 panel.id='kitDetail'; const title=el('h2',unit.name+' · Dream Enhancement');title.tabIndex=-1;
 const tiers=el('div',undefined,'bar');tiers.setAttribute('aria-label','Dream tier');const app=el('div');panel.append(title,tiers,app);root.append(panel);
 let tier=n;
 for(let i=1;i<=n;i++){const b=button('Tier '+i,()=>{tier=i;render()});b.dataset.tier=i;tiers.append(b);}
 const rawCost=key=>{
   const q=formRecord(key),r=sourceFor(q),panel=el('div');if(!r)return panel;
   const grid=el('div');
   facetButtons(panel,(r.raw.curve||[]).map((v,i)=>[String(i),'Threshold '+v.count]),()=>{
     const i=Number(kitFacet);grid.replaceChildren(el('p','Recorded cost row: '+(r.raw.curve?.[i]?.num??'Not recorded'),'sub'));
     kitPanel(grid,'Cost row reference',q,r.fields.filter(f=>kitPath(f,'curve',i)));
   });panel.append(grid);return panel;
 };
 function render(){
   app.replaceChildren();for(const b of tiers.children)setPressed(b,Number(b.dataset.tier)===tier);
   const caps=el('section',undefined,'kit-panel dream-caps');
   caps.append(el('h3','Permanent stat ceilings'),el('p','The tier sets a ceiling. A unit does not automatically earn these values by reaching Lv. 140 or max Dream level.','sub'));
   kitPanel(caps,'Edit tier caps',k,r.fields.filter(f=>kitPath(f,'status',tier)).map(f=>({...f,name:sourceStatName(f.path[2])+' cap'})));
   app.append(caps);
   const progression=el('section',undefined,'kit-panel dream-progression'),lv=data.dreamRules?.caps?.[tier];
   progression.append(el('h3','Reincarnation and progression'),el('p',lv?'Dream level cap: Lv. '+lv+'. Reincarnation resets the Dream level to 1 and keeps earned stats and stars.':'Dream level cap not verified.','sub'));
   if(data.dreamRules?.ruleVerified)progression.append(el('p','On a roll, Tactician combines the stored bonus with the Green Star contribution and checks the tier floor and ceiling. No account rolls are assumed.','sub'));
   const grid=el('div',undefined,'dream-star-grid'),limit=r.raw.star_green?.[tier-1]||{},points=r.raw.star_a||{};
   for(const id of dreamStats.filter(x=>x in limit||x in points)){
     const cell=el('div',undefined,'kit-field');cell.append(el('strong',sourceStatName(id)),el('span','Green Star limit: '+sourceNumber(limit[id])),el('small','Bonus per Green Star: '+sourceNumber(points[id])));grid.append(cell);
   }
   progression.append(grid);
   const costs=el('details');costs.append(el('summary','Costs and exact source records'));
   for(const [text,key] of [['Dream level-up',d.level],['Reincarnation',d.rein]])if(key){
     const item=el('details');item.append(el('summary',text+' costs'),rawCost(key));item.open=key===kitPick;costs.append(item);
   }
   costs.open=[d.level,d.rein].includes(kitPick);
   const randId=r.raw.randr?.[tier-1],rnd=data.dreamRules?.profiles?.[randId];
   if(rnd)costs.append(el('p','Recorded roll outcomes: '+rnd.randr.length,'sub'));
   costs.append(el('pre',JSON.stringify({dream:r.id,tier,rollProfile:randId,sourceHashes:data.dreamRules?.files},null,2)));
   progression.append(costs);app.append(progression);
   const abilities=el('section',undefined,'kit-panel dream-abilities');abilities.append(el('h3','Ability upgrades and conditional effects'),el('p','These effects follow their own activation rules and are not added to permanent stats.','sub'));
   const rowId=sourceFor(d.skills)?.raw.skills?.[tier-1],row=formRecord('UnitExStarSkill:'+rowId),record=sourceFor(row);
   if(record&&validScope(unit,row))for(const f of record.fields.filter(f=>f.target==='Skill')){
     const current=kitVal(row,f),key=copies[current]?current:formRecord('Skill:'+current),skill=sourceFor(key);
     if(!skill||!validScope(unit,key))continue;
     const p=recordPresentation(skill),card=el('article',undefined,'kit-panel dream-ability');
     card.append(button(p.name,()=>kitJump(key)));
     renderProgressionWording(card,unit,key,skill);
     if(isTestTarget(unit,key)||forkGraph(unit).has(copies[key]?.source||key))card.append(dossierPopupButton('Edit Dream ability',key));
     for(const pair of upgradePairs(key,skill))renderAbilityUpgrade(card,pair,{owner:p.name});
     abilities.append(card);
   }
   if(record){const change=el('details');change.append(el('summary','Edit tier skill assignments'));const grid=el('div',undefined,'kit-fields');for(const f of record.fields.filter(f=>f.target==='Skill'))grid.append(kitField(row,f,false,render));change.append(grid);abilities.append(change);}
   app.append(abilities);
 }
 render();return true;
}

function directUnitSheet(root,k,r){
 const panel=el('article',undefined,'panel unit-sheet');panel.id='kitDetail';root.append(panel);
 const head=el('div',undefined,'head');
 const title=el('h2',effectiveTestUnitName(unit));title.tabIndex=-1;
 head.append(title,el('span','Browser draft only','tag'));panel.append(head);
 const source=sourceFor('Unit:'+unit.id);
 const jobs=source.raw.jobsets||[],ex=source.raw.ccsets?.find(row=>typeof row.m==='string')?.m;
 const jobName=id=>{const name=id&&sourceFor('Job:'+id)?.name;return name&&name!==id?name:null;};
 const jobLine=el('div',undefined,'bar unit-sheet-jobs');
 const base=jobName(jobs[0]),up=jobName(ex),sub=jobs.slice(1).map(jobName);
 jobLine.append(el('span',(up?'EX main job: ':'Main job: ')+(up||base||'Name unverified')));
 if(up&&base&&ex!==jobs[0])jobLine.append(el('span','Original main job: '+base,'sub'));
 if(sub.length)jobLine.append(el('span','Subjobs: '+sub.map(v=>v||'Name unverified').join(' / '),'sub'));
 panel.append(jobLine);
 const target=el('p',undefined,'sub unit-test-target');panel.append(target);
 const refreshLedger=statSourceLedger(panel,k);
 const shell=el('div',undefined,'unit-sheet-layout'),keys=el('section',undefined,'unit-sheet-stats'),review=el('aside',undefined,'unit-sheet-review');
 shell.append(keys,review);panel.append(shell);
 keys.append(el('h3','Raw unit stats'),el('p','Before job scaling, board, Dream, or gear. This is not max HP.','sub'));
 const tiers=r.raw.status||[];
 const tierBar=el('div',undefined,'bar');tierBar.setAttribute('aria-label','Raw growth tier');keys.append(tierBar);
 const tableRoot=el('div');keys.append(tableRoot);
 let at=tiers.length-1;
 const update=()=>{
   const targetCopy=copies[formRecord(k)];
   target.textContent=targetCopy?.iname?'Editing TEST copy: '+targetCopy.iname:'First edit creates a separate TEST copy. Base stats stay read-only.';
   const changes=Object.values(draft).filter(d=>d.unit===unit.id&&d.key===formRecord(k)&&d.path[0]==='status');
   review.replaceChildren(el('h3','Review unit changes'),el('p',changes.length===1?'1 raw stat changed':changes.length+' raw stats changed','sub'));
   const list=el('ul',undefined,'unit-sheet-diffs');
   for(const d of changes){
     const name=directUnitLabels.get(d.path[2])||d.path[2];
     list.append(el('li',name+' (tier '+(d.path[1]+1)+'): '+d.before+' → '+d.after));
   }
   if(changes.length)review.append(list);else review.append(el('p','No changes yet.','sub'));
   review.append(el('p','Original unit and linked records are unchanged.','note'),el('p','In-game stat gain not verified.','sub'));
 };
 const render=()=>{
   tableRoot.replaceChildren();for(const b of tierBar.children)setPressed(b,Number(b.dataset.tier)===at);
   const fields=r.fields.filter(f=>(!f.kind||f.kind==='number')&&Number.isInteger(f.before)&&f.path[0]==='status'&&f.path[1]===at);
   const byKey=new Map(fields.map(f=>[f.path[2],f]));
   const addTable=(parent,title,entries)=>{
     if(!entries.length)return;
     const table=el('table',undefined,'unit-stat-table'),cap=el('caption',title),head=el('thead'),row=el('tr');
     for(const name of ['Stat','Original','TEST draft','Change']){const th=el('th',name);th.scope='col';row.append(th);}
     head.append(row);const body=el('tbody');table.append(cap,head,body);
     for(const [name,f] of entries){
       const tr=el('tr'),label=el('th',name),original=el('td',String(f.before)),draftCell=el('td'),delta=el('td');
       label.scope='row';original.dataset.original='';delta.dataset.delta='';
       const input=el('input');input.type='number';input.step=1;input.required=true;input.min=f.min;input.max=f.max;
       input.disabled=f.min===f.max;input.dataset.path=fieldsKey(f.path);input.setAttribute('aria-label',name+' TEST draft');
       const sync=()=>{const value=kitEditVal(k,f),diff=value-f.before;input.value=value;delta.textContent=diff?(diff>0?'+':'')+diff:'—';tr.classList.toggle('unit-stat-changed',Boolean(diff));};
       input.onchange=()=>{
         if(!input.checkValidity()||!stageTestEdit(k,f.path,input.valueAsNumber)){sync();status('Rejected: outside the verified Launcher range.',true);return;}
         sync();refreshLedger();persist();updateUndo();$('#reviewTab').textContent=workbenchReviewTabLabel();update();
         status('Saved to '+unit.name+' (TEST). Original unchanged.');
       };
       draftCell.append(input);tr.append(label,original,draftCell,delta);body.append(tr);sync();
     }
     parent.append(table);
   };
   for(const [title,entries] of directUnitGroups)addTable(tableRoot,title,entries.filter(([id])=>byKey.has(id)).map(([id,label])=>[label,byKey.get(id)]));
   const extra=fields.filter(f=>!directUnitLabels.has(f.path[2]));
   if(extra.length){const details=el('details');details.append(el('summary','Additional raw fields'));addTable(details,'Source-named fields',extra.map(f=>[f.path[2],f]));tableRoot.append(details);}
 };
 for(let idx=0;idx<tiers.length;idx++){const b=button(idx===tiers.length-1?'Highest tier':'Tier '+(idx+1),()=>{at=idx;render();});b.dataset.tier=idx;tierBar.append(b);}
 render();update();
 const info=el('details');info.append(el('summary','Technical details'),el('p','Unit: '+r.id+' • Original main job: '+(jobs[0]||'unverified')+' • EX main job: '+(ex||'not present'),'sub'),
 el('pre',JSON.stringify(r.raw,null,2)));panel.append(info);
}


function jobSlots(owner=unit,{drafted=false}={}){
 const unitKey='Unit:'+owner.id,record=sourceFor(unitKey),u=record?.raw;
 if(!u)return [];
 const ids=u.jobsets||[],exIndex=u.ccsets?.findIndex(x=>typeof x.m==='string')??-1;
 const ownerCopy=variants[owner.id]?.kit[unitKey]||variants[owner.id]?.key||unitKey;
 return [
  {role:'Original main job',type:'base',nativeId:ids[0],path:['jobsets',0],boardGroup:1},
  {role:'EX main job',type:'ex',nativeId:u.ccsets?.[exIndex]?.m,path:['ccsets',exIndex,'m'],boardGroup:1},
  ...ids.slice(1).map((id,i)=>({role:'Subjob '+(i+1),type:'sub',nativeId:id,path:['jobsets',i+1],boardGroup:i+2})),
 ].filter(slot=>slot.nativeId).map(slot=>{
   const f=record.fields.find(x=>x.kind==='reference'&&x.target==='Job'&&fieldsKey(x.path)===fieldsKey(slot.path));
   const ref=drafted&&f?forkValue(owner,ownerCopy,f):slot.nativeId;
   const key=copies[ref]?ref:'Job:'+ref;
   return {...slot,key,id:copies[ref]?.iname||ref,originalKey:'Job:'+slot.nativeId};
 });
}
function sharedJobSkillSets(jobId){
 const details=el('details',undefined,'kit-panel job-shared-board-uses');
 const uses=data.units.flatMap(owner=>{
   const board=sourceFor('UnitAbilityBoard:'+owner.id);
   const ranks=jobSlots(owner);
   return ranks.filter(slot=>slot.id===jobId).flatMap(slot=>{
     const role=assignedBoardRole(slot,ranks);
     const matches=board?skillSetBoardRows(board).filter(({slot:panel})=>panel.group===slot.boardGroup):[];
     return matches.length?[{owner,slot,role,count:matches.length}]:[];
   });
 });
 const distinct=new Set(uses.map(({owner})=>owner.id));
 details.append(el('summary','Unit skill sets using this job ('+distinct.size+')'));
 details.append(el('p','The Job record is shared. Ability assignments are on each unit’s board; changing a TEST slot does not change this job or another unit. These are source uses for the scoped Workbench units.','sub'));
 const list=el('ul');
 for(const {owner,slot,role,count} of uses){
   const item=el('li');
   const open=button(owner.name+' · '+role,()=>{
     if(owner.id!==unit.id)chooseUnit(owner);
     const job=jobSlots().find(entry=>entry.id===jobId&&entry.role===slot.role);
     if(job)openAssignedSkillSet(role,job.key);
   });
   open.dataset.sharedJobUnit=owner.id;open.dataset.sharedJobRole=role;
   item.append(open,el('small',count+' recorded board slots','sub'));list.append(item);
 }
 if(uses.length)details.append(list);
 return details;
}
function masteryAssignments(){
 const key='Unit:'+unit.id,r=sourceFor(key);
 return (r?.raw.mstskl||[]).map((id,i)=>{
   const field=r.fields.find(f=>kitPath(f,'mstskl',i));
   const v=field?kitVal(key,field):id;
   return {rank:i+1,original:'Skill:'+id,key:copies[v]?v:'Skill:'+v};
 }).filter(row=>validScope(unit,row.key));
}
function isMasterySkill(k){
 if(sourceFor(k)?.table!=='Skill')return false;
 const original=copies[k]?.source||k;
 return masteryAssignments().some(m=>m.original===original||m.key===k||m.key===original);
}
const jobEquipmentClassNames=Object.freeze({1:'Dagger',2:'Sword',3:'Greatsword',4:'Katana',5:'Staff',6:'Ninja Blade',7:'Bow',8:'Axe',10:'Spear',14:'Gun',16:'Fists',17:'Shield',18:'Armor',19:'Hat',20:'Helm',21:'Clothing',22:'Accessory'});
function directJobEquipment(active,slots){
 const main=sourceFor(jobSlots().find(slot=>slot.type==='base')?.key);
 const panel=el('section',undefined,'kit-group job-equipment-eligibility');
 panel.setAttribute('aria-label','Equipment eligibility');
 const title=el('h3','Equipment eligibility');
 panel.append(title);
 const classes=(heading,record)=>{
   panel.append(el('h4',heading));
   if(!Array.isArray(record?.raw?.equips)||!record.raw.equips.length){
     panel.append(el('p','No verified equipment classes in this job record.','sub'));return;
   }
   const chips=el('div',undefined,'bar');chips.setAttribute('role','group');chips.setAttribute('aria-label',heading);
   for(const id of new Set(record.raw.equips)){
     const tag=el('span',jobEquipmentClassNames[id]||'Class '+id,'tag');tag.dataset.equipClass=String(id);chips.append(tag);
   }
   panel.append(chips);
 };
 classes('Original main job equipment classes',main);
 if(active.type==='sub'){
   classes(active.role+' equipment classes (reference only)',sourceFor(active.key));
   panel.append(el('p','A subjob does not grant its equipment classes to this unit.','sub'));
 }
 panel.append(el('p','Individual items may have unit or job restrictions. The picker below shows verified eligibility for the original unit, not a reassigned TEST job.','sub'));
 const actions=el('div',undefined,'bar');
 actions.append(button('Browse eligible equipment',()=>workbenchGearPicker(unit)));
 panel.append(actions);
 return panel;
}
let kitJobRole='';
function directJobSheet(root){
 const slots=jobSlots(unit,{drafted:true});
 const active=slots.find(slot=>slot.role===kitJobRole)||slots.find(slot=>slot.key===kitPick)||slots.find(slot=>slot.type==='ex'&&sourceFor(slot.key))||slots[0];
 const nav=el('nav',undefined,'job-slots');nav.setAttribute('aria-label','Assigned job slots');
 for(const slot of slots){
   const r=sourceFor(slot.key),name=r?.name!==slot.id?r?.name:null;
   const b=button('',()=>setKitSection('Jobs',slot.key,slot.role));
   b.className='job-slot';b.dataset.kitRecord=slot.key;b.dataset.jobRole=slot.type;b.dataset.jobAssignmentRole=slot.role;
   b.append(el('small',slot.role),el('strong',name||'Name unverified'));
   if(slot.type==='ex'&&r)b.append(el('small','Main job after EX unlock'));
   if(slot.key!==slot.originalKey)b.append(el('small','TEST assignment'));
   b.disabled=!r;setPressed(b,slot===active);nav.append(b);
 }
 root.append(nav);
 const detail=el('article',undefined,'panel assigned-job');detail.id='kitDetail';root.append(detail);
 const r=sourceFor(active?.key);
 if(!r){detail.append(el('p','No exact Launcher record for this job slot.','note'));return;}
 const k=active.key, heading=el('h2',r.name===r.id?active.role:r.name);heading.tabIndex=-1;
 const head=el('div',undefined,'head');head.append(heading,el('span',active.role,'tag'));detail.append(head);
 detail.append(el('p','Browser drafts affect only '+unit.name+' (TEST). The original and other units are unchanged.','sub'));recordIntro(detail,r);
 const skillSets=el('div',undefined,'bar');
 const setRole=assignedBoardRole(active,slots);
 skillSets.append(button('Open skill set',()=>openAssignedSkillSet(setRole,k,null,active.role)));
 detail.append(skillSets,jobBoardAssignmentLinks(active,slots),directJobEquipment(active,slots),
   workbenchRecordRelationships('Job:'+r.id,{template:Boolean(copies[k])}));
 detail.append(sharedJobSkillSets(r.id));
 kitPanel(detail,'Job properties',k,kitFields(r,f=>f.path.length===1&&['move','jump','sub_rate'].includes(f.path[0])));
 const unmatchedEX=active.type==='ex'&&active.originalKey!=='Job:'+r.id;
 if(unmatchedEX)detail.append(el('p','This TEST job is assigned to the EX slot. Its growth rows are not a verified EX level curve for this role.','sub'));
 const ranks=unmatchedEX?[]:Array.from({length:active.type==='sub'?15:(r.raw.ranks||[]).length},(_,i)=>jobGrowthRow(k,i)),grid=el('div'),base=slots.find(x=>x.type==='base');
 if(ranks.length){
   const offset=active.type==='ex'?(sourceFor(base?.key)?.raw?.ranks?.length??null):0;
   kitFacet=String(ranks.length-1);
   facetButtons(detail,ranks.map((_,idx)=>[String(idx),offset===null?'EX step '+(idx+1):'Job Lv. '+(offset+idx+1)]),()=>{
     grid.replaceChildren();
     const pick=ranks[Number(kitFacet)];
     if(pick?.inherited){
       const inherited=kitFields(r,f=>f.nativeInheritedJobRank&&kitPath(f,'ranks',Number(kitFacet)));
       if(inherited.length){grid.append(el('p','Inherited rank source: '+pick.id,'sub'));kitPanel(grid,'Job stat contribution for this level',k,inherited,true);return;}
       const note=el('p','Inherited rank source: '+pick.id,'sub');grid.append(note);
       const values=el('div',undefined,'kit-fields');
       for(const [id,v] of Object.entries(pick.values).filter(([name,value])=>Number.isFinite(value)&&verifiedJobStats.has(name))){
         const item=el('div',undefined,'kit-field');item.append(el('strong',sourceStatName(id)),el('span',sourceNumber(v)));values.append(item);
       }
       const trace=el('details');trace.append(el('summary','Growth source ID'),el('code',pick.id));grid.append(values,trace);
     }else if(pick)kitPanel(grid,'Job stat contribution for this level',k,kitFields(r,f=>kitPath(f,'ranks',Number(kitFacet))),true);
     else grid.append(el('p','No verified growth curve for this job level.','note'));
   });
   detail.append(grid,el('p','Contribution values are source scaling inputs, not flat stat gains.','sub'));
   const view=el('details',undefined,'kit-panel');
   view.dataset.jobRankTable='';
   view.append(el('summary','View stats by job level'));
   view.addEventListener('toggle',()=>{
     if(!view.open)return;
     while(view.children.length>1)view.lastElementChild.remove();
     const draftRanks=ranks.map((_,idx)=>jobGrowthRow(formRecord(k),idx));
     const holder=el('div');holder.style.overflowX='auto';holder.tabIndex=0;
     holder.setAttribute('role','region');holder.setAttribute('aria-label','Job contribution table');
     const table=el('table',undefined,'stat-source-table'),head=el('thead'),body=el('tbody'),line=el('tr');
     const keys=[...verifiedJobStats].filter(id=>ranks.some(rank=>Number.isFinite(rank?.values?.[id])));
     for(const title of ['Job level',...keys.map(sourceStatName),'Source']){
       const h=el('th',title);h.scope='col';line.append(h);
     }
     head.append(line);
     for(const [idx,rank] of ranks.entries()){
       const row=el('tr'),label=el('th',offset===null?'EX step '+(idx+1):'Lv. '+(offset+idx+1));
       label.scope='row';row.append(label);
       for(const id of keys){
         const t=draftRanks[idx],old=rank?.values?.[id];
         const current=jobCoefficient(t?{key:formRecord(k),row:t,idx}:null,id,true);
         const label=Number.isFinite(old)?sourceNumber(old):'Not recorded';
         row.append(el('td',Number.isFinite(current)&&current!==old?label+' → '+sourceNumber(current)+' (TEST)':label));
       }
       row.append(el('td',rank?(rank.inherited?'Inherited · '+rank.id:'Direct · '+r.id):'Not verified'));
       body.append(row);
     }
     table.append(head,body);holder.append(table);view.append(holder);
     const unitKey='Unit:'+unit.id;
     const draftUnitKey=formRecord(unitKey),originalJobs=jobStatStack(unitKey,false),draftJobs=jobStatStack(draftUnitKey,true);
     const totals=[...verifiedJobStats].flatMap(id=>{
       const original=baseJobSubtotal(unitKey,id,false,originalJobs),current=baseJobSubtotal(draftUnitKey,id,true,draftJobs);
       if(!Number.isFinite(original)&&!Number.isFinite(current))return [];
       const value=Number.isFinite(original)?sourceNumber(original):'Not verified';
       return [sourceStatName(id)+' '+value+(current!==original?' → '+(Number.isFinite(current)?sourceNumber(current):'Not verified')+' (TEST)':'')];
     });
     if(totals.length)view.append(el('p','Base + max jobs only: '+totals.join(' · ')+'. Gear, board and combat effects are not included.','sub'));
   });
   detail.append(view);
 }
 const costs=(r.links||[]).filter(link=>link.startsWith('JobLvTbl:'));
 if(costs.length){
   const block=el('details',undefined,'job-costs');block.append(el('summary','Level-up costs and materials'),el('p','These records control leveling requirements, not job stats.','sub'));
   kitLinks(block,'Cost records',costs);
   detail.append(block);
 }
 if(active.type!=='sub'){
   const rows=masteryAssignments();
   if(rows.length){
     const panel=el('section',undefined,'kit-panel main-job-masteries');
     panel.append(el('h3','Master Abilities'));
     const current=isMasterySkill(kitPick)?kitPick:null;
     const nav=el('div',undefined,'bar');
     for(const entry of rows){
       const p=recordPresentation(sourceFor(entry.key));
       const b=button('MA'+entry.rank+' · '+p.name,()=>{kitPick=entry.key;kitFacet='';paint();document.querySelector('.main-job-masteries h2')?.focus({preventScroll:true});});
       b.dataset.masteryRecord=entry.key;setPressed(b,current===entry.key);nav.append(b);
     }
     panel.append(nav);
     if(current){const editKey=formRecord(current);kitDetail(panel,editKey,sourceFor(editKey));}
     detail.append(panel);
   }
 }
 const technical=el('details');technical.append(el('summary','Technical details'),el('code',r.id),
 button('Open this exact job in advanced records',()=>{jobAdvanced=true;kitPick=k;kitQuery='';kitFacet='';paint();}),
 el('pre',JSON.stringify(r.raw,null,2)));detail.append(technical);
}


let assignedSetJob='',assignedSetOrigin='',assignedSetOriginRole='',abilitySkillSetReturn=null;
function assignedBoardRole(job,slots=jobSlots()){
 return job.type==='base'&&slots.some(j=>j.type==='ex')?'EX main job':job.role;
}
function jobBoardAssignmentLinks(job,slots=jobSlots()){
 const board=sourceFor('UnitAbilityBoard:'+unit.id);
 const entries=board?skillSetBoardRows(board).filter(({slot})=>slot.group===job.boardGroup):[];
 const details=el('details',undefined,'kit-panel job-board-links');
 details.dataset.jobBoardGroup=String(job.boardGroup);
 details.dataset.jobBoardUnit=unit.id;
 details.append(el('summary','Assigned board slots ('+entries.length+')'));
 if(!entries.length){details.append(el('p','No action, reaction, or support assignments are verified on this unit board.','sub'));return details;}
 const role=assignedBoardRole(job,slots);
 details.append(el('p','Links open exact slots on '+unit.name+'’s board, not the shared job.','sub'));
 if(role!==job.role)details.append(el('p','The base and EX job views use this unit’s main-job board. Links open the EX main job set.','sub'));
 for(const kind of ['Actions','Reactions','Supports']){
   const selected=entries.filter(({slot})=>slot.kind===kind);
   if(!selected.length)continue;
   const group=el('section'),list=el('ul');
   group.append(el('h4',kind),list);details.append(group);
   for(const {slot,f} of selected){
     const effective=kitEditVal('UnitAbilityBoard:'+unit.id,f);
     const id=copies[effective]?effective:'Skill:'+effective;
     const skill=sourceFor(id),li=el('li');
     const opener=button(recordPresentation(skill).name,()=>openAssignedSkillSet(role,job.key,slot.node.panel_id,job.role));
     opener.dataset.jobBoardPanel=String(slot.node.panel_id);
     opener.dataset.jobBoardSkill=effective;
     li.append(opener,el('small',Number.isInteger(slot.node.need_level)?' · Job Lv. '+slot.node.need_level:' · Starting ability','sub'));
     list.append(li);
   }
 }
 return details;
}
function openAssignedSkillSet(role,origin='',panelID=null,originRole=role){
 const visible=kitSection==='Skill Sets'&&!skillAdvanced&&[...document.querySelectorAll('.skill-set-tabs button')].find(b=>b.dataset.skillSetRole===role);
 if(visible){visible.click();assignedSetOrigin=origin;assignedSetOriginRole=originRole;}
 else{assignedSetJob=role;assignedSetOrigin=origin;assignedSetOriginRole=originRole;setKitSection('Skill Sets');}
 // Explicit navigation to the selected result, not a page rerender or forced
 // scroll during normal dropdown edits.
 const row=Number.isInteger(panelID)?document.querySelector('.assigned-skill-set [data-skill-set-slot="'+panelID+'"]'):null;
 (row||$('#assigned-skill-set-title'))?.focus();
}
function skillSetBoardRows(r){
 return r.fields.map(f=>({f,slot:boardAssignmentSlot(r,f)})).filter(x=>x.slot);
}
function stageSkillSetChoices(r,field,value){
 const k='UnitAbilityBoard:'+unit.id,the=boardAssignmentSlot(r,field),rows=skillSetBoardRows(r);
 if(!the||!boardAssignmentCandidate(unit,r,field,value))return {ok:false,error:'That ability is not compatible with this board slot.'};
 const current=kitEditVal(k,field);
 if(current===value)return {ok:true};
 const existing=rows.filter(x=>x.slot.group===the.group&&x.slot.kind===the.kind&&x.f!==field&&kitEditVal(k,x.f)===value);
 if(existing.length>1)return {ok:false,error:'That ability already appears in multiple slots in this skill set.'};
 const swap=existing[0]?.f;
 if(swap&&!boardAssignmentCandidate(unit,r,swap,current))return {ok:false,error:'Those slots do not accept the same ability type.'};
 const prior=testTargetState(),target=ensureTestTarget(unit,k);
 const v=variants[unit.id];
 const applied=target&&stage(target,field.path,value,false)&&(!swap||stage(target,swap.path,current,false));
 if(applied&&!swap&&value===field.before&&copies[current]?.externalSkillFor?.panel===the.node.panel_id&&copies[current].source==='Skill:'+field.before){
   const edge=fieldsKey([target,field.path]);
   if(v.linkPlan?.edges?.[edge]?.to===current)delete v.linkPlan.edges[edge];
   if(!Object.values(draft).some(d=>d.after===current)){
     for(const [id,d] of Object.entries(draft))if(d.unit===unit.id&&d.key===current)delete draft[id];
     delete copies[current];
   }
 }
 const verified=applied&&(v.fullFork||v.copyOnWrite?Boolean(materializeFullFork(unit)):
   copies[target]?.source===k&&forkValue(unit,target,field)===value&&(!swap||forkValue(unit,target,swap)===current));
 if(!verified){
   restoreTestTargetState(prior);return {ok:false,error:'The TEST board link could not be verified. No assignments changed.'};
 }
 pushTestUndo(prior);persist();updateUndo();$('#reviewTab').textContent=workbenchReviewTabLabel();
 return {ok:true,swap:Boolean(swap)};
}
function verifiedTestSlotChoices(k,r){
 const source='UnitAbilityBoard:'+unit.id,board=sourceFor(source),target=copies[k]?k:r?.id;
 if(!board||r?.table!=='Skill'||typeof target!=='string')return [];
 return skillSetBoardRows(board).filter(({f})=>boardAssignmentCandidate(unit,board,f,target));
}

function compatibleAbilityCopySlots(u,k,r,external=false){
 const board=sourceFor('UnitAbilityBoard:'+u.id);
 if(!board||u!==unit||copies[k]||!(external?eligibleForeignAbility(u,k):forkGraph(u).has(k)))return [];
 const choices=external?skillSetBoardRows(board).filter(({slot})=>slot.type===r.raw.type&&slot.slot===r.raw.slot):verifiedTestSlotChoices(k,r);
 return choices.filter(({f})=>{const active=kitEditVal('UnitAbilityBoard:'+u.id,f);return !copies[active]&&active!==r.id;});
}

function copyAbilityFields(r){
 return r.fields.filter(f=>f.weight||f.hitTakenRamp||f.nativeCounter||Object.hasOwn(nativeSpecialActionLabels,f.nativeAbilityPreset)||f.nativeAbilityPreset==='selectable_target_num'||['selectable_target_num','dupli',castTempoPath,specialScalingPath,damageElementPath,'atk_det','atk_base','atk_formula',healingCleansePath,linkedProximityPath,'bbrk'].includes(f.path[0])||f.path[0]==='hp_bonus'||f.path[0]===castAnchorPath||f.path[0]===targetingTemplatePath||f.path[0]===rawTargetingPath||!f.kind&&f.path.length===1&&['count','cost_ap','cost_mp','range_l','range_h','charge'].includes(f.path[0])&&f.min<f.max);
}
const externalAbilityTemplateCache=new Map(),nativeBoardActionProofs=new Map();
async function hydrateNativeBoardAction(u,id){
 const base='Skill:'+id,key=u.id+'|'+base;
 if(nativeBoardActionProofs.has(key))return data.records[base];
 const response=await fetch(root+'/board-actions?'+new URLSearchParams({unit:u.id,id,revision:data.revision}));
 if(!response.ok)throw Error('Native board ability could not be loaded for this TEST unit.');
 const source=await response.json(),proof=source.proof,records=source.records;
 if(source.revision!==data.revision||source.id!==id||!proof||proof.carrier||proof.missing?.length||
    !Array.isArray(proof.owners)||!proof.owners.length||!Array.isArray(proof.records)||!records||
    !skillSetBoardRows(data.records['UnitAbilityBoard:'+u.id]).some(({slot})=>slot.slot===proof.slot&&slot.type===proof.type)||
    !proof.records.includes(base)||Object.keys(records).length!==proof.records.length)
   throw Error('Native source action does not match the pinned board.');
 for(const address of proof.records){
   const r=records[address];
   if(!r||address!==r.table+':'+r.id||!['Skill','Buff','SkillExc','BuffCustomCondition'].includes(r.table)||
     r.raw?.iname!==r.id||!Array.isArray(r.fields)||!Array.isArray(r.copySuffixBlocks)||
     data.records[address]&&conditionValueKey(data.records[address].raw)!==conditionValueKey(r.raw))throw Error('Native source graph mismatch.');
 }
 const sourceRoot=records[base];
 if(sourceRoot.raw.slot!==proof.slot||sourceRoot.raw.type!==proof.type||sourceRoot.raw.replace?.length)throw Error('Native action role mismatch.');
 const added=[];
 for(const [address,r] of Object.entries(records)){
   if(!data.records[address]){data.records[address]=r;added.push(r);}
   data.copySuffixBlocks[address]=r.copySuffixBlocks;
 }
 registerNativeAbilityControls(added);
 nativeBoardActionProofs.set(key,proof);externalAbilityTemplateCache.delete(key);
 return data.records[base];
}
async function hydrateSavedNativeBoardActions(state){
 const wanted=new Map(),scan=s=>{for(const copy of Object.values(s?.copies||{})){
   if(!copy.externalSkillFor?.panel||copy.externalSkillFor.artifact||!copy.source?.startsWith('Skill:'))continue;
   const u=data.units.find(x=>x.id===copy.unit);
   if(u&&!u.records.includes(copy.source)&&!eligibleForeignAbility(u,copy.source))wanted.set(u.id+'|'+copy.source,[u,copy.source.slice(6)]);
 }};
 scan(state);for(const stack of [state?.history?.undo||[],state?.history?.redo||[]])for(const snapshot of stack)scan(snapshot);
 const all=[...wanted.values()];for(let i=0;i<all.length;i+=4)await Promise.all(all.slice(i,i+4).map(([u,id])=>hydrateNativeBoardAction(u,id)));
}
function eligibleForeignAbility(u,base){
 const key=u.id+'|'+base;
 if(nativeBoardActionProofs.has(key))return Boolean(data.records[base]&&!u.records.includes(base));
 if(externalAbilityTemplateCache.has(key))return externalAbilityTemplateCache.get(key);
 const r=data.records[base];
 const approved=Boolean(r?.table==='Skill'&&!u.records.includes(base)&&
   !r.missing?.length&&!r.raw.replace?.length&&
   r.fields.filter(f=>f.kind==='reference').every(f=>f.target==='Buff'&&data.records['Buff:'+f.before])&&
   (Boolean(data.nativeSpecialTemplates?.[base]?.owners?.length)||data.units.some(d=>d.id!==u.id&&r.incoming?.includes('UnitAbilityBoard:'+d.id)&&
     skillSetBoardRows(data.records['UnitAbilityBoard:'+d.id]).some(({f})=>f.before===r.id))));
 externalAbilityTemplateCache.set(key,approved);return approved;
}
const nativeVisibleSkills=new WeakMap();
function nativePanelChoices(u,key){
 const r=data.records[key],board=data.records['UnitAbilityBoard:'+u.id];
 if(!board||r?.table!=='Skill'||!u.records.includes(key)||r.raw.replace?.length||r.missing?.length)return [];
 if(!nativeVisibleSkills.has(u))nativeVisibleSkills.set(u,new Set(unitDossierSourceRows(u,null,null,false).map(x=>x.key)));
 if(!nativeVisibleSkills.get(u).has(key))return [];
 return skillSetBoardRows(board).filter(({f,slot})=>f.before===r.id&&slot.group!==1);
}
function bindNativePanel(u,key,row){
 const board=ensureTestTarget(u,'UnitAbilityBoard:'+u.id),v=variants[u.id];
 if(!board||!v?.copyOnWrite||Object.keys(copies).length>=MAX_TEST_RECORDS||
    draft[entryKey(u.id,board,row.f.path)])return null;
 const c={unit:u.id,source:key,iname:effectCopyName(key),externalSkillFor:{panel:row.slot.node.panel_id}};
 if(!validForeignAbilityCopy(u,c))return null;
 const target='copy:'+(Math.max(0,...Object.keys(copies).map(x=>Number(x.slice(5))))+1);
 copies[target]=c;
 if(!stage(board,row.f.path,target,false))return null;
 expectTestEdge(v,board,row.f,target);
 return target;
}
function nativeGearGrant(u,artifact,source=null,ordinal=null){
 const r=data.records['Artifact:'+artifact];
 if(!u||r?.table!=='Artifact')return null;
 if(r.raw.trust!==1){
   if(!r.eligibleUnits?.includes(u.id)||!Number.isInteger(ordinal)||typeof source!=='string')return null;
   const group=r.grantGroups?.find(g=>g.grant===source&&g.ordinal===ordinal);
   if(!group)return null;
   const fields=group.paths.map(path=>r.fields.find(f=>f.kind==='reference'&&f.target==='Skill'&&f.before===source&&fieldsKey(f.path)===fieldsKey(path)));
   const skill=data.records['Skill:'+source];
   if(!skill||fields.some(f=>!f)||!fields.length)return null;
   return {r,grant:source,fields,skill,ordinal,ordinary:true,condition:group.condition};
 }
 if(data.records['Unit:'+u.id]?.raw.trust!==artifact)return null;
 const grant=r.raw.skl1?.[0],fields=[];
 if(!grant)return null;
 for(let tier=1;tier<=5;tier++){
   const name='skl'+tier,raw=r.raw[name],f=r.fields.find(x=>x.kind==='reference'&&x.target==='Skill'&&x.path[0]===name&&x.path[1]===0&&x.before===grant);
   if(!f||raw?.length!==1||raw[0]!==grant)return null;
   fields.push(f);
 }
 return {r,grant,fields,skill:data.records['Skill:'+grant]};
}
function gearAbilityTemplates(u,artifact,source=null,ordinal=null){
 const target=nativeGearGrant(u,artifact,source,ordinal);
 if(!target?.skill)return [];
 if(target.ordinary){
   const r=target.skill;
   return !r.missing?.length&&!r.raw.replace?.length&&r.fields.filter(f=>f.kind==='reference').every(f=>data.records[f.target+':'+f.before])?[{owner:u,r}]:[];
 }
 return data.units.flatMap(owner=>{
   const source=nativeGearGrant(owner,owner.tmr),r=source?.skill;
   if(!r||r.id===target.grant||r.table!=='Skill'||r.raw.slot!==target.skill.raw.slot||r.raw.type!==target.skill.raw.type||
      !hasEnglishName(r)||r.missing?.length||r.raw.replace?.length||
      !r.fields.filter(f=>f.kind==='reference').every(f=>f.target==='Buff'&&data.records['Buff:'+f.before]))return [];
   return [{owner,r}];
 });
}
function validGearAbilityCopy(u,c){
 const meta=c?.externalSkillFor;
 if(!meta?.artifact||typeof meta.grant!=='string')return false;
 const target=nativeGearGrant(u,meta.artifact,meta.grant,meta.ordinal),anchor=target&&'Skill:'+target.grant;
 return Boolean(target&&target.grant===meta.grant&&gearAbilityTemplates(u,meta.artifact,meta.grant,meta.ordinal).some(x=>'Skill:'+x.r.id===c.source)&&
   typeof c.iname==='string'&&c.iname.startsWith(meta.grant)&&/^[1-9]\d*$/.test(c.iname.slice(meta.grant.length))&&
   !data.copySuffixBlocks?.[anchor]?.includes(c.iname)&&!data.records['Skill:'+c.iname]);
}
function gearAbilityAssignment(u,owner,f,value){
 const c=copies[value],meta=c?.externalSkillFor,target=meta?.artifact&&nativeGearGrant(u,meta.artifact,meta.grant,meta.ordinal);
 return Boolean(target&&c.unit===u.id&&owner?.table==='Artifact'&&owner.id===target.r.id&&validGearAbilityCopy(u,c)&&
   target.fields.some(x=>fieldsKey(x.path)===fieldsKey(f?.path)&&x.before===f.before));
}
function validForeignAbilityCopy(u,c){
 if(c?.externalSkillFor?.artifact)return validGearAbilityCopy(u,c);
 if(c?.externalSkillFor?.upgradeBase){
   const base=c.externalSkillFor.upgradeBase,grant=exGrantedRecord(u,base),prefix=data.records[base]?.id;
   return Boolean(grant&&prefix&&grant.panel.panel_id===c.externalSkillFor.panel&&eligibleUpgradeResult(u,base,c.source)&&
     c.iname?.startsWith(prefix)&&/^[1-9][0-9]*$/.test(c.iname.slice(prefix.length))&&!data.copySuffixBlocks?.[base]?.includes(c.iname)&&!data.records['Skill:'+c.iname]);
 }
 if(!u||!c?.externalSkillFor||(!eligibleForeignAbility(u,c.source)&&!nativePanelChoices(u,c.source).some(x=>x.slot.node.panel_id===c.externalSkillFor.panel)))return false;
 const board=data.records['UnitAbilityBoard:'+u.id],b=skillSetBoardRows(board).find(({slot})=>slot.node.panel_id===c.externalSkillFor.panel);
 const r=data.records[c.source],anchor=b&&'Skill:'+b.f.before,prefix=data.records[anchor]?.id;
 return Boolean(prefix&&r.raw.slot===b.slot.slot&&r.raw.type===b.slot.type&&typeof c.iname==='string'&&
   c.iname.startsWith(prefix)&&/^[1-9]\d*$/.test(c.iname.slice(prefix.length))&&
   !data.copySuffixBlocks?.[anchor]?.includes(c.iname)&&!data.records['Skill:'+c.iname]);
}

const templateGoals={
 cleanse:'Cleanse',protect:'Ally protection',control:'Turn control',counter:'Stop follow-ups',sustain:'Heal or revive',all:'All templates'
};
function abilityTemplateGoals(r){
 // Match explicit Launcher-localized recipients and operations, not the ability name.
 const s=displayEnglish(exactRecordText(r,'Expr')||'').replace(/\s+/g,' ').toLowerCase();
 const ally=/\b(?:allies|ally|party members)\b/,status=/\b(?:poison|blind|sleep|silence|petrify|toad|immobilize|disable|berserk|stop|charm|confusion)\b/;
 const clauses=s.split(/\s+&\s+|;\s*|\.\s+/);
 const groups=new Set();
 if(clauses.some(x=>/\b(?:removes?|cleanses?)\b/.test(x)&&status.test(x)&&/\bfrom (?:an |the )?(?:allies|ally|party members)\b/.test(x)))groups.add('cleanse');
 if(clauses.some(x=>ally.test(x)&&!/\benemy|enemies\b/.test(x)&&/\b(?:raises?|bestows?|nullifies?)\b/.test(x)&&
   /\b(?:def(?:\/spr)?|spr|evasion rate|barrier|protect|shell|damage reduction|physical dmg|magic dmg|attack res|slash\/strike res|slash res|strike res|missile res|pierce res|(?:immobilize|disable|berserk)(?:\/\w+)+)\b/.test(x)))groups.add('protect');
 if(clauses.some(x=>/\b(?:halves?|decreases?|lowers?|reduces?)\b[^.;]{0,64}\bct\b/.test(x)&&r.raw.target===12))groups.add('control');
 if(clauses.some(x=>ally.test(x)&&/\b(?:recovers?|restores?|recovering)\b/.test(x)&&/\b(?:hp|ko)\b/.test(x)))groups.add('sustain');
 const counterCodes=new Set([512,525,552]);
 if([...(r.raw.s_buffs||[]),...(r.raw.t_buffs||[])].some(id=>{
    const b=data.records['Buff:'+id]?.raw;
    return b&&Array.from({length:8},(_,i)=>i+1).some(i=>
       counterCodes.has(b['type'+i])&&b['calc'+i]===31||b['type'+i]===553&&b['calc'+i]===30);
 }))groups.add('counter');
 return groups;
}
function showCrossKitAbilityPicker(origin){
 const u=unit,d=el('dialog',undefined,'test-edit-popup'),title=el('h2','Import an ability from another kit');
 title.id='foreign-ability-title';d.setAttribute('aria-labelledby',title.id);
 const head=el('header',undefined,'test-edit-head'),cancel=button('Cancel',()=>d.close());head.append(title,cancel);
 const body=el('div',undefined,'test-edit-body'),search=el('input'),list=el('div'),count=el('p','','sub'),goals=el('div',undefined,'bar'),pager=el('div',undefined,'bar');
 goals.setAttribute('role','group');goals.setAttribute('aria-label','Template goals');count.setAttribute('role','status');
 search.type='search';search.setAttribute('aria-label','Find a cross-kit ability template');search.placeholder='Ability name, effect, or record ID';
 const existing=data.records['UnitAbilityBoard:'+u.id],types=new Set(skillSetBoardRows(existing).map(({slot})=>slot.slot+'|'+slot.type));
 let entries=Object.entries(data.records).filter(([k,r])=>r.table==='Skill'&&types.has(r.raw.slot+'|'+r.raw.type)&&eligibleForeignAbility(u,k))
   .map(([k,r])=>({k,r,groups:abilityTemplateGoals(r),description:displayEnglish(exactRecordText(r,'Expr')||'')}))
   .sort((a,b)=>(a.r.name||a.r.id).localeCompare(b.r.name||b.r.id,'en')||a.k.localeCompare(b.k));
 let goal='',page=0,loading=true;const limit=18;
 const draw=()=>{
   list.replaceChildren();pager.replaceChildren();
   for(const b of goals.querySelectorAll('button'))setPressed(b,b.dataset.templateGoal===goal);
   const query=search.value.trim();
   if(loading){count.textContent='Loading native abilities…';return;}
   if(!goal&&!query){count.textContent='Pick a goal or search for a specific ability.';return;}
   const hits=entries.filter(o=>(!goal||goal==='all'||o.groups.has(goal))&&matchQuery(o.r.name+' '+o.r.id+' '+o.description,query));
   page=Math.max(0,Math.min(page,Math.ceil(hits.length/limit)-1));
   count.textContent=hits.length?hits.length+' matches · showing '+(page*limit+1)+'–'+Math.min((page+1)*limit,hits.length):
     goal==='counter'&&!query?'None of the eligible abilities is verified to remove or seal follow-ups.':'No verified templates match this goal and search.';
   for(const {k,r,groups,description,native} of hits.slice(page*limit,(page+1)*limit)){
     const b=button((r.name||'Native ability')+' · '+r.id,async()=>{
       b.disabled=true;
       try{
         const record=native?await hydrateNativeBoardAction(u,r.id):r;
         if(unit!==u||!d.isConnected)return;
         d.close();showCopyAbilityToTest(k,record,origin,true);
       }catch(error){count.textContent=error.message;b.disabled=false;}
     });
     b.dataset.crossAbilityTemplate=k;b.style.textAlign='left';b.style.overflowWrap='anywhere';
     if(description){const why=el('small',description);why.style.display='block';b.append(why);}
     if(groups.size){const tags=el('small',[...groups].map(g=>templateGoals[g]).join(' · '),'tag');b.append(tags);}
     list.append(b);
   }
   const step=(label,change)=>button(label,()=>{page+=change;draw();(list.firstElementChild||search).focus({preventScroll:true});});
   if(page)pager.append(step('Previous templates',-1));
   if((page+1)*limit<hits.length)pager.append(step('More templates',1));
 };
 for(const [id,label] of Object.entries(templateGoals)){
   const n=id==='all'?entries.length:entries.filter(x=>x.groups.has(id)).length,b=button(label,()=>{goal=id;page=0;draw();});
   b.dataset.templateGoal=id;b.append(el('small',' · '+n));goals.append(b);
 }
 search.oninput=()=>{page=0;draw();};Object.assign(list.style,{display:'grid',gap:'6px'});
 body.append(el('p','What do you want this TEST unit to do? Goals match recorded effects, not a balance rating.','sub'),goals,search,count,list,pager);
 d.append(head,body);d.onclose=()=>{d.remove();if(origin?.isConnected&&!document.querySelector('dialog[open]'))origin.focus();};
 document.body.append(d);draw();d.showModal();search.focus();
 fetch(root+'/board-actions?'+new URLSearchParams({unit:u.id,revision:data.revision})).then(response=>{
   if(!response.ok)throw Error('Native ability catalog unavailable.');return response.json();
 }).then(result=>{
   if(result.revision!==data.revision||!Array.isArray(result.rows))throw Error('Native catalog revision mismatch.');
   if(!d.isConnected)return;
   const known=new Set(entries.map(x=>x.k));
   for(const row of result.rows){
     const k='Skill:'+row.id;
     if(!known.has(k))entries.push({k,r:{id:row.id,name:row.name},groups:new Set(row.groups),description:displayEnglish(row.description||''),native:true});
   }
   entries.sort((a,b)=>(a.r.name||a.r.id).localeCompare(b.r.name||b.r.id,'en')||a.k.localeCompare(b.k));
 }).catch(error=>{if(d.isConnected)status(error.message,true);}).finally(()=>{
   if(!d.isConnected)return;loading=false;
   for(const b of goals.querySelectorAll('button')){const id=b.dataset.templateGoal;b.querySelector('small').textContent=' · '+(id==='all'?entries.length:entries.filter(x=>x.groups.has(id)).length);}
   draw();
 });
}
function showCopyAbilityToTest(k,r,origin,external=false){
 const u=unit,base='Skill:'+r.id,boardKey='UnitAbilityBoard:'+u.id,board=sourceFor(boardKey);
 if(copies[k]||!board||!(external?eligibleForeignAbility(u,base):forkGraph(u).has(base)))return;
 const slots=compatibleAbilityCopySlots(u,base,r,external);
 if(!slots.length){status('No compatible existing slot is available for a separate TEST copy.',true);return;}
 const dialog=el('dialog',undefined,'test-edit-popup'),title=el('h2','Copy '+recordPresentation(r,u).name+' into a TEST slot');
 title.id='copy-ability-test-title';dialog.setAttribute('aria-labelledby',title.id);
 const top=el('header',undefined,'test-edit-head'),close=button('Cancel',()=>dialog.close());top.append(title,close);
 const body=el('div',undefined,'test-edit-body'),info=el('p','Customize a separate copy, then replace one existing TEST board slot. The template and its original assignment stay unchanged.','sub');
 body.append(info);
 // This quick assignment form is numeric only. Native presets, targeting
 // selectors and other structured settings remain in the full ability editor.
 // Never create an invalid required number input from a serialized preset.
 const fields=copyAbilityFields(r).filter(f=>!f.kind&&Number.isSafeInteger(f.before)&&Number.isSafeInteger(f.min)&&Number.isSafeInteger(f.max)&&f.before>=f.min&&f.before<=f.max),inputs=[];
 const form=el('div',undefined,'kit-fields');
 const labels={count:'Uses',cost_ap:'AP cost',cost_mp:'TP cost',range_l:'Range',range_h:'Range height',charge:'Charge time'};
 for(const f of fields){
   const label=el('label',labels[f.path[0]]||f.name,'kit-field'),v=el('input');
   v.type='number';v.min=f.min;v.max=f.max;v.step=1;v.required=true;v.value=f.before;v.dataset.copyAbilityField=f.path[0];
   label.append(v);form.append(label);inputs.push([f,v]);
 }
 const slotLabel=el('label','Replace TEST slot'),picker=el('select'),hint=el('option','Choose an existing slot');
 hint.value='';picker.append(hint);slotLabel.append(picker);
 for(const [i,{f,slot}] of slots.entries()){
   const current=kitEditVal(boardKey,f),old=sourceFor('Skill:'+current);
   const label=(slot.group===1?'Main job':'Subjob '+(slot.group-1))+' · '+slot.kind+' · '+recordPresentation(old,u).name+' (node '+slot.node.panel_id+')';
   const option=el('option',label);option.value=String(i);option.dataset.panelId=slot.node.panel_id;picker.append(option);
 }
 const feedback=el('p','','test-edit-feedback');feedback.setAttribute('role','status');
 const save=button('Save copy and assign',()=>{
   const selection=picker.value===''?null:slots[Number(picker.value)];
   if(!selection||unit!==u)return;
   if(inputs.some(([,input])=>!input.checkValidity())){feedback.textContent='Use recorded numeric ranges before saving.';return;}
   const prior=testTargetState();
   try{
     const chosen=kitEditVal(boardKey,selection.f);
     if(copies[chosen]||chosen===r.id||!(external?eligibleForeignAbility(u,base):boardAssignmentCandidate(u,board,selection.f,r.id)))throw Error('This slot no longer accepts the template.');
     const boardCopy=ensureTestTarget(u,boardKey),v=variants[u.id];
     if(!boardCopy||!v?.copyOnWrite)throw Error('This flow needs a selective TEST draft. Your existing draft was not converted.');
     let newCopy;
     if(external){
       const iname=effectCopyName('Skill:'+selection.f.before),c={unit:u.id,source:base,iname,externalSkillFor:{panel:selection.slot.node.panel_id}};
       if(!validForeignAbilityCopy(u,c)||Object.keys(copies).length>=MAX_TEST_RECORDS)throw Error('The receiving slot could not reserve a valid TEST ID.');
       newCopy='copy:'+(Math.max(0,...Object.keys(copies).map(x=>Number(x.slice(5))))+1);copies[newCopy]=c;
     }else newCopy=allocateTestCopy(u,base);
     if(!newCopy)throw Error('Could not reserve a separate TEST ability.');
     for(const [f,input] of inputs)if(input.valueAsNumber!==f.before&&!stage(newCopy,f.path,input.valueAsNumber,false))throw Error('The selected '+(labels[f.path[0]]||f.name).toLowerCase()+' is not valid for this ability.');
     if(!stage(boardCopy,selection.f.path,newCopy,false))throw Error('The slot assignment was not accepted.');
     expectTestEdge(v,boardCopy,selection.f,newCopy);
     const verified=materializeFullFork(u),id=copies[newCopy].iname;
     const actual=verified?.['UnitAbilityBoard:'+copies[boardCopy].iname];
     if(!verified?.['Skill:'+id]||actual?.panels[selection.f.path[1]]?.value!==id)throw Error('The copied ability could not be verified at the intended slot.');
     const byIname=new Map(Object.entries(copies).filter(([,c])=>c.unit===u.id).map(([key,c])=>[sourceFor(key)?.table+':'+c.iname,key]));
     const visible=unitDossierSourceRows(u,verified,byIname).find(row=>row.assignedCopy===newCopy);
     pushTestUndo(prior);persist();dialog.close();recordDesk.key=newCopy;
     if(visible){
       kitSection='Unit';dossierTab=visible.tab;dossierQuery='';
       dossierDisplayMode.set(u.id,'test');dossierOpenAbilityCards.add(u.id+':'+visible.id);
     }
     paint();
     status('Saved and assigned '+recordPresentation(r,u).name+' (TEST) to one slot. Donor and other assignments unchanged.');
     (document.querySelector('[data-assigned-test-ability="'+newCopy+'"] > summary')||
       document.querySelector('[data-record-desk-title]'))?.focus({preventScroll:true});
   }catch(error){restoreTestTargetState(prior);feedback.textContent=error.message+' No draft changes saved.';}
 });
 save.disabled=true;save.className='primary';picker.addEventListener('change',()=>save.disabled=picker.value==='');
 const footer=el('footer',undefined,'test-edit-footer');footer.append(feedback,save);
 body.append(form,slotLabel);dialog.append(top,body,footer);document.body.append(dialog);
 dialog.onclose=()=>{dialog.remove();if(origin?.isConnected)origin.focus({preventScroll:true});};
 dialog.showModal();picker.focus();
}
function showAssignAbilityToTest(k,r,origin){
 const u=unit,boardKey='UnitAbilityBoard:'+u.id,board=sourceFor(boardKey),target=copies[k]?k:r.id;
 const slots=verifiedTestSlotChoices(k,r);if(!slots.length)return;
 const dialog=el('dialog',undefined,'test-edit-popup'),title=el('h2','Assign '+recordPresentation(r,u).name+' to TEST slot');
 title.id='test-assign-title';dialog.setAttribute('aria-labelledby',title.id);
 const head=el('header',undefined,'test-edit-head'),close=button('Cancel',()=>dialog.close());head.append(title,close);
 const body=el('div',undefined,'test-edit-body'),label=el('label','Compatible TEST slot'),select=el('select');
 label.append(select);body.append(el('p','Choose an existing compatible slot. This edits only '+u.name+'’s TEST board. If the ability is already in the same set, the two assignments swap. No slots or shared records are added.','sub'),label);
 const feedback=el('p','','sub');feedback.setAttribute('role','status');body.append(feedback);
 const footer=el('footer',undefined,'test-edit-footer');
 const prompt=el('option','Choose a slot');prompt.value='';select.append(prompt);
 const roleName=group=>group===1?'Main job':'Subjob '+(group-1);
 for(const [i,{f,slot}] of slots.entries()){
   const present=kitEditVal(boardKey,f),current=sourceFor(copies[present]?present:'Skill:'+present);
   const show=roleName(slot.group)+' · '+slot.kind+' · '+recordPresentation(current,u).name+' (node '+slot.node.panel_id+')';
   const option=el('option',show+(present===target?' — already assigned':''));option.value=String(i);option.disabled=present===target;select.append(option);
 }
 const assign=button('Assign to TEST slot',()=>{
   const choice=select.value===''?null:slots[Number(select.value)];if(!choice||unit!==u)return;
   const result=stageSkillSetChoices(board,choice.f,target);
   if(!result.ok){feedback.textContent=result.error;return;}
   dialog.close();status(result.swap?'Swapped the TEST assignments. Shared records unchanged.':'Assigned to the selected TEST slot. Shared records unchanged.');
   paint();$('#kitDetail [data-assign-test-ability]')?.focus({preventScroll:true});
 });
 assign.disabled=true;assign.className='primary';select.addEventListener('change',()=>assign.disabled=select.value==='');
 footer.append(assign);dialog.append(head,body,footer);document.body.append(dialog);
 dialog.onclose=()=>{dialog.remove();if(origin?.isConnected)origin.focus({preventScroll:true});};
 dialog.showModal();select.focus();
}
// Shared by the Effects catalog and both ability pickers. Preserve native IDs and filters.
function launcherEffectQuery(value){
 const q=value.trim();
 if(/^(?:BUFF_|SK_|type\b|calc\b)/i.test(q))return q;
 return q.replace(/\b(defense|defence|spirit|healing)\b/gi,word=>templateAliases[word.toLowerCase()]).replace(/\b(?:re-?raise|auto[- ]?life)\b/gi,'reraise')
   .replace(/\b(?:regen(?:eration)?|hp regen)\b/gi,'regen')
   .replace(/\b(?:magic|magical) resist(?:ance)?\b/gi,'magic res')
   .replace(/\b(?:attack up|atk boost)\b/gi,'atk up')
   .replace(/\b(?:barrier break|break barriers?|shatter barriers?)\b/gi,'barrier break');
}
function openEffectReceivers(u,donor=''){
 const rows=[...forkGraph(u)].map(([k])=>[k,data.records[k]])
   .filter(([,r])=>r?.table==='Skill'&&hasEnglishName(r))
   .sort(([,a],[,b])=>recordPresentation(a,u).name.localeCompare(recordPresentation(b,u).name)||a.id.localeCompare(b.id));
 return rows.flatMap(([key,r])=>{
   const holder=formRecord(key),saved=scanAttachments(u,holder).good;
   if(copies[holder]?.effectRemoval)return [];
   const lanes=['s_buffs','t_buffs'];
   if(!donor)return [{key,r,lane:''}];
   const equipment=(r.incoming||[]).some(k=>k.startsWith('Artifact:'));
   return lanes.map(lane=>({key,r,lane,zipCandidate:!equipment&&!saved.length&&newAttachmentOptions(u,key,lane).has(donor)&&
     nativeEffectOriginsFor(r,lane).some(twin=>'Buff:'+twin.raw[lane].at(-1)===donor)}));
 });
}
function showAttachFromEffects(origin,donor=''){
 const u=unit,receivers=openEffectReceivers(u,donor);
 const dialog=el('dialog',undefined,'test-edit-popup'),title=el('h2','Choose the receiving ability');
 title.id='test-attach-title';dialog.setAttribute('aria-labelledby',title.id);
 const head=el('header',undefined,'test-edit-head'),close=button('Cancel',()=>dialog.close());head.append(title,close);
 const body=el('div',undefined,'test-edit-body'),label=el('label','Receiving TEST ability'),select=el('select');
 const hint=el('p',donor?(receivers.length?'Choose the receiving ability and slot. Existing effects stay attached. Source: '+donor.slice(5)+'. The attachment search will open on that exact effect.':'No open compatible TEST slots for this effect on '+u.name+'. The Launcher record is unchanged.'):
   "Select an ability in this unit's TEST kit. The next screen opens its attachment controls before the value editor.",'sub');
 label.append(select);const prompt=el('option','Choose an ability');prompt.value='';select.append(prompt);
 for(const [i,{key,r,lane,zipCandidate}] of receivers.entries()){
   const entry=el('option',recordPresentation(r,u).name+' · '+r.id+((r.incoming||[]).some(k=>k.startsWith('Artifact:'))?' · Equipment':'')+(lane?' · '+attachmentLanes[lane]+(zipCandidate?' · ZIP candidate':' · browser preview only'):''));
   entry.value=donor?String(i):key;entry.dataset.receivingSkill=key;if(lane)entry.dataset.receivingLane=lane;select.append(entry);
 }
 body.append(hint,label);const footer=el('footer',undefined,'test-edit-footer');
 const open=button('Open attachment controls',()=>{
   const pick=select.value===''?null:donor?receivers[Number(select.value)]:receivers.find(row=>row.key===select.value);if(!pick||unit!==u)return;
   dialog.close();popupTestEditor(pick.key,origin,{focusEffects:true,initialEffect:{lane:pick.lane||'t_buffs',id:donor.slice(5)}});
 });
 open.className='primary';open.disabled=true;select.addEventListener('change',()=>open.disabled=!select.value);footer.append(open);
 dialog.append(head,body,footer);document.body.append(dialog);dialog.onclose=()=>{dialog.remove();if(!document.querySelector('.test-edit-popup[open]')&&origin?.isConnected)origin.focus({preventScroll:true});};
 dialog.showModal();select.focus();
}

function skillAssignmentOptionLabels(options,nameFor){
 const labels=new Map(),count=new Map();
 for(const ref of options){const name=nameFor(ref);labels.set(ref.id,name);const token=normalize(name);count.set(token,(count.get(token)||0)+1);}
 return id=>{
   const name=labels.get(id)||profileName(id);
   return (count.get(normalize(name))||0)>1?name+' · '+(copies[id]?.iname||id):name;
 };
}
function directAssignedSkillSet(parent){
 const k='UnitAbilityBoard:'+unit.id,r=sourceFor(k);
 if(!r)return;
 const usable=skillSetBoardRows(r),slots=jobSlots(unit,{drafted:true});
 const choices=slots.filter(j=>j.type==='sub'||j.type===(slots.some(x=>x.type==='ex')?'ex':'base'));
 const panel=el('section',undefined,'kit-panel assigned-skill-set'),header=el('div',undefined,'head');
 const heading=el('h3','Job skill sets');heading.id='assigned-skill-set-title';heading.tabIndex=-1;
 const nav=el('nav',undefined,'bar skill-set-tabs');nav.setAttribute('aria-label','Select job skill set');
 const content=el('div',undefined,'skill-set-content');
 const feedback=el('p',undefined,'sub skill-set-feedback');feedback.setAttribute('role','status');
 const unitSource=unit;
 panel.append(header,nav,feedback,content);header.append(heading);
 function draw(){
   const active=choices.find(x=>x.role===assignedSetJob)||choices[0];
   if(!active)return;
   assignedSetJob=active.role;
   const group=active.boardGroup;
   nav.replaceChildren();content.replaceChildren();header.replaceChildren(heading);
   header.append(button('Open job details',()=>setKitSection('Jobs',assignedSetOrigin||active.key,assignedSetOriginRole||active.role)));
   for(const job of choices){
     const b=button('',()=>{assignedSetJob=job.role;assignedSetOrigin='';assignedSetOriginRole='';feedback.textContent='';draw();nav.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});});
     b.append(el('small',job.role),el('strong',recordPresentation(sourceFor(job.key)).name));b.dataset.skillSetRole=job.role;
     setPressed(b,job===active);nav.append(b);
   }
   const list=usable.filter(e=>e.slot.group===group);
   const upgradeNodes=(r.raw.panels||[]).filter(n=>n.panel_effect_type===1&&(n.get_job??n.applicable_job)===group)
     .filter(n=>sourceFor('Skill:'+n.value)?.raw.slot===9);
   content.append(el('p','Changes affect only this unit’s TEST board. Jobs and donor abilities stay unchanged. Choosing an ability already in this set swaps the two slots.','sub'));
   const profileName=(id)=>recordPresentation(sourceFor(copies[id]?id:'Skill:'+id)).name+(copies[id]?' (TEST)':'');
   const live=[];
   for(const kind of ['Actions','Reactions','Supports']){
     const lines=list.filter(e=>e.slot.kind===kind).sort((a,b)=>(a.slot.node.need_level??0)-(b.slot.node.need_level??0));
     if(!lines.length)continue;
     const box=el('section',undefined,'skill-set-group');box.append(el('h4',kind+' ('+lines.length+')'));content.append(box);
     for(const {slot,f} of lines){
       const row=el('div',undefined,'assignment-row skill-set-row'),words=el('div'),name=el('strong'),desc=el('p',undefined,'sub skill-set-description');
       const select=el('select'),original=el('small'),editWrap=el('div',undefined,'bar skill-set-row-actions');
       const pane=el('details',undefined,'skill-set-row-detail'),paneBody=el('div',undefined,'unit-dossier-ability-body');
       const paneCopy=el('div',undefined,'dossier-ability-copy'),paneHeader=el('summary','Effects & targeting');
       const effective=el('div',undefined,'skill-set-test-preview');
       paneBody.append(paneCopy);pane.append(paneHeader,effective,paneBody);let lastID='';
       row.dataset.skillSetSlot=String(slot.node.panel_id);row.dataset.assignmentKind=kind;row.tabIndex=-1;
       select.setAttribute('aria-label','Replace '+profileName(f.before)+' in '+active.role);
       const options=refOptions(unit,f,k).filter(o=>hasEnglishName(data.records[copies[o.id]?.source||'Skill:'+o.id])||o.id===f.before);
       options.sort((a,b)=>profileName(a.id).localeCompare(profileName(b.id),'en'));
       const choiceLabel=skillAssignmentOptionLabels(options,ref=>profileName(ref.id));
       for(const o of options){const node=el('option',choiceLabel(o.id));node.value=o.id;select.append(node);}
       select.disabled=options.length<2;
       const detail=button('Open full ability record',()=>{
         const id=kitEditVal(k,f);const target=copies[id]?id:'Skill:'+id;
         if(validScope(unit,target)){abilitySkillSetReturn={unit:unit.id,role:active.role};searchedRecordReveal={unit:unit.id,key:target};kitJump(target);}
       });
       const nativeHere=id=>id===f.before?nativePanelChoices(unit,'Skill:'+id).filter(x=>x.slot.node.panel_id===slot.node.panel_id):[];
       const edit=button('Edit ability',()=>{
         const id=kitEditVal(k,f),target=copies[id]?id:'Skill:'+id;
         if(validScope(unit,target))popupTestEditor(target,edit,{nativeRows:nativeHere(id)});
       });
       const back=button('Restore original',()=>{select.value=f.before;commit();});
       function sync(){
         const id=kitEditVal(k,f),rec=sourceFor(copies[id]?id:'Skill:'+id),current=id!==f.before;
         select.value=id;
         if(!select.value&&rec){const o=el('option',profileName(id));o.value=id;select.append(o);select.value=id;}
         name.textContent=profileName(id);
         if(rec&&lastID!==rec.id){
           lastID=rec.id;
           for(const n of paneBody.querySelectorAll('.dossier-archive-report,.dossier-archive-aim'))n.remove();
           paneCopy.replaceChildren();
           paneBody.classList.remove('has-targeting');paneCopy.append(detail);
           // Replacing the disclosure cancels its stale async render and binds
           // the new donor. Nothing is fetched while the row stays collapsed.
           const expanded=pane.open;
           pane.open=false;
           mountDossierAbilityDetail(pane,paneBody,paneCopy,rec);
           if(expanded)pane.open=true;
         }
         const field=rec?.fields.find(x=>x.kind==='text'&&x.path[1]?.endsWith('Expr'));
         const nativeDescription=field?displayEnglish(field.before):'';
         desc.textContent=nativeDescription?'Original Launcher description: '+nativeDescription:'No English description in the Launcher.';
         paintEffective();
         original.textContent=[Number.isInteger(slot.node.need_level)?'Job Lv. '+slot.node.need_level:'Starting ability',current?'Originally '+profileName(f.before):''].filter(Boolean).join(' · ');
         row.classList.toggle('assignment-changed',current);back.hidden=!current;
         edit.hidden=!rec||!(nativeHere(id).length||isTestTarget(unit,id)||forkGraph(unit).has(copies[id]?.source||'Skill:'+id));
       }
       function paintEffective(){
         effective.replaceChildren();
         const id=kitEditVal(k,f),key=copies[id]?id:'Skill:'+id,rec=sourceFor(key);
         const copyKey=copies[id]?id:formRecord(key),copy=copies[copyKey];
         paneHeader.textContent=copy?'TEST effects & targeting, with Original reference':'Original effects & targeting';
         if(!pane.open||!copy||!rec)return;
         const material=materializeFullFork(unit);
         if(!material){effective.append(el('p','TEST details could not be resolved. The reference below is Original.','sub'));return;}
         const byIname=new Map(Object.entries(copies).filter(([,c])=>c.unit===unit.id).map(([key,c])=>[sourceFor(key)?.table+':'+c.iname,key]));
         const preview=testDossierChanges({key:copy.source,r:rec,id:rec.id,assignedCopy:copyKey},material,byIname);
         if(preview)effective.append(preview,el('p','Original Launcher effects & targeting','sub'));
       }
       pane.addEventListener('toggle',paintEffective);
       function commit(){
         if(unit!==unitSource)return;
         const result=stageSkillSetChoices(r,f,select.value);live.forEach(repaint=>repaint());
         feedback.textContent=result.ok?(result.swap?'Swapped both slots on '+unit.name+' (TEST).':'Saved on '+unit.name+' (TEST).') : result.error;
       }
       select.onchange=commit;words.append(name,original,desc);editWrap.append(edit,back);row.append(words,select,editWrap,pane);box.append(row);live.push(sync);
     }
   }
   live.forEach(sync=>sync());
   if(upgradeNodes.length){
     const upgrades=el('details');upgrades.append(el('summary','EX upgrades and board bonuses ('+upgradeNodes.length+')'));
     for(const node of upgradeNodes)upgrades.append(button(recordPresentation(sourceFor('Skill:'+node.value)).name,()=>kitJump('Skill:'+node.value)));
     content.append(upgrades);
   }
   if(!list.length)content.append(el('p','No action, reaction, or support slots were verified for this job.','note'));
 }
 draw();parent.append(panel);
}
function skillAssignmentLabel(f){
 const [key,index,kind]=f.path;
 if(key==='atkskl')return 'Normal Attack';
 if(key==='limit')return 'Limit Burst';
 if(key==='mstskl')return 'Master Ability '+(index+1);
 if(key==='jobsets')return index===0?'Original main job':'Subjob '+index;
 if(key==='ccsets'&&kind==='m')return 'EX main job'+(index?' '+(index+1):'');
 return null;
}
function directSkillAssignments(root,k,r){
 const panel=el('article',undefined,'panel skill-assignments');panel.id='kitDetail';root.append(panel);
 const heading=el('div',undefined,'head');
 heading.append(el('h2',unit.name+' · Kit assignments'),el('span','Browser TEST draft','tag'));panel.append(heading);
 panel.append(el('p','These are the jobs and abilities this unit points to. Open a linked record to edit its stats or effects.','sub'));
 const fields=r.fields.filter(f=>f.kind==='reference'&&skillAssignmentLabel(f));
 const friendly=(ref,f)=>{
   if(!ref)return 'Name unverified';
   const original=ref.baseId||ref.id;
   if(ref.table==='Job'){
      const binding=jobSlots().find(x=>x.id===original);
      const name=ref.name===ref.id?'Name unverified':ref.name;
      if(binding)return name+' · '+binding.role;
      const suffix=original.split('_').at(-1),element={FIRE:'Fire',ICE:'Ice',WIND:'Wind',SOIL:'Earth',THUN:'Lightning',WATER:'Water',SHIN:'Light',DARK:'Dark'}[suffix];
      return element?name+' · '+element:name+' · Other job record';
   }
   return referenceText(f.target,ref.id).name;
 };
 const groups=[['Jobs',f=>f.target==='Job',(a,b)=>((a.path[0]==='ccsets'?.5:a.path[1])-(b.path[0]==='ccsets'?.5:b.path[1]))],
   ['Abilities',f=>f.target==='Skill',(a,b)=>['atkskl','mstskl','limit'].indexOf(a.path[0])-['atkskl','mstskl','limit'].indexOf(b.path[0])]];
 for(const [title,filter,order] of groups){
   const section=el('section',undefined,'kit-panel');section.append(el('h3',title));
   const grid=el('div',undefined,'assignment-rows');section.append(grid);
   for(const f of fields.filter(filter).sort(order)){
     const label=skillAssignmentLabel(f),row=el('div',undefined,'assignment-row');
     const body=el('div'),select=el('select'),original=el('small'),originalRef=sourceFor(f.target+':'+f.before);
     row.dataset.assignment=fieldsKey(f.path);
     body.append(el('strong',label),original);
     select.setAttribute('aria-label',label+' TEST assignment');select.dataset.path=fieldsKey(f.path);
     const options=refOptions(unit,f,k);
     const chosen=options.filter(o=>o.id===f.before||Boolean(o.baseId)||o.id===kitEditVal(k,f));
     const choiceLabel=skillAssignmentOptionLabels(options,ref=>friendly(ref,f));
     const appendOpts=(parent,opts)=>{for(const ref of opts){const op=el('option',choiceLabel(ref.id));op.value=ref.id;parent.append(op);}};
     appendOpts(select,chosen);
     const other=options.filter(o=>!chosen.includes(o));
     if(other.length){const more=el('optgroup');more.label='Other compatible records';appendOpts(more,other);select.append(more);}
     const sharedJob=f.target==='Job'&&f.path[0]==='jobsets'&&f.path[1]>0;
     select.disabled=sharedJob||options.length<2;
     if(sharedJob)select.title='The inherited job stays unchanged. Open its skill set to edit this unit’s TEST board slots.';
     const inherited=sharedJob?button('',()=>openAssignedSkillSet(label)):null;
     if(inherited){
       inherited.className='assignment-inherited-job';
       inherited.setAttribute('aria-label','Open '+originalRef.name+' skill set');
       inherited.append(el('strong',originalRef.name),el('small','View skill set →'));
     }
     const follow=button(f.target==='Job'?'Open job':'Open ability',()=>{
       const v=kitEditVal(k,f),key=copies[v]?v:f.target+':'+v;
       if(f.target==='Job')setKitSection('Jobs',key,label);else kitJump(key);
     });
     follow.disabled=!originalRef;
     const sync=()=>{select.value=kitEditVal(k,f);const changed=select.value!==f.before;
      original.textContent=sharedJob?'Inherited job':changed?'Original: '+friendly(originalRef,f):'Matches original';
      row.classList.toggle('assignment-changed',changed);
     };
     select.onchange=()=>{
       const v=select.value;if(!allowed(unit,k,f,v)||!stageTestEdit(k,f.path,v)){sync();status('That record cannot be assigned to this slot.',true);return;}
       persist();updateUndo();$('#reviewTab').textContent=workbenchReviewTabLabel();sync();status('Saved to '+unit.name+' (TEST). Original unchanged.');
     };
     if(inherited)row.append(body,inherited,follow);
     else if(f.target==='Job'){
       const actions=el('div',undefined,'bar assignment-actions');
       const skillRole=label==='Original main job'&&jobSlots().some(j=>j.type==='ex')?'EX main job':label;
       actions.append(button('Open skill set',()=>openAssignedSkillSet(skillRole)),follow);row.append(body,select,actions);
     }else row.append(body,select,follow);
     grid.append(row);sync();
   }
   if(grid.childElementCount)panel.append(section);
 }
 const advanced=el('details');advanced.append(el('summary','Technical details and other linked records'));
 advanced.append(button('Browse advanced assignments',()=>{skillAdvanced=true;kitPick=k;kitQuery='';paint();}));
 advanced.append(el('pre',JSON.stringify(r.raw,null,2)));panel.append(advanced);
 directAssignedSkillSet(panel);
}


function boardPress(b,inspect,edit){
 let timer=0,start=null,held=false;
 const clear=()=>{clearTimeout(timer);timer=0;start=null;};
 b.onpointerdown=e=>{
   if(!e.isPrimary||e.button!==0)return;
   held=false;start=[e.clientX,e.clientY];
   timer=setTimeout(()=>{held=true;clear();edit();},480);
 };
 b.onpointermove=e=>{if(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])>10)clear();};
 b.onpointerup=b.onpointercancel=b.onpointerleave=clear;
 b.oncontextmenu=e=>e.preventDefault();
 b.onclick=()=>{if(held){held=false;return;}inspect();};
 b.onkeydown=e=>{if(e.key==='Enter'&&e.shiftKey){e.preventDefault();edit();}};
 return b;
}
function boardShapeNav(root,k,r){
 const layout=data.boardVisuals?.[unit.id];
 if(!layout)return false;
 const u=sourceFor('Unit:'+unit.id),raw=u.raw, nodes=r.raw.panels||[];
 const byId=new Map(nodes.map((n,i)=>[n.panel_id,[n,i]]));
 const positions=Object.fromEntries(Object.entries(layout.positions).map(([id,[q,y]])=>[id,[(q+y/2)*100,y*87]]));
 const xs=Object.values(positions).map(x=>x[0]),ys=Object.values(positions).map(x=>x[1]);
 const minX=Math.min(...xs)-64,minY=Math.min(...ys)-60,height=Math.max(...ys)-minY+70,width=Math.max(...xs)-minX+64;
 const translate=id=>[positions[id][0]-minX,positions[id][1]-minY];
 const host=el('section',undefined,'panel native-board');
 if(copies[k])host.append(el('span','Linked TEST board','tag'));
 host.append(el('h2',unit.name+' · Ability Board'),el('p','Tap a node to inspect. Hold it to edit its TEST draft.','sub'));root.append(host);
 const actions=el('div',undefined,'bar board-actions'),viewport=el('div',undefined,'board-viewport');
 viewport.tabIndex=0;viewport.setAttribute('aria-label','Scrollable ability board');
 const frame=el('div',undefined,'board-frame'),layer=el('div',undefined,'board-layer');
 frame.append(layer);viewport.append(frame);host.append(actions,
   workbenchRecordRelationships('UnitAbilityBoard:'+r.id,{direction:'outgoing',template:Boolean(copies[k])}),viewport);
 const edgeSvg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 edgeSvg.setAttribute('class','board-edges');edgeSvg.setAttribute('viewBox','0 0 '+width+' '+height);
 edgeSvg.setAttribute('aria-hidden','true');
 for(const e of layout.edges){
   const line=document.createElementNS(edgeSvg.namespaceURI,'line');
   const [x1,y1]=translate(e.from),[x2,y2]=translate(e.to);
   for(const [k,v] of Object.entries({x1,y1,x2,y2}))line.setAttribute(k,v);
   line.dataset.lineId=e.id;line.dataset.endpoints=e.from+','+e.to;edgeSvg.append(line);
 }
 layer.append(edgeSvg);
 const center=el('div',undefined,'board-center'),art=formationPortrait(unit);
 if(art){art.className='board-portrait';art.alt=unit.name;center.append(art);}else center.append(el('strong',unit.name));
 const [cx,cy]=translate(0);center.style.left=cx+'px';center.style.top=cy+'px';layer.append(center);
 const tiles=el('div',undefined,'kit-nodes board-tiles');layer.append(tiles);
 const tools=el('div',undefined,'bar board-dock');
 host.append(tools);
 const bottom=el('div',undefined,'board-inspector');bottom.id='kitDetail';host.append(bottom);
 const boardTechnical=el('details');boardTechnical.append(el('summary','Board source'),el('p','Connections are from Tactician’s Line table; hex positions are reconstructed against the game reference.','sub'),
 el('code',data.boardVisualSource?.sha256||''));host.append(boardTechnical);
 let scale=1,selected=nodes[0]?.panel_id,lookup=Object.create(null),mode='board';
 const fit=()=>Math.min(1,Math.max(.55,(viewport.clientWidth-8)/width));
 function zoom(v){
   scale=Math.max(.55,Math.min(1.5,v));
   frame.style.width=Math.round(width*scale)+'px';frame.style.height=Math.round(height*scale)+'px';
   layer.style.width=width+'px';layer.style.height=height+'px';layer.style.transform='scale('+scale+')';
 }
 function pan(id){
   const pt=positions[id]?translate(id):[cx,cy];
   viewport.scrollTo({left:pt[0]*scale-viewport.clientWidth/2,top:pt[1]*scale-viewport.clientHeight*.34});
 }
 const lbNode=raw.limit?nodes.find(n=>sourceFor('Skill:'+n.value)?.raw.replace?.some(p=>p.skill_base===raw.limit&&p.skill_after!==raw.limit)):null;
 const mainMax=sourceFor('Job:'+raw.jobsets?.[0])?.raw.ranks?.length??null;
 function description(n,i){
   const vf=r.fields.find(f=>fieldsKey(f.path)===fieldsKey(['panels',i,'value']));
   const v=vf?kitVal(k,vf):n.value;const ref=v&&(copies[v]?v:['Skill','Buff'].map(t=>t+':'+v).find(a=>validScope(unit,a)));
   const item=ref?sourceFor(ref):null;
   const summary=item?recordPresentation(item):null;
   const lb=n.panel_id===lbNode?.panel_id;
   const label=lb?'Limit Burst Enhancement':summary?.name||(n.panel_effect_type===4?(Number.isInteger(n.ival)?'Max Lv. +'+n.ival:'Max Lv. Up'):'Grant not verified');
   const type=lb?'limit':n.panel_effect_type===4?'level':item?.table==='Buff'||n.panel_effect_type===3?'stat':item?.raw.slot===3?'support':item?.raw.slot===4?'reaction':'action';
   return {ref,label,type,summary};
 }
 const tileLabel=name=>name.replace(/\bEnhancement\b/g,'Upgrade');
 const byKind={stat:'◆',action:'✦',support:'✚',reaction:'↶',level:'↑',limit:'✶'};
 function inspect(n,i,edit=false,focus=false){
   mode='board';viewport.hidden=false;actions.hidden=false;
   selected=n.panel_id;for(const [id,b] of Object.entries(lookup))setPressed(b,Number(id)===selected);
   bottom.replaceChildren();
   const x=description(n,i);
   const h=el('h3',x.label);h.tabIndex=-1;bottom.append(h);
   if(x.summary?.description)bottom.append(el('p',displayEnglish(x.summary.description),'record-description'));
   const level=r.fields.find(f=>fieldsKey(f.path)===fieldsKey(['panels',i,'need_level']));
   const jp=r.fields.find(f=>fieldsKey(f.path)===fieldsKey(['panels',i,'jp']));
   const lv=level?kitVal(k,level):n.need_level, cost=jp?kitVal(k,jp):n.jp;
   const job=n.get_job??n.applicable_job,jobLabel=job===1?(Number.isInteger(mainMax)&&lv>mainMax?'EX main job':'Main job'):job===2?'Subjob 1':job===3?'Subjob 2':'Job not specified';
   const facts=el('div',undefined,'bar');
   if(Number.isInteger(lv))facts.append(el('span',jobLabel+' · Lv. '+lv,'tag'));
   if(Number.isInteger(cost))facts.append(el('span',cost+' JP','tag'));
   if(n.open_item_id)facts.append(el('span','Unlock material required','tag'));
   bottom.append(facts);
   const bar=el('div',undefined,'bar');
   if(x.ref)bar.append(button('Open '+x.label,()=>kitJump(x.ref)));
   const editBtn=button(edit?'Done editing':'Edit node',()=>inspect(n,i,!edit,true));bar.append(editBtn);bottom.append(bar);
   if(edit){
     const flds=r.fields.filter(f=>kitPath(f,'panels',i)).map(f=>({...f,name:({jp:'JP cost',value:'Granted ability or effect',need_level:'Required job level',unlock_value:'Additional unlock value'}[f.path[2]]||f.name)}));
     const grid=el('div',undefined,'kit-fields');bottom.append(grid);
     for(const f of flds)grid.append(kitField(k,f,true,()=>{const next=description(n,i);h.textContent=next.label;lookup[n.panel_id]?.querySelector('strong')?.replaceChildren(document.createTextNode(tileLabel(next.label)));}));
   }
   const details=el('details');details.append(el('summary','Technical details'),el('pre',JSON.stringify(n,null,2)));bottom.append(details);
   if(focus)editBtn.focus({preventScroll:true});
 }
 for(const [id,[n,i]] of byId){
   const x=description(n,i);
   const b=boardPress(button('',()=>{}),()=>inspect(n,i),()=>inspect(n,i,true,true));
   b.className='board-hex board-'+x.type;b.dataset.nodeId=id;
   b.setAttribute('aria-label','Node '+id);b.setAttribute('aria-description',x.label);
   b.title=x.label+(Number.isInteger(n.need_level)?' · Job Lv. '+n.need_level:'');
   const [a,z]=translate(id);b.style.left=a+'px';b.style.top=z+'px';b.append(el('span',byKind[x.type], 'board-hex-mark'),el('strong',tileLabel(x.label)));tiles.append(b);lookup[id]=b;
 }
 const search=el('input');search.type='search';search.placeholder='Find a node or ability';search.setAttribute('aria-label','Find a board node');
 const updateMatches=()=>{for(const [id,[n,i]] of byId){const b=lookup[id],name=description(n,i).label;
    b.classList.toggle('board-hex-muted',Boolean(search.value.trim())&&!matchQuery(name+' '+id,search.value));}};
 search.oninput=updateMatches;
 search.onkeydown=e=>{if(e.key==='Enter'){const hit=Object.values(lookup).find(b=>!b.classList.contains('board-hex-muted'));if(hit){const id=Number(hit.dataset.nodeId);pan(id);inspect(...byId.get(id));}}};
 actions.append(button('EX at the top',()=>pan(Object.entries(layout.positions).sort((a,b)=>a[1][1]-b[1][1])[0][0])),
 button('Main board',()=>pan(0)),button('Zoom out',()=>zoom(scale-.12)),button('Zoom in',()=>zoom(scale+.12)),button('Fit width',()=>zoom(fit())),search);
 if(lbNode)actions.append(button('LB enhancement',()=>{pan(lbNode.panel_id);inspect(...byId.get(lbNode.panel_id));}));
 function boardOverlay(which){
   mode=which;viewport.hidden=true;actions.hidden=true;bottom.replaceChildren();
   const head=el('header',undefined,'board-reference-head'),title=el('h3',which==='edit'?'Ability Edit':'Ability Set');
   head.append(title,button('Back to Board',()=>inspect(...byId.get(selected))));bottom.append(head);
   const wrap=el('div',undefined,'board-reference'),identity=el('aside',undefined,'board-id'),body=el('div',undefined,'board-reference-body');
   const portrait=formationPortrait(unit);if(portrait){portrait.className='board-set-portrait';identity.append(portrait);}
   identity.append(el('strong',effectiveTestUnitName(unit)),el('small','Lv. 140 browser draft'),el('h4','Raw unit stats'));
   const statgrid=el('div',undefined,'board-set-stats'),idx=(raw.status?.length||1)-1;
   const statRows=[['hp','HP'],['mp','TP'],['ap','AP'],['atk','ATK'],['mag','MAG'],['def','DEF'],['mnd','SPR'],['spd','AGI'],['dex','DEX'],['luk','Luck'],['mov','Move'],['jmp','Jump']];
   for(const [id,name] of statRows){
     const f=u.fields.find(x=>fieldsKey(x.path)===fieldsKey(['status',idx,id]));if(!f)continue;
     const edit=()=>{setKitSection('Stats');[...document.querySelectorAll('#kitDetail input[data-path]')].find(node=>node.dataset.path===fieldsKey(f.path))?.focus({preventScroll:true});};
     const b=boardPress(button('',()=>{}),()=>{status(name+' is raw unit data. Hold the row or use Open unit stats to edit.');},edit);
     b.append(el('span',name),el('strong',String(kitVal('Unit:'+unit.id,f))));statgrid.append(b);
   }
   identity.append(statgrid,button('Open unit stats',()=>setKitSection('Stats')));
   wrap.append(identity,body);bottom.append(wrap);
   const selection=el('div',undefined,'board-selection');
   const entry=(title,k,role)=>{
     const rec=sourceFor(k),b=button('',()=>{});b.className='board-entry';
     if(rec?.table==='Skill')b.append(abilityUnlockTags(rec));
     b.append(el('strong',title));
     if(role)b.append(el('small',role));
     const edit=()=>validScope(unit,k)&&kitJump(k);
     return boardPress(b,()=>{selection.replaceChildren(el('strong',title),button('Edit',edit));
       if(rec){const p=recordPresentation(rec);if(p.description)selection.append(el('p',displayEnglish(p.description),'sub'));}
     },edit);
   };
   const boardSkills=[...new Set(nodes.map(n=>n.value).filter(v=>sourceFor('Skill:'+v)))];
   const sk=id=>{const r=sourceFor('Skill:'+id);return [recordPresentation(r).name,'Skill:'+id,''];};
   const cap=(key,role)=>{const r=sourceFor(key);return [recordPresentation(r).name,key,role];};
   const put=(parent,title,rows)=>{
     if(!rows.length)return;const box=el('section');box.append(el('h4',title));
     for(const [label,key,role] of rows)box.append(entry(label,key,role));parent.append(box);
   };
   if(which==='set'){
     const cols=el('div',undefined,'board-set-columns'),left=el('div'),right=el('div');
     put(left,'Normal Attack',raw.atkskl?[sk(raw.atkskl)]:[]);
     const jobs=jobSlots(),main=jobs.find(x=>x.type==='ex')||jobs.find(x=>x.type==='base');
     put(left,'Main Ability',main?[cap(main.key,main.type==='ex'?'EX main job':'Main job')]:[]);
     put(left,'Sub Ability · available',jobs.filter(x=>x.type==='sub').map(j=>cap(j.key,j.role)));
     put(right,'Support · available',boardSkills.filter(id=>sourceFor('Skill:'+id).raw.slot===3).map(sk));
     put(right,'Reaction · available',boardSkills.filter(id=>sourceFor('Skill:'+id).raw.slot===4).map(sk));
     put(right,'Other',[...(raw.limit?[sk(raw.limit)]:[]),...(raw.mstskl||[]).map((id,i)=>['Master Ability '+(i+1),'Skill:'+id,''])]);
     cols.append(left,right);body.append(cols);
   }else{
     const sortWeight=id=>{
       if(id===raw.limit)return -100;
       const tile=nodes.find(n=>n.value===id);
       if(tile?.panel_effect_type===1&&tile.need_level===25)return -95;
       if(tile?.panel_effect_type===3)return -90;
       return abilityAbilityOrder(sourceFor('Skill:'+id));
     };
     const ids=[...new Set([raw.limit,...boardSkills,...(raw.mstskl||[])].filter(id=>id&&validScope(unit,'Skill:'+id)))].sort((a,b)=>sortWeight(a)-sortWeight(b));
     body.append(el('p','Tap a card to inspect it. Hold to edit the TEST record.','sub'));
     const grid=el('div',undefined,'board-edit-cards');
     for(const id of ids){const r=sourceFor('Skill:'+id);const card=entry(recordPresentation(r).name,'Skill:'+id,Number.isInteger(r.raw.cap)?'Max ability Lv. '+r.raw.cap:'Ability record');if(id===raw.limit)card.classList.add('board-edit-limit');grid.append(card);}
     body.append(grid);
   }
   body.append(selection);
 }
 tools.append(button('Ability Edit',()=>boardOverlay('edit')),button('Ability Set',()=>boardOverlay('set')));
 if(nodes.length)inspect(...byId.get(selected));
 zoom(1);
 requestAnimationFrame(()=>{viewport.scrollLeft=Math.max(0,cx*scale-viewport.clientWidth/2);});
 return true;
}

let effectTreePath=[];
const effectBase=k=>copies[k]?.source||k;
function effectRoots(){
 const v=variants[unit.id];
 const roots=[...new Set(unit.records.filter(k=>k.startsWith('Skill:')).map(k=>v?.kit[k]||k))];
 const asSlots=new Set(['Unit:'+unit.id,'UnitAbilityBoard:'+unit.id,...jobSlots().map(x=>x.key)]
   .flatMap(k=>sourceFor(k)?.links||[]));
 const attached=new Set(roots),nestedNames=new Set();
 for(const key of [...unit.records,...Object.keys(copies).filter(k=>copies[k].unit===unit.id)]){
   const r=sourceFor(key);if(r?.table!=='Buff'&&r?.table!=='SkillExc')continue;
   for(const e of effectOutgoing(key))if(sourceFor(e.to)?.table==='Skill')nestedNames.add(effectBase(e.to));
 }
 const top=roots.filter(k=>!nestedNames.has(effectBase(k))||asSlots.has(effectBase(k)));
 // Keep an entry point even for standalone extension trees with no rooted ability.
 return top.length?top:[...attached];
}
function effectOutgoing(k){
 const r=sourceFor(k);
 const targets=r?.table==='Skill'?['Buff','SkillExc']:r?.table==='Buff'?['Skill','SkillExc']:r?.table==='SkillExc'?['Buff','Skill','SkillExc']:[];
 return (r?.fields||[]).filter(f=>f.kind==='reference'&&targets.includes(f.target)).map(f=>{
   const id=kitVal(k,f);return {f,to:copies[id]?id:f.target+':'+id};
 }).filter(e=>validScope(unit,e.to));
}
// Reporting uses direct typed source links. The editor's dependency traversal
// remains separate so a nested TEST copy can still rewire its full ancestry.
function effectReportOwners(target){
 const r=sourceFor(target);if(!r)return [];
 const wanted=r.table==='Buff'?new Set(['s_buffs','t_buffs']):null;
 if(r.table==='BuffCustomCondition'){
   const buff='Buff:'+r.id;
   return sourceFor(buff)?.table==='Buff'?[buff]:[];
 }
 if(!wanted&&r.table!=='SkillExc')return [];
 const roots=unit.records.filter(k=>k.startsWith('Skill:')).map(k=>copies[target]?formRecord(k):k);
 return [...new Set(roots)].filter(k=>{
   if(wanted&&copies[k]&&scanAttachments(unit,k).good.some(x=>wanted.has(x.lane)&&x.to===target))return true;
   return effectOutgoing(k).some(({f,to})=>to===target&&(!wanted||wanted.has(f.path[0])));
 });
}
function effectHas(root,target,visited=new Set()){
 if(root===target)return true;
 if(visited.has(root))return false;
 visited.add(root);
 return effectOutgoing(root).some(e=>effectHas(e.to,target,visited));
}
function effectRouteCandidates(k){
 const chosen=effectTreePath[0],root=chosen&&(variants[unit.id]?.kit[effectBase(chosen)]||chosen);
 if(root&&effectTreePath.at(-1)===k&&effectRoots().includes(root)&&effectHas(root,k))return [root];
 return effectRoots().filter(x=>effectHas(x,k));
}
function effectCopyName(source){
 if(!data.copySuffixBlocks)return '';
 const record=data.records[source],blocked=new Set(data.copySuffixBlocks[source]||[]);
 const used=new Set(Object.values(copies).filter(c=>sourceFor(c.source)?.table===record.table).map(c=>c.iname).filter(Boolean));
 for(let n=1;n<=1000;n++){const name=record.id+n;if(!blocked.has(name)&&!used.has(name)&&!data.records[record.table+':'+name])return name;}
 return '';
}
function saveEffectField(k,f,value){
 if(copies[k]||value===kitVal(k,f))return {ok:stage(k,f.path,value),k};
 if(!variants[unit.id]||variants[unit.id].copyOnWrite){
   const source=effectBase(k),snapshot=testTargetState();
   const r=createSelectiveFork(unit,[source]);
   if(!r.ok)return {ok:false,error:r.error};
   const target=formRecord(source);
   if(!stage(target,f.path,value,false)){restoreTestTargetState(snapshot);return {ok:false,error:'The value was rejected. No TEST copy was kept.'};}
   pushTestUndo(snapshot);kitPick=target;
   effectTreePath=effectTreePath.map(x=>formRecord(effectBase(x)));
   return {ok:true,k:target,copied:true};
 }
 const roots=effectRouteCandidates(k);
 if(roots.length!==1)return {ok:false,error:roots.length?'Choose the specific ability branch in Effects before editing this shared effect.':'No verified editable link to this effect from an ability in the TEST kit. No copy or edit was made.'};
 if(!allowed(unit,k,f,value)||!allowedCombination(unit,k,sourceFor(k),f,value))return {ok:false};
 const root=roots[0],rootSource=effectBase(root),saved=JSON.stringify({draft,copies,variants,formation});
 const touched=new Map();
 const copyOf=x=>{
   if(copies[x])return x;
   if(touched.has(x))return touched.get(x);
   const name=effectCopyName(x),c=name&&cloneDraft(x,false,false);
   if(!c)throw Error('Could not create an identified TEST copy for this source link.');
   copies[c].iname=name;touched.set(x,c);return c;
 };
 try{
   let v=variants[unit.id];
   if(!v){v={key:copyOf('Unit:'+unit.id),level:140,kit:{}};variants[unit.id]=v;}
   if(!copies[v.key].iname){const name=effectCopyName('Unit:'+unit.id);if(!name)throw Error('TEST unit name could not be allocated.');copies[v.key].iname=name;}
   // Snapshot the dependency branch before rewiring it. Match every reference
   // to the same leaf in the selected ability, including mirrored extension links.
   const plan=new Map();
   function visit(x,ancestors){
     if(x===k||plan.has(x))return;
     const path=new Set([...ancestors,x]);
     const edges=effectOutgoing(x).filter(e=>!path.has(e.to)&&effectHas(e.to,k,new Set(path)));
     plan.set(x,edges);
     for(const e of edges)visit(e.to,path);
   }
   visit(root,new Set());
   const leaf=copyOf(k);
   if(!stage(leaf,f.path,value,false))throw Error('The value cannot be applied to this TEST copy.');
   for(const [parent,edges] of plan)for(const {f,to} of edges){
     const owner=copyOf(parent),target=copyOf(to);
     if(!stage(owner,f.path,target,false))throw Error('A dependent assignment failed validation. No partial link was kept.');
     expectTestEdge(v,owner,f,target);
   }
   const newRoot=copyOf(root);v.kit[rootSource]=newRoot;expectTestBinding(v,rootSource,newRoot);
   if(newRoot===leaf)throw Error('No separate ability-to-effect link was found.');
   pushTestUndo(saved);
   const find=(x,seen)=>{
     if(x===leaf)return [x];
     if(seen.has(x))return null;
     const next=new Set([...seen,x]);
     for(const e of effectOutgoing(x)){const path=find(e.to,next);if(path)return [x,...path];}
     return null;
   };
   effectTreePath=find(newRoot,new Set())||[];
   kitPick=leaf;kitQuery='';return {ok:true,k:leaf,copied:true};
 }catch(e){
   ({draft,copies,variants,formation}=JSON.parse(saved));return {ok:false,error:e.message};
 }
}

function privateRecoveryQuery(term){
  const patterns=[
    ['healback',/\b(?:heal ?backs?|heal(?:ing)? (?:(?:when|after)(?: you(?: re| are)?| being| getting)? (?:hit|attacked|taking damage)|on being (?:hit|attacked))|hp recover(?:y)? (?:when|on|after)(?: taking)? (?:damage|being hit|hit)|recover(?:s|ing)? hp when (?:hit|attacked|taking damage))\b/],
    ['absorb',/\b(?:hp absorb(?:s|ed|ption)?|life ?steal|heal(?:s|ing)? on hits?|heal(?:s|ing)? when (?:you )?land(?:ing)? a hit)\b/]
  ];
  for(const [tag,re] of patterns){
    const match=term.match(re);
    if(match)return {tag,words:term.replace(re,' ').trim().split(/\s+/).filter(Boolean)};
  }
  return null;
}

function recoveryTagsFor(k){
 const r=sourceFor(k);
 return r?data.recoverySearch?.[r.table]?.[r.id]:null;
}
function drawEffectTree(host,rows,query,select){
 const recovery=privateRecoveryQuery(normalize(query));
 const effectKeys=new Set(rows.map(([k])=>k)), hasQuery=Boolean(query.trim());
 const tree=el('div',undefined,'effect-tree');host.append(tree);
 const style=el('style');style.textContent='.effect-tree .effect-tree-heading{margin:.55rem 0 .18rem;padding:3px 6px;background:#463b2e;border-radius:4px}.effect-tree details.effect-tree-branch{padding:0;margin:0;border-bottom:1px solid #66513a55}.effect-tree details.effect-tree-branch>summary{padding:6px 5px;min-height:28px;box-sizing:border-box;line-height:1.35}@media(max-width:600px){.effect-tree details.effect-tree-branch>summary{min-height:44px;display:list-item;align-content:center}}';tree.append(style);
 const roots=effectRoots().map(k=>[k,sourceFor(k)]).filter(([k,r])=>r?.table==='Skill'&&visibleAbilityReference(k));
 roots.sort(([,a],[,b])=>abilityAbilityOrder(a)-abilityAbilityOrder(b)||
   recordPresentation(a).name.localeCompare(recordPresentation(b).name,'en')||a.id.localeCompare(b.id));
 const families=new Map(unitDossierSourceRows(unit).filter(f=>f.versions.length).flatMap(f=>[f.id,...f.versions].map(id=>[id,f])));
 const stagedLinks=(k,r)=>{
   const out=new Set(r.links||[]);
   for(const f of r.fields.filter(f=>f.kind==='reference')){
     const after=kitVal(k,f);if(after===f.before)continue;
     const ref=id=>copies[id]?id:f.target+':'+id;
     if(f.before&&!r.fields.some(peer=>peer!==f&&peer.kind==='reference'&&peer.target===f.target&&kitVal(k,peer)===f.before))out.delete(ref(f.before));
     if(after)out.add(ref(after));
   }
   if(r.table==='Skill'&&copies[k]){
     const rem=copies[k].effectRemoval;
     if(rem&&validEffectRemoval(unit,k))out.delete('Buff:'+rem.before);
     for(const a of scanAttachments(unit,k).good){
       if(a.lane==='replace')out.delete('Buff:'+a.from);
       out.add(a.to);
     }
   }
   return [...out].filter(to=>effectKeys.has(to)||(r.table!=='Skill'&&sourceFor(to)?.table==='Skill'&&effectOutgoing(k).some(e=>e.to===to)));
 };
 // A buff referenced both by the ability and by its extension is shown once
 // under the extension. Keep both paths if they form a cycle.
 const nextFor=k=>stagedLinks(k,sourceFor(k));
 function reaches(start,target,seen){
   if(start===target)return true;
   if(seen.has(start))return false;
   seen.add(start);return nextFor(start).some(k=>reaches(k,target,seen));
 }
 function treeChildren(k,r){
   const direct=stagedLinks(k,r);
   return direct.filter(child=>!direct.some(peer=>peer!==child&&reaches(peer,child,new Set([k]))&&!reaches(child,peer,new Set([k]))));
 }
 const covered=new Set();
 const match=(k,r,trail=[])=>{
   if(recovery){
     const label=recoveryTagsFor(k)?.[recovery.tag];
     if(!label)return false;
     const hay=normalize([label,r.name,r.id,unit.name,...trail.map(x=>sourceFor(x)?.name)].join(' '));
     return recovery.words.every(w=>hay.includes(w));
   }
   return matchQuery([recordPresentation(r).name,recordPresentation(r).description,r.id,r.table,copies[k]?.iname,...(r.table==='Buff'?effectLanes(r).map(n=>effectLaneName(r,n)):[])].join(' '),query);
 };
 function branch(k,seen,parentMatch){
   if(seen.has(k))return null;
   const r=sourceFor(k),path=new Set([...seen,k]);covered.add(k);
   const own=(!recovery&&parentMatch)||match(k,r,[...seen]);
   const children=treeChildren(k,r).map(next=>branch(next,path,own)).filter(Boolean);
   return own||children.length?{k,path:[...path],children,recoveryLabel:recovery&&own?recoveryTagsFor(k)?.[recovery.tag]:null}:null;
 }
 function node(entry){
   const li=el('li'),r=sourceFor(entry.k),p=recordPresentation(r),copy=copies[entry.k];
   if(entry.upgrade||entry.openAbility){
     const pick=button(entry.label,()=>kitJump(entry.k));
     if(entry.upgrade)pick.dataset.effectUpgrade='';
     else pick.dataset.recoveryAbility=entry.k;
     li.append(pick);return li;
   }
   if(r.table==='Skill'){
     if(entry.recoveryLabel){
       const skill=button(p.name+' · '+entry.recoveryLabel,()=>kitJump(entry.k));skill.dataset.recoveryAbility=entry.k;li.append(skill);
     }else li.append(el('strong',p.name,'effect-linked-action'));if(entry.children.length){const ul=el('ul');ul.append(...entry.children.map(node));li.append(ul);}return li;}
   const pick=button('',()=>select(entry.k,entry.path));pick.dataset.kitRecord=entry.k;
   const family=effectFamilyLabel(r),direct=directEffectsWithUpgrade(entry.k,entry.path.at(-2)).length>0;
   pick.title=direct?(exactRecordText(r,'Expr')||p.context):p.description||p.context;setPressed(pick,entry.k===kitPick);
   pick.append(el('strong',entry.recoveryLabel||(direct?'Direct effects: ':'')+(family||p.name)));if(copy)pick.append(el('small','TEST copy'));
   li.append(pick);if(entry.children.length){const ul=el('ul');ul.append(...entry.children.map(node));li.append(ul);}
   return li;
 }
 const group=(label,children,open)=>{
   if(!children.length)return;
   const block=el('details',undefined,'effect-tree-branch');block.open=open;
   const ul=el('ul');ul.append(...children.map(node));block.append(el('summary',label),ul);tree.append(block);
 };
 const groups=[];
 for(const [k,r] of roots){
   const own=match(k,r);
   const children=treeChildren(k,r).map(to=>branch(to,new Set([k]),own)).filter(Boolean);
   if(recovery&&own&&!children.length){
     const label=recoveryTagsFor(k)[recovery.tag];
     children.push({k,label:label+' · Open ability',openAbility:true,children:[]});
   }
   for(const pair of recovery?[]:upgradePairs(k,r)){
     const from=pair.before?kitVal(k,pair.before):pair.sourceBefore,to=pair.after?kitVal(k,pair.after):pair.sourceAfter;
     const a=copies[from]?from:'Skill:'+from,b=copies[to]?to:'Skill:'+to;
     if(!validScope(unit,a)||!validScope(unit,b))continue;
     const label='Ability upgrade: '+recordPresentation(sourceFor(a)).name+' → '+recordPresentation(sourceFor(b)).name;
     if(!hasQuery||matchQuery(label,query)||normalize(query)===normalize(r.id))
       children.push({k,label,upgrade:true,children:[]});
   }
   const family=families.get(r.id);
   const role=family?(r.id===family.id?'Active':family.versions[0]===r.id?'Base':'Earlier version'):'';
   if(children.length)groups.push([recordPresentation(r).name+(role?' · '+role:''),children,abilityAbilityOrder(r)]);
 }
 const contains=(n,k)=>n.k===k||n.children.some(c=>contains(c,k));
 const firstSelected=groups.findIndex(([,children])=>children.some(c=>contains(c,kitPick)));
 let previousOrder;
 groups.forEach(([label,children,order],i)=>{
   if(previousOrder!==order){tree.append(el('h4',abilitySectionName(order)||'Other linked abilities','effect-tree-heading'));previousOrder=order;}
   group(label,children,hasQuery||i===firstSelected);
 });
 const other=[];
 for(const [k] of rows.filter(([k])=>!covered.has(k)).sort(([a],[b])=>Number(copies[b]!=null)-Number(copies[a]!=null))){
   if(covered.has(k))continue;const entry=branch(k,new Set(),false);if(entry)other.push(entry);
 }
 group('Other effects / unassigned TEST copies',other,hasQuery||other.some(n=>contains(n,kitPick)));
 if(recovery)tree.prepend(el('p',recovery.tag==='healback'?'Healback: HP recovery in response to being hit.':'HP Absorb: healing from damage you deal.','sub'));
 if(!groups.length&&!other.length)tree.append(el('p',recovery?'No matching effects in this unit’s Launcher kit.':'No matching effects.','sub'));
}


const allEffectRecordKinds=new Set(['Skill','Buff','SkillExc','BuffCustomCondition']);
function allWorkbenchEffectMatches(query){
 const term=normalize(query),mechanic=privateRecoveryQuery(term),out=[];
 if(!term)return out;
 for(const u of data.units){
   const scope=new Set(u.records);
   for(const k of scope){
     const r=data.records[k];if(!r||!allEffectRecordKinds.has(r.table))continue;
     if(mechanic){
       // One result per unit and native ability. Open the verified recovery
       // effect if it is a separate record, or the ability for intrinsic HP Absorb.
       const entry=r.table==='Skill'&&data.recoverySearch?.Skill?.[r.id],reason=entry?.[mechanic.tag];
       if(!reason)continue;
       const hay=normalize([r.name,u.name,r.id,reason,...entry[mechanic.tag+'Earlier']||[]].join(' '));
       if(!mechanic.words.every(w=>hay.includes(w)))continue;
       const effect=r.links.find(key=>scope.has(key)&&data.recoverySearch?.Buff?.[data.records[key]?.id]?.[mechanic.tag]);
       out.push({u,key:effect||k,name:r.name,reason,kind:effect?'Effect':'Ability',rank:0,owner:effect?k:null});continue;
     }
     const p=recordPresentation(r,u),family=effectFamilyLabel(r),kind=recordTypeNames[r.table];
     const name=family&&r.table==='Buff'?family+' · '+p.name:p.name;
     if(!matchQuery([name,u.name,r.id,kind,p.description].join(' '),query))continue;
     const title=normalize(p.name),rank=title===term?0:title.startsWith(term)?1:2;
     out.push({u,key:k,name,reason:'',kind,rank});
   }
 }
 return out.sort((a,b)=>a.rank-b.rank||a.name.localeCompare(b.name,'en')||a.u.name.localeCompare(b.u.name,'en')||a.key.localeCompare(b.key,'en'));
}
function openAllWorkbenchResult(result){
 if(!result.u.records.includes(result.key)||!data.records[result.key])return;
 if(unit.id!==result.u.id)chooseUnit(result.u);
 searchedRecordReveal={unit:result.u.id,key:result.key};
 kitJump(result.key);
 if(result.owner){
   effectTreePath=[result.owner,result.key];
   paint();$('#kitDetail h2')?.focus({preventScroll:true});
 }
}
const dossierCategories=['Supports','Buffs','Active Abilities','Reactions','Equipment','Record editor'];
const dossierDamageTypes={0:'No category (0)',1:'Slash',2:'Pierce',3:'Strike',4:'Missile',5:'Magic'};
const dossierElements={0:'Non-elemental',1:'Fire',2:'Ice',3:'Wind',4:'Earth',5:'Lightning',6:'Water',7:'Light',8:'Dark'};
function unitDossierSourceRows(u,material,byIname,showTest=true){
 const raw=data.records['Unit:'+u.id].raw,scope=new Set(u.records);
 const board=data.records['UnitAbilityBoard:'+u.id]?.raw.panels||[];
 const resolvedBoard=material?.['UnitAbilityBoard:'+copies[variants[u.id]?.key]?.iname]?.panels||board;
 const resolvedPanels=new Map(resolvedBoard.map(p=>[p.panel_id,p]));
 const skills=new Map(),{latest,families,versionRoutes}=workbenchUpgradeResolver(data,u);
 const add=(id,group,level=0,assignedCopy='')=>{
   if((assignedCopy||scope.has('Skill:'+id))&&!skills.has(assignedCopy||id))
     skills.set(assignedCopy||id,{id,group,level,assignedCopy});
 };
 add(raw.atkskl,0);
 for(const panel of board){
   const src=data.records['Skill:'+panel.value];
   if(panel.panel_effect_type!==1||!src||src.raw.slot===9)continue;
   const effective=resolvedPanels.get(panel.panel_id)?.value||panel.value;
   const explicit=effective!==panel.value&&byIname?.get('Skill:'+effective),source=sourceFor(explicit);
   // A copy of this same source is an edit, not a new assignment; preserve its normal upgrade chain.
   const replacement=explicit&&(source?.id!==panel.value||copies[explicit]?.externalSkillFor?.panel===panel.panel_id);
   const id=replacement?source.id:latest(data.records['Skill:'+effective]?effective:panel.value);
   const r=data.records['Skill:'+id],job=panel.get_job??panel.applicable_job;
   if(![1,2,3].includes(job)||!r)continue;
   const testProfile=material?.['Unit:'+copies[variants[u.id]?.key]?.iname];
   const dreamSet=material?.['UnitExStarSkillSet:'+testProfile?.ex_star?.skill_set_id];
   const finalAuthored=showTest&&!replacement?(resolvedAuthoredMastery(u,'Skill:'+id,material,testProfile?.mstskl?.length||0)||resolvedAuthoredDream(u,'Skill:'+id,material,dreamSet?.skills?.length||0)||
     resolvedAuthoredEX(u,'Skill:'+id,material,new Set(resolvedBoard.map(x=>x.panel_id)))):'';
   add(id,job===1?(r.raw.slot===2?2:0):job===2?1:3,panel.need_level??0,finalAuthored||(replacement?explicit:''));
 }
 if(raw.limit)add(latest(raw.limit),4,0);
 return [...skills.values()].map(v=>{
   const key='Skill:'+v.id,r=data.records[key],d=r.raw;
   const localized=r.fields.find(f=>f.kind==='text'&&f.path[1]?.endsWith('Expr'));
   const displayKey=v.assignedCopy||(showTest&&![1,3].includes(v.group)?formRecord(key):key);
   const description=localized?(showTest?kitVal(displayKey,localized):localized.before):'';
   const attack=v.id===raw.atkskl||v.group===4||[2,3].includes(d.eff_type)||d.eff_type===5&&[1,11,12].includes(d.target)
     ||d.eff_type===10&&/\brecovers? HP\b/i.test(description)||/\bdeals?\b[^.]*\b(?:Dmg|damage)\b/i.test(description);
   const tab=d.slot===3&&d.type===3?'Supports':d.slot===4&&d.type===2?'Reactions':attack?'Active Abilities':'Buffs';
   return {...v,key,r,tab,description,displayName:effectiveSkillText(u,displayKey,copies[displayKey]?.externalSkillFor?.upgradeBase?sourceFor(displayKey):r,'Name'),versions:families.get(v.id)||[],versionRoute:versionRoutes.get(v.id)||[]};
 }).sort((a,b)=>a.group-b.group||(a.id===raw.atkskl?-1:b.id===raw.atkskl?1:0)||a.level-b.level||(a.r.name||a.r.id).localeCompare(b.r.name||b.r.id,'en'));
}
function unitDossierChips(entry,showTest,resolvedMaterial){
 const key=entry.assignedCopy||(showTest&&![1,3].includes(entry.group)?formRecord(entry.key):entry.key);
 const record=copies[key]?.externalSkillFor?.upgradeBase?sourceFor(key):entry.r;
 const chips=abilityRecordChips(key,record,{description:entry.description,original:!showTest,resolvedMaterial});
 const raw=showTest&&resolvedMaterial?.['Skill:'+copies[key]?.iname]||record.raw;
 // Match Formation's attackTagSpecs / archiveAttackCardFacts: compact attack
 // identity, potency, speed, accuracy, hit count, uses, type and costs.
 const keep=new Set(['element','cast','damage','fixed-damage','uses','ap','tp','type']);
 for(const chip of [...chips.children]){
   const kind=chip.dataset.chip,text=chip.textContent;
   const allowed=keep.has(kind)||kind==='heal'&&/^Heal [0-9]+%$/.test(text)||kind==='scaling'&&/^(ATK|MAG)-based$/.test(text)||
      kind==='move-hit'&&raw.hit>0&&raw.hit<=100;
   if(!allowed)chip.remove();
 }
 const add=(text,kind)=>{const chip=el('span',text,'unit-dossier-chip');chip.dataset.chip=kind;chips.append(chip);};
 if(raw.pierce===1)add('Piercing','piercing');
 if([2,3].includes(raw.eff_type)&&raw.combo_num>1)add(raw.combo_num+' hits','hits');
 if(raw.hp_cost>0)add('HP cost '+raw.hp_cost,'hp');
 const targetScale=(raw.strength||[]).find(x=>x.type===75&&x.dst===0&&[0,1].includes(x.formula)&&x.val1>0);
 if(targetScale&&[2,3].includes(raw.eff_type))add(targetScale.formula===1?'Fewer targets':'More targets','scaling');
 for(const chip of chips.querySelectorAll('[data-chip="move-hit"]'))if(raw.hit>0&&raw.hit<100&&!/Accuracy/i.test(chip.textContent))chip.textContent='High Accuracy';
 // Retain the standard Formation metric order. Keep the icon next to the title.
 const order={element:-2,heal:-1,cast:0,damage:1,'fixed-damage':1,uses:2,hits:3,'move-hit':4,piercing:5,scaling:6,hp:7,type:8,ap:9,tp:10};
 [...chips.children].sort((a,b)=>(order[a.dataset.chip]??99)-(order[b.dataset.chip]??99)).forEach(x=>chips.append(x));
 return chips;
}
function abilityRecordChips(key,r,{description,pending,u=unit,original=false,resolvedMaterial}={}){
 const d={...r.raw},chip=el('span',undefined,'unit-dossier-chips');
 const lookup=f=>{
   if(original)return f.before;
   const value=pending?.get(fieldsKey(f.path))?.value;
   if(f.kind==='reference'&&typeof value==='string')return value;
   if(Number.isSafeInteger(value)&&(f.kind==='choice'?f.choices.includes(value):Number.isFinite(f.min)&&value>=f.min&&value<=f.max))return value;
   return forkValue(u,key,f);
 };
 for(const f of r.fields){
   if(!f.hitTakenRamp&&!f.nativeCounter&&f.path.length===1&&typeof f.before==='number')d[f.path[0]]=lookup(f);
   if(f.path[0]===castTempoPath&&!original){
     const value=pending?.get(fieldsKey(f.path))?.value??forkValue(u,key,f);
     if(value!==f.before)applyWorkbenchCast(d,JSON.parse(value));
   }
   if(f.path[0]===specialScalingPath&&!original){
     const value=pending?.get(fieldsKey(f.path))?.value??forkValue(u,key,f);
     if(value!==f.before&&validSpecialScaling(r,f,value)){
       const shape=JSON.parse(value);
       applySpecialBasis(d,shape);
     }
   }
   if(f.path[0]===damageElementPath&&!original){
     const value=pending?.get(fieldsKey(f.path))?.value??forkValue(u,key,f);
     if(f.choices.some(o=>o.value===value))applyWorkbenchElement(d,value);
   }
   if(f.nativeAbilityPreset&&!original){
     const value=pending?.get(fieldsKey(f.path))?.value??forkValue(u,key,f);
     if(f.choices.some(x=>x.value===value))Object.assign(d,JSON.parse(value));
   }
 }
 if(!original){
   const cap=r.fields.find(f=>f.path[0]===hitTakenCapPath),bonus=r.fields.find(f=>f.path[0]===hitTakenBonusPath);
   if(cap&&bonus)workbenchSetHitTaken(d,lookup(cap),lookup(bonus));
   for(const key of Object.keys(nativeDirectCounters)){
     const fields=r.fields.filter(f=>f.nativeCounter===key);
     if(fields.length===2)workbenchSetCounter(d,key,lookup(fields[0]),lookup(fields[1]));
   }
 }
 if(description===undefined){const expr=r.fields.find(f=>f.kind==='text'&&f.path[1]?.endsWith('Expr'));description=expr?(original?expr.before:(pending?.get(fieldsKey(expr.path))?.value??forkValue(u,key,expr))):'';}
 const add=(text,kind,placement)=>{if(text){const x=el('span',text,'unit-dossier-chip');x.dataset.chip=kind;if(placement){x.dataset.chipPlacement=placement;chip.prepend(x);}else chip.append(x);}};
 const modifier=workbenchDamageModifier(d),dmg=modifier!==null;
 // Match Unit Browser: archiveAttackCardFacts (worker/mastery-report.js)
 // resolves primary element from the acting unit; attackElementTags (worker/index.js)
 // emits all distinct explicit codes and draws icons only for real elements.
 const damageElements=d.elem_pri===1?data.records['Unit:'+u.id]?.raw.elem:d.elem;
 // The reference's element eligibility is broader than the DMG badge:
 // fixed-stat damage and AP/TP drains can still carry recorded damage elements.
 const hasArchiveAttackModifier=[2,3].includes(d.eff_type)&&Number.isFinite(d.eff_val1??d.eff_val);
 if(hasArchiveAttackModifier&&Array.isArray(damageElements)){
   for(const code of new Set(damageElements)){
     if(!Number.isInteger(code)||!Object.hasOwn(dossierElements,code))continue;
     const name=dossierElements[code],tag=el('span',name,'unit-dossier-chip');
     tag.dataset.chip='element';tag.title=(d.elem_pri===1?'Unit element · ':'Fixed element · ')+name;
     if(code!==0){
       const icon=el('img');icon.src='/art/'+name.toLowerCase()+'_32.webp';
       icon.alt='';icon.width=16;icon.height=16;tag.prepend(icon);
     }
     chip.append(tag);
   }
 }
 if([1,2,3].includes(d.ct_type)&&Number.isFinite(d.ct_spd1)&&d.ct_spd1>0)add(workbenchCastName(d.ct_type)+' '+d.ct_spd1,'cast');
 if(d.atk_base===100)add(formatFixedDamage(d.eff_val1),'fixed-damage');
 else if(dmg&&!nativeSpecialScalingBases[d.atk_base])add('DMG '+modifier+'%','damage');
 if(Number.isSafeInteger(d.hp_bonus)&&d.hp_bonus>0)add('Missing HP: up to +'+d.hp_bonus+' modifier','missing-hp-scaling');
 const hitTaken=workbenchHitTaken(d);
 if(hitTaken?.val1>0)add('Hits taken: up to +'+hitTaken.rate1+' modifier / '+hitTaken.val1+' hits','hit-taken-scaling');
 for(const [key,shape] of Object.entries(nativeDirectCounters)){
   const v=workbenchCounter(d,key);if(!v)continue;
   add(shape.label+': '+(shape.per?'+'+v.rate1+' per (max '+v.val1+')':'up to +'+v.rate1+' / '+v.val1),'native-counter-'+key);
 }
 if(d.bbrk)add('Barrier break · '+barrierBreakNames[d.bbrk],'barrier-break');
 for(const [label,kind] of nativeAbilityMechanicFacts(d,description))add(label,kind);
 const cleanse=healingCleanseField(r);
 if(cleanse&&!original){
   const selected=pending?.get(fieldsKey(cleanse.path))?.value??forkValue(u,key,cleanse);
   if(cleanse.choices.some(x=>x.value===selected))for(const id of JSON.parse(selected)){
     const x=healingCleanseSource(id);
     const owned=(copies[key]||copies[variants[u.id]?.kit[key]])?.ownedCleanses?.[id];
     add(x.custom?'Clears '+(owned?.label||x.label):x.family==='debuff'?'Clears stat and damage debuffs':'Clears '+x.label,'cleanse');
     chip.lastElementChild.dataset.cleanseFamily=x.family;
   }
 }
 if(d.eff_type===10&&d.timing===0){
   const fork=original?null:(copies[key]||copies[variants[u.id]?.kit[key]]);
   // The dossier already resolved the unit for this render. Standalone
   // editors/review still resolve on demand, never from a shared cache.
   const material=fork?(resolvedMaterial===undefined?materializeFullFork(u):resolvedMaterial):null;
   const action=material?.['Skill:'+fork?.iname]||r.raw;
   const heal=[...new Set([...(action.s_buffs||[]),...(action.t_buffs||[])])].flatMap(id=>{
     const raw=material?.['Buff:'+id]||data.records['Buff:'+id]?.raw;
     if(!raw||raw.timing!==2||raw.chktiming!==1||raw.chktgt||raw.turn||raw.conds?.length||raw.continues?.length||
       (raw.rate!=null&&raw.rate!==100)||data.records['BuffCustomCondition:'+id]||material?.['BuffCustomCondition:'+id])return [];
     return effectLanes({raw}).flatMap(n=>raw['type'+n]===1&&raw['calc'+n]===12&&!raw['id'+n]&&
       Number.isSafeInteger(raw['val'+n+'1'])&&raw['val'+n+'1']>0?[raw['val'+n+'1']]:[]);
   });
   if(heal.length===1)add('Heal '+heal[0]+'%','heal','title');
 }
 const tags=data.recoverySearch?.Skill?.[r.id];
 if(tags?.absorb&&!nativeSpecialScalingBases[d.atk_base])add('HP Absorb','heal');
 if([1,3].includes(d.atk_base)&&[1,2].includes(d.eff_dst)&&hasArchiveAttackModifier)
   add((d.atk_base===1?'ATK':'MAG')+'-based '+(d.eff_dst===1?'TP':'AP')+(d.eff_type===3?' absorption':' damage'),'scaling');
 if(tags?.healback)add('Healback','heal');
 if(Number.isInteger(d.count)&&d.count>0)add(d.count+(d.count===1?' use':' uses'),'uses');
 if(dmg&&d.atk_base===1)add('ATK-based','scaling');
 if(dmg&&d.atk_base===3)add('MAG-based','scaling');
 const specialSummary=nativeSpecialScalingSummary(d);
 if(specialSummary&&d.atk_base!==100)add(specialRankText(d),'special-scaling');
 if(hasArchiveAttackModifier&&pending&&!chip.querySelector('[data-chip="element"]'))add('Element unset','element');
 if(hasArchiveAttackModifier&&(d.atk_det>0||pending||d.atk_det!==r.raw.atk_det))add(dossierDamageTypes[d.atk_det],'type');
 if(Number.isInteger(d.cost_ap)&&d.cost_ap>0)add(d.cost_ap+' AP','ap');
 if(Number.isInteger(d.cost_mp)&&d.cost_mp>0)add(d.cost_mp+' TP','tp');
 return chip;
}

function replacementTemplates(u,owner,f){
 const r=data.records[owner],lane=f?.path[0],graph=forkGraph(u);
 if(r?.table!=='Skill'||f?.target!=='Buff'||!['s_buffs','t_buffs'].includes(lane)||!graph.has(owner))return [];
 const already=new Set([...(r.raw.s_buffs||[]),...(r.raw.t_buffs||[])]);
 return refOptions(u,f,owner).filter(o=>{
   const source='Buff:'+o.id,b=data.records[source],pair=pairedCondition(b);
   return b&&!already.has(o.id)&&graph.has(source)&&!b.missing?.length&&(!pair?.required||pair.companion)&&
     b.incoming?.some(k=>{const other=data.records[k];return graph.has(k)&&other?.table==='Skill'&&
       other.raw.type===r.raw.type&&other.raw.target===r.raw.target&&other.raw[lane]?.includes(o.id);});
 });
}
function validReplacementCopy(u,c){
 if(!u||c?.unit!==u.id||!c.effectSlotFor||!Array.isArray(c.effectSlotFor.path))return false;
 const {owner,path,ownerIname}=c.effectSlotFor,r=data.records[owner],f=r?.fields.find(x=>fieldsKey(x.path)===fieldsKey(path));
 const bound=ownerIname&&boundEffectOwner(u,owner,ownerIname);
 if(ownerIname&&!bound)return false;
 const original=f&&abilityEffectReference(u,owner,path[0],path[1],Boolean(bound))===f&&c.source==='Buff:'+f.before;
  return Boolean(f&&(original||!ownerIname&&replacementTemplates(u,owner,f).some(x=>'Buff:'+x.id===c.source))&&typeof c.iname==='string'&&
   c.iname.startsWith(f.before)&&new RegExp('^[1-9]\\d*$').test(c.iname.slice(f.before.length))&&
   !data.copySuffixBlocks?.['Buff:'+f.before]?.includes(c.iname)&&!data.records['Buff:'+c.iname]);
}
// Exact native slot binding. Do not add the isolated Buff to the unit-wide TEST kit map.
function abilityEffectReference(u,owner,lane,slot,bound=false){
  const r=data.records[owner];
  const f=r?.fields.find(x=>x.kind==='reference'&&x.target==='Buff'&&x.path.length===2&&x.path[0]===lane&&x.path[1]===slot);
  const edge=f&&forkGraph(u).get(owner)?.paths.get(fieldsKey(f.path));
  return r?.table==='Skill'&&['s_buffs','t_buffs'].includes(lane)&&Number.isSafeInteger(slot)&&
    f&&r.raw[lane]?.[slot]===f.before&&((edge&&!edge.shared&&edge.target==='Buff:'+f.before)||(bound&&data.records['Buff:'+f.before]?.table==='Buff'))?f:null;
}
function privateAbilityEffect(u,owner,priorKey,lane,slot){
  const parent=copies[owner],bound=Boolean(parent?.externalSkillFor&&validForeignAbilityCopy(u,parent)),f=abilityEffectReference(u,parent?.source,lane,slot,bound),source=f&&'Buff:'+f.before;
  if(!f||!isTestTarget(u,owner))return '';
  const effective=forkValue(u,owner,f),resolved=copies[effective]?effective:'Buff:'+effective;
  if(resolved!==priorKey)return '';
  const owned=copies[priorKey]?.effectSlotFor;
  if(owned)return validReplacementCopy(u,copies[priorKey])&&owned.owner===parent.source&&(!bound||owned.ownerIname===parent.iname)&&fieldsKey(owned.path)===fieldsKey(f.path)?priorKey:'';
  if((copies[priorKey]?.source||priorKey)!==source||Object.keys(copies).length>=MAX_TEST_RECORDS)return '';
  const iname=effectCopyName(source),pair=pairedCondition(data.records[source],draft[entryKey(u.id,priorKey,['$trigger'])]?.after);
  if(!iname||pair?.invalid||pair?.required&&!pair.companion)return '';
  const key='copy:'+(Math.max(0,...Object.keys(copies).map(x=>Number(x.slice(5))))+1);
  copies[key]={unit:u.id,source,iname,effectSlotFor:{owner:parent.source,path:f.path,...(bound?{ownerIname:parent.iname}:{})}};
  syncConditionPair(key);
  for(const d of Object.values(draft).filter(d=>d.unit===u.id&&d.key===priorKey))
    if(!stage(key,d.path,d.after,false))return '';
  if(!stage(owner,f.path,key,false))return '';
  expectTestEdge(variants[u.id],owner,f,key);
  return key;
}
function showReplaceInheritedEffect(source,origin,reopen){
 const u=unit,r=data.records[source],target=formRecord(source);
 const fields=r.fields.filter(f=>f.kind==='reference'&&f.target==='Buff'&&['s_buffs','t_buffs'].includes(f.path[0])&&
   kitVal(target,f)===f.before&&replacementTemplates(u,source,f).length);
 const d=el('dialog',undefined,'test-edit-popup'),title=el('h2','Replace one inherited effect');
 title.id='replace-inherited-title';d.setAttribute('aria-labelledby',title.id);
 const head=el('header',undefined,'test-edit-head'),back=button('Cancel',()=>{d.close();reopen();});head.append(title,back);
 const body=el('div',undefined,'test-edit-body'),slot=el('select'),donor=el('select'),slotLabel=el('label','Inherited effect slot'),donorLabel=el('label','Replacement template');
 slotLabel.append(slot);donorLabel.append(donor);
 const preview=el('p','','sub'),result=el('p','','test-edit-feedback');result.setAttribute('role','status');
 const placeholder=(select,label)=>{const p=el('option',label);p.value='';select.append(p);};
 placeholder(slot,'Choose an existing slot');
 for(const [i,f] of fields.entries()){const opt=el('option',abilityField(r,f).name+' · '+reviewRecordName('Buff:'+f.before,u));opt.value=String(i);opt.dataset.effectIndex=f.path[1];slot.append(opt);}
 const save=button('Save replacement to TEST',()=>{
   const f=slot.value===''?null:fields[Number(slot.value)];
   if(!f||!donor.value||unit!==u)return;
   const prior=testTargetState();
   try{
     if(kitVal(formRecord(source),f)!==f.before)throw Error('The slot is no longer inherited.');
     const holder=ensureTestTarget(u,source),v=variants[u.id];
     if(!holder||!v?.copyOnWrite||Object.keys(copies).length>=MAX_TEST_RECORDS)throw Error('This needs a selective TEST draft. The existing draft was not converted.');
     const name=effectCopyName('Buff:'+f.before),c={unit:u.id,source:'Buff:'+donor.value,iname:name,effectSlotFor:{owner:source,path:f.path}};
     if(!validReplacementCopy(u,c))throw Error('That donor no longer matches the native slot.');
     const key='copy:'+(Math.max(0,...Object.keys(copies).map(x=>Number(x.slice(5))))+1);
     copies[key]=c;syncConditionPair(key);
     if(!stage(holder,f.path,key,false))throw Error('The replacement was rejected.');
     expectTestEdge(v,holder,f,key);
     const m=materializeFullFork(u),row=m?.['Skill:'+copies[holder].iname],lane=f.path[0];
     if(!m?.['Buff:'+name]||row?.[lane][f.path[1]]!==name||row[lane].length!==r.raw[lane].length)throw Error('The exact same-size replacement did not materialize.');
     pushTestUndo(prior);persist();d.close();paint();status('Replaced one TEST effect slot. The original ability and donor are unchanged.');
   }catch(error){restoreTestTargetState(prior);result.textContent=error.message+' No draft changes saved.';}
 });
 save.className='primary';save.disabled=true;
 slot.onchange=()=>{
   donor.replaceChildren();placeholder(donor,'Choose a matching template');save.disabled=true;preview.textContent='';
   const f=slot.value===''?null:fields[Number(slot.value)];
   if(!f)return;
   for(const option of replacementTemplates(u,source,f)){
     const opt=el('option',reviewRecordName('Buff:'+option.id,u)+' · '+option.id);opt.value=option.id;donor.append(opt);
   }
 };
 donor.onchange=()=>{save.disabled=!donor.value;preview.textContent=donor.value?abilityEffectText('Buff:'+donor.value).description:'';};
 const footer=el('footer',undefined,'test-edit-footer');footer.append(result,save);
 body.append(el('p','Swap one existing Self or Target slot for a new TEST copy of a compatible effect. Other effects and the list length stay unchanged.','sub'),slotLabel,donorLabel,preview);d.append(head,body,footer);
 slot.onchange();d.onclose=()=>{d.remove();if(origin?.isConnected&&!document.querySelector('dialog[open]'))origin.focus();};
 document.body.append(d);d.showModal();slot.focus();
}
function popupTestEditor(source,origin,{nativeRows=[],focusEffects=false,abilitySettingsOnly=false,inlineHost=null,onLinked=null,initialEffect=null,returnToAbility=null}={}){
 const u=unit,graph=forkGraph(u),base=copies[source]?.source||source,r=sourceFor(source);
 const bound=nativeRows.length>0||Boolean(copies[source]?.externalSkillFor);
 if(!r||(!nativeRows.length&&!graph.has(base)&&!validCrossKitCopy(u,copies[source])&&!validForeignAbilityCopy(u,copies[source]))||(!r.fields.length&&!copies[source]?.externalFor))return;
 const existing=document.querySelector('.test-edit-popup');
 if(!inlineHost&&existing?.open){existing.close();existing.remove();}
 const dialog=el(inlineHost?'section':'dialog',undefined,'test-edit-popup');
 if(inlineHost){dialog.dataset.inlineTestEditor='true';Object.assign(dialog.style,{width:'100%',maxHeight:'none',boxShadow:'none',minWidth:'0'});}
 const dismiss=()=>{if(inlineHost){delete inlineHost.canLeave;dialog.remove();if(origin?.isConnected)origin.focus();}else dialog.close();};
 dialog.setAttribute('aria-labelledby','test-edit-title');
 const presentation=recordPresentation(r,u),head=el('header',undefined,'test-edit-head');
 const title=el('h2',presentation.name);title.id='test-edit-title';
 const close=button('Cancel',()=>dismiss()),heading=el('div',undefined,'test-edit-heading'),chips=el('div',undefined,'test-edit-chips');
 heading.append(title,chips);head.append(heading,close);
 const context=el('p',undefined,'sub');
 context.id='test-edit-context';
 dialog.setAttribute('aria-describedby',context.id);
 const content=el('div',undefined,'test-edit-body'),review=el('p','','test-edit-feedback');review.setAttribute('role','status');
 const footer=el('footer',undefined,'test-edit-footer'),save=button('Save to TEST',commit);save.className='primary';
 const changed=new Map(), additions=[], removals=new Map(), cleanseConfigs=new Map();
 let openEffectComposer=null;
 let inheritedRemoval=null;
 const switchable=r.table==='Skill';
 dialog.classList.toggle('test-ability-workspace',switchable);
 const workspaceSections=[
   ['settings','Settings','Cost, uses, delivery, scaling, and power.'],
   ['targeting','Targeting','Choose who to select, how far to cast, and which tiles are affected.'],
   ['effects','Effects','Manage what happens to the caster and targets.'],
   ['text','Text','Change the wording without changing mechanics.'],
   ['source','Sources & advanced','Inspect the native record and technical settings.'],
   ['review','Review changes','Compare unsaved edits with the last saved values.']
 ];
 const workspaceGroup={
   'Cast targeting':'targeting','Effect area':'targeting','Recipients':'targeting',
   'Linked effects and upgrades':'effects','Barrier grant':'effects','Break or interrupt':'effects',
   'Movement and reaction settings':'effects','Special native actions':'effects','Other recorded choices':'source',
   'Advanced recorded values':'source','English text':'text'
 };
 let reviewList=null;

 const subsectionBar=el('div',undefined,'bar test-editor-sections'),subsectionButtons=new Map();
 subsectionBar.setAttribute('role','navigation');
 subsectionBar.setAttribute('aria-label','Ability editor pages');
 const sectionMemoryKey='workbench-ability-section:'+JSON.stringify([activeEditPack?.id||'draft',u.id,base]);
 let rememberedSection='';
 if(switchable)try{rememberedSection=sessionStorage.getItem(sectionMemoryKey)||'';}catch{}
 let activePage=focusEffects?'effects':workspaceSections.some(([k])=>k===rememberedSection)?rememberedSection:'settings';
 function selectSection(next,focus=true){
   const zones=[...content.querySelectorAll('[data-ability-workspace-zone]')];
   if(!zones.length)return;
   const section=zones.find(z=>z.dataset.abilityWorkspaceZone===next)||zones[0];
   activePage=section.dataset.abilityWorkspaceZone;
   content.classList.add('ability-master-page','combined-inspector');
   if(next==='source'){
     const mirror=section.querySelector('[data-source-mirror]');
     if(mirror){mirror.ensureFields?.();mirror.open=true;}
   }
   for(const [key,b] of subsectionButtons)b.setAttribute('aria-pressed',String(key===activePage));
   if(focus){
     if(switchable)try{sessionStorage.setItem(sectionMemoryKey,activePage);}catch{}
     section.scrollIntoView({block:'start',inline:'nearest'});
     section.tabIndex=-1;section.focus({preventScroll:true});
   }
 }
 if(switchable)for(const [k,name] of workspaceSections){
   const b=button(name,()=>selectSection(k));
   b.setAttribute("aria-label",name);subsectionButtons.set(k,b);subsectionBar.append(b);
 }
 const current=bound?source:copies[source]?source:formRecord(base);
 let pendingOrder=null,attachmentOrder=null;
 const pendingMixed={};
 const hasPendingMixed=()=>Object.keys(pendingMixed).length>0;
 const mixedFor=lane=>pendingMixed[lane]||mixedLaneTokens(copies[current],r,lane);
 const removableEffectLinks=new Map(),queuedEditors=new WeakMap(),laneOrder=new Map();
 // Numeric tokens identify the original slot across reordering. A new link
 // with the same Buff ID must never edit a different slot's private copy.
 const effectSummaries=new Map();
 function drawLaneSummaries(){
   for(const [lane,rows] of laneOrder)for(const [index,row] of rows.entries()){
     const describe=effectSummaries.get(fieldsKey([lane,row.token]));
     if(describe)describe(row.caption,effectSides[lane]+' '+(index+1));
   }
 }
 const identity=el('small');
 if(switchable)heading.append(identity);
 const panelChoice=el('select');
 if(nativeRows.length){
   panelChoice.setAttribute('aria-label','Native board panel');
   if(nativeRows.length>1)panelChoice.add(new Option('Choose a panel',''));
   nativeRows.forEach(({slot},i)=>panelChoice.add(new Option('Subjob '+(slot.group-1)+' · panel '+slot.node.panel_id,String(i))));
   heading.append(panelChoice);
 }
 const existingTarget=isTestTarget(u,current),existingDraft=Boolean(variants[u.id]);
 const editState=el('span',existingTarget?'Editing TEST copy':existingDraft?'TEST draft exists · this record is still original':'New TEST draft on save','tag');
 context.textContent=existingTarget
   ?'Saving updates this TEST record. Newly attached effects or upgrades get their own TEST copies. Original records stay unchanged.'
   :existingDraft
     ?'Saving makes a TEST copy of this record and links it to the existing draft. Untouched records stay original.'
     :'Saving starts a separate TEST draft and copies only the records needed for this edit. Original records stay unchanged.';
 editState.dataset.testEditState='true';
 heading.insertBefore(editState,chips);
 const inputs=[],customEdits=new Map(),effectChanges=new Map();
 // Inline controls use the existing field handler, including its validation, preview and undo path.
 const sourceEditors=new Map(),cleanseEditors=new Map(),changeControls=new WeakSet();
 const controlFor=key=>inputs.find(x=>x.f.path.length===1&&x.f.path[0]===key)?.input;
 function syncSourceEditors(){
   const nativeSetting=content.querySelector('[data-native-setting] select');
   if(nativeSetting)nativeSetting.value=inputs.find(x=>x.f.path[0]==='bbrk').input.value;
   for(const [control,editor] of sourceEditors){
     if(editor===document.activeElement)continue;
     
     editor.closest('label').hidden=control.disabled;
     if(control.dataset.fixedRank){
       editor.min=control.min;editor.max=control.max;
       editor.closest('label').querySelector('span').firstChild.textContent=control.getAttribute('aria-label')+(control.max==='100'?' (%)':'');
     }
     if(control.tagName==='SELECT'&&editor.innerHTML!==control.innerHTML)editor.innerHTML=control.innerHTML;
     editor.disabled=control.disabled;
     editor.value=control.value;
   }
 }
 // Numeric summaries may use display units (e.g. 185% corresponds to +85).
 // Keep the exact native bounds and pass every edit through the field handler.
 function inlineControl(control,name,offset=0){
   const editor=control.cloneNode(true);
   for(const key of Object.keys(editor.dataset))delete editor.dataset[key];
   editor.removeAttribute('id');editor.removeAttribute('name');
   editor.dataset.inlineValue='';
   if(offset){
     for(const bound of ['min','max'])if(control[bound]!=='')editor[bound]=String(Number(control[bound])+offset);
   }
   editor.value=offset&&control.value!==''?String(control.valueAsNumber+offset):control.value;
   editor.setAttribute('aria-label',name);
   editor.oninput=event=>{
     event.stopPropagation();
     control.value=offset&&editor.value!==''?String(editor.valueAsNumber-offset):editor.value;
     control.dispatchEvent(new Event(changeControls.has(control)?'change':'input',{bubbles:true}));
   };
   return editor;
 }
 function inlineButton(host,text,control,name,refresh,offset=0){
   if(!control||control.disabled||control.type==='hidden'){host.append(document.createTextNode(text));return;}
   const edit=button(text,()=>{
     const editor=inlineControl(control,name,offset);
     edit.replaceWith(editor);editor.focus();
     if(editor.type==='number')editor.select();
     editor.onkeydown=e=>{if(e.key==='Enter'&&editor.tagName!=='TEXTAREA'){e.preventDefault();editor.blur();}};
     editor.onblur=()=>setTimeout(()=>{if(editor.isConnected&&document.activeElement!==editor)refresh();},0);
   });
   edit.className='edit-summary-value';edit.title='Edit '+name;
   host.append(edit);
 }
 function drawDescription(){
   if(!switchable)return;
   const name=inputs.find(x=>x.f.kind==='text'&&x.f.path[1]?.endsWith('Name'))?.input;
   if(name&&!title.contains(document.activeElement)){
     title.replaceChildren();
     inlineButton(title,displayEnglish(name.value)||'Enter ability name',name,'Ability name',drawDescription);
   }
   const control=content.querySelector('[data-test-ability-description]');
   if(!control||control.disabled||info.contains(document.activeElement))return;
   info.hidden=false;info.replaceChildren('Wording · ');
   inlineButton(info,displayEnglish(control.value)||'Edit description',control,'Ability description',drawDescription);
 }
 const automaticDescription=el('p',undefined,'ability-automatic-description sub');
 const automaticDescriptionWarning=el('small','Some changes have no verified wording. See Ability Effects for the exact behavior.','sub ability-wording-warning');
 automaticDescriptionWarning.hidden=true;
 automaticDescription.dataset.automaticAbilityDescription='';
 if(switchable)automaticDescription.setAttribute('aria-label','Generated preview');
 const drawChips=()=>{
   drawDescription();
   if(switchable)drawAutomaticDescription();
   if(chips.contains(document.activeElement)||identity.contains(document.activeElement))return;
   chips.replaceChildren();if(r.table!=='Skill')return;
   const target=targetControl('target');
   identity.replaceChildren(u.name+' · ');
   const code=target&&target.value!==''?Number(target.value):r.raw.target;
   inlineButton(identity,workbenchAttackTargetLabel(r,code)||targetMeaning(r,'target',code)||'See Targeting',target,'Ability recipients',drawChips);
   const row=abilityRecordChips(current,r,{pending:changed});
   for(const badge of row.querySelectorAll('[data-chip]')){
     const kind=badge.dataset.chip,field={
       ap:'cost_ap',tp:'cost_mp',uses:'count',cast:'ct_spd1',damage:'eff_val1',scaling:'atk_base',type:'atk_det',element:damageElementPath,
       'fixed-damage':'$fixedMax','special-scaling':specialScalingPath,
       'barrier-break':'bbrk','interrupt-activation':'ctbreak','spikes-break':'csbrk','move-crit':'crt_hit','move-hit':'hit',
       displacement:'$nativeAbility:kback','caster-movement':'$nativeAbility:move',
       'reaction-filter':'$nativeAbility:react_d_det','ally-magic-barrier':'$nativeAbility:barrier'
     }[kind];
     let control=kind==='fixed-damage'?content.querySelector('[data-fixed-rank="eff_val1"]'):
       kind==='cast'&&castTempoField(r)?content.querySelector('[data-cast-rank="ct_spd1"]'):field&&controlFor(field);
     if(kind==='cleanse'){
       const family=badge.dataset.cleanseFamily,editor=cleanseEditors.get(family);
       control=editor?.select;
       if(editor?.selectedId()===customCleanseIds[family]){
         const composition=customCleansePayload(family,editor.codeList());
         if(composition)badge.textContent='Clears '+composition.label;
       }
     }
     if(kind==='heal'&&/^Heal [0-9]+%$/.test(badge.textContent)){
       const matches=content.querySelectorAll('[data-heal-modifier]');
       if(matches.length===1){control=matches[0];badge.textContent='Heal '+(control.value||'—')+'%';}
     }
     if(!control||control.disabled)continue;
     const text=badge.textContent,icon=badge.querySelector('img');badge.replaceChildren();
     const name={damage:'Damage modifier (%)',element:'Damage element',type:'Damage type'}[kind]||'Ability '+kind;
     inlineButton(badge,control.validity.valid?text:'Check '+kind,control,name,drawChips,kind==='damage'?100:0);
     if(icon)badge.querySelector('button').prepend(icon);
   }
   if(row.childElementCount)chips.append(row);
 };
 let selectedTier=(r.raw.status?.length||1)-1;
 let committed=false;
 dialog.addEventListener('close',()=>{
   dialog.remove();
   if(returnToAbility&&returnToAbility(committed))return;
   if(!dialog.dataset.switching&&origin?.isConnected)origin.focus({preventScroll:true});
 });
 function openLinkedRecord(key,trigger){
   const pending=attachmentOrder||pendingOrder||hasPendingMixed()||changed.size||effectChanges.size||customEdits.size||additions.length||removals.size||inheritedRemoval;
   if(effectChanges.size||customEdits.size){review.textContent='Save or cancel the effect changes before opening another record.';return;}
   if(!inlineHost&&switchable&&sourceFor(key)?.table==='Buff'){
     // Keep the parent controls and closures intact, including queued, unsaved rows.
     const scroll=content.scrollTop,outer=dialog.scrollTop;
     dialog.remove();dialog.removeAttribute('open');
     const resume=saved=>{
       if(unit!==u)return false;
       if(saved&&!pending){
         // Refresh the owning Skill after saving a dependency, rather than dropping the user back into the kit.
         const nextOrigin=[...document.querySelectorAll('[data-popup-source]')].find(b=>b.offsetWidth&&(b.dataset.popupSource===source||b.dataset.popupSource===base));
         popupTestEditor(source,nextOrigin||origin,{nativeRows,focusEffects:true,returnToAbility});
         return true;
       }
       document.body.append(dialog);dialog.showModal();
       content.scrollTop=scroll;dialog.scrollTop=outer;trigger.focus({preventScroll:true});
       return true;
     };
     popupTestEditor(key,origin,{returnToAbility:resume});
     if(!document.querySelector('dialog.test-edit-popup[open]'))resume(false);
     return;
   }
   if(pending){review.textContent='Save or cancel these changes before opening another record.';return;}
   if(onLinked){onLinked(key);return;}
   dismiss();popupTestEditor(key,origin,{returnToAbility});
 }
 const info=el('p',r.table!=='Unit'&&presentation.description?displayEnglish(presentation.description):'','record-description');
 if(copies[source]?.externalFor){
   if(r.id===healingWindShellId){
     info.textContent='Owned TEST Shell. The duration is editable; the original template stays read-only.';
     const details=el('details');details.append(el('summary','Exact TEST and source IDs'),
       el('p','TEST effect: '+copies[source].iname+' · Native template: '+r.id,'sub'));content.prepend(details);
   }else if(copies[source].experimental){
     info.textContent='TEST effect '+copies[source].iname+' · Copied from '+r.id+'.';
     const wording=copies[source].experimental.text;
     if(wording){const detail=el('details');detail.append(el('summary','Native source description'),el('p',displayEnglish(wording),'sub'));content.prepend(detail);}
   }else info.textContent='TEST effect '+copies[source].iname+' · Copied from '+r.id+'. Values and distance extension are retained from the Launcher template.';
 }
 if(!info.textContent)info.hidden=true;
 else if(r.table==='Skill')info.textContent='Original Launcher description: '+info.textContent;
 footer.append(review,save);
 dialog.append(head,context,info);
 if(switchable)dialog.append(automaticDescription,automaticDescriptionWarning);
 if(switchable&&matchMedia('(max-height:740px), (max-width:849px)').matches){
   // Keep the existing wording/source elements reachable without allowing
   // them to crowd out the editable body on compact screens.
   const wording=el('details',undefined,'ability-compact-wording');
   wording.append(el('summary','Ability wording & source'),context,info,automaticDescription,automaticDescriptionWarning);
   dialog.append(wording);
 }
 if(switchable){
   dialog.prepend(el('style',`
 .test-ability-workspace{width:min(82rem,calc(100vw - 2rem));scroll-padding-top:4.5rem;scroll-padding-bottom:4.5rem}
 .test-ability-workspace .test-edit-head{position:static}
 dialog.test-ability-workspace :is(#test-edit-context,.record-description,.ability-automatic-description){margin:0;padding:3px 12px;line-height:1.35;max-width:none;overflow-wrap:anywhere}
 dialog.test-ability-workspace .record-description button.edit-summary-value{width:auto;max-width:100%}
 dialog.test-ability-workspace .ability-automatic-description::before{content:'Generated preview · ';color:#ffe1a5}
 dialog.test-ability-workspace :is(.ability-automatic-description,.ability-wording-warning)[hidden]{display:none!important}
 dialog.test-ability-workspace .ability-targeting-comparison{min-width:0;display:grid;gap:6px}
 dialog.test-ability-workspace .ability-targeting-comparison :is(h4,p){margin:0}
 dialog.test-ability-workspace .ability-targeting-comparison table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:.86em}
 dialog.test-ability-workspace .ability-targeting-comparison :is(th,td){text-align:left;padding:5px 6px;border-bottom:1px solid var(--border-color,#5c4c34);overflow-wrap:anywhere;vertical-align:top}
 dialog.test-ability-workspace .ability-targeting-comparison th:first-child{width:25%}
 dialog.test-ability-workspace .ability-targeting-comparison td[data-targeting-changed=true]{font-weight:700;color:#ffe1a5}
 dialog.test-ability-workspace .ability-targeting-comparison [role=status]{min-height:1.2em}
 dialog.test-ability-workspace .test-edit-heading{min-width:0;overflow-wrap:anywhere}
 dialog.test-ability-workspace .test-edit-heading h2{min-width:0;max-width:100%}
 dialog.test-ability-workspace .test-edit-heading h2 button.edit-summary-value{white-space:normal;text-align:left}
 .ability-workspace-delta li small{display:block;overflow-wrap:anywhere}
 .test-ability-workspace .ability-workspace-delta li{overflow-wrap:anywhere}
 .test-ability-workspace .test-editor-sections{z-index:3;position:sticky;top:0;background:#30271e;border-bottom:1px solid #8e7959;margin:0;padding:.4rem 1rem}
 .test-ability-workspace .test-editor-sections button{min-height:44px}
 .test-ability-workspace .test-edit-footer{position:sticky;bottom:0;z-index:2;background:#30271e;border-top:1px solid #8e7959}
 .test-ability-workspace .test-edit-body{display:grid;gap:.8rem;padding-top:.85rem}
 .test-ability-workspace .test-editor-sections{flex-wrap:nowrap;overflow-x:auto;max-width:100%;box-sizing:border-box}
 .test-editor-sections button{flex:none;white-space:nowrap}
 .test-editor-sections button[aria-pressed=true]{background:#ffe1a5;color:#30271e;border-color:#ffe1a5}
 .test-editor-sections button[data-pending]::after{content:' (' attr(data-pending) ')'}
 dialog.test-ability-workspace[open]{display:flex;flex-direction:column;overflow:hidden}
 dialog.test-ability-workspace> :not(.test-edit-body){flex-shrink:0}
 dialog.test-ability-workspace .test-edit-body{min-height:0;flex:1 1 auto;overflow:auto;grid-template-columns:minmax(0,1fr)}
 @media(max-height:740px),(max-width:849px){
   .test-ability-workspace .test-edit-heading h2{font-size:16px;margin:0}
   .test-ability-workspace .test-edit-head,.test-ability-workspace>p,.test-ability-workspace .test-edit-footer{padding:5px 9px;margin:0;font-size:12px}
   .test-ability-workspace .test-editor-sections{gap:4px;padding:4px 8px}
   .test-ability-workspace .test-editor-sections button{font-size:12px;padding:4px 7px;min-height:44px}
   .test-ability-workspace .ability-compact-wording{margin:0;padding:4px 10px;border-bottom:1px solid #69563b;max-height:25vh;overflow:auto}
   .ability-compact-wording>summary{cursor:pointer;color:#ffe1a5;font-size:12px}
   .ability-compact-wording>p,.ability-compact-wording>small{padding:3px 0;margin:0;font-size:12px}
 }
 @media(max-width:600px){.test-ability-workspace .test-editor-sections{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;overflow-x:visible}.test-ability-workspace .test-editor-sections button{white-space:normal;min-width:0;width:100%;line-height:1.2}.test-ability-workspace .ability-workspace-zone{padding:.4rem}.test-ability-workspace .ability-workspace-zone .kit-panel{padding:.4rem;margin:.3rem 0}.test-ability-workspace .kit-field{padding:.35rem .4rem}.test-ability-workspace .kit-field input,.test-ability-workspace .kit-field select{min-height:44px}.test-ability-workspace .test-edit-head>button,.test-ability-workspace .test-edit-footer>button,.test-ability-workspace .test-link-add-buttons button{min-height:44px}}
 .test-ability-workspace .ability-effect-composer{margin-top:0}.test-ability-workspace .ability-effect-composer:has(>p:only-child){margin:0}
 .ability-index{display:none}
 @media(min-width:1050px) and (min-height:700px){
   dialog.test-ability-workspace[open]{width:min(92rem,97vw);height:94vh;max-height:94vh;display:flex;flex-direction:column;overflow:hidden}
   dialog.indexed-ability[open]{padding-left:13rem;box-sizing:border-box}
   .indexed-ability .ability-index{display:flex;flex-direction:column;position:absolute;inset:0 auto 0 0;width:13rem;overflow:auto;background:#241e19;border-right:1px solid #907b5d}
   .ability-index strong{padding:.7rem;background:#463928;color:#ffe1a5;position:sticky;top:0}
   .ability-index button{min-height:30px;flex:none;text-align:left;border:0;border-bottom:1px solid #534737;border-radius:0;padding:5px 10px;font-size:13px;background:transparent}
   .ability-index button[aria-pressed=true]{background:#ffe1a5;color:#30271e}
   .ability-index button:hover{box-shadow:inset 3px 0 #ffe1a5;background:#584834;color:white}
   .test-ability-workspace .test-edit-heading{display:flex;flex-wrap:wrap;align-items:center;gap:5px 12px}
   .test-ability-workspace .test-edit-heading h2{font-size:19px;margin:0}
   .test-ability-workspace .test-edit-heading small{flex-basis:100%}
   .test-ability-workspace .test-edit-head,.test-ability-workspace>p,.test-ability-workspace .test-edit-footer{padding:6px 12px;margin:0;font-size:13px}
   .test-ability-workspace .test-editor-sections{gap:4px;padding:4px 10px}
   .test-ability-workspace .test-editor-sections button{min-height:30px;font-size:13px;padding:4px 9px}
   dialog.test-ability-workspace .test-edit-body.combined-inspector{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start;min-height:0;overflow:auto;gap:8px;padding:8px}
   .combined-inspector .ability-workspace-zone:not([data-ability-workspace-zone=settings]):not([data-ability-workspace-zone=targeting]){grid-column:1/-1}
   .combined-inspector [data-ability-workspace-zone=effects] .inline-effect-values{grid-template-columns:repeat(2,minmax(0,1fr))}
   .combined-inspector [data-ability-workspace-zone=effects] .inline-effect-values>h3{grid-column:1/-1}
   .combined-inspector [data-ability-workspace-zone=effects] .inline-effect-card{min-width:0}
   .combined-inspector [data-ability-workspace-zone=effects] .kit-fields{grid-template-columns:repeat(auto-fit,minmax(min(100%,390px),1fr))}
   .combined-inspector [data-ability-workspace-zone=text] .kit-fields{grid-template-columns:minmax(0,1fr)}
   .combined-inspector [data-ability-workspace-zone=effects] .inline-effect-values:has(> .effect-value-category:only-of-type){grid-template-columns:minmax(0,1fr)}
   .combined-inspector .ability-workspace-zone{padding:6px;font-size:13px}
   .combined-inspector .ability-workspace-zone>header{margin:0;padding:0}
   .combined-inspector .ability-workspace-zone>header p{display:none}
   .combined-inspector .ability-workspace-grid{display:flex;flex-direction:column}
   .combined-inspector .ability-workspace-grid>div:last-child{order:-1}
   .combined-inspector [data-preview-tuple] button{min-height:26px;padding:3px 8px}
   .combined-inspector .kit-panel{margin:5px 0;padding:6px;border-radius:2px}
   .combined-inspector h3{font-size:14px;margin:0 0 4px;color:#ffe1a5}
   .combined-inspector .kit-fields{display:grid;grid-template-columns:minmax(0,1fr);gap:2px}
   .combined-inspector .kit-fields .kit-field{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr) 65px;gap:2px 6px;align-items:center;padding:3px 5px;border:0;border-radius:0;font-size:13px}
   .combined-inspector .kit-field :is(select,input){margin:0;min-height:26px;padding:2px 4px;font-size:13px;min-width:0;width:100%;box-sizing:border-box}
   .combined-inspector .kit-field select{grid-column:2/-1}
   .combined-inspector .kit-field small:not(.ability-saved-number){grid-column:1/-1;font-size:11px;margin:0}
   .combined-inspector .kit-field small.ability-saved-number{font-size:11px}
 }
 .test-ability-workspace .record-description button.edit-summary-value{text-align:left;white-space:normal;overflow-wrap:anywhere}
 .test-ability-workspace .record-description textarea[data-inline-value]{height:4.5em;resize:vertical}
 .test-ability-workspace button.edit-summary-value{display:inline;padding:1px 3px;min-height:0;font:inherit;border:0;border-bottom:1px dotted currentColor;background:transparent;color:inherit}
 .test-ability-workspace button.edit-summary-value:hover{background:#ffe1a5;color:#30271e}
 .test-ability-workspace [data-inline-value]{width:7em;max-width:100%;min-width:0;padding:3px 5px;box-sizing:border-box;font:inherit;min-height:28px}
 .test-ability-workspace :is(select,textarea)[data-inline-value]{width:100%}
 .test-ability-workspace .formula-notes{margin-top:6px;padding:9px;background:#241e19;border-left:3px solid #e1b876;color:#ffe1a5;font-size:14px;line-height:1.6}
 .test-ability-workspace .formula-notes small{display:block;color:#dfceb8}
 .test-ability-workspace label[hidden]{display:none!important}
 .test-ability-workspace .test-native-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,22rem),1fr));gap:4px 14px}
 .test-native-fields label{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:8px;align-items:center;font-size:13px;padding:5px;border-bottom:1px solid #72624d;overflow-wrap:anywhere}
 .test-native-fields code{display:block;font-size:12px;color:#dec7a0}
 .test-ability-workspace .test-native-fields [data-test-field],.test-ability-workspace :is(h2,li) input[type=text][data-inline-value]{width:100%}
 .test-ability-workspace [data-inline-value]:invalid{outline:2px solid #ff967f}
 .test-ability-workspace .unit-dossier-chip select[data-inline-value]{max-width:16em}
 .test-ability-workspace [data-chip="element"] button.edit-summary-value{display:inline-flex;align-items:center;gap:4px}
 .test-ability-workspace [data-preview-key] dd{min-width:0;max-width:100%}
 .test-ability-workspace [data-preview-key] small{grid-column:1/-1}
 .test-ability-workspace [data-preview-key] select{max-width:14rem}
 .inline-effect-values{display:grid;gap:8px}
 .inline-effect-card{padding:8px;border:1px solid #887253;background:#352c22;min-width:0}
 .inline-effect-card>strong{color:#ffe1a5}
 .effect-value-category{display:grid;align-content:start;gap:8px;min-width:0}
 .effect-value-category>h4{font-size:13px;margin:0;color:#ffe1a5;letter-spacing:.01em}
 .effect-card-timing{display:block;margin-top:3px;color:#d7c9aa}
 .ability-effect-tool-group>.kit-panel{margin:0}
 .related-heal-geometry{padding:.45rem 0;border-bottom:1px solid #69563b}.related-heal-geometry h5{margin:0 0 .2rem}.related-heal-geometry ul{margin:.15rem 0;padding-inline-start:1.3rem}.related-heal-geometry p{margin:.2rem 0}.linked-source-ids{font-size:12px}.linked-source-ids small{overflow-wrap:anywhere}
 .inline-effect-card details{font-size:12px;overflow-wrap:anywhere;margin-top:5px}
 .catalog-copy-panel{padding:8px;border:1px solid #66513a;border-radius:5px;margin-top:6px}
 .catalog-copy-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,145px),1fr));gap:8px}
 .catalog-copy-fields .kit-field{display:grid;grid-template-columns:1fr;align-items:start;gap:4px}
 .catalog-copy-fields input,.catalog-copy-fields select{width:100%;box-sizing:border-box;min-width:0}
 .catalog-copy-recipients{display:flex;flex-wrap:wrap;gap:6px}.catalog-copy-recipients button{flex:1;min-height:36px}
 @media(max-width:600px){.catalog-copy-recipients button{min-height:44px}}
 .inline-effect-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:6px;margin-top:6px}
 .inline-effect-grid label{display:grid;grid-template-columns:1fr minmax(68px,30%);align-items:center;padding:5px 8px;background:#473b2f;font-size:13px;gap:2px 6px}
 .inline-effect-grid label small{grid-column:1/-1}
 .inline-effect-grid input{width:100%;box-sizing:border-box;min-width:0;min-height:32px;text-align:right;padding:3px}
 .inline-effect-grid input:invalid{outline:2px solid #ff987e}
 .inline-effect-grid label.kit-changed{box-shadow:inset 3px 0 #ffc568}
 .ability-workspace-zone[hidden]{display:none!important}
 .ability-saved-number{font-variant-numeric:tabular-nums;color:#e1c89f}
 .ability-workspace-zone{min-width:0;border:1px solid #8e7959;background:#30281f;border-radius:.45rem;padding:.7rem}
 .ability-workspace-zone>header{border-bottom:1px solid #8e7959;margin-bottom:.65rem;padding:0 .15rem .45rem}
 .ability-workspace-zone>header h3{margin:0 0 .25rem}.ability-workspace-zone>header p{margin:0}
 .ability-workspace-zone .kit-panel{margin:.5rem 0;padding:.65rem;min-width:0}
 .ability-workspace-grid{display:grid;gap:.7rem}.ability-workspace-grid>*{min-width:0}
 .ability-workspace-zone pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:36rem;overflow:auto}
 .ability-workspace-zone:focus-visible{outline:2px solid #ffe1a5;outline-offset:2px}
 .ability-master-page .ability-workspace-zone{scroll-margin-block-start:8px}
 .ability-master-page .ability-upgrade-composer [hidden]{display:none!important}
 .ability-workspace-delta{display:grid;gap:.38rem}.ability-workspace-delta li{overflow-wrap:anywhere}
 .ability-workspace-plot{display:block;width:min(18rem,100%);height:1.3rem;margin:.15rem 0;color:#f1d59a}
 @media(min-width:980px){.ability-workspace-grid{grid-template-columns:minmax(0,3fr) minmax(0,2fr)}}
 @media(max-height:650px){.test-ability-workspace .test-editor-sections{position:static}}
 `));dialog.append(subsectionBar);
 }
 dialog.append(content,footer);
 function readControl(input,f){return ['reference','text','preset'].includes(f.kind)?input.value:f.kind==='choice'?Number(input.value):input.valueAsNumber;}
 function commit(){
   if(unit!==u){dismiss();return;}
   const invalidSource=[...sourceEditors].find(([control,editor])=>!control.validity.valid&&editor.getClientRects().length);
   if(invalidSource){
     const editor=invalidSource[1];editor.focus();editor.reportValidity();
     review.textContent='Correct the highlighted TEST field before saving.';return;
   }
   const invalidEffect=[...content.querySelectorAll('[data-effect-value], [data-custom-effect] input, [data-queued-custom] input, [data-fixed-rank]:not(:disabled), [data-linked-distance-field], [data-native-additional-rank], [data-cast-rank]:not(:disabled)')].find(input=>!input.checkValidity());
   if(invalidEffect){
     selectSection('effects');invalidEffect.focus();invalidEffect.reportValidity();
     review.textContent='Correct the highlighted effect value before saving.';return;
   }
   if(effectChanges.size&&inheritedRemoval){review.textContent='Save the effect values separately from an inherited removal.';return;}
   if(!attachmentOrder&&!pendingOrder&&!hasPendingMixed()&&!changed.size&&!effectChanges.size&&!customEdits.size&&!additions.length&&!removals.size&&!inheritedRemoval){dismiss();return;}
   const invalid=inputs.find(({input,f})=>(changed.has(fieldsKey(f.path))||rawTargetingKeys.includes(f.path[0])||f.path[0]===castAnchorPath)&&!input.checkValidity());
   if(invalid){
     const group=invalid.input.closest('[data-ability-editor-section]');
     if(group)selectSection(group.dataset.abilityEditorSection);
     const inline=content.querySelector('[data-preview-tuple][open] [data-preview-key="'+invalid.f.path[0]+'"] [data-inline-value]');
     if(inline){inline.focus();inline.reportValidity();review.textContent='Check the targeting value.';return;}
     for(let node=invalid.input.parentElement;node&&node!==content;node=node.parentElement)if(node.matches("details"))node.open=true;
     invalid.input.focus();
     review.textContent='Correct the values outside the observed ranges before saving.';return;
   }
   const badGeometry=[...content.querySelectorAll('[data-missing-targeting-key]')].find(x=>!x.checkValidity());
   if(badGeometry){selectSection("targeting");
     const inline=content.querySelector('[data-preview-tuple][open] [data-preview-key="'+badGeometry.dataset.missingTargetingKey+'"] [data-inline-value]');
     if(inline)inline.focus();else {badGeometry.closest('details').open=true;badGeometry.focus();}review.textContent='Correct the targeting value before saving.';return;}
   const issue=pendingRangeIssue();
   if(issue){review.textContent=issue;return;}
   const inheritedSlot=copies[current]?.effectSlotFor;
   const isAttached=isTestTarget(u,current)&&(Object.entries(copies).some(([key,copy])=>copy.unit===u.id
     &&copy.attachments?.some(x=>x.to===current)&&scanAttachments(u,key).good.some(x=>x.to===current))
     ||Boolean(inheritedSlot&&draft[entryKey(u.id,formRecord(inheritedSlot.owner),inheritedSlot.path)]?.after===current));
   // Editing a previously attached copy must not fork or rewire its donor's native slot.
   if(nativeRows.length&&!panelChoice.value){review.textContent='Choose the exact panel first.';panelChoice.focus();return;}
   const targets=new Set([base]);
   for(const edit of effectChanges.values())if(!edit.attached&&!edit.privateSlot)targets.add(edit.source);
   const prior=testTargetState(),result=bound?{ok:true}:createSelectiveFork(u,isAttached?[]:[...targets]);
   if(!result.ok){review.textContent=result.error;return;}
   const k=nativeRows.length?bindNativePanel(u,base,nativeRows[panelChoice.value]):isTestTarget(u,current)?current:bound?null:ensureTestTarget(u,base);
   if(!k){restoreTestTargetState(prior);review.textContent='No valid TEST target. Nothing was changed.';return;}
   for(const [_,{f,value}] of changed){
     let to=value;
     if(f.kind==='reference'&&!copies[value]&&variants[u.id]?.fullFork)to=formRecord(f.target+':'+value);
     const edge=forkFieldEdge(u,k,f);
     const id=entryKey(u.id,k,f.path);
     if(edge&&to===(variants[u.id].kit[edge.target]||f.before)){delete draft[id];continue;}
     if(!stage(k,f.path,to,false,changed)||
        f.path[0]===healingCleansePath&&!snapshotOwnedCleanses(copies[k],f,to,cleanseConfigs)){
       restoreTestTargetState(prior);review.textContent='Could not save '+f.name+'. No changes were kept.';return;
     }
   }
   if(inheritedRemoval){
     if(!validEffectRemoval(u,k,inheritedRemoval)||additions.length){
       restoreTestTargetState(prior);review.textContent='This removal must use the matching native ability without another linked edit on this ability.';return;
     }
     copies[k].effectRemoval=inheritedRemoval;
   }
   const editedEffectTargets=new Map(),ownedBySlot=new Map();
    for(const edit of effectChanges.values()){
      const slotKey=fieldsKey([edit.lane,edit.nativeSlot]);
      let to=edit.attached?edit.key:formRecord(edit.source);
      if(edit.privateSlot){
        if(!ownedBySlot.has(slotKey))ownedBySlot.set(slotKey,privateAbilityEffect(u,k,edit.key,edit.lane,edit.nativeSlot));
        to=ownedBySlot.get(slotKey);
      }
      const linked=edit.privateSlot?Boolean(to):edit.attached?scanAttachments(u,k).good.some(a=>a.to===to&&a.lane===edit.lane&&!removals.has(to)):
       graph.get(base)?.edges.some(e=>!e.shared&&e.target===edit.source&&e.path[0]===edit.lane);
     if(!linked||!isTestTarget(u,to)||kitVal(to,edit.f)!==edit.before||!stage(to,edit.f.path,edit.value,false)){
       restoreTestTargetState(prior);review.textContent='Could not save '+edit.label+'. Nothing was changed.';return;
      }
      editedEffectTargets.set(edit,to);
    }
   for(const [to,vals] of customEdits){
     if(removals.has(to))continue;
     const link=scanAttachments(u,k).good.find(a=>a.to===to&&a.localCustom);
     const preset=link&&customEffectTemplate(u,r,link.lane,copies[to]?.source);
     if(!preset||!Object.entries(vals).every(([name,value])=>preset.fields.some(f=>validCustomEffectField(f,name,value))&&stage(to,[name],value,false))){
       restoreTestTargetState(prior);review.textContent='The custom effect was not saved. No changes were kept.';return;
     }
   }
   if(attachmentOrder){
     const links=copies[k].attachments||[],byId=new Map(links.map(x=>[x.to,x]));
     if(links.length!==attachmentOrder.length||new Set(attachmentOrder).size!==links.length||attachmentOrder.some(id=>!byId.has(id))){
       restoreTestTargetState(prior);review.textContent='The saved effect list changed. Reopen the ability.';return;
     }
      copies[k].attachments=attachmentOrder.map(id=>byId.get(id));
      reorderMixedAttachmentSlots(copies[k],r,pendingMixed);
}
   for(const link of removals.values())if(!detachTestAttachment(u,k,link)){
     restoreTestTargetState(prior);review.textContent='The TEST link could not be removed. Nothing was saved.';return;
   }
   if(pendingOrder){
     if(Object.keys(pendingOrder).length)copies[k].effectOrder=structuredClone(pendingOrder);else delete copies[k].effectOrder;
   }
   for(const add of additions){
     const owner=copies[k],replacement=add.replacement;
     let expected=null;
     if(replacement){
       const lane=add.lane,token=replacement.token,stable=Number.isSafeInteger(token)?'n:'+token:'d:'+token;
       const before=mixedLaneTokens(owner,r,lane),order=owner.effectOrder?.[lane]||(r.raw[lane]||[]).map((_,i)=>i);
       if(replacement.lane!==lane||!before.includes(stable)||!order.includes(token)||[...effectChanges.values()].some(e=>e.lane===lane&&e.nativeSlot===token)){
         restoreTestTargetState(prior);review.textContent='The selected effect slot changed. Reopen it before replacing.';return;
       }
       expected={lane,before,stable};
       owner.effectOrder={...owner.effectOrder,[lane]:order.filter(x=>x!==token)};
     }
     if(!makeAttachment(u,k,add.lane,add.choice,add.external,add.condition,add.genericValues,add.localCustom,add.experimental,add.experimentalName,add.linkedHitStatRamp,add.experimentalEdits)){
       restoreTestTargetState(prior);review.textContent='This effect could not be copied as a valid TEST record. Nothing was saved.';return;
     }
     if(expected){
       const link=owner.attachments.at(-1),wanted=expected.before.map(x=>x===expected.stable?'a:'+link.to:x),base=mixedBaseTokens(owner,r,expected.lane);
       if(wanted.length!==base.length||wanted.some(x=>!base.includes(x))){
         restoreTestTargetState(prior);review.textContent='The replacement did not preserve the exact slot order. Nothing was saved.';return;
       }
       if(validMixedLane(owner,r,expected.lane,wanted))owner.mixedEffectOrder={...owner.mixedEffectOrder,[expected.lane]:wanted};
       else if(fieldsKey(wanted)!==fieldsKey(base)){restoreTestTargetState(prior);review.textContent='The replacement could not preserve its position. Nothing was saved.';return;}
     }
   }
    if(hasPendingMixed())copies[k].mixedEffectOrder={...copies[k].mixedEffectOrder,...pendingMixed};
    normalizeMixedOrder(copies[k],r);
trimSelectiveFork(u);
   if(effectChanges.size){
     const result=materializeFullFork(u),skill=copies[k]?result?.['Skill:'+copies[k].iname]:r.raw;
     for(const edit of effectChanges.values()){
       const id=copies[editedEffectTargets.get(edit)]?.iname;
        const finalOrder=copies[k]?.effectOrder?.[edit.lane];
       const index=copies[k]?.mixedEffectOrder?.[edit.lane]?mixedLaneTokens(copies[k],r,edit.lane).indexOf('n:'+edit.nativeSlot):finalOrder?finalOrder.indexOf(edit.nativeSlot):edit.slot;
       const linked=edit.privateSlot?index>=0&&skill?.[edit.lane]?.[index]===id:skill?.[edit.lane]?.includes(id);
        const original=data.records[edit.source],originalLinked=index>=0&&skill?.[edit.lane]?.[index]===original?.id;
        // Trimming the final proposal may restore the original native link and remove its unused copy.
        const restoredNative=!edit.attached&&originalLinked&&edit.value===edit.f.before&&original?.raw[edit.f.path[0]]===edit.value;
        if(!restoredNative&&(!id||!linked||result?.['Buff:'+id]?.[edit.f.path[0]]!==edit.value)){
         restoreTestTargetState(prior);review.textContent='The linked effect could not be verified. Nothing was changed.';return;
       }
     }
   }
   const v=variants[u.id];
   if((v?.copyOnWrite||pendingOrder||hasPendingMixed())&&!materializeFullFork(u)){restoreTestTargetState(prior);review.textContent='A linked TEST record could not be verified. Nothing was saved.';return;}
   const fromAbilityPane=origin?.closest('#kitDetail'),card=origin?.closest('[data-dossier-skill]'),parentCard=card?.closest('details.unit-dossier-ability'),
     openedVersion=origin?.closest('.dossier-ability-versions')?.open,
     actionName=origin?.textContent?.trim();
   if(parentCard)dossierOpenAbilityCards.add(u.id+':'+parentCard.dataset.dossierSkill);
   if(origin?.closest('.unit-dossier-editor'))dossierDisplayMode.set(u.id,'test');
   let catalogFamily;
   if(initialEffect){
     catalogFamily=unitDossierSourceRows(u).find(row=>row.id===r.id||row.versions.includes(r.id));
     if(catalogFamily){
       kitSection='Unit';dossierTab=catalogFamily.tab;dossierQuery='';
       dossierDisplayMode.set(u.id,'test');dossierOpenAbilityCards.add(u.id+':'+catalogFamily.id);
     }
   }
   const undoBefore=undoStack.slice(),redoBefore=redoStack.slice();
   pushTestUndo(prior);
   if(!persist()){
     restoreTestTargetState(prior);
     undoStack.splice(0,undoStack.length,...undoBefore);redoStack.splice(0,redoStack.length,...redoBefore);
     review.textContent='The draft could not be written. Check storage or reload a changed pack. Nothing was saved.';return;
   }
   committed=true;dismiss();paint();
   if(catalogFamily){
     const active=[...document.querySelectorAll('details.unit-dossier-ability')].find(node=>node.dataset.dossierSkill===catalogFamily.id);
     if(catalogFamily.id!==r.id&&active?.querySelector('.dossier-ability-versions'))active.querySelector('.dossier-ability-versions').open=true;
     active?.querySelector(':scope > summary')?.focus({preventScroll:true});
   }
   status('Saved to '+u.name+' (TEST). The base unit and Formation were not changed.');
   const visibleCard=card&&[...document.querySelectorAll('[data-dossier-skill]')].find(c=>c.dataset.dossierSkill===card.dataset.dossierSkill);
   if(openedVersion&&visibleCard?.closest('.dossier-ability-versions'))visibleCard.closest('.dossier-ability-versions').open=true;
   const launch=[...(visibleCard||(fromAbilityPane&&document.querySelector('#kitDetail'))||document).querySelectorAll('[data-popup-source]')].find(b=>
     (b.dataset.popupSource===source||b.dataset.popupSource===base||b.dataset.popupSource===k)&&b.textContent.trim()===actionName&&b.offsetWidth);
   const match=launch||[...document.querySelectorAll('#kit button')].find(b=>b.dataset.recordDeskKey===source||b.dataset.recordDeskKey===base||b.dataset.popupSource===base);
   if(!catalogFamily)(match||document.querySelector('.unit-dossier-hero h2'))?.focus({preventScroll:true});
 }
 let descriptionMaterial,descriptionStamp;
 function drawAutomaticDescription(){
   const stamp=testTargetState();
   if(descriptionMaterial===undefined||stamp!==descriptionStamp){descriptionStamp=stamp;descriptionMaterial=variants[u.id]?materializeFullFork(u):null;}
   const material=descriptionMaterial,original=projectedMastery(u,r,material,material?.['Skill:'+copies[current]?.iname]||r.raw);
   const action=structuredClone(original);
   const template=targetingTemplateField(r);
   const read=f=>changed.get(fieldsKey(f.path))?.value??kitVal(current,f);
   for(const {f,value} of changed.values()){
     if(f.hitTakenRamp||f.nativeCounter||f.kind==='text'||f.path[0]===healingCleansePath||f.path[0]===linkedProximityPath)continue;
     if(f.path[0]===damageElementPath){applyWorkbenchElement(action,value);continue;}
     if(f.path[0]===targetingTemplatePath){
       for(const field of nativeTargetingKeys)delete action[field];
       Object.assign(action,data.targetingTemplates.find(t=>t.id===value)?.geometry||
         Object.fromEntries(nativeTargetingKeys.filter(k=>Object.hasOwn(r.raw,k)).map(k=>[k,r.raw[k]])));
     }else if(f.kind==='preset'){
       let shape;try{shape=JSON.parse(value);}catch{continue;}
       if(f.path[0]===specialScalingPath){applySpecialBasis(action,shape);continue;}
       if(f.nativeAbilityPreset){
         const old=JSON.parse(kitVal(current,f));
         for(const k of Object.keys(old))if(!Object.hasOwn(shape,k))delete action[k];
       }
       if(f.path[0]!==rawTargetingPath)Object.assign(action,shape);
       else{
         const prior=JSON.parse(kitVal(current,f));
         const picked=template&&data.targetingTemplates.find(t=>t.id===read(template))?.geometry;
         for(const k of Object.keys(prior))if(!Object.hasOwn(shape,k)){
           if(Object.hasOwn(picked||r.raw,k))action[k]=(picked||r.raw)[k];
           else delete action[k];
         }
       }
     }else if(f.path.length===1&&(f.kind==='choice'||!f.kind)&&Number.isFinite(value)&&
       (f.min==null||value>=f.min)&&(f.max==null||value<=f.max))action[f.path[0]]=value;
   }
   const cap=r.fields.find(f=>f.path[0]===hitTakenCapPath),bonus=r.fields.find(f=>f.path[0]===hitTakenBonusPath);
   if(cap&&bonus)workbenchSetHitTaken(action,read(cap),read(bonus));
   for(const key of Object.keys(nativeDirectCounters)){
     const fs=r.fields.filter(f=>f.nativeCounter===key);
     if(fs.length===2)workbenchSetCounter(action,key,read(fs[0]),read(fs[1]));
   }
   if(workbenchStatScaling(action))workbenchFormulaShape(r.raw,action);
   const rawTarget=rawTargetingField(r);
   if(rawTarget)Object.assign(action,JSON.parse(read(rawTarget)));
   const resolve=id=>workbenchDescriptionBuff(id,material,action);
   const pendingEffects={};
   for(const lane of ['s_buffs','t_buffs']){
     const linked=original[lane]||[];
     const savedOrder=copies[current]?.effectOrder?.[lane];
     const indexOfNative=i=>savedOrder?savedOrder.indexOf(i):i;
     const order=pendingOrder?.[lane]||(pendingOrder&&savedOrder?r.raw[lane]?.map((_,i)=>i):null);
     const candidates=order?order.map(i=>typeof i==='string'?{id:i,slot:-1}:
       {id:linked[indexOfNative(i)]??r.raw[lane]?.[i],slot:indexOfNative(i)}):linked.map((id,slot)=>({id,slot}));
     const rows=candidates.map(({id,slot})=>{
       const f=r.fields.find(f=>f.kind==='reference'&&f.target==='Buff'&&f.path[0]===lane&&f.path[1]===slot);
       const replacement=f&&changed.get(fieldsKey(f.path))?.value;
       if(replacement)id=copies[replacement]?.iname??replacement;
       const raw={...resolve(id)};
       for(const edit of effectChanges.values())if(edit.lane===lane&&edit.slot===slot&&Number.isFinite(edit.value)&&
         (edit.f.min==null||edit.value>=edit.f.min)&&(edit.f.max==null||edit.value<=edit.f.max))raw[edit.f.path[0]]=edit.value;
       const copyKey=Object.keys(copies).find(k=>copies[k].unit===u.id&&copies[k].iname===id);
       if(copyKey&&customEdits.has(copyKey))for(const [k,v] of Object.entries(customEdits.get(copyKey)))if(Number.isFinite(v))raw[k]=v;
       return {id,raw:Object.keys(raw).length?raw:null,slot,copyKey};
     }).filter(row=>!removals.has(row.copyKey)&&!(inheritedRemoval?.lane===lane&&inheritedRemoval.index===row.slot));
      if(pendingMixed[lane]){
        const saved=mixedLaneTokens(copies[current],r,lane),position=row=>{
          const i=pendingMixed[lane].indexOf(saved[row.slot]);return i<0?Number.MAX_SAFE_INTEGER:i;
        };
        rows.sort((a,b)=>position(a)-position(b));
      }else if(attachmentOrder){
        const position=row=>attachmentOrder.indexOf(row.copyKey);
        if(copies[current]?.mixedEffectOrder?.[lane]){
          const owned=rows.filter(row=>position(row)>=0).sort((a,b)=>position(a)-position(b));
          for(let i=0;i<rows.length;i++)if(position(rows[i])>=0)rows[i]=owned.shift();
        }else rows.sort((a,b)=>position(a)-position(b));
      }
     const cleanse=healingCleanseField(r);
     if(cleanse&&changed.has(fieldsKey(cleanse.path))){
       const prior=new Set(JSON.parse(kitVal(current,cleanse)));
       const next=JSON.parse(read(cleanse));
       for(let i=rows.length-1;i>=0;i--){
         const donor=ownedCleanseInfo(rows[i].id)?.source||rows[i].id;
         if(prior.has(donor)&&!r.raw[lane]?.includes(rows[i].id))rows.splice(i,1);
       }
       for(const id of next){
         const template=healingCleanseSource(id),owned=copies[current]?.ownedCleanses?.[id],cfg=cleanseConfigs.get(template?.family);
         const slot=cfg?.lane||owned?.lane||directHealingLinks(r.raw).at(-1)?.lane;
         if(slot!==lane)continue;
         const profile=healingCleanseLane(r.raw,slot);
         if(!profile)continue;
         const selected=template.custom&&customCleansePayload(template.family,cfg?.codes??(owned?customCleanseCodes(template.family,owned.raw):[]));
         if(template.custom&&!selected)continue;
         const raw={...(selected?.raw||owned?.raw||resolve(id)),timing:cfg?.timing??owned?.raw.timing??template.raw.timing,
           chktgt:profile.chktgt,chktiming:profile.chktiming};
         if(profile.conds.length)raw.conds=profile.conds;
         rows.push({id,raw,cleanseLabel:selected?.label});
       }
     }
     for(const add of additions)if(add.lane===lane){
       const id=add.choice.replace(/^Buff:/,'');
       const raw=add.experimental?.nodes.find(node=>'Buff:'+node.id===add.experimental.root)?.raw||resolve(id);
       const child=raw?.id1&&add.experimental?.nodes.find(node=>node.table==='Buff'&&node.id===raw.id1)?.raw;
       const seal=workbenchDescriptionAttackSeal(raw,child);
       const next={id,raw:raw?{...raw,...add.genericValues,...(seal?{$descriptionAttackSeal:seal}:{})}:null};
       if(add.replacement){
         const token=add.replacement.token,index=rows.findIndex(row=>Number.isSafeInteger(token)?row.slot===indexOfNative(token):row.id===token);
         if(index>=0)rows.splice(index,1,next);else rows.push(next);
       }else rows.push(next);
     }
     pendingEffects[lane]=rows;
   }
   let incomplete=false;
   automaticDescription.textContent=workbenchAbilityDescription(action,resolve,
     {baseline:r.raw,pendingEffects,material,owner:u,wording:exactRecordText(r,'Expr')||'',onUnresolved:x=>{incomplete=x;}});
   automaticDescriptionWarning.hidden=!incomplete||!(existingTarget||changed.size||effectChanges.size||customEdits.size||additions.length||removals.size||pendingOrder||attachmentOrder||hasPendingMixed()||inheritedRemoval);
   const authored=content.querySelector('[data-test-ability-description]');
   const hasTestEdit=existingTarget||changed.size||effectChanges.size||customEdits.size||additions.length||removals.size||pendingOrder||attachmentOrder||hasPendingMixed()||inheritedRemoval;
   automaticDescription.hidden=!hasTestEdit&&!!authored&&displayEnglish(authored.value).trim()===automaticDescription.textContent.trim();
 }
 function showPending(){
   const n=Number(Boolean(attachmentOrder))+changed.size+effectChanges.size+customEdits.size+additions.length+removals.size+Number(Boolean(inheritedRemoval))+Number(Boolean(pendingOrder))+Object.keys(pendingMixed).length;
   review.textContent=n?n+' unsaved '+(n===1?'change':'changes'):'';
   drawFormula();
   syncSpecialPower();
   syncSourceEditors();
   drawLaneSummaries();
   renderWorkspaceReview();
   if(switchable)drawAutomaticDescription();
 }
 function renderWorkspaceReview(){
   if(!switchable||!reviewList||reviewList.querySelector('[data-inline-value]:focus'))return;
   reviewList.replaceChildren();
   const describe=(f,v)=>{
     if(f.kind==='reference')return referenceText(f.target,v).name||String(v);
     if(f.path[0]===specialScalingPath){
       const shape=JSON.parse(v);
       return specialRankText(shape)||
         f.choices?.find(x=>x.value===v)?.label||'Original scaling';
     }
     if([privateBestowedPath,privateEquipConditionPath].includes(f.path[0]))return reviewValue({path:f.path,before:f.before},r,f,v,u);
     if(f.kind==='preset')return f.choices?.find(x=>x.value===v)?.label||String(v);
     if(f.kind==='choice')return abilityChoiceText(r,f,v);
     return v==null?'Not recorded':String(v);
   };
   function add(label,from,to,plot,control){
     const row=el('li');row.append(el('strong',label+': '),document.createTextNode(from+' → '));
     inlineButton(row,String(to)||'Enter value',control,'Review '+label,renderWorkspaceReview);
     if(plot){
       const [old,value,min,max]=plot,ns='http://www.w3.org/2000/svg';
       const svg=document.createElementNS(ns,'svg');svg.classList.add('ability-workspace-plot');
       svg.setAttribute('viewBox','0 0 260 16');svg.setAttribute('aria-hidden','true');
       const pos=v=>8+(v-min)/(max-min)*244;
       const make=(tag,attrs)=>{const node=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);svg.append(node);};
       make('line',{x1:8,y1:8,x2:252,y2:8,stroke:'currentColor',opacity:'.35'});
       make('line',{x1:pos(old),y1:8,x2:pos(value),y2:8,stroke:'currentColor','stroke-width':2});
       make('circle',{cx:pos(old),cy:8,r:4,fill:'#30281f',stroke:'currentColor','stroke-width':2});
       make('circle',{cx:pos(value),cy:8,r:4,fill:'currentColor'});
       row.append(svg,el('small','Observed input range: '+min+' to '+max+'. Open dot = saved; filled dot = draft.','sub'));
     }
     reviewList.append(row);
   }
   for(const {f,value} of changed.values()){
     const old=kitVal(current,f),key=f.path[0];
     if(specialPowerActive()&&f.powerOffset)continue;
     if(key===castTempoPath){
       const format=json=>workbenchCastText(JSON.parse(json));
       add('Cast timing',format(old),format(value));
       continue;
     }
     if(key===nativeAdditionalPath){
       const label=v=>reviewValue({path:f.path,before:f.before},r,f,v,u);
       add('Linked additional action',label(old),label(value));
       continue;
     }
     if(key===linkedProximityPath){
       const label=x=>{const o=data.nativeLinkedProximity[x.donor];return (o.buff.type1===364?'Physical':'Magic')+' Proximity Res '+x.initial+'→'+x.max+'% · '+x.lo+'–'+x.hi+' panels · '+effectSides[x.lane];};
       add('Linked distance effects',JSON.parse(old).map(label).join(' / ')||'None',JSON.parse(value).map(label).join(' / ')||'None');
       continue;
     }
     if(key===healingCleansePath&&cleanseEditors.size){
       for(const [family,{label,select,phaseSelect,laneSelect,selectedId,codeList}] of cleanseEditors){
         const prior=JSON.parse(old).find(id=>healingCleanseSource(id)?.family===family);
         if(!prior&&!select.value)continue;
         const saved=copies[current]?.ownedCleanses?.[prior];
         const show=(input,v)=>Array.from(input.options).find(o=>o.value===String(v))?.textContent||'—';
         const next=selectedId(),custom=next===customCleanseIds[family]&&customCleansePayload(family,codeList());
         add(label,saved?.label||show(select,prior||''),custom?.label||show(select,next),null,select);
         if(select.value){
           add(label+' timing',show(phaseSelect,saved?.raw.timing),show(phaseSelect,phaseSelect.value),null,phaseSelect);
           if(laneSelect.options.length>1)add(label+' recipient',show(laneSelect,saved?.lane),show(laneSelect,laneSelect.value),null,laneSelect);
         }
       }
       continue;
     }
     if(f===rawField){
       const parse=x=>{try{return JSON.parse(x)||{};}catch{return {};}};
       const a=parse(old),b=parse(value);
       for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
         const from=a[k]??r.raw[k],to=b[k]??r.raw[k];
         if(from!==to)add(targetingLabels[k]||k,targetMeaning(r,k,from)||String(from??'Not recorded'),targetMeaning(r,k,to)||String(to??'Not recorded'),null,targetControl(k));
       }
       continue;
     }
     const plot=!f.kind&&f.path.length===1&&/^(count|cost)/.test(key)&&[old,value,f.min,f.max].every(Number.isFinite)&&
       f.min<f.max&&old>=f.min&&old<=f.max&&value>=f.min&&value<=f.max&&old!==value;
     let control=inputs.find(x=>fieldsKey(x.f.path)===fieldsKey(f.path))?.input;
     if(!control&&(key===targetingTemplatePath||key===protectiveCastPath)){
       const picker=el('select');
       for(const choice of f.choices)picker.add(new Option(choice.label,choice.value));
       picker.value=value;
       picker.oninput=()=>{
         if(key===targetingTemplatePath)setAbilityTargetingTemplate(data.targetingTemplates.find(t=>t.id===picker.value));
         else{
           const option=f.choices.find(o=>o.value===picker.value);
           content.querySelector('[data-cast-tuple="'+(option.distance||'original')+'"]')?.click();
         }
       };
       control=picker;
     }
     add(f.name,describe(f,old),describe(f,value),plot?[old,value,f.min,f.max]:null,control);
     if(key===specialScalingPath&&specialPowerActive()){
       const row=reviewList.lastElementChild;
       for(const rank of content.querySelectorAll('[data-fixed-rank]:not(:disabled)')){
         row.append(' ? '+rank.previousElementSibling.textContent+' ');
         inlineButton(row,rank.value,rank,'Review '+rank.getAttribute('aria-label'),renderWorkspaceReview);
       }
     }
     if(f.powerOffset&&Number.isFinite(value)){
       const row=reviewList.lastElementChild;
       row.append(' · ');
       inlineButton(row,(100+value)+'%',control,'Review modifier '+key,renderWorkspaceReview,100);
     }
   }
   for(const item of additions){
     const label=attachmentLanes[item.lane],record=sourceFor(item.choice);
     const row=el('li',(item.replacement?'Replace '+effectSides[item.lane]+' '+(item.replacement.index+1):'Add '+label)+' · '+(item.genericLabel||record?.name||item.choice));
     row.append(el('small',item.choice,'sub'));reviewList.append(row);
     for(const control of queuedEditors.get(item)?.querySelectorAll('[data-custom-key]')||[]){
       const key=control.dataset.customKey;
       add(label+' · '+control.getAttribute('aria-label'),record.raw[key]??'—',
         control.validity.valid?control.value:'Check value',null,control);
     }
   }
   for(const {label,before,value,uiKey,f} of effectChanges.values()){
     const control=[...content.querySelectorAll('[data-effect-value]')].find(x=>x.dataset.effectOwner===uiKey&&x.dataset.effectValue===f.path[0]);
     add(label,before,Number.isFinite(value)?value:'Check value',null,control);
   }
   for(const [key,values] of customEdits){
     const card=[...content.querySelectorAll('[data-custom-effect]')].find(x=>x.dataset.customEffect===key);
     for(const [field,value] of Object.entries(values)){
       const f=sourceFor(key).fields.find(x=>x.path.length===1&&x.path[0]===field);
       const control=card?.querySelector('[data-custom-key="'+field+'"]');
       if(f&&kitVal(key,f)!==value)add('Custom effect · '+(control?.getAttribute('aria-label')||field),kitVal(key,f),Number.isFinite(value)?value:'Check value',null,control);
     }
   }
   for(const link of removals.values())reviewList.append(el('li','Remove '+attachmentLanes[link.lane]+' · '+reviewRecordName(link.to,u)));
   if(inheritedRemoval)reviewList.append(el('li','Remove '+attachmentLanes[inheritedRemoval.lane]+' · '+inheritedRemoval.before));
   if(attachmentOrder){
     const names=ids=>ids.filter(id=>!removals.has(id)).map(id=>reviewRecordName(id,u)).join(' / ');
     add('Attached effect order',names(copies[current].attachments.map(x=>x.to)),names(attachmentOrder));
   }
   if(pendingOrder)for(const [lane,rows] of laneOrder){
     const saved=copies[current]?.effectOrder?.[lane];
     if(conditionValueKey(saved)===conditionValueKey(pendingOrder[lane]))continue;
     const line=el('li',effectSides[lane]+' effect order'+(rows.length?'':' · None'));
     const list=el('ol');
     for(const {id,name,moves,token} of rows){
       const slot=el('li'),caption=el('span',name||id);
       slot.append(caption);
       effectSummaries.get(fieldsKey([lane,token]))?.(caption,'');
       if(name)slot.append(el('small',id,'sub'));
       for(const move of moves)if(!move.disabled)slot.append(button(move.textContent,()=>move.click()));
       list.append(slot);
     }
     line.append(list);reviewList.append(line);
   }
    for(const [lane,list] of Object.entries(pendingMixed)){
      const prior=mixedLaneTokens(copies[current],r,lane),material=materializeFullFork(u),action=material?.['Skill:'+copies[current]?.iname];
      const labels=tokens=>tokens.map(token=>nativeBuffLabel(action?.[lane]?.[prior.indexOf(token)],material)).join(' / ');
      add(effectSides[lane]+' effect order',labels(prior),labels(list));
    }
    const count=reviewList.childElementCount;
   const reviewButton=subsectionButtons.get('review');
   if(count)reviewButton.dataset.pending=String(count);else delete reviewButton.dataset.pending;
   if(!reviewList.childElementCount)reviewList.append(el('li','No unsaved changes.'));
 }
 function linkedAddControls(section,primary){
   if(r.table!=='Skill')return;
   const tools=el('div',undefined,'bar test-link-add-buttons'),picker=el('div',undefined,'test-link-add-picker'),queued=el('ul',undefined,'test-link-add-pending');
   const compose=el('details',undefined,'workbench-effect-composer');compose.open=Boolean(initialEffect);
   compose.append(el('summary','Add effect or link a template'));
   let lane=initialEffect?.lane||'',mode=lane?'existing':'',replacement=null;const queries=lane?{[lane]:initialEffect.id}:{};
   const queueAddition=entry=>{
     if(replacement&&replacement.lane===entry.lane){
       if(additions.some(x=>x.replacement?.lane===entry.lane&&x.replacement.token===replacement.token))return false;
       entry.replacement={...replacement};replacement=null;
     }
     additions.push(entry);return true;
   };
   openEffectComposer=(next,slot)=>{
     lane=next;mode='existing';replacement=slot?{...slot,lane:next}:null;compose.open=true;drawPicker();
     picker.querySelector('input[type=search]')?.focus();
   };
   const saved=scanAttachments(u,current).good;
   if(copies[current]?.effectRemoval){
     section.append(el('p','One inherited effect is removed in this draft. Use Review drafts to discard that removal before making other link changes on this ability.','sub'));
     return;
   }
   const nativeRemovals=['s_buffs','t_buffs'].flatMap(l=>(r.raw[l]||[]).map((before,index)=>({lane:l,index,before})))
     .filter(x=>{const f=r.fields.find(f=>fieldsKey(f.path)===fieldsKey([x.lane,x.index]));return f&&nativeEffectRemoval(r,x.lane,x.index)&&kitVal(current,f)===x.before;});
   const total=l=>(r.raw[l]?.length||0)+saved.filter(x=>x.lane===l&&!removals.has(x.to)).length+additions.filter(x=>x.lane===l&&!x.replacement).length-Number(replacement?.lane===l);
   const effectDropHint=el('p','Drag an existing effect to Self or Target, or use the existing selection buttons.','sub');
   effectDropHint.setAttribute('role','status');
   let dragged=null;
   const slotTargets=()=>[...tools.querySelectorAll('button[data-effect-drop-lane]')];
   const canDrop=(entry,l)=>{
     if(!entry||inheritedRemoval||!['s_buffs','t_buffs'].includes(l)||total(l)>=attachmentSpec(u,base,l).cap)return false;
     return entry.external?Boolean(crossKitAnchor(u,base,l,entry.choice)):matchingAbilityBuff(base,l,entry.choice)&&attachmentSpec(u,base,l).options.has(entry.choice);
   };
   const finishDrag=()=>{
     dragged=null;effectDropHint.textContent='Drag an existing effect to Self or Target, or use the existing selection buttons.';
     for(const target of slotTargets()){target.classList.remove('primary');delete target.dataset.effectDropReady;}
   };
   const enableDrag=(node,getEntry)=>{
     node.draggable=true;
     node.addEventListener('dragstart',e=>{
       dragged=getEntry();
       const eligible=slotTargets().filter(target=>canDrop(dragged,target.dataset.effectDropLane));
       if(!eligible.length){e.preventDefault();finishDrag();return;}
       e.dataTransfer.effectAllowed='copy';e.dataTransfer.setData('application/x-workbench-effect',dragged.choice);
       for(const target of eligible){target.classList.add('primary');target.dataset.effectDropReady='true';}
       effectDropHint.textContent='Drop onto '+eligible.map(b=>b.textContent==='Add self effect'?'Self':'Target').join(' or ')+'.';
     });
     node.addEventListener('dragend',finishDrag);
   };
   const queueNativeEffect=(entry,l)=>{
     if(!canDrop(entry,l))return false;
     if(!queueAddition({...entry,lane:l}))return false;
     showPending();drawPending();drawPicker();
     (picker.querySelector('input[type=search]')||tools.querySelector('[aria-pressed="true"]'))?.focus();
     return true;
   };

   function fieldInputs(host,preset,read){
     const grid=el('div',undefined,'kit-fields'),controls=new Map();
     for(const f of preset.fields){
       const key=f.path[0],title=({rate:'Base chance (%)',turn:'Duration (turns)',turn_count:'Turn count',val1:'Initial strength',val11:'Max-rank strength'})[key]||f.name;
       const label=el('label',undefined,'kit-field'),input=el('input');
       input.type='number';input.step='1';input.min=String(f.min);input.max=String(f.max);input.required=true;input.value=String(read(f));
       input.setAttribute('aria-label',title);input.dataset.customKey=key;
       label.append(el('strong',title),input,el('small','Supported range: '+f.min+' to '+f.max));grid.append(label);controls.set(key,input);
     }
     const preview=el('p','','sub');preview.dataset.customEffectPreview='';
     function update(){
       if(preview.contains(document.activeElement))return;
       if([...controls.values()].some(x=>!x.validity.valid)){preview.textContent='Enter values within the supported ranges to preview.';return;}
       const raw={...sourceFor(preset.key).raw,...Object.fromEntries([...controls].map(([k,input])=>[k,input.valueAsNumber]))};
       preview.replaceChildren('Preview · ');
       const parts=effectLaneParts(raw,effectLanes({raw})[0]);
       if(!parts.length)preview.append(preset.label);
       for(const part of parts){
         if(typeof part==='string')preview.append(part);
         else inlineButton(preview,part.text,controls.get(part.field),'Effect preview '+part.field,update);
       }
     }
     grid.addEventListener('input',update);host.append(grid,preview);update();
     return (report=true)=>[...controls.values()].every(x=>report?x.reportValidity():x.checkValidity())?Object.fromEntries([...controls].map(([k,x])=>[k,x.valueAsNumber])):null;
   }
   function appendQueuedValues(row,item,preset){
     let host=queuedEditors.get(item);
     if(!host){
       host=el('div');host.dataset.queuedCustom='';
       const read=fieldInputs(host,preset,f=>item.genericValues[f.path[0]]);
       host.addEventListener('input',()=>{
         const values=read(false);
         if(values)Object.assign(item.genericValues,values);
         showPending();
       });
       queuedEditors.set(item,host);
     }
     row.append(host);
   }
   const drawPending=()=>{
     queued.replaceChildren();
     for(const [i,a] of additions.entries()){
       const template=attachmentSpec(u,base,a.lane).options.get(a.choice);
       const native=a.experimental?experimentalEffectRecord(a):sourceFor(a.choice),raw=native?.raw&&{...native.raw,...a.genericValues};
       const facts=namedEffectValues(native,raw);
       const label=facts.join(' / ')||a.genericLabel||template?.label||native?.name||a.choice;
       const item=el('li');item.dataset.pendingTestLane=a.lane;
       item.append(el('span',(a.replacement?'Replace '+effectSides[a.lane]+' '+(a.replacement.index+1):attachmentLanes[a.lane])+': '+(a.genericLabel||label)),
         button('Cancel addition',()=>{additions.splice(i,1);showPending();drawPending();drawPicker();}));
       if(a.genericValues&&!a.localCustom&&!a.experimental){
         const preset=genericEffectPresets(u,r,a.lane).find(p=>p.key===a.choice);
         if(preset)appendQueuedValues(item,a,preset);
       }
       if(a.external&&native)item.append(el('small','Copied from '+(native.name&&native.name!==native.id?native.name:'a native template'),'sub'));
       queued.append(item);
     }
     for(const link of removals.values()){
       const li=el('li');li.append(el('span','Remove '+reviewRecordName(link.to,u)+' on save'),button('Keep attached',()=>{
         removals.delete(link.to);showPending();drawPending();drawPicker();drawSaved();
       }));queued.append(li);
     }
     if(inheritedRemoval){
       const row=el('li');row.append(el('span','Remove '+abilityEffectText('Buff:'+inheritedRemoval.before).name+' on save'),
         button('Keep inherited effect',()=>{inheritedRemoval=null;showPending();drawPending();drawPicker();}));queued.append(row);
     }
     queued.hidden=!additions.length&&!removals.size&&!inheritedRemoval;
     renderWorkspaceReview();
   };
   function catalogEffectCopyControl(row,r,currentLane,receiver,{fixedLane=false,onQueued=()=>picker.querySelector('input[type=search]')?.focus()}={}){
     const using=button('Use in TEST',async()=>{
       using.disabled=true;const selected=el('div',undefined,'kit-field catalog-copy-panel');
       selected.dataset.catalogChoice=r.id;row.append(selected);
       selected.append(el('p','Reading the exact effect and its linked records…','sub'));
       const open=async id=>{
         const q=new URLSearchParams({experiment:id,revision:data.revision});
         const value=await fetch(root+'/template-search?'+q,{cache:'no-store'});
         if(!value.ok)throw Error('Could not load this exact Launcher record.');
         return value.json();
       };
       let choiceRun=0;
       const choose=async (id,operation=null)=>{
         const run=++choiceRun;
         selected.replaceChildren(el('p','Reading the selected effect and its linked records…','sub'));
         try{
           const pkg=operation||await open(id);
           if(!selected.isConnected||run!==choiceRun)return;
           selected.replaceChildren(el('strong',pkg.name||id));
           if(pkg.root==='Buff:'+r.id&&pkg.parents?.length){
             const parent=el('div',undefined,'bar');
             for(const item of pkg.parents)parent.append(button('Copy native wrapper: '+item.name,()=>choose(item.id)));
             selected.append(el('p','This record is also used inside an effect. Copy the wrapper to keep its delivery and linked payload together.','sub'),parent);
           }else if(id!==r.id)selected.append(button('Back to selected record',()=>choose(r.id)));
           if(!verifiedExperimentalEffect(pkg)){
             selected.append(el('p',pkg.missing?.length?'Cannot safely copy these missing dependencies: '+pkg.missing.join('; '):'Could not verify this exact record package.','note'));
             return;
           }
           const native=pkg.nodes.find(n=>'Buff:'+n.id===pkg.root&&n.table==='Buff');
           let operationSelectionDirty=false;
           if(operation)selected.append(button('Return to whole effect',()=>choose(id)));
           else if(native&&effectLanes(native).length>1){
             const parts=el('details');parts.open=true;parts.append(el('summary','Choose operations'));
             const picked=new Map();
             for(const i of effectLanes(native)){
               const meaning=effectLaneDisplay(native.raw,i)||nativeEffectFallbackName(native.raw['type'+i],native.raw['calc'+i]);
               const label=el('label',undefined,'kit-field'),check=el('input');check.type='checkbox';check.checked=true;check.dataset.nativeOperation=i;check.setAttribute('aria-label',meaning);
               label.append(check,el('span',meaning));parts.append(label);picked.set(i,check);
             }
             const apply=button('Use selected operations',()=>{
               const lanes=[...picked].filter(([,check])=>check.checked).map(([i])=>i);
               const part=nativeOperationPackage(pkg,lanes);if(part)choose(id,part);
             });for(const check of picked.values())check.onchange=()=>{operationSelectionDirty=[...picked.values()].some(c=>!c.checked);apply.disabled=![...picked.values()].some(c=>c.checked);};
             parts.append(apply);selected.append(parts);
           }
           const graph=el('details'),summary=el('summary','Inspect copied records and links');
           graph.append(summary);
           for(const node of pkg.nodes){
             graph.append(el('strong',node.table+' · '+node.id));
             if(node.table==='Buff')for(const i of effectLanes({raw:node.raw})){
               const raw=node.raw;
               graph.append(el('p','Operation '+i+' · type '+raw['type'+i]+' / calc '+(raw['calc'+i]??'—')+
                 ' · '+(effectLaneDisplay(raw,i)||nativeOperationLabel(raw['type'+i],raw['calc'+i])||'Native operation'),'sub'));
             }
             graph.append(el('pre',JSON.stringify({fields:node.raw,links:node.edges},null,2)));
           }
           selected.append(graph);
           selected.append(el('p','Copies '+pkg.nodes.length+' record'+(pkg.nodes.length===1?'':'s')+' to this ability. Delivery is not battle-verified.','sub'));
           const effectLabel=pkg.name||id;
           const edits=[],record=experimentalEffectRecord({experimental:pkg});
           const inline=el('div',undefined,'kit-fields catalog-copy-fields');
           const operationsBox=el('details');
           operationsBox.append(el('summary','Effect types and calculations'));
           for(const f of record.fields){
             if(f.buffEnum){
               const input=el('select'),label=el('label',undefined,'kit-field');
               input.setAttribute('aria-label',f.name);input.dataset.nativeParameter=fieldsKey(f.path);
               for(const timing of f.choices)input.add(new Option(buffEnumLabel(f,timing),String(timing)));
               input.value=String(f.before);label.append(el('strong',f.name),input);(f.operationKind?operationsBox:inline).append(label);edits.push({input,f,caption:f.name});continue;
             }
             if(f.kind||!Number.isSafeInteger(f.before)||!Number.isSafeInteger(f.min)||!Number.isSafeInteger(f.max)||f.min>=f.max)continue;
             const child=f.experimentalChild,field=f.path.at(-1),match=/^val([1-8])(1?)$/.exec(field);
             const raw=child?pkg.nodes.find(node=>node.table==='Buff'&&node.id===f.path[1])?.raw:native.raw;
             if(!raw)continue;
             const input=el('input'),caption=f.name;
             input.type='number';input.required=true;input.step=1;
             input.min=f.min;input.max=f.max;
             input.value=f.before;input.dataset.nativeParameter=fieldsKey(f.path);
             const label=el('label',undefined,'kit-field');label.append(el('strong',caption),input);
             inline.append(label);edits.push({input,f,caption});
           }
           if(edits.length)selected.append(inline);
           if(operationsBox.childElementCount>1)selected.append(operationsBox);
           function queueCopy(lanes,extra={}){
             if(operationSelectionDirty){review.textContent='Apply the selected operations before assigning the effect.';return false;}
             const changes=[],summary=[],genericValues={};
             for(const {input,f,caption} of edits){
               if(!input.reportValidity())return false;
               const value=f.buffEnum?Number(input.value):input.valueAsNumber;
               if(value===f.before)continue;
               changes.push({path:f.path,value});
               if(f.path.length===1)genericValues[f.path[0]]=value;
               summary.push(caption+' '+(f.buffEnum?buffEnumLabel(f,f.before):f.before)+' → '+(f.buffEnum?buffEnumLabel(f,value):value));
             }
             const genericLabel=[extra.genericLabel||effectLabel,...summary].join(' · ');
             const prior=additions.length,priorReplacement=replacement;
             for(const l of lanes)if(!queueAddition({lane:l,choice:pkg.root,external:true,experimental:pkg,experimentalName:effectLabel,
               ...extra,genericLabel,genericValues,experimentalEdits:changes})){additions.splice(prior);replacement=priorReplacement;return false;}
             return true;
           }
           const targets=el('div',undefined,'bar catalog-copy-recipients');
           targets.setAttribute('role','group');targets.setAttribute('aria-label','Assign copied effect');
           for(const [label,lanes] of [['Caster',['s_buffs']],['Ability targets',['t_buffs']],['Both',['s_buffs','t_buffs']]].filter(([,lanes])=>!fixedLane||lanes.length===1&&lanes[0]===currentLane)){
             targets.append(button(label,()=>{
               if(!queueCopy(lanes))return;
               showPending();drawPending();drawPicker();onQueued(selected);review.textContent=effectLabel+' queued for '+label+'. Save to TEST.';save.focus({preventScroll:true});
             }));
           }
           if(currentLane==='s_buffs'){
             const ramps=linkedHitStatWitnesses(receiver.raw,pkg);
             const seen=new Set();
             for(const proof of ramps){
               const w=proof.w,trigger=linkedStatTrigger(w.strength.type),signature=fieldsKey([w.strength.type,w.strength.val1,w.strength.rate1]);
               if(seen.has(signature))continue;seen.add(signature);
               const ramp=button('Caster: scale with '+trigger.phrase,()=>{
                 if(!queueCopy(['s_buffs'],{
                   genericLabel:(effectLabel)+' · scales with '+trigger.phrase,linkedHitStatRamp:w.source}))return;
                 showPending();drawPending();drawPicker();onQueued(selected);
               });
               ramp.dataset.linkedHitStatTemplate=w.source;
               ramp.title=w.name+' · native targetBuff structure · '+w.strength.val1+' '+trigger.noun+' / '+w.strength.rate1+' max native increase'+(proof.exact?'':' · new payload, local TEST only');
               targets.append(ramp);
             }
           }
           selected.append(targets);
         }catch(e){if(selected.isConnected&&run===choiceRun)selected.textContent=e.message||'Unable to load this exact record.';}
       };
       await choose(r.id);
     });
     using.dataset.experimentalCatalogEffect=r.id;
     return using;
   }
   function drawPicker(){
     picker.replaceChildren();
     for(const b of tools.querySelectorAll('button'))setPressed(b,b.dataset.addLane===lane);
     if(!lane)return;
     if(lane==='inherited'){
       picker.append(el('p','Select the link to remove from this TEST ability. The source effect stays intact.','sub'));
       for(const option of nativeRemovals){
         const label=abilityEffectText('Buff:'+option.before).name;
         const remove=button('Queue removal: '+label,()=>{
           if(additions.length||removals.size){review.textContent='Save or cancel the other link change first.';return;}
           inheritedRemoval=option;showPending();drawPending();lane='';drawPicker();
         });remove.dataset.inheritedRemove=option.before;picker.append(remove);
       }
       return;
     }
     const spec=attachmentSpec(u,base,lane),options=newAttachmentOptions(u,base,lane);
     if(replacement)picker.append(el('strong','Replace '+effectSides[lane]+' '+(replacement.index+1)+' with a TEST copy'));
     function renderNativeShellButton(){
       const originalOrder=copies[current]?.effectOrder||{};
       const activeOrder=pendingOrder||originalOrder;
       const sharedShell=activeOrder.t_buffs?.includes(healingWindShellId);
       const ownDraft=activeOrder.t_buffs;
       const queuedShell=additions.findIndex(a=>a.lane==='t_buffs'&&a.choice==='Buff:'+healingWindShellId);
       const savedShell=saved.find(a=>a.lane==='t_buffs'&&copies[a.to]?.source==='Buff:'+healingWindShellId&&!removals.has(a.to));
       if(queuedShell<0&&!savedShell&&!sharedShell&&(ownDraft||inheritedRemoval||
         saved.some(e=>e.lane==='t_buffs'&&!removals.has(e.to))||additions.some(e=>e.lane==='t_buffs')))return null;
       const legacyCopy=legacyGenericHealingWindShell(copies[savedShell?.to]);
       const label=queuedShell>=0?'Cancel TEST Shell':legacyCopy?'Replace generic Shell copy with TEST Shell':
         savedShell?'Remove TEST Shell':sharedShell?'Replace shared Shell with TEST Shell':'Add TEST Shell (3 turns)';
       const b=button(label,()=>{
         if(queuedShell>=0){
           additions.splice(queuedShell,1);
           if(originalOrder.t_buffs?.includes(healingWindShellId))pendingOrder=null;
           for(const [to] of removals)if(legacyGenericHealingWindShell(copies[to]))removals.delete(to);
         }
         else if(savedShell&&!legacyCopy)removals.set(savedShell.to,savedShell);
         else{
           if(legacyCopy)removals.set(savedShell.to,savedShell);
           if(sharedShell){const next={...activeOrder};delete next.t_buffs;pendingOrder=next;}
           queueAddition({lane:'t_buffs',choice:'Buff:'+healingWindShellId,external:true});
         }
         showPending();drawPending();drawPicker();picker.querySelector('[data-native-shell-choice]')?.focus();
       });
       b.dataset.nativeShellChoice='';
       return b;
     }
     if(lane==='t_buffs'){
       if(safeHealingWindShell(r,lane)){
         const shell=renderNativeShellButton();
         const panel=el('div',undefined,'note');
         panel.append(el('strong','Owned TEST Shell'),el('p','Append a private Shell record after the existing target effects.','sub'));
         if(shell)panel.append(shell);
         else panel.append(el('p','Finish the other Target changes before adding Shell.','sub'));
         const d=el('details');d.append(el('summary','Inspect Shell source'),el('p','White Mage Shell: '+healingWindShellId+' · one Shell lane. Lenna confirms Shell on a healing Limit Break; Resnick confirms a third Target link.','sub'));
         panel.append(d);picker.append(panel);
       }
       const f=r.fields.find(f=>f.nativeAbilityPreset==='barrier');
       if(f&&directAllyHeal(r.raw)&&!r.raw.barrier){
         const panel=el('div',undefined,'note');
         panel.append(el('strong','Skill barrier'));
         const value=changed.get(fieldsKey(f.path))?.value??kitVal(current,f);
         const related=new Set(nativeHitBarrierOptions(r.raw).map(o=>conditionValueKey(o.value)));
         for(const choice of f.choices.filter(c=>c.value!==value&&(c.value===f.before||related.has(conditionValueKey(JSON.parse(c.value).barrier))))){
           const b=button(choice.value===f.before?'Remove TEST barrier':choice.label,()=>{
             if(choice.value===kitVal(current,f))changed.delete(fieldsKey(f.path));
             else changed.set(fieldsKey(f.path),{f,value:choice.value});
             showPending();drawChips();drawPicker();
           });
           b.dataset.nativeBarrierChoice=choice.witness||'';panel.append(b);
         }
         picker.append(panel);
       }
     }
     if(lane==='replace'&&(total(lane)>=spec.cap||!options.size)){
       picker.append(el('p','No compatible upgrade template is verified for this ability. An upgrade needs its own activation route; adding a Buff or a barrier is an effect edit.','note'));
       picker.append(button('Open Target effects',()=>{lane='t_buffs';mode='existing';drawPicker();picker.querySelector('input[type=search]')?.focus();}));
       return;
     }
     if(total(lane)>=spec.cap||!options.size){
       picker.append(el('p',lane==='replace'?'No unused Launcher upgrade template fits this ability. Limit Break upgrades are assigned through a compatible Master Ability or enhancement.':total(lane)>=spec.cap?'No additional '+attachmentLanes[lane].toLowerCase()+' slot is verified for this ability type.':'No verified in-kit template is available. Search the full catalog for references and compatible choices.','note'));
     }
     if(lane!=='replace'){
       const controls=el('div',undefined,'bar'),generic=button('Effect templates',()=>{mode='generic';drawPicker();}),
         existing=button('Existing effects',()=>{mode='existing';drawPicker();picker.querySelector('input[type=search]')?.focus();});
       setPressed(generic,mode==='generic');setPressed(existing,mode!=='generic');controls.append(generic,existing);picker.append(controls);
       if(mode==='generic'){
         const group=el('div',undefined,'test-template-results');group.setAttribute('role','group');group.setAttribute('aria-label','Effect templates');
         const presets=total(lane)<spec.cap&&!saved.length&&!additions.length?genericEffectPresets(u,r,lane):[];
         group.append(el('p',presets.length?'Choose a template. Buff templates use a compatible Launcher row; Skill-native settings are saved on the ability.':'No verified Buff slot for a new template. Skill-native settings may still be available below.','sub'));
         const settings=el('div',undefined,'bar');
         for(const preset of presets){
           const select=button(preset.label,()=>{
             templateSettings.hidden=false; settings.replaceChildren();
             for(const row of group.querySelectorAll('button'))setPressed(row,row===select);
             const inputs=new Map();
             for(const f of preset.fields){
               const k=f.path[0],label=el('label',({rate:'Base chance (%)',turn:'Duration (turns)',turn_count:'Turn count',val1:'Initial value',val11:'Max rank value'})[k]||f.name);
               const input=el('input');input.type='number';input.min=f.min;input.max=f.max;input.step='1';input.value=f.before;input.required=true;label.append(input);settings.append(label);inputs.set(k,input);
             }
             settings.append(button('Queue generic effect',()=>{
               if([...inputs.values()].some(x=>!x.reportValidity()))return;
               queueAddition({lane,choice:preset.key,genericLabel:preset.label,genericValues:Object.fromEntries([...inputs].map(([k,v])=>[k,v.valueAsNumber]))});
               showPending();drawPending();drawPicker();
             }));
             settings.querySelector('input,button')?.focus();
           });
           setPressed(select,false);group.append(select);
         }
for(const native of (lane==='t_buffs'?r.fields.filter(f=>f.nativeAbilityPreset&&f.nativeAbilityPreset!=='selectable_target_num'&&!Object.hasOwn(nativeRawFlagLabels,f.nativeAbilityPreset)):[])){
	const label=native.nativeAbilityPreset==='barrier'?'Barrier':native.name;
	const select=button(label,()=>{
		templateSettings.hidden=false; settings.replaceChildren();
		for(const row of group.querySelectorAll('button'))setPressed(row,row===select);
		const value=changed.get(fieldsKey(native.path))?.value??kitVal(current,native);
		settings.append(el('p','Skill-native setting; saved on the TEST ability, not as a Buff slot.','sub'));
        if(native.choices.length>15){
          const search=el('input');search.type='search';search.placeholder='Filter '+label.toLowerCase();search.setAttribute('aria-label',search.placeholder);
          const list=el('div');list.style.cssText='overflow:auto;max-height:16rem';
          search.addEventListener('input',()=>{for(const b of list.children)b.hidden=!b.textContent.toLowerCase().includes(search.value.trim().toLowerCase());});
          settings.append(search,list);
        }
        const destination=native.choices.length>15?settings.lastElementChild:settings;
		for(const choice of native.choices){
			const option=button(choice.label,()=>{
				if(choice.value===kitVal(current,native))changed.delete(fieldsKey(native.path));
				else changed.set(fieldsKey(native.path),{f:native,value:choice.value});
				showPending();drawChips();drawPicker();picker.querySelector('input[type=search]')?.focus();
			});
			setPressed(option,choice.value===value);if(choice.witness)option.title='Native Skill: '+choice.witness;destination.append(option);
		}
	});
	const barrierAliases=native.nativeAbilityPreset==='barrier'?native.choices.flatMap(choice=>{
      const b=JSON.parse(choice.value).barrier;
      return b?.type===3?[({1:'all damage barrier',2:'physical barrier',3:'magic barrier'})[b.tar]||'', 'hit barrier']:[];
    }):[];
    select.dataset.search=[label,native.name,...native.choices.map(c=>c.label),...barrierAliases].join(' ');
	setPressed(select,false);group.append(select);
}
const templateSearch=el('input');
templateSearch.type='search';templateSearch.placeholder='Search effects';templateSearch.setAttribute('aria-label','Search effect templates');
          const existingBarrier=lane==='t_buffs'?r.fields.filter(f=>f.path[0]==='barrier'&&['val','ecut'].includes(f.path[1])):[];
          if(existingBarrier.length){
            const openBarrier=button('Barrier',()=>{
              const fields=inputs.filter(x=>existingBarrier.some(f=>fieldsKey(f.path)===fieldsKey(x.f.path)));
              const target=fields.find(x=>!x.input.disabled)||fields[0];
              const zone=target?.input.closest('[data-ability-workspace-zone]')?.dataset.abilityWorkspaceZone;
              selectSection(zone||'settings');
              target?.input.focus();
            });
            const damage=({1:'all damage',2:'physical damage',3:'magic damage'})[r.raw.barrier?.tar]||'recorded damage type';
            openBarrier.dataset.search='barrier hit count hit-count damage reduction '+damage;
            openBarrier.title='Edit this ability’s existing Skill barrier';
            setPressed(openBarrier,false);group.append(openBarrier);
          }
          const templateButtons=[...group.querySelectorAll('button')];
          const templateSettings=el('div');
          templateSettings.append(settings);
          const noTemplates=el('p','No effect templates match this search.','sub');
          noTemplates.hidden=true;
          noTemplates.setAttribute('role','status');
          templateSearch.addEventListener('input',()=>{
            const q=launcherEffectQuery(templateSearch.value).toLocaleLowerCase();
            for(const row of templateButtons){
              row.hidden=!(row.dataset.search||row.textContent).toLocaleLowerCase().includes(q);
            }
            const selected=templateButtons.find(row=>row.getAttribute('aria-pressed')==='true');
            // Preserve unsaved fields for a temporarily filtered-out template, but hide its controls.
            templateSettings.hidden=Boolean(selected?.hidden);
            noTemplates.hidden=!q||templateButtons.some(row=>!row.hidden);
          });
          group.prepend(templateSearch);
          group.append(noTemplates,templateSettings);picker.append(group);return;
       }
     }
     const receiver=r,isEquipmentGrant=(r.incoming||[]).some(k=>k.startsWith('Artifact:'));
     const currentLane=lane,searchLabel=el('label','Search templates','test-template-search'),input=el('input');
     const slotFull=currentLane!=='replace'&&total(currentLane)>=spec.cap;
     const assignable=currentLane==='replace'?null:new Set(!slotFull&&!inheritedRemoval?[
       ...options.keys(),
       ...Object.keys(data.crossKitEffects||{}).filter(donor=>crossKitAnchor(u,base,currentLane,donor))
     ]:[]);
     input.type='search';input.placeholder=lane==='replace'?'Find by ability name':'Search effect templates by name, ID or type:515';
     input.value=queries[lane]||'';searchLabel.append(input);
     const results=el('div',undefined,'test-template-results');
     results.setAttribute('role','group');
     results.setAttribute('aria-label',lane==='replace'?'Upgrade templates':'Effect templates');
     const count=el('p',undefined,'sub test-template-count');count.setAttribute('role','status');
     const catalog=el('section',undefined,'test-catalog-discovery');
     catalog.setAttribute('aria-label',assignable?'All Launcher effects':'All Launcher records');
     const catalogStatus=el('p','','sub');catalogStatus.setAttribute('role','status');
     const catalogRows=el('ul'),catalogNav=el('div',undefined,'bar');
     const browseAll=button(assignable?'Browse all Launcher effects':'Browse all Launcher records',()=>{input.value='';queries[currentLane]='';fillTemplates();scheduleCatalog(0,0,true);});
     catalog.append(el('h4',assignable?'All Launcher effects':'All Launcher records'),browseAll,catalogStatus,catalogRows,catalogNav);
     if(assignable)catalog.insertBefore(el('p','The full Buff catalog is searchable. Only records verified for this ability and slot can be queued. Skill-native settings such as barriers are separate.','sub'),browseAll);
     let catalogTimer=0,catalogRequest=null,catalogRun=0;
     function scheduleCatalog(offset=0,delay=120,browse=false){
       clearTimeout(catalogTimer);catalogRequest?.abort();catalogRequest=null;
       const q=launcherEffectQuery(input.value),run=++catalogRun;
       catalogRows.replaceChildren();catalogNav.replaceChildren();
       if(currentLane!=='replace'&&q.toLowerCase()==='barrier break'){
         const setting=inputs.find(x=>x.f.path[0]==='bbrk');
         const native=el('li');native.dataset.nativeSetting='bbrk';
         native.append(el('strong','Barrier break · Skill setting'));
         if(setting&&!setting.input.disabled){
           const editor=inlineControl(setting.input,'Barrier break on this ability');
           native.append(editor,el('small','Changes this ability directly. No Buff is attached.'));
         }else native.append(el('p','Unavailable for this ability.'));
         catalogRows.append(native);
       }
       catalogStatus.textContent=q||browse?'Searching the full Launcher catalog…':'Type a name, description, or exact record ID to search the whole Launcher.';
       if(!q&&!browse)return;
       catalogTimer=setTimeout(async()=>{
         const controller=new AbortController();catalogRequest=controller;
         const args=new URLSearchParams({q,offset:String(offset),lane:currentLane,revision:data.revision,...(browse?{browse:'1'}:{})});
         try{
           const res=await fetch(root+'/template-search?'+args,{signal:controller.signal,cache:'no-store'});
           if(!res.ok)throw Error();
           const page=await res.json();
           if(run!==catalogRun||!catalog.isConnected)return;
           catalogStatus.textContent=page.total?page.total+' Launcher '+(page.total===1?'match':'matches')+' · showing '+(offset+1)+'–'+(offset+page.rows.length):
             'No Launcher records match this search.';
           for(const r of page.rows){
             const row=el('li');row.dataset.catalogRecord=r.id;
             const meaning=currentLane!=='replace'&&r.raw?effectLanes({raw:r.raw}).map(n=>effectLaneDisplay(r.raw,n,{})||effectLaneName({fields:[],raw:r.raw},n)).filter(Boolean).join(' / '):'';
             const title=meaning&&meaning!==r.id?meaning:r.name&&r.name!==r.id?r.name:r.owner?.[1]?'Effect from '+r.owner[1]:r.labels||r.id;
             row.append(el('strong',title));if(meaning&&r.name&&r.name!==r.id)row.append(el('p',r.name,'sub'));
             if(r.text)row.append(el('p',r.text,'sub'));
             if(r.owner){
               const [id,name,description,mask]=r.owner;
               const where=mask===3?'self/target':mask===1?'self':'target';
               row.append(el('p','Linked as '+where+' by '+(name&&name!==id?name:'an ability without verified English naming')+'.','sub'));
               if(r.match==='linked-ability'&&description)row.append(el('p','Match is in the linked ability text: '+description,'sub'));
             }
             if(r.raw){
               const details=el('details'),summary=el('summary','Inspect exact Launcher record');
               if(r.links)details.append(summary,el('p',r.links+' native ability links. Shown above: a matching source ability.','sub'));
               else details.append(summary);
               details.append(el('pre',JSON.stringify(r.raw,null,2)));
               row.append(details);
             }
             if(currentLane!=='replace')row.append(nativeEffectUsage(r.id));
             const source='Buff:'+r.id;
             if(r.id===healingWindShellId&&safeHealingWindShell(receiver,currentLane)){
               const shell=renderNativeShellButton();
               if(shell){
                 row.append(el('strong','Compatible Aerith-owned copy · local preview only','tag'),shell);
                 catalogRows.append(row);continue;
               }
             }
             const anchor=assignable?.has(source)?crossKitAnchor(u,base,currentLane,source):null;
             const localChoice=assignable?.has(source)&&available.some(([key])=>key===source);
             if(anchor&&total(currentLane)<spec.cap){
               row.append(el('strong','Can attach · local preview only','tag'));
               const d=data.crossKitEffects[source],f=d.fields.find(f=>isTriggerPath(f.path)),choices=el('div',undefined,'bar');
               let condition;
               if(f){
                 const label=el('label','Paired condition'),select=el('select');
                 presetOptions(select,f);select.value=f.before;label.append(select);choices.append(label);
                 select.onchange=()=>{condition=select.value===f.before?undefined:select.value;};
               }else choices.append(el('p','No alternative paired condition is verified for this source shape.','sub'));
               const copy=button('Queue receiver-owned TEST copy',()=>{
                 queueAddition({lane:currentLane,choice:source,external:true,condition});
                 showPending();drawPending();drawPicker();
                 picker.querySelector('input[type=search]')?.focus();
               });
               copy.dataset.copyCatalogEffect=r.id;
               enableDrag(copy,()=>({choice:source,external:true,condition}));
               row.append(choices,copy,el('p','Copies this effect under '+data.records[anchor].id+' with a unique number. The donor is unchanged. Cross-kit attachment is local preview only.','sub'));
             }
             if(!anchor||total(currentLane)>=spec.cap){
               
               if(localChoice&&currentLane!=='replace'){
                 const entry={choice:source},queue=button('Queue for TEST',()=>queueNativeEffect(entry,currentLane));
                 queue.dataset.queueCatalogEffect=r.id;queue.setAttribute('aria-label','Queue '+(r.name||r.labels||r.id)+' for '+attachmentLanes[currentLane].toLowerCase());
                 enableDrag(queue,()=>entry);row.append(queue);
               }
             }
             if(currentLane!=='replace'){
               const using=catalogEffectCopyControl(row,r,currentLane,receiver,{fixedLane:Boolean(replacement)});
               row.append(using);
               if(initialEffect?.id===r.id&&q===r.id&&!initialEffect.opened){
                 initialEffect.opened=true;
                 using.click();
               }
             }
             catalogRows.append(row);
           }
           if(offset)catalogNav.append(button('Previous Launcher results',()=>scheduleCatalog(Math.max(0,offset-18),0,browse)));
           if(page.next!==null)catalogNav.append(button('More Launcher results',()=>scheduleCatalog(page.next,0,browse)));
         }catch(error){
           if(run===catalogRun&&catalog.isConnected&&error.name!=='AbortError')catalogStatus.textContent='Full Launcher search is unavailable. Verified kit templates above are still available.';
         }
       },delay);
     }

     const used=new Set([...additions.filter(a=>a.lane==='replace').map(a=>spec.options.get(a.choice)?.from),
       ...(copies[current]?.attachments||[]).filter(a=>a.lane==='replace').map(a=>a.from)]);
     const available=(total(lane)>=spec.cap?[]:[...options]).filter(([,o])=>currentLane!=='replace'||!used.has(o.from)).sort(([,x],[,y])=>x.label.localeCompare(y.label,'en'));
     const previews=new Map();
     let selected='',visible=new Set();
     const add=button('Queue TEST record',()=>{
       if(!selected||total(currentLane)>=spec.cap||!visible.has(selected))return;
       if(currentLane!=='replace'){queueNativeEffect({choice:selected},currentLane);return;}
       additions.push({lane:currentLane,choice:selected});showPending();drawPending();drawPicker();
       (picker.querySelector('input[type=search]')||tools.querySelector('[aria-pressed="true"]'))?.focus();
     });
     function updateSelection(){
       add.disabled=!selected;
       for(const row of results.children)setPressed(row,row.dataset.templateChoice===selected);
     }
     function fillTemplates(){
       const matches=available.filter(([,o])=>templateMatch(o,input.value));
       visible=new Set(matches.map(([choice])=>choice));
       if(!visible.has(selected))selected='';
       results.replaceChildren();
       results.hidden=!matches.length;
       for(const [choice,o] of matches){
         const row=button(o.label,()=>{selected=choice;updateSelection();});
         row.type='button';row.className='test-template-result';row.dataset.templateChoice=choice;
         row.firstChild.replaceWith(el('strong',o.label));
         if(currentLane!=='replace')enableDrag(row,()=>({choice}));
         if(!previews.has(choice))previews.set(choice,templatePreview(o));
         row.append(el('small',previews.get(choice)));
         results.append(row);
       }
       updateSelection();
       count.textContent=matches.length?matches.length+' '+(matches.length===1?'template':'templates')+(input.value.trim()?' matched':' available'):
         input.value.trim()?'No compatible templates in this slot. Check the full Launcher results below.':'No compatible templates for this slot.';
     }
     input.maxLength=120;input.oninput=()=>{queries[currentLane]=input.value;fillTemplates();scheduleCatalog();};
     input.onkeydown=e=>{
       if(e.key==='Enter'||e.key==='ArrowDown'){
         e.preventDefault();(Array.from(results.children).find(row=>row.dataset.templateChoice===selected)||results.firstElementChild)?.focus();
       }
     };
     results.onkeydown=e=>{
       const row=e.target.closest('button');
       if(!row)return;
       const next={ArrowDown:row.nextElementSibling,ArrowUp:row.previousElementSibling||input,
         Home:results.firstElementChild,End:results.lastElementChild};
       if(!Object.hasOwn(next,e.key))return;
       e.preventDefault();next[e.key]?.focus();
     };
     fillTemplates();
     picker.append(searchLabel);
     if(currentLane!=='replace')picker.append(inlineNativeTypePicker(input));
     picker.append(count,results,add,el('small','Copies an existing Launcher record. Nothing is created until Save to TEST.','sub'),catalog);
     scheduleCatalog(0,0,currentLane!=='replace'&&!input.value.trim());
   }
   for(const [l,name] of Object.entries({s_buffs:'Add self effect',t_buffs:'Add target effect',...(!bound?{replace:'Add upgrade'}:{})})){
     const b=button(name,()=>{replacement=null;lane=lane===l?'':l;mode='existing';drawPicker();picker.querySelector('input[type=search]')?.focus();});b.dataset.addLane=l;setPressed(b,false);tools.append(b);
     if(l!=='replace'){
       b.dataset.effectDropLane=l;
       b.addEventListener('dragover',e=>{if(canDrop(dragged,l)){e.preventDefault();e.dataTransfer.dropEffect='copy';}});
       b.addEventListener('drop',e=>{
         if(!canDrop(dragged,l)||e.dataTransfer.getData('application/x-workbench-effect')!==dragged.choice)return;
         e.preventDefault();const entry=dragged;finishDrag();queueNativeEffect(entry,l);
       });
     }

   }
   if(!bound&&nativeRemovals.length&&!copies[current]?.effectRemoval&&!saved.length&&(!variants[u.id]||variants[u.id].copyOnWrite)){
     const tool=button('Remove inherited effect',()=>{lane=lane==='inherited'?'':'inherited';drawPicker();});
     tool.dataset.addLane='inherited';tools.append(tool);
   }
   if(!bound&&!inlineHost&&r.fields.some(f=>replacementTemplates(u,base,f).length&&kitVal(current,f)===f.before)){
     tools.append(button('Replace inherited effect',()=>{
       if(changed.size||additions.length||removals.size||inheritedRemoval){review.textContent='Save or cancel pending edits before replacing an inherited effect.';return;}
       dismiss();showReplaceInheritedEffect(base,origin,()=>popupTestEditor(source,origin,{focusEffects:true}));
     }));
   }
   const intro=el('p','Attach a verified Launcher template, or remove an effect you added to this TEST copy. Nothing changes until you save.','sub');
   const next=el('div',undefined,'test-link-added-records');
   compose.append(tools,effectDropHint,picker);
   section.append(intro,compose,queued,next);
   // Guide opens during section construction. Wait for all Skill fields to register.
   if(lane)queueMicrotask(()=>{if(picker.isConnected)drawPicker();});
   function drawSaved(){
     next.replaceChildren();
     if(!saved.some(x=>!x.localCustom))return;
     next.append(el('h4','Added to this TEST record'));
     for(const e of saved.filter(x=>!x.localCustom)){
       const added=sourceFor(e.to),shell=added?.id===healingWindShellId;
       const turns=shell?kitVal(e.to,added.fields.find(f=>f.path[0]==='turn')):null;
       const label=(shell?'Shell ('+turns+' turns)':reviewRecordName(e.to,u))+(copies[e.to]?.linkedHitStatRamp?' · scales with '+linkedStatCopyLabel(copies[e.to]):''),line=el('div',undefined,'bar');
       const link=button('Edit TEST '+attachmentLanes[e.lane].toLowerCase()+': '+label,()=>{
         openLinkedRecord(e.to,link);
       });
       link.dataset.addedRecord=e.to;link.disabled=removals.has(e.to);
       line.append(link);
       if(e.lane!=='replace'){
         const siblings=saved.filter(x=>x.lane===e.lane&&!x.localCustom&&!removals.has(x.to));
         if(!removals.has(e.to))for(const [delta,title] of [[-1,'Move earlier'],[1,'Move later']]){
           const other=siblings[siblings.indexOf(e)+delta];if(!other)continue;
           const move=button(title,()=>{
             const i=saved.indexOf(e),j=saved.indexOf(other);
             [saved[i],saved[j]]=[saved[j],saved[i]];
             const ids=saved.map(x=>x.to);
             attachmentOrder=ids.every((id,n)=>id===copies[current].attachments[n].to)?null:ids;
             showPending();drawSaved();
           });
           move.dataset.moveAttachment=e.to;line.append(move);
         }
         const provenance=el('details',undefined,'linked-source-ids');
         provenance.append(el('summary','Source IDs'),el('small','Source '+copies[e.to].source+' · TEST '+copies[e.to].iname,'sub'));line.append(provenance);
         const remove=button(removals.has(e.to)?'Removal queued':'Remove attached effect',()=>{
           if([...effectChanges.values()].some(edit=>edit.key===e.to)){
             review.textContent='Save or revert the edited values before removing this effect.';return;
           }
           removals.set(e.to,e);showPending();drawPending();drawPicker();drawSaved();
           queued.querySelector('button:last-child')?.focus();
         });
         remove.setAttribute('aria-label',removals.has(e.to)?'Removal queued: '+label:'Remove attached effect: '+label);
         remove.disabled=removals.has(e.to);line.append(remove);
       }
       next.append(line);
     }
   }
   if(primary){
     const main=el('section',undefined,'kit-panel custom-effect-editor');
     main.setAttribute('aria-label','Custom effects');
     const editor=el('div'),cards=el('div'),staged=el('ul'),feedback=el('p','','sub');
     feedback.setAttribute('role','status');
     const roleName=side=>side==='s_buffs'?'Caster':'Ability targets';
     function redrawCards(){
       cards.replaceChildren();staged.replaceChildren();
       for(const link of saved.filter(x=>x.localCustom)){
         if(removals.has(link.to))continue;
         const preset=customEffectTemplate(u,r,link.lane,copies[link.to]?.source);
         if(!preset)continue;
         const slot=el('div',undefined,'kit-panel');
         const raw={...sourceFor(link.to).raw,...Object.fromEntries(preset.fields.map(f=>[f.path[0],customEdits.get(link.to)?.[f.path[0]]??kitVal(link.to,f)]))};
         slot.setAttribute('data-custom-effect',link.to);
         const heading=el('strong');slot.append(heading);
         const edit=el('div');
         const other=link.lane==='s_buffs'?'t_buffs':'s_buffs',otherPreset=customEffectTemplate(u,r,other,copies[link.to]?.source);
         const copy=button('Copy to '+roleName(other).toLowerCase(),()=>{
           if(!otherPreset||total(other)>=attachmentSpec(u,base,other).cap||(pendingOrder||copies[current]?.effectOrder)?.[other])return;
           const genericValues=Object.fromEntries(otherPreset.fields.map(f=>[f.path[0],customEdits.get(link.to)?.[f.path[0]]??kitVal(link.to,f)]));
           additions.push({lane:other,choice:preset.key,localCustom:true,genericLabel:preset.label,genericValues});
           showPending();drawPending();redrawCards();feedback.textContent='Independent copy queued. Save to TEST to keep it.';
         });
         copy.disabled=!otherPreset||total(other)>=attachmentSpec(u,base,other).cap||Boolean((pendingOrder||copies[current]?.effectOrder)?.[other]);
         if(copy.disabled)copy.title='No open compatible custom-effect slot in the other lane';
         const read=fieldInputs(edit,preset,f=>customEdits.get(link.to)?.[f.path[0]]??kitVal(link.to,f));
         const describeCustom=()=>{
           if(heading.contains(document.activeElement))return;
           heading.replaceChildren(roleName(link.lane)+': ');
           const values=read(false);
           if(!values){heading.append('Check values');return;}
           const parts=effectLaneParts({...raw,...values},effectLanes({raw})[0]);
           if(!parts.length)heading.append(preset.label);
           for(const part of parts){
             if(typeof part==='string')heading.append(part);
             else inlineButton(heading,part.text,edit.querySelector('[data-custom-key="'+part.field+'"]'),'Custom '+part.field,describeCustom);
           }
         };
         describeCustom();
         edit.addEventListener('input',()=>{
           const values=read(false);
           if(values&&preset.fields.every(f=>values[f.path[0]]===kitVal(link.to,f)))customEdits.delete(link.to);
           else customEdits.set(link.to,values||Object.fromEntries([...edit.querySelectorAll('[data-custom-key]')].map(x=>[x.dataset.customKey,x.valueAsNumber])));
           describeCustom();
           showPending();
         });
         slot.append(copy,button('Remove custom effect',()=>{
           removals.set(link.to,link);customEdits.delete(link.to);showPending();drawPending();drawSaved();redrawCards();
           feedback.textContent='Removal queued. Save to TEST to keep it.';
         }),edit);cards.append(slot);
       }
       for(const item of additions.filter(x=>x.localCustom)){
         const raw={...sourceFor(item.choice).raw,...item.genericValues};
         const row=el('li',roleName(item.lane)+' · queued');
         const preset=customEffectTemplate(u,r,item.lane,item.choice);
         if(preset){
           appendQueuedValues(row,item,preset);
         }else row.append(' · '+(effectLaneDisplay(raw,effectLanes({raw})[0])||item.genericLabel));
         row.append(button('Cancel custom effect',()=>{additions.splice(additions.indexOf(item),1);showPending();drawPending();redrawCards();}));
         staged.append(row);
       }
       renderWorkspaceReview();
       for(const link of removals.values())if(link.localCustom){
         const row=el('li','Custom effect removal queued.');
         row.append(button('Keep custom effect',()=>{removals.delete(link.to);showPending();drawPending();drawSaved();redrawCards();}));staged.append(row);
       }
     }
     main.append(el('h4','Custom effects'),el('p','Set your own values on a separate TEST effect. The ability’s existing effects and original records stay unchanged. Local preview only.','sub'),
       button('Add custom effect',()=>openEffectComposer('t_buffs')),editor,cards,staged,feedback);
     compose.append(main);
     redrawCards();
   }
   drawSaved();
   drawPending();
 }
 // A later inline edit is an overlay, not a second independent cast preset.
 const scalar=f=>changed.get(fieldsKey(f.path))?.value??kitVal(current,f);
 function specialPowerActive(){
   const f=r.fields.find(x=>x.path[0]===specialScalingPath);
   if(!f)return false;
   const shape=JSON.parse(scalar(f));
   return Boolean(nativeSpecialScalingBases[shape.atk_base]);
 }
 function syncSpecialPower(){
   const f=r.fields.find(x=>x.path[0]===specialScalingPath);
   if(!f)return;
   const shape=JSON.parse(scalar(f)),selected=specialPowerActive();
   for(const {input,f:field,powerHint,normalDisabled} of inputs){
     if(field.powerOffset||specialRanks.includes(field.path[0])||['atk_base','atk_formula','atk_det','eff_type'].includes(field.path[0])){
       input.disabled=selected||normalDisabled;powerHint?.();
     }
   }
   const fixed=content.querySelector('.special-scaling-values');
   if(!fixed)return;
   const template=specialTemplate(r.raw,shape,data.nativeSpecialCalculationFamilies);
   fixed.hidden=!selected||!template;
   if(fixed.hidden){for(const x of fixed.querySelectorAll('input')){x.disabled=true;delete x.dataset.basis;}return;}
   const name=nativeSpecialScalingSummary(shape);
   fixed.querySelector('legend').textContent=name;
   fixed.querySelector('small').textContent=template[1]+' ? '+(shape.atk_base===100?'Absolute HP.':specialRankRange(shape,0)[2]?'Percent of maximum. Stored offset = percent ? 100.':'Native raw rank coefficients; calculation not verified.');
   for(const [i,x] of [...fixed.querySelectorAll('input')].entries()){
     const [min,max,offset]=specialRankRange(shape,i,template);
     x.disabled=min===max;x.min=min;x.max=max;
     x.setAttribute('aria-label',name+(i?' (max rank)':' (initial rank)'));
     x.previousElementSibling.textContent=(i?'Max rank':'Initial rank')+(offset?' (%)':'');
     const value=shape[x.dataset.fixedRank]+offset;
     if((document.activeElement!==x&&x.validity.valid&&x.value!==String(value))||x.dataset.basis!==String(shape.atk_base))x.value=value;
     x.dataset.basis=String(shape.atk_base);
   }
 }

 const rawField=r.table==='Skill'&&rawTargetingField(r);
 const pendingRaw=()=>rawField?JSON.parse(scalar(rawField)):{};
 const pendingTemplate=()=>{
   const field=targetingTemplateField(r),id=field&&scalar(field);
   return id&&data.targetingTemplates.find(t=>t.id===id)?.geometry;
 };
 function changeRaw(patch){
   const id=fieldsKey(rawField.path),value=JSON.stringify(patch);
   if(value===kitVal(current,rawField))changed.delete(id);
   else changed.set(id,{f:rawField,value});
 }
 function clearRawGeometry(){
   if(!rawField)return;
   const patch=pendingRaw();
   for(const key of nativeTargetingKeys)delete patch[key];
   changeRaw(patch);
 }
 function pendingGeometryValue(f){
   const key=f.path[0];
   if(f.experimentalChildPayoffValue){
     const payoff=r.fields.find(x=>x.experimentalChildPayoff&&x.path[1]===f.path[1]);
     if(payoff&&!changed.has(fieldsKey(f.path))&&!draft[entryKey(u.id,current,f.path)])return JSON.parse(scalar(payoff))[f.path[2]];
   }
   const paired=r.fields.find(x=>x.nativeAbilityPreset==='selectable_target_num');
   if(key==='target'&&paired&&scalar(paired)!==paired.before)return JSON.parse(scalar(paired)).target;
   if(!rawField||!rawTargetingKeys.includes(key))return scalar(f);
   const direct=scalar(f);
   return pendingRaw()[key]??(direct!==f.before?direct:pendingTemplate()?.[key]??direct);
 }
 function effectiveTargetingDraft(){
   const effective={...r.raw},template=pendingTemplate();
   if(template){
     for(const key of nativeTargetingKeys)delete effective[key];
     Object.assign(effective,template);
   }
   for(const f of r.fields){
     const key=f.path[0];
     if(f.path.length!==1)continue;
     const value=scalar(f);
     if(value===f.before)continue;
     if(targetingPreviewKeys.includes(key)&&Number.isSafeInteger(value))effective[key]=value;
     else if(f.kind==='preset'&&[castAnchorPath,protectiveCastPath,'$piercing','$nativeAbility:selectable_target_num'].includes(key)){
       const patch=JSON.parse(value);
       if(f.nativeAbilityPreset)for(const field of Object.keys(JSON.parse(f.before)))
         if(!Object.hasOwn(patch,field))delete effective[field];
       for(const field of targetingPreviewKeys)if(Object.hasOwn(patch,field))effective[field]=patch[field];
     }
   }
   // Materialization also applies the raw override last. Only the final tuple
   // goes to the renderer; do not re-validate against the original editor choices.
   Object.assign(effective,pendingRaw());
   if(effective.range_m!=null&&effective.range_l!=null&&effective.range_m>effective.range_l)return null;
   return targetingPreviewSnapshot(effective);
 }
 function castDistance(anchor){
   const value=scalar(anchor);
   return pendingRaw().range_l??(value===anchor.before?pendingTemplate()?.range_l:undefined)??anchor.choices.find(o=>o.value===value)?.distance??0;
 }
 function pendingRangeIssue(){
   if(r.table!=='Skill')return '';
   const template=pendingTemplate();
   const get=key=>{
     const f=r.fields.find(x=>x.path.length===1&&x.path[0]===key);
     if(Object.hasOwn(pendingRaw(),key))return pendingRaw()[key];
     if(f&&scalar(f)!==f.before)return scalar(f);
     return template?template[key]:r.raw[key];
   };
   return rangeIssue(get('range_m'),castAnchorField(r)?castDistance(castAnchorField(r)):get('range_l'));
 }
 const aimKeys=new Set([...targetingPreviewKeys,'$piercing']);
 let liveAim=null,aimTimer=0,aimRequest=null,aimEpoch=0;
 let savedAim,tupleExpanded=false;
 function targetingComparisonText(values,kind){
   if(!values)return 'Not available';
   const exact={...r,raw:{...r.raw,...values}};
   const panels=(x,unit)=>Number.isSafeInteger(x)?x+' '+(x===1?unit:unit+'s'):'not recorded';
   if(kind==='cast'){
     const max=values.range_l,min=values.range_m;
     if(max===0||max==null&&castAnchorField(r)&&values.range_s==null&&values.range_h==null)return 'Self (0 tiles)';
     if(!Number.isSafeInteger(max))return 'Not recorded';
     const range=Number.isSafeInteger(min)&&min>0&&min!==max?min+'–'+max+' tiles':panels(max,'tile');
     const shape=values.range_s!=null?targetMeaning(exact,'range_s',values.range_s):'';
     return shape?range+' · '+shape:range;
   }
   if(kind==='area'){
     const shape=values.eff_s!=null?targetMeaning(exact,'eff_s',values.eff_s):'';
     const radius=Number.isSafeInteger(values.eff_l)?panels(values.eff_l,'tile')+' radius':'';
     return [shape,radius].filter(Boolean).join(' · ')||'Not recorded';
   }
   if(kind==='mitigation'){
     const area=nativeAttackResistanceClass(values)==='area';
     return area?'Area Attack Res / Area Attack Res Piercing':'Unit Attack Res / Unit Attack Res Piercing';
   }
   if(kind==='height')return 'Cast '+panels(values.range_h,'level')+' · Area '+panels(values.eff_h,'level');
   return values.target!=null?(workbenchAttackTargetLabel(exact,values.target)||targetMeaning(exact,'target',values.target)||'See exact tuple'):'Not recorded';
 }
 let comparison=null;
 function compareTargeting(saved,effective){
   if(!comparison)return;
   comparison.status.textContent='Showing current targeting settings. Battle behavior is not being tested.';
   comparison.box.setAttribute('aria-busy','false');
   for(const [kind,cells] of comparison.rows){
     const before=targetingComparisonText(saved,kind),after=targetingComparisonText(effective,kind);
     cells[0].textContent=before;cells[1].textContent=after;
     cells[1].dataset.targetingChanged=String(before!==after);
   }
   const control=targetControl('range_l'),extra=content.querySelector('[data-missing-targeting-key="range_l"]');
   // Reflect the confirmed effective reach without staging a second edit or stealing focus.
   if(control&&castAnchorField(r)&&control!==document.activeElement){
     const range=Number.isSafeInteger(effective.range_l)?effective.range_l:
       targetingComparisonText(effective,'cast')==='Self (0 tiles)'?0:null;
     if(range!==null&&Number(control.value)!==range)control.value=String(range);
   }
   if(extra&&extra!==document.activeElement&&Object.hasOwn(pendingRaw(),'range_l'))
     extra.value=String(pendingRaw().range_l);
 }
 function targetingComparisonPanel(){
   const box=el('section',undefined,'kit-panel ability-targeting-comparison');
   box.setAttribute('aria-label','Effective targeting comparison');
   const title=el('h4','Targeting at a glance');
   const note=el('p','Cast reach is where you can aim. Effect area is what the ability covers once aimed.','sub');
   const table=el('table'),head=el('thead'),header=el('tr'),body=el('tbody');
   for(const name of ['Field','Saved','Current preview']){const h=el('th',name);h.scope='col';header.append(h);}
   head.append(header);table.append(head,body);
   const rows=new Map();
   for(const [key,name] of [['cast','Cast reach'],['area','Effect area'],['recipient','Recipients'],['height','Height limits'],['mitigation','Attack resistance lane']]){
     const tr=el('tr'),label=el('th',name),before=el('td','–'),after=el('td','–');label.scope='row';
     tr.dataset.targetingComparisonField=key;tr.append(label,before,after);body.append(tr);rows.set(key,[before,after]);
   }
   const status=el('p','Waiting for the targeting preview.','sub');status.setAttribute('role','status');
   box.append(title,note,table,status);comparison={box,rows,status};
   return box;
 }
 function appendPreviewTuple(surface,values){
   if(!savedAim){
     const copy=copies[current];
     savedAim=copy?materializeFullFork(u)?.['Skill:'+copy.iname]:r.raw;
   }
   compareTargeting(savedAim,values);
   const tuple=surface.nextElementSibling;
   const fields=tuple.querySelector('dl');
   tuple.hidden=false;
   const differs=savedAim&&rawTargetingKeys.some(key=>(savedAim[key]??null)!==(values[key]??null));
   tuple.querySelector('summary').textContent=!savedAim?'Exact preview targeting tuple':differs?'Exact targeting tuple · saved → preview':'Exact saved targeting tuple';
   const effective={...r,raw:{...r.raw,...values}};
   for(const key of rawTargetingKeys){
     const value=values[key]??null,old=savedAim?.[key]??null;
     const meaning=targetMeaning(effective,key,value)||'Unmapped value '+value;
     let row=fields.querySelector('[data-preview-key="'+key+'"]');
     if(!row){
       row=el('div');row.dataset.previewKey=key;
       row.append(el('dt',key),el('dd'),el('small','','sub'));fields.append(row);
     }
     const cell=row.querySelector('dd'),control=targetControl(key);
     if(!cell.contains(document.activeElement)){
       cell.replaceChildren();
       if(control&&!control.disabled&&control.type!=='hidden'){
         const editor=inlineControl(control,'Edit '+key+' inline');
         cell.append(editor);
       }else cell.textContent=String(value??'—');
     }
     row.querySelector('small').textContent=targetingLabels[key]+' · '+meaning+
       (savedAim&&old!==value?' · '+(old??'—')+' → '+(value??'—'):control?.tagName==='SELECT'?' · Code '+value:'');
   }
 }
 function targetControl(key){
   if(key==='range_l'&&controlFor(castAnchorPath))return controlFor(castAnchorPath);
   return inputs.find(({f,input})=>!input.disabled&&f.path.length===1&&f.path[0]===key)?.input||
     content.querySelector('[data-missing-targeting-key="'+key+'"]');
 }
 // Bind the preview to the same controls as the exact tuple. Keep a focused
 // caption mounted across asynchronous responses, including partial numbers.
 function bindAimCaptions(surface){
   const keys={'Range':'range_l','Maximum cast range':'range_l','Minimum cast range':'range_m',
     'Range Height':'range_h','Area Height':'eff_h','Area size':'eff_l','Area radius':'eff_l',
     'Cast width':'range_w','Area width':'eff_w','Cast pattern':'range_s','Area pattern':'eff_s',
     'Targets':'selectable_target_num','Target Area':'eff_l'};
   for(const label of surface.querySelectorAll('dl dt')){
     const name=label.textContent.trim(),key=keys[name],cell=label.nextElementSibling;
     if(!key||!cell)continue;
     const text=cell.textContent;
     if(name==='Target Area'&&!/radius|one tile per target/i.test(text))continue;
     const control=targetControl(key);
     if(!control||control.disabled)continue;
     cell.replaceChildren();
     const refresh=()=>{if(surface.isConnected)updateLiveAim();};
     const parts=name==='Range'&&text.match(/^(\d+)–(.+)$/);
     if(parts){
       inlineButton(cell,parts[1],targetControl('range_m'),'Preview minimum range',refresh);
       cell.append('–');
     }
     inlineButton(cell,parts?parts[2]:text,control,'Preview '+name,refresh);
   }
 }
 function updateLiveAim(){
   if(!liveAim)return;
   const surface=liveAim,run=++aimEpoch;
   const editing=()=>surface.contains(document.activeElement)&&document.activeElement.matches('[data-inline-value]');
   const status=(state,message)=>{
     surface.dataset.state=state;
     if(comparison){
       comparison.box.setAttribute('aria-busy',String(state==='pending'));
       comparison.status.textContent=state==='pending'?'Updating the current preview.':message;
       for(const cells of comparison.rows.values())cells[1].textContent=state==='pending'?'Updating…':'Not confirmed';
     }
     if(!editing())surface.textContent=message;
     else if(state==='error'){
       surface.querySelector('.ability-tile-grid')?.remove();
       review.textContent=message;
     }
   };
   // Keep the tuple under the pointer while the asynchronous preview is refreshed.
   const pinned=surface.nextElementSibling?.open&&surface.offsetHeight;
   if(pinned)surface.style.minHeight=pinned+'px';
   surface.nextElementSibling?.querySelectorAll('[data-preview-key]').forEach(row=>{
     const control=targetControl(row.dataset.previewKey),editor=row.querySelector('[data-inline-value]');
     if(control&&editor&&editor!==document.activeElement)editor.value=control.value;
   });
   const issue=pendingRangeIssue();
   if(issue){status('error',issue);review.textContent=issue;return;}
   clearTimeout(aimTimer);aimRequest?.abort();
   const q=new URLSearchParams({unit:u.id,id:r.id,revision:data.revision});
   const effective=effectiveTargetingDraft();
   if(!effective){status('error','Minimum cast range cannot exceed maximum cast range.');return;}
   const differsFromDelivery=r.fields.some(f=>f.geometryRadius&&
     !exactDeliveryGeometrySeen(r,f,pendingGeometryValue(f),pendingGeometryValue));
   q.set('rawTargeting',JSON.stringify(effective));
   status('pending','Updating targeting.');
   aimTimer=setTimeout(async()=>{
     if(!surface.isConnected||run!==aimEpoch)return;
     const req=new AbortController();aimRequest=req;
     try{
       const response=await fetch(root+'/ability-detail?'+q,{signal:req.signal,cache:'no-store'});
       if(!response.ok)throw Error('Targeting details are available; the tile preview could not load.');
       const body=await response.json();
       if(!surface.isConnected||run!==aimEpoch)return;
       if(!body.aim){status('unmapped','No verified targeting diagram for these fields.');return;}
       if(editing()){
         const next=el('div');next.innerHTML=body.aim;
         const grid=next.querySelector('.ability-tile-grid'),prior=surface.querySelector('.ability-tile-grid');
         if(!grid)prior?.remove();
         else if(prior)prior.replaceWith(grid);
         else surface.prepend(grid);
         appendPreviewTuple(surface,body.tuple||r.raw);
         surface.dataset.state=grid?'ready':'unmapped';
         return;
       }
       surface.innerHTML=body.aim;surface.style.minHeight='';
       bindAimCaptions(surface);
       const heading=surface.querySelector('h4');
       if(heading)heading.textContent='TEST targeting';
       appendPreviewTuple(surface,body.tuple||r.raw);
       if(differsFromDelivery)surface.append(el('p','This shape and distance are allowed in TEST. No exact match in this ability’s delivery family; game behavior has not been verified.','sub'));
       surface.dataset.state=surface.querySelector('.ability-tile-grid')?'ready':'unmapped';
     }catch(error){
       if(error.name==='AbortError'||!surface.isConnected||run!==aimEpoch)return;
       status('error',error.message);
       appendPreviewTuple(surface,effective);
       if(comparison)comparison.status.textContent=error.message;
     }
   },120);
 }
 function setAbilityTargetingTemplate(template){
   const f=targetingTemplateField(r);if(!f)return;
   clearRawGeometry();
   for(const x of r.fields.filter(x=>nativeTargetingKeys.includes(x.path[0])||
     [castAnchorPath,protectiveCastPath,targetingTemplatePath].includes(x.path[0]))){
     const id=fieldsKey(x.path),next=x===f?(template?.id||f.before):x.before;
     changed.delete(id);
     if(next!==kitVal(current,x))changed.set(id,{f:x,value:next});
   }
   showPending();drawChips();updateLiveAim();
   // Repaint field values without losing any queued effect references.
   for(const {f:field,input} of inputs){
     const key=field.path[0];
     if(nativeTargetingKeys.includes(key)||[castAnchorPath,protectiveCastPath,targetingTemplatePath].includes(key)){
       const value=key===castAnchorPath?castDistance(field):pendingGeometryValue(field);
       if(field.geometryRadius)populateGeometryChoices(input,r,field,pendingGeometryValue,value);
       else if(input.tagName==='SELECT'&&![...input.options].some(o=>o.value===String(value)))
         input.add(new Option(abilityChoiceText(r,field,value),String(value)));
       input.value=value??'';
     }
   }
   const missing=content.querySelectorAll('[data-missing-targeting-key]');
   for(const input of missing){
     const key=input.dataset.missingTargetingKey;input.value=pendingRaw()[key]??pendingTemplate()?.[key]??r.raw[key]??'';
   }
   syncSourceEditors();renderWorkspaceReview();
   content.querySelector('[data-refresh-targeting-templates]')?.dispatchEvent(new Event('input'));
 }
 function addTargetingTemplates(){
   const f=targetingTemplateField(r);if(!f)return;
   const panel=el('details',undefined,'kit-panel');
   panel.dataset.abilityEditorSection='targeting';panel.append(el('summary','Launcher targeting templates'));
   const status=el('p','','sub'),results=el('div',undefined,'bar'),source=el('details'),nav=el('div',undefined,'bar');
   const search=el('input');search.type='search';search.setAttribute('aria-label','Find a targeting template');
   search.placeholder='Find shape, range, or source ability';search.dataset.refreshTargetingTemplates='';
   const toggle=el('label'),all=el('input');all.type='checkbox';
   toggle.append(all,document.createTextNode(' Include other native targeting contexts'));
   const relevant=w=>[r.raw.type,r.raw.timing,r.raw.target,r.raw.selfsel].every((v,i)=>(v??null)===w[i+2]);
   const exact=w=>relevant(w)&&(r.raw.slot??null)===w[6]&&(r.raw.eff_type??null)===w[7];
   let offset=0;
   const choose=setAbilityTargetingTemplate;
   function render(){
     const q=search.value.trim().toLowerCase(),selected=pendingGeometryValue(f);
     const named=t=>q.length>=5&&t.witnesses.some(w=>String(w[0]+' '+(w[1]||'')).toLowerCase().includes(q));
     const options=data.targetingTemplates.filter(t=>
       (all.checked||t.witnesses.some(relevant)||named(t))&&
       (!q||geometryTemplateText(t.geometry).toLowerCase().includes(q)||named(t)));
     if(q)options.sort((a,b)=>Number(named(b))-Number(named(a)));
     status.textContent=options.length+' distinct targeting templates · '+(options.length?'showing '+(offset+1)+'–'+Math.min(offset+18,options.length):'no match');
     results.replaceChildren();nav.replaceChildren();source.replaceChildren();source.hidden=!selected;
     for(const t of options.slice(offset,offset+18)){
       const hit=button(geometryTemplateText(t.geometry)+' ('+t.witnesses.length+')',()=>choose(t));
       hit.dataset.targetingTemplate=t.id;
       if(!t.witnesses.some(relevant)){
         hit.append(el('small',' · geometry only'));
         hit.title='From another native ability context. Keeps this ability’s recipients and effects.';
       }
       setPressed(hit,selected===t.id);results.append(hit);
     }
     if(offset)nav.append(button('Previous templates',()=>{offset=Math.max(0,offset-18);render();}));
     if(offset+18<options.length)nav.append(button('More templates',()=>{offset+=18;render();}));
     const t=selected&&data.targetingTemplates.find(t=>t.id===selected);
     if(t){
       const matched=t.witnesses.filter(exact),rows=[...matched,...t.witnesses.filter(w=>!exact(w))],ul=el('ul');
       source.append(el('summary',rows.length+' Launcher source abilities'),
         el('p',matched.length+' source abilities share this delivery context. Others witness the geometry only. This is not an in-game check.','sub'));
       for(const w of rows)ul.append(el('li',(w[1]||w[0])+' ('+w[0]+')'+(exact(w)?' · same delivery':'')));
       source.append(ul);
     }
   }
   search.oninput=all.onchange=()=>{offset=0;render();};
   panel.append(el('p','Pick one exact cast-and-area shape, with every source grouped below it. Applies geometry only; it retains the receiver, effects and costs.','sub'),search,toggle,status,results,nav,source,
     button('Use original targeting geometry',()=>choose(null)));
   panel.addEventListener('toggle',()=>{if(panel.open)render();});
   if(pendingGeometryValue(f)){panel.open=true;render();}
   content.append(panel);
 }
 function makeLiveAim(){
   if(!switchable||r.raw.type!==1||!u.records.includes('Skill:'+r.id))return null;
   const region=el('section',undefined,'kit-panel');
   region.setAttribute('aria-label','Live targeting preview');
   region.dataset.abilityEditorSection='targeting';
   const body=el('div',undefined,'dossier-archive-aim');
   body.dataset.liveTargeting='true';
   const tuple=el('details');tuple.dataset.previewTuple='true';tuple.hidden=true;tuple.open=tupleExpanded;
   tuple.ontoggle=()=>{if(tuple.isConnected)tupleExpanded=tuple.open;if(!tuple.open)body.style.minHeight='';};
   tuple.append(el('summary','Exact targeting tuple'),el('dl',undefined,'unit-fields'));
   region.append(targetingComparisonPanel(),body,tuple);
   liveAim=body;updateLiveAim();return region;
 }
 function addCastPresets(){
   const f=protectiveCastField(r),anchor=castAnchorField(r);
   if(!f&&!anchor)return;
   const region=el('section',undefined,'kit-panel'),choices=el('div',undefined,'bar');
   region.dataset.abilityEditorSection='targeting';
   region.setAttribute('aria-label','Cast targeting');
   region.append(el('h3','Cast targeting'));
   if(anchor){
     const row=el('label',undefined,'kit-field'),input=el('input');
     input.type='number';input.min=0;input.max=9;input.step=1;input.required=true;
     row.append(el('strong','Cast range'),input,el('small','0 = Self; 1–9 = cast distance in tiles. Keeps area, recipients, effects and costs.'));
     input.value=castDistance(anchor);
     input.setAttribute('aria-label','Cast range');
     inputs.push({input,f:anchor});
     input.oninput=()=>{
       const chosen=anchor.choices.find(o=>o.distance===input.valueAsNumber);
       if(!chosen){review.textContent='Enter a whole cast range from 0 to 9.';return;}
       if(f&&pendingGeometryValue(f)!==f.before){
         changed.delete(fieldsKey(f.path));
         if(kitVal(current,f)!==f.before)changed.set(fieldsKey(f.path),{f,value:f.before});
       }
       if(Object.hasOwn(pendingRaw(),'range_l')||pendingTemplate()?.range_l!=null){
         changeRaw({...pendingRaw(),range_l:chosen.distance});
         showPending();drawChips();updateLiveAim();return;
       }
       const key=fieldsKey(anchor.path);
       if(chosen.value===kitVal(current,anchor))changed.delete(key);else changed.set(key,{f:anchor,value:chosen.value});
       showPending();drawChips();updateLiveAim();
     };
     region.append(row);
   }
   if(!f){content.append(region);return;}
   const extra=el('details');extra.append(el('summary','Launcher cast templates'),
     el('p','These full templates also set a one-tile Plus area. Use Cast range above to keep the current area.','sub'));
   const pending=pendingGeometryValue(f),active=f.choices.find(o=>o.value===pending);
   extra.open=Boolean(active?.distance);
   for(const o of f.choices){
     const pick=button(o.label,()=>{
       clearRawGeometry();
       const field=fieldsKey(f.path),template=targetingTemplateField(r);
       if(template&&pendingGeometryValue(template)){
         changed.delete(fieldsKey(template.path));
         if(kitVal(current,template)!==template.before)changed.set(fieldsKey(template.path),{f:template,value:template.before});
       }
       if(anchor&&pendingGeometryValue(anchor)!==anchor.before){
         changed.delete(fieldsKey(anchor.path));
         if(kitVal(current,anchor)!==anchor.before)changed.set(fieldsKey(anchor.path),{f:anchor,value:anchor.before});
       }
       if(o.distance){
         for(const x of r.fields.filter(x=>protectiveCastKeys.includes(x.path[0]))){
           const key=fieldsKey(x.path);
           changed.delete(key);
           if(kitVal(current,x)!==x.before)changed.set(key,{f:x,value:x.before});
         }
       }
       changed.delete(field);
       if(o.value!==kitVal(current,f))changed.set(field,{f,value:o.value});
       draw();showPending();drawChips();
       content.querySelector('[data-cast-tuple="'+(o.distance||'original')+'"]')?.focus();
     });
     setPressed(pick,o===active);pick.dataset.castTuple=o.distance||'original';choices.append(pick);
   }
   extra.append(choices);
   if(active?.distance)extra.append(el('p','Source: '+active.id+'. '+(active.distance==='1'?
     'Native hit-barrier delivery; this magic-only transplant has not been battle-tested.':
     'Native ally-buff delivery; the barrier combination is a local TEST preview, not battle-verified.'),'sub'));
   region.append(extra);content.append(region);
 }
 function drawFormula(){
   const panel=content.querySelector('[data-formula-notes]');
   if(!panel)return;
   const base=controlFor('atk_base'),mode=controlFor('atk_formula');
   if(specialPowerActive()){
     const shape=JSON.parse(scalar(r.fields.find(x=>x.path[0]===specialScalingPath)));
     panel.textContent=specialRankText(shape);
     for(const x of inputs)if(x.f.weight)x.input.disabled=true;
     return;
   }
   const stat=base.selectedOptions[0]?.textContent;
   const bonus=mode?.value==='1';
   const terms=bonus?['ATK/MAG parameter']:['DEX','AGI','Luck'];
   const weights=inputs.filter(x=>x.f.weight);
   weights.forEach(({input},i)=>{
     input.disabled=i>=terms.length;
     const row=input.closest('label');
     row.hidden=input.disabled;
     if(!input.disabled)row.querySelector('strong').textContent=bonus
       ?'T1 · '+terms[i]+' (stored value)'
       :'T'+(i+1)+' · '+terms[i]+' (%)';
   });
   if(panel.contains(document.activeElement))return;
   panel.replaceChildren();
   const equation=el('div');
   panel.append(equation);
   if(!['1','3'].includes(base.value)){
     equation.textContent=stat+' · No verified scaling equation for this basis.';
     return;
   }
   inlineButton(equation,stat,base,'Formula scaling stat',drawFormula);
   if(!mode){
     equation.append(' · No formula recorded. The local model uses the base stat alone.');
     return;
   }
   if(mode.value==='1'){
     const bonusWeight=weights[0]?.input;
     equation.textContent='';
     inlineButton(equation,stat,base,'Formula scaling stat',drawFormula);
     if(bonusWeight){
      equation.append(' · Type 1 · T1 stored value: ');
      inlineButton(equation,bonusWeight.validity.valid?bonusWeight.value:'Check T1',bonusWeight,'Formula T1 parameter',drawFormula);
     }
     const value=bonusWeight?.validity.valid?bonusWeight.valueAsNumber:null;
     const effective=value===null?null:100+value;
     panel.append(el('small','Confirmed Type 1 rule: T1 is a percentage bonus to base ATK/MAG. Effective scaling is base stat × (100 + T1)%; T1=20 gives 120% of base ATK/MAG'+
       (effective===null?' (check T1).':' · current T1='+value+' gives '+effective+'% of base ATK/MAG.')+
       ' Damage modifier potency is separate.'));
     return;
   }
   for(const [i,{input}] of weights.entries()){
     if(input.disabled)continue;
     equation.append(' + trunc(');
     inlineButton(equation,input.validity.valid?input.value+'%':'Check T'+(i+1),input,'Formula T'+(i+1),drawFormula);
     equation.append(' × '+terms[i]+')');
   }
   panel.append(el('small','Type 0 · Weighted stats. Scaling before potency and defenses. '+
     'T1 adds DEX, T2 adds AGI and T3 adds Luck; each term truncates separately.'));
 }
 function addField(box,field){
   if(field.path[0]===gearTriggerPath||field.path[0]===privateBestowedPath||field.path[0]===privateEquipConditionPath||field.path[0]===nativeAdditionalPath||field.path[0]===linkedProximityPath||field.path[0]===castTempoPath||castTempoField(r)&&workbenchCastKeys.includes(field.path[0]))return;
   const f=r.table==='Skill'?abilityField(r,field):field;
   const removed=copies[current]?.effectRemoval;
   if(removed?.lane===f.path[0]&&f.path[1]===removed.index)return;
   const edge=graph.get(base)?.paths.get(fieldsKey(f.path));
   if(edge?.shared)return;
   const row=el('label',undefined,'kit-field'),label=el('strong',r.table==='Unit'?directUnitLabels.get(f.path[2])||f.name:f.name),baseline=kitVal(current,f);
   let input;
   if(f.kind==='reference'){
     input=el('select');
     for(const ref of refOptions(u,f,current)){
       const key=copies[ref.id]?.source||f.target+':'+ref.id;
       if(!graph.has(key)&&!gearAbilityAssignment(u,r,f,ref.id))continue;
       if(variants[u.id]?.fullFork&&ref.id!==baseline&&!copies[ref.id]&&formRecord(key)!==key)continue;
       if(variants[u.id]?.copyOnWrite&&ref.id===f.before&&copies[baseline]?.source===key)continue;
       const o=el('option',(f.refText?f.refText(ref.id):referenceText(f.target,ref.id)).name);o.value=ref.id;input.append(o);
     }
   }else if(f.kind==='preset'){input=el('select');presetOptions(input,f);}
   else if(f.kind==='choice'){
     input=el('select');
     if(f.path[0]==='selectable_target_num')input.setAttribute('aria-label','Maximum selected targets');
     if(f.geometryRadius)populateGeometryChoices(input,r,f,pendingGeometryValue,pendingGeometryValue(f));
     else for(const v of f.choices){
       const name=f.buffEnum?buffEnumLabel(f,v):f.choiceText?f.choiceText(v):String(v);
       const o=el('option',name);o.value=String(v);input.append(o);
     }
   }else if(f.kind==='text'){
     input=el(f.path[1]?.endsWith('Expr')?'textarea':'input');
     if(input.tagName==='TEXTAREA')input.rows=3;
     input.required=true;input.maxLength=12000;
   }else{
     input=el('input');input.type='number';input.min=f.min;input.max=f.max;input.step=1;input.required=true;
   }
   input.dataset.path=fieldsKey(f.path);
   if(f.nativeAbilityPreset==='selectable_target_num')input.setAttribute('aria-label','Maximum selected targets');
   if(f.weight)input.dataset.weight=f.path[0];
   input.disabled=input.tagName==='SELECT'?input.options.length<2:f.kind!=='text'&&f.min===f.max;
   const initial=pendingGeometryValue(f);
   if(f.kind==='choice'&&!Array.from(input.options).some(o=>o.value===String(initial))){
     input.add(new Option(abilityChoiceText(r,f,initial),String(initial)));input.disabled=false;
   }
   if(f.path[0]===specialScalingPath&&!Array.from(input.options).some(o=>o.value===initial)){
     const currentChoice=f.choices.find(o=>o.value===initial);
     input.add(new Option(currentChoice?.legacy?currentChoice.label+' (legacy draft)':nativeSpecialScalingSummary(JSON.parse(initial))||'Recorded scaling',initial));
   }
   input.value=initial;
   const cast=protectiveCastField(r);
   if(cast&&protectiveCastKeys.includes(f.path[0])&&pendingGeometryValue(cast)!==cast.before)return;
   if(switchable&&
       (f.kind==='choice'&&!reserved(f)||!f.kind&&!reserved(f)&&abilityUntranslatedField(f))&&label.textContent!==f.path.join('.'))
     label.append(el('code',' · '+f.path.join('.')));
   const offsetHint=f.powerOffset?el('small',undefined,'sub'):null;
   const drawPower=()=>{
     if(!offsetHint||offsetHint.contains(document.activeElement))return;
     if(specialPowerActive()){
       offsetHint.textContent='Edited in Special scaling above.';offsetHint.removeAttribute('title');return;
     }
     offsetHint.dataset.damageOffsetHelp=f.path[0];
     const v=input.valueAsNumber;
     offsetHint.replaceChildren(input.validity.valid?'100 '+(v<0?'− ':'+ ')+Math.abs(v)+' = ':'');
     inlineButton(offsetHint,input.validity.valid?(input.valueAsNumber+100)+'%':'Check value',input,
       f.path[0]==='eff_val1'?'Max rank modifier (%)':'Initial rank modifier (%)',drawPower,100);
     offsetHint.append('. Not final damage.');
     offsetHint.title=damageOffsetHelp(v);
   };
   drawPower();
   input.addEventListener('input',()=>{
     const value=readControl(input,f),id=fieldsKey(f.path);
     const field=f.path[0];
     if(field==='target'&&value!==10){
       const paired=r.fields.find(x=>x.nativeAbilityPreset==='selectable_target_num');
       if(paired&&scalar(paired)!==paired.before){
         const pairedKey=fieldsKey(paired.path),saved=kitVal(current,paired);
         if(saved===paired.before)changed.delete(pairedKey);else changed.set(pairedKey,{f:paired,value:paired.before});
         const pairedControl=inputs.find(x=>x.f===paired||fieldsKey(x.f.path)===pairedKey);
         if(pairedControl)pairedControl.input.value=paired.before;
       }
     }
     if(rawField&&rawTargetingKeys.includes(field)&&(Object.hasOwn(pendingRaw(),field)||pendingTemplate()?.[field]!=null)){
       if(!input.checkValidity()){review.textContent='Check '+f.name+' before saving.';return;}
       changeRaw({...pendingRaw(),[field]:value});
     }else if(value===baseline)changed.delete(id);else changed.set(id,{f,value});
     row.classList.toggle('kit-changed',changed.has(id));
     if(f.experimentalChildPayoff){
       const shape=JSON.parse(value);
       for(const {input:control,f:param} of inputs.filter(x=>x.f.experimentalChildPayoffValue&&x.f.path[1]===f.path[1])){
         const path=fieldsKey(param.path),saved=kitVal(current,param),next=shape[param.path[2]];
         control.value=next;
         if(next===saved)changed.delete(path);else changed.set(path,{f:param,value:next});
         control.closest('label')?.classList.toggle('kit-changed',next!==saved);
       }
     }
     if(field==='atk_formula'){
       for(const {input:weight,f:param} of inputs.filter(x=>x.f.weight)){
         const path=fieldsKey(param.path),saved=kitVal(current,param);
         const next=value===baseline?saved:value===1?(param.path[0]==='atk_formula_t1'?20:0):param.before;
         weight.value=next;
         if(next===saved)changed.delete(path);else changed.set(path,{f:param,value:next});
         weight.closest('label').classList.toggle('kit-changed',next!==saved);
       }
     }
     drawPower();
     for(const entry of inputs)if(entry.f.geometryRadius===f.path[0])
       populateGeometryChoices(entry.input,r,entry.f,pendingGeometryValue,pendingGeometryValue(entry.f));
     showPending();drawChips();
     if(f.nativeAbilityPreset==='selectable_target_num'){
       const targetControl=inputs.find(x=>x.f.path[0]==='target');
       if(targetControl)targetControl.input.value=String(pendingGeometryValue(targetControl.f));
     }
     if(aimKeys.has(f.path[0])||f.nativeAbilityPreset==='selectable_target_num'||f.path[0]==='selectable_target_num')updateLiveAim();
   });
   inputs.push({input,f,powerHint:drawPower,normalDisabled:input.disabled});row.append(label,input);
   if(f.path[0]===specialScalingPath){
     const fixed=el('fieldset');fixed.className='special-scaling-values';
     fixed.append(el('legend'),el('small'));
     for(const [i,k] of specialRanks.entries()){
       const label=el('label'),amount=el('input');
       amount.type='number';amount.step=1;amount.min=0;amount.max=Number.MAX_SAFE_INTEGER;amount.required=true;amount.dataset.fixedRank=k;
       amount.setAttribute('aria-label',i?'Fixed HP damage (max rank)':'Fixed HP damage (initial rank)');
       label.append(el('strong',i?'Max rank':'Initial rank'),amount);fixed.append(label);
       amount.oninput=()=>{
         if(!amount.validity.valid){review.textContent='Check the rank value and range.';return;}
         const shape=JSON.parse(input.value);
         shape[k]=amount.valueAsNumber-specialRankRange(shape,i)[2];
         const value=JSON.stringify(shape);
         for(const option of [...input.options])if(option.dataset.customFixed)option.remove();
         const originalOption=[...input.options].find(o=>o.value===value);
         if(!originalOption){const option=new Option(specialRankText(shape),value);option.dataset.customFixed='1';input.add(option);}
         input.value=value;if(value===kitVal(current,f))changed.delete(fieldsKey(f.path));else changed.set(fieldsKey(f.path),{f,value});
         showPending();drawChips();
       };
     }
     row.append(fixed);
   }
   if(switchable&&input.type==='number'){
     const saved=kitVal(current,f);
     if(Number.isFinite(saved))row.append(el('small','Saved '+saved,'ability-saved-number'));
   }
   if(offsetHint)row.append(offsetHint);
   if(r.table==='Skill'&&f.kind==='text'&&f.path[1]?.endsWith('Expr')){label.textContent='Ability description (TEST)';input.dataset.testAbilityDescription='';row.append(el('small','English wording only. Edit mechanics separately.'));}
   if(f.path[0]===damageElementPath){
     const element=data.records['Unit:'+u.id]?.raw.elem?.[0];
     const inherit=[...input.options].find(o=>JSON.parse(o.value).elem_pri===1);
     if(inherit&&dossierElements[element])inherit.textContent+=' · '+dossierElements[element];
     row.append(el('small','A fixed element overrides the unit element for this skill only.'));
   }
   if(f.path[0]==='hit')row.append(el('small','A hit adjustment changes accuracy. Guaranteed Hit is a separate native setting, recorded as 100.'));
   if(f.path[0]==='crt_hit')row.append(el('small','Critical adjustment is independent of accuracy. Guaranteed Critical Hit uses native value 999.'));
   if(f.path[0]==='dupli')input.setAttribute('aria-label','Stack limit');
   if(f.nativeCounter)input.title='Native Skill witnesses: '+f.witnesses.map(w=>w.name+' ('+w.id+': '+w.cap+', '+w.bonus+')').join(' / ');
   if(f.hitTakenRamp)input.title='Native Skill witnesses: '+f.witnesses.map(w=>w.name+' ('+w.id+': '+w.cap+' hits, +'+w.bonus+')').join(' / ');
   if(f.path[0]==='atk_det')row.append(el('small','Attack mode and scaling stat stay independent.'));
   if(f.path[0]==='$piercing')row.append(el('small','Keeps the aim pattern and damage type.'));
   if(f.path[0]==='target'&&r.raw.type===1)row.append(el('small','Self selection is separate. A linked effect can affect the caster without changing the selected ally.'));
   if(f.path[0]==='eff_type')row.append(el('small','Delivery controls how this ability applies its linked effects.'));
   if(f.kind==='reference')row.append(el('small','Original: '+referenceText(f.target,f.before).name));
   else if(!f.kind)row.append(el('small','Original: '+f.before));
   // A fixed choice is information. Keep only live controls in the tab order.
   if(input.tagName==='SELECT'&&input.disabled&&input.options.length<2){
     input.replaceWith(el('span',input.selectedOptions[0]?.textContent||input.options[0]?.textContent||'Not set'));
   }
   box.append(row);
 }
 const useSetting=f=>!f.kind&&/^(count|cost|cap|hp_cost)/.test(f.path[0]);
 const castSetting=f=>/^(range_|charge|ct_spd)/.test(f.path[0])||f.path[0]==='$piercing';
 const areaSetting=f=>['eff_s','eff_l','eff_h','eff_w'].includes(f.path[0]);
 const recipientSetting=f=>f.nativeAbilityPreset==='selectable_target_num'||['target','selfsel','selectable_target_num'].includes(f.path[0]);
 const deliverySetting=f=>f.weight||f.hitTakenRamp||['dupli','hit','crt_hit','eff_type','eff_dst','atk_type','atk_base','atk_formula','atk_det','hp_bonus',damageElementPath,specialScalingPath].includes(f.path[0]);
 const reserved=f=>Boolean(f.nativeCounter)||useSetting(f)||castSetting(f)||areaSetting(f)||recipientSetting(f)||deliverySetting(f)||['bbrk','ctbreak','csbrk','barrier'].includes(f.path[0]);
 const groups=r.table==='Skill'?
  [['Cost and uses',useSetting],
   ['Cast targeting',castSetting],
   ['Effect area',areaSetting],
   ['Recipients',recipientSetting],
   ['Delivery and scaling',deliverySetting],
   ['Conditional damage scaling',f=>Boolean(f.nativeCounter)],
   ['Potency',f=>!f.legacyHitRamp&&!f.kind&&!reserved(f)&&!abilityUntranslatedField(f)],
   ['Linked effects and upgrades',f=>f.kind==='reference'],
   ['Barrier grant',f=>f.nativeAbilityPreset==='barrier'||f.barrierParameter],
   ['Break or interrupt',f=>['bbrk','ctbreak','csbrk'].includes(f.path[0])],
   ['Movement and reaction settings',f=>Boolean(f.nativeAbilityPreset)&&!['barrier','selectable_target_num'].includes(f.nativeAbilityPreset)&&!Object.hasOwn(nativeSpecialActionLabels,f.nativeAbilityPreset)&&!Object.hasOwn(nativeRawFlagLabels,f.nativeAbilityPreset)],
   ['Native record flags',f=>Object.hasOwn(nativeRawFlagLabels,f.nativeAbilityPreset)],
   ['Special native actions',f=>Object.hasOwn(nativeSpecialActionLabels,f.nativeAbilityPreset)],
   ['Other recorded choices',f=>f.kind==='choice'&&!reserved(f)],
   ['Advanced recorded values',f=>!f.legacyHitRamp&&!f.kind&&!reserved(f)&&abilityUntranslatedField(f)&&Number.isSafeInteger(f.min)&&Number.isSafeInteger(f.max)],
   ['English text',f=>f.kind==='text']]:
  r.table==='Unit'?directUnitGroups.map(([name,entries])=>[name,f=>f.path[0]==='status'&&f.path[1]===selectedTier&&entries.some(([id])=>id===f.path[2])]):
  [['Settings',f=>!f.experimentalChild&&!f.linkedHitStat&&f.kind!=='reference'&&f.kind!=='text'],['Conditional stat scaling',f=>Boolean(f.linkedHitStat)],...Array.from(new Set(r.fields.filter(f=>f.experimentalChild).map(f=>f.path[1]))).map(id=>[r.fields.find(f=>f.experimentalChild&&f.path[1]===id).childLabel+' (triggered effect)',f=>f.experimentalChild&&f.path[1]===id]),['Linked records',f=>f.kind==='reference'],['English text',f=>f.kind==='text']];
 function draw(){
   content.replaceChildren();inputs.length=0;sourceEditors.clear();laneOrder.clear();effectSummaries.clear();cleanseEditors.clear();liveAim=null;
   if(r.table==='Unit'){
     const bar=el('div',undefined,'bar');
     (r.raw.status||[]).forEach((_,i)=>{
       const b=button(i===r.raw.status.length-1?'Highest tier':'Tier '+(i+1),()=>{selectedTier=i;draw();content.querySelector('[aria-pressed="true"]')?.focus();});
       setPressed(b,i===selectedTier);bar.append(b);
     });
     content.append(el('p','Raw stats before job bonuses, board, Dream, or gear.','sub'),bar);
   }
   const live=makeLiveAim();if(live)content.append(live);
   addCastPresets();addTargetingTemplates();
   const ordered=bound?groups.map(([name,pick])=>[name,f=>pick(f)&&f.kind!=='reference']):groups;
   for(const [name,select] of ordered){
     const fields=r.fields.filter(select);
     const withAdds=name==='Linked effects and upgrades'&&r.table==='Skill';
     if(!fields.length&&!withAdds)continue;
     const advanced=name==='Advanced recorded values';
     const box=el('div',undefined,'kit-fields'),section=el(advanced?'details':'section',undefined,'kit-panel');
     for(const f of fields)addField(box,f);
     if(box.childElementCount||withAdds){
       section.append(el(advanced?'summary':'h3',name));
       if(advanced)section.append(el('p','These fields are available in the record editor, but some do not have a verified English mechanic name. Values are not relabeled as invented mechanics.','sub'));
       if(switchable)section.dataset.abilityEditorSection=workspaceGroup[name]||'settings';
       if(withAdds)section.querySelector('h3').textContent='Native links and reference abilities';
       if(name==='Break or interrupt')section.append(el('p','Magic damage under Counter-shield break destroys Magic Spikes.','sub'));
       if(name==='Barrier grant')section.append(el('p','Applies the ability’s own barrier. It does not break existing barriers.','sub'));
       if(box.childElementCount){
         if(withAdds){
           const details=el('details');details.append(el('summary','Native slot references'),box);section.append(details);
         }else section.append(box);
       }
       if(r.table==='Skill'&&name==='Recipients'&&switchable&&rawTargetingField(r)&&r.raw.type===1&&
            r.raw.target===10&&r.raw.range_l>0&&!r.raw.eff_l&&r.raw.eff_s!==100&&[0,1].includes(r.raw.selfsel)){
         const include=button('Allow targeting the caster',()=>{
           const currentValue=pendingRaw().selfsel??pendingTemplate()?.selfsel??pendingGeometryValue(r.fields.find(x=>x.path.length===1&&x.path[0]==='selfsel')||{path:['selfsel'],before:r.raw.selfsel});
           const value=currentValue===1?0:1;
           changeRaw({...pendingRaw(),selfsel:value});setPressed(include,value===1);
           const control=inputs.find(x=>x.f.path.length===1&&x.f.path[0]==='selfsel')?.input;
           if(control)control.value=String(value);
           showPending();drawChips();updateLiveAim();
         });
         include.dataset.allowCasterTarget='';
         const rawSelection=pendingRaw().selfsel??pendingTemplate()?.selfsel??pendingGeometryValue(r.fields.find(x=>x.path.length===1&&x.path[0]==='selfsel')||{path:['selfsel'],before:r.raw.selfsel});
         setPressed(include,rawSelection===1);
         section.prepend(el('div','Ally targeting and caster selection','sub'),include,
           el('p','Changes the saved Self selection flag. It does not add the caster to effect lanes or prove in-game targeting.','sub'));
       }
       if(name==='Delivery and scaling')appendCastTempoControls(section);
       if(name==='Delivery and scaling'&&workbenchStatScaling(r.raw)&&controlFor('atk_base')){
         const note=el('div',undefined,'formula-notes');note.dataset.formulaNotes='';
         section.append(note);
       }
       if(withAdds){
         const extra=el('section',undefined,'kit-panel ability-effect-composer');
         extra.dataset.abilityEditorSection='effects';
         linkedAddControls(extra,section);content.append(extra);
       }
       if(withAdds){
         const block=(key,render)=>{
           const group=el('div',undefined,'ability-effect-tool-group');group.dataset.abilityEditorSection='effects';group.dataset.effectToolGroup=key;
           render(group);if(group.childElementCount)content.append(group);
         };
         block('cleanse',appendHealingCleanseControls);
         block('distance',appendLinkedDistanceControls);
         block('additional',appendNativeAdditionalControls);
         block('upgrade',host=>authoredUpgradePicker(host,u,base,r));
       }
       if(withAdds&&directAllyHeal(r.raw)){
         const related=el('details',undefined,'kit-panel');
         related.append(el('summary','Related native healing abilities'));
         const witnessedGeometry=new Map();
         for(const {id,label:note} of nativeHitBarrierOptions(r.raw)){
           const template=data.targetingTemplates?.find(t=>t.witnesses.some(w=>w[0]===id));
           if(!template)continue;
           const witness=template.witnesses.find(w=>w[0]===id),name=witness[1]||id;
           const key=JSON.stringify([name,conditionValueKey(template.geometry)]);
           let group=witnessedGeometry.get(key);
           if(!group){
             const box=el('section',undefined,'related-heal-geometry'),notes=el('ul'),geometry=el('p',geometryTemplateText(template.geometry),'sub');
             box.append(el('h5',name),notes,geometry);related.append(box);
             group={box,notes,action:null};witnessedGeometry.set(key,group);
           }
           group.notes.append(el('li',note)); // keep the distinct native barrier variants
           if(!group.action&&witness[6]===r.raw.slot&&targetingTemplateField(r)){
             group.action=button('Use '+name+' targeting only',()=>{
               setAbilityTargetingTemplate(template);related.open=true;
             });
             group.box.append(group.action);
           }
         }
         related.append(el('small','Targeting presets change the footprint only. Original recovery, DEF, and the current barrier or Buff links are not copied or replaced.','sub'));
         section.append(related);
       }
       if(withAdds){
       const orderGroup=el('section',undefined,'kit-panel');orderGroup.dataset.abilityEditorSection='effects';orderGroup.dataset.effectToolGroup='order';
       orderGroup.append(el('h3','Effect assignment and order'));content.append(orderGroup);
       orderedEffectControls(orderGroup,u,r,current,plan=>{
         pendingOrder=conditionValueKey(plan)===conditionValueKey(copies[current]?.effectOrder||{})?null:plan;
         showPending();drawChips();
       },()=>{
         const d={...r.raw,...pendingTemplate(),...pendingRaw()};
         for(const f of r.fields)if(['target','eff_l','eff_s'].includes(f.path[0]))d[f.path[0]]=pendingGeometryValue(f);
         return d;
        },removableEffectLinks,laneOrder,mixedFor,(lane,list)=>{
          const prior=mixedLaneTokens(copies[current],r,lane);
          if(fieldsKey(list)===fieldsKey(prior))delete pendingMixed[lane];else pendingMixed[lane]=list;
          showPending();drawChips();
        },(lane,slot)=>openEffectComposer?.(lane,slot));
       }
       content.append(section);
     }
   }
   if(switchable&&rawField&&r.raw.type===1){
     const represented=new Set(inputs.filter(x=>!x.input.disabled&&x.f.path.length===1).map(x=>x.f.path[0]));
     const missing=rawTargetingKeys.filter(key=>!represented.has(key));
     if(missing.length){
       const section=el('details',undefined,'kit-panel'),box=el('div',undefined,'kit-fields');
       section.dataset.abilityEditorSection='targeting';section.dataset.missingTargetingFields='';
       section.append(el('summary','Additional targeting fields'),el('p','Use an existing shape or enter an explicit TEST value here. A field can be absent from the original without being forbidden. Save and preview do not prove the game will use the new shape.','sub'),box);
       section.append(el('p','Explicit overrides here also appear in the Current preview readout. Clearing a field returns it to the inherited setting.','sub'));
       const update=(input,key)=>{
         const patch={...pendingRaw()};
         if(input.value==='')delete patch[key];
         else if(input.checkValidity())patch[key]=input.valueAsNumber;
         else{review.textContent='Enter a valid number or clear the override.';return;}
         changeRaw(patch);showPending();drawChips();updateLiveAim();
       };
       for(const key of missing){
         const row=el('label',undefined,'kit-field'),input=el('input');input.type='number';input.min='0';input.max=Number.MAX_SAFE_INTEGER;input.step='1';
         input.dataset.missingTargetingKey=key;input.value=pendingRaw()[key]??pendingTemplate()?.[key]??r.raw[key]??'';
         input.placeholder='Not recorded';input.setAttribute('aria-label','Additional '+targetingLabels[key].toLowerCase());
         input.addEventListener('input',()=>update(input,key));
         row.append(el('strong',targetingLabels[key]),input,el('small',typeof r.raw[key]==='number'?'Original: '+(targetMeaning(r,key,r.raw[key])||r.raw[key]):'Original: not recorded'));
         box.append(row);
       }
       const near=content.querySelector('[aria-label="Live targeting preview"]');
       if(near)near.after(section);else content.append(section);
     }

   }
   if(switchable){drawEffectValues();drawLaneSummaries();}
   if(r.table==='Unit'){
     const unknown=r.fields.filter(f=>f.path[0]==='status'&&f.path[1]===selectedTier&&!directUnitLabels.has(f.path[2]));
     if(unknown.length){
       const panel=el('details',undefined,'kit-panel'),box=el('div',undefined,'kit-fields');
       panel.append(el('summary','Technical source fields'),box);
       for(const f of unknown)addField(box,f);
       content.append(panel);
     }
   }
   if(r.table!=='Unit'&&!bound){
     const links=(graph.get(base)?.edges||[]).filter(e=>!e.shared&&e.target!==base&&data.records[e.target]?.fields.length);
     if(links.length){
       const box=el('section',undefined,'kit-panel'),bar=el('div',undefined,'bar');
       for(const key of new Set(links.map(e=>e.target))){
         const roles=new Set(links.filter(e=>e.target===key&&e.path[0]==='replace').map(e=>e.path[2]));
         const qualifier=roles.size===1?(roles.has('skill_after')?'Upgraded ability · ':'Base ability · '):'';
         const b=button(qualifier+(data.records[key].table==='Buff'?abilityEffectText(formRecord(key)).name:recordPresentation(data.records[key]).name),()=>{
           openLinkedRecord(key,b);
         });
         b.dataset.popupRecord=key;
         const record=data.records[key];
         if(record.table==='Skill'){
           const row=abilityRecordChips(formRecord(key),record);
           if(row.childElementCount){row.setAttribute('aria-hidden','true');b.append(row);}
         }
         bar.append(b);
       }
       if(switchable)box.dataset.abilityEditorSection='effects';
       box.append(el('h3','Edit a linked TEST record'),bar);content.append(box);
     }
   }

   if(r.table==='Artifact'){appendGearTriggerControls(content);appendPrivateEquipControls(content);appendPrivateBestowedControls(content);}
   if(switchable)organizeWorkspace();
 }

 function appendGearTriggerControls(host){
   const field=r.fields.find(f=>f.path[0]===gearTriggerPath);
   if(!field||!r.eligibleUnits?.includes(u.id))return;
   const section=el('section',undefined,'kit-panel'),grid=el('div',undefined,'gear-workbench-grid');
   section.dataset.gearTriggerEditor='';section.append(el('h3','Triggered equipment effects'),grid);host.append(section);
   const left=el('section'),right=el('section'),summary=el('div'),settings=el('div'),help=el('p','','sub');
   left.append(el('h4','Existing records'),summary);right.append(el('h4','Record browser'),help,settings);grid.append(left,right);
   const fk=fieldsKey(field.path);
   function currentValue(){return changed.get(fk)?.value??kitVal(current,field);}
   function set(x){
     const value=JSON.stringify(x);if(!workbenchGearTriggerConfig(value))return;
     if(value===kitVal(current,field))changed.delete(fk);else changed.set(fk,{f:field,value});
     draw();showPending();
   }
   function edit(x){
     right.querySelector('[data-open-gear-trigger]')?.remove();
     settings.replaceChildren();
     const defaults=x?.none||!x?{accuracy:50,turns:3,radius:4,height:1,clock:1}:x;
     const form=el('div',undefined,'kit-field-grid'),inputs={};
     const names={accuracy:'Accuracy bonus',turns:'Turns',radius:'Diamond radius',height:'Height tolerance',clock:'Decrement duration at'};
     for(const [k,limits] of Object.entries(gearTriggerParams)){
       const row=el('label',names[k],'kit-field'),control=el(k==='clock'?'select':'input');
       control.setAttribute('aria-label',names[k]);
       if(k==='clock'){for(const [i,n] of [[1,'Start of each recipient’s turn'],[2,'End of each recipient’s turn']]){const o=el('option',n);o.value=i;control.append(o);}}
       else{control.type='number';control.min=limits[0];control.max=limits[1];control.step=1;control.required=true;}
       control.value=defaults[k];inputs[k]=control;row.append(control);form.append(row);
     }
     const preview=el('p','','sub'),queue=button('Use this record',()=>{const q=read();if(q)set(q);});
     function read(){const q=Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,i.value===''?null:Number(i.value)]));return workbenchGearTriggerConfig(JSON.stringify(q))?q:null;}
     function update(){const q=read();queue.disabled=!q;preview.textContent=q?'Only '+u.name+' (TEST) can trigger it. '+workbenchGearTriggerText(q):'Enter a value within each listed range.';}
     form.oninput=form.onchange=update;settings.append(form,preview,queue);update();
   }
   function draw(){
     const x=workbenchGearTriggerConfig(currentValue());
     summary.replaceChildren();settings.replaceChildren();help.textContent='Choose a native trigger, then set its values. The TEST wearer restriction does not change who can equip the original item.';
     const originalPassives=[...new Set(r.raw.skl1||[])];
     if(originalPassives.length){const ul=el('ul');for(const sid of originalPassives)ul.append(el('li',data.records['Skill:'+sid]?.name||data.linkedSkillTitles?.[sid]?.name||'Original equipment grant'));summary.append(ul);}
     if(x&&!x.none){summary.append(el('p',workbenchGearTriggerText(x)),el('p',u.name+' (TEST) only','sub'),
       button('Remove triggered record',()=>set(null)));}
     else summary.append(el('p','No authored triggered record.','sub'));
     const choice=button(x&&!x.none?'Edit after non-damaging action':'After non-damaging action: Accuracy',()=>edit(x));
     choice.dataset.openGearTrigger='';settings.append(choice);
   }
   draw();
 }


 function appendPrivateBestowedControls(host){
   const field=r.fields.find(f=>f.path[0]===privateBestowedPath);if(!field)return;
   const meta=data.nativeItemAttributes,key=fieldsKey(field.path),box=el('section',undefined,'kit-panel');
   box.dataset.privateBestowedPassive='';box.append(el('h3','Bestowed passive'));
   const chosen=el('p'),search=el('input'),matches=el('div',undefined,'bar'),wearers=el('div',undefined,'bar');
   search.type='search';search.setAttribute('aria-label','Find native bestowed passive');
   const owner=button('This TEST unit',()=>toggle('$owner')),unitFilter=el('input');unitFilter.type='search';unitFilter.setAttribute('aria-label','Find passive recipient');
   const remove=button('Remove added passive',()=>write(null)),match=el('p','','sub');
   match.dataset.passiveRecipient='';
   box.append(chosen,search,matches,owner,unitFilter,wearers,remove,match);
   const currentConfig=()=>workbenchPrivateBestowedConfig(meta,changed.get(key)?.value??kitVal(current,field));
   const write=cfg=>{
     const value=JSON.stringify(cfg);if(!workbenchPrivateBestowedConfig(meta,value))return;
     if(value===kitVal(current,field))changed.delete(key);else changed.set(key,{f:field,value});
     refresh();showPending();
   };
   function toggle(id){
     const cfg=currentConfig();if(cfg?.none)return;
     const selected=cfg.units.includes(id)?cfg.units.filter(x=>x!==id):[...cfg.units,id];if(!selected.length)return;
     write({template:cfg.template,units:selected});
   }
   function refresh(){
     const cfg=currentConfig(),q=search.value.toLowerCase().trim(),uq=unitFilter.value.toLowerCase().trim();
     const selection=cfg?.none?null:meta.bestowed[cfg?.template];
     const facts=proof=>proof.buffs.flatMap(raw=>effectLanes({raw}).map(n=>effectLaneDisplay(raw,n)).filter(Boolean)).join(' / ');
     chosen.textContent=selection?(selection.name||selection.skill.iname)+' · '+facts(selection):'No additional passive';
     owner.disabled=!selection;unitFilter.disabled=!selection;remove.disabled=!selection;
     setPressed(owner,Boolean(cfg?.units?.includes('$owner')));
     const ownerId=copies[variants[u.id]?.key]?.iname||u.id;
     match.textContent=selection?(cfg.units.includes('$owner')||cfg.units.includes(ownerId)?'Passive applies to '+u.name:'Wearer restriction not met for '+u.name):'';
     matches.replaceChildren();wearers.replaceChildren();
     for(const [id,proof] of Object.entries(meta.bestowed).sort((a,b)=>Number(b[1].itemType===r.raw.type)-Number(a[1].itemType===r.raw.type))){
       const text=[proof.itemName,proof.name,proof.skill.iname,facts(proof)].filter(Boolean).join(' · ');if(q&&!text.toLowerCase().includes(q)&&!id.toLowerCase().includes(q))continue;
       const b=button(text,()=>write({template:id,units:['$owner']}));b.dataset.passiveTemplate=id;setPressed(b,cfg?.template===id);matches.append(b);
     }
     if(!matches.childElementCount)matches.append(el('small','No native matches.'));
     if(selection&&uq)for(const [id,v] of Object.entries(meta.units).filter(([id,v])=>(id+' '+v.name).toLowerCase().includes(uq)).slice(0,24)){
       const b=button(v.name||id,()=>toggle(id));b.dataset.passiveWearer=id;setPressed(b,cfg.units.includes(id));wearers.append(b);
     }
   }
   search.oninput=unitFilter.oninput=refresh;refresh();host.append(box);
 }
 function appendPrivateEquipControls(host){
   const field=r.fields.find(f=>f.path[0]===privateEquipConditionPath);
   if(!field)return;
   const key=fieldsKey(field.path),meta=data.nativeItemAttributes,box=el('section',undefined,'kit-panel');
   box.dataset.privateEquipCondition='';box.append(el('h3','Equipment eligibility'));
   const currentConfig=()=>JSON.parse(changed.get(key)?.value??kitVal(current,field));
   const feedback=el('p','','sub');feedback.setAttribute('role','status');
   const template=el('details'),search=el('input'),matches=el('div',undefined,'bar');search.type='search';search.setAttribute('aria-label','Find native equipment restriction');
   template.append(el('summary','Copy an existing equipment restriction'),search,matches);
   const jobFilter=el('input'),unitFilter=el('input'),jobMatches=el('div',undefined,'bar'),unitMatches=el('div',undefined,'bar');
   jobFilter.type=unitFilter.type='search';jobFilter.setAttribute('aria-label','Find allowed main job');unitFilter.setAttribute('aria-label','Find allowed unit');
   const jobDetails=el('details'),unitDetails=el('details'),jobTitle=el('summary'),unitTitle=el('summary');
   jobDetails.append(jobTitle,jobFilter,jobMatches);unitDetails.append(unitTitle,unitFilter,unitMatches);
   const owner=button('This TEST unit',()=>toggle('units','$owner'));owner.dataset.conditionUnit='$owner';
   unitDetails.append(owner);
   const chosen=el('strong'),match=el('p','','sub');box.append(chosen,match,template,jobDetails,unitDetails,feedback);
   const example=id=>(meta.examples[id]?.[String(r.raw.type)]||Object.values(meta.examples[id]||{}).flat())[0]||id;
   const write=cfg=>{
     const value=JSON.stringify(cfg);
     if(!workbenchPrivateEquipConfig(meta,value)){feedback.textContent='Choose at least one native restriction. The previous selection is retained.';return;}
     if(value===kitVal(current,field))changed.delete(key);else changed.set(key,{f:field,value});
     feedback.textContent='';refresh();showPending();
   };
   function toggle(kind,id){
     const cfg=currentConfig(),list=[...(cfg[kind]||[])],i=list.indexOf(id);
     if(i>=0)list.splice(i,1);else list.push(id);cfg[kind]=list.length?list:null;write(cfg);
   }
   function filterRows(map,input,output,kind){
     const q=input.value.trim().toLowerCase(),cfg=currentConfig();
     output.replaceChildren();
     const entries=Object.entries(map).filter(([id,x])=>q&&(id+' '+x.name).toLowerCase().includes(q)).slice(0,24);
     for(const [id,v] of entries){
       const b=button(v.name||id,()=>toggle(kind,id));b.title=id;b.dataset.conditionChoice=id;
       setPressed(b,Boolean(cfg[kind]?.includes(id)));output.append(b);
     }
     if(q&&!entries.length)output.append(el('small','No native records match.'));
   }
   function refresh(){
     const cfg=currentConfig(),condition=workbenchOwnedEquipRow(meta,cfg,'preview',copies[variants[u.id]?.key]?.iname||u.id);
     chosen.textContent=example(cfg.source)+' · '+cfg.source;
     jobTitle.textContent='Allowed main jobs: '+(cfg.jobs?.length??'no list');unitTitle.textContent='Named units: '+(cfg.units?.length??'no list');
     setPressed(owner,Boolean(cfg.units?.includes('$owner')));
     const source=data.records['Unit:'+u.id]?.raw,rows=variants[u.id]?materializeFullFork(u):null,unitRow=rows?.['Unit:'+copies[variants[u.id]?.key]?.iname]||source;
     const applies=workbenchPrivateEquipMatch(meta,unitRow,source,rows,r.raw,condition);
     match.textContent=applies===true?'Can equip: '+u.name:applies===false?'Cannot equip: '+u.name:'Equip eligibility not verified for this combination';
     match.dataset.privateEquipMatch=applies===null?'unknown':String(applies);
     const q=search.value.trim().toLowerCase();matches.replaceChildren();
     const sorted=Object.keys(meta.equip).sort((a,b)=>Number(Boolean(meta.examples[b]?.[String(r.raw.type)]))-Number(Boolean(meta.examples[a]?.[String(r.raw.type)]))||a.localeCompare(b));
     for(const id of sorted.filter(id=>!q||(id+' '+example(id)).toLowerCase().includes(q)).slice(0,12)){
       const src=meta.equip[id],b=button(example(id)+' · '+id,()=>write({source:id,jobs:src.jobs||null,units:src.units||null}));setPressed(b,id===cfg.source);b.dataset.equipTemplate=id;matches.append(b);
     }
     filterRows(meta.jobs,jobFilter,jobMatches,'jobs');filterRows(meta.units,unitFilter,unitMatches,'units');
   }
   search.oninput=refresh;jobFilter.oninput=()=>filterRows(meta.jobs,jobFilter,jobMatches,'jobs');unitFilter.oninput=()=>filterRows(meta.units,unitFilter,unitMatches,'units');
   refresh();host.append(box);
 }
 function appendCastTempoControls(section){
   const f=castTempoField(r);if(!f)return;
   const key=fieldsKey(f.path),saved=JSON.parse(kitVal(current,f));
   if(kitVal(current,f)===f.before)for(const k of ['ct_spd','ct_spd1']){
     const legacy=r.fields.find(x=>x.path.length===1&&x.path[0]===k);
     if(legacy&&kitVal(current,legacy)!==legacy.before)saved[k]=kitVal(current,legacy);
   }
   const panel=el('fieldset'),select=el('select'),values=el('div'),initial=el('input'),max=el('input');
   const family=workbenchCastFamily(r.raw,data.nativeCastFamilies),kind=family?workbenchCastName(r.raw.ct_type):'Cast';
   panel.dataset.castTempo='';panel.append(el('legend',kind+' timing'));
   select.setAttribute('aria-label','Cast timing mode');
   select.add(new Option('Instant','instant'));select.add(new Option('Cast','cast'));
   select.value=saved.ct_type===1?'cast':'instant';
   for(const [input,label,field,defaultValue] of [[initial,kind+' speed (initial rank)','ct_spd',120],[max,kind+' speed (max rank)','ct_spd1',320]]){
     const row=el('label',undefined,'kit-field');row.append(el('strong',label),input);values.append(row);
     input.type='number';input.required=true;input.min=family?(field==='ct_spd'?family.initialMin:family.maxMin):1;input.step=1;input.max=family?(field==='ct_spd'?family.initialMax:family.maxMax):Number.MAX_SAFE_INTEGER;
     input.value=saved[field]??defaultValue;input.setAttribute('aria-label',label);input.dataset.castRank=field;input.oninput=stageTiming;
   }
   function stageTiming(){
     const cast=Boolean(family)||select.value==='cast';values.hidden=!cast;initial.disabled=!cast;max.disabled=!cast;
     if(cast&&(!initial.checkValidity()||!max.checkValidity())){
       review.textContent='Enter a whole speed within the recorded range for both ranks.';return;
     }
     const value=JSON.stringify(cast?{ct_type:family?r.raw.ct_type:1,ct_spd:initial.valueAsNumber,ct_spd1:max.valueAsNumber}:{});
     if(value===f.before&&!draft[entryKey(u.id,current,f.path)])changed.delete(key);
     else if(value===kitVal(current,f))changed.delete(key);
     else changed.set(key,{f,value});
     showPending();drawChips();
   }
   select.onchange=stageTiming;values.hidden=!family&&select.value!=='cast';
   initial.disabled=values.hidden;max.disabled=values.hidden;
   if(!family)panel.append(select);
   panel.append(values,el('p',family?'Retains the native '+kind.toLowerCase()+' category and target lock; changes only the recorded speeds.':'Applies to commanded damage, healing and support actions, without changing targeting or effects. Does not convert a passive or reaction into a command.','sub'));
   section.prepend(panel);
 }
  function appendNativeAdditionalControls(section){
    const field=nativeAdditionalField(r),options=nativeAdditionalOptions(r);
    if(!field||!options.length)return;
    const box=el('section',undefined,'kit-panel'),key=fieldsKey(field.path),pick=el('select'),list=el('div',undefined,'kit-fields');
    box.dataset.nativeAdditionalAction='';box.append(el('h3','Linked additional action'));
    pick.setAttribute('aria-label','Native additional action');
    pick.add(new Option('None',''));
    for(const [id,proof] of options)pick.add(new Option(proof.name,id));
    const get=()=>JSON.parse(changed.get(key)?.value??kitVal(current,field));
    const update=cfg=>{
      const value=JSON.stringify(cfg);
      if(!nativeAdditionalConfig(r,value))return false;
      if(value===kitVal(current,field))changed.delete(key);else changed.set(key,{f:field,value});
      showPending();drawChips();return true;
    };
    function drawValues(){
      list.replaceChildren();const cfg=get();if(!cfg)return;
      const proof=options.find(([id])=>id===cfg.template)?.[1];if(!proof)return;
      const details=el('p',proof.name+' · after dealing HP damage','sub');
      list.append(details);
      for(const [k,label] of [['initial','Initial damage (%)'],['maximum','Max damage (%)']]){
        const row=el('label',label,'kit-field'),input=el('input');input.type='number';input.step=1;input.required=true;
        input.min=100+proof.range[0];input.max=100+proof.range[1];input.value=100+cfg[k];input.dataset.nativeAdditionalRank=k;input.setAttribute('aria-label',label);
        input.oninput=()=>{if(!input.checkValidity())return;const next={...get(),[k]:input.valueAsNumber-100};update(next);};
        changeControls.add(input);row.append(input);list.append(row);
      }
      const detail=el('details');detail.append(el('summary','Native source'),el('p',proof.description),el('code',proof.sourceParent+' → '+proof.extension.iname+' → '+proof.child.iname));list.append(detail);
    }
    const initial=get();pick.value=initial?.template||'';
    pick.onchange=()=>{const proof=options.find(([id])=>id===pick.value)?.[1];update(proof?{template:pick.value,initial:proof.child.eff_val,maximum:proof.child.eff_val1}:null);drawValues();};
    changeControls.add(pick);box.append(pick,list);drawValues();section.prepend(box);
  }
 function appendLinkedDistanceControls(section){
   const field=proximityField(r),options=proximityOptions(r);
   if(!field||!options.length)return;
   const panel=el('details',undefined,'kit-panel'),key=fieldsKey(field.path),controls=el('div'),list=el('div');
   const status=el('p','','sub');status.setAttribute('role','status');panel.dataset.linkedDistanceEffects='';
   panel.append(el('summary','Linked distance effects'),el('p','Edit the reduction and its distance rule together. Saves an owned Buff and an owned distance record; local TEST only.','sub'),controls,list,status);
   const pick=el('select');pick.setAttribute('aria-label','Linked distance effect template');pick.add(new Option('Choose a native distance effect',''));
   const name=o=>(o.buff.type1===364?'Physical':'Magic')+' Proximity Res · '+effectSides[o.lane]+' · '+(o.buff.timing===1?'Before resolution':'On resolve')+' · '+o.proof[5];
   for(const [i,o] of options.entries())pick.add(new Option(name(o),String(i)));
   panel.addEventListener('chooseLinkedEffect',event=>{
     const i=options.findIndex(o=>o.id===event.detail?.id&&o.lane===event.detail?.lane);
     if(i>=0){pick.value=String(i);pick.focus();}
   });
   const currentRows=()=>JSON.parse(changed.get(key)?.value??kitVal(current,field));
   function update(rows){
     const value=JSON.stringify(rows);
     if(!proximityDraft(r,value)){status.textContent='Enter a valid ordered distance band and whole-number values.';return false;}
     if(value===kitVal(current,field))changed.delete(key);else changed.set(key,{f:field,value});
     status.textContent='Changes apply only after Save to TEST.';showPending();drawChips();return true;
   }
   function paintRows(){
     list.replaceChildren();
     for(const [i,row] of currentRows().entries()){
       const o=options.find(x=>x.id===row.donor&&x.lane===row.lane),entry=el('fieldset');
       entry.append(el('legend',name(o)));
       for(const [k,text,min,max] of [['initial','Initial reduction (%)',-100,100],['max','Maximum reduction (%)',-100,100],
         ['turns','Duration (turns)',1,99],['lo','Minimum distance (panels)',0,99],['hi','Maximum distance (panels)',0,99]]){
         const input=el('input'),label=el('label');input.type='number';input.required=true;input.min=min;input.max=max;input.step=1;input.value=row[k];
         input.setAttribute('aria-label',text);input.dataset.linkedDistanceField=k;
         input.oninput=()=>{
           const rows=currentRows();
           for(const value of entry.querySelectorAll('[data-linked-distance-field]'))value.setCustomValidity('');
           rows[i]={...rows[i],...Object.fromEntries([...entry.querySelectorAll('[data-linked-distance-field]')].map(x=>[x.dataset.linkedDistanceField,x.valueAsNumber]))};
           const valid=[...entry.querySelectorAll('[data-linked-distance-field]')].every(x=>x.validity.valid)&&update(rows);
           const l=entry.querySelector('[data-linked-distance-field="lo"]'),h=entry.querySelector('[data-linked-distance-field="hi"]');
           l?.setCustomValidity('');h?.setCustomValidity('');
           const invalidBand=l?.valueAsNumber>h?.valueAsNumber;
           if(invalidBand)h?.setCustomValidity('Maximum must be at least minimum.');
           if(!valid&&!invalidBand)input.setCustomValidity('Check this value.');
         };
         label.append(el('strong',text+' '),input);entry.append(label);
       }
       entry.append(button('Remove linked distance effect',()=>{const rows=currentRows();rows.splice(i,1);if(update(rows))paintRows();}));
       list.append(entry);
     }
   }
   const add=button('Add linked distance effect',()=>{
     const o=pick.value!==''&&options[Number(pick.value)],rows=currentRows();
     if(!o)return;
     if(rows.some(x=>x.donor===o.id&&x.lane===o.lane)){status.textContent='This exact effect is already in the selected lane.';return;}
     rows.push({donor:o.id,lane:o.lane,initial:o.buff.val1,max:o.buff.val11,turns:o.buff.turn,
       lo:o.rule.reduce_dmg_dist_min,hi:o.rule.reduce_dmg_dist_max});
     if(update(rows)){paintRows();pick.value='';}
   });
   controls.append(pick,add);paintRows();
   if(currentRows().length)panel.open=true;
   section.prepend(panel);
 }
 function appendHealingCleanseControls(section){
   const f=healingCleanseField(r);
   if(!directHealingLinks(r.raw).length)return;
   const panel=el('section',undefined,'kit-panel');
   panel.setAttribute('aria-label','Cleansing effects');
   panel.append(el('h4','Cleansing effects'),
     el('p','Choose a recipient and timing for each cleanse. Each selection creates a separate TEST effect.','sub'));
   if(!f)return;
   const priorLanes=directHealingLinks(r.raw).map(x=>x.lane);
   const healLanes=['t_buffs','s_buffs'].sort((a,b)=>Number(priorLanes.includes(b))-Number(priorLanes.includes(a)));
   const baseline=kitVal(current,f),inputsByFamily=new Map(),grid=el('div',undefined,'kit-fields');
   for(const [family,label] of healingCleanseFamilies){
     const familyBox=el('div',undefined,'cleanse-family'),row=el('label',undefined,'kit-field'),select=el('select'),note=el('small',undefined,'sub');
     const checks=el('fieldset'),count=el('small',undefined,'sub');
     checks.append(el('legend',family==='debuff'?'Choose debuffs to remove':'Choose statuses to remove'));
     const codeList=()=>[...checks.querySelectorAll('input:checked')].map(i=>Number(i.value));
     const currentCustom=copies[current]?.ownedCleanses?.[customCleanseIds[family]];
     const savedCodes=currentCustom?customCleanseCodes(family,currentCustom.raw):[];
     for(const [type,,name] of customCleanseOps(family)){
       const input=el('input');input.type='checkbox';input.value=String(type);input.checked=savedCodes.includes(type);
       const choice=el('label');choice.style.display='block';choice.append(input,document.createTextNode(' '+name));checks.append(choice);
     }
     checks.append(count);
     const selectedId=()=>select.value===customCleanseIds[family]&&!codeList().length?'':select.value;
     const config=()=>({lane:laneSelect.value,timing:Number(phaseSelect.value),codes:codeList()});
     select.setAttribute('aria-label',label);
     const opts=f?.cleanseOptions.filter(x=>x.family===family).map(x=>({...x,...copies[current]?.ownedCleanses?.[x.id]}))||[];
     select.add(new Option('No added effect',''));
     for(const x of opts)select.add(new Option(x.custom?customCleanseOption(x.id).label:healingCleanseLabel(x),x.id));
     select.disabled=!opts.length;
     select.value=JSON.parse(f?(changed.get(fieldsKey(f.path))?.value??baseline):'[]').find(id=>healingCleanseSource(id)?.family===family)||'';
     const phaseSelect=el('select'),laneSelect=el('select');
     phaseSelect.setAttribute('aria-label',label+' timing');
     laneSelect.setAttribute('aria-label',label+' recipient');
     for(const [code,caption] of Object.entries(nativeTimingLabels))phaseSelect.add(new Option(caption,code));
     for(const l of healLanes)laneSelect.add(new Option(l==='s_buffs'?'Caster (Self lane)':'Ability recipients (Target lane)',l));
     const resetConfig=(resume=false)=>{
       const pending=resume&&cleanseConfigs.get(family);
       const currentOwned=copies[current]?.ownedCleanses?.[select.value],template=opts.find(o=>o.id===select.value);
       phaseSelect.value=String(pending?.timing??currentOwned?.raw.timing??template?.raw.timing??2);
       laneSelect.value=pending?.lane||currentOwned?.lane||healLanes[0]||'';
       phaseSelect.disabled=!select.value;laneSelect.disabled=!select.value||healLanes.length<2;
       if(select.value)cleanseConfigs.set(family,config());
       else cleanseConfigs.delete(family);
     };
     resetConfig(true);
     const facts=x=>{
       if(x.custom)return 'Choose the removal operations individually; saves as an owned TEST effect.';
       const effect=x.raw.type1===142&&x.raw.calc1===33?'Removes stat and damage debuffs.':
         x.raw.type1===549&&x.raw.calc1===31?'Removes Curse.':x.label+'.';
       const phase=x.raw.timing===1?'Before resolution.':x.raw.timing===2?'On resolve.':'Check native timing.';
       return effect+' '+phase+' Native ability: '+x.witness.name+' ('+x.witness.id+'). Effect: '+x.id+'.';
     };
     const describe=()=>{
       const chosen=opts.find(o=>o.id===select.value);
       checks.hidden=!chosen?.custom;
       for(const i of checks.querySelectorAll('input'))i.disabled=!i.checked&&codeList().length>=8;
       count.textContent=codeList().length+' selected. One native effect record has eight slots.';
       note.textContent=chosen&&healingCleanseLane(r.raw,laneSelect.value)?.conds.length?'Inherits the heal condition.':'';
       note.hidden=!note.textContent;
     };
     const stageSelection=(force=false)=>{
       const key=fieldsKey(f.path);
       const value=JSON.stringify([...inputsByFamily.values()].map(x=>x.selectedId()).filter(Boolean));
       const changedConfig=[...inputsByFamily].some(([family,control])=>{
         const saved=copies[current]?.ownedCleanses?.[control.selectedId()],cfg=cleanseConfigs.get(family);
         return saved&&cfg&&((saved.lane||'t_buffs')!==cfg.lane||saved.raw.timing!==cfg.timing);
       });
       if(value===baseline&&!force&&!changedConfig)changed.delete(key);else changed.set(key,{f,value});
       describe();showPending();drawChips();
     };
     select.addEventListener('change',()=>{resetConfig();stageSelection();});
     for(const control of [phaseSelect,laneSelect])control.addEventListener('change',()=>{
       if(!select.value)return;
       cleanseConfigs.set(family,config());
       stageSelection(true);
     });
     checks.addEventListener('change',()=>{
       cleanseConfigs.set(family,config());stageSelection(Boolean(selectedId()));
     });
     inputsByFamily.set(family,{select,selectedId});describe();
     cleanseEditors.set(family,{label,select,phaseSelect,laneSelect,selectedId,codeList});
     for(const control of [select,phaseSelect,laneSelect])changeControls.add(control);
     row.append(el('strong',label),select);
     const phaseLabel=el('label','Timing','kit-field'),recipientLabel=el('label','Recipient','kit-field');
     phaseLabel.append(phaseSelect);recipientLabel.append(laneSelect);
     familyBox.append(row,checks,note,phaseLabel,recipientLabel);grid.append(familyBox);
     if(opts.length){
       const details=el('details');details.append(el('summary',label+' details'));
       const list=el('ul');
       for(const option of opts)list.append(el('li',facts(option)));
       details.append(list);familyBox.append(details);
     }
   }
   const legacyIds=JSON.parse(baseline||'[]').filter(id=>!copies[current]?.ownedCleanses?.[id]);
   if(legacyIds.length){
     const note=el('small','This draft still has an older linked cleanse. Convert it to an independent TEST record explicitly.','sub');
     const convert=button('Make linked cleanses independent',()=>{
       const value=JSON.stringify([...inputsByFamily.values()].map(x=>x.selectedId()).filter(Boolean));
       if(!JSON.parse(value).length)return;
       changed.set(fieldsKey(f.path),{f,value});
       note.textContent='Independent copies queued. Save to TEST to apply, or Cancel to keep the existing links.';
       convert.disabled=true;showPending();drawChips();
     });
     panel.append(note,convert);
   }
   panel.append(grid,el('small','Local TEST editing; native export and battle behavior have not been verified.','sub'));
   section.prepend(panel);
 }
 // Keep changes local until the parent skill and every altered Buff can commit together.
 function drawEffectValues(){
   const material=variants[u.id]?materializeFullFork(u):null;
   const active=material?.['Skill:'+copies[current]?.iname]||r.raw;
   const panel=el('section',undefined,'kit-panel inline-effect-values');
   panel.dataset.abilityEditorSection='effects';panel.dataset.supportSettings='';
   panel.append(el('h3','Effect values'));
   // This is a presentation grouping only: native recipient, timing and slot order stay independent.
   const categories=new Map(),categoryOrder=['Resources & recovery','Stat buffs & debuffs','Statuses, seals & cleansing','Barriers & mitigation','Linked actions & triggers','Compound effects','Other native effects'];
   function category(raw,record){
     const family=n=>{
       const type=raw['type'+n],calc=raw['calc'+n],spec=effectValueSpec(type,calc);
       const name=spec?.name||nativeOperationLabel(type,calc)||(record&&effectLaneName(record,n,type,calc))||'';
       if(/^(HP|AP|TP) (recovery|reduction|absorption)\b/i.test(name))return categoryOrder[0];
       if(spec?.distance||nativeDamageReduction[type]&&calc===30||/barrier|damage reduction|proximity res/i.test(name))return categoryOrder[3];
       if(spec?.chance||spec?.operation||data.nativeAuthoring?.removals?.[type]?.status||namedRemovalTargets[type]||effectTimedStatuses[type]||/\b(nullification|seal|cleanses?|removes?|immunity)\b/i.test(name))return categoryOrder[2];
       if(raw['id'+n]&&[509,514,515,551].includes(type))return categoryOrder[4];
       if(spec?.signed)return categoryOrder[1];
       if(raw['id'+n])return categoryOrder[4];
       return categoryOrder[6];
     };
     const families=new Set(effectLanes({raw}).map(family));
     return families.size===1?[...families][0]:families.size>1?categoryOrder[5]:categoryOrder[6];
   }
   const attached=copies[current]?scanAttachments(u,current).good:[];
   const owners=new Map();
   for(const node of graph.values())for(const edge of node.edges){
     if(edge.target.startsWith('Buff:'))owners.set(edge.target,(owners.get(edge.target)||0)+1);
   }
   for(const [lane,recipient] of [['s_buffs','Self'],['t_buffs','Target']]){
     for(const [slot,id] of (active[lane]||[]).entries()){
       const key=Object.keys(copies).find(k=>copies[k].unit===u.id&&copies[k].iname===id)||'Buff:'+id;
       const source=copies[key]?.source||key,record=sourceFor(key);
       const link=attached.find(a=>a.to===key&&a.lane===lane);
       if(link?.localCustom)continue;
       const raw=material?.['Buff:'+id]||record?.raw||data.nativeDispelLaneSources?.[id]?.raw||healingCleanseRaw(id)||healingWindNativeBuff(id);
       if(!raw)continue;
       const title=recipient+' '+(slot+1),card=el('section',undefined,'inline-effect-card');
       card.dataset.effectRecord=source;card.dataset.recipient=lane;
        const uiKey=fieldsKey([lane,slot,key]);
       const heading=el('strong'),grid=el('div',undefined,'inline-effect-grid');
       const describe=()=>drawHeading(heading,title);
       const drawHeading=(heading,caption)=>{
         if(heading.contains(document.activeElement))return;
         const shown={...raw};
         for(const edit of effectChanges.values())if(edit.uiKey===uiKey)shown[edit.f.path[0]]=edit.value;
         heading.replaceChildren(caption?caption+' · ':'');
         if(grid.querySelector(':invalid')){heading.append('Check the highlighted values');return;}
         const cleanse=healingCleanseSource(id);
         if(cleanse){heading.append(healingCleanseLabel(cleanse));return;}
         const dispel=nativeDispelBundle(shown);
         if(dispel){heading.append(dispel);return;}
         let printed=false;
         for(const n of effectLanes({raw:shown})){
           const parts=effectLaneParts(shown,n,{rankRange:true,material});
           if(!parts.length&&record)parts.push(effectLaneName(record,n)||'Effect '+n);
           if(!parts.length)continue;
           if(printed)heading.append(' / ');
           for(const part of parts){
             if(typeof part==='string'){heading.append(part);continue;}
             const input=grid.querySelector('[data-effect-value="'+part.field+'"]');
             inlineButton(heading,part.text,input,'Inline '+(input?.getAttribute('aria-label')||part.field),()=>drawHeading(heading,caption));
           }
           printed=true;
         }
         if(!printed)heading.append(record&&reviewRecordName(key,u)||id);
         const condition=workbenchLinkedCondition(active,id,material);if(condition)heading.append(' · '+condition.text);
       };
       card.append(heading);
       const phase=dossierTestEffectTiming(active,[2,3].includes(active.eff_type)?0:null,raw);
       const timing=el('small',phase,'sub effect-card-timing');card.append(timing);
       const unique=owners.get(source)===1&&formRecord(source)===key&&graph.get(base)?.edges.some(e=>!e.shared&&e.target===source&&e.path[0]===lane);
       const order=copies[current]?.effectOrder?.[lane],removed=copies[current]?.effectRemoval;
        const mixed=copies[current]?.mixedEffectOrder?.[lane]?.[slot];
         const nativeSlot=mixed?mixed.startsWith('n:')?Number(mixed.slice(2)):mixed.startsWith('d:')?mixed.slice(2):mixed:
           order?order[slot]:removed?.lane===lane&&slot>=removed.index?slot+1:slot;
        effectSummaries.set(fieldsKey([lane,nativeSlot]),drawHeading);
        const fSlot=Number.isSafeInteger(nativeSlot)&&abilityEffectReference(u,base,lane,nativeSlot,bound);
        const owned=copies[key]?.effectSlotFor;
        const isolated=Boolean(fSlot&&!link&&(!owned?
          source==='Buff:'+fSlot.before&&(bound||owners.get(source)>1||!unique):
          owned.owner===base&&fieldsKey(owned.path)===fieldsKey(fSlot.path)&&(!bound||owned.ownerIname===copies[current]?.iname)));
        const pair=record&&pairedCondition(record,draft[entryKey(u.id,key,['$trigger'])]?.after);
        const privateSlot=isolated&&!pair?.invalid&&(!pair?.required||pair.companion);
        const editable=record?.table==='Buff'&&(link||!bound&&unique||privateSlot)&&!removals.has(key);
       const operationBox=el('details');
        operationBox.append(el('summary','Effect types and calculations'));
        if(editable)for(const f of record.fields){
         const field=f.path[0];
         if(f.path.length!==1||(!f.buffEnum&&(f.kind||!Number.isFinite(f.before)||!Number.isFinite(f.min)||!Number.isFinite(f.max)||f.min===f.max)))continue;
         const match=/^val([1-8])(1?)$/.exec(field);
         const names={turn:'Duration (turns)',turn_count:'Turn count',rate:raw.rate===200?'Application flag':'Application rate',distance:'Distance',timing:'Effect timing'};
         let name=f.buffEnum?f.name:names[field];
         if(match){
           const n=Number(match[1]),spec=effectValueSpec(raw['type'+n],raw['calc'+n]);
           const family=spec?.name||effectLaneName(record,n)||'Effect '+n;
           const rank=(match[2]?'max rank':'initial rank')+(spec?.suffix?' ('+spec.suffix.trim()+')':'');
           name=family+' · '+rank;
         }
         if(!name||record.fields.some(p=>p.lane&&kitVal(key,p)!==p.before))continue;
         const before=kitVal(key,f);
         if(!Number.isFinite(before)||before!==(raw[field]??(field==='no_dupli'?0:null)))continue;
         const token=fieldsKey([uiKey,field]),label=el('label'),input=el(f.buffEnum?'select':'input');
         if(f.buffEnum){for(const t of f.choices)input.add(new Option(buffEnumLabel(f,t),String(t)));}else{input.type='number';input.required=true;input.step=1;input.min=f.min;input.max=f.max;}
         input.dataset.effectValue=field;input.dataset.effectOwner=uiKey;
         if(match?.[2]&&raw['type'+match[1]]===1&&raw['calc'+match[1]]===12)input.dataset.healModifier='';
         input.value=effectChanges.get(token)?.value??before;
         input.setAttribute('aria-label',title+' · '+name);
         const hint=el('small','Saved '+(f.buffEnum?buffEnumLabel(f,before):before),'sub');
         label.append(el('span',name),input,hint);(f.operationKind?operationBox:grid).append(label);
         input.oninput=()=>{
           const value=f.buffEnum?Number(input.value):input.valueAsNumber;
           if(removals.has(key)){input.value=before;review.textContent='Undo the pending removal before editing this effect.';return;}
           if(value===before)effectChanges.delete(token);
           else effectChanges.set(token,{key,uiKey,source,attached:Boolean(link),privateSlot,nativeSlot,lane,slot,f,value,before,label:title+' · '+name});
           label.classList.toggle('kit-changed',value!==before);
           if(f.buffEnum==='timing')timing.textContent=dossierTestEffectTiming(active,[2,3].includes(active.eff_type)?0:null,{...raw,timing:value});
           describe();
           showPending();drawChips();
         };
       }
       describe();
       if(grid.childElementCount){
          card.append(grid);
          if(operationBox.childElementCount>1)card.append(operationBox);
          if(privateSlot&&owners.get(source)>1)card.append(el('small','Shared source: saving edits only this ability’s TEST effect slot.','sub'));
        }else if(ownedCleanseInfo(id)){
         card.append(el('small','Owned by this TEST ability. Choose another supported timing or remove it in Cleansing effects.','sub'));
       }else if(owners.get(source)>1){
         const names=[...graph].filter(([,node])=>node.edges.some(edge=>edge.target===source))
           .map(([k])=>data.records[k]?recordPresentation(data.records[k],u).name:k);
         card.append(el('small','Shared effect · read-only here. Used by '+names.join(', ')+'.','sub'));
       }else card.append(el('small','Read-only here · no independent numeric fields verified.','sub'));
       const token=order?.[slot];
       const unlink=typeof token==='string'&&removableEffectLinks.get(fieldsKey([lane,token]));
       if(unlink){
         const action=button('Remove added effect',()=>{
           if(!unlink())return;
           const notice=el('p','Removal queued. Save to TEST to keep it, or Cancel to leave it in place.','sub');
           notice.setAttribute('role','status');notice.tabIndex=-1;action.replaceWith(notice);notice.focus();
           card.dataset.removalQueued='';
         });
         action.setAttribute('aria-label','Remove added effect: '+(nativeBuffLabel(id,material)||title));
         card.append(action);
       }
       const detail=el('details');
       const ownedCleanseRecord=ownedCleanseInfo(id);
       detail.append(el('summary',ownedCleanseRecord?'Owned TEST record':'Source record'),el('code',id),el('pre',JSON.stringify(raw,null,2)));
       if(ownedCleanseRecord)detail.append(el('small','Template provenance: '+ownedCleanseRecord.source,'sub'));
       card.append(detail);
       const purpose=category(raw,record);card.dataset.effectCategory=purpose;
       if(!categories.has(purpose))categories.set(purpose,[]);
       categories.get(purpose).push(card);
     }
   }
   for(const name of categoryOrder){
     if(!categories.has(name))continue;
     const section=el('section',undefined,'effect-value-category');section.dataset.effectCategoryGroup=name;
     section.setAttribute('aria-label',name);section.append(el('h4',name),...categories.get(name));panel.append(section);
   }
   if(panel.childElementCount>1)content.prepend(panel);
 }
 function organizeWorkspace(){
   const zones=new Map(),panels=[...content.children];
   for(const [key,title,hint] of workspaceSections){
     const region=el('section',undefined,'ability-workspace-zone');
     region.dataset.abilityWorkspaceZone=key;
     region.setAttribute('aria-label',title+' editor section');
     const header=el('header');header.append(el('h3',title),el('p',hint,'sub'));
     region.append(header);zones.set(key,region);
   }
   for(const panel of panels)(zones.get(panel.dataset.abilityEditorSection)||zones.get('source')).append(panel);
   const effectZone=zones.get('effects'),composer=effectZone.querySelector('.ability-effect-composer');
   if(composer)effectZone.querySelector(':scope > header').after(composer);
   const target=zones.get('targeting'),preview=target.querySelector('[aria-label="Live targeting preview"]');
   if(preview){
     const grid=el('div',undefined,'ability-workspace-grid'),fields=el('div'),visual=el('div');
     for(const node of [...target.children].slice(1)){
       if(node===preview||node.matches('details:not([data-missing-targeting-fields])'))visual.append(node);else fields.append(node);
     }
     grid.append(fields,visual);target.append(grid);
     const extra=fields.querySelector('[data-missing-targeting-fields]');if(extra)fields.append(extra);
   }
   const sources=zones.get('source'),raw=el('details',undefined,'kit-panel');
   raw.append(el('summary','Exact original Launcher record'),el('p','Read-only source: '+r.id,'sub'));
   raw.addEventListener('toggle',()=>{if(raw.open&&!raw.querySelector('pre'))raw.append(el('pre',JSON.stringify(r.raw,null,2)));});
   const native=el('details',undefined,'kit-panel');
   native.dataset.sourceMirror='';
   native.append(el('summary','TEST field map'),el('p','Exact field aliases and values for the controls above. The original record stays unchanged.','sub'));
   const matrix=el('div',undefined,'test-native-fields');
   const include=(control,path,label)=>{
     if(control.type==='hidden')return;
     const row=el('label'),caption=el('span',label);
     caption.append(el('code',path));
     const go=button('Go to field',()=>{
       const section=control.closest('[data-ability-workspace-zone]')?.dataset.abilityWorkspaceZone;
       if(section)selectSection(section);
       for(let n=control.parentElement;n&&n!==content;n=n.parentElement)if(n.matches('details'))n.open=true;
       control.scrollIntoView({block:'nearest',inline:'nearest'});control.focus({preventScroll:true});
     });
     go.setAttribute('aria-label','Go to '+label);
     const editor=inlineControl(control,'Source '+path);
     editor.dataset.testField=path;sourceEditors.set(control,editor);
     const group=el('div');group.append(editor,go);
     row.append(caption,group);matrix.append(row);
   };
   // Materialize mirrored controls only when needed. All original controls are already in their sections.
   let populated=false;
   native.ensureFields=()=>{
     if(populated)return;populated=true;
     for(const {input,f} of inputs){
       if(input.closest('[data-ability-editor-section="source"]'))continue;
       include(input,f.path[0]===damageElementPath?'elem_pri / elem':f.path.join('.'),f.name);
     }
     for(const input of target.querySelectorAll('[data-missing-targeting-key]')){
       const key=input.dataset.missingTargetingKey;
       include(input,key,targetingLabels[key]||key);
     }
     for(const rank of zones.get('settings').querySelectorAll('[data-fixed-rank]'))include(rank,'$specialScaling.'+rank.dataset.fixedRank,rank.getAttribute('aria-label'));
     if(matrix.childElementCount)native.append(matrix);
     syncSourceEditors();
   };
   native.addEventListener('toggle',()=>{if(native.open)native.ensureFields();});
   sources.append(native);
   sources.append(raw);
   reviewList=el('ul',undefined,'ability-workspace-delta');zones.get('review').append(reviewList);
   for(const [key,zone] of zones){
     const visible=zone.childElementCount>1, jump=subsectionButtons.get(key);
     if(jump)jump.hidden=!visible;
     if(visible)content.append(zone);
   }
   selectSection(activePage,false);
   syncSpecialPower();drawFormula();syncSourceEditors();
   renderWorkspaceReview();
 }
 draw();drawChips();
 if(inlineHost){
   inlineHost.append(dialog);
   inlineHost.canLeave=()=>{if(!attachmentOrder&&!pendingOrder&&!hasPendingMixed()&&!changed.size&&!effectChanges.size&&!customEdits.size&&!additions.length&&!removals.size&&!inheritedRemoval)return true;
      review.textContent='Save to TEST or cancel this edit before switching records.';return false;};
   return;
 }
 if(switchable&&origin?.closest('.unit-dossier-editor')&&!returnToAbility){
   const index=el('nav',undefined,'ability-index');
   index.setAttribute('aria-label','Dossier abilities');
   index.append(el('strong',u.name+' · Abilities'));
   const seen=new Set();
   for(const trigger of origin.closest('.unit-dossier-editor').querySelectorAll('[data-dossier-skill] .dossier-detail-controls [data-popup-source]')){
     const key=trigger.dataset.popupSource,record=sourceFor(key);
     if(!record||record.table!=='Skill'||seen.has(key)||trigger.disabled)continue;
     seen.add(key);
     const item=button(recordPresentation(record,u).name,()=>{
       if(key===source)return;
       if(attachmentOrder||pendingOrder||hasPendingMixed()||changed.size||effectChanges.size||customEdits.size||additions.length||removals.size||inheritedRemoval){
         review.textContent='Save to TEST or cancel before switching abilities.';return;
       }
       dialog.dataset.switching='true';dialog.close();trigger.click();
     });
     item.title=record.id;setPressed(item,key===source);index.append(item);
   }
   if(seen.size>1&&seen.has(source)){dialog.append(index);dialog.classList.add('indexed-ability');}
 }
 document.body.append(dialog);dialog.showModal();
 const selected=dialog.querySelector('.ability-index [aria-pressed=true]');
 if(selected)selected.parentElement.scrollTop=selected.offsetTop-selected.parentElement.offsetTop-90;
 if(switchable){if(focusEffects||activePage!=='settings')selectSection(activePage);else subsectionButtons.get(activePage)?.focus();}else close.focus();
}
function dossierPopupButton(label,source,options){
 const b=button(label,()=>popupTestEditor(source,b,options));b.dataset.popupSource=source;return b;
}
const dossierAbilityDetailCache=new Map(),dossierOpenAbilityCards=new Set(),dossierDisplayMode=new Map();
function abilityCardActions(source,{equipment=false,shared=false}={}){
 const bar=el('div',undefined,'bar dossier-detail-controls');
 bar.setAttribute('role','group');bar.setAttribute('aria-label','Ability actions');
 const nativeRows=shared?nativePanelChoices(unit,source):[];
 if(shared&&!nativeRows.length){bar.append(el('p','Shared subjob ability · inherited unchanged.','sub'));return bar;}
 const edit=dossierPopupButton('Edit ability',source,{nativeRows});edit.classList.add('primary');bar.append(edit);
 return bar;
}
function abilityPresentationReferences(r){
 const box=el('details',undefined,'ability-presentation-source');
 box.append(el('summary','Presentation references'),el('p','Native references only. Playback and editing have not been verified.','sub'));
 const list=el('dl');
 for(const [key,label] of [['motnm','Motion reference'],['effnm','Visual effect reference'],['cam_dir','Camera value']]){
   const v=r.raw[key];list.append(el('dt',label),el('dd',(typeof v==='string'&&v.length)||Number.isSafeInteger(v)?String(v):'Not recorded'));
 }
 box.append(list);return box;
}
function mountDossierAbilityDetail(disclosure,body,copy,source){
 const unitID=unit.id,revision=data.revision,id=source.id;
 const info=el('div',undefined,'dossier-archive-report'),aim=el('div',undefined,'dossier-archive-aim');
 info.hidden=true;aim.hidden=true;copy.append(info);body.append(aim);
 const populate=()=>{
   if(!info.isConnected||!disclosure.open||info.dataset.state==='ready'||info.dataset.state==='pending')return;
   info.dataset.state='pending';info.hidden=false;
   info.replaceChildren(el('p','Loading Launcher ability details…','sub'));
   const params=new URLSearchParams({unit:unitID,id,revision}),key=revision+':'+id;
   let report=dossierAbilityDetailCache.get(key);
   if(!report){
     report=fetch(root+'/ability-detail?'+params).then(async r=>{
       if(!r.ok)throw Error('Ability detail unavailable');
       const result=await r.json();
       if(!result||typeof result.effects!=='string'||typeof result.aim!=='string')throw Error('Invalid ability detail');
       return result;
     });
     dossierAbilityDetailCache.set(key,report);
     report.catch(()=>dossierAbilityDetailCache.delete(key));
   }
   report.then(part=>{
     if(!info.isConnected)return;
     // These are exact same-origin Workshop renderer fragments. The renderer
     // HTML-escapes the pinned Launcher fields before building chips and grids.
     info.innerHTML=part.effects;aim.innerHTML=part.aim;
     info.hidden=!part.effects;aim.hidden=!part.aim;
     body.classList.toggle('has-targeting',Boolean(part.aim));
     info.dataset.state='ready';
   }).catch(()=>{
     if(!info.isConnected)return;
     info.dataset.state='error';
     info.replaceChildren(el('p','Launcher ability detail could not load. Reopen this ability to retry.','sub'));
   });
 };
 disclosure.addEventListener('toggle',populate);
 if(disclosure.open)queueMicrotask(populate);
}

function inlineTargetingTuple(entry,k,action,aim,param){
 const r=entry.r,u=unit,f=rawTargetingField(r),edits=new Map(),cells=new Map(),locals={...action};
 const priorValues=rawTargetingValue(r,k,u),meanings=new Map(),invalidKeys=new Set();
 const diagram=el('div'),tuple=el('details'),fields=el('dl',undefined,'unit-fields');
 for(const child of [...aim.childNodes])diagram.append(child);
 aim.append(diagram);
 tuple.append(el('summary','Exact saved targeting tuple'),fields);
 const feedback=el('p','','sub');feedback.setAttribute('role','status');
 const save=button('Save targeting to TEST',commitInline);save.disabled=true;
 const reset=button('Undo targeting preview',()=>{invalidKeys.clear();edits.clear();refreshCells();preview();});reset.disabled=true;
 tuple.append(el('div',undefined,'bar'),feedback);tuple.querySelector('.bar').append(save,reset);
 const buttons=new Map(),geomParam=new URLSearchParams(param);
 let ticket=0,timer;
 function display(key,value){return value==null?'Not recorded':String(value);}
 function pending(key){return edits.has(key)?edits.get(key).show:locals[key];}
 for(const key of rawTargetingKeys){
   const row=el('div'),cell=el('dd');
   const meaning=el('small',undefined,'sub');meaning.dataset.targetMeaning=key;meanings.set(key,meaning);
   const term=el('dt',key);term.title=targetingLabels[key];
   row.append(term,cell,meaning);cells.set(key,cell);fields.append(row);
   if(f){
     const edit=button(display(key,pending(key)),()=>{
       const input=el('input');input.type='number';input.step=1;input.required=true;
       input.min=0;input.max=Number.MAX_SAFE_INTEGER;input.value=pending(key)??'';
       input.setAttribute('aria-label','Edit '+key+' inline');
       cell.replaceChildren(input);input.focus();
       input.addEventListener('input',()=>{
         if(!input.checkValidity()){invalidKeys.add(key);save.disabled=true;feedback.textContent='Check '+targetingLabels[key]+'. Enter a whole number within the displayed limits.';return;}
         invalidKeys.delete(key);
         const value=input.valueAsNumber;
         if(value===locals[key])edits.delete(key);else edits.set(key,{value,show:value});
         preview();
       });
       input.addEventListener('blur',()=>{if(!invalidKeys.has(key))refreshCell(key);});
     });
     edit.setAttribute('aria-label','Edit '+key+' inline');buttons.set(key,edit);
   }
   refreshCell(key);
 }
 function refreshCell(key){
   const node=cells.get(key),value=display(key,pending(key)),edit=buttons.get(key);
   const text=targetMeaning(r,key,pending(key))||'Unmapped value '+value;
   meanings.get(key).textContent=targetingLabels[key]+' · '+text;
   if(edit)edit.title=targetingLabels[key]+' · '+text;
   if(edit){edit.textContent=value;node.replaceChildren(edit);}
   else node.textContent=value;
 }
 function refreshCells(){for(const key of cells.keys())refreshCell(key);}
 function rawPatch(){return {...priorValues,...Object.fromEntries([...edits].map(([key,x])=>[key,x.value]))};}
 function query(){
   const q=new URLSearchParams(geomParam);
   q.set('rawTargeting',JSON.stringify(targetingPreviewSnapshot({...action,...rawPatch()})));
   return q;
 }
 function preview(){
   const seq=++ticket;clearTimeout(timer);
   for(const [key,node] of meanings)node.textContent=targetingLabels[key]+' · '+(targetMeaning(r,key,pending(key))||'Unmapped value '+pending(key));
   const issue=rangeIssue(locals.range_m,pending('range_l'));
   save.disabled=Boolean(issue)||!edits.size||invalidKeys.size>0;reset.disabled=!edits.size&&!invalidKeys.size;
   if(issue){feedback.textContent=issue;diagram.textContent=issue;return;}
   feedback.textContent=edits.size?'Unsaved TEST targeting preview.':'';
   timer=setTimeout(async()=>{
     try{
       const response=await fetch(root+'/ability-detail?'+query());
       if(!response.ok)throw Error();
       const result=await response.json();if(!aim.isConnected||seq!==ticket)return;
       diagram.innerHTML=result.aim;if(!result.aim)diagram.textContent='No diagram mapped for these TEST values.';
       const h=diagram.querySelector('h4');if(h)h.textContent='TEST targeting';
     }catch{if(aim.isConnected&&seq===ticket)diagram.textContent='No diagram mapped for these TEST values.';}
   },130);
 }
 function commitInline(){
   if(unit!==u||!isTestTarget(u,k)||!edits.size||invalidKeys.size)return;
   const prior=testTargetState();
   if(!f||!stage(k,f.path,JSON.stringify(rawPatch()),false)){
     restoreTestTargetState(prior);feedback.textContent='Could not save these fields. The draft is unchanged.';return;
   }
   const test=materializeFullFork(u)?.['Skill:'+copies[k]?.iname];
   if(!test){restoreTestTargetState(prior);feedback.textContent='Could not resolve this TEST record. The draft is unchanged.';return;}
   Object.assign(priorValues,rawPatch());
   for(const key of cells.keys())locals[key]=test[key];
   edits.clear();pushTestUndo(prior);persist();refreshCells();preview();
   feedback.textContent='Targeting saved to TEST. Effects and original record were unchanged.';
 }
 aim.append(tuple);
}
function dossierTestEffectTiming(action,damage,raw,lane=0){
 if(action.type===3&&action.timing===1&&raw.timing===0&&raw.chktiming===0&&raw.chktgt===0&&
    !raw.conds?.length&&!raw.continues?.length&&(raw.rate==null||raw.rate===100))return 'Passive';

 if(raw.timing===0&&raw.chktiming===0)return 'Standing / passive timing';
 if(lane&&raw['type'+lane]===515&&raw['calc'+lane]===30)
   return raw['id'+lane]==='SK_FF7_EC_AERT_A_01B_EN'?'After reviving with Reraise':'After revival';
 if(damage!==null){
   if(raw.timing===2)return 'After damage';
   if(raw.timing===1)return 'Before damage';
   if(raw.timing===4)return 'On critical hit';
 }
 if(action.type===1){
   if(raw.timing===2)return 'On resolve';
   if(raw.timing===1)return 'Before resolution';
 }
 return effectTimingLabel(raw.timing);
}
// Game text is prose, not a dump of Targeting, Settings, or effect values.
// Keep the exact English source when it is still accurate. Only synthesize
// clauses that have a native text pattern and a verified effective record.
const descriptionStatusNames={...effectTimedStatuses,87:'Silence',90:'Charm',91:'Petrify',97:'Stop',100:'Disable',
 101:'Berserk',102:'Doom',148:'Gradual Petrify',502:'Frostbite',...namedRemovalTargets};
function nativeSimpleDescriptionEffect(action,raw,lane){
 if(!raw||action.type!==1||action.timing!==0||![1,2,4].includes(raw.timing)||raw.chktgt!==0||
    raw.conds?.length||raw.continues?.length||raw.$descriptionConditional||raw.id1||effectLanes({raw}).length!==1)return null;
 const spec=effectValueSpec(raw.type1,raw.calc1),val=raw.val11??raw.val1;
 const name=spec?.name?.replace(/ ATK$/, ' Attack');
 const phase=raw.timing===1?'before':'after';
 const who=lane==='s_buffs'||action.target===0?'self':action.target===10&&(action.eff_l>0||action.selectable_target_num>1)?'allies':'target';
 const turns=Number.isSafeInteger(raw.turn)&&raw.turn>0?' for '+raw.turn+(raw.turn===1?' turn':' turns'):'';
 const folded=s=>s.toLowerCase().replace(/\s+/g,' ').trim();
 const subject=who==='self'?' on self':who==='allies'?' on allies within range':' on target';
 if(raw.type1===104&&raw.calc1===11&&raw.chktiming===0&&raw.rate===200&&Number.isFinite(val)&&val>0){
   return {phase,clause:'Bestows Reraise'+subject+', allows unit to automatically recover from KO status once per battle',grade:val,
     match:s=>/^bestows Reraise(?: \([^)]+\))?(?: on (?:self|target|allies within(?: area around self| range)))?(?:, allows unit to automatically recover from KO status once per battle(?: \(HP recovery \([^)]+\)\))?)?$/i.test(s.trim())};
 }
 if(raw.type1===180&&raw.calc1===1&&raw.chktiming===0&&raw.rate==null&&Number.isFinite(val)&&val!==0&&!turns){
   const verb=val>0?'Increases':'Decreases';
   const owner=who==='self'?'own ':who==='target'?"target's ":'';
   return {phase,clause:verb+' '+owner+'chance of being targeted',match:s=>
     /^(?:increases|decreases) (?:(?:own|target's) )?chance of being targeted$/i.test(s.trim())};
 }
 const resource=raw.type1===4&&[10,22].includes(raw.calc1)?'CT':[10,11].includes(raw.calc1)&&({2:'TP',3:'AP'}[raw.type1]);
 if(resource&&raw.chktiming===1&&raw.rate==null&&Number.isFinite(val)&&val>0&&!turns){
   const verb=resource==='CT'?(raw.calc1===22?'Lowers':'Raises'):'Recovers';
   const owner=who==='self'?'own ':'',tail=who==='allies'?' of allies within range':'';
   return {phase,clause:verb+' '+owner+resource+tail,grade:resource==='CT'?val:null,
     match:s=>new RegExp('^'+verb+' (?:own |target\\x27s )?'+resource+'(?: \\([^)]+\\))?(?: of allies within range)?$','i').test(s.trim())};
 }


 const status=descriptionStatusNames[raw.type1],critical=raw.timing===4?' upon Critical Hit':'';
 const recipient=who==='self'?'self':descriptionTargetRecipient(action);
 const exactSubject=' on '+recipient;
 if(status&&[1,2].includes(raw.chktiming)&&Number.isFinite(raw.rate)&&raw.rate>=0&&raw.rate<=100&&
    (raw.calc1===30||raw.type1===84&&raw.calc1===21)&&!namedRemovalTargets[raw.type1]&&turns){
   // Doom distinguishes the countdown payload from the status's holder duration.
   if(raw.type1===102&&(!Number.isSafeInteger(val)||val<1))return null;
   const duration=raw.type1===102?" (KO'd in "+val+(val===1?' turn)':' turns)'):turns;
   return {phase,clause:'Chance of inflicting '+status+exactSubject+duration+critical,grade:raw.rate,
     match:s=>folded(s).startsWith('chance of inflicting '+folded(status))&&!/[/]|\bwhile\b/i.test(s)};
 }
 if(status&&[31,40].includes(raw.calc1)&&[1,2].includes(raw.timing)&&raw.chktiming===1&&raw.rate==null&&
    (raw.calc1===31||turns)){
   const start=raw.calc1===31?'Removes ':'Nullifies ';
   const tail=raw.calc1===31?' from '+recipient:exactSubject+turns;
   return {phase,clause:start+status+tail,group:[start,status,tail],
     match:s=>folded(s)===folded(start+status+tail)||folded(s)===folded(start+status+(raw.calc1===40?turns:''))};
 }
 if(raw.calc1===30&&raw.timing!==4){
   const grant={110:'Float',112:'Quicken',116:'Guaranteed Hit',117:'Guaranteed Critical Hit',522:'Guaranteed Hit Nullification'}[raw.type1];
   const valid=raw.type1===110?raw.chktiming===1&&raw.rate==null&&turns:
      raw.type1===112?raw.chktiming===2&&raw.rate===200&&(raw.turn??0)<=1:
      raw.rate===200&&[1,2].includes(raw.chktiming)&&turns;
   if(grant&&valid){
     const tail=exactSubject+(raw.type1===112?'':turns);
     const clause=raw.type1===522?'Nullifies Guaranteed Hit against '+recipient+turns:'Bestows '+grant+tail;
     return {phase,clause,match:s=>{
       const t=folded(s);
       return raw.type1===522?/^\bnullifies guaranteed hit\b/i.test(t):t===folded(grant)||t.startsWith('bestows '+folded(grant)+' on ');
     }};
   }
 }
 if(raw.timing===4&&!(spec?.signed&&[1,2,3].includes(raw.calc1)&&turns))return null;
 const restore={81:'Regen',83:'AP Auto-Restore'}[raw.type1];
 if(restore&&raw.calc1===11&&[1,2].includes(raw.chktiming)&&raw.rate==null&&Number.isFinite(val)&&val>0&&turns){
   const clause='Bestows '+restore+subject+turns;
   return {phase,clause,grade:raw.type1===83?val:null,match:s=>new RegExp('^bestows '+restore+
     '(?: \\([^)]+\\))?(?: on (?:self|target|allies(?: within (?:area around self|range))?))?(?: for \\d+ turns?)?$','i').test(s.trim())};
 }
 const penalty={316:'AP Consumption',348:'Reaction Ability Activation Rate'}[raw.type1];
 if(penalty&&raw.calc1===1&&[1,2].includes(raw.chktiming)&&raw.rate==null&&Number.isFinite(val)&&val>0&&turns){
   const owner=who==='self'?'own ':phase==='before'&&who==='target'?"target's ":'';
   return {phase,clause:'Lowers '+owner+penalty+(who==='allies'?' of allies within range':'')+turns,
     match:s=>new RegExp('^(?:significantly )?lowers (?:own |target\\x27s )?'+penalty+
       '(?: of (?:allies|targets) within range)? for \\d+ turns?$','i').test(s.trim())};
 }
 if(raw.type1===181&&raw.calc1===1&&raw.chktiming===0&&!turns&&Number.isFinite(val)&&val!==0){
   if(raw.rate!=null&&(!Number.isFinite(raw.rate)||raw.rate<0||raw.rate>100))return null;
   const verb=raw.rate!=null&&raw.rate<100?(val>0?'Chance of raising':'Chance of lowering'):(val>0?'Raises':'Lowers');
   return {phase,clause:verb+' '+(who==='self'?'own ':'')+'Bravery'+(who==='allies'?' of allies within range':''),
     match:s=>/^(?:raises|lowers|chance of (?:raising|lowering)) (?:own |target's )?Bravery(?: of allies within range)?$/i.test(s.trim())};
 }
 const bestowed={95:'Haste',104:'Reraise',105:'Protect',106:'Shell',113:'Courage'}[raw.type1];
 if(raw.calc1===30&&bestowed&&((raw.chktiming===1&&raw.rate==null)||(raw.chktiming===0&&raw.rate===200))){
   if(raw.type1===104||raw.type1===113){
     return {phase,clause:'Bestows '+bestowed+subject+turns,match:s=>folded(s)===folded('Bestows '+bestowed+subject+turns)};
   }
   const tail=subject+turns;
   return {phase,clause:'Bestows '+bestowed+tail,group:['Bestows ',bestowed,tail],
     match:s=>new RegExp('^bestows '+bestowed+'(?: (?:on (?:self|target|allies(?: within (?:area around self|range))?)|for [0-9]+ turns?))*$','i').test(s.trim())};
 }
 if(spec?.operation&&raw.chktiming===1&&raw.rate==null){
   const removed=spec.name.slice('Removes '.length),tail=who==='self'?' from self':who==='allies'?' from allies within range':' from target';
   return {phase,clause:spec.name+tail,group:['Removes ',removed,tail],match:s=>folded(s)===folded(spec.name+tail)};
 }
 if(raw.type1===1&&[11,12].includes(raw.calc1)&&raw.chktiming===1&&raw.rate==null&&Number.isFinite(val)&&val>0){
   const prefix=raw.calc1===11?'Recovers a set percentage of ':'Recovers ',name=who==='self'?'own HP':'HP';
   const tail=who==='allies'?' of allies within range':who==='target'?' of target':'';
   return {phase,clause:prefix+name+tail,grade:val,match:s=>
     /^recovers (?:a set percentage of )?(?:own )?HP(?: \([^)]+\))?(?: (?:of allies within (?:area around self|range)|of target))?$/i.test(s.trim())};
 }
 if(raw.type1===311&&raw.calc1===50&&raw.chktiming===1&&raw.rate==null&&Number.isFinite(val)&&val>0&&turns){
   const clause=phase==='before'?'Lowers a set percentage of Area Attack Res of '+(action.eff_l>0?'targets within range':'target')+turns:
     'Lowers Area Attack Res by a set percentage'+turns;
   return {phase,clause,match:s=>/^lowers (?:a set percentage of )?Area Attack Res(?: (?:of (?:target|targets within range)|by a set percentage))? for \d+ turns?$/i.test(s.trim())};
 }
 if(!name)return null;
 if(spec.signed&&[1,2,3].includes(raw.calc1)&&[1,2].includes(raw.chktiming)&&raw.rate==null&&Number.isFinite(val)&&val!==0&&
    (turns||raw.timing===1&&who==='self')){
   const verb=val>0?'Raises':'Lowers',owner=who==='self'?'own ':phase==='before'&&who==='target'?"target's ":'';
   const head=verb+' '+owner,tail=(who==='allies'?' of allies within range':'')+turns+(raw.timing===4?' upon Critical Hit':'');
   return {phase,clause:head+name+tail,group:[head,name,tail],match:s=>{
     const text=folded(s),needle=folded(name);
     return new RegExp('^'+verb.toLowerCase()+'\\b').test(text)&&
       [needle,folded(spec.name)].some(label=>{
         const payload=text.replace(/^(?:raises|lowers) (?:own |target's )?/,'');
         return payload===label||payload.startsWith(label+' for ')||payload.startsWith(label+' of ');
       })&&!/[\/()]|\bwhile\b|\bwhen\b/i.test(text);
   }};
 }
 if(raw.type1===3&&raw.calc1===20&&raw.chktiming===1&&raw.rate==null&&Number.isFinite(val)&&val>0)
   return {phase,clause:'Reduces AP'+(who==='self'?' of self':who==='allies'?' of allies within range':''),match:s=>/^reduces (?:target's )?AP(?:\s|$)/i.test(s.trim())};
 if(spec.chance&&raw.calc1===30&&[1,2].includes(raw.chktiming)&&Number.isFinite(raw.rate)&&raw.rate>=0&&raw.rate<=100&&turns)
   return {phase,clause:'Chance of inflicting '+name+(who==='self'?' on self':who==='allies'?' on allies within range':'')+turns,
     match:s=>folded(s).startsWith('chance of inflicting '+folded(name))&&!/[\/()]|\bwhile\b|\bwhen\b/i.test(s)};
 return null;
}
// Split only top-level game prose. “(this attack only & ...)” is one clause.
function nativeCompoundDescriptionEffect(action,raw,lane){
 const slots=raw&&effectLanes({raw});
 if(!slots||slots.length<2||slots.some(n=>raw['id'+n]))return null;
 const context={...raw};
 for(const n of slots)for(const field of ['type','calc','id','val'])delete context[field+n];
 for(const n of slots)delete context['val'+n+'1'];
 const parts=slots.map(n=>nativeSimpleDescriptionEffect(action,{...context,
   type1:raw['type'+n],calc1:raw['calc'+n],val1:raw['val'+n],val11:raw['val'+n+'1']},lane));
 if(parts.some(p=>!p)||parts.some(p=>p.phase!==parts[0].phase))return null;
 const prefix=parts[0].group?.[0],tail=parts[0].group?.[2];
 if(!prefix||parts.some(p=>p.group?.[0]!==prefix||p.group?.[2]!==tail))return null;
 const names=parts.map(p=>p.group[1]);
 if(new Set(names).size!==names.length)return null;
 const match=s=>{
   const text=s.trim().toLowerCase(),head=prefix.toLowerCase(),end=tail.toLowerCase();
   if(!text.startsWith(head)||!text.endsWith(end))return false;
   const ordered=text.slice(head.length,text.length-end.length).split('/').map(x=>x.trim());
   return ordered.length===names.length&&names.every(n=>ordered.includes(n.toLowerCase()));
 };
 return {phase:parts[0].phase,clause:prefix+names.join('/')+tail,match};
}
function workbenchDescriptionAttackSeal(raw,child){
 if(raw?.type1!==509||raw?.calc1!==30||raw.rate!==200||raw.timing!==2||raw.chktiming!==2||raw.chktgt!==0||
    raw.conds?.length||raw.continues?.length||effectLanes({raw}).length!==1||
    child?.type1!==541||child?.calc1!==30||child.rate!==200||child.timing!==2||child.conds?.length||
    effectLanes({raw:child}).length!==1||!Number.isSafeInteger(raw.turn)||!Number.isSafeInteger(child.turn)||raw.turn<=0||child.turn<=0)return null;
 return {turn:raw.turn,seal:child.turn};
}
function nativeDescriptionEffect(action,raw,lane){
 if(raw?.type1===103&&raw.calc1===11&&!raw.type2&&!raw.conds?.length&&!raw.continues?.length&&Number.isFinite(raw.val11??raw.val1)){
   const value=raw.val11??raw.val1,who=lane==='s_buffs'?'self':[2,10,20].includes(action.target)?'ally':'target';
   const chance=Number.isFinite(raw.rate)&&raw.rate!==200&&raw.rate!==100;
   return {phase:raw.timing===1?'before':'after',clause:(chance?raw.rate+'% chance to revive ':'Revives ')+who+
     (value===100?' at full HP':' with '+value+'% of max HP'),match:s=>/\brevives?\b/i.test(s)};
 }
 if(raw?.$descriptionTrigger)return {phase:'after',clause:raw.$descriptionTrigger,match:s=>/when taking damage/i.test(s)};
 const allDebuffs=raw&&effectLanes({raw}).length===5&&[[142,33],[536,31],[537,31],[565,31],[566,31]].every(([t,c],i)=>raw['type'+(i+1)]===t&&raw['calc'+(i+1)]===c);
 if(allDebuffs&&[1,2].includes(raw.timing)&&raw.chktgt===0&&raw.chktiming===1&&!raw.conds?.length&&!raw.continues?.length){
   const target=lane==='s_buffs'||action.target===0?'self':action.target===10?'allies within range':'target';
   return {phase:raw.timing===1?'before':'after',clause:'Removes all debuffs from '+target,match:s=>/^removes all (?:own )?debuffs(?: from (?:self|target|allies within range))?$/i.test(s.trim())};
 }
 if(raw?.$descriptionSkillCondition?.haste&&raw.type1===22&&raw.calc1===1&&raw.timing===2&&effectLanes({raw}).length===1){
   return {phase:'after',clause:'Additional effect: raises DEF while Haste is in effect',grade:raw.val11??raw.val1,
     match:s=>/^(?:additional effect:\s*)?raises DEF while Haste is (?:in effect|active)$/i.test(s.trim())};
 }
 if(raw?.$descriptionAttackSeal){
   const x=raw.$descriptionAttackSeal;
   return {phase:'after',clause:'Bestows Reraise Removal Sealing for '+x.seal+' turns to successful attacks for '+x.turn+' turns',
     match:s=>/\bbestows\b[^.]*\bReraise (?:Removal|Remove) Sealing\b[^.]*\bsuccessful attacks\b/i.test(s)};
 }
 if(raw?.type1===541&&raw.calc1===30&&raw.rate===200&&raw.timing===2&&raw.chktgt===0&&!raw.conds?.length&&
    effectLanes({raw}).length===1&&Number.isSafeInteger(raw.turn)&&raw.turn>0)
   return {phase:'after',clause:'Seals Reraise removal for '+raw.turn+' turn'+(raw.turn===1?'':'s'),
     match:s=>/^seals (?:target's )?Reraise removal for \d+ turns?$/i.test(s.trim())};
 if(raw?.$descriptionRevival)return {phase:'after',deferred:true,clause:raw.$descriptionRevival.text,grade:conditionValueKey(raw.$descriptionRevival.witness),
   match:s=>/\b(?:after reviving (?:with|via) Reraise|when revived with Reraise|upon Reraise)\b/i.test(s)};
 return nativeSimpleDescriptionEffect(action,raw,lane)||nativeCompoundDescriptionEffect(action,raw,lane)||signedStatDescription(raw,lane);
}
// Use the engine timing label for events whose trigger direction is unknown.
// Conditions and linked payloads need a dedicated description of their own.
function signedStatDescription(raw,lane){
 if(!raw||raw.conds?.length||raw.continues?.length||!(raw.timing in nativeTimingLabels)||
    (raw.rate!=null&&raw.rate!==100)||raw.turn_count)return null;
 const values=[],names=[];
 for(const n of effectLanes({raw})){
   const spec=effectValueSpec(raw['type'+n],raw['calc'+n]),value=raw['val'+n+'1']??raw['val'+n];
   if(!spec?.signed||raw['id'+n]||!Number.isFinite(value)||!value)return null;
   names.push(spec.name);values.push(spec.name+' '+(value>0?'+':'')+value+(spec.suffix||''));
 }
 if(!values.length)return null;
 const who=lane==='s_buffs'?'self':'target',event=[0,1,2].includes(raw.timing)?'':nativeTimingLabels[raw.timing]+': ';
 const duration=raw.turn>0?' for '+raw.turn+(raw.turn===1?' turn':' turns'):'';
 const clause=event+(raw.timing===0?'':who+' ')+values.join(' / ')+duration;
 return {phase:raw.timing===1?'before':'after',clause,match:s=>names.every(n=>s.toLowerCase().includes(n.toLowerCase()))};

}
function nativeDescriptionSegments(text){
 const parts=[];let group=0,offset=0,separator='';
 const re=/\(|\)| & |, then /gi;
 for(const m of text.matchAll(re)){
   if(m[0]==='(')group++;
   else if(m[0]===')')group=Math.max(0,group-1);
   else if(!group){
     parts.push({text:text.slice(offset,m.index),separator});
     offset=m.index+m[0].length;separator=m[0];
   }
 }
 parts.push({text:text.slice(offset),separator});
 return parts;
}
function nativeDescriptionJoin(parts){
 return parts.filter(p=>p.text).map((p,i)=>(i?p.separator||' & ':'')+
   (i&&p.generated?p.text.charAt(0).toLowerCase()+p.text.slice(1):p.text)).join('');
}
const masteryElementAttack={42:'Fire',43:'Ice',44:'Wind',45:'Earth',46:'Lightning',47:'Water',48:'Light',49:'Dark'};
function masteryStatEvidence(type,calc){
 const spec=effectValueSpec(type,calc);
 if(calc===1&&masteryElementAttack[type])return {label:masteryElementAttack[type]+' Attack',suffix:'',div:1};
 if(type===183&&calc===1)return {label:'Non-Attack Ability Activation Time',suffix:'%',div:10};
 if(type===300&&calc===1)return {label:'Duration of buffs cast by self',suffix:'',div:1,turns:true};
 if(spec?.signed&&[1,2,3].includes(calc)){
   const label=effectAttackTypes[type]?(calc===3?effectAttackTypes[type]+' Attack Res':effectAttackTypes[type]+' Attack'):
     (spec.name==='Accuracy'?'Accuracy Rate':spec.name);
   return {label,alias:spec.name,suffix:spec.suffix||'',div:1};
 }
 return null;
}
// Describe only new or changed links. Preserve the localized native
// enhancements and resolve both ends via the owning TEST graph.
function linkedEnhancementDescriptions(action,baseline,owner,material){
 if(!material||!owner)return [];
 const resolve=id=>{
   const key=Object.keys(copies).find(k=>copies[k].unit===owner.id&&copies[k].iname===id);
   const record=key?sourceFor(key):data.records['Skill:'+id];
   if(!record)return null;
   const name=effectiveSkillText(owner,key,record,'Name');
   if(!name||name===record.id||name===id&&id.startsWith('SK_'))return null;
   return {key,record,name,raw:material['Skill:'+id]||record.raw};
 };
 const lines=new Set();
 for(const {skill_base:from,skill_after:to} of action.replace||[]){
   if((baseline?.replace||[]).some(x=>x.skill_base===from&&x.skill_after===to))continue;
   const base=resolve(from),result=resolve(to);if(!base||!result||result.raw.slot===7)continue;
   const title='Enhances \u201c'+base.name+'\u201d'+(result.name===base.name?'':' to \u201c'+result.name+'\u201d');
   const description=workbenchAbilityDescription(result.raw,id=>workbenchDescriptionBuff(id,material,result.raw),
     {baseline:result.record.raw,wording:exactRecordText(result.record,'Expr')||'',material,owner});
   lines.add(title.replace(/[.!?]?$/,m=>m||'.')+(description?' '+description:''));
 }
 return [...lines];
}
function effectiveMasteryWording(action,resolve,{baseline,wording,pendingEffects,material,owner}){
 const source=displayEnglish(wording||'').trim(),rows=[],patch=[],uncaptured=[],extras=[];
 const ally=source.match(/^([A-Za-z]+ Unit Allies)'/i),own=source.search(/(?:^|[\n,/]\s*)own\s/i),lanes=['t_buffs','s_buffs'];
 const value=(raw,n)=>raw?.['val'+n+'1']??raw?.['val'+n],
  fmt=(v,d)=>(v>=0?'+':'-')+Math.abs(v/d.div)+d.suffix;
 const escape=s=>s.replace(/[.*+?^{}$()|[\]\\]/g,'\\$&');
 for(const lane of lanes){
   const native=(baseline?.[lane]||[]).map(id=>workbenchDescriptionBuff(id,null,baseline));
   const working=pendingEffects?.[lane]||(action[lane]||[]).map(id=>({raw:resolve(id)}));
   for(const [slot,entry] of working.entries()){
     const raw=entry.raw,b=native[slot];if(!raw)continue;
     for(const n of effectLanes({raw})){
       const type=raw['type'+n],calc=raw['calc'+n],d=masteryStatEvidence(type,calc),after=value(raw,n);
       if(!d||!Number.isFinite(after)){
         if(!b||raw['type'+n]!==b['type'+n]||raw['calc'+n]!==b['calc'+n]||after!==value(b,n)||raw['id'+n]!==b['id'+n]){
           const label=effectLaneDisplay(raw,n,{material});
           if(label)extras.push((lane==='s_buffs'?'Own ':'Allies ')+label);
         }
         continue;
       }
       const oldSlot=b&&effectLanes({raw:b}).find(i=>b['type'+i]===type&&b['calc'+i]===calc);
       rows.push({lane,slot,n,type,calc,d,after,before:oldSlot?value(b,oldSlot):undefined,position:Infinity});
     }
   }
 }
 for(const hit of source.matchAll(/((?:Slash|Pierce|Strike|Missile|Magic)(?:\/(?:Slash|Pierce|Strike|Missile|Magic))+)\s+Attack Res\s+([+\-−]\d+)(?=\s|[\/.,;]|$)/gi)){
   const before=Number(hit[2].replace('−','-'));
   const group=hit[1].split('/').map(name=>rows.find(x=>x.lane==='s_buffs'&&x.calc===3&&effectAttackTypes[x.type]===name&&x.before===before));
   if(group.some(x=>!x))continue;
   for(const [i,x] of group.entries())x.position=hit.index+i/100;
   if(group.some(x=>x.after!==x.before))patch.push({at:hit.index,len:hit[0].length,text:group.every(x=>x.after===group[0].after)
     ?hit[1]+' Attack Res '+fmt(group[0].after,group[0].d)
     :group.map(x=>x.d.label+' '+fmt(x.after,x.d)).join('/')});
 }
 for(const r of rows){
   if(Number.isFinite(r.position))continue;
   if(!Number.isFinite(r.before)){uncaptured.push(r);continue;}
   const terms=[...new Set([r.d.label,r.d.alias].filter(Boolean))].sort((a,b)=>b.length-a.length);
   const regex=new RegExp('(^|[^A-Za-z])(?:'+terms.map(escape).join('|')+')\\s+([+\\-−]\\d+(?:\\.\\d+)?)(%?)(?=\\s|[\\/.,;]|$)','gi');
   let matches=[...source.matchAll(regex)].filter(m=>Number(m[2].replace('−','-'))*r.d.div===r.before&&m[3]===r.d.suffix);
   if(own>=0)matches=matches.filter(m=>r.lane==='s_buffs'?m.index>=own:m.index<own);
   if(matches.length===1){
     const hit=matches[0];r.position=hit.index;
     if(r.after!==r.before)patch.push({at:hit.index+hit[0].length-hit[2].length-hit[3].length,len:hit[2].length+hit[3].length,text:fmt(r.after,r.d)});
   }else if(r.after!==r.before)uncaptured.push(r);
 }
 let text=source;
 for(const p of patch.sort((a,b)=>b.at-a.at))text=text.slice(0,p.at)+p.text+text.slice(p.at+p.len);
 for(const r of uncaptured)extras.push((r.lane==='s_buffs'?'Own ':'Allies ')+r.d.label+' '+fmt(r.after,r.d));
 text=[text,extras.join(' / '),...linkedEnhancementDescriptions(action,baseline,owner,material)].filter(Boolean).join('\n');
 rows.sort((a,b)=>lanes.indexOf(a.lane)-lanes.indexOf(b.lane)||(a.position<b.position?-1:a.position>b.position?1:0)||a.slot-b.slot||a.n-b.n);
 return {text,rows:rows.map(r=>({side:r.lane==='s_buffs'?'Own':ally?.[1]||'Ability targets',label:r.d.label,
   value:fmt(r.after,r.d)+(r.d.turns?(r.after===1?' turn':' turns'):'')})),incomplete:uncaptured.some(r=>Number.isFinite(r.before))};
}
function renderProgressionWording(host,u,k,r,{test=true,stats=false,material=null}={}){
 const key=test?(copies[k]?k:variants[u.id]?.kit[k]||k):k;
 if(test&&!material&&variants[u.id]&&(copies[key]||r.raw.slot===7))material=materializeFullFork(u);
 const action=test?projectedMastery(u,r,material,material?.['Skill:'+copies[key]?.iname]||r.raw):r.raw;
 const resolve=id=>workbenchDescriptionBuff(id,test?material:null,action),wording=exactRecordText(r,'Expr')||'';
 const rank=action.type===3&&action.timing===1&&action.slot===7;
 const m=rank?effectiveMasteryWording(action,resolve,{baseline:r.raw,wording,material,owner:u}):null;
 const text=test&&(copies[key]||action!==r.raw)?effectiveSkillPresentation(u,key,r,action,material).wording:displayEnglish(wording);
 if(text){
   const p=el('p',text,'record-description progression-effective-description');
   p.dataset.progressionDescription=test?'test':'original';p.style.whiteSpace='pre-line';host.append(p);
 }
 if(stats&&m?.rows.length){
   const list=el('dl',undefined,'unit-fields');list.setAttribute('aria-label','Effective Master Ability stats');
   host.append(el('h4','Stat patches'),list);
   for(const row of m.rows){const item=el('div');item.append(el('dt',row.side+' · '+row.label),el('dd',row.value));list.append(item);}
 }
}
function descriptionTargetRecipient(action){
 const area=action.eff_l>0||action.eff_s===100||action.selectable_target_num>1;
 return ({0:'self',1:'everyone except self',2:area?'other allies within range':'ally',10:area?'allies within range':'ally',
   11:area?'enemies within range':'enemy',12:area?'targets within range':'target',
   20:area?"KO’d allies":"KO’d ally",21:area?"KO’d enemies":"KO’d enemy",22:area?"KO’d targets":"KO’d target",
   30:'target body',31:'target part',32:'target body and part',
   40:'allies outside the center',41:'enemies outside the center',42:'targets outside the center',90:'units on the selected tile'})[action.target]||'target';
}
function descriptionPayloadKey(raw){
 if(!raw)return null;
 const {iname,...shape}=raw;
 return conditionValueKey(shape);
}
function descriptionRecipientGroups(rows){
 const groups=[];
 for(const lane of ['s_buffs','t_buffs'])for(const row of rows[lane]){
   const key=descriptionPayloadKey(row.raw);
   const pair=key==null?null:groups.find(x=>x.key===key&&!x.lanes.has(lane));
   if(pair){pair.lanes.add(lane);pair.rows[lane]=row;}
   else groups.push({key,raw:row.raw,lanes:new Set([lane]),rows:{[lane]:row}});
 }
 return groups;
}
// Collapse equal recipient effects in prose only; keep every native attachment and its order.
// Pair equal operations once per side. Preserve repeated deliveries on one
// side and keep a recipient's distinct rank, chance, duration or timing.
function compactRecipientDescription(action,rows,baseline,wording){
 if(action.type!==1||action.timing!==0||![1,4,10].includes(action.eff_type)||action.barrier||action.kback||action.move||
    action.bbrk||action.csbrk||action.ctbreak||action.strength?.length||action.atk_base)return null;
 // Native revive/combined support prose says ally/target; the full KO mode
 // remains visible in the targeting diagram and the exact record fields.
 const recipient=descriptionTargetRecipient(action).replace(/^KO.d /,''),groups=descriptionRecipientGroups(rows);
 if(groups.some(({raw})=>!raw||![1,2].includes(raw.timing)||raw.conds?.length||raw.continues?.length||raw.$descriptionConditional||raw.turn_count))return null;
 if(!groups.length)return null;
 const phases=[[],[]],subjects=[];
 for(const {raw,lanes} of groups){
   const who=lanes.has('s_buffs')?(lanes.size===2&&recipient!=='self'?'self and '+recipient:'self'):recipient;
   const ops=effectLanes({raw});if(!ops.length)return null;
   for(const n of ops){
     if(raw['id'+n])return null;
     const type=raw['type'+n],calc=raw['calc'+n],value=raw['val'+n+'1']??raw['val'+n];
     if(!Number.isFinite(value))return null;
     const chance=Number.isFinite(raw.rate)&&raw.rate!==200&&raw.rate!==100?raw.rate+'% chance to ':'';
     let clause='';
     const phase=raw.timing-1;
     if(type===103&&calc===11){
       clause=(chance?'has a '+chance+'revive ':'revives ')+who+(value===100?' at full HP':' with '+value+'% of max HP');
     }else{
       const spec=effectValueSpec(type,calc);
       if(!spec?.signed||![1,2,3].includes(calc)||!value)return null;
       const duration=raw.turn>0?' for '+raw.turn+(raw.turn===1?' turn':' turns'):'';
       const stacks=duration&&action.dupli>1&&!raw.no_dupli?' (stackable up to '+action.dupli+' times)':'';
       if(type===180&&calc===1)clause=chance+(value>0?'increase':'decrease')+(chance?'':'s')+' chance of being targeted for '+who;
       else{
         const shared=subjects[phase]===who&&who.startsWith('self and ');
         clause=(chance?'has a '+chance:'')+(value>0?'raise':'lower')+(chance?'':'s')+' '+
           (shared?'their '+spec.name:spec.name+' of '+who);
       }
       clause+=duration+stacks;
     }
     phases[phase].push(clause);subjects[phase]=who;
   }
 }
 const text=phases.map(parts=>parts.join(' & ')).filter(Boolean).join(', then ');
 return text?text[0].toUpperCase()+text.slice(1)+'.':null;
}
function compactPassiveDescription(action,rows){
 if(action.type!==3||action.timing!==1||action.slot===7||rows.t_buffs.length)return null;
 const plus=[],minus=[];
 for(const {raw} of rows.s_buffs){
   if(!raw||raw.timing!==0||raw.chktiming!==0||raw.chktgt!==0||raw.conds?.length||raw.continues?.length||(raw.rate!=null&&raw.rate!==100))return null;
   for(const n of effectLanes({raw})){
     const spec=effectValueSpec(raw['type'+n],raw['calc'+n]),value=raw['val'+n+'1']??raw['val'+n];
     if(!spec?.signed||raw['id'+n]||!Number.isFinite(value)||!value)return null;
     const label=spec.name+' '+(value>0?'+':'')+value+(spec.suffix||'');(value>0?plus:minus).push(label);
   }
 }
 if(!plus.length&&!minus.length)return null;
 return [plus.length?'Raises '+plus.join(' / '):'',minus.length?'Lowers '+minus.join(' / '):''].filter(Boolean).join(' & ')+'.';
}
// Coalesce equal self and target effects in generated prose. The independent
// native recipient links and exact effect order remain unchanged.
function pairedRecipientClause(action,raw,x,y){
 const target=descriptionTargetRecipient(action),who=target==='self'?'self':'self and '+target;
 const turns=Number.isSafeInteger(raw.turn)&&raw.turn>0?' for '+raw.turn+(raw.turn===1?' turn':' turns'):'';
 const lanes=effectLanes({raw});
 if(lanes.length===1&&nativeSealLabels[raw.type1]&&raw.calc1===30)
   return 'Seals '+nativeSealLabels[raw.type1]+' on '+who+turns;
 // The existing native compiler already resolved wording, delivery and timing.
 // Replace only the explicit self recipient in that known clause.
 const ownership=x.clause.match(/\bown (HP|AP|TP)\b/);
 if(ownership)return x.clause.replace(ownership[0],ownership[1]+' of '+who);
 const explicit=x.clause.match(/\b(on |from |of |revive |revives |for )self\b/i);
 if(explicit)return x.clause.replace(explicit[0],explicit[1]+who);
 const specs=lanes.map(n=>effectValueSpec(raw['type'+n],raw['calc'+n])),values=lanes.map(n=>raw['val'+n+'1']??raw['val'+n]);
 if(specs.every(v=>v?.signed)&&values.every(v=>Number.isFinite(v)&&v!==0&&Math.sign(v)===Math.sign(values[0]))&&turns){
   const trigger=raw.timing===4?' upon Critical Hit':'';
   return (values[0]>0?'Raises ':'Lowers ')+specs.map(v=>v.name).join('/')+' for '+who+turns+trigger;
 }
 return '';
}
function mergePairedRecipientClauses(action,rows,before,after,deferred,original,baseline,baseRows){
 const phases=[before,after,deferred];
 const segments=nativeDescriptionSegments(original||'');
 const boundary=segments.findIndex(s=>/^, then /i.test(s.separator));
 const once=(array,value)=>{
   const matches=array.flatMap((text,i)=>text===value?[i]:[]);
   return matches.length===1?matches[0]:-1;
 };
 let edited=false;
 for(const {key,raw,lanes} of descriptionRecipientGroups(rows)){
   if(lanes.size!==2||!raw||raw.conds?.length||raw.continues?.length||raw.$descriptionConditional||raw.turn_count)continue;
   const x=nativeDescriptionEffect(action,raw,'s_buffs'),y=nativeDescriptionEffect(action,raw,'t_buffs');
   if(!x||!y||x.phase!==y.phase||Boolean(x.deferred)!==Boolean(y.deferred))continue;
   const combined=pairedRecipientClause(action,raw,x,y);if(!combined)continue;
   const arr=phases[x.deferred?2:x.phase==='before'?0:1],xi=once(arr,x.clause),yi=once(arr,y.clause);
   if(xi>=0&&yi>=0&&xi!==yi){arr[Math.min(xi,yi)]=combined;arr.splice(Math.max(xi,yi),1);continue;}
   if(x.clause===y.clause&&arr.filter(v=>v===x.clause).length===2){
     const a=arr.indexOf(x.clause),b=arr.lastIndexOf(x.clause);
     arr[a]=combined;arr.splice(b,1);continue;
   }
   // If a recipient was already present in the native description, fold the
   // new recipient into that clause rather than appending a second effect.
   if(!baseline||(xi<0)===(yi<0))continue;
   const inherited=xi>=0?'t_buffs':'s_buffs',generated=xi>=0?xi:yi;
   const prior=baseRows(inherited).filter(row=>descriptionPayloadKey(row)===key);
   if(prior.length!==1||baseRows(inherited==='t_buffs'?'s_buffs':'t_buffs').some(row=>descriptionPayloadKey(row)===key))continue;
   const sourceEffect=nativeDescriptionEffect(baseline,prior[0],inherited);if(!sourceEffect)continue;
   const indices=segments.flatMap((part,i)=>!part.generated&&part.text&&sourceEffect.match(part.text)&&
     (boundary===-1?sourceEffect.phase==='after':(i<boundary)===(sourceEffect.phase==='before'))?[i]:[]);
   if(indices.length!==1)continue;
   Object.assign(segments[indices[0]],{text:combined,generated:true});
   arr.splice(generated,1);edited=true;
 }
 return edited?nativeDescriptionJoin(segments):original;
}
function workbenchAbilityDescription(action,resolve,{baseline,wording='',pendingEffects,onUnresolved,material,owner}={}){
 if(action.type===3&&action.timing===1&&action.slot===7){
   const m=effectiveMasteryWording(action,resolve,{baseline,wording,pendingEffects,material,owner});onUnresolved?.(m.incomplete);return m.text;
 }
 const lanes=['s_buffs','t_buffs'];
 const same=(a,b)=>conditionValueKey(a)===conditionValueKey(b);
 const buffShape=raw=>{
   if(!raw)return null;
   const {iname,...shape}=raw;
   return shape;
 };
 const rows=Object.fromEntries(lanes.map(lane=>[lane,pendingEffects?.[lane]||
   (action[lane]||[]).map(id=>({id,raw:resolve(id,material,action)}))]));
 const baseRows=lane=>(baseline?.[lane]||[]).map(id=>workbenchDescriptionBuff(id,null,baseline));
 // Exact coordinates, cost and counters live in their own UI. Recipient,
 // self vs. ranged, mechanics and conditions can change the native prose.
 const separate=new Set([...lanes,'hit','crt_hit','iname','barrier','range_s','range_l','range_m','range_h','range_w','range_mh',
   'eff_s','eff_l','eff_h','eff_w','eff_val','eff_val1','atk_base','atk_formula','atk_formula_t1','atk_formula_t2','atk_formula_t3',
   'cost_ap','cost_mp','count','ct_type','ct_spd','ct_spd1','atk_det','atk_type','elem','elem_pri']);
 const originalWording=displayEnglish(wording).trim();
 if(action.type===3&&action.timing===1&&action.eff_type===0&&!action.barrier&&!action.replace?.length&&
    lanes.some(lane=>baseline?.[lane]?.length)&&lanes.every(lane=>!rows[lane].length)){
   onUnresolved?.(false);return 'No remaining effects.';
 }

 const stackMatch=originalWording.match(/\bstackable up to (\d+) times\b/i);
 const stackWording=stackMatch&&Number(stackMatch[1])===baseline?.dupli&&Number.isSafeInteger(action.dupli)&&action.dupli>1;
 if(stackWording)separate.add('dupli');
 const sameContext=Boolean(baseline&&((baseline.range_l===0)===(action.range_l===0))&&
   [...new Set([...Object.keys(baseline),...Object.keys(action)])].every(key=>separate.has(key)||same(baseline[key],action[key])));
 const original=stackWording?originalWording.replace(stackMatch[0],'stackable up to '+action.dupli+' times'):originalWording;
 const matchedRows=new Set();
 const segments=nativeDescriptionSegments(original.replace(/\.$/,''));
 const prefix=lane=>baseRows(lane).every((raw,i)=>raw&&same(buffShape(raw),buffShape(rows[lane][i]?.raw)));
 const bare=raw=>raw&&[1,2].includes(raw.timing)&&raw.chktiming===1&&raw.chktgt===0&&!raw.conds?.length&&
   effectLanes({raw}).length===1&&!raw.id1&&raw.rate==null;
 const turns=n=>Number.isSafeInteger(n)&&n>0?' for '+n+(n===1?' turn':' turns'):'';
 const untouched=Boolean(sameContext&&original&&action.hit===baseline.hit&&action.crt_hit===baseline.crt_hit&&lanes.every(lane=>rows[lane].length===baseRows(lane).length&&prefix(lane))&&
   same(action.barrier,baseline.barrier)&&action.atk_base===baseline.atk_base);
 const unchanged=untouched&&action.eff_l===baseline.eff_l&&action.eff_s===baseline.eff_s;
 if(unchanged){onUnresolved?.(false);return original;}
 const compact=compactRecipientDescription(action,rows,baseline,originalWording)||compactPassiveDescription(action,rows);if(compact){onUnresolved?.(false);return compact;}
 const parts=[],before=[],after=[],deferred=[];
 let unresolved=false;
 let retainedNative=Boolean(sameContext&&original&&lanes.every(prefix)&&(!baseline.barrier||same(action.barrier,baseline.barrier)));
 if(retainedNative)parts.push(original.replace(/\.$/,''));
 // Source-backed HP recovery / DEF wording. Do not guess the game's
 // letter grade when a TEST potency differs from the native record.
 if(!retainedNative&&sameContext&&!baseline.barrier&&baseRows('s_buffs').length===0&&
    baseRows('t_buffs').length===2&&/^Recovers HP \([^)]+\) of allies within range & raises DEF for \d+ turns?\.$/i.test(original)){
   const [heal,def]=baseRows('t_buffs'),[a,b]=rows.t_buffs;
   const isHeal=x=>bare(x)&&x.timing===2&&x.type1===1&&x.calc1===12;
   const isDef=x=>bare(x)&&x.timing===2&&x.type1===22&&x.calc1===1&&turns(x.turn)&&x.val1>0&&x.val11>0;
   if(isHeal(heal)&&isDef(def)&&isHeal(a?.raw)&&isDef(b?.raw)){
     const lead=same(buffShape(a.raw),buffShape(heal))?original.split(' & ')[0]:'Recovers HP of allies within range';
     parts.push(lead+' & raises DEF'+turns(b.raw.turn));matchedRows.add(a);matchedRows.add(b);retainedNative=true;
   }
 }
 if(nativeSpecialScalingBases[action.atk_base]&&[...specialKeys,...specialRanks].some(k=>action[k]!==baseline?.[k])){
   const clause=specialRankText(action);
   if(parts.length)parts[0]=parts[0].replace(/^[^&]+(?=&|$)/,clause+' ');
   else parts.push(clause);
   retainedNative=true;
 }
 if(!retainedNative)parts.push(original.replace(/\.$/,'')||'Applies TEST effects');
 // Match effectiveness by identity or native payload, not array index. A reorder
 // or a TEST-only ID change must not append a second copy of an original clause.
 const beforeBoundary=segments.findIndex(s=>/^, then /i.test(s.separator));
 if(!retainedNative&&parts[0]===original.replace(/\.$/,'')&&original){
   for(const lane of lanes){
     const prior=baseRows(lane);
     for(const [i,raw] of prior.entries()){
       const id=baseline[lane][i];
       let now=rows[lane].find(row=>!matchedRows.has(row)&&(row.id===id||same(buffShape(row.raw),buffShape(raw))));
       const effect=nativeDescriptionEffect(baseline,raw,lane);
       if(!now&&effect)now=rows[lane].find(row=>!matchedRows.has(row)&&row.raw?.type1===raw.type1&&row.raw?.calc1===raw.calc1);
       if(now&&same(buffShape(now.raw),buffShape(raw))){matchedRows.add(now);continue;}
       if(!effect){unresolved=true;continue;}
       const positions=segments.flatMap((s,k)=>effect.match(s.text)&&
         (beforeBoundary===-1?effect.phase==='after':(k<beforeBoundary)===(effect.phase==='before'))?[k]:[]);
       if(positions.length!==1){unresolved=true;continue;}
       const next=now&&nativeDescriptionEffect(action,now.raw,lane);
       if(now&&!next){unresolved=true;continue;}
       const index=positions[0];
       if(next?.phase===effect.phase&&next.clause===effect.clause&&next.grade===effect.grade){matchedRows.add(now);continue;}
       if(next?.phase===effect.phase)Object.assign(segments[index],{text:next.clause,generated:true});
       else{
         if(/^, then /i.test(segments[index].separator)&&segments[index+1])segments[index+1].separator=segments[index].separator;
         segments[index].text='';
         if(next)(next.phase==='before'?before:after).push(next.clause);
       }
       if(now)matchedRows.add(now);
     }
   }
   parts[0]=nativeDescriptionJoin(segments);
 }
 for(const lane of lanes){
   for(const row of rows[lane]){
     if(matchedRows.has(row))continue;
     const {id,raw,cleanseLabel}=row;
     const who=lane==='s_buffs'?'self':action.target===10?'allies within range':'target';
     const baseId=(baseline?.[lane]||[])[rows[lane].findIndex(row=>row.id===id)];
     const baseRaw=baseId?workbenchDescriptionBuff(baseId,null,baseline):null;
     const changedEffect=!baseRaw||!raw||!same(buffShape(baseRaw),buffShape(raw));
     if(!changedEffect)continue;
     const cleanse=healingCleanseSource(id);
     if(cleanse&&raw&&(cleanse.custom||customCleanseOption(cleanse.source))){
       const name=cleanseLabel||customCleansePayload(cleanse.family,customCleanseCodes(cleanse.family,raw))?.label;
       if(name){
         (raw.timing===1?before:after).push('Removes '+name+' from '+who);
         continue;
       }
     }
     if(cleanse&&raw&&lane==='t_buffs'&&action.target===10&&!raw.conds?.length&&same({...buffShape(raw),timing:0},{...buffShape(cleanse.raw),timing:0})){
       const clause='Removes '+(cleanse.label==='Stat and damage debuffs'?'stat and damage debuffs':cleanse.label)+' from '+who;
       if(raw.timing===1)before.push(clause);
       else if(raw.timing===2)after.push(clause);
       else unresolved=true;
     }else if(raw&&lane==='t_buffs'&&nativeDispelBundle(raw)&&workbenchDamageModifier(action)!==null&&[1,2].includes(raw.timing)){
       if(raw.timing===1)before.push('Removes buffs from '+who);
       else after.push('Removes buffs from '+who);
     }else if(bare(raw)&&raw.type1===106&&raw.calc1===30&&raw.timing===2&&turns(raw.turn)){
       after.push('Bestows Shell on '+who+turns(raw.turn));
     }else if(changedEffect){
       const typed=nativeDescriptionEffect(action,raw,lane);
       if(typed){(typed.deferred?deferred:typed.phase==='before'?before:after).push(typed.clause);continue;}
       const details=raw&&effectLanes({raw}).map(n=>effectLaneDisplay(raw,n,{material})).filter(Boolean);
       if(details?.length&&!raw.conds?.length&&!raw.continues?.length&&!raw.$descriptionConditional&&!effectLanes({raw}).some(n=>raw['id'+n])){
         const event=[1,2].includes(raw.timing)?'':(nativeTimingLabels[raw.timing]||'Effect')+' on ';
         (raw.timing===1?before:after).push(event+who+' gains '+details.join(' / '));continue;
       }
       const buffRecord=data.records['Buff:'+id];
       const buffText=buffRecord?.fields?.find(f=>f.kind==='text'&&f.path?.[1]?.endsWith('Expr'))?.before;
       if(typeof buffText==='string'&&displayEnglish(buffText).trim()){
         const clause=displayEnglish(buffText).trim().replace(/\.$/,'');
         if(raw?.timing===1)before.push(clause);
         else if(raw?.timing===2)after.push(clause);
         else unresolved=true;
       }else unresolved=true;
     }
   }
 }
 const rewriteNativeSetting=(from,to,phase,phrase,match)=>{
   if(from===to)return;
   if(from){
     const chunks=nativeDescriptionSegments(parts[0]||'');
     const indices=chunks.flatMap((s,i)=>match(s.text)?[i]:[]);
     if(indices.length!==1){unresolved=true;return;}
     const index=indices[0];
     if(to&&phrase(to))Object.assign(chunks[index],{text:phrase(to),generated:true});
     else{
       if(/^, then /i.test(chunks[index].separator)&&chunks[index+1])chunks[index+1].separator=chunks[index].separator;
       chunks[index].text='';
     }
     parts[0]=nativeDescriptionJoin(chunks);
   }else if(to&&phrase(to)){
     const lane=phase==='before'?before:after;
     if(phase==='before')lane.unshift(phrase(to));else lane.push(phrase(to));
   }else if(to)unresolved=true;
 };
 if(action.type===1&&action.timing===0&&baseline){
   if(action.hit!==baseline.hit&&[2,3].includes(action.eff_type)){
     const accuracy=action.hit===30?'high-accuracy ':action.hit===70?'very high-accuracy ':'';
     const primary=/\b(deals?)\s+(?:(?:very )?high[- ]accuracy\s+)?(?=(?:Critical )?Dmg\b)/i;
     if(primary.test(parts[0]||''))parts[0]=parts[0].replace(primary,(_,verb)=>verb+' '+accuracy);
     else if(accuracy)after.push(accuracy.trim()+' attack');
   }
   if((action.hit===100)!==(baseline.hit===100)){
     if(action.hit===100)after.push('Guaranteed Hit');
     else parts[0]=(parts[0]||'').replace(/\s*&\s*Guaranteed Hit\b/ig,'');
   }
   if(action.crt_hit!==baseline.crt_hit){
     parts[0]=(parts[0]||'').replace(/\s+with high chance of Critical Hit/ig,'').replace(/Critical Dmg/g,'Dmg');
     if(action.crt_hit===999)after.push('Guaranteed Critical Hit');
     else if([35,50].includes(action.crt_hit))after.push('High chance of Critical Hit');
   }
   const fromBreak=(baseline.bbrk??0)*10+(baseline.csbrk??0),toBreak=(action.bbrk??0)*10+(action.csbrk??0);
   if(fromBreak!==toBreak){
     const oldSpikes=fromBreak%10,newSpikes=toBreak%10;
     if(!barrierBreakNames[oldSpikes]||!barrierBreakNames[newSpikes])unresolved=true;
     else rewriteNativeSetting(fromBreak,toBreak,'before',v=>{
       const target=action.eff_l>0?'targets within range':'target';
       const channel={1:'Dmg',2:'Phys Dmg',3:'Magic Dmg'}[Math.floor(v/10)],spikes=['','all counter shields','physical counter shields','Magic Spikes'][v%10];
       const effects=[channel&&'any barrier that reduces '+channel,spikes].filter(Boolean);
       return effects.length?'Destroys '+effects.join(' and ')+' on '+target:'';
     },s=>{
       const text=s.trim();
       return /^destroys (?:any )?(?:(?:physical|magic) )?barriers?\b/i.test(text)&&!/\bmovement\b|\bphysical(?:\/magical)? spikes\b/i.test(text)||
         /^destroys (?:target's )?magic spikes(?: (?:on|of) (?:target|enemies within range|targets within range))?$/i.test(text);
     });
   }
   rewriteNativeSetting(baseline.ctbreak??0,action.ctbreak??0,'after',v=>v===1?'Cancels Ability Activation':'',
     s=>/^cancels ability activation(?: on hit)?$/i.test(s.trim()));
 }
 const hitTaken=workbenchHitTaken(action),nativeHitTaken=workbenchHitTaken(baseline||{});
 if(JSON.stringify(hitTaken)!==JSON.stringify(nativeHitTaken)){
   const phrase=hitTaken?'The more times self has taken damage, the higher the power (up to '+hitTaken.val1+' times)':'';
   const chunks=nativeDescriptionSegments(parts[0]||'');
   const matches=chunks.flatMap((row,i)=>/^(?:increases in Dmg according to own number of times having taken damage|the more (?:times self has taken damage|Dmg taken by self), the higher the power) \(up to \d+ times?\)$/i.test(row.text.trim())?[i]:[]);
   if(nativeHitTaken&&matches.length===1){chunks[matches[0]].text=phrase;parts[0]=nativeDescriptionJoin(chunks);}
   else if(!nativeHitTaken&&phrase)after.push(phrase);
   else if(nativeHitTaken)unresolved=true;
 }
 for(const [key,shape] of Object.entries(nativeDirectCounters)){
   const v=workbenchCounter(action,key),before=workbenchCounter(baseline||{},key);
   if(JSON.stringify(v)===JSON.stringify(before))continue;
   const phrase=v?shape.phrase+' (up to '+v.val1+(key==='debuffs'?' debuffs':key==='koAllies'?' allies':' times')+')':'';
   const chunks=nativeDescriptionSegments(parts[0]||''),matches=chunks.flatMap((row,i)=>shape.match.test(row.text.trim())?[i]:[]);
   if(before&&matches.length===1){chunks[matches[0]].text=phrase;parts[0]=nativeDescriptionJoin(chunks);}
   else if(!before&&phrase)after.push(phrase);
   else if(before)unresolved=true;
 }
 if((action.hp_bonus??0)!==(baseline?.hp_bonus??0)){
   if(action.hp_bonus>0&&!baseline?.hp_bonus){
     if(!/amount of own HP lost|the lower own HP, the higher/i.test(parts.join(' & ')))after.push('The lower own HP, the higher the Dmg');
   }else if(!action.hp_bonus&&baseline?.hp_bonus){
     const clauses=nativeDescriptionSegments(parts[0]||'');
     const matches=clauses.flatMap((row,i)=>/^(?:raises? Dmg according to amount of own HP lost|the lower own HP, the higher (?:the )?Dmg)$/i.test(row.text.trim())?[i]:[]);
     if(matches.length===1){clauses[matches[0]].text='';parts[0]=nativeDescriptionJoin(clauses);}else unresolved=true;
   }
 }
 const barrier=action.barrier;
 if(!barrier&&baseline?.barrier){
   const clauses=nativeDescriptionSegments(parts[0]||'');
   const matches=clauses.flatMap((row,i)=>/^(?:bestows?|puts up|grants?)\b[^.]*\bbarrier\b[^.]*\b(?:reduces|negates) (?:phys dmg|magic dmg|dmg)/i.test(row.text.trim())?[i]:[]);
   if(matches.length===1)clauses[matches[0]].text='';
   else unresolved=true;
   parts[0]=nativeDescriptionJoin(clauses);
 }
 if(barrier&&!same(barrier,baseline.barrier)){
   const channel={1:'Dmg',2:'Phys Dmg',3:'Magic Dmg'}[barrier.tar];
   const witness=nativeHitBarrierOptions(baseline).find(o=>conditionValueKey(o.value)===conditionValueKey(barrier))||nativeHitBarrierOptions(baseline).find(o=>conditionValueKey(o.value)===conditionValueKey(baseline.barrier));
   const who=barrier.self===1||witness?.recipient==='Caster'||action.target===0&&/\bself\b/i.test(original)?'self':
     witness?.recipient==='Ability targets'||action.target===10?'allies within range':action.target===2?'selected ally':'';
   if(barrier.type===3&&channel&&who&&Number.isSafeInteger(barrier.val)&&barrier.val>0){
     const statement='Bestows a barrier on '+who+' that reduces '+channel+' ('+barrier.val+(barrier.val===1?' time)':' times)');
     if(baseline?.barrier){
       const clauses=nativeDescriptionSegments(parts[0]||'');
       const matches=clauses.flatMap((row,i)=>/^(?:bestows?|puts up|grants?)\b[^.]*\bbarrier\b[^.]*\b(?:reduces|negates) (?:phys dmg|magic dmg|dmg)/i.test(row.text.trim())?[i]:[]);
       if(matches.length===1){clauses[matches[0]].text=statement;parts[0]=nativeDescriptionJoin(clauses);}
       else unresolved=true;
     }else after.push(statement);
   }else unresolved=true;
 }
 parts[0]=mergePairedRecipientClauses(action,rows,before,after,deferred,parts[0],baseline,baseRows);
 const lower=s=>/^[A-Z]{2}/.test(s)?s:s.charAt(0).toLowerCase()+s.slice(1);
 const originalSequence=parts.join(' & ');
 const separator=nativeDescriptionSegments(originalSequence).findIndex(s=>/^, then /i.test(s.separator));
 const originalParts=nativeDescriptionSegments(originalSequence);
 let prose=originalSequence;
 if(before.length){
   if(separator>0){
     const first=nativeDescriptionJoin(originalParts.slice(0,separator));
     prose=first+' & '+before.map(lower).join(' & ')+', then '+lower(nativeDescriptionJoin(originalParts.slice(separator)));
   }else prose=[before[0],...before.slice(1).map(lower)].join(' & ')+(originalSequence?', then '+lower(originalSequence):'');
 }
 if(after.length){
   const clauses=nativeDescriptionSegments(prose);
   const late=clauses.findIndex((s,i)=>i>0&&s.separator===' & '&&/\bafter reviving (?:with|via) Reraise\b/i.test(s.text)&&
     clauses.slice(i).every(x=>/\bafter reviving (?:with|via) Reraise\b/i.test(x.text)));
   if(late!==-1)clauses.splice(late,0,...after.map(text=>({text,separator:' & ',generated:true})));
   prose=late===-1?prose+' & '+after.map(lower).join(' & '):nativeDescriptionJoin(clauses);
 }
 if(deferred.length)prose+=' & '+deferred.map(lower).join(' & ');
 prose=prose.replace(/^\s*&\s*/,'');
 if(!prose)prose=lanes.some(lane=>rows[lane].length)?'See Ability Effects for the current TEST effects':'No remaining effects';
 onUnresolved?.(unresolved);
 return prose.charAt(0).toUpperCase()+prose.slice(1)+'.';
}
function workbenchDescriptionRevival(id,raw,material){
 if(raw.type1!==515||raw.calc1!==30||raw.timing!==2||raw.chktiming!==0||raw.chktgt!==0||
    raw.rate!==200||raw.conds?.length||raw.continues?.length||effectLanes({raw}).length!==1||!raw.id1)return null;
 const made=Object.values(copies).find(c=>c.iname===id&&c.source.startsWith('Buff:'));
 const source=data.records[made?.source||'Buff:'+id],nativeChild=source?.raw.id1;
 const childCopy=Object.values(copies).find(c=>c.iname===raw.id1&&c.source==='Skill:'+nativeChild);
 if(!nativeChild||!(nativeChild===raw.id1||childCopy))return null;
 const hasWitness=(source.incoming||[]).some(key=>{
   const r=data.records[key],text=r?.table==='Skill'?exactRecordText(r,'Expr'):'';
   return /\b(?:after reviving (?:with|via) Reraise|when revived with Reraise|upon Reraise)\b/i.test(text||'');
 });
 if(!hasWitness)return null;
 const child=material?.['Skill:'+raw.id1]||data.records['Skill:'+nativeChild]?.raw;
 if(!child||child.type!==1||child.timing!==0||child.target!==0)return null;
 const parts=[],witness=[];
 for(const lane of ['s_buffs','t_buffs'])for(const bid of child[lane]||[]){
   const childRaw=material?.['Buff:'+bid]||data.records['Buff:'+bid]?.raw;
   if(!childRaw||childRaw.timing!==2||childRaw.id1||material?.['BuffCustomCondition:'+bid]||data.records['BuffCustomCondition:'+bid])return null;
   const effect=nativeSimpleDescriptionEffect({...child,range_l:0},childRaw,lane)||nativeCompoundDescriptionEffect({...child,range_l:0},childRaw,lane);
   if(!effect)return null;
   parts.push(effect);const {iname,...shape}=childRaw;witness.push(shape);
 }
 if(!parts.length)return null;
 const first=parts[0],head=first.group?.[0],tail=first.group?.[2];
 const text=head&&parts.every(x=>x.group?.[0]===head&&x.group?.[2]===tail)
   ?head+parts.map(x=>x.group[1]).join('/')+tail
   :parts.map((x,i)=>i?x.clause.charAt(0).toLowerCase()+x.clause.slice(1):x.clause).join(' and ');
 return {text:text.replace(/\b(raises|lowers|recovers) own /gi,'$1 ')+' after reviving with Reraise',witness};
}
function workbenchLinkedCondition(action,id,material){
 for(const strength of action?.strength||[]){
   const ext=material?.['SkillExc:'+strength.exc]||data.records['SkillExc:'+strength.exc]?.raw;
   if(!ext?.strcnd?.length||!ext.targetBuff?.some(b=>b.iname===id))continue;
   const [cond]=ext.strcnd;
   const haste=strength.type===100&&strength.formula===5&&strength.dst===21&&strength.calc===0&&
     ext.strcnd.length===1&&cond.tar===1&&cond.type===95&&cond.calc===4;
   return {haste,text:haste?'while Haste is active':'Linked condition'};
 }
 return null;
}
function workbenchDescriptionBuff(id,material,action){
 const row=material?.['Buff:'+id]||data.records['Buff:'+id]?.raw||data.nativeDispelLaneSources?.[id]?.raw||healingCleanseRaw(id)||healingWindNativeBuff(id);
 const conditional=material?.['BuffCustomCondition:'+id]||data.records['BuffCustomCondition:'+id];
 if(!row)return row;
 const linked=workbenchLinkedCondition(action,id,material);
 if(conditional||linked)return {...row,$descriptionConditional:true,...(linked?{$descriptionSkillCondition:linked}:{})};
 const childSkill=row.id1&&material?.['Skill:'+row.id1];
 if(childSkill&&row.type1===514&&row.calc1===30&&!row.type2){
   const title=linkedSkillTitle(materialSources.get(childSkill),childSkill,material);
   if(title&&!/[{}]/.test(title)){
     const text=title.replace(/when Below (\d+)% HP/i,'when HP falls below $1%')
       .replace(/\b(AGI|ATK|MAG|DEF|SPR|DEX|Luck) Up\b/g,'raises $1')
       .replace(/\bHP Absorb\b/g,'bestows absorption of a portion of HP Dmg dealt');
     const count=row.val11??row.val1;
     return {...row,$descriptionTrigger:text+' when taking damage'+(count>0?' ('+count+(count===1?' time)':' times)'):'')};
   }
 }
 const revival=workbenchDescriptionRevival(id,row,material);
 if(revival)return {...row,$descriptionRevival:revival};
 const child=row.id1&&(material?.['Buff:'+row.id1]||data.records['Buff:'+row.id1]?.raw);
 const seal=workbenchDescriptionAttackSeal(row,child);
 return seal?{...row,$descriptionAttackSeal:seal}:row;
}
function mountEffectiveAbilityCard(disclosure,body,copy,entry,material,byIname){
 const k=entry.assignedCopy||formRecord(entry.key),c=copies[k],action=c&&material?.['Skill:'+c.iname];
 if(!action){mountDossierAbilityDetail(disclosure,body,copy,entry.r);return;}
 if(c?.externalSkillFor?.upgradeBase)entry={...entry,r:sourceFor(k)};
 const cast=protectiveCastChoice(entry.r,k);
 copy.append(el('h4','Ability description','dossier-detail-label'));
 const desc=entry.r.fields.find(f=>f.kind==='text'&&f.path[1]?.endsWith('Expr'));
 const hasTextChange=desc&&forkValue(unit,k,desc)!==desc.before;
 const damage=workbenchDamageModifier(action);
 const originalWording=exactRecordText(entry.r,'Expr')||'';
 let incomplete=false;
 const presentation=effectiveSkillPresentation(unit,k,entry.r,action,material,{onUnresolved:x=>{incomplete=x;}});
 const description=el('p',presentation.automatic,'record-description');
 description.dataset.automaticAbilityDescription='';
 copy.append(description);
 const extra=nativeAbilityMechanicFacts(action,originalWording).filter(([,kind])=>!['move-hit','native-hit-barrier'].includes(kind)&&!(kind==='stack-limit'&&/stackable up to/i.test(presentation.automatic))).map(([label])=>label);
 if(action.csbrk)extra.unshift('Destroy Magic Spikes: '+(barrierBreakNames[action.csbrk]||'recorded native type'));
 if(action.bbrk)extra.unshift('Barrier break: '+(barrierBreakNames[action.bbrk]||'recorded native type'));
 for(const [counter,shape] of Object.entries(nativeDirectCounters)){const value=workbenchCounter(action,counter);if(value)extra.push(shape.label+': '+(shape.per?'+'+value.rate1+' per (max '+value.val1+')':'up to +'+value.rate1+' / '+value.val1));}
 if(extra.length)copy.append(el('p',[...new Set(extra)].join(' · '),'sub'));
 if(incomplete)copy.append(el('small','Some changes have no verified wording. See Ability Effects for the exact behavior.','sub'));
 if(hasTextChange&&!presentation.mechanicallyEdited){
   const note=el('p',undefined,'record-description');
   note.append(el('strong','Custom ability text: '),document.createTextNode(displayEnglish(forkValue(unit,k,desc))));
   copy.append(note);
 }
 const info=el('div',undefined,'dossier-archive-report'),aim=el('div',undefined,'dossier-archive-aim');
 const effects=el('section',undefined,'ability-archive-effects');
 effects.setAttribute('aria-label','Ability effects');
 const head=el('header',undefined,'ability-archive-effects-heading');
 head.append(el('h4','Ability Effects'),el('span','TEST draft'));effects.append(head);
 if(action.target!=null){
   const meaning=targetMeaning({raw:action},'target',action.target);
   const recipients=el('p','Saved recipients · '+(meaning||'Native target '+action.target),'sub');
   recipients.dataset.savedTarget=String(action.target);
   effects.append(recipients);
 }
 const groups=new Map();
 for(const [lane,title] of [['s_buffs','Self'],['t_buffs','Target']]){
   for(const id of action[lane]||[]){
     const origin=sourceFor(byIname.get('Buff:'+id))||data.records['Buff:'+id];
     const raw=material['Buff:'+id]||origin?.raw||data.nativeDispelLaneSources?.[id]?.raw||healingCleanseRaw(id)||healingWindNativeBuff(id);
     if(!raw)continue;
     function listFor(timing){
       const key=timing+'|'+title;
       if(groups.has(key))return groups.get(key).list;
       const block=el('div',undefined,'ability-archive-effect-group'),tags=el('h5',undefined,'ability-effect-context'),list=el('ul');
       tags.append(el('span',timing,'attack-tag attack-tag-cast'),el('span',title,'attack-tag attack-tag-scope'));
       block.append(tags,list);groups.set(key,{block,list,timing});
       return list;
     }
     const common=()=>listFor(dossierTestEffectTiming(action,damage,raw));
     if(healingWindShellLink(unit,id)){common().append(el('li','Shell ('+raw.turn+' turns)','attack-tag ability-effect-chip'));continue;}
     const cleanse=healingCleanseSource(id);
     if(cleanse){common().append(el('li',cleanse.label,'attack-tag ability-effect-chip'));continue;}
     const dispel=nativeDispelBundle(raw);
     if(dispel){common().append(el('li',dispel,'attack-tag ability-effect-chip'));continue;}
     for(const n of effectLanes({raw})){
       const kind=effectValueSpec(raw['type'+n],raw['calc'+n]);
       const name=kind?.name||nativeOperationLabel(raw['type'+n],raw['calc'+n])||(origin?effectLaneName({...origin,raw},n):'')||nativeEffectFallbackName(raw['type'+n],raw['calc'+n]);
       let value=effectLaneDisplay(raw,n,{material})||name;
       value=value.startsWith(name)?value.slice(name.length).trim():value;
       if(raw['type'+n]===3&&raw['calc'+n]===20)value=value.replace(/^\d/,'−$&');
       const chip=el('li',undefined,'attack-tag ability-effect-chip');
       chip.append(el('span',name));if(value)chip.append(document.createTextNode(' '),el('strong',value));
       listFor(dossierTestEffectTiming(action,damage,raw,n)).append(chip);
     }
   }
 }
 const phaseOrder=['Passive','Before damage','Before resolution','On hit','On critical hit','On resolve','After reviving with Reraise','After revival','Recorded timing'];
 for(const group of [...groups.values()].sort((a,b)=>phaseOrder.indexOf(a.timing)-phaseOrder.indexOf(b.timing)))effects.append(group.block);

 const barrier=action.barrier, hitBarrier=barrier?.type===3&&[1,2,3].includes(barrier.tar)&&
   Number.isSafeInteger(barrier.val)&&barrier.val>0&&Number.isSafeInteger(barrier.ecut);
 if(hitBarrier){
   const block=el('div',undefined,'ability-archive-effect-group');
   const damageType={1:'All damage',2:'Physical damage',3:'Magic damage'}[barrier.tar];
   const proof=nativeHitBarrierOptions(entry.r.raw).find(o=>conditionValueKey(o.value)===conditionValueKey(barrier));
   const role=proof?.recipient==='Caster'?'caster':proof?.recipient==='Ability targets'?'affected allies':'Skill barrier';
   block.append(el('h5','On resolve · '+role,'ability-effect-context'),
     el('p',damageType+' barrier: '+barrier.ecut+'% reduction for '+barrier.val+' '+(barrier.val===1?'hit':'hits')+' at max rank.','sub'));
   effects.append(block);
 }
 if(!action.s_buffs?.length&&!action.t_buffs?.length&&!action.barrier)effects.append(el('p','No linked status or buff effects.','sub'));
 else if(action.barrier&&!hitBarrier)effects.append(el('p','This ability has a native Skill barrier. See Settings for its recorded fields.','sub'));
 info.append(effects,abilityPresentationReferences(entry.r));copy.append(info);body.append(aim);
 const param=new URLSearchParams({unit:unit.id,id:entry.r.id,revision:data.revision,
   rawTargeting:JSON.stringify(targetingPreviewSnapshot(action))});
 const draw=()=>{
   if(!aim.isConnected||!disclosure.open||aim.dataset.state==='pending'||aim.dataset.state==='ready')return;
   aim.dataset.state='pending';
   fetch(root+'/ability-detail?'+param).then(async r=>{
     if(!r.ok)throw Error('Preview unavailable');
     const part=await r.json();if(typeof part.aim!=='string')throw Error('Preview unavailable');
     if(!aim.isConnected)return;
     aim.innerHTML=part.aim;aim.dataset.state='ready';
     if(rawTargetingField(entry.r)){
       const title=aim.querySelector('h4');
       if(title)title.textContent='TEST targeting';
       inlineTargetingTuple(entry,k,action,aim,param);
     }
     body.classList.toggle('has-targeting',Boolean(part.aim));
   }).catch(()=>{if(aim.isConnected){aim.dataset.state='error';aim.textContent='This TEST targeting diagram is not available.';}});
 };
 disclosure.addEventListener('toggle',draw);
 if(disclosure.open)queueMicrotask(draw);
}

let recordDesk={unit:'',tab:'Abilities',key:'',query:''};

function nativeEffectUsage(id,{label='Used by: all Launcher abilities',openLocal}={}){
 const wrap=el('details'),title=el('summary',label),note=el('p','Direct ability links only: Self and Target. This does not include indirect uses or prove eligibility.','sub');
 const state=el('p','','sub'),results=el('ul'),pager=el('div',undefined,'bar');
 state.setAttribute('role','status');wrap.dataset.nativeEffectUsage=id;
 wrap.append(title,note,state,results,pager);
 let run=0,loaded=false;
 async function show(offset){
   const seq=++run;results.replaceChildren();pager.replaceChildren();state.textContent='Looking up direct Launcher references…';
   const args=new URLSearchParams({uses:id,offset:String(offset),revision:data.revision});
   try{
     const response=await fetch(root+'/template-search?'+args);
     if(!response.ok)throw Error('Read-only catalog unavailable');
     const page=await response.json();
     if(!wrap.isConnected||seq!==run)return;
     loaded=true;
     state.textContent=page.total?page.total+' '+(page.total===1?'ability':'abilities')+' · showing '+(offset+1)+'–'+(offset+page.rows.length):
       'No direct Launcher ability links for this effect.';
     for(const row of page.rows){
       const li=el('li'),details=el('details'),summary=el('summary',row.name||row.id);
       const role=row.mask===3?'Self + Target':row.mask===1?'Self':'Target';
       li.dataset.usageSkill=row.id;li.dataset.usageRole=role;
       details.append(summary,el('p',row.id+' · '+role,'sub'));
       if(row.description)details.append(el('p',displayEnglish(row.description),'record-description'));
       const metrics=Object.entries(row.fields).filter(([key])=>['count','cost_ap','cost_mp','range_l','range_h'].includes(key));
       if(metrics.length){
         const grid=el('dl');const labels={count:'Uses',cost_ap:'AP cost',cost_mp:'TP cost',range_l:'Range',range_h:'Range height'};
         for(const [k,val] of metrics)grid.append(el('dt',labels[k]),el('dd',String(val)));details.append(grid);
       }
       if(openLocal&&unit?.records.includes('Skill:'+row.id))details.append(button('Open in current unit editor',()=>openLocal('Skill:'+row.id)));
       else details.append(el('small','Launcher reference only.','sub'));
       li.append(details);results.append(li);
     }
     function pageBtn(text,where){return button(text,async()=>{await show(where);title.focus({preventScroll:true});});}
     if(offset)pager.append(pageBtn('Previous abilities',Math.max(0,offset-18)));
     if(page.next!==null)pager.append(pageBtn('More abilities',page.next));
   }catch{
     if(seq===run&&wrap.isConnected)state.textContent='Could not read direct Launcher references. Close and reopen to retry.';
   }
 }
 wrap.addEventListener('toggle',()=>{if(wrap.open&&!loaded)show(0);});
 return wrap;
}
// Exact direct links from the materialized TEST graph, not from visible cards or the Launcher use counts.
function workbenchDirectTestEdges(u,material){
 if(!u||!material)return [];
 const owned=new Map(Object.entries(copies).filter(([,c])=>c.unit===u.id).map(([k,c])=>[sourceFor(k)?.table+':'+c.iname,c.source]));
 const edges=new Map();
 const add=(from,target,id,path)=>{
   if(typeof id!=='string'||!id||id.includes(':'))return;
   const to=target+':'+id;
   const key=fieldsKey([from,to,path]);if(!edges.has(key))edges.set(key,{from,to,path});
 };
 for(const [from,raw] of Object.entries(material)){
   const table=from.split(':')[0],source=data.records[owned.get(from)];
   for(const f of source?.fields||[]){
     if(f.kind!=='reference'||!f.target)continue;
     const id=f.path.reduce((x,k)=>x?.[k],raw);add(from,f.target,id,f.path);
   }
   if(table==='Unit')add(from,'Artifact',raw.trust,['trust']);
   if(table==='Skill'){
     for(const lane of ['s_buffs','t_buffs'])
       for(const [i,id] of (raw[lane]||[]).entries())add(from,'Buff',id,[lane,i]);
     for(const [i,pair] of (raw.replace||[]).entries())for(const field of ['skill_base','skill_after'])
       add(from,'Skill',pair[field],['replace',i,field]);
   }else if(table==='Artifact'){
     for(const [field,values] of Object.entries(raw)){
       if(!/^skl[1-6]$/.test(field))continue;
       for(const [i,id] of (Array.isArray(values)?values:[values]).entries())add(from,'Skill',id,Array.isArray(values)?[field,i]:[field]);
     }
   }else if(table==='Buff'){
     for(const n of effectLanes({raw})){
       const field='id'+n,id=raw[field];
       if(typeof id==='string'&&(material['SkillExc:'+id]||data.records['SkillExc:'+id]))add(from,'SkillExc',id,[field]);
     }
     if(material['BuffCustomCondition:'+raw.iname])add(from,'BuffCustomCondition',raw.iname,['condition companion']);
   }
 }
 return [...edges.values()];
}
function workbenchTestRelationships(u,record,direction){
 if(!variants[u.id])return {rows:[],held:false};
 const material=materializeFullFork(u);
 if(!material)return {rows:[],held:true};
 const targets=new Set([record]);
 for(const [k,c] of Object.entries(copies))if(c.unit===u.id&&c.source===record&&sourceFor(k))
   targets.add(sourceFor(k).table+':'+c.iname);
 return {rows:workbenchDirectTestEdges(u,material).filter(edge=>targets.has(direction==='outgoing'?edge.from:edge.to)),held:false};
}
function workbenchRecordRelationships(record,{template=false,openLocal,direction='incoming'}={}){
 const wrap=el('details'),title=el('summary',template?'Source template relationships':'Launcher relationships');
 const tools=el('div',undefined,'bar'),state=el('p','','sub'),results=el('ul'),pager=el('div',undefined,'bar');
 const intro=el('p','Exact original Launcher links. No indirect uses, draft assignments, or equipment eligibility are inferred.','sub');
 wrap.dataset.recordRelationships=record;state.setAttribute('role','status');
 const testPanel=el('section',undefined,'kit-panel test-relationship-links');
 testPanel.hidden=true;testPanel.setAttribute('aria-label','Direct TEST links');
 wrap.append(title,intro,tools,state,results,pager,testPanel);
 function renderTestLinks(position){
   testPanel.replaceChildren();testPanel.hidden=!unit||!variants[unit.id];
   if(testPanel.hidden)return;
   const {rows,held}=workbenchTestRelationships(unit,position.record,position.direction);
   testPanel.append(el('h4',position.direction==='incoming'?'Used by in this TEST unit':'Links out in this TEST unit'));
   if(held){testPanel.append(el('p','This TEST graph has unresolved links. Original Launcher links are shown separately.','sub'));return;}
   if(!rows.length){testPanel.append(el('p','No direct links for this record in the materialized TEST graph.','sub'));return;}
   const list=el('ul');testPanel.append(list);
   for(const edge of rows){
     const from=position.direction==='incoming'?edge.from:edge.to;
     const owned=Object.keys(copies).find(k=>copies[k].unit===unit.id&&sourceFor(k)?.table+':'+copies[k].iname===from);
     const row=el('li');row.dataset.testRelationFrom=edge.from;row.dataset.testRelationTo=edge.to;
     const record=sourceFor(owned||from),name=record?recordPresentation(record,unit).name:from;
     if(owned&&(record?.table==='Skill'||record?.table==='Buff'||record?.table==='Artifact')){
       const open=button(name+' (TEST)',()=>popupTestEditor(owned,open));row.append(open);
     }else if(openLocal&&unit.records.includes(from)){
       row.append(button(name,()=>openLocal(from)));
     }else row.append(el('strong',name+(owned?' (TEST)':'')));
     row.append(el('p',edge.path.join(' / ')+' · '+edge.from+' → '+edge.to,'sub'));list.append(row);
   }
 }

 let current={record,direction,offset:0},history=[],run=0,loaded=false;
 const cache=new Map();
 const spec=k=>{const i=k.indexOf(':');return {table:k.slice(0,i),id:k.slice(i+1)};};
 const children=()=>[...tools.querySelectorAll('button')];
 function select(next,focus){
   current=next;void show(focus);
 }
 async function show(focus){
   const seq=++run,position=current, before=spec(position.record);
   state.textContent='Looking up '+before.id+'.';
   results.replaceChildren();pager.replaceChildren();tools.replaceChildren();
   renderTestLinks(position);
   const back=button('Back to source record',()=>{
     const previous=history.pop();if(previous)select(previous,'row');
   });
   if(history.length)tools.append(back);
   for(const [direction,name] of [['incoming','Used by'],['outgoing','Links out']]){
     const b=button(name,()=>select({...position,direction,offset:0,focusKey:''},direction));
     b.dataset.relationshipDirection=direction;setPressed(b,position.direction===direction);tools.append(b);
   }
   try{
     const params=new URLSearchParams({record:position.record,direction:position.direction,offset:String(position.offset),revision:data.revision});
     const key=params.toString();
     let response=cache.get(key);
     if(!response){
       const found=await fetch(root+'/relationships?'+params);
       if(!found.ok)throw Error('No current relationship source');
       response=await found.json();cache.set(key,response);
     }
     if(!wrap.isConnected||seq!==run)return;
     loaded=true;
     const noun=position.direction==='outgoing'?'outgoing links':'direct uses';
     state.textContent=(response.name?response.name+' · ':'')+before.id+' · '+
       (response.total?response.total+' '+noun+' · showing '+(position.offset+1)+'–'+(position.offset+response.rows.length):'No '+noun+'.');
     for(const row of response.rows){
       const id=row.table+':'+row.id,li=el('li');
       const label=row.name&&row.name!==row.id?row.name:row.id;
       li.dataset.relationshipRecord=id;
       li.style.overflowWrap='anywhere';
       const edge=JSON.stringify([id,row.role,row.paths]);
       const inspect=button(label,()=>{
         history.push({...position,focusKey:edge});
         select({record:id,direction:position.direction==='incoming'?'outgoing':'incoming',offset:0},'back');
       });
       inspect.dataset.relationshipInspect=id;inspect.dataset.relationshipEdge=edge;
       li.append(inspect,el('p',row.role+' · '+row.table+':'+row.id,'sub'));
       const trace=el('details');trace.append(el('summary','Source fields'),el('p',row.paths.join(', '),'sub'));li.append(trace);
       if(openLocal&&unit?.records.includes(id)&&/^(Skill|Buff|BuffCustomCondition|SkillExc|Artifact):/.test(id)){
         const edit=button('Open in current unit editor',()=>openLocal(id));
         edit.dataset.relationshipOpenLocal=id;li.append(edit);
       }
       results.append(li);
     }
     const pageBtn=(label,offset)=>button(label,()=>select({...position,offset,focusKey:''},position.direction));
     if(position.offset)pager.append(pageBtn('Previous links',Math.max(0,position.offset-18)));
     if(response.next!==null)pager.append(pageBtn('More links',response.next));
     if(focus==='row')([...results.querySelectorAll('[data-relationship-inspect]')].find(x=>x.dataset.relationshipEdge===position.focusKey)||title).focus({preventScroll:true});
     else if(focus==='back'&&history.length)back.focus({preventScroll:true});
     else if(focus)children().find(x=>x.dataset.relationshipDirection===focus)?.focus({preventScroll:true});
   }catch{
     if(seq===run&&wrap.isConnected){loaded=false;state.textContent='Could not read exact Launcher links. Close and reopen to retry.';}
   }
 }
 wrap.addEventListener('toggle',()=>{if(wrap.open&&!loaded)void show();});
 return wrap;
}


function drawRecordDesk(parent){
 const u=unit,graph=forkGraph(u),rows=u.records.filter(k=>/^(Skill|Buff|BuffCustomCondition|SkillExc|Artifact):/.test(k));
 const families=unitDossierSourceRows(u).filter(r=>r.versions.length);
 const byVersion=new Map(families.flatMap(r=>[r.id,...r.versions].map(id=>['Skill:'+id,r])));
 if(recordDesk.unit!==u.id)recordDesk={unit:u.id,tab:'Abilities',key:'',query:''};
 const added=Object.entries(copies).filter(([k,c])=>c.unit===u.id&&isTestTarget(u,k)&&
   (Object.entries(copies).some(([owner,r])=>r.unit===u.id&&r.attachments?.some(a=>a.to===k)&&scanAttachments(u,owner).good.some(a=>a.to===k))||Object.values(draft).some(x=>x.unit===u.id&&x.after===k&&copies[x.key]?.source==='UnitAbilityBoard:'+u.id))).map(([k])=>k);
 const tabs=el('div',undefined,'bar');
 tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Record editor tables');
 const split=el('div'),index=el('section'),detail=el('section'),search=el('input'),list=el('div'),count=el('p','','sub');
 index.setAttribute('aria-label','Record list');detail.setAttribute('aria-label','Selected record editor');
 search.type='search';search.setAttribute('aria-label','Find a record');search.placeholder='Name or exact record ID';search.value=recordDesk.query;
 Object.assign(split.style,{display:'flex',flexWrap:'wrap',gap:'12px',alignItems:'flex-start'});
 Object.assign(index.style,{flex:'1 1 12rem',minWidth:'0'});Object.assign(detail.style,{flex:'3 1 23rem',minWidth:'0'});
 Object.assign(list.style,{display:'grid',gap:'2px',maxHeight:'52vh',overflow:'auto'});search.style.width='100%';
 const page=el('div',undefined,'bar');page.setAttribute('role','group');page.setAttribute('aria-label','Record navigation');
 let visibleKeys=[];
 const step=(offset)=>{const i=visibleKeys.indexOf(recordDesk.key);if(i>=0&&visibleKeys[i+offset])choose(visibleKeys[i+offset]);};
 const previous=button('Previous record',()=>step(-1)),next=button('Next record',()=>step(1));
 page.append(previous,next);
 index.append(search,count,page,list);split.append(index,detail);
 parent.append(tabs,el('p','Select a record to edit it here. Saving writes only to this unit’s TEST draft.','sub'),split);
 const category=r=>r?.table==='Skill'?'Abilities':r?.table==='Artifact'?'Items':'Effects';
 const name=k=>reviewRecordName(k,u);
 const canLeave=()=>detail.querySelector('[data-record-desk-host]')?.canLeave?.()!==false;
 parent.canLeaveRecordDesk=canLeave;
 function choose(k,focus='detail'){
   if(!sourceFor(k)||!canLeave())return false;
   const cat=category(sourceFor(k));
   if(cat!==recordDesk.tab){recordDesk.tab=cat;recordDesk.query='';search.value='';}
   recordDesk.key=k;drawTabs();drawList();drawDetail();
   if(focus==='list')list.querySelector('[aria-pressed="true"]')?.focus();
   else detail.querySelector('[data-record-desk-title]')?.focus({preventScroll:true});
   return true;
 }
 function drawTabs(){
   tabs.replaceChildren();
   for(const tab of ['Abilities','Effects','Items']){
     const b=button(tab,()=>{
       if(tab===recordDesk.tab||!canLeave())return;
       recordDesk.tab=tab;recordDesk.key='';recordDesk.query='';search.value='';drawTabs();drawList();drawDetail();search.focus();
     });setPressed(b,tab===recordDesk.tab);tabs.append(b);
   }
   for(const tab of ['Jobs','Skill Sets'])tabs.append(button(tab,()=>{if(canLeave())setKitSection(tab);}));
   if(recordDesk.tab==='Abilities'){
     const foreign=button('Import from another kit',()=>{if(canLeave())showCrossKitAbilityPicker(foreign);});tabs.append(foreign);
   }
 }
 function drawList(){
   const hits=[...rows,...added].filter(k=>{
      const r=sourceFor(k),family=byVersion.get(k),exactId=recordDesk.query.trim().toUpperCase()===r.id;
      if(family&&family.id!==r.id&&!exactId)return false;
      return category(r)===recordDesk.tab&&matchQuery([name(k),r.id,copies[k]?.iname,exactRecordText(r,'Expr'),
        ...(family?.versions||[]).map(id=>data.records['Skill:'+id]?.name)].join(' '),recordDesk.query);
   })
     .sort((a,b)=>name(a).localeCompare(name(b),'en')||a.localeCompare(b));
   visibleKeys=hits;
   const current=hits.indexOf(recordDesk.key);
   previous.disabled=current<1;next.disabled=current<0||current>=hits.length-1;
   list.replaceChildren();count.textContent=hits.length?hits.length+' records':'No matching records in this table.';
   for(const k of hits){
     const b=button(name(k),()=>choose(k));b.dataset.recordDeskKey=k;setPressed(b,recordDesk.key===k);
     b.style.textAlign='left';b.style.overflowWrap='anywhere';
     if(name(k)===recordTypeNames[sourceFor(k).table])b.append(el('small',' · '+sourceFor(k).id));
     list.append(b);
   }
 }
 function drawDetail(){
   detail.replaceChildren();
   const k=recordDesk.key,r=sourceFor(k);
   if(!r){detail.append(el('p','Choose a record to inspect or edit.','sub'));return;}
   const title=el('h3',name(k));title.dataset.recordDeskTitle='true';title.tabIndex=-1;
   const nav=el('div',undefined,'bar');detail.append(title,nav);
   const family=byVersion.get(k);
   if(family){
     const versions=el('details'),options=el('div',undefined,'bar');
     versions.append(el('summary','Show ability versions'),options);
     for(const [i,id] of [...family.versions,family.id].entries()){
       const ver='Skill:'+id;
       const label=versionRole(family,id,i)+': '+data.records[ver].name;
       const action=button(label,()=>choose(ver));setPressed(action,k===ver);options.append(action);
     }
     detail.append(versions);
   }
   const used=(r.incoming||[]).filter(x=>rows.includes(x)&&/^(Skill|Artifact):/.test(x));
   if(copies[k]?.externalFor)used.unshift(copies[k].externalFor.owner);
   const related=r.links.filter(x=>rows.includes(x));
   for(const link of [...new Set([...used,...related])]){
     const b=button((used.includes(link)?'Used by: ':'Linked: ')+name(link),()=>choose(link));b.dataset.recordDeskLink=link;nav.append(b);
   }
   if(r.table==='Skill'){
     const target=copies[k]?k:r.id,board='UnitAbilityBoard:'+u.id;
     if(verifiedTestSlotChoices(k,r).some(({f})=>kitEditVal(board,f)!==target)){
       const b=button('Assign to TEST slot',()=>{if(canLeave())showAssignAbilityToTest(k,r,b);});nav.append(b);
     }
     if(compatibleAbilityCopySlots(u,k,r).length){
       const copy=button('Copy, customize, and assign',()=>{if(canLeave())showCopyAbilityToTest(k,r,copy);});nav.append(copy);
     }
   }
   if(r.table==='Skill'&&u.records.includes('Skill:'+r.id)&&unit.id===u.id){
     const facts=el('details'),wrap=el('div'),effects=el('div');
     facts.open=true;
     facts.append(el('summary','Original targeting and effects'),el('p','Verified Launcher reference. Draft targeting edits are shown in the editor below.','sub'),wrap);
     wrap.append(effects);detail.append(facts);
     mountDossierAbilityDetail(facts,wrap,effects,r);
   }
   detail.append(workbenchRecordRelationships(r.table+':'+r.id,{template:Boolean(copies[k]),openLocal:choose}));
   if(r.table==='Artifact')workbenchEquipmentCard(detail,k,{dossier:true,relationships:false});
   if(!r.fields.length||!graph.has(copies[k]?.source||k)&&!isTestTarget(u,k)){
     detail.append(el('p','Reference only. This record is not directly editable for this TEST unit.','sub'));recordIntro(detail,r);return;
   }
   if(r.table==='Skill'){
     const edit=dossierPopupButton('Edit ability',k,{});edit.classList.add('primary');nav.prepend(edit);
     return;
   }
   const host=el('div');host.dataset.recordDeskHost='true';detail.append(host);
   popupTestEditor(k,list.querySelector('[aria-pressed="true"]'),{inlineHost:host,onLinked:choose});
 }
 list.addEventListener('keydown',event=>{
   const row=event.target.closest?.('[data-record-desk-key]');
   if(!row||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
   const index=visibleKeys.indexOf(row.dataset.recordDeskKey);
   const to={ArrowUp:index-1,ArrowDown:index+1,Home:0,End:visibleKeys.length-1}[event.key];
   if(to===undefined)return;
   event.preventDefault();
   if(visibleKeys[to]&&to!==index)choose(visibleKeys[to],'list');
 });
 search.oninput=()=>{recordDesk.query=search.value;drawList();};
 drawTabs();drawList();drawDetail();
}
function versionRole(entry,id,index=0){
 if(id===entry.id&&entry.versionRoute?.length&&entry.versionRoute.join(' + ')!=='EX')return entry.versionRoute.join(' + ')+' upgrade · active';
 return id===entry.id?(id.includes('_EC_')?'EX upgrade · active':'Latest upgrade · active'):index===0?'Base ability':'Earlier upgrade';
}
function workbenchTestTargeting(parent,u,entry,after){
 const original=targetingPreviewSnapshot(entry.r.raw),effective=targetingPreviewSnapshot(after);
 if(targetingPreviewKeys.every(key=>original[key]===effective[key]))return;
 const wrap=el('details'),title=el('summary','TEST targeting'),body=el('div',undefined,'dossier-archive-aim');
 wrap.dataset.testTargeting=entry.r.id;
 wrap.append(title,body);parent.append(wrap);
 let loading=false,ready=false;
 wrap.addEventListener('toggle',async()=>{
   if(!wrap.open||loading||ready)return;
   loading=true;body.textContent='Loading exact TEST targeting.';
   const query=new URLSearchParams({unit:u.id,id:entry.r.id,revision:data.revision,rawTargeting:JSON.stringify(effective)});
   try{
     const response=await fetch(root+'/ability-detail?'+query);
     if(!response.ok)throw Error('Unsupported targeting preview');
     const rendered=await response.json();
     if(!wrap.isConnected)return;
     if(!rendered.aim){body.textContent='No supported targeting diagram for this action.';ready=true;return;}
     body.innerHTML=rendered.aim;body.dataset.state='ready';ready=true;
   }catch{if(wrap.isConnected)body.textContent='This TEST targeting could not be rendered. The exact saved fields remain above.';}
   finally{loading=false;}
 });
}
function testDossierChanges(entry,material,byIname,{settingsOnly=false}={}){
 const k=entry.assignedCopy||formRecord(entry.key),c=copies[k],after=c&&material?.['Skill:'+c.iname];
 if(!after)return null;
 const source=entry.r.raw,panel=el('section',undefined,'panel unit-dossier-test-preview');
 panel.setAttribute('aria-label','Active TEST changes');
 const changes=[],currentEffects=[];
 if(conditionValueKey(workbenchCastShape(source))!==conditionValueKey(workbenchCastShape(after)))
   changes.push(['Cast timing',workbenchCastText(after)]);
 if((source.bbrk??0)!==(after.bbrk??0))changes.push(['Barrier break',barrierBreakNames[after.bbrk??0]]);
 if(source.line!==1&&after.line===1&&after.pierce===1)changes.push(['Piercing','Hits through targets']);
 const cast=protectiveCastChoice(entry.r,k);
 if(cast)changes.push(['Cast targeting','Range '+cast+'; one-tile Plus area on selected tile']);
 for(const f of entry.r.fields){
   if(f.path[0]===specialScalingPath){
     const before=JSON.parse(f.before),choice=f.choices.find(o=>{
       const shape=JSON.parse(o.value);
       return specialScalingKeys.every(k=>shape[k]===after[k])&&
         shape.eff_val===after.eff_val&&shape.eff_val1===after.eff_val1;
     });
     if(nativeSpecialScalingBases[after.atk_base]&&[...specialKeys,...specialRanks].some(k=>before[k]!==after[k]))
       changes.push([f.name,specialRankText(after)]);
     else if(choice&&!nativeSpecialScalingBases[after.atk_base]&&JSON.stringify(before)!==choice.value)changes.push([f.name,choice.label]);
     continue;
   }
   if(f.path[0]===damageElementPath){
     const value=workbenchElementValue(after);
     if(value!==f.before&&value!==null)changes.push([f.name,elementChoiceLabel(value)]);
     continue;
   }
   if(f.nativeAbilityPreset){
     const field=f.nativeAbilityPreset;
     if(conditionValueKey(nativeAbilityPresetShape(source,field))!==conditionValueKey(nativeAbilityPresetShape(after,field))){
       const choice=f.choices.find(o=>conditionValueKey(nativeAbilityPresetShape(JSON.parse(o.value),field))===conditionValueKey(nativeAbilityPresetShape(after,field)));
       changes.push([f.name,choice?.label||'Native setting changed']);
     }
     continue;
   }
   if(['ctbreak','csbrk'].includes(f.path[0])&&(source[f.path[0]]??0)!==(after[f.path[0]]??0)){
     changes.push([f.name,abilityChoiceText(entry.r,f,after[f.path[0]]??0)]);continue;
   }
   if(f.path[0]==='barrier'&&['ecut','val'].includes(f.path[1])){
     const value=after.barrier?.[f.path[1]];
     if(Number.isSafeInteger(value)&&value!==f.before)changes.push([f.name,String(value)+(f.path[1]==='ecut'?'%':'')]);
     continue;
   }
   if(f.path.length!==1||!abilityCardNumericKeys.has(f.path[0])&&!f.weight&&!['atk_formula','atk_base'].includes(f.path[0]))continue;
   const value=after[f.path[0]];
   if(nativeSpecialScalingBases[after.atk_base]&&specialRanks.includes(f.path[0]))continue;
   if(value===f.before||value===undefined)continue;
   const setting=abilityField(entry.r,f);
   const label=setting.powerOffset?(f.path[0]==='eff_val1'?'Damage modifier (max rank)':'Damage modifier (initial rank)'):setting.name;
   changes.push([label,reviewValue({path:f.path,before:f.before},entry.r,f,value,unit)]);
 }
 for(const [lane,label] of (settingsOnly?[]:[['s_buffs','Self effect'],['t_buffs','Target effect']])){
   const old=source[lane]||[],active=after[lane]||[];
   for(const [i,id] of active.entries()){
     const copyKey=byIname.get('Buff:'+id),origin=sourceFor(copyKey),raw=material?.['Buff:'+id];
     const changed=id!==old[i]&&!(origin&&origin.id===old[i]&&raw&&conditionValueKey({...raw,iname:origin.id})===conditionValueKey(origin.raw));
     const cleanse=healingCleanseSource(id);
     if(cleanse){
       currentEffects.push([label,healingCleanseLabel(cleanse)]);
       if(changed)changes.push(currentEffects.at(-1));
       continue;
     }
     const actual=origin||data.records['Buff:'+id];
     const copy=actual&&raw?raw:actual?.raw;
     if(!actual||!copy)continue;
     const values=effectLanes(actual).map(n=>effectLaneDisplay(copy,n,{material})||
       (effectLaneName(actual,n,copy['type'+n],copy['calc'+n])||'Effect slot '+n)+' (see source values)');
     const title=values.length?values.join(' / '):recordPresentation(actual).name;
     currentEffects.push([label,title]);
     if(changed)changes.push(currentEffects.at(-1));
   }
   if(active.length<old.length)changes.push(['Effects removed',String(old.length-active.length)]);
 }
 if(entry.assignedCopy)changes.unshift(['Assignment','Active TEST slot']);
 if(!changes.length)return null;
 panel.append(el('h4','Active TEST ability'));
 const displayed=changes.filter(([label])=>!['Self effect','Target effect'].includes(label));
 const target=workbenchAttackTargetLabel(entry.r,after.target);
 if(target&&!displayed.some(([label])=>label==='Targeting'))displayed.unshift(['Targeting',target]);
 const f=entry.r.fields.find(f=>f.kind==='text'&&f.path[1]?.endsWith('Expr'));
 if(f&&forkValue(unit,k,f)!==f.before)panel.append(el('p',displayEnglish(forkValue(unit,k,f)),'record-description'));
 const dl=el('dl',undefined,'unit-fields');
 for(const [label,value] of [...displayed,...currentEffects]){const row=el('div');row.append(el('dt',label),el('dd',value));dl.append(row);}
 panel.append(dl);
 workbenchTestTargeting(panel,unit,entry,after);
 renderWorkbenchHealingComparison(panel,unit,entry,material);
 return panel;
}
function unitEditorDossier(root){
 const src='Unit:'+unit.id,record=data.records[src];
 const hasDraft=Boolean(variants[unit.id]),showTest=hasDraft&&dossierDisplayMode.get(unit.id)!=='original';
 const jobs=jobSlots(unit,{drafted:showTest});
 const material=showTest&&materializeFullFork(unit);
 const copiedByIname=new Map(Object.entries(copies).filter(([,c])=>c.unit===unit.id).map(([k,c])=>[sourceFor(k)?.table+':'+c.iname,k]));
 const rows=unitDossierSourceRows(unit,material,copiedByIname,showTest);
 if(material){
   const seen=new Set(rows.flatMap(x=>[x.key,...x.versions.map(id=>'Skill:'+id)]));
   for(const k of Object.keys(variants[unit.id].kit||{})){
     const r=data.records[k];if(r?.table!=='Skill'||seen.has(k)||![1,2].includes(r.raw.slot)||(!r.raw.s_buffs?.length&&!r.raw.t_buffs?.length))continue;
     const f=r.fields.find(f=>f.kind==='text'&&f.path[1]?.endsWith('Expr'));
     const candidate={key:k,id:r.id,r,group:0,tab:[2,3,5].includes(r.raw.eff_type)?'Active Abilities':'Buffs',description:f?kitVal(formRecord(k),f):'',additionalTest:true};
     if(testDossierChanges(candidate,material,copiedByIname))rows.push(candidate);
   }
   rows.sort((a,b)=>a.group-b.group);
 }
 const names=jobs.map(j=>sourceFor(j.key)?.name).map((n,i)=>n===jobs[i]?.id?'':n);
 const baseName=names[1]||names[0]||'Main Job';
 const groupLabels=[baseName,(names[2]||'Subjob 1')+' · Subjob',baseName+' · Subjob',(names[3]||'Subjob 2')+' · Subjob','Limit Break'];
 const dossier=el('div',undefined,'unit-dossier-editor');
 const left=el('aside',undefined,'unit-dossier-summary'),right=el('section',undefined,'unit-dossier-inspector');
 dossier.append(left,right);root.append(dossier);
 const identity=el('section',undefined,'panel unit-dossier-identity'),hero=el('div',undefined,'unit-dossier-hero');
 const portrait=formationPortrait(unit);if(portrait)identity.append(portrait);
 const h=el('h2',unit.name);h.tabIndex=-1;hero.append(h,el('p',unit.variant,'sub'));
 const statsJump=dossierPopupButton('Edit TEST stats',src);
 const def=el('dl');
 for(const [name,val] of [['Main job',baseName],['Sub Job 1',names[2]],['Sub Job 2',names[3]]]){
   if(val)def.append(el('dt',name),el('dd',val));
 }
 hero.append(def);
 const id=copies[variants[unit.id]?.key]?.iname;
 hero.append(el('small',id?'TEST copy ready. Base record is read-only.':'No TEST copy yet. First edit creates one.','sub'));
 const fork=fullForkStats(unit);
 if(fork&&!fork.missing.length)hero.append(el('strong',effectiveTestUnitName(unit)+' · Lv. 140','tag'),el('small',fork.count+' separate records · shared subjobs unchanged','sub'));
 else if(id)hero.append(button('Review existing TEST draft',()=>$('#reviewTab').click()),
   el('small','This saved draft is kept as-is. Review shows its edits and any links that need attention.','sub'));
 else hero.append(button('Create TEST unit',makeDossierFork));
 if(id){const technical=el('details');technical.append(el('summary','TEST ID'),el('code',id));hero.append(technical);}
 hero.append(workbenchRecordRelationships(src,{direction:'outgoing',template:showTest}));
 identity.append(hero);left.append(identity);
 const stats=el('section',undefined,'panel unit-dossier-base'),cap=el('div',undefined,'head unit-dossier-section-heading');
 cap.append(el('h3','Base Stats'),statsJump);stats.append(cap,
  el('p','Lv. 140 reference with job bonuses where verified. Board, Dream and loadout are separate.','sub'));
 const ledger=el('dl',undefined,'unit-dossier-stat-grid');
 for(const stat of ['hp','spd','mp','dex','ap','luk','atk','mag','def','mnd']){
   const n=baseJobSubtotal(src,stat,false);
   const v=el('div');v.append(el('dt',sourceStatName(stat)),el('dd',Number.isFinite(n)?sourceNumber(n):'—'));
   const edited=showTest&&fork&&!fork.missing.length?baseJobSubtotal(formRecord(src),stat,true):null;
   if(Number.isFinite(edited)&&edited!==n)v.append(el('small','TEST '+sourceNumber(edited),'tag'));
   ledger.append(v);
 }
 stats.append(ledger);left.append(stats);
 const ma=el('section',undefined,'panel unit-dossier-masteries');
 ma.append(el('h3','Master Ability & Enhancements'));
 for(const entry of masteryAssignments().slice().reverse()){
   const ref=showTest?entry.key:entry.original,r=sourceFor(ref);if(!r)continue;
   const block=el('details'),heading=el('summary','Master Ability '+entry.rank);
   block.dataset.masteryRank=String(entry.rank);
   block.open=!ma.querySelector('details');block.append(heading);
   renderProgressionWording(block,unit,ref,r,{test:showTest,stats:true});
   block.append(dossierPopupButton('Open Master Ability '+entry.rank+' in TEST editor',ref));
   ma.append(block);
 }
 ma.append(button('View Dream Enhancement',()=>setKitSection('Dream')));
 left.append(ma);
 const controls=el('div',undefined,'unit-dossier-controls'),filter=el('input');filter.type='search';filter.value=dossierQuery;
 filter.placeholder='Find an ability or effect';filter.setAttribute('aria-label','Search unit dossier');
 const tabs=el('div',undefined,'unit-dossier-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Unit dossier categories');
 tabs.style.gridTemplateColumns='repeat(auto-fit,minmax(min(100%,6.4rem),1fr))';
 const scope=el('p',showTest?'Viewing TEST kit · unchanged abilities use original records.':'Viewing original kit · edits are saved separately to TEST.','sub');
 scope.setAttribute('role','status');
 const modeBar=el('div',undefined,'bar dossier-kit-mode');modeBar.setAttribute('role','group');modeBar.setAttribute('aria-label','Kit being viewed');
 for(const [mode,label] of [['original','Original kit'],['test','TEST kit']]){
   const pick=button(label,()=>{
     if(mode==='test'&&!hasDraft)return;
     if(dossierTab==='Record editor'&&panel.canLeaveRecordDesk?.()===false)return;
     dossierDisplayMode.set(unit.id,mode);paint();
     document.querySelector('.dossier-kit-mode [aria-pressed="true"]')?.focus({preventScroll:true});
   });
   pick.disabled=mode==='test'&&!hasDraft;setPressed(pick,mode===(showTest?'test':'original'));modeBar.append(pick);
 }
 const panel=el('section',undefined,'panel unit-dossier-kit');panel.setAttribute('aria-label','Grouped unit abilities');
 controls.append(modeBar,scope,filter,tabs);right.append(controls,panel);
 const gear=unit.tmr&&data.records['Artifact:'+unit.tmr];
 const findRow=(r)=>{
   const intent=privateRecoveryQuery(normalize(dossierQuery));
   if(intent){
     const tag=data.recoverySearch?.Skill?.[r.r.id]?.[intent.tag];
     return Boolean(tag&&intent.words.every(word=>normalize([tag,r.r.name,unit.name].join(' ')).includes(word)));
   }
   return matchQuery([r.displayName,r.r.name,r.description,...r.r.links.map(k=>data.records[k]?.name)].join(' '),dossierQuery);
 };
 function draw(){
   tabs.replaceChildren();panel.replaceChildren();
   // Groups 1 and 3 are inherited subjobs. Group 2 is the unit's own
   // main job in its subjob slot, not an inherited subjob.
   const matches=rows.filter(r=>(!hideSubjobs||![1,3].includes(r.group))&&findRow(r));
   const equipment=gear&&!privateRecoveryQuery(normalize(dossierQuery))&&matchQuery(gear.name,dossierQuery)?gear:null;
   const count=tab=>tab==='Equipment'?Number(Boolean(equipment)):matches.filter(r=>r.tab===tab).length;
   if(dossierTab!=='Record editor'&&dossierQuery&&!count(dossierTab))dossierTab=dossierCategories.find(tab=>count(tab))||dossierTab;
   for(const name of dossierCategories){
     const b=button(name,()=>{if(dossierTab==='Record editor'&&panel.canLeaveRecordDesk?.()===false)return;dossierTab=name;draw();tabs.querySelector('[aria-pressed="true"]')?.focus();});
     setPressed(b,name===dossierTab);if(name!=='Equipment'&&name!=='Record editor')b.append(el('small',String(count(name))));tabs.append(b);
   }
   filter.hidden=dossierTab==='Record editor';
   if(dossierTab==='Record editor'){drawRecordDesk(panel);return;}
   if(dossierTab==='Equipment'){
     panel.append(el('h3','Trust Master Reward'));
     if(equipment){
       workbenchEquipmentCard(panel,'Artifact:'+equipment.id,{dossier:true,original:!showTest});
     }else panel.append(el('p','No matching native TMR.','sub'));
     return;
   }
   const shown=matches.filter(x=>x.tab===dossierTab);
   const cmds=el('div',undefined,'bar unit-dossier-expand');
   for(const [open,label] of [[true,'Expand all'],[false,'Collapse all']]){
     const control=button(label,()=>{for(const d of panel.querySelectorAll('.unit-dossier-ability'))d.open=open;});
     control.disabled=!shown.length;cmds.append(control);
   }
   const toggle=button(hideSubjobs?'Show subjob abilities':'Hide subjob abilities',()=>{
     setInheritedSubjobsHidden(!hideSubjobs);draw();panel.querySelector('[data-dossier-hide-subjobs]')?.focus({preventScroll:true});
   });
   toggle.dataset.dossierHideSubjobs='';
   toggle.title='Filters the two inherited subjobs. The main job stays visible when used as a subjob.';
   setPressed(toggle,hideSubjobs);cmds.append(toggle);panel.append(cmds);
   if(!shown.length){panel.append(el('p','No matching records in this category.','sub'));return;}
   let prior=-1,group=null;
   for(const entry of shown){
     if(entry.group!==prior){group=el('section',undefined,'unit-dossier-job-group');group.append(el('h3',groupLabels[entry.group]));panel.append(group);prior=entry.group;}
     const testPreview=material&&testDossierChanges(entry,material,copiedByIname);
     const a=el('details',undefined,'unit-dossier-ability');a.dataset.dossierSkill=entry.id;
     if(entry.assignedCopy)a.dataset.assignedTestAbility=entry.assignedCopy;
     const summary=el('summary',undefined,'unit-dossier-row');
     const rowTitle=el('span',undefined,'unit-dossier-row-title'),rowChips=unitDossierChips(entry,showTest,material);
     rowTitle.append(...rowChips.querySelectorAll('[data-chip="element"],[data-chip-placement="title"]'));
     const abilityName=el('strong',entry.id===record.raw.atkskl?'Normal Attack':entry.displayName||entry.r.name);
     if(testPreview){abilityName.dataset.testEdited='true';abilityName.style.color='#a5e5d4';abilityName.style.fontWeight='650';abilityName.title=entry.additionalTest?'Earlier ability version TEST edited':'TEST edited';abilityName.setAttribute('aria-label',abilityName.textContent+' · TEST edited');}
     rowTitle.append(abilityName);
     if(entry.versions?.length)rowTitle.append(el('small',versionRole(entry,entry.id),'tag'));

     summary.append(rowTitle,rowChips);
     if(entry.group===4)a.dataset.limitBreak='true';
     a.append(summary);
     const stamp=unit.id+':'+entry.id;
     a.open=dossierOpenAbilityCards.has(stamp);
     a.addEventListener('toggle',()=>{if(a.open)dossierOpenAbilityCards.add(stamp);else dossierOpenAbilityCards.delete(stamp);});
     const shared=!entry.assignedCopy&&([1,3].includes(entry.group)||!forkGraph(unit).has(entry.key));
     const actions=abilityCardActions(entry.assignedCopy||entry.key,{shared});
     if(actions.querySelector('button')){
       actions.classList.add('dossier-header-controls');Object.assign(actions.style,{margin:'0',padding:'0',flex:'0 0 auto',gap:'3px'});
       const edit=actions.querySelector('button');Object.assign(edit.style,{minHeight:'32px',padding:'4px 9px',whiteSpace:'nowrap'});
       if(matchMedia('(max-width:760px)').matches)edit.style.minHeight='44px';
       edit.addEventListener('click',e=>e.stopPropagation());summary.append(actions);a.classList.add('dossier-compact-header');
       if(!document.getElementById('dossier-compact-header-css')){
         const style=el('style');style.id='dossier-compact-header-css';style.textContent='.dossier-compact-header{container-type:inline-size}.dossier-compact-header>.unit-dossier-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,auto) auto 14px;grid-template-areas:"title metrics edit arrow";align-items:center;gap:5px 8px}.dossier-compact-header>.unit-dossier-row>.unit-dossier-row-title{grid-area:title;min-width:0}.dossier-compact-header>.unit-dossier-row>.unit-dossier-chips{grid-area:metrics;justify-self:end;min-width:0;flex-wrap:wrap}.dossier-compact-header>.unit-dossier-row>.dossier-header-controls{grid-area:edit;justify-self:end}.dossier-compact-header>.unit-dossier-row::after{grid-area:arrow;margin:0;justify-self:end;align-self:center}@container(max-width:640px){.dossier-compact-header>.unit-dossier-row{grid-template-columns:minmax(0,1fr) auto 14px;grid-template-areas:"title edit arrow" "metrics metrics metrics"}.dossier-compact-header>.unit-dossier-row>.unit-dossier-chips{justify-self:start}.dossier-compact-header>.unit-dossier-row>.unit-dossier-chips:empty{display:none}}';document.head.append(style);
       }
     }else a.append(actions);
     a.append(workbenchRecordRelationships('Skill:'+entry.id,{direction:'outgoing',template:Boolean(entry.assignedCopy)}));
     if(entry.versions?.length){
       const versions=el('details',undefined,'dossier-ability-versions');
       const edited=entry.versions.some(id=>copies[formRecord('Skill:'+id)]);
       versions.append(el('summary',edited?'Show ability versions · earlier TEST edit':'Show ability versions'));
       for(const [i,id] of entry.versions.entries()){
         const k='Skill:'+id,r=data.records[k],previous={id,key:k,r};
         const version=el('section',undefined,'panel');version.dataset.dossierSkill=id;
         version.append(el('h4',versionRole(entry,id,i)+': '+r.name));
         version.append(abilityCardActions(k,{shared:!forkGraph(unit).has(k)}));
         const active=material&&testDossierChanges(previous,material,copiedByIname);
         if(active)version.append(active);
         else{const original=exactRecordText(r,'Expr');if(original)version.append(el('p',displayEnglish(original),'record-description'));}
         versions.append(version);
       }
       a.append(versions);
     }
     const text=el('div',undefined,'unit-dossier-ability-body'),copy=el('div',undefined,'dossier-ability-copy');
     text.append(copy);a.append(text);
     const describe=host=>{
       host.append(el('h4','Ability description','dossier-detail-label'));
       const original=exactRecordText(entry.r,'Expr');
       host.append(el('p',(testPreview?original:entry.description)?displayEnglish(testPreview?original:entry.description):'No verified English description for this record.','record-description'));
     };
     if(testPreview){
       mountEffectiveAbilityCard(a,text,copy,entry,material,copiedByIname);
       const reference=el('details',undefined,'dossier-original-reference'),original=el('div',undefined,'unit-dossier-ability-body'),notes=el('div',undefined,'dossier-ability-copy');
       reference.append(el('summary','Original Launcher effects and targeting'),original);original.append(notes);a.append(reference);
       describe(notes);
       mountDossierAbilityDetail(reference,original,notes,entry.r);
     }else{describe(copy);mountDossierAbilityDetail(a,text,copy,entry.r);}
     group.append(a);
   }
 }
 filter.oninput=()=>{dossierQuery=filter.value;if(dossierTab!=='Record editor')draw();};
 draw();
}

let launcherCatalogKind='',launcherCatalogSort='relevance';
function drawLauncherEffectSearch(picks,pages,detail){
 let timer=0, abort=null, run=0;
 let viewRun=0;
 function values(parent,raw,extra=''){
   let plotted=false;
   const rawRow={raw};
   for(const n of effectLanes(rawRow)){
     const type=raw['type'+n],calc=raw['calc'+n],start=raw['val'+n],end=raw['val'+n+'1'];
     const spec=effectValueSpec(type,calc),haste=type===95&&calc===30;
     const numeric=(haste||spec?.suffix==='%')&&[start,end].every(v=>Number.isFinite(v)&&v>=0&&v<=100)&&start!==end;
     if(numeric){
       const name=haste?'Haste':spec.name,suffix=haste?'':'%',f=el('figure',undefined,'effect-rank-plot'),track=el('div',undefined,'effect-rank-track');
       track.setAttribute('aria-hidden','true');
       for(const [v,rank] of [[start,'initial'],[end,'max']]){const x=el('span');x.dataset.rankPoint=rank;x.style.left=v+'%';track.append(x);}
       const caption='Initial '+start+suffix+' → Max rank '+end+suffix+(haste?' · native values':'');
       f.setAttribute('aria-label',name+'. '+caption);f.append(el('figcaption',name),track,el('small',caption+' · display scale 0–100'+suffix,'sub'));parent.append(f);plotted=true;
     }else{
       const value=effectLaneDisplay(raw,n,{rankRange:true})||(haste&&Number.isFinite(end)?'Haste · max rank '+end:'');
       if(value){parent.append(el('p',value,'sub effect-catalog-value'));plotted=true;}
     }
   }
   if(!plotted&&extra)parent.append(el('p',extra,'sub'));
   return plotted||Boolean(extra);
 }
 async function openFamily(id,offset=0){
   const current=++viewRun;detail.replaceChildren(el('p','Loading mechanic variants.','sub'));
   try{
     const params=new URLSearchParams({catalog:'1',family:id,offset:String(offset),revision:data.revision});
     const response=await fetch(root+'/template-search?'+params);if(!response.ok)throw Error();
     const f=await response.json();if(current!==viewRun||!detail.isConnected)return;
     const heading=el('h2',f.name);heading.tabIndex=-1;
     detail.replaceChildren(heading,el('p',f.total+' distinct variants · '+f.sourceTotal+' Launcher records. Duration and conditions remain separate.','sub'));
     const rows=el('ul',undefined,'launcher-mechanic-variants');
     for(const row of f.rows){
       const item=el('li');item.append(button(row.values.map(v=>(v>0?'+':'')+v).join(' / ')+' · '+row.name,()=>open(row.id,'Effect',null,id)),
         el('small',[row.technical?'Quest-balancing source':null,Number.isFinite(row.turns)&&row.turns>0?row.turns+' turns':'No duration on this record',row.conditional?'Conditional':'No separate condition on this record',row.groupSize+' source record'+(row.groupSize===1?'':'s')].filter(Boolean).join(' · '),'sub'));
       rows.append(item);
     }
     detail.append(rows);
     const nav=el('div',undefined,'bar');if(offset)nav.append(button('Previous variants',()=>openFamily(id,Math.max(0,offset-18))));
     if(f.next!==null)nav.append(button('More variants',()=>openFamily(id,f.next)));if(nav.childElementCount)detail.append(nav);
     heading.focus({preventScroll:true});
   }catch{if(current===viewRun&&detail.isConnected)detail.replaceChildren(el('p','Could not load variants. Select the mechanic again to retry.','sub'));}
 }
 async function open(id,kind,matched=null,family=null){
   const run=++viewRun;detail.replaceChildren(el('p','Loading exact Launcher record.','sub'));
   try{
     const params=new URLSearchParams({catalog:'1',record:id,kind,revision:data.revision});
     const response=await fetch(root+'/template-search?'+params);
     if(!response.ok)throw Error();
     const row=await response.json();
     if(run!==viewRun||!detail.isConnected)return;
     detail.replaceChildren();
     const heading=el('h2',row.name);heading.tabIndex=-1;
     const idOnly=row.name===row.id||row.name==='Effect '+row.id;
     const naming=row.localized?'English Launcher name':idOnly?'Native ID only; no resolved English label':'Label derived from Launcher data';
     const provenance=el('p',row.kind+' · '+row.id+' · '+naming,'sub');
     provenance.dataset.catalogNameSource=row.localized?'english':idOnly?'native-id':'derived';
     detail.append(heading,provenance);
     if(family)detail.append(button('Back to mechanic variants',()=>openFamily(family)));
     if(matched&&matched!==row.id)detail.append(button('Show matched source '+matched,()=>open(matched,kind)));
     if(row.variants.length>1){
       const variants=el('details'),panel=el('div',undefined,'bar');
       variants.append(el('summary','Source variants · '+row.variants.length),panel);
       for(const [rid,name] of row.variants){
         const buttonNode=button(rid+(rid===row.representative?' · Default':''),()=>open(rid,row.kind));
         buttonNode.title=name||rid;setPressed(buttonNode,rid===row.id);panel.append(buttonNode);
       }
       if(row.id!==row.representative)variants.open=true;
       detail.append(variants);
     }
     if(row.text)detail.append(el('p',row.text,'record-description'));
     if(row.kind==='Ability'&&data.records['Skill:'+row.id]&&unit.records.includes('Skill:'+row.id)){
       const key='Skill:'+row.id,active=formRecord(key);
       detail.append(abilityCardActions(active,{shared:!forkGraph(unit).has(key)&&!isTestTarget(unit,active)}));
     }
     let hasValues=false;
     if(row.kind==='Effect'){
       const donor='Buff:'+row.id, receivers=openEffectReceivers(unit,donor);
       if(receivers.length){
         const canExport=receivers.some(route=>route.zipCandidate);
         const use=button(canExport?'Add separate effect to TEST ability':'Preview effect in TEST',()=>showAttachFromEffects(use,donor));
         detail.append(use,el('p',canExport?'Creates a separate TEST effect alongside the existing effects. ZIP candidates still go through Review validation.':
           'This effect can be previewed in the browser, but no receiving slot on this unit can export the attachment.','sub'));
       }else{
         const reason=el('p','Reference only for '+unit.name+': no open compatible TEST slot. This does not affect editing a record that is already attached.','note');
         reason.dataset.effectAttachUnavailable='true';detail.append(reason);
       }
       hasValues=values(detail,row.raw,row.facts);
       detail.append(nativeEffectUsage(row.id));
     }else if(row.effects.length){
       const list=el('section',undefined,'kit-panel');list.append(el('h3','Linked effects'));
       for(const entry of row.effects){
         const line=el('div',undefined,'effect-catalog-linked');
         line.append(button(entry.lane+' · '+entry.name,()=>open(entry.id,'Effect')));
         if(entry.raw)values(line,entry.raw,entry.summary);
         list.append(line);
       }
       detail.append(list);hasValues=true;
     }
     const exact=el('details');exact.append(el('summary','Exact Launcher record'),el('pre',JSON.stringify(row.raw,null,2)));detail.append(exact);
     if(!hasValues&&!row.text)exact.open=true;
     for(const b of picks.querySelectorAll('[data-full-effect]'))setPressed(b,b.dataset.fullEffect===row.id&&b.dataset.catalogKind===row.kind);
     heading.focus({preventScroll:true});
   }catch{if(run===viewRun&&detail.isConnected)detail.replaceChildren(el('p','Could not load this Launcher record. Select it again to retry.','sub'));}
 }
 const reset=()=>detail.replaceChildren(el('h2','Full Launcher'),el('p','All native abilities and effects. Equivalent records share one result; every source variant remains selectable.','sub'));
 reset();
 function search(query,offset=0,delay=110){
   clearTimeout(timer);abort?.abort();const current=++run;viewRun++;reset();
   const status=el('p','Searching Launcher effects.','sub');status.setAttribute('role','status');
   picks.replaceChildren(status);pages.replaceChildren();
   if(launcherEffectQuery(query).toLowerCase()==='barrier break'){
     const action=button('Barrier break · Skill setting',()=>{
       detail.replaceChildren(el('h2','Barrier break'),el('p','Choose an ability to edit its native barrier break setting. This does not add a Buff.'));
       for(const [key] of forkGraph(unit)){
         const r=data.records[key];
         if(r?.table!=='Skill'||!r.fields.some(f=>f.path[0]==='bbrk'))continue;
         const edit=button(recordPresentation(r,unit).name+' · '+r.id,()=>popupTestEditor(formRecord(key),edit,
           {focusEffects:true,initialEffect:{lane:'t_buffs',id:'barrier break'}}));
         edit.dataset.nativeSettingOwner=r.id;detail.append(edit);
       }
     });
     picks.append(action);
   }
   timer=setTimeout(async()=>{
     abort=new AbortController();
     try{
       const params=new URLSearchParams({q:launcherEffectQuery(query),catalog:'1',offset:String(offset),browse:'1',revision:data.revision,kind:launcherCatalogKind,sort:launcherCatalogSort});
       const response=await fetch(root+'/template-search?'+params,{signal:abort.signal});
       if(!response.ok)throw Error();
       const result=await response.json();
       if(!picks.isConnected||current!==run)return;
       status.textContent=result.total?result.total.toLocaleString()+' results · '+(offset+1)+'–'+(offset+result.rows.length):'No Launcher records match.';
       status.dataset.fullEffectCount=result.total;
       for(const row of result.rows){
         const b=button('',()=>row.kind==='Mechanic'?openFamily(row.id):open(row.id,row.kind,row.matched));b.dataset.fullEffect=row.id;b.dataset.catalogKind=row.kind;if(row.matched)b.dataset.catalogMatched=row.matched;
         b.append(el('strong',row.name),el('small',row.kind==='Mechanic'?row.groupSize+' variants · '+row.sourceCount+' source records':row.kind+(row.groupSize>1?' · '+row.groupSize+' source records':'')+' · '+row.id));
         setPressed(b,false);picks.append(b);
       }
       const prev=button('Previous',()=>search(query,Math.max(0,offset-18),0)),next=button('Next',()=>search(query,result.next,0));
       prev.disabled=offset===0;next.disabled=result.next===null;
       if(!prev.disabled||!next.disabled)pages.append(prev,next);
       if(offset)picks.querySelector('button')?.focus({preventScroll:true});
     }catch(error){if(error.name!=='AbortError'&&picks.isConnected&&run===current)status.textContent='Could not load Launcher effects. Change the query to retry.';}
   },delay);
 }
 return search;
}
function paintKit(){
 const root=$('#kit');root.replaceChildren();
 const nav=el('nav',undefined,'bar kit-nav');nav.setAttribute('aria-label','Kit editor sections');
 const overview=button('Unit',()=>setKitSection('Unit'));setPressed(overview,kitSection==='Unit');nav.append(overview);
 for(const [s,n] of kitSections){
   if(!kitRecords(s).length)continue;
   const b=button(s,()=>setKitSection(s));b.title=n;setPressed(b,kitSection===s);nav.append(b);
 }
 root.append(nav);
 if(matchMedia('(min-width:1100px)').matches)nav.append($('.toolbar .actions'));
 if(kitSection==='Unit'){unitEditorDossier(root);return;}
 if(kitSection==='Dream'&&directDreamSheet(root))return;
 if(kitSection==='Equipment'){directEquipmentSheet(root);return;}
 if(kitSection==='Board'){const k=validScope(unit,kitPick)&&sourceFor(kitPick)?.table==='UnitAbilityBoard'?kitPick:formRecord('UnitAbilityBoard:'+unit.id);const r=sourceFor(k);if(r&&boardShapeNav(root,k,r))return;}
 if(kitSection==='Skill Sets'){
   if(!skillAdvanced){const k=validScope(unit,kitPick)&&sourceFor(kitPick)?.table==='Unit'?kitPick:'Unit:'+unit.id;const r=sourceFor(k);if(r){directSkillAssignments(root,k,r);return;}}
   const bar=el('div',undefined,'bar');
   bar.append(button('Back to assigned slots',()=>{skillAdvanced=false;kitPick='';kitQuery='';paint();}));root.append(bar);
 }
 if(kitSection==='Jobs'){
   const toolbar=el('div',undefined,'bar job-toolbar');
   const toggle=button(jobAdvanced?'Back to assigned job slots':'Browse advanced job records',()=>{
     jobAdvanced=!jobAdvanced;kitPick='';kitFacet='';kitQuery='';paint();
   });toolbar.append(toggle);root.append(toolbar);
   if(!jobAdvanced){directJobSheet(root);return;}
 }
 if(kitSection==='Stats'&&!copies[kitPick]){
   const k='Unit:'+unit.id,r=sourceFor(k);
   if(r){directUnitSheet(root,k,r);return;}
 }
 const fullAbilities=kitSection==='Abilities',fullEffects=kitSection==='Effects';
 if(fullAbilities&&abilitySkillSetReturn?.unit===unit.id){
   const target=abilitySkillSetReturn.role;
   root.append(button('Back to '+target+' skill set',()=>{abilitySkillSetReturn=null;openAssignedSkillSet(target);}));
 }
 const layout=el('div',undefined,(fullAbilities||fullEffects)?'kit-grid ability-expanded':'grid kit-grid'),list=el('aside',undefined,'panel'),detail=el('article',undefined,'panel');detail.id='kitDetail';layout.append(list,detail);root.append(layout);
 const rows=kitRecords(kitSection);
 const families=fullAbilities?unitDossierSourceRows(unit).filter(r=>r.versions.length):[];
 const familyBySkill=new Map(families.flatMap(r=>[r.id,...r.versions].map(id=>[id,r])));
 const evolutionNodes=new Map();
 if(fullAbilities)for(const [,r] of rows){
   const pairs=r.raw.replace||[];
   if(pairs.length===1&&r.raw.slot===9&&familyBySkill.has(pairs[0].skill_after))
     evolutionNodes.set(r.id,familyBySkill.get(pairs[0].skill_after));
 }
 if(fullAbilities)rows.sort(([,a],[,b])=>abilityAbilityOrder(a)-abilityAbilityOrder(b)||recordPresentation(a).name.localeCompare(recordPresentation(b).name)||a.id.localeCompare(b.id));
 if(!rows.some(([k])=>k===kitPick)){
   kitPick=fullEffects?'':rows[0]?.[0]||'';
   if(fullEffects)effectTreePath=[];
 }

 const render=()=>{
   detail.replaceChildren();
   if(fullEffects&&allEffectsScope==='launcher')return;
   if(fullEffects&&allEffectsScope){
     detail.append(el('h2','Search all Workbench units'),el('p','Results show original Launcher records. Open a result to go to that unit’s kit.','sub'));
     return;
   }
   const r=sourceFor(kitPick);
   if(!r){
     if(fullEffects&&rows.length)detail.append(el('h2','Choose an effect'),el('p','Open an ability group, then select an effect to view or edit it.','sub'));
     else detail.append(el('p','No matching Launcher records for this unit.'));
     return;
   }
   if(fullEffects){
     const trace=el('div',undefined,'effect-record-trace');
     if(effectTreePath.length>1)trace.append(el('span',effectTreePath.slice(0,-1).map(k=>recordPresentation(sourceFor(k)).name).join(' › ')+' › '));
     const technical=el('details');technical.append(el('summary',copies[kitPick]?.iname?'TEST record ID':'Source record ID'),el('code',copies[kitPick]?.iname||r.id));trace.append(technical);detail.append(trace);
   }
   if(fullAbilities){
     const family=familyBySkill.get(r.id)||evolutionNodes.get(r.id);
     if(family){
       const versions=el('details',undefined,'kit-panel'),actions=el('div',undefined,'bar');
       versions.append(el('summary','Show ability versions'),actions);
       for(const [i,id] of [...family.versions,family.id].entries()){
         const label=versionRole(family,id,i)+': '+data.records['Skill:'+id].name;
         const node=button(label,()=>{kitPick='Skill:'+id;draw();render();detail.querySelector('h2')?.focus();});
         setPressed(node,id===r.id);actions.append(node);
       }
       for(const [id,ref] of evolutionNodes)if(ref===family)actions.append(button('Enhancement record',()=>{kitPick='Skill:'+id;draw();render();detail.querySelector('h2')?.focus();}));
       detail.append(versions);
     }
   }
   kitDetail(detail,kitPick,r);
   const info=el('details');info.append(el('summary','Exact Launcher record · read-only'),el('pre',JSON.stringify(r.raw,null,2)));detail.append(info);
 };
 const header=el('div',undefined,'kit-category-head'),label=el('div');
 label.append(el('h3',kitSection));
 if(fullEffects)label.append(el('p','Effect values, conditions, duration and ability links.','sub'));
 if(fullAbilities)label.append(el('p','Actions, assignments, targeting, and linked effects.','sub'));
 label.append(el('p',fullEffects&&allEffectsScope==='launcher'?'Native records · Full Launcher':fullEffects&&allEffectsScope?'Original records · All '+data.units.length+' units':rows.length+' records · '+unit.name,'sub'));header.append(label);list.append(header);
 const headingActions=fullEffects?el('div',undefined,'bar effect-heading-actions'):header;
 if(fullEffects){
   headingActions.setAttribute('role','group');headingActions.setAttribute('aria-label','Effects actions');header.append(headingActions);
   const attach=button('Add an effect to an ability',()=>showAttachFromEffects(attach));
   attach.disabled=!openEffectReceivers(unit).length;
   if(attach.disabled)attach.title='This unit has no open compatible TEST effect slots.';
   headingActions.append(attach);
 }
 if(fullAbilities||fullEffects){
   const hidden=fullEffects?hideSubjobEffects:hideSubjobs,kind=fullEffects?'effects':'abilities';
   const flip=button((hidden?'Show':'Hide')+' subjob '+kind,()=>{
     if(fullEffects)hideSubjobEffects=!hideSubjobEffects;else setInheritedSubjobsHidden(!hideSubjobs);
     paint();document.querySelector('.subjob-visibility-toggle')?.focus({preventScroll:true});
   });flip.className='subjob-visibility-toggle';setPressed(flip,hidden);if(fullEffects&&allEffectsScope)flip.hidden=true;headingActions.append(flip);
 }
 const search=el('input');search.type='search';search.value=kitQuery;search.placeholder='Filter within '+kitSection;search.setAttribute('aria-label','Filter '+kitSection+' records');
 const picks=el('div',undefined,'records'), pages=el('div',undefined,'bar list-tools');let page=0;
 if(fullEffects){
   const scopes=el('div',undefined,'bar effect-search-scopes');
   scopes.setAttribute('role','group');scopes.setAttribute('aria-label','Effects search scope');
   for(const [all,name] of [[false,'This unit'],['launcher','Full Launcher']]){
     const b=button(name,()=>{
       allEffectsScope=all;paint();$('#kit [aria-label="Filter Effects records"]')?.focus({preventScroll:true});
     });
     setPressed(b,all===allEffectsScope);scopes.append(b);
   }
   list.append(scopes);
   if(allEffectsScope==='launcher')search.placeholder='Find an ability or effect by name, behavior, or exact ID';
   else if(allEffectsScope)search.placeholder='Search abilities or effects across all units';
 }
 if(fullEffects&&allEffectsScope==='launcher'){
   search.maxLength=120;
   const fetchEffects=drawLauncherEffectSearch(picks,pages,detail);
   search.oninput=()=>{kitQuery=search.value;fetchEffects(kitQuery);};
   search.onkeydown=e=>{if(e.key==='Enter')picks.querySelector('button')?.click();};
   const kind=el('div',undefined,'bar launcher-kind-filter');kind.setAttribute('role','group');kind.setAttribute('aria-label','Launcher record type');
   for(const [value,label] of [['','All'],['Ability','Abilities'],['Effect','Effects']]){
     const b=button(label,()=>{
       launcherCatalogKind=value;
       for(const option of kind.querySelectorAll('button'))setPressed(option,option===b);
       fetchEffects(kitQuery,0,0);
     });
     setPressed(b,launcherCatalogKind===value);kind.append(b);
   }
   const sortLabel=el('label','Sort results'),sort=el('select');sort.setAttribute('aria-label','Sort results');sortLabel.append(sort);
   for(const [value,label] of [['relevance','Best match'],['az','A–Z']]){const o=el('option',label);o.value=value;sort.append(o);}
   sort.value=launcherCatalogSort;sort.onchange=()=>{launcherCatalogSort=sort.value;fetchEffects(kitQuery,0,0);};
   const filters=el('div',undefined,'bar launcher-sort-controls');filters.append(kind,sortLabel);
   list.append(search,filters,picks,pages);fetchEffects(kitQuery,0,0);
   return;
 }
 const abilityMobile=fullAbilities&&matchMedia('(max-width: 760px)').matches;
 const browse=abilityMobile?el('details',undefined,'ability-mobile-browser'):null;
 if(browse)browse.append(el('summary','Browse all '+rows.length+' abilities'));
 
 const draw=()=>{
  picks.replaceChildren();pages.replaceChildren();
  if(fullEffects&&allEffectsScope){
    const size=20,matches=allWorkbenchEffectMatches(kitQuery),n=new Set(matches.map(x=>x.u.id)).size;
    const summary=el('p',!normalize(kitQuery)?'Type an ability, effect, or unit name.':matches.length+' '+(matches.length===1?'match':'matches')+' across '+n+' '+(n===1?'unit':'units')+'.','sub');
    summary.setAttribute('role','status');summary.dataset.allEffectCount=matches.length;picks.append(summary);
    for(const item of matches.slice(page*size,(page+1)*size)){
      const b=button('',()=>openAllWorkbenchResult(item));
      b.dataset.allEffectUnit=item.u.id;b.dataset.allEffectRecord=item.key;
      b.append(el('strong',item.name),el('small',item.u.name+' · '+item.kind+(item.reason?' · '+item.reason:'')));
      picks.append(b);
    }
    const count=Math.ceil(matches.length/size);
    if(count>1){
      const prev=button('Previous',()=>{page--;draw();pages.querySelector('button:not([disabled])')?.focus();});
      const next=button('Next',()=>{page++;draw();pages.querySelector('button:not([disabled])')?.focus();});
      prev.disabled=page===0;next.disabled=page===count-1;
      pages.append(prev,el('span',(page+1)+' / '+count,'sub'),next);
    }
    if(normalize(kitQuery)&&!matches.length){
      const link=el('a','Search the full Workshop roster','sub');
      link.href='https://visions-workshop.compassionatebush5.chatgpt.site/search';link.target='_blank';link.rel='noopener noreferrer';
      picks.append(link);
    }
    return;
  }
  if(fullEffects){
   drawEffectTree(picks,rows,kitQuery,(k,trace)=>{
     kitPick=k;kitFacet='';effectTreePath=trace;for(const el of picks.querySelectorAll('[data-kit-record]'))setPressed(el,el.dataset.kitRecord===kitPick);
     render();detail.querySelector('h2')?.focus({preventScroll:true});
   });return;
  }
  const matches=rows.filter(([k,r])=>{
   const family=familyBySkill.get(r.id)||evolutionNodes.get(r.id);
   const exact=kitQuery.trim().toUpperCase()===r.id;
   if(fullAbilities&&!exact&&((copies[k]&&formRecord('Skill:'+r.id)===k)||(family&&family.id!==r.id)))return false;
   return matchQuery([recordPresentation(r).name,recordPresentation(r).description,r.id,r.table,
     ...(family?.versions||[]).map(id=>data.records['Skill:'+id]?.name),
     fullAbilities&&abilityUnlocks(r).limit?'Limit Break Limit Burst':''].join(' '),kitQuery);
  });
  if(fullAbilities){
   let prior=null,band=null;
   const {owners,routes}=nativeAbilityRoles(unit);
   const children=new Map(),nested=new Set(),visible=new Set(matches.map(([,r])=>r.id));
   for(const [key,r] of matches){
     if(copies[key]||abilityAbilityOrder(r)!==60)continue;
     for(const [parent,via] of owners.get(r.id)||[]){
       const owner=visible.has(parent)?parent:(familyBySkill.get(parent)||evolutionNodes.get(parent))?.id;
       if(!owner||owner===r.id||!visible.has(owner)||abilityAbilityOrder(data.records['Skill:'+owner])===60)continue;
       if(!children.has(owner))children.set(owner,new Map());
       children.get(owner).set(key,{r,via,parent});nested.add(key);
     }
   }
   for(const [k,r] of matches){
     if(nested.has(k))continue;
     const order=abilityAbilityOrder(r);
     if(order!==prior){band=el('div',undefined,'ability-catalog-band');const title=abilitySectionName(order);if(title)picks.append(el('h4',title));
       band.dataset.abilityGroup=String(order);
       if(order===50){band.style.display='grid';band.style.gridTemplateColumns='minmax(0,1fr)';}
       picks.append(band);prior=order;}
     const p=recordPresentation(r),family=familyBySkill.get(r.id);
     const b=button(p.name,()=>{kitPick=k;kitFacet='';if(browse)browse.open=false;draw();render();detail.querySelector('h2')?.focus({preventScroll:true});});
     if(family?.id===r.id)b.append(el('small',versionRole(family,r.id),'tag'));
     b.dataset.kitRecord=k;b.dataset.unlockOrder=order;b.title=p.description||p.context;setPressed(b,k===kitPick);b.append(abilityUnlockTags(r));
     if(routes.has(r.id))b.title=[b.title,...routes.get(r.id)].filter(Boolean).join(' · ');
     if(!children.has(r.id)){band.append(b);continue;}
     const cluster=el('div',undefined,'kit-panel'),links=el('details');
     cluster.dataset.abilityOwner=r.id;cluster.append(b,links);
     links.append(el('summary','Linked records · '+children.get(r.id).size));
     for(const [key,child] of children.get(r.id)){
       const link=button(recordPresentation(child.r).name,()=>{kitPick=key;kitFacet='';if(browse)browse.open=false;draw();render();detail.querySelector('h2')?.focus({preventScroll:true});});
       link.dataset.kitRecord=key;link.dataset.unlockOrder=order;
       link.title=child.parent+' → '+child.via+' → '+child.r.id;
       setPressed(link,key===kitPick);links.append(link);
       if(key===kitPick)links.open=true;
     }
     band.append(cluster);
   }
   pages.replaceChildren();if(!matches.length)picks.append(el('p','No matches.','sub'));return;
  }
  const size=12,count=Math.max(1,Math.ceil(matches.length/size));page=Math.min(page,count-1);
  for(const [k,r] of matches.slice(page*size,(page+1)*size)){
   const b=button(recordPresentation(r).name+draftIndexCaption(k),()=>{kitPick=k;kitFacet='';draw();render();detail.querySelector('h2')?.focus({preventScroll:true});});
   b.dataset.kitRecord=k;setPressed(b,kitPick===k);b.title=recordPresentation(r).description||recordPresentation(r).context;if(r.table==='Skill')b.append(el('small',skillGroup(r)));picks.append(b);
  }
  pages.replaceChildren();if(count>1){
   const prev=button('Previous',()=>{page--;draw()});prev.disabled=page===0;
   const next=button('Next',()=>{page++;draw()});next.disabled=page===count-1;pages.append(prev,el('span',(page+1)+' / '+count),next);
  }
  if(!matches.length)picks.append(el('p','No matches.','sub'));
 };
 search.oninput=()=>{kitQuery=search.value;page=0;draw();};search.onkeydown=e=>{if(e.key==='Enter')picks.querySelector('button')?.click();};
 if(browse){browse.append(search,picks,pages);list.append(browse);}else{if(rows.length>1)list.append(search);list.append(picks,pages);}
 const target=rows.findIndex(([k])=>k===kitPick);if(!kitQuery&&target>=0)page=Math.floor(target/12);
 draw();render();
}

(async()=>{
 try{
  const wanted=requestedUnits(),r=await fetch(root+'/data'+(wanted.length?'?units='+wanted.join(','):''));if(!r.ok)throw Error('Source data route unavailable');
  data=await r.json();for(const record of Object.values(data.crossKitEffects||{}))if(record.table==='Buff')registerBuffControls(record);
  for(const record of Object.values(data.records))if(record.table==='Job')record.fields.push(...workbenchNativeInheritedJobFields(data,record));registerHealingWindShellSource();registerNativeAbilityControls();if(!data.units?.length||data.units.filter(u=>u.series==='ff7').length!==5)throw Error('Expected the five verified FFVII variants');
  const q=new URLSearchParams(location.search);
  storeKey='workshop:tactician-ff7-draft:'+draftStorageRevision();
  if(q.has('pack')){
   const id=q.get('pack');
   if(!/^[a-f0-9-]{36}$/.test(id))throw Error('Invalid edit pack ID.');
   const stored=localStorage.getItem(editPackKey(id)),pack=JSON.parse(stored||'null');
   if(!pack||typeof pack.packTitle!=='string'||!pack.packTitle.trim())throw Error('Edit pack not found for this Launcher revision. General drafts were not opened.');
   await hydrateSavedOrdinaryArtifacts(pack);
   await hydrateSavedNativeBoardActions(pack);
   if(pack.projectRevision){
     if(pack.projectRevision!==data.revision)throw Error('Open with pinned Launcher '+pack.projectRevision);
     checkProjectState({draft:pack.draft,copies:pack.copies,variants:pack.variants,formation:pack.formation});
     for(const [stack,items] of [[undoStack,pack.history.undo],[redoStack,pack.history.redo]]){
       for(const snapshot of items){checkProjectState(snapshot);stack.push(JSON.stringify(snapshot));}
     }
   }
   activeEditPack={id,title:pack.packTitle,portable:Boolean(pack.projectRevision)};storeKey=editPackKey(id);packDraftStamp=stored;
  }
  if(!activeEditPack){let saved=null;try{saved=JSON.parse(localStorage.getItem(storeKey)||'null');}catch{}await hydrateSavedOrdinaryArtifacts(saved);await hydrateSavedNativeBoardActions(saved);}
  readDraft();mountPackControls();
  const target=data.units.find(u=>u.id===q.get('unit'))||(q.has('range')||q.has('review')?data.units.find(u=>u.id==='UN_FF7_P_TIFA'):data.units[0]);
  $('#source').textContent=data.source.replace('Tactician Launcher','Tactician’s Studio')+' · '+data.revision.slice(0,12)+' · original records read-only';
  $('#toggleIndex').onclick=()=>{setPhoneIndex(!phoneIndexOpen);if(phoneIndexOpen)$('#recordSearch').focus({preventScroll:true});};
  $('#recordSearch').oninput=()=>{resetRecordWindow();paintList()};
  $('#recordSearch').onkeydown=e=>{if(e.key==='Escape'&&e.target.value){e.target.value='';resetRecordWindow();paintList();}if(e.key==='Enter')$('#recordList button')?.click();};
  try{const last=sessionStorage.getItem(workbenchViewKey);if(workbenchViews.has(last))view=last;}catch{}
  if(q.has('range')||q.has('review'))view='editor';
  if(q.has('existing-test')){view='existing-test';existingTestID=q.get('existing-test')||'';}
  chooseUnit(target);if(phaseStatus)status(phaseStatus,true);
  try{const names=sessionStorage.getItem('workshop:project-units');if(names){sessionStorage.removeItem('workshop:project-units');status(names+' loaded. Choose Open project again.');}}catch{}
 }catch(error){$('#source').textContent='No verified Tactician source loaded. '+error.message;$('#editor').hidden=true;}
})();
