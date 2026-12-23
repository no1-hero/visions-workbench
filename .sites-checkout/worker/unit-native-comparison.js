// Optional solo Arena comparison. The existing stat projection owns arithmetic and source stacking.
const nativeComparisonColumns=[['hp','HP'],['atk','ATK'],['mag','MAG'],['def','DEF'],['mnd','SPR'],['spd','AGI'],['def-pen','DEF Piercing Rate'],['spr-pen','SPR Piercing Rate']];
function nativeComparisonModel(unit,gear,rules,skills,effects) {
  if(!unit?.id||!unit.statsByTier?.length)return null;
  const signature=signatureWeapon(unit,gear,rules)?.item;
  const members={number:1,items:{unit,gear1:signature},raw:{unit:unit.statsByTier.at(-1),gear1:{}},supports:[],params:new URLSearchParams()};
  const weapon=signature?teamGearRows(members,rules,2,effects,['gear1']):{rows:[],gear:[]};
  const bestowed=weapon.rows.filter(row=>row.unitExclusive&&row.bestowedEligibility==='eligible');
  const standing=teamWinners(bestowed);
  const base=members;
  const report=partyPermanentProjection(base,{rows:bestowed,gear:weapon.gear,ledger:bestowed},standing,skills,effects,null,null,[],[base],2);
  const other=dossierOtherModifiers(unit,skills,effects,{effects:bestowed.map(row=>({...row,counted:!row.conditional&&Number.isFinite(row.value)})),truststones:{perks:[],sets:[]}},[]);
  return {weapon:bestowed.length?statSlotName(signature):null,report,other,bestowed};
}
async function unitNativeComparison(url,matches,unitRows,state) {
  const params=new URLSearchParams(state);
  if(url.searchParams.get('layout')==='horizontal')params.set('layout','horizontal');
  const on=url.searchParams.get('compare')==='native';
  const link=(values={})=>{
    const q=new URLSearchParams(params);
    for(const [key,value] of Object.entries(values))if(value)q.set(key,String(value));
    return '/units'+(q.size?'?'+e(q.toString()):'')+'#native-unit-comparison';
  };
  const control='<nav id="native-unit-comparison" class="roster-view-controls" aria-label="Unit comparison"><a class="button client-enamel" href="'+link(on?{}:{compare:'native'})+'">'+(on?'Close native comparison':'Compare native unit stats')+'</a></nav>';
  if(!on)return control;
  const [gear,rules,skills,effects]=await Promise.all(['equipment','team-rules','abilities','effects'].map(tableData));
  const key=url.searchParams.get('comparison-sort');
  const sort=nativeComparisonColumns.some(([id])=>id===key)?key:'';
  const dir=url.searchParams.get('comparison-dir')==='asc'?'asc':'desc';
  const value=(item,k)=>item.model?.report.stats.find(row=>row.key===k);
  const numeric=(item,k)=>{
    const r=value(item,k);
    return r?.basicKnown!==false&&Number.isFinite(r?.value)?r.value:null;
  };
  const modelRows=matches.map(page=>({page,model:nativeComparisonModel(rosterUnitFor(page,unitRows),gear,rules,skills,effects)}));
  if(sort)modelRows.sort((a,b)=>{
    const av=numeric(a,sort),bv=numeric(b,sort);
    return av===null?(bv===null?0:1):bv===null?-1:(dir==='asc'?1:-1)*(av-bv);
  });
  const size=25,pages=Math.max(1,Math.ceil(modelRows.length/size)),page=Math.min(pages,Math.max(1,Math.floor(+url.searchParams.get('comparison-page'))||1));
  const sortLink=(id,label)=>'<th scope="col"'+(sort===id?' aria-sort="'+(dir==='asc'?'ascending':'descending')+'"':'')+'><a href="'+link({compare:'native','comparison-sort':id,'comparison-dir':sort===id&&dir==='desc'?'asc':'desc'})+'">'+e(label)+'</a></th>';
  const content=modelRows.slice((page-1)*size,page*size).map(row=>{
    const stats=nativeComparisonColumns.map(([k])=>{
      const stat=value(row,k),n=numeric(row,k);
      return '<td>'+(n===null?'Not verified':e((stat.estimated?'≈':'')+n+(stat.unit||'')))+'</td>';
    }).join('');
    const evidence=nativeComparisonColumns.flatMap(([k])=>{
      const stat=value(row,k);
      return !stat?.sources?.length?[]:['<li>'+e(stat.name+': '+stat.sources.map(({source,value})=>source+' '+(value>=0?'+':'')+value).join(' · '))+'</li>'];
    });
    const conditional=(row.model?.other||[]).filter(x=>x.scope!=='Always on'&&x.scope!=='Loadout');
    const conditionalList=conditional.map(x=>'<li>'+e(x.name+' '+x.display+' · '+x.source+' · '+x.scope+(x.turns?' · '+x.turns+' turns':''))+'</li>');
    const weapon=row.model?.weapon?e(row.model.weapon):'No personal weapon effect verified';
    const weaponEffects=(row.model?.bestowed||[]).map(effect=>{
      const name=teamEffectLabel(effect.type,effect.calc)||'Unlabeled archived effect';
      const label=Number.isFinite(effect.value)?teamEffectString(effect.type,effect.calc,effect.value):'Value not verified';
      const timing=effect.conditional?effect.conditionText||'Conditional; not included in standing totals':effect.note||'Standing';
      return '<li>'+e(name+' '+label+' · '+timing)+'</li>';
    }).join('');
    const weaponMarkup=weaponEffects?'<ul aria-label="Personal weapon bestowed effects">'+weaponEffects+'</ul>':'';
    return '<tr><th scope="row"><a href="/pages/'+e(row.page.slug)+'">'+e(row.page.title)+'</a></th>'+stats+'<td><details><summary>Sources and conditions</summary><p>'+weapon+'</p>'+weaponMarkup+'<ul>'+evidence.join('')+'</ul><p>Conditional kit or weapon effects shown separately:</p>'+(conditionalList.length?'<ul>'+conditionalList.join('')+'</ul>':'<p>None verified in this report.</p>')+'</details></td></tr>';
  }).join('');
  const pageLink=n=>link({compare:'native','comparison-sort':sort,'comparison-dir':dir,'comparison-page':n});
  return control+'<section aria-labelledby="native-compare-heading"><h2 id="native-compare-heading">Native unit comparison</h2><p>Solo Arena standing projection with maximum archived unit and job records and board. Includes eligible exact-unit signature bestowed effects only. No raw weapon stats, general equipment, optional supports, account bonuses, teammates or temporary effects in standing columns. Changing browser filters closes this view; reopen it to compare the new results.</p>'+
    '<p>'+modelRows.length+' matching units. Page '+page+' of '+pages+'. Approximate values are marked. Unverified values are not zero.</p>'+
    (content?'<div role="region" tabindex="0" aria-label="Scrollable native comparison" style="max-width:100%;overflow:auto"><table><thead><tr><th scope="col">Unit</th>'+nativeComparisonColumns.map(([id,label])=>sortLink(id,label)).join('')+'<th scope="col">Effect sources</th></tr></thead><tbody>'+content+'</tbody></table></div>':'<p>No matching units.</p>')+
    '<nav aria-label="Comparison pages">'+(page>1?'<a class="button" href="'+pageLink(page-1)+'">Previous comparison page</a>':'')+(page<pages?'<a class="button" href="'+pageLink(page+1)+'">Next comparison page</a>':'')+'</nav></section>';
}
