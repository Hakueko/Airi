// The weekly café goal: serve N cups between Monday and Sunday (UTC). Everyone who helped gets a reward.
const { query } = require('../db');
const { WORLD } = require('./world'); // v1.3: players, pets, badges… are global
const badges = require('./badges');

const REWARD = 25;
const MIN_GOAL = 30;

function monday(d = new Date()) {
  const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  m.setUTCDate(m.getUTCDate() - ((m.getUTCDay() + 6) % 7));
  return m;
}
const day = (d) => d.toISOString().slice(0, 10);

// Makes sure the café has a goal for this week; returns { goal, done, start, isNew }
async function ensure(guildId) {
  const start = monday();
  const c = (await query('SELECT week_goal, week_start, week_done FROM cafes WHERE guild_id = $1', [guildId])).rows[0];
  if (!c) return null;
  if (c.week_start && day(new Date(c.week_start)) === day(start)) return { goal: c.week_goal, done: c.week_done, start, isNew: false };
  const last = (await query(
    `SELECT count(*)::int AS n FROM orders WHERE guild_id = $1 AND status = 'served' AND served_at >= $2 AND served_at < $3`,
    [guildId, new Date(start.getTime() - 7 * 86400e3), start])).rows[0].n;
  const goal = Math.max(MIN_GOAL, Math.ceil((last * 1.1) / 5) * 5);
  const r = await query(
    'UPDATE cafes SET week_goal = $2, week_start = $3, week_done = false WHERE guild_id = $1 AND (week_start IS NULL OR week_start <> $3) RETURNING 1',
    [guildId, goal, day(start)]);
  return { goal, done: false, start, isNew: Boolean(r.rowCount) };
}

async function progress(guildId) {
  const w = await ensure(guildId);
  if (!w) return null;
  const n = (await query("SELECT count(*)::int AS n FROM orders WHERE guild_id = $1 AND status = 'served' AND served_at >= $2", [guildId, w.start])).rows[0].n;
  return { ...w, n };
}

// After each served order: announce a new goal, or celebrate a reached one
async function onServe(guildId, cafeChannel) {
  const channel = cafeChannel?.client ? (await require('./cafelog').logChannel(cafeChannel.client, guildId)) ?? cafeChannel : cafeChannel;
  const p = await progress(guildId);
  if (!p) return;
  if (p.isNew) {
    await channel?.send({ content: `-# 🎯 New weekly goal: serve **${p.goal}** cups by Sunday night. Everyone who orders or brews helps!` }).catch(() => {});
  }
  if (p.done || p.n < p.goal) return;
  const won = await query('UPDATE cafes SET week_done = true WHERE guild_id = $1 AND NOT week_done RETURNING 1', [guildId]);
  if (!won.rowCount) return;
  const people = (await query(
    `SELECT DISTINCT u FROM (SELECT user_id AS u FROM orders WHERE guild_id = $1 AND status = 'served' AND served_at >= $2
     UNION SELECT barista_id FROM orders WHERE guild_id = $1 AND status = 'served' AND served_at >= $2 AND barista_id IS NOT NULL) x`,
    [guildId, p.start])).rows.map((r) => r.u);
  for (const u of people) {
    await query(
      `INSERT INTO wallets (guild_id, user_id, credits) VALUES ($1, $2, $3)
       ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $3`, [WORLD, u, REWARD]);
    await badges.award(guildId, u, 'team');
  }
  // and the café gets a decoration it doesn't have yet, as a thank-you
  const { DECOR, ORDER } = require('./decor');
  const have = (await query('SELECT decor FROM cafes WHERE guild_id = $1', [guildId])).rows[0]?.decor ?? [];
  const gift = ORDER.find((id) => !have.includes(id));
  if (gift) await query('UPDATE cafes SET decor = array_append(decor, $2) WHERE guild_id = $1 AND NOT ($2 = ANY(decor))', [guildId, gift]);
  await channel?.send({
    content: `🎯 **Weekly goal reached!**${gift ? ` A regular left a gift: ${DECOR[gift].emoji} a **${DECOR[gift].name.toLowerCase()}** for the café!` : ''} ${p.goal} cups served this week. Thank you, everyone! The **${people.length}** guests and baristas who helped get **${REWARD}** credits and the 🎯 Team player badge.`,
    allowedMentions: { parse: [] },
  }).catch(() => {});
}

module.exports = { ensure, progress, onServe, REWARD };
