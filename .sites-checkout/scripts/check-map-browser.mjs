import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const raw=await readFile('dist/server/index.js','utf8');
const source=raw+'\nexport {workshopFriendMapBrowser};';
const {default:worker,workshopFriendMapBrowser:render}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const data=JSON.parse(await readFile('worker/friend-pvp-maps.json','utf8'));
const route='/map-browser';
const tournamentReference=/\bWBEL\b|wbel_status|War of the Visions(?: Battle)? Elite League/i;
const get=async path=>{
  const result=await worker.fetch(new Request('https://workshop.test'+path),{});
  assert.equal(result.status,200,path);
  const text=await result.text();
  // WBEL is a global navigation entry, not an approval label for any map.
  if(result.headers.get('content-type')?.includes('text/html'))assert.doesNotMatch(text.replace(/<a href="\/wbel"[^>]*>[\s\S]*?<\/a>/g,''),tournamentReference,path);
  return text;
};
const region=(html,name)=>html.match(new RegExp('id="'+name+'"[^>]*>([\\s\\S]*?)</section>'))?.[1]??'';
const list=(html)=>region(html,'friend-map-list');
const markup=html=>html.match(/data-friend-map-terrain-model="([^"]+)"/)?.[1]??'';
const model=html=>markup(html)?JSON.parse(markup(html).replaceAll('&quot;','"').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&')):null;
const hrefKeys=html=>[...list(html).matchAll(/href="([^"]+)#friend-map-detail"/g)].map(match=>new URL(match[1].replaceAll('&amp;','&'),'https://workshop.test').searchParams.get('map'));
const value=html=>model(html)?.terrainId;
const wrap=(params)=>new URL(route+params,'https://workshop.test');
assert.equal(data.entries.length,data.coverage.index_entries);
assert.equal(data.grids.length,data.coverage.distinct_elevation_and_spawn_grids);
assert.equal(data.terrain.length,data.coverage.distinct_elevation_layouts);
const home=await get(route);
assert.match(home,/<a href="\/map-browser" aria-current="page"/);
const referenceLinks=[...home.match(/<span class="player-nav-label">Reference<\/span>([\s\S]*?)<\/div>/)?.[1].matchAll(/<a href="([^"]+)"/g)??[]].map(match=>match[1]);
assert.deepEqual(referenceLinks.slice(0,2),['/units','/map-browser'],'Map Browser sits directly below Unit Browser in Reference');
assert.match(home,/<h1>Map Browser<\/h1>/);
assert.match(home,/<h3 id="map-turn-title">Turn Simulator<\/h3>/);
assert.doesNotMatch(home,/<h3 id="map-turn-title">[^<]*<small>/);
assert.match(list(home),/class="friend-map-filter-search"><span class="friend-map-filter-caption"><svg[^>]*aria-hidden="true"[^>]*>[\s\S]*?Map name<\/span><input name="q"/);
assert.match(list(home),/class="friend-map-filter-facets"[\s\S]*?Size<\/span><select name="size"[\s\S]*?Data<\/span><select name="data"/);
assert.match(home,/Competitive map status is unconfirmed\./);
assert.match(home,/<h1>Map Browser<\/h1><p class="friend-map-subtitle">The first move starts before turn one: read the terrain, place your team, and play out your opening\.<\/p>/);
assert.ok(home.indexOf('class="friend-map-intro-source"')>home.indexOf('class="friend-map-workspace"'));
assert.match(list(home),/class="friend-map-results-scroll" tabindex="0" role="region" aria-label="Map results"/);
assert.match(list(home),/class="friend-map-filter-actions"><label[^>]*>[\s\S]*?Show variants<\/span><\/label><button[^>]*data-live-submit hidden>Retry<\/button><noscript><button[^>]*>Filter<\/button><\/noscript>/);
assert.doesNotMatch(home,/lang="ja"|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u);
assert.doesNotMatch(home,/<header[^>]*friend-map-intro/,'The overview must not inherit the fixed-height global header');
assert.doesNotMatch(home,/>Selected map<|>Find a map<|aria-label="Map Browser shortcuts"/);
assert.match(home,/<h3 class="report-visually-hidden" id="friend-map-board-title">Battlefield<\/h3>/);
assert.doesNotMatch(home,/>Placement menus ↓</);
const detailHead=home.match(/class="friend-map-detail-head">([\s\S]*?)<\/div>/)?.[1]||'';
assert.match(detailHead,/<h2 id="friend-map-detail-title">[^<]+<\/h2>/);
assert.doesNotMatch(detailHead,/Terrain size:/);
assert.match(home,/<div data-map-terrain-surface[^>]*><svg[\s\S]*?<\/svg><\/div>[\s\S]*?<figcaption><span class="friend-map-size"/);
assert.match(home,/<details class="friend-map-group-help">/);
assert.match(list(home),/Ancient Ruins I<\/strong>[^<]*(?:(?!<\/li>)[\s\S])*?<span class="friend-map-portrait"><img[^>]+><span class="friend-map-size" role="group" aria-label="Terrain size: 14 × 12">14 × 12<\/span>/);
assert.match(list(home),/Ancient Ruins I<\/strong>[^<]*(?:(?!<\/li>)[\s\S])*?<span class="friend-map-portrait"><img[^>]+><span class="friend-map-size" role="group" aria-label="Terrain size: 11 × 11">11 × 11<\/span>/);
assert.doesNotMatch(home,/Guild War/);
assert.match(home,new RegExp(data.entries.length+' source entries · '+data.coverage.extracted_entries+' with extracted grids'));
assert.ok(model(home).elevations.length);
assert.doesNotMatch(home,/class="friend-map-grid"|>Placement grid</);
const boardAt=home.indexOf('id="friend-map-board"'), setupAt=home.indexOf('id="friend-map-setup"');
assert.ok(boardAt>=0&&boardAt<home.indexOf('id="friend-map-terrain-view"')&&home.indexOf('id="friend-map-terrain-view"')<setupAt);
assert.ok(home.indexOf('data-friend-map-side-tray="a"')<home.indexOf('id="friend-map-terrain-view"'));
assert.ok(home.indexOf('id="friend-map-terrain-view"')<home.indexOf('data-friend-map-side-tray="b"'));
assert.ok(home.indexOf('data-friend-map-side-tray="b"')<home.indexOf('data-map-turn-launch'));
assert.ok(home.indexOf('data-map-turn-launch')<setupAt&&setupAt<home.indexOf('data-friend-map-placement'));
assert.match(home,/aria-label="Simulate turns"[^>]*>Simulate turns<\/button>/);
assert.ok(Number.isFinite(model(home).width));
const mapCss=await get('/archive.terrain-first-v1.css');
assert.match(mapCss,/friend-map-iso-cell\.friend-map-can-drop/);
assert.match(home,/<noscript><button[^>]*>Open variant/);
assert.match(list(home),/name="size" aria-label="Size" data-friend-map-picker="search"/);
assert.match(list(home),/name="data" aria-label="Data" data-friend-map-picker="buttons"/);
assert.match(home,/name="map" aria-label="Starting-position variant" data-friend-map-picker="adaptive" data-friend-map-submit/);
assert.match(mapCss,/container-name:map-hud/);
assert.match(mapCss,/friend-map-unit-label:has\(img\)>span/);
assert.match(home,/value="1" type="checkbox"> <span class="friend-map-filter-caption">[\s\S]*?Show variants/);
const expandedHome=await get(route+'?variants=1');
const all=hrefKeys(expandedHome);
assert.ok(hrefKeys(home).length>=data.terrain.length,'Full grouped catalog retains all verified terrain groups');
assert.deepEqual(hrefKeys(await get(route+'?variants=1&page=99')),all,'Legacy page URLs show all results');
assert.doesNotMatch(list(expandedHome),/aria-label="Map result pages"|name="page"|rel="next"/);
assert.doesNotMatch(list(expandedHome).split('class="friend-map-results-scroll"')[1],/<svg/,"Map results do not repeat inline thumbnail SVGs");
assert.ok(Buffer.byteLength(list(expandedHome))<430000,'Full list avoids repeating inline SVGs');
assert.match(list(expandedHome),/<img class="friend-map-preview" alt="" decoding="async" loading="lazy"[^>]*src="\/map-browser\?thumb=/);
const thumbPath=route+'?thumb='+encodeURIComponent(data.terrain[0].terrain_id);
const thumb=await worker.fetch(new Request('https://workshop.test'+thumbPath),{});
assert.equal(thumb.status,200);assert.equal(thumb.headers.get('content-type'),'image/svg+xml');
assert.match(thumb.headers.get('cache-control'),/max-age=/);
assert.match(await thumb.text(),/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"[\s\S]*<path fill=/);
assert.equal((await worker.fetch(new Request('https://workshop.test'+route+'?thumb=unknown'),{})).status,404);
assert.equal(all.length,data.entries.length,'Show variants preserves every source entry');
assert.equal(new Set(all).size,all.length,'Each source row has an exact selectable link');
const oneId='QE_PVP_FRI_0200',secondId='QE_PVP_FRI_025_6';
const a=data.entries.find(row=>row.quest_id===oneId);
const b=data.entries.find(row=>row.quest_id===secondId);
assert.ok(a&&b,'verified Archives pair present');
assert.equal(a.terrain_id,b.terrain_id);
assert.notEqual(a.grid_id,b.grid_id);
const aHtml=await get(route+'?map='+oneId),bHtml=await get(route+'?map='+secondId);
assert.equal(value(aHtml),value(bHtml));
const deploymentKey=html=>html.match(/data-friend-map-placement="([^"]+)"/)?.[1];
assert.deepEqual([deploymentKey(aHtml),deploymentKey(bHtml)],[oneId,secondId],'Same terrain must not identify or overwrite another variant’s deployments');
assert.notEqual(deploymentKey(aHtml),value(aHtml));
assert.notDeepEqual(model(aHtml).starts,model(bHtml).starts);
assert.deepEqual(model(aHtml).elevations,model(bHtml).elevations,'Spawn-only variants keep elevations');
assert.deepEqual(model(aHtml).blockedTiles,model(bHtml).blockedTiles,'Spawn-only variants keep blocked tiles');
assert.match(aHtml,new RegExp('<option value="'+oneId+'" selected>'));
assert.match(aHtml,new RegExp('<option value="'+secondId+'">'));
assert.match(bHtml,new RegExp('<option value="'+secondId+'" selected>'));
assert.ok(aHtml.includes(a.source)&&bHtml.includes(b.source),'Source deep links are exact');
assert.match(aHtml,/friend-map-iso-spawn-p/);
assert.match(aHtml,/friend-map-iso-spawn-e/);

const filteredForm=(html)=>list(html).match(/<form class="friend-map-filter"[^>]*>[\s\S]*?<\/form>/)?.[0]??'';
const controls=(html)=>[...filteredForm(html).matchAll(/<input ([^>]+)>/g)].map(match=>match[1]);
const toggled=(html,checked)=>{
  const params=new URLSearchParams();
  for(const attrs of controls(html)){
    const name=attrs.match(/(?:^| )name="([^"]+)"/)?.[1];
    const value=attrs.match(/(?:^| )value="([^"]*)"/)?.[1]??'';
    if(name&&(!attrs.includes('type="checkbox"')||checked))params.set(name,value);
  }
  return params;
};
const paged=await get(route+'?q=leonis&map='+secondId+'&page=2');
const expandedParams=toggled(paged,true);
assert.equal(expandedParams.get('map'),secondId,'Checkbox submits the currently selected exact entry');
assert.equal(expandedParams.get('q'),'leonis','Checkbox preserves search');
assert.equal(expandedParams.has('page'),false,'Legacy pagination is ignored rather than preserved');
const expanded=await get(route+'?'+expandedParams);
assert.match(expanded,new RegExp('<option value="'+secondId+'" selected>'));
assert.deepEqual(model(expanded),model(bHtml),'Expanding the catalog retains the exact selected grid');
const collapsedParams=toggled(expanded,false);
assert.equal(collapsedParams.has('variants'),false);
assert.equal(collapsedParams.get('map'),secondId);
const collapsed=await get(route+'?'+collapsedParams);
assert.deepEqual(model(collapsed),model(bHtml),'Collapsing the catalog also retains the exact grid');

const fixture={
 terrain:[
   {terrain_id:'same-terrain',width:2,rows:2,elevations:[[1,2],[null,3]],blocked_tiles:[{x:2,y:1}],tile_attributes:[{x:2,y:1,attributes:{t:'TAIL_KEEP_OUT'}}]},
   {terrain_id:'different-terrain',width:2,rows:2,elevations:[[2,2],[null,3]]}
 ],
 grids:[
   {grid_id:'first',terrain_id:'same-terrain',spawn_markers:[{label:'P1',x:1,y:1},{label:'E1',x:2,y:2}]},
   {grid_id:'second',terrain_id:'same-terrain',spawn_markers:[{label:'P1',x:1,y:1},{label:'E1',x:1,y:2}]},
   {grid_id:'different',terrain_id:'different-terrain',spawn_markers:[]}
 ],
 entries:[
   {name:'Exact Name',source:'https://wotv-calc.com/JP/quests/example-a',quest_id:'source-a',grid_id:'first'},
   {name:'Alternate Alias',source:'https://wotv-calc.com/JP/quests/example-b',quest_id:'source-b',display_name:'Translated Ridge',japanese_name:'試験坂',grid_id:'second',
    rules:{status:'Verified',victory:['Defeat £ all foes'],defeat:['Lose all allies'],modifiers:[{id:'check',name:'Frost Test',description:'All units move <2 panels.'}],release:{start:'2026-01-01',end:null},other:['Turn limit: 20']}},
   {name:'Duplicate Alias',source:'https://wotv-calc.com/JP/quests/example-b2',quest_id:'source-b',grid_id:'second'},
   {name:'Exact Name',source:'https://wotv-calc.com/JP/quests/example-c',quest_id:'source-c',grid_id:'different'},
   {name:'Exact Name',source:'https://wotv-calc.com/JP/quests/example-pending'}
 ]
};
const fixturePage=async params=>render(wrap(params),fixture).text();
const grouped=await fixturePage('?map=source-b');
assert.equal(hrefKeys(grouped).length,3,'Group verified terrain across names, keep matching names with different terrain separate, and keep unresolved entry unverified');
assert.match(grouped,/Also listed as Exact Name · Duplicate Alias/);
assert.match(grouped,/<h2 id="friend-map-detail-title">Translated Ridge<\/h2>/);
assert.doesNotMatch(grouped,/lang="ja"|試験坂/);
assert.match(grouped,/class="friend-map-preview"/);
assert.match(grouped,/<small>3 variants<\/small><\/span><span class="friend-map-portrait"><img[^>]+><span class="friend-map-size" role="group" aria-label="Terrain size: 2 × 2">2 × 2<\/span>/);
assert.match(grouped,/Map Rules/);
for(const line of ['Source verified','Victory conditions','Defeat £ all foes','Defeat conditions','Lose all allies','Other rules','Turn limit: 20','Map modifiers','Frost Test','All units move &lt;2 panels.'])assert.ok(grouped.includes(line),line);
assert.deepEqual(hrefKeys(await fixturePage('?q=translated')),['source-b'],'Translated names are searchable');
assert.deepEqual(hrefKeys(await fixturePage('?q=試験坂')),['source-b'],'Japanese names are searchable');
assert.match(grouped,/<option value="source-b~2">/);
assert.ok(model(grouped).tileAttributes.some(tile=>tile.attributes?.t==='TAIL_KEEP_OUT'));
assert.match(grouped,/elevation 2 · blocked/);
const exact=await fixturePage('?variants=1&map=source-b~2');
assert.equal(hrefKeys(exact).length,5,'Include duplicate quest IDs and identical spawns');
assert.match(exact,/Rule details have not been extracted for this exact entry/);
assert.doesNotMatch(exact.replace(/data-map-effect-catalog="[^"]*"/,''),/Frost Test/,'Rules cannot carry over between variants');
assert.match(exact,/<option value="source-b~2" selected>/);
const missing=await fixturePage('?map=example-pending');
assert.match(missing,/This quest entry is cataloged, but its elevation and initial positions have not been extracted/);
assert.equal(model(missing),null,'No fabricated terrain for unextracted entry');
assert.match(missing,/href="https:\/\/wotv-calc\.com\/JP\/quests\/example-pending"/);
const aliases=await fixturePage('?q=duplicate');
assert.equal(hrefKeys(aliases).length,1,'Search recognizes terrain aliases');
assert.match(aliases,/Exact Name · Alternate Alias · Translated Ridge/);
assert.match(await fixturePage('?q=does-not-exist'),/No matching maps/);
const facets=await fixturePage('?q=translated&size=2x2&data=complete&variants=1');
assert.deepEqual(hrefKeys(facets),['source-b'],'Search, size, rule, both-start and variant filters compose');
assert.match(facets,/name="size" value="2x2"/);
assert.match(facets,/name="data" value="complete"/);
assert.match(list(facets),/size=2x2&amp;data=complete&amp;map=source-b/);
assert.deepEqual(hrefKeys(await fixturePage('?size=2x2&data=grid&variants=1')),['source-b~2','source-a','source-c','source-b']);
assert.deepEqual(hrefKeys(await fixturePage('?data=missing&variants=1')),['source-b~2','source-a','source-c','example-pending']);

const untranslatedFixture={...fixture,entries:[{name:'未翻訳の地図',quest_id:'LOCAL_MAP',grid_id:'first',
  rules:{status:'Verified',victory:['勝利条件 - Win within 20 turns'],other:['日本語だけ'],modifiers:[{id:'AOE_RES',name:'範囲耐性 - Area Res',description:'+25'}]}}]};
const untranslated=await render(wrap('?map=LOCAL_MAP'),untranslatedFixture).text();
assert.match(untranslated,/<h2 id="friend-map-detail-title">Map LOCAL_MAP<\/h2>/);
const visibleRules=untranslated.match(/class="friend-map-rules"[^>]*>[\s\S]*?<\/section>/)?.[0]||'';
assert.match(visibleRules,/Win within 20 turns/);
assert.match(visibleRules,/English translation unavailable; see the source/);
assert.doesNotMatch(visibleRules,/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u);
const simulatorRules=JSON.parse(untranslated.match(/data-map-rules="([^"]+)"/)?.[1].replaceAll('&quot;','"'));
assert.doesNotMatch(JSON.stringify(simulatorRules),/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u);
assert.deepEqual(simulatorRules.modifiers,[{id:'AOE_RES',name:'Area Res',description:'+25'}]);

assert.equal(data.coverage.verified_rules,707);
for(const row of data.entries){
  assert.ok(row.display_name);
  assert.ok(!/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(row.display_name),row.display_name);
  assert.equal(row.rules.status,'Verified',row.quest_id);
  assert.ok(!('rules_raw' in row));
}
const ruleHtml=await get(route+'?map=QE_PVP_FRI_0118');
for(const value of ['All enemies annihilated','All allies annihilated','Nullify Quicken','At battle start','Reaction Block Chance'])assert.ok(ruleHtml.includes(value),value);
assert.match(bHtml,/data-friend-map-placement="QE_PVP_FRI_025_6" hidden/);
assert.ok(model(bHtml).starts.some(start=>/^P[1-9]\d*$/.test(start.label)));
assert.ok(model(bHtml).starts.some(start=>/^E[1-9]\d*$/.test(start.label)));
const matchup=await get('/matchup-map-handoff.v1.js');
const encode=source=>'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
const terrainProjection=await get('/map-terrain-projection.v2.js');
const placementAsset=await get('/map-browser-placement.v7.js');
const placementSource=placementAsset.replace('./matchup-map-handoff.v1.js',encode(matchup)).replace('./map-terrain-projection.v2.js',encode(terrainProjection));
const {cleanMapPlacements,mapUnitFirstName,mapPlacementTarget}=await import(encode(placementSource));
assert.equal(mapUnitFirstName('Dark Fina (TEST)'),'Fina');
for(const [full,short] of [['Little Leela the Bold','Leela'],['Oelde, King of the Lions','Oelde'],['Queen (TEST)','Queen'],['King Oelde','Oelde'],['Niv’Lu','Niv’Lu'],['2B','2B'],['The Knight','Knight']]){
  assert.equal(mapUnitFirstName(full),short,full);
}
const roster={sides:{a:{units:[{slot:1},{slot:2}]},b:{units:[{slot:1},{slot:2}]}}};
const available={a:['P1','P2'],b:['E1','E2']};
assert.deepEqual(cleanMapPlacements({a1:'P1',a2:'P1',b1:'P2',b2:'E2'},roster,available),{a1:'P1',b2:'E2'},'Prevent duplicate starts and cross-side placement');
assert.deepEqual(cleanMapPlacements({a1:'P1',b2:'E2'},roster,{a:['P2'],b:['E3']}),{},'Drop positions that are unavailable on the exact grid');
const sameTile=spawn=>['P1','E1'].includes(spawn)?'shared':spawn;
assert.equal(mapPlacementTarget('a1',['E2'],{},available,sameTile),null,'Player portrait cannot drop on Opponent starts');
assert.equal(mapPlacementTarget('b1',['E1'],{a1:'P1'},available,sameTile),null,'Two different labels on one occupied tile cannot both be used');
assert.equal(mapPlacementTarget('b1',['E1','E2'],{a1:'P1'},available,sameTile),'E2');
assert.deepEqual(cleanMapPlacements({a1:'P1',b1:'E1'},roster,available,sameTile),{a1:'P1'},'Existing conflicting coordinates are not carried forward');
assert.match(placementAsset,/new CustomEvent\('friend-map-placements-change',\{bubbles:true,detail:\{roster,placements:\{\.\.\.placements\}\}\}\)/);
class MapNode{
  constructor(tag,cls=''){
    Object.assign(this,{tag,className:cls,dataset:{},children:[],handlers:{},textContent:'',value:'',title:''});
    const values=new Set(cls.split(' ').filter(Boolean));
    this.classList={add:key=>values.add(key),remove:key=>values.delete(key),contains:key=>values.has(key)||this.className.split(' ').includes(key),toggle:(key,yes)=>yes?values.add(key):values.delete(key)};
  }
  setAttribute(key,value){this[key]=value;}
  setPointerCapture(id){this.captured=id;}
  addEventListener(type,callback){(this.handlers[type]??=[]).push(callback);}
  fire(type,fields={}){
    const event={...fields,preventDefault(){event.defaultPrevented=true;},stopPropagation(){}};
    for(const f of this.handlers[type]??[])f(event);
    return event;
  }
  dispatchEvent(event){events.push(event);}
  append(...children){for(const child of children){child.parentElement=this;this.children.push(child);}}
  replaceChildren(...children){this.children=[];this.append(...children);}
  remove(){this.parentElement?.children.splice(this.parentElement.children.indexOf(this),1);}
  get options(){return this.children.filter(child=>child.tag==='option');}
  match(selector){
    return selector.split(',').some(rule=>{
      if(rule.startsWith('.'))return this.classList.contains(rule.slice(1))||this.className.split(' ').includes(rule.slice(1));
      const attr=rule.match(/^\[data-([^="]+)(?:="([^"]+)")?\]$/);
      if(attr){
        const prop=attr[1].replace(/-([a-z])/g,(_,char)=>char.toUpperCase());
        return prop in this.dataset&&(attr[2]===undefined||this.dataset[prop]===attr[2]);
      }
      return rule===this.tag;
    });
  }
  closest(selector){return this.match(selector)?this:this.parentElement?.closest(selector);}
  querySelectorAll(selector){return this.children.flatMap(child=>[...(child.match(selector)?[child]:[]),...child.querySelectorAll(selector)]);}
  querySelector(selector){return this.querySelectorAll(selector)[0];}
  contains(child){return child===this||this.children.some(node=>node.contains(child));}
}
const events=[],fixtureRoot=new MapNode('div'),fixturePlacement=new MapNode('section');
fixturePlacement.dataset.friendMapPlacement='variant-fixture';
const fixtureTrays=new Map(['a','b'].map(side=>{const tray=new MapNode('aside');tray.dataset.friendMapSideTray=side;return [side,tray];}));
const fixtureTerrain=new MapNode('figure');
fixtureTerrain.dataset.friendMapTerrainModel=JSON.stringify({
  width:4,elevations:[[1,1,1,1]],blockedTiles:[{x:3,y:1}],
  starts:['P1','P2','P3','E1'].map((label,i)=>({x:i+1,y:1,label}))
});
fixtureRoot.append(fixturePlacement,fixtureTrays.get('a'),fixtureTerrain,fixtureTrays.get('b'));
const terrainCells={};
for(const [i,id] of ['P1','P2','P3','E1'].entries()){
  const face=new MapNode('g');face.dataset.terrainTile=(i+1)+',1';terrainCells[id]=face;fixtureTerrain.append(face);
}
const fixtureHandoff={v:1,mode:'4',sides:{a:{name:'A',units:[{id:'bartz',slot:1,name:'Bartz'},{id:'hyoh',slot:2,name:'Hyoh'}]},b:{name:'B',units:[{id:'raph',slot:1,name:'Raph'}]}}};
const savedPlacement=new Map([['visions-workshop:matchup-map-handoff:v1',JSON.stringify(fixtureHandoff)]]);
let pointOver=null;
globalThis.document={createElement:tag=>new MapNode(tag),querySelector:selector=>fixtureRoot.querySelector(selector),elementFromPoint:()=>pointOver};
globalThis.window={sessionStorage:{getItem:key=>savedPlacement.get(key),setItem:(key,value)=>savedPlacement.set(key,value),removeItem:key=>savedPlacement.delete(key)}};
try{
  await import(encode(placementSource+'\n// DOM fixture'));
  const sourceBadge=fixturePlacement.querySelector('.friend-map-row-unit');
  const aBadge=fixtureTrays.get('a').querySelector('.friend-map-tray-unit'),bBadge=fixtureTrays.get('b').querySelector('.friend-map-tray-unit');
  assert.ok(aBadge&&bBadge);
  assert.equal(aBadge.dataset.placementUnit,'a1');
  assert.equal(bBadge.dataset.placementUnit,'b1');
  const mouse=(x,y)=>({pointerType:'mouse',isPrimary:true,button:0,pointerId:1,clientX:x,clientY:y});
  const touch=(x,y)=>({...mouse(x,y),pointerType:'touch'});
  const drag=(badge,cell,point=mouse)=>{
    pointOver=cell;
    badge.fire('pointerdown',point(0,0));
    badge.fire('pointermove',point(50,50));
    badge.fire('pointerup',point(50,50));
  };
  assert.deepEqual(events.at(-1).detail.placements,{},'Simulator receives startup state');
  pointOver=terrainCells.E1;
  sourceBadge.fire('pointerdown',mouse(0,0));
  assert.equal(sourceBadge.captured,1);
  sourceBadge.fire('pointermove',mouse(50,50));
  assert.ok(terrainCells.P1.classList.contains('friend-map-can-drop'));
  assert.ok(!terrainCells.E1.classList.contains('friend-map-can-drop'));
  assert.ok(!terrainCells.P3.classList.contains('friend-map-can-drop'),'Blocked starts cannot receive a drop');
  sourceBadge.fire('pointerup',mouse(50,50));
  assert.equal(events.length,1,'Forbidden drop does not mutate state');
  drag(aBadge,terrainCells.P1);
  assert.deepEqual(events.at(-1).detail.placements,{a1:'P1'},'Desktop pointer drop from Player tray on the terrain places unit');
  assert.ok(aBadge.classList.contains('is-placed'));
  assert.ok(!terrainCells.P1.classList.contains('friend-map-can-drop'));
  const terrainPawn=new MapNode('g');terrainPawn.dataset.terrainPawn='true';terrainPawn.dataset.placementUnit='a1';
  terrainCells.P1.append(terrainPawn);fixtureTerrain.fire('friend-map-terrain-rendered');
  assert.ok(terrainPawn.classList.contains('friend-map-draggable'),'A rendered terrain pawn has the same drag behavior');
  drag(terrainPawn,terrainCells.P2);
  assert.deepEqual(events.at(-1).detail.placements,{a1:'P2'});
  drag(sourceBadge,terrainCells.P1,touch);
  assert.deepEqual(events.at(-1).detail.placements,{a1:'P1'},'Touch drop uses same legal placement workflow');
  sourceBadge.fire('click',{detail:0});
  assert.equal(sourceBadge['aria-pressed'],'true');
  fixtureTerrain.fire('click',{target:terrainCells.P2});
  assert.deepEqual(events.at(-1).detail.placements,{a1:'P2'},'Select portrait, then tap legal tile fallback');
  const teammate=fixturePlacement.querySelectorAll('.friend-map-row-unit')[1];
  drag(teammate,terrainCells.P2);
  assert.deepEqual(events.at(-1).detail.placements,{a1:'P2'},'Occupied start cannot be replaced by a different unit');
  drag(teammate,terrainCells.P3);
  assert.deepEqual(events.at(-1).detail.placements,{a1:'P2'},'Blocked start cannot be used');
  drag(teammate,terrainCells.P1);
  assert.deepEqual(events.at(-1).detail.placements,{a1:'P2',a2:'P1'},'Available same-side start accepts a second unit');
  drag(bBadge,terrainCells.E1,touch);
  assert.deepEqual(events.at(-1).detail.placements,{a1:'P2',a2:'P1',b1:'E1'},'Opponent tray supports touch placement too');
  assert.ok(bBadge.classList.contains('is-placed'));
  fixturePlacement.querySelectorAll('button').at(-1).fire('click');
  assert.deepEqual(events.at(-1).detail.placements,{},'Simulator receives clear state');
  assert.ok(events.every(event=>event.bubbles&&event.type==='friend-map-placements-change'));
}finally{
  delete globalThis.document;
  delete globalThis.window;
}

const script=await get('/map-browser.v4.js');
let submitted=0;
runInNewContext(script,{document:{
  querySelectorAll:selector=>selector==='[data-friend-map-submit]'?[0,1].map(()=>({form:{requestSubmit(){submitted++;}},addEventListener(type,fn){assert.equal(type,'change');fn();}})):[]
}});
assert.equal(submitted,2);
const styles=await get('/archive.css');
assert.match(styles,/\.friend-map-intro\{[^}]*display:grid[^}]*grid-template-columns:minmax\(0,1fr\)/);
assert.match(styles,/\.friend-map-browser>\.client-titlebar\{[^}]*height:auto/);
assert.match(styles,/\.friend-map-results-scroll\{[^}]*overflow:auto/);
assert.doesNotMatch(styles,/\.friend-map-list\{[^}]*overflow\s*:/,'The wrapping region, not the list itself, owns scrolling');
console.log('Map Browser: '+hrefKeys(home).length+' grouped links; '+all.length+' exact entry links ('+Math.round(Buffer.byteLength(list(expandedHome))/1024)+' KiB catalog HTML), '+data.terrain.length+' verified terrains, lazy previews, aliases, duplicate quest IDs, and spawn-only variants verified.');
const angle=home.match(/<svg class="friend-map-iso"[\s\S]*?<\/svg>/)?.[0];
assert.ok(angle,'The selected battlefield has an angled terrain view');
assert.match(home,/id="friend-map-terrain-view" data-friend-map-terrain-model=/);
assert.doesNotMatch(home,/id="friend-map-terrain-view"[^>]+ hidden/,'Terrain is visible even before scripting');
assert.ok(angle.includes('friend-map-iso-top')&&angle.includes('friend-map-iso-wall'));
assert.ok(angle.includes('friend-map-iso-spawn-p')&&angle.includes('friend-map-iso-spawn-e'));
assert.doesNotMatch(ruleHtml,/Original availability|17\/05\/2023/);
assert.match(ruleHtml,/class="friend-map-rule-modifiers"><h4>Map modifiers<\/h4>/);
assert.match(styles,/\.friend-map-rule-modifiers\{grid-column:1\/-1/);
console.log('Angled terrain includes elevation faces and source spawn markers; placement is unchanged.');
assert.doesNotMatch(home,/>[PE]\d+<\//,'Spawn codes must not be rendered as visible labels');
assert.doesNotMatch(angle,/<text[^>]*>[PE]\d+<\//,'The terrain sketch uses team outlines, not raw codes');
assert.match(placementAsset,/Row .*\+point\.y/);
assert.match(home,/aria-label="Rotate terrain left"/);
assert.match(home,/aria-label="Rotate terrain right"/);
const terrainModule=await get('/map-terrain-view.v2.js');
assert.match(terrainModule,/projectMapTerrain\(model,quarter,\{topDown\}\)/);
assert.match(terrainModule,/portraitURL\(unit.portrait\)/);
assert.match(terrainModule,/pawnsByTile\(model,detail\)/);

assert.match(home,/data-map-terrain-overhead aria-pressed="false">Top-down/);
assert.match(terrainModule,/mapRotationKey/);
