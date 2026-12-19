// v1.3: the Airi community, kept alive by Airi herself.
// - #44 #48 #18 the Plaza digest: every 15 minutes, new Plaza moments go to every HQ's #plaza and to cafés that
//   turned "Plaza in café news" on; new market listings to the main HQ's #market
// - #16 weekly graduation post · #61 member of the week (per café) · #65 barista of the month (by guests' hearts)
// - #66 the weekly hub event in the main HQ, in turn: latte art contest, Speed Brew Championship, Café Trivia, Cozy Night
// - #76 the weekly Airi Gazette, world edition
// - #71 the devlog (owner line "airi devlog …") · #85 #72 founder rewards for inviting Airi to a server that becomes active
const { query } = require('../db');
const { WORLD } = require('./world');

const pay = (uid, n) => query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ($1, $2, $3) ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $3`, [WORLD, uid, n]);
const week = (d = new Date()) => { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
const hq = () => require('./hq');
const send = async (ch, payload) => ch?.send({ allowedMentions: { parse: [] }, ...payload }).catch(() => null);

// ---------- the Plaza digest ----------
async function digest(client) {
  const last = Number((await query("SELECT n FROM player_stats WHERE user_id = 'world' AND stat = 'plaza_digest'")).rows[0]?.n ?? 0);
  const rows = (await query("SELECT * FROM plaza WHERE id > $1 AND NOT COALESCE(hidden, false) ORDER BY id LIMIT 20", [last])).rows;
  if (rows.length) {
    await query(`INSERT INTO player_stats (user_id, stat, n) VALUES ('world', 'plaza_digest', $1) ON CONFLICT (user_id, stat) DO UPDATE SET n = $1`, [rows[rows.length - 1].id]);
    const P = require('./plaza');
    const big = rows.filter((r) => r.kind !== 'post');
    const text = rows.map((r) => `${P.KIND[r.kind] ?? '•'} ${r.text}`).join('\n').slice(0, 1900);
    for (const ch of await hq().allChannels(client, 'plaza')) await send(ch, { content: `🌍 **The Plaza**\n${text}` });
    if (big.length) { // cafés that want the big moments in their news
      const btext = big.map((r) => `${P.KIND[r.kind] ?? '•'} ${r.text}`).join('\n').slice(0, 1800);
      const cafes = (await query('SELECT guild_id FROM cafes WHERE plaza_news AND is_open')).rows;
      for (const c of cafes) await require('./cafelog').log(client, c.guild_id, { content: `🌍 **From the Plaza**\n-# ${btext.replace(/\n/g, '\n-# ')}`, allowedMentions: { parse: [] } }).catch(() => {});
    }
  }
  // new market listings → the main HQ's #market
  const lastM = Number((await query("SELECT n FROM player_stats WHERE user_id = 'world' AND stat = 'market_digest'")).rows[0]?.n ?? 0);
  const ls = (await query("SELECT id, item, price, qty FROM market WHERE id > $1 AND state = 'open' ORDER BY id LIMIT 15", [lastM])).rows;
  if (ls.length) {
    await query(`INSERT INTO player_stats (user_id, stat, n) VALUES ('world', 'market_digest', $1) ON CONFLICT (user_id, stat) DO UPDATE SET n = $1`, [ls[ls.length - 1].id]);
    const C = require('./collect');
    const ch = await hq().mainChannel(client, 'market');
    await send(ch, { content: `🧺 **New on the market**\n${ls.map((l) => `-# ${C.RARITY[C.ITEMS[l.item]?.rarity]?.emoji ?? '•'} ${C.ITEMS[l.item]?.name ?? l.item}${l.qty > 1 ? ` ×${l.qty}` : ''} · ${l.price} credits`).join('\n')}\n-# buy with **/market browse**` });
  }
}

// ---------- weekly ----------
async function graduations(client) {
  const r = (await query("SELECT user_id, number FROM licences WHERE issued_at > now() - interval '7 days' ORDER BY number")).rows;
  if (!r.length) return;
  const names = [];
  for (const x of r.slice(0, 25)) { const u = await client.users.fetch(x.user_id).catch(() => null); names.push(`${u?.globalName ?? u?.username ?? 'someone'} (#${String(x.number).padStart(4, '0')})`); }
  await require('./plaza').add('graduate', `${r.length} new barista${r.length === 1 ? '' : 's'} graduated this week: ${names.join(', ')}${r.length > 25 ? '…' : ''}`);
  await send(await hq().mainChannel(client, 'academy'), { content: `🎓 **This week's graduates**\n-# ${names.join(' · ')}\n-# welcome to the order board, and thank you to every mentor ☕` });
}
async function memberOfWeek(client) {
  const cafes = (await query("SELECT guild_id FROM cafes WHERE is_open AND NOT COALESCE(popup, false)")).rows;
  for (const { guild_id: gid } of cafes) {
    const top = (await query(`SELECT u, sum(n)::int AS n FROM (
        SELECT user_id AS u, count(*) AS n FROM orders WHERE guild_id = $1 AND status = 'served' AND npc IS NULL AND served_at > now() - interval '7 days' GROUP BY 1
        UNION ALL SELECT barista_id AS u, 2 * count(*) FROM orders WHERE guild_id = $1 AND status = 'served' AND served_at > now() - interval '7 days' AND barista_id IS NOT NULL GROUP BY 1
      ) x WHERE u NOT IN ('airi', 'deleted') AND u NOT LIKE 'npc:%' GROUP BY u ORDER BY n DESC LIMIT 1`, [gid]).catch(() => ({ rows: [] }))).rows[0];
    if (!top || top.n < 5) continue;
    await pay(top.u, 30);
    await require('./achieve').award(top.u, 'member_week').catch(() => {});
    await require('./cafelog').log(client, gid, { content: `🌼 **Member of the week: <@${top.u}>!**\n-# the heart of the café this week · +30 credits from Airi · thank you`, allowedMentions: { parse: [] } }).catch(() => {});
    const u = await client.users.fetch(top.u).catch(() => null); const cafe = await require('./cafe').getCafe(gid);
    await require('./plaza').add('event', `${u?.globalName ?? u?.username ?? 'someone'} is the member of the week at ${cafe.name ?? 'a café'}`, { guildId: gid }).catch(() => {});
  }
}

// #66: the weekly hub event in the main HQ (results each Sunday)
const HUB = [
  { key: 'art', name: 'Latte Art Contest', emoji: '🎨', about: 'the best latte art pour in the Activity (World → Latte art) this week wins' },
  { key: 'speed', name: 'Speed Brew Championship', emoji: '⚡', about: 'the most perfect brews from the global board this week wins' },
  { key: 'trivia', name: 'Café Trivia', emoji: '❓', about: 'the most trivia wins this week (/trivia) wins' },
  { key: 'cozy', name: 'Cozy Night', emoji: '🌙', about: 'a café party in the main HQ on Saturday evening: everyone welcome, a buffet for all' },
];
const hubNow = (d = new Date()) => HUB[Math.floor(new Date(week(d)).getTime() / (7 * 86400e3)) % HUB.length];
async function hubStart(client) {
  const h = hubNow();
  await send(await hq().mainChannel(client, 'events'), { content: `${h.emoji} **This week's hub event: ${h.name}!**\n-# ${h.about} · winners on Sunday get 100 credits and a spot in the Hall of Fame` });
  if (h.key === 'cozy') {
    const main = (await query("SELECT guild_id FROM hqs WHERE status = 'main' LIMIT 1")).rows[0];
    const sat = new Date(`${week()}T20:00:00Z`); sat.setUTCDate(sat.getUTCDate() + 5);
    if (main) await require('./scheduler').schedule('staff.party', sat, { gid: main.guild_id, by: 'airi', minutes: 90 });
  }
}
async function hubResults(client) {
  const h = hubNow(); const from = week();
  let top = null;
  if (h.key === 'art') top = (await query("SELECT user_id AS u, n FROM player_stats WHERE stat = 'art_best_' || $1 ORDER BY n DESC LIMIT 3", [from])).rows;
  if (h.key === 'speed') top = (await query("SELECT barista_id AS u, count(*)::int AS n FROM orders WHERE global_at IS NOT NULL AND quality = 'perfect' AND served_at >= $1 GROUP BY 1 ORDER BY n DESC LIMIT 3", [from])).rows;
  if (h.key === 'trivia') top = (await query("SELECT user_id AS u, n FROM player_stats WHERE stat = 'trivia_' || $1 ORDER BY n DESC LIMIT 3", [from])).rows;
  if (!top?.length) return;
  const names = [];
  for (const [i, t] of top.entries()) { if (i === 0) await pay(t.u, 100); const u = await client.users.fetch(t.u).catch(() => null); names.push(`${['🥇', '🥈', '🥉'][i]} ${u?.globalName ?? u?.username ?? 'someone'}`); }
  await send(await hq().mainChannel(client, 'fame'), { content: `${h.emoji} **${h.name} · winners**\n-# ${names.join(' · ')}` });
  await require('./plaza').add('event', `${h.name} winners: ${names.join(' ')}`).catch(() => {});
}
async function gazette(client) {
  const st = (await query(`SELECT count(*)::int AS cups, count(DISTINCT guild_id)::int AS cafes, count(DISTINCT user_id)::int AS guests FROM orders WHERE status = 'served' AND served_at > now() - interval '7 days'`)).rows[0];
  const W = require('./worldroad'); const r = await W.get();
  const tops = await W.topServers(3);
  const grads = (await query("SELECT count(*)::int AS n FROM licences WHERE issued_at > now() - interval '7 days'")).rows[0].n;
  const lines = [`📰 **The Airi Gazette · world edition**`, `-# ${st.cups} cups in ${st.cafes} cafés for ${st.guests} guests this week · ${grads} new barista${grads === 1 ? '' : 's'}`,
    `-# 🗺️ the World Road is at level ${r.level} (chapter ${W.chapterOf(r.level)})${tops.length ? ` · busiest cafés: ${tops.map((t) => client.guilds.cache.get(t.guild_id)?.name ?? 'a café').join(', ')}` : ''}`,
    `-# 🎪 next week's hub event: ${hubNow(new Date(Date.now() + 7 * 86400e3)).name}`];
  for (const ch of await hq().allChannels(client, 'plaza')) await send(ch, { content: lines.join('\n') });
}

// ---------- monthly ----------
async function baristaOfMonth(client) {
  const m = new Date(); m.setUTCDate(1); m.setUTCMonth(m.getUTCMonth() - 1);
  const key = `hearts_${m.toISOString().slice(0, 7)}`;
  const top = (await query('SELECT user_id, n FROM player_stats WHERE stat = $1 ORDER BY n DESC LIMIT 1', [key])).rows[0];
  if (!top || top.n < 3) return;
  await require('./achieve').award(top.user_id, 'botm').catch(() => {});
  const u = await client.users.fetch(top.user_id).catch(() => null);
  const month = m.toLocaleString('en', { month: 'long', timeZone: 'UTC' });
  await require('./plaza').add('event', `${u?.globalName ?? u?.username ?? 'someone'} is the barista of the month for ${month}, with ${top.n} hearts from guests!`, { userId: top.user_id });
  await send(await hq().mainChannel(client, 'fame'), { content: `💝 **Barista of the month · ${month}: <@${top.user_id}>**\n-# ${top.n} hearts from guests all over the Airi world` });
}

// ---------- founders and ambassadors (#85, #72) ----------
async function onGuildCreate(guild) {
  let inviter = null;
  const logs = await guild.fetchAuditLogs({ type: 28, limit: 5 }).catch(() => null); // 28 = BOT_ADD
  const e = logs?.entries.find((x) => x.target?.id === guild.client.user.id);
  inviter = e?.executor?.id ?? null;
  await query('INSERT INTO guild_inviters (guild_id, user_id) VALUES ($1, $2) ON CONFLICT (guild_id) DO NOTHING', [guild.id, inviter ?? guild.ownerId]).catch(() => {});
}
async function founders(client) {
  const r = (await query(`SELECT i.guild_id, i.user_id FROM guild_inviters i JOIN cafes c ON c.guild_id = i.guild_id
    WHERE NOT i.rewarded AND c.is_open AND NOT COALESCE(c.popup, false)
      AND (SELECT count(*) FROM orders o WHERE o.guild_id = i.guild_id AND o.status = 'served' AND o.served_at > now() - interval '30 days') >= 50`)).rows;
  for (const x of r) {
    await query('UPDATE guild_inviters SET rewarded = true WHERE guild_id = $1', [x.guild_id]);
    await pay(x.user_id, 150);
    await require('./achieve').award(x.user_id, 'inviter').catch(() => {});
    await require('./passport').stamp(`founder:${x.guild_id}`, x.user_id, `Founder · ${client.guilds.cache.get(x.guild_id)?.name ?? 'a café'}`).catch(() => {});
    const n = (await query('SELECT count(*)::int AS n FROM guild_inviters WHERE user_id = $1 AND rewarded', [x.user_id])).rows[0].n;
    if (n >= 3) await require('./achieve').award(x.user_id, 'ambassador').catch(() => {});
    await require('./notes').add(x.user_id, `💌 ${client.guilds.cache.get(x.guild_id)?.name ?? 'A server'} you brought Airi to is a busy café now! +150 credits and a Founder stamp${n >= 3 ? ' · you\'re an 🕊️ Ambassador' : ''}`);
  }
}

async function devlog(client, text, by) {
  await send(await hq().mainChannel(client, 'devlog'), { content: `📓 **Behind the counter**\n${text}\n-# — ${by}` });
  await require('./plaza').add('event', `a new devlog is up in the community server: ${text.split('\n')[0].slice(0, 100)}`).catch(() => {});
}

function setup(client) {
  const sch = require('./scheduler');
  const nextAt = (h, dow = null, dom = null) => { const d = new Date(); d.setUTCHours(h, 0, 0, 0); if (d <= new Date()) d.setUTCDate(d.getUTCDate() + 1); if (dow != null) while (d.getUTCDay() !== dow) d.setUTCDate(d.getUTCDate() + 1); if (dom != null) while (d.getUTCDate() !== dom) d.setUTCDate(d.getUTCDate() + 1); return d; };
  const JOBS = {
    'community.digest': [async (c) => { await digest(c); await founders(c); }, () => new Date(Date.now() + 15 * 60e3)],
    'community.monday': [hubStart, () => nextAt(10, 1)],
    'community.sunday': [async (c) => { await graduations(c); await memberOfWeek(c); await hubResults(c); await gazette(c); await require('./branch').sisterWeek(c); }, () => nextAt(18, 0)],
    'community.month': [baristaOfMonth, () => nextAt(12, null, 1)],
  };
  for (const [k, [fn, next]] of Object.entries(JOBS)) {
    sch.on(k, async (c) => { await fn(c).catch((e) => console.warn(`[${k}]`, e.message)); await sch.schedule(k, next()); });
  }
  client.once('ready', async () => {
    for (const [k, [, next]] of Object.entries(JOBS)) {
      const h = await query('SELECT 1 FROM jobs WHERE kind = $1 AND NOT done LIMIT 1', [k]).catch(() => null);
      if (h && !h.rowCount) await sch.schedule(k, next());
    }
  });
  client.on('guildCreate', (g) => onGuildCreate(g).catch(() => {}));
}

module.exports = { HUB, hubNow, digest, graduations, memberOfWeek, hubStart, hubResults, gazette, baristaOfMonth, onGuildCreate, founders, devlog, setup };
