// Run on the local review server with NODE_PATH for Playwright and WORKSHOP_CHROMIUM.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),zlib=require('node:zlib');
const origin=process.env.WORKSHOP_ORIGIN||'http://127.0.0.1:4200';
assert.equal(new URL(origin).hostname,'127.0.0.1','Use the private local preview');
const caps=JSON.parse(zlib.gunzipSync(fs.readFileSync('worker/api-data/equipment.json.gz')));
const counts={};for(const row of Object.values(caps)){const cap=row.data?.cap??'unspecified';counts[cap]=(counts[cap]??0)+1;}
assert.equal(caps.AF_LW_SHI_005.data.cap,99);assert.equal(caps.AF_LW_SWO_028.data.cap,1);
const cases=[
 {gear:'gear2',id:'AF_LW_SHI_005',name:"Charlotte's (FFBE) Shield",units:['UN_LW_P_CRLT','UN_LW_P_VRRE'],current:'Charlotte',dest:'Veritas of the Earth',unique:false},
 {gear:'gear1',id:'AF_LW_SWO_028',name:'Durandal',units:['UN_LW_P_MONT','UN_LW_P_MONT_01'],current:'Mont',dest:'Mont',unique:true}
];
const moveDialog='.party-unequip-dialog';
async function verify(browser,route,width,test){
 const {gear,id,name,units,current,dest,unique}=test;
 const context=await browser.newContext({viewport:{width,height:width===1920?1080:844},isMobile:width<600,hasTouch:width<600});
 try{
  const p=await context.newPage(),errors=[]; p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);
  const params=new URLSearchParams({mode:'4',unit:units[0],'p2-unit':units[1],[gear]:id});
  const response=await p.goto(origin+route+'?'+params);
  assert.equal(response.status(),200);
  const pickUrl=new URL(origin+route);
  pickUrl.search=new URLSearchParams({...Object.fromEntries(params),view:'party-picks',member:'2','for-unit':units[1],slot:gear,q:name,'show-equipped':'1'});
  const results=await (await p.request.get(pickUrl.href)).json();
  assert.equal(unique,results.items.find(r=>r.id===id)?.singleCopy===true);
  const button=p.locator('[data-party-formation-edit="2"][data-party-formation-field="'+gear+'"]');
  const initial=async()=>p.evaluate(()=>localStorage.getItem(document.querySelector('[data-wbel-formation]')?'visions-workshop:wbel-last-party:v1':'visions-workshop:last-party:v1'));
  await button.press('Enter');
  const picker=p.locator('dialog[open]').first(), grid=picker.locator('[data-party-pick-grid]');
  await picker.locator('[data-party-pick-query]').fill(name);
  const option=grid.locator('[data-party-pick-result]').filter({hasText:name}).first();
  await option.waitFor();
  const slotLabel=gear==='gear1'?'Equipment 1|Gear 1':'Equipment 2|Gear 2';
  assert.match(await option.locator('.party-wearer-badge').getAttribute('aria-label'),new RegExp(current+'.*(' + slotLabel + ')'));
  const before=await initial();
  assert.equal(new URLSearchParams(before).get(gear),id);
  await option.click();
  if(unique){
   const dialog=p.locator(moveDialog);await dialog.waitFor();
   const message=await dialog.locator('[data-party-unequip-message]').innerText();
   assert.match(message,new RegExp(current+'.*(' + slotLabel + ').*'+dest));
   assert.equal(await initial(),before,'confirmation has not moved the item');
   await dialog.locator('[data-party-unequip-cancel]').click();
   await dialog.waitFor({state:'hidden'});assert.equal(await initial(),before,'cancel leaves both slots alone');
   await option.click();await dialog.waitFor();
   await dialog.locator('[data-party-move-actions] button').click();
   await dialog.waitFor({state:'hidden'});
  }else{
   assert.equal(await p.locator(moveDialog+'[open]').count(),0,'cap-99 must not open the move dialog');
  }
  await p.waitForFunction(([field,id,single])=>{const q=new URLSearchParams(location.search);return q.get('p2-'+field)===id&&(single?!q.has(field):q.get(field)===id);},[gear,id,unique]);
  const after=new URLSearchParams(await initial());assert.equal(after.get('p2-'+gear),id);assert.equal(after.get(gear),unique?null:id);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({route,width,build:await response.headerValue('x-workshop-local-revision'),item:name,cap:caps[id].data.cap,result:unique?'cancel unchanged; confirm moved one':'both copies equipped'}));
 }finally{await context.close();}
}
(async()=>{const b=await chromium.launch({executablePath:process.env.WORKSHOP_CHROMIUM,headless:true,args:['--no-sandbox']});try{
console.log('Archive cap histogram',counts);
for(const [route,width] of [['/party-formation',1920],['/wbel/formation',390]])for(const test of cases)await verify(b,route,width,test);
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
