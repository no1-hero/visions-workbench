import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const DB={prepare(){return {bind(){return this;},async first(){return null;}};},async batch(rows){return rows.map(()=>({results:[]}));}};
const get=(path,q={},options)=>worker.fetch(new Request('https://workshop.test'+path+'?'+new URLSearchParams(q),options),{DB});
const merged={mode:2,unit:'UN_LW_P_AKST',gear1:'AF_LW_KAT_014_6',gear3:'AF_KAT_LW_AKST_1'};
for(const path of ['/party-formation','/unit-builder']){
  const html=await (await get(path,merged)).text();
  const dialog=html.match(/<dialog class="party-import-dialog"[\s\S]*?<\/dialog>/)[0];
  assert.equal((dialog.match(/data-party-import-browse/g)||[]).length,1);
  assert.match(dialog,/data-party-import-browse[^>]*>Choose JSON file/);
  assert.match(dialog,/data-party-import-paste-toggle[^>]*aria-expanded="false"[^>]*>Paste JSON/);
  assert.doesNotMatch(dialog,/Upload file|data-party-import-mode/);
  assert.match(dialog,/data-party-import-paste-panel hidden/);
  assert.equal((await get(path,{...merged,view:'party-export'})).status,200);
  // Reproduce the old share/draft on a normal page load, including named
  // equipment in a later slot and its per-item options.
  const wrong={...merged,gear1:'Ashes','gear1-tier':1,'gear1-observed':'legacy',
    'p2-unit':'UN_LW_P_VNLA','p2-gear2':'AF_KAT_LW_AKST_1','p2-gear2-type':'legacy'};
  const redir=await get(path,wrong);
  assert.equal(redir.status,302);
  const cleaned=new URL(redir.headers.get('location'));
  assert.equal(cleaned.pathname,path);
  for(const k of ['gear1','gear1-tier','gear1-observed','p2-gear2','p2-gear2-type'])assert.equal(cleaned.searchParams.has(k),false);
  assert.equal(cleaned.searchParams.get('gear3'),merged.gear3,'keep legal Ashes in its TMR slot');
  assert.equal(cleaned.searchParams.get('p2-unit'),wrong['p2-unit']);
  const loaded=await get(path,cleaned.searchParams);
  assert.equal(loaded.status,200,'canonical links reload without looping');
  const refreshed=await (await get(path,{...Object.fromEntries(cleaned.searchParams),view:'party-stats'})).json();
  assert.deepEqual(refreshed.invalid,[]);
  assert.equal(refreshed.canShare,true);
  const base={mode:2,unit:merged.unit};
  const baseline=await (await get(path,{...base,view:'damage-inputs'})).json();
  for(const slot of ['gear1','gear2','gear3']){
    const tm=slot==='gear3'?merged.gear1:merged.gear3;
    const qp={...base,[slot]:tm};
    const report=await (await get(path,{...qp,view:'party-stats'})).json();
    assert.ok(report.invalid.includes(slot));
    assert.equal(report.canShare,false);
    assert.match(report.loadoutConflicts[slot],/slot 3/i);
    const damage=await (await get(path,{...qp,view:'damage-inputs'})).json();
    assert.deepEqual(damage.attacker.stats,baseline.attacker.stats,'wrong-slot gear cannot leak into damage stats');
    assert.equal(damage.attacker.approximateLoadout,true);
    assert.equal((await get(path,{...qp,view:'party-export'})).status,400);
  }
  for(const slot of ['gear1','gear2','gear3']){
    const {items}=await (await get(path,{...merged,view:'party-picks',slot,'for-unit':merged.unit,q:'Ashes',member:1})).json();
    assert.equal(items.some(x=>x.id===merged.gear3),slot==='gear3');
  }
}
const exported=await (await get('/unit-builder',{...merged,view:'party-export'})).json();
const upload=(file)=>get('/unit-builder/import',{}, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(file)});
assert.equal((await upload(exported)).status,200);
exported.members[0].loadout.gear1=merged.gear3;
const bad=await upload(exported);
assert.equal(bad.status,400);
assert.match(await bad.text(),/Ashes is a Trust Master Reward\. Equip it in slot 3/i);
console.log('Party import controls, valid Ashes in slot 3, picker, wrong-slot JSON and zero invalid stat contribution verified on both builder routes.');

const stones=['IT_AW_MT_I_UR_AVO','IT_AW_MT_F_UR_AVO','IT_AW_MT_W_UR_AVO','IT_AW_MT_H_UR_SPD','IT_AW_MT_O_UR_SPD','IT_AW_MT_S_UR_SPD'].join(',');
const perks=['SK_TM_LUCK_UR','SK_TM_AVOID_UR','','','','','SK_TM_ATK_UR','SK_TM_HIT_UR','','','',''].join(',');
const query={...merged,'trust-stones':stones,'trust-perks':perks};
for(const path of ['/party-formation','/unit-builder']){
 const stats=async tmr=>(await get(path,{...query,gear3:tmr,view:'party-stats'})).json();
 const withAshes=await stats(merged.gear3),withoutTmr=await stats(''),alternative=await stats('AF_ACC_LW_KTON_02_1');
 for(const report of [withAshes,withoutTmr,alternative]){
   assert.equal(report.canShare,true);
   const q=new URL(report.sharePath,'https://workshop.test').searchParams;
   assert.equal(q.get('trust-stones'),stones);
   assert.equal(q.get('trust-perks'),perks);
 }
 assert.equal(withAshes.trustSlots[0].count,6);
 assert.equal(alternative.trustSlots[0].count,6);
 assert.equal(withoutTmr.trustSlots[0].count,0,'keep dormant stones but apply none without a TMR');
 const recovered=await get(path,{...query,gear3:merged.gear1});
 assert.equal(recovered.status,302);
 assert.equal(new URL(recovered.headers.get('location')).searchParams.get('trust-stones'),stones);
}
console.log('Six stones and perks survive the TMR swap, temporary removal and legacy repair.');
