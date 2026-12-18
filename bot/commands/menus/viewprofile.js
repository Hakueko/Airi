// Right-click a user → Apps → View profile (v1.3)
const { ContextMenuCommandBuilder, ApplicationCommandType } = require('discord.js');
const { anywhere } = require('../../lib/install');
const as = (interaction, sub, values) => Object.assign(interaction, { options: { getSubcommand: () => sub, getSubcommand_: sub, getUser: (k) => values[k] ?? null, getString: (k) => values[k] ?? null, getInteger: (k) => values[k] ?? null, getFocused: () => '' } });

module.exports = {
  data: anywhere(new ContextMenuCommandBuilder().setName('View profile').setType(ApplicationCommandType.User)),
  as,
  async execute(interaction) {
    return require('../profile/profile').execute(as(interaction, 'view', { user: interaction.targetUser }));
  },
};
