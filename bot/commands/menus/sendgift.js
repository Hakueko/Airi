// Right-click a user → Apps → Send a gift (v1.3): pick something from your collection, or credits
const { ContextMenuCommandBuilder, ApplicationCommandType, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const C = require('../../lib/collect');
const { anywhere } = require('../../lib/install');
const { as } = require('./viewprofile');

module.exports = {
  data: anywhere(new ContextMenuCommandBuilder().setName('Send a gift').setType(ApplicationCommandType.User)),
  async execute(interaction) {
    const to = interaction.targetUser;
    if (to.bot || to.id === interaction.user.id) return interaction.reply({ content: '🎁 Pick someone else to spoil!', flags: MessageFlags.Ephemeral });
    const have = await C.owned(interaction.user.id);
    const mine = [...have.keys()].map((k) => C.ITEMS[k]).filter(Boolean).slice(0, 25);
    return interaction.reply({
      content: `🎁 **A gift for <@${to.id}>** · pick something, or send credits`,
      components: [
        ...(mine.length ? [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`giftmenu:item:${to.id}`).setPlaceholder('Something from your collection…')
          .addOptions(mine.map((i) => ({ label: i.name.slice(0, 100), value: i.id, emoji: C.RARITY[i.rarity].emoji }))))] : []),
        new ActionRowBuilder().addComponents(...[10, 25, 50, 100].map((n) => new ButtonBuilder().setCustomId(`giftmenu:cr:${to.id}:${n}`).setLabel(`${n} credits`).setEmoji('🪙').setStyle(ButtonStyle.Secondary))),
      ],
      flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] },
    });
  },
  components: {
    giftmenu: async (interaction, [kind, uid, n]) => {
      const to = await interaction.client.users.fetch(uid).catch(() => null);
      if (!to) return interaction.deferUpdate();
      const values = { user: to, item: kind === 'item' ? interaction.values[0] : null, credits: kind === 'cr' ? Number(n) : null };
      const fake = as(interaction, null, values);
      fake.reply = (p) => interaction.update({ ...(typeof p === 'string' ? { content: p } : p), components: [] }).then(async () => {
        if (!p.flags && interaction.channel) await interaction.channel.send({ content: p.content, files: p.files, allowedMentions: p.allowedMentions }).catch(() => {});
      });
      return require('../cafe/gift').execute(fake);
    },
  },
};
