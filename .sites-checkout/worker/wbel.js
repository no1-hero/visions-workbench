function wbelPickerUnit(unit){
  return {...wbelRoster[unit.id],name:teamName(unit),element:unit.elementIds?.[0]??null,
    portrait:partyUnitPortrait(unit),job:customJobLabel(unit.jobs?.[0]?.name||''),
    jobs:(unit.jobs||[]).map(job=>customJobLabel(job.name)),groups:unitJobGroups(unit),elementName:elements[(unit.elementIds?.[0]||0)-1]||''};
}
function wbelUnitPickerDialog(id,title,records,rules,filters,actions='',allowRoleFilter=false){
  const standardFilters=formationUnitPickerControls(records,true,rules,allowRoleFilter).replaceAll('name="','name="draft-filter-').replaceAll('roster-kit-effects',id+'-kit-effects');
  return '<dialog class="client-stats-dialog wbel-unit-picker" id="'+e(id)+'" aria-labelledby="'+e(id)+'-title" closedby="any" data-wbel-unit-picker>'+
    '<div class="client-modal-title"><h2 id="'+e(id)+'-title">'+e(title)+'</h2><form method="dialog"><button type="submit" class="button client-enamel" aria-label="Close unit picker">Close</button></form></div>'+
    '<div class="party-stats-body wbel-picker-body"><div class="wbel-picker-rail"><p data-wbel-picker-context></p>'+
    '<div class="wbel-picker-controls"><label>Find a unit <input type="search" data-wbel-picker-query maxlength="100" placeholder="Name, job, or element" autocomplete="off"></label>'+
    filters+'<button type="button" class="button client-enamel" data-wbel-filter-reset>Reset filters</button></div>'+
    '<details class="wbel-picker-more" data-wbel-picker-fold open><summary>More unit filters</summary><div class="wbel-picker-standard" data-wbel-standard-filters>'+standardFilters+'</div></details></div><div class="wbel-picker-results"><p data-wbel-picker-status role="status"></p>'+
    '<div class="party-pick-grid wbel-unit-grid" data-wbel-picker-list'+(id==='wbel-draft-picker'?' data-draft-pool':'')+'></div>'+actions+'</div></div></dialog>';
}
const wbelPickerTier=unitPickerTierFacet().replaceAll('name="wbel-tier"','name="wbel-tier" data-wbel-picker-tier');
function wbelNavigation(current){
  const pages=[['/wbel','Overview'],['/wbel/units','Unit pool'],['/wbel/draft','Draft room'],
    ['/wbel/formation','Formation'],['/wbel/accuracy','Evasion &amp; Accuracy'],['/wbel/organizer','Organizer tools'],['/wbel/event-desk','Event Desk'],['/wbel/matches','Match reporting']];
  return '<nav class="wbel-links workshop-subnav" aria-label="WBEL tools">'+pages.map(([href,label])=>
    '<a href="'+href+'"'+(href===current?' aria-current="page"':'')+'>'+label+'</a>').join('')+'</nav>';
}
function wbelHub(shareToken=''){
  const unlisted=Boolean(shareToken);
  const organizerPath=unlisted?'/wbel/organizer/'+shareToken:'/wbel/organizer';
  return layout('WBEL','<div class="canvas client-frame wbel-page"><div class="client-titlebar"><h1>WBEL</h1><p class="workshop-page-lead">'+(unlisted?'Private tools for league organizers.':'Private tools for league organizers.')+'</p></div>'+
    '<div class="wbel-content wbel-main-panel">'+(unlisted?'':wbelNavigation('/wbel'))+'<nav class="workshop-workflow-grid" aria-label="Open a league tool">'+
    (unlisted?'':workshopAreaTile('/wbel/event-desk','Plan an event','Set the rules revision, deadlines, and readiness checks.','workshop-wbel-verify.svg')+
    workshopAreaTile('/wbel/draft','Open draft room','Check draft picks and build a six-unit core.','workshop-wbel-draft.svg',true)+
    workshopAreaTile('/wbel/formation','Build a WBEL team','Check a three-unit lineup against the league rules.','defense-unit.svg'))+
    workshopAreaTile(organizerPath,'Organizer tools','Review unit stats, example matchups, and pre-draft checks.','workshop-wbel-verify.svg')+'</nav>'+
    '<dl class="wbel-rules"><dt>Draft six</dt><dd>At most two Tier 1; at least one Tier 2 and one Tier 3. At most one Light and one Dark unit in your core.</dd>'+
    '<dt>Field three</dt><dd>Use at least two from your core. Bring no more than one Tier 1, and pair it with a Tier 3.</dd>'+
    '<dt>Use a flex once</dt><dd>The third slot can be an unused Tier 2 or Tier 3 from the sheet. Flex usage resets for playoffs. No Commander abilities.</dd></dl>'+
    '<p class="team-footnote">Uses the supplied league cost sheet. Tournament cost is separate from game cost. Enter a cap only if your event has one. '+(unlisted?'':'The draft room stores picks in this browser. ' )+'Check official availability and rulings with the organizer.</p></div></div>','/wbel',200,true);
}
function wbelBadge(unit,pool=wbelRoster){
  const row=unit?.id&&Object.hasOwn(pool,unit.id)?pool[unit.id]:null;
  if(!row||row.eligible===null)return 'Needs confirmation';
  if(!row.eligible)return 'Banned';
  return 'T'+row.tier+' · '+row.cost+' WBEL cost';
}
function wbelMatchDayPanel(){
  return '<section class="wbel-player-panel" data-wbel-match-day aria-labelledby="wbel-match-day-title"><h2 id="wbel-match-day-title">My Match Day</h2>'+
    '<p data-wbel-day-summary>No saved Event Desk schedule in this browser.</p><dl data-wbel-day-times hidden></dl>'+
    '<nav aria-label="Match day links"><a href="/wbel/event-desk">Event Desk</a><a href="/map-browser">Map Browser</a><a href="/wbel/matches">Match reporting</a></nav>'+
    '<section class="wbel-player-match" aria-label="Player match"><h3>Player match</h3>'+
    '<dl data-wbel-player-match></dl><nav aria-label="Match preparation" data-wbel-match-actions></nav>'+
    '<template data-wbel-map-index>'+wbelEventMapChoices().map(([key,name])=>'<span data-key="'+e(key)+'">'+e(name)+'</span>').join('')+
    '</template><small>Only organizer-supplied details from this browser’s saved plan appear here.</small></section></section>';
}
function wbelDraftReadinessPanel(){
  return '<section class="wbel-player-panel" data-wbel-draft-readiness aria-labelledby="wbel-readiness-title"><h2 id="wbel-readiness-title">Draft readiness</h2>'+
    '<p data-wbel-ready-summary>Waiting for lineup checks.</p><ul data-wbel-ready-facts aria-label="Lineup summary"></ul><div data-wbel-ready-detail></div>'+
    '<nav aria-label="Draft readiness links"><a href="#wbel-formation-check">Review checks</a><a href="#wbel-draft-core">Review draft core</a><a href="/wbel/draft">Draft room</a></nav></section>';
}
function wbelCheckPanel(records,members,suppressedCommander,rules,allowRoleFilter=false){
  const roster=Object.fromEntries(records.flatMap(unit=>Object.hasOwn(wbelRoster,unit.id)?[[unit.id,wbelPickerUnit(unit)]]:[]));
  for(const member of members)if(member.items.unit&&!Object.hasOwn(roster,member.items.unit.id))
    roster[member.items.unit.id]={name:teamName(member.items.unit),eligible:null,element:member.items.unit.elementIds?.[0]??null};
  const data=JSON.stringify(roster).replaceAll('<','\\u003c');
  return '<section class="wbel-check" id="wbel-formation-check" tabindex="-1" data-wbel-check aria-label="WBEL lineup check">'+
    '<div class="wbel-check-heading"><strong data-wbel-verdict role="status">Checking formation…</strong></div>'+
    (suppressedCommander?'<p>Commander effects from the incoming build were removed in WBEL mode.</p>':'')+
    '<ul class="wbel-battle-units" data-wbel-battle-units aria-label="WBEL battle slots"></ul>'+
    '<p class="wbel-cost-context" data-wbel-cost></p><p class="team-footnote">Checks WBEL eligibility only. Eras tiers (Ubers, OU, RUBL, RU, etc.) are separate labels.</p><ul data-wbel-issues hidden></ul>'+
    '<details id="wbel-draft-core" data-wbel-roster><summary><strong>Draft core</strong> <small data-wbel-core-status></small></summary>'+
    '<div data-wbel-core class="wbel-core-slots"></div><ul data-wbel-core-issues hidden></ul>'+
    '<div class="wbel-flex-controls"><label>Event cost cap <input type="number" data-wbel-cap min="1" max="9999" step="1" inputmode="numeric" placeholder="Not set"></label>'+
    '<button type="button" class="button client-enamel" data-wbel-use-flex hidden></button>'+
    '<button type="button" class="button client-enamel" data-wbel-reset-flex hidden>Reset for playoffs</button></div>'+
    '<div data-wbel-burned></div><div class="wbel-core-links"><a href="/wbel/draft">Open draft room</a><small>Saved in this browser</small></div></details>'+
    wbelUnitPickerDialog('wbel-core-picker','Choose a core unit',records,rules,wbelPickerTier,'<button type="button" class="button client-enamel wbel-core-clear" data-wbel-core-clear hidden>Clear this slot</button>',allowRoleFilter)+
    '<noscript><p>The live league check and local draft tracker need JavaScript.</p></noscript>'+
    '<script type="application/json" data-wbel-data>'+data+'</script></section>';
}

async function wbelDraftPage(allowRoleFilter=false){
  const [units,rules]=await Promise.all([tableData('units'),tableData('team-rules')]);
  const records=Object.values(units);
  const roster=Object.fromEntries(records.flatMap(unit=>Object.hasOwn(wbelRoster,unit.id)?[[unit.id,wbelPickerUnit(unit)]]:[]));
  const data=JSON.stringify(roster).replaceAll('<','\\u003c');
  return layout('WBEL Draft Room',`<div class="canvas client-frame wbel-page wbel-draft-room"><div class="client-titlebar"><h1>WBEL Draft Room</h1><p class="workshop-page-lead">Draft teams. Picks stay in this browser.</p></div>
  <div class="wbel-content wbel-draft" data-wbel-draft>
    ${wbelNavigation('/wbel/draft')}
    <p class="team-footnote">This board is not the official draft record. Use the organizer’s seat order. Nothing is shared automatically.</p><p data-draft-capacity></p>
    <div class="wbel-draft-bar"><div><strong data-draft-turn role="status">Loading draft…</strong><div data-draft-status aria-live="polite"></div></div><button type="button" data-draft-undo>Undo pick</button></div>
    <details><summary>Set the draft order or load a saved board</summary><form data-draft-setup class="wbel-draft-controls">
      <label>Seats <select name="seats"><option>8</option><option>20</option><option>32</option><option>40</option></select></label>
      <label>Pick order <select name="order"><option value="linear">Linear</option><option value="snake">Snake (practice)</option></select></label>
      <button>Start new board</button><button type="button" data-draft-save>Export board</button>
      <label>Import board <input type="file" data-draft-load accept="application/json,.json"></label>
    </form></details>
    <div class="wbel-draft-board"><section><h2>Available pool</h2><p>Open the unit picker to draft for the team on the clock or queue a unit for the team you’re viewing.</p><button class="button client-enamel" type="button" aria-haspopup="dialog" aria-controls="wbel-draft-picker" data-draft-open-picker>Open unit picker</button></section>
    <section><h2>Draft board</h2><label>Team roster <select data-draft-seat></select></label><label class="wbel-draft-seat-name">Team name <input data-draft-seat-name maxlength="40" placeholder="Optional"></label><button type="button" data-draft-follow>Follow current pick</button><ol data-draft-core></ol><div class="wbel-draft-meters" data-draft-meter></div><button type="button" data-draft-formation>Check this core in Formation</button>
    <h3>Queue for this seat</h3><p class="team-footnote">Only the first currently legal queued unit is picked, and only when you press the button.</p><ol data-draft-queue></ol><button type="button" data-draft-pick-queue>Pick next legal queued unit</button>
    <h3>Recent picks</h3><ol data-draft-log reversed></ol></section></div>
    ${wbelUnitPickerDialog('wbel-draft-picker','Draft or queue a unit',records,rules,wbelPickerTier+unitPickerRadioFacet({key:'draft-availability',label:'Availability',defaultValue:'legal',inline:true,options:[['legal','Legal now'],['all','All matches'],['drafted','Drafted']]}),
    '<p data-draft-picker-feedback aria-live="polite"></p>',allowRoleFilter)}
    <script type="application/json" data-draft-roster>${data}</script>
    <noscript>The draft board needs JavaScript.</noscript>
  </div></div>`,'/wbel/draft',200,true);
}
