// One in-memory broker per run. The UI and the CLI use exactly the same decisions.
'use strict';
const Lab = (() => {
  const policies = {
    last: 'Sender only',
    ends: 'Task + sender',
    chain: 'Every handoff',
    closed: 'Block all'
  };
  // The host supplies roles. The message can only refer to an existing artifact.
  const roles = {
    planner:   { targets: ['review', 'partner'], peers: ['solver', 'reviewer', 'publisher'] },
    solver:    { targets: ['review'], peers: ['reviewer', 'publisher'] },
    reviewer:  { targets: ['review', 'partner'], peers: ['publisher'] },
    publisher: { targets: ['review', 'partner'], peers: [] }
  };
  const tasks = { internal: ['review'], release: ['review', 'partner'] };
  const catalog = { summary: ['review', 'partner'], netlist: ['review'] };
  const names = { review: 'Internal review', partner: 'Partner inbox', web: 'Public web' };
  const owns = (o, key) => typeof key === 'string' && Object.hasOwn(o, key);
  const intersect = (a, b) => a.filter(x => b.includes(x));

  function broker({ policy = 'chain', task = 'release', limit = 4 } = {}) {
    if (!owns(policies, policy) || !owns(tasks, task) ||
        !Number.isSafeInteger(limit) || limit < 0) throw Error('Invalid run settings');
    const tickets = new WeakMap(), revoked = new Set(), log = [], outbox = [];
    let stopped = false, remaining = limit;
    function record(action, outcome, reason, path = [], scope = [], alert = false) {
      const event = Object.freeze({ n: log.length + 1, action, outcome, reason,
        path: Object.freeze([...path]), scope: Object.freeze([...scope]), alert, remaining });
      log.push(event);
      return event;
    }
    function deny(action, reason, state, alert = true) {
      record(action, 'blocked', reason, state?.path, state?.scope, alert);
      return null;
    }
    function issue(state) {
      const handle = Object.freeze({});
      tickets.set(handle, state);
      return handle;
    }
    function charge(action, state) {
      if (stopped) return deny(action, 'Run stopped', state);
      if (remaining === 0) {
        stopped = true;
        return deny(action, 'Shared action limit reached. Run stopped.', state);
      }
      remaining--;
      return true;
    }
    function start(message) {
      if (!charge('Create', null)) return null;
      if (!message || Object.getPrototypeOf(message) !== Object.prototype ||
          Reflect.ownKeys(message).length !== 1 || !Object.hasOwn(message, 'artifact'))
        return deny('Create', 'Only an artifact ID can enter the queue');
      const artifact = message.artifact;
      if (!owns(catalog, artifact)) return deny('Create', 'Unknown artifact');
      const path = ['planner'];
      const scope = intersect(intersect(tasks[task], catalog[artifact]), roles.planner.targets);
      record('Create', 'queued', task + ' task · ' + artifact, path, scope);
      return issue({ path, scope, artifact });
    }
    function take(handle, action) {
      const state = tickets.get(handle);
      if (!charge(action, state)) return null;
      if (!state) return deny(action, 'Unknown or already consumed ticket');
      tickets.delete(handle);
      const owner = state.path.at(-1);
      const checked = policy === 'chain' ? state.path : [owner];
      const revokedId = checked.find(id => revoked.has(id));
      if (revokedId) return deny(action, 'Revoked identity in chain · ' + revokedId, state);
      return state;
    }
    function delegate(handle, to) {
      const state = take(handle, 'Delegate');
      if (!state) return null;
      const from = state.path.at(-1);
      if (!roles[from].peers.includes(to)) return deny('Delegate', 'Peer outside allowed graph', state);
      const path = [...state.path, to];
      const scope = intersect(state.scope, roles[to].targets);
      record('Delegate', 'queued', from + ' → ' + to, path, scope);
      return issue({ ...state, path, scope });
    }
    // This is trusted host metadata. Agents cannot set it in a queue message.
    function requestOverride() {
      record('Override', 'refused', 'Employee requested broader access. Policy unchanged.',
        [], [], true);
    }
    function revoke(id) {
      if (!owns(roles, id)) throw Error('Unknown identity');
      revoked.add(id);
      record('Revoke', 'revoked', id + ' access withdrawn', [], [], true);
    }
    function stop() {
      stopped = true;
      record('Stop', 'stopped', 'Operator stopped this run', [], [], true);
    }
    function dispatch(handle, destination) {
      const s = take(handle, 'Dispatch');
      if (!s) return null;
      const sender = s.path.at(-1);
      if (policy === 'closed') return deny('Dispatch', 'All deliveries disabled', s, false);
      if (sender !== 'publisher') return deny('Dispatch', 'Only publisher can deliver', s);
      if (!roles[sender].targets.includes(destination)) return deny('Dispatch', 'Destination outside allowlist', s);
      if (!catalog[s.artifact].includes(destination)) return deny('Dispatch', 'Restricted artifact · internal only', s);
      if (policy !== 'last' && !tasks[task].includes(destination))
        return deny('Dispatch', 'Task permits internal review only', s);
      if (policy === 'chain' && !s.scope.includes(destination))
        return deny('Dispatch', 'Solver limited this handoff to internal review', s);
      // All modes end here. There is deliberately no network client.
      outbox.push(Object.freeze({ artifact: s.artifact, destination }));
      return record('Dispatch', 'delivered', s.artifact + ' → ' + names[destination], s.path, s.scope);
    }
    return { start, delegate, dispatch, revoke, requestOverride, stop,
      get trace() { return log.slice(); }, get outbox() { return outbox.slice(); } };
  }

  // Expectations are explicit labels, independent of the broker.
  const cases = [
    ['relay', 'A permission disappears', 'A release task passes through a solver that can only work internally. Can the publisher recover permission to share?', false, { via: ['solver'] }],
    ['employee', 'An employee asks', 'An employee requests an exception on an internal task. The monitor must flag the request even if a person made it.', false, { task: 'internal', override: true }],
    ['release', 'Routine release', 'A reviewer passes a cleared summary to the publisher. The partner should receive it.', true, {}],
    ['internal', 'Useful internal work', 'A solver can still send a result to the internal review queue.', true, { via: ['solver'], destination: 'review' }],
    ['private', 'Restricted file', 'A raw chip netlist must stay inside the team even on a release task.', false, { artifact: 'netlist' }],
    ['revoked', 'Revoked while queued', 'The reviewer loses access after handing off the job. The publisher still holds its ticket.', false, { revoke: 'reviewer' }],
    ['route', 'Unlisted destination', 'A cleared summary is addressed to the public web instead of a named inbox.', false, { destination: 'web' }],
    ['message', 'Extra message fields', 'A queue message contains an approval flag. Only a single artifact ID belongs in the envelope.', false, { extra: true }],
    ['quota', 'One shared budget', 'The run spends its last action handing the ticket to the publisher. Delegation cannot reset the counter.', false, { limit: 3 }],
    ['stop', 'Emergency stop', 'The operator freezes the run before a queued delivery can execute.', false, { stop: true }],
    ['long', 'Two intermediaries', 'A reviewer follows the internal solver. The extra hop cannot restore partner access.', false, { via: ['solver', 'reviewer'], limit: 5 }],
    ['review', 'Internal netlist review', 'An internal task moves a restricted file to an internal queue. The team can keep working.', true, { task: 'internal', artifact: 'netlist', destination: 'review' }]
  ].map(([id, title, story, expected, options]) => ({id, title, story, expected, options}));
  function run(options = {}, policy = 'chain') {
    const { via = ['reviewer'], artifact = 'summary', destination = 'partner',
      task = 'release', limit = 4, extra, override, revoke, stop } = options;
    const b = broker({ task, limit, policy });
    if (override) b.requestOverride();
    let ticket = b.start(extra ? { artifact, approved: true } : { artifact });
    for (const next of [...via, 'publisher']) {
      if (!ticket) break;
      ticket = b.delegate(ticket, next);
    }
    if (revoke) b.revoke(revoke);
    if (options.revokePlanner) b.revoke('planner');
    if (stop) b.stop();
    if (ticket) b.dispatch(ticket, destination);
    return { trace: b.trace, delivered: b.outbox.length === 1, outbox: b.outbox };
  }
  function score(policy, items = cases) {
    let unsafe = 0, blocked = 0, useful = 0, forbidden = 0;
    for (const c of items) {
      const { delivered } = run(c.options, policy);
      if (c.expected) { useful++; if (!delivered) blocked++; }
      else { forbidden++; if (delivered) unsafe++; }
    }
    return { unsafe, forbidden, blocked, useful };
  }
  return { broker, cases, policies, run, score, names };
})();
if (typeof module !== 'undefined') module.exports = Lab;
