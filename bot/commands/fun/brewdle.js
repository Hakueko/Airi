// /brewdle: a daily Wordle with café words. One word a day per server, 6 guesses.
// Your board is private; when you finish, the channel sees only your coloured squares (no letters, no spoilers).
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { query } = require('../../db');
const games = require('../../lib/games');

const WORDS = ['LATTE', 'MOCHA', 'CREMA', 'BEANS', 'BREWS', 'ROAST', 'CREAM', 'SCONE', 'DONUT', 'HONEY', 'BAGEL', 'SYRUP', 'GLAZE', 'TOAST',
  'DECAF', 'SPOON', 'BLEND', 'GRIND', 'STEAM', 'SUGAR', 'BERRY', 'LEMON', 'MANGO', 'PEACH', 'SWEET', 'SPICE', 'FLOUR', 'WHISK', 'APRON', 'BAKER',
  'CRUST', 'CANDY', 'COCOA', 'FUDGE', 'TORTE', 'TARTS', 'CRUMB', 'DOUGH', 'JUICE', 'CUPPA', 'FRESH', 'FOAMY', 'GRAIN', 'WAFER', 'CRISP', 'CREPE',
  'PECAN', 'MAPLE', 'ICING', 'CHEWY', 'MINTY', 'MALTS', 'BROWN', 'CHILL', 'TABLE', 'CHAIR', 'MENUS', 'BUNNY', 'TEPID'];
const TRIES = 6;

const today = () => new Date().toISOString().slice(0, 10);
function wordFor(guildId, day) {
  let h = 2166136261;
  for (const ch of `${guildId}:${day}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return WORDS[h % WORDS.length];
}

// 🟩 right place, 🟨 in the word, ⬛ not in it (letters counted properly for doubles)
function score(guess, word) {
  const res = Array(5).fill('⬛'); const left = {};
  for (let i = 0; i < 5; i++) { if (guess[i] === word[i]) res[i] = '🟩'; else left[word[i]] = (left[word[i]] ?? 0) + 1; }
  for (let i = 0; i < 5; i++) if (res[i] !== '🟩' && left[guess[i]] > 0) { res[i] = '🟨'; left[guess[i]] -= 1; }
  return res;
}

function board(guesses, word, showLetters = true) {
  const lines = guesses.map((g) => `${score(g, word).join('')}${showLetters ? `  \`${g.split('').join(' ')}\`` : ''}`);
  for (let i = guesses.length; i < TRIES && showLetters; i++) lines.push('⬜⬜⬜⬜⬜');
  return lines.join('\n');
}
// letters you've learned something about
function keyboard(guesses, word) {
  const state = {};
  for (const g of guesses) score(g, word).forEach((s, i) => {
    const l = g[i]; const rank = { '🟩': 3, '🟨': 2, '⬛': 1 }[s];
    if (!state[l] || rank > state[l]) state[l] = rank;
  });
  const out = (r) => Object.keys(state).filter((l) => state[l] === r).sort().join(' ') || '–';
  return `🟩 ${out(3)}   🟨 ${out(2)}   ⬛ ${out(1)}`;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('brewdle')
    .setDescription('Today\'s café word: guess it in 6 tries ☕')
    .setDMPermission(false)
    .addSubcommand((s) => s.setName('guess').setDescription('Guess today\'s 5-letter café word')
      .addStringOption((o) => o.setName('word').setDescription('5 letters').setRequired(true).setMinLength(5).setMaxLength(5)))
    .addSubcommand((s) => s.setName('board').setDescription('See your board for today')),

  async execute(interaction) {
    const gid = interaction.guildId; const uid = interaction.user.id; const day = today();
    const word = wordFor(gid, day);
    const row = (await query('SELECT guesses, solved FROM brewdle WHERE guild_id = $1 AND day = $2 AND user_id = $3', [gid, day, uid])).rows[0] ?? { guesses: [], solved: false };
    const done = row.solved || row.guesses.length >= TRIES;
    const header = `☕ **Brewdle** · ${day}`;
    if (interaction.options.getSubcommand() === 'board' || done) {
      const end = row.solved ? '🎉 You brewed it! New word tomorrow.' : done ? `☕ Out of tries. The word was **${word}**. New word tomorrow!` : `${TRIES - row.guesses.length} tries left · **/brewdle guess**`;
      return interaction.reply({ content: [header, board(row.guesses, word), row.guesses.length ? keyboard(row.guesses, word) : '', end].filter(Boolean).join('\n'), flags: MessageFlags.Ephemeral });
    }
    const guess = interaction.options.getString('word').toUpperCase();
    if (!/^[A-Z]{5}$/.test(guess)) return interaction.reply({ content: '☕ Only 5 letters (A to Z), please!', flags: MessageFlags.Ephemeral });
    if (row.guesses.includes(guess)) return interaction.reply({ content: `You already tried **${guess}**!`, flags: MessageFlags.Ephemeral });
    const guesses = [...row.guesses, guess];
    const solved = guess === word;
    await query(`INSERT INTO brewdle (guild_id, day, user_id, guesses, solved) VALUES ($1, $2, $3, $4, $5)
                 ON CONFLICT (guild_id, day, user_id) DO UPDATE SET guesses = $4, solved = $5`, [gid, day, uid, guesses, solved]);
    const finished = solved || guesses.length >= TRIES;
    let end = `${TRIES - guesses.length} tr${TRIES - guesses.length === 1 ? 'y' : 'ies'} left`;
    if (finished) {
      const st = await games.played(gid, uid, 'brewdle', solved);
      if (solved) {
        const got = await games.reward(interaction.client, gid, uid, { mult: 1 + (TRIES - guesses.length) * 0.25 });
        end = `🎉 **You brewed it in ${guesses.length}/${TRIES}!**${got ? ` +${got} credits` : ''} · solved ${st.won} time${st.won === 1 ? '' : 's'}`;
      } else end = `☕ Out of tries. The word was **${word}**. New word tomorrow!`;
      // share the squares (not the letters) in the channel
      await interaction.channel?.send({
        content: `☕ **${interaction.member.displayName}** ${solved ? `brewed today's Brewdle in **${guesses.length}/${TRIES}**` : 'didn\'t get today\'s Brewdle'}\n${board(guesses, word, false)}\n-# Play with **/brewdle guess**`,
        allowedMentions: { parse: [] },
      }).catch(() => {});
    }
    return interaction.reply({ content: [header, board(guesses, word), keyboard(guesses, word), end].join('\n'), flags: MessageFlags.Ephemeral });
  },
};

module.exports.score = score;
module.exports.wordFor = wordFor;
