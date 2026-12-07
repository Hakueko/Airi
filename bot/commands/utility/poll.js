const {
  SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, PermissionFlagsBits,
} = require('discord.js');
const { query } = require('../../db');
const { card, bar, plural } = require('../../lib/ui');
const { stamp } = require('../../lib/time');
const scheduler = require('../../lib/scheduler');
const { colors } = require('../../config');

const NUM = ['1️⃣', '2️⃣', '3️⃣', '4️⃣'];

async function counts(pollId, n) {
  const r = await query('SELECT choice, count(*)::int AS c FROM poll_votes WHERE poll_id = $1 GROUP BY choice', [pollId]);
  const c = Array(n).fill(0);
  for (const row of r.rows) c[row.choice] = row.c;
  return c;
}

function render(poll, c, closed = false) {
  const total = c.reduce((a, b) => a + b, 0);
  const lines = [];
  if (closed) lines.push('🔒 **Closed**', '');
  else if (poll.ends_at) lines.push(`⏰ Ends ${stamp(poll.ends_at)}`, '');
  poll.options.forEach((opt, i) => {
    const pct = total ? Math.round((c[i] / total) * 100) : 0;
    lines.push(`${NUM[i]} **${opt}**`, `${bar(c[i], total)} \`${pct}%\` · ${c[i]}`);
  });
  return { lines, total };
}

function result(poll, c) {
  const total = c.reduce((a, b) => a + b, 0);
  if (!total) return 'Nobody voted this time ☁️';
  const best = Math.max(...c);
  const winners = poll.options.filter((_, i) => c[i] === best);
  if (winners.length > 1) return `🤝 It's a tie between **${winners.join('** and **')}**!`;
  return `🏆 **${winners[0]}** wins with **${Math.round((best / total) * 100)}%** of the votes!`;
}

function buttons(poll) {
  const row = new ActionRowBuilder().addComponents(
    poll.options.map((opt, i) => new ButtonBuilder()
      .setCustomId(`poll:vote:${poll.id}:${i}`).setLabel(opt.slice(0, 80)).setEmoji(NUM[i]).setStyle(ButtonStyle.Secondary)),
  );
  const end = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`poll:end:${poll.id}`).setLabel('End poll').setEmoji('🛑').setStyle(ButtonStyle.Danger),
  );
  return [row, end];
}

function openEmbed(poll, c, author) {
  const { lines, total } = render(poll, c);
  return card()
    .setAuthor(author ?? null)
    .setTitle(`📊 ${poll.question}`)
    .setDescription(lines.join('\n'))
    .setFooter({ text: `${plural(total, 'vote')} · you can change your vote` });
}

// Closes a poll once (button, timer, or both at the same time).
async function closePoll(client, pollId) {
  const r = await query('UPDATE polls SET closed = true WHERE id = $1 AND NOT closed RETURNING *', [pollId]);
  if (!r.rowCount) return false;
  const poll = r.rows[0];
  const c = await counts(poll.id, poll.options.length);
  const { lines, total } = render(poll, c, true);
  const res = result(poll, c);
  const channel = await client.channels.fetch(poll.channel_id).catch(() => null);
  if (!channel) return true;
  const msg = poll.message_id ? await channel.messages.fetch(poll.message_id).catch(() => null) : null;
  if (msg) {
    await msg.edit({
      embeds: [card(colors.dark).setTitle(`📊 ${poll.question}`)
        .setDescription(`${lines.join('\n')}\n\n${res}`)
        .setFooter({ text: `${plural(total, 'vote')} · poll closed` })],
      components: [],
    }).catch(() => {});
  }
  await channel.send({
    embeds: [card().setTitle('📊 Poll results')
      .setDescription(`**${poll.question}**\n${res}\n\n-# ${plural(total, 'vote')}${msg ? ` · ${msg.url}` : ''}`)],
  }).catch(() => {});
  return true;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('poll')
    .setDescription('Start a poll with up to 4 answers and live results ☕')
    .setDMPermission(false)
    .addStringOption((o) => o.setName('question').setDescription('What do you want to ask?').setRequired(true).setMaxLength(200))
    .addStringOption((o) => o.setName('option1').setDescription('Answer 1').setRequired(true).setMaxLength(80))
    .addStringOption((o) => o.setName('option2').setDescription('Answer 2').setRequired(true).setMaxLength(80))
    .addStringOption((o) => o.setName('option3').setDescription('Answer 3 (optional)').setMaxLength(80))
    .addStringOption((o) => o.setName('option4').setDescription('Answer 4 (optional)').setMaxLength(80))
    .addIntegerOption((o) => o.setName('duration').setDescription('When should it end by itself?').addChoices(
      // Test-only choice: shown only while DEV_GUILD_ID is set (Airi Dev), never on the real Airi
      ...(process.env.DEV_GUILD_ID ? [{ name: '20 seconds (test)', value: 20 }] : []),
      { name: '5 minutes', value: 300 },
      { name: '15 minutes', value: 900 },
      { name: '30 minutes', value: 1800 },
      { name: '1 hour', value: 3600 },
      { name: '3 hours', value: 10800 },
      { name: '1 day', value: 86400 },
      { name: 'Until I end it', value: 0 },
    )),

  async execute(interaction) {
    await interaction.deferReply(); // the database can take a moment; Discord only waits 3 seconds
    const o = interaction.options;
    const options = ['option1', 'option2', 'option3', 'option4'].map((k) => o.getString(k)).filter(Boolean);
    const secs = o.getInteger('duration') ?? 1800;
    const endsAt = secs ? new Date(Date.now() + secs * 1000) : null;

    const r = await query(
      `INSERT INTO polls (guild_id, channel_id, owner_id, question, options, ends_at)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6) RETURNING *`,
      [interaction.guildId, interaction.channelId, interaction.user.id, o.getString('question'), JSON.stringify(options), endsAt],
    );
    const poll = r.rows[0];
    const author = { name: interaction.member.displayName, iconURL: interaction.user.displayAvatarURL() };
    const msg = await interaction.editReply({
      embeds: [openEmbed(poll, Array(options.length).fill(0), author)],
      components: buttons(poll),
    });
    await query('UPDATE polls SET message_id = $1 WHERE id = $2', [msg.id, poll.id]);
    if (endsAt) await scheduler.schedule('poll.close', endsAt, { pollId: poll.id });
  },

  components: {
    poll: async (interaction, [action, id, choice]) => {
      // Answer Discord right away (3-second limit), then do the database work.
      await interaction.deferUpdate();
      const say = (content) => interaction.followUp({ content, flags: MessageFlags.Ephemeral });

      const pollId = Number(id);
      const r = await query('SELECT * FROM polls WHERE id = $1', [pollId]);
      const poll = r.rows[0];
      if (!poll || poll.closed) return say('📊 This poll has already ended.');

      if (action === 'end') {
        const staff = interaction.memberPermissions?.has(PermissionFlagsBits.ManageMessages);
        if (interaction.user.id !== poll.owner_id && !staff) {
          return say('✋ Only the person who started this poll, or staff with **Manage Messages**, can end it.');
        }
        await closePoll(interaction.client, pollId);
        return;
      }

      // Vote, or move an earlier vote to this answer
      const n = Number(choice);
      const saved = await query(
        `INSERT INTO poll_votes (poll_id, user_id, choice) VALUES ($1, $2, $3)
         ON CONFLICT (poll_id, user_id) DO UPDATE SET choice = EXCLUDED.choice
         WHERE poll_votes.choice <> EXCLUDED.choice
         RETURNING choice`,
        [pollId, interaction.user.id, n],
      );
      if (!saved.rowCount) return say('🗳️ You already voted for this one!');

      const c = await counts(pollId, poll.options.length);
      const old = interaction.message.embeds[0];
      await interaction.editReply({
        embeds: [openEmbed(poll, c, old?.author ? { name: old.author.name, iconURL: old.author.iconURL } : null)],
      });
    },
  },

  setup() {
    scheduler.on('poll.close', (client, { pollId }) => closePoll(client, pollId));
  },
};
