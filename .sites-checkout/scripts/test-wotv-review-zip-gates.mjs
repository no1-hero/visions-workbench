import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {EventEmitter} from 'node:events';
import {makeWorkbenchReviewZipHandler} from './workbench-review-zip-local.mjs';
const path='/_offline/wotv-record-workbench/review-zip',host='127.0.0.1:4200',origin='http://'+host;
let calls=0;
const handler=makeWorkbenchReviewZipHandler(async()=>{calls++;return null});
async function go({header={},socket={},method='POST',url=path,body=['{}']}={}){
 const req=Readable.from(body.map(x=>Buffer.from(x)));
 Object.assign(req,{url,method,headers:{host,origin,'x-workbench-export':'validate','content-type':'application/json',...header},
   socket:{localAddress:'127.0.0.1',remoteAddress:'127.0.0.1',localPort:4200,...socket}});
 const res=new EventEmitter();
 res.writeHead=(status,h)=>Object.assign(res,{status,header:h});
 res.end=(str)=>Object.assign(res,{str,writableEnded:true});
 await handler(req,res);
 return res;
}
assert.equal((await go({header:{origin:'https://untrusted.invalid'}})).status,403);
assert.equal((await go({header:{'x-workbench-export':undefined}})).status,403);
assert.equal((await go({header:{'sec-fetch-site':'same-site'}})).status,403);
assert.equal((await go({header:{host:'wronghost:4200'}})).status,404);
assert.equal((await go({url:path+'?retry=1'})).status,404);
assert.equal((await go({socket:{localPort:4300}})).status,404);
assert.equal((await go({socket:{remoteAddress:'::1'}})).status,404);
assert.equal((await go({method:'OPTIONS'})).status,405);
assert.equal((await go({header:{'content-type':'text/plain'}})).status,415);
assert.equal((await go({header:{'content-encoding':'gzip'}})).status,415);
assert.equal((await go({header:{'content-length':'2010001'}})).status,413);
const streamed=await go({body:['a'.repeat(1_500_000),'a'.repeat(600_000)]});
assert.equal(streamed.status,413);
assert.equal(streamed.header.Connection,'close');
assert.equal(calls,0);
assert.equal((await go()).status,503);
assert.equal(calls,1);
const pending=go();const busy=await go();
assert.equal(busy.status,429);await pending;
console.log('Passed loopback, exact route, method, Origin, request marker, media, compression, declared/streamed size, unavailable manifest and single-flight guards.');

