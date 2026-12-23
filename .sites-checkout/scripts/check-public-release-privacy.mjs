import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const source = await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker,workshopReleaseVersion,workshopReleaseDays} = await import(
  'data:text/javascript;base64,'+Buffer.from(source+'\nexport {workshopReleaseVersion,workshopReleaseDays};').toString('base64'));
const origin = 'https://workshop.test';
const dbForbidden = {prepare(){throw Error('Public release metadata must not read overlay storage.');}};
const req = (path,options,DB=dbForbidden)=>worker.fetch(new Request(origin+path,options),{DB,WORKSHOP_OWNER_EMAIL:'owner@example.test'});
const read = async (path,options,DB)=> {
  const response=await req(path,options,DB);
  assert.equal(response.status,200,path);
  return response.json();
};

const revision=await read('/api/v1/revision');
assert.equal(revision.workshopVersion,workshopReleaseVersion);
assert.equal(revision.workshopRevision,Number(workshopReleaseVersion.replaceAll('.','')));
assert.equal(revision.latestChangeAt,workshopReleaseDays[0][0]);
assert.equal(revision.snapshot.exportDate,'2026-12-06');
const notes = await read('/api/v1/changelog?limit=1');
const [date,groups]=workshopReleaseDays[0];
const [category,entries]=groups[0];
const [version,description]=entries[0];
assert.deepEqual(notes.items,[{id:date+':1:1',slug:version.toLowerCase().replaceAll('.','-'),action:'released',
  recordedAt:date,version,category,description}]);
assert.equal(notes.nextOffset,1);
assert.equal((await read('/api/v1/changelog?offset=1&limit=1')).items.length,1);
assert.equal((await read('/api/v1/changelog?limit=1&q='+encodeURIComponent(version))).items[0].version,version);
const manifest = await read('/api/v1');
assert.ok(!manifest['x-mcp-tools'].includes('workshop_export_overlays'));
assert.ok(manifest['x-owner-mcp-tools'].includes('workshop_export_overlays'));

const privateTimestamp='2050-01-02T00:00:00Z';
const fakeSlug='un-lw-p-hyoh';
const privateOverlay={slug:fakeSlug,title:'Hyoh',kind:'unit',category:'Fire',summary:'Visible summary',
  updated_at:privateTimestamp,details:'Owner-only metadata fixture'};
const overlay = {prepare(){return {bind(){return this;},async first(){return privateOverlay;}};}};
const unit=await read('/api/v1/units/'+fakeSlug,undefined,overlay);
assert.equal(unit.workshop.updatedAt,null);
assert.equal(unit.workshop.summary,'Visible summary');
assert.doesNotMatch(JSON.stringify(unit),/2050-01-02|Owner-only metadata fixture/);
const kit=await read('/api/v1/unit-kit/'+fakeSlug,undefined,overlay);
assert.equal(kit.unit.workshop.updatedAt,null);

const post=body=>({method:'POST',headers:{'content-type':'application/json'},body});
const mcp = (method,params) => post(JSON.stringify({jsonrpc:'2.0',id:1,method,params}));
assert.ok((await read('/mcp',mcp('tools/list'))).result.tools.every(x=>!manifest['x-owner-mcp-tools'].includes(x.name)));
const viaMcp=await read('/mcp',mcp('tools/call',{name:'workshop_read',arguments:{resource:'changelog',limit:1}}));
assert.deepEqual(viaMcp.result.structuredContent,notes);
// Simple benign, valid JSON length fixtures. The UTF-8 byte count must be used.
const oversize=limit=>post(JSON.stringify({note:'é'.repeat(limit/2+1)}));
assert.equal((await req('/api/v1/records',oversize(16000))).status,413);
assert.equal((await req('/api/v1/party-preview',oversize(16000))).status,413);
assert.equal((await req('/mcp',oversize(64000))).status,413);
assert.equal((await req('/mcp',post('{'))).status,400);
assert.equal((await req('/api/v1/records',post('{'))).status,400);

console.log('Public release/record metadata omits private overlay chronology; API and MCP byte limits are enforced.');
