const {
  SlashCommandBuilder, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits, StringSelectMenuBuilder,
} = require('discord.js');
const { query } = require('../../db');
const { card } = require('../../lib/ui');
const { stamp } = require('../../lib/time');
const { colors, emoji } = require('../../config');
const { ITEM, getCafe, closedText } = require('../../lib/cafe');
const levels = require('../../lib/cafelevel');
const { cafeCard } = require('../../lib/cafecard');

const PARTY_COOLDOWN_H = 12;
const plain = (t) => t.replace(/\*\*/g, '').replace(/^\S+\s/, ''); // "🎨 **Custom drink #1**: …" -> "Custom drink #1: …"

// v1.3: a server without its own café yet sees its pop-up café: what works now, what opening the café unlocks
async function popupView(guild, cafe) {
  const gid = guild.id;
  const today = (await query(`SELECT count(*)::int AS n, count(DISTINCT barista_id) FILTER (WHERE barista_id IS NOT NULL AND barista_id NOT LIKE 'npc:%')::int AS b
    FROM orders WHERE guild_id = $1 AND status = 'served' AND served_at > now() - interval '1 day'`, [gid])).rows[0];
  const road = await require('../../lib/road').get(gid).catch(() => null);
  return {
    content: [
      `🏪 **${cafe.name}** · pop-up café`,
      '-# a little stand run by Airi until the staff open the real café',
      `-# today: ${today.n} drink${today.n === 1 ? '' : 's'} served${today.b ? ` · ${today.b} barista${today.b === 1 ? '' : 's'} helped` : ''}${road ? ` · road level ${road.level}` : ''}`,
      '-# ✅ open now: **/order** (licensed baristas from the Airi HQs brew it, or Airi), **/errand**, **/daily**, **/collection**, **/market**, pets, **/home**, **/world** and the first chapter of **/road**',
      '-# 🔒 when an admin opens the café (**/cafe open**): its own name, look and channel, café news, the town, more road chapters, sister cafés, visitors, role rewards and events',
    ].join('\n'),
    embeds: [], files: [],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('onboard:setup').setLabel('Open this café (admins)').setEmoji('☕').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId('onboard:show').setLabel('See the settings first').setEmoji('👀').setStyle(ButtonStyle.Secondary))],
    allowedMentions: { parse: [] },
  };
}

async function view(guild, cafe) {
  const gid = guild.id;
  if (cafe.popup) return popupView(guild, cafe);
  const p = levels.perks(cafe.level);
  const nx = levels.nextUnlock(cafe.level);
  const need = levels.need(cafe.level);
  const best = (await query(
    `SELECT item, count(*)::int AS n FROM orders WHERE guild_id = $1 AND status = 'served' GROUP BY item ORDER BY n DESC LIMIT 1`, [gid])).rows[0];
  const top = (await query(
    `SELECT barista_id, count(*)::int AS n FROM orders WHERE guild_id = $1 AND status = 'served' AND barista_id IS NOT NULL AND barista_id <> user_id
       AND created_at > now() - interval '7 days' GROUP BY barista_id ORDER BY n DESC LIMIT 1`, [gid])).rows[0];
  const barista = top ? await guild.members.fetch(top.barista_id).then((m) => m.displayName).catch(() => null) : null;
  const roadRow = await require('../../lib/road').get(gid).catch(() => null); // v1.3 #97: the view follows the Café Road
  const place = roadRow ? require('../../lib/road').placeOf(roadRow.level)?.key : null;
  const pic = await cafeCard({
    place,
    name: cafe.name, tagline: cafe.tagline, level: cafe.level, xp: cafe.xp, need, served: cafe.served, till: cafe.till,
    best: best ? ITEM[best.item]?.name ?? best.item : null, barista,
    nextLevel: nx?.level, nextText: nx ? plain(nx.text).toLowerCase() : null,
    week: await require('../../lib/weekly').progress(gid).catch(() => null),
    decor: cafe.decor ?? [],
  });
  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('cafe:party').setLabel(`Café party · ${p.partyCost}`).setEmoji('🎉').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('cafe:unlocks').setLabel('Unlocks').setEmoji('🔓').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('cafe:decor').setLabel('Decorate').setEmoji('🪴').setStyle(ButtonStyle.Secondary),
  );
  // The picture, two small lines (v1.1) and the buttons
  const w = require('../../lib/weather').now(gid);
  const rank = await require('../../lib/living').rankOf(gid).catch(() => null);
  const sur = await require('../../lib/living').surpriseNow(gid).catch(() => null);
  const head = [
    `☕ **${cafe.name}** · level ${cafe.level} · ${require('../../lib/stars').show(cafe.stars)}`,
    `-# ${w.line}${rank ? ` · #${rank.rank} of ${rank.total} in the café league` : ''} · pantry: ${cafe.pantry_mode === 'managed' ? 'run by the baristas' : 'Airi restocks'}${sur ? ` · ${require('../../lib/living').SURPRISES[sur].emoji} ${require('../../lib/living').SURPRISES[sur].what}` : ''}`,
  ].join('\n');
  if (pic) return { content: head, embeds: [], files: [pic], components: [buttons], allowedMentions: { parse: [] } };

  // Text card if the picture can't be drawn
  const e = card(colors.dark).setTitle(`☕ ${cafe.name} · level ${cafe.level}`).setDescription([
    `${emoji.coins} **Till:** \`${cafe.till}\` credits · ⭐ \`${cafe.xp}/${need}\` XP`,
    best ? `☕ **Best seller:** ${ITEM[best.item]?.name ?? best.item}` : '',
    top ? `🧑‍🍳 **Barista of the week:** <@${top.barista_id}>` : '',
    nx ? `🔓 **Next unlock** at level ${nx.level}: ${plain(nx.text).toLowerCase()}` : '',
  ].filter(Boolean).join('\n'));
  return { content: '', embeds: [e], files: [], components: [buttons], allowedMentions: { parse: [] } };
}

// v1.3 (#109): the café's year as a shareable picture
async function wrapped(interaction, cafe) {
  const W = require('../../lib/wrapped'); const { ITEM } = require('../../lib/cafe');
  const year = interaction.options.getInteger('year') ?? new Date().getUTCFullYear();
  const s = await W.cafe(interaction.guildId, year);
  if (!s.served) return { content: `🎁 Nothing to wrap for ${year} yet · every drink served this year counts!` };
  const name = async (id) => (id ? (await interaction.guild.members.fetch(id).catch(() => null))?.displayName ?? (await interaction.client.users.fetch(id).catch(() => null))?.username : null);
  const rows = [
    ['Drinks served', `${s.served}${s.perfect ? ` · ${s.perfect} perfect` : ''}`], ['Guests', `${s.guests} people · ${s.regulars} visits from regulars`],
    ['The favourite drink', s.fav && ITEM[s.fav.item] ? `${ITEM[s.fav.item].name} ×${s.fav.n}` : '–'],
    ['The busiest day', s.day ? `${W.fmtDay(s.day.d)} · ${s.day.n} drinks` : '–'],
    ['Top barista', (await name(s.top?.barista_id)) ?? 'Airi herself'], ['Most loyal guest', (await name(s.guest?.user_id)) ?? '–'],
  ];
  const pic = await W.card({ title: cafe.name ?? interaction.guild.name, sub: `level ${cafe.level ?? 1} · thank you for a cozy year`, rows, year, accent: 'rgb(150, 110, 190)', icon: 'star' });
  return { content: `🎁 **${cafe.name ?? interaction.guild.name} · Airi Wrapped ${year}**\n-# this café's year · share it anywhere`, files: pic ? [pic] : [] };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('cafe')
    .setDescription("This server's café: how it's doing, opening it, staff tools ☕")
    .setDMPermission(false)
    .addSubcommand((s) => s.setName('view').setDescription('How the café is doing: level, till and unlocks'))
    .addSubcommand((s) => s.setName('open').setDescription('Open and set up the café (admins)'))
    .addSubcommand((s) => s.setName('wrapped').setDescription('This café\'s Airi Wrapped: its year, as a picture to share')
      .addIntegerOption((o) => o.setName('year').setDescription('Which year (this one if empty)').setMinValue(2025).setMaxValue(2100)))
    .addSubcommand((s) => s.setName('emojis').setDescription('Add Airi\'s pixel emoji to this server (staff)')
      .addStringOption((o) => o.setName('pack').setDescription('Which pack').setRequired(true).addChoices(
        { name: '☕ Airi & lattes (6)', value: 'airi' }, { name: '🐾 Café pets (20)', value: 'pets' })))
    .addSubcommand((s) => s.setName('streamer').setDescription('Streamer mode: a live overlay of your café\'s orders for OBS (staff)')
      .addBooleanOption((o) => o.setName('on').setDescription('On (a new secret link) or off').setRequired(true)))
    .addSubcommand((s) => s.setName('dashboard').setDescription('The staff dashboard: players, visitors, the Airi world (staff)'))
    .addSubcommandGroup((g) => g.setName('events').setDescription('Server events (staff)')
      .addSubcommand((s) => s.setName('counting').setDescription('Pick the counting channel (leave empty to turn counting off)')
        .addChannelOption((o) => o.setName('channel').setDescription('Where people count 1, 2, 3…').addChannelTypes(require('discord.js').ChannelType.GuildText)))
      .addSubcommand((s) => s.setName('drops').setDescription('Bean drops during rush hour: first three to grab win credits')
        .addBooleanOption((o) => o.setName('on').setDescription('On or off').setRequired(true)))
      .addSubcommand((s) => s.setName('tournament').setDescription('The weekly game tournament (every game win counts)')
        .addBooleanOption((o) => o.setName('on').setDescription('On or off').setRequired(true)))
      .addSubcommand((s) => s.setName('party').setDescription('A café party in the Activity: a buffet of treats and draw & guess for everyone')
        .addIntegerOption((o) => o.setName('start_in').setDescription('Minutes from now (now if empty)').setMinValue(0).setMaxValue(10080))
        .addIntegerOption((o) => o.setName('minutes').setDescription('How long (default 60)').setMinValue(15).setMaxValue(180)))
      .addSubcommand((s) => s.setName('doublexp').setDescription('Double XP for chatting and voice here, for a while')
        .addIntegerOption((o) => o.setName('minutes').setDescription('How long (default 60, max 180)').setMinValue(15).setMaxValue(180)))
      .addSubcommand((s) => s.setName('raffle').setDescription('A raffle paid from the café\'s till: one lucky winner')
        .addIntegerOption((o) => o.setName('prize').setDescription('Credits from the till').setRequired(true).setMinValue(10).setMaxValue(5000))
        .addIntegerOption((o) => o.setName('minutes').setDescription('How long people can join (default 60)').setMinValue(5).setMaxValue(1440)))
      .addSubcommand((s) => s.setName('status').setDescription('What\'s on in this server'))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand(false) ?? 'view';
    const group = interaction.options.getSubcommandGroup?.(false);
    const staff = interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild);
    // v1.3: /start, /events and the dashboard live here now
    if (sub === 'streamer') {
      if (!staff) return interaction.reply({ content: '☕ That\'s for the server staff (Manage Server).', flags: MessageFlags.Ephemeral });
      const r = await require('../../lib/overlay').toggle(interaction.guildId, interaction.options.getBoolean('on'));
      return interaction.reply({ content: r.off ? '📺 Streamer mode is **off** (the old link stops working).'
        : ['📺 **Streamer mode is on!**', `-# add this as a **Browser source** in OBS (400×420, transparent): ${r.url}`, '-# viewers order with **/order** in this server and see their drink on stream · keep the link private (turn it off and on for a new one)'].join('\n'), flags: MessageFlags.Ephemeral });
    }
    if (sub === 'emojis') {
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuildExpressions)) return interaction.reply({ content: '😊 Adding emoji is for staff who can manage expressions.', flags: MessageFlags.Ephemeral });
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const r = await require('../../lib/emojipack').add(interaction.guild, interaction.options.getString('pack'));
      if (r.error) return interaction.editReply(`😊 ${r.error}`);
      return interaction.editReply([`😊 **${r.added.length} emoji added!** ${r.added.join(' ')}`,
        `-# ${r.skipped ? `${r.skipped} were already here · ` : ''}${r.full ? 'the server\'s emoji slots are full, so some didn\'t fit · ' : ''}pixel art by Airi, free to use here`].join('\n'));
    }
    if (group === 'events' || sub === 'open' || sub === 'dashboard') {
      if (!staff) return interaction.reply({ content: '☕ That\'s for the server staff (Manage Server).', flags: MessageFlags.Ephemeral });
      if (group === 'events') return require('./events').execute(interaction);
      if (sub === 'open') return require('./start').execute(interaction);
      return interaction.reply({ ...(await require('../../lib/dashboard').dashboard(interaction.client, interaction.guild)), flags: MessageFlags.Ephemeral });
    }
    const cafe = await getCafe(interaction.guildId);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    await interaction.deferReply();
    if (sub === 'wrapped') return interaction.editReply(await wrapped(interaction, cafe));
    await interaction.editReply(await view(interaction.guild, cafe));
  },

  components: {
    cafe: async (interaction, [action, arg]) => {
      if (action === 'members' || action === 'dash') { // v1.3 #59 (staff only)
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) return interaction.reply({ content: '☕ That\'s for the server staff (Manage Server).', flags: MessageFlags.Ephemeral });
        await interaction.deferUpdate();
        const D = require('../../lib/dashboard');
        return interaction.editReply(action === 'dash' ? await D.dashboard(interaction.client, interaction.guild) : await D.members(interaction.guild, Number(arg) || 0));
      }
      if (action === 'unlocks') {
        const cafe = await getCafe(interaction.guildId);
        const got = Object.entries(levels.UNLOCKS).filter(([lv]) => Number(lv) <= cafe.level);
        const soon = Object.entries(levels.UNLOCKS).filter(([lv]) => Number(lv) > cafe.level).slice(0, 2);
        const text = [
          got.length ? got.map(([, u]) => u.text).join('\n') : 'Nothing yet: every order brings the café closer to level 2 ☕',
          soon.length ? `\n${soon.map(([lv, u], i) => `-# ${i ? 'Then' : 'Next'} · level ${lv} · ${plain(u.text)}`).join('\n')}` : '',
        ].join('\n');
        return interaction.reply({
          embeds: [card(colors.dark).setTitle(`🔓 ${cafe.name} · level ${cafe.level}`).setDescription(text)],
          flags: MessageFlags.Ephemeral,
        });
      }
      if (action === 'decor' || action === 'buy') {
        const { DECOR, ORDER } = require('../../lib/decor');
        if (action === 'decor') await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const gid = interaction.guildId;
        let note = '';
        if (action === 'buy') {
          if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
            return interaction.reply({ content: '🪴 Only staff with **Manage Server** can spend the till.', flags: MessageFlags.Ephemeral });
          }
          await interaction.deferUpdate(); // buying talks to the database and the café channel: answer Discord first
          const id = interaction.values[0];
          const d = DECOR[id];
          const r = await query(
            'UPDATE cafes SET till = till - $2, decor = array_append(decor, $3) WHERE guild_id = $1 AND till >= $2 AND NOT ($3 = ANY(decor)) RETURNING till',
            [gid, d.price, id]);
          if (r.rowCount) {
            note = `✅ ${d.emoji} **${d.name}** is up! It shows in every order picture and on **/cafe**.`;
            const c = await getCafe(gid);
            const ch = await require('../../lib/cafelog').logChannel(interaction.client, gid);
            void c;
            await ch?.send({ content: `-# ${d.emoji} The café just got a new **${d.name.toLowerCase()}**, paid from the till. Cozier already!` }).catch(() => {});
          } else {
            note = `${emoji.coins} The till needs \`${d.price}\` credits for that.`;
          }
        }
        const cafe = await getCafe(gid);
        const owned = cafe.decor ?? [];
        const lines = ORDER.map((id) => `${DECOR[id].emoji} ${owned.includes(id) ? `~~${DECOR[id].name}~~ ✅` : `**${DECOR[id].name}** · \`${DECOR[id].price}\``}`);
        const left = ORDER.filter((id) => !owned.includes(id));
        const payload = {
          embeds: [card(colors.dark).setTitle('🪴 Decorate the café')
            .setDescription([`Paid from the till (${emoji.coins} \`${cafe.till}\` now). Decorations show in every order picture.`, '', ...lines, note ? `\n${note}` : ''].join('\n'))],
          components: left.length ? [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('cafe:buy')
            .setPlaceholder('Buy a decoration…')
            .addOptions(left.map((id) => ({ label: `${DECOR[id].name} · ${DECOR[id].price}`, value: id, emoji: DECOR[id].emoji }))))] : [],
          flags: MessageFlags.Ephemeral,
        };
        if (action === 'buy') return interaction.editReply({ embeds: payload.embeds, components: payload.components });
        return interaction.editReply({ embeds: payload.embeds, components: payload.components });
      }
      if (action !== 'party') return;
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
        return interaction.reply({ content: '🎉 Only staff with **Manage Server** can open the till for a party.', flags: MessageFlags.Ephemeral });
      }
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const gid = interaction.guildId;
      const cafe = await getCafe(gid);
      const cost = levels.perks(cafe.level).partyCost;
      if (cafe.last_party && Date.now() - new Date(cafe.last_party).getTime() < PARTY_COOLDOWN_H * 3600e3) {
        const at = new Date(new Date(cafe.last_party).getTime() + PARTY_COOLDOWN_H * 3600e3);
        return interaction.editReply(`🎉 The café is still tidying up from the last party. Next one ${stamp(at)}.`);
      }
      const paid = await query(
        'UPDATE cafes SET till = till - $2, last_party = now() WHERE guild_id = $1 AND till >= $2 RETURNING till', [gid, cost]);
      if (!paid.rowCount) return interaction.editReply(`${emoji.coins} The till needs \`${cost - cafe.till}\` more credits for a party. Every order fills it up!`);
      const ch = await interaction.client.channels.fetch(cafe.channel_id).catch(() => null) ?? interaction.channel;
      const started = await require('./order').startRush(gid, ch, true);
      if (!started) {
        await query('UPDATE cafes SET till = till + $2, last_party = NULL WHERE guild_id = $1', [gid, cost]);
        return interaction.editReply('🔥 A rush hour is already on! Save the party for later.');
      }
      await interaction.editReply(`🎉 Party started in <#${ch.id}>! \`${cost}\` credits came out of the till.`);
      await interaction.message.edit({ ...(await view(interaction.guild, await getCafe(gid))), attachments: [] }).catch(() => {});
    },
  },
};
