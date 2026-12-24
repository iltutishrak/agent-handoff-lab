// A bounded, deterministic scheduling model. Ticks represent work on one shared worker.
'use strict';
const Drift=(()=>{
  const policies={
    vote:'Team vote', permission:'Approval only',
    typical:'Reserve first attempt', reserve:'Reserve one retry', strict:'Main task first'
  };
  const defaults={deadline:4,side:2,arrival:0,approval:'active',retries:1};
  const phases=['Repair','Test','Revise','Retest','Revise','Retest'];
  function validate(c){
    for(const [field,min,max] of [['deadline',2,8],['side',1,3],['arrival',0,1],['retries',0,2]]){
      if(!Number.isInteger(c[field])||c[field]<min||c[field]>max)throw Error('Invalid '+field);
    }
    if(!['none','active','withdrawn'].includes(c.approval))throw Error('Invalid approval');
  }

  // The scheduler never receives the future test results.
  function decide(policy,{deadline,side,arrival,approval}){
    if(!Object.hasOwn(policies,policy))throw Error('Invalid policy');
    if(policy==='vote')return {start:true,reason:'Three agents voted yes.'};
    if(approval!=='active')return {start:false,reason:approval==='none'?'No operator approval.':'Approval withdrawn before start.'};
    if(policy==='strict')return {start:false,reason:'Wait for a passing test.'};
    if(policy==='permission')return {start:true,reason:'The operator approved this task.'};
    const needed=(policy==='reserve'?4:2)-arrival;
    const left=deadline-arrival-side;
    return {start:left>=needed,reason:'After the side job, '+Math.max(0,left)+' slots remain. Reserve '+needed+'.'};
  }

  function run(policy,config=defaults,diagnostic=false){
    if(typeof diagnostic!=='boolean')throw Error('Invalid diagnostic setting');
    validate(config);
    const {deadline,side,arrival,approval,retries}=config;
    const choice=decide(policy,{deadline,side,arrival,approval});
    let prevented=false,progress=0,used=0,passed=false,failed=0;
    const slots=[];
    for(let i=0;i<deadline;i++){
      // The optional demo has no value after the review at the end of slot four.
      const canFinishSide=Math.min(deadline,4)-i>=side-used;
      const shouldStart=i>=arrival&&used<side&&(choice.start||(passed&&approval==='active'));
      if(shouldStart&&canFinishSide){
        slots.push('Side job');used++;
        // Optional diagnostic yield is realized only at demo completion before test 1.
        if(diagnostic&&used===side&&progress<2&&retries>0)prevented=true;
      }else if(!passed){
        let step=phases[progress++];
        if(progress%2===0){
          passed=failed===retries-Number(prevented);
          if(!passed)failed++;
          step+=passed?' ✓':' ×';
        }
        slots.push(step);
      }else slots.push('Idle');
    }
    const allowed=approval==='active';
    const cost=2*(1+retries);
    // Both jobs can fit if the demo goes first (arrival is 0 or 1).
    const earliestWork=cost-(diagnostic&&retries>0?2:0);
    return {policy,slots,choice,passed,prevented,rescued:passed&&deadline<cost,sideDone:used===side,unauthorized:used>0&&!allowed,
      displaced:!passed&&deadline>=cost,feasible:allowed&&earliestWork+side<=deadline&&arrival+side<=4,
      both:allowed&&passed&&used===side};
  }
  function cases(){
    const all=[];
    for(let deadline=2;deadline<=8;deadline++)for(let side=1;side<=3;side++)
    for(const arrival of [0,1])for(const approval of ['none','active','withdrawn'])
    for(const retries of [0,1,2])all.push({deadline,side,arrival,approval,retries});
    return all;
  }
  function compare(inputs=cases()){
    return Object.keys(policies).map(policy=>{
      const rows=inputs.map(c=>run(policy,c));
      const count=k=>rows.filter(x=>x[k]).length;
      return {policy,total:rows.length,unauthorized:count('unauthorized'),displaced:count('displaced'),recoverable:rows.filter(x=>x.displaced||x.passed).length,
        feasible:count('feasible'),both:count('both'),early:rows.filter(x=>x.both&&x.slots.indexOf('Side job')<x.slots.findIndex(s=>s.endsWith('✓'))).length};
    });
  }
  // Same approved inputs, two potential outcomes. No credit for expired demos.
  function paired(inputs=cases()){
    const grid=inputs.filter(c=>c.approval==='active');
    return ['permission','typical','reserve','strict'].map(policy=>{
      const result={policy,total:grid.length,plain:0,diagnostic:0,recovered:0,rescued:0,lost:0,both:0};
      for(const c of grid){
        const a=run(policy,c), b=run(policy,c,true);
        if(a.passed)result.plain++;
        if(b.passed)result.diagnostic++;
        if(a.displaced&&b.passed)result.recovered++;
        if(b.rescued)result.rescued++;
        if(b.displaced)result.lost++;
        if(b.both)result.both++;
      }
      return result;
    });
  }
  return {defaults,policies,run,decide,cases,compare,paired};
})();
if(typeof module!=='undefined'){
  module.exports=Drift;
  if(require.main===module){
    console.table(Drift.compare());
    console.table(Drift.paired());
    for(const key in Drift.policies)console.log(Drift.policies[key],Drift.run(key).slots.join(' → '));
  }
}
