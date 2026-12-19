// /counter (v1.3, replaces /shift): the barista's counter.
// board → the open orders on the global order board · shift → clock in or out (the café's own baristas for this café,
// licensed baristas for the global board) · stats → your licence and brews · solo → five regulars in a row, just for you.
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { query } = require('../../db');
const scheduler = require('../../lib/scheduler');
const { getCafe, closedText } = require('../../lib/cafe');
const { duration } = require('../../lib/time');
const barista = require('../../lib/barista');

async function endShift(guildId, userId) {
  const r = await query('UPDATE shifts SET ended_at = now() WHERE guild_id = $1 AND user_id = $2 AND ended_at IS NULL RETURNING *', [guildId, userId]);
  return r.rows[0] ?? null;
}

const summary = (s) => `⏱️ **Shift over** after ${duration(new Date(s.ended_at) - new Date(s.started_at))}\n-# ${s.served} order${s.served === 1 ? '' : 's'} brewed · ${s.earned} credits earned · thank you! ☕`;
const solo = require('../../lib/solo');
const L = require('../../lib/licence');
const board = require('../../lib/board');
const { ITEM } = require('../../lib/cafe');

async function globalShift(interaction) {
  const uid = interaction.user.id;
  const st = await L.state(interaction.client, uid);
  if (!st.ok) return interaction.reply({ content: `🎓 ${L.WHY[st.why]}`, flags: MessageFlags.Ephemeral });
  if (await board.isOnShift(uid)) {
    const s = await board.clockOut(uid);
    return interaction.reply({ content: `⏱️ **Off the board** after ${s.minutes} minutes\n-# thank you for brewing for cafés everywhere ☕`, flags: MessageFlags.Ephemeral });
  }
  await board.clockIn(uid);
  await scheduler.schedule('board.shiftEnd', new Date(Date.now() + board.SHIFT_HOURS * 3600e3 + 5000), { uid });
  const n = (await board.open()).length;
  return interaction.reply({ content: `🟢 **You're on the global board!**\n-# ${L.label(st.licence)} · new orders ping you in the HQ order boards for ${board.SHIFT_HOURS} hours · ${n} open right now · **/counter shift** again to clock out`, flags: MessageFlags.Ephemeral });
}

async function boardPage(interaction) {
  const st = await L.state(interaction.client, interaction.user.id);
  const open = await board.open(5);
  const lines = await Promise.all(open.map(async (o) => {
    const c = await getCafe(o.guild_id);
    return `-# 🧾 #${o.id} · ${ITEM[o.item]?.emoji ?? '☕'} ${ITEM[o.item]?.name ?? o.item} · ${c.name} · waiting since <t:${Math.floor(new Date(o.global_at).getTime() / 1000)}:R>`;
  }));
  const buttons = st.ok ? open.map((o) => new ButtonBuilder().setCustomId(`order:claim:${o.id}`).setLabel(`#${o.id}`).setEmoji(ITEM[o.item]?.emoji ?? '🫖').setStyle(ButtonStyle.Success)) : [];
  return interaction.reply({
    content: ['🧾 **The global order board**', ...(lines.length ? lines : ['-# no orders waiting right now · every café is happy ☕']),
      st.ok ? `-# ${(await board.onShift()).length} barista${(await board.onShift()).length === 1 ? '' : 's'} on shift` : `-# 🎓 ${L.WHY[st.why]}`].join('\n'),
    components: buttons.length ? [new ActionRowBuilder().addComponents(buttons)] : [],
    flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] },
  });
}

async function statsPage(interaction) {
  const l = await L.get(interaction.user.id);
  const n = await barista.brews(interaction.guildId, interaction.user.id);
  const rank = barista.rankFor(n);
  return interaction.reply({
    content: [`${rank.emoji} **${rank.name}** · ${n} brews`,
      l ? `-# 🪪 ${L.label(l)} · ${l.brews} global brew${l.brews === 1 ? '' : 's'} · ${Math.round(l.shift_min / 60)} h on the board · ${l.strikes} strike${l.strikes === 1 ? '' : 's'}`
        : '-# 🎓 no licence yet · train for one in an Airi HQ (**/hq**)'].join('\n'),
    flags: MessageFlags.Ephemeral,
  });
}
const soloRow = (gid, uid) => new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('solo:start').setLabel(`Solo shift · ${solo.left(gid, uid)} left today`)
  .setEmoji('🧑‍🍳').setStyle(ButtonStyle.Primary).setDisabled(solo.left(gid, uid) <= 0));

module.exports = {
  data: require('../../lib/install').anywhere(new SlashCommandBuilder()
    .setName('counter')
    .setDescription('The barista counter: the global order board, shifts and solo shifts ⏱️')
    .addSubcommand((s) => s.setName('board').setDescription('Open orders from cafés everywhere (licensed baristas)'))
    .addSubcommand((s) => s.setName('shift').setDescription('Clock in or out (here, or on the global board with a licence)'))
    .addSubcommand((s) => s.setName('solo').setDescription('A solo shift: five regulars in a row, just for you'))
    .addSubcommand((s) => s.setName('stats').setDescription('Your barista licence, brews and hours'))
    .addSubcommand((s) => s.setName('duo').setDescription('Brew a duo recipe with a friend: you take turns, one step each')
      .addUserOption((o) => o.setName('friend').setDescription('Who brews with you').setRequired(true))
      .addStringOption((o) => o.setName('recipe').setDescription('Which duo drink (a surprise if empty)').addChoices(
        ...Object.entries(require('../../lib/duo').RECIPES).map(([k, r]) => ({ name: `${r.emoji} ${r.name}`, value: k })))))
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand(false) ?? 'shift';
    if (sub === 'board') return boardPage(interaction); // v1.3 #21: the global board works anywhere, even in DMs
    if (!require('../../lib/install').here(interaction) && sub !== 'shift') return interaction.reply({ content: '⏱️ That part of the counter is in servers with Airi · **/counter board** works anywhere', flags: MessageFlags.Ephemeral });
    if (sub === 'stats') return statsPage(interaction);
    if (sub === 'duo') {
      const f = interaction.options.getUser('friend');
      if (f.bot) return interaction.reply({ content: '🤖 Bots can\'t hold a whisk. Pick a friend!', flags: MessageFlags.Ephemeral });
      const r = await require('../../lib/duo').invite(interaction.user.id, f.id, interaction.options.getString('recipe'), interaction.guildId, interaction.channelId);
      if (r.text) return interaction.reply({ content: r.text, flags: MessageFlags.Ephemeral });
      return interaction.reply({ content: r.content, components: r.components, allowedMentions: { users: [f.id] } });
    }
    const gid = interaction.guildId;
    if (sub === 'solo') {
      return interaction.reply({ content: '🧑‍🍳 **Solo shift**\n-# five regulars come in one after another, just for you · brew each one cleanly for combos, tips and hearts', components: [soloRow(gid, interaction.user.id)], flags: MessageFlags.Ephemeral });
    }
    // a licensed barista who isn't one of this café's baristas: the global board shift (anywhere)
    const lic = await L.get(interaction.user.id);
    if (!require('../../lib/install').here(interaction)) return lic ? globalShift(interaction) : interaction.reply({ content: `🎓 ${L.WHY.none}`, flags: MessageFlags.Ephemeral });
    const cafeRole = (await getCafe(gid)).barista_role;
    if (lic && !(cafeRole && interaction.member.roles.cache.has(cafeRole))) return globalShift(interaction);
    const uid = interaction.user.id;
    const cafe = await getCafe(gid);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    if (!cafe.barista_role || !interaction.member.roles.cache.has(cafe.barista_role)) {
      return interaction.reply({
        content: `🧑‍🍳 **Solo shift**\n-# five regulars come in one after another, just for you · brew each one cleanly for combos, tips and hearts · it all counts for the café${cafe.barista_role ? ` · clocking in for the order board is for <@&${cafe.barista_role}>` : ''}`,
        components: [soloRow(gid, uid)], flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] },
      });
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const open = await barista.openShift(gid, uid);
    const n = await barista.brews(gid, uid);
    const rank = barista.rankFor(n);
    const next = barista.nextRank(n);
    const rankLine = `-# ${rank.emoji} ${rank.name} · ${n} brews${next ? ` · ${next.min - n} more to ${next.emoji} ${next.name}` : ''}`;
    if (open) {
      const s = await endShift(gid, uid);
      const ch = await require('../../lib/cafelog').logChannel(interaction.client, gid);
      await ch?.send({ content: `-# 🔴 <@${uid}> clocked out`, allowedMentions: { parse: [] } }).catch(() => {});
      return interaction.editReply({ content: `${summary(s)}\n${rankLine}`, components: [soloRow(gid, uid)] });
    }
    const s = (await query('INSERT INTO shifts (guild_id, user_id) VALUES ($1, $2) RETURNING *', [gid, uid])).rows[0];
    await scheduler.schedule('shift.end', new Date(Date.now() + barista.SHIFT.maxHours * 3600e3), { guildId: gid, userId: uid, id: s.id });
    const ch = await require('../../lib/cafelog').logChannel(interaction.client, gid);
    await ch?.send({ content: `-# 🟢 <@${uid}> clocked in · ${rank.emoji} ${rank.name} on duty`, allowedMentions: { parse: [] } }).catch(() => {});
    return interaction.editReply({ content: `🟢 **You're on shift!**\n-# new orders ping you instead of the whole role · every brew pays +${barista.SHIFT.brewBonus} credits · **/counter shift** again to clock out (or it ends after ${barista.SHIFT.maxHours} hours)\n${rankLine}`, components: [soloRow(gid, uid)] });
  },

  components: {
    duo: (interaction, args) => require('../../lib/duo').press(interaction, args),
    solo: async (interaction, [action, arg]) => {
      const gid = interaction.guildId; const uid = interaction.user.id;
      if (action === 'start') {
        const r = await solo.start(gid, uid);
        if (r.text) return interaction.reply({ content: r.text, flags: MessageFlags.Ephemeral });
        return interaction.reply({ ...r, flags: MessageFlags.Ephemeral });
      }
      if (action === 'step') return interaction.update(await solo.press(interaction.client, gid, uid, arg));
      if (action === 'art') return interaction.update(await solo.press(interaction.client, gid, uid, 'art', arg));
      if (action === 'end') return interaction.update(await solo.end(gid, uid, interaction.client));
      return interaction.deferUpdate();
    },
  },

  setup() {
    scheduler.on('board.shiftEnd', async (client, { uid }) => {
      const r = await query('SELECT until FROM board_shifts WHERE user_id = $1', [uid]);
      if (!r.rowCount || new Date(r.rows[0].until) > new Date()) return; // clocked out, or started a new shift
      const s = await board.clockOut(uid);
      const u = await client.users.fetch(uid).catch(() => null);
      await u?.send(`⏱️ **Your board shift ended** after ${s.minutes} minutes · thank you! ☕`).catch(() => {});
    });
    scheduler.on('shift.end', async (client, { guildId, userId, id }) => {
      const r = await query('UPDATE shifts SET ended_at = now() WHERE id = $1 AND ended_at IS NULL RETURNING *', [id]);
      if (!r.rowCount) return;
      const u = await client.users.fetch(userId).catch(() => null);
      await u?.send(`${summary(r.rows[0])}\n-# Your shift ended by itself after ${barista.SHIFT.maxHours} hours.`).catch(() => {});
      void guildId;
    });
  },
};
