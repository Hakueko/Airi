// v1.3 in the café Activity: the Airi world. A "World" button opens a panel with four tabs:
// the global order board (licensed baristas claim and brew orders from cafés everywhere), your home café,
// a latte art drawing game (pour the pattern the guest asked for), and the World Road with your season pass.
import { S as SPRITES } from './sprites13.js';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let ctx = null; // { api, toast, panel, closePanel, guild, demo }
let w = null; // the last world state
let tab = 'board';
let brew = null; // { id, steps, patterns, idx, started, limit }

export function init(c) {
  ctx = c;
  const b = document.createElement('button');
  b.id = 'worldbtn'; b.textContent = 'World 🌍';
  $('bar').insertBefore(b, $('sithere'));
  b.addEventListener('click', () => open('board'));
  setInterval(() => { if (prac && tab === 'practice' && !$('panel').hidden) render(); if (brew && tab === 'board' && !$('panel').hidden) { if (Date.now() > brew.started + brew.limit) { brew = null; ctx.toast('Too slow! Airi finished it.'); } render(); } }, 1000);
}

async function load() {
  try { w = await ctx.api('world/state'); } catch (e) { ctx.toast(e.message); }
}
async function open(t = tab) {
  tab = t;
  ctx.panel('🌍 The Airi world', '<div class="group">Opening the world…</div>');
  await load();
  render();
}

function tabs() {
  return `<div class="wtabs">${[['board', '🧾 Board'], ['practice', '🎓 Practice'], ['home', '🏡 Home'], ['art', '🎨 Latte art'], ['road', '🗺️ Road'], ['map', '🗾 Map']]
    .map(([k, l]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</div>`;
}

function render() {
  const body = $('panelbody');
  if (!w) { body.innerHTML = '<div class="group">The world is asleep. Try again in a moment.</div>'; return; }
  let html = tabs();
  if (tab === 'board') html += boardHtml();
  if (tab === 'home') html += homeHtml();
  if (tab === 'art') html += artHtml();
  if (tab === 'road') html += roadHtml();
  if (tab === 'practice') html += practiceHtml();
  if (tab === 'map') html += mapHtml();
  body.innerHTML = html;
  body.querySelectorAll('[data-tab]').forEach((x) => x.addEventListener('click', () => { tab = x.dataset.tab; render(); }));
  body.querySelectorAll('[data-claim]').forEach((x) => x.addEventListener('click', () => claim(Number(x.dataset.claim))));
  body.querySelectorAll('[data-step]').forEach((x) => x.addEventListener('click', () => step(x.dataset.step, x.dataset.art)));
  $('openhome')?.addEventListener('click', openHome);
  $('pstart')?.addEventListener('click', practiceStart);
  body.querySelectorAll('[data-pstep]').forEach((x) => x.addEventListener('click', () => practiceStep(x.dataset.pstep)));
  if (tab === 'art') setupArt();
}

// ---------- the global order board ----------
function boardHtml() {
  if (brew) return brewHtml();
  const lic = w.licence ? `<div class="group">🪪 ${esc(w.licence)} · orders from cafés everywhere</div>` : `<div class="group">🎓 ${esc(w.why)}</div>`;
  const rows = w.board.length ? w.board.map((o) => `<button class="item" data-claim="${o.id}" ${w.licence ? '' : 'disabled'}>
      <span>${o.emoji} ${esc(o.name)}<br><small>for a guest at ${esc(o.cafe)}</small></span><span class="p">${w.licence ? 'Claim & brew 🫖' : '#' + o.id}</span></button>`).join('')
    : '<div class="group">No orders waiting anywhere. Every café is happy ☕</div>';
  return lic + rows;
}
function brewHtml() {
  const s = brew.steps[brew.idx];
  const left = Math.max(0, Math.ceil((brew.started + brew.limit - Date.now()) / 1000));
  const stations = brew.order.map((x) => `<button class="station" data-step="${x.id}" ${brew.steps.indexOf(x) < brew.idx ? 'disabled' : ''}>${x.emoji}<br>${esc(x.label)}</button>`).join('');
  const arts = s?.id === 'art' ? `<div class="group">Pick the pattern:</div><div class="stations">${Object.entries(brew.patterns).map(([k, e]) => `<button class="station" data-step="art" data-art="${k}">${e}<br>${k}</button>`).join('')}</div>` : '';
  return `<div class="group">🫖 Brewing order #${brew.id} · next: <b>${s ? `${s.emoji} ${esc(s.label)}` : 'done'}</b> · ${left}s left</div>
    <div class="stations">${stations}</div>${arts}`;
}
async function claim(id) {
  try {
    const r = await ctx.api('world/claim', { id });
    w = r.world;
    const order = [...r.steps].sort(() => Math.random() - 0.5);
    brew = { id, steps: r.steps, order, patterns: r.patterns, idx: 0, started: Date.now(), limit: r.limit };
    render();
  } catch (e) { ctx.toast(e.message); await load(); render(); }
}
async function step(id, art) {
  if (!brew) return;
  try {
    const r = await ctx.api('world/step', { id: brew.id, step: id, art: art ?? null });
    w = r.world;
    const res = r.result;
    if (res.wrong) ctx.toast(`Not that one! Next is ${res.next ?? brew.steps[brew.idx].label}`);
    else if (typeof res.idx === 'number') brew.idx = res.idx;
    if (res.done) { ctx.toast(`${res.label ?? 'Served!'}${res.wage ? ` · +${res.wage} credits` : ''}`); brew = null; }
    render();
  } catch (e) { ctx.toast(e.message); brew = null; await load(); render(); }
}

// ---------- your home café ----------
function homeHtml() {
  if (!w.home) return '<div class="group">🏡 You don\'t have a home café yet.</div><button class="item" id="openhome"><span>Open my home café</span><span class="p">free</span></button>';
  return `<div class="group">🏡 Your home café · decorate it with <b>/home decorate</b> in Discord</div>
    <img class="homepic" src="/api/home.png?u=${w.me}&t=${Date.now()}" alt="Your home café">`;
}
async function openHome() {
  try { const r = await ctx.api('world/home', {}); w = r.world; render(); } catch (e) { ctx.toast(e.message); }
}

// ---------- the latte art game: pour the guest's pattern onto the cup ----------
const ART = ['heart', 'leaf', 'tulip', 'swan', 'star', 'bear', 'cat', 'moon'];
let art = null; // { want, cells (drawn), down }
function artHtml() {
  const want = art?.want ?? ART[Math.floor(Math.random() * ART.length)];
  art = { want, cells: new Set(), down: false, done: false };
  return `<div class="group">🎨 The guest asks for a <b>${want}</b>. Drag to pour the milk! ${w.artToday ? '(today\'s thank-you is collected, just for fun now)' : 'A good pour earns a little thank-you once a day.'}</div>
    <div class="artrow"><canvas id="artcup" width="220" height="220"></canvas><canvas id="arthint" width="88" height="88" title="the pattern"></canvas></div>
    <div class="artbtns"><button id="artclear">Start over</button><button id="artserve">Serve it ☕</button><button id="artnew">Another guest</button></div>`;
}
const CELL = 14; const N = 11; const OX = 33; const OY = 33; // the 11×11 pattern grid on the cup
function mask(name) {
  const rows = SPRITES[name] ?? SPRITES.heart; const m = new Set();
  rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch === '#') m.add(`${i},${j}`); }));
  return m;
}
function drawCup() {
  const c = $('artcup'); if (!c) return; const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#efe7dc'; g.beginPath(); g.arc(110, 110, 108, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#6e4630'; g.beginPath(); g.arc(110, 110, 92, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#b07a4a'; g.beginPath(); g.arc(110, 110, 86, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#faf0de';
  for (const k of art.cells) { const [i, j] = k.split(',').map(Number); g.fillRect(OX + i * CELL, OY + j * CELL, CELL, CELL); }
  const h = $('arthint').getContext('2d'); h.clearRect(0, 0, 88, 88);
  h.fillStyle = '#3b2a20'; h.fillRect(0, 0, 88, 88); h.fillStyle = '#faf0de';
  for (const k of mask(art.want)) { const [i, j] = k.split(',').map(Number); h.fillRect(i * 8, j * 8, 8, 8); }
}
function pour(e) {
  if (!art.down || art.done) return;
  const r = $('artcup').getBoundingClientRect();
  const x = (e.clientX - r.left) * (220 / r.width); const y = (e.clientY - r.top) * (220 / r.height);
  const i = Math.floor((x - OX) / CELL); const j = Math.floor((y - OY) / CELL);
  if (i >= 0 && i < N && j >= 0 && j < N) { art.cells.add(`${i},${j}`); drawCup(); }
}
function setupArt() {
  const c = $('artcup');
  c.addEventListener('pointerdown', (e) => { art.down = true; c.setPointerCapture(e.pointerId); pour(e); });
  c.addEventListener('pointermove', pour);
  c.addEventListener('pointerup', () => { art.down = false; });
  $('artclear').addEventListener('click', () => { art.cells.clear(); art.done = false; drawCup(); });
  $('artnew').addEventListener('click', () => { art = null; render(); });
  $('artserve').addEventListener('click', serveArt);
  drawCup();
}
async function serveArt() {
  if (art.done) return;
  art.done = true;
  const m = mask(art.want);
  let both = 0; for (const k of art.cells) if (m.has(k)) both += 1;
  const score = both / (m.size + art.cells.size - both || 1); // how well the pour matches the pattern
  try {
    const r = await ctx.api('world/art', { pattern: art.want, score });
    ctx.toast(`${r.text} (${Math.round(score * 100)}%)${r.reward ? ` · +${r.reward} credits` : ''}`);
    if (r.reward) w.artToday = true;
  } catch (e) { ctx.toast(e.message); }
}

// ---------- the World Road and your season ----------
function roadHtml() {
  const r = w.road; const s = w.season;
  const bar = (f) => `<div class="wbar"><div style="width:${Math.round(Math.max(0, Math.min(1, f)) * 100)}%"></div></div>`;
  return `<div class="group">🗺️ World Road · ${esc(r.season)} · level ${r.level}${r.boss ? ' · 🐉 boss!' : ''}</div>${bar(r.pct / 100)}
    <div class="stat"><span>${esc(r.line)}</span></div>
    <div class="group">🎐 Your season pass · tier ${s.tier} of ${s.of}</div>${bar(s.into / s.per)}
    <div class="stat"><span>${s.into}/${s.per} to the next tier</span><span>${s.unclaimed ? `🎁 ${s.unclaimed} to claim in <b>/world season</b>` : ''}</span></div>
    <div class="group">Everything you do in any café moves the road and your pass ☕</div>`;
}

// ---------- v1.3 #82: Academy practice (the same brew as /academy; counts as a practice brew while you're on that step) ----------
let prac = null; // { name, emoji, steps, need, done: [], started, limit, perfect, counts, n, of, note }
function practiceHtml() {
  if (!prac) {
    return `<div class="group">🎓 Practice brewing, just like the Academy: press the steps in the right order, fast and without mistakes.</div>
      <div class="stat"><span>⭐ perfect: no mistakes, under 20 s · if you're on the Academy's practice step, each brew here counts</span></div>
      <button class="item" id="pstart"><span>🫖 Start a practice brew</span><span class="p">Go</span></button>`;
  }
  const left = Math.max(0, Math.ceil((prac.started + prac.limit - Date.now()) / 1000));
  return `<div class="group">${prac.emoji} ${esc(prac.name)} · ${prac.done.length}/${prac.need} steps · ⏱️ ${left}s${prac.counts ? ` · Academy practice ${prac.n + 1} of ${prac.of}` : ''}</div>
    ${prac.note ? `<div class="stat"><span>${esc(prac.note)}</span></div>` : ''}
    <div class="stations">${prac.steps.map((x) => `<button class="item" data-pstep="${x.id}" ${prac.done.includes(x.id) ? 'disabled' : ''}><span>${x.emoji} ${esc(x.label)}</span></button>`).join('')}</div>`;
}
async function practiceStart() {
  try {
    const r = await ctx.api('world/practice', {});
    prac = { ...r, done: [], started: Date.now(), n: r.done, note: '' };
  } catch (e) { ctx.toast(e.message); }
  render();
}
async function practiceStep(id) {
  if (!prac) return;
  try {
    const r = await ctx.api('world/pstep', { step: id });
    if (r.wrong) prac.note = `❌ not that one! next is ${r.next}`;
    else if (r.over) { ctx.toast(r.text); prac = null; }
    else if (r.done) { ctx.toast(r.text); prac = null; }
    else { prac.done.push(id); prac.note = ''; }
  } catch (e) { ctx.toast(e.message); prac = null; }
  render();
}
// ---------- v1.3 #81: the world map ----------
function mapHtml() {
  return `<div class="group">🗾 The Airi world · ✨ the Grand Café, 🗼 the HQs and every open café</div>
    <img class="homepic" src="/api/world/map.png" alt="The Airi world map">
    <div class="stat"><span>Your passport stamps are on the map in <b>/world map</b></span></div>`;
}

export const isOpen = () => !$('panel').hidden && tab;
