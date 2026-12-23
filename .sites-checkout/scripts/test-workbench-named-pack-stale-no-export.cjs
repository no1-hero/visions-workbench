const {chromium}=require('playwright'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT';
const click=(p,n)=>p.getByRole('button',{name:n,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
for(const width of [390,1440]){
 const ctx=await b.newContext({viewport:{width,height:900},acceptDownloads:false}),first=await ctx.newPage(),other=await ctx.newPage(),err=[],exports=[];
 await ctx.route(/review-zip|download/i,r=>{exports.push(r.request().url());return r.abort()});
 for(const p of [first,other])p.on('pageerror',e=>err.push(e.message));
 if(process.env.WB_REVIEW_STALE_CANDIDATE)await ctx.route(root+'/app.js',r=>r.fulfill({path:path.join(process.env.WB_REVIEW_STALE_CANDIDATE,'app.js'),contentType:'application/javascript'}));
 const ready=p=>p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);
 await first.goto(root+'?unit='+uid);await ready(first);
 await first.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable named pack stale QA');await Promise.all([first.waitForURL(/pack=/),click(first,'Start edit pack')]);await ready(first);
 const packURL=first.url();
 const edit=async(p,n)=>{await p.locator('#kitTab').click();await click(p,'Edit TEST stats');const d=p.getByRole('dialog');await click(d,'Highest tier');await d.locator('input[data-path=\'["status",2,"mnd"]\']').fill(String(n));await click(d,'Save to TEST');await d.waitFor({state:'hidden'});};
 const raw=p=>p.evaluate(()=>{const u=unit.id,c=copies[variants[u].key];return materializeFullFork(unit)['Unit:'+c.iname].status[2].mnd;});
 await edit(first,5);a.equal(await raw(first),5);
 await first.locator('#reviewTab').click();const section=first.locator('.review-zip').last(),validate=section.getByRole('button',{name:'Validate maintainer ZIP'}),offline=section.getByRole('button',{name:'Download Offline bundle (ZIP)'}),download=section.getByRole('button',{name:'Download maintainer ZIP'});
 a.equal(await validate.isEnabled(),true);a.equal(await offline.isEnabled(),true);a.equal(await download.isDisabled(),true);
 await other.goto(packURL);await ready(other);a.equal(await raw(other),5);await edit(other,6);a.equal(await raw(other),6);
 await section.getByRole('status').filter({hasText:'This draft changed in another tab.'}).waitFor();
 a.equal(await validate.isDisabled(),true);a.equal(await offline.isDisabled(),true);a.equal(await download.isDisabled(),true);
 const latest=await other.evaluate(()=>localStorage.getItem(storeKey));
 a.equal(await first.evaluate(()=>localStorage.getItem(storeKey)),latest);
 await first.reload();await ready(first);a.equal(await raw(first),6);await first.locator('#reviewTab').click();
 a.equal(await validate.isEnabled(),true);a.equal(await offline.isEnabled(),true);
 a.equal(await first.evaluate(()=>localStorage.getItem(storeKey)),latest);
 a.deepEqual(exports,[]);a.deepEqual(err,[]);console.log(width,'PASS named-pack stale Review disables both ZIP paths, reload resolves newest SPR without touching export');await ctx.close();
}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

