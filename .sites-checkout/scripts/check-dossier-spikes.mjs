import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
const get=async url=>{
  const result=await worker.fetch(new Request('https://workshop.test'+url),{DB});
  assert.equal(result.status,200,url);
  return result;
};
// Resolved Duel kits. Each row holds scope, reflect, mitigation, duration type and count.
const cases={
  "un-f13l-p-snow":[[1, 60, 50, 9, 2], [2, 60, 50, 9, 4]],
  "un-ff14-p-estn":[[1, 40, 50, 9, 4]],
  "un-ff7r-p-elna":[[1, 40, 50, 9, 4]],
  "un-fmam-p-roym":[[2, 40, 50, 9, 4]],
  "un-lw-p-amnr-01":[[1, 60, 50, 9, 4]],
  "un-lw-p-astr":[[1, 40, 50, 9, 4]],
  "un-lw-p-bell":[[1, 40, 50, 9, 4], [1, 40, 50, 9, 3]],
  "un-lw-p-biga":[[2, 40, 50, 9, 3]],
  "un-lw-p-cwel":[[1, 40, 50, 9, 4]],
  "un-lw-p-diaa":[[1, 40, 50, 9, 4]],
  "un-lw-p-drio":[[2, 60, 70, 9, 4]],
  "un-lw-p-dris":[[3, 40, 50, 9, 4]],
  "un-lw-p-enbt":[[3, 60, 50, 9, 4]],
  "un-lw-p-eran":[[3, 40, 50, 9, 4]],
  "un-lw-p-glms-01":[[3, 40, 50, 9, 4]],
  "un-lw-p-grgs":[[1, 40, 50, 9, 2]],
  "un-lw-p-grsr-01":[[1, 40, 50, 9, 4]],
  "un-lw-p-grza":[[1, 40, 50, 9, 4]],
  "un-lw-p-grza-01":[[1, 40, 50, 11, 2]],
  "un-lw-p-hlna-05":[[2, 40, 50, 9, 1]],
  "un-lw-p-hyoo":[[2, 60, 50, 9, 4]],
  "un-lw-p-jedn-03":[[1, 40, 50, 9, 4]],
  "un-lw-p-jetr":[[1, 40, 50, 9, 3]],
  "un-lw-p-jral":[[2, 60, 50, 9, 4]],
  "un-lw-p-kton-01":[[2, 40, 50, 9, 4]],
  "un-lw-p-kton-02":[[2, 40, 50, 9, 4]],
  "un-lw-p-llga":[[1, 40, 50, 9, 2]],
  "un-lw-p-lmid":[[1, 40, 50, 9, 2]],
  "un-lw-p-luca":[[2, 40, 50, 9, 4]],
  "un-lw-p-mlna":[[2, 40, 50, 9, 4]],
  "un-lw-p-mont":[[2, 60, 50, 9, 4]],
  "un-lw-p-mont-03":[[1, 60, 50, 11, 3], [2, 60, 50, 9, 4]],
  "un-lw-p-mont-10":[[2, 60, 50, 9, 4]],
  "un-lw-p-more-02":[[2, 60, 50, 9, 4], [3, 60, 50, 11, 2]],
  "un-lw-p-neaa":[[1, 40, 50, 9, 3]],
  "un-lw-p-ordr":[[1, 40, 50, 9, 4]],
  "un-lw-p-rard":[[3, 40, 50, 11, 4]],
  "un-lw-p-rfal":[[1, 40, 50, 9, 3]],
  "un-lw-p-rnel":[[3, 40, 50, 9, 4]],
  "un-lw-p-sakr":[[1, 40, 50, 9, 4]],
  "un-lw-p-sdlx-01":[[2, 40, 50, 9, 4]],
  "un-lw-p-shnc":[[3, 40, 50, 9, 4]],
  "un-lw-p-sirm":[[1, 40, 50, 9, 3]],
  "un-lw-p-strn":[[1, 40, 50, 9, 4]],
  "un-lw-p-strn-02":[[3, 40, 50, 9, 4]],
  "un-lw-p-thla-02":[[1, 40, 50, 11, 2]],
  "un-lw-p-thla-03":[[2, 40, 50, 11, 4]],
  "un-lw-p-trel":[[1, 40, 50, 9, 4]],
  "un-lw-p-ural":[[2, 40, 50, 9, 4]],
  "un-lw-p-vadm":[[1, 40, 50, 9, 3]],
  "un-lw-p-volk-01":[[2, 40, 70, 9, 4]],
  "un-lw-p-vras":[[1, 40, 50, 9, 4]],
  "un-lw-p-vrid":[[1, 40, 50, 9, 4]],
  "un-lw-p-vrre":[[3, 60, 50, 9, 4]],
  "un-lw-p-whis-01":[[3, 40, 50, 9, 4]],
  "un-lw-p-yerm":[[1, 40, 50, 9, 4]],
  "un-lw-p-zkal":[[1, 40, 50, 9, 3]],
  "un-vkpf-p-aruz":[[2, 40, 50, 9, 4]],
  "un-vkpf-p-frey":[[1, 40, 50, 9, 4]]
};

const missing=[];
for(const [slug,rows] of Object.entries(cases)){
 const html=await (await get('/pages/'+slug)).text();
 for(const [tar,reflect,cut,type,n] of rows){
  const lane=['','','Physical ','Magic '][tar];
  const count=type===9?' · '+n+(n===1?' charge':' charges')+'</strong>':'</strong> <small>'+n+' turns</small>';
  if(!html.includes(lane+'Spikes</span> <strong>'+cut+'% reduction · '+reflect+'% damage return'+count))missing.push([slug,tar,n]);
 }
}
console.log('Missing',missing);
assert.equal(missing.length,0);
