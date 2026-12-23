import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import worker from '../dist/server/index.js';
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const owner='fixture@example.test';
const expected=['Esper Affinity','Stats Details','Reincarnation','Truststones','Esper Board'];
for(const route of ['/party-formation','/unit-builder','/wbel/formation']){
  for(const [mode,loadout] of [['4',true],['1',true],['4',false]]){
    if(route==='/wbel/formation'&&mode==='1')continue;
    const url=new URL(route,'https://workshop.test');
    url.search=new URLSearchParams({view:'party-stats',mode,unit:'UN_LW_P_STRN_10','p2-unit':'UN_LW_P_LSWL',
      ...(loadout?{esper:'UN_LW_S_MDEN',gear3:'AF_ACC_LW_ZIZA_1'}:{})});
    const res=await worker.fetch(new Request(url,{headers:{'oai-authenticated-user-email':owner}}),{DB,WORKSHOP_OWNER_EMAIL:owner});
    assert.equal(res.status,200,route);
    const data=await res.json();
    const html=data.formationCards[0];
    const group=html.match(/class="formation-card-actions" role="group" aria-label="Unit actions">([^]*?)<\/div><\/div>/);
    assert.ok(group,route);
    assert.deepEqual([...group[1].matchAll(/<button[^>]+>([^<]+)<\/button>/g)].map(x=>x[1]),
      loadout?expected:['Stats Details','Reincarnation']);
    assert.doesNotMatch(html,/formation-loadout-actions|formation-stat-actions/);
    for(const [n,card] of data.formationCards.slice(0,2).entries()){
      const header=card.split('</h2>')[1].split('</div></div>')[0];
      assert.match(header,/^<div class="formation-header-actions" role="group"/);
      const move='data-formation-move="'+(n+1)+'"';
      const remove='data-party-remove-slot="'+(n+1)+'" data-party-remove-field="unit"';
      assert.match(header,new RegExp('<button type="button"[^>]*'+move+' aria-haspopup="dialog" aria-label="Move slot" title="Move slot"'));
      assert.match(header,new RegExp('<button type="button"[^>]*'+remove+' aria-label="Remove unit and loadout" title="Remove unit and loadout"'));
      assert.ok(header.indexOf(move)<header.indexOf(remove),'keyboard order matches visual order');
      assert.equal(card.split(move).length,2,'one move trigger per unit');
      assert.equal(card.split(remove).length,2,'one remove-unit trigger per unit');
      assert.match(card,/formation-portrait-panel[^]*?data-party-formation-field="unit"[^]*?aria-label="Change Unit/);
    }
    const empty=data.formationCards[2];
    assert.doesNotMatch(empty,/data-formation-move=|data-party-remove-slot=|formation-header-actions/);
    assert.match(empty,/data-open-unit-builds="3".*?>Empty slot<\/button>/);
    assert.match(empty,/data-party-formation-field="unit" aria-haspopup="dialog" aria-label="Choose Unit 3"/);
  }
}
const site=await readFile(new URL('../worker/style.css',import.meta.url),'utf8');
const formation=await readFile(new URL('../worker/formation-redesign.css',import.meta.url),'utf8');
const controller=await readFile(new URL('../worker/import-buffs.js',import.meta.url),'utf8');
const picker=await readFile(new URL('../worker/party-member-ux.js',import.meta.url),'utf8');
assert.match(site,/\.formation-card-actions\{[^}]*flex-wrap:wrap/);
// Rendered geometry and keyboard behavior are checked by check-formation-header-browser.cjs.
assert.match(formation,/\.formation-header-actions \.button\{[^}]*min-inline-size:2\.75rem;min-block-size:2\.75rem/);
assert.match(formation,/\.formation-header-actions \.button:focus-visible\{outline/);
assert.ok(controller.includes("focus?.matches('[data-formation-move]')?'[data-formation-move]'"));
assert.ok(controller.includes("trigger=event.target.closest('[data-formation-move]')"));
assert.ok(picker.includes("button.closest('.formation-card')?.querySelector('[data-party-formation-field=\"unit\"]')"));
console.log('Two native header buttons, one occurrence each, in normal and WBEL populated slots; empty slots unchanged; movable markup and focus contracts retained.');
