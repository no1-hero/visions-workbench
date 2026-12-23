const workshopReleaseStatuses=['Not started','In progress','Blocked','Staged','Live'];
const workshopReleaseStreams=[
  ['map','Map Browser parity'],['wbel','WBEL'],['balance','Balance and handoffs'],['ux','Site UX']
];
function workshopReleaseWork(roadmap){
  const rows=[
    {id:'map-action-parity',stream:'map',title:'Resolve remaining roster actions',priority:'P0',status:'In progress',dependency:'Archive rules, focused execution tests, and full roster audit',evidence:'/rework-tracker?system=map-job-coverage',phase:-30,decision:'Keep unverified effects open; continue independent families.'},
    {id:'map-reraise-floor',stream:'map',title:'Verify the zero-HP Reraise edge',priority:'P1',status:'Blocked',dependency:'A confirmed example where Healing Power Down leaves no recovery',evidence:'/rework-tracker?system=map-job-coverage',phase:-21,decision:'When reduced recovery reaches zero, does Reraise restore 1 HP or fail?'},
    {id:'wbel-draft-room',stream:'wbel',title:'Local WBEL Draft Room',priority:'P1',status:'Live',dependency:'Not publicly available',evidence:'/changelog',phase:-14,decision:''},
    {id:'wbel-organizer-review',stream:'wbel',title:'Review organizer tools and league readiness',priority:'P1',status:'In progress',dependency:'Private league review',evidence:'/wbel',phase:-14,decision:''},
    {id:'balance-handoff',stream:'balance',title:'Review outstanding balance and handoff proposals',priority:'P1',status:'In progress',dependency:'Verify exact final changes against the approved proposal',evidence:'/balance-handoff',phase:-7,decision:'Only approved changes enter the build-ready handoff.'},
    {id:'ux-data-views',stream:'ux',title:'Filtered catalog and usage summaries',priority:'P2',status:'Live',dependency:'Archive results, live filters, and verified usage denominator',evidence:'/changelog',phase:-7,decision:''},
    {id:'ux-release-tracker',stream:'ux',title:'Release planning and evidence layout',priority:'P2',status:'Live',dependency:'Legacy links and editable planning fields verified',evidence:'/changelog',phase:-3,decision:''},
    {id:'ux-release-gate',stream:'ux',title:'Approve the next release',priority:'P0',status:'Blocked',dependency:'Review verified changes and any remaining gaps',evidence:'/changelog',phase:0,decision:'Which verified changes are approved to release, and on what date?'}
  ];
  const rank={P0:0,P1:1,P2:2};
  for(const item of roadmap){
    if(item.state==='Reference')continue; // Preserve reference items below, not as open tasks.
    const priority=item.state==='Next'?'P1':'P2', stage=priority==='P1'?-14:-7;
    rows.push({id:'roadmap-'+wikiSlug(item.title),stream:'balance',title:item.title,priority,
      status:item.state==='Research'?'In progress':item.state==='On hold'?'Blocked':'Not started',
      dependency:item.note??'',evidence:'#roadmap',phase:stage,decision:item.state==='On hold'?'Confirm readiness to resume; current proposal is not a commitment.':''});
  }
  return rows.sort((a,b)=>a.phase-b.phase||rank[a.priority]-rank[b.priority]);
}
function workshopReleaseBoardIntro(){
  return '<section class="release-board-callouts" aria-label="Next decision and biggest blocker">'+
    '<div><strong>Next decision</strong><p>Confirm release scope and date to set the timeline.</p></div>'+
    '<div><strong>Biggest blocker</strong><p>Complete the remaining Map Browser actions and rerun the roster audit.</p></div></section>';
}
function workshopReleaseWorkTable(rows,streams){
  return streams.map(([id,label])=>{
    const active=rows.filter(r=>r.stream===id);
    return '<section class="release-workstream" aria-label="'+e(label)+'"><h3>'+e(label)+'</h3><div class="release-table-wrap">'+
      '<table class="release-table"><thead><tr><th scope="col">Task</th><th scope="col">Priority</th><th scope="col">Dependency and decision</th><th scope="col">Status</th><th scope="col">Due</th></tr></thead><tbody>'+
      active.map(r=>'<tr data-release-task="'+e(r.id)+'" data-base-status="'+e(r.status)+'" data-release-evidence="'+(r.status==='Live'?'1':'0')+'">'+
        '<th scope="row"><a href="'+e(r.evidence)+'">'+e(r.title)+'</a><small data-release-flags></small></th>'+
        '<td>'+e(r.priority)+'</td><td>'+e(r.dependency)+(r.decision?'<small>'+e(r.decision)+'</small>':'')+'</td>'+
        '<td><span data-release-status-read>'+e(r.status)+'</span><label class="release-edit" hidden><span class="report-visually-hidden">Status for '+e(r.title)+'</span><select data-release-field="status">'+
        workshopReleaseStatuses.map(s=>'<option'+(s===r.status?' selected':'')+'>'+e(s)+'</option>').join('')+'</select></label></td>'+
        '<td><span data-release-due-read>—</span><label class="release-edit" hidden><span class="report-visually-hidden">Due date for '+e(r.title)+'</span><input type="date" data-release-field="due"></label></td></tr>').join('')+'</tbody></table></div></section>';
  }).join('');
}
function workshopReleaseEffort(progress,streams){
  const columns=progress?['Hours used','Hours remaining','Variance vs plan']:['Estimated hours','Budget hours'];
  return '<div class="release-table-wrap"><table class="release-table" data-release-effort><thead><tr><th scope="col">Workstream</th>'+
    columns.map(v=>'<th scope="col">'+v+'</th>').join('')+'</tr></thead><tbody>'+
    streams.map(([id,label])=>'<tr data-release-stream="'+id+'"><th scope="row">'+e(label)+'</th>'+
      (progress?['used'].map(key=>workshopReleaseInput(key,label)).join('')+
        '<td data-release-calc="remaining">—</td><td data-release-calc="variance">—</td>':['estimated','budget'].map(key=>workshopReleaseInput(key,label)).join(''))+'</tr>').join('')+
    '</tbody></table></div>';
}
function workshopReleaseInput(key,label){
  const title={estimated:'Estimated hours',budget:'Budget hours',used:'Hours used'}[key]+' for '+label;
  return '<td><span data-release-effort-read="'+key+'">—</span><label class="release-edit" hidden><span class="report-visually-hidden">'+e(title)+'</span><input type="number" data-release-hours="'+key+'" min="0" max="100000" step="0.25" inputmode="decimal"></label></td>';
}
function workshopReleaseCoverage(coverage){
  const totals=coverage?.totals, source=coverage?.source??'';
  // v5.14 changes planning and WBEL only; it inherits the verified v5.13 simulator build.
  const inherited=workshopReleaseVersion==='5.14'&&source.startsWith('v5.13 release audit')||
    ['5.16','5.17','5.18','5.19','5.20','5.21'].includes(workshopReleaseVersion)&&source.startsWith('v5.15 release audit');
  const liveAudit=inherited||source.startsWith('v'+workshopReleaseVersion+' release audit');
  const format=(v)=>Number.isFinite(v)?v.toLocaleString('en-US'):'—';
  const live=liveAudit?totals:['5.15','5.16','5.17','5.18','5.19','5.20','5.21'].includes(workshopReleaseVersion)?[3345,280,1136,4687,4687]:
    ['5.13','5.14'].includes(workshopReleaseVersion)?[3345,308,1144,4652,4652]:null;
  const staged=liveAudit?null:totals;
  const row=(kind,values,blank)=>'<tr><th scope="row">'+kind+'</th>'+
    (values?[values[0],values[1],values[2],values[1]+values[2]].map(v=>'<td>'+format(v)+'</td>').join('')+
      '<td>'+format(values[3])+' / '+format(values[4])+'</td>':'<td colspan="5">'+blank+'</td>')+'</tr>';
  return '<section class="release-coverage" aria-labelledby="release-coverage-title"><h3 id="release-coverage-title">Map Browser action coverage</h3>'+
    '<div class="release-table-wrap"><table class="release-table"><thead><tr><th scope="col">Build</th><th scope="col">Roster</th><th scope="col">Blocked</th><th scope="col">Partial</th><th scope="col">Incomplete</th><th scope="col">Smoke checks</th></tr></thead><tbody>'+
    row('Live v'+e(workshopReleaseVersion),live,'No matching live audit available.')+
    row('Staged',staged,'No newer staged audit in this build.')+'</tbody></table></div>'+
    '<p>Smoke checks are not proof of full parity. <a href="/rework-tracker?system=map-job-coverage">Roster evidence</a> · <a href="/changelog">Release evidence</a></p></section>';
}
function workshopReleaseTimeline(rows){
  const milestones=[
    [-30,'Lock scope and sources'],[-21,'Resolve blocking rules'],[-14,'Review competition readiness'],
    [-7,'Run regression and review the handoff'],[-3,'Review staged results'],[0,'Release only after approval']
  ];
  return '<p>Relative planning order, not promised dates. A personal target date resolves calendar dates in Central time.</p>'+
    '<label class="release-edit" hidden>Target release date <input type="date" data-release-target></label>'+
    '<ol class="release-timeline">'+milestones.map(([offset,title])=>'<li><div><span class="release-milestone" data-release-offset="'+offset+'">'+
      (offset===0?'Launch day':'T−'+(-offset))+'</span><strong>'+e(title)+'</strong></div><ul>'+
      rows.filter(r=>r.phase===offset&&r.status!=='Live').map(r=>'<li><a href="'+e(r.evidence)+'">'+e(r.title)+'</a></li>').join('')+'</ul></li>').join('')+'</ol>';
}
function workshopReleaseTabs(roadmap,coverage,sections,preferred='workstreams',owner=false){
  const streams=workshopReleaseStreams.filter(([id])=>owner||id!=='wbel');
  const rows=workshopReleaseWork(roadmap).filter(row=>owner||row.stream!=='wbel');
  const tab=(id,title,contents)=>'<section class="release-tab-panel" id="'+id+'" data-release-panel aria-labelledby="'+id+'-title"><h2 id="'+id+'-title">'+title+'</h2>'+contents+'</section>';
  return '<div data-release-board data-release-default="'+e(preferred)+'">'+workshopReleaseBoardIntro()+
    '<nav class="release-tab-bar" aria-label="Release planning views">'+[
      ['workstreams','Workstreams'],['planned-effort','Planned Effort'],['actual-progress','Actual Progress'],['release-timeline','Release Timeline']
    ].map(([id,label])=>'<a href="#'+id+'" data-release-tab="'+id+'">'+label+'</a>').join('')+'</nav>'+
    '<div class="release-plan-toggle"><button type="button" data-release-edit-toggle aria-pressed="false" hidden>Personal planning</button><span data-release-local-status role="status"></span></div>'+
    tab('workstreams','Workstreams',sections.focus+workshopReleaseWorkTable(rows,streams)+sections.caption+sections.roadmap+sections.variants)+
    tab('planned-effort','Planned Effort','<p>Unknown estimates and budgets stay blank.</p>'+workshopReleaseEffort(false,streams))+
    tab('actual-progress','Actual Progress','<p>Remaining = budget − used. Variance = used − estimate. No result until both inputs are known.</p>'+
      workshopReleaseEffort(true,streams)+workshopReleaseCoverage(coverage)+sections.observed+sections.links)+
    tab('release-timeline','Release Timeline',workshopReleaseTimeline(rows))+'</div><script defer src="/release-board.v2.js"></script>';
}
