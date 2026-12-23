import assert from 'node:assert/strict';
const {default:worker}=await import(new URL('../dist/server/index.js',import.meta.url));
const DBS=(hidden='')=>({prepare(sql){return{slug:'',bind(slug){this.slug=slug;return this;},async first(){
  if(sql.includes('hidden_catalog_units')&&this.slug===hidden)return {slug:hidden};
  return null;
}}},async batch(rows){return rows.map(()=>({results:[]}));}});
const req=(path,email='',hidden='')=>worker.fetch(new Request('https://workshop.test'+path,{headers:email?{'oai-authenticated-user-email':email}:{}}),
  {DB:DBS(hidden),WORKSHOP_OWNER_EMAIL:'owner@example.test'});
const ability=(id)=>'/pages/un-hk-p-'+id;
for(const [id,baseline,recorded,unique] of [
  ['horn','Sharpdart',9,'100% test baseline; use native normal-attack AP recovery'],
  ['lace','Void Pin',9,'Native katana normal attack without relocation'],
  ['kngt','Dream Nail',9,'Native Knight sword normal attack; no extra hit from the main job']
]){
  const route=ability(id);
  const html=await (await req(route)).text();
  assert.match(html,/archive\.inline-reference-v1\.css\?(?:r=[\d.]+&amp;)?kit=proposal-v1/);
  assert.match(html,/card-picker=dossier-kit-v4/);
  assert.match(html,/data-default-report-view="report-active-abilities"/,id);
  assert.match(html,/href="#report-active-abilities">Abilities/);
  assert.match(html,/data-report-tabs>.*<a href="#report-revised-kit">Revised kit<\/a>/);
  const revised=html.slice(html.indexOf('data-report-view="report-revised-kit"'));
  assert.match(revised,/Revised kit proposal/);
  assert.match(revised,/not a playable server record/);
  assert.ok(revised.includes('Normal Attack · Basic'));
  assert.ok(revised.includes(unique),id);
  assert.equal([...revised.matchAll(/data-revised-ability/g)].length,recorded,id);
  assert.ok(html.slice(0,html.indexOf('data-report-view="report-revised-kit"')).includes(baseline),id);
  assert.doesNotMatch(html,/Open in Unit Builder|Formation View|data-apply-loadout/);
  const owner=await req(route,'owner@example.test');
  assert.ok((await owner.text()).includes(unique));
  const hidden=await req(route,'',route.split('/').pop());
  assert.equal(hidden.status,404,route+' display still respects hidden list');
  assert.doesNotMatch(await hidden.text(),/data-report-view="report-revised-kit"/);
  const idUpper=route.split('/').pop().toUpperCase().replaceAll('-','_');
  const damage=await (await req('/party-formation?mode=4&view=damage-inputs&unit='+idUpper)).json();
  assert.deepEqual(damage.attackers,[]);
  assert.deepEqual(damage.unresolvedSlots,[1]);
}
const revisions=await (await req('/hollow-knight/implementation')).text();
assert.equal([...revisions.matchAll(/Normal Attack · Basic/g)].length,3);
const roster=await (await req('/custom-units?relation=Hollow+Knight&view=results')).json();
for(const id of ['horn','lace','kngt'])assert.ok(roster.html.includes(ability(id)));
const stock=await (await req('/pages/un-lw-p-hyoo')).text();
assert.doesNotMatch(stock,/data-default-report-view="report-active-abilities"|data-report-view="report-revised-kit"/);
const js=await (await req('/import-buffs.ux-foundation-v1.js?card-picker=dossier-kit-v4')).text();
assert.match(js,/inspector.dataset.defaultReportView/);
assert.match(js,/\[data-revised-ability\]/);
console.log('Hollow Knight public/owner dossier kit views, original and revised data, hidden records, and absent server/Formation records verified.');
const css=await (await req('/archive.inline-reference-v1.css?kit=proposal-v1')).text();
assert.match(css,/\.hk-revised-kit[^}]*container-type:inline-size/);
