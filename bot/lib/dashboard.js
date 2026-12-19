// v1.3: the staff dashboard for a server's café (/cafe dashboard): who plays here, how busy it is, what the
// Airi world brings in (visitors, global baristas, sisters) and what's switched on. Private to staff.
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { query } = require('../db');

async function dashboard(client, guild) {
  const gid = guild.id;
  const cafe = await require('./cafe').getCafe(gid);
  const p = (await query(`SELECT count(*)::int AS all, count(*) FILTER (WHERE last_seen > now() - interval '7 days')::int AS active,
      count(*) FILTER (WHERE first_seen > now() - interval '7 days')::int AS new FROM branch_members WHERE guild_id = $1`, [gid])).rows[0];
  const o = (await query(`SELECT count(*) FILTER (WHERE served_at > now() - interval '1 day')::int AS today, count(*)::int AS week,
      count(*) FILTER (WHERE global_at IS NOT NULL AND barista_id IS NOT NULL AND barista_id NOT LIKE 'npc:%' AND barista_guild IS DISTINCT FROM guild_id)::int AS helped,
      count(*) FILTER (WHERE quality = 'airi')::int AS airi
    FROM orders WHERE guild_id = $1 AND status = 'served' AND served_at > now() - interval '7 days'`, [gid])).rows[0];
  const visitors = (await query("SELECT count(*)::int AS n FROM cafe_visits WHERE guild_id = $1 AND day > CURRENT_DATE - 7", [gid])).rows[0].n;
  const lic = (await query('SELECT count(*)::int AS n FROM licences l JOIN branch_members b ON b.user_id = l.user_id AND b.guild_id = $1 WHERE NOT l.revoked', [gid])).rows[0].n;
  const top = (await query(`SELECT b.user_id, count(o.id)::int AS n FROM branch_members b JOIN orders o ON (o.barista_id = b.user_id OR o.user_id = b.user_id)
      AND o.guild_id = $1 AND o.status = 'served' AND o.served_at > now() - interval '7 days'
    WHERE b.guild_id = $1 GROUP BY b.user_id ORDER BY n DESC LIMIT 3`, [gid])).rows;
  const sis = (await require('./sisters').of(gid)).length;
  const road = await require('./road').get(gid).catch(() => null);
  const on = (x) => (x === false ? '🔴' : '🟢');
  // v1.3 #59: league rank (overall and in the café's size division)
  const L = require('./living'); const div = await L.divisionOf(gid).catch(() => null);
  const ds = div ? await L.divisionStandings(div.key, 200).catch(() => []) : []; const dr = ds.find((t) => t.guild_id === gid);
  const rk = await L.rankOf(gid).catch(() => null);
  const league = `-# 🏆 league this week: ${div ? `${div.emoji} ${div.name} division ${dr ? `#${dr.rank} of ${ds.length}` : '(no cups yet)'}` : '—'}${rk ? ` · #${rk.rank} of ${rk.total} in the whole world` : ''} · branch: ${(await require('./branch').line(gid)) || 'no trophies yet'}`;
  return {
    content: [`📊 **${cafe.name} · staff dashboard**`,
      `-# 👥 ${p.all} players here · ${p.active} this week · ${p.new} new this week · 🪪 ${lic} licensed barista${lic === 1 ? '' : 's'}`,
      `-# ☕ ${o.today} cup${o.today === 1 ? '' : 's'} today · ${o.week} this week · 🌍 ${o.helped} brewed by baristas from the HQs · 🤖 ${o.airi} by Airi`,
      `-# 🧳 ${visitors} visit${visitors === 1 ? '' : 's'} from other cafés this week · 💞 ${sis} sister café${sis === 1 ? '' : 's'} · 🌟 café of the week ${cafe.cotw ?? 0}×`,
      top.length ? `-# 🏅 most active here: ${top.map((t) => `<@${t.user_id}> (${t.n})`).join(' · ')}` : '',
      league,
      `-# 🗺️ road level ${road?.level ?? 1} · ${cafe.popup ? '🏪 pop-up café (open it to unlock everything)' : `level ${cafe.level} café`}`,
      `-# switches: ${on(cafe.plaza_on)} Plaza · ${on(cafe.visitors_on)} visitors · ${on(cafe.regulars_on)} regulars · 🌍 board: ${cafe.order_mode ?? 'overflow'} · change them in **/settings**`].filter(Boolean).join('\n'),
    allowedMentions: { parse: [] },
    components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('cafe:members:0').setLabel('Each member').setEmoji('👥').setStyle(ButtonStyle.Secondary))],
  };
}

// v1.3 #59: each member's contribution here in the last 30 days (orders, brews, road help, errands, reviews)
const PER = 15;
async function members(guild, page = 0) {
  const gid = guild.id;
  const rows = (await query(`SELECT b.user_id,
      (SELECT count(*) FROM orders o WHERE o.guild_id = $1 AND o.user_id = b.user_id AND o.status = 'served' AND o.served_at > now() - interval '30 days')::int AS ord,
      (SELECT count(*) FROM orders o WHERE o.guild_id = $1 AND o.barista_id = b.user_id AND o.status = 'served' AND o.served_at > now() - interval '30 days')::int AS brew,
      (SELECT COALESCE(sum(amount), 0) FROM road_help h WHERE h.guild_id = $1 AND h.user_id = b.user_id)::int AS road,
      (SELECT count(*) FROM reviews r WHERE r.guild_id = $1 AND r.user_id = b.user_id AND r.at > now() - interval '30 days')::int AS rev,
      b.last_seen
    FROM branch_members b WHERE b.guild_id = $1 AND b.last_seen > now() - interval '30 days'`, [gid])).rows
    .map((r) => ({ ...r, score: r.ord + r.brew * 2 + r.road + r.rev })).sort((a, b) => b.score - a.score);
  const pages = Math.max(1, Math.ceil(rows.length / PER)); page = Math.min(Math.max(0, page), pages - 1);
  const list = rows.slice(page * PER, page * PER + PER);
  return {
    content: [`👥 **Each member · last 30 days** · ${rows.length} active`,
      ...list.map((r, i) => `-# ${page * PER + i + 1}. <@${r.user_id}> · ☕ ${r.ord} ordered · 🫖 ${r.brew} brewed · 🗺️ ${r.road} road · 📝 ${r.rev} reviews · seen <t:${Math.floor(new Date(r.last_seen).getTime() / 1000)}:R>`),
      list.length ? '' : '-# nobody yet'].filter(Boolean).join('\n'),
    allowedMentions: { parse: [] },
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`cafe:members:${page - 1}`).setEmoji('◀️').setStyle(ButtonStyle.Secondary).setDisabled(page === 0),
      new ButtonBuilder().setCustomId(`cafe:members:${page + 1}`).setEmoji('▶️').setStyle(ButtonStyle.Secondary).setDisabled(page >= pages - 1),
      new ButtonBuilder().setCustomId('cafe:dash').setLabel('Dashboard').setEmoji('📊').setStyle(ButtonStyle.Secondary))],
  };
}

module.exports = { dashboard, members };
