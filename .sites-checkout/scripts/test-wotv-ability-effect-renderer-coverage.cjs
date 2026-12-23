const a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
(async()=>{
 const h=await fetch(root+'/data'),d=await h.json(),jobs=new Map();
 for(const u of d.units)for(const key of u.records)if(key.startsWith('Skill:')&&!jobs.has(key))jobs.set(key,{u:u.id,r:d.records[key]});
 const stack=[...jobs.values()], unresolved=[],errors=[],reports=new Map();
 await Promise.all(Array.from({length:6},async()=>{for(let next;next=stack.shift();){
  const {u,r}=next,qs=new URLSearchParams({unit:u,id:r.id,revision:d.revision});
  const resp=await fetch(root+'/ability-detail?'+qs);if(!resp.ok){errors.push([r.id,resp.status]);continue;}
  const value=await resp.json();
  reports.set(r.id,value);
  if(/data-effect-kind="unresolved"/.test(value.effects))unresolved.push([r.id,r.name]);
 }}));
 const ray=reports.get('SK_FF7_EC_AERT_C_01B'), sam=reports.get('SK_LW_SAM_M_1_AD');
 a.deepEqual(errors,[]);
 a.match(ray.effects,/AP reduction/);a.match(ray.effects,/Immobilize/);a.match(ray.aim,/Targeting/);
 a.match(sam.effects,/On enemy KO/);a.match(sam.effects,/\+8 AP per KO/);a.doesNotMatch(sam.effects,/data-effect-kind="unresolved"/);
 a.deepEqual(unresolved,[]);
 console.log('PASS '+jobs.size+' served ability detail routes; '+[...reports.values()].filter(r=>r.effects).length+' render effect panels. No unresolved placeholders.');
})().catch(e=>{console.error(e);process.exitCode=1})
