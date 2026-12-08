const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { query } = require('../../db');
const { card, bar } = require('../../lib/ui');
const { stamp } = require('../../lib/time');
const { colors, emoji } = require('../../config');
const { getCafe, closedText, ITEM } = require('../../lib/cafe');
const { RULES, touchWallet } = require('../../lib/economy');
const badges = require('../../lib/badges');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('wallet')
    .setDescription('Check your café credits and how much you earned today 👛')
    .setDMPermission(false)
    .addUserOption((o) => o.setName('user').setDescription('Whose wallet? (yours if empty)')),

  async execute(interaction) {
    const cafe = await getCafe(interaction.guildId);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    const user = interaction.options.getUser('user') ?? interaction.user;
    const self = user.id === interaction.user.id;
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await touchWallet(interaction.guildId, user.id);
    const w = (await query('SELECT * FROM wallets WHERE guild_id = $1 AND user_id = $2', [interaction.guildId, user.id])).rows[0];
    const next = w.daily_last ? new Date(w.daily_last).getTime() + 86400e3 : 0;
    const daily = next > Date.now() ? `collected · next ${stamp(next)}` : '**ready!** Use **/daily**';
    const lines = [
      `${emoji.coins} **Credits** · \`${w.credits}\``,
      `${emoji.arrow} **Daily tip** · ${daily} · 🔥 ${w.daily_streak}`,
    ];
    if (w.perk_until && new Date(w.perk_until) > new Date()) {
      lines.push(`${emoji.coffee} **Enjoying** · ${ITEM[w.perk_item]?.name ?? 'a treat'} · **+${w.perk_xp}% XP** until ${stamp(w.perk_until, 't')}`);
    }
    const earned = await badges.list(interaction.guildId, user.id);
    if (earned.length) lines.push('', `**Badges** · ${earned.map((b) => `${b.emoji} ${b.name}`).join(' · ')}`);
    if (self) {
      lines.push(
        '',
        '**Earned today**',
        `💬 Chat ${bar(w.chat_today, RULES.chat.dailyCap)} \`${w.chat_today}/${RULES.chat.dailyCap}\``,
        `🎧 Voice ${bar(w.voice_today, RULES.voice.dailyCap)} \`${w.voice_today}/${RULES.voice.dailyCap}\``,
        '-# Chatting and hanging out in voice (with someone) earn credits, up to these limits each day.',
      );
    }
    await interaction.editReply({
      embeds: [card().setAuthor({ name: `${user.username} at ${cafe.name}`, iconURL: user.displayAvatarURL() })
        .setTitle('👛 Wallet').setDescription(lines.join('\n'))
        .setFooter({ text: `${w.messages} messages · ${Math.round(w.voice_min / 60)}h in voice here` })],
    });
  },
};
