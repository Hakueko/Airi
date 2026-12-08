const { query } = require('../db');

// The menu. id never changes (it's saved in the database); name and price can.
const ITEMS = [
  { id: 'CoconutMilkLatte', name: 'Coconut Milk Latte', price: 2, type: 'drink', emoji: '🥥' },
  { id: 'RaspberryWhiteMocha', name: 'Raspberry White Mocha', price: 3, type: 'drink', emoji: '🍓' },
  { id: 'CaramelMacchiato', name: 'Caramel Macchiato', price: 3, type: 'drink', emoji: '🍮' },
  { id: 'ChaiTeaLatte', name: 'Chai Tea Latte', price: 4, type: 'drink', emoji: '🫖' },
  { id: 'ColdBrewCoffee', name: 'Cold Brew Coffee', price: 1, type: 'drink', emoji: '🧊' },
  { id: 'HazelnutMocha', name: 'Hazelnut Mocha', price: 3, type: 'drink', emoji: '🌰' },
  { id: 'MatchaLatte', name: 'Matcha Latte', price: 3, type: 'drink', emoji: '🍵' },
  { id: 'SpicedHotChocolate', name: 'Spiced Hot Chocolate', price: 5, type: 'drink', emoji: '🍫' },
  { id: 'VanillaBeanFrappuccino', name: 'Vanilla Bean Frappuccino', price: 2, type: 'drink', emoji: '🥤' },
  { id: 'BlueberryMuffins', name: 'Blueberry Muffin', price: 3, type: 'sweet', emoji: '🫐' },
  { id: 'AppleTurnovers', name: 'Apple Turnover', price: 2, type: 'sweet', emoji: '🍎' },
  { id: 'ChocolateBrownie', name: 'Chocolate Brownie', price: 4, type: 'sweet', emoji: '🟫' },
  { id: 'Scones', name: 'Scones', price: 1, type: 'sweet', emoji: '🥯' },
  { id: 'ChocolateChipCookies', name: 'Chocolate Chip Cookies', price: 1, type: 'sweet', emoji: '🍪' },
  { id: 'CheeseDanish', name: 'Cheese Danish', price: 6, type: 'sweet', emoji: '🧀' },
  { id: 'CinnamonRolls', name: 'Cinnamon Roll', price: 3, type: 'sweet', emoji: '🌀' },
  { id: 'AlmondCroissant', name: 'Almond Croissant', price: 3, type: 'sweet', emoji: '🥐' },
  { id: 'LemonPoppyseedLoaf', name: 'Lemon Poppyseed Loaf', price: 2, type: 'sweet', emoji: '🍋' },
];
const ITEM = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

async function getCafe(guildId) {
  const r = await query('SELECT * FROM cafes WHERE guild_id = $1', [guildId]);
  return r.rows[0] ?? { guild_id: guildId, welcome_gift: 50, is_open: false };
}

async function saveCafe(guildId, patch) {
  const keys = Object.keys(patch);
  const cols = ['guild_id', ...keys];
  const vals = [guildId, ...keys.map((k) => patch[k])];
  await query(
    `INSERT INTO cafes (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')})
     ON CONFLICT (guild_id) DO UPDATE SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')}`,
    vals,
  );
  return getCafe(guildId);
}

async function getWallet(guildId, userId) {
  const r = await query('SELECT * FROM wallets WHERE guild_id = $1 AND user_id = $2', [guildId, userId]);
  return r.rows[0] ?? { guild_id: guildId, user_id: userId, credits: 0, sold: 0, welcomed: false };
}

// Message for café commands when the café isn't open yet
const closedText = '☕ The Coffee Shop isn\'t open in this server yet. An admin can open it with **/start**.';

module.exports = { ITEMS, ITEM, getCafe, saveCafe, getWallet, closedText };
