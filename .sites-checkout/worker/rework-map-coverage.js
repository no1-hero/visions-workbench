let trackerCoveragePromise;
function trackerCoverageData(){
  return trackerCoveragePromise??=(async()=>{
    const bytes=Uint8Array.from(atob(workshopCoverageGzip),ch=>ch.charCodeAt(0));
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
  })();
}
const coverageBase='/rework-tracker?system=map-job-coverage';
async function renderTrackerMapCoverage(url){
  const data=await trackerCoverageData(), q=url.searchParams;
  const link=(label,href)=>'<a class="wiki-link" href="'+e(href)+'">'+e(label)+'</a>';
  if(!data.totals)return layout('Map Browser Action Coverage','<main class="canvas client-frame rework-tracker"><header class="client-titlebar"><h1>Map Browser Action Coverage</h1></header><div class="rework-body"><p>No complete roster audit has been loaded yet.</p>'+link('Back to Rework Tracker','/rework-tracker')+'</div></main>',coverageBase,200,true);
  const status=['Modeled','Partial','Blocked','Excluded'], scope=q.get('scope')==='shared'?'shared':'all';
  const familyParam=q.get('family'), family= /^\d+$/.test(familyParam??'')&&data.families[Number(familyParam)]?Number(familyParam):null;
  const wanted=({'modeled':0,'partial':1,'blocked':2,'excluded':3})[q.get('status')], words=(q.get('q')??'').trim().slice(0,100).toLowerCase();
  const onlyOpen=q.get('families')!=='all';
  const href=patch=>{const next=new URLSearchParams(q);for(const [key,value] of Object.entries(patch))value==null?next.delete(key):next.set(key,value);return '/rework-tracker?'+next.toString();};
  const [total,blocked,partial,passes,checks]=data.totals;
  const families=data.families.map((f,i)=>[f,i]).filter(([[,shared,bl,pa]])=>(scope==='all'||shared)&&(!onlyOpen||bl+pa>0))
    .sort(([[a,,ab,ap]],[[b,,bb,bp]])=>bb-ab||bp-ap||a.localeCompare(b,'en'));
  const result=data.actions.filter(([name,st,slots,,unit])=>(scope==='all'||slots.some(i=>data.families[i][1]))&&
    (family===null||slots.includes(family))&&(wanted===undefined||st===wanted)&&
    (!words||(name+' '+unit).toLowerCase().includes(words)));
  const page=Math.min(Math.max(1,parseInt(q.get('page'),10)||1),Math.max(1,Math.ceil(result.length/60)));
  const body='<main class="canvas client-frame rework-tracker"><header class="client-titlebar"><h1>Map Browser Action Coverage</h1></header>'+
    '<div class="rework-body rework-compact" style="max-width:72rem;margin-inline:auto">'+
    '<nav aria-label="Coverage navigation">'+link('Back to Rework Tracker','/rework-tracker')+' · '+link('Open Map Browser','/map-browser')+'</nav>'+
    '<p><strong>'+e(data.source)+'</strong> · <time datetime="'+e(data.auditedAt)+'">'+e(data.auditedAt.slice(0,16).replace('T',' '))+' UTC</time></p>'+
    '<p><strong>'+e((blocked+partial).toLocaleString('en-US'))+' incomplete</strong> out of '+e(total.toLocaleString('en-US'))+
    ' distinct in-scope actions: '+e(blocked.toLocaleString('en-US'))+' blocked, '+e(partial.toLocaleString('en-US'))+' partial. '+(data.exclusions?e(data.exclusions)+' archived exclusions listed separately. ':'')+'Test executions: '+e(passes.toLocaleString('en-US'))+'/'+e(checks.toLocaleString('en-US'))+'.</p>'+
    '<p>'+e(data.openFamilies)+' open job families ('+e(data.sharedOpen)+' shared). The audit includes unique main jobs, TEST variants, and non-job actions. Modeled means the roster audit found no remaining gap; it does not establish in-game parity in every battle state.</p>'+
    '<form method="get" action="/rework-tracker" aria-label="Filter actions"><input type="hidden" name="system" value="map-job-coverage">'+
    (family===null?'':'<input type="hidden" name="family" value="'+e(family)+'">')+
    (onlyOpen?'':'<input type="hidden" name="families" value="all">')+
    '<label>Search action or unit <input name="q" value="'+e(q.get('q')??'')+'" maxlength="100"></label> '+
    '<label>Scope <select name="scope">'+[['all','All actions'],['shared','Shared jobs']].map(([v,n])=>'<option value="'+v+'"'+(scope===v?' selected':'')+'>'+n+'</option>').join('')+'</select></label> '+
    '<label>Status <select name="status"><option value="">All statuses</option>'+status.map((name,n)=>'<option value="'+name.toLowerCase()+'"'+(wanted===n?' selected':'')+'>'+name+'</option>').join('')+'</select></label> <button class="button client-enamel">Filter</button></form>'+
    '<section aria-labelledby="coverage-actions"><h2 id="coverage-actions">'+e(family===null?'Actions':data.families[family][0])+'</h2>'+
    (family===null?'':link('Clear job filter',href({family:null,page:null})+'#coverage-actions'))+'<p>'+e(result.length.toLocaleString('en-US'))+' matching actions · Page '+e(page)+'</p>'+
    '<ul class="rework-compact-list">'+result.slice((page-1)*60,page*60).map(([name,st,slots,,unit,access])=>
      '<li><strong>'+e(name)+'</strong> <small>'+e(status[st])+'</small> <span>'+e([unit,slots.map(i=>data.families[i][0]).join(', '),access].filter(Boolean).join(' · '))+'</span></li>').join('')+'</ul>'+
    '<nav aria-label="Action pages">'+(page>1?link('Previous',href({page:page-1})+'#coverage-actions')+' ':'')+
    (page*60<result.length?link('Next',href({page:page+1})+'#coverage-actions'):'')+'</nav></section>'+
    '<section aria-labelledby="coverage-families"><h2 id="coverage-families">Job families</h2>'+
    link(onlyOpen?'Show cleared families too':'Show only open families',href({families:onlyOpen?'all':null})+'#coverage-families')+
    '<ul class="rework-compact-list">'+families.map(([[name,,bl,pa,done],id])=>
      '<li>'+link(name,href({family:id,page:null,q:null,status:null})+'#coverage-actions')+
      ' <small>'+e(bl+pa?bl+' blocked · '+pa+' partial · '+done+' modeled':'Cleared in this audit · '+done+' actions')+'</small></li>').join('')+'</ul></section>'+
    (data.history?.length?'<section aria-labelledby="coverage-history"><h2 id="coverage-history">Recent checkpoints</h2><ul class="rework-compact-list">'+
      data.history.map(([at,bl,pa,j,s,scoped])=>'<li><time datetime="'+e(at)+'">'+e(at.slice(0,16).replace('T',' '))+' UTC</time> · '+e(bl)+' blocked · '+e(pa)+' partial · '+e(j)+' open job families ('+e(s)+' shared)'+(scoped?'':' · legacy count includes exclusions')+'</li>').join('')+'</ul></section>':'')+
    '</div></main>';
  return layout('Map Browser Action Coverage',body,coverageBase,200,true);
}
