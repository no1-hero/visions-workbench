// Publish only approved player-facing data. A system proposal does not apply it to the live roster.
const trackerSystemChanges = [
  {id:'map-job-coverage',title:'Map Browser action coverage',scope:'Full roster',status:'Audit checkpoint',
    description:'Follow blocked, partial, and modeled actions across every job family.',
    render:renderTrackerMapCoverage},
  {id:'balance-proposals',title:'Balance proposals',scope:'December 10 review',status:'Proposal · not applied',
    description:'Current balance proposals, developer MA3 benchmarks, and Christmas Triple Strike.',
    render:trackerBalancePacket},
  {id:'bsu-all',title:'B.S.U (all)',scope:'Base Stat Update',status:'Applied to Workshop stats',
    description:'Before and after for all eight stats of 114 eligible original UR units and 44 previously adjusted collaboration units.',
    render:trackerBsuProposal},
  {id:'balance-evidence',title:'Balance Evidence',scope:'Organizer and balance review',status:'Archive and matched benchmarks',
    description:'Compare MA2 → MA3, inspect penetration by hit scope, and separate proposed edits from server evidence.',
    render:trackerBalanceEvidence},
  {id:'penetration-budget',title:'Penetration budget',scope:'TEST kits and reworks',status:'Proposal · not applied',
    description:'Bruiser baselines, tier limits, and moving permanent Unit and Area penetration to eligible gear.',
    render:trackerPenetrationProposal}
];
const trackerBsuSummary=rows=>rows.reduce((out,row)=>{
  const count=row[4].filter(([before,after])=>after>before).length;
  out.increases+=count;out.changed+=Number(count>0);return out;
},{increases:0,changed:0});
const trackerSystemChangeHref=id=>'/rework-tracker?system='+encodeURIComponent(id);
function trackerSystemChangesSection(){
  return '<section class="rework-section" id="system-changes" aria-labelledby="system-changes-title">'+
    '<div class="rework-section-head"><h2 id="system-changes-title">System Changes</h2>'+
    '<p>Roster-wide and ruleset changes, separate from individual kit reworks.</p></div>'+
    '<ul class="rework-cards rework-system-cards">'+trackerSystemChanges.map(change=>
      '<li class="rework-proposal-tile"><a class="rework-proposal-card-link rework-system-card" href="'+e(trackerSystemChangeHref(change.id))+'">'+
      '<h3>'+e(change.title)+'</h3><p>'+e(change.description)+' <small class="rework-inline-status">'+e(change.status)+'</small></p><span class="rework-proposal">View proposal</span></a></li>').join('')+'</ul></section>';
}
const trackerBsuNormalize=value=>value.normalize('NFKD').replace(/\p{Mark}/gu,'').replace(/[’‘]/g,"'").toLowerCase();
function trackerBsuProposal(url,proposal){
  if(url.searchParams.get('download')==='raw')return workshopProposalDownload('bsu-all');
  if(url.searchParams.get('download')==='rollback')return workshopProposalDownload('bsu-all',{rollback:true});
  const {stats,units,addenda,collabs,variants=[]}=workshopBsuProposal;
  const all=units.concat(collabs),collabIds=new Set(collabs.map(row=>row[0]));
  const originalSummary=trackerBsuSummary(units),collabSummary=trackerBsuSummary(collabs);
  const exceptionCount=collabs.reduce((count,row)=>count+(row[5]?.length??0),0);
  const unchangedCollabs=collabs.filter(row=>row[4].every(([before,after])=>before===after)).map(row=>row[1]);
  const wantedCohort=url.searchParams.get('cohort');
  const cohort=['original','collaboration'].includes(wantedCohort)?wantedCohort:'';
  const scope=cohort==='original'?units:cohort==='collaboration'?collabs:all;
  const q=(url.searchParams.get('q')??'').trim().slice(0,100);
  const tokens=trackerBsuNormalize(q).split(/\s+/).filter(Boolean);
  const tracks=[...new Set(all.map(row=>row[2]))].sort((a,b)=>a.localeCompare(b,'en'));
  const wanted=url.searchParams.get('track'),track=tracks.includes(wanted)?wanted:'';
  const exact=([id,name])=>Boolean(q)&&[id,name].some(value=>trackerBsuNormalize(value)===trackerBsuNormalize(q));
  const matches=scope.filter(([id,name,type])=>(!track||track===type)&&tokens.every(term=>trackerBsuNormalize(name+' '+id).includes(term)))
    .sort((a,b)=>Number(exact(b))-Number(exact(a))||a[1].localeCompare(b[1],'en'));
  const pageSize=16,last=Math.max(1,Math.ceil(matches.length/pageSize));
  const rawPage=url.searchParams.get('page')??'1',page=/^\d{1,3}$/.test(rawPage)?Math.max(1,Math.min(last,Number(rawPage))):1;
  const visible=matches.slice((page-1)*pageSize,page*pageSize);
  const requestedUnit=url.searchParams.get('unit');
  const focusUnit=requestedUnit?all.find(([id])=>id===requestedUnit):null;
  const href=(p=1,unit='')=>{
    const params=new URLSearchParams({system:proposal.id});
    if(q)params.set('q',q);
    if(cohort)params.set('cohort',cohort);
    if(track)params.set('track',track);
    if(p>1)params.set('page',String(p));
    if(unit)params.set('unit',unit);
    return '/rework-tracker?'+params+'#bsu-results';
  };
  const fmt=n=>n.toLocaleString('en-US');
  const value=(n,attributes='',before=n)=>'<td'+attributes+'>'+fmt(n)+
    (n!==before?'<span class="rework-bsu-delta" aria-label="'+e(fmt(n-before)+' increase')+'">+'+fmt(n-before)+'</span>':'')+'</td>';
  const table=(name,rows,exceptions)=>'<table class="rework-change-table rework-stat-comparison" aria-label="'+e(name+' stat comparison')+'">'+
    '<colgroup span="1"></colgroup><colgroup span="2"></colgroup><colgroup span="2"></colgroup>'+
    '<thead><tr><th scope="col" rowspan="2">Stat</th><th scope="colgroup" colspan="2">Raw</th><th scope="colgroup" colspan="2">Basic</th></tr>'+
    '<tr><th scope="col" class="rework-value-before">Before</th><th scope="col" class="rework-value-after">After</th>'+
    '<th scope="col" class="rework-value-before">Before</th><th scope="col" class="rework-value-after">After</th></tr></thead>'+
    '<tbody>'+rows.map(([rawBefore,rawAfter,basicBefore,basicAfter],index)=>
      '<tr'+(rawBefore===rawAfter?' data-bsu-unchanged':' data-bsu-changed')+(exceptions.some(([stat])=>stat===stats[index])?' data-bsu-above-band':'')+'><th scope="row">'+e(stats[index])+'</th>'+
      value(rawBefore,' class="rework-value-before"')+value(rawAfter,' class="rework-value-after"',rawBefore)+
      value(basicBefore,' class="rework-value-before"')+value(basicAfter,' class="rework-value-after"',basicBefore)+'</tr>').join('')+'</tbody></table>';
  const unitHeader=([id,name,type,reference,rows])=>'<span class="rework-bsu-name">'+e(name)+'</span>'+
    '<span class="rework-bsu-track">'+e(type)+(collabIds.has(id)?' · Collaboration follow-up':'')+'</span>'+
    '<span class="rework-count">'+rows.filter(([before,after])=>before!==after).length+'/'+stats.length+' changed</span>';
  const item=row=>'<a class="rework-bsu-unit rework-bsu-card-link"'+(collabIds.has(row[0])?' data-bsu-collaboration':'')+
    ' href="'+e(href(page,row[0]))+'" aria-label="'+e('View Base Stat Update proposal: '+row[1])+'">'+unitHeader(row)+'</a>';
  const detail=row=>{
    const [id,name,type,reference,rows,exceptions=[]]=row;
    return '<article class="rework-bsu-unit rework-bsu-open"'+(collabIds.has(id)?' data-bsu-collaboration':'')+
      '><div class="rework-bsu-header">'+unitHeader(row)+'</div>'+
      '<div class="rework-bsu-detail"><p>Reference: '+e(reference)+' · <a class="wiki-link" href="'+e(pathFor({slug:id.toLowerCase().replaceAll('_','-')}))+'">Unit dossier</a></p>'+
      exceptions.map(([stat,ceiling])=>'<p class="rework-bsu-exception"><strong>Above-band '+e(stat)+' exception:</strong> Raw exceeds the normal upper limit of '+fmt(ceiling)+' to meet the 90% Basic floor with this unit’s own job growth.</p>').join('')+
      table(name,rows,exceptions)+'</div></article>';
  };
  const paging=last>1?'<nav class="rework-bsu-pages" aria-label="Proposal result pages">'+
    (page>1?'<a class="button client-enamel" rel="prev" href="'+e(href(page-1))+'">Previous</a>':'')+
    '<span>Page '+page+' of '+last+'</span>'+
    (page<last?'<a class="button client-enamel" rel="next" href="'+e(href(page+1))+'">Next</a>':'')+'</nav>':'';
  const addendum=addenda.length?'<section class="rework-section" aria-labelledby="bsu-addenda"><div class="rework-section-head">'+
    '<h2 id="bsu-addenda">Separate TEST addendum</h2><p>Not included in the 114 original UR units.</p></div><ul class="rework-cards">'+
    addenda.map(([name,stat,before,after])=>'<li><h3>'+e(name)+'</h3><p>Raw '+e(stat)+': <span class="rework-bsu-addendum-before">'+
      fmt(before)+'</span> → <strong>'+fmt(after)+'</strong></p></li>').join('')+'</ul></section>':'';
  const variantReview=variants.length?'<section class="rework-section" id="bsu-variants" aria-labelledby="bsu-variants-title">'+
    '<h2 id="bsu-variants-title">Original and TEST variants</h2><p>BSU applies to regular versions of units that also have a TEST variant. Regular and TEST are separate records; an unlisted regular target means no new edit in this export. Expand a pair to compare all eight raw stats.</p>'+
    variants.map(row=>{
      const deltas=stats.flatMap((stat,i)=>row.testBefore[i]===row.testTarget[i]?[]:
        [e(stat)+' '+fmt(row.testBefore[i])+' → '+fmt(row.testTarget[i])]);
      const summary=deltas.length?deltas.join(' · '):row.originalTarget?'TEST already matches approved target':'No Original BSU target; TEST unchanged';
      return '<details class="rework-bsu-method" data-bsu-test-id="'+e(row.testId)+'"><summary>'+e(row.name)+' · '+summary+'</summary>'+
        (row.approvedHpOverride?'<p><strong>Queen TEST bruiser HP:</strong> Basic '+fmt(row.approvedHpOverride.basicBefore)+' → '+fmt(row.approvedHpOverride.basicAfter)+' (before boards, mastery and gear).</p>':'')+
        '<div class="rework-bsu-table-wrap"><table><thead><tr><th>Raw stat</th><th>Original baseline</th><th>Original target</th><th>TEST baseline</th><th>TEST target</th></tr></thead><tbody>'+
        stats.map((stat,i)=>'<tr><th scope="row">'+e(stat)+'</th><td>'+fmt(row.originalBefore[i])+'</td><td>'+(row.originalTarget?fmt(row.originalTarget[i]):'—')+
          '</td><td>'+fmt(row.testBefore[i])+'</td><td>'+fmt(row.testTarget[i])+'</td></tr>').join('')+'</tbody></table></div></details>';
    }).join('')+'</section>':'';
  const summary=(focusUnit?'Showing '+focusUnit[1]+' only':requestedUnit?'No proposal for this unit':matches.length?'Showing '+((page-1)*pageSize+1)+'–'+((page-1)*pageSize+visible.length)+' of '+matches.length+' matching units':'No matching units');
  const results=(focusUnit?detail(focusUnit):!requestedUnit&&visible.length?'<div class="rework-bsu-results">'+visible.map(item).join('')+'</div>'+paging:'<p><a class="wiki-link" href="'+
      e(trackerSystemChangeHref(proposal.id))+'#bsu-results">Show all '+all.length+' units</a></p>');
  if(url.searchParams.get('view')==='filter-results')return json({html:results,summary});
  const title=focusUnit?focusUnit[1]+' · Base Stat Update':proposal.title;
  return layout(title,'<div class="canvas client-frame rework-tracker rework-comparison"><header class="client-titlebar"><h1>'+
    e(title)+'</h1></header><div class="rework-body">'+
    '<div class="rework-bsu-overview"><nav class="rework-bsu-back" aria-label="Proposal navigation">'+
    '<a class="wiki-link" href="/rework-tracker#system-changes">Back to System Changes</a>'+
    (requestedUnit?'<a class="wiki-link" href="'+e(href(page))+'">Back to unit proposals</a>':'')+'</nav>'+
    '<p><a class="button client-enamel" href="/rework-tracker?system=bsu-all&amp;download=raw" download>Download raw BSU edits (CSV)</a> <a class="button client-enamel" href="/rework-tracker?system=bsu-all&amp;download=rollback" download>Download BSU rollback (CSV)</a> <small>Rollback reverses Raw edits. Only revert rows this proposal changed and that still match its proposed value.</small></p>'+
    '<p class="rework-bsu-summary"><strong class="rework-system-state">'+e(proposal.status)+'</strong> <span>'+fmt(all.length)+' units and '+fmt(all.length*stats.length)+' stat comparisons</span></p>'+
    '<ul class="rework-bsu-cohort-summary">'+
    '<li><a class="wiki-link" href="'+e(trackerSystemChangeHref(proposal.id)+'&cohort=original#bsu-results')+'">View original UR units</a><span>'+fmt(units.length)+' eligible original UR units · '+fmt(originalSummary.increases)+' raw increases</span></li>'+
    '<li><a class="wiki-link" href="'+e(trackerSystemChangeHref(proposal.id)+'&cohort=collaboration#bsu-results')+'">View collaboration units</a><span>'+fmt(collabSummary.increases)+' raw increases across '+fmt(collabSummary.changed)+' of '+fmt(collabs.length)+' previously adjusted units</span></li></ul>'+
    '<details class="rework-bsu-method"><summary>What Raw and Basic mean</summary>'+
    '<p><strong>Raw:</strong> Proposed edits to the game-data table. <strong>Basic:</strong> Max-job projection using the unit’s own existing growth, excluding boards, gear and battle effects.</p>'+
    '<p><strong>Before / After:</strong> Archived baseline and proposed value. A + number marks the increase.</p>'+
    '<p><strong>Collaboration follow-up:</strong> Uses the same original-percentile factoring and functional safeguards. “Before” includes the prior update. '+e(unchangedCollabs.join(', '))+' was reviewed and stays unchanged. '+fmt(exceptionCount)+' above-band ATK exceptions are marked in their unit reports.</p>'+
    '<p>Eligible regular variants are included in their normal BSU cohort. TEST-only edits are tracked separately and are not included in these cohort totals. <a class="wiki-link" href="#bsu-variants">Compare Original and TEST</a>.</p></details></div>'+
    '<section class="rework-section" id="bsu-results" aria-labelledby="bsu-results-title"><div class="rework-section-head"><h2 id="bsu-results-title">Unit proposals</h2>'+
    '<p id="bsu-results-list-count" role="status">'+e(summary)+'</p></div>'+
    (!focusUnit?
    '<form class="rework-filter" method="get" action="/rework-tracker#bsu-results" role="search" aria-label="Filter the Base Stat Update proposal" data-live-panel="bsu-results-list">'+
    '<input type="hidden" name="system" value="'+e(proposal.id)+'"><label>Unit name <input type="search" name="q" maxlength="100" placeholder="Example: Engelbert" value="'+e(q)+'"></label>'+
    '<label>Proposal group <select name="cohort"><option value="">All groups</option>'+
    '<option value="original"'+(cohort==='original'?' selected':'')+'>Original UR proposal</option>'+
    '<option value="collaboration"'+(cohort==='collaboration'?' selected':'')+'>Collaboration follow-up</option></select></label>'+
    '<label>Transcendence track <select name="track"><option value="">All tracks</option>'+
    tracks.map(type=>'<option'+(track===type?' selected':'')+'>'+e(type)+'</option>').join('')+'</select></label>'+
    livePanelSubmit('Apply filters')+'<a data-live-clear'+(q||track||cohort?'':' hidden')+' href="'+e(trackerSystemChangeHref(proposal.id))+'#bsu-results">Clear filters</a></form>':'')+
    '<div id="bsu-results-list">'+results+'</div>'+'</section>'+addendum+variantReview+'</div></div>',
    '/rework-tracker',200,true);
}

function trackerPenetrationProposal(url,proposal){
  // Archive-confirmed grants, not the derived stats of the unchanged Unit Browser.
  const equipment=[
    ['Aileen (TEST)','un-lw-p-ailt','Analysis','Area','Add one separate +20 Area effect to Elemental Spear +5/+6 for non-collaboration Earth spear main jobs. Preserve Pierce ATK +15, Earth ATK by tier (+15/+30), and +6 Reaction Block Rate +20.'],
    ['Prompto (TEST)','un-ff15-p-prmt','Customized Scope+','Unit','Valiant +5 (TEST) already grants +20 Unit; keep that single value. Remove its +20 Physical DR at confirmed Tier 2.'],
    ['Joker (TEST)','un-prs5-p-jokt','Take Your Heart','Unit','Use a Joker-only limited effect on the craftable Rebel Knife, not the synthetic Lv99 record.'],
    ['Queen (TEST)','un-prs5-p-qunt','Gifted and Upstanding Student Enhanced','Unit','Use a Queen-only limited effect on craftable Brass Knuckles.']
  ];
  const cuts=[
    ['Noctis (TEST)','un-ff15-p-nctt','Heir to the Lucian Throne','Unit','The fixed +40 is verified. Remove it without transferring it; keep Sky Hammer’s action-specific Area pen.'],
    ['Ignis','un-ff15-p-igns','Advisor’s Insight','Unit','Remove the verified +40. No replacement gear.'],
    ['Gladiolus','un-ff15-p-glds','Royal Shield','Area','Remove the verified +40. No replacement gear.']
  ];
  const rules=[["Bruisers", "40 attack-type pen and 40 appropriate defense-stat pen is a good baseline. Use DEF for a physical hit or SPR for a magical hit."], ["80 penetration", "Pair 80 in one of those lanes with 20 in the other. Allow 80 / 80 only when the selected subjob explicitly supplies that exception. Aranea’s 80 DEF / 40 Pierce is a reference, not a hard cap or new baseline."], ["Scale penetration", "Unit and Area Attack Resistance penetration cap at 40 for Tier 2 and 80 for Tier 1. Check the relevant lane at its peak, including temporary buffs and gear; Unit and Area never both apply to the same hit."], ["DR penetration", "Explicit +20 DR is reserved for Tier 1 by default. Tier 2 Physical DR pen is zero unless an MA3 budget specifically justifies an exception; Tier 3 receives no replacement DR pen in these proposals."], ["Passive grants", "Keep +40 DEF/SPR, attack-type or elemental penetration intact. Do not split a passive into +20 and another grant. Use an existing game effect as the precedent for any redesign."], ["Equipment decisions", "Remove a passive grant in full and add a separate +20 elsewhere only when the design explicitly calls for both. The named Unit/Area equipment decisions below are not a general conversion rule. Temporary effects can exceed the equipment value within their tier cap; +30 becomes +15 when a verified halving effect applies."]];
  const kitRows=[...equipment,...cuts].map(([name,slug,ability,lane,note])=>[
    name,ability,'Max ability level',lane,40,0,'Listed version only',name==='Queen (TEST)'?'Needs confirmation':'Not verified live',note
  ]);
  const gearRows=[
    ...['+5','+6'].map(rank=>['Aileen (TEST)','Elemental Spear',rank,'Area',0,20,'Non-collaboration Earth spear main jobs; Area hits only','Not verified live','Preserve all other weapon effects.']),
    ['Prompto (TEST)','Valiant (TEST)','+5','Unit',20,20,'Prompto (TEST); Unit hits only','Not verified live','Keep the grant once; no Unit change.'],
    ['Prompto (TEST)','Valiant (TEST)','+5','Physical DR',20,0,'Prompto (TEST); Physical damage only','Not verified live','Separate from the Unit grant.'],
    ['Joker (TEST)','Rebel Knife','+5','Unit',0,20,'Joker-only bestowed effect on craftable weapon; Unit hits only','Not verified live','Not the synthetic Lv99 item. Future +6 is not an existing archive rank.'],
    ['Queen (TEST)','Brass Knuckles','+5','Unit',0,20,'Queen-only bestowed effect on craftable weapon; Unit hits only','Needs confirmation','Future +6 is not an existing archive rank.']
  ];
  if(url.searchParams.get('download')==='csv'&&url.searchParams.get('schema')==='legacy')
    return proposalCsvDownload('wotv-penetration-budget-proposal.csv',
      ['section','unit','record','lane','proposal'],[
        ...rules.map(([name,rule])=>['Build limits','',name,'',rule]),
        ...kitRows.concat(gearRows).map(([unit,source,rank,lane,before,after,eligibility,status,note])=>
          ['Penetration',unit,source+' '+rank,lane,before+' → '+after+' · '+eligibility+' · '+status+' · '+note])
      ]);
  if(url.searchParams.get('download')==='csv')
    return proposalTableDownload('wotv-penetration-budget-proposal.csv',
      ['unit','source','rank','penetration_lane','archive_points','proposal_points','eligibility','server_status','notes'],
      [...kitRows,...gearRows]);
  const list=(rows,kind)=>'<div class="rework-pen-budget-rows">'+rows.map(([name,slug,passive,lane,note])=>
    '<article class="rework-pen-budget-row" data-pen-equipment="'+e(kind)+'">'+
    '<h3><a class="wiki-link" href="/pages/'+e(slug)+'">'+e(name)+'</a></h3>'+
    '<p><strong>'+e(passive)+'</strong> · '+e(lane)+' Attack Resistance penetration</p>'+
    '<p>'+(kind==='proposed'?'Remove the full +40 from the kit; allow the separately approved +20 equipment effect. ':'')+e(note)+'</p></article>').join('')+'</div>';
  return layout(proposal.title,'<div class="canvas client-frame rework-tracker rework-comparison"><header class="client-titlebar"><h1>'+
    e(proposal.title)+'</h1></header><div class="rework-body">'+
    '<div class="rework-bsu-overview"><nav class="rework-bsu-back" aria-label="Proposal navigation"><a class="wiki-link" href="/rework-tracker#system-changes">Back to System Changes</a></nav>'+
    '<p class="rework-bsu-summary"><strong class="rework-system-state">'+e(proposal.status)+'</strong> <span>Archive values are the starting point. Proposed changes are not server confirmations.</span></p><p class="rework-download-row"><a class="button client-enamel" href="/rework-tracker?system=penetration-budget&amp;download=csv" download>Download CSV</a></p></div>'+
    '<section class="rework-section" aria-labelledby="pen-budget-rules"><h2 id="pen-budget-rules">Build limits</h2>'+
    '<dl class="rework-pen-budget-rules">'+
    rules.map(([name,rule])=>'<dt>'+e(name)+'</dt><dd>'+e(rule)+'</dd>').join('')+
    '</dl><p>Read penetration against a single eligible hit: attacker grant, timing, hit scope and damage type. Enemy-side reductions are not sources of attacker penetration. Use the <a class="wiki-link" href="/rework-tracker?system=balance-evidence">Balance Evidence report</a> to review the underlying records.</p></section><section class="rework-section" aria-labelledby="pen-budget-first-pass"><h2 id="pen-budget-first-pass">First equipment pass</h2>'+
    list(equipment,'proposed')+'<p><a class="wiki-link" href="/rework-tracker?system=balance-proposals">See current unit proposals and MA3 comparisons</a></p><details class="rework-bsu-method"><summary>Verified cuts without replacement equipment</summary>'+list(cuts,'cut')+'</details></section></div></div>','/rework-tracker',200,true);
}

function proposalAbilityRefs(unit){
  const abilities=new Map();
  for(const change of unit?.changes??[])for(const record of change.archiveRecords?.abilities??[]){
    if(/^SK[A-Z0-9_]+$/.test(record.id))abilities.set(record.id,record);
  }
  return [...abilities.values()];
}
function proposalReferenceLinks(rows){
  return rows.length?'<div class="rework-ability-refs"><strong>Ability refs</strong> '+rows.map(row=>
    '<a class="wiki-link" href="#source-'+e(row.id)+'">'+e(playerArchiveName(row.name,'Ability details'))+'</a>'
  ).join(' ')+'</div>':'';
}
function trackerBalancePacket(url,proposal){
  if(url.searchParams.get('download')==='raw')return workshopProposalDownload('balance-proposals');
  if(url.searchParams.get('download')==='csv')return workshopKitProposalCsv({legacy:url.searchParams.get('schema')==='legacy'});
  if(url.searchParams.get('download')==='markdown')return workshopProposalMarkdown();
  const packet=workshopBalancePacket;
  const list=rows=>'<ul>'+rows.map(text=>'<li>'+e(playerArchiveProse(text))+'</li>').join('')+'</ul>';
  const section=(id,title,body)=>'<section class="rework-section" aria-labelledby="'+e(id)+'"><h2 id="'+e(id)+'">'+e(title)+'</h2>'+body+'</section>';
  const jump=(id,title)=>'<a class="wiki-link" href="#'+e(id)+'">'+e(title)+'</a>';
  const archiveRefs=new Map();
  const addRefs=rows=>{for(const r of rows)archiveRefs.set(r.id,r);return proposalReferenceLinks(rows);};
  const units=packet.units.map(row=>{
    const archive=row.compare?'/rework-tracker?proposal='+encodeURIComponent(row.slug):'/pages/'+encodeURIComponent(row.slug);
    const refs=addRefs(proposalAbilityRefs(workshopRawKitProposal().units.find(u=>u.changes.some(c=>c.changeId.startsWith(row.id+'-')))));
    return '<article class="rework-proposal-slu" id="balance-'+e(row.id)+'">'+
      '<h3>'+e(row.name)+'</h3><div class="rework-proposal-copy">'+list(row.proposal)+refs+'</div><a class="wiki-link rework-proposal-ref" href="'+e(archive)+'">'+
      (row.compare?'Compare archived Original and TEST':'Open archive dossier')+'</a></article>';
  }).join('');
  const vc=packet.tournament;
  const vcRefs=addRefs(proposalAbilityRefs(workshopRawKitProposal().visionCardAbility));
  const refCards=[...archiveRefs.values()].map(r=>'<article class="rework-source-record" id="source-'+e(r.id)+'"><h3>'+e(playerArchiveName(r.name,'Ability details'))+'</h3><p>'+e(playerArchiveProse(r.description)||'No English description available.')+'</p></article>').join('');
  return layout(proposal.title,'<div class="canvas client-frame rework-tracker rework-comparison"><header class="client-titlebar"><h1>'+e(proposal.title)+
    '</h1></header><div class="rework-body"><div class="rework-bsu-overview">'+
    '<nav class="rework-bsu-back" aria-label="Proposal navigation"><a class="wiki-link" href="/rework-tracker#system-changes">Back to Rework Tracker</a></nav>'+
    '<p class="rework-bsu-summary"><strong class="rework-system-state">'+e(proposal.status)+'</strong><time datetime="'+e(packet.date)+'">December 10, 2026</time></p>'+
    '<p>'+e(packet.scope)+'</p><p class="rework-download-row"><a class="button client-enamel" href="/rework-tracker?system=balance-proposals&amp;download=markdown" download>Download proposal (Markdown)</a> <a class="button client-enamel" href="/balance-handoff">Short balance report</a> <a class="button client-enamel" href="/rework-tracker?system=balance-proposals&amp;download=csv" download>Download kit and weapon CSV</a></p><nav class="rework-jumps" aria-label="Jump to proposal sections">'+
    [jump('open-decisions','Resolved decisions'),jump('kit-rules','Kit rules'),jump('unit-changes','Unit proposals'),jump('ma3-benchmark','MA3 benchmark'),jump('weapon-ranks','Weapon +5 → +6'),jump('christmas-triple-strike','Christmas Triple Strike'),jump('playtest-standard','Playtest standard')].join(' ')+
    '</nav></div>'+
    section('open-decisions','Resolved decisions','<p><a class="wiki-link" href="/balance-handoff">Short balance report</a>: Before → After, with exact ability references. The notes below are the full proposal.</p>')+
    section('kit-rules','Kit rules',list(packet.rules)+'<p><a class="wiki-link" href="/rework-tracker?system=penetration-budget">View the penetration budget and equipment audit</a></p>')+
    section('unit-changes','Unit proposals','<div class="rework-proposal-slu-list">'+units+'</div>')+
    section('ma3-benchmark','Developer MA3 benchmark',list(packet.benchmarks))+
    section('weapon-ranks','Weapon +5 → +6','<dl class="rework-pen-budget-rules">'+packet.equipmentRanks.map(([name,note])=>'<dt>'+e(name)+'</dt><dd>'+e(note)+'</dd>').join('')+'</dl>')+
    section('christmas-triple-strike',vc.title,'<p><strong>Selected proposal · not applied</strong></p><p>'+e(vc.proposed)+'</p><p>'+e(vc.baseline)+'</p>'+vcRefs+list(vc.alternatives))+
    section('playtest-standard','Playtest standard',list(packet.playtest))+'<div class="rework-source-records">'+refCards+'</div>'+
    '</div></div>','/rework-tracker',200,true);
}
