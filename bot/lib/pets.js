const { query } = require('../db');
const { emoji } = require('../config');

// The four café pets. Pets only eat sweets (no coffee for pets!)
const PETS = {
  brownwestie: { name: 'Brown Westie', emoji: emoji.westieBrown, fav: 'ChocolateBrownie', kind: 'pup' },
  whitewestie: { name: 'White Westie', emoji: emoji.westieWhite, fav: 'Scones', kind: 'pup' },
  orangekitty: { name: 'Orange Kitty', emoji: emoji.kittyOrange, fav: 'CinnamonRolls', kind: 'kitty' },
  bluekitty: { name: 'Blue Kitty', emoji: emoji.kittyBlue, fav: 'BlueberryMuffins', kind: 'kitty' },
};

const CARE = {
  start: 70, perHour: 1, feedCooldownMin: 60,
  happyBase: 15, favBonus: 15, // + the sweet's price
  xpBase: 10, // + the sweet's price, doubled for the favourite
  xpPerLevel: 50, // level n -> n+1 needs n * 50 XP
};

// Happiness right now (it slowly drops since the last time it was set)
function happinessNow(p) {
  const hours = (Date.now() - new Date(p.happy_at).getTime()) / 3600e3;
  return Math.max(0, Math.min(100, Math.round(p.happiness - hours * CARE.perHour)));
}

function mood(h) {
  if (h >= 80) return { label: 'Overjoyed', emoji: '🥰' };
  if (h >= 50) return { label: 'Happy', emoji: '😊' };
  if (h >= 25) return { label: 'Hungry', emoji: '🥺' };
  return { label: 'Sad', emoji: '😢' };
}

async function getPet(guildId, userId) {
  return (await query('SELECT * FROM pets WHERE guild_id = $1 AND user_id = $2', [guildId, userId])).rows[0] ?? null;
}

module.exports = { PETS, CARE, happinessNow, mood, getPet };
