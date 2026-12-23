// Review-only contract. Resolver must run against the anonymous public
// catalog. Never derive a public proof from a browser draft or owner session.
const axes=['unit','gear1','gear2','gear3','esper','card1','card2','support1','support2'];
const tags={unit:/^UN_[A-Z0-9_]+$/,gear1:/^AF_[A-Z0-9_]+$/,gear2:/^AF_[A-Z0-9_]+$/,gear3:/^AF_[A-Z0-9_]+$/,esper:/^UN_[A-Z0-9_]+$/,
 card1:/^VC_[A-Z0-9_]+$/,card2:/^VC_[A-Z0-9_]+$/,support1:/^SK_[A-Z0-9_]+$/,support2:/^SK_[A-Z0-9_]+$/};
const own=(x,k)=>Object.hasOwn(x,k);
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const validRecord=(x,ks)=>record(x)&&Object.keys(x).length===ks.length&&ks.every(k=>own(x,k));
const rev=/^[a-f0-9]{64}$/;
const hex=x=>typeof x==='string'&&rev.test(x);
const canonical=x=>{
 if(!record(x)||!Object.keys(x).length||!own(x,'unit')||
    Object.entries(x).some(([key,value])=>!own(tags,key)||typeof value!=='string'||value.length>80||!tags[key].test(value)))return null;
 return Object.fromEntries(axes.flatMap(k=>own(x,k)?[[k,x[k]]]:[]));
};
const validMode=x=>[1,4].includes(x);
function normalizeEvents(rows){
 if(!Array.isArray(rows)||rows.length>12)return null;
 const common=['actor','target','turn','kind'];
 const out=[];
 for(const e of rows){
  if(!record(e)||![0,1].includes(e.actor)||![0,1].includes(e.target)||!Number.isInteger(e.turn)||e.turn<1||e.turn>9)return null;
  const {actor,target,turn,kind}=e; const row={actor,target,turn,kind};
  if(kind==='ct'){
   if(!validRecord(e,[...common,'amount'])||!Number.isFinite(e.amount)||!e.amount||Math.abs(e.amount)>100)return null;
   row.amount=e.amount;
  }else if(['haste','slow','stop'].includes(kind)){
   if(!validRecord(e,[...common,'duration'])||!Number.isInteger(e.duration)||e.duration<1||e.duration>(kind==='stop'?100:10))return null;
   row.duration=e.duration;
  }else if(kind!=='quicken'||!validRecord(e,common))return null;
  out.push(row);
 }
 return out;
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function resolveSide(descriptor,digest,mode,revision,resolvePublic){
 const build=canonical(descriptor);
 if(!build||!hex(digest))return null;
 const proof=await resolvePublic(build,mode);
 if(!proof||proof.visibility!=='public'||proof.revision!==revision||!same(build,canonical(proof.build))||
    proof.projectionDigest!==digest||proof.approximate!==false||!Array.isArray(proof.moves))return null;
 return {build,projectionDigest:digest,proof};
}
const fields=['version','revision','attacker','target','move','mode','events'];
export async function validateEquippedScenario(payload,revision,resolvePublic){
 if(!validRecord(payload,fields)||payload.version!==2||!hex(revision)||payload.revision!==revision||!validMode(payload.mode)||
    typeof payload.move!=='string'||!tags.support1.test(payload.move)||payload.move.length>80)return null;
 const events=normalizeEvents(payload.events); if(!events)return null;
 if(![payload.attacker,payload.target].every(side=>validRecord(side,['build','projectionDigest'])))return null;
 let a,b;
 try {
  [a,b]=await Promise.all([payload.attacker,payload.target].map(x=>resolveSide(x.build,x.projectionDigest,payload.mode,revision,resolvePublic)));
 } catch {return null;}
 if(!a||!b||!a.proof.moves.some(x=>x?.id===payload.move&&x.kind==='damage'))return null;
 const cooked=x=>({build:x.build,projectionDigest:x.projectionDigest});
 return {version:2,revision,attacker:cooked(a),target:cooked(b),move:payload.move,mode:payload.mode,events};
}
export async function encodeEquippedScenario(payload,revision,resolvePublic,base){
 const normalized=await validateEquippedScenario(payload,revision,resolvePublic);
 if(!normalized)return null;
 const url=new URL('/damage-calculator',base);
 url.hash='scenario='+encodeURIComponent(JSON.stringify(normalized));
 return url.hash.length<=4096?url.href:null;
}
export async function decodeEquippedScenario(hash,revision,resolvePublic){
 if(typeof hash!=='string'||!hash.startsWith('#scenario=')||hash.length>4096)return null;
 try {return await validateEquippedScenario(JSON.parse(decodeURIComponent(hash.slice(10))),revision,resolvePublic);}
 catch {return null;}
}
export function recipeFromFormationQuery(search,slot){
 if(![1,2,3,4,5].includes(Number(slot))||typeof search!=='string')return null;
 const params=new URLSearchParams(search);
 const prefix=Number(slot)===1?'':'p'+slot+'-';
 const out={};
 for(const key of axes){
  if(params.getAll(prefix+key).length>1)return null;
  if(params.has(prefix+key))out[key]=params.get(prefix+key);
 }
 return canonical(out);
}
export async function digestPublicProjection(row){
 const projection={id:row.id,element:row.element,species:row.species,stats:row.stats,basicStats:row.basicStats,
   offense:row.offense,criticalDamage:row.criticalDamage,rawBaseStats:row.rawBaseStats,kit:row.kit,holo:row.holo,moves:row.moves};
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(projection)));
 return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
