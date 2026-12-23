import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
const trio='mode=4&unit=UN_LW_P_STRN_02&p2-unit=UN_FFT_P_GFGR&p3-unit=UN_FF5_P_LENA';
const html=await (await get('/party-formation?'+trio)).text();
assert.match(html,/native-attack-slash\.webp[^>]*>Slash Attack/);
assert.match(html,/native-attack-magic\.webp[^>]*>Magic 2/);
assert.match(html,/materia-set-atk\.png[^>]*>ATK %/);
assert.match(html,/dark_32\.webp[^>]*>Dark Attack/);
assert.doesNotMatch(html,/stat-attack-(slash|pierce|strike|missile|magic)\.svg/);
for(const [icon,name] of [['lapsstrn-01','Winged Knight'],['fft0gfgr','Fell Knight'],['ff05lena','Princess of Tycoon']]){
  const meta=html.split('<p class="formation-unit-meta">').find(line=>line.split('</p>')[0].includes(name));
  assert.ok(meta?.split('</p>')[0].includes('native-job-'+icon+'.webp'),name);
  assert.ok(!meta?.split('</p>')[0].includes('job-group-'),name);
  assert.equal((await get('/art/native-job-'+icon+'.webp')).status,200);
}
assert.match(html,/stat-def-pen\.svg/);
for(const name of ['attack-slash','attack-pierce','attack-strike','attack-missile','attack-magic','mov','jmp']){
 const res=await get('/art/native-'+name+'.webp');
 assert.equal(res.status,200,name);
 assert.equal(res.headers.get('content-type'),'image/webp');
 assert.equal(Buffer.from(await res.arrayBuffer()).subarray(8,12).toString(),'WEBP');
}
assert.match(html,/stat-man-eater\.svg[^>]*>Man Eater vs humans/);
for(const key of ['man-eater','healing-power','range','dmax']){
 const text=await(await get('/art/stat-'+key+'.svg')).text();
 assert.match(text,/<rect\b/);
 assert.match(text,/id="face"/);
 assert.match(text,/fill="#251b0d"/);
}
console.log('Native main-job, attack and movement art; reference-matched gold stat fallbacks; circular piercing retained.');
