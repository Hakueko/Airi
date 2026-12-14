// /memory: flip two cards at a time and find all 8 pairs of café treats. Fewer moves = bigger reward.
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const games = require('../../lib/games');

const TREATS = ['☕', '🍵', '🧁', '🥐', '🍪', '🍩', '🧇', '🥞', '🍰', '🫖', '🍫', '🥯'];
const BACK = '🟫';
const open = new Map(); // message id -> game
setInterval(() => { for (const [k, g] of open) if (Date.now() - g.at > 20 * 60e3) open.delete(k); }, 5 * 60e3).unref();

function newGame(owner) {
  const pick = [...TREATS].sort(() => Math.random() - 0.5).slice(0, 8);
  return { owner, cards: [...pick, ...pick].sort(() => Math.random() - 0.5), found: [], up: [], moves: 0, at: Date.now() };
}

function board(g, done) {
  const rows = [];
  for (let r = 0; r < 4; r++) {
    rows.push(new ActionRowBuilder().addComponents([0, 1, 2, 3].map((c) => {
      const i = r * 4 + c; const isFound = g.found.includes(i); const isUp = g.up.includes(i);
      const miss = g.up.length === 2 && isUp && g.cards[g.up[0]] !== g.cards[g.up[1]];
      return new ButtonBuilder().setCustomId(`mem:f:${i}`).setEmoji(isFound || isUp || done ? g.cards[i] : BACK)
        .setStyle(isFound ? ButtonStyle.Success : miss ? ButtonStyle.Danger : isUp ? ButtonStyle.Primary : ButtonStyle.Secondary)
        .setDisabled(done || isFound);
    })));
  }
  rows.push(new ActionRowBuilder().addComponents(done
    ? new ButtonBuilder().setCustomId('mem:new').setLabel('Play again').setEmoji('🃏').setStyle(ButtonStyle.Primary)
    : new ButtonBuilder().setCustomId('mem:stop').setLabel('Give up').setStyle(ButtonStyle.Secondary)));
  return rows;
}

const line = (g, extra = '') => `🃏 **Memory** · <@${g.owner}> · moves **${g.moves}** · pairs **${g.found.length / 2}/8**${extra ? `\n${extra}` : ''}`;

module.exports = {
  data: new SlashCommandBuilder().setName('memory').setDescription('Find all 8 pairs of café treats in as few moves as you can 🃏'),

  async execute(interaction) {
    const g = newGame(interaction.user.id);
    const msg = await interaction.reply({ content: line(g, '-# Flip two cards at a time. Under 14 moves is a great score!'), components: board(g), allowedMentions: { parse: [] }, fetchReply: true });
    open.set(msg.id, g);
  },

  _open: open,
  components: {
    async mem(interaction, [action, arg]) {
      if (action === 'new') {
        const g = newGame(interaction.user.id); open.set(interaction.message.id, g);
        return interaction.update({ content: line(g, '-# Flip two cards at a time.'), components: board(g), allowedMentions: { parse: [] } });
      }
      const g = open.get(interaction.message.id);
      if (!g) return interaction.reply({ content: 'This game ended. Start a new one with /memory 🃏', flags: MessageFlags.Ephemeral });
      if (interaction.user.id !== g.owner) return interaction.reply({ content: 'These are someone else\'s cards! Start your own with /memory 🃏', flags: MessageFlags.Ephemeral });
      g.at = Date.now();
      if (action === 'stop') {
        open.delete(interaction.message.id);
        await games.played(interaction.guildId, g.owner, 'memory', false);
        return interaction.update({ content: line(g, '☕ Maybe next time!'), components: board(g, true), allowedMentions: { parse: [] } });
      }
      const i = Number(arg);
      if (g.up.length === 2) g.up = []; // the last two didn't match: turn them back over first
      if (g.found.includes(i) || g.up.includes(i)) return interaction.deferUpdate();
      g.up.push(i);
      if (g.up.length === 2) {
        g.moves += 1;
        if (g.cards[g.up[0]] === g.cards[g.up[1]]) { g.found.push(...g.up); g.up = []; }
      }
      if (g.found.length === 16) {
        open.delete(interaction.message.id);
        await interaction.deferUpdate();
        await games.played(interaction.guildId, g.owner, 'memory', true);
        const mult = g.moves <= 12 ? 1.6 : g.moves <= 16 ? 1.2 : g.moves <= 22 ? 1 : 0.6;
        const got = await games.reward(interaction.client, interaction.guildId, g.owner, { mult });
        return interaction.editReply({ content: line(g, `🎉 All pairs in **${g.moves}** moves!${got ? ` +${got} credits` : ''}`), components: board(g, true), allowedMentions: { parse: [] } });
      }
      return interaction.update({ content: line(g), components: board(g), allowedMentions: { parse: [] } });
    },
  },
};
