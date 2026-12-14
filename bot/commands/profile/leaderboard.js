// /leaderboard: the server's top 8 (levels, credits, baristas or pets) on a chalkboard
const { SlashCommandBuilder } = require('discord.js');
const { query } = require('../../db');
const levels = require('../../lib/levels');
const { leaderboardCard } = require('../../lib/profilecard');

const BOARDS = {
  levels: {
    title: 'Top regulars', sql: 'SELECT user_id, xp AS v FROM wallets WHERE guild_id = $1 AND xp > 0 ORDER BY xp DESC LIMIT 8',
    show: (v) => `lv ${levels.fromXp(v).level}`, mine: 'SELECT 1 + count(*)::int AS pos FROM wallets WHERE guild_id = $1 AND xp > COALESCE((SELECT xp FROM wallets WHERE guild_id = $1 AND user_id = $2), 0)',
  },
  credits: {
    title: 'Fullest wallets', sql: 'SELECT user_id, credits AS v FROM wallets WHERE guild_id = $1 AND credits > 0 ORDER BY credits DESC LIMIT 8',
    show: (v) => `${v}`, mine: 'SELECT 1 + count(*)::int AS pos FROM wallets WHERE guild_id = $1 AND credits > COALESCE((SELECT credits FROM wallets WHERE guild_id = $1 AND user_id = $2), 0)',
  },
  baristas: {
    title: 'Best baristas', sql: "SELECT barista_id AS user_id, count(*)::int AS v FROM orders WHERE guild_id = $1 AND status = 'served' AND barista_id IS NOT NULL AND barista_id <> user_id GROUP BY barista_id ORDER BY v DESC LIMIT 8",
    show: (v) => `${v} brews`, mine: null,
  },
  pets: {
    title: 'Happiest pets', sql: 'SELECT user_id, level * 1000 + xp AS v, name, level FROM pets WHERE guild_id = $1 ORDER BY level DESC, xp DESC LIMIT 8',
    show: (v, r) => `lv ${r.level}`, mine: null, label: (r, owner) => `${r.name} (${owner})`,
  },
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('The server\'s top regulars, wallets, baristas or pets 🏆')
    .setDMPermission(false)
    .addStringOption((o) => o.setName('board').setDescription('Which list (levels if empty)')
      .addChoices({ name: 'Levels', value: 'levels' }, { name: 'Credits', value: 'credits' }, { name: 'Baristas', value: 'baristas' }, { name: 'Pets', value: 'pets' })),

  async execute(interaction) {
    const key = interaction.options.getString('board') ?? 'levels';
    const B = BOARDS[key];
    await interaction.deferReply();
    const rows = (await query(B.sql, [interaction.guildId])).rows;
    const named = [];
    for (const r of rows) {
      const m = await interaction.guild.members.fetch(r.user_id).catch(() => null);
      const owner = m?.displayName ?? 'Someone who left';
      named.push({ name: B.label ? B.label(r, owner) : owner, value: B.show(r.v, r) });
    }
    const pic = await leaderboardCard({ title: B.title, rows: named });
    const pos = B.mine ? (await query(B.mine, [interaction.guildId, interaction.user.id])).rows[0].pos : null;
    const line = pos ? `-# 🏆 You're **#${pos}** on this list` : '-# 🏆 Keep going!';
    return interaction.editReply(pic ? { content: line, files: [pic] } : {
      content: [`🏆 **${B.title}**`, ...named.map((r, i) => `${i + 1}. ${r.name} · ${r.value}`), line].join('\n'),
    });
  },
};
