import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
const load=async key=>JSON.parse(gunzipSync(await readFile(new URL('../worker/api-data/'+key+'.json.gz',import.meta.url))));
const [units,skills]=await Promise.all([load('units'),load('abilities')]);
const scope={1:'all',2:'physical',3:'magical'};
const namedId=/(?:^|_)P_/;
// Deliberately conservative first pass: both actions must be native
// always-available main-job choices. An absent witness is not a proof
// across mutually exclusive subjobs, allied grants, gear or triggers.
function selfGrants(u){
 const list=u.formationAbilityIds?.mainActives??[];
 const ids=new Set(list.map(id=>u.resolvedAbilityIds?.[id]??id));
 const lb=u.formationAbilityIds?.limit;
 if(lb)ids.add(u.resolvedAbilityIds?.[lb]??lb);
 return [...ids].flatMap(id=>{
  const a=skills[id],d=a?.data,b=d?.barrier;
  if(!d||a.conditions||d.quest_only||d.questOnly||d.dquest||d.mode||d.seltype||!scope[b?.tar]||!(b.self===1||d.target===0&&d.selfsel===1))return [];
  const kind=[9,11].includes(b.type)?'Spikes':[2,3,5].includes(b.type)?'Barrier':null;
  if(!kind)return [];
  return [{id,name:a.name,kind,scope:scope[b.tar],duration:b.type===5||b.type===11?b.val:null,
   hits:b.type===3||b.type===9?b.val:null,capacity:b.type===2?b.elife:null}];
 });
}
const hitMatches=(a,b)=>a.scope===b.scope||a.scope==='all'||b.scope==='all';
const result=Object.entries(units).flatMap(([unitId,u])=>{
 if(!namedId.test(unitId)||/\(TEST\)/i.test(u.name)||u.rarityId==null||!u.jobs?.length)return [];
 const grants=selfGrants(u);
 const pairs=grants.filter(x=>x.kind==='Spikes').flatMap(a=>grants.filter(b=>b.kind==='Barrier'&&b.id!==a.id&&hitMatches(a,b)).map(b=>[a,b]));
 return pairs.length?[{unitId,unit:u.name,job:u.jobs[0].name,build:'native main-job actions or limit break; no secondary slot conflict',
  grantReachability:'same build can cast both',simultaneousState:'coexistence confirmed by Hero; same-hit mitigation order not verified',pairs}]:[];
});
const arngrim=result.find(x=>x.unitId==='UN_VKPF_P_ARUZ');
assert.ok(arngrim?.pairs.some(([s,b])=>s.id==='SK_VKPF_ARUZ_M_3'&&s.scope==='physical'&&s.hits===4&&
 b.id==='SK_VKPF_ARUZ_S_2'&&b.scope==='physical'&&b.duration===4),'Arngrim is the direct same-build observed archive witness.');
console.log(JSON.stringify({case:'A matching damage-type hit after self Spikes and an ordinary barrier have both been cast',
 coverage:'Playable unit archive; same-build direct self casts only; custom tournament bans are separate',
 result,note:'Historical cast access is not simultaneous-state reachability. No evidence of two mitigation layers applying on one hit is inferred.'},null,2));
