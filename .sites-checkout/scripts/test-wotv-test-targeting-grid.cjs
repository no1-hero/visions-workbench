const {chromium}=require('playwright'),a=require('node:assert/strict');
const origin='http://127.0.0.1:4200',root=origin+'/_offline/wotv-record-workbench';
const uid='UN_FF7_P_AERT',skill='SK_FF7_EC_AERT_C_01B';
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{for(const width of [390,1440]){
  const ctx=await b.newContext({viewport:{width,height:970}}),p=await ctx.newPage();
  const res=await p.goto(root+'?unit='+uid);p.setDefaultTimeout(13000);
  await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:/^Active Abilities/}).click();
  const card=p.locator('[data-dossier-skill="'+skill+'"]').first();
  if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();
  await card.getByRole('button',{name:'Edit ability',exact:true}).click();
  const dlg=p.getByRole('dialog'),settings=dlg.getByRole('button',{name:'Settings',exact:true});
  if(await settings.isVisible())await settings.click();
  const shape=dlg.locator('select[data-path=\'["range_s"]\']:visible');
  a.equal(await shape.inputValue(),'0');await shape.selectOption({label:'Diamond'});
  await dlg.getByRole('button',{name:'Save to TEST',exact:true}).click();
  await p.reload();await p.locator('.unit-dossier-editor').waitFor();
  await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:/^Active Abilities/}).click();
  if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();
  const panel=card.locator('[data-test-targeting="'+skill+'"]');
  await panel.getByText('TEST targeting',{exact:true}).press('Enter');
  await panel.locator('[data-state="ready"]').waitFor();
  a.match(await panel.innerText(),/4 tiles \(diamond\)/);
  a.equal(await panel.locator('.ability-tile-grid .tile-range').count(),39);
  const query=await p.evaluate(({uid,skill})=>new URLSearchParams({unit:uid,id:skill,revision:data.revision}).toString(),{uid,skill});
  const orig=await(await p.request.get(root+'/ability-detail?'+query)).json();
  a.match(orig.aim,/4 tiles \(plus\)/);
  a.equal(await p.evaluate(html=>new DOMParser().parseFromString(html,'text/html').querySelectorAll('.ability-tile-grid .tile-range').length,orig.aim),15);
  for(const patch of [{range_s:11},{cost_ap:1},{range_l:999}])
   a.equal((await p.request.get(root+'/ability-detail?'+query+'&geometry='+encodeURIComponent(JSON.stringify(patch)))).status(),422);
  const material=await p.evaluate(({uid,skill})=>{
   const r=data.records['Skill:'+skill].raw,c=copies[variants[uid].kit['Skill:'+skill]];
   const next=materializeFullFork(unit)['Skill:'+c.iname];
   return [r.range_s,r.range_l,next.range_s,next.range_l];
  },{uid,skill});
  a.deepEqual(material,[0,4,1,4]);
  a.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log(res.headers()['x-workshop-local-revision']+' / '+width+'px PASS Ray saved TEST diamond grid, Original plus untouched, radius unchanged, incompatible/foreign patches held');
  await ctx.close();
 }}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
