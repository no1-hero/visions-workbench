
const a=require('node:assert/strict'),{chromium}=require('playwright'),fs=require('node:fs');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const heal='SK_LB_FF7_AERT',ray='SK_FF7_EC_AERT_C_01B';
const click=(box,name)=>box.getByRole('button',{name,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:false});p.setDefaultTimeout(10000);
 const errors=[],exports=[];p.on('pageerror',e=>errors.push(e.stack));
 await p.route(/review-zip|download/i,r=>{exports.push(r.request().url());return r.abort()});
 if(process.argv[2])for(const [path,file,type] of [['/app.js','app-after.js','application/javascript'],['/data','data-after.json','application/json']])
   await p.route(root+path,r=>r.fulfill({body:fs.readFileSync(process.argv[2]+'/'+file),contentType:type}));
 if(process.env.WBFIX)await p.route(root+'/app.js',r=>r.fulfill({path:process.env.WBFIX+'/app-after.js',contentType:'application/javascript'}));
 const rev=(await p.goto(root+'?unit=UN_FF7_P_AERT')).headers()['x-workshop-local-revision'];
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable healing cleanse QA');
 await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);
 const d=p.locator('dialog[open]').last();
 async function card(id){
   await p.locator('#kitTab').click();await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:/^Active Abilities/}).click();
   const c=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();
   if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();
   return c;
 }
 async function open(id){await click(await card(id),'Edit ability');await click(d,'Effects');}
 async function save(){await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);}
 const read=()=>p.evaluate(id=>{const key='Skill:'+id,raw=data.records[key].raw,c=copies[variants[unit.id]?.kit[key]];const material=c&&materializeFullFork(unit);return {raw,next:material?.['Skill:'+c.iname],index:data.nativeHealCleanse,material};},heal);
 await open(ray);a.equal(await d.getByRole('region',{name:'Cleansing effects'}).count(),0);await click(d,'Cancel');
 await open(heal);
 const panel=d.getByRole('region',{name:'Cleansing effects'}),debuff=panel.getByRole('combobox',{name:'Cleanse debuffs',exact:true}),status=panel.getByRole('combobox',{name:'Cleanse statuses',exact:true});
 const chosenDebuff='BUFF_LB_FF9_DAGR_1',chosenStatus='BUFF_LB_LW_FINA_02_1';
 await debuff.selectOption(chosenDebuff);await status.selectOption(chosenStatus);
 await panel.locator('small').filter({hasText:/Prayer of Purity/}).waitFor();await panel.locator('small').filter({hasText:/Judgment Wish/}).waitFor();
 await save();let x=await read();
 const [ownedDebuff,ownedStatus]=x.next.t_buffs.slice(-2);
 a.notEqual(ownedDebuff,chosenDebuff);a.notEqual(ownedStatus,chosenStatus);
 a.deepEqual(x.material['Buff:'+ownedDebuff],{...x.index[chosenDebuff].raw,iname:ownedDebuff});
 a.deepEqual(x.material['Buff:'+ownedStatus],{...x.index[chosenStatus].raw,iname:ownedStatus});
 a.deepEqual(x.next,{...x.raw,iname:x.next.iname,t_buffs:[...x.raw.t_buffs,ownedDebuff,ownedStatus]});
 a.equal(x.index[chosenDebuff].raw.type1,142);a.equal(x.index[chosenDebuff].raw.calc1,33);
 a.equal(x.index[chosenStatus].raw.type1,549);a.equal(x.index[chosenStatus].raw.calc1,31);
 a.equal(x.index[chosenStatus].raw.timing,1);a.equal(x.index[chosenDebuff].raw.timing,1);
 await p.locator('#kit').getByRole('button',{name:'TEST kit',exact:true}).click();
 let c=await card(heal);
 await c.getByRole('region',{name:'Ability effects'}).getByText('Stat and damage debuffs',{exact:true}).waitFor();
 await c.getByRole('region',{name:'Ability effects'}).getByText('Curse',{exact:true}).waitFor();
 await open(heal);a.equal(await debuff.inputValue(),chosenDebuff);a.equal(await status.inputValue(),chosenStatus);
 await debuff.selectOption('');await save();x=await read();
 a.deepEqual(x.next,{...x.raw,iname:x.next.iname,t_buffs:[...x.raw.t_buffs,ownedStatus]});
 await open(heal);await status.selectOption('');await save();x=await read();
 if(x.next)a.deepEqual(x.next,{...x.raw,iname:x.next.iname});
 a.deepEqual(errors,[]);a.deepEqual(exports,[]);
 console.log('PASS build',rev,'independent cleanse selection, before-resolution native timing, saved/reloaded links, original heal and DEF, selective removal, no non-heal control.');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

