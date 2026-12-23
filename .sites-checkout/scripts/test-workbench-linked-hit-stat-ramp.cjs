const {chromium}=require('playwright'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT',id='SK_FF7_AERT_P_1';
const cases=[['BUFF_F13L_SNOW_P_1_1',22,12,15],['BUFF_LW_LWSL_P_2_S',314,40,20]];
const click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
for(const [donor,type,initial,edited] of cases){
 const p=await b.newPage({viewport:{width:1440,height:920},acceptDownloads:false});p.setDefaultTimeout(12000);const errs=[],blocked=[];p.on('pageerror',e=>errs.push(e.message));await p.route(/review-zip|download/i,r=>{blocked.push(r.request().url());return r.abort()});
 const staged=process.env.WB_LINKED_STAT_CANDIDATE;
 if(staged){await p.route(root+'/app.js',r=>r.fulfill({path:path.join(staged,'app.js'),contentType:'application/javascript'}));await p.route(root+'/data',async r=>{const res=await r.fetch();await r.fulfill({json:{...(await res.json()),nativeLinkedHitStatRamps:JSON.parse(fs.readFileSync(path.join(staged,'meta.json')))}})});}
 await p.goto(root+'?unit='+uid);const ready=()=>p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);await ready();
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable linked stat ramp QA');await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
 const d=p.locator('dialog[open]').last(),nav=p.getByRole('group',{name:'Unit dossier categories'});
 const open=async()=>{await p.locator('#kitTab').click();await click(p.locator('#kit'),'Unit');await nav.getByRole('button',{name:/^Supports/}).click();const card=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();await click(card,'Edit ability');await click(d,'Effects');await d.getByText('Add effect or link a template',{exact:true}).click();return card;};
 const snapshot=()=>p.evaluate(({id,donor})=>{const key='Skill:'+id,base=data.records[key].raw,c=copies[variants[unit.id]?.kit[key]],m=materializeFullFork(unit),link=c?.attachments?.find(x=>copies[x.to].source==='Buff:'+donor);if(!link)return {base,action:c?m['Skill:'+c.iname]:base};const copy=copies[link.to],action=m['Skill:'+c.iname],payload=m['Buff:'+copy.iname],str=action.strength.find(x=>x.type===51&&x.dst===10&&m['SkillExc:'+x.exc]?.targetBuff?.some(v=>v.iname===payload.iname)),exc=m['SkillExc:'+str.exc];return {base,action,payload,str,exc,copy,holds:inspectLocalPackReadiness(unit,Object.entries(draft),Object.entries(copies))};},{id,donor});
 await open();await click(d,'Add self effect');await d.getByRole('searchbox',{name:'Search templates'}).fill(donor);
 const row=d.locator('[data-catalog-record="'+donor+'"]');await row.waitFor();await click(row,'Use in TEST');
 const ramp=row.getByRole('button',{name:'Caster: scale with damage taken',exact:true}).first();await ramp.waitFor();a.match(await ramp.getAttribute('title'),/native targetBuff structure/);
 await ramp.click();await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready();const first=await snapshot();
 a.equal(first.payload.type1,type);a.equal(first.payload.calc1,1);a.equal(first.payload.val11,initial);
 a.deepEqual(first.action.s_buffs,[...(first.base.s_buffs||[]),first.payload.iname]);a.deepEqual(first.action.strength,[...(first.base.strength||[]),first.str]);a.deepEqual(first.exc.targetBuff,[{iname:first.payload.iname}]);a.equal(first.str.exc,first.exc.iname);a.notEqual(first.str.exc,'SKE_F13L_SNOW_P_1');a.notEqual(first.payload.iname,donor);a.equal(first.copy.linkedHitStatRamp,'SK_F13L_SNOW_P_1');a.match(first.holds.join(' '),/browser-only/);
 await open();await d.locator('[data-added-record]').filter({hasText:/scales with damage taken/}).click();
 const cap=d.locator('input[data-path=\'["$linkedHitStatCap"]\']'),bonus=d.locator('input[data-path=\'["$linkedHitStatBonus"]\']'),val=d.locator('input[data-path=\'["val11"]\']');
 a.equal(await cap.inputValue(),'3');a.equal(await bonus.inputValue(),'15');a.equal(await val.inputValue(),String(initial));
 await val.fill(String(edited));await cap.fill('4');await bonus.fill('20');await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready();const after=await snapshot();
 a.deepEqual(after.base,first.base);a.deepEqual(after.payload,{...first.payload,val11:edited});a.deepEqual(after.exc,first.exc);a.deepEqual(after.str,{...first.str,val1:4,rate1:20});a.deepEqual(after.copy.experimental,first.copy.experimental);
 await open();await d.locator('[data-added-record]').filter({hasText:/scales with damage taken/}).click();await cap.fill('11');await click(d,'Save to TEST');a.equal(await d.isVisible(),true);await click(d,'Cancel');await p.reload();await ready();a.deepEqual(await snapshot(),after);
 const sent=p.waitForResponse(r=>r.url().endsWith('/unit-builder/import')&&r.request().method()==='POST');await click(p,'Formation View');const resp=await sent;a.equal(resp.status(),200,await resp.text());const graph=resp.request().postDataJSON().privateFormation.kitEditorGraph;a.deepEqual(graph.rows['SkillExc:'+after.exc.iname],after.exc);a.deepEqual(graph.rows['Buff:'+after.payload.iname],after.payload);a.deepEqual(graph.rows['Skill:'+after.action.iname],after.action);
 await p.locator('.formation-grid').waitFor();const report=p.getByRole('region',{name:'Effective TEST kit from Workbench'});await report.getByText('Leaf House Favorite',{exact:false}).first().click();await report.getByText(/Damage taken: up to 4 hits, max native increase 20/).waitFor();
 await open();await d.getByRole('button',{name:/^Remove attached effect:/}).click();await click(d,'Save to TEST');await p.reload();await ready();const off=await snapshot();a.deepEqual({...off.action,iname:first.base.iname},first.base);
 a.deepEqual(errs,[]);a.deepEqual(blocked,[]);console.log('PASS',donor,type,'native copied Buff independent SkillExc and strength, numeric child, Cancel/reload, exact Formation graph and remove');await p.close();
}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

