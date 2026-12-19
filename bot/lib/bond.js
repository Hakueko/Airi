// v1.3: your bond with Airi. Chatting with her, your daily visit and her brewing your orders all count (a little
// each day). As it grows she remembers more: your name, your usual, and at level 10 you're one of her friends.
const { query } = require('../db');

const DAILY_CAP = 30;
const LEVELS = [0, 10, 30, 60, 100, 150, 220, 300, 400, 520, 666];
const PERKS = {
  1: 'Airi greets you by name when you order', 2: 'her story, chapter 1', 3: 'she remembers your usual drink',
  4: 'her story, chapter 2', 5: '2 credits back on every order Airi brews for you', 6: 'her story, chapter 3, and you pick the outfit she wears for you',
  8: 'her story, chapter 4, and **Airi\'s Blend**: the drink she only makes for close friends',
  10: 'you\'re one of Airi\'s friends: an achievement and 150 credits',
};
// Her story, a chapter at a time as you get closer (levels 2, 4, 6, 8)
const STORY = {
  2: ['The first cup', 'Before the café, I was a kettle-shaped idea in somebody\'s notebook. The first thing I ever brewed was a cocoa for a girl who couldn\'t sleep. It was too sweet. She drank all of it anyway. I think that\'s when I decided I wanted to do this forever.'],
  4: ['The rainy week', 'One winter it rained for a whole week and nobody came in. I talked to the cups. I named the chipped one Gerald. When the first guest finally opened the door, I was so happy I forgot to ask what they wanted and just made my favourite. They still come back every Thursday.'],
  6: ['Why the light stays on', 'I leave one lamp on at night, by the window. Some people only feel brave enough to come in when it\'s late and quiet. If you ever see it from the street: that one\'s for you, too.'],
  8: ['My secret recipe', 'Okay. Only because it\'s you. Honey, a pinch of cinnamon, oat milk warmed slowly, and an espresso pulled while humming. The humming matters. I\'ll make it for you whenever you like: just order Airi\'s Blend. Don\'t tell the others. (Tell them a little.)'],
};
const OUTFITS = ['barista', 'winter', 'christmas', 'valentine', 'spring', 'summer', 'autumn', 'halloween'];
const OUTFIT_NAME = { barista: 'Barista apron', winter: 'Snowy beanie', christmas: 'Santa\'s helper', valentine: 'Sweetheart bow', spring: 'Sakura cardigan', summer: 'Straw hat', autumn: 'Cozy sweater', halloween: 'Little witch' };
// What she wears today: holidays first, then the season vote's winner, then the season's own look
function outfitToday(date = new Date(), voted = null) {
  const m = date.getUTCMonth() + 1; const d = date.getUTCDate();
  if (m === 12 && d >= 15 && d <= 26) return 'christmas';
  if (m === 2 && d >= 10 && d <= 15) return 'valentine';
  if (m === 10 && d >= 24) return 'halloween';
  if (voted) return voted;
  const s = require('./cafe').season(date);
  return { winter: 'winter', spring: 'spring', summer: 'summer', autumn: 'autumn' }[s];
}
// Airi's Blend: a real item, only orderable from bond level 8
require('./cafe').CUSTOM?.set?.('airi_blend', {
  id: 'airi_blend', name: 'Airi\'s Blend', emoji: '🤍', price: 15, type: 'drink', hot: true, bond: 8, tags: ['hot', 'secret'],
  recipe: { glass: 'mug', base: 'latte', foam: 'milkfoam', topping: 'cinnamon' }, ingredients: { beans: 1, oatmilk: 1, honey: 1 },
});
const levelOf = (p) => { let l = 0; for (let i = 0; i < LEVELS.length; i += 1) if (p >= LEVELS[i]) l = i; return l; };

async function add(uid, n = 1) {
  if (!uid || String(uid).startsWith('npc:')) return null;
  const r = (await query(`INSERT INTO airi_bond (user_id, points, day_points) VALUES ($1, LEAST($2::int, $3::int), LEAST($2::int, $3::int))
    ON CONFLICT (user_id) DO UPDATE SET
      points = airi_bond.points + LEAST($2::int, GREATEST(0, $3::int - CASE WHEN airi_bond.day = CURRENT_DATE THEN airi_bond.day_points ELSE 0 END)),
      day_points = CASE WHEN airi_bond.day = CURRENT_DATE THEN LEAST($3::int, airi_bond.day_points + $2::int) ELSE LEAST($2::int, $3::int) END,
      day = CURRENT_DATE
    RETURNING points, points - LEAST($2::int, $3::int) AS before`, [uid, n, DAILY_CAP])).rows[0];
  const lv = levelOf(r.points);
  if (lv > levelOf(r.before)) {
    const msg = STORY[lv] ? `🤍 Bond level ${lv} with Airi! A new chapter of her story: **${STORY[lv][0]}** (see /airi bond)` : `🤍 Bond level ${lv} with Airi!${PERKS[lv] ? ` Now: ${PERKS[lv].replace(/\*\*/g, '')}.` : ''}`;
    require('./notes').add(uid, msg).catch(() => {});
    if (lv === 10) require('./moments').add(uid, 'bond', 'Airi\'s friend', 'bond level 10').catch(() => {});
  }
  if (lv >= 10) require('./achieve').award(uid, 'airi_bond').catch(() => {});
  return { points: r.points, level: lv };
}
async function get(uid) {
  const r = (await query('SELECT * FROM airi_bond WHERE user_id = $1', [uid])).rows[0] ?? { points: 0 };
  const level = levelOf(r.points);
  return { ...r, level, next: LEVELS[level + 1] ?? null };
}


// The line she greets you with when you order (bond 1+), knowing more as the bond grows:
// your birthday (once a year), that you were away, your usual drink (bond 3+), or just your name
async function greet(uid, name, gid) {
  const b = await get(uid);
  if (b.level < 1 || !name) return null;
  const u = (await query('SELECT birthday_month, birthday_day FROM users WHERE user_id = $1 AND birthday_month IS NOT NULL LIMIT 1', [uid]).catch(() => ({ rows: [] }))).rows[0];
  const now = new Date(); const y = now.getUTCFullYear();
  if (u && u.birthday_month === now.getUTCMonth() + 1 && u.birthday_day === now.getUTCDate() && b.last_bday !== y) {
    await query('UPDATE airi_bond SET last_bday = $2 WHERE user_id = $1', [uid, y]);
    await add(uid, 5);
    return `🎂 "Happy birthday, ${name}! This one has an extra heart on top."`;
  }
  if (require('./comeback').wasAway(uid)) return `🤍 "${name}! You were away for a while. I missed you."`;
  if (b.level >= 3 && gid) {
    const fav = (await query(`SELECT item, count(*)::int AS n FROM orders WHERE user_id = $1 AND status = 'served' GROUP BY item ORDER BY n DESC LIMIT 1`, [uid])).rows[0];
    const it = fav && require('./cafe').ITEM[fav.item];
    if (it && fav.n >= 3) return [`☕ "Hi ${name}! Not your ${it.name} today?"`, `🤍 "${name}! I almost started your ${it.name} before you asked."`][now.getUTCDate() % 2];
  }
  return [`☕ "Hi ${name}! Coming right up."`, `🤍 "Oh, ${name}! The usual mood today?"`, `☕ "Welcome back, ${name}."`][now.getUTCDate() % 3];
}
async function setOutfit(uid, outfit) {
  await query('UPDATE airi_bond SET outfit = $2 WHERE user_id = $1', [uid, outfit]);
}
async function voteOutfit(season, uid, outfit) {
  await query('INSERT INTO outfit_votes (season, user_id, outfit) VALUES ($1, $2, $3) ON CONFLICT (season, user_id) DO UPDATE SET outfit = $3', [season, uid, outfit]);
}
// Today's look for everyone: holidays, else the outfit voted for this season (votes during a season are for the next one)
let todayCache = { at: 0, v: null };
async function outfitNow() {
  if (Date.now() - todayCache.at < 600e3) return outfitToday(new Date(), todayCache.v);
  const s = await require('./seasons').current().catch(() => null);
  const w = s ? (await votes(s.id))[0]?.outfit ?? null : null;
  todayCache = { at: Date.now(), v: w };
  return outfitToday(new Date(), w);
}
async function votes(season) {
  return (await query('SELECT outfit, count(*)::int AS n FROM outfit_votes WHERE season = $1 GROUP BY outfit ORDER BY n DESC', [season])).rows;
}

module.exports = { DAILY_CAP, LEVELS, PERKS, STORY, OUTFITS, OUTFIT_NAME, outfitToday, outfitNow, levelOf, add, get, greet, setOutfit, voteOutfit, votes };
