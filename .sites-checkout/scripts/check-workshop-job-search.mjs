import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {runInNewContext} from 'node:vm';

const built=await readFile('dist/server/index.js','utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(built).toString('base64'));
const DB=hidden=>({prepare(sql){return sql;},async batch(rows){return rows.map(sql=>({results:sql.includes('hidden_catalog_units')?hidden.map(slug=>({slug})):[]}));}});
const search=(q,view,hidden=[])=>worker.fetch(new Request('https://workshop.test/search?'+new URLSearchParams({q,...(view?{view}:{})})),{DB:DB(hidden)});
const json=async(q,hidden)=>{const res=await search(q,'results',hidden);assert.equal(res.status,200);return res.json();};
const units=JSON.parse(gunzipSync(await readFile('worker/api-data/units.json.gz')));
const roster=new Set(JSON.parse(await readFile('worker/roster.json')).map(u=>u.slug));
roster.delete('un-ff9-p-zdan-01'); // Non-playable Trance row stays out of the Unit Browser.
const paths=(html)=>[...html.matchAll(/<li><a href="(\/pages\/[^"#]+)"/g)].map(m=>m[1]);
const jobSet=(job,sub=true)=>Object.values(units)
  .filter(unit=>(sub?unit.jobs.slice(1):unit.jobs.slice(0,1)).some(row=>row.name===job))
  .map(unit=>unit.id.toLowerCase().replaceAll('_','-'))
  .filter(slug=>roster.has(slug)).map(slug=>'/pages/'+slug).sort();
const expected=jobSet('Dragoon');
assert.ok(expected.length>=20);
for(const q of ['Dragoon subjob','subjob: Dragoon','Dragoon sub-job','SUB JOB: Dragoon']){
  const results=await json(q);
  assert.equal(results.jobSearch,true,q);
  assert.equal(results.total,expected.length,q);
  assert.equal(results.counts.Ability,0);
  assert.ok(results.items.every(it=>it.kind==='Unit'&&it.detail==='Subjob: Dragoon'&&expected.includes(it.href)),q);
  const page=await search(q);
  assert.equal(page.status,200);
  const html=await page.text();
  assert.match(html,/Units with Dragoon as a subjob/);
  assert.doesNotMatch(html,/Dragoon Lore/);
  assert.deepEqual(paths(html).sort(),expected,q);
}
const frag=await(await search('subjob: Dragoon','filter-results')).json();
assert.deepEqual(paths(frag.html).sort(),expected);
assert.deepEqual(paths(await(await search('subjob: High Dragoon')).text()).sort(),jobSet('High Dragoon'));
assert.ok(!expected.includes('/pages/un-lw-p-alim'),'Main-job-only Dragoon is not in subjob results');
assert.equal((await json('subjob: not a job')).total,0);
assert.equal((await json('subjob: Dragoon',[expected[0].slice('/pages/'.length)])).total,expected.length-1);
const lore=await json('ability: Dragoon Lore');
assert.ok(lore.items.some(row=>row.name==='Dragoon Lore'&&row.kind==='Ability'&&row.keyword&&row.href.includes('keyword=dragoon+lore')));
assert.ok((await json('Warrior of Light')).items.some(row=>row.kind==='Unit'&&row.name==='Warrior of Light'));
assert.ok(!(await json('Warrior of Light')).jobSearch);

// A single job result retains native form submission to the full results route;
// a single ordinary exact hit still jumps directly to its report.
const script=await readFile('worker/import-buffs.js','utf8');
const start=script.indexOf('for(const form of document.querySelectorAll(\'[data-workshop-jump]\'))');
const end=script.indexOf('// Read-only ability reports',start);
for(const scoped of [false,true]){
  const make=()=>({children:[],textContent:'',hidden:false,append(...rows){this.children.push(...rows);},replaceChildren(...rows){this.children=rows;}});
  const input={...make(),value:'dragoon',addEventListener(ev,fn){this[ev]=fn;}},popup=make(),status=make(),submit=make();
  const form={action:'https://workshop.test/search',contains(el){return el===input;},elements:{namedItem(){return null;}},
    querySelector(selector){return selector==='input'?input:selector==='[data-live-submit]'?submit:selector.includes('status')?status:popup;},
    addEventListener(ev,fn){this[ev]=fn;}};
  let run,jump=null,prevented=false;
  runInNewContext(script.slice(start,end),{
    document:{querySelectorAll:()=>[form],addEventListener(){},activeElement:input,createElement:make},
    URL,URLSearchParams,AbortController,location:{assign(url){jump=url;}},
    setTimeout(fn){run=fn;return 1;},clearTimeout(){},
    fetch:async()=>({ok:true,json:async()=>({jobSearch:scoped,total:1,items:[{kind:'Unit',name:'Aranea',href:'/pages/un-ff15-p-arna',exact:true}]})})
  });
  input.input({});await run();
  form.submit({preventDefault(){prevented=true;}});
  assert.equal(prevented,!scoped);
  assert.equal(jump,scoped?null:'/pages/un-ff15-p-arna');
  assert.ok(popup.children[1]?.href.endsWith('?q=dragoon'));
}
console.log('Exact Dragoon/High Dragoon archive sets, full/instant/live results, ability anchors, hidden unit exclusion and keyboard behavior passed.');
