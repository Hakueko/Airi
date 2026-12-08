// The /pet card: the pet on its cushion (pre-drawn in bot/assets/pets/cards) and its stats written
// on the chalkboard, in the same chunky pixels. Returns null if drawing fails (the caller shows text).
const path = require('node:path');
const { AttachmentBuilder } = require('discord.js');
const { clean } = require('./namecard');
const { season } = require('./cafe');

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
    console.warn('[petcard] canvas not available:', err.message);
  }
  return canvas;
}

const CELL = 2.5;
const CHALK = 'rgb(236, 232, 220)';
const WARM = 'rgb(240, 200, 140)';
const HEART = ['01100110', '11111111', '11111111', '01111110', '00111100', '00011000'];
const STAR = ['00010000', '00111000', '11111111', '01111110', '00111100', '01100110', '11000011'];
const images = new Map();

function bgFile(type) {
  const se = season();
  return path.join(__dirname, '..', 'assets', 'pets', 'cards', ...(se === 'winter' ? [] : [se]), `${type}.png`);
}

/**
 * @param {object} o { type, name, owner, species, level, happiness (0-100), mood, xp, need, fav }
 */
async function petCard(o) {
  const cv = getCanvas();
  if (!cv) return null;
  try {
    const { createCanvas, loadImage } = cv;
    const file = bgFile(o.type);
    if (!images.has(file)) images.set(file, await loadImage(file));
    const img = images.get(file);
    const out = createCanvas(img.width, img.height);
    const ctx = out.getContext('2d');
    ctx.drawImage(img, 0, 0);

    const grid = createCanvas(Math.round(img.width / CELL), Math.round(img.height / CELL));
    const g = grid.getContext('2d');
    g.textBaseline = 'middle';
    const L = 226;
    const text = (x, y, s, size, color, maxw) => {
      let px = size;
      g.font = `${px}px Chalk`;
      while (maxw && g.measureText(s).width > maxw && px > 6) { px -= 0.5; g.font = `${px}px Chalk`; }
      g.fillStyle = color;
      g.fillText(s, x, y);
    };
    const icon = (x, y, rows, color) => {
      g.fillStyle = color;
      rows.forEach((r, j) => [...r].forEach((c, i) => { if (c === '1') g.fillRect(x + i, y + j, 1, 1); }));
    };
    const bar = (x, y, w, h, frac, color) => {
      g.fillStyle = 'rgb(30, 36, 33)'; g.fillRect(x, y, w, h);
      const fw = Math.round((w - 2) * Math.max(0, Math.min(1, frac)));
      g.fillStyle = color; if (fw > 0) g.fillRect(x + 1, y + 1, fw, h - 2);
      g.fillStyle = CHALK;
      g.fillRect(x, y, w, 1); g.fillRect(x, y + h - 1, w, 1); g.fillRect(x, y, 1, h); g.fillRect(x + w - 1, y, 1, h);
    };

    text(L, 34, `${clean(o.owner)}'s pet`, 9, WARM, 150);
    text(L, 51, clean(o.name), 19, CHALK, 150);
    text(L, 68, `${o.species} · Level ${o.level}`, 9, CHALK, 150);
    icon(L, 81, HEART, 'rgb(240, 130, 150)');
    bar(L + 12, 80, 82, 8, o.happiness / 100, 'rgb(240, 140, 150)');
    text(L + 99, 84, o.mood, 8, WARM, 52);
    icon(L, 96, STAR, 'rgb(240, 196, 90)');
    bar(L + 12, 96, 82, 8, o.xp / o.need, 'rgb(232, 186, 84)');
    text(L + 99, 100, `${o.xp}/${o.need} XP`, 8, WARM, 52);
    text(L, 115, `loves ${o.fav}`, 8, 'rgb(190, 200, 190)', 150);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(grid, 0, 0, img.width, img.height);
    return new AttachmentBuilder(await out.encode('png'), { name: 'pet.png' });
  } catch (err) {
    console.warn('[petcard]', err.message);
    return null;
  }
}

module.exports = { petCard };
