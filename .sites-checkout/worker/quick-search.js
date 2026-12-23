// Browser search indexes the rendered named abilities, not unattached skill records.
async function profileSearchIndexForBuild() {
  const standard=await tableData('unit-pages');
  const index={};
  for(const page of roster){
    const slug=page.slug;
    const profile=Object.hasOwn(unitProfiles,slug)?unitProfiles[slug]:standard[slug];
    if(!profile)continue;
    const report=await profileSections(profile,Boolean(groupFor(page)),slug);
    index[slug]=report.views.flatMap(view=>[...view.content.matchAll(/id="(ability-[^"]+)" data-skill-name="([^"]+)"(?: data-skill-context="([^"]+)")?/g)].map(
      ([,id,name,context])=>[cleanReportText(name),id,view.title,context?cleanReportText(context):'']
    ));
  }
  const abilities=await tableData('abilities');
  for(const [slug,kit] of Object.entries(hollowKnightKits)) index[slug]=hollowKnightSearchRows(kit,abilities);
  return index;
}

function prepareSearchAnchors(sections) {
  const visible=new Set(['Support Abilities','Non-Attack Abilities','Active Abilities','Reaction Abilities']);
  const all=[...new Set(sections.filter(s=>visible.has(s.title)).flatMap(section=>[
    section.ability,
    ...(section.entries||[]).map(entry=>entry.ability),
    ...(section.jobGroups||[]).flatMap(([,items])=>items.map(item=>item.ability))
  ])).values()].filter(ability=>ability?.name);
  const used=new Set(all.map(a=>a.anchor).filter(Boolean));
  for (const ability of all) {
    if(ability.anchor)continue;
    const key=wikiSlug(ability.name);
    if(!key)continue;
    const base='ability-'+key;
    let id=base;
    for(let i=2;used.has(id);i++)id=base+'-'+i;
    used.add(id);
    ability.anchor=id;
    ability.linkGlossary=false;
  }
  return sections;
}

const jumpQuery=lookupText;
const jumpPageAliases={
  '/changelog':'release notes version changes updates history',
  '/units':'unit roster characters fighters',
  '/custom-units':'custom units reworks private server',
  '/equipment':'gear weapons armor accessories TMR trust master rewards',
  '/vision-cards':'VC VCs card catalog party cards',
  '/espers':'summons evocation Esper boards',
  '/effects-guide':'glossary status effects conditions mechanic definitions',
  '/materia':'Materia Truststone Truststones stones perks set bonuses runes',
  '/cosmetics':'skins outfit portrait appearance',
  '/party-formation':'party formation team loadout builder',
  '/damage-calculator':'damage chain hit multiplier penetration calculator'
};
const jumpReferenceCatalogs=[
  ['/equipment','Equipment'],['/vision-cards','Vision Cards'],['/espers','Espers'],
  ['/effects-guide','Effects Guide'],['/materia',workshopDestinationNames['/materia']]
];
function jumpReferenceHandoffs(q){
  const search=new URLSearchParams({q}).toString();
  return '<nav class="workshop-search-handoffs" aria-label="Search reference catalogs"><span>Search this in:</span>'+
    jumpReferenceCatalogs.map(([path,label])=>'<a class="button client-enamel" href="'+path+'?'+e(search)+'">'+label+'</a>').join('')+'</nav>';
}

function workshopHome(){
  const groups=[
    ['Units & Jobs','/units',[['/units','Unit Browser'],['/search','Search jobs and abilities'],['/custom-units','Custom Units']]],
    ['Build a Team','/party-formation',[['/party-formation',workshopDestinationNames['/party-formation']],['/materia',workshopDestinationNames['/materia']],['/espers','Esper boards']]],
    ['Gear & Cards','/equipment',[['/equipment','Equipment'],['/vision-cards','Vision Cards'],['/equipment#catalog-comparison','Compare gear, cards and Espers'],['/cosmetics','Cosmetics']]],
    ['Combat Tools','/damage-calculator',[['/damage-calculator','Damage Calculator'],['/matchup-lab','Matchup Lab'],...(standaloneTurnCalculatorPublic?[['/battle-calculators',workshopTurnTitle]]:[])]],
    ['Maps & Scenarios','/map-browser',[['/map-browser','Browse maps'],['/matchup-lab','Compare saved formations']]],
    ['Effects & Updates','/effects-guide',[['/effects-guide','Effects Guide'],['/changelog','Changelog'],['/rework-tracker','Rework Tracker']]]
  ];
  const icon=href=>'<svg class="workshop-home-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(workshopMenuGlyphs[href]??'M6 3h9l3 3v15H6z M9 10h6m-6 4h6m-6 4h4')+'"/></svg>';
  const directoryGlyphs={
    '/units':'M4 20v-2a4 4 0 0 1 4-4h3a4 4 0 0 1 4 4v2H4z M13 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0z M16 5h4m-4 4h4m-4 4h4',
    '/party-formation':'M12 3l3 3-3 3-3-3 3-3z M5 11l3 3-3 3-3-3 3-3z M19 11l3 3-3 3-3-3 3-3z M12 10v9m-7 1h14',
    '/equipment':'M5 6l11-3 4 14-11 3L5 6z M8 21l-4-1V9m8 0 3 2-1 3-3-1 1-4z',
    '/damage-calculator':'M4 4l6 1 9 10-3 3L6 8 4 4z M13 16l5 5m1-5 2 2-3 3-2-2 M15 9l5-5m-4 0h4v4',
    '/map-browser':'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6z M9 4v14m6-6v8 M13 9l2-2 2 2-2 3-2-3z',
    '/effects-guide':'M5 4h9l4 4v12H5V4z M14 4v5h4 M8 14h7m-7 3h5 M20 3v4m-2-2h4'
  };
  const directoryIcon=glyph=>'<svg class="workshop-home-objective-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="'+directoryGlyphs[glyph]+'"/></svg>';
  const task=(href,label,formation=false)=>'<a class="workshop-task'+(formation?' workshop-task-main':'')+'" href="'+href+'"'+
    (formation?' data-home-formation aria-describedby="workshop-home-draft-note"':'')+'>'+icon(href)+'<span'+
    (formation?' data-home-formation-title':'')+'>'+label+'</span>'+
    (formation?'<span id="workshop-home-draft-note" hidden data-home-formation-note>Start with an empty formation, then choose units and gear.</span>':'')+'</a>';
  const cardArt=[...new Set(Object.values(catalogArtIds['vision-card-reference']||{}))];
  const openingArt=cardArt.includes('vc-ref-vc-lw-family.webp')?'vc-ref-vc-lw-family.webp':cardArt[0];
  const backdrop=openingArt?'<div class="workshop-home-backdrop" data-home-backdrop="'+e(JSON.stringify(cardArt))+'" aria-hidden="true">'+
    '<img src="/art/'+e(openingArt)+'" alt="" decoding="async" data-home-backdrop-current></div>':'';
  const version='v'+workshopReleaseVersion;
  const release=workshopReleaseDays.find(([,categories])=>categories.some(([,rows])=>rows.some(([label])=>label===version)));
  return layout('Home','<div class="workshop-home workshop-home-directory">'+backdrop+'<div class="workshop-home-inner">'+
    '<section class="workshop-home-hero" aria-labelledby="workshop-home-title">'+
    '<div class="workshop-home-hero-copy"><p class="workshop-home-kicker">War of the Visions</p><h1 id="workshop-home-title">Visions Workshop</h1>'+
    '<p class="workshop-home-intro">Look up a unit, job, or ability. Build a team and test it in battle.</p>'+
    '<nav class="workshop-home-shortcuts" aria-label="Quick start">'+task('/party-formation','Build a formation',true)+
    task('/damage-calculator','Calculate Damage')+task('/map-browser','Browse Maps')+'</nav>'+
    (release?'<p class="workshop-home-update">Latest update: <a href="/changelog">'+e(version)+' changelog</a> <time datetime="'+e(release[0])+'">'+
      e(workshopReleaseDate(release[0]))+'</time></p>':'')+'</div>'+
    '<picture class="workshop-home-masthead"><img src="/art/workshop-leonis-splash-v3.webp" width="1600" height="640" alt="" decoding="async"></picture>'+
    '</section><section class="workshop-home-section" aria-labelledby="workshop-home-reference"><h2 id="workshop-home-reference">Workshop directory</h2>'+
    '<div class="workshop-home-groups">'+groups.map(([title,glyph,links])=>'<section class="workshop-home-group"><h3>'+directoryIcon(glyph)+e(title)+'</h3><ul>'+
      links.map(([href,label])=>'<li><a href="'+e(href)+'">'+e(label)+'</a></li>').join('')+'</ul></section>').join('')+
    '</div></section>'+(openingArt?'<button type="button" class="workshop-home-backdrop-toggle" data-home-backdrop-toggle hidden>Pause background art</button>':'')+
    '</div></div>','/',200,true);
}

function workshopJumpForm(value='',kind='',fullPage=false) {
  return '<form class="workshop-jump" action="/search" role="search" aria-label="Workshop records" '+(fullPage?'data-live-panel="workshop-search-results"':'data-workshop-jump')+'>'+
    '<label class="report-visually-hidden" for="workshop-jump-query">Search Workshop</label>'+
    '<input id="workshop-jump-query" name="q" type="search" autocomplete="off" aria-keyshortcuts="Alt+/" title="Search Workshop (Alt+/)" placeholder="Units, jobs, abilities, gear" maxlength="100" value="'+e(value)+'">'+
    (kind?'<input type="hidden" name="kind" value="'+e(kind)+'">':'')+livePanelSubmit('Search')+
    (fullPage?'':'<div class="workshop-jump-popup" data-workshop-jump-results hidden></div><span class="report-visually-hidden" data-workshop-jump-status role="status"></span>')+'</form>';
}
const jumpKinds=['Unit','Keyword','Ability','Equipment','Vision Card','Esper','Effect','Map','Page'];
const jumpKindLabels={Unit:'Units',Keyword:'Unit keywords',Ability:'Abilities',Equipment:'Equipment','Vision Card':'Vision Cards',Esper:'Espers',Effect:'Effects',Map:'Maps',Page:'Pages'};
const jumpPrefixes=new Map([
  ['unit','Unit'],['keyword','Keyword'],['ability','Ability'],['gear','Equipment'],['equipment','Equipment'],['vc','Vision Card'],
  ['card','Vision Card'],['vision card','Vision Card'],['esper','Esper'],['effect','Effect'],['map','Map'],['page','Page']
]);
let jumpCatalogIndex, effectJumpIndex, mapJumpIndex, jumpJobIndex;
function workshopJobIndex(){
  if(jumpJobIndex)return jumpJobIndex;
  jumpJobIndex=tableData('units').then(units=>{
    const byName=new Map();
    for(const unit of Object.values(units)){
      const slug=unit.id.toLowerCase().replaceAll('_','-');
      for(const [index,job] of (unit.jobs??[]).entries()){
        const key=jumpQuery(job.name);
        if(!key)continue;
        const record=byName.get(key)??{name:job.name,main:new Set(),sub:new Set()};
        record[index===0?'main':'sub'].add(slug);
        byName.set(key,record);
      }
    }
    return byName;
  });
  jumpJobIndex.catch(()=>{jumpJobIndex=null;});
  return jumpJobIndex;
}
function workshopCatalogIndex(){
  if(jumpCatalogIndex)return jumpCatalogIndex;
  jumpCatalogIndex=Promise.all(['equipment','vision-cards','team-rules','abilities'].map(tableData)).then(([equipment,cards,{espers},abilities])=>{
    const out=[];
    for(const [kind,path,records] of [['Equipment','equipment',equipment],['Vision Card','vision-cards',cards],['Esper','espers',espers]]){
      for(const item of Object.values(records)){
        if(kind==='Equipment'&&!isBuildEquipment(item))continue;
        const name=teamName(item);
        if(!name||name==='Unlocalized record')continue;
        const detail=kind==='Equipment'?(item.data.trust?'Trust Master Reward':'Equipment record'):
          kind==='Esper'?(esperEvocation(item)?.name||''):(itemRarities[item.data.rare]||'');
        const href='/'+path+'/'+encodeURIComponent(item.id);
        out.push([{name,href,kind,detail},item.id]);
        const grant=(title,anchor)=>{
          if(title)out.push([{name:title,kind:'Ability',href:href+'#'+anchor,detail:name+' · '+kind},'',true]);
        };
        if(kind==='Esper')grant(esperEvocation(item)?.name,'evocation-magic');
        else for(const id of new Set(item.abilityIds||[])){
          const skill=abilities[id];
          if(skill?.name&&skill.name!==id&&(kind==='Equipment'?equipmentGrantedAction(item,skill):[7,8].includes(skill.data?.type)))
            grant(skill.name,'active-abilities');
        }
      }
    }
    return out;
  });
  jumpCatalogIndex.catch(()=>{jumpCatalogIndex=null;});
  return jumpCatalogIndex;
}
// Canonical labels are shared across slots, ability variants, and effects. Keep
// per-unit evidence so repeated grants count once and a drill-down can show why.
let workshopKeywordCache;
function workshopUnitKeywords(){
  if(workshopKeywordCache)return workshopKeywordCache;
  workshopKeywordCache=workshopJobIndex().then(jobs=>{
    const out=new Map(), add=(name,slug,source,anchor='',aliases=[])=>{
      const key=jumpQuery(name);
      if(!key||key.length>180||!slug)return;
      const row=out.get(key)??{name,aliases:new Set(),byUnit:new Map()};
      const evidence=row.byUnit.get(slug)??new Map();
      evidence.set(source+'|'+anchor,{source,anchor});
      row.byUnit.set(slug,evidence);
      for(const alias of aliases){const aliasKey=jumpQuery(alias);if(aliasKey&&aliasKey!==key)row.aliases.add(aliasKey);}
      out.set(key,row);
    };
    for(const job of jobs.values()){
      for(const slug of job.main)add(job.name,slug,'Main job');
      for(const slug of job.sub)add(job.name,slug,'Subjob');
    }
    for(const [slug,entries] of Object.entries(siteAbilitySearch())){
      for(const [name,anchor] of entries)add(name,slug,'Ability',anchor);
    }
    const slugByIndex=effectsGuideArchive().unitIds.map(id=>id.toLowerCase().replaceAll('_','-'));
    for(const [,rows] of effectsGuideArchive().categories){
      for(const [name,aliases,,,,,provenance] of rows){
        for(const idx of provenance?.abilities??[]){
          const record=effectsGuideArchive().abilityRefs[idx];
          if(!record)continue;
          for(const owner of record.slice(1))add(name,slugByIndex[owner],'Ability effect','',aliases??[]);
        }
      }
    }
    return out;
  });
  workshopKeywordCache.catch(()=>{workshopKeywordCache=null;});
  return workshopKeywordCache;
}
async function publicWorkshopSearchPages(db){
  const [{results:edits},{results:hidden}]=await db.batch([
    db.prepare("SELECT slug, kind, title, category, summary FROM pages WHERE kind='unit'"),
    db.prepare('SELECT slug FROM hidden_catalog_units')
  ]);
  const removed=new Set(hidden.map(row=>row.slug));
  const pages=new Map(workshopRoster.filter(page=>!removed.has(page.slug)).map(page=>[page.slug,page]));
  for(const page of edits)if(!removed.has(page.slug))pages.set(page.slug,page);
  for(const slug of omittedFromUnitBrowser)pages.delete(slug);
  return pages;
}
const searchKeywordHref=(key,q='')=>'/search?'+new URLSearchParams({keyword:key,...(q?{q}:{})});
const unitsFound=count=>count+' '+(count===1?'unit':'units');
const keywordSources=new Map([['Main job',0],['Subjob',1],['Ability',2],['Ability effect',3]]);
const keywordSourceSort=(a,b)=>keywordSources.get(a)-keywordSources.get(b);
const keywordGroupMatches=(row,pages,abilityOnly=false)=>{
  const matches=[];
  for(const [slug,records] of row.byUnit){
    if(!pages.has(slug))continue;
    const evidence=[...records.values()].filter(({source})=>!abilityOnly||source==='Ability');
    if(evidence.length)matches.push({page:pages.get(slug),evidence});
  }
  return matches;
};
async function workshopKeywordDetail(url,db,key){
  const [index,pages]=await Promise.all([workshopUnitKeywords(),publicWorkshopSearchPages(db)]);
  const row=index.get(key);
  const all=row?keywordGroupMatches(row,pages):[];
  const role=new Map([['subjob','Subjob'],['main','Main job'],['ability','Ability'],['effect','Ability effect']]).get(url.searchParams.get('role'));
  const matches=role?all.filter(({evidence})=>evidence.some(item=>item.source===role)):all;
  matches.sort((a,b)=>a.page.title.localeCompare(b.page.title,'en')||a.page.slug.localeCompare(b.page.slug));
  const q=(url.searchParams.get('q')??'').trim().slice(0,100);
  const backHref='/search'+(q?'?'+new URLSearchParams({q}):'');
  const name=row?.name||key;
  const sourceGroups=row?effectsGuideArchive().categories.filter(([,records])=>records.some(effect=>effectGuideKey(effect[0])===effectGuideKey(name)&&effect[6]?.abilities?.length)):[];
  const exactEffect=sourceGroups.length===1?sourceGroups[0][1].filter(effect=>effectGuideKey(effect[0])===effectGuideKey(name)&&effect[6]?.abilities?.length):[];
  const sourceLink=exactEffect.length===1?'<p><a class="wiki-link" href="'+e(effectGuideAbilitiesHref(wikiSlug(sourceGroups[0][0]),exactEffect[0][0]))+'">'+e('Source abilities for '+exactEffect[0][0])+'</a></p>':'';
  const roleCounts=new Map();
  for(const {evidence} of all)for(const source of new Set(evidence.map(item=>item.source)))
    roleCounts.set(source,(roleCounts.get(source)??0)+1);
  const roleKeys=new Map([['Subjob','subjob'],['Main job','main'],['Ability','ability'],['Ability effect','effect']]);
  const roleHref=keyRole=>searchKeywordHref(key,q)+(keyRole?'&'+new URLSearchParams({role:keyRole}):'');
  const facets=roleCounts.size>1?'<nav class="workshop-search-types" aria-label="Keyword match source">'+
    [['','All',all.length],...[...roleCounts].sort(([a],[b])=>keywordSourceSort(a,b)).map(([source,total])=>[roleKeys.get(source),source,total])]
      .map(([roleKey,label,total])=>'<a class="button" href="'+e(roleHref(roleKey))+'"'+((role??'')===(roleKey?label:'')?' aria-current="page"':'')+'>'+e(label)+' ('+total+')</a>').join('')+'</nav>':'';
  const items=matches.map(({page,evidence})=>{
    const roles=[...new Set(evidence.map(record=>record.source))].sort(keywordSourceSort);
    const ability=evidence.find(item=>item.source==='Ability'&&item.anchor);
    const href=pathFor(page);
    return '<li><div><a class="wiki-link" href="'+e(href)+'"><strong>'+e(page.title)+'</strong></a><small>'+
      roles.map(e).join(' · ')+'</small></div>'+
      (ability?'<a class="wiki-link" aria-label="'+e('View '+name+' on '+page.title)+'" href="'+e(href+'#'+ability.anchor)+'">View ability</a>':'')+'</li>';
  }).join('');
  return layout('Units with '+name,'<div class="canvas workshop-search-page"><h1>'+e(name)+'</h1>'+
    '<p class="workshop-search-context"><span>'+unitsFound(matches.length)+' · Each unit or variant is counted once.</span>'+
    '<a href="'+e(backHref)+'">Back to search</a></p>'+sourceLink+facets+
    (items?'<ul class="workshop-keyword-units" aria-label="Matching units">'+items+'</ul>':
      '<p class="empty">No visible units match this keyword.</p>')+'</div>','',row?200:404,false,q);
}
async function workshopJumpResults(url,db) {
  const lookup=url.searchParams.get('keyword');
  if(lookup!==null)return workshopKeywordDetail(url,db,jumpQuery(lookup.slice(0,180)));
  const raw=(url.searchParams.get('q')||'').trim().slice(0,100);
  const prefix=raw.match(/^([a-z ]{1,12}):\s*/i);
  const prefixed=prefix&&jumpPrefixes.get(prefix[1].trim().toLowerCase());
  const q=prefixed?raw.slice(prefix[0].length).trim():raw;
  const term=jumpQuery(q), tokens=term.split(' ').filter(Boolean);
  const results=[];
  const counts=Object.fromEntries(jumpKinds.map(type=>[type,0]));
  const kind=prefixed||(jumpKinds.includes(url.searchParams.get('kind'))?url.searchParams.get('kind'):'');
  const subJobBefore=raw.match(/^sub[-\s]*job\s*:\s*(.*)$/i);
  const subJobAfter=term.match(/^(.+) sub ?job$/);
  const explicitSubjob=Boolean(!prefixed&&(subJobBefore||subJobAfter));
  const jobTerm=explicitSubjob?jumpQuery((subJobBefore||subJobAfter)[1]):term;
  let jobScope=null;
  const add=(item,context='',onlyName=false)=>{
    const name=jumpQuery(item.name);
    const extras=jumpQuery([item.detail,context].join(' '));
    if(!tokens.length||!tokens.every(part=>(onlyName?name:name+' '+extras).includes(part)))return;
    const exact=name===term;
    const score=exact?0:name.startsWith(term)?1:name.includes(term)?2:tokens.every(part=>name.includes(part))?3:4;
    counts[item.kind]++;
    if(!kind||item.kind===kind)results.push({...item,exact,score});
  };
  if(tokens.length) {
    const pages=await publicWorkshopSearchPages(db);
    if(explicitSubjob||kind==='Unit'){
      const jobs=await workshopJobIndex();
      const job=jobs.get(jobTerm);
      // A character named after a job (e.g. Warrior of Light) still wins normal
      // search. Explicit subjob syntax always requests the archive relationship.
      const exactUnit=[...pages.values()].some(page=>jumpQuery(page.title)===term);
      if(explicitSubjob||job&&!exactUnit){
        const sub=explicitSubjob||[...job.sub].some(slug=>pages.has(slug));
        jobScope={label:job?.name||(subJobBefore?.[1]||subJobAfter?.[1]||'').trim(),sub};
        for(const slug of job?.[sub?'sub':'main']??[]){
          const page=pages.get(slug);
          if(page)results.push({name:page.title,href:pathFor(page),kind:'Unit',detail:(sub?'Subjob: ':'Main job: ')+job.name,exact:false,score:0});
        }
        counts.Unit=results.length;
      }
    }
    if(!jobScope){
      if(!kind||kind==='Keyword'||kind==='Ability'){
        const index=await workshopUnitKeywords();
        for(const [key,record] of index){
          const named=tokens.every(part=>key.includes(part));
          const alias=named?false:[...record.aliases].some(candidate=>tokens.every(part=>candidate.includes(part)));
          if(!named&&!alias)continue;
          const matches=keywordGroupMatches(record,pages,kind==='Ability');
          if(!matches.length)continue;
          const available=new Set(matches.flatMap(({evidence})=>evidence.map(row=>row.source)));
          const sources=[...available].sort(keywordSourceSort);
          const matchKind=kind==='Ability'?'Ability':'Keyword';
          const score=key===term?0:key.startsWith(term)?1:named?2:3;
          counts[matchKind]++;
          results.push({name:record.name,href:searchKeywordHref(key,raw),kind:matchKind,keyword:true,
            unitCount:matches.length,detail:sources.join(' · ')+' · '+unitsFound(matches.length),exact:key===term,score});
        }
      }
      for(const page of pages.values()){
        const context=[page.title,displaySummary(page),page.category].filter(Boolean).join(' ');
        add({name:page.title,href:pathFor(page),kind:'Unit',detail:displaySummary(page)||''},context);
      }
      add({name:'Changelog',href:'/changelog',kind:'Page',detail:'Workshop'},jumpPageAliases['/changelog']);
      for(const [group,links] of playerNavigation)for(const [href,name] of links)
        add({name,href,kind:'Page',detail:group},'Workshop '+group+' '+(jumpPageAliases[href]||''));
      add({name:'Workshop Home',href:'/',kind:'Page',detail:'Start here'},'resume compare build home');
      const grouped=new Set(results.filter(item=>item.keyword).map(item=>jumpQuery(item.name)));
      for(const [entry,id,onlyName] of await workshopCatalogIndex())
        if(entry.kind!=='Ability'||!grouped.has(jumpQuery(entry.name)))add(entry,id,onlyName);
      if(!kind||kind==='Effect'){
        effectJumpIndex??=renderEffectsGuideContent(wikiTerms,null,true);
        for(const {aliases,...entry} of effectJumpIndex) if((kind==='Effect'||!results.some(row=>row.keyword&&jumpQuery(row.name)===jumpQuery(entry.name)))&&tokens.every(token=>[entry.name,...aliases].some(name=>jumpQuery(name).includes(token))))
          add({...entry,kind:'Effect'},aliases.join(' '));
      }
      if(!kind||kind==='Map'){
        mapJumpIndex??=[...friendMapCatalog(workshopFriendPvpMaps()).groups.values()].map(rows=>{
          const row=rows.find(entry=>String(entry.name).includes(' - '))??rows[0];
          const {primary,secondary}=friendMapEntryTitle(row);
          return [{name:primary,kind:'Map',href:friendMapPath+'?'+new URLSearchParams({map:row.key}),detail:'Friend PvP map'},[secondary,row.family,row.quest_id].join(' ')];
        });
        for(const [entry,context] of mapJumpIndex)if(tokens.every(token=>jumpQuery(entry.name+' '+context).includes(token)))add(entry,context);
      }
    }
  }
  const rank=Object.fromEntries(jumpKinds.map((type,index)=>[type,index]));
  const tier=row=>row.kind==='Unit'&&row.exact?0:row.keyword?1:2;
  results.sort((a,b)=>tier(a)-tier(b)||a.score-b.score||rank[a.kind]-rank[b.kind]||a.name.localeCompare(b.name,'en')||a.detail.localeCompare(b.detail,'en'));
  const instant=url.searchParams.get('view')==='results';
  const pageSize=40;
  const pageCount=Math.max(1,Math.ceil(results.length/pageSize));
  const page=Math.min(pageCount,Math.max(1,Number.parseInt(url.searchParams.get('page'),10)||1));
  const start=instant?0:(page-1)*pageSize;
  const items=results.slice(start,start+(instant?10:pageSize)).map(({score,...item})=>item);
  if(instant)return json({items,total:results.length,counts,...(jobScope?{jobSearch:true}:{})});
  const fragment=url.searchParams.get('view')==='filter-results';
  if(results.length===1&&!kind&&!fragment&&!jobScope&&!results[0].keyword)return redirect(items[0].href);
  const searchHref=(type,num=1)=>{
    const params=new URLSearchParams({q:jobScope?raw:q});
    if(type)params.set('kind',type);
    if(num>1)params.set('page',num);
    return '/search?'+e(params.toString());
  };
  const types=tokens.length&&!jobScope?'<nav class="workshop-search-types" aria-label="Result type">'+['',...jumpKinds].filter(type=>!type||counts[type]||type===kind).map(type=>
    '<a class="button" href="'+searchHref(type)+'"'+(kind===type?' aria-current="page"':'')+'>'+(jumpKindLabels[type]||'All')+' ('+(type?counts[type]:Object.values(counts).reduce((a,b)=>a+b,0))+')</a>').join('')+'</nav>':'';
  const pageLink=(p,label)=>'<a class="button" href="'+searchHref(kind,p)+'">'+label+'</a>';
  const pages=(kind||jobScope)&&pageCount>1?'<nav class="workshop-search-types" aria-label="Search results pages">'+
    (page>2?pageLink(1,'First'):'')+(page>1?pageLink(page-1,'Previous'):'')+'<span>Page '+page+' of '+pageCount+'</span>'+
    (page<pageCount?pageLink(page+1,'Next'):'')+(page<pageCount-1?pageLink(pageCount,'Last'):'')+'</nav>':'';
  const count=tokens.length?'<span class="workshop-search-count">'+ (items.length?(kind||jobScope?'Showing '+(start+1)+'–'+(start+items.length)+' of ':'')+results.length+' results':'0 results')+'</span>':'';

  const renderList=rows=>'<ul class="workshop-jump-list">'+rows.map(item=>
    '<li><a href="'+e(item.href)+'"><strong>'+e(item.name)+'</strong><small>'+e(item.keyword?item.detail:item.kind+(item.detail?' · '+item.detail:''))+'</small></a></li>').join('')+'</ul>';
  const groups=(kind||jobScope?[]:jumpKinds.filter(type=>counts[type])).map(type=>({type,items:results.filter(item=>item.kind===type).slice(0,type==='Keyword'?40:6)}))
    .sort((a,b)=>a.items[0].score-b.items[0].score||rank[a.type]-rank[b.type]);
  const list=items.length?(kind||jobScope?renderList(items):'<div class="workshop-search-groups">'+groups.map(group=>
    '<section><h2>'+jumpKindLabels[group.type]+' <small>'+counts[group.type]+'</small></h2>'+renderList(group.items)+
    (counts[group.type]>group.items.length?'<a class="button" href="'+searchHref(group.type)+'">View all '+jumpKindLabels[group.type].toLowerCase()+'</a>':'')+'</section>').join('')+'</div>'):
    '<p class="empty">'+(jobScope?'No units have that exact job in the requested slot.':tokens.length?'No matches here. Try fewer words or search a reference catalog directly.':
      q?'Enter a word or a name to search.':'Search for a unit, job, ability, effect, or record. Try Dragoon, or use a prefix such as subjob: or gear:.')+'</p>'+
    (tokens.length&&!jobScope?jumpReferenceHandoffs(q):'');
  const jobHeading=jobScope?'<h2>'+e(jobScope.label?(jobScope.sub?'Units with '+jobScope.label+' as a subjob':'Units with '+jobScope.label+' as their main job'):'Search by subjob')+'</h2>':'';
  const html=(q?'<p class="workshop-search-context"><span>Results for <strong>'+e(q)+'</strong></span>'+count+'<a href="/search'+(kind?'?kind='+encodeURIComponent(kind):'')+'" data-live-reset>Clear search</a></p>':'')+jobHeading+types+list+pages;
  const summary=results.length+' matching records';
  if(fragment)return json({html,summary});
  return layout('Search Workshop','<div class="canvas workshop-search-page"><h1>Search Workshop</h1><span id="workshop-search-results-count" class="report-visually-hidden" role="status">'+summary+'</span><div id="workshop-search-results">'+html+'</div></div>','/search',200,false,prefixed?raw:q,false,kind);
}
