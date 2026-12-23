const assert=require('node:assert/strict'),{chromium}=require('playwright'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench', id='UN_FF7_P_AERT';
(async()=>{
 const snapshot=await (await fetch(root+'/data')).json();
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
 for(const w of [1440,360]){
  const p=await b.newPage({viewport:{width:w,height:850}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(6500);
  if(!process.env.WBTEST_LIVE){await p.route(root+'?**',r=>r.fulfill({path:path.join(process.env.WBCAND,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(process.env.WBCAND,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));}
  await p.goto(root+'?unit='+id);await p.locator('.unit-dossier-editor').waitFor();
  const all=await p.evaluate(()=>{
   const result=[];
   for(const u of data.units)for(const k of u.records){
    const r=data.records[k],p=recordPresentation(r,u),own=exactRecordText(r,'Expr');
    result.push({key:k,u:u.id,id:r.id,name:p.name,desc:p.description,own:String(own??''),nm:String(exactRecordText(r,'Name')??''),context:p.context});
   }
   return result;
  });
  assert.equal(new Set(all.map(x=>x.key)).size,Object.keys(snapshot.records).length);
  for(const a of all){assert(a.name&&a.name!==a.id,a.key);if(a.own)assert.equal(a.desc,a.own,a.key);if(a.nm)assert.equal(a.name,a.nm,a.key);if(!a.own&&a.desc)assert.match(a.desc,/^Linked .* description:/);}
  const cat=n=>p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:n,exact:true}).click();
  await cat('Abilities');const browser=p.locator('.ability-mobile-browser > summary').filter({hasText:/Browse all/}).first();if(await browser.isVisible())await browser.click();await p.getByRole('searchbox',{name:'Filter Abilities records'}).fill('Guard Haste');
  await p.locator('[data-kit-record="Skill:SK_LW_TIM_M_1"]').click();
  assert.equal(await p.locator('#kitDetail h2').textContent(),'Guard Haste');
  assert.match(await p.locator('#kitDetail .record-description').textContent(),/Haste on ally for 3 turns.*raises DEF while Haste/s);
  await p.locator('#kitDetail').getByText('Show action details',{exact:true}).click();
  await p.locator('#kitDetail').getByText('Haste',{exact:true}).waitFor();await p.locator('#kitDetail').getByText('DEF',{exact:true}).waitFor();
  await cat('Effects');
  const effectsBrowser=p.locator('summary').filter({hasText:/Browse all .*effects/i}).first();if(await effectsBrowser.isVisible())await effectsBrowser.click();
  const search=p.getByRole('searchbox',{name:'Filter Effects records'});await search.fill('BUFF_LW_TIM_M_1_T_2');
  await p.locator('[data-kit-record="Buff:BUFF_LW_TIM_M_1_T_2"]').click();
  assert.match(await p.locator('#kitDetail h2').textContent(),/Guard Haste|Conditional DEF|DEF Up/);
  assert.match(await p.locator('#kitDetail').innerText(),/DEF Up while Haste is active/);
  assert.match(await p.locator('#kitDetail').innerText(),/DEF \+15.*initial rank \+5/);
  await p.locator('#kitDetail').getByRole('button',{name:'Open Guard Haste ability',exact:true}).click();
  assert.equal(await p.locator('#kitDetail h2').textContent(),'Guard Haste');
  await cat('Jobs');
  assert.match(await p.locator('#kitDetail .record-description').textContent(),/Rearguard Healer/); assert(!/<br/i.test(await p.locator('#kitDetail .record-description').textContent()));
  await cat('Skill Sets');assert.equal(await p.getByRole('combobox',{name:'Limit Burst TEST assignment'}).locator('option:checked').textContent(),'Healing Wind');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);await p.close();
  console.log(w+'px: '+new Set(all.map(x=>x.key)).size+' exact labels; '+all.filter(x=>x.own).length+' verified native description appearances; '+all.filter(x=>!x.own&&x.desc).length+' linked-description appearances; Guard Haste round trip');
 }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
