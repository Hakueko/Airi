// The living café (v1.1): small surprises, the travelling merchant, the mystery customer, the weekly Café Gazette,
// the café league between servers, Airi's story chapters and the weekly mystery.
const { query } = require('../db');
const { WORLD } = require('./world'); // v1.3: players, pets, badges… are global

const pick = (a) => a[Math.floor(Math.random() * a.length)];

// ---------- Surprises (one at a time, short) ----------
const SURPRISES = {
  powercut: { emoji: '🕯️', minutes: 30, start: '🕯️ **The power went out!** Airi lit candles everywhere.', what: 'brewing by candlelight: every order served pays the barista +5 credits', end: '-# 💡 The lights are back. The candles stay, though.' },
  busker: { emoji: '🎻', minutes: 30, start: '🎻 **A busker is playing outside the window.**', what: 'the regulars are in a great mood: their tips are doubled', end: '-# 🎻 The busker packed up and waved goodbye.' },
  crate: { emoji: '🧺', minutes: 0, start: '🧺 **The supplier dropped off a crate by mistake…** and said to keep it!', what: '', end: '' },
};
async function surprise(client, gid, key = null) {
  const { getCafe } = require('./cafe');
  const cafe = await getCafe(gid);
  if (cafe.surprise_until && new Date(cafe.surprise_until) > new Date()) return null;
  const k = key ?? pick(Object.keys(SURPRISES));
  const s = SURPRISES[k];
  const ch = await require('./cafelog').logChannel(client, gid);
  if (!ch) return null;
  if (k === 'crate') {
    const pantry = require('./pantry');
    const ing = pick(Object.keys(pantry.ING));
    const g = pantry.ING[ing];
    await query('INSERT INTO pantry (guild_id, ing, qty, expires_at, source) VALUES ($1, $2, $3, $4, \'gift\')', [gid, ing, g.large[0], new Date(Date.now() + g.days * 86400e3)]);
    await ch.send({ content: `${s.start}\n-# ${g.emoji} ${g.name} ×${g.large[0]} added to the pantry · free`, allowedMentions: { parse: [] } }).catch(() => {});
    return k;
  }
  const until = new Date(Date.now() + s.minutes * 60e3);
  await query('UPDATE cafes SET surprise = $2, surprise_until = $3 WHERE guild_id = $1', [gid, k, until]);
  await require('./scheduler').schedule('living.surpriseEnd', until, { guildId: gid, key: k });
  await ch.send({ content: `${s.start}\n-# ${s.what} · until <t:${Math.floor(until / 1000)}:t>`, allowedMentions: { parse: [] } }).catch(() => {});
  return k;
}
async function surpriseEnd(client, { guildId: gid, key }) {
  await query('UPDATE cafes SET surprise = NULL, surprise_until = NULL WHERE guild_id = $1 AND surprise = $2', [gid, key]);
  const ch = await require('./cafelog').logChannel(client, gid);
  if (SURPRISES[key]?.end) await ch?.send({ content: SURPRISES[key].end, allowedMentions: { parse: [] } }).catch(() => {});
}
async function surpriseNow(gid) {
  const r = (await query('SELECT surprise, surprise_until FROM cafes WHERE guild_id = $1', [gid])).rows[0];
  return r?.surprise && new Date(r.surprise_until) > new Date() ? r.surprise : null;
}

// ---------- The travelling merchant (an hour, three bundles; staff buy with the budget or till) ----------
const BUNDLES = {
  beans: { name: 'Single-origin beans', emoji: '🫘', cost: 30, adds: [['beans', 40, 45]] },
  vanilla: { name: 'Real vanilla pods', emoji: '🌼', cost: 20, adds: [['vanilla', 40, 120]] },
  matcha: { name: 'Ceremonial matcha tin', emoji: '🍵', cost: 25, adds: [['matcha', 20, 90]] },
  berries: { name: 'A crate of berries', emoji: '🍓', cost: 15, adds: [['berries', 18, 6]] },
  chocolate: { name: 'Chocolatier\'s block', emoji: '🍫', cost: 30, adds: [['cocoa', 30, 180], ['whitechoc', 10, 180]] },
  spices: { name: 'Spice market box', emoji: '🫖', cost: 25, adds: [['chai', 20, 120], ['spice', 20, 240]] },
  baking: { name: 'Farmhouse baking box', emoji: '🧺', cost: 25, adds: [['butter', 12, 30], ['eggs', 12, 21], ['flour', 12, 180]] },
};
async function merchant(client, gid) {
  const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
  const { getCafe } = require('./cafe');
  const cafe = await getCafe(gid);
  const ch = cafe.channel_id ? await client.channels.fetch(cafe.channel_id).catch(() => null) : null;
  if (!ch) return null;
  const keys = Object.keys(BUNDLES).sort(() => Math.random() - 0.5).slice(0, 3);
  const until = new Date(Date.now() + 3600e3);
  await query('UPDATE cafes SET merchant_until = $2, merchant_stock = $3 WHERE guild_id = $1', [gid, until, JSON.stringify(keys)]);
  await ch.send({
    content: `🧳 **A travelling merchant set up shop by the door**\n-# rare ingredients that keep longer · baristas can buy with the café budget · leaves <t:${Math.floor(until / 1000)}:R>`,
    components: [new ActionRowBuilder().addComponents(keys.map((k) => new ButtonBuilder().setCustomId(`living:buy:${k}`)
      .setLabel(`${BUNDLES[k].name} · ${BUNDLES[k].cost}`).setEmoji(BUNDLES[k].emoji).setStyle(ButtonStyle.Secondary)))],
    allowedMentions: { parse: [] },
  }).catch(() => {});
  return keys;
}
async function buyBundle(gid, uid, key) {
  const c = (await query('SELECT merchant_until, merchant_stock FROM cafes WHERE guild_id = $1', [gid])).rows[0];
  if (!c?.merchant_until || new Date(c.merchant_until) < new Date()) return { text: '🧳 The merchant already left.' };
  const stock = c.merchant_stock ?? [];
  if (!stock.includes(key)) return { text: '🧳 That one\'s sold out.' };
  const b = BUNDLES[key];
  const pantry = require('./pantry');
  const paid = await pantry.locked(gid, () => pantry.pay(gid, b.cost, true));
  if (!paid) return { text: `🧳 Not enough budget or till for ${b.name.toLowerCase()} (${b.cost}).` };
  for (const [ing, n, days] of b.adds) await query('INSERT INTO pantry (guild_id, ing, qty, expires_at, source) VALUES ($1, $2, $3, $4, \'merchant\')', [gid, ing, n, new Date(Date.now() + days * 86400e3)]);
  await query('UPDATE cafes SET merchant_stock = $2 WHERE guild_id = $1', [gid, JSON.stringify(stock.filter((k) => k !== key))]);
  await query('INSERT INTO pantry_log (guild_id, kind, what, qty, cost, user_id) VALUES ($1, \'buy\', $2, 1, $3, $4)', [gid, `merchant:${key}`, b.cost, uid]);
  return { ok: true, public: `-# 🧳 <@${uid}> bought ${b.emoji} **${b.name}** from the merchant · ${b.adds.map(([ing, n]) => `${pantry.ING[ing].name.toLowerCase()} ×${n}`).join(', ')} in the pantry` };
}

// ---------- The mystery customer (a hint for an undiscovered lab drink) ----------
async function mysteryCustomer(client, gid) {
  const lab = require('./lab');
  const left = lab.SECRETS.filter((s) => !lab.discoverer(gid, s.key));
  if (!left.length) return null;
  const s = pick(left);
  const pantry = require('./pantry');
  const one = pantry.ING[pick(s.ings)];
  const ch = await require('./cafelog').logChannel(client, gid);
  await ch?.send({ content: `🕵️ **A customer in a long coat asked for something that isn't on the menu…**\n-# *"${s.hint}"* · they muttered something about ${one.emoji} ${one.name.toLowerCase()} · try it in **/lab**`, allowedMentions: { parse: [] } }).catch(() => {});
  return s.key;
}

// Called on every regulars tick for an active café: a small chance of something happening
async function maybe(client, gid) {
  const r = Math.random();
  if (r < 1 / 80) return surprise(client, gid);
  if (r < 1 / 80 + 1 / 150) return merchant(client, gid);
  if (r < 1 / 80 + 1 / 150 + 1 / 120) return mysteryCustomer(client, gid);
  return null;
}

// ---------- Café league (cups served Monday–Sunday, between every café) ----------
// v1.3 (#52): four divisions by size, so small cafés race small cafés: by people who played there in the last 30 days
const DIVISIONS = [
  { key: 'little', name: 'Little', emoji: '🌱', max: 15 }, { key: 'cosy', name: 'Cosy', emoji: '🫖', max: 50 },
  { key: 'busy', name: 'Busy', emoji: '☕', max: 150 }, { key: 'grand', name: 'Grand', emoji: '🏰', max: Infinity },
];
let sizes = { at: 0, map: new Map() };
async function sizeMap() {
  if (Date.now() - sizes.at < 3600e3) return sizes.map;
  const r = (await query("SELECT guild_id, count(*)::int AS n FROM branch_members WHERE last_seen > now() - interval '30 days' GROUP BY guild_id")).rows;
  sizes = { at: Date.now(), map: new Map(r.map((x) => [x.guild_id, x.n])) };
  return sizes.map;
}
async function divisionOf(gid) { const n = (await sizeMap()).get(gid) ?? 0; return DIVISIONS.find((d) => n <= d.max); }
function monday(d = new Date()) { const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); m.setUTCDate(m.getUTCDate() - ((m.getUTCDay() + 6) % 7)); return m; }
async function standings(limit = 10, week = monday()) {
  const end = new Date(week.getTime() + 7 * 86400e3);
  return (await query(`SELECT o.guild_id, c.name, count(*)::int AS cups, rank() OVER (ORDER BY count(*) DESC)::int AS rank FROM orders o JOIN cafes c ON c.guild_id = o.guild_id
    WHERE o.status = 'served' AND o.served_at >= $1 AND o.served_at < $2 GROUP BY o.guild_id, c.name ORDER BY cups DESC LIMIT $3`, [week, end, limit])).rows;
}
async function rankOf(gid, week = monday()) {
  const end = new Date(week.getTime() + 7 * 86400e3);
  const r = await query(`SELECT rank, cups, total FROM (SELECT guild_id, count(*)::int AS cups, rank() OVER (ORDER BY count(*) DESC)::int AS rank, count(*) OVER ()::int AS total
    FROM orders WHERE status = 'served' AND served_at >= $1 AND served_at < $2 GROUP BY guild_id) x WHERE guild_id = $3`, [week, end, gid]);
  return r.rows[0] ?? null;
}
// Standings inside one division (v1.3)
async function divisionStandings(div, limit = 10, week = monday()) {
  const all = await standings(1000, week); const m = await sizeMap();
  const d = DIVISIONS.find((x) => x.key === div);
  let i = 0;
  return all.filter((t) => { const n = m.get(t.guild_id) ?? 0; return DIVISIONS.find((x) => n <= x.max) === d; }).slice(0, limit).map((t) => ({ ...t, rank: ++i }));
}
async function closeLeague(client) {
  const week = new Date(monday().getTime() - 7 * 86400e3);
  const top = await standings(500, week);
  for (const t of top) await query('INSERT INTO league_results (week, guild_id, rank, cups) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING', [week, t.guild_id, t.rank, t.cups]);
  const podium = new Set(); // v1.3 #57: for the league podium role
  for (const d of DIVISIONS) { // the top 3 of each division
    const div = await divisionStandings(d.key, 3, week);
    for (const t of div) {
      podium.add(t.guild_id);
      await require('./branch').give(t.guild_id, `league${t.rank}`, `${d.name} league, ${['first', 'second', 'third'][t.rank - 1]}`);
      const ch = await require('./cafelog').logChannel(client, t.guild_id).catch(() => null);
      await ch?.send({ content: `🏆 **${['🥇 First', '🥈 Second', '🥉 Third'][t.rank - 1]} place in the ${d.emoji} ${d.name} league!**\n-# ${t.cups} cups served last week · a trophy for your branch page · see **/world league**`, allowedMentions: { parse: [] } }).catch(() => {});
    }
  }
  await require('./rolerewards').league(client, podium).catch((e) => console.warn('[rolerewards]', e.message));
}

// ---------- Airi's story (by café level) ----------
const STORY = [
  { level: 1, title: 'The copper kettle', text: 'I grew up above my grandma\'s tea shop in a rainy seaside town. The first thing I ever brewed was in her copper kettle. It was terrible. She drank all of it anyway.' },
  { level: 3, title: 'Hearts and ducks', text: 'Grandma taught me latte art on slow afternoons. My hearts came out perfect after a week. My swans, after three years, still look like ducks. She said ducks are nicer anyway.' },
  { level: 5, title: 'Biscotti', text: 'Biscotti showed up at the back door on the stormiest night of the year, soaked and furious. I gave him warm milk. He decided I was his. He still judges everyone who orders decaf.' },
  { level: 7, title: 'The last day at the tea shop', text: 'When grandma retired, she handed me the kettle and said, "Remember everyone\'s usual. That\'s the whole secret." I cried into a chai. She pretended not to notice.' },
  { level: 9, title: 'A café in a strange place', text: 'I didn\'t have money for a real shop, so I opened one here, in a little corner of the internet. People said it was silly. Then you all started ordering.' },
  { level: 12, title: 'The burnt toast', text: 'Confession: I burn the first batch of toast every single morning. On purpose? No. Do I keep doing it? Also yes. It makes the café smell like home.' },
  { level: 15, title: 'Grandma\'s letter', text: 'Grandma sent a letter. It just said: "I heard your café is full. I\'m proud of you. Your swans are still ducks." I keep it behind the till.' },
  { level: 20, title: 'Everyone\'s usual', text: 'I know all your usuals now. Every single one. That was the whole secret, and it worked. Thank you for being my regulars.' },
];

// ---------- The weekly mystery (clues in the café news, first to solve it with /story solve wins) ----------
const MYSTERIES = [
  { key: 'coldcup', q: 'Every morning, a cold coffee is waiting on table 7. Nobody ordered it. Who keeps leaving it there?', clues: ['The cup always has a little leaf drawn in the foam.', 'It appears right after the first library bus passes.', 'Whoever it is, they read one chapter per cup.'], answers: ['juniper', 'mrs juniper', 'mrs. juniper'], who: 'Mrs. Juniper, saving a seat for her late husband.' },
  { key: 'muffins', q: 'Three blueberry muffins vanished from the counter overnight. The door was locked. Who took them?', clues: ['There are tiny paw prints in the flour.', 'Whoever it was left the chocolate ones alone.', 'The windowsill is the only way in, and only one café resident naps there.'], answers: ['biscotti', 'the cat', 'airi\'s cat'], who: 'Biscotti, Airi\'s ginger cat. Obviously.' },
  { key: 'sketch', q: 'A drawing of the café appeared on the noticeboard overnight, signed only with a tulip. Who drew it?', clues: ['There are green paint smudges on the edge.', 'The light in the drawing says it was four o\'clock.', 'Whoever drew it always orders something green.'], answers: ['mira'], who: 'Mira the painter, who comes in every afternoon for a matcha.' },
  { key: 'rainjar', q: 'A jar of rainwater appeared on the counter with the café\'s name on the label. Who left it?', clues: ['It was found right after a storm.', 'The label smells faintly of raspberry.', 'Whoever left it only comes when the weather turns.'], answers: ['lumi'], who: 'Lumi, the girl who comes with the rain.' },
  { key: 'tune', q: 'Someone played a soft melody on the café piano after closing. Who was it?', clues: ['A flashcard was left on the piano stool.', 'The melody was written in the margins of a textbook.', 'Whoever it was has an exam this week.'], answers: ['sora'], who: 'Sora, the student who secretly wants to study music.' },
  { key: 'map', q: 'A hand-drawn map of the city with every shortcut was pinned by the door. Whose is it?', clues: ['One shortcut is labelled "the Caramel Run".', 'There\'s a tyre mark on the corner.', 'Whoever drew it is always in a hurry.'], answers: ['bram'], who: 'Bram the bike courier.' },
  { key: 'bowl', q: 'A water bowl appeared by the door with a name painted on it. Who put it there?', clues: ['The name on the bowl belongs to a dog who eats socks.', 'Three leads were tied to the bench outside.', 'Whoever it was ordered an apple turnover.'], answers: ['hugo'], who: 'Hugo the dog walker, for Noodle and friends.' },
  { key: 'compass', q: 'An old brass compass was left on the windowsill, pointing at the door. Who does it belong to?', clues: ['It smells of salt and old rope.', 'There\'s a parrot feather tucked into the case.', 'Its owner orders a coconut latte "for the islands".'], answers: ['walter', 'captain walter'], who: 'Captain Walter, retired sailor.' },
];
async function weeklyMystery(client) {
  const cafes = (await query('SELECT guild_id FROM cafes WHERE is_open AND channel_id IS NOT NULL')).rows;
  const wk = monday();
  for (const c of cafes) {
    if (!client.guilds.cache.has(c.guild_id)) continue;
    const recent = await query("SELECT 1 FROM orders WHERE guild_id = $1 AND created_at > now() - interval '14 days' LIMIT 1", [c.guild_id]);
    if (!recent.rowCount) continue;
    const prev = (await query('SELECT mystery_key FROM cafes WHERE guild_id = $1', [c.guild_id])).rows[0]?.mystery_key;
    const m = pick(MYSTERIES.filter((x) => x.key !== prev));
    await query('UPDATE cafes SET mystery_key = $2, mystery_week = $3, mystery_clues = 0, mystery_solver = NULL WHERE guild_id = $1', [c.guild_id, m.key, wk]);
    const ch = await require('./cafelog').logChannel(client, c.guild_id).catch(() => null);
    await ch?.send({ content: `🔍 **This week's café mystery**\n> ${m.q}\n-# clues come on Tuesday, Thursday and Saturday · think you know? **/story solve**`, allowedMentions: { parse: [] } }).catch(() => {});
  }
}
async function mysteryClue(client) {
  const r = (await query('SELECT guild_id, mystery_key, mystery_clues FROM cafes WHERE mystery_key IS NOT NULL AND mystery_solver IS NULL AND mystery_week = $1 AND mystery_clues < 3', [monday()])).rows;
  for (const c of r) {
    const m = MYSTERIES.find((x) => x.key === c.mystery_key);
    if (!m) continue;
    await query('UPDATE cafes SET mystery_clues = mystery_clues + 1 WHERE guild_id = $1', [c.guild_id]);
    const ch = await require('./cafelog').logChannel(client, c.guild_id).catch(() => null);
    await ch?.send({ content: `🔍 **Mystery clue ${c.mystery_clues + 1}/3:** ${m.clues[c.mystery_clues]}\n-# solve it with **/story solve**`, allowedMentions: { parse: [] } }).catch(() => {});
  }
}
async function solve(client, gid, uid, guess) {
  const c = (await query('SELECT mystery_key, mystery_week, mystery_solver, mystery_clues FROM cafes WHERE guild_id = $1', [gid])).rows[0];
  const m = MYSTERIES.find((x) => x.key === c?.mystery_key);
  if (!m || new Date(c.mystery_week).getTime() !== monday().getTime()) return { text: '🔍 There\'s no mystery this week yet. It starts on Monday!' };
  if (c.mystery_solver) return { text: `🔍 <@${c.mystery_solver}> already solved it: ${m.who}` };
  const g = guess.toLowerCase().replace(/[^a-z .']/g, '').trim();
  if (!m.answers.some((a) => g.includes(a))) return { text: '🔍 Hmm, that doesn\'t fit the clues. Keep looking!' };
  const r = await query('UPDATE cafes SET mystery_solver = $2 WHERE guild_id = $1 AND mystery_solver IS NULL RETURNING 1', [gid, uid]);
  if (!r.rowCount) return { text: '🔍 Someone solved it a second before you!' };
  const prize = 100 - 20 * c.mystery_clues;
  await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ($1, $2, $3) ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $3`, [WORLD, uid, prize]);
  await require('./badges').award(gid, uid, 'sleuth').catch(() => {});
  const ch = await require('./cafelog').logChannel(client, gid).catch(() => null);
  await ch?.send({ content: `🔍 **Mystery solved by <@${uid}>!** ${m.who}\n-# +${prize} credits (fewer clues, bigger prize) · 🔍 Café sleuth badge`, allowedMentions: { users: [uid] } }).catch(() => {});
  return { ok: true, text: `🔍 **You solved it!** +${prize} credits` };
}

// ---------- The Café Gazette (Sunday evening recap in the café news) ----------
async function gazette(client) {
  const cafes = (await query('SELECT guild_id, name, mystery_key, mystery_solver, mystery_week FROM cafes WHERE is_open')).rows;
  for (const c of cafes) {
    if (!client.guilds.cache.has(c.guild_id)) continue;
    try {
      const gid = c.guild_id;
      const s = (await query(`SELECT count(*)::int AS cups, count(*) FILTER (WHERE npc IS NOT NULL)::int AS regs FROM orders WHERE guild_id = $1 AND status = 'served' AND served_at > now() - interval '7 days'`, [gid])).rows[0];
      if (!s.cups) continue;
      const { ITEM } = require('./cafe');
      const [bar, drink, best, gb, trips, disc] = await Promise.all([
        query(`SELECT barista_id, count(*)::int AS n FROM orders WHERE guild_id = $1 AND status = 'served' AND barista_id IS NOT NULL AND barista_id <> user_id AND served_at > now() - interval '7 days' GROUP BY barista_id ORDER BY n DESC LIMIT 1`, [gid]),
        query(`SELECT item, count(*)::int AS n FROM orders WHERE guild_id = $1 AND status = 'served' AND served_at > now() - interval '7 days' GROUP BY item ORDER BY n DESC LIMIT 1`, [gid]),
        query(`SELECT item, avg(stars)::float AS a, count(*)::int AS n FROM reviews WHERE guild_id = $1 AND at > now() - interval '7 days' GROUP BY item HAVING count(*) >= 2 ORDER BY a DESC LIMIT 1`, [gid]),
        query(`SELECT user_id, text FROM guestbook WHERE guild_id = $1 AND signed_at > now() - interval '7 days' ORDER BY random() LIMIT 1`, [gid]),
        query(`SELECT count(*)::int AS n FROM pets p JOIN branch_members b ON b.user_id = p.user_id AND b.guild_id = $2 WHERE p.guild_id = $1 AND p.trips > 0`, [WORLD, gid]),
        query(`SELECT key, user_id FROM discovered WHERE guild_id = $1 AND at > now() - interval '7 days'`, [gid]),
      ]);
      const npcs = require('./npcs');
      const lab = require('./lab');
      const rank = await rankOf(gid);
      const m = MYSTERIES.find((x) => x.key === c.mystery_key);
      const sameWeek = c.mystery_week && new Date(c.mystery_week).getTime() === monday().getTime();
      const g = gb.rows[0];
      const by = g ? (g.user_id.startsWith('npc:') ? npcs.NPC[g.user_id.slice(4)]?.name : `<@${g.user_id}>`) : null;
      const lines = [
        `📰 **The Café Gazette** · ${c.name}`,
        `-# ☕ ${s.cups} cups served this week${s.regs ? ` · ${s.regs} for the regulars` : ''}${rank ? ` · #${rank.rank} of ${rank.total} in the café league` : ''}`,
        bar.rows[0] ? `-# 👑 busiest barista: <@${bar.rows[0].barista_id}> (${bar.rows[0].n} brews)` : '',
        drink.rows[0] ? `-# ${ITEM[drink.rows[0].item]?.emoji ?? '☕'} drink of the week: ${ITEM[drink.rows[0].item]?.name} (${drink.rows[0].n} cups)` : '',
        best.rows[0] ? `-# ⭐ best reviewed: ${ITEM[best.rows[0].item]?.name} (${best.rows[0].a.toFixed(1)}★)` : '',
        ...disc.rows.map((d) => `-# 🧪 discovered: ${lab.BY_KEY[d.key]?.name} by <@${d.user_id}>`),
        trips.rows[0].n ? `-# 🧭 ${trips.rows[0].n} pet${trips.rows[0].n === 1 ? ' has' : 's have'} been exploring` : '',
        g ? `> *"${g.text}"* · ${by}` : '',
        m && sameWeek && !c.mystery_solver ? `-# 🔍 nobody solved the mystery: it was ${m.who}` : '',
      ].filter(Boolean);
      const ch = await require('./cafelog').logChannel(client, gid);
      await ch?.send({ content: lines.join('\n'), allowedMentions: { parse: [] } }).catch(() => {});
    } catch (e) { console.warn('[gazette]', c.guild_id, e.message); }
  }
}

module.exports = { DIVISIONS, divisionOf, divisionStandings, SURPRISES, surprise, surpriseEnd, surpriseNow, BUNDLES, merchant, buyBundle, mysteryCustomer, maybe, standings, rankOf, closeLeague, monday, STORY, MYSTERIES, weeklyMystery, mysteryClue, solve, gazette };
