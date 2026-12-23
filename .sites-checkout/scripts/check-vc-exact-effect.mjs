import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile('dist/server/index.js','utf8');
const {default:worker,gearFind,vcPickerSearch}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {gearFind,vcPickerSearch};').toString('base64'));
const env={DB:{prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}},WORKSHOP_OWNER_EMAIL:'owner@example.test'};
const get=async(path,params={},owner=false)=>{
  const r=await worker.fetch(new Request('https://workshop.test'+path+'?'+new URLSearchParams(params),{headers:owner?{'oai-authenticated-user-email':'owner@example.test'}:{}}),env);
  assert.equal(r.status,200,path);return r;
};
const direct='Slash Attack',pen='Slash Attack Res Piercing Rate';
const catalog=async params=>(await get('/vision-cards',{view:'results',...params})).json();
const rows=html=>[...html.matchAll(/class="vc-mechanics-row is-match"><span class="vc-mechanics-stat-label">(?:<img[^>]*>)?([^<]+)/g)].map(x=>x[1]);
const atk=await catalog({effect:direct});
assert.match(atk.summary,/^31 Vision Cards of 334$/);
assert.ok(rows(atk.html).length>=31&&rows(atk.html).every(name=>name===direct));
assert.match(atk.html,/Runaway Curiosity/);
const pierce=await catalog({effect:pen});
assert.match(pierce.summary,/^20 Vision Cards of 334$/);
assert.ok(rows(pierce.html).length>=20&&rows(pierce.html).every(name=>name===pen));
assert.match(pierce.html,/The Sword Asleep in the Sanctuary/);
assert.doesNotMatch(atk.html,/class="vc-tile-name" aria-label="The Sword Asleep in the Sanctuary"/);
const lower=await catalog({effect:'  slash attack  '});
assert.equal(lower.summary,atk.summary);
assert.deepEqual(rows(lower.html),rows(atk.html));
assert.match((await catalog({q:'Runaway Curi'})).summary,/^1 Vision Card /);
assert.match((await (await get('/vision-cards',{effect:direct})).text()),/<label>Exact effect<input[^>]*name="effect"/);
const card=(id,effects)=>({id,name:id,effects,statValues:{}});
const states=[card('melee',[{name:direct,value:25,scope:['party']}]),
  card('piercing',[{name:pen,value:25,scope:['party']}]),
  card('wrong-scope',[{name:direct,value:24,scope:['bestowed']}]),
  card('trigger-only',[{name:'Different bonus',trigger:direct,value:25,scope:['party']}]),
  card('percent',[{name:direct,value:25,percent:true,scope:['party']}])];
assert.deepEqual(gearFind(states,vcPickerSearch({effect:direct+' +25',scope:'party'})).map(x=>x.id),['melee','percent']);
assert.deepEqual(gearFind(states,vcPickerSearch({effect:direct+' +25%',scope:'party'})).map(x=>x.id),['percent']);
assert.ok(gearFind(states,{effect:direct}).some(x=>x.id==='piercing'),'Equipment family search is unchanged');
for(const [path,owner] of [['/party-formation',false],['/unit-builder',false],['/wbel/formation',true]]){
  for(const slot of ['card1','card2']){
    for(const effect of [direct,pen]){
      const r=await(await get(path,{view:'party-picks',slot,effect},owner)).json();
      assert.ok(r.items.length>0,path+': '+slot+' '+effect);
      for(const item of r.items){
        assert.ok(item.matchEffects?.length>0,item.id);
        assert.ok(item.matchEffects.every(s=>s.startsWith(effect+' +')||s===effect),JSON.stringify(item.matchEffects));
        if(effect===direct)assert.ok(item.matchEffects.every(s=>!s.includes('Piercing Rate')),item.id);
      }
    }
  }
}
console.log('Exact named VC effects separate 31 Slash Attack cards and 20 Slash Pen cards, including Formation Main/Sub and WBEL; amounts, scopes, aliases normalization, and flexible search preserved.');
