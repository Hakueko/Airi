// v1.2 in the café Activity: baristas behind the counter (a live order board and the brewing stations, the same
// claim and steps as "Claim & brew" in Discord), and the door outside into the town (walk around, bring materials,
// help build, vote). Only shown where the server says v1.2 is on (state.v12).
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// where the baristas stand behind the counter, in the café picture
const SPOTS = [{ x: 354, y: 121, r: 7.5 }, { x: 380, y: 124, r: 8.5 }, { x: 410, y: 127, r: 9.5 }];

let ctx = null; // { api, toast, panel, closePanel, avatar, refresh, guild, demo }
let v = null; // the last state.v12
let brew = null; // { id, steps, order (shuffled stations), patterns, started, limit, picking }
let servedSeen = null;
let inTown = false;

export function init(c) {
  ctx = c;
  $('counterbtn').addEventListener('click', () => (behind() ? leaveCounter() : joinCounter()));
  $('outbtn').addEventListener('click', enterTown);
  $('inbtn').addEventListener('click', leaveTown);
  $('townstage').addEventListener('pointerup', walk);
  $('townstage').addEventListener('mousemove', hoverTown);
  $('townstage').addEventListener('mouseleave', () => { $('tip').hidden = true; });
  $('townpanelx').addEventListener('click', () => { $('townpanel').hidden = true; });
  $('townpanel').addEventListener('pointerup', (e) => e.stopPropagation());
  window.addEventListener('resize', fitTown);
  setInterval(tickTimer, 500);
}
const behind = () => v?.behind?.some((b) => b.me);

// Called with every state from the server
export function update(state) {
  v = state.v12 ?? null;
  $('counterbtn').hidden = !v?.brewer || inTown;
  $('outbtn').hidden = !v || inTown;
  $('counterbtn').textContent = behind() ? 'Leave the counter' : 'Behind the counter 🫖';
  if (v?.served) {
    if (servedSeen === null) servedSeen = v.served.key;
    else if (servedSeen !== v.served.key) { servedSeen = v.served.key; ctx.toast(`${v.served.emoji} Your ${v.served.name} is ready! Brewed by ${v.served.by}`); }
  } else if (servedSeen === null) servedSeen = '';
  if (brew && !v?.orders?.some((o) => o.id === brew.id && o.mine)) { brew = null; } // served or taken over by Airi
  drawCounter();
  if (inTown) drawWalkers();
}

// Baristas standing behind the counter, with what they're doing right now (everyone sees it)
export function decorate(layer) {
  if (!v?.behind?.length) return;
  v.behind.slice(0, SPOTS.length).forEach((b, i) => {
    const s = SPOTS[i];
    const el = document.createElement('div');
    el.className = `seat taken barista${b.me ? ' me' : ''}`;
    Object.assign(el.style, { left: `${s.x - s.r}px`, top: `${s.y - s.r}px`, width: `${s.r * 2}px`, height: `${s.r * 2}px` });
    el.append(ctx.avatar(b));
    const apron = document.createElement('div'); apron.className = 'apron'; apron.textContent = '🫖'; el.append(apron);
    if (b.brewing) {
      const bub = document.createElement('div'); bub.className = 'bubble station'; bub.textContent = `${b.brewing.station}`;
      el.append(bub);
      const cup = document.createElement('div'); cup.className = 'stepdots'; cup.textContent = `${b.brewing.emoji} ${b.brewing.step}/${b.brewing.of}`; el.append(cup);
    }
    el.title = `${b.name} · behind the counter${b.brewing ? ' · brewing' : ''}`;
    layer.append(el);
  });
}

// ----- behind the counter -----
async function joinCounter() {
  try { const r = await ctx.api('counter/join', {}); v = r.v12; ctx.toast('You tied your apron and went behind the counter 🫖'); await ctx.refresh(); } catch (e) { ctx.toast(e.message); }
}
async function leaveCounter() {
  try { const r = await ctx.api('counter/leave', {}); v = r.v12; brew = null; ctx.toast('You hung up your apron ☕'); await ctx.refresh(); } catch (e) { ctx.toast(e.message); }
}
const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
async function claim(id) {
  try {
    const r = await ctx.api('counter/claim', { id });
    brew = { id, steps: r.steps, order: shuffle(r.steps), patterns: r.patterns, started: Date.now(), limit: r.limit, idx: 0, picking: false, note: '' };
    v = r.v12; drawCounter(); ctx.redraw();
  } catch (e) { ctx.toast(e.message); ctx.refresh(); }
}
async function step(id, art = null) {
  if (!brew) return;
  if (id === 'art' && !art && brew.steps[brew.idx]?.id === 'art') { brew.picking = true; drawCounter(); return; }
  brew.picking = false;
  const el = document.querySelector(`.stationbtn[data-step="${id}"]`);
  el?.classList.add('working');
  try {
    const r = await ctx.api('counter/step', { id: brew.id, step: id, art });
    v = r.v12;
    const res = r.result;
    if (res.wrong) { brew.note = `❌ not that one! next is ${res.next}`; }
    else if (res.done) {
      const msg = res.selfBrew ? `${res.label}! Your own order, enjoy it` : `${res.label}! ${res.secs}s · +${res.wage} credits${res.extra ? ` · ${res.extra}` : ''}`;
      ctx.toast(msg.replace(/\*\*/g, ''));
      brew = null;
    } else { brew.idx = res.idx; brew.note = ''; }
    drawCounter(); ctx.redraw();
  } catch (e) { ctx.toast(e.message); brew = null; ctx.refresh(); }
}
function tickTimer() {
  if (!brew) return;
  const left = Math.max(0, Math.ceil((brew.started + brew.limit - Date.now()) / 1000));
  const t = $('brewtimer'); if (t) t.textContent = `${left}s`;
}
function drawCounter() {
  const box = $('counterbox');
  if (!behind() || inTown) { box.hidden = true; return; }
  box.hidden = false;
  if (brew) {
    const next = brew.steps[brew.idx];
    const done = brew.steps.slice(0, brew.idx).map((s) => s.label).join(' → ');
    const o = v.orders.find((x) => x.id === brew.id);
    let html = `<div class="ctitle">${esc(o?.emoji ?? '☕')} Brewing ${esc(o?.item ?? '')} <span id="brewtimer"></span></div>`
      + `<div class="cnote">${done ? `${esc(done)} → ` : ''}<b>${esc(next?.emoji ?? '')} ${esc(next?.label ?? '')}</b>${brew.note ? ` · ${esc(brew.note)}` : ''}</div>`;
    if (brew.picking) {
      html += '<div class="cnote">Pick a latte art pattern:</div><div class="stations">'
        + Object.entries(brew.patterns).map(([k, e]) => `<button class="patbtn" data-art="${esc(k)}">${e}<small>${esc(k)}</small></button>`).join('') + '</div>';
    } else {
      html += '<div class="stations">' + brew.order.map((s) => `<button class="stationbtn${brew.steps.indexOf(s) < brew.idx ? ' used' : ''}" data-step="${esc(s.id)}" ${brew.steps.indexOf(s) < brew.idx ? 'disabled' : ''}>${s.emoji}<small>${esc(s.label)}</small></button>`).join('') + '</div>';
    }
    html += '<div class="cnote dim">same as Claim &amp; brew: quick and clean is a ⭐ perfect brew</div>';
    box.innerHTML = html;
    for (const b of box.querySelectorAll('.stationbtn')) b.addEventListener('click', () => step(b.dataset.step));
    for (const b of box.querySelectorAll('.patbtn')) b.addEventListener('click', () => step('art', b.dataset.art));
    tickTimer();
    return;
  }
  const waiting = v.orders.filter((o) => o.status === 'waiting');
  const brewing = v.orders.filter((o) => o.status === 'brewing');
  box.innerHTML = '<div class="ctitle">🧾 Order board</div>'
    + (waiting.length ? waiting.map((o) => `<div class="orow"><span>${esc(o.emoji)} ${esc(o.item)} <small>for ${esc(o.for)}</small></span><button class="claimbtn" data-id="${o.id}">Claim</button></div>`).join('') : '<div class="cnote dim">No orders waiting. They show up here the moment someone orders ☕</div>')
    + brewing.map((o) => `<div class="orow dim"><span>${esc(o.emoji)} ${esc(o.item)} <small>${esc(o.baristaName ?? '')} is brewing · ${o.step}/${o.steps.length}</small></span></div>`).join('');
  for (const b of box.querySelectorAll('.claimbtn')) b.addEventListener('click', () => claim(Number(b.dataset.id)));
}

// ----- outside: the town -----
let town = null;
async function enterTown() {
  try {
    await ctx.api('town/enter', {});
    inTown = true; brew = null; startFx();
    $('town').hidden = false; $('counterbox').hidden = true;
    $('townimg').src = ctx.demo ? 'assets/town-demo.png' : `/.proxy/api/town.png?guild=${ctx.guild}&clean=1&t=${Date.now()}`;
    $('townimg').onload = fitTown;
    await loadTown();
    ctx.toast('You stepped outside into the town 🚪');
    ctx.refresh();
  } catch (e) { ctx.toast(e.message); }
}
async function leaveTown() {
  $('tip').hidden = true;
  inTown = false; $('town').hidden = true; $('townpanel').hidden = true;
  try { await ctx.api('town/leave', {}); } catch { /* fine */ }
  ctx.refresh();
}
async function loadTown() {
  town = await ctx.api('town/state');
  drawTown();
}
function fitTown() {
  const img = $('townimg'); const st = $('townstage');
  const vw = window.innerWidth; const vh = window.innerHeight;
  const ratio = 2000 / 1200;
  let w = vw; let h = vw / ratio;
  if (h > vh) { h = vh; w = vh * ratio; }
  Object.assign(st.style, { width: `${w}px`, height: `${h}px`, left: `${(vw - w) / 2}px`, top: `${(vh - h) / 2}px` });
  img.style.width = '100%'; img.style.height = '100%';
}
// what's under a point of the picture (plots first, then the café), by the outline of each block
const inside = (poly, x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i]; const [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
function spotAt(x, y) {
  if (!town) return null;
  for (const p of town.plots) { const h = town.hot.slots[p.slot]; if (h?.poly && inside(h.poly, x, y)) return { plot: p }; }
  if (town.hot.cafe?.poly && inside(town.hot.cafe.poly, x, y)) return { cafe: true };
  return null;
}
function drawTown() {
  if (!town) return;
  fitTown();
  const m = town.mats ?? {};
  $('townmats').textContent = `Your materials: ${Object.entries(town.materials).map(([k, x]) => `${x.emoji} ${m[k] ?? 0}`).join('  ')} · road level ${Math.min(town.level, 300)}`;
  drawWalkers();
}
function drawWalkers() {
  const wl = $('townwalk'); wl.textContent = '';
  for (const p of v?.outside ?? []) {
    const el = document.createElement('div'); el.className = `walker${p.me ? ' me' : ''}`;
    Object.assign(el.style, { left: `${p.x * 100}%`, top: `${p.y * 100}%` });
    el.append(ctx.avatar(p));
    const n = document.createElement('div'); n.className = 'wname'; n.textContent = p.me ? 'you' : p.name; el.append(n);
    wl.append(el);
  }
}
async function walk(e) {
  if (!inTown) return;
  const r = $('townstage').getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width; const y = (e.clientY - r.top) / r.height;
  const hit = spotAt(x, y);
  if (hit?.cafe) return leaveTown();
  if (hit?.plot) return openPlot(hit.plot);
  const me = v?.outside?.find((p) => p.me);
  if (me) { me.x = x; me.y = y; drawWalkers(); }
  try { const res = await ctx.api('town/move', { x, y }); v = res.v12; drawWalkers(); } catch (err) { ctx.toast(err.message); }
}
function hoverTown(e) {
  const r = $('townstage').getBoundingClientRect();
  const hit = spotAt((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  $('townstage').style.cursor = hit ? 'pointer' : 'crosshair';
  const t = $('tip');
  if (!hit) { t.hidden = true; return; }
  const p = hit.plot;
  t.textContent = hit.cafe ? 'Back inside the café ☕' : p.locked ? `Empty plot · opens at road level ${p.opens}` : p.vote ? 'Vote for what to build 🗳️' : `${p.emoji} ${p.name} · ${p.building ? `${p.pct}% built` : `level ${p.level}`}`;
  t.hidden = false; t.style.left = `${e.clientX + 14}px`; t.style.top = `${e.clientY + 16}px`;
}
async function act(path, body) {
  try { const r = await ctx.api(`town/${path}`, body); ctx.toast(r.text); town = r.town; drawTown(); $('townpanel').hidden = true; $('townimg').src = ctx.demo ? $('townimg').src : `/.proxy/api/town.png?guild=${ctx.guild}&clean=1&t=${Date.now()}`; } catch (e) { ctx.toast(e.message); }
}
function openPlot(p) {
  const tp = $('townpanel'); const body = $('townpanelbody');
  const mats = (left) => Object.entries(left ?? {}).filter(([, n]) => n > 0).map(([k, n]) => `${town.materials[k]?.emoji ?? ''} ${n}`).join('  ') || 'nothing';
  if (p.locked) { body.innerHTML = `<div class="ctitle">🔒 An empty plot</div><div class="cnote">It opens when your café reaches road level ${p.opens} (see /road in Discord).</div>`; }
  else if (p.vote) {
    body.innerHTML = `<div class="ctitle">🗳️ What should we build here?</div>`
      + p.options.map((o) => `<div class="orow"><span>${o.emoji} <b>${esc(o.name)}</b> <small>${esc(o.about)} · ${o.votes} vote${o.votes === 1 ? '' : 's'}</small></span><button data-vote="${o.key}">Vote</button>${v?.staff ? `<button data-now="${o.key}">Build now</button>` : ''}</div>`).join('');
  } else {
    const lines = p.does.map((d, i) => `<div class="cnote${i < p.level ? '' : ' dim'}">${i < p.level ? '✓' : i === p.level && p.building ? '🔨' : '·'} lv ${i + 1}: ${esc(d)}</div>`).join('');
    body.innerHTML = `<div class="ctitle">${p.emoji} ${esc(p.name)} · ${p.level ? `level ${p.level}` : 'being built'}</div><div class="cnote dim">${esc(p.about)}</div>${lines}`
      + (p.building ? `<div class="cnote"><b>${p.pct}%</b> · 🧱 ${mats(p.left) === 'nothing' ? 'materials all in ✓' : `still needs ${mats(p.left)}`} · 🔨 helps ${p.helps[0]}/${p.helps[1]}${p.helps[0] < p.helps[1] ? '<br><span class="dim">everyone can press Help build once a day</span>' : ''}</div><div class="stations"><button data-bring="${p.key}">Bring materials 🧱</button><button data-help="${p.key}">Help build 🔨</button></div>`
        : p.level < 5 && (v?.brewer || v?.staff) ? `<div class="stations"><button data-start="${p.key}">Start level ${p.level + 1} 🏗️</button></div>` : '');
  }
  tp.hidden = false;
  for (const b of body.querySelectorAll('[data-vote]')) b.addEventListener('click', () => act('vote', { plot: p.slot, choice: b.dataset.vote }));
  for (const b of body.querySelectorAll('[data-now]')) b.addEventListener('click', () => act('vote', { plot: p.slot, choice: b.dataset.now, now: true }));
  for (const b of body.querySelectorAll('[data-bring]')) b.addEventListener('click', () => act('bring', { building: b.dataset.bring }));
  for (const b of body.querySelectorAll('[data-help]')) b.addEventListener('click', () => act('help', { building: b.dataset.help }));
  for (const b of body.querySelectorAll('[data-start]')) b.addEventListener('click', () => act('start', { building: b.dataset.start }));
}
export const isInTown = () => inTown;

// ----- the town comes alive: falling snow (or leaves, petals, fireflies), chimney smoke, flickering lamps -----
let fxRun = false; let parts = []; let puffs = [];
function startFx() {
  if (fxRun) return; fxRun = true;
  const cv = $('townfx'); const g = cv.getContext('2d');
  let last = 0; let tPuff = 0;
  const frame = (t) => {
    if (!inTown) { fxRun = false; g.clearRect(0, 0, cv.width, cv.height); return; }
    requestAnimationFrame(frame);
    if (t - last < 40) return; // ~25 fps
    const dt = Math.min(0.1, (t - last) / 1000); last = t;
    const st = $('townstage'); const W = st.clientWidth; const H = st.clientHeight;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; parts = []; }
    const px = Math.max(1, Math.round(W / 400)); // one art pixel
    const season = town?.season ?? 'winter';
    const want = season === 'winter' ? 260 : season === 'autumn' ? 60 : 45;
    while (parts.length < want) parts.push({ x: Math.random() * W, y: Math.random() * H, z: Math.random(), ph: Math.random() * 6.3 });
    g.clearRect(0, 0, W, H);
    const s = t / 1000;
    // lamps: a warm glow that breathes
    for (const [lx, ly] of town?.hot?.lamps ?? []) {
      const k = 0.16 + 0.05 * Math.sin(s * 3 + lx * 40) + 0.03 * Math.random();
      const r = 7 * px; const gr = g.createRadialGradient(lx * W, ly * H, 0, lx * W, ly * H, r);
      gr.addColorStop(0, `rgba(255,214,150,${k})`); gr.addColorStop(1, 'rgba(255,214,150,0)');
      g.fillStyle = gr; g.fillRect(lx * W - r, ly * H - r, r * 2, r * 2);
    }
    // chimney smoke: soft grey puffs that rise, drift and fade
    tPuff -= dt;
    if (tPuff <= 0) { tPuff = 0.35; for (const [sx, sy] of town?.hot?.smoke ?? []) puffs.push({ x: sx * W, y: sy * H, r: 1.5 * px, a: 0.5, vx: (0.3 + Math.random() * 0.4) * px * 6, vy: -(1.2 + Math.random() * 0.6) * px * 6 }); }
    puffs = puffs.filter((p) => p.a > 0.02);
    for (const p of puffs) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.r += px * 1.6 * dt; p.a -= 0.16 * dt;
      g.fillStyle = `rgba(210,214,228,${p.a})`;
      const q = Math.max(px, Math.round(p.r / px) * px); // chunky, like the pixels
      g.fillRect(Math.round(p.x / px) * px - q, Math.round(p.y / px) * px - q, q * 2, q * 2);
    }
    // weather
    for (const p of parts) {
      if (season === 'winter') {
        p.y += (12 + p.z * 26) * px * dt; p.x += Math.sin(s * 0.8 + p.ph) * 4 * px * dt + 3 * px * dt;
        g.fillStyle = `rgba(236,240,250,${0.55 + p.z * 0.45})`;
        const q = p.z > 0.75 ? px * 2 : px;
        g.fillRect(Math.round(p.x / px) * px, Math.round(p.y / px) * px, q, q);
      } else if (season === 'autumn') {
        p.y += (8 + p.z * 10) * px * dt; p.x += Math.sin(s * 1.6 + p.ph) * 14 * px * dt;
        g.fillStyle = ['#d66e34', '#c4462c', '#e0a040'][Math.floor(p.ph) % 3];
        g.fillRect(Math.round(p.x / px) * px, Math.round(p.y / px) * px, px * 2, px);
      } else { // spring petals in the day, summer fireflies
        const blink = Math.max(0, Math.sin(s * (1 + p.z * 2) + p.ph));
        p.x += Math.sin(s * 0.5 + p.ph) * 6 * px * dt; p.y += (season === 'spring' ? 6 : Math.cos(s * 0.7 + p.ph) * 4) * px * dt;
        g.fillStyle = season === 'spring' ? 'rgba(244,184,206,0.9)' : `rgba(255,236,140,${blink})`;
        g.fillRect(Math.round(p.x / px) * px, Math.round(p.y / px) * px, px, px);
      }
      if (p.y > H + 4) { p.y = -4; p.x = Math.random() * W; }
      if (p.x > W + 4) p.x = -4; if (p.x < -4) p.x = W + 4;
      if (p.y < -6) p.y = H;
    }
  };
  requestAnimationFrame(frame);
}
