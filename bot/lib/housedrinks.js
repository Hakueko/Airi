// House drinks: load them, keep them in memory (ITEM["c12"] works everywhere), and keep a picture of each.
const { AttachmentBuilder } = require('discord.js');
const { query } = require('../db');
const { CUSTOM, season } = require('./cafe');
const { clean, describe, drinkCard } = require('./drinkart');
const { file } = require('./assets');

const pictures = new Map(); // id -> { season, buffer }

const COLOR_TAGS = {
  espresso: ['coffee', 'strong'], latte: ['coffee', 'milky'], chocolate: ['chocolate'], matcha: ['tea', 'green'], strawberry: ['fruity', 'milky'],
  chai: ['tea', 'spiced', 'cinnamon'], caramel: ['caramel'], lavender: ['floral'], mango: ['fruity'], milk: ['milky'], blue: ['tea', 'floral'], berry: ['fruity'],
};
const TOP_TAGS = {
  cocoa: ['chocolate'], chocodrizzle: ['chocolate'], carameldrizzle: ['caramel'], cinnamon: ['cinnamon', 'spiced'], anise: ['spiced'],
  berries: ['fruity'], marshmallows: ['sweet'], sprinkles: ['sweet'], cookie: ['sweet'], mint: ['fresh'],
};
function tagsFor(r) {
  const t = new Set([describe(r).hot ? 'hot' : 'cold', ...(COLOR_TAGS[r.base] ?? []), ...(COLOR_TAGS[r.layer] ?? []), ...(TOP_TAGS[r.topping] ?? [])]);
  if (r.foam === 'whipped' || r.foam === 'caramelcream') t.add('creamy').add('whipped');
  if (r.foam === 'caramelcream') t.add('caramel');
  if (r.foam) t.add('foamy');
  if (r.layer) t.add('layered');
  return [...t];
}

function toItem(row) {
  const recipe = clean(row.recipe);
  return {
    id: `c${row.id}`, dbId: row.id, guildId: row.guild_id, name: row.name, emoji: row.emoji || '☕', price: row.price,
    type: 'drink', recipe, hot: describe(recipe).hot, deleted: Boolean(row.deleted_at), custom: true,
    tags: tagsFor(recipe),
    ...(row.ingredients && Object.keys(row.ingredients).length ? { ingredients: row.ingredients } : {}), // chosen in the designer (v1.1)
  };
}

async function render(item) {
  const pic = await drinkCard(item.recipe, item.name, `${item.id}.png`, item.bg ?? null);
  if (pic) pictures.set(item.id, { season: season(), buffer: pic.attachment });
}

function remember(row) {
  const it = toItem(row);
  CUSTOM.set(it.id, it);
  render(it).catch((e) => console.warn('[housedrinks] picture', it.id, e.message));
  return it;
}

async function loadAll() {
  const r = await query('SELECT * FROM custom_drinks');
  for (const row of r.rows) remember(row);
  console.log(`[housedrinks] ${r.rowCount} loaded`);
}

// The drinks a café has on its menu now
const listFor = (guildId) => [...CUSTOM.values()].filter((d) => d.guildId === guildId && !d.deleted).sort((a, b) => a.dbId - b.dbId);

// The banner for an order ticket / DM (attachment name = <id>.png)
function bannerFile(id) {
  const p = pictures.get(id);
  if ((!p || p.season !== season()) && CUSTOM.get(id)?.recipe) render(CUSTOM.get(id)).catch(() => {}); // new season (or not drawn yet): redraw for next time
  if (p) return new AttachmentBuilder(p.buffer, { name: `${id}.png` });
  const f = file('drinks/bg.png'); f.setName(`${id}.png`); return f;
}

const bannerBuffer = (id) => pictures.get(id)?.buffer ?? null;

module.exports = { loadAll, remember, listFor, bannerFile, bannerBuffer, toItem, renderItem: render };
