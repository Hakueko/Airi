// /league (v1.1): the café league between every server with Airi: cups served this week
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { query } = require('../../db');
const living = require('../../lib/living');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('league')
    .setDescription('The café league: which café serves the most cups this week? 🏆')
    .setDMPermission(false),

  async execute(interaction) {
    const gid = interaction.guildId;
    const [top, mine, last] = await Promise.all([
      living.standings(10), living.rankOf(gid),
      query('SELECT l.rank, l.cups, c.name FROM league_results l JOIN cafes c ON c.guild_id = l.guild_id WHERE l.week = (SELECT max(week) FROM league_results) AND l.rank <= 3 ORDER BY l.rank'),
    ]);
    const sunday = new Date(living.monday().getTime() + 7 * 86400e3);
    const medal = (r) => ['🥇', '🥈', '🥉'][r - 1] ?? `\`${String(r).padStart(2)}.\``;
    const lines = [
      '🏆 **The café league** · this week',
      `-# cups served by every café with Airi · orders for the regulars count too · ends <t:${Math.floor(sunday / 1000)}:R>`,
      ...top.map((t) => `${medal(t.rank)} ${t.guild_id === gid ? '**' : ''}${(t.name ?? 'a café').slice(0, 32)}${t.guild_id === gid ? '** ← you' : ''} · ${t.cups} cup${t.cups === 1 ? '' : 's'}`),
      mine && mine.rank > 10 ? `-# your café: #${mine.rank} of ${mine.total} · ${mine.cups} cup${mine.cups === 1 ? '' : 's'}` : !mine ? '-# your café hasn\'t served a cup this week yet' : '',
      last.rows.length ? `-# last week: ${last.rows.map((r) => `${medal(r.rank)} ${r.name}`).join(' · ')}` : '',
    ].filter(Boolean);
    return interaction.reply({ content: lines.join('\n'), flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
  },
};
