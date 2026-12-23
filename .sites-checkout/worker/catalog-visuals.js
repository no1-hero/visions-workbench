// Small dataset summaries use full filtered results, never the visible page.
function workshopCountBy(rows,group){
  const counts=new Map();
  for(const row of rows){const label=group(row)||'Unknown';counts.set(label,(counts.get(label)??0)+1);}
  return counts;
}
// An optional filter must refer to an existing, single-value catalog facet.
function workshopCatalogSpreadsFilter(kind,path,params,key,values,active){
  const state=catalogFilterQuery(kind,params);
  for(const id of params.getAll('compare').slice(0,3)){
    if(/^[A-Za-z0-9_-]{1,120}$/.test(id))state.append('compare',id);
  }
  return {path,params:state,key,values,active};
}
function workshopCatalogBars(title,caption,counts,total,ordered,detail='',unit='matching records',facet=null){
  if(total<1)return '';
  const keys=ordered?[...new Set([...ordered,...counts.keys()])]:null;
  const entries=keys?keys.filter(label=>counts.has(label)).map(label=>[label,counts.get(label)]):
    [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  if(!entries.length)return '';
  const first=ordered?entries:entries.slice(0,8),other=ordered?0:entries.slice(8).reduce((a,[,n])=>a+n,0);
  if(other)first.push(['Other groups',other]);
  return '<details class="workshop-data-viz" data-workshop-data-viz data-spread-panel="'+e(title)+'"><summary>'+e(title)+'</summary><p>'+e(caption+' · '+total.toLocaleString('en-US')+' '+unit)+'</p><ul>'+
    first.map(([label,n])=>{
      const value=facet?.values.get(label),pressed=value!==undefined&&(facet.selectedValues?facet.selectedValues.includes(value):facet.active===value);
      const share=/matching units$/.test(unit)?Math.round(n/total*1000)/10:null;
    const name=label+': '+n+' of '+total+(share===null?'':', '+share+'%');
      const cells='<span>'+e(label)+'</span><progress max="'+total+'" value="'+n+'" '+'aria-label="'+e(name)+'"'+(value===undefined?'':' aria-hidden="true"')+'></progress><strong>'+n.toLocaleString('en-US')+(share===null?'':' <small>('+share+'%)</small>')+'</strong>';
      if(value===undefined)return '<li>'+cells+'</li>';
      const next=new URLSearchParams(facet.params);
      next.delete('page');
      if(facet.selectedValues){
        const selected=pressed?facet.selectedValues.filter(item=>item!==value):[...facet.selectedValues,value];
        if(selected.length)next.set(facet.key,selected.join(','));else next.delete(facet.key);
      }else if(pressed)next.delete(facet.key);else next.set(facet.key,value);
      return '<li class="workshop-spread-item"><a href="'+e(facet.path+(next.size?'?'+next.toString():''))+
        '" role="button" aria-pressed="'+pressed+'" aria-label="'+e('Filter by '+name)+'" data-spread-filter="'+e(facet.key)+
        '" data-spread-value="'+e(value)+'">'+cells+'</a></li>';
    }).join('')+'</ul>'+detail+'</details>';
}

// Compare aggregate counts for the current result set and the full catalog pool.
function workshopCatalogSpreadCompare({facet,current,full,caption,ordered}){
  const groups=rows=>workshopCountBy(rows,facet.group);
  const currentCounts=groups(current), fullCounts=groups(full);
  const seen=new Set([...currentCounts.keys(),...fullCounts.keys()]);
  const keys=[...new Set([...ordered,...seen])].filter(label=>seen.has(label));
  const n=value=>value.toLocaleString('en-US');
  const rows=keys.map(label=>'<tr><th scope="row">'+e(label)+'</th><td>'+n(currentCounts.get(label)??0)+'</td><td>'+n(fullCounts.get(label)??0)+'</td></tr>').join('');
  const state=!current.length?'No records match the current filters.':!full.length?'This catalog scope has no recorded entries.':'';
  // Shares use each series' own denominator so narrow searches can be
  // compared fairly. Missing series have no bar, rather than a fake 0%.
  const share=(count,total)=>total>0?100*count/total:null;
  const fmtShare=value=>value===null?'—':(value>0&&value<0.1?'<0.1':value.toFixed(1).replace(/\.0$/,''))+'%';
  const valueRow=(value,series)=>'<div class="workshop-chart-series" data-chart-series="'+series+'">'+
    '<span>'+ (series==='baseline'?'Full catalog':'Current results')+'</span>'+
    (value===null?'<span class="workshop-chart-no-series">No data</span>':'<meter min="0" max="100" value="'+value+'" aria-hidden="true"></meter>')+
    '<strong>'+e(fmtShare(value))+'</strong></div>';
  const chart=keys.length?'<figure class="workshop-paired-chart" data-catalog-share-chart>'+
    '<figcaption>'+e('Share by '+facet.label.toLowerCase()+' · '+n(current.length)+' current / '+n(full.length)+' full')+'</figcaption>'+
    '<ul class="workshop-chart-rows">'+keys.map(label=>'<li class="workshop-chart-category"><h4>'+e(label)+'</h4>'+
      valueRow(share(currentCounts.get(label)??0,current.length),'current')+
      valueRow(share(fullCounts.get(label)??0,full.length),'baseline')+'</li>').join('')+'</ul></figure>':'';
  return '<details class="workshop-data-viz workshop-spread-compare" data-workshop-data-viz data-spread-panel="Compare catalog spreads" data-catalog-spread-compare>'+
    '<summary>Compare with full catalog</summary><p>'+e(caption)+'</p>'+(state?'<p>'+e(state)+'</p>':'')+chart+
    '<table><caption>'+e(facet.label+' distribution')+'</caption><thead><tr><th scope="col">'+e(facet.label)+'</th><th scope="col">Current results</th>'+
    '<th scope="col">Full catalog</th></tr></thead><tbody>'+rows+'</tbody><tfoot><tr><th scope="row">Total records</th><td>'+n(current.length)+
    '</td><td>'+n(full.length)+'</td></tr></tfoot></table></details>';
}

// Do not bridge months missing in the source. The existing table gives exact values.
function workshopUsageLines(series, name){
  const points=series[0]?.points??[];
  const observed=series.flatMap(row=>row.points.map(p=>p.per100Teams).filter(Number.isFinite));
  if(points.length<2||observed.length<2||!Math.max(...observed))return '';
  const top=Math.ceil(Math.max(...observed)/10)*10;
  const X=i=>48+510*i/Math.max(1,points.length-1);
  const Y=v=>145-112*v/top;
  const colors=['#76ddbf','#f5c77a','#c0a8ff','#f5a5bd','#9dd5f4','#d6df8e'];
  const labels=series.map((row,i)=>name(row.id)+(row.side?' · '+row.side:''));
  const axes=[0,top/2,top].map(v=>'<path d="M48 '+Y(v)+' H558" stroke="currentColor" opacity=".2"/><text x="40" y="'+(Y(v)+4)+'" text-anchor="end">'+v+'</text>').join('');
  const lines=series.map((row,i)=>{
    let pen=false,path='';
    const nodes=row.points.map((p,j)=>{
      if(!Number.isFinite(p.per100Teams)){pen=false;return '';}
      const x=X(j).toFixed(1),y=Y(p.per100Teams).toFixed(1);
      path+=(pen?' L':' M')+x+' '+y;pen=true;
      return '<circle cx="'+x+'" cy="'+y+'" r="2.8" fill="'+colors[i%colors.length]+'"><title>'+e(p.month+' · '+labels[i]+': '+p.per100Teams.toFixed(1)+' per 100 teams')+'</title></circle>';
    }).join('');
    return '<path d="'+path+'" fill="none" stroke="'+colors[i%colors.length]+'" stroke-width="2" stroke-dasharray="'+['none','6 3','2 3','9 3 2 3'][i%4]+'"/>'+nodes;
  }).join('');
  const dates=[0,Math.floor(points.length/2),points.length-1].filter((n,i,a)=>a.indexOf(n)===i);
  return '<figure class="workshop-usage-viz"><figcaption>Appearances per 100 teams · gaps are unobserved</figcaption>'+
    '<svg viewBox="0 0 590 180" role="img" aria-label="Historical Guild War usage trend. Exact monthly values are in the table below.">'+axes+lines+
    dates.map(i=>'<text x="'+X(i)+'" y="166" text-anchor="middle">'+e(points[i].month)+'</text>').join('')+
    '</svg><ul>'+labels.map((label,i)=>'<li><svg width="24" height="8" aria-hidden="true"><path d="M0 4 H24" stroke="'+colors[i%colors.length]+'" stroke-width="2" stroke-dasharray="'+['none','6 3','2 3','9 3 2 3'][i%4]+'"/></svg> '+e(label)+'</li>').join('')+'</ul></figure>';
}
