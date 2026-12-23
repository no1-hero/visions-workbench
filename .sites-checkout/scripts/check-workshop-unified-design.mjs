import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const raw=await readFile('dist/server/index.js');
const w=(await import('data:text/javascript;base64,'+Buffer.from(raw).toString('base64'))).default;
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
async function get(path){const r=await w.fetch(new Request('https://workshop.test'+path),{DB});assert.equal(r.status,200,path);return r.text();}
const ref=['/vision-cards','/equipment','/espers','/cosmetics','/materia','/effects-guide'];
const other=['/','/units','/party-formation','/damage-calculator','/matchup-lab','/map-browser','/rework-tracker','/wbel','/wbel/units','/wbel/formation','/wbel/draft','/wbel/organizer'];
const html=new Map();
for(const route of [...ref,...other]){
  html.set(route,await get(route));
  assert.match(html.get(route),/href="\/workshop-unified\.v1\.css"/,route);
  assert.match(html.get(route),/workshop-shell workshop-unified/,route);
}
for(const route of ref){
  const body=html.get(route);
  assert.match(body,/workshop-reference-heading/,route);
  assert.match(body,/reference-catalog-filters workshop-filter-panel/,route);
  assert.match(body,/data-roster-count/,route);
}
const effects=JSON.parse(await get('/effects-guide?q=Poison&view=results')).html;
assert.match(effects,/ailment-poison\.webp[\s\S]*effect-guide-summary[\s\S]*effect-guide-record-tags/);
assert.match(effects,/Full ability descriptions/);
const empty=JSON.parse(await get('/effects-guide?q=zzzi123xyz&view=results')).html;
assert.match(empty,/No effects match/);
for(const [path,next,previous] of [
  ['/party-formation','/damage-calculator',''],
  ['/damage-calculator','/matchup-lab','/party-formation'],
  ['/matchup-lab','','/damage-calculator']
]){
  const body=html.get(path);
  if(previous)assert.ok(body.indexOf('href="'+previous+'" data-workshop-tool-link data-direction="previous"')>=0);
  if(next)assert.ok(body.indexOf('href="'+next+'" data-workshop-tool-link data-direction="next"')>body.indexOf('class="workshop-jump"'));
}
assert.match(html.get('/wbel'),/workshop-workflow-grid[\s\S]*Open draft room[\s\S]*Build a WBEL team[\s\S]*Organizer tools/);
assert.match(html.get('/wbel/units'),/href="\/wbel\/draft"/);
assert.match(html.get('/wbel/formation'),/data-formation-size="3"/);
assert.match(await get('/party-formation?mode=1&unit=UN_FF6_P_CLES&p2-unit=UN_LW_P_IBRA&p3-unit=UN_VKPF_P_LZRD&p4-unit=UN_FF9_P_ZDAN&p5-unit=UN_FFT_P_MSTD'),/data-formation-size="5"[\s\S]*data-party-member="5"/);
for(const route of ['/art/workshop-wbel-draft.svg','/art/workshop-wbel-verify.svg'])assert.match(await get(route),/<svg/);
const css=await get('/workshop-unified.v1.css');
assert.match(css,/:focus-visible/);assert.match(css,/@media\(max-width:680px\)/);
console.log('Unified shell verified on 18 entry routes. Filter counts, empty effects, game icons, build navigation, and 3/5 slot modes remain available.');
