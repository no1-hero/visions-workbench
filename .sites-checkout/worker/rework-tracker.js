function trackerKitAbilities(unit,abilities){
  const rows=new Map(),variant=unit.id.split('_').at(-1);
  const canonical=id=>id.replace(new RegExp('(^|_)'+variant+'(?=_|$)','g'),'$1UNIT');
  const add=(ids,kind)=>{
    for(const [index,source] of (ids||[]).entries()){
      const id=unit.resolvedAbilityIds?.[source]||source;
      const record=abilities[id]||abilities[source];
      if(!record?.data||rows.has(record.id))continue;
      const name=kind==='Master Ability'?'Master Ability '+(index+1):(abilityNames[record.id]||record.name);
      if(!name||name===record.id)continue;
      rows.set(record.id,{record,name,kind,key:kind==='Master Ability'?kind+' '+index:kind+' '+canonical(source)});
    }
  };
  add(unit.masteryAbilityIds,'Master Ability');
  add(unit.dreamEnhancements?.abilityIds,'Dream Enhancement');
  add(unit.abilityIds,'Ability');
  return [...rows.values()];
}
function trackerPairAbilities(before,after){
  const remaining=new Set(before),matches=[];
  // Match stable record IDs or variant-normalized source IDs first.
  const unmatched=[];
  for(const row of after){
    const candidates=[...remaining].filter(old=>old.record.id===row.record.id||old.key===row.key);
    if(candidates.length===1){remaining.delete(candidates[0]);matches.push([candidates[0],row]);}
    else unmatched.push(row);
  }
  // Name pairing is only defensible when the name is unique in both sides of the same group.
  for(const row of unmatched){
    const sameName=old=>old.kind===row.kind&&old.name===row.name;
    const candidates=[...remaining].filter(sameName);
    if(candidates.length===1&&unmatched.filter(sameName).length===1){remaining.delete(candidates[0]);matches.push([candidates[0],row]);}
    else matches.push([null,row]);
  }
  return [...matches,...[...remaining].map(row=>[row,null])];
}
const trackerMetricLabels={
  modifier:'Damage modifier',hits:'Hits',cost_ap:'AP cost',cost_mp:'TP cost',count:'Uses'
};
function trackerAbilityMetrics(row){
  const data=row?.record.data;
  if(!data)return {};
  const modifier=abilityDamageModifier(data);
  const {cost_ap,cost_mp,count}=data;
  return {modifier,hits:Number.isFinite(modifier)?data.combo_num||1:null,cost_ap,cost_mp,count};
}
function trackerExactEffectLines(row,abilities,effects,links){
  if(!row)return [];
  const report=sourceAbilityReport(row.record,abilities,effects,links,row.kind==='Master Ability'?'mastery':'active',
    id=>abilityNames[id]||abilities[id]?.name);
  const groups=(report.dossierGroups||report.groups).map(({scope,values})=>({scope,values:values.filter(value=>!/(?:damage|Dmg) \(\d+% modifier\)$|^\d+ hits$/i.test(value))}))
    .filter(group=>group.values.length);
  return renderSourceAbilityProse({...report,groups}).map(({cue,text})=>[cue,text].filter(Boolean).join(': '));
}
async function trackerProposalComparison(row) {
  const [units,abilities,effects,links]=await Promise.all(['units','abilities','effects','mastery-links'].map(tableData));
  const baseline=units[apiId(row.baselineSlug)],proposal=units[apiId(row.slug)];
  const href=pathFor(row),back='<a class="wiki-link" href="/rework-tracker#playtest">Back to Rework Tracker</a>';
  const begin='<div class="canvas client-frame rework-tracker rework-comparison"><header class="client-titlebar"><h1>'+e(row.name)+' · Balance proposal</h1></header>'+
    '<div class="rework-body"><header class="rework-intro">'+back+'</header>';
  const end='</div></div>';
  if(!baseline||!proposal||!baseline.characterId||baseline.characterId!==proposal.characterId)
    return layout('Proposal comparison',begin+'<p>No matched old kit is available in this archive.</p><p><a class="wiki-link" href="'+e(href)+'">Open proposal kit</a></p>'+end,'/rework-tracker',200,true);
  const fmt=(value,unit='')=>Number.isFinite(value)?value.toLocaleString('en-US')+unit:'Not recorded';
  const change=(name,before,after,unit='',numeric=true)=>{
    const delta=numeric&&Number.isFinite(before)&&Number.isFinite(after)?after-before:null;
    const value=v=>numeric?fmt(v,unit):v;
    const deltaText=delta===null?'':(delta>0?'+':'−')+fmt(Math.abs(delta),unit==='%'?' pp':unit);
    return '<tr><th scope="row">'+e(name)+'</th><td class="rework-value-before">'+e(value(before))+
      '</td><td class="rework-value-after"><span>'+e(value(after))+'</span>'+
      (deltaText?'<span class="rework-delta" aria-label="'+e('Change: '+deltaText)+'">'+e(deltaText)+'</span>':'')+'</td></tr>';
  };
  const changeTable=(rows,label)=>'<table class="rework-change-table" aria-label="'+e(label)+'"><thead><tr>'+
    '<th scope="col">Changed item</th><th scope="col" class="rework-value-before">Before</th>'+
    '<th scope="col" class="rework-value-after">After</th></tr></thead><tbody>'+rows.join('')+'</tbody></table>';
  const labels={hp:'HP',mp:'TP',ap:'AP',atk:'ATK',def:'DEF',mag:'MAG',mnd:'SPR',dex:'DEX',spd:'AGI',luk:'Luck',mov:'Move',jmp:'Jump',
    ...permanentResLabels, ...permanentAilmentLabels};
  const statChanges=(before,after)=>Object.entries(labels).flatMap(([key,label])=>{
    if(before?.[key]===after?.[key]||!Number.isFinite(before?.[key])&&!Number.isFinite(after?.[key]))return [];
    const unit=Object.hasOwn(permanentResLabels,key)||Object.hasOwn(permanentAilmentLabels,key)?'%':'';
    return [change(label,before?.[key],after?.[key],unit)];
  });
  const stats=statChanges(baseline.statsByTier?.at(-1),proposal.statsByTier?.at(-1));
  const dreamStats=statChanges(baseline.dreamEnhancements?.statsByTier?.at(-1),proposal.dreamEnhancements?.statsByTier?.at(-1));
  const jobs=(proposal.jobs||[]).flatMap((job,index)=>{
    const old=baseline.jobs?.[index];
    return old&&old.name!==job.name?[change(index===0?'Main job':'Subjob '+index,old.name,job.name,'',false)]:[];
  });
  const before=trackerKitAbilities(baseline,abilities),after=trackerKitAbilities(proposal,abilities);
  const reportRows=trackerPairAbilities(before,after).flatMap(([old,next])=>{
    if(old?.record.id===next?.record.id)return [];
    const oldMetrics=trackerAbilityMetrics(old),newMetrics=trackerAbilityMetrics(next);
    const numeric=Object.entries(trackerMetricLabels).flatMap(([key,label])=>oldMetrics[key]===newMetrics[key]||
      !Number.isFinite(oldMetrics[key])&&!Number.isFinite(newMetrics[key])?[]:[change(label,oldMetrics[key],newMetrics[key],key==='modifier'?'%':'')]);
    const oldEffects=trackerExactEffectLines(old,abilities,effects,links),newEffects=trackerExactEffectLines(next,abilities,effects,links);
    const removed=oldEffects.filter(line=>!newEffects.includes(line)),added=newEffects.filter(line=>!oldEffects.includes(line));
    const oldText=cleanReportText(old?.record.description||'',true),newText=cleanReportText(next?.record.description||'',true);
    const changedText=oldText!==newText;
    if(old&&next&&old.name===next.name&&!numeric.length&&!removed.length&&!added.length&&!changedText)return [];
    const effectSide=(side,entry,lines,text,renamed)=>{
      const isBefore=side==='before',label=isBefore?'Before':'After';
      const note=!entry?'Not in this kit.':lines.length?'':isBefore?'No listed effects removed.':'No listed effects added.';
      return '<div class="rework-effect-side rework-effect-'+side+'"><h4>'+label+'</h4>'+
        (renamed?'<p class="rework-ability-version">'+e(entry.name)+'</p>':'')+
        (lines.length?'<ul>'+lines.map(line=>'<li>'+e(line)+'</li>').join('')+'</ul>':'')+
        (note?'<p class="rework-effect-note">'+e(note)+'</p>':'')+
        (changedText&&text?'<details><summary>Archive description</summary><p>'+e(text)+'</p></details>':'')+'</div>';
    };
    const renamed=Boolean(old&&next&&old.name!==next.name);
    const kind=(next||old).kind,title=(next||old).name;
    const status=!old?'Added in proposal':!next?'Removed in proposal':renamed?'Renamed in proposal':kind;
    const showEffects=!old||!next||renamed||removed.length||added.length||changedText;
    return [{kind,html:'<li><h3>'+e(title)+'</h3><p class="rework-card-meta"><span class="rework-status-tag">'+e(status)+'</span></p>'+
      (numeric.length?changeTable(numeric,title+' numeric changes'):'')+
      (showEffects?'<div class="rework-compare-sides">'+effectSide('before',old,removed,oldText,renamed)+effectSide('after',next,added,newText,renamed)+'</div>':'')+'</li>'}];
  });
  const section=(id,title,contents,classes)=>'<section class="rework-section" id="'+id+'" aria-labelledby="'+id+'-title"><div class="rework-section-head"><h2 id="'+id+'-title">'+e(title)+'</h2></div>'+
    (classes==='table'?changeTable(contents,title+' changes'):'<ul class="'+classes+'">'+contents.join('')+'</ul>')+'</section>';
  const sections=[
    ['changed-stats','Jobs and archived unit stats',[...jobs,...stats],'table'],
    ['changed-dream-stats','Dream Enhancement stats',dreamStats,'table'],
    ...[['changed-mastery','Master Ability','Master Ability'],['changed-dream-kit','Dream Enhancement','Dream Enhancement abilities'],['changed-abilities','Ability','Other abilities']]
      .map(([id,kind,title])=>[id,title,reportRows.filter(entry=>entry.kind===kind).map(entry=>entry.html),'rework-cards'])
  ].filter(([, , contents])=>contents.length);
  const jumps=sections.length?'<nav class="rework-jumps" aria-label="Jump to changes">'+sections.map(([id,title,contents])=>
    '<a class="button client-enamel" href="#'+id+'">'+e(title)+' <span class="rework-count">'+contents.length+'</span></a>').join('')+'</nav>':
    '<p class="rework-empty">No differences were found in the compared jobs, archived stats, or listed abilities. Use the kit links above to inspect both versions.</p>';
  return layout(row.name+' · Balance proposal',begin+
    '<div class="rework-compare-overview" aria-label="Versions compared">'+
      '<div class="rework-effect-side rework-effect-before"><strong>Before</strong> <span>Original archived kit</span><a class="wiki-link" href="'+e(pathFor({slug:row.baselineSlug}))+'">Open original kit</a></div>'+
      '<div class="rework-effect-side rework-effect-after"><strong>After</strong> <span>Archived TEST kit</span><a class="wiki-link" href="'+e(href)+'">Open TEST proposal</a></div>'+
    '</div><p class="rework-comparison-note">Only changes between the archived kits are shown. <a class="wiki-link" href="/rework-tracker?system=balance-proposals#unit-changes">See newer pending proposals</a>.</p>'+
    jumps+sections.map(args=>section(...args)).join('')+
    end,'/rework-tracker',200,true);
}

async function workshopReworkTracker(url,db,owner=false) {
  const query=url.searchParams;
  const usageView=query.get('view');
  if(usageView==='guild-war-usage')return json(guildWarUsageEvidence(await loadGuildWarUsage(query),query));
  if(usageView==='guild-war-usage-csv'){
    const [data,units]=await Promise.all([loadGuildWarUsage(query),tableData('units')]);
    return guildWarDownload(data,query,units);
  }
  if(usageView==='guild-war-usage-panel'||usageView==='guild-war-usage-results'){
    const [data,units]=await Promise.all([loadGuildWarUsage(query),tableData('units')]);
    return json({html:guildWarUsageContent(data,query,units,usageView==='guild-war-usage-results')});
  }
  const system=trackerSystemChanges.find(change=>change.id===url.searchParams.get('system'));
  if(system)return system.render(url,system,db);
  const {status,updated,roadmap}=workshopReworkData;
  const focus=workshopReworkData.focus?.title==='WBEL balance checks'?null:workshopReworkData.focus;
  const requested=url.searchParams.get('proposal');
  const pair=status.playtest.find(row=>row.slug===requested&&row.baselineSlug);
  if(pair)return trackerProposalComparison(pair);
  if(url.searchParams.get('view')==='filter-results')return json({html:'',summary:'Use the Rework roadmap on the main tracker.',counts:{collaborations:0,'solo-units':0}});
  const archive=new Map(workshopRoster.map(row=>[row.slug,row]));
  const hidden=db?(await db.batch([db.prepare('SELECT slug FROM hidden_catalog_units')]))[0].results:[];
  const omit=new Set(hidden.map(row=>row.slug));
  const present=slug=>archive.has(slug)&&!omit.has(slug)&&!omittedFromUnitBrowser.has(slug);
  const test=status.playtest.filter(row=>row.baselineSlug&&present(row.slug)&&present(row.baselineSlug)&&isTestVariant(archive.get(row.slug))&&!isTestVariant(archive.get(row.baselineSlug)));
  const custom=status.playtest.filter(row=>row.customBuild&&!row.baselineSlug&&present(row.slug)).sort((a,b)=>a.name.localeCompare(b.name,'en'));
  const link=(href,label)=>'<a class="wiki-link" href="'+e(href)+'">'+e(label)+'</a>';
  const combined=[...test,...custom].sort((a,b)=>a.name.localeCompare(b.name,'en'));
  const variants='<section class="rework-section rework-compact-section" id="playtest" aria-labelledby="playtest-title">'+
    '<h2 id="playtest-title">TEST variants and custom kits</h2><ul class="rework-compact-list">'+combined.map(row=>{
      const compare=Boolean(row.baselineSlug), name=row.name+(compare?' (TEST)':'');
      return '<li data-rework-entry="'+e(row.slug)+'"><div class="rework-compact-row">'+
        '<span class="rework-roadmap-info"><strong>'+link(pathFor({slug:row.slug}),name)+'</strong>'+
        (!compare?'<small class="rework-roadmap-state">Custom kit</small>':'')+
        '</span><span class="rework-compact-links">'+
        (compare?link('/rework-tracker?proposal='+encodeURIComponent(row.slug),'Before / After')+' '+link(pathFor({slug:row.baselineSlug}),'Original'):'')+
        '</span></div></li>';
    }).join('')+'</ul></section>';
  const focusSection=focus?'<section class="rework-section rework-compact-section rework-current-focus" id="current-design-focus" aria-labelledby="current-design-focus-title">'+
    '<h2 id="current-design-focus-title">Current Design Focus</h2><div class="rework-roadmap-info"><strong>'+e(focus.title)+'</strong>'+
    '<small class="rework-roadmap-state">Updated <time datetime="'+e(focus.updated)+'">'+e(focus.updated)+'</time></small></div>'+
    '<p>'+e(focus.detail)+'</p>'+link(focus.link,focus.linkLabel)+'</section>':'';
  const roadmapSection='<section class="rework-section rework-compact-section" id="roadmap" aria-labelledby="roadmap-title">'+
    '<h2 id="roadmap-title">Rework roadmap</h2><ol class="rework-roadmap-list">'+roadmap.map(item=>
    '<li><div class="rework-roadmap-info"><strong>'+e(item.title)+'</strong> <small class="rework-roadmap-state">'+e(item.state)+'</small></div>'+
    (item.note?'<p>'+e(item.note)+'</p>':'')+
    (item.links?'<p class="rework-compact-links">'+item.links.map(([label,href])=>link(href,label)).join('')+'</p>':'')+
    (item.notes?item.notes.filter(row=>present(row.slug)).map(row=>'<details id="kit-notes-'+e(row.slug)+'"><summary>'+e(row.name)+'</summary><p>'+e(row.liveBalance)+'</p>'+
     '<p>'+link(pathFor({slug:row.slug}),'Open kit')+'</p></details>').join(''):'')+'</li>').join('')+'</ol></section>';
  const usageOpen=['rank','side','month','date','endDate','compareSides'].some(key=>query.has(key));
  const usageContent=usageOpen?await Promise.all([loadGuildWarUsage(query),tableData('units')]):null;
  const observed=guildWarUsagePanel(usageContent&&guildWarUsageContent(usageContent[0],query,usageContent[1]),usageOpen);
  const coverage=await trackerCoverageData();
  const links='<nav class="rework-compact-tools" aria-label="Balance references">'+[
      ['/rework-tracker?system=map-job-coverage','Map Browser action coverage'],
      ['/balance-handoff','Balance handoff'],
      ['/rework-tracker?system=balance-proposals','Detailed proposals'],
      ['/rework-tracker?system=bsu-all','Base Stat Update'],
      ['/rework-tracker?system=penetration-budget','Penetration audit']
    ].map(([href,label])=>link(href,label)).join('')+'</nav>';
  const caption='<p class="rework-compact-caption">Server archive · <time datetime="'+e(updated)+'">'+e(updated)+'</time>. TEST entries are archived; availability in game may change.</p>';
  const tabs=workshopReleaseTabs(roadmap,coverage,{focus:focusSection,caption,roadmap:roadmapSection,variants,observed,links},usageOpen?'actual-progress':'workstreams',owner);
  return layout('Rework Tracker','<div class="canvas client-frame rework-tracker">'+
    '<header class="client-titlebar"><h1>Rework Tracker</h1></header><div class="rework-body rework-compact">'+
    await currentWorkBox(db)+tabs+'</div></div>','/rework-tracker',200,true);
}
