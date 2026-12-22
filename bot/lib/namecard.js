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
    try { c.GlobalFonts.registerFromPath(path.join(__dirname, '..', 'assets', 'fonts', 'PixelifySans-Medium.ttf'), 'Pixel'); } catch { /* the world map falls back to a plain font */ } // the world map's lettering
    canvas = c;
  } catch (err) {
    console.warn('[namecard] canvas not available, banners will be shown without names:', err.message);
  }
  return canvas;
}

const bases = new Map(); // file -> loaded image
const OUT_W = 2000; // banners come out 2000px wide; boxes below are given for a 1000px-wide banner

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
    const W = OUT_W; const H = Math.round(img.height * OUT_W / img.width); const k = OUT_W / 1000;
    const out = createCanvas(W, H);
    const ctx = out.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, W, H);

    // The name, written sharp at full size
    const label = clean(text);
    let size = box.h * k;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    do {
      ctx.font = `${size}px Chalk`;
      if (ctx.measureText(label).width <= box.w * k) break;
      size -= 1;
    } while (size > 12);
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(2, size * 0.12); ctx.strokeStyle = 'rgba(20, 26, 24, 0.55)';
    ctx.strokeText(label, box.x * k, box.y * k);
    ctx.fillStyle = 'rgb(240, 200, 140)';
    ctx.fillText(label, box.x * k, box.y * k);
    return new AttachmentBuilder(await out.encode('png'), { name });
  } catch (err) {
    console.warn('[namecard]', err.message);
    return null;
  }
}

// The free line on the chalkboard of birthday_named.png / welcome_named.png
const BOARD_SLOT = { x: 835, y: 254, w: 178, h: 26 };

module.exports = { namedBanner, BOARD_SLOT, clean, getCanvas };
