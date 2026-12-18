// /profile: your card (avatar, level, credits, pet, coffee buddy, badges, bio), and /profile bio to write your line
const { SlashCommandBuilder, MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');
const { WORLD } = require('../../lib/world'); // v1.3: players, pets, badges… are global
const { query } = require('../../db');
const levels = require('../../lib/levels');
const { PETS } = require('../../lib/pets');
const { profileCard } = require('../../lib/profilecard');
const wordfilter = require('../../lib/wordfilter');

async function gather(guild, user) {
  const gid = guild.id; const uid = user.id;
  const [w, orders, badges, pet, buddy, bio] = await Promise.all([
    query('SELECT xp, credits FROM wallets WHERE guild_id = $1 AND user_id = $2', [WORLD, uid]),
    query("SELECT count(*)::int AS n FROM orders WHERE guild_id = $1 AND user_id = $2 AND status = 'served'", [gid, uid]),
    query('SELECT count(*)::int AS n FROM badges WHERE guild_id = $1 AND user_id = $2', [WORLD, uid]),
    query('SELECT type, name, wearing FROM pets WHERE guild_id = $1 AND user_id = $2', [WORLD, uid]),
    query(`SELECT CASE WHEN a = $2 THEN b ELSE a END AS friend, total FROM coffee_dates
           WHERE guild_id = $1 AND (a = $2 OR b = $2) AND total > 0 ORDER BY total DESC LIMIT 1`, [gid, uid]),
    query('SELECT bio FROM users WHERE user_id = $1', [uid]),
  ]);
  const xp = w.rows[0]?.xp ?? 0;
  const lv = levels.fromXp(xp);
  const p = pet.rows[0];
  // married? then the partner shows instead of the coffee buddy
  const partner = await require('../../lib/bonds').partnerOf(gid, uid);
  const friendId = partner?.id ?? buddy.rows[0]?.friend;
  const friend = friendId ? await guild.members.fetch(friendId).catch(() => null) : null;
  const member = await guild.members.fetch(uid).catch(() => null);
  return {
    name: member?.displayName ?? user.username,
    avatar: (member ?? user).displayAvatarURL({ extension: 'png', size: 128 }),
    level: lv.level, rank: levels.rankOf(lv.level).name, into: lv.into, need: lv.need,
    credits: w.rows[0]?.credits ?? 0, orders: orders.rows[0].n, badges: badges.rows[0].n,
    position: await levels.position(gid, uid), bio: bio.rows[0]?.bio ?? '',
    pet: p && PETS[p.type] ? { file: `${p.type}${p.wearing ? `-${p.wearing}` : ''}`, name: p.name, species: PETS[p.type].name } : null,
    buddy: friend?.displayName ?? null, married: Boolean(partner), rankEmoji: levels.rankOf(lv.level).emoji,
  };
}

module.exports = {
  gather,
  data: new SlashCommandBuilder()
    .setName('profile')
    .setDescription('Your café profile card 🪪')
    .setDMPermission(false)
    .addSubcommand((s) => s.setName('view').setDescription("See your profile (or someone else's)")
      .addUserOption((o) => o.setName('user').setDescription('Whose profile? (yours if empty)')))
    .addSubcommand((s) => s.setName('bio').setDescription('Write a short line about yourself for your profile')),

  async execute(interaction) {
    if (interaction.options.getSubcommand() === 'bio') {
      const now = (await query('SELECT bio FROM users WHERE user_id = $1', [interaction.user.id])).rows[0]?.bio ?? '';
      return interaction.showModal(new ModalBuilder().setCustomId('profile:bio').setTitle('About you').addComponents(
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('bio').setLabel('Your bio (shown on /profile)')
          .setStyle(TextInputStyle.Paragraph).setMaxLength(90).setRequired(false).setValue(now).setPlaceholder('Matcha lover, night owl, cat person')),
      ));
    }
    const user = interaction.options.getUser('user') ?? interaction.user;
    if (user.bot) return interaction.reply({ content: '🤖 Bots don\'t have a café profile.', flags: MessageFlags.Ephemeral });
    await interaction.deferReply();
    const o = await gather(interaction.guild, user);
    const pic = await profileCard(o);
    const line = `-# ${o.rankEmoji} ${o.rank} · level ${o.level} · next level in ${o.need - o.into} XP`;
    return interaction.editReply(pic ? { content: line, files: [pic], components: [require('../../lib/invite').inviteRow(interaction.client)] } : {
      content: [`🪪 **${o.name}** · ${o.rankEmoji} ${o.rank} · level ${o.level} (${o.into}/${o.need} XP)`,
        `🪙 ${o.credits} credits · ☕ ${o.orders} orders · ⭐ ${o.badges} badges · #${o.position} here`,
        o.bio && `> ${o.bio}`].filter(Boolean).join('\n'),
    });
  },

  components: {
    profile: async (interaction, [action]) => {
      if (action !== 'bio') return;
      const bio = interaction.fields.getTextInputValue('bio').replace(/\s+/g, ' ').trim();
      if (bio && wordfilter.isBad(bio)) return interaction.reply({ content: '✏️ Let\'s keep the bio friendly. Try other words!', flags: MessageFlags.Ephemeral });
      await query(`INSERT INTO users (user_id, bio) VALUES ($1, $2) ON CONFLICT (user_id) DO UPDATE SET bio = $2`, [interaction.user.id, bio || null]);
      return interaction.reply({ content: bio ? '✏️ Bio saved! See it with **/profile view**.' : '✏️ Bio cleared.', flags: MessageFlags.Ephemeral });
    },
  },
};
