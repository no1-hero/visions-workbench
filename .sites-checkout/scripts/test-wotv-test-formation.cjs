const assert=require('node:assert/strict'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
(async()=>{
 const data=await (await fetch(root+'/data')).json();
 assert.deepEqual(data.units.filter(x=>x.series==='ff7').map(x=>x.id),['UN_FF7_P_AERT','UN_FF7_P_BART','UN_FF7_P_CLUD','UN_FF7_P_TIFA','UN_FF7_P_SPRT']);
 assert.deepEqual(data.units.filter(x=>x.series==='nier').map(x=>x.name),['2B','9S','A2','2P','Adam','Eve']);
 assert(!data.units.some(x=>x.id.includes('FF7AC')));
 assert.equal((await fetch(root+'/data',{method:'POST'})).status,405);
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
 for(const width of [360,1440]){
  const p=await b.newPage({viewport:{width,height:850}}),err=[];p.setDefaultTimeout(5500);p.on('pageerror',e=>err.push(e.message));await p.goto(root);
  const tab=()=>p.locator('#formationTab').click();
  const make=()=>p.getByRole('button',{name:'Create Lv. 140 TEST',exact:true}).click();
  const r=p.getByRole('region',{name:'TEST Formation'}), form=r.locator('#formInspector');
  await r.getByRole('heading',{name:'TEST Formation',exact:true}).waitFor({state:'visible'});
  const tifa='UN_FF7_P_TIFA',cloud='UN_FF7_P_CLUD';
  const selectUnit=i=>p.getByRole('combobox',{name:'Unit in slot '+i,exact:true});
  const selectTmr=i=>p.getByRole('combobox',{name:'TMR in slot '+i,exact:true});
  await r.locator('[data-form-unit="'+tifa+'"]').click();await make();
  assert.equal(await selectUnit(2).inputValue(),tifa+'|test');
  await selectTmr(2).selectOption(data.units.find(u=>u.id===tifa).tmr);
  await form.getByRole('button',{name:'Stage Omnistrike range 2 (both versions)',exact:true}).click();
  assert.match(await p.locator('#status').textContent(),/range 1 → 2/);
  await r.locator('[data-form-unit="'+cloud+'"]').click();await make();
  assert.equal(await selectUnit(3).inputValue(),cloud+'|test');await r.getByRole('button',{name:'Swap with 3',exact:true}).click();
  assert.equal(await selectUnit(3).inputValue(),tifa+'|test');
  await p.reload();assert.equal(await selectUnit(3).inputValue(),tifa+'|test');
  assert.equal(await selectTmr(3).inputValue(),data.units.find(u=>u.id===tifa).tmr);
  await p.getByRole('button',{name:'Inspect Tifa in slot 3'}).click();
  await form.getByRole('button',{name:'Review draft',exact:true}).click();
  const pairs=await p.locator('.review-row').evaluateAll(rows=>rows.map(r=>[...r.querySelectorAll('.review-value strong')].map(e=>e.textContent)));assert.equal(pairs.filter(([a,b])=>a==='1'&&b==='2').length,2);
  await tab();
  const q=form.getByRole('searchbox',{name:'Find editable kit item'});
  await q.fill('Omnistrike');
  const key='Skill:SK_FF7_TIFA_M_2',next=key+'_B';
  await form.locator('[data-form-record="'+key+'"]').click();
  const range=p.locator('#formInline [data-path=\'["range_l"]\']');
  assert.equal(await range.inputValue(),'2');assert(await selectUnit(3).isVisible());
  await range.fill('3');await range.press('Tab');assert.match(await p.locator('#status').textContent(),/Saved to/);
  await p.getByRole('button',{name:'Copy ability fields',exact:true}).click();
  await tab();await q.fill('Omnistrike');await form.locator('[data-form-record="'+next+'"]').click();
  await p.getByRole('button',{name:'Paste specific',exact:true}).click();assert.equal(await range.inputValue(),'3');
  await tab();
  const rest=data.units.filter(u=>u.series==='ff7'&&u.id!==tifa&&u.id!==cloud);
  for(const u of rest){await r.locator('[data-form-unit="'+u.id+'"]').click();await make();assert.match(await form.locator('h2').textContent(),/\(TEST\)/);}
  await r.getByRole('button',{name:'NieR',exact:true}).click();
  for(const u of data.units.filter(u=>u.series==='nier')){await r.locator('[data-form-unit="'+u.id+'"]').click();await make();assert.match(await form.locator('h2').textContent(),/\(TEST\)/);}
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await p.reload();
  for(const u of data.units){const group=u.series==='ff7'?'FFVII':'NieR';await r.getByRole('button',{name:group,exact:true}).click();assert.match(await r.locator('[data-form-unit="'+u.id+'"]').textContent(),/TEST · Lv. 140/);}
  const pinned=await (await fetch(root+'/data')).json();
  assert.equal(pinned.records[key].raw.range_l,1);assert.equal(pinned.records[next].raw.range_l,1);
  assert.deepEqual(err,[]);console.log(width+'px: '+data.units.length+' TEST drafts; Omnistrike selective paste; formation swap/TMR/reload; unchanged originals');await p.close();
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
