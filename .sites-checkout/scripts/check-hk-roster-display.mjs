import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
const page=async path=>{const r=await worker.fetch(new Request('https://test.invalid'+path),{DB});assert.equal(r.status,200);return r.text();};
for(const [url,next,label] of [['/units','/custom-units','Custom units'],['/custom-units?relation=Hollow+Knight','/units','Units']]){
 const html=await page(url);
 const matches=[...html.matchAll(/data-roster-scope-switch href="([^"]+)">([^<]+)</g)];
 assert.equal(matches.length,1);
 const u=new URL(matches[0][1].replaceAll('&amp;','&'),'https://test.invalid');
 assert.equal(u.pathname,next);assert.equal(matches[0][2],label);assert.equal(u.searchParams.has('relation'),false);
}
for(const [slug,group,commands,tags] of [
 ['horn','Princess Protector',['Cross Stitch & Bind','Rune Rage'],[['sharpdart','Light','single'],['silkspear','Light','line']]],
 ['lace','Manic Duelist',['Double Lunge','Moulinet'],[['balestra','Earth','two'],['void-pin','Non-elemental','single'],['moulinet','Dark','single']]],
 ['kngt','The Vessel',['Cyclone Slash','Dream Nail'],[['shade-soul','Dark','line'],['great-slash','Dark','text']]]
]){
 const h=await page('/pages/un-hk-p-'+slug);
 const sub=h.split('<h3>'+group+' · Subjob</h3>')[1]?.split('<div class="attack-report-group">')[0];
 assert.ok(sub,group);
 for(const name of commands)assert.ok(sub.includes(name.replaceAll('&','&amp;')),name+' is in main-job Subjob');
 for(const [id,el,shape] of tags){
  const row=h.split('id="ability-'+id+'"')[1]?.split('</details>')[0];
  assert.ok(row,id);
  assert.ok(row.includes('tag-element" title="'+el+' damage"'),id+' element: '+el);
  assert.match(row,/hk-aim-facts/);
  if(shape!=='text')assert.match(row,/ability-tile-grid/);
  else assert.match(row,/Cone/);
 }
}
console.log('One reciprocal roster link; verified subjob pairs, workbook element exceptions, and authored targeting for all three dossiers.');
