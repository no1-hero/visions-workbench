import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const source=await readFile(new URL('../worker/import-buffs.js',import.meta.url),'utf8');
const serializer=source.slice(source.indexOf('  const normalizeEsper='),source.indexOf('  partyForm.workshopApplyEsperRoute='))+
  source.slice(source.indexOf('  const partyUrl=()=>{'),source.indexOf('  partyForm.workshopBuildUrl=partyUrl;'));
const refresh=source.slice(source.indexOf('      let restoredBoard=false;'),source.indexOf("      for(const button of partyForm.querySelectorAll('[data-party-truststones]')){",source.indexOf('      let restoredBoard=false;')));
assert.ok(serializer.includes('const partyUrl=')&&refresh.includes('const incoming='));
const fields={
  esper:{name:'esper',value:'Bah',dataset:{workshopDraft:'true',workshopCommitted:'Madeen'}},
  'esper-board':{name:'esper-board',value:'1,2,3,5',dataset:{}},
  'esper-stage':{name:'esper-stage',value:'3',dataset:{}},
  'esper-resonance':{name:'esper-resonance',value:'9',dataset:{}}
};
const button={dataset:{partyBoard:'1'},removeAttribute(){}};
const boardStates=new Map([[1,{id:'UN_LW_S_MDEN',name:'madeen',plans:new Map()}]]);
const context=vm.createContext({
  URL,boardStates,formationUnitIds:new Map(),privateChoiceId:()=>null,viewingSharedParty:false,readEsperPlans:()=>new Map(),trustStates:new Map(),slotField:(_n,key)=>fields[key],
  partyForm:{action:'https://workshop.test/unit-builder',querySelectorAll:()=>[button],elements:{namedItem:k=>fields[k]}},
  FormData:function(){return Object.values(fields).map(f=>[f.name,f.value]);},
  url:new URL('https://workshop.test/unit-builder?esper=Madeen'),
  data:{boardSlots:[{id:'UN_LW_S_MDEN',resonance:9,nodes:[1,2,3,5],spent:20,valid:true}]}
});
const get=k=>vm.runInContext('partyUrl().searchParams.get('+JSON.stringify(k)+')',context);
vm.runInContext(serializer,context);
vm.runInContext('{'+refresh+'}',context);
assert.equal(boardStates.get(1).name,'madeen');
assert.equal(get('esper'),'Madeen');
assert.equal(get('esper-board'),'1,2,3,5','an uncommitted esper draft must not remove the equipped esperâ€™s board');
assert.equal(get('esper-stage'),'3');
assert.equal(get('esper-resonance'),'9');
fields.esper.value='Madeen [UN_LW_S_MDEN]';
fields.esper.dataset={};
assert.equal(get('esper-board'),'1,2,3,5','the same Esper in picker ID form must keep the board');
fields.esper.value='Bahamut';
assert.equal(get('esper-board'),null,'a different Esper must not receive Madeenâ€™s nodes');
const savedPlan={stage:'3',nodes:'1,2,3,5'};
const fresh=({explicit=false,shared=false,id='UN_LW_S_MDEN'}={})=>{
  fields.esper.value=id;fields.esper.dataset={};
  fields['esper-board'].value='';fields['esper-stage'].value=explicit?'2':'';
  fields['esper-resonance'].value='';
  boardStates.set(1,{id,name:id.toLowerCase(),plans:new Map()});
  context.url=new URL('https://workshop.test/unit-builder?esper='+id+(explicit?'&esper-stage=2':''));
  context.data={boardSlots:[{id,resonance:10,nodes:[],spent:0,valid:true}]};
  context.viewingSharedParty=shared;
  context.readEsperPlans=()=>new Map([['UN_LW_S_MDEN',savedPlan]]);
  vm.runInContext('{'+refresh+'}',context);
  return fields['esper-board'].value;
};
assert.equal(fresh(),savedPlan.nodes,'a player board should survive a fresh formation');
assert.equal(fresh({explicit:true}),'','an explicit stage remains authoritative');
assert.equal(fresh({shared:true}),'','shared preview never uses personal board preferences');
assert.equal(fresh({id:'UN_LW_S_ODIN_01'}),'','one Esper must never borrow another board');
console.log('Party Builder preserves the committed Esper board across drafts and does not transfer another Esperâ€™s nodes.');
