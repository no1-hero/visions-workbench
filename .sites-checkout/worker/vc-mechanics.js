const vcDisplayKey=row=>[row.scope?.[0],row.conditionId,row.effectType,row.calculation,row.name,row.value,row.trigger].join('|');
// Pure renderer shared by the catalog, card details and both equip pickers.
// All data is escaped, and icon sources are restricted to bundled Workshop art.
const vcReportEscape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
// Both browser and server use the same escaped, decorative inline image.
const inlineReferenceArt=value=>typeof value==='string'&&/^\/art\/[a-z0-9_.-]+\.(?:webp|png|jpe?g)$/i.test(value)?value:'';
function inlineReferenceMarkup(label,art){
  const safe=vcReportEscape,src=inlineReferenceArt(art);
  return src?'<span class="inline-archive-reference"><img src="'+safe(src)+'" alt="" width="16" height="16" loading="lazy" decoding="async">'+safe(label)+'</span>':safe(label);
}
function pickerDetailMarkup(part){
  const label=vcReportEscape(part.label);
  // Unlike a decorative job icon, this badge replaces the complete rarity text.
  if(part.kind==='rarity'&&/^(?:N|R|SR|MR|UR)$/.test(part.label))
    return '<img class="party-pick-rarity" src="/art/'+label+'_32.webp" alt="'+label+'" title="'+label+'" width="20" height="20" decoding="async">';
  return vcReportEscape(part.prefix||'')+inlineReferenceMarkup(part.label,part.art);
}
function vcMechanicsMarkup(rows,{sub=false,className='',compactPartyRecipients=false,compactCatalog=false}={}){
  const safe=vcReportEscape, shell=compactCatalog?'div':'span';
  const scopes=[['party',sub?'Sub Card party abilities':'Party abilities'],['bestowed','Bestowed on wearer'],['active','Granted abilities']];
  const sections=scopes.map(([scope,title])=>{
    const groups=new Map(), scoped=rows.filter(row=>row.scope===scope);
    for(const row of scoped){
      const key=JSON.stringify([row.conditionId,row.audience,row.modeLabel,row.recipients,row.status,row.trigger,row.triggerLabel]);
      if(!groups.has(key))groups.set(key,[]);
      const group=groups.get(key);
      if(!group.some(other=>other.name===row.name&&other.amount===row.amount&&other.note===row.note))group.push(row);
    }
    if(!groups.size)return '';
    const renderedRestrictions=new Set();
    return '<' + shell + ' class="vc-mechanics-section" data-vc-effect-scope="'+scope+'"><strong class="vc-mechanics-title">'+title+'</strong>'+
      [...groups.values()].sort((a,b)=>Number(!!a[0].muted)-Number(!!b[0].muted)||
        Number(b.some(r=>r.featured))-Number(a.some(r=>r.featured))).map(group=>{
      const {audience,unitsNamed,namedPortraits,referenceParts,modeLabel,icons,recipients,status,trigger,triggerLabel,muted}=group[0];
      const restrictionKey=JSON.stringify([group[0].conditionId,audience,modeLabel,icons,recipients,status,Boolean(muted)]);
      const alreadyShown=renderedRestrictions.has(restrictionKey);
      renderedRestrictions.add(restrictionKey);
      const iconHTML=(alreadyShown?[]:icons||[]).filter(icon=>/^\/art\/[a-z0-9_-]+\.webp$/i.test(icon.src)).map(icon=>
        '<img src="'+safe(icon.src)+'" alt="'+safe(icon.label)+'" title="'+safe(icon.label)+'" width="19" height="19" loading="lazy" decoding="async">').join('');
      const recipientCaption=!alreadyShown&&recipients?.length?'For '+recipients.join(', '):'';
      const compactCaption=scope==='party'&&compactPartyRecipients?recipientCaption:'';
      const expectedVeritas=['Heavens','Waters','Earth','Flame','Frost','Bolt','Light','Dark'].map(n=>'Veritas of the '+n);
      const namedAudience=!alreadyShown&&compactCatalog&&unitsNamed?.length===expectedVeritas.length&&expectedVeritas.every(n=>unitsNamed.includes(n));
      const names=unitsNamed?.join(' / ');
      const rest=namedAudience&&audience.startsWith(names)?audience.slice(names.length).replace(/^ · /,''):audience;
      const listLabel=namedAudience?'Veritas ('+unitsNamed.length+')':'';
      const linkedName=name=>inlineReferenceMarkup(name,Object.hasOwn(namedPortraits||{},name)?namedPortraits[name]:'');
      const disclosure=namedAudience?'<details class="vc-mechanics-audience"><summary>'+safe(listLabel)+'</summary><ul>'+
        unitsNamed.map(name=>'<li>'+linkedName(name)+'</li>').join('')+'</ul></details>':'';
      // Only structured archive references can produce art. All other text
      // stays intact, including exact names of abilities that resemble units.
      const richAudience=alreadyShown?'':referenceParts?.length?
        referenceParts.map(part=>inlineReferenceMarkup(part.label,part.art)).join('')+ (rest&&rest!==referenceParts.map(part=>part.label).join('')?' · '+safe(rest):''):
        !namedAudience&&unitsNamed?.length&&audience?.startsWith(names)?
        unitsNamed.map(linkedName).join(' / ')+safe(audience.slice(names.length)):
        safe(rest);
      const decorations=[!alreadyShown&&modeLabel,triggerLabel||(trigger?'In battle · conditional':''),!compactCaption&&recipientCaption,!alreadyShown&&status].filter(Boolean);
      const notes=[...new Set(group.map(row=>row.note).filter(Boolean))];
      return '<' + shell + ' class="vc-mechanics-group'+(muted?' is-muted':'')+'"'+(compactCaption?' title="'+safe(compactCaption)+'"':'')+'>'+
        (compactCaption?'<span class="vc-mechanics-sr-only">'+safe(compactCaption)+'</span>':'')+
        (iconHTML||richAudience||decorations.length||disclosure?'<' + shell + ' class="vc-mechanics-context">'+
          (iconHTML?'<span class="vc-mechanics-icons">'+iconHTML+'</span>':'')+
          (richAudience||decorations.length?'<span>'+[richAudience,safe(decorations.join(' · '))].filter(Boolean).join(' · ')+'</span>':'')+disclosure+'</'+shell+'>':'')+
        '<span class="vc-mechanics-rows">'+group.map(row=>'<span class="vc-mechanics-row'+(row.featured?' is-match':'')+'"><span class="vc-mechanics-stat-label">'+(row.statIcon&&/^[a-z0-9_-]+\.(?:png|webp|svg)$/.test(row.statIcon)?
            '<img class="formation-stat-icon" src="/art/'+safe(row.statIcon)+'" alt="" width="16" height="16" loading="lazy">':'')+safe(row.name)+'</span>'+
          (row.amount?'<strong'+(row.amount.startsWith('-')?' class="vc-mechanics-negative"':'')+'>'+safe(row.amount)+(row.note?'*':'')+'</strong>':'')+'</span>').join('')+'</span>'+
          notes.map(note=>'<small class="vc-mechanics-note">* '+safe(note)+'</small>').join('')+'</'+shell+'>';
    }).join('')+'</'+shell+'>';
  }).join('');
  return sections?'<' + shell + ' class="vc-mechanics '+safe(className)+(compactCatalog?' vc-mechanics-compact-catalog':'')+'">'+sections+'</'+shell+'>':'';
}
