import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const worker=(await import('data:text/javascript;base64,'+Buffer.from(await readFile('dist/server/index.js')).toString('base64'))).default;
let available=false, row, writes=0;
const DB={prepare(sql){let values=[];return{bind(...x){values=x;return this},async first(){
 if(!available&&sql.includes('workshop_current_work'))throw Error('no such table: workshop_current_work');
 return row?.day===values[0]?row:null;
},async run(){
 if(sql.startsWith('CREATE TABLE')){available=true;return {meta:{changes:0}};}
 const [day,revision,items,updated_at,expected]=values;
 if(row&&!(row.day===day&&row.revision===expected)&&!(row.day<day&&expected===0))return {meta:{changes:0}};
 row={day,revision,items,updated_at};writes++;
 return {meta:{changes:1}};
}}},async batch(rows){return rows.map(()=>({results:[]}));}};
const env={DB,WORKSHOP_OWNER_EMAIL:'fixture-owner@example.test'};
async function rpc(method,params,owner=true){
 const request=new Request('https://workshop.test/mcp',{method:'POST',headers:{
   'content-type':'application/json',...(owner?{'oai-authenticated-user-email':env.WORKSHOP_OWNER_EMAIL}:{})},
 body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
 const res=await worker.fetch(request,env);
 assert.equal(res.status,200);
 return (await res.json()).result;
}
const call=async(args,owner=true)=>(await rpc('tools/call',{name:'workshop_current_work',arguments:args},owner));
assert.ok((await rpc('tools/list',{})).tools.some(t=>t.name==='workshop_current_work'));
assert.ok(!(await rpc('tools/list',{},false)).tools.some(t=>t.name==='workshop_current_work'));
assert.ok((await call({},false)).isError);
const initial=(await call({})).structuredContent;
assert.equal(initial.revision,0);
const args={day:initial.day,expectedRevision:0,items:[{label:'Map Browser',state:'Staged',detail:'Rune Knight testing'}]};
assert.ok(!(await call(args)).isError);
assert.equal(writes,1);
assert.ok((await call(args)).isError,'stale writers must not win');
assert.equal((await call({...args,expectedRevision:1})).structuredContent.changed,false);
assert.equal(writes,1);
assert.ok((await call({...args,expectedRevision:1,items:[{...args.items[0],detail:'<script>bad</script>'}]})).isError);
const markup=await (await worker.fetch(new Request('https://workshop.test/rework-tracker'),env)).text();
assert.equal((markup.match(/id="today-workshop"/g)??[]).length,1);
assert.ok(markup.indexOf('id="today-workshop"')<markup.indexOf('data-release-panel'));
assert.match(markup,/Rune Knight testing/);
assert.doesNotMatch(markup,/<th scope="col">Owner<\/th>|Owner not listed/);
const source=await readFile('worker/rework-current-work.js','utf8');
const {workDay,currentWorkRecord}=vm.runInNewContext(source+'\n({workDay,currentWorkRecord})');
assert.equal(workDay(new Date('2026-12-12T05:59:59Z')),'2026-12-11');
assert.equal(workDay(new Date('2026-12-12T06:00:01Z')),'2026-12-12');
row={...row,day:'2026-12-10'};
assert.equal(await currentWorkRecord(DB,'2026-12-11'),null);
console.log('One owner-only write slot: checked no-op, stale write, midnight cutoff, unsafe text rejection, and folded-in tracker rendering.');
