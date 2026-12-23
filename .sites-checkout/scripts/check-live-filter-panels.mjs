import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const source=await readFile('dist/server/index.js');
const {default:worker}=await import('data:text/javascript;base64,'+source.toString('base64'));
const DB={prepare(){return {bind(){return this;},async first(){return null;}};},async batch(rows){return rows.map(()=>({results:[]}));}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
const query=async path=>{
  const res=await get(path);
  assert.equal(res.status,200,path);
  return res.json();
};
const getHTML=async path=>(await get(path)).text();
for(const [path,id] of [
  ['/map-browser','map-results'],
  ['/rework-tracker?system=bsu-all','bsu-results-list'],
  ['/effects-guide?ability-effect=Haste&category=beneficial-statuses','source-ability-results'],
  ['/search?q=Bahamut','workshop-search-results']
]){
  const html=await getHTML(path);
  assert.ok(html.includes('data-live-panel="'+id+'"'),path);
  assert.ok(html.includes('data-live-submit hidden>Retry</button><noscript>'),path);
  assert.ok(html.includes('id="'+id+'-count"'),path);
}
const group=await query('/map-browser?view=filter-results&q=Bamboo+Grove&map=QE_PVP_FRI_0200');
assert.equal(group.summary,'6 map groups');
assert.match(group.html,/Bamboo Grove/);
assert.doesNotMatch(group.html,/friend-map-board|Leonis Castle Archives/);
const variants=await query('/map-browser?view=filter-results&q=Bamboo+Grove&variants=1');
assert.equal(variants.summary,'31 entries');
const size=await query('/map-browser?view=filter-results&q=Bamboo+Grove&size=13x13');
assert.match(size.html,/13 × 13/);
assert.doesNotMatch(size.html,/15 × 11/);
assert.equal((await query('/map-browser?view=filter-results&q=nothingzzzz')).summary,'No matching maps');
const bsu=await query('/rework-tracker?view=filter-results&system=bsu-all&q=Engelbert');
assert.match(bsu.html,/Engelbert/);
assert.doesNotMatch(bsu.html,/proposal: Aileen/);
const roadmap=await getHTML('/rework-tracker');
assert.match(roadmap,/Rework roadmap/i);
assert.doesNotMatch(roadmap,/data-live-panel="roadmap-results"/,'The old standalone roadmap filter is retired');
const retired=await query('/rework-tracker?view=filter-results&q=Raegen');
assert.equal(retired.summary,'Use the Rework roadmap on the main tracker.');
assert.equal(retired.html,'');
const sourceAbility=await query('/effects-guide?view=filter-results&ability-effect=Haste&category=beneficial-statuses&ability-q=Hastega');
assert.match(sourceAbility.html,/Hastega/);
assert.match((await query('/search?view=filter-results&q=Bahamut&kind=Esper')).html,/Bahamut/);
assert.doesNotMatch((await query('/search?view=filter-results&q=Bahamut&kind=Esper')).html,/Equipment record/);
const art=JSON.parse(await readFile('worker/esper-battle-art.json','utf8'));
assert.equal(Object.keys(art).length,81);
const madeen=(await query('/party-formation?unit=UN_LW_P_SAKR&esper=UN_LW_S_MDEN&mode=4&view=damage-inputs&battle=map')).attackers[0];
assert.equal(madeen.battle.esper.portrait,'/art/'+art.UN_LW_S_MDEN);
const [asset,catalog]=await Promise.all([get(madeen.battle.esper.portrait),getHTML('/espers/UN_LW_S_MDEN')]);
assert.equal(asset.status,200);
assert.equal(asset.headers.get('content-type'),'image/webp');
assert.match(catalog,/esper-archive-un-lw-s-mden/);
console.log('Live filters, full-page search, and exact equipped battle portrait passed.');
