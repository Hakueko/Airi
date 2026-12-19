// top.gg votes. top.gg calls POST /topgg (Authorization = TOPGG_WEBHOOK_AUTH) when someone votes.
// The vote waits as a reward for 7 days; /vote claims it in the server where it's used.
const crypto = require('crypto');
const { WORLD } = require('./world'); // v1.3: players, pets, badges… are global
const { query } = require('../db');

const REWARD = { credits: 30, xp: 20 };   // per vote, doubled on weekends
const KEEP_DAYS = 7;
const SUPPORTER = 10;                      // votes for the Supporter badge

function same(a, b) {
  const x = Buffer.from(String(a ?? '')); const y = Buffer.from(String(b ?? ''));
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}

// The web endpoint. Two kinds of top.gg webhooks:
//  - signed (current dashboard): header x-topgg-signature "t=<unix>,v1=<hex>", HMAC-SHA256 of "<t>.<raw body>" with TOPGG_WEBHOOK_SECRET (whs_…)
//    body { type: 'vote.create' | 'webhook.test', data: { id, weight, user: { platform_id } } }
//  - legacy: header Authorization = TOPGG_WEBHOOK_AUTH, body { user, type: 'upvote' | 'test', isWeekend }
async function rawBody(req) {
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 20_000) break; }
  return raw;
}

function signed(req, raw) {
  const secret = process.env.TOPGG_WEBHOOK_SECRET; const h = String(req.headers['x-topgg-signature'] ?? '');
  if (!secret || !h) return false;
  const parts = Object.fromEntries(h.split(',').map((p) => p.trim().split('=')));
  const t = Number(parts.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > 300) return false; // older than 5 minutes: refuse
  const want = crypto.createHmac('sha256', secret).update(`${parts.t}.${raw}`).digest('hex');
  return same(want, parts.v1);
}

async function webhook(req, res, { send, client }) {
  const raw = await rawBody(req);
  let body = {}; try { body = JSON.parse(raw || '{}'); } catch { return send(res, 400, { error: 'bad json' }); }
  let vote = null; // { user, weekend, id, test }
  const why = (code, reason) => { console.warn(`[topgg] refused (${code}): ${reason}`); return send(res, code, { error: reason }); };
  console.log(`[topgg] request: ${req.headers['x-topgg-signature'] ? 'signed' : req.headers.authorization ? 'legacy' : 'no signature or authorization'} · ${String(body.type ?? '?')}`);
  if (req.headers['x-topgg-signature']) {
    if (!process.env.TOPGG_WEBHOOK_SECRET) return why(401, 'TOPGG_WEBHOOK_SECRET is not set in Render');
    if (!signed(req, raw)) return why(401, 'signature does not match TOPGG_WEBHOOK_SECRET (or the request is older than 5 minutes)');
    const u = String(body.data?.user?.platform_id ?? '');
    vote = { user: u, weekend: Number(body.data?.weight ?? 1) >= 2, id: body.data?.id ? String(body.data.id) : null, test: body.type === 'webhook.test' };
  } else {
    if (!process.env.TOPGG_WEBHOOK_AUTH || !same(req.headers.authorization, process.env.TOPGG_WEBHOOK_AUTH)) return why(401, 'authorization does not match TOPGG_WEBHOOK_AUTH');
    vote = { user: String(body.user ?? ''), weekend: !!body.isWeekend, id: null, test: body.type === 'test' };
  }
  if (!/^\d{5,25}$/.test(vote.user)) return why(400, `no voter id in the request (keys: ${Object.keys(body.data ?? body).join(', ')})`);
  if (vote.test) console.log('[topgg] test vote from', vote.user);
  // test votes count too (so the owner can try /vote); a retried vote with the same id is ignored
  const r = await query('INSERT INTO votes (user_id, weekend, ext_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING id', [vote.user, vote.weekend, vote.id]);
  send(res, 200, { ok: true }); // answer quickly (top.gg waits 5 seconds at most)
  console.log(`[topgg] vote from ${vote.user}${vote.test ? ' (test)' : ''}${r.rowCount ? '' : ' (already counted)'}`);
  if (!r.rowCount) return;
  // a little thank-you in DMs (they just voted, so they expect to hear from Airi)
  const u = await client?.users.fetch(vote.user).catch(() => null);
  const cmd = client?.application?.commands.cache.find((c) => c.name === 'vote');
  if (!u) console.warn('[topgg] could not find the voter to DM them');
  u?.send(`☕ Thank you for voting for Airi!${vote.weekend ? ' Weekend votes count double.' : ''} Your reward is waiting: use ${cmd ? `</vote:${cmd.id}>` : '**/vote**'} in any server with Airi.\n-# It stays for ${KEEP_DAYS} days. You can vote again in 12 hours.`).catch((e) => console.warn('[topgg] thank-you DM failed:', e.message));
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
    await query('UPDATE wallets SET credits = credits + $3, xp = xp + $4 WHERE guild_id = $1 AND user_id = $2', [WORLD, userId, out.credits, out.xp]);
    out.level = await levels.check(client, guildId, userId);
    // v1.3 (#84): a 💌 Vote Crate for every vote, and a 🌟 Star Crate on every 7-vote streak (votes within 36 hours)
    const C = require('./collect');
    await C.grantCrate(userId, 'vote', got.rowCount);
    const times = (await query('SELECT voted_at FROM votes WHERE user_id = $1 ORDER BY voted_at DESC LIMIT 60', [userId])).rows.map((r) => new Date(r.voted_at).getTime());
    let streak = times.length ? 1 : 0;
    for (let i = 1; i < times.length && times[i - 1] - times[i] <= 36 * 3600e3; i += 1) streak += 1;
    out.streak = streak; out.crates = got.rowCount;
    const stars = (await query("SELECT n FROM player_stats WHERE user_id = $1 AND stat = 'vote_star_at'", [userId])).rows[0]?.n ?? 0;
    if (streak >= 7 && streak % 7 === 0 && Number(stars) !== times[0]) {
      await C.grantCrate(userId, 'star', 1); out.star = true;
      await query(`INSERT INTO player_stats (user_id, stat, n) VALUES ($1, 'vote_star_at', $2) ON CONFLICT (user_id, stat) DO UPDATE SET n = $2`, [userId, times[0]]);
    }
  }
  const stats = (await query(`SELECT count(*)::int AS total, max(voted_at) AS last FROM votes WHERE user_id = $1`, [userId])).rows[0];
  out.total = stats.total;
  out.next = stats.last ? new Date(new Date(stats.last).getTime() + 12 * 3600e3) : null;
  if (stats.total >= SUPPORTER) out.badge = await require('./badges').award(guildId, userId, 'supporter').catch(() => null);
  return out;
}

// Server count and command list on the top.gg page. TOPGG_TOKEN = a token from top.gg → Integrations & API → Token
// (Write permission). Current API: Bearer token, PATCH /api/v1/projects/@me/metrics and PUT …/commands.
// Older tokens only work on the legacy API (no Bearer, /api/bots/:id/stats), so that is the fallback.
const V1 = 'https://top.gg/api/v1/projects/@me';
let lastPosted = null; let warned = false; let soon = null; let legacy = false;
async function call(method, url, body, bearer = true) {
  const r = await fetch(url, {
    method, signal: AbortSignal.timeout(10000),
    headers: { Authorization: bearer ? `Bearer ${process.env.TOPGG_TOKEN}` : process.env.TOPGG_TOKEN, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw Object.assign(new Error(`top.gg answered ${r.status} ${(await r.text().catch(() => '')).slice(0, 120)}`), { status: r.status });
}
async function postStats(client) {
  if (!process.env.TOPGG_TOKEN || !client?.isReady?.()) return;
  const n = client.guilds.cache.size;
  if (n === lastPosted) return;
  try {
    if (!legacy) {
      try { await call('PATCH', `${V1}/metrics`, { server_count: n }); } catch (e) {
        if (e.status !== 401 && e.status !== 403) throw e;
        legacy = true; // an older token: use the legacy API from now on
      }
    }
    if (legacy) await call('POST', `https://top.gg/api/bots/${client.user.id}/stats`, { server_count: n }, false);
    lastPosted = n; warned = false; console.log(`[topgg] server count posted: ${n}`);
  } catch (e) { if (!warned) console.warn('[topgg] posting the server count failed:', e.message); warned = true; }
}
// The command list for top.gg's Commands tab (once per start; only with a current token)
async function postCommands(client, commands) {
  if (!process.env.TOPGG_TOKEN || legacy) return;
  const list = [...commands.values()].filter((c) => c.category !== 'dev').map((c) => c.data.toJSON());
  try { await call('PUT', `${V1}/commands`, list); console.log(`[topgg] command list posted: ${list.length}`); } catch (e) { console.warn('[topgg] posting the command list failed:', e.message); }
}
function watchStats(client) {
  const later = () => { clearTimeout(soon); soon = setTimeout(() => postStats(client), 60e3); };
  client.once('ready', async () => {
    await postStats(client); setInterval(() => postStats(client), 30 * 60e3).unref();
    if (client.commands) await postCommands(client, client.commands);
  });
  client.on('guildCreate', later); client.on('guildDelete', later);
}

module.exports = { REWARD, KEEP_DAYS, SUPPORTER, webhook, claim, postStats, postCommands, watchStats };
