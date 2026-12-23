// Private local match history. Every saved state is a validated, immutable snapshot.
const version=1,kind='wbel-match-ledger';
export const matchLedgerMaxBytes=750000;
const maxMatches=300,maxHistory=100;
const statuses=new Set(['pending','reported','disputed','confirmed']);
const actions=new Set(['create','save','dispute','review','confirm','reopen']);
const textFields={division:40,round:40,match:60,participantA:60,participantB:60,scheduled:16,zone:64,notes:1000};
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const lineControls=/[\x00-\x1f\x7f]/;
const notesControls=/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/;
const plainObject=input=>input!==null&&typeof input==='object'&&!Array.isArray(input)&&[Object.prototype,null].includes(Object.getPrototypeOf(input));
const exactKeys=(input,fields)=>plainObject(input)&&Object.keys(input).length===fields.length&&fields.every(key=>Object.hasOwn(input,key));
const canonical=s=>s.normalize('NFKC').replace(/\s+/g,' ').toLocaleLowerCase('en');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const timestamp=at=>typeof at==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(at)&&
  Number.isFinite(Date.parse(at))&&new Date(at).toISOString()===at;
function text(value,limit,field,multiline=false){
  if(typeof value!=='string'||value.length>limit||(multiline?notesControls:lineControls).test(value))
    throw Error('Enter valid '+field+' (up to '+limit+' characters).');
  return value.trim();
}
export function emptyMatchLedger(){return {kind,version,matches:[]};}
export function latestMatch(record){return record?.history.at(-1)?.snapshot??null;}
const keyFor=snapshot=>JSON.stringify([snapshot.division,snapshot.round,snapshot.match].map(canonical));
export function validateMatchSnapshot(input){
  if(!exactKeys(input,[...Object.keys(textFields),'scoreA','scoreB','status']))throw Error('Invalid match fields.');
  const match=Object.fromEntries(Object.entries(textFields).map(([field,limit])=>[field,text(input[field],limit,field,field==='notes')]));
  if(!match.division||!match.round||!match.match||!match.participantA||!match.participantB)
    throw Error('Enter the division, round, match label, and both participant labels.');
  if(canonical(match.participantA)===canonical(match.participantB))throw Error('Use two distinct participant labels.');
  if(!/^[A-Za-z][A-Za-z0-9_+.-]*(?:\/[A-Za-z0-9_+.-]+)*$/.test(match.zone))
    throw Error('Enter an IANA time zone, such as America/Chicago.');
  try{new Intl.DateTimeFormat('en',{timeZone:match.zone});}catch{throw Error('Enter a valid IANA time zone, such as America/Chicago.');}
  if(match.scheduled){
    const when=match.scheduled;
    if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(when)||!Number.isFinite(Date.parse(when+'Z'))||
      new Date(when+'Z').toISOString().slice(0,16)!==when)throw Error('Enter a valid local match date and time.');
  }
  if(!statuses.has(input.status))throw Error('Unrecognized match status.');
  for(const key of ['scoreA','scoreB']){
    const amount=input[key];
    if(amount!==null&&(!Number.isInteger(amount)||amount<0||amount>999))throw Error('Use whole-number scores from 0 to 999.');
    if((amount===null)!==(input.status==='pending'))throw Error('Enter both scores to report a result, or neither while pending.');
    match[key]=amount;
  }
  return {...match,status:input.status};
}
function normalizedEntry(entry,previous){
  if(!exactKeys(entry,['at','action','reason','snapshot'])||!actions.has(entry.action)||
    !timestamp(entry.at)||previous&&entry.at<previous.at)throw Error('Invalid match history entry or revision time.');
  const current=validateMatchSnapshot(entry.snapshot),reason=text(entry.reason,250,'reason',true);
  const prior=previous?.snapshot,from=prior?.status,to=current.status;
  if(entry.action==='create'){
    if(previous||!['pending','reported'].includes(to)||reason)throw Error('A match must start pending or reported.');
  }else if(entry.action==='save'){
    if(!previous||reason||from==='confirmed'||(from===to?false:!(from==='pending'&&to==='reported')))
      throw Error('Invalid edit. Confirmed results must be reopened before editing.');
  }else{
    const transitions={dispute:['reported','disputed'],review:['disputed','reported'],confirm:['reported','confirmed'],reopen:['confirmed','disputed']};
    const [expected,after]=transitions[entry.action];
    if(from!==expected||to!==after)throw Error('That status change is not allowed.');
    if(!same({...prior,status:to},current))throw Error('A status action cannot edit the saved details or scores.');
    if(entry.action==='confirm'?reason!=='' : !reason)throw Error('A reason is required for dispute, return to review, or reopening.');
  }
  return {at:entry.at,action:entry.action,reason,snapshot:current};
}
export function validateMatchLedger(input){
  if(!exactKeys(input,['kind','version','matches'])||input.kind!==kind||input.version!==version||
    !Array.isArray(input.matches)||input.matches.length>maxMatches)throw Error('Unrecognized or oversized WBEL match backup.');
  const ids=new Set(),contexts=new Set();
  const matches=input.matches.map(record=>{
    if(!exactKeys(record,['id','history'])||typeof record.id!=='string'||!idPattern.test(record.id)||
      ids.has(record.id)||!Array.isArray(record.history)||!record.history.length||record.history.length>maxHistory)
      throw Error('Invalid or repeated match record.');
    ids.add(record.id);
    const history=[];
    for(const entry of record.history)history.push(normalizedEntry(entry,history.at(-1)));
    const context=keyFor(history.at(-1).snapshot);
    if(contexts.has(context))throw Error('The division, round, and match label identify more than one match.');
    contexts.add(context);
    return {id:record.id,history};
  });
  const ledger={kind,version,matches};
  if(new TextEncoder().encode(JSON.stringify(ledger)).length>matchLedgerMaxBytes)throw Error('The local match history is too large.');
  return ledger;
}
export function parseMatchBackup(raw){
  if(typeof raw!=='string'||new TextEncoder().encode(raw).length>matchLedgerMaxBytes)throw Error('That match backup is too large.');
  let input;try{input=JSON.parse(raw);}catch{throw Error('The match backup is not valid JSON.');}
  return validateMatchLedger(input);
}
export function recordMatch(ledger,{id,snapshot,at}){
  const old=ledger.matches.find(row=>row.id===id),action=old?'save':'create';
  const next=validateMatchSnapshot(snapshot);
  if(old?.history.at(-1)?.snapshot?.status==='confirmed')throw Error('Reopen the confirmed result before editing.');
  if(old&&same(latestMatch(old),next))return ledger;
  const revision=normalizedEntry({at,action,reason:'',snapshot:next},old?.history.at(-1));
  const record={id,history:[...(old?.history??[]),revision]};
  return validateMatchLedger({...ledger,matches:old?ledger.matches.map(row=>row.id===id?record:row):[...ledger.matches,record]});
}
export function changeMatchStatus(ledger,{id,action,reason='',at}){
  const old=ledger.matches.find(row=>row.id===id);
  if(!old||!['dispute','review','confirm','reopen'].includes(action))throw Error('Choose a saved match to review.');
  const status={dispute:'disputed',review:'reported',confirm:'confirmed',reopen:'disputed'}[action];
  const entry=normalizedEntry({at,action,reason,snapshot:{...latestMatch(old),status}},old.history.at(-1));
  return validateMatchLedger({...ledger,matches:ledger.matches.map(row=>row.id===id?{id,history:[...row.history,entry]}:row)});
}
export function mergeMatchBackups(current,incoming){
  const matches=new Map(current.matches.map(row=>[row.id,row]));
  let added=0,extended=0;
  for(const item of incoming.matches){
    const saved=matches.get(item.id);
    if(!saved){matches.set(item.id,item);added++;continue;}
    const overlap=Math.min(saved.history.length,item.history.length);
    if(!same(saved.history.slice(0,overlap),item.history.slice(0,overlap)))
      throw Error('A backup record conflicts with saved history. Nothing was replaced.');
    if(item.history.length>saved.history.length){matches.set(item.id,item);extended++;}
  }
  return {ledger:validateMatchLedger({...current,matches:[...matches.values()]}),added,extended};
}
