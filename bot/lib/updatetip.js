// One small note for admins, once per server: "Airi got a big café update, open your café with /start".
// Only in servers that don't have a café yet, and never on /start, /help or /settings themselves.
const { PermissionFlagsBits, MessageFlags } = require('discord.js');
const { query, getSettings, setSettings } = require('../db');

const SKIP = new Set(['start', 'help', 'settings']);
const done = new Set(); // servers already handled since this start (saves a query)

async function maybeTip(interaction) {
  try {
    const gid = interaction.guildId;
    if (!gid || done.has(gid) || SKIP.has(interaction.commandName)) return;
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) return;
    if (!(interaction.replied || interaction.deferred)) return;
    const s = await getSettings(gid);
    if (s.updateTip) { done.add(gid); return; }
    const cafe = (await query('SELECT channel_id FROM cafes WHERE guild_id = $1', [gid])).rows[0];
    if (cafe?.channel_id) { done.add(gid); await setSettings(gid, { updateTip: true }); return; }
    await setSettings(gid, { updateTip: true }); done.add(gid);
    const id = (name) => interaction.client.application.commands.cache.find((c) => c.name === name)?.id;
    const m = (name) => (id(name) ? `</${name}:${id(name)}>` : `/${name}`);
    await interaction.followUp({
      content: `☕ **Airi got a big café update!** Your server doesn't have a café yet: open one with ${m('start')}.\n-# ${m('help')} → **Setup** shows the rest. You'll only see this note once.`,
      flags: MessageFlags.Ephemeral,
    });
  } catch { /* a tip is never worth an error */ }
}

module.exports = { maybeTip };
