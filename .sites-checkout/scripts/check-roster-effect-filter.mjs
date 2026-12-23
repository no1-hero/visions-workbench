import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const local=name=>new URL(name,import.meta.url);
const from=async names=>{
  for(const name of names)try{return await readFile(local(name),'utf8');}catch(error){if(error.code!=='ENOENT')throw error;}
  throw Error('Could not find '+names.join(' or '));
};
const archive=JSON.parse(await from(['../worker/effects-guide-data.json','./effects-guide-data.json']));
const code=await from(['../worker/roster-effect-filter.js','./roster-effect-filter.js']);
const {rosterEffectFacet}=await import('data:text/javascript;base64,'+Buffer.from('const effectsGuideData='+
  JSON.stringify(archive)+';\nconst effectsGuideArchive=()=>effectsGuideData;\n'+code+'\nexport {rosterEffectFacet};').toString('base64'));
const row=id=>({slug:id.toLowerCase().replaceAll('_','-')});
const rows=archive.unitIds.map(row);
const facet=value=>rosterEffectFacet(rows,new URLSearchParams({effect:value}));
const has=(effect,id)=>{const f=facet(effect);return f.match(row(id)).includes(f.value);};
assert.equal(facet(' hAsTe ').value,facet('beneficial-statuses/haste').value);
assert.equal(facet('beneficial-statuses/haste').inputValue,'Haste');
assert.equal(facet('Fennes Killer').unmatched,false);
assert.equal(has('Float','UN_FF13_P_HOPE'),true,'Hope qualifies through Time Mage subjob Float');
const float=archive.categories.flatMap(([,entries])=>entries).find(([name])=>name==='Float')[6];
const hope=archive.unitIds.indexOf('UN_FF13_P_HOPE');
assert.deepEqual(float.abilities.map(i=>archive.abilityRefs[i]).filter(([, ...units])=>units.includes(hope)).map(([id])=>id),
  ['SK_LW_TIM_S_4'],'The exact archived match is Hope’s subjob, not an item or a name search');
assert.equal(facet('Fennes Killer').options.some(([,label])=>label==='Fennes Killer'),true);
const fennes=archive.categories.flatMap(([,entries])=>entries).find(([name])=>name==='Fennes Killer')[6];
assert.equal(fennes.abilities.length,0);
for(const code of fennes.unitIndices)assert.equal(has('Fennes Killer',archive.unitIds[code]),true);
assert.equal(has('Berserk — Received by the caster','UN_FF5_P_BATZ'),true);
assert.equal(has('Berserk — Innate resistance','UN_FF5_P_BATZ'),true);
assert.equal(has('Berserk — Applied to targets','UN_FF5_P_BATZ'),false);
assert.equal(has('Berserk — Applied to targets','UN_LW_P_MONT_01'),true);
assert.equal(facet('Courage — Conditional application').unmatched,false);
const unknown=facet('Definitely not an effect');
assert.equal(unknown.unmatched,true);
assert.equal(unknown.value,'Definitely not an effect');
assert.equal(rows.some(r=>unknown.match(r).includes(unknown.value)),false);
assert.equal(facet('Bers').unmatched,true,'A partial name is not accepted as proof of one exact effect');
console.log('Exact archived roster effects, board-only effects, distinct statuses, and no-match behavior passed.');
