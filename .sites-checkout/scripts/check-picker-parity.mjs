import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker,filterEspers,esperFilterSettings}=await import('data:text/javascript;base64,'+
  Buffer.from(src+'\nexport {filterEspers,esperFilterSettings};').toString('base64'));
const db={prepare(){return {bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const request=(path,params={})=>worker.fetch(new Request('https://workshop.test'+path+'?'+new URLSearchParams(params)),{DB:db});
const json=async(path,params)=>(await request(path,params)).json();
const esperId='UN_LW_S_MDEN';
const route='/pages/un-lw-p-ibra';
const sheet=await json(route,{statsView:'choices',slot:'esper'});
assert.equal(sheet.items.length,81);
assert.ok(sheet.items.some(row=>row.id===esperId&&row.statValues?.atk>0&&row.statValues?.mag>0));
for(const name of ['element','sort','order','stat','min','board','evocation']){
  assert.match(sheet.controls,new RegExp('name="'+name+'"'));
}
const lists=[
  {element:'Dark',sort:'mag',stat:'mag',min:'112'}, {sort:'atk',order:'asc',stat:'atk',min:'100'},
  {board:Object.keys(sheet.items.find(row=>row.id===esperId).boardBonuses)[0],sort:'name'},
  {evocation:'heal',sort:'mag'},{q:'Megaflare',sort:'atk'}
];
for(const filters of lists){
  const params=new URLSearchParams(filters);
  const normal=filterEspers(sheet.items,esperFilterSettings(params)).map(x=>x.id);
  const catalog=await json('/espers',{view:'results',...filters});
  const catalogIds=[...catalog.html.matchAll(/href="\/espers\/(UN_[A-Z0-9_]+)(?:\?[^"]*)?"/g)].map(x=>x[1]);
  const party=await json('/party-formation',{view:'party-picks',slot:'esper',...filters});
  assert.ok(normal.length,params.toString());
  assert.deepEqual(catalogIds,normal,params.toString());
  assert.deepEqual(party.items.map(row=>row.id),normal,params.toString());
  assert.ok(party.items.every(row=>/ATK \d+.*MAG \d+/.test(row.detail)));
  if(filters.board)assert.ok(party.items.every(row=>row.matchEffects?.some(label=>/ SP$/.test(label))));
}
assert.deepEqual((await json('/party-formation',{view:'party-picks',slot:'esper',element:'Dark',sort:'mag',
  stat:'mag',min:'112'})).items.map(row=>row.name),['Diabolos']);
const unitFilters=await json('/party-formation',{view:'party-picks',slot:'unit',element:'Lightning',rarity:'UR',q:'Ibara'});
assert.equal(unitFilters.items[0]?.name,'Ibara');
assert.equal((await json('/party-formation',{view:'party-picks',slot:'unit',element:'Dark',q:'Ibara'})).total,0);
const card=await json(route,{statsView:'choices',slot:'card1'});
for(const name of ['jobGroup','jobLogic','element','elementLogic','vc-feature','mode','applies']){
  assert.match(card.controls,new RegExp('name="'+name+'"'));
}
console.log('Shared Esper reference, Formation and stats sheet filters, ATK/MAG, unit facets and dossier VC controls verified.');

const formation=await (await request('/party-formation')).text();
const picker=formation.split('data-party-unit-filters hidden>')[1]?.split('data-party-esper-filters')[0]||'';
assert.ok(picker.includes('More unit filters'));
for(const field of ['element','jobGroup']){
  assert.doesNotMatch(picker,new RegExp('<select name="picker-'+field+'"'));
  assert.match(picker,new RegExp('type="checkbox" name="picker-'+field+'"'));
  assert.equal([...picker.matchAll(new RegExp('type="radio" name="picker-'+(field==='element'?'elementLogic':'jobLogic')+'"','g'))].length,2);
}
for(const field of ['rarity','cost','sort','effect','relation','exact-job','job-slot','equip-class'])assert.match(picker,new RegExp('name="picker-'+field+'"'));
const unitList=async params=>json('/party-formation',[['view','party-picks'],['slot','unit'],...params]);
const lightDark=[['element','Light'],['element','Dark']];
const [light,dark,oneElement,allElements]=await Promise.all([
  unitList([lightDark[0]]),unitList([lightDark[1]]),unitList(lightDark),unitList([...lightDark,['elementLogic','and']])
]);
assert.equal(oneElement.total,light.total+dark.total,'Any selected is a union of single-element selections');
assert.equal(allElements.total,0,'All selected does not broaden single-element units');
const fistsDagger=[['jobGroup','Fists'],['jobGroup','Dagger']];
const [oneJob,allJobs,slime,fire]=await Promise.all([
  unitList([...fistsDagger,['jobLogic','or']]),unitList([...fistsDagger,['jobLogic','and']]),
  unitList([...fistsDagger,['jobLogic','and'],['q','Slime']]),
  unitList([...fistsDagger,['jobLogic','or'],['element','Lightning'],['q','Ibara']])
]);
assert.ok(oneJob.total>allJobs.total&&allJobs.total>0,'OR and AND return different eligible job sets');
assert.ok(slime.items.some(row=>row.name==='Slime'),'All main-job groups meets every selected group');
assert.equal(fire.total,0,'Element, job-group and name are independent constraints');
console.log('Formation picker has single icon facets, AND/OR matching and full unit filter parity.');
