import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const text=await readFile('dist/server/index.js','utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(text).toString('base64'));
const env={WORKSHOP_OWNER_EMAIL:'owner@example.test'};
const req=(path,who)=>worker.fetch(new Request('https://workshop.test'+path,{headers:who?{'oai-authenticated-user-email':who}:{}}),env);
for(const who of [null,'other@example.test']){
  for(const path of ['/wbel/event-desk','/wbel/event-desk-ui.v1.js']){
    const result=await req(path,who);
    assert.equal(result.status,403,path);
    assert.match(result.headers.get('cache-control'),/no-store/);
    assert.doesNotMatch(await result.text(),/data-event-plan|version:1|wbel-event-plan:v1/);
  }
  assert.doesNotMatch(await (await req('/',who)).text(),/\/wbel\/event-desk/);
}
const page=await req('/wbel/event-desk','owner@example.test');
assert.equal(page.status,200);assert.match(page.headers.get('cache-control'),/private, no-store/);
assert.match(page.headers.get('x-robots-tag'),/noindex/);
const body=await page.text();
assert.match(body,/<h1>WBEL Event Desk<\/h1>/);
assert.match(body,/<form data-event-plan method="dialog">/);
assert.match(body,/type="submit" disabled>Save this plan/);
assert.match(body,/No registrations, standings, draft picks, or public posts/);
assert.match(await (await req('/wbel','owner@example.test')).text(),/href="\/wbel\/event-desk"/);
const source=await (await req('/wbel-event-desk-ui.v1.js','owner@example.test')).text();
const data='data:text/javascript;base64,'+Buffer.from(source).toString('base64');
const {validEventPlan}=await import(data);
const fixture={version:1,title:'Practice',zone:'America/Chicago',season:'Dry run',rules:'v1',checkIn:'2026-12-19T18:00',draft:'2026-12-19T19:00',play:'2026-12-19T20:00',rulesReady:true,token:'do not store'};
const plan=validEventPlan(fixture);
assert.equal(plan.rulesReady,true);assert.equal(plan.staffReady,false);assert.ok(!('token' in plan));
assert.throws(()=>validEventPlan({...fixture,zone:'Chicago'}),/IANA/);
assert.throws(()=>validEventPlan({...fixture,draft:'2026-12-19T17:00'}),/must be in order/);
assert.throws(()=>validEventPlan({...fixture,play:'2026-12-32T20:00'}),/valid local date/);
assert.deepEqual(validEventPlan(JSON.parse(JSON.stringify(plan))),plan);
const state=new Map(),events={},buttons={};
const input=Object.fromEntries(Object.keys(plan).filter(x=>x!=='version').map(key=>[key,{value:'',checked:false}]));
const feedback={textContent:''};const submit={disabled:true};const importer={disabled:true,addEventListener:(ev,fn)=>{buttons[ev]=fn;}};
globalThis.document={querySelector:()=>({elements:{namedItem:key=>input[key]},
 querySelector:k=>k==='[data-event-status]'?feedback:k==='[type=submit]'?submit:k==='[data-event-import]'?importer:{addEventListener:(ev,fn)=>{buttons[ev]=fn;}},
 addEventListener:(ev,fn)=>{events[ev]=fn;}})};
globalThis.localStorage={getItem:k=>state.get(k)??null,setItem:(k,v)=>state.set(k,v)};
for(const [key,value] of Object.entries(plan))if(input[key]){if(typeof value==='boolean')input[key].checked=value;else input[key].value=value;}
await import(data+'#browser');
assert.equal(submit.disabled,false);
events.submit({preventDefault(){}});
assert.match(feedback.textContent,/Saved in this browser/);
assert.deepEqual(JSON.parse([...state.values()][0]),plan);
input.title.value='';await import(data+'#reload');
assert.equal(input.title.value,'Practice');
assert.match(feedback.textContent,/Saved event plan loaded/);
importer.files=[{size:300,async text(){return JSON.stringify({...plan,title:'Incoming plan'});}}];
await buttons.change();
assert.equal(input.title.value,'Incoming plan');
assert.equal(JSON.parse([...state.values()][0]).title,'Practice','import does not replace the saved plan');
assert.match(feedback.textContent,/Imported for review/);
importer.files=[{size:17000}];await buttons.change();
assert.match(feedback.textContent,/Not imported/);

console.log('WBEL Event Desk: owner gate, local no-network form, date validation, save and reload verified');
