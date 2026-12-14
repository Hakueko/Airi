const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { query } = require('../../db');
const { card } = require('../../lib/ui');
const { stamp } = require('../../lib/time');
const { colors, emoji } = require('../../config');
const { getCafe, closedText } = require('../../lib/cafe');
const { RULES, touchWallet } = require('../../lib/economy');

const D = RULES.daily;
const DAY = 86400e3;

// 7 cups for the week: ☕ collected, 🎁 the 7th-day bonus, ▫️ still to come
function week(streak) {
  const pos = ((streak - 1) % 7) + 1;
  return Array.from({ length: 7 }, (_, i) => (i < pos ? '☕' : i === 6 ? '🎁' : '▫️')).join(' ');
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('daily')
    .setDescription('Pick up your daily tip from the café jar 💰')
    .setDMPermission(false),

  async execute(interaction) {
    const cafe = await getCafe(interaction.guildId);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    await interaction.deferReply();
    await touchWallet(interaction.guildId, interaction.user.id);
    const w = (await query('SELECT * FROM wallets WHERE guild_id = $1 AND user_id = $2', [interaction.guildId, interaction.user.id])).rows[0];
    const last = w.daily_last ? new Date(w.daily_last).getTime() : 0;
    const now = Date.now();

    if (now - last < DAY) {
      return interaction.editReply({
        embeds: [card(colors.dark).setTitle('💰 Already collected').setDescription([
          'The tip jar is empty for you today.',
          `${emoji.arrow} Next tip ${stamp(last + DAY)}`,
          `${emoji.arrow} Streak: **${w.daily_streak} day${w.daily_streak === 1 ? '' : 's'}** 🔥`,
          `-# Come back within ${D.graceHours} hours of your last tip to keep the streak.`,
        ].join('\n'))],
      });
    }

    const kept = last && now - last < D.graceHours * 3600e3;
    const streak = kept ? w.daily_streak + 1 : 1;
    const bonus = Math.min((streak - 1) * D.perStreak, D.maxStreakBonus);
    const weekly = streak % 7 === 0 ? D.weekBonus : 0;
    const total = D.base + bonus + weekly;
    const r = await query(
      `UPDATE wallets SET credits = credits + $3, daily_last = now(), daily_streak = $4
       WHERE guild_id = $1 AND user_id = $2 AND (daily_last IS NULL OR daily_last <= now() - interval '1 day')
       RETURNING credits`,
      [interaction.guildId, interaction.user.id, total, streak],
    );
    if (!r.rowCount) return interaction.editReply('💰 You just collected it! Check again tomorrow.');

    const note = kept ? `🔥 **${streak}-day streak!**` : last ? '☁️ Your streak cooled down, starting fresh at day 1.' : '🌱 Your first tip! Come back tomorrow to start a streak.';
    const parts = [`${D.base} tip`];
    if (bonus) parts.push(`+${bonus} streak`);
    if (weekly) parts.push(`+${weekly} weekly bonus 🎁`);
    await interaction.editReply({
      embeds: [card(weekly ? colors.gold : colors.main)
        .setAuthor({ name: `${interaction.member.displayName}'s tip jar`, iconURL: interaction.user.displayAvatarURL() })
        .setTitle(`💰 +${total} credits`)
        .setDescription([
          `Airi slides a warm cup and your tip across the counter at **${cafe.name}**. ☕`,
          '',
          note,
          `${emoji.arrow} **This week** · ${week(streak)}`,
          `${emoji.coins} **Wallet** · \`${r.rows[0].credits}\` credits`,
          `-# ${parts.join(' · ')} · next tip ${stamp(now + DAY)}`,
          await require('../../lib/votenudge').voteLine(interaction.client, interaction.user.id),
        ].filter((x) => x !== null).join('\n'))],
    });
  },
};
