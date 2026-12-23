import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';

const owner='owner@example.test';
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const env={DB,WORKSHOP_OWNER_EMAIL:owner};
const get=(path,email=owner)=>worker.fetch(new Request('https://workshop.test'+path,{headers:email?{'oai-authenticated-user-email':email}:{}}),env);
const allowed=await get('/wbel/matches');
assert.equal(allowed.status,200);
assert.match(allowed.headers.get('cache-control'),/private.*no-store/);
assert.match(allowed.headers.get('x-robots-tag'),/noindex/);
const page=await allowed.text();
assert.match(page,/<h1>WBEL Match Reporting/);
assert.match(page,/stored in this browser only/);
assert.match(page,/not shared across organizers, an official results record, or a standings calculator/);
assert.match(page,/href="\/wbel\/matches" aria-current="page"/);
assert.match(await (await get('/wbel/event-desk')).text(),/href="\/wbel\/matches"/);
assert.doesNotMatch(page,/type="file"[^>]+(image|audio|video)|SIM_A|Aster Sample/);
for(const who of [null,'guest@example.test']){
 for(const path of ['/wbel/matches','/wbel/matches?view=results','/WBEL/matches','/wbel-match-ledger.v1.js','/wbel-matches-ui.v1.js']){
   const res=await get(path,who);
   assert.equal(res.status,403,path);assert.match(res.headers.get('cache-control'),/no-store/);
   assert.doesNotMatch(await res.text(),/WBEL Match Reporting|data-match-desk|Match Notes/i);
 }
 for(const path of ['/','/party-formation','/changelog']){
   assert.doesNotMatch(await (await get(path,who)).text(),/href="\/wbel\/matches|src="\/wbel-matches-ui/);
 }
}
const model=await (await get('/wbel-match-ledger.v1.js')).text();
const {emptyMatchLedger,latestMatch,parseMatchBackup,recordMatch,changeMatchStatus,mergeMatchBackups,matchLedgerMaxBytes}=
  await import('data:text/javascript;base64,'+Buffer.from(model).toString('base64'));
const id='99598e79-1123-4f12-963b-a0ab86b3dfbd';
const id2='ad2f662a-771c-41a6-a8bd-1b29123f1234';
const when=n=>'2026-12-12T10:'+String(n).padStart(2,'0')+':00.000Z';
const at=occurred=>({id,at:when(occurred)});
const pending={division:'Demo',round:'Round 1',match:'Match 1',participantA:'Aster Sample',participantB:'Beacon Sample',
  scheduled:'2026-12-12T10:30',zone:'America/Chicago',notes:'Synthetic fixture only.\nNo account identifiers.',scoreA:null,scoreB:null,status:'pending'};
let ledger=recordMatch(emptyMatchLedger(),{...at(0),snapshot:pending});
assert.deepEqual(latestMatch(ledger.matches[0]),pending);
assert.throws(()=>recordMatch(ledger,{...at(1),snapshot:{...pending,scoreA:2}}),/both scores/);
assert.throws(()=>recordMatch(ledger,{...at(1),snapshot:{...pending,scoreA:2,scoreB:0,status:'confirmed'}}),/Invalid edit/);
const reported={...pending,scoreA:2,scoreB:0,status:'reported'};
ledger=recordMatch(ledger,{...at(1),snapshot:reported});
assert.strictEqual(recordMatch(ledger,{...at(1),snapshot:reported}),ledger,'saving an unchanged snapshot does not insert history');
assert.throws(()=>changeMatchStatus(ledger,{...at(2),action:'dispute'}),/reason is required/);
ledger=changeMatchStatus(ledger,{...at(2),action:'dispute',reason:'Scores need review'});
assert.equal(latestMatch(ledger.matches[0]).status,'disputed');
assert.throws(()=>changeMatchStatus(ledger,{...at(3),action:'confirm'}),/not allowed/,'cannot confirm a disputed match');
ledger=recordMatch(ledger,{...at(3),snapshot:{...reported,scoreA:3,status:'disputed'}});
ledger=changeMatchStatus(ledger,{...at(4),action:'review',reason:'Both organizers reviewed the correction'});
assert.equal(latestMatch(ledger.matches[0]).status,'reported','resolution does not confirm');
ledger=changeMatchStatus(ledger,{...at(5),action:'confirm'});
assert.equal(latestMatch(ledger.matches[0]).status,'confirmed');
const confirmed=ledger;
assert.throws(()=>recordMatch(ledger,{...at(6),snapshot:{...reported,scoreA:4}}),/Reopen/);
assert.throws(()=>changeMatchStatus(ledger,{...at(6),action:'reopen'}),/reason is required/);
ledger=changeMatchStatus(ledger,{...at(6),action:'reopen',reason:'Organizer opened a replay review'});
ledger=recordMatch(ledger,{...at(7),snapshot:{...reported,scoreA:4,status:'disputed'}});
assert.equal(latestMatch(ledger.matches[0]).scoreA,4);
assert.equal(ledger.matches[0].history[5].snapshot.status,'confirmed');
assert.equal(ledger.matches[0].history[5].snapshot.scoreA,3,'prior confirmed score snapshot never changed');
assert.deepEqual(parseMatchBackup(JSON.stringify(ledger)),ledger,'versioned backup round trip');
assert.equal(mergeMatchBackups(confirmed,ledger).extended,1);
const older=mergeMatchBackups(ledger,confirmed);assert.deepEqual(older.ledger,ledger,'older backup cannot remove newer history');
assert.equal(older.extended,0);
const conflict=structuredClone(confirmed);conflict.matches[0].history[0].snapshot.notes='Unrelated prior record';
assert.throws(()=>mergeMatchBackups(ledger,parseMatchBackup(JSON.stringify(conflict))),/conflicts/);
const tampered=structuredClone(confirmed);tampered.matches[0].history[5].snapshot.scoreA=8;
assert.throws(()=>parseMatchBackup(JSON.stringify(tampered)),/cannot edit/);
for(const raw of ['broken json','[]',JSON.stringify({...ledger,version:2}),JSON.stringify({...ledger,extra:true}),' '.repeat(matchLedgerMaxBytes+1)]){
 assert.throws(()=>parseMatchBackup(raw),/not valid JSON|Unrecognized|too large/);
}
for(const snapshot of [
  {...pending,scheduled:'2026-02-30T10:30'}, {...pending,zone:'Mars/Olympus'},
  {...pending,zone:'+05:30'}, {...pending,participantB:'aster sample'}, {...reported,scoreB:-1},
  {...reported,scoreB:1.5}, {...pending,notes:'n'.repeat(1001)}, {...pending,attachment:'hack'}
])assert.throws(()=>recordMatch(emptyMatchLedger(),{...at(0),snapshot}));
assert.throws(()=>recordMatch(ledger,{...at(8),id:id2,snapshot:{...pending,division:'DeMo'}}),/identify more than one match/);
assert.equal(mergeMatchBackups(ledger,recordMatch(emptyMatchLedger(),{...at(8),id:id2,snapshot:{...pending,match:'Match 2'}})).added,1);
console.log('WBEL private match reporting: owner scope, local snapshots, exact status transitions, reasoned reopen, conflicting/older/malformed backup protection, and score/schedule limits pass.');
