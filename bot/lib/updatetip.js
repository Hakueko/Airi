// One small note for admins, once per server: "your server has a pop-up café, open the real one with /cafe".
// Only in servers whose café is still a pop-up, and never on /cafe, /start, /help or /settings themselves.
const { PermissionFlagsBits, MessageFlags } = require('discord.js');
const { query, getSettings, setSettings } = require('../db');

const SKIP = new Set(['cafe', 'start', 'help', 'settings']);
const done = new Set(); // servers already handled since this start (saves a query)

async function maybeTip(interaction) {
  try {
    const gid = interaction.guildId;
    if (!gid || done.has(gid) || SKIP.has(interaction.commandName)) return;
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) return;
    if (!(interaction.replied || interaction.deferred)) return;
    const s = await getSettings(gid);
    if (s.updateTip) { done.add(gid); return; }
    const cafe = (await query('SELECT channel_id, popup FROM cafes WHERE guild_id = $1', [gid])).rows[0];
    if (cafe?.channel_id && !cafe.popup) { done.add(gid); await setSettings(gid, { updateTip: true }); return; }
    await setSettings(gid, { updateTip: true }); done.add(gid);
    const id = (name) => interaction.client.application.commands.cache.find((c) => c.name === name)?.id;
    const m = (name) => (id(name) ? `</${name}:${id(name)}>` : `/${name}`);
    await interaction.followUp({
      content: `🏪 **Your server has a pop-up café** · everyone can already order and play\n-# open the real café (its own name, channel, news, town and role rewards) with ${m('cafe')} → **Open this café** · you'll only see this note once`,
      flags: MessageFlags.Ephemeral,
    });
  } catch { /* a tip is never worth an error */ }
}

module.exports = { maybeTip };
