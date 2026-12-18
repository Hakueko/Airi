// One-off announcements in every café's news, sent once on the next start after the owner approved them in chat.
// Each has a key; bot_state remembers it was sent, so restarts never repeat it.
const { query } = require('../../db');
const config = require('../../config');

const ANNOUNCEMENTS = [
  {
    key: 'announce_v1_3_coming', // approved by the owner, 18 Dec 2026
    content: [
      '☕ **A big update is coming to the café!**',
      '-# I\'m rebuilding the café from the inside: something big is on its way ✨',
      '-# 🌍 the café is becoming a whole world · one profile everywhere · new ways to brew, collect and meet other cafés',
      '-# ⏸️ on release day I\'ll take a short pause, then the doors open again',
      `-# 📣 sneak peeks and the launch party in our community: ${config.supportUrl}`,
      '-# see you soon, keep the kettle warm for me 🤍',
    ].join('\n'),
  },
];

async function sendOne(client, a) {
  const got = await query("INSERT INTO bot_state (key, value) VALUES ($1, '{}') ON CONFLICT (key) DO NOTHING RETURNING key", [a.key]);
  if (!got.rowCount) return null; // already sent
  const cafes = (await query('SELECT guild_id FROM cafes WHERE is_open')).rows;
  let sent = 0;
  for (const c of cafes) {
    if (!client.guilds.cache.has(c.guild_id)) continue;
    const ch = await require('../../lib/cafelog').logChannel(client, c.guild_id).catch(() => null);
    if (ch && await ch.send({ content: a.content, allowedMentions: { parse: [] } }).then(() => true).catch(() => false)) sent += 1;
    await new Promise((r) => setTimeout(r, 1200));
  }
  console.log(`[announce] ${a.key}: sent to ${sent} café${sent === 1 ? '' : 's'}`);
  return sent;
}

// Fixes to a posted announcement: Airi edits her own message in place (looks through her recent posts in café news)
const FIXES = [
  {
    key: 'announce_v1_3_coming_link_fix', // the first post had the old support link
    match: (m) => m.content.includes('A big update is coming to the café') && m.content.includes('discord.gg/rcY7UmDMjG'),
    edit: (m) => m.content.replace('https://discord.gg/rcY7UmDMjG', config.supportUrl),
  },
];
async function fixOne(client, f) {
  const got = await query("INSERT INTO bot_state (key, value) VALUES ($1, '{}') ON CONFLICT (key) DO NOTHING RETURNING key", [f.key]);
  if (!got.rowCount) return null;
  const cafes = (await query('SELECT guild_id FROM cafes WHERE is_open')).rows;
  let fixed = 0;
  for (const c of cafes) {
    if (!client.guilds.cache.has(c.guild_id)) continue;
    const ch = await require('../../lib/cafelog').logChannel(client, c.guild_id).catch(() => null);
    const msgs = ch ? await ch.messages.fetch({ limit: 50 }).catch(() => null) : null;
    for (const m of msgs?.values() ?? []) {
      if (m.author?.id !== client.user.id || !f.match(m)) continue;
      if (await m.edit({ content: f.edit(m), allowedMentions: { parse: [] } }).then(() => true).catch(() => false)) fixed += 1;
    }
  }
  console.log(`[announce] ${f.key}: fixed ${fixed} message${fixed === 1 ? '' : 's'}`);
  return fixed;
}

module.exports = {
  ANNOUNCEMENTS,
  FIXES,
  setup(client) {
    client.once('ready', () => setTimeout(async () => {
      for (const a of ANNOUNCEMENTS) await sendOne(client, a).catch((e) => console.warn('[announce]', e.message));
      for (const f of FIXES) await fixOne(client, f).catch((e) => console.warn('[announce] fix', e.message));
    }, 15000));
  },
};
