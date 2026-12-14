// /tournament: this week's game tournament (every win counts). Also wires up all server events.
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const events = require('../../lib/events');
const scheduler = require('../../lib/scheduler');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('tournament')
    .setDescription('This week\'s game tournament: every win counts, top 3 win credits 🏆'),

  async execute(interaction) {
    if (!interaction.inGuild()) return interaction.reply({ content: 'Tournaments happen in servers ☕', flags: MessageFlags.Ephemeral });
    await interaction.deferReply();
    const rows = await events.standings(interaction.guildId);
    const named = [];
    for (const r of rows) {
      const m = await interaction.guild.members.fetch(r.user_id).catch(() => null);
      named.push({ name: m?.displayName ?? 'a regular', value: `${r.points} win${r.points === 1 ? '' : 's'}`, id: r.user_id });
    }
    const end = Math.floor(events.weekEnd() / 1000);
    const mine = rows.find((r) => r.user_id === interaction.user.id);
    const info = [
      `-# Every game win counts (Brewdle, trivia, flags, tic-tac-toe…). Ends <t:${end}:R>. Prizes: ${events.PRIZES.map((p) => `${p}`).join(' / ')} credits and a 🏆 badge for the winner.`,
      mine ? `-# You: **${mine.points}** win${mine.points === 1 ? '' : 's'}` : '-# You haven\'t won a game this week yet. Try /brewdle or /trivia!',
    ].join('\n');
    const pic = await require('../../lib/profilecard').leaderboardCard({ title: 'Weekly tournament', rows: named }).catch(() => null);
    if (pic) return interaction.editReply({ content: info, files: [pic] });
    const medal = ['🥇', '🥈', '🥉'];
    return interaction.editReply({ content: [`## 🏆 Weekly tournament`, ...(named.length ? named.map((r, i) => `${medal[i] ?? `${i + 1}.`} **${r.name}** · ${r.value}`) : ['Nobody has won a game yet this week!']), info].join('\n') });
  },

  components: { drop: events.grab },

  setup(client) {
    scheduler.on('tourney.end', events.endWeek);
    scheduler.on('drop.fall', events.fall);
    client.once(require('discord.js').Events.ClientReady, () => { events.planWeek().catch((e) => console.warn('[tourney] plan', e.message)); events.loadCounting().catch(() => {}); });
    client.on('messageCreate', events.onCount);
  },
};
