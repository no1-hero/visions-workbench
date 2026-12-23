import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
const src=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker,tableData,storedMastery}=await import(
  'data:text/javascript;base64,'+Buffer.from(src+'\nexport {tableData,storedMastery};').toString('base64'));
const [units,skills,effects,links,pages]=await Promise.all(['units','abilities','effects','mastery-links','unit-pages'].map(tableData));
const DB={prepare(){return{bind(){return this;},async first(){return null;}};},async batch(a){return a.map(()=>({results:[]}));}};
const flat=html=>html.replace(/<[^>]+>/g,' ').replace(/&#39;|&apos;|’/g,"'").replace(/&amp;/g,'&')
  .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/\s+/g,' ').trim();
const words=text=>text.replace(/’/g,"'").toLowerCase();
const hpBoundaries=text=>[...text.matchAll(/(?:hp (?:falls|drops|is) (below|to)?\s*(\d+)%\s*(or below|or above)?|(?:at |when )?(below)\s*(\d+)% hp)/gi)]
  .flatMap(m=>m[3]==='or above'?[]:m[4]?[{value:+m[5],inclusive:false}]:m[1]||m[3]?[{value:+m[2],inclusive:!!m[3]}]:[]);
const hasBoundary=(text,check)=>hpBoundaries(text).some(x=>x.value===check.value&&x.inclusive===check.inclusive);
const koLanes=text=>{
  const t=words(text), modes=[];
  if(/(?:when (?:an? |the )?|on )ally(?: is)? ko|\bally is ko'd\b/.test(t))modes.push('ally KO');
  if(/(?:when (?:an? |the )?|on )enemy(?: is)? ko|\benemy is ko'd\b/.test(t))modes.push('enemy KO');
  if(/\b(?:when (?:self|caster) is ko|on self ko)/.test(t))modes.push('self KO');
  return modes;
};
function comparison(archive,rendered){
  const issues=[];
  if(/\b(?:below|or below)\b/.test(archive.toLowerCase()))
    for(const b of hpBoundaries(archive)) if(!hasBoundary(rendered,b))issues.push('HP '+b.value+'% '+(b.inclusive?'inclusive':'strict'));
  for(const trigger of koLanes(archive)) if(!koLanes(rendered).includes(trigger))issues.push(trigger);
  if(/after reviving via Reraise/i.test(archive)&&!/after reviving via Reraise/i.test(rendered))issues.push('Reraise timing');
  if(/when the condition is met/i.test(rendered))issues.push('placeholder condition');
  if(/\b9999\b/.test(rendered)&&!/(?:\+9999|9,999)/.test(archive))issues.push('possible sentinel leakage');
  const timing=[
    ['battle-start timing',/(?:at|from) (?:the )?(?:start of battle|battle start)|commencement of battle/i],
    ['pre-damage timing',/before (?:attacking|damage|dealing damage)/i],
    ['critical-hit timing',/on (?:a )?Critical Hit/i],
    ['on-hit timing',/on hit|on successful attacks/i],
    ['damage-taken timing',/(?:after|while) taking (?:\w+ )?damage/i],
  ];
  for(const [label,pattern] of timing)if(pattern.test(archive)&&!pattern.test(rendered))issues.push(label);
  return [...new Set(issues)];
}
// Independent negative and positive fixtures: catch lost triggers, the other
// side of the threshold, a mistaken actor, and no false hit on ally max HP.
assert.deepEqual(comparison('When HP falls below 10% from taking damage', 'When HP falls to 10% or below from taking damage'),['HP 10% strict']);
assert.deepEqual(comparison('When HP falls to 10% or below upon taking damage', 'When HP falls below 10%'),['HP 10% inclusive']);
assert.deepEqual(comparison("When an ally is KO’d, restores own HP.", "On enemy KO: restores HP."),['ally KO']);
assert.deepEqual(comparison('Grants Quicken after reviving via Reraise', 'Grants Quicken when the condition is met.'),['Reraise timing','placeholder condition']);
assert.deepEqual(comparison("Lightning Unit Allies’ Max HP +10%. When HP falls below 50% when taking damage", "When HP falls below 50% from taking damage."),[]);
assert.deepEqual(comparison('Raises AGI when HP is 50% or above', 'Raises AGI when HP is 50% or above'),[]);
assert.deepEqual(comparison('Lowers DEF before attacking.', 'Lowers DEF on hit.'),['pre-damage timing']);
assert.deepEqual(comparison('Raises AGI at the start of battle.', 'Raises AGI.'),['battle-start timing']);
const counts={units:Object.keys(units).length,archiveRanks:0,liveDossiers:0,notUnitPages:0,masteryBlocks:0,withoutMastery:0,archiveFallbacks:0};
const rawLinks=new Map(), audit=[];
for(const unit of Object.values(units)){
  const ids=unit.masteryAbilityIds||[];
  const id=unit.id,slug=id.toLowerCase().replaceAll('_','-');
  for(const rank of ids){
    const ability=skills[unit.resolvedAbilityIds?.[rank]||rank]||skills[rank];
    if(!ability)continue;
    counts.archiveRanks++;
    for(const buffId of Object.values(ability.effectIds||{}).flat()){
      const d=effects[buffId]?.data||{};
      for(const key of Object.keys(d).filter(x=>/^type\d+$/.test(x))){
        const linked=d['id'+key.slice(4)];
        if(linked){
          const type=d[key], old=rawLinks.get(type)||{linked:0,missing:0};
          old.linked++; if(!effects[linked]&&!skills[linked]&&!links.distance?.[linked]&&!links.triggered?.[linked]&&!links.linkedBuffs?.[linked])old.missing++;
          rawLinks.set(type,old);
        }
      }
    }
  }
  const res=await worker.fetch(new Request('https://workshop.test/pages/'+slug),{DB});
  if(res.status!==200){counts.notUnitPages++;continue;}
  const html=await res.text();counts.liveDossiers++;
  const m=html.match(/<section\b[^>]*\bid="report-master-ability-enhancements"[^>]*>([\s\S]*?)<\/section>/);
  if(!ids.length){counts.withoutMastery++;continue;}
  if(!m){audit.push({unit:unit.name,id,flags:['missing mastery section']});continue;}
  // Dossiers now render source prose and expandable detail siblings. Match
  // the semantic prose marker, not the previous nesting of closing divs.
  const panel=m[1].match(/<p\b[^>]*\bdata-archive-ability-description\b[^>]*>([\s\S]*?)<\/p>/)
    ?? m[1].match(/<div class="ability-description">([\s\S]*?)<\/div>/);
  if(!panel||!flat(panel[1])){audit.push({unit:unit.name,id,flags:['missing mastery text']});continue;}
  counts.masteryBlocks++;
  const rendered=flat(panel[1]);
  const archive=skills[unit.resolvedAbilityIds?.[ids.at(-1)]||ids.at(-1)]?.description||'';
  if(/archive description/i.test(rendered))counts.archiveFallbacks++;
  const flags=comparison(archive,rendered);
  if(flags.length)audit.push({unit:unit.name,id,flags,archive,rendered});
}
const result={counts,audit,rawLinks:Object.fromEntries(rawLinks)};
assert.equal(counts.liveDossiers,counts.units,'archive unit route coverage');
assert.equal(counts.masteryBlocks+counts.withoutMastery,counts.liveDossiers,'a missing or renamed section must not silently pass');
const destination=process.argv.slice(2).find(arg=>!arg.startsWith('--'));
if(destination) await writeFile(destination,JSON.stringify(result,null,2));
console.log(JSON.stringify({counts,flags:audit.map(({unit,id,flags})=>({unit,id,flags})),rawLinks:result.rawLinks},null,2));
if(process.argv.includes('--enforce'))assert.deepEqual(audit.map(({unit,flags})=>({unit,flags})),[]);
