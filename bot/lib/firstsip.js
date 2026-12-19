// v1.3: Airi's personal welcome, the first time someone plays anywhere in the Airi world (#99, #101).
// A starter gift, "Your First Mug" (a keepsake that stays with you), who here already plays, and a button that
// has Airi brew their first drink right away, on the house. Once per player, ever. Texts follow the Discord language.
const { MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { query } = require('../db');
const { WORLD } = require('./world');
const i18n = require('./i18n');

const GIFT = 50;
const SKIP = new Set(['help', 'about', 'settings', 'avatar', 'userinfo', 'serverinfo']);
const seen = new Set(); // players already welcomed since this start (saves a query)

// Who in this server already plays (most recent first), for "3 people here already play"
async function playersHere(interaction) {
  if (!interaction.guildId) return { n: 0, names: [] };
  const r = await query(`SELECT user_id FROM branch_members WHERE guild_id = $1 AND user_id <> $2 ORDER BY last_seen DESC LIMIT 200`,
    [interaction.guildId, interaction.user.id]).catch(() => ({ rows: [] }));
  const names = [];
  for (const { user_id: id } of r.rows) {
    if (names.length >= 3) break;
    const m = interaction.guild?.members.cache.get(id);
    if (m && !m.user.bot) names.push(m.displayName);
  }
  return { n: r.rows.length, names };
}

async function maybeWelcome(interaction) {
  try {
    const uid = interaction.user.id;
    if (seen.has(uid) || interaction.user.bot || SKIP.has(interaction.commandName)) return;
    if (!(interaction.replied || interaction.deferred)) return;
    seen.add(uid);
    const r = await query(`INSERT INTO wallets (guild_id, user_id, credits, first_seen, last_active) VALUES ($1, $2, $3, now(), now())
      ON CONFLICT (guild_id, user_id) DO UPDATE SET first_seen = now(), credits = wallets.credits + $3
      WHERE wallets.first_seen IS NULL RETURNING credits`, [WORLD, uid, GIFT]);
    if (!r.rowCount) return; // welcomed before
    await require('./collect').give(uid, 'keep_first', 1, 'welcome').catch(() => {});
    const t = i18n.t(interaction.locale);
    const here = await playersHere(interaction);
    await interaction.followUp({
      content: [
        t('welcome.title', { name: interaction.member?.displayName ?? interaction.user.globalName ?? interaction.user.username }),
        t('welcome.gift', { gift: GIFT }),
        here.n >= 2 && here.names.length ? t('welcome.here', { n: here.n, names: here.names.join(', ') }) : null,
        t('welcome.try'),
      ].filter(Boolean).join('\n'),
      components: [new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('firstsip:brew').setLabel(t('welcome.button')).setEmoji('☕').setStyle(ButtonStyle.Success))],
      flags: MessageFlags.Ephemeral,
      allowedMentions: { parse: [] },
    });
  } catch { /* a welcome is never worth an error */ }
}

// The first drink: a free order Airi brews at once (it goes through the café like any order, so it counts),
// or straight onto the tray where there's no café to order in (Airi installed on your account, DMs)
const FIRST = 'FlatWhite';
async function brew(interaction) {
  const uid = interaction.user.id;
  const t = i18n.t(interaction.locale);
  const done = await query(`UPDATE wallets SET first_drink = true WHERE guild_id = $1 AND user_id = $2 AND NOT first_drink RETURNING 1`, [WORLD, uid]);
  if (!done.rowCount) return interaction.reply({ content: '☕ You already had your first drink. Order the next one with **/order**!', flags: MessageFlags.Ephemeral });
  await interaction.deferUpdate();
  const { ITEM } = require('./cafe');
  let ok = false;
  if (interaction.inGuild() && interaction.guild) {
    const order = require('../commands/cafe/order');
    await query('UPDATE wallets SET free_drinks = free_drinks + 1 WHERE guild_id = $1 AND user_id = $2', [WORLD, uid]);
    const r = await order.place(interaction.client, interaction.guild, uid, { item: FIRST, useFree: true, channelId: interaction.channelId, note: 'first drink ☕' }).catch(() => null);
    if (r?.ok) { await order.__serve(interaction.client, r.order.id, 'airi').catch(() => {}); ok = true; }
    else await query('UPDATE wallets SET free_drinks = GREATEST(0, free_drinks - 1) WHERE guild_id = $1 AND user_id = $2', [WORLD, uid]);
  }
  if (!ok) { // no café here (or sold out): straight to the tray
    await query(`INSERT INTO tray (guild_id, user_id, item, perfect, made_by, expires_at) VALUES ($1, $2, $3, true, 'airi', now() + interval '1 day')`,
      [interaction.guildId ?? WORLD, uid, FIRST]).catch(() => {});
  }
  const id = (name) => interaction.client.application?.commands?.cache?.find((c) => c.name === name)?.id;
  const m = (name) => (id(name) ? `</${name}:${id(name)}>` : `/${name}`);
  await interaction.editReply({
    content: [t('welcome.served', { drink: `${ITEM[FIRST].emoji} ${ITEM[FIRST].name}` }), t('welcome.next', { order: m('order'), daily: m('daily'), academy: m('academy') })].join('\n'),
    components: [],
  });
}

module.exports = { maybeWelcome, GIFT, FIRST, playersHere, components: { firstsip: (i, [a]) => (a === 'brew' ? brew(i) : null) } };
