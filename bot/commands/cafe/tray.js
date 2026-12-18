const {
  SlashCommandBuilder, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle, UserSelectMenuBuilder,
} = require('discord.js');
const { WORLD } = require('../../lib/world'); // v1.3: players, pets, badges… are global
const { query } = require('../../db');
const { card } = require('../../lib/ui');
const { stamp } = require('../../lib/time');
const { colors, emoji } = require('../../config');
const { ITEM, getCafe, closedText } = require('../../lib/cafe');
const { perks } = require('../../lib/cafelevel');
const { RULES, touchWallet } = require('../../lib/economy');
const badges = require('../../lib/badges');

const P = RULES.perk;
const verb = (it) => (it.type === 'drink' ? 'sipping' : 'nibbling on');
// "a Matcha Latte", "an Apple Turnover", "some Scones"
const a = (it) => (it.name.endsWith('s') ? 'some' : /^[AEIOU]/i.test(it.name) ? 'an' : 'a');

async function trayItems(guildId, userId) {
  await query('DELETE FROM tray WHERE guild_id = $1 AND user_id = $2 AND expires_at <= now()', [guildId, userId]);
  return (await query('SELECT * FROM tray WHERE guild_id = $1 AND user_id = $2 ORDER BY expires_at', [guildId, userId])).rows;
}

async function trayView(guildId, userId, note = '') {
  const rows = await trayItems(guildId, userId);
  const trayMax = perks((await getCafe(guildId)).level).trayMax;
  const w = (await query('SELECT perk_item, perk_xp, perk_until FROM wallets WHERE guild_id = $1 AND user_id = $2', [WORLD, userId])).rows[0];
  const lines = rows.map((t, i) => {
    const it = ITEM[t.item];
    const by = t.made_by === 'airi' ? 'Airi' : `<@${t.made_by}>`;
    return `${i + 1}. ${it.emoji} **${it.name}**${t.perfect ? ' ⭐' : ''}\n-# by ${by} · fresh ${stamp(t.expires_at)}`;
  });
  const enjoying = w?.perk_until && new Date(w.perk_until) > new Date()
    ? `-# ${emoji.coffee} enjoying a ${ITEM[w.perk_item]?.name ?? 'treat'} · +${w.perk_xp}% XP until ${stamp(w.perk_until, 't')}` : '';
  const content = [
    note,
    `🍽️ **Your tray** · ${rows.length}/${trayMax}`,
    lines.length ? '-# enjoy it for an XP boost, gift it to a friend, or share it with the table' : '-# empty · order something with /order ☕',
    ...lines, enjoying,
  ].filter(Boolean).join('\n');
  const components = rows.map((t, i) => new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`tray:enjoy:${t.id}`).setLabel(`${i + 1}. Enjoy`).setEmoji(ITEM[t.item].type === 'drink' ? '☕' : '😋').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`tray:gift:${t.id}`).setLabel('Gift').setEmoji('🎁').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(`tray:share:${t.id}`).setLabel('Share with the table').setEmoji('🤝').setStyle(ButtonStyle.Secondary),
  ));
  return { content, embeds: [], components, allowedMentions: { parse: [] } };
}

// Takes one item off someone's tray (only if it's still theirs and still fresh)
async function takeItem(trayId, userId) {
  const r = await query('DELETE FROM tray WHERE id = $1 AND user_id = $2 AND expires_at > now() RETURNING *', [trayId, userId]);
  return r.rows[0];
}

const shareRow = (id, left) => new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId(`tray:bite:${id}`).setLabel(left > 0 ? `Grab a bite · ${left} left` : 'All gone!')
    .setEmoji('🍴').setStyle(ButtonStyle.Success).setDisabled(left <= 0),
);

module.exports = {
  data: new SlashCommandBuilder()
    .setName('tray')
    .setDescription('Your tray: enjoy, gift or share what you ordered 🍽️')
    .setDMPermission(false),

  async execute(interaction) {
    const cafe = await getCafe(interaction.guildId);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await interaction.editReply(await trayView(interaction.guildId, interaction.user.id));
  },

  components: {
    tray: async (interaction, [action, id]) => {
      const gid = interaction.guildId;
      const uid = interaction.user.id;

      // ---- Enjoy: eat or drink it, get an XP boost for an hour
      if (action === 'enjoy') {
        await interaction.deferUpdate();
        const t = await takeItem(Number(id), uid);
        if (!t) return interaction.editReply(await trayView(gid, uid, '⌛ That one is gone (it went cold, or you already used it).'));
        const it = ITEM[t.item];
        const bonus = t.perfect ? P.perfectXp : P.xp;
        await touchWallet(gid, uid);
        await query(
          `UPDATE wallets SET perk_item = $3, perk_xp = $4, perk_until = now() + make_interval(mins => $5)
           WHERE guild_id = $1 AND user_id = $2`,
          [WORLD, uid, t.item, bonus, P.minutes],
        );
        // A small grey line in the chat, not a big card
        await interaction.channel?.send({
          content: `-# ${it.emoji} **${interaction.member.displayName}** is ${verb(it)} ${a(it)} ${it.name}${t.perfect ? ' ⭐' : ''}`,
          allowedMentions: { parse: [] },
        }).catch(() => {});
        return interaction.editReply(await trayView(gid, uid, `${it.emoji} Mmm, delicious! You get **+${bonus}% XP** for ${P.minutes} minutes${t.perfect ? ' (perfect brew bonus!)' : ''}.`));
      }

      // ---- Gift: pick a friend
      if (action === 'gift') {
        const t = (await query('SELECT * FROM tray WHERE id = $1 AND user_id = $2 AND expires_at > now()', [Number(id), uid])).rows[0];
        if (!t) return interaction.reply({ content: '⌛ That one is gone.', flags: MessageFlags.Ephemeral });
        return interaction.reply({
          content: `🎁 Who should get your **${ITEM[t.item].name}**?`,
          components: [new ActionRowBuilder().addComponents(
            new UserSelectMenuBuilder().setCustomId(`tray:giftto:${t.id}`).setPlaceholder('Pick a friend…'),
          )],
          flags: MessageFlags.Ephemeral,
        });
      }
      if (action === 'giftto') {
        await interaction.deferUpdate();
        const friend = interaction.users.first();
        if (!friend || friend.bot || friend.id === uid) {
          return interaction.editReply({ content: '🎁 Pick a friend (not yourself, and not a bot).', components: interaction.message.components });
        }
        const room = await query('SELECT count(*)::int AS n FROM tray WHERE guild_id = $1 AND user_id = $2 AND expires_at > now()', [gid, friend.id]);
        if (room.rows[0].n >= perks((await getCafe(gid)).level).trayMax) return interaction.editReply({ content: `🍽️ **${friend.username}**'s tray is full. Try someone else!`, components: interaction.message.components });
        const moved = await query(
          'UPDATE tray SET user_id = $3 WHERE id = $1 AND user_id = $2 AND expires_at > now() RETURNING *',
          [Number(id), uid, friend.id],
        );
        if (!moved.rowCount) return interaction.editReply({ content: '⌛ That one is gone.', components: [] });
        const t = moved.rows[0];
        const it = ITEM[t.item];
        await interaction.channel?.send({
          content: `-# 🎁 **${interaction.member.displayName}** treated <@${friend.id}> to ${a(it)} ${it.emoji} ${it.name}${t.perfect ? ' ⭐' : ''} 💛 · it's in your **/tray**`,
          allowedMentions: { users: [friend.id] },
        }).catch(() => {});
        const g = (await query('UPDATE wallets SET gifts = gifts + 1 WHERE guild_id = $1 AND user_id = $2 RETURNING gifts', [WORLD, uid])).rows[0];
        if (g?.gifts >= 5) await badges.announce(interaction.channel, uid, await badges.award(gid, uid, 'generous'));
        return interaction.editReply({ content: `🎁 Sent! **${friend.username}** got your ${it.name}.`, components: [] });
      }

      // ---- Share with the table: a few people can grab a bite
      if (action === 'share') {
        await interaction.deferUpdate();
        const t = await takeItem(Number(id), uid);
        if (!t) return interaction.editReply(await trayView(gid, uid, '⌛ That one is gone.'));
        const it = ITEM[t.item];
        const sh = (await query('INSERT INTO shares (guild_id, user_id, item, max_takers) VALUES ($1, $2, $3, $4) RETURNING id',
          [gid, uid, t.item, P.shareBites])).rows[0];
        await interaction.channel?.send({
          content: `🤝 **${interaction.member.displayName}** put ${a(it)} ${it.emoji} **${it.name}** on the table to share!\n-# ${P.shareBites} people can grab a bite (+${P.biteXp} XP each)`,
          components: [shareRow(sh.id, P.shareBites)],
          allowedMentions: { parse: [] },
        }).catch(() => {});
        await touchWallet(gid, uid);
        const c = (await query('UPDATE wallets SET shares = shares + 1 WHERE guild_id = $1 AND user_id = $2 RETURNING shares', [WORLD, uid])).rows[0];
        if (c?.shares >= 5) await badges.announce(interaction.channel, uid, await badges.award(gid, uid, 'sharer'));
        return interaction.editReply(await trayView(gid, uid, `🤝 You put your **${it.name}** on the table for everyone!`));
      }
      if (action === 'bite') {
        await interaction.deferUpdate();
        const r = await query(
          `UPDATE shares SET takers = array_append(takers, $2)
           WHERE id = $1 AND user_id <> $2 AND NOT ($2 = ANY(takers)) AND cardinality(takers) < max_takers
           RETURNING item, cardinality(takers) AS n, max_takers, user_id`,
          [Number(id), uid],
        );
        if (!r.rowCount) {
          const sh = (await query('SELECT user_id, takers, max_takers FROM shares WHERE id = $1', [Number(id)])).rows[0];
          const why = !sh ? 'This plate is gone.'
            : sh.user_id === uid ? "😄 It's your treat, let the others have a bite!"
              : sh.takers.includes(uid) ? '🍴 You already had a bite. Save some for the others!' : '🍽️ Too late, all gone!';
          return interaction.followUp({ content: why, flags: MessageFlags.Ephemeral });
        }
        const sh = r.rows[0];
        await touchWallet(gid, uid);
        await query('UPDATE wallets SET xp = xp + $3 WHERE guild_id = $1 AND user_id = $2', [WORLD, uid, P.biteXp]);
        await require('../../lib/levels').check(interaction.client, gid, uid).catch(() => {});
        await interaction.editReply({ components: [shareRow(Number(id), sh.max_takers - sh.n)] });
        return interaction.followUp({ content: `🍴 Yum! A bite of ${ITEM[sh.item].name} from <@${sh.user_id}>: **+${P.biteXp} XP**.`, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
      }
    },
  },
};
