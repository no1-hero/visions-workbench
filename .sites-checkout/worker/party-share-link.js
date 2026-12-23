// Stateless share links: the existing canonical query is compressed rather than
// translating IDs into a release-specific dictionary or keeping a server-side draft.
const partyLinkLimit=2000;
const partyLinkQueryLimit=16000;
const partyCompactParam='party';

function safePartyShareParams(input){
  const allowed=new Set(['mode','inspect','gear-upgrade','vision-mastery','elder-awoken','account-mastery60','account-light60',
    'commander','commander-rank','commander-mode',...Object.keys(accountStatues).map(key=>'statue-'+key.toLowerCase())]);
  for(const slot of partySlotNumbers){
    for(const field of [...teamFields,...partySupportFields,...partyCombatFields,'reincarnation','esper-stage','esper-board','esper-resonance','sub-rank','trust-stones','trust-perks','commander-effects'])
      allowed.add(teamKey(slot,field));
    for(const field of teamFields)allowed.add(teamKey(slot,field)+'-tier');
    for(const field of partyRollFields){
      allowed.add(teamKey(slot,field)+'-observed');allowed.add(teamKey(slot,field)+'-type');
    }
  }
  return new URLSearchParams([...input].filter(([key])=>allowed.has(key)));
}

async function partyTransformBytes(payload,stream,limit){
  const reader=new Blob([payload]).stream().pipeThrough(stream).getReader();
  const chunks=[];
  let size=0;
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>limit)throw new RangeError('Party link exceeds the size limit');
      chunks.push(value);
    }
    const result=new Uint8Array(size);
    let offset=0;
    for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.byteLength;}
    return result;
  }finally{
    // Do not continue processing a too-large expansion after the cap is hit.
    try{await reader.cancel();}catch{}
    reader.releaseLock();
  }
}
async function compactPartySharePath(url,canonical){
  const fullPath=url.pathname+'?'+canonical;
  if((url.origin+fullPath).length<=partyLinkLimit)return fullPath;
  if(canonical.length>partyLinkQueryLimit)return fullPath;
  try{
    const bytes=await partyTransformBytes(new TextEncoder().encode(canonical),new CompressionStream('gzip'),partyLinkLimit);
    const packed=btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
    const shortPath=url.pathname+'?'+partyCompactParam+'=1.'+packed;
    return (url.origin+shortPath).length<=(url.origin+fullPath).length?shortPath:fullPath;
  }catch{return fullPath;}
}

async function expandPartyShareLink(url){
  const invalid=()=>layout('Invalid party link','<div class="canvas"><h1>This party link could not be read</h1><p>Ask the sender to copy a new link or share the party JSON.</p><p><a href="/unit-builder">Open Party Builder</a></p></div>','/unit-builder',400);
  const packed=url.searchParams.get(partyCompactParam)||'';
  if(url.searchParams.size!==1||packed.length>partyLinkQueryLimit||!/^1\.[A-Za-z0-9_-]+$/.test(packed))return invalid();
  try{
    const bytes=Uint8Array.from(atob(packed.slice(2).replaceAll('-','+').replaceAll('_','/')),char=>char.charCodeAt(0));
    const decoded=await partyTransformBytes(bytes,new DecompressionStream('gzip'),partyLinkQueryLimit);
    const query=new TextDecoder('utf-8',{fatal:true}).decode(decoded);
    const expanded=new URLSearchParams(query);
    if(!expanded.size||expanded.has(partyCompactParam)||expanded.has('view'))return invalid();
    // Retain only this request's trusted origin and builder pathname; decode
    // into the query, never a path, origin, custom scheme, or header string.
    const destination=new URL(url.pathname,url.origin);
    const safe=safePartyShareParams(expanded);
    if(!safe.size)return invalid();
    destination.search=safe.toString();
    return new Response(null,{status:302,headers:{location:destination.href,'cache-control':'no-store'}});
  }catch{return invalid();}
}
