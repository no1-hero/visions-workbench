import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import vm from 'node:vm';
const workerPath=file=>new URL('../worker/'+file,import.meta.url);
const data=JSON.parse(readFileSync(workerPath('permanent-job-data.json'),'utf8'));
const units=JSON.parse(gunzipSync(readFileSync(process.argv[2]||workerPath('api-data/units.json.gz'))));
const fn=vm.runInNewContext(readFileSync(workerPath('permanent-job-baseline.js'),'utf8')+'\npermanentJobBaseline',{permanentJobData:data});
assert.match(data.source.archiveSha256,/^[a-f0-9]{64}$/);
assert.equal(Object.keys(data.records).length,Object.keys(units).length);
const sterne=units.UN_LW_P_STRN_10, baseline=fn(sterne);
assert.equal(baseline.status,'historical-max-job');
assert.equal(baseline.baseline.hp,4579);
assert.equal(baseline.baseline.mag,463);
assert.equal(baseline.baseline.spd,59);
assert.equal(baseline.baseline.def,sterne.statsByTier.at(-1).def);
assert.equal(baseline.jobs[0].job,'JB_LW_STRN_10_2_M');
assert.equal(baseline.jobs[1].rankJob,'JB_LW_MDA_FIRE');
assert.equal(baseline.jobs[2].rankJob,'JB_LW_DMC_FIRE');
assert.equal(baseline.jobs[1].weight,50);
// Some retail records use EX placeholders (one row), too.
const mont=fn(units.UN_LW_P_STRN);
assert.equal(mont.status,'historical-max-job');
assert.ok(mont.jobs[0].job!==mont.jobs[0].rankJob);
assert.equal(fn(sterne,sterne.statsByTier[0]).baseline,null);
assert.equal(fn(sterne,{...sterne.statsByTier.at(-1),mag:9999}).baseline,null);
assert.equal(fn({...sterne,jobs:sterne.jobs.slice(0,2)}).baseline,null);
assert.equal(fn(units.UN_FF9_P_ZDAN_01).baseline,null);
assert.equal(fn({id:'UN_MISSING'}).baseline,null);
const missing=structuredClone(data);
missing.records.UN_LW_P_STRN_10.jobs[2].rankJob=null;
assert.equal(fn(sterne,undefined,missing).status,'partial');
const fractions=structuredClone(data);
fractions.records.UN_LW_P_STRN_10.jobs.forEach(job=>job.values.hp=5); // 0.864 + 0.432 + 0.432 -> +1, not zero.
assert.equal(fn(sterne,undefined,fractions).delta.hp,1);
let count=0, exclusions=[];
for(const unit of Object.values(units)){
  if(!data.records[unit.id])continue;
  const result=fn(unit);
  if(result.status==='historical-max-job')count++;
  else exclusions.push([unit.id,result.reason]);
}
assert.ok(count>=360,JSON.stringify(exclusions));
console.log('Verified '+count+' historical job baselines, including EX and sub-job origin fallback; exclusions:', JSON.stringify(exclusions));
