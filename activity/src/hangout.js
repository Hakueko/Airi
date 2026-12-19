// v1.3 in the café Activity: hang out together. A "Hangout" button opens a panel with three tabs:
// 📚 Study: sit at a table with a 25 or 50 minute focus timer (pays like /study) and see who else is studying.
// 📻 Radio: café ambience made right in the browser (rain on the window, a soft lo-fi loop), nothing to download.
// 🎉 Party: during a café party the buffet is open; draw & guess latte art any time (one draws, the rest guess).
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let ctx = null;
let s = null; // last state
let tab = 'study';
let poll = null;
let pending = []; // strokes not sent yet
let cur = null; // the stroke being drawn

export function init(c) {
  ctx = c;
  const b = document.createElement('button');
  b.id = 'hangbtn'; b.textContent = 'Hangout ☕';
  $('bar').insertBefore(b, $('sithere'));
  b.addEventListener('click', () => open('study'));
  setInterval(() => {
    if ($('panel').hidden || !$('hangpanel')) { stopPoll(); return; }
    if (tab === 'study') renderStudyClock();
  }, 1000);
}

async function load() { try { s = await ctx.api('hangout/state'); } catch (e) { ctx.toast(e.message); } }
async function open(t) {
  tab = t;
  ctx.panel('☕ Hangout', '<div id="hangpanel"><div class="group">Pulling up a chair…</div></div>');
  await load(); render(); startPoll();
}
function startPoll() {
  stopPoll();
  poll = setInterval(async () => {
    if ($('panel').hidden || !$('hangpanel')) return stopPoll();
    if (tab === 'party' && pending.length) await send();
    if (tab !== 'radio') { await load(); if (tab === 'party') renderGame(); else if (tab === 'study') render(); }
  }, 1500);
}
function stopPoll() { if (poll) clearInterval(poll); poll = null; }
async function act(path, body = {}) {
  try { const r = await ctx.api(path, body); if (r.state) s = r.state; if (r.text) ctx.toast(r.text); return r; } catch (e) { ctx.toast(e.message); return null; }
}

function tabs() {
  return `<div class="wtabs">${[['study', '📚 Study'], ['radio', '📻 Radio'], ['party', `🎉 Party${s?.party ? ' ✨' : ''}`]]
    .map(([k, l]) => `<button data-htab="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</div>`;
}
function render() {
  const el = $('hangpanel'); if (!el) return;
  if (!s) { el.innerHTML = '<div class="group">The café is a bit sleepy. Try again in a moment.</div>'; return; }
  el.innerHTML = tabs() + (tab === 'study' ? studyHtml() : tab === 'radio' ? radioHtml() : partyHtml());
  el.querySelectorAll('[data-htab]').forEach((x) => x.addEventListener('click', () => { tab = x.dataset.htab; render(); }));
  if (tab === 'study') {
    el.querySelectorAll('[data-sit]').forEach((x) => x.addEventListener('click', async () => { await act('hangout/study', { minutes: Number(x.dataset.sit) }); render(); }));
    $('studydone')?.addEventListener('click', async () => { await act('hangout/studydone', {}); render(); });
  }
  if (tab === 'radio') setupRadio();
  if (tab === 'party') setupParty();
}

// ---------- study ----------
const mmss = (ms) => { const t = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
function studyHtml() {
  const me = s.study.find((t) => t.me);
  const others = s.study.filter((t) => !t.me);
  const tables = others.length ? others.map((t) => `<div class="stat"><span>📖 ${esc(t.name)}</span><span>${t.ends > Date.now() ? mmss(t.ends - Date.now()) + ' left' : 'done!'}</span></div>`).join('')
    : '<div class="group">Nobody else is studying right now. The quiet table by the window is yours.</div>';
  const mine = me
    ? `<div class="group studyme"><b>📚 You're at a table</b><br><span id="studyclock" class="big">${mmss(me.ends - Date.now())}</span><br>
       <button id="studydone">${me.ends <= Date.now() ? 'Finish & collect ☕' : 'Leave the table'}</button></div>`
    : `<div class="group">Sit down, put your phone face down, and focus. Finishing pays 5 credits per 25 minutes (up to 30 a day, shared with /study).</div>
       <button class="item" data-sit="25"><span>🍅 25 minutes</span><span class="p">+5</span></button>
       <button class="item" data-sit="50"><span>📚 50 minutes</span><span class="p">+10</span></button>`;
  return `${mine}<div class="group"><b>Studying here</b></div>${tables}`;
}
function renderStudyClock() {
  const me = s?.study?.find((t) => t.me); const el = $('studyclock');
  if (!me || !el) return;
  el.textContent = mmss(me.ends - Date.now());
  if (me.ends <= Date.now() && $('studydone')) $('studydone').textContent = 'Finish & collect ☕';
}

// ---------- radio: rain and a soft lo-fi loop, made with WebAudio ----------
let audio = null; // { ctx, gains: { rain, music }, stop }
function radioHtml() {
  const on = (k) => audio?.on?.[k];
  return `<div class="group">📻 <b>Café radio</b><br><small>made right here in your browser, no downloads · leave it on while you study or chat</small></div>
    <button class="item" data-radio="rain"><span>🌧️ Rain on the window</span><span class="p">${on('rain') ? 'on' : 'off'}</span></button>
    <button class="item" data-radio="music"><span>🎹 Lo-fi piano</span><span class="p">${on('music') ? 'on' : 'off'}</span></button>
    <button class="item" data-radio="crowd"><span>☕ Café murmur</span><span class="p">${on('crowd') ? 'on' : 'off'}</span></button>
    <div class="group"><small>volume</small> <input id="radiovol" type="range" min="0" max="100" value="${Math.round((audio?.vol ?? 0.5) * 100)}"></div>`;
}
function setupRadio() {
  document.querySelectorAll('[data-radio]').forEach((x) => x.addEventListener('click', () => { toggle(x.dataset.radio); render(); }));
  $('radiovol')?.addEventListener('input', (e) => { if (!audio) startAudio(); audio.vol = Number(e.target.value) / 100; audio.master.gain.value = audio.vol; });
}
function startAudio() {
  const ac = new (window.AudioContext || window.webkitAudioContext)();
  const master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination);
  audio = { ac, master, vol: 0.5, on: {}, nodes: {} };
}
function noise(ac, seconds = 2) {
  const b = ac.createBuffer(1, ac.sampleRate * seconds, ac.sampleRate); const d = b.getChannelData(0);
  let last = 0; for (let i = 0; i < d.length; i += 1) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } // brown-ish noise
  const src = ac.createBufferSource(); src.buffer = b; src.loop = true; return src;
}
function toggle(k) {
  if (!audio) startAudio();
  const { ac } = audio;
  if (ac.state === 'suspended') ac.resume();
  if (audio.on[k]) { audio.on[k] = false; audio.nodes[k]?.stop(); delete audio.nodes[k]; return; }
  audio.on[k] = true;
  if (k === 'rain') {
    const n = noise(ac); const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 400;
    const g = ac.createGain(); g.gain.value = 0.6; n.connect(f).connect(g).connect(audio.master); n.start();
    const drops = setInterval(() => { // little drops on the glass
      const o = ac.createOscillator(); const dg = ac.createGain(); o.frequency.value = 1800 + Math.random() * 2200;
      dg.gain.setValueAtTime(0.04, ac.currentTime); dg.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.05);
      o.connect(dg).connect(audio.master); o.start(); o.stop(ac.currentTime + 0.06);
    }, 140);
    audio.nodes.rain = { stop: () => { n.stop(); clearInterval(drops); } };
  }
  if (k === 'crowd') {
    const n = noise(ac, 3); const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 0.8;
    const g = ac.createGain(); g.gain.value = 0.35; n.connect(f).connect(g).connect(audio.master); n.start();
    const clink = setInterval(() => { if (Math.random() < 0.3) { const o = ac.createOscillator(); const cg = ac.createGain(); o.frequency.value = 2600 + Math.random() * 800; o.type = 'triangle';
      cg.gain.setValueAtTime(0.03, ac.currentTime); cg.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.4); o.connect(cg).connect(audio.master); o.start(); o.stop(ac.currentTime + 0.45); } }, 1800);
    audio.nodes.crowd = { stop: () => { n.stop(); clearInterval(clink); } };
  }
  if (k === 'music') {
    // a slow ii–V–I–vi loop in soft electric-piano tones, with a little swing and wobble
    const CH = [[62, 65, 69, 72], [55, 59, 62, 65], [60, 64, 67, 71], [57, 60, 64, 67]];
    const hz = (m) => 440 * 2 ** ((m - 69) / 12);
    const g = ac.createGain(); g.gain.value = 0.18; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; g.connect(lp).connect(audio.master);
    let bar = 0;
    const play = () => {
      const t0 = ac.currentTime + 0.05; const chord = CH[bar % CH.length];
      chord.forEach((m, i) => {
        const o = ac.createOscillator(); const e = ac.createGain(); o.type = 'sine'; o.frequency.value = hz(m) * (1 + (Math.random() - 0.5) * 0.004);
        const t = t0 + i * 0.06 + (Math.random() * 0.03);
        e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.25, t + 0.02); e.gain.exponentialRampToValueAtTime(0.001, t + 2.6);
        o.connect(e).connect(g); o.start(t); o.stop(t + 2.7);
      });
      const b = ac.createOscillator(); const be = ac.createGain(); b.type = 'triangle'; b.frequency.value = hz(chord[0] - 24);
      be.gain.setValueAtTime(0.35, t0); be.gain.exponentialRampToValueAtTime(0.001, t0 + 1.2); b.connect(be).connect(g); b.start(t0); b.stop(t0 + 1.3);
      if (Math.random() < 0.7) { // a melody note
        const m = chord[Math.floor(Math.random() * 4)] + 12; const o = ac.createOscillator(); const e = ac.createGain(); o.type = 'triangle'; o.frequency.value = hz(m);
        const t = t0 + 1.2 + Math.random() * 0.4; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.12, t + 0.02); e.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
        o.connect(e).connect(g); o.start(t); o.stop(t + 1.3);
      }
      bar += 1;
    };
    play(); const iv = setInterval(play, 2600);
    audio.nodes.music = { stop: () => { clearInterval(iv); g.disconnect(); } };
  }
}

// ---------- party: buffet and draw & guess ----------
function partyHtml() {
  const p = s.party;
  const buffet = p ? `<div class="group">🎉 <b>Café party!</b> until ${new Date(p.until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
      <button class="item" id="buffet"><span>🍰 Take a treat from the buffet</span><span class="p">one every 10 min</span></button>`
    : '<div class="group">🎉 No party right now. Server staff can start one with <b>/cafe events party</b> (a buffet for everyone!).</div>';
  return `${buffet}<div class="group"><b>🎨 Draw & guess</b> · one draws a latte art pattern, the others guess</div><div id="game"></div>`;
}
function setupParty() {
  $('buffet')?.addEventListener('click', () => act('hangout/buffet', {}));
  renderGame();
}
function gameHtml(g) {
  if (!g || g.over) {
    const last = g ? `<div class="group">${g.winner ? `✅ <b>${esc(g.winnerName)}</b> guessed it: <b>${esc(g.word)}</b>!` : `⏰ Time! It was <b>${esc(g.word)}</b>.`}</div>` : '';
    return `${last}<button class="item" id="newround"><span>✏️ I'll draw next</span><span class="p">+4 if someone guesses</span></button>`;
  }
  const head = g.me ? `<div class="group">✏️ Draw: <b>${esc(g.word)}</b> · ${mmss(g.ends - Date.now())}</div>`
    : `<div class="group">✏️ <b>${esc(g.drawerName)}</b> is drawing · <code>${esc(g.word)}</code> (${g.len} letters) · ${mmss(g.ends - Date.now())}</div>`;
  const guess = g.me ? '<button id="clearcv">Start over</button>' : '<div class="guessrow"><input id="guess" maxlength="30" placeholder="your guess…"><button id="sendguess">Guess</button></div>';
  return `${head}<canvas id="cv" width="240" height="240" class="drawcv"></canvas>${guess}
    <div class="guesses">${g.guesses.map((x) => `<div>${esc(x.name)}: ${esc(x.text)}</div>`).join('')}</div>`;
}
let shownKey = '';
function renderGame() {
  const el = $('game'); if (!el) return;
  const g = s?.game;
  const key = g ? `${g.n}:${g.over}:${g.me}` : 'none';
  if (key !== shownKey || !$('cv') && !(g?.over === false)) {
    shownKey = key; el.innerHTML = gameHtml(g);
    $('newround')?.addEventListener('click', async () => { await act('hangout/round', {}); shownKey = ''; renderGame(); });
    $('sendguess')?.addEventListener('click', sendGuess);
    $('guess')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendGuess(); });
    $('clearcv')?.addEventListener('click', () => { /* a fresh round keeps it simple */ act('hangout/round', {}).then(() => { shownKey = ''; renderGame(); }); });
    if (g?.me && !g.over) setupDraw();
  } else if (g && !g.over) {
    const gs = el.querySelector('.guesses'); if (gs) gs.innerHTML = g.guesses.map((x) => `<div>${esc(x.name)}: ${esc(x.text)}</div>`).join('');
    const head = el.querySelector('.group'); if (head) head.innerHTML = g.me ? `✏️ Draw: <b>${esc(g.word)}</b> · ${mmss(g.ends - Date.now())}` : `✏️ <b>${esc(g.drawerName)}</b> is drawing · <code>${esc(g.word)}</code> (${g.len} letters) · ${mmss(g.ends - Date.now())}`;
  }
  paint(g);
}
function paint(g) {
  const cv = $('cv'); if (!cv || !g) return;
  const c = cv.getContext('2d');
  c.fillStyle = '#c8955f'; c.fillRect(0, 0, 240, 240); // a latte
  c.fillStyle = '#e9cfa6'; c.beginPath(); c.arc(120, 120, 104, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#fffaf0'; c.lineWidth = 7; c.lineCap = 'round'; c.lineJoin = 'round';
  for (const st of [...g.strokes, ...(g.me ? pending : []), ...(cur ? [cur] : [])]) {
    c.beginPath();
    for (let i = 0; i + 1 < st.length; i += 2) { const x = st[i] * 2.4; const y = st[i + 1] * 2.4; if (i === 0) c.moveTo(x, y); else c.lineTo(x, y); }
    c.stroke();
  }
}
function setupDraw() {
  const cv = $('cv'); if (!cv) return;
  const pt = (e) => { const r = cv.getBoundingClientRect(); return [Math.round(((e.clientX - r.left) / r.width) * 100), Math.round(((e.clientY - r.top) / r.height) * 100)]; };
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); cur = pt(e); });
  cv.addEventListener('pointermove', (e) => { if (!cur) return; const [x, y] = pt(e); const lx = cur[cur.length - 2]; const ly = cur[cur.length - 1]; if (Math.abs(x - lx) + Math.abs(y - ly) >= 2) { cur.push(x, y); paint(s.game); } });
  const end = () => { if (cur && cur.length >= 4) pending.push(cur); cur = null; paint(s.game); send(); };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
}
let sending = false;
async function send() {
  if (sending || !pending.length) return;
  sending = true; const batch = pending; pending = [];
  try { const r = await ctx.api('hangout/draw', { strokes: batch }); if (r.state) s = r.state; } catch { pending = batch.concat(pending); }
  sending = false;
}
async function sendGuess() {
  const t = $('guess')?.value?.trim(); if (!t) return;
  $('guess').value = '';
  const r = await act('hangout/guess', { text: t });
  if (r?.right) ctx.toast(`✅ You got it!${r.reward ? ` +${r.reward} credits` : ''}`);
  renderGame();
}
