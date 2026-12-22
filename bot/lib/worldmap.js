// v1.3 #64, #81, #95 · redrawn bigger: the Airi world map in pixel art, 1920×1200.
// A cozy archipelago with sea depths, beaches, forests and mountains (snow in winter). The Grand Café is the
// flagship on the middle island; Regional HQs are lighthouses placed by their timezone; every open café is a
// building on its own plot (a cottage that grows into a house and a big café with its level), with warm windows
// and chimney smoke when it served drinks in the last 30 days, ⭐ for trophies, a gold ring for your passport
// stamps and a pin on your own café. Plots are spread over the whole world and a café keeps its plot as the
// world grows. Used by /world map, the Activity's Map tab and the v1.3 Update Log banner.
const { query } = require('../db');

const SCALE = 4;                              // px per cell
const W = 480; const H = 300;                 // cells → 1920×1200
const TOP = 24; const BOT = 266;              // the map runs between the title band and the legend
const MH = BOT - TOP;

const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rnd = (seed) => { let x = seed || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) % 100000) / 100000; }; };
const lattice = (ix, iy, seed) => (hash(`${ix},${iy},${seed}`) % 10000) / 10000;
function noise(x, y, seed) {                  // smooth value noise, 0..1
  const ix = Math.floor(x); const iy = Math.floor(y); const fx = x - ix; const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx); const sy = fy * fy * (3 - 2 * fy);
  const a = lattice(ix, iy, seed) + (lattice(ix + 1, iy, seed) - lattice(ix, iy, seed)) * sx;
  const b = lattice(ix, iy + 1, seed) + (lattice(ix + 1, iy + 1, seed) - lattice(ix, iy + 1, seed)) * sx;
  return a + (b - a) * sy;
}
const fbm = (x, y) => 0.55 * noise(x / 32, y / 32, 1) + 0.3 * noise(x / 14, y / 14, 2) + 0.15 * noise(x / 6, y / 6, 3);

// The land (map cells: x 0..W, y 0..MH): soft blobs plus noise, so the coasts look drawn by hand. Always the same.
const BLOBS = [   // [x, y, rx, ry, weight] as fractions of the map
  [0.50, 0.51, 0.135, 0.18, 1], [0.45, 0.59, 0.07, 0.1, 0.6], [0.56, 0.44, 0.065, 0.085, 0.6],                       // Café Island, in the middle
  [0.165, 0.29, 0.13, 0.17, 1], [0.10, 0.20, 0.075, 0.1, 0.7], [0.235, 0.385, 0.065, 0.1, 0.6],                      // the west
  [0.235, 0.73, 0.075, 0.17, 0.95], [0.205, 0.845, 0.05, 0.085, 0.6],                                                 // the south-west
  [0.465, 0.125, 0.095, 0.075, 0.85], [0.545, 0.155, 0.05, 0.06, 0.6], [0.31, 0.075, 0.05, 0.045, 0.6],              // the north
  [0.78, 0.26, 0.15, 0.17, 1], [0.87, 0.365, 0.085, 0.12, 0.7], [0.695, 0.395, 0.055, 0.085, 0.5], [0.945, 0.50, 0.022, 0.085, 0.7], // the east
  [0.83, 0.78, 0.095, 0.11, 0.9], [0.915, 0.895, 0.028, 0.045, 0.6], [0.39, 0.865, 0.04, 0.05, 0.6], [0.615, 0.835, 0.038, 0.05, 0.6], [0.685, 0.625, 0.025, 0.04, 0.55],
].map(([x, y, rx, ry, w]) => [x * W, y * MH, rx * W, ry * MH, w]);
let T = null;                                 // terrain, worked out once
function terrain() {
  if (T) return T;
  const n = W * MH; const field = new Float32Array(n); const land = new Uint8Array(n);
  for (let y = 0; y < MH; y += 1) for (let x = 0; x < W; x += 1) {
    let f = 0;
    for (const [cx, cy, rx, ry, w] of BLOBS) { const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2; if (d < 9) f += w * Math.exp(-d); }
    f += (fbm(x, y) - 0.5) * 0.62;
    const edge = Math.min(x, W - 1 - x, y, MH - 1 - y); if (edge < 10) f -= (10 - edge) * 0.07;
    field[y * W + x] = f; land[y * W + x] = f > 0.48 ? 1 : 0;
  }
  // distance to the coast (for sea depths and beaches)
  const dist = new Int16Array(n).fill(99); const q = [];
  for (let i = 0; i < n; i += 1) if (land[i]) { dist[i] = 0; q.push(i); }
  for (let h = 0; h < q.length; h += 1) {
    const i = q[h]; const x = i % W; const y = (i - x) / W;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx; const ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= MH) continue;
      const j = ny * W + nx; if (!land[j] && dist[j] > dist[i] + 1) { dist[j] = dist[i] + 1; q.push(j); }
    }
  }
  const coast = new Uint8Array(n);           // land cells within 1 of the sea
  for (let y = 0; y < MH; y += 1) for (let x = 0; x < W; x += 1) {
    const i = y * W + x; if (!land[i]) continue;
    for (let dy = -1; dy <= 1 && !coast[i]; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const nx = x + dx; const ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= MH || !land[ny * W + nx]) { coast[i] = 1; break; } }
  }
  T = { field, land, dist, coast, slots: null };
  T.slots = plots(); T.decor = decorations();
  return T;
}
const isLand = (x, y) => { const t = terrain(); return x >= 0 && y >= 0 && x < W && y < MH && t.land[Math.round(y) * W + Math.round(x)] === 1; };
const land = () => terrain().land;
const solid = (x, y, x0, x1, y0, y1, beach = true) => {
  const t = T;
  for (let dy = y0; dy <= y1; dy += 1) for (let dx = x0; dx <= x1; dx += 1) {
    const xx = x + dx; const yy = y + dy; const i = yy * W + xx;
    if (xx < 0 || yy < 0 || xx >= W || yy >= MH || !t.land[i] || (!beach && t.coast[i])) return false;
  }
  return true;
};

// Building plots: evenly spaced spots on land (Poisson disc), in a fixed shuffled order
const GAP = 6.6;                              // cells between neighbouring plots
function plots() {
  const r = rnd(9001); const out = [];
  const cell = GAP / Math.SQRT2; const gw = Math.ceil(W / cell); const gh = Math.ceil(MH / cell); const grid = new Int32Array(gw * gh).fill(-1);
  const fits = (x, y) => {
    if (!solid(x, y, -3, 3, -6, 1)) return false;
    const gx = Math.floor(x / cell); const gy = Math.floor(y / cell);
    for (let yy = Math.max(0, gy - 2); yy <= Math.min(gh - 1, gy + 2); yy += 1) for (let xx = Math.max(0, gx - 2); xx <= Math.min(gw - 1, gx + 2); xx += 1) {
      const k = grid[yy * gw + xx]; if (k >= 0 && (out[k][0] - x) ** 2 + ((out[k][1] - y) * 1.12) ** 2 < GAP * GAP) return false;
    }
    return true;
  };
  for (let tries = 0; tries < 120000; tries += 1) {
    const x = 6 + Math.floor(r() * (W - 12)); const y = 9 + Math.floor(r() * (MH - 12));
    if (!fits(x, y)) continue;
    grid[Math.floor(y / cell) * gw + Math.floor(x / cell)] = out.length; out.push([x, y]);
  }
  for (let i = out.length - 1; i > 0; i -= 1) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
// Trees, mountains, boats: fixed spots, drawn only where no building stands
function decorations() {
  const r = rnd(77); const t = T; const out = [];
  for (let k = 0; k < 5000; k += 1) {
    const x = 3 + Math.floor(r() * (W - 6)); const y = 5 + Math.floor(r() * (MH - 6)); const i = y * W + x;
    if (!t.land[i] || t.coast[i]) continue;
    const f = t.field[i];
    if (f > 1.0 && r() < 0.3 && solid(x, y, -3, 3, -4, 0, false)) out.push({ kind: 'mountain', x, y });
    else if (noise(x / 11, y / 11, 5) > 0.55 && solid(x, y, -1, 1, -3, 0, false)) out.push({ kind: 'tree', x, y });
  }
  for (let k = 0; k < 600 && out.filter((d) => d.kind === 'boat').length < 11; k += 1) {
    const x = 12 + Math.floor(r() * (W - 24)); const y = 12 + Math.floor(r() * (MH - 24));
    if (t.dist[y * W + x] >= 5 && t.dist[y * W + x] < 18) out.push({ kind: 'boat', x, y, flip: r() < 0.5 });
  }
  return out.sort((a, b) => a.y - b.y);
}

function tzX(tz) {
  const off = require('./hqleague').offsetHours(tz);
  return Math.round(30 + ((off + 11) / 25) * (W - 60));
}

async function data(uid = null) {
  const main = (await query("SELECT * FROM hqs WHERE status = 'main' LIMIT 1")).rows[0] ?? null;
  const hqs = (await query("SELECT * FROM hqs WHERE status IN ('trial', 'active') ORDER BY decided_at")).rows;
  const cafes = (await query(`SELECT c.guild_id, c.name, c.level, coalesce(o.n, 0)::int AS cups, coalesce(t.n, 0)::int AS trophies
    FROM cafes c
    LEFT JOIN (SELECT guild_id, count(*) AS n FROM orders WHERE status = 'served' AND served_at > now() - interval '30 days' GROUP BY guild_id) o ON o.guild_id = c.guild_id
    LEFT JOIN (SELECT guild_id, count(*) AS n FROM cafe_trophies GROUP BY guild_id) t ON t.guild_id = c.guild_id
    WHERE c.is_open AND NOT c.popup ORDER BY c.opened_at NULLS LAST, c.guild_id LIMIT 2000`)).rows;
  const stamps = uid ? new Set((await query('SELECT guild_id FROM passport WHERE user_id = $1', [uid])).rows.map((r) => r.guild_id)) : new Set();
  const r = await require('./worldroad').get().catch(() => null);
  const total = (await query('SELECT count(*)::int AS n FROM cafes WHERE is_open')).rows[0].n;
  return { main, hqs, cafes, stamps, road: r, total };
}

const MAIN_AT = () => [Math.round(0.5 * W), Math.round(0.54 * MH)];
const HALF = { 1: 2.5, 2: 4, 3: 6 };          // half a building's width, in cells: bigger cafés keep more room around them
const sizeOf = (lv) => (lv >= 15 ? 3 : lv >= 6 ? 2 : 1);
// Where everything goes (also used for the list under /world map). A café's plot comes from its server id, so it
// stays put as new cafés open; if that plot is taken it takes the next free one. Bigger cafés settle first.
// When the world is full, the quietest cafés wait off the map (counted in spots.more).
function layout(d, { here = null } = {}) {
  const t = terrain(); const taken = new Uint8Array(t.slots.length); const spots = []; const bigs = [];
  const reserve = (x, y, rad) => t.slots.forEach(([sx, sy], k) => { if ((sx - x) ** 2 + ((sy - y) * 1.15) ** 2 < rad * rad) taken[k] = 1; });
  const [mx, my] = MAIN_AT();
  if (d.main) { spots.push({ kind: 'main', id: d.main.guild_id, name: 'The Grand Café', sub: d.main.name, x: mx, y: my, here: here === d.main.guild_id }); reserve(mx, my, 27); bigs.push([mx, my, 17]); }
  for (const h of d.hqs) {
    const tx = tzX(h.timezone); const ty = 30 + (hash(h.guild_id) % (MH - 60));
    let best = -1; let bd = Infinity;
    t.slots.forEach(([sx, sy], k) => { if (taken[k]) return; const dd = (sx - tx) ** 2 * 4 + (sy - ty) ** 2; if (dd < bd) { bd = dd; best = k; } });
    if (best < 0) continue;
    const [x, y] = t.slots[best]; reserve(x, y, 11); bigs.push([x, y, 3]);
    spots.push({ kind: 'hq', id: h.guild_id, name: h.name, sub: `${h.lang ?? ''}${h.timezone ? ` · ${h.timezone}` : ''}`, trial: h.status === 'trial', x, y, here: here === h.guild_id });
  }
  const hqIds = new Set([d.main?.guild_id, ...d.hqs.map((h) => h.guild_id)]);
  const all = d.cafes.filter((c) => !hqIds.has(c.guild_id)).map((c, i) => ({ c, i, size: sizeOf(Number(c.level ?? 1)) }));
  const landmarks = new Set([...all].sort((a, b) => b.c.cups - a.c.cups).slice(0, 12).map((e) => e.c.guild_id));
  const base = taken.slice(); const bigs0 = bigs.slice();
  // Bigger cafés settle first, each on the plot its server id points to (or the next free one).
  const place = (list, cap) => {
    const tk = base.slice(); const bg = bigs0.slice(); const out = []; let fail = 0;
    const res = (x, y, rad) => t.slots.forEach(([sx, sy], k) => { if ((sx - x) ** 2 + ((sy - y) * 1.15) ** 2 < rad * rad) tk[k] = 1; });
    const sized = list.map((e) => ({ ...e, size: landmarks.has(e.c.guild_id) ? e.size : Math.min(e.size, cap) }))
      .sort((a, b) => (b.c.guild_id === here) - (a.c.guild_id === here) || b.size - a.size || a.i - b.i);
    for (const { c, size } of sized) {
      let k = hash(`plot:${c.guild_id}`) % t.slots.length; let n = 0;
      const clash = (x, y) => size > 1 && bg.some(([bx, by, br]) => (bx - x) ** 2 + ((by - y) * 1.15) ** 2 < (br + HALF[size] + 1) ** 2);
      while ((tk[k] || clash(...t.slots[k])) && n < t.slots.length) { k = (k + 1) % t.slots.length; n += 1; }
      if (tk[k] || n >= t.slots.length) { fail += 1; continue; }
      tk[k] = 1; const [x, y] = t.slots[k];
      if (size > 1) { res(x, y, HALF[size] + 3.2); bg.push([x, y, HALF[size]]); }
      out.push({ kind: 'cafe', id: c.guild_id, name: c.name, cups: c.cups, trophies: c.trophies, level: Number(c.level ?? 1), size,
        busy: c.cups > 0, stamp: d.stamps.has(c.guild_id), here: here === c.guild_id, x, y });
    }
    return { out, fail };
  };
  // A crowded world: first the buildings get smaller (the 12 busiest keep their size as landmarks); if it's still
  // full, the quietest cafés wait off the map. Yours always shows.
  let r = null;
  for (const cap of [3, 2, 1]) { r = place(all, cap); if (!r.fail) break; }
  let more = 0;
  if (r.fail) {
    const free = base.reduce((a, v) => a + (v ? 0 : 1), 0);
    let keepN = Math.min(all.length, Math.floor(free * 0.9));
    const ranked = [...all].sort((a, b) => (b.c.guild_id === here) - (a.c.guild_id === here) || b.c.cups - a.c.cups || b.size - a.size || a.i - b.i);
    for (;;) { r = place(ranked.slice(0, keepN), 1); if (!r.fail || keepN < 10) break; keepN -= Math.max(1, r.fail); }
    more = all.length - r.out.length;
  }
  spots.push(...r.out);
  spots.more = more;
  return spots;
}

// ---------------- drawing ----------------
const C = {
  deep: [80, 146, 178], mid: [104, 172, 198], shallow: [140, 204, 214], foam: [214, 238, 238], glint: [178, 222, 232],
  sand: [238, 220, 172], sand2: [226, 204, 152], grass: [150, 192, 110], grass2: [138, 182, 100], grass3: [162, 200, 120], meadow: [176, 206, 124],
  snow: [238, 242, 246], snow2: [218, 228, 238], wall: 'rgb(250, 242, 226)', ink: 'rgb(62, 42, 32)',
  lit: 'rgb(255, 214, 110)', dark: 'rgb(110, 122, 142)', door: 'rgb(120, 78, 52)', gold: 'rgb(250, 204, 80)', paper: 'rgb(248, 238, 216)', line: 'rgb(214, 192, 160)',
  tree: 'rgb(82, 140, 82)', tree2: 'rgb(66, 118, 72)', trunk: 'rgb(118, 84, 58)', rock: 'rgb(150, 140, 136)', rock2: 'rgb(118, 108, 108)', snowy: 'rgb(248, 250, 253)',
};
const ROOFS = [[196, 92, 78], [86, 120, 182], [92, 150, 96], [150, 92, 142], [206, 140, 70], [70, 148, 150], [180, 110, 90]];
const rgb = (a, k = 1) => `rgb(${Math.round(a[0] * k)}, ${Math.round(a[1] * k)}, ${Math.round(a[2] * k)})`;
const winterNow = () => [11, 0, 1].includes(new Date().getUTCMonth());

// little sprites: one string per row, '.' is empty; (x, y) = bottom centre; z = cells per sprite pixel
function sprite(p, rows, x, y, pal, z = 1) {
  const w = rows[0].length; const h = rows.length; const x0 = Math.round(x - Math.floor(w / 2) * z); const y0 = Math.round(y - (h - 1) * z);
  for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) { const ch = rows[j][i]; if (ch !== '.' && pal[ch]) p.rect(x0 + i * z, y0 + j * z, z, z, pal[ch]); }
}
const BUILD = {
  1: ['...C.', '.RRC.', 'RRRRR', 'WWWWW', 'WLWDW', 'WWWDW'],
  2: ['.....C.', '..RRRC.', '.RRRRR.', 'RRRRRRR', 'rrrrrrr', 'WLWWWLW', 'WWWDWWW', 'WLWDWLW'],
  3: ['....GGG....', '..RRRRRRC..', '.RRRRRRRRR.', 'RRRRRRRRRRR', 'rrrrrrrrrrr', 'WLLWWWWWLLW', 'AaAaAaAaAaA', 'WLLWWDWWLLW', 'WLLWWDWWLLW'],
};
const roofOf = (s) => ROOFS[hash(s.id) % ROOFS.length];
function building(p, s, winter, z = 1) {
  const roof = roofOf(s); const rows = BUILD[s.size]; const w = rows[0].length;
  const pal = { R: rgb(roof), r: rgb(roof, 0.78), W: C.wall, L: s.busy ? C.lit : C.dark, D: C.door, C: 'rgb(150, 110, 90)', G: C.gold, A: rgb(roof), a: C.wall };
  p.rect(s.x - Math.floor(w / 2) * z, s.y + z, w * z, z, 'rgba(50, 40, 30, 0.2)'); // shadow
  sprite(p, rows, s.x, s.y, pal, z);
  const top = rows.findIndex((r) => r.includes('R')); const rr = rows[top];
  if (winter) p.rect(s.x + (rr.indexOf('R') - Math.floor(w / 2)) * z, s.y - (rows.length - 1 - top) * z, (rr.lastIndexOf('R') - rr.indexOf('R') + 1) * z, z, C.snowy);
  if (s.busy) {                             // chimney smoke
    const ci = rows.findIndex((r) => r.includes('C')); const cx = s.x + (rows[ci].indexOf('C') - Math.floor(w / 2)) * z; const cy = s.y - (rows.length - 1 - ci) * z;
    p.rect(cx, cy - 2 * z, z, z, 'rgba(255, 255, 255, 0.8)'); p.rect(cx + z, cy - 4 * z, z, z, 'rgba(255, 255, 255, 0.55)'); p.rect(cx, cy - 6 * z, z, z, 'rgba(255, 255, 255, 0.3)');
  }
  if (s.trophies) star(p, s.x, s.y - rows.length - 4);
}
function star(p, x, y) { sprite(p, ['..G..', 'GGGGG', '.GGG.', '.G.G.'], x, y + 2, { G: C.gold }); }
function beams(p, x, y, len = 13) {         // a lighthouse's light, fading out over the water
  for (let k = 2; k <= len; k += 1) {
    const a = 0.62 * (1 - k / (len + 1)); const hh = Math.round(k * 0.3);
    p.rect(x - k, y - hh, 1, hh * 2 + 1, `rgba(255, 238, 160, ${a.toFixed(2)})`); p.rect(x + k, y - hh, 1, hh * 2 + 1, `rgba(255, 238, 160, ${a.toFixed(2)})`);
  }
}
const LIGHT = ['..G..', '.GGG.', 'BBBBB', '.WLW.', '.WWW.', '.RRR.', '.WWW.', '.WWW.', '.RRR.', '.WWW.', '.WWW.', '.WDW.', 'SSSSS'];
function lighthouse(p, s, winter) {
  const { x, y } = s; const band = s.trial ? 'rgb(110, 170, 120)' : 'rgb(200, 84, 74)';
  beams(p, x, y - 9);
  sprite(p, LIGHT, x, y, { G: C.gold, B: 'rgb(70, 80, 120)', W: C.wall, L: C.lit, R: band, D: C.door, S: 'rgb(150, 140, 136)' });
  if (winter) p.rect(x - 2, y - 10, 5, 1, C.snowy);
}
const GRAND = [
  '..............F..............',
  '..............FF.............',
  '..............FFF............',
  '..............G..............',
  '.............GGG.............',
  '............DDDDD............',
  '...T.......DDDDDDD.......T...',
  '..TTT.....DDDDDDDDD.....TTT..',
  '.TTTTT...DDDDDDDDDDD...TTTTT.',
  '.RRRRR..DDDDDDDDDDDDD..RRRRR.',
  '.WWLWW.RRRRRRRRRRRRRRR.WWLWW.',
  '.WWWWWRRRRRRRRRRRRRRRRRWWWWW.',
  '.WWLWWrrrrrrrrrrrrrrrrrWWLWW.',
  '.WWWWWWWWWWWWWWWWWWWWWWWWWWW.',
  '.WWLWWWLLWWLLWWWWWLLWWLLWWLW.',
  '.WWWWWWLLWWLLWWWWWLLWWLLWWWW.',
  '.WWLWWWWWWWWWWWWWWWWWWWWWWLW.',
  '.WWWWAaAaAaAaAaAaAaAaAaAaWWW.',
  '.WWLWWLLWWWWWDDDDDWWWWWLLWLW.',
  '.WWWWWLLWWWWWDDDDDWWWWWLLWWW.',
  'SSSSSSSSSSSSSSSSSSSSSSSSSSSSS',
];
function grand(p, s, winter) {
  const { x, y } = s;
  p.g.fillStyle = 'rgba(255, 232, 150, 0.22)'; p.g.beginPath(); p.g.ellipse(x, y - 9, 26, 17, 0, 0, Math.PI * 2); p.g.fill();
  sprite(p, GRAND, x, y, { F: 'rgb(232, 96, 90)', G: C.gold, D: 'rgb(122, 168, 196)', T: 'rgb(196, 92, 78)', R: 'rgb(196, 92, 78)', r: 'rgb(160, 74, 64)', W: C.wall, L: C.lit, A: 'rgb(196, 92, 78)', a: C.wall, S: 'rgb(214, 196, 168)' });
  if (winter) { p.rect(x - 7, y - 11, 15, 1, C.snowy); p.rect(x - 13, y - 11, 5, 1, C.snowy); p.rect(x + 9, y - 11, 5, 1, C.snowy); p.rect(x - 1, y - 15, 3, 1, C.snowy); }
}
const PIN = ['.PPP.', 'PPPPP', 'PPWPP', 'PPPPP', '.PPP.', '..P..', '..P..'];
function pin(p, x, y, z = 1) { sprite(p, PIN, x, y, { P: 'rgb(226, 72, 86)', W: 'rgb(255, 255, 255)' }, z); }
function ring(p, x, y, r, c) { p.ring(Math.round(x), Math.round(y), r, c); }
function tree(p, x, y, winter, north) {
  if (winter && north) sprite(p, ['.S.', 'SNS', 'NNN', '.t.'], x, y, { S: C.snowy, N: 'rgb(70, 116, 86)', t: C.trunk });
  else sprite(p, ['.T.', 'TTT', 'TtT', '.k.'], x, y, { T: C.tree, t: C.tree2, k: C.trunk });
}
function mountain(p, x, y, winter) {
  sprite(p, ['...S...', '..SSS..', '.MSMMm.', 'MMMMMmm', 'MMMMmmm'], x, y, { S: winter ? C.snowy : 'rgb(196, 190, 186)', M: C.rock, m: C.rock2 });
}
function boat(p, x, y, flip) {
  sprite(p, flip ? ['..s..', '.ssm.', 'bbbbb', '.bbb.'] : ['..s..', '.mss.', 'bbbbb', '.bbb.'], x, y, { s: 'rgb(250, 246, 236)', m: 'rgb(150, 110, 80)', b: 'rgb(150, 96, 64)' });
}
function compass(p, x, y) {
  p.g.fillStyle = 'rgba(255, 255, 255, 0.16)'; p.g.beginPath(); p.g.arc(x, y, 11, 0, Math.PI * 2); p.g.fill();
  sprite(p, ['....N....', '....N....', '...NNN...', '...NNN...', 'WWWWoEEEE', '...SSS...', '...SSS...', '....S....', '....S....'], x, y + 4,
    { N: 'rgb(226, 72, 86)', S: 'rgb(250, 246, 236)', W: 'rgb(250, 246, 236)', E: 'rgb(250, 246, 236)', o: C.gold });
}

// labels: a paper tag with the name; tries below, above, right and left, and skips one that would cover another
function tagger(p, boxes) {
  return (x, y, text, size, { up = 8, down = 3, side = 5, maxw = 90, color = C.ink, fill = 'rgb(252, 247, 236)', edge = 'rgb(176, 140, 110)' } = {}) => {
    p.font = 'Pixel'; p.stroke = null;
    let sz = size; while (p.measure(text, sz) > maxw && sz > 3.5) sz -= 0.25;
    const tw = Math.ceil(p.measure(text, sz)) + 5; const th = Math.ceil(sz) + 3;
    const tries = [[x - tw / 2, y + down], [x - tw / 2, y - up - th], [x + side, y - th / 2 - 3], [x - side - tw, y - th / 2 - 3]];
    for (const [bx0, by0] of tries) {
      const bx = Math.round(bx0); const by = Math.round(by0); const b = [bx - 1, by - 1, bx + tw + 1, by + th + 2];
      if (bx < 2 || bx + tw > W - 2 || by < TOP + 2 || by + th > BOT - 2) continue;
      if (boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) continue;
      boxes.push(b);
      p.rect(bx + 1, by + 1, tw, th, 'rgba(40, 28, 20, 0.22)');
      p.rect(bx + 1, by, tw - 2, th, edge); p.rect(bx, by + 1, tw, th - 2, edge);
      p.rect(bx + 1, by + 1, tw - 2, th - 2, fill);
      p.text(bx + 2.5, by + th / 2 + 0.3, text, sz, color);
      return true;
    }
    return false;
  };
}
// names the pixel font can write (Latin, Greek, Cyrillic); emojis and decorations come off
function nameFor(s) {
  const t = String(s ?? '').replace(/<a?:\w+:\d+>/g, '').replace(/[^\p{L}\p{N} '&.,!?·\-]/gu, '').replace(/\s+/g, ' ').trim();
  if (!/[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF]/.test(t)) return null;
  return t.length > 24 ? `${t.slice(0, 23)}…` : t;
}

function base(winter) {
  const t = terrain(); t.base = t.base ?? {};
  if (t.base[winter]) return t.base[winter];
  const px = new Uint8ClampedArray(W * MH * 4);
  for (let y = 0; y < MH; y += 1) for (let x = 0; x < W; x += 1) {
    const i = y * W + x; let c;
    if (!t.land[i]) {
      const dd = t.dist[i];
      c = dd <= 1 ? C.foam : dd <= 3 ? C.shallow : dd <= 10 ? C.mid : C.deep;
      if (dd > 3 && (hash(`w${x >> 1},${y}`) % 97 === 0)) c = C.glint;
    } else {
      const f = t.field[i]; const north = y < MH * 0.2 + noise(x / 16, 0, 9) * 16;
      if (t.coast[i]) c = (x + y) % 5 === 0 ? C.sand2 : C.sand;
      else if (winter && north) c = (hash(`${x},${y}`) % 9 === 0) ? C.snow2 : C.snow;
      else { const v = noise(x / 7, y / 7, 4); c = f > 1.05 ? C.grass2 : v > 0.62 ? C.meadow : v < 0.3 ? C.grass2 : (hash(`${x},${y}`) % 11 === 0 ? C.grass3 : C.grass); }
    }
    const k = i * 4; px[k] = c[0]; px[k + 1] = c[1]; px[k + 2] = c[2]; px[k + 3] = 255;
  }
  t.base[winter] = px;
  return px;
}

async function picture(uid = null, { name = 'world_map.png', title = 'The Airi world', here = null, data: given = null } = {}) {
  const d = given ?? await module.exports.data(uid); const t = terrain(); const spots = layout(d, { here }); // (module.exports so the banner tool can give sample data)
  const winter = winterNow();
  return require('./pixgrid').render(W, H, (p) => {
    // ---- the sea and the land, cell by cell (painted once, then reused)
    const g = p.g; const img = g.createImageData(W, MH); img.data.set(base(winter));
    g.putImageData(img, 0, TOP);
    const order = spots.map((s) => ({ ...s, y: s.y + TOP })).sort((a, b) => a.y - b.y);
    // ---- trees, mountains and boats, only where no building stands
    const near = (x, y, r) => order.some((s) => { const rr = s.kind === 'main' ? 17 : s.kind === 'hq' ? 4 : s.size === 3 ? 7 : s.size === 2 ? 5 : 4; return Math.abs(s.x - x) < rr + r && y > s.y - rr * 1.7 - 2 && y < s.y + 4; });
    for (const dc of t.decor) {
      const y = dc.y + TOP;
      if (dc.kind === 'boat') boat(p, dc.x, y, dc.flip);
      else if (near(dc.x, y, dc.kind === 'mountain' ? 4 : 2)) continue;
      else if (dc.kind === 'tree') tree(p, dc.x, y, winter, dc.y < MH * 0.22);
      else mountain(p, dc.x, y, winter);
    }
    compass(p, 26, TOP + MH - 20);
    if (winter) { const r = rnd(500); for (let k = 0; k < 220; k += 1) p.px(Math.floor(r() * W), TOP + Math.floor(r() * MH), 'rgba(255, 255, 255, 0.75)'); }
    // ---- buildings, back to front
    for (const s of order) if (s.stamp) ring(p, s.x, s.y - Math.round(BUILD[s.size].length / 2), s.size === 3 ? 9 : s.size === 2 ? 7 : 6, C.gold);
    for (const s of order) {
      if (s.kind === 'main') grand(p, s, winter);
      else if (s.kind === 'hq') lighthouse(p, s, winter);
      else building(p, s, winter);
    }
    // ---- labels: the Grand Café, the HQs, your café, then the busiest cafés
    const boxes = order.filter((s) => s.kind !== 'cafe').map((s) => (s.kind === 'main' ? [s.x - 14, s.y - 20, s.x + 14, s.y + 1] : [s.x - 2, s.y - 13, s.x + 2, s.y + 1]));
    const tag = tagger(p, boxes);
    const m = order.find((s) => s.kind === 'main');
    if (m) tag(m.x, m.y, 'The Grand Café', 8, { up: 22, down: 3, maxw: 110, fill: 'rgb(255, 236, 170)', edge: 'rgb(196, 140, 60)' });
    for (const s of order.filter((x) => x.kind === 'hq')) { const nm = nameFor(s.name); if (nm) tag(s.x, s.y, nm, 5.6, { up: 15, side: 5, maxw: 84, fill: 'rgb(232, 238, 252)', edge: 'rgb(120, 130, 176)' }); }
    const me = order.find((s) => s.here);
    if (me) {
      const top = me.kind === 'main' ? 23 : me.kind === 'hq' ? 15 : BUILD[me.size].length + 2;
      pin(p, me.x, me.y - top, 2);
      tag(me.x, me.y, me.kind === 'cafe' ? `you · ${nameFor(me.name) ?? 'your café'}` : 'you are here', 5.6, { up: top + 15, maxw: 100, fill: 'rgb(255, 228, 230)', edge: 'rgb(226, 72, 86)' });
    }
    const busiest = order.filter((s) => s.kind === 'cafe' && s.cups > 0 && !s.here).sort((a, b) => b.cups - a.cups).slice(0, 18);
    for (const s of busiest) { const nm = nameFor(s.name); if (nm) tag(s.x, s.y, nm, 5, { up: BUILD[s.size].length + 3, maxw: 76 }); }
    // ---- title band
    p.font = 'Pixel'; p.stroke = null;
    p.rect(0, 0, W, TOP, C.paper); p.rect(0, TOP - 1, W, 1, C.line);
    p.text(10, TOP / 2 + 0.5, title, 13, C.ink, 260);
    const nH = d.hqs.length + (d.main ? 1 : 0); const placed = spots.filter((s) => s.kind === 'cafe').length;
    p.right(W - 10, TOP / 2 + 0.5, `${d.total.toLocaleString('en-US')} café${d.total === 1 ? '' : 's'} · ${nH} HQ${nH === 1 ? '' : 's'}`, 8.5, 'rgb(130, 98, 76)', 190);
    // ---- legend (left) and the World Road (right)
    p.rect(0, BOT, W, H - BOT, C.paper); p.rect(0, BOT, W, 1, C.line);
    const R = d.road; const roadW = R ? 150 : 0; const limit = W - roadW - 22;
    let lx = 12; let ly = BOT + 15;
    const item = (draw, label, w) => {
      const tw = p.measure(label, 5.6);
      if (lx + w + 3 + tw > limit) { lx = 12; ly += 15; }
      draw(lx, ly); p.text(lx + w + 3, ly - 4, label, 5.6, C.ink); lx += w + 3 + tw + 12;
    };
    p.font = 'Pixel';
    item((x, y) => sprite(p, ['..G..', '.DDD.', 'RRRRR', 'WLWLW', 'WWDWW'], x + 5, y, { G: C.gold, D: 'rgb(122, 168, 196)', R: 'rgb(196, 92, 78)', W: C.wall, L: C.lit }, 2), 'Grand Café', 10);
    item((x, y) => sprite(p, ['.G.', 'BBB', 'WLW', 'RRR', 'WWW'], x + 3, y, { G: C.gold, B: 'rgb(70, 80, 120)', W: C.wall, L: C.lit, R: 'rgb(200, 84, 74)' }, 2), 'Regional HQ', 6);
    item((x, y) => { building(p, { id: 'a', size: 1, busy: true, x: x + 3, y }, false); building(p, { id: 'b', size: 2, busy: true, x: x + 12, y }, false); building(p, { id: 'c', size: 3, busy: true, x: x + 25, y }, false); }, 'cafés grow with their level', 31);
    item((x, y) => { building(p, { id: 'd', size: 1, busy: false, x: x + 3, y }, false); }, 'quiet', 6);
    item((x, y) => { building(p, { id: 'e', size: 1, busy: true, x: x + 3, y }, false); }, 'busy this month', 6);
    item((x, y) => star(p, x + 3, y - 4), 'trophies', 6);
    if (uid) item((x, y) => ring(p, x + 5, y - 4, 4, C.gold), `your stamps (${d.stamps.size})`, 10);
    if (spots.some((s) => s.here)) item((x, y) => pin(p, x + 3, y), 'you', 6);
    if (R) {
      const pct = R.parts?.length ? R.parts.reduce((a, x) => a + Math.min(1, x.have / x.need), 0) / R.parts.length : 0;
      const bx = W - roadW - 8; const by = BOT + 10;
      p.text(bx, by, `World Road · level ${R.level} of ${R.chapterEnd ?? 50}`, 5.6, C.ink, roadW);
      p.rect(bx, by + 6, roadW - 26, 6, 'rgb(222, 206, 180)'); p.rect(bx, by + 6, Math.round((roadW - 26) * pct), 6, C.gold);
      p.text(bx + roadW - 22, by + 9, `${Math.round(pct * 100)}%`, 5.6, 'rgb(130, 98, 76)');
      if (spots.more) p.text(bx, by + 21, `+${spots.more} more café${spots.more === 1 ? '' : 's'} waiting for a plot`, 4.6, 'rgb(130, 98, 76)', roadW);
    } else if (spots.more) p.right(W - 10, BOT + 25, `+${spots.more} more café${spots.more === 1 ? '' : 's'} waiting for a plot`, 4.6, 'rgb(130, 98, 76)', 150);
    void placed;
  }, name, SCALE);
}

module.exports = { W, H, land, isLand, data, layout, picture, tzX, plots: () => terrain().slots.length };
