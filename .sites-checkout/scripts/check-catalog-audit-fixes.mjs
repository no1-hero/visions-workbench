import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import worker from '../dist/server/index.js';
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const route=async(path)=>{const response=await worker.fetch(new Request('https://workshop.test'+path),{DB});assert.equal(response.status,200,path);return response;};
const text=async(path)=>(await route(path)).text();
const json=async(path)=>(await route(path)).json();
const count=(value,pattern)=>[...value.matchAll(pattern)].length;
for(const [path,size] of [['/equipment',48],['/vision-cards',36]]){
  const first=await text(path), second=await text(path+'?page=2');
  assert.equal(count(first,/<article class="catalog-compare-row\b/g),size,path);
  assert.equal(count(second,/<article class="catalog-compare-row\b/g),size,path);
  assert.match(first,/data-catalog-more href="[^"]+\?page=2#catalog-results">Next/);
  assert.match(second,/fromCatalog=page%3D2/);
  assert.notEqual(first.match(/data-catalog-pin="[^"]+/)?.[0],second.match(/data-catalog-pin="[^"]+/)?.[0]);
}
assert.match((await json('/vision-cards?view=results&q=Wish+Upon+a+Demon')).html,/On magic attacks/);
assert.match(await text('/vision-cards?compare=VC_LW_IBRA&compare=invalid&compare=VC_LW_IBRA'),/data-catalog-shared="[^"]+VC_LW_IBRA/);
const effect=(await json('/search?kind=Effect&view=results&q=Haste')).items.find(row=>row.name==='Haste');
assert.match(effect?.href??'',/\/effects-guide\?.+#haste$/);
assert.match(await text(effect.href.split('#')[0]),/id="haste"/);
const granted=(await json('/search?kind=Ability&view=results&q=Christmas+Triple+Strike')).items.find(row=>row.href.includes('/vision-cards/'));
assert.match(granted?.href??'',/#active-abilities$/);
const map=(await json('/search?kind=Map&view=results&q=arena')).items[0];
assert.match(map?.href??'',/\/map-browser\?map=/);
const source=await readFile(new URL('../worker/unit-build-presets.js',import.meta.url),'utf8');
const run=vm.runInNewContext(source+'\nmergeWorkshopUnitBuildBackup',{URLSearchParams});
const row=(id,params='unit=Belle')=>({id,name:id,unit:'Belle',params});
const backup=builds=>({format:'visions-workshop-unit-builds-v1',builds});
const merged=run([row('existing')],backup([row('existing','unit=Mont'),row('other','unit=Belle&p2-unit=Cloud')]));
assert.equal(merged.added,1);
assert.equal(merged.rows[0].params,'unit=Belle');
assert.equal(merged.rows[1].params,'unit=Belle');
assert.throws(()=>run([],backup([row('bad','q=not-a-build')])),/valid Workshop/);
assert.throws(()=>run(Array.from({length:36},(_,i)=>row('unit-'+i)),backup([row('extra')])),/too full/);
console.log('Verified bounded catalog pages, public comparison IDs, direct search, and safe unit-build backup merge.');
for(const slot of ['card1','card2','esper']){
  const fixed='/party-formation?view=party-picks&for-unit=UN_PRS5_P_QUNT&unit=UN_PRS5_P_QUNT&member=1&slot='+slot;
  const previous=await json(fixed);
  const first=await json(fixed+'&continuous=1');
  assert.equal(first.continuous,true);
  assert.equal(first.paginated,false);
  assert.equal(first.total,previous.total);
  assert.deepEqual(first.items,previous.items.slice(0,24),slot+' keeps exact picker semantics');
  const equipped=previous.items[32];
  if(equipped){
    const page=await json(fixed+'&continuous=1&page=2&equipped='+encodeURIComponent(equipped.value));
    assert.deepEqual(page.items,previous.items.slice(24,48),slot+' preserves ranking into the next batch');
    assert.equal(page.equippedPage,2);
  }
}
