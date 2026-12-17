// New servers: the welcome post with "Set up for me", the DMs, the one reminder, and the
// one-click button on every "the café isn't open yet" reply. The work is in lib/onboard.js.
const O = require('../../lib/onboard');
const scheduler = require('../../lib/scheduler');

module.exports = {
  components: {
    onboard: (interaction, [action]) => O.onButton(interaction, action),
  },
  setup(client) {
    client.on('guildCreate', (guild) => O.onJoin(guild).catch((e) => console.warn('[onboard]', e.message)));
    scheduler.on('onboard.remind', O.remind);
    require('../../lib/plain').addHook(O.closedHook);
  },
};
