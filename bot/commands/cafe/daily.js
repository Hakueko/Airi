const { SlashCommandBuilder, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { WORLD } = require('../../lib/world'); // v1.3: players, pets, badges… are global
const { query } = require('../../db');
const { stamp } = require('../../lib/time');
const { getCafe, closedText } = require('../../lib/cafe');
const { RULES, touchWallet } = require('../../lib/economy');

const D = RULES.daily;
const FREEZE_MAX = 2; // streak freezes you can hold (one earned every 7-day streak)
const DAY = 86400e3;

// 7 cups for the week: ☕ collected, 🎁 the 7th-day bonus, ▫️ still to come
function week(streak) {
  const pos = ((streak - 1) % 7) + 1;
  return Array.from({ length: 7 }, (_, i) => (i < pos ? '☕' : i === 6 ? '🎁' : '▫️')).join(' ');
}

module.exports = {
  data: require('../../lib/install').anywhere(new SlashCommandBuilder())
    .setName('daily')
    .setDescription('Pick up your daily tip from the café jar 💰')
    .addBooleanOption((o) => o.setName('remind').setDescription('Get a DM when your next daily is ready (and your streak is at risk)')),

  async execute(interaction) {
    const rem = interaction.options?.getBoolean?.('remind');
    if (rem !== null && rem !== undefined) {
      await query(`INSERT INTO wallets (guild_id, user_id, remind_daily) VALUES ($1, $2, $3)
        ON CONFLICT (guild_id, user_id) DO UPDATE SET remind_daily = $3`, [WORLD, interaction.user.id, rem]);
      return interaction.reply({ content: rem ? '⏰ **Reminders on** · I\'ll DM you when your daily is ready · turn off with **/daily remind:False**' : '⏰ Reminders off.', flags: MessageFlags.Ephemeral });
    }
    const cafe = await getCafe(interaction.guildId);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    await interaction.deferReply();
    await touchWallet(interaction.guildId, interaction.user.id);
    const w = (await query('SELECT * FROM wallets WHERE guild_id = $1 AND user_id = $2', [WORLD, interaction.user.id])).rows[0];
    const last = w.daily_last ? new Date(w.daily_last).getTime() : 0;
    const now = Date.now();

    if (now - last < DAY) {
      return interaction.editReply({
        content: [require('../../lib/i18n').t(interaction.locale)('daily.already'),
          `-# next tip ${stamp(last + DAY)} · 🔥 ${w.daily_streak}-day streak · come back within ${D.graceHours} hours of your last tip to keep it`].join('\n'),
        components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('dailyg:show').setLabel(require('../../lib/i18n').t(interaction.locale)('daily.goals')).setEmoji('🎯').setStyle(ButtonStyle.Secondary))],
      });
    }

    const inTime = last && now - last < D.graceHours * 3600e3;
    // v1.3: a streak freeze saves the streak once when a day was missed (missed by up to a week)
    const frozen = !inTime && last && w.streak_freezes > 0 && w.daily_streak > 1 && now - last < 8 * DAY;
    const kept = inTime || frozen;
    const streak = kept ? w.daily_streak + 1 : 1;
    const earnFreeze = streak % 7 === 0 && (w.streak_freezes - (frozen ? 1 : 0)) < FREEZE_MAX;
    const bonus = Math.min((streak - 1) * D.perStreak, D.maxStreakBonus);
    const weekly = streak % 7 === 0 ? D.weekBonus : 0;
    const boost = await require('../../lib/airihome').isBooster(interaction.client, interaction.user.id).catch(() => false) ? Math.round((D.base + bonus + weekly) / 2) : 0; // v1.3.2: boosters of Airi's home get +50%
    const total = D.base + bonus + weekly + boost;
    const r = await query(
      `UPDATE wallets SET credits = credits + $3, daily_last = now(), daily_streak = $4, streak_freezes = streak_freezes + $5
       WHERE guild_id = $1 AND user_id = $2 AND (daily_last IS NULL OR daily_last <= now() - interval '1 day')
       RETURNING credits, streak_freezes`,
      [WORLD, interaction.user.id, total, streak, (earnFreeze ? 1 : 0) - (frozen ? 1 : 0)],
    );
    if (!r.rowCount) return interaction.editReply('💰 You just collected it! Check again tomorrow.');
    require('../../lib/achieve').reach(interaction.user.id, 'streak', streak).catch(() => {});
    require('../../lib/seasons').add(interaction.user.id, 'daily', 1).catch(() => {});
    require('../../lib/bond').add(interaction.user.id, 3).catch(() => {});
    if (w.remind_daily) await require('../../lib/scheduler').schedule('daily.remind', new Date(Date.now() + DAY + 60e3), { uid: interaction.user.id });

    const note = frozen ? `🧊 A streak freeze saved your **${streak}-day streak!**` : kept ? `🔥 **${streak}-day streak!**` : last ? '☁️ Your streak cooled down, starting fresh at day 1.' : '🌱 Your first tip! Come back tomorrow to start a streak.';
    const parts = [`${D.base} tip`];
    if (bonus) parts.push(`+${bonus} streak`);
    if (weekly) parts.push(`+${weekly} weekly bonus 🎁`);
    if (boost) parts.push(`+${boost} booster thanks 💜`);
    if (earnFreeze) parts.push('+1 streak freeze 🧊');
    else if (r.rows[0].streak_freezes) parts.push(`🧊 ${r.rows[0].streak_freezes} freeze${r.rows[0].streak_freezes === 1 ? '' : 's'}`);
    const vote = await require('../../lib/votenudge').voteLine(interaction.client, interaction.user.id);
    const qq = await require('../../lib/quests').today(interaction.user.id).catch(() => null); // v1.3 #7
    const quest = qq && !qq.done ? `-# ${qq.npcObj?.emoji ?? '☕'} today's quest from ${qq.npcObj?.name ?? 'a regular'}: ${qq.text} (${qq.have}/${qq.need}) · pays ${require('../../lib/quests').PAY}` : '';
    await interaction.editReply({
      content: [
        require('../../lib/i18n').t(interaction.locale)('daily.got', { total, cafe: cafe.name }),
        `-# ${note.replace(/\*\*/g, '')} · this week ${week(streak)}`,
        `-# ${parts.join(' · ')} · wallet ${r.rows[0].credits} · next tip ${stamp(now + DAY)}`,
        quest,
        vote,
      ].filter(Boolean).join('\n'),
      components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('dailyg:show').setLabel(require('../../lib/i18n').t(interaction.locale)('daily.goals')).setEmoji('🎯').setStyle(ButtonStyle.Secondary))],
      allowedMentions: { parse: [] },
    });
  },

  // v1.3: /goals moved here, behind the "Today's goals" button
  components: {
    dailyg: async (interaction) => require('../profile/goals').execute(interaction),
  },

  setup() {
    require('../../lib/scheduler').on('daily.remind', async (client, { uid }) => {
      const w = (await query('SELECT daily_last, daily_streak, remind_daily FROM wallets WHERE guild_id = $1 AND user_id = $2', [WORLD, uid])).rows[0];
      if (!w?.remind_daily || !w.daily_last || Date.now() - new Date(w.daily_last).getTime() < DAY - 120e3) return; // claimed again, or turned off
      const u = await client.users.fetch(uid).catch(() => null);
      await u?.send(`⏰ **Your daily tip is ready!**\n-# ${w.daily_streak > 1 ? `keep your ${w.daily_streak}-day streak going · ` : ''}**/daily** anywhere · turn reminders off with **/daily remind:False**`).catch(() => {});
    });
  },
};
