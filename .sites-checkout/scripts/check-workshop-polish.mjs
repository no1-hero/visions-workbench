import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const db={prepare(){return {bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=async path=>{
  const response=await worker.fetch(new Request('https://workshop.test'+path),{DB:db});
  assert.equal(response.status,200,path);
  return response.text();
};
const home=await get('/');
const nav=home.match(/<nav id="workshop-sidebar-links" class="player-nav player-nav-desktop"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
assert.ok(nav,'Desktop navigation is present');
const paths=[...new Set(['/',...Array.from(nav.matchAll(/href="(\/[^"?# ]*)"/g),m=>m[1]),'/pages/un-lw-p-hyoo','/changelog','/suggestions'])];
assert.ok(paths.length>=16,'Cover every Build and Reference destination');
for(const path of paths){
  const html=(await get(path)).replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/gi,'');
  const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
  const anchors=[...new Set([...html.matchAll(/href="#([^"]+)"/g)].map(m=>m[1]))];
  assert.equal([...html.matchAll(/<h1\b/gi)].length,1,path+' has one page heading');
  assert.equal(new Set(ids).size,ids.length,path+' does not duplicate IDs');
  assert.deepEqual(anchors.filter(x=>!ids.includes(x)),[],path+' local controls link to existing sections');
}
const css=await get('/archive.workshop-polish-v1.css');
assert.match(css,/dossier-equipment-info \.unit-fields\s*\{\s*display:grid;grid-template-columns:minmax\(0,1fr\)/);
assert.match(css,/@container map-hud \(min-width:44rem\)/);
assert.match(css,/grid-template-areas:"board" "controls" "order"/);
console.log('Workshop polish: '+paths.length+' pages, accessible heading/anchor structure, and container-safe simulator layout.');
for(const [path,entry] of [
  ['/map-browser','The first move starts before turn one'],
  ['/units','Start with a favorite'],
  ['/party-formation','Build around the unit you want to play'],
  ['/damage-calculator','Change one thing at a time'],
  ['/vision-cards','Find the card that helps your team'],
  ['/matchup-lab','Compare two saved teams and see who can threaten whom'],
  ['/changelog','You should be thinking about high ground']
]) assert.ok((await get(path)).includes(entry),path+' opens with useful Workshop guidance.');
console.log('Workshop voice: key page leads, a maker’s note, and existing navigation verified.');
