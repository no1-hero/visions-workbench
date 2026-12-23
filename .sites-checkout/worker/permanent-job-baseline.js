// Max historical job baseline, not a unit's final Lv. 140 stat sheet.
// permanentJobData is injected by the Worker build; tests can pass an archive fixture explicitly.
// Workshop-only proposals target the displayed Basic column, after job levels.
const workshopBasicPlaytestStats=Object.freeze({
  UN_PRS5_P_QUNT:Object.freeze({hp:4050,atk:340,mag:464}),
});
const workshopBasicPlaytestSource='Workshop playtest · Basic adjustment';
const permanentJobStatKeys=['hp','mp','ap','atk','mag','dex','spd','luk'];
function permanentJobBaseline(unit,raw=unit?.statsByTier?.at(-1),data=permanentJobData){
  const record=unit?.id&&Object.hasOwn(data.records,unit.id)?data.records[unit.id]:null;
  const unavailable=(reason)=>({status:'unavailable',reason,baseline:null,delta:{},missing:[],source:data.source});
  if(!record||!raw)return unavailable('Unit or its archived base stats were not found.');
  const tiers=unit.statsByTier;
  if(record.tiers<2||!Array.isArray(tiers)||tiers.length!==record.tiers)
    return unavailable('This unit does not have a verified maximum stat tier.');
  if(!Array.isArray(unit.jobs)||unit.jobs.length!==record.jobs.length||record.jobs.some((job,i)=>job.originalJob!==unit.jobs[i]?.id))
    return unavailable('Unit jobs do not match the verified archive route.');
  const keys=permanentJobStatKeys.filter(key=>Object.hasOwn(record.base,key));
  const agreesWithBaseline=key=>{
    if(raw[key]===record.base[key])return true;
    const edit=unit.formationTestStats?.[key];
    if(edit&&edit.before===record.base[key]&&edit.after===raw[key])return true;
    const patch=typeof workshopApprovedBsu!=='undefined'&&unit.statSource?.sha256===workshopApprovedBsu.source.sha256?
      workshopApprovedBsu.patches[unit.id]?.[key]:null;
    return Array.isArray(patch)&&patch[0]===record.base[key]&&patch[1]===raw[key];
  };
  if(!keys.length||keys.some(key=>!Number.isSafeInteger(raw[key])||!agreesWithBaseline(key)||raw[key]!==tiers.at(-1)?.[key]))
    return unavailable('Selected tier or unit stats do not match this verified archive baseline.');
  const missing=record.jobs.filter(job=>!job.rankJob||!Number.isSafeInteger(job.weight)||keys.some(key=>!Number.isSafeInteger(job.values[key])));
  if(missing.length)return {status:'partial',reason:'One or more maximum job ranks could not be verified.',baseline:null,delta:{},missing:missing.map(row=>row.job),source:data.source};
  const delta={},baseline={...raw};
  for(const key of keys){
    const weighted=record.jobs.reduce((sum,job)=>sum+job.values[key]*job.weight,0)+
      (Number.isSafeInteger(unit.formationTestJobGrowth?.[key])?unit.formationTestJobGrowth[key]:0);
    // Combined scaling first: Job.ranks uses 10,000 per whole, and weight uses 100 per whole.
    delta[key]=Math.floor(raw[key]*weighted/1000000);
    baseline[key]=raw[key]+delta[key];
  }
  const playtestDelta={};
  const target=Object.hasOwn(workshopBasicPlaytestStats,unit.id)?workshopBasicPlaytestStats[unit.id]:null;
  if(target)for(const [key,value] of Object.entries(target)){
    playtestDelta[key]=value-baseline[key];
    baseline[key]=value;
  }
  return {status:'historical-max-job',baseline,delta,playtestDelta,missing:[],source:data.source,
    jobs:record.jobs.map(({job,rankJob,role,rankRows,weight})=>({job,rankJob,role,rankRows,weight}))};
}
