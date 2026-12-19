// v1.3: the World Road. One road for the whole Airi world, a new one each season: every brew, order, errand and
// review anywhere moves it forward. Each level asks for two things (sized by how many people play), every 5th
// level is a boss (much bigger, a crate for everyone who helped). Everyone who helped a level gets credits.
const { query } = require('../db');

const KINDS = {
  serve: { label: 'drinks served', emoji: '🫖', ev: ['brew', 'perfect'], per: 2.0 },
  perfect: { label: 'perfect brews', emoji: '⭐', ev: ['perfect'], per: 0.6 },
  order: { label: 'orders', emoji: '☕', ev: ['order'], per: 2.0 },
  errand: { label: 'errands', emoji: '🧺', ev: ['errand'], per: 0.8 },
  regular: { label: 'regulars served', emoji: '🪑', ev: ['regular'], per: 0.5 },
  review: { label: 'reviews', emoji: '📝', ev: ['review'], per: 0.5 },
  art: { label: 'latte art', emoji: '🎨', ev: ['art'], per: 0.8 },
  bake: { label: 'batches baked', emoji: '🥐', ev: ['bake'], per: 0.3 },
};
const BOSSES = ['The Great Rush', 'The Midnight Queue', 'The Festival Crowd', 'The Critics\' Convention', 'The Snowed-In Morning', 'The Grand Opening Day'];
const PAY = { level: 15, top: 50, boss: 40 };
const isBoss = (lv) => lv % 5 === 0;

async function players() {
  const n = (await query("SELECT count(DISTINCT user_id)::int AS n FROM branch_members WHERE last_seen > now() - interval '7 days'")).rows[0].n;
  return Math.max(10, n);
}
async function makeParts(level) {
  const n = await players();
  const keys = Object.keys(KINDS);
  const a = keys[(level * 3) % keys.length]; let b = keys[(level * 7 + 2) % keys.length];
  if (b === a) b = keys[(level * 7 + 3) % keys.length];
  const grow = 1 + level * 0.04; const boss = isBoss(level) ? 3 : 1;
  const size = (k) => Math.max(5, Math.round(KINDS[k].per * n * grow * boss));
  return isBoss(level) ? [{ k: 'serve', need: size('serve'), have: 0 }, { k: a === 'serve' ? b : a, need: size(a === 'serve' ? b : a), have: 0 }]
    : [{ k: a, need: size(a), have: 0 }, { k: b, need: size(b), have: 0 }];
}

async function get() {
  const s = await require('./seasons').current();
  let r = (await query('SELECT * FROM world_road WHERE season = $1', [s.id])).rows[0];
  if (!r) r = (await query('INSERT INTO world_road (season, parts) VALUES ($1, $2) ON CONFLICT (season) DO UPDATE SET season = world_road.season RETURNING *', [s.id, JSON.stringify(await makeParts(1))])).rows[0];
  return { ...r, seasonName: s.name };
}

let chain = Promise.resolve();
const locked = (fn) => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; };
let client = null;
const setClient = (c) => { client = c; };

async function track(gid, uid, ev, n = 1) {
  if (!uid || String(uid).startsWith('npc:') || n <= 0) return null;
  if (!Object.values(KINDS).some((k) => k.ev.includes(ev))) return null;
  return locked(async () => {
    const r = await get();
    let moved = 0;
    for (const p of r.parts) if (KINDS[p.k].ev.includes(ev) && p.have < p.need) { const d = Math.min(n, p.need - p.have); p.have += d; moved += d; }
    if (!moved) return null;
    await query('UPDATE world_road SET parts = $2 WHERE season = $1', [r.season, JSON.stringify(r.parts)]);
    await query(`INSERT INTO world_help (season, level, user_id, guild_id, amount) VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (season, level, user_id) DO UPDATE SET amount = world_help.amount + $5, guild_id = COALESCE($4, world_help.guild_id)`, [r.season, r.level, uid, gid, moved]);
    if (r.parts.every((p) => p.have >= p.need)) await complete(r);
    return r;
  });
}

async function complete(r) {
  const helpers = (await query('SELECT user_id, amount FROM world_help WHERE season = $1 AND level = $2 ORDER BY amount DESC', [r.season, r.level])).rows;
  for (const [i, h] of helpers.entries()) {
    const pay = PAY.level + (i < 3 ? PAY.top : 0) + (isBoss(r.level) ? PAY.boss : 0);
    await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ('0', $1, $2) ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $2`, [h.user_id, pay]);
    if (isBoss(r.level) && i < 50) require('./moments').add(h.user_id, 'boss', `${BOSSES[(r.level / 5 - 1) % BOSSES.length]} beaten`, `World Road level ${r.level} · you helped`).catch(() => {});
    if (isBoss(r.level)) { await require('./collect').grantCrate(h.user_id, 'star'); await require('./achieve').award(h.user_id, 'world_boss').catch(() => {}); }
    await require('./notes').add(h.user_id, `🌍 World Road level ${r.level} is done! You helped · +${pay} credits${isBoss(r.level) ? ' and a 🌟 Star Crate' : ''}`);
  }
  const boss = isBoss(r.level) ? BOSSES[(r.level / 5 - 1) % BOSSES.length] : null;
  await require('./plaza').add(boss ? 'boss' : 'event', boss ? `the whole Airi world beat ${boss} (World Road level ${r.level})! ${helpers.length} people helped` : `World Road level ${r.level} is done! ${helpers.length} people helped`);
  const next = r.level + 1;
  await query('UPDATE world_road SET level = $2, parts = $3, started_at = now() WHERE season = $1', [r.season, next, JSON.stringify(await makeParts(next))]);
  void client;
}

async function myHelp(uid) {
  const r = await get();
  const lv = (await query('SELECT amount FROM world_help WHERE season = $1 AND level = $2 AND user_id = $3', [r.season, r.level, uid])).rows[0]?.amount ?? 0;
  const all = (await query('SELECT COALESCE(sum(amount), 0)::int AS n, count(*)::int AS levels FROM world_help WHERE season = $1 AND user_id = $2', [r.season, uid])).rows[0];
  return { level: lv, season: all.n, levels: all.levels };
}
async function topServers(n = 5) {
  const r = await get();
  return (await query('SELECT guild_id, sum(amount)::int AS n FROM world_help WHERE season = $1 AND guild_id IS NOT NULL GROUP BY guild_id ORDER BY n DESC LIMIT $2', [r.season, n])).rows;
}

const line = (parts) => parts.map((p) => `${KINDS[p.k].emoji} ${p.have}/${p.need} ${KINDS[p.k].label}${p.have >= p.need ? ' ✓' : ''}`).join(' · ');

module.exports = { KINDS, BOSSES, PAY, isBoss, get, track, myHelp, topServers, line, setClient };
