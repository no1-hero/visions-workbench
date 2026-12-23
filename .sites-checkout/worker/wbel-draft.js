import {checkWbelLineup} from './wbel-rules.v1.js';

export const seats=[8,20,32,40];
export function newDraft(size=8,order='linear'){
  if(!seats.includes(size)||!['linear','snake'].includes(order))throw new Error('Invalid board settings.');
  return {version:1,size,order,picks:[]};
}
export function nextPick(s){
  const round=Math.floor(s.picks.length/s.size), idx=s.picks.length%s.size;
  return round>=6?null:{round:round+1,seat:s.order==='snake'&&round%2?s.size-idx:idx+1,number:s.picks.length+1};
}
export function seatCore(s,seat){return s.picks.filter(p=>p.seat===seat).map(p=>p.unit);}
export function pickProblem(s,roster,unit){
  const n=nextPick(s),row=Object.hasOwn(roster,unit)?roster[unit]:null;
  if(!n)return 'The board is complete.';
  if(!row)return 'Unlisted unit.';
  if(row.eligible!==true)return row.eligible===false?'Banned by the supplied sheet.':'Eligibility needs confirmation.';
  if(![1,2,3].includes(row.tier))return 'Tier needs confirmation.';
  if(s.picks.some(p=>p.unit===unit))return 'Already drafted on this board.';
  const core=[...seatCore(s,n.seat),unit];
  const issues=checkWbelLineup({core},roster).coreIssues.filter(x=>!x.startsWith('Choose six core units'));
  if(issues.length)return issues[0];
  const missing=[2,3].filter(t=>!core.some(id=>roster[id].tier===t)).length;
  if(6-core.length<missing)return 'Leave room for one Tier 2 and one Tier 3.';
  return '';
}
export function addPick(s,roster,unit){
  const problem=pickProblem(s,roster,unit);
  if(problem)throw new Error(problem);
  return {...s,picks:[...s.picks,{...nextPick(s),unit}]};
}
export function restoreDraft(raw,roster){
  if(raw?.version!==1||!Array.isArray(raw.picks))throw new Error('Unrecognized draft file.');
  let s=newDraft(raw.size,raw.order);
  if(raw.picks.length>s.size*6)throw new Error('Too many picks.');
  for(const p of raw.picks){
    const n=nextPick(s);
    if(!p||p.seat!==n.seat||p.round!==n.round||p.number!==n.number||typeof p.unit!=='string')throw new Error('Pick order does not match this board.');
    s=addPick(s,roster,p.unit);
  }
  return s;
}
export function firstQueued(s,roster,queue){
  return queue.find(unit=>!pickProblem(s,roster,unit))??null;
}
