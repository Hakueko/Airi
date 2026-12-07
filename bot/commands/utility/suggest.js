const { SlashCommandBuilder, MessageFlags, PermissionFlagsBits } = require('discord.js');
const { query, getSettings } = require('../../db');
const { card } = require('../../lib/ui');

const COOLDOWN = 5 * 60_000;
const last = new Map(); // `${guild}:${user}` -> time of last suggestion

module.exports = {
  data: new SlashCommandBuilder()
    .setName('suggest')
    .setDescription('Share an idea to make the server even cozier 💡')
    .setDMPermission(false)
    .addStringOption((o) => o.setName('idea').setDescription('Your idea').setRequired(true).setMaxLength(1000)),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const s = await getSettings(interaction.guildId);
    if (!s.suggestCh) {
      return interaction.editReply('💡 Suggestions aren\'t set up here yet. An admin can turn them on in **/settings**.');
    }
    const k = `${interaction.guildId}:${interaction.user.id}`;
    const wait = (last.get(k) ?? 0) + COOLDOWN - Date.now();
    if (wait > 0) {
      return interaction.editReply(`☕ Take a sip first! You can suggest again <t:${Math.ceil((Date.now() + wait) / 1000)}:R>.`);
    }
    const ch = await interaction.guild.channels.fetch(s.suggestCh).catch(() => null);
    if (!ch?.permissionsFor(interaction.guild.members.me)?.has([PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.AddReactions])) {
      return interaction.editReply("☕ I can't post in the suggestions channel right now. Please tell an admin to check **/settings**.");
    }
    // Number suggestions per server: #1, #2, ...
    const r = await query(
      `INSERT INTO guilds (guild_id, settings) VALUES ($1, '{"suggestNum": 1}'::jsonb)
       ON CONFLICT (guild_id) DO UPDATE SET settings = jsonb_set(guilds.settings, '{suggestNum}',
         to_jsonb(COALESCE((guilds.settings->>'suggestNum')::int, 0) + 1))
       RETURNING settings->>'suggestNum' AS n`,
      [interaction.guildId],
    );
    const msg = await ch.send({
      embeds: [card().setTitle(`💡 Suggestion #${r.rows[0].n}`).setDescription(interaction.options.getString('idea'))
        .setAuthor({ name: interaction.member.displayName, iconURL: interaction.user.displayAvatarURL() })
        .setFooter({ text: 'Vote with 👍 or 👎' }).setTimestamp()],
    });
    await msg.react('👍').catch(() => {});
    await msg.react('👎').catch(() => {});
    last.set(k, Date.now());
    await interaction.editReply(`✨ Your idea was posted in ${ch}. Thank you!`);
  },
};
