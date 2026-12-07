const path = require('node:path');
const { AttachmentBuilder } = require('discord.js');

// Pixel art that ships with the bot (bot/assets). Use in embeds as attachment://<name>
const file = (name) => new AttachmentBuilder(path.join(__dirname, '..', 'assets', name), { name });

module.exports = { file };
