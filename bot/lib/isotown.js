// /town's picture (v1.2): the café and its town, isometric like Project Zomboid, in Airi's pixel style.
// Every pixel is a ray through simple shapes (boxes, gable roofs, cones, spheres); the visible one is the highest.
// 400x240 art pixels shown 5x. Follows the season (snow in winter), the buildings, their levels and what's being built.
// Port of tools/banners/iso.py. Pictures are cached per café until something in the town changes.
const path = require('node:path');

const W = 400; const H = 240; const S = 5;
const OX = 200; const OY = 30; const TX = 9;
const proj = (x, y, z) => [OX + (x - y) * TX, OY + (x + y) * TX / 2 - z * TX];
const mix = (a, b, k) => [Math.round(a[0] + (b[0] - a[0]) * k), Math.round(a[1] + (b[1] - a[1]) * k), Math.round(a[2] + (b[2] - a[2]) * k)];
const dith = (x, y, a, b) => ((x + y) % 2 ? a : b);

// palette
const NIGHT = [18, 24, 54];
const WOOD = [132, 80, 50]; const WOOD_D = [98, 58, 36]; const WOOD_DD = [70, 40, 26];
const ROOF_R = [124, 52, 44];
const BRICK = [158, 84, 64]; const BRICK_D = [122, 62, 50];
const STONE = [122, 116, 124]; const STONE_D = [96, 90, 100];
const GLOW = [246, 200, 136]; const GLOW2 = [255, 226, 170];
const CREAM = [238, 224, 200]; const PINK = [226, 140, 128];
const GLASS = [120, 156, 184]; const GLASS_D = [92, 124, 156];
const PINE = [44, 92, 70]; const PINE_D = [30, 64, 52];
const SEASONS = {
  winter: { ground: [222, 228, 240], groundS: [196, 204, 224], groundD: [170, 178, 206], snow: true, water: 'ice', dots: null },
  spring: { ground: [120, 164, 96], groundS: [104, 146, 84], groundD: [88, 126, 72], snow: false, water: 'water', dots: [[236, 168, 190], [250, 236, 240]] },
  summer: { ground: [112, 158, 82], groundS: [96, 140, 72], groundD: [80, 120, 62], snow: false, water: 'water', dots: [[244, 214, 96], [250, 250, 240]] },
  autumn: { ground: [156, 144, 86], groundS: [138, 124, 72], groundD: [116, 104, 62], snow: false, water: 'water', dots: [[214, 110, 52], [196, 70, 44]] },
};

// ---------------- the scene ----------------
function build(st) {
  const SE = SEASONS[st.season] ?? SEASONS.winter;
  const SNOW = SE.ground; const SNOW_S = SE.groundS; const SNOW_D = SE.groundD;
  const TOP = SE.snow ? [222, 228, 240] : null; // snow on top of things, in winter
  const shapes = []; const lights = [];
  let seed = 3; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const box = (x0, y0, z0, x1, y1, z1, mat, kw = {}) => shapes.push({ kind: 'box', p: [x0, y0, z0, x1, y1, z1], mat, kw });
  const roof = (x0, y0, x1, y1, zb, h, axis, mat, kw = {}) => { const p = [x0, y0, x1, y1, zb, h, axis]; shapes.push({ kind: 'roof', p, mat, kw: { ...kw, p } }); };
  const sphere = (cx, cy, cz, r, mat, kw = {}) => { const p = [cx, cy, cz, r]; shapes.push({ kind: 'sphere', p, mat, kw: { ...kw, p } }); };
  const cone = (cx, cy, zb, r, h, mat, kw = {}) => shapes.push({ kind: 'cone', p: [cx, cy, zb, r, h], mat, kw });

  const lightAt = (x, y) => { let k = 0; for (const [lx, ly, r] of lights) { const d = Math.hypot(x - lx, y - ly); if (d < r) k = Math.max(k, 1 - d / r); } return k; };
  const wallShade = (face, c) => (face === '+x' ? c : mix(c, [20, 16, 30], 0.28));

  const matGround = (face, x, y, z, sx, sy, kw) => {
    const kind = kw.kind ?? 'snow';
    let c;
    if (kind === 'road') {
      c = (Math.floor(x * 2) + Math.floor(y * 2)) % 2 ? STONE : STONE_D;
      if (Math.abs((((x % 1) + 1) % 1) - 0.5) < 0.06 || Math.abs((((y % 1) + 1) % 1) - 0.5) < 0.06) c = mix(c, [60, 56, 66], 0.4);
    } else if (kind === 'path') {
      c = (Math.floor(x * 2) + Math.floor(y * 3)) % 3 ? [180, 170, 168] : [156, 146, 148];
    } else if (kind === 'ice') {
      c = Math.floor(x * 2 - y * 2) % 3 ? [176, 204, 224] : [200, 222, 236];
      if (Math.abs((((x + y) * 1.5) % 1) - 0.5) < 0.04) c = [232, 240, 248];
    } else if (kind === 'water') {
      c = Math.floor(x * 2 - y * 2) % 3 ? [70, 110, 150] : [84, 126, 166];
      if (Math.abs((((x + y) * 1.5) % 1) - 0.5) < 0.04) c = [150, 186, 214];
    } else if (kind === 'soil') {
      c = Math.floor(y * 3) % 2 ? [110, 84, 70] : [92, 70, 60];
    } else {
      const n = (Math.floor(x * 3) * 7 + Math.floor(y * 3) * 13) % 11;
      c = n === 0 && (sx + sy) % 2 ? SNOW_S : SNOW;
      if (SE.dots && ((((Math.floor(x * 5) * 31 + Math.floor(y * 5) * 17) % 53) + 53) % 53 === 0)) c = SE.dots[(((Math.floor(x * 5) + Math.floor(y * 5)) % 2) + 2) % 2];
      if (face !== 'top') c = z < -0.35 ? [150, 120, 104] : SNOW_S;
      if (face === '+y' && z >= -0.35) c = mix(SNOW_S, [60, 60, 90], 0.15);
    }
    const k = lightAt(x, y);
    if (k > 0) { const warm = mix(c, [250, 214, 170], Math.min(0.75, k * 0.9)); c = k > 0.45 || (sx + sy) % 2 ? warm : c; }
    return c;
  };
  const matWall = (face, x, y, z, sx, sy, kw) => {
    if (face === 'top') return kw.top ?? TOP ?? WOOD_D;
    const style = kw.style ?? 'planks';
    const along = face === '+y' ? x : y;
    for (const [wf, a0, a1, z0, z1, kind] of kw.holes ?? []) {
      if (wf === face && a0 <= along && along <= a1 && z0 <= z && z <= z1) {
        const fa = Math.min(along - a0, a1 - along); const fz = Math.min(z - z0, z1 - z);
        if (fa < 0.09 || fz < 0.09) return WOOD_DD;
        if (kind === 'door') return Math.abs(along - (a0 + a1) / 2) > 0.05 ? mix(WOOD_D, WOOD_DD, 0.5) : WOOD_DD;
        if (Math.abs(along - (a0 + a1) / 2) < 0.05 || Math.abs(z - (z0 + z1) / 2) < 0.05) return WOOD_DD;
        return kind === 'lit' ? dith(sx, sy, GLOW, GLOW2) : dith(sx, sy, GLASS, GLASS_D);
      }
    }
    let c;
    if (style === 'planks') { c = Math.floor(z * 4) % 2 ? WOOD : mix(WOOD, WOOD_D, 0.35); if ((z * 4) % 1 < 0.13) c = WOOD_D; }
    else if (style === 'brick') { const row = Math.floor(z * 4); c = (z * 4) % 1 < 0.2 || (((along * 2 + row * 0.5) % 1) + 1) % 1 < 0.1 ? BRICK_D : BRICK; }
    else if (style === 'glass') { c = dith(sx, sy, GLASS, GLASS_D); if (((along * 2) % 1 + 1) % 1 < 0.12 || (z * 2) % 1 < 0.12) c = [226, 232, 240]; }
    else if (style === 'stone') { c = (Math.floor(z * 3) + Math.floor(along * 2)) % 2 ? STONE : STONE_D; }
    else c = kw.color ?? WOOD;
    if (kw.trim && z > kw.trim) c = CREAM;
    return wallShade(face, c);
  };
  const matRoof = (face, x, y, z, sx, sy, kw) => {
    const [x0, y0, x1, y1, zb, h, axis] = kw.p;
    const nearTop = z > zb + h * 0.86;
    const edge = axis === 'x' ? (x <= x0 + 0.12 || x >= x1 - 0.12) : (y <= y0 + 0.12 || y >= y1 - 0.12);
    let c;
    if (SE.snow && kw.snow !== false && (nearTop || (z - zb) > h * 0.25)) {
      c = ((x * 3 + y * 3) % 1 > 0.12) ? [222, 228, 240] : [196, 204, 224];
      if (edge) c = [170, 178, 206];
      if ((z - zb) < h * 0.45 && (sx + sy) % 3 === 0) c = kw.tile ?? ROOF_R;
    } else {
      const t = kw.tile ?? ROOF_R;
      c = Math.floor(z * 6) % 2 ? t : mix(t, [30, 16, 20], 0.25);
    }
    const lit = axis === 'x' ? y > (y0 + y1) / 2 : x > (x0 + x1) / 2;
    return lit ? c : mix(c, [40, 40, 70], 0.22);
  };
  const matFlat = (face, x, y, z, sx, sy, kw) => {
    let c = kw.color;
    if (face === 'top') return kw.topc === 'snow' ? (TOP ?? mix(c, [255, 255, 255], 0.12)) : kw.topc || mix(c, [255, 255, 255], 0.12);
    if (kw.stripes) { const along = face === '+y' ? x : y; c = kw.stripes[((Math.floor(along * 3) % 2) + 2) % 2]; }
    return wallShade(face, c);
  };
  const matPine = (face, x, y, z, sx, sy, kw) => {
    const layer = ((z - kw.base) * 3) % 1;
    let c = (Math.floor(sx / 2) + sy) % 3 ? PINE : PINE_D;
    if (st.season === 'autumn' && kw.leafy) c = (Math.floor(sx / 2) + sy) % 3 ? [176, 96, 46] : [146, 70, 40];
    if (SE.snow && layer < 0.18) c = (sx + sy) % 2 ? [222, 228, 240] : [196, 204, 224];
    if (kw.lit && (sx * 7 + sy * 3) % 23 === 0) c = GLOW2;
    return c;
  };
  const matBall = (face, x, y, z, sx, sy, kw) => {
    const [cx, cy, cz, r] = kw.p;
    const nx = (x - cx) / r; const ny = (y - cy) / r; const nz = (z - cz) / r;
    const k = 0.55 + 0.25 * nz + 0.2 * (nx + ny) / 2;
    const c = kw.color ?? [222, 228, 240];
    return mix(mix(c, [90, 96, 130], 0.45), c, Math.max(0, Math.min(1, k)));
  };
  const matGlow = (face, x, y, z, sx, sy) => dith(sx, sy, GLOW2, GLOW);

  const ground = (x0, y0, x1, y1, kind, top = 0) => box(x0, y0, kind === 'snow' ? -1.2 : top - 0.2, x1, y1, top, matGround, { kind });
  const flat = (x0, y0, z0, x1, y1, z1, color, kw = {}) => box(x0, y0, z0, x1, y1, z1, matFlat, { color, ...kw });
  ground(-30, -30, 50, 50, 'snow');
  ground(-30, 16, 50, 18.6, 'road', 0.02);
  ground(9.4, 12, 10.9, 16, 'path', 0.03);

  const fence = (x0, y0, x1, y1) => {
    const n = Math.floor(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2);
    for (let i = 0; i <= n; i += 1) { const x = x0 + (x1 - x0) * i / n; const y = y0 + (y1 - y0) * i / n; flat(x - 0.07, y - 0.07, 0, x + 0.07, y + 0.07, 0.6, WOOD_D, { topc: 'snow' }); }
    if (x0 === x1) flat(x0 - 0.04, Math.min(y0, y1), 0.34, x0 + 0.04, Math.max(y0, y1), 0.44, WOOD);
    else flat(Math.min(x0, x1), y0 - 0.04, 0.34, Math.max(x0, x1), y0 + 0.04, 0.44, WOOD);
  };
  const pine = (cx, cy, s = 1, kw = {}) => {
    flat(cx - 0.12, cy - 0.12, 0, cx + 0.12, cy + 0.12, 0.6 * s, WOOD_DD);
    for (const [zb, r, h] of [[0.5, 1.0, 1.6], [1.3, 0.8, 1.4], [2.0, 0.55, 1.3]]) cone(cx, cy, zb * s, r * s, h * s, matPine, { base: zb * s, ...kw });
  };
  const lamp = (x, y, banner = null) => {
    flat(x - 0.07, y - 0.07, 0, x + 0.07, y + 0.07, 2.2, [54, 40, 40]);
    box(x - 0.2, y - 0.2, 2.2, x + 0.2, y + 0.2, 2.6, matGlow);
    flat(x - 0.26, y - 0.26, 2.6, x + 0.26, y + 0.26, 2.72, [54, 40, 40], { topc: 'snow' });
    if (banner) flat(x + 0.07, y - 0.03, 1.3, x + 0.6, y + 0.03, 2.0, banner);
    lights.push([x, y, 2.4]);
  };
  const bench = (x, y) => {
    flat(x - 0.6, y - 0.18, 0.35, x + 0.6, y + 0.18, 0.45, WOOD, { topc: 'snow' });
    for (const dx of [-0.5, 0.5]) flat(x + dx - 0.05, y - 0.15, 0, x + dx + 0.05, y + 0.15, 0.35, WOOD_DD);
  };
  const house = (x0, y0, x1, y1, { h = 2.2, wall = 'planks', roofc = ROOF_R, axis = 'x' } = {}) => {
    const holes = [];
    for (let a = Math.floor(x0) + 1; a < Math.floor(x1) - 1; a += 2) holes.push(['+y', a + 0.2, a + 1.0, 0.7, 1.6, 'lit']);
    for (let a = Math.floor(y0) + 1; a < Math.floor(y1) - 1; a += 2) holes.push(['+x', a + 0.2, a + 1.0, 0.7, 1.6, 'lit']);
    lights.push([(x0 + x1) / 2, y1 + 0.8, 1.8], [x1 + 0.8, (y0 + y1) / 2, 1.8]);
    box(x0, y0, 0, x1, y1, h, matWall, { style: wall, holes, top: WOOD_D });
    roof(x0 - 0.3, y0 - 0.3, x1 + 0.3, y1 + 0.3, h, 1.6, axis, matRoof, { tile: roofc });
  };
  const person = (x, y, coat, hair, { apron = false, hat = null } = {}) => {
    for (const dx of [-0.12, 0.12]) flat(x + dx - 0.07, y - 0.07, 0, x + dx + 0.07, y + 0.07, 0.55, [52, 44, 60]);
    flat(x - 0.22, y - 0.16, 0.55, x + 0.22, y + 0.16, 1.25, coat, { topc: coat });
    if (apron) flat(x - 0.16, y + 0.16, 0.6, x + 0.16, y + 0.2, 1.15, CREAM);
    flat(x - 0.16, y - 0.14, 1.25, x + 0.16, y + 0.14, 1.6, [236, 196, 170], { topc: hair });
    flat(x - 0.18, y - 0.16, 1.5, x + 0.18, y + 0.02, 1.68, hair, { topc: hair });
    if (hat) flat(x - 0.2, y - 0.18, 1.62, x + 0.2, y + 0.18, 1.78, hat, { topc: hat });
  };

  // the café
  const [CX0, CY0, CX1, CY1] = [7, 7, 13, 12];
  box(CX0, CY0, 0, CX1, CY1, 2.6, matWall, { style: 'planks', top: WOOD_D, holes: [
    ['+y', 7.5, 9.0, 0.7, 1.9, 'lit'], ['+y', 9.5, 10.8, 0, 1.7, 'door'], ['+y', 11.2, 12.5, 0.7, 1.9, 'lit'],
    ['+x', 7.6, 9.1, 0.7, 1.9, 'lit'], ['+x', 9.8, 11.3, 0.7, 1.9, 'lit']] });
  roof(CX0 - 0.35, CY0 - 0.35, CX1 + 0.35, CY1 + 0.35, 2.6, 2.2, 'x', matRoof, { tile: ROOF_R });
  flat(CX0 + 0.3, CY1, 1.95, CX1 - 0.3, CY1 + 0.75, 2.1, PINK, { stripes: [PINK, CREAM] });
  box(11.6, 8.0, 4.0, 12.2, 8.6, 5.4, matWall, { style: 'stone' });
  lights.push([8.3, 12.8, 2.3], [11.9, 12.8, 2.3], [13.8, 8.4, 2.0], [13.8, 10.6, 2.0], [10.1, 12.6, 1.6]);
  const banner = st.decor.has('banners') ? [200, 90, 110] : null;
  lamp(6.6, 15.1, banner); lamp(13.4, 15.1, banner); bench(8, 14.6);

  // the plots
  const SLOT = { 1: [1, 8, 5.6, 14], 2: [14.4, 8, 19, 14], 3: [7, 1.4, 13, 6], 4: [1, 1, 5.6, 6.4] };
  for (const r of Object.values(SLOT)) { const [x0, y0, , y1] = r; fence(x0, y1, r[2], y1); fence(x0, y0, x0, y1); }
  const sign = (r) => { const mx = (r[0] + r[2]) / 2; const my = (r[1] + r[3]) / 2; flat(mx - 0.06, my - 0.06, 0, mx + 0.06, my + 0.06, 1.2, WOOD_D); flat(mx - 0.6, my - 0.05, 0.9, mx + 0.6, my + 0.05, 1.5, WOOD, { topc: 'snow' }); };
  const site = (r, pct, style) => { // being built: low walls growing with the work, scaffolding, a pile of planks
    const [x0, y0, x1, y1] = r;
    ground(x0 + 0.4, y0 + 0.4, x1 - 0.4, y1 - 0.4, 'soil', 0.02);
    const bx0 = x0 + 0.8; const by0 = y0 + 0.9; const bx1 = x1 - 0.7; const by1 = y1 - 1.3;
    box(bx0, by0, 0, bx1, by1, Math.max(0.2, 2.2 * pct), matWall, { style, top: style === 'brick' ? BRICK_D : WOOD_D });
    for (const [a, b] of [[bx0, by1], [bx1, by1], [bx1, by0], [bx0, by0]]) flat(a - 0.07, b - 0.07, 0, a + 0.07, b + 0.07, 2.8, [176, 132, 88]);
    for (const zz of [1.4, 2.7]) { flat(bx0, by1 - 0.05, zz, bx1, by1 + 0.05, zz + 0.1, [176, 132, 88]); flat(bx1 - 0.05, by0, zz, bx1 + 0.05, by1, zz + 0.1, [176, 132, 88]); }
    flat(x0 + 0.5, y1 - 1.0, 0, x0 + 2.2, y1 - 0.5, 0.3, [184, 140, 92]); flat(x0 + 0.5, y1 - 1.0, 0.3, x0 + 2.0, y1 - 0.5, 0.5, [200, 156, 104], { topc: 'snow' });
  };
  const DRAW = {
    garden: (r, l) => {
      const [x0, y0, x1, y1] = r;
      ground(x0 + 0.4, y0 + 0.4, x1 - 0.4, y1 - 0.4, 'soil', 0.02);
      box(x0 + 0.7, y0 + 0.9, 0, x1 - 0.7, y1 - 0.9, 1.6, matWall, { style: 'glass', top: TOP ?? [200, 220, 232] });
      roof(x0 + 0.6, y0 + 0.8, x1 - 0.6, y1 - 0.8, 1.6, 1.0, 'y', matRoof, { tile: GLASS, snow: false });
      lights.push([(x0 + x1) / 2, (y0 + y1) / 2, 3.0]);
      if (l >= 2) for (let i = 0; i < 3; i += 1) flat(x0 + 0.5 + i * 0.5, y1 - 0.8, 0.02, x0 + 0.8 + i * 0.5, y1 - 0.5, 0.25, [150, 110, 180], { topc: [170, 130, 200] });
      if (l >= 4) { flat(x1 - 0.65, y1 - 0.75, 0, x1 - 0.55, y1 - 0.65, 0.8, WOOD_DD); sphere(x1 - 0.6, y1 - 0.7, 1.15, 0.42, matBall, { color: [96, 150, 80] }); }
    },
    bakery: (r, l) => {
      const [x0, y0, x1, y1] = r;
      const bx0 = x0 + 0.7; const by0 = y0 + 0.9; const bx1 = x1 - 0.6; const by1 = y1 - 1.3;
      box(bx0, by0, 0, bx1, by1, 2.0, matWall, { style: 'brick', holes: [['+y', bx0 + 0.4, bx0 + 1.4, 0.6, 1.5, 'lit'], ['+y', bx0 + 1.9, bx0 + 2.7, 0, 1.4, 'door'], ['+x', by0 + 0.6, by0 + 1.6, 0.6, 1.5, 'lit']] });
      roof(bx0 - 0.3, by0 - 0.3, bx1 + 0.3, by1 + 0.3, 2.0, 1.5, 'x', matRoof, { tile: [150, 92, 60] });
      box(bx1 - 1.0, by0 + 0.4, 2.8, bx1 - 0.5, by0 + 0.9, 4.0, matWall, { style: 'stone' });
      if (l >= 5) box(bx0 + 0.5, by0 + 0.4, 2.8, bx0 + 1.0, by0 + 0.9, 3.8, matWall, { style: 'stone' });
      if (l >= 3) flat(bx0 + 0.2, by1, 1.5, bx1 - 0.2, by1 + 0.6, 1.62, [214, 178, 96], { stripes: [[214, 178, 96], CREAM] });
      lights.push([(bx0 + bx1) / 2, by1 + 0.8, 1.8]);
    },
    terrace: (r, l) => {
      const [x0, y0, x1, y1] = r;
      flat(x0 + 0.5, y0 + 0.5, 0, x1 - 0.5, y1 - 0.5, 0.25, WOOD, { topc: [160, 108, 68] });
      const spots = [[x0 + 1.8, y0 + 1.6, PINK], [x1 - 1.8, y0 + 1.8, [120, 160, 200]], [x0 + 3.0, y1 - 1.5, PINK], [x1 - 1.4, y1 - 1.3, [230, 200, 110]]];
      for (const [tx, ty, col] of spots.slice(0, Math.min(4, 1 + l))) {
        flat(tx - 0.05, ty - 0.05, 0.25, tx + 0.05, ty + 0.05, 2.0, CREAM);
        cone(tx, ty, 1.75, 0.95, 0.75, matFlat, { color: col });
        if (SE.snow) cone(tx, ty, 2.2, 0.55, 0.3, matFlat, { color: [222, 228, 240] });
        flat(tx - 0.5, ty - 0.5, 0.8, tx + 0.5, ty + 0.5, 0.9, WOOD_D, { topc: 'snow' });
      }
      lights.push([(x0 + x1) / 2, (y0 + y1) / 2, 3.2 + l * 0.2]);
    },
    roastery: (r, l) => {
      const [x0, y0, x1, y1] = r;
      const bx0 = x0 + 0.8; const by0 = y0 + 0.9; const bx1 = x1 - 0.8; const by1 = y1 - 1.3;
      box(bx0, by0, 0, bx1, by1, 2.0, matWall, { style: 'stone', holes: [['+y', bx0 + 0.4, bx0 + 1.3, 0, 1.4, 'door'], ['+x', by0 + 0.6, by0 + 1.6, 0.6, 1.5, 'lit']] });
      roof(bx0 - 0.3, by0 - 0.3, bx1 + 0.3, by1 + 0.3, 2.0, 1.4, 'y', matRoof, { tile: [90, 64, 52] });
      box(bx0 + 0.3, by0 + 0.3, 2.6, bx0 + 0.9, by0 + 0.9, 4.6, matWall, { style: 'brick' });
      const sacks = Math.min(4, l + 1);
      for (let i = 0; i < sacks; i += 1) flat(bx1 + 0.1 + (i % 2) * 0.45, by1 - 0.4 - Math.floor(i / 2) * 0.5, 0, bx1 + 0.45 + (i % 2) * 0.45, by1 - 0.05 - Math.floor(i / 2) * 0.5, 0.45, [176, 140, 96], { topc: [196, 160, 112] });
      lights.push([(bx0 + bx1) / 2, by1 + 0.8, 1.8]);
    },
  };
  for (const [slot, r] of Object.entries(SLOT)) {
    const p = st.plots.find((x) => x.slot === Number(slot));
    if (!p || !p.building) sign(r);
    else if (p.level === 0) site(r, p.pct, ['bakery', 'roastery'].includes(p.building) ? 'brick' : 'planks');
    else DRAW[p.building](r, p.level);
  }

  // no painted people: the town's people are the real members (their avatars walk around in the Activity)
  if (SE.snow) {
    for (const [z, r] of [[0.45, 0.45], [1.1, 0.32], [1.58, 0.22]]) sphere(3.0, 15.2, z, r, matBall);
    flat(2.95, 15.37, 1.55, 3.05, 15.52, 1.62, [232, 120, 60]);
    flat(2.76, 14.96, 1.75, 3.24, 15.44, 1.8, [52, 44, 60], { topc: [52, 44, 60] });
    flat(2.85, 15.05, 1.8, 3.15, 15.35, 2.05, [52, 44, 60], { topc: [52, 44, 60] });
  } else { flat(2.6, 14.9, 0, 3.4, 15.5, 0.35, [110, 80, 60], { topc: SE.dots ? SE.dots[0] : [214, 110, 140] }); } // a flower bed where the snowman stands in winter
  flat(13.9, 13.6, 0, 14.1, 13.8, 1.0, [54, 40, 40]); flat(13.75, 13.45, 1.0, 14.25, 13.95, 1.35, [180, 60, 50], { topc: 'snow' });

  // decorations from the road
  const D = st.decor;
  if (D.has('lanterns')) for (let x = 7.5; x <= 12.5; x += 1.25) { box(x - 0.1, 12.95, 2.3, x + 0.1, 13.15, 2.5, matGlow); lights.push([x, 13.2, 1.2]); }
  if (D.has('benches')) { bench(12, 14.6); bench(17, 15.2); }
  if (D.has('flowerbeds')) for (const x of [7.2, 12.0]) flat(x, 12.2, 0, x + 0.9, 12.7, 0.25, [110, 80, 60], { topc: [214, 110, 140] });
  if (D.has('fountain')) { flat(16.6, 14.4, 0, 18.0, 15.6, 0.4, STONE, { topc: [100, 150, 190] }); flat(17.2, 14.9, 0.4, 17.4, 15.1, 1.0, STONE_D); sphere(17.3, 15.0, 1.1, 0.18, matBall, { color: [150, 190, 220] }); }
  if (D.has('signpost')) { flat(6.15, 13.75, 0, 6.25, 13.85, 1.6, WOOD_DD); flat(5.6, 13.78, 1.2, 6.7, 13.82, 1.45, WOOD, { topc: 'snow' }); }
  if (D.has('clock')) { flat(12.45, 15.55, 0, 12.55, 15.65, 2.4, [54, 40, 40]); flat(12.3, 15.4, 2.4, 12.7, 15.8, 2.8, CREAM, { topc: [54, 40, 40] }); }
  if (D.has('statue')) { flat(-1.8, 11.6, 0, -1.0, 12.4, 0.5, STONE, { topc: STONE }); person(-1.4, 12.0, [170, 170, 176], [170, 170, 176]); }

  // neighbours
  house(-8, 5.5, -5, 8.2, { h: 1.7, roofc: [70, 82, 110] }); house(-9, 11, -6, 13.6, { h: 1.7, wall: 'brick' });
  house(24, 5, 27, 7.6, { h: 1.7, roofc: [70, 82, 110] }); house(23.5, 11, 26.5, 13.6, { h: 1.7, wall: 'brick' });
  house(-5, 21, -2, 23.6, { h: 1.7, roofc: [96, 70, 110] }); house(5, 21.5, 8, 24.2, { h: 1.7, wall: 'brick', axis: 'y' }); house(14, 21.5, 17, 24.2, { h: 1.7, roofc: [70, 82, 110] });
  ground(21, 20.5, 27, 25, SE.water, 0.02);
  for (let x = -30; x < 50; x += 6) if (!(x >= 5 && x <= 15)) lamp(x + 0.5, 19.0, banner);
  // the forest
  let s2 = 11; const r2 = () => { s2 = (s2 * 16807) % 2147483647; return (s2 - 1) / 2147483646; };
  const uni = (a, b) => a + (b - a) * r2();
  const free = (x, y) => [...Object.values(SLOT), [CX0 - 1, CY0 - 1, CX1 + 1, CY1 + 1]].every(([x0, y0, x1, y1]) => !(x0 - 1.2 <= x && x <= x1 + 1.2 && y0 - 1.2 <= y && y <= y1 + 1.2));
  const tl = D.has('treelights');
  let placed = 0; let guard = 0;
  while (placed < 46 && guard < 5000) {
    guard += 1;
    const tx = uni(-12, 30); const ty = uni(-9, 2.5);
    if (tx + ty < -9 || !free(tx, ty) || (ty > 0.2 && tx >= 0 && tx <= 20)) continue;
    pine(tx, ty, uni(0.75, 1.25), { lit: tl, leafy: placed % 3 === 0 }); placed += 1;
  }
  for (let i = 0; i < 10; i += 1) pine(uni(-14, -10), uni(0, 16), uni(0.8, 1.2), { leafy: i % 3 === 0 });
  for (let i = 0; i < 10; i += 1) pine(uni(28, 32), uni(-2, 15), uni(0.8, 1.2), { leafy: i % 3 === 1 });
  for (const [tx, ty, sc] of [[0.7, 15, 1.0], [19.3, 15.2, 1.1], [15.8, 2.2, 1.2], [18.6, 5.2, 0.9], [16.6, 0.4, 0.8], [19.2, 0.9, 0.8]]) pine(tx, ty, sc, { lit: tl });
  void rnd;
  return { shapes, SLOT, lights, matGround, matGlow };
}

// ---------------- ray casting ----------------
function hitBox(u, w, p) {
  const [x0, y0, z0, x1, y1, z1] = p;
  let lo = z0; let hi = z1; let face = 'top';
  let a = (2 * x0 - w - u) / 2; let b = (2 * x1 - w - u) / 2;
  if (a > lo) lo = a;
  if (b < hi) { hi = b; face = '+x'; }
  a = (2 * y0 - w + u) / 2; b = (2 * y1 - w + u) / 2;
  if (a > lo) lo = a;
  if (b < hi) { hi = b; face = '+y'; }
  return hi >= lo ? [hi, face] : null;
}
function inside(s) {
  const p = s.p;
  if (s.kind === 'sphere') { const [cx, cy, cz, r] = p; return (x, y, z) => (x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2 <= r * r; }
  if (s.kind === 'roof') {
    const [x0, y0, x1, y1, zb, h, axis] = p;
    return (x, y, z) => {
      if (!(x0 <= x && x <= x1 && y0 <= y && y <= y1 && z >= zb)) return false;
      const t = axis === 'x' ? Math.abs(y - (y0 + y1) / 2) / ((y1 - y0) / 2) : Math.abs(x - (x0 + x1) / 2) / ((x1 - x0) / 2);
      return z <= zb + h * (1 - t);
    };
  }
  const [cx, cy, zb, r, h] = p;
  return (x, y, z) => { if (z < zb || z > zb + h) return false; const rr = r * (1 - (z - zb) / h); return (x - cx) ** 2 + (y - cy) ** 2 <= rr * rr; };
}
function zRange(s) {
  const p = s.p;
  if (s.kind === 'roof') return [p[4], p[4] + p[5]];
  if (s.kind === 'sphere') return [p[2] - p[3], p[2] + p[3]];
  return [p[2], p[2] + p[4]];
}
function sbbox(s) {
  const p = s.p; let x0; let y0; let z0; let x1; let y1; let z1;
  if (s.kind === 'box') [x0, y0, z0, x1, y1, z1] = p;
  else if (s.kind === 'roof') { [x0, y0, x1, y1, z0] = p; z1 = z0 + p[5]; }
  else if (s.kind === 'sphere') { const [cx, cy, cz, r] = p; x0 = cx - r; y0 = cy - r; x1 = cx + r; y1 = cy + r; z0 = cz - r; z1 = cz + r; }
  else { const [cx, cy, zb, r, h] = p; x0 = cx - r; y0 = cy - r; x1 = cx + r; y1 = cy + r; z0 = zb; z1 = zb + h; }
  let a = Infinity; let b = Infinity; let c = -Infinity; let d = -Infinity;
  for (const X of [x0, x1]) for (const Y of [y0, y1]) for (const Z of [z0, z1]) { const [sx, sy] = proj(X, Y, Z); a = Math.min(a, sx); b = Math.min(b, sy); c = Math.max(c, sx); d = Math.max(d, sy); }
  return [a - 1, b - 1, c + 1, d + 1];
}

// moonlight comes from behind the town (up and to the back-left), so shadows fall toward us
const LIGHT = (() => { const v = [-0.42, -0.62, 0.66]; const n = Math.hypot(...v); return v.map((x) => x / n); })();
const EMIT = new Set([GLOW, GLOW2]);
function render(st) {
  const { shapes, lights, matGround, matGlow } = build(st);
  for (const s of shapes) { s.bb = sbbox(s); if (s.kind !== 'box') { s.in = inside(s); s.zr = zRange(s); } }
  const px = new Uint8ClampedArray(W * H * 4);
  const ids = new Int32Array(W * H).fill(-1); const zs = new Float32Array(W * H);
  const wx = new Float32Array(W * H); const wy = new Float32Array(W * H); const tops = new Uint8Array(W * H); const emit = new Float32Array(W * H);
  // a column index: shapes by screen x, to skip most of them
  const cols = Array.from({ length: W }, () => []);
  shapes.forEach((s, i) => { for (let x = Math.max(0, Math.floor(s.bb[0])); x <= Math.min(W - 1, Math.ceil(s.bb[2])); x += 1) cols[x].push(i); });
  for (let sy = 0; sy < H; sy += 1) {
    for (let sx = 0; sx < W; sx += 1) {
      const u = (sx + 0.5 - OX) / TX; const w = (sy + 0.5 - OY) / (TX / 2);
      let best = null;
      for (const si of cols[sx]) {
        const s = shapes[si];
        if (sy < s.bb[1] || sy > s.bb[3]) continue;
        if (s.kind === 'box') {
          const h = hitBox(u, w, s.p);
          if (h && (!best || h[0] > best[0])) best = [h[0], h[1], si];
        } else {
          const [zmin, zmax] = s.zr;
          if (best && best[0] >= zmax) continue;
          for (let z = zmax, lo = Math.max(zmin, best ? best[0] : zmin); z >= lo; z -= 1 / 16) {
            if (s.in((w + 2 * z + u) / 2, (w + 2 * z - u) / 2, z)) { if (!best || z > best[0]) best = [z, 'roof', si]; break; }
          }
        }
      }
      const o = (sy * W + sx) * 4;
      let c = NIGHT;
      if (best) {
        const [z, face, si] = best;
        ids[sy * W + sx] = si; zs[sy * W + sx] = z;
        const s = shapes[si];
        const X = (w + 2 * z + u) / 2; const Y = (w + 2 * z - u) / 2;
        c = s.mat(face, X, Y, z, sx, sy, s.kw);
        if (!c) c = NIGHT;
        wx[sy * W + sx] = X; wy[sy * W + sx] = Y;
        if (s.mat === matGround && face === 'top') tops[sy * W + sx] = 1;
        else if (face === 'top' && s.kind === 'box') tops[sy * W + sx] = 2; // flat tops (fences, tables, benches) get shadows too; roofs and trees shade themselves
        if (EMIT.has(c) || s.mat === matGlow) emit[sy * W + sx] = 1;
      }
      px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = 255;
    }
  }
  // shadows and ambient occlusion: is something between this bit of ground and the moon? (a grid of shapes by world cell)
  const solid = shapes.filter((s) => !(s.mat === matGround));
  const grid = new Map(); const key = (x, y) => `${Math.floor(x)},${Math.floor(y)}`;
  for (const s of solid) {
    const p = s.p; let x0; let y0; let x1; let y1;
    if (s.kind === 'box' || s.kind === 'roof') [x0, y0] = p, x1 = s.kind === 'box' ? p[3] : p[2], y1 = s.kind === 'box' ? p[4] : p[3];
    else { const r = s.kind === 'sphere' ? p[3] : p[3]; x0 = p[0] - r; y0 = p[1] - r; x1 = p[0] + r; y1 = p[1] + r; }
    for (let gx = Math.floor(x0); gx <= Math.floor(x1); gx += 1) for (let gy = Math.floor(y0); gy <= Math.floor(y1); gy += 1) {
      const k = `${gx},${gy}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(s);
    }
  }
  const occupied = (x, y, z) => {
    const list = grid.get(key(x, y)); if (!list) return false;
    for (const s of list) {
      if (s.kind === 'box') { const p = s.p; if (x >= p[0] && x <= p[3] && y >= p[1] && y <= p[4] && z >= p[2] && z <= p[5]) return true; }
      else if (s.in(x, y, z)) return true;
    }
    return false;
  };
  const lightAt = (x, y) => { let k = 0; for (const [lx, ly, r] of lights) { const d = Math.hypot(x - lx, y - ly); if (d < r) k = Math.max(k, 1 - d / r); } return k; };
  const SHADOW = st.season === 'winter' ? [96, 104, 150] : [40, 52, 70];
  for (let i = 0; i < W * H; i += 1) {
    if (!tops[i]) continue;
    const x = wx[i]; const y = wy[i]; const z = zs[i] + 0.04;
    let shade = 0;
    // cast toward the moon
    for (let t = tops[i] === 1 ? 0.12 : 0.3; t < 5.5; t += 0.14) { if (occupied(x + LIGHT[0] * t, y + LIGHT[1] * t, z + LIGHT[2] * t)) { shade = 0.42; break; } }
    // ambient occlusion: walls and trunks close by darken the ground at their feet
    if (tops[i] === 1) {
      let occ = 0;
      for (let a = 0; a < 8; a += 1) { const ang = a * Math.PI / 4; if (occupied(x + Math.cos(ang) * 0.32, y + Math.sin(ang) * 0.32, z + 0.18)) occ += 1; }
      shade = Math.max(shade, Math.min(0.38, occ * 0.09));
    }
    if (!shade) continue;
    shade *= 1 - Math.min(1, lightAt(x, y) * 1.3); // lamps fill the shadows in
    const sx = i % W; const sy = Math.floor(i / W);
    const bay = ((((sx % 4) * 4 + (sy % 4) * 7) % 16) / 16 - 0.5) * 0.08; // ordered dither keeps it pixel-art
    const o = i * 4; const c = mix([px[o], px[o + 1], px[o + 2]], SHADOW, Math.max(0, shade + bay));
    px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2];
  }
  // outlines
  const out = [];
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const me = ids[y * W + x]; if (me < 0) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx; const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const nb = ids[ny * W + nx];
        if (nb < 0 || (nb !== me && zs[ny * W + nx] < zs[y * W + x] - 0.6)) { out.push(y * W + x); break; }
      }
    }
  }
  for (const i of out) { const o = i * 4; const c = mix([px[o], px[o + 1], px[o + 2]], [24, 16, 28], 0.45); px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; }
  // bloom: lit windows and lamps glow softly into the night (blurred twice, added warm)
  let b = emit;
  for (let pass = 0; pass < 3; pass += 1) {
    const t = new Float32Array(W * H); const R = 3;
    for (let y = 0; y < H; y += 1) { let acc = 0; for (let x = -R; x < W + R; x += 1) { if (x + R < W) acc += b[y * W + x + R]; if (x - R - 1 >= 0) acc -= b[y * W + x - R - 1]; if (x >= 0 && x < W) t[y * W + x] = acc / (2 * R + 1); } }
    const t2 = new Float32Array(W * H);
    for (let x = 0; x < W; x += 1) { let acc = 0; for (let y = -R; y < H + R; y += 1) { if (y + R < H) acc += t[(y + R) * W + x]; if (y - R - 1 >= 0) acc -= t[(y - R - 1) * W + x]; if (y >= 0 && y < H) t2[y * W + x] = acc / (2 * R + 1); } }
    b = t2;
  }
  for (let i = 0; i < W * H; i += 1) {
    const k = Math.min(0.55, b[i] * 2.2); if (k < 0.02 || emit[i]) continue;
    const o = i * 4; px[o] = Math.min(255, px[o] + 255 * k * 0.55); px[o + 1] = Math.min(255, px[o + 1] + 196 * k * 0.55); px[o + 2] = Math.min(255, px[o + 2] + 110 * k * 0.45);
  }
  // vignette
  const [cxs, cys] = proj(10, 10, 0);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const d = ((x - cxs) / 250) ** 2 + ((y - cys) / 165) ** 2;
      const k = Math.max(0, Math.min(0.42, (d - 0.35) * 0.55));
      const bayer = (((x % 4) * 4 + (y % 4) * 7) % 16) / 16 * 0.06;
      if (k > 0) { const o = (y * W + x) * 4; const c = mix([px[o], px[o + 1], px[o + 2]], [30, 34, 66], Math.max(0, k - bayer)); px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; }
    }
  }
  // falling snow (winter) or fireflies
  let s3 = 7; const r3 = () => { s3 = (s3 * 16807) % 2147483647; return s3 / 2147483647; };
  const n = st.clean ? 0 : st.season === 'winter' ? 140 : 40; // the Activity animates its own snow
  for (let i = 0; i < n; i += 1) {
    const x = Math.floor(r3() * W); const y = Math.floor(r3() * H); const o = (y * W + x) * 4;
    const c = st.season === 'winter' ? [232, 236, 246] : [250, 226, 140];
    px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2];
  }
  return px;
}

// ---------------- the picture: art pixels ×5, then sharp labels ----------------
const LABEL = { garden: 'Garden', bakery: 'Bakery', terrace: 'Terrace', roastery: 'Roastery' };
const OPENS = { 1: 5, 2: 9, 3: 14, 4: 20 };
async function draw(st) {
  const cv = require('./namecard').getCanvas();
  if (!cv) return null;
  const px = render(st);
  const small = cv.createCanvas(W, H);
  const sctx = small.getContext('2d');
  const id = sctx.createImageData(W, H); id.data.set(px); sctx.putImageData(id, 0, 0);
  const big = cv.createCanvas(W * S, H * S);
  const ctx = big.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, 0, 0, W * S, H * S);
  const label = (xw, yw, zw, text, size = 26, col = '#f6e8d0') => {
    const [sx, sy] = proj(xw, yw, zw);
    ctx.font = `${size}px Chalk`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 8; ctx.strokeStyle = '#281a14'; ctx.lineJoin = 'round';
    ctx.strokeText(text, sx * S, sy * S); ctx.fillStyle = col; ctx.fillText(text, sx * S, sy * S);
  };
  label(10, 9.5, 5.6, st.name, 34, '#ffe2aa');
  const SLOT = { 1: [1, 8, 5.6, 14], 2: [14.4, 8, 19, 14], 3: [7, 1.4, 13, 6], 4: [1, 1, 5.6, 6.4] };
  const LZ = { 1: 3.2, 2: 3.8, 3: 3.0, 4: 3.0 };
  for (const [slot, r] of Object.entries(SLOT)) {
    const p = st.plots.find((x) => x.slot === Number(slot));
    const mx = (r[0] + r[2]) / 2; const my = (r[1] + r[3]) / 2;
    if (!p) label(slot === '3' ? mx + 1.6 : mx, slot === '3' ? my - 1.2 : my, 2.4, `opens at road level ${OPENS[slot]}`, 22, '#dcdce8');
    else if (!p.building) label(mx, my, 2.4, 'the town is voting', 22, '#ffdc96');
    else if (p.level === 0) label(mx, my, LZ[slot], `${LABEL[p.building]} · ${Math.round(p.pct * 100)}%`, 26, '#ffdc96');
    else label(mx, my, LZ[slot], `${LABEL[p.building]} · lv ${p.level}${p.upgrading ? ` (${Math.round(p.pct * 100)}%)` : ''}`, 26);
  }
  return big.toBuffer('image/png');
}

// The café's town state → picture (cached until it changes)
const cache = new Map();
async function stateOf(gid) {
  const town = require('./town');
  const { query } = require('../db');
  const cafe = (await query('SELECT name FROM cafes WHERE guild_id = $1', [gid])).rows[0];
  const [plots, rows] = await Promise.all([town.plots(gid), town.buildings(gid)]);
  const road = require('./road');
  const decor = new Set([...(road.unlockCache.get(gid) ?? [])].filter((k) => k.startsWith('decor:')).map((k) => k.slice(6)));
  return {
    name: (cafe?.name ?? 'The Café').slice(0, 28),
    season: require('./cafe').season(),
    decor,
    plots: plots.map((p) => {
      const r = rows.find((x) => x.building === p.building);
      return { slot: p.plot, building: p.building, level: r?.level ?? 0, pct: r ? town.pct(r) : 0, upgrading: Boolean(r && town.building(r) && r.level > 0) };
    }),
  };
}
async function buffer(gid, { clean = false } = {}) {
  const st = { ...(await stateOf(gid)), clean };
  const key = JSON.stringify({ ...st, decor: [...st.decor].sort(), plots: st.plots.map((p) => ({ ...p, pct: Math.round(p.pct * 20) })) });
  const ck = `${gid}:${clean ? 1 : 0}`;
  const c = cache.get(ck);
  if (c && c.key === key) return c.buf;
  const buf = await draw(st);
  if (buf) cache.set(ck, { key, buf });
  return buf;
}
async function file(gid) {
  const buf = await buffer(gid);
  if (!buf) return null;
  const { AttachmentBuilder } = require('discord.js');
  return new AttachmentBuilder(buf, { name: 'town.png' });
}
// Where things are on the picture (for the Activity's hotspots): screen boxes in 0..1
function hotspots() {
  const SLOT = { 1: [1, 8, 5.6, 14], 2: [14.4, 8, 19, 14], 3: [7, 1.4, 13, 6], 4: [1, 1, 5.6, 6.4] };
  // the outline of the plot's block on the picture (convex hull of its 8 corners), as 0..1 points
  const hull = (pts) => {
    const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = []; for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    const up = []; for (const q of p.reverse()) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
    return [...lo.slice(0, -1), ...up.slice(0, -1)];
  };
  const box = ([x0, y0, x1, y1], z = 3) => {
    const pts = [];
    for (const x of [x0, x1]) for (const y of [y0, y1]) for (const zz of [0, z]) { const [sx, sy] = proj(x, y, zz); pts.push([sx / W, sy / H]); }
    const xs = pts.map((p) => p[0]); const ys = pts.map((p) => p[1]);
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), poly: hull(pts) };
  };
  const at = (x, y, z) => { const [sx, sy] = proj(x, y, z); return [sx / W, sy / H]; };
  return {
    smoke: [at(11.9, 8.3, 5.5)], // the café's chimney (the Activity draws the smoke)
    lamps: [[6.6, 15.1], [13.4, 15.1], ...Array.from({ length: 14 }, (_, i) => [-30 + i * 6 + 0.5, 19]).filter(([x]) => !(x >= 5.5 && x <= 15.5))].map(([x, y]) => at(x, y, 2.4)),
    cafe: box([7, 7, 13, 12], 4.8), slots: Object.fromEntries(Object.entries(SLOT).map(([k, r]) => [k, box(r)])) };
}
// ground point (world x, y) ↔ picture (0..1)
const toScreen = (x, y) => { const [sx, sy] = proj(x, y, 0); return [sx / W, sy / H]; };
const toWorld = (fx, fy) => { const sx = fx * W; const sy = fy * H; const a = (sx - OX) / TX; const b = (sy - OY) / (TX / 2); return [(a + b) / 2, (b - a) / 2]; };

module.exports = { render, draw, buffer, file, stateOf, hotspots, toScreen, toWorld, W, H, S, cache };
void path;
