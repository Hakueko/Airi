// v1.3: little posts in each café's news channel, about the people in it.
// - #107 barista of the day: every morning, yesterday's best barista in this café (brews, perfect ones count double)
//   gets a shout-out and 10 credits.
// - #103 Airi's weekly café diary: every Sunday evening Airi writes a few lines about this café's week, naming the
//   people who made it (who brewed the most, the favourite drink, the regulars who came by).
const { query } = require('../db');
const { WORLD } = require('./world');

const pick = (a, seed) => a[Math.abs(seed) % a.length];
async function openCafes() {
  return (await query("SELECT guild_id, name FROM cafes WHERE is_open AND NOT COALESCE(popup, false)")).rows;
}
const nameOf = async (client, gid, uid) => (await client.guilds.cache.get(gid)?.members.fetch(uid).catch(() => null))?.displayName ?? null;

async function baristaOfDay(client, gid, day = new Date(Date.now() - 86400e3)) {
  const d = day.toISOString().slice(0, 10);
  const r = (await query(`SELECT barista_id, count(*)::int AS n, count(*) FILTER (WHERE quality = 'perfect')::int AS p FROM orders
    WHERE guild_id = $1 AND status = 'served' AND served_at::date = $2 AND barista_id IS NOT NULL AND barista_id NOT IN ('airi', 'deleted') AND barista_id NOT LIKE 'npc:%'
    GROUP BY 1 ORDER BY count(*) + count(*) FILTER (WHERE quality = 'perfect') DESC LIMIT 1`, [gid, d])).rows[0];
  if (!r || r.n < 2) return null;
  const first = (await query("INSERT INTO player_stats (user_id, stat, n) VALUES ($1, 'botd_' || $2, 1) ON CONFLICT DO NOTHING RETURNING 1", [r.barista_id, `${gid}_${d}`])).rowCount;
  if (!first) return null;
  await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ($1, $2, 10) ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + 10`, [WORLD, r.barista_id]);
  require('./achieve').bump(r.barista_id, 'botd', 1).catch(() => {});
  await require('./cafelog').log(client, gid, {
    content: [`🏅 **Barista of the day: <@${r.barista_id}>!**`, `-# ${r.n} drinks yesterday${r.p ? `, ${r.p} of them perfect` : ''} · +10 credits from Airi · thank you ☕`].join('\n'),
    allowedMentions: { parse: [] },
  }).catch(() => {});
  return r;
}

async function weekDiary(client, gid) {
  const q = (sql) => query(sql, [gid]).then((r) => r.rows);
  const [st] = await q(`SELECT count(*)::int AS cups, count(DISTINCT user_id) FILTER (WHERE npc IS NULL)::int AS guests, count(*) FILTER (WHERE quality = 'perfect')::int AS perfect,
      count(*) FILTER (WHERE npc IS NOT NULL)::int AS regulars FROM orders WHERE guild_id = $1 AND status = 'served' AND served_at > now() - interval '7 days'`);
  if (!st.cups) return null;
  const [top] = await q(`SELECT barista_id, count(*)::int AS n FROM orders WHERE guild_id = $1 AND status = 'served' AND served_at > now() - interval '7 days'
    AND barista_id IS NOT NULL AND barista_id NOT IN ('airi', 'deleted') AND barista_id NOT LIKE 'npc:%' GROUP BY 1 ORDER BY n DESC LIMIT 1`);
  const [fav] = await q(`SELECT item, count(*)::int AS n FROM orders WHERE guild_id = $1 AND status = 'served' AND served_at > now() - interval '7 days' GROUP BY 1 ORDER BY n DESC LIMIT 1`);
  const [npc] = await q(`SELECT npc, count(*)::int AS n FROM orders WHERE guild_id = $1 AND status = 'served' AND npc IS NOT NULL AND served_at > now() - interval '7 days' GROUP BY 1 ORDER BY n DESC LIMIT 1`);
  const [newbie] = await q(`SELECT user_id FROM branch_members WHERE guild_id = $1 AND first_seen > now() - interval '7 days' ORDER BY first_seen LIMIT 1`);
  const { ITEM } = require('./cafe'); const { NPC } = require('./npcs');
  const seed = Math.floor(Date.now() / 6048e5) + gid.length;
  const lines = [pick(['Dear diary,', 'Dear diary ☕', 'Sunday evening, the chairs are up:', 'Another week at the counter:'], seed)];
  lines.push(`${st.cups} cup${st.cups === 1 ? '' : 's'} for ${st.guests} guest${st.guests === 1 ? '' : 's'} this week${st.perfect ? `, ${st.perfect} of them perfect` : ''}.`);
  if (top) {
    const nm = await nameOf(client, gid, top.barista_id);
    if (nm) lines.push(pick([`${nm} made ${top.n} drinks! I think they're my best barista.`, `${nm} brewed ${top.n} cups. I should give them a raise (I can't, I'm a bot).`, `Most of the foam hearts this week? ${nm}. ${top.n} drinks.`], seed));
  }
  if (fav && ITEM[fav.item]) lines.push(pick([`Everyone wanted ${ITEM[fav.item].name}.`, `The ${ITEM[fav.item].name} ran the show (${fav.n} of them).`], seed + 1));
  if (npc && NPC[npc.npc]) lines.push(`${NPC[npc.npc].name} came by ${npc.n} time${npc.n === 1 ? '' : 's'}${npc.n > 2 ? '. I think they live here now' : ''}.`);
  if (newbie) { const nm = await nameOf(client, gid, newbie.user_id); if (nm) lines.push(`And a new face: ${nm}. Welcome!`); }
  lines.push(pick(['See you all on Monday.', 'I\'m going to sleep for a whole day. (Kidding. See you tomorrow.)', 'The kettle is cooling. Thank you for this week.'], seed + 2));
  await require('./cafelog').log(client, gid, { content: `📔 **Airi's diary · this week at the café**\n> ${lines.join(' ')}`, allowedMentions: { parse: [] } }).catch(() => {});
  return lines.join(' ');
}

function setup(client) {
  const sch = require('./scheduler');
  const nextAt = (h, dow = null) => { const d = new Date(); d.setUTCHours(h, 0, 0, 0); if (d <= new Date()) d.setUTCDate(d.getUTCDate() + 1); if (dow != null) while (d.getUTCDay() !== dow) d.setUTCDate(d.getUTCDate() + 1); return d; };
  sch.on('cafes.botd', async (c) => {
    for (const x of await openCafes()) await baristaOfDay(c, x.guild_id).catch((e) => console.warn('[botd]', e.message));
    await sch.schedule('cafes.botd', nextAt(9));
  });
  sch.on('cafes.diary', async (c) => {
    for (const x of await openCafes()) await weekDiary(c, x.guild_id).catch((e) => console.warn('[diary week]', e.message));
    await sch.schedule('cafes.diary', nextAt(19, 0));
  });
  client.once('ready', async () => {
    for (const [k, at] of [['cafes.botd', nextAt(9)], ['cafes.diary', nextAt(19, 0)]]) {
      const h = await query('SELECT 1 FROM jobs WHERE kind = $1 AND NOT done LIMIT 1', [k]).catch(() => null);
      if (h && !h.rowCount) await sch.schedule(k, at);
    }
  });
}

module.exports = { baristaOfDay, weekDiary, setup };
