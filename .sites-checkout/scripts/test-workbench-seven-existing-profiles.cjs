const {chromium}=require('playwright'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const wb='http://127.0.0.1:4200/_offline/wotv-record-workbench',base='UN_FF7_P_AERT';
(async()=>{const live=await(await fetch(wb+'/data')).json(),native=new Map(JSON.parse(fs.readFileSync(path.join(process.env.WB_LAUNCHER,'offline/extracted/masterparam/Unit.json'),'utf8').replace(/^\uFEFF/,'')).items.map(r=>[r.iname,r]));
a.equal(live.existingTests.length,7);
for(const profile of live.existingTests){a.equal(profile.stats.length,18);for(const f of profile.stats)a.equal(f.before,native.get(profile.id).status[f.tier][f.stat]);}
const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await b.newPage({viewport:{width:1440,height:970},acceptDownloads:false}),errs=[],aborted=[];p.on('pageerror',e=>errs.push(e.message));await p.route(/review-zip|download/i,r=>{aborted.push(r.request().url());return r.abort()});p.setDefaultTimeout(12000);
await p.goto(wb+'?unit='+base);await p.locator('.unit-dossier-editor').waitFor();await p.getByRole('button',{name:'Create TEST unit',exact:true}).click();
const clone=await p.evaluate(()=>({stored:localStorage.getItem(storeKey),target:testTargetState()}));a(clone.stored);
const panel=p.locator('#existingTestPanel'),persist=id=>p.evaluate(id=>localStorage.getItem(existingTestStorage(existingTestProfile(id))),id);
for(const profile of live.existingTests){
 await p.goto(wb+'?existing-test='+profile.id);await panel.locator('[data-existing-test="'+profile.id+'"]').waitFor();
 const scope=panel.getByText('What can this TEST record edit?',{exact:true});await scope.click();a.match(await scope.locator('..').innerText(),/Read-only here: job and board bonuses/);
 a.equal(await panel.getByRole('button',{name:'Create TEST unit',exact:true}).count(),0);
 while(await panel.locator('form details:not([open]) > summary').count())await panel.locator('form details:not([open]) > summary').first().click();
 const expected={};for(const f of profile.stats){
  const field=panel.getByLabel('Raw '+f.label+', tier '+(f.tier+1),{exact:true});a.equal(await field.inputValue(),String(f.before));
  const after=f.before<f.max?f.before+1:f.before>f.min?f.before-1:f.before;if(after!==f.before){await field.fill(String(after));expected[f.stat==='hp'?String(f.tier):f.tier+':'+f.stat]={before:f.before,after};}
 }
 await panel.getByRole('button',{name:'Save to existing TEST draft',exact:true}).click();await panel.getByText('Saved browser draft for '+profile.id+'. Same TEST ID; no copy created.',{exact:true}).waitFor();
 a.deepEqual(JSON.parse(await persist(profile.id)),expected);a.deepEqual(await p.evaluate(()=>({stored:localStorage.getItem(storeKey),target:testTargetState()})),clone);
 await p.reload();await panel.locator('[data-existing-test="'+profile.id+'"]').waitFor();for(const f of profile.stats){const key=f.stat==='hp'?String(f.tier):f.tier+':'+f.stat;const field=panel.getByLabel('Raw '+f.label+', tier '+(f.tier+1),{exact:true});a.equal(await field.inputValue(),String(expected[key]?.after??f.before));}
 await panel.getByRole('button',{name:'Review existing TEST edits',exact:true}).click();for(const f of profile.stats){const key=f.stat==='hp'?String(f.tier):f.tier+':'+f.stat;if(expected[key])await panel.getByText('Raw '+f.label+', tier '+(f.tier+1)+': '+f.before+' → '+expected[key].after,{exact:true}).waitFor();}
 await p.goto(wb+'?existing-test='+profile.id);await panel.locator('[data-existing-test="'+profile.id+'"]').waitFor();
 while(await panel.locator('form details:not([open]) > summary').count())await panel.locator('form details:not([open]) > summary').first().click();
 for(const f of profile.stats)await panel.getByLabel('Raw '+f.label+', tier '+(f.tier+1),{exact:true}).fill(String(f.before));
 await panel.getByRole('button',{name:'Save to existing TEST draft',exact:true}).click();await panel.getByText('Saved browser draft for '+profile.id+'. Same TEST ID; no copy created.',{exact:true}).waitFor();a.deepEqual(JSON.parse(await persist(profile.id)),{});
 console.log('PASS',profile.id,profile.name,Object.keys(expected).length,'native stat fields and exact same-ID isolated save/reload/Review/restore');
}
await p.goto(wb+'?existing-test='+base);await panel.getByText('That exact TEST ID is not available for editing. No other unit was selected.',{exact:true}).waitFor();a.equal(await panel.getByRole('button',{name:'Save to existing TEST draft',exact:true}).count(),0);a.deepEqual(await p.evaluate(()=>({stored:localStorage.getItem(storeKey),target:testTargetState()})),clone);
a.deepEqual(errs,[]);a.deepEqual(aborted,[]);console.log('PASS 7/7 existing TEST identities; 126 native stat fields, no cloned records or export. Existing TEST ability/gear authoring is not covered.');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

