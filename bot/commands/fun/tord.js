// /tord: Truth or Dare. Solo (just you, Truth / Dare / Random buttons) or versus (a lobby, then turns).
// Versus: each player has 2 skips, the host can end the game, and every turn has a step number so old buttons can't be reused.
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, MessageFlags } = require('discord.js');
const { card } = require('../../lib/ui');
const { colors } = require('../../config');
const { question } = require('../../lib/games');

const COLOR = { truth: 0x6f9a5b, dare: 0xc0504d };
const SKIPS = 2;
const MAX_PLAYERS = 10;
const games = new Map(); // versus games by id: { host, players, turn, step, skips, rating, started, ts }

const btn = (id, label, style = ButtonStyle.Secondary, emoji) => { const b = new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style); if (emoji) b.setEmoji(emoji); return b; };
const ratingName = (r) => (r === 'pg13' ? 'PG-13' : 'PG');

function questionCard(kind, q, who, rating, footer) {
  return card(COLOR[kind]).setAuthor({ name: `${kind === 'truth' ? '💬 Truth' : '🔥 Dare'} for ${who}` }).setDescription(`**${q}**`)
    .setFooter({ text: footer ?? `Truth or Dare · ${ratingName(rating)}` });
}

// ---------------------------------------------------------------- solo
const soloRow = (uid, rating, answer) => new ActionRowBuilder().addComponents(
  ...(answer ? [btn(`tord:answer:${uid}`, 'Answer', ButtonStyle.Primary, '✏️')] : []),
  btn(`tord:solo:${uid}:${rating}:truth`, 'Truth', ButtonStyle.Success, '💬'),
  btn(`tord:solo:${uid}:${rating}:dare`, 'Dare', ButtonStyle.Danger, '🔥'),
  btn(`tord:solo:${uid}:${rating}:random`, 'Random', ButtonStyle.Secondary, '🎲'));

// ---------------------------------------------------------------- versus
const mention = (id) => `<@${id}>`;
function lobby(g, id) {
  return {
    content: '',
    embeds: [card(colors.main).setTitle('🎲 Truth or Dare · versus').setDescription([
      `Host: ${mention(g.host)} · ${ratingName(g.rating)} · ${SKIPS} skips each`,
      '',
      `**Players (${g.players.length}/${MAX_PLAYERS})**`,
      g.players.map((p, i) => `${i + 1}. ${mention(p)}`).join('\n'),
      '',
      '-# Join, then the host presses Start (2 players or more).',
    ].join('\n'))],
    components: [new ActionRowBuilder().addComponents(
      btn(`tord:join:${id}`, 'Join', ButtonStyle.Success, '🙋'), btn(`tord:leave:${id}`, 'Leave'),
      btn(`tord:start:${id}`, 'Start', ButtonStyle.Primary, '▶️'), btn(`tord:end:${id}`, 'Cancel', ButtonStyle.Danger))],
    allowedMentions: { parse: [] },
  };
}
// Whose turn, pick truth or dare
function turnPick(g, id) {
  const p = g.players[g.turn];
  return {
    content: `🎲 ${mention(p)}, it's your turn! Truth or dare?`,
    embeds: [],
    components: [new ActionRowBuilder().addComponents(
      btn(`tord:pick:${id}:${g.step}:truth`, 'Truth', ButtonStyle.Success, '💬'), btn(`tord:pick:${id}:${g.step}:dare`, 'Dare', ButtonStyle.Danger, '🔥'),
      btn(`tord:pick:${id}:${g.step}:random`, 'Random', ButtonStyle.Secondary, '🎲'), btn(`tord:end:${id}`, 'End game', ButtonStyle.Danger))],
    allowedMentions: { users: [p] },
  };
}
function turnQuestion(g, id, kind, q) {
  const p = g.players[g.turn];
  const left = SKIPS - (g.skips[p] ?? 0);
  return {
    content: '',
    embeds: [questionCard(kind, q, `player ${g.turn + 1}`, g.rating, `${ratingName(g.rating)} · ${left} skip${left === 1 ? '' : 's'} left`).setDescription(`${mention(p)}\n**${q}**`)],
    components: [new ActionRowBuilder().addComponents(
      ...(kind === 'truth' ? [btn(`tord:vans:${id}:${g.step}`, 'Answer', ButtonStyle.Primary, '✏️')] : []),
      btn(`tord:done:${id}:${g.step}`, kind === 'truth' ? 'Answered out loud' : 'Done!', ButtonStyle.Success, '✅'),
      btn(`tord:skip:${id}:${g.step}:${kind}`, `Skip (${left})`, ButtonStyle.Secondary, '⏭️'),
      btn(`tord:end:${id}`, 'End game', ButtonStyle.Danger))],
    allowedMentions: { parse: [] },
  };
}
const nextTurn = (g) => { g.turn = (g.turn + 1) % g.players.length; g.step += 1; g.ts = Date.now(); };
const pickKind = (k) => (k === 'random' ? (Math.random() < 0.5 ? 'truth' : 'dare') : k);

// old games are forgotten after 2 hours of nothing
setInterval(() => { for (const [id, g] of games) if (Date.now() - g.ts > 2 * 3600e3) games.delete(id); }, 10 * 60e3).unref();

module.exports = {
  data: new SlashCommandBuilder()
    .setName('tord')
    .setDescription('Truth or Dare: on your own, or with friends taking turns 🎲')
    .setDMPermission(false)
    .addSubcommand((s) => s.setName('solo').setDescription('Get truths and dares just for you')
      .addStringOption((o) => o.setName('rating').setDescription('How spicy (PG if empty)').addChoices({ name: 'PG', value: 'pg' }, { name: 'PG-13', value: 'pg13' })))
    .addSubcommand((s) => s.setName('versus').setDescription('Start a game with friends: join, then take turns')
      .addStringOption((o) => o.setName('rating').setDescription('How spicy (PG if empty)').addChoices({ name: 'PG', value: 'pg' }, { name: 'PG-13', value: 'pg13' }))),

  async execute(interaction) {
    const rating = interaction.options.getString('rating') ?? 'pg';
    if (interaction.options.getSubcommand() === 'solo') {
      return interaction.reply({
        embeds: [card(colors.main).setTitle('🎲 Truth or Dare').setDescription(`Pick one, ${interaction.member.displayName}!\n-# ${ratingName(rating)} questions`)],
        components: [soloRow(interaction.user.id, rating, false)],
      });
    }
    const id = interaction.id.slice(-10);
    const g = { host: interaction.user.id, players: [interaction.user.id], turn: 0, step: 0, skips: {}, rating, started: false, ts: Date.now() };
    games.set(id, g);
    return interaction.reply(lobby(g, id));
  },

  components: {
    tord: async (interaction, [action, a, b, c, d]) => {
      const uid = interaction.user.id;
      // ---- solo: tord:solo:<owner>:<rating>:<kind>, tord:answer:<owner>
      if (action === 'solo') {
        if (uid !== a) return interaction.reply({ content: 'This one is someone else\'s game. Start yours with **/tord solo**!', flags: MessageFlags.Ephemeral });
        await interaction.deferUpdate();
        const kind = pickKind(c);
        const q = await question(kind, b);
        return interaction.editReply({ embeds: [questionCard(kind, q, interaction.member.displayName, b)], components: [soloRow(a, b, kind === 'truth')] });
      }
      if (action === 'answer' || action === 'vans') {
        if (action === 'answer' && uid !== a) return interaction.reply({ content: 'Only the player can answer this one!', flags: MessageFlags.Ephemeral });
        if (action === 'vans') {
          const g = games.get(a);
          if (!g || g.step !== Number(b)) return interaction.reply({ content: 'That turn is over.', flags: MessageFlags.Ephemeral });
          if (uid !== g.players[g.turn]) return interaction.reply({ content: 'It\'s not your turn!', flags: MessageFlags.Ephemeral });
        }
        return interaction.showModal(new ModalBuilder().setCustomId(`tord:said:${a}:${b ?? ''}`).setTitle('Your answer').addComponents(
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('a').setLabel('Answer honestly!').setStyle(TextInputStyle.Paragraph).setMaxLength(400))));
      }
      if (action === 'said') { // the answer form was sent
        const text = interaction.fields.getTextInputValue('a').trim();
        const q = interaction.message?.embeds?.[0]?.description?.split('\n').pop()?.replace(/\*\*/g, '') ?? '';
        await interaction.reply({ content: `✏️ **${interaction.member.displayName}** answered${q ? ` *${q}*` : ''}:\n> ${text.replace(/\n/g, '\n> ')}`, allowedMentions: { parse: [] } });
        const g = games.get(a);
        if (g && g.step === Number(b) && uid === g.players[g.turn]) { nextTurn(g); await interaction.message.edit(turnPick(g, a)).catch(() => {}); }
        return;
      }

      // ---- versus
      const id = a;
      const g = games.get(id);
      if (!g) return interaction.update({ content: '⌛ This game has ended (or Airi restarted). Start a new one with **/tord versus**!', embeds: [], components: [] });
      g.ts = Date.now();
      if (action === 'join') {
        if (g.started) return interaction.reply({ content: 'The game already started!', flags: MessageFlags.Ephemeral });
        if (g.players.includes(uid)) return interaction.reply({ content: 'You\'re already in!', flags: MessageFlags.Ephemeral });
        if (g.players.length >= MAX_PLAYERS) return interaction.reply({ content: 'The game is full.', flags: MessageFlags.Ephemeral });
        g.players.push(uid); return interaction.update(lobby(g, id));
      }
      if (action === 'leave') {
        if (g.started) return interaction.reply({ content: 'The game already started. The host can end it.', flags: MessageFlags.Ephemeral });
        if (uid === g.host) return interaction.reply({ content: 'You\'re the host: press Cancel to stop the game.', flags: MessageFlags.Ephemeral });
        g.players = g.players.filter((p) => p !== uid); return interaction.update(lobby(g, id));
      }
      if (action === 'end') {
        if (uid !== g.host) return interaction.reply({ content: 'Only the host can end the game.', flags: MessageFlags.Ephemeral });
        games.delete(id);
        return interaction.update({ content: `🎲 Game over! Thanks for playing, ${g.players.map(mention).join(', ')} ☕`, embeds: [], components: [], allowedMentions: { parse: [] } });
      }
      if (action === 'start') {
        if (uid !== g.host) return interaction.reply({ content: 'Only the host can start.', flags: MessageFlags.Ephemeral });
        if (g.players.length < 2) return interaction.reply({ content: 'You need at least 2 players.', flags: MessageFlags.Ephemeral });
        g.started = true; g.players.sort(() => Math.random() - 0.5); g.turn = 0; g.step = 1;
        return interaction.update(turnPick(g, id));
      }
      // turn buttons carry the step: old ones don't work
      if (Number(b) !== g.step) return interaction.reply({ content: 'That turn is over.', flags: MessageFlags.Ephemeral });
      if (uid !== g.players[g.turn]) return interaction.reply({ content: 'It\'s not your turn!', flags: MessageFlags.Ephemeral });
      if (action === 'pick') {
        await interaction.deferUpdate();
        const kind = pickKind(c);
        return interaction.editReply(turnQuestion(g, id, kind, await question(kind, g.rating)));
      }
      if (action === 'skip') {
        const used = g.skips[uid] ?? 0;
        if (used >= SKIPS) return interaction.reply({ content: 'No skips left! You have to do this one 😈', flags: MessageFlags.Ephemeral });
        g.skips[uid] = used + 1;
        await interaction.deferUpdate();
        return interaction.editReply(turnQuestion(g, id, c, await question(c, g.rating)));
      }
      if (action === 'done') {
        nextTurn(g);
        return interaction.update(turnPick(g, id));
      }
    },
  },
};
