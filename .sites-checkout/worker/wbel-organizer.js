// The organizer view is read-only: the league sheet remains authoritative.
const wbelAuditLanes=['def-pen','spr-pen','unit-pen','area-pen','slash-pen','pierce-pen','strike-pen','missile-pen','magic-pen','physical-dr-pen','magic-dr-pen'];
function wbelPassivePenetration(unit,skills,effects){
  const rows=new Map(wbelAuditLanes.map(key=>[key,[]]));
  // Use the same legal support list and permanent, self-targeted archive
  // fields as Formation. The report aggregates these sources; it does not
  // equip extra passives or change a saved build.
  for(const choice of partySupportChoices(unit,skills)){
    const skill=skills[choice.id], ids=[...(skill.effectIds?.self??[]),
      ...(skill.data.target===0?skill.effectIds?.target??[]:[])];
    const values=new Map();
    for(const id of new Set(ids)){
      const buff=effects[id];
      if(!buff?.data||buff.data.continues?.length||buff.data.turn>0)continue;
      for(const row of sourceEffectFields(buff)){
        const key=permanentCombatKey(row.type,row.calc);
        if(!rows.has(key)||row.turns||row.linkedId||row.conditions.length||row.tags.length||
          (row.timing!==undefined&&row.timing!==0)||!Number.isFinite(row.value)||!row.value)continue;
        values.set(key,(values.get(key)??0)+row.value);
      }
    }
    for(const [key,value] of values)if(value)rows.get(key).push({id:choice.id,name:choice.name,value});
  }
  return rows;
}
const wbelSourceAmounts=rows=>rows.map(({name,value})=>name+' '+(value>0?'+':'')+value+'%').join('; ');
function wbelPenetrationEvidence(report,passivesByLane){
  if(!report)return [];
  const kit=new Set(report.lanes??[]);
  const seenMoves=new Set();
  const moves=(report.moves??[]).filter(move=>{
    if(!move.id||seenMoves.has(move.id))return false;
    seenMoves.add(move.id);return true;
  });
  return wbelAuditLanes.flatMap(key=>{
    const passives=passivesByLane.get(key)??[];
    if(!kit.has(key)&&!passives.length)return [];
    const temporary=moves.flatMap(move=>Number.isFinite(move.selfPiercing?.[key])&&move.selfPiercing[key]>0?
      [{name:move.name,value:move.selfPiercing[key]}]:[]).sort((a,b)=>b.value-a.value||a.name.localeCompare(b.name));
    // The permanent projection is sparse: it omits a lane with no
    // contributing source. A resolved baseline can still have a known zero.
    const baseline=Number.isFinite(report.stats?.[key])?report.stats[key]:
      report.stats&&report.approximateLoadout===false&&!Object.hasOwn(report.stats,key)?0:null;
    if(!baseline&&!temporary.length&&!passives.length)return [];
    const standing=baseline===null?null:baseline+passives.reduce((sum,row)=>sum+row.value,0);
    // Action rows are alternatives. Sum the best single opening with the
    // all-passives reference, not multiple separate actions or an in-game cap.
    const rawTotal=standing===null?null:standing+(temporary[0]?.value??0);
    return [{key,label:permanentCombatLabels[key],baseline,standing,passives,temporary,rawTotal}];
  });
}
function wbelScenarioLineup(ids,path='/wbel/formation'){const p=new URLSearchParams({mode:4,unit:ids[0],'p2-unit':ids[1],'p3-unit':ids[2]});return path+'?'+p;}
function wbelCsvCell(x){
  let val=String(x??'');
  if(/^[=+@-]|^[\t\r]/.test(val))val="'"+val;
  return '"'+val.replaceAll('"','""')+'"';
}
// Only the digest is stored in source. The share link is a read-only
// bearer link for this report and its CSV, not WBEL owner access.
const wbelOrganizerShareDigest='027dc38fb5a33b036365a9ddf6ec66513c6e8ea36ef09c0bd6a45648bde081ad';
async function validWbelOrganizerShare(token){
  if(!/^[0-9a-f]{48}$/.test(token??''))return false;
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)));
  const digest=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  return digest===wbelOrganizerShareDigest;
}
function wbelUnlistedResponse(result){
  const headers=new Headers(result.headers);
  headers.set('Cache-Control','private, no-store');
  headers.set('X-Robots-Tag','noindex, nofollow, noarchive');
  headers.set('Referrer-Policy','no-referrer');
  return new Response(result.body,{status:result.status,headers});
}
async function wbelOrganizer(url,db,{unlisted=false}={}){
  const reportPath=unlisted?url.pathname:'/wbel/organizer';
  if(!unlisted&&url.searchParams.get('view')==='sheet')return wbelSheetView(url);
  const formationPath=unlisted?'/party-formation':'/wbel/formation';
  const [units,skills,effects]=await Promise.all(['units','abilities','effects'].map(tableData));
  const rows=Object.entries(wbelRoster).filter(([id,row])=>row.eligible===true&&units[id]).sort(([a],[b])=>teamName(units[a]).localeCompare(teamName(units[b])));
  const defaultUnit=rows.find(([id])=>id==='UN_LW_P_HYOO')?.[0]??rows[0]?.[0];
  const unitId=url.searchParams.get('unit')??defaultUnit;
  const selected=rows.some(([id])=>id===unitId);
  const report=selected?await (await partyBuilder(new URL('/wbel/formation?'+new URLSearchParams({mode:4,view:'damage-inputs',unit:unitId,'vision-mastery':'0'}),url),db)).json():null;
  const chosen=report?.attacker;
  const evidence=wbelPenetrationEvidence(chosen,wbelPassivePenetration(chosen?units[unitId]:null,skills,effects));
  if(url.searchParams.get('view')==='penetration-csv'){
    if(!chosen)return apiError('Choose an eligible unit to export the report.',400);
    const lines=[['Unit','Penetration lane','Before passive selection','All-passives total (hypothetical)','Passive source','Passive bonus','Action','Opening grant (not total)','Raw total with strongest opening']];
    for(const row of evidence){
      lines.push([chosen.name,row.label,row.baseline,row.standing,'','','','',row.rawTotal]);
      for(const p of row.passives)lines.push([chosen.name,row.label,'','',p.name,p.value,'','','']);
      for(const m of row.temporary)lines.push([chosen.name,row.label,'','','','',m.name,m.value,'']);
    }
    return new Response(lines.map(row=>row.map(wbelCsvCell).join(',')).join('\r\n')+'\r\n',
      {headers:{'content-type':'text/csv; charset=utf-8','content-disposition':'attachment; filename="wbel-penetration-evidence.csv"','cache-control':'no-store'}});
  }
  const formations=[
    {title:'Tier mix and focused damage',ids:['UN_FF6_P_CLES','UN_VKPF_P_LZRD','UN_LW_P_IBRA'],comparison:'Check whether a Tier 1 + Tier 3 pairing still has the right support into single-target pressure.'},
    {title:'Flex and alternative core',ids:['UN_FF6_P_CLES','UN_VKPF_P_LZRD','UN_DQTC_P_SLIM'],comparison:'Swap only the third slot to see what changes. Use the WBEL pool to confirm core membership and flex availability.'}
  ].filter(({ids})=>ids.every(id=>units[id]&&wbelRoster[id]?.eligible===true));
  const icons={'def-pen':'materia-set-df.png','spr-pen':'materia-set-mdf.png','unit-pen':'defense-unit-truststone.svg',
    'area-pen':'defense-area-truststone.svg','slash-pen':'res-slash.webp','pierce-pen':'res-pierce.webp',
    'strike-pen':'res-blow.webp','missile-pen':'res-shot.webp','magic-pen':'res-magic.webp',
    'physical-dr-pen':'defense-physical-truststone.svg','magic-dr-pen':'defense-magic-truststone.svg'};
  const table=evidence.length?'<div class="wbel-evidence-table" role="region" aria-labelledby="wbel-pen-caption" tabindex="0"><table><caption id="wbel-pen-caption">Penetration by stat</caption>'+
    '<thead><tr><th scope="col">Penetration</th><th scope="col">All-passives total</th><th scope="col">Added by an ability</th><th scope="col" class="wbel-pen-total">Raw total</th></tr></thead><tbody>'+
    evidence.map(row=>'<tr><th scope="row"><img class="formation-stat-icon" src="/art/'+icons[row.key]+'" width="16" height="16" alt=""> '+e(row.label)+'</th><td>'+
      (Number.isFinite(row.standing)?row.standing+'%':'Baseline unavailable')+
      (row.passives.length?'<small class="wbel-pen-source">'+e((row.baseline===null?'':row.baseline+'% before passives · ')+wbelSourceAmounts(row.passives))+'</small>':'')+'</td><td>'+
      e(row.temporary.map(m=>m.name+' +'+m.value+'%').join('; ')||'—')+'</td><td class="wbel-pen-total">'+(Number.isFinite(row.rawTotal)?row.rawTotal+'%':'—')+'</td></tr>').join('')+
    '</tbody></table></div>':'<p>No nonzero standing or verified opening penetration lanes for this baseline.</p>';
  const pickerUnits=rows.map(([id,r])=>'<li><button class="button client-enamel" type="submit" name="unit" value="'+e(id)+'"'+
    (unitId===id?' aria-current="true"':'')+'><strong>'+e(teamName(units[id]))+'</strong><small>'+e('Tier '+r.tier+' · Cost '+r.cost)+'</small></button></li>').join('');
  const pickerScript=String.raw`<script>(() => {
    const picker = document.querySelector('[data-wbel-penetration-picker]');
    if (!picker) return;
    const disclosure = picker.querySelector('summary'), search = picker.querySelector('input');
    const results = [...picker.querySelectorAll('li')], status = picker.querySelector('[role=status]');
    const normalize = value => value.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
    const update = () => {
      const words = normalize(search.value).split(' ').filter(Boolean);
      let count = 0;
      for (const row of results) {
        const text = normalize(row.textContent);
        row.hidden = words.some(word => !text.includes(word));
        if (!row.hidden) count++;
      }
      status.textContent = count === 0 ? 'No eligible units match.' : count + (count === 1 ? ' eligible unit' : ' eligible units');
    };
    search.hidden = false;
    search.addEventListener('input', update);
    picker.addEventListener('toggle', () => { if (picker.open) { update(); search.focus(); } });
    picker.addEventListener('keydown', event => {
      if (event.key === 'Escape' && picker.open) { event.preventDefault(); picker.open = false; disclosure.focus(); }
      if (event.target !== search) return;
      const visible = results.filter(row => !row.hidden);
      if (event.key === 'ArrowDown') { event.preventDefault(); visible[0]?.querySelector('button').focus(); }
      if (event.key === 'Enter') { event.preventDefault(); if (visible.length === 1) visible[0].querySelector('button').click(); }
    });
  })();</script>`;
  return layout('WBEL Organizer Tools',`<div class="canvas client-frame wbel-page"><div class="client-titlebar"><h1>Organizer tools</h1></div><div class="wbel-content wbel-organizer">
  ${unlisted?'<p class="team-footnote">Unlisted organizer report. The Formation links open the public builder; it does not check WBEL eligibility.</p>':wbelNavigation('/wbel/organizer')+'<p><a href="/wbel/organizer?view=sheet">Open TO sheet filters and charts</a></p>'}
  ${unlisted?'':`<section data-organizer-roster class="wbel-organizer-roster" aria-labelledby="wbel-players"><h2 id="wbel-players">Player roster</h2>
    <p data-roster-event></p><p class="team-footnote">Manual roster for this event, saved in this browser only. Use handles, not emails. Recording an RSVP does not confirm a seat or check the player in. Nothing is sent to players or shared with other organizers. <a href="/wbel/event-desk">Open Event Desk</a></p>
    <div data-roster-ready hidden><form method="dialog" class="wbel-roster-input"><label>Player handle <input name="player" maxlength="64" required autocomplete="off"></label><button class="button client-enamel" type="submit">Record RSVP</button></form>
    <div class="wbel-roster-ops">
      <section aria-label="Record RSVPs in bulk"><h3>Bring in roster names</h3><p>Keep registration and brackets in Challonge. Here, paste Discord usernames or older tags one per line, or a Challonge participant CSV with a header. Only the chosen identity column is read.</p><label>Paste handles, one per line <textarea data-roster-paste rows="3" maxlength="40000"></textarea></label>
      <label class="wbel-roster-snapshot"><input type="checkbox" data-roster-full-snapshot> Compare as the full Challonge snapshot</label>
      <div role="group" aria-label="Import actions"><button type="button" class="button client-enamel" data-roster-preview>Preview list</button><button type="button" class="button client-enamel" data-roster-add disabled>Add previewed RSVPs</button></div>
      <p data-roster-import-status role="status"></p></section>
      <section aria-label="Next organizer actions"><h3>Who needs a follow-up?</h3><p data-roster-followup></p><div data-roster-import-exceptions hidden><strong>Review: missing from latest roster snapshot</strong><p>These may be renamed or omitted from the export. Their Workshop status has not changed.</p><ul data-roster-import-missing></ul></div><div role="group" aria-label="Follow-up actions"><button type="button" class="button client-enamel" data-roster-filter="pending"></button><button type="button" class="button client-enamel" data-roster-filter="missing"></button>
      <button type="button" class="button client-enamel" data-roster-copy>Copy follow-up list</button><button type="button" class="button client-enamel" data-roster-backup>Download roster CSV</button></div>
      <label data-roster-copy-fallback hidden>Follow-up list to copy <textarea rows="4" readonly></textarea></label></section>
    </div>
    <section class="wbel-roster-status-batch" aria-label="Update many statuses"><h3>Update many statuses</h3>
      <p>Paste an explicit roster list. A batch never moves anyone off the waitlist or checks in an unconfirmed player.</p>
      <fieldset><legend>Status to record</legend><label><input type="radio" name="roster-batch-action" value="confirm"> Confirm seats</label><label><input type="radio" name="roster-batch-action" value="check"> Record check-in</label><label><input type="radio" name="roster-batch-action" value="wait"> Add to waitlist</label></fieldset>
      <label>Paste status handles, one per line <textarea data-roster-status-paste rows="3" maxlength="40000"></textarea></label>
      <div role="group" aria-label="Status batch actions"><button type="button" class="button client-enamel" data-roster-status-preview>Preview status changes</button><button type="button" class="button client-enamel" data-roster-status-apply disabled>Apply previewed changes</button></div>
      <p data-roster-batch-report role="status"></p><div data-roster-batch-detail hidden><strong>Review handles by outcome</strong><ul data-roster-batch-rows></ul></div>
    </section>
    ${wbelOrganizerIdentityMarkup}
    <div class="wbel-roster-filters" role="group" aria-label="Roster filters">${['all','rsvp','confirmed','checked','wait'].map(k=>'<button class="button client-enamel" type="button" data-roster-filter="'+k+'"></button>').join('')}</div>
    <label>Find a player <input type="search" autocomplete="off"></label>
    <p role="status" data-roster-status></p><p data-roster-empty></p><ul data-roster-rows aria-label="Players"></ul></div>
    <noscript><p>The browser-local roster requires JavaScript.</p></noscript></section><script defer src="/wbel-organizer-roster.v1.js"></script><script defer src="/wbel-organizer-identity.v1.js"></script>`}
  <section aria-labelledby="wbel-pen"><h2 id="wbel-pen">What penetration does this unit bring?</h2><p>The all-passives column adds every available permanent penetration passive to the no-gear baseline. It is a kit reference, not a legal two-passive build. Raw total adds the strongest single ability grant for each stat. It does not stack different abilities or apply battle caps.</p>
  <details class="wbel-penetration-picker" data-wbel-penetration-picker><summary class="button client-enamel">${selected?'Change unit · '+e(teamName(units[unitId])):'Choose a unit'}</summary>
    <form action="${e(reportPath)}#wbel-pen" method="get">
      <input type="search" aria-label="Search eligible units" placeholder="Search by name, tier or cost" autocomplete="off" hidden>
      <p role="status"></p><ul aria-label="Eligible units">${pickerUnits}</ul>
    </form>
  </details>${pickerScript}
  ${chosen?table+'<p><a href="'+e(reportPath)+'?'+e(new URLSearchParams({unit:unitId,view:'penetration-csv'}))+'">Download CSV</a> · <a href="'+e(formationPath)+'?unit='+e(encodeURIComponent(unitId))+'">Inspect in Formation</a></p>':'<p role="status">Choose an eligible unit from the sheet.</p>'}
  <p class="team-footnote">Totals exclude gear, Vision Cards, opposing effects, and bonuses that trigger after a hit. The Formation link opens the unit without equipping passives.</p></section>
  <section aria-labelledby="wbel-playtest"><h2 id="wbel-playtest">Example matchups</h2><p>These teams are for testing, not draft recommendations. Keep the map, gear, and opponent the same when comparing one change.</p>
  <ul class="wbel-organizer-cases">${formations.map(({title,ids,comparison})=>'<li><strong>'+e(title)+'</strong><p>'+e(ids.map(id=>teamName(units[id])).join(' / '))+'</p><p>'+e(comparison)+'</p><a href="'+e(wbelScenarioLineup(ids,formationPath))+'">Open this team in Formation</a></li>').join('')}</ul><a href="/matchup-lab">Open Matchup Lab</a></section>
  <section aria-labelledby="wbel-boundaries"><h2 id="wbel-boundaries">Before draft day</h2><ul><li>Confirm the official rules and the current unit pool.</li><li>Check whether late seats still have legal Tier 3 picks.</li><li>Confirm how divisions, standings, and playoff replacements work.</li></ul></section>
  </div></div>`,'/wbel/organizer',200,true);
}
