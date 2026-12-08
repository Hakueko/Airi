const {
  SlashCommandBuilder, MessageFlags, ActionRowBuilder, StringSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle,
} = require('discord.js');
const { query } = require('../../db');
const { card, bar, plural } = require('../../lib/ui');
const { stamp } = require('../../lib/time');
const { colors, emoji } = require('../../config');
const { ITEM, getCafe, closedText } = require('../../lib/cafe');
const { PETS, CARE, happinessNow, mood, getPet } = require('../../lib/pets');
const badges = require('../../lib/badges');
const { petCard: petCardImage } = require('../../lib/petcard');

const NAME_OK = /^[\p{L}\p{N} '._-]{1,20}$/u;

// The pet's card: a picture with the stats on the chalkboard, plus the live bits (next meal) as text
async function petView(p, owner) {
  const t = PETS[p.type];
  const h = happinessNow(p);
  const m = mood(h);
  const need = p.level * CARE.xpPerLevel;
  const next = p.fed_at ? new Date(p.fed_at).getTime() + CARE.feedCooldownMin * 60e3 : 0;
  const ownerName = owner.displayName ?? owner.username;
  const meal = next > Date.now() ? `Next meal ${stamp(next)}` : '**Hungry now!** Use **/pet feed**';
  const footer = `${plural(p.meals, 'meal')} · ${p.mischief} bits of mischief · adopted`;
  const pic = await petCardImage({
    type: p.type, name: p.name, owner: ownerName, species: t.name, level: p.level,
    happiness: h, mood: m.label, xp: p.xp, need, fav: ITEM[t.fav].name,
  });
  const e = card(colors.pet).setTimestamp(new Date(p.adopted_at));
  if (pic) {
    return {
      embeds: [e.setDescription(`${t.emoji} ${m.emoji} ${meal}`).setImage('attachment://pet.png').setFooter({ text: footer })],
      files: [pic],
    };
  }
  return {
    embeds: [e.setAuthor({ name: `${ownerName}'s pet`, iconURL: owner.displayAvatarURL?.() })
      .setTitle(`${p.name} · ${t.name}`)
      .setDescription([
        `${t.emoji} **Level ${p.level}** · ${m.emoji} ${m.label}`,
        '',
        `${emoji.arrow} **Happiness** ${bar(h, 100)} \`${h}%\``,
        `${emoji.arrow} **XP** ${bar(p.xp, need)} \`${p.xp}/${need}\``,
        `${emoji.arrow} **Favourite** · ${ITEM[t.fav].emoji} ${ITEM[t.fav].name}`,
        `${emoji.arrow} ${meal}`,
      ].join('\n'))
      .setFooter({ text: footer })],
    files: [],
  };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('pet')
    .setDescription('Adopt, feed and visit your café pet 🐾')
    .setDMPermission(false)
    .addSubcommand((s) => s.setName('view').setDescription("See your pet (or someone else's)")
      .addUserOption((o) => o.setName('user').setDescription('Whose pet? (yours if empty)')))
    .addSubcommand((s) => s.setName('adopt').setDescription('Adopt a pet for this server'))
    .addSubcommand((s) => s.setName('feed').setDescription('Feed your pet a sweet from your tray'))
    .addSubcommand((s) => s.setName('rename').setDescription('Give your pet a new name')),

  async execute(interaction) {
    const cafe = await getCafe(interaction.guildId);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    const sub = interaction.options.getSubcommand();
    const gid = interaction.guildId;
    const uid = interaction.user.id;

    if (sub === 'view') {
      const user = interaction.options.getUser('user') ?? interaction.user;
      const p = await getPet(gid, user.id);
      if (!p) {
        return interaction.reply({
          content: user.id === uid ? "🐾 You don't have a pet here yet. Adopt one with **/pet adopt**!" : `🐾 **${user.username}** doesn't have a pet here yet.`,
          flags: MessageFlags.Ephemeral,
        });
      }
      await interaction.deferReply();
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      return interaction.editReply(await petView(p, member ?? user));
    }

    if (sub === 'adopt') {
      if (await getPet(gid, uid)) return interaction.reply({ content: '🐾 You already have a pet here. One is plenty of fur to brush!', flags: MessageFlags.Ephemeral });
      return interaction.reply({
        content: '🐾 Who would you like to bring home?',
        components: [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('pet:choose').setPlaceholder('Pick a pet…')
          .addOptions(Object.entries(PETS).map(([id, t]) => ({
            label: t.name, value: id, description: `Loves ${ITEM[t.fav].name}`, emoji: t.emoji,
          }))))],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'rename') {
      const p = await getPet(gid, uid);
      if (!p) return interaction.reply({ content: '🐾 Adopt a pet first with **/pet adopt**!', flags: MessageFlags.Ephemeral });
      return interaction.showModal(new ModalBuilder().setCustomId('pet:rename').setTitle('A new name').addComponents(
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('name').setLabel('Name').setStyle(TextInputStyle.Short)
          .setMinLength(1).setMaxLength(20).setValue(p.name)),
      ));
    }

    if (sub === 'feed') {
      const p = await getPet(gid, uid);
      if (!p) return interaction.reply({ content: '🐾 Adopt a pet first with **/pet adopt**!', flags: MessageFlags.Ephemeral });
      const next = p.fed_at ? new Date(p.fed_at).getTime() + CARE.feedCooldownMin * 60e3 : 0;
      if (next > Date.now()) return interaction.reply({ content: `🐾 **${p.name}** is still full. Next meal ${stamp(next)}.`, flags: MessageFlags.Ephemeral });
      const sweets = (await query(
        'SELECT * FROM tray WHERE guild_id = $1 AND user_id = $2 AND expires_at > now() ORDER BY expires_at', [gid, uid],
      )).rows.filter((t) => ITEM[t.item].type === 'sweet');
      if (!sweets.length) {
        return interaction.reply({ content: `🍪 Pets only eat sweets, and there are none on your tray. Order one with **/order** (${p.name} loves a ${ITEM[PETS[p.type].fav].name}!).`, flags: MessageFlags.Ephemeral });
      }
      return interaction.reply({
        content: `🐾 What should **${p.name}** have?`,
        components: [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('pet:feedpick').setPlaceholder('Pick a sweet…')
          .addOptions(sweets.map((t) => ({
            label: ITEM[t.item].name + (t.item === PETS[p.type].fav ? ' (favourite!)' : ''), value: String(t.id), emoji: ITEM[t.item].emoji,
          }))))],
        flags: MessageFlags.Ephemeral,
      });
    }
  },

  components: {
    pet: async (interaction, [action, type]) => {
      const gid = interaction.guildId;
      const uid = interaction.user.id;

      if (action === 'choose') {
        const t = interaction.values[0];
        return interaction.showModal(new ModalBuilder().setCustomId(`pet:name:${t}`).setTitle(`Name your ${PETS[t].name}`).addComponents(
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('name').setLabel('Name')
            .setStyle(TextInputStyle.Short).setMinLength(1).setMaxLength(20).setPlaceholder('Biscuit')),
        ));
      }

      if (action === 'name' || action === 'rename') {
        const name = interaction.fields.getTextInputValue('name').trim();
        if (!NAME_OK.test(name)) {
          return interaction.reply({ content: '✏️ Names can be 1 to 20 letters, numbers, spaces and . \' _ -', flags: MessageFlags.Ephemeral });
        }
        if (action === 'rename') {
          await query('UPDATE pets SET name = $3 WHERE guild_id = $1 AND user_id = $2', [gid, uid, name]);
          return interaction.reply({ content: `✏️ Your pet is now called **${name}**!`, flags: MessageFlags.Ephemeral });
        }
        const r = await query(
          'INSERT INTO pets (guild_id, user_id, type, name) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING *',
          [gid, uid, type, name],
        );
        if (!r.rowCount) return interaction.reply({ content: '🐾 You already have a pet here.', flags: MessageFlags.Ephemeral });
        await interaction.update({ content: '🎉 Welcome home!', components: [] }).catch(() => {});
        await interaction.followUp({ ...(await petView(r.rows[0], interaction.member)), flags: MessageFlags.Ephemeral });
        await interaction.channel?.send({
          content: `-# 🐾 **${interaction.member.displayName}** adopted **${name}** the ${PETS[type].emoji} ${PETS[type].name}! Say hi!`,
          allowedMentions: { parse: [] },
        }).catch(() => {});
        await badges.announce(interaction.channel, uid, await badges.award(gid, uid, 'pet_parent'));
        return;
      }

      if (action === 'feedpick') {
        await interaction.deferUpdate();
        const p = await getPet(gid, uid);
        if (!p) return interaction.editReply({ content: '🐾 No pet here.', components: [] });
        const next = p.fed_at ? new Date(p.fed_at).getTime() + CARE.feedCooldownMin * 60e3 : 0;
        if (next > Date.now()) return interaction.editReply({ content: `🐾 **${p.name}** is still full. Next meal ${stamp(next)}.`, components: [] });
        const eaten = (await query('DELETE FROM tray WHERE id = $1 AND user_id = $2 AND expires_at > now() RETURNING *',
          [Number(interaction.values[0]), uid])).rows[0];
        if (!eaten) return interaction.editReply({ content: '⌛ That sweet is gone.', components: [] });
        const it = ITEM[eaten.item];
        const fav = eaten.item === PETS[p.type].fav;
        const happy = Math.min(100, happinessNow(p) + CARE.happyBase + it.price + (fav ? CARE.favBonus : 0));
        let xp = p.xp + (CARE.xpBase + it.price) * (fav ? 2 : 1);
        let level = p.level;
        while (xp >= level * CARE.xpPerLevel) { xp -= level * CARE.xpPerLevel; level += 1; }
        const r = await query(
          `UPDATE pets SET happiness = $3, happy_at = now(), xp = $4, level = $5, fed_at = now(), meals = meals + 1
           WHERE guild_id = $1 AND user_id = $2 RETURNING *`,
          [gid, uid, happy, xp, level],
        );
        const up = level > p.level;
        await interaction.channel?.send({
          content: `-# 🐾 **${p.name}** munched ${it.emoji} ${it.name}${fav ? ' (favourite! ✨)' : ''}${up ? ` and grew to **level ${level}**! 🎉` : ''}`,
          allowedMentions: { parse: [] },
        }).catch(() => {});
        return interaction.editReply({ content: '', ...(await petView(r.rows[0], interaction.member)), components: [] });
      }
    },
  },
};
