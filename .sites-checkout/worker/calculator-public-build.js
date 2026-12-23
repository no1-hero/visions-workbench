// Public scenario projection: a closed standalone recipe, never an owner
// preset, arbitrary Formation URL, preview recipe, or imported party JSON.
const calculatorPublicBuildFields={
 unit:/^UN_[A-Z0-9_]+$/,gear1:/^AF_[A-Z0-9_]+$/,gear2:/^AF_[A-Z0-9_]+$/,gear3:/^AF_[A-Z0-9_]+$/,esper:/^UN_[A-Z0-9_]+$/,
 card1:/^VC_[A-Z0-9_]+$/,card2:/^VC_[A-Z0-9_]+$/,support1:/^SK_[A-Z0-9_]+$/,support2:/^SK_[A-Z0-9_]+$/
};
async function calculatorPublicBuild(url,db){
 const deny=()=>json({error:'This recipe cannot be reproduced as a public Calculator build.'},400,{'cache-control':'no-store'});
 if(url.search.length>900||url.searchParams.getAll('mode').length!==1)return deny();
 const mode=Number(url.searchParams.get('mode'));
 if(![1,4].includes(mode)||String(mode)!==url.searchParams.get('mode'))return deny();
 const input={};
 for(const [key,value] of url.searchParams){
  if(key==='mode')continue;
  if(!Object.hasOwn(calculatorPublicBuildFields,key)||Object.hasOwn(input,key)||value.length>80||
     !calculatorPublicBuildFields[key].test(value))return deny();
  input[key]=value;
 }
 if(!input.unit)return deny();
 const slug=input.unit.toLowerCase().replaceAll('_','-');
 const published=catalog.get(slug);
 // Fail closed for custom and dynamically edited records, even if a basic
 // form of the same character exists. Respect the normal hidden catalog.
 if(!published||omittedFromUnitBrowser.has(slug)||isCustomRosterUnit(published)||groupFor(published))return deny();
 const livePage=await getUnit(db,slug);
 if(livePage!==published)return deny();
 const data=await tableData('units');
 if(!data[input.unit])return deny();
 const canonical=Object.fromEntries(Object.keys(calculatorPublicBuildFields).filter(key=>Object.hasOwn(input,key)).map(key=>[key,input[key]]));
 const query=new URL('/party-formation',url.origin);
 query.search=new URLSearchParams({...canonical,mode:String(mode),'vision-mastery':'0'});
 // Structured preview validates actual item, slot, esper, card, and support
 // eligibility instead of trusting syntactically correct public IDs.
 const preview=await partyBuilder(query,db,true);
 if(!preview.ok)return deny();
 const validation=await preview.json(), member=validation.members?.[0];
 if(validation.warnings?.length||!member||Object.entries(canonical).some(([key,value])=>
   key.startsWith('support')?member.supports?.[Number(key.at(-1))-1]!==value:member.loadout[key]!==value))return deny();
 query.searchParams.set('view','damage-inputs');
 const response=await partyBuilder(query,db);
 if(!response.ok)return deny();
 const report=await response.json(), row=report.attacker;
 if(report.attackers?.length!==1||row?.id!==input.unit||row.approximateLoadout!==false||
    !Number.isFinite(row.stats?.hp)||!Array.isArray(row.moves))return deny();
 const projection={id:row.id,element:row.element,species:row.species,stats:row.stats,basicStats:row.basicStats,
   offense:row.offense,criticalDamage:row.criticalDamage,rawBaseStats:row.rawBaseStats,kit:row.kit,holo:row.holo,
   moves:row.moves};
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(projection)));
 const projectionDigest=[...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');
 return json({build:canonical,revision:apiSource.sourceSha256,visibility:'public',approximate:false,projectionDigest,
   moves:row.moves.map(move=>({id:move.id,kind:move.heal?'heal':'damage'})),row},200,{'cache-control':'no-store'});
}
