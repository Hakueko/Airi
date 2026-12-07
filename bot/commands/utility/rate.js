const {
  SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder,
  TextInputStyle, MessageFlags,
} = require('discord.js');
const { query } = require('../../db');
const { card, plural } = require('../../lib/ui');
const { colors, emoji, feedbackChannelId } = require('../../config');

async function stats() {
  const r = await query('SELECT rating, count(*)::int AS c FROM users WHERE rating IS NOT NULL GROUP BY rating');
  const c = [0, 0, 0, 0, 0, 0];
  for (const row of r.rows) c[row.rating] = row.c;
  const total = c.reduce((a, b) => a + b, 0);
  const avg = total ? c.reduce((sum, n, stars) => sum + n * stars, 0) / total : 0;
  return { c, total, avg };
}

// The card belongs to whoever ran /rate: it shows their rating and greys out
// the stars once they have rated (like the Bot Designer version).
async function myRating(userId) {
  return (await query('SELECT rating, rating_note FROM users WHERE user_id = $1', [userId])).rows[0] ?? {};
}

async function rateCard(owner) {
  const { c, total, avg } = await stats();
  const mine = owner.rating;
  const top = mine
    ? `You rated Airi **${mine} ★**. Thank you for helping the café grow! 💛`
    : 'How was your time at the café? Pick from **1** to **5** stars.\n*You can rate once, so take your time.*';
  const lines = [top, ''];
  if (!total) {
    lines.push('**What people think**', 'No ratings yet. Be the first!');
  } else {
    lines.push(`**What people think** · ⭐ **${avg.toFixed(1)}** from ${plural(total, 'rating')}`);
    for (let s = 5; s >= 1; s--) lines.push(`${'⭐'.repeat(s)} · \`${c[s]}\``);
  }
  return card(colors.dark).setTitle('Rate Airi ☕').setDescription(lines.join('\n'))
    .setFooter({ text: 'Every rating is read with a warm cup of coffee' });
}

const noteButton = (disabled = false) => new ButtonBuilder()
  .setCustomId('rate:note').setLabel('Leave a note').setEmoji('📝').setStyle(ButtonStyle.Secondary).setDisabled(disabled);

const starButtons = (owner) => [
  new ActionRowBuilder().addComponents([1, 2, 3, 4, 5].map((n) => new ButtonBuilder()
    .setCustomId(`rate:give:${n}`).setLabel(String(n)).setEmoji(emoji.star).setStyle(ButtonStyle.Secondary)
    .setDisabled(Boolean(owner.rating)))),
  new ActionRowBuilder().addComponents(noteButton(Boolean(owner.rating_note))),
];

module.exports = {
  data: new SlashCommandBuilder().setName('rate').setDescription('How was your café visit? Leave Airi a star rating ☕'),

  async execute(interaction) {
    await interaction.deferReply();
    const owner = await myRating(interaction.user.id);
    await interaction.editReply({ embeds: [await rateCard(owner)], components: starButtons(owner) });
  },

  components: {
    rate: async (interaction, [action, n]) => {
      if (action === 'give') {
        await interaction.deferUpdate();
        const saved = await query(
          `INSERT INTO users (user_id, rating) VALUES ($1, $2)
           ON CONFLICT (user_id) DO UPDATE SET rating = $2 WHERE users.rating IS NULL
           RETURNING rating`,
          [interaction.user.id, Number(n)],
        );
        if (!saved.rowCount) {
          const mine = (await query('SELECT rating FROM users WHERE user_id = $1', [interaction.user.id])).rows[0]?.rating;
          return interaction.followUp({ content: `You already rated Airi **${mine} ★**. Thank you! 💛`, flags: MessageFlags.Ephemeral });
        }
        // Refresh the card with the new numbers (and grey it out if it's the clicker's own card)
        const ownerId = interaction.message.interactionMetadata?.user?.id ?? interaction.user.id;
        const owner = await myRating(ownerId);
        await interaction.editReply({ embeds: [await rateCard(owner)], components: starButtons(owner) }).catch(() => {});
        return interaction.followUp({
          content: `☕ Thank you! You gave Airi **${n} ★**.\nWant to tell me more? A short note helps me make the café better.`,
          components: [new ActionRowBuilder().addComponents(noteButton())],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (action === 'note') {
        const me = (await query('SELECT rating, rating_note FROM users WHERE user_id = $1', [interaction.user.id])).rows[0];
        if (!me?.rating) return interaction.reply({ content: 'Rate Airi first with the stars! ⭐', flags: MessageFlags.Ephemeral });
        if (me.rating_note) return interaction.reply({ content: 'You already sent a note. Thank you! 💛', flags: MessageFlags.Ephemeral });
        return interaction.showModal(new ModalBuilder().setCustomId('rate:savenote').setTitle('A note for Airi').addComponents(
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('note').setLabel('What would make Airi better?')
            .setStyle(TextInputStyle.Paragraph).setMinLength(5).setMaxLength(1000).setPlaceholder('Ideas, bugs, things you loved...')),
        ));
      }

      if (action === 'savenote') {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const note = interaction.fields.getTextInputValue('note');
        const saved = await query(
          'UPDATE users SET rating_note = $2 WHERE user_id = $1 AND rating_note IS NULL RETURNING rating',
          [interaction.user.id, note],
        );
        if (!saved.rowCount) return interaction.editReply('You already sent a note. Thank you! 💛');
        const chId = process.env.FEEDBACK_CHANNEL_ID || feedbackChannelId;
        const ch = await interaction.client.channels.fetch(chId).catch((err) => {
          console.warn('[rate] feedback channel', chId, err.message);
          return null;
        });
        await ch?.send({
          embeds: [card(colors.dark).setTitle(`📝 New note · ${saved.rows[0].rating} ★`).setDescription(note)
            .setAuthor({ name: interaction.user.username, iconURL: interaction.user.displayAvatarURL() })
            .setFooter({ text: `User ${interaction.user.id} · ${interaction.guild?.name ?? 'DM'}` }).setTimestamp()],
        }).catch((err) => console.warn('[rate] could not post note:', err.message));
        return interaction.editReply('📝 Note sent! Thank you for helping the café grow.');
      }
    },
  },
};
