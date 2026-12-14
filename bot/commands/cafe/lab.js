// /lab (v1.1): mix 2–4 pantry ingredients to discover one of 12 secret drinks for the whole café
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, MessageFlags } = require('discord.js');
const { getCafe, closedText } = require('../../lib/cafe');
const lab = require('../../lib/lab');
const pantry = require('../../lib/pantry');

const LAB_ING = ['beans', 'milk', 'coconut', 'cream', 'caramel', 'vanilla', 'hazelnut', 'floral', 'berries', 'fruit', 'whitechoc', 'cocoa', 'chai', 'matcha', 'tea', 'spice', 'mint', 'ice', 'sugar', 'apples', 'lemons', 'almonds', 'blueberries', 'chocchips', 'creamcheese'];
const picks = new Map(); // `${guild}:${user}` -> [ingredients]

async function view(gid, uid, note = '') {
  const done = lab.itemsFor(gid);
  const mine = picks.get(`${gid}:${uid}`) ?? [];
  const left = lab.SECRETS.filter((s) => !lab.discoverer(gid, s.key));
  const s = await pantry.stock(gid);
  const lines = [
    note,
    `🧪 **The recipe lab** · ${done.length}/${lab.SECRETS.length} secret drinks discovered`,
    `-# mix 2 to 4 ingredients from the pantry · the right mix discovers a drink for the whole café · ${lab.triesLeft(gid, uid)} tries left today`,
    done.length ? `-# on the menu: ${done.map((d) => `${d.emoji} ${d.name} (by <@${lab.discoverer(gid, d.lab)}>)`).join(' · ')}` : '',
    left.length ? `**Rumours**\n${left.slice(0, 3).map((x) => `-# 🗝️ *${x.hint}*`).join('\n')}` : '🎉 **Every secret drink is discovered!**',
    mine.length ? `**In the cup:** ${mine.map((k) => `${pantry.ING[k].emoji} ${pantry.ING[k].name}`).join(' + ')}` : '',
  ].filter(Boolean);
  const rows = [
    new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('lab:pick').setPlaceholder('Pick 2 to 4 ingredients…').setMinValues(2).setMaxValues(4)
      .addOptions(LAB_ING.map((k) => ({ label: `${pantry.ING[k].name}${(s[k] ?? 0) <= 0 ? ' (out)' : ''}`, value: k, emoji: pantry.ING[k].emoji, default: mine.includes(k) })))),
    new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('lab:mix').setLabel('Mix it').setEmoji('🧪').setStyle(ButtonStyle.Success).setDisabled(mine.length < 2)),
  ];
  return { content: lines.join('\n').slice(0, 1990), components: rows, allowedMentions: { parse: [] } };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('lab')
    .setDescription('The recipe lab: mix ingredients and discover secret drinks 🧪')
    .setDMPermission(false),

  async execute(interaction) {
    const cafe = await getCafe(interaction.guildId);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    await pantry.ensure(interaction.guildId);
    return interaction.reply({ ...await view(interaction.guildId, interaction.user.id), flags: MessageFlags.Ephemeral });
  },

  components: {
    lab: async (interaction, [action]) => {
      const gid = interaction.guildId; const uid = interaction.user.id;
      if (action === 'pick') { picks.set(`${gid}:${uid}`, interaction.values); return interaction.update(await view(gid, uid)); }
      if (action === 'mix') {
        const r = await lab.mix(gid, uid, picks.get(`${gid}:${uid}`) ?? []);
        picks.delete(`${gid}:${uid}`);
        if (r.fresh) {
          const ch = await require('../../lib/cafelog').logChannel(interaction.client, gid);
          const it = require('../../lib/cafe').ITEM[`l_${r.secret.key}`];
          const pic = require('../../lib/housedrinks').bannerFile(it.id);
          await ch?.send({ content: `🧪 **<@${uid}> discovered a secret drink: ${it.emoji} ${it.name}!**\n-# ${r.secret.ings.map((k) => pantry.ING[k].name.toLowerCase()).join(' + ')} · it's on the menu now for ${it.price} credits`, files: pic ? [pic] : [], allowedMentions: { parse: [] } }).catch(() => {});
          require('../../lib/badges').award(gid, uid, 'alchemist').catch(() => {});
        }
        return interaction.update(await view(gid, uid, r.text));
      }
      return interaction.deferUpdate();
    },
  },
};
