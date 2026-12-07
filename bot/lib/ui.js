const { EmbedBuilder } = require('discord.js');
const { colors } = require('../config');

// A café-styled embed with the main colour already set.
const card = (color = colors.main) => new EmbedBuilder().setColor(color);

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// 10-block bar: 🟫🟫🟫⬜⬜⬜⬜⬜⬜⬜
function bar(part, total, size = 10) {
  const filled = total > 0 ? Math.round((part / total) * size) : 0;
  return '🟫'.repeat(filled) + '⬜'.repeat(size - filled);
}

module.exports = { card, plural, bar };
