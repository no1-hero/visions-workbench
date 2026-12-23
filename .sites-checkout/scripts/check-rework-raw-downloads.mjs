import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import worker from '../dist/server/index.js';

const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const route=(system,query='')=>worker.fetch(new Request('https://workshop.test/rework-tracker?system='+system+query),{DB});
for(const [system,mime,filename] of [
  ['bsu-all','text/csv','wotv-bsu-raw-proposal.csv'],
  ['balance-proposals','application/json','wotv-kit-weapon-raw-proposal.json']
]){
  const markup=await(await route(system)).text();
  assert.match(markup,new RegExp('system='+system+'&amp;download='+(system==='bsu-all'?'raw':'markdown')+'" download'));
  const file=await route(system,'&download=raw');
  assert.equal(file.status,200);
  assert.match(file.headers.get('content-type'),new RegExp(mime));
  assert.equal(file.headers.get('content-disposition'),'attachment; filename="'+filename+'"');
  assert.equal(file.headers.get('x-content-type-options'),'nosniff');
}
const rawPacket=JSON.parse(await readFile('worker/rework-bsu-proposal.json','utf8'));
const fields=['hp','mp','ap','atk','mag','dex','spd','luk'];
const csv=await(await route('bsu-all','&download=raw&cohort=collaboration&q=aileen')).text();
assert.equal(csv,await(await route('bsu-all','&download=raw')).text(),'filters cannot shrink the full export');
const [columns,...rows]=csv.trim().split(/\r?\n/).map(line=>line.split(','));
assert.deepEqual(columns,['unit_id','cohort','field','raw_before','raw_after']);
assert.equal(rows.length,691);
const keys=new Map(rows.map(([id,cohort,field,before,after])=>[id+'|'+field,[cohort,+before,+after]]));
assert.equal(keys.size,rows.length);
function check(id,cohort,i,before,after){
  if(before!==after)assert.deepEqual(keys.get(id+'|'+fields[i]),[cohort,before,after],id+' '+fields[i]);
}
for(const [cohort,data] of [['original',rawPacket.units],['collaboration',rawPacket.collabs]]){
  for(const [id,,,,stats] of data)stats.forEach(([b,a],i)=>check(id,cohort,i,b,a));
}
for(const pair of rawPacket.variants)pair.testBefore.forEach((b,i)=>check(pair.testId,'test',i,b,pair.testTarget[i]));
assert.equal(rows.filter(row=>row[1]==='test').length,4);
assert.deepEqual(keys.get('UN_LW_P_WHIS|hp'),['original',915,2123]);
assert.deepEqual(keys.get('UN_PRS5_P_QUNT|hp'),['test',2458,1528]);

const undo=await route('bsu-all','&download=rollback');
assert.equal(undo.status,200);
assert.match(undo.headers.get('content-type'),/text\/csv/);
assert.equal(undo.headers.get('content-disposition'),'attachment; filename="wotv-bsu-rollback.csv"');
assert.match(await(await route('bsu-all')).text(),/download=rollback" download/);
const [undoColumns,...undoRows]=(await undo.text()).trim().split(/\r?\n/).map(line=>line.split(','));
assert.deepEqual(undoColumns,columns);
assert.deepEqual(undoRows,rows.map(([id,cohort,field,before,after])=>[id,cohort,field,after,before]));

const data=await(await route('balance-proposals','&download=raw')).json();
assert.equal(data.kind,'developer_handoff_not_direct_import');
assert.equal(data.units.length,9);
assert.equal(data.changeCount,32);
const all=data.units.flatMap(row=>row.changes).concat(data.visionCardAbility.changes);
assert.equal(all.length,32);
assert.equal(new Set(all.map(row=>row.changeId)).size,32);
const highwind=all.find(row=>row.mechanic==='Highwind');
assert.equal(highwind.archiveBaseline.maxPowerPct,240);
assert.equal(highwind.proposed.maxPowerPct,200);
assert.equal(highwind.proposed.pierceResDownAtMax,-38);
assert.equal(highwind.proposed.application,'after_damage');
const rapier=all.find(row=>row.mechanic==='Rapier +6');
assert.equal(rapier.status,'developer_mapping_required');
assert.equal(rapier.proposed.areaPen,20);
assert.equal(rapier.proposed.newRecordId,null);
assert.equal(data.visionCardAbility.changes[0].proposed.powerMaxPct,121);
assert.doesNotMatch(JSON.stringify(data),/\/workspace\/|libfile_|private Word packet/);
console.log('Both public proposal downloads: 691 exact Raw keys, four TEST deltas, and 32 source-anchored kit/weapon records with explicit mapping boundaries.');
