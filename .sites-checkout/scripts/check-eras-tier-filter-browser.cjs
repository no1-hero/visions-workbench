// Canonical loopback preview; provide Playwright using NODE_PATH and WORKSHOP_CHROMIUM.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const origin=process.env.WORKSHOP_ORIGIN||'http://127.0.0.1:4200';
const get=(route,params={})=>fetch(origin+route+'?'+new URLSearchParams(params));
const data=async(route,params={})=>{const r=await get(route,{...params,view:'results'});assert.equal(r.status,200);const j=await r.json();
return {count:j.total,ids:[...new Set([...j.html.matchAll(/href="\/pages\/(un-[a-z0-9-]+)[?"#]/g)].map(m=>m[1].toUpperCase().replaceAll('-','_')))]};};
async function check(){
 const [uber,ou,nu,rubl,unlisted]=await Promise.all(['Ubers','OU','NU','RUBL','unlisted'].map(t=>data('/units',{'eras-tier':t})));
 assert(uber.ids.includes('UN_LW_P_JEDN_04'));assert(!uber.ids.includes('UN_LW_P_JEDN_03'));assert(!uber.ids.includes('UN_LW_P_MONT_10'));
 assert(ou.ids.includes('UN_LW_P_JEDN_03'));assert(!ou.ids.includes('UN_LW_P_JEDN_04'));assert(nu.ids.includes('UN_LW_P_MONT'));
 assert(!uber.ids.includes('UN_LW_P_MONT'));assert.equal(rubl.count,0);assert(unlisted.ids.includes('UN_FF15_P_NCTS'));
 const all=await data('/units'),invalid=await data('/units',{'eras-tier':'Invalid'});
 assert.deepEqual(all,invalid);
 const combined=await data('/units',{'eras-tier':'OU,Ubers'});
 assert.equal(combined.count,uber.count+ou.count);
 for(const route of ['/wbel/units','/custom-units']){
  const [first,test]=await Promise.all([get(route),get(route,{'eras-tier':'Ubers'})]);
  if(route==='/wbel/units'&&first.status===403){assert.equal(test.status,403);continue;}
  assert.equal(first.status,200);assert.equal(test.status,200);
  assert(!(await test.text()).includes('data-eras-tier-filter'),route);
  assert.deepEqual(await data(route),await data(route,{'eras-tier':'Ubers'}));
 }
 console.log('Exact archive variants and unlisted cases',JSON.stringify({u:uber.count,o:ou.count,n:nu.count,rubl:rubl.count,all:all.count,unlisted:unlisted.count}));
}
async function browserCheck(b,width){
 const ctx=await b.newContext({viewport:{width,height:width===1920?1080:844},isMobile:width<600,hasTouch:width<600});
 try{
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(12000);
  const response=await p.goto(origin+'/units?q=Jayden');
  const chips=p.locator('[data-eras-tier-filter]');
  const advanced=p.locator('[data-roster-advanced-search]');
  await chips.waitFor({state:'hidden'});
  assert.equal(await p.getByRole('checkbox',{name:'Remember filters',exact:true}).count(),1);
  assert.equal(await p.getByRole('link',{name:'Compare native unit stats'}).count(),1);
  await advanced.locator('summary').press('Enter');
  await chips.waitFor({state:'visible'});
  const item=id=>p.locator('[data-roster-results] .roster-tile[href*="/pages/'+id+'?"]');
  await item('un-lw-p-jedn-03').waitFor();await item('un-lw-p-jedn-04').waitFor();
  await chips.locator('label').filter({hasText:'Ubers'}).click();
  await item('un-lw-p-jedn-03').waitFor({state:'hidden'});await item('un-lw-p-jedn-04').waitFor();
  assert.equal(await p.locator('.unit-browser-era-indicator').isVisible(),true);
  await chips.locator('input[value=OU]').press('Space');
  await item('un-lw-p-jedn-03').waitFor();assert.equal(await chips.locator('input:checked').count(),2);
  const result=await chips.evaluate(el=>{const r=el.getBoundingClientRect();return [r.left,r.right,innerWidth]});
  assert(result[0]>=-1&&result[1]<=result[2]+1,result.join(','));
  await p.locator('[data-filter-clear]').click();
  await p.waitForFunction(()=>!new URL(location.href).searchParams.has('eras-tier'));
  assert.equal(await chips.locator('input:checked').count(),0);
  assert.equal(await p.locator('.unit-browser-era-indicator').isVisible(),false);
  assert.deepEqual(errors,[]);
  console.log('Unit Browser',width,'px build',response.headers()['x-workshop-local-revision'],'Eras folded by default, keyboard opens; exact tier and Reset');
 }finally{await ctx.close();}
}
(async()=>{
 await check();
 const b=await chromium.launch({executablePath:process.env.WORKSHOP_CHROMIUM,headless:true,args:['--no-sandbox']});
 try{for(const w of [390,1920])await browserCheck(b,w);}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
