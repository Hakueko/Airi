const { query } = require('../db');
const { WORLD } = require('./world'); // v1.3: players, pets, badges… are global

// The menu. id never changes (it's saved in the database); name and price can.
const ITEMS = [
  { id: 'CoconutMilkLatte', name: 'Coconut Milk Latte', price: 10, type: 'drink', emoji: '🥥' },
  { id: 'RaspberryWhiteMocha', name: 'Raspberry White Mocha', price: 15, type: 'drink', emoji: '🍓' },
  { id: 'CaramelMacchiato', name: 'Caramel Macchiato', price: 15, type: 'drink', emoji: '🍮' },
  { id: 'ChaiTeaLatte', name: 'Chai Tea Latte', price: 20, type: 'drink', emoji: '🫖' },
  { id: 'ColdBrewCoffee', name: 'Cold Brew Coffee', price: 5, type: 'drink', emoji: '🧊' },
  { id: 'HazelnutMocha', name: 'Hazelnut Mocha', price: 15, type: 'drink', emoji: '🌰' },
  { id: 'MatchaLatte', name: 'Matcha Latte', price: 15, type: 'drink', emoji: '🍵' },
  { id: 'SpicedHotChocolate', name: 'Spiced Hot Chocolate', price: 25, type: 'drink', emoji: '🍫' },
  { id: 'VanillaBeanFrappuccino', name: 'Vanilla Bean Frappuccino', price: 10, type: 'drink', emoji: '🥤' },
  { id: 'BlueberryMuffins', name: 'Blueberry Muffin', price: 15, type: 'sweet', emoji: '🫐' },
  { id: 'AppleTurnovers', name: 'Apple Turnover', price: 10, type: 'sweet', emoji: '🍎' },
  { id: 'ChocolateBrownie', name: 'Chocolate Brownie', price: 20, type: 'sweet', emoji: '🟫' },
  { id: 'Scones', name: 'Scones', price: 5, type: 'sweet', emoji: '🥯' },
  { id: 'ChocolateChipCookies', name: 'Chocolate Chip Cookies', price: 5, type: 'sweet', emoji: '🍪' },
  { id: 'CheeseDanish', name: 'Cheese Danish', price: 30, type: 'sweet', emoji: '🧀' },
  { id: 'CinnamonRolls', name: 'Cinnamon Roll', price: 15, type: 'sweet', emoji: '🌀' },
  { id: 'AlmondCroissant', name: 'Almond Croissant', price: 15, type: 'sweet', emoji: '🥐' },
  { id: 'LemonPoppyseedLoaf', name: 'Lemon Poppyseed Loaf', price: 10, type: 'sweet', emoji: '🍋' },
];
// What each item is like (guest requests ask for these)
const TAGS = {
  CoconutMilkLatte: ['hot', 'coffee', 'creamy', 'milky'], RaspberryWhiteMocha: ['hot', 'coffee', 'fruity', 'chocolate', 'creamy'],
  CaramelMacchiato: ['hot', 'coffee', 'caramel', 'creamy'], ChaiTeaLatte: ['hot', 'tea', 'cinnamon', 'spiced', 'milky'],
  ColdBrewCoffee: ['cold', 'coffee', 'strong'], HazelnutMocha: ['hot', 'coffee', 'chocolate', 'nutty'], MatchaLatte: ['hot', 'tea', 'green', 'milky'],
  SpicedHotChocolate: ['hot', 'chocolate', 'spiced', 'cinnamon', 'creamy'], VanillaBeanFrappuccino: ['cold', 'creamy', 'vanilla'],
  BlueberryMuffins: ['baked', 'fruity'], AppleTurnovers: ['baked', 'fruity', 'warm'], ChocolateBrownie: ['baked', 'chocolate'],
  Scones: ['baked', 'warm'], ChocolateChipCookies: ['baked', 'chocolate'], CheeseDanish: ['baked', 'creamy'],
  CinnamonRolls: ['baked', 'cinnamon', 'warm', 'spiced'], AlmondCroissant: ['baked', 'nutty'], LemonPoppyseedLoaf: ['baked', 'fruity', 'citrus'],
};
for (const it of ITEMS) it.tags = TAGS[it.id] ?? [];
const BASE_ITEM = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

// House drinks (custom drinks a café designed, ids like "c12"). Filled by lib/housedrinks.js.
// Deleted ones stay here so old orders and tray items still have a name.
const CUSTOM = new Map();
// ITEM[id] works for both the menu and house drinks
const ITEM = new Proxy(BASE_ITEM, { get: (t, k) => t[k] ?? CUSTOM.get(k) });

// How long things stay fresh, how many you can hold, and how a sale is split
const FRESH_HOURS = { drink: 2, sweet: 6 };
const TRAY_MAX = 3;
const SPLIT = { barista: 0.5, perfectBonus: 5 }; // the rest goes to the café till

// Brewing steps for the mini-game
const RECIPES = {
  drink: [
    { id: 'grind', label: 'Grind', emoji: '⚙️' },
    { id: 'tamp', label: 'Tamp', emoji: '🔨' },
    { id: 'shot', label: 'Pull shot', emoji: '☕' },
    { id: 'milk', label: 'Steam milk', emoji: '🥛' },
    { id: 'art', label: 'Latte art', emoji: '🎨' },
  ],
  sweet: [
    { id: 'pick', label: 'Pick from case', emoji: '🧺' },
    { id: 'warm', label: 'Warm up', emoji: '🔥' },
    { id: 'plate', label: 'Plate it', emoji: '🍽️' },
    { id: 'garnish', label: 'Garnish', emoji: '🌿' },
    { id: 'serve', label: 'Add a napkin', emoji: '🧻' },
  ],
};

// Brewing steps: house drinks follow their own recipe (glass → drink → layer → foam → topping)
function stepsFor(item) {
  if (!item?.recipe) return RECIPES[item?.type ?? 'drink'];
  const { describe } = require('./drinkart');
  return describe(item.recipe).steps;
}

// v1.3: every server has a café. Without one yet, a pop-up café opens by itself (run by Airi, named after the
// server) until an admin opens the real one with /cafe open; closing a café turns it back into a pop-up.
let clientRef = null;
const setClient = (c) => { clientRef = c; };
async function getCafe(guildId) {
  const r = await query('SELECT * FROM cafes WHERE guild_id = $1', [guildId]);
  if (r.rows[0]) return r.rows[0];
  const g = clientRef?.guilds.cache.get(guildId);
  // not a server Airi is in (installed on someone's account, or a DM): no café to make
  if (!guildId || guildId === WORLD || (clientRef && !g)) return { guild_id: guildId, name: 'the Airi world', welcome_gift: 50, is_open: true, popup: true, virtual: true };
  const name = `${(g?.name ?? 'The pop-up').replace(/\s*(café|cafe)$/i, '').slice(0, 40)} Café`;
  const made = await query(`INSERT INTO cafes (guild_id, name, is_open, popup, opened_at) VALUES ($1, $2, true, true, now())
    ON CONFLICT (guild_id) DO NOTHING RETURNING *`, [guildId, name]);
  return made.rows[0] ?? (await query('SELECT * FROM cafes WHERE guild_id = $1', [guildId])).rows[0];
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
  const r = await query('SELECT * FROM wallets WHERE guild_id = $1 AND user_id = $2', [WORLD, userId]);
  return r.rows[0] ?? { guild_id: guildId, user_id: userId, credits: 0, sold: 0, welcomed: false };
}

// Today's special: one item per server per day (UTC), 20% off
const SPECIAL_OFF = 0.8;
// Seasons (northern hemisphere): the window in the banners and the seasonal menu follow them
function season(date = new Date()) {
  const m = date.getUTCMonth();
  return m === 11 || m < 2 ? 'winter' : m < 5 ? 'spring' : m < 8 ? 'summer' : 'autumn';
}
const SEASON = {
  winter: { name: 'Winter', emoji: '❄️', menu: ['SpicedHotChocolate', 'ChaiTeaLatte', 'HazelnutMocha', 'CinnamonRolls', 'ChocolateBrownie', 'AlmondCroissant'] },
  spring: { name: 'Spring', emoji: '🌸', menu: ['MatchaLatte', 'RaspberryWhiteMocha', 'CoconutMilkLatte', 'LemonPoppyseedLoaf', 'Scones', 'BlueberryMuffins'] },
  summer: { name: 'Summer', emoji: '☀️', menu: ['ColdBrewCoffee', 'VanillaBeanFrappuccino', 'CoconutMilkLatte', 'LemonPoppyseedLoaf', 'BlueberryMuffins', 'ChocolateChipCookies'] },
  autumn: { name: 'Autumn', emoji: '🍂', menu: ['ChaiTeaLatte', 'CaramelMacchiato', 'HazelnutMocha', 'AppleTurnovers', 'CinnamonRolls', 'CheeseDanish'] },
};
// Item banner with the current season outside the window (winter ones live in items/)
const itemBanner = (id, date = new Date()) => (season(date) === 'winter' ? `items/${id}.png` : `items/${season(date)}/${id}.png`);

// The daily special comes from the seasonal menu
function dailySpecial(guildId, date = new Date()) {
  const picked = require('./pantry').specialFor(guildId, date); // something about to expire, picked in the morning
  if (picked && ITEM[picked]) return picked;
  const key = `${guildId}:${date.toISOString().slice(0, 10)}`;
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const pool = SEASON[season(date)].menu;
  return pool[h % pool.length];
}
const priceFor = (item, guildId) => (item.id === dailySpecial(guildId) ? Math.max(1, Math.round(item.price * SPECIAL_OFF)) : item.price);

// Message for café commands when the café isn't open yet
const closedText = '☕ The Coffee Shop isn\'t open in this server yet. An admin can open it with **/start**.';

module.exports = {
  setClient,
  ITEMS, ITEM, CUSTOM, stepsFor, FRESH_HOURS, TRAY_MAX, SPLIT, RECIPES, getCafe, saveCafe, getWallet, closedText,
  dailySpecial, priceFor, season, SEASON, itemBanner,
};

// Lab drinks register themselves as items (ITEM['l_dirtychai']); load them with the menu
require('./lab');
