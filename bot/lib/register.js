// Sends the slash command list to Discord on every start.
// Test mode (DEV_GUILD_ID set): Airi Dev registers in EVERY server it's in, instantly.
// Real Airi (DEV_GUILD_ID empty): one global list for every server.
async function registerCommands(client, commands) {
  const body = commands.map((c) => c.data.toJSON());
  const results = [];
  if (process.env.DEV_GUILD_ID) {
    const guilds = await client.guilds.fetch();
    for (const [id, g] of guilds) {
      try {
        await client.application.commands.set(body, id);
        results.push({ id, name: g.name, ok: true });
        console.log(`[commands] ${body.length} registered in test server ${g.name} (${id})`);
      } catch (err) {
        results.push({ id, name: g.name, ok: false, error: err.message });
        console.error(`[commands] ${g.name} (${id}): ${err.message}`);
      }
    }
  } else {
    // Keep the Activity's "Launch" command (Entry Point, type 4): Discord refuses an overwrite that drops it
    const old = await client.application.commands.fetch().catch(() => null);
    for (const c of old?.values() ?? []) {
      if (c.type === 4 && !body.some((b) => b.name === c.name)) {
        body.push({ id: c.id, name: c.name, description: c.description, type: 4, handler: c.handler ?? 2,
          integration_types: c.integrationTypes ?? [0, 1], contexts: c.contexts ?? [0, 1, 2] });
      }
    }
    await client.application.commands.set(body);
    console.log(`[commands] ${body.length} registered globally`);
  }
  return results;
}

// What Airi needs in a server: view, send (also in threads), embeds, files, history, reactions, external emojis, manage roles (level rewards), manage channels (/start "Set up for me")
const INVITE_PERMISSIONS = String(16 + 128 + 1024 + 2048 + 16384 + 32768 + 65536 + 64 + 262144 + 268435456 + 274877906944);

module.exports = { registerCommands, INVITE_PERMISSIONS };
