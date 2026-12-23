import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const bundle=await readFile('dist/server/index.js','utf8');
const {default:worker,tableData}=await import('data:text/javascript;base64,'+Buffer.from(bundle+'\nexport {tableData};').toString('base64'));
const DB={prepare(){return {bind(){return this},async first(){return null},async all(){return {results:[]}}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const env={DB,WORKSHOP_OWNER_EMAIL:'owner@example.test'};
const response=(path,owner=false)=>worker.fetch(new Request('https://workshop.test'+path,{headers:owner?{'oai-authenticated-user-email':'owner@example.test'}:{}}),env);
const get=async(path,owner)=>{const r=await response(path,owner);assert.equal(r.status,200,path);return r.json();};
const archive=await tableData('materia');
const orderedGroups=['Core Stats','Accuracy, Evasion & Critical','Status Resistances','Element & Attack Resistance','Debuff Resistance',
  'Resources, Healing & Timing','Element & Attack Power','Penetration','Other'];
const allTypes=['SLASH','STRIKE','PIERCE','MISSILE','MAGIC'];
const elements=['FIRE','WATER','LIGHTNING','EARTH','WIND','ICE','LIGHT','DARK'];
const expectPens=['DEFENSE_PENETRATION','SPIRIT_PENETRATION',...allTypes.map(t=>'RES_'+t+'_ATK_PENETRATION')];
const expectAttacks=[...elements,...allTypes].map(t=>t+'_ATK');
const expectResources=['ACQUIRED_AP','ATTACK_ACTIVATION_TIME','HEAL_POWER','INCREASE_REACTION_BLOCK_CHANCE'];
const keys=options=>Array.from(options, row=>archive.skills[row.id??row.value][0][0]);
const stoneId='IT_AW_MT_H_UR_AP';
const fixture='?view=party-materia&member=1&mode=2&unit=UN_LW_P_STRN_10&gear3=AF_ACC_LW_KTON_02_1';

const script=(await (await response('/import-buffs.picker-compat-v2.js')).text());
const editorFunction=script.split('function renderTruststoneEditor(')[1]?.split('const partyForm = document.querySelector')[0];
assert.ok(editorFunction,'Production picker contains the shared editor.');
class Element{
  constructor(tag){this.tag=tag;this.children=[];this.value='';this.events={};}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;}
  setAttribute(name,value){this[name]=value;}
  addEventListener(name,f){this.events[name]=f;}
  focus(){this.focused=true;}
}
const render=vm.runInNewContext('function renderTruststoneEditor('+editorFunction+'\nrenderTruststoneEditor',
  {document:{createElement:tag=>new Element(tag)},trustPresetName:x=>x,readTrustPresets:()=>[],trustClipboard:null});
const flat=node=>[node,...node.children.flatMap(flat)];
for(const [path,owner] of [['/party-formation'+fixture,false],['/unit-builder'+fixture,false],
  ['/wbel/formation'+fixture,true],['/pages/un-ff15-p-prmt?statsView=materia',false]]){
  const model=await get(path,owner);
  assert.deepEqual(model.perkGroups,orderedGroups);
  const stone=model.stones.find(item=>item.id===stoneId);
  assert.ok(stone,path);
  const group=label=>stone.perks.filter(p=>p.group===label);
  assert.deepEqual(keys(group('Penetration')),expectPens,path);
  assert.deepEqual(keys(group('Element & Attack Power')).filter(k=>k.endsWith('_ATK')),expectAttacks,path);
  assert.deepEqual(keys(group('Resources, Healing & Timing')),expectResources,path);
  assert.deepEqual(keys(group('Core Stats')),['ATK','MAG'],path);
  assert.deepEqual(keys(group('Accuracy, Evasion & Critical')),['ACCURACY','CRITIC_DAMAGE','CRITIC_RATE','DEX'],path);
  const root=new Element('div');
  const saved=group('Penetration')[1].id;
  const initialStones=['','','',stoneId,'',''],initialPerks=Array(12).fill('');
  initialPerks[6]=saved;
  let changes;
  render(model,root,initialStones,initialPerks,(_stones,perks,intent)=>{changes={perks,intent};},path.includes('party-materia'));
  const fields=flat(root).filter(node=>node.tag==='select'&&node.children.some(child=>child.tag==='optgroup'));
  assert.equal(fields.length,2);
  for(const field of fields){
    const groups=field.children.filter(c=>c.tag==='optgroup');
    assert.deepEqual(groups.map(c=>c.label),orderedGroups.filter(label=>group(label).length));
    assert.deepEqual(keys(groups.find(c=>c.label==='Penetration').children),expectPens);
  }
  assert.equal(fields[0].value,saved);
  assert.equal(changes.perks[6],saved);
  const reset=flat(root).find(node=>node.textContent==='Clear stones');
  reset.events.click();
  assert.ok(changes.perks.every(p=>!p));
  assert.ok(!flat(root).some(node=>node.tag==='optgroup'));
}
console.log('All four served Truststone entry points render the same ordered groups and perks, preserve equipped IDs and reset normally.');
