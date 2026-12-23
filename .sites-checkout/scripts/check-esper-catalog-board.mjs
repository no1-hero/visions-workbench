import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
const bundle=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(bundle).toString('base64'));
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const source=path=>worker.fetch(new Request('http://workshop.test'+path),{DB});
const get=async path=>{const r=await source(path);assert.equal(r.status,200,path);return r.json()};
const url='/api/v1/esper-board/UN_LW_S_MDEN';
const q=(stage,nodes)=>url+'?'+new URLSearchParams({stage,nodes:nodes.join(',')});
const board=await get(url);
assert.equal(board.budgets[2].sp,852);
const nodeCosts=new Map(board.nodes.map(n=>[n.id,n.sp]));
const applied=await get(q(3,[1,2]));
assert.equal(applied.valid,true);
assert.equal(applied.spent,20);
assert.equal(applied.remaining,832);
assert.ok(applied.totals.some(x=>x.name==='Accuracy Rate'&&x.value===3));
assert.ok(applied.totals.some(x=>x.value===3&&x.displayValue==='+3%'));
const locked=await get(q(1,[board.nodes.find(row=>row.awake>1).id]));
assert.equal(locked.valid,false);
assert.deepEqual(locked.totals,[]);
assert.equal((await source(url+'?stage=3&nodes=1,bad')).status,400);
let seed=90210;
function rand(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;}
function exactAllocation(){
  for(let i=0;i<16000;i++){
    const picked=new Set([0]);let left=850;
    while(left){
      const frontier=[...new Set(board.edges.flatMap(([a,b])=>picked.has(a)&&!picked.has(b)?[b]:picked.has(b)&&!picked.has(a)?[a]:[]))].filter(id=>nodeCosts.get(id)<=left);
      if(!frontier.length)break;
      const id=frontier[rand(frontier.length)];picked.add(id);left-=nodeCosts.get(id);
    }
    if(!left){picked.delete(0);return [...picked]}
  }
  assert.fail('exact budget allocation not found');
}
const first=exactAllocation(), second=exactAllocation();
const exact=await get(q(3,first));
const alternative=await get(q(3,second));
assert.equal(alternative.spent,850);
assert(alternative.valid);
assert.notDeepEqual(new Set(first),new Set(second));
assert.notDeepEqual(exact.totals,alternative.totals);
assert.equal(exact.valid,true);
assert.equal(exact.spent,850);
assert.equal(exact.remaining,2);
const over=await get(q(3,board.nodes.map(n=>n.id)));
assert.equal(over.valid,false);
assert.ok(over.spent>852);
assert.deepEqual(over.totals,[]);
console.log('API: 850/852 valid (all Madeen node prices are multiples of 5); partial 20 valid; over-budget and awakening-gated plans do not apply bonuses.');
const chrome=process.env.WORKSHOP_CHROME, modules=process.env.WORKSHOP_PLAYWRIGHT;
if(!chrome||!modules)process.exit(0);
const {chromium}=createRequire(import.meta.url)(modules);
const server=createServer(async (req,res)=>{
  try{
    const reply=await worker.fetch(new Request('http://workshop.test'+req.url),{DB});
    res.writeHead(reply.status,Object.fromEntries(reply.headers));res.end(Buffer.from(await reply.arrayBuffer()));
  }catch(error){res.writeHead(500);res.end(String(error))}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:chrome});
try{
  for(const width of [320,390,1280]){
    const context=await browser.newContext({viewport:{width,height:900}});
    try{
      const page=await context.newPage();
      await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
      await page.addInitScript(()=>{localStorage.setItem('visions-workshop:formation-templates:v1','[{"name":"Fixture only"}]')});
      const errors=[];page.on('pageerror',e=>errors.push(String(e)));
      const response=await page.goto(origin+'/espers/UN_LW_S_MDEN');
      assert.equal(response.status(),200);
      const planner=page.getByRole('region',{name:'Ability Board Planner'});
      await planner.getByText('0 / 852 SP', {exact:false}).waitFor({timeout:12000});
      assert.ok(await planner.getByText('No nodes purchased yet.',{exact:true}).isVisible());
      const scroll=await page.evaluate(()=>({doc:document.documentElement.scrollWidth,view:window.innerWidth}));
      assert.ok(scroll.doc<=scroll.view+1,JSON.stringify({width,...scroll}));
      await planner.getByRole('button',{name:'List view',exact:true}).click();
      await planner.getByRole('searchbox',{name:'Find a node'}).fill('accuracy');
      await planner.getByRole('button',{name:/^Accuracy Rate \+3 .*10 SP/}).click();
      await planner.getByText('10 / 852 SP', {exact:false}).waitFor();
      const summary=planner.locator('[data-esper-sandbox-summary]');
      await summary.getByText('Accuracy Rate',{exact:true}).waitFor();
      assert.ok(await summary.getByText('+3',{exact:true}).isVisible());
      await planner.getByRole('button',{name:'Undo',exact:true}).click();
      await planner.getByText('0 / 852 SP',{exact:false}).waitFor();
      assert.ok(await summary.getByText('No nodes purchased yet.',{exact:true}).isVisible());
      assert.equal(await page.evaluate(()=>localStorage.getItem('visions-workshop:formation-templates:v1')),'[{"name":"Fixture only"}]');
      assert.deepEqual(errors,[]);
      console.log(width+'px: loaded, selected 10 SP Accuracy path, saw +3 Accuracy, Undo returned to blank; saved roster unchanged.');
    }finally{await context.close();}
  }
}finally{await browser.close();server.close();}
