import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../worker/esper-path.js',import.meta.url),'utf8');
const {allocation,deltas}=vm.runInNewContext(src+'\n({allocation:esperComparableAllocation,deltas:esperAllocationDeltas})');
const board={budgets:[{sp:500},{sp:852}],nodes:[
  {id:1,sp:300,awake:1},{id:2,sp:552,awake:2},{id:3,sp:552,awake:2},{id:4,sp:552,awake:2}
],edges:[[0,1],[1,2],[1,3]]};
const a=new Set([1,2]),b=new Set([1,3]);
assert.deepEqual([...allocation(board,a,2).ids],[1,2]);
assert.deepEqual([...allocation(board,b,2).ids],[1,3]);
for(const nodes of [[1],[2],[1,4],[1,2,3],[1,91]])assert.equal(allocation(board,new Set(nodes),2),null);
assert.equal(allocation(board,a,1),null);
assert.deepEqual([...a],[1,2]);
assert.equal(JSON.stringify(deltas([{name:'AGI',displayValue:'+4'}],[{name:'AGI',displayValue:'+7'}])),
  JSON.stringify([{name:'AGI',before:'+4',after:'+7'}]));
console.log('Full 852-SP alternatives, partial/overspend/prerequisite/awakening rejection, immutable inputs, and stat comparison passed.');
