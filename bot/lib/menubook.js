// The menu book (v1.1): /menu draws an open book, two pages per picture, two items per page.
// Each item: a photo cropped from its banner, price, ingredients with stock dots, reviews and a short quote.
// Sold-out items get a red stamp. Pictures are cached for a few minutes per café and page.
const path = require('node:path');
const { AttachmentBuilder } = require('discord.js');

let cv;
function canvas() {
  if (cv !== undefined) return cv;
  cv = null;
  try {
    const c = require('@napi-rs/canvas');
    const font = path.join(__dirname, '..', 'assets', 'fonts', 'ComicRelief-Bold.ttf');
    if (!c.GlobalFonts.has?.('Chalk')) c.GlobalFonts.registerFromPath(font, 'Chalk');
    cv = c;
  } catch (e) { console.warn('[menubook] canvas not available:', e.message); }
  return cv;
}

const W = 2000; const H = 1240;
const INK = '#3b2a20'; const SOFT = '#7a5a45'; const PAPER = '#f4e8d2'; const PAPER2 = '#ead9bb';
const DOT = { ok: '#6fa35a', low: '#d9a441', out: '#c0473f' };
const cache = new Map(); // key -> { at, buf }

const pics = new Map();
async function photo(c, item) {
  if (pics.has(item.id)) return pics.get(item.id);
  let src = null;
  try {
    if (item.recipe) {
      const buf = require('./housedrinks').bannerBuffer(item.id);
      if (buf) src = await c.loadImage(buf);
    } else {
      src = await c.loadImage(path.join(__dirname, '..', 'assets', require('./cafe').itemBanner(item.id)));
    }
  } catch { src = null; }
  if (src) pics.set(item.id, src);
  return src;
}

function wrap(ctx, text, max) {
  const words = String(text).split(/\s+/); const lines = []; let cur = '';
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width > max && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}
const plain = (s) => String(s ?? '').normalize('NFC').replace(/[^\x20-\x7EÀ-ſ’'“”—–…]/g, '').replace(/\s+/g, ' ').trim();

function star(ctx, x, y, r, fill) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? r * 0.45 : r;
    ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}

function background(ctx) {
  // wooden table
  ctx.fillStyle = '#4a2f22'; ctx.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 40) { ctx.fillStyle = y % 80 ? '#52352670' : '#3f281d80'; ctx.fillRect(0, y, W, 4); }
  // book cover
  ctx.fillStyle = '#6b2e2a'; ctx.fillRect(50, 40, W - 100, H - 80);
  ctx.fillStyle = '#58241f'; ctx.fillRect(50, H - 70, W - 100, 30);
  // pages (stacked edges)
  for (let i = 3; i >= 0; i--) { ctx.fillStyle = i ? PAPER2 : PAPER; ctx.fillRect(80 + i * 3, 60 + i * 4, W - 160 - i * 6, H - 130); }
  // gutter shadow
  const g = ctx.createLinearGradient(W / 2 - 60, 0, W / 2 + 60, 0);
  g.addColorStop(0, '#00000000'); g.addColorStop(0.5, '#0000002a'); g.addColorStop(1, '#00000000');
  ctx.fillStyle = g; ctx.fillRect(W / 2 - 60, 60, 120, H - 130);
  ctx.fillStyle = '#c9b28e'; ctx.fillRect(W / 2 - 2, 60, 4, H - 130);
  // little corner flourishes
  ctx.fillStyle = '#c9a66b';
  for (const [x, y] of [[100, 80], [W - 124, 80], [100, H - 104], [W - 124, H - 104]]) { ctx.fillRect(x, y, 24, 6); ctx.fillRect(x, y, 6, 24); }
}

function pageHeader(ctx, x, title, num) {
  ctx.fillStyle = SOFT; ctx.font = '30px Chalk'; ctx.textAlign = 'center';
  ctx.fillText(plain(title), x + 440, 120);
  ctx.fillStyle = '#c9a66b'; ctx.fillRect(x + 300, 136, 280, 4);
  if (num) { ctx.fillStyle = SOFT; ctx.font = '26px Chalk'; ctx.fillText(String(num), x + 440, H - 90); }
  ctx.textAlign = 'left';
}

async function itemBlock(c, ctx, x, y, it) {
  // photo
  const img = await photo(c, it.item);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 10, y - 10, 340, 340);
  ctx.fillStyle = '#00000022'; ctx.fillRect(x - 4, y + 330, 340, 8);
  if (img) {
    const s = Math.min(img.width, img.height) * 0.72;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(img, img.width / 2 - s / 2, img.height * 0.45 - s / 2, s, s, x, y, 320, 320);
  } else { ctx.fillStyle = '#d8c3a0'; ctx.fillRect(x, y, 320, 320); }
  // seasonal ribbon on the photo
  if (it.seasonal) {
    const col = { winter: '#5b7fa6', spring: '#c9708f', summer: '#d79a2b', autumn: '#b5562c' }[it.seasonal] ?? SOFT;
    ctx.fillStyle = col; ctx.fillRect(x, y + 14, 170, 42);
    ctx.fillStyle = '#fff6e6'; ctx.font = '26px Chalk'; ctx.fillText(`${it.seasonal} menu`, x + 14, y + 44);
  }
  // text
  const tx = x + 360; const max = 470;
  ctx.fillStyle = INK; ctx.font = '44px Chalk';
  const name = wrap(ctx, plain(it.item.name), max);
  let ty = y + 40;
  for (const l of name.slice(0, 2)) { ctx.fillText(l, tx, ty); ty += 48; }
  // price tag
  ctx.font = '34px Chalk'; ctx.fillStyle = it.special ? '#b5562c' : SOFT;
  ctx.fillText(`${it.price} credits${it.special ? '  · special!' : ''}`, tx, ty + 4); ty += 46;
  // stars
  const avg = it.reviews?.avg;
  for (let i = 0; i < 5; i++) star(ctx, tx + 18 + i * 40, ty + 2, 16, avg && i < Math.round(avg) ? '#e0a73a' : '#d6c4a4');
  ctx.fillStyle = SOFT; ctx.font = '26px Chalk';
  ctx.fillText(it.reviews?.n ? `${avg.toFixed(1)} · ${it.reviews.n} review${it.reviews.n === 1 ? '' : 's'}${it.reviews.everywhere ? ' (all cafés)' : ''}` : 'no reviews yet', tx + 214, ty + 12);
  ty += 46;
  // ingredients with dots
  ctx.font = '25px Chalk';
  let ix = tx; let iy = ty;
  for (const [k, state] of Object.entries(it.dots ?? {})) {
    const label = plain(require('./pantry').ING[k]?.name ?? k);
    const w = ctx.measureText(label).width + 40;
    if (ix + w > tx + max) { ix = tx; iy += 34; }
    ctx.fillStyle = DOT[state] ?? DOT.ok; ctx.beginPath(); ctx.arc(ix + 9, iy - 8, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = INK; ctx.fillText(label, ix + 24, iy); ix += w;
  }
  ty = iy + 40;
  if (it.tags?.length) { ctx.fillStyle = SOFT; ctx.font = 'italic 24px Chalk'; ctx.fillText(it.tags.join(' · '), tx, ty); ty += 34; }
  if (it.sweet) { ctx.fillStyle = SOFT; ctx.font = '24px Chalk'; ctx.fillText(it.counter ? `${it.counter} on the counter` : it.auto ? 'baked fresh when ordered' : 'none baked yet', tx, ty); ty += 34; }
  // quote
  if (it.reviews?.quote?.note && ty < y + 320) {
    ctx.fillStyle = SOFT; ctx.font = 'italic 25px Chalk';
    const q = wrap(ctx, `“${plain(it.reviews.quote.note)}”${it.reviews.quote.by && plain(it.reviews.quote.by) ? ` – ${plain(it.reviews.quote.by)}` : ''}`, max);
    for (const l of q.slice(0, Math.max(1, Math.floor((y + 330 - ty) / 30)))) { ctx.fillText(l, tx, ty); ty += 30; }
  }
  // sold out stamp
  if (it.soldOut) {
    ctx.save(); ctx.translate(x + 160, y + 160); ctx.rotate(-0.25);
    ctx.strokeStyle = '#c0473fcc'; ctx.lineWidth = 8; ctx.strokeRect(-150, -48, 300, 96);
    ctx.fillStyle = '#c0473fdd'; ctx.font = '52px Chalk'; ctx.textAlign = 'center'; ctx.fillText('SOLD OUT', 0, 18);
    ctx.restore();
  }
}

// spread = { left: { title, num, items: [entry, entry] }, right: {...} } · entry from menu.js
// cover = { cafe, level, stars, weather, special, usual, rush, festival, chapters: [names] }
async function render(key, spread) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 5 * 60e3) return new AttachmentBuilder(hit.buf, { name: 'menu.png' });
  const c = canvas();
  if (!c) return null;
  try {
    const cnv = c.createCanvas(W, H);
    const ctx = cnv.getContext('2d');
    background(ctx);
    if (spread.cover) await cover(c, ctx, spread.cover);
    else {
      for (const [side, x] of [['left', 120], ['right', W / 2 + 40]]) {
        const p = spread[side];
        if (!p) continue;
        pageHeader(ctx, x, p.title, p.num);
        for (let i = 0; i < p.items.length; i++) await itemBlock(c, ctx, x + 30, 200 + i * 480, p.items[i]);
        if (!p.items.length && p.empty) {
          ctx.fillStyle = SOFT; ctx.font = '34px Chalk'; ctx.textAlign = 'center';
          wrap(ctx, plain(p.empty), 700).forEach((l, i) => ctx.fillText(l, x + 440, 560 + i * 44)); ctx.textAlign = 'left';
        }
      }
    }
    const buf = cnv.toBuffer('image/png');
    cache.set(key, { at: Date.now(), buf });
    if (cache.size > 300) cache.delete(cache.keys().next().value);
    return new AttachmentBuilder(buf, { name: 'menu.png' });
  } catch (e) {
    console.warn('[menubook] draw failed:', e.message);
    return null;
  }
}

async function cover(c, ctx, cv0) {
  // left page: the café
  ctx.textAlign = 'center'; const lx = 560;
  ctx.fillStyle = SOFT; ctx.font = '34px Chalk'; ctx.fillText('~ the menu of ~', lx, 230);
  ctx.fillStyle = INK; ctx.font = '84px Chalk';
  wrap(ctx, plain(cv0.cafe), 760).slice(0, 2).forEach((l, i) => ctx.fillText(l, lx, 340 + i * 92));
  ctx.fillStyle = '#c9a66b'; ctx.fillRect(lx - 180, 470, 360, 5);
  ctx.fillStyle = SOFT; ctx.font = '36px Chalk';
  ctx.fillText(`cafe level ${cv0.level}`, lx, 540);
  const s = cv0.stars;
  for (let i = 0; i < 5; i++) star(ctx, lx - 100 + i * 50, 600, 20, s && i < Math.round(s) ? '#e0a73a' : '#d6c4a4');
  ctx.fillStyle = SOFT; ctx.font = '28px Chalk'; ctx.fillText(s ? `${Number(s).toFixed(1)} stars` : 'no stars yet', lx, 660);
  ctx.fillStyle = SOFT; ctx.font = '32px Chalk'; ctx.fillText(`${plain(cv0.weather)}${cv0.season ? ` · ${cv0.season} menu` : ''}`, lx, 740);
  if (cv0.special) {
    const img = await photo(c, cv0.special);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(lx - 140, 800, 280, 280);
    if (img) { const sz = Math.min(img.width, img.height) * 0.72; ctx.drawImage(img, img.width / 2 - sz / 2, img.height * 0.45 - sz / 2, sz, sz, lx - 130, 810, 260, 260); }
    ctx.save(); ctx.translate(lx + 150, 830); ctx.rotate(0.2); ctx.fillStyle = '#b5562c'; ctx.fillRect(-90, -26, 180, 52);
    ctx.fillStyle = '#fff6e6'; ctx.font = '30px Chalk'; ctx.fillText('special!', 0, 10); ctx.restore();
  }
  // right page: today + contents
  const rx = W / 2 + 480;
  ctx.fillStyle = SOFT; ctx.font = '30px Chalk'; ctx.fillText('today', rx, 150);
  ctx.fillStyle = '#c9a66b'; ctx.fillRect(rx - 140, 166, 280, 4);
  ctx.textAlign = 'left'; let y = 240; const x = W / 2 + 120;
  const row = (label, value) => {
    ctx.fillStyle = SOFT; ctx.font = '28px Chalk'; ctx.fillText(plain(label), x, y);
    ctx.fillStyle = INK; ctx.font = '38px Chalk'; wrap(ctx, plain(value), 700).slice(0, 2).forEach((l, i) => ctx.fillText(l, x, y + 44 + i * 42));
    y += 140;
  };
  if (cv0.special) row("today's special (20% off)", cv0.special.name);
  if (cv0.usual) row('your usual', cv0.usual.name);
  if (cv0.festival) row('festival', cv0.festival);
  if (cv0.rush) row('rush hour', 'baristas earn double right now');
  y = Math.max(y, 680);
  ctx.fillStyle = SOFT; ctx.font = '30px Chalk'; ctx.textAlign = 'center'; ctx.fillText('contents', rx, y); ctx.textAlign = 'left';
  ctx.fillStyle = '#c9a66b'; ctx.fillRect(rx - 140, y + 16, 280, 4); y += 70;
  ctx.font = '34px Chalk';
  for (const ch of cv0.chapters) {
    ctx.fillStyle = INK; ctx.fillText(plain(ch.name), x + 40, y);
    ctx.fillStyle = SOFT; ctx.textAlign = 'right'; ctx.fillText(`p. ${ch.page}`, W - 200, y); ctx.textAlign = 'left';
    ctx.fillStyle = '#d6c4a4'; for (let dx = x + 60 + ctx.measureText(plain(ch.name)).width; dx < W - 300; dx += 18) ctx.fillRect(dx, y - 8, 6, 4);
    y += 52;
  }
  ctx.textAlign = 'left';
}

module.exports = { render, plain };
