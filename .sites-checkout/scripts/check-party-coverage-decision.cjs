const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {createServer}=require('node:http');
const vm=require('node:vm');
const {chromium}=require('playwright');

(async()=>{
const source=fs.readFileSync(path.resolve(__dirname,'../worker/formation-native-coverage.js'),'utf8');
const helpers=vm.runInNewContext(source+'\n({weight:formationCoverageRankWeight,history:formationCoverageHistoryRows})',{});
assert.deepEqual([1,10,11,50,51,500,501,0,null].map(helpers.weight),[100,100,50,50,1,1,.5,null,null]);
const trio=['UN_LW_P_STRN_02','UN_FF5_P_BATZ','UN_LW_P_HLNA_03'];
assert.equal(helpers.history(trio,'GL','2025-05-01','2025-05-31')[0].match,3);
assert.equal(helpers.history(trio,'GL','2026-05-01','2026-05-31').length,0);
assert.equal(helpers.history(trio,'JP','2026-05-01','2026-05-31')[0].match,2);
const {default:worker}=await import(pathToFileURL(path.resolve(__dirname,'../dist/server/index.js')));
const DB={prepare(){return {bind(){return this},async first(){return null},async all(){return {results:[]}}}},async batch(r){return r.map(()=>({results:[]}))}};
const server=createServer(async (req,res)=>{try{
 const reply=await worker.fetch(new Request('http://127.0.0.1'+req.url),{DB});
 res.writeHead(reply.status,Object.fromEntries(reply.headers));res.end(Buffer.from(await reply.arrayBuffer()));
}catch(err){res.writeHead(500);res.end(String(err));}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.WORKSHOP_CHROMIUM,headless:true,args:['--no-sandbox']});
try{
const actual='mode=4&unit=UN_LW_P_STRN_02&p2-unit=UN_FFT_P_GFGR&p3-unit=UN_FF5_P_LENA&card1=VC_LW_CACT_03&card2=VC_LW_ANIM_01&p2-card1=VC_FF13L_MV1&p2-card2=VC_FMAM_MV2&p3-card1=VC_LW_MDEN&p3-card2=VC_LW_RSNC_02';
for(const [width,height] of [[1920,1080],[390,844],[320,800]]){
 const page=await browser.newPage({viewport:{width,height},isMobile:width!==1920,hasTouch:width!==1920});
 const errors=[];page.on('pageerror',err=>errors.push(err.message));
 await page.goto(origin+'/party-formation?'+actual);
 const box=page.locator('[data-pc-decision]');
 await box.scrollIntoViewIfNeeded();
 assert.match(await box.locator('.pc-lineup').innerText(),/Sterne.*[\s\S]*Gaffgarion[\s\S]*Lenna/);
 assert.equal(await box.locator('.pc-swap-label img').count(),2);
 assert.match(await box.locator('.pc-swap-label').innerText(),/Gaffgarion → Bartz/);
 assert.match(await box.locator('.pc-swap').innerText(),/Clean Sweep adds area Courage removal/);
 assert.match(await box.locator('.pc-swap').innerText(),/Blades of Legend breaks physical barriers at range 4 before damage/);
 assert.match(await box.locator('.pc-swap').innerText(),/Shadowblade\+/);
 assert.match(await box.locator('.pc-history').innerText(),/2\/3 of proposed trio/);
 assert.equal(await box.locator('.pc-history-example').count(),2);
 const authentic=await box.locator('.pc-history-example img[src*="/esper-battle-"]').evaluateAll(nodes=>nodes.map(x=>x.getAttribute('src')));
 assert.equal(authentic.length,6);
 const archiveArt=path.resolve(process.env.WORKSHOP_ROOT||path.resolve(__dirname,'..'),'worker','art');
 for(const file of new Set(authentic)){
   assert.match(file,/^\/art\/esper-battle-un-lw-s-(odin|bhmt|bahm|anim-01)\.webp$/);
   const asset=await fetch(origin+file);
   assert.equal(asset.status,200);
   assert.deepEqual(Buffer.from(await asset.arrayBuffer()),fs.readFileSync(path.join(archiveArt,path.basename(file))));
 }
 assert.equal(await box.getByText('Not the recorded loadout').count(),2);
 const exampleLinks=await box.getByRole('link',{name:'Open example in Formation'}).evaluateAll(rows=>rows.map(x=>x.href));
 for(const exampleLink of exampleLinks){
   const forecast=new URL(exampleLink);forecast.searchParams.set('view','party-stats');
   const dto=await(await fetch(forecast)).json();
   assert.deepEqual(dto.invalid,[]);assert.deepEqual(dto.loadoutConflicts,{});
   assert.equal(new Set(dto.boardSlots.map(row=>row.id).filter(Boolean)).size,3);
   assert.equal(new Set([...forecast.searchParams.entries()].filter(([k])=>/card[12]$/.test(k)).map(([,v])=>v)).size,6);
 }
 const firstGap=box.locator('[data-pc-gap]').first();
 assert.match(await firstGap.locator('[data-pc-provider]:visible').first().innerText(),/Helena the Black Rose.*Hex of Undoing/s);
 assert.ok(await firstGap.locator('[data-pc-provider]').count()>3);
 const counts=()=>firstGap.locator('[data-pc-provider]:visible [data-pc-count]').evaluateAll(rows=>rows.map(x=>parseInt(x.textContent,10)));
 const allBefore=await counts();assert.deepEqual(allBefore,allBefore.toSorted((a,b)=>b-a));
 const venn=box.locator('[data-pc-vc-bit]');
 await venn.nth(0).press('Enter');assert.equal(await venn.nth(0).getAttribute('aria-pressed'),'true');
 await venn.nth(1).click(); const overlap=await counts();
 assert.ok(overlap.length>0&&overlap[0]<allBefore[0]);
 assert.deepEqual(overlap,overlap.toSorted((a,b)=>b-a));
 assert.equal(await firstGap.locator('[data-pc-provider]:visible').evaluateAll(rows=>rows.every(r=>r.dataset.pcProvider.split(',')[3]===r.querySelector('[data-pc-count]').textContent.split(' ')[0])),true);
 await venn.nth(1).click();await venn.nth(0).click();assert.deepEqual(await counts(),allBefore);
 assert.match(await box.locator('.pc-gaps').innerText(),/Seal Reraise Removal on hit[\s\S]*Dispel All Buffs[\s\S]*Dispel Protect/);
 assert.ok(await box.evaluate(el=>Array.from(el.querySelectorAll('.pc-unit,.pc-swap,.pc-history>li,.pc-gaps>li')).every(x=>x.scrollWidth<=x.clientWidth+3)));
 const loadout=page.locator('[data-party-selected-unit]');
 assert.equal(await loadout.nth(1).getAttribute('data-party-selected-unit'),'UN_FFT_P_GFGR');
 await page.locator('.pc-advanced > summary').focus();await page.keyboard.press('Enter');assert.equal(await page.locator('details.pc-advanced').getAttribute('open'),'');
 assert.equal(await loadout.nth(1).getAttribute('data-party-selected-unit'),'UN_FFT_P_GFGR');
 const geometric=await box.evaluate(x=>{
   const bounds=n=>Math.round(n.getBoundingClientRect().width);
   const font=n=>parseFloat(getComputedStyle(n).fontSize);
   const visible=n=>Boolean(n.offsetWidth&&n.offsetHeight);
   return {
     provider:[...x.querySelectorAll('[data-pc-provider]')].filter(visible).map(n=>[bounds(n.querySelector('.pc-portrait')),font(n.querySelector('strong')),font(n.querySelector('[data-pc-count]'))]),
     example:[...x.querySelectorAll('.pc-example-slot')].map(n=>[bounds(n.querySelector('.pc-portrait')),font(n.querySelector('.pc-slot-name')),n.scrollWidth<=n.clientWidth+3]),
     label:[...x.querySelectorAll('.pc-example-slot .pc-slot-label')].map(n=>n.textContent)
   };
 });
 assert.ok(geometric.provider.length>=3&&geometric.provider.every(([portrait,ability,count])=>portrait>=44&&ability>=14&&count>=13));
 assert.ok(geometric.example.length===18&&geometric.example.every(([portrait,name,noOverflow])=>portrait>=44&&name>=14&&noOverflow));
 assert.deepEqual(geometric.label.slice(0,3),['Esper','Main VC','Sub VC']);
 if(process.env.WORKSHOP_PFV_SCREENSHOTS&&(width===1920||width===390)){
   await box.locator('.pc-history-example').first().screenshot({path:path.join(process.env.WORKSHOP_PFV_SCREENSHOTS,'example-'+width+'.png')});
   await box.locator('[data-pc-gap]').first().screenshot({path:path.join(process.env.WORKSHOP_PFV_SCREENSHOTS,'providers-'+width+'.png')});
 }
 console.log('PFV width '+width+' · gear '+geometric.example[0][0]+'px · provider '+geometric.provider[0][0]+'px · names fit');
 assert.equal(await box.locator('h3').first().innerText(),'How your team secures the KO');
 assert.ok(await box.evaluate(el=>el.querySelector('.pc-gaps').compareDocumentPosition(el.querySelector('.pc-history'))&Node.DOCUMENT_POSITION_FOLLOWING));
 assert.equal(await page.locator('select[data-swap-goal]').count(),0);
 assert.equal(await page.locator('[data-pc-bestowed-unit]').count(),3);
 assert.equal(await page.locator('[data-native-swap-result]').count(),0);
 assert.match(await page.locator('.pc-bestowed').textContent(),/Signature preview, not equipped/);
 const goalLabel=page.locator('.pc-goal-chip').filter({has:page.locator('input[value="protect"]')});
 await goalLabel.click();
 await page.waitForFunction(()=>document.querySelector('[data-swap-goal][value="protect"]')?.checked&&document.querySelector('[data-native-swap-result]'));
 assert.equal(await page.locator('.pc-advanced').getAttribute('open'),'');
 assert.deepEqual(errors,[]);
 await page.close();
}
const actualQuery=new URLSearchParams(actual);
actualQuery.set('mode','1');
const response=await fetch(origin+'/party-formation?view=party-stats&'+actualQuery);
assert.equal(response.status,200);
assert.doesNotMatch((await response.json()).nativeCoverage,/Historical fresh-team clears/);
actualQuery.set('mode','4');actualQuery.set('swap-group','Fists');
const restricted=await (await fetch(origin+'/party-formation?view=party-stats&'+actualQuery)).json();
if(!restricted.nativeCoverage.includes('Verified 6/6'))assert.doesNotMatch(restricted.nativeCoverage,/class="pc-swap"/);
const copy=await(await fetch(origin+'/party-formation?view=party-stats&'+new URLSearchParams({mode:4,unit:trio[1],'p2-unit':trio[0],'p3-unit':trio[2]}))).json();
assert.match(copy.nativeCoverage,/Exact current trio/);assert.match(copy.nativeCoverage,/2\/3 of current trio/);
const lone=await(await fetch(origin+'/party-formation?view=party-stats&unit='+trio[0])).json();
assert.doesNotMatch(lone.nativeCoverage,/data-pc-decision/);
console.log('Party Coverage: 1920/390/320 widths, exact player lineup, swap/icons/abilities, effect gaps, keyboard, no mutation, history windows/rank bands and constraints passed.');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
