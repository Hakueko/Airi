// Café levels: every served order gives the café XP; each level unlocks something for the whole server.
const { query } = require('../db');

const XP = { perfectBonus: 5 }; // an order gives its price in XP (+5 for a perfect brew)
const need = (level) => level * 100; // level n -> n+1

// What each level unlocks (shown in /cafe and announced on level up)
const UNLOCKS = {
  2: { text: '🍽️ Trays hold **4** items', trayMax: 4 },
  3: { text: '🎨 **Custom drink #1**: design it with **/house-drinks**', customDrinks: 1 },
  4: { text: '☕ Drinks stay warm **30 minutes** longer', drinkBonusMin: 30 },
  5: { text: '🔥 Rush hours last **20 minutes**', rushMinutes: 20 },
  6: { text: '🎨 **Custom drink #2**', customDrinks: 2 },
  7: { text: '🧁 Sweets stay fresh **2 hours** longer', sweetBonusMin: 120 },
  8: { text: '🍽️ Trays hold **5** items', trayMax: 5 },
  9: { text: '🎉 Café parties cost **less** from the till', partyCost: 75 },
  10: { text: '🎨 **Custom drink #3**', customDrinks: 3 },
  12: { text: '🔥 Rush hours last **25 minutes**', rushMinutes: 25 },
  15: { text: '🎨 **Custom drink #4**', customDrinks: 4 },
  20: { text: '🎨 **Custom drink #5**', customDrinks: 5 },
};

const BASE = { trayMax: 3, customDrinks: 0, drinkBonusMin: 0, sweetBonusMin: 0, rushMinutes: 15, partyCost: 100 };

// Everything a café of this level has unlocked
function perks(level = 1) {
  const p = { ...BASE };
  for (const [lv, u] of Object.entries(UNLOCKS)) {
    if (Number(lv) > level) continue;
    for (const [k, v] of Object.entries(u)) if (k !== 'text') p[k] = v;
  }
  return p;
}

function nextUnlock(level = 1) {
  const lv = Object.keys(UNLOCKS).map(Number).find((n) => n > level);
  return lv ? { level: lv, ...UNLOCKS[lv] } : null;
}

// Adds XP after an order; returns { level, up: [levels reached] }
async function gain(guildId, amount, { served = true } = {}) {
  const r = await query(
    `UPDATE cafes SET xp = xp + $2, served = served + ${served ? 1 : 0} WHERE guild_id = $1 RETURNING xp, level`, [guildId, amount]);
  if (!r.rowCount) return { level: 1, up: [] };
  let { xp, level } = r.rows[0];
  const start = level;
  while (xp >= need(level)) { xp -= need(level); level += 1; }
  if (level === start) return { level, up: [] };
  // Only one copy moves the level (in case two orders finish at once)
  const ok = await query('UPDATE cafes SET xp = $2, level = $3 WHERE guild_id = $1 AND level = $4', [guildId, xp, level, start]);
  if (!ok.rowCount) return { level: start, up: [] };
  return { level, up: Array.from({ length: level - start }, (_, i) => start + i + 1) };
}

// Small café-wide line when the café grows
async function announce(client, cafe, up) {
  if (!up.length || !cafe.channel_id) return;
  const ch = await require('./cafelog').logChannel(client, cafe.guild_id);
  if (!ch) return;
  const lv = up[up.length - 1];
  const got = up.filter((l) => UNLOCKS[l]).map((l) => UNLOCKS[l].text);
  await require('./cafelog').log(client, cafe.guild_id, {
    content: [`🎉 **${cafe.name ?? 'The café'}** grew to **level ${lv}**! Thank you for every cup ☕`, ...got.map((t) => `-# Unlocked: ${t}`)].join('\n'),
    allowedMentions: { parse: [] },
    airi: `Your café just grew to level ${lv}${got.length ? ` and unlocked: ${got.join('; ')}` : ''}.`,
  }).catch(() => {});
}

// How long something stays fresh in a café of this level (ms)
function freshMs(cafe, type) {
  const { FRESH_HOURS } = require('./cafe');
  const p = perks(cafe?.level);
  return FRESH_HOURS[type] * 3600e3 + (type === 'drink' ? p.drinkBonusMin : p.sweetBonusMin) * 60e3;
}

module.exports = { freshMs, XP, UNLOCKS, need, perks, nextUnlock, gain, announce };
