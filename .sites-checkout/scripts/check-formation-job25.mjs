import assert from 'node:assert/strict';
const {default:worker}=await import(new URL('../dist/server/index.js',import.meta.url));
const DB={prepare(){return {bind(){return this;},async first(){return null;}};},async batch(rows){return rows.map(()=>({results:[]}));}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
async function coverage(query){
  const res=await get('/party-formation?view=party-stats&'+query);
  assert.equal(res.status,200);
  return res.json();
}
function stat(html,slot,key){
  const start=html.indexOf('data-job25-key="'+slot+':'+key+'"');
  assert.ok(start!==-1,'wanted '+slot+':'+key);
  const next=html.indexOf('data-job25-key=',start+1);
  return html.slice(start,next<0?html.indexOf('</article>',start):html.lastIndexOf('<details',next));
}
const anchor='mode=4&unit=UN_LW_P_HYOO&gear1=AF_LW_BSW_019';
const empty=(await coverage('mode=4')).job25Recommendations;
assert.match(empty,/Add a unit/);
const noCards=(await coverage(anchor)).job25Recommendations;
assert.match(noCards,/Attack mix/);
assert.match(noCards,/data-formation-coverage-state="covered"><strong>0<\/strong>/);
assert.match(noCards,/data-formation-group-coverage[^>]*>0\/\d+<\/small>/);
assert.doesNotMatch(noCards,/<header class="formation-recommendation-unit-head"/);
assert.match(stat(noCards,1,'atk-pct'),/Missing/);
assert.match(stat(noCards,1,'man-eater'),/Missing/);
assert.doesNotMatch(noCards,/data-job25-key="1:mag-pct"/);
const party=await coverage(anchor+'&card1=VC_LW_TITN&card2=VC_LW_IFRT&p2-unit=UN_LW_P_RAMD_01&p3-unit=UN_LW_P_VLRC');
assert.equal(party.canShare,true);
assert.match(stat(party.job25Recommendations,1,'man-eater'),/Covered.*Main VC · Unit 1 · Raging Earth, Titan · Physical Man Eater \+25/);
assert.match(stat(party.job25Recommendations,2,'atk-pct'),/Covered.*Sub VC · Unit 1 · .*Ifrit.*ATK \+30%/);
assert.match(party.job25Recommendations,/Velric/);
const wrongSpecies=(await coverage(anchor+'&card1=VC_LW_LATER')).job25Recommendations;
assert.match(stat(wrongSpecies,1,'man-eater'),/Missing/);
const duplicate=await coverage(anchor+'&card1=VC_LW_IFRT&p2-unit=UN_LW_P_RAMD_01&p2-card2=VC_LW_IFRT');
assert.equal(duplicate.canShare,false);
assert.doesNotMatch(duplicate.job25Recommendations,/Sub VC · Unit 2 · .*Ifrit/);
const mixed=(await coverage('mode=4&unit=UN_LW_P_KTON_01&card1=VC_LW_GVR2&p2-unit=UN_LW_P_HYOO')).job25Recommendations;
assert.match(mixed,/Attack mix/);
assert.match(stat(mixed,1,'area-res'),/Mode-specific.*Arena.*Main VC.*Mad Flames of Gun and Axe.*\+12.*Guild War.*No eligible/s);
assert.match(stat(mixed,2,'area-res'),/Missing/);
const magical=(await coverage('mode=2&unit=UN_LW_P_IBRA&card1=VC_LW_SCAL&p2-unit=UN_LW_P_RAMD_01')).job25Recommendations;
assert.match(magical,/Attack mix/);
const renderedMix=[...party.job25Recommendations.matchAll(/<figure[^>]*data-formation-attack-chart[^>]*><figcaption>Attack mix · (\d+) counted commands<\/figcaption>([\s\S]*?)<\/figure>/g)];
assert.ok(renderedMix.length,'Ramza or Hyoh has multiple recorded attack families');
for(const [,total,markup] of renderedMix){
  const values=[...markup.matchAll(/<meter min="0" max="(\d+)" value="(\d+)"/g)];
  assert.ok(values.length>1&&values.every(x=>x[1]===total));
  assert.equal(values.reduce((sum,x)=>sum+Number(x[2]),0),Number(total));
}

assert.match(stat(magical,1,'man-eater'),/Covered.*Magic Man Eater \+25/);
assert.match(stat(magical,2,'man-eater'),/Missing/);
const quest=(await coverage('mode=1&unit=UN_LW_P_HYOO&p4-unit=UN_LW_P_RAMD_01&p4-card1=VC_LW_IFRT')).job25Recommendations;
assert.match(stat(quest,1,'atk-pct'),/Covered.*Unit 4/);
const pvp=(await coverage('mode=2&unit=UN_LW_P_HYOO&p4-unit=UN_LW_P_RAMD_01&p4-card1=VC_LW_IFRT')).job25Recommendations;
assert.match(stat(pvp,1,'atk-pct'),/Missing/);
const html=await (await get('/party-formation?'+anchor+'&card1=VC_LW_TITN')).text();
assert.match(html,/class="formation-grid"[\s\S]*<section[^>]*data-formation-job25>[\s\S]*<h2>Recommended stats<\/h2>/);
assert.match(html,/data-job25-state="covered"[^>]*><summary>/);
const trio='mode=4&unit=UN_LW_P_STRN_02&p2-unit=UN_FFT_P_GFGR&p3-unit=UN_FF5_P_LENA';
const gaff=(await coverage(trio)).job25Recommendations;
assert.doesNotMatch(gaff,/data-job25-key="2:damage-reduction-pen"/);
assert.match(gaff,/data-recommendation-unit="UN_FF5_P_LENA" data-recommendation-role="healer"/);
assert.match(gaff,/data-formation-role-filter/);
assert.match(stat(gaff,3,'mag-pct'),/MAG %/);
assert.match(stat(gaff,3,'healing-power'),/stat-healing-power.svg/);
assert.match(gaff,/data-recommendation-unit="UN_FFT_P_GFGR" data-recommendation-role="dps"/);
assert.match(gaff,/data-recommendation-unit="UN_LW_P_STRN_02" data-recommendation-role="dps"/);
assert.doesNotMatch(gaff,/Suggested|Confirmed|Bruiser|Unassigned|data-formation-unit-role/);
assert.match((await coverage('mode=4&unit=UN_LW_P_MONT')).job25Recommendations,/data-recommendation-role="tank"/);
const lena=gaff.split('data-recommendation-unit="UN_FF5_P_LENA"')[1];
assert.doesNotMatch(lena,/data-job25-key="3:man-eater"[^>]*data-job25-roles="[^"]*healer/);
assert.match(stat(gaff,2,'def-pen'),/stat-def-pen.svg/);
assert.match(html,/data-formation-equip-dialog/);
assert.match(html,/data-formation-equip-preview/);
const short=(await coverage('mode=4&unit=UN_LW_P_FINA_01&p2-unit=UN_LW_P_STRN_02')).job25Recommendations;
assert.match(short,/<h3 title="Dark Fina"><span aria-hidden="true">Fina<\/span><span class="vc-mechanics-sr-only">Dark Fina/);
assert.match(short,/<h3 title="Sterne \(Wing of Destiny\)"><span aria-hidden="true">Sterne<\/span>/);
assert.match(short,/class="formation-equip-portrait"><img src="\/art\//);

const gaffArea=stat(gaff,2,'shape-pen');
const gaffAtk=stat(gaff,2,'atk-pct');
assert.doesNotMatch(gaffArea,/Mad Flames of Gun and Axe/,'a generic rider does not recommend a card intended for other units');
const withMad=(await coverage(trio+'&p2-card1=VC_LW_GVR2')).job25Recommendations;
assert.match(stat(withMad,2,'shape-pen'),/Covered.*Main VC bestowed · Mad Flames of Gun and Axe.*\+20/,'already equipped generic benefits remain factual');
assert.doesNotMatch(gaffAtk,/Mad Flames of Gun and Axe/,'Veritas-only wearer ATK must not be offered to Gaffgarion');
const flame=(await coverage('mode=4&unit=UN_LW_P_VRRF')).job25Recommendations;
assert.match(stat(flame,1,'atk-pct'),/Mad Flames of Gun and Axe/,'the verified named wearer still receives its ATK');
const slash=stat(gaff,2,'attack-type');
assert.match(slash,/data-formation-equip-card=/);
assert.match(slash,/\d+ eligible cards/);
const tile=[...slash.matchAll(/<a class="card workshop-item vc-catalog-tile" href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)]
  .find(([,path,markup])=>markup.includes('>Be My Courage</h4>'));
const courage=tile;
assert.equal((slash.match(/<details\b/g)||[]).length,0,'Card tiles are visible after opening the stat, without nesting another control');
const soulTile=html=>html.split('data-formation-equip-card=').find(fragment=>fragment.includes('&quot;id&quot;:&quot;VC_LW_GRZA_01&quot;'))?.split('data-vc-effect-scope')[1]||'';
assert.match(soulTile(gaffArea),/Main slot[\s\S]*\+15/);
assert.doesNotMatch(soulTile(gaffArea),/Sub slot|\+8/);
const gaffSub=stat((await coverage(trio+'&p2-card2=VC_LW_GRZA_01')).job25Recommendations,2,'shape-pen');
assert.match(soulTile(gaffSub),/Sub slot[\s\S]*\+8/);
assert.doesNotMatch(soulTile(gaffSub),/Main slot|\+15/);
assert.match(gaffArea,/&quot;amount&quot;:&quot;\+15&quot;[\s\S]*&quot;amount&quot;:&quot;\+8&quot;/,'the dialog retains both exact slot amounts');

assert.ok(courage);
assert.equal((await get(courage[1])).status,200);
const withCourage=(await coverage(trio+'&p2-card1='+courage[1].split('/').at(-1))).job25Recommendations;
assert.match(stat(withCourage,2,'attack-type'),/data-job25-state="covered"/);
const modeScoped=stat(mixed,1,'area-res').split('<div><small>Guild War</small>');
assert.equal(modeScoped.length,2);
assert.match(modeScoped[0],/Main VC.*Mad Flames of Gun and Axe/);
assert.doesNotMatch(modeScoped[0],/href="\/vision-cards\/VC_LW_GVR2"/);
assert.doesNotMatch(modeScoped[1],/href="\/vision-cards\/VC_LW_GVR2"/);

const publicWbel=await get('/wbel/formation?'+anchor);
assert.equal(publicWbel.status,403);
assert.doesNotMatch(await publicWbel.text(),/data-formation-job25/);
console.log('J25 coverage passed: rendered/synchronous refresh, ATK/MAG/support, exact human lanes, selected Main/Sub sources, mode separation, duplicates, bench slots, and private WBEL denial.');
