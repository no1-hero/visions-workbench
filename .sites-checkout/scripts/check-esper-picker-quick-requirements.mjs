import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const imports=await Promise.all(['lookup-text.js','workshop-stat-rules.js','esper-filters.js'].map(file=>readFile('worker/'+file,'utf8')));
const src=parts=>import('data:text/javascript;base64,'+Buffer.from(parts.join('\n')).toString('base64'));
const {workshopAppendStatRequirement,esperFilterSettings,filterEspers,esperAimAgiRule}=await src([...imports,'export {workshopAppendStatRequirement,esperFilterSettings,filterEspers,esperAimAgiRule}']);
const fields=['hit','spd','luk'];
assert.deepEqual(workshopAppendStatRequirement('','spd','>','19',fields),{rule:'AGI > 19',error:''});
assert.equal(workshopAppendStatRequirement('AGI > 19 OR Luck >= 20','hit','>=','22',fields).rule,'(AGI > 19 OR Luck >= 20) AND Accuracy >= 22');
assert.ok(workshopAppendStatRequirement('bad','hit','>=','22',fields).error);
assert.ok(workshopAppendStatRequirement('','hit','>=','1 OR AGI > 10',fields).error);
const fork={
 id:'route',name:'Repro',statValues:{spd:17},elements:['Fire'],boardBonuses:{},evocationFacets:[],
 statTree:{sp:80,budgets:[80],limits:{hit:[0,22],spd:[0,2]},root:[0,[],[[40,[['hit',22]],[],1,1],[50,[['spd',2]],[],2,1]]]}
};
const run=(one,q)=>filterEspers([one],esperFilterSettings(new URLSearchParams(q)),{commit:true});
assert.equal(run(fork,{'stat-rule':'Aim >= 22'}).length,1);
assert.equal(run(fork,{'stat-rule':'AGI >= 19'}).length,1);
assert.equal(run(fork,{'aim-agi':'1'}).length,0,'routes from incompatible branches must not be summed');
assert.deepEqual(run(fork,{'quick-aim':'1'})[0].boardCommit.nodes,[1],'Aim alone accepts a route independently');
assert.deepEqual(run(fork,{'quick-agi':'1'})[0].boardCommit.nodes,[2],'AGI alone accepts a route independently');
assert.equal(run(fork,{'quick-aim':'1','quick-agi':'1'}).length,0,'independent controls must still use one route');
const possible={...fork,statTree:{...fork.statTree,sp:90,budgets:[90]}};
assert.deepEqual(run(possible,{'aim-agi':'1'})[0].boardCommit.nodes,[1,2]);
assert.deepEqual(run(possible,{'quick-aim':'1','quick-agi':'1'}),run(possible,{'aim-agi':'1'}));
assert.equal(run(possible,{'quick-agi':'1',q:'No such Esper'}).length,0,'quick controls respect search');
assert.equal(run(possible,{'quick-aim':'1',element:'Ice'}).length,0,'quick controls respect element');
assert.equal(run(possible,{'quick-agi':'1','stat-rule':'AGI < 19'}).length,0,'quick controls respect advanced rules');
assert.equal(run(possible,{'aim-agi':'1','stat-rule':'AGI > 19'}).length,0,'preset ANDs with expert rule');
assert.equal(run(possible,{'aim-agi':'1',element:'Ice'}).length,0,'preset ANDs with Element');
assert.equal(run(possible,{'aim-agi':'1',element:'Fire'})[0].filteredStats.spd,19);
assert.equal(run({...possible,statValues:{spd:19}},{'aim-agi':'1'})[0].boardCommit.cost,40);
const pickerCode=await readFile('worker/party-member-ux.js','utf8');
const stripCode=await readFile('worker/workshop-filter-state.js','utf8');
const restoreSource=pickerCode.match(/    const restoreExtraFields=[^]*?^    };/m)?.[0];
const pairSource=pickerCode.match(/^    esperQuickPair\?\.addEventListener\('click',[^]*?^    }\);/m)?.[0];
assert.ok(restoreSource&&pairSource);
const {workshopAppliedFilters}=await src([stripCode,'export {workshopAppliedFilters}']);
const pair=new EventTarget();
const quickFields=['quick-aim','quick-agi'].map((key,i)=>({
  type:'checkbox',name:'picker-'+key,value:'1',dataset:{},checked:false,
  hasAttribute:name=>name==='data-esper-quick-stat', getAttribute:()=>i===0?'22+ Aim':'19+ AGI'
}));
const pairIsOn=()=>quickFields.every(field=>field.checked);
const sync=[];
const runPicker=new Function('esperQuickPair','esperQuickStats','hasEsperPair','paintEsper','updateFilters',
  restoreSource+'\n'+pairSource+'\nreturn restoreExtraFields;');
const restore=runPicker(pair,quickFields,pairIsOn,()=>sync.push(pairIsOn()),()=>sync.push('search'));
pair.dispatchEvent(new Event('click'));
assert.deepEqual(quickFields.map(field=>field.checked),[true,true]);
const entries=workshopAppliedFilters(quickFields);
assert.deepEqual(entries.map(entry=>entry.label),['22+ Aim','19+ AGI']);
entries[0].remove();
assert.deepEqual(quickFields.map(field=>field.checked),[false,true]);
pair.dispatchEvent(new Event('click'));
assert.deepEqual(quickFields.map(field=>field.checked),[true,true]);
pair.dispatchEvent(new Event('click'));
assert.deepEqual(quickFields.map(field=>field.checked),[false,false]);
assert.deepEqual(sync,[true,'search',true,'search',false,'search']);
restore(quickFields,[['aim-agi','1']]);
assert.deepEqual(quickFields.map(field=>field.checked),[true,true],'old remembered shortcut migrates');
restore(quickFields,[['quick-agi','1']]);
assert.deepEqual(quickFields.map(field=>field.checked),[false,true]);
restore(quickFields);
assert.deepEqual(quickFields.map(field=>field.checked),[false,false],'picker reset clears both');
if(process.argv.includes('--pure'))process.exit(0);
const workerSrc=await readFile('dist/server/index.js','utf8');
const {default:worker}=await src([workerSrc]);
const owner='picker@example.test';
const DB={prepare(){return{bind(){return this},async all(){return{results:[]}},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const call=(path,args={})=>worker.fetch(new Request('https://workshop.test'+path+'?'+new URLSearchParams(args),{headers:{'oai-authenticated-user-email':owner}}),{DB,WORKSHOP_OWNER_EMAIL:owner});
for(const path of ['/party-formation','/wbel/formation','/unit-builder']){
 let response=await call(path);
 if(response.status===303)response=await call(response.headers.get('location'));
 assert.equal(response.status,200,path);
 const html=await response.text();
 const picker=html.split('data-party-esper-filters hidden>')[1]?.split('data-party-card-filters')[0];
 assert.ok(picker,path);
 assert.equal((picker.match(/name="picker-element" type="radio"/g)||[]).length,10,path);
 assert.match(picker,/name="picker-element" type="radio" value="" aria-label="All elements" checked/);
 assert.match(picker,/<fieldset class="esper-picker-quick-stats"><legend>Quick stat filters<\/legend>/);
 assert.match(picker,/type="checkbox" name="picker-quick-aim" value="1" aria-label="22\+ Aim" data-esper-quick-stat/);
 assert.match(picker,/type="checkbox" name="picker-quick-agi" value="1" aria-label="19\+ AGI" data-esper-quick-stat/);
 assert.match(picker,/type="button" data-esper-quick-pair aria-label="22\+ Aim and 19\+ AGI" aria-pressed="false"/);
 assert.match(picker,/3★ max-level stats plus one board route within its SP budget, not unit stats or resonance/);
 assert.match(picker,/<summary>\+ Add requirement \(AND\)<\/summary>/);
 assert.match(picker,/<div class="esper-picker-toolbar"><fieldset class="esper-picker-element"/);
 assert.match(picker,/<details class="esper-more-filters gear-filters esper-picker-advanced"><summary>Advanced filters<\/summary>[^]*?<fieldset class="esper-picker-combined"><legend>Combined criteria<\/legend>/);
 assert.equal((picker.match(/<details class="esper-more-filters/g)||[]).length,1);
 assert.doesNotMatch(picker,/<details class="esper-advanced-filters/);
 assert.ok(picker.indexOf('esper-picker-quick-stats')<picker.indexOf('esper-picker-sort'));
 assert.ok(picker.indexOf('esper-picker-sort')<picker.indexOf('esper-picker-advanced'));
 assert.doesNotMatch(picker,/<select/,'Esper picker does not use native dropdowns');
 assert.match(picker,/<input type="hidden" name="picker-sort" aria-label="Sort by"/);
 assert.match(picker,/<input type="search" aria-label="Search sort by"[^>]* data-esper-choice-search>/);
 assert.equal((picker.match(/type="radio" name="picker-order"/g)||[]).length,3);
 for(const field of ['stat','board','evocation','esper-field1','esper-op1','esper-join'])
   assert.match(picker,new RegExp('<input type="hidden" name="picker-'+field+'"'));
 assert.match(picker,/aria-label="Search board bonus"[^>]* data-esper-choice-search/);
 assert.match(picker,/aria-label="Search evocation effect"[^>]* data-esper-choice-search/);
}
const css=await readFile('worker/style.css','utf8');
assert.match(css,/\[data-party-esper-filters\],\s*\.stat-slot-picker \[data-stat-gear-controls\]:has\(\.esper-picker-toolbar\)\{container-type:inline-size\}/);
assert.match(css,/@container \(min-width:52rem\)\{\s*\.esper-picker-toolbar\{grid-template-columns:minmax\(0,1fr\) max-content\}/);
assert.match(css,/\.esper-picker-toolbar\{display:grid;grid-template-columns:minmax\(0,1fr\)/);
assert.match(css,/\.esper-picker-element-choices\{display:flex;flex-wrap:wrap/);
assert.match(css,/\.esper-picker-presets\{display:flex;flex-wrap:wrap/);
const control=(name,value,label)=>({name,value,type:'hidden',dataset:{selectedLabel:label},
 hasAttribute:attr=>attr==='data-esper-choice-value',getAttribute:()=>name==='picker-sort'?'Sort by':null});
const custom=[control('picker-sort','spd','AGI'), control('picker-esper-field1','spd','AGI'),
 control('picker-esper-op1','gt','Greater than (>)'),
 {name:'picker-esper-value1',value:'19',type:'text',dataset:{},getAttribute:()=>null}];
assert.deepEqual(workshopAppliedFilters(custom).map(entry=>entry.label),['Sort by: AGI','AGI Greater than (>) 19']);
const catalog=await (await call('/espers')).text();
assert.match(catalog,/<details class="esper-advanced-filters gear-filters"><summary>Combined criteria/);
assert.doesNotMatch(catalog,/class="esper-picker-toolbar"/);
const picks={view:'party-picks',slot:'esper',unit:'UN_PRS5_P_JOKR'};
const flat=await (await call('/party-formation',{...picks,'aim-agi':'1'})).json();
const expert=await (await call('/party-formation',{...picks,'stat-rule':esperAimAgiRule})).json();
assert.ok(flat.items.length&&flat.items.length<24,'live archive should give a compact selective hit list');
assert.deepEqual(flat.items,expert.items,'exact matching IDs, stats, recorded route and equip commit');
const combined=await (await call('/party-formation',{...picks,'quick-aim':'1','quick-agi':'1'})).json();
assert.deepEqual(combined.items,flat.items);
for(const [key,rule] of [['quick-aim','Aim >= 22'],['quick-agi','AGI >= 19']]){
 const separate=await (await call('/party-formation',{...picks,[key]:'1'})).json();
 const sameRule=await (await call('/party-formation',{...picks,'stat-rule':rule})).json();
 assert.deepEqual(separate.items,sameRule.items);
 assert.ok(separate.total>combined.total,key+' independently matches more than the intersection');
 console.log(key+' separate archived matches: '+separate.total);
}
const sahagin=flat.items.find(row=>row.name==='Sahagin Prince');
assert.equal(sahagin.stats.spd,16);
assert.deepEqual(sahagin.boardRouteStats,{agi:21,aim:22});
console.log('Esper quick requirement: exact archived picks and SP routes',flat.items.map(x=>({name:x.name,evidence:x.boardStatMatch,nodes:x.boardCommit?.nodes})));
console.log('Dedicated quick-stat controls, independent toggles, one-click pair, preserved route results and guide verified.');
