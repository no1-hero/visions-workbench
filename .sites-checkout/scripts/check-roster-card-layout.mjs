import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const source=await readFile(new URL('../dist/server/index.js',import.meta.url));
const {default:worker}=await import('data:text/javascript;base64,'+source.toString('base64'));
const db={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB:db});
for(const [path,query,slug,rarity,element] of [
  ['/units','9S','un-nier-p-n9ts','UR','Lightning'],
  ['/custom-units','Mont','un-lw-p-mont-10','UR','Wind'],
  ['/custom-units','Sterne','un-lw-p-strn-10','UR','Light']
]){
  const response=await get(path+'?view=results&q='+query);
  assert.equal(response.status,200);
  const {html}=await response.json();
  assert.match(html,/grid roster-portrait-grid/);
  const card=[...html.matchAll(/<a class="card has-art roster-tile"[^>]*>[\s\S]*?<\/a>/g)]
    .map(([entry])=>entry).find(entry=>entry.includes('href="/pages/'+slug));
  assert.ok(card,slug);
  assert.match(card,/<div class="roster-portrait"><div class="roster-image-pane"><img [^>]+unit-art[\s\S]*?<\/div><div class="card-copy">/);
  assert.match(card,/aria-label="[^"]+" aria-describedby="roster-details-[^"]+"/);
  assert.match(card,new RegExp('roster-badges">\\s*<img class="roster-badge roster-rarity"[^>]*alt="'+rarity+'"[^>]*></span><span class="roster-job-emblems"[^>]*><img class="roster-badge roster-element"[^>]*alt="'+element+'"'));
  assert.match(card,/roster-job-emblems[^>]*>[\s\S]*job-group-[a-z]+\.webp[\s\S]*class="card-copy"><h3[\s\S]*roster-cost">Cost \d+/);
}
for (const route of ['/units','/custom-units']) {
  const {html}=await (await get(route+'?view=results')).json();
  assert.match(html,/grid roster-portrait-grid/);
  assert.ok([...html.matchAll(/class="card has-art roster-tile"/g)].length >= 4);
}
const css=await readFile(new URL('../worker/style.css',import.meta.url),'utf8');
assert.match(css,/\.client-frame\.roster-browser \.grid\{[^}]*justify-content:center/);
assert.match(css,/\.roster-browser \.grid \.roster-tile\{\s*flex:0 0 min\(320px,calc\(\(100% - var\(--roster-gap\)\)\/2\)\);max-width:100%;\s*min-height:0;aspect-ratio:1/);
assert.match(css,/\.roster-browser \.roster-tile \.unit-art\{object-fit:contain/);
assert.match(css,/\.roster-browser \.roster-portrait \.roster-cost\{[^}]*position:absolute;inset:\.7rem \.48rem auto auto;transform:translateY\(-100%\)/);
assert.match(css, /--roster-filter-tile-size:2\.65rem/);
assert.match(css, /:is\(\.element-filters,\.job-group-filters\) \.roster-choice\{[^}]*inline-size:var\(--roster-filter-tile-size\);[^}]*block-size:var\(--roster-filter-tile-size\)/);
assert.match(css, /:is\(\.element-filters,\.job-group-filters\)\{[^}]*flex-wrap:wrap/);
console.log('Both unit browsers: square roster cards, badge order, unit link labels, job emblems, cost and uncropped art passed.');

const vertical=await (await get('/units?layout=vertical')).text();
const horizontal=await (await get('/units?layout=horizontal')).text();
const custom=await (await get('/custom-units?layout=vertical')).text();
assert.match(vertical,/<form[^>]*action="\/units"[^>]*data-unit-filters[\s\S]*?<div data-roster-results><div class="grid roster-portrait-grid"/);
assert.doesNotMatch(vertical,/data-horizontal-board/);
assert.match(horizontal,/<div class="roster-sideways-board"[^>]*data-horizontal-board><div data-roster-results>/);
assert.match(custom,/<form[^>]*action="\/custom-units"[^>]*data-unit-filters/);
assert.match(css,/\.roster-image-pane\{[^}]*overflow:hidden/);
assert.match(css,/\.roster-portrait\{width:100%;height:100%;display:grid;grid-template-rows:minmax\(0,1fr\) auto/);
assert.match(css,/\.roster-sideways-board \.grid\{[^}]*grid-auto-flow:column;[^}]*grid-template-rows:repeat\(2,auto\)/);
const pass=await readFile(new URL('../worker/unit-usability-pass.css',import.meta.url),'utf8');
assert.match(pass,/\.listing:has\(>form\[action="\/units"\]\) > \[data-roster-results\]\{\s*container:regular-unit-roster \/ inline-size/);
assert.match(pass,/@media\(max-width:600px\)[\s\S]*?\.client-frame\.roster-browser \.grid\{\s*display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
const rules=Array.from(pass.matchAll(/@container regular-unit-roster \(min-width:(\d+)rem\)\{[^}]+--roster-columns:(\d)/g),([,rem,columns])=>[+rem*16,+columns]);
assert.deepEqual(rules,[[528,3],[720,4],[912,5]]);
const count=width=>rules.reduce((n,[min,cols])=>width>=min?cols:n,2);
assert.deepEqual([327,527,528,719,720,911,912,1050,1800].map(count),[2,2,3,3,4,4,5,5,5]);
assert.match(pass,/flex-basis:calc\(\(100% - \(var\(--roster-column-count\) - 1\) \* var\(--roster-gap\)\) \/ var\(--roster-column-count\)\)/);
console.log('Regular Vertical browser: responsive 2–5 columns; Custom and the two-row Horizontal layout are isolated.');
