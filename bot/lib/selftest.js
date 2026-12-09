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

// Every local require() must point at a file that exists (catches a forgotten file before deploying)
const fs = require('node:fs');
const path = require('node:path');
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}
const botDir = path.join(__dirname, '..');
// Every file must at least parse (catches a missing comma before it reaches Render)
for (const f of walk(botDir).filter((x) => x.endsWith('.js'))) {
  try {
    new (require('node:vm').Script)(`(function (exports, require, module, __filename, __dirname) {${fs.readFileSync(f, 'utf8')}\n})`, { filename: f });
  } catch (err) {
    console.error(`✗ syntax error in ${path.relative(botDir, f)}: ${err.message}`);
    process.exitCode = 1;
  }
}

for (const f of walk(botDir).filter((x) => x.endsWith('.js'))) {
  for (const [, rel] of fs.readFileSync(f, 'utf8').matchAll(/require\('(\.{1,2}\/[^']+)'\)/g)) {
    const target = path.resolve(path.dirname(f), rel);
    const ok = [target, `${target}.js`, path.join(target, 'index.js')].some((p) => fs.existsSync(p));
    assert.ok(ok, `${path.relative(botDir, f)} requires missing ${rel}`);
  }
}
console.log('requires ok');
