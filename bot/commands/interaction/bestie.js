// /bestie: ask someone to be your bestie (up to 3), see someone's besties, or remove one
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const bonds = require('../../lib/bonds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('bestie')
    .setDescription('Besties: up to 3 best friends in this server 🫶')
    .setDMPermission(false)
    .addSubcommand((s) => s.setName('ask').setDescription('Ask someone to be your bestie')
      .addUserOption((o) => o.setName('user').setDescription('Who?').setRequired(true)))
    .addSubcommand((s) => s.setName('list').setDescription("See someone's besties")
      .addUserOption((o) => o.setName('user').setDescription('Whose? (yours if empty)')))
    .addSubcommand((s) => s.setName('remove').setDescription('Stop being besties with someone')
      .addUserOption((o) => o.setName('user').setDescription('Who?').setRequired(true))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const gid = interaction.guildId;
    if (sub === 'ask') return bonds.ask(interaction, 'bestie', interaction.options.getUser('user'));
    if (sub === 'remove') {
      const u = interaction.options.getUser('user');
      const ok = await bonds.end(gid, interaction.user.id, u.id, 'bestie');
      return interaction.reply({ content: ok ? `🫶 You and <@${u.id}> aren't besties anymore.` : `You and <@${u.id}> weren't besties.`, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
    }
    const u = interaction.options.getUser('user') ?? interaction.user;
    const list = await bonds.bestiesOf(gid, u.id);
    return interaction.reply({
      content: list.length ? `🫶 <@${u.id}>'s besties: ${list.map((b) => `<@${b.id}>`).join(', ')}` : `🫶 <@${u.id}> has no besties here yet.`,
      flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] },
    });
  },
};
