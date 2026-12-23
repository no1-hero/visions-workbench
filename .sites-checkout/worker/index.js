const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const e = escapeHtml;
const pathFor = page => '/pages/' + encodeURIComponent(page.slug);
const redirect = location => new Response(null, {status:303, headers:{location}});

for (const page of roster) {
  if (visuals[page.slug]?.title) page.title = visuals[page.slug].title;
}
const workshopRoster = [...roster,...hollowKnightRosterRows()];
const catalog = new Map(workshopRoster.map(page => [page.slug, page]));
// The extra Trance row is kept for archived stat references, not listed as a second playable unit.
const omittedFromUnitBrowser=new Set(['un-ff9-p-zdan-01']);
const testVariants = new Set(['un-ff15-p-arnt','un-ff15-p-nctt','un-ff15-p-prmt']);
const patchVariants = new Map([['un-prs5-p-jokt','Persona 5'],['un-prs5-p-qunt','Persona 5'],['un-prs5-p-vltt','Persona 5'],['un-lw-p-ailt','Other']]);
const testPortraitSources = {'un-prs5-p-jokt':'un-prs5-p-jokr','un-prs5-p-qunt':'un-prs5-p-quen','un-prs5-p-vltt':'un-prs5-p-volt','un-lw-p-ailt':'un-lw-p-ailn'};
// Launch cohort confirmed by the server project owner. Never infer from missing art.
const serverLaunchUnits = new Set([
  'un-lw-p-abot','un-nier-p-adam','un-lw-p-bral','un-lw-p-cean','un-lw-p-drza',
  'un-lw-p-dris','un-ff8-p-edea','un-lw-p-efng','un-lw-p-eran','un-lw-p-edrc',
  'un-nier-p-eve','un-lw-p-fraz','un-lw-p-grth','un-lw-p-glar','un-lw-p-grso',
  'un-lw-p-jetr','un-lw-p-gync','un-lw-p-jral','un-ffx2-p-lbln','un-vkpf-p-lzrd',
  'un-lw-p-lvla','un-lw-p-lmid','un-lw-p-neaa','un-lw-p-lgza','un-lw-p-rzrn',
  'un-ff7r-p-rude','un-lw-p-slva','un-lw-p-wlta','un-lw-p-igen','un-lw-p-zkal',
  'un-lw-p-zard','un-lw-p-adld-01',
]);
const serverLaunchGroup = 'Server Launch Additions';
const groupFor = page => {
  if(Object.hasOwn(hollowKnightKits,page.slug)) return 'Hollow Knight';
  if(patchVariants.has(page.slug)) return patchVariants.get(page.slug);
  const group = visuals[page.slug]?.group || '';
  const isTest = testVariants.has(page.slug);
  if (['un-ff15-p-igns', 'un-ff15-p-glds'].includes(page.slug)) return 'Final Fantasy XV';
  if (group === 'Final Fantasy XV' && !isTest) return '';
  return group || (isTest ? 'Other' : '');
};
// Roster placement is independent of the enhanced dossier layout.
const isTestVariant = page => /\(TEST\)\s*$/i.test(catalog.get(page.slug)?.title ?? page.title ?? '');
// Confirmed private-server additions with their own records, not balance updates to official units.
const originalCustomUnits = new Set(['un-lw-p-mont-10','un-lw-p-strn-10','un-ff15-p-igns','un-ff15-p-glds']);
const isCustomRosterUnit = page => Object.hasOwn(hollowKnightKits,page.slug) || originalCustomUnits.has(page.slug) || serverLaunchUnits.has(page.slug) || isTestVariant(page);
const homeFor = page => isCustomRosterUnit(page) ? '/custom-units' : '/units';
const relationFor = page => Object.hasOwn(hollowKnightKits,page.slug) ? 'Hollow Knight' : unitRelations.overrides[page.slug] || unitRelations.labels[unitRelations.units[page.slug]] || '';
const relationTag = page => {
  const relation = relationFor(page);
  if(!relation) return '<span class="roster-relation roster-relation-unconfirmed">Relation unconfirmed</span>';
  return `<span class="roster-relation" title="Relation" role="group" aria-label="Relation">${e(relation)}</span>`;
};
const rosterGroupFor = page => relationFor(page) || 'Relation unconfirmed';
const rosterGroupMatches = page => [...new Set([rosterGroupFor(page),groupFor(page),serverLaunchUnits.has(page.slug)?serverLaunchGroup:''].filter(Boolean))];
const portraitFor = page => hollowKnightKits[page.slug]?.portrait || visuals[page.slug]?.art || visuals[testPortraitSources[page.slug]]?.art;
// Browser tiles get exact game-record art without replacing dossier illustrations.
const rosterPortraitFor=page=>Object.hasOwn(rosterArt,page.slug)?rosterArt[page.slug].asset:portraitFor(page);
const comparable = value => value.toLocaleLowerCase('en').replaceAll('’',"'");


async function getUnit(db, slug) {
  const page = await db.prepare("SELECT * FROM pages WHERE slug = ? AND kind = 'unit'").bind(slug).first();
  if (page || !catalog.has(slug)) return page;
  const hidden = await db.prepare('SELECT slug FROM hidden_catalog_units WHERE slug = ?').bind(slug).first();
  return hidden ? undefined : catalog.get(slug);
}

const elements = ['Fire','Ice','Wind','Earth','Lightning','Water','Light','Dark'];
const rarities = ['UR','MR','SR','R','N'];
const tokensFor = row => (row.category || '').split(' · ');
const customJobNames = {
  JB_FF15_ARNT: "Airborne Division Commodore",
  JB_FF15_GLDS: "Prince's Protector",
  JB_FF15_IGNS: "Prince's Advisor",
  JB_FF15_NCTT: "Prince of Lucis",
  JB_FF15_PRMT: "Crownsguard Marksman",

  JB_LW_STRN_10: 'Lion’s Blade',
  JB_LW_MONT_10: 'High King of Ardra'
};
const jobId = /^JB_[A-Z0-9_]+$/i;
const customJobLabel = value => jobId.test(value) ? customJobNames[value.toUpperCase()] || '' : value === "Lion's Blade" ? 'Lion’s Blade' : value;
function displaySummary(page) {
  return groupFor(page) ? customJobLabel(page.summary) : page.summary;
}
function jobsFor(row) {
  const jobs = row.body?.match(/^Jobs: (.+)$/m)?.[1];
  const labels = jobs ? jobs.split(' / ') : row.summary ? [row.summary] : [];
  return labels.map(customJobLabel).filter(Boolean);
}
function filterSelect(facet) {
  const {key,label,options,value} = facet;
  if(key==='effect')return '<label>'+e(label)+'<input type="search" name="effect" maxlength="180" list="roster-kit-effects" placeholder="e.g. Float" value="'+e(facet.inputValue??value)+'"><datalist id="roster-kit-effects">'+
    options.map(([,name])=>'<option value="'+e(name)+'"></option>').join('')+'</datalist></label>';
  const scoped=key==='job-slot';
  return `<label${scoped?' data-roster-job-slot'+(facet.hidden?' hidden':''):''}>${label}<select name="${key}"${scoped&&facet.hidden?' disabled':''}><option value="">${e(facet.emptyLabel||'All')}</option>${options.map(([id,name]) => `<option value="${e(id)}"${value === id ? ' selected' : ''}>${e(name)}</option>`).join('')}</select></label>`;
}
function getFacets(rows, isCustom, params, jobGroupCodes) {
  const unique = values => [...new Set(values)].sort((a,b) => a.localeCompare(b,'en',{numeric:true}));
  const options = values => values.map(value => [value,value]);
  const definitions = [
    ['element','Element',options(elements), row => tokensFor(row)],
    ['rarity','Rarity',options(rarities), row => tokensFor(row)],
    ['cost','Cost',options(unique(rows.flatMap(tokensFor).filter(value => /^Cost \d+$/.test(value))).map(value => value.slice(5))), row => tokensFor(row).filter(value => value.startsWith('Cost ')).map(value => value.slice(5))],
    ['jobGroup','Job group',options(rosterJobGroupLabels()),jobGroupCodes],
    ['relation','Relation',options(unique(rows.map(rosterGroupFor))), row => [rosterGroupFor(row)]]
  ];
  if (isCustom) definitions.push(['group','Collection',options(unique(rows.flatMap(rosterGroupMatches))),rosterGroupMatches]);
  return definitions.map(([key,label,options,match]) => {
    if(key==='jobGroup'){
      const allowed=new Set([...options.map(([id])=>id),legacyNinjaJobGroup]);
      const values=[...new Set(params.getAll(key).flatMap(item=>item.split(',')).map(item=>item.trim())
        .map(item=>item==='Ninjablade'?'Ninja Blade':item).filter(item=>allowed.has(item)))];
      return {key,label,options,match,value:values.join(','),values};
    }
    const value=params.get(key)||'';
    const present = isCustom && key!=='jobGroup' ? new Set(rows.flatMap(match)) : null;
    const choices = present ? options.filter(([id]) => present.has(id) || id === value) : options;
    return {key,label,options:choices,match,value:choices.some(([id]) => id === value)?value:''};
  });
}

// Job labels are canonical English display names. Equipment type permission
// comes from the same main-job archive map used by Formation's item picker.
function unitEligibilityFilters(rows,params,unitFor,rules){
  const allJobs=[...new Set(rows.flatMap(row=>(unitFor(row)?.jobs||[]).map(job=>customJobLabel(job.name)).filter(Boolean)))].sort((a,b)=>a.localeCompare(b,'en'));
  const jobOptions=allJobs.map(label=>[label,label]);
  const wantedJob=params.get('exact-job');
  const job=allJobs.includes(wantedJob)?wantedJob:'';
  const slot=job&&['main','sub'].includes(params.get('job-slot'))?params.get('job-slot'):'';
  const equipOptions=Object.entries(gearSubtypes).sort(([,a],[,b])=>a.localeCompare(b,'en'));
  const equip=Object.hasOwn(gearSubtypes,params.get('equip-class')||'')?params.get('equip-class'):'';
  const matchingJobs=unit=>(unit?.jobs||[]).flatMap((entry,i)=>slot==='main'&&i>0||slot==='sub'&&i===0?[]:[{label:customJobLabel(entry.name),main:i===0}]);
  const matchingEquip=unit=>(rules.jobs[unit?.jobs?.[0]?.id]||[]).map(String);
  const evidence=unit=>[
    ...(job?matchingJobs(unit).filter(row=>row.label===job).map(row=>(row.main?'Main job: ':'Subjob: ')+row.label):[]),
    ...(equip&&matchingEquip(unit).includes(equip)?['Can equip: '+gearSubtypes[equip]]:[])
  ];
  return {facets:[
    {key:'exact-job',label:'Exact job',options:jobOptions,value:job,match:row=>matchingJobs(unitFor(row)).map(entry=>entry.label)},
    {key:'job-slot',label:'Job slot',emptyLabel:'Either',options:[['main','Main job'],['sub','Subjob']],value:slot,hidden:!job,match:()=>[slot]},
    {key:'equip-class',label:'Can equip',options:equipOptions,value:equip,match:row=>matchingEquip(unitFor(row))}
  ],evidence};
}

function rosterQuickFilters(facets,q,listing,sort,parts=false,mode='',kitMatch='') {
  const criteria = new URLSearchParams([...(mode?[['layout',mode]]:[]),...facets.filter(x=>x.value).map(x=>[x.key,x.value]),...(q?[['q',q]]:[]),...(kitMatch?[['kit-match',kitMatch]]:[]),...(sort?[['sort',sort]]:[])]);
  const link=(facet,value,label,html=e(label))=>{
    const params=new URLSearchParams(criteria);
    const selected=facet.values?value?facet.values.includes(value):!facet.values.length:facet.value===value;
    if(facet.values&&value){
      const next=selected?facet.values.filter(item=>item!==value):[...facet.values,value];
      if(next.length)params.set(facet.key,next.join(','));else params.delete(facet.key);
    }else if(value&&(sort===undefined||!selected))params.set(facet.key,value);else params.delete(facet.key);
    return `<a class="roster-choice" href="${listing}${params.size?'?'+e(params.toString()):''}" data-filter-key="${facet.key}" data-filter-value="${e(value)}" title="${e(label)}" aria-label="${e(label)}"${selected?' aria-current="true"':''}>${html}</a>`;
  };
  const byElement=facets.find(x=>x.key==='element');
  const byJob=facets.find(x=>x.key==='jobGroup');
  const showRowLabels=listing==='/units';
  const elementBar='<nav class="element-filters" aria-label="Filter by element">'+(showRowLabels?'<span class="unit-browser-facet-label">Element</span>':'')+link(byElement,'','All elements','All')+
    [...elements,...byElement.options.some(([name])=>name==='Non-elemental')?['Non-elemental']:[]].map(name=>
      link(byElement,name,name,elements.includes(name)?`<img src="/art/${name.toLowerCase()}_32.webp" width="32" height="32" alt="">`:name==='Non-elemental'?'<img src="/art/element_icon_none.webp" width="32" height="32" alt="">':e(name))).join('')+'</nav>';
  const groupBar=byJob?'<div class="roster-job-row"><button type="button" class="button client-enamel roster-job-toggle" data-roster-job-toggle aria-controls="roster-job-options" aria-expanded="true" hidden><span>Job group</span><span data-roster-job-value>'+e(byJob.values.length>1?byJob.values.length+' selected':byJob.value||'All')+'</span></button><nav id="roster-job-options" class="job-group-filters" aria-label="Filter by job group">'+(showRowLabels?'<span class="unit-browser-facet-label">Job group</span>':'')+link(byJob,'','All job groups','All')+
    byJob.options.map(([id,name])=>link(byJob,id,name,jobGroupIcon(name,true))).join('')+'</nav></div>':'';
  const values=[byElement,byJob].filter(Boolean).map(({key,value})=>`<input type="hidden" name="${key}" value="${e(value)}">`).join('');
  return parts?{elementBar,groupBar,values}:'<div class="roster-icon-filters">'+elementBar+groupBar+'</div>'+values;
}

// Restore this flag when the standalone CT and Agility page is ready.
const standaloneTurnCalculatorPublic=false;
const workshopDestinationNames=Object.freeze({'/party-formation':'Party Formation','/materia':'Truststones'});
const workshopCatalogAccents=Object.freeze({'/equipment':'equipment','/espers':'espers','/vision-cards':'vision-cards'});
const playerNavigation = [
  ['Build', [['/party-formation',workshopDestinationNames['/party-formation'],'▤'],...(standaloneTurnCalculatorPublic?[['/battle-calculators','CT and Agility Calculator','≋']]:[]),['/damage-calculator','Damage Calculator','∑'],['/matchup-lab','Matchup Lab','▥'],['/wbel','WBEL','♜']]],
  ['Reference', [['/map-browser','Map Browser','',''],['/units','Unit Browser','',''],['/vision-cards','VC Browser','',''],['/equipment','Equipment Browser','',''],['/cosmetics','Cosmetics','','equipment'],['/materia','Truststones','','equipment'],['/effects-guide','Effects Browser','','']]],
  ['Design Work', [['/rework-tracker','Rework Tracker','↻']]]
];
const workshopMenuGlyphs={
  '/party-formation':'M4 5h16v14H4z M12 5v14 M4 12h16',
  '/damage-calculator':'M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z M8 7h8 M8 12h1m3 0h1m3 0h1M8 16h1m3 0h1m3 0h1',
  '/wbel':'M7 21h10M8 21v-3l2-5V8H8V4h2v2h4V4h2v4h-2v5l2 5v3',
  '/matchup-lab':'M4 20V11m5 9V6m6 14v-5m5 5V3 M2 21h20',
  '/units':'M9 7a3 3 0 1 0 6 0 3 3 0 0 0-6 0z M5 20v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2z',
  '/custom-units':'M10 5a3 3 0 1 0 4 5 3 3 0 0 0-4-5z M4 20v-2a5 5 0 0 1 5-5h5m4-1v8m-4-4h8 M4 20h9',
  '/vision-cards':'M6 3h12v18H6z M12 7l2 3-2 3-2-3z M9 17h6',
  '/espers':'M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z',
  '/penetration':'M12 3l7 3v5c0 4.4-3 7.7-7 10-4-2.3-7-5.6-7-10V6l7-3z M9 12l2 2 4-5',
  '/equipment':'M4 4l4 1 10 10-3 3L5 8z M12 18l6-6m-2 4 4 4m-3 1 4-4',
  '/cosmetics':'M3 8c3 1 5-2 9 0 4-2 6 1 9 0v4c0 4-4 6-9 3-5 3-9 1-9-3z M6 11l3 1m6 0 3-1',
  '/materia':'M8 4h8l5 6-9 10-9-10z M3 10h18m-13-6 1 6 3 10m4-16-1 6-3 10',
  '/effects-guide':'M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1z M12 6v14',
  '/map-browser':'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2z M9 3v16 M15 5v16',
  '/rework-tracker':'M20 9a8 8 0 1 0 0 6m1-10v5h-5 M12 8v4l-3 2'
};
// Both desktop and mobile use the same owner slot; never put a league URL
// in a public response. The fetch boundary owns the Sites identity decision.
const ownerNavigationSlot=active=>active==='/wbel'?'<!-- owner-nav:current -->':'<!-- owner-nav:entry -->';
function playerNavigationLink(url,title,icon,active,parent){
  return `<a href="${url}"${parent?` data-player-nav-parent="${parent}"`: ''}${workshopCatalogAccents[url]?` data-catalog-accent="${workshopCatalogAccents[url]}"`: ''}${url===active?' aria-current="page"':''}><i aria-hidden="true">${workshopMenuGlyphs[url]?'<svg class="workshop-menu-glyph" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="'+workshopMenuGlyphs[url]+'"/></svg>':icon}</i>${title}</a>`;
}
async function ownerNavigationResponse(request,env,response){
  if(!isWorkshopOwner(request,env)||!response.headers.get('content-type')?.startsWith('text/html')||
     response.headers.get('referrer-policy')==='no-referrer')return response;
  const html=await response.text();
  const headers=new Headers(response.headers);
  headers.set('cache-control','private, no-store');
  headers.append('vary','oai-authenticated-user-email');
  headers.delete('content-length');
  const localReference=env?.WORKSHOP_LOCAL_REFERENCE==='1';
  const activePath=new URL(request.url).pathname;
  return new Response(html.replaceAll('<!-- local-penetration-nav -->',localReference?playerNavigationLink('/penetration','Penetration &amp; Defense','◈',activePath,'units'):'').replace(/<!-- owner-nav:(current|entry) -->/g,
    (_marker,state)=>playerNavigationLink('/wbel','WBEL','♜',state==='current'?'/wbel':'')).replace('<!-- owner-picker-rules -->', '<section aria-label="Picker rules"><h3>Picker rules</h3><a class="button client-enamel" data-party-picker-rules href="/wbel/formation">Use WBEL rules</a></section>'),{status:response.status,statusText:response.statusText,headers});
}
function playerLinks(active) {
  return playerNavigation.map(([label,links])=>`<div class="player-nav-section"><span class="player-nav-label">${label}</span>
    ${links.map(([url,title,icon,parent])=>url==='/wbel'?ownerNavigationSlot(active):
      playerNavigationLink(url,title,icon,active,parent)+(url==='/units'?'<!-- local-penetration-nav -->':'')).join('')}
  </div>`).join('');
}
function workshopToolLink(path,label,icon,direction){
  return '<a class="button client-enamel workshop-tool-link" href="'+e(path)+'" data-workshop-tool-link data-direction="'+e(direction)+'" rel="'+(direction==='previous'?'prev':'next')+'"><span aria-hidden="true">'+e(icon)+'</span> '+e(label)+'</a>';
}
const horizontalRosterPath='/unit-browser-horizontal';
// A short cue at each entry point; rules and source notes still live beside the relevant controls.
function workshopPageLead(page){
  const lines={
    map:'Preview terrain and play out turns.',
    units:'',
    formation:'',
    damage:'',
    cards:''
  };
  return lines[page]?'<p class="workshop-page-lead">'+e(lines[page])+'</p>':'';
}
function livePanelSubmit(label){
  return '<button type="submit" class="button client-enamel" data-live-submit hidden>Retry</button>'+
    '<noscript><button type="submit" class="button client-enamel">'+e(label)+'</button></noscript>';
}
const workshopSourceCredit=()=>'<footer class="workshop-source-credit" data-workshop-source-credit>Credits: WotV-Calc &amp; Bismark</footer>';
function layout(title, main, active = '', status = 200, client = false, searchQuery = '', sideways = false, searchKind = '') {
  const league=active==='/wbel'||active.startsWith('/wbel/');
  const links=playerLinks(league?'/wbel':active==='/custom-units'?'/units':active);
  const horizontal=sideways;
  const horizontalReport=active===horizontalRosterPath+'/report';
  const rosterRoute=horizontal||active==='/units'||active==='/custom-units';
  const toolPrevious=active==='/damage-calculator'?workshopToolLink('/party-formation',workshopDestinationNames['/party-formation'],'▤','previous'):
    active==='/matchup-lab'?workshopToolLink('/damage-calculator','Damage Calculator','∑','previous'):'';
  const toolNext=active==='/party-formation'?workshopToolLink('/damage-calculator','Damage Calculator','∑','next'):
    active==='/damage-calculator'?workshopToolLink('/matchup-lab','Matchup Lab','▥','next'):'';
  const switchTool=toolPrevious||toolNext;

  const formation=active==='/party-formation'||active==='/wbel/formation';
  const sidebarIcon='<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"><rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M9 5v14"/></svg>';
  const sidebarToggle='<button type="button" class="workshop-sidebar-toggle" data-workshop-sidebar-toggle aria-controls="workshop-sidebar-links" aria-expanded="true" aria-label="Hide sidebar" title="Hide sidebar" hidden>'+sidebarIcon+'</button>';
  const reference=['/equipment','/vision-cards','/espers','/effects-guide','/materia','/cosmetics','/rework-tracker','/map-browser'].includes(active);
  const proposalKit=active==='/custom-units'&&main.includes(' hk-dossier');
  const stylesheet='/archive.inline-reference-v1.css';
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#11101a"><link rel="icon" href="/workshop-crystal.v1.svg" type="image/svg+xml" sizes="any"><title>${e(title)} · Visions Workshop</title><link rel="stylesheet" href="${stylesheet}?ux=space107&amp;r=${workshopReleaseVersion}${active==='/matchup-lab'?'&amp;lab-quick=1':''}${proposalKit?'&amp;kit=proposal-v1':''}"><link rel="stylesheet" href="/workshop-unified.v8.css?ux=3">${league?'<link rel="stylesheet" href="/wbel.v8.css">':''}${active==='/wbel/formation'?'<script type="module" src="/wbel-ui.v2.js"></script>':''}${active==='/wbel/event-desk'?'<script type="module" src="/wbel-event-desk-ui.v1.js"></script>':''}${active==='/wbel/matches'?'<script type="module" src="/wbel-matches-ui.v1.js"></script>':''}${active==='/wbel/draft'?'<script type="module" src="/wbel-draft-ui.v3.js"></script>':''}<script defer src="/import-buffs.ux-foundation-v1.js?r=${workshopReleaseVersion}&amp;ux=compact-space-103&amp;card-picker=${proposalKit?'dossier-kit-v4':'damage-modifiers-v3'}"></script><script defer src="/workshop-navigation.mailbox-v1.js?ux=space105"></script>${active==='/penetration'?'<link rel="stylesheet" href="/_offline/reference/report.css"><script defer src="/_offline/reference/report.js"></script>':''}${formation?'<script defer src="/formation-active-buffs.v12.js?r=outside-party"></script>':''}${horizontal?'<script defer src="/horizontal-roster.v3.js"></script>':''}<script type="module" src="/catalog-comparison.pushpin-v1.js"></script></head><body class="workshop-shell workshop-unified${client ? ' workshop-client' : ''}${reference?' workshop-reference':''}${formation?' workshop-formation-shell':''}${horizontalReport?' workshop-horizontal-report':''}">

    <aside class="player-sidebar" id="workshop-sidebar"><div class="workshop-sidebar-heading"><a class="brand workshop-title-plate" href="/"${active==='/'?' aria-current="page"':''}><span>Visions Workshop</span></a><div class="workshop-sidebar-controls">${sidebarToggle}<details class="player-nav-mobile"><summary aria-label="Browse Workshop" title="Browse Workshop">${sidebarIcon}</summary><nav class="player-nav" aria-label="Player navigation">${links}</nav></details>${workshopMailbox(active)}</div></div>${workshopMailboxHint(active)}
    <nav id="workshop-sidebar-links" class="player-nav player-nav-desktop" aria-label="Player navigation">${links}</nav>
    ${workshopReleaseBadge(false,active)}</aside>
    <main id="workshop-content"><div class="workshop-global-search${switchTool?' workshop-tool-switch':''}">${toolPrevious}${workshopJumpForm(searchQuery,searchKind,active==='/search')}${toolNext}</div>${main}<footer class="workshop-mobile-footer">${workshopReleaseBadge(true,active)}</footer>${workshopSourceCredit()}</main></body></html>`, {
    status, headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',...(active==='/matchup-lab'||horizontalReport||league?{'x-robots-tag':'noindex, nofollow'}:{}),'content-security-policy':"default-src 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",'referrer-policy':'same-origin','permissions-policy':'camera=(), microphone=(), geolocation=()'}
  });
}
function badges(page, includeElement=true, includeRarity=true) {
  const category = page.category || 'Unit';
  const eligible = new Set(['Fire','Ice','Wind','Earth','Lightning','Water','Light','Dark','MR','UR','SR','R','N']);
  return category.split(' · ').filter(label=>(includeElement||!elements.includes(label))&&(includeRarity||!rarities.includes(label))).map(label => {
    if (!eligible.has(label)) return `<span>${e(label)}</span>`;
    const file = (label.length > 2 ? label.toLowerCase() : label) + '_32.webp';
    return `<img class="badge-art" src="/art/${file}" alt="${e(label)}" title="${e(label)}" width="23" height="23">`;
  }).join('');
}
const dossierPortraitOnly = new Set(['un-lw-p-mont-10','un-lw-p-strn-10']);
function portrait(page, large = false, hasCornerBadges = false) {
  const fullArt = large && !dossierPortraitOnly.has(page.slug) && visuals[page.slug]?.fullArt;
  // Keep approved hero illustrations; use the exact normalized portrait in
  // thumbnail frames so legacy transparent margins do not shrink some units.
  const heroArt = large && (fullArt || (dossierPortraitOnly.has(page.slug) && portraitFor(page)));
  const fullRosterArt = hasCornerBadges ? ({
    'un-hk-p-horn':unitFullArt['un-hk-p-horn']?.asset,
    'un-hk-p-lace':unitFullArt['un-hk-p-lace']?.asset,
    'un-hk-p-kngt':unitFullArt['un-hk-p-kngt']?.asset
  })[page.slug] : null;
  const name = hasCornerBadges ? fullRosterArt || rosterPortraitFor(page) : heroArt || rosterPortraitFor(page);
  const thumbnail=!hasCornerBadges&&!heroArt&&rosterArt[page.slug]?.asset===name;
  const cls = (large ? 'unit-art large' : 'unit-art')+(thumbnail?' unit-portrait-thumb':'');
  const square=hasCornerBadges||thumbnail;
  if (name) return `<img class="${cls}" src="/art/${e(name)}${fullArt||fullRosterArt?'':'?v=2'}" alt="" width="${square?320:152}" height="${square?320:150}" ${large ? '' : 'loading="lazy"'}>`;
  return `<span class="${cls} fallback-art" aria-hidden="true">${hasCornerBadges?'':badges(page,!large,!large)}</span>`;
}
function dossierArt(page){
  const portraitHtml=portrait(page,true);
  if(!Object.hasOwn(unitFullArt,page.slug))return portraitHtml;
  const gallery=unitFullArt[page.slug];
  const src='/art/'+gallery.asset;
  const label=e(page.title);
  return `<div class="dossier-art-stack">${portraitHtml}<a class="button client-enamel dossier-art-open" href="${src}" aria-haspopup="dialog" aria-controls="dossier-art-dialog" data-dossier-art-open>View full art</a></div>
    <dialog class="dossier-art-dialog" id="dossier-art-dialog" aria-labelledby="dossier-art-title" closedby="any"><div class="dossier-art-toolbar"><h2 id="dossier-art-title">${label} artwork</h2><form method="dialog"><button class="button client-enamel" aria-label="Close artwork" autofocus>Close</button></form></div>
    <div class="dossier-art-image"><img alt="${label}" width="${gallery.width}" height="${gallery.height}" decoding="async" data-dossier-art-image><p data-dossier-art-error hidden>Couldn’t load this image. Try opening it directly.</p></div>
    <a class="dossier-art-direct" href="${src}" target="_blank" rel="noopener">Open image at full size</a></dialog>`;
}
// Game job groups are not the same as the weapon categories a job can equip.
const legacyNinjaJobGroup='Dagger / Ninja Blade';
const matchesJobGroup=(groups,group)=>group===legacyNinjaJobGroup?groups.some(value=>value==='Dagger'||value==='Ninja Blade'):groups.includes(group);
const weaponGroupLabel=code=>workshopJobGroups.labels[code]?.replace(/ etc\.\)/,')');
function rosterJobGroupLabels() {
  const family={SWA:'Sword',SWB:'Sword',SWC:'Sword',RDA:'Staff',RDB:'Staff'};
  const codes=Object.keys(workshopJobGroups.labels).sort((a,b)=>{
    const familyA=family[a]||weaponGroupLabel(a),familyB=family[b]||weaponGroupLabel(b);
    return familyA.localeCompare(familyB,'en',{numeric:true})||a.localeCompare(b,'en');
  });
  return [...new Set(codes.map(weaponGroupLabel).filter(Boolean))];
}
function unitJobGroups(unit) {
  const groups=unit?.proposalGroup?[unit.proposalGroup]:workshopJobGroups.byJob[unit?.jobs?.[0]?.id]||[];
  return [...new Set(groups.map(weaponGroupLabel).filter(Boolean))];
}
// Archive growth families are a role proxy, not assigned combat roles.
const rosterTrackLabels=Object.freeze({MAG_ATAK:'Magic Attacker',MAG_AVOI:'Magic Evasion',MAG_HEAL:'Magic Support',
  MAG_SHOT:'Magic Missile',MAG_TANK:'Magic Tank',PYS_ATAK:'Physical Attacker',PYS_AVOI:'Physical Evasion',
  PYS_SHOT:'Physical Missile',PYS_TANK:'Physical Tank'});
function rosterTranscendenceTrack(unit){
  const pair=unit?.dreamEnhancements?.data?.randr;
  if(!pair?.length)return 'Track not recorded';
  if(pair.length!==2||pair[1]!==pair[0]+'_2')return 'Track unconfirmed';
  const code=pair[0].match(/^UESR_((?:MAG|PYS)_[A-Z]+)_0[12]$/)?.[1];
  return Object.hasOwn(rosterTrackLabels,code)?rosterTrackLabels[code]:'Track unconfirmed';
}
function rosterTrackVisual(pages,unitRows){
  if(!pages.length)return '';
  const rows=pages.map(page=>({page,track:rosterTranscendenceTrack(rosterUnitFor(page,unitRows))}));
  const detail='<details class="roster-track-lookup"><summary>See each unit’s track</summary>'+
    teamTable(['Unit','Archive track'],rows.map(({page,track})=>[page.title,track]),'Transcendence tracks by unit',undefined, name=>'<span inert>'+e(name)+'</span>')+'</details>';
  return workshopCatalogBars('Transcendence track spread','Archive growth track as a role proxy, not an assigned role',
    workshopCountBy(rows,row=>row.track),rows.length,[...Object.values(rosterTrackLabels),'Track not recorded','Track unconfirmed'],detail);
}
function jobGroupIcon(label,decorative=false) {
  if(label==='All job groups')return '<span class="job-group-icon job-group-all"'+
    (decorative?' aria-hidden="true"':' role="img" aria-label="All job groups"')+' title="All job groups">All</span>';
  const codes=Object.keys(workshopJobGroups.labels).filter(code=>weaponGroupLabel(code)===label);
  if(!codes.length)return e(label);
  return '<span class="job-group-icon"'+(decorative?' aria-hidden="true"':' role="img" aria-label="'+e(label)+'"')+
    ' title="'+e(label)+'">'+codes.map(code=>'<img alt="" width="43" height="43" src="/art/job-group-'+code.toLowerCase()+'.webp">').join('')+'</span>';
}
function rosterPortraitGroup(unit,elementArt='') {
  const labels=unitJobGroups(unit);
  const jobs=(labels.length&&labels.length===rosterJobGroupLabels().length?['All job groups']:labels)
    .map(label=>jobGroupIcon(label)).join('');
  return elementArt||jobs?'<span class="roster-job-emblems" role="group" aria-label="'+(elementArt?(jobs?'Element and main job group':'Element'):'Main job group')+'">'+elementArt+jobs+'</span>':'';
}
function unitIdentity(page,unit,rosterNav=null) {
  const element=tokensFor(page).find(label=>elements.includes(label))||elements[(unit?.elementIds?.[0]??0)-1];
  const groups=unitJobGroups(unit);
  const all=rosterJobGroupLabels().length;
  const weapon=(groups.length===all?['All job groups']:groups).map(name=>{
    const labelWithIcon=Boolean(unit)&&name!=='All job groups';
    return '<span class="unit-identity-weapon">'+jobGroupIcon(name,labelWithIcon)+(labelWithIcon?'<span>'+e(name)+'</span>':'')+'</span>';
  }).join('<span class="unit-weapon-separator" aria-hidden="true">/</span>');
  const icon=element?`<span class="unit-identity-element"><img class="unit-element-icon" src="/art/${element.toLowerCase()}_32.webp" alt="" width="26" height="26">${e(element)}</span>`:'';
  const rarity=tokensFor(page).find(label=>rarities.includes(label))||['N','R','SR','MR','UR'][unit?.rarityId];
  const rarityIcon=rarity?`<img class="unit-heading-rarity" src="/art/${rarity}_32.webp" alt="${rarity}" width="32" height="32">`:'';
  const heading=`<h1>${rarityIcon}<span>${e(page.title)}</span></h1>`;
  const identity=`<div class="unit-identity">${heading}${icon||weapon||unitRelations.units[page.slug]?`<div class="unit-identity-facts">${icon}${weapon?`<span class="unit-identity-job" role="group" aria-label="Main job group">${weapon}</span>`:''}${relationTag(page)}</div>`:''}</div>`;
  return rosterNav ? `<div class="unit-identity unit-roster-nav" role="group" aria-label="Filtered unit results">${rosterNav.prev}${identity}${rosterNav.next}</div>` : identity;
}
function erasTierFacet(params,unitRows){
  const allowed=new Set([...erasTierData.tiers,'unlisted']);
  const values=[...new Set(params.getAll('eras-tier').flatMap(value=>value.split(',')))].filter(value=>allowed.has(value));
  return {key:'eras-tier',values,value:values.join(','),match:row=>{
    const id=rosterUnitFor(row,unitRows)?.id;
    return [Object.hasOwn(erasTierData.assignments,id)?erasTierData.assignments[id]:'unlisted'];
  }};
}
function erasTierChips(facet){
  const choices=[...erasTierData.tiers,'unlisted'].map(id=>{
    const label=id==='unlisted'?'Unlisted':id;
    return '<label class="unit-picker-radio-option"><input type="checkbox" name="eras-tier" value="'+e(id)+
      '" aria-label="Eras tier: '+e(label)+'"'+(facet.values.includes(id)?' checked':'')+'><span>'+e(label)+'</span></label>';
  }).join('');
  return '<fieldset class="unit-picker-inline-facet" data-eras-tier-filter><legend>Eras tier</legend>'+
    '<div class="unit-picker-radio-options">'+choices+'</div><small>Dec. 4 tier snapshot. None selected shows all; unlisted is not a tier.</small></fieldset>';
}
const rosterParamKeys=['kit-family','kit-role','wbel-tier','q','element','jobGroup','rarity','cost','portrait','group','relation','effect','exact-job','job-slot','equip-class','kit-match','sort'];
const rosterDefaultSort='name-asc';
const standardRosterDefaultSort='element';
const standardRosterHiddenSorts=new Set(['relation','job']);
const rosterSortPairs={
  'name-asc':['Name','Name: A–Z'],'name-desc':['Name','Name: Z–A'],
  'rarity-desc':['Rarity','Rarity ↓'],'rarity-asc':['Rarity','Rarity ↑'],
  'cost-desc':['Cost','Cost ↓'],'cost-asc':['Cost','Cost ↑']
};
const rosterSorts = [
  [rosterDefaultSort,'Name: A–Z'],['name-desc','Name: Z–A'],
  ['rarity-desc','Rarity: highest first'],['rarity-asc','Rarity: lowest first'],
  ['cost-desc','Cost: highest first'],['cost-asc','Cost: lowest first'],
  ['element','Element: game order'],['relation','Relation: A–Z'],
  ['job-group','Job group: game order'],['job','Main job: A–Z']
];
function sortRoster(a,b,sort){
  const byName = a.title.localeCompare(b.title,'en') || a.slug.localeCompare(b.slug);
  if(sort==='name-desc')return -byName;
  const direction=sort.endsWith('-desc')?-1:1;
  const ordered=(x,y)=>x==null ? (y==null?0:1) : y==null ? -1 : direction*(x-y);
  const tokenIndex=(page,labels)=>{
    const index=labels.indexOf(tokensFor(page).find(token=>labels.includes(token)));
    return index<0?null:index;
  };
  const cost=page=>{
    const match=tokensFor(page).find(token=>/^Cost \d+$/.test(token));
    return match?Number(match.slice(5)):null;
  };
  const byText=(x,y)=>x ? y ? x.localeCompare(y,'en') : -1 : y ? 1 : 0;
  if(sort.startsWith('rarity-'))return ordered(tokenIndex(a,rarities),tokenIndex(b,rarities))||byName;
  if(sort.startsWith('cost-'))return ordered(cost(a),cost(b))||byName;
  if(sort==='element')return ordered(tokenIndex(a,elements),tokenIndex(b,elements))||byName;
  if(sort==='relation')return byText(relationFor(a),relationFor(b))||byName;
  if(sort==='job')return byText(jobsFor(a)[0]||displaySummary(a),jobsFor(b)[0]||displaySummary(b))||byName;
  return byName;
}
async function rosterResults(db,params,{isCustom=false,league=false,allowRoleFilter=false}={}) {
  const q = (params.get('q') ?? params.get('job') ?? '').trim().slice(0,100);
  const [{results:custom}, {results:hidden}] = await db.batch([
    db.prepare("SELECT slug, kind, title, category, summary, body FROM pages WHERE kind = 'unit'"),
    db.prepare('SELECT slug FROM hidden_catalog_units')
  ]);
  const removed = new Set(hidden.map(row => row.slug));
  const visible = new Map(workshopRoster.filter(row => !removed.has(row.slug)).map(row => [row.slug,row]));
  for (const row of custom) visible.set(row.slug,row);
  const [unitRows,unitRules]=await Promise.all([tableData('units'),tableData('team-rules')]);
  const sheet=row=>wbelRoster[rosterUnitFor(row,unitRows)?.id];
  const tier=params.get('wbel-tier')||'';
  const section=Array.from(visible.values()).filter(row=>!omittedFromUnitBrowser.has(row.slug)&&(league?
    tier==='banned'?sheet(row)?.eligible===false:tier==='review'?sheet(row)?.eligible===null:Boolean(sheet(row))&&sheet(row).eligible!==false:
    isCustomRosterUnit(row)===isCustom));
  const facets = getFacets(section,isCustom,params,row=>unitJobGroups(rosterUnitFor(row,unitRows)));
  facets.push(await rosterEffectFacet(section,params),unitKitEffectFamilyFacet(params));
  // Eras data is retained for review, but its facet is not active.
  const eligibility=unitEligibilityFilters(section,params,row=>rosterUnitFor(row,unitRows),unitRules);
  facets.push(...eligibility.facets);
  if(allowRoleFilter){
    const [skills,effects]=params.has('kit-role')?await Promise.all([tableData('abilities'),tableData('effects')]):[{},{}];
    facets.push(workshopUnitRoleFacet(params,row=>{
      const id=apiId(row.slug);
      const unit=Object.hasOwn(hollowKnightKits,row.slug)?null:unitRows[id];
      return workshopUnitRoleKey(unit,skills,effects,id);
    }));
  }
  if(league){
    const levels=[['1','Tier 1'],['2','Tier 2'],['3','Tier 3'],['banned','Banned'],['review','Needs confirmation']];
    facets.push({key:'wbel-tier',label:'WBEL tier',emptyLabel:'All (banned hidden)',options:levels,value:levels.some(([id])=>id===tier)?tier:'',
      match:row=>[sheet(row)?.eligible===false?'banned':sheet(row)?.eligible===null?'review':String(sheet(row)?.tier)]});
    const cost=facets.find(facet=>facet.key==='cost');
    cost.label='WBEL cost';cost.match=row=>Number.isInteger(sheet(row)?.cost)?[String(sheet(row).cost)]:[];
    cost.options=[...new Set(section.flatMap(cost.match))].sort((a,b)=>+a-+b).map(n=>[n,n]);
    cost.value=cost.options.some(([v])=>v===params.get('cost'))?params.get('cost'):'';
  }
  const requestedSort=params.get('sort');
  const defaultSort=isCustom||league?rosterDefaultSort:standardRosterDefaultSort;
  const sort=rosterSorts.some(([value])=>value===requestedSort)?requestedSort:defaultSort;
  const sortState=sort===defaultSort?'':sort;
  const jobGroupSort=sort==='job-group';
  const groupOrder=jobGroupSort?[...rosterJobGroupLabels(),'Multiple job groups','All job groups','Job group unconfirmed']:[];
  const [selectedGroup,...otherSelectedGroups]=facets.find(facet=>facet.key==='jobGroup').values;
  const matchGroups=new Map();
  const groupForSort=page=>{
    if(matchGroups.has(page.slug))return matchGroups.get(page.slug);
    const groups=unitJobGroups(rosterUnitFor(page,unitRows));
    const label=selectedGroup&&!otherSelectedGroups.length&&groups.includes(selectedGroup)?selectedGroup:groups.length===1?groups[0]:
      groups.length>=groupOrder.length-3?'All job groups':groups.length?'Multiple job groups':'Job group unconfirmed';
    matchGroups.set(page.slug,label);
    return label;
  };
  const kitChoices=[['poison-innate','Innate Poison Res','!stat_res=poison'],
    ['poison-grant','Grants Poison Res','!buff=poison_res'],['poison-inflict','Inflicts Poison','!buff=poison_atk'],
    ['poison-break','Lowers Poison Res','!break=poison_res'],['ability','Exact ability name','']];
  const kitChoice=kitChoices.find(([value])=>value===params.get('kit-match'));
  const legacyKitQuery=unitKitSearchParse(q);
  const kitQuery=legacyKitQuery||(kitChoice?.[2]?unitKitSearchParse(kitChoice[2]):
    kitChoice?.[0]==='ability'&&q?unitKitSearchParse('!skill_name='+q):null);
  const kitIndex=kitQuery&&!kitQuery.error?await loadUnitKitSearchIndex():null;
  const kitProof=id=>unitKitSearchProof(kitIndex,id,kitQuery);
  const kitLabels=id=>[...(kitQuery?unitKitSearchLabels(kitProof(id),kitQuery):[]),...eligibility.evidence(unitRows[id])];
  const searchTerms = jumpQuery(q).split(' ').filter(Boolean);
  const matches = section.filter(row => {
    if (!facets.every(facet => !facet.value || (facet.key==='jobGroup'?facet.values.some(value=>matchesJobGroup(facet.match(row),value)):facet.key==='kit-family'?facet.values.some(value=>facet.match(row).includes(value)):facet.match(row).includes(facet.value)))) return false;
    if(kitQuery&&!kitProof(rosterUnitFor(row,unitRows)?.id||rosterEffectUnitId(row)).length)return false;
    if(legacyKitQuery||kitChoice?.[0]==='ability')return true;
    if (!searchTerms.length) return true;
    const searchable = jumpQuery([row.title,row.category,row.summary,row.slug,relationFor(row),...jobsFor(row),...unitJobGroups(rosterUnitFor(row,unitRows))].join(' '));
    return searchTerms.every(term=>searchable.includes(term));
  }).sort((a,b)=>(jobGroupSort?groupOrder.indexOf(groupForSort(a))-groupOrder.indexOf(groupForSort(b)):0)||(league&&sort.startsWith('cost-')?
    (sort==='cost-desc'?-1:1)*((sheet(a)?.cost??0)-(sheet(b)?.cost??0))||sortRoster(a,b,rosterDefaultSort):sortRoster(a,b,sort)));
  const rosterState=new URLSearchParams([
    ...facets.filter(x=>x.value).map(x=>[x.key,x.value]),...(q?[['q',q]]:[]),...(kitChoice?[['kit-match',kitChoice[0]]]:[]),...(sortState?[['sort',sortState]]:[])
  ]);
  const relationGroups = [...new Set(matches.map(rosterGroupFor))].sort((a,b)=>a.localeCompare(b,'en'));
  const groupByRelation=sort==='relation';
  const groups=jobGroupSort?[...new Set(matches.map(groupForSort))]:groupByRelation?relationGroups:[];
  const grouped=groups.map(group=>[group,matches.filter(page=>(jobGroupSort?groupForSort(page):rosterGroupFor(page))===group)]);
  return {q,facets,sort,sortState,jobGroupSort,kitChoice,kitQuery,kitLabels,matches,grouped,rosterState,section,tier,unitRows};
}
function readRosterState(url) {
  const source=url.searchParams.get('fromRoster');
  if(source!==null&&source.length>4096)return null;
  const previous=new URLSearchParams(source||'');
  const filters=new URLSearchParams();
  for(const [key,value] of previous)if(rosterParamKeys.includes(key)&&!filters.has(key))filters.set(key,value);
  return filters;
}
function rosterReturn(home,url,owner=false) {
  const horizontal=url.searchParams.get('fromRosterLayout')==='horizontal';
  if(url.searchParams.get('fromRosterTab')==='custom')home='/custom-units';
  if(owner&&url.searchParams.get('fromRosterTab')==='wbel')home='/wbel/units';
  const safe=readRosterState(url)||new URLSearchParams();
  if(horizontal)safe.set('layout','horizontal');
  return safe.size?home+'?'+safe:home;
}
async function unitRosterNavigation(page,url,db,owner,allowRoleFilter=false) {
  if(page.kind!=='unit')return '';
  const tab=url.searchParams.get('fromRosterTab');
  const horizontal=url.searchParams.get('fromRosterLayout')==='horizontal';
  if(tab!==null&&tab!=='custom'&&!(tab==='wbel'&&owner))return '';
  if(!url.searchParams.has('fromRoster')&&!horizontal&&tab===null)return '';
  if(tab!=='wbel'&&(tab==='custom')!==isCustomRosterUnit(page))return '';
  const filters=readRosterState(url);
  if(!filters)return '';
  const {matches,grouped,kitQuery,rosterState}=await rosterResults(db,filters,{isCustom:tab==='custom',league:tab==='wbel',allowRoleFilter});
  // A stale or invalid facet can otherwise be dropped by the roster and silently broaden the sequence.
  if(kitQuery?.error||[...filters].some(([key,value])=>rosterState.get(key)!==value))return '';
  const displayed=grouped.length?grouped.flatMap(([,rows])=>rows):matches;
  const current=displayed.findIndex(row=>row.slug===page.slug);
  if(current<0||displayed.length<2)return '';
  const context=new URLSearchParams({fromRoster:filters.toString()});
  if(horizontal)context.set('fromRosterLayout','horizontal');
  if(tab)context.set('fromRosterTab',tab);
  const control=(entry,direction,glyph,rel)=>{
    if(!entry) return `<span class="unit-roster-arrow is-unavailable" aria-hidden="true"><span class="unit-roster-arrow-face">${glyph}</span></span>`;
    const asset=rosterPortraitFor(entry);
    const icon=asset?`<img src="/art/${e(asset)}?v=2" width="28" height="28" alt="">`:'';
    const arrow=`<span>${glyph}</span>`;
    return `<a class="unit-roster-arrow" rel="${rel}" href="${pathFor(entry)}?${e(context)}" aria-label="${direction} unit: ${e(entry.title)}" title="${e(entry.title)}"><em class="unit-roster-arrow-name">${e(entry.title)}</em><span class="unit-roster-arrow-face" aria-hidden="true">${rel==='prev'?arrow+icon:icon+arrow}</span></a>`;
  };
  return {prev:control(displayed[current-1],'Previous','‹','prev'),next:control(displayed[current+1],'Next','›','next')};
}
function rosterCardTitle(value) {
  const title=String(value||'');
  const parts=title.match(/^([^,]+),\s+(.+)$/)||title.match(/^(.+?)\s+\(([^()]+)\)$/);
  if(!parts)return '<h3>'+e(title)+'</h3>';
  return '<h3 aria-label="'+e(title)+'"><span class="roster-name">'+e(parts[1])+
    '</span><span class="roster-epithet">'+e(parts[2])+'</span></h3>';
}
function cards(pages, empty, returnQuery='', unitRows={}, inWbel=false, kitSearch=null, relationFilter=null) {
  if (!pages.length) return `<div class="empty">${e(empty)}</div>`;
  return `<div class="grid roster-portrait-grid">${pages.map(page=>{
    const unit=rosterUnitFor(page,unitRows);
    const label = unit?.jobs?.[0]?.name||displaySummary(page);
    const summary = groupFor(page) && label && comparable(label) === comparable(page.title) ? '' : label;
    const tokens=tokensFor(page);
    const element=tokens.find(value=>elements.includes(value));
    const rarity=tokens.find(value=>rarities.includes(value));
    const cost=inWbel?wbelBadge(unit):tokens.find(value=>/^Cost \d+$/.test(value));
    const banned=inWbel&&cost==='Banned';
    const elementArt=element?'<img class="roster-badge roster-element" src="/art/'+element.toLowerCase()+'_32.webp" alt="'+e(element)+'" width="32" height="32">':'';
    const cornerBadges=rarity?'<img class="roster-badge roster-rarity" src="/art/'+rarity+'_32.webp" alt="'+e(rarity)+'" width="46" height="32">':'';
    const id='roster-details-'+page.slug;
    const groupLabels=unitJobGroups(unit);
    const jobGroups=groupLabels.length>=rosterJobGroupLabels().length?'All job groups':groupLabels.join(', ');
    const proofs=kitSearch?.(unit?.id||rosterEffectUnitId(page))||[];
    const relation=relationFor(page);
    const description=[rarity,element,jobGroups,relationFilter?relation:null].filter(Boolean).join(' · ');
    const current=Boolean(relation&&relationFilter?.params.get('relation')===relation);
    const next=relation&&relationFilter?new URLSearchParams(relationFilter.params):null;
    if(next){if(current)next.delete('relation');else next.set('relation',relation);}
    const badge=next?`<a class="roster-relation roster-relation-link" href="${relationFilter.path}${next.size?'?'+e(next.toString()):''}"
      role="button" aria-pressed="${current}" aria-label="Filter by relation: ${e(relation)}" data-roster-relation-link
      data-spread-filter="relation" data-spread-value="${e(relation)}">${e(relation)}</a>`:'';
    const card=`<a class="card has-art roster-tile${banned?' wbel-banned-unit':''}" href="${pathFor(page)}${returnQuery}" aria-label="${e(page.title)}" aria-describedby="${e(id)}" title="${e(page.title)}"${element?` data-roster-element="${element.toLowerCase()}"`:''}><div class="roster-portrait"><div class="roster-image-pane">${portrait(page,false,true)}${banned?'<span class="wbel-banned-overlay" aria-hidden="true">⊘ Banned</span>':''}${cornerBadges?`<span class="roster-badges">${cornerBadges}</span>`:''}${rosterPortraitGroup(unit,elementArt)}</div><div class="card-copy">${rosterCardTitle(page.title)}${summary ? `<p class="roster-job">${inlineReferenceMarkup(summary,inlineMainJobArt(unit?.jobs?.[0]))}</p>` : ''}${badge?'':relationTag(page)}${proofs.length?`<p class="roster-job unit-kit-evidence">${proofs.map(e).join('<br>')}</p>`:''}${cost?`<span class="roster-cost">${e(cost)}</span>`:''}</div></div></a>`;
    const details=`<span id="${e(id)}" hidden>${e(description)}</span>`;
    return relationFilter?'<article class="roster-tile-group">'+card+badge+details+'</article>':card+details;
  }).join('')}</div>`;
}
// Client localization embeds display markup. Convert it to readable text, then escape as usual.
const wikiTerms={
  'Haste':'Speeds up CT gain.', 'Slow':'Slows CT gain.', 'Quicken':'Advances the target’s next turn.',
  'Protect':'Reduces physical damage taken.', 'Shell':'Reduces magic damage taken.',
  'Reraise':'Revives the unit once after a KO. Check the ability for how much HP is restored.',
  'Courage':'Lets the unit survive an otherwise fatal hit. Check the ability for how many times it can trigger.',
  'Regen':'Restores HP over time. The granting ability sets the duration.',
  'Remove All Buffs':'Removes buffs from the target. A seal prevents a unit from using that effect; nullification protects a unit from having the effect applied to it.',
  'Guaranteed Hit':'Bypasses the ordinary accuracy check. An effect that nullifies Guaranteed Hit can still prevent it from being guaranteed.'
};
const wikiSlug=text=>String(text).normalize('NFKD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const termPattern=new RegExp('(?<![\\w])('+Object.keys(wikiTerms).sort((a,b)=>b.length-a.length).join('|')+')(?![\\w])','gi');
const wikiTermKeys=new Map(Object.keys(wikiTerms).map(name=>[name.toLowerCase(),name]));
function effectWikiLinks(value) {
  return String(value).split(termPattern).map((part,index)=>index%2&&wikiTermKeys.has(part.toLowerCase())?
    `<a class="wiki-link" href="/effects-guide#${wikiSlug(part)}">${e(part)}</a>`:e(part)).join('');
}
function effectsGuide(url) {
  if(url.searchParams.has('ability-effect'))return renderEffectGuideAbilities(url);
  const content=renderEffectsGuideContent(wikiTerms,url);
  return typeof content==='object'?json(content):layout('Effects Guide',
    '<div class="canvas effect-guide-canvas reference-catalog"><section class="listing">'+workshopReferenceHeading('/effects-guide','Effects Guide')+
    '<p><a class="button client-enamel" href="/effects-guide/damage-tiers">Damage tier reference</a></p>'+content+'</section></div>','/effects-guide');
}

// This translation alias is never used as the Workshop's display label.
const physicalDmgReductionLabel='Physical Dmg Reduction';
const legacyPhysicalDmgReduction=/\breduction of phys(?:ical)? (?:dmg|damage)(?: taken)?\b/i;
function normalizeWorkshopCombatWording(value) {
  return typeof value==='string'?value.replace(new RegExp(legacyPhysicalDmgReduction.source,'gi'),physicalDmgReductionLabel):value;
}
function cleanReportText(value, separateEffects = false) {
  if (typeof value !== 'string') return value;
  const decoded = value.replace(/&(?:lt|gt|amp|quot|apos|nbsp|#39|#160);/gi,entity=>({
    '&lt;':'<','&gt;':'>','&amp;':'&','&quot;':'"','&apos;':"'",'&#39;':"'",'&nbsp;':' ','&#160;':' '
  })[entity.toLowerCase()]);
  const plain = normalizeWorkshopCombatWording(decoded)
    .replace(/<(?:br\b[^>]*|\/\s*(?:p|div|li))>/gi,'\n')
    .replace(/<\/?(?:p|div|ul|ol|li|b|strong|i|em|u|s|span|font|color|size|sprite)(?=[\s=>/])[^>]*>/gi,'')
    .replace(/[ \t]+\n/g,'\n').replace(/\n[ \t]+/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
  return separateEffects ? plain.replace(/(?<=[a-z0-9%+)])\/(?=[a-z])/gi,' / ').replace(/ \& /g,' and ') : plain;
}
const dreamEffectNames = {
  1:'Max HP', 26:'AGI', 63:'Strike Attack', 156:'Evasion Rate', 157:'Critical Dmg',
  158:'Critical Hit Rate', 159:'Critical Evasion Rate', 310:'Unit Attack Res', 311:'Area Attack Res',
  314:'DEF Piercing Rate', 321:'Slash Attack Res Piercing Rate', 327:'Missile Attack Res Piercing Rate',
  347:'Healing Power', 350:'Reaction Block Rate', 351:'Slash Attack Evasion Rate',
  357:'Elemental Chain Res', 368:'Unit Attack Res Piercing Rate', 372:'Physical Dmg Reduction Piercing Rate', 373:'Magic Dmg Reduction Piercing Rate',
  517:'Physical Damage Boost', 518:'Magic Damage Boost', 527:physicalDmgReductionLabel,
  528:'Magic Damage Reduction', 533:'Magic Damage Reduction for Wider Attack Area'
};
const percentDreamEffects = new Set([517,518,527,528,533]);
const archiveSupportIds=new Set(['SK_FF15_GLDS_P_1','SK_FF15_IGNS_P_1','SK_FF15_NCTT_P_1','SK_FF15_EC_PRMT_C_02B']);
function archiveSupportSummary(id,skills,effects) {
  if (!archiveSupportIds.has(id)) return '';
  const leaves=skills[id]?.effectIds?.self||[];
  const raw=effects[leaves[0]]?.data;
  if(!raw)return '';
  const labels={21:'ATK',23:'MAG',50:'All Elemental Res',152:'Range',190:'Acquired AP',319:'SPR Piercing Rate',369:'Area Attack Res Piercing Rate'};
  const terms=Object.keys(raw).filter(key=>/^type\d+$/.test(key)).flatMap(key=>{
    const i=key.slice(4),type=raw[key],label=labels[type]||dreamEffectNames[type];
    const value=raw['val'+i+'1']??raw['val'+i];
    return label&&Number.isFinite(value)?[label+' '+(value>0?'+':'')+value+([2,3].includes(raw['calc'+i])||type===190?'%':'')]:[];
  });
  if(id==='SK_FF15_NCTT_P_1'&&leaves.includes('BUFF_FF15_NCTT_P_1_HIT'))
    terms.push('When hit two or more times at once: restores own HP and AP and raises CT (up to 3 times)');
  return terms.join(' / ');
}
// Dream Enhancement: the passive and the upgraded action are separate source
// records. The SK_UES description describes the action; its effect packets
// (including target-lane packets on a self-only parent) describe the passive.
function dreamPassiveEntries(main,effects,links){
  const entries=[];
  const scope=main.data?.target===0?'Self':null;
  for(const id of new Set([...(main.effectIds?.self??[]),...(main.effectIds?.target??[])])){
    const record=effects[id],d=record?.data,fields=sourceEffectFields(record);
    if(!fields.length){
      entries.push({id,label:'Dream Enhancement source record',detail:'Effect packet is missing from the archive',scope:null,verified:false});
      continue;
    }
    for(const row of fields){
      const {type,calc,value,linkedId,timing,turns,conditions,tags}=row;
      const name=type===70&&calc===3?'All attack-type Res':
        type===183?'Attack Ability Activation Time':type===184?'Non-Attack Ability Activation Time':
        calc===3&&gearResistance[type]?gearResistance[type]+' Res':
        ({2:'Max TP',22:'DEF',24:'SPR',316:'AP Consumption'})[type]||
        dossierFlatNames[type]||spellEffectName(type,calc);
      const write=(label,detail,verified=true)=>entries.push({id,type,calc,label,detail,scope:verified?scope:null,verified});
      const unsupported=note=>write(name||'Dream Enhancement effect '+type,note,false);
      if(!scope||conditions.length||d.continues?.length||timing||turns||d.turn||
        d.chktgt||d.chktiming||d.scnt||d.ecnt||d.rate!=null&&d.rate!==200){
        unsupported('Recipient, timing, or activation rule not verified in the archive');continue;
      }
      if(linkedId){
        const distance=links?.distance?.[linkedId],kind={364:'Physical',365:'Magic'}[type];
        if(kind&&calc===1&&!tags.length&&Number.isFinite(value)&&value>0&&
          Number.isInteger(distance?.reduce_dmg_dist_min)&&distance.reduce_dmg_dist_min>=0&&
          Number.isInteger(distance?.reduce_dmg_dist_max)&&distance.reduce_dmg_dist_max>=distance.reduce_dmg_dist_min){
          write(kind+' Damage Reduction by Distance',value+'% at '+distance.reduce_dmg_dist_min+'–'+distance.reduce_dmg_dist_max+' panels');
        }else unsupported('Linked effect details not verified in the archive');
        continue;
      }
      if(tags.length){
        const eater=dossierOffense(type,calc,tags)?.[1];
        const species=type===511&&calc===30&&tags.length===1&&tags[0]===101;
        if(Number.isFinite(value)&&d.rate===200&&(eater||species)){
          const label=species?'Human Res':type===126?'Physical Man Eater':type===130?'Magic Man Eater':eater;
          write(label,signedAmount(value));
        }else unsupported('Attack, element, or species restriction not verified in the archive');
        continue;
      }
      if(type===535&&calc===40&&value==null){write('Nullifies CT Down','');continue;}
      if(!name||!Number.isFinite(value)||![1,2,3,30].includes(calc)||calc===30&&!percentDreamEffects.has(type)&&type!==532){
        unsupported('Effect value or operation not verified in the archive');continue;
      }
      const delta=type===316?-Math.abs(value):value;
      const percent=calc===2||calc===3||percentDreamEffects.has(type)||[190,316,363,532].includes(type);
      write(name,signedAmount(delta)+(percent?'%':''));
    }
  }
  return entries;
}
function dreamReport(unit, skills, effects, labelFor, links) {
  const ids = unit?.dreamEnhancements?.abilityIds ?? [];
  const main = skills[ids[0]];
  if (!main) return [];
  const entries=dreamPassiveEntries(main,effects,links);
  const upgrades = main.data.replace ?? [];
  const active = new Set(Object.values(unit.resolvedAbilityIds ?? {}));
  const currentId = id=>dossierBoardRowReplacement(unit,id,skills)||id;
  const activeUpgrades = upgrades.filter(({skill_after})=>active.has(currentId(skill_after)));
  const named = (activeUpgrades.length ? activeUpgrades : upgrades)
    .map(({skill_after,skill_base})=>labelFor(currentId(skill_after)) || labelFor(skill_base)).filter(Boolean);
  const rows = [];
  const self=entries.filter(row=>row.verified).map(({label,detail})=>label+(detail?' '+detail:''));
  if(self.length) rows.push(['Dream Enhancement','Self · when unlocked\n'+[...new Set(self)].join('\n')]);
  for(const {label,detail} of entries.filter(row=>!row.verified))rows.push([label,detail]);
  if (named.length) rows.push(['Upgraded abilities',[...new Set(named)].join('\n')]);
  else if (upgrades.length) rows.push(['Upgraded abilities','The archive doesn’t provide a name for this upgrade.']);
  for (const id of ids.slice(1)) {
    const label = labelFor(id);
    if (label) rows.push(['Reincarnation passive',label]);
  }
  return rows;
}
function profileFields(rows, stats = false, resistance = false, readable = false, linkJobs = false, elementIcons = false, mainJobArt = '', jobs=[]) {
  const fields = rows.flatMap(row => {
    const pairs = [];
    for (let i = 0; i < row.length; i += 2) {
      const value = readable ? cleanReportText(row[i + 1],!stats) : row[i + 1];
      const negative = resistance && /^\(?[−-]\d/.test(String(value).trim());
      const label = typeof row[i] === 'string' ? row[i].replace(/^Cast-only\s*·\s*Self\s*·\s*/i,'').replace(/^damage (?:cap|limit)$/i,'Dmg Limit') : row[i];
      const image=elementIcons&&elements.includes(label)?'<img class="resistance-element-icon" src="/art/'+label.toLowerCase()+'_32.webp" width="18" height="18" alt="">':'';
      const job=/^(?:Main|Sub) Job/.test(label), matched=job?jobs.filter(j=>j.name===value||customJobLabel(j.name)===value):[];
      const display=job?inlineReferenceMarkup(value,label==='Main Job'?mainJobArt:inlineMainJobArt(matched.length===1?matched[0]:null)):e(value);
      pairs.push(`<div><dt>${image}${e(readable ? cleanReportText(label) : label)}</dt><dd${negative ? ' class="negative-stat"' : ''}>${linkJobs&&/^(?:Main|Sub) Job/.test(label)&&value!=='—'? `<a class="wiki-link" href="/units?q=${encodeURIComponent(value)}">${display}</a>`:display}</dd></div>`);
    }
    return pairs;
  });
  return `<dl class="${stats ? 'unit-stats' : 'unit-fields'}">${fields.join('')}</dl>`;
}
// Match the in-game Basic column used by Formation's Stats Details.
const dossierStatCodes={hp:'hp',tp:'mp',mp:'mp',ap:'ap',atk:'atk',mag:'mag',def:'def',spr:'mnd',mnd:'mnd',
  agi:'spd',spd:'spd',speed:'spd',dex:'dex',luck:'luk',luk:'luk',move:'mov',mov:'mov',jump:'jmp',jmp:'jmp',
  accuracy:'hit',acc:'hit',hit:'hit',evasion:'avd',evade:'avd',avd:'avd','unit attack res':'uar','area attack res':'aar',
  'damage cap':'dmax','critical hit rate':'crt','critical evasion':'crta'};
function dossierBasicStats(rows,unit){
  const raw=unit?.statsByTier?.at(-1);
  const {baseline}=permanentJobBaseline(unit,raw);
  return rows.map(row=>row.map((value,i)=>{
    if(i%2===0)return value;
    const code=dossierStatCodes[String(row[i-1]).trim().toLowerCase()];
    if(!code)return value;
    const amount=permanentJobStatKeys.includes(code)?baseline?.[code]:raw?.[code];
    if(Number.isFinite(amount))return amount.toLocaleString('en-US');
    // Never present a raw growth input as Basic when the job route cannot be verified.
    return permanentJobStatKeys.includes(code)?'—':value;
  }));
}
// Common reference setup for the two playtest dossiers. These are support
// record IDs, not invented stat overrides or builder equipment defaults.
const dossierResistanceSupports={
  UN_LW_P_STRN_10:['SK_LW_STRN_10_P_1','SK_LW_MDA_P_1'],
  UN_LW_P_MONT_10:['SK_LW_MONT_10_P_2']
};
function dossierResistanceRows(unit,skills,effects) {
  if(!unit)return [];
  const raw=unit.statsByTier?.at(-1)||{};
  const get=id=>id&&(skills[unit.resolvedAbilityIds?.[id]||id]||skills[id]);
  const supportIds=(dossierResistanceSupports[unit.id]||[]).filter(id=>unit.abilityIds.includes(id));
  const dream=get(unit.dreamEnhancements?.abilityIds?.[0]);
  const skillRows=[dream,...supportIds.map(get)].filter(Boolean).flatMap(skill=>
    [...new Set([...(skill.effectIds?.self||[]),...(skill===dream||skill.data.target===0?skill.effectIds?.target||[]:[])])]
      .flatMap(id=>sourceEffectFields(effects[id])));
  const sources=[...permanentPersonalMasteryRows(resolvedMasterAbility(unit,skills),effects),...skillRows]
    .filter(row=>row.calc===1&&!row.turns&&!row.timing&&!row.conditions.length&&!row.tags.length&&!row.linkedId&&Number.isFinite(row.value));
  const board=permanentUnitBoard.units[unit.id];
  return [['uar',310],['aar',311]].map(([key,type])=>{
    const boardTotal=[...(board?.effects||[]),...(board?.exEffects||[])]
      .filter(([t,calc])=>t===type&&calc===1).reduce((sum,[,,value])=>sum+value,0);
    const result=(raw[key]||0)+boardTotal+sources.filter(row=>row.type===type).reduce((sum,row)=>sum+row.value,0);
    return [permanentResLabels[key],signedAmount(result)];
  });
}
// Keep the overview compact; other stats remain in Stats Details.
const clientQuickStatLimit=20;
const clientStatColumns = [
  [['Resources',['HP','TP','AP']],['Offense',['ATK','MAG','ACC','DEX']]],
  [['Defense',['DEF','SPR','EVADE','Unit Attack Res','Area Attack Res']],['Movement & Luck',['AGI','Move','Jump','Luck']]]
];
const clientStatAliases = {accuracy:'acc',hit:'acc',evasion:'evade',spd:'agi',speed:'agi',mnd:'spr'};
function clientBaseStats(rows, extrasOnly=false, pilot=false) {
  const stats = rows.flatMap(row=>Array.from({length:Math.floor(row.length/2)},(_,i)=>[row[i*2],row[i*2+1]]))
    .filter(([name])=>!/^(?:BRV|FTH|Bravery|Faith)$/i.test(String(name).trim()));
  if(pilot&&!extrasOnly){
    const keys=['hp','spd','mp','dex','ap','luk','atk','mov','mag','jmp','def','hit','mnd','avd','uar','aar'];
    const labels={hit:'ACC',avd:'EVADE',uar:'UNIT RES',aar:'AREA RES'};
    const byCode=new Map(stats.map(([name,value])=>[dossierStatCodes[String(name).trim().toLowerCase()],value]));
    const line=key=>{
      const name=statLabels[key]||permanentResLabels[key];
      const value=String(byCode.get(key)??'—').replace(/^\(([+−-]?\d+(?:\.\d+)?%?)\)$/,'$1');
      return '<div data-dossier-stat="'+key+'"><dt'+(labels[key]?' aria-label="'+e(name)+'" title="'+e(name)+'"':'')+'>'+
        e(labels[key]||name)+'</dt><dd'+(/^[−-]\d/.test(value)?' class="is-negative"':'')+'>'+e(value)+'</dd></div>';
    };
    return '<div class="client-base-stats"><dl class="formation-core dossier-formation-basics" aria-label="Basic unit stats">'+keys.slice(0,14).map(line).join('')+
      '</dl><hr class="formation-stats-divider"><dl class="formation-core dossier-formation-basics" aria-label="Basic unit and area resistance">'+keys.slice(14).map(line).join('')+'</dl></div>';
  }
  const used = new Set();
  let remaining=clientQuickStatLimit;
  const columns=clientStatColumns.map(groups=>groups.map(([title,labels])=>{
    const fields=labels.slice(0,remaining).map(label=>{
      const index=stats.findIndex(([name],i)=>{
        const key=String(name).trim().toLowerCase();
        return !used.has(i)&&(clientStatAliases[key]||key)===label.toLowerCase();
      });
      if(index<0)return [label,'—'];
      used.add(index);
      return [label,stats[index][1]];
    });
    remaining-=fields.length;
    return {title,fields};
  }));
  const extra=stats.filter((_,i)=>!used.has(i));
  if (extrasOnly) return extra.length ? `<div class="client-extra-stats"><h3>Additional base stats</h3>${profileFields(extra,true)}</div>` : '';
  return '<div class="client-base-stats">'+columns.map(groups=>'<div class="client-stat-column">'+
    groups.filter(({fields})=>fields.length).map(({title,fields})=>'<div class="client-stat-group"><h3>'+e(title)+'</h3>'+profileFields(fields,true)+'</div>').join('')+'</div>').join('')+'</div>';
}
// Trajectory and whether a strike continues through targets are distinct
// from aim range, effect footprint, and how many anchors the player picks.
function abilityTrajectoryData(data={}){
  const trajectory=data.line===1?'straight':data.line===2?'arc':null;
  const piercing=data.pierce===1?true:trajectory&&(data.pierce==null||data.pierce===0)?false:null;
  return {...(trajectory?{trajectory}:{}),...(piercing!==null?{piercing}:{})};
}
function abilityTrajectoryRows({trajectory,piercing}={}){
  return [
    ...(trajectory?[['Trajectory',trajectory==='arc'?'Arcing line':'Straight line']]:[]),
    ...(typeof piercing==='boolean'?[['Piercing',piercing?'Yes':'No']]:[]),
  ];
}
function abilityTargeting({rangeShape, range, minimumRange=0, rangeWidth=1, areaWidth=1, rangeLabel, areaShape, area, rangeHeight, areaHeight, targets, excludeSelf, trajectory, piercing, extent=6}, costRows=[], showFields=true) {
  const includes = (shape, radius, x, y) => {
    const ax = Math.abs(x);
    const ay = Math.abs(y);
    if (shape === 'plus' || shape === 'line') return (x === 0 || y === 0) && ax + ay <= radius;
    if (shape === 'diamond') return ax + ay <= radius;
    if (shape === 'rays') return (ax===ay||!ax||!ay)&&Math.max(ax,ay)<=radius;
    if (shape === 'fan'||shape === 'two-wing') {
      const forward=Math.max(ax,ay),side=Math.min(ax,ay);
      return forward<=radius&&forward>side&&(shape==='fan'||side<=1);
    }
    if (shape === 'square') return Math.max(ax,ay) <= radius; // Same as Map Browser effect shape 2.
    if (shape === 'square-cast-strip') return Math.max(ax,ay) <= radius&&Math.min(ax,ay)<=1;
    if (shape === 'x') return ax === ay && ax <= radius;
    if (shape === 'box-diagonal-tips') return radius===2&&(ax<=1&&ay<=1||ax===2&&ay===2);
    if (shape === 'directional-t') {
      const forward=Math.max(ax,ay),side=Math.min(ax,ay);
      return forward>0&&forward<=radius&&side<=(forward===radius?1:0);
    }
    return x === 0 && y === 0;
  };
  const cells = [];
  const radius=Number.isSafeInteger(extent)?Math.max(6,Math.min(18,extent)):6;
  for (let y = -radius; y <= radius; y++) {
    for (let x = -radius; x <= radius; x++) {
      const caster = x === 0 && y === 0;
      const distance=rangeShape==='square-cast-strip'||rangeShape==='rays'?Math.max(Math.abs(x),Math.abs(y)):Math.abs(x)+Math.abs(y);
      const inRange = !caster && distance>=minimumRange && includes(rangeShape, range, x, y);
      const inArea = areaShape === 'directional-t' ? y<0&&y>=-range&&Math.abs(x)<=(y===-range?1:0)
        : areaShape === 'line'
        ? -y>=Math.max(1,minimumRange)&&-y<=range&&Math.abs(x)<=Math.min(range,Math.max(0,rangeWidth-1))
        : areaShape==='fan'||areaShape==='two-wing'
        ? -y>=1&&-y<=range&&(areaShape==='fan'?Math.abs(x)<-y:Math.abs(x)===1)
        : areaShape==='sideways'
        ? Math.abs(x)<=area&&-y>=range&&-y<=range+(areaWidth===2?area:0)
        : includes(areaShape, area, x, y + range);
      const style = caster ? 'caster' : inArea ? 'effect' : inRange ? 'range' : 'empty';
      cells.push(`<span class="tile-${style}"></span>`);
    }
  }
  const rangeText = range ? `${minimumRange>0&&minimumRange<range?minimumRange+'–':''}${range} ${range===1?'tile':'tiles'} (${rangeLabel??(rangeShape==='directional-t'?'directional T':rangeShape==='square-cast-strip'?'cross with side strips':rangeShape)})` : 'Self';
  const areaText = areaShape==='sideways'?'Sideways line, radius '+area+(areaWidth===2?' with forward extension':''):
    areaShape==='fan'?'Directional fan':areaShape==='two-wing'?'Two side lines':
    areaShape==='line'&&rangeWidth>1?'Directional line, width '+rangeWidth:areaShape === 'box-diagonal-tips' ? '3×3 box plus four diagonal corner panels' : areaShape === 'directional-t' ? 'Five tiles in the selected direction' : areaShape === 'line' ? 'Piercing line' : areaShape === 'single'
    ? 'One tile per target' : `${areaShape === 'x' ? 'X' : areaShape}, ${area}-tile radius`;
  const fields = [['Range', rangeText], ['Target Area', areaText], ...abilityTrajectoryRows({trajectory,piercing})];
  if (minimumRange === range && range>0) fields.push(['Minimum cast range', minimumRange+' '+(minimumRange===1?'tile':'tiles')]);
  if (rangeHeight !== undefined) fields.push(['Range Height', rangeHeight]);
  if (areaHeight !== undefined) fields.push(['Area Height', areaHeight]);
  if (targets) fields.push(['Targets', `Up to ${targets}`]);
  if (excludeSelf) fields.push(['Self Targeting','Unavailable']);
  return `<figure class="ability-targeting">
    <div class="ability-tile-grid" aria-hidden="true" data-grid-radius="${radius}"${radius>6?' style="grid-template-columns:repeat('+(radius*2+1)+',1fr);width:min(100%,'+Math.max(10,(radius*2+1)*.68)+'rem)"':''}>${cells.join('')}</div>
    <figcaption>${showFields?profileFields(fields):''}<ul class="ability-tile-legend" aria-label="Tile colors"><li class="tile-caster">Caster</li><li class="tile-range">Range</li><li class="tile-effect">Example area</li></ul>${costRows.length?attackCostPanel(costRows):''}</figcaption>
  </figure>`;
}
function abilityReportRows(rows) {
  return rows.map(([label,value])=>{
    if (typeof value !== 'string') return [label,value];
    const clean = cleanReportText(value,true);
    // Preserve source sentence order. Only break at clear starts of new effect clauses.
    const text = clean.length > 150
      ? clean.replace(/(?<=[.!?]) +(?=(?:Also |Then |Additionally |Raises |Lowers |Bestows |Grants |Removes |Restores |Deals |Destroys |Nullifies |Activates |Enhances |When |For \d+ turns))/g,'\n')
      : clean;
    return [label,text];
  });
}
function attackCostPanel(rows) {
  return '<div class="attack-costs"><h5>Cost &amp; uses</h5>'+profileFields(rows)+'</div>';
}
const attackTag=(style,label,description=label,icon='')=>
  '<span class="attack-tag tag-'+style+'" title="'+e(description)+'">'+icon+e(label)+'</span>';
function attackElementTags(ability) {
  return [...new Set(ability.attackFacts?.elements||[])].map(code=>{
    const name=code===0?'Non-elemental':elements[code-1];
    if(!name)return '';
    const icon=code?'<img width="16" height="16" alt="" src="/art/'+name.toLowerCase()+'_32.webp">':'';
    return attackTag('element',name,name+' damage',icon);
  }).join('');
}
function attackTagSpecs(ability) {
  const chips=[];
  const report=ability.gameEffects;
  const facts=ability.attackFacts||{};
  const chip=(style,label,detail=label,placement)=>chips.push({style,label,detail,placement});
  const values=new Map((ability.details||[]).map(([key,value])=>[key,/^\d+$/.test(String(value))?Number(value):value]));
  const speed=facts.activation??Number(values.get('Activation Time'));
  if(Number.isFinite(speed)&&speed>0){
    const kind=facts.activationType===2?'Jump':facts.activationType===1?'Cast':'Activation';
    chip('cast',kind+' '+speed,kind+' speed: '+speed);
  }
  if(Number.isFinite(report?.damageModifier)) {
    const mode=facts.drain?'Drain':'DMG';
    chip('damage',mode+' '+report.damageModifier+'%',(facts.drain?'Base drain damage':'Base damage')+' modifier: '+report.damageModifier+'%');
  } else if(report?.directHeal) {
    const {calc,value}=report.directHeal;
    chip('heal','Heal '+value+'%',calc===12?'Base healing modifier: '+value+'%':'Restores '+value+'% of max HP','title');
  }
  if(!Number.isFinite(report?.damageModifier)&&/^(?:XS|S|M|L|XL|XXL)$/.test(facts.powerTier)) {
    const mapped=facts.useProposalModifier?proposalDamageTierFor(facts.powerTier):null;
    if(mapped)chip('damage','DMG '+mapped.modifier+'% ('+mapped.tier+')','Proposal base damage: '+mapped.modifier+'%; matched to '+mapped.example);
    else chip('damage','DMG '+facts.powerTier,'Damage tier '+facts.powerTier+' (numeric modifier not provided)');
  }
  if(Number.isFinite(facts.hpAbsorbPercent))chip('heal','Absorb HP '+facts.hpAbsorbPercent+'%','Restores '+facts.hpAbsorbPercent+'% of damage dealt as HP.');
  const valid=n=>Number.isFinite(n)&&n>0;
  const uses=facts.uses??values.get('Uses');
  if(valid(uses)) chip('uses',uses+(uses===1?' use':' uses'));
  if(valid(facts.hits))chip('hits',facts.hits+' hits');
  if(facts.guaranteed)chip('guaranteed','Guaranteed Hit');
  else if(facts.highAccuracy)chip('guaranteed','High Accuracy');
  if(facts.piercing)chip('piercing','Piercing','Passes through targets');
  if(facts.targetScaling) {
    const {formula,val1}=facts.targetScaling;
    const label=formula===1?'Fewer targets':'More targets';
    chip('scaling',label,'Damage rises with '+label.toLowerCase()+'; standard damage at '+val1+' or more targets');
  }
  if(valid(facts.hpCost))chip('hp','HP cost '+facts.hpCost,'Recorded HP cost: '+facts.hpCost);
  if(facts.scaling)chip('scaling',facts.scaling+'-based',facts.scaling+'-based damage');
  if(facts.type)chip('type',facts.type,facts.type+' attack');
  for(const [label,value] of [['AP',facts.ap??values.get('AP Cost')],['TP',facts.tp??values.get('TP Cost')]]) {
    if(valid(value))chip(label.toLowerCase(),value+' '+label,label+' cost: '+value);
  }
  return chips;
}
function attackActivationTag(facts={},activation){
  const [chip]=attackTagSpecs({attackFacts:{activation:facts.activation,activationType:facts.activationType},details:[['Activation Time',activation]]});
  return chip?attackTag(chip.style,chip.label,chip.detail):'';
}
function attackTags(ability,placement='metrics'){
  const chips=attackTagSpecs(ability).filter(chip=>(chip.placement??'metrics')===placement);
  const rendered=chips.map(chip=>attackTag(chip.style,chip.label,chip.detail)).join('');
  return placement==='title'?rendered:rendered?'<span class="attack-tags">'+rendered+'</span>':'';
}
const practiceAbilityLink=href=>href?'<p class="ability-practice-link"><a class="button client-enamel" href="'+e(href)+'">Practice this ability</a></p>':'';
function abilitySequenceTag(effects){
  const id=effects?.abilityId;
  if(!id)return '';
  const steps=mapSequenceForAction(id);
  if(steps?.length)return attackTag('scaling','Sequence','Linked steps: '+steps.map(step=>step.name).join(' → '));
  if(mapSequenceIndex.wrappers[id]?.length)return attackTag('scaling','Sequence upgrade','This upgrade affects a sequenced ability.');
  return '';
}
function dossierSignatureActions(unit,sections) {
  const ids=unit?.formationAbilityIds;
  if(!ids)return '';
  const exact=id=>unit.workshopServerPatch?.boardSkillIds?.[id]||unit.resolvedAbilityIds?.[id]||id;
  const entries=sections.find(section=>section.title==='Active Abilities')?.entries??[];
  const seen=new Set();
  const cards=[['Limit Break',ids.limit],...(ids.j25??[]).map(id=>['Job Lv. 25',id])].flatMap(([label,id])=>{
    if(!id||seen.has(exact(id)))return [];
    const matches=entries.filter(({ability})=>ability?.anchor&&exact(ability.gameEffects?.abilityId)===exact(id));
    if(matches.length!==1)return [];
    const {ability}=matches[0], aim=ability.targeting;
    seen.add(exact(id));
    const description=ability.archiveDescription||ability.gameEffects?.archiveDescription;
    const timings=[...new Set((ability.gameEffects?.archiveValues??[]).map(row=>row.scope))];
    const tags=attackTagSpecs(ability).filter(chip=>['hits','ap','tp','cast'].includes(chip.style))
      .map(chip=>attackTag(chip.style,chip.label,chip.detail)).join('');
    return ['<article class="dossier-signature-card"><p class="dossier-signature-slot">'+e(label)+'</p>'+
      '<h4><a href="#'+e(ability.anchor)+'">'+e(ability.name)+'</a></h4>'+
      (tags?'<div class="attack-tags">'+tags+'</div>':'')+
      '<p>'+e(description||'Archive description not supplied.')+'</p>'+
      (timings.length?'<p class="dossier-signature-timing">Effect timing: '+e(timings.join(' / '))+'</p>':'')+
      (aim?abilityTargeting(aim):'<p class="dossier-signature-timing">Targeting diagram not available.</p>')+'</article>'];
  });
  return cards.length?'<section class="dossier-signature"><h3>Signature actions</h3>'+
    '<div class="dossier-signature-grid">'+cards.join('')+'</div></section>':'';
}
function attackReport(ability,rows,limitBreak,job) {
  const {name,gameEffects,details,anchor,targeting,castLabel,subjobLabel,archiveDescription,targetingFacts}=ability;
  const other=(details||[]).filter(([key])=>!/^(?:AP Cost|TP Cost|Uses|Activation Time)$/.test(key));
  const context=limitBreak?'':subjobLabel?'Subjob: '+subjobLabel:job;
  const description=abilityDescriptionBlock(gameEffects,rows,ability.linkGlossary,context,archiveDescription,true,true);
  const facts=other.length?'<div class="ability-details">'+profileFields(other,true,false,true)+'</div>':'';
  const heading=castLabel?'Initial cast':'Targeting';
  const flightRows=abilityTrajectoryRows(ability.targetingFlight);
  const authoredFacts=targetingFacts?.length?'<div class="hk-aim-facts">'+profileFields(targetingFacts,false,false,true)+'</div>':'';
  const aim=targeting||authoredFacts?'<div class="attack-aim"><h4>'+heading+'</h4>'+authoredFacts+(targeting?abilityTargeting(targeting,[],!authoredFacts):'')+'</div>':flightRows.length?'<div class="attack-aim"><h4>Targeting</h4>'+profileFields(flightRows)+'</div>':'';
  return '<details class="profile-ability'+(limitBreak?' limit-break':'')+' client-ability-report attack-detail-report attack-report-row"'+
    (anchor?' id="'+e(anchor)+'" data-skill-name="'+e(cleanReportText(name))+'"'+(subjobLabel?' data-skill-context="'+e(subjobLabel+' Subjob')+'"':''):'')+'><summary class="attack-row-summary"><span class="attack-row-title">'+attackElementTags(ability)+attackTags(ability,'title')+
    '<button type="button" class="attack-row-name ability-name-button" data-ability-report="'+e(cleanReportText(name))+'" aria-haspopup="dialog">'+e(cleanReportText(name))+'</button></span>'+
    attackTags(ability)+abilitySequenceTag(gameEffects)+'<span class="attack-row-chevron" aria-hidden="true"></span></summary>'+
    '<div class="attack-details-grid'+(targeting||authoredFacts?' has-targeting':'')+'"><div class="attack-details-copy">'+
    description+facts+practiceAbilityLink(ability.practiceHref)+'</div>'+aim+'</div></details>';
}
function attackReportList(entries,isLimitEntry,mainJob,captureAbility) {
  const groups=new Map();
  const used=new Set(entries.map(entry=>entry.ability?.anchor).filter(Boolean));
  for(const entry of entries){
    if(!entry.ability)continue;
    const limit=Boolean(isLimitEntry?.(entry));
    const ability={...entry.ability,linkGlossary:entry.ability.linkGlossary??Boolean(entry.ability.anchor)};
    if(!ability.anchor){
      const base='ability-'+wikiSlug(ability.name);
      let anchor=base;
      for(let i=2;used.has(anchor);i++)anchor=base+'-'+i;
      used.add(anchor);
      ability.anchor=anchor;
    }
    const group=limit?'Limit Break':ability.subjobLabel?ability.subjobLabel+' · Subjob':mainJob||'Main job';
    if(!groups.has(group))groups.set(group,[]);
    const markup=attackReport(ability,entry.rows,limit,mainJob);
    captureAbility?.(entry,markup);
    groups.get(group).push(markup);
  }
  const order=[...groups.keys()].filter(key=>key!=='Limit Break');
  if(groups.has('Limit Break'))order.push('Limit Break');
  return order.map(group=>'<div class="attack-report-group"><h3>'+e(group)+'</h3>'+groups.get(group).join('')+'</div>').join('');
}
function profileAbility({name, details, targeting, targetingFlight, castLabel, gameEffects, anchor, archiveDescription, subjobLabel, attackFacts, linkGlossary,practiceHref}, rows, slot = '', limitBreak = false, report = false, attack = false, job = '') {
  const cap=gameEffects?.maxLevel;
  const flightRows=abilityTrajectoryRows(targetingFlight);
  const withTargeting=attack||!!targeting||flightRows.length>0;
  const costRows=withTargeting?(details||[]).filter(([key])=>/^(?:AP Cost|TP Cost|Uses)$/.test(key)):[];
  const activation=report?attackActivationTag(attackFacts,details?.find(([key])=>key==='Activation Time')?.[1]):'';
  const otherDetails=(details||[]).filter(([key])=>!(activation&&key==='Activation Time')&&(!withTargeting||!/^(?:AP Cost|TP Cost|Uses)$/.test(key)));
  const context=limitBreak?'':subjobLabel?'Subjob: '+subjobLabel:job;
  const descriptionMarkup=abilityDescriptionBlock(gameEffects,rows,linkGlossary??Boolean(anchor),context,
    archiveDescription||gameEffects?.archiveDescription,true,true);
  const detailsMarkup=otherDetails?.length?'<div class="ability-details"><h4'+(report?' class="report-visually-hidden"':'')+'>Ability Details</h4>'+profileFields(otherDetails,true,false,report)+'</div>':'';
  return `<div class="profile-ability${limitBreak ? ' limit-break' : ''}${report ? ' client-ability-report' : ''}${attack?' attack-detail-report':''}"${anchor?' id="'+e(anchor)+'" data-skill-name="'+e(cleanReportText(name))+'"':''}${attack&&cap?' data-skill-cap="'+cap+'"':''}>
    <div class="ability-heading"><h3>${report?`<button type="button" class="ability-name-button" data-ability-report="${e(cleanReportText(name))}" aria-haspopup="dialog">${e(cleanReportText(name))}</button>`:anchor&&linkGlossary!==false?`<a href="#${e(anchor)}">${e(cleanReportText(name))}</a>`:e(name)}</h3>${slot?`<span>${e(report?cleanReportText(slot):slot)}</span>`:''}${attack&&cap?`<span class="attack-max-level">Max Lv. ${cap}</span>`:''}${activation}${abilitySequenceTag(gameEffects)}${!attack&&attackFacts?.hpCost?attackTag('hp','HP cost '+attackFacts.hpCost,'Recorded HP cost: '+attackFacts.hpCost):''}</div>
    ${descriptionMarkup}${detailsMarkup}${practiceAbilityLink(practiceHref)}
    ${targeting&&(report||castLabel)?`<h4>${castLabel?'Initial cast':'Targeting'}</h4>`:''}
    ${targeting?abilityTargeting(targeting,costRows):(flightRows.length?'<h4>Targeting</h4>'+profileFields(flightRows):'')+(costRows.length?attackCostPanel(costRows):'')}
  </div>`;
}

const isLimitBreak = title => /^(limit break|limit burst)$/i.test(title);
function signatureWeaponPanel(unitName,{defaultWeapon:weapon,signature,weaponRows}) {
  if(!weapon)return '';
  const name=statSlotName(weapon);
  const stats=weapon.data.status.at(-1)||{};
  const byStat=[['HP','hp'],['TP','mp'],['AP','ap'],['ATK','atk'],['MAG','mag'],['DEF','def'],['SPR','mnd'],
    ['ACC','hit'],['EVADE','avd'],['AGI','spd'],['DEX','dex'],['CRIT','crt'],['CRIT EVADE','crta'],['Luck','luk']];
  const effects=[],limited=[],triggers=[];
  const seen=new Set();
  for(const r of weaponRows) {
    const label=teamEffectLabel(r.type,r.calc);
    const line=r.triggerLabel||(label&&Number.isFinite(r.value)?label+' ('+teamEffectString(r.type,r.calc,r.value)+')':null);
    if(!line||seen.has(line)||r.note?.startsWith('Not eligible'))continue;
    seen.add(line);
    if(r.triggerLabel||r.note)triggers.push(line);
    else (r.unitExclusive?limited:effects).push(line);
  }
  const group=(title,rows,scope='')=>rows.length?'<div class="fang-effects'+(scope?' limited':'')+'"><h4>'+e(title)+'</h4>'+
    (scope?'<p>'+e(scope)+'</p>':'')+'<ul>'+rows.map(row=>'<li>'+e(row)+'</li>').join('')+'</ul></div>':'';
  const fang=weapon.id==='AF_LW_SPE_STRN_10';
  const weaponArt=catalogIcon('equipment',weapon.id);
  const icon=weaponArt?'<img src="'+e(weaponArt)+'" width="96" height="96" alt="">':'<div class="signature-emblem" aria-hidden="true">⚔</div>';
  const metadata=fang?'<span class="fang-stars" aria-label="5 stars">★★★★★</span>':'<span class="signature-kind">Personal weapon</span>';
  return '<article class="fang-panel signature-weapon-panel"><div class="fang-heading">'+icon+'<div>'+metadata+
    '<h3>'+e(name)+'</h3><span>'+ (fang?'Lv. 30/30':'Highest recorded stat tier')+'</span></div></div>'+
    '<dl class="fang-stats">'+byStat.filter(([,code])=>fang||Object.hasOwn(stats,code)).map(([label,code])=>
      '<div><dt>'+e(label)+'</dt><dd>'+e(stats[code]??'—')+'</dd></div>').join('')+'</dl>'+
    group('Bestowed Effects',effects)+group('Limited Bestowed Effects',limited,unitName+' only')+group('Conditional Effects',triggers)+
    (weaponRows.some(r=>!teamEffectLabel(r.type,r.calc)&&!r.triggerLabel)?'<p class="signature-unmapped">Some conditional effects are not included in these stats.</p>':'')+
    '</article>';
}
const reportAnchor = title => 'report-' + title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'');
const reportViewNames = new Map([
  ['Support Abilities','Supports'], ['Non-Attack Abilities','Buffs'], ['Active Abilities','Active Abilities'],
  ['Reaction Abilities','Reactions'],
  ['Equipment','Equipment'], ['Revised kit','Revised kit']
]);
const activeSourceSections = new Set(['Attack Abilities','Non-Attack Abilities']);
// Damage is not required for an offensive action. Target code 12 is shared
// with targeted cures, so use the archived effect type as well as the target.
function dossierOffensiveAction(data) {
  return abilityDamageModifier(data)!=null||data?.target===11||(data?.target===12&&data?.eff_type===5);
}
function dossierActiveTabEntry(entry, skills, effects) {
  const id=entry.ability?.gameEffects?.abilityId||entry.raw?.abilityId;
  return isLimitBreak(entry.title)||skills[id]?.data?.slot===6||entry.raw?.parameters?.slot===6||
    id==='SK_LW_STRN_10_M_3'||dossierOffensiveAction(skills[id]?.data||entry.raw?.parameters)||dossierDirectHealRows(skills[id],effects).length>0;
}
function withActiveAbilities(sections, skills={}, effects={}) {
  const attacks=sections.find(section=>section.title==='Attack Abilities');
  const buffs=sections.find(section=>section.title==='Non-Attack Abilities');
  if(!attacks&&!buffs)return sections;
  const active=entry=>dossierActiveTabEntry(entry,skills,effects);
  const activeEntries=[...(attacks?.entries||[]),...(buffs?.entries||[]).filter(active)];
  const buffEntries=(buffs?.entries||[]).filter(entry=>!active(entry));
  const replacement=[
    ...(buffEntries.length?[{...buffs,heading:'Buffs',entries:buffEntries}]:[]),
    ...(activeEntries.length?[{title:'Active Abilities',entries:activeEntries,lead:
      '<span class="report-fragment-alias" id="report-attack-abilities" aria-hidden="true"></span>'}]:[])
  ];
  let inserted=false;
  return sections.flatMap(section=>{
    if(!activeSourceSections.has(section.title))return [section];
    if(inserted)return [];
    inserted=true;
    return replacement;
  });
}
function reportTabs(views) {
  return '<nav class="report-tabs" aria-label="Unit report views" data-report-tabs>' +
    views.map(({title,id})=>`<a href="#${id}">${e(reportViewNames.get(title))}</a>`).join('') + '</nav>';
}
function enhancementFields(rows,glossary=false) {
  const line=glossary?effectWikiLinks:e;
  const dream=rows.find(([label])=>label==='Dream Enhancement');
  const other=rows.filter(row=>row!==dream);
  const description=dream?'<div class="ability-description"><h4 class="ability-description-label">Dream Enhancement</h4>'+
    '<div class="ability-description-copy ability-description-joined"><p>'+dream[1].split('\n').map(line).join('<br>')+'</p></div></div>':'';
  return description+(other.length?'<dl class="unit-fields enhancement-fields">'+other.map(([title,value])=>{
    const parts=[...new Set(cleanReportText(value||'',true).split(/\n+/).map(part=>part.trim()).filter(Boolean))];
    return '<div><dt>'+e(title)+'</dt><dd>'+line(title==='Upgraded abilities'?proseList(parts):parts.join(' ')||'—')+'</dd></div>';
  }).join('')+'</dl>':'');
}
function dossierBuffGroups(entries,mainJob,render) {
  const groups=new Map();
  for(const entry of entries){
    const subjob=entry.ability?.subjobLabel;
    const label=subjob?subjob+' · Subjob':mainJob||'Main job';
    if(!groups.has(label))groups.set(label,[]);
    groups.get(label).push(entry);
  }
  const main=mainJob||'Main job';
  const ordered=[...groups.keys()].sort((a,b)=>Number(b===main)-Number(a===main));
  return ordered.map(label=>'<div class="subjob-group"><h3>'+e(label)+'</h3>'+
    groups.get(label).map(render).join('')+'</div>').join('');
}
// Support slots belong to their acquiring job; resolved EX skills can use a
// different family ID, so do not guess a job from the skill name or prefix.
function dossierSupportJobIndex(unit,id){
  if(!id)return null;
  return unit?.abilityJobIndices?.[id]||Object.entries(unit?.resolvedAbilityIds||{})
    .filter(([,resolved])=>resolved===id).map(([base])=>unit?.abilityJobIndices?.[base]).find(Boolean)||null;
}
function dossierSupportGroups(entries,unit){
  const groups=new Map();
  for(const entry of entries){
    const index=dossierSupportJobIndex(unit,entry.raw?.abilityId);
    if(!groups.has(index))groups.set(index,[]);
    groups.get(index).push(entry);
  }
  return [...groups].sort(([a],[b])=>(a??Infinity)-(b??Infinity)).map(([index,items])=>[
    customJobLabel(unit?.jobs?.[index-1]?.name)||'Other Supports',items,index
  ]);
}
function dossierSupportHeading(label,index){
  return index===1?label+' · Main Job':index>1?label+' · Subjob':label;
}
// Exact WOTV-CALC IDs only; dates describe one catalog region, not a server patch.
function dossierUnitDateSource(id){
  const candidate=wotvCalcUnitDates.units[id];
  if(!candidate)return null;
  const regions=['gl','jp'];
  const region=regions.find(code=>candidate[code]?.release&&candidate[code]?.updated)||
    regions.find(code=>candidate[code]?.release||candidate[code]?.updated);
  return region?{...candidate[region],region}:null;
}
function dossierUnitDateMarkup(id){
  const source=dossierUnitDateSource(id);
  const renderDate=value=>value?'<time datetime="'+e(value)+'">'+e(value)+'</time>':'<span aria-label="Not listed">—</span>';
  return '<div class="unit-info-history" data-unit-date-region="'+e(source?.region||'')+'"><dl><div><dt>Release</dt><dd>'+
    renderDate(source?.release)+'</dd></div><div><dt>Updated</dt><dd>'+renderDate(source?.updated)+'</dd></div></dl></div>';
}
function profileSection({title, heading, unitInfoCost, rows, entries, note, ability, jobGroups, statsLink, sourceDetails, lead, quietHeading, mastery, masteryNotes, linkJobs, attackJob, mainJobArt='', jobRefs=[], pilot=false}, showRaw = true, isLimitEntry, report = false, captureAbility) {
  const advanced = title === 'Advanced Statistics';
  const capture=(entry,markup)=>{captureAbility?.(entry,markup);return markup;};
  const content = title==='Active Abilities'&&entries ? attackReportList(entries,isLimitEntry,attackJob,captureAbility) : title==='Non-Attack Abilities'&&entries?.every(entry=>entry.ability) ?
    dossierBuffGroups(entries,attackJob,entry=>capture(entry,profileAbility(entry.ability,entry.rows,'',false,report,false,attackJob))) : jobGroups ? jobGroups.map(([job,items,index])=>{
      const supports=pilot&&title==='Support Abilities';
      const label=supports?dossierSupportHeading(job,index):job;
      return `<div class="${supports?'attack-report-group dossier-support-group':'subjob-group'}"><h3>${inlineReferenceMarkup(label,inlineMainJobArt(jobRefs.find(ref=>ref.name===job||customJobLabel(ref.name)===job)))}</h3>${items.map(item=>capture(item,profileAbility(item.ability,item.rows,'',false,report,false,job))).join('')}</div>`;
    }).join('') : entries
    ? entries.map(entry => (entry.ability
      ? capture(entry,profileAbility(entry.ability, entry.rows, isLimitEntry?.(entry) ? 'Limit Break' : entry.title, isLimitEntry?.(entry),report,title==='Attack Abilities',['Attack Abilities','Non-Attack Abilities'].includes(title)?attackJob:''))
      : `<div class="unit-entry${entry.wide?' wide-modifier-entry':''}${['Type Res', 'Elemental Res', 'Status Ailment Res'].includes(entry.title) ? ' resistance-report' : ''}${entry.title === 'Elemental Res' ? ' elemental-report' : ''}${entry.title === 'Status Ailment Res' ? ' ailment-report' : ''}"><h3>${e(entry.title)}</h3>${entry.lead||profileFields(entry.rows,false,['Type Res','Elemental Res','Status Ailment Res'].includes(entry.title),report,false,entry.title==='Elemental Res')}</div>`)).join('')
    : ability ? profileAbility(ability,rows,'',false,report,false,'') : title === 'BASE STATS' && report ? clientBaseStats(rows,false,pilot) : title==='MASTER ABILITY & ENHANCEMENTS'&&report?enhancementFields(rows,false):profileFields(rows,title === 'BASE STATS',false,report,linkJobs,false,mainJobArt,jobRefs);
  return `<section class="article unit-section${isLimitEntry && isLimitBreak(title) ? ' limit-break' : ''}"${report ? ` id="${reportAnchor(title)}" tabindex="-1"` : ''}>${statsLink ? '<div class="client-stat-title"><h2>BASE STATS</h2><button type="button" class="button client-enamel" commandfor="unit-stats-dialog" command="show-modal" aria-haspopup="dialog" aria-controls="unit-stats-dialog" data-stats-open>Stats Details</button></div>' : `<h2${quietHeading ? ' class="report-tab-heading"' : ''}>${unitInfoCost?`<span class="unit-info-cost">${e(unitInfoCost)}</span><span class="unit-info-separator" aria-hidden="true">|</span> `:''}${e(heading || title)}</h2>`}${lead || ''}${note ? `<p class="section-note">${e(note)}</p>` : ''}<div class="${advanced ? 'advanced-grid' : 'unit-section-content'}"${title==='Active Abilities'?' data-attack-list'+(attackJob?' data-attack-job="'+e(attackJob)+'"':''):''}>${mastery ? renderDossierMasteryRanks(mastery) : ''}${content}</div>${sourceDetails || ''}</section>`;
}

const otherModifierEntry=html=>({title:'Other',rows:[],wide:true,lead:'<div class="other-modifiers" data-other-modifiers>'+html+'</div>'});
const offenseModifierEntry=html=>({title:'Attack Modifiers',rows:[],wide:true,lead:'<div class="other-modifiers" data-offense-modifiers>'+html+'</div>'});
// The archived dossiers contain the pre-overlay EX branch rather than the board ID.
// Only translate these verified archive IDs for their owning units and active patch.
const dossierArchivedBoardRows={
  UN_VKPF_P_LZRD:{SK_LW_EC_BLM_A_06B:'SK_LW_EC_BLM_A_06'},
  UN_LW_P_SLVA:{SK_LW_EC_CLR_A_02B:'SK_LW_EC_CLR_A_02'}
};
function dossierBoardRowReplacement(unit,archiveId,skills){
  const original=dossierArchivedBoardRows[unit?.id]?.[archiveId];
  if(!original)return null;
  const id=unit.workshopServerPatch?.boardSkillIds?.[original];
  return id&&skills[id]&&unit.resolvedAbilityIds?.[original]===id?id:null;
}
function applyDossierBoardRows(sections,unit,skills){
  if(!dossierArchivedBoardRows[unit?.id]||!unit.workshopServerPatch?.boardSkillIds)return;
  for(const section of sections)for(const entry of section.entries||[]){
    const id=dossierBoardRowReplacement(unit,entry.raw?.abilityId,skills);
    if(!id||!entry.ability)continue;
    const record=skills[id];
    const d=record.data;
    const details=[['AP Cost',d.cost_ap],['TP Cost',d.cost_mp],['Uses',d.count],['Activation Time',d.ct_spd1]]
      .filter(([,value])=>value!==undefined);
    if(d.hit===100)details.push(['Hit','Guaranteed Hit']);
    const rangeShape={0:'plus',1:'diamond',10:'line'}[d.range_s??0];
    const areaShape={0:'plus',1:'diamond',5:'x'}[d.eff_s??0];
    const targeting=rangeShape&&areaShape?{rangeShape,range:d.range_l??0,
      areaShape:rangeShape==='line'?'line':d.eff_l?areaShape:'single',
      area:d.eff_l??0,rangeHeight:d.range_h,areaHeight:d.eff_h,targets:d.selectable_target_num}:undefined;
    entry.ability={...entry.ability,name:record.name,anchor:'ability-'+wikiSlug(record.name),details,targeting};
    entry.raw={abilityId:id,parameters:d};
    entry.rows=[['Effects',record.description],...(!targeting&&d.range_l!==undefined?[['Range',d.range_l]]:[])];
  }
}
async function profileSections(profile, custom, slug, loadoutPanel='', personalCard='', otherPanel='', offensePanel='', captureAbility, unitInfoCost='', equipmentReport='') {
  const [units,skills,effects,masteryLinks,boardJobs]=await Promise.all([tableData('units'),tableData('abilities'),tableData('effects'),tableData('mastery-links'),tableData('subjob-sources')]);
  const rawUnit=units[apiId(slug)];
  const declarations=unitDeclarationRows(rawUnit,skills,effects,apiId(slug));
  const pilot=!captureAbility; // Standalone dossiers share the same presentation in both browsers.
  const model=structuredClone(profile);
  applyDossierBoardRows(model.sections,rawUnit,skills);
  const basicSection=model.overview.find(section=>section.title==='BASE STATS');
  if(basicSection){
    basicSection.rows=dossierBasicStats(basicSection.rows,rawUnit);
    if(pilot)basicSection.rows.push(...dossierResistanceRows(rawUnit,skills,effects));
    basicSection.lead='<p class="basic-stat-basis">Basic includes maximum Job Lv. Bonus where verified. A dash means the Basic value is unavailable. Board bonuses and loadout effects are separate.'+
      (pilot?' The RES row uses a separate reference setup'+(dossierResistanceSupports[rawUnit?.id]?', including the listed unit’s reference supports.':'.'):'')+'</p>';
  }
  if (!custom) {
    const [details,...kit] = model.sections;
    const nameFor=id=>skills[id]?.name!==id?skills[id]?.name:null;
    const mastery=dossierMasteryRanks(rawUnit,skills,effects,masteryLinks,nameFor);
    const enhancements=model.overview.find(section=>/^master ability & enhancements$/i.test(section.title));
    if(enhancements) {
      enhancements.title='MASTER ABILITY & ENHANCEMENTS';
      if(mastery) {
        enhancements.mastery=mastery;
        enhancements.masteryNotes=enhancements.rows.filter(([label,value])=>label==='Master Ability'&&value&&!/^SK_/.test(value));
      }
      enhancements.rows=enhancements.rows.filter(([label,value])=>!/^Master Ability|^Transcendence/.test(label)&&!/^SK_/.test(value));
      enhancements.rows.push(...dreamReport(rawUnit,skills,effects,nameFor,masteryLinks));
      if(pilot)enhancements.rows=enhancements.rows.filter(([label])=>label!=='Reincarnation passive');
    }
    details.rows=details.rows.filter(([label,value])=>label!=='Cost'&&!jobId.test(value));
    details.heading='Unit Info';details.linkJobs=true;
    const anchors=new Map();
    const sections=new Map([
      ['Support Abilities',{title:'Support Abilities',entries:[]}],
      ['Attack Abilities',{title:'Attack Abilities',entries:[]}],
      ['Non-Attack Abilities',{title:'Non-Attack Abilities',entries:[]}],
      ['Reaction Abilities',{title:'Reaction Abilities',entries:[]}],
      ['Subjob Abilities',{title:'Subjob Abilities',entries:[]}]
    ]);
    for(const source of kit)for(const entry of source.entries||[]) {
      const id=entry.raw?.abilityId;
      if(!id||!nameFor(id))continue;
      const name=nameFor(id);
      const d=skills[id].data;
      const title=source.title==='Support Abilities'?'Support Abilities':source.title==='Reaction Abilities'?'Reaction Abilities':
        dossierOffensiveAction(d)||source.title==='Normal Attack'?'Attack Abilities':'Non-Attack Abilities';
      const anchor='ability-'+wikiSlug(name);
      const occurrence=(anchors.get(anchor)||0)+1;anchors.set(anchor,occurrence);
      const ability={...(entry.ability||{name}),name,anchor:anchor+(occurrence>1?'-'+occurrence:'')};
      if(source.title==='Sub Abilities') {
        const jobNames=(boardJobs[rawUnit?.id]?.[id]||[]).map(n=>customJobLabel(rawUnit.jobs[n-1]?.name)).filter(Boolean);
        if(jobNames.length) ability.subjobLabel=[...new Set(jobNames)].join(' / ');
      }
      if(ability.details)ability.details=ability.details.filter(([label])=>label!=='Hit');
      const rows=entry.rows.filter(([label,value])=>!/ · /.test(label)&&value!=='—'&&!/^SK_/.test(value));
      sections.get(title).entries.push({ability,raw:entry.raw,rows,title:d.slot===6?'Limit Break':source.title==='Normal Attack'?'Normal Attack':''});
    }
    const advanced=kit.find(section=>section.title==='Advanced Statistics');
    if(advanced&&otherPanel)advanced.entries.push(otherModifierEntry(otherPanel));
    if(advanced&&offensePanel)advanced.entries.push(offenseModifierEntry(offensePanel));
    const exactStats=rawUnit&&extractUnitStats(rawUnit);
    if(advanced&&exactStats?.tier) {
      const resistance=exactStats.groups.find(group=>group.label==='Status Ailment Resistance');
      const ailments=advanced.entries.find(entry=>entry.title==='Status Ailment Res');
      if(ailments&&resistance)ailments.rows=resistance.stats.map(row=>[row.name,row.value==null?'—':'('+(row.value>0?'+':'')+row.value+'%)']);
    }
    const displayed=[...sections.values()].filter(section=>section.entries.length);
    attachSourceEffectReport(displayed,rawUnit,skills,effects,masteryLinks,nameFor);
    const supports=sections.get('Support Abilities');
    if(pilot&&supports?.entries?.length){
      supports.jobGroups=dossierSupportGroups(supports.entries,rawUnit);
      delete supports.entries;
    }
    const render=section=>profileSection({...section,pilot,jobRefs:rawUnit?.jobs||[]},false,entry=>isLimitBreak(entry.title),true);
    const attackJob=details.rows.find(([label])=>label==='Main Job')?.[1];
    const activeSections=prepareSearchAnchors(withActiveAbilities(displayed,skills,effects));
    const views=activeSections.map(section=>({title:section.title,id:reportAnchor(section.title),content:
      profileSection({...section,pilot,quietHeading:true,attackJob,jobRefs:rawUnit?.jobs||[]},false,entry=>isLimitBreak(entry.title),true,captureAbility)}));
    if(equipmentReport) {
      const view={title:'Equipment',id:reportAnchor('Equipment'),content:render({title:'Equipment',quietHeading:true,rows:[],lead:equipmentReport})};
      const reaction=views.findIndex(item=>item.title==='Reaction Abilities');
      views.splice(reaction<0?views.length:reaction+1,0,view);
    }
    return {unitInfo:render({...details,rows:[...details.rows,...declarations],unitInfoCost,mainJobArt:inlineMainJobArt(rawUnit?.jobs?.[0]),sourceDetails:dossierUnitDateMarkup(apiId(slug))}),overview:'<div class="unit-overview">'+model.overview.map(section=>render({...section,statsLink:section.title==='BASE STATS'&&!!advanced})).join('')+'</div>',
      advanced:advanced?render({...advanced,lead:loadoutPanel+clientBaseStats(model.overview.find(section=>section.title==='BASE STATS')?.rows||[],true),sourceDetails:exactStats?unitStatsTable(exactStats):''}):'',views,unitExtras:''};
  }
  for (const section of model.sections) {
    if (section.title==='Equipment'&&personalCard) { section.lead=personalCard;section.rows=[];section.entries=undefined;delete section.note; }
    if (section.title === 'Equipment' && section.rows) {
      const codedRows = section.rows.filter(row=>/^AF_[A-Z0-9_]+$/.test(row[1]));
      if (codedRows.length) {
        section.rows = section.rows.filter(row=>!codedRows.includes(row));
      }
    }
    if (section.title !== 'Unit Details') continue;
    section.rows = section.rows.map(([label,value,...rest])=>{
      const name = customJobLabel(value);
      return [label,name || 'Unverified custom job name',...rest];
    });
  }
  const sterne = slug === 'un-lw-p-strn-10';
  const skillJob = id => customKitSource[slug]?.[id]?.job || rawUnit?.abilityJobIndices?.[id] || Object.entries(rawUnit?.resolvedAbilityIds||{}).filter(([,resolved])=>resolved===id).map(([base])=>rawUnit.abilityJobIndices?.[base]).find(Boolean);
  if (sterne) {
    const buffSlots = [
      ['Party Buff', 'SK_LW_STRN_10_S_4'],
      ['Personal Buff', 'SK_LW_STRN_10_S_2']
    ];
    const generic = model.sections.find(section => section.title === 'Buffs & Other Abilities');
    for (const [title, id] of buffSlots) {
      const full = model.sections.find(section => section.title === title);
      if (!full?.ability || full.ability.name !== abilityNames[id]) continue;
      if (generic?.entries) generic.entries = generic.entries.filter(entry => entry.raw?.abilityId !== id);
      if (full.ability.targeting?.excludeSelf && title === 'Personal Buff') full.title = 'Ally Buff';
    }
  }

  const inherited = new Map();
  for (const [base, final] of Object.entries(units[apiId(slug)]?.resolvedAbilityIds || {})) {
    const name = skills[base]?.name;
    if (name && name !== base) inherited.set(final,name);
  }
  const lookup = name => {
    if (!/^SK_[A-Z0-9_]+$/.test(name)) return name;
    const localized = skills[name]?.name;
    return customKitSource[slug]?.[name]?.name || abilityNames[name] || (localized !== name && localized) || inherited.get(name) || '';
  };
  const isLimitEntry = entry => isLimitBreak(entry.title) || skills[entry.raw?.abilityId]?.data.slot === 6;
  for (const section of model.sections) {
    if (sterne && section.title === 'Sub Abilities') {
      const inherited = section.entries.filter(entry => /^SK_LW_(MDA|DMC)_/.test(entry.raw?.abilityId));
      for (const entry of inherited) entry.title = entry.raw.abilityId.startsWith('SK_LW_MDA_') ? 'Magi Striker' : 'Conjoiner';
      section.entries = [...sterneDisplay.sections[section.title].entries,...inherited];
    } else if (sterne && sterneDisplay.sections[section.title]) {
      Object.assign(section,sterneDisplay.sections[section.title]);
    }
    if (sterne && section.title === 'Attack-Type Abilities') {
      const opener=section.entries?.find(entry=>entry.ability?.name==='Zanshin');
      if(opener)opener.rows=[
        ['Before damage','Removes Reraise.'],
        ['On hit','Deals Pierce damage (M) to enemies within range and absorbs 20% of damage dealt.'],
        ['On KO','Raises CT by 25 (up to once) and restores 15% of max HP.']
      ];
    }
    section.entries = section.entries?.flatMap(entry=>{
      const id = entry.raw?.abilityId;
      const source = customKitSource[slug]?.[id];
      if (source?.description) {
        entry.rows = [['Effects',source.description],...entry.rows.filter(([field])=>field !== 'Effects')];
      }
      if (source?.name) {
        if (entry.ability) entry.ability.name = source.name;
        else if (section.title === 'Support Abilities') entry.title = source.name;
      }
      if (entry.ability) {
        if (sterne && entry.raw?.abilityId === 'SK_LW_STRN_10_R_1') {
          const reference = skills.SK_LW_STRN_01_R_1;
          entry.ability.name = reference.name;
          entry.rows = [['Effects',reference.description]];
          const parameters = entry.raw.parameters;
          entry.ability.details = [['Activation chance',parameters.eff_rate + '% to ' + parameters.eff_rate1 + '% at max level']];
          delete entry.ability.targeting;
        }
        const original = entry.ability.name;
        entry.ability.name = lookup(original) || (section.title === 'Normal Attack' ? 'Normal Attack' : '');
        if (entry.ability.name) return [entry];
        return [];
      }
      if (section.title === 'Support Abilities') {
        const original = entry.title;
        entry.title = lookup(original);
        if (!entry.title) {
          return [];
        }
      }
      return [entry];
    });
  }
  if (!sterne) {
    const jobList = units[apiId(slug)].jobs;
    const subjobs = jobList.map(job=>[customJobLabel(job.name),[]]);
    const attacks = [], buffs = [];
    const commandSections = ['Sub Abilities','Attack-Type Abilities','Buffs & Other Abilities'];
    for (const section of model.sections.filter(section=>commandSections.includes(section.title))) {
      for (const entry of section.entries || []) {
        const id = entry.raw.abilityId;
        const skill = entry.raw.parameters;
        const job = skillJob(id);
        if (skill.slot === 6) {
          entry.title = 'Limit Break';
          attacks.push(entry);
        } else if (skill.slot === 2 && subjobs[job-1]) {
          subjobs[job-1][1].push(entry);
        } else if (job === 1 && skill.slot === 1) {
          (dossierOffensiveAction(skill) ? attacks : buffs).push(entry);
        }
      }
    }
    if (slug === 'un-lw-p-mont-10') {
      const id = 'SK_LW_MONT_10_M_3';
      const base = skills[id].data;
      const text = customKitSource[slug][id];
      subjobs[0][1].push({ability:{name:text.name,details:[['TP Cost',base.cost_mp],['Uses',base.count]]},
        rows:[['Effects',text.description],['Resolved upgrade',customKitSource[slug][units[apiId(slug)].resolvedAbilityIds[id]].name]]});
    }
    model.sections = model.sections.filter(section=>!commandSections.includes(section.title) && section.title !== 'Normal Attack');
    model.sections.push({title:'Non-Attack Abilities',entries:buffs},
      {title:'Attack Abilities',entries:attacks.sort((a,b)=>Number(isLimitEntry(a))-Number(isLimitEntry(b)))},
      {title:'Subjob Abilities',jobGroups:subjobs.filter(([,entries])=>entries.length)});
  }
  if (!sterne) {
    const supports = model.sections.find(section=>section.title === 'Support Abilities');
    if (supports?.entries?.length) {
      const groups = new Map();
      const jobIndex = entry=>skillJob(entry.raw?.abilityId) || 4;
      for (const entry of supports.entries.sort((a,b)=>jobIndex(a)-jobIndex(b))) {
        const id = entry.raw?.abilityId;
        const source = customKitSource[slug]?.[id];
        const job = rawUnit?.jobs[(skillJob(id) || 0)-1];
        const heading = customJobLabel(job?.name) || (source?.job === 1 ? 'Main Job' : 'Support Abilities');
        if (!groups.has(heading)) groups.set(heading,[]);
        const upgraded = slug==='un-prs5-p-qunt'&&id===queenPlaytestSupportBase?rawUnit?.resolvedAbilityIds?.[id]:null;
        const label = upgraded&&skills[upgraded]?.name || entry.title;
        const text = archiveSupportSummary(upgraded||id,skills,effects) || source?.supportText || source?.description || entry.rows.find(([field])=>field==='Effects')?.[1];
        groups.get(heading).push([label,text && text !== '\u2014' ? text : (source?.effects || []).map(([,value])=>value).join(' / ') || '\u2014']);
      }
      supports.entries = [...groups].map(([title,rows])=>({title,rows}));
    }
  }
  for (const section of model.overview) {
    for (const row of section.rows || []) {
      for (let i = 1; i < row.length; i += 2) {
        const original = row[i];
        row[i] = customKitSource[slug]?.[original]?.description || lookup(original);
        if (row[i] !== original && !row[i]) {
          row[i] = '—';
        }
      }
    }
  }
  const enhancements = model.overview.find(section=>/^master ability & enhancements$/i.test(section.title));
  if (enhancements) {
    enhancements.title = 'MASTER ABILITY & ENHANCEMENTS';
    const mastery=dossierMasteryRanks(rawUnit,skills,effects,masteryLinks,lookup);
    const others=enhancements.rows.filter(([label])=>!/^Transcendence\b|^Master Ability\b/i.test(label));
    if(mastery) {
      enhancements.mastery=mastery;
      enhancements.masteryNotes=enhancements.rows.filter(([label])=>/^Master Ability\b/i.test(label));
    }
    enhancements.rows=others;
    enhancements.rows.push(...dreamReport(units[apiId(slug)],skills,effects,lookup,masteryLinks));
    if(pilot)enhancements.rows=enhancements.rows.filter(([label])=>label!=='Reincarnation passive');
  }
  if (sterne) {
    const advanced = model.sections.find(section=>section.title === 'Advanced Statistics');
    const modifiers = advanced.entries.find(entry=>entry.title === 'Resistances & Modifiers');
    const moved = modifiers.rows.filter(([label])=>['Unit Attack Res','Area Attack Res'].includes(label));
    modifiers.rows = modifiers.rows.filter(row=>!moved.includes(row));
    modifiers.rows = modifiers.rows.filter(([label])=>label!=='All Debuff Res'&&!/Proximity-based Resistance/i.test(label));
    for (const section of [...model.sections,...model.overview]) delete section.note;
    const sections = [];
    const nonAttack = {title:'Non-Attack Abilities', entries:[]};
    for (const section of model.sections) {
      if (section.title === 'Normal Attack') continue;
      if (section.ability && ['Party Buff','Ally Buff','Personal Buff'].includes(section.title)) {
        if (!nonAttack.entries.length) sections.push(nonAttack);
        section.rows = sterneDisplay.buffRows[section.ability.name] || section.rows;
        section.ability.castLabel = true;
        nonAttack.entries.push(section);
      } else {
        if (section.title === 'Attack-Type Abilities') section.title = 'Attack Abilities';
        if (section.title === 'Sub Abilities') {
          section.title = 'Subjob Abilities';
          section.jobGroups = ["Lion's Blade",'Magi Striker','Conjoiner'].map(job=>[job,section.entries.filter(entry=>(entry.raw ? entry.title : "Lion's Blade") === job)]);
        }
        sections.push(section);
      }
    }
    model.sections = sections;
  }
  const [details,...kit] = model.sections;
  if(equipmentReport){
    const existing=kit.findIndex(section=>section.title==='Equipment');
    const section={title:'Equipment',lead:equipmentReport,rows:[]};
    if(existing>=0)kit.splice(existing,1,section);else kit.push(section);
  }
  details.rows = details.rows.filter(([label])=>label !== 'Cost');
  const supports=kit.find(section=>section.title==='Support Abilities');
  if(supports?.entries?.length) {
    supports.jobGroups=supports.entries.map(group=>[group.title,group.rows.map(([name,text])=>({ability:{name},rows:[['Effects',text]]})),
      rawUnit?.jobs.findIndex(job=>customJobLabel(job.name)===customJobLabel(group.title))+1]);
    delete supports.entries;
  }
  const subjobs=kit.find(section=>section.title==='Subjob Abilities');
  if(subjobs?.jobGroups) {
    for(const [sourceLabel,entries] of subjobs.jobGroups) for(const entry of entries) {
      if(!entry.ability) continue;
      const id=entry.raw?.abilityId || ({
        'Shadow Art: Suzuran':'SK_LW_STRN_10_M_3','Shadow Art: Higanbana':'SK_LW_STRN_10_S_3'
      })[sterne?entry.ability.name:''];
      const boardLabels=(boardJobs[rawUnit?.id]?.[id]||[]).map(n=>customJobLabel(rawUnit.jobs[n-1]?.name)).filter(Boolean);
      const jobLabel=boardLabels.length?[...new Set(boardLabels)].join(' / '):sourceLabel;
      const offensive=dossierOffensiveAction(skills[id]?.data||entry.raw?.parameters);
      const title=offensive?'Attack Abilities':'Non-Attack Abilities';
      let target=kit.find(section=>section.title===title);
      if(!target) { target={title,entries:[]};kit.push(target); }
      if(jobLabel) entry.ability.subjobLabel=jobLabel;
      target.entries.push(entry);
    }
    kit.splice(kit.indexOf(subjobs),1);
  }
  attachSourceEffectReport(kit,rawUnit,skills,effects,masteryLinks,lookup);
  // Some handwritten legacy rows name a real support not present on this unit's
  // current board. Do not silently attach another unit's ability by title.
  if(rawUnit&&supports?.jobGroups) {
    supports.jobGroups=supports.jobGroups.map(([job,entries,index])=>[job,entries.filter(entry=>{
      const name=entry.ability?.name;
      return !name||!!entry.ability.gameEffects||!Object.values(skills).some(skill=>skill.name===name&&skill.data.slot===3);
    }),index]).filter(([,entries])=>entries.length);
  }
  const visibleKit = withActiveAbilities(kit.filter(section=>(section.title!=='Equipment'||Boolean(equipmentReport))&&!['Penetration by Ability','Data flags'].includes(section.title) && (!section.entries || section.entries.length)),skills,effects);
  const sections = prepareSearchAnchors(visibleKit);
  const advanced = sections.find(section=>section.title === 'Advanced Statistics');
  if(advanced&&otherPanel) {
    const existing=advanced.entries.findIndex(entry=>entry.title==='Other');
    if(existing>=0)advanced.entries.splice(existing,1,otherModifierEntry(otherPanel));
    else advanced.entries.push(otherModifierEntry(otherPanel));
  }
  if(advanced&&offensePanel)advanced.entries.push(offenseModifierEntry(offensePanel));
  const rawStats = rawUnit && extractUnitStats(rawUnit);
  if (advanced && rawStats?.tier) {
    const ailments = advanced.entries.find(entry=>entry.title==='Status Ailment Res');
    const rawAilments = rawStats.groups.find(group=>group.label==='Status Ailment Resistance').stats;
    // Source codes, not the previous report's positional labels, define ailment resistance.
    const percent = value => value==null ? '—' : '('+(value>0?'+':'')+value+'%)';
    if (ailments) ailments.rows=rawAilments.map(row=>[row.name,percent(row.value)]);
    const extra = rawStats.groups.at(-1).stats.filter(row=>row.value!=null);
    if (extra.length) advanced.entries.push({title:'Other Combat Stats',rows:extra.map(row=>[row.name,String(row.value)])});
  }
  const attackJob=details.rows.find(([label])=>label==='Main Job')?.[1];
  const render = section=>profileSection({...section,pilot,jobRefs:rawUnit?.jobs||[]},false,isLimitEntry,true);
  const unitExtras = visibleKit.filter(section=>section !== advanced && !reportViewNames.has(section.title)).map(render).join('');
  return {
    unitInfo:render({...details,heading:'Unit Info',rows:[...details.rows,...declarations],unitInfoCost,mainJobArt:inlineMainJobArt(rawUnit?.jobs?.[0]),sourceDetails:dossierUnitDateMarkup(apiId(slug))}),
    overview:`<div class="unit-overview">${model.overview.map(section=>profileSection({...section,pilot,statsLink:section.title === 'BASE STATS' && Boolean(advanced)},true,undefined,true)).join('')}</div>`,
    advanced:advanced ? render({...advanced,lead:loadoutPanel+clientBaseStats(model.overview.find(section=>section.title==='BASE STATS')?.rows||[],true),sourceDetails:rawStats ? unitStatsTable(rawStats) : ''}) : '',
    unitExtras,
    views:[...reportViewNames.keys()].flatMap(title=>{
      const section = sections.find(item=>item.title === title);
      return section ? [{title,id:reportAnchor(title),content:profileSection({...section,pilot,quietHeading:true,attackJob,jobRefs:rawUnit?.jobs||[]},false,isLimitEntry,true,captureAbility)}] : [];
    })
  };

}
async function pageView(page,url,showPrivateNotes = false,rosterNav='') {
  const home = homeFor(page);
  const reportRoute=url.searchParams.get('fromRosterLayout')==='horizontal'?horizontalRosterPath+'/report':'';
  const custom = Boolean(groupFor(page)) || isTestVariant(page);
  const rosterBack=e(rosterReturn(home,url,showPrivateNotes));
  const unitBuilderPath='/party-formation?unit='+encodeURIComponent(page.slug);
  const unitInfoCost=tokensFor(page).find(token=>/^Cost \d+$/.test(token))||'';
  const profile = Object.hasOwn(unitProfiles,page.slug) ? unitProfiles[page.slug] : (await tableData("unit-pages"))[page.slug];
  const rawUnit=page.kind==='unit'||profile?(await tableData('units'))[apiId(page.slug)]:null;
  let fallbackDeclarations='';
  if(!profile&&(page.kind==='unit'||catalog.has(page.slug))){
    const [skills,effects]=rawUnit?await Promise.all([tableData('abilities'),tableData('effects')]):[{},{}];
    fallbackDeclarations=profileSection({title:'Unit Details',heading:'Unit Info',rows:unitDeclarationRows(rawUnit,skills,effects,apiId(page.slug))},false,undefined,true);
  }
  const loadout=rawUnit?await statLoadoutData(rawUnit,url.searchParams,{autoEquip:isCustomRosterUnit(page) || custom}):null;
  const loadoutPanel=loadout?statLoadoutPanel(page,loadout):'';
  const personalCard=loadout?signatureWeaponPanel(page.title,loadout):'';
  const equipmentReport=rawUnit?await renderDossierEquipment(rawUnit):'';
  const playerBody=(page.body??'').replace(/^Unit ID:[^\r\n]*[\r\n]*/gm,'').trim();
  const kit = playerBody ? `<section class="article"><h2>Kit &amp; stats</h2><div class="prose">${e(custom ? cleanReportText(playerBody) : playerBody)}</div></section>` : '';
  const supportingKit = playerBody ? `<details class="article"><summary>Additional Workshop notes</summary><div class="prose">${e(custom ? cleanReportText(playerBody) : playerBody)}</div></details>` : '';
  const concise = page.slug === 'un-lw-p-strn-10';
  const noteText = showPrivateNotes ? page.details || '' : '';
  const notes = `<section class="article"><h2>Buffs &amp; balance changes</h2><div class="prose">${e(custom ? cleanReportText(noteText) : noteText)}</div></section>`;
  if (custom || profile) {
    const requestedEffectSkill=url.searchParams.get('effect-skill');
    const effectSkill=/^SK_[A-Z0-9_]{1,95}$/.test(requestedEffectSkill||'')?requestedEffectSkill:null;
    const effectReturnRaw=url.searchParams.get('effect-return');
    let effectReturn='/effects-guide';
    if(effectReturnRaw?.length<=1024&&effectReturnRaw.startsWith('/effects-guide?')){
      const target=new URL(effectReturnRaw,url.origin);
      if(target.origin===url.origin&&target.pathname==='/effects-guide')effectReturn=target.pathname+target.search+target.hash;
    }
    const sourceAnchors=[];
    const captureSource=effectSkill?(entry,markup)=>{
      const id=entry.ability.gameEffects?.abilityId||entry.raw?.abilityId;
      if(id!==effectSkill)return;
      const anchor=markup.match(/^<[^>]+ id="(ability-[a-z0-9-]+)"/)?.[1];
      if(anchor)sourceAnchors.push(anchor);
    }:undefined;
    const report = profile ? await profileSections(profile,custom,page.slug,loadoutPanel,personalCard,loadout?dossierOtherHtml(loadout.report.otherModifiers):'',loadout?dossierOffenseHtml(loadout.report.otherModifiers):'',captureSource,unitInfoCost,equipmentReport) : null;
    const sourceAnchor=sourceAnchors.length===1?sourceAnchors[0]:null;
    const effectSource=requestedEffectSkill!==null?'<p class="source-note"'+(sourceAnchor?' data-effect-source-anchor="'+e(sourceAnchor)+'"':'')+'><a class="wiki-link" href="'+e(effectReturn)+'">Back to Effects Guide results</a>'+
      (sourceAnchor?' · <a class="wiki-link" href="#'+e(sourceAnchor)+'">Jump to source ability</a>':' · Exact source ability is not available on this dossier.')+'</p>':'';
    const info = (isTestVariant(page) ? '<p class="source-note">Playtest variant</p>' : '')
      + (Object.hasOwn(workshopBasicPlaytestStats,apiId(page.slug))?'<p class="source-note">Workshop playtest stats. Live game stats are unchanged.</p>':'')
      + (!concise && profile?.localizationNote ? `<p class="source-note">${e(profile.localizationNote)}</p>` : '');
    const supplemental = (noteText ? notes : '') + (showPrivateNotes && page.body !== catalog.get(page.slug)?.body ? supportingKit : '');
    const views = report ? '<div class="client-commandbar">' + reportTabs(report.views) + '</div>'
      + report.views.map(view=>`<div class="client-view" data-report-view="${view.id}">${view.content}</div>`).join('')
      : kit + supplemental;
    return layout(page.title,`<div class="canvas unit-canvas${profile ? ' unit-dossier' : ''} sterne-profile status-draft wotv-report client-frame${custom&&report?' custom-unit-dossier':''}${Boolean(profile)?' dossier-style':''}">
      <div class="client-titlebar"><a class="button client-enamel" href="${rosterBack}">${home === '/custom-units'?'Custom Units Browser':'Unit Browser'}</a>${unitIdentity(page,rawUnit,rosterNav)}${custom?(report?.views.length?'<a class="button client-enamel custom-report-jump" href="#unit-abilities">'+(Boolean(profile)?'Abilities':'Abilities &amp; Gear')+'</a>':''):`<a class="button client-enamel" href="${unitBuilderPath}">Open in Unit Builder</a>`}</div>
      <div class="client-columns">
        <div class="client-summary" role="region" aria-label="Unit status">
          <section class="hero profile-hero${report?.unitInfo?' profile-hero-with-info':''}"><div class="hero-inner">${report?.unitInfo||`<div class="profile-identity-strip"><span class="category art-labels">${(groupFor(page)?'<span>'+e(groupFor(page))+'</span>':'')+badges(page,false,false)}</span></div>${fallbackDeclarations}${dossierUnitDateMarkup(apiId(page.slug))}`}</div>${dossierArt(page)}</section>
          ${report?.overview || ''}
          ${report ? '<div class="client-view">' + supplemental + report.unitExtras + '</div>' : ''}
        </div>
        <div class="client-inspector" role="region" aria-label="${Boolean(profile)?'Unit abilities':'Unit equipment and abilities'}"${custom&&report?' id="unit-abilities"':''}>
          ${info}
          ${effectSource}
          ${dec12PatchReport(rawUnit)}
          ${views}
        </div>
      </div>
      ${report?.advanced ? '<dialog class="client-stats-dialog" id="unit-stats-dialog" aria-labelledby="client-stats-title" closedby="any"><div class="client-modal-title"><h2 id="client-stats-title">Stats Details</h2><form method="dialog"><button class="button client-enamel" aria-label="Close Stats Details" autofocus>Close</button></form></div><div class="client-modal-body">'+report.advanced+'</div></dialog>' : ''}
    </div>`,reportRoute||home,200,true);
  }
  return layout(page.title,`<div class="canvas unit-canvas${profile ? ' unit-dossier' : ''}${custom ? ' sterne-profile status-draft wotv-report' : ''}"><div class="pagebar"><a href="${rosterBack}">${home === '/custom-units' ? 'Custom Units Browser' : 'Unit Browser'}</a><div class="workshop-actions">${custom ? '' : `<a class="button" href="${unitBuilderPath}">Open in Unit Builder</a>`}</div></div>
    <section class="hero profile-hero"><div class="hero-inner"><span class="category art-labels">${Boolean(profile)?e(tokensFor(page).find(token=>/^Cost \d+$/.test(token))||''):(groupFor(page)?'<span>'+e(groupFor(page))+'</span>':'')+badges(page,false,false)}</span>${unitIdentity(page,rawUnit,rosterNav)}${concise ? '' : profile ? `<p>${e(profile.title.match(/\(([^()]*)\)$/)?.[1])}</p>` : displaySummary(page) ? `<p>${e(displaySummary(page))}</p>` : ''}${fallbackDeclarations}${dossierUnitDateMarkup(apiId(page.slug))}</div>${dossierArt(page)}</section>
    ${!profile && catalog.has(page.slug) ? '<p class="source-note">Source: server data export · December 2, 2026</p>' : ''}
    ${custom && noteText ? notes : ''}
    ${testVariants.has(page.slug) ? '<p class="source-note">Playtest variant</p>' : ''}
    ${!concise && profile?.localizationNote ? `<p class="source-note">${e(profile.localizationNote)}</p>` : ''}
    ${catalog.has(page.slug) ? "" : kit}
    ${noteText && !custom ? notes : ''}
  </div>`,reportRoute||home);
}
function editor(page, error = '') {
  const editing = Boolean(page.slug);
  const title = editing ? 'Edit unit' : 'New unit';
  const back = editing ? pathFor(page) : '/custom-units';
  return layout(title,`<div class="canvas narrow"><div class="pagebar"><a href="${back}">Cancel</a></div><h1>${title}</h1><p class="muted">Record the unit’s kit, stats, and balance changes.</p>
    ${error ? `<p role="alert" class="error">${e(error)}</p>` : ''}
    <form class="editor" method="post" action="${editing ? pathFor(page)+'/edit' : '/new'}">
      <label>Unit name<input required maxlength="100" name="title" value="${e(page.title)}"></label>
      <label>Element, role, or rarity<input maxlength="120" name="category" placeholder="e.g. Fire · Tank · UR" value="${e(page.category)}"></label>
      <label>Short summary<textarea rows="2" maxlength="350" name="summary">${e(page.summary)}</textarea></label>
      <label>Kit & stats<textarea rows="7" maxlength="20000" name="body">${e(page.body)}</textarea></label>
      <label>Buffs & balance changes<textarea rows="6" maxlength="20000" name="details">${e(page.details)}</textarea></label>
      <div><button class="primary">${editing ? 'Save changes' : 'Create page'}</button></div>
    </form>${editing ? `<details class="delete"><summary>Delete page</summary><p>This permanently deletes the page.</p><form method="post" action="${pathFor(page)}/delete"><button class="danger">Delete permanently</button></form></details>` : ''}</div>`,'/units',error ? 400 : 200);
}
// Bound the form before parser work. Most batch imports are far smaller;
// large batches can be split without altering any saved source entries.
const workshopEditorBodyLimit=480000,workshopBuffBatchBodyLimit=4194304;
async function workshopAdminForm(request,maxBytes){
  try{return await (await boundedWorkshopRequest(request,maxBytes)).formData();}
  catch(error){
    const tooLarge=error?.status===413;
    return new Response(tooLarge?'This form is too large. Use a smaller import.':'Unable to read this form.',
      {status:tooLarge?413:400,headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
  }
}
async function importBuffs(request, db) {
  const form=await workshopAdminForm(request,workshopBuffBatchBodyLimit);
  if(form instanceof Response)return form;
  let groups;
  try { groups = JSON.parse(form.get('groups')); } catch { groups = null; }
  if (!Array.isArray(groups) || !groups.length || groups.length > 200 ||
      groups.some(group => !group || typeof group.title !== 'string' || !group.title.trim() ||
        group.title.length > 100 || typeof group.details !== 'string' || group.details.length > 20000)) {
    return new Response('Unable to import these unit buffs.', {status:400});
  }
  const statements = groups.map(({title,details}) => {
    const original = roster.find(page => comparable(page.title) === comparable(title.trim()));
    const slug = original?.slug || 'unit-' + crypto.randomUUID();
    return db.prepare(
      "INSERT OR IGNORE INTO pages (slug, kind, title, category, summary, body, details) SELECT ?, 'unit', ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM pages WHERE kind = 'unit' AND lower(title) = lower(?)) AND NOT EXISTS (SELECT 1 FROM hidden_catalog_units WHERE slug = ?)"
    ).bind(slug, title.trim(), original?.category || '', original?.summary || '', original?.body || '', details, title.trim(), slug);
  });
  const results = await db.batch(statements);
  return Response.json({imported:results.reduce((sum,result) => sum + result.meta.changes,0)});
}
async function handle(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  if ((request.method==='GET'||request.method==='HEAD')&&path==='/workshop-crystal.v1.svg') {
    return new Response(request.method==='HEAD'?null:workshopCrystalIcon,{headers:{
      'content-type':'image/svg+xml','cache-control':'public, max-age=86400',
      'content-security-policy':"default-src 'none'; sandbox",'x-content-type-options':'nosniff'}});
  }
  const owner = isWorkshopOwner(request,env);
  const wbReportToken=/^\/wbel\/organizer\/([0-9a-f]{48})$/.exec(path)?.[1];
  const wbOverviewToken=path==='/wbel'?url.searchParams.get('organizer'):null;
  if(request.method==='GET'&&await validWbelOrganizerShare(wbReportToken??wbOverviewToken)){
    if(wbReportToken)return wbelUnlistedResponse(await wbelOrganizer(url,env.DB,{unlisted:true}));
    return wbelUnlistedResponse(wbelHub(wbOverviewToken));
  }
  // League prep is withheld at the server, including old links and machine-readable views.
  if (/^\/wbel(?:\/|$)/i.test(path) && !owner) {
    const landing=/^\/wbel\/?$/i.test(path);
    return new Response(landing?'Page not found':'Not available',{status:landing?404:403,
      headers:{'cache-control':'no-store','x-robots-tag':'noindex, nofollow','x-content-type-options':'nosniff'}});
  }
  if (/^\/wbel[^/]*\.js$/i.test(path) && !owner)
    return new Response('Not available', {status:403,headers:{'cache-control':'no-store'}});
  if(path===workshopSuggestionPath||path===workshopSuggestionInbox)return handleWorkshopSuggestions(request,url,env,owner);
  if (path === '/mcp') return handleMcp(request,env);
  if (path === '/api/v1' || path.startsWith('/api/v1/')) return path === '/api/v1' && request.method === 'GET' ? json(apiManifest()) : readApi(request,env.DB);
  // Frame the exact gallery artwork instead of repainting or duplicating its pixels.
  const portraitCut = request.method === 'GET' && path.match(/^\/art\/unit-roster-un-hk-p-(horn|lace|kngt)-art-cut(?:-2)?\.svg$/);
  if (portraitCut) {
    const key = portraitCut[1], frame = hollowKnightPortraitFrames[key];
    const full = await artPayload(unitFullArt['un-hk-p-'+key].asset);
    if (!full) return new Response('Portrait art unavailable', {status: 404});
    const {width,height,viewBox,clip,omit}=frame;
    const mask=omit?`<mask id="details"><rect width="${width}" height="${height}" fill="white"/>${omit.map(([x,y,w,h])=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="black"/>`).join('')}</mask>`:'';
    return new Response(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="${viewBox}"><defs><clipPath id="bust"><path clip-rule="evenodd" d="${clip}"/></clipPath>${mask}</defs><image width="${width}" height="${height}" href="data:image/webp;base64,${full}" clip-path="url(#bust)"${omit?' mask="url(#details)"':''}/></svg>`, {headers:{
      'content-type':'image/svg+xml','cache-control':'public, max-age=3600','x-content-type-options':'nosniff',
      'content-security-policy':"default-src 'none'; img-src data:; sandbox"
    }});
  }
  if (request.method === 'GET' && (/^\/art\/[a-zA-Z0-9_-]+\.(?:webp|png)$/.test(path)||/^\/art\/unit-full-[a-z0-9-]+\.avif$/.test(path)||/^\/art\/defense-(?:unit|area|physical|magic)(?:-truststone)?\.svg$/.test(path)||/^\/art\/stat-[a-z-]+\.svg$/.test(path)||/^\/art\/workshop-wbel-(?:draft|verify)\.svg$/.test(path))) {
    const name=path.slice(5);
    const payload=await artPayload(name);
    if (payload) return new Response(Uint8Array.from(atob(payload), char => char.charCodeAt(0)), {
      headers:{'content-type':path.endsWith('.svg') ? 'image/svg+xml' : path.endsWith('.png') ? 'image/png' : path.endsWith('.avif') ? 'image/avif' : 'image/webp','cache-control':'public, max-age=3600','x-content-type-options':'nosniff'}
    });
  }
  // Version the route itself so HTML, runtime, styles and target data deploy together.
  const archivedAlias=/^\/map-turn-insights\.v[1-3]\.js$/.test(path)?'/map-turn-insights.v4.js':/^\/map-browser\.v[123]\.js$/.test(path)?'/map-browser.v4.js':/^\/formation-active-buffs\.v(?:[3-9]|1[01])\.js$/.test(path)?'/formation-active-buffs.v12.js':
    /^\/formation-matchup(?:\.v[2-9])?\.js$/.test(path)?'/formation-matchup.v10.js':
    /^\/map-terrain-projection\.v[12]\.js$/.test(path)?'/map-terrain-projection.v3.js':/^\/map-terrain-view\.v[1-4]\.js$/.test(path)?'/map-terrain-view.v5.js':
    /^\/map-browser-placement\.v[123456]\.js$/.test(path)?'/map-browser-placement.v7.js':
    /^\/map-turn-launch\.v(?:[1-9]|1[0-9]|2[0-9]|3[0-9]|4[0-9]|5[0-9]|6[0-9]|7[0-9]|8[0-9]|9[01])\.js$/.test(path)?'/map-turn-launch.v92.js':
    /^\/map-turn-ui\.v(?:[1-9]|1[0-9]|2[0-9]|3[0-9]|4[0-9]|5[0-9]|6[0-9]|7[0-9]|8[0-9])\.js$/.test(path)?'/map-turn-ui.v90.js':
    /^\/map-turn-engine\.v(?:[1-9]|1[0-9]|2[0-9]|3[01])\.js$/.test(path)?'/map-turn-engine.v32.js':
    /^\/map-turn-study\.v(?:[1-9]|1[0-4])\.js$/.test(path)?'/map-turn-study.v15.js':
    /^\/map-turn-threats\.v1\.js$/.test(path)?'/map-turn-threats.v2.js':
    /^\/map-turn-actions\.v(?:[1-9]|1[0-9]|2[0-9]|3[0-9]|4[0-9]|5[0-9]|6[0-9]|7[0-8])\.js$/.test(path)?'/map-turn-actions.v79.js':null;
  const assetPath=archivedAlias??({'/import-buffs.equip-type-v1.js':'/import-buffs.js','/archive.equip-type-v1.css':'/archive.css','/import-buffs.ux-foundation-v1.js':'/import-buffs.js','/import-buffs.inline-reference-v1.js':'/import-buffs.js','/archive.inline-reference-v1.css':'/archive.css','/archive.vc-compact-v1.css':'/archive.css','/archive.picker-compat-v2.css':'/archive.css','/import-buffs.picker-compat-v2.js':'/import-buffs.js','/damage-calc.map-parity-v4.js':'/damage-calc.js','/import-buffs.wbel-v1.js':'/import-buffs.js','/archive.rework-slu-v2.css':'/archive.css','/archive.rework-slu-v1.css':'/archive.css','/archive.home-compact-v1.css':'/archive.css','/archive.stacked-sidebar-v1.css':'/archive.css','/archive.aligned-controls-v1.css':'/archive.css','/archive.mailbox-v1.css':'/archive.css','/workshop-navigation.mailbox-v1.js':'/workshop-navigation.js','/archive.suggestions-v1.css':'/archive.css','/archive.sidebar-v2.css':'/archive.css','/workshop-navigation.sidebar-v2.js':'/workshop-navigation.js','/archive.target-forecast-v1.css':'/archive.css','/damage-calc.game-forecast-v1.js':'/damage-calc.js','/archive.party-buffs-v1.css':'/archive.css','/import-buffs.recent-formation-v1.js':'/import-buffs.js','/archive.eye-travel-v1.css':'/archive.css','/damage-calc.forecast-layout-v1.js':'/damage-calc.js','/archive.damage-forecast-layout-v1.css':'/archive.css','/damage-calc.recent-formation-v2.js':'/damage-calc.js','/import-buffs.party-buffs-v1.js':'/import-buffs.js','/archive.battle-study-v1.css':'/archive.css','/damage-calc.breakpoint-v1.js':'/damage-calc.js','/archive.battle-confirm-v1.css':'/archive.css','/archive.unit-keywords-v1.css':'/archive.css','/import-buffs.unit-keywords-v1.js':'/import-buffs.js','/archive.job-replay-v1.css':'/archive.css','/import-buffs.job-search-v1.js':'/import-buffs.js','/archive.sim-accuracy-v1.css':'/archive.css','/archive.live-filtering-v1.css':'/archive.css','/import-buffs.live-filtering-v1.js':'/import-buffs.js','/damage-calc.healing-v1.js':'/damage-calc.js','/archive.battlefield-hud-v2.css':'/archive.css','/archive.battlefield-camera-v1.css':'/archive.css','/archive.esper-orb-v1.css':'/archive.css','/archive.map-scenarios-v1.css':'/archive.css','/archive.inside-battlefield-v1.css':'/archive.css','/archive.camera-hud-v1.css':'/archive.css','/archive.warrior-pawns-v1.css':'/archive.css','/archive.simulator-terrain-v1.css':'/archive.css','/archive.battle-tools-v1.css':'/archive.css','/damage-calc.battle-tools-v1.js':'/damage-calc.js','/damage-targets.crit-v1.json':'/damage-targets.json','/turn-calculator.v2.js':'/turn-calculator.js','/turn-calculator.v3.js':'/turn-calculator.js','/battle-calculators.v2.js':'/battle-calculators.js','/damage-calc.buffs-active-v1.js':'/damage-calc.js','/archive.terrain-first-v1.css':'/archive.css','/archive.rotating-terrain-v1.css':'/archive.css','/archive.map-setup-dock-v1.css':'/archive.css','/archive.map-readability-v1.css':'/archive.css','/archive.workshop-voice-v1.css':'/archive.css','/archive.workshop-polish-v1.css':'/archive.css','/archive.battlefield-setup-v1.css':'/archive.css','/archive.battle-hud-v1.css':'/archive.css','/archive.battle-controls-v1.css':'/archive.css','/archive.recent-builds-v1.css':'/archive.css','/damage-calc.recent-builds-v1.js':'/damage-calc.js','/archive.formation-buffs-v1.css':'/archive.css','/damage-calc.formation-buffs-v1.js':'/damage-calc.js','/archive.vc-art-v1.css':'/archive.css','/import-buffs.vc-title-v1.js':'/import-buffs.js','/import-buffs.vc-art-v1.js':'/import-buffs.js','/archive.buffs-active-v1.css':'/archive.css','/damage-calc.conditional-state-v3.js':'/damage-calc.js','/damage-calc.conditional-state-v2.js':'/damage-calc.js','/archive.vc-picker-v3.css':'/archive.css','/import-buffs.unit-facets-v1.js':'/import-buffs.js','/import-buffs.vc-picker-v3.js':'/import-buffs.js','/archive.mobile-palette-v2.css':'/archive.css','/damage-calc.conditional-state-v1.js':'/damage-calc.js','/damage-calc.forecast-assumptions-v1.js':'/damage-calc.js','/archive.vc-mechanics-v1.css':'/archive.css','/import-buffs.vc-mechanics-v1.js':'/import-buffs.js','/import-buffs.search-dismiss-v1.js':'/import-buffs.js','/archive.archive-ability-effects-v2.css':'/archive.css','/import-buffs.ur-truststone-picker-v1.js':'/import-buffs.js','/import-buffs.dossier-passives-v1.js':'/import-buffs.js','/archive.archive-ability-effects-v1.css':'/archive.css','/damage-calc.unified-battle-mode-v1.js':'/damage-calc.js','/import-buffs.unified-battle-mode-v1.js':'/import-buffs.js','/archive.attacker-kit-quick-v1.css':'/archive.css','/damage-calc.attacker-kit-quick-v1.js':'/damage-calc.js','/damage-calc.attacker-kit-switches-v1.js':'/damage-calc.js','/import-buffs.formation-passive-info-v3.js':'/import-buffs.js','/archive.formation-passive-info-v3.css':'/archive.css','/import-buffs.formation-passive-info-v2.js':'/import-buffs.js','/archive.formation-passive-info-v2.css':'/archive.css','/import-buffs.formation-passive-info-v1.js':'/import-buffs.js','/archive.formation-passive-info-v1.css':'/archive.css','/import-buffs.formation-vc-recipient-chips-v1.js':'/import-buffs.js','/archive.formation-vc-recipient-chips-v1.css':'/archive.css','/import-buffs.formation-gear-swap-v1.js':'/import-buffs.js','/damage-calc.hit-chance-inline-v1.js':'/damage-calc.js','/archive.hit-chance-inline-v1.css':'/archive.css','/import-buffs.formation-save-header-v1.js':'/import-buffs.js','/archive.formation-save-header-v1.css':'/archive.css','/import-buffs.vc-resistances-v1.js':'/import-buffs.js','/import-buffs.equipped-editor-shortcuts-v1.js':'/import-buffs.js','/archive.equipped-editor-shortcuts-v1.css':'/archive.css','/import-buffs.picker-parity-v1.js':'/import-buffs.js','/archive.picker-parity-v1.css':'/archive.css','/archive.formation-card-coverage-v1.css':'/archive.css','/archive.formation-active-sort-v1.css':'/archive.css','/archive.formation-active-projection-v1.css':'/archive.css','/archive.formation-vc-filters-v1.css':'/archive.css','/archive.vision-featured-v1.css':'/archive.css','/archive.vision-discovery-v1.css':'/archive.css','/archive.catalog-pin-hover-v1.css':'/archive.css','/archive.catalog-pin-v1.css':'/archive.css','/archive.vision-action-targeting-v1.css':'/archive.css','/archive.vision-element-filters-v1.css':'/archive.css','/import-buffs.vc-featured-v1.js':'/import-buffs.js','/import-buffs.vc-discovery-v1.js':'/import-buffs.js','/import-buffs.vc-coverage-v1.js':'/import-buffs.js','/import-buffs.formation-active-projection-v1.js':'/import-buffs.js','/import-buffs.vc-filters-v1.js':'/import-buffs.js','/archive.dossier-buff-targeting-v1.css':'/archive.css','/import-buffs.dossier-buff-targeting-v1.js':'/import-buffs.js','/archive.formation-vc-restrictions-v1.css':'/archive.css','/import-buffs.formation-vc-restrictions-v1.js':'/import-buffs.js','/archive.roster-view-switch-v1.css':'/archive.css','/archive.formation-own-buffs-v1.css':'/archive.css','/archive.formation-active-buffs-v1.css':'/archive.css','/archive.formation-sidebar-v1.css':'/archive.css','/workshop-navigation.formation-sidebar-v1.js':'/workshop-navigation.js','/archive.formation-esper-cost-v1.css':'/archive.css','/import-buffs.formation-esper-cost-v1.js':'/import-buffs.js','/archive.formation-name-builds-v1.css':'/archive.css','/import-buffs.roster-mode-v1.js':'/import-buffs.js','/archive.roster-mode-v1.css':'/archive.css','/import-buffs.picker-party-ability-v1.js':'/import-buffs.js','/archive.picker-party-ability-v1.css':'/archive.css','/import-buffs.equipped-pickers-v1.js':'/import-buffs.js','/archive.equipped-pickers-v1.css':'/archive.css','/import-buffs.equipped-gear-v1.js':'/import-buffs.js','/archive.equipped-gear-v1.css':'/archive.css','/import-buffs.truststone-pass-v1.js':'/import-buffs.js','/import-buffs.truststone-swap-v1.js':'/import-buffs.js','/damage-calc.win-conditions-v1.js':'/damage-calc.js','/damage-calc.map-parity-v2.js':'/damage-calc.js','/damage-calc.map-parity-v3.js':'/damage-calc.js','/damage-calc.map-neutral-v1.js':'/damage-calc.js','/archive.win-conditions-v1.css':'/archive.css','/formation-matchup.v1.js':'/formation-matchup.js','/import-buffs.horizontal-roster-v1.js':'/import-buffs.js','/archive.horizontal-roster-v1.css':'/archive.css','/horizontal-roster.v2.js':'/horizontal-roster.js','/horizontal-roster.v3.js':'/horizontal-roster.js','/archive.workshop-home-v3.css':'/archive.css','/archive.workshop-home-v2.css':'/archive.css','/archive.workshop-home-v1.css':'/archive.css','/damage-targets.accuracy-v1.json':'/damage-targets.json','/archive.kit-effects-v1.css':'/archive.css','/damage-calc.kit-effects-v1.js':'/damage-calc.js','/archive.damage-context-v1.css':'/archive.css','/damage-calc.target-context-v1.js':'/damage-calc.js','/archive.formation-bars-v2.css':'/archive.css','/archive.formation-nameplate-v2.css':'/archive.css','/archive.formation-bars-v1.css':'/archive.css','/archive.formation-rating-v2.css':'/archive.css','/archive.damage-picker-facets-v1.css':'/archive.css','/damage-calc.picker-facets-v1.js':'/damage-calc.js','/archive.formation-rating-v1.css':'/archive.css','/archive.formation-nameplate-v1.css':'/archive.css','/import-buffs.formation-nameplate-v1.js':'/import-buffs.js','/archive.roster-phone-v2.css':'/archive.css','/import-buffs.catalog-reset-v1.js':'/import-buffs.js','/import-buffs.roster-phone-v2.js':'/import-buffs.js','/archive.changelog-v1.css':'/archive.css','/archive.matchup-v1.css':'/archive.css','/import-buffs.unit-build-v1.js':'/import-buffs.js','/damage-calc.barrier-v1.js':'/damage-calc.js','/damage-calc.matchup-v2.js':'/damage-calc.js','/damage-calc.matchup-v1.js':'/damage-calc.js','/archive.phone-v1.css':'/archive.css','/catalog-comparison.pushpin-v1.js':'/catalog-comparison.js','/catalog-comparison.phone-v1.js':'/catalog-comparison.js','/workshop-navigation.phone-v2.js':'/workshop-navigation.js','/workshop-navigation.phone-v1.js':'/workshop-navigation.js','/damage-calc.phone-v1.js':'/damage-calc.js','/damage-calc.limit-picker-v1.js':'/damage-calc.js','/damage-archive.limit-picker-v1.css':'/archive.css',
    '/damage-calc.custom-target-v1.js':'/damage-calc.js','/damage-archive.custom-target-v1.css':'/archive.css',
    '/damage-calc.settings-popup-v1.js':'/damage-calc.js','/damage-archive.settings-popup-v1.css':'/archive.css',
    '/damage-calc.picker-layout-v1.js':'/damage-calc.js','/damage-archive.picker-layout-v1.css':'/archive.css',
    '/damage-calc.move-piercing-v1.js':'/damage-calc.js','/damage-archive.move-piercing-v1.css':'/archive.css',
    '/damage-calc.formation-link-v1.js':'/damage-calc.js','/damage-archive.formation-link-v1.css':'/archive.css',
    '/damage-calc.crush-pfm-v1.js':'/damage-calc.js','/damage-archive.crush-pfm-v1.css':'/archive.css',
    '/damage-calc.attack-effects-v1.js':'/damage-calc.js','/damage-archive.attack-effects-v1.css':'/archive.css',
    '/rework-sitewide-v1.css':'/archive.css','/archive.sitewide-v1.css':'/archive.css',
    '/rework-tracker-controls.sitewide-v1.js':'/rework-tracker-controls.js',
    '/damage-calc.preview-states-v1.js':'/damage-calc.js','/damage-archive.preview-states-v1.css':'/archive.css',
    '/damage-calc.mini-unit-browser-v1.js':'/damage-calc.js','/damage-archive.mini-unit-browser-v1.css':'/archive.css',
    '/damage-calc.battle-forecast-v1.js':'/damage-calc.js','/damage-archive.battle-forecast-v1.css':'/archive.css',
    '/damage-calc.loaded-attacker-v1.js':'/damage-calc.js','/damage-archive.loaded-attacker-v1.css':'/archive.css',
    '/damage-calc.defense-lanes-v1.js':'/damage-calc.js','/damage-archive.defense-lanes-v1.css':'/archive.css',
    '/damage-calc.truststone-icons-v1.js':'/damage-calc.js','/damage-calc.battle-defaults-v1.js':'/damage-calc.js','/damage-calc.context-toggles-v1.js':'/damage-calc.js','/damage-calc.defense-icons-v1.js':'/damage-calc.js','/damage-calc.centered-tiles-v1.js':'/damage-calc.js','/damage-archive.centered-tiles-v1.css':'/archive.css',
    '/damage-calc.tile-labels-v1.js':'/damage-calc.js','/damage-archive.tile-labels-v1.css':'/archive.css',
    '/archive.turn-calculators-v1.css':'/archive.css','/archive.turn-calculators-v2.css':'/archive.css','/archive.turn-calculators-v3.css':'/archive.css','/damage-targets.status-v1.json':'/damage-targets.json'})[path]??path;
  if(path==='/workbench-formation-component.v1.js'&&(url.origin!=='http://127.0.0.1:4200'||typeof wotvRecordWorkbenchPrototype!=='function'))return new Response('Not found',{status:404});
  if (request.method === 'GET' && Object.hasOwn(assets,assetPath)) {
    const mime = path.endsWith('.css') ? 'text/css' : path.endsWith('.js') ? 'text/javascript' : path.endsWith('.json') ? 'application/json' : 'text/html';
    const bytes=Uint8Array.from(atob(assets[assetPath]),c=>c.charCodeAt(0));
    const compressed=workshopAcceptsGzip(request);
    const headers={'content-type':mime+'; charset=utf-8','x-content-type-options':'nosniff',
      'cache-control':'public, max-age=3600','vary':'Accept-Encoding'};
    if(compressed)headers['content-encoding']='gzip';
    const stream=new Blob([bytes]).stream();
    return new Response(compressed?stream:stream.pipeThrough(new DecompressionStream('gzip')),
      {headers,encodeBody:'manual'});
  }
  const esperPath = path.match(/^\/espers(?:\/([a-zA-Z0-9_-]+))?$/);
  if (esperPath && request.method==='GET') return esperLibrary(url,esperPath[1]);
  const match = path.match(/^\/pages\/([a-z0-9-]+)(?:\/(edit|delete))?$/);
  const db = env.DB;
  if (path==='/unit-builder/import'&&request.method==='POST')return importPartyBuild(request,env.DB);
  if (request.method === 'POST') {
    if (!owner) return new Response('Owner access required', {status:403,headers:{'cache-control':'no-store'}});
    if (request.headers.get('origin') !== url.origin) return new Response('Invalid origin', {status:403});
    if (path === '/import-buffs') return importBuffs(request, db);
    if (path !== '/new' && (!match || !match[2])) return new Response('Page not found', {status:404});
    const existing = match && await getUnit(db, match[1]);
    if (match && !existing) return layout('Page not found','<div class="canvas"><h1>Page not found</h1></div>','',404);
    if (match?.[2] === 'delete') {
      const remove = db.prepare('DELETE FROM pages WHERE slug = ?').bind(existing.slug);
      if (catalog.has(existing.slug)) {
        await db.batch([db.prepare('INSERT OR IGNORE INTO hidden_catalog_units (slug) VALUES (?)').bind(existing.slug),remove]);
      } else await remove.run();
      return redirect(homeFor(existing));
    }
    const form=await workshopAdminForm(request,workshopEditorBodyLimit);
    if(form instanceof Response)return form;
    const kind = 'unit';
    const values = ['title','category','summary','body','details'].map(key => String(form.get(key) ?? '').trim());
    const [title,category,summary,body,details] = values;
    if (!title || values.some((value,i) => value.length > [100,120,350,20000,20000][i])) {
      return editor({slug:existing?.slug,kind,title,category,summary,body,details},'Enter a name and keep each field within its length limit.');
    }
    const prefix = title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').slice(0,68).replace(/^-+|-+$/g,'') || kind;
    const slug = existing?.slug || prefix + '-' + crypto.randomUUID().slice(0,12);
    await db.prepare(
      'INSERT INTO pages (title, category, summary, body, details, slug, kind) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(slug) DO UPDATE SET title=excluded.title, category=excluded.category, summary=excluded.summary, body=excluded.body, details=excluded.details, updated_at=CURRENT_TIMESTAMP'
    ).bind(...values,slug,kind).run();
    return redirect('/pages/'+slug);
  }
  if (request.method !== 'GET') return new Response('Method not allowed',{status:405});
  if((path==='/formation-buff-catalog.json'||path==='/formation-buff-catalog.v2.json'||path==='/formation-buff-catalog.v3.json'||path==='/formation-buff-catalog.v4.json'||path==='/formation-buff-catalog.v5.json'||path==='/formation-buff-catalog.v6.json'||path==='/formation-buff-catalog.v7.json'))return formationActiveBuffCatalogResponse();
  if(path==='/unit-builder'&&!url.search) return redirect('/party-formation');
  if(path==='/wbel'||path==='/wbel/') return wbelHub();
  if(path==='/wbel/event-desk') return wbelEventDesk();
  if(path==='/wbel/matches') return wbelMatchesPage();
  const localUnitRole=env?.WORKSHOP_LOCAL_REFERENCE==='1'&&owner;
  if(path==='/wbel/draft') return wbelDraftPage(localUnitRole);
  if(path==='/wbel/organizer') return wbelOrganizer(url,db);
  if(path==='/wbel/accuracy') return wbelAccuracyPage(url,db);
  if(url.origin==='http://127.0.0.1:4200'&&typeof wotvRecordWorkbenchPrototype==='function'&&path==='/_offline/wotv-record-workbench/builder')
    return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Opening private Formation</title></head><body><main id="private-formation-bootstrap" data-state="loading"><h1>Opening private Formation</h1><p role="status">Checking the saved Workbench draft against the Launcher snapshot.</p></main><script>('+privateFormationBoot.toString()+')()</script>',{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
  if(path==='/_offline/wotv-record-workbench'||path.startsWith('/_offline/wotv-record-workbench/'))return typeof wotvRecordWorkbenchPrototype==='function'?wotvRecordWorkbenchPrototype(url,request):new Response('Not found',{status:404});
  if (path==='/formation-beta'||path.startsWith('/_offline/formation-beta/')) return formationBetaLocalPage(url,db);
 if (path === '/unit-builder' || path === '/party-formation'||path==='/wbel/formation') return url.searchParams.has(partyCompactParam)?expandPartyShareLink(url):partyBuilder(url,db,false,'',localUnitRole);
  if (path === '/changelog') return workshopChangelog();
  if (path === '/search') return workshopJumpResults(url,db);
  if (path === '/matchup-lab' && url.searchParams.get('view')!=='single') return workshopFormationMatchup(url);
  if(path==='/calculator/public-build')return calculatorPublicBuild(url,db);
  if (path === '/damage-calculator' || path === '/matchup-lab') return workshopDamagePage(path === '/matchup-lab',url.searchParams.get('check'),localUnitRole);
  if(!standaloneTurnCalculatorPublic&&['/battle-calculators','/battle-calculators/','/ct-calculator','/agility-tracker','/battle-calculators/turn'].includes(path.replace(/\/$/,'')))return layout('Page not found','<div class="canvas"><h1>Page not found</h1><a href="/damage-calculator">Damage Calculator</a></div>','',404);
  if(['/ct-calculator','/agility-tracker','/battle-calculators/turn'].includes(path))return new Response(null,{status:302,headers:{location:'/battle-calculators'+url.search+'#agility','cache-control':'no-store'}});
  if(path==='/battle-calculators'||path.startsWith('/battle-calculators/')){
    const key=path.slice('/battle-calculators'.length).replace(/^\//,'');
    if(rawBattleChecks.includes(key)){
      const query=new URLSearchParams(url.search);
      query.set('check',key);
      return new Response(null,{status:302,headers:{location:'/damage-calculator?'+query+'#combat-check-'+key,'cache-control':'no-store'}});
    }
    const tool=workshopBattleCalculator(key);
    if(tool)return tool;
  }
  if (path === '/map-browser/replay') return workshopMapReplay();
  if (path === '/map-browser') return workshopFriendMapBrowser(url);
  if (path === '/balance-handoff') return trackerShortHandoff(url);
  if (path === '/rework-tracker') return workshopReworkTracker(url,db,owner);
  if (path === '/hollow-knight/power-budget') return hollowKnightBudgetReport(url);
  if (path === '/hollow-knight/implementation') return hollowKnightImplementation(url);
  if(path==='/penetration'){
    if(env?.WORKSHOP_LOCAL_REFERENCE!=='1'||!owner)return new Response('Page not found',{status:404});
    if(url.searchParams.get('view')==='wbel-roster'){
      const units=Object.fromEntries(Object.entries(wbelRoster).filter(([,row])=>row.eligible===true)
        .map(([id,row])=>[id,{tier:row.tier,cost:row.cost}]));
      return Response.json({units},{headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
    }
    return layout('Penetration & Defense',`<section class="canvas reference-catalog" data-personal-reference>
      <header class="pr-heading"><h1>Penetration &amp; Defense</h1>
      <p class="pr-subtitle">Archive-based projections. Compare the full reference roster or the eligible WBEL pool.</p></header>
      <nav id="sections" class="controls" aria-label="Reference report"><button type="button" data-section="offense">Offense</button><button type="button" data-section="defense">Defense</button></nav>
      <section class="tools" aria-label="Report controls"><div class="controls" id="filters" aria-label="Filters" role="group"></div><div class="controls" id="displays" role="group" aria-label="Display"></div></section>
      <p id="scope"></p><div class="pages"><button type="button" id="prev">Previous</button><span id="count" role="status"></span><button type="button" id="next">Next</button><button type="button" id="csv">Download current results (CSV)</button></div>
      <section id="results" aria-label="Report results"><p>Loading the local reference snapshot…</p></section>
      <nav class="pr-downloads" aria-label="Reference data downloads"><a href="/_offline/reference/method.txt">Method and scope</a><a download href="/_offline/reference/roster.csv">Full roster</a><a download href="/_offline/reference/offense.csv">All penetration results</a><a download href="/_offline/reference/defense.csv">All standing EHP scenarios</a></nav>
      <dialog id="source" aria-label="Source evidence"><form method="dialog"><button type="submit">Close</button></form><div id="source-content"></div></dialog>
      </section>`,'/penetration');
  }
  if (path === '/effects-guide/damage-tiers') return damageTierGuide();
  if (path === '/effects-guide') return url.searchParams.get('mechanic')==='area-pen'?renderAreaPenMechanic(url,db):effectsGuide(url);
  if (path === '/materia') return materiaReference(url);
  if (path === '/cosmetics') return cosmeticGallery(url);
  const proposalEquipment = path.match(/^\/equipment\/([a-z]+(?:-[a-z]+)+)$/);
  if(proposalEquipment) {
    const proposal=hollowKnightWeaponPage(proposalEquipment[1]);
    if(proposal)return proposal;
  }
  const library = path.match(/^\/(equipment|vision-cards)(?:\/([a-zA-Z0-9_]+))?$/);
  if (library) return itemLibrary(url,library[1],library[2],env.DB);
  if (path === '/new') return owner ? editor({}) : new Response('Owner access required',{status:403,headers:{'cache-control':'no-store'}});
  if (match?.[2] === 'edit' && !owner) return new Response('Owner access required',{status:403,headers:{'cache-control':'no-store'}});
  if (match && match[2] !== 'delete') {
    const page = await getUnit(db, match[1]);
    if (page) {
      if(match[2]==='edit')return editor(page);
      const isHollowKnight=Object.hasOwn(hollowKnightKits,page.slug);
      if(!isHollowKnight&&url.searchParams.has('statsView'))return statLoadoutEndpoint(page,url);
      const rosterNav=await unitRosterNavigation(page,url,db,owner,env?.WORKSHOP_LOCAL_REFERENCE==='1'&&owner);
      return isHollowKnight?hollowKnightDossier(page,url,owner,rosterNav):pageView(page,url,owner,rosterNav);
    }
  }
  if (path === '/') return workshopHome();
  if (path === horizontalRosterPath) {
    const params = new URLSearchParams(url.searchParams);
    const listing = params.get('tab') === 'custom' ? '/custom-units' : '/units';
    params.delete('tab');
    params.set('layout','horizontal');
    return new Response(null,{status:308,headers:{location:listing+'?'+params}});
  }
  if (path === '/units' || path === '/custom-units'||path==='/wbel/units') {
    const league=path==='/wbel/units';
    const horizontal=url.searchParams.get('layout')==='horizontal';
    const mode=horizontal?'horizontal':'vertical';
    const isCustom = path === '/custom-units';
    const listing=path;
    const tabQuery='?layout='+mode;
    const allowRoleFilter=env?.WORKSHOP_LOCAL_REFERENCE==='1'&&owner;
    const {q,facets,sort,sortState,jobGroupSort,kitChoice,kitQuery,kitLabels,matches,grouped,rosterState,section,tier,unitRows} =
      await rosterResults(db,url.searchParams,{isCustom,league,allowRoleFilter});
    const filtered = Boolean(q||kitChoice) || facets.some(facet => facet.value);
    const title = league?'WBEL Unit Browser':isCustom ? 'Custom Units Browser' : 'Unit Browser';
    const directFilters=[...(allowRoleFilter?['kit-role']:[]),'relation','effect','exact-job','equip-class','job-slot','rarity',...(league?['wbel-tier']:[]),'cost',...(isCustom?['group']:[])];
    const otherLayout=horizontal?'vertical':'horizontal';
    const switchParams=new URLSearchParams(rosterState);
    switchParams.set('layout',otherLayout);
    const scopeParams=new URLSearchParams([...rosterState].filter(([key])=>key!=='relation'));
    scopeParams.set('layout',mode);
    const scopePath=isCustom?'/units':'/custom-units', scopeLabel=isCustom?'Units':'Custom units';
    const rosterControls=`<div class="roster-view-controls">${league?wbelNavigation('/wbel/units'):`<nav class="horizontal-tabs" aria-label="Roster"><a class="roster-scope-switch" data-roster-scope-switch href="${scopePath}?${e(scopeParams)}">${scopeLabel}</a></nav>`}<nav class="horizontal-tabs roster-layout-options" aria-label="Roster layout"><a class="roster-layout-swap" href="${listing}?${e(switchParams)}" data-roster-layout="${otherLayout}"><span aria-hidden="true">${horizontal?'↕':'↔'}</span> ${horizontal?'Vertical view':'Horizontal view'}</a></nav></div>`;
    const layoutControl=`<input type="hidden" name="layout" value="${mode}" data-filter-retain>`;
    const reportParams=new URLSearchParams({fromRoster:rosterState.toString()});
    if(horizontal)reportParams.set('fromRosterLayout','horizontal');
    if(isCustom||league)reportParams.set('fromRosterTab',league?'wbel':'custom');
    const returnQuery=reportParams.size?'?'+e(reportParams.toString()):'';
    const relationFilter={path:listing,params:new URLSearchParams(rosterState)};
    relationFilter.params.set('layout',mode);
    const results = kitQuery?.error?'<div class="roster-no-match" role="status"><p>'+e(kitQuery.error)+'</p></div>':kitQuery&&!matches.length?'<div class="roster-no-match"><p>No unit kits match this query.</p></div>':grouped.length ? grouped.map(([group,units]) => {
      return units.length ? `<section class="roster-group"${jobGroupSort?' data-sort-group="job"':''}><h2>${jobGroupSort?jobGroupIcon(group):e(group)} <small class="roster-group-count" aria-label="${units.length} ${units.length===1?'unit':'units'}">${units.length}</small></h2>${cards(units,'',returnQuery,unitRows,league,kitLabels,relationFilter)}</section>` : '';
    }).join('') : filtered&&!matches.length ? '<div class="roster-no-match"><p>No units match yet. Try a shorter name or remove one filter at a time.</p><a class="button client-enamel" href="'+listing+tabQuery+'" data-result-filter-clear>Show all units</a></div>':cards(matches,'No units here yet.',returnQuery,unitRows,league,kitLabels,relationFilter);
    const labels=rosterJobGroupLabels();
    const byMainJob=new Map();
    const spreadParams=new URLSearchParams(rosterState);
    spreadParams.set('layout',mode);
    const spreadFacet=key=>{
      const {options,value,values:selectedValues}=facets.find(row=>row.key===key);
      return {path:listing,params:spreadParams,key,active:value,selectedValues,values:new Map(options.map(([id,label])=>[label,id]))};
    };
    const jobs=facets.find(row=>row.key==='jobGroup');
    for(const page of matches){
      const groups=jobs.match(page);
      // A clickable bar is the same predicate as the visible group filter.
      // A unit counts once per eligible group (including Slime).
      const memberships=labels.filter(label=>matchesJobGroup(groups,label));
      for(const label of memberships.length?memberships:['Job group unconfirmed'])
        byMainJob.set(label,(byMainJob.get(label)||0)+1);
    }
    const elementOf=row=>vcElements[rosterUnitFor(row,unitRows)?.elementIds?.[0]];
    const relationCounts=workshopCountBy(matches,rosterGroupFor);
    const relationOrder=[...relationCounts].sort(([a,x],[b,y])=>y-x||a.localeCompare(b)).map(([label])=>label);
    const visual=workshopCatalogBars('Element spread','Archive primary element',workshopCountBy(matches,elementOf),matches.length,[...Object.values(vcElements),'Unknown'],'','matching units',spreadFacet('element'))+
      workshopCatalogBars('Job group spread','Archive main job memberships overlap: Slime counts once per eligible group; bars can sum above the unique unit count',
        byMainJob,matches.length,[...labels,'Job group unconfirmed'],'','unique matching units',spreadFacet('jobGroup'))+
      workshopCatalogBars('Relation spread','Recorded relations and collaborations in the current results',
        relationCounts,matches.length,relationOrder,'','matching units',spreadFacet('relation'))+
      rosterTrackVisual(matches,unitRows)+
      (matches.length>0&&matches.length<section.length?workshopCatalogSpreadCompare({facet:{label:'Element',group:elementOf},current:matches,full:section,
        caption:league?tier==='banned'?'Baseline: all banned units in this WBEL browser.':tier==='review'?'Baseline: all units awaiting confirmation in this WBEL browser.':'Baseline: listed WBEL units excluding banned units.':
          isCustom?'Baseline: all units in the Custom Units Browser.':'Baseline: all units in the Unit Browser.',
        ordered:[...Object.values(vcElements),'Unknown']}):'');
    const summary = `${matches.length} ${matches.length === 1 ? 'unit' : 'units'}${filtered ? ' of ' + section.length : ''}`;
    const nativeComparison=path==='/units'?await unitNativeComparison(url,matches,unitRows,rosterState):'';
    if (url.searchParams.get('view') === 'results') {
      return Response.json({summary,total:matches.length,html:results,visual,...(path==='/units'?{nativeComparison}:{})},{headers:{'cache-control':'no-store','x-content-type-options':'nosniff',...(horizontal?{'x-robots-tag':'noindex, nofollow'}:{})}});
    }
    const resultsBody=`<div data-roster-results>${results}</div>`;
    const resultsPanel=horizontal?`<div class="roster-sideways"><div class="roster-sideways-board" tabindex="0" aria-label="Units. Scroll here with the mouse wheel, swipe sideways, or use the arrow keys." data-horizontal-board>${resultsBody}</div><button type="button" class="horizontal-edge horizontal-edge-prev" data-roster-page="-1" aria-label="Previous units" disabled>‹</button><button type="button" class="horizontal-edge horizontal-edge-next" data-roster-page="1" aria-label="Next units" disabled>›</button></div>`:resultsBody;
    const standardBrowser=path==='/units';
    const compactSearch=!league;
    const status=league?'<div class="roster-summary"><p data-roster-count role="status">'+e(summary)+'</p></div>':
      workshopResultsStatus('unit-results-heading',summary);
    const query=`<label class="roster-query">Find a unit<input type="search" name="q" maxlength="100" value="${e(q)}" placeholder="${kitChoice?.[0]==='ability'?'Exact ability name (e.g. Bio)':'Name, job, or relation'}"></label><input type="hidden" name="kit-match" value="${e(kitChoice?.[0]||'')}">`;
    const defaultSort=standardBrowser?standardRosterDefaultSort:rosterDefaultSort;
    // Keep old relation and job deep links valid without advertising those sorts.
    const sortOptions=rosterSorts.filter(([value])=>!standardBrowser||!standardRosterHiddenSorts.has(value)||sort===value);
    const sorting=`<label class="roster-sort">Sort<select name="sort" data-filter-default="${defaultSort}">${sortOptions.map(([value,label])=>{
      const pair=standardBrowser?rosterSortPairs[value]:null;
      const legacy=standardBrowser&&standardRosterHiddenSorts.has(value);
      return `<option value="${value}"${pair?` data-sort-pair="${pair[0]}" data-sort-chip="${pair[1]}"`:''}${legacy?' hidden':''}${sort===value?' selected':''}>${label}</option>`;
    }).join('')}</select></label>`;
    const quick=rosterQuickFilters(facets,q,listing,sortState,false,mode,kitChoice?.[0]);
    const kitFamilies=unitKitEffectFamilyChips(facets.find(facet=>facet.key==='kit-family'),standardBrowser);
    const common=quick+kitFamilies;
    const advanced=`<div class="roster-primary-filters" role="group" aria-label="Unit filters">${directFilters.filter(key=>!league||key!=='wbel-tier').map(key=>filterSelect(facets.find(facet=>facet.key===key))).join('')}</div>`;
    const actions=`<div class="workshop-filter-dock"><div class="filter-actions workshop-action-row"><button type="submit" data-filter-submit>Apply filters</button><a class="button" data-filter-clear href="${listing}${tabQuery}"${filtered || sortState ? '' : ' hidden'}>Reset filters</a></div></div>`;
    const searchFields=compactSearch?
      `<div class="unit-browser-search-row">${query}${standardBrowser?`<div data-native-compare-mount>${nativeComparison}</div>`:""}
        <p data-roster-count role="status">${e(summary)}</p><span data-unit-toolbar-memory></span><span class="workshop-results-progress" data-results-progress hidden>Updating results…</span></div>${standardBrowser?quick:""}<details class="unit-browser-facets" data-unit-facet-pane open><summary>${standardBrowser?"Filter units":"Filters &amp; sort"}</summary><div class="unit-browser-facet-content">${standardBrowser?kitFamilies:common}
      <div class="unit-browser-filter-footer"><details class="roster-advanced-search" data-roster-advanced-search><summary>More filters + sort</summary>
      <div class="roster-search-fields">${sorting}</div>${advanced}</details>
      <small>None selected = all</small></div></div></details>`:
      league?`<div class="wbel-browser-search">${query}</div><div class="wbel-browser-priority"><div class="wbel-browser-tier">${filterSelect(facets.find(facet=>facet.key==='wbel-tier'))}<small>Banned units are hidden by default. Select Banned to review them.</small></div>${unitKitEffectFamilyChips(facets.find(facet=>facet.key==='kit-family'))}</div>
      <details class="wbel-browser-detail" data-roster-advanced-search><summary>More filters + sort</summary><div class="wbel-browser-detail-content">${rosterQuickFilters(facets,q,listing,sortState,false,mode,kitChoice?.[0])}${advanced}${sorting}</div></details>`:
      `<div class="roster-search-fields">${query}${sorting}</div>${common}${advanced}`;
    const form = `<form class="roster-filters${compactSearch?' roster-search-first':''}${league?' wbel-browser-filters':''}" role="search" action="${listing}" data-live-filters data-unit-filters>${layoutControl}${searchFields}${actions}</form>`;
    return layout(title,`<div class="canvas roster-canvas wotv-roster client-frame roster-browser${league?' wbel-page':''}"><div class="client-titlebar"><h1>${title}</h1>${league?'':workshopPageLead('units')}</div>${rosterControls}<section class="listing${compactSearch?' unit-results-workspace':''}">${form}${compactSearch?'<div class="unit-results-pane">':''}${compactSearch?'<h2 id="unit-results-heading" class="unit-browser-results-title" tabindex="-1">Results</h2>':''}${compactSearch?'':status}<details class="roster-insights"><summary>Roster breakdown</summary><p class="roster-insights-note">Updates with your filters. Counts cover all matching units, not just the cards shown.</p><div data-roster-visual>${visual}</div></details><p id="import-status" role="status"></p><p class="roster-filter-error" data-filter-error role="status" hidden></p>${resultsPanel}${compactSearch?'</div>':''}</section></div>`,listing,200,true,'',horizontal);
  }
  return layout('Page not found','<div class="canvas"><h1>Page not found</h1><a href="/">Encyclopedia home</a></div>','',404);
}
function workshopAcceptsGzip(request){
  const encodings=new Map((request.headers.get('accept-encoding')||'').toLowerCase().split(',').map(value=>{
    const [name,...parameters]=value.trim().split(';');
    const quality=parameters.find(parameter=>/^\s*q\s*=/.test(parameter));
    return [name.trim(),quality?Number(quality.split('=')[1]):1];
  }));
  return (encodings.get('gzip')??encodings.get('*')??0)>0;
}
function workshopPublicDocument(request,env,response){
  if(request.method!=='GET'||response.status!==200||!response.body||
    !response.headers.get('content-type')?.startsWith('text/html')||
    response.headers.get('referrer-policy')==='no-referrer'||isWorkshopOwner(request,env))return response;
  const headers=new Headers(response.headers);
  headers.append('vary','Accept-Encoding');
  const compressed=workshopAcceptsGzip(request)&&!headers.has('content-encoding');
  if(compressed){
    headers.set('content-encoding','gzip');
    headers.delete('content-length');
  }
  const body=compressed?response.body.pipeThrough(new CompressionStream('gzip')):response.body;
  return new Response(body,{status:response.status,headers,encodeBody:'manual'});
}
export default {
  async fetch(request, env) {
    try {
      const response=await ownerNavigationResponse(request,env,await handle(request,env));
      return workshopPublicDocument(request,env,response);
    }
    catch (error) {
      const path=new URL(request.url).pathname;
      const surface=path==='/mcp'?'mcp':path.startsWith('/api/')?'api':'page';
      console.error('workshop.request_failed',{surface});
      if (surface!=='page') return apiError('Workshop data is temporarily unavailable',503);
      return layout('Workshop unavailable','<div class="canvas"><h1>Workshop unavailable</h1><p>Try again in a moment.</p></div>','',503);
    }
  }
};
