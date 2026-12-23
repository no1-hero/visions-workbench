import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.WORKSHOP_PLAYWRIGHT);
const body=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(body).toString('base64'));
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const server=createServer(async(req,res)=>{try{const reply=await worker.fetch(new Request('http://workshop.test'+req.url),{DB});res.writeHead(reply.status,Object.fromEntries(reply.headers));res.end(Buffer.from(await reply.arrayBuffer()));}catch(error){res.writeHead(500);res.end(String(error));}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.WORKSHOP_CHROME});
try{
 for(const width of [320,390]){
  const context=await browser.newContext({viewport:{width,height:850}});
  await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  const page=await context.newPage();
  try {
   page.setDefaultTimeout(8000);
   const base='/party-formation?mode=2&unit=UN_LW_P_ELSR&p2-unit=UN_LW_P_BELL&p3-unit=UN_LW_P_PHBE&card1=VC_LW_SERL&card2=VC_FFT_MV1&p2-card1=VC_LW_CHCB1_01';
   await page.goto(origin+base);
   const matrix=page.locator('[data-vc-recipient-matrix]');
   const before=await page.evaluate(()=>document.documentElement.scrollWidth);
   assert(await matrix.getByRole('heading',{name:'Vision Card recipients'}).isVisible());
   assert.equal(await matrix.locator('.vc-recip-card').count(),3);
   assert(await matrix.getByText('Not eligible for this unit or mode',{exact:false}).count());
   const dims=await page.evaluate(()=>({body:document.documentElement.scrollWidth,viewport:innerWidth,regions:Array.from(document.querySelectorAll('[data-vc-recipient-matrix] .vc-recip-lane'),e=>[e.clientWidth,e.scrollWidth,getComputedStyle(e).overflowX])})); console.log({before,...dims});
   assert(dims.body<=dims.viewport+1,JSON.stringify(dims));
   console.log(width+'px: exact recipients are visible immediately without whole-page overflow.');
  }finally{await context.close();}
 }
}finally{await browser.close();server.close();}
