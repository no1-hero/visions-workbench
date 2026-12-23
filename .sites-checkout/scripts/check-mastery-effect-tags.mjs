import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
const get=async url=>{
  const result=await worker.fetch(new Request('https://workshop.test'+url),{DB});
  assert.equal(result.status,200,url);
  return result;
};
const reportMarkup=html=>html.split('class="ability-description-copy mastery-effect-report">')[1]?.split('</div></div>')[0]||'';
const group=(html,scope)=>html.split('data-mastery-scope="'+scope+'">')[1]?.split('<div class="mastery-effect-group"')[0];
for(const [slug,element,expectation] of [
  ['un-lw-p-strn-10','Light','MAG +20%'],
  ['un-lw-p-mont-10','Wind','Area Attack Res Piercing Rate +20'],
  ['un-ff15-p-ncts','Earth','DEF Piercing Rate +25'],
  ['un-lw-p-bell','Fire','Area Attack Res +10']
]){
  const html=reportMarkup(await (await get('/pages/'+slug)).text());
  const elementGroup=group(html,element+' allies');
  assert.ok(elementGroup?.includes('/art/'+element.toLowerCase()+'_32.webp'),slug);
  assert.match(elementGroup,/class="attack-tag tag-stat"[^>]*>Max HP \+10%<\/span>/,slug);
  assert.ok(elementGroup.includes(element+' Attack +15'),slug);
  const self=group(html,'Self');
  assert.ok(self?.includes(expectation),slug);
  assert.ok(!self.includes('tag-element'),slug);
  assert.match(self,/<h5><span class="attack-tag tag-scope"[^>]*>Self<\/span><\/h5>/,slug);
  const api=await (await get('/api/v1/mastery-abilities/'+slug)).json();
  assert.equal(api.latest.groups.find(g=>g.scope===element+' allies').audienceElement,['Fire','Ice','Wind','Earth','Lightning','Water','Light','Dark'].indexOf(element)+1);
  if(element==='Light')assert.match(group(html,'Proximity-based'),/Physical Proximity Res[\s\S]*5% rate · 2–6 panels[\s\S]*Magic Proximity Res/);
}
const noctis=reportMarkup(await (await get('/pages/un-ff15-p-nctt')).text());
assert.ok(group(noctis,'Allies')?.includes('All Elemental Attack +10'));
assert.match(group(noctis,'Allies'),/class="attack-tag tag-scope"[^>]*>Allies<\/span>/);
assert.doesNotMatch(noctis,/tag-element|earth_32\.webp/,'do not add Earth to an unrestricted Master Ability');
assert.ok(group(noctis,'Ability upgrades')?.includes('Armiger Assault'));
const gladiolus=reportMarkup(await (await get('/pages/un-ff15-p-glds')).text());
assert.match(group(gladiolus,'Fire allies'),/fire_32\.webp/);
assert.doesNotMatch(group(gladiolus,'Allies'),/tag-element/);
assert.match(await (await get('/archive.css')).text(),/\.mastery-effect-grid\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
console.log('Master Abilities use three-column archived tags; elemental, all-ally and self scopes stay distinct.');
