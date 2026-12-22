// v1.3: a blank pixel canvas in Airi's style: draw chunky pixels on a cell grid, write sharp text on top,
// get a PNG back (5 px per cell, like every Airi banner). Used where there's no pre-drawn background
// (the collection book, item cards, the market stall, home cafés…).
const { AttachmentBuilder } = require('discord.js');

function canvasLib() { return require('./namecard').getCanvas?.() ?? require('@napi-rs/canvas'); }

/**
 * @param {number} w cells wide · @param {number} h cells high
 * @param {Function} paint async (p) => {...} with p.g (grid 2d context), p.rect, p.px, p.text, p.center, p.right, p.W, p.H
 *        (p.font and p.stroke apply to the text written after they're set: 'Chalk' by default, 'Pixel' for the pixel font)
 * @param {string} name attachment name · @param {number} scale px per cell
 */
async function render(w, h, paint, name, scale = 5) {
  const cv = canvasLib();
  if (!cv) return null;
  try {
    const grid = cv.createCanvas(w, h);
    const g = grid.getContext('2d');
    g.imageSmoothingEnabled = false;
    const writes = [];
    const measure = (s, size) => { g.font = `${size}px ${p.font}`; return g.measureText(s).width; };
    const fit = (s, size, maxw) => { let px = size; while (maxw && measure(s, px) > maxw && px > 5) px -= 0.5; return px; };
    const p = {
      g, W: w, H: h, stroke: 'rgba(30, 22, 16, 0.5)', font: 'Chalk', measure: (s, size) => measure(s, size),
      rect(x, y, rw, rh, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(rw), Math.round(rh)); },
      px(x, y, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), 1, 1); },
      disc(cx, cy, r, c) { g.fillStyle = c; for (let y = -r; y <= r; y += 1) for (let x = -r; x <= r; x += 1) if (x * x + y * y <= r * r + r * 0.6) g.fillRect(cx + x, cy + y, 1, 1); },
      ring(cx, cy, r, c) { g.fillStyle = c; for (let y = -r; y <= r; y += 1) for (let x = -r; x <= r; x += 1) { const d = x * x + y * y; if (d <= r * r + r * 0.6 && d > (r - 1) * (r - 1) + (r - 1) * 0.6) g.fillRect(cx + x, cy + y, 1, 1); } },
      text(x, y, s, size, color, maxw) { const sz = fit(s, size, maxw); writes.push({ s, x, y, size: sz, color, stroke: p.stroke, font: p.font }); return x + measure(s, sz); },
      center(x, y, s, size, color, maxw) { const sz = fit(s, size, maxw); writes.push({ s, x: x - measure(s, sz) / 2, y, size: sz, color, stroke: p.stroke, font: p.font }); },
      right(x, y, s, size, color, maxw) { const sz = fit(s, size, maxw); writes.push({ s, x: x - measure(s, sz), y, size: sz, color, stroke: p.stroke, font: p.font }); },
      async image(img, x, y, iw, ih) { g.drawImage(img, x, y, iw ?? img.width, ih ?? img.height); },
      async avatar(url, x, y, size) {
        const r = url ? await fetch(url).catch(() => null) : null;
        if (!r?.ok) return false;
        const im = await cv.loadImage(Buffer.from(await r.arrayBuffer()));
        g.imageSmoothingEnabled = true; g.drawImage(im, x, y, size, size); g.imageSmoothingEnabled = false;
        return true;
      },
    };
    await paint(p);
    const out = cv.createCanvas(w * scale, h * scale);
    const ctx = out.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(grid, 0, 0, w * scale, h * scale);
    ctx.textBaseline = 'middle';
    for (const t of writes) {
      ctx.font = `${t.size * scale}px ${t.font ?? 'Chalk'}`;
      if (t.stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(2, t.size * scale * 0.12); ctx.strokeStyle = t.stroke; ctx.strokeText(t.s, t.x * scale, t.y * scale); }
      ctx.fillStyle = t.color; ctx.fillText(t.s, t.x * scale, t.y * scale);
    }
    return new AttachmentBuilder(await out.encode('png'), { name });
  } catch (err) {
    console.warn('[pixgrid]', err.message);
    return null;
  }
}

module.exports = { render };
