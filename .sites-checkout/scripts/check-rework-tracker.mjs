import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const bundle=await readFile('dist/server/index.js');
const {default:worker}=await import('data:text/javascript;base64,'+bundle.toString('base64'));
const DB={prepare(){return {bind(){return this;},async first(){return null;},async all(){return {results:[]};}}},async batch(items){return items.map(()=>({results:[]}));}};
const get=async path=>{
  const res=await worker.fetch(new Request('https://workshop.test'+path),{DB});
  assert.equal(res.status,200);
  return res.text();
};
const html=await get('/rework-tracker');
const section=(body,id)=>body.match(new RegExp('<section[^>]* id="'+id+'"[^>]*>([\\s\\S]*?)</section>'))?.[1]??'';
const tests=['un-lw-p-ailt','un-ff15-p-arnt','un-prs5-p-jokt','un-ff15-p-nctt','un-ff15-p-prmt','un-prs5-p-qunt','un-prs5-p-vltt'];
const custom=['un-ff15-p-glds','un-ff15-p-igns'];
const entries=region=>[...region.matchAll(/data-rework-entry="([^"]+)"/g)].map(m=>m[1]);
assert.deepEqual(entries(section(html,'playtest')),[tests[0],tests[1],...custom,...tests.slice(2)]);
assert.match(section(html,'playtest'),/Gladiolus[\s\S]*Custom kit[\s\S]*Ignis[\s\S]*Custom kit/);
assert.doesNotMatch(html,/id="ffxv-custom"/);
// WBEL is excluded from the public planning view.
assert.doesNotMatch(html,/id="current-design-focus"|WBEL balance checks/);
assert.ok(html.includes('id="workstreams"') && html.indexOf('id="workstreams"')<html.indexOf('id="roadmap"'));
assert.equal(entries(html).length,9);
for(const slug of tests)assert.match(html,new RegExp('href="/rework-tracker\\?proposal='+slug+'"'));
for(const slug of custom)assert.match(html,new RegExp('href="/pages/'+slug+'"'));
assert.doesNotMatch(html,/Original unit dossiers|id="new-units"|Warrior of Light|Garland\?|Targeted mastery review|Mastery design pass|Slime|Addison Rae|un-hk-p-horn/);
assert.match(html,/href="\/rework-tracker" aria-current="page"/);
const roadmap=section(html,'roadmap');
assert.match(roadmap,/Final Fantasy VII[\s\S]*Summoner rework research[\s\S]*Hollow Knight[\s\S]*Mont and Sterne/);
assert.match(roadmap,/N-rarity faction soldiers<\/strong> <small[^>]*>Planned<\/small>[\s\S]*Fire for Leonis and Ice for Wezette[\s\S]*not final/);
assert.doesNotMatch(section(html,'current-design-focus'),/N-rarity faction soldiers/);
assert.match(roadmap,/Realmscourge now lowers DEF by 25/);
assert.match(roadmap,/href="\/hollow-knight\/implementation"/);
assert.match(html,/aria-label="Balance references"/);
for(const url of ['/balance-handoff','/rework-tracker?system=bsu-all','/rework-tracker?system=balance-proposals','/rework-tracker?system=penetration-budget'])
 assert.ok(html.includes('href="'+url+'"'),url);
const beforeAfter=await get('/rework-tracker?proposal=un-ff15-p-nctt');
assert.match(beforeAfter,/Noctis · Balance proposal/);
assert.match(beforeAfter,/class="rework-effect-side rework-effect-before"><strong>Before<\/strong>.*Open original kit/);
assert.match(beforeAfter,/class="rework-effect-side rework-effect-after"><strong>After<\/strong>.*Open TEST proposal/);
assert.match(beforeAfter,/Blade Toss numeric changes[\s\S]*?<th scope="col" class="rework-value-before">Before<\/th>[\s\S]*?<th scope="col" class="rework-value-after">After<\/th>/);
assert.match(beforeAfter,/<th scope="row">Damage modifier<\/th><td class="rework-value-before">121%<\/td><td class="rework-value-after"><span>165%<\/span><span class="rework-delta" aria-label="Change: \+44 pp">\+44 pp<\/span>/);
assert.match(beforeAfter,/rework-effect-before"><h4>Before<\/h4>/);
assert.match(beforeAfter,/rework-effect-after"><h4>After<\/h4>/);
assert.match(beforeAfter,/Not in this kit\./);
assert.match(beforeAfter,/See newer pending proposals/);
assert.match(beforeAfter,/Red Mage/);
assert.match(beforeAfter,/Master Ability/);
for(const slug of ['un-ff15-p-nctt','un-ff15-p-arnt','un-prs5-p-qunt']){
  const comparison=await get('/rework-tracker?proposal='+slug);
  const nav=comparison.match(/<nav class="rework-jumps" aria-label="Jump to changes">([\s\S]*?)<\/nav>/)?.[1];
  assert.ok(nav,slug);
  const links=[...nav.matchAll(/href="#(changed-[^"]+)">[^<]+ <span class="rework-count">(\d+)<\/span>/g)];
  const regions=[...comparison.matchAll(/<section class="rework-section" id="(changed-[^"]+)"/g)];
  assert.deepEqual(links.map(x=>x[1]),regions.map(x=>x[1]),slug);
  for(const [,id,count] of links){
    const content=section(comparison,id);
    const rows=id.endsWith('stats')?content.match(/<th scope="row">/g):content.match(/<li><h3>/g);
    assert.equal(Number(count),rows?.length,id);
  }
}
assert.doesNotMatch(await get('/rework-tracker?q=%3Cscript%3Ebad%3C%2Fscript%3E'),/<script>bad/);
console.log('Slim tracker: ordered roadmap, 9 exact variant entries, no New Units or duplicate dossiers.');
