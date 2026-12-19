// v1.3 release: on the first start of the v1.3 build Airi DMs the owner the Update Log with Send / Not yet.
// Nothing is posted anywhere until the owner presses Send. Also: Founding Player badges in launch week.
const { MessageFlags } = require('discord.js');
const U = require('../../lib/updatelog13');
const { query } = require('../../db');

const LAUNCH_DAYS = 7;

module.exports = {
  components: {
    rel13: async (interaction, [action]) => {
      const owners = await require('./showroom').ownerIds(interaction.client).catch(() => []);
      if (!owners.includes(interaction.user.id)) return interaction.reply({ content: '🛑 **Only Airi\'s owner can do that**', flags: MessageFlags.Ephemeral });
      if (action === 'later') return interaction.update({ content: '🌍 **The v1.3 Update Log waits** · type `airi preview v1.3` in any server for it again', components: [] });
      if (action === 'send') {
        const first = (await query("INSERT INTO bot_state (key, value) VALUES ('release_1_3_sent', '{}') ON CONFLICT (key) DO NOTHING RETURNING key")).rowCount;
        if (!first) return interaction.update({ content: '🌍 **The v1.3 Update Log already went out**', components: [] });
        await interaction.update({ content: '📣 **Sending the v1.3 Update Log…**\n-# slowly, one café at a time (Discord limits) · I\'ll tell you when it\'s done', components: [] });
        const r = await U.sendAll(interaction.client);
        return interaction.followUp({ content: `🎉 **The v1.3 Update Log went to ${r.sent} café${r.sent === 1 ? '' : 's'}**${r.failed ? ` · ${r.failed} couldn't be reached (no channel or no permission)` : ''}` }).catch(() => {});
      }
      return interaction.deferUpdate();
    },
  },
  setup(client) {
    client.once('ready', () => setTimeout(async () => {
      try {
        await query("INSERT INTO bot_state (key, value) VALUES ('launch_1_3', $1) ON CONFLICT (key) DO NOTHING", [JSON.stringify({ at: Date.now() })]);
        const l = (await query("SELECT value FROM bot_state WHERE key = 'launch_1_3'")).rows[0]?.value;
        require('../../lib/staffevents').setLaunch((l?.at ?? 0) + LAUNCH_DAYS * 86400e3); // v1.3 #96: double XP all launch week
        await U.dmOwner(client);
      } catch (e) { console.warn('[release13]', e.message); }
    }, 10000));
  },
  LAUNCH_DAYS,
  async launchOn() { const l = (await query("SELECT value FROM bot_state WHERE key = 'launch_1_3'")).rows[0]?.value; return Boolean(l?.at && Date.now() - l.at < LAUNCH_DAYS * 86400e3); },
  // Founding Player: everyone who plays in the first week of v1.3
  async founder(uid) {
    const l = (await query("SELECT value FROM bot_state WHERE key = 'launch_1_3'")).rows[0]?.value;
    if (l?.at && Date.now() - l.at < LAUNCH_DAYS * 86400e3) await require('../../lib/achieve').award(uid, 'founder').catch(() => {});
  },
};
