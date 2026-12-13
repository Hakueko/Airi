const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { query } = require('../../db');
const { card } = require('../../lib/ui');
const { stamp } = require('../../lib/time');
const { colors, emoji } = require('../../config');
const { ITEMS, ITEM, getCafe, closedText, dailySpecial, priceFor, season, SEASON, itemBanner } = require('../../lib/cafe');
const { file } = require('../../lib/assets');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('menu')
    .setDescription("See the café menu, today's special and your usual 📜")
    .setDMPermission(false),

  async execute(interaction) {
    const cafe = await getCafe(interaction.guildId);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const gid = interaction.guildId;
    const special = dailySpecial(gid);
    const house = require('../../lib/housedrinks').listFor(gid);
    const fest = require('../../lib/festival').current();
    const se = SEASON[season()];
    const row = (it) => `${it.emoji} ${it.name} · \`${priceFor(it, gid)}\`${it.id === special ? ' ✨' : se.menu.includes(it.id) ? ` ${se.emoji}` : ''}`;
    const usual = (await query(
      `SELECT item, count(*)::int AS n FROM orders WHERE guild_id = $1 AND user_id = $2 AND status = 'served'
       GROUP BY item ORDER BY n DESC LIMIT 1`, [gid, interaction.user.id])).rows[0];
    const rush = cafe.rush_until && new Date(cafe.rush_until) > new Date();
    const sp = ITEM[special];
    const top = [
      `${se.emoji} **${se.name} menu** is on: look for the ${se.emoji} items`,
      `✨ **Today's special:** ${sp.emoji} **${sp.name}** for \`${priceFor(sp, gid)}\` instead of \`${sp.price}\``,
      usual?.n >= 2 ? `🪑 **Your usual:** ${ITEM[usual.item].emoji} ${ITEM[usual.item].name} · just use **/order** without picking` : '',
      rush ? `🔥 **Rush hour** is on! Baristas earn double until ${stamp(cafe.rush_until, 't')}` : '',
    ].filter(Boolean);
    await interaction.editReply({
      embeds: [card(colors.main).setTitle(`📜 ${cafe.name} · menu`)
        .setDescription(top.join('\n'))
        .addFields(
          { name: '☕ Drinks', value: ITEMS.filter((i) => i.type === 'drink').map(row).join('\n'), inline: true },
          { name: '🍰 Sweets', value: ITEMS.filter((i) => i.type === 'sweet').map(row).join('\n'), inline: true },
          ...(fest?.items.length ? [{ name: `${fest.emoji} ${fest.name} festival · until ${fest.end.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })}`, value: fest.items.map(row).join('\n') }] : []),
          ...(house.length ? [{ name: `🎨 House drinks · only at ${cafe.name}`, value: house.map(row).join('\n') }] : []),
        )
        .setImage(`attachment://${special}.png`)
        .setFooter({ text: 'Prices in credits · order with /order · drinks stay warm 2h, sweets 6h' })],
      files: [file(itemBanner(special))],
    });
  },
};
