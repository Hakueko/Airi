// v1.3 (#113): the mystery regular of the week. Every Monday a new character starts travelling the Airi world and
// walks into random cafés. The first café to serve them 3 times wins them over: their story is told in that café,
// and everyone there who served them gets their keepsake (a collectible you can't get any other way).
const { query } = require('../db');

const CAST = {
  marlow: { name: 'Marlow', emoji: '🧭', title: 'an old sailor', favs: ['ColdBrewCoffee', 'CafeMocha'], line: 'Strong and dark, like the sea at night. Do you have that?',
    story: 'Marlow sailed every ocean but one. He says he\'s saving it, because "you should never finish your favourite book". He left a compass cup behind and told Airi it always points to the nearest good café.' },
  saffron: { name: 'Saffron', emoji: '🧺', title: 'a spice merchant', favs: ['ChaiTeaLatte', 'GoldenMilk'], line: 'Something warm with a little fire in it, please.',
    story: 'Saffron trades spices from a cart that has been to forty countries. She smells every cup before she drinks it and nods once. Your café got the nod. Three times.' },
  celeste: { name: 'Celeste', emoji: '🏮', title: 'a lighthouse keeper', favs: ['SpicedHotChocolate', 'Madeleines'], line: 'Something for a long night watch, please.',
    story: 'Celeste keeps the last lighthouse on the coast running. She only leaves on the one night a week the fog is too thick for ships. This week she spent it here, and drew your café\'s window into her logbook.' },
  bruno: { name: 'Bruno', emoji: '🥖', title: 'an old baker', favs: ['CinnamonRolls', 'FlatWhite'], line: 'Show me your pastries. I\'ll be honest with you.',
    story: 'Bruno baked bread for fifty years and retired to taste everyone else\'s. He is very hard to please. He came back three times, which in Bruno language is a love letter.' },
  wren: { name: 'Wren', emoji: '🎻', title: 'a travelling fiddler', favs: ['HoneyOatLatte', 'Scones'], line: 'Something sweet, and do you mind if I play a little?',
    story: 'Wren plays a song in every café she likes, then writes the café\'s name on her fiddle case. There are 212 names on it now. Yours is the newest, in gold ink.' },
  oak: { name: 'Professor Oakes', emoji: '🦉', title: 'a travelling professor', favs: ['HojichaLatte', 'BananaBread'], line: 'A pot of something thoughtful, please.',
    story: 'Professor Oakes is writing a book called "A Field Guide to Cozy Places". Each chapter is a café. Chapter 31 now has your name, a sketch of your counter, and a footnote about the foam.' },
  yuki: { name: 'Yuki', emoji: '❄️', title: 'a snow painter', favs: ['MatchaLatte', 'MatchaRollCake'], line: 'Something green and calm, please.',
    story: 'Yuki paints only in the first snow of each place she visits. She waited three days in your café for it to snow, and left a tiny painting of your window behind the till.' },
  tomas: { name: 'Tomás', emoji: '🏄', title: 'a beach lifeguard on holiday', favs: ['IcedLatte', 'BlueLemonade'], line: 'Cold, please. I\'m on holiday!',
    story: 'Tomás spends his summers saving swimmers and his winters looking for the perfect iced latte in the cold. He says he found it here, and he means it this time.' },
};
const KEYS = Object.keys(CAST);
const NEED = 3; // serves for one café to win them over
const monday = (d = new Date()) => { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10); };

// They walk in like any regular: register them in the regulars' cast (not in the normal visits)
function register() {
  const { NPC } = require('./npcs');
  for (const [k, c] of Object.entries(CAST)) {
    NPC[`m_${k}`] = { name: c.name, emoji: c.emoji, title: c.title, pattern: 'star', parts: ['morning', 'afternoon', 'evening', 'night'], mystery: true,
      about: `The mystery regular of the week: ${c.title}.`, favs: c.favs, also: [], talk: [`"${c.line}"`], sips: ['Mm. Not bad at all.', 'Oh, that\'s lovely.'], notes: ['I\'ll be back. Maybe.'], story: [c.story] };
  }
}

async function current() {
  const wk = monday();
  let r = (await query('SELECT * FROM mystery_regular WHERE week = $1', [wk])).rows[0];
  if (!r) {
    const n = Math.floor(new Date(wk).getTime() / (7 * 86400e3));
    r = (await query('INSERT INTO mystery_regular (week, npc) VALUES ($1, $2) ON CONFLICT (week) DO UPDATE SET week = EXCLUDED.week RETURNING *', [wk, KEYS[n % KEYS.length]])).rows[0];
    const c = CAST[r.npc];
    await require('./plaza').add('event', `a mystery regular is travelling the Airi world this week: ${c.name}, ${c.title}. The first café to serve them ${NEED} times wins them over!`).catch(() => {});
  }
  return { ...r, cast: CAST[r.npc] };
}

// A visit: a few random open cafés with a café channel and someone around this week (one visit each, once a day)
async function visit(client) {
  const m = await current();
  if (m.winner) return 0;
  const key = `m_${m.npc}`;
  const r = (await query(`SELECT c.* FROM cafes c WHERE c.is_open AND c.channel_id IS NOT NULL
      AND EXISTS (SELECT 1 FROM branch_members b WHERE b.guild_id = c.guild_id AND b.last_seen > now() - interval '3 days')
      AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.guild_id = c.guild_id AND o.npc = $1 AND o.created_at > now() - interval '20 hours')
    ORDER BY random() LIMIT 4`, [key])).rows;
  const order = require('../commands/cafe/order');
  const { ITEM } = require('./cafe');
  let n = 0;
  for (const cafe of r) {
    const guild = client.guilds.cache.get(cafe.guild_id);
    const ch = guild && await guild.channels.fetch(cafe.channel_id).catch(() => null);
    if (!ch) continue;
    const it = ITEM[m.cast.favs[Math.floor(Math.random() * m.cast.favs.length)]] ?? ITEM.FlatWhite;
    await order.placeRegular(client, guild, ch, cafe, key, it, { line: `${m.cast.emoji} ${m.cast.name}, ${m.cast.title}, walks in: "${m.cast.line}" · 🕵️ the mystery regular of the week!` }).catch(() => null);
    n += 1;
  }
  return n;
}

// After one of their orders is served: count it for that café, and the first to reach NEED wins
async function served(client, o, baristaId) {
  if (!o.npc?.startsWith('m_')) return null;
  const wk = monday();
  const m = (await query('SELECT * FROM mystery_regular WHERE week = $1', [wk])).rows[0];
  if (!m || `m_${m.npc}` !== o.npc) return null;
  await query(`INSERT INTO mystery_serves (week, guild_id, user_id, n) VALUES ($1, $2, $3, 1)
    ON CONFLICT (week, guild_id, user_id) DO UPDATE SET n = mystery_serves.n + 1`, [wk, o.guild_id, baristaId ?? 'airi']);
  const total = (await query('SELECT COALESCE(sum(n), 0)::int AS n FROM mystery_serves WHERE week = $1 AND guild_id = $2', [wk, o.guild_id])).rows[0].n;
  if (total < NEED) {
    await require('./cafelog').log(client, o.guild_id, { content: `🕵️ **${CAST[m.npc].name}** liked that! ${total}/${NEED} · serve them ${NEED - total} more time${NEED - total === 1 ? '' : 's'} before another café does`, allowedMentions: { parse: [] } }).catch(() => {});
    return { total };
  }
  const won = (await query('UPDATE mystery_regular SET winner = $2, won_at = now() WHERE week = $1 AND winner IS NULL RETURNING *', [wk, o.guild_id])).rowCount;
  if (!won) return { total };
  const c = CAST[m.npc];
  const who = (await query("SELECT user_id FROM mystery_serves WHERE week = $1 AND guild_id = $2 AND user_id <> 'airi'", [wk, o.guild_id])).rows.map((r) => r.user_id);
  for (const uid of who) await require('./collect').give(uid, `keep_${m.npc}`, 1, 'mystery').catch(() => {});
  const cafe = await require('./cafe').getCafe(o.guild_id);
  await require('./cafelog').log(client, o.guild_id, {
    content: [`${c.emoji} **${c.name} is won over!** This café served them first, out of the whole Airi world.`, `> ${c.story}`,
      who.length ? `-# ${who.map((u) => `<@${u}>`).join(' ')} · each gets **${require('./collect').ITEMS[`keep_${m.npc}`].name}**, a keepsake for the collection` : '-# Airi served them every time, so the keepsake waits on the shelf behind the counter'].join('\n'),
    allowedMentions: { parse: [] },
  }).catch(() => {});
  await require('./plaza').add('event', `${c.name} was won over by ${cafe.name ?? 'a café'}! Next week, a new mystery regular sets out`, { guildId: o.guild_id }).catch(() => {});
  return { total, won: true };
}

function setup(client) {
  register();
  const sch = require('./scheduler');
  sch.on('mystery.visit', async (c) => {
    await visit(c).catch((e) => console.warn('[mystery]', e.message));
    await sch.schedule('mystery.visit', new Date(Date.now() + (3 + Math.random() * 3) * 3600e3));
  });
  client?.once?.('ready', async () => {
    const h = await query("SELECT 1 FROM jobs WHERE kind = 'mystery.visit' AND NOT done LIMIT 1").catch(() => null);
    if (h && !h.rowCount) await sch.schedule('mystery.visit', new Date(Date.now() + 3600e3));
  });
}

module.exports = { CAST, KEYS, NEED, monday, register, current, visit, served, setup };
