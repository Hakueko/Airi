const { Client, GatewayIntentBits, Partials, Events, MessageFlags } = require('discord.js');
require('./lib/plain').install(require('discord.js')); // v1.1: no embeds anywhere, the minimal style instead
const db = require('./db');
const scheduler = require('./lib/scheduler');
const { loadCommands } = require('./lib/loader');
const { registerCommands } = require('./lib/register');
const leader = require('./lib/leader');

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error('DISCORD_TOKEN is missing. Add it in Render → Environment.');
  process.exit(1);
}

const intents = [
  GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages,
  GatewayIntentBits.GuildMessageReactions, GatewayIntentBits.GuildVoiceStates,
];
// Privileged: only after Discord approves it for the real Airi.
if (process.env.MEMBERS_INTENT === 'true') intents.push(GatewayIntentBits.GuildMembers);
// Privileged too: lets Airi chat read every message in her chat channel (mentions work without it).
if (process.env.MESSAGE_CONTENT_INTENT === 'true') intents.push(GatewayIntentBits.MessageContent);

// Partials let Airi see reactions on old messages it hasn't cached (Café favorites)
const client = new Client({ intents, partials: [Partials.Channel, Partials.Message, Partials.Reaction, Partials.User] });
const { commands, components, modules } = loadCommands();
client.commands = commands;

// Remember which servers people are in (for birthdays and server lists).
// Written once per person per server per start, so it stays cheap.
const seen = new Set();
function touch(guildId, userId) {
  const k = `${guildId}:${userId}`;
  if (!guildId || seen.has(k)) return;
  seen.add(k);
  db.query(
    'INSERT INTO members (guild_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [guildId, userId],
  ).catch(() => seen.delete(k));
}
client.on(Events.MessageCreate, (m) => {
  if (!m.author.bot && m.inGuild()) touch(m.guildId, m.author.id);
});

client.once(Events.ClientReady, async (c) => {
  require('./lib/appemoji').sync(c).catch(() => {}); // v1.3: emoji for the new pets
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
  if (interaction.inGuild()) touch(interaction.guildId, interaction.user.id);
  try {
    if (interaction.isAutocomplete()) {
      const cmd = commands.get(interaction.commandName);
      if (cmd?.autocomplete) await cmd.autocomplete(interaction);
      return;
    }
    if (interaction.isChatInputCommand() || interaction.isContextMenuCommand?.()) {
      const cmd = commands.get(interaction.commandName);
      if (cmd) {
        if (await require('./lib/players').blocked(interaction)) return; // v1.3: banned from the Airi world
        await require('./lib/comeback').check(interaction); // v1.3: last seen, and a gift after 14+ days away
        await cmd.execute(interaction);
        await require('./lib/comeback').flush(interaction).catch(() => {});
        await require('./lib/updatetip').maybeTip(interaction);
        await require('./lib/firstsip').maybeWelcome(interaction); // v1.3: Airi's personal welcome, once per player
        require('./commands/dev/release13').founder(interaction.user.id).catch(() => {}); // v1.3: Founding Player in launch week
        await require('./lib/achieve').flush(interaction).catch(() => {}); // v1.3: new achievements, privately
        await require('./lib/quests').nudge(interaction.user.id).catch(() => {}); // v1.3 #7: today's quest from a regular, paid when done
        if (interaction.inCachedGuild?.()) require('./lib/rolerewards').sync(interaction.guild, interaction.user.id).catch(() => {}); // v1.3 #57
        await require('./lib/notes').flush(interaction).catch(() => {}); // v1.3: sales, gifts, friend requests…
      }
      return;
    }
    if (interaction.isButton() || interaction.isModalSubmit() || interaction.isAnySelectMenu()) {
      const [prefix, ...args] = interaction.customId.split(':');
      const fn = components.get(prefix);
      if (fn && await require('./lib/players').blocked(interaction)) return;
      if (fn) await fn(interaction, args);
      if (fn) await require('./lib/achieve').flush(interaction).catch(() => {});
    }
  } catch (err) {
    console.error(`[interaction] ${interaction.commandName ?? interaction.customId}:`, err);
    require('./lib/report').report(client, err, { what: interaction.commandName ? `/${interaction.commandName}${interaction.options?.getSubcommand?.(false) ? ` ${interaction.options.getSubcommand(false)}` : ''}` : `button ${interaction.customId.split(':').slice(0, 2).join(':')}`, guild: interaction.guild, user: interaction.user?.id });
    await safeReply(interaction, oops);
  }
});

process.on('unhandledRejection', (err) => { console.error('[unhandled]', err); require('./lib/report').report(client, err, { what: 'Unhandled error' }); });
client.on(Events.Error, (err) => { console.error('[client]', err); require('./lib/report').report(client, err, { what: 'Discord connection error' }); });

(async () => {
  // On a Render web service the café Activity page is served here; it also tells Render this copy is up
  const web = require('./web');
  web.setClient(client);
  web.start();
  await db.migrate();
  // Each command file can add its own listeners and timed jobs (after the tables exist)
  for (const mod of modules) await mod.setup?.(client);
  await leader.waitForTurn(); // never two copies online at once
  await client.login(token);
})();

// Render stops the old copy on every deploy: close cleanly.
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, async () => {
    console.log(`[airi] ${sig}, closing`);
    client.destroy();
    await leader.release();
    await db.pool.end().catch(() => {});
    process.exit(0);
  });
}
