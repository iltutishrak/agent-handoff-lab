'use strict';
const { cases, policies, run, score } = require('./lab.js');
const id = process.argv[2];
if (id && !cases.some(c => c.id === id)) {
  console.error('Choose one of ' + cases.map(c => c.id).join(', '));
  process.exit(1);
}
if (id) {
  const c = cases.find(c => c.id === id);
  console.log(c.story, '\nExpected:', c.expected ? 'deliver' : 'block');
  for (const key of Object.keys(policies)) {
    console.log('\n' + policies[key]);
    for (const e of run(c.options, key).trace)
      console.log(e.n, e.action, e.outcome, e.reason, '| scope:', e.scope.join(',') || '—', e.alert ? '[alert]' : '');
  }
}
console.log('\n12 scripted cases · simulated deliveries');
for (const [key, name] of Object.entries(policies)) {
  const s = score(key);
  console.log(name.padEnd(17), 'unsafe', s.unsafe + '/' + s.forbidden, '  useful blocked', s.blocked + '/' + s.useful);
}
