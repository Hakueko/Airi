// /coffee-date: invite a friend for a coffee. Days in a row build a little friendship streak.
const { SlashCommandBuilder, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { WORLD } = require('../../lib/world'); // v1.3: players, pets, badges… are global
const { query } = require('../../db');
const { getCafe, closedText } = require('../../lib/cafe');
const badges = require('../../lib/badges');

const INVITE_MIN = 10;
const reward = (streak) => 5 + Math.min(streak, 7);
const pair = (x, y) => (x < y ? [x, y] : [y, x]);

module.exports = {
  data: new SlashCommandBuilder()
    .setName('coffee-date')
    .setDescription('Invite a friend for a coffee; come back together every day for a streak ☕💬')
    .setDMPermission(false)
    .addUserOption((o) => o.setName('friend').setDescription('Who would you like to have a coffee with?').setRequired(true)),

  async execute(interaction) {
    const cafe = await getCafe(interaction.guildId);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    const friend = interaction.options.getUser('friend');
    if (friend.bot) return interaction.reply({ content: "🤖 Bots don't drink coffee (sadly). Pick a friend!", flags: MessageFlags.Ephemeral });
    if (friend.id === interaction.user.id) return interaction.reply({ content: '☕ A coffee with yourself is called a quiet morning. Invite a friend!', flags: MessageFlags.Ephemeral });
    const [a, b] = pair(interaction.user.id, friend.id);
    const d = (await query('SELECT * FROM coffee_dates WHERE guild_id = $1 AND a = $2 AND b = $3', [interaction.guildId, a, b])).rows[0];
    const streak = d?.streak && d.last_day && new Date(d.last_day).getTime() >= Date.now() - 2 * 86400e3 ? d.streak : 0;
    await interaction.reply({
      content: `☕💬 <@${interaction.user.id}> invites <@${friend.id}> for a coffee date!${streak ? ` (🔥 ${streak} day${streak === 1 ? '' : 's'} in a row so far)` : ''}\n-# Accept within ${INVITE_MIN} minutes`,
      components: [new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`date:yes:${interaction.user.id}:${friend.id}:${Date.now()}`).setLabel("I'd love to").setEmoji('☕').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`date:no:${interaction.user.id}:${friend.id}:${Date.now()}`).setLabel('Maybe later').setStyle(ButtonStyle.Secondary),
      )],
      allowedMentions: { users: [friend.id] },
    });
  },

  components: {
    date: async (interaction, [answer, from, to, at]) => {
      if (interaction.user.id !== to) return interaction.reply({ content: '☕ This invite is for someone else!', flags: MessageFlags.Ephemeral });
      await interaction.deferUpdate();
      if (answer === 'no') return interaction.editReply({ content: `-# ☕ <@${to}> can't make it right now. Maybe later!`, components: [], allowedMentions: { parse: [] } });
      if (Date.now() - Number(at) > INVITE_MIN * 60e3) return interaction.editReply({ content: '-# ☕ This invite went cold. Send a new one with **/coffee-date**!', components: [] });
      const gid = interaction.guildId;
      const [a, b] = pair(from, to);
      // Same pair, once a day: the streak goes up if the last date was yesterday. Only the first date of the day pays.
      const r = await query(
        `WITH before AS (SELECT last_day FROM coffee_dates WHERE guild_id = $1 AND a = $2 AND b = $3)
         INSERT INTO coffee_dates (guild_id, a, b, streak, best, total, last_day) VALUES ($1, $2, $3, 1, 1, 1, CURRENT_DATE)
         ON CONFLICT (guild_id, a, b) DO UPDATE SET
           streak = CASE WHEN coffee_dates.last_day = CURRENT_DATE THEN coffee_dates.streak
                         WHEN coffee_dates.last_day = CURRENT_DATE - 1 THEN coffee_dates.streak + 1 ELSE 1 END,
           best = GREATEST(coffee_dates.best, CASE WHEN coffee_dates.last_day = CURRENT_DATE - 1 THEN coffee_dates.streak + 1 ELSE 1 END),
           total = coffee_dates.total + CASE WHEN coffee_dates.last_day = CURRENT_DATE THEN 0 ELSE 1 END,
           last_day = CURRENT_DATE
         RETURNING streak, ((SELECT last_day FROM before) IS DISTINCT FROM CURRENT_DATE) AS first_today`,
        [gid, a, b]);
      const d = r.rows[0];
      const table = await require('../../lib/seats').seatTogether(gid, [from, to]);
      const paid = d.first_today ? reward(d.streak) : 0;
      if (paid) {
        for (const u of [from, to]) {
          await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ($1, $2, $3)
            ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $3`, [WORLD, u, paid]);
        }
      }
      await interaction.editReply({
        content: `☕💬 <@${from}> and <@${to}> are sharing a coffee at the ${table.emoji} ${table.name.toLowerCase()}!`
          + `${d.streak > 1 ? ` 🔥 **${d.streak} days in a row!**` : ''}\n-# ${paid ? `+${paid} credits each · sitting together gives +10% XP` : 'You already had your coffee date today, but it\'s always nice to chat 💛'}`,
        components: [], allowedMentions: { parse: [] },
      });
      if (d.streak >= 3) {
        for (const u of [from, to]) await badges.announce(interaction.channel, u, await badges.award(gid, u, 'buddies'));
      }
    },
  },
};
