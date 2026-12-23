const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',owner='SK_FF7_AERT_M_3';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
for(const width of [390,1440]){
 const p=await b.newPage({viewport:{width,height:950}});p.setDefaultTimeout(13000);const errors=[],posts=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.url().endsWith('/review-zip'))posts.push(r.url())});
 const res=await p.goto(root+'?unit=UN_FF7_P_AERT'),cat=p.getByRole('group',{name:'Unit dossier categories'});
 const popup=p.locator('dialog.test-edit-popup[open]');
 const card=p.locator('[data-dossier-skill="'+owner+'"]').first();
 await p.getByRole('button',{name:'Edit TEST stats',exact:true}).click();
 await p.getByRole('dialog').getByRole('button',{name:'Highest tier',exact:true}).click();
 for(const [key,value] of [['mnd',5],['ama',20],['asl',0]])
   await p.getByRole('dialog').locator('input[data-path=\''+JSON.stringify(['status',2,key])+'\']').fill(String(value));
 await p.getByRole('dialog').getByRole('button',{name:'Save to TEST',exact:true}).click();
 for(const donor of ['BUFF_FF7_AERT_M_1','BUFF_FF7_EC_AERT_C_02B']){
   await cat.getByRole('button',{name:/^Buffs/}).click();
   if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();
   await card.getByRole('button',{name:'Edit ability',exact:true}).click();
   if(donor==='BUFF_FF7_AERT_M_1')
     await popup.locator('input[data-path=\'["eff_l"]\']:visible').fill('2');
   await popup.getByRole('button',{name:'Effects',exact:true}).click();
   await popup.getByRole('button',{name:'Add target effect',exact:true}).click();
   await popup.getByRole('searchbox',{name:'Search templates'}).fill(donor);
   await popup.locator('[data-queue-catalog-effect="'+donor+'"],[data-copy-catalog-effect="'+donor+'"]').first().click();
   await popup.getByRole('button',{name:'Save to TEST',exact:true}).click();
   await popup.waitFor({state:'detached'});
 }
 const exact=await p.evaluate(()=>{
   const heal=Object.entries(copies).find(([,v])=>v.source==='Buff:BUFF_FF7_AERT_M_1')?.[0];
   if(!heal||!stage(heal,['val1'],90,false)||!stage(heal,['val11'],120,false))throw Error('Expected two staged healing modifiers');
   const k=cloneDraft('Buff:BUFF_MA_FF7_AERT_S',false,true);
   if(!k||variants[unit.id].kit['Buff:BUFF_MA_FF7_AERT_S']===k)throw Error('Expected a standalone TEST copy');
   // Match the misleading alias in the reported draft while retaining its MA1 source.
   copies[k].iname='BUFF_MA_FF7_AERT_2_S1';
   copies[k].effectSlotFor={owner:'Skill:SK_MA_FF7_AERT_2',path:['s_buffs',0]};
   if(!validReplacementCopy(unit,copies[k]))throw Error('Expected validated slot provenance');
   persist();
   return {key:k,id:copies[k].iname,json:localStorage.getItem(storeKey)};
 });
 const namespace=await p.evaluate(()=>({draft:storeKey,source:data.revision,unchanged:localStorage.getItem('workshop:tactician-ff7-draft:'+data.revision)}));
 a.equal(namespace.source,'311aa900413fdc832e8cb5300ed0ac3ca6e8f6deb332d210fc414f7caa579793');
 a.equal(namespace.draft,'workshop:tactician-ff7-draft:bf7c65cf9016cc5b8be64a70c06fd1b237b641e5b418bb4eec3a4eb352bc5a17');
 a.equal(namespace.unchanged,null);
 const expected=await p.evaluate(()=>materializeFullFork(unit));
 const base=await p.evaluate(()=>Object.fromEntries(Object.entries(data.records).map(([k,r])=>[k,r.raw])));
 await p.locator('#reviewTab').press('Enter');
 const review=p.locator('.review-zip');
 await review.locator('summary').press('Enter');
 await review.getByLabel('Author',{exact:true}).fill('Disposable QA');
 const response=p.waitForResponse(r=>r.url().endsWith('/review-zip'),{timeout:55000}).catch(e=>e);
 await review.getByRole('button',{name:'Validate',exact:true}).press('Enter');
 const status=review.getByRole('status');
 await status.filter({hasText:/\S/}).waitFor();
 const first=await status.innerText();
 if(!/validating|checking|passed/i.test(first))throw Error(first);
 const result=await response; if(result instanceof Error)throw result;
 a.equal(result.status(),200,result.ok()?'':await result.text());
 await review.getByText('Passed local validation.',{exact:false}).waitFor();
 const incoming=p.waitForEvent('download');
 await review.getByRole('button',{name:'Download ZIP locally'}).press('Enter');
 const dl=await incoming;
 const {spawnSync}=require('node:child_process');
 const reader=spawnSync('py.exe',['-3.12','-c',
 'import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.namelist()==["edit-pack.json"] and z.testzip() is None; print(z.read("edit-pack.json").decode())',
 await dl.path()],{encoding:'utf8'});
 a.equal(reader.status,0,reader.stderr);
 const zip=JSON.parse(reader.stdout);
 a.deepEqual(zip.changes,[]);a.deepEqual(zip.text,[]);
 const rebuilt={};
 for(const {table,copy_of,iname,...fields} of zip.new_rows){
   a.ok(base[table+':'+copy_of]);
   rebuilt[table+':'+iname]={...base[table+':'+copy_of],...fields,iname};
 }
 a.deepEqual(rebuilt,expected);
 const native=review.locator('.native-table-downloads');
 await native.getByRole('heading',{name:'Download edited game files (JSON)',exact:true}).waitFor();
 const wanted=['Buff','Skill','Unit','UnitAbilityBoard'];
 a.deepEqual(await native.getByRole('button').allTextContents(),wanted.map(t=>'Download '+t+'.json'));
 const fs=require('node:fs'),path=require('node:path');
 const master=path.resolve(__dirname,'../../../../Game data and tables/master game folder/Tactician Launcher/offline/extracted/masterparam');
 for(const table of (width===390?['Skill']:wanted)){
   const dl=p.waitForEvent('download',{timeout:55000}).catch(e=>e);
   const click=native.getByRole('button',{name:'Download '+table+'.json',exact:true});
   await p.waitForFunction(t=>[...document.querySelectorAll('.native-table-downloads button')].some(b=>b.textContent==='Download '+t+'.json'&&!b.disabled),table);
   const http=p.waitForResponse(r=>r.request().postData()?.includes('"nativeTable":"'+table+'"'),{timeout:30000}).catch(e=>e);
   await click.click();
   const out=await http;
   if(out instanceof Error)throw Error(table+': '+await status.innerText()+' '+out.message);
   a.equal(out.status(),200,table+': '+(out.ok()?'':await out.text()));
   const got=await dl;
   if(got instanceof Error)throw Error(table+': '+await status.innerText()+' '+got.message);
   a.equal(got.suggestedFilename(),table+'.json');
   const original=JSON.parse(fs.readFileSync(path.join(master,table+'.json'),'utf8').replace(/^\uFEFF/,''));
   const file=JSON.parse(fs.readFileSync(await got.path(),'utf8'));
   const added=Object.entries(rebuilt).filter(([key])=>key.startsWith(table+':')).map(([,r])=>r);
   a.deepEqual(file,{...original,items:[...original.items,...added]});
   console.log(width,table+' exact native envelope and untouched rows');
 }

 a.ok(!zip.new_rows.some(r=>r.iname===exact.id));
 const barrier=zip.new_rows.find(r=>r.copy_of===owner);
 a.equal(barrier.t_buffs.length,2);
 a.ok(!Object.hasOwn(barrier,'barrier'));
 a.deepEqual(barrier.t_buffs.map(id=>zip.new_rows.find(r=>r.table==='Buff'&&r.iname===id).copy_of),
   ['BUFF_FF7_AERT_M_1','BUFF_FF7_EC_AERT_C_02B']);
 const bad=structuredClone(zip);bad.new_rows.find(r=>r.copy_of===owner).t_buffs.reverse();
 const failure=await p.evaluate(async({bad,url})=>{
   const res=await fetch(url,{method:'POST',headers:{'content-type':'application/json','x-workbench-export':'validate'},
     body:JSON.stringify({revision:data.revision,pack:bad})});
   return [res.status,await res.text()];
 },{bad,url:result.url()});
 a.equal(failure[0],422,failure[1]);a.match(failure[1],/exact ordered native pair/);
 a.deepEqual(errors,[]);
 a.equal(await p.evaluate(()=>localStorage.getItem(storeKey)),exact.json);
 await p.reload();await p.locator('.unit-dossier-editor').waitFor();await p.locator('#reviewTab').press('Enter');
 a.equal(await p.evaluate(()=>localStorage.getItem(storeKey)),exact.json);
 const slots=p.locator('[data-copy="'+exact.key+'"] .review-native-slots');
 await slots.getByText('Native source slots',{exact:true}).press('Enter');
 a.match(await slots.innerText(),/has no edits.*not part of the ZIP/s);
 const ma=slots.getByRole('button',{name:'Open Master Ability 1 (Self slot 1)',exact:true});
 a.equal(await ma.getAttribute('data-source-slot'),'SK_MA_FF7_AERT:s_buffs.0');
 const changed=await p.evaluate(({key})=>{
   const f=sourceFor(key).fields.find(f=>f.path.length===1&&f.path[0]==='val11');
   for(const after of [f.before+1,f.before-1]){
     if(!allowed(unit,key,f,after)||!allowForkField(unit,key,f,after))continue;
     draft[entryKey(unit.id,key,f.path)]={unit:unit.id,key,path:f.path,before:f.before,after};
     const u=unit,entries=Object.entries(draft).filter(([,d])=>d.unit===u.id),rows=Object.entries(copies).filter(([,c])=>c.unit===u.id);
     try{compileReviewEditPack(u,entries,rows,{title:'QA',author:'QA',notes:''});}catch(e){return e.message;}
   }
   return 'No changed orphan tested';
 },exact);
 a.match(changed,/Unreachable TEST record/);a.ok(changed.includes(exact.id));
 a.equal(await p.evaluate(()=>localStorage.getItem(storeKey)),exact.json);
 console.log(res.headers()['x-workshop-local-revision'],width,'exact ZIP reconstruction; original barrier intact; reversed order and edited orphan rejected');
 await p.close();
}
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
