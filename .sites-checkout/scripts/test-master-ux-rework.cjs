const {chromium}=require('playwright'),a=require('node:assert/strict'),{performance}=require('node:perf_hooks');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',ray='SK_FF7_EC_AERT_C_01B',heal='SK_LB_FF7_AERT',uid='UN_FF7_P_AERT';
const click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
for(const width of [1440,390]){
 const p=await b.newPage({viewport:{width,height:900},acceptDownloads:false});p.setDefaultTimeout(15000);const errs=[],blocked=[];p.on('pageerror',e=>errs.push(e.message));await p.route(/review-zip|download/i,r=>{blocked.push(r.request().url());return r.abort()});
 if(process.env.UI_CANDIDATE)await p.route(root+'/app.js',r=>r.fulfill({path:process.env.UI_CANDIDATE,contentType:'application/javascript'}));
 const ready=()=>p.waitForFunction(id=>typeof data!=='undefined'&&data.records&&unit?.id===id,uid);
 const res=await p.goto(root+'?unit='+uid);await ready();await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable UX rework');await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);
 const d=p.locator('dialog[open]').last();
 const card=async id=>{await p.locator('#kitTab').click();await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:/^Active Abilities/}).click();const c=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();return c};
 const open=async id=>{const c=await card(id);const trigger=c.getByRole('button',{name:'Edit ability',exact:true});const start=performance.now();await trigger.click();await d.getByRole('navigation',{name:'Ability editor pages'}).waitFor();return {c,ms:Math.round(performance.now()-start)};};
 const openMetrics=[];for(let i=0;i<3;i++){const {ms}=await open(ray);openMetrics.push(ms);await click(d,'Cancel');}
 const {c}=await open(ray);const nav=d.getByRole('navigation',{name:'Ability editor pages'});a.deepEqual(await nav.getByRole('button').allTextContents(),['Settings','Targeting','Effects','Text','Sources & advanced','Review changes']);
 a.equal(await d.locator('[data-test-field]').count(),0,'duplicated controls should not be built until requested');
 const baseline=await p.evaluate(id=>data.records['Skill:'+id].raw.cost_ap,ray);a.equal(baseline,20);
 await click(d,'Sources & advanced');const alias=d.locator('[data-test-field="cost_ap"]');await alias.waitFor();a.equal(await alias.inputValue(),'20');await alias.fill('19');
 const control=d.locator('[data-path='+JSON.stringify('["cost_ap"]')+']').first();a.equal(await control.inputValue(),'19');await click(d,'Effects');
 await d.getByText('Add effect or link a template',{exact:true}).click();await click(d,'Add target effect');await d.getByRole('searchbox',{name:'Search templates'}).fill('BUFF_FF7_AERT_M_2');await d.locator('[data-catalog-record="BUFF_FF7_AERT_M_2"]').waitFor();
 a.match(await d.locator('.test-edit-feedback').innerText(),/1 unsaved change/);a.equal(await d.locator('.test-editor-sections button[aria-label="Review changes"]').getAttribute('data-pending'),'1');
 await click(d,'Save to TEST');await d.waitFor({state:'hidden'});a.equal(await p.evaluate(()=>document.querySelector('dialog[open]')===null),true);
 await p.reload();await ready();await open(ray);a.equal(await nav.getByRole('button',{name:'Effects',exact:true}).getAttribute('aria-pressed'),'true');
 a.equal(await d.locator('[data-test-field]').count(),0);await click(d,'Settings');a.equal(await control.inputValue(),'19');await control.fill('18');await click(d,'Cancel');
 await open(ray);a.equal(await control.inputValue(),'19');await click(d,'Cancel');
 const after=await p.evaluate(id=>{const base=data.records['Skill:'+id].raw,c=copies[variants[unit.id].kit['Skill:'+id]],m=materializeFullFork(unit);return {base:base.cost_ap,test:m['Skill:'+c.iname].cost_ap}},ray);a.deepEqual(after,{base:20,test:19});
 await open(heal);await click(d,'Effects');await d.getByText('Related native healing abilities',{exact:true}).click();
 const unique=d.getByRole('button',{name:'Use Make a Wish targeting only',exact:true});a.equal(await unique.count(),1);
 const group=d.locator('.related-heal-geometry').filter({hasText:'Make a Wish'}).first();a.match(await group.innerText(),/1 hit/);a.match(await group.innerText(),/2 hits/);
 await unique.click();await click(d,'Targeting');await d.getByRole('region',{name:'Live targeting preview'}).locator('dd').getByText(/3 tiles/).waitFor();
 const appearance=await d.evaluate(e=>{const save=[...e.querySelectorAll('button')].find(x=>x.textContent==='Save to TEST'),cancel=[...e.querySelectorAll('button')].find(x=>x.textContent==='Cancel');return {distinct:getComputedStyle(save).backgroundColor!==getComputedStyle(cancel).backgroundColor,overflow:e.scrollWidth-e.clientWidth,footerVisible:e.querySelector('.test-edit-footer').getBoundingClientRect().bottom<=e.getBoundingClientRect().bottom+1};});a.equal(appearance.distinct,true);a.ok(appearance.overflow<=1);a.ok(appearance.footerVisible);
 await click(d,'Cancel');a.deepEqual(errs,[]);a.deepEqual(blocked,[]);
 console.log(JSON.stringify({width,rev:res.headers()['x-workshop-local-revision'],openMs:openMetrics,pass:true,lazyAliases:true,sectionMemory:true,neutralSearch:true,duplicateGeometryRemoved:true,saveCancelIsolation:true,appearance}));
 await p.close();
}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})


