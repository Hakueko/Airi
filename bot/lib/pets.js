const { query } = require('../db');
const { WORLD } = require('./world'); // v1.3: players, pets, badges… are global
const { emoji } = require('../config');

// The café pets (drawn in tools/banners/pets.py). Pets only eat sweets (no coffee for pets!)
const PETS = {
  gingercat: { name: 'Ginger Cat', fav: 'CinnamonRolls', kind: 'kitty' },
  blackcat: { name: 'Midnight Cat', fav: 'ChocolateBrownie', kind: 'kitty' },
  corgi: { name: 'Corgi', fav: 'CheeseDanish', kind: 'pup' },
  shiba: { name: 'Shiba', fav: 'AlmondCroissant', kind: 'pup' },
  bunny: { name: 'Bunny', fav: 'AppleTurnovers', kind: 'bunny' },
  hamster: { name: 'Hamster', fav: 'ChocolateChipCookies', kind: 'hamster' },
  redpanda: { name: 'Red Panda', fav: 'BlueberryMuffins', kind: 'red panda' },
  hedgehog: { name: 'Hedgehog', fav: 'LemonPoppyseedLoaf', kind: 'hedgehog' },
  duckling: { name: 'Duckling', fav: 'Scones', kind: 'duckling' },
  // v1.3: eleven more, adopted for credits (the first nine stay free)
  fox: { name: 'Fox', fav: 'Madeleines', kind: 'fox', price: 300, uni: '🦊' },
  frog: { name: 'Frog', fav: 'MatchaRollCake', kind: 'frog', price: 300, uni: '🐸' },
  lamb: { name: 'Lamb', fav: 'StrawberryShortcake', kind: 'lamb', price: 300, uni: '🐑' },
  penguin: { name: 'Penguin', fav: 'Donuts', kind: 'penguin', price: 500, uni: '🐧' },
  otter: { name: 'Otter', fav: 'BananaBread', kind: 'otter', price: 500, uni: '🦦' },
  raccoon: { name: 'Raccoon', fav: 'PainAuChocolat', kind: 'raccoon', price: 500, uni: '🦝' },
  koala: { name: 'Koala', fav: 'Cheesecake', kind: 'koala', price: 800, uni: '🐨' },
  owl: { name: 'Owl', fav: 'Tiramisu', kind: 'owl', price: 800, uni: '🦉' },
  panda: { name: 'Panda', fav: 'Macarons', kind: 'panda', price: 1000, uni: '🐼' },
  capybara: { name: 'Capybara', fav: 'BananaBread', kind: 'capybara', price: 1200, uni: '🦫' },
  axolotl: { name: 'Axolotl', fav: 'Macarons', kind: 'axolotl', price: 1500, uni: '🩷' },
};
// The emoji: the hand-made ones in config, or the ones Airi uploaded for the new pets (lib/appemoji.js)
for (const [id, p] of Object.entries(PETS)) {
  Object.defineProperty(p, 'emoji', { get: () => emoji.pets[id] ?? require('./appemoji').get(`pet_${id}`) ?? p.uni ?? '🐾', enumerable: true });
}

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
  return (await query('SELECT * FROM pets WHERE guild_id = $1 AND user_id = $2', [WORLD, userId])).rows[0] ?? null;
}

module.exports = { PETS, CARE, happinessNow, mood, getPet };
