// v1.3: home cafés. Everyone gets a little café room of their own to decorate (61 things in 11 spots), with their
// three showcase collectibles on the shelf and their pet on the rug. Friends (and anyone, if it's open) can visit,
// leave a note and a heart. Drawn in code, pixel by pixel, like the town.
const { query } = require('../db');

const P = (r, g, b) => `rgb(${r}, ${g}, ${b})`;
const SLOTS = {
  wall: { name: 'Wallpaper', emoji: '🧱' }, floor: { name: 'Floor', emoji: '🪵' }, window: { name: 'Window', emoji: '🪟' },
  art: { name: 'Wall art', emoji: '🖼️' }, lamp: { name: 'Light', emoji: '💡' }, rug: { name: 'Rug', emoji: '🟫' },
  table: { name: 'Table', emoji: '🪑' }, chair: { name: 'Chairs', emoji: '💺' }, sofa: { name: 'Sofa', emoji: '🛋️' },
  plant: { name: 'Plants', emoji: '🪴' }, corner: { name: 'Corner', emoji: '☕' },
};
const ITEMS = {};
const add = (slot, id, name, price, o = {}) => { ITEMS[id] = { id, slot, name, price, ...o }; };
// wallpaper
add('wall', 'wall_cream', 'Cream wallpaper', 0, { c: [236, 222, 196] });
add('wall', 'wall_sage', 'Sage wallpaper', 40, { c: [176, 196, 160] });
add('wall', 'wall_rose', 'Rose wallpaper', 40, { c: [232, 186, 186] });
add('wall', 'wall_sky', 'Sky wallpaper', 40, { c: [176, 206, 228] });
add('wall', 'wall_plum', 'Plum stripes', 80, { c: [170, 130, 170], stripes: true });
add('wall', 'wall_honey', 'Honey stripes', 80, { c: [236, 200, 130], stripes: true });
add('wall', 'wall_night', 'Starry night wallpaper', 200, { c: [50, 60, 100], stars: true });
add('wall', 'wall_brick', 'Brick wall', 150, { c: [176, 100, 80], bricks: true });
// floor
add('floor', 'floor_oak', 'Oak boards', 0, { c: [196, 150, 100] });
add('floor', 'floor_walnut', 'Walnut boards', 60, { c: [130, 90, 60] });
add('floor', 'floor_checker', 'Checker tiles', 120, { c: [240, 236, 226], c2: [60, 56, 60], checker: true });
add('floor', 'floor_blue', 'Blue tiles', 120, { c: [140, 180, 210], c2: [230, 240, 246], checker: true });
add('floor', 'floor_terracotta', 'Terracotta', 90, { c: [200, 120, 80] });
add('floor', 'floor_carpet', 'Soft carpet', 70, { c: [170, 150, 190], carpet: true });
// window
add('window', 'win_snow', 'Snowy night window', 0, { sky: [[30, 40, 80], [70, 84, 130]], ground: [236, 240, 246], snow: true });
add('window', 'win_garden', 'Sunny garden window', 60, { sky: [[130, 190, 236], [200, 230, 246]], ground: [120, 170, 90], sun: true });
add('window', 'win_rain', 'Rainy window', 60, { sky: [[110, 120, 140], [150, 160, 176]], ground: [100, 120, 110], rain: true });
add('window', 'win_sakura', 'Cherry blossom window', 150, { sky: [[170, 210, 240], [230, 236, 248]], ground: [140, 180, 110], petals: true });
add('window', 'win_city', 'City lights window', 200, { sky: [[20, 24, 50], [60, 50, 90]], ground: [40, 40, 56], city: true });
// wall art
add('art', 'art_none', 'Bare wall', 0, { none: true });
add('art', 'art_sunflower', 'Sunflower painting', 60, { paint: 'sunflower' });
add('art', 'art_cat', 'Cat portrait', 80, { paint: 'cat' });
add('art', 'art_mountain', 'Mountain painting', 80, { paint: 'mountain' });
add('art', 'art_abstract', 'Abstract shapes', 120, { paint: 'abstract' });
add('art', 'art_poster', 'Coffee poster', 50, { paint: 'poster' });
add('art', 'art_postcard', 'Your favourite postcard', 30, { paint: 'postcard' });
// lamps
add('lamp', 'lamp_none', 'No lamp', 0, { none: true });
add('lamp', 'lamp_paper', 'Paper lantern', 40, { kind: 'paper' });
add('lamp', 'lamp_pendant', 'Brass pendant', 70, { kind: 'pendant' });
add('lamp', 'lamp_fairy', 'Fairy lights', 90, { kind: 'fairy' });
add('lamp', 'lamp_chandelier', 'Little chandelier', 400, { kind: 'chandelier' });
add('lamp', 'lamp_star', 'Star lamp', 150, { kind: 'star' });
// rugs
add('rug', 'rug_none', 'Bare floor', 0, { none: true });
add('rug', 'rug_red', 'Round red rug', 40, { c: [190, 80, 80], shape: 'round' });
add('rug', 'rug_stripe', 'Striped rug', 60, { c: [90, 130, 170], c2: [236, 226, 200], shape: 'stripe' });
add('rug', 'rug_sheep', 'Sheepskin rug', 120, { c: [246, 242, 234], shape: 'fluffy' });
add('rug', 'rug_check', 'Picnic rug', 50, { c: [220, 90, 90], c2: [246, 240, 230], shape: 'check' });
add('rug', 'rug_flower', 'Flower rug', 90, { c: [240, 200, 120], shape: 'flower' });
// tables
add('table', 'table_round', 'Round wooden table', 0, { c: [170, 120, 80], kind: 'round' });
add('table', 'table_marble', 'Marble café table', 150, { c: [236, 236, 232], kind: 'cafe' });
add('table', 'table_picnic', 'Picnic table', 80, { c: [190, 140, 90], kind: 'long' });
add('table', 'table_kotatsu', 'Kotatsu', 250, { c: [150, 90, 70], kind: 'kotatsu' });
add('table', 'table_glass', 'Glass table', 200, { c: [200, 230, 240], kind: 'glass' });
// chairs
add('chair', 'chair_wood', 'Wooden chairs', 0, { c: [160, 110, 70], kind: 'wood' });
add('chair', 'chair_cushion', 'Cushioned chairs', 60, { c: [160, 110, 70], seat: [220, 120, 130], kind: 'wood' });
add('chair', 'chair_beanbag', 'Beanbags', 90, { c: [110, 150, 200], kind: 'bean' });
add('chair', 'chair_stool', 'Bar stools', 50, { c: [80, 80, 90], kind: 'stool' });
add('chair', 'chair_arm', 'Armchairs', 220, { c: [150, 70, 70], kind: 'arm' });
// sofas
add('sofa', 'sofa_none', 'No sofa', 0, { none: true });
add('sofa', 'sofa_velvet', 'Green velvet sofa', 300, { c: [70, 130, 100] });
add('sofa', 'sofa_pink', 'Pink sofa', 300, { c: [230, 150, 170] });
add('sofa', 'sofa_leather', 'Leather sofa', 500, { c: [130, 76, 50] });
add('sofa', 'sofa_futon', 'Futon', 150, { c: [220, 210, 190], low: true });
// plants
add('plant', 'plant_none', 'No plants', 0, { none: true });
add('plant', 'plant_monstera', 'Monstera', 60, { kind: 'monstera' });
add('plant', 'plant_cactus', 'Cactus friends', 30, { kind: 'cactus' });
add('plant', 'plant_fern', 'Fern', 40, { kind: 'fern' });
add('plant', 'plant_sunflower', 'Sunflowers', 50, { kind: 'sunflower' });
add('plant', 'plant_bonsai', 'Bonsai', 250, { kind: 'bonsai' });
// the corner
add('corner', 'corner_none', 'Empty corner', 0, { none: true });
add('corner', 'corner_espresso', 'Espresso machine', 300, { kind: 'espresso' });
add('corner', 'corner_records', 'Record player', 200, { kind: 'records' });
add('corner', 'corner_books', 'Bookshelf', 120, { kind: 'books' });
add('corner', 'corner_fire', 'Fireplace', 800, { kind: 'fire' });

const DEFAULT = Object.fromEntries(Object.keys(SLOTS).map((s) => [s, Object.values(ITEMS).find((i) => i.slot === s && i.price === 0).id]));
const FREE = Object.values(ITEMS).filter((i) => i.price === 0).map((i) => i.id);

async function get(uid) {
  const h = (await query('SELECT * FROM homes WHERE user_id = $1', [uid])).rows[0];
  if (!h) return null;
  return { ...h, layout: { ...DEFAULT, ...(h.layout ?? {}) }, owned: [...new Set([...FREE, ...(h.owned ?? [])])] };
}
async function open(uid, name) {
  const r = (await query('INSERT INTO homes (user_id, name) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1', [uid, name])).rowCount;
  if (r) await require('./achieve').award(uid, 'home_open').catch(() => {});
  return get(uid);
}

// ---------- drawing ----------
function wall(p, it) {
  const [r, g, b] = it.c;
  p.rect(0, 0, 200, 66, P(r, g, b));
  if (it.stripes) for (let x = 0; x < 200; x += 10) p.rect(x, 0, 4, 66, P(r * 0.9, g * 0.9, b * 0.9));
  if (it.bricks) for (let y = 0; y < 66; y += 6) for (let x = (y / 6) % 2 ? 0 : 6; x < 200; x += 12) { p.rect(x, y, 11, 5, P(r * 1.05, g * 1.05, b * 1.05)); }
  if (it.stars) for (let k = 0; k < 40; k += 1) p.px((k * 53) % 200, (k * 29) % 60, k % 3 ? 'rgb(220,220,180)' : 'rgb(255,250,220)');
  p.rect(0, 62, 200, 4, P(r * 0.75, g * 0.75, b * 0.75)); // skirting
}
function floor(p, it) {
  const [r, g, b] = it.c;
  for (let y = 66; y < 100; y += 1) p.rect(0, y, 200, 1, P(r * (0.9 + (y - 66) * 0.004), g * (0.9 + (y - 66) * 0.004), b * (0.9 + (y - 66) * 0.004)));
  if (it.checker) for (let y = 66; y < 100; y += 6) for (let x = ((y - 66) / 6) % 2 ? 0 : 8; x < 200; x += 16) p.rect(x, y, 8, 6, P(...it.c2));
  else if (it.carpet) for (let k = 0; k < 120; k += 1) p.px((k * 37) % 200, 66 + (k * 13) % 34, P(r * 1.08, g * 1.08, b * 1.08));
  else for (let y = 70; y < 100; y += 5) p.rect(0, y, 200, 1, P(r * 0.82, g * 0.82, b * 0.82));
}
function windowSlot(p, it) {
  const x0 = 14; const y0 = 10; const w = 44; const h = 36;
  for (let y = 0; y < h; y += 1) { const t = y / h; p.rect(x0, y0 + y, w, 1, P(it.sky[0][0] * (1 - t) + it.sky[1][0] * t, it.sky[0][1] * (1 - t) + it.sky[1][1] * t, it.sky[0][2] * (1 - t) + it.sky[1][2] * t)); }
  p.rect(x0, y0 + h - 8, w, 8, P(...it.ground));
  if (it.sun) p.disc(x0 + 34, y0 + 8, 4, 'rgb(255, 236, 150)');
  if (it.snow) for (let k = 0; k < 24; k += 1) p.px(x0 + (k * 17) % w, y0 + (k * 11) % (h - 8), 'rgb(250,250,255)');
  if (it.rain) for (let k = 0; k < 20; k += 1) p.rect(x0 + (k * 13) % w, y0 + (k * 7) % (h - 10), 1, 3, 'rgb(200,210,230)');
  if (it.petals) for (let k = 0; k < 18; k += 1) p.px(x0 + (k * 19) % w, y0 + (k * 9) % (h - 6), 'rgb(246,190,210)');
  if (it.city) for (let k = 0; k < 8; k += 1) { const bx = x0 + 2 + k * 5; const bh = 6 + (k * 7) % 12; p.rect(bx, y0 + h - 8 - bh, 4, bh, 'rgb(40,40,60)'); for (let j = 0; j < bh - 2; j += 3) p.px(bx + 1 + (j % 2), y0 + h - 8 - bh + 1 + j, 'rgb(250,220,120)'); }
  if (it.snow) p.disc(x0 + 34, y0 + 7, 3, 'rgb(240,236,200)');
  p.rect(x0 - 2, y0 - 2, w + 4, 2, 'rgb(240,236,226)'); p.rect(x0 - 2, y0 + h, w + 4, 3, 'rgb(240,236,226)');
  p.rect(x0 - 2, y0, 2, h, 'rgb(240,236,226)'); p.rect(x0 + w, y0, 2, h, 'rgb(240,236,226)'); p.rect(x0 + w / 2 - 1, y0, 2, h, 'rgb(240,236,226)'); p.rect(x0, y0 + h / 2 - 1, w, 2, 'rgb(240,236,226)');
}
function art(p, it, ctx) {
  if (it.none) return;
  const x0 = 74; const y0 = 12; const w = 26; const h = 20;
  p.rect(x0 - 2, y0 - 2, w + 4, h + 4, 'rgb(150, 104, 64)');
  p.rect(x0, y0, w, h, 'rgb(246, 240, 226)');
  if (it.paint === 'sunflower') { p.rect(x0, y0, w, h, 'rgb(150, 190, 220)'); p.rect(x0 + 12, y0 + 8, 2, 12, 'rgb(90,140,70)'); for (let a = 0; a < 8; a += 1) p.disc(x0 + 13 + Math.round(Math.cos(a) * 4), y0 + 7 + Math.round(Math.sin(a) * 4), 2, 'rgb(250,200,60)'); p.disc(x0 + 13, y0 + 7, 2, 'rgb(120,80,40)'); }
  if (it.paint === 'cat') { p.rect(x0, y0, w, h, 'rgb(230, 200, 160)'); p.disc(x0 + 13, y0 + 12, 6, 'rgb(236,150,74)'); p.rect(x0 + 8, y0 + 4, 3, 4, 'rgb(236,150,74)'); p.rect(x0 + 15, y0 + 4, 3, 4, 'rgb(236,150,74)'); p.px(x0 + 11, y0 + 11, 'rgb(40,30,30)'); p.px(x0 + 15, y0 + 11, 'rgb(40,30,30)'); }
  if (it.paint === 'mountain') { p.rect(x0, y0, w, h, 'rgb(180, 210, 236)'); for (let k = 0; k < w; k += 1) { const mh = 12 - Math.abs(k - 13); p.rect(x0 + k, y0 + h - Math.max(2, mh), 1, Math.max(2, mh), mh > 9 ? 'rgb(240,240,240)' : 'rgb(110,130,150)'); } }
  if (it.paint === 'abstract') { p.rect(x0, y0, w, h, 'rgb(246, 236, 210)'); p.disc(x0 + 8, y0 + 8, 5, 'rgb(220,90,80)'); p.rect(x0 + 13, y0 + 4, 9, 9, 'rgb(70,110,170)'); p.rect(x0 + 4, y0 + 15, 18, 3, 'rgb(240,190,60)'); }
  if (it.paint === 'poster') { p.rect(x0, y0, w, h, 'rgb(60, 40, 30)'); p.rect(x0 + 8, y0 + 7, 10, 8, 'rgb(240, 236, 226)'); p.rect(x0 + 18, y0 + 9, 3, 4, 'rgb(240, 236, 226)'); p.rect(x0 + 9, y0 + 8, 8, 2, 'rgb(150,90,50)'); }
  if (it.paint === 'postcard') {
    const C = require('./collect');
    if (ctx.postcard) C.drawItem(p, C.ITEMS[ctx.postcard], x0 + 1, y0 - 3);
    else { p.rect(x0 + 4, y0 + 4, w - 8, h - 8, 'rgb(230, 220, 200)'); p.rect(x0 + 18, y0 + 4, 4, 5, 'rgb(214, 110, 100)'); }
  }
}
function lamp(p, it) {
  if (it.none) return;
  const cx = 116;
  if (it.kind === 'fairy') { for (let x = 0; x < 200; x += 1) { const y = 4 + Math.round(Math.sin(x / 10) * 2); p.px(x, y, 'rgb(60,50,40)'); if (x % 7 === 0) p.px(x, y + 1, ['rgb(255,220,120)', 'rgb(255,150,150)', 'rgb(150,220,255)'][x % 3]); } return; }
  p.rect(cx, 0, 1, 10, 'rgb(60,50,40)');
  if (it.kind === 'paper') { p.disc(cx, 15, 6, 'rgb(250, 236, 200)'); p.rect(cx - 6, 14, 13, 1, 'rgb(220, 196, 150)'); }
  if (it.kind === 'pendant') { for (let k = 0; k < 6; k += 1) p.rect(cx - k, 10 + k, 1 + k * 2, 1, 'rgb(200, 160, 70)'); p.rect(cx - 2, 16, 5, 2, 'rgb(255, 240, 180)'); }
  if (it.kind === 'chandelier') { p.rect(cx - 10, 12, 21, 2, 'rgb(210, 180, 90)'); for (const dx of [-10, -5, 0, 5, 10]) { p.rect(cx + dx, 9, 1, 3, 'rgb(250, 240, 220)'); p.px(cx + dx, 8, 'rgb(255, 210, 110)'); } }
  if (it.kind === 'star') { require('./sprites').draw(p.g, 'star', cx - 5, 10, 'rgb(255, 224, 120)'); }
  p.g.fillStyle = 'rgba(255, 230, 160, 0.12)'; p.g.beginPath(); p.g.moveTo(cx - 4, 16); p.g.lineTo(cx - 30, 66); p.g.lineTo(cx + 30, 66); p.g.lineTo(cx + 4, 16); p.g.fill();
}
function rug(p, it) {
  if (it.none) return;
  const cx = 100; const cy = 86;
  if (it.shape === 'round' || it.shape === 'flower') {
    for (let y = -8; y <= 8; y += 1) { const w = Math.round(Math.sqrt(1 - (y / 9) ** 2) * 44); p.rect(cx - w, cy + y, w * 2, 1, P(...it.c)); }
    if (it.shape === 'flower') for (let a = 0; a < 6; a += 1) p.disc(cx + Math.round(Math.cos(a) * 20), cy + Math.round(Math.sin(a) * 4), 3, 'rgb(230,120,140)');
    else for (let y = -6; y <= 6; y += 1) { const w = Math.round(Math.sqrt(1 - (y / 7) ** 2) * 34); p.rect(cx - w, cy + y, 1, 1, 'rgb(240, 200, 120)'); p.rect(cx + w, cy + y, 1, 1, 'rgb(240, 200, 120)'); }
  } else if (it.shape === 'fluffy') {
    for (let k = 0; k < 60; k += 1) p.disc(cx - 40 + (k * 13) % 80, cy - 6 + (k * 7) % 12, 2, P(...it.c));
  } else {
    p.rect(cx - 44, cy - 8, 88, 16, P(...it.c));
    if (it.shape === 'stripe') for (let x = cx - 44; x < cx + 44; x += 8) p.rect(x, cy - 8, 4, 16, P(...it.c2));
    if (it.shape === 'check') for (let y = cy - 8; y < cy + 8; y += 4) for (let x = cx - 44 + ((y - cy) / 4 % 2 ? 4 : 0); x < cx + 44; x += 8) p.rect(x, y, 4, 4, P(...it.c2));
  }
}
function chairs(p, it, side) {
  const x = side < 0 ? 66 : 128; const base = 84;
  if (it.kind === 'bean') { p.disc(x + 4, base - 4, 7, P(...it.c)); p.disc(x + 2, base - 7, 4, P(it.c[0] * 1.1, it.c[1] * 1.1, it.c[2] * 1.1)); return; }
  if (it.kind === 'stool') { p.rect(x, base - 14, 10, 3, P(...it.c)); p.rect(x + 1, base - 11, 1, 11, P(...it.c)); p.rect(x + 8, base - 11, 1, 11, P(...it.c)); return; }
  if (it.kind === 'arm') { p.rect(x - 2, base - 18, 14, 18, P(...it.c)); p.rect(x - 4, base - 12, 4, 10, P(it.c[0] * 0.85, it.c[1] * 0.85, it.c[2] * 0.85)); p.rect(x + 10, base - 12, 4, 10, P(it.c[0] * 0.85, it.c[1] * 0.85, it.c[2] * 0.85)); return; }
  const back = side < 0 ? x : x + 9;
  p.rect(back, base - 20, 2, 20, P(...it.c)); p.rect(x, base - 10, 11, 2, P(...it.c)); p.rect(x, base - 8, 1, 8, P(...it.c)); p.rect(x + 10, base - 8, 1, 8, P(...it.c));
  if (it.seat) p.rect(x, base - 12, 11, 2, P(...it.seat));
}
function table(p, it) {
  const cx = 100; const top = 68;
  if (it.kind === 'kotatsu') { p.rect(cx - 20, top + 4, 40, 10, 'rgb(200, 80, 80)'); for (let x = cx - 20; x < cx + 20; x += 4) p.rect(x, top + 4, 2, 10, 'rgb(230, 120, 110)'); p.rect(cx - 22, top + 2, 44, 3, P(...it.c)); return; }
  if (it.kind === 'long') { p.rect(cx - 22, top, 44, 3, P(...it.c)); p.rect(cx - 18, top + 3, 2, 14, P(...it.c)); p.rect(cx + 16, top + 3, 2, 14, P(...it.c)); return; }
  if (it.kind === 'glass') { p.rect(cx - 16, top, 32, 2, 'rgba(200,230,240,0.8)'); p.rect(cx - 1, top + 2, 2, 14, 'rgb(170, 170, 180)'); p.rect(cx - 6, top + 15, 12, 2, 'rgb(170,170,180)'); return; }
  p.rect(cx - 14, top, 28, 3, P(...it.c)); p.rect(cx - 13, top + 3, 26, 1, P(it.c[0] * 0.8, it.c[1] * 0.8, it.c[2] * 0.8));
  p.rect(cx - 1, top + 4, 2, 12, it.kind === 'cafe' ? 'rgb(60,60,66)' : P(it.c[0] * 0.8, it.c[1] * 0.8, it.c[2] * 0.8)); p.rect(cx - 6, top + 15, 12, 2, it.kind === 'cafe' ? 'rgb(60,60,66)' : P(it.c[0] * 0.8, it.c[1] * 0.8, it.c[2] * 0.8));
}
function sofa(p, it) {
  if (it.none) return;
  const x0 = 150; const base = 80; const c = it.c; const dk = P(c[0] * 0.82, c[1] * 0.82, c[2] * 0.82);
  if (it.low) { p.rect(x0, base - 8, 44, 8, P(...c)); p.rect(x0, base - 14, 44, 6, dk); return; }
  p.rect(x0, base - 24, 44, 12, dk); p.rect(x0 + 2, base - 14, 40, 8, P(...c)); p.rect(x0 - 2, base - 18, 6, 14, dk); p.rect(x0 + 40, base - 18, 6, 14, dk);
  p.rect(x0 + 2, base - 6, 2, 6, 'rgb(80,60,40)'); p.rect(x0 + 40, base - 6, 2, 6, 'rgb(80,60,40)');
  p.rect(x0 + 8, base - 20, 10, 6, 'rgb(240, 220, 160)'); // cushion
}
function plant(p, it) {
  if (it.none) return;
  for (const x of [4, 188]) {
    const base = 64;
    p.rect(x, base - 8, 9, 8, 'rgb(196, 110, 70)'); p.rect(x - 1, base - 9, 11, 2, 'rgb(210, 126, 84)');
    if (it.kind === 'monstera') for (let k = 0; k < 5; k += 1) p.disc(x + 4 + (k % 3 - 1) * 4, base - 14 - k * 3, 3, k % 2 ? 'rgb(70,140,80)' : 'rgb(90,160,90)');
    if (it.kind === 'cactus') { p.rect(x + 3, base - 20, 3, 12, 'rgb(90,150,90)'); p.rect(x, base - 16, 3, 2, 'rgb(90,150,90)'); p.rect(x, base - 19, 1, 3, 'rgb(90,150,90)'); p.px(x + 4, base - 21, 'rgb(240,130,150)'); }
    if (it.kind === 'fern') for (let k = -4; k <= 4; k += 1) p.rect(x + 4 + k, base - 10 - (6 - Math.abs(k)) * 2, 1, (6 - Math.abs(k)) * 2, 'rgb(100,160,90)');
    if (it.kind === 'sunflower') for (let k = 0; k < 2; k += 1) { p.rect(x + 2 + k * 4, base - 22, 1, 14, 'rgb(90,140,70)'); p.disc(x + 2 + k * 4, base - 23, 2, 'rgb(250,200,60)'); p.px(x + 2 + k * 4, base - 23, 'rgb(120,80,40)'); }
    if (it.kind === 'bonsai') { p.rect(x + 4, base - 14, 1, 6, 'rgb(110,80,50)'); p.disc(x + 2, base - 16, 3, 'rgb(80,140,80)'); p.disc(x + 7, base - 17, 3, 'rgb(90,150,90)'); }
  }
}
function corner(p, it) {
  if (it.none) return;
  const x = 18; const base = 64;
  p.rect(x - 6, base - 12, 34, 12, 'rgb(150, 104, 70)'); p.rect(x - 6, base - 13, 34, 2, 'rgb(176, 126, 86)');
  if (it.kind === 'espresso') { p.rect(x + 2, base - 26, 18, 13, 'rgb(190, 190, 196)'); p.rect(x + 4, base - 24, 14, 3, 'rgb(60,60,66)'); p.rect(x + 9, base - 18, 4, 3, 'rgb(60,60,66)'); p.rect(x + 9, base - 15, 4, 2, 'rgb(236,226,206)'); }
  if (it.kind === 'records') { p.rect(x + 1, base - 18, 20, 5, 'rgb(130,80,50)'); p.disc(x + 9, base - 19, 4, 'rgb(30,30,34)'); p.px(x + 9, base - 19, 'rgb(220,90,90)'); p.rect(x + 16, base - 22, 1, 4, 'rgb(200,200,200)'); }
  if (it.kind === 'books') { for (let k = 0; k < 7; k += 1) p.rect(x - 4 + k * 4, base - 26 + (k % 3), 3, 13 - (k % 3), ['rgb(190,70,70)', 'rgb(70,110,170)', 'rgb(220,180,80)', 'rgb(90,150,100)'][k % 4]); }
  if (it.kind === 'fire') { p.rect(x - 6, base - 34, 34, 34, 'rgb(170, 110, 90)'); p.rect(x, base - 24, 22, 20, 'rgb(40, 30, 30)'); p.disc(x + 11, base - 8, 5, 'rgb(250, 150, 60)'); p.disc(x + 11, base - 11, 3, 'rgb(255, 220, 120)'); p.rect(x - 8, base - 36, 38, 3, 'rgb(130, 90, 70)'); }
}
function shelf(p, items) {
  const C = require('./collect');
  p.rect(116, 40, 80, 3, 'rgb(150, 104, 70)'); p.rect(118, 43, 2, 4, 'rgb(120, 84, 56)'); p.rect(192, 43, 2, 4, 'rgb(120, 84, 56)');
  items.slice(0, 3).forEach((id, i) => { if (C.ITEMS[id]) C.drawItem(p, C.ITEMS[id], 122 + i * 24, 17); });
}

async function picture(h, owner = {}) {
  const lay = h.layout;
  const show = (await query("SELECT showcase FROM wallets WHERE guild_id = '0' AND user_id = $1", [h.user_id])).rows[0]?.showcase ?? [];
  const postcard = show.find((i) => i.startsWith('card_')) ?? (await query("SELECT item FROM collection WHERE user_id = $1 AND item LIKE 'card_%' ORDER BY first_at LIMIT 1", [h.user_id])).rows[0]?.item;
  const pet = (await query("SELECT type, wearing FROM pets WHERE guild_id = '0' AND user_id = $1", [h.user_id])).rows[0];
  const cv = require('./namecard').getCanvas();
  const petImg = pet && cv ? await cv.loadImage(require('path').join(__dirname, '..', 'assets', 'pets', 'mini', `${pet.type}${pet.wearing ? `-${pet.wearing}` : ''}.png`)).catch(() => null) : null;
  return require('./pixgrid').render(200, 100, (p) => {
    const it = (s) => ITEMS[lay[s]] ?? ITEMS[DEFAULT[s]];
    wall(p, it('wall')); floor(p, it('floor')); windowSlot(p, it('window')); art(p, it('art'), { postcard });
    shelf(p, show); corner(p, it('corner')); plant(p, it('plant')); rug(p, it('rug')); sofa(p, it('sofa'));
    chairs(p, it('chair'), -1); table(p, it('table')); chairs(p, it('chair'), 1);
    // two cups on the table
    p.rect(92, 64, 4, 4, 'rgb(246, 240, 226)'); p.rect(104, 64, 4, 4, 'rgb(230, 150, 160)');
    if (petImg) p.g.drawImage(petImg, Math.round(100 - petImg.width / 2 - 18), 94 - petImg.height);
    lamp(p, it('lamp'));
    // a sign over the door with the name
    p.stroke = 'rgba(30, 22, 16, 0.55)';
    p.text(4, 96, `${owner.name ?? 'Someone'}'s home café`, 6, 'rgb(250, 240, 220)', 120);
    if (h.visits) p.right(196, 96, `${h.visits} visit${h.visits === 1 ? '' : 's'} · ${h.hearts} hearts`, 5, 'rgb(250, 240, 220)', 80);
  }, 'home.png');
}

module.exports = { SLOTS, ITEMS, DEFAULT, get, open, picture };
