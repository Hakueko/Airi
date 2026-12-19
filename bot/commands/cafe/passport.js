// /passport: the cafés you've visited, across every server with Airi
const { MessageFlags } = require('discord.js');
const passport = require('../../lib/passport');

module.exports = {
  _was: '/passport', // v1.3: now /profile passport

  async execute(interaction) {
    const share = interaction.options.getBoolean('share') === true;
    await interaction.deferReply(share ? {} : { flags: MessageFlags.Ephemeral });
    const stamps = await passport.stampsOf(interaction.user.id);
    const next = passport.nextMilestone(stamps.length);
    const pic = await passport.passportCard({ name: interaction.member?.displayName ?? interaction.user.username, stamps });
    const line = next ? `-# 🛂 ${next - stamps.length} more café${next - stamps.length === 1 ? '' : 's'} until **${passport.MILESTONES[next].credits}** bonus credits` : '-# 🛂 A true café traveller!';
    return interaction.editReply(pic ? { content: line, files: [pic] } : { content: `🛂 **${stamps.length}** cafés visited: ${stamps.map((s) => s.cafe_name).join(', ') || 'none yet'}\n${line}` });
  },
};
