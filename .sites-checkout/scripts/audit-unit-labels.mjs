import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
const load=n=>JSON.parse(gunzipSync(readFileSync('worker/api-data/'+n+'.json.gz')));
const units=load('units'),skills=load('abilities'),effects=load('effects');
const DB={prepare(){return{bind(){return this},async first(){return null},async all(){return {results:[]}}}},async batch(a){return a.map(()=>({results:[]}))}};
let source=readFileSync('dist/server/index.js','utf8');
const details=new Map();
globalThis.mark=(ability,id,row,reason)=>{const key=ability.id; if(!details.has(key))details.set(key,[]);details.get(key).push([id,row?.type,row?.calc,row?.value,reason])};
const start=source.indexOf('function archiveAbilityValues('),end=source.indexOf('function archiveAbilityEffectsBlock(');
const trace=source.slice(start,end).replace(/gap\(where([^;]*)\);/g,(_,args)=>'(globalThis.mark(ability,id,row,'+JSON.stringify(args||'missing label')+'),gap(where'+args+'));');
source=source.slice(0,start)+trace+source.slice(end).replace("return '<section class=\"ability-archive-effects\"","return '<section data-trace-id=\"'+report.abilityId+'\" class=\"ability-archive-effects\"");
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const rows=[],counts={},typeCounts={},fail=[];
for(const [id,u] of Object.entries(units)){
 const url='/pages/'+id.toLowerCase().replaceAll('_','-');
 const res=await worker.fetch(new Request('https://workshop.test'+url),{DB});
 if(!res.ok){fail.push(id);continue}
 const html=await res.text();
 for(const [,key,block] of html.matchAll(/<section data-trace-id="([^"]+)"([\s\S]*?)<\/section>/g)){
  for(const [,label,value] of block.matchAll(/data-effect-kind="unresolved"><span>(.*?)<\/span> <strong>(.*?)<\/strong>/g)){
   rows.push([u.name,skills[key]?.name||key,label,value,key,url]);
   counts[label]=(counts[label]||0)+1;
  }
 }
}
const ids=new Set(rows.map(x=>x[4]));
for(const [k,v] of details)if(ids.has(k))for(const [buff,t,c,value,reason] of new Map(v.map(x=>[JSON.stringify(x),x])).values()){
 const tag=t+'/'+c;
 (typeCounts[tag]??=[]).push([k,buff,value,reason]);
}
console.log('page audit',rows.length,ids.size,new Set(rows.map(r=>r[0])).size,fail,Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,20));
console.log(Object.entries(typeCounts).sort((a,b)=>b[1].length-a[1].length).map(([t,v])=>t+':'+v.length).join(' '));
writeFileSync('dist/label-audit.json',JSON.stringify({rows,typeCounts}));

