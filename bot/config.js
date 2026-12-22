// Everything Airi looks like lives here, so the style stays the same everywhere.
module.exports = {
  version: 'v1.3.2',
  news: 'v1.3.2: the café radio has a cozy new panel, real rain, fire and café sounds and 38 lo-fi tracks, and every drink and sweet has its own pixel emoji. See /help → What\'s new.',
  // v1.2 (shown where v1.2 is on: the test servers until it's released)
  news12: 'The Café Road: 300 levels climbed together, a town to build, errands and roles for everyone, and baristas behind the counter in the Activity. See /help → What\'s new.',
  supportUrl: 'https://discord.gg/H4h7S6w3uA', // Airi | Cafe, the only invite to use everywhere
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
    // Café pets (pixel emoji in the support server, drawn in tools/banners/pets.py)
    pets: {
      gingercat: '<:ginger_cat:1579964053621710948>',
      blackcat: '<:midnight_cat:1579964108693049505>',
      corgi: '<:corgi:1579964182604943361>',
      shiba: '<:shiba:1579964384636043415>',
      bunny: '<:bunny:1579964290876702901>',
      hamster: '<:h4mster:1579964227807088782>',
      redpanda: '<:red_panda:1579964252469334077>',
      hedgehog: '<:h3dgehog:1579964273650831471>',
      duckling: '<:duckling:1579964210102931666>',
    },
  },
  // The main HQ (/hq): Airi | Cafe since December 2026 (it was Late Night Lattes, 1032306365026287666, before that)
  supportGuildId: '1581814046334918830',
  // v1.3.2: Airi's home, "Airi | Cafe": she's part of the staff there (lib/airihome.js). HOME_GUILD_ID in Render overrides it.
  homeGuildId: '1581814046334918830',
  homeChannels: { chat: '1581815181829214382' }, // fixed channels there ("airi home set …" can still change them)
  // Besides the bot owner, these people can use the /dev test tools (Airi Dev only)
  devUsers: ['1579949700725866597', '468399576097751042'],
  // Where /rate notes arrive (a channel in the support server). FEEDBACK_CHANNEL_ID in Render overrides it.
  feedbackChannelId: '1579192910560239656',
};
