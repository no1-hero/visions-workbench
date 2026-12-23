import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';

const DB={prepare(){return {bind(){return this;},async first(){return null;}};},async batch(rows){return rows.map(()=>({results:[]}));}};
async function get(path){
  const result=await worker.fetch(new Request('https://workshop.test'+path),{DB});
  assert.equal(result.status,200,path);
  return result;
}
const team='/vision-cards?view=results&vc-fit=team&vc-mode=4&vc-unit=UN_FFT_P_GFGR&sort=rarity';
const curated=await (await get(team)).json();
assert.match(curated.fitLabel,/Ranked by useful stats/);
assert.match(curated.html,/relevant unit–stat matches/);
assert.doesNotMatch(curated.html,/href="\/vision-cards\/VC_LW_GVR2(?:[?"])/);
const fact=await (await get('/vision-cards?view=results&q=Mad+Flames+of+Gun+and+Axe')).json();
assert.match(fact.html,/href="\/vision-cards\/VC_LW_GVR2(?:[?"])/);
const esper=await (await get('/espers/UN_LW_S_MDEN')).text();
assert.match(esper,/<details class="article esper-board-picks"[^>]*><summary>General 3v3 board examples<\/summary>/);
assert.match(esper,/Not tailored to your unit, build, or matchup/);
assert.doesNotMatch(esper,/Top 3 Board Picks/);
const matchJS=await (await get('/formation-matchup.v9.js')).text();
assert.match(matchJS,/rows\.filter\(row=>Number\.isFinite\(row\.damage\)&&Number\.isFinite\(row\.hit\?\.value\)&&row\.hit\.value>0/);
assert.match(matchJS,/No reliable recommendation/);
assert.doesNotMatch(matchJS,/'Best candidate'/);
console.log('Role-focused VC discovery, unfiltered exact lookup, general Esper examples, and bounded Matchup recommendations passed.');
