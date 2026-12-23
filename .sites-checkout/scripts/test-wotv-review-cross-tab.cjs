const {chromium}=require('playwright'),a=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench?unit=UN_FF7_P_AERT';
const lane='["status",2,"mnd"]';
(async()=>{const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 for(const width of [390,1440]){
  const ctx=await browser.newContext({viewport:{width,height:900},acceptDownloads:true}),first=await ctx.newPage(),other=await ctx.newPage();
  const state=p=>p.evaluate(()=>localStorage.getItem(storeKey));
  const btn=(where,name)=>where.getByRole('button',{name,exact:true});
  const edit=async(p,amount)=>{
   await btn(p,'Edit TEST stats').click();
   const d=p.getByRole('dialog');await btn(d,'Highest tier').click();
   await d.locator('[data-path='+JSON.stringify(lane)+']').fill(String(amount));await btn(d,'Save to TEST').click();
   await d.waitFor({state:'hidden'});
  };
  const firstResponse=await first.goto(root);await edit(first,5);
  const section=first.locator('.review-zip');
  let firstChecks=0;first.on('request',r=>{if(r.url().endsWith('/review-zip')&&r.method()==='POST')firstChecks++;});
  const openReview=async()=>{await first.locator('#reviewTab').click();await section.locator(':scope > summary').press('Enter');await section.getByLabel('Author',{exact:true}).fill('Disposable QA');};
  const validate=btn(section,'Validate'),download=btn(section,'Download ZIP locally');
  await openReview();await validate.click();await section.getByText('Passed local validation.',{exact:false}).waitFor();a.equal(await download.isEnabled(),true);
  await other.goto(root);await edit(other,6);
  await section.getByRole('status').filter({hasText:'This draft changed in another tab.'}).waitFor();
  a.equal(await download.isDisabled(),true);a.equal(await validate.isDisabled(),true);a.equal(firstChecks,1);
  const saved=await state(other);a.equal(await state(first),saved);
  await first.reload();await openReview();await validate.click();await section.getByText('Passed local validation.',{exact:false}).waitFor();
  const [dl]=await Promise.all([first.waitForEvent('download'),download.click()]);
  const r=spawnSync('py',['-3.12','-c','import json,zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.namelist()==["edit-pack.json"]; print(json.dumps(json.loads(z.read("edit-pack.json"))))',await dl.path()],{encoding:'utf8',windowsHide:true});
  a.equal(r.status,0,r.stderr);const pack=JSON.parse(r.stdout);a.deepEqual(pack.changes,[]);a.equal(pack.new_rows.find(x=>x.table==='Unit').status[2].mnd,6);
  a.equal(firstChecks,2);a.equal(await state(first),saved);
  console.log(firstResponse.headers()['x-workshop-local-revision'],width,'linked-tab changes invalidate checked ZIP; reload exports exact newest SPR');await ctx.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
