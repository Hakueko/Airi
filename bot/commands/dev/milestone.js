// Server-count milestones: checks the count when Airi joins a server (and at start), handles the gift button
// and the owner's "Send to every café" / "Not now" buttons. The texts and the sending live in lib/milestones.js.
const { MessageFlags } = require('discord.js');
const M = require('../../lib/milestones');

async function ownerOnly(interaction) {
  const owners = await require('./showroom').ownerIds(interaction.client).catch(() => []);
  if (owners.includes(interaction.user.id)) return true;
  await interaction.reply({ content: '🛑 **Only Airi\'s owner can do that**', flags: MessageFlags.Ephemeral }).catch(() => {});
  return false;
}

module.exports = {
  components: {
    ms: async (interaction, [action, num]) => {
      const n = Number(num);
      if (action === 'open') return M.claim(interaction, n);
      if (!(await ownerOnly(interaction))) return;
      if (action === 'later') {
        return interaction.update({ content: `🎂 **Not sent** · the ${n} servers thank-you is waiting\n-# type \`airi send milestone ${n}\` in any server when you're ready`, components: [] });
      }
      if (action === 'send') {
        await interaction.update({ content: `📣 **Sending the ${n} servers thank-you to every café…**\n-# I'll tell you when it's done`, components: [] });
        const r = await M.sendAll(interaction.client, n);
        return interaction.followUp({ content: `🎉 **Thank-you sent** to ${r.sent} café${r.sent === 1 ? '' : 's'}${r.failed ? ` · ${r.failed} couldn't be reached (no channel or no permission)` : ''}` }).catch(() => {});
      }
    },
  },
  setup(client) {
    const later = () => setTimeout(() => M.check(client).catch((e) => console.warn('[milestone]', e.message)), 5000);
    client.on('guildCreate', later);
    client.once('ready', later);
  },
};
