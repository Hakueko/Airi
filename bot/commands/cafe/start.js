const {
  SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelSelectMenuBuilder, RoleSelectMenuBuilder,
  ChannelType, PermissionFlagsBits, MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle,
} = require('discord.js');
const { WORLD } = require('../../lib/world'); // v1.3: players, pets, badges… are global
const { query } = require('../../db');
const { card } = require('../../lib/ui');
const { file } = require('../../lib/assets');
const { colors, emoji } = require('../../config');
const { startCard } = require('../../lib/startcard');
const { getCafe, saveCafe } = require('../../lib/cafe');

const P = PermissionFlagsBits;

async function panel(guild, cafe, note = '') {
  const guests = (await query('SELECT count(*)::int AS n FROM branch_members WHERE guild_id = $1 AND welcomed', [guild.id])).rows[0].n;
  const ready = cafe.name && cafe.channel_id;
  const live = cafe.is_open && !cafe.popup; // v1.3: a pop-up café isn't "open" yet: the admin opens the real one here
  const pic = await startCard({
    status: live ? 'open' : ready ? 'closed' : 'ready',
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
      live ? '🟢 **Open and brewing**' : cafe.popup ? '🏪 **Pop-up café** · Airi runs a little stand for now · press **Open the café** to make it yours' : ready ? '🔴 **Closed** · press **Open the café** when you\'re ready' : '🛠️ **Getting ready** · press **Set up for me**, or fill in the details and pick a channel yourself',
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
    new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId('start:staffchannel')
      .setPlaceholder('📋 Barista news (private): sold out, pantry, morning report…').setChannelTypes(ChannelType.GuildText).setMinValues(0).setMaxValues(1)),
    new ActionRowBuilder().addComponents(
      ...(!cafe.channel_id || !cafe.log_channel_id || !cafe.barista_role || !cafe.staff_channel_id
        ? [new ButtonBuilder().setCustomId('start:auto').setLabel('Set up for me').setEmoji('✨').setStyle(ButtonStyle.Primary)] : []),
      new ButtonBuilder().setCustomId('start:details').setLabel('Café details').setEmoji('✏️').setStyle(cafe.name ? ButtonStyle.Secondary : ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('start:mischief').setLabel(cafe.mischief === false ? 'Turn mischief on' : 'Turn mischief off').setEmoji('🐾').setStyle(ButtonStyle.Secondary),
      live
        ? new ButtonBuilder().setCustomId('start:close').setLabel('Back to a pop-up').setEmoji('🏪').setStyle(ButtonStyle.Danger)
        : new ButtonBuilder().setCustomId('start:open').setLabel('Open the café').setEmoji('🎉').setStyle(ButtonStyle.Success).setDisabled(!ready),
    ),
  ];
  if (pic) {
    // Just the picture: the hint line (if any) as small text above it
    const hint = note || (live ? '' : ready ? '-# Press **Open the café** when you\'re ready 🎉' : '-# Press **Set up for me** and I\'ll make the channels and Barista role, or pick them below yourself');
    return { content: hint ? (hint.startsWith('-#') || hint.includes('\n') ? hint : `-# ${hint}`) : '', embeds: [], files: [pic], attachments: [], components: rows, allowedMentions: { parse: [] } };
  }
  return { content: '', embeds: [embed], files: [], attachments: [], components: rows, allowedMentions: { parse: [] } };
}

// "Set up for me": makes whatever is missing (café channel, café news channel, Barista role) and saves it.
// Needs Manage Channels + Manage Roles; without them it says which ones are missing and changes nothing.
const NEEDED = [[P.ManageChannels, 'Manage Channels'], [P.ManageRoles, 'Manage Roles']];
async function autoSetup(g, cafe) {
  const me = g.members.me ?? await g.members.fetchMe();
  const missing = NEEDED.filter(([flag]) => !me.permissions.has(flag)).map(([, name]) => `**${name}**`);
  if (missing.length) {
    return { cafe, note: `⚠️ To set things up myself I need ${missing.join(' and ')}. Turn ${missing.length > 1 ? 'them' : 'it'} on for my role in **Server Settings → Roles → Airi** and press **Set up for me** again, or pick the channels and role below by hand.` };
  }
  const have = async (id) => id && (await g.channels.fetch(id).catch(() => null));
  const made = []; const failed = []; const patch = {};
  const mine = [P.ViewChannel, P.SendMessages, P.EmbedLinks, P.AttachFiles, P.ReadMessageHistory, P.AddReactions];
  let role = cafe.barista_role && g.roles.cache.get(cafe.barista_role);
  if (!role) {
    role = g.roles.cache.find((r) => /^baristas?$/i.test(r.name) && !r.managed) ?? null;
    if (!role) {
      role = await g.roles.create({ name: 'Barista', color: colors.main, mentionable: true, reason: 'Airi café setup (/start)' }).catch((e) => { failed.push(`the Barista role (${e.message})`); return null; });
      if (role) made.push(`the ${role} role`);
    }
    if (role) patch.barista_role = role.id;
  }
  const needCafe = !(await have(cafe.channel_id)); const needNews = !(await have(cafe.log_channel_id)); const needStaff = !(await have(cafe.staff_channel_id));
  let parent = null;
  if (needCafe || needNews || needStaff) {
    parent = await g.channels.create({ name: '☕ Café', type: ChannelType.GuildCategory, reason: 'Airi café setup (/start)' }).catch(() => null);
  }
  if (needCafe) {
    const ch = await g.channels.create({
      name: '☕・café', type: ChannelType.GuildText, parent: parent?.id, topic: 'Order drinks with /order, see the menu with /menu and pick up your tray with /tray ☕',
      permissionOverwrites: [{ id: me.id, allow: mine }], reason: 'Airi café setup (/start)',
    }).catch((e) => { failed.push(`the café channel (${e.message})`); return null; });
    if (ch) { made.push(`${ch}`); patch.channel_id = ch.id; }
  }
  if (needNews) {
    const ch = await g.channels.create({
      name: '📰・café-news', type: ChannelType.GuildText, parent: parent?.id, topic: 'Café news from Airi: new badges, seats, upgrades and level ups',
      permissionOverwrites: [{ id: g.roles.everyone.id, deny: [P.SendMessages, P.CreatePublicThreads, P.CreatePrivateThreads] }, { id: me.id, allow: mine }],
      reason: 'Airi café setup (/start)',
    }).catch((e) => { failed.push(`the café news channel (${e.message})`); return null; });
    if (ch) { made.push(`${ch}`); patch.log_channel_id = ch.id; }
  }
  if (needStaff) { // private: only the baristas (and staff, who see everything) read it
    const ch = await g.channels.create({
      name: '📋・barista-news', type: ChannelType.GuildText, parent: parent?.id, topic: 'For baristas: sold-out orders, the pantry, the morning report and the travelling merchant',
      permissionOverwrites: [{ id: g.roles.everyone.id, deny: [P.ViewChannel] }, { id: me.id, allow: mine },
        ...(role ?? (patch.barista_role || cafe.barista_role) ? [{ id: (role?.id ?? patch.barista_role ?? cafe.barista_role), allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] }] : [])],
      reason: 'Airi café setup (/start)',
    }).catch((e) => { failed.push(`the barista news channel (${e.message})`); return null; });
    if (ch) { made.push(`${ch}`); patch.staff_channel_id = ch.id; }
  }
  if (!cafe.name) patch.name = `${g.name.replace(/[^\p{L}\p{N} '&.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 34) || 'Cozy'} Café`;
  if (Object.keys(patch).length) cafe = await saveCafe(g.id, patch);
  const lines = [];
  const and = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]);
  if (made.length) lines.push(`✨ Done! I made ${and(made)}${patch.barista_role && !made.some((m) => m.includes(patch.barista_role)) ? ` and use <@&${patch.barista_role}> as baristas` : ''}.`);
  else if (patch.barista_role) lines.push(`✨ I found <@&${patch.barista_role}> and use it as the barista role.`);
  else if (!failed.length) lines.push('✨ Everything was already set up.');
  if (patch.name) lines.push(`I named the café **${cafe.name}**. Change it any time with **Café details**.`);
  if (failed.length) lines.push(`⚠️ I couldn't make ${failed.join(', ')}. Pick ${failed.length > 1 ? 'them' : 'it'} below by hand.`);
  if (patch.barista_role) lines.push('-# Give the Barista role to the people who should brew orders. Rename or move anything I made, it keeps working.');
  if (cafe.name && cafe.channel_id && (!cafe.is_open || cafe.popup)) lines.push('-# Press **Open the café** when you\'re ready 🎉');
  return { cafe, note: lines.join('\n') };
}

function grandOpening(cafe) {
  const content = [
    `🎉 **${cafe.name} is now open!**${cafe.tagline ? ` · *${cafe.tagline}*` : ''}`,
    '-# the lamps are on, the espresso machine is humming and the first croissants just came out of the oven · pull up a chair ☕',
    `-# every guest gets a welcome gift of ${cafe.welcome_gift} credits: press the button · then open the menu book with /menu`,
  ].join('\n');
  return {
    content,
    files: [file('grand_opening.png')],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('start:gift').setLabel('Get your welcome gift').setEmoji('🎁').setStyle(ButtonStyle.Success),
    )],
  };
}

module.exports = {
  autoSetup, panel, grandOpening,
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
          [WORLD, interaction.user.id, cafe.welcome_gift],
        );
        await require('../../lib/world').seen(g.id, interaction.user.id, { welcomed: true });
        if (!r.rowCount) return interaction.editReply('🎁 You already got your welcome gift. Enjoy the café! ☕');
        return interaction.editReply(`🎁 Welcome to **${cafe.name}**! Here are **${cafe.welcome_gift} credits** ${emoji.coins}\nYou now have **${r.rows[0].credits}**. Open the menu book with **/menu** and order with **/order**!`);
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

      if (action === 'staffchannel') {
        const ch = interaction.channels.first();
        if (!ch) {
          cafe = await saveCafe(g.id, { staff_channel_id: null });
          return interaction.editReply(await panel(g, cafe, '✅ No barista news channel: sold-out notes and the morning report are off.'));
        }
        if (!ch.permissionsFor(g.members.me)?.has([P.ViewChannel, P.SendMessages])) {
          return interaction.editReply(await panel(g, cafe, `⚠️ I can't post in ${ch} yet. Please let me see it and send messages there.`));
        }
        cafe = await saveCafe(g.id, { staff_channel_id: ch.id });
        return interaction.editReply(await panel(g, cafe, `✅ Barista news goes to ${ch}: sold-out orders, the pantry and the morning report. Keep it private for your baristas.`));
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
        cafe = await saveCafe(g.id, { is_open: true, popup: false, opened_at: cafe.opened_at ?? new Date() });
        await ch.send(grandOpening(cafe));
        await require('../../lib/onboard').markDone(g.id, 'start');
        return interaction.editReply(await panel(g, cafe, `🎉 **${cafe.name}** is open! The Grand Opening was posted in ${ch}.`));
      }

      if (action === 'auto') {
        const r = await autoSetup(g, cafe);
        return interaction.editReply(await panel(g, r.cafe, r.note));
      }

      if (action === 'mischief') {
        cafe = await saveCafe(g.id, { mischief: cafe.mischief === false });
        return interaction.editReply(await panel(g, cafe, cafe.mischief ? '🐾 Pet mischief is on. Keep an eye on your trays!' : '🐾 Pet mischief is off. The pets are on their best behaviour.'));
      }

      if (action === 'close') {
        cafe = await saveCafe(g.id, { is_open: true, popup: true });
        return interaction.editReply(await panel(g, cafe, '🏪 The café is a pop-up again: Airi keeps a little stand going, and everyone keeps playing. Open it again any time.'));
      }
    },
  },
};
