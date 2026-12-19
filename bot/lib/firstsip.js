// v1.3: Airi's personal welcome, the first time someone plays anywhere in the Airi world.
// A small starter gift and the three things worth trying first. Once per player, ever.
const { MessageFlags } = require('discord.js');
const { query } = require('../db');
const { WORLD } = require('./world');

const GIFT = 50;
const SKIP = new Set(['help', 'about', 'settings', 'avatar', 'userinfo', 'serverinfo']);
const seen = new Set(); // players already welcomed since this start (saves a query)

async function maybeWelcome(interaction) {
  try {
    const uid = interaction.user.id;
    if (seen.has(uid) || interaction.user.bot || SKIP.has(interaction.commandName)) return;
    if (!(interaction.replied || interaction.deferred)) return;
    seen.add(uid);
    const r = await query(`INSERT INTO wallets (guild_id, user_id, credits, first_seen) VALUES ($1, $2, $3, now())
      ON CONFLICT (guild_id, user_id) DO UPDATE SET first_seen = now(), credits = wallets.credits + $3
      WHERE wallets.first_seen IS NULL RETURNING credits`, [WORLD, uid, GIFT]);
    if (!r.rowCount) return; // welcomed before
    const id = (name) => interaction.client.application.commands.cache.find((c) => c.name === name)?.id;
    const m = (name) => (id(name) ? `</${name}:${id(name)}>` : `/${name}`);
    await interaction.followUp({
      content: [
        `☕ **Welcome to the Airi world, ${interaction.member?.displayName ?? interaction.user.globalName ?? interaction.user.username}!**`,
        `-# here's **${GIFT} credits** to start · your wallet, pets, collection and achievements follow you to every server with Airi`,
        `-# try ${m('order')} for your first drink · ${m('daily')} for a tip every day · ${m('collection')} for things to find · ${m('world')} to see the whole Airi world`,
      ].join('\n'),
      flags: MessageFlags.Ephemeral,
      allowedMentions: { parse: [] },
    });
  } catch { /* a welcome is never worth an error */ }
}

module.exports = { maybeWelcome, GIFT };
