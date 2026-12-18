// The café passport: a stamp for every server café someone orders at. It follows them across servers.
const { query } = require('../db');
const { WORLD } = require('./world'); // v1.3: players, pets, badges… are global
const { boardCard, seasonal, clean } = require('./boardcard');

// Rewards when the passport fills up (paid in the café where it happens)
const MILESTONES = {
  3: { credits: 30, badge: 'hopper' },
  5: { credits: 60 },
  10: { credits: 150, badge: 'globetrotter' },
  20: { credits: 300 },
};

// Called for every order. Returns { fresh, count, reward } (fresh = first order in this café).
async function stamp(guildId, userId, cafeName) {
  const r = await query(
    `INSERT INTO passport (user_id, guild_id, cafe_name) VALUES ($1, $2, $3)
     ON CONFLICT (user_id, guild_id) DO UPDATE SET orders = passport.orders + 1, cafe_name = EXCLUDED.cafe_name
     RETURNING (xmax = 0) AS fresh`, [userId, guildId, cafeName.slice(0, 60)]);
  const fresh = r.rows[0]?.fresh;
  if (!fresh) return { fresh: false };
  const count = (await query('SELECT count(*)::int AS n FROM passport WHERE user_id = $1', [userId])).rows[0].n;
  const reward = MILESTONES[count] ?? null;
  if (reward) {
    await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ($1, $2, $3)
                 ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $3`, [WORLD, userId, reward.credits]);
  }
  return { fresh: true, count, reward };
}

const stampsOf = async (userId) => (await query('SELECT * FROM passport WHERE user_id = $1 ORDER BY stamped_at', [userId])).rows;
const nextMilestone = (n) => Number(Object.keys(MILESTONES).find((k) => Number(k) > n)) || null;

const INK = ['rgb(214, 96, 100)', 'rgb(110, 150, 220)', 'rgb(120, 180, 120)', 'rgb(230, 160, 80)', 'rgb(180, 130, 210)', 'rgb(90, 180, 190)'];

// The /passport card: up to 8 stamps on the chalkboard
function passportCard(o) {
  return boardCard(seasonal('cards', 'passport.png'), (b) => {
    const { LEFT: L, C } = b;
    b.text(L, 31, `${clean(o.name)}'s passport`, 9, C.warm, 150);
    b.text(L, 46, `${o.stamps.length} café${o.stamps.length === 1 ? '' : 's'} visited`, 13, C.chalk, 150);
    const shown = o.stamps.slice(-8);
    shown.forEach((s, i) => {
      const x = L + 18 + (i % 4) * 40; const y = 64 + Math.floor(i / 4) * 27;
      const ink = INK[i % INK.length];
      if (i === 7 && o.stamps.length > 8) {
        b.circle(x, y, 10, null, C.dim); b.center(x, y + 3, `+${o.stamps.length - 7}`, 8, C.dim, 18);
        return;
      }
      b.circle(x, y, 10, null, ink); b.circle(x, y, 7, null, ink);
      b.center(x, y + 3, clean(s.cafe_name, 18).charAt(0).toUpperCase() || '☕', 9, ink, 12);
      b.center(x, y + 17, clean(s.cafe_name, 10), 6, C.chalk, 38);
    });
    if (!o.stamps.length) b.text(L, 70, 'Order at any café to get your first stamp!', 8, C.dim, 150);
  }, 'passport.png');
}

module.exports = { MILESTONES, stamp, stampsOf, nextMilestone, passportCard };
