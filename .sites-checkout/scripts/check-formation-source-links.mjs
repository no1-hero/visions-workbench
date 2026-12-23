import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../dist/server/index.js',import.meta.url));
const {default:worker}=await import('data:text/javascript;base64,'+source.toString('base64'));
const DB={
  prepare(){return {bind(){return this;},async first(){return null;},async all(){return {results:[]};}};},
  async batch(rows){return rows.map(()=>({results:[]}));}
};
const base='https://workshop.test';
const get=path=>worker.fetch(new Request(new URL(path,base)),{DB});
const draft='/party-formation?mode=2&unit=UN_LW_P_AKST&gear1=AF_LW_CLT_005_6&gear3=AF_KAT_LW_AKST_1&esper=UN_LW_S_ODIN_01&card1=VC_LW_AKST';
const res=await get(draft);
assert.equal(res.status,200);
const html=await res.text();
const data=[...html.matchAll(/data-formation-equipped-stats="([^"]+)"/g)]
  .map(([,payload])=>JSON.parse(payload.replace(/&quot;/g,'"').replace(/&amp;/g,'&').replace(/&#39;/g,"'")));
const destinations=new Map(data.filter(item=>item.reference).map(({name,reference})=>[reference.href,{name,label:reference.label}]));
assert.deepEqual([...destinations.keys()].sort(),[
  '/equipment/AF_KAT_LW_AKST_1','/equipment/AF_LW_CLT_005_6',
  '/espers/UN_LW_S_ODIN_01','/pages/un-lw-p-akst','/vision-cards/VC_LW_AKST'
]);
for(const [path,{name,label}] of destinations){
  assert.match(label,/dossier|reference/);
  const target=await get(path);
  assert.equal(target.status,200,path);
  const doc=await target.text();
  const title=doc.match(/<title>(.*?)<\/title>/)?.[1]?.replace(/&#39;/g,"'").replace(/&amp;/g,'&');
  assert.ok(title?.includes(name),JSON.stringify({path,title,name}));
  assert.equal(new URL(path,base).search,'','No draft or search parameters go to the source');
}
const empty=await (await get('/party-formation')).text();
assert.doesNotMatch(empty,/data-formation-equipped-stats="/);
const client=await (await get('/import-buffs.js')).text();
assert.match(client,/link\.href=reference\.href;\s+link\.target='_blank';link\.rel='noopener';/);
assert.match(client,/opens in a new tab/);
assert.match(client,/if\(item\.targetingLink\?\.startsWith\('\/equipment\/'\)\)/);
console.log('Formation picker opens each exact source without navigating away or carrying draft state.');
