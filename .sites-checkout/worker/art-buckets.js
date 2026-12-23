// Thin index over compressed artwork shards. The same public image URLs and
// bytes are preserved; an ordinary HTML request never parses the art payload.
export const artBucketCount=128;
export function artBucketNumber(name){
  let hash=2166136261;
  for(let i=0;i<name.length;i++)hash=Math.imul(hash^name.charCodeAt(i),16777619);
  return (hash>>>0)%artBucketCount;
}
// Base85 keeps the compressed art inside the Worker budget. The leading
// digit stores the number of zero padding bytes; no image data is changed.
const artBase85='0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?&<>()[]{}@%$#';
export function packArtBytes(bytes){
  const pad=(4-bytes.length%4)%4;
  let output=String(pad);
  for(let i=0;i<bytes.length;i+=4){
    let value=bytes[i]*16777216+(bytes[i+1]??0)*65536+(bytes[i+2]??0)*256+(bytes[i+3]??0);
    let group='';
    for(let j=0;j<5;j++){group=artBase85[value%85]+group;value=Math.floor(value/85);}
    output+=group;
  }
  return output;
}
const artBase85Codes=new Int16Array(128).fill(-1);
for(let i=0;i<artBase85.length;i++)artBase85Codes[artBase85.charCodeAt(i)]=i;
export function unpackArtBytes(text){
  const pad=Number(text[0]);
  if(!/^[0-3]/.test(text)||((text.length-1)%5)!==0||(text.length===1&&pad))throw new TypeError('Invalid artwork shard.');
  const output=new Uint8Array((text.length-1)/5*4-pad);
  for(let i=1, j=0;i<text.length;i+=5,j+=4){
    let value=0;
    for(let k=0;k<5;k++){
      const digit=artBase85Codes[text.charCodeAt(i+k)];
      if(digit==null||digit<0)throw new TypeError('Invalid artwork shard digit.');
      value=value*85+digit;
    }
    if(value>0xffffffff)throw new TypeError('Invalid artwork shard word.');
    output[j]=value>>>24;
    if(j+1<output.length)output[j+1]=(value>>>16)&255;
    if(j+2<output.length)output[j+2]=(value>>>8)&255;
    if(j+3<output.length)output[j+3]=value&255;
  }
  return output;
}
const decodedArtBuckets=new Map();
async function artPayload(name){
  const number=artBucketNumber(name);
  let entry=decodedArtBuckets.get(number);
  if(entry){
    decodedArtBuckets.delete(number);
  }else{
    const packed=artBlobs[number]?.();
    if(!packed)return null;
    entry=(async()=>{
      const bytes=unpackArtBytes(packed);
      return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
    })().catch(error=>{
      if(decodedArtBuckets.get(number)===entry)decodedArtBuckets.delete(number);
      throw error;
    });
  }
  decodedArtBuckets.set(number,entry);
  if(decodedArtBuckets.size>16)decodedArtBuckets.delete(decodedArtBuckets.keys().next().value);
  const values=await entry;
  return Object.hasOwn(values,name)?values[name]:null;
}
