const {chromium}=require('playwright'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),hash=require('node:crypto');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
 const p=await b.newPage({viewport:{width:1440,height:900}});
 const res=await p.goto(root+'?unit=UN_FF7_P_AERT'),revision=res.headers()['x-workshop-local-revision'];
 await p.waitForFunction(()=>typeof unit!=='undefined'&&unit?.id);
 const served=await p.request.get(root+'/app.js');a.equal(served.headers()['x-workshop-local-revision'],revision);
 const js=await served.text(),marker='const $=selector=>',source=fs.readFileSync(path.join(__dirname,'wotv-tactician-workbench-client.js'),'utf8').replace(/\r\n/g,'\n');
 a.ok(js.includes(marker)&&js.slice(js.indexOf(marker))===source.slice(source.indexOf(marker)));
 const report=await p.evaluate(()=>{
 const counts={},choices={},unresolved={},profile={},evidence={};
 for(const r of Object.values(data.records)){
 counts[r.table]=(counts[r.table]||0)+1;
 if(r.table==='Buff')for(const n of effectLanes(r)){
 const key=r.raw['type'+n]+'/'+r.raw['calc'+n],label=effectLaneDisplay(r.raw,n)||effectLaneName(r,n)||'';
 (profile[key]??=[]).push([r.id,n,label]);
 }
 for(const f of r.fields.filter(f=>f.kind==='choice')){
 for(const v of f.choices){
 const title=r.table==='Skill'?abilityChoiceText(r,f,v):'Recorded option '+(f.choices.indexOf(v)+1);
 const token=[r.table,f.path.join('.'),v,title].join('|');
 (choices[token]??=[]).push(r.id);
 if(/code |pattern \d|option \d|mode \d|unverified|unresolved|not verified|type \d/i.test(title))(unresolved[token]??=[]).push(r.id);
 }
 }
 }
 const fieldList=['target','selfsel','range_s','range_l','range_h','eff_s','eff_l','eff_h','range_m','range_mh','eff_type','eff_dst','atk_type','atk_base','atk_formula'];
 for(const t of data.targetingTemplates)for(const w of t.witnesses){
 const [id,name,type,timing,target,selfsel,slot,eff_type]=w;
 const row={...t.geometry,target,selfsel,type,timing,slot,eff_type};
 (evidence[t.id]??={geometry:t.geometry,owners:[]}).owners.push([id,name,type,timing,target,selfsel,slot,eff_type]);
 }
 return {revision:data.revision,launcher:data.launcherVersion,counts,choices,unresolved,profile,evidence,fieldList,files:Object.fromEntries(['Skill','Buff'].map(k=>[k,data.files['offline/extracted/masterparam/'+k+'.json'].sha256]))};
 });
 const sha=b=>hash.createHash('sha256').update(b).digest('hex');
 report.build=revision;report.client=sha(js);
 const master=path.resolve(__dirname,'../../../../../Tactician Launcher/offline/extracted/masterparam');
 const tables={};
 for(const k of ['Skill','Buff']){
 const raw=fs.readFileSync(path.join(master,k+'.json'));a.equal(sha(raw),report.files[k]);
 tables[k]=JSON.parse(raw.toString().replace(/^\uFEFF/,'')).items;
 }
 const ids=new Set(Object.values(report.evidence).flatMap(t=>t.owners.map(x=>x[0])));
 a.equal(ids.size,tables.Skill.length);report.native={};
 for(const row of tables.Skill){
 a.ok(ids.has(row.iname));
 for(const f of report.fieldList){
 const key=f+'|'+(row[f]??'absent');(report.native[key]??=[]).push(row.iname);
 }
 }
 report.fallbacks=js.split('\n').flatMap((line,i)=>/Native code |Recorded option |meaning unverified|unresolved|not verified|['"]Type ['"]|untranslated/i.test(line)?[[i+1,line.trim().slice(0,185)]]:[]);
 const summary={build:revision,client:report.client,skills:ids.size,buffs:tables.Buff.length,geometries:Object.keys(report.evidence).length,choiceGroups:Object.keys(report.choices).length,unresolved:Object.keys(report.unresolved).length,unresolvedValues:Object.keys(report.unresolved).map(k=>k.split('|').slice(1,3).join(':')),profiles:Object.keys(report.profile).length,fallbackSites:report.fallbacks.length};
 console.log(JSON.stringify(summary));
 if(process.argv.includes('--write'))fs.writeFileSync(path.join(__dirname,'../docs/workbench-english-inventory.json.gz'),require('node:zlib').gzipSync(JSON.stringify(report)));
}finally{await b.close()}})();
