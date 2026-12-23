import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const bundle=await readFile(new URL('../dist/server/index.js',import.meta.url));
const worker=(await import('data:text/javascript;base64,'+bundle.toString('base64'))).default;
const base='https://workshop.test';
const DB={
  prepare(){return {bind(){return this},async first(){return null}}},
  async batch(statements){return statements.map(()=>({results:[]}))}
};
async function get(path){
  const response=await worker.fetch(new Request(new URL(path,base)),{DB});
  assert.equal(response.status,200,path);
  return response.text();
}
for(const [slug,name] of [['un-nier-p-n2tb','2B'],['un-lw-p-slva','Shelva']]){
  const page=await get('/pages/'+slug);
  const path=page.match(/href="([^"]+)">Open in Unit Builder<\/a>/)?.[1];
  assert.equal(path,'/party-formation?unit='+slug);
  const formation=await get(path);
  assert.match(formation,/class="canvas team-builder wotv-report client-frame party-formation"/);
  const selection=formation.match(/<input\b[^>]*\bname="unit"[^>]*>/)?.[0];
  assert.ok(selection,'selected unit is retained in the first slot');
  assert.match(selection,new RegExp('value="'+name+'"','i'));
}
const calc=await get('/unit-builder?unit=un-nier-p-n2tb&style=calc');
assert.doesNotMatch(calc,/class="canvas team-builder wotv-report client-frame party-formation"/);
console.log('Both dossiers open Formation view with the selected unit; explicit Calc mode stays available.');
