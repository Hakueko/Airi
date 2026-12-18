// Levels ("Regulars"): XP comes from chatting, voice and treats; each level needs a bit more than the last.
// Reaching a level gives credits, maybe a role the server set up, and a small line in the café news.
const { query } = require('../db');
const { WORLD } = require('./world'); // v1.3: players, pets, badges… are global

const CURVE = { first: 100, step: 75 }; // level 1 -> 2 needs 100 XP, then 75 more each level
const RANKS = [
  { level: 1, name: 'New face', emoji: '🌱' },
  { level: 3, name: 'Familiar face', emoji: '👋' },
  { level: 5, name: 'Regular', emoji: '🪑' },
  { level: 10, name: 'Café friend', emoji: '☕' },
  { level: 15, name: 'Local favourite', emoji: '⭐' },
  { level: 20, name: 'Part of the furniture', emoji: '🛋️' },
  { level: 30, name: 'Café legend', emoji: '👑' },
];
const REWARD_PER_LEVEL = 5; // credits: level × this

const need = (level) => CURVE.first + CURVE.step * (level - 1);
// { level, into (XP into this level), need (XP for the next) }
function fromXp(xp) {
  let level = 1; let left = Math.max(0, xp ?? 0);
  while (left >= need(level)) { left -= need(level); level += 1; }
  return { level, into: left, need: need(level) };
}
const rankOf = (level) => [...RANKS].reverse().find((r) => level >= r.level);

// After XP was added: handle a new level (once). Safe to call often.
async function check(client, guildId, userId) {
  const w = (await query('SELECT xp, level FROM wallets WHERE guild_id = $1 AND user_id = $2', [WORLD, userId])).rows[0];
  if (!w) return null;
  const { level } = fromXp(w.xp);
  if (w.level == null) { // first time we look: no fanfare for levels earned before levels existed
    await query('UPDATE wallets SET level = $3 WHERE guild_id = $1 AND user_id = $2 AND level IS NULL', [WORLD, userId, level]);
    return null;
  }
  require('./achieve').reach(userId, 'level', level).catch(() => {});
  if (level <= w.level) return null;
  const won = await query('UPDATE wallets SET level = $3 WHERE guild_id = $1 AND user_id = $2 AND level < $3 RETURNING 1', [WORLD, userId, level]);
  if (!won.rowCount) return null;
  let credits = 0;
  for (let l = w.level + 1; l <= level; l++) credits += l * REWARD_PER_LEVEL;
  await query('UPDATE wallets SET credits = credits + $3 WHERE guild_id = $1 AND user_id = $2', [WORLD, userId, credits]);
  const roles = await giveRoles(client, guildId, userId, level);
  const before = rankOf(w.level); const now = rankOf(level);
  const name = await displayName(client, guildId, userId);
  const line = `-# 🎉 **${name}** reached **level ${level}**${now !== before ? ` and is now a ${now.emoji} **${now.name}**` : ''}! +${credits} credits${roles.length ? ` · new role: ${roles.map((r) => `**${r}**`).join(', ')}` : ''}`;
  await require('./cafelog').log(client, guildId, { content: line, allowedMentions: { parse: [] }, airi: `${name}, one of your regulars, just reached level ${level}${now !== before ? ` and is now a "${now.name}"` : ''}.` }).catch(() => {});
  return { level, credits, roles };
}

async function displayName(client, guildId, userId) {
  const g = client?.guilds?.cache.get(guildId);
  const m = g ? g.members.cache.get(userId) ?? await g.members.fetch(userId).catch(() => null) : null;
  return m?.displayName ?? 'Someone';
}

// Roles for every level reached so far (so a missed one is fixed next time). Returns the names given now.
async function giveRoles(client, guildId, userId, level) {
  const rows = (await query('SELECT role_id FROM level_roles WHERE guild_id = $1 AND level <= $2', [guildId, level])).rows;
  if (!rows.length) return [];
  const g = client?.guilds?.cache.get(guildId);
  const m = g && await g.members.fetch(userId).catch(() => null);
  if (!m) return [];
  const given = [];
  for (const { role_id: id } of rows) {
    if (m.roles.cache.has(id)) continue;
    const role = g.roles.cache.get(id);
    if (!role) continue;
    if (await m.roles.add(role, 'Level reward').then(() => true).catch(() => false)) given.push(role.name);
  }
  return given;
}

// Where someone is on the server's list (1 = top)
async function position(guildId, userId) {
  const r = await query(
    `SELECT 1 + count(*)::int AS pos FROM wallets w JOIN branch_members b ON b.user_id = w.user_id AND b.guild_id = $3
     WHERE w.guild_id = $1 AND w.xp > COALESCE((SELECT xp FROM wallets WHERE guild_id = $1 AND user_id = $2), 0)`, [WORLD, userId, guildId]);
  return r.rows[0].pos;
}

module.exports = { CURVE, RANKS, REWARD_PER_LEVEL, need, fromXp, rankOf, check, giveRoles, position };
