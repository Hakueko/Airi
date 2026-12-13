// Live two-button votes on a message (Would You Rather, Never Have I Ever): one vote each, you can change it.
const { query } = require('../db');

async function vote(messageId, userId, choice) {
  await query(`INSERT INTO wyr_votes (message_id, user_id, choice) VALUES ($1, $2, $3)
               ON CONFLICT (message_id, user_id) DO UPDATE SET choice = $3`, [messageId, userId, choice]);
  return counts(messageId);
}
async function counts(messageId) {
  const r = await query('SELECT choice, count(*)::int AS n FROM wyr_votes WHERE message_id = $1 GROUP BY choice', [messageId]);
  const c = [0, 0]; for (const row of r.rows) c[row.choice] = row.n;
  return c;
}
// "▓▓▓▓▓▓░░░░ 60%"
function bar(n, total, width = 10) {
  const p = total ? n / total : 0; const full = Math.round(p * width);
  return `${'▓'.repeat(full)}${'░'.repeat(width - full)} ${Math.round(p * 100)}%`;
}
module.exports = { vote, counts, bar };
