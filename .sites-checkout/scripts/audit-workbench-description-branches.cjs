const {chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
(async()=>{const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const page=await browser.newPage({acceptDownloads:false});
 const response=await page.goto(root);
 await page.waitForFunction(()=>typeof data!=='undefined'&&typeof nativeDescriptionEffect==='function'&&data.units?.length);
 const report=await page.evaluate(()=>{
  const inScope=new Set(data.units.flatMap(u=>u.records));
  const records=data.records,types=['Skill','Buff','SkillExc','BuffCustomCondition'];
  const absolute=(table,id)=>table+':'+id;
  function children(key){
   const r=records[key],raw=r?.raw;
   if(!raw)return [];
   const edges=[];
   const add=(path,to,scoped=true)=>{if(to)edges.push({path,to,scoped:scoped&&inScope.has(to)});};
   if(r.table==='Skill'){
     for(const lane of ['s_buffs','t_buffs'])
       for(const [i,id] of (raw[lane]||[]).entries())add(lane+'/'+i,absolute('Buff',id));
   }
   for(const f of r.fields||[]){
     if(f.kind!=='reference'||!types.includes(f.target)||typeof f.before!=='string'||!f.before)continue;
     if(r.table==='Skill'&&['s_buffs','t_buffs'].includes(f.path[0]))continue;
     add(f.path.join('/'),absolute(f.target,f.before));
   }
   if(r.table==='Buff'){
     const companion=absolute('BuffCustomCondition',r.id);
     if(records[companion])add('condition companion',companion);
     for(const n of effectLanes(r)){
       const id=raw['id'+n];
       if(typeof id!=='string'||!id||edges.some(e=>e.path==='id'+n))continue;
       const matches=types.map(t=>absolute(t,id)).filter(k=>records[k]);
       if(matches.length===1)add('id'+n,matches[0]);
       else add('id'+n,(matches.length?'Ambiguous:':'Unresolved:')+id,false);
     }
   }
   return edges;
  }
  const clauses=[],branchEdges=new Map(),nodes=new Set(),cycles=new Set(),unresolved=new Map(),groups={};
  function visit(key,parent,via,stack){
   if(!records[key]){
     unresolved.set(key,(unresolved.get(key)||0)+1);return;
   }
   if(stack.has(key)){cycles.add(parent+' → '+key);return;}
   if(nodes.has(key))return;
   nodes.add(key);stack.add(key);
   for(const e of children(key)){
     const name=key+'#'+e.path;
     branchEdges.set(name,{from:key,...e});
     visit(e.to,key,e.path,stack);
   }
   stack.delete(key);
  }
  let scoped=0,localized=0,unchangedFailures=0;
  for(const key of inScope){
   const r=records[key];if(r?.table!=='Skill')continue;
   scoped++;visit(key,'','',new Set());
   const action=r.raw,wording=exactRecordText(r,'Expr');
   if(wording){
    localized++;
    if(workbenchAbilityDescription(action,workbenchDescriptionBuff,{baseline:action,wording})!==displayEnglish(wording).trim())unchangedFailures++;
   }
   if(action.type!==1||action.timing!==0)continue;
   for(const e of children(key)){
    if(!/^[st]_buffs\//.test(e.path))continue;
    const id=e.to.split(':')[1],raw=workbenchDescriptionBuff(id),lane=e.path.split('/')[0];
    const tuple=raw?effectLanes({raw}).map(n=>raw['type'+n]+'/'+raw['calc'+n]):[];
    const generic=Boolean(nativeDescriptionEffect(action,raw,lane)),paired=Boolean(records['BuffCustomCondition:'+id]||raw?.conds?.length||raw?.continues?.length);
    const linked=Boolean(raw&&effectLanes({raw}).some(n=>raw['id'+n]));
    const category=generic?'generic direct prose':!raw?'unresolved Buff record':paired?'condition graph':linked?'linked effect graph':'needs dedicated direct prose or preserved original';
    groups[category]=(groups[category]||0)+1;
    clauses.push({skill:r.id,name:r.name,lane,slot:Number(e.path.split('/')[1])+1,buff:id,timing:raw?.timing??null,
       recipientCheck:raw?.chktgt??null,activationCheck:raw?.chktiming??null,tuple,category});
   }
  }
  return {units:data.units.length,pinned:data.revision,scoped,localized,unchangedFailures,nodes:nodes.size,
    groups,clauses,edges:[...branchEdges.values()],cycleBackEdges:[...cycles],unresolved:[...unresolved]};
 });
 if(report.unchangedFailures)throw Error('An unedited English description was changed.');
 console.log(JSON.stringify({revision:response.headers()['x-workshop-local-revision'],...report},null,2));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
