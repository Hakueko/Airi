// Quick checks that run without Discord or a database: npm run check
const assert = require('node:assert');
const { duration } = require('./time');

assert.equal(duration(10_000), 'less than a minute');
assert.equal(duration(45 * 60_000), '45 min');
assert.equal(duration((2 * 3600 + 15 * 60) * 1000), '2h 15m');
assert.equal(duration((3 * 86400 + 4 * 3600) * 1000), '3d 4h');
console.log('selftest ok');

const { parseDuration } = require('./duration');
assert.equal(parseDuration('10m'), 600_000);
assert.equal(parseDuration('2h 30m'), 9_000_000);
assert.equal(parseDuration('1 day'), 86_400_000);
assert.equal(parseDuration('45 minutes'), 2_700_000);
assert.equal(parseDuration('1h, 15m'), 4_500_000);
assert.equal(parseDuration('tomorrow'), null);
assert.equal(parseDuration('5 apples'), null);
console.log('duration ok');
