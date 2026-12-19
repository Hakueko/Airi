// Chalkboard cards: a pre-drawn café picture with an empty chalkboard on the right, and the bot writes on it.
// Everything is placed in cells (the art is 400 cells wide). Icons, bars and pictures are drawn on the cell grid
// (chunky pixels like the art); text is written at full resolution on top, so it stays sharp and readable.
// Cards come out 2000px wide (5px per cell).
// Returns null if drawing fails, so the caller can fall back to a text card.
const path = require('node:path');
const { AttachmentBuilder } = require('discord.js');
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
    console.warn('[boardcard] canvas not available:', err.message);
  }
  return canvas;
}

const OUT_W = 2000; // the card's width in pixels (400 cells × 5)
const LEFT = 226; // first chalk column on the board
const C = {
  chalk: 'rgb(236, 232, 220)', warm: 'rgb(240, 200, 140)', dim: 'rgb(190, 200, 190)',
  pink: 'rgb(240, 140, 150)', gold: 'rgb(232, 186, 84)', blue: 'rgb(140, 190, 230)', green: 'rgb(150, 210, 150)',
};
const ICONS = {
  heart: ['01100110', '11111111', '11111111', '01111110', '00111100', '00011000'],
  star: ['00010000', '00111000', '11111111', '01111110', '00111100', '01100110', '11000011'],
  coin: ['00111100', '01111110', '11100111', '11011111', '11011111', '11100111', '01111110', '00111100'],
  flame: ['00010000', '00011000', '00111100', '01111100', '01111110', '11101111', '11000111', '01111110'],
  chat: ['01111110', '11111111', '11111111', '11111111', '01111110', '00110000', '01100000'],
  cup: ['11111100', '11111110', '11111010', '11111110', '11111100', '01111000'],
  dice: ['11111111', '10000001', '10110001', '10110001', '10001101', '10001101', '10000001', '11111111'],
  gear: ['00011000', '01111110', '01100110', '11000011', '11000011', '01100110', '01111110', '00011000'],
  note: ['00001111', '00011111', '00011001', '00010001', '00010001', '01110111', '11110111', '01100010'],
};

// Simple name: letters the chalk font can draw; long names get shortened
function clean(s, max = 18) {
  const plain = String(s).normalize('NFKD').replace(/[^\x20-\x7EÀ-ſ]/g, '').trim() || 'friend';
  return plain.length > max ? `${plain.slice(0, max - 1)}…` : plain;
}

// The picture for this season: bot/assets/<dir>/<file> in winter, bot/assets/<dir>/<season>/<file> otherwise
function seasonal(dir, file) {
  const se = season();
  return path.join(__dirname, '..', 'assets', dir, ...(se === 'winter' ? [] : [se]), file);
}

const images = new Map();

/**
 * @param {string} bg      full path of the background picture
 * @param {Function} write (b) => {...} with b.text, b.icon, b.bar (all in cells), b.LEFT, b.C
 * @param {string} name    attachment name
 */
async function boardCard(bg, write, name) {
  const cv = getCanvas();
  if (!cv) return null;
  try {
    const { createCanvas, loadImage } = cv;
    if (!images.has(bg)) images.set(bg, await loadImage(bg));
    const img = images.get(bg);
    const cell = img.width / 400; // the background's own cell size (5 for 2000-wide art, 2.5 for older 1000-wide art)
    const W = OUT_W; const H = Math.round(img.height / cell * (OUT_W / 400));
    const px = OUT_W / 400;
    const out = createCanvas(W, H);
    const ctx = out.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, W, H);

    const grid = createCanvas(400, Math.round(H / px));
    const g = grid.getContext('2d');
    g.textBaseline = 'middle';
    // text is measured in cells on the grid, but written later at full size (queued so it lands on top)
    const writes = [];
    const say = (s, x, y, size, color) => writes.push({ s, x, y, size, color });
    const b = {
      LEFT, C, grid: g,
      // returns the x where the text ends
      text(x, y, s, size, color, maxw) {
        let px = size;
        g.font = `${px}px Chalk`;
        while (maxw && g.measureText(s).width > maxw && px > 6) { px -= 0.5; g.font = `${px}px Chalk`; }
        say(s, x, y, px, color);
        return x + g.measureText(s).width;
      },
      // centered on x
      center(x, y, s, size, color, maxw) {
        let px = size;
        g.font = `${px}px Chalk`;
        while (maxw && g.measureText(s).width > maxw && px > 6) { px -= 0.5; g.font = `${px}px Chalk`; }
        say(s, x - g.measureText(s).width / 2, y, px, color);
      },
      // a picture from bot/assets, drawn on the grid as it is (it's already pixel art at cell size)
      async image(rel, x, y) {
        const p = path.join(__dirname, '..', 'assets', rel);
        if (!images.has(p)) images.set(p, await loadImage(p));
        g.drawImage(images.get(p), x, y);
      },
      // a picture from bot/assets, centred on x and standing on y
      async imageOn(rel, cx, bottom) {
        const p = path.join(__dirname, '..', 'assets', rel);
        if (!images.has(p)) images.set(p, await loadImage(p));
        const im = images.get(p);
        g.drawImage(im, Math.round(cx - im.width / 2), bottom - im.height);
      },
      // someone's avatar (a URL), shrunk onto the grid so it turns into pixel art like the rest
      async avatar(url, x, y, size) {
        const r = await fetch(url).catch(() => null);
        if (!r?.ok) return false;
        const im = await loadImage(Buffer.from(await r.arrayBuffer()));
        g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
        g.drawImage(im, x, y, size, size);
        return true;
      },
      // ends at x
      right(x, y, s, size, color) {
        g.font = `${size}px Chalk`;
        say(s, x - g.measureText(s).width, y, size, color);
      },
      icon(x, y, name, color) {
        g.fillStyle = color;
        ICONS[name].forEach((r, j) => [...r].forEach((c, i) => { if (c === '1') g.fillRect(x + i, y + j, 1, 1); }));
      },
      rect(x, y, w, h, color) { g.fillStyle = color; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); },
      circle(x, y, r, fill, stroke) {
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
        if (fill) { g.fillStyle = fill; g.fill(); }
        if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.stroke(); }
      },
      dots(x, y, w) {
        g.fillStyle = 'rgb(110, 120, 112)';
        for (let i = 0; i < w; i += 4) g.fillRect(x + i, y, 2, 1);
      },
      bar(x, y, w, h, frac, color) {
        g.fillStyle = 'rgb(30, 36, 33)'; g.fillRect(x, y, w, h);
        const fw = Math.round((w - 2) * Math.max(0, Math.min(1, frac || 0)));
        g.fillStyle = color; if (fw > 0) g.fillRect(x + 1, y + 1, fw, h - 2);
        g.fillStyle = C.chalk;
        g.fillRect(x, y, w, 1); g.fillRect(x, y + h - 1, w, 1); g.fillRect(x, y, 1, h); g.fillRect(x + w - 1, y, 1, h);
      },
    };
    await write(b);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(grid, 0, 0, W, H);
    // the text, sharp: a soft dark edge so it reads on any board colour
    ctx.textBaseline = 'middle';
    for (const t of writes) {
      ctx.font = `${t.size * px}px Chalk`;
      ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(2, t.size * px * 0.12); ctx.strokeStyle = 'rgba(20, 26, 24, 0.55)';
      ctx.strokeText(t.s, t.x * px, t.y * px);
      ctx.fillStyle = t.color;
      ctx.fillText(t.s, t.x * px, t.y * px);
    }
    return new AttachmentBuilder(await out.encode('png'), { name });
  } catch (err) {
    console.warn('[boardcard]', err.message);
    return null;
  }
}

module.exports = { boardCard, seasonal, clean };
