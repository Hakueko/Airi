// v1.3: commands that also work when someone adds Airi to their own account ("user install"), in servers without
// Airi and in DMs. Everything else stays a server command. (0 = server install, 1 = user install;
// contexts 0 = a server, 1 = DMs with Airi, 2 = other DMs and group DMs.)
const anywhere = (builder) => builder.setIntegrationTypes([0, 1]).setContexts([0, 1, 2]);
// Airi is really in this server (not just installed on the user's account)?
const here = (interaction) => Boolean(interaction.guildId && interaction.client.guilds.cache.has(interaction.guildId));

module.exports = { anywhere, here };
