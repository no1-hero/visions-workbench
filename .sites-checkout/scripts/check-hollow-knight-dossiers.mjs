import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../dist/server/index.js',import.meta.url));
const {default:worker,proposalDamageTiers,proposalDamageDescription,tableData,abilityDamageModifier}=await import('data:text/javascript;base64,'+Buffer.concat([src,Buffer.from('\nexport {proposalDamageTiers,proposalDamageDescription,tableData,abilityDamageModifier};')]).toString('base64'));
const db={prepare(){return{bind(){return this;},async first(){return null;}}},async batch(a){return a.map(()=>({results:[]}));}};
async function get(path){
  const res=await worker.fetch(new Request('https://workshop.test'+path),{DB:db});
  assert.equal(res.status,200,path);
  return res;
}
const roster=await (await get('/custom-units?relation=Hollow+Knight&view=results')).json();
assert.equal(roster.summary,'3 units of 46');
const standard=await (await get('/units?q=Hollow+Knight&view=results')).json();
assert.match(standard.summary,/^0 units of 325$/);
const equipment=await (await get('/equipment')).text();
for(const [id,portrait,weapon,move,ailment,field] of [
  ['horn','hornet','pure-steel-needle','Sharpdart','Frostbite','Soldier'],
  ['lace','lace','gilded-pin','Void Pin','Sleep','Manic Duelist'],
  ['kngt','the-knight','pure-nail','Dream Nail','Poison','Cost not listed']
]){
  const page='/pages/un-hk-p-'+id;
  const href='/equipment/'+weapon;
  const html=await (await get(page)).text();
  assert.ok(roster.html.includes(page),id);
  for(const fragment of ['not a playable server record','data-report-tabs','dossier-support-group','unit-stats-dialog','Dream Enhancement','/art/unit-roster-un-hk-p-'+id+'-painted.webp',href,move,ailment,field])assert.ok(html.includes(fragment),id+': '+fragment);
  assert.doesNotMatch(html,/Open in Unit Builder|Formation View|data-apply-loadout/);
  if(id==='horn'){
    assert.match(html,/<dt>Subjob 1<\/dt><dd>Soldier<\/dd>/);
    assert.match(html,/Soldier · Subjob/);
    assert.match(html,/Self-Sacrifice/);
    assert.doesNotMatch(html,/Samurai|availability is not confirmed/);
    assert.match(html,/data-report-view="report-equipment"/);
    assert.doesNotMatch(html,/data-report-view="report-revised-kit"/);
    for(const label of ['Normal Attack','Hazard Form','Osmose Force','Paralyzing Edge','All-Out Assault','Binding Javelin','Counter Slash','Counter Trick'])
      assert.ok(html.includes(label),label);
    assert.match(html,/tag-damage[^>]*>DMG 165% \(M\)</);
    assert.match(html,/tag-damage[^>]*>DMG 200% \(L\)</);
    assert.match(html,/86%, XS/);
    assert.match(html,/\/effects-guide\/damage-tiers/);
    assert.match(html,/tag-damage[^>]*>DMG 165%<\/span>/,'inherited records retain numerical tags without proposal defaults');
    assert.match(html,/tag-hits[^>]*>4 hits</);
    assert.match(html,/tag-ap[^>]*>22 AP</);
    assert.match(html,/tag-guaranteed[^>]*>High Accuracy</);
    assert.match(html,/id="ability-hazard-break" data-skill-name="Hazard Break" data-skill-context="Soldier Subjob"/);
    assert.doesNotMatch(html,/data-skill-name="Grim Reaper"/);
    assert.match(html,/Elemental Res[\s\S]*?Not listed in this design/);
  }else{
    assert.match(html,/data-report-view="report-equipment"/);
  }
  const response=await get('/art/hk-'+portrait+'.png');
  assert.equal(response.headers.get('content-type'),'image/png');
  assert.ok(equipment.includes(href));
  const weaponHtml=await (await get(href)).text();
  assert.ok(weaponHtml.includes(page));
  assert.match(weaponHtml,/Weapon artwork pending/);
  assert.match(weaponHtml,/Character-exclusive effects/);
  assert.doesNotMatch(weaponHtml,/<img\b|Open in Unit Builder/i);
}
const search=await (await get('/search?q=sharpdart&kind=Ability&view=results')).json();
assert.ok(search.items.some(x=>x.href==='/pages/un-hk-p-horn#ability-sharpdart'));
const inherited=await (await get('/search?q=Binding+Javelin+Hornet&kind=Ability&view=results')).json();
assert.ok(inherited.items.some(x=>x.href==='/pages/un-hk-p-horn#ability-binding-javelin'));
const guide=await (await get('/effects-guide/damage-tiers')).text();
const skills=await tableData('abilities');
for(const {tier,modifier,example,id} of proposalDamageTiers){
  assert.equal(abilityDamageModifier(skills[id].data),modifier,example);
  assert.ok(skills[id].description.includes('Dmg ('+tier+')'),example+' matches the letter');
  assert.ok(guide.includes('<td>'+modifier+'%</td>'),tier);
}
assert.match(guide,/CT, healing, and revival use their own values/);
assert.match(guide,/Freezing Blizzard \(185%\)/);
assert.equal(proposalDamageDescription('Dmg (Min) and Dmg (Max)'), 'Dmg (86%, Min) and Dmg (275%, Max)');
for(const [id,tier,modifier] of [
  ['SK_FFT_DELT_S_1','Min',13],
  ['SK_LW_EC_HUN_A_03','Min',76],
  ['SK_LW_BLM_M_1','Min',125],
  ['SK_LW_VRFB_S_4','Max',320],
  ['SK_LW_BLM_M_7','Max',322],
]){
  assert.match(skills[id].description,new RegExp('Dmg \\('+tier+'\\)'));
  assert.equal(abilityDamageModifier(skills[id].data),modifier,id);
}
assert.match(guide,/not hard limits/);
console.log('Three separate workbook proposals, visible abilities, artless weapons, stats, and backlinks verified.');
