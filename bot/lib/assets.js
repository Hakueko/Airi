const path = require('node:path');
const { AttachmentBuilder } = require('discord.js');

// Pixel art that ships with the bot (bot/assets). In embeds use attachment://<file name>
const file = (rel) => new AttachmentBuilder(path.join(__dirname, '..', 'assets', rel), { name: path.basename(rel) });

module.exports = { file };
