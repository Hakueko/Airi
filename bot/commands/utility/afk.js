const { SlashCommandBuilder, Events } = require('discord.js');
const { query } = require('../../db');
const { card } = require('../../lib/ui');
const { duration } = require('../../lib/time');

async function onMessage(message) {
  if (message.author.bot || !message.inGuild()) return;
  const gid = message.guildId;

  // 1) The author was AFK: welcome them back
  const me = await query(
    `WITH old AS (
       SELECT afk_since FROM members
       WHERE guild_id = $1 AND user_id = $2 AND afk_since IS NOT NULL FOR UPDATE)
     UPDATE members m SET afk_reason = NULL, afk_since = NULL FROM old
     WHERE m.guild_id = $1 AND m.user_id = $2
     RETURNING old.afk_since AS since`,
    [gid, message.author.id],
  );
  if (me.rowCount) {
    const away = duration(Date.now() - new Date(me.rows[0].since).getTime());
    await message.reply({
      content: `☕ Welcome back, **${message.member?.displayName ?? message.author.username}**! You were away for **${away}**.`,
      allowedMentions: { repliedUser: false },
    }).catch(() => {});
    return;
  }

  // 2) Someone mentioned an AFK person
  const ids = [...message.mentions.users.keys()].filter((id) => id !== message.author.id).slice(0, 5);
  if (!ids.length) return;
  const r = await query(
    `SELECT user_id, afk_reason, afk_since FROM members
     WHERE guild_id = $1 AND user_id = ANY($2) AND afk_since IS NOT NULL`,
    [gid, ids],
  );
  if (!r.rowCount) return;
  const lines = r.rows.map((row) => {
    const name = message.mentions.users.get(row.user_id)?.username ?? 'They';
    return `💤 **${name}** has been AFK for **${duration(Date.now() - new Date(row.afk_since).getTime())}**: ${row.afk_reason}`;
  });
  await message.reply({ content: lines.join('\n'), allowedMentions: { parse: [], repliedUser: false } }).catch(() => {});
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('afk')
    .setDescription("Going on a coffee break? Let people know you're away ☕")
    .setDMPermission(false)
    .addStringOption((o) => o.setName('reason').setDescription('What are you up to?').setMaxLength(100)),
  async execute(interaction) {
    await interaction.deferReply();
    const reason = interaction.options.getString('reason') ?? 'Taking a little coffee break ☕';
    await query(
      `INSERT INTO members (guild_id, user_id, afk_reason, afk_since) VALUES ($1, $2, $3, now())
       ON CONFLICT (guild_id, user_id) DO UPDATE SET afk_reason = $3, afk_since = now()`,
      [interaction.guildId, interaction.user.id, reason],
    );
    const embed = card()
      .setDescription(`💤 **${interaction.member.displayName}** is now AFK\n> ${reason}\n-# I'll tell anyone who mentions you. Send any message to come back.`);
    await interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
  },
  setup(client) {
    client.on(Events.MessageCreate, (m) => onMessage(m).catch((e) => console.error('[afk]', e.message)));
  },
};
