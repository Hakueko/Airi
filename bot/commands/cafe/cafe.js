const {
  SlashCommandBuilder, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits,
} = require('discord.js');
const { query } = require('../../db');
const { card } = require('../../lib/ui');
const { stamp } = require('../../lib/time');
const { colors, emoji } = require('../../config');
const { ITEM, getCafe, closedText } = require('../../lib/cafe');
const levels = require('../../lib/cafelevel');
const { cafeCard } = require('../../lib/cafecard');

const PARTY_COOLDOWN_H = 12;
const plain = (t) => t.replace(/\*\*/g, '').replace(/^\S+\s/, ''); // "🎨 **Custom drink #1**: …" -> "Custom drink #1: …"

async function view(guild, cafe) {
  const gid = guild.id;
  const p = levels.perks(cafe.level);
  const nx = levels.nextUnlock(cafe.level);
  const need = levels.need(cafe.level);
  const best = (await query(
    `SELECT item, count(*)::int AS n FROM orders WHERE guild_id = $1 AND status = 'served' GROUP BY item ORDER BY n DESC LIMIT 1`, [gid])).rows[0];
  const top = (await query(
    `SELECT barista_id, count(*)::int AS n FROM orders WHERE guild_id = $1 AND status = 'served' AND barista_id IS NOT NULL
       AND created_at > now() - interval '7 days' GROUP BY barista_id ORDER BY n DESC LIMIT 1`, [gid])).rows[0];
  const unlocked = Object.entries(levels.UNLOCKS).filter(([lv]) => Number(lv) <= cafe.level).map(([, u]) => u.text);
  const lines = [
    best ? `${emoji.arrow} **Best seller** · ${ITEM[best.item]?.emoji ?? '☕'} ${ITEM[best.item]?.name ?? best.item} (${best.n})` : '',
    top ? `${emoji.arrow} **Busiest barista this week** · <@${top.barista_id}> (${top.n} brews)` : '',
    nx ? `${emoji.arrow} **Level ${nx.level}** unlocks ${nx.text}` : `${emoji.arrow} Every unlock is yours. What a café! 🏆`,
    unlocked.length ? `\n**Unlocked**\n${unlocked.map((t) => `-# ${t}`).join('\n')}` : '',
    `\n-# 🎉 Staff can throw a **café party** for \`${p.partyCost}\` credits from the till: double wages for ${p.rushMinutes} minutes.`,
  ].filter(Boolean);
  const pic = await cafeCard({
    name: cafe.name, tagline: cafe.tagline, level: cafe.level, xp: cafe.xp, need, served: cafe.served, till: cafe.till,
    next: nx ? `level ${nx.level}: ${plain(nx.text)}` : null,
  });
  const e = card(colors.dark).setDescription(lines.join('\n'));
  if (pic) e.setImage('attachment://cafe.png');
  else {
    e.setTitle(`☕ ${cafe.name} · level ${cafe.level}`).setDescription([
      `${emoji.coins} **Till** · \`${cafe.till}\` credits`,
      `⭐ **XP** · \`${cafe.xp}/${need}\` · ${cafe.served} cups served`,
      '', ...lines,
    ].join('\n'));
  }
  return {
    embeds: [e],
    files: pic ? [pic] : [],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('cafe:party').setLabel(`Café party · ${p.partyCost}`).setEmoji('🎉').setStyle(ButtonStyle.Secondary)
        .setDisabled(cafe.till < p.partyCost),
    )],
    allowedMentions: { parse: [] },
  };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('cafe')
    .setDescription("See how your server's café is doing: level, till and unlocks ☕")
    .setDMPermission(false),

  async execute(interaction) {
    const cafe = await getCafe(interaction.guildId);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    await interaction.deferReply();
    await interaction.editReply(await view(interaction.guild, cafe));
  },

  components: {
    cafe: async (interaction, [action]) => {
      if (action !== 'party') return;
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
        return interaction.reply({ content: '🎉 Only staff with **Manage Server** can open the till for a party.', flags: MessageFlags.Ephemeral });
      }
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const gid = interaction.guildId;
      const cafe = await getCafe(gid);
      const cost = levels.perks(cafe.level).partyCost;
      if (cafe.last_party && Date.now() - new Date(cafe.last_party).getTime() < PARTY_COOLDOWN_H * 3600e3) {
        const at = new Date(new Date(cafe.last_party).getTime() + PARTY_COOLDOWN_H * 3600e3);
        return interaction.editReply(`🎉 The café is still tidying up from the last party. Next one ${stamp(at)}.`);
      }
      const paid = await query(
        'UPDATE cafes SET till = till - $2, last_party = now() WHERE guild_id = $1 AND till >= $2 RETURNING till', [gid, cost]);
      if (!paid.rowCount) return interaction.editReply(`${emoji.coins} The till needs \`${cost}\` credits for a party. Every order fills it up!`);
      const ch = await interaction.client.channels.fetch(cafe.channel_id).catch(() => null) ?? interaction.channel;
      const started = await require('./order').startRush(gid, ch, true);
      if (!started) {
        await query('UPDATE cafes SET till = till + $2, last_party = NULL WHERE guild_id = $1', [gid, cost]);
        return interaction.editReply('🔥 A rush hour is already on! Save the party for later.');
      }
      await interaction.editReply(`🎉 Party started in <#${ch.id}>! \`${cost}\` credits came out of the till.`);
      await interaction.message.edit({ ...(await view(interaction.guild, await getCafe(gid))), attachments: [] }).catch(() => {});
    },
  },
};
