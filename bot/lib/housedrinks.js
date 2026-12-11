// House drinks: load them, keep them in memory (ITEM["c12"] works everywhere), and keep a picture of each.
const { AttachmentBuilder } = require('discord.js');
const { query } = require('../db');
const { CUSTOM, season } = require('./cafe');
const { clean, describe, drinkCard } = require('./drinkart');
const { file } = require('./assets');

const pictures = new Map(); // id -> { season, buffer }

function toItem(row) {
  const recipe = clean(row.recipe);
  return {
    id: `c${row.id}`, dbId: row.id, guildId: row.guild_id, name: row.name, emoji: row.emoji || '☕', price: row.price,
    type: 'drink', recipe, hot: describe(recipe).hot, deleted: Boolean(row.deleted_at), custom: true,
  };
}

async function render(item) {
  const pic = await drinkCard(item.recipe, item.name, `${item.id}.png`);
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
  if (p && p.season !== season()) render(CUSTOM.get(id)).catch(() => {}); // new season: redraw for next time
  if (p) return new AttachmentBuilder(p.buffer, { name: `${id}.png` });
  const f = file('drinks/bg.png'); f.setName(`${id}.png`); return f;
}

module.exports = { loadAll, remember, listFor, bannerFile, toItem };
