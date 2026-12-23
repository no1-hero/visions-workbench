const {chromium}=require('playwright'),a=require('node:assert/strict'),path=require('node:path'),{performance}=require('node:perf_hooks');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench?unit=UN_FF7_P_AERT';const click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
for(const [width,height] of [[1003,638],[1440,900],[390,844]]){
 const p=await b.newPage({viewport:{width,height},acceptDownloads:false}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/review-zip|download/i,r=>r.abort());
 if(process.env.WB_UX_CANDIDATE)await p.route('http://127.0.0.1:4200/_offline/wotv-record-workbench/app.js',r=>r.fulfill({path:process.env.WB_UX_CANDIDATE,contentType:'application/javascript'}));const start=performance.now(),res=await p.goto(root);await p.locator('.unit-dossier-editor').waitFor();const first=Math.round(performance.now()-start);
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable UX audit');await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);
 await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:/^Active Abilities/}).click();
 const card=p.locator('.unit-dossier-job-group > [data-dossier-skill="SK_FF7_EC_AERT_C_01B"]').first();if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();
 const openAt=performance.now();await click(card,'Edit ability');const d=p.locator('dialog[open]').last();await d.getByRole('navigation',{name:'Ability editor pages'}).waitFor();const open=Math.round(performance.now()-openAt);
 await click(d,'Settings');const field=d.locator('input[data-path=\'["$hitTakenCap"]\']');await field.waitFor();
 const metrics=await d.evaluate(el=>{const r=el.getBoundingClientRect(),nav=el.querySelector('[aria-label="Ability editor pages"]'),buttons=[...nav.querySelectorAll('button')],foot=el.querySelector('.test-edit-footer');return {dialogWidth:r.width,dialogHeight:r.height,overflow:el.scrollWidth-el.clientWidth,bodyOverflow:document.documentElement.scrollWidth-innerWidth,navButtons:buttons.length,minNavHeight:Math.min(...buttons.map(b=>b.getBoundingClientRect().height)),footerHeight:foot.getBoundingClientRect().height,settingsControls:el.querySelectorAll('input[data-path],select[data-path]').length};});
 a.ok(metrics.overflow<=1&&metrics.bodyOverflow<=1);
 await p.screenshot({path:path.join(process.env.WB_UX_DIR,'settings-'+width+'.png')});
 await field.fill('5');await field.blur();await click(d,'Effects');await d.getByText('Add effect or link a template',{exact:true}).click();await click(d,'Add target effect');
 const search=d.getByRole('searchbox',{name:'Search templates'}),searchStart=performance.now();await search.fill('BUFF_FF7_AERT_M_2');await d.locator('[data-catalog-record="BUFF_FF7_AERT_M_2"]').waitFor();const searchMs=Math.round(performance.now()-searchStart);
 const layout=await d.evaluate(el=>{const r=el.getBoundingClientRect(),head=el.querySelector('.test-edit-head').getBoundingClientRect(),nav=el.querySelector('[aria-label="Ability editor pages"]').getBoundingClientRect(),body=el.querySelector('.test-edit-body').getBoundingClientRect(),footer=el.querySelector('.test-edit-footer').getBoundingClientRect();return {head:head.top>=r.top-1&&head.bottom<=r.bottom+1,nav:nav.top>=r.top-1&&nav.bottom<=r.bottom+1,footer:footer.top>=r.top-1&&footer.bottom<=r.bottom+1,bodyHeight:body.height,outerScroll:el.scrollTop};});
 console.log(width,layout);a.equal(layout.head,true);a.equal(layout.nav,true);a.equal(layout.footer,true);a.ok(layout.bodyHeight>=(width<=1003?300:100));a.equal(layout.outerScroll,0);
 await p.screenshot({path:path.join(process.env.WB_UX_DIR,'effects-'+width+'.png')});
 await click(d,'Review changes');await p.screenshot({path:path.join(process.env.WB_UX_DIR,'pending-'+width+'.png')});
 await click(d,'Save to TEST');await d.waitFor({state:'hidden'});await p.locator('#reviewTab').click();const exportButton=p.getByRole('button',{name:'Download Offline bundle (ZIP)',exact:true});a.equal(await exportButton.count(),1);const exportRect=await exportButton.boundingBox();console.log('exportButton',width,exportRect);if(width===1003)a.ok(exportRect.y+exportRect.height<=height,'Offline ZIP button in compact desktop initial viewport');await p.screenshot({path:path.join(process.env.WB_UX_DIR,'review-'+width+'.png')});
 a.deepEqual(errors,[]);console.log(JSON.stringify({revision:res.headers()['x-workshop-local-revision'],width,height,firstMs:first,editorMs:open,searchMs,...metrics}));await p.close();
}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

