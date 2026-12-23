const {chromium}=require('playwright'),a=require('node:assert/strict');
const origin='http://127.0.0.1:4200',uid='UN_FF7_P_AERT';
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
 for(const gear of [false,true]){
 const p=await b.newPage({viewport:{width:1440,height:980}});
 p.setDefaultTimeout(6000);
 p.on('dialog',async d=>{console.log(d.message());await d.dismiss()});
 await p.goto(origin+'/_offline/wotv-record-workbench');
 await p.locator('[data-unit="'+uid+'"]').click();
 const btn=(name,at=p)=>at.getByRole('button',{name,exact:true});
 if(gear)await btn('Equipment',p.getByRole('group',{name:'Unit dossier categories'})).click();
 await btn(gear?'Edit equipment in TEST':'Edit TEST stats').click();
 const dlg=p.getByRole('dialog');
 const input=dlg.locator('input[data-path='+JSON.stringify(JSON.stringify(['status',gear?1:2,'hp']))+']');
 a.equal(await input.inputValue(),gear?'378':'1230');
 await input.fill(gear?'388':'1330');
 await btn('Save to TEST',dlg).click();
 await p.reload();
 await p.locator('.unit-dossier-editor').waitFor();
 const [q]=await Promise.all([p.waitForEvent('popup'),p.evaluate(()=>openPrivateFormation(unit))]);
 q.setDefaultTimeout(15000);
 await q.locator('.formation-grid').waitFor();
 await q.locator('[data-party-formation-stats="1"]').click();
 const stats=q.locator('.party-stats-dialog[open]');
 const expected=gear?7901:7877;
 await stats.getByText(expected.toLocaleString('en-US'),{exact:false}).first().waitFor();
 console.log(gear,(await stats.innerText()).split('\n').filter(x=>x.includes('7,')||x.includes('HP')).slice(0,9));
 await q.keyboard.press('Escape');
 await btn('Show Original',q).click();
 await q.getByRole('button',{name:'Show TEST',exact:true}).waitFor();
 await q.locator('[data-party-formation-stats="1"]').click();
 try{await stats.getByText(gear?'7,891':'7,513',{exact:false}).first().waitFor();}
 catch(e){console.error('Original comparison URL:',q.url(),(await q.locator('.formation-grid').first().innerText()).slice(0,1200));throw e;}
 await q.keyboard.press('Escape');
 await btn('Show TEST',q).click();
 await btn('Show Original',q).waitFor();
 if(gear){
  for(const [slot,name] of [[2,'Tifa'],[3,'Barret']]){
   await q.locator('[data-party-formation-edit="'+slot+'"][data-party-formation-field=unit]').click();
   await q.locator('[data-party-pick-query]:visible').fill(name);
   await q.locator('[data-party-pick-result]:visible').filter({hasText:name}).first().click();
   await q.locator('[data-party-formation-card="'+slot+'"] .formation-unit-name').filter({hasText:name}).waitFor();
  }
  for(const slot of [1,2,3]){
   const card=q.locator('[data-party-formation-card="'+slot+'"]');
   if(slot===1){
    const fold=q.locator('[data-private-recommendations-fold]');
    if(await fold.count()&&await fold.getAttribute('open')===null)await fold.locator(':scope > summary').press('Enter');
    const roles=q.locator('[data-formation-role-filter]');
    a.deepEqual(await roles.allInnerTexts(),['All roles','DPS','Healer','Tank']);
    for(const width of [390,1440]){
    await q.setViewportSize({width,height:980});
    a.equal(await q.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    for(const role of await roles.evaluateAll(xs=>[...new Set(xs.map(x=>x.dataset.formationRoleFilter))].reverse())){
     const opt=q.locator('[data-formation-role-filter="'+role+'"]').first();
     console.log('role',width,role);await opt.click();
     a.equal(await opt.getAttribute('aria-pressed'),'true');
     for(const [selector,key] of [['[data-recommendation-unit]','recommendationRoles'],['[data-pc-role-unit]','pcRoleUnit']]){
      const rows=await q.locator(selector).evaluateAll((xs,k)=>xs.map(x=>[x.hidden,x.dataset[k]]),key);
      a.ok(rows.length>=3);
      for(const [hidden,keys] of rows)a.equal(hidden,!!role&&!keys.split(' ').includes(role));
     }
    }
    }
   }
   await card.locator('[data-party-formation-stats]').click();
   await stats.getByText('Status Resistances',{exact:true}).first().waitFor();
   await q.waitForFunction(()=>!document.querySelector('.party-stats-dialog[open]').innerText.includes('Updating Stats'));
   const text=await stats.innerText();
   for(const label of ['Status Resistances','Piercing / DR','Attack Modifiers','Job Lv. Bonus','Affinity / Resonance','Permanent Stats','Commander and Vision Mastery','Sources and calculation notes'])a.ok(text.includes(label),label);
   await q.keyboard.press('Escape');
   await card.locator('[data-formation-bestowed-open]').click();
   await card.locator('dialog[open]').waitFor();
   await q.keyboard.press('Escape');
  }
  for(const command of ['bonuses','party-buffs']){
   await q.locator('[data-formation-command="'+command+'"]:visible').first().click();
   await q.locator('dialog[open]').first().waitFor();
   await q.waitForFunction(()=>!document.querySelector('dialog[open]').innerText.includes('Loading'));
   const text=await q.locator('dialog[open]').first().innerText();
   a.match(text,command==='bonuses'?/Party Vision Card bonuses/:/Healing Wind/);
   await q.keyboard.press('Escape');
  }
  for(const slot of [2,3]){
   await q.locator('[data-formation-move="'+(slot-1)+'"]').click();
   await q.getByRole('button',{name:new RegExp('Swap with Slot '+slot)}).click();
   await q.locator('[data-party-formation-card="'+slot+'"] .formation-unit-name').filter({hasText:'Aerith (TEST)'}).waitFor();
   a.match(q.url(),/workbench\/builder/);
  }
 }
 await btn('Open TEST Calculator',q).click();
 const report=q.getByRole('region',{name:'Calculator Formation inputs'});
 await report.getByText(/ HP/).first().waitFor();
 a.ok((await report.innerText()).includes(expected+' HP'));
 if(gear)a.match(await report.innerText(),/Slot 1 .*Tifa.*Slot 2 .*Barret.*Slot 3 .*Aerith \(TEST\).*7901 HP/s);
 console.log(await report.innerText());
 await p.context().close();
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
