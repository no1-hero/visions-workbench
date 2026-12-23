import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const code=await readFile('dist/server/index.js','utf8');
const renderer=await readFile('worker/vc-mechanics.js','utf8');
const {pickerDetailMarkup}=await import('data:text/javascript;base64,'+Buffer.from(renderer+'\nexport {pickerDetailMarkup};').toString('base64'));
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const owner='fixture@example.test';
const DB={prepare(){return{bind(){return this},async first(){return null},async all(){return {results:[]}}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const call=(pathname,params={})=>worker.fetch(new Request('https://workshop.test'+pathname+'?'+new URLSearchParams(params),{headers:{'oai-authenticated-user-email':owner}}),{DB,WORKSHOP_OWNER_EMAIL:owner});
const options={view:'party-picks',slot:'unit'};
for(const rarity of ['UR','MR','SR','R','N']){
  const image=await call('/art/'+rarity+'_32.webp');
  assert.equal(image.status,200,rarity);
  assert.equal(image.headers.get('content-type'),'image/webp');
  await image.body?.cancel();
  const markup=pickerDetailMarkup({label:rarity,kind:'rarity'});
  assert.match(markup,new RegExp('^<img [^>]*src="/art/'+rarity+'_32.webp" alt="'+rarity+'" title="'+rarity+'"'));
  assert.ok(!markup.includes('>'+rarity+'<'),rarity+' has no duplicate visible text');
}
for(const [path,q,rarity,cost,job] of [
  ['/wbel/formation','2B','UR','70 WBEL cost','YoRHa No. 2 Type B'],
  ['/wbel/formation','Barale','MR','90 WBEL cost','Samurai'],
  ['/wbel/formation','Slime','N','90 WBEL cost','Slime'],
  ['/party-formation','2B','UR','Cost 80','YoRHa No. 2 Type B']
]){
  const response=await call(path,{...options,q});
  assert.equal(response.status,200);
  const row=(await response.json()).items.find(r=>r.name===q);
  assert.ok(row,q+' exact ' + path);
  assert.match(row.detail,new RegExp('^'+rarity+' · '),'API text preserved');
  assert.deepEqual(row.detailParts[0],{label:rarity,kind:'rarity'});
  assert.ok(row.detailParts.some(part=>part.label===job&&/^\/art\/(?:job-group|native-job)-/.test(part.art??'')),'job still shows icon and text: '+q+' '+JSON.stringify(row.detailParts));
  assert.ok(row.detailParts.some(part=>part.label===cost),'cost still shows text: '+q+' '+JSON.stringify(row.detailParts));
  if(path.startsWith('/wbel/'))assert.match(row.detail,/ · T[123] · /);
}
const bad=pickerDetailMarkup({label:'<svg onload=x>',kind:'rarity',art:'https://other.invalid/x.webp'});
assert.equal(bad,'&lt;svg onload=x&gt;');
console.log('Regular/WBEL unit picker payloads, rarity assets, accessible presentational rendering, escaped fallback, jobs and league costs preserved.');
