
const a=require('node:assert/strict'),{chromium}=require('playwright'),fs=require('node:fs');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:false});p.setDefaultTimeout(9000);
 const errors=[],exports=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route(/review-zip|download/i,r=>{exports.push(r.request().url());return r.abort()});
 if(process.env.WB_SUBJOB_CANDIDATE)await p.route(root+'/app.js',r=>r.fulfill({body:fs.readFileSync(process.env.WB_SUBJOB_CANDIDATE),contentType:'application/javascript'}));
 for(const uid of ['UN_FF7_P_AERT','UN_FF7_P_BART']){
  const res=await p.goto(root+'?unit='+uid);
  await p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);
  const native=await p.evaluate(()=>unitDossierSourceRows(unit).map(x=>({id:x.id,group:x.group,tab:x.tab})));
  const tabs=p.getByRole('group',{name:'Unit dossier categories'}),panel=p.getByRole('region',{name:'Grouped unit abilities'});
  const button=(name)=>panel.getByRole('button',{name,exact:true});
  const tab=(name)=>tabs.getByRole('button',{name:new RegExp('^'+name+'\\b')});
  const cards=panel.locator('section.unit-dossier-job-group > details.unit-dossier-ability');
  const list=()=>cards.evaluateAll(xs=>xs.map(n=>n.dataset.dossierSkill));
  const before=await p.evaluate(()=>localStorage.getItem(storeKey));
  let kept=0,dropped=0;
  for(const cat of ['Supports','Buffs','Active Abilities','Reactions']){
   await tab(cat).click();
   const expected=native.filter(x=>x.tab===cat);
   a.deepEqual(await list(),expected.map(x=>x.id));
   const hide=button('Hide subjob abilities'),show=button('Show subjob abilities');
   a.equal(await hide.getAttribute('aria-pressed'),'false');
   a.equal(await hide.locator('..').getByRole('button',{name:'Expand all',exact:true}).count(),1);
   await hide.focus();await hide.press('Enter');a.equal(await show.getAttribute('aria-pressed'),'true');
   a.equal(await show.evaluate(x=>document.activeElement===x),true);
   a.deepEqual(await list(),expected.filter(x=>![1,3].includes(x.group)).map(x=>x.id));
   kept+=expected.filter(x=>x.group===2).length;dropped+=expected.filter(x=>[1,3].includes(x.group)).length;
   const filtered=expected.filter(x=>![1,3].includes(x.group)).length;
   a.equal(Number((await tab(cat).innerText()).match(/\d+$/)?.[0]),filtered);
   if(filtered){
    await button('Expand all').click();a.equal(await cards.locator('xpath=self::details[@open]').count(),filtered);
    await button('Collapse all').click();a.equal(await cards.locator('xpath=self::details[@open]').count(),0);
   }else a.ok(await show.isEnabled());
   await show.click();a.deepEqual(await list(),expected.map(x=>x.id));
  }
  a.ok(kept>0&&dropped>0,uid+' needs own alternate and inherited cases');
  await tab('Active Abilities').click();
  const query=p.getByRole('searchbox',{name:'Search unit dossier'});await query.fill('unlikely-nonmatch-3456');
  await button('Hide subjob abilities').click();a.equal(await query.inputValue(),'unlikely-nonmatch-3456');
  await button('Show subjob abilities').click();
  a.equal(await p.evaluate(()=>localStorage.getItem(storeKey)),before);
  console.log('PASS build',res.headers()['x-workshop-local-revision'],uid,{keptMainAsSub:kept,hiddenInherited:dropped});
 }
 a.deepEqual(errors,[]);a.deepEqual(exports,[]);
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

