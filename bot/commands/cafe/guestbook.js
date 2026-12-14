const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { query } = require('../../db');
const { card } = require('../../lib/ui');
const { stamp } = require('../../lib/time');
const { colors } = require('../../config');
const { getCafe, closedText } = require('../../lib/cafe');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('guestbook')
    .setDescription("The café's guest book: leave a warm note or read the memories 📖")
    .setDMPermission(false)
    .addSubcommand((s) => s.setName('sign').setDescription('Write a line in the guest book')
      .addStringOption((o) => o.setName('note').setDescription('A warm note, a memory, a thank-you…').setRequired(true).setMaxLength(200)))
    .addSubcommand((s) => s.setName('read').setDescription('Read the latest pages')),

  async execute(interaction) {
    const cafe = await getCafe(interaction.guildId);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    const gid = interaction.guildId;

    if (interaction.options.getSubcommand() === 'sign') {
      const today = await query(
        "SELECT 1 FROM guestbook WHERE guild_id = $1 AND user_id = $2 AND signed_at > now() - interval '1 day'", [gid, interaction.user.id]);
      if (today.rowCount) return interaction.reply({ content: '📖 You already signed today. Come back tomorrow!', flags: MessageFlags.Ephemeral });
      const note = interaction.options.getString('note').replace(/\n/g, ' ');
      await query('INSERT INTO guestbook (guild_id, user_id, text) VALUES ($1, $2, $3)', [gid, interaction.user.id, note]);
      require('../../lib/goals').bump(gid, interaction.user.id, 'guestbook').catch(() => {});
      return interaction.reply({ content: `-# 📖 **${interaction.member.displayName}** signed the guest book: *"${note}"*`, allowedMentions: { parse: [] } });
    }

    await interaction.deferReply();
    const { NPC } = require('../../lib/npcs');
    const r = await query('SELECT *, count(*) OVER ()::int AS total FROM guestbook WHERE guild_id = $1 ORDER BY signed_at DESC LIMIT 10', [gid]);
    const who = (id) => (id.startsWith('npc:') ? `${NPC[id.slice(4)]?.emoji ?? ''} ${NPC[id.slice(4)]?.name ?? 'a regular'}` : `<@${id}>`);
    const lines = r.rows.map((x) => `> *"${x.text}"*\n-# ${who(x.user_id)} · ${stamp(x.signed_at, 'D')}`);
    await interaction.editReply({
      content: [`📖 **${cafe.name} · guest book**`, `-# ${r.rows[0]?.total ?? 0} notes · one per person per day · regulars sign it too`,
        ...(lines.length ? lines : ['-# the pages are still empty · be the first with /guestbook sign'])].join('\n').slice(0, 1990),
      allowedMentions: { parse: [] },
    });
  },
};
