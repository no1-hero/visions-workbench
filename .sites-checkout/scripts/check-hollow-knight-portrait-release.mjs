import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
const get=async path=>{const r=await worker.fetch(new Request('https://workshop.test'+path),{DB});assert.equal(r.status,200,path);return r;};
const roster=await (await get('/custom-units?relation=Hollow+Knight&view=results')).json();
assert.equal(roster.summary,'3 units of 46');
for(const short of ['horn','lace','kngt']){
 const unit='un-hk-p-'+short;
 const portrait='/art/unit-roster-'+unit+'-painted.webp', full='/art/unit-full-'+unit+'.webp';
 const page=await (await get('/pages/'+unit)).text();
 const rosterArt = full;
 assert.ok(roster.html.includes(rosterArt),unit+' uses the approved full-body roster image');
 const tileAsset=await get(rosterArt);
 assert.equal(tileAsset.headers.get('content-type'),'image/webp');
 assert.ok(!roster.html.includes(portrait),unit+' bust stays out of its roster tile');
 assert.ok(page.includes(portrait+'?v=2'));
 assert.ok(page.includes('data-dossier-art-open'));
 assert.ok(page.includes(full));
 assert.match(page,/not a playable server record/);
 assert.doesNotMatch(page,/Open in Unit Builder|Formation View|data-apply-loadout/);
 const images=[];
 for(const art of [portrait,full]){
  const response=await get(art);
  assert.equal(response.headers.get('content-type'),'image/webp',art);
  const bytes=Buffer.from(await response.arrayBuffer());
  assert.equal(bytes.subarray(0,4).toString(),'RIFF');
  assert.ok(bytes.length>5000);
  images.push(bytes);
 }
 assert.notDeepEqual(images[0],images[1],unit+' portrait stays separate from full artwork');
}
console.log('Hollow Knight: three full illustrations on the roster, three matching dossiers and full-art galleries, six independent WebP art routes, no playable status change.');
