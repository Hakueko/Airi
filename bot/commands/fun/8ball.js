// /8ball: a coffee cup fortune. Airi swirls your cup and reads the grounds.
const { SlashCommandBuilder } = require('discord.js');
const { card } = require('../../lib/ui');
const { colors } = require('../../config');

const YES = ['The grounds say **yes**, clear as morning.', 'A little heart in the foam: **yes!**', '**Definitely.** Even the steam agrees.', 'The crema swirls up: **it will happen.**', '**Yes**, with extra sprinkles.'];
const MAYBE = ['The grounds are cloudy. **Ask again after a refill.**', 'Hmm, **maybe**. The cup needs to settle.', 'The swirl points both ways. **Not sure yet.**', '**Too early to tell.** Have a croissant and wait.'];
const NO = ['The grounds say **no**, sorry friend.', 'A sad little drip: **not likely.**', '**No.** But the cookies are still warm.', 'The foam frowns: **better not.**', '**Don\'t count on it.** Count on coffee instead.'];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('8ball')
    .setDescription('Ask a question: Airi reads the answer in your coffee grounds 🔮')
    .addStringOption((o) => o.setName('question').setDescription('Your yes-or-no question').setRequired(true).setMaxLength(200)),

  async execute(interaction) {
    const q = interaction.options.getString('question');
    const r = Math.random();
    const pool = r < 0.45 ? YES : r < 0.7 ? MAYBE : NO;
    const answer = pool[Math.floor(Math.random() * pool.length)];
    return interaction.reply({
      embeds: [card(colors.main).setAuthor({ name: '🔮 Coffee cup fortune' })
        .setDescription(`> ${q.replace(/\n/g, ' ')}\n\n☕ *Airi swirls your cup three times and peeks inside…*\n\n${answer}`)
        .setFooter({ text: `Read for ${interaction.member?.displayName ?? interaction.user.username}` })],
      allowedMentions: { parse: [] },
    });
  },
};
