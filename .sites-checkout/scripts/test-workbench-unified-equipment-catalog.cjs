const a=require('node:assert/strict'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:false});
 const errs=[];p.on('pageerror',e=>errs.push(e.message));await p.route(/review-zip|download/i,r=>r.abort());
 if(process.argv[2])await p.route(root+'/app.js',r=>r.fulfill({path:process.argv[2],contentType:'application/javascript'}));
 const res=await p.goto(root+'?unit=UN_FF7_P_AERT');const ready=()=>p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);await ready();
 const ids=await p.evaluate(()=>data.units.map(u=>u.id));a.equal(ids.length,11);
 for(const id of ids){
   await p.goto(root+'?unit='+id);await ready();
   const x=await p.evaluate(()=>{
     const host=document.createElement('div');document.body.append(host);
     workbenchEquipmentCard(host,'Artifact:'+unit.tmr,{dossier:true,relationships:false});
     const card=host.querySelector('[data-workbench-gear]'),tabs=[...card.querySelectorAll('[aria-label="Equipment stat tier"] button')];
     const max=tabs.at(-1),base=tabs[0],values=card.querySelector('[aria-live="polite"]');
     const hi=values.textContent,maxDefault=max.getAttribute('aria-pressed');
     base.click();const lo=values.textContent,basePressed=base.getAttribute('aria-pressed');
     max.click();const roundTrip=hi===values.textContent;
     const controls=[...card.querySelectorAll('button')].map(x=>x.textContent);
     const secondary=[...card.querySelectorAll('details button')].find(x=>x.textContent==='Open Equipment workspace').textContent;host.remove();
     return {maxDefault,basePressed,roundTrip,hi,lo,controls,secondary};
   });
   a.equal(x.maxDefault,'true',id);a.equal(x.basePressed,'true',id);a.ok(x.roundTrip&&x.hi===x.lo&&x.hi.length,id);
   a.equal(x.controls.filter(s=>s==='Edit equipment in TEST').length,1,id);
   a.ok(x.controls.includes('Edit ability'),id);a.equal(x.secondary,'Open Equipment workspace');
 }
 await p.goto(root+'?unit=UN_FF7_P_AERT');await ready();
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable layout QA');await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
 await p.evaluate(()=>popupTestEditor('Skill:SK_FF7_EC_AERT_C_01B',document.querySelector('#kitTab'),{focusEffects:true}));
 const d=p.locator('dialog[open]').last();await d.getByText('Add effect or link a template',{exact:true}).click();await click(d,'Add custom effect');
 const find=d.getByRole('searchbox',{name:'Find a custom effect'});await find.fill('proximity');
 const refs=d.locator('[data-custom-effect-references]');
 await refs.getByText(/Requires a linked distance rule/).first().waitFor();
 a.match(await refs.locator('summary').innerText(),/\(249\)/);
 a.equal(await d.getByRole('combobox',{name:'Custom effect type'}).locator('option').count(),1);
 await click(refs,'Next Launcher matches');
 await refs.getByText(/Showing [0-9]+–[0-9]+ of 249/).waitFor();
 await find.fill('no_such_effect_astra_314159');await refs.getByText('No Launcher records match this search.').waitFor();
 await click(d,'Cancel');a.deepEqual(errs,[]);
 console.log('PASS',res.headers()['x-workshop-local-revision'],'11 TMR tier controls, linked edits retained; Proximity shown with linked distance blocker; pagination and empty search');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
