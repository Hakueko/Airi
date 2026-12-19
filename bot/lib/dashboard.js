// v1.3: the staff dashboard for a server's café (/cafe dashboard): who plays here, how busy it is, what the
// Airi world brings in (visitors, global baristas, sisters) and what's switched on. Private to staff.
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
  return {
    content: [`📊 **${cafe.name} · staff dashboard**`,
      `-# 👥 ${p.all} players here · ${p.active} this week · ${p.new} new this week · 🪪 ${lic} licensed barista${lic === 1 ? '' : 's'}`,
      `-# ☕ ${o.today} cup${o.today === 1 ? '' : 's'} today · ${o.week} this week · 🌍 ${o.helped} brewed by baristas from the HQs · 🤖 ${o.airi} by Airi`,
      `-# 🧳 ${visitors} visit${visitors === 1 ? '' : 's'} from other cafés this week · 💞 ${sis} sister café${sis === 1 ? '' : 's'} · 🌟 café of the week ${cafe.cotw ?? 0}×`,
      top.length ? `-# 🏅 most active here: ${top.map((t) => `<@${t.user_id}> (${t.n})`).join(' · ')}` : '',
      `-# 🗺️ road level ${road?.level ?? 1} · ${cafe.popup ? '🏪 pop-up café (open it to unlock everything)' : `level ${cafe.level} café`}`,
      `-# switches: ${on(cafe.plaza_on)} Plaza · ${on(cafe.visitors_on)} visitors · ${on(cafe.regulars_on)} regulars · 🌍 board: ${cafe.order_mode ?? 'overflow'} · change them in **/settings**`].filter(Boolean).join('\n'),
    allowedMentions: { parse: [] },
  };
}

module.exports = { dashboard };
