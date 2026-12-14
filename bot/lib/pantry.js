// The café pantry (v1.1): ingredients bought in batches that really expire, recipes for every menu item,
// sweets baked in batches of 6, a daily supplier budget, and two modes:
//   auto    → Airi restocks the basics herself every morning (default, nothing ever breaks)
//   managed → the baristas buy, bake and plan; sold-out items go to the barista news
const { query } = require('../db');

const DAY = 86400e3;

// Ingredients: shelf life in real days (roughly what they'd keep in a real café), and supplier packs [portions, credits]
const ING = {
  beans:       { name: 'Coffee beans', emoji: '🫘', days: 30, small: [20, 20], large: [60, 50], basic: true },
  milk:        { name: 'Milk', emoji: '🥛', days: 5, small: [8, 6], large: [24, 15], basic: true },
  coconut:     { name: 'Coconut milk', emoji: '🥥', days: 7, small: [6, 8], large: [18, 20] },
  cream:       { name: 'Cream', emoji: '🍦', days: 5, small: [6, 7], large: [18, 18], basic: true },
  caramel:     { name: 'Caramel syrup', emoji: '🍯', days: 90, small: [20, 12], large: [60, 30] },
  vanilla:     { name: 'Vanilla syrup', emoji: '🌼', days: 90, small: [20, 12], large: [60, 30] },
  hazelnut:    { name: 'Hazelnut syrup', emoji: '🌰', days: 90, small: [20, 12], large: [60, 30] },
  floral:      { name: 'Lavender syrup', emoji: '💜', days: 90, small: [20, 14], large: [60, 35] },
  berries:     { name: 'Fresh berries', emoji: '🍓', days: 4, small: [6, 9], large: [18, 22] },
  fruit:       { name: 'Mango purée', emoji: '🥭', days: 6, small: [8, 9], large: [24, 22] },
  whitechoc:   { name: 'White chocolate', emoji: '🤍', days: 180, small: [10, 12], large: [30, 30] },
  cocoa:       { name: 'Cocoa powder', emoji: '🍫', days: 120, small: [15, 10], large: [45, 25], basic: true },
  chai:        { name: 'Chai spice mix', emoji: '🫖', days: 90, small: [15, 12], large: [45, 30] },
  matcha:      { name: 'Matcha powder', emoji: '🍵', days: 60, small: [10, 15], large: [30, 38] },
  tea:         { name: 'Loose-leaf tea', emoji: '🍃', days: 180, small: [20, 10], large: [60, 25] },
  spice:       { name: 'Cinnamon & spices', emoji: '🌀', days: 180, small: [20, 8], large: [60, 20] },
  mint:        { name: 'Fresh mint', emoji: '🌿', days: 7, small: [10, 6], large: [30, 15] },
  ice:         { name: 'Ice', emoji: '🧊', days: 30, small: [20, 4], large: [60, 10], basic: true },
  flour:       { name: 'Flour', emoji: '🌾', days: 180, small: [12, 6], large: [36, 15], basic: true },
  butter:      { name: 'Butter', emoji: '🧈', days: 30, small: [10, 10], large: [30, 25], basic: true },
  eggs:        { name: 'Eggs', emoji: '🥚', days: 21, small: [12, 8], large: [36, 20], basic: true },
  sugar:       { name: 'Sugar', emoji: '🍬', days: 365, small: [20, 5], large: [60, 12], basic: true },
  blueberries: { name: 'Blueberries', emoji: '🫐', days: 5, small: [6, 10], large: [18, 25] },
  apples:      { name: 'Apples', emoji: '🍎', days: 21, small: [6, 8], large: [18, 20] },
  creamcheese: { name: 'Cream cheese', emoji: '🧀', days: 14, small: [6, 10], large: [18, 25] },
  almonds:     { name: 'Almonds', emoji: '🥜', days: 120, small: [10, 12], large: [30, 30] },
  lemons:      { name: 'Lemons', emoji: '🍋', days: 21, small: [6, 6], large: [18, 15] },
  chocchips:   { name: 'Chocolate chips', emoji: '🍪', days: 180, small: [10, 8], large: [30, 20] },
};

// Menu recipes. Drinks: per cup. Sweets: per batch of BATCH, which keeps `days` on the counter.
const BATCH = 6;
const MENU = {
  CoconutMilkLatte: { beans: 1, coconut: 1 },
  RaspberryWhiteMocha: { beans: 1, milk: 1, whitechoc: 1, berries: 1 },
  CaramelMacchiato: { beans: 1, milk: 1, caramel: 1, vanilla: 1 },
  ChaiTeaLatte: { chai: 1, milk: 1, spice: 1 },
  ColdBrewCoffee: { beans: 2, ice: 1 },
  HazelnutMocha: { beans: 1, milk: 1, hazelnut: 1, cocoa: 1 },
  MatchaLatte: { matcha: 1, milk: 1 },
  SpicedHotChocolate: { cocoa: 1, milk: 1, cream: 1, spice: 1 },
  VanillaBeanFrappuccino: { milk: 1, ice: 1, vanilla: 1, cream: 1 },
  BlueberryMuffins: { batch: { flour: 2, butter: 1, eggs: 1, sugar: 1, blueberries: 2 }, days: 3 },
  AppleTurnovers: { batch: { flour: 2, butter: 2, apples: 2, sugar: 1, spice: 1 }, days: 2 },
  ChocolateBrownie: { batch: { flour: 1, butter: 2, eggs: 2, sugar: 1, cocoa: 1, chocchips: 1 }, days: 4 },
  Scones: { batch: { flour: 2, butter: 1, cream: 1, sugar: 1 }, days: 2 },
  ChocolateChipCookies: { batch: { flour: 2, butter: 1, eggs: 1, sugar: 1, chocchips: 2 }, days: 7 },
  CheeseDanish: { batch: { flour: 2, butter: 2, creamcheese: 2, sugar: 1, eggs: 1 }, days: 2 },
  CinnamonRolls: { batch: { flour: 2, butter: 1, sugar: 1, spice: 2, milk: 1 }, days: 3 },
  AlmondCroissant: { batch: { flour: 2, butter: 3, almonds: 2, sugar: 1 }, days: 2 },
  LemonPoppyseedLoaf: { batch: { flour: 2, butter: 1, eggs: 2, sugar: 1, lemons: 2 }, days: 4 },
};

// House, festival and lab drinks are drawn from parts; the parts tell us the ingredients
const FROM_ART = {
  base: {
    espresso: { beans: 1 }, latte: { beans: 1, milk: 1 }, chocolate: { cocoa: 1, milk: 1 }, matcha: { matcha: 1, milk: 1 },
    strawberry: { berries: 1, milk: 1 }, chai: { chai: 1, milk: 1 }, caramel: { caramel: 1, milk: 1 }, lavender: { floral: 1, milk: 1 },
    mango: { fruit: 1 }, milk: { milk: 1 }, blue: { tea: 1 }, berry: { berries: 1 },
  },
  foam: { milkfoam: { milk: 1 }, whipped: { cream: 1 }, coldfoam: { cream: 1 }, heart: { milk: 1 }, caramelcream: { cream: 1, caramel: 1 } },
  topping: {
    cocoa: { cocoa: 1 }, sprinkles: { sugar: 1 }, cinnamon: { spice: 1 }, marshmallows: { sugar: 1 }, berries: { berries: 1 },
    chocodrizzle: { cocoa: 1 }, carameldrizzle: { caramel: 1 }, mint: { mint: 1 }, anise: { spice: 1 }, cookie: { chocchips: 1 },
  },
};
function fromArt(r = {}) {
  const out = {};
  const add = (m) => { for (const [k, v] of Object.entries(m ?? {})) out[k] = Math.min(2, (out[k] ?? 0) + v); };
  add(FROM_ART.base[r.base]);
  if (r.layer) add(FROM_ART.base[r.layer]);
  add(FROM_ART.foam[r.foam]);
  add(FROM_ART.topping[r.topping]);
  if (r.glass === 'iced' || r.glass === 'jar') add({ ice: 1 });
  return out;
}

// What an item needs: { uses, batch?, days? } (sweets use `batch` for the whole tray)
function recipeOf(item) {
  if (!item) return { uses: {} };
  if (item.ingredients) return { uses: item.ingredients };
  const m = MENU[item.id];
  if (m?.batch) return { uses: {}, batch: m.batch, days: m.days };
  if (m) return { uses: m };
  if (item.recipe) return { uses: fromArt(item.recipe) };
  return { uses: {} };
}
const isSweet = (item) => Boolean(MENU[item?.id]?.batch);
const ingLine = (uses) => Object.entries(uses).map(([k, n]) => `${ING[k]?.emoji ?? '•'} ${ING[k]?.name ?? k}${n > 1 ? ` ×${n}` : ''}`);

// One pantry change at a time per café (Render runs a single copy of the bot)
const locks = new Map();
async function locked(gid, fn) {
  const prev = locks.get(gid) ?? Promise.resolve();
  let release;
  const mine = new Promise((r) => { release = r; });
  locks.set(gid, prev.then(() => mine));
  await prev.catch(() => {});
  try { return await fn(); } finally { release(); if (locks.get(gid) === mine) locks.delete(gid); }
}

const today = () => new Date().toISOString().slice(0, 10);
const budgetFor = (level) => 100 + 20 * Math.max(1, level ?? 1);

async function cafeRow(gid) {
  return (await query('SELECT guild_id, level, till, till_locked, pantry_mode, budget_left, budget_day, staff_channel_id, name FROM cafes WHERE guild_id = $1', [gid])).rows[0];
}
// Today's supplier budget (resets at midnight UTC, does not carry over)
async function budget(gid) {
  const c = await cafeRow(gid);
  if (!c) return { left: 0, till: 0, locked: false, total: budgetFor(1) };
  const day = c.budget_day ? new Date(c.budget_day).toISOString().slice(0, 10) : null;
  if (day !== today()) {
    const left = budgetFor(c.level);
    await query('UPDATE cafes SET budget_left = $2, budget_day = CURRENT_DATE WHERE guild_id = $1', [gid, left]);
    c.budget_left = left;
  }
  return { left: c.budget_left ?? 0, till: c.till ?? 0, locked: c.till_locked, total: budgetFor(c.level), mode: c.pantry_mode };
}
// Pays the supplier: today's budget first, then the till (unless locked). Returns where it came from, or null.
async function pay(gid, cost, allowTill = true) {
  const b = await budget(gid);
  const fromBudget = Math.min(b.left, cost);
  const fromTill = cost - fromBudget;
  if (fromTill > 0 && (!allowTill || b.locked || b.till < fromTill)) return null;
  const r = await query('UPDATE cafes SET budget_left = budget_left - $2, till = till - $3 WHERE guild_id = $1 AND budget_left >= $2 AND till >= $3 RETURNING budget_left, till', [gid, fromBudget, fromTill]);
  return r.rowCount ? { fromBudget, fromTill, ...r.rows[0] } : null;
}

// Stock: { ing: portions } of what hasn't expired; lots: the batches themselves
async function stock(gid) {
  const r = await query('SELECT ing, sum(qty)::int AS n, min(expires_at) AS soonest FROM pantry WHERE guild_id = $1 AND qty > 0 AND expires_at > now() GROUP BY ing', [gid]);
  return Object.fromEntries(r.rows.map((x) => [x.ing, x.n]));
}
async function lots(gid, ing = null) {
  return (await query(`SELECT * FROM pantry WHERE guild_id = $1 AND qty > 0 AND expires_at > now() ${ing ? 'AND ing = $2' : ''} ORDER BY ing, expires_at`, ing ? [gid, ing] : [gid])).rows;
}
async function counterStock(gid) {
  const r = await query('SELECT item, sum(qty)::int AS n, min(expires_at) AS soonest FROM counter WHERE guild_id = $1 AND qty > 0 AND expires_at > now() GROUP BY item', [gid]);
  return Object.fromEntries(r.rows.map((x) => [x.item, x.n]));
}

const LOW = 4; // "low" in the book and the report
// For the menu book and /order: { itemId: { ok, low, missing:[ing], counter } }
async function availability(gid, items) {
  await ensure(gid);
  const [s, c, mode] = await Promise.all([stock(gid), counterStock(gid), budget(gid).then((b) => b.mode)]);
  const out = {};
  for (const it of items) {
    const rec = recipeOf(it);
    if (rec.batch) {
      const n = c[it.id] ?? 0;
      const canBake = Object.entries(rec.batch).every(([k, q]) => (s[k] ?? 0) >= q);
      out[it.id] = { ok: n > 0 || (mode === 'auto' && canBake) || mode === 'auto', counter: n, low: n > 0 && n <= 2, missing: n > 0 ? [] : Object.keys(rec.batch).filter((k) => (s[k] ?? 0) < rec.batch[k]), sweet: true, auto: mode === 'auto', dots: dotsFor(rec.batch, s) };
    } else {
      const missing = Object.keys(rec.uses).filter((k) => (s[k] ?? 0) < rec.uses[k]);
      out[it.id] = { ok: missing.length === 0 || mode === 'auto', low: Object.keys(rec.uses).some((k) => (s[k] ?? 0) <= LOW), missing, dots: dotsFor(rec.uses, s) };
    }
  }
  return out;
}
// 🟢 / 🟡 / 🔴 per ingredient
function dotsFor(uses, s) {
  return Object.fromEntries(Object.keys(uses).map((k) => [k, (s[k] ?? 0) < uses[k] ? 'out' : (s[k] ?? 0) <= LOW ? 'low' : 'ok']));
}

// Takes `uses` out of the pantry, oldest batch first. Returns the missing ingredients (and takes nothing) if short.
async function consume(gid, uses) {
  const s = await stock(gid);
  const missing = Object.keys(uses).filter((k) => (s[k] ?? 0) < uses[k]);
  if (missing.length) return missing;
  for (const [ing, need] of Object.entries(uses)) {
    let left = need;
    for (const lot of await lots(gid, ing)) {
      if (left <= 0) break;
      const t = Math.min(left, lot.qty);
      await query('UPDATE pantry SET qty = qty - $2 WHERE id = $1', [lot.id, t]);
      left -= t;
    }
  }
  await query('DELETE FROM pantry WHERE guild_id = $1 AND qty <= 0', [gid]);
  return [];
}

// Buys a pack from the supplier. by = user id or 'airi'. Returns { ok, text, lot }
async function buy(gid, ing, size = 'small', by = 'airi', { allowTill = true, free = false } = {}) {
  const g = ING[ing];
  if (!g) return { ok: false, text: 'That ingredient isn\'t sold here.' };
  const [qty, cost] = g[size === 'large' ? 'large' : 'small'];
  return locked(gid, async () => {
    const paid = free ? { fromBudget: 0, fromTill: 0 } : await pay(gid, cost, allowTill);
    if (!paid) return { ok: false, text: `Not enough budget${allowTill ? ' or till' : ''} for ${g.name.toLowerCase()} (${cost} credits).` };
    const lot = (await query('INSERT INTO pantry (guild_id, ing, qty, expires_at, source) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [gid, ing, qty, new Date(Date.now() + g.days * DAY), by])).rows[0];
    await query('INSERT INTO pantry_log (guild_id, kind, what, qty, cost, user_id) VALUES ($1, \'buy\', $2, $3, $4, $5)', [gid, ing, qty, cost, by]);
    return { ok: true, lot, cost, paid, text: `${g.emoji} **${g.name}** ×${qty} · ${cost} credits${paid.fromTill ? ` (${paid.fromTill} from the till)` : ''} · keeps ${g.days} days` };
  });
}

// Bakes a batch of a sweet onto the counter
async function bake(gid, item, by = 'airi') {
  const rec = recipeOf(item);
  if (!rec.batch) return { ok: false, text: 'Only sweets are baked.' };
  return locked(gid, async () => {
    const missing = await consume(gid, rec.batch);
    if (missing.length) return { ok: false, missing, text: `Missing ${missing.map((k) => `${ING[k].emoji} ${ING[k].name.toLowerCase()}`).join(', ')}.` };
    await query('INSERT INTO counter (guild_id, item, qty, expires_at, baked_by) VALUES ($1, $2, $3, $4, $5)', [gid, item.id, BATCH, new Date(Date.now() + rec.days * DAY), by]);
    await query('INSERT INTO pantry_log (guild_id, kind, what, qty, user_id) VALUES ($1, \'bake\', $2, $3, $4)', [gid, item.id, BATCH, by]);
    return { ok: true, text: `${item.emoji} **${item.name}** ×${BATCH} on the counter · fresh for ${rec.days} days` };
  });
}

// Airi quietly buys what's missing (auto mode, small packs, budget first)
async function emergency(gid, ings) {
  for (const k of ings) {
    const r = await buy(gid, k, 'small', 'airi');
    if (!r.ok) return false;
  }
  return true;
}

// Takes what an order needs. auto mode: Airi bakes/buys what's missing. Returns { ok, missing }
async function take(gid, item) {
  await ensure(gid);
  const rec = recipeOf(item);
  const mode = (await budget(gid)).mode;
  if (rec.batch) {
    const grab = async () => {
      const lot = (await query('SELECT id FROM counter WHERE guild_id = $1 AND item = $2 AND qty > 0 AND expires_at > now() ORDER BY expires_at LIMIT 1', [gid, item.id])).rows[0];
      if (!lot) return false;
      const r = await query('UPDATE counter SET qty = qty - 1 WHERE id = $1 AND qty > 0 RETURNING id', [lot.id]);
      return r.rowCount > 0;
    };
    if (await grab()) return { ok: true };
    if (mode !== 'auto') return { ok: false, missing: ['counter'] };
    let b = await bake(gid, item, 'airi');
    if (!b.ok && b.missing && await emergency(gid, b.missing)) b = await bake(gid, item, 'airi');
    if (b.ok && await grab()) return { ok: true, baked: true };
    return { ok: false, missing: b.missing ?? ['counter'] };
  }
  if (!Object.keys(rec.uses).length) return { ok: true };
  let missing = await locked(gid, () => consume(gid, rec.uses));
  if (missing.length && mode === 'auto' && await emergency(gid, missing)) missing = await locked(gid, () => consume(gid, rec.uses));
  return { ok: missing.length === 0, missing };
}

// A cancelled order gives its ingredients back
async function putBack(gid, item) {
  const rec = recipeOf(item);
  if (rec.batch) return query('INSERT INTO counter (guild_id, item, qty, expires_at, baked_by) VALUES ($1, $2, 1, $3, \'returned\')', [gid, item.id, new Date(Date.now() + DAY)]);
  for (const [k, n] of Object.entries(rec.uses)) {
    await query('INSERT INTO pantry (guild_id, ing, qty, expires_at, source) VALUES ($1, $2, $3, $4, \'returned\')', [gid, k, n, new Date(Date.now() + (ING[k]?.days ?? 3) * DAY)]);
  }
}

// Throws one batch away (from /pantry)
async function toss(gid, lotId) {
  const r = await query('DELETE FROM pantry WHERE guild_id = $1 AND id = $2 RETURNING *', [gid, lotId]);
  if (r.rowCount) await query('INSERT INTO pantry_log (guild_id, kind, what, qty) VALUES ($1, \'waste\', $2, $3)', [gid, r.rows[0].ing, r.rows[0].qty]);
  return r.rows[0] ?? null;
}

// Moves expired batches to the waste log. Returns [{ what, qty }]
async function expire(gid) {
  const a = await query('DELETE FROM pantry WHERE guild_id = $1 AND (expires_at <= now() OR qty <= 0) RETURNING ing, qty', [gid]);
  const b = await query('DELETE FROM counter WHERE guild_id = $1 AND (expires_at <= now() OR qty <= 0) RETURNING item, qty', [gid]);
  const gone = [...a.rows.filter((x) => x.qty > 0).map((x) => ({ what: x.ing, qty: x.qty })), ...b.rows.filter((x) => x.qty > 0).map((x) => ({ what: x.item, qty: x.qty }))];
  for (const w of gone) await query('INSERT INTO pantry_log (guild_id, kind, what, qty) VALUES ($1, \'waste\', $2, $3)', [gid, w.what, w.qty]);
  return gone;
}

// What a café uses: every ingredient on its menu (base items + house/festival/lab drinks)
function usedBy(items) {
  const n = {};
  for (const it of items) {
    const r = recipeOf(it);
    for (const k of Object.keys(r.batch ?? r.uses)) n[k] = (n[k] ?? 0) + 1;
  }
  return n;
}

// Auto mode, every morning: top up each ingredient the menu uses to a comfortable level (budget only)
async function restock(gid, items) {
  const used = usedBy(items);
  const s = await stock(gid);
  const bought = [];
  const order = Object.keys(used).sort((a, b) => used[b] - used[a]);
  for (const k of order) {
    const target = ING[k].basic ? 16 : 8;
    let have = s[k] ?? 0;
    while (have < target) {
      const r = await buy(gid, k, target - have > ING[k].small[0] ? 'large' : 'small', 'airi', { allowTill: false });
      if (!r.ok) return bought;
      have += r.lot.qty; bought.push(k);
    }
  }
  return bought;
}

// Fill a new café's pantry once (everything at a comfortable level, free: a gift from the supplier)
// Called inside locked(): inserts directly instead of buy() (which would wait for the same lock)
async function starterKit(gid) {
  const had = await query("SELECT 1 FROM pantry_log WHERE guild_id = $1 AND kind = 'starter' LIMIT 1", [gid]);
  if (had.rowCount) return false;
  for (const [k, g] of Object.entries(ING)) {
    const [qty] = g[g.basic ? 'large' : 'small'];
    await query('INSERT INTO pantry (guild_id, ing, qty, expires_at, source) VALUES ($1, $2, $3, $4, \'airi\')', [gid, k, qty, new Date(Date.now() + g.days * DAY)]);
  }
  await query('INSERT INTO pantry_log (guild_id, kind, what) VALUES ($1, \'starter\', \'kit\')', [gid]);
  return true;
}

// Every café gets the starter kit once (existing cafés too, the first time anything looks at the pantry)
const ensured = new Set();
async function ensure(gid) {
  if (ensured.has(gid)) return;
  ensured.add(gid);
  await locked(gid, () => starterKit(gid)).catch((e) => { ensured.delete(gid); console.warn('[pantry] starter kit', e.message); });
}

// --- Today's special from what's about to expire ---
const special = new Map(); // `${gid}:${day}` -> item id
function specialFor(gid, date = new Date()) { return special.get(`${gid}:${date.toISOString().slice(0, 10)}`) ?? null; }
async function pickSpecial(gid, pool) {
  const soon = (await query(`SELECT DISTINCT ing FROM pantry WHERE guild_id = $1 AND qty > 0 AND expires_at > now() AND expires_at < now() + interval '2 days'`, [gid])).rows.map((r) => r.ing);
  const { ITEM } = require('./cafe');
  const hit = pool.find((id) => { const rec = recipeOf(ITEM[id]); return Object.keys(rec.batch ?? rec.uses).some((k) => soon.includes(k)); });
  if (!hit) return null;
  await query('UPDATE cafes SET special_item = $2, special_day = CURRENT_DATE WHERE guild_id = $1', [gid, hit]);
  special.set(`${gid}:${today()}`, hit);
  return { item: hit, because: soon.find((k) => { const rec = recipeOf(ITEM[hit]); return Object.keys(rec.batch ?? rec.uses).includes(k); }) };
}
async function loadSpecials() {
  const r = await query('SELECT guild_id, special_item FROM cafes WHERE special_day = CURRENT_DATE AND special_item IS NOT NULL').catch(() => ({ rows: [] }));
  for (const x of r.rows) special.set(`${x.guild_id}:${today()}`, x.special_item);
}

// --- Barista news (private channel for baristas + admins) ---
async function staffChannel(client, gid) {
  const c = await cafeRow(gid);
  return c?.staff_channel_id ? client.channels.fetch(c.staff_channel_id).catch(() => null) : null;
}

// Someone wanted something we couldn't make: one note per day, edited as more people miss out
async function missed(client, gid, item, missing, userId) {
  await query('INSERT INTO pantry_log (guild_id, kind, what, detail, user_id) VALUES ($1, \'missed\', $2, $3, $4)', [gid, item.id, missing.join(','), userId]);
  const ch = await staffChannel(client, gid);
  if (!ch) return;
  const rows = (await query(`SELECT what, max(detail) AS detail, count(*)::int AS n FROM pantry_log WHERE guild_id = $1 AND kind = 'missed' AND at > date_trunc('day', now()) GROUP BY what ORDER BY n DESC`, [gid])).rows;
  const { ITEM } = require('./cafe');
  const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
  const ings = [...new Set(rows.flatMap((r) => (r.detail ?? '').split(',')).filter((k) => ING[k]))].slice(0, 5);
  const lines = [
    '😔 **Missed orders today**',
    ...rows.slice(0, 8).map((r) => {
      const it = ITEM[r.what];
      const why = (r.detail ?? '').split(',').map((k) => (k === 'counter' ? 'nothing baked' : ING[k] ? `no ${ING[k].name.toLowerCase()}` : k)).join(', ');
      return `-# ${it?.emoji ?? '•'} ${it?.name ?? r.what} · ${r.n} ${r.n === 1 ? 'person' : 'people'} · ${why}`;
    }),
    '-# Restock with the buttons, or open **/pantry**',
  ];
  const row = ings.length ? [new ActionRowBuilder().addComponents(ings.map((k) => new ButtonBuilder()
    .setCustomId(`pantry:buy:${k}:small`).setLabel(`${ING[k].name} · ${ING[k].small[1]}`).setEmoji(ING[k].emoji).setStyle(ButtonStyle.Secondary)))] : [];
  const c = await cafeRow(gid);
  const day = (await query('SELECT missed_msg_id, missed_day FROM cafes WHERE guild_id = $1', [gid])).rows[0];
  const same = day?.missed_day && new Date(day.missed_day).toISOString().slice(0, 10) === today();
  const old = same && day.missed_msg_id ? await ch.messages.fetch(day.missed_msg_id).catch(() => null) : null;
  if (old) return old.edit({ content: lines.join('\n'), components: row, allowedMentions: { parse: [] } }).catch(() => {});
  const m = await ch.send({ content: lines.join('\n'), components: row, allowedMentions: { parse: [] } }).catch(() => null);
  if (m) await query('UPDATE cafes SET missed_msg_id = $2, missed_day = CURRENT_DATE WHERE guild_id = $1', [gid, m.id]);
  return c;
}

// --- The morning: expire, restock (auto), pick the special, report to the baristas ---
async function morningFor(client, cafe) {
  const gid = cafe.guild_id;
  const { ITEMS, SEASON, season } = require('./cafe');
  const menu = [...ITEMS, ...require('./housedrinks').listFor(gid), ...(require('./festival').current()?.items ?? []), ...require('./lab').itemsFor(gid)];
  let guarded = null; // a pet on pantry-guard duty saves the batch that's about to go off
  if (await require('./petlife').hasJob(gid, 'mouser').catch(() => false)) {
    guarded = (await query("UPDATE pantry SET expires_at = expires_at + interval '1 day' WHERE id = (SELECT id FROM pantry WHERE guild_id = $1 AND qty > 0 AND expires_at > now() ORDER BY expires_at LIMIT 1) RETURNING ing", [gid])).rows[0]?.ing ?? null;
  }
  const gone = await expire(gid);
  const b = await budget(gid);
  const bought = b.mode === 'auto' ? await restock(gid, menu) : [];
  const sp = await pickSpecial(gid, SEASON[season()].menu);
  const ch = await staffChannel(client, gid);
  if (!ch) return;
  const s = await stock(gid);
  const soon = (await query(`SELECT ing, sum(qty)::int AS n, min(expires_at) AS at FROM pantry WHERE guild_id = $1 AND qty > 0 AND expires_at > now() AND expires_at < now() + interval '2 days' GROUP BY ing ORDER BY at`, [gid])).rows;
  const used = usedBy(menu);
  const low = Object.keys(used).filter((k) => (s[k] ?? 0) <= LOW);
  const { ITEM } = require('./cafe');
  const name = (k) => (ING[k] ? `${ING[k].emoji} ${ING[k].name.toLowerCase()}` : ITEM[k] ? `${ITEM[k].emoji} ${ITEM[k].name}` : k);
  const lines = [
    `☀️ **Good morning, baristas** · ${b.left} credits of budget today${b.locked ? ' · till locked' : ''}`,
    soon.length ? `-# ⏳ Use soon: ${soon.slice(0, 6).map((x) => `${name(x.ing)} ×${x.n}`).join(' · ')}` : '',
    low.length ? `-# 📉 Running low: ${low.slice(0, 8).map(name).join(' · ')}` : '',
    gone.length ? `-# 🗑️ Went off overnight: ${gone.slice(0, 6).map((x) => `${name(x.what)} ×${x.qty}`).join(' · ')}` : '',
    bought.length ? `-# 🧺 Airi restocked: ${[...new Set(bought)].slice(0, 8).map(name).join(' · ')}` : '',
    guarded ? `-# 🐭 The pantry guard kept the ${ING[guarded].name.toLowerCase()} fresh one more day` : '',
    sp ? `-# ✨ Today's special is **${ITEM[sp.item].name}**, to use up the ${ING[sp.because]?.name.toLowerCase()}` : '',
  ].filter(Boolean);
  if (lines.length > 1 || b.mode === 'managed') await ch.send({ content: lines.join('\n'), allowedMentions: { parse: [] } }).catch(() => {});
}
async function morning(client) {
  const cafes = (await query('SELECT guild_id FROM cafes WHERE is_open')).rows;
  for (const c of cafes) {
    if (!client.guilds.cache.has(c.guild_id)) continue;
    await morningFor(client, c).catch((e) => console.warn('[pantry] morning', c.guild_id, e.message));
  }
}

module.exports = {
  ING, MENU, BATCH, recipeOf, fromArt, isSweet, ingLine, budget, budgetFor, pay, stock, lots, counterStock, availability,
  ensure, take, putBack, buy, bake, toss, expire, restock, starterKit, usedBy, specialFor, pickSpecial, loadSpecials,
  missed, morning, morningFor, staffChannel, LOW, locked, __consume: consume,
};
