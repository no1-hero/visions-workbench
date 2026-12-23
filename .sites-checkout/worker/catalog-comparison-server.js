// Snapshots compare like with like. Build-specific modifiers are previewed separately.
const catalogCompareKinds={'equipment':'Equipment','vision-cards':'Vision Cards',espers:'Espers'};
function catalogCompareSnapshot(kind,item,stats,effects=[],matches=[]) {
  const lines=rows=>[...new Set(rows.filter(Boolean).map(row=>String(row).slice(0,185)))].slice(0,10);
  return {kind,id:item.id,name:(item.name||teamName(item)).slice(0,120),
    stats:Object.fromEntries(Object.entries(stats||{}).filter(([,value])=>Number.isFinite(value)).map(([key,value])=>[statLabels[key]||key,value])),
    effects:lines(effects),matches:lines(matches)};
}
function gearCompareSnapshot(kind,item) {
  const labels=kind==='equipment'?gearScopes:vcScopes;
  const shown=row=>[(kind==='equipment'?gearEffectDisplay:cardEffectDisplay)(row),(row.scope||[]).map(key=>labels[key]||key).join(' / '),
    row.conditionId?'Restricted':row.trigger||null].filter(Boolean).join(' · ');
  return catalogCompareSnapshot(kind,item,item.statValues,(item.effects||[]).map(shown),(item.matchEffects||[]).map(shown));
}
function esperCompareSnapshot(item,matchLabel='') {
  const spell=esperEvocation(item);
  return catalogCompareSnapshot('espers',item,esperMaxStats(item),spell?['Evocation: '+spell.name]:[],[matchLabel]);
}
function catalogCompactStats(stats,preferred) {
  const keys=[...new Set([preferred,'hp','atk','mag','spd','def','mnd'])].filter(key=>Number.isFinite(stats?.[key])).slice(0,3);
  return keys.length?'<span class="catalog-compact-stats">'+keys.map(key=>e((statLabels[key]||key)+' '+stats[key])).join(' · ')+'</span>':'';
}
function renderCatalogPin(snapshot) {
  const label='Pin '+snapshot.name+' for comparison';
  return '<button type="button" class="button catalog-pin" data-catalog-pin="'+e(JSON.stringify(snapshot))+'" aria-pressed="false" aria-label="'+
    e(label)+'" title="'+e(label)+'"><svg class="catalog-pin-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+
    '<path class="catalog-pin-head" d="M15 3.5 20.5 9l-2.8 1.1-2.5 3.2.4 3.1-2 2-8-8 2-2 3.1.4 3.2-2.5L15 3.5Z"/><path d="m9.6 14.4-5.1 5.1"/></svg></button>';
}
function renderCatalogTry(snapshot,field,profile=null) {
  return '<button type="button" class="button" data-catalog-try="'+e(JSON.stringify({
    id:snapshot.id,name:snapshot.name,field,...(profile?{profile:profile.id}:{}),
  }))+'">'+e(profile?'Try '+profile.label+' type in current build':'Try in current build')+'</button>';
}
async function sharedCatalogComparison(kind,url){
  const ids=[...new Set(url.searchParams.getAll('compare').filter(id=>/^[\w-]{1,140}$/.test(id)))].slice(0,3);
  if(!ids.length)return null;
  if(kind==='espers'){
    const {espers}=await tableData('team-rules');
    return ids.filter(id=>Object.hasOwn(espers,id)).map(id=>esperCompareSnapshot(espers[id]));
  }
  const rows=kind==='vision-cards'?(await cardIndex()).records:await equipmentIndex();
  return ids.filter(id=>Object.hasOwn(rows,id)).map(id=>gearCompareSnapshot(kind,rows[id]));
}
function renderCatalogTray(kind,canCompact=true,shared=null) {
  return '<section class="catalog-compare-tray" id="catalog-comparison" data-catalog-compare="'+e(kind)+'"'+(shared!==null?' data-catalog-shared="'+e(JSON.stringify(shared))+'"':'')+' aria-labelledby="catalog-compare-title" tabindex="-1">'+
    '<header><div><h2 id="catalog-compare-title">Compare '+e(catalogCompareKinds[kind])+'</h2><p data-catalog-compare-status role="status">Pin up to three records to compare them.</p></div>'+
    (canCompact?'<button type="button" class="button" data-catalog-compact aria-pressed="false">Compact list</button>':'')+'</header>'+
    '<button type="button" class="button" data-catalog-share hidden>Copy comparison link</button><input type="text" data-catalog-share-url aria-label="Comparison link" readonly hidden><div data-catalog-compare-table></div></section>';
}
