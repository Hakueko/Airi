const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { card } = require('../../lib/ui');
const { getJSON } = require('../../lib/http');

const JOKES = 'https://v2.jokeapi.dev/joke/Misc,Pun,Spooky,Christmas?safe-mode&blacklistFlags=nsfw,religious,political,racist,sexist,explicit';
const FACTS = 'https://uselessfacts.jsph.pl/api/v2/facts/random?language=en';

async function joke() {
  const j = await getJSON(JOKES);
  return j.type === 'twopart' ? `${j.setup}\n\n||${j.delivery}||` : j.joke;
}

async function fact() {
  const f = await getJSON(FACTS);
  return f.text;
}

async function build(kind, user) {
  if (kind === 'surprise') kind = Math.random() < 0.5 ? 'joke' : 'fact';
  const text = kind === 'joke' ? await joke() : await fact();
  const embed = card()
    .setAuthor({ name: kind === 'joke' ? '😂 A joke from the café' : '💡 Did you know?' })
    .setDescription(text)
    .setFooter({ text: `Brewed for ${user.username}` });
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('random:joke').setLabel('Another joke').setEmoji('😂').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('random:fact').setLabel('Another fact').setEmoji('💡').setStyle(ButtonStyle.Secondary),
  );
  return { embeds: [embed], components: [row] };
}

const sorry = { content: "☕ The joke and fact shelf is empty right now. Try again in a moment!" };

module.exports = {
  data: new SlashCommandBuilder()
    .setName('random')
    .setDescription('A random joke or fun fact to brighten your day ✨')
    .addStringOption((o) => o.setName('type').setDescription('What would you like?').addChoices(
      { name: 'Joke', value: 'joke' },
      { name: 'Fact', value: 'fact' },
      { name: 'Surprise me', value: 'surprise' },
    )),
  async execute(interaction) {
    await interaction.deferReply();
    const kind = interaction.options.getString('type') ?? 'surprise';
    await interaction.editReply(await build(kind, interaction.user).catch(() => sorry));
  },
  components: {
    // A fresh card each time, and the old one loses its buttons
    random: async (interaction, [kind]) => {
      await interaction.deferUpdate();
      await interaction.editReply({ components: [] });
      await interaction.followUp(await build(kind, interaction.user).catch(() => sorry));
    },
  },
};
