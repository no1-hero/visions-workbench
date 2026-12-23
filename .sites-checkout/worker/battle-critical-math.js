// Shared Workshop workbook model. Inputs and output are percentage points.
export const criticalRate=x=>25*x.dex**.35+x.crit-20*x.luck**.37-x.avoid;

const battleHealFloor=x=>Math.floor(x+Number.EPSILON*Math.max(1,Math.abs(x))*8);
export const healingEstimate=(x)=>{
  const healPower=Math.max(0,1+(x.up-x.down)/100);
  return {mag:battleHealFloor(battleHealFloor(x.mag*x.modifier/100*healPower)*(x.caster+x.target)/100),
    hp:x.health*x.hpRate/100*healPower};
};
