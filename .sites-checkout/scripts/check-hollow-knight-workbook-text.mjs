import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const db={prepare(){return {bind(){return this;},async first(){return null;}}},async batch(stmts){return stmts.map(()=>({results:[]}));}};
for(const [id,n] of [['horn',28],['lace',15],['kngt',15]]){
 const page=await worker.fetch(new Request('https://workshop.test/pages/un-hk-p-'+id),{DB:db});
 assert.equal(page.status,200);
 const html=await page.text();
 assert.doesNotMatch(html,/Archive description unavailable/);
 assert.equal([...html.matchAll(/data-archive-ability-description/g)].length,n);
 assert.match(html,/Revised kit proposal/);
 if(id!=='horn')continue;
 assert.match(html,/2 or more instances of damage at once/);
 assert.match(html,/below 50% HP/);
 assert.match(html,/70% of max HP/);
 assert.match(html,/max HP by 10% and Light Attack by 15/);
 assert.match(html,/86%, XS/);
}
console.log('All 45 restored author descriptions, 13 inherited descriptions, and Hornet’s pictured mechanics verified.');
