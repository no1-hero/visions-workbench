import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {partyBuilder,renderPermanentSourceBreakdown}=await import('data:text/javascript;base64,'+
  Buffer.from(src+'\nexport {partyBuilder,renderPermanentSourceBreakdown};').toString('base64'));
const db={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
const html=(await (await partyBuilder(new URL('https://workshop.test/party-formation?view=party-stats&mode=4&vision-mastery=0&unit=UN_LW_P_HYOO&support1=SK_LW_EC_HYOO_C_02B'),db)).json()).html;
const piercingRow=(body,key)=>body.split('data-stat-detail-row="'+key+'"')[1]?.split('</tr>')[0]??'';
const area=piercingRow(html,'area-pen');
assert.match(area,/<details class="stats-row-sources stats-piercing-provenance"><summary><span class="stats-detail-label">[^]*?Area Attack Res Piercing Rate/);
assert.match(area,/Raw standing total<\/dt><dd>40%/);
assert.match(area,/Effective baseline<\/dt><dd>40%/);
assert.match(area,/Master Ability · self<\/span> <b>\+40%/);
assert.doesNotMatch(area,/Extreme Nova/,'The LB must not appear in permanent sources');
assert.match(area,/data-piercing-active hidden/);
const fixture=renderPermanentSourceBreakdown({
 stats:[{key:'slash-pen',value:120,status:'partial',sources:[{source:'Master Ability',value:70},{source:'Equipment',value:50}]}],
 piercingExcluded:{'slash-pen':[{source:'Truststone <note>',value:30,classification:'overlap',reason:'Equipment counts instead'}]}
},{},new Set(['slash-pen']));
const slash=piercingRow(fixture,'slash-pen');
assert.match(slash,/Raw standing total<\/dt><dd>120%/);
assert.match(slash,/Effective baseline<\/dt><dd>100%/);
assert.match(slash,/Not counted in standing total/);
assert.match(slash,/Forecast cap: 100%\.<\/strong> 20% above the cap does not apply/);
assert.match(slash,/Overlapping source/);
assert.match(slash,/Truststone &lt;note&gt;<\/span> <b>\+30%/);
assert.match(slash,/Equipment counts instead/);
console.log('Formation penetration disclosure: real Hyoh Master Ability separated from temporary Limit Break, cap, and escaped nonstacking sources verified.');
