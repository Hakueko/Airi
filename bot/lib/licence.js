// v1.3: barista licences. Earned in the Barista Academy (run by Airi in the HQs), numbered in order
// (Barista #0042), valid in every café: a licensed barista can brew orders from the global order board.
// Tiers: barista → senior (automatic: brews + hours on shift, no strikes) → mentor → head (given by the main HQ).
const { query } = require('../db');

const TIERS = {
  trainee: { name: 'Trainee', emoji: '🎓', rank: 0 },
  barista: { name: 'Barista', emoji: '☕', rank: 1 },
  senior: { name: 'Senior Barista', emoji: '⭐', rank: 2 },
  mentor: { name: 'Mentor', emoji: '🧑‍🏫', rank: 3 },
  head: { name: 'Head Barista', emoji: '👑', rank: 4 },
};
// What each tier unlocks (#10): drinks at once on the global board, extra latte art patterns, mentoring, moderation
const PERKS = {
  trainee: { orders: 0, about: 'in training: practice brews in the Academy' },
  barista: { orders: 1, about: 'brews orders from the global board, one at a time' },
  senior: { orders: 2, patterns: ['crown', 'swan', 'rosetta'], about: 'two orders at once, and the crown, swan and rosetta pours everywhere' },
  mentor: { orders: 2, patterns: ['crown', 'swan', 'rosetta', 'star'], mentor: true, about: 'everything a Senior has, and mentoring trainees (/academy mentor)' },
  head: { orders: 3, patterns: ['crown', 'swan', 'rosetta', 'star', 'moon'], mentor: true, mod: true, about: 'three orders at once, mentoring, and keeping the world kind (/hq mute)' },
};
// The tier someone is at, Trainee included (in the Academy, no licence yet)
async function tierOf(uid) {
  const l = await get(uid);
  if (l && !l.revoked) return l.tier ?? 'barista';
  const r = (await query("SELECT 1 FROM academy_runs WHERE user_id = $1 AND step <> 'done'", [uid])).rowCount;
  return r ? 'trainee' : null;
}
const perksOf = (tier) => PERKS[tier] ?? PERKS.barista;
const SENIOR = { brews: 100, shiftMin: 600 }; // 100 global brews and 10 hours on shift, no strikes
const STRIKES_TO_SUSPEND = 3;
const SUSPEND_DAYS = 7;
const pad = (n) => String(n).padStart(4, '0');

async function get(uid) {
  return (await query('SELECT * FROM licences WHERE user_id = $1', [uid])).rows[0] ?? null;
}

// Is this licence usable right now? (not revoked, not suspended, and its holder is in an HQ)
async function state(client, uid) {
  const l = await get(uid);
  if (!l) return { ok: false, why: 'none', licence: null };
  if (l.revoked) return { ok: false, why: 'revoked', licence: l };
  if (l.suspended_until && new Date(l.suspended_until) > new Date()) return { ok: false, why: 'suspended', licence: l };
  const inHq = await require('./hq').memberOfAny(client, uid);
  if (!inHq) return { ok: false, why: 'paused', licence: l }; // paused while they're in no HQ
  return { ok: true, licence: l };
}
const WHY = {
  none: 'You need a barista licence for the global board. Get one in the Barista Academy, in an Airi HQ (see **/hq**).',
  revoked: 'Your barista licence was taken away by the HQ staff.',
  suspended: 'Your barista licence is suspended for now.',
  paused: 'Your licence is paused while you\'re not in any Airi HQ. Join one again (see **/hq**) and it works straight away.',
};

async function issue(client, uid, hqGuild) {
  const r = await query(`INSERT INTO licences (user_id, hq_guild) VALUES ($1, $2)
    ON CONFLICT (user_id) DO UPDATE SET revoked = false, suspended_until = NULL RETURNING *`, [uid, hqGuild]);
  await syncRoles(client, uid).catch(() => {});
  // v1.3 #96: Founding Barista for graduates in launch week, or among the first 100 licences
  if (r.rows[0] && (r.rows[0].number <= 100 || await require('../commands/dev/release13').launchOn().catch(() => false))) await require('./achieve').award(uid, 'founding_barista').catch(() => {});
  if (r.rows[0]) require('./moments').add(uid, 'licence', `Barista #${String(r.rows[0].number ?? r.rows[0].id ?? '').padStart(4, '0')}`, 'licensed by the Airi Academy').catch(() => {});
  return r.rows[0];
}

// A brew from the global board: count it, and promote to Senior when it's earned
async function brewed(client, uid) {
  // a strike fades after 30 days of brewing without a new one
  const l = (await query(`UPDATE licences SET brews = brews + 1,
      strikes = CASE WHEN strikes > 0 AND strike_at < now() - interval '30 days' THEN strikes - 1 ELSE strikes END,
      strike_at = CASE WHEN strikes > 0 AND strike_at < now() - interval '30 days' THEN now() ELSE strike_at END
    WHERE user_id = $1 RETURNING *`, [uid])).rows[0];
  if (l && l.tier === 'barista' && l.brews >= SENIOR.brews && l.shift_min >= SENIOR.shiftMin && l.strikes === 0) {
    await setTier(client, uid, 'senior');
    await require('./achieve').award(uid, 'senior').catch(() => {});
    const u = await client.users.fetch(uid).catch(() => null);
    require('./plaza').add('senior', `${u?.globalName ?? u?.username ?? 'A barista'} became a Senior Barista`, { userId: uid }).catch(() => {});
    return 'senior';
  }
  return null;
}
async function setTier(client, uid, tier) {
  if (!TIERS[tier]) return null;
  const l = (await query('UPDATE licences SET tier = $2, promoted_at = now() WHERE user_id = $1 RETURNING *', [uid, tier])).rows[0];
  if (l && tier === 'mentor') await require('./achieve').award(uid, 'mentor').catch(() => {});
  if (l) await syncRoles(client, uid).catch(() => {});
  return l;
}
async function strike(client, uid) {
  const l = (await query('UPDATE licences SET strikes = strikes + 1, strike_at = now() WHERE user_id = $1 RETURNING *', [uid])).rows[0];
  if (l && l.strikes >= STRIKES_TO_SUSPEND) {
    await query('UPDATE licences SET suspended_until = now() + make_interval(days => $2), strikes = 0 WHERE user_id = $1', [uid, SUSPEND_DAYS]);
    return { ...l, suspended: true };
  }
  return l;
}
async function revoke(client, uid, on = true) {
  const l = (await query('UPDATE licences SET revoked = $2 WHERE user_id = $1 RETURNING *', [uid, on])).rows[0];
  if (l) await syncRoles(client, uid).catch(() => {});
  return l;
}

// The tier's role in every HQ they're in (and only that one), and the "licensed barista" role servers chose
async function syncRoles(client, uid) {
  const l = await get(uid);
  for (const c of (await query('SELECT guild_id, licence_role FROM cafes WHERE licence_role IS NOT NULL')).rows) {
    const g = client.guilds.cache.get(c.guild_id);
    const m = g ? await g.members.fetch(uid).catch(() => null) : null;
    if (!m) continue;
    const want = Boolean(l && !l.revoked);
    if (want && !m.roles.cache.has(c.licence_role)) await m.roles.add(c.licence_role, 'Airi barista licence').catch(() => {});
    if (!want && m.roles.cache.has(c.licence_role)) await m.roles.remove(c.licence_role, 'Airi barista licence').catch(() => {});
  }
  for (const h of await require('./hq').list({ live: true })) {
    const g = client.guilds.cache.get(h.guild_id);
    const m = g ? await g.members.fetch(uid).catch(() => null) : null;
    if (!m) continue;
    const want = l && !l.revoked ? h.roles?.[l.tier] : null;
    for (const [tier, roleId] of Object.entries(h.roles ?? {})) {
      if (!roleId || !TIERS[tier]) continue;
      if (roleId === want && !m.roles.cache.has(roleId)) await m.roles.add(roleId, 'Airi licence').catch(() => {});
      if (roleId !== want && m.roles.cache.has(roleId)) await m.roles.remove(roleId, 'Airi licence').catch(() => {});
    }
  }
}

const label = (l) => `${TIERS[l.tier]?.emoji ?? '☕'} ${TIERS[l.tier]?.name ?? 'Barista'} #${pad(l.number)}`;

module.exports = { PERKS, tierOf, perksOf, TIERS, SENIOR, STRIKES_TO_SUSPEND, WHY, pad, get, state, issue, brewed, setTier, strike, revoke, syncRoles, label };
