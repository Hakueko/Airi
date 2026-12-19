// v1.3: the World Road. One road for the whole Airi world that never resets: each season is a chapter of 50 levels
// (a new season carries on from where the world got to). Every brew, order, errand and review anywhere moves it.
// Each level asks for two things (sized by how many people play) and unlocks something for everyone (a recipe,
// collectibles, a place on the world map); every 10th level is a boss (a Star Crate for everyone who helped).
// Finishing a season's chapter gives everyone who helped the Golden Cup. Each café's share is counted.
const { query } = require('../db');

const KINDS = {
  serve: { label: 'drinks served', emoji: '🫖', ev: ['brew', 'perfect'], per: 2.0 },
  perfect: { label: 'perfect brews', emoji: '⭐', ev: ['perfect'], per: 0.6 },
  order: { label: 'orders', emoji: '☕', ev: ['order'], per: 2.0 },
  errand: { label: 'errands', emoji: '🧺', ev: ['errand'], per: 0.8 },
  regular: { label: 'regulars served', emoji: '🪑', ev: ['regular'], per: 0.5 },
  review: { label: 'reviews', emoji: '📝', ev: ['review'], per: 0.5 },
  art: { label: 'latte art', emoji: '🎨', ev: ['art'], per: 0.8 },
  bake: { label: 'batches baked', emoji: '🥐', ev: ['bake'], per: 0.3 },
};
const BOSSES = ['The Great Rush', 'The Midnight Queue', 'The Festival Crowd', 'The Critics\' Convention', 'The Snowed-In Morning', 'The Grand Opening Day'];
const PAY = { level: 15, top: 50, boss: 40 };
const isBoss = (lv) => lv % 10 === 0;
const CHAPTER = 50;
const chapterOf = (lv) => Math.ceil(lv / CHAPTER);
const bossName = (lv) => BOSSES[(lv / 10 - 1) % BOSSES.length];

// What each level unlocks for everyone (in turn): a world recipe, a lucky day (twice the finds), a place on the map
const RECIPES = [
  { id: 'w_aurora', name: 'Aurora Latte', emoji: '🌌', price: 20, type: 'drink', hot: true, recipe: { glass: 'tall', base: 'blue', layer: 'berry', foam: 'milkfoam' }, ingredients: { milk: 1, berries: 1, sugar: 1 } },
  { id: 'w_harbour', name: 'Harbour Fog', emoji: '⚓', price: 20, type: 'drink', hot: true, recipe: { glass: 'mug', base: 'lavender', foam: 'milkfoam' }, ingredients: { tea: 1, milk: 1, vanilla: 1 } },
  { id: 'w_desert', name: 'Desert Rose Cold Brew', emoji: '🏜️', price: 20, type: 'drink', hot: false, recipe: { glass: 'iced', base: 'espresso', layer: 'berry' }, ingredients: { beans: 1, floral: 1, ice: 1 } },
  { id: 'w_alpine', name: 'Alpine Cocoa', emoji: '🏔️', price: 25, type: 'drink', hot: true, recipe: { glass: 'mug', base: 'chocolate', foam: 'whipped', topping: 'sprinkles' }, ingredients: { cocoa: 1, milk: 1, cream: 1 } },
  { id: 'w_monsoon', name: 'Monsoon Chai', emoji: '🌧️', price: 20, type: 'drink', hot: true, recipe: { glass: 'mug', base: 'chai', foam: 'milkfoam', topping: 'cinnamon' }, ingredients: { chai: 1, milk: 1, spice: 1 } },
  { id: 'w_lagoon', name: 'Blue Lagoon Soda', emoji: '🏝️', price: 15, type: 'drink', hot: false, recipe: { glass: 'jar', base: 'blue', topping: 'mint' }, ingredients: { fruit: 1, ice: 1, mint: 1 } },
];
const PLACES = ['the Lighthouse Pier', 'the Lantern Market', 'the Snowy Pass', 'the Old Mill', 'the Sakura Bridge', 'the Desert Oasis', 'the Floating Garden', 'the Clocktower Square', 'the Starlight Observatory', 'the Harbour Steps'];
for (const r of RECIPES) require('./cafe').CUSTOM.set(r.id, { ...r, world: true, tags: ['world', r.hot ? 'hot' : 'cold'] });
function unlockFor(lv) {
  if (isBoss(lv)) return { kind: 'crate', text: 'a 🌟 Star Crate for everyone who helped' };
  const k = lv % 3;
  if (k === 1) { const r = RECIPES[Math.floor(lv / 3) % RECIPES.length]; return { kind: 'recipe', id: r.id, text: `${r.emoji} **${r.name}** on every café's menu` }; }
  if (k === 2) return { kind: 'pins', text: '🍀 a lucky day: twice the collectible finds for 24 hours' };
  return { kind: 'place', name: PLACES[Math.floor(lv / 3) % PLACES.length], text: `🗺️ **${PLACES[Math.floor(lv / 3) % PLACES.length]}** on the world map` };
}
// What's unlocked so far (the world road level reached): recipes on every menu, places on the map
async function unlocked() {
  const lv = (await query('SELECT COALESCE(max(level), 1)::int AS lv FROM world_road')).rows[0].lv;
  const out = { recipes: [], places: [], level: lv };
  for (let l = 1; l < lv; l += 1) { const u = unlockFor(l); if (u.kind === 'recipe' && !out.recipes.includes(u.id)) out.recipes.push(u.id); if (u.kind === 'place' && !out.places.includes(u.name)) out.places.push(u.name); }
  return out;
}
let cachedUnlocks = { at: 0, v: { recipes: [], places: [] } };
async function unlocks() { if (Date.now() - cachedUnlocks.at > 60e3) cachedUnlocks = { at: Date.now(), v: await unlocked().catch(() => cachedUnlocks.v) }; return cachedUnlocks.v; }
const recipesNow = () => RECIPES.filter((r) => cachedUnlocks.v.recipes.includes(r.id)).map((r) => require('./cafe').ITEM[r.id]);

async function players() {
  const n = (await query("SELECT count(DISTINCT user_id)::int AS n FROM branch_members WHERE last_seen > now() - interval '7 days'")).rows[0].n;
  return Math.max(10, n);
}
async function makeParts(level) {
  const n = await players();
  const keys = Object.keys(KINDS);
  const a = keys[(level * 3) % keys.length]; let b = keys[(level * 7 + 2) % keys.length];
  if (b === a) b = keys[(level * 7 + 3) % keys.length];
  const grow = 1 + level * 0.04; const boss = isBoss(level) ? 3 : 1;
  const size = (k) => Math.max(5, Math.round(KINDS[k].per * n * grow * boss));
  return isBoss(level) ? [{ k: 'serve', need: size('serve'), have: 0 }, { k: a === 'serve' ? b : a, need: size(a === 'serve' ? b : a), have: 0 }]
    : [{ k: a, need: size(a), have: 0 }, { k: b, need: size(b), have: 0 }];
}

async function get() {
  const s = await require('./seasons').current();
  let r = (await query('SELECT * FROM world_road WHERE season = $1', [s.id])).rows[0];
  if (!r) { // a new season carries on from where the world got to (the road never resets)
    const prev = (await query('SELECT level FROM world_road WHERE season < $1 ORDER BY season DESC LIMIT 1', [s.id])).rows[0];
    const lv = prev ? prev.level : 1;
    r = (await query('INSERT INTO world_road (season, level, parts) VALUES ($1, $2, $3) ON CONFLICT (season) DO UPDATE SET season = world_road.season RETURNING *', [s.id, lv, JSON.stringify(await makeParts(lv))])).rows[0];
  }
  if (!r.chapter_start) { r.chapter_start = r.level; await query('UPDATE world_road SET chapter_start = $2 WHERE season = $1', [r.season, r.level]); }
  return { ...r, seasonName: s.name, chapterEnd: r.chapter_start + CHAPTER - 1 };
}

let chain = Promise.resolve();
const locked = (fn) => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; };
let client = null;
const setClient = (c) => { client = c; };

async function track(gid, uid, ev, n = 1) {
  if (!uid || String(uid).startsWith('npc:') || n <= 0) return null;
  if (!Object.values(KINDS).some((k) => k.ev.includes(ev))) return null;
  return locked(async () => {
    const r = await get();
    let moved = 0;
    for (const p of r.parts) if (KINDS[p.k].ev.includes(ev) && p.have < p.need) { const d = Math.min(n, p.need - p.have); p.have += d; moved += d; }
    if (!moved) return null;
    await query('UPDATE world_road SET parts = $2 WHERE season = $1', [r.season, JSON.stringify(r.parts)]);
    await query(`INSERT INTO world_help (season, level, user_id, guild_id, amount) VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (season, level, user_id) DO UPDATE SET amount = world_help.amount + $5, guild_id = COALESCE($4, world_help.guild_id)`, [r.season, r.level, uid, gid, moved]);
    if (r.parts.every((p) => p.have >= p.need)) await complete(r);
    else if (isBoss(r.level) && !r.warned && r.parts.reduce((a, p) => a + Math.min(1, p.have / p.need), 0) / r.parts.length >= 0.8) { // #67: boss night countdown
      r.warned = true; await query('UPDATE world_road SET warned = true WHERE season = $1', [r.season]);
      await require('./plaza').add('boss', `${bossName(r.level)} is almost beaten (80%)! Every brew anywhere counts · join in`).catch(() => {});
    }
    return r;
  });
}

async function complete(r) {
  const helpers = (await query('SELECT user_id, amount FROM world_help WHERE season = $1 AND level = $2 ORDER BY amount DESC', [r.season, r.level])).rows;
  for (const [i, h] of helpers.entries()) {
    const pay = PAY.level + (i < 3 ? PAY.top : 0) + (isBoss(r.level) ? PAY.boss : 0);
    await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ('0', $1, $2) ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $2`, [h.user_id, pay]);
    if (isBoss(r.level) && i < 50) require('./moments').add(h.user_id, 'boss', `${bossName(r.level)} beaten`, `World Road level ${r.level} · you helped`).catch(() => {});
    if (isBoss(r.level)) { await require('./collect').grantCrate(h.user_id, 'star'); await require('./achieve').award(h.user_id, 'world_boss').catch(() => {}); }
    await require('./notes').add(h.user_id, `🌍 World Road level ${r.level} is done! You helped · +${pay} credits${isBoss(r.level) ? ' and a 🌟 Star Crate' : ''}`);
  }
  const boss = isBoss(r.level) ? bossName(r.level) : null;
  const u = unlockFor(r.level);
  if (u.kind === 'pins') await query(`INSERT INTO player_stats (user_id, stat, n) VALUES ('world', 'pins_until', $1) ON CONFLICT (user_id, stat) DO UPDATE SET n = $1`, [Math.floor(Date.now() / 1000) + 86400]).catch(() => {});
  await require('./plaza').add(boss ? 'boss' : 'event', `${boss ? `the whole Airi world beat ${boss} (World Road level ${r.level})!` : `World Road level ${r.level} is done!`} ${helpers.length} people helped · unlocked: ${u.text.replace(/\*\*/g, '')}`);
  cachedUnlocks.at = 0;
  // the season's chapter is done: the Golden Cup for everyone who helped this chapter
  const start = r.chapter_start ?? 1;
  if (r.level === start + CHAPTER - 1) {
    const all = (await query('SELECT user_id, sum(amount)::int AS n FROM world_help WHERE season = $1 GROUP BY user_id HAVING sum(amount) >= 5', [r.season])).rows;
    for (const h of all) await require('./collect').give(h.user_id, 'keep_goldencup', 1, 'world').catch(() => {});
    await require('./plaza').add('boss', `the Airi world finished chapter ${chapterOf(r.level)} of the World Road! ${all.length} people get the 🏆 Golden Cup`);
  }
  // 80% of a boss level: a countdown on the Plaza (#67)
  const next = r.level + 1;
  await query('UPDATE world_road SET level = $2, parts = $3, started_at = now(), warned = false WHERE season = $1', [r.season, next, JSON.stringify(await makeParts(next))]);
  void client;
}

async function myHelp(uid) {
  const r = await get();
  const lv = (await query('SELECT amount FROM world_help WHERE season = $1 AND level = $2 AND user_id = $3', [r.season, r.level, uid])).rows[0]?.amount ?? 0;
  const all = (await query('SELECT COALESCE(sum(amount), 0)::int AS n, count(*)::int AS levels FROM world_help WHERE season = $1 AND user_id = $2', [r.season, uid])).rows[0];
  return { level: lv, season: all.n, levels: all.levels };
}
// Each café's share of this season's road (its members' help, anywhere)
async function shareOf(gid) {
  const r = await get();
  const x = (await query(`SELECT COALESCE(sum(amount) FILTER (WHERE guild_id = $2), 0)::int AS mine, COALESCE(sum(amount), 0)::int AS all FROM world_help WHERE season = $1`, [r.season, gid])).rows[0];
  return { mine: x.mine, all: x.all, pct: x.all ? Math.round((x.mine / x.all) * 1000) / 10 : 0 };
}
async function topServers(n = 5) {
  const r = await get();
  return (await query('SELECT guild_id, sum(amount)::int AS n FROM world_help WHERE season = $1 AND guild_id IS NOT NULL GROUP BY guild_id ORDER BY n DESC LIMIT $2', [r.season, n])).rows;
}

const line = (parts) => parts.map((p) => `${KINDS[p.k].emoji} ${p.have}/${p.need} ${KINDS[p.k].label}${p.have >= p.need ? ' ✓' : ''}`).join(' · ');

module.exports = { KINDS, BOSSES, PAY, CHAPTER, RECIPES, PLACES, isBoss, bossName, chapterOf, unlockFor, unlocked, unlocks, recipesNow, shareOf, get, track, myHelp, topServers, line, setClient };
