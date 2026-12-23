import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const temp=await mkdtemp(join(tmpdir(),'vc-targeting-'));
try{
  const file=join(temp,'worker.mjs');
  await writeFile(file,await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8')+'\nexport {tableData};');
  const {default:worker,tableData}=await import(pathToFileURL(file));
  const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(q){return q.map(()=>({results:[]}))}};
  const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
  const [cards,skills]=await Promise.all(['vision-cards','abilities'].map(tableData));
  const granting=Object.values(cards).filter(card=>card.abilityIds.some(id=>[7,8].includes(skills[id]?.data?.type)));
  assert.equal(granting.length,21);
  for(const card of granting){
    const raw=await(await get('/vision-cards/'+card.id)).text();
    const section=raw.match(/<section class="article vc-active-abilities" id="active-abilities">([\s\S]*?)(?=<section class="article\b|<\/ul><\/section>)/)?.[1];
    assert.ok(section,card.name);
    assert.match(section,/class="vc-action-targeting"/);
    assert.match(section,card.id==='VC_LW_RAMD'?/exact tile pattern not verified/:/class="ability-tile-grid"/);
    if(card.id==='VC_LW_EXIA_02'){
      assert.match(section,/5 tiles \(diamond\)/);
      assert.match(section,/One tile per target/);
      assert.match(section,/Up to 3/);
    }
    if(card.id==='VC_LW_GRSR_03')assert.match(section,/<dd>Self<\/dd>/);
    if(card.id==='VC_LW_RSNC_02')assert.match(section,/diamond, 2-tile radius/);
  }
  const passive=Object.values(cards).find(card=>!granting.includes(card));
  assert.doesNotMatch(await(await get('/vision-cards/'+passive.id)).text(),/class="article vc-active-abilities"/);
  for(const [id,ability,cue] of [
    ['AF_ARM_F13L_LTNG_1','Ambivalence Seal',/<dd>Self<\/dd>/],
    ['AF_HAT_LW_MDNA_1','Luna Verve',/diamond, 2-tile radius|diamond, 1-tile radius/],
    ['AF_ARM_LW_ROBB_1','Keen Blade',/exact tile pattern not verified/i],
    ['AF_ARM_LW_OBRN_1','Presence of the Dragon',/All enemies on the map/],
    ['AF_ACC_LW_VRHW_1','Sworn Eight',/All enemies on the map/],
    ['AF_LW_ROD_004','Cura',/3 tiles \(diamond\)[\s\S]*?plus, 1-tile radius/],
    ['AF_LW_MAC_009','Curada',/4 tiles \(diamond\)[\s\S]*?One tile per target/],
  ]){
    const page=await(await get('/equipment/'+id)).text();
    const section=page.match(/<section class="article vc-active-abilities" id="active-abilities">([\s\S]*?)(?=<section class="article\b|<\/ul><\/section>)/)?.[1];
    assert.ok(section,id);
    assert.ok(section.includes(ability),id);
    assert.match(section,cue);
  }
  const passiveTmr=await(await get('/equipment/AF_SWO_LW_LILS_1')).text();
  assert.doesNotMatch(passiveTmr,/id="active-abilities"/);
  const equippedTmr=await(await get('/party-formation?unit=UN_FF13_P_LTNG&gear3=AF_ARM_F13L_LTNG_1')).text();
  assert.match(equippedTmr,/targetingLink&quot;:&quot;\/equipment\/AF_ARM_F13L_LTNG_1#active-abilities/);
  const css=await(await get('/archive.vision-action-targeting-v1.css')).text();
  assert.match(css,/\.vc-action-targeting \.ability-targeting\{justify-content:center/);
  const esper=JSON.parse(await readFile(new URL('../worker/esper-catalog.json',import.meta.url),'utf8'));
  const evocations=Object.entries(esper.evocationById);
  assert.equal(evocations.length,81);
  for(const [id,action] of evocations){
    assert.ok(skills[action.id],action.id);
    const page=await(await get('/espers/'+id)).text();
    const section=page.match(/id="evocation-magic">([\s\S]*?)(?=<section class="article\b|<\/main>)/)?.[1];
    assert.match(section||'',/<h4>Targeting<\/h4>/,id);
    if(id==='UN_LW_S_CACT')assert.match(section,/2 tiles \(diamond\)[\s\S]*?One tile per target/);
    if(id==='UN_LW_S_CBCL')assert.match(section,/<dd>Self<\/dd>[\s\S]*?diamond, 2-tile radius/);
    if(id==='UN_LW_S_LVAT_01')assert.match(section,/3 tiles[\s\S]*?exact tile pattern not verified/);
  }
  console.log('21 granted Vision Card actions, verified equipment skills, and all 81 Esper Evocations report recorded targeting.');
}finally{await rm(temp,{recursive:true,force:true});}
