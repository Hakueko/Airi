// v1.3 (#42, #6, #77): titles and profile frames. Every achievement you've earned is a title you can wear on your
// profile card (/profile title). Frames come from how many achievements you have (bronze, silver, gold), from your
// licence (Head Barista) and from boosting the Airi community server (cosmetic only).
const { query } = require('../db');

const FRAMES = {
  none: { name: 'No frame', color: null },
  bronze: { name: 'Bronze frame', color: 'rgb(196, 130, 80)', need: 10, about: '10 achievements' },
  silver: { name: 'Silver frame', color: 'rgb(200, 206, 214)', need: 25, about: '25 achievements' },
  gold: { name: 'Gold frame', color: 'rgb(240, 196, 90)', need: 50, about: '50 achievements' },
  head: { name: 'Head Barista frame', color: 'rgb(232, 176, 75)', about: 'a 👑 Head Barista licence' },
  booster: { name: 'Booster frame', color: 'rgb(244, 127, 255)', about: 'boosting the Airi community server' },
  season: { name: 'Season frame', color: 'rgb(140, 200, 230)', about: 'finishing a season pass' },
};

async function earned(uid) {
  const { ACH } = require('./achieve');
  const r = (await query('SELECT badge FROM badges WHERE user_id = $1', [uid])).rows.map((x) => x.badge);
  return r.filter((k) => ACH[k]).map((k) => ({ key: k, name: ACH[k].name, emoji: ACH[k].emoji }));
}
async function frames(uid) {
  const n = (await query('SELECT count(*)::int AS n FROM badges WHERE user_id = $1', [uid])).rows[0].n;
  const have = ['none'];
  for (const k of ['bronze', 'silver', 'gold']) if (n >= FRAMES[k].need) have.push(k);
  const lic = await require('./licence').get(uid).catch(() => null);
  if (lic?.tier === 'head') have.push('head');
  if ((await query("SELECT 1 FROM badges WHERE user_id = $1 AND badge IN ('booster')", [uid])).rowCount) have.push('booster');
  if ((await query("SELECT 1 FROM badges WHERE user_id = $1 AND badge IN ('season_pass')", [uid])).rowCount) have.push('season');
  return have;
}
async function wearing(uid) {
  const w = (await query("SELECT title, frame FROM wallets WHERE guild_id = '0' AND user_id = $1", [uid])).rows[0] ?? {};
  return { title: w.title ?? null, frame: w.frame && FRAMES[w.frame] ? w.frame : null };
}
async function set(uid, { title, frame }) {
  if (title !== undefined) await query(`INSERT INTO wallets (guild_id, user_id, title) VALUES ('0', $1, $2) ON CONFLICT (guild_id, user_id) DO UPDATE SET title = $2`, [uid, title]);
  if (frame !== undefined) await query(`INSERT INTO wallets (guild_id, user_id, frame) VALUES ('0', $1, $2) ON CONFLICT (guild_id, user_id) DO UPDATE SET frame = $2`, [uid, frame]);
}
// Boosters of the main HQ (the community server) get the Booster achievement and frame (checked when they look)
async function checkBooster(client, uid) {
  const main = (await query("SELECT guild_id FROM hqs WHERE status = 'main' LIMIT 1").catch(() => ({ rows: [] }))).rows[0];
  const g = main && client.guilds.cache.get(main.guild_id);
  const m = g && await g.members.fetch(uid).catch(() => null);
  if (m?.premiumSince) await require('./achieve').award(uid, 'booster').catch(() => {});
}

module.exports = { FRAMES, earned, frames, wearing, set, checkBooster };
