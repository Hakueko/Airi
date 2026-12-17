// v1.2 release: the owner's Send / Not yet buttons on the Update Log DM, and the DM itself when a new build starts.
const { MessageFlags } = require('discord.js');
const U = require('../../lib/updatelog12');

module.exports = {
  components: {
    rel: async (interaction, [action]) => {
      const owners = await require('./showroom').ownerIds(interaction.client).catch(() => []);
      if (!owners.includes(interaction.user.id)) return interaction.reply({ content: '🛑 **Only Airi\'s owner can do that**', flags: MessageFlags.Ephemeral });
      const rel = require('../../lib/release');
      if (action === 'later') {
        return interaction.update({ content: '🗺️ **v1.2 stays in your test servers for now**\n-# type `airi preview v1.2` in any server for this message again', components: [] });
      }
      if (action === 'send') {
        if (await rel.isReleased()) return interaction.update({ content: '🗺️ **v1.2 is already out**', components: [] });
        await interaction.update({ content: '📣 **Releasing v1.2…**\n-# turning it on everywhere, registering the commands, then the Update Log goes out (slowly, Discord limits) · I\'ll tell you when it\'s done', components: [] });
        await rel.release();
        await require('../../lib/register').registerCommands(interaction.client, [...interaction.client.commands.values()])
          .catch((e) => console.error('[release] register', e.message));
        const r = await U.sendAll(interaction.client);
        return interaction.followUp({ content: `🎉 **v1.2 is out!** The Update Log went to ${r.sent} café${r.sent === 1 ? '' : 's'}${r.failed ? ` · ${r.failed} couldn't be reached (no channel or no permission)` : ''}` }).catch(() => {});
      }
      return interaction.deferUpdate();
    },
  },
  setup(client) {
    client.once('ready', () => setTimeout(() => U.dmOwner(client).catch((e) => console.warn('[release]', e.message)), 8000));
  },
};
