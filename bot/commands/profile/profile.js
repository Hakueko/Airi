// /profile: your card (avatar, level, credits, pet, coffee buddy, badges, bio), and /profile bio to write your line
const { SlashCommandBuilder, MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { WORLD } = require('../../lib/world'); // v1.3: players, pets, badges… are global
const { query } = require('../../db');
const levels = require('../../lib/levels');
const { PETS } = require('../../lib/pets');
const { profileCard } = require('../../lib/profilecard');
const wordfilter = require('../../lib/wordfilter');

// ---------- v1.3: Wrapped (#109), moment postcards (#110), reminders (#116) ----------
async function wrapped(interaction, uid = interaction.user.id, year = interaction.options?.getInteger?.('year') ?? new Date().getUTCFullYear()) {
  await interaction.deferReply();
  const W = require('../../lib/wrapped'); const { ITEM } = require('../../lib/cafe'); const C = require('../../lib/collect');
  const s = await W.player(uid, year);
  if (!s.ordered && !s.brewed && !s.finds) return interaction.editReply({ content: `🎁 Nothing to wrap for ${year} yet · order, brew and collect, and your year fills up!` });
  const top = s.top ? await interaction.client.users.fetch(s.top.barista_id).catch(() => null) : null;
  const rows = [
    ['Drinks you ordered', `${s.ordered}`], ['Drinks you brewed', `${s.brewed}${s.perfect ? ` · ${s.perfect} perfect` : ''}`],
    ['Your favourite', s.fav && ITEM[s.fav.item] ? `${ITEM[s.fav.item].name} ×${s.fav.n}` : '–'],
    ['Your best day', s.day ? `${W.fmtDay(s.day.d)} · ${s.day.n} drinks` : '–'],
    ['Rarest find', s.rarest ? `${s.rarest.name} (${C.RARITY[s.rarest.rarity].name})` : '–'],
    ['Your favourite barista', top ? (top.globalName ?? top.username) : 'Airi herself'],
  ];
  const name = interaction.user.globalName ?? interaction.user.username;
  const pic = await W.card({ title: name, sub: `${s.cafes} café${s.cafes === 1 ? '' : 's'} · ${s.finds} things found · ${s.achievements} achievements`, rows, year });
  return interaction.editReply({ content: `🎁 **${name}'s Airi Wrapped ${year}**\n-# your year in the café · share it anywhere`, files: pic ? [pic] : [] });
}
async function moments(interaction, pickId = null) {
  const M = require('../../lib/moments');
  const list = await M.list(interaction.user.id);
  const eph = MessageFlags.Ephemeral;
  if (!list.length) return interaction.reply({ content: '💌 **No moment postcards yet** · your licence, a legendary find, a big set or a world boss: each becomes a postcard here.', flags: eph });
  const m = list.find((x) => String(x.id) === String(pickId)) ?? list[0];
  const pic = await M.postcard(m, interaction.user.globalName ?? interaction.user.username);
  const payload = {
    content: [`💌 **Your moments** · ${list.length} postcard${list.length === 1 ? '' : 's'}`, `-# ${M.KIND[m.kind]?.emoji ?? '💌'} ${m.title}${m.detail ? ` · ${m.detail}` : ''}`].join('\n'),
    files: pic ? [pic] : [], attachments: [], flags: eph,
    components: [
      new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('profile:moment').setPlaceholder('Another postcard…')
        .addOptions(list.slice(0, 25).map((x) => ({ label: x.title.slice(0, 100), value: String(x.id), description: new Date(x.at).toISOString().slice(0, 10), emoji: M.KIND[x.kind]?.emoji ?? '💌', default: x.id === m.id })))),
      new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`profile:share:${m.id}`).setLabel('Share it here').setEmoji('📮').setStyle(ButtonStyle.Secondary)),
    ],
  };
  return pickId ? interaction.update(payload) : interaction.reply(payload);
}
async function reminders(interaction) {
  const R = require('../../lib/reminders');
  const on = await R.of(interaction.user.id);
  return interaction.reply({
    content: ['⏰ **Your reminders**', '-# Airi DMs you only for the ones you pick · pick none to turn them all off',
      ...Object.entries(R.KINDS).map(([k, x]) => `-# ${on.has(k) ? '✅' : '▫️'} ${x.emoji} ${x.name}: ${x.about}`)].join('\n'),
    flags: MessageFlags.Ephemeral,
    components: [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('profile:remind').setPlaceholder('Pick your reminders…').setMinValues(0).setMaxValues(Object.keys(R.KINDS).length)
      .addOptions(Object.entries(R.KINDS).map(([k, x]) => ({ label: x.name, value: k, description: x.about.slice(0, 100), emoji: x.emoji, default: on.has(k) }))))],
  });
}

async function titlePage(interaction, note = '') {
  const T = require('../../lib/titles'); const uid = interaction.user.id;
  await T.checkBooster(interaction.client, uid).catch(() => {});
  const [list, fr, w] = await Promise.all([T.earned(uid), T.frames(uid), T.wearing(uid)]);
  const payload = {
    content: [`🏷️ **Your title and frame**`, `-# wearing: ${w.title ? `**${require('../../lib/achieve').ACH[w.title]?.name}**` : 'your level rank'} · ${w.frame ? T.FRAMES[w.frame].name.toLowerCase() : 'no frame'}`,
      `-# every achievement is a title (${list.length} so far) · frames: ${Object.entries(T.FRAMES).filter(([k]) => k !== 'none').map(([k, f]) => `${fr.includes(k) ? '✅' : '▫️'} ${f.name.replace(' frame', '')} (${f.about})`).join(' · ')}`, note ? `-# ${note}` : ''].filter(Boolean).join('\n'),
    flags: MessageFlags.Ephemeral,
    components: [
      ...(list.length ? [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('profile:title').setPlaceholder('Wear a title…')
        .addOptions([{ label: 'My level rank (no title)', value: '-', emoji: '🪪' }, ...list.slice(-24).map((t) => ({ label: t.name.slice(0, 100), value: t.key, emoji: t.emoji, default: t.key === w.title }))]))] : []),
      new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('profile:frame').setPlaceholder('Pick a frame…')
        .addOptions(fr.map((k) => ({ label: T.FRAMES[k].name, value: k, default: k === (w.frame ?? 'none') })))),
    ],
  };
  return note ? interaction.update(payload) : interaction.reply(payload);
}

// guild: null when Airi isn't in this server (installed on someone's account) or in DMs: the world view
async function gather(guild, user) {
  const gid = guild?.id ?? WORLD; const uid = user.id;
  const [w, orders, badges, pet, buddy, bio] = await Promise.all([
    query('SELECT xp, credits FROM wallets WHERE guild_id = $1 AND user_id = $2', [WORLD, uid]),
    query("SELECT count(*)::int AS n FROM orders WHERE user_id = $1 AND status = 'served'", [uid]), // every café
    query('SELECT count(*)::int AS n FROM badges WHERE guild_id = $1 AND user_id = $2', [WORLD, uid]),
    query('SELECT type, name, wearing FROM pets WHERE guild_id = $1 AND user_id = $2', [WORLD, uid]),
    query(`SELECT CASE WHEN a = $2 THEN b ELSE a END AS friend, total FROM coffee_dates
           WHERE guild_id = $1 AND (a = $2 OR b = $2) AND total > 0 ORDER BY total DESC LIMIT 1`, [gid, uid]),
    query('SELECT bio FROM users WHERE user_id = $1', [uid]),
  ]);
  const xp = w.rows[0]?.xp ?? 0;
  const lv = levels.fromXp(xp);
  const p = pet.rows[0];
  // married? then the partner shows instead of the coffee buddy
  const partner = await require('../../lib/bonds').partnerOf(gid, uid);
  const friendId = partner?.id ?? buddy.rows[0]?.friend;
  const friend = friendId && guild ? await guild.members.fetch(friendId).catch(() => null) : null;
  const member = guild ? await guild.members.fetch(uid).catch(() => null) : null;
  return {
    name: member?.displayName ?? user.username,
    avatar: (member ?? user).displayAvatarURL({ extension: 'png', size: 128 }),
    level: lv.level, rank: levels.rankOf(lv.level).name, into: lv.into, need: lv.need,
    credits: w.rows[0]?.credits ?? 0, orders: orders.rows[0].n, badges: badges.rows[0].n,
    position: guild ? await levels.position(gid, uid) : null, bio: bio.rows[0]?.bio ?? '',
    pet: p && PETS[p.type] ? { file: `${p.type}${p.wearing ? `-${p.wearing}` : ''}`, name: p.name, species: PETS[p.type].name } : null,
    buddy: friend?.displayName ?? null, married: Boolean(partner), rankEmoji: levels.rankOf(lv.level).emoji,
    // v1.3: the Airi world on the card
    ...(await (async () => {
      const [show, col, lic, fav, st, wear] = await Promise.all([
        query("SELECT showcase FROM wallets WHERE guild_id = '0' AND user_id = $1", [uid]),
        query('SELECT count(*)::int AS n FROM collection WHERE user_id = $1', [uid]),
        require('../../lib/licence').get(uid),
        query("SELECT item, count(*)::int AS n FROM orders WHERE user_id = $1 AND status = 'served' GROUP BY item ORDER BY n DESC LIMIT 1", [uid]),
        query('SELECT count(*)::int AS n FROM passport WHERE user_id = $1', [uid]).catch(() => ({ rows: [{ n: 0 }] })),
        require('../../lib/titles').wearing(uid),
      ]);
      const T = require('../../lib/titles'); const { ITEM } = require('../../lib/cafe');
      return { showcase: show.rows[0]?.showcase ?? [], collected: col.rows[0].n, licence: lic && !lic.revoked ? require('../../lib/licence').label(lic).replace(/^\S+ /, '') : null,
        fav: fav.rows[0] ? ITEM[fav.rows[0].item]?.name ?? null : null, stamps: st.rows[0]?.n ?? 0,
        title: wear.title ? (require('../../lib/achieve').ACH[wear.title]?.name ?? null) : null, frame: wear.frame ? T.FRAMES[wear.frame] : null };
    })()),
  };
}

// v1.3: achievements, newest first, and the closest ones still to get
async function achievements(interaction) {
  const A = require('../../lib/achieve'); const B = require('../../lib/badges');
  const who = interaction.options.getUser('user') ?? interaction.user;
  const got = (await query("SELECT badge, earned_at FROM badges WHERE guild_id = '0' AND user_id = $1 ORDER BY earned_at DESC", [who.id])).rows;
  const have = new Set(got.map((g) => g.badge));
  const stats = new Map((await query('SELECT stat, n FROM player_stats WHERE user_id = $1', [who.id])).rows.map((r) => [r.stat, Number(r.n)]));
  const next = [];
  for (const [stat, tiers] of Object.entries(A.STAT_TIERS)) {
    const t = tiers.find((x) => !have.has(x.key));
    if (t) next.push({ ...A.ACH[t.key], n: stats.get(stat) ?? 0, need: t.n, frac: (stats.get(stat) ?? 0) / t.n });
  }
  next.sort((a, b) => b.frac - a.frac);
  const total = A.COUNT() + Object.keys(B.BADGES).filter((k) => !A.ACH[k]).length;
  return interaction.reply({
    content: [`🏆 **${who.id === interaction.user.id ? 'Your' : `${who.globalName ?? who.username}'s`} achievements** · ${got.length} of ${total}`,
      ...got.slice(0, 8).map((g) => { const i = B.info(g.badge); return i ? `-# ${i.emoji} **${i.name}** · ${i.about}` : null; }).filter(Boolean),
      got.length > 8 ? `-# …and ${got.length - 8} more` : '',
      next.length ? '**Almost there**' : '',
      ...next.slice(0, 4).map((x) => `-# ${x.emoji} ${x.name} · ${x.about} · ${Math.min(x.n, x.need)}/${x.need} · +${x.reward} credits`)].filter(Boolean).join('\n'),
    flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] },
  });
}

module.exports = {
  wrapped,
  gather,
  data: require('../../lib/install').anywhere(new SlashCommandBuilder())
    .setName('profile')
    .setDescription('Your café profile card: one profile in every server 🪪')
    .addSubcommand((s) => s.setName('view').setDescription("See your profile (or someone else's)")
      .addUserOption((o) => o.setName('user').setDescription('Whose profile? (yours if empty)')))
    .addSubcommand((s) => s.setName('bio').setDescription('Write a short line about yourself for your profile'))
    .addSubcommand((s) => s.setName('wallet').setDescription('Your credits and what you earned today').addUserOption((o) => o.setName('user').setDescription('Whose wallet? (yours if empty)')))
    .addSubcommand((s) => s.setName('achievements').setDescription('Your achievements, and what\'s next').addUserOption((o) => o.setName('user').setDescription('Someone else\'s')))
    .addSubcommand((s) => s.setName('passport').setDescription('A stamp for every café you\'ve visited').addBooleanOption((o) => o.setName('share').setDescription('Show it to the channel (it lists the café names)')))
    .addSubcommand((s) => s.setName('loyalty').setDescription('Your loyalty card: 10 stamps = a free drink'))
    .addSubcommand((s) => s.setName('wrapped').setDescription('Your Airi Wrapped: your year in the café, as a picture to share')
      .addIntegerOption((o) => o.setName('year').setDescription('Which year (this one if empty)').setMinValue(2025).setMaxValue(2100)))
    .addSubcommand((s) => s.setName('moments').setDescription('Your moment postcards: licence, rare finds, bosses, sets'))
    .addSubcommand((s) => s.setName('reminders').setDescription('Pick the reminders Airi may DM you (all off by default)'))
    .addSubcommand((s) => s.setName('title').setDescription('Wear one of your achievements as a title, and pick a frame for your card'))
    .addSubcommand((s) => s.setName('privacy').setDescription('What Airi keeps about you, and deleting your data')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand(false) ?? 'view';
    // v1.3: /wallet, /passport and /loyalty live here now
    if (sub === 'wallet') return require('../cafe/wallet').execute(interaction);
    if (sub === 'passport') return require('../cafe/passport').execute(interaction);
    if (sub === 'loyalty') return require('../cafe/loyalty').execute(interaction);
    if (sub === 'achievements') return achievements(interaction);
    if (sub === 'wrapped') return wrapped(interaction);
    if (sub === 'moments') return moments(interaction);
    if (sub === 'reminders') return reminders(interaction);
    if (sub === 'title') return titlePage(interaction);
    if (sub === 'privacy') return require('../../lib/privacy').view(interaction);
    if (sub === 'bio') {
      const now = (await query('SELECT bio FROM users WHERE user_id = $1', [interaction.user.id])).rows[0]?.bio ?? '';
      return interaction.showModal(new ModalBuilder().setCustomId('profile:bio').setTitle('About you').addComponents(
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('bio').setLabel('Your bio (shown on /profile)')
          .setStyle(TextInputStyle.Paragraph).setMaxLength(90).setRequired(false).setValue(now).setPlaceholder('Matcha lover, night owl, cat person')),
      ));
    }
    const user = interaction.options.getUser('user') ?? interaction.user;
    if (user.bot) return interaction.reply({ content: '🤖 Bots don\'t have a café profile.', flags: MessageFlags.Ephemeral });
    await interaction.deferReply();
    const o = await gather(require('../../lib/install').here(interaction) ? interaction.guild : null, user);
    const pic = await profileCard(o);
    const line = `-# ${o.rankEmoji} ${o.rank} · level ${o.level} · next level in ${o.need - o.into} XP`;
    const invite = require('../../lib/invite').inviteRow(interaction.client);
    return interaction.editReply(pic ? { content: line, files: [pic], components: invite ? [invite] : [] } : {
      content: [`🪪 **${o.name}** · ${o.rankEmoji} ${o.rank} · level ${o.level} (${o.into}/${o.need} XP)`,
        `🪙 ${o.credits} credits · ☕ ${o.orders} orders · ⭐ ${o.badges} badges${o.position ? ` · #${o.position} here` : ''}`,
        o.bio && `> ${o.bio}`].filter(Boolean).join('\n'),
    });
  },

  components: {
    privacy: (interaction, args) => require('../../lib/privacy').onButton(interaction, args),
    profile: async (interaction, [action, arg]) => {
      if (action === 'moment') return moments(interaction, interaction.values[0]);
      if (action === 'title' || action === 'frame') {
        const T = require('../../lib/titles'); const v = interaction.values[0];
        if (action === 'title') { const ok = v === '-' || (await T.earned(interaction.user.id)).some((t) => t.key === v); if (ok) await T.set(interaction.user.id, { title: v === '-' ? null : v }); }
        else if ((await T.frames(interaction.user.id)).includes(v)) await T.set(interaction.user.id, { frame: v === 'none' ? null : v });
        return titlePage(interaction, 'saved · see it on /profile view');
      }
      if (action === 'share') {
        const M = require('../../lib/moments'); const m = await M.get(arg);
        if (!m || m.user_id !== interaction.user.id) return interaction.reply({ content: '💌 That postcard is gone.', flags: MessageFlags.Ephemeral });
        const pic = await M.postcard(m, interaction.user.globalName ?? interaction.user.username);
        if (!interaction.channel?.send || !require('../../lib/install').here(interaction)) return interaction.reply({ content: '📮 Save the picture and share it anywhere!', files: pic ? [pic] : [], flags: MessageFlags.Ephemeral });
        await interaction.channel.send({ content: `💌 <@${m.user_id}>'s moment: **${m.title}**`, files: pic ? [pic] : [], allowedMentions: { parse: [] } });
        return interaction.reply({ content: '📮 Shared!', flags: MessageFlags.Ephemeral });
      }
      if (action === 'remind') {
        const list = await require('../../lib/reminders').set(interaction.user.id, interaction.values);
        return interaction.update({ content: list.length ? `⏰ **Reminders on:** ${list.map((k) => require('../../lib/reminders').KINDS[k].name.toLowerCase()).join(', ')}` : '⏰ **All reminders off.** Airi won\'t DM you.', components: [] });
      }
      if (action !== 'bio') return;
      const bio = interaction.fields.getTextInputValue('bio').replace(/\s+/g, ' ').trim();
      if (bio && wordfilter.isBad(bio)) return interaction.reply({ content: '✏️ Let\'s keep the bio friendly. Try other words!', flags: MessageFlags.Ephemeral });
      await query(`INSERT INTO users (user_id, bio) VALUES ($1, $2) ON CONFLICT (user_id) DO UPDATE SET bio = $2`, [interaction.user.id, bio || null]);
      return interaction.reply({ content: bio ? '✏️ Bio saved! See it with **/profile view**.' : '✏️ Bio cleared.', flags: MessageFlags.Ephemeral });
    },
  },
};
