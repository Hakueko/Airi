// Airi's café, as a Discord Activity: the Christmas café, where you click a free seat to sit down.
// Outside Discord (no frame_id in the address) it runs a demo with sample guests, for previews.
import * as SDK from '@discord/embedded-app-sdk';
const { DiscordSDK } = SDK;
const UNLOCKED = SDK.Common?.OrientationLockStateTypeObject?.UNLOCKED ?? 1;
import { SCENE } from './scene.js';
import * as V12 from './v12.js';
import * as V13 from './v13.js';
import * as Hang from './hangout.js';

const $ = (id) => document.getElementById(id);
const DEMO = !new URLSearchParams(location.search).has('frame_id');
const AREA = (a) => (a.startsWith('table') ? `Table ${a.slice(6)}` : a === 'the counter' ? 'the counter' : 'the fireside');
let sdk; let token; let guild; let data = { people: [] }; let seen = new Set();
let myEmote = null; // { e, at }: shown right away, before the server confirms it

const api = async (path, body) => {
  if (DEMO) return demo(path, body);
  const r = await fetch(`/.proxy/api/${path}${body ? '' : `?guild=${guild}`}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify({ guild, ...body }) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Something went wrong');
  return j;
};

let toastT;
function toast(text) {
  $('toast').textContent = text; $('toast').hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { $('toast').hidden = true; }, 2600);
}

// ---------------------------------------------------------------- layout: desktop, phone landscape, phone portrait
// Landscape: the whole café fits (half steps when big, so the pixels stay crisp).
// Portrait: the café is shown taller than the screen is wide, and you swipe sideways to look around.
const [SW, SH] = SCENE.size;
let zoom = 1; let panX = 0; let panning = false;
function fit(centreOn) {
  const vw = window.innerWidth; const vh = window.innerHeight;
  const portrait = vh > vw * 1.1;
  if (portrait) zoom = Math.max(vw / SW, Math.min(vh * 0.7 / SH, 4));
  else {
    const z = Math.min(vw / SW, vh / SH);
    zoom = z >= 2 ? Math.floor(z * 2) / 2 : z;
  }
  const w = SW * zoom; const h = SH * zoom;
  panning = w > vw + 1;
  if (!panning) panX = (vw - w) / 2;
  else if (centreOn != null) panX = vw / 2 - centreOn * zoom;
  clampPan();
  const top = portrait ? Math.max(0, (vh - h) / 2 - vh * 0.03) : (vh - h) / 2;
  $('stage').style.top = `${top}px`;
  document.body.classList.toggle('portrait', portrait);
  $('hint').hidden = !panning || hintSeen;
}
function clampPan() {
  const w = SW * zoom;
  if (panning) panX = Math.min(0, Math.max(window.innerWidth - w, panX));
  $('stage').style.transform = `translate(${panX}px, 0) scale(${zoom})`;
}
let hintSeen = false;
const mySeat = () => SCENE.seats.find((s) => s.id === data.people.find((p) => p.me)?.seat);

function tip(e, text) {
  const t = $('tip'); t.textContent = text; t.hidden = false;
  t.style.left = `${Math.min(e.clientX + 14, window.innerWidth - t.offsetWidth - 8)}px`; t.style.top = `${e.clientY + 16}px`;
}

function avatar(p) {
  const box = document.createElement('div'); box.className = 'av';
  const ini = () => { box.textContent = ''; const d = document.createElement('div'); d.className = 'ini'; d.textContent = (p.name[0] || '?').toUpperCase(); box.append(d); };
  if (p.av) {
    const img = document.createElement('img');
    img.src = p.av.startsWith('data:') ? p.av : `/.proxy/api/avatar?p=${encodeURIComponent(p.av)}`;
    img.alt = ''; img.onerror = ini; box.append(img);
  } else ini();
  return box;
}

function draw() {
  const layer = $('layer');
  layer.textContent = '';
  const petEls = []; const drinkEls = [];
  const bySeat = Object.fromEntries(data.people.map((p) => [p.seat, p]));
  // far seats first, so nearer avatars sit on top
  for (const st of [...SCENE.seats].sort((a, b) => b.z - a.z)) {
    const p = bySeat[st.id];
    if (!p) continue; // free seats glow on the canvas instead
    const r = Math.min(8, Math.max(5.5, st.r * 0.5)); // avatar radius: a bit of depth, never huge
    const el = document.createElement('div');
    el.className = `seat taken${p.me ? ' me' : ''}`; el.dataset.seat = st.id;
    Object.assign(el.style, { left: `${st.x - r}px`, top: `${st.y - r * 0.6}px`, width: `${r * 2}px`, height: `${r * 2}px` });
    const av = avatar(p);
    // nearer furniture hides part of the avatar too, unless that would hide most of it (people must stay findable)
    const m = petMask(st.x - r, st.y - r * 0.6, r * 2, r * 2, st.z);
    if (m.url && m.seen >= 0.4) Object.assign(av.style, { maskImage: `url(${m.url})`, webkitMaskImage: `url(${m.url})`, maskSize: '100% 100%', webkitMaskSize: '100% 100%' });
    el.append(av);
    if (p.me) { const y = document.createElement('div'); y.className = 'you'; y.textContent = 'you'; el.append(y); }
    const emote = p.me && myEmote && Date.now() - myEmote.at < 6000 ? myEmote.e : p.emote;
    if (emote) { const b = document.createElement('div'); b.className = 'bubble'; b.textContent = emote; el.append(b); }
    if (p.drink) {
      const d = document.createElement('div'); d.className = 'drink'; d.textContent = p.drink;
      Object.assign(d.style, { left: `${st.x + r * 0.9}px`, top: `${st.y + r * 0.7}px` });
      drinkEls.push(d);
    }
    if (!seen.has(`${p.id}:${st.id}`)) el.classList.add('pop');
    if (p.pet) petEls.push(petAt(p, st));
    el.addEventListener('mousemove', (e) => { e.stopPropagation(); hover = 0; $('stage').classList.toggle('point', p.me); tip(e, p.me ? `You · ${AREA(st.area)} · click to get up` : `${p.name} · ${AREA(st.area)}`); });
    el.addEventListener('mouseleave', () => { $('tip').hidden = true; });
    layer.append(el);
  }
  for (const img of petEls) layer.prepend(img); // pets on the floor, under the avatars
  for (const d of drinkEls) layer.append(d);
  seen = new Set(data.people.map((p) => `${p.id}:${p.seat}`));
  V12.decorate(layer); // v1.2: baristas behind the counter
  drawBoard();
  const mine = data.people.find((p) => p.me);
  const area = mine && SCENE.seats.find((s) => s.id === mine.seat)?.area;
  const mates = mine ? data.people.filter((p) => !p.me && SCENE.seats.find((s) => s.id === p.seat)?.area === area) : [];
  $('me').textContent = mine
    ? `You're at ${AREA(area)}${mates.length ? ` with ${mates.map((p) => p.name).join(', ')} · +10% XP ✨` : ' · invite someone for +10% XP'}`
    : touch ? 'Tap a glowing chair to sit down ☕' : 'Click a glowing chair to sit down ☕';
  $('leave').hidden = !mine;
  $('emotes').hidden = !mine;
  if (picked) showPick();
  $('count').textContent = `${data.people.length} of ${SCENE.seats.length} seats taken`;
  const you = data.you;
  $('you').textContent = you ? `🪙 ${you.credits}${you.order ? ` · ☕ ${you.order.name} ${you.order.status === 'brewing' ? 'brewing…' : 'ordered'}` : ''}` : '';
}

async function refresh() {
  try {
    data = await api('state');
    V12.update(data);
    if (data.cafe?.name) { $('name').textContent = data.cafe.name; $('tagline').textContent = data.cafe.tagline || 'Pull up a chair ☕'; }
    draw();
  } catch (e) { $('me').textContent = e.message; }
}

async function sit(seat) {
  $('tip').hidden = true; picked = 0; hover = 0; $('sithere').hidden = true;
  try { data = { ...data, ...(await api('sit', { seat })) }; refresh(); toast(`You sat down at ${AREA(data.area)} ☕`); } catch (e) { toast(e.message); refresh(); }
}

async function leave() {
  $('tip').hidden = true;
  try { data = { ...data, ...(await api('leave', {})) }; draw(); toast('You got up and stretched 🚶'); } catch (e) { toast(e.message); }
}

// ---------------------------------------------------------------- pets beside their owner's chair
// The pet sits on the floor next to the chair. Furniture nearer to us than the pet hides it (depth from seats-xmas-3.png;
// avatars use the same masks),
// and it takes whichever side of the chair shows more of it.
const RATIO = {}; // pet picture width / height
function petAt(p, st) {
  const type = p.pet.type;
  const k = st.r / 0.34; // pixels per metre at this seat
  const h = Math.max(7, Math.min(16, k * 0.36));
  const w = h * (RATIO[type] ?? 0.8);
  const bottom = st.y + k * 0.98;
  const sides = [st.x + k * 0.22, st.x - k * 0.22 - w];
  let best = null;
  for (const x of sides) {
    const m = petMask(x, bottom - h, w, h, st.z);
    if (!best || m.seen > best.seen) best = { x, ...m };
  }
  const img = document.createElement('img');
  img.className = `pet${seen.has(`${p.id}:${st.id}`) ? '' : ' pop'}`;
  img.src = `assets/pets/${type}.png`; img.alt = '';
  if (!RATIO[type]) img.onload = () => { RATIO[type] = img.naturalWidth / img.naturalHeight; draw(); };
  Object.assign(img.style, { height: `${h}px`, width: `${w}px`, left: `${best.x}px`, top: `${bottom - h}px` });
  if (best.url) Object.assign(img.style, { maskImage: `url(${best.url})`, webkitMaskImage: `url(${best.url})`, maskSize: '100% 100%', webkitMaskSize: '100% 100%' });
  if (best.seen < 0.15) img.style.display = 'none'; // almost fully behind furniture: let it hide
  return img;
}
const masks = new Map();
function petMask(x0, y0, w, h, z) {
  if (!depth) return { seen: 1, url: null };
  const key = [Math.round(x0), Math.round(y0), Math.ceil(w), Math.ceil(h), z].join(',');
  if (masks.has(key)) return masks.get(key);
  const X = Math.floor(x0); const Y = Math.floor(y0); const W = Math.ceil(x0 + w) - X; const H = Math.ceil(y0 + h) - Y;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); const im = g.createImageData(W, H);
  let open = 0; let hidden = 0;
  for (let yy = 0; yy < H; yy++) for (let xx = 0; xx < W; xx++) {
    const sx = X + xx; const sy = Y + yy;
    const d = sx >= 0 && sx < 480 && sy >= 0 && sy < 270 ? depth[sy * 480 + sx] : 0;
    const behind = d > 0 && d / 30 < z - 0.1; // something nearer than the pet is drawn here
    if (behind) hidden++; else { open++; im.data[(yy * W + xx) * 4 + 3] = 255; }
  }
  g.putImageData(im, 0, 0);
  // the picture is shown at its own size, so the mask has to line up with the element box, not the pixel grid
  const out = { seen: open / (open + hidden), url: hidden ? c.toDataURL() : null, ox: x0 - X, oy: y0 - Y };
  if (hidden) {
    const c2 = document.createElement('canvas'); const sc = 8; c2.width = Math.ceil(w * sc); c2.height = Math.ceil(h * sc);
    const g2 = c2.getContext('2d'); g2.imageSmoothingEnabled = false;
    g2.drawImage(c, -out.ox * sc, -out.oy * sc, W * sc, H * sc);
    out.url = c2.toDataURL();
  }
  masks.set(key, out);
  return out;
}

// ---------------------------------------------------------------- the chalkboard on the wall
const [BX0, BY0, BX1, BY1] = SCENE.board;
Object.assign($('board').style, { left: `${BX0}px`, top: `${BY0}px`, width: `${BX1 - BX0 + 1}px`, height: `${BY1 - BY0 + 1}px` });
function drawBoard() {
  const b = data.board;
  if (!b) { $('board').innerHTML = '<b>MERRY XMAS</b>'; return; }
  const lines = [`<b>Café · lv ${b.level}</b>`, `☕ ${b.served} served`, b.goal ? `🎯 ${b.week}/${b.goal} week` : `🔔 ${b.waiting} waiting`];
  if (b.festival) lines.push(`${b.festival.emoji} ${Math.min(b.festival.served, b.festival.goal)}/${b.festival.goal}`);
  $('board').innerHTML = lines.join('<br>');
}
function openStats() {
  const b = data.board; if (!b) return;
  const rows = [['Café level', b.level], ['Cups served', b.served], ...(b.goal ? [['This week', `${b.week} / ${b.goal}`]] : []),
    ['Orders waiting', b.waiting], ...(b.festival ? [[`${b.festival.emoji} ${b.festival.name} goal`, `${Math.min(b.festival.served, b.festival.goal)} / ${b.festival.goal}`]] : []),
    ...(data.you ? [['Your credits', data.you.credits]] : [])];
  panel('📋 Café board', rows.map(([k, v]) => `<div class="stat"><span>${k}</span><span>${v}</span></div>`).join(''));
}
$('board').addEventListener('pointerup', (e) => { e.stopPropagation(); if (!down?.moved) openStats(); down = null; });

function panel(title, html) {
  $('paneltitle').textContent = title; $('panelbody').innerHTML = html; $('panel').hidden = false;
}
const closePanel = () => { $('panel').hidden = true; };
$('panelx').addEventListener('click', closePanel);
$('panel').addEventListener('click', (e) => { if (e.target === $('panel')) closePanel(); });

// ---------------------------------------------------------------- ordering at the counter
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
async function openMenu() {
  $('tip').hidden = true;
  panel('☕ Order at the counter', '<div class="group">Loading the menu…</div>');
  try {
    const { items } = await api('menu');
    const groups = [
      ['✨ Festival', items.filter((i) => i.tag && !['house', 'special', null].includes(i.tag))],
      ['🎨 House drinks', items.filter((i) => i.tag === 'house')],
      ['☕ Drinks', items.filter((i) => i.type === 'drink' && (!i.tag || i.tag === 'special'))],
      ['🍰 Sweets', items.filter((i) => i.type === 'sweet')],
    ].filter(([, l]) => l.length);
    $('panelbody').innerHTML = (data.you ? `<div class="group">You have 🪙 ${data.you.credits} credits</div>` : '')
      + groups.map(([g, l]) => `<div class="group">${g}</div>${l.map((i) => `<button class="item" data-id="${esc(i.id)}"><span>${esc(i.emoji)} ${esc(i.name)}${i.tag === 'special' ? ' ✨' : ''}</span><span class="p">${i.price} 🪙</span></button>`).join('')}`).join('');
    for (const b of $('panelbody').querySelectorAll('.item')) b.addEventListener('click', () => order(b.dataset.id));
  } catch (e) { $('panelbody').innerHTML = `<div class="group">${esc(e.message)}</div>`; }
}
async function order(id) {
  closePanel();
  try {
    const r = await api('order', { item: id });
    if (r.you) { data.you = r.you; data.board = r.board; draw(); }
    toast(r.text.split('\n')[0]);
    for (const line of r.text.split('\n').slice(1)) setTimeout(() => toast(line), 2800);
  } catch (e) { toast(e.message); }
}
$('orderbtn').addEventListener('click', openMenu);

// ---------------------------------------------------------------- glowing seats
// seats-xmas-3.png says which seat owns each pixel (red channel = seat number, 0 = none, 200 = counter)
// and how far away the furniture at that pixel is (green channel = metres × 30, 0 = just the room).
const gl = $('glow').getContext('2d');
let ids = null; let depth = null; let shapes = []; let hover = 0;
const idImg = new Image();
idImg.src = 'assets/seats-xmas-3.png';
idImg.onload = () => {
  const c = document.createElement('canvas'); c.width = 480; c.height = 270;
  const g = c.getContext('2d'); g.drawImage(idImg, 0, 0);
  const px = g.getImageData(0, 0, 480, 270).data;
  ids = new Uint8Array(480 * 270);
  depth = new Uint8Array(480 * 270);
  for (let i = 0; i < ids.length; i++) { ids[i] = px[i * 4 + 3] > 0 ? px[i * 4] : 0; depth[i] = px[i * 4 + 1]; }
  masks.clear(); draw();
  // per seat: its filled shape and a 1px outline around it
  shapes = [...SCENE.seats.map((_, n) => n + 1), COUNTER].map((id) => {
    const fill = new ImageData(480, 270); const edge = new ImageData(480, 270);
    for (let y = 1; y < 269; y++) for (let x = 1; x < 479; x++) {
      const i = y * 480 + x;
      if (ids[i] === id) { fill.data.set([255, 214, 140, 255], i * 4); continue; }
      if (ids[i - 1] === id || ids[i + 1] === id || ids[i - 480] === id || ids[i + 480] === id) edge.data.set([255, 226, 150, 255], i * 4);
    }
    const mk = (d) => { const k = document.createElement('canvas'); k.width = 480; k.height = 270; k.getContext('2d').putImageData(d, 0, 0); return k; };
    return { fill: mk(fill), edge: mk(edge) };
  });
};

function seatAt(e) {
  if (!ids) return 0;
  const r = $('stage').getBoundingClientRect();
  const x = Math.floor((e.clientX - r.left) / r.width * 480); const y = Math.floor((e.clientY - r.top) / r.height * 270);
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
    const xx = x + dx; const yy = y + dy;
    if (xx >= 0 && xx < 480 && yy >= 0 && yy < 270 && ids[yy * 480 + xx]) return ids[yy * 480 + xx];
  }
  return 0;
}
const takenBy = (st) => data.people.find((p) => p.seat === st.id);
const COUNTER = 200; // the counter's pixels in seats-xmas-3.png

$('stage').addEventListener('mousemove', (e) => {
  const id = seatAt(e); const st = SCENE.seats[id - 1];
  hover = id;
  if (id === COUNTER) { $('stage').classList.add('point'); tip(e, 'Order at the counter ☕'); return; }
  if (!st) { $('tip').hidden = true; $('stage').classList.remove('point'); return; }
  const p = takenBy(st);
  $('stage').classList.toggle('point', !p || p.me);
  tip(e, p ? (p.me ? `You · ${AREA(st.area)} · click to get up` : `${p.name} · ${AREA(st.area)}`) : `Free seat · ${AREA(st.area)} · click to sit`);
});
$('stage').addEventListener('mouseleave', () => { hover = 0; $('tip').hidden = true; });
let touch = matchMedia('(pointer: coarse)').matches; let picked = 0; let down = null;
function seatFrom(e) {
  const el = e.target.closest?.('.seat');
  if (el) return SCENE.seats.findIndex((s) => s.id === el.dataset.seat) + 1;
  return seatAt(e);
}
function showPick() {
  const st = SCENE.seats[picked - 1];
  if (!st || takenBy(st)) { picked = 0; hover = 0; $('sithere').hidden = true; return; }
  hover = picked;
  $('me').textContent = `Free seat · ${AREA(st.area)}`;
  $('sithere').hidden = false;
}
$('stage').addEventListener('pointerdown', (e) => {
  touch = e.pointerType !== 'mouse';
  down = { x: e.clientX, y: e.clientY, pan: panX, moved: false };
});
window.addEventListener('pointermove', (e) => {
  if (!down) return;
  const dx = e.clientX - down.x;
  if (Math.abs(dx) > 8 || Math.abs(e.clientY - down.y) > 8) down.moved = true;
  if (panning && down.moved) { panX = down.pan + dx; clampPan(); if (!hintSeen) { hintSeen = true; $('hint').hidden = true; } }
});
window.addEventListener('pointerup', (e) => {
  const d = down; down = null;
  if (!d || d.moved || !$('stage').contains(e.target)) return;
  const id = seatFrom(e); const st = SCENE.seats[id - 1];
  if (id === COUNTER) { picked = 0; hover = 0; return openMenu(); }
  if (!st) { if (picked) { picked = 0; hover = 0; draw(); } return; }
  const p = takenBy(st);
  if (e.pointerType === 'mouse') { if (!p) sit(st.id); else if (p.me) leave(); return; }
  // touch: first tap picks the seat, the second tap (or "Sit here") sits
  if (p) { toast(p.me ? 'That\'s you ☕ Tap "Get up" to leave' : `${p.name} is sitting at ${AREA(st.area)}`); return; }
  if (picked === id) return sit(st.id);
  picked = id; showPick();
});
window.addEventListener('pointercancel', () => { down = null; });
$('sithere').addEventListener('click', () => { const st = SCENE.seats[picked - 1]; if (st) sit(st.id); });

function drawGlow(s) {
  gl.clearRect(0, 0, 480, 270);
  if (!shapes.length) return;
  const pulse = 0.5 + 0.5 * Math.sin(s * 2.4);
  if (hover === COUNTER) {
    const sh = shapes[shapes.length - 1];
    gl.globalAlpha = 0.28; gl.drawImage(sh.fill, 0, 0);
    gl.shadowColor = '#ffc860'; gl.shadowBlur = 6; gl.globalAlpha = 1; gl.drawImage(sh.edge, 0, 0); gl.shadowBlur = 0;
  }
  SCENE.seats.forEach((st, n) => {
    if (takenBy(st)) return;
    const on = hover === n + 1; const sh = shapes[n];
    gl.globalAlpha = on ? 0.55 : 0.10 + 0.12 * pulse; gl.drawImage(sh.fill, 0, 0);
    gl.shadowColor = '#ffc860'; gl.shadowBlur = on ? 6 : 3;
    gl.globalAlpha = on ? 1 : 0.45 + 0.35 * pulse; gl.drawImage(sh.edge, 0, 0);
    gl.shadowBlur = 0;
  });
  gl.globalAlpha = 1;
}

// ---------------------------------------------------------------- living scene: snow, fire, candles, fairy lights
const fx = $('fx').getContext('2d');
const [WX0, WY0, WX1, WY1] = SCENE.window;
const flakes = Array.from({ length: 70 }, () => ({ x: WX0 + Math.random() * (WX1 - WX0), y: WY0 + Math.random() * (WY1 - WY0), v: 0.08 + Math.random() * 0.14, s: Math.random() * 6 }));
const tw = SCENE.twinkles.map(([x, y, c]) => ({ x: Math.round(x), y: Math.round(y), c, ph: Math.random() * 6.3, sp: 0.6 + Math.random() * 1.6 }));
function glow(x, y, r, rgb, a) {
  const g = fx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
  fx.fillStyle = g; fx.fillRect(x - r, y - r, r * 2, r * 2);
}
let last = 0;
function tick(t) {
  requestAnimationFrame(tick);
  if (t - last < 66) return; // ~15 fps is plenty for pixel art
  last = t; const s = t / 1000;
  drawGlow(s);
  fx.clearRect(0, 0, 480, 270);
  // snow outside the window
  fx.fillStyle = 'rgba(235,240,255,0.85)';
  for (const f of flakes) {
    f.y += f.v * 4; f.x += Math.sin(s + f.s) * 0.15;
    if (f.y > WY1 - 2) { f.y = WY0; f.x = WX0 + Math.random() * (WX1 - WX0); }
    if (f.x > WX0 && f.x < WX1) fx.fillRect(Math.round(f.x), Math.round(f.y), 1, 1);
  }
  // fire and candles breathing
  const fl = 0.16 + 0.08 * Math.sin(s * 9) * Math.sin(s * 5.3 + 1) + 0.05 * Math.random();
  for (const [x, y] of SCENE.fire) { glow(x, y + 4, 70, '255,120,40', fl); glow(x, y + 6, 18, '255,200,90', fl * 1.6); }
  for (const [x, y] of SCENE.candles) glow(x, y, 9, '255,190,100', 0.12 + 0.1 * Math.random());
  // fairy lights twinkling, each at its own pace
  for (const l of tw) {
    const a = Math.max(0, Math.sin(s * l.sp + l.ph));
    if (a < 0.4) continue;
    fx.globalAlpha = (a - 0.4) * 1.6;
    fx.fillStyle = l.c; fx.fillRect(l.x, l.y, 1, 1);
    fx.globalAlpha = (a - 0.4) * 0.5; fx.fillRect(l.x - 1, l.y, 3, 1); fx.fillRect(l.x, l.y - 1, 1, 3);
    fx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------- demo mode (opened outside Discord)
const COLORS = ['#c0504d', '#4f81bd', '#9bbb59', '#8064a2', '#f79646', '#4bacc6'];
function dot(name, i) {
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
  g.fillStyle = COLORS[i % COLORS.length]; g.fillRect(0, 0, 32, 32);
  g.fillStyle = '#fff'; g.font = 'bold 18px sans-serif'; g.textAlign = 'center'; g.fillText(name[0], 16, 23);
  return c.toDataURL();
}
const DEMO_ME = { credits: 85, order: null };
const DEMO_PEOPLE = [['Mochi', 'T1l'], ['Yuki', 'T1r'], ['Bean', 'F2'], ['Latte', 'B2'], ['Kiri', 'T3f'], ['Pip', 'T4b'], ['Sora', 'F3']]
  .map(([name, seat], i) => ({ id: String(i), name, seat, av: dot(name, i), me: false, pet: [{ type: 'corgi' }, null, { type: 'gingercat' }, null, { type: 'bunny' }, { type: 'duckling' }, null][i] ?? undefined, drink: ['☕', null, '🍵', '🧁', null, '🫖', null][i] ?? undefined, emote: i === 1 ? '👋' : undefined }));
const DEMO_V12 = {
  brewer: true, staff: true, spots: 3, served: null, outside: [],
  behind: [{ id: '5', name: 'Pip', av: null, brewing: { emoji: '🍵', station: '🥛', step: 3, of: 5 } }],
  orders: [
    { id: 41, item: 'Matcha Latte', emoji: '🍵', for: 'Yuki', status: 'brewing', baristaName: 'Pip', step: 3, steps: [1, 2, 3, 4, 5], mine: false },
    { id: 42, item: 'Gingerbread Latte', emoji: '🍪', for: '🧓 Mrs. Juniper', status: 'waiting', step: 0, steps: [1, 2, 3, 4, 5] },
    { id: 43, item: 'Cinnamon Roll', emoji: '🌀', for: 'Mochi', status: 'waiting', step: 0, steps: [1, 2, 3] },
  ],
};
const DEMO_PRAC = { idx: 0 };
const DEMO_STEPS = [{ id: 'grind', label: 'Grind', emoji: '⚙️' }, { id: 'tamp', label: 'Tamp', emoji: '🔨' }, { id: 'shot', label: 'Pull shot', emoji: '☕' }, { id: 'milk', label: 'Steam milk', emoji: '🥛' }, { id: 'art', label: 'Latte art', emoji: '🎨' }];
const DEMO_TOWN = {
  level: 16, mats: { planks: 14, bricks: 6, stone: 9, fabric: 3, glass: 5 },
  materials: { planks: { emoji: '🪵' }, bricks: { emoji: '🧱' }, stone: { emoji: '🪨' }, fabric: { emoji: '🧵' }, glass: { emoji: '🪟' } },
  hot: {"smoke":[[0.581,0.298]],"lamps":[[0.309,0.442],[0.462,0.569],[-0.591,-0.162],[-0.456,-0.049],[-0.321,0.063],[-0.186,0.176],[-0.051,0.288],[0.084,0.401],[0.489,0.738],[0.624,0.851],[0.759,0.963],[0.894,1.076],[1.029,1.188],[1.164,1.301]],"cafe":{"poly":[[0.388,0.301],[0.5,0.208],[0.635,0.32],[0.635,0.5],[0.523,0.594],[0.388,0.481]]},"slots":{"1":{"poly":[[0.208,0.294],[0.343,0.181],[0.446,0.267],[0.446,0.38],[0.311,0.493],[0.208,0.406]]},"2":{"poly":[[0.509,0.545],[0.644,0.433],[0.748,0.519],[0.748,0.631],[0.613,0.744],[0.509,0.658]]},"3":{"poly":[[0.523,0.256],[0.626,0.17],[0.761,0.283],[0.761,0.395],[0.658,0.481],[0.523,0.369]]},"4":{"poly":[[0.379,0.151],[0.5,0.05],[0.604,0.136],[0.604,0.249],[0.482,0.35],[0.379,0.264]]}}}, season: 'winter', // isotown.hotspots()
  plots: [
    { slot: 1, key: 'garden', name: 'Garden', emoji: '🌱', about: 'a greenhouse that grows ingredients for the pantry', level: 3, building: false, pct: 100, does: ['berries and mint every morning', 'lavender too', 'a double harvest', 'mango and apples', 'lemons and blueberries'] },
    { slot: 2, key: 'bakery', name: 'Bakery', emoji: '🥐', about: 'a real oven next to the café', level: 2, building: false, pct: 100, does: ['batches of 8', '20% fewer ingredients', 'fresh a day longer', 'a free morning bake', 'the big oven'] },
    { slot: 3, key: 'terrace', name: 'Terrace', emoji: '☂️', about: 'tables outside with umbrellas', level: 2, building: false, pct: 100, does: ['2 regulars at once', 'more visits, better tips', 'Pip moves in', 'group visits', 'any hour'] },
    { slot: 4, key: 'roastery', name: 'Roastery', emoji: '🫘', about: 'the café roasts its own beans', level: 0, building: true, pct: 45, left: { bricks: 11, stone: 6 }, helps: [2, 3], does: ['beans 25% cheaper', 'a house blend', 'two new drinks', 'sell beans', '20 beans every morning'] },
  ],
};
const DEMO_WORLD = {
  board: [{ id: 101, name: 'Flat White', emoji: '🤍', cafe: 'Moonlight Café', since: Date.now() - 40e3 }, { id: 102, name: 'Iced Matcha Latte', emoji: '🍵', cafe: 'The Sleepy Fox', since: Date.now() - 12e3 }],
  brewing: [], licence: '☕ Barista #0042', why: null, home: true, me: 'demo', artToday: false,
  road: { level: 7, season: 'Season 1 · First Brew', line: '🫖 412/600 drinks served · 🧺 88/120 errands', pct: 71, boss: false },
  season: { name: 'Season 1 · First Brew', tier: 6, of: 30, into: 40, per: 100, unclaimed: 2 },
};
const DEMO_HANG = { study: [{ user: 'a', name: 'Mochi', ends: Date.now() + 14 * 60e3, minutes: 25 }], party: { until: Date.now() + 40 * 60e3 }, me: 'demo',
  game: { drawer: 'a', drawerName: 'Mochi', me: false, word: '_ _ _ _', len: 4, strokes: [[30, 50, 40, 38, 50, 50, 60, 38, 70, 50, 50, 72, 30, 50]], ends: Date.now() + 50e3, over: false, guesses: [{ name: 'Kai', text: 'heart?' }], n: 1 } };
function demo(path, body) {
  if (path.startsWith('hangout/')) {
    if (path === 'hangout/study') DEMO_HANG.study.push({ user: 'demo', me: true, name: 'You', ends: Date.now() + body.minutes * 60e3, minutes: body.minutes });
    if (path === 'hangout/guess') { DEMO_HANG.game.guesses.push({ name: 'You', text: body.text === 'bear' ? '✅ got it!' : body.text }); if (body.text === 'bear') return { ok: true, right: true, reward: 6, state: DEMO_HANG }; }
    if (path === 'hangout/buffet') return { ok: true, text: '🧁 You took a cupcake from the buffet! +3 credits', state: DEMO_HANG };
    return { ok: true, state: DEMO_HANG, ...DEMO_HANG };
  }
  if (path === 'world/state') return DEMO_WORLD;
  if (path === 'world/claim') return { ok: true, steps: DEMO_STEPS, patterns: { heart: '🤍', leaf: '🌿', swan: '🦢', tulip: '🌷', bear: '🐻' }, limit: 90e3, order: body.id, world: DEMO_WORLD };
  if (path === 'world/practice') { DEMO_PRAC.idx = 0; return { item: 'latte', name: 'Caffè Latte', emoji: '☕', steps: [...DEMO_STEPS].reverse(), need: DEMO_STEPS.length, limit: 45e3, perfect: 20, counts: true, done: 1, of: 3 }; }
  if (path === 'world/pstep') {
    if (DEMO_STEPS[DEMO_PRAC.idx].id !== body.step) return { wrong: true, next: DEMO_STEPS[DEMO_PRAC.idx].label };
    DEMO_PRAC.idx += 1; return DEMO_PRAC.idx < DEMO_STEPS.length ? { ok: true } : { done: true, text: '⭐ perfect in 6.2s · Academy practice 2 of 3.' };
  }
  if (path === 'world/art') return { ok: true, reward: body.score >= 0.6 ? 10 : 0, text: body.score >= 0.6 ? 'Lovely latte art! 🎨' : 'Almost! Try again 🤍' };
  if (path === 'state' || path === 'sit' || path === 'leave' || path === 'emote') DEMO_V12.outside = DEMO_V12.outside ?? [];
  if (path === 'counter/join') { DEMO_V12.behind.push({ id: 'me', name: 'You', av: dot('Y', 5), me: true }); return { ok: true, v12: DEMO_V12 }; }
  if (path === 'counter/leave') { DEMO_V12.behind = DEMO_V12.behind.filter((b) => !b.me); return { ok: true, v12: DEMO_V12 }; }
  if (path === 'counter/claim') {
    const o = DEMO_V12.orders.find((x) => x.id === body.id); o.status = 'brewing'; o.mine = true; o.baristaName = 'You';
    const me = DEMO_V12.behind.find((b) => b.me); if (me) me.brewing = { emoji: o.emoji, station: '⚙️', step: 0, of: 5 };
    return { ok: true, steps: DEMO_STEPS, patterns: { heart: '🤍', leaf: '🌿', swan: '🦢', tulip: '🌷', bear: '🐻', star: '🌟', rosetta: '🌹' }, limit: 90000, order: o.id, v12: DEMO_V12 };
  }
  if (path === 'counter/step') {
    const o = DEMO_V12.orders.find((x) => x.id === body.id); const me = DEMO_V12.behind.find((b) => b.me);
    if (DEMO_STEPS[o.step].id !== body.step) return { ok: true, v12: DEMO_V12, result: { ok: false, wrong: true, next: DEMO_STEPS[o.step].label } };
    o.step += 1; if (me?.brewing) { me.brewing.step = o.step; me.brewing.station = DEMO_STEPS[o.step]?.emoji ?? '✨'; }
    if (o.step >= DEMO_STEPS.length) { DEMO_V12.orders = DEMO_V12.orders.filter((x) => x !== o); if (me) me.brewing = null; return { ok: true, v12: DEMO_V12, result: { ok: true, done: true, label: '⭐ Perfect', secs: 7.2, wage: 13, extra: '' } }; }
    return { ok: true, v12: DEMO_V12, result: { ok: true, idx: o.step } };
  }
  if (path === 'town/state') return DEMO_TOWN;
  if (path === 'town/enter') { DEMO_V12.outside = [{ id: 'me', name: 'You', av: dot('Y', 5), me: true, x: 0.4, y: 0.6 }, { id: '1', name: 'Yuki', av: dot('Yuki', 1), x: 0.18, y: 0.6 }, { id: '2', name: 'Bean', av: dot('Bean', 2), x: 0.66, y: 0.7 }]; return { ok: true, v12: DEMO_V12 }; }
  if (path === 'town/move') { const me = DEMO_V12.outside.find((p) => p.me); if (me) { me.x = body.x; me.y = body.y; } return { ok: true, v12: DEMO_V12 }; }
  if (path === 'town/leave') { DEMO_V12.outside = []; return { ok: true, v12: DEMO_V12 }; }
  if (path.startsWith('town/')) return { ok: true, text: 'Done! (demo)', town: DEMO_TOWN };
  const out = (extra = {}) => ({
    v12: DEMO_V12,
    cafe: { name: "Airi's café", tagline: 'Merry Christmas ☕ (demo)' }, people: DEMO_PEOPLE,
    board: { level: 4, served: 312, week: 23, goal: 40, waiting: 2, festival: { name: 'Christmas', emoji: '🎄', served: 37, goal: 100 } },
    you: { credits: DEMO_ME.credits, order: DEMO_ME.order }, ...extra,
  });
  if (path === 'menu') {
    return { items: [
      { id: 'f_gingerbread', name: 'Gingerbread Latte', emoji: '🍪', price: 20, type: 'drink', tag: 'christmas' },
      { id: 'f_cocoa', name: 'Marshmallow Cocoa', emoji: '☃️', price: 15, type: 'drink', tag: 'christmas' },
      { id: 'MatchaLatte', name: 'Matcha Latte', emoji: '🍵', price: 15, type: 'drink', tag: null },
      { id: 'ChaiTeaLatte', name: 'Chai Tea Latte', emoji: '🫖', price: 16, type: 'drink', tag: 'special' },
      { id: 'Scones', name: 'Scones', emoji: '🥯', price: 5, type: 'sweet', tag: null },
    ] };
  }
  if (path === 'order') {
    if (DEMO_ME.order) throw new Error('You already have an order on the board. Let the barista finish that one first!');
    DEMO_ME.credits -= 20; DEMO_ME.order = { name: 'Gingerbread Latte', status: 'waiting' };
    return out({ ok: true, text: '🔔 Order #42 placed: 🍪 Gingerbread Latte (20 credits).\n🛂 New passport stamp: Airi\'s café (3 cafés) · +30 credits!' });
  }
  if (path === 'sit') {
    if (DEMO_PEOPLE.some((p) => p.seat === body.seat && !p.me)) throw new Error('Someone is already sitting there.');
    const me = DEMO_PEOPLE.find((p) => p.me) ?? DEMO_PEOPLE[DEMO_PEOPLE.push({ id: 'me', name: 'You', av: dot('Y', 5), me: true, pet: { type: 'blackcat' } }) - 1];
    me.seat = body.seat;
    return out({ area: SCENE.seats.find((s) => s.id === body.seat).area });
  }
  if (path === 'leave') { const i = DEMO_PEOPLE.findIndex((p) => p.me); if (i >= 0) DEMO_PEOPLE.splice(i, 1); }
  if (path === 'emote') { const me = DEMO_PEOPLE.find((p) => p.me); if (me) { me.emote = body.e; setTimeout(() => { delete me.emote; }, 6000); } }
  return out();
}

$('leave').addEventListener('click', leave);
for (const b of document.querySelectorAll('#emotes button')) {
  b.addEventListener('click', async () => {
    myEmote = { e: b.dataset.e, at: Date.now() }; draw();
    setTimeout(draw, 6100); // let the bubble go away
    try { data = { ...data, ...(await api('emote', { e: b.dataset.e })) }; draw(); } catch (e) { toast(e.message); }
  });
}
window.addEventListener('resize', () => fit(mySeat()?.x));
screen.orientation?.addEventListener?.('change', () => setTimeout(() => fit(mySeat()?.x), 200));

V12.init({ api, toast, avatar, refresh: () => refresh(), redraw: () => draw(), get guild() { return guild; }, demo: DEMO });
V13.init({ api, toast, panel, closePanel, get guild() { return guild; }, demo: DEMO }); // v1.3: the Airi world
Hang.init({ api, toast, panel, closePanel, get guild() { return guild; }, demo: DEMO }); // v1.3: study, radio, party

(async () => {
  fit(SW / 2);
  requestAnimationFrame(tick);
  if (DEMO) {
    if (new URLSearchParams(location.search).has('sit')) demo('sit', { seat: new URLSearchParams(location.search).get('sit') });
    await refresh();
    if (mySeat()) fit(mySeat().x);
    return;
  }
  try {
    const { clientId } = await api('config');
    sdk = new DiscordSDK(clientId);
    await sdk.ready();
    guild = sdk.guildId;
    if (!guild) { $('me').textContent = 'Open the café from a server (not a DM) to sit down.'; return; }
    const { code } = await sdk.commands.authorize({ client_id: clientId, response_type: 'code', state: '', prompt: 'none', scope: ['identify', 'guilds'] });
    ({ access_token: token } = await api('token', { code }));
    await sdk.commands.authenticate({ access_token: token });
    // phones: let people turn the screen either way
    sdk.commands.setOrientationLockState?.({
      lock_state: UNLOCKED, picture_in_picture_lock_state: UNLOCKED, grid_lock_state: UNLOCKED,
    }).catch(() => {});
    await refresh();
    if (mySeat()) fit(mySeat().x);
    setInterval(refresh, 4000);
  } catch (e) {
    console.error(e);
    $('me').textContent = `Couldn't open the café: ${e.message}`;
  }
})();
