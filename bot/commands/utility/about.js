const {
  SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');
const { card } = require('../../lib/ui');
const { colors, emoji, version, news, supportUrl } = require('../../config');

function aboutCard(interaction) {
  const { client } = interaction;
  const response = Math.max(0, Date.now() - interaction.createdTimestamp);
  const shard = interaction.guild?.shardId ?? 0;
  const on12 = require('../../lib/release').isOnSync(interaction.guildId);
  return [
    `☕ **Airi, your cozy café bot** · ${on12 ? 'v1.2' : version} · ${emoji.online} online and brewing`,
    `-# ping ${Math.max(0, Math.round(client.ws.ping))} ms · response ${response} ms · Frankfurt · shard ${shard} · ${client.guilds.cache.size} servers · build ${(process.env.RENDER_GIT_COMMIT ?? 'local').slice(0, 7)}`,
    `-# ✨ ${on12 ? require('../../config').news12 : news}`,
  ].join('\n');
}

function buttons(client) {
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('about:refresh').setLabel('Refresh').setEmoji('🔄').setStyle(ButtonStyle.Secondary),
    require('../../lib/invite').inviteButton(client, 'Add Airi'),
    new ButtonBuilder().setLabel('Vote').setEmoji('⭐').setStyle(ButtonStyle.Link)
      .setURL(`https://top.gg/bot/${client.user.id}/vote`),
  );
  if (supportUrl) {
    row.addComponents(new ButtonBuilder().setLabel('Support').setEmoji('🛟').setStyle(ButtonStyle.Link).setURL(supportUrl));
  }
  return [row];
}

module.exports = {
  data: new SlashCommandBuilder().setName('about').setDescription('Meet Airi: status, version and useful links ☕'),
  async execute(interaction) {
    await interaction.reply({ content: aboutCard(interaction), components: buttons(interaction.client) });
  },
  components: {
    about: async (interaction) => {
      await interaction.update({ content: aboutCard(interaction), embeds: [], components: buttons(interaction.client) });
    },
  },
};
