const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { WORLD } = require('../../lib/world'); // v1.3: players, pets, badges… are global
const { query } = require('../../db');
const { card, bar } = require('../../lib/ui');
const { stamp } = require('../../lib/time');
const { colors, emoji } = require('../../config');
const { getCafe, closedText, ITEM } = require('../../lib/cafe');
const { RULES, touchWallet } = require('../../lib/economy');
const badges = require('../../lib/badges');
const { walletCard } = require('../../lib/walletcard');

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
    const w = (await query('SELECT * FROM wallets WHERE guild_id = $1 AND user_id = $2', [WORLD, user.id])).rows[0];
    const next = w.daily_last ? new Date(w.daily_last).getTime() + 86400e3 : 0;
    const daily = next > Date.now() ? `collected · next ${stamp(next)}` : '**ready!** Use **/daily**';
    const ready = next <= Date.now();
    const earned = await badges.list(interaction.guildId, user.id);
    const perk = w.perk_until && new Date(w.perk_until) > new Date()
      ? `${emoji.coffee} **Enjoying** ${ITEM[w.perk_item]?.name ?? 'a treat'} · **+${w.perk_xp}% XP** until ${stamp(w.perk_until, 't')}` : '';
    const badgeLine = earned.length ? `**Badges** · ${earned.map((b) => `${b.emoji} ${b.name}`).join(' · ')}` : '';
    const footer = `${w.messages} messages · ${Math.round(w.voice_min / 60)}h in voice here`;
    const member = await interaction.guild.members.fetch(user.id).catch(() => null);

    const pic = await walletCard({
      name: member?.displayName ?? user.username, cafe: cafe.name, credits: w.credits, streak: w.daily_streak, dailyReady: ready,
      self, chat: w.chat_today, voice: w.voice_today, cap: { chat: RULES.chat.dailyCap, voice: RULES.voice.dailyCap },
      badges: earned.length, messages: w.messages, voiceHours: Math.round(w.voice_min / 60),
    });
    if (pic) {
      const vote = self ? await require('../../lib/votenudge').voteLine(interaction.client, user.id) : '';
      return interaction.editReply({
        content: [
          `👛 **${member?.displayName ?? user.username}'s wallet** · ${w.credits} credits`,
          `-# ${ready ? 'daily tip ready: /daily' : `next daily tip ${stamp(next)}`}${perk ? ` · ${perk.replace(/\*\*/g, '')}` : ''} · ${footer}`,
          earned.length ? `-# ${earned.map((b) => `${b.emoji} ${b.name}`).join(' · ')}` : '',
          vote,
        ].filter(Boolean).join('\n'),
        files: [pic], allowedMentions: { parse: [] },
      });
    }

    // Text card if the picture can't be drawn
    const lines = [
      `${emoji.coins} **Credits** · \`${w.credits}\``,
      `${emoji.arrow} **Daily tip** · ${daily} · 🔥 ${w.daily_streak}`,
    ];
    if (perk) lines.push(perk);
    if (badgeLine) lines.push('', badgeLine);
    if (self) {
      lines.push(
        '',
        '**Earned today**',
        `💬 Chat ${bar(w.chat_today, RULES.chat.dailyCap)} \`${w.chat_today}/${RULES.chat.dailyCap}\``,
        `🎧 Voice ${bar(w.voice_today, RULES.voice.dailyCap)} \`${w.voice_today}/${RULES.voice.dailyCap}\``,
        '-# Chatting and hanging out in voice (with someone) earn credits, up to these limits each day.',
      );
      const vote = await require('../../lib/votenudge').voteLine(interaction.client, user.id);
      if (vote) lines.push(vote);
    }
    await interaction.editReply({
      embeds: [card().setAuthor({ name: `${user.username} at ${cafe.name}`, iconURL: user.displayAvatarURL() })
        .setTitle('👛 Wallet').setDescription(lines.join('\n'))
        .setFooter({ text: footer })],
    });
  },
};
