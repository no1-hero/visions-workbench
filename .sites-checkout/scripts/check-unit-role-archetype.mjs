import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile('dist/server/index.js','utf8');
const {default:worker,tableData,unitKitDeclaration,formationKitProfile}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {tableData,unitKitDeclaration,formationKitProfile};').toString('base64'));
const data=await Promise.all(['units','abilities','effects'].map(tableData));
const [units,skills,effects]=data;
const counts={dps:0,healer:0,tank:0,unclassified:0};
for(const unit of Object.values(units)){
 const identity=unitKitDeclaration(unit,skills,effects);
 counts[identity.role||'unclassified']++;
 assert.equal(Boolean(identity.role),Boolean(identity.archetype),unit.id);
 assert.equal(formationKitProfile({items:{unit}},skills,effects).role,identity.role,unit.id);
 for(const subjob of unit.jobs||[]){
   assert.equal(formationKitProfile({items:{unit},combat:{subjob}},skills,effects).role,identity.role,unit.id+' '+subjob.id);
 }
}
assert.ok(counts.dps>1&&counts.healer>1&&counts.tank>1);
assert.deepEqual(unitKitDeclaration(undefined,skills,effects,'unconfirmed-custom-id'),{role:'',archetype:'',basis:'unclassified'});
console.log(Object.keys(units).length+' archive unit identities: '+JSON.stringify(counts));
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=async path=>{
   const r=await worker.fetch(new Request('https://workshop.test'+path),{DB});
   assert.equal(r.status,200,path);return r.text();
};
const credit='<footer class="workshop-source-credit" data-workshop-source-credit>Credits: WotV-Calc &amp; Bismark</footer>';
for(const [slug,role,archetype] of [['un-nier-p-n2tb','DPS','Evasive Frontline Attacker'],['un-ff5-p-lena','Healer','Healing Support'],['un-lw-p-enbt','Tank','Hate Tank'],['un-hk-p-horn','DPS','Mobile Frontline Breaker'],['un-fmam-p-brdl','DPS','Buff-Based Tempo DPS']]){
  const html=await get('/pages/'+slug);
  const info=html.match(/<section[^>]*id="report-unit-details"[^>]*>(.*?)<\/section>/s)?.[1]||
    html.match(/<section[^>]*><h2>(?:<span[^>]*>[^<]*<\/span>)*\s*Unit Info<\/h2>(.*?)<\/section>/s)?.[1];
  assert.ok(info,slug);
  assert.match(info,new RegExp('<dt>Role</dt><dd>'+role+'</dd>'),slug);
  assert.match(info,new RegExp('<dt>Archetype</dt><dd>'+archetype+'</dd>'),slug);
  assert.equal(html.split(credit).length,2,slug);
  assert.doesNotMatch(html.replace(credit,''),/wotv-calc\.com|WOTV-CALC (?:GL|JP|dates)/i);
}
for(const path of ['/', '/units', '/vision-cards', '/map-browser', '/materia', '/party-formation', '/unit-builder?style=calc','/changelog','/balance-handoff']){
  const html=await get(path);
  assert.equal(html.split(credit).length,2,path);
  assert.doesNotMatch(html.replace(credit,'').replaceAll('WotV Calc mode',''),/https?:\/\/wotv-calc\.com|\bWOTV-CALC\b/i,path);
  if(path==='/party-formation')assert.match(html,/data-party-style="calc"[^>]*>WotV Calc mode/);
  if(path.startsWith('/unit-builder?'))assert.match(html,/aria-current="true">WotV Calc mode/);
}
console.log('Dossier Role/Archetype inside Unit Info; source credit once across major routes, preserved builder mode.');
