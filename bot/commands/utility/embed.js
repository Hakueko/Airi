const {
  SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder,
  TextInputStyle, ChannelType, PermissionFlagsBits, MessageFlags, EmbedBuilder,
} = require('discord.js');
const { colors } = require('../../config');

// Drafts live in memory: a builder is used for a few minutes, then sent or dropped.
const drafts = new Map(); // `${guildId}:${userId}` -> draft
const key = (i) => `${i.guildId}:${i.user.id}`;

const isHex = (s) => /^#?[0-9a-f]{6}$/i.test(s);
const isUrl = (s) => /^https:\/\/\S+$/i.test(s);

function toEmbed(d, preview = false) {
  const e = new EmbedBuilder().setColor(parseInt(d.color, 16));
  if (d.title) e.setTitle(d.title);
  e.setDescription(d.description || (preview && !d.title ? '*Press **Edit text** to start writing.*' : null));
  if (d.footer) e.setFooter({ text: d.footer });
  if (d.image) e.setImage(d.image);
  if (d.thumb) e.setThumbnail(d.thumb);
  return e;
}

function view(d, note = '') {
  return {
    content: `📝 **Embed preview** · will be sent to <#${d.channelId}>${note ? `\n${note}` : ''}`,
    embeds: [toEmbed(d, true)], keepEmbeds: true,
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('embed:text').setLabel('Edit text').setEmoji('✏️').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('embed:style').setLabel('Colour & images').setEmoji('🎨').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('embed:send').setLabel('Send').setEmoji('📨').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId('embed:cancel').setLabel('Cancel').setEmoji('✖️').setStyle(ButtonStyle.Danger),
    )],
  };
}

function input(id, label, style, value, max, placeholder) {
  const t = new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style)
    .setRequired(false).setMaxLength(max).setPlaceholder(placeholder);
  if (value) t.setValue(value); // Discord refuses empty pre-filled values
  return new ActionRowBuilder().addComponents(t);
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('embed')
    .setDescription('Build a pretty embed with a live preview, then send it anywhere ✨')
    .setDMPermission(false)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addChannelOption((o) => o.setName('channel').setDescription('Where should Airi post your embed?')
      .setRequired(true).addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)),

  async execute(interaction) {
    const channel = interaction.options.getChannel('channel');
    const perms = channel.permissionsFor(interaction.guild.members.me);
    if (!perms?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) {
      return interaction.reply({
        content: `☕ I can't post in ${channel} yet. Please give me **Send Messages** and **Embed Links** there.`,
        flags: MessageFlags.Ephemeral,
      });
    }
    const d = { channelId: channel.id, title: '', description: '', footer: '', color: colors.main.toString(16), image: '', thumb: '' };
    drafts.set(key(interaction), d);
    await interaction.reply({ ...view(d), flags: MessageFlags.Ephemeral });
  },

  components: {
    embed: async (interaction, [action]) => {
      const d = drafts.get(key(interaction));
      if (!d) {
        return interaction.reply({ content: '⌛ This builder expired. Start a new one with **/embed**.', flags: MessageFlags.Ephemeral });
      }

      if (action === 'text') {
        return interaction.showModal(new ModalBuilder().setCustomId('embed:savetext').setTitle('Embed text').addComponents(
          input('title', 'Title', TextInputStyle.Short, d.title, 256, 'Leave empty for no title'),
          input('description', 'Description', TextInputStyle.Paragraph, d.description, 4000, 'Your message'),
          input('footer', 'Footer', TextInputStyle.Short, d.footer, 2048, 'Small text at the bottom'),
        ));
      }
      if (action === 'style') {
        return interaction.showModal(new ModalBuilder().setCustomId('embed:savestyle').setTitle('Colour and images').addComponents(
          input('color', 'Colour (hex, like c7b299)', TextInputStyle.Short, d.color, 7, 'c7b299'),
          input('image', 'Big image link', TextInputStyle.Short, d.image, 500, 'https://...'),
          input('thumb', 'Small corner image link', TextInputStyle.Short, d.thumb, 500, 'https://...'),
        ));
      }
      if (action === 'savetext') {
        d.title = interaction.fields.getTextInputValue('title').trim();
        d.description = interaction.fields.getTextInputValue('description').trim();
        d.footer = interaction.fields.getTextInputValue('footer').trim();
        return interaction.update(view(d));
      }
      if (action === 'savestyle') {
        const warn = [];
        const color = interaction.fields.getTextInputValue('color').trim();
        if (!color) d.color = colors.main.toString(16);
        else if (isHex(color)) d.color = color.replace('#', '');
        else warn.push('⚠️ The colour needs 6 characters, like `c7b299`. I kept the old one.');
        for (const [field, label] of [['image', 'big image'], ['thumb', 'corner image']]) {
          const v = interaction.fields.getTextInputValue(field).trim();
          if (!v || isUrl(v)) d[field] = v;
          else warn.push(`⚠️ The ${label} must be a link starting with https://. I kept the old one.`);
        }
        return interaction.update(view(d, warn.join('\n')));
      }
      if (action === 'send') {
        if (!d.title && !d.description) {
          return interaction.reply({ content: '✏️ Write a title or a description first.', flags: MessageFlags.Ephemeral });
        }
        const channel = await interaction.guild.channels.fetch(d.channelId).catch(() => null);
        if (!channel) return interaction.update({ content: '☕ That channel is gone. Start again with **/embed**.', embeds: [], components: [] });
        await channel.send({ embeds: [toEmbed(d)], keepEmbeds: true });
        drafts.delete(key(interaction));
        return interaction.update({ content: `✅ **Sent** to ${channel}!`, embeds: [], components: [] });
      }
      if (action === 'cancel') {
        drafts.delete(key(interaction));
        return interaction.update({ content: '✖️ Builder closed.', embeds: [], components: [] });
      }
    },
  },
};
