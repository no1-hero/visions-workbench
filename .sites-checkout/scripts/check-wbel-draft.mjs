import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const asModule=txt=>'data:text/javascript;base64,'+Buffer.from(txt).toString('base64');
const {default:worker}=await import(asModule(await readFile('dist/server/index.js','utf8')));
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
async function get(path){const res=await worker.fetch(new Request('https://workshop.test'+path,{headers:{'oai-authenticated-user-email':'owner@example.test'}}),{DB,WORKSHOP_OWNER_EMAIL:'owner@example.test'});assert.equal(res.status,200,path);return res.text();}
const html=await get('/wbel/draft');
assert.match(html,/WBEL Draft Room/);
assert.match(html,/Picks are saved only in this browser/i);
const raw=html.match(/data-draft-roster>(.*?)<\/script>/s)[1],roster=JSON.parse(raw);
assert.ok(roster.UN_FF6_P_CLES?.name==='Celes');
const rules=asModule(await get('/wbel-rules.v1.js'));
const {newDraft,nextPick,addPick,pickProblem,restoreDraft,firstQueued,seatCore}=await import(asModule((await get('/wbel-draft.v1.js')).replace('./wbel-rules.v1.js',rules)));
assert.equal(nextPick(newDraft(40)).seat,1);
assert.throws(()=>newDraft(9));
const pool=Object.keys(roster).filter(id=>roster[id].eligible===true&&roster[id].element<7);
const pick=pool[0], banned=Object.keys(roster).find(id=>roster[id].eligible===false);
let board=newDraft(8,'snake');
assert.match(pickProblem(board,roster,banned),/Banned/);
assert.equal(firstQueued(board,roster,[banned,pick]),pick);
pool.slice(0,8).forEach(id=>board=addPick(board,roster,id));
assert.deepEqual(nextPick(board),{number:9,round:2,seat:8});
assert.equal(seatCore(board,1).length,1);
assert.match(pickProblem(board,roster,pick),/Already drafted/);
assert.deepEqual(restoreDraft(JSON.parse(JSON.stringify(board)),roster),board);
const tampered=structuredClone(board);tampered.picks[1].seat=1;
assert.throws(()=>restoreDraft(tampered,roster),/Pick order/);
await get('/wbel-draft-ui.v1.js');
await get('/wbel-draft-ui.v2.js');
for(const [route,title] of [['/units','Element spread'],['/vision-cards','Rarity spread'],['/equipment','Equipment type spread']]){
  assert.ok((await get(route)).includes(title),route);
  if(route==='/units'){assert.match(JSON.parse(await get(route+'?view=results')).visual,/Element spread/);}
  else assert.ok(JSON.parse(await get(route+'?view=results')).html.includes(title),route+' filter response');
}
const chart=html=>html.match(/<details class="workshop-data-viz"[\s\S]*?<\/details>/)?.[0];
const first=chart(JSON.parse(await get('/vision-cards?view=results')).html);
const second=chart(JSON.parse(await get('/vision-cards?page=2&view=results')).html);
assert.ok(first);
assert.equal(first,second,'The full filtered chart stays consistent across result pages');
console.log('Draft route, canonical roster, blocked and queued picks, snake order, backup replay, and filtered catalogue visuals pass.');
