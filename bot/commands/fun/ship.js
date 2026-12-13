// /ship: how well do two people brew together? A love percentage (always the same for the same two people).
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const interact = require('../../lib/interact');

const LINES = [
  [90, 'A perfect blend. Like espresso and steamed milk.'], [75, 'Very sweet! Someone order them a shared dessert.'],
  [55, 'A cozy pair. A few more coffee dates and who knows?'], [35, 'Friendly sips. Maybe start with a latte, not a wedding.'],
  [15, 'Like tea in a coffee cup. Could work, a little odd.'], [0, 'Decaf energy. Better as friends!'],
];

function percent(a, b) {
  const [x, y] = [a, b].sort();
  let h = 2166136261;
  for (const ch of `${x}+${y}:airi`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h % 101;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ship')
    .setDescription('How well do two people brew together? 💞')
    .setDMPermission(false)
    .addUserOption((o) => o.setName('user').setDescription('Who?').setRequired(true))
    .addUserOption((o) => o.setName('with').setDescription('With whom? (you if empty)')),

  async execute(interaction) {
    const a = interaction.options.getUser('with') ?? interaction.user;
    const b = interaction.options.getUser('user');
    if (a.id === b.id) return interaction.reply({ content: '💞 100%. Self-love is the best blend!', flags: MessageFlags.Ephemeral });
    await interaction.deferReply();
    const pct = percent(a.id, b.id);
    const line = LINES.find(([min]) => pct >= min)[1];
    const g = interaction.guild;
    const [ma, mb] = await Promise.all([g.members.fetch(a.id).catch(() => null), g.members.fetch(b.id).catch(() => null)]);
    const pic = await interact.shipCard(interact.who(ma, a), interact.who(mb, b), pct, line);
    const text = `💞 **${ma?.displayName ?? a.username}** + **${mb?.displayName ?? b.username}** = **${pct}%**`;
    return interaction.editReply(pic ? { content: `-# ${text}`, files: [pic], allowedMentions: { parse: [] } } : { content: `${text}\n${line}`, allowedMentions: { parse: [] } });
  },
};
