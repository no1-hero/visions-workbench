import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const bundle=await readFile('dist/server/index.js','utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(bundle).toString('base64'));
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(items){return items.map(()=>({results:[]}));}};
async function get(path){
  const res=await worker.fetch(new Request('https://workshop.test'+path),{DB});
  assert.equal(res.status,200,path);return res.text();
}
const script=await get('/import-buffs.ur-truststone-picker-v1.js');
const source=script.slice(script.indexOf('// Shared light-dismiss fallback'),script.indexOf('const importButton ='));
const listeners={};
const document={addEventListener:(name,fn)=>{
  assert.ok(!listeners[name],name+' must install only one handler');
  listeners[name]=fn;
}};
runInNewContext(source,{document,Event,CSS:{supports:()=>true}});
let closes=0,cancels=0;
const dialog=(opts={})=>({
  matches:selector=>selector===':modal'?opts.modal!==false:!opts.confirm,
  getBoundingClientRect:()=>({left:10,right:100,top:10,bottom:100}),
  ...(!opts.native?{}:{closedBy:'any'}),
  dispatchEvent:request=>{assert.equal(request.type,'cancel');cancels++;return !opts.prevent;},
  close:()=>closes++
});
const event=(target,more)=>({target,clientX:0,clientY:0,button:0,pointerId:2,isPrimary:true,detail:1,preventDefault(){},...more});
const click=(down,up=down)=>{listeners.pointerdown(down);listeners.click(up);};
const standard=event(dialog());
click(standard);
assert.equal(closes,1);
click(event(dialog({modal:false})));click(event(dialog({confirm:true})));click(event(dialog({native:true})));
click(standard,{...standard,detail:0});click(standard,{...standard,pointerId:5});
click({...standard,clientX:20,clientY:20},standard);
click(standard,event(dialog()));
listeners.pointerdown(standard);listeners.pointercancel(standard);listeners.click(standard);
assert.equal(closes,1);
click(event(dialog({prevent:true})));
assert.equal(cancels,2);assert.equal(closes,1);
let requested=0;const legacyRequest=dialog();legacyRequest.requestClose=()=>requested++;
click(event(legacyRequest));assert.equal(requested,1);assert.equal(closes,1);
assert.doesNotMatch(script,/const outsideDialog=/);
const formation=await get('/party-formation');
assert.match(formation,/<dialog[^>]*class="party-pick-dialog"[^>]*closedby="any"/);
assert.match(formation,/<dialog[^>]*formation-disband-dialog[^>]*closedby="closerequest"/);
assert.match(formation,/value="cancel" autofocus>Cancel/);
const unit=await get('/pages/un-lw-p-bell');
assert.match(unit,/<dialog[^>]*id="unit-stats-dialog"[^>]*closedby="any"/);
assert.match(unit,/<dialog[^>]*id="dossier-art-dialog"[^>]*closedby="any"/);
const calcPage=await get('/damage-calculator');
assert.match(calcPage,/<dialog[^>]*id="damage-settings"[^>]*closedby="any"/);
assert.match(calcPage,/<dialog[^>]*id="damage-picker"[^>]*closedby="any"/);
const calc=await get('/damage-calc.attacker-kit-quick-v1.js');
assert.doesNotMatch(calc,/settingsBackdropDown|const outsideSettings=/);
const catalog=await get('/catalog-comparison.pushpin-v1.js');
assert.match(catalog,/dialog.setAttribute\('closedby','any'\)/);
assert.match(catalog,/close.autofocus=true/);
assert.doesNotMatch(catalog,/dialog.addEventListener\('click'/);
console.log('Shared modal backdrop policy, native deferral, nested/pointer guards, explicit confirmation, and Formation/Unit/Calculator/Catalog wiring verified.');
