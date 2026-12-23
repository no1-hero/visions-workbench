// Run on the local review server with NODE_PATH for Playwright and WORKSHOP_CHROMIUM.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const origin=process.env.WORKSHOP_ORIGIN||'http://127.0.0.1:4200',imp='.party-import-dialog[aria-labelledby=party-import-title]';
assert.equal(new URL(origin).hostname,'127.0.0.1');
const qry='?unit=UN_LW_P_MONT&p2-unit=UN_FF10_P_YUNA&mode=4&gear1=AF_FF7R_ACC_003_5';
const destination='?unit=UN_LW_P_MONT&p2-unit=UN_LW_P_BELL&mode=4';
const mustReject=async (data)=>{
 const post=(path,body,headers)=>fetch(origin+path,{method:'POST',headers,body});
 const same={origin,'sec-fetch-site':'same-origin','content-type':'application/json'};
 for(const [route,body,headers,status] of [
  ['/unit-builder/import','{',same,400],
  ['/unit-builder/import',data,{...same,origin:'http://127.0.0.1:4173','sec-fetch-site':'same-site'},403],
  ['/unit-builder/import',data,{'content-type':'application/json'},403],
  ['/unit-builder/import',data,{...same,'content-type':'text/plain'},415],
  ['/unit-builder/import',' '.repeat(32769),same,413],
  ['/unit-builder/import?other=1',data,same,405],['/unit-builder',data,same,405],['/wbel/formation',data,same,405]
 ]){const r=await post(route,body,headers);assert.equal(r.status,status,route);await r.arrayBuffer();}
};
async function run(b,width,route,raw){
 const league=route.startsWith('/wbel'),prefix=league?'wbel-':'',key='visions-workshop:'+prefix+'last-party:v1',named='visions-workshop:'+prefix+'formation-templates:v1';
 const ctx=await b.newContext({viewport:{width,height:width===1920?1080:844},isMobile:width<600,hasTouch:width<600});
 try{
  const p=await ctx.newPage();p.setDefaultTimeout(12000);
  const namedText=JSON.stringify([{name:'Preserve this named fixture',search:qry}]);
  const read=()=>p.evaluate(([key,named])=>[localStorage.getItem(key),localStorage.getItem(named)],[key,named]);
  await ctx.addInitScript(([key,named,s,v])=>{if(!localStorage.getItem(key))localStorage.setItem(key,s);if(!localStorage.getItem(named))localStorage.setItem(named,v);},[key,named,qry,namedText]);
  const response=await p.goto(origin+route+qry);
  assert.equal(response.status(),200);
  assert.equal(await p.locator('[data-party-form]').count(),1);
  const before=await read();
  const opener=p.locator('[data-formation-command=import]:visible').first();
  const open=async()=>{if(!await opener.count())await p.locator('[data-party-import]').evaluate(e=>e.click());else await opener.press('Enter');await p.locator(imp).waitFor();await p.locator('[data-party-import-paste-toggle]').click();};
  const paste=async v=>{await p.locator('[data-party-json-paste]').fill(v);await p.locator('[data-party-import-check]').click();};
  const confirm=p.locator('[data-party-import-confirm]');
  const preview=p.locator('[data-party-import-preview]');
  const status=p.locator('[data-party-import-status]');
  await open();await paste('{');await status.getByText(/not valid JSON/).waitFor();
  assert.equal(await confirm.isVisible(),false);assert.deepEqual(await read(),before);
  await paste(raw);await preview.getByText('Party preview',{exact:true}).waitFor();
  assert.match(await preview.innerText(),/removes Gear 1/i);assert.match(await preview.innerText(),/Replaces current unit and loadout/);
  assert.deepEqual(await read(),before,'preview does not apply');
  await p.keyboard.press('Escape');await p.locator(imp).waitFor({state:'hidden'});assert.deepEqual(await read(),before);
  await open();await paste(raw);await preview.getByText('Party preview',{exact:true}).waitFor();
  const stale=before[0]+'&account-mastery60=1';
  await p.evaluate(([k,x])=>localStorage.setItem(k,x),[key,stale]);
  await confirm.click();await status.getByText(/current draft changed/).waitFor();
  assert.deepEqual(await read(),[stale,namedText]);
  await paste(raw);await preview.getByText('Party preview',{exact:true}).waitFor();
  assert.equal(await confirm.isEnabled(),true);
  await confirm.click();
  await p.waitForFunction(()=>new URL(location.href).searchParams.get('p2-unit')==='UN_LW_P_BELL');
  const [current,saves]=await read();const parsed=new URLSearchParams(current);
  assert.equal(parsed.get('p2-unit'),'UN_LW_P_BELL');assert.equal(parsed.has('gear1'),false);
  assert.equal(saves,namedText);
  console.log(route,width,'build',response.headers()['x-workshop-local-revision'],'invalid, preview, cancel, stale confirmation, explicit replace, named save unchanged');
 }finally{await ctx.close();}
}
(async()=>{const r=await fetch(origin+'/party-formation'+destination+'&view=party-export');assert.equal(r.status,200);const raw=await r.text();await mustReject(raw);
const b=await chromium.launch({executablePath:process.env.WORKSHOP_CHROMIUM,headless:true,args:['--no-sandbox']});
try{await run(b,1920,'/party-formation',raw);await run(b,390,'/wbel/formation',raw);}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
