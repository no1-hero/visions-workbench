import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
const file=JSON.parse(await readFile('worker/unit-release-dates.json','utf8'));
const roster=JSON.parse(gunzipSync(await readFile('worker/api-data/units.json.gz')));
assert.equal(Object.keys(roster).length,369);
assert.equal(Object.keys(file.units).length,325);
assert.equal(Object.values(file.units).filter(x=>x.gl).length,291);
for(const [id,pairs] of Object.entries(file.units)){
 assert.ok(roster[id],id);
 for(const [region,r] of Object.entries(pairs)){
  assert.ok(['gl','jp'].includes(region));
  assert.match(r.slug,/^[a-z0-9-]+$/);
  for(const d of [r.release,r.updated])if(d)assert.equal(new Date(d+'T00:00:00Z').toISOString().slice(0,10),d);
 }
}
for(const [code,source] of Object.entries(file.sources)){
 assert.equal(source.url,'https://wotv-calc.com/api/'+code+'/units/_.forListing.json');
 assert.match(source.sha256,/^[0-9a-f]{64}$/);
}
const source=await readFile('dist/server/index.js','utf8');
const {default:worker,dossierUnitDateSource}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {dossierUnitDateSource};').toString('base64'));
assert.equal(dossierUnitDateSource('UN_LW_P_IRDL').region,'gl');
assert.equal(dossierUnitDateSource('UN_LW_P_MORE_01').updated,'2025-01-29','never blend a JP Updated with GL Release');
assert.equal(dossierUnitDateSource('UN_LW_P_IRDL_01').release,'2022-06-15');
assert.equal(dossierUnitDateSource('UN_LW_P_IGEN'),null);
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const fixtures=[
 ['un-lw-p-irdl','gl','2020-09-09','2024-06-30','/unit/ildyra'],
 ['un-lw-p-rain','gl','2020-07-01','2025-01-15','/unit/rain'],
 ['un-f13l-p-ltng','jp','2025-11-01','2025-11-01','/JP/unit/raitoningulrffxiii'],
 ['un-lw-p-igen','',null,null,null],
];
for(const [slug,region,release,updated,href] of fixtures){
 const r=await worker.fetch(new Request('https://workshop.test/pages/'+slug),{DB});
 assert.equal(r.status,200,slug);
 const html=await r.text();
 assert.equal([...html.matchAll(/data-unit-date-region=/g)].length,1,slug);
 const history=html.match(/<div class="unit-info-history"[^>]*>[\s\S]*?<\/dl><\/div>/)?.[0];
 assert.ok(history,slug);
 assert.ok(history.includes('data-unit-date-region="'+region+'"'),slug);
 if(release){
  assert.ok(history.includes('<dt>Release</dt><dd><time datetime="'+release+'">'+release+'</time>'));
  assert.ok(history.includes('<dt>Updated</dt><dd><time datetime="'+updated+'">'+updated+'</time>'));
  assert.doesNotMatch(history,/wotv-calc/i);
 }else{
  assert.match(history,/aria-label="Not listed"/);
  assert.doesNotMatch(history,/<time/);
 }
}
console.log('Unit Info: 325 very same archive IDs (291 Global, 34 JP-only); no name borrowing, one footer credit, and explicit missing dates.');
