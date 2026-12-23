const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
const cases=[
 ['UN_FF7_P_CLUD','AF_LW_RNG_001','SK_LW_RNG_001_5','BUFF_LW_AF_WIND_PA_1_S','s_buffs','Caster','gear2','Rhinestone Ring','Wind Attack'],
 ['UN_FF7_P_CLUD','AF_LW_BSW_016','SK_LW_AF_WIND_PA_1','BUFF_LW_RNG_001_5_S','s_buffs','Caster','gear1','Sable Storm','Poison Res'],
 ['UN_FF7_P_AERT','AF_LW_ROD_004','SK_LW_ROD_004_5','BUFF_LW_TIM_M_1_T','t_buffs','Ability targets','gear1','Healing Staff','Haste']
];
(async()=>{const m=await(await fetch(root+'/data')).json(),b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{for(const [uid,id,grant,donor,lane,target,slot,itemName,label] of cases.slice(2)){
 const p=await b.newPage({viewport:{width:1440,height:950},acceptDownloads:false}),err=[];p.setDefaultTimeout(12000);p.on('pageerror',e=>err.push(e.message));await p.route(/review-zip|download/i,r=>r.abort());
 const raw=await(await fetch(root+'/artifact-source?'+new URLSearchParams({id,unit:uid,revision:m.revision}))).json(),group=raw.grantGroups.find(g=>g.grant===grant&&g.ordinal===0);a.ok(group);
 const donorGraph=await(await fetch(root+'/template-search?'+new URLSearchParams({experiment:donor,revision:m.revision}))).json(),donorRaw=donorGraph.nodes.find(n=>n.table==='Buff'&&n.id===donor).raw;
 await p.goto(root+'?unit='+uid);const ready=()=>p.waitForFunction(id=>typeof data!=='undefined'&&data?.records&&unit?.id===id,uid);await ready();
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable takeover gear '+id);await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
 const nav=p.getByRole('navigation',{name:'Kit editor sections'});const go=async()=>{await p.locator('#kitTab').click();await click(nav,'Equipment');};await go();await click(p,'Browse eligible gear');
 const picker=p.locator('dialog[open]').last();await picker.getByRole('searchbox',{name:'Search eligible equipment'}).fill(id);const tile=picker.locator('[data-formation-gear="'+id+'"]');await tile.waitFor();await click(tile,'Edit equipment in TEST');
 const d=p.locator('dialog[open]').last();await d.getByRole('button',{name:'Save to TEST',exact:true}).waitFor();await click(d,'Cancel');
 const row=p.locator('[data-workbench-gear="'+id+'"] [data-native-grant="'+grant+'"][data-native-ordinal="0"]');await click(row,'Copy ability to TEST item');await d.locator('[data-gear-ability-template="'+grant+'"]').click();await click(d,'Save copy to recorded ranks');if(await d.isVisible())throw Error(await d.innerText());await p.reload();await ready();
 const restoreCard=async()=>{await go();await p.locator('[data-workbench-gear-key="'+id+'"]').click();await click(row,'Edit ability');await click(d,'Effects');};
 const save=async()=>{await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.innerText());await p.reload();await ready()};
 const snap=()=>p.evaluate(({id,grant,lane})=>{const v=variants[unit.id],ac=copies[v.kit['Artifact:'+id]],g=materializeFullFork(unit),c=Object.values(copies).find(x=>x.externalSkillFor?.artifact===id&&x.externalSkillFor.grant===grant),skill=g['Skill:'+c.iname],base=data.records['Skill:'+grant].raw;return{copy:ac.iname,skill,base,item:g['Artifact:'+ac.iname],source:data.records['Artifact:'+id].raw,extra:(skill[lane]||[]).slice((base[lane]||[]).length).map(b=>g['Buff:'+b]),links:c.attachments||[]}}, {id,grant,lane});
 const initial=await snap();
 await restoreCard();await d.getByText('Add effect or link a template',{exact:true}).click();await click(d,'Add custom effect');await d.getByRole('combobox',{name:'Custom effect recipient'}).selectOption(lane);await d.getByRole('searchbox',{name:'Find a custom effect'}).fill(donor);const choice=d.locator('[data-custom-effect-references] [data-catalog-record="'+donor+'"]');await click(choice,'Use in TEST');await click(choice.getByRole('group',{name:'Assign copied effect'}),target);await save();
 const added=await snap();a.equal(added.extra.length,1);const owned=added.extra[0];a.deepEqual({...owned,iname:donor},donorRaw);a.deepEqual(added.base,initial.base);a.deepEqual(added.source,raw.raw);
 const expected=structuredClone(raw.raw);expected.iname=added.copy;for(const [k,o] of group.paths)expected[k][o]=added.skill.iname;a.deepEqual(added.item,expected);
 const wait=p.waitForResponse(x=>x.url().endsWith('/unit-builder/import')&&x.request().method()==='POST');await click(p,'Formation View');const response=await wait;a.equal(response.status(),200,await response.text());const graph=response.request().postDataJSON().privateFormation.kitEditorGraph;a.deepEqual(graph.rows['Artifact:'+added.copy],added.item);a.deepEqual(graph.rows['Buff:'+owned.iname],owned);
 const panel=p.locator('#workbenchFormationPanel');await panel.locator('.formation-grid').waitFor();await panel.locator('[data-party-formation-field="'+slot+'"]').first().click();const dialog=panel.getByRole('dialog').filter({hasText:'Choose Equipment'});await dialog.locator('[data-party-pick-query]').fill(itemName);const tile2=dialog.locator('[data-party-pick-result]').filter({hasText:new RegExp('Private TEST copy / '+id+'(?:\\s|$)')});await tile2.waitFor();const pick=await tile2.innerText();console.log('PICK',id,pick);if(lane==='s_buffs')a.match(pick,new RegExp(label,'i'));await tile2.click();await p.waitForTimeout(400);
 await panel.locator('[data-formation-ability-picker]').first().click(); const modal=panel.locator('dialog.formation-ability-picker-dialog'); await modal.waitFor(); const ability=modal.locator('[data-party-ability="Cura"]').first();await ability.waitFor();
const reportMarkup=await ability.locator('xpath=following-sibling::template[1]').evaluate(x=>x.content.textContent);
a.match(reportMarkup,/Haste/i);a.match(reportMarkup,/TEST values/i);console.log('CURATED REPORT',reportMarkup.slice(0,1500));
await ability.click();const activeReport=panel.locator('dialog[open]').last();await activeReport.waitFor();a.match(await activeReport.innerText(),/Haste/i);await p.keyboard.press('Escape');if(await modal.isVisible())await p.keyboard.press('Escape');
const lines=await panel.locator('[data-stat-detail-row]').evaluateAll(xs=>xs.map(x=>[x.dataset.statDetailRow,x.textContent]).filter(x=>/wind|poison/i.test(x[1])&&/TEST/.test(x[1])));console.log('STATS',id,JSON.stringify(lines));
 await restoreCard();await d.getByRole('button',{name:/^Remove attached effect:/}).last().click();await save();const clean=await snap();a.deepEqual(clean.extra,[]);a.deepEqual(clean.source,raw.raw);a.deepEqual(clean.skill,initial.skill);a.deepEqual(err,[]);console.log('PASS',id,grant,'native donor',donor,'private attach/reload/Formation/equip/remove/reload');
 await p.close();
 }}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});




