// v1.2 is pushed but switched on only in the owner's test servers until the owner presses Send on the Update Log DM.
// Test servers: servers the owner owns, RELEASE_TEST_GUILDS (comma-separated ids), and any server switched on with
// "airi test v1.2 on" (or off) typed by the owner there. isOn(gid) answers "can this server use v1.2 yet?".
// Commands with `release: '1.2'` are registered only in the test servers until then (lib/register.js).
const { query } = require('../db');

let released = null; // cached: true once Send was pressed
let testIds = new Set();
let manual = { on: [], off: [] };

async function isReleased() {
  if (released !== null) return released;
  const r = await query("SELECT key, value FROM bot_state WHERE key IN ('release_1_2', 'release_1_2_tests')").catch(() => ({ rows: [] }));
  released = Boolean(r.rows.find((x) => x.key === 'release_1_2')?.value?.on);
  manual = r.rows.find((x) => x.key === 'release_1_2_tests')?.value ?? manual;
  return released;
}

async function refreshTestGuilds(client) {
  await isReleased();
  const owners = await require('../commands/dev/showroom').ownerIds(client).catch(() => []);
  const extra = String(process.env.RELEASE_TEST_GUILDS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const mine = [...client.guilds.cache.filter((g) => owners.includes(g.ownerId)).keys()];
  testIds = new Set([...mine, ...extra, ...(manual.on ?? [])].filter((id) => !(manual.off ?? []).includes(id)));
  return testIds;
}
const isTest = (gid) => testIds.has(gid);
// For code that can't wait (effects, menus): released (as last read) or a test server
const isOnSync = (gid) => released === true || (gid ? testIds.has(gid) : false);
async function isOn(gid) {
  if (await isReleased()) return true;
  return isTest(gid);
}

// The owner switches a server in or out of the test (then the commands are registered again)
async function setTest(client, gid, on) {
  await isReleased();
  manual = { on: (manual.on ?? []).filter((x) => x !== gid), off: (manual.off ?? []).filter((x) => x !== gid) };
  manual[on ? 'on' : 'off'].push(gid);
  await query("INSERT INTO bot_state (key, value) VALUES ('release_1_2_tests', $1) ON CONFLICT (key) DO UPDATE SET value = $1", [JSON.stringify(manual)]);
  await refreshTestGuilds(client);
  const cmds = [...client.commands.values()];
  await require('./register').registerCommands(client, cmds);
  if (!on) await client.guilds.cache.get(gid)?.commands.set([]).catch(() => {});
}

async function release() {
  await query("INSERT INTO bot_state (key, value) VALUES ('release_1_2', $1) ON CONFLICT (key) DO UPDATE SET value = $1",
    [JSON.stringify({ on: true, at: new Date().toISOString() })]);
  released = true;
}

// For tests
function _set(on, ids = []) { released = on; testIds = new Set(ids); }

module.exports = { isOnSync, isOn, isReleased, isTest, refreshTestGuilds, setTest, release, _set, VERSION: '1.2', tests: () => [...testIds] };
