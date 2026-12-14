// Recipe lab (v1.1): 13 secret drinks. Mix 2–4 pantry ingredients; the exact set discovers a drink for the whole café.
// The first discoverer's name goes on the drink. Discovered drinks join the menu (Discovered chapter) and can be ordered.
const { query } = require('../db');
const { CUSTOM } = require('./cafe');

const SECRETS = [
  { key: 'londonfog', name: 'Lavender London Fog', emoji: '🌫️', price: 20, ings: ['tea', 'floral', 'milk'], hint: 'Grey and foggy, with a floral heart.', recipe: { glass: 'teacup', base: 'lavender', foam: 'milkfoam' } },
  { key: 'dirtychai', name: 'Dirty Chai', emoji: '🟤', price: 20, ings: ['chai', 'beans', 'milk'], hint: 'A spiced tea that secretly wants to be coffee.', recipe: { glass: 'mug', base: 'chai', layer: 'espresso', foam: 'milkfoam', topping: 'cinnamon' } },
  { key: 'mintmocha', name: 'Mint Mocha', emoji: '🌿', price: 20, ings: ['beans', 'cocoa', 'mint'], hint: 'Chocolate and coffee walk into a garden.', recipe: { glass: 'tall', base: 'chocolate', layer: 'espresso', foam: 'whipped', topping: 'mint' } },
  { key: 'mangomatcha', name: 'Mango Matcha', emoji: '🥭', price: 20, ings: ['matcha', 'fruit', 'milk'], hint: 'Green on top, sunshine at the bottom.', recipe: { glass: 'iced', base: 'mango', layer: 'matcha' } },
  { key: 'berrycloud', name: 'Berry Cloud', emoji: '☁️', price: 15, ings: ['berries', 'cream', 'ice'], hint: 'Cold, pink and soft as a cloud.', recipe: { glass: 'iced', base: 'berry', foam: 'coldfoam', topping: 'berries' } },
  { key: 'coconutbrew', name: 'Coconut Cold Brew', emoji: '🥥', price: 15, ings: ['beans', 'coconut', 'ice'], hint: 'A strong coffee on a tropical holiday.', recipe: { glass: 'jar', base: 'espresso', layer: 'milk' } },
  { key: 'whitecocoa', name: 'White Hot Chocolate', emoji: '🤍', price: 20, ings: ['whitechoc', 'milk', 'vanilla'], hint: 'Hot chocolate, but make it snow.', recipe: { glass: 'mug', base: 'milk', foam: 'whipped', topping: 'sprinkles' } },
  { key: 'applecider', name: 'Caramel Apple Cider', emoji: '🍏', price: 20, ings: ['apples', 'caramel', 'spice'], hint: 'An orchard on a cold evening.', recipe: { glass: 'mug', base: 'caramel', topping: 'cinnamon' } },
  { key: 'lemontea', name: 'Iced Lemon Tea', emoji: '🍋', price: 10, ings: ['tea', 'lemons', 'ice'], hint: 'Sour, cold and leafy.', recipe: { glass: 'iced', base: 'chai', topping: 'mint' } },
  { key: 'hazelcloud', name: 'Hazelnut Cloud Latte', emoji: '🌰', price: 20, ings: ['hazelnut', 'beans', 'cream'], hint: 'A nutty coffee wearing a fluffy hat.', recipe: { glass: 'tall', base: 'latte', foam: 'caramelcream', topping: 'chocodrizzle' } },
  { key: 'butterfly', name: 'Butterfly Pea Lemonade', emoji: '🦋', price: 20, ings: ['tea', 'lemons', 'floral'], hint: 'Blue until the lemon makes it blush.', recipe: { glass: 'jar', base: 'blue', layer: 'berry', topping: 'mint' } },
  { key: 'honeyoat', name: 'Airi\'s Honey Oat Latte', emoji: '🍯', price: 20, ings: ['oatmilk', 'beans', 'vanilla'], hint: 'Airi\'s own secret, the one she drinks at home. Oaty and sweet.', recipe: { glass: 'mug', base: 'latte', foam: 'milkfoam', topping: 'carameldrizzle' } },
  { key: 'affogato', name: 'Affogato', emoji: '🍨', price: 25, ings: ['beans', 'vanilla', 'cream', 'sugar'], hint: 'A scoop of vanilla drowning in espresso.', recipe: { glass: 'cappuccino', base: 'espresso', foam: 'whipped', topping: 'cocoa' } },
];
const BY_KEY = Object.fromEntries(SECRETS.map((s) => [s.key, s]));
const MAX_TRIES = 5; // per person per day

// Lab drinks are items like house drinks (ITEM['l_dirtychai']), with fixed ingredients
for (const s of SECRETS) {
  const hot = !['iced', 'jar'].includes(s.recipe.glass); // (no drinkart here: it would load in a circle with cafe.js)
  CUSTOM.set(`l_${s.key}`, {
    id: `l_${s.key}`, name: s.name, emoji: s.emoji, price: s.price, type: 'drink', recipe: s.recipe, lab: s.key, hot,
    ingredients: Object.fromEntries(s.ings.map((k) => [k, 1])), tags: ['discovered', hot ? 'hot' : 'cold'],
  });
}

const found = new Map(); // guild -> Map(key -> user id)
async function loadAll() {
  const r = await query('SELECT guild_id, key, user_id FROM discovered').catch(() => ({ rows: [] }));
  for (const x of r.rows) {
    if (!found.has(x.guild_id)) found.set(x.guild_id, new Map());
    found.get(x.guild_id).set(x.key, x.user_id);
  }
  const house = require('./housedrinks');
  const keys = new Set(r.rows.map((x) => x.key));
  for (const k of keys) house.renderItem(CUSTOM.get(`l_${k}`)).catch((e) => console.warn('[lab] picture', k, e.message));
}
const itemsFor = (gid) => [...(found.get(gid)?.keys() ?? [])].map((k) => CUSTOM.get(`l_${k}`)).filter(Boolean);
const discoverer = (gid, key) => found.get(gid)?.get(key) ?? null;

const tries = new Map(); // `${gid}:${uid}:${day}` -> n
function triesLeft(gid, uid) { return MAX_TRIES - (tries.get(`${gid}:${uid}:${new Date().toISOString().slice(0, 10)}`) ?? 0); }

// Mixes the chosen ingredients (they're used up either way). Returns { ok, text, secret?, fresh? }
async function mix(gid, uid, ings) {
  const pantry = require('./pantry');
  const set = [...new Set(ings)].filter((k) => pantry.ING[k]);
  if (set.length < 2 || set.length > 4) return { ok: false, text: 'Pick 2 to 4 ingredients.' };
  if (triesLeft(gid, uid) <= 0) return { ok: false, text: `🧪 You've used your ${MAX_TRIES} experiments today. The lab opens again tomorrow!` };
  const missing = await pantry.locked(gid, () => require('./pantry').__consume(gid, Object.fromEntries(set.map((k) => [k, 1]))));
  if (missing.length) return { ok: false, text: `🧪 The pantry is out of ${missing.map((k) => `${pantry.ING[k].emoji} ${pantry.ING[k].name.toLowerCase()}`).join(', ')}.` };
  const key = `${gid}:${uid}:${new Date().toISOString().slice(0, 10)}`;
  tries.set(key, (tries.get(key) ?? 0) + 1);
  require('./goals').bump(gid, uid, 'lab').catch(() => {});
  const same = (s) => s.ings.length === set.length && s.ings.every((k) => set.includes(k));
  const hit = SECRETS.find(same);
  if (!hit) {
    const best = Math.max(...SECRETS.map((s) => s.ings.filter((k) => set.includes(k)).length));
    const hint = best >= 3 ? 'So close! One ingredient is wrong.' : best === 2 ? 'Two of these really like each other…' : 'That tasted… interesting. Nobody will order it.';
    return { ok: true, text: `🧪 **Not quite.** ${hint}`, tries: triesLeft(gid, uid) };
  }
  const by = discoverer(gid, hit.key);
  if (by) return { ok: true, secret: hit, text: `🧪 **${hit.emoji} ${hit.name}**, already discovered here by <@${by}>. It's on the menu!`, tries: triesLeft(gid, uid) };
  const r = await query('INSERT INTO discovered (guild_id, key, user_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING 1', [gid, hit.key, uid]);
  if (!r.rowCount) return { ok: true, secret: hit, text: `🧪 **${hit.emoji} ${hit.name}**, someone just beat you to it!` };
  if (!found.has(gid)) found.set(gid, new Map());
  found.get(gid).set(hit.key, uid);
  await require('./housedrinks').renderItem(CUSTOM.get(`l_${hit.key}`)).catch(() => {});
  return { ok: true, fresh: true, secret: hit, text: `🎉 **You discovered ${hit.emoji} ${hit.name}!**`, tries: triesLeft(gid, uid) };
}

module.exports = { SECRETS, BY_KEY, MAX_TRIES, loadAll, itemsFor, discoverer, triesLeft, mix };
