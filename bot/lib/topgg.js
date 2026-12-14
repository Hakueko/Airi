// top.gg votes. top.gg calls POST /topgg (Authorization = TOPGG_WEBHOOK_AUTH) when someone votes.
// The vote waits as a reward for 7 days; /vote claims it in the server where it's used.
const crypto = require('crypto');
const { query } = require('../db');

const REWARD = { credits: 30, xp: 20 };   // per vote, doubled on weekends
const KEEP_DAYS = 7;
const SUPPORTER = 10;                      // votes for the Supporter badge

function same(a, b) {
  const x = Buffer.from(String(a ?? '')); const y = Buffer.from(String(b ?? ''));
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}

// The web endpoint
async function webhook(req, res, { readJson, send, client }) {
  if (!process.env.TOPGG_WEBHOOK_AUTH || !same(req.headers.authorization, process.env.TOPGG_WEBHOOK_AUTH)) return send(res, 401, { error: 'unauthorized' });
  const body = await readJson(req);
  if (!/^\d{5,25}$/.test(String(body.user ?? ''))) return send(res, 400, { error: 'no user' });
  if (body.type === 'test') { console.log('[topgg] test vote from', body.user); }
  await query('INSERT INTO votes (user_id, weekend) VALUES ($1, $2)', [body.user, !!body.isWeekend]);
  send(res, 200, { ok: true });
  // a little thank-you in DMs (they just voted, so they expect to hear from Airi)
  const u = await client?.users.fetch(body.user).catch(() => null);
  const vote = client?.application?.commands.cache.find((c) => c.name === 'vote');
  u?.send(`☕ Thank you for voting for Airi!${body.isWeekend ? ' Weekend votes count double.' : ''} Your reward is waiting: use ${vote ? `</vote:${vote.id}>` : '**/vote**'} in any server with Airi.\n-# It stays for ${KEEP_DAYS} days. You can vote again in 12 hours.`).catch(() => {});
}

// Claim every waiting vote in this server. Returns { votes, credits, xp, level, badge, total, next }
async function claim(client, guildId, userId) {
  const got = await query(
    `UPDATE votes SET claimed_guild = $1, claimed_at = now()
     WHERE user_id = $2 AND claimed_guild IS NULL AND voted_at > now() - interval '${KEEP_DAYS} days' RETURNING weekend`, [guildId, userId]);
  const n = got.rows.reduce((a, r) => a + (r.weekend ? 2 : 1), 0);
  const out = { votes: got.rowCount, credits: n * REWARD.credits, xp: n * REWARD.xp, level: null, badge: null };
  if (n) {
    const economy = require('./economy'); const levels = require('./levels');
    await economy.touchWallet(guildId, userId);
    await levels.check(client, guildId, userId);
    await query('UPDATE wallets SET credits = credits + $3, xp = xp + $4 WHERE guild_id = $1 AND user_id = $2', [guildId, userId, out.credits, out.xp]);
    out.level = await levels.check(client, guildId, userId);
  }
  const stats = (await query(`SELECT count(*)::int AS total, max(voted_at) AS last FROM votes WHERE user_id = $1`, [userId])).rows[0];
  out.total = stats.total;
  out.next = stats.last ? new Date(new Date(stats.last).getTime() + 12 * 3600e3) : null;
  if (stats.total >= SUPPORTER) out.badge = await require('./badges').award(guildId, userId, 'supporter').catch(() => null);
  return out;
}

module.exports = { REWARD, KEEP_DAYS, SUPPORTER, webhook, claim };
