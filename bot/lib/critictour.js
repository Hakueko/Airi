// v1.3 #53: the Food Critic's world tour, once a season. In the season's third week the critic travels the whole
// Airi world: they sit in on far more orders everywhere (5×). At the end, the café with the best reviews from them
// (at least 2) gets the 🧐 trophy on its branch page and a Plaza post; every barista who earned 5 stars gets 30 credits.
const { query } = require('../db');
const { WORLD } = require('./world');

const FROM_DAY = 14; const DAYS = 7; const BOOST = 5;
let cache = { at: 0, tour: null };
async function tour(now = Date.now()) {
  if (now - cache.at < 300e3 && cache.now === Math.floor(now / 300e3)) return cache.tour;
  const s = await require('./seasons').current().catch(() => null);
  let t = null;
  if (s) {
    const from = new Date(s.starts).getTime() + FROM_DAY * 86400e3; const to = from + DAYS * 86400e3;
    t = { season: s.id, from, to, on: now >= from && now < to };
  }
  cache = { at: now, now: Math.floor(now / 300e3), tour: t };
  return t;
}
async function chance(base) { const t = await tour().catch(() => null); return t?.on ? base * BOOST : base; }

async function results(t) {
  return (await query(`SELECT guild_id, avg(stars)::float AS avg, count(*)::int AS n FROM reviews
    WHERE user_id = 'critic' AND at >= to_timestamp($1 / 1000.0) AND at < to_timestamp($2 / 1000.0)
    GROUP BY 1 HAVING count(*) >= 2 ORDER BY avg DESC, n DESC LIMIT 5`, [t.from, t.to])).rows;
}
// Daily: once the tour is over, crown the café (once per season)
async function finish(client) {
  const t = await tour();
  if (!t || Date.now() < t.to) return null;
  const key = `critic_tour_${t.season}`;
  const done = await query("INSERT INTO bot_state (key, value) VALUES ($1, '{}') ON CONFLICT (key) DO NOTHING RETURNING 1", [key]);
  if (!done.rowCount) return null;
  const top = await results(t);
  const stars = (await query(`SELECT DISTINCT barista_id AS u FROM orders WHERE critic AND quality = 'perfect' AND status = 'served'
    AND served_at >= to_timestamp($1 / 1000.0) AND served_at < to_timestamp($2 / 1000.0) AND barista_id IS NOT NULL AND barista_id NOT LIKE 'npc:%' AND barista_id <> 'airi'`, [t.from, t.to])).rows;
  for (const { u } of stars) {
    await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ($1, $2, 30) ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + 30`, [WORLD, u]);
    await require('./notes').add(u, '🧐 **The Food Critic\'s world tour is over** · you made them a 5-star drink: **+30 credits**').catch(() => {});
  }
  if (!top.length) return { winner: null, stars: stars.length };
  const w = top[0];
  const name = client?.guilds.cache.get(w.guild_id)?.name ?? (await require('./cafe').getCafe(w.guild_id)).name ?? 'a café';
  await require('./branch').give(w.guild_id, 'critic', `Food Critic's tour, season ${t.season}`);
  await require('./plaza').add('event', `🧐 The Food Critic's world tour is over! Their favourite café: ${name} (${w.avg.toFixed(1)}★ over ${w.n} visits)`).catch(() => {});
  return { winner: w.guild_id, stars: stars.length };
}
async function line() {
  const t = await tour().catch(() => null); if (!t) return '';
  if (t.on) return `🧐 **The Food Critic's world tour is on** until <t:${Math.floor(t.to / 1000)}:R> · they sit in on 5× more orders in every café · best café wins a trophy, 5-star baristas get 30 credits`;
  if (Date.now() < t.from) return `🧐 the Food Critic's world tour starts <t:${Math.floor(t.from / 1000)}:R>`;
  return '';
}

function setup() {
  const sch = require('./scheduler');
  sch.on('critictour.daily', async (client) => { await finish(client).catch((e) => console.warn('[critictour]', e.message)); const d = new Date(); d.setUTCDate(d.getUTCDate() + 1); d.setUTCHours(1, 0, 0, 0); await sch.schedule('critictour.daily', d); });
  return async () => {
    const h = await query("SELECT 1 FROM jobs WHERE kind = 'critictour.daily' AND NOT done LIMIT 1").catch(() => null);
    if (h && !h.rowCount) await sch.schedule('critictour.daily', new Date(Date.now() + 120e3));
  };
}

module.exports = { FROM_DAY, DAYS, BOOST, tour, chance, results, finish, line, setup, _reset: () => { cache = { at: 0, tour: null }; } };
