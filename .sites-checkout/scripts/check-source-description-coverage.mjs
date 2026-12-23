import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const bundle=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const exports='\nexport {tableData,sourceAbilityReport,narrationDescription,esperEvocation,abilityDamageModifier,profileSections,roster,unitProfiles,groupFor,isTestVariant,isCustomRosterUnit,omittedFromUnitBrowser};';
const {tableData,sourceAbilityReport,narrationDescription,esperEvocation,abilityDamageModifier,profileSections,roster,unitProfiles,groupFor,isTestVariant,isCustomRosterUnit,omittedFromUnitBrowser}=await import(
  'data:text/javascript;base64,'+Buffer.from(bundle+exports).toString('base64'));
const [units,skills,effects,links,gear,cards,rules]=await Promise.all(
  ['units','abilities','effects','mastery-links','equipment','vision-cards','team-rules'].map(tableData));
const scopes={
  unit:[...new Set(Object.values(units).flatMap(unit=>[...unit.abilityIds,...Object.values(unit.resolvedAbilityIds),...unit.masteryAbilityIds]))],
  equipment:[...new Set(Object.values(gear).filter(item=>!item.displayModelOnly).flatMap(item=>item.abilityIds))],
  visionCards:[...new Set(Object.values(cards).flatMap(item=>item.abilityIds))],
  espers:[...new Set(Object.values(rules.espers).map(esper=>esperEvocation(esper)?.id).filter(Boolean))]
};
const sizes={};
for(const [scope,ids] of Object.entries(scopes)){
  const tally={records:ids.length,descriptions:0,withVerifiedValues:0,stillHasPlaceholderText:0};
  for(const id of ids){
    const skill=skills[id];
    // Source selection can intentionally omit no-op records without public prose.
    if(!skill?.description?.trim())continue;
    tally.descriptions++;
    const report=sourceAbilityReport(skill,skills,effects,links);
    const lines=narrationDescription(report,[['Effects',skill.description]]);
    const text=lines.map(r=>r.text).join(' ');
    assert.ok(text,id);
    if(/\([+−-]\d+(?:\.\d+)?%?\)|\d+% modifier|restores \d+% of max HP/.test(text))tally.withVerifiedValues++;
    if(/\b(?:a set percentage|(?:Dmg|HP|damage) \((?:Max|X{0,3}[SLM])\))/i.test(text))tally.stillHasPlaceholderText++;
    if(scope==='espers')assert.equal(report.damageModifier,abilityDamageModifier(skill.data),id);
  }
  sizes[scope]=tally;
}
assert.equal(Object.keys(units).length,369);
assert.equal(scopes.espers.length,81);
assert.ok(scopes.espers.every(id=>skills[id]));
for(const id of ['SK_LW_LAN_P_1_AILN','SK_LW_LAN_P_1_AILT']){
  const record=skills[id],report=sourceAbilityReport(record,skills,effects,links);
  assert.deepEqual(report.descriptionLinks,{distance:[{min:2,max:5,percent:6,types:[364,365]}],restoreHp:[70]});
  const text=narrationDescription(report,[['Effects',record.description]]).map(x=>x.text).join(' ');
  assert.match(text,/ATK \(\+24%\).*Critical Hit Rate \(\+25\).*6% rate, 2–5 panels.*restores 70% of max HP \(once\)/);
}
const profiles=await tableData('unit-pages');
const browserTotals={standard:{pages:0,reports:0,linked:0,verifiedDisplayValues:0},custom:{pages:0,reports:0,linked:0,verifiedDisplayValues:0}};
const missing=new Map();
const missingModifiers=[];
for(const page of roster){
  if(omittedFromUnitBrowser.has(page.slug))continue;
  const current=browserTotals[isCustomRosterUnit(page)?'custom':'standard'];
  const profile=unitProfiles[page.slug]||profiles[page.slug];
  assert.ok(profile,page.slug);
  current.pages++;
  await profileSections(profile,Boolean(groupFor(page))||isTestVariant(page),page.slug,'','','','',(entry,markup)=>{
    if(!entry.ability?.name)return;
    current.reports++;
    const report=entry.ability.gameEffects;
    if(report){
      current.linked++;
      if(/(?:\([+−-]\d+(?:\.\d+)?%?\)|\d+% modifier|restores \d+% of max HP)/.test(markup))current.verifiedDisplayValues++;
      if(report.damageModifier!=null&&!new RegExp('(?:Base damage modifier: '+report.damageModifier+'%|'+report.damageModifier+'%(?: modifier| damage modifier|<))').test(markup))missingModifiers.push([page.slug,entry.ability.name,report.damageModifier,report.abilityId]);
    } else if(/ability-description-copy/.test(markup)){
      const label=entry.ability.name;
      missing.set(label,(missing.get(label)||0)+1);
    }
  });
}
assert.equal(browserTotals.standard.pages+browserTotals.custom.pages,368);
assert.ok(browserTotals.standard.verifiedDisplayValues>0&&browserTotals.custom.verifiedDisplayValues>0);
assert.deepEqual(missingModifiers,[], 'Archive-backed damage modifiers must be visible in either browser');
assert.equal(missing.size,0,'Unit reports with prose must have matching ability records');
console.log(JSON.stringify({units:Object.keys(units).length,scope:sizes,rendered:browserTotals,
  missingModifiers,unmatchedReportNames:[...missing].sort((a,b)=>b[1]-a[1]).slice(0,15)},null,2));
