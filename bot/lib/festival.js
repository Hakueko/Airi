// Seasonal festivals: a few weeks a year with their own drinks on every café's menu, a badge for having
// three of them, and a café goal (festival drinks served) that rewards everyone who helped.
const { query } = require('../db');
const { WORLD } = require('./world'); // v1.3: players, pets, badges… are global
const { CUSTOM } = require('./cafe');

// from/to are [month, day] (UTC, inclusive). A festival can run over New Year.
const FESTIVALS = {
  christmas: {
    name: 'Christmas', emoji: '🎄', from: [12, 1], to: [1, 6], badge: 'xmas', goal: 100,
    intro: 'The café is all lights and garlands. Christmas drinks are on every menu until 6 January!',
    drinks: [
      { key: 'gingerbread', name: 'Gingerbread Latte', emoji: '🍪', price: 20, recipe: { glass: 'mug', base: 'latte', layer: 'caramel', foam: 'whipped', topping: 'cookie' } },
      { key: 'peppermint', name: 'Peppermint Mocha', emoji: '🍬', price: 20, recipe: { glass: 'tall', base: 'chocolate', layer: 'latte', foam: 'whipped', topping: 'mint' } },
      { key: 'cocoa', name: 'Marshmallow Cocoa', emoji: '☃️', price: 15, recipe: { glass: 'mug', base: 'chocolate', foam: 'milkfoam', topping: 'marshmallows' } },
    ],
  },
  valentine: {
    name: 'Valentine\'s', emoji: '💝', from: [2, 7], to: [2, 15], badge: 'valentine', goal: 60,
    intro: 'Hearts in the latte art and pink in the cups. Treat someone with /order for!',
    drinks: [
      { key: 'kiss', name: 'Strawberry Kiss Mocha', emoji: '🍓', price: 20, recipe: { glass: 'tall', base: 'chocolate', layer: 'strawberry', foam: 'whipped', topping: 'berries' } },
      { key: 'heart', name: 'Heart Latte', emoji: '💗', price: 15, recipe: { glass: 'cappuccino', base: 'latte', foam: 'heart' } },
    ],
  },
  blossom: {
    name: 'Blossom', emoji: '🌸', from: [4, 1], to: [4, 30], badge: 'blossom', goal: 100,
    intro: 'The trees outside are pink. Blossom drinks are here all April!',
    drinks: [
      { key: 'sakura', name: 'Sakura Latte', emoji: '🌸', price: 20, recipe: { glass: 'tall', base: 'strawberry', layer: 'milk', foam: 'milkfoam', topping: 'sprinkles' } },
      { key: 'lavender', name: 'Lavender Honey Latte', emoji: '💜', price: 15, recipe: { glass: 'teacup', base: 'lavender', foam: 'milkfoam' } },
    ],
  },
  summer: {
    name: 'Summer', emoji: '🏖️', from: [7, 15], to: [8, 15], badge: 'summer', goal: 100,
    intro: 'It\'s hot out there! Ice-cold summer drinks are on the menu for a month.',
    drinks: [
      { key: 'mango', name: 'Mango Iced Tea', emoji: '🥭', price: 15, recipe: { glass: 'iced', base: 'mango', topping: 'berries' } },
      { key: 'lagoon', name: 'Blue Lagoon Cooler', emoji: '🌊', price: 20, recipe: { glass: 'jar', base: 'blue', layer: 'milk', foam: 'coldfoam', topping: 'mint' } },
    ],
  },
  halloween: {
    name: 'Halloween', emoji: '🎃', from: [10, 20], to: [11, 1], badge: 'spooky', goal: 80,
    intro: 'Something spooky is brewing… Halloween drinks are here until 1 November!',
    drinks: [
      { key: 'pumpkin', name: 'Pumpkin Spice Latte', emoji: '🎃', price: 20, recipe: { glass: 'mug', base: 'caramel', layer: 'latte', foam: 'whipped', topping: 'cinnamon' } },
      { key: 'brew', name: 'Witch\'s Brew', emoji: '🧪', price: 20, recipe: { glass: 'jar', base: 'berry', layer: 'lavender', foam: 'coldfoam', topping: 'anise' } },
    ],
  },
};
const PERSONAL = 3; // festival drinks for the badge
const REWARD = { credits: 30, cafeXp: 50 }; // when the café reaches the goal

const md = (d) => (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
// The festival on now, with a key that includes its year (christmas-2026 runs into January 2027)
function current(date = new Date()) {
  const now = md(date);
  for (const [id, f] of Object.entries(FESTIVALS)) {
    const a = f.from[0] * 100 + f.from[1]; const b = f.to[0] * 100 + f.to[1];
    const on = a <= b ? now >= a && now <= b : now >= a || now <= b;
    if (on) {
      const year = a > b && now <= b ? date.getUTCFullYear() - 1 : date.getUTCFullYear();
      const end = new Date(Date.UTC(year + (a > b ? 1 : 0), f.to[0] - 1, f.to[1], 23, 59));
      return { id, key: `${id}-${year}`, end, ...f, items: f.drinks.map((d) => CUSTOM.get(`f_${d.key}`)).filter(Boolean) };
    }
  }
  return null;
}

// Every festival drink is an item (ITEM['f_gingerbread']), even outside its festival, so old orders keep a name
function loadDrinks() {
  const house = require('./housedrinks');
  const { describe } = require('./drinkart');
  for (const [id, f] of Object.entries(FESTIVALS)) {
    for (const d of f.drinks) {
      const it = {
        id: `f_${d.key}`, name: d.name, emoji: d.emoji, price: d.price, type: 'drink', recipe: d.recipe,
        hot: describe(d.recipe).hot, festival: id, bg: `drinks/festival/${id}.png`, tags: [describe(d.recipe).hot ? 'hot' : 'cold', 'festive'],
      };
      // a pixel emoji like the rest of the menu, when bot/assets/menu/emoji has one (made with tools/emoji/festive_emoji.py)
      const key = `menu_${d.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}`;
      Object.defineProperty(it, 'uni', { value: d.emoji, enumerable: false });
      Object.defineProperty(it, 'emojiKey', { value: key, enumerable: false });
      Object.defineProperty(it, 'emoji', { get: () => require('./appemoji').get(key) ?? d.emoji, enumerable: true });
      CUSTOM.set(it.id, it);
      if (current()?.id === id) house.renderItem(it).catch((e) => console.warn('[festival] picture', it.id, e.message));
    }
  }
}
const isFestive = (itemId) => Boolean(CUSTOM.get(itemId)?.festival);

// After an order of a festival drink: personal count (badge) and the café goal. Returns lines to show.
async function counted(client, guildId, userId, itemId) {
  const f = current();
  const it = CUSTOM.get(itemId);
  if (!f || it?.festival !== f.id) return [];
  const badges = require('./badges');
  const lines = [];
  const me = await query(
    `INSERT INTO festival_people (guild_id, user_id, festival, drinks) VALUES ($1, $2, $3, 1)
     ON CONFLICT (guild_id, user_id, festival) DO UPDATE SET drinks = festival_people.drinks + 1 RETURNING drinks`, [guildId, userId, f.key]);
  if (me.rows[0].drinks === PERSONAL) {
    const b = await badges.award(guildId, userId, f.badge);
    if (b) lines.push(`${b.emoji} You earned the **${b.name}** badge!`);
  }
  const cafe = await query(
    `INSERT INTO festival_cafes (guild_id, festival, served) VALUES ($1, $2, 1)
     ON CONFLICT (guild_id, festival) DO UPDATE SET served = festival_cafes.served + 1 RETURNING served, done`, [guildId, f.key]);
  const { served } = cafe.rows[0];
  if (served >= f.goal) {
    const won = await query('UPDATE festival_cafes SET done = true WHERE guild_id = $1 AND festival = $2 AND NOT done RETURNING 1', [guildId, f.key]);
    if (won.rowCount) await goalReached(client, guildId, f);
  }
  return lines;
}

async function goalReached(client, guildId, f) {
  const badges = require('./badges');
  const people = (await query('SELECT user_id FROM festival_people WHERE guild_id = $1 AND festival = $2', [guildId, f.key])).rows.map((r) => r.user_id);
  for (const u of people) {
    await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ($1, $2, $3)
                 ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $3`, [WORLD, u, REWARD.credits]);
    await badges.award(guildId, u, 'festival_goal');
  }
  const levels = require('./cafelevel');
  const g = await levels.gain(guildId, REWARD.cafeXp, { served: false });
  await require('./cafelog').log(client, guildId, {
    content: `🎆 **${f.emoji} ${f.name} goal reached!** ${f.goal} festival drinks served. The **${people.length}** people who helped get **${REWARD.credits}** credits and the 🎆 Festival helper badge, and the café gets +${REWARD.cafeXp} XP!`,
    allowedMentions: { parse: [] },
    airi: `The café just reached its ${f.name} festival goal: ${f.goal} festival drinks served, and the ${people.length} regulars who helped get a reward.`,
  }).catch(() => {});
  if (g.up.length) await levels.announce(client, await require('./cafe').getCafe(guildId), g.up);
}

async function progress(guildId, userId) {
  const f = current();
  if (!f) return null;
  const [c, p] = await Promise.all([
    query('SELECT served, done FROM festival_cafes WHERE guild_id = $1 AND festival = $2', [guildId, f.key]),
    userId ? query('SELECT drinks FROM festival_people WHERE guild_id = $1 AND user_id = $2 AND festival = $3', [guildId, userId, f.key]) : null,
  ]);
  return { festival: f, served: c.rows[0]?.served ?? 0, done: c.rows[0]?.done ?? false, mine: p?.rows[0]?.drinks ?? 0, personal: PERSONAL };
}

// Once a day: tell open cafés a festival has started (once per festival)
async function announceStart(client) {
  const f = current();
  if (!f) return;
  const cafes = (await query('SELECT guild_id FROM cafes WHERE is_open')).rows;
  for (const { guild_id: g } of cafes) {
    if (!client.guilds.cache.has(g)) continue;
    const r = await query(
      `INSERT INTO festival_cafes (guild_id, festival, announced) VALUES ($1, $2, true)
       ON CONFLICT (guild_id, festival) DO UPDATE SET announced = true WHERE NOT festival_cafes.announced RETURNING 1`, [g, f.key]);
    if (!r.rowCount) continue;
    await require('./cafelog').log(client, g, {
      content: `${f.emoji} **The ${f.name} festival has started!** ${f.intro}\n-# ${f.items.map((i) => `${i.emoji} ${i.name}`).join(' · ')} · see **/world festival**`,
      allowedMentions: { parse: [] },
      airi: `The ${f.name} festival just started in your café. Festival drinks: ${f.items.map((i) => i.name).join(', ')}.`,
    }).catch(() => {});
  }
}

module.exports = { FESTIVALS, PERSONAL, REWARD, current, loadDrinks, isFestive, counted, progress, announceStart };
