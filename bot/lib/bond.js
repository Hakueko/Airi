// v1.3: your bond with Airi. Chatting with her, your daily visit and her brewing your orders all count (a little
// each day). As it grows she remembers more: your name, your usual, and at level 10 you're one of her friends.
const { query } = require('../db');

const DAILY_CAP = 30;
const LEVELS = [0, 10, 30, 60, 100, 150, 220, 300, 400, 520, 666];
const PERKS = {
  1: 'Airi greets you by name when you order', 5: '2 credits back on every order Airi brews for you',
  10: 'you\'re one of Airi\'s friends: an achievement and 150 credits',
};
const levelOf = (p) => { let l = 0; for (let i = 0; i < LEVELS.length; i += 1) if (p >= LEVELS[i]) l = i; return l; };

async function add(uid, n = 1) {
  if (!uid || String(uid).startsWith('npc:')) return null;
  const r = (await query(`INSERT INTO airi_bond (user_id, points, day_points) VALUES ($1, LEAST($2::int, $3::int), LEAST($2::int, $3::int))
    ON CONFLICT (user_id) DO UPDATE SET
      points = airi_bond.points + LEAST($2::int, GREATEST(0, $3::int - CASE WHEN airi_bond.day = CURRENT_DATE THEN airi_bond.day_points ELSE 0 END)),
      day_points = CASE WHEN airi_bond.day = CURRENT_DATE THEN LEAST($3::int, airi_bond.day_points + $2::int) ELSE LEAST($2::int, $3::int) END,
      day = CURRENT_DATE
    RETURNING points`, [uid, n, DAILY_CAP])).rows[0];
  const lv = levelOf(r.points);
  if (lv >= 10) require('./achieve').award(uid, 'airi_bond').catch(() => {});
  return { points: r.points, level: lv };
}
async function get(uid) {
  const r = (await query('SELECT * FROM airi_bond WHERE user_id = $1', [uid])).rows[0] ?? { points: 0 };
  const level = levelOf(r.points);
  return { ...r, level, next: LEVELS[level + 1] ?? null };
}

module.exports = { DAILY_CAP, LEVELS, PERKS, levelOf, add, get };
