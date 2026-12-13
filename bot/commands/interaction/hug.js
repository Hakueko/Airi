// /hug (also handles every interaction button: act:*)
const interact = require('../../lib/interact');

module.exports = { ...interact.command('hug', 'Give someone a warm hug 🤗'), components: { act: interact.onButton } };
