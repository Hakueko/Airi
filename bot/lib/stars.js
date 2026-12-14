// Café stars 1–5 (v1.1): reviews (incl. the food critic) and how happy the regulars are.
const { query } = require('../db');

async function recompute(gid) {
  const rv = (await query(`SELECT avg(stars)::float AS a, count(*)::int AS n FROM reviews WHERE guild_id = $1 AND at > now() - interval '90 days'`, [gid])).rows[0];
  const np = (await query('SELECT sum(happy)::int AS h, sum(unhappy)::int AS u FROM npc_state WHERE guild_id = $1', [gid])).rows[0];
  const parts = [];
  if (rv.n) parts.push([rv.a, Math.min(rv.n, 20)]);
  const total = (np.h ?? 0) + (np.u ?? 0);
  if (total) parts.push([1 + 4 * ((np.h ?? 0) / total), Math.min(total, 10)]);
  if (!parts.length) return null;
  const w = parts.reduce((a, [, x]) => a + x, 0);
  const stars = Math.round((parts.reduce((a, [v, x]) => a + v * x, 0) / w) * 10) / 10;
  await query('UPDATE cafes SET stars = $2 WHERE guild_id = $1', [gid, stars]);
  return stars;
}
const show = (s) => (s == null ? 'no stars yet' : `${'★'.repeat(Math.round(s))}${'☆'.repeat(5 - Math.round(s))} ${Number(s).toFixed(1)}`);

// Reviews of an item: this café's, or every café's when there are fewer than 3 here
async function forItem(gid, item) {
  const here = (await query('SELECT avg(stars)::float AS a, count(*)::int AS n FROM reviews WHERE guild_id = $1 AND item = $2', [gid, item])).rows[0];
  const all = here.n >= 3 ? here : (await query('SELECT avg(stars)::float AS a, count(*)::int AS n FROM reviews WHERE item = $1', [item])).rows[0];
  const quote = (await query(`SELECT note, user_id FROM reviews WHERE item = $1 AND note IS NOT NULL AND user_id <> 'critic' ${here.n >= 3 ? 'AND guild_id = $2' : ''} ORDER BY (guild_id = $2) DESC, at DESC LIMIT 1`,
    here.n >= 3 ? [item, gid] : [item, gid])).rows[0];
  return { avg: all.a, n: all.n, everywhere: here.n < 3, quote };
}

module.exports = { recompute, show, forItem };
