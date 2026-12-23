// Raw developer handoffs are derived from curated public proposals, not private notes.
const workshopBsuArchiveFields=['hp','mp','ap','atk','mag','dex','spd','luk'];
function workshopBsuRawCsv(packet,rollback=false){
  const rows=new Map();
  function add(cohort,id,index,before,after){
    const field=workshopBsuArchiveFields[index];
    if(!field||!/^UN_[A-Z0-9_]+$/.test(id)||!Number.isSafeInteger(before)||!Number.isSafeInteger(after))
      throw new Error('Invalid raw BSU row');
    if(before===after)return;
    const key=id+'|'+field,old=rows.get(key);
    if(old){
      if(old[3]!==before||old[4]!==after)throw new Error('Conflicting raw BSU target');
      return;
    }
    rows.set(key,[id,cohort,field,before,after]);
  }
  for(const [cohort,group] of [['original',packet.units],['collaboration',packet.collabs]])
    for(const [id,,,,stats] of group)stats.forEach(([before,after],i)=>add(cohort,id,i,before,after));
  for(const row of packet.variants??[])
    row.testBefore.forEach((before,i)=>add('test',row.testId,i,before,row.testTarget[i]));
  // The separate Prompto addendum already appears in the TEST reconciliation.
  for(const [name,stat,before,after] of packet.addenda??[]){
    const row=packet.variants?.find(unit=>unit.name+' (TEST)'===name);
    if(!row)throw new Error('Unmapped BSU addendum');
    add('test',row.testId,packet.stats.indexOf(stat),before,after);
  }
  return [
    'unit_id,cohort,field,raw_before,raw_after',
    ...[...rows.values()].map(([id,cohort,field,before,after])=>[id,cohort,field,...(rollback?[after,before]:[before,after])].join(','))
  ].join('\r\n')+'\r\n';
}
function workshopProposalDownload(id,{rollback=false}={}){
  const bsu=id==='bsu-all';
  const filename=bsu?(rollback?'wotv-bsu-rollback.csv':'wotv-bsu-raw-proposal.csv'):'wotv-kit-weapon-raw-proposal.json';
  const body=bsu?workshopBsuRawCsv(workshopBsuProposal,rollback):JSON.stringify(workshopRawKitProposal(),null,2)+'\n';
  return new Response(body,{headers:{
    'content-type':bsu?'text/csv; charset=utf-8':'application/json; charset=utf-8',
    'content-disposition':'attachment; filename="'+filename+'"',
    'cache-control':'no-store','x-content-type-options':'nosniff'
  }});
}

// Escape CSV fields and keep spreadsheet formula-like text inert.
function proposalCsvCell(value){
  let raw=value==null?'':typeof value==='object'?JSON.stringify(value):String(value);
  if(typeof value==='string'&&/^\s*[=+\-@]/.test(raw)&&!/^[-+]?\d+(?:\.\d+)?$/.test(raw))raw="'"+raw;
  return /[",\r\n]/.test(raw)?'"'+raw.replaceAll('"','""')+'"':raw;
}
function proposalTableDownload(filename,columns,rows){
  if(new Set(columns).size!==columns.length||rows.some(row=>row.length!==columns.length||row.some(value=>
    value!=null&&(typeof value==='number'?!Number.isFinite(value):!['string','boolean'].includes(typeof value)))))
    throw new Error('Invalid proposal table');
  return proposalCsvDownload(filename,columns,rows);
}
function proposalCsvDownload(filename,columns,rows){
  return new Response([columns,...rows].map(row=>row.map(proposalCsvCell).join(',')).join('\r\n')+'\r\n',{headers:{
    'content-type':'text/csv; charset=utf-8','content-disposition':'attachment; filename="'+filename+'"',
    'cache-control':'no-store','x-content-type-options':'nosniff'
  }});
}
function proposalLeafValues(value,prefix='',result=new Map()){
  if(value&&typeof value==='object'&&Object.keys(value).length){
    for(const [key,entry] of Object.entries(value))proposalLeafValues(entry,prefix?prefix+'.'+key:key,result);
  }else result.set(prefix||'value',value);
  return result;
}
function workshopKitProposalCsv({legacy=false}={}){
  const packet=workshopRawKitProposal();
  const units=[...packet.units,{displayName:'Christmas Triple Strike',changes:packet.visionCardAbility.changes}];
  const references=refs=>[...new Set(Object.values(refs??{}).flatMap(entries=>
    Array.isArray(entries)?entries.map(row=>row.id).filter(Boolean):[]))].join(' | ');
  if(!legacy){
    const valueRows=units.flatMap(u=>u.changes.flatMap(c=>{
      // A retained effect is useful context in the report, not an edit row.
      if(['retain','select_exact_components'].includes(c.operation))return [];
      const before=proposalLeafValues(c.archiveBaseline),after=proposalLeafValues(c.proposed);
      if(after.get('moveOnlyPiercePenRemoved')===true&&before.has('moveOnlyPiercePen')){
        after.delete('moveOnlyPiercePenRemoved');
        after.set('moveOnlyPiercePen',0);
      }
      const beforeAlias={areaPen:'areaPenGrant',unitPen:'unitPenGrant'};
      const numericReplacement=typeof c.archiveBaseline==='number'&&c.operation==='replace_component';
      const dataFields=[...after].filter(([field,value])=>value!=null&&typeof value!=='object'&&
        !/^(?:preserve|retain|keep|unchanged|dont|noPlus|noReplacement|noEquipmentTransfer|doNotUse|carryForward|occupies)/i.test(field));
      const recordIds=references(c.archiveRecords);
      return dataFields.flatMap(([field,value])=>{
        const priorKey=before.has(field)?field:beforeAlias[field];
        const prior=numericReplacement?c.archiveBaseline:before.get(priorKey);
        if(prior===value)return [];
        // Scalar archive values represent the thing being removed, not the
        // proposed archive effect-type code (e.g. +40 != effect code 368).
        const removal=/^removedEffectTypes?(?:\.|$)/.test(field);
        const outField=removal?'removedEffectType':field;
        return [[u.displayName,u.archiveUnitId??'',c.changeId,c.mechanic,c.operation,c.status,outField,
          removal?'':prior??'',value,recordIds]];
      });
    }));
    return proposalTableDownload('wotv-kit-weapon-proposal.csv',
      ['unit','unit_id','change_id','mechanic','operation','status','field','archive_value','proposed_value','archive_record_ids'],valueRows);
  }
  const rows=units.flatMap(u=>u.changes.flatMap(c=>{
    const before=proposalLeafValues(c.archiveBaseline),after=proposalLeafValues(c.proposed),refs=c.archiveRecords??{};
    const ids=Object.values(refs).flatMap(entries=>Array.isArray(entries)?entries.map(r=>r.id).filter(Boolean):[]);
    return [...new Set([...before.keys(),...after.keys()])].map(key=>[
      u.displayName,u.archiveUnitId??'',c.changeId,c.mechanic,c.operation,c.status,key,
      before.has(key)?JSON.stringify(before.get(key)):'',after.has(key)?JSON.stringify(after.get(key)):'',
      [...new Set(ids)].join(' | '),c.mappingNote??''
    ]);
  }));
  return proposalCsvDownload('wotv-kit-weapon-proposal.csv',['unit','unit_id','change_id','mechanic','operation','status','field','archive_value','proposed_value','archive_record_ids','mapping_note'],rows);
}

function workshopProposalMarkdown(){
  const packet=workshopBalancePacket;
  // Use the public Site URL even when previewed or requested on an internal host.
  const base='https://visions-workshop.compassionatebush5.chatgpt.site';
  const tracker=base+'/rework-tracker';
  const links=[
    ['BSU CSV',tracker+'?system=bsu-all&download=raw'],
    ['Kit and weapon CSV',tracker+'?system=balance-proposals&download=csv'],
    ['Penetration budget CSV',tracker+'?system=penetration-budget&download=csv'],
    ['BSU rollback CSV',tracker+'?system=bsu-all&download=rollback'],
    ['Hollow Knight gameplay CSV',base+'/hollow-knight/implementation?format=csv'],
    ['Hollow Knight power budget CSV',base+'/hollow-knight/power-budget?format=csv']
  ].map(([name,href])=>'- ['+name+']('+href+')').join('\n');
  const mdRefs=raw=>proposalAbilityRefs(raw).map(a=>'['+(a.name||a.id).replace(/[\[\]]/g,'')+']('+tracker+'?system=balance-proposals#source-'+a.id+')').join(' · ');
  const units=packet.units.map(row=>[
    '### '+row.name,
    '[Archive reference]('+base+(row.compare?'/rework-tracker?proposal=':'/pages/')+encodeURIComponent(row.slug)+')',
    ...row.proposal.map(line=>'- '+line),
    'Ability refs: '+mdRefs(workshopRawKitProposal().units.find(u=>u.changes.some(c=>c.changeId.startsWith(row.id+'-'))))
  ].join('\n')).join('\n\n');
  return new Response(['# WOTV balance proposals','Proposal only. Base stat updates and kit changes are separate.',
    '## Direct downloads\n'+links,
    '## Base Stat Update\n691 raw edits across 159 unit records. BSU applies to regular versions of units that also have a TEST variant. Regular and TEST are separate records. The CSV has regular-version edits for Joker, Queen and Violet; regular Aileen, Aranea, Noctis and Prompto have no new targets in this export. TEST-only kit changes stay on TEST.',
    '## Unit and equipment changes\n'+units,
    '## '+packet.tournament.title+'\n'+packet.tournament.proposed+'\n\n'+packet.tournament.baseline+'\n\nAbility refs: '+mdRefs(workshopRawKitProposal().visionCardAbility)
  ].join('\n\n')+'\n',{headers:{'content-type':'text/markdown; charset=utf-8','content-disposition':'attachment; filename="wotv-balance-proposals.md"','cache-control':'no-store','x-content-type-options':'nosniff'}});
}
