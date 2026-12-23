import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(q){return q.map(()=>({results:[]}));}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
const editor=await get('/party-formation?mode=2&unit=UN_FFT_P_RAMZ');
assert.equal(editor.status,200);
const html=await editor.text();
assert.match(html,/<nav class="stats-sheet-actions"[^>]*>.*Active Buffs<\/button><\/nav>/s);
assert.match(html,/data-formation-active-buffs="[^"]+&quot;atk&quot;:\d+/);
assert.match(html,/id="formation-active-buff-dialog"/);
assert.match(html,/data-active-buff-chooser hidden/);
assert.doesNotMatch(html,/data-active-buff-own/);
assert.match(html,/buffs from the caster’s main-job abilities or Limit Break in Stats Details/);
assert.match(html,/formation-active-buffs\.v11\.js/);
assert.doesNotMatch(html,/formation-buff-magnitudes/);
const res=await get('/formation-buff-catalog.v6.json');
assert.equal(res.status,200);
const rows=await res.json();
assert.ok(rows.filter(row=>/ally|allies/i.test(row.scope)).length>500);
assert.ok(rows.some(row=>row.name==='Shout+'&&row.sourceUnitIds.includes('UN_FFT_P_RAMZ')&&row.stats.some(stat=>stat.key==='atk'&&stat.amount===60&&stat.unit==='%')));
const script=await get('/formation-active-buffs.v11.js');
assert.equal(script.status,200);
assert.match(await script.text(),/function formationMainJobBuffs/);
assert.ok(rows.some(row=>row.name==='Shout+'&&row.mainUnitIds.includes('UN_FFT_P_RAMZ')));
console.log('Stats Details picker uses archive buffs and the unit’s own Basic stats, with inline labels rolled back.');

const hyohPath='/party-formation?mode=4&vision-mastery=0&unit=UN_LW_P_HYOO&support1=SK_LW_EC_HYOO_C_02B';
const hyohHTML=await (await get(hyohPath)).text();
const inspect=hyohHTML.match(/data-formation-active-buffs="([^"]+)"/)?.[1];
assert.ok(inspect,'Hyoh exposes Stats Details with real build stats');
const context=JSON.parse(inspect.replaceAll('&quot;','"').replaceAll('&amp;','&'));
assert.deepEqual(['area-pen','slash-pen','def-pen'].map(key=>context.current[key]),[40,40,15]);
const asset=await (await get('/formation-active-buffs.v11.js')).text();
const helpers=asset.slice(0,asset.indexOf('(() => {'));
const buffState=new Function(helpers+'\nreturn {formationMainJobBuffs,formationActiveBuffProjection,formationActiveBuffIsStanding};')();
const options=buffState.formationMainJobBuffs(rows,context);
const lb=options.find(row=>row.aliases.includes('SK_LB_LW_HYOO_B'));
const roar=options.find(row=>row.aliases.includes('SK_LW_HYOO_M_3B')&&row.includesCaster);
assert.ok(lb&&roar);
for(const key of ['slash-pen','area-pen']){
  const stat=lb.stats.find(row=>row.key===key);
  assert.equal(stat.amount,40);assert.equal(stat.duration,3);
  assert.equal(stat.context,'Before damage');assert.ok(buffState.formationActiveBuffIsStanding(stat));
}
const totals=entries=>Object.fromEntries(buffState.formationActiveBuffProjection(entries,context.basic,context.current)
  .map(row=>[row.key,row.after]));
assert.deepEqual(['area-pen','slash-pen','def-pen'].map(key=>totals([lb,roar])[key]),[80,80,55]);
assert.equal(totals([lb])['def-pen'],undefined,'Beast’s Roar is selectable independently');
assert.equal(totals([roar])['area-pen'],undefined,'turning off Extreme Nova removes its temporary piercing');

const mastery=await (await get('/api/v1/mastery-abilities/UN_LW_P_HYOO')).json();
assert.match(JSON.stringify(mastery.latest.groups),/Area Attack Res Piercing Rate[^"]*40/);
assert.match(JSON.stringify(mastery.latest.groups),/40% or more of Max HP \(up to 2 times\)/);
const dossier=await (await get('/pages/un-lw-p-hyoo')).text();
assert.match(dossier,/Before damage[^<]{0,20}<[\s\S]{0,1200}?<span>Area Attack Res Piercing Rate<\/span> <strong>\+40/);
console.log('Hyoh Formation route: baseline 40/40/15, Extreme Nova + Beast’s Roar 80/80/55, archive timing and MA3 threshold.');

const calcHtml=await (await get('/damage-calculator')).text();
assert.match(calcHtml,/Attacker Stats Details/);
assert.match(calcHtml,/Target Stats Details/);
assert.match(calcHtml,/formation-active-buff-dialog/);
assert.match(calcHtml,/formation-active-buffs\.v11\.js/);
const testPath=hyohPath+'&p2-unit=UN_FFT_P_RAMZ';
const loaded=await (await get(testPath+'&view=damage-inputs')).json();
const [hyohLoaded,allyLoaded]=loaded.attackers;
assert.equal(hyohLoaded.id,context.unit);
assert.equal(allyLoaded.id,'UN_FFT_P_RAMZ');
assert.deepEqual(hyohLoaded.buffContext.current,context.current);
const allySheet=await (await get(testPath+'&view=damage-formation-stats&inspect=2')).json();
assert.match(allySheet.html,/Stats Details · Ramza/);
assert.equal([...allySheet.html.matchAll(/data-formation-active-buffs=/g)].length,1);
assert.match(allySheet.html,/<nav[^>]+aria-label="Battle buffs"[^>]*>[^<]*<button[^>]*data-formation-active-buffs=/);
assert.ok(allySheet.html.indexOf('data-formation-active-buffs=')<allySheet.html.indexOf('<summary>Arena</summary>'));
assert.match(allySheet.html,/Unit 2 ·/);
const rejected=await get(testPath+'&view=damage-formation-stats&inspect=3');
assert.equal(rejected.status,400,'an empty slot cannot silently open another report');

const calc=await (await get('/damage-calc.formation-buffs-v1.js')).text();
const mech=await import('data:text/javascript;base64,'+Buffer.from(calc).toString('base64'));
const replay=new Function(helpers+'\nreturn {formationMainJobBuffs,formationBuffApplied,formationActiveBuffProjection,formationActiveBuffIsStanding,formationBuffStorageKey,formationBuffReadForecast};')();
const lineup=loaded.attackers.map(row=>row.buffContext);
const chosen=new Set([lb.id,roar.id]);
const buffsFor=recipient=>replay.formationBuffApplied({recipient,formation:lineup,options:row=>replay.formationMainJobBuffs(rows,row),
  selected:row=>row.unit===hyohLoaded.id?chosen:new Set(),targetFor:()=>null});
const projectedRows=recipient=>replay.formationActiveBuffProjection(buffsFor(recipient).map(({row})=>({...row,
  stats:row.stats.filter(replay.formationActiveBuffIsStanding)})),recipient.basic,recipient.current).map(row=>({...row,skills:buffsFor(recipient).flatMap(entry=>
    entry.row.stats.some(stat=>stat.key===row.key)?entry.row.aliases:[])}));
const ownBuffs={rows:projectedRows(lineup[0]),abilities:[lb.name,roar.name]};
const perAlly=projectedRows(lineup[1]);
assert.ok(!perAlly.some(row=>row.key==='area-pen'),'Hyoh’s personal LB pen cannot spill onto another unit');
const nova=hyohLoaded.moves.find(move=>move.id==='SK_LB_LW_HYOO_B');
assert.ok(nova,'fixture exercises the real Hyoh Limit Break');
const base=mech.abilityStartingInputs(hyohLoaded,nova,null);
const projectedNova=mech.formationForecastBuffInputs(hyohLoaded,nova,null,base,
  {base:String(base.base),modifier:String(base.modifier)},ownBuffs);
assert.deepEqual(['sizePen','typePen','defPen'].map(key=>projectedNova.input[key]),[80,80,55],
  'native self-piercing is applied once; separate Roar is added');
const blank=mech.formationForecastExtraStats({rows:perAlly});
assert.equal(blank['area-pen'],undefined);
console.log('Damage Calculator uses exact Stats Details and Formation buff scope, and does not double count Hyoh’s native Extreme Nova or share its pen with an ally.');

const partyHtml=await (await get(testPath)).text();
const effectsGroup=partyHtml.match(/<div class="formation-battle-commands"[^>]*>([^]*?)<\/div>/)?.[1]??'';
assert.match(effectsGroup,/>Party Abilities<\/button>[^]*data-party-buffs-open[^]*>Party Buffs<\/button>/);
assert.match(partyHtml,/<dialog id="formation-party-buff-dialog"[^>]*aria-labelledby="formation-party-buff-title"/);
assert.match(partyHtml,/data-party-buff-all="on" disabled>Turn all on<\/button>[^]*data-party-buff-all="off" disabled>Turn all off<\/button>/);
assert.doesNotMatch(calcHtml,/id="formation-party-buff-dialog"/,'Calculator retains its original per-unit entry point');
const partyModule=new Function(helpers+'\nreturn {formationBuffChangeSelection,formationBuffIsActive,formationMainJobBuffs,formationBuffApplied,formationBuffUnitKey,formationBuffRecipients};')();
const chosenBySlot=new Map();
for(const caster of lineup){
  const options=partyModule.formationMainJobBuffs(rows,caster);
  const enabled=options.filter(row=>row.scope==='Self'||partyModule.formationBuffRecipients(row,caster,lineup).length);
  const selected=partyModule.formationBuffChangeSelection(new Set(),enabled,true);
  assert.ok(enabled.every(row=>partyModule.formationBuffIsActive(row,selected)));
  chosenBySlot.set(partyModule.formationBuffUnitKey(caster),selected);
}
const incoming=partyModule.formationBuffApplied({recipient:lineup[0],formation:lineup,options:caster=>partyModule.formationMainJobBuffs(rows,caster),selected:caster=>chosenBySlot.get(partyModule.formationBuffUnitKey(caster)),targetFor:()=>null});
assert.ok(incoming.some(({caster,row})=>caster.slot===2&&row.scope!=='Self'),'bulk selection shares ally buffs with eligible units');
assert.ok(!incoming.some(({caster,row})=>caster.slot===2&&row.scope==='Self'),'ally self buffs never leak into another unit');
const legacy={id:'current',previousIds:['older']};
assert.deepEqual([...partyModule.formationBuffChangeSelection(new Set(['older','untouched']),[legacy],true)],['untouched','current']);
assert.deepEqual([...partyModule.formationBuffChangeSelection(new Set(['older','current','untouched']),[legacy],false)],['untouched']);
console.log('Party Buffs is adjacent to Party Abilities; bulk selections use the same recipients and legacy IDs.');
