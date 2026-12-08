// Writes a person's name on the chalkboard of a café banner, in the same chunky pixel look.
// Uses @napi-rs/canvas (no system libraries needed). If anything fails, the caller falls back
// to the normal banner, so a name can never break a birthday or welcome message.
const path = require('node:path');
const { AttachmentBuilder } = require('discord.js');

// Loaded only the first time a name is drawn, so a problem with the library can never
// stop the bot from starting. Set NAMECARDS=off in Render to switch names off completely.
let canvas;
function getCanvas() {
  if (canvas !== undefined) return canvas;
  canvas = null;
  if (process.env.NAMECARDS === 'off') return canvas;
  try {
    const c = require('@napi-rs/canvas');
    c.GlobalFonts.registerFromPath(path.join(__dirname, '..', 'assets', 'fonts', 'ComicRelief-Bold.ttf'), 'Chalk');
    canvas = c;
  } catch (err) {
    console.warn('[namecard] canvas not available, banners will be shown without names:', err.message);
  }
  return canvas;
}

const bases = new Map(); // file -> loaded image
const CELL = 2.5; // the banners are pixel art with 2.5px cells (1000px wide = 400 cells)

// Keep letters the chalk font can draw; very long names get shortened
function clean(name) {
  const plain = String(name).normalize('NFKD').replace(/[^\x20-\x7EÀ-ſ]/g, '').trim();
  const s = plain || 'friend';
  return s.length > 18 ? `${s.slice(0, 17)}…` : s;
}

/**
 * @param {string} base  file in bot/assets (e.g. 'birthday_named.png')
 * @param {string} text  what to write
 * @param {object} box   where, in banner pixels: { x, y, w, h } (x/y = centre)
 * @param {string} name  attachment name
 */
async function namedBanner(base, text, box, name) {
  const cv = getCanvas();
  if (!cv) return null;
  try {
    const { createCanvas, loadImage } = cv;
    if (!bases.has(base)) bases.set(base, await loadImage(path.join(__dirname, '..', 'assets', base)));
    const img = bases.get(base);
    const out = createCanvas(img.width, img.height);
    const ctx = out.getContext('2d');
    ctx.drawImage(img, 0, 0);

    // Draw the text small, on the pixel grid, then blow it up without smoothing
    const grid = createCanvas(Math.round(img.width / CELL), Math.round(img.height / CELL));
    const g = grid.getContext('2d');
    const label = clean(text);
    let size = box.h / CELL;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    do {
      g.font = `${size}px Chalk`;
      if (g.measureText(label).width <= box.w / CELL) break;
      size -= 0.5;
    } while (size > 5);
    g.fillStyle = 'rgb(240, 200, 140)';
    g.fillText(label, box.x / CELL, box.y / CELL);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(grid, 0, 0, img.width, img.height);
    return new AttachmentBuilder(await out.encode('png'), { name });
  } catch (err) {
    console.warn('[namecard]', err.message);
    return null;
  }
}

// The free line on the chalkboard of birthday_named.png / welcome_named.png
const BOARD_SLOT = { x: 835, y: 254, w: 178, h: 26 };

module.exports = { namedBanner, BOARD_SLOT, clean };
