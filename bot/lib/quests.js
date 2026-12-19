// v1.3 (#7, #32): personal quests from the regulars. Every day one regular asks you for a small favour (order their
// favourite, brew for someone, run errands, play a game, collect something). It counts anywhere in the Airi world;
// finishing it pays credits, season points and a heart from them. Part of "My road".
const { query } = require('../db');
const { WORLD } = require('./world');

const KINDS = [
  { stat: 'orders', need: 2, text: (n) => `order 2 drinks anywhere (${n.name} wants company)` },
  { stat: 'brews', need: 3, text: (n) => `brew 3 orders for guests (${n.name} is watching your latte art)` },
  { stat: 'errands', need: 2, text: (n) => `run 2 errands (${n.name} needs a few things from town)` },
  { stat: 'games_won', need: 1, text: (n) => `win a game (${n.name} bet on you)` },
  { stat: 'collected', need: 1, text: (n) => `find something new for your collection (${n.name} loves a surprise)` },
];
const PAY = 20;

async function today(uid) {
  const day = new Date().toISOString().slice(0, 10);
  let q = (await query('SELECT * FROM personal_quests WHERE user_id = $1 AND day = $2', [uid, day])).rows[0];
  if (!q) {
    const { NPC, KEYS } = require('./npcs');
    const seed = [...uid].reduce((a, c) => a + c.charCodeAt(0), 0) + Number(day.replace(/-/g, ''));
    const npc = KEYS[seed % KEYS.length]; const k = KINDS[seed % KINDS.length];
    const start = await require('./achieve').get(uid, k.stat).catch(() => 0);
    q = (await query(`INSERT INTO personal_quests (user_id, day, npc, stat, start, need) VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (user_id, day) DO UPDATE SET day = EXCLUDED.day RETURNING *`, [uid, day, npc, k.stat, Number(start) || 0, k.need])).rows[0];
    void NPC;
  }
  const { NPC } = require('./npcs');
  const now = Number(await require('./achieve').get(uid, q.stat).catch(() => 0)) || 0;
  const have = Math.min(q.need, Math.max(0, now - q.start));
  const k = KINDS.find((x) => x.stat === q.stat);
  return { ...q, have, npcObj: NPC[q.npc], text: k.text(NPC[q.npc]) };
}
// Pays out once, the first time it's seen done
async function check(uid) {
  const q = await today(uid);
  if (q.done || q.have < q.need) return { q, paid: false };
  const r = await query('UPDATE personal_quests SET done = true WHERE user_id = $1 AND day = $2 AND NOT done RETURNING 1', [uid, q.day]);
  if (!r.rowCount) return { q: { ...q, done: true }, paid: false };
  await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ($1, $2, $3) ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $3`, [WORLD, uid, PAY]);
  require('./seasons').add(uid, 'quest', 1).catch(() => {});
  await require('./npcs').addHearts(WORLD, uid, q.npc, 1).catch(() => {});
  return { q: { ...q, done: true }, paid: true };
}

// After any command: pays a finished quest and leaves a note (only if they've already met today's quest)
async function nudge(uid) {
  const has = (await query('SELECT 1 FROM personal_quests WHERE user_id = $1 AND day = $2 AND NOT done', [uid, new Date().toISOString().slice(0, 10)])).rowCount;
  if (!has) return;
  const r = await check(uid);
  if (r.paid) await require('./notes').add(uid, `${r.q.npcObj?.emoji ?? '☕'} **${r.q.npcObj?.name ?? 'A regular'}** is so happy: you did today's quest! **+${PAY} credits** and a heart · see **/road** → My road`);
}

module.exports = { KINDS, PAY, today, check, nudge };
