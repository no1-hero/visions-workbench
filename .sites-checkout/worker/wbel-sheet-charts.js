// Snapshot of the two TO tabs, including duplicate and incomplete rows.
// This organizer-only view must not read Workshop roster overlays or simulated stats.
const wbelSheetInfo={
  url:'https://docs.google.com/spreadsheets/d/1-_ahEYJ7ZJlHS0abYBY2WEkYKtTRLNFLbn2zH2ZU8Q4/edit',
  names:['Cost Sheet','Banned Units'], gids:[1876000906,1221625971],
  revision:'Dec. 14, 2026, 11:43 p.m. CST'
};
const wbelSheetFields=['tab','row','name','element','group','cost','tier','role','eligible'];
const wbelSheetRecords=wbelSheetRows.map(raw=>Object.fromEntries(wbelSheetFields.map((key,i)=>[key,raw[i]??null])));
const wbelSheetTerm=x=>String(x??'').normalize('NFKC').toLocaleLowerCase('en').trim();
const wbelSheetKeys=xs=>[...new Set(xs)].filter(x=>x!=null&&x!=='').sort((a,b)=>String(a).localeCompare(String(b),'en',{numeric:true}));
function wbelSheetView(url){
  const p=url.searchParams;
  const groups=new Map();
  for(const row of wbelSheetRecords){
    const key=['name','element','group'].map(k=>wbelSheetTerm(row[k])).join('|');
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(row);
  }
  const compared=new Map([...groups.values()].flatMap(rows=>rows.map(r=>[r,rows])));
  const fields=['element','role','group','tier','eligible','cost','tab'];
  const matchesRow=r=>[
    ...fields.map(k=>!p.get(k)||p.get(k)===(r[k]==null||r[k]===''?'blank':String(r[k]))),
    !p.get('q')||wbelSheetTerm(r.name).includes(wbelSheetTerm(p.get('q').slice(0,100))),
    !p.get('review')||p.get('review')==='repeated'&&compared.get(r).length>1||
      p.get('review')==='missing'&&r.eligible==='Yes'&&(!r.tier||r.cost==null)
  ].every(Boolean);
  const rows=wbelSheetRecords.filter(matchesRow);
  const order=p.get('sort')||'source';
  rows.sort((a,b)=>{
    if(order==='name')return a.name.localeCompare(b.name,'en')||a.tab-b.tab||a.row-b.row;
    if(order==='cost-high'||order==='cost-low')return (a.cost==null?1:0)-(b.cost==null?1:0)||
      (Number(a.cost)-Number(b.cost))*(order==='cost-high'?-1:1)||a.name.localeCompare(b.name,'en');
    return a.tab-b.tab||a.row-b.row;
  });
  const filter=(key,label,entries)=>referenceSelect(key,label,p.get(key)||'',[['','All'],...entries]);
  const options=k=>wbelSheetKeys(wbelSheetRecords.map(r=>r[k])).map(v=>[String(v),String(v)]);
  const tab=(r,label)=>'<a href="'+e(wbelSheetInfo.url+'#gid='+wbelSheetInfo.gids[r.tab]+'&range=A'+r.row+':G'+r.row)+'">'+e(label??wbelSheetInfo.names[r.tab]+' · row '+r.row)+'</a>';
  const charts=[
    ['element','Eligibility by element'],
    ['heat','Role × tier'],
    ['costs','Cost distribution'],
    ['review','Repeated rows']
  ];
  const chart=charts.find(([id])=>id===p.get('chart'))?.[0]??'element';
  const nav='<nav class="wbel-links" aria-label="Chart views">'+charts.map(([id,label])=>{
    const next=new URLSearchParams(p);next.set('view','sheet');next.set('chart',id);next.delete('page');
    return '<a href="?'+e(next)+'#wbel-sheet-charts"'+(id===chart?' aria-current="page"':'')+'>'+e(label)+'</a>';
  }).join('')+'</nav>';
  const groupRows=wbelSheetKeys(rows.map(r=>r.element)).map(label=>{
    const count=status=>rows.filter(r=>r.element===label&&r.eligible===status).length;
    return {label,yes:count('Yes'),no:count('No')};
  });
  const max=Math.max(1,...groupRows.map(r=>r.yes+r.no));
  const bar=(value,kind)=>'<span aria-hidden="true" class="wbel-sheet-bar-'+kind+'" style="inline-size:'+((value/max)*100).toFixed(2)+'%"></span>';
  const ent=groupRows.map(r=>'<li><strong>'+e(r.label)+'</strong><span class="wbel-sheet-bar">'+bar(r.yes,'yes')+bar(r.no,'no')+'</span><span>'+r.yes+' Yes · '+r.no+' No</span></li>').join('');
  const roles=wbelSheetKeys(rows.map(r=>r.role)),tiers=['Tier-1','Tier-2','Tier-3',null];
  const cells=roles.map(role=>[role,...tiers.map(t=>rows.filter(r=>r.role===role&&(r.tier??null)===t).length)]);
  const peak=Math.max(1,...cells.flatMap(r=>r.slice(1)));
  const heat='<div class="wbel-sheet-scroll"><table class="wbel-sheet-heat"><caption>Number of matching sheet rows by role and tier</caption><thead><tr><th scope="col">Role</th>'+
    tiers.map(t=>'<th scope="col">'+e(t??'No tier')+'</th>').join('')+'</tr></thead><tbody>'+
    cells.map(([role,...n])=>'<tr><th scope="row">'+e(role)+'</th>'+n.map(k=>'<td style="--heat:'+Math.ceil(k/peak*100)+'%">'+k+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  const buckets=new Map();let unknown=0;
  for(const r of rows){
    if(r.cost==null||!/^\d+$/.test(String(r.cost))){unknown++;continue;}
    const lo=Math.floor(Number(r.cost)/20)*20;buckets.set(lo,(buckets.get(lo)??0)+1);
  }
  const range=[...buckets.keys()].sort((a,b)=>a-b);
  const hist=buckets.size?Array.from({length:(range.at(-1)-range[0])/20+1},(_,i)=>{
    const lo=range[0]+i*20,n=buckets.get(lo)??0,width=100*n/Math.max(...buckets.values());
    return '<li><strong>'+lo+'–'+(lo+19)+'</strong><span class="wbel-sheet-bar"><span aria-hidden="true" class="wbel-sheet-bar-yes" style="inline-size:'+width.toFixed(2)+'%"></span></span><span>'+n+'</span></li>';
  }).join(''):'';
  const pairs=rows.filter(r=>compared.get(r).length>1);
  const numeric=pairs.flatMap(r=>compared.get(r)).filter(r=>r.cost!=null).map(r=>Number(r.cost));
  const maxPair=Math.max(1,...numeric);
  const reviewed=new Set();
  const paired=pairs.flatMap(r=>{
    const occurrences=compared.get(r);
    if(reviewed.has(occurrences))return [];reviewed.add(occurrences);
    return ['<li><strong>'+e(r.name)+'</strong><ul>'+occurrences.map(x=>'<li>'+tab(x)+' · '+e(x.tier??'No tier')+' · '+e(x.cost??'No cost')+' · '+e(x.eligible)+(rows.includes(x)?'':' · outside filters')+
      (x.cost==null?'':'<span aria-hidden="true" class="wbel-sheet-dotline"><i style="inset-inline-start:'+(Number(x.cost)*100/maxPair).toFixed(2)+'%"></i></span>')+'</li>').join('')+'</ul></li>'];
  }).join('');
  const visual=!rows.length?'<p>No sheet rows match. Remove a filter to see more.</p>':
    chart==='heat'?heat:chart==='costs'?'<p>'+unknown+' matching rows have no recorded cost and are excluded from the histogram.</p><ul class="wbel-sheet-bars">'+hist+'</ul>':
    chart==='review'?'<p>Rows are paired by the same sheet name, element, and weapon group. A match is not proof of identical variants. Costs are plotted from 0 to '+maxPair+'; companion rows outside the filters are labeled.</p>'+(paired?'<ul class="wbel-sheet-review">'+paired+'</ul>':'<p>No repeated groups match.</p>'):
    '<p>Each bar counts sheet rows. Teal is from the Cost Sheet; amber is from Banned Units.</p><ul class="wbel-sheet-bars">'+ent+'</ul>';
  const page=Math.max(1,Math.min(Math.ceil(rows.length/30)||1,Number.parseInt(p.get('page'),10)||1));
  const pager=(n,label)=>{const next=new URLSearchParams(p);next.set('view','sheet');next.set('page',n);return '<a href="?'+e(next)+'#wbel-sheet-results">'+label+'</a>';};
  const table=rows.slice((page-1)*30,page*30).map(r=>'<tr><th scope="row">'+tab(r,r.name)+'</th>'+
    [r.element,r.group,r.role,r.tier,r.cost,r.eligible,wbelSheetInfo.names[r.tab]+' · '+r.row].map(x=>'<td>'+e(x??'Not recorded')+'</td>').join('')+'</tr>').join('');
  return layout('WBEL TO sheet','<div class="canvas client-frame wbel-page"><div class="client-titlebar"><h1>TO Sheet Review</h1></div><div class="wbel-content">'+wbelNavigation('/wbel/organizer')+
    '<p>Source: <a href="'+wbelSheetInfo.url+'">WBEL Units List</a>, snapshot '+e(wbelSheetInfo.revision)+'. Counts are sheet rows. The Cost Sheet is the allowed tab; Banned Units is the banned tab. Repeated rows stay visible; no blank becomes zero.</p>'+
    '<form method="get" action="/wbel/organizer#wbel-sheet-charts" class="wbel-sheet-filters" role="search"><input type="hidden" name="view" value="sheet"><input type="hidden" name="chart" value="'+chart+'"><label>Find a unit<input type="search" maxlength="100" name="q" value="'+e((p.get('q')||'').slice(0,100))+'"></label>'+
    filter('tab','Sheet tab',wbelSheetInfo.names.map((x,i)=>[String(i),x]))+filter('eligible','Sheet eligibility',options('eligible'))+filter('element','Element',options('element'))+filter('role','Role',options('role'))+filter('group','Weapon group',options('group'))+
    filter('tier','Tier',[...options('tier'),['blank','Not recorded']])+filter('cost','Cost',[...options('cost'),['blank','Not recorded']])+filter('review','Review',[['missing','Cost Sheet with tier or cost missing'],['repeated','Repeated unit rows']])+
    referenceSelect('sort','Sort by',order,[['source','Sheet row order'],['name','Name: A–Z'],['cost-low','Cost: lowest first'],['cost-high','Cost: highest first']])+
    '<div class="wbel-sheet-actions"><button type="submit" class="button client-enamel">Apply filters</button> <a href="?view=sheet&amp;chart='+chart+'">Reset filters</a></div></form>'+
    '<p role="status" class="wbel-sheet-count">'+rows.length+' matching sheet rows of '+wbelSheetRecords.length+'</p><section id="wbel-sheet-charts"><h2>'+e(charts.find(([k])=>k===chart)[1])+'</h2>'+nav+visual+'</section>'+
    '<section id="wbel-sheet-results"><h2>Matching rows</h2><div class="wbel-sheet-scroll" role="region" aria-label="Matching rows table" tabindex="0"><table><thead><tr>'+
    ['Unit','Element','Group','Role','Tier','Cost','Sheet eligibility','Source'].map(x=>'<th scope="col">'+x+'</th>').join('')+'</tr></thead><tbody>'+table+'</tbody></table></div><p>'+([page>1?pager(page-1,'Previous'):'','Page '+page,page*30<rows.length?pager(page+1,'Next'):''].filter(Boolean).join(' · '))+'</p></section>'+
    '<p>Chart selection reference: <a href="https://deepnote.com/blog/types-of-graphs">Deepnote’s guide to 31 charts</a>.</p></div></div>','/wbel/organizer',200,true);
}

