// v1.3: the community writes with Airi.
// - #69 story club: on the 1st of each month, the main HQ votes on what happens next to one of the regulars (three
//   choices, a week to vote). The winner becomes a new chapter of their story, in every café ("written by the club").
// - #70 recipe ideas: anyone can suggest a drink (/world recipe). Ideas go to the main HQ's #recipe-ideas with a vote
//   button; on the 15th of each month the most-voted idea joins every café's menu with its author's name on it.
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { query } = require('../db');

const SEEDS = [
  (n) => `${n} finds an old letter tucked inside a menu, addressed to someone who hasn't been here in years.`,
  (n) => `${n} decides to enter the town's baking contest, with a recipe nobody has tasted before.`,
  (n) => `${n} adopts a stray kitten that won't leave the café's doorstep.`,
  (n) => `${n} gets a mysterious postcard from a café on the other side of the world.`,
  (n) => `${n} is asked to give a speech at the café's anniversary, and panics.`,
  (n) => `${n} spends one whole night helping Airi repaint the café sign.`,
  (n) => `${n} teaches the café a song from their childhood.`,
  (n) => `${n} loses their favourite mug, and the whole café goes looking for it.`,
  (n) => `${n} plants a tiny garden on the café's windowsill.`,
];
const club = new Map(); // npc key -> [chapter texts] (loaded at start)
async function load() {
  const r = await query("SELECT npc, text FROM story_club WHERE state = 'won' ORDER BY month").catch(() => ({ rows: [] }));
  club.clear(); for (const x of r.rows) { if (!club.has(x.npc)) club.set(x.npc, []); club.get(x.npc).push(x.text); }
}
const chaptersOf = (key) => club.get(key) ?? [];

async function storyStart(client) {
  const { NPC, KEYS } = require('./npcs');
  const month = new Date().toISOString().slice(0, 7);
  const key = KEYS[new Date().getUTCMonth() % KEYS.length];
  const n = NPC[key];
  const pick = [0, 1, 2].map((i) => SEEDS[(new Date().getUTCMonth() * 3 + i) % SEEDS.length](n.name));
  const ch = await require('./hq').mainChannel(client, 'story');
  const msg = ch && await ch.send({
    content: [`📖 **Story club · what happens next to ${n.emoji} ${n.name}?**`, ...pick.map((t, i) => `**${i + 1}.** ${t}`), '-# one vote each · a week to vote · the winning chapter joins their story in every café'].join('\n'),
    components: [new ActionRowBuilder().addComponents(pick.map((_, i) => new ButtonBuilder().setCustomId(`club:vote:${month}:${i}`).setLabel(`${i + 1} · 0`).setStyle(ButtonStyle.Secondary)))],
  }).catch(() => null);
  await query('INSERT INTO story_club (month, npc, options, message_id, channel_id) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (month) DO NOTHING', [month, key, pick, msg?.id ?? null, ch?.id ?? null]);
  await require('./scheduler').schedule('club.storyEnd', new Date(Date.now() + 7 * 86400e3), { month });
}
async function vote(i, [, month, opt]) {
  const r = (await query("SELECT * FROM story_club WHERE month = $1 AND state = 'open'", [month])).rows[0];
  if (!r) return i.reply({ content: '📖 This vote has closed.', flags: 64 });
  await query('INSERT INTO club_votes (month, user_id, choice) VALUES ($1, $2, $3) ON CONFLICT (month, user_id) DO UPDATE SET choice = $3', [month, i.user.id, Number(opt)]);
  const t = (await query('SELECT choice, count(*)::int AS n FROM club_votes WHERE month = $1 GROUP BY choice', [month])).rows;
  const n = (k) => t.find((x) => x.choice === k)?.n ?? 0;
  return i.update({ components: [new ActionRowBuilder().addComponents(r.options.map((_, k) => new ButtonBuilder().setCustomId(`club:vote:${month}:${k}`).setLabel(`${k + 1} · ${n(k)}`).setStyle(ButtonStyle.Secondary)))] });
}
async function storyEnd(client, { month }) {
  const r = (await query("SELECT * FROM story_club WHERE month = $1 AND state = 'open'", [month])).rows[0];
  if (!r) return;
  const t = (await query('SELECT choice, count(*)::int AS n FROM club_votes WHERE month = $1 GROUP BY choice ORDER BY n DESC, choice LIMIT 1', [month])).rows[0];
  const text = r.options[t?.choice ?? 0];
  await query("UPDATE story_club SET state = 'won', text = $2 WHERE month = $1", [month, text]);
  await load();
  const { NPC } = require('./npcs');
  const ch = r.channel_id && await client.channels.fetch(r.channel_id).catch(() => null);
  await ch?.send({ content: `📖 **The story club chose!** A new chapter for ${NPC[r.npc].emoji} ${NPC[r.npc].name}:\n> ${text}\n-# read it in **/regulars** in any café`, allowedMentions: { parse: [] } }).catch(() => {});
  await require('./plaza').add('event', `the story club wrote a new chapter for ${NPC[r.npc].name}`).catch(() => {});
}

// ---------- recipe ideas ----------
const ideas = new Map(); // id -> CUSTOM item, once chosen
async function loadIdeas() {
  const r = await query("SELECT * FROM recipe_ideas WHERE state = 'menu'").catch(() => ({ rows: [] }));
  for (const x of r.rows) {
    const it = { id: `c_${x.id}`, name: x.name, emoji: '💡', price: 20, type: 'drink', hot: x.hot, community: x.author_name, about: x.about,
      recipe: x.hot ? { glass: 'mug', base: 'latte', foam: 'milkfoam', topping: 'cinnamon' } : { glass: 'iced', base: 'espresso', layer: 'milk' },
      ingredients: x.hot ? { beans: 1, milk: 1, sugar: 1 } : { beans: 1, milk: 1, ice: 1 }, tags: ['community', x.hot ? 'hot' : 'cold'] };
    require('./cafe').CUSTOM.set(it.id, it); ideas.set(it.id, it);
  }
}
const menuIdeas = () => [...ideas.values()];
async function suggest(client, user, name, about, hot) {
  const f = require('./wordfilter');
  if (f.isBad(name) || f.isBad(about)) return { error: 'Let\'s keep recipe ideas kind and cozy. Try other words?' };
  const today = (await query("SELECT count(*)::int AS n FROM recipe_ideas WHERE author = $1 AND at > now() - interval '7 days'", [user.id])).rows[0].n;
  if (today >= 2) return { error: 'Two recipe ideas a week each · thank you for being so creative!' };
  const r = (await query('INSERT INTO recipe_ideas (author, author_name, name, about, hot) VALUES ($1, $2, $3, $4, $5) RETURNING *', [user.id, user.globalName ?? user.username, name, about, hot])).rows[0];
  const ch = await require('./hq').mainChannel(client, 'ideas');
  const msg = ch && await ch.send({
    content: `💡 **${name}** ${hot ? '☕' : '🧊'}\n> ${about}\n-# a recipe idea by ${user.globalName ?? user.username} · the most-voted idea joins every menu on the 15th`,
    components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`club:idea:${r.id}`).setLabel('I\'d order that · 0').setEmoji('👍').setStyle(ButtonStyle.Secondary))],
    allowedMentions: { parse: [] },
  }).catch(() => null);
  await query('UPDATE recipe_ideas SET message_id = $2 WHERE id = $1', [r.id, msg?.id ?? null]);
  return { ok: true, posted: Boolean(msg) };
}
async function upvote(i, [, id]) {
  const ok = (await query("UPDATE recipe_ideas SET voters = array_append(voters, $2) WHERE id = $1 AND state = 'open' AND NOT ($2 = ANY(voters)) AND author <> $2 RETURNING cardinality(voters) AS n", [id, i.user.id])).rows[0];
  if (!ok) return i.reply({ content: '👍 You already voted for this one (or it\'s yours, or voting closed).', flags: 64 });
  return i.update({ components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`club:idea:${id}`).setLabel(`I'd order that · ${ok.n}`).setEmoji('👍').setStyle(ButtonStyle.Secondary))] });
}
async function ideaPick(client) {
  const r = (await query("SELECT * FROM recipe_ideas WHERE state = 'open' AND at > now() - interval '60 days' ORDER BY cardinality(voters) DESC, at LIMIT 1")).rows[0];
  if (!r || r.voters.length < 3) return;
  await query("UPDATE recipe_ideas SET state = 'menu' WHERE id = $1", [r.id]);
  await loadIdeas();
  await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ('0', $1, 200) ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + 200`, [r.author]);
  await require('./notes').add(r.author, `💡 Your recipe **${r.name}** joined the menu in every café! +200 credits · your name is on it`);
  await require('./plaza').add('event', `a new drink joined every menu: ${r.name}, a recipe idea by ${r.author_name}!`).catch(() => {});
}

function setup(client) {
  const sch = require('./scheduler');
  sch.on('club.storyEnd', storyEnd);
  const at = (day) => { const d = new Date(); d.setUTCHours(11, 0, 0, 0); d.setUTCDate(day); if (d <= new Date()) d.setUTCMonth(d.getUTCMonth() + 1); return d; };
  sch.on('club.story', async (c) => { await storyStart(c).catch((e) => console.warn('[story club]', e.message)); await sch.schedule('club.story', at(1)); });
  sch.on('club.ideas', async (c) => { await ideaPick(c).catch((e) => console.warn('[ideas]', e.message)); await sch.schedule('club.ideas', at(15)); });
  client.once('ready', async () => {
    await load(); await loadIdeas();
    for (const [k, day] of [['club.story', 1], ['club.ideas', 15]]) {
      const h = await query('SELECT 1 FROM jobs WHERE kind = $1 AND NOT done LIMIT 1', [k]).catch(() => null);
      if (h && !h.rowCount) await sch.schedule(k, at(day));
    }
  });
}

module.exports = { SEEDS, chaptersOf, load, loadIdeas, menuIdeas, storyStart, storyEnd, vote, suggest, upvote, ideaPick, setup,
  components: { club: (i, args) => (args[0] === 'vote' ? vote(i, args) : args[0] === 'idea' ? upvote(i, args) : null) } };
