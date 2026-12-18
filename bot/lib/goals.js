// Daily cozy goals (v1.1): three small goals a day per person per café. Never punishing: missing a day costs nothing.
const { query } = require('../db');
const { WORLD } = require('./world'); // v1.3: players, pets, badges… are global

const GOALS = {
  order: { text: 'Order something at the café', need: 1, emoji: '☕' },
  brew: { text: 'Brew orders as a barista', need: 2, emoji: '🫖' },
  perfect: { text: 'Make a perfect brew', need: 1, emoji: '⭐' },
  regular: { text: 'Serve a regular', need: 1, emoji: '🧓' },
  talk: { text: 'Chat with a regular', need: 1, emoji: '💬' },
  pet: { text: 'Feed or play with your pet', need: 1, emoji: '🐾' },
  bake: { text: 'Bake a batch of sweets', need: 1, emoji: '🔥' },
  lab: { text: 'Try an experiment in the lab', need: 1, emoji: '🧪' },
  game: { text: 'Play a café game', need: 2, emoji: '🎲' },
  treat: { text: 'Treat a friend to something', need: 1, emoji: '🎀' },
  guestbook: { text: 'Sign the guest book', need: 1, emoji: '📖' },
  solo: { text: 'Finish a solo shift', need: 1, emoji: '🧑‍🍳' },
};
const REWARD = { credits: 30, xp: 25, bonus: 20 }; // per goal; bonus when all three are done
const day = () => new Date().toISOString().slice(0, 10);

function hash(str) { let h = 7; for (const c of str) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
function pickFor(gid, uid) {
  const keys = Object.keys(GOALS);
  const out = []; let h = hash(`${gid}:${uid}:${day()}`);
  while (out.length < 3) { const k = keys[h % keys.length]; if (!out.includes(k)) out.push(k); h = (h * 1103515245 + 12345) >>> 0; }
  return out.map((k) => ({ key: k, need: GOALS[k].need, have: 0 }));
}

async function get(gid, uid) {
  const r = (await query('SELECT goals, claimed FROM daily_goals WHERE guild_id = $1 AND user_id = $2 AND day = $3', [WORLD, uid, day()])).rows[0];
  if (r) return r;
  const goals = pickFor(gid, uid);
  await query('INSERT INTO daily_goals (guild_id, user_id, day, goals) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING', [WORLD, uid, day(), JSON.stringify(goals)]);
  return { goals, claimed: false };
}

// Something happened: count it if it's one of today's goals. Pays as soon as a goal is done.
async function bump(gid, uid, key, n = 1) {
  require('./road').track(gid, uid, key, n).catch((e) => console.warn('[road] track', e.message)); // v1.2: everything counts on the Café Road
  if (!gid || !uid || String(uid).startsWith('npc:') || !GOALS[key]) return null;
  const g = await get(gid, uid);
  const goal = g.goals.find((x) => x.key === key);
  if (!goal || goal.have >= goal.need) return null;
  goal.have = Math.min(goal.need, goal.have + n);
  await query('UPDATE daily_goals SET goals = $4 WHERE guild_id = $1 AND user_id = $2 AND day = $3', [WORLD, uid, day(), JSON.stringify(g.goals)]);
  if (goal.have < goal.need) return null;
  const all = g.goals.every((x) => x.have >= x.need);
  const credits = REWARD.credits + (all ? REWARD.bonus : 0);
  await query(`INSERT INTO wallets (guild_id, user_id, credits, xp) VALUES ($1, $2, $3, $4)
    ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $3, xp = wallets.xp + $4`, [WORLD, uid, credits, REWARD.xp]);
  if (all) require('./badges').award(gid, uid, 'goals').catch(() => {});
  return { done: key, all, credits };
}

module.exports = { GOALS, REWARD, get, bump, pickFor };
