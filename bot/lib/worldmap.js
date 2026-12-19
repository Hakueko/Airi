// v1.3 #64, #81, #95: the Airi world map, drawn in pixel art. Islands in a cozy sea; the Grand Café (the main HQ)
// is the flagship in the middle; Regional HQs are lighthouses placed by their timezone; every open café is a little
// house (busiest ones labelled, ⭐ above cafés with trophies); your passport stamps get a gold ring; the World Road
// counter runs along the bottom. Used by /world map, the Activity's Map tab and the v1.3 Update Log banner.
const { query } = require('../db');

const W = 200; const H = 112; const SEA_TOP = 13; const SEA_BOT = 98;
// deterministic little random
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rnd = (seed) => { let x = seed || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) % 10000) / 10000; }; };

// The land: a few continents made of overlapping blobs (always the same)
const CONTINENTS = [[34, 34, 22, 14], [36, 70, 18, 12], [100, 52, 30, 22], [160, 32, 22, 13], [164, 72, 20, 13], [70, 82, 12, 7], [128, 86, 12, 6]];
let LAND = null;
function land() {
  if (LAND) return LAND;
  LAND = new Uint8Array(W * H);
  const r = rnd(4242);
  for (const [cx, cy, rx, ry] of CONTINENTS) {
    for (let k = 0; k < 9; k += 1) {
      const bx = cx + (r() - 0.5) * rx; const by = cy + (r() - 0.5) * ry; const brx = rx * (0.35 + r() * 0.45); const bry = ry * (0.35 + r() * 0.45);
      for (let y = Math.floor(by - bry); y <= by + bry; y += 1) for (let x = Math.floor(bx - brx); x <= bx + brx; x += 1) {
        if (x < 2 || y < SEA_TOP + 2 || x >= W - 2 || y >= SEA_BOT - 2) continue;
        const d = ((x - bx) / brx) ** 2 + ((y - by) / bry) ** 2;
        if (d <= 1 - r() * 0.04) LAND[y * W + x] = 1;
      }
    }
  }
  return LAND;
}
const isLand = (x, y) => x >= 0 && y >= 0 && x < W && y < H && land()[y * W + x] === 1;
// nearest land spot to (x, y) that isn't taken
function settle(x, y, taken, gap = 3) {
  for (let r = 0; r < 60; r += 1) {
    for (let a = 0; a < 16; a += 1) {
      const px = Math.round(x + Math.cos(a * 0.3927) * r); const py = Math.round(y + Math.sin(a * 0.3927) * r * 0.6);
      if (isLand(px, py) && isLand(px + 1, py + 1) && isLand(px - 1, py) && !taken.some((t) => Math.abs(t[0] - px) < Math.max(gap, t[2]) && Math.abs(t[1] - py) < Math.max(gap, t[2]) * 0.8)) { taken.push([px, py, gap]); return [px, py]; }
    }
  }
  return null;
}
function tzX(tz) {
  const off = require('./hqleague').offsetHours(tz);
  return Math.round(14 + ((off + 11) / 25) * (W - 28));
}

async function data(uid = null) {
  const main = (await query("SELECT * FROM hqs WHERE status = 'main' LIMIT 1")).rows[0] ?? null;
  const hqs = (await query("SELECT * FROM hqs WHERE status IN ('trial', 'active') ORDER BY decided_at")).rows;
  const cafes = (await query(`SELECT c.guild_id, c.name, (SELECT count(*) FROM orders o WHERE o.guild_id = c.guild_id AND o.status = 'served' AND o.served_at > now() - interval '30 days')::int AS cups,
      (SELECT count(*) FROM cafe_trophies t WHERE t.guild_id = c.guild_id)::int AS trophies
    FROM cafes c WHERE c.is_open AND NOT c.popup ORDER BY cups DESC LIMIT 90`)).rows;
  const stamps = uid ? new Set((await query('SELECT guild_id FROM passport WHERE user_id = $1', [uid])).rows.map((r) => r.guild_id)) : new Set();
  const r = await require('./worldroad').get().catch(() => null);
  const total = (await query("SELECT count(*)::int AS n FROM cafes WHERE is_open")).rows[0].n;
  return { main, hqs, cafes, stamps, road: r, total };
}

// Where everything goes (also used by the Activity list)
function layout(d) {
  const taken = [];
  const spots = [];
  if (d.main) { const at = settle(100, 54, taken, 22); if (at) spots.push({ kind: 'main', id: d.main.guild_id, name: 'The Grand Café', sub: d.main.name, x: at[0], y: at[1] }); }
  for (const h of d.hqs) {
    const at = settle(tzX(h.timezone), 22 + (hash(h.guild_id) % 60), taken, 8);
    if (at) spots.push({ kind: 'hq', id: h.guild_id, name: h.name, sub: `${h.lang ?? ''}${h.timezone ? ` · ${h.timezone}` : ''}`, trial: h.status === 'trial', x: at[0], y: at[1] });
  }
  const hqIds = new Set([d.main?.guild_id, ...d.hqs.map((h) => h.guild_id)]);
  for (const c of d.cafes) {
    if (hqIds.has(c.guild_id)) continue;
    const hsh = hash(c.guild_id);
    const at = settle(8 + (hsh % (W - 16)), SEA_TOP + 6 + ((hsh >>> 8) % (SEA_BOT - SEA_TOP - 12)), taken, 4);
    if (at) spots.push({ kind: 'cafe', id: c.guild_id, name: c.name, cups: c.cups, trophies: c.trophies, stamp: d.stamps.has(c.guild_id), x: at[0], y: at[1] });
  }
  return spots;
}

const C = {
  sea: 'rgb(118, 176, 196)', sea2: 'rgb(132, 188, 206)', foam: 'rgb(190, 226, 232)', sand: 'rgb(238, 220, 172)', grass: 'rgb(150, 190, 110)', grass2: 'rgb(132, 174, 96)',
  roof: 'rgb(196, 96, 80)', wall: 'rgb(250, 240, 222)', ink: 'rgb(70, 48, 36)', gold: 'rgb(250, 206, 90)', hq: 'rgb(90, 110, 170)', paper: 'rgb(248, 238, 216)',
};
function house(p, x, y, roof = C.roof) {
  p.rect(x - 2, y - 1, 5, 3, C.wall); p.rect(x - 3, y - 2, 7, 1, roof); p.rect(x - 2, y - 3, 5, 1, roof); p.rect(x - 1, y - 4, 3, 1, roof);
  p.px(x, y + 1, C.ink); p.rect(x - 3, y + 2, 7, 1, 'rgba(60, 40, 30, 0.25)');
}
function lighthouse(p, x, y, trial) {
  p.rect(x - 1, y - 6, 3, 8, C.wall); p.rect(x - 1, y - 4, 3, 1, C.roof); p.rect(x - 1, y - 1, 3, 1, C.roof);
  p.rect(x - 2, y - 8, 5, 2, trial ? 'rgb(140, 200, 140)' : C.hq); p.rect(x, y - 9, 1, 1, C.gold); p.rect(x - 3, y + 2, 7, 1, 'rgba(60, 40, 30, 0.25)');
}
function grand(p, x, y) {
  p.rect(x - 7, y - 3, 15, 6, C.wall); p.rect(x - 8, y - 5, 17, 2, C.roof); p.rect(x - 6, y - 7, 13, 2, C.roof); p.rect(x - 4, y - 9, 9, 2, C.roof);
  p.rect(x - 1, y - 13, 3, 4, C.wall); p.rect(x - 2, y - 15, 5, 2, C.gold); p.px(x, y - 17, C.gold); p.px(x, y - 16, C.gold);
  for (const dx of [-5, -2, 3, 6]) p.rect(x + dx - 1, y - 1, 2, 2, 'rgb(250, 220, 140)');
  p.rect(x - 1, y + 1, 3, 2, C.ink); p.rect(x - 9, y + 3, 19, 1, 'rgba(60, 40, 30, 0.25)');
}

async function picture(uid = null, { name = 'world_map.png', title = 'The Airi world' } = {}) {
  const d = await module.exports.data(uid); const spots = layout(d); // (module.exports so the banner tool can give sample data)
  return require('./pixgrid').render(W, H, (p) => {
    const r = rnd(7);
    p.rect(0, 0, W, H, C.sea);
    for (let k = 0; k < 220; k += 1) { const x = Math.floor(r() * W); const y = Math.floor(SEA_TOP + r() * (SEA_BOT - SEA_TOP)); p.rect(x, y, 2, 1, C.sea2); }
    // the land, with a sandy shore and a bit of foam
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
      if (!isLand(x, y)) { if (isLand(x, y - 1) || isLand(x + 1, y) || isLand(x - 1, y) || isLand(x, y + 1)) p.px(x, y, C.foam); continue; }
      const edge = !isLand(x, y - 1) || !isLand(x, y + 1) || !isLand(x + 1, y) || !isLand(x - 1, y);
      p.px(x, y, edge ? C.sand : (hash(`${x},${y}`) % 9 === 0 ? C.grass2 : C.grass));
    }
    for (let k = 0; k < 60; k += 1) { const x = Math.floor(r() * W); const y = Math.floor(r() * H); if (isLand(x, y) && isLand(x, y + 2)) { p.rect(x, y, 1, 2, 'rgb(110, 80, 60)'); p.rect(x - 1, y - 2, 3, 2, 'rgb(96, 150, 86)'); } }
    // title band and World Road band
    p.rect(0, 0, W, SEA_TOP, C.paper); p.rect(0, SEA_TOP, W, 1, 'rgb(210, 190, 160)');
    p.text(4, 6, title, 7, C.ink, 110);
    p.right(W - 4, 6, `${d.total} café${d.total === 1 ? '' : 's'} · ${d.hqs.length + (d.main ? 1 : 0)} HQ${d.hqs.length + (d.main ? 1 : 0) === 1 ? '' : 's'}`, 5, 'rgb(130, 100, 80)');
    p.rect(0, SEA_BOT, W, H - SEA_BOT, C.paper); p.rect(0, SEA_BOT, W, 1, 'rgb(210, 190, 160)');
    if (d.road) {
      const R = d.road; const pct = R.parts?.length ? R.parts.reduce((a, x) => a + Math.min(1, x.have / x.need), 0) / R.parts.length : 0;
      p.text(4, SEA_BOT + 7, `World Road · level ${R.level} of ${R.chapterEnd ?? 50}`, 5, C.ink, 70);
      p.rect(76, SEA_BOT + 5, 80, 4, 'rgb(220, 205, 180)'); p.rect(76, SEA_BOT + 5, Math.round(80 * pct), 4, C.gold);
      p.text(160, SEA_BOT + 7, `${Math.round(pct * 100)}%`, 5, 'rgb(130, 100, 80)');
    }
    // cafés first, then HQs, then the Grand Café on top
    const cafes = spots.filter((s) => s.kind === 'cafe');
    for (const s of cafes) {
      if (s.stamp) p.ring(s.x, s.y - 1, 5, C.gold);
      house(p, s.x, s.y);
      if (s.trophies) p.px(s.x, s.y - 6, C.gold);
    }
    // labels: the Grand Café, then HQs, then the busiest cafés, skipping any that would overlap
    const boxes = [];
    const label = (x, y, text, size, maxw) => {
      const w = Math.min(maxw, text.length * size * 0.45 + 2); const b = [x - w / 2, y - 1, x + w / 2, y + size];
      if (boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) return;
      boxes.push(b); p.center(x, y + size * 0.6, text, size, C.ink, maxw);
    };
    const m = spots.find((s) => s.kind === 'main');
    const hqs = spots.filter((x) => x.kind === 'hq');
    for (const s of hqs) lighthouse(p, s.x, s.y, s.trial);
    if (m) { grand(p, m.x, m.y); label(m.x, m.y + 4, 'The Grand Café', 5, 50); }
    for (const s of hqs) label(s.x, s.y + 3, s.name, 4, 34);
    for (const s of cafes.filter((c) => c.cups > 0 || c.stamp).slice(0, 12)) label(s.x, s.y + 3, s.name, 4, 30);
  }, name);
}

module.exports = { W, H, land, isLand, data, layout, picture, tzX };
