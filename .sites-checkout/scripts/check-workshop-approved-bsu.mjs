import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import vm from 'node:vm';
const path=f=>new URL('../worker/'+f,import.meta.url);
const archive=JSON.parse(gunzipSync(readFileSync(path('api-data/units.json.gz'))));
const manifest=JSON.parse(readFileSync(path('bsu-approved-stats.json')));
const permanentJobData=JSON.parse(readFileSync(path('permanent-job-data.json')));
const project=vm.runInNewContext(readFileSync(path('bsu-approved-stats.js'),'utf8')+'\napplyApprovedBsuStats',{workshopApprovedBsu:manifest});
const basic=vm.runInNewContext(readFileSync(path('permanent-job-baseline.js'),'utf8')+'\npermanentJobBaseline',{workshopApprovedBsu:manifest,permanentJobData});
const clone=structuredClone(archive), updated=project('units',clone);
let checked=0, totalBaselines=0;
for(const [id,u] of Object.entries(archive)){
  const patch=manifest.patches[id];
  if(!patch){assert.deepEqual(updated[id],u);continue;}
  const last=u.statsByTier.at(-1);
  assert.equal(JSON.stringify(updated[id].statsByTier.slice(0,-1)),JSON.stringify(u.statsByTier.slice(0,-1)));
  for(const [key,[before,after]] of Object.entries(patch)){
    assert.equal(last[key],before,id+': '+key+' expected original');
    assert.equal(updated[id].statsByTier.at(-1)[key],after,id+': '+key+' expected approved');
    checked++;
  }
  for(const [key,value] of Object.entries(last))if(!Object.hasOwn(patch,key))assert.equal(updated[id].statsByTier.at(-1)[key],value);
  const old=basic(u), next=basic(updated[id]);
  assert.equal(next.status,old.status);
  if(next.baseline)totalBaselines++;
}
assert.equal(checked,691);assert.equal(Object.keys(manifest.patches).length,159);
const conflict=structuredClone(archive), id='UN_LW_P_STRN_02';
conflict[id].statsByTier.at(-1).atk=199;
assert.throws(()=>project('units',conflict),/Approved BSU source conflict/);
assert.equal(conflict.UN_LW_P_MACR.statsByTier.at(-1).hp,archive.UN_LW_P_MACR.statsByTier.at(-1).hp);
assert.equal(basic(updated[id]).baseline.atk,461);
assert.equal(basic(archive[id]).baseline.atk,377);
assert.equal(updated.UN_PRS5_P_QUEN.statsByTier.at(-1).mag,280);
assert.equal(updated.UN_PRS5_P_QUNT.statsByTier.at(-1).mag,280);
const db={prepare(){return{bind(){return this},async first(){return null},async all(){return{results:[]}}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const read=p=>worker.fetch(new Request('https://workshop.test'+p),{DB:db});
const served=await (await read('/api/v1/units/'+id)).json();
assert.equal(served.statsByTier.at(-1).atk,241);
assert.equal(served.statSource.label,'Approved BSU proposal CSV');
const stats=await (await read('/api/v1/unit-stats/'+id)).json();
assert.equal(stats.raw.atk,241);
assert.equal(stats.source.statOverlay.sha256,manifest.source.sha256);
const formation=await (await read('/party-formation?view=party-stats&mode=4&unit='+id)).json();
assert.deepEqual(formation.invalid,[]);
const chart=formation.html.match(/data-stat-detail-row="atk"[\s\S]{0,2500}/)?.[0];
assert.ok(chart?.includes('461'));
console.log('691 approved edits across 159 units. '+totalBaselines+' matched Basic projections; lower tiers, untouched records and conflict rejection verified.');
