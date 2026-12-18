// The town around the café (v1.2). Plots open on the Café Road (levels 5, 9, 14, 20); the town votes what goes
// on each; everyone brings materials (planks, bricks, stone, fabric, glass from /errand and normal play) and helps
// build once a day. Buildings have 5 levels, and every level really changes the café (see EFFECTS below).
const { query } = require('../db');
const { WORLD } = require('./world'); // v1.3: players, pets, badges… are global

const MATERIALS = {
  planks: { name: 'Planks', emoji: '🪵' },
  bricks: { name: 'Bricks', emoji: '🧱' },
  stone: { name: 'Stone', emoji: '🪨' },
  fabric: { name: 'Fabric', emoji: '🧵' },
  glass: { name: 'Glass', emoji: '🪟' },
};
const MAT_KEYS = Object.keys(MATERIALS);
const matLine = (m) => Object.entries(m).filter(([, n]) => n > 0).map(([k, n]) => `${MATERIALS[k]?.emoji ?? '•'} ${n}`).join(' · ');

// Costs are for a small café; bigger cafés need more (road.scaleFor)
const BUILDINGS = {
  garden: {
    name: 'Garden', emoji: '🌱', about: 'a greenhouse that grows ingredients for the pantry',
    levels: [
      { cost: { planks: 20, glass: 10 }, helps: 3, does: 'fresh berries and mint in the pantry every morning' },
      { cost: { planks: 25, glass: 15, stone: 10 }, helps: 4, does: 'grows lavender too · Lavender Latte and Garden Mint Tea on the menu' },
      { cost: { planks: 30, glass: 20, stone: 15 }, helps: 5, does: 'a double harvest that keeps 2 days longer' },
      { cost: { planks: 35, glass: 25, fabric: 15 }, helps: 6, does: 'mango and apples all year round' },
      { cost: { planks: 40, glass: 30, stone: 25, fabric: 20 }, helps: 8, does: 'lemons and blueberries too · the Berry Garden Cooler on the menu' },
    ],
  },
  bakery: {
    name: 'Bakery', emoji: '🥐', about: 'a real oven next to the café',
    levels: [
      { cost: { bricks: 25, planks: 10 }, helps: 3, does: 'sweets are baked in batches of 8 instead of 6' },
      { cost: { bricks: 30, stone: 15 }, helps: 4, does: 'baking uses 20% fewer ingredients' },
      { cost: { bricks: 35, stone: 20, glass: 10 }, helps: 5, does: 'sweets stay fresh a day longer' },
      { cost: { bricks: 40, planks: 25, fabric: 10 }, helps: 6, does: 'a free batch of the favourite sweet every morning' },
      { cost: { bricks: 50, stone: 30, glass: 20, fabric: 15 }, helps: 8, does: 'the big oven: batches of 10 and two free morning bakes' },
    ],
  },
  terrace: {
    name: 'Terrace', emoji: '☂️', about: 'tables outside with umbrellas',
    levels: [
      { cost: { planks: 25, fabric: 15 }, helps: 3, does: '2 extra seats: two regulars can be in at once' },
      { cost: { planks: 30, fabric: 20, stone: 10 }, helps: 4, does: 'regulars drop by more often and tip 10% more' },
      { cost: { planks: 35, fabric: 25, glass: 10 }, helps: 5, does: 'a new regular moves into town: Pip the postman' },
      { cost: { planks: 40, fabric: 30, stone: 20 }, helps: 6, does: 'group visits: sometimes a regular brings a friend' },
      { cost: { planks: 50, fabric: 35, glass: 20, stone: 25 }, helps: 8, does: 'evenings on the terrace: regulars come by at any hour' },
    ],
  },
  roastery: {
    name: 'Roastery', emoji: '🫘', about: 'the café roasts its own beans',
    levels: [
      { cost: { bricks: 20, stone: 20 }, helps: 3, does: 'coffee beans from the supplier cost 25% less' },
      { cost: { bricks: 25, stone: 25, planks: 15 }, helps: 4, does: 'name your own house blend' },
      { cost: { bricks: 30, stone: 30, glass: 15 }, helps: 5, does: 'three roasts: the House Roast and Dark Roast Mocha on the menu' },
      { cost: { bricks: 35, stone: 35, fabric: 15 }, helps: 6, does: 'sell beans from the pantry to the merchant for the till' },
      { cost: { bricks: 45, stone: 45, glass: 20, fabric: 20 }, helps: 8, does: '20 fresh beans in the pantry every morning' },
    ],
  },
};
const BUILD_KEYS = Object.keys(BUILDINGS);

// New menu items that buildings and the road unlock (drawn like house drinks, from parts)
const RECIPES = {
  lavenderlatte: { name: 'Lavender Latte', emoji: '💜', price: 15, recipe: { glass: 'mug', base: 'lavender', foam: 'milkfoam' }, from: 'garden:2' },
  gardenmint: { name: 'Garden Mint Tea', emoji: '🌿', price: 10, recipe: { glass: 'teacup', base: 'matcha', topping: 'mint' }, from: 'garden:2' },
  berrycooler: { name: 'Berry Garden Cooler', emoji: '🫐', price: 15, recipe: { glass: 'iced', base: 'berry', foam: 'coldfoam', topping: 'berries' }, from: 'garden:5' },
  houseroast: { name: 'House Roast', emoji: '🫘', price: 10, recipe: { glass: 'cappuccino', base: 'espresso', foam: 'milkfoam' }, from: 'roastery:3' },
  darkmocha: { name: 'Dark Roast Mocha', emoji: '🍫', price: 20, recipe: { glass: 'tall', base: 'chocolate', layer: 'espresso', foam: 'whipped', topping: 'cocoa' }, from: 'roastery:3' },
  // from the road
  honeycomb: { name: 'Honeycomb Latte', emoji: '🍯', price: 15, recipe: { glass: 'mug', base: 'latte', foam: 'caramelcream', topping: 'carameldrizzle' } },
  riverfog: { name: 'River Fog Tea', emoji: '🌫️', price: 15, recipe: { glass: 'teacup', base: 'blue', foam: 'milkfoam' } },
  sakuracloud: { name: 'Sakura Cloud Latte', emoji: '🌸', price: 20, recipe: { glass: 'tall', base: 'strawberry', foam: 'coldfoam', topping: 'sprinkles' } },
  seasalt: { name: 'Sea Salt Caramel', emoji: '🧂', price: 20, recipe: { glass: 'iced', base: 'caramel', layer: 'espresso', foam: 'coldfoam' } },
  maplepecan: { name: 'Maple Pecan Latte', emoji: '🍁', price: 20, recipe: { glass: 'mug', base: 'latte', foam: 'whipped', topping: 'cinnamon' } },
  lodgecocoa: { name: 'Lodge Cocoa', emoji: '🏔️', price: 15, recipe: { glass: 'mug', base: 'chocolate', foam: 'whipped', topping: 'marshmallows' } },
  stardust: { name: 'Stardust Mocha', emoji: '🌌', price: 20, recipe: { glass: 'tall', base: 'chocolate', layer: 'espresso', foam: 'milkfoam', topping: 'sprinkles' } },
  stationbrew: { name: 'Platform Nine Brew', emoji: '🚉', price: 15, recipe: { glass: 'jar', base: 'espresso', layer: 'milk' } },
  royalearl: { name: 'Royal Earl Grey', emoji: '🏰', price: 20, recipe: { glass: 'teacup', base: 'lavender', foam: 'milkfoam', topping: 'anise' } },
};
const { CUSTOM } = require('./cafe');
for (const [k, r] of Object.entries(RECIPES)) {
  const hot = !['iced', 'jar'].includes(r.recipe.glass);
  CUSTOM.set(`t_${k}`, { id: `t_${k}`, name: r.name, emoji: r.emoji, price: r.price, type: 'drink', recipe: r.recipe, town: k, hot, tags: ['town', hot ? 'hot' : 'cold'] });
}

// ---------- the cache: levels per café (effects need them without waiting) ----------
const levels = new Map(); // gid -> { garden: 2, … }
async function loadAll() {
  const r = await query('SELECT guild_id, building, level FROM town').catch(() => ({ rows: [] }));
  for (const x of r.rows) {
    if (!levels.has(x.guild_id)) levels.set(x.guild_id, {});
    levels.get(x.guild_id)[x.building] = x.level;
  }
  const road = require('./road');
  await road.loadUnlocks();
  for (const gid of new Set([...levels.keys(), ...road.unlockCache.keys()])) renderRecipes(gid);
}
// The release gate: before v1.2 is out, only the test servers feel the town's effects
const on = (gid) => require('./release').isOnSync(gid);
const lv = (gid, b) => (on(gid) ? levels.get(gid)?.[b] ?? 0 : 0);

// Menu items this café has from its buildings and the road
function itemsFor(gid) {
  if (!on(gid)) return [];
  const road = require('./road');
  return Object.entries(RECIPES).filter(([k, r]) => {
    if (r.from) { const [b, n] = r.from.split(':'); return lv(gid, b) >= Number(n); }
    return road.unlocked(gid, `recipe:${k}`);
  }).map(([k]) => CUSTOM.get(`t_${k}`));
}
function renderRecipes(gid) {
  for (const it of itemsFor(gid)) require('./housedrinks').renderItem(it).catch(() => {});
}

// ---------- effects (used by pantry, npcs and order) ----------
const EFFECTS = {
  batch: (gid) => (lv(gid, 'bakery') >= 5 ? 10 : lv(gid, 'bakery') >= 1 ? 8 : null),
  bakeUse: (gid) => (lv(gid, 'bakery') >= 2 ? 0.8 : 1),
  bakeDays: (gid) => (lv(gid, 'bakery') >= 3 ? 1 : 0),
  beansPrice: (gid) => (lv(gid, 'roastery') >= 1 ? 0.75 : 1),
  regularsAtOnce: (gid) => (lv(gid, 'terrace') >= 1 ? 2 : 1),
  visitGap: (gid) => (lv(gid, 'terrace') >= 2 ? 0.8 : 1),
  tipX: (gid) => (lv(gid, 'terrace') >= 2 ? 1.1 : 1),
  groupVisit: (gid) => lv(gid, 'terrace') >= 4,
  anyHour: (gid) => lv(gid, 'terrace') >= 5,
  extraVisits: (gid) => (lv(gid, 'terrace') >= 5 ? 4 : lv(gid, 'terrace') >= 2 ? 2 : 0),
  npcOk: (gid, npc) => {
    const g = require('./npcs').NPC[npc]?.gate;
    if (!g) return true;
    if (g === 'terrace:3') return lv(gid, 'terrace') >= 3;
    return on(gid) && require('./road').unlocked(gid, g);
  },
};

// Every morning (from pantry.morningFor): the garden, the bakery and the roastery fill the pantry
const DAY = 86400e3;
async function morning(gid) {
  if (!on(gid)) return [];
  const P = require('./pantry');
  const out = [];
  const give = async (ing, qty, extraDays = 0) => {
    await query('INSERT INTO pantry (guild_id, ing, qty, expires_at, source) VALUES ($1, $2, $3, $4, \'town\')', [gid, ing, qty, new Date(Date.now() + (P.ING[ing].days + extraDays) * DAY)]);
    return `${P.ING[ing].emoji} ${qty}`;
  };
  const g = lv(gid, 'garden');
  if (g) {
    const x = g >= 3 ? 2 : 1; const d = g >= 3 ? 2 : 0;
    const got = [await give('berries', 3 * x, d), await give('mint', 3 * x, d)];
    if (g >= 2) got.push(await give('floral', 3 * x, d));
    if (g >= 4) got.push(await give('fruit', 3 * x, d), await give('apples', 3 * x, d));
    if (g >= 5) got.push(await give('lemons', 3 * x, d), await give('blueberries', 3 * x, d));
    out.push(`🌱 The garden's harvest: ${got.join(' · ')}`);
  }
  const r = lv(gid, 'roastery');
  if (r >= 5) out.push(`🫘 Fresh from the roastery: ${await give('beans', 20)}`);
  const b = lv(gid, 'bakery');
  if (b >= 4) {
    const fav = (await query(`SELECT item, count(*)::int AS n FROM orders WHERE guild_id = $1 AND created_at > now() - interval '14 days' GROUP BY item ORDER BY n DESC`, [gid])).rows
      .map((x) => require('./cafe').ITEM[x.item]).find((it) => it && P.isSweet(it)) ?? require('./cafe').ITEM.CinnamonRolls;
    const rec = P.recipeOf(fav);
    const batches = b >= 5 ? 2 : 1;
    for (let i = 0; i < batches; i += 1) {
      await query('INSERT INTO counter (guild_id, item, qty, expires_at, baked_by) VALUES ($1, $2, $3, $4, \'bakery\')',
        [gid, fav.id, EFFECTS.batch(gid) ?? P.BATCH, new Date(Date.now() + (rec.days + EFFECTS.bakeDays(gid)) * DAY)]);
    }
    out.push(`🥐 The bakery's morning bake: ${fav.emoji} ${fav.name} ×${(EFFECTS.batch(gid) ?? P.BATCH) * batches} on the counter`);
  }
  return out;
}

// ---------- materials ----------
// A player's materials are theirs everywhere (WORLD); the town's storage belongs to that one town (its guild)
const scopeOf = (gid, uid) => (uid === 'town' ? gid : WORLD);
async function mats(gid, uid) {
  const r = await query('SELECT item, qty FROM materials WHERE guild_id = $1 AND user_id = $2 AND qty > 0', [scopeOf(gid, uid), uid]);
  return Object.fromEntries(r.rows.map((x) => [x.item, x.qty]));
}
// item: a material key, an ingredient ("ing:berries"), or null for a random material
async function giveMaterial(gid, uid, item, n = 1) {
  const k = item ?? MAT_KEYS[Math.floor(Math.random() * MAT_KEYS.length)];
  await query(`INSERT INTO materials (guild_id, user_id, item, qty) VALUES ($1, $2, $3, $4)
    ON CONFLICT (guild_id, user_id, item) DO UPDATE SET qty = materials.qty + $4`, [scopeOf(gid, uid), uid, k, n]);
  return k;
}
async function takeMaterial(gid, uid, item, n) {
  const r = await query('UPDATE materials SET qty = qty - $4 WHERE guild_id = $1 AND user_id = $2 AND item = $3 AND qty >= $4 RETURNING qty', [scopeOf(gid, uid), uid, item, n]);
  return r.rowCount > 0;
}

// ---------- plots, votes, buildings ----------
async function plots(gid) {
  return (await query('SELECT * FROM town_plots WHERE guild_id = $1 ORDER BY plot', [gid])).rows;
}
async function buildings(gid) {
  return (await query('SELECT * FROM town WHERE guild_id = $1', [gid])).rows;
}
const built = async (gid) => new Set((await plots(gid)).map((p) => p.building).filter(Boolean));

// A plot opened on the road: a 24h town vote starts (with one building left, it's chosen right away)
async function openPlot(client, gid, plot, { quiet = false } = {}) {
  const taken = await built(gid);
  const left = BUILD_KEYS.filter((k) => !taken.has(k));
  if (!left.length) return null;
  const r = await query('INSERT INTO town_plots (guild_id, plot, closes_at) VALUES ($1, $2, now() + interval \'24 hours\') ON CONFLICT DO NOTHING RETURNING *', [gid, plot]);
  if (!r.rowCount) return null;
  if (left.length === 1) return choose(client, gid, plot, left[0], { quiet });
  await require('./scheduler').schedule('town.vote', new Date(Date.now() + 24 * 3600e3), { gid, plot });
  return r.rows[0];
}
async function vote(gid, plot, uid, choice) {
  await query(`INSERT INTO town_votes (guild_id, plot, user_id, choice) VALUES ($1, $2, $3, $4)
    ON CONFLICT (guild_id, plot, user_id) DO UPDATE SET choice = $4`, [gid, plot, uid, choice]);
}
async function tally(gid, plot) {
  const r = await query('SELECT choice, count(*)::int AS n FROM town_votes WHERE guild_id = $1 AND plot = $2 GROUP BY choice ORDER BY n DESC', [gid, plot]);
  return r.rows;
}
// The vote is over (or staff picked): the building is chosen and its first level can be built
async function choose(client, gid, plot, building, { quiet = false, by = null } = {}) {
  const r = await query('UPDATE town_plots SET building = $3, closes_at = NULL WHERE guild_id = $1 AND plot = $2 AND building IS NULL RETURNING *', [gid, plot, building]);
  if (!r.rowCount) return null;
  await startLevel(gid, building, 1);
  if (!quiet && client) {
    const B = BUILDINGS[building];
    await require('./cafelog').log(client, gid, {
      content: `${B.emoji} **The town chose: a ${B.name}!**${by ? ` (picked by <@${by}>)` : ''}\n-# ${B.about} · bring materials and help build in **/town**`,
      allowedMentions: { parse: [] },
    }).catch(() => {});
  }
  return r.rows[0];
}
async function closeVote(client, gid, plot) {
  const p = (await query('SELECT * FROM town_plots WHERE guild_id = $1 AND plot = $2', [gid, plot])).rows[0];
  if (!p || p.building) return null;
  const taken = await built(gid);
  const t = (await tally(gid, plot)).filter((x) => !taken.has(x.choice));
  const left = BUILD_KEYS.filter((k) => !taken.has(k));
  // a tie (or nobody voted): the first in the list wins, staff can still pick sooner
  const winner = t[0]?.choice ?? left[0];
  return choose(client, gid, plot, winner);
}

async function needFor(gid, building, level) {
  const scale = await require('./road').scaleFor(gid);
  const L = BUILDINGS[building].levels[level - 1];
  const need = Object.fromEntries(Object.entries(L.cost).map(([k, n]) => [k, Math.round(n * scale)]));
  // helps: one per person per day, so a small café is never asked for more hands than it has (at least 2)
  const people = await require('./road').activeFor(gid);
  return { need, helps: Math.max(2, Math.min(Math.round(L.helps * Math.min(2, scale)), people * 2)) };
}
async function startLevel(gid, building, level) {
  const { need, helps } = await needFor(gid, building, level);
  await query(`INSERT INTO town (guild_id, building, level, building_to, given, helps, started_at) VALUES ($1, $2, $3, $4, $5, 0, now())
    ON CONFLICT (guild_id, building) DO UPDATE SET building_to = $4, given = $5, helps = 0, started_at = now()`,
  [gid, building, level - 1, level, JSON.stringify({ need, have: {}, helps })]);
  await query('DELETE FROM town_help WHERE guild_id = $1 AND building = $2', [gid, building]).catch(() => {});
  await useStorage(gid, building);
}
// The town storage: materials people brought while nothing was being built go to the next building
const STORE = 'town';
async function store(gid, uid) {
  const mine = await mats(gid, uid);
  const gave = {};
  for (const k of MAT_KEYS) {
    const n = mine[k] ?? 0;
    if (n > 0 && await takeMaterial(gid, uid, k, n)) { await giveMaterial(gid, STORE, k, n); gave[k] = n; }
  }
  const total = Object.values(gave).reduce((a, x) => a + x, 0);
  if (total) require('./road').track(gid, uid, 'material', total).catch(() => {});
  return { gave, total };
}
async function useStorage(gid, b) {
  const r = await row(gid, b);
  if (!building(r)) return;
  const have = await mats(gid, STORE);
  const g = r.given; g.have = g.have ?? {};
  let moved = 0;
  for (const [k, n] of Object.entries(remaining(r))) {
    const t = Math.min(n, have[k] ?? 0);
    if (t > 0 && await takeMaterial(gid, STORE, k, t)) { g.have[k] = (g.have[k] ?? 0) + t; moved += t; }
  }
  if (moved) await query('UPDATE town SET given = $3 WHERE guild_id = $1 AND building = $2', [gid, b, JSON.stringify(g)]);
}
// Nothing to build right now: a hand with the town chores still counts (once a day)
async function chores(gid, uid) {
  const got = await query(`INSERT INTO town_help (guild_id, building, user_id, amount, last_help) VALUES ($1, 'chores', $2, 1, CURRENT_DATE)
    ON CONFLICT (guild_id, building, user_id) DO UPDATE SET amount = town_help.amount + 1, last_help = CURRENT_DATE
    WHERE town_help.last_help IS DISTINCT FROM CURRENT_DATE RETURNING 1`, [gid, uid]);
  if (!got.rowCount) return { already: true };
  require('./road').track(gid, uid, 'build', 1).catch(() => {});
  return { ok: true };
}
async function row(gid, building) {
  return (await query('SELECT * FROM town WHERE guild_id = $1 AND building = $2', [gid, building])).rows[0] ?? null;
}
const building = (r) => Boolean(r && r.building_to > r.level);
function remaining(r) {
  const g = r.given ?? {};
  return Object.fromEntries(Object.entries(g.need ?? {}).map(([k, n]) => [k, Math.max(0, n - (g.have?.[k] ?? 0))]));
}
const pct = (r) => {
  if (!building(r)) return 1;
  const g = r.given; const need = Object.values(g.need).reduce((a, b) => a + b, 0) + g.helps;
  const have = Object.entries(g.need).reduce((a, [k, n]) => a + Math.min(n, g.have?.[k] ?? 0), 0) + Math.min(g.helps, r.helps);
  return need ? have / need : 1;
};

const locks = new Map();
function locked(gid, fn) {
  const prev = locks.get(gid) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  locks.set(gid, next.catch(() => {}));
  return next;
}

// Someone brings everything they have that the building still needs. Returns { gave: {k:n}, done }
async function bring(client, gid, uid, b) {
  return locked(gid, async () => {
    const r = await row(gid, b);
    if (!building(r)) return { gave: {}, idle: true };
    const left = remaining(r);
    const mine = await mats(gid, uid);
    const gave = {};
    for (const [k, n] of Object.entries(left)) {
      const t = Math.min(n, mine[k] ?? 0);
      if (t > 0 && await takeMaterial(gid, uid, k, t)) gave[k] = t;
    }
    const total = Object.values(gave).reduce((a, x) => a + x, 0);
    if (!total) return { gave, total: 0 };
    const g = r.given; g.have = g.have ?? {};
    for (const [k, n] of Object.entries(gave)) g.have[k] = (g.have[k] ?? 0) + n;
    await query('UPDATE town SET given = $3 WHERE guild_id = $1 AND building = $2', [gid, b, JSON.stringify(g)]);
    await query(`INSERT INTO town_help (guild_id, building, user_id, amount) VALUES ($1, $2, $3, $4)
      ON CONFLICT (guild_id, building, user_id) DO UPDATE SET amount = town_help.amount + $4`, [gid, b, uid, total]);
    require('./road').track(gid, uid, 'material', total).catch(() => {});
    r.given = g;
    const done = await maybeFinish(client, gid, r);
    return { gave, total, done };
  });
}
// Once a day per person per building: a pair of hands
async function help(client, gid, uid, b) {
  return locked(gid, async () => {
    const r = await row(gid, b);
    if (!building(r)) return { idle: true };
    const got = await query(`INSERT INTO town_help (guild_id, building, user_id, amount, last_help) VALUES ($1, $2, $3, 3, CURRENT_DATE)
      ON CONFLICT (guild_id, building, user_id) DO UPDATE SET amount = town_help.amount + 3, last_help = CURRENT_DATE
      WHERE town_help.last_help IS DISTINCT FROM CURRENT_DATE RETURNING 1`, [gid, b, uid]);
    if (!got.rowCount) return { already: true };
    await query('UPDATE town SET helps = helps + 1 WHERE guild_id = $1 AND building = $2', [gid, b]);
    r.helps += 1;
    require('./road').track(gid, uid, 'build', 1).catch(() => {});
    const done = await maybeFinish(client, gid, r);
    return { ok: true, done, helps: r.helps, need: r.given.helps };
  });
}
async function maybeFinish(client, gid, r) {
  const left = Object.values(remaining(r)).reduce((a, b) => a + b, 0);
  if (left > 0 || r.helps < r.given.helps) return false;
  return finish(client, gid, r.building, r.building_to);
}
async function finish(client, gid, b, level) {
  const u = await query('UPDATE town SET level = $3, building_to = $3 WHERE guild_id = $1 AND building = $2 AND level < $3 RETURNING *', [gid, b, level]);
  if (!u.rowCount) return false;
  if (!levels.has(gid)) levels.set(gid, {});
  levels.get(gid)[b] = level;
  renderRecipes(gid);
  const helpers = (await query('SELECT user_id, amount FROM town_help WHERE guild_id = $1 AND building = $2 ORDER BY amount DESC', [gid, b])).rows;
  for (const h of helpers) await require('./badges').award(gid, h.user_id, `builder_${b}`).catch(() => {});
  if (helpers[0]) await query(`INSERT INTO bot_state (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2`,
    [`plate:${gid}:${b}`, JSON.stringify({ user: helpers[0].user_id, level })]);
  for (const h of helpers) {
    await query(`INSERT INTO wallets (guild_id, user_id, credits, xp) VALUES ($1, $2, 25, 15)
      ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + 25, xp = wallets.xp + 15`, [WORLD, h.user_id]);
  }
  const B = BUILDINGS[b];
  if (client) {
    const pic = await require('./isotown').file(gid).catch((e) => { console.warn('[town] picture', e.message); return null; });
    await require('./cafelog').log(client, gid, {
      content: [`🎉 **The ${B.name} ${level === 1 ? 'is built' : `is now level ${level}`}!** ${B.emoji}`,
        `-# ${B.levels[level - 1].does}`,
        `-# built by ${helpers.slice(0, 8).map((h) => `<@${h.user_id}>`).join(' ')}${helpers.length > 8 ? ` and ${helpers.length - 8} more` : ''} · +25 credits each and the ${B.name} Builder badge${helpers[0] ? ` · 🏷️ name plate: <@${helpers[0].user_id}>` : ''}`].join('\n'),
      files: pic ? [pic] : [], allowedMentions: { parse: [] },
    }).catch(() => {});
  }
  if (b === 'terrace' && level === 3) require('./road').addUnlock(gid, 'npc:percy').catch(() => {});
  return true;
}
// A free level from a 3-star boss: the lowest building that isn't maxed
async function freeUpgrade(gid) {
  const rows = (await buildings(gid)).filter((r) => r.level >= 1 && r.level < 5).sort((a, b) => a.level - b.level);
  const r = rows[0];
  if (!r) return null;
  await finish(clientRef(), gid, r.building, r.level + 1);
  if (r.building_to <= r.level + 1) await query('UPDATE town SET given = \'{}\'::jsonb WHERE guild_id = $1 AND building = $2', [gid, r.building]);
  return { name: BUILDINGS[r.building].name, level: r.level + 1 };
}
const clientRef = () => require('./road')._client?.() ?? null;
async function plate(gid, b) {
  return (await query('SELECT value FROM bot_state WHERE key = $1', [`plate:${gid}:${b}`])).rows[0]?.value ?? null;
}
async function topHelpers(gid, b, n = 3) {
  return (await query('SELECT user_id, amount FROM town_help WHERE guild_id = $1 AND building = $2 ORDER BY amount DESC LIMIT $3', [gid, b, n])).rows;
}

// Roastery lv4: sell 10 beans to the travelling merchant for the till
async function sellBeans(gid) {
  if (lv(gid, 'roastery') < 4) return null;
  const P = require('./pantry');
  return P.locked(gid, async () => {
    const missing = await P.__consume(gid, { beans: 10 });
    if (missing.length) return { ok: false };
    await query('UPDATE cafes SET till = till + 22 WHERE guild_id = $1', [gid]);
    return { ok: true, credits: 22 };
  });
}

// ---------- the request board: ask the town for an ingredient; anyone fills it from their basket ----------
async function requests(gid) {
  return (await query('SELECT * FROM requests WHERE guild_id = $1 AND NOT closed ORDER BY id DESC LIMIT 10', [gid])).rows;
}
async function request(gid, uid, item, qty) {
  const open = (await query('SELECT count(*)::int AS n FROM requests WHERE guild_id = $1 AND user_id = $2 AND NOT closed', [gid, uid])).rows[0].n;
  if (open >= 2) return null;
  return (await query('INSERT INTO requests (guild_id, user_id, item, qty) VALUES ($1, $2, $3, $4) RETURNING *', [gid, uid, item, qty])).rows[0];
}
// Fills what they can from their basket (ingredients go into the café pantry). Returns { given, req }
async function fill(client, gid, uid, id) {
  return locked(gid, async () => {
    const q = (await query('SELECT * FROM requests WHERE id = $1 AND guild_id = $2 AND NOT closed', [id, gid])).rows[0];
    if (!q) return { gone: true };
    const mine = await mats(gid, uid);
    const n = Math.min(q.qty - q.filled, mine[q.item] ?? 0);
    if (n <= 0) return { none: true, req: q };
    await takeMaterial(gid, uid, q.item, n);
    if (q.item.startsWith('ing:')) {
      const P = require('./pantry'); const ing = q.item.slice(4);
      await query('INSERT INTO pantry (guild_id, ing, qty, expires_at, source) VALUES ($1, $2, $3, $4, $5)', [gid, ing, n, new Date(Date.now() + P.ING[ing].days * DAY), uid]);
    } else {
      await giveMaterial(gid, q.user_id, q.item, n);
    }
    const r = (await query('UPDATE requests SET filled = filled + $2, closed = (filled + $2 >= qty) WHERE id = $1 RETURNING *', [id, n])).rows[0];
    require('./road').track(gid, uid, 'material', n).catch(() => {});
    await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ($1, $2, $3)
      ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $3`, [WORLD, uid, 2 * n]);
    if (client) {
      await require('./cafelog').log(client, gid, { content: `-# 📋 <@${uid}> brought ${itemName(q.item)} ×${n} for <@${q.user_id}>'s request${r.closed ? ' · request filled, thank you!' : ` · ${r.qty - r.filled} still needed`}`, allowedMentions: { parse: [] } }).catch(() => {});
    }
    return { given: n, req: r };
  });
}
function itemName(item) {
  if (item.startsWith('ing:')) { const g = require('./pantry').ING[item.slice(4)]; return g ? `${g.emoji} ${g.name}` : item; }
  return MATERIALS[item] ? `${MATERIALS[item].emoji} ${MATERIALS[item].name}` : item;
}

module.exports = {
  MATERIALS, MAT_KEYS, BUILDINGS, BUILD_KEYS, RECIPES, EFFECTS, matLine, itemName,
  loadAll, lv, levels, itemsFor, renderRecipes, morning,
  mats, giveMaterial, takeMaterial, plots, buildings, openPlot, vote, tally, choose, closeVote, startLevel, row, building, remaining, pct,
  bring, help, store, chores, useStorage, STORE, finish, freeUpgrade, plate, topHelpers, sellBeans, requests, request, fill, needFor,
};
