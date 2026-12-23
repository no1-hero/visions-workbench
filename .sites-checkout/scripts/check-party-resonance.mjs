import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const source=await readFile(new URL('../dist/server/index.js',import.meta.url));
const {default:worker}=await import('data:text/javascript;base64,'+source.toString('base64'));
const db={
  prepare(){return {bind(){return this;},async first(){return null;}};},
  async batch(statements){return statements.map(()=>({results:[]}));}
};
async function request(path,body,status=200){
  const response=await worker.fetch(new Request(new URL(path,'https://workshop.test'),body===undefined?undefined:
    {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}),{DB:db});
  assert.equal(response.status,status,path);
  return response;
}
const json=async(...args)=>(await request(...args)).json();
const unit='UN_LW_P_STRN_10', esper='UN_LW_S_MDEN';
const report=(esperResonance,status=200)=>json('/api/v1/party-preview',{members:[{unit,esper,esperResonance}]},status);
const fresh=await report();
assert.equal(fresh.members[0].esperResonance,10);
assert.equal((await report(9)).members[0].esperResonance,9);
assert.equal((await report(1)).members[0].esperResonance,1);
for(const rank of [0,11,3.5,'9'])await report(rank,400);
await json('/api/v1/party-preview',{members:[{unit,esperResonance:9}]},400);

const query=new URLSearchParams({unit,esper,'esper-resonance':9,gear3:'AF_ACC_LW_ZIZA_1',card2:'VC_FF01_DMAC',
  'p2-unit':'UN_LW_P_MONT_10','p2-esper':esper});
for(const view of ['/unit-builder','/party-formation']){
  const html=await (await request(view+'?'+query)).text();
  assert.match(html,/<input type="hidden" name="esper-resonance" value="9">/);
  assert.match(html,/<input type="hidden" name="p2-esper-resonance" value="">/);
  assert.doesNotMatch(html,/<select name="(?:p[23]-)?esper-resonance">|class="party-esper-resonance"/);
  assert.doesNotMatch(html,/>Edit loadout</);
  const preview=await json(view+'?view=party-stats&'+query);
  assert.deepEqual(preview.boardSlots.map(slot=>slot.resonance),[9,10,null]);
  assert.match(preview.alternatePath,/esper-resonance=9/);
  assert.doesNotMatch(preview.clearPaths[0],/[?&]esper-resonance=/);
  assert.match(preview.clearPaths[1],/[?&]esper-resonance=9/);
  const card=preview.formationCards[0];
  assert.match(card,/class="formation-unit-action formation-portrait-action"[^>]+data-party-formation-field="unit"[^>]*><img/);
  for(const key of ['gear1','gear2','gear3','esper','card1','card2','support1','support2','reincarnation','truststones','esper-board','sub-rank'])
    assert.ok(card.includes('data-party-formation-field="'+key+'"'),key);
  assert.doesNotMatch(card,/data-party-formation-field="esper-resonance"|Resonance Lv\./);
  assert.match(card,/<div class="formation-card-actions" role="group" aria-label="Unit actions"><button[^>]*data-party-formation-field="esper-affinity"[^>]*>Esper Affinity<\/button>/);
  assert.match(html,/party-affinity-dialog[\s\S]*?Esper Resonance<select data-party-affinity-rank>[\s\S]*?Lv\. 9 · 90%/);
  const empty=await json(view+'?view=party-stats&unit='+unit);
  assert.doesNotMatch(empty.formationCards[0],/data-party-formation-field="esper-affinity"/);
  assert.match(card,/<div class="formation-right">[\s\S]*?<h3>Support abilities<\/h3>[\s\S]*?<\/ul><details class="formation-ability-menu" open><summary class="button client-enamel">Ability report/);
  assert.match(card,/<header class="formation-card-title formation-nameplate">/);
  assert.match(card,/<h3>Equip<\/h3>/);
  assert.match(card,/<dt[^>]*>CRIT<\/dt>[\s\S]*?<dt[^>]*>CEVA<\/dt>/);
  assert.match(card,/<dt[^>]*>DMG CAP<\/dt><dd[^>]*>11,999/);
  for(const key of ['range','crt','crta','dmax'])
    assert.match(card,new RegExp('data-stat-key="'+key+'" data-stat-status="(?:partial|unavailable|verified)"'));
  const clean=await json(view+'?view=party-stats&unit='+unit+'&esper='+esper+'&mode=2');
  for(const key of ['range','crt','crta','dmax']){
    const stat=fresh.permanent.stats.find(row=>row.key===key);
    const rendered=clean.formationCards[0].match(new RegExp('data-stat-key="'+key+'"[^>]*><dt[^>]*>[^<]*<\/dt><dd[^>]*>([^< ]+)'))?.[1];
    assert.equal(rendered,Number.isFinite(stat?.value)?stat.value.toLocaleString('en-US'):'—',key);
  }
  const list=await json(view+'?view=party-picks&slot=esper&page=4');
  assert.equal(list.paginated,false);
  assert.equal(list.page,1);assert.equal(list.pages,1);assert.equal(list.items.length,81);
  assert.equal(new Set(list.items.map(item=>item.value)).size,81);
  const found=await json(view+'?view=party-picks&slot=esper&q=Madeen');
  assert.equal(found.items[0].name,'Madeen');
  assert.ok((await json(view+'?view=party-picks&slot=gear3')).pages>1);
}

const exportParty=q=>json('/unit-builder?view=party-export&'+q);
const build=await exportParty(query);
assert.equal(build.members[0].esper.resonance,9);
assert.equal(build.members[1].esper.resonance,undefined);
assert.equal(build.members[2].esper,null);
const imported=await json('/unit-builder/import',build);
assert.equal(imported.members[0].resonance,9);
assert.deepEqual(await exportParty(new URL(imported.path,'https://workshop.test').searchParams),build);
delete build.members[0].esper.resonance;
assert.equal((await json('/unit-builder/import',build)).members[0].resonance,10);
build.members[0].esper.resonance=11;
await json('/unit-builder/import',build,400);
console.log('Formation: compact reports, direct supports, complete Esper picker, sourced stats, and hidden legacy resonance round-trip verified.');
