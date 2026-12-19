// /road (v1.2): the server's Café Road, the map on Airi's chalkboard, your own road (roles and titles) and what's ahead.
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { query } = require('../../db');
const { getCafe, closedText } = require('../../lib/cafe');
const road = require('../../lib/road');
const release = require('../../lib/release');

const buttons = (active = 'map') => [new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId('road:map').setLabel('This café').setEmoji('🗺️').setStyle(active === 'map' ? ButtonStyle.Primary : ButtonStyle.Secondary),
  new ButtonBuilder().setCustomId('road:me').setLabel('My road').setEmoji('🧭').setStyle(active === 'me' ? ButtonStyle.Primary : ButtonStyle.Secondary),
  new ButtonBuilder().setCustomId('road:ahead').setLabel('What\'s ahead').setEmoji('🎁').setStyle(active === 'ahead' ? ButtonStyle.Primary : ButtonStyle.Secondary),
  new ButtonBuilder().setCustomId('road:world').setLabel('The world').setEmoji('🌍').setStyle(active === 'world' ? ButtonStyle.Primary : ButtonStyle.Secondary), // v1.3 #33
)];

async function mapView(gid) {
  const r = await road.get(gid);
  const lv = r.level;
  if (lv > road.LEVELS) {
    return { content: `🗺️ **The Café Road · all ${road.LEVELS} levels done!**\n-# ⭐ ${road.totalStars(r)} stars · 🛤️ the road continues soon…`, files: [await require('../../lib/roadmap').file(gid)].filter(Boolean), components: buttons('map') };
  }
  const ch = road.chapterOf(lv);
  const place = road.placeOf(lv);
  const top = (await query('SELECT user_id, sum(amount)::int AS n FROM road_help WHERE guild_id = $1 AND level BETWEEN $2 AND $3 GROUP BY user_id ORDER BY n DESC LIMIT 3', [gid, (ch - 1) * 10 + 1, ch * 10])).rows;
  const next = [];
  for (let x = lv; x <= Math.min(road.LEVELS, lv + 9) && next.length < 2; x += 1) {
    if (road.PLOT_AT[x]) next.push(`level ${x}: a new town plot`);
    else if (road.unlockAt(x)) next.push(`level ${x}: ${road.unlockAt(x).emoji} ${road.unlockAt(x).name}`);
  }
  const boss = road.isBoss(lv) ? road.bossOf(lv) : null;
  return {
    content: [
      `🗺️ **The Café Road · level ${lv} of ${road.LEVELS}**`,
      `-# ${place.emoji} chapter ${ch} · ${road.chapterName(ch)} · ⭐ ${road.totalStars(r)} stars${(r.titles ?? []).length ? ` · ${r.titles.at(-1)}` : ''}`,
      boss ? `${boss.emoji} **Boss level: ${boss.name}** · ${boss.about}` : road.isStory(lv) ? '📖 **Story stop** · a regular\'s story moves on when it\'s done' : '',
      `**Goal:** ${road.progressLine(r.parts)}`,
      `-# everyone's play counts · ⭐⭐⭐ for finishing within about ${Math.round(((30 + ch) * (boss ? 2 : 1)) / 24 * 10) / 10} days${next.length ? ` · next: ${next.join(' · ')}` : ''}`,
      top.length ? `-# this chapter's top helpers: ${top.map((t, i) => `${['🥇', '🥈', '🥉'][i]} <@${t.user_id}>`).join(' ')}` : '',
    ].filter(Boolean).join('\n'),
    files: [await require('../../lib/roadmap').file(gid)].filter(Boolean),
    components: buttons('map'), allowedMentions: { parse: [] },
  };
}

async function meView(gid, uid) {
  const roles = await road.rolesOf(gid, uid);
  const r = await road.get(gid);
  const mine = (await query('SELECT count(*)::int AS levels, coalesce(sum(amount), 0)::int AS n FROM road_help WHERE guild_id = $1 AND user_id = $2', [gid, uid])).rows[0];
  const mats = await require('../../lib/town').mats(gid, uid);
  const town = require('../../lib/town');
  const best = [...roles].sort((a, b) => b.xp - a.xp)[0];
  // v1.3 (#32): your own road also has your licence, your achievements and today's quest from a regular
  const L = require('../../lib/licence'); const tier = await L.tierOf(uid).catch(() => null); const lic = await L.get(uid).catch(() => null);
  const ach = (await query('SELECT count(*)::int AS n FROM badges WHERE user_id = $1', [uid])).rows[0].n;
  const qc = await require('../../lib/quests').check(uid).catch(() => null); const q = qc?.q;
  const licLine = !tier ? '🎓 **Licence** · not yet · train in an Airi HQ (**/academy start**)'
    : tier === 'trainee' ? '🎓 **Licence** · in training at the Academy'
      : `🪪 **${L.label(lic)}**${tier === 'barista' ? ` · ⭐ Senior at ${L.SENIOR.brews} brews (${lic.brews}) and ${L.SENIOR.shiftMin / 60} h on shift (${Math.round(lic.shift_min / 60)})` : ''} · ${L.perksOf(tier).about}`;
  return {
    content: [
      `🧭 **Your road** · ${best?.title ? `${best.emoji} ${best.title}` : 'just starting out'}`,
      q ? `${q.npcObj?.emoji ?? '☕'} **Today's quest from ${q.npcObj?.name ?? 'a regular'}:** ${q.text} · ${q.done ? '✅ done!' : `${q.have}/${q.need}`}${qc.paid ? ` · **+${require('../../lib/quests').PAY} credits**, a heart from them` : q.done ? '' : ` · pays ${require('../../lib/quests').PAY} credits`}` : '',
      licLine,
      `🏆 **${ach} achievements** · every one is a title for your card (**/profile title**)`,
      `-# you helped on ${mine.levels} level${mine.levels === 1 ? '' : 's'} of this café's road (${mine.n} things done) · the café is on level ${Math.min(r.level, road.LEVELS)}`,
      ...roles.map((x) => `${x.emoji} **${x.name}** · ${x.title ?? '—'} · ${x.xp}${x.next ? `/${x.next} to ${road.ROLES[x.key].titles[road.TITLE_AT.indexOf(x.next)]}` : ' · top title!'}`),
      '-# 🫖 brewing, baking, the lab · 🧺 errands and supplies · 📝 reviews · 💬 regulars and the guest book · 🔨 building the town',
      `-# your materials: ${town.MAT_KEYS.filter((k) => mats[k]).map((k) => `${town.MATERIALS[k].emoji} ${mats[k]}`).join(' · ') || 'none yet, try /errand'}`,
    ].filter(Boolean).join('\n'),
    files: [], attachments: [], components: buttons('me'), allowedMentions: { parse: [] },
  };
}

async function aheadView(gid) {
  const r = await road.get(gid);
  const lv = Math.min(r.level, road.LEVELS);
  const lines = [`🎁 **What's ahead on the road**`, `-# from level ${lv}`];
  let n = 0;
  for (let x = lv; x <= road.LEVELS && n < 10; x += 1) {
    let t = null;
    if (road.PLOT_AT[x]) t = '🏡 a new plot in town';
    else if (road.unlockAt(x)) t = `${road.unlockAt(x).emoji} ${road.unlockAt(x).name}`;
    else if (road.isBoss(x)) t = `${road.bossOf(x).emoji} ${road.bossOf(x).name}${x % 30 === 0 && x < 300 ? ` · then on to ${road.PLACES[x / 30].emoji} ${road.PLACES[x / 30].name}` : ''} · chapter badge`;
    if (t) { lines.push(`-# level ${x} · ${t}`); n += 1; }
  }
  lines.push('-# every level: credits for everyone who helped, a bonus for the top helper · 3 stars on a boss: a free building upgrade');
  return { content: lines.join('\n'), files: [], attachments: [], components: buttons('ahead') };
}

module.exports = {
  release: '1.2',
  data: new SlashCommandBuilder().setName('road').setDescription('The Café Road: your server\'s journey, 300 levels climbed together').setDMPermission(false),
  async execute(interaction) {
    const gid = interaction.guildId;
    if (!(await release.isOn(gid))) return interaction.reply({ content: '🗺️ **The Café Road is coming soon**', flags: MessageFlags.Ephemeral });
    const cafe = await getCafe(gid);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    await interaction.deferReply();
    return interaction.editReply(await mapView(gid));
  },
  components: {
    road: async (interaction, [action]) => {
      const gid = interaction.guildId;
      const mine = interaction.message.interactionMetadata?.user?.id ?? interaction.message.interaction?.user?.id;
      const reply = mine && mine !== interaction.user.id;
      const send = async (p) => (reply ? interaction.reply({ ...p, flags: MessageFlags.Ephemeral }) : interaction.update(p));
      if (action === 'me') return send(await meView(gid, interaction.user.id));
      if (action === 'ahead') return send(await aheadView(gid));
      if (action === 'world') return send({ ...(await require('./world').roadView(interaction)), components: buttons('world') }); // v1.3 #33
      if (!reply) await interaction.deferUpdate();
      const v = await mapView(gid);
      return reply ? interaction.reply({ ...v, flags: MessageFlags.Ephemeral }) : interaction.editReply({ ...v, attachments: [] });
    },
  },
};
