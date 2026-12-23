import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const bundle=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(bundle).toString('base64'));
const route=path=>worker.fetch(new Request('https://workshop.test'+path),{DB:{}});
const text=async path=>await (await route(path)).text();
const fragment=async params=>(await route('/effects-guide?'+new URLSearchParams({view:'results',...params}))).json();
const countFull=html=>[...html.matchAll(/<article class="effect-guide-card" id="/g)].length;
const countIndex=html=>[...html.matchAll(/<article class="effect-guide-card effect-guide-index-entry" id="/g)].length;
const initial=await text('/effects-guide');
const compact=await fragment();
assert.match(initial,/<input id="effect-guide-search" type="search"/);
assert.match(initial,/<div class="vc-main-controls effect-guide-primary-controls">[\s\S]*?<select name="source"/);
assert.match(initial,/<details class="gear-filters effect-guide-display-controls"><summary>Sort options/);
assert.match(initial,/Search includes all effects/);
assert.match(compact.html,/<details class="effect-guide-category[^"]*" id="effects-category-/);
assert.equal(countIndex(compact.html),0);
assert.doesNotMatch(compact.html,/no standalone wording|\d+ more effects?/);
const ids=[...compact.html.matchAll(/<article class="effect-guide-card" id="([^"]+)"/g)].map(match=>match[1]);
assert.equal(new Set(ids).size,ids.length);
assert.equal(ids.length,[...compact.html.matchAll(/class="effect-guide-summary"/g)].length);
for(const name of ['Haste','Boost']){
  const exact=await fragment({q:name});
  assert.ok(exact.html.includes('<article class="effect-guide-card" id="'+name.toLowerCase()+'">'),name+' exact card is expanded into full evidence');
}
const wideCategory=[...compact.html.matchAll(/id="effects-category-([^"]+)"[^>]*><summary><h2>[^<]+<small class="effect-guide-group-total">([0-9,]+)<\/small>/g)]
  .find(match=>Number(match[2].replaceAll(',',''))>24)?.[1];
assert.ok(wideCategory);
const full=await fragment({category:wideCategory,browse:'all'});
assert.equal(countIndex(full.html),0);
assert.match(full.html,/<details class="effect-guide-category[^"]*" id="effects-category-[^"]+" open>/);
assert.equal(countFull(full.html),Number(full.html.match(/effect-guide-group-total">([0-9,]+)/)[1].replaceAll(',','')));
assert.match((await fragment({q:'***'})).html,/Enter an effect name or a word to search/);
assert.match((await fragment({q:'Haste',category:'harmful-statuses'})).html,/href="\/effects-guide\?q=Haste".*?Search all categories and sources/);
assert.match((await fragment({q:'zz-unmatched-query'})).html,/aria-label="Try a known effect"/);
const correctedDr=(await fragment({q:'Reduction of Phys Dmg Taken'})).html;
assert.match(correctedDr,/<h3>Physical Dmg Reduction<\/h3>/);
assert.doesNotMatch(correctedDr,/<li>Reduction of Phys Dmg Taken<\/li>/);
for(const q of ['***','zz-unmatched-query']){
  assert.match((await fragment({q})).html,/data-result-filter-clear href="\/effects-guide"/);
}
assert.match(await text('/effects-guide?q=zz-unmatched-query'),/data-result-filter-clear href="\/effects-guide"/);
assert.doesNotMatch((await fragment({q:'<script>alert(1)</script>'})).html,/<script>/);
console.log('Effects Guide: '+countFull(compact.html)+' full cards, '+countIndex(compact.html)+' directory entries, '+Buffer.byteLength(initial)+' bytes. Exact results, categories, legacy IDs and empty-state recovery passed.');

const archive=JSON.parse(await readFile(new URL('../worker/effects-guide-data.json',import.meta.url),'utf8'));
const allRows=archive.categories.flatMap(([,rows])=>rows);
for(const [label,,,,,,evidence] of allRows){
  const sources=evidence.abilities.map(i=>archive.abilityRefs[i]);
  assert.ok(sources.every(([id,...units])=>id&&units.length&&units.every(i=>archive.unitIds[i])),label+' has valid source records');
  assert.equal(new Set(sources.map(([id])=>id)).size,sources.length,label+' reports each ability variant once');
}
const haste=(await fragment({q:'Haste',category:'beneficial-statuses'})).html;
const detailsPath=haste.match(/href="([^"]*ability-effect=Haste[^"]*)">Full ability descriptions \(\d+\)/)?.[1]?.replaceAll('&amp;','&');
assert.ok(detailsPath,'exact effect entry links to ability reports');
assert.match(detailsPath,/from-guide=1.*guide-q=Haste.*guide-category=beneficial-statuses/);
assert.doesNotMatch(compact.html,/id="sk-[^"]+"><h3>/,'initial guide does not embed ability reports');
const first=await text(detailsPath);
const second=await text(detailsPath+'&page=2');
const reportIds=page=>[...page.matchAll(/<article class="effect-guide-card" tabindex="-1" id="([^"]+)"><h3>/g)].map(m=>m[1]);
const visible=page=>page.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<[^>]*>/g,' ');
const identifier=/\b(?:SK|BUFF|UN|JB|AF|VC|QE|SKE)_[A-Z0-9_]+\b/;
for(const reportPage of [first,second])assert.doesNotMatch(visible(reportPage),identifier);
assert.match(first,/Haste: source abilities/);

assert.equal(reportIds(first).length,24);
assert.ok(reportIds(second).length&&reportIds(second).every(id=>!reportIds(first).includes(id)));
const filtered=await text(detailsPath+'&ability-q=Angelic+Halo');
assert.equal(reportIds(filtered).length,1);
assert.match(filtered,/<h3>Angelic Halo<\/h3>/);
assert.match(filtered,/Ability description[\s\S]*Bestows Dmg Reduction for Wider Attack Area[\s\S]*bestows Haste for 3 turns/);
assert.match(filtered,/<details class="effect-guide-targeting"><summary>Targeting<\/summary>/);
assert.match(await text(detailsPath+'&ability-q=zz-unmatched'),/No matching abilities/);
assert.equal((await route('/effects-guide?category=beneficial-statuses&ability-effect=not-an-effect')).status,404);
console.log('Full ability reports: '+new Set(archive.abilityRefs.map(([id])=>id)).size.toLocaleString('en-US')+
  ' distinct records. Effect joins, complete archive wording, bounded pages, search, and unknown effects passed.');

const berserk='/effects-guide?category=harmful-statuses&ability-effect=Berserk';
const bartz=await text(berserk+'&role=self&ability-q=Bartz');
assert.doesNotMatch(visible(bartz),identifier);
assert.match(bartz,/Attempts to apply Berserk · Received by the caster · 25% base chance/);
assert.doesNotMatch(bartz,/effect-guide-targeting/,'a reaction is not a manually aimed move');
assert.doesNotMatch(await text(berserk+'&role=target&ability-q=Bartz'),/SK_LW_VIK_R_1/);
assert.doesNotMatch(await text(berserk+'&role=resist&ability-q=Bartz'),/SK_LW_VIK_R_1/);
assert.match(await text(berserk+'&role=innate&ability-q=Bartz'),/Innate Berserk resistance: \+50/);
