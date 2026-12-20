// A small web server for the café Activity (the page that opens in a voice channel) and Render's health check.
// No framework: Node's http module. The page talks to /api/* (through Discord's proxy at /.proxy/api/*).
// Pictures are cached for a day, so a new picture needs a new file name.
const http = require('node:http');
const mapCache = { buf: null, at: 0 }; // v1.3 #81
const { WORLD } = require('./lib/world'); // v1.3: players, pets, badges… are global
const fs = require('node:fs');
const path = require('node:path');
const { query } = require('./db');
const { getCafe } = require('./lib/cafe');
const seats = require('./lib/seats');

const ROOT = path.join(__dirname, '..', 'activity');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json' };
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
  if (!cafe.is_open) return { error: [409, "This server's café isn't open yet. An admin can open it with /cafe."] };
  return { guild, m, cafe };
}

// The chalkboard on the wall, and your own bits (credits, your order)
async function board(guild, cafe, me) {
  const [orders, w, mine] = await Promise.all([
    query("SELECT count(*)::int AS n FROM orders WHERE guild_id = $1 AND status IN ('waiting', 'brewing')", [guild.id]),
    query('SELECT credits FROM wallets WHERE guild_id = $1 AND user_id = $2', [WORLD, me]),
    query("SELECT item, status FROM orders WHERE guild_id = $1 AND user_id = $2 AND status IN ('waiting', 'brewing') ORDER BY id DESC LIMIT 1", [guild.id, me]),
  ]);
  const fest = await require('./lib/festival').progress(guild.id, me).catch(() => null);
  const week = await require('./lib/weekly').progress(guild.id).catch(() => null);
  const { ITEM } = require('./lib/cafe');
  const o = mine.rows[0];
  return {
    board: {
      level: cafe.level ?? 1, served: cafe.served ?? 0, week: week?.n ?? 0, goal: week?.goal ?? 0, waiting: orders.rows[0].n,
      festival: fest ? { name: fest.festival.name, emoji: fest.festival.emoji, served: fest.served, goal: fest.festival.goal } : null,
    },
    you: { credits: w.rows[0]?.credits ?? 0, order: o ? { name: ITEM[o.item]?.name ?? 'your order', status: o.status } : null },
  };
}

// What you can order here: festival drinks, house drinks and the menu
function menu(guildId) {
  const { ITEMS, priceFor, dailySpecial } = require('./lib/cafe');
  const fest = require('./lib/festival').current();
  const special = dailySpecial(guildId);
  const row = (i, tag) => ({ id: i.id, name: i.name, emoji: i.uni ?? i.emoji, price: priceFor(i, guildId), type: i.type, tag: i.id === special ? 'special' : tag });
  return [
    ...(fest?.items ?? []).map((i) => row(i, fest.id)),
    ...require('./lib/housedrinks').listFor(guildId).map((i) => row(i, 'house')),
    ...require('./lib/town').itemsFor(guildId).map((i) => row(i, 'town')),
    ...ITEMS.map((i) => row(i, null)),
  ];
}

// Order texts are written for Discord; the café page shows them plain
const plain = (t) => t.replace(/\*\*/g, '').replace(/<[@#&]?!?\d+>/g, '').replace(/^-# /gm, '').replace(/ ?Watch it here: \S+/, '').replace(/<t:\d+:\w>/g, 'soon');

const variant = (id) => Number(BigInt(id) % 6n);

const missing = new Map(); // ids that aren't in the server (test guests, people who left): don't ask Discord every poll
// Quick emotes shown above a seat for a few seconds (kept in memory: they're only for right now)
const EMOTES = ['👋', '☕', '💕', '😂', '😴'];
const emotes = new Map(); // guild:user -> { e, at }

async function state(guild, me) {
  const rows = await seats.taken(guild.id);
  const people = [];
  for (const r of rows) {
    let m = guild.members.cache.get(r.user_id);
    if (!m && (missing.get(r.user_id) ?? 0) < Date.now()) {
      m = await guild.members.fetch(r.user_id).catch(() => null);
      if (!m) missing.set(r.user_id, Date.now() + 10 * 60e3);
    }
    const av = m ? new URL(m.displayAvatarURL({ extension: 'png', size: 64 })).pathname.slice(1) : `embed/avatars/${variant(r.user_id)}.png`;
    people.push({ id: r.user_id, seat: r.seat, name: m?.displayName ?? 'Guest', av, me: r.user_id === me });
  }
  // pets sit next to their owner's chair
  if (people.length) {
    const pets = await query('SELECT user_id, type, name FROM pets WHERE guild_id = $1 AND user_id = ANY($2)', [WORLD, people.map((p) => p.id)]);
    for (const pt of pets.rows) { const p = people.find((x) => x.id === pt.user_id); if (p) p.pet = { type: pt.type, name: pt.name }; }
    // the drink each person has on their tray stands on the table in front of them
    const { ITEM } = require('./lib/cafe');
    const drinks = await query(`SELECT DISTINCT ON (user_id) user_id, item FROM tray WHERE guild_id = $1 AND user_id = ANY($2) AND expires_at > now()
      ORDER BY user_id, created_at DESC`, [guild.id, people.map((p) => p.id)]).catch(() => ({ rows: [] }));
    for (const d of drinks.rows) { const p = people.find((x) => x.id === d.user_id); if (p) p.drink = (ITEM[d.item]?.uni ?? ITEM[d.item]?.emoji ?? '☕'); }
    for (const p of people) { const e = emotes.get(`${guild.id}:${p.id}`); if (e && Date.now() - e.at < 7000) p.emote = e.e; }
  }
  return { people, mySeat: people.find((p) => p.me)?.seat ?? null, areas: seats.AREAS.map((a) => a.name) };
}

// Avatars come through the bot, so the page needs no extra URL mapping. Only Discord's avatar paths are allowed.
const avatars = new Map(); // path -> { buf, until }
async function avatar(res, p) {
  if (!/^(avatars|guilds|embed\/avatars)\/[\w/.-]+\.png$/.test(p ?? '') || p.includes('..')) return send(res, 400, 'bad avatar', 'text/plain');
  let hit = avatars.get(p);
  if (!hit || hit.until < Date.now()) {
    const r = await fetch(`https://cdn.discordapp.com/${p}?size=64`);
    if (!r.ok) return send(res, 404, 'no avatar', 'text/plain');
    hit = { buf: Buffer.from(await r.arrayBuffer()), until: Date.now() + 60 * 60e3 };
    if (avatars.size > 2000) avatars.clear();
    avatars.set(p, hit);
  }
  res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'max-age=3600' });
  return res.end(hit.buf);
}

// ---------- v1.2: behind the counter, and outside in the town ----------
const counter = new Map(); // guild -> Map(user -> { at, name, av })  (up to 3 baristas behind the counter)
const outside = new Map(); // guild -> Map(user -> { x, y, at, name, av })  (people walking in the town, x/y as 0..1 of the picture)
const fresh = (m) => { for (const [k, v] of m) if (Date.now() - v.at > 45e3) m.delete(k); return m; };
const COUNTER_SPOTS = 3;
const avPath = (m, id) => (m ? new URL(m.displayAvatarURL({ extension: 'png', size: 64 })).pathname.slice(1) : `embed/avatars/${variant(id)}.png`);
async function v12(guild, m, cafe) {
  const rel = require('./lib/release');
  if (!(await rel.isOn(guild.id))) return null;
  const uid = m.id;
  const brewer = !cafe.barista_role || m.roles.cache.has(cafe.barista_role);
  const staff = m.permissions.has(require('discord.js').PermissionFlagsBits.ManageGuild);
  const C = fresh(counter.get(guild.id) ?? new Map()); counter.set(guild.id, C);
  if (C.has(uid)) C.get(uid).at = Date.now();
  const O = fresh(outside.get(guild.id) ?? new Map()); outside.set(guild.id, O);
  if (O.has(uid)) O.get(uid).at = Date.now();
  const { ITEM } = require('./lib/cafe');
  const npcs = require('./lib/npcs');
  const board = C.size || brewer ? await require('./commands/cafe/order').counterBoard(guild.id) : [];
  const nameOf = (id) => (id?.startsWith('npc:') ? npcs.NPC[id.slice(4)]?.name : guild.members.cache.get(id)?.displayName) ?? 'a guest';
  const orders = board.map((o) => ({ id: o.id, item: ITEM[o.item]?.name ?? o.item, emoji: (ITEM[o.item]?.uni ?? ITEM[o.item]?.emoji ?? '☕'), for: o.npc ? `${npcs.NPC[o.npc]?.emoji ?? ''} ${npcs.NPC[o.npc]?.name ?? 'a regular'}` : nameOf(o.for_user ?? o.user_id),
    status: o.status, barista: o.barista_id, baristaName: o.barista_id ? nameOf(o.barista_id) : null, step: o.brew_step, steps: o.steps, mine: o.barista_id === uid }));
  const behind = [...C.entries()].map(([id, v]) => {
    const o = board.find((x) => x.barista_id === id && x.status === 'brewing');
    return { id, name: v.name, av: v.av, me: id === uid, brewing: o ? { emoji: (ITEM[o.item]?.uni ?? ITEM[o.item]?.emoji ?? '☕'), station: o.steps[o.brew_step]?.emoji ?? '✨', step: o.brew_step, of: o.steps.length } : null };
  });
  const last = (await query(`SELECT item, barista_id, quality, served_at FROM orders WHERE guild_id = $1 AND (user_id = $2 OR for_user = $2) AND status = 'served'
    AND served_at > now() - interval '3 minutes' ORDER BY served_at DESC LIMIT 1`, [guild.id, uid])).rows[0];
  return {
    brewer, staff, behind, orders, spots: COUNTER_SPOTS,
    served: last ? { key: `${last.item}:${new Date(last.served_at).getTime()}`, name: ITEM[last.item]?.name ?? 'your order', emoji: (ITEM[last.item]?.uni ?? ITEM[last.item]?.emoji ?? '☕'), by: last.barista_id ? nameOf(last.barista_id) : 'Airi' } : null,
    outside: [...O.entries()].map(([id, v]) => ({ id, name: v.name, av: v.av, x: v.x, y: v.y, me: id === uid })),
  };
}
async function townState(guild, uid) {
  const town = require('./lib/town');
  const iso = require('./lib/isotown');
  const [plots, rows, mats, r] = await Promise.all([town.plots(guild.id), town.buildings(guild.id), town.mats(guild.id, uid), require('./lib/road').get(guild.id)]);
  const tally = {};
  for (const p of plots.filter((x) => !x.building)) tally[p.plot] = await town.tally(guild.id, p.plot);
  const taken = new Set(plots.map((p) => p.building).filter(Boolean));
  return {
    level: r.level, mats, materials: town.MATERIALS, season: require('./lib/cafe').season(),
    hot: iso.hotspots(),
    plots: [1, 2, 3, 4].map((slot) => {
      const p = plots.find((x) => x.plot === slot);
      if (!p) return { slot, locked: true, opens: { 1: 5, 2: 9, 3: 14, 4: 20 }[slot] };
      if (!p.building) {
        return { slot, vote: true, closes: p.closes_at, options: town.BUILD_KEYS.filter((k) => !taken.has(k)).map((k) => ({ key: k, name: town.BUILDINGS[k].name, emoji: town.BUILDINGS[k].emoji, about: town.BUILDINGS[k].about, votes: tally[slot].find((t) => t.choice === k)?.n ?? 0 })) };
      }
      const b = rows.find((x) => x.building === p.building); const B = town.BUILDINGS[p.building];
      return { slot, key: p.building, name: B.name, emoji: B.emoji, about: B.about, level: b?.level ?? 0, building: Boolean(b && town.building(b)), pct: b ? Math.round(town.pct(b) * 100) : 0,
        left: b && town.building(b) ? town.remaining(b) : null, helps: b ? [Math.min(b.helps, b.given?.helps ?? 0), b.given?.helps ?? 0] : null,
        does: B.levels.map((l) => l.does) };
    }),
  };
}

async function api(req, res, url) {
  if (url.pathname === '/api/avatar') return avatar(res, url.searchParams.get('p'));
  // the town picture (an <img> can't send the sign-in, and it shows nothing private: the café's name and its buildings)
  if (url.pathname === '/api/town.png') {
    const gid = url.searchParams.get('guild');
    if (!client?.guilds.cache.has(gid ?? '') || !(await require('./lib/release').isOn(gid))) return send(res, 404, 'no town', 'text/plain');
    const buf = await require('./lib/isotown').buffer(gid, { clean: url.searchParams.get('clean') === '1' });
    if (!buf) return send(res, 503, 'no picture', 'text/plain');
    res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store' });
    return res.end(buf);
  }
  if (url.pathname === '/api/config') return send(res, 200, { clientId: process.env.CLIENT_ID });
  // v1.3 #81: the world map (no stamps here, those are private: they show in /world map), cached for 10 minutes
  if (url.pathname === '/api/world/map.png') {
    if (!mapCache.buf || Date.now() - mapCache.at > 600e3) { const f = await require('./lib/worldmap').picture(null).catch(() => null); if (f) Object.assign(mapCache, { buf: f.attachment, at: Date.now() }); }
    if (!mapCache.buf) return send(res, 503, 'no picture', 'text/plain');
    res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'max-age=300' });
    return res.end(mapCache.buf);
  }
  // v1.3: someone's home café picture (it shows nothing private: their room, showcase and pet)
  if (url.pathname === '/api/home.png') {
    const uid = String(url.searchParams.get('u') ?? '');
    const H = require('./lib/home');
    const h = /^\d{5,21}$/.test(uid) ? await H.get(uid) : null;
    if (!h) return send(res, 404, 'no home', 'text/plain');
    const u = await client?.users.fetch(uid).catch(() => null);
    const pic = await H.picture(h, { name: u?.globalName ?? u?.username ?? 'Someone' });
    if (!pic) return send(res, 503, 'no picture', 'text/plain');
    res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store' });
    return res.end(pic.attachment);
  }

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
    return send(res, 200, { cafe: { name: ok.cafe.name, tagline: ok.cafe.tagline }, ...(await state(ok.guild, user.id)), ...(await board(ok.guild, ok.cafe, user.id)), v12: await v12(ok.guild, ok.m, ok.cafe) });
  }
  // ----- v1.2 -----
  if (url.pathname.startsWith('/api/counter/') || url.pathname.startsWith('/api/town/')) {
    if (!(await require('./lib/release').isOn(ok.guild.id))) return send(res, 404, { error: 'Not here yet ☕' });
    const C = counter.get(ok.guild.id) ?? new Map(); counter.set(ok.guild.id, C);
    const O = outside.get(ok.guild.id) ?? new Map(); outside.set(ok.guild.id, O);
    const town = require('./lib/town');
    const done = async (extra = {}) => send(res, 200, { ok: true, ...extra, v12: await v12(ok.guild, ok.m, await getCafe(ok.guild.id)) });
    if (url.pathname === '/api/counter/join' && req.method === 'POST') {
      if (ok.cafe.barista_role && !ok.m.roles.cache.has(ok.cafe.barista_role)) return send(res, 403, { error: 'Only baristas can go behind the counter.' });
      fresh(C);
      if (!C.has(user.id) && C.size >= COUNTER_SPOTS) return send(res, 409, { error: 'The counter is full (3 baristas). Wait for a spot!' });
      C.set(user.id, { at: Date.now(), name: ok.m.displayName, av: avPath(ok.m, user.id) });
      O.delete(user.id);
      await seats.leave(ok.guild.id, user.id).catch(() => {});
      return done();
    }
    if (url.pathname === '/api/counter/leave' && req.method === 'POST') { C.delete(user.id); return done(); }
    if (url.pathname === '/api/counter/claim' && req.method === 'POST') {
      if (!C.has(user.id)) return send(res, 409, { error: 'Step behind the counter first.' });
      const r = await require('./commands/cafe/order').apiClaim(client, ok.guild, ok.m, Number(body.id));
      if (r.error) return send(res, 409, { error: r.error });
      return done({ steps: r.steps, patterns: r.patterns, limit: r.limit, order: r.order.id });
    }
    if (url.pathname === '/api/counter/step' && req.method === 'POST') {
      const r = await require('./commands/cafe/order').apiStep(client, ok.guild, user.id, Number(body.id), String(body.step ?? ''), body.art ? String(body.art) : null);
      if (r.error) return send(res, 409, { error: r.error });
      return done({ result: r });
    }
    if (url.pathname === '/api/town/state') return send(res, 200, await townState(ok.guild, user.id));
    if (url.pathname === '/api/town/enter' && req.method === 'POST') {
      C.delete(user.id);
      await seats.leave(ok.guild.id, user.id).catch(() => {});
      const [x, y] = require('./lib/isotown').toScreen(10.15, 14.6); // out of the café door
      O.set(user.id, { x, y, at: Date.now(), name: ok.m.displayName, av: avPath(ok.m, user.id) });
      return done();
    }
    if (url.pathname === '/api/town/leave' && req.method === 'POST') { O.delete(user.id); return done(); }
    if (url.pathname === '/api/town/move' && req.method === 'POST') {
      const x = Math.max(0.02, Math.min(0.98, Number(body.x) || 0.5)); const y = Math.max(0.05, Math.min(0.98, Number(body.y) || 0.5));
      const me = O.get(user.id) ?? { name: ok.m.displayName, av: avPath(ok.m, user.id) };
      O.set(user.id, { ...me, x, y, at: Date.now() });
      return done();
    }
    if (url.pathname === '/api/town/bring' && req.method === 'POST') {
      const b = String(body.building ?? '');
      const r = town.BUILDINGS[b] ? await town.bring(client, ok.guild.id, user.id, b) : null;
      if (!r || r.idle) return send(res, 409, { error: 'That building isn\'t being built right now.' });
      if (!r.total) return send(res, 409, { error: 'You have nothing it still needs. Run an /errand in Discord to gather some!' });
      const row = await town.row(ok.guild.id, b);
      const allIn = row && town.building(row) && Object.values(town.remaining(row)).every((n) => n === 0);
      return send(res, 200, { ok: true, text: `You brought ${town.matLine(r.gave)} 🧱${r.done ? ' and finished it! 🎉' : allIn ? ' · all materials in! Now it needs helps: Help build, once a day each' : ''}`, town: await townState(ok.guild, user.id) });
    }
    if (url.pathname === '/api/town/help' && req.method === 'POST') {
      const b = String(body.building ?? '');
      const r = town.BUILDINGS[b] ? await town.help(client, ok.guild.id, user.id, b) : await town.chores(ok.guild.id, user.id);
      if (r.idle) return send(res, 409, { error: 'That building isn\'t being built right now.' });
      if (r.already) return send(res, 409, { error: 'You already helped today. Come back tomorrow! 🔨' });
      return send(res, 200, { ok: true, text: r.helps ? `You helped build! ${Math.min(r.helps, r.need)}/${r.need} helps 🔨${r.done ? ' It\'s finished! 🎉' : ''}` : 'You helped with the town chores 🧹', town: await townState(ok.guild, user.id) });
    }
    if (url.pathname === '/api/town/vote' && req.method === 'POST') {
      const plot = Number(body.plot); const choice = String(body.choice ?? '');
      const p = (await query('SELECT * FROM town_plots WHERE guild_id = $1 AND plot = $2', [ok.guild.id, plot])).rows[0];
      if (!p || p.building || !town.BUILDINGS[choice]) return send(res, 409, { error: 'This vote is already over.' });
      const staffPick = body.now === true && ok.m.permissions.has(require('discord.js').PermissionFlagsBits.ManageGuild);
      if (staffPick) await town.choose(client, ok.guild.id, plot, choice, { by: user.id });
      else await town.vote(ok.guild.id, plot, user.id, choice);
      return send(res, 200, { ok: true, text: staffPick ? `The ${town.BUILDINGS[choice].name} it is! 🏗️` : `You voted for the ${town.BUILDINGS[choice].name} 🗳️`, town: await townState(ok.guild, user.id) });
    }
    if (url.pathname === '/api/town/start' && req.method === 'POST') {
      const b = String(body.building ?? '');
      const staff = ok.m.permissions.has(require('discord.js').PermissionFlagsBits.ManageGuild);
      if (!staff && ok.cafe.barista_role && !ok.m.roles.cache.has(ok.cafe.barista_role)) return send(res, 403, { error: 'A barista or an admin can start the next level.' });
      const r = await town.row(ok.guild.id, b);
      if (!r || town.building(r) || r.level >= 5) return send(res, 409, { error: 'Nothing to start here.' });
      await town.startLevel(ok.guild.id, b, r.level + 1);
      await require('./lib/cafelog').log(client, ok.guild.id, { content: `🏗️ **Work starts on the ${town.BUILDINGS[b].name}, level ${r.level + 1}!**\n-# ${town.BUILDINGS[b].levels[r.level].does} · bring materials and help in **/town**`, allowedMentions: { parse: [] } }).catch(() => {});
      return send(res, 200, { ok: true, text: `Work starts on the ${town.BUILDINGS[b].name} 🏗️`, town: await townState(ok.guild, user.id) });
    }
    return send(res, 404, { error: 'not found' });
  }
  // ----- v1.3: hanging out in the Activity (study tables, café parties, draw & guess) -----
  if (url.pathname.startsWith('/api/hangout/')) {
    const H = require('./lib/hangout'); const gid = ok.guild.id; const uid = user.id;
    const names = async (ids) => Object.fromEntries(await Promise.all([...new Set(ids)].map(async (id) => [id, (await ok.guild.members.fetch(id).catch(() => null))?.displayName ?? 'someone'])));
    const hstate = async () => {
      const st = await H.studyState(gid, uid); const p = H.party(gid); const g = H.gameView(gid, uid);
      const nm = await names([...st.tables.map((t) => t.user), ...(g ? [g.drawer, g.winner].filter(Boolean) : [])]);
      return { study: st.tables.map((t) => ({ ...t, name: nm[t.user] })), party: p ? { until: p.until } : null,
        game: g ? { ...g, drawerName: nm[g.drawer], winnerName: g.winner ? nm[g.winner] : null } : null, me: uid };
    };
    const ret = async (r) => (r.error ? send(res, 409, r) : send(res, 200, { ...r, state: await hstate() }));
    if (url.pathname === '/api/hangout/state') return send(res, 200, await hstate());
    if (req.method !== 'POST') return send(res, 404, { error: 'not found' });
    if (url.pathname === '/api/hangout/study') return ret(await H.studyStart(gid, uid, body.minutes));
    if (url.pathname === '/api/hangout/studydone') return ret(await H.studyDone(gid, uid));
    if (url.pathname === '/api/hangout/buffet') return ret(await H.buffet(gid, uid));
    if (url.pathname === '/api/hangout/round') {
      const g = H.game(gid);
      if (g && !g.winner && Date.now() < g.started + H.ROUND_MS) return send(res, 409, { error: 'A round is still going!' });
      H.newRound(gid, uid); return ret({ ok: true });
    }
    if (url.pathname === '/api/hangout/draw') return ret(H.draw(gid, uid, body.strokes));
    if (url.pathname === '/api/hangout/guess') return ret(await H.guess(gid, uid, ok.m.displayName, body.text));
    return send(res, 404, { error: 'not found' });
  }
  // ----- v1.3: the Airi world in the Activity (global order board, home café, latte art, world road and season) -----
  if (url.pathname.startsWith('/api/world/')) {
    const W = require('./lib/worldroad'); const S = require('./lib/seasons'); const L = require('./lib/licence'); const { ITEM } = require('./lib/cafe');
    const worldState = async () => {
      const open = await require('./lib/board').open(10);
      const cafes = new Map();
      for (const o of open) if (!cafes.has(o.guild_id)) cafes.set(o.guild_id, (await getCafe(o.guild_id)).name);
      const r = await W.get(); const m = await S.mine(user.id); const st = await L.state(client, user.id);
      const mine = (await query("SELECT id, item FROM orders WHERE barista_id = $1 AND status = 'brewing' AND global_at IS NOT NULL", [user.id])).rows;
      return {
        board: open.map((o) => ({ id: o.id, name: ITEM[o.item]?.name ?? o.item, emoji: (ITEM[o.item]?.uni ?? ITEM[o.item]?.emoji ?? '☕'), cafe: cafes.get(o.guild_id), since: new Date(o.global_at).getTime() })),
        brewing: mine.map((o) => o.id),
        licence: st.ok ? L.label(st.licence) : null, why: st.ok ? null : L.WHY[st.why].replace(/\*\*/g, ''),
        road: { level: r.level, season: r.seasonName, line: W.line(r.parts), pct: Math.round(r.parts.reduce((a, p) => a + Math.min(1, p.have / p.need), 0) / r.parts.length * 100), boss: W.isBoss(r.level) },
        season: { name: m.season.name, tier: m.tier, of: S.TIERS, into: m.into, per: S.PER_TIER, unclaimed: m.tier - m.claimed },
        home: Boolean(await require('./lib/home').get(user.id)), me: user.id,
        artToday: (await query("SELECT 1 FROM player_stats WHERE user_id = $1 AND stat = 'art_game_' || CURRENT_DATE::text", [user.id])).rowCount > 0,
      };
    };
    if (url.pathname === '/api/world/state') return send(res, 200, await worldState());
    if (url.pathname === '/api/world/claim' && req.method === 'POST') {
      const r = await require('./commands/cafe/order').apiClaim(client, ok.guild, ok.m, Number(body.id));
      if (r.error) return send(res, 409, { error: r.error });
      return send(res, 200, { ok: true, steps: r.steps, patterns: r.patterns, limit: r.limit, order: r.order.id, world: await worldState() });
    }
    if (url.pathname === '/api/world/step' && req.method === 'POST') {
      const r = await require('./commands/cafe/order').apiStep(client, ok.guild, user.id, Number(body.id), String(body.step ?? ''), body.art ? String(body.art) : null);
      if (r.error) return send(res, 409, { error: r.error });
      return send(res, 200, { ok: true, result: r, world: await worldState() });
    }
    if (url.pathname === '/api/world/practice' && req.method === 'POST') return send(res, 200, await require('./commands/cafe/academy').apiPractice(user.id)); // v1.3 #82
    if (url.pathname === '/api/world/pstep' && req.method === 'POST') {
      const r = await require('./commands/cafe/academy').apiPracticeStep(user.id, String(body.step ?? ''));
      return send(res, r.error ? 409 : 200, r);
    }
    if (url.pathname === '/api/world/home' && req.method === 'POST') {
      await require('./lib/home').open(user.id, `${ok.m.displayName}'s home café`);
      return send(res, 200, { ok: true, world: await worldState() });
    }
    if (url.pathname === '/api/world/art' && req.method === 'POST') {
      // the latte art game: a small thank-you once a day for a good pour (the score is the player's own drawing)
      const score = Math.max(0, Math.min(1, Number(body.score) || 0));
      { const d = new Date(); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); // the weekly Latte Art Contest (#66): best pour of the week
        await query(`INSERT INTO player_stats (user_id, stat, n) VALUES ($1, 'art_best_' || $2, $3) ON CONFLICT (user_id, stat) DO UPDATE SET n = GREATEST(player_stats.n, $3)`, [user.id, d.toISOString().slice(0, 10), Math.round(score * 100)]).catch(() => {}); }
      let reward = 0;
      if (score >= 0.6) {
        const first = (await query("INSERT INTO player_stats (user_id, stat, n) VALUES ($1, 'art_game_' || CURRENT_DATE::text, 1) ON CONFLICT DO NOTHING RETURNING 1", [user.id])).rowCount;
        if (first) {
          reward = score >= 0.85 ? 15 : 10;
          await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ('0', $1, $2) ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $2`, [user.id, reward]);
          S.add(user.id, 'art', 3).catch(() => {});
        }
      }
      return send(res, 200, { ok: true, reward, text: score >= 0.85 ? 'A perfect pour! ⭐' : score >= 0.6 ? 'Lovely latte art! 🎨' : 'Almost! Try again 🤍' });
    }
    return send(res, 404, { error: 'not found' });
  }
  if (url.pathname === '/api/menu') return send(res, 200, { items: menu(ok.guild.id) });
  if (url.pathname === '/api/order' && req.method === 'POST') {
    const r = await require('./commands/cafe/order').place(client, ok.guild, user.id, { item: String(body.item ?? '') });
    if (!r.ok) return send(res, 409, { error: plain(r.text) });
    return send(res, 200, { ok: true, text: plain(r.text).split('\n').filter((l) => !/credits left/.test(l)).join('\n'), ...(await board(ok.guild, await getCafe(ok.guild.id), user.id)) });
  }
  if (url.pathname === '/api/sit' && req.method === 'POST') {
    const r = await seats.sit(ok.guild.id, user.id, { seat: String(body.seat ?? '') });
    if (r.ok) { counter.get(ok.guild.id)?.delete(user.id); outside.get(ok.guild.id)?.delete(user.id); } // sitting down: out from behind the counter or in from the town
    if (!r.ok) return send(res, 409, { error: r.why });
    require('./commands/cafe/table').joined(client, ok.guild.id, user.id, r).catch(() => {});
    return send(res, 200, { ok: true, area: r.area.name, ...(await state(ok.guild, user.id)) });
  }
  if (url.pathname === '/api/emote' && req.method === 'POST') {
    if (!EMOTES.includes(body.e)) return send(res, 400, { error: 'unknown emote' });
    const k = `${ok.guild.id}:${user.id}`; const last = emotes.get(k);
    if (last && Date.now() - last.at < 2000) return send(res, 429, { error: 'Slow down a little ☕' });
    emotes.set(k, { e: body.e, at: Date.now() });
    if (emotes.size > 5000) for (const [key, v] of emotes) if (Date.now() - v.at > 60e3) emotes.delete(key);
    return send(res, 200, { ok: true, ...(await state(ok.guild, user.id)) });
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
      if (url.pathname === '/overlay') return send(res, 200, require('./lib/overlay').PAGE, 'text/html; charset=utf-8'); // v1.3 streamer mode
      if (url.pathname === '/overlay/data') { const d = await require('./lib/overlay').data(url.searchParams.get('guild'), url.searchParams.get('key')); return d ? send(res, 200, d) : send(res, 404, { error: 'off' }); }
      if (url.pathname === '/topgg' && req.method === 'POST') return await require('./lib/topgg').webhook(req, res, { send, client });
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
