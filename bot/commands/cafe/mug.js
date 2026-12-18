// /mug: regulars get their own mug. It sits on the counter in every picture of their orders.
const { SlashCommandBuilder, MessageFlags, ActionRowBuilder, StringSelectMenuBuilder } = require('discord.js');
const { WORLD } = require('../../lib/world'); // v1.3: players, pets, badges… are global
const { query } = require('../../db');
const { getCafe, closedText } = require('../../lib/cafe');
const { MUG, itemPicture } = require('../../lib/decor');

async function served(guildId, userId) {
  return (await query("SELECT count(*)::int AS n FROM orders WHERE guild_id = $1 AND user_id = $2 AND status = 'served'", [guildId, userId])).rows[0].n;
}

async function view(guildId, userId, note = '') {
  const w = (await query('SELECT mug FROM wallets WHERE guild_id = $1 AND user_id = $2', [WORLD, userId])).rows[0];
  const mug = w?.mug ?? { color: 'cream', pattern: 'plain' };
  const usual = (await query(
    `SELECT item FROM orders WHERE guild_id = $1 AND user_id = $2 AND status = 'served' GROUP BY item ORDER BY count(*) DESC LIMIT 1`,
    [guildId, userId])).rows[0]?.item ?? 'ChaiTeaLatte';
  if (!w?.mug) await query('UPDATE wallets SET mug = $3 WHERE guild_id = $1 AND user_id = $2', [WORLD, userId, mug]);
  const pic = await itemPicture(guildId, usual, userId);
  const sel = (id, label, opts, cur) => new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`mug:${id}`).setPlaceholder(label)
    .addOptions(Object.entries(opts).map(([v, l]) => ({ label: l, value: v, default: v === cur }))));
  return {
    content: [`☕ **Your mug:** ${MUG.colors[mug.color]}, ${MUG.patterns[mug.pattern].toLowerCase()}`, '-# It sits on the counter in every picture of your orders (look by the window!)', note ? `-# ${note}` : ''].filter(Boolean).join('\n'),
    files: [pic], attachments: [],
    components: [sel('color', 'Colour…', MUG.colors, mug.color), sel('pattern', 'Pattern…', MUG.patterns, mug.pattern)],
  };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('mug')
    .setDescription('Regulars get their own café mug. Pick its colour and pattern ☕')
    .setDMPermission(false),

  async execute(interaction) {
    const cafe = await getCafe(interaction.guildId);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const n = await served(interaction.guildId, interaction.user.id);
    if (n < MUG.unlock) {
      return interaction.editReply(`☕ Your own mug is waiting for you after **${MUG.unlock}** orders at ${cafe.name}. You're at **${n}**, keep coming back!`);
    }
    return interaction.editReply(await view(interaction.guildId, interaction.user.id));
  },

  components: {
    mug: async (interaction, [field]) => {
      if ((await served(interaction.guildId, interaction.user.id)) < MUG.unlock) return interaction.deferUpdate();
      const v = interaction.values[0];
      const ok = field === 'color' ? MUG.colors[v] : MUG.patterns[v];
      if (!ok) return interaction.deferUpdate();
      await interaction.deferUpdate();
      await query(
        `UPDATE wallets SET mug = jsonb_set(COALESCE(mug, '{"color":"cream","pattern":"plain"}'::jsonb), $3, to_jsonb($4::text)) WHERE guild_id = $1 AND user_id = $2`,
        [WORLD, interaction.user.id, `{${field}}`, v]);
      return interaction.editReply(await view(interaction.guildId, interaction.user.id, '✅ Saved'));
    },
  },
};
