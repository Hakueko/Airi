// Test tools. Only loaded on Airi Dev (DEV_GUILD_ID set) and only for the bot's owner.
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { query } = require('../../db');

if (!process.env.DEV_GUILD_ID) {
  module.exports = {};
} else {
  module.exports = {
    data: new SlashCommandBuilder()
      .setName('dev')
      .setDescription('🛠️ Test tools (Airi Dev only)')
      .addSubcommand((s) => s.setName('reset-rating').setDescription('Forget your /rate stars and note so you can test again'))
      .addSubcommand((s) => s.setName('birthdays-now').setDescription('Post today\'s birthday cards right now (normally at midnight)'))
      .addSubcommand((s) => s.setName('sync').setDescription('Send the commands again to every server Airi Dev is in'))
      .addSubcommand((s) => s.setName('reset-birthday-tests').setDescription('Allow the birthday DM and the owner nudge to happen again')),
    async execute(interaction) {
      const app = await interaction.client.application.fetch();
      const ownerId = app.owner?.ownerId ?? app.owner?.id;
      if (interaction.user.id !== ownerId) {
        return interaction.reply({ content: '🛠️ Only the bot owner can use test tools.', flags: MessageFlags.Ephemeral });
      }
      if (interaction.options.getSubcommand() === 'reset-rating') {
        await query('UPDATE users SET rating = NULL, rating_note = NULL WHERE user_id = $1', [interaction.user.id]);
        return interaction.reply({ content: '🧹 Your rating and note are reset. Try **/rate** again!', flags: MessageFlags.Ephemeral });
      }
      if (interaction.options.getSubcommand() === 'sync') {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const { registerCommands } = require('../../lib/register');
        const res = await registerCommands(interaction.client, [...interaction.client.commands.values()]);
        const lines = res.map((r) => `${r.ok ? '✅' : '❌'} **${r.name}** (${r.id})${r.ok ? '' : ` · ${r.error}`}`);
        return interaction.editReply(`🔄 Commands sent:\n${lines.join('\n') || 'No servers found.'}`);
      }
      if (interaction.options.getSubcommand() === 'reset-birthday-tests') {
        await query('UPDATE users SET bday_dm_year = NULL WHERE user_id = $1', [interaction.user.id]);
        if (interaction.inGuild()) await require('../../db').setSettings(interaction.guildId, { bdayNudged: false });
        return interaction.reply({ content: '🧹 Birthday DM and owner nudge can happen again.', flags: MessageFlags.Ephemeral });
      }
      if (interaction.options.getSubcommand() === 'birthdays-now') {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        await require('../utility/birthday').celebrate(interaction.client);
        return interaction.editReply('🎂 Done! Anyone with a birthday today got their card in the birthday channel.');
      }
    },
  };
}
