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
      .addSubcommand((s) => s.setName('reset-rating').setDescription('Forget your /rate stars and note so you can test again')),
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
    },
  };
}
