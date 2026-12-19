// /trivia: a multiple-choice question (Open Trivia DB). 30 seconds, streaks, a small reward for right answers.
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { card } = require('../../lib/ui');
const { colors } = require('../../config');
const { getJSON } = require('../../lib/http');
const games = require('../../lib/games');

const CATS = { any: 0, general: 9, books: 10, movies: 11, music: 12, tv: 14, games: 15, science: 17, computers: 18, sports: 21, geography: 22, history: 23, animals: 27 };
const MULT = { easy: 0.7, medium: 1, hard: 1.5 };
const LIMIT_MS = 30_000;
const open = new Map(); // message id -> { owner, answers, correct, at, cat, diff }

async function fetchQuestion(cat, diff) {
  const url = `https://opentdb.com/api.php?amount=1&type=multiple&encode=url3986${CATS[cat] ? `&category=${CATS[cat]}` : ''}${diff !== 'any' ? `&difficulty=${diff}` : ''}`;
  const r = await getJSON(url, { ms: 5000 });
  const q = r.results?.[0];
  if (!q) throw new Error('no question');
  const dec = decodeURIComponent;
  const answers = [...q.incorrect_answers.map(dec), dec(q.correct_answer)].sort(() => Math.random() - 0.5);
  return { text: dec(q.question), category: dec(q.category), difficulty: q.difficulty, answers, correct: answers.indexOf(dec(q.correct_answer)) };
}

const LETTERS = ['🇦', '🇧', '🇨', '🇩'];
function view(q, owner, cat, diff, result) {
  const e = card(result ? (result.right ? 0x6f9a5b : 0xc0504d) : colors.main)
    .setAuthor({ name: `🧠 Trivia · ${q.category} · ${q.difficulty}` })
    .setDescription([`**${q.text}**`, '', ...q.answers.map((a, i) => `${LETTERS[i]} ${a}`), result ? `\n${result.text}` : `\n-# <@${owner}>, you have 30 seconds!`].join('\n'));
  const row = new ActionRowBuilder().addComponents(q.answers.map((a, i) => {
    const b = new ButtonBuilder().setCustomId(`trivia:a:${i}`).setEmoji(LETTERS[i]).setStyle(ButtonStyle.Secondary);
    if (result) {
      b.setDisabled(true);
      if (i === q.correct) b.setStyle(ButtonStyle.Success); else if (i === result.picked) b.setStyle(ButtonStyle.Danger);
    }
    return b;
  }));
  const rows = [row];
  if (result) rows.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`trivia:next:${cat}:${diff}`).setLabel('Next question').setEmoji('🧠').setStyle(ButtonStyle.Primary)));
  return { embeds: [e], components: rows, allowedMentions: { parse: [] } };
}

async function ask(interaction, cat, diff, edit) {
  let q;
  try { q = await fetchQuestion(cat, diff); } catch { return interaction.editReply({ content: '🧠 The trivia shelf is empty right now. Try again in a moment!', embeds: [], components: [] }); }
  const msg = await interaction.editReply(view(q, interaction.user.id, cat, diff));
  open.set(msg.id, { owner: interaction.user.id, q, at: Date.now(), cat, diff });
  return msg;
}
setInterval(() => { for (const [k, v] of open) if (Date.now() - v.at > 10 * 60e3) open.delete(k); }, 5 * 60e3).unref();

module.exports = {
  data: new SlashCommandBuilder()
    .setName('trivia')
    .setDescription('A trivia question: answer in 30 seconds to keep your streak 🧠')
    .setDMPermission(false)
    .addStringOption((o) => o.setName('category').setDescription('Topic (any if empty)')
      .addChoices(...Object.keys(CATS).map((k) => ({ name: k[0].toUpperCase() + k.slice(1), value: k }))))
    .addStringOption((o) => o.setName('difficulty').setDescription('Harder = bigger reward')
      .addChoices({ name: 'Easy', value: 'easy' }, { name: 'Medium', value: 'medium' }, { name: 'Hard', value: 'hard' }, { name: 'Any', value: 'any' })),

  async execute(interaction) {
    await interaction.deferReply();
    return ask(interaction, interaction.options.getString('category') ?? 'any', interaction.options.getString('difficulty') ?? 'any');
  },

  components: {
    trivia: async (interaction, [action, a, b]) => {
      if (action === 'next') {
        await interaction.deferReply();
        return ask(interaction, a, b);
      }
      const s = open.get(interaction.message.id);
      if (!s) return interaction.reply({ content: '⌛ This question is closed. Start a new one with **/trivia**!', flags: MessageFlags.Ephemeral });
      if (interaction.user.id !== s.owner) return interaction.reply({ content: 'This question is someone else\'s. Get your own with **/trivia**!', flags: MessageFlags.Ephemeral });
      open.delete(interaction.message.id);
      const picked = Number(a);
      const late = Date.now() - s.at > LIMIT_MS;
      const right = !late && picked === s.q.correct;
      const st = await games.played(interaction.guildId, s.owner, 'trivia', right);
      let text;
      if (right) {
        const got = await games.reward(interaction.client, interaction.guildId, s.owner, { mult: MULT[s.q.difficulty] ?? 1 });
        text = `✅ **Correct!** Streak **${st.streak}**${st.streak === st.best && st.best > 1 ? ' (your best!)' : ''}${got ? ` · +${got} credits` : ''}`;
      } else {
        text = `${late ? '⌛ **Too slow!**' : '❌ **Not quite.**'} It was **${s.q.answers[s.q.correct]}**. Streak back to 0 (best ${st.best}).`;
      }
      return interaction.update(view(s.q, s.owner, s.cat, s.diff, { right, picked, text }));
    },
  },
};
module.exports.fetchQuestion = fetchQuestion;
