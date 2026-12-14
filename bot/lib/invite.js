// The "Add Airi" invite link and button, shared by /about, /help and the picture cards.
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

const inviteUrl = (client) => `https://discord.com/oauth2/authorize?client_id=${client.user.id}&permissions=${require('./register').INVITE_PERMISSIONS}&scope=bot+applications.commands`;
const inviteButton = (client, label = 'Add Airi to your server') => new ButtonBuilder().setLabel(label).setEmoji('💌').setStyle(ButtonStyle.Link).setURL(inviteUrl(client));
const inviteRow = (client, label) => new ActionRowBuilder().addComponents(inviteButton(client, label));

module.exports = { inviteUrl, inviteButton, inviteRow };
