import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const source=await readFile('worker/import-buffs.js','utf8');
const serializer=source.slice(source.indexOf('  const normalizeEsper='),source.indexOf('  initWorkshopUnitBuilds('));
const fields={mode:'2',unit:'Queen (TEST)','p2-unit':'Ibara','p3-unit':'Phoebe',card1:'Two Dancing on a Holy Night'};
const entries=Object.entries(fields);
const context=vm.createContext({
  URL,boardStates:new Map(),
  partyForm:{action:'https://workshop.test/party-formation',elements:{namedItem:()=>null},
    querySelectorAll:selector=>selector==='#team-units option[data-party-unit-id]'?[
      ['Queen (TEST)','UN_PRS5_P_QUNT'],['Ibara','UN_LW_P_IBRA'],['Phoebe','UN_LW_P_PHBE']
    ].map(([value,partyUnitId])=>({value,dataset:{partyUnitId}})):[]},
  FormData:function(){return entries;},
  URLSearchParams,readPref:()=>new URLSearchParams(fields).toString()
});
// Load the same swap helper that precedes the serializer in the browser bundle.
for(const path of ['worker/lookup-text.js','worker/party-gear-swap.js'])vm.runInContext(await readFile(path,'utf8'),context);
vm.runInContext(serializer,context);
const saved=vm.runInContext('partyUrl()',context);
assert.equal(saved.searchParams.get('unit'),'UN_PRS5_P_QUNT');
assert.equal(saved.searchParams.get('p2-unit'),'UN_LW_P_IBRA');
assert.equal(saved.searchParams.get('p3-unit'),'UN_LW_P_PHBE');
assert.equal(saved.searchParams.get('card1'),fields.card1,'other formation settings survive');
vm.runInContext(source.slice(source.indexOf('  const vcFormationKey='),source.indexOf('  const activeFilters=')),context);
const legacy=vm.runInContext('vcFormation()',context);
assert.deepEqual([...legacy.units],['Queen (TEST)','Ibara','Phoebe']);

const {default:worker}=await import('../dist/server/index.js');
const DB={prepare(){return{bind(){return this;},async first(){return null;}};},async batch(rows){return rows.map(()=>({results:[]}));}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
const formation=await (await get('/party-formation'+saved.search)).text();
const choices=JSON.parse(formation.match(/data-party-choice-data>([^<]+)</)[1]);
assert.ok(choices.units.some(row=>row[0]==='UN_PRS5_P_QUNT'&&row[1]==='Queen (TEST)'));
assert.ok(choices.units.some(row=>row[0]==='UN_LW_P_PHBE'&&row[1]==='Phoebe'));
assert.match(formation,/<datalist id="team-units"><\/datalist>/,'the source index does not eagerly create unit options');
const query=units=>{
  const params=new URLSearchParams({'vc-fit':'team','vc-mode':'2','vc-feature':'mag',view:'results',q:'Two Dancing on a Holy Night'});
  for(const value of units)params.append('vc-unit',value);
  return '/vision-cards?'+params;
};
const canonical=await (await get(query(['UN_PRS5_P_QUNT','UN_LW_P_IBRA','UN_LW_P_PHBE']))).json();
for(const team of [[...legacy.units],['un-prs5-p-qunt','Ibara [UN_LW_P_IBRA]','Phoebe']]){
  const result=await (await get(query(team))).json();
  assert.equal(result.fitLabel,canonical.fitLabel);
  assert.match(result.fitLabel,/Current Formation · Arena · Queen \(TEST\), Ibara, Phoebe/);
  assert.match(result.html,/\+70%|70%/);
  assert.equal(result.html,canonical.html,'old, mixed, and canonical drafts yield the same cards');
}
const missing=await (await get(query(['Que','not a real unit']))).json();
assert.match(missing.html,/No Formation loaded/,'never guess a partial display name');
console.log('Formation display-name drafts survive navigation and match catalog team filters identically to canonical IDs.');
