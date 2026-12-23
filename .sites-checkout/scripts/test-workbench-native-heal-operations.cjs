const a=require('node:assert/strict'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const click=(p,n)=>p.getByRole('button',{name:n,exact:true}).click();
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
 for(const [uid,id] of [['UN_FF7_P_AERT','SK_LB_FF7_AERT'],['UN_NIER_P_ADAM','SK_LW_MNK_M_3']]){
 const p=await b.newPage({viewport:{width:1560,height:940},acceptDownloads:false});
 p.setDefaultTimeout(7500);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route(/review-zip|download/i,r=>r.abort());
 const res=await p.goto(root+'?unit='+uid);
 const ready=()=>p.waitForFunction(id=>typeof data!=='undefined'&&data?.records&&unit?.id===id,uid);
 await ready();
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable heal regression '+id);
 await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
 const d=p.locator('dialog[open]').last(),nav=p.getByRole('group',{name:'Unit dossier categories'});
 const open=async()=>{
   await p.locator('#kitTab').click();await click(p.locator('#kit'),'Unit');
   const c=p.locator('[data-dossier-skill="'+id+'"]').first();
   for(const tab of ['Active Abilities','Buffs']){
     await nav.getByRole('button',{name:new RegExp('^'+tab)}).click();
     const show=p.getByRole('button',{name:'Show subjob abilities',exact:true});
     if(await show.isVisible())await show.click();
     if(await c.count())break;
   }
   for(const ancestor of await c.locator('xpath=ancestor-or-self::details').all()){
     if(await ancestor.getAttribute('open')===null)await ancestor.locator(':scope > summary').click();
   }
   await c.getByRole('button',{name:'Edit ability',exact:true}).first().click();await click(d,'Effects');
 };
 const save=async()=>{await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready()};
 const read=()=>p.evaluate(id=>{
   const orig=data.records['Skill:'+id].raw,c=copies[variants[unit.id]?.kit['Skill:'+id]],m=c&&materializeFullFork(unit);
   const action=c?m['Skill:'+c.iname]:orig;
   return {orig,action,extra:action.t_buffs.slice(orig.t_buffs.length).map(k=>m['Buff:'+k])};
 },id);
 const base=(await read()).orig;
 const select=value=>d.getByRole('combobox',{name:'Cleanse statuses',exact:true}).selectOption(value);
 const codes={Curse:549,Sleep:86,Toad:92,Stop:97};
 for(const labels of [...Object.keys(codes).map(k=>[k]),Object.keys(codes)]){
   await open();await select('$customCleanseStatuses');
   for(const label of labels)await d.getByRole('checkbox',{name:label,exact:true}).check();
   await click(d,'Review changes');await save();
   const x=await read();a.deepEqual(x.orig,base);a.deepEqual(x.action.t_buffs.slice(0,-1),base.t_buffs);
   a.equal(x.extra.length,1);const buff=x.extra[0];
   a.equal(buff.timing,2);
   labels.sort().forEach((k,i)=>{a.equal(buff['type'+(i+1)],codes[k]);a.equal(buff['calc'+(i+1)],31)});
   await open();await select('');await save();a.deepEqual((await read()).action.t_buffs,base.t_buffs);
   console.log('PASS',res.headers()['x-workshop-local-revision'],id,labels);
 }
 const shell=async name=>{await open();await d.locator('.workbench-effect-composer > summary').first().click();await click(d,'Add target effect');await click(d,name);await save()};
 await shell('Add TEST Shell (3 turns)');
 const x=await read();a.deepEqual(x.orig,base);a.deepEqual(x.action.t_buffs.slice(0,-1),base.t_buffs);
 a.equal(x.extra[0].type1,106);a.notEqual(x.extra[0].iname,'BUFF_LW_WHM_S_3_T');
 await shell('Remove TEST Shell');a.deepEqual((await read()).action.t_buffs,base.t_buffs);
 console.log('PASS shell',id);
 a.deepEqual(errors,[]);await p.close();
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

