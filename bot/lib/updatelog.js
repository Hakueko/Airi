// The v1.1 Update Log: posted once in every café's news channel, only when the owner sends it
// (owner lines: "airi preview update log" here, "airi send update log" everywhere).
const path = require('node:path');
const { AttachmentBuilder } = require('discord.js');
const { query } = require('../db');
const { VERSION } = require('./guides');

function text() {
  return [
    `✨ **Airi v${VERSION} · The Living Café is here!**`,
    '-# the biggest update yet · here\'s what\'s new in your café',
    '📜 **The menu is a book** · photos, ingredients, reviews, seasonal picks and sold-out stamps, order from the page · /menu',
    '🧺 **A real pantry** · ingredients that expire, a daily budget, a baking game, festival ingredients · /pantry',
    '🎨 **House drinks get recipes** · pick the ingredients of your own drinks · /house-drinks',
    '🪑 **Regulars walk in** · ten characters with their own stories order, tip and sign the guest book · /regulars',
    '🧑‍🍳 **Solo shifts** · five regulars in a row, just for you, with combos and latte art · /shift',
    '🧪 **The recipe lab** · 13 secret drinks to discover (one is Airi\'s own), your name goes on the menu · /lab',
    '🐾 **Pets go exploring** · expeditions, café jobs, growing up and playdates · /pet explore',
    '⭐ **Ratings & café stars** · rate every drink, the best reviews end up in the book',
    '🎯 **Daily goals** · 🫖 **barista skills** · 🏆 **café league** · 📖 **Airi\'s story** and a weekly mystery',
    '-# plus weather and time of day, little surprises, a travelling merchant, the Sunday Gazette and a cleaner look everywhere',
    '-# admins: /start → Set up for me now also makes a private 📋 barista news channel · everything else runs by itself · /help → ✨ What\'s new',
  ].join('\n');
}
const picture = () => new AttachmentBuilder(path.join(__dirname, '..', 'assets', 'cards', 'update_v1_1.png'), { name: 'airi-v1-1.png' });
const message = () => ({ content: text(), files: [picture()], allowedMentions: { parse: [] } });

// Every open café that hasn't had this update log yet. Slow and steady (Discord rate limits).
async function sendAll(client, onProgress = () => {}) {
  const cafes = (await query('SELECT guild_id FROM cafes WHERE is_open AND (seen_version IS DISTINCT FROM $1) AND (seen_version IS DISTINCT FROM \'1.2\')', [VERSION])).rows;
  let sent = 0; let failed = 0;
  for (const c of cafes) {
    if (!client.guilds.cache.has(c.guild_id)) continue;
    const ch = await require('./cafelog').logChannel(client, c.guild_id).catch(() => null);
    const ok = ch ? await ch.send(message()).then(() => true).catch(() => false) : false;
    if (ok) { sent += 1; await query('UPDATE cafes SET seen_version = $2 WHERE guild_id = $1', [c.guild_id, VERSION]); } else failed += 1;
    if ((sent + failed) % 20 === 0) onProgress(sent, failed, cafes.length);
    await new Promise((r) => setTimeout(r, 1200));
  }
  return { sent, failed, total: cafes.length };
}

module.exports = { text, message, sendAll };
