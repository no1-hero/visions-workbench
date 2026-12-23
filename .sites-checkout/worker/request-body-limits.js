// Cap wire bytes before JSON/form parsing. Content-Length is an early hint,
// not the enforcement boundary (streaming and unreported bodies work too).
async function boundedWorkshopRequest(request,maxBytes){
  if(!Number.isSafeInteger(maxBytes)||maxBytes<0)throw new RangeError('Invalid request body limit');
  const tooLarge=()=>Object.assign(new RangeError('Request body too large'),{status:413});
  const declared=request.headers.get('content-length');
  if(declared!==null&&/^\d+$/.test(declared)&&Number(declared)>maxBytes){
    if(request.body&&!request.body.locked)void request.body.cancel().catch(()=>{});
    throw tooLarge();
  }
  if(!request.body)return new Request(request);
  const reader=request.body.getReader();
  let bytes=new Uint8Array(0),total=0,complete=false;
  try{
    for(;;){
      const {value,done}=await reader.read();
      if(done){complete=true;break;}
      if(!value?.byteLength)continue;
      if(value.byteLength>maxBytes-total)throw tooLarge();
      const required=total+value.byteLength;
      if(required>bytes.byteLength){
        const next=new Uint8Array(Math.min(maxBytes,Math.max(1024,bytes.byteLength*2,required)));
        next.set(bytes.subarray(0,total));bytes=next;
      }
      bytes.set(value,total);total=required;
    }
  }finally{
    if(!complete)void reader.cancel().catch(()=>{});
    reader.releaseLock();
  }
  return new Request(request,{body:bytes.subarray(0,total)});
}
