const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const uid='UN_FF7_P_AERT',ray='SK_FF7_EC_AERT_C_01B',rr='SK_FF7_EC_AERT_A_01B';
const click=(host,name)=>host.getByRole('button',{name,exact:true}).click();
(async()=>{
 const resp=await fetch(root+'/data'),model=await resp.json(),rev=resp.headers.get('x-workshop-local-revision');
 async function search(q,additional={}){
   const url=root+'/template-search?'+new URLSearchParams({q,lane:'t_buffs',revision:model.revision,...additional});
   const res=await fetch(url);a.equal(res.status,200);return res.json();
 }
 const typed=await search('type:515'),paired=await search('515/30'),combined=await search('type:515 calc:30');
 a.ok(typed.total>0);a.ok(paired.total>0);a.equal(paired.total,combined.total);
 a.deepEqual(paired.rows.map(x=>x.id),combined.rows.map(x=>x.id));
 a.ok(paired.rows.every(x=>Array.from({length:8},(_,i)=>i+1).some(i=>x.raw['type'+i]===515&&x.raw['calc'+i]===30)));
 a.equal((await search('type:515 calc:9999')).total,0);
 const facets=await search('',{facets:'type'});
 a.equal(facets.types.length,220);
 const revive=facets.types.find(x=>x.type===515);
 a.equal(revive.total,typed.total);a.ok(revive.calcs.includes(30));
 const grouped=await search('515/30',{catalog:'1',kind:'Effect'});a.ok(grouped.total>0);a.ok(grouped.rows.every(x=>x.matched));
 console.log('PASS exact type, pair, grouped variant match and incompatible pair, tracks raw same lane');
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
   const p=await b.newPage({viewport:{width:1920,height:925},acceptDownloads:false});
   const errors=[],exports=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(20000);
   await p.route(/\/(review-zip|download(?:\/|$))/i,r=>{exports.push(r.request().url());return r.abort()});
   await p.goto(root+'?unit='+uid);
   await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable unified ability editor');
   await Promise.all([p.waitForURL(/\bpack=/),click(p,'Start edit pack')]);
   const cat=p.getByRole('group',{name:'Unit dossier categories'}),d=p.locator('dialog[open]').last();
   async function open(id,group){
     if(!await cat.isVisible())await p.locator('#kitTab').click();
     await cat.getByRole('button',{name:group}).click();
     const c=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();
     if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();
     await click(c,'Edit ability');
   }
   await open(ray,/^Active Abilities/);
   const jump=d.getByRole('navigation',{name:'Ability editor pages'});await click(jump,'Settings');
   const use=d.getByRole('heading',{name:'Cost and uses'});
   a.ok(await use.isVisible(),'Settings page is available');
   await click(jump,'Effects');
   const section=d.getByRole('heading',{name:'Break or interrupt'}).locator('..');
   a.ok(await section.isVisible(),'Effects page is available');
   await section.locator('select[data-path*=bbrk]').selectOption({label:'Magic'});
   await click(jump,'Text');
   const originalDescription=model.records['Skill:'+ray].fields.find(f=>f.kind==='text'&&f.table==='SkillExpr')?.before;
   a.equal(typeof originalDescription,'string');
   a.ok(originalDescription.length>0,'verified English description is available');
   a.equal(await d.locator('textarea[data-path=\'["$text","SkillExpr"]\']').inputValue(),originalDescription);
   await click(jump,'Effects');
   await click(d,'Save to TEST');await d.waitFor({state:'hidden'});await p.reload();
   await p.waitForFunction(()=>typeof data!=='undefined'&&data?.records);
   const note=await p.evaluate(ray=>{
     const base=data.records['Skill:'+ray],k=variants[unit.id].kit['Skill:'+ray],f=base.fields.find(f=>f.kind==='text'&&f.path[1].endsWith('Expr'));
     const after=materializeFullFork(unit)['Skill:'+copies[k].iname];
     return {hasText:!!f,text:f?.before,fields:[after.bbrk,after.target,base.raw.bbrk,base.raw.target],linked:[after.t_buffs,base.raw.t_buffs]};
   },ray);
   a.equal(note.hasText,true);
   a.equal(note.text,originalDescription);
   a.equal(note.fields[0],3);a.equal(note.fields[1],note.fields[3]);a.equal(note.fields[2],undefined);
   a.deepEqual(note.linked[0],note.linked[1]);
   await open(rr,/^Buffs/);
   await click(d.getByRole('navigation',{name:'Ability editor pages'}),'Effects');
   const lane=d.locator('[data-effect-lane=t_buffs]');
   await lane.getByText('Target 2 · CT Up after Reraise',{exact:true}).waitFor();
   await lane.locator('.effect-native-lane-tools > summary').click();
   await click(lane,'Link original target Buff');
   const searchbox=lane.getByRole('searchbox',{name:'Search direct target source links'});
   await lane.getByText('Browse effect types',{exact:true}).click();
   const filter=lane.getByRole('searchbox',{name:'Filter Launcher effect types'});
   await filter.fill('Evasion');
   await lane.getByRole('combobox',{name:'Launcher effect type'}).selectOption('156');
   a.equal(await searchbox.inputValue(),'type:156');
   await lane.locator('[data-catalog-record]').filter({hasText:'type 156'}).first().waitFor();
   await searchbox.fill('515/30');
   const row=lane.locator('[data-catalog-record]').filter({hasText:'type 515 / calc 30'}).first();
   await row.waitFor();await row.getByText('Inspect exact Launcher record',{exact:true}).click();
   a.match(await row.innerText(),/"type\d+": 515/);
   a.deepEqual(errors,[]);a.deepEqual(exports,[]);
   console.log('PASS one editor, barrier break in Effects, normal last-field save, linked wrapper wording, inline native type search; build '+rev);
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
