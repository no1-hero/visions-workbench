
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const bytes=await readFile(process.env.HORNET_CANDIDATE||new URL('../dist/server/index.js',import.meta.url));
const {default:worker,tableData,hollowKnightKits,workshopReliquaryEquipment}=await import('data:text/javascript;base64,'+Buffer.concat([bytes,Buffer.from('\nexport {tableData,hollowKnightKits,workshopReliquaryEquipment};')]).toString('base64'));
const DB={prepare(){return {bind(){return this},async first(){return null;}}},async batch(a){return a.map(()=>({results:[]}));}};
const get=async path=>{
 const r=await worker.fetch(new Request('https://workshop.test'+path),{DB});
 assert.equal(r.status,200,path);return r.text();
};
const fragment=(html,id)=>html.split('data-report-view="report-'+id+'"')[1]?.split(/data-report-view="report-/)[0]||'';
const horn='/pages/un-hk-p-horn',html=await get(horn),eq=fragment(html,'equipment');
const kit=hollowKnightKits['un-hk-p-horn'];
assert(eq);
assert(!html.includes('data-report-view="report-revised-kit"'));
for(const t of ['Unit-specific weapons','Legendary Reliquary weapons','Trust Master Reward','Unit &amp; main-job equipment'])assert(eq.includes(t),t);
assert(eq.includes('/equipment/'+kit.weapon.slug));
assert(eq.includes('data-benefit-scope="general"')&&eq.includes('data-benefit-scope="unit"'));
assert(eq.includes(kit.weapon.general[0]));
for(const benefit of kit.weapon.exclusive)assert(eq.includes(benefit),benefit);
assert.match(eq,/Princess Protector uses standard Katana eligibility in this proposal/);
assert.match(eq,/Eligible in proposal/);
assert.match(eq,/No Trust Master Reward is specified for Hornet/);
assert.match(eq,/No additional equipment with an exact Hornet or Princess Protector benefit is confirmed/);
assert.match(eq,/Before|Do not add the workbook|Revised TEST weapon/);
assert((await get('/hollow-knight/implementation')).includes(kit.weapon.name));
assert((await get('/equipment/'+kit.weapon.slug)).includes(horn));
const slots=[...eq.matchAll(/href="\/equipment\/(AF_[A-Z0-9_]+)"/g)].map(m=>m[1]);
assert.deepEqual(slots,['AF_LW_KAT_004_1']);
assert(Object.hasOwn(workshopReliquaryEquipment.items,slots[0].slice(0,-2)));
const data=await tableData('equipment');
assert.deepEqual(data[slots[0]].data.cat,[4]);
assert.equal(data[slots[0]].data.equip,'AEC_KATANA');
assert((await get('/equipment/'+slots[0])).includes('Heaven'));
assert.doesNotMatch(eq,/Virtuous Contract|Virtuous Treaty|Glaciela|AF_NIER_/);
assert.match(await get('/pages/un-hk-p-lace'),/data-report-view="report-revised-kit"/);
assert.match(await get('/pages/un-hk-p-kngt'),/data-report-view="report-revised-kit"/);
const pilot2B=await get('/pages/un-nier-p-n2tb');
assert(fragment(pilot2B,'equipment').includes('Trust Master Reward'));
const glacielaIds=['un-lw-p-grsr-01','un-lw-p-grsr-02','un-lw-p-grsr-04','un-lw-p-grsr-03','un-lw-p-grsr'];
const glacier=(await Promise.all(glacielaIds.map(id=>get('/pages/'+id)))).find(page=>/<title>[^<]*Glaciela[^<]*Flagbearer of Reform/i.test(page));
assert(glacier,'Glaciela Flagbearer of Reform source');
assert(fragment(glacier,'equipment').includes('Unit &amp; main-job equipment'));
if(process.env.WORKSHOP_PLAYWRIGHT==='1'){
 const {chromium}=createRequire(import.meta.url)('playwright');
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
  for(const width of [1280,1920]){
    const page=await b.newPage({viewport:{width,height:860}});
    if(!process.env.FILTER_TEST_LIVE)await page.route('http://127.0.0.1:4200'+horn,r=>r.fulfill({status:200,contentType:'text/html; charset=utf-8',body:html}));
    await page.goto('http://127.0.0.1:4200'+horn);
    const tab=page.getByRole('tab',{name:'Equipment',exact:true});
    if(await tab.count())await tab.click();
    else await page.locator('[data-report-tabs] a').filter({hasText:'Equipment'}).click();
    const block=page.locator('[data-report-view="report-equipment"]');
    await block.getByRole('heading',{name:'Trust Master Reward'}).waitFor({state:'visible'});
    assert(await block.getByRole('link',{name:kit.weapon.name}).isVisible());
    assert.equal(await page.locator('[data-report-tabs]').getByText('Revised kit',{exact:true}).count(),0);
    assert(await block.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    await page.close();
  }
 }finally{await b.close()}
}
console.log('Hornet equipment sections, workbook and revised proposal, proposal-only Reliquary eligibility, exact links, donor pages and exclusions verified.');

