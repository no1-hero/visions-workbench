const {chromium}=require('playwright'),a=require('node:assert/strict');
const origin='http://127.0.0.1:4200',root=origin+'/_offline/wotv-record-workbench',unitID='UN_FF7_P_AERT';
const fam='SK_FF7_AERT_M_3',ray='SK_FF7_EC_AERT_C_01B';
const click=(p,n)=>p.getByRole('button',{name:n,exact:true}).click();
(async()=>{
 const probe=await fetch(root+'/app.js',{cache:'no-store'}),js=await probe.text();
 a.match(js,/Exact saved targeting tuple/);a.match(js,/protectiveFamiliarCastPresets/);
 const rev=probe.headers.get('x-workshop-local-revision');
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
 const p=await b.newPage({viewport:{width:1920,height:925},acceptDownloads:false});
 const faults=[],exports=[];p.on('pageerror',e=>faults.push(e.message));p.setDefaultTimeout(22000);
 await p.route(/\/(review-zip|download(?:\/|$))/i,x=>{exports.push(x.request().url());return x.abort()});
 await p.goto(root+'?unit='+unitID);
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable catalog and cast verification');
 await Promise.all([p.waitForURL(/\bpack=/),click(p,'Start edit pack')]);
 const d=p.locator('dialog[open]').last(),cats=p.getByRole('group',{name:'Unit dossier categories'});
 async function card(id,cat){
   if(!await cats.isVisible())await p.locator('#kitTab').click();
   await cats.getByRole('button',{name:cat}).click();
   const c=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();
   if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();
   return c;
 }
 const rc=await card(ray,/^Active Abilities/);
 await click(rc,'Edit ability');await click(d,'Effects');
 const adv=d.locator('[data-effect-lane=t_buffs] .effect-native-lane-tools');
 await adv.locator(':scope > summary').click();
 await click(adv,'Link original target Buff');
 const search=adv.getByRole('searchbox',{name:'Search direct target source links'});
 const all=adv.getByRole('region',{name:'All Launcher Buff records'});
 await all.getByText(/23,931 Launcher Buff matches/).waitFor();
 await click(all,'More Launcher results');await all.getByText(/showing 19.36/).waitFor();
 await search.fill('evas');await all.getByText(/1,407 Launcher Buff matches/).waitFor();
 await adv.getByText('6 source matches; showing 6',{exact:true}).waitFor({state:'attached'});
 await search.fill('BUFF_LW_WHM_S_3_T');
 const shell=all.locator('[data-catalog-record="BUFF_LW_WHM_S_3_T"]');
 await shell.getByText(/Reference only/).waitFor();
 a.equal(await shell.getByRole('button').count(),0);
 a.equal(await adv.getByRole('button',{name:'Link to Target',exact:true}).isDisabled(),true);
 await search.fill('not-a-real-effect-zzzz');
 await all.getByText('No Launcher Buff records match this search.',{exact:true}).waitFor();
 await click(d,'Cancel');
 console.log('PASS screenshot path: six verified links, 1,407 full-catalog matches, paging, exact blocked Shell, no-result');
 let famCard=await card(fam,/^Buffs/);
 await click(famCard,'Edit ability');
 const radius=d.locator('input[data-path=\'["eff_l"]\']:visible');a.equal(await radius.inputValue(),'1');
 const live=d.getByRole('region',{name:'Live targeting preview'});
 const grid=live.locator('[data-live-targeting][data-state=ready] .ability-tile-grid');
 await grid.waitFor();
 a.equal(await grid.locator('.tile-effect').count(),8);
 const beforeDraft=await p.evaluate(()=>testTargetState());
 await radius.fill('2');
 await live.getByText('2 tiles from the center',{exact:true}).waitFor();
 a.equal(await grid.locator('.tile-effect').count(),24);
 const cell=(x,y)=>grid.locator('span').nth((y+6)*13+x+6);
 a.equal(await cell(2,2).getAttribute('class'),'tile-effect');
 a.equal(await cell(3,0).getAttribute('class'),'tile-empty');
 a.equal(await p.evaluate(()=>testTargetState()),beforeDraft);
 console.log('PASS radius 1 to 2 updates 8 to 24 effect cells before Save; square corner included; out-of-range excluded; no draft writes');
 await click(d,'Save to TEST');await d.waitFor({state:'hidden'});await p.reload();
 famCard=await card(fam,/^Buffs/);
 const aim=()=>famCard.locator('.unit-dossier-ability-body:not(.dossier-original-reference .unit-dossier-ability-body) .dossier-archive-aim[data-state=ready]').first();
 await aim().getByText('Square',{exact:true}).waitFor();
 await aim().getByText(/2 tiles from the center/).waitFor();
 a.equal(await aim().locator('.ability-tile-grid .tile-effect').count(),24);
 await famCard.getByText('Magic damage barrier: 35% reduction for 3 hits at max rank.',{exact:true}).waitFor();
 const before=await p.evaluate(fam=>data.records['Skill:'+fam].raw,fam);
 await click(famCard,'Edit ability');
 const shape=d.locator(`select[data-path='["eff_s"]']:visible`);
 const delivery=d.locator(`select[data-path='["eff_type"]']:visible`);
 a.deepEqual(await delivery.locator('option').allTextContents(),['Grant a barrier','Apply linked effects','Recovery or CT gain','Cleanse statuses','Remove debuffs and cleanse selected statuses']);
 a.equal(await delivery.locator('option:disabled').count(),0);
 // Reproduce the blocked screenshot: choose Plus at radius 2, not a fresh cast preset.
 await shape.selectOption('0');
 await live.getByText(/allowed in TEST/).waitFor();
 a.equal(await grid.locator('.tile-effect').count(),8);
 await click(d,'Save to TEST');await d.waitFor({state:'hidden'});await p.reload();
 famCard=await card(fam,/^Buffs/);
 await aim().getByText(/plus, 2-tile radius/i).waitFor();
 a.equal(await aim().locator('.ability-tile-grid .tile-effect').count(),8);
 console.log('PASS exact blocked screenshot: named options enabled, Plus at radius 2 previews, saves and refreshes');
 const state=()=>p.evaluate(fam=>{
   const c=copies[variants[unit.id]?.kit['Skill:'+fam]];
   return {raw:data.records['Skill:'+fam].raw,after:c?materializeFullFork(unit)?.['Skill:'+c.iname]:null};
 },fam);
 const keys=['range_s','range_l','range_h','eff_s','eff_l','eff_h','eff_type'];
 for(const [range,shape] of [[1,0],[2,1]]){
   await click(famCard,'Edit ability');
   const presets=d.getByText('Launcher cast templates',{exact:true});
   if(await presets.locator('..').getAttribute('open')===null)await presets.click();
   await click(d,'Cast range '+range);
   await d.getByRole('region',{name:'Live targeting preview'}).getByText(/Choose a center tile/).waitFor();
   await click(d,'Save to TEST');await d.waitFor({state:'hidden'});await p.reload();
   famCard=await card(fam,/^Buffs/);
   await aim().getByRole('heading',{name:'TEST targeting',exact:true}).waitFor();
   await aim().getByText(/Choose a center tile/).waitFor();
   await aim().getByText('Exact saved targeting tuple',{exact:true}).click();
   a.equal(await aim().getByText('range_l',{exact:true}).locator('..').locator('dd').innerText(),String(range));
   const s=await state();a.deepEqual(s.raw,before);
   a.deepEqual(keys.map(k=>s.after[k]),[shape,range,1,0,1,1,4]);
   a.equal(s.after.target,10);a.equal(s.after.selfsel,1);a.equal(s.after.cost_mp,44);
   a.deepEqual(s.after.barrier,before.barrier);a.deepEqual(s.after.t_buffs,before.t_buffs);
   a.equal(await aim().locator('.ability-tile-grid .tile-effect').count(),range===1?4:5);
   console.log('PASS range '+range+' survived refresh with exact native cast tuple and unchanged barrier payload, cost and original');
 }
 const query=await p.evaluate(({unitID,fam})=>new URLSearchParams({unit:unitID,id:fam,revision:data.revision}).toString(),{unitID,fam});
 for(const args of ['&cast=3','&cast=constructor','&cast=1&geometry='+encodeURIComponent('{"range_l":2}')])
   a.equal((await p.request.get(root+'/ability-detail?'+query+args)).status(),422);
 await click(famCard,'Edit ability');await click(d,'Original cast controls');await click(d,'Save to TEST');
 await d.waitFor({state:'hidden'});await p.reload();await card(fam,/^Buffs/);
 const s=await state();
 if(s.after){a.equal(s.after.range_l,undefined);a.equal(s.after.eff_l,1);a.equal(s.after.eff_type,1);}
 a.deepEqual(faults,[]);a.deepEqual(exports,[]);
 console.log('PASS remove/refresh and mismatched cast rejected, served build '+rev);
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

