import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const bundle=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker,plainAbilityStatLines}=await import('data:text/javascript;base64,'+
  Buffer.from(bundle+'\nexport {plainAbilityStatLines};').toString('base64'));
const DB={prepare(){return {bind(){return this;},async first(){return null;}};},async batch(items){return items.map(()=>({results:[]}));}};
const read=async path=>{
  const res=await worker.fetch(new Request('https://workshop.test'+path),{DB});
  assert.equal(res.status,200,path);
  return res.text();
};
const linesFor=(html,anchor)=>{
  const after=html.split('id="ability-'+anchor+'"')[1];
  assert.ok(after,anchor);
  const description=after.match(/class="ability-description-copy ability-description-joined">[\s\S]*?<p class="ability-jobname">[^<]*<\/p><p>([\s\S]*?)<\/p>/)?.[1];
  assert.ok(description,anchor+' prose');
  assert.doesNotMatch(description,/attack-tag/);
  return description;
};
for(const slug of ['un-ff15-p-nctt','un-ff15-p-ncts']){
  const html=await read('/pages/'+slug);
  assert.match(linesFor(html,'shadow-runner'),/Raises AGI by 12% and raises Luck by 12%/);
  assert.match(linesFor(html,'shukuchi'),/Raises Move by 1 and raises Jump by 1/);
}
const effects={unresolved:0,groups:[{scope:'Self',values:['Move (+1)','Jump (+1)']}]};
assert.equal(plainAbilityStatLines(effects,[{cue:'On hit',text:'Move/Jump +1'}]),null);
assert.equal(plainAbilityStatLines(effects,[{text:'Move/Jump +1 when attacked'}]),null);
assert.equal(plainAbilityStatLines(effects,[{text:'Move/Jump +2'}]),null);
assert.equal(plainAbilityStatLines(effects,[{text:'Move/Jump +1 for 3 turns'}]),null);
console.log('Both unit dossier routes use identical archive-backed stat lines; scoped, timed, and conflicting text stays intact.');
