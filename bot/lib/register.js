// Sends the slash command list to Discord on every start.
// With DEV_GUILD_ID set: only the test server, updates instantly.
// Without it: every server (can take a few minutes to show up).
async function registerCommands(client, commands) {
  const body = commands.map((c) => c.data.toJSON());
  const devGuild = process.env.DEV_GUILD_ID;
  if (devGuild) {
    await client.application.commands.set(body, devGuild);
    console.log(`[commands] ${body.length} registered in test server ${devGuild}`);
  } else {
    await client.application.commands.set(body);
    console.log(`[commands] ${body.length} registered globally`);
  }
}

module.exports = { registerCommands };
