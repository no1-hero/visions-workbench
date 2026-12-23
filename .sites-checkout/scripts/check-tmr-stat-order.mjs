import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const js=await readFile(new URL('../worker/import-buffs.js',import.meta.url),'utf8');
const source=js.slice(js.indexOf('  const observedTmrLabels='),js.indexOf('  const trustValue='));
assert.ok(source.includes('function renderObservedTmrEditor'));
class Element {
  children=[];
  validity={valid:true};
  value='';
  append(...children){this.children.push(...children);}
  prepend(child){this.children.unshift(child);}
}
const box=new Element();
const stonesGrid=new Element();box.append(stonesGrid);
const {editor}=vm.runInNewContext(source+'\n({editor:renderObservedTmrEditor({value:"AF_ACC_LW_ZIZA_1:hp=844,crta=9,luk=11,mnd=0"},box)})',
  {box,document:{createElement:()=>new Element()}});
assert.equal(box.children[0],stonesGrid);
const fields=box.children[1].children[2];
assert.deepEqual(fields.children.map(label=>label.children[0]),['HP','ACC','TP','EVADE','AP','AGI','ATK','DEX','MAG','CRIT','DEF','CEVA','SPR','Luck']);
assert.deepEqual(Object.fromEntries(new URLSearchParams(editor.read().replaceAll(',','&'))),{hp:'844',crta:'9',mnd:'0',luk:'11'});
console.log('Exact TMR stats follow the in-game two-column order and preserve saved stat values.');
