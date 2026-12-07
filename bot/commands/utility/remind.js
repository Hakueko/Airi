const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { query } = require('../../db');
const { card } = require('../../lib/ui');
const { stamp } = require('../../lib/time');
const { parseDuration } = require('../../lib/duration');
const scheduler = require('../../lib/scheduler');
const { colors } = require('../../config');

const MAX_ACTIVE = 25;
const MAX_MS = 365 * 86400e3;

async function fire(client, { id }) {
  const r = await query('UPDATE reminders SET done = true WHERE id = $1 AND NOT done RETURNING *', [id]);
  const rem = r.rows[0];
  if (!rem) return; // cancelled
  const embed = card(colors.gold).setTitle('⏰ Reminder').setDescription(rem.text)
    .setFooter({ text: 'Set' }).setTimestamp(rem.created_at);
  if (rem.link) embed.addFields({ name: 'From', value: rem.link });
  const payload = { content: `⏰ <@${rem.user_id}>, here's your reminder!`, embeds: [embed], allowedMentions: { users: [rem.user_id] } };

  if (!rem.dm && rem.channel_id) {
    const ch = await client.channels.fetch(rem.channel_id).catch(() => null);
    const sent = await ch?.send(payload).catch(() => null);
    if (sent) return;
  }
  // DM (asked for it, or the channel didn't work)
  const user = await client.users.fetch(rem.user_id).catch(() => null);
  await user?.send({ embeds: [embed] }).catch(() => {});
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('remind')
    .setDescription("Airi will remind you, right on time ⏰")
    .addSubcommand((s) => s.setName('me').setDescription('Set a reminder')
      .addStringOption((o) => o.setName('in').setDescription('When? Like 10m, 2h 30m, 1 day').setRequired(true).setMaxLength(40))
      .addStringOption((o) => o.setName('what').setDescription('What should I remind you about?').setRequired(true).setMaxLength(500))
      .addBooleanOption((o) => o.setName('private').setDescription('Send it by DM instead of in this channel')))
    .addSubcommand((s) => s.setName('list').setDescription('See your reminders'))
    .addSubcommand((s) => s.setName('cancel').setDescription('Cancel a reminder')
      .addIntegerOption((o) => o.setName('number').setDescription('The number from /remind list').setRequired(true).setMinValue(1))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const uid = interaction.user.id;

    if (sub === 'me') {
      const ms = parseDuration(interaction.options.getString('in'));
      if (!ms || ms < 60e3 || ms > MAX_MS) {
        return interaction.reply({
          content: "🤔 I didn't get the time. Try something like **10m**, **2h 30m** or **3 days** (from 1 minute up to a year).",
          flags: MessageFlags.Ephemeral,
        });
      }
      const dm = interaction.options.getBoolean('private') ?? !interaction.inGuild();
      await interaction.deferReply({ flags: dm ? MessageFlags.Ephemeral : undefined });
      const active = await query('SELECT count(*)::int AS n FROM reminders WHERE user_id = $1 AND NOT done', [uid]);
      if (active.rows[0].n >= MAX_ACTIVE) {
        return interaction.editReply(`📝 You already have ${MAX_ACTIVE} reminders waiting. Cancel one with **/remind cancel** first.`);
      }
      const at = new Date(Date.now() + ms);
      const msg = await interaction.editReply({ content: '⏳' });
      const r = await query(
        `INSERT INTO reminders (user_id, guild_id, channel_id, text, link, dm, remind_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [uid, interaction.guildId, interaction.channelId, interaction.options.getString('what'), dm ? null : msg.url, dm, at],
      );
      await scheduler.schedule('remind.fire', at, { id: r.rows[0].id });
      return interaction.editReply({
        content: '',
        embeds: [card().setDescription(`⏰ Got it! I'll remind you ${stamp(at)} (${stamp(at, 'f')})${dm ? ' by DM' : ' right here'}.\n> ${interaction.options.getString('what')}`)],
        allowedMentions: { parse: [] },
      });
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const list = await query(
      'SELECT id, text, remind_at, dm FROM reminders WHERE user_id = $1 AND NOT done ORDER BY remind_at LIMIT 25', [uid],
    );

    if (sub === 'list') {
      if (!list.rowCount) return interaction.editReply('📝 You have no reminders waiting. Set one with **/remind me**!');
      const lines = list.rows.map((x, i) => `**${i + 1}.** ${stamp(x.remind_at)} ${x.dm ? '· 📩 ' : '· '}${x.text.slice(0, 80)}`);
      return interaction.editReply({
        embeds: [card().setTitle('⏰ Your reminders').setDescription(lines.join('\n')).setFooter({ text: 'Cancel one with /remind cancel number:<n>' })],
      });
    }

    if (sub === 'cancel') {
      const n = interaction.options.getInteger('number');
      const target = list.rows[n - 1];
      if (!target) return interaction.editReply('🤔 There\'s no reminder with that number. Check **/remind list**.');
      await query('UPDATE reminders SET done = true WHERE id = $1 AND user_id = $2', [target.id, uid]);
      return interaction.editReply(`🗑️ Cancelled: *${target.text.slice(0, 100)}*`);
    }
  },

  setup() {
    scheduler.on('remind.fire', fire);
  },
};
