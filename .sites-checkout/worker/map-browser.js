const friendMapPath='/map-browser';
const friendMapKey=value=>String(value??'').normalize('NFKC').toLowerCase();
const friendMapJapanese=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
function friendMapEnglish(value){
  const text=String(value??'').trim();
  if(!friendMapJapanese.test(text))return text;
  // Sources sometimes join the original title to a translated title. Keep the
  // English clause whole, never transliterate or splice a half-translated rule.
  return text.split(/\s+(?:[-–—|/]|:)\s+|[\r\n]+/).filter(part=>/[a-z]/i.test(part)&&!friendMapJapanese.test(part)).join(' · ');
}
function friendMapEntryTitle(entry){
  if(!entry)return {primary:''};
  const code=String(entry.key||entry.quest_id||'').replace(/[^a-z0-9_~.-]/gi,'');
  return {primary:[entry.display_name,entry.name,entry.family].map(friendMapEnglish).find(Boolean)||(code?'Map '+code:'Unnamed map')};
}
function friendMapSimulatorRules(raw){
  if(!raw)return {};
  const text=(value,fallback)=>typeof value==='string'&&friendMapJapanese.test(value)?friendMapEnglish(value)||fallback:value;
  const {release,...translated}=raw;
  for(const key of ['victory','defeat','other'])if(Array.isArray(raw[key]))
    translated[key]=raw[key].map(value=>text(value,'English translation unavailable; see the source.'));
  if(Array.isArray(raw.modifiers))translated.modifiers=raw.modifiers.map(modifier=>({...modifier,
    name:text(modifier.name??modifier.id,'Untranslated map modifier'),
    description:text(modifier.description,'English translation unavailable; see the source.')}));
  return translated;
}
function friendMapArchivedEffects(entries){
  const rows=new Map();
  for(const entry of entries)for(const {id,name,description} of entry.rules?.modifiers??[]){
    if(!id||!name)continue;
    const key=id+'|'+name,record=rows.get(key)??{id,name,values:new Set()};
    if(description)record.values.add(description);
    rows.set(key,record);
  }
  return [...rows.values()].map(({id,name,values})=>({id,name,values:[...values].sort()}))
    .sort((a,b)=>a.name.localeCompare(b.name));
}
function friendMapRules(entry){
  if(!entry)return '';
  const rules=entry.rules;
  const clean=(items)=>Array.isArray(items)?items.filter(item=>typeof item==='string'&&item.trim()).map(item=>friendMapEnglish(item)||'English translation unavailable; see the source.').filter((item,index,list)=>list.indexOf(item)===index):[];
  const strings=(items)=>'<ul>'+items.map(item=>'<li>'+e(item)+'</li>').join('')+'</ul>';
  const group=(name,body,modifier=false)=>'<div'+(modifier?' class="friend-map-rule-modifiers"':'')+'><h4>'+name+'</h4>'+body+'</div>';
  const details=[];
  const outcomes=[['Victory conditions',rules?.victory],['Defeat conditions',rules?.defeat]].map(([name,items])=>{
    const list=clean(items);
    return list.length?group(name,strings(list)):'';
  }).join('');
  if(outcomes)details.push('<div class="friend-map-rule-outcomes">'+outcomes+'</div>');
  const other=clean(rules?.other);
  if(other.length)details.push(group('Other rules',strings(other)));
  const mods=Array.isArray(rules?.modifiers)?rules.modifiers.filter(item=>item?.name||item?.description||item?.id):[];
  if(mods.length)details.push(group('Map modifiers','<ul>'+mods.map(item=>'<li><strong>'+e(friendMapEnglish(item.name)||friendMapEnglish(item.id)||'Unnamed modifier')+'</strong>'+
    (item.description?'<span>'+e(friendMapEnglish(item.description)||'English translation unavailable; see the source.')+'</span>':'')+'</li>').join('')+'</ul>',true));
  return '<section class="friend-map-rules" aria-labelledby="friend-map-rules-title">'+
    '<div class="friend-map-rules-head"><h3 id="friend-map-rules-title">Map Rules</h3><span>Friend PvP · '+(rules?.status==='Verified'?'Source verified':'Not extracted')+'</span></div>'+
    (details.length?'<div class="friend-map-rules-grid">'+details.join('')+'</div>':
      '<p>'+ (rules?.status==='Verified'?'No rule details were listed for this entry in the source.':'Rule details have not been extracted for this exact entry.')+'</p>')+'</section>';
}
function friendMapTerrainPreview(layout){
  const lines=layout?.elevations??[], width=Number(layout?.width);
  if(!lines.length||!width)return '';
  const nums=lines.flat().filter(Number.isFinite), low=nums.length?Math.min(...nums):0, high=nums.length?Math.max(...nums):0;
  const blocked=new Set((layout.blocked_tiles??[]).map(tile=>tile.x+','+tile.y));
  const cells=Array.from({length:6},()=>[]);
  for(let y=0;y<lines.length;y++)for(let x=0;x<width;x++){
    const n=lines[y]?.[x];
    if(blocked.has((x+1)+','+(y+1)))cells[5].push('M'+x+' '+y+'h1v1h-1z');
    else if(Number.isFinite(n))cells[high>low?Math.round((n-low)*4/(high-low)):0].push('M'+x+' '+y+'h1v1h-1z');
  }
  const colors=['#988261','#b69b70','#c3a478','#d0b58e','#f4d795','#845953'];
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+width+' '+lines.length+'" preserveAspectRatio="xMidYMid meet">'+
    cells.map((path,i)=>path.length?'<path fill="'+colors[i]+'" d="'+path.join('')+'"/>':'').join('')+'</svg>';
}
function friendMapDimensions(layout){
  const w=Number(layout?.width), h=Number(layout?.rows||layout?.elevations?.length);
  return w&&h?w+' × '+h:'';
}
function friendMapCatalog(source){
  const terrain=new Map((source.terrain??[]).map(row=>[row.terrain_id,row]));
  const grids=new Map((source.grids??[]).map(row=>[row.grid_id,row]));
  const repeated=new Map(),groups=new Map();
  const entries=(source.entries??[]).map((row,index)=>{
    const family=String(row.family_name||row.family||row.map_name||row.name||'Unnamed map');
    const short=String(row.quest_id||String(row.source??'').replace(/\?.*$/,'').replace(/\/$/,'').split('/').at(-1)||'entry-'+(index+1));
    const n=(repeated.get(short)||0)+1;repeated.set(short,n);
    const key=n===1?short:short+'~'+n;
    const grid=grids.get(row.grid_id),terrainId=grid?.terrain_id||row.terrain_id;
    // Terrain equality is a source fingerprint, never a guess based on the name.
    // Entries still missing geometry may share a name, but not a verified terrain group.
    const verified=Boolean(grid&&terrain.has(terrainId));
    const group=verified?'terrain:'+terrainId:'pending-name:'+family;
    const entry={...row,key,short,family,group,verified};
    if(!groups.has(group))groups.set(group,[]);
    groups.get(group).push(entry);
    return entry;
  });
  const availability=entry=>entry.verified;
  return {terrain,grids,groups,entries,availability};
}
function friendMapURL(raw){
  try{
    const url=new URL(raw);
    return url.protocol==='https:'&&['wotv-calc.com','www.wotv-calc.com'].includes(url.hostname)?url.href:'';
  }catch{return '';}
}
// Orthographic terrain sketch: vertices come from the source heights. Only
// faces exposed toward the viewer are drawn; no scenery or geometry is invented.
function friendMapAngledTerrain(layout,grid){
  const tiles=[], elevations=layout?.elevations??[];
  for(let y=0;y<elevations.length;y++){
    for(let x=0;x<(elevations[y]?.length??0);x++){
      const z=elevations[y][x];
      if(Number.isFinite(z))tiles.push({x,y,z});
    }
  }
  if(!tiles.length)return '';
  const key=(x,y)=>x+','+y;
  const values=new Map(tiles.map(({x,y,z})=>[key(x,y),z]));
  const low=Math.min(...tiles.map(tile=>tile.z)),high=Math.max(...tiles.map(tile=>tile.z));
  const base=low-1.15;
  const blocked=new Set((layout.blocked_tiles??[]).map(tile=>key(tile.x-1,tile.y-1)));
  const markers=new Map();
  for(const marker of grid?.spawn_markers??[]){
    const label=String(marker.label??'');
    if(!/^[PE][1-9]\d*$/.test(label))continue;
    const at=key(marker.x-1,marker.y-1);
    if(!markers.has(at))markers.set(at,[]);
    markers.get(at).push(label);
  }
  const colors=['#526e7d','#63816b','#968765','#b68b5f','#d3ae68'];
  const shadesX=['#30444e','#405447','#62533e','#795239','#896a3d'];
  const shadesY=['#3c535d','#4d6550','#766346','#8e6847','#9f7a43'];
  const project=(x,y,z)=>[22*(x-y),12*(x+y)-(z-base)*8.5];
  const extent=[];
  const round=n=>Number(n.toFixed(2));
  function polygon(points,fill,cls){
    extent.push(...points);
    return '<polygon class="'+cls+'" points="'+points.map(point=>point.map(round).join(',')).join(' ')+'" fill="'+fill+'"/>';
  }
  const surface=[];
  for(const {x,y,z} of tiles.sort((a,b)=>(a.x+a.y)-(b.x+b.y)||a.x-b.x)){
    const at=key(x,y), tier=high>low?Math.round((z-low)*4/(high-low)):0;
    const [a,b,c,d]=[project(x,y,z),project(x+1,y,z),project(x+1,y+1,z),project(x,y+1,z)];
    const east=values.get(key(x+1,y))??base,south=values.get(key(x,y+1))??base;
    let faces='';
    if(east<z)faces+=polygon([b,c,project(x+1,y+1,east),project(x+1,y,east)],shadesX[tier],'friend-map-iso-wall');
    if(south<z)faces+=polygon([d,c,project(x+1,y+1,south),project(x,y+1,south)],shadesY[tier],'friend-map-iso-wall');
    const unavailable=blocked.has(at), ownMarkers=markers.get(at)??[];
    const player=ownMarkers.some(label=>label.startsWith('P')),opponent=ownMarkers.some(label=>label.startsWith('E'));
    const startText=[player?'Player start':'',opponent?'Opponent start':''].filter(Boolean).join(' / ');
    const description='Column '+(x+1)+', row '+(y+1)+' · elevation '+z+(unavailable?' · blocked':'')+(startText?' · '+startText:'');
    const top=polygon([a,b,c,d],unavailable?'url(#friend-map-terrain-blocked)':colors[tier],'friend-map-iso-top');
    const center=project(x+.5,y+.5,z);
    const inset=scale=>[a,b,c,d].map(([px,py])=>[center[0]+(px-center[0])*scale,center[1]+(py-center[1])*scale]);
    const outline=(side,outer,inner)=>polygon(inset(outer),'none','friend-map-iso-spawn-'+side+' friend-map-iso-start-outer')+
      polygon(inset(inner),'none','friend-map-iso-spawn-'+side+' friend-map-iso-start-inner');
    const markerSvg=unavailable?'':(player?outline('p',.94,.8):'')+
      (opponent?(player?outline('e',.68,.54):outline('e',.94,.8)):'');
    surface.push('<g data-terrain-tile="'+(x+1)+','+(y+1)+'" data-height="'+z+'"><title>'+e(description)+'</title>'+faces+top+markerSvg+'</g>');
  }
  const xs=extent.map(point=>point[0]),ys=extent.map(point=>point[1]);
  const left=Math.min(...xs)-14,top=Math.min(...ys)-14;
  const width=Math.max(...xs)-left+14,height=Math.max(...ys)-top+14;
  return '<svg class="friend-map-iso" role="img" aria-labelledby="friend-map-iso-title friend-map-iso-desc" viewBox="'+[left,top,width,height].map(round).join(' ')+'">'+
    '<title id="friend-map-iso-title">Angled battlefield terrain</title><desc id="friend-map-iso-desc">A data-based view of elevation steps, blocked panels and starting positions. It does not depict the original scenery.</desc>'+
    '<defs><pattern id="friend-map-terrain-blocked" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(40)"><rect width="5" height="5" fill="#363e49"/><path d="M0 0V5" stroke="#ad7e7a" stroke-width="1.7"/></pattern></defs>'+
    surface.join('')+'</svg>';
}
function workshopFriendMapBrowser(url,source=workshopFriendPvpMaps()){
  const thumb=url.searchParams.get('thumb');
  if(thumb!==null){
    const layout=thumb&&thumb.length<=96?(source.terrain??[]).find(row=>row.terrain_id===thumb):null;
    const svg=layout?friendMapTerrainPreview(layout):'';
    if(!svg)return new Response('Terrain preview unavailable',{status:404});
    return new Response(svg,{headers:{'content-type':'image/svg+xml','cache-control':'public, max-age=3600','x-content-type-options':'nosniff'}});
  }
  const {terrain,grids,groups,entries,availability}=friendMapCatalog(source);
  const q=String(url.searchParams.get('q')??'').trim().slice(0,100);
  const showVariants=url.searchParams.get('variants')==='1';
  const mapTerrain=entry=>entry.verified?terrain.get(grids.get(entry.grid_id)?.terrain_id||entry.terrain_id):null;
  const sizeKey=entry=>friendMapDimensions(mapTerrain(entry)).replace(' × ','x');
  const sizeOptions=[...new Set(entries.map(sizeKey).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
  const dataOptions=[['grid','Terrain grid'],['rules','Verified rules'],['starts','Both sides’ starts'],['complete','Grid, rules & starts'],['missing','Some data missing']];
  const sizeInput=url.searchParams.get('size');
  const size=sizeOptions.includes(sizeInput)?sizeInput:'';
  const dataInput=url.searchParams.get('data');
  const data=dataOptions.some(([key])=>key===dataInput)?dataInput:'';
  const dataMatches=entry=>{
    const hasGrid=availability(entry),hasRules=entry.rules?.status==='Verified';
    const markers=grids.get(entry.grid_id)?.spawn_markers??[];
    const hasStarts=hasGrid&&markers.some(marker=>/^P[1-9]\d*$/.test(marker.label))&&markers.some(marker=>/^E[1-9]\d*$/.test(marker.label));
    return {'':true,grid:hasGrid,rules:hasRules,starts:hasStarts,complete:hasGrid&&hasRules&&hasStarts,missing:!hasGrid||!hasRules||!hasStarts}[data];
  };
  const filtered=Boolean(q||size||data);
  const matches=(entry)=>{
    if((size&&sizeKey(entry)!==size)||!dataMatches(entry))return false;
    const search=friendMapKey([entry.name,entry.display_name,entry.japanese_name,entry.family,entry.quest_id,entry.source].filter(Boolean).join(' '));
    return friendMapKey(q).split(/\s+/).filter(Boolean).every(term=>search.includes(term));
  };
  const matching=entries.filter(matches);
  const sortName=(a,b)=>friendMapEntryTitle(a.entry).primary.localeCompare(friendMapEntryTitle(b.entry).primary,'en')||a.order-b.order;
  const searchResults=showVariants?matching.map((entry,order)=>({entry,count:1,name:entry.name,order})):
    [...groups.values()].flatMap((variants,order)=>{
      const filtered=variants.filter(matches);if(!filtered.length)return [];
      const entry=filtered.find(row=>String(row.name).includes(' - '))??filtered[0];
      return [{entry,count:variants.length,name:entry.family,order}];
    });
  searchResults.sort(sortName);
  const requested=url.searchParams.get('map');
  const handoffOrigin=url.searchParams.get('from');
  const exactHandoff=handoffOrigin==='map-scenario';
  const pinnedHandoff=handoffOrigin==='formation';
  const preserveHandoff=exactHandoff||pinnedHandoff;
  const active=entries.find(entry=>entry.key===requested)??(exactHandoff?null:filtered?searchResults.find(row=>availability(row.entry))?.entry||searchResults[0]?.entry:entries.find(availability)??searchResults[0]?.entry);
  const alternatives=groups.get(active?.group)??[];
  const ident=friendMapEntryTitle;
  const identity=ident(active);
  const aliasNames=alternatives.flatMap(row=>[friendMapEnglish(row.name),friendMapEnglish(row.display_name)]);
  const aliases=[...new Set(aliasNames)].filter(name=>name&&friendMapKey(name)!==friendMapKey(identity.primary)&&name!==friendMapEnglish(active?.family));
  const chosenGrid=grids.get(active?.grid_id);
  const layoutData=terrain.get(chosenGrid?.terrain_id||active?.terrain_id);
  const hidden=(name,value)=>value?'<input type="hidden" name="'+e(name)+'" value="'+e(value)+'">':'';
  const mapURL=(current=active?.key)=>{
    const values=new URLSearchParams();
    if(preserveHandoff)values.set('from',handoffOrigin);
    if(q)values.set('q',q);
    if(showVariants)values.set('variants','1');
    if(size)values.set('size',size);
    if(data)values.set('data',data);
    if(current)values.set('map',current);
    return friendMapPath+(values.size?'?'+values:'');
  };
  const terrainBadge=dims=>dims?'<span class="friend-map-size" role="group" aria-label="Terrain size: '+e(dims)+'">'+e(dims)+'</span>':'';
  // Map controls borrow the board's own visual vocabulary, while leaving the
  // original labels and native form controls intact for AT and keyboard users.
  const filterIcons={
    search:'<circle cx="6.7" cy="6.7" r="3.7"/><path d="m9.4 9.4 3.2 3.2"/>',
    grid:'<path d="M7 2 13 5.5 7 9 1 5.5zM1 8.2l6 3.5 6-3.5M1 10.6 7 14l6-3.4"/>',
    size:'<path d="M2 2h10v10H2zM2 7h10M7 2v10"/>',
    rules:'<path d="M3 2h8v11H3zM5 5h4M5 7.5h4M5 10h2.5"/>',
    starts:'<path class="friend-map-filter-player" d="M1.5 3h4.5v6H1.5zm2.25 6v3"/><path class="friend-map-filter-opponent" d="M8 3h4.5v6H8zm2.25 6v3"/>',
  };
  const filterIcon=kind=>'<svg class="friend-map-filter-icon" aria-hidden="true" focusable="false" viewBox="0 0 14 15" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round">'+filterIcons[kind]+'</svg>';
  const caption=(label,icon)=>'<span class="friend-map-filter-caption">'+filterIcon(icon)+e(label)+'</span>';
  const filterSelect=(name,label,value,options,icon)=>'<label>'+caption(label,icon)+'<select name="'+e(name)+'" aria-label="'+e(label)+'" data-friend-map-picker="'+(name==='data'?'buttons':'search')+'">'+
    options.map(([key,text])=>'<option value="'+e(key)+'"'+(key===value?' selected':'')+'>'+e(text)+'</option>').join('')+'</select></label>';
  const summary=searchResults.length?searchResults.length+(showVariants?(searchResults.length===1?' entry':' entries'):(searchResults.length===1?' map group':' map groups')):'No matching maps';
  const results=(searchResults.length?'<ul class="friend-map-list">'+searchResults.map(({entry,count,name})=>{
      const current=showVariants?active?.key===entry.key:active?.group===entry.group;
      const identity=ident(entry);
      const localTerrain=mapTerrain(entry);
      const dims=friendMapDimensions(localTerrain);
      const meta=[showVariants?entry.key:count+' '+(count===1?'entry':'variants'),localTerrain?'':'Grid not extracted'].filter(Boolean);
      const thumbnail=localTerrain?'<span class="friend-map-portrait"><img class="friend-map-preview" alt="" decoding="async" loading="lazy" width="45" height="41" src="'+
        e(friendMapPath+'?'+new URLSearchParams({thumb:localTerrain.terrain_id}))+'">'+terrainBadge(dims)+'</span>':'';
      return '<li><a href="'+e(mapURL(entry.key))+'#friend-map-detail"'+(current?' aria-current="true"':'')+'>'+
        '<span class="friend-map-list-identity"><span class="friend-map-list-title"><strong>'+e(identity.primary||name)+'</strong></span>'+
        '<small>'+e(meta.join(' · '))+'</small></span>'+thumbnail+'</a></li>';
    }).join('')+'</ul>':'');
  if(url.searchParams.get('view')==='filter-results')return json({html:results,summary});
  const listing='<section class="friend-map-panel friend-map-catalog" id="friend-map-list" aria-labelledby="friend-map-list-title"><div class="friend-map-catalog-controls"><h2 id="friend-map-list-title">1. Choose a map</h2>'+
    '<form class="friend-map-filter" action="'+friendMapPath+'#friend-map-list" method="get" role="search" aria-label="Filter maps" data-live-panel="map-results">'+
    hidden('map',active?.key)+hidden('from',preserveHandoff?handoffOrigin:'')+
    '<label class="friend-map-filter-search">'+caption('Map name','search')+'<input name="q" type="search" maxlength="100" value="'+e(q)+'" placeholder="Find a map"></label>'+
    '<details class="friend-map-filter-disclosure" data-map-filter-disclosure open><summary>Filters</summary><div class="friend-map-filter-facets">'+filterSelect('size','Size',size,[['','Any size'],...sizeOptions.map(key=>[key,key.replace('x',' × ')])],'size')+
    filterSelect('data','Data',data,[['','Any data'],...dataOptions],({grid:'grid',starts:'starts',rules:'rules'})[data]||'rules')+'</div>'+
    '<div class="friend-map-filter-actions"><label class="friend-map-check"><input name="variants" value="1" type="checkbox"'+(showVariants?' checked':'')+'> '+caption('Show variants','starts')+'</label></div></details><div class="friend-map-filter-actions friend-map-filter-command">'+
    livePanelSubmit('Filter')+'<a data-live-clear'+(filtered||showVariants?'':' hidden')+' href="'+e(friendMapPath+(active||preserveHandoff?'?'+new URLSearchParams({...(active?{map:active.key}:{}),...(preserveHandoff?{from:handoffOrigin}:{})}):'')+'#friend-map-list')+'">Clear filters</a></div></form>'+
    '<p class="friend-map-result-count" id="map-results-count" role="status">'+summary+'</p></div><div id="map-results" class="friend-map-results-scroll" tabindex="0" role="region" aria-label="Map results">'+
    results+'</div></section>';
  const label=identity.primary||'No map selected';
  const labParams=new URLSearchParams();
  if(active&&requested===active.key)labParams.set('map',active.key);
  if(exactHandoff)labParams.set('from','map-scenario');
  else if(pinnedHandoff)labParams.set('from','formation');
  const nextLab='/matchup-lab'+(labParams.size?'?'+labParams:'');
  const variants=active?'<form class="friend-map-variant" action="'+friendMapPath+'#friend-map-detail" method="get">'+
    [['q',q],['variants',showVariants?'1':''],['size',size],['data',data],['from',preserveHandoff?handoffOrigin:'']].map(([key,value])=>'<input type="hidden" name="'+key+'" value="'+e(value)+'" data-live-mirror="map-results">').join('')+
    '<label>Starting-position variant <select name="map" aria-label="Starting-position variant" data-friend-map-picker="adaptive" data-friend-map-submit>'+alternatives.map((row,i)=>{
      const alternateTitle=ident(row).primary;
      return '<option value="'+e(row.key)+'"'+(row.key===active.key?' selected':'')+'>'+
        e((i+1)+' / '+alternatives.length+(friendMapKey(alternateTitle)!==friendMapKey(identity.primary)?' · '+alternateTitle:'')+
          (availability(row)?'':' · Grid not extracted'))+'</option>';
    }).join('')+
    '</select></label><noscript><button class="button client-enamel" type="submit">Open variant</button></noscript></form>':'';
  const dimensions=friendMapDimensions(layoutData);
  const terrainView=layoutData&&chosenGrid?friendMapAngledTerrain(layoutData,chosenGrid):'';
  const terrainModel=terrainView?{terrainId:layoutData.terrain_id,elevations:layoutData.elevations,width:layoutData.width,
    blockedTiles:layoutData.blocked_tiles??[],tileAttributes:layoutData.tile_attributes??[],starts:chosenGrid.spawn_markers??[]}:null;
  const archivedSource=/^https:\/\/wotv-calc\.com\/JP\/quests\/[a-z0-9-]+$/i.test(active?.source??'')?active.source:'';
  const details='<section class="friend-map-panel friend-map-detail" id="friend-map-detail" aria-labelledby="friend-map-detail-title">'+
    '<div class="friend-map-detail-head"><h2 id="friend-map-detail-title">'+e(label)+'</h2>'+
    (archivedSource?'<a class="wiki-link friend-map-archive-link" href="'+e(archivedSource)+'">WOTV-CALC source</a>':'')+'</div>'+variants+
    (requested===active?.key?'<p class="friend-map-next-step"><a class="wiki-link" href="'+e(nextLab)+'">2. Choose formations for this map</a></p>':'')+
    (layoutData&&chosenGrid?'<section class="friend-map-board-panel" id="friend-map-board" aria-labelledby="friend-map-board-title">'+
      '<h3 class="report-visually-hidden" id="friend-map-board-title">Battlefield</h3>'+
      '<div class="friend-map-legend" role="group" aria-label="Map legend"><span>Elevation: <i class="friend-map-height-key" aria-hidden="true"></i> Low → high (point at a tile for its height)</span><span><i class="friend-map-start-key friend-map-start-key-player" aria-hidden="true"></i> Player start</span><span><i class="friend-map-start-key friend-map-start-key-opponent" aria-hidden="true"></i> Opponent start</span><span>× Blocked · – Blank / inaccessible</span></div>'+
      '<div class="friend-map-placement-stage"><aside class="friend-map-side-tray" data-friend-map-side-tray="a" aria-label="Player portraits" hidden></aside>'+
      '<div class="friend-map-placement-surface">'+
      (terrainView?'<figure class="friend-map-view friend-map-terrain-view" id="friend-map-terrain-view" data-friend-map-terrain-model="'+e(JSON.stringify(terrainModel))+'">'+
        '<div data-map-terrain-surface tabindex="0" role="region" aria-label="Battlefield terrain" aria-describedby="map-setup-camera-shortcuts">'+terrainView+'</div>'+
        '<div class="friend-map-terrain-toolbar map-turn-map-controls" role="group" aria-label="Battlefield camera">'+
        '<span class="friend-map-camera-spacer" aria-hidden="true"></span><div class="map-turn-iso-angle">'+
        '<button type="button" class="map-turn-camera-arrow" data-map-turn-rotate="-1" data-map-terrain-rotate="-1" aria-label="Rotate terrain left">↶</button>'+
        '<div class="map-turn-camera-track"><button type="button" class="map-turn-camera-reset" data-map-terrain-reset aria-label="Reset map view"><span class="map-turn-camera-eye" aria-hidden="true"></span></button><span class="map-turn-angle-note" data-map-terrain-angle role="status">View 1 of 4</span></div>'+
        '<button type="button" class="map-turn-camera-arrow" data-map-terrain-rotate="1" aria-label="Rotate terrain right">↷</button></div>'+
        '<button type="button" class="map-turn-camera-perspective" data-map-terrain-overhead aria-pressed="false">Top-down</button></div>'+
        '<span id="map-setup-camera-shortcuts" class="report-visually-hidden">Use plus, minus, WASD, or arrow keys to rotate.</span><figcaption>'+terrainBadge(dimensions)+'<span>Terrain sketch from the map’s height data. Drag a portrait or select a unit and tap a starting tile.</span></figcaption></figure>':'')+
      '</div><aside class="friend-map-side-tray" data-friend-map-side-tray="b" aria-label="Opponent portraits" hidden></aside></div>'+
      '<p class="friend-map-board-feedback" data-map-placement-feedback hidden></p>'+
      '<section class="friend-map-launch-dock" data-map-turn-launch aria-labelledby="map-turn-title">'+
      '<div><h3 id="map-turn-title">Turn Simulator</h3><p data-map-turn-mode hidden></p><p id="map-turn-launch-status" role="status">Open two saved formations in Matchup Lab, then choose Open in Map Browser.</p></div>'+
      '<div class="friend-map-launch-actions"><button class="button client-enamel" type="button" data-map-scenario-open>Open scenario file</button><input type="file" accept=".json,application/json" data-map-scenario-file hidden><a class="wiki-link" href="'+e(nextLab)+'">Open Matchup Lab</a><a class="wiki-link" href="/map-browser/replay">Open replay</a><button class="button client-enamel" type="button" data-map-turn-start aria-label="Simulate turns" aria-describedby="map-turn-launch-status" disabled hidden>Simulate turns</button></div>'+
      '<details class="friend-map-benchmarks" data-map-benchmarks hidden><summary>Saved benchmarks</summary><div data-map-benchmark-list></div></details></section></section>'+
      '<details class="friend-map-setup" id="friend-map-setup"><summary>Formation setup and placement menus</summary>'+
      '<section class="friend-map-placement" data-friend-map-placement="'+e(active.key)+'" hidden></section></details>':

      '<p class="friend-map-empty">'+(active?'This quest entry is cataloged, but its elevation and initial positions have not been extracted.':'Select a map to inspect its variants.')+'</p>')+friendMapRules(active)+'<p class="friend-map-quick"><a class="wiki-link" href="#friend-map-list">Back to map list</a></p></section>';
  const covered=entries.filter(availability).length;
  return layout('Map Browser','<div class="canvas client-frame friend-map-browser"><header class="client-titlebar"><h1>'+
    'Map Browser</h1><p class="friend-map-subtitle">The first move starts before turn one: read the terrain, place your team, and play out your opening.</p></header><script defer src="/map-browser.v4.js?catalog-pickers=1"></script><script type="module" src="/map-turn-launch.v92.js?forecast-context=2"></script><script type="module" src="/map-terrain-view.v5.js"></script><script type="module" src="/map-browser-placement.v7.js"></script><div class="friend-map-body">'+
    '<div class="friend-map-workspace">'+listing+details+'</div>'+
    (layoutData&&chosenGrid?'<section class="friend-map-panel" data-map-turn-panel data-map-key="'+e(active.key)+'" data-map-release="'+e(workshopReleaseVersion)+'" data-map-name="'+e(label)+'" data-map-rules="'+e(JSON.stringify(friendMapSimulatorRules(active.rules)))+'" data-map-effect-catalog="'+e(JSON.stringify(friendMapArchivedEffects(source.entries)))+'" tabindex="-1" hidden></section>':'')+
    '<section class="friend-map-panel friend-map-intro" aria-label="About these maps">'+
    '<p class="friend-map-intro-source">Competitive map status is unconfirmed.</p>'+
    (aliases.length?'<p class="friend-map-aliases">Also listed as '+e(aliases.join(' · '))+'</p>':'')+
    '<p class="friend-map-intro-counts">'+entries.length+' source entries · '+covered+' with extracted grids · '+terrain.size+' verified terrain layouts'+(source.coverage?.verified_rules?' · '+source.coverage.verified_rules+' with verified rules':'')+'</p>'+
    '<details class="friend-map-group-help"><summary>How maps are grouped</summary><p>Identical terrain is grouped, even under different names. Show variants lists every source entry, including different starting positions.</p></details></section>'+
    '</div></div>',friendMapPath,200,true);
}

function workshopMapReplay(){
  return layout('Battle Replay','<article class="canvas client-frame friend-map-panel workshop-replay" data-workshop-replay>'+
    '<header class="client-titlebar"><h1>Battle Replay</h1></header>'+
    '<p>Open a sandbox replay to step through recorded turns. No recalculation and no upload.</p>'+
    '<div class="workshop-replay-controls"><a class="wiki-link" href="/map-browser">Back to Map Browser</a>'+
      '<label>Open replay JSON <input type="file" accept=".json,application/json"></label></div>'+
    '<p role="status" data-replay-status></p>'+
    '<div data-replay-output hidden><h2 tabindex="-1"></h2>'+
      '<div class="workshop-replay-controls"><button type="button" class="button client-enamel" data-replay-prev>Previous</button>'+
      '<label>Step <input type="range" min="0" max="0" value="0"></label>'+
      '<button type="button" class="button client-enamel" data-replay-next>Next</button></div>'+
      '<p data-replay-moment aria-live="polite"></p>'+
      '<div class="map-turn-camera-board" data-replay-board aria-label="Recorded battlefield"></div>'+
      '<div class="workshop-replay-controls" aria-label="Replay camera"><button type="button" class="button client-enamel" data-replay-left>Rotate left</button>'+
      '<button type="button" class="button client-enamel" data-replay-overhead aria-pressed="false">Top-down</button>'+
      '<button type="button" class="button client-enamel" data-replay-right>Rotate right</button></div>'+
      '<div class="workshop-replay-units" data-replay-units></div>'+
      '<details class="map-turn-notes"><summary>Events through this step</summary><ol data-replay-events></ol></details></div>'+
    '<script type="module" src="/map-turn-replay-ui.v1.js"></script></article>','/map-browser',200,true);
}
