// v1.3.2: Airi at home (bot/lib/airihome.js): listeners, buttons and her 10-minute clock. No slash command:
// it only works in her home server, and the owner controls it with "airi home …" lines typed there.
const { Events } = require('discord.js');
const home = require('../../lib/airihome');
const scheduler = require('../../lib/scheduler');
const { query } = require('../../db');

const EVERY = 10 * 60e3;
async function ensureClock() { // one "home.tick" job waiting at any time
  const r = await query("SELECT 1 FROM jobs WHERE kind = 'home.tick' AND NOT done LIMIT 1");
  if (!r.rowCount) await scheduler.schedule('home.tick', Date.now() + 60e3);
}

module.exports = {
  components: {
    ahome: (interaction, parts) => home.onButton(interaction, parts),
  },
  setup(client) {
    scheduler.on('home.tick', async (c) => {
      await scheduler.schedule('home.tick', Date.now() + EVERY); // the next tick first, so the clock never stops
      await home.tick(c).catch((e) => console.warn('[home] tick', e.message)); // never throw: a retry would start a second clock
    });
    scheduler.on('home.event', async (c, { kind }) => { await home.event(c, kind).catch((e) => console.warn('[home] event', e.message)); });
    client.once(Events.ClientReady, (c) => {
      home.learn(c);
      ensureClock().catch((e) => console.warn('[home] clock', e.message));
    });
    client.on(Events.MessageCreate, async (message) => {
      if (!message.guild || !home.isHome(message.guild.id)) return;
      try {
        if (!message.author.bot && home.LINE.test(message.content?.trim() ?? '')) { await home.owner(message); return; }
        await home.onMessage(message);
      } catch (e) { console.warn('[home]', e.message); }
    });
    client.on(Events.GuildMemberAdd, (member) => { home.greet(member).catch((e) => console.warn('[home] greet', e.message)); });
    // servers with a rules screen: the Guest role comes once they've accepted the rules
    client.on(Events.GuildMemberUpdate, (before, after) => { if (before.pending && !after.pending) home.giveJoinRole(after).catch((e) => console.warn('[home] join role', e.message)); });
  },
};
