import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const code=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const DB={prepare(){return {bind(){return this;},async first(){return null;}}},async batch(statements){return statements.map(()=>({results:[]}));}};
const route=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
const html=async path=>(await route(path)).text();
const results=async(path,params={})=>(await route(path+'?'+new URLSearchParams({view:'results',...params}))).json();

const aliases=await results('/search',{q:'truststones',kind:'Page'});
assert.ok(aliases.items.some(row=>row.href==='/materia'));
assert.ok((await results('/search',{q:'VC',kind:'Page'})).items.some(row=>row.href==='/vision-cards'));
const handoff=await html('/search?q=foo%26bar+no-such-record');
assert.match(handoff,/aria-label="Search reference catalogs"/);
assert.match(handoff,/href="\/equipment\?q=foo%26bar\+no-such-record"/);
assert.match(await html('/search?q=%3F%3F%3F'),/Enter a word or a name to search/);

const effects=await html('/effects-guide');
assert.match(effects,/Name order within groups/);
assert.match(effects,/class="effect-guide-record-tags"><span>\d+ units?/);
assert.match(effects,/class="effect-guide-record-tags"><span>\d+ units?<\/span>/);
assert.doesNotMatch(effects,/class="effect-guide-record-tags"><span>\d+ units?<\/span><span>Game record examples/,'example label stays on its disclosure only');
const effectEmpty=await results('/effects-guide',{q:'Haste',category:'harmful-statuses'});
assert.match(effectEmpty.html,/No effects match/);
assert.match(effectEmpty.html,/href="\/effects-guide\?q=Haste".*?Search all categories and sources/);
const haste=await results('/effects-guide',{q:'Haste',category:'beneficial-statuses'});
assert.match(haste.html,/id="haste"/);
assert.match(haste.html,/aria-label="Link to Haste" href="\/effects-guide\?q=Haste&amp;category=beneficial-statuses#haste"/);
assert.doesNotMatch((await results('/effects-guide',{q:'<script>isnotted'})).html,/<script>/);

const stoneAll=await html('/materia');
assert.match(stoneAll,/Any perk/);
assert.match(stoneAll,/Stat sort direction/);
assert.match(stoneAll,/Both sides|Left · I \/ F \/ W/);
assert.match(stoneAll,/Set bonuses <span>\d+/);
const stoneSet=(await results('/materia',{q:'Vital',slot:'I',kind:'sets'})).html;
assert.match(stoneSet,/Set positions: I \/ F \/ W/);
assert.match(stoneSet,/Matching filters: I/);
assert.doesNotMatch(stoneSet,/Matching filters: I \/ F/);
const stoneConflict=(await results('/materia',{slot:'I',side:'right',q:'Vital',kind:'sets'})).html;
assert.match(stoneConflict,/Position I is on the left side/);
assert.match(stoneConflict,/href="\/materia\?slot=I&amp;q=Vital&amp;kind=sets".*?clear side filter/);

assert.match(stoneConflict,/data-result-filter-clear href="\/materia"/);
const stoneEmpty=(await results('/materia',{q:'zz-no-match',slot:'I'})).html;
assert.match(stoneEmpty,/No Truststones, sets, or perks match these filters/);
assert.match(stoneEmpty,/data-result-filter-clear href="\/materia"/);
assert.match(await html('/materia?q=zz-no-match'),/data-result-filter-clear href="\/materia"/);

const espers=await results('/espers');
assert.equal(espers.summary,'81 Espers');
assert.equal((espers.html.match(/class="card workshop-item esper-catalog-card"/g)||[]).length,81);
assert.match((await results('/espers',{q:'Madeen'})).html,/href="\/espers\/UN_LW_S_MDEN"/);
assert.doesNotMatch((await results('/espers',{q:'Madeen',element:'Fire'})).html,/UN_LW_S_MDEN/);
const esper=await html('/espers/UN_LW_S_MDEN');
assert.match(esper,/3★ Max-level stats[\s\S]*before board bonuses or resonance/);
assert.match(esper,/Top 3 Board Picks[\s\S]*path cost includes prerequisites/i);
assert.equal((await route('/espers/not-a-record')).status,404);

const cosmetics=await html('/cosmetics');
assert.match(cosmetics,/Artwork only\. Cosmetics do not affect builds\./);
assert.match(cosmetics,/Artwork not in the archive/);
assert.match(cosmetics,/<article class="card workshop-item cosmetic-card">/);
for(const art of ['', 'yes', 'no']){
  const empty=await results('/cosmetics',{q:'zz-no-matching-cosmetic',art});
  assert.equal(empty.summary,'0 cosmetics');
  assert.match(empty.html,/data-result-filter-clear href="\/cosmetics"/);
}
assert.match(await html('/cosmetics?q=zz-no-matching-cosmetic'),/data-result-filter-clear href="\/cosmetics"/);
const illustrated=await results('/cosmetics',{art:'yes'});
assert.doesNotMatch(illustrated.html,/class="cosmetic-unillustrated"/);
assert.match(illustrated.html,/alt="[^"]+ cosmetic artwork"/);
assert.match(illustrated.html,/loading="lazy" decoding="async"/);
const unillustrated=await results('/cosmetics',{art:'no'});
assert.match(unillustrated.html,/class="cosmetic-unillustrated"/);
assert.doesNotMatch(unillustrated.html,/<article class="card workshop-item cosmetic-card">/);
assert.match(await html('/espers'),/Missing values sort last/);
assert.match(stoneAll,/aria-label="Peak recorded roll /);
assert.match(await html('/equipment'),/class="reference-inline-groups"/);

const cosmetic=await route('/equipment/AF_BSW_LW_STRN_2');
assert.equal(cosmetic.status,303);
assert.match(cosmetic.headers.get('Location'),/^\/cosmetics\?q=Lion%20Blade$/);
assert.doesNotMatch((await results('/cosmetics',{q:'Arcadia'})).html,/Arcadia Gun/);

const css=await html('/archive.css');
assert.match(css,/\.esper-catalog-card \.esper-evocation-preview\s*{\s*display:-webkit-box/);
assert.match(css,/\.reference-catalog \.cosmetic-card:hover\s*{\s*cursor:default/);
assert.match(css,/\.reference-catalog \.cosmetic-unillustrated li\s*{border-style:dashed/);
assert.match(css,/\.effect-guide-record-tags span/);
console.log('Reference PFU: aliases, query handoffs, source markers, accurate set scope, filter recovery, Esper and Cosmetic routes passed.');

// Vision Cards: media, metadata and effects remain together without row stretch.
const vcSpaceCSS=await readFile(new URL('../worker/catalog-comparison.css',import.meta.url),'utf8');
assert.match(vcSpaceCSS,/\.vc-catalog-row\{[^}]*grid-template-rows:auto auto;align-content:start/);
assert.match(vcSpaceCSS,/\.vc-catalog:not\(\.catalog-compact-mode\) \.vc-catalog-grid\{\s*grid-template-columns:repeat\(auto-fill,minmax\(min\(100%,13\.25rem\),1fr\)\);align-items:start/);
assert.match(vcSpaceCSS,/\.vc-catalog \.vc-tile-copy\{flex:none\}/);
assert.match(vcSpaceCSS,/@media\(max-width:600px\)\{\s*\.workshop-reference \.vc-catalog:not\(\.catalog-compact-mode\) \.vc-catalog-grid\{\s*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
assert.match(vcSpaceCSS,/@media\(max-width:360px\)\{\s*\.workshop-reference \.vc-catalog:not\(\.catalog-compact-mode\) \.vc-catalog-grid\{grid-template-columns:minmax\(0,1fr\)/);
const vcSpace=(await results('/vision-cards',{q:'The Lion Castle Reborn'})).html;
assert.match(vcSpace,/vc-catalog-row"><a class="card workshop-item vc-catalog-tile"[^>]*>[\s\S]*?vc-tile-art[\s\S]*?The Lion Castle Reborn[\s\S]*?<\/a><button[^>]*catalog-pin[\s\S]*?<div class="vc-result-detail">[\s\S]*?Acquired JP/);
console.log('Vision Card artwork, pin and real effects remain intact in the non-stretching layout.');

const origin='https://workshop.test';
const detailHref=(html,path)=>{
  const prefix=path.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  return html.match(new RegExp('href="('+prefix+'[^"]*)"'))?.[1].replaceAll('&amp;','&');
};
for(const [kind,id,filters] of [
  ['vision-cards','VC_LW_LATER',{q:'The Lion Castle Reborn',sort:'atk',order:'desc'}],
  ['equipment','AF_LW_DAG_020_5',{q:'Carnwennan',sort:'atk',upgrade:'6'}]
]){
  const {html:cards}=await results('/'+kind,{...filters, 'vc-unit':'UN_LW_P_ELDE','vc-mode':'2'});
  const itemPath='/'+kind+'/'+id;
  const detail=detailHref(cards,itemPath);
  assert.ok(detail,itemPath);
  const query=new URLSearchParams(new URL(detail,origin).searchParams.get('fromCatalog'));
  assert.deepEqual(Object.fromEntries(query),filters,'public filters only; no private Formation member or mode');
  const address='/'+kind+'?'+new URLSearchParams(filters);
  const back=(await html(detail)).match(/<div class="pagebar"><a href="([^"]+)"/)?.[1].replaceAll('&amp;','&');
  assert.equal(back,address,'breadcrumb restores the exact public result controls');
  assert.equal((await route(back)).status,200);
}
const tampered=new URLSearchParams([
  ['q','Rhythm & Refrain'],['element','1'],['element','2'],['jobGroup','Mages'],
  ['vc-fit','team'],['vc-unit','UN_LW_P_ELDE'],['view','results'],['next','https://example.org']
]);
const dirty=await html('/vision-cards/VC_LW_LATER?'+new URLSearchParams({fromCatalog:tampered.toString()}));
const returned=dirty.match(/<div class="pagebar"><a href="([^"]+)"/)?.[1].replaceAll('&amp;','&');
const next=new URL(returned,origin);
assert.equal(next.pathname,'/vision-cards');
assert.equal(next.searchParams.get('q'),'Rhythm & Refrain');
assert.deepEqual(next.searchParams.getAll('element'),['1','2']);
assert.equal(next.searchParams.get('vc-fit'),'team','team fit mode can reconstruct from local Formation');
assert.ok(!['vc-unit','view','next'].some(key=>next.searchParams.has(key)));
assert.match(await html('/equipment/AF_LW_DAG_020_5'),/<div class="pagebar"><a href="\/equipment">/);
const lion=(await results('/vision-cards',{q:'The Lion Castle Reborn',sort:'atk'})).html;
assert.match(lion,/<span class="vc-ranked-stat">ATK 100<\/span><span class="catalog-compact-stats">ATK 100 · HP 999 · MAG 100<\/span>/);
assert.match(vcSpaceCSS,/\.catalog-compact-mode \.vc-tile-copy>\.vc-ranked-stat\{display:none\}/);
console.log('Equipment and Vision Card breadcrumbs preserve public filters without Formation IDs; compact ranked stat appears once.');

// Equipment: native disclosure contains only the extra filtered rows, outside the item link.
const scopedGear=(await results('/equipment',{q:'Blessed Revolver',effect:'Resistance'})).html;
assert.match(scopedGear,/<\/a><button[^>]+[\s\S]*?<\/button><details class="equipment-matched-effects">/);
const extraGear=scopedGear.match(/<details class="equipment-matched-effects">([\s\S]*?)<\/details>/)?.[1];
assert.ok(extraGear);
assert.match(extraGear,/\+1 more matching effect for Blessed Revolver \+6/);
assert.match(extraGear,/Missile Attack Res Piercing Rate \+20[\s\S]*?Always-on bestowed/);
assert.equal((extraGear.match(/class="gear-effect-match"/g)||[]).length,1);
assert.doesNotMatch((await results('/equipment',{q:'Blessed Revolver',effect:'Missile'})).html,/equipment-matched-effects/);
console.log('Equipment disclosures show only the extra matches and stay independent of the detail link and pin.');
