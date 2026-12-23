import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import worker from '../dist/server/index.js';
const root=new URL('../',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('worker/unit-full-art.json',root)));
const roster=JSON.parse(await readFile(new URL('worker/roster.json',root)));
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const kind=asset=>asset.endsWith('.avif')?'avif':'webp';
const assertImage=(image,asset,slug)=>{
  assert.equal(image.subarray(8,12).toString().toLowerCase(),kind(asset.asset),slug);
  if(kind(asset.asset)==='avif'){
    const position=image.indexOf('ispe');
    assert.ok(position>=0,slug);
    assert.deepEqual([image.readUInt32BE(position+8),image.readUInt32BE(position+12)],[asset.width,asset.height],slug);
  }
};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
assert.equal(Object.keys(manifest).length,roster.length-1);
assert.equal(manifest['un-ff9-p-zdan-01'],undefined);
assert.equal(manifest['un-ff5-p-batz'].pictureId,'ff05batz');
assert.deepEqual([manifest['un-ff5-p-batz'].width,manifest['un-ff5-p-batz'].height],[1024,1024]);
for(const [slug,asset] of Object.entries(manifest)){
  assert.ok(Math.max(asset.width,asset.height)>=1024,slug);
  if(asset.source==='verified-archive')assert.ok(asset.archivePath.endsWith('/'+asset.pictureId+'.webp'),slug);
  const image=await readFile(new URL('worker/art/'+asset.asset,root));
  assertImage(image,asset,slug);
}
for(const slug of ['un-lw-p-rzrn','un-lw-p-vnla','un-lw-p-akst','un-ff5-p-batz','un-lw-p-mont-10','un-lw-p-strn-10']){
  const html=await (await get('/pages/'+slug)).text();
  assert.match(html,/<h2><span class="unit-info-cost">Cost \d+<\/span><span class="unit-info-separator" aria-hidden="true">\|<\/span> Unit Info<\/h2>/,slug);
  assert.match(html,/<div class="dossier-art-stack"><img[^>]+><a[^>]+data-dossier-art-open>View full art<\/a><\/div>/,slug);
  const dialog=html.match(/<dialog class="dossier-art-dialog"[^>]*>.*?<\/dialog>/s)?.[0];
  assert.match(dialog,/<img[^>]+data-dossier-art-image>/,slug);
  assert.doesNotMatch(dialog,/<img[^>]+\bsrc=/,slug);
  assert.match(dialog,/aria-label="Close artwork"/,slug);
  assert.match(dialog,/Open image at full size/,slug);
  const response=await get('/art/'+manifest[slug].asset);
  assert.equal(response.status,200,slug);
  assert.equal(response.headers.get('content-type'),'image/'+kind(manifest[slug].asset),slug);
  assertImage(Buffer.from(await response.arrayBuffer()),manifest[slug],slug);
}
assert.equal((await get('/art/missing.avif')).status,404);
assert.equal((await get('/art/unit-full-un-lw-p-missing.avif')).status,404);
const rosterMarkup=await (await get('/units?q=Vinera')).text();
assert.doesNotMatch(rosterMarkup,/data-dossier-art-open|unit-full-/);
console.log('Full native resolution, all supported dossiers, exact identity, lazy loading, and combined Unit Info headings verified.');
