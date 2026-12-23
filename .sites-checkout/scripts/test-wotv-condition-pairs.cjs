const assert=require('node:assert/strict'),path=require('node:path'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',ns='workshop:tactician-ff7-draft:';
const A='UN_FF7_P_AERT',E='UN_NIER_P_EVE',base='Buff:BUFF_UN_BD_EC_DL_2000',native='Buff:BUFF_MA_LW_ZIZA_3_S';
(async()=>{
 const d=await(await fetch(root+'/data')).json(),pFields=d.records[base].fields.find(f=>f.path[0]==='$trigger'),
  preset=pFields.choices.find(x=>x.source==='BUFF_MA_LW_SAKR_3_3'),source=d.records[native.replace('Buff:', 'BuffCustomCondition:')].raw;
 assert.deepEqual(JSON.parse(preset.value).companion,{content_condtions:[1]});
 assert.deepEqual(source.content_condtions,[1,2,3]);
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{for(const width of [1440,390,320]){
  const p=await browser.newPage({viewport:{width,height:900}}),errors=[];p.setDefaultTimeout(7000);p.on('pageerror',e=>errors.push(e.message));
  if(!process.env.WBTEST_LIVE){const c=process.env.WBCAND;await p.route(root+'?**',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));}
  const stored=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),ns+d.revision);
  const write=s=>p.evaluate(({k,s})=>localStorage.setItem(k,JSON.stringify(s)),{k:ns+d.revision,s});
  const review=async()=>p.locator('#reviewTab').click();
  const reload=async()=>{await p.reload();await review();};
  const focus=name=>p.locator('.review-unit').filter({has:p.getByRole('heading',{name:name+' (TEST)',exact:true})}).getByRole('region',{name:'Condition-pair check'});
  const issues=async name=>Number(await focus(name).getAttribute('data-issues'));
  const has=async(name,type)=>assert.equal(await focus(name).locator('[data-condition-issue="'+type+'"]').count(),1);
  const copy=async(id,record)=>{
   await p.goto(root+'?unit='+id);
   await p.locator('#recordsTab').click();
   if(width<=730&&!(await p.locator('#recordSearch').isVisible())) await p.locator('#toggleIndex').click();
   await p.locator('#recordSearch').fill(record.split(':')[1]);
   await p.locator('[data-record="'+record+'"]').click();
   await p.getByRole('button',{name:'Copy source row',exact:true}).click();
  };
  await copy(A,base);await review();
  assert.equal(await issues('Aerith'),0);assert.match(await focus('Aerith').innerText(),/1 copied effect needs no companion/);
  await p.locator('#recordsTab').click();await p.getByRole('button',{name:'Edit TEST draft',exact:true}).click();
  await p.getByRole('searchbox',{name:'Filter editable fields'}).fill('$trigger');
  await p.getByLabel('Status trigger and custom condition',{exact:true}).selectOption(preset.value);
  const afterPreset=await stored();
  const a=Object.keys(afterPreset.copies).find(k=>afterPreset.copies[k].source===base);
  assert.deepEqual(afterPreset.copies[a].conditionPair,{iname:afterPreset.copies[a].iname,fields:{content_condtions:[1]}});
  await review();assert.equal(await issues('Aerith'),0);assert.match(await focus('Aerith').innerText(),/1 custom pair checked/);
  const proposal=p.locator('.review-row').filter({hasText:'Status trigger and custom condition'});
  await proposal.getByRole('button',{name:'Discard proposal'}).click();
  assert.equal((await stored()).copies[a].conditionPair,undefined);assert.equal(await issues('Aerith'),0);
  await p.locator('#undoDraft').click();assert.deepEqual((await stored()).copies[a].conditionPair,afterPreset.copies[a].conditionPair);
  await copy(E,native);await review();assert.equal(await issues('Eve'),0);assert.equal(await issues('Aerith'),0);
  const healthy=await stored(),e=Object.keys(healthy.copies).find(k=>healthy.copies[k].source===native);
  assert.deepEqual(healthy.copies[e].conditionPair,{iname:healthy.copies[e].iname,fields:{content_condtions:[1,2,3]}});
  await reload();assert.equal(await issues('Eve'),0);assert.equal(await issues('Aerith'),0);
  const corrupt=structuredClone(healthy);delete corrupt.copies[e].conditionPair;corrupt.copies[a].conditionPair.iname=preset.source;
  await write(corrupt);await reload();await has('Eve','missing');await has('Aerith','id');
  assert.deepEqual(await stored(),corrupt);
  const wrong=structuredClone(healthy);wrong.copies[a].conditionPair.fields.content_condtions=[1,2,3];
  await write(wrong);await reload();await has('Aerith','values');assert.equal(await issues('Eve'),0);
  const forged=structuredClone(healthy),forgedTrigger=Object.values(forged.draft).find(x=>x.key===a&&x.path[0]==='$trigger');
  const partial=JSON.parse(forgedTrigger.after);partial.companion=null;forgedTrigger.after=JSON.stringify(partial);
  await write(forged);await reload();await has('Aerith','trigger');await has('Aerith','unexpected');
  assert.deepEqual(await stored(),forged);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  console.log(width+'px: copied native and preset pairs pass; wrong ID, wrong values, missing pair, invalid trigger and leftover row flagged; discard, Undo, reload and layout pass');
  await p.close();
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

