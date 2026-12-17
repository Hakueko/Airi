// v1.2 release: the owner's Send / Not yet buttons on the Update Log DM, and the DM itself when a new build starts.
// AUTO: the owner approved the release in chat (17 Dec 2026), so the first start of this build releases v1.2 by itself,
// once (guarded in bot_state), exactly as the Send button would, and tells the owner how it went.
const { MessageFlags } = require('discord.js');
const U = require('../../lib/updatelog12');

const AUTO = true;

// Turn v1.2 on everywhere, register the commands for every server, post the Update Log in every café's news (only the log)
async function doRelease(client) {
  const rel = require('../../lib/release');
  await rel.release();
  await require('../../lib/register').registerCommands(client, [...client.commands.values()])
    .catch((e) => console.error('[release] register', e.message));
  return U.sendAll(client);
}

async function tellOwner(client, content) {
  for (const id of await require('./showroom').ownerIds(client).catch(() => [])) {
    const u = await client.users.fetch(id).catch(() => null);
    await u?.send({ content }).catch(() => {});
  }
}

module.exports = {
  components: {
    rel: async (interaction, [action]) => {
      const owners = await require('./showroom').ownerIds(interaction.client).catch(() => []);
      if (!owners.includes(interaction.user.id)) return interaction.reply({ content: '🛑 **Only Airi\'s owner can do that**', flags: MessageFlags.Ephemeral });
      const rel = require('../../lib/release');
      if (action === 'later') {
        return interaction.update({ content: '🗺️ **v1.2 stays in your test servers for now**\n-# type `airi preview v1.2` in any server for this message again', components: [] });
      }
      if (action === 'send') {
        if (await rel.isReleased()) return interaction.update({ content: '🗺️ **v1.2 is already out**', components: [] });
        await interaction.update({ content: '📣 **Releasing v1.2…**\n-# turning it on everywhere, registering the commands, then the Update Log goes out (slowly, Discord limits) · I\'ll tell you when it\'s done', components: [] });
        const r = await doRelease(interaction.client);
        return interaction.followUp({ content: `🎉 **v1.2 is out!** The Update Log went to ${r.sent} café${r.sent === 1 ? '' : 's'}${r.failed ? ` · ${r.failed} couldn't be reached (no channel or no permission)` : ''}` }).catch(() => {});
      }
      return interaction.deferUpdate();
    },
  },
  doRelease,
  setup(client) {
    client.once('ready', () => setTimeout(async () => {
      try {
        const rel = require('../../lib/release');
        if (AUTO && !(await rel.isReleased())) {
          const { query } = require('../../db');
          const got = await query("INSERT INTO bot_state (key, value) VALUES ('release_1_2_auto', '{}') ON CONFLICT (key) DO NOTHING RETURNING key");
          if (!got.rowCount) return; // another start already did it
          console.log('[release] releasing v1.2 (approved by the owner)');
          const r = await doRelease(client);
          await tellOwner(client, `🎉 **v1.2 is out in every server!** The Update Log went to ${r.sent} café${r.sent === 1 ? '' : 's'}${r.failed ? ` · ${r.failed} couldn't be reached (no channel or no permission)` : ''}`);
          return;
        }
        await U.dmOwner(client);
      } catch (e) { console.warn('[release]', e.message); }
    }, 8000));
  },
};
