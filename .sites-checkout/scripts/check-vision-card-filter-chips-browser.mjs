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
 const catalog=async effect=>(await fetch(origin+'/vision-cards?'+new URLSearchParams({effect,view:'results'}))).json();
 const picker=async effect=>(await fetch(origin+'/party-formation?'+new URLSearchParams({effect,view:'party-picks',slot:'card1','for-unit':'UN_LW_P_MONT',mode:'2'}))).json();
 const [catalogAim,catalogAccuracy,pickerAim,pickerAccuracy]=await Promise.all([catalog('Aim'),catalog('Accuracy Rate'),picker('Aim'),picker('Accuracy Rate')]);
 assert.equal(catalogAim.summary,catalogAccuracy.summary);
 assert(pickerAim.total>0);
 assert.deepEqual(pickerAim.items.map(row=>row.id),pickerAccuracy.items.map(row=>row.id));
 console.log('Aim and Accuracy Rate match the same real catalog population (summary) and positive picker rows.');
 for(const width of [320,390]){
  const context=await browser.newContext({viewport:{width,height:850}});
  await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  const page=await context.newPage();
  try {
   page.setDefaultTimeout(8000);
   await page.goto(origin+'/vision-cards?element=1&jobGroup=Greatsword&effect=Aim');
   const chips=page.getByRole('group',{name:'Active filters'});
   await chips.waitFor();
   console.log(width+'px: chips: '+JSON.stringify(await chips.getByRole('button').allTextContents()));
   assert.equal(await chips.getByRole('button').count(),3);
   await chips.getByRole('button',{name:/Greatsword/i}).click();
   await page.waitForFunction(()=>!new URL(location.href).searchParams.has('jobGroup'));
   assert.equal(await chips.getByRole('button').count(),2);
   assert.equal(new URL(page.url()).searchParams.get('element'),'1');
   assert.equal(new URL(page.url()).searchParams.get('effect'),'Aim');
   console.log(width+'px: removed job only; Element and Aim kept.');
   await page.evaluate(()=>{
     const memory='visions-workshop:filter-memory:v2:/party-formation:pickers';
     localStorage.setItem(memory+':enabled','1');
     localStorage.setItem(memory+':filters',JSON.stringify({cards:[['element','1'],['jobGroup','Greatsword'],['effect','Aim']]}));
   });
   await page.goto(origin+'/party-formation?mode=2&unit=UN_LW_P_MONT');
   const slot=page.locator('[data-party-formation-edit="1"][data-party-formation-field="card1"]:visible').first();
   await slot.click();
   const picker=page.locator('.party-pick-dialog');
   const pickerChips=picker.getByRole('group',{name:'Active filters'});
   await pickerChips.getByRole('button',{name:/Greatsword/i}).waitFor();
   const all=await pickerChips.getByRole('button').allTextContents();
   assert(all.some(label=>/Fire/i.test(label)));
   console.log(JSON.stringify(all)); assert(all.some(label=>/Aim|Accuracy/i.test(label)));
   await pickerChips.getByRole('button',{name:/Greatsword/i}).click();
   const left=await pickerChips.getByRole('button').allTextContents();
   assert(!left.some(label=>/Greatsword/i.test(label)));
   assert(left.some(label=>/Fire/i.test(label)));
   assert(left.some(label=>/Aim|Accuracy/i.test(label)));
   console.log(width+'px: Formation Main picker independently removes Job with same chips.');

  }finally{await context.close();}
 }
}finally{await browser.close();server.close();}
