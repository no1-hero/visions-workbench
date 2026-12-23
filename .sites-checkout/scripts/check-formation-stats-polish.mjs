import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const read=path=>readFile(new URL('../worker/'+path,import.meta.url),'utf8');
const permanent=await read('party-permanent-stats.js');
const builder=await read('team-builder.js');
const css=await read('style.css');
const source=permanent.slice(permanent.indexOf('const isPermanentBasicSource'),permanent.indexOf('\n}',permanent.indexOf('function renderPermanentSourceBreakdown'))+2);
const overview=builder.slice(builder.indexOf('function renderPartyPermanentOverview'),builder.indexOf('const elderRankMixed'));
const sandbox={e:x=>String(x),visiblePartyCombatStat:()=>true,permanentCombatLabels:{'def-pen':'DEF Piercing Rate','slash-pen':'Slash Attack Res Piercing Rate','strike-pen':'Strike Attack Res Piercing Rate'},permanentResLabels:{},permanentAilmentLabels:{},permanentSheetExtraLabels:{},statLabels:{},permanentJobBaseline:()=>({delta:{}}),partyPenetrationLabels:new Map(),formationTypePenetrations:new Set(['slash-pen','pierce-pen','strike-pen','missile-pen','magic-pen'])};
const icons=builder.slice(builder.indexOf('const formationStatIcons='),builder.indexOf('function renderPartyFormationCard'));
const render=runInNewContext(icons+'\n'+source+'\n'+overview+'\nrenderPartyPermanentOverview',sandbox);
const stats=[
  ['def-pen',72,'combat'],
  ['slash-pen',62,'combat'],
  ['strike-pen',40,'combat'],
  ['asl',12,'resistance']
].map(([key,value,group])=>({key,value,group,status:'verified',sources:[]}));
const html=render({stats,modifiers:[
  {name:'Critical Damage',amount:'+10',source:'Truststone perk · S'},
  {name:'Critical Dmg',amount:'+2%',source:'Vision Mastery · As Told by the Stars'}
]}, {}, new Set(), []);
for(const [key,band] of [['def-pen','high'],['slash-pen','high'],['strike-pen','mid']]) {
  const row=html.match(new RegExp('data-stat-detail-row="'+key+'"(.*?)</tr>'))?.[1];
  assert.match(row??'',new RegExp('data-penetration-band="'+band+'"'));
}
assert.doesNotMatch(html.match(/data-stat-detail-row="asl"(.*?)<\/tr>/)?.[1]??'',/data-penetration-band/);
assert.match(css,/data-penetration-band="high"\] \.party-res-fill\{fill:#9ac786\}/);
assert.equal((html.match(/<dt>Critical Dmg<\/dt>/g)||[]).length,1);
assert.match(html,/<dt>Critical Dmg<\/dt><dd><ul><li><b>\+10<\/b><small>Truststone perk · S<\/small><\/li><li><b>\+2%<\/b><small>Vision Mastery · As Told by the Stars<\/small>/);
console.log('Higher penetration uses the high color band; grouped modifiers keep exact amounts and sources.');
