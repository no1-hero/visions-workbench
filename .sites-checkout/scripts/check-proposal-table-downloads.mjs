import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
function csv(body){
 const rows=[];let line=[],item='',q=false;
 for(let i=0;i<body.length;i++){
  const c=body[i];
  if(q){if(c==='"'&&body[i+1]==='"'){item+='"';i++;}else if(c==='"')q=false;else item+=c;}
  else if(c==='"')q=true;
  else if(c===','){line.push(item);item='';}
  else if(c==='\n'){line.push(item);rows.push(line);line=[];item='';}
  else if(c!=='\r')item+=c;
 }
 assert.equal(q,false);for(const r of rows)assert.equal(r.length,rows[0].length);
 return rows;
}
const configs=[
 ['/rework-tracker?system=balance-proposals','&download=csv','wotv-kit-weapon-proposal.csv'],
 ['/rework-tracker?system=penetration-budget','&download=csv','wotv-penetration-budget-proposal.csv'],
 ['/hollow-knight/implementation','?format=csv','hollow-knight-gameplay-proposals.csv'],
 ['/hollow-knight/power-budget','?format=csv','hollow-knight-power-budget.csv']
];
const tables=[];
for(const [route,query,name] of configs){
 const page=await(await get(route)).text(); assert.ok(page.includes(query.replace('&','&amp;')+'" download'),route);
 const response=await get(route+query);
 assert.equal(response.status,200);assert.equal(response.headers.get('content-disposition'),'attachment; filename="'+name+'"');
 assert.match(response.headers.get('content-type'),/^text\/csv/);
 const body=await response.text();assert.ok(body.endsWith('\r\n'));
 tables.push(csv(body));
 const legacy=await get(route+query+'&schema=legacy');
 assert.equal(legacy.headers.get('content-disposition'),response.headers.get('content-disposition'));
 assert.notDeepEqual(csv(await legacy.text())[0],tables.at(-1)[0]);
}
const [kit,pen,hk,budget]=tables;
assert.deepEqual(kit[0],['unit','unit_id','change_id','mechanic','operation','status','field','archive_value','proposed_value','archive_record_ids']);
assert.ok(kit.some(row=>row[3]==='Highwind'&&row[6]==='maxPowerPct'&&row[7]==='240'&&row[8]==='200'));
assert.ok(kit.some(row=>row[2]==='aranea-07'&&row[6]==='moveOnlyPiercePen'&&row[7]==='40'&&row[8]==='0'));
assert.ok(kit.some(row=>row[2]==='violet-22'&&row[6]==='areaPen'&&row[8]==='20'));
assert.ok(!kit.slice(1).some(row=>row[4]==='retain'||row[8]===''||row[6].startsWith('preserve')));
assert.deepEqual(pen[0],['unit','source','rank','penetration_lane','archive_points','proposal_points','eligibility','server_status','notes']);
assert.equal(pen.length,14);
assert.deepEqual(pen.filter(row=>row[1]==='Elemental Spear').map(row=>row.slice(2,6)),[['+5','Area','0','20'],['+6','Area','0','20']]);
assert.ok(pen.filter(row=>row[1]==='Elemental Spear').every(row=>/Non-collaboration Earth spear main jobs/.test(row[6])));
assert.deepEqual(pen.filter(row=>row[1]==='Valiant (TEST)').map(row=>row.slice(2,6)),[['+5','Unit','20','20'],['+5','Physical DR','20','0']]);
assert.equal(pen.find(row=>row[1]==='Brass Knuckles')[7],'Needs confirmation');
assert.equal(hk.length,29);
assert.deepEqual(hk.find(row=>row[1]==='Sharpdart').slice(3),['20','0','4','0','165','1','ATK','physical','Pierce','Light']);
assert.deepEqual(hk.find(row=>row[1]==='Descending Dark').slice(9),['MAG','magic','Magic','Dark']);
assert.deepEqual(budget[0],['unit','group','item','prior_raw_points','revised_raw_points']);
assert.ok(budget.slice(1).every(row=>row[0]&&row[1]&&row[2]&&!/Kit total|Group subtotal/.test(row[2])&&row.slice(3).every(value=>!value||Number.isFinite(Number(value)))));
assert.equal(new Set(budget.slice(1).map(row=>row[0])).size,3);
const markup=await(await get('/rework-tracker?system=balance-proposals')).text();
assert.match(markup,/href="#source-SK_LW_AILT_M_2"/);
assert.match(markup,/id="source-SK_LW_AILT_M_2"/);
assert.match(markup,/href="#source-SK_VC_LW_EXIA_02_PVA"/);
const md=await get('/rework-tracker?system=balance-proposals&download=markdown');
assert.equal(md.headers.get('content-disposition'),'attachment; filename="wotv-balance-proposals.md"');
const doc=await md.text();
assert.match(doc,/## Unit and equipment changes/);assert.match(doc,/\[Kit and weapon CSV\]\(https:.*download=csv\)/);assert.match(doc,/### Aranea/);assert.match(doc,/Christmas Triple Strike/);assert.match(doc,/#source-SK_LW_AILT_M_2/);assert.match(doc,/BSU applies to regular versions/);
console.log('Compact CSV contracts, legacy downloads, proposal links and Markdown attachment checked.');
