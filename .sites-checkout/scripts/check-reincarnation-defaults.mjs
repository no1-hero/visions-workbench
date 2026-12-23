import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';

const source = await readFile(new URL('../dist/server/index.js',import.meta.url));
const {default:worker}=await import('data:text/javascript;base64,'+source.toString('base64'));
const db={
  prepare(){return {bind(){return this;},async first(){return null;}};},
  async batch(statements){return statements.map(()=>({results:[]}));}
};
const request=async(path,body,status=200)=>{
  const options=body===undefined?undefined:{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)};
  const response=await worker.fetch(new Request(new URL(path,'https://workshop.test'),options),{DB:db});
  assert.equal(response.status,status,path);
  return response;
};
const json=async(...args)=>(await request(...args)).json();
const units=JSON.parse(gunzipSync(await readFile(new URL('../worker/api-data/units.json.gz',import.meta.url))));
const unit='UN_LW_P_STRN_10', noTrack='UN_FF9_P_ZDAN_01';
const report=(reincarnation, id=unit, status=200)=>json('/api/v1/party-preview',{members:[{unit:id,reincarnation}]},status);
const projected=await report(), max=await report('max'), off=await report('off');
const rows=r=>r.permanent.stats;
const stat=(r,key)=>rows(r).find(row=>row.key===key)?.value||0;
assert.deepEqual(rows(projected),rows(max));
const caps=units[unit].dreamEnhancements.statsByTier.at(-1);
for(const [key,cap] of Object.entries(caps))assert.equal(stat(projected,key)-stat(off,key),cap,key);
assert.equal(stat(projected,'spd'),stat(off,'spd'));
const exact=await report('avd:3,hp:1234');
assert.equal(stat(exact,'hp')-stat(off,'hp'),1234);
assert.equal(stat(exact,'avd')-stat(off,'avd'),3);
assert.equal(stat(exact,'atk'),stat(off,'atk'));
await report('avd:12',unit,400);
assert.deepEqual(rows(await report(undefined,noTrack)),rows(await report('off',noTrack)));
await report('max',noTrack,400);

const query='unit='+unit+'&p2-unit=UN_LW_P_MONT_10&p2-reincarnation=off&p3-unit=UN_PRS5_P_JOKR&p3-reincarnation=hp:100';
for(const route of ['/unit-builder','/party-formation']){
  const html=await (await request(route+'?'+query)).text();
  assert.match(html,/name="reincarnation" value="max"/);
  assert.match(html,/name="p2-reincarnation" value="off"/);
  assert.match(html,/name="p3-reincarnation" value="hp:100"/);
  const preview=await json(route+'?view=party-stats&'+query);
  assert.match(preview.reincarnationSlots[0].controls,/<summary>Reincarnation <small>Max/);
  assert.match(preview.reincarnationSlots[1].controls,/<summary>Reincarnation <small>Not applied/);
  assert.match(preview.reincarnationSlots[2].controls,/<summary>Reincarnation <small>Custom/);
}
const makePortable=search=>json('/unit-builder?view=party-export&'+search);
const restoreParty=async build=>new URL((await json('/unit-builder/import',build)).path,'https://workshop.test').searchParams;
const build=await makePortable(query);
assert.deepEqual(build.members.map(member=>member.reincarnation),['max','off','hp:100']);
assert.deepEqual(await makePortable(await restoreParty(build)),build);
delete build.members[0].reincarnation; // v1 from before the new default
build.members[1].reincarnation='';
const restored=await restoreParty(build);
assert.equal(restored.get('reincarnation'),'off');
assert.equal(restored.get('p2-reincarnation'),'off');
assert.equal(restored.get('p3-reincarnation'),'hp:100');
console.log('Reincarnation: every recorded cap defaults to max; custom, off, legacy imports, and both Builder surfaces verified.');

for(const route of ['/unit-builder','/party-formation']){
  const picker=async(id,name)=>(await json(route+'?'+new URLSearchParams({view:'party-picks',slot:'unit',member:'1',q:name}))).items.find(item=>item.id===id);
  assert.equal((await picker(unit,'Sterne')).defaultReincarnation,'max');
  assert.equal((await picker(noTrack,'Zidane')).defaultReincarnation,'');
  const preview=await json(route+'?view=party-stats&'+query);
  const share=new URL(preview.sharePath,'https://workshop.test').searchParams;
  assert.deepEqual(['reincarnation','p2-reincarnation','p3-reincarnation'].map(key=>share.get(key)),['max','off','hp:100']);
}
