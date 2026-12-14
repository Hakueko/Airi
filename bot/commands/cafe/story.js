// /story (v1.1): Airi's story, one chapter at a time as the café grows, and the weekly café mystery.
const { SlashCommandBuilder, MessageFlags, PermissionFlagsBits: P } = require('discord.js');
const { query } = require('../../db');
const { getCafe, closedText } = require('../../lib/cafe');
const living = require('../../lib/living');
const scheduler = require('../../lib/scheduler');
const { nextAt, nextOf, repeat } = require('../../lib/weekly_at');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('story')
    .setDescription('Airi\'s story and the weekly café mystery 📖')
    .setDMPermission(false)
    .addSubcommand((s) => s.setName('airi').setDescription('Read Airi\'s story (new chapters as the café levels up)'))
    .addSubcommand((s) => s.setName('mystery').setDescription('This week\'s café mystery and its clues'))
    .addSubcommand((s) => s.setName('solve').setDescription('Solve the weekly mystery')
      .addStringOption((o) => o.setName('answer').setDescription('Who was it?').setRequired(true).setMaxLength(60))),

  async execute(interaction) {
    const gid = interaction.guildId;
    const cafe = await getCafe(gid);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    const sub = interaction.options.getSubcommand();
    if (sub === 'airi') {
      const lvl = cafe.level ?? 1;
      const open = living.STORY.filter((c) => lvl >= c.level);
      const next = living.STORY.find((c) => lvl < c.level);
      return interaction.reply({
        content: [`📖 **Airi's story** · ${open.length}/${living.STORY.length} chapters`,
          ...open.map((c, i) => `**${i + 1}. ${c.title}**\n> ${c.text}`),
          next ? `-# 🔒 the next chapter opens at café level ${next.level} (now ${lvl})` : '-# that\'s everything… for now'].join('\n').slice(0, 1990),
        flags: MessageFlags.Ephemeral,
      });
    }
    if (sub === 'mystery') {
      const m = living.MYSTERIES.find((x) => x.key === cafe.mystery_key);
      const now = m && cafe.mystery_week && new Date(cafe.mystery_week).getTime() === living.monday().getTime();
      if (!now) return interaction.reply({ content: '🔍 **No mystery this week yet**\n-# a new one starts every Monday in the café news', flags: MessageFlags.Ephemeral });
      return interaction.reply({
        content: [`🔍 **This week's mystery**`, `> ${m.q}`, ...m.clues.slice(0, cafe.mystery_clues).map((c, i) => `-# clue ${i + 1}: ${c}`),
          cafe.mystery_solver ? `-# ✅ solved by <@${cafe.mystery_solver}>: ${m.who}` : `-# ${3 - cafe.mystery_clues} clue${3 - cafe.mystery_clues === 1 ? '' : 's'} still to come · solve it with **/story solve** (the earlier, the bigger the prize)`].join('\n'),
        flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] },
      });
    }
    const r = await living.solve(interaction.client, gid, interaction.user.id, interaction.options.getString('answer'));
    return interaction.reply({ content: r.text, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
  },

  components: {
    // The travelling merchant's buttons
    living: async (interaction, [action, key]) => {
      if (action !== 'buy') return interaction.deferUpdate();
      const cafe = await getCafe(interaction.guildId);
      const staff = interaction.member.permissions.has(P.ManageGuild) || (cafe.barista_role && interaction.member.roles.cache.has(cafe.barista_role));
      if (!staff) return interaction.reply({ content: '🧳 Only baristas and staff can buy for the café.', flags: MessageFlags.Ephemeral });
      const r = await living.buyBundle(interaction.guildId, interaction.user.id, key);
      if (r.public) {
        await interaction.reply({ content: r.public, allowedMentions: { parse: [] } });
        const left = ((await query('SELECT merchant_stock FROM cafes WHERE guild_id = $1', [interaction.guildId])).rows[0]?.merchant_stock ?? []);
        const rows = interaction.message.components.map((row) => ({ type: 1, components: row.components.filter((b) => left.includes(b.customId.split(':')[2])).map((b) => b.toJSON()) })).filter((r2) => r2.components.length);
        return interaction.message.edit({ components: rows }).catch(() => {});
      }
      return interaction.reply({ content: r.text, flags: MessageFlags.Ephemeral });
    },
  },

  async setup() {
    scheduler.on('living.surpriseEnd', living.surpriseEnd);
    await repeat(scheduler, query, 'living.mystery', () => nextAt(1, 9), living.weeklyMystery);      // Monday 09:00 UTC
    await repeat(scheduler, query, 'living.clue', () => nextOf([2, 4, 6], 15), living.mysteryClue); // Tue/Thu/Sat 15:00
    await repeat(scheduler, query, 'living.gazette', () => nextAt(0, 18), living.gazette);          // Sunday 18:00
    await repeat(scheduler, query, 'living.league', () => nextAt(1, 0, 10), living.closeLeague);    // Monday 00:10
  },
};
