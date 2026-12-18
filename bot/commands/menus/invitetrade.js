// Right-click a user → Apps → Invite to trade (v1.3)
const { ContextMenuCommandBuilder, ApplicationCommandType } = require('discord.js');

module.exports = {
  data: new ContextMenuCommandBuilder().setName('Invite to trade').setType(ApplicationCommandType.User).setDMPermission(false),
  async execute(interaction) {
    return require('../cafe/trade').start(interaction, interaction.targetUser);
  },
};
