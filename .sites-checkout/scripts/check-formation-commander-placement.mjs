import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
const query='?mode=4&unit=UN_LW_P_STRN_02&p2-unit=UN_FFT_P_GFGR&p3-unit=UN_FF5_P_LENA';
for(const route of ['/party-formation','/unit-builder']){
  const res=await get(route+query);
  assert.equal(res.status,200);
  const html=await res.text();
  const header=html.match(/<header class="formation-tools">[\s\S]*?<\/header>/)?.[0]||'';
  const row=header.split('<div class="formation-mode-row">')[1]?.split('<div class="formation-template-tools">')[0]||'';
  assert.match(row,/data-open-commander[\s\S]*<label class="formation-mode-control"/);
  assert.match(row,/data-formation-mode/);
  assert.doesNotMatch(html,/formation-commander-footer/);
  assert.equal((header.match(/data-open-commander/g)||[]).length,1);
  assert.equal((html.match(/<select name="commander" hidden/g)||[]).length,1);
}
console.log('Commander is immediately left of Mode within the same control group, with one canonical selection field.');
