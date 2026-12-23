import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const built=await readFile('dist/server/index.js','utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(built).toString('base64'));
const db=(hidden=[])=>({prepare(sql){return sql;},async batch(sqls){return sqls.map(sql=>({results:sql.includes('hidden_catalog_units')?hidden.map(slug=>({slug})):[]}));}});
const get=(path,hidden)=>worker.fetch(new Request(new URL(path,'https://workshop.test')),{DB:db(hidden)});
const search=async(q,view='results')=>(await get('/search?'+new URLSearchParams({q,view}))).json();
const groups=(await search('Dragoon')).items;
const expected={'Dragoon':31,'Dragoon Lore':29,'Dragoon Dive':2};
for(const [label,count] of Object.entries(expected)){
  const found=groups.filter(row=>row.name===label);
  assert.equal(found.length,1,label);
  const [entry]=found;
  assert.equal(entry.keyword,true);
  assert.equal(entry.unitCount,count);
  const r=await get(entry.href);
  assert.equal(r.status,200);
  const html=await r.text();
  const rosterPart=html.split('aria-label="Matching units">')[1]?.split('</ul>')[0]??'';
  const paths=[...rosterPart.matchAll(/href="(\/pages\/[^"#]+)"><strong>/g)].map(m=>m[1]);
  assert.equal(paths.length,count,label);
  assert.equal(new Set(paths).size,count,label);
  if(label==='Dragoon'){
    assert.match(html,/Subjob \(25\)/);
    assert.match(html,/Main job \(6\)/);
    const only=await(await get(entry.href+'&role=subjob')).text();
    assert.match(only,/25 units · Each/);
    assert.doesNotMatch(only,/href="\/pages\/un-lw-p-alim"/);
  }else{
    assert.match(rosterPart,/href="\/pages\/[^"#]+#ability-[^"]+"/,'Exact ability context links remain');
  }
  const [one]=paths;
  const suppressed=await(await get(entry.href,[one.slice('/pages/'.length)])).text();
  assert.doesNotMatch(suppressed,new RegExp('href="'+one+'"'));
  assert.ok(suppressed.includes((count-1)+' '+(count===2?'unit':'units')+' · Each'));
}
assert.equal((await search('Haste')).items.filter(row=>row.name==='Haste'&&row.keyword).length,1);
const haste=(await search('Haste')).items.find(row=>row.name==='Haste');
assert.ok(haste.unitCount>100);
const all=(await search('Dragoon','filter-results')).html;
assert.equal((all.match(/<strong>Dragoon Lore<\/strong>/g)||[]).length,1);
assert.equal((all.match(/<strong>Dragoon Dive<\/strong>/g)||[]).length,1);
assert.match(all,/Unit keywords/);
const subjob=(await search('subjob: Dragoon')).items;
assert.ok(subjob.every(row=>row.kind==='Unit'&&!row.keyword));
assert.equal((await get('/search?keyword=nonexistent-keyword')).status,404);
console.log('Unique job, ability, and effect keywords, live grouping, distinct units, role filters, hidden exclusions, and exact ability links passed.');
