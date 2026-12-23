const {chromium}=require('playwright'), a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const uid='UN_FF7_P_AERT',buff='BUFF_LB_FF7_AERT_1',skill='SK_LB_FF7_AERT';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{for(const width of [1440,390]){
 const p=await b.newPage({viewport:{width,height:960}});p.setDefaultTimeout(11000);
 const errors=[],external=[];p.on('pageerror',x=>errors.push(x.message));p.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:4200/'))external.push(r.url());});
 await p.goto(root+'?unit='+uid);await p.locator('.unit-dossier-editor').waitFor();
 const nav=p.getByRole('navigation',{name:'Kit editor sections'});
 await nav.getByRole('button',{name:'Effects',exact:true}).click();
 await p.getByRole('searchbox',{name:'Filter Effects records'}).fill(buff);
 await p.locator('[data-kit-record="Buff:'+buff+'"]').first().click();
 const modifier=p.locator('#kitDetail input[data-path=\'["val11"]\']').first();
 a.equal(await modifier.inputValue(),'310');await modifier.fill('320');await modifier.press('Tab');
 const draft=()=>p.evaluate(({uid,buff,skill})=>{
   const u=findUnit(uid),old=data.records['Buff:'+buff].raw;
   const c=copies[variants[uid].kit['Skill:'+skill]];
   const rows=materializeFullFork(u),active=rows['Skill:'+c.iname],link=active.t_buffs[0];
   return {base:old.val11,copy:rows['Buff:'+link].val11,links:active.t_buffs,rider:data.records['Skill:'+skill].raw.t_buffs[1]};
 },{uid,buff,skill});
 const got=await draft();a.deepEqual([got.base,got.copy,got.links[1]],[310,320,got.rider]);
 await nav.getByRole('button',{name:'Unit',exact:true}).click();
 const dossier=p.locator('[data-dossier-skill="'+skill+'"]');
 if(await dossier.getAttribute('open')===null)await dossier.locator(':scope > summary').click();
 const c=dossier.locator('[data-formation-healing="'+skill+'"]');
 await c.locator('summary').click();
 await c.getByLabel('Caster MAG',{exact:true}).fill('2436');
 const check=async r=>{
   const row=r.locator('[data-heal-result="potential"]');
   a.deepEqual(await row.evaluate(n=>[n.dataset.healOriginal,n.dataset.healTest,n.dataset.healDelta]),['11099','11458','359']);
   a.match(await r.innerText(),/310% MAG modifier.*320% MAG modifier/);
 };
 await check(c);
 await p.locator('#formationTab').click();
 const choose=p.getByLabel('Unit in slot 1',{exact:true});
 await choose.selectOption(uid+'|test');
 if(process.env.WB_FORMATION_FRAME){
   const reference=await p.request.get('http://127.0.0.1:4200/party-formation');
   a.equal(reference.status(),200);
   a.match(await reference.text(),/<h2 id="formation-loadouts" class="workshop-region-title" tabindex="-1">Units and loadouts<\/h2><div class="formation-grid" role="group" aria-label="Party formation"/);
   const grid=p.locator('#testFormation .formation-grid[aria-label="Party formation"]');
   a.equal(await grid.locator('.formation-card[data-party-formation-card]').count(),3);
   a.equal(await p.locator('#testFormation #formation-loadouts').innerText(),'Units and loadouts');
   const card=grid.locator('[data-party-formation-card="1"]');
   a.match(await card.locator('.formation-nameplate').innerText(),/Aerith.*TEST/);
   await card.getByRole('button',{name:'Stats Details',exact:true}).press('Enter');
   a.equal(await p.evaluate(()=>document.activeElement?.textContent),'Statistics Details');
   await card.getByRole('button',{name:'Bestowed effects',exact:true}).press('Enter');
   a.equal(await p.evaluate(()=>document.activeElement?.textContent),'Equipment sources');
   if(process.env.WB_FORMATION_ABILITIES){
     await card.getByRole('button',{name:'Abilities',exact:true}).press('Enter');
     a.equal(await p.evaluate(()=>document.activeElement?.textContent),'Ability reports');
     const report=p.locator('#formInspector .workbench-formation-abilities');
     await report.getByRole('searchbox',{name:'Find a formation ability',exact:true}).fill('Healing Wind');
     a.equal(await report.locator('[data-formation-ability]').count(),1);
     const move=report.locator('[data-formation-ability="'+skill+'"]');
     await move.locator(':scope > summary').press('Enter');
     const test=move.getByRole('region',{name:'Active TEST changes'});
     a.match(await test.innerText(),/HP recovery 320% MAG modifier/i);
     a.match(await test.innerText(),/DEF \+15/i);
     const source=move.locator('.dossier-original-reference');
     a.equal(await source.evaluate(n=>n.open),false);
     await source.locator(':scope > summary').press('Enter');
     await source.locator('[data-state="ready"]').waitFor();
     a.doesNotMatch(await source.innerText(),/320% MAG/i);
   }
 }
 const view=p.locator('#formInspector [data-formation-healing="'+skill+'"]');
 await check(view);
 if(process.env.WB_HEAL_VISUAL){
   a.ok((await view.locator('summary').boundingBox()).height>=44);
   for(const input of await view.locator('input').all())a.ok((await input.boundingBox()).height>=44);
   const stats=p.locator('#formInspector .stat-source-ledger');
   await stats.locator(':scope > summary').press('Enter');
   a.deepEqual(await stats.locator('thead th').allTextContents(),['Layer','Original','TEST draft']);
 }
 // An HP cap can erase a real modifier difference in actual restoration.
 await view.getByLabel('Recipient Max HP',{exact:true}).fill('5000');
 await view.getByLabel('Recipient current HP',{exact:true}).fill('4500');
 const capped=view.locator('[data-heal-result="restored"]');
 a.deepEqual(await capped.evaluate(n=>[n.dataset.healOriginal,n.dataset.healTest,n.dataset.healDelta]),['500','500','0']);
 await choose.selectOption(uid);
 const base=p.locator('#formInspector [data-formation-healing="'+skill+'"]');
 await base.locator('[data-heal-result="potential"]').waitFor();
 a.equal(await base.locator('[data-heal-test]').count(),0);
 if(process.env.WB_HEAL_VISUAL){
   const stats=p.locator('#formInspector .stat-source-ledger');
   await stats.locator(':scope > summary').press('Enter');a.deepEqual(await stats.locator('thead th').allTextContents(),['Layer','Original']);
 }
 await choose.selectOption(uid+'|test');
 await p.reload();await p.locator('#formationTab').click();
 a.deepEqual(await draft(),got);
 const restored=p.locator('#formInspector [data-formation-healing="'+skill+'"]');
 await restored.getByLabel('Caster MAG',{exact:true}).fill('2436');await check(restored);
 a.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 a.deepEqual(errors,[]);a.deepEqual(external,[]);
 console.log(width+'px PASS exact 310 -> 320 modifier in dossier and Formation, 11099 -> 11458 (+359), capped +0, Original lane and reload verified.');
 await p.close();
 }}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
