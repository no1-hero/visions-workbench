import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {resolve,dirname,isAbsolute} from 'node:path';
import {existsSync} from 'node:fs';

const host='127.0.0.1:4200';
const origin='http://'+host;
const path='/_offline/wotv-record-workbench/review-zip';
export function findLocalWorkbenchLauncher(start=dirname(fileURLToPath(import.meta.url)), override=process.env.WOTV_WORKBENCH_LAUNCHER){
 const valid=folder=>['Skill.json','Buff.json','Unit.json','UnitAbilityBoard.json']
   .every(table=>existsSync(resolve(folder,'offline','extracted','masterparam',table)));
 if(override)return isAbsolute(override)&&valid(override)?resolve(override):null;
 for(let here=resolve(start);;here=dirname(here)){
   const sibling=resolve(here,'Tactician Launcher');
   if(valid(sibling))return sibling;
   if(here===dirname(here))return null;
 }
}
const adapter=fileURLToPath(new URL('./workbench-review-zip-stdin.py',import.meta.url));
// Operator configuration only: never take a command or location from a request.
const windows=process.platform==='win32';
const override=process.env.WOTV_WORKBENCH_PYTHON;
const python=override||(windows?resolve(process.env.SystemRoot||'C:\\Windows','py.exe'):'python3');
const pythonArgs=!override&&windows?['-3.12']:[];
const limit=6_000_000, metaLimit=36_000, outputLimit=24_000_000;
const bodyMS=5000, checkerMS=60_000;
const baseHeaders={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'};
const send=(res,status,body,close=false,extra={})=>{
 if(res.destroyed||res.writableEnded)return;
 res.writeHead(status,{...baseHeaders,'Content-Type':'application/json; charset=utf-8',...(close?{Connection:'close'}:{}),...extra});
 res.end(JSON.stringify(typeof body==='string'?{error:body}:body));
};
function readBody(req){
 return new Promise((resolve,reject)=>{
  let length=0;
  const chunks=[];
  const finish=(err,result)=>{
   clearTimeout(timer);req.off('data',data);req.off('end',end);req.off('aborted',aborted);req.off('error',aborted);
   if(err){req.pause();reject(err);}else resolve(result);
  };
  const error=(status,message)=>Object.assign(new Error(message),{status});
  const data=chunk=>{
   length+=chunk.length;
   if(length>limit)return finish(error(413,'Workbench edit-pack request is too large.'));
   chunks.push(chunk);
  };
  const end=()=>finish(null,Buffer.concat(chunks,length));
  const aborted=()=>finish(error(400,'Incomplete Workbench edit-pack request.'));
  const timer=setTimeout(()=>finish(error(408,'Timed out reading Workbench edit-pack request.')),bodyMS);
  req.on('data',data);req.once('end',end);req.once('aborted',aborted);req.once('error',aborted);
 });
}
function validate(metadata,body,res,launcher){
 return new Promise(resolve=>{
  const child=spawn(python,[...pythonArgs,'-I','-B',adapter,launcher],{shell:false,windowsHide:true,stdio:['pipe','pipe','pipe']});
  const chunks=[];
  let bytes=0,failure,said='';
  child.stderr.on('data',chunk=>{if(said.length<8000)said+=chunk.toString('utf8');});
  const stop=reason=>{failure??=reason;child.kill();};
  const disconnect=()=>stop(499);
  res.once('close',disconnect);
  const timer=setTimeout(()=>stop(504),checkerMS);
  child.stdout.on('data',chunk=>{
   bytes+=chunk.length;
   if(bytes>outputLimit)return stop(502);
   if(!failure)chunks.push(chunk);
  });
  child.stdin.on('error',()=>{}); // Nonzero child exit is reported through close.
  child.on('error',()=>{failure??=503;});
  child.once('close',code=>{
   clearTimeout(timer);res.off('close',disconnect);
   let notice='';
   try{notice=String(JSON.parse(said).notice||'');}catch{}
   resolve({code,bytes:Buffer.concat(chunks),failure,notice});
  });
  child.stdin.end(Buffer.concat([metadata,body]));
 });
}
export function makeWorkbenchReviewZipHandler(loadActiveManifest){
 let running=false;
 return async function workbenchReviewZip(req,res){
  if(req.url!==path||req.headers.host!==host||req.socket.localAddress!=='127.0.0.1'||req.socket.remoteAddress!=='127.0.0.1'||req.socket.localPort!==4200)
   return send(res,404,'Not found.',true);
  const launcher=findLocalWorkbenchLauncher();
  if(!launcher)return send(res,503,'Local Tactician Launcher data not found. Set WOTV_WORKBENCH_LAUNCHER to its absolute folder, or place it beside an ancestor of the Workshop.');
  if(req.method!=='POST')return send(res,405,'Use POST for local validation.',true,{Allow:'POST'});
  const format=req.headers['x-workbench-export'];
  if(req.headers.origin!==origin||!['validate','native-table','validate-native','offline-bundle'].includes(format)||(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))
   return send(res,403,'Review ZIP download must come from the local Workbench.',true);
  if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type']||'')||req.headers['content-encoding'])
   return send(res,415,'Send uncompressed UTF-8 JSON only.',true);
  const len=req.headers['content-length'];
  if(len!==undefined&&(!/^\d+$/.test(len)||Number(len)>limit))
   return send(res,413,'Workbench edit-pack request is too large.',true);
  if(running)return send(res,429,'A Workbench pack is already being validated.',true);
  running=true;
  try{
   const body=await readBody(req);
   let table=null;
   try{
    const proposal=JSON.parse(body.toString('utf8'));
    table=proposal?.nativeTable??null;
    const legalTable=typeof table==='string'&&/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(table);
    if((format==='offline-bundle')!==Object.hasOwn(proposal,'offlineText'))return send(res,400,'Expected the selected Workbench export format.');
    if(format==='native-table'?(!legalTable||Object.hasOwn(proposal,'nativeOnly')):
       Object.hasOwn(proposal,'nativeTable')||(format==='validate-native'?proposal.nativeOnly!==true:Object.hasOwn(proposal,'nativeOnly')))
      return send(res,400,'Expected the selected Workbench export format.');
   }catch{return send(res,400,'Malformed Workbench export request.');}
   const active=await loadActiveManifest();
   if(!active?.files||typeof active.revision!=='string')return send(res,503,'No active Workbench manifest is available.');
   const hashes=Object.fromEntries(Object.entries(active.files).map(([file,evidence])=>[file,evidence?.sha256]));
   const metadata=Buffer.from(JSON.stringify({revision:active.revision,hashes})+'\n');
   if(metadata.length>metaLimit)return send(res,503,'The active Workbench manifest is out of bounds.');
   if(res.destroyed)return;
   const {code,bytes,failure,notice}=await validate(metadata,body,res,launcher);
   if(failure)return send(res,failure,failure===504?'The local checker timed out.':failure===503?'The local checker could not start.':'The local checker was interrupted.');
   if(code!==0){
    const statuses={10:400,11:409,12:422,13:503};
    let detail;
    try{detail=JSON.parse(bytes.toString('utf8'));}catch{}
    return send(res,statuses[code]||502,detail?.error?detail:'The local checker failed without a verified result.');
   }
   if(format==='validate-native'){
    let value;
    try{value=JSON.parse(bytes.toString('utf8'));}catch{}
    if(bytes.length>128||value?.nativeOnly!==true)
      return send(res,502,'The local checker did not verify the Offline-only pack.');
    return send(res,200,{nativeOnly:true});
   }
   if(table){
    if(bytes.length<2||bytes[0]!==123)return send(res,502,'The local checker did not return a native JSON table.');
    if(!res.destroyed){
     res.writeHead(200,{...baseHeaders,'Content-Type':'application/json','Content-Disposition':'attachment; filename="'+table+'.json"','Content-Length':bytes.length});
     res.end(bytes);
    }
    return;
   }
   if(bytes.length<22||bytes.subarray(0,4).toString('hex')!=='504b0304')return send(res,502,'The local checker did not return a ZIP.');
   if(res.destroyed)return;
   res.writeHead(200,{...baseHeaders,'Content-Type':'application/zip','Content-Disposition':'attachment; filename="'+(format==='offline-bundle'?'wotv-test-offline-bundle.zip':'wotv-review-edit-pack.zip')+'"','Content-Length':bytes.length,...(notice?{'X-Workbench-Notice':encodeURIComponent(notice.slice(0,2000))}:{})});
   res.end(bytes);
  }catch(error){
   return send(res,error.status||503,error.status?error.message:'Local edit-pack validation is unavailable.',true);
  }finally{running=false;}
 };
}

