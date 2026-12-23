const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const parse=vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../worker/workshop-stat-rules.js'),'utf8')+'\nworkshopStatRules');
const keys=['hp','spd','luk','atk','mag','mnd','dex','crt','crta','hit','avd'];
for(const [q,yes,no] of [
 ['HP at least 500',{hp:500},{hp:499}],['hp ≥ 1,025 and agilty above five',{hp:1100,spd:6},{hp:1100,spd:5}],
 ['health over 20 and luck at most forty two',{hp:21,luk:42},{hp:21,luk:43}],
 ['SPR missing or crit rate >= 8',{mnd:0,crt:8},{mnd:0,crt:7}],
 ['accuracy not equal to zero',{hit:1},{hit:0}],['spr below minus one',{mnd:-2},{mnd:-1}],
 ['DEX recorded',{dex:0},{}],['hp 500 or more',{hp:500},{hp:499}],['agility 5+', {spd:6},{spd:4}],
 ['not (hp > 100 or atk >= 25)',{hp:100,atk:24},{hp:100,atk:25}],
 ['hp >= 2 || atk != 4',{hp:0,atk:5},{hp:0}],
 ['hp <> 5',{hp:4},{hp:5}]
]){
 const r=parse(q,keys);assert.equal(r.error,'',q+': '+r.error);assert.ok(r.match(yes)&&!r.match(no),q);console.log(q+' → '+r.interpreted);
}
for(const q of ['high hp','dex or atk at least','window.alert(1)','ma at least 20','hp > NaN','hp >= (500)']){const r=parse(q,keys);assert.ok(r.error&&!r.match({hp:500}),q);}

const field=parse('SPR missing OR HP 500',keys);
assert.deepEqual(Array.from(field.fieldsUsed),['mnd','hp']);
assert.equal(field.interpreted,'SPR missing OR HP >= 500');
assert.equal(parse('health is 500 or more',keys).error,'');
assert.equal(parse('hp: 500',keys).error,'');
assert.equal(parse('spr missing',keys).match({mnd:0}),false);
