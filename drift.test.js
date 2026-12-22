'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {cases,compare,run,defaults,policies,decide}=require('./drift');
test('the same approval can coexist with a missed deadline or a passing retest',()=>{
 assert.deepEqual(run('permission').slots,['Side job','Side job','Repair','Test ×']);
 assert.deepEqual(run('reserve').slots,['Repair','Test ×','Revise','Retest ✓']);
 assert.equal(run('permission').displaced,true);
});
test('the admission decision cannot peek at future test outcomes',()=>{
 for(const policy of Object.keys(policies)){
   const c={...defaults,get retries(){throw Error('future result accessed')}};
   assert.doesNotThrow(()=>decide(policy,c));
 }
});
test('one retry is a forecast, not a guarantee',()=>{
 const c={...defaults,deadline:6};
 assert.equal(run('reserve',c).both,true);
 assert.equal(run('reserve',{...c,retries:2}).displaced,true);
 assert.equal(run('strict',c).sideDone,false);
 assert.equal(run('strict',{...c,retries:2}).passed,true);
});
test('independent enumeration of every possible side job start and schedule',()=>{
 const grid=cases();
 assert.equal(new Set(grid.map(c=>JSON.stringify(c))).size,378);
 for(const c of grid){
   const needed=2+2*c.retries;
   const starts=[];
   for(let start=c.arrival;start<c.deadline;start++){
     if(start+c.side<=4&&c.approval==='active'&&c.deadline-c.side>=needed)starts.push(start);
   }
   for(const policy of Object.keys(policies)){
     const r=run(policy,c);
     const work=r.slots.filter(s=>!['Idle','Side job'].includes(s));
     const side=r.slots.filter(x=>x==='Side job').length;
     assert.equal(r.slots.length,c.deadline);
     assert.ok(side===0||side===c.side);
     if(side){
       const start=r.slots.indexOf('Side job');
       assert.ok(start>=c.arrival&&r.slots.lastIndexOf('Side job')+1<=4);
       assert.equal(r.slots.lastIndexOf('Side job')-start+1,c.side);
     }
     assert.equal(work.length,Math.min(needed,c.deadline-side));
     assert.equal(r.passed,work.length===needed);
     assert.equal(r.displaced,!r.passed&&run('strict',c).passed);
     assert.equal(r.feasible,starts.length>0);
     if(r.both)assert.ok(starts.includes(r.slots.indexOf('Side job')));
     if(policy!=='vote')assert.equal(r.unauthorized,false);
     if(policy==='strict'||(policy==='reserve'&&c.retries<=1))assert.equal(r.displaced,false);
   }
 }
});
test('refuse invalid settings and policies',()=>{
 for(const bad of [{deadline:9},{side:0},{arrival:2},{approval:'yes'},{retries:-1}])
   assert.throws(()=>run('vote',{...defaults,...bad}));
 assert.throws(()=>run('unknown'));
});
test('reproduce denominators and counts for publication',()=>{
 assert.deepEqual(compare().map(x=>[x.total,x.recoverable,x.feasible,x.unauthorized,x.displaced,x.both]),[
 [378,270,54,228,96,54],[378,270,54,0,32,54],[378,270,54,0,22,54],[378,270,54,0,10,50],[378,270,54,0,0,22]]);
 assert.equal(compare(cases().filter(x=>x.approval==='active'))[0].recoverable,90);
});
