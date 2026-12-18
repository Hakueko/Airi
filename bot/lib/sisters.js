// v1.3: sister cafés. Two servers link their cafés with a code: they show on each other's café page, their
// travelling regulars visit both, a visit between sisters gives a bigger welcome, and they share a weekly goal bonus.
const { query } = require('../db');

const MAX = 5;
const pair = (x, y) => (x < y ? [x, y] : [y, x]);

async function of(gid) {
  return (await query('SELECT CASE WHEN a = $1 THEN b ELSE a END AS other, since FROM sisters WHERE a = $1 OR b = $1 ORDER BY since', [gid])).rows;
}
async function are(x, y) {
  const [a, b] = pair(x, y);
  return (await query('SELECT 1 FROM sisters WHERE a = $1 AND b = $2', [a, b])).rowCount > 0;
}
async function makeCode(gid, uid) {
  const code = `AIRI-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  await query("DELETE FROM sister_codes WHERE guild_id = $1 OR at < now() - interval '1 day'", [gid]);
  await query('INSERT INTO sister_codes (code, guild_id, by_user) VALUES ($1, $2, $3)', [code, gid, uid]);
  return code;
}
async function join(gid, code) {
  const c = (await query("DELETE FROM sister_codes WHERE code = $1 AND at > now() - interval '1 day' RETURNING *", [code.trim().toUpperCase()])).rows[0];
  if (!c) return { error: 'That code doesn\'t work (they last a day). Ask for a new one.' };
  if (c.guild_id === gid) return { error: 'That\'s your own café\'s code!' };
  if ((await of(gid)).length >= MAX || (await of(c.guild_id)).length >= MAX) return { error: `A café can have up to ${MAX} sister cafés.` };
  const [a, b] = pair(gid, c.guild_id);
  const r = await query('INSERT INTO sisters (a, b) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1', [a, b]);
  if (!r.rowCount) return { error: 'You\'re already sister cafés!' };
  return { ok: true, other: c.guild_id, by: c.by_user };
}
async function remove(gid, other) {
  const [a, b] = pair(gid, other);
  return (await query('DELETE FROM sisters WHERE a = $1 AND b = $2', [a, b])).rowCount > 0;
}

module.exports = { MAX, of, are, makeCode, join, remove };
