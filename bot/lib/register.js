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
    await client.application.commands.set(body);
    console.log(`[commands] ${body.length} registered globally`);
  }
  return results;
}

module.exports = { registerCommands };
