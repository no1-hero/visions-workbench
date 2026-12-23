function hollowKnightImplementation(url) {
  const spec=hollowKnightBalance;
  if(url.searchParams.get('format')==='json') return new Response(JSON.stringify(spec,null,2),{headers:{'content-type':'application/json; charset=utf-8','content-disposition':'attachment; filename="hollow-knight-test-kits-v3.json"'}});
  if(url.searchParams.get('format')==='csv'&&url.searchParams.get('schema')!=='legacy'){
    const rows=Object.values(spec.units).flatMap(u=>u.abilities.map(a=>{
      const [scaling,attack,element]=(a.damage??'').split(' / ');
      const [kind,...type]=(attack??'').split(' ');
      return [u.name,a.name,a.slot,a.ap??0,a.tp??0,a.uses,a.cast??0,a.modifier,a.hits,
        scaling??'',kind??'',type.join(' ')||(kind==='magic'?'Magic':''),element??''];
    }));
    return proposalTableDownload('hollow-knight-gameplay-proposals.csv',
      ['unit','ability','slot','ap_cost','tp_cost','use_limit','cast_speed','damage_modifier_pct','hit_count','scaling_stat','damage_class','attack_type','element'],rows);
  }
  if(url.searchParams.get('format')==='csv'){
    const rows=Object.entries(spec.units).flatMap(([slug,u])=>[
      ...u.abilities.map(a=>[u.name,slug,'Ability',a.name,a.slot,a.ap??'',a.tp??'',a.uses??'',a.cast??'',a.aim,a.modifier??'',a.hits??'',a.damage??'',a.effects]),
      ...[['Setup',u.setup],['Passive',u.passives],['Reaction / Limit Break',u.reactions],['Weapon',u.weapon]].flatMap(([kind,entries])=>entries.map(note=>[u.name,slug,kind,'','','','','','','','','','',note]))
    ]);
    for(const [kind,entries] of [['Shared rule',spec.rules],['Archive comparison',spec.benchmarks]])for(const note of entries)rows.push(['','',kind,'','','','','','','','','','',note]);
    return proposalCsvDownload('hollow-knight-gameplay-proposals.csv',['unit','slug','section','name','slot','ap','tp','uses','cast_speed','targeting','modifier','hits','damage_type','effects'],rows);
  }
  const list=items=>'<ul>'+items.map(x=>'<li>'+e(x)+'</li>').join('')+'</ul>';
  const section=(title,items)=>'<h3>'+e(title)+'</h3>'+list(items);
  const route='/hollow-knight/implementation';
  const nav=Object.entries(spec.units).map(([slug,u])=>'<a class="button client-enamel" href="#'+e(slug)+'">'+e(u.name)+'</a>').join(' ');
  const units=Object.entries(spec.units).map(([slug,u])=>'<section class="article" id="'+e(slug)+'"><h2>'+e(u.name)+'</h2>'+
    hollowKnightRevisedKit(u,{baselineHref:'/pages/'+slug})+'</section>').join('');
  return layout('Hollow Knight gameplay proposals','<div class="canvas effect-guide-canvas reference-catalog hk-implementation"><div class="pagebar"><a href="/custom-units?relation=Hollow+Knight">Custom Units Browser</a></div>'+
    workshopHero('Hollow Knight gameplay proposals')+'<section class="article"><p class="prose">'+e(spec.status)+'</p><p>'+nav+' <a class="button client-enamel" href="'+route+'?format=json">Download JSON</a> <a class="button client-enamel" href="'+route+'?format=csv" download>Download CSV</a></p>'+
    '<p><a class="button client-enamel" href="/hollow-knight/power-budget">Historical power budget (pre-TEST)</a></p>'+section('Shared gameplay rules',spec.rules)+section('Archive comparisons',spec.benchmarks)+'</section>'+units+'</div>','/custom-units');
}

// The standalone proposal and the dossier use the same versioned design rows.
function hollowKnightRevisedKit(unit,{baselineHref=''}={}){
  const list=items=>'<ul>'+items.map(item=>'<li>'+e(item)+'</li>').join('')+'</ul>';
  const section=(title,items)=>'<h3>'+e(title)+'</h3>'+list(items);
  const heads=['Ability / slot','Cost, uses, timing','Targeting','Damage','Resolution order'];
  const rows=unit.abilities.map(ability=>{
    const cost=[ability.ap?ability.ap+' AP':'',ability.tp?ability.tp+' TP':''].filter(Boolean).join(' + ')||'Free';
    const budget=cost+' · '+(ability.uses==null?'unlimited':ability.uses+' '+(ability.uses===1?'use':'uses'));
    const timing=ability.cast==null?'Instant':ability.cast+' cast speed';
    const damage=ability.modifier==null?'No direct damage':ability.modifier+'% · '+ability.hits+' '+(ability.hits===1?'hit':'hits')+' · '+ability.damage;
    return [ability.name+' · '+ability.slot,budget+' · '+timing,ability.aim,damage,ability.effects];
  });
  return '<p class="prose">'+e(unit.role)+(baselineHref?' · <a href="'+e(baselineHref)+'">Workbook baseline</a>':'')+'</p>'+
    section('Unit setup',unit.setup)+section('Master, Dream, and supports',unit.passives)+
    '<h3>Active abilities</h3><div class="damage-tier-scroll" role="region" aria-label="'+e(unit.name+' abilities')+'" tabindex="0"><table class="damage-tier-table"><thead><tr>'+
    heads.map(heading=>'<th scope="col">'+e(heading)+'</th>').join('')+'</tr></thead><tbody>'+
    rows.map(row=>'<tr data-revised-ability><th scope="row">'+e(row[0])+'</th>'+row.slice(1).map((value,i)=>'<td data-label="'+e(heads[i+1])+'">'+e(value)+'</td>').join('')+'</tr>').join('')+
    '</tbody></table></div>'+section('Reactions and Limit Break',unit.reactions)+section('Signature weapon',unit.weapon);
}

function hollowKnightBudgetReport(url) {
  const budget=hollowKnightPowerBudget;
  if(url.searchParams.get('format')==='json')return new Response(JSON.stringify(budget,null,2),{headers:{'content-type':'application/json; charset=utf-8','content-disposition':'attachment; filename="hollow-knight-power-budget.json"'}});
  const route='/hollow-knight/power-budget';
  const list=arr=>'<ul>'+arr.map(a=>'<li>'+e(a)+'</li>').join('')+'</ul>';
  const points=raw=>Math.round(raw/budget.scale);
  const signed=n=>n===0?'0':n>0?'+'+n:'−'+(-n);
  const cost=r=>r.components.reduce((acc,c)=>acc+c.points,0);
  const sum=arr=>arr.reduce((acc,r)=>acc+cost(r),0);
  const grid=(label,heads,rows)=>'<div class="damage-tier-scroll" role="region" aria-label="'+e(label)+'" tabindex="0"><table class="damage-tier-table"><thead><tr>'+heads.map(h=>'<th scope="col">'+e(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr><th scope="row">'+e(r[0])+'</th>'+r.slice(1).map((v,i)=>'<td data-label="'+e(heads[i+1])+'">'+e(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  const us=Object.entries(budget.units);
  if(url.searchParams.get('format')==='csv'&&url.searchParams.get('schema')!=='legacy'){
    return proposalTableDownload('hollow-knight-power-budget.csv',['unit','group','item','prior_raw_points','revised_raw_points'],us.flatMap(([,u])=>{
      const prior=new Map(u.before.map(item=>[item.label,item]));
      const revised=new Map(u.after.map(item=>[item.label,item]));
      return [...new Set([...prior.keys(),...revised.keys()])].map(label=>{
        const b=prior.get(label),a=revised.get(label);
        return [u.name,a?.group??b?.group,label,b?cost(b):null,a?cost(a):null];
      });
    }));
  }
  if(url.searchParams.get('format')==='csv'){
    const rows=us.flatMap(([slug,u])=>{
      const itemNames=[...new Set([...u.before,...u.after].map(r=>r.label))];
      return [
        [u.name,slug,'Kit total','',sum(u.before),sum(u.after),points(sum(u.before)),points(sum(u.after)),points(sum(u.after))-budget.target,points(sum(u.after.filter(r=>r.group!=='Gear'))),'',''],
        ...['Chassis','Traits','Commands','Gear'].map(group=>[u.name,slug,'Group subtotal',group,sum(u.before.filter(r=>r.group===group)),sum(u.after.filter(r=>r.group===group)),'','','','','','']),
        ...itemNames.map(label=>{
          const b=u.before.find(r=>r.label===label),a=u.after.find(r=>r.label===label);
          const comp=r=>r?.components.map(c=>c.label+': '+c.points).join(' | ')??'';
          return [u.name,slug,label,a?.group??b?.group??'',b?cost(b):'',a?cost(a):'','','','','',comp(b),comp(a)];
        })
      ];
    });
    for(const [group,entries] of Object.entries(budget.prices))for(const [item,price] of Object.entries(entries))rows.push(['','',item,'Reference price: '+group,'',price,'','','','','','']);
    return proposalCsvDownload('hollow-knight-power-budget.csv',['unit','slug','item','group','prior_raw','revised_raw','prior_points','revised_points','revised_vs_target','points_without_signature','prior_charges','revised_charges'],rows);
  }
  const overview=grid('Budget totals',['Kit','Prior v1','Revised','Vs. 1,800','Revised without signature'],us.map(([,u])=>[
    u.name,points(sum(u.before)).toLocaleString('en-US'),points(sum(u.after)).toLocaleString('en-US'),signed(points(sum(u.after))-budget.target),points(sum(u.after.filter(r=>r.group!=='Gear'))).toLocaleString('en-US')
  ]));
  const nav=us.map(([slug,u])=>'<a class="button client-enamel" href="#'+e(slug)+'">'+e(u.name)+'</a>').join(' ');
  const details=us.map(([slug,u])=>{
    const groupNames=['Chassis','Traits','Commands','Gear'];
    const groups=grid(u.name+' spend by area',['Spend group','Prior raw','Revised raw','Raw change'],groupNames.map(group=>{
      const before=sum(u.before.filter(r=>r.group===group)),after=sum(u.after.filter(r=>r.group===group));
      return [group,before,after,signed(after-before)];
    }));
    const comp=(r)=>r.components.map(c=>c.label+' '+signed(c.points)).join(' · ');
    const charges=grid(u.name+' per-item spend',['Item','Prior raw','Revised raw','Revised charges'],u.after.map((r,i)=>[r.label,cost(u.before[i]),cost(r),comp(r)]));
    const audit='<details><summary>Compare every raw charge with v1</summary>'+grid(u.name+' prior charges',['Item','Prior raw','Prior charges'],u.before.map(r=>[r.label,cost(r),comp(r)]))+'</details>';
    const usage='<h3>Where the 1,800 points go</h3>'+groups+'<h3>Itemized spend</h3>'+charges+audit;
    return '<section class="article" id="'+e(slug)+'"><h2>'+e(u.name)+'</h2><p><a href="/hollow-knight/implementation#'+e(slug)+'">Full revised gameplay kit</a></p><h3>Balance changes</h3>'+list(u.changes)+usage+'</section>';
  }).join('');
  const prices='<details><summary>Full raw effect price list</summary>'+Object.entries(budget.prices).map(([name,items])=>'<h3>'+e(name)+'</h3>'+list(Object.entries(items).map(([f,p])=>f+': '+p))).join('')+'</details>';
  return layout(budget.title,'<div class="canvas effect-guide-canvas reference-catalog hk-implementation"><div class="pagebar"><a href="/hollow-knight/implementation">Gameplay proposals</a></div>'+workshopHero(budget.title)+'<section class="article"><p class="prose">Historical scoring: this compares the first and second balance drafts, not the current TEST kits or the original workbook. Its 1,800-point target has not been re-audited for the TEST changes.</p>'+overview+'<p>'+nav+' <a class="button client-enamel" href="'+route+'?format=json">Download budget data</a> <a class="button client-enamel" href="'+route+'?format=csv" download>Download CSV</a></p></section>'+details+'<section class="article"><h2>How points are priced</h2>'+list(budget.bands)+prices+'</section></div>','/custom-units');
}
