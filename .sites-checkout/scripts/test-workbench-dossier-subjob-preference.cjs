
const a=require('node:assert/strict'),{chromium}=require('playwright'),fs=require('node:fs');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const buttons='[data-dossier-hide-subjobs]';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const ctx=await b.newContext({viewport:{width:1440,height:900},acceptDownloads:false});
const clean=await b.newContext({viewport:{width:1440,height:900},acceptDownloads:false});
const errors=[],exports=[];
async function page(c){
 const p=await c.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>errors.push(e.message));
 await p.route(/review-zip|download/i,r=>{exports.push(r.request().url());return r.abort()});
 if(process.env.WB_SUBJOB_CANDIDATE)await p.route(root+'/app.js',r=>r.fulfill({body:fs.readFileSync(process.env.WB_SUBJOB_CANDIDATE),contentType:'application/javascript'}));
 return p;
}
const p=await page(ctx),res=await p.goto(root+'?unit=UN_FF7_P_AERT');
async function pressed(p,want,why){const b=p.locator(buttons);await b.waitFor();a.equal(await b.getAttribute('aria-pressed'),String(want),why);}
await pressed(p,false,'clean browser starts with inherited subjobs shown');
const stamp=()=>p.evaluate(()=>localStorage.getItem(storeKey));const originalStamp=await stamp();
const source=await p.evaluate(()=>unitDossierSourceRows(unit).filter(r=>r.tab==='Active Abilities').map(r=>[r.id,r.group]));
a.ok(source.some(([,g])=>g===2)&&source.some(([,g])=>g===1||g===3));
await p.locator(buttons).click();await pressed(p,true,'toggle responds before refreshing');
await p.reload();await pressed(p,true,'hide preference survives reloading the real page');
const visible=await p.locator('.unit-dossier-job-group > details.unit-dossier-ability').evaluateAll(xs=>xs.map(x=>x.dataset.dossierSkill));
a.deepEqual(visible,source.filter(([,g])=>g!==1&&g!==3).map(([id])=>id));
const sibling=await page(ctx);await sibling.goto(root+'?unit=UN_FF7_P_BART');await pressed(sibling,true,'another unit/new tab uses the same browser preference');await sibling.close();
await p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Abilities',exact:true}).click();
const alt=p.getByRole('button',{name:'Show subjob abilities',exact:true});await alt.click();
await p.reload();await pressed(p,false,'show restores default and survives refresh across both entry points');
a.equal(await stamp(),originalStamp,'preference must not mutate the draft');
await p.locator(buttons).click();
const other=await page(clean);await other.goto(root+'?unit=UN_FF7_P_AERT');await pressed(other,false,'separate browser context unaffected');
a.deepEqual(errors,[]);a.deepEqual(exports,[]);
console.log('PASS build',res.headers()['x-workshop-local-revision'],'Hide and Show survive reload, main-as-sub stays visible, same-browser units share, separate browser and TEST storage unchanged.');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

