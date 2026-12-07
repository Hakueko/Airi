// Quick checks that run without Discord or a database: npm run check
const assert = require('node:assert');
const { duration } = require('./time');

assert.equal(duration(10_000), 'less than a minute');
assert.equal(duration(45 * 60_000), '45 min');
assert.equal(duration((2 * 3600 + 15 * 60) * 1000), '2h 15m');
assert.equal(duration((3 * 86400 + 4 * 3600) * 1000), '3d 4h');
console.log('selftest ok');
