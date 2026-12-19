const {
  SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, PermissionFlagsBits,
} = require('discord.js');
const { query } = require('../../db');
const { card } = require('../../lib/ui');
const { stamp, duration } = require('../../lib/time');
const { parseDuration } = require('../../lib/duration');
const scheduler = require('../../lib/scheduler');
const { colors, emoji } = require('../../config');
const { file } = require('../../lib/assets');

async function members(id) {
  return (await query('SELECT user_id FROM study_members WHERE session_id = $1', [id])).rows.map((r) => r.user_id);
}

// ☕ ☕ 📖 ▫️  — one symbol per round
function tracker(s, ended) {
  return Array.from({ length: s.rounds }, (_, i) => {
    const r = i + 1;
    if (ended || r < s.round || (r === s.round && s.phase === 'break')) return '☕';
    if (r === s.round) return '📖';
    return '▫️';
  }).join(' ');
}

function view(s, people, ended = false) {
  const kind = ended ? 'done' : s.phase;
  const who = people.length ? people.map((id) => `<@${id}>`).join(' ') : '*The table is empty…*';
  const status = ended
    ? `### ✅ All done!\nGreat work, everyone. You studied **${duration(s.rounds * s.focus_min * 60e3)}** together. Time for a real coffee! ☕`
    : s.phase === 'focus'
      ? `### 📚 Focus time · round ${s.round} of ${s.rounds}\nPhones down, pages open. Break ${stamp(s.phase_ends_at)}.`
      : `### ☕ Break time\nStretch, sip something warm. Round ${s.round + 1} starts ${stamp(s.phase_ends_at)}.`;
  const embed = card(ended ? colors.gold : s.phase === 'focus' ? colors.dark : colors.truth)
    .setAuthor({ name: 'Study café' })
    .setDescription([
      status,
      '',
      `${emoji.arrow} **Rounds** · ${tracker(s, ended)}`,
      `${emoji.arrow} **Plan** · \`${duration(s.focus_min * 60e3)}\` focus · \`${duration(s.break_min * 60e3)}\` break`,
      `${emoji.coffee} **At the table (${people.length})** · ${who}`,
      ended ? '' : '\n-# Press **Join** and I\'ll message you privately at every break and round.',
    ].join('\n'))
    .setImage(`attachment://study_${kind}.png`)
    .setFooter({ text: ended ? 'See you at the next session ☕' : `Hosted by the café · ${s.rounds} rounds` });
  const components = ended ? [] : [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`study:join:${s.id}`).setLabel('Join').setEmoji('🙋').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`study:leave:${s.id}`).setLabel('Leave').setEmoji('👋').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`study:stop:${s.id}`).setLabel('End session').setEmoji('🛑').setStyle(ButtonStyle.Danger),
  )];
  return {
    embeds: [embed], components, files: [file(`study_${kind}.png`)], attachments: [], allowedMentions: { parse: [] },
  };
}

// Sends each person at the table a private message (DM). Closed DMs are skipped quietly.
async function tell(client, people, s, text) {
  const ch = await client.channels.fetch(s.channel_id).catch(() => null);
  const link = s.message_id && ch ? `https://discord.com/channels/${s.guild_id}/${s.channel_id}/${s.message_id}` : null;
  const embed = card(s.phase === 'break' ? colors.truth : colors.dark).setAuthor({ name: 'Study café' })
    .setDescription(`${text}\n\n${emoji.arrow} **Rounds** · ${tracker(s, s.ended)}${link ? `\n${emoji.arrow} ${link}` : ''}`)
    .setFooter({ text: ch?.guild?.name ? `${ch.guild.name} · #${ch.name}` : 'Study café' });
  const kind = s.ended ? 'done' : s.phase;
  embed.setImage(`attachment://study_${kind}.png`);
  for (const id of people) {
    const user = await client.users.fetch(id).catch(() => null);
    await user?.send({ embeds: [embed], files: [file(`study_${kind}.png`)] }).catch(() => {});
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
  // v1.3: a finished focus round counts for everyone in it: 5 credits per 25 minutes (up to 30 a day), season points, achievements
  if (phase === 'focus') {
    const blocks = Math.max(1, Math.floor(cur.focus_min / 25));
    for (const p of people) {
      const uid = p.user_id ?? p;
      require('../../lib/achieve').bump(uid, 'study_min', cur.focus_min).catch(() => {});
      require('../../lib/seasons').add(uid, 'study', blocks).catch(() => {});
      await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ('0', $1, $2)
        ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + LEAST($2::int, GREATEST(0, 30 - COALESCE((SELECT sum(n) FROM player_stats WHERE user_id = $1 AND stat = 'study_pay_' || CURRENT_DATE::text), 0)::int))`, [uid, 5 * blocks]).catch(() => {});
      await query(`INSERT INTO player_stats (user_id, stat, n) VALUES ($1, 'study_pay_' || CURRENT_DATE::text, $2) ON CONFLICT (user_id, stat) DO UPDATE SET n = player_stats.n + $2`, [uid, 5 * blocks]).catch(() => {});
    }
  }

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
    .setDescription('Study together: focus and break timers, with private alerts for everyone who joins 📖')
    .setDMPermission(false)
    .addStringOption((o) => o.setName('focus').setDescription('Focus time per round, like 25m or 1h 30m (default 25m, max 12h)').setMaxLength(20))
    .addStringOption((o) => o.setName('break').setDescription('Break between rounds, like 5m or 15m (default 5m, max 12h)').setMaxLength(20))
    .addIntegerOption((o) => o.setName('rounds').setDescription('How many focus rounds (default 4, max 12)').setMinValue(1).setMaxValue(12)),

  async execute(interaction) {
    const running = await query(
      'SELECT id FROM study_sessions WHERE channel_id = $1 AND NOT ended LIMIT 1', [interaction.channelId],
    );
    if (running.rowCount) {
      return interaction.reply({ content: '📖 A study session is already running in this channel. Join that one!', flags: MessageFlags.Ephemeral });
    }
    // Same time format as /remind: "25m", "1h 30m", "2 hours". Each part up to 12 hours.
    const MIN = process.env.DEV_GUILD_ID ? 1 : 5;
    const toMin = (key, fallback) => {
      const raw = interaction.options.getString(key);
      if (!raw) return fallback;
      const ms = parseDuration(raw);
      return ms ? Math.round(ms / 60e3) : NaN;
    };
    const focus = toMin('focus', 25);
    const brk = toMin('break', 5);
    const bad = (m, lo) => !Number.isFinite(m) || m < lo || m > 720;
    if (bad(focus, MIN) || bad(brk, 1)) {
      return interaction.reply({
        content: `🤔 I didn't get the time. Try something like **25m**, **1h 30m** or **2 hours**. Focus can be ${MIN} minutes to 12 hours, breaks 1 minute to 12 hours.`,
        flags: MessageFlags.Ephemeral,
      });
    }
    await interaction.deferReply();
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
          embeds: [card(colors.dark).setAuthor({ name: 'Study café' }).setDescription(`🙋 **You joined the study session** in <#${s.channel_id}>!\n${emoji.coffee} I'll message you here at every break and round. Good luck!`)
            .setImage(`attachment://study_${s.phase}.png`)],
          files: [file(`study_${s.phase}.png`)],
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
