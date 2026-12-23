import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const code=await readFile('dist/server/index.js','utf8');
const {default:worker,tableData,archiveAbilityValues,abilityDescriptionBlock}=await import('data:text/javascript;base64,'+
  Buffer.from(code+'\nexport {tableData,archiveAbilityValues,abilityDescriptionBlock};').toString('base64'));
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(q){return q.map(()=>({results:[]}))}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
const [skills,effects,links]=await Promise.all(['abilities','effects','mastery-links'].map(tableData));
const entries=Object.values(skills).filter(s=>/^SK_LW_FINA_01|^SK_LW_RYER/i.test(s.id)&&s.data?.count>0);
const records=entries.flatMap(s=>archiveAbilityValues(s,skills,effects,links,false));
assert.ok(records.some(row=>row.label==='MAG'&&row.value==='+40%'&&row.turns===4),'Enfer Wall numeric MAG');
assert.ok(records.some(row=>row.value==='−30%'||row.value==='−30'),'verified direct imperil');
const fmt=abilityDescriptionBlock({abilityId:'SK_FIX',archiveDescription:'Before attacking, lowers DEF.',archiveValues:[
  {scope:'Before damage · Target',label:'DEF',value:'−30',turns:3,kind:'imperil'},
  {scope:'On hit · Target',label:'Poison',value:'25% base chance',turns:3,kind:'status'}
]});
assert.match(fmt,/<strong class="ability-timing">Before attacking<\/strong>, lowers DEF\.<\/p><\/div><\/div><section[^>]*aria-label="Ability effects"/);
assert.match(fmt,/<span>DEF<\/span> <strong>−30<\/strong> <small>3 turns<\/small>/);
assert.match(fmt,/<span>Poison<\/span> <strong>25% base chance<\/strong> <small>3 turns<\/small>/);
assert.match(abilityDescriptionBlock(null,[['Effects','do not show this as verified']],false,'','',true,true),/Archive description unavailable/);
assert.doesNotMatch(abilityDescriptionBlock(null,[['Effects','do not show this as verified']],false,'','',true,true),/do not show this/);
const html=await (await get('/pages/un-lw-p-fina-01')).text();
assert.match(html,/data-archive-ability-description/);
assert.match(html,/Ability Effects/);
assert.match(html,/<span>MAG<\/span> <strong>\+40%/);
assert.match(html,/<span>SPR Piercing Rate<\/span> <strong>\+20/);
assert.match(html,/archive\.archive-ability-effects-v2.css/);
console.log('Verified ordered archive prose and numeric effect chips, Dark Fina archive stats, and unavailable-text handling.');
