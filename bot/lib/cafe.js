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
  // v1.3: 21 more drinks and 9 more sweets
  { id: 'FlatWhite', name: 'Flat White', price: 15, type: 'drink', emoji: '🤍' },
  { id: 'Cappuccino', name: 'Cappuccino', price: 15, type: 'drink', emoji: '☕' },
  { id: 'Americano', name: 'Americano', price: 10, type: 'drink', emoji: '🫖' },
  { id: 'Espresso', name: 'Espresso', price: 10, type: 'drink', emoji: '⚫' },
  { id: 'CafeMocha', name: 'Café Mocha', price: 20, type: 'drink', emoji: '🍫' },
  { id: 'IcedLatte', name: 'Iced Latte', price: 15, type: 'drink', emoji: '🧋' },
  { id: 'IcedMatchaLatte', name: 'Iced Matcha Latte', price: 20, type: 'drink', emoji: '🍵' },
  { id: 'LavenderLatte', name: 'Lavender Latte', price: 20, type: 'drink', emoji: '💜' },
  { id: 'HoneyOatLatte', name: 'Honey Oat Latte', price: 20, type: 'drink', emoji: '🍯' },
  { id: 'PumpkinSpiceLatte', name: 'Pumpkin Spice Latte', price: 25, type: 'drink', emoji: '🎃' },
  { id: 'Cortado', name: 'Cortado', price: 15, type: 'drink', emoji: '🥛' },
  { id: 'Affogato', name: 'Affogato', price: 20, type: 'drink', emoji: '🍨' },
  { id: 'SaltedCaramelLatte', name: 'Salted Caramel Latte', price: 20, type: 'drink', emoji: '🧂' },
  { id: 'RoseLatte', name: 'Rose Latte', price: 20, type: 'drink', emoji: '🌹' },
  { id: 'StrawberryMilk', name: 'Strawberry Milk', price: 15, type: 'drink', emoji: '🍓' },
  { id: 'EarlGrey', name: 'Earl Grey Tea', price: 10, type: 'drink', emoji: '🫖' },
  { id: 'HojichaLatte', name: 'Hojicha Latte', price: 20, type: 'drink', emoji: '🍂' },
  { id: 'BlueLemonade', name: 'Butterfly Pea Lemonade', price: 15, type: 'drink', emoji: '🦋' },
  { id: 'CaramelColdFoam', name: 'Caramel Cold Foam Brew', price: 20, type: 'drink', emoji: '🧊' },
  { id: 'GoldenMilk', name: 'Golden Milk', price: 15, type: 'drink', emoji: '🌕' },
  { id: 'VietIcedCoffee', name: 'Vietnamese Iced Coffee', price: 15, type: 'drink', emoji: '🇻🇳' },
  { id: 'StrawberryShortcake', name: 'Strawberry Shortcake', price: 25, type: 'sweet', emoji: '🍰' },
  { id: 'MatchaRollCake', name: 'Matcha Roll Cake', price: 20, type: 'sweet', emoji: '🍥' },
  { id: 'PainAuChocolat', name: 'Pain au Chocolat', price: 15, type: 'sweet', emoji: '🥖' },
  { id: 'BananaBread', name: 'Banana Bread', price: 10, type: 'sweet', emoji: '🍌' },
  { id: 'Macarons', name: 'Macarons', price: 20, type: 'sweet', emoji: '🌈' },
  { id: 'Tiramisu', name: 'Tiramisu', price: 25, type: 'sweet', emoji: '🍮' },
  { id: 'Cheesecake', name: 'Berry Cheesecake', price: 20, type: 'sweet', emoji: '🫐' },
  { id: 'Madeleines', name: 'Madeleines', price: 10, type: 'sweet', emoji: '🐚' },
  { id: 'LemonTart', name: 'Lemon Tart', price: 15, type: 'sweet', emoji: '🍋' },
  { id: 'CroissantTwist', name: 'Croissant Twist', price: 10, type: 'sweet', emoji: '🥐' },
  { id: 'Donuts', name: 'Glazed Donuts', price: 10, type: 'sweet', emoji: '🍩' },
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
  FlatWhite: ['hot', 'coffee', 'milky', 'strong'], Cappuccino: ['hot', 'coffee', 'foamy', 'milky'], Americano: ['hot', 'coffee', 'strong'],
  Espresso: ['hot', 'coffee', 'strong'], CafeMocha: ['hot', 'coffee', 'chocolate', 'creamy'], IcedLatte: ['cold', 'coffee', 'milky'],
  IcedMatchaLatte: ['cold', 'tea', 'green', 'milky'], LavenderLatte: ['hot', 'coffee', 'floral', 'milky'], HoneyOatLatte: ['hot', 'coffee', 'sweet', 'milky'],
  PumpkinSpiceLatte: ['hot', 'coffee', 'spiced', 'cinnamon', 'creamy'], Cortado: ['hot', 'coffee', 'strong', 'milky'], Affogato: ['cold', 'coffee', 'vanilla', 'creamy'],
  SaltedCaramelLatte: ['hot', 'coffee', 'caramel', 'creamy'], RoseLatte: ['hot', 'coffee', 'floral', 'milky'], StrawberryMilk: ['cold', 'fruity', 'creamy', 'milky'],
  EarlGrey: ['hot', 'tea', 'citrus'], HojichaLatte: ['hot', 'tea', 'nutty', 'milky'], BlueLemonade: ['cold', 'tea', 'citrus', 'fruity'],
  CaramelColdFoam: ['cold', 'coffee', 'caramel', 'creamy', 'strong'], GoldenMilk: ['hot', 'spiced', 'cinnamon', 'milky'], VietIcedCoffee: ['cold', 'coffee', 'strong', 'sweet'],
  StrawberryShortcake: ['baked', 'fruity', 'creamy'], MatchaRollCake: ['baked', 'green', 'creamy'], PainAuChocolat: ['baked', 'chocolate', 'warm'],
  BananaBread: ['baked', 'fruity', 'warm'], Macarons: ['baked', 'fruity', 'nutty'], Tiramisu: ['coffee', 'creamy', 'chocolate'],
  Cheesecake: ['baked', 'creamy', 'fruity'], Madeleines: ['baked', 'warm', 'citrus'], LemonTart: ['baked', 'citrus', 'fruity'], CroissantTwist: ['baked', 'warm', 'chocolate'], Donuts: ['baked', 'sweet', 'chocolate'],
};
for (const it of ITEMS) it.tags = TAGS[it.id] ?? [];
// v1.3.2: every menu item has its own pixel emoji (bot/assets/menu/emoji, uploaded by Airi as her app emoji, see
// lib/appemoji.js). item.emoji is that custom emoji once it's uploaded, else the plain one; item.uni is always the
// plain one (for places that can't show custom emoji: the café Activity, pictures, slash command choices).
const menuSlug = (name) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
for (const it of ITEMS) {
  const uni = it.emoji; const key = `menu_${menuSlug(it.name)}`;
  Object.defineProperty(it, 'uni', { value: uni, enumerable: false });
  Object.defineProperty(it, 'emojiKey', { value: key, enumerable: false });
  Object.defineProperty(it, 'emoji', { get: () => require('./appemoji').get(key) ?? uni, enumerable: true });
}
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
const getClient = () => clientRef;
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
  winter: { name: 'Winter', emoji: '❄️', menu: ['SpicedHotChocolate', 'ChaiTeaLatte', 'HazelnutMocha', 'GoldenMilk', 'CafeMocha', 'CinnamonRolls', 'ChocolateBrownie', 'AlmondCroissant', 'Madeleines', 'CroissantTwist'] },
  spring: { name: 'Spring', emoji: '🌸', menu: ['MatchaLatte', 'RaspberryWhiteMocha', 'CoconutMilkLatte', 'RoseLatte', 'LavenderLatte', 'LemonPoppyseedLoaf', 'Scones', 'BlueberryMuffins', 'MatchaRollCake', 'StrawberryShortcake', 'LemonTart'] },
  summer: { name: 'Summer', emoji: '☀️', menu: ['ColdBrewCoffee', 'VanillaBeanFrappuccino', 'CoconutMilkLatte', 'IcedLatte', 'BlueLemonade', 'StrawberryMilk', 'LemonPoppyseedLoaf', 'BlueberryMuffins', 'ChocolateChipCookies', 'Donuts', 'LemonTart'] },
  autumn: { name: 'Autumn', emoji: '🍂', menu: ['ChaiTeaLatte', 'CaramelMacchiato', 'HazelnutMocha', 'PumpkinSpiceLatte', 'HojichaLatte', 'AppleTurnovers', 'CinnamonRolls', 'CheeseDanish', 'BananaBread', 'CroissantTwist'] },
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
const closedText = '☕ The Coffee Shop isn\'t open in this server yet. An admin can open it with **/cafe open**.';

module.exports = {
  getClient,
  setClient,
  ITEMS, ITEM, CUSTOM, stepsFor, FRESH_HOURS, TRAY_MAX, SPLIT, RECIPES, getCafe, saveCafe, getWallet, closedText,
  dailySpecial, priceFor, season, SEASON, itemBanner,
};

// Lab drinks register themselves as items (ITEM['l_dirtychai']); load them with the menu
require('./lab');
