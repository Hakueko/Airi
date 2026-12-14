// /paranoia: Airi whispers a question to someone. They answer with a name, out loud.
// Then a coin flip decides whether everyone gets to know what the question was.
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, UserSelectMenuBuilder, MessageFlags } = require('discord.js');
const games = require('../../lib/games');

const open = new Map(); // game id -> { asker, target, q, channelId, messageId, at }
setInterval(() => { for (const [k, g] of open) if (Date.now() - g.at > 30 * 60e3) open.delete(k); }, 5 * 60e3).unref();
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

async function round(channel, asker, target, edit) {
  const id = newId();
  const g = { asker, target, q: await games.question('paranoia'), channelId: channel.id, at: Date.now() };
  const payload = {
    content: `🤫 <@${target}>, Airi just whispered a question to you…\n-# Read it, then answer with someone's name. A coin flip decides if everyone gets to see the question.`,
    components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`para:read:${id}`).setLabel('Read my question').setEmoji('👂').setStyle(ButtonStyle.Primary))],
    allowedMentions: { users: [target] },
  };
  const msg = edit ? await edit(payload) : await channel.send(payload);
  g.messageId = msg.id; open.set(id, g);
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('paranoia')
    .setDescription('Airi whispers a question to someone; they answer with a name. Will the question be revealed? 🤫')
    .addUserOption((o) => o.setName('player').setDescription('Who gets the question').setRequired(true)),

  async execute(interaction) {
    const t = interaction.options.getUser('player');
    if (t.bot || t.id === interaction.user.id) return interaction.reply({ content: 'Pick someone else (not a bot, not yourself) 🤫', flags: MessageFlags.Ephemeral });
    await interaction.deferReply();
    await round(interaction.channel, interaction.user.id, t.id, (p) => interaction.editReply(p));
  },

  components: {
    async para(interaction, [action, id]) {
      const g = open.get(id);
      if (!g) return interaction.reply({ content: 'This round is over. Start a new one with /paranoia 🤫', flags: MessageFlags.Ephemeral });
      if (action === 'read' || action === 'pick') {
        if (interaction.user.id !== g.target) return interaction.reply({ content: 'Shh, this question is only for them 🤫', flags: MessageFlags.Ephemeral });
      }
      if (action === 'read') {
        return interaction.reply({
          content: `🤫 **${g.q}**\n-# Pick your answer below. Everyone will see the name, not the question (unless the coin says so).`,
          components: [new ActionRowBuilder().addComponents(new UserSelectMenuBuilder().setCustomId(`para:pick:${id}`).setPlaceholder('Who is it?'))],
          flags: MessageFlags.Ephemeral,
        });
      }
      if (action === 'pick') {
        const picked = interaction.values[0];
        open.delete(id);
        await interaction.update({ content: `🤫 You answered <@${picked}>. Flipping the coin…`, components: [], allowedMentions: { parse: [] } });
        const reveal = Math.random() < 0.5;
        const ch = await interaction.client.channels.fetch(g.channelId).catch(() => null);
        const msg = await ch?.messages.fetch(g.messageId).catch(() => null);
        const next = new ActionRowBuilder().addComponents(new UserSelectMenuBuilder().setCustomId(`para:next:${id}`).setPlaceholder('Your turn: whisper to someone…'));
        open.set(`next:${id}`, { ...g, at: Date.now() });
        return msg?.edit({
          content: [`🤫 <@${g.target}> answered… **<@${picked}>**!`,
            reveal ? `🪙 **Heads!** The question was: *${g.q}*` : '🪙 **Tails.** The question stays a secret forever…',
            `-# <@${g.target}>, pick who gets the next question.`].join('\n'),
          components: [next], allowedMentions: { users: [picked] },
        });
      }
      return null;
    },
  },
};

// the "next player" menu uses its own key, so it's handled here
const base = module.exports.components.para;
module.exports.components.para = async (interaction, args) => {
  if (args[0] !== 'next') return base(interaction, args);
  const g = open.get(`next:${args[1]}`);
  if (!g) return interaction.reply({ content: 'This round is over. Start a new one with /paranoia 🤫', flags: MessageFlags.Ephemeral });
  if (interaction.user.id !== g.target) return interaction.reply({ content: `It's <@${g.target}>'s turn to pick 🤫`, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
  const t = interaction.values[0];
  const member = await interaction.guild.members.fetch(t).catch(() => null);
  if (!member || member.user.bot || t === interaction.user.id) return interaction.reply({ content: 'Pick someone else (not a bot, not yourself) 🤫', flags: MessageFlags.Ephemeral });
  open.delete(`next:${args[1]}`);
  await interaction.update({ components: [] });
  return round(interaction.channel, interaction.user.id, t);
};
