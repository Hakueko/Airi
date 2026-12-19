// The v1.3 Update Log ("Airi World"). Nothing is posted until the owner presses Send on the DM Airi sends them
// on the first start of the v1.3 build. Send = the log, once, in every open café's news channel.
const path = require('node:path');
const { AttachmentBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { query } = require('../db');

const VERSION = '1.3';
function text() {
  return [
    `🌍 **Airi v${VERSION} · Airi World is here!**`,
    '-# every server with Airi is now part of one cozy world · everyone starts fresh, together',
    '🪪 **One you, everywhere** · credits, level, pets, collection and achievements follow you to every server · /profile',
    '🎓 **The Barista Academy** · train with Airi in the Airi HQs and earn a numbered barista licence · /academy · /hq',
    '🧾 **The global order board** · licensed baristas brew orders for cafés everywhere · no barista free? the world helps · /counter',
    '🗾 **The world map** · every café, the HQs and the Grand Café, with your passport stamps · /world map',
    '📖 **Collect, trade & gift** · 180 pixel-art collectibles, crates, a world market, safe trades and gifts · /collection · /market',
    '🏡 **Home cafés & friends** · decorate your room, visit friends, send postcards, collect passport stamps · /home · /friends · /visit',
    '🗺️ **Seasons & world events** · the World Road with bosses, a free season pass, leagues, the Food Critic\'s world tour · /world',
    '🤍 **Airi remembers you** · your favourite drink, your birthday, her stories and outfits · 📚 study tables · 🎁 your Airi Wrapped · /airi',
    '☕ **More of everything** · 21 drinks, 9 sweets, 11 pets, 7 regulars, daily quests from them, about 100 achievements',
    '🏪 **A café in every server** · servers without a café get a pop-up café right away · admins open the real one with /cafe open',
    '-# 🎉 launch week: double XP everywhere · 🏅 Founding Barista badge for the first graduates · /help → 🌍 What\'s new · see you at the counter 🤍',
  ].join('\n');
}
const picture = () => new AttachmentBuilder(path.join(__dirname, '..', 'assets', 'cards', 'update_v1_3.png'), { name: 'airi-v1-3.png' });
const message = () => ({ content: text(), files: [picture()], allowedMentions: { parse: [] } });

async function sendAll(client, onProgress = () => {}) {
  const cafes = (await query('SELECT guild_id FROM cafes WHERE is_open AND NOT popup AND (seen_version IS DISTINCT FROM $1)', [VERSION])).rows;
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

// The DM to the owner: the log exactly as cafés will see it, with Send / Not yet
async function dmOwner(client, { force = false } = {}) {
  if ((await query("SELECT 1 FROM bot_state WHERE key = 'release_1_3_sent'")).rowCount) return false;
  const key = `release_1_3_dm:${(process.env.RENDER_GIT_COMMIT ?? 'local').slice(0, 7)}`;
  if (!force) {
    const r = await query("INSERT INTO bot_state (key, value) VALUES ($1, '{}') ON CONFLICT (key) DO NOTHING RETURNING key", [key]);
    if (!r.rowCount) return false;
  }
  const open = (await query('SELECT count(*)::int AS n FROM cafes WHERE is_open AND NOT popup')).rows[0].n;
  const ask = {
    content: [`🌍 **Airi v${VERSION} is live** · the Update Log below is ready`,
      `-# **Send** posts it once in the news channel of every open café (${open} now) · pop-up cafés don't have a news channel, so they don't get it`,
      '-# resend this DM with `airi preview v1.3`'].join('\n'),
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('rel13:send').setLabel('Send').setEmoji('📣').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId('rel13:later').setLabel('Not yet').setStyle(ButtonStyle.Secondary))],
  };
  for (const id of await require('../commands/dev/showroom').ownerIds(client).catch(() => [])) {
    const u = await client.users.fetch(id).catch(() => null);
    if (!u) continue;
    await u.send(ask).catch((e) => console.warn('[release13] dm', e.message));
    await u.send(message()).catch(() => {});
  }
  return true;
}

module.exports = { VERSION, text, message, sendAll, dmOwner };
