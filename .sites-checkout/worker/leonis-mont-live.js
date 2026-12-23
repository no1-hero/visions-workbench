// Named server changes over the December 6 archive. The server has not supplied
// new raw IDs for the granted on-attack effect; keep it explicitly out of effectIds.
const montLiveDescriptions={
  SK_LW_MONT_10_M_1:"Removes Protect from targets within range, then lowers their DEF (−25), Debuff Reduction Rate and Reaction Block Rate & raises their Phys Dmg taken for 3 turns & raises own Area Attack Res Piercing Rate (40) for 3 turns, then deals 2-Hit Dmg (L) & deals significantly greater Dmg if caster is bestowed with Haste/Reraise/Follow-up & seals their Barrier Destruction for 3 turns. Then activates Leonis Barrier: removes all Debuffs from self & recovers 40% of own Max HP & raises own Hate (+5), Slash Attack Res (+20), Magic Attack Res (+20), Unit Attack Res (+20) and Area Attack Res (+20) for 3 turns & bestows a barrier on self that reduces Dmg by 50% (3 hits).",
  SK_LW_MONT_10_S_4:"For 4 turns, grants Boost (AGI and ATK) and an effect to self and allies within area that lowers the attack target’s Area Attack Res by 20 before damage. Bestows a barrier on self that reduces Dmg by 50% (4 hits) & bestows Haste on self & raises own All-Element Res (20) & Boost: raises own Phys Dmg for 4 turns, then raises own CT (S).",
  SK_LB_LW_MONT_10_B:"Removes Phys Dmg Reduction and Phys Dmg Reduction by Area from targets within range & crushes their Area Attack Res (60%) for 3 turns, then deals Dmg (XL) with high accuracy & pulls them 1 tile. Element Chain continues. Raises own Area Attack Res Piercing Rate for 3 turns & recovers 40% of own Max HP at the start of each of the next 3 turns.",
  SK_LB_LW_MONT_10_B_CH:"Enhances Leonis Will Never Fall!: also raises own Area Attack Res Piercing Rate & recovers 40% of own Max HP at the start of each of the next 3 turns."
};
function applyMontLiveBalance(name, table, provenance){
  if(name==='abilities'){
    const remove=(id,side,buff)=>{
      const row=table[id];
      if(row?.effectIds?.[side])row.effectIds[side]=row.effectIds[side].filter(key=>key!==buff);
    };
    remove('SK_LW_MONT_10_M_1','self','BUFF_LW_MONT_10_M_1_LB_MDR');
    remove('SK_LW_MONT_10_S_4','target','BUFF_LW_MONT_10_S_4_2');
    remove('SK_LB_LW_MONT_10_B','self','BUFF_LB_LW_MONT_03_B_2');
    if(table.SK_LW_MONT_10_S_4?.data?.barrier){
      Object.assign(table.SK_LW_MONT_10_S_4.data.barrier,{scut:50,ecut:50});
    }
    for(const [id,description] of Object.entries(montLiveDescriptions)){
      const row=table[id];
      if(!row)continue;
      row.description=description;
      row.liveBalance={...provenance,...(id==='SK_LW_MONT_10_S_4'?{
        confirmedEffects:[{
          provenance:'Server-confirmed live mechanic; archive effect ID not yet available.',
          grantsTo:'self-and-allies-in-area',durationTurns:4,
          trigger:'on-attack',timing:'before-damage',affects:'attack-target',
          stat:'areaAttackRes',change:-20
        }]
      }:{})};
    }
  }else if(name==='effects'){
    for(const [id,fields] of [
      ['BUFF_LW_MONT_10_M_1_DN',{val11:-25}],
      ['BUFF_LW_MONT_10_M_1_LB_RES',{val11:5,val21:20,val31:20,val41:20,val51:20}]
    ]){
      const row=table[id];
      if(!row?.data)continue;
      Object.assign(row.data,fields);
      row.liveBalance={...provenance,rank:'max'};
    }
    const boosts=table.BUFF_LW_MONT_10_S_4;
    if(boosts?.data?.id2==='BUFF_LW_MONT_10_S_4_AD2'&&boosts.data.id4==='BUFF_LW_MONT_10_S_4_AD4'){
      // Preserve the existing AGI and ATK attachments, not Luck or MAG.
      Object.assign(boosts.data,{type2:boosts.data.type3,calc2:boosts.data.calc3,id2:boosts.data.id3});
      for(const field of ['type3','calc3','id3','type4','calc4','id4'])delete boosts.data[field];
      boosts.liveBalance=provenance;
    }
  }
  return table;
}
