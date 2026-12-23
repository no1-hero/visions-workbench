import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const css=await readFile('worker/workshop-unified.css','utf8');
assert.match(css,/roster-icon-filters\{[\s\S]*?flex:0 0 100%/);
assert.match(css,/--workshop-shadow-control:0 1px 2px/);
assert.match(css,/--workshop-shadow-panel:0 2px 5px/);
const roles=Object.fromEntries(Array.from(css.matchAll(/--workshop-([\w-]+):\s*(#[0-9a-f]{6})(?:;|\s)/gi),m=>[m[1],m[2]]));
const lum=hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map((v,i)=>(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)*[.2126,.7152,.0722][i]).reduce((a,b)=>a+b,0);
const contrast=(a,b)=>{const x=lum(roles[a]),y=lum(roles[b]);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
assert.equal(new Set(['bg','frame','panel','raised'].map(role=>roles[role])).size,2,'exactly two structural surfaces');
for(const role of ['frame','panel','raised'])assert.equal(roles[role],'#3e3328','inner surfaces match the search header');
let minText=21,minUI=21;
for(const bg of ['bg','frame','panel','raised']) {
  for(const fg of ['ink','muted','link','link-hover','danger','success']){
    const n=contrast(fg,bg);minText=Math.min(n,minText);assert.ok(n>=4.5,fg+' on '+bg+': '+n);
  }
  for(const fg of ['outline','focus']){
    const n=contrast(fg,bg);minUI=Math.min(n,minUI);assert.ok(n>=3,fg+' on '+bg+': '+n);
  }
}
const worker=(await import('data:text/javascript;base64,'+(await readFile('dist/server/index.js')).toString('base64'))).default;
const DB={prepare(){return{bind(){return this},async first(){return null},async all(){return {results:[]}}}},async batch(a){return a.map(()=>({results:[]}))}};
const env={DB,WORKSHOP_OWNER_EMAIL:'owner@example.test'};
const get=(path,email)=>worker.fetch(new Request('https://workshop.test'+path,{headers:email?{'oai-authenticated-user-email':email}:{}}),env);
const paths=['/','/wbel','/wbel/organizer','/wbel/formation','/wbel/draft','/wbel/units','/units','/party-formation','/map-browser','/damage-calculator','/matchup-lab','/vision-cards','/equipment','/espers','/cosmetics','/materia','/effects-guide','/rework-tracker','/changelog'];
for(const path of paths){
  const res=await get(path,path.startsWith('/wbel/')?'owner@example.test':null);
  assert.equal(res.status,200,path);const html=await res.text();
  assert.match(html,/href="\/workshop-unified\.v5\.css"/,path);
  if(path.startsWith('/wbel'))assert.match(html,/href="\/wbel\.v2\.css"/,path);
  if(path==='/wbel/formation')assert.match(html,/wbel-heading-copy/,path);
}
for(const path of ['/workshop-unified.v1.css','/workshop-unified.v2.css','/wbel.v1.css','/wbel.v2.css']){
 const r=await get(path);
 assert.equal(r.status,200,path);assert.match(r.headers.get('content-type'),/text\/css/,path);
}
console.log('Color checks passed:',paths.length,'routes; min text',minText.toFixed(2)+':1; min control/focus',minUI.toFixed(2)+':1');
