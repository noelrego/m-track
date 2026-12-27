const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

function run(input) {
  return spawnSync(process.execPath, [path.join(__dirname, '../dist/scripts/preview-access.js')], {
    input: JSON.stringify(input),
    encoding: 'utf8',
    env: {},
  });
}
const legacy = { username: 'legacy', role: 'user', status: 'active' };
const result = run([
  legacy,
  { ...legacy, username: 'admin', role: 'admin' },
  { ...legacy, username: 'root', role: 'admin', isRootAdmin: true, featureAccess: { aiAssist: false } },
  { ...legacy, username: 'off', status: 'disabled' },
  { ...legacy, username: 'friend', featureAccess: { houseConstruction: true } },
]);
assert.equal(result.status, 0);
assert.deepEqual(JSON.parse(result.stdout), {
  reviewed: 5,
  affected: 2,
  impacted: [
    { ...legacy, wouldLose: ['House construction', 'AI Assist'] },
    { ...legacy, username: 'friend', wouldLose: ['AI Assist'] },
  ],
});
const bad = run([{ ...legacy, unrelated: 'private-field' }]);
assert.equal(bad.status, 1);
assert(!bad.stderr.includes('private-field'));
console.log('PASS offline account access preview');
