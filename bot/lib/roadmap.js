// The Café Road map (v1.2): the current chapter drawn in chalk on Airi's chalkboard (cards/start.png).
// Done stops with their stars, the café's flag on the current stop, story stops in pink, locked stops dashed,
// the chapter's end (its boss) as a little house. Art pixels ×5 like every Airi banner; text written sharp on top.
const path = require('node:path');
const { AttachmentBuilder } = require('discord.js');

const S = 5;
const [BX0, BY0, BX1, BY1] = [214, 25, 386, 171];
const CH = { white: [226, 224, 212], dim: [120, 130, 122], yellow: [236, 196, 120], pink: [232, 150, 172], blue: [140, 184, 214], green: [150, 196, 140], brown: [196, 160, 120], orange: [226, 150, 90] };
const P = [[232, 150], [258, 154], [286, 150], [314, 154], [350, 148], [330, 112], [298, 108], [264, 112], [236, 96], [252, 70], [284, 64], [316, 68], [350, 56]];
const STOPS = [0, 2, 4, 5, 6, 7, 8, 9, 10, 12];

let base = null;
async function draw(st) {
  const cv = require('./namecard').getCanvas();
  if (!cv) return null;
  if (!base) base = await cv.loadImage(path.join(__dirname, '..', 'assets', 'cards', 'start.png'));
  const nat = cv.createCanvas(400, 220);
  const nctx = nat.getContext('2d');
  nctx.imageSmoothingEnabled = false;
  nctx.drawImage(base, 0, 0, 400, 220);
  const img = nctx.getImageData(0, 0, 400, 220);
  const px = img.data;
  let seed = st.chapter * 7919 + 13;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const chalk = (x, y, col, keep = 0.86) => {
    x = Math.round(x); y = Math.round(y);
    if (x < BX0 || x > BX1 || y < BY0 || y > BY1 || rnd() >= keep) return;
    const c = typeof col === 'string' ? CH[col] : col; const j = Math.floor(rnd() * 17) - 10; const o = (y * 400 + x) * 4;
    px[o] = Math.max(0, Math.min(255, c[0] + j)); px[o + 1] = Math.max(0, Math.min(255, c[1] + j)); px[o + 2] = Math.max(0, Math.min(255, c[2] + j));
  };
  const line = (x0, y0, x1, y1, col, { dash = 0, keep = 0.86 } = {}) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i += 1) { if (dash && Math.floor(i / dash) % 2) continue; chalk(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, col, keep); }
  };
  const circle = (cx, cy, r, col, { fill = null, dash = false } = {}) => {
    for (let yy = cy - r; yy <= cy + r; yy += 1) {
      for (let xx = cx - r; xx <= cx + r; xx += 1) {
        const d = Math.hypot(xx - cx, yy - cy);
        if (fill && d < r - 0.6) chalk(xx, yy, fill, 0.93);
        else if (d >= r - 0.6 && d < r + 0.5) {
          if (dash && Math.floor(((Math.atan2(yy - cy, xx - cx) * 180 / Math.PI) + 360) / 30) % 2) continue;
          chalk(xx, yy, col, 0.95);
        }
      }
    }
  };
  const star = (x, y, col) => { for (const [dx, dy] of [[0, -2], [-2, -1], [-1, -1], [0, -1], [1, -1], [2, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [1, 1]]) chalk(x + dx, y + dy, col, 1); };
  const tree = (x, y, col = 'green') => {
    for (let r = 0; r < 6; r += 1) line(x - r, y + r, x + r, y + r, col, { keep: 0.78 });
    for (let r = 0; r < 4; r += 1) line(x - r - 1, y + 4 + r, x + r + 1, y + 4 + r, col, { keep: 0.78 });
    line(x, y + 8, x, y + 10, 'brown'); line(x + 1, y + 8, x + 1, y + 10, 'brown');
  };

  // the path
  const bez = (a, m, b, t) => [(1 - t) ** 2 * a[0] + 2 * (1 - t) * t * m[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * m[1] + t * t * b[1]];
  let k = 0;
  for (let i = 0; i < P.length - 1; i += 1) {
    const a = P[i]; const b = P[i + 1]; const m = [(a[0] + b[0]) / 2 + (i % 2 ? 6 : -6), (a[1] + b[1]) / 2 + (i % 2 ? 3 : -3)];
    for (let j = 0; j < 24; j += 1) { const [x, y] = bez(a, m, b, j / 24); if (Math.floor(k / 3) % 2 === 0) chalk(x, y, 'white', 0.8); k += 1; }
  }
  // doodles for the place
  const place = st.place.key;
  const waterCol = place === 'snow' ? 'white' : 'blue';
  if (['river', 'sakura', 'sea', 'snow'].includes(place)) {
    for (let x = BX0 + 2; x < BX1 - 2; x += 1) {
      const y = 126 + Math.round(3 * Math.sin(x / 7));
      if (x < 326 || x > 348) { chalk(x, y, waterCol, 0.75); chalk(x, y + 4, waterCol, 0.35); }
    }
    for (let x = 326; x < 349; x += 1) { chalk(x, 122, 'brown', 0.95); chalk(x, 130, 'brown', 0.95); }
    for (const x of [326, 332, 338, 342, 348]) line(x, 122, x, 130, 'brown');
  }
  const treeCol = { sakura: 'pink', maple: 'orange', snow: 'white', night: 'blue' }[place] ?? 'green';
  for (const [x, y] of [[224, 104], [378, 98], [226, 52], [376, 140], [306, 80], [272, 34], [330, 30], [220, 140]]) tree(x, y, treeCol);
  for (const [x, y] of [[246, 160], [272, 162], [300, 160], [324, 162], [258, 100], [316, 98], [240, 78], [300, 54]]) {
    const c = place === 'snow' ? 'white' : place === 'night' ? 'yellow' : 'pink';
    chalk(x, y, c, 1); chalk(x + 1, y, 'yellow', 1); chalk(x - 1, y + 1, c, 1);
  }
  if (place === 'night' || place === 'sky' || place === 'castle') for (let i = 0; i < 14; i += 1) chalk(BX0 + 6 + rnd() * 160, BY0 + 6 + rnd() * 30, 'yellow', 1);
  if (place === 'station') { for (let x = BX0 + 4; x < BX1 - 4; x += 1) { chalk(x, 86, 'brown', 0.9); chalk(x, 90, 'brown', 0.9); if (x % 5 === 0) line(x, 85, x, 91, 'dim'); } }
  if (place === 'sea') for (const [x, y] of [[228, 134], [250, 132], [322, 134], [360, 132]]) { line(x, y, x + 2, y - 1, 'blue'); line(x + 2, y - 1, x + 4, y, 'blue'); }

  // the stops
  const first = (st.chapter - 1) * 10 + 1;
  const curIdx = st.level - first; // 0..9, or ≥10 when the chapter is done
  STOPS.forEach((pi, n) => {
    const [x, y] = P[pi];
    const lv = first + n;
    if (n === 9) { // the chapter's end: a little house (its boss)
      const cx = 360; const cy = 38;
      const col = curIdx > 9 ? 'yellow' : curIdx === 9 ? 'yellow' : 'pink';
      line(cx - 10, cy, cx + 10, cy, col); line(cx - 10, cy, cx, cy - 7, col); line(cx + 10, cy, cx, cy - 7, col);
      line(cx - 8, cy + 1, cx - 8, cy + 11, 'white'); line(cx + 8, cy + 1, cx + 8, cy + 11, 'white'); line(cx - 8, cy + 11, cx + 8, cy + 11, 'white');
      line(cx - 2, cy + 5, cx - 2, cy + 11, 'white'); line(cx + 2, cy + 5, cx + 2, cy + 11, 'white'); line(cx - 2, cy + 5, cx + 2, cy + 5, 'white');
      for (let q = -8; q <= 8; q += 3) chalk(cx + q, cy + 2, 'yellow');
      if (curIdx > 9) for (let q = 0; q < 3; q += 1) star(cx - 5 + q * 5, cy + 15, q < (st.stars[lv] ?? 0) ? 'yellow' : 'dim');
      return;
    }
    if (n < curIdx) {
      circle(x, y, 6, 'white', { fill: 'white' });
      for (let q = 0; q < 3; q += 1) star(x - 5 + q * 5, y + 10, q < (st.stars[lv] ?? 0) ? 'yellow' : 'dim');
    } else if (n === curIdx) {
      circle(x, y, 7, 'yellow', { fill: [70, 72, 58] }); circle(x, y, 9, 'yellow', { dash: true });
    } else if (st.story(lv)) circle(x, y, 6, 'pink', { fill: [78, 58, 64] });
    else circle(x, y, 6, 'dim', { dash: true });
  });
  // the café's flag
  const fi = Math.min(curIdx, 9);
  const [fx0, fy0] = fi === 9 ? [360, 30] : P[STOPS[fi]];
  const fx = fx0; const fy = fy0 - 10;
  line(fx, fy - 8, fx, fy, 'white');
  for (let q = 0; q < 5; q += 1) line(fx + 1, fy - 8 + Math.floor(q / 2), fx + 6 - q, fy - 8 + Math.floor(q / 2), 'yellow', { keep: 0.95 });
  nctx.putImageData(img, 0, 0);

  // ×5 and the writing
  const big = cv.createCanvas(2000, 1100);
  const ctx = big.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(nat, 0, 0, 2000, 1100);
  const text = (x, y, s, size, col, align = 'center') => {
    ctx.font = `${size}px Chalk`; ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(4, size / 4.5); ctx.strokeStyle = '#1c221f'; ctx.lineJoin = 'round';
    ctx.strokeText(s, x, y); ctx.fillStyle = col; ctx.fillText(s, x, y);
  };
  STOPS.slice(0, 9).forEach((pi, n) => {
    const [x, y] = P[pi]; const lv = first + n;
    ctx.font = '30px Chalk'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = n < curIdx ? '#28322d' : n === curIdx ? '#ecc478' : st.story(lv) ? '#e896ac' : '#969e96';
    ctx.fillText(String(lv), x * S + 2, y * S + 2);
    if (n > curIdx && st.story(lv) && st.storyName) text(x * S, (y - 12) * S, 'story', 24, '#e896ac');
  });
  text(360 * S, 56 * S, String(first + 9), 30, '#ece0d4');
  text(BX0 * S + 22, BY0 * S + 30, `CHAPTER ${st.chapter} · ${st.chapterName.toUpperCase()}`, 32, '#ece8dc', 'left');
  text(BX1 * S - 22, BY0 * S + 30, `${st.totalStars} stars`, 32, '#ecc478', 'right');
  text(BX0 * S + 22, BY1 * S - 26, st.footer.slice(0, 64), 26, '#dcd8cc', 'left');
  ctx.font = '34px Chalk'; ctx.textAlign = 'center'; ctx.fillStyle = '#70482e'; ctx.fillText('THE CAFÉ ROAD', 94 * S, 104 * S);
  ctx.font = '26px Chalk'; ctx.fillStyle = '#966442'; ctx.fillText(st.level > 300 ? 'all 300 levels!' : `level ${st.level} of 300`, 94 * S, 115 * S);
  return big.toBuffer('image/png');
}

async function stateOf(gid) {
  const road = require('./road');
  const row = await road.get(gid);
  const level = row.level;
  const chapter = Math.min(30, road.chapterOf(Math.min(level, 300)));
  const footer = level > 300 ? 'The road continues soon…'
    : `Level ${level}${road.isBoss(level) ? ` · ${road.bossOf(level).name}` : ''} · ${row.parts.map((p) => `${p.have}/${p.need} ${road.KINDS[p.k].label}`).join(' · ')}`;
  return {
    level, chapter, chapterName: road.chapterName(chapter), place: road.placeOf(Math.min(level, 300)),
    stars: row.stars ?? {}, totalStars: road.totalStars(row), footer, story: road.isStory, storyName: true,
  };
}
async function file(gid) {
  const buf = await draw(await stateOf(gid));
  return buf ? new AttachmentBuilder(buf, { name: 'cafe-road.png' }) : null;
}

module.exports = { draw, stateOf, file };
