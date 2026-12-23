const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',id='SK_FF7_EC_AERT_C_01B',uid='UN_FF7_P_AERT';
const click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
for(const width of [1440,390]){
 const p=await b.newPage({viewport:{width,height:900},acceptDownloads:false});p.setDefaultTimeout(14000);const err=[];p.on('pageerror',e=>err.push(e.message));
 await p.route(/review-zip|download/i,r=>r.abort());if(process.env.UI_CANDIDATE)await p.route(root+'/app.js',r=>r.fulfill({path:process.env.UI_CANDIDATE,contentType:'application/javascript'}));
 const res=await p.goto(root+'?unit='+uid);
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable category QA');
 await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);
 const d=p.locator('dialog[open]').last();
 const open=async()=>{await p.locator('#kitTab').click();await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:/^Active Abilities/}).click();const c=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();await click(c,'Edit ability');await click(d,'Effects');};
 const snapshot=()=>p.evaluate(id=>{const base=data.records['Skill:'+id].raw,c=copies[variants[unit.id]?.kit['Skill:'+id]],m=materializeFullFork(unit);const skill=c?m['Skill:'+c.iname]:base;return {base,skill,buffs:skill.t_buffs.map(x=>m?.['Buff:'+x]||data.records['Buff:'+x]?.raw)}} ,id);
 await open();const start=await snapshot();
 const resource=d.getByRole('region',{name:'Resources & recovery',exact:true}),status=d.getByRole('region',{name:'Statuses, seals & cleansing',exact:true});
 await resource.getByText(/AP reduction/).first().waitFor();await status.getByText(/Immobilize/).first().waitFor();
 a.equal(await d.locator('[data-effect-category-group]').count(),2);a.deepEqual(await snapshot(),start);
 const donor='BUFF_LB_NIER_N9TS_B_T';await d.getByText('Add effect or link a template',{exact:true}).click();await click(d,'Add target effect');await d.getByRole('searchbox',{name:'Search templates'}).fill(donor);
 const row=d.locator('[data-catalog-record="'+donor+'"]');await row.waitFor();
 await click(row,'Use in TEST');await click(row.getByRole('group',{name:'Assign copied effect'}),'Ability targets');await click(d,'Save to TEST');await d.waitFor({state:'hidden'});
 await p.reload();await open();const stats=d.getByRole('region',{name:'Stat buffs & debuffs',exact:true});await stats.getByText(/Unit Attack Res/).first().waitFor();
 await stats.getByText('Before damage',{exact:true}).waitFor();
 const after=await snapshot();a.deepEqual(after.base,start.base);a.deepEqual(after.skill.t_buffs.slice(0,2),start.skill.t_buffs);a.equal(after.buffs[2].type1,310);a.equal(after.buffs[2].calc1,1);a.equal(after.buffs[2].timing,1);
 const category=await stats.locator('[data-effect-category]').count();a.equal(category,1);
 const order=d.getByText('Effect assignment and order',{exact:true});await order.waitFor();await d.getByText('Linked additional action',{exact:true}).waitFor();await d.getByText('Linked distance effects',{exact:true}).waitFor();
 await d.getByRole('button',{name:'Effects',exact:true}).click();await d.screenshot({path:process.env.TEMP+'/himmel-category-ray-'+width+'.png'});
 if(width===390){const buttons=await d.evaluate(e=>[...e.querySelectorAll('.test-edit-head>button,.test-edit-footer>button')].map(x=>x.getBoundingClientRect().height));a.ok(buttons.every(x=>x>=44),JSON.stringify(buttons));}
 a.deepEqual(err,[]);console.log('PASS',res.headers()['x-workshop-local-revision'],width,'AP, Immobilize and Unit Attack Res classified independently of before/after timing; exact linked native slot and original preserved; separate additional, distance and order controls.');await p.close();
}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
