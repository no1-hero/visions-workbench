const {chromium}=require('playwright'),a=require('node:assert/strict');
const origin='http://127.0.0.1:4200',root=origin+'/_offline/wotv-record-workbench';
const uid='UN_FF7_P_AERT',edits=[['mnd',0,5],['ama',10,20],['asl',-5,0]];
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{for(const width of [390,1440]){
  const editor=await b.newPage({viewport:{width,height:970}});
  editor.setDefaultTimeout(15000);
  const served=await editor.goto(root+'?unit='+uid);
  await editor.getByRole('button',{name:'Edit TEST stats',exact:true}).click();
  const dlg=editor.getByRole('dialog');
  await dlg.getByRole('button',{name:'Highest tier',exact:true}).click();
  for(const [key,before,after] of edits){
   const input=dlg.locator('input[data-path=\''+JSON.stringify(['status',2,key])+'\']');
   a.equal(await input.inputValue(),String(before));await input.fill(String(after));
  }
  await dlg.getByRole('button',{name:'Save to TEST',exact:true}).click();
  await editor.reload();await editor.locator('.unit-dossier-editor').waitFor();
  const contents=()=>editor.evaluate(()=>localStorage.getItem(storeKey));
  const before=await contents();
  const [viewer]=await Promise.all([editor.waitForEvent('popup'),editor.evaluate(()=>openPrivateFormation(unit)) /* separate preview compatibility; sidebar covered by native suite */]);
  await viewer.locator('.formation-grid').waitFor();
  const goFormation=async()=>{
    await viewer.waitForFunction(()=>document.readyState==='complete'&&document.querySelector('[data-workshop-sidebar-toggle]')?.hidden===false);
    let home=viewer.locator('#workshop-sidebar-links').getByRole('link',{name:'Party Formation',exact:true});
    if(!await home.isVisible()){
      const mobile=viewer.locator('.player-nav-mobile');
      if(await mobile.isVisible()){
        await mobile.locator('summary').press('Enter');
        home=mobile.getByRole('link',{name:'Party Formation',exact:true});
      }else await viewer.locator('[data-workshop-sidebar-toggle]').press('Enter');
    }
    const href=new URL(await home.getAttribute('href'),origin);
    a.equal(href.pathname,'/_offline/wotv-record-workbench/builder');a.equal(href.searchParams.get('unit'),uid);
    await home.click({timeout:8000});
    await viewer.getByRole('heading',{name:/Unit 1.*Aerith \(TEST\)/}).waitFor();
    a.equal(new URL(viewer.url()).pathname,'/_offline/wotv-record-workbench/builder');
    a.equal(new URL(viewer.url()).hash,'');
  };
  await goFormation();
  await viewer.getByText('Ability report',{exact:true}).press('Enter');
  const actions=viewer.getByLabel('Ability report rows').first();
  for(const name of [/Healing Wind/i,/Ray of (the Ancients|Judgment)/i,/Protective Familiar/i])
   await actions.getByRole('button',{name}).first().waitFor();
  await viewer.keyboard.press('Escape');
  await viewer.locator('dialog.formation-ability-picker-dialog[open]').waitFor({state:'detached'});
  await viewer.locator('[data-party-formation-stats="1"]').press('Enter');
  const stats=viewer.locator('.party-stats-dialog[open]');
  await stats.getByText('Magic Res',{exact:true}).first().waitFor();
  await stats.getByText('Slash Res',{exact:true}).first().waitFor();
  await viewer.keyboard.press('Escape');
  const projection=()=>viewer.evaluate(async uid=>{
    const form=document.querySelector('[data-party-form]');
    const url=form.workshopBuildUrl();url.searchParams.set('view','damage-inputs');url.searchParams.set('unit',uid);
    const r=await fetch(url);if(!r.ok)throw Error('private stats returned '+r.status);
    const data=await r.json();return {name:data.attacker.name,stats:data.attacker.stats,basic:data.attacker.basicStats};
  },uid);
  const test=await projection();
  await viewer.getByRole('button',{name:'Show Original',exact:true}).click();
  await viewer.getByRole('button',{name:'Show TEST',exact:true}).waitFor();
  const original=await projection();
  a.match(test.name,/\(TEST\)/);a.doesNotMatch(original.name,/\(TEST\)/);
  for(const [key,raw,after] of edits){
    a.equal(test.stats[key]-original.stats[key],after-raw,key);
    a.equal(test.basic[key]-original.basic[key],after-raw,'basic '+key);
  }
  await viewer.getByRole('button',{name:'Show TEST',exact:true}).click();
  await viewer.getByRole('button',{name:'Open TEST Calculator',exact:true}).click();
  await viewer.getByRole('region',{name:'Calculator Formation inputs'}).getByText(/Aerith/).first().waitFor();
  if(width===390){await viewer.getByRole('button',{name:'Back to Party Formation',exact:true}).click();await viewer.getByRole('heading',{name:/Unit 1.*Aerith \(TEST\)/}).waitFor();}else await goFormation();
  a.equal(await contents(),before);
  console.log(served.headers()['x-workshop-local-revision']+' / '+width+'px PASS saved Aerith raw SPR +5, Magic Res +10, Slash Res +5; matching Basic and total deltas; ability reports present; sidebar keeps TEST in Formation and returns from Calculator; storage unchanged.');
  await editor.context().close();
 }}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
