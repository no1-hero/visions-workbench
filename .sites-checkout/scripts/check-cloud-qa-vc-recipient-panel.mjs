import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
const bundle=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(bundle).toString('base64'));
const owner='formation-fixture@example.test',headers={'oai-authenticated-user-email':owner};
const DB={prepare(){return {bind(){return this},async first(){return null},async all(){return {results:[]}}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const sandbox=path=>worker.fetch(new Request('https://workshop.test'+path,{headers}),{DB,WORKSHOP_OWNER_EMAIL:owner});
const query='?mode=4&unit=UN_LW_P_ELSR&p2-unit=UN_LW_P_BELL&p3-unit=UN_LW_P_PHBE&card1=VC_LW_SERL&card2=VC_FFT_MV1&p2-card1=VC_LW_CHCB1_01';
const paths=['/party-formation','/wbel/formation'];
const pickerIcons=JSON.parse(await readFile(new URL('../worker/vc-reference-art.json',import.meta.url),'utf8'));
for(const path of paths){
 const response=await sandbox(path+query);
 assert.equal(response.status,200,path);
 const html=await response.text();
 assert.match(html,/data-vc-recipient-matrix><div class="vc-recip-panel">/);
 const payload=await (await sandbox(path+query+'&view=party-stats')).json();
 const panel=payload.vcRecipientMatrix;
 assert.equal((panel.match(/<article class="vc-recip-card">/g)||[]).length,3);
 assert.match(panel,/(?:Main|Sub).*Unit [12]/);assert.match(panel,/Sub.*Unit 1/);
 assert.match(panel,/data-recipient-state="Yes"/);
 assert.match(panel,/data-recipient-state="No"/);
 assert.match(panel,/Not eligible for this unit or mode/);
 assert.match(panel,/aria-label="Exact party effects"/);
 assert.match(panel,/Arena &amp; Guild War/);
 assert.doesNotMatch(panel,/<(?:select|details)|style="/);
 assert.match(panel,/<img src="\/art\//);
 for(const id of ['VC_LW_SERL','VC_FFT_MV1','VC_LW_CHCB1_01']){
  assert(pickerIcons[id],id);
  assert(panel.includes('src="/art/'+pickerIcons[id]+'"'),id+' uses exact authentic picker box art');
 }

}
console.log('Formation + WBEL: initial and refreshed routes, exactly 3 card rows, real artwork, per-recipient exclusions and exact effects passed.');
if(!process.env.WORKSHOP_CHROME||!process.env.WORKSHOP_PLAYWRIGHT)process.exit(0);
const {chromium}=createRequire(import.meta.url)(process.env.WORKSHOP_PLAYWRIGHT);
const server=createServer(async(req,res)=>{try{const r=await sandbox(req.url);res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));}catch(e){res.writeHead(500);res.end(String(e))}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.WORKSHOP_CHROME});
try{
 for(const width of [320,390,1280]){
  const page=await browser.newPage({viewport:{width,height:880}});
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  try {
   await page.goto(origin+paths[0]+query);
   const panel=page.locator('.vc-recip-panel');
   assert(await panel.getByRole('heading',{name:'Vision Card recipients'}).isVisible());
   assert.equal(await panel.locator('.vc-recip-card').count(),3);
   const dimensions=await panel.evaluate(node=>({page:document.documentElement.scrollWidth,width:window.innerWidth,panel:node.scrollWidth,client:node.clientWidth}));
   assert(dimensions.page<=dimensions.width+1,JSON.stringify(dimensions));
   assert(dimensions.panel<=dimensions.client+1,JSON.stringify(dimensions));
   console.log(width+'px: always-visible concise cards fit without scrolling across the page.');
  }finally{await page.close()}
 }
}finally{await browser.close();server.close()}
