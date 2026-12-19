// v1.3 #50, #55: world events with one giant goal for the whole world, and art-led events.
// A world event (started by the owner line, or by an art event on its dates) has a goal in drinks served anywhere,
// sized by how many people played last week. Reaching 25/50/75/100% pays everyone who served or brewed during it.
// Art-led events run 1–2 weeks around the holidays, everywhere at once: a world event plus three cups in a new look
// that only drop while it's on.
const { query } = require('../db');
const { WORLD } = require('./world');

const TIERS = [
  { pct: 25, text: '10 credits', give: (uid) => pay(uid, 10) },
  { pct: 50, text: 'a 💌 Vote Crate', give: (uid) => require('./collect').grantCrate(uid, 'vote') },
  { pct: 75, text: '25 credits', give: (uid) => pay(uid, 25) },
  { pct: 100, text: 'a 🌟 Star Crate', give: (uid) => require('./collect').grantCrate(uid, 'star') },
];
const pay = (uid, n) => query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ($1, $2, $3)
  ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $3`, [WORLD, uid, n]);

// [month, day] UTC, inclusive. Each one has a cup glaze for its three event cups (see collect.js)
const ART = {
  lanterns: { name: 'Snow Lantern Nights', emoji: '🏮', from: [12, 18], to: [12, 31], glaze: { name: 'Lantern', c: [236, 150, 80], deco: 'star' } },
  hearts: { name: 'Heartfelt Week', emoji: '💗', from: [2, 8], to: [2, 14], glaze: { name: 'Heartfelt', c: [232, 140, 170], deco: 'heart' } },
  petals: { name: 'Petal Parade', emoji: '🦋', from: [4, 5], to: [4, 18], glaze: { name: 'Petal', c: [190, 210, 240], deco: 'butterfly' } },
  lemonade: { name: 'Lemonade Days', emoji: '🍋', from: [7, 14], to: [7, 27], glaze: { name: 'Lemonade', c: [244, 226, 110], deco: 'sun' } },
  moonlit: { name: 'Moonlit Ghosts', emoji: '👻', from: [10, 24], to: [11, 2], glaze: { name: 'Moonlit', c: [110, 100, 160], deco: 'ghost' } },
};
const md = (d) => (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
function artNow(d = new Date()) {
  const x = md(d);
  for (const [key, a] of Object.entries(ART)) {
    const f = a.from[0] * 100 + a.from[1]; const t = a.to[0] * 100 + a.to[1];
    if (f <= t ? x >= f && x <= t : x >= f || x <= t) return { key, ...a };
  }
  return null;
}
function artEnd(a, d = new Date()) {
  const e = new Date(Date.UTC(d.getUTCFullYear(), a.to[0] - 1, a.to[1], 23, 59)); if (e < d) e.setUTCFullYear(e.getUTCFullYear() + 1);
  return e.getTime();
}

async function current() {
  const e = (await query("SELECT value FROM bot_state WHERE key = 'world_event'")).rows[0]?.value;
  return e && e.until > Date.now() ? e : e ? { ...e, over: true } : null;
}
async function save(e) { await query("INSERT INTO bot_state (key, value) VALUES ('world_event', $1) ON CONFLICT (key) DO UPDATE SET value = $1", [JSON.stringify(e)]); }

// The goal: 12 drinks for every player active last week, at least 300
async function goalFor() {
  const n = (await query("SELECT count(DISTINCT user_id)::int AS n FROM orders WHERE status = 'served' AND served_at > now() - interval '7 days' AND user_id NOT LIKE 'npc:%'")).rows[0].n;
  return Math.max(300, Math.round((n * 12) / 50) * 50);
}
async function start({ name, hours, mult = 2, art = null }) {
  const e = { name, mult, art, start: Date.now(), until: Date.now() + hours * 3600e3, goal: await goalFor(), paid: [] };
  await save(e);
  await require('./plaza').add('event', `${name} is on in the whole Airi world: ${e.goal} drinks together, rewards at 25/50/75/100%, ×${mult} season points!`).catch(() => {});
  return e;
}
async function progress(e) {
  return (await query("SELECT count(*)::int AS n FROM orders WHERE status = 'served' AND served_at >= to_timestamp($1 / 1000.0) AND served_at <= to_timestamp($2 / 1000.0)", [e.start, e.until])).rows[0].n;
}
async function helpers(e) {
  return (await query(`SELECT DISTINCT u FROM (SELECT user_id AS u FROM orders WHERE status = 'served' AND served_at >= to_timestamp($1 / 1000.0) AND served_at <= to_timestamp($2 / 1000.0)
    UNION SELECT barista_id FROM orders WHERE status = 'served' AND served_at >= to_timestamp($1 / 1000.0) AND served_at <= to_timestamp($2 / 1000.0)) x
    WHERE u IS NOT NULL AND u NOT LIKE 'npc:%' AND u <> 'airi'`, [e.start, e.until])).rows.map((r) => r.u);
}
// Pays every tier reached and not paid yet (every 15 minutes, and when the event ends)
async function check() {
  const e = (await query("SELECT value FROM bot_state WHERE key = 'world_event'")).rows[0]?.value;
  if (!e?.goal) return null;
  const have = await progress(e); const pct = Math.floor((have / e.goal) * 100);
  const fresh = TIERS.filter((t) => pct >= t.pct && !(e.paid ?? []).includes(t.pct));
  if (fresh.length) {
    const us = await helpers(e);
    for (const t of fresh) { for (const u of us) await t.give(u).catch(() => {}); e.paid = [...(e.paid ?? []), t.pct]; }
    await save(e);
    for (const t of fresh) {
      await require('./plaza').add('event', `${e.name}: the world reached ${t.pct}%! ${us.length} helpers got ${t.text}`).catch(() => {});
      for (const u of us) await require('./notes').add(u, `🎉 **${e.name}** reached **${t.pct}%** · you helped, so you got ${t.text}`).catch(() => {});
    }
  }
  return { have, pct, paid: e.paid };
}
async function line() {
  const e = await current(); if (!e?.goal || e.over) return null;
  const have = await progress(e); const pct = Math.min(100, Math.floor((have / e.goal) * 100));
  const bar = '▰'.repeat(Math.round(pct / 10)) + '▱'.repeat(10 - Math.round(pct / 10));
  return `${bar} **${have}/${e.goal}** drinks served together (${pct}%) · ${TIERS.map((t) => `${(e.paid ?? []).includes(t.pct) ? '✅' : '▫️'} ${t.pct}% ${t.text}`).join(' · ')}`;
}
// Daily: an art event starts on its first day (if no other world event is on); a finished event gets its last check
async function daily() {
  await check();
  const a = artNow(); const e = await current();
  if (a && (!e || e.over) && !(e?.art === a.key && e.until >= artEnd(a) - 3600e3)) {
    await start({ name: `${a.emoji} ${a.name}`, hours: (artEnd(a) - Date.now()) / 3600e3, mult: 1.5, art: a.key });
    return a.key;
  }
  return null;
}

function setup() {
  const sch = require('./scheduler');
  sch.on('worldgoal.check', async () => { await check().catch((e) => console.warn('[worldgoal]', e.message)); await sch.schedule('worldgoal.check', new Date(Date.now() + 15 * 60e3)); });
  sch.on('worldgoal.daily', async () => { await daily().catch((e) => console.warn('[worldgoal]', e.message)); const d = new Date(); d.setUTCDate(d.getUTCDate() + 1); d.setUTCHours(0, 10, 0, 0); await sch.schedule('worldgoal.daily', d); });
  return async () => {
    for (const k of ['worldgoal.check', 'worldgoal.daily']) {
      const h = await query('SELECT 1 FROM jobs WHERE kind = $1 AND NOT done LIMIT 1', [k]).catch(() => null);
      if (h && !h.rowCount) await sch.schedule(k, new Date(Date.now() + 60e3));
    }
  };
}

module.exports = { TIERS, ART, artNow, artEnd, current, goalFor, start, progress, helpers, check, line, daily, setup };
