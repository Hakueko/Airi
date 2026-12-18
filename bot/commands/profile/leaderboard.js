// /leaderboard: the server's top 8 (levels, credits, baristas or pets) on a chalkboard
const { SlashCommandBuilder } = require('discord.js');
const { query } = require('../../db');
const levels = require('../../lib/levels');
const { leaderboardCard } = require('../../lib/profilecard');

// v1.3: players are global. "server" ranks the people who play in this server, "world" ranks everyone.
// $1 = this server, $2 = WORLD (the scope of players' own rows)
const HERE = 'JOIN branch_members b ON b.user_id = w.user_id AND b.guild_id = $1';
const ANY = ' AND $1::text IS NOT NULL'; // the world list doesn't need this server, but the query still gets it
const BOARDS = {
  levels: {
    title: 'Top regulars', show: (v) => `lv ${levels.fromXp(v).level}`,
    sql: (world) => `SELECT w.user_id, w.xp AS v FROM wallets w ${world ? '' : HERE} WHERE w.guild_id = $2${world ? ANY : ''} AND w.xp > 0 ORDER BY w.xp DESC LIMIT 8`,
    mine: (world) => `SELECT 1 + count(*)::int AS pos FROM wallets w ${world ? '' : HERE} WHERE w.guild_id = $2${world ? ANY : ''} AND w.xp > COALESCE((SELECT xp FROM wallets WHERE guild_id = $2 AND user_id = $3), 0)`,
  },
  credits: {
    title: 'Fullest wallets', show: (v) => `${v}`,
    sql: (world) => `SELECT w.user_id, w.credits AS v FROM wallets w ${world ? '' : HERE} WHERE w.guild_id = $2${world ? ANY : ''} AND w.credits > 0 ORDER BY w.credits DESC LIMIT 8`,
    mine: (world) => `SELECT 1 + count(*)::int AS pos FROM wallets w ${world ? '' : HERE} WHERE w.guild_id = $2${world ? ANY : ''} AND w.credits > COALESCE((SELECT credits FROM wallets WHERE guild_id = $2 AND user_id = $3), 0)`,
  },
  baristas: {
    title: 'Best baristas', show: (v) => `${v} brews`, mine: null,
    sql: (world) => `SELECT barista_id AS user_id, count(*)::int AS v FROM orders WHERE ${world ? '$1::text IS NOT NULL AND $2::text IS NOT NULL' : 'guild_id = $1 AND $2::text IS NOT NULL'} AND status = 'served' AND barista_id IS NOT NULL AND barista_id <> user_id AND barista_id NOT LIKE 'npc:%' GROUP BY barista_id ORDER BY v DESC LIMIT 8`,
  },
  pets: {
    title: 'Happiest pets', show: (v, r) => `lv ${r.level}`, mine: null, label: (r, owner) => `${r.name} (${owner})`,
    sql: (world) => `SELECT w.user_id, w.level * 1000 + w.xp AS v, w.name, w.level FROM pets w ${world ? '' : HERE} WHERE w.guild_id = $2${world ? ANY : ''} ORDER BY w.level DESC, w.xp DESC LIMIT 8`,
  },
};
const { WORLD } = require('../../lib/world');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('The top regulars, wallets, baristas or pets, here or in the whole Airi world 🏆')
    .setDMPermission(false)
    .addStringOption((o) => o.setName('board').setDescription('Which list (levels if empty)')
      .addChoices({ name: 'Levels', value: 'levels' }, { name: 'Credits', value: 'credits' }, { name: 'Baristas', value: 'baristas' }, { name: 'Pets', value: 'pets' }))
    .addStringOption((o) => o.setName('scope').setDescription('This server or the whole world (this server if empty)')
      .addChoices({ name: 'This server', value: 'server' }, { name: 'The whole world', value: 'world' })),

  async execute(interaction) {
    const key = interaction.options.getString('board') ?? 'levels';
    const B = BOARDS[key];
    await interaction.deferReply();
    const world = interaction.options.getString('scope') === 'world';
    const rows = (await query(B.sql(world), [interaction.guildId, WORLD])).rows;
    const named = [];
    for (const r of rows) {
      const m = await interaction.guild.members.fetch(r.user_id).catch(() => null);
      const u = m ? null : await interaction.client.users.fetch(r.user_id).catch(() => null);
      const owner = m?.displayName ?? u?.globalName ?? u?.username ?? 'Someone who left';
      named.push({ name: B.label ? B.label(r, owner) : owner, value: B.show(r.v, r) });
    }
    const pic = await leaderboardCard({ title: B.title, rows: named });
    const pos = B.mine ? (await query(B.mine(world), [interaction.guildId, WORLD, interaction.user.id])).rows[0].pos : null;
    const line = `${pos ? `-# 🏆 You're **#${pos}** on this list` : '-# 🏆 Keep going!'} · ${world ? '🌍 the whole Airi world' : '🏡 this server'}`;
    return interaction.editReply(pic ? { content: line, files: [pic] } : {
      content: [`🏆 **${B.title}**`, ...named.map((r, i) => `${i + 1}. ${r.name} · ${r.value}`), line].join('\n'),
    });
  },
};
