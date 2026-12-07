const {
  SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, PermissionFlagsBits,
} = require('discord.js');
const { query } = require('../../db');
const { card } = require('../../lib/ui');
const { stamp } = require('../../lib/time');
const scheduler = require('../../lib/scheduler');
const { colors } = require('../../config');

async function members(id) {
  return (await query('SELECT user_id FROM study_members WHERE session_id = $1', [id])).rows.map((r) => r.user_id);
}

function view(s, people, ended = false) {
  const who = people.length ? people.map((id) => `<@${id}>`).join(' ') : '*Nobody yet*';
  const phase = ended
    ? '✅ **Session finished!** Great work, everyone. ☕'
    : s.phase === 'focus'
      ? `📚 **Focus time** · round **${s.round}/${s.rounds}**\nEnds ${stamp(s.phase_ends_at)}`
      : `☕ **Break** · next round **${s.round + 1}/${s.rounds}**\nEnds ${stamp(s.phase_ends_at)}`;
  const embed = card(ended ? colors.dark : s.phase === 'focus' ? colors.main : colors.truth)
    .setTitle('📖 Study café')
    .setDescription([
      phase,
      '',
      `**Plan:** ${s.focus_min} min focus · ${s.break_min} min break · ${s.rounds} rounds`,
      `**At the table (${people.length}):** ${who}`,
      '',
      ended ? '' : '-# Press **Join** and I\'ll send you a private message at every break and round.',
    ].join('\n'));
  const components = ended ? [] : [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`study:join:${s.id}`).setLabel('Join').setEmoji('🙋').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`study:leave:${s.id}`).setLabel('Leave').setEmoji('👋').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`study:stop:${s.id}`).setLabel('End session').setEmoji('🛑').setStyle(ButtonStyle.Danger),
  )];
  return { embeds: [embed], components, allowedMentions: { parse: [] } };
}

// Sends each person at the table a private message (DM). Closed DMs are skipped quietly.
async function tell(client, people, s, text) {
  const ch = await client.channels.fetch(s.channel_id).catch(() => null);
  const link = s.message_id && ch ? `https://discord.com/channels/${s.guild_id}/${s.channel_id}/${s.message_id}` : null;
  const embed = card(s.phase === 'break' ? colors.truth : colors.main).setTitle('📖 Study café')
    .setDescription(`${text}${link ? `\n\n-# ${link}` : ''}`)
    .setFooter({ text: ch?.guild?.name ? `${ch.guild.name} · #${ch.name}` : 'Study café' });
  for (const id of people) {
    const user = await client.users.fetch(id).catch(() => null);
    await user?.send({ embeds: [embed] }).catch(() => {});
  }
}

async function refresh(client, s, ended = false) {
  const ch = await client.channels.fetch(s.channel_id).catch(() => null);
  const msg = s.message_id ? await ch?.messages.fetch(s.message_id).catch(() => null) : null;
  await msg?.edit(view(s, await members(s.id), ended)).catch(() => {});
  return ch;
}

// Moves a session to its next phase (called by the timer)
async function next(client, { id, round, phase }) {
  const cur = (await query('SELECT * FROM study_sessions WHERE id = $1', [id])).rows[0];
  if (!cur || cur.ended || cur.round !== round || cur.phase !== phase) return; // stopped or already moved
  const people = await members(id);

  if (phase === 'focus' && round >= cur.rounds) {
    const r = await query('UPDATE study_sessions SET ended = true WHERE id = $1 RETURNING *', [id]);
    await refresh(client, r.rows[0], true);
    await tell(client, people, r.rows[0], `🎉 All **${cur.rounds}** rounds done! You did amazing. Time for a real coffee ☕`);
    return;
  }
  const toBreak = phase === 'focus';
  const mins = toBreak ? cur.break_min : cur.focus_min;
  const ends = new Date(Date.now() + mins * 60e3);
  const r = await query(
    `UPDATE study_sessions SET phase = $2, round = $3, phase_ends_at = $4 WHERE id = $1 RETURNING *`,
    [id, toBreak ? 'break' : 'focus', toBreak ? round : round + 1, ends],
  );
  const s = r.rows[0];
  await refresh(client, s);
  const text = toBreak
    ? `☕ **Break time!** Stretch, sip something warm. Back to focus ${stamp(ends)}.`
    : `📚 **Break's over!** Round **${s.round}/${s.rounds}** starts now. You've got this. Ends ${stamp(ends)}.`;
  await tell(client, people, s, text);
  await scheduler.schedule('study.next', ends, { id, round: s.round, phase: s.phase });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('study')
    .setDescription('Start a group study session with focus and break timers 📖')
    .setDMPermission(false)
    .addIntegerOption((o) => o.setName('focus').setDescription('Minutes of focus (default 25)').setMinValue(process.env.DEV_GUILD_ID ? 1 : 5).setMaxValue(120))
    .addIntegerOption((o) => o.setName('break').setDescription('Minutes of break (default 5)').setMinValue(1).setMaxValue(60))
    .addIntegerOption((o) => o.setName('rounds').setDescription('How many rounds (default 4)').setMinValue(1).setMaxValue(12)),

  async execute(interaction) {
    const running = await query(
      'SELECT id FROM study_sessions WHERE channel_id = $1 AND NOT ended LIMIT 1', [interaction.channelId],
    );
    if (running.rowCount) {
      return interaction.reply({ content: '📖 A study session is already running in this channel. Join that one!', flags: MessageFlags.Ephemeral });
    }
    await interaction.deferReply();
    const focus = interaction.options.getInteger('focus') ?? 25;
    const brk = interaction.options.getInteger('break') ?? 5;
    const rounds = interaction.options.getInteger('rounds') ?? 4;
    const ends = new Date(Date.now() + focus * 60e3);
    const r = await query(
      `INSERT INTO study_sessions (guild_id, channel_id, host_id, focus_min, break_min, rounds, phase_ends_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [interaction.guildId, interaction.channelId, interaction.user.id, focus, brk, rounds, ends],
    );
    const s = r.rows[0];
    await query('INSERT INTO study_members (session_id, user_id) VALUES ($1, $2)', [s.id, interaction.user.id]);
    const msg = await interaction.editReply(view(s, [interaction.user.id]));
    await query('UPDATE study_sessions SET message_id = $1 WHERE id = $2', [msg.id, s.id]);
    await scheduler.schedule('study.next', ends, { id: s.id, round: 1, phase: 'focus' });
  },

  components: {
    study: async (interaction, [action, id]) => {
      await interaction.deferUpdate();
      const s = (await query('SELECT * FROM study_sessions WHERE id = $1', [Number(id)])).rows[0];
      const say = (content) => interaction.followUp({ content, flags: MessageFlags.Ephemeral });
      if (!s || s.ended) return say('📖 This session has already finished.');

      if (action === 'join') {
        const r = await query('INSERT INTO study_members (session_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1', [s.id, interaction.user.id]);
        if (!r.rowCount) return say("🙋 You're already at the table!");
        // Check right away that Airi can DM them, so they don't miss their breaks
        const ok = await interaction.user.send({
          embeds: [card().setTitle('📖 Study café').setDescription(`🙋 You joined the study session in <#${s.channel_id}>! I'll message you here at every break and round.`)],
        }).then(() => true).catch(() => false);
        if (!ok) await say("📭 I can't send you private messages. Turn on **Direct Messages** for this server (Server menu → Privacy Settings) so I can tell you when breaks start.");
      } else if (action === 'leave') {
        await query('DELETE FROM study_members WHERE session_id = $1 AND user_id = $2', [s.id, interaction.user.id]);
      } else if (action === 'stop') {
        const staff = interaction.memberPermissions?.has(PermissionFlagsBits.ManageMessages);
        if (interaction.user.id !== s.host_id && !staff) return say('✋ Only the host or staff can end the session.');
        const r = await query('UPDATE study_sessions SET ended = true WHERE id = $1 RETURNING *', [s.id]);
        return interaction.editReply(view(r.rows[0], await members(s.id), true));
      }
      await interaction.editReply(view(s, await members(s.id)));
    },
  },

  setup() {
    scheduler.on('study.next', next);
  },
};
