// A small grey "vote for Airi" line under /daily and /wallet.
// Shown at most once a day per person, and never to someone who voted in the last 12 hours.
const { query } = require('../db');
const { REWARD } = require('./topgg');

const EVERY = 20 * 3600e3;
const shown = new Map(); // user id -> last time the line was shown

async function voteLine(client, userId) {
  if (Date.now() - (shown.get(userId) ?? 0) < EVERY) return null;
  const r = await query(`SELECT 1 FROM votes WHERE user_id = $1 AND voted_at > now() - interval '12 hours' LIMIT 1`, [userId]).catch(() => null);
  if (!r || r.rowCount) return null;
  shown.set(userId, Date.now());
  if (shown.size > 50_000) shown.clear();
  const cmd = client.application?.commands.cache.find((c) => c.name === 'vote');
  return `-# ⭐ Vote for Airi on top.gg and get +${REWARD.credits} credits with ${cmd ? `</vote:${cmd.id}>` : '/vote'}`;
}

module.exports = { voteLine };
