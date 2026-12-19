// v1.3 in the café Activity: hang out together.
// - #105 study tables: sit at a table with a focus timer (25 or 50 minutes); finishing pays like /study (5 credits per
//   25 minutes, the same 30 a day) and counts for study achievements and the season. Others see who's studying.
// - #114 café parties: staff start a party hour (/cafe events party); during it there's a buffet (a treat every
//   10 minutes, up to 5) for everyone in the Activity.
// - #111 draw & guess: during a party (or any time), one person draws a latte art pattern, the others guess.
//   First right guess: 6 credits, the drawer 4 (up to 10 rounds a day each). Kept in memory, per server.
const { query } = require('../db');
const { WORLD } = require('./world');

const pay = (uid, n) => query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ($1, $2, $3) ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $3`, [WORLD, uid, n]);

// ---------- study tables ----------
async function studyState(gid, uid) {
  const r = (await query(`SELECT user_id, started_at, minutes FROM study_tables WHERE guild_id = $1 AND started_at > now() - interval '3 hours'`, [gid])).rows;
  return { tables: r.map((x) => ({ me: x.user_id === uid, user: x.user_id, ends: new Date(x.started_at).getTime() + x.minutes * 60e3, minutes: x.minutes })) };
}
async function studyStart(gid, uid, minutes) {
  const m = [25, 50].includes(Number(minutes)) ? Number(minutes) : 25;
  await query(`INSERT INTO study_tables (user_id, guild_id, started_at, minutes) VALUES ($1, $2, now(), $3)
    ON CONFLICT (user_id) DO UPDATE SET guild_id = $2, started_at = now(), minutes = $3`, [uid, gid, m]);
  return { ok: true, minutes: m };
}
async function studyDone(gid, uid) {
  const r = (await query('DELETE FROM study_tables WHERE user_id = $1 RETURNING started_at, minutes', [uid])).rows[0];
  if (!r) return { error: 'You\'re not at a table.' };
  const sat = (Date.now() - new Date(r.started_at).getTime()) / 60e3;
  if (sat < r.minutes - 0.5) return { ok: true, early: true, text: `You left after ${Math.floor(sat)} minutes. No worries, come back any time 🤍` };
  const blocks = Math.max(1, Math.floor(r.minutes / 25));
  const left = Math.max(0, 30 - Number((await query("SELECT COALESCE(sum(n), 0)::int AS n FROM player_stats WHERE user_id = $1 AND stat = 'study_pay_' || CURRENT_DATE::text", [uid])).rows[0].n));
  const got = Math.min(left, 5 * blocks);
  if (got) {
    await pay(uid, got);
    await query(`INSERT INTO player_stats (user_id, stat, n) VALUES ($1, 'study_pay_' || CURRENT_DATE::text, $2) ON CONFLICT (user_id, stat) DO UPDATE SET n = player_stats.n + $2`, [uid, got]);
  }
  require('./achieve').bump(uid, 'study_min', r.minutes).catch(() => {});
  require('./seasons').add(uid, 'study', blocks).catch(() => {});
  return { ok: true, reward: got, text: `${r.minutes} minutes of focus! ${got ? `+${got} credits` : 'You\'ve earned all the study credits for today'} ☕` };
}

// ---------- parties ----------
const parties = new Map(); // gid -> { until, by, buffet: Map(uid -> [times]), game }
const PARTY_MIN = 60; const BUFFET_EVERY = 10 * 60e3; const BUFFET_MAX = 5;
const TREATS = [['🍩', 'a donut', 3], ['🧁', 'a cupcake', 3], ['🍪', 'a cookie', 2], ['🥐', 'a croissant', 3], ['🍰', 'a slice of cake', 4], ['🍓', 'a strawberry tart', 4], ['🫖', 'a pot of tea', 2]];
function party(gid) { const p = parties.get(gid); return p && p.until > Date.now() ? p : null; }
function startParty(gid, by, minutes = PARTY_MIN) {
  const p = { until: Date.now() + minutes * 60e3, by, buffet: new Map(), game: null };
  parties.set(gid, p);
  return p;
}
async function buffet(gid, uid) {
  const p = party(gid);
  if (!p) return { error: 'The buffet opens during a café party.' };
  const mine = (p.buffet.get(uid) ?? []).filter((t) => t > Date.now() - PARTY_MIN * 60e3);
  if (mine.length >= BUFFET_MAX) return { error: `That's ${BUFFET_MAX} treats! Leave some for the others 🤍` };
  const last = mine[mine.length - 1] ?? 0;
  if (Date.now() - last < BUFFET_EVERY) return { error: `Next treat in ${Math.ceil((last + BUFFET_EVERY - Date.now()) / 60e3)} min.` };
  mine.push(Date.now()); p.buffet.set(uid, mine);
  const [e, name, n] = TREATS[Math.floor(Math.random() * TREATS.length)];
  await pay(uid, n);
  require('./bond').add(uid, 1).catch(() => {});
  return { ok: true, text: `${e} You took ${name} from the buffet! +${n} credits`, left: BUFFET_MAX - mine.length };
}

// ---------- draw & guess ----------
const WORDS = ['heart', 'leaf', 'swan', 'tulip', 'bear', 'star', 'cat', 'wave', 'moon', 'cloud', 'bunny', 'sun', 'flower', 'paw', 'note', 'butterfly', 'fish', 'owl', 'ghost', 'tree', 'crown', 'snowflake', 'train', 'key'];
const ROUND_MS = 80e3; const ROUNDS_PAID = 10;
const games = new Map(); // gid -> { drawer, word, strokes: [], started, guesses: [], winner, ended }
const paidToday = new Map(); // uid:date -> n
function game(gid) { return games.get(gid) ?? null; }
function newRound(gid, drawer) {
  const g = { drawer, word: WORDS[Math.floor(Math.random() * WORDS.length)], strokes: [], started: Date.now(), guesses: [], winner: null, n: (games.get(gid)?.n ?? 0) + 1 };
  games.set(gid, g);
  return g;
}
function gameView(gid, uid) {
  const g = game(gid);
  if (!g) return null;
  const over = g.winner || Date.now() > g.started + ROUND_MS;
  return { drawer: g.drawer, me: g.drawer === uid, word: g.drawer === uid || over ? g.word : g.word.replace(/./g, '_ ').trim(), len: g.word.length,
    strokes: g.strokes, ends: g.started + ROUND_MS, winner: g.winner, over: Boolean(over), guesses: g.guesses.slice(-8), n: g.n };
}
function draw(gid, uid, strokes) {
  const g = game(gid);
  if (!g || g.drawer !== uid || g.winner) return { error: 'It\'s not your turn to draw.' };
  // strokes: [[x, y, x, y, …], …] in 0..100, capped so a page can't be flooded
  for (const s of (Array.isArray(strokes) ? strokes : []).slice(0, 50)) {
    if (g.strokes.length >= 400) break;
    if (Array.isArray(s)) g.strokes.push(s.slice(0, 200).map((v) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)))));
  }
  return { ok: true };
}
async function guess(gid, uid, name, text) {
  const g = game(gid);
  if (!g || g.winner || Date.now() > g.started + ROUND_MS) return { error: 'No round right now. Start one!' };
  if (g.drawer === uid) return { error: 'No peeking, you\'re the artist!' };
  const t = String(text ?? '').toLowerCase().trim().slice(0, 30);
  if (!t) return { error: 'Type a guess.' };
  const right = t === g.word || t === `${g.word}s`;
  g.guesses.push({ name: String(name).slice(0, 24), text: right ? '✅ got it!' : require('./wordfilter').isBad(t) ? '…' : t, right });
  if (!right) return { ok: true, right: false };
  g.winner = uid;
  const day = new Date().toISOString().slice(0, 10);
  let paid = 0;
  for (const [who, n] of [[uid, 6], [g.drawer, 4]]) {
    const k = `${who}:${day}`;
    if ((paidToday.get(k) ?? 0) >= ROUNDS_PAID) continue;
    paidToday.set(k, (paidToday.get(k) ?? 0) + 1);
    await pay(who, n);
    if (who === uid) paid = n;
  }
  require('./seasons').add(uid, 'art', 1).catch(() => {});
  return { ok: true, right: true, reward: paid };
}

module.exports = { WORDS, ROUND_MS, PARTY_MIN, TREATS, studyState, studyStart, studyDone, party, startParty, buffet, game, newRound, gameView, draw, guess };
