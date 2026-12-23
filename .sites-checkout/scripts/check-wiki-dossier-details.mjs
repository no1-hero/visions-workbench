import assert from 'node:assert/strict';
import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {resolve} from 'node:path';
const [root=process.cwd(),output]=process.argv.slice(2);
const rd=f=>fs.readFileSync(resolve(root,f));
const {default:w}=await import('data:text/javascript;base64,'+rd('dist/server/index.js').toString('base64'));
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
const units=new Map(JSON.parse(rd('worker/roster.json')).filter(x=>x.kind==='unit').map(x=>[x.slug,x.title]));
for(const [slug,x] of Object.entries(JSON.parse(rd('worker/hollow-knight-kits.json'))))units.set(slug,x.name);
const profiles=JSON.parse(gunzipSync(rd('worker/api-data/unit-pages.json.gz')));
for(const [slug,p] of Object.entries(profiles))if(!units.has(slug))units.set(slug,p.title??slug);
const dec=t=>t.replace(/&(?:#39|amp|quot|lt|gt|nbsp|#160);/g,m=>({'&#39;':"'",'&amp;':'&','&quot;':'"','&lt;':'<','&gt;':'>','&nbsp;':' ','&#160;':' '})[m]??m).trim();
const records=new Map(),errors=[], pages=[];
const verifiedExamples=new Map([
 ['un-lw-p-bell',[/AP recovery[\s\S]{0,150}20 AP per KO/,/HP recovery[\s\S]{0,150}20% of Max HP per KO/]],
 ['un-lw-p-gfgr',[/data-archive-normal-attack-facts>Slash damage based on ATK</]],
 ['un-lw-p-hwlt',[/Evades all physical attacks[\s\S]{0,80}1 turn/]],
 ['un-lw-p-thla-01',[/Evades all magic attacks[\s\S]{0,80}1 turn/]],
 ['un-lw-p-vstr',[/Evades all magic attacks · ends after taking damage 3 times/]]
]);
let observedRaw=0;
const cost=(label,detail)=>label==='Archive description unavailable'?'description':'effect';
for(const [slug,title] of units){
 const r=await w.fetch(new Request('https://workshop.test/pages/'+slug),{DB});
 if(!r.ok){errors.push({slug,status:r.status});continue;}
 pages.push(slug);
 const html=await r.text();
 for(const expected of verifiedExamples.get(slug)??[])assert.match(html,expected,slug);
 observedRaw+=[...html.matchAll(/data-effect-kind="unresolved"|data-archive-description-unavailable/g)].length;
 const chunks=[...html.matchAll(/<[^<>]{0,260}\bid="(ability-[^"]+)"[^<>]{0,250}\bdata-skill-name="([^"]+)"[^<>]*>/g)];
 for(let i=0;i<chunks.length;i++){
  const [start,id,n]=chunks[i],tail=html.slice(chunks[i].index+start.length,chunks[i+1]?.index??html.length).split('</main>')[0];
  const add=(label,detail)=>{
   const key=[slug,id,label,detail].join('\0');
   records.set(key,{slug,unit:title,anchor:id,ability:dec(n),label,detail,kind:cost(label,detail)});
  };
  for(const m of tail.matchAll(/data-effect-kind="unresolved"><span>([^<]+)<\/span>\s*<strong>([^<]+)<\/strong>/g))add(dec(m[1]),dec(m[2]));
  if(tail.includes('data-archive-description-unavailable'))add('Archive description unavailable','Description is not shown');
 }
 if(pages.length%75===0)console.log('Audited',pages.length);
}
const rows=[...records.values()].sort((a,b)=>a.label.localeCompare(b.label)||a.unit.localeCompare(b.unit)||a.ability.localeCompare(b.ability));
const groups=Object.entries(rows.reduce((m,x)=>{(m[x.label]??=[]).push(x);return m;},{})).sort((a,b)=>b[1].length-a[1].length);
if(output)fs.writeFileSync(output,JSON.stringify({units:units.size,rendered:pages.length,errors,rows,group:groups.map(([label,g])=>[label,g.length,g.slice(0,4).map(x=>x.unit+' · '+x.ability)])},null,2));
console.log('Eligible',units.size,'rendered',pages.length,'unresolved rows',rows.length,'unavailable routes',errors.length,'groups',groups.length);

assert.equal(errors.length,0);
assert.equal(observedRaw,0,"Unresolved details anywhere in the rendered dossiers");
