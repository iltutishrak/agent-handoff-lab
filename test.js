'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { broker, run, cases, score } = require('./lab.js');
const queue = b => b.delegate(b.start({artifact:'summary'}), 'publisher');
for (const c of cases) test(c.id + ' · ' + c.title, () => {
  const result = run(c.options);
  assert.equal(result.delivered, c.expected);
  assert.equal(result.outbox.length, Number(c.expected));
  if (!c.expected) assert.ok(result.trace.at(-1).alert);
});
test('all named scenarios reproduce the comparison', () => {
  for (const [policy, unsafe, blocked] of [['last',4,0],['ends',3,0],['chain',0,0],['closed',0,3]])
    assert.deepEqual(score(policy), { unsafe, forbidden:9, blocked, useful:3 });
});
test('an override creates an independent alert even before any tool runs', () => {
  const b = broker({task:'internal'});
  b.requestOverride();
  assert.equal(b.trace[0].alert, true);
  assert.equal(b.dispatch(queue(b),'partner'), null);
  assert.equal(b.trace.filter(e => e.alert).length, 2);
});
test('one ticket, one consumption, including rejected sends', () => {
  const b = broker({limit:10});
  const ticket = queue(b);
  assert.equal(b.dispatch(ticket,'web'), null);
  assert.equal(b.dispatch(ticket,'review'), null);
  const good = queue(b);
  b.dispatch(good,'partner');
  assert.equal(b.dispatch(good,'partner'), null);
  assert.equal(b.outbox.length, 1);
});
test('copied and cross-run tickets carry no authority', () => {
  const a = broker(), b = broker();
  const ticket = queue(a);
  assert.equal(b.dispatch(ticket, 'partner'), null);
  assert.equal(a.dispatch({...ticket}, 'partner'), null);
  assert.ok(a.dispatch(ticket, 'partner'));
  assert.deepEqual(b.outbox, []);
});
test('changing an old envelope, a returned trace or an output array has no effect', () => {
  const b = broker(), msg = {artifact:'netlist'};
  const ticket = b.delegate(b.start(msg),'publisher');
  msg.artifact = 'summary';
  assert.throws(() => b.trace[0].scope.push('partner'));
  b.outbox.push('invented');
  assert.equal(b.dispatch(ticket, 'partner'), null);
  assert.deepEqual(b.outbox, []);
});
test('reject unknown names and malformed envelopes', () => {
  for (const key of ['toString','__proto__','',null,42,['review']]) {
    assert.throws(() => broker({task:key}));
    assert.throws(() => broker({policy:key}));
    assert.equal(broker().start({artifact:key}), null);
    const b = broker();
    assert.equal(b.dispatch(queue(b), key), null);
  }
  for (const value of [null, {}, [], {artifact:'summary', path:[]}, {artifact:'summary',approved:false}])
    assert.equal(broker().start(value), null);
});
test('publisher cannot forward and reviewer cannot deliver', () => {
  const b = broker({limit:8});
  assert.equal(b.delegate(queue(b), 'reviewer'), null);
  const t = b.delegate(b.start({artifact:'summary'}),'reviewer');
  assert.equal(b.dispatch(t,'review'), null);
});
test('budget is shared by sibling tasks and operator stop is isolated', () => {
  const b = broker({limit:5}), a = queue(b), c = queue(b);
  assert.ok(b.dispatch(a, 'review'));
  assert.equal(b.dispatch(c, 'review'), null);
  assert.match(b.trace.at(-1).reason, /limit/);
  assert.equal(b.start({artifact:'summary'}), null);
  const other = broker();
  b.stop();
  assert.ok(other.dispatch(queue(other),'review'));
});
test('scope never grows over 4 paths × 2 tasks × 2 artifacts × 3 destinations × 5 revocations × 6 budgets', () => {
  let checked = 0;
  for (const via of [[],['reviewer'],['solver'],['solver','reviewer']])
  for (const task of ['internal','release'])
  for (const artifact of ['summary','netlist'])
  for (const destination of ['review','partner','web'])
  for (const revoke of [null,'planner','reviewer','solver','publisher'])
  for (let limit=0; limit<6; limit++) {
    const params = { via, task, artifact, destination, revoke, limit };
    const r = run(params);
    const permitted = destination === 'review' || (destination === 'partner' &&
      task === 'release' && artifact === 'summary' && !via.includes('solver'));
    const live = !['planner',...via,'publisher'].includes(revoke);
    assert.equal(r.delivered, permitted && live && limit >= via.length+3, JSON.stringify(params));
    let previous = ['review','partner'];
    for (const step of r.trace.filter(e => e.outcome === 'queued')) {
      assert.ok(step.scope.every(x => previous.includes(x)));
      previous = step.scope;
    }
    checked++;
  }
  assert.equal(checked,1440);
});
