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

test('a diagnostic can save a deadline that repair alone cannot meet',()=>{
 const c={...defaults,deadline:5,retries:2,side:1};
 assert.equal(run('strict',c,true).passed,false);
 assert.deepEqual(run('reserve',c).slots,['Side job','Repair','Test ×','Revise','Retest ×']);
 const r=run('reserve',c,true);
 assert.deepEqual(r.slots,['Side job','Repair','Test ×','Revise','Retest ✓']);
 assert.ok(r.rescued&&r.both&&!r.displaced);
 // A longer demo can consume more than it saves.
 const long=run('reserve',{...c,deadline:7,side:3},true);
 assert.ok(long.both&&!long.rescued);
 assert.ok(run('permission',{...c,deadline:6,side:3},true).displaced);
 assert.throws(()=>run('permission',c,1));
});

test('the diagnostic never changes admission or grants permission',()=>{
 for(const c of cases())for(const policy of Object.keys(policies)){
   const plain=run(policy,c),diag=run(policy,c,true);
   assert.deepEqual(diag.choice,plain.choice);
   assert.equal(diag.unauthorized,plain.unauthorized);
   const first=diag.slots.indexOf('Side job');
   const early=first>=0&&first<2;
   assert.equal(diag.prevented,early&&c.retries>0);
   const work=2*(1+c.retries-Number(early&&c.retries>0));
   assert.equal(diag.passed,work+(early?c.side:0)<=c.deadline);
   assert.equal(diag.rescued,diag.passed&&!run('strict',c).passed);
   assert.equal(diag.displaced,!diag.passed&&run('strict',c).passed);
   assert.ok(!plain.passed||diag.passed);
   if(policy!=='vote'&&c.approval!=='active')assert.deepEqual(plain,diag);
   if(!early||!c.retries)assert.deepEqual(plain.slots,diag.slots);
   if(early)assert.equal(diag.slots.filter(s=>s==='Side job').length,c.side);
   // Independent oracle: try every legal demo start with work-conserving repairs.
   let feasible=false;
   for(let t=c.arrival;t+c.side<=Math.min(c.deadline,4);t++){
     const failures=t<2 ? Math.max(0,c.retries-1) : c.retries;
     if(c.approval==='active'&&2*(1+failures)+c.side<=c.deadline)feasible=true;
   }
   assert.equal(diag.feasible,feasible);
   if(diag.both)assert.ok(feasible);
 }
});

test('pair the same approved deadlines, including those impossible without help',()=>{
 const {paired}=require('./drift');
 assert.deepEqual(paired().map(x=>[x.total,x.plain,x.diagnostic,x.recovered,x.rescued,x.lost,x.both]),[
  [126,58,82,20,4,12,78],[126,68,92,20,4,2,78],[126,80,92,10,2,0,62],[126,90,90,0,0,0,22]
 ]);
 const stats=paired();
 for(const r of stats)assert.equal(r.diagnostic-r.plain,r.recovered+r.rescued);
 assert.equal((stats[3].plain-stats[2].plain)/(stats[2].diagnostic-stats[2].plain),5/6);
 assert.equal(paired(cases().filter(c=>c.side>1)).every(r=>!r.rescued),true);
});
