const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',ability='SK_FF7_AERT_M_3',donor='BUFF_FF7_AERT_M_1';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 for(const width of [390,1440,1920]){
 const p=await b.newPage({viewport:{width,height:925}}),errors=[];p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
 const serve=await p.goto(root+'?unit=UN_FF7_P_AERT'),release=serve.headers()['x-workshop-local-revision'];
 const dlg=p.locator('dialog.test-edit-popup[open]'),btn=(label,where=dlg)=>where.getByRole('button',{name:label,exact:true});
 const settings=()=>btn('Settings').click(),effects=()=>btn('Effects').click();
 const draft=()=>p.evaluate(()=>localStorage.getItem(storeKey));
 const card=p.locator('[data-dossier-skill="'+ability+'"]').first();
 const open=async()=>{
   await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:/^Buffs/}).click();
   if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();
   await btn('Edit ability',card).click();
 };
 const cost=()=>dlg.locator('input[data-path=\'["cost_mp"]\']');
 await open();await effects();
 await btn('Add target effect').click();await dlg.getByRole('searchbox',{name:'Search templates'}).fill(donor);
 await dlg.locator('[data-queue-catalog-effect="'+donor+'"],[data-copy-catalog-effect="'+donor+'"]').first().click();
 await btn('Save to TEST').click();await dlg.waitFor({state:'detached'});
 const originalDraft=await draft();
 await open();await settings();const expected=Number(await cost().inputValue())+1;await cost().fill(String(expected));await effects();
 const added=dlg.locator('[data-added-record]').first();await added.waitFor();const effectKey=await added.getAttribute('data-added-record');
 const base=await p.evaluate(({ability,effectKey})=>({
   ability:copies[formRecord('Skill:'+ability)]?.iname,
   effect:copies[effectKey]?.iname
 }),{ability,effectKey});
 await added.press('Enter');
 await dlg.getByRole('button',{name:'Cancel',exact:true}).waitFor();
 a.equal(await dlg.count(),1);a.equal(await dlg.locator('[data-added-record]').count(),0);
 const field=dlg.locator('input[data-path=\'["val11"]\']:visible').first();
 await field.waitFor();await field.fill(String(Number(await field.inputValue())-1));
 await p.keyboard.press('Escape');
 await added.waitFor();a.equal(await added.evaluate(n=>document.activeElement===n),true);
 a.equal(await btn('Effects').getAttribute('aria-pressed'),'true');
 a.equal(await draft(),originalDraft);
 await settings();a.equal(await cost().inputValue(),String(expected));await effects();
 await added.press('Enter');await btn('Cancel').click();await added.waitFor();
 a.equal(await added.evaluate(n=>document.activeElement===n),true);a.equal(await draft(),originalDraft);
 await added.press('Enter');const childBefore=Number(await field.inputValue());
 await field.fill(String(childBefore-1));await btn('Save to TEST').click();await added.waitFor();
 a.notEqual(await draft(),originalDraft);a.equal(await btn('Effects').getAttribute('aria-pressed'),'true');
 await settings();a.equal(await cost().inputValue(),String(expected));await btn('Save to TEST').click();
 await p.locator('#reviewTab').click();
 const details=async row=>{
   const node=row.locator('.review-technical').first();await node.locator('summary').click();
   return node.locator('dt').evaluateAll(all=>Object.fromEntries(all.map(n=>[n.textContent,n.nextElementSibling.textContent])));
 };
 const costRow=p.locator('.review-row').filter({hasText:/TP cost/}).first();
 const raw=await details(costRow);
 a.equal(raw.Table,'Skill');a.equal(raw['Original ID'],ability);a.equal(raw['TEST ID'],base.ability);a.equal(raw['Exact field'],'cost_mp');a.equal(raw.After,String(expected));
 const typed=await details(p.locator('.review-row').filter({has:p.locator('.review-technical dd').filter({hasText:base.effect})}).filter({hasText:/val11|Max|amount|HP/i}).first());
 a.equal(typed.Table,'Buff');a.equal(typed['Original ID'],donor);a.equal(typed['TEST ID'],base.effect);a.equal(typed['Exact field'],'val11');a.equal(typed.After,String(childBefore-1));
 const linkRow=p.locator('[data-review-kind="added-link"]').first();
 const link=await details(linkRow);
 a.equal(link.Table,'Skill');a.equal(link['Original ID'],ability);a.equal(link['Exact field'],'t_buffs.0');a.equal(link['Copied from'],donor);a.equal(link['New TEST ID'],base.effect);
 const pack=p.locator('.review-zip');await pack.locator('summary').click();
 a.ok(await pack.getByRole('button',{name:'Download ZIP locally'}).isDisabled());
 await p.reload();await p.locator('#reviewTab').click();
 a.equal((await details(p.locator('.review-row').filter({hasText:/TP cost/}).first())).After,String(expected));
 a.deepEqual(errors,[]);console.log(release,width,'copied effect Cancel (Escape/button), child Save, pending TP, same trigger focus, Review source paths and reload passed');
 await p.close();
 }
 }finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});

