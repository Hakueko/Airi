// A two-choice vote message (/wyr, /nhie): the café picture plus ☕ buttons. Shared by both commands.
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { query } = require('../db');
const { voteCard } = require('./votecard');
const votes = require('./votes');

const KINDS = {
  wyr: { title: 'Would you rather…', labels: ['A', 'B'], buttons: [['A', '☕'], ['B', '☕']] },
  nhie: { title: 'Never have I ever…', labels: ['I have', 'I haven\'t'], buttons: [['I have', '🙋'], ['I haven\'t', '🙅']] },
};

// What the board shows, and the plain-text fallback
async function render(kind, poll, counts) {
  const K = KINDS[kind];
  const pic = await voteCard({ title: K.title, a: poll.a ?? poll.question, b: poll.b, counts, labels: K.labels });
  const total = counts[0] + counts[1];
  const row = new ActionRowBuilder().addComponents(
    ...K.buttons.map(([label, emoji], i) => new ButtonBuilder().setCustomId(`${kind}:v:${i}`).setLabel(label).setEmoji(emoji).setStyle(ButtonStyle.Secondary)),
    new ButtonBuilder().setCustomId(`${kind}:next:${poll.rating}`).setEmoji('🔄').setStyle(ButtonStyle.Secondary));
  if (pic) return { content: '', embeds: [], files: [pic], attachments: [], components: [row] };
  const pct = (n) => (total ? Math.round(n / total * 100) : 0);
  const text = poll.b ? `**A** ${poll.a} · ${pct(counts[0])}%\n**B** ${poll.b} · ${pct(counts[1])}%` : `**${poll.question}**\n🙋 ${counts[0]} · 🙅 ${counts[1]}`;
  return { content: `☕ **${K.title}**\n${text}`, embeds: [], components: [row] };
}

// Post a new question (as a reply or a fresh follow-up) and remember it
async function post(interaction, kind, poll) {
  const msg = await interaction.editReply(await render(kind, poll, [0, 0]));
  await query('INSERT INTO vote_polls (message_id, kind, question, a, b, rating) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING',
    [msg.id, kind, poll.question, poll.a ?? null, poll.b ?? null, poll.rating]);
}

async function onVote(interaction, kind, choice) {
  const poll = (await query('SELECT * FROM vote_polls WHERE message_id = $1', [interaction.message.id])).rows[0];
  if (!poll) return interaction.reply({ content: '⌛ This question is too old. Try a new one!', flags: MessageFlags.Ephemeral });
  await interaction.deferUpdate();
  const counts = await votes.vote(interaction.message.id, interaction.user.id, choice);
  await interaction.editReply(await render(kind, poll, counts));
  return interaction.followUp({ content: `☕ Your vote: **${KINDS[kind].labels[choice]}** (press the other one to change it)`, flags: MessageFlags.Ephemeral });
}

module.exports = { KINDS, render, post, onVote };
