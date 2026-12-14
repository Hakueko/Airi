// /hangman, café style ("Last sip"): guess the word before your coffee runs out. Every wrong letter is a sip.
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, MessageFlags } = require('discord.js');
const { boardCard, seasonal } = require('../../lib/boardcard');
const { mug } = require('../../lib/votecard');
const games = require('../../lib/games');

const SIPS = 6;
const WORDS = {
  drink: ['CAPPUCCINO', 'ESPRESSO', 'MACCHIATO', 'AMERICANO', 'MOCHA', 'LATTE', 'CORTADO', 'AFFOGATO', 'MATCHA', 'CHAI', 'COCOA', 'FRAPPE', 'LEMONADE', 'SMOOTHIE', 'MILKSHAKE', 'EARL GREY', 'HOT CHOCOLATE', 'COLD BREW', 'FLAT WHITE', 'CHAMOMILE'],
  sweet: ['CROISSANT', 'MUFFIN', 'CUPCAKE', 'BROWNIE', 'CHEESECAKE', 'MACARON', 'TIRAMISU', 'CINNAMON ROLL', 'DONUT', 'WAFFLE', 'PANCAKE', 'SCONE', 'COOKIE', 'BISCOTTI', 'ECLAIR', 'CANNOLI', 'GINGERBREAD', 'STRUDEL', 'PRETZEL', 'BAGEL'],
  café: ['BARISTA', 'GRINDER', 'STEAMER', 'PORTAFILTER', 'SAUCER', 'TEAPOT', 'KETTLE', 'COUNTER', 'APRON', 'MENU', 'TIP JAR', 'CHALKBOARD', 'WHIPPED CREAM', 'SUGAR CUBE', 'FRENCH PRESS', 'COFFEE BEAN', 'LATTE ART', 'TABLECLOTH', 'NAPKIN', 'RECEIPT'],
  cozy: ['BLANKET', 'FIREPLACE', 'RAINY DAY', 'CANDLE', 'BOOKSHELF', 'SWEATER', 'PILLOW', 'SLIPPERS', 'SNOWFLAKE', 'LANTERN', 'MITTENS', 'HOT WATER BOTTLE', 'CUDDLE', 'WINDOWSILL', 'PLAYLIST', 'NAP', 'SUNDAY', 'STARLIGHT', 'PUZZLE', 'JOURNAL'],
};
const open = new Map(); // message id -> game
setInterval(() => { for (const [k, g] of open) if (Date.now() - g.at > 30 * 60e3) open.delete(k); }, 5 * 60e3).unref();

function newGame(owner) {
  const kinds = Object.keys(WORDS); const kind = kinds[Math.floor(Math.random() * kinds.length)];
  const list = WORDS[kind];
  return { owner, kind, word: list[Math.floor(Math.random() * list.length)], guessed: [], wrong: [], at: Date.now() };
}
const shown = (g, all) => g.word.split('').map((c) => (c === ' ' ? ' ' : all || g.guessed.includes(c) ? c : '_')).join('');
const solved = (g) => g.word.split('').every((c) => c === ' ' || g.guessed.includes(c));

function picture(g, end) {
  return boardCard(seasonal('cards', 'vote.png'), (b) => {
    const { LEFT: L, C } = b;
    mug(b, 72, (SIPS - g.wrong.length) / SIPS, 'rgb(214, 170, 120)', `${SIPS - g.wrong.length}`);
    b.center(92, 52, `${SIPS - g.wrong.length} sip${SIPS - g.wrong.length === 1 ? '' : 's'} left`, 7, C.chalk, 60);
    b.text(L, 29, `Last sip · ${g.kind}`, 9, C.warm, 154);
    const word = shown(g, end).split('').join(' ');
    const size = word.length > 26 ? 9 : word.length > 18 ? 11 : 13;
    b.text(L, 56, word, size, end && !solved(g) ? 'rgb(240, 140, 140)' : C.chalk, 160);
    b.text(L, 80, g.wrong.length ? `Wrong: ${g.wrong.join(' ')}` : 'No wrong letters yet', 8, g.wrong.length ? 'rgb(240, 160, 150)' : C.dim, 160);
    b.text(L, 108, end ? (solved(g) ? 'Solved!' : 'The cup is empty!') : 'Pick a letter below', 7, C.dim, 154);
  }, 'hangman.png');
}

function controls(g, end) {
  if (end) return [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('hang:new').setLabel('New word').setEmoji('☕').setStyle(ButtonStyle.Primary))];
  const left = (from, to) => [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].slice(from, to).filter((c) => !g.guessed.includes(c) && !g.wrong.includes(c));
  const rows = [];
  for (const [i, part] of [[0, 13], [13, 26]].entries()) {
    const letters = left(...part);
    if (!letters.length) continue;
    rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`hang:l:${i}`)
      .setPlaceholder(i ? 'Letters N to Z' : 'Letters A to M').addOptions(letters.map((c) => ({ label: c, value: c })))));
  }
  rows.push(new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('hang:word').setLabel('Guess the word').setEmoji('💡').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('hang:stop').setLabel('Give up').setStyle(ButtonStyle.Secondary)));
  return rows;
}

async function view(g, end, note = '') {
  const pic = await picture(g, end).catch(() => null);
  const text = pic ? note : [`**Last sip** · ${g.kind}`, `\`${shown(g, end).split('').join(' ')}\``, `${SIPS - g.wrong.length} sips left${g.wrong.length ? ` · wrong: ${g.wrong.join(' ')}` : ''}`, note].filter(Boolean).join('\n');
  return { content: text || null, files: pic ? [pic] : [], attachments: [], components: controls(g, end), allowedMentions: { parse: [] } };
}

async function finish(interaction, g, won, extra = '') {
  open.delete(interaction.message.id);
  await games.played(interaction.guildId, g.owner, 'hangman', won);
  const got = won ? await games.reward(interaction.client, interaction.guildId, g.owner, { mult: g.wrong.length <= 1 ? 1.5 : 1 }) : 0;
  return view(g, true, won ? `✅ **${g.word}**! ${extra}${got ? `+${got} credits` : ''}` : `☕ The word was **${g.word}**. ${extra}`);
}

module.exports = {
  data: new SlashCommandBuilder().setName('hangman').setDescription('Last sip: guess the café word before your coffee runs out ☕'),

  async execute(interaction) {
    await interaction.deferReply();
    const g = newGame(interaction.user.id);
    const msg = await interaction.editReply(await view(g, false, `<@${interaction.user.id}>, every wrong letter is a sip. ${SIPS} sips in the cup!`));
    open.set(msg.id, g);
  },

  components: {
    async hang(interaction, [action]) {
      if (action === 'new') {
        await interaction.deferUpdate();
        const g = newGame(interaction.user.id);
        await interaction.editReply(await view(g, false, `<@${interaction.user.id}>, a new word! ${SIPS} sips in the cup.`));
        return open.set(interaction.message.id, g);
      }
      const g = open.get(interaction.message.id);
      if (!g) return interaction.reply({ content: 'This game ended. Start a new one with /hangman ☕', flags: MessageFlags.Ephemeral });
      if (interaction.user.id !== g.owner) return interaction.reply({ content: 'This is someone else\'s cup! Start your own with /hangman ☕', flags: MessageFlags.Ephemeral });
      g.at = Date.now();
      if (action === 'word') {
        return interaction.showModal(new ModalBuilder().setCustomId('hang:typed').setTitle('Guess the word').addComponents(
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('w').setLabel('The word').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(30))));
      }
      await interaction.deferUpdate();
      if (action === 'stop') return interaction.editReply(await finish(interaction, g, false));
      if (action === 'typed') {
        const w = interaction.fields.getTextInputValue('w').toUpperCase().replace(/\s+/g, ' ').trim();
        if (w === g.word) { g.guessed.push(...g.word.replace(/ /g, '').split('')); return interaction.editReply(await finish(interaction, g, true, 'Guessed it in one go! ')); }
        g.wrong.push('✗');
        if (g.wrong.length >= SIPS) return interaction.editReply(await finish(interaction, g, false, `(not "${w.slice(0, 20)}")`));
        return interaction.editReply(await view(g, false, `❌ Not "${w.slice(0, 20)}". That cost a sip!`));
      }
      const c = interaction.values?.[0];
      if (!c || g.guessed.includes(c) || g.wrong.includes(c)) return null;
      if (g.word.includes(c)) g.guessed.push(c); else g.wrong.push(c);
      if (solved(g)) return interaction.editReply(await finish(interaction, g, true));
      if (g.wrong.length >= SIPS) return interaction.editReply(await finish(interaction, g, false));
      return interaction.editReply(await view(g, false, g.word.includes(c) ? `✅ **${c}** is in there!` : `☕ No **${c}**. *sip*`));
    },
  },
  WORDS,
};
