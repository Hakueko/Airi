// /barista (v1.1): your barista rank, progress to the next one, and skills (one point per rank)
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { WORLD } = require('../../lib/world'); // v1.3: players, pets, badges… are global
const { query } = require('../../db');
const barista = require('../../lib/barista');
const skills = require('../../lib/skills');

async function view(gid, user, self, note = '') {
  const p = await skills.points(gid, user.id);
  const rank = barista.rankFor(p.brews); const next = barista.nextRank(p.brews);
  const best = (await query('SELECT solo_best FROM wallets WHERE guild_id = $1 AND user_id = $2', [WORLD, user.id])).rows[0]?.solo_best ?? 0;
  const dots = (n) => '●'.repeat(n) + '○'.repeat(skills.MAX - n);
  const lines = [
    note,
    `${rank.emoji} **${user.displayName ?? user.username}** · ${rank.name}`,
    `-# ${p.brews} brews${next ? ` · ${next.min - p.brews} more to ${next.emoji} ${next.name}` : ' · the highest rank'}${rank.bonus ? ` · earns +${Math.round(rank.bonus * 100)}% on every brew` : ''}${best ? ` · best solo shift: ${best} points` : ''}`,
    `**Skills**${self && p.free > 0 ? ` · ${p.free} point${p.free === 1 ? '' : 's'} to spend` : ''}`,
    ...Object.entries(skills.SKILLS).map(([k, s]) => `-# ${s.emoji} ${s.name} ${dots(p.skills[k])} · ${s.what}`),
    self && p.free <= 0 && p.earned < barista.RANKS.length - 1 ? '-# you get a skill point at every new rank' : '',
  ].filter(Boolean);
  const rows = self && p.free > 0 ? [new ActionRowBuilder().addComponents(Object.entries(skills.SKILLS).map(([k, s]) => new ButtonBuilder()
    .setCustomId(`barista:learn:${k}`).setLabel(s.name).setEmoji(s.emoji).setStyle(ButtonStyle.Primary).setDisabled(p.skills[k] >= skills.MAX)))] : [];
  return { content: lines.join('\n'), components: rows, allowedMentions: { parse: [] } };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('barista')
    .setDescription('Your barista rank and skills 🫖')
    .setDMPermission(false)
    .addUserOption((o) => o.setName('user').setDescription('Someone else (optional)')),

  async execute(interaction) {
    const user = interaction.options.getUser('user') ?? interaction.user;
    const member = interaction.options.getMember('user') ?? interaction.member;
    return interaction.reply({ ...await view(interaction.guildId, { id: user.id, username: user.username, displayName: member?.displayName }, user.id === interaction.user.id), flags: MessageFlags.Ephemeral });
  },

  components: {
    barista: async (interaction, [action, key]) => {
      if (action !== 'learn') return interaction.deferUpdate();
      const r = await skills.learn(interaction.guildId, interaction.user.id, key);
      return interaction.update(await view(interaction.guildId, { id: interaction.user.id, username: interaction.user.username, displayName: interaction.member?.displayName }, true, r.ok ? `✨ ${r.text}` : `-# ${r.text}`));
    },
  },
};
