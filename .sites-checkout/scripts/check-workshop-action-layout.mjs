import assert from 'node:assert/strict';
const {default:worker}=await import(new URL('../dist/server/index.js',import.meta.url));
const DB={prepare(){return{bind(){return this;},async first(){return null;}};},async batch(rows){return rows.map(()=>({results:[]}));}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
async function listing(path){
  const response=await get(path);
  assert.equal(response.status,200,path);
  return response.text();
}
function filterForm(html,attribute='data-reference-filters'){
  const pos=html.indexOf(attribute);
  assert.ok(pos>=0,attribute);
  return html.slice(html.lastIndexOf('<form',pos),html.indexOf('</form>',pos)+7);
}
function unique(form,test){assert.equal([...form.matchAll(test)].length,1,test.source);}
for(const [route,label] of [['/vision-cards','More filters'],['/equipment','Filters'],['/espers','Filters']]){
  const h=filterForm(await listing(route)), dock=h.indexOf('class="workshop-filter-dock"');
  assert.ok(dock>0,route);
  const disclosure=h.indexOf('>'+label+'</summary>',dock), reset=h.indexOf('data-filter-clear',dock);
  assert.ok(disclosure>dock&&reset>disclosure,route);
  unique(h,/data-filter-clear\b/g);
  unique(h,/data-filter-submit\b/g);
  assert.match(h,new RegExp('data-filter-clear href="'+route+'"'));
}
for(const route of ['/cosmetics','/materia','/effects-guide']){
  const h=filterForm(await listing(route));
  assert.match(h,/class="filter-actions workshop-action-row"/,route);
  unique(h,/data-filter-clear\b/g);
}
const roster=filterForm(await listing('/units?q=hyoh'),'data-unit-filters');
assert.match(roster,/workshop-filter-dock[^>]*><details class="unit-kit-search-help".*data-filter-clear href="\/units(?:\?layout=vertical)?".*<\/div><\/div><\/form>/s);
assert.ok(roster.indexOf('name="q"')<roster.indexOf('workshop-filter-dock'));
const vc=filterForm(await listing('/vision-cards?vc-feature=agi&vc-feature=luck&vc-feature-logic=or'));
assert.match(vc,/name="vc-feature" value="agi"[^>]*checked/);
assert.match(vc,/name="vc-feature" value="luck"[^>]*checked/);
assert.match(vc,/legend>Match effects<\/legend>[\s\S]*?type="radio" name="vc-feature-logic" value="or"[^>]*checked/);
assert.match(vc,/name="(?:vc-)?element"/);
assert.match(vc,/name="jobGroup"/);
const order=vc.indexOf('Quick effects'), match=vc.indexOf('Match effects'), dock=vc.indexOf('class="workshop-filter-dock"');
assert.ok(match>order&&dock>match);
for(const op of ['and','or']){
  const q=await (await get('/vision-cards?view=results&vc-feature=agi&vc-feature=luck&vc-feature-logic='+op)).json();
  assert.ok(q.summary&&q.html,op);
}
const party=await listing('/party-formation?mode=4&unit=UN_LW_P_HYOO');
assert.match(party,/data-party-pick-reset disabled>Reset filters/);
assert.match(party,/data-party-card-filters hidden>[\s\S]*?legend>Match effects<\/legend>/);
assert.match(party,/data-party-card-filters hidden>[\s\S]*?picker-eligibility/);
assert.match(party,/data-party-pick-current hidden>Go to equipped/);
const css=await (await get('/workshop-unified.v8.css')).text();
assert.match(css,/\.workshop-filter-dock\s*\{\s*display:flex;align-items:flex-start;justify-content:flex-start;flex-wrap:wrap/);
assert.match(css,/\.vc-effect-logic input\[type=radio\]/);
assert.match(css,/max-width:640px\)\{\s*\.workshop-unified #workshop-content \.vc-featured-group>strong\{flex-basis:100%\}/);
console.log('Shared button layouts retain one Search/Reset, advanced order, native AND/OR, always-visible element/job controls, picker actions, and responsive styles.');
