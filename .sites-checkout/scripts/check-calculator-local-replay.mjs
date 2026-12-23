import assert from 'node:assert/strict';
import {textLocalCalculatorReplay,validateLocalCalculatorReplay} from '../worker/calculator-local-replay.mjs';
const x={format:'workshop-calculator-replay',version:1,mode:4,
 units:[{name:'Aileen (TEST)',maxHp:15000,agi:76},{name:'King Bradley',maxHp:18367,agi:85}],
 move:'Recorded move',damage:{normal:'4,236',critical:'4,728',hitChance:'≈97%'},
 timing:{limit:40,turns:[{unit:0,tick:14,turn:1,ct:102,after:2,quicken:false}],
 trace:[{unit:1,tick:14,kind:'CT change',detail:'100.8 → 80.8 CT'}],
 inputs:[{agi:76,start:0,spend:100,status:'normal'},{agi:85,start:2,spend:80,status:'normal'}],
 events:[{actor:0,target:1,turn:1,kind:'ct',amount:-20}],carry:true}};
assert.deepEqual(textLocalCalculatorReplay(JSON.stringify(x)),x,'legitimate private unit labels are supported for local playback');
assert.equal(textLocalCalculatorReplay('{'),null);
assert.equal(textLocalCalculatorReplay(JSON.stringify({...x,version:2})),null);
assert.equal(textLocalCalculatorReplay(JSON.stringify({...x,ownerKey:'do not copy raw files'})),null);
assert.equal(textLocalCalculatorReplay(' '.repeat(65537)),null);
assert.equal(textLocalCalculatorReplay(JSON.stringify({...x,units:[{...x.units[0],name:'a\u0000b'},x.units[1]]})),null);
assert.equal(validateLocalCalculatorReplay({...x,timing:{...x.timing,turns:[{...x.timing.turns[0],after:-1}]}}),null);
assert.equal(validateLocalCalculatorReplay({...x,timing:{...x.timing,events:[{...x.timing.events[0],unit:1}]}}),null);
console.log('Local replay: exact damage and CT, bounded schema, private labels allowed, malformed/oversized/unknown records rejected.');
