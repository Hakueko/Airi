const { Client, GatewayIntentBits, Partials, Events, MessageFlags } = require('discord.js');
const db = require('./db');
const scheduler = require('./lib/scheduler');
const { loadCommands } = require('./lib/loader');
const { registerCommands } = require('./lib/register');

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error('DISCORD_TOKEN is missing. Add it in Render → Environment.');
  process.exit(1);
}

const intents = [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages];
// Privileged: only after Discord approves it for the real Airi.
if (process.env.MEMBERS_INTENT === 'true') intents.push(GatewayIntentBits.GuildMembers);

const client = new Client({ intents, partials: [Partials.Channel] });
const { commands, components } = loadCommands();
client.commands = commands;

// Each command file can add its own listeners (AFK, birthdays, jobs...)
for (const cmd of commands.values()) cmd.setup?.(client);

client.once(Events.ClientReady, async (c) => {
  const commit = (process.env.RENDER_GIT_COMMIT ?? 'local').slice(0, 7);
  console.log(`☕ ${c.user.tag} is open in ${c.guilds.cache.size} servers · code ${commit}`);
  try {
    await registerCommands(c, [...commands.values()]);
  } catch (err) {
    console.error('[commands] register failed:', err.message);
  }
  scheduler.start(c);
});

const oops = '☕ Oops, something spilled. Please try again in a moment.';

async function safeReply(interaction, content) {
  const payload = { content, flags: MessageFlags.Ephemeral };
  try {
    if (interaction.deferred || interaction.replied) await interaction.followUp(payload);
    else await interaction.reply(payload);
  } catch { /* the interaction is gone, nothing to do */ }
}

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      const cmd = commands.get(interaction.commandName);
      if (cmd) await cmd.execute(interaction);
      return;
    }
    if (interaction.isButton() || interaction.isModalSubmit() || interaction.isAnySelectMenu()) {
      const [prefix, ...args] = interaction.customId.split(':');
      const fn = components.get(prefix);
      if (fn) await fn(interaction, args);
    }
  } catch (err) {
    console.error(`[interaction] ${interaction.commandName ?? interaction.customId}:`, err);
    await safeReply(interaction, oops);
  }
});

process.on('unhandledRejection', (err) => console.error('[unhandled]', err));

(async () => {
  await db.migrate();
  await client.login(token);
})();

// Render stops the old copy on every deploy: close cleanly.
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, async () => {
    console.log(`[airi] ${sig}, closing`);
    client.destroy();
    await db.pool.end().catch(() => {});
    process.exit(0);
  });
}
