// Apply only the latest Raw tier from the approved CSV. The original archive
// blobs and the Dec. 6 archive fingerprint are not replaced by a stat patch.
function applyApprovedBsuStats(name,table,receipt=workshopApprovedBsu){
  if(name!=='units')return table;
  const patches=Object.entries(receipt.patches);
  // Validate the whole batch before applying any record. A later archive
  // may already include a row; that is an idempotent match, not a new edit.
  for(const [id,fields] of patches){
    const raw=table[id]?.statsByTier?.at(-1);
    for(const [key,[before,after]] of Object.entries(fields))
      if(!raw||![before,after].includes(raw[key]))throw Error('Approved BSU source conflict: '+id+' '+key);
  }
  for(const [id,fields] of patches){
    const old=table[id],raw={...old.statsByTier.at(-1)};
    for(const [key,[,after]] of Object.entries(fields))raw[key]=after;
    table[id]={...old,statsByTier:[...old.statsByTier.slice(0,-1),raw],
      statSource:receipt.source};
  }
  return table;
}
