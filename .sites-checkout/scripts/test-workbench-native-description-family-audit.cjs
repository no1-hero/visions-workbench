const a=require('node:assert/strict'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({acceptDownloads:false});
 if(process.argv[2])await p.route(root+'/app.js',r=>r.fulfill({path:process.argv[2],contentType:'application/javascript'}));
 const res=await p.goto(root+'?unit=UN_FF7_P_AERT');
 await p.waitForFunction(()=>typeof data!=='undefined'&&data.units.length===11);
 const x=await p.evaluate(()=>{
   const ids=new Set(data.units.flatMap(u=>u.records)),missing=[],bad=[],counts={units:data.units.length,skills:0,localized:0,direct:0,recognized:0,opaque:0};
   const unsupported={};
   for(const k of ids){
     const r=data.records[k];
     if(r?.table!=='Skill')continue;
     const action=r.raw,wording=exactRecordText(r,'Expr');counts.skills++;
     if(wording){
       counts.localized++;
       if(workbenchAbilityDescription(action,workbenchDescriptionBuff,{baseline:action,wording})!==displayEnglish(wording).trim())bad.push(r.id);
     }else missing.push(r.id);
     if(action.type!==1||action.timing!==0)continue;
     for(const lane of ['s_buffs','t_buffs']){
       for(const id of action[lane]||[]){
         const raw=workbenchDescriptionBuff(id);counts.direct++;
         if(nativeDescriptionEffect(action,raw,lane))counts.recognized++;
         else{counts.opaque++;const sig=(raw?effectLanes({raw}).map(n=>raw['type'+n]+'/'+raw['calc'+n]).join('+')||'no slots':'unresolved');unsupported[sig]=(unsupported[sig]??0)+1;}
       }
     }
   }
   const r=data.records['Skill:SK_FF7_EC_AERT_C_01B'],native=workbenchDescriptionBuff,wording=exactRecordText(r,'Expr');
   const withEffect=(buff,lane='t_buffs')=>{
     const id='QA_new',action={...r.raw,[lane]:[...(r.raw[lane]||[]),id]};let held=false;
     const text=workbenchAbilityDescription(action,k=>k===id?buff:native(k),{baseline:r.raw,wording,onUnresolved:x=>{held=x;}});
     return {text,held};
   };
   const core={turn:3,timing:1,chktiming:1,chktgt:0,type1:21,calc1:2,val1:-10,val11:-20,type2:23,calc2:2,val2:-10,val21:-20};
   const resistance={turn:3,timing:1,chktiming:1,chktgt:0,type1:311,calc1:50,val1:25,val11:40};
   const support={turn:3,timing:2,chktiming:1,chktgt:0,type1:105,calc1:30,val1:10,val11:25,type2:106,calc2:30,val2:10,val21:25};
   const selfHeal={timing:2,chktiming:1,chktgt:0,type1:1,calc1:11,val1:25,val11:25};
   return {counts,missing,bad,unsupported,
       stats:withEffect(core),resistance:withEffect(resistance),ward:withEffect(support,'s_buffs'),
       recovery:withEffect(selfHeal,'s_buffs'),unknown:withEffect({...core,id2:'NATIVE_TRIGGER_OR_CONDITION'})};
 });
 a.equal(x.counts.skills,407);a.equal(x.counts.localized,380);a.equal(x.missing.length,27);
 a.deepEqual(x.bad,[]);
 a.match(x.stats.text,/^Lowers target's ATK\/MAG for 3 turns, then deals Dmg/);a.equal(x.stats.held,false);
 a.match(x.resistance.text,/^Lowers a set percentage of Area Attack Res of .* for 3 turns, then deals Dmg/);
 a.match(x.ward.text,/bestows Protect\/Shell on self for 3 turns\.$/);a.equal(x.ward.held,false);
 a.match(x.recovery.text,/recovers a set percentage of own HP\.$/);a.equal(x.recovery.held,false);
 a.equal(x.unknown.held,true);a.doesNotMatch(x.unknown.text,/ATK\/MAG/);
 console.log('PASS Build',res.headers()['x-workshop-local-revision'],JSON.stringify(x.counts));
 console.log('Unmatched direct-link signatures (not feature percentage)',JSON.stringify(x.unsupported));
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
