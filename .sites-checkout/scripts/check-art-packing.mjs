import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFile,stat} from 'node:fs/promises';
import {packArtBytes,unpackArtBytes} from '../worker/art-buckets.js';
for(const n of [0,1,2,3,4,5,23,128,4096]){
  const source=Uint8Array.from(randomBytes(n));
  assert.deepEqual(unpackArtBytes(packArtBytes(source)),source);
}
assert.throws(()=>unpackArtBytes('0~~~~~'),/digit/);
const path='dist/server/index.js';
assert.ok((await stat(path)).size<63.9*1024*1024,'Worker under 63.9 MiB');
const w=(await import('data:text/javascript;base64,'+Buffer.from(await readFile(path)).toString('base64'))).default;
const original=await readFile('worker/art/UR_32.webp');
const result=await w.fetch(new Request('https://example.test/art/UR_32.webp'),{});
assert.equal(result.status,200);
assert.deepEqual(Buffer.from(await result.arrayBuffer()),original);
console.log('Artwork bytes unchanged through packing and the served route; Worker fits the size limit.');
