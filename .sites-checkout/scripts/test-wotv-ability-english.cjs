const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',A='UN_FF7_P_AERT',B='UN_FF7_P_BART',passive='SK_UES_FF7_AERT';
(async()=>{const d=await(await fetch(root+'/data')).json(),b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{for(const width of [1440,390,320]){
 const p=await b.newPage({viewport:{width,height:900}}),err=[];p.setDefaultTimeout(8500);p.on('pageerror',e=>err.push(e.message));
 if(!process.env.WBTEST_LIVE){const c=process.env.WBCAND;await p.route(root+'?**',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));}
 const nav=()=>p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Abilities',exact:true}).click();
 const open=async id=>{
   const summary=p.locator('.ability-mobile-browser summary');
   if(await summary.isVisible()&&!await summary.evaluate(x=>x.parentElement.open))await summary.click();
   await p.locator('[data-kit-record="Skill:'+id+'"]').click();
 };
 const kv=field=>p.locator('#kitDetail select[data-path='+JSON.stringify(JSON.stringify([field]))+']');
 const selectText=field=>kv(field).locator('option:checked').textContent();
 const detail=p.locator('#kitDetail'),target=detail.locator('.kit-panel').filter({has:p.getByRole('heading',{name:/^(?:Direct passive|Target) effects$/})});
 await p.goto(root+'?unit='+A);await nav();await open(passive);
 assert.equal(await selectText('eff_type'),'Passive');
 assert.equal(await selectText('target'),'No manual target');
 assert.equal(await kv('target').inputValue(),'0');
 assert.deepEqual(await kv('target').locator('option').evaluateAll(o=>o.map(x=>Number(x.value))),[0,10]);
 assert.match(await kv('target').locator('option[value="10"]').textContent(),/English meaning unverified/);
 assert.match(await target.innerText(),/Direct passive effect 1[\s\S]*Max HP \(%\) \/ Area Attack Res/);
 assert(!/t_buffs|Bestows Reraise/.test(await target.innerText()));
 assert.match(await detail.locator('.ability-upgrades').innerText(),/Adds CT Up after Reviving/);
 assert.equal(await detail.locator('.ability-technical-settings').evaluate(x=>x.open),false);
 await detail.locator('.ability-technical-settings summary').click();
 assert.match(await detail.locator('.ability-technical-settings').innerText(),/Targeting \(target\) · Source 0 · Allowed: 0, 10/);
 await kv('target').selectOption('10');await p.locator('#reviewTab').click();
 const review=p.locator('.review-row').filter({hasText:'Targeting'});
 assert.match(await review.innerText(),/No manual target[\s\S]*English meaning unverified/);
 await p.locator('#undoDraft').click();await p.locator('#kitTab').click();assert.equal(await kv('target').inputValue(),'0');
 await open('SK_FF7_AERT_M_1');assert.equal(await selectText('eff_type'),'Recovery');assert.equal(await selectText('target'),'Allies');
 await open('SK_LW_TIM_M_1');assert.match(await target.innerText(),/Target effect 1[\s\S]*Guard Haste/);
 assert(!/Linked ability description:/.test(await target.innerText()));
 await p.goto(root+'?unit='+B);await nav();await open('SK_FF7_BART_M_1');assert.equal(await selectText('eff_type'),'Deals damage');
 const audit=await p.evaluate(()=>{
   let abilities=0, options=0, uncertain=0;
   for(const r of Object.values(data.records).filter(r=>r.table==='Skill')){
     abilities++;
     for(const f of r.fields.filter(f=>f.kind==='choice')){
       for(const v of f.choices){
         const label=abilityChoiceText(r,f,v);
         if(!label||/^\d+$/.test(label))throw Error(r.id+' '+f.path.join('.'));
         if(label.includes('English meaning unverified'))uncertain++;
         if(v!==f.before&&!label.includes('English meaning unverified'))throw Error('Unverified alternate was translated');
         options++;
       }
     }
   }
   return {abilities,options,uncertain};
 });
 assert.equal(audit.abilities,407);assert(audit.uncertain>0&&audit.options>audit.uncertain);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(err,[]);
 console.log(width+'px: verified actual Abilities and Review entry points; '+JSON.stringify(audit));await p.close();
}}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

