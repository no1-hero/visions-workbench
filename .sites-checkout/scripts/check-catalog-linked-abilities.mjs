import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
let source=readFileSync(new URL('../dist/server/index.js', import.meta.url),'utf8');
// Optional overlay on the previous dist: useful for checking these focused source edits without building every asset.
if(process.env.CATALOG_TEST_SOURCE_OVERLAY==='1'){
  const {execFileSync}=await import('node:child_process');
  for(const path of ['worker/design-api.js','worker/library.js','worker/equipment-search.js','worker/effects-guide.js']){
    const previous=execFileSync('git',['show','HEAD:'+path],{encoding:'utf8'});
    const next=readFileSync(path,'utf8');
    if(source.includes(previous))source=source.replace(previous,()=>next);
    else assert.ok(source.includes(next),path+' overlay source did not match the bundle');
  }
}
const dir=mkdtempSync(join(tmpdir(),'workshop-linked-'));
const modulePath=join(dir,'worker.mjs');
writeFileSync(modulePath,source);
const {default:worker}=await import(pathToFileURL(modulePath));
rmSync(dir,{recursive:true,force:true});
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(tasks){return tasks.map(()=>({results:[]}))}};
const get=async path=>{
  const response=await worker.fetch(new Request('https://workshop.test'+path),{DB});
  assert.equal(response.status,200,path);
  return response.text();
};
const fists=await get('/equipment/AF_LW_FIS_013_6');
const recorded=fists.split('<h2>Recorded effects</h2>')[1]?.split('</section>')[0]||'';
for(const text of ['Eurel','Reaction Block Rate','Accuracy Rate','CT Up (S)','Below 20% HP'])assert.ok(recorded.includes(text),text);
assert.doesNotMatch(fists,/No verified effect description is available|<h3>Strike ATK \+15<\/h3>/);
const cura=await get('/equipment/AF_LW_ROD_004');
assert.match(cura,/<h2>Active abilities<\/h2>[\s\S]*Cura[\s\S]*Recovers HP[\s\S]*<h4>Targeting<\/h4>/);
const ruin=await get('/vision-cards/VC_LW_SCAL');
assert.match(ruin,/<h2>Active abilities<\/h2>[\s\S]*Ruinja[\s\S]*Non-Elemental Dmg[\s\S]*<h4>Targeting<\/h4>/);
const madeen=await get('/espers/UN_LW_S_MDEN');
assert.match(madeen,/Evocation Magic[\s\S]*Chaos Wave[\s\S]*removes Boost/);
console.log('Compact catalog ability reports: Fistguard restrictions and CT, no redundant stat card, preserved equipment/VC actions and Esper evocation.');
