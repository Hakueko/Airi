// v1.3: the Plaza, the Airi world's shared feed. Airi posts the big moments (graduations, rare finds, finished
// sets, café of the week, world bosses…) and players can post a short line (kind words only, one every 10 minutes).
// Staff can switch the Plaza off for their server in /settings; the owner can hide posts.
const { query } = require('../db');

const KIND = {
  post: '💬', graduate: '🎓', rare: '✨', set: '🧩', cafe_level: '🏆', cotw: '🌟', boss: '🐉', season: '🎐',
  senior: '⭐', hq: '🏛️', home: '🏡', event: '🎉', comet: '☄️',
};
const COOLDOWN_MIN = 10;
const MAX_LEN = 140;

async function add(kind, text, { userId = null, guildId = null } = {}) {
  if (userId && await require('./players').muted(userId)) return null;
  return (await query('INSERT INTO plaza (kind, user_id, guild_id, text) VALUES ($1, $2, $3, $4) RETURNING *', [kind, userId, guildId, text.slice(0, 220)])).rows[0];
}
async function recent(n = 10) {
  return (await query('SELECT * FROM plaza WHERE NOT hidden ORDER BY at DESC LIMIT $1', [n])).rows;
}
async function canPost(uid) {
  if (await require('./players').muted(uid)) return 'You can\'t post on the Plaza right now.';
  const last = (await query("SELECT at FROM plaza WHERE user_id = $1 AND kind = 'post' ORDER BY at DESC LIMIT 1", [uid])).rows[0];
  if (last && Date.now() - new Date(last.at).getTime() < COOLDOWN_MIN * 60e3) return `One post every ${COOLDOWN_MIN} minutes · next <t:${Math.floor(new Date(last.at).getTime() / 1000) + COOLDOWN_MIN * 60}:R>.`;
  return null;
}
async function like(postId, uid) {
  const r = await query('INSERT INTO plaza_likes (post_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1', [postId, uid]);
  if (r.rowCount) await query('UPDATE plaza SET likes = likes + 1 WHERE id = $1', [postId]);
  return r.rowCount > 0;
}
const line = (p, client) => {
  const g = p.guild_id ? client?.guilds.cache.get(p.guild_id)?.name : null;
  return `${KIND[p.kind] ?? '•'} ${p.user_id && p.kind === 'post' ? `<@${p.user_id}>: ` : ''}${p.text}${g && p.kind === 'post' ? ` · at ${g}` : ''} · <t:${Math.floor(new Date(p.at).getTime() / 1000)}:R>${p.likes ? ` · 💗 ${p.likes}` : ''}`;
};

module.exports = { KIND, MAX_LEN, add, recent, canPost, like, line };
