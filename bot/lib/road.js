// The Café Road (v1.2): one road per server, climbed together and never reset.
// 30 chapters in 10 places, 10 levels each (300). A level is a server goal made of 2–3 parts that need different
// kinds of players (baristas, guests, suppliers, critics, hosts, builders). Progress comes from normal play: every
// goals.bump() and the new town actions call track(). Sizes scale with how many people play here.
// Stars (1–3) by how quickly a level is finished. Every 10th level is a boss, every 3rd/7th a story stop.
const { query } = require('../db');
const { WORLD } = require('./world'); // v1.3: players, pets, badges… are global

const PLACES = [
  { key: 'kiosk', name: 'Little Kiosk', emoji: '🏪', chapters: ['The Little Kiosk', 'Town Square', 'Bakery Street'], title: 'Kiosk Keepers' },
  { key: 'river', name: 'Riverside Terrace', emoji: '🌊', chapters: ['Riverside Terrace', 'The Old Mill', 'Lantern Bridge'], title: 'River Brewers', regular: 'finn' },
  { key: 'sakura', name: 'Sakura Garden', emoji: '🌸', chapters: ['Sakura Garden', 'The Tea House', 'Koi Pond'], title: 'Blossom Baristas', regular: 'hana' },
  { key: 'sea', name: 'Seaside Pier', emoji: '⚓', chapters: ['Seaside Pier', 'The Lighthouse', 'Shell Beach'], title: 'Pier Pourers', regular: 'marisol' },
  { key: 'maple', name: 'Maple Woods', emoji: '🍁', chapters: ['Maple Woods', 'The Cabin', 'Harvest Fair'], title: 'Woodland Roasters' },
  { key: 'snow', name: 'Snowy Lodge', emoji: '🏔️', chapters: ['Snowy Lodge', 'The Ice Rink', 'Mountain Train'], title: 'Lodge Legends' },
  { key: 'night', name: 'Night Market', emoji: '🏮', chapters: ['Night Market', 'Star Tower', 'Firefly Field'], title: 'Lantern Keepers' },
  { key: 'station', name: 'Grand Station', emoji: '🚂', chapters: ['Grand Station', 'The Travelling Café', 'City Rooftops'], title: 'Grand Travellers' },
  { key: 'castle', name: 'Old Castle', emoji: '🏰', chapters: ['Old Castle', 'The Library', 'Clock Tower'], title: 'Castle Cafékeepers' },
  { key: 'sky', name: 'Sky Café', emoji: '☁️', chapters: ['Sky Café', 'Cloud Gardens', 'The Last Cup'], title: 'Sky Baristas' },
];
const LEVELS = 300;
const PER_CHAPTER = 10;

// What a goal part can be. ev: which tracked events count · base: size for a small server · role: who it's for
const KINDS = {
  serve:    { label: 'serve drinks', emoji: '🫖', ev: ['brew', 'perfect'], base: 6, role: 'barista' },
  perfect:  { label: 'perfect brews', emoji: '⭐', ev: ['perfect'], base: 3, role: 'barista' },
  art:      { label: 'drinks with latte art', emoji: '🎨', ev: ['art'], base: 3, role: 'barista' },
  order:    { label: 'orders from guests', emoji: '☕', ev: ['order'], base: 6, role: 'guest' },
  bake:     { label: 'batches baked', emoji: '🥐', ev: ['bake'], base: 1, role: 'barista' },
  regular:  { label: 'regulars served', emoji: '🪑', ev: ['regular'], base: 2, role: 'host' },
  talk:     { label: 'chats with regulars', emoji: '💬', ev: ['talk'], base: 2, role: 'host' },
  review:   { label: 'drink reviews', emoji: '📝', ev: ['review'], base: 2, role: 'critic' },
  lab:      { label: 'lab experiments', emoji: '🧪', ev: ['lab'], base: 2, role: 'barista' },
  material: { label: 'supplies brought to town', emoji: '🧱', ev: ['material'], base: 12, role: 'supplier' },
  errand:   { label: 'errands run', emoji: '🧺', ev: ['errand'], base: 3, role: 'supplier' },
  build:    { label: 'helps on a building', emoji: '🔨', ev: ['build'], base: 2, role: 'decorator' },
  pet:      { label: 'pet cuddles & walks', emoji: '🐾', ev: ['pet'], base: 2, role: 'guest' },
  guestbook:{ label: 'guest book notes', emoji: '📖', ev: ['guestbook'], base: 1, role: 'host' },
  solo:     { label: 'solo shifts', emoji: '🧑‍🍳', ev: ['solo'], base: 1, role: 'barista' },
};
// Which role an event trains (roles are earned by playing, anyone can do any of them)
const ROLE_OF = {
  brew: 'barista', perfect: 'barista', art: 'barista', bake: 'barista', lab: 'barista', solo: 'barista',
  material: 'supplier', errand: 'supplier', review: 'critic', talk: 'host', regular: 'host', guestbook: 'host', treat: 'host',
  build: 'decorator', decor: 'decorator',
};
const ROLES = {
  barista:   { emoji: '🫖', name: 'Barista', titles: ['Apron On', 'Brewer', 'Barista', 'Head Barista', 'Coffee Legend'] },
  supplier:  { emoji: '🧺', name: 'Supplier', titles: ['Errand Runner', 'Market Regular', 'Supplier', 'Quartermaster', 'Town Provider'] },
  critic:    { emoji: '📝', name: 'Critic', titles: ['Taster', 'Reviewer', 'Critic', 'Gazette Columnist', 'Grand Critic'] },
  host:      { emoji: '💬', name: 'Host', titles: ['Friendly Face', 'Greeter', 'Host', 'Heart of the Café', 'Everyone\'s Friend'] },
  decorator: { emoji: '🔨', name: 'Builder', titles: ['Helping Hand', 'Carpenter', 'Builder', 'Master Builder', 'Town Architect'] },
};
const TITLE_AT = [5, 30, 100, 300, 800];
const titleOf = (role, xp) => { let t = null; TITLE_AT.forEach((n, i) => { if (xp >= n) t = ROLES[role].titles[i]; }); return t; };

// Boss levels (every 10th): three parts, bigger, with a name
const BOSSES = [
  { key: 'rush', name: 'Rush Hour', emoji: '🔥', about: 'the whole town wants coffee at once', parts: ['serve', 'order', 'perfect'] },
  { key: 'storm', name: 'The Storm', emoji: '⛈️', about: 'a storm is coming: fix up the town before it hits', parts: ['material', 'build', 'errand'] },
  { key: 'critic', name: 'The Food Critic', emoji: '🧐', about: 'a famous critic visits: impress them', parts: ['perfect', 'art', 'review'] },
];
const bossOf = (lv) => BOSSES[(Math.floor(lv / 10) - 1) % BOSSES.length];
const isBoss = (lv) => lv % 10 === 0;
const isStory = (lv) => !isBoss(lv) && (lv % 10 === 3 || lv % 10 === 7);

// Plots for the town open on the road
const PLOT_AT = { 5: 1, 9: 2, 14: 3, 20: 4 };
// Every 5th level (not a plot or boss level) unlocks something, in turn
const UNLOCKS = [
  { type: 'pattern', key: 'star', name: 'star latte art', emoji: '🌟' },
  { type: 'recipe', key: 'honeycomb', name: 'Honeycomb Latte', emoji: '🍯' },
  { type: 'decor', key: 'lanterns', name: 'string lanterns for the town', emoji: '🏮' },
  { type: 'errand', key: 'bricks', name: 'the quarry errand', emoji: '🪨' },
  { type: 'pattern', key: 'rosetta', name: 'rosetta latte art', emoji: '🌹' },
  { type: 'recipe', key: 'riverfog', name: 'River Fog Tea', emoji: '🌫️' },
  { type: 'decor', key: 'benches', name: 'benches by the street', emoji: '🪑' },
  { type: 'pattern', key: 'cat', name: 'cat latte art', emoji: '🐱' },
  { type: 'recipe', key: 'sakuracloud', name: 'Sakura Cloud Latte', emoji: '🌸' },
  { type: 'decor', key: 'flowerbeds', name: 'flower beds', emoji: '🌷' },
  { type: 'pattern', key: 'wave', name: 'wave latte art', emoji: '🌊' },
  { type: 'recipe', key: 'seasalt', name: 'Sea Salt Caramel', emoji: '🧂' },
  { type: 'decor', key: 'fountain', name: 'a fountain on the square', emoji: '⛲' },
  { type: 'pattern', key: 'maple', name: 'maple leaf latte art', emoji: '🍁' },
  { type: 'recipe', key: 'maplepecan', name: 'Maple Pecan Latte', emoji: '🍁' },
  { type: 'decor', key: 'signpost', name: 'a town signpost', emoji: '🪧' },
  { type: 'pattern', key: 'snowflake', name: 'snowflake latte art', emoji: '❄️' },
  { type: 'recipe', key: 'lodgecocoa', name: 'Lodge Cocoa', emoji: '🏔️' },
  { type: 'decor', key: 'treelights', name: 'lights in the trees', emoji: '✨' },
  { type: 'pattern', key: 'moon', name: 'moon latte art', emoji: '🌙' },
  { type: 'recipe', key: 'stardust', name: 'Stardust Mocha', emoji: '🌌' },
  { type: 'decor', key: 'clock', name: 'a street clock', emoji: '🕰️' },
  { type: 'pattern', key: 'train', name: 'little train latte art', emoji: '🚂' },
  { type: 'recipe', key: 'stationbrew', name: 'Platform Nine Brew', emoji: '🚉' },
  { type: 'decor', key: 'banners', name: 'town banners', emoji: '🎏' },
  { type: 'pattern', key: 'crown', name: 'crown latte art', emoji: '👑' },
  { type: 'recipe', key: 'royalearl', name: 'Royal Earl Grey', emoji: '🏰' },
  { type: 'decor', key: 'statue', name: 'a statue of Airi', emoji: '🗽' },
  { type: 'pattern', key: 'cloud', name: 'cloud latte art', emoji: '☁️' },
];
function unlockAt(lv) {
  if (lv % 5 || isBoss(lv) || PLOT_AT[lv]) return null;
  const n = [...Array(lv).keys()].map((i) => i + 1).filter((x) => !(x % 5) && !isBoss(x) && !PLOT_AT[x]).indexOf(lv);
  return n >= 0 && n < UNLOCKS.length ? UNLOCKS[n] : null;
}

// Levels and chapters
const chapterOf = (lv) => Math.floor((lv - 1) / PER_CHAPTER) + 1;
const placeOf = (lv) => PLACES[Math.floor((chapterOf(lv) - 1) / 3)];
const chapterName = (ch) => PLACES[Math.floor((ch - 1) / 3)].chapters[(ch - 1) % 3];

// A small seeded random, so every server's road is the same shape (only the sizes differ)
function rng(seed) { let s = seed * 9301 + 49297; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }

// The parts of a level. scale: how many people play here (1 for a small café, up to 5)
function goalFor(lv, scale = 1) {
  const ch = chapterOf(lv);
  const grow = 1 + (ch - 1) * 0.06;
  const size = (k, x = 1) => Math.max(1, Math.round(KINDS[k].base * scale * grow * x));
  if (isBoss(lv)) return bossOf(lv).parts.map((k) => ({ k, have: 0, need: size(k, 1.8) }));
  const r = rng(lv);
  // what's possible this early: the town only matters once the first plot is open (level 5)
  const pool = ['serve', 'order', 'perfect', 'art', 'regular', 'talk', 'review', 'errand', 'material', 'bake', 'lab', 'pet', 'guestbook', 'solo'];
  if (lv > 5) pool.push('build', 'build');
  if (lv <= 2) return [{ k: 'order', have: 0, need: size('order', 0.5) }, { k: 'serve', have: 0, need: size('serve', 0.5) }];
  const first = isStory(lv) ? (r() < 0.5 ? 'regular' : 'talk') : ['serve', 'order', 'perfect', 'art'][Math.floor(r() * 4)];
  let second = first;
  // the second part is for a different kind of player than the first
  for (let i = 0; i < 20 && (second === first || KINDS[second].role === KINDS[first].role); i += 1) second = pool[Math.floor(r() * pool.length)];
  return [{ k: first, have: 0, need: size(first) }, { k: second, have: 0, need: size(second) }];
}

// How many people play here: everyone who ordered, brewed or ran an errand in the last 7 days
async function activeFor(gid) {
  const r = await query(`SELECT count(DISTINCT u)::int AS n FROM (
      SELECT user_id AS u FROM orders WHERE guild_id = $1 AND npc IS NULL AND created_at > now() - interval '7 days'
      UNION SELECT barista_id FROM orders WHERE guild_id = $1 AND barista_id IS NOT NULL AND created_at > now() - interval '7 days'
      UNION SELECT user_id FROM road_help WHERE guild_id = $1 AND level >= (SELECT level - 3 FROM road WHERE guild_id = $1)) t`, [gid]).catch(() => ({ rows: [{ n: 1 }] }));
  return r.rows[0]?.n ?? 1;
}
async function scaleFor(gid) {
  const n = await activeFor(gid);
  return Math.max(1, Math.min(5, 0.7 + n * 0.15));
}

// Stars: how quickly. par grows a little each chapter; bosses get double
function starsFor(lv, ms) {
  const par = (30 + chapterOf(lv)) * 3600e3 * (isBoss(lv) ? 2 : 1);
  return ms <= par ? 3 : ms <= par * 2 ? 2 : 1;
}

// ---------- state ----------
const unlockCache = new Map(); // guild -> Set of unlock keys (patterns, recipes, decor, errands, buildings…)
async function loadUnlocks() {
  const r = await query("SELECT guild_id, unlocks FROM cafes WHERE unlocks <> '[]'::jsonb").catch(() => ({ rows: [] }));
  for (const row of r.rows) unlockCache.set(row.guild_id, new Set(row.unlocks));
}
const unlocked = (gid, key) => unlockCache.get(gid)?.has(key) ?? false;
async function addUnlock(gid, key) {
  const set = unlockCache.get(gid) ?? new Set();
  set.add(key); unlockCache.set(gid, set);
  await query('UPDATE cafes SET unlocks = (SELECT to_jsonb(array_agg(DISTINCT x)) FROM jsonb_array_elements_text(unlocks || to_jsonb($2::text)) x) WHERE guild_id = $1', [gid, key]);
}

async function get(gid) {
  let row = (await query('SELECT * FROM road WHERE guild_id = $1', [gid])).rows[0];
  if (row) return row;
  const parts = goalFor(1, await scaleFor(gid));
  await query('INSERT INTO road (guild_id, level, parts) VALUES ($1, 1, $2) ON CONFLICT (guild_id) DO NOTHING', [gid, JSON.stringify(parts)]);
  row = (await query('SELECT * FROM road WHERE guild_id = $1', [gid])).rows[0];
  await headStart(gid).catch((e) => console.warn('[road] head start', e.message));
  return (await query('SELECT * FROM road WHERE guild_id = $1', [gid])).rows[0] ?? row;
}

// Older cafés: the first levels they've clearly done already are ticked (2 stars, no rewards to hand out twice)
async function headStart(gid) {
  const r = (await query(`SELECT count(*) FILTER (WHERE status = 'served')::int AS served, count(DISTINCT user_id) FILTER (WHERE npc IS NULL)::int AS guests
    FROM orders WHERE guild_id = $1`, [gid])).rows[0];
  let lv = 1;
  if (r.served >= 25 && r.guests >= 2) lv = 3;
  if (r.served >= 100 && r.guests >= 4) lv = 5;
  if (lv === 1) return;
  const stars = {}; for (let i = 1; i < lv; i += 1) stars[i] = 2;
  for (let i = 1; i < lv; i += 1) { const u = unlockAt(i); if (u) await addUnlock(gid, `${u.type}:${u.key}`); }
  if (lv >= 5) await require('./town').openPlot(null, gid, 1, { quiet: true }).catch(() => {});
  await query('UPDATE road SET level = $2, stars = $3, parts = $4, started_at = now() WHERE guild_id = $1 AND level = 1',
    [gid, lv, JSON.stringify(stars), JSON.stringify(goalFor(lv, await scaleFor(gid)))]);
}

// One change per server at a time
const locks = new Map();
function locked(gid, fn) {
  const prev = locks.get(gid) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  locks.set(gid, next.catch(() => {}));
  return next;
}

let clientRef = null;
// Called for every bit of play (goals.bump and the town). n = how many
async function track(gid, uid, ev, n = 1) {
  if (!gid || !uid || String(uid).startsWith('npc:') || n <= 0) return null;
  // v1.3: everything also moves the World Road and earns season points, in every server
  require('./worldroad').track(gid, uid, ev, n).catch((e) => console.warn('[worldroad]', e.message));
  require('./seasons').add(uid, ev, n).catch((e) => console.warn('[seasons]', e.message));
  const rel = require('./release');
  if (!(await rel.isOn(gid))) return null;
  // roles train on everything
  const role = ROLE_OF[ev];
  if (role) {
    query(`INSERT INTO roles_xp (guild_id, user_id, role, xp) VALUES ($1, $2, $3, $4)
      ON CONFLICT (guild_id, user_id, role) DO UPDATE SET xp = roles_xp.xp + $4 RETURNING xp`, [WORLD, uid, role, n])
      .then((r) => { const xp = r.rows[0].xp; if (TITLE_AT.some((t) => xp - n < t && xp >= t)) announceTitle(gid, uid, role, xp).catch(() => {}); }).catch(() => {});
  }
  // small material drops from normal play (everyone gathers for the town)
  const drop = { brew: 0.25, perfect: 0.35, order: 0.2, talk: 0.3, review: 0.3, regular: 0.3, bake: 0.5, lab: 0.2 }[ev];
  if (drop && Math.random() < drop) require('./town').giveMaterial(gid, uid, null, 1).catch(() => {});
  const cafe = (await query('SELECT barista_role FROM cafes WHERE guild_id = $1 AND is_open', [gid])).rows[0];
  if (!cafe) return null;
  // a café without a barista role: Airi brews everything, so guests' orders count for "serve drinks" too
  const evs = ev === 'order' && !cafe.barista_role ? ['order', 'brew'] : [ev];
  return locked(gid, async () => {
    const row = await get(gid);
    if (row.level > LEVELS) return null;
    if (row.level > PER_CHAPTER && (await require('./cafe').getCafe(gid)).popup) return null; // v1.3: pop-up cafés climb chapter 1
    const parts = row.parts;
    let moved = false;
    for (const p of parts) {
      if (KINDS[p.k]?.ev.some((e) => evs.includes(e)) && p.have < p.need) { p.have = Math.min(p.need, p.have + n); moved = true; }
    }
    if (!moved) return null;
    await query(`INSERT INTO road_help (guild_id, level, user_id, amount) VALUES ($1, $2, $3, $4)
      ON CONFLICT (guild_id, level, user_id) DO UPDATE SET amount = road_help.amount + $4`, [gid, row.level, uid, n]);
    if (parts.some((p) => p.have < p.need)) {
      await query('UPDATE road SET parts = $2 WHERE guild_id = $1', [gid, JSON.stringify(parts)]);
      return { level: row.level, parts };
    }
    return complete(gid, row, parts);
  });
}

// A level is done: stars, rewards, the next level, a short post in café news
async function complete(gid, row, parts) {
  const lv = row.level;
  const st = starsFor(lv, Date.now() - new Date(row.started_at).getTime());
  const stars = { ...row.stars, [lv]: Math.max(st, row.stars?.[lv] ?? 0) };
  const next = lv + 1;
  const nextParts = next <= LEVELS ? goalFor(next, await scaleFor(gid)) : [];
  await query('UPDATE road SET level = $2, parts = $3, stars = $4, started_at = now() WHERE guild_id = $1 AND level = $5',
    [gid, next, JSON.stringify(nextParts), JSON.stringify(stars), lv]);
  const helpers = (await query('SELECT user_id, amount FROM road_help WHERE guild_id = $1 AND level = $2 ORDER BY amount DESC', [gid, lv])).rows;
  const pay = (isBoss(lv) ? 60 : 15) + st * 5;
  for (const h of helpers) require('./achieve').bump(h.user_id, 'road', 1).catch(() => {});
  for (const [i, h] of helpers.entries()) {
    await query(`INSERT INTO wallets (guild_id, user_id, credits, xp) VALUES ($1, $2, $3, $4)
      ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $3, xp = wallets.xp + $4`, [WORLD, h.user_id, pay + (i === 0 ? 20 : 0), 10]);
  }
  const gifts = await rewards(gid, lv, st, helpers);
  const lines = [
    `🗺️ **Café Road · level ${lv} done!** ${'⭐'.repeat(st)}${isBoss(lv) ? ` · ${bossOf(lv).emoji} ${bossOf(lv).name} beaten` : ''}`,
    `-# thanks ${helpers.slice(0, 6).map((h) => `<@${h.user_id}>`).join(' ')}${helpers.length > 6 ? ` and ${helpers.length - 6} more` : ''} · +${pay} credits each${helpers[0] ? ` · top helper <@${helpers[0].user_id}> +20` : ''}`,
    ...gifts,
    next <= LEVELS ? `-# next · level ${next}: ${partsLine(nextParts)}` : '-# 🛤️ The road continues soon…',
  ];
  const msg = { content: lines.join('\n'), allowedMentions: { parse: [] } };
  if (lv % PER_CHAPTER === 0 || isBoss(lv)) {
    const pic = await require('./roadmap').file(gid).catch(() => null);
    if (pic) msg.files = [pic];
  }
  if (clientRef) require('./cafelog').log(clientRef, gid, msg).catch(() => {});
  return { level: lv, done: true, stars: st };
}

// What a finished level gives the café. Returns lines for the post.
async function rewards(gid, lv, st, helpers) {
  const out = [];
  const town = require('./town');
  if (PLOT_AT[lv]) {
    await town.openPlot(clientRef, gid, PLOT_AT[lv]).catch((e) => console.warn('[road] plot', e.message));
    out.push(`-# 🏡 **A new plot opened in town!** Vote for what to build in **/town**`);
  }
  const u = unlockAt(lv);
  if (u) {
    await addUnlock(gid, `${u.type}:${u.key}`);
    const how = { pattern: 'a new pattern at the latte art step', recipe: 'on the menu now', decor: 'see it in /town', errand: 'in /errand' }[u.type];
    out.push(`-# ${u.emoji} **Unlocked: ${u.name}** · ${how}`);
  }
  if (isBoss(lv)) {
    if (st === 3) {
      const b = await town.freeUpgrade(gid).catch(() => null);
      out.push(b ? `-# 🎁 three stars: **free upgrade!** The ${b.name} is now level ${b.level}` : '-# 🎁 three stars: a free crate of materials for everyone who helped');
      if (!b) for (const h of helpers) await town.giveMaterial(gid, h.user_id, null, 5).catch(() => {});
    } else {
      for (const h of helpers) await town.giveMaterial(gid, h.user_id, null, 3).catch(() => {});
      out.push('-# 🧱 a crate of materials for everyone who helped');
    }
  }
  if (lv % PER_CHAPTER === 0) {
    const ch = chapterOf(lv);
    const badge = `road_${ch}`;
    const who = (await query('SELECT DISTINCT user_id FROM road_help WHERE guild_id = $1 AND level BETWEEN $2 AND $3', [gid, lv - 9, lv])).rows;
    for (const h of who) await require('./badges').award(gid, h.user_id, badge).catch(() => {});
    out.push(`-# 📜 **Chapter ${ch} · ${chapterName(ch)} complete!** ${who.length} helper${who.length === 1 ? '' : 's'} got the chapter badge`);
    if (ch % 3 === 0 && ch < 30) {
      const place = PLACES[ch / 3];
      const old = PLACES[ch / 3 - 1];
      await query('UPDATE road SET titles = titles || to_jsonb($2::text) WHERE guild_id = $1', [gid, old.title]);
      out.push(`-# ${place.emoji} **The road leads on to ${place.name}!** Your café earned the title **${old.title}**`);
      if (place.regular) {
        await addUnlock(gid, `npc:${place.regular}`);
        const n = require('./npcs').NPC[place.regular];
        if (n) out.push(`-# ${n.emoji} **${n.name}** moved into town and will start dropping by`);
      }
    }
  }
  if (isStory(lv)) {
    const s = await storyStop(gid, lv).catch(() => null);
    if (s) out.push(s);
  }
  return out;
}

// Story stops: a regular's story moves on for the whole café (the next line nobody here has read yet)
async function storyStop(gid, lv) {
  const npcs = require('./npcs');
  const keys = npcs.KEYS.filter((k) => !npcs.NPC[k].gate || unlocked(gid, npcs.NPC[k].gate));
  const k = keys[Math.floor(lv / 10 + (lv % 10 === 7 ? 1 : 0)) % keys.length];
  const n = npcs.NPC[k];
  const idx = Math.floor(lv / 20) % n.story.length;
  return `-# 📖 **Story stop · ${n.emoji} ${n.name}:** *${n.story[idx]}*`;
}

const partsLine = (parts) => parts.map((p) => `${KINDS[p.k].emoji} ${p.need} ${KINDS[p.k].label}`).join(' + ');
const progressLine = (parts) => parts.map((p) => `${KINDS[p.k].emoji} ${p.have}/${p.need} ${KINDS[p.k].label}${p.have >= p.need ? ' ✓' : ''}`).join(' · ');
const totalStars = (row) => Object.values(row.stars ?? {}).reduce((a, b) => a + b, 0);

async function announceTitle(gid, uid, role, xp) {
  if (!clientRef) return;
  const t = titleOf(role, xp);
  await require('./cafelog').log(clientRef, gid, { content: `-# ${ROLES[role].emoji} <@${uid}> is now a **${t}** (${ROLES[role].name} road)`, allowedMentions: { parse: [] } });
}

async function rolesOf(gid, uid) {
  const r = await query('SELECT role, xp FROM roles_xp WHERE guild_id = $1 AND user_id = $2', [WORLD, uid]);
  const m = Object.fromEntries(r.rows.map((x) => [x.role, x.xp]));
  return Object.keys(ROLES).map((k) => ({ key: k, ...ROLES[k], xp: m[k] ?? 0, title: titleOf(k, m[k] ?? 0), next: TITLE_AT.find((n) => n > (m[k] ?? 0)) ?? null }));
}

function setClient(c) { clientRef = c; }

module.exports = {
  PLACES, LEVELS, PER_CHAPTER, KINDS, ROLES, ROLE_OF, BOSSES, UNLOCKS, PLOT_AT, TITLE_AT,
  chapterOf, placeOf, chapterName, goalFor, starsFor, isBoss, isStory, bossOf, unlockAt, titleOf,
  get, track, complete, headStart, scaleFor, activeFor, partsLine, progressLine, totalStars, rolesOf,
  unlocked, addUnlock, loadUnlocks, unlockCache, setClient, _client: () => clientRef,
};
