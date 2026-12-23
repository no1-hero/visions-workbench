import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import worker from '../dist/server/index.js';

const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
async function get(path,params={}){
  const result=await worker.fetch(new Request('https://workshop.test'+path+'?'+new URLSearchParams(params)),{DB});
  assert.equal(result.status,200);
  return result;
}
const path='/pages/un-lw-p-lswl',id='AF_LW_KAT_008_6';
const dossier=await (await get(path,{statsView:'choices',slot:'gear1'})).json();
const actual=dossier.items.find(row=>row.id===id);
assert.deepEqual(actual.equipmentTypes.map(t=>t.label),['Assault','Aim','Critical']);
const formation=await (await get('/party-formation',{view:'party-picks',slot:'gear1','for-unit':'UN_LW_P_LSWL',q:'Purple Lightning'})).json();
assert.deepEqual(actual.equipmentTypes,formation.items.find(row=>row.id===id).equipmentTypes);
for(const type of actual.equipmentTypes){
  const report=await (await get(path,{statsView:'report','stat-gear1':id,'stat-gear1-type':id+':'+type.id})).json();
  assert.ok(report.slots.find(row=>row.field==='gear1').name.endsWith(' · '+type.label));
}
const ui=await (await get('/import-buffs.js')).text();
const section=ui.split("// Inline loadout tiles:")[1].split("const workshopJump=")[0];
assert.match(section,/role','group'/);
assert.match(section,/choice\.dataset\.statChoiceType=row\.id\+':'\+type\.id/);
assert.match(section,/const type=button\.dataset\.statChoiceType/);
assert.match(section,/values\.set\(typeKey,type\)/);
assert.doesNotMatch(section,/document\.createElement\('select'\)/);
const css=await readFile('worker/dossier-art.css','utf8');
assert.match(css,/\.dossier-equipment-types\{\s*display:flex;flex-wrap:wrap/);
assert.match(css,/\.dossier-equipment-types>\.button\{[\s\S]*?min-block-size:2.75rem/);
console.log('Exact dossier type choices, canonical tokens, selection and reported profiles match Formation for Lasswell. Compact wrapped controls use native buttons.');
const esper=await (await get(path,{statsView:'choices',slot:'esper'})).json();
assert.match(esper.controls,/data-esper-requirement-apply/);
assert.ok(esper.items.find(item=>item.name==='Sahagin Prince'));
assert.match(section,/workshopMountEsperChoices\(gearControlsPanel\)/);
assert.match(section,/paintEsperChooser\(\);paintEsperQuickPair\(\)/);
assert.match(section,/With this board: /);
assert.match(section,/event\.target\.closest\('\[data-esper-quick-pair\]'\)/);
assert.match(section,/workshopAppendStatRequirement\(rule\.value,stat\.value,op\.value,value\.value/);
assert.match(section,/rule\.dispatchEvent\(new Event\('input',\{bubbles:true\}\)\)/);
assert.match(section,/order\.type==='radio'\)order\.checked=order\.value===''/);
console.log('Dossier Esper controller mounts shared controls, works with a native or searchable stat chooser, and keeps paired filters, rule composer and Order in sync.');

const parseRadios=markup=>[...markup.matchAll(/<input type="radio" name="([^"]+)" value="([^"]*)"[^>]*>/g)]
  .map(([html,name,value])=>({html,name,value,checked:/ checked(?: |>)/.test(html)}));
const mainCard=await (await get(path,{statsView:'choices',slot:'card1'})).json();
const subCard=await (await get(path,{statsView:'choices',slot:'card2','stat-elder':'0'})).json();
const tmr=await (await get(path,{statsView:'choices',slot:'gear3'})).json();
for(const picker of [dossier,tmr,mainCard,subCard]){
  assert.doesNotMatch(picker.controls,/<select\b|<datalist\b/);
  assert.match(picker.controls,/data-party-vc-choice-search/);
  assert.match(picker.controls,/type="search" name="effect"/);
  const radios=parseRadios(picker.controls);
  for(const [name,value] of Object.entries(picker.params).filter(([key])=>['sort','order','upgrade'].includes(key))){
    assert.deepEqual(radios.filter(row=>row.name===name&&row.checked).map(row=>row.value),[value]);
  }
}
assert.ok(parseRadios(mainCard.controls).some(row=>row.name==='applies'&&row.value==='1'));
assert.ok(parseRadios(mainCard.controls).some(row=>row.name==='mode'&&row.value));
assert.match(mainCard.controls,/src="\/art\/UR_32\.webp" alt=""/);
assert.match((await (await get('/equipment')).text()),/<select name="sort"/);
assert.match(section,/workshopMountRadioPickerChoices\(gearControlsPanel\)/);
assert.match(section,/renderEsperBoardEditor\(data,editorBody/);
assert.match(section,/renderTruststoneEditor\(data,editorBody/);

// Exercise the production shared chooser's actual event handler without a browser dependency.
const {runInNewContext}=await import('node:vm');
const mount=runInNewContext(await readFile('worker/workshop-filter-state.js','utf8')+
  '\nworkshopMountRadioPickerChoices',{lookupText:value=>String(value).toLowerCase().normalize('NFKD').replace(/\p{Diacritic}/gu,'')});
const target=extra=>Object.assign({
  handlers:new Map(),addEventListener(event,fn){this.handlers.set(event,fn);},
  fire(event,props={}){const e={...props,target:props.target||this,preventDefault(){this.prevented=true;},stopPropagation(){this.stopped=true;}};this.handlers.get(event)?.(e);return e;}
},extra);
const search=target({value:''}),empty={hidden:true},current={textContent:''},summary={focus(){this.focused=true;}};
const opts=['Any','Sword Saint','Knight of Ruin'].map((label,i)=>({
  dataset:{vcChoiceLabel:label},checked:i===0,label:{hidden:false},closest(){return this.label;},
  focus(){this.focused=true;},click(){for(const opt of opts)opt.checked=opt===this;group.fire('input',{target:this});}
}));
const group=target({open:true,
  querySelector(key){
    return key==='input:checked'?opts.find(opt=>opt.checked):{
      '[data-party-vc-choice-current]':current,'[data-party-vc-choice-search]':search,'[data-party-vc-choice-empty]':empty,summary
    }[key];
  },querySelectorAll(){return opts;}
});
const paint=mount({querySelectorAll(){return [group];}});
assert.equal(current.textContent,'Any');
search.value='does not exist';search.fire('input');assert.equal(empty.hidden,false);
search.value='saint sword';search.fire('input');assert.equal(empty.hidden,true);
assert.deepEqual(opts.map(opt=>opt.label.hidden),[true,false,true]);
assert.equal(search.fire('keydown',{key:'ArrowDown'}).prevented,true);
assert.ok(opts[1].focused);
assert.equal(search.fire('keydown',{key:'Enter'}).prevented,true);
assert.equal(group.open,false);
assert.equal(current.textContent,'Sword Saint');
assert.ok(summary.focused);
group.fire('toggle');assert.equal(search.value,'');
opts[1].checked=false;opts[0].checked=true;paint();assert.equal(current.textContent,'Any');
group.open=true;
const escape=group.fire('keydown',{key:'Escape',target:search});
assert.equal(escape.stopped,true);
assert.equal(group.open,false);
console.log('Dossier gear and Main/Sub VC use shared accessible choices with exact defaults, real archive routes, keyboard and filter reset semantics. Board and Truststone editors remain separate.');
