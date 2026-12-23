import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const raw=await readFile(new URL('../dist/server/index.js',import.meta.url));
const {default:app}=await import('data:text/javascript;base64,'+raw.toString('base64'));
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=path=>app.fetch(new Request('https://workshop.test'+path),{DB});
const hidden='/unit-browser-horizontal';
const names=html=>[...html.matchAll(/class="(?:card has-art roster-tile|horizontal-unit)" href="[^"]*"[^>]*? (?:title|aria-label)="([^"]+)"/g)].map(m=>m[1]);
for(const route of ['/units','/custom-units']){
  for(const query of ['','&q=Mont','&element=Ice','&sort=relation','&sort=job-group','&sort=cost-desc','&rarity=UR','&portrait=yes','&effect=Haste','&relation=FFXV','&jobGroup=Dagger']){
    const base=await (await get(route+'?view=results'+query)).json();
    const testResponse=await get(route+'?view=results&layout=horizontal'+query);
    assert.equal(testResponse.headers.get('x-robots-tag'),'noindex, nofollow');
    const alt=await testResponse.json();
    assert.equal(alt.summary,base.summary,route+query);
    assert.deepEqual(names(alt.html),names(base.html),route+query);
    const clean=html=>html.replace(/\?[^"]*(?=" aria-describedby)/g,'').replace(/((?:[?&]|&amp;)layout=)(?:horizontal|vertical)/g,'$1same');
    assert.equal(clean(alt.html),clean(base.html),route+query+' must use the same cards');
  }
  const base=await (await get(route)).text();
  const alt=await (await get(route+'?layout=horizontal')).text();
  assert.match(base,/data-roster-layout="horizontal"/);
  assert.match(alt,/data-roster-layout="vertical"/);
  for(const html of [base,alt])assert.equal([...html.matchAll(/data-roster-layout=/g)].length,1);
  for(const html of [base,alt]){
    assert.match(html,/player-nav-desktop/);
    assert.match(html,/<form[^>]*\bdata-unit-filters\b/);
    assert.match(html,/class="element-filters"/);
    assert.match(html,/class="job-group-filters"/);
    assert.match(html,/data-roster-element="wind"/);
  }
  assert.doesNotMatch(alt,/name="portrait"/);
  assert.match(alt,/data-horizontal-board/);
  assert.doesNotMatch(base,/data-horizontal-board/);
  assert.doesNotMatch(alt,/workshop-horizontal-shell/);
  const sortOptions=source=>source.match(/<select name="sort"[^>]*>(.*?)<\/select>/s)?.[1];
  assert.equal(sortOptions(alt),sortOptions(base));
  for(const name of ['q','element','jobGroup','rarity','cost','relation','effect','sort'])assert.match(alt,new RegExp('name="'+name+'"'));
}
const home=await (await get('/')).text();
assert.doesNotMatch(home,/unit-browser-horizontal/);
assert.doesNotMatch(await (await get('/units')).text(),/unit-browser-horizontal/);
assert.match(home,/href="\/custom-units"/);
for(const [tail,dest] of [['?q=Akstar','/units?q=Akstar&layout=horizontal'],['?tab=custom&q=Mont','/custom-units?q=Mont&layout=horizontal']]){
  const legacy=await get(hidden+tail);
  assert.equal(legacy.status,308);
  assert.equal(legacy.headers.get('location'),dest);
}
const result=await get('/pages/un-lw-p-elde?fromRosterLayout=horizontal&fromRoster=q%3DOelde%26sort%3Dcost-desc');
assert.equal(result.status,200);
assert.match(await result.text(),/href="\/units\?q=Oelde&amp;sort=cost-desc&amp;layout=horizontal"/);
console.log('Horizontal roster parity, filters, sorting, hidden route, and report return passed.');
