// /world (v1.3): the Airi world. The Plaza (a shared feed of big moments and short posts from players
// everywhere), the café of the week, and (see lib/worldroad.js, lib/seasons.js) the world road, seasons and leagues.
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder } = require('discord.js');
const { query } = require('../../db');
const plaza = require('../../lib/plaza');
const scheduler = require('../../lib/scheduler');
const { anywhere } = require('../../lib/install');

const eph = MessageFlags.Ephemeral;
const btn = (id, label, emoji, style = ButtonStyle.Secondary, disabled = false) => new ButtonBuilder().setCustomId(id).setLabel(label).setEmoji(emoji).setStyle(style).setDisabled(disabled);

async function plazaOff(gid) {
  if (!gid) return false;
  return (await query('SELECT plaza_on FROM cafes WHERE guild_id = $1', [gid])).rows[0]?.plaza_on === false;
}

async function plazaView(interaction, note = '') {
  const posts = await plaza.recent(10);
  const cotw = (await query("SELECT value FROM bot_state WHERE key = 'cotw'")).rows[0]?.value;
  const cg = cotw?.gid ? interaction.client.guilds.cache.get(cotw.gid) : null;
  return {
    content: [`🏙️ **The Plaza** · what's happening in the Airi world`,
      cg ? `-# 🌟 café of the week: **${cotw.name ?? cg.name}** · visit with **/visit**` : '',
      ...(posts.length ? posts.map((p) => `-# ${plaza.line(p, interaction.client)}`) : ['-# quiet right now · be the first to say hi!']),
      note ? `-# ${note}` : ''].filter(Boolean).join('\n'),
    components: [new ActionRowBuilder().addComponents(
      btn('world:post', 'Say something', '💬', ButtonStyle.Primary), btn('world:refresh', 'Refresh', '🔄'),
      ...(posts.find((p) => p.kind === 'post') ? [btn(`world:like:${posts.find((p) => p.kind === 'post').id}`, 'Like the newest post', '💗'), btn(`world:report:${posts.find((p) => p.kind === 'post').id}`, 'Report it', '🚩')] : []))],
    allowedMentions: { parse: [] },
  };
}

const tabs = (here) => new ActionRowBuilder().addComponents(
  ...[['road', 'World Road', '🗺️'], ['season', 'Season', '🎐'], ['league', 'Leagues', '🏆'], ['event', 'Events', '🎉'], ['plaza', 'Plaza', '🏙️']]
    .map(([k, l, e]) => btn(`world:tab:${k}`, l, e, k === here ? ButtonStyle.Primary : ButtonStyle.Secondary)));
const bar = (f, n = 10) => '▰'.repeat(Math.round(Math.max(0, Math.min(1, f)) * n)) + '▱'.repeat(n - Math.round(Math.max(0, Math.min(1, f)) * n));

async function roadView(interaction) {
  const W = require('../../lib/worldroad');
  const r = await W.get(); const me = await W.myHelp(interaction.user.id); const tops = await W.topServers(3);
  const boss = W.isBoss(r.level) ? W.bossName(r.level) : null;
  const done = r.parts.reduce((s, p) => s + Math.min(1, p.have / p.need), 0) / r.parts.length;
  const share = interaction.guildId ? await W.shareOf(interaction.guildId).catch(() => null) : null;
  const next = W.unlockFor(r.level);
  return {
    content: [`🗺️ **The World Road** · chapter ${W.chapterOf(r.level)} (${r.seasonName}) · level ${r.level} of ${r.chapterEnd}${boss ? ` · 🐉 **${boss}**` : ''}`,
      `-# ${bar(done)} ${Math.round(done * 100)}% · ${W.line(r.parts)}`,
      `-# this level unlocks for everyone: ${next.text} · finish the chapter this season and everyone who helped gets 🏆 **The Golden Cup** · the road never resets`,
      share && share.mine ? `-# ☕ this café's share this season: ${share.pct}% (${share.mine})` : '',
      `-# everyone in every server moves it: brewing, orders, errands, reviews, latte art · each level pays everyone who helped ${W.PAY.level} credits (top 3: +${W.PAY.top})${boss ? ' · this boss gives everyone who helps a 🌟 Star Crate' : ''}`,
      `-# you: ${me.level} on this level · ${me.season} this season over ${me.levels} level${me.levels === 1 ? '' : 's'}`,
      tops.length ? `-# 🏅 busiest servers: ${tops.map((t, i) => `${['🥇', '🥈', '🥉'][i]} ${interaction.client.guilds.cache.get(t.guild_id)?.name ?? 'a café'} (${t.n})`).join(' · ')}` : ''].filter(Boolean).join('\n'),
    components: [tabs('road'), new ActionRowBuilder().addComponents(btn('world:tab:map', 'World map', '🗾'))], files: [], allowedMentions: { parse: [] },
  };
}
// v1.3 #64, #81: the world map (with your passport stamps ringed in gold)
async function mapView(interaction) {
  const M = require('../../lib/worldmap');
  const here = require('../../lib/install').here(interaction) ? interaction.guildId : null;
  const d = await M.data(interaction.user.id); const sp = M.layout(d, { here });
  const pic = await M.picture(interaction.user.id, { here, data: d });
  const hqs = sp.filter((s) => s.kind === 'hq');
  return {
    content: ['🗾 **The Airi world map**',
      `-# ✨ the Grand Café is the flagship${d.main ? ` (${d.main.name})` : ''} · 🗼 ${hqs.length} Regional HQ${hqs.length === 1 ? '' : 's'}${hqs.length ? `: ${hqs.slice(0, 6).map((h) => h.name).join(' · ')}` : ''}`,
      `-# 🏠 every open café has a plot and grows with its level · 💡 lit windows = busy this month · ⭐ trophies · 🟡 your passport stamps (${d.stamps.size})${sp.some((s) => s.here) ? ' · 📍 your café' : ''} · the busiest get their name on the map`].join('\n'),
    files: pic ? [pic] : [], attachments: [], components: [tabs('map')], allowedMentions: { parse: [] },
  };
}

async function seasonView(interaction, note = '') {
  const S = require('../../lib/seasons');
  const m = await S.mine(interaction.user.id);
  const next = Math.min(S.TIERS, m.tier + 1);
  const left = Math.max(0, Math.ceil((new Date(m.season.ends) - Date.now()) / 86400e3));
  const coming = [];
  for (let t = next; t <= Math.min(S.TIERS, next + 3); t += 1) coming.push(`${t}: ${S.reward(t).text}`);
  const unclaimed = m.tier - m.claimed;
  return {
    content: [`🎐 **${m.season.name}** · ends in ${left} day${left === 1 ? '' : 's'}`,
      `-# your season pass: tier **${m.tier}** of ${S.TIERS} · ${m.points} points · ${bar(m.into / S.PER_TIER)} ${m.into}/${S.PER_TIER} to the next tier`,
      `-# today: ${m.today}/${S.DAILY_CAP} points · everything you do counts (brewing, orders, errands, games, your daily…) · it's free, for everyone`,
      `-# coming up · ${coming.join(' · ')}`,
      (await S.multiplier()) > 1 ? `-# 🎉 a world event is on: ×${await S.multiplier()} season points!` : '',
      note ? `-# ${note}` : ''].filter(Boolean).join('\n'),
    components: [new ActionRowBuilder().addComponents(btn('world:claim', unclaimed > 0 ? `Claim ${unclaimed} tier${unclaimed === 1 ? '' : 's'}` : 'Nothing to claim', '🎁', ButtonStyle.Success, unclaimed <= 0)), tabs('season')],
    files: [], allowedMentions: { parse: [] },
  };
}

// Café divisions by this week's rank (Diamond top 5%, Gold next 15%, Silver next 30%, Bronze the rest) and the top baristas
// v1.3 (#52, #41): the café leagues in four divisions by size, and the world rankings (weekly or all-time)
async function leagueView(interaction, board = 'cafes') {
  const living = require('../../lib/living');
  const gid = require('../../lib/install').here(interaction) ? interaction.guildId : null;
  const div = gid ? await living.divisionOf(gid) : living.DIVISIONS[3];
  const medal = (i) => ['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`;
  const since = living.monday();
  const B = {
    cafes: ['☕ Cafés', 'cups served this week'],
    baristas: ['🫖 Baristas', 'brews this week (+1 for each perfect one)', `SELECT barista_id AS u, count(*) + count(*) FILTER (WHERE quality = 'perfect') AS n FROM orders WHERE status = 'served' AND barista_id IS NOT NULL AND barista_id NOT LIKE 'npc:%' AND barista_id NOT IN ('airi', 'deleted') AND barista_id <> user_id AND served_at > $1 GROUP BY 1`],
    alltime: ['🏅 All-time baristas', 'every brew ever', `SELECT barista_id AS u, count(*) AS n FROM orders WHERE status = 'served' AND barista_id IS NOT NULL AND barista_id NOT LIKE 'npc:%' AND barista_id NOT IN ('airi', 'deleted') AND barista_id <> user_id AND $1::timestamptz IS NOT NULL GROUP BY 1`],
    critics: ['📝 Critics', 'reviews written this week', "SELECT user_id AS u, count(*) AS n FROM reviews WHERE user_id <> 'critic' AND at > $1 GROUP BY 1"],
    collectors: ['📖 Collectors', 'different things collected (all-time)', 'SELECT user_id AS u, count(*) AS n FROM collection WHERE $1::timestamptz IS NOT NULL GROUP BY 1'],
    suppliers: ['🧺 Suppliers', 'errands run this week', 'SELECT user_id AS u, sum(done) AS n FROM errands WHERE day >= $1::date GROUP BY 1'],
    builders: ['🧱 Builders', 'help given to town buildings (all-time)', 'SELECT user_id AS u, sum(amount) AS n FROM town_help WHERE $1::timestamptz IS NOT NULL GROUP BY 1'],
  };
  const b = B[board] ?? B.cafes;
  let lines;
  if (board === 'cafes') {
    const top = await living.divisionStandings(div.key, 8);
    const mine = gid ? (await living.divisionStandings(div.key, 1000)).find((t) => t.guild_id === gid) : null;
    lines = [`-# ${div.emoji} **${div.name} league**${gid ? ' (your café\'s division)' : ''} · divisions by size: ${living.DIVISIONS.map((d) => `${d.emoji} ${d.name}`).join(' · ')} · top 3 each week get a trophy`,
      ...(top.length ? top.map((t, i) => `-# ${medal(i)} ${(t.name ?? 'a café').slice(0, 30)} · ${t.cups} cup${t.cups === 1 ? '' : 's'}`) : ['-# nobody yet this week!']),
      mine && mine.rank > 8 ? `-# your café: #${mine.rank} · ${mine.cups} cups` : ''];
  } else {
    const r = (await query(`${b[2]} ORDER BY n DESC LIMIT 8`, [since])).rows;
    lines = r.length ? r.map((x, i) => `-# ${medal(i)} <@${x.u}> · ${x.n}`) : ['-# nobody yet!'];
  }
  return {
    content: [`🏆 **The leagues & rankings** · ${b[0]}`, `-# ${b[1]}`, ...lines.filter(Boolean)].join('\n'),
    components: [tabs('league'), new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('world:rank').setPlaceholder('Another ranking…')
      .addOptions(Object.entries(B).map(([k, v]) => ({ label: v[0].replace(/^\S+ /, ''), value: k, emoji: v[0].split(' ')[0], description: v[1].slice(0, 100), default: k === board }))))],
    files: [], allowedMentions: { parse: [] },
  };
}

async function eventView(interaction) {
  const e = (await query("SELECT value FROM bot_state WHERE key = 'world_event'")).rows[0]?.value;
  const on = e && e.until > Date.now();
  const fest = require('../../lib/festival').current?.();
  const W = require('../../lib/worldroad'); const r = await W.get();
  const toBoss = 10 - ((r.level - 1) % 10) - 1;
  return {
    content: ['🎉 **In the Airi world right now**',
      on ? `-# 🎉 **${e.name}** · ×${e.mult} season points · until <t:${Math.floor(e.until / 1000)}:R>` : '-# no world event right now · they come with festivals and special days',
      on ? await require('../../lib/worldgoal').line().then((l) => (l ? `-# ${l}` : '')) : '', // v1.3 #50
      ((a) => (a ? `-# ${a.emoji} art event **${a.name}**: three ${a.glaze.name} cups drop only now (crates and brewing)` : ''))(require('../../lib/worldgoal').artNow()), // v1.3 #55
      fest ? `-# 🎪 festival in every café: **${fest.name}** · **/world festival**` : '',
      W.isBoss(r.level) ? '-# 🐉 a World Road boss is here! **/world road**' : `-# 🐉 next World Road boss in ${toBoss} level${toBoss === 1 ? '' : 's'}`,
      await require('../../lib/critictour').line().then((l) => (l ? `-# ${l}` : '')), // v1.3 #53
      '-# 🕵️ the weekly mystery regular visits every café · solve the clues first'].filter(Boolean).join('\n'),
    components: [tabs('event')], files: [], allowedMentions: { parse: [] },
  };
}

// The 1st of every month: the barista championship (licensed baristas, last month's brews and perfect brews)
async function championship(client) {
  const from = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 1, 1));
  const to = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));
  const top = (await query(`SELECT o.barista_id, count(*)::int AS n, count(*) FILTER (WHERE quality = 'perfect')::int AS p FROM orders o
    JOIN licences l ON l.user_id = o.barista_id AND NOT l.revoked
    WHERE o.status = 'served' AND o.barista_id <> o.user_id AND o.served_at >= $1 AND o.served_at < $2
    GROUP BY o.barista_id ORDER BY count(*) + 2 * count(*) FILTER (WHERE quality = 'perfect') DESC LIMIT 3`, [from, to])).rows;
  const prize = [500, 300, 150];
  const names = [];
  for (const [i, t] of top.entries()) {
    await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ('0', $1, $2) ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $2`, [t.barista_id, prize[i]]);
    await require('../../lib/collect').grantCrate(t.barista_id, i === 0 ? 'season' : 'star');
    if (i === 0) await require('../../lib/achieve').award(t.barista_id, 'champion_barista').catch(() => {});
    await require('../../lib/notes').add(t.barista_id, `🏆 You placed #${i + 1} in the barista championship! +${prize[i]} credits and a crate`);
    const u = await client.users.fetch(t.barista_id).catch(() => null);
    names.push(`${['🥇', '🥈', '🥉'][i]} ${u?.globalName ?? u?.username ?? 'a barista'}`);
  }
  if (names.length) await plaza.add('event', `the barista championship of ${from.toLocaleString('en', { month: 'long', timeZone: 'UTC' })}: ${names.join(' · ')}`);
  return top;
}

// Every Monday: the café of the week (most happy guests this week, not just the most orders)
async function pickCafeOfWeek(client) {
  const r = (await query(`SELECT o.guild_id, count(*)::int AS cups, count(DISTINCT COALESCE(o.for_user, o.user_id))::int AS guests,
      COALESCE(avg(rv.stars), 4)::float AS stars
    FROM orders o JOIN cafes c ON c.guild_id = o.guild_id
    LEFT JOIN reviews rv ON rv.order_id = o.id
    WHERE o.status = 'served' AND o.served_at > now() - interval '7 days' AND NOT c.popup AND o.npc IS NULL
    GROUP BY o.guild_id HAVING count(DISTINCT COALESCE(o.for_user, o.user_id)) >= 3
    ORDER BY (count(DISTINCT COALESCE(o.for_user, o.user_id)) * 3 + count(*)) * COALESCE(avg(rv.stars), 4) DESC LIMIT 1`)).rows[0];
  if (!r) return null;
  const g = client.guilds.cache.get(r.guild_id);
  const cafe = await require('../../lib/cafe').getCafe(r.guild_id);
  await query("INSERT INTO bot_state (key, value) VALUES ('cotw', $1) ON CONFLICT (key) DO UPDATE SET value = $1",
    [JSON.stringify({ gid: r.guild_id, name: cafe.name, at: Date.now(), cups: r.cups, guests: r.guests })]);
  await query('UPDATE cafes SET cotw = cotw + 1, till = till + 300 WHERE guild_id = $1', [r.guild_id]);
  await plaza.add('cotw', `${cafe.name}${g ? ` (${g.name})` : ''} is the café of the week! ${r.guests} happy guests, ${r.cups} cups`, { guildId: r.guild_id });
  await require('../../lib/branch').give(r.guild_id, 'cotw', 'café of the week');
  for (const ch of await require('../../lib/hq').allChannels(client, 'plaza').catch(() => [])) await ch.send({ content: `🌟 **Café of the week: ${cafe.name}** · visit them with **/visit**`, allowedMentions: { parse: [] } }).catch(() => {}); // #48
  await require('../../lib/cafelog').log(client, r.guild_id, { content: `🌟 **${cafe.name} is the café of the week in the Airi world!**\n-# ${r.guests} happy guests and ${r.cups} cups this week · +300 credits in the till · cafés everywhere can visit with **/visit**` }).catch(() => {});
  return r;
}

module.exports = {
  data: anywhere(new SlashCommandBuilder()
    .setName('world')
    .setDescription('The Airi world: the Plaza, the café of the week, seasons and the world road 🌍')
    .addSubcommand((s) => s.setName('plaza').setDescription('The Plaza: what\'s happening everywhere'))
    .addSubcommand((s) => s.setName('road').setDescription('The World Road: one road for everyone, every server'))
    .addSubcommand((s) => s.setName('map').setDescription('The world map: every café, the HQs, the Grand Café and your stamps'))
    .addSubcommand((s) => s.setName('season').setDescription('This season and your free season pass'))
    .addSubcommand((s) => s.setName('league').setDescription('The leagues: cafés and baristas this week'))
    .addSubcommand((s) => s.setName('event').setDescription('What\'s on in the Airi world right now'))
    .addSubcommand((s) => s.setName('festival').setDescription('The seasonal festival in this café: drinks, goal and badge'))
    .addSubcommand((s) => s.setName('recipe').setDescription('Suggest a new drink: the most-voted idea joins every menu, with your name')
      .addStringOption((o) => o.setName('kind').setDescription('Hot or cold?').setRequired(true).addChoices({ name: '☕ hot', value: 'hot' }, { name: '🧊 cold', value: 'cold' })))),

  plazaView, pickCafeOfWeek, championship, roadView, mapView, seasonView, leagueView, eventView,

  async execute(interaction) {
    const sub = interaction.options.getSubcommand(false) ?? 'plaza';
    if (sub === 'festival') {
      if (!require('../../lib/install').here(interaction)) return interaction.reply({ content: '🎪 Festivals happen in server cafés ☕', flags: eph });
      return require('./festival').execute(interaction); // v1.3: was /festival
    }
    if (sub === 'recipe') { // v1.3 #70
      return interaction.showModal(new ModalBuilder().setCustomId(`world:idea:${interaction.options.getString('kind')}`).setTitle('Your recipe idea').addComponents(
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('n').setLabel('The drink\'s name').setStyle(TextInputStyle.Short).setMaxLength(30).setRequired(true)),
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('a').setLabel('What\'s in it? (one or two lines)').setStyle(TextInputStyle.Paragraph).setMaxLength(160).setRequired(true))));
    }
    if (sub === 'map') { await interaction.deferReply({ flags: eph }); return interaction.editReply(await mapView(interaction)); } // v1.3 #81
    if (sub === 'road') { await interaction.deferReply({ flags: eph }); return interaction.editReply(await roadView(interaction)); }
    if (sub === 'season') { await interaction.deferReply({ flags: eph }); return interaction.editReply(await seasonView(interaction)); }
    if (sub === 'league') { await interaction.deferReply({ flags: eph }); return interaction.editReply(await leagueView(interaction)); }
    if (sub === 'event') { await interaction.deferReply({ flags: eph }); return interaction.editReply(await eventView(interaction)); }
    if (sub === 'plaza') {
      if (await plazaOff(require('../../lib/install').here(interaction) ? interaction.guildId : null)) return interaction.reply({ content: '🏙️ The staff here switched the Plaza off for this server.', flags: eph });
      return interaction.reply({ ...(await plazaView(interaction)), flags: eph });
    }
    return null;
  },

  components: {
    world: async (interaction, [action, a]) => {
      if (action === 'refresh') return interaction.update(await plazaView(interaction));
      if (action === 'claim') {
        await interaction.deferUpdate();
        const got = await require('../../lib/seasons').claim(interaction.user.id);
        return interaction.editReply(await seasonView(interaction, got.length ? `🎁 claimed: ${got.map((g) => `tier ${g.tier} · ${g.text}`).join(' · ')}` : 'nothing new to claim yet'));
      }
      if (action === 'tab') {
        await interaction.deferUpdate();
        const v = { map: mapView, road: roadView, season: seasonView, league: leagueView, event: eventView, plaza: plazaView }[a] ?? plazaView;
        return interaction.editReply({ attachments: [], ...(await v(interaction)) });
      }
      if (action === 'rank') return interaction.update(await leagueView(interaction, interaction.values[0]));
      if (action === 'idea') {
        const r = await require('../../lib/club').suggest(interaction.client, interaction.user, interaction.fields.getTextInputValue('n').trim(), interaction.fields.getTextInputValue('a').trim(), a === 'hot');
        return interaction.reply({ content: r.error ? `💡 ${r.error}` : `💡 **Thank you!** Your idea is up for votes${r.posted ? ' in the community server\'s #recipe-ideas' : ''} · the most-voted one joins every menu on the 15th`, flags: eph });
      }
      if (action === 'report') { // v1.3 #89: a report hides a post after 3 people report it, and tells the owner
        const r = (await query(`UPDATE plaza SET reports = array_append(reports, $2) WHERE id = $1 AND NOT ($2 = ANY(reports)) RETURNING cardinality(reports) AS n, text, user_id`, [Number(a), interaction.user.id])).rows[0];
        if (r) {
          await require('../../lib/audit').log('report', { actor: interaction.user.id, target: r.user_id, data: { plaza: Number(a), text: r.text } });
          if (r.n >= 3) await query('UPDATE plaza SET hidden = true WHERE id = $1', [Number(a)]);
          const owners = await require('../dev/showroom').ownerIds(interaction.client).catch(() => []);
          for (const o of owners.slice(0, 2)) (await interaction.client.users.fetch(o).catch(() => null))?.send(`🚩 A Plaza post was reported (${r.n}×${r.n >= 3 ? ', now hidden' : ''}): "${r.text}" by <@${r.user_id}> · \`airi mute @user\` if needed`).catch(() => {});
        }
        return interaction.reply({ content: '🚩 Thank you, the post was reported. Airi\'s team will look at it.', flags: eph });
      }
      if (action === 'like') { const ok = await plaza.like(Number(a), interaction.user.id); return interaction.update(await plazaView(interaction, ok ? '💗 liked' : 'you liked it already')); }
      if (action === 'post') {
        const why = await plaza.canPost(interaction.user.id);
        if (why) return interaction.reply({ content: `💬 ${why}`, flags: eph });
        return interaction.showModal(new ModalBuilder().setCustomId('world:send').setTitle('Say something on the Plaza').addComponents(new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('t').setLabel('Kind words only, everyone can read it').setStyle(TextInputStyle.Short).setMaxLength(plaza.MAX_LEN).setRequired(true))));
      }
      if (action === 'send') {
        const t = interaction.fields.getTextInputValue('t').trim().replace(/\s+/g, ' ');
        const why = await plaza.canPost(interaction.user.id);
        if (why) return interaction.reply({ content: `💬 ${why}`, flags: eph });
        if (require('../../lib/wordfilter').isBad(t) || /discord\.gg|https?:\/\//i.test(t)) return interaction.reply({ content: '💬 No links, and kind words only, please.', flags: eph });
        await plaza.add('post', t, { userId: interaction.user.id, guildId: require('../../lib/install').here(interaction) ? interaction.guildId : null });
        return interaction.reply({ ...(await plazaView(interaction, '✅ posted')), flags: eph });
      }
      return interaction.deferUpdate();
    },
  },

  setup(client) {
    require('../../lib/worldroad').setClient(client);
    require('../../lib/cafenews').setup(client); // v1.3 #103, #107
    require('../../lib/community').setup(client);
    require('../../lib/hqleague').setup(client); // v1.3 #18: HQ league, mini events
    { const go = require('../../lib/worldgoal').setup(); client.once('ready', () => go().catch(() => {})); } // v1.3 #50 #55
    { const go = require('../../lib/critictour').setup(); client.once('ready', () => go().catch(() => {})); } // v1.3 #53
    require('../../lib/club').setup(client); // v1.3 #69 story club, #70 recipe ideas // v1.3: Plaza digest, hub events, gazette, member/barista of the week/month, founders
    client.once('ready', () => require('../../lib/collect').loadGuests().catch(() => {})); // v1.3 #119 guest cups
    scheduler.on('world.month', async (c) => {
      await championship(c).catch((e) => console.warn('[championship]', e.message));
      await require('../../lib/seasons').close(c).catch((e) => console.warn('[season]', e.message));
      const n = new Date(); await scheduler.schedule('world.month', new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + 1, 1, 13)));
    });
    scheduler.on('world.daily', async (c) => {
      await require('../../lib/seasons').close(c).catch((e) => console.warn('[season]', e.message));
      await require('../../lib/diary').write().catch((e) => console.warn('[diary]', e.message));
      await scheduler.schedule('world.daily', new Date(Date.now() + 86400e3));
    });
    scheduler.on('world.cotw', async (c) => {
      await pickCafeOfWeek(c).catch((e) => console.warn('[cotw]', e.message));
      const next = new Date(); next.setUTCDate(next.getUTCDate() + ((8 - next.getUTCDay()) % 7 || 7)); next.setUTCHours(12, 0, 0, 0);
      await scheduler.schedule('world.cotw', next);
    });
    client.once('ready', async () => {
      for (const [kind, at] of [['world.month', () => { const n = new Date(); return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + 1, 1, 13)); }], ['world.daily', () => new Date(Date.now() + 3600e3)]]) {
        const h = await query('SELECT 1 FROM jobs WHERE kind = $1 AND NOT done LIMIT 1', [kind]).catch(() => null);
        if (h && !h.rowCount) await scheduler.schedule(kind, at());
      }
      const has = await query("SELECT 1 FROM jobs WHERE kind = 'world.cotw' AND NOT done LIMIT 1").catch(() => null);
      if (has && !has.rowCount) {
        const next = new Date(); next.setUTCDate(next.getUTCDate() + ((8 - next.getUTCDay()) % 7 || 7)); next.setUTCHours(12, 0, 0, 0);
        await scheduler.schedule('world.cotw', next);
      }
    });
  },
};
