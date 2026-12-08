// Everything Airi looks like lives here, so the style stays the same everywhere.
module.exports = {
  version: 'v0.2',
  news: 'Airi moved to a brand-new engine: real timers, faster replies and more to come!',
  supportUrl: 'https://discord.gg/rcY7UmDMjG',
  colors: {
    main: 0xc7b299,
    dark: 0xa78a73,
    pet: 0x825f48,
    truth: 0x6f9a5b,
    dare: 0xc0504d,
    gold: 0xe6b450,
  },
  emoji: {
    arrow: '<:arrowright:1235254117618684064>',
    coins: '<:coinss:1234785457968250910>',
    coffee: '<:coffeee:1133056748022927441>',
    star: '<:Star:1229485498565918852>',
    ping: '<:Anya_Tired:1114588031568056481>',
    response: '<:card:1114889702324056095>',
    node: '<:Molang_coffee:1110654948431110287>',
    state: '<:moderator_orange:1114889364992966686>',
    online: '<:status:1130147786118139995>',
    version: '<:antilinkcode:1135560963513385072>',
    mail: '<:mail:1235254118872776785>',
    // Café pets: plain emoji until the custom pixel ones are uploaded (bot/assets/pets/emoji)
    pets: {
      gingercat: '🐱', blackcat: '🐈‍⬛', corgi: '🐶', shiba: '🐕', bunny: '🐰',
      hamster: '🐹', redpanda: '🦊', hedgehog: '🦔', duckling: '🐥',
    },
  },
  supportGuildId: '1032306365026287666',
  // Besides the bot owner, these people can use the /dev test tools (Airi Dev only)
  devUsers: ['1579949700725866597'],
  // Where /rate notes arrive (a channel in the support server). FEEDBACK_CHANNEL_ID in Render overrides it.
  feedbackChannelId: '1579192910560239656',
};
