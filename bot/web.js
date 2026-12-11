// A small web server for the café Activity (the page that opens in a voice channel) and Render's health check.
// No framework: Node's http module. The page talks to /api/* (through Discord's proxy at /.proxy/api/*).
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { getCafe } = require('./lib/cafe');
const seats = require('./lib/seats');

const ROOT = path.join(__dirname, '..', 'activity');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.json': 'application/json' };
const FILES = { '/': 'index.html', '/index.html': 'index.html', '/style.css': 'style.css', '/app.js': 'dist/app.js' };

const tokens = new Map(); // access token -> { user, until }
let client = null; // the Discord bot, once it's online

async function whoIs(req) {
  const t = (req.headers.authorization ?? '').replace(/^Bearer /, '');
  if (!t) return null;
  const hit = tokens.get(t);
  if (hit && hit.until > Date.now()) return hit.user;
  const r = await fetch('https://discord.com/api/v10/users/@me', { headers: { authorization: `Bearer ${t}` } });
  if (!r.ok) return null;
  const user = await r.json();
  tokens.set(t, { user, until: Date.now() + 10 * 60e3 });
  if (tokens.size > 5000) tokens.clear();
  return user;
}

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

async function readJson(req) {
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 10_000) break; }
  try { return JSON.parse(raw || '{}'); } catch { return {}; }
}

// The person must be in the server, and the café there must be open
async function member(guildId, user) {
  if (!client?.isReady()) return { error: [503, 'Airi is waking up, try again in a moment.'] };
  const guild = client.guilds.cache.get(String(guildId));
  if (!guild) return { error: [404, "Airi isn't in this server."] };
  const m = await guild.members.fetch(user.id).catch(() => null);
  if (!m) return { error: [403, "You're not in this server."] };
  const cafe = await getCafe(guild.id);
  if (!cafe.is_open) return { error: [409, "This server's café isn't open yet. An admin can open it with /start."] };
  return { guild, m, cafe };
}

const variant = (id) => Number(BigInt(id) % 6n);

async function state(guild, me) {
  const rows = await seats.taken(guild.id);
  const people = [];
  for (const r of rows) {
    const m = guild.members.cache.get(r.user_id) ?? await guild.members.fetch(r.user_id).catch(() => null);
    people.push({ id: r.user_id, seat: r.seat, name: m?.displayName ?? 'Guest', v: variant(r.user_id), me: r.user_id === me });
  }
  return { people, mySeat: people.find((p) => p.me)?.seat ?? null, areas: seats.AREAS.map((a) => a.name) };
}

async function api(req, res, url) {
  if (url.pathname === '/api/config') return send(res, 200, { clientId: process.env.CLIENT_ID });

  if (url.pathname === '/api/token' && req.method === 'POST') {
    const { code } = await readJson(req);
    if (!code) return send(res, 400, { error: 'missing code' });
    const r = await fetch('https://discord.com/api/v10/oauth2/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: process.env.CLIENT_ID, client_secret: process.env.DISCORD_CLIENT_SECRET ?? '', grant_type: 'authorization_code', code }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { console.warn('[web] token exchange failed', r.status, j.error); return send(res, 400, { error: 'token' }); }
    return send(res, 200, { access_token: j.access_token });
  }

  const user = await whoIs(req);
  if (!user) return send(res, 401, { error: 'Please open the café again.' });
  const body = req.method === 'POST' ? await readJson(req) : {};
  const guildId = url.searchParams.get('guild') ?? body.guild;
  const ok = await member(guildId, user);
  if (ok.error) return send(res, ok.error[0], { error: ok.error[1] });

  if (url.pathname === '/api/state') {
    return send(res, 200, { cafe: { name: ok.cafe.name, tagline: ok.cafe.tagline }, ...(await state(ok.guild, user.id)) });
  }
  if (url.pathname === '/api/sit' && req.method === 'POST') {
    const r = await seats.sit(ok.guild.id, user.id, { seat: String(body.seat ?? '') });
    if (!r.ok) return send(res, 409, { error: r.why });
    require('./commands/cafe/table').joined(client, ok.guild.id, user.id, r).catch(() => {});
    return send(res, 200, { ok: true, area: r.area.name, ...(await state(ok.guild, user.id)) });
  }
  if (url.pathname === '/api/leave' && req.method === 'POST') {
    await seats.leave(ok.guild.id, user.id);
    return send(res, 200, { ok: true, ...(await state(ok.guild, user.id)) });
  }
  return send(res, 404, { error: 'not found' });
}

function start(port = process.env.PORT) {
  if (!port) return null; // a background worker (no web): nothing to serve
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://local');
    try {
      if (url.pathname === '/health') return send(res, 200, 'ok', 'text/plain');
      if (url.pathname.startsWith('/api/')) return await api(req, res, url);
      const rel = FILES[url.pathname] ?? (url.pathname.startsWith('/assets/') ? url.pathname.slice(1) : null);
      if (!rel || rel.includes('..')) return send(res, 404, 'not found', 'text/plain');
      const file = path.join(ROOT, rel);
      if (!fs.existsSync(file)) return send(res, 404, 'not found', 'text/plain');
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': rel.startsWith('assets/') ? 'max-age=86400' : 'no-cache' });
      fs.createReadStream(file).pipe(res);
    } catch (err) {
      console.error('[web]', err);
      if (!res.headersSent) send(res, 500, { error: 'oops' });
    }
  });
  server.listen(port, () => console.log(`[web] listening on ${port}`));
  return server;
}

module.exports = { start, setClient: (c) => { client = c; } };
