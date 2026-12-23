const a=require('node:assert/strict'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const ids={reaction:'SK_FF7_AERT_R_1',dual:'SK_NIER_N2TA_M_2',conditional:'SK_NIER_N2TB_01_P_1_EN',ward:'SK_FF7_AERT_S_4'};
const composed=process.env.WBTEST_CUSTOM_CLEANSE==='1';
const debuff=composed?'$customCleanseDebuffs':'BUFF_LB_FF9_DAGR_1',status=composed?'$customCleanseStatuses':'BUFF_LB_LW_FINA_02_1';
const click=(c,n)=>c.getByRole('button',{name:n,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:false});
 p.setDefaultTimeout(7000);const errors=[];p.on('pageerror',e=>errors.push(e.stack));const exports=[];await p.route(/review-zip|download/i,r=>{exports.push(r.request().url());return r.abort()});
 if(process.argv[2])await p.route(root+'/app.js',r=>r.fulfill({path:process.argv[2],contentType:'application/javascript'}));
 const loaded=await p.goto(root+'?unit=UN_FF7_P_AERT');
 await p.waitForFunction(()=>typeof data!=='undefined'&&data.records&&unit?.id);
 const catalog=await p.evaluate(()=>{
   const heals=Object.values(data.records).filter(r=>r.table==='Skill'&&directHealingLinks(r.raw).length);
   const entries=heals.map(r=>{
     const opts=healingCleanseField(r)?.cleanseOptions||[];
     const unit=data.units.find(u=>u.records.includes('Skill:'+r.id));
     return {id:r.id,unit:unit?.id,counts:[opts.filter(x=>x.family==='debuff').length,opts.filter(x=>x.family==='status').length]};
   });
   const raw=structuredClone(data.records['Skill:SK_LB_FF7_AERT'].raw);
   const future={id:'SK_SYNTHETIC_QA_NEW',raw:{...raw,iname:'SK_SYNTHETIC_QA_NEW'},fields:[]};
   registerHealingCleanse(future);
   const synthetic=healingCleanseField(future)?.cleanseOptions.map(x=>x.id);
   const nonheal={...future,raw:{...future.raw,t_buffs:[]},fields:[]};registerHealingCleanse(nonheal);
   return {units:data.units.length,entries,synthetic,negative:Boolean(healingCleanseField(nonheal))};
 });
 a.equal(catalog.units,11);a.equal(catalog.entries.length,15);
 a.ok(catalog.entries.every(e=>e.unit&&e.counts.every(c=>c>0)),JSON.stringify(catalog.entries));
 a.ok(catalog.synthetic.includes(debuff)&&catalog.synthetic.includes(status));a.equal(catalog.negative,false);
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable universal cleanse QA');
 await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);const pack=new URL(p.url()).searchParams.get('pack');
 for(const {id,unit} of catalog.entries){
   await p.goto(root+'?'+new URLSearchParams({unit,pack}));
   await p.waitForFunction(u=>typeof data!=='undefined'&&data.records&&window.document.readyState==='complete'&&window.document.querySelector('#kitTab')&&unit?.id===u,unit);
   const binding=await p.evaluate(id=>{
     const key='Skill:'+id,origin=document.querySelector('#kitTab');
     const nativeRows=forkGraph(unit).has(key)?[]:nativePanelChoices(unit,key);
     popupTestEditor(key,origin,{focusEffects:true,nativeRows});
     return {native:nativeRows.length,open:!!document.querySelector('dialog.test-edit-popup[open]')};
   },id);
   a.ok(binding.open,id+' could not open editor: '+JSON.stringify(binding));
   const d=p.locator('dialog[open]').last(),panel=d.getByRole('region',{name:'Cleansing effects'});
   await panel.getByRole('combobox',{name:'Cleanse debuffs',exact:true}).selectOption(debuff);
   await panel.getByRole('combobox',{name:'Cleanse statuses',exact:true}).selectOption(status);
   if(composed)for(const label of ['Poison','Curse','Stat debuffs','Magic damage taken up'])
     await panel.getByRole('checkbox',{name:label,exact:true}).check();
   if(id===ids.dual){
     await panel.getByRole('combobox',{name:'Cleanse statuses recipient',exact:true}).selectOption('s_buffs');
   }
   await panel.getByRole('combobox',{name:'Cleanse statuses timing',exact:true}).selectOption('2');
   if(binding.native)await d.getByRole('combobox',{name:/panel/i}).selectOption('0');
   await click(d,'Save to TEST');
   if(await d.isVisible())throw Error(id+': '+await d.locator('.test-edit-feedback').innerText());
   await p.reload();await p.waitForFunction(()=>typeof data!=='undefined'&&data.records&&unit?.id);
   const check=await p.evaluate(id=>{
     const key='Skill:'+id,src=data.records[key].raw,c=copies[variants[unit.id]?.kit[key]]||Object.values(copies).find(x=>x.unit===unit.id&&x.source===key&&x.externalSkillFor),m=materializeFullFork(unit);
     const action=m?.['Skill:'+c?.iname];
     if(!action)return null;
     return {unchanged:['type','timing','target','selfsel'].every(k=>action[k]===src[k]),
       base:['t_buffs','s_buffs'].every(lane=>(src[lane]||[]).every((x,i)=>action[lane]?.[i]===x)),
       added:['t_buffs','s_buffs'].flatMap(lane=>(action[lane]||[]).slice(src[lane]?.length||0).map(x=>[lane,m['Buff:'+x]]))};
   },id);
   a.ok(check&&check.unchanged&&check.base,id+' original lanes and trigger');
   a.equal(check.added.length,2,id);
   for(const [lane,buff] of check.added){
     a.ok(buff&&!([debuff,status].includes(buff.iname)),id+' owned');
     if(id===ids.conditional)a.deepEqual(buff.conds,[207],id+' condition');
     if(buff.type1===549){a.equal(buff.timing,2);a.equal(lane,id===ids.dual?'s_buffs':'t_buffs');}
     if(composed&&buff.type1===142)a.deepEqual([buff.calc1,buff.type2,buff.calc2],[33,566,31]);
     if(composed&&buff.type1!==142){
       a.deepEqual([buff.type1,buff.calc1,buff.type2,buff.calc2],[549,31,84,31]);
       a.equal(buff.timing,2);a.equal(lane,id===ids.dual?'s_buffs':'t_buffs');
     }
   }
   console.log('PASS',id);
 }
 a.deepEqual(errors,[]);a.deepEqual(exports,[]);console.log('PASS coverage:',catalog.entries.length,'direct-heal records ('+(composed?'custom status/debuff choices':'native presets')+') in',catalog.units,'units',loaded.headers()['x-workshop-local-revision']);
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

