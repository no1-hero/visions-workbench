
const a=require('node:assert/strict'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const base=await(await fetch(root+'/data')).json();
 for(const t of [
 {unit:'UN_FF7_P_AERT',skill:'SK_LB_FF7_AERT',width:1440,mode:'effect'},
 {unit:'UN_FF7_P_TIFA',skill:'SK_FF7_TIFA_ATK',width:860,mode:'potency'}]){
  const p=await b.newPage({viewport:{width:t.width,height:940}}),errs=[];p.setDefaultTimeout(9000);p.on('pageerror',e=>errs.push(e.message));
  if(process.env.WB_TEST_STATE_APP)await p.route(root+'/app.js',r=>r.fulfill({path:process.env.WB_TEST_STATE_APP,contentType:'application/javascript'}));
  const raw=base.records['Skill:'+t.skill].raw,dlg=p.getByRole('dialog'),badge=dlg.locator('[data-test-edit-state]'),hint=dlg.locator('#test-edit-context');
  const snap=()=>p.evaluate(()=>JSON.stringify({...localStorage}));
  const card=p.locator('[data-dossier-skill="'+t.skill+'"]');
  async function open(){
   if(await card.getAttribute('open')===null)await card.locator('summary').click();
   const btn=card.getByRole('button',{name:'Manage TEST effects',exact:true});
   await btn.focus();await btn.press('Enter');a(await dlg.isVisible());
   a.equal(await dlg.getAttribute('aria-describedby'),'test-edit-context');
   a(await dlg.getByRole('button',{name:'Add target effect',exact:true}).evaluate(n=>n===document.activeElement));
   a(await dlg.evaluate(n=>n.getBoundingClientRect().width<=innerWidth&&n.scrollWidth<=n.clientWidth+1));
  }
  async function cancelUnchanged(before){
   await p.keyboard.press('Escape');a(!await dlg.isVisible());a.equal(await snap(),before);
   a(await card.getByRole('button',{name:'Manage TEST effects',exact:true}).evaluate(n=>n===document.activeElement));
  }
  await p.goto(root+'?unit='+t.unit);await p.locator('.unit-dossier-editor').waitFor();
  let before=await snap();await open();a.equal(await badge.textContent(),'New TEST draft on save');a.match(await hint.textContent(),/Saving starts a separate TEST draft/);await cancelUnchanged(before);
  await p.getByRole('button',{name:'Create TEST unit',exact:true}).click();
  before=await snap();await open();a.match(await badge.textContent(),/this record is still original/);a.match(await hint.textContent(),/Saving makes a TEST copy of this record and links it to the existing draft/);await cancelUnchanged(before);
  await open();
  if(t.mode==='effect'){
   await dlg.getByRole('button',{name:'Add target effect',exact:true}).click();
   await dlg.getByRole('searchbox',{name:'Search templates'}).fill('defense healing wind');
   await dlg.locator('[data-template-choice="Buff:BUFF_LB_FF7_AERT_2"]').click();
   await dlg.getByRole('button',{name:'Queue TEST record',exact:true}).click();
  }else await dlg.locator('input[data-path=\'["eff_val1"]\']').fill('-29');
  await dlg.getByRole('button',{name:'Save to TEST',exact:true}).click();a(!await dlg.isVisible());
  const state=()=>p.evaluate(id=>{const s='Skill:'+id,k=formRecord(s),c=copies[k],g=materializeFullFork(unit);return {id:c.iname,row:g['Skill:'+c.iname],attachments:(c.attachments||[]).map(x=>({lane:x.lane,id:copies[x.to].iname}))};},t.skill);
  const existing=await state();a.notEqual(existing.id,t.skill);
  await p.reload();await p.locator('.unit-dossier-editor').waitFor();
  before=await snap();await open();a.equal(await badge.textContent(),'Editing TEST copy');a.match(await hint.textContent(),/^Saving updates this TEST record/);
  a(!/Saving makes a TEST copy of this record|Saving starts/.test(await hint.textContent()));await cancelUnchanged(before);a.deepEqual(await state(),existing);
  a.deepEqual((await(await p.request.get(root+'/data')).json()).records['Skill:'+t.skill].raw,raw);a.deepEqual(errs,[]);
  console.log(t.skill+' '+t.width+'px PASS three exact TEST states, keyboard entry and Escape focus, same copy after reload; original unchanged.');
  await p.close();
 }
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
