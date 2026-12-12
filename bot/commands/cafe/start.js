const {
  SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelSelectMenuBuilder, RoleSelectMenuBuilder,
  ChannelType, PermissionFlagsBits, MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle,
} = require('discord.js');
const { query } = require('../../db');
const { card } = require('../../lib/ui');
const { file } = require('../../lib/assets');
const { colors, emoji } = require('../../config');
const { startCard } = require('../../lib/startcard');
const { getCafe, saveCafe } = require('../../lib/cafe');

const P = PermissionFlagsBits;

async function panel(guild, cafe, note = '') {
  const guests = (await query('SELECT count(*)::int AS n FROM wallets WHERE guild_id = $1 AND welcomed', [guild.id])).rows[0].n;
  const ready = cafe.name && cafe.channel_id;
  const pic = await startCard({
    status: cafe.is_open ? 'open' : ready ? 'closed' : 'ready',
    name: cafe.name, tagline: cafe.tagline,
    channel: cafe.channel_id ? guild.channels.cache.get(cafe.channel_id)?.name ?? 'café' : null,
    role: cafe.barista_role ? guild.roles.cache.get(cafe.barista_role)?.name ?? 'baristas' : null,
    gift: cafe.welcome_gift, guests, mischief: cafe.mischief !== false,
    log: cafe.log_channel_id ? guild.channels.cache.get(cafe.log_channel_id)?.name ?? 'news' : null,
  });
  const embed = card(colors.dark)
    .setAuthor({ name: guild.name, iconURL: guild.iconURL() ?? undefined })
    .setTitle('☕ Your Coffee Shop')
    .setDescription([
      cafe.is_open ? '🟢 **Open and brewing**' : ready ? '🔴 **Closed** · press **Open the café** when you\'re ready' : '🛠️ **Getting ready** · fill in the details and pick a channel',
      '',
      `${emoji.arrow} **Name:** ${cafe.name ? `**${cafe.name}**` : '*not set*'}`,
      `${emoji.arrow} **Tagline:** ${cafe.tagline ? `*${cafe.tagline}*` : '*not set*'}`,
      `${emoji.arrow} **Café channel:** ${cafe.channel_id ? `<#${cafe.channel_id}>` : '*not set*'}`,
      `${emoji.arrow} **Barista role:** ${cafe.barista_role ? `<@&${cafe.barista_role}>` : '*none (optional)*'}`,
      `${emoji.coins} **Welcome gift:** \`${cafe.welcome_gift}\` credits`,
      `${emoji.coffee} **Guests welcomed:** \`${guests}\``,
      `🐾 **Pet mischief:** ${cafe.mischief === false ? 'off' : 'on'} · pets sometimes spill drinks or steal sweets`,
      note ? `\n${note}` : '',
    ].join('\n'))
    .setFooter({ text: 'Only staff with Manage Server can see this' });

  const rows = [
    new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId('start:channel')
      .setPlaceholder('Pick the café channel…').setChannelTypes(ChannelType.GuildText)),
    new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId('start:logchannel')
      .setPlaceholder('Café news channel (optional): badges, seats, upgrades…').setChannelTypes(ChannelType.GuildText).setMinValues(0).setMaxValues(1)),
    new ActionRowBuilder().addComponents(new RoleSelectMenuBuilder().setCustomId('start:role')
      .setPlaceholder('Barista role (optional)…').setMinValues(0).setMaxValues(1)),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('start:details').setLabel('Café details').setEmoji('✏️').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('start:mischief').setLabel(cafe.mischief === false ? 'Turn mischief on' : 'Turn mischief off').setEmoji('🐾').setStyle(ButtonStyle.Secondary),
      cafe.is_open
        ? new ButtonBuilder().setCustomId('start:close').setLabel('Close the café').setEmoji('🔴').setStyle(ButtonStyle.Danger)
        : new ButtonBuilder().setCustomId('start:open').setLabel('Open the café').setEmoji('🎉').setStyle(ButtonStyle.Success).setDisabled(!ready),
    ),
  ];
  if (pic) {
    // Just the picture: the hint line (if any) as small text above it
    const hint = note || (cafe.is_open ? '' : ready ? '-# Press **Open the café** when you\'re ready 🎉' : '-# Give the café a name with **Café details** and pick a channel to get started');
    return { content: hint ? (hint.startsWith('-#') ? hint : `-# ${hint}`) : '', embeds: [], files: [pic], attachments: [], components: rows, allowedMentions: { parse: [] } };
  }
  return { content: '', embeds: [embed], files: [], attachments: [], components: rows, allowedMentions: { parse: [] } };
}

function grandOpening(cafe) {
  const embed = card(colors.gold)
    .setTitle(`🎉 ${cafe.name} is now open!`)
    .setDescription([
      cafe.tagline ? `*${cafe.tagline}*\n` : '',
      'The lamps are on, the espresso machine is humming and the first croissants just came out of the oven. Pull up a chair! ☕',
      '',
      `${emoji.coins} Every guest gets a **welcome gift of ${cafe.welcome_gift} credits**. Press the button below to grab yours!`,
      `${emoji.arrow} Then try **/menu** to see what we serve.`,
    ].join('\n'))
    .setImage('attachment://grand_opening.png')
    .setFooter({ text: 'One gift per guest · enjoy your stay' });
  return {
    embeds: [embed],
    files: [file('grand_opening.png')],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('start:gift').setLabel('Get your welcome gift').setEmoji('🎁').setStyle(ButtonStyle.Success),
    )],
  };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('start')
    .setDescription('Open and manage your server\'s Coffee Shop ☕')
    .setDMPermission(false)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await interaction.editReply(await panel(interaction.guild, await getCafe(interaction.guildId)));
  },

  components: {
    start: async (interaction, [action]) => {
      const g = interaction.guild;

      // The welcome gift button is for everyone
      if (action === 'gift') {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const cafe = await getCafe(g.id);
        if (!cafe.is_open) return interaction.editReply('☕ The café is closed right now. Come back soon!');
        const r = await query(
          `INSERT INTO wallets (guild_id, user_id, credits, welcomed) VALUES ($1, $2, $3, true)
           ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $3, welcomed = true
           WHERE NOT wallets.welcomed RETURNING credits`,
          [g.id, interaction.user.id, cafe.welcome_gift],
        );
        if (!r.rowCount) return interaction.editReply('🎁 You already got your welcome gift. Enjoy the café! ☕');
        return interaction.editReply(`🎁 Welcome to **${cafe.name}**! Here are **${cafe.welcome_gift} credits** ${emoji.coins}\nYou now have **${r.rows[0].credits}**. Try **/shop** to spend them!`);
      }

      if (!interaction.memberPermissions?.has(P.ManageGuild)) {
        return interaction.reply({ content: '✋ You need **Manage Server** for this.', flags: MessageFlags.Ephemeral });
      }

      if (action === 'details') {
        const cafe = await getCafe(g.id);
        const field = (id, label, style, max, value, placeholder, required) => {
          const t = new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setMaxLength(max)
            .setRequired(required).setPlaceholder(placeholder);
          if (value) t.setValue(String(value));
          return new ActionRowBuilder().addComponents(t);
        };
        return interaction.showModal(new ModalBuilder().setCustomId('start:savedetails').setTitle('Café details').addComponents(
          field('name', 'Café name', TextInputStyle.Short, 40, cafe.name, 'Moonlight Café', true),
          field('tagline', 'Tagline', TextInputStyle.Short, 100, cafe.tagline, 'Warm drinks, warmer friends', false),
          field('gift', 'Welcome gift (credits, 0 to 500)', TextInputStyle.Short, 3, cafe.welcome_gift, '50', false),
        ));
      }

      await interaction.deferUpdate();
      let cafe = await getCafe(g.id);

      if (action === 'savedetails') {
        const gift = Number(interaction.fields.getTextInputValue('gift') || 50);
        const note = Number.isInteger(gift) && gift >= 0 && gift <= 500 ? '✅ Details saved.' : '✅ Saved. ⚠️ The gift must be a whole number from 0 to 500, so I kept the old one.';
        cafe = await saveCafe(g.id, {
          name: interaction.fields.getTextInputValue('name').trim(),
          tagline: interaction.fields.getTextInputValue('tagline').trim() || null,
          ...(Number.isInteger(gift) && gift >= 0 && gift <= 500 ? { welcome_gift: gift } : {}),
        });
        return interaction.editReply(await panel(g, cafe, note));
      }

      if (action === 'logchannel') {
        const ch = interaction.channels.first();
        if (!ch) {
          cafe = await saveCafe(g.id, { log_channel_id: null });
          return interaction.editReply(await panel(g, cafe, '✅ Café news goes to the café channel again.'));
        }
        if (!ch.permissionsFor(g.members.me)?.has([P.ViewChannel, P.SendMessages, P.EmbedLinks, P.AttachFiles])) {
          return interaction.editReply(await panel(g, cafe, `⚠️ I can't post in ${ch} yet. Please give me **Send Messages**, **Embed Links** and **Attach Files** there.`));
        }
        cafe = await saveCafe(g.id, { log_channel_id: ch.id });
        return interaction.editReply(await panel(g, cafe, `✅ Café news (badges, seats, upgrades, level ups…) goes to ${ch} now. Orders stay in the café channel.`));
      }
      if (action === 'channel') {
        const ch = interaction.channels.first();
        if (!ch.permissionsFor(g.members.me)?.has([P.ViewChannel, P.SendMessages, P.EmbedLinks, P.AttachFiles])) {
          return interaction.editReply(await panel(g, cafe, `⚠️ I can't work in ${ch} yet. Please give me **Send Messages**, **Embed Links** and **Attach Files** there.`));
        }
        cafe = await saveCafe(g.id, { channel_id: ch.id });
        return interaction.editReply(await panel(g, cafe, `✅ The café lives in ${ch} now.`));
      }

      if (action === 'role') {
        const role = interaction.roles.first();
        cafe = await saveCafe(g.id, { barista_role: role?.id ?? null });
        return interaction.editReply(await panel(g, cafe, role ? `✅ ${role} are the baristas now.` : '✅ No barista role.'));
      }

      if (action === 'open') {
        if (!cafe.name || !cafe.channel_id) return interaction.editReply(await panel(g, cafe, '⚠️ Give the café a name and a channel first.'));
        const ch = await g.channels.fetch(cafe.channel_id).catch(() => null);
        if (!ch) return interaction.editReply(await panel(g, cafe, '⚠️ I can\'t find the café channel. Pick it again.'));
        cafe = await saveCafe(g.id, { is_open: true, opened_at: cafe.opened_at ?? new Date() });
        await ch.send(grandOpening(cafe));
        return interaction.editReply(await panel(g, cafe, `🎉 **${cafe.name}** is open! The Grand Opening was posted in ${ch}.`));
      }

      if (action === 'mischief') {
        cafe = await saveCafe(g.id, { mischief: cafe.mischief === false });
        return interaction.editReply(await panel(g, cafe, cafe.mischief ? '🐾 Pet mischief is on. Keep an eye on your trays!' : '🐾 Pet mischief is off. The pets are on their best behaviour.'));
      }

      if (action === 'close') {
        cafe = await saveCafe(g.id, { is_open: false });
        return interaction.editReply(await panel(g, cafe, '🔴 The café is closed. Everyone keeps their credits and items until you open again.'));
      }
    },
  },
};
