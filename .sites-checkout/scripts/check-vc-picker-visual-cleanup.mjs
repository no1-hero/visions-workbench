import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=name=>readFileSync(new URL('../worker/'+name,import.meta.url),'utf8');
const render=runInNewContext(source('vc-mechanics.js')+'\nvcMechanicsMarkup');
const rows=[
  {scope:'party',conditionId:'limited',name:'DEF Piercing Rate',amount:'+25',audience:'Main job groups',modeLabel:'Guild Battle',
    icons:[{src:'/art/fire_32.webp',label:'Fire'}],recipients:['Hyoh','A & B']},
  {scope:'bestowed',conditionId:'exclusive',name:'ATK',amount:'+12%',recipients:['Hyoh']},
  {scope:'active',conditionId:'action',name:'Christmas Triple Strike',trigger:true,triggerLabel:'Before damage'}
];

const compact=render(rows,{compactPartyRecipients:true});
assert.match(compact,/title="For Hyoh, A &amp; B"><span class="vc-mechanics-sr-only">For Hyoh, A &amp; B<\/span>/);
assert.match(compact,/alt="Fire"[^>]*>[\s\S]*<span>Main job groups · Guild Battle<\/span>/);
assert.match(compact,/DEF Piercing Rate<\/span><strong>\+25<\/strong>/);
assert.match(compact,/<span>For Hyoh<\/span>/); // Unique wearer requirement stays visible.
assert.match(compact,/Before damage[\s\S]*Christmas Triple Strike/);
assert.match(render(rows),/Guild Battle · For Hyoh, A &amp; B/); // Catalog and no-portrait pickers keep exact mapping.
assert.match(render(rows,{compactPartyRecipients:true,sub:true}),/Sub Card party abilities/);

const client=source('party-member-ux.js'),css=source('vc-mechanics.css');
assert.match(client,/isCard\?\(item\.name\|\|item\.value\):item\.value,\(\)=>choose\(item\.value/);
assert.match(client,/compactPartyRecipients:recipients\.length>0/);
assert.match(client,/frame.append\(itemArt\);media.append\(frame\);[\s\S]{0,1600}media.append\(stack\)/);
assert.match(client,/portrait\.title=label[\s\S]{0,220}portrait\.alt=label/);
assert.match(css,/party-pick-vc-title\{display:flex;flex-direction:column;align-items:flex-start/);
assert.match(css,/party-pick-vc-name\{[^}]*max-inline-size:100%[^}]*overflow-wrap:anywhere/);
assert.match(css,/vc-mechanics-sr-only\{[^}]*clip-path:inset\(50%\)/);
assert.match(css,/@media\(max-width:640px\)\{[\s\S]*?party-pick-vc-tile\{grid-template-columns:3\.8rem minmax\(0,1fr\)/);
console.log('Formation VC titles, compact accessible party recipients, scope-specific values/restrictions and responsive layout passed.');
