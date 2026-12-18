// v1.3: little notes for a player (a sale on the market, a gift, a friend request, a trade…), shown privately
// the next time they use Airi. No DMs needed, nothing gets lost.
const { query } = require('../db');

async function add(uid, text) {
  if (!uid || String(uid).startsWith('npc:')) return;
  await query('INSERT INTO player_notes (user_id, text) VALUES ($1, $2)', [uid, text.slice(0, 300)]).catch(() => {});
}
async function take(uid) {
  return (await query(`UPDATE player_notes SET seen = true WHERE id IN (
    SELECT id FROM player_notes WHERE user_id = $1 AND NOT seen ORDER BY at LIMIT 6) RETURNING text`, [uid])).rows.map((r) => r.text);
}
async function flush(interaction) {
  if (!(interaction.replied || interaction.deferred)) return;
  const t = await take(interaction.user.id);
  if (!t.length) return;
  await interaction.followUp({ content: `📬 **While you were away**\n${t.map((x) => `-# ${x}`).join('\n')}`, flags: 64, allowedMentions: { parse: [] } }).catch(() => {});
}

module.exports = { add, take, flush };
