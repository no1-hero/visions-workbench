import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const bundle=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker,tableData}=await import('data:text/javascript;base64,'+
  Buffer.from(bundle+'\nexport {tableData};').toString('base64'));
const db={prepare(){return{bind(){return this},async first(){return null},async all(){return{results:[]}}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const [units,abilities]=await Promise.all(['units','abilities'].map(tableData));
const get=async slug=>{
  const response=await worker.fetch(new Request('https://workshop.test/pages/'+slug),{DB:db});
  assert.equal(response.status,200,slug);
  const html=await response.text();
  const start=html.indexOf('id="report-master-ability-enhancements"');
  assert.ok(start>=0,slug+' common mastery section');
  return html.slice(start,html.indexOf('</section>',start));
};
const rank=(source,n)=>{
  const match=source.indexOf('data-mastery-rank="'+n+'">');
  assert.ok(match>=0,'MA'+n+' present');
  const end=source.indexOf('data-mastery-rank="',match+25);
  return source.slice(match,end<0?undefined:end);
};
const laneOrder=source=>[...source.matchAll(/data-mastery-lane="([^"]+)"/g)].map(m=>m[1]);
let checked=0,ranks=0;
for(const unit of Object.values(units)){
  const slug=unit.id.toLowerCase().replaceAll('_','-'), ids=unit.masteryAbilityIds??[];
  const html=await get(slug);
  assert.deepEqual([...html.matchAll(/data-mastery-rank="(\d+)"/g)].map(m=>Number(m[1])),ids.map((_,i)=>i+1).reverse(),slug);
  for(const [i,id] of ids.entries()){
    const record=abilities[unit.resolvedAbilityIds?.[id]||id]||abilities[id];
    const panel=rank(html,i+1);
    assert.ok(record,slug+' resolves to a real ability');
    assert.deepEqual(laneOrder(panel),['party','self','conditional'].filter(k=>laneOrder(panel).includes(k)),slug+' MA'+(i+1)+' ordered lanes');
    if(record.data.replace?.length)assert.match(panel,/data-mastery-scope="Ability upgrades"/,slug+' real upgrade mapping retained');
    if(!record.data.replace?.length)assert.doesNotMatch(panel,/data-mastery-scope="Ability upgrades"/,slug+' no fabricated upgrade');
    if(record.description)assert.match(panel,/data-archive-ability-description/,slug+' keeps game wording');
    if(record.data.target===0)assert.doesNotMatch(panel,/data-mastery-lane="party"/,slug+' self-only skill is not an elemental grant');
    ranks++;
  }
  checked++;
}
const camillo=rank(await get('un-lw-p-cmlo'),3);
assert.deepEqual(laneOrder(camillo),['party','self','conditional']);
assert.match(camillo,/Quest only[^<]*Before damage[^<]*Target[\s\S]*Pierce Res/,'MA3 triggered archive grant retained');
const tifa=await get('un-ff7-p-tifa');
assert.match(rank(tifa,1),/Wind allies[\s\S]*DEF \+5/);
assert.match(rank(tifa,2),/Wind allies[\s\S]*DEF \+15/);
assert.doesNotMatch(tifa,/data-mastery-rank="3"/);
const gladiolus=rank(await get('un-ff15-p-glds'),2);
assert.match(gladiolus,/data-mastery-scope="Fire allies"[\s\S]*data-mastery-scope="Allies"/);
assert.match(gladiolus,/Ability upgrades[\s\S]*Impulse/);
const noctis=rank(await get('un-ff15-p-nctt'),2);
assert.match(noctis,/data-mastery-scope="Allies"/);
assert.doesNotMatch(noctis,/data-mastery-scope="Earth allies"/);
console.log('Verified',checked,'dossiers and',ranks,'linked game ranks, separated by real targets, upgrades, and gates.');
