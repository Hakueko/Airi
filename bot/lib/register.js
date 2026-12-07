// Sends the slash command list to Discord on every start.
// DEV_GUILD_ID set (one ID, or several separated by commas): only those test servers, updates instantly.
// DEV_GUILD_ID empty: every server (the real Airi).
async function registerCommands(client, commands) {
  const body = commands.map((c) => c.data.toJSON());
  const fromEnv = (process.env.DEV_GUILD_ID ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const devGuilds = fromEnv.length ? [...new Set([...fromEnv, ...require('../config').testGuilds])] : [];
  if (devGuilds.length) {
    for (const id of devGuilds) {
      try {
        await client.application.commands.set(body, id);
        console.log(`[commands] ${body.length} registered in test server ${id}`);
      } catch (err) {
        console.error(`[commands] test server ${id}: ${err.message} (is Airi Dev in that server?)`);
      }
    }
  } else {
    await client.application.commands.set(body);
    console.log(`[commands] ${body.length} registered globally`);
  }
}

module.exports = { registerCommands };
