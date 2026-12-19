// v1.3: seasons. Eight weeks each, with a free season pass of 30 tiers: everything you do in Airi earns season
// points (up to 300 a day), each tier gives something (credits, crates, the season's collectibles). At the end,
// a recap on the Plaza, and a new season starts by itself. World events (double points weekends) stack on top.
const { query } = require('../db');

const WEEKS = 8;
const TIERS = 30;
const PER_TIER = 100;
const DAILY_CAP = 300;
const NAMES = ['First Brew', 'Blossom Steam', 'Iced Summer', 'Amber Leaves', 'Snow Lanterns', 'Sakura Mornings', 'Lemonade Days', 'Harvest Moon'];
const POINTS = { brew: 3, perfect: 4, order: 2, errand: 5, regular: 3, review: 2, talk: 1, art: 1, bake: 3, lab: 2, build: 2, pet: 1, guestbook: 2, solo: 4, material: 0.2, daily: 10, game: 1, study: 3, quest: 15 };

// What each tier gives
function reward(tier, season) {
  if (tier === TIERS) return { crate: 'season', credits: 200, ach: 'season_pass', text: '🎐 Season Crate + 200 credits + "Season complete"' };
  if (tier % 10 === 0) return { crate: 'season', text: '🎐 a Season Crate' };
  if (tier % 5 === 0) return { crate: 'star', text: '🌟 a Star Crate' };
  if (tier % 3 === 0) return { crate: 'vote', text: '💌 a little crate' };
  return { credits: 20 + Math.floor(tier / 5) * 10, text: `${20 + Math.floor(tier / 5) * 10} credits` };
}

let cur = null;
async function current() {
  if (cur && new Date(cur.ends) > new Date()) return cur;
  let s = (await query('SELECT * FROM seasons WHERE starts <= now() AND ends > now() ORDER BY id DESC LIMIT 1')).rows[0];
  if (!s) {
    const last = (await query('SELECT * FROM seasons ORDER BY id DESC LIMIT 1')).rows[0];
    const id = (last?.id ?? 0) + 1;
    const starts = last && new Date(last.ends) > new Date(Date.now() - 86400e3) ? new Date(last.ends) : new Date();
    const ends = new Date(starts.getTime() + WEEKS * 7 * 86400e3);
    s = (await query('INSERT INTO seasons (id, name, starts, ends) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO UPDATE SET name = seasons.name RETURNING *',
      [id, `Season ${id} · ${NAMES[(id - 1) % NAMES.length]}`, starts, ends])).rows[0];
  }
  cur = s;
  return s;
}

// A world event can double points for a while (owner line: airi world event …)
async function multiplier() {
  const e = (await query("SELECT value FROM bot_state WHERE key = 'world_event'")).rows[0]?.value;
  return e && e.until > Date.now() ? Number(e.mult) || 1 : 1;
}

async function add(uid, ev, n = 1) {
  const base = POINTS[ev];
  if (!base || !uid || String(uid).startsWith('npc:')) return 0;
  const s = await current();
  const pts = Math.max(1, Math.round(base * n * (await multiplier())));
  const r = (await query(`INSERT INTO season_pass (user_id, season, points, day_points) VALUES ($1, $2, LEAST($3::int, $4::int), LEAST($3::int, $4::int))
    ON CONFLICT (user_id, season) DO UPDATE SET
      points = season_pass.points + LEAST($3::int, GREATEST(0, $4::int - CASE WHEN season_pass.day = CURRENT_DATE THEN season_pass.day_points ELSE 0 END)),
      day_points = CASE WHEN season_pass.day = CURRENT_DATE THEN LEAST($4::int, season_pass.day_points + $3::int) ELSE LEAST($3::int, $4::int) END,
      day = CURRENT_DATE
    RETURNING points, claimed`, [uid, s.id, pts, DAILY_CAP])).rows[0];
  if (r && Math.min(TIERS, Math.floor(r.points / PER_TIER)) > r.claimed) require('./reminders').seasonTier(uid).catch(() => {});
  return r?.points ?? 0;
}

async function mine(uid) {
  const s = await current();
  const p = (await query('SELECT * FROM season_pass WHERE user_id = $1 AND season = $2', [uid, s.id])).rows[0] ?? { points: 0, claimed: 0, day_points: 0 };
  const tier = Math.min(TIERS, Math.floor(p.points / PER_TIER));
  return { season: s, points: p.points, tier, claimed: p.claimed, into: p.points % PER_TIER,
    today: p.day && new Date(p.day).toISOString().slice(0, 10) === new Date().toISOString().slice(0, 10) ? p.day_points : 0 };
}

// Claim every tier reached but not claimed yet
async function claim(uid) {
  const m = await mine(uid);
  const got = [];
  for (let t = m.claimed + 1; t <= m.tier; t += 1) {
    const r = reward(t, m.season.id);
    const ok = await query('UPDATE season_pass SET claimed = $3 WHERE user_id = $1 AND season = $2 AND claimed = $3 - 1 RETURNING 1', [uid, m.season.id, t]);
    if (!ok.rowCount) break;
    if (r.credits) await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ('0', $1, $2) ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $2`, [uid, r.credits]);
    if (r.crate) await require('./collect').grantCrate(uid, r.crate);
    if (r.ach) await require('./achieve').award(uid, r.ach).catch(() => {});
    got.push({ tier: t, ...r });
  }
  return got;
}

async function top(n = 10) {
  const s = await current();
  return (await query('SELECT user_id, points FROM season_pass WHERE season = $1 ORDER BY points DESC LIMIT $2', [s.id, n])).rows;
}

// The season ended: a recap on the Plaza (the next one starts by itself on the next call to current())
async function close(client) {
  const s = (await query('UPDATE seasons SET closed = true WHERE ends <= now() AND NOT closed RETURNING *')).rows[0];
  if (!s) return null;
  const st = (await query('SELECT count(*)::int AS players, COALESCE(sum(points), 0)::bigint AS pts, count(*) FILTER (WHERE points >= $2)::int AS done FROM season_pass WHERE season = $1', [s.id, TIERS * PER_TIER])).rows[0];
  const best = (await query('SELECT user_id FROM season_pass WHERE season = $1 ORDER BY points DESC LIMIT 1', [s.id])).rows[0];
  const u = best ? await client.users.fetch(best.user_id).catch(() => null) : null;
  await require('./plaza').add('season', `${s.name} is over! ${st.players} players, ${st.done} finished the pass${u ? `, ${u.globalName ?? u.username} earned the most points` : ''}. A new season begins ☕`);
  cur = null;
  await current();
  return s;
}

module.exports = { WEEKS, TIERS, PER_TIER, DAILY_CAP, POINTS, reward, current, add, mine, claim, top, close, multiplier };
