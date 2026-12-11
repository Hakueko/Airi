// Airi's café, as a Discord Activity: see who's sitting where and pick a seat.
import { DiscordSDK } from '@discord/embedded-app-sdk';
import { SCENE } from './scene.js';

const $ = (id) => document.getElementById(id);
const COLORS = ['#6f8fb8', '#b0596a', '#7ea35e', '#efe6d6', '#e6b450', '#6f5aa0'];
let sdk; let token; let guild; let me = null; let data = { people: [] };

const api = async (path, body) => {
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

// Biggest whole-number zoom that fits, so the pixels stay crisp
function fit() {
  const z = Math.max(1, Math.floor(Math.min(window.innerWidth / SCENE.size[0], (window.innerHeight - 40) / SCENE.size[1]) * 2) / 2);
  $('stage').style.transform = `scale(${z})`;
}

function sprite(key, x, y, z) {
  const m = SCENE.sheet[key];
  const el = document.createElement('div');
  el.className = 'spr';
  Object.assign(el.style, { left: `${x + m.dx}px`, top: `${y + m.dy}px`, width: `${m.w}px`, height: `${m.h}px`, backgroundPosition: `${-m.sx}px ${-m.sy}px`, zIndex: z });
  return el;
}

function showTip(e, text) {
  const t = $('tip'); t.textContent = text; t.hidden = false;
  t.style.left = `${e.clientX + 12}px`; t.style.top = `${e.clientY + 12}px`;
}

function draw() {
  const layer = $('layer');
  layer.textContent = '';
  const bySeat = Object.fromEntries(data.people.map((p) => [p.seat, p]));
  for (const t of SCENE.tables) layer.append(sprite('table', t.x, t.y, t.y * 10 + 5));
  for (const st of SCENE.seats) {
    const p = bySeat[st.id];
    const base = `${st.style}_${st.orient}_`;
    const el = sprite(p ? base + p.v : `${base}empty`, st.x, st.y, st.y * 10);
    el.classList.add('seat');
    if (!p) {
      el.classList.add('free');
      el.addEventListener('click', () => sit(st.id));
      el.addEventListener('mousemove', (e) => showTip(e, `Sit at ${st.area}`));
    } else {
      el.addEventListener('mousemove', (e) => showTip(e, p.me ? `You · ${st.area}` : `${p.name} · ${st.area}`));
    }
    el.addEventListener('mouseleave', () => { $('tip').hidden = true; });
    layer.append(el);
    if (p) {
      const m = SCENE.sheet[base + p.v];
      const b = document.createElement('div');
      b.className = `badge${p.me ? ' me' : ''}`;
      Object.assign(b.style, { left: `${st.x + 1}px`, top: `${st.y + m.dy - (p.me ? 16 : 12)}px`, zIndex: p.me ? 6000 : st.y * 10 + 4000 });
      const dot = document.createElement('div');
      dot.className = 'dot'; dot.style.background = COLORS[p.v]; dot.textContent = (p.name[0] || '?').toUpperCase();
      b.append(dot);
      if (p.me) { const l = document.createElement('div'); l.className = 'label'; l.textContent = 'you'; b.append(l); }
      layer.append(b);
    }
  }
  const mine = data.people.find((p) => p.me);
  const area = mine ? SCENE.seats.find((s) => s.id === mine.seat)?.area : null;
  const mates = mine ? data.people.filter((p) => !p.me && SCENE.seats.find((s) => s.id === p.seat)?.area === area) : [];
  $('me').textContent = mine
    ? `You're at ${area}${mates.length ? ` with ${mates.map((p) => p.name).join(', ')} · +10% XP ✨` : ' · invite someone for +10% XP'}`
    : 'Click a free seat to sit down';
  $('leave').hidden = !mine;
  $('count').textContent = `${data.people.length} of ${SCENE.seats.length} seats taken`;
}

async function refresh() {
  try {
    data = await api('state');
    if (data.cafe?.name) { $('name').textContent = data.cafe.name; $('tagline').textContent = data.cafe.tagline || 'Pull up a chair ☕'; }
    draw();
  } catch (e) { $('me').textContent = e.message; }
}

async function sit(seat) {
  try { data = await api('sit', { seat }); draw(); toast(`You sat down at ${data.area} ☕`); } catch (e) { toast(e.message); refresh(); }
}

$('leave').addEventListener('click', async () => {
  try { data = await api('leave', {}); draw(); toast('You got up and stretched 🚶'); } catch (e) { toast(e.message); }
});
window.addEventListener('resize', fit);

(async () => {
  fit();
  try {
    const { clientId } = await api('config');
    sdk = new DiscordSDK(clientId);
    await sdk.ready();
    guild = sdk.guildId;
    if (!guild) { $('me').textContent = 'Open the café from a server (not a DM) to sit down.'; return; }
    const { code } = await sdk.commands.authorize({ client_id: clientId, response_type: 'code', state: '', prompt: 'none', scope: ['identify', 'guilds'] });
    ({ access_token: token } = await api('token', { code }));
    me = (await sdk.commands.authenticate({ access_token: token })).user;
    await refresh();
    setInterval(refresh, 4000);
  } catch (e) {
    console.error(e);
    $('me').textContent = `Couldn't open the café: ${e.message}`;
  }
})();
