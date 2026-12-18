// Café decorations (bought with the till) and personal mugs, laid over the order banners.
// Sprites live in bot/assets/decor and bot/assets/mugs (drawn by tools/banners/decor.py), positions are in cells.
const path = require('node:path');
const { WORLD } = require('./world'); // v1.3: players, pets, badges… are global
const { query } = require('../db');
const { boardCard } = require('./boardcard');
const { itemBanner } = require('./cafe');
const { file } = require('./assets');

const DECOR = {
  books: { name: 'Stack of books', emoji: '📚', price: 120, banner: [380, 98] },
  garland: { name: 'Flower garland', emoji: '🌸', price: 180, banner: [24, 16], tall: [24, 77] },
  frame: { name: 'Little painting', emoji: '🖼️', price: 220, banner: [250, 30], tall: [10, 12] },
  plant: { name: 'Hanging plant', emoji: '🪴', price: 260, banner: [0, 0], tall: [182, 0] },
  lamp: { name: 'Pendant lamp', emoji: '💡', price: 320, banner: [132, 0], tall: [100, 0] },
  cat: { name: 'Sleepy café cat', emoji: '🐈', price: 400, banner: [64, 100] },
};
const ORDER = Object.keys(DECOR);

const MUG = {
  colors: { cream: 'Cream', rose: 'Rose', sky: 'Sky blue', mint: 'Mint', butter: 'Butter yellow', lilac: 'Lilac', cocoa: 'Cocoa', night: 'Night blue' },
  patterns: { plain: 'Plain', stripes: 'Stripes', dots: 'Dots', heart: 'Heart', star: 'Star', paw: 'Paw print' },
  unlock: 25, // served orders
  spot: [104, 102],
};

// Draws the café's decorations for a scene ('banner' 1000×400, 'tall' 1000×550)
async function drawDecor(b, decor = [], scene = 'banner') {
  for (const id of ORDER) {
    if (!decor.includes(id)) continue;
    const at = DECOR[id][scene];
    if (at) await b.image(`decor/${id}.png`, at[0], at[1]);
  }
}

async function drawMug(b, mug) {
  if (!mug?.color || !MUG.colors[mug.color]) return;
  await b.image(`mugs/body_${mug.color}.png`, MUG.spot[0], MUG.spot[1]);
  if (mug.pattern && mug.pattern !== 'plain' && MUG.patterns[mug.pattern]) await b.image(`mugs/pat_${mug.pattern}.png`, MUG.spot[0], MUG.spot[1]);
}

/**
 * The banner for an order: the item (or house drink), plus the café's decorations and the guest's mug.
 * Plain file when there's nothing to add (fast).
 */
async function itemPicture(guildId, itemId, guestId) {
  const name = `${itemId}.png`;
  const custom = Boolean(require('./cafe').ITEM[itemId]?.recipe); // house and festival drinks are drawn by drinkart
  const [cafe, w] = await Promise.all([
    query('SELECT decor FROM cafes WHERE guild_id = $1', [guildId]).then((r) => r.rows[0]),
    guestId ? query('SELECT mug FROM wallets WHERE guild_id = $1 AND user_id = $2', [WORLD, guestId]).then((r) => r.rows[0]) : null,
  ]);
  const decor = cafe?.decor ?? [];
  const mug = w?.mug;
  const house = custom ? require('./housedrinks') : null;
  if (!decor.length && !mug) return custom ? house.bannerFile(itemId) : file(itemBanner(itemId));
  const base = custom ? house.bannerBuffer(itemId) : path.join(__dirname, '..', 'assets', itemBanner(itemId));
  if (!base) return house.bannerFile(itemId);
  const pic = await boardCard(base, async (b) => { await drawDecor(b, decor); await drawMug(b, mug); }, name);
  return pic ?? (custom ? house.bannerFile(itemId) : file(itemBanner(itemId)));
}

module.exports = { DECOR, ORDER, MUG, drawDecor, drawMug, itemPicture };
