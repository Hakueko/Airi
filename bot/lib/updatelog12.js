// The v1.2 Update Log ("The Café Road"). Nothing is posted until the owner presses Send on the DM Airi sends them
// (lib/release.js keeps v1.2 on only in the test servers until then). Send = v1.2 on everywhere, the new commands
// registered for every server, and this log posted once in every café's news channel.
const path = require('node:path');
const { AttachmentBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { query } = require('../db');

const VERSION = '1.2';
function text() {
  return [
    `🗺️ **Airi v${VERSION} · The Café Road is here!**`,
    '-# your café sets off on a journey · here\'s what\'s new',
    '🗺️ **The Café Road** · 300 levels in 30 chapters and 10 places, climbed by the whole server together, never reset · /road',
    '⭐ **Stars & bosses** · finish levels quickly for 3 stars · Rush Hour, the Storm and the Food Critic every 10th level · story stops with the regulars',
    '🏘️ **Build your town** · plots open on the road, the town votes, everyone brings materials and helps · Garden, Bakery, Terrace, Roastery · /town',
    '🌱 **Buildings really work** · free ingredients every morning, bigger batches, more regulars and tips, cheaper beans, new drinks',
    '🧺 **Errands** · one-minute trips for materials and ingredients, new ones in every place · 📋 a request board for the baristas · /errand',
    '🧭 **Roles for everyone** · barista, supplier, critic, host and builder, each with its own titles · new regulars move into town',
    '🎨 **Unlocks along the way** · 10 latte art patterns, 9 road drinks, town decorations, chapter badges and café titles',
    '☕ **In the café Activity** · baristas brew behind the counter · the door leads outside into your town',
    '-# older cafés get a head start on the first levels · /help → 🗺️ What\'s new in v1.2',
  ].join('\n');
}
const picture = () => new AttachmentBuilder(path.join(__dirname, '..', 'assets', 'cards', 'update_v1_2.png'), { name: 'airi-v1-2.png' });
const message = () => ({ content: text(), files: [picture()], allowedMentions: { parse: [] } });

async function sendAll(client, onProgress = () => {}) {
  const cafes = (await query('SELECT guild_id FROM cafes WHERE is_open AND (seen_version IS DISTINCT FROM $1)', [VERSION])).rows;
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

// The DM to the owner: what's on, where, and the Send button
async function ownerAsk(client) {
  const rel = require('./release');
  await rel.refreshTestGuilds(client);
  const names = rel.tests().map((id) => client.guilds.cache.get(id)?.name).filter(Boolean);
  return [{
    content: [
      `🗺️ **Airi v${VERSION} is pushed, and only switched on in your test server${names.length === 1 ? '' : 's'}**`,
      `-# on in: ${names.length ? names.join(' · ') : 'none yet · type `airi test v1.2 on` in a server you own'}`,
      '-# there: /road, /town and /errand, the new drinks, the buildings\' effects, the Activity counter and town · everywhere else: nothing changed',
      '-# switch a server in or out with `airi test v1.2 on` / `off` typed there · resend this with `airi preview v1.2`',
      '-# when you\'re happy: **Send** turns v1.2 on for every server, registers the new commands and posts the Update Log below in every café\'s news',
    ].join('\n'),
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('rel:send').setLabel('Send').setEmoji('📣').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId('rel:later').setLabel('Not yet').setStyle(ButtonStyle.Secondary))],
  }, message()];
}
async function dmOwner(client, { force = false } = {}) {
  const rel = require('./release');
  if (await rel.isReleased()) return false;
  const key = `release_1_2_dm:${(process.env.RENDER_GIT_COMMIT ?? 'local').slice(0, 7)}`;
  if (!force) {
    const r = await query("INSERT INTO bot_state (key, value) VALUES ($1, '{}') ON CONFLICT (key) DO NOTHING RETURNING key", [key]);
    if (!r.rowCount) return false; // already asked for this build
  }
  const msgs = await ownerAsk(client);
  for (const id of await require('../commands/dev/showroom').ownerIds(client).catch(() => [])) {
    const u = await client.users.fetch(id).catch(() => null);
    if (!u) continue;
    for (const m of msgs) await u.send(m).catch((e) => console.warn('[release] dm', e.message));
  }
  return true;
}

module.exports = { VERSION, text, message, sendAll, ownerAsk, dmOwner };
