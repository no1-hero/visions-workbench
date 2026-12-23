// Historical Global Guild War is empirical balance evidence, not a change to
// an archived kit rating, a WBEL legality rule, or a damage formula.
const guildWarRankOptions=[[10,'Top 10'],[50,'Top 50'],[500,'Top 500']];
function guildWarRank(query) {
  return guildWarRankOptions.find(([rank])=>String(rank)===query.get('rank'))?.[0]??50;
}
function guildWarExactRequested(query){return Boolean(query.get('date')||query.get('endDate'));}
function guildWarIsoDay(value){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value??''))return null;
  const date=new Date(value+'T00:00:00Z');
  return Number.isFinite(+date)&&date.toISOString().slice(0,10)===value?value:null;
}
const guildWarDayCache=new Map();
function guildWarDailyData(rank,meta){
  if(!guildWarDayCache.has(rank)){
    const loading=(async()=>{
      const source=Uint8Array.from(atob(apiBlobs['guild-war-days-'+rank]),c=>c.charCodeAt(0));
      const stream=new Blob([source]).stream().pipeThrough(new DecompressionStream('gzip'));
      const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
      if(bytes[0]!==1)throw Error('Unsupported historical usage encoding');
      let offset=1;
      const get=()=>{
        let n=0;
        for(let i=0;i<5&&offset<bytes.length;i++){
          const b=bytes[offset++];n+=(b&127)*2**(i*7);
          if(b<128&&n<2**31)return n;
        }
        throw Error('Corrupt historical usage archive');
      };
      const rows={};
      for(const day of meta.battleDates){
        const lanes=rows[day]={};
        for(const side of ['A','D']){
          const teams=get(),absent=get(),unrevealed=get(),count=get();
          if(absent+unrevealed>teams||count>meta.unitIds.length)throw Error('Invalid historical usage row');
          let unit=0;
          const pairs=[];
          for(let i=0;i<count;i++){
            const delta=get();unit+=delta;
            if(unit>=meta.unitIds.length||i&&delta===0)throw Error('Invalid historical unit index');
            pairs.push(unit,get());
          }
          lanes[side]=[teams,absent,unrevealed,pairs];
        }
      }
      if(offset!==bytes.length)throw Error('Unexpected trailing historical usage data');
      return rows;
    })();
    guildWarDayCache.set(rank,loading);
    loading.catch(()=>guildWarDayCache.delete(rank));
  }
  return guildWarDayCache.get(rank);
}
async function loadGuildWarUsage(query) {
  const rank=guildWarRank(query);
  const [meta,cohort]=await Promise.all([tableData('guild-war-usage'),tableData('guild-war-usage-'+rank)]);
  return {...meta,...cohort,days:guildWarExactRequested(query)?await guildWarDailyData(rank,meta):null};
}
function guildWarDayBucket(day,ids){
  if(!day)return null;
  const [teams,absent,unrevealed,flat]=day;
  const counts={},activeDays={};
  for(let i=0;i<flat.length;i+=2){
    const id=ids[flat[i]];
    if(!id)continue;
    counts[id]=flat[i+1];activeDays[id]=1;
  }
  return {days:1,teams,absent,unrevealed,eligible:teams-absent-unrevealed,counts,activeDays};
}
function guildWarMapChronology(schedules,dates){
  const ranges=new Map();
  let ambiguous=0,missing=0;
  for(const day of dates){
    const candidates=schedules.filter(([start,end])=>day>=start&&day<=end);
    if(candidates.length!==1){if(candidates.length)ambiguous++;else missing++;continue;}
    const [from,to,icon]=candidates[0],key=from+'|'+to;
    const rotation=ranges.get(key)??{from,to,icon,dates:0};
    rotation.dates++;
    ranges.set(key,rotation);
  }
  return {rotations:[...ranges.values()],ambiguous,missing};
}
function guildWarUsageEvidence(data,query) {
  const month=data.months.includes(query.get('month'))?query.get('month'):data.months.at(-1);
  const maxRank=guildWarRank(query);
  const requestedFrom=query.get('from');
  const [from,to]=data.months.includes(requestedFrom)?[requestedFrom,month].sort():[month,month];
  const side=query.get('side')==='defense'?'D':'A';
  const exact=guildWarExactRequested(query);
  const dayStart=guildWarIsoDay(query.get('date')||query.get('endDate'));
  const dayEnd=guildWarIsoDay(query.get('endDate')||query.get('date'));
  const [first,last]=dayStart&&dayEnd?[dayStart,dayEnd].sort():[null,null];
  const monthBucket=(value,lane)=>data.buckets[maxRank+'/'+lane+'/'+value];
  const days=exact&&first&&last?Object.keys(data.days??{}).filter(d=>d>=first&&d<=last).sort():[];
  const range=exact?days.length>31?[...new Set(days.map(d=>d.slice(0,7)))]:days:
    data.months.filter(value=>value>=from&&value<=to);
  let byPeriod;
  if(exact){
    byPeriod=new Map();
    for(const d of days){
      const key=days.length>31?d.slice(0,7):d;
      const lanes=byPeriod.get(key)??{A:[],D:[]};
      for(const lane of ['A','D']){
        const bucket=guildWarDayBucket(data.days[d][lane],data.unitIds);
        if(bucket)lanes[lane].push(bucket);
      }
      byPeriod.set(key,lanes);
    }
    for(const [key,lanes] of byPeriod)byPeriod.set(key,{A:guildWarAggregate(lanes.A),D:guildWarAggregate(lanes.D)});
  }
  const bucket=(key,lane)=>exact?byPeriod.get(key)?.[lane]:monthBucket(key,lane);
  const b=guildWarAggregate(range.map(key=>bucket(key,side)).filter(Boolean));
  const ranked=b?Object.entries(b.counts).map(([id,appearances])=>({id,appearances,daysUsed:b.activeDays[id],
    per100Teams:b.eligible?100*appearances/b.eligible:null})).sort((a,c)=>c.appearances-a.appearances||a.id.localeCompare(c.id)):[];
  // No TEST alias fallback. An official Global match does not verify a TEST kit.
  const picks=ranked.map((row,index)=>({rank:index+1,...row}));
  const allSample=data.core.rows.filter(row=>row.side===side);
  const sample=allSample.filter(row=>exact?first&&last&&row.date>=first&&row.date<=last:
    row.date.slice(0,7)>=from&&row.date.slice(0,7)<=to);
  const core=maxRank===data.core.rank&&sample.length?guildWarCoreSummary(data.core.units,sample):null;
  const paired=query.get('compareSides')==='1';
  const mapDays=exact?days:(data.battleDates??[]).filter(d=>d.slice(0,7)>=from&&d.slice(0,7)<=to);
  const maps=guildWarMapChronology(data.mapRotations??[],mapDays);
  return {format:data.format,source:data.source,coverage:{from:data.first,to:data.last,dates:data.datedBattles},
    cohort:{minRank:1,maxRank},side:side==='A'?'attack':'defense',month,from,to,
    ...(exact?{exact:{from:first,to:last,valid:Boolean(first&&last),matchingDates:days.length}}:{}),
    sample:b?{dates:b.days,totalTeams:b.teams,absent:b.absent,unrevealed:b.unrevealed,eligible:b.eligible}:null,
    metric:'Counted unit appearances per 100 revealed, participating team records. Source unit usage can include reserves.',
    picks,trend:guildWarTrend(query,range,key=>bucket(key,side)),
    ...(paired?{attackTrend:guildWarTrend(query,range,key=>bucket(key,'A')),
      defenseTrend:guildWarTrend(query,range,key=>bucket(key,'D'))}:{}),
    maps,core,exampleCore:!exact&&maxRank===data.core.rank&&allSample.length?guildWarCoreSummary(data.core.units,allSample):null};
}
function guildWarAggregate(buckets) {
  if(!buckets.length)return null;
  const combined={days:0,teams:0,absent:0,unrevealed:0,eligible:0,counts:{},activeDays:{}};
  for(const bucket of buckets){
    for(const key of ['days','teams','absent','unrevealed','eligible'])combined[key]+=bucket[key];
    for(const key of ['counts','activeDays'])for(const [id,n] of Object.entries(bucket[key]))combined[key][id]=(combined[key][id]??0)+n;
  }
  return combined;
}
function guildWarTrend(query,window,monthBucket) {
  const ids=[...new Set(['unit','compare'].map(key=>query.get(key)).filter(id=>/^UN_[A-Z0-9_]{1,60}$/.test(id??'')))];
  return ids.map(id=>({id,points:window.map(month=>{
    const bucket=monthBucket(month), appearances=bucket?bucket.counts[id]??0:null;
    return {month,appearances,teams:bucket?.eligible??null,per100Teams:bucket?.eligible?100*appearances/bucket.eligible:null};
  })}));
}
const guildWarUnitName=(units,id)=>playerArchiveName(units[id]?.name,'Unit name unavailable');
const guildWarRarities=['N','R','SR','MR','UR'];
const guildWarSorts=[['usage','Most appearances'],['days','Most battle days'],['name','Unit name: A–Z'],['cost','Cost: high to low']];
function guildWarDisplayRows(evidence,query,units){
  const clean=(value='')=>value.normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase('en');
  const needle=clean((query.get('q')??'').trim().slice(0,80));
  const rowSort=query.get('sort');
  return evidence.picks.filter(row=>{
    const u=units[row.id];
    return (!needle||clean(guildWarUnitName(units,row.id)).includes(needle))&&
      (!query.get('element')||(u?.elementIds??[]).some(num=>elements[num-1]===query.get('element')))&&
      (!query.get('rarity')||guildWarRarities[u?.rarityId]===query.get('rarity'))&&
      (!query.get('cost')||String(u?.cost)===query.get('cost'))&&
      (!query.get('jobGroup')||matchesJobGroup(unitJobGroups(u),query.get('jobGroup')));
  }).sort((a,b)=>{
    const byName=()=>guildWarUnitName(units,a.id).localeCompare(guildWarUnitName(units,b.id),'en');
    return rowSort==='name'?byName():rowSort==='days'?b.daysUsed-a.daysUsed||a.rank-b.rank:
      rowSort==='cost'?(units[b.id]?.cost??-1)-(units[a.id]?.cost??-1)||a.rank-b.rank:a.rank-b.rank;
  });
}
function guildWarDownload(data,query,units){
  const evidence=guildWarUsageEvidence(data,query);
  const exact=evidence.exact;
  const from=exact?exact.from:evidence.from,to=exact?exact.to:evidence.to;
  const period=exact?(from&&to?[...new Set([from,to])].join('_to_'):'exact-dates'):evidence.month;
  return proposalTableDownload('guild-war-'+evidence.cohort.maxRank+'-'+evidence.side+'-'+period+'.csv',
    ['Guild rank through','Side',exact?'From date':'From month',exact?'Through date':'Through month',
      'Unit usage rank','Unit','Appearances','Appearances per 100 teams','Days used','Eligible teams'],
    guildWarDisplayRows(evidence,query,units).map(row=>[evidence.cohort.maxRank,evidence.side,from,to,
      row.rank,guildWarUnitName(units,row.id),row.appearances,row.per100Teams==null?null:Number(row.per100Teams.toFixed(4)),row.daysUsed,evidence.sample.eligible]));
}
function guildWarCoreSummary(units,rows) {
  const thirds=new Map();
  let pairStarters=0,anchorStarters=0;
  for(const row of rows){
    pairStarters+=row.pair;
    anchorStarters+=row.anchor;
    for(const [id,n] of Object.entries(row.thirds))thirds.set(id,(thirds.get(id)??0)+n);
  }
  return {units,dates:rows.map(row=>row.date).sort(),anchorStarters,pairStarters,
    shareOfAnchor:anchorStarters?pairStarters/anchorStarters:null,
    thirdSlots:[...thirds].map(([id,count])=>({id,count})).sort((a,b)=>b.count-a.count||a.id.localeCompare(b.id)),
    scope:'Starting trios only; each matching row counts once. Reserves do not count toward the core.'};
}
function guildWarUsagePanel(content,open) {
  return '<details id="guild-war-evidence" class="rework-section rework-compact-section"'+(open?' open':'')+
    '><summary>Guild War usage evidence · Top 50 by default</summary><div data-gw-content'+(open?' data-gw-loaded':'')+'>'+
    (content||'<p><a data-gw-open class="wiki-link" href="/rework-tracker?rank=50#guild-war-evidence">Load Guild War usage</a></p>')+
    '</div><p data-gw-status role="status" hidden></p></details><script defer src="/guild-war-usage-controls.v2.js"></script>';
}
function guildWarUsageContent(data, query, units, resultsOnly=false) {
  const evidence=guildWarUsageEvidence(data,query);
  const name=id=>guildWarUnitName(units,id);
  const fmt=n=>n.toLocaleString('en-US');
  const select=(key,label,options,selected)=>'<label>'+e(label)+' <select name="'+key+'">'+options.map(([value,title])=>
    '<option value="'+e(value)+'"'+(String(value)===String(selected)?' selected':'')+'>'+e(title)+'</option>').join('')+'</select></label>';
  const sample=evidence.sample;
  const core=evidence.core??evidence.exampleCore;
  const shown=guildWarDisplayRows(evidence,query,units);
  const limit=['10','25','50','all'].includes(query.get('limit'))?query.get('limit'):'10';
  const rows=shown.slice(0,limit==='all'?shown.length:Number(limit)).map(row=>[String(row.rank),name(row.id),fmt(row.appearances),
    row.per100Teams==null?'—':row.per100Teams.toFixed(1),row.daysUsed+' / '+sample.dates]);
  const coreFacts=core?'<p><strong>'+core.units.map(id=>e(name(id))).join(' + ')+'</strong> started together in '+fmt(core.pairStarters)+
    ' of '+fmt(core.anchorStarters)+' Scourgebreaker formations on '+core.dates.length+' sampled '+e(evidence.side)+' battle days'+
    (evidence.core?' in this period.':' across the archive.')+' '+core.thirdSlots.length+' named third-slot variants.</p>'+
    (core.thirdSlots.length?'<p>Most common third slots: '+core.thirdSlots.slice(0,3).map(row=>e(name(row.id))+' ('+fmt(row.count)+')').join(', ')+'.</p>':''):'';
  const paired=Array.isArray(evidence.attackTrend);
  const trendsFor=rows=>rows.filter(row=>units[row.id]);
  const trend=paired?[
    ...trendsFor(evidence.attackTrend).map(row=>({...row,side:'Attack'})),
    ...trendsFor(evidence.defenseTrend).map(row=>({...row,side:'Defense'})),
  ]:trendsFor(evidence.trend);
  const trends=trend[0]?.points.length?'<h3>Usage over time</h3>'+workshopUsageLines(trend,name)+teamTable(
    ['Period',...trend.map(unit=>name(unit.id)+(unit.side?' · '+unit.side:'')+' / 100 teams')],
    trend[0].points.map((point,i)=>[point.month,...trend.map(unit=>unit.points[i].per100Teams?.toFixed(1)??'—')]),
    paired?'Attack and defense usage':'Unit usage'):'';
  const maps=evidence.maps, rotations=maps.rotations;
  const chronology=rotations.length||maps.ambiguous||maps.missing?
    '<details><summary>Scheduled Guild War maps · '+rotations.length+(rotations.length===1?' rotation':' rotations')+'</summary>'+
    '<p><small>Published map schedule for the selected battle dates, not a replay or WBEL map list.</small></p>'+
    '<ul class="rework-compact-list">'+rotations.map(row=>'<li class="rework-compact-row">'+
      (/^guildmapicon_(?:gl_)?[0-9]{4}$/.test(row.icon)?'<a class="wiki-link" rel="noreferrer" href="https://assets.wotv-stats.com/gl/guildmapicons/'+e(row.icon)+'.png">Map preview</a> ':'')+
      '<span class="rework-roadmap-info"><strong>'+e(row.to>evidence.coverage.to?'From '+row.from:row.from+' to '+row.to)+'</strong> · '+row.dates+' selected battle '+(row.dates===1?'day':'days')+'</span></li>').join('')+'</ul>'+
    (maps.ambiguous||maps.missing?'<p><small>'+fmt(maps.ambiguous+maps.missing)+' selected battle '+(maps.ambiguous+maps.missing===1?'day has':'days have')+
      ' no unambiguous scheduled map.</small></p>':'')+'</details>':'';
  const download=new URLSearchParams(query);
  download.set('view','guild-war-usage-csv');
  const exact=evidence.exact;
  const period=exact?.valid?'<p><strong>Battle dates:</strong> '+e(exact.from)+(exact.from===exact.to?'':' to '+e(exact.to))+'.</p>':'';
  const results=period+(sample?'<p>'+fmt(sample.eligible)+' revealed, participating team records · '+sample.dates+(sample.dates===1?' battle date.':' battle dates.')+
      (sample.unrevealed?' '+fmt(sample.unrevealed)+' unrevealed excluded.':'')+'</p>'+
      (rows.length?teamTable(['Rank','Unit','Appearances','Per 100 teams','Days used'],rows,'Historical unit usage')+
        '<p>Showing '+rows.length+' of '+shown.length+' matching units. <a class="wiki-link" href="/rework-tracker?'+e(download.toString())+'">Download filtered CSV</a>.</p>'
        :'<p>No counted unit appearances match these filters.</p>'):'<p>'+(exact?(exact.valid?'No published battles match these dates.':'Enter a valid date as YYYY-MM-DD.'):'No data for this selection.')+'</p>')+
    '<p><small>Unit totals can include reserves.'+(core?' The core comparison uses starting trios only.':'')+'</small></p>'+
    trends+chronology+coreFacts+(exact&&core?'<p><small>The starter comparison covers '+core.dates.length+' sampled battle dates, not every battle in the selected range.</small></p>':'');
  if(resultsOnly)return results;
  const months=data.months.toReversed().map(value=>[value,value]);
  const options=values=>[['','All'],...values.map(value=>[value,value])];
  const available=data.unitIds.filter(id=>/^UN_[A-Z0-9_]+$/.test(id)&&guildWarUnitName(units,id)!=='Unit name unavailable'&&
    !/\(TEST\)/i.test(guildWarUnitName(units,id))).map(id=>[id,name(id)]).sort((a,b)=>a[1].localeCompare(b[1],'en'));
  const search=(query.get('q')??'').slice(0,80);
  return '<p><a class="wiki-link" href="'+e(evidence.source)+'">WotV Stats</a> · Global Guild War · '+fmt(evidence.coverage.dates)+
    ' battle dates, '+e(evidence.coverage.from)+' to '+e(evidence.coverage.to)+'. Not WBEL or TEST results.</p>'+
    '<form data-gw-filters action="/rework-tracker#guild-war-evidence" method="get">'+
      '<div class="rework-compact-tools">'+select('rank','Guild rank',guildWarRankOptions,evidence.cohort.maxRank)+
      select('side','Side',[['attack','Attack'],['defense','Defense']],evidence.side)+
      select('from','From month',[['','Selected month only'],...months],query.get('from')??'')+
      select('month','Through month',months,evidence.month)+'</div>'+
      '<div class="rework-compact-tools"><label>Battle date <input type="date" name="date" value="'+e(guildWarIsoDay(query.get('date'))??'')+'"></label>'+
      '<label>Through date (optional) <input type="date" name="endDate" value="'+e(guildWarIsoDay(query.get('endDate'))??'')+'"></label>'+
      '<small>Battle dates override the month filters.</small></div>'+
      '<div class="rework-compact-tools"><label>Find a unit <input type="search" name="q" maxlength="80" value="'+e(search)+'"></label>'+
      select('element','Element',options(elements),query.get('element')??'')+
      select('jobGroup','Job group',options(rosterJobGroupLabels()),query.get('jobGroup')??'')+
      select('rarity','Rarity',options(rarities),query.get('rarity')??'')+
      select('cost','Cost',options([...new Set(available.map(([id])=>units[id].cost).filter(Number.isFinite))].sort((a,b)=>a-b)),query.get('cost')??'')+
      select('sort','Sort',guildWarSorts,query.get('sort')??'usage')+
      select('limit','Show',[[10,'10'],[25,'25'],[50,'50'],['all','All']],limit)+
      '<a class="wiki-link" href="/rework-tracker?rank=50#guild-war-evidence">Reset filters</a></div>'+
      '<div class="rework-compact-tools">'+select('unit','Trend unit',[['','None'],...available],query.get('unit')??'')+
      select('compare','Compare unit',[['','None'],...available],query.get('compare')??'')+
      '<label><input type="checkbox" name="compareSides" value="1"'+(paired?' checked':'')+'> Compare Attack and Defense</label>'+
      '<button class="button client-enamel" type="submit">View</button></div></form><div data-gw-results>'+results+'</div>';
}
