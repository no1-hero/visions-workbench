import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import worker from '../dist/server/index.js';

const DB={prepare(){return{bind(){return this;},async first(){return null;}};},async batch(items){return items.map(()=>({results:[]}));}};
const get=async path=>{
  const res=await worker.fetch(new Request('https://workshop.test'+path),{DB});
  assert.equal(res.status,200,path);
  return res;
};
const samples=[
  ['Queen (TEST)','UN_PRS5_P_QUNT','un-prs5-p-qunt'],
  ['Aileen (TEST)','UN_LW_P_AILT','un-lw-p-ailt'],
  ['Grahl','UN_LW_P_GLAR','un-lw-p-glar'],
];
for(const [name,id,slug] of samples){
  const art='/art/unit-roster-'+slug+'.webp';
  const dossier=await(await get('/pages/'+slug)).text();
  assert.ok(dossier.includes('class="unit-art large unit-portrait-thumb" src="'+art+'?v=2" alt="" width="320" height="320"'),slug);
  assert.match(dossier,/data-dossier-art-open/,slug+' keeps its full-art gallery');
  for(const route of ['/party-formation','/unit-builder']){
    const q=new URLSearchParams({view:'party-picks',slot:'unit',mode:'2',q:name});
    const result=await(await get(route+'?'+q)).json();
    const row=result.items.find(item=>item.id===id);
    assert.equal(row?.art,art,route+' '+slug);
  }
  const formation=await(await get('/party-formation?mode=2&unit='+id)).text();
  assert.ok(formation.includes('aria-label="Change Unit 1: '+name+'"><img src="'+art+'"'),id);
  const pic=await get(art);
  assert.equal(pic.headers.get('content-type'),'image/webp');
}
const mont=await(await get('/pages/un-lw-p-mont-10')).text();
assert.match(mont,/class="unit-art large" src="\/art\/leonis_mont_bust\.webp\?v=2"/);
const css=await readFile(new URL('../worker/dossier-art.css',import.meta.url),'utf8');
assert.match(css,/profile-hero-with-info img\.unit-portrait-thumb[^}]*aspect-ratio:1; object-fit:contain/);
assert.match(css,/formation-portrait-action > img[^}]*aspect-ratio:1; object-fit:contain/);
assert.match(css,/\[data-party-pick-slot="unit"\] \.party-pick-option > img[^}]*aspect-ratio:1; object-fit:contain/);
console.log('Wide and narrow legacy assets now share square art in dossiers, Formation and both unit pickers. Approved Leonis bust stays unchanged.');
