import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';

const archive=process.env.WORKSHOP_TEST_BUNDLE||new URL('../dist/server/index.js',import.meta.url);
const bundle=await readFile(archive,'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(bundle).toString('base64'));
const db={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const origin='https://visions-workshop.compassionatebush5.chatgpt.site';
const request=(path,opts)=>worker.fetch(new Request(new URL(path,origin),opts),{DB:db});
const fixture=await readFile(new URL('./fixtures/greatsword-quest-party.json',import.meta.url),'utf8');
const imported=await request('/unit-builder/import',{method:'POST',body:fixture});
assert.equal(imported.status,200);
const initial=await imported.json();
assert.equal(initial.mode,'Quest');
assert.equal(initial.members.length,5);
assert.equal(initial.members.reduce((n,m)=>n+m.stoneCount,0),30);
const full=new URL(initial.path,origin);
full.searchParams.set('statue-lion','10');
const rawQuery=full.search;
for(const path of ['/unit-builder','/party-formation']){
  const statsUrl=new URL(path+rawQuery,origin);
  statsUrl.searchParams.set('view','party-stats');
  statsUrl.searchParams.set('unrelated-tag','discard-me');
  const old=await request(statsUrl);
  assert.equal(old.status,200);
  const {copyPath,sharePath,clearPaths,canShare}=await old.json();
  for(const path of [copyPath,sharePath,...clearPaths])assert.doesNotMatch(path,/unrelated-tag|discard-me/);
  assert(canShare);
  const copied=new URL(copyPath,origin);
  assert.match(copyPath,/\?party=1\.[A-Za-z0-9_-]+$/);
  assert(copied.href.length<2000,'Discord limit includes public hostname: '+copied.href.length);
  assert(new URL(sharePath,origin).href.length>2000);
  const redirected=await request(copied);
  assert.equal(redirected.status,302);
  assert.equal(redirected.headers.get('location'),new URL(sharePath,origin).href);
  assert.equal(redirected.headers.get('cache-control'),'no-store');
  assert.equal(new URL(redirected.headers.get('location')).searchParams.get('statue-lion'),'10');
  const visible=await request(sharePath);
  assert.equal(visible.status,200);
  const markup=await visible.text();
  assert.match(markup,new RegExp('data-party-copy data-share-path="'+copyPath.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'"'));
  if(path==='/unit-builder'){
    assert.match(markup,/<h2 id="formation-overview-title">Party Formation<\/h2>[\s\S]*?<div class="formation-tools-actions">[\s\S]*?<button[^>]+data-formation-command="copy"[^>]*>Copy party link<\/button><form method="dialog"><button[^>]*>Close<\/button>/);
    assert.equal([...markup.matchAll(/data-formation-command="copy"/g)].length,1,'only one copy action inside the Formation popup');
  }else{
    assert.match(markup,/aria-labelledby="formation-footer-share"><h3 id="formation-footer-share">Share &amp; export<\/h3><div class="formation-commands"><button[^>]*data-formation-command="copy"[^>]*>Copy share link<\/button>/);
    assert.equal([...markup.matchAll(/data-formation-command="copy"/g)].length,1,'one visible copy action in the Share & export group');
  }
  const portable=async address=>{
    const url=new URL(address,origin);
    url.searchParams.set('view','party-export');
    const result=await request(url);
    assert.equal(result.status,200);
    return result.json();
  };
  const restored=await portable(redirected.headers.get('location'));
  const expected=await portable(path+rawQuery);
  assert.deepEqual(restored,expected,'no gear, Espers, Truststones or party options lost');
  console.log(path+': full '+new URL(sharePath,origin).href.length+', copied '+copied.href.length+' characters, 5 units and 30 stones round-trip.');
}
const small=await (await request('/unit-builder?unit=UN_LW_P_ELSR&view=party-stats')).json();
assert.equal(small.copyPath,small.sharePath,'short existing share links stay readable');
const pack=query=>'1.'+gzipSync(query).toString('base64url');
for(const key of ['1.bad','2.ABCD','1.abc%2Bdef','1.'+'z'.repeat(16001),pack('unit='+'X'.repeat(16001)),
  pack('party=1.loop'),pack('unit=UN_LW_P_ELSR&view=party-export')]){
  const invalid=await request('/unit-builder?party='+key);
  assert.equal(invalid.status,400);
  assert.equal(invalid.headers.get('location'),null);
}
const foreign=await request('/unit-builder?party='+pack('https://other.example/'));
assert.equal(foreign.status,400);
assert.equal(foreign.headers.get('location'),null);
const prior=await request('/unit-builder?party='+pack('unit=UN_LW_P_ELSR&unrelated-tag=discard-me'));
assert.equal(prior.status,302);
assert.equal(new URL(prior.headers.get('location')).searchParams.toString(),'unit=UN_LW_P_ELSR');
assert.equal((await request('/unit-builder?party='+pack('unit=UN_LW_P_ELSR')+'&view=ignored')).status,400);
