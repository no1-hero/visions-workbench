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
const html=await (await get('/pages/un-lw-p-strn-10')).text();
assert.match(html,/dossier-style/);
assert.match(html,/<span class="unit-info-cost">Cost 100<\/span>.*Unit Info<\/h2>/);
assert.doesNotMatch(html,/Full ability description/);
assert.match(html,/class="unit-identity-weapon"><span class="job-group-icon" aria-hidden="true"[^>]*><img[^>]*job-group-lan\.webp"><\/span><span>Spear<\/span>/);
assert.deepEqual([...html.matchAll(/data-dossier-stat="([^"]+)"/g)].map(m=>m[1]),['hp','spd','mp','dex','ap','luk','atk','mov','mag','jmp','def','hit','mnd','avd','uar','aar']);
assert.match(html,/data-dossier-stat="spd"><dt>AGI<\/dt><dd>59<\/dd>/);
assert.match(html,/data-dossier-stat="uar"><dt [^>]*>UNIT RES<\/dt><dd>\+32<\/dd>/);
const dream=html.split('class="ability-description-label">Dream Enhancement</h4>')[1]?.split('</p>')[0]||'';
assert.match(dream,/Piercing Rate by 20[\s\S]*Unit Attack Res by 20[\s\S]*wider-area attacks by 20%/);
assert.doesNotMatch(html,/<dt>Reincarnation passive<\/dt>|signature-weapon-panel/);
assert.match(html,/<a href="#report-reaction-abilities">Reactions<\/a><a href="#report-equipment">Equipment<\/a>/);
assert.match(html,/class="client-stats-dialog" id="unit-stats-dialog"/);
for(const slug of ['un-lw-p-mont-10','un-ff15-p-ncts','un-ff15-p-nctt','un-ff13-p-fang','un-lw-p-ailn']){
  const control=await (await get('/pages/'+slug)).text();
  assert.match(control,/dossier-style.*data-dossier-stat=/s,slug);
  assert.match(control,/ability-description-joined/,slug);
  assert.doesNotMatch(control,/mastery-effect-grid/,slug);
  assert.doesNotMatch(control,/<dt>Reincarnation passive<\/dt>|Full ability description/,slug);
  assert.match(control,/class="client-stats-dialog" id="unit-stats-dialog"/,slug);
  if(slug==='un-lw-p-mont-10'){
    assert.match(control,/data-dossier-stat="uar"><dt [^>]*>UNIT RES<\/dt><dd>\+10<\/dd>/);
    assert.match(control,/data-dossier-stat="aar"><dt [^>]*>AREA RES<\/dt><dd>0<\/dd>/);
  }
}
const higanbana=html.split('data-skill-name="Shadow Art: Higanbana"')[1]?.split('</details>')[0]||'';
assert.match(higanbana,/<span class="attack-tag tag-cast"[^>]*>Cast 280<\/span><span class="attack-tag tag-damage"/);
console.log('Formation-style stats, shared effect prose, cast before damage, and one Equipment view and no duplicate description panels in both roster browsers.');

assert.match(dream,/reduces magic damage taken from wider-area attacks by 20%/);
assert.match(html,/Physical Damage Reduction for Wider Attack Area by 30%/);
assert.match(html,/Magic Damage Reduction for Wider Attack Area by 30%/);
