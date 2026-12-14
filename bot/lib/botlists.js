// Server count on other bot lists (top.gg has its own code in topgg.js).
// Each list is used only when its token is set in Render → Environment. Tokens come from the bot's page on each site.
const LISTS = [
  { name: 'discordbotlist.com', env: 'DISCORDBOTLIST_TOKEN', method: 'POST', url: (id) => `https://discordbotlist.com/api/v1/bots/${id}/stats`, body: (c) => ({ guilds: c.guilds.cache.size, users: c.guilds.cache.reduce((a, g) => a + (g.memberCount ?? 0), 0) }) },
  { name: 'discord.bots.gg', env: 'DBOTSGG_TOKEN', method: 'POST', url: (id) => `https://discord.bots.gg/api/v1/bots/${id}/stats`, body: (c) => ({ guildCount: c.guilds.cache.size }) },
  { name: 'discords.com', env: 'DISCORDS_TOKEN', method: 'POST', url: (id) => `https://discords.com/bots/api/bot/${id}`, body: (c) => ({ server_count: c.guilds.cache.size }) },
  { name: 'discord.place', env: 'DISCORDPLACE_TOKEN', method: 'PATCH', url: (id) => `https://api.discord.place/bots/${id}/stats`, body: (c) => ({ server_count: c.guilds.cache.size }) },
];
const last = new Map(); // list name -> server count last posted
const warned = new Set();

async function postAll(client) {
  if (!client?.isReady?.()) return;
  const n = client.guilds.cache.size;
  for (const l of LISTS) {
    const token = process.env[l.env];
    if (!token || last.get(l.name) === n) continue;
    try {
      const r = await fetch(l.url(client.user.id), {
        method: l.method, signal: AbortSignal.timeout(10000),
        headers: { Authorization: token, 'content-type': 'application/json' }, body: JSON.stringify(l.body(client)),
      });
      if (!r.ok) throw new Error(`${r.status} ${(await r.text().catch(() => '')).slice(0, 120)}`);
      last.set(l.name, n); warned.delete(l.name); console.log(`[botlists] ${l.name}: server count posted (${n})`);
    } catch (e) { if (!warned.has(l.name)) console.warn(`[botlists] ${l.name} failed:`, e.message); warned.add(l.name); }
  }
}

function watch(client) {
  let soon = null;
  const later = () => { clearTimeout(soon); soon = setTimeout(() => postAll(client), 60e3); };
  client.once('ready', async () => { await postAll(client); setInterval(() => postAll(client), 30 * 60e3).unref(); });
  client.on('guildCreate', later); client.on('guildDelete', later);
}

module.exports = { LISTS, postAll, watch };
