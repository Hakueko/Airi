const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { query, getSettings } = require('../../db');
const { card } = require('../../lib/ui');
const { colors } = require('../../config');
const scheduler = require('../../lib/scheduler');

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const nice = (m, d) => `${MONTHS[m - 1]} ${d}`;

// Next 00:05 UTC
function nextRun(from = new Date()) {
  const t = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate(), 0, 5));
  if (t <= from) t.setUTCDate(t.getUTCDate() + 1);
  return t;
}

const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

async function celebrate(client) {
  const now = new Date();
  const m = now.getUTCMonth() + 1;
  const d = now.getUTCDate();
  // Feb 29 birthdays are celebrated on Feb 28 in other years
  const extra = m === 2 && d === 28 && !isLeap(now.getUTCFullYear());
  const r = await query(
    `SELECT m.guild_id, m.user_id FROM members m
     JOIN users u ON u.user_id = m.user_id
     JOIN guilds g ON g.guild_id = m.guild_id AND g.settings->>'birthdayCh' IS NOT NULL
     WHERE (u.birthday_month = $1 AND u.birthday_day = $2) OR ($3 AND u.birthday_month = 2 AND u.birthday_day = 29)`,
    [m, d, extra],
  );
  for (const row of r.rows) {
    try {
      const guild = client.guilds.cache.get(row.guild_id);
      if (!guild) continue;
      const member = await guild.members.fetch(row.user_id).catch(() => null);
      if (!member) continue; // they left the server
      const s = await getSettings(guild.id);
      const ch = await guild.channels.fetch(s.birthdayCh).catch(() => null);
      await ch?.send({
        content: `🎉 <@${member.id}>`,
        embeds: [card(colors.gold).setTitle(`🎂 Happy birthday, ${member.displayName}!`)
          .setDescription('Airi sets a little cake with a candle on the counter, just for you. The whole café is celebrating today! 🕯️')
          .setThumbnail(member.displayAvatarURL({ size: 256 }))
          .setFooter({ text: 'Make a wish ✨' })],
        allowedMentions: { users: [member.id] },
      });
    } catch (err) {
      console.error('[birthday]', row.guild_id, err.message);
    }
  }
}

async function daily(client) {
  try {
    await celebrate(client);
  } finally {
    await scheduler.schedule('birthday.daily', nextRun());
  }
}

module.exports = {
  celebrate,
  data: new SlashCommandBuilder()
    .setName('birthday')
    .setDescription('Tell Airi your birthday and get a cake on the day 🎂')
    .addSubcommand((s) => s.setName('set').setDescription('Save your birthday')
      .addIntegerOption((o) => o.setName('month').setDescription('Month').setRequired(true)
        .addChoices(...MONTHS.map((name, i) => ({ name, value: i + 1 }))))
      .addIntegerOption((o) => o.setName('day').setDescription('Day').setRequired(true).setMinValue(1).setMaxValue(31)))
    .addSubcommand((s) => s.setName('view').setDescription("See your birthday or someone else's")
      .addUserOption((o) => o.setName('user').setDescription('Whose birthday? (you if empty)')))
    .addSubcommand((s) => s.setName('upcoming').setDescription('The next birthdays in this server'))
    .addSubcommand((s) => s.setName('remove').setDescription('Forget your birthday')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const me = interaction.user.id;

    if (sub === 'set') {
      const m = interaction.options.getInteger('month');
      const d = interaction.options.getInteger('day');
      if (d > DAYS_IN[m - 1]) {
        return interaction.reply({ content: `🤔 ${MONTHS[m - 1]} only has **${DAYS_IN[m - 1]}** days. Try again!`, flags: MessageFlags.Ephemeral });
      }
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      await query(
        `INSERT INTO users (user_id, birthday_month, birthday_day) VALUES ($1, $2, $3)
         ON CONFLICT (user_id) DO UPDATE SET birthday_month = $2, birthday_day = $3`,
        [me, m, d],
      );
      let extra = '';
      if (interaction.inGuild()) {
        const s = await getSettings(interaction.guildId);
        if (!s.birthdayCh) extra = '\n-# This server hasn\'t picked a birthday channel yet. An admin can do it in **/settings**.';
      }
      return interaction.editReply(`🎂 Saved! Your birthday is **${nice(m, d)}**. I'll celebrate with you on the day.${extra}`);
    }

    if (sub === 'view') {
      const user = interaction.options.getUser('user') ?? interaction.user;
      const r = await query('SELECT birthday_month m, birthday_day d FROM users WHERE user_id = $1', [user.id]);
      const b = r.rows[0];
      const self = user.id === me;
      const text = b?.m
        ? `🎂 ${self ? 'Your' : `**${user.username}**'s`} birthday is **${nice(b.m, b.d)}**.`
        : self ? "🎂 You haven't told me your birthday yet! Use **/birthday set**." : `🎂 **${user.username}** hasn't shared their birthday yet.`;
      return interaction.reply({ content: text, flags: MessageFlags.Ephemeral });
    }

    if (sub === 'remove') {
      await query('UPDATE users SET birthday_month = NULL, birthday_day = NULL WHERE user_id = $1', [me]);
      return interaction.reply({ content: '🧹 Done, I forgot your birthday.', flags: MessageFlags.Ephemeral });
    }

    if (sub === 'upcoming') {
      if (!interaction.inGuild()) return interaction.reply({ content: 'Use this inside a server.', flags: MessageFlags.Ephemeral });
      await interaction.deferReply();
      const now = new Date();
      const today = (now.getUTCMonth() + 1) * 100 + now.getUTCDate();
      const r = await query(
        `SELECT u.user_id, u.birthday_month m, u.birthday_day d FROM members mb
         JOIN users u ON u.user_id = mb.user_id
         WHERE mb.guild_id = $1 AND u.birthday_month IS NOT NULL
         ORDER BY ((u.birthday_month * 100 + u.birthday_day) < $2), u.birthday_month, u.birthday_day
         LIMIT 10`,
        [interaction.guildId, today],
      );
      const lines = r.rows.map((x) => `${(x.m * 100 + x.d) === today ? '🎉' : '🎂'} **${nice(x.m, x.d)}** · <@${x.user_id}>`);
      return interaction.editReply({
        embeds: [card(colors.gold).setTitle('🎂 Upcoming birthdays')
          .setDescription(lines.length ? lines.join('\n') : 'Nobody here has shared their birthday yet. Be the first with **/birthday set**!')],
        allowedMentions: { parse: [] },
      });
    }
  },

  async setup() {
    scheduler.on('birthday.daily', (client) => daily(client));
    // Make sure exactly one daily birthday job is waiting
    const r = await query("SELECT 1 FROM jobs WHERE kind = 'birthday.daily' AND NOT done LIMIT 1").catch(() => null);
    if (r && !r.rowCount) await scheduler.schedule('birthday.daily', nextRun());
  },
};
