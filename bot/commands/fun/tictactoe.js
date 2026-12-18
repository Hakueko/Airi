// /tictactoe: against a friend (they accept first) or against Airi, with an optional credits bet.
// The whole game lives in the buttons (ttt:m:<x>:<o>:<bet>:<board>:<cell>), so it survives a restart.
// Bets: both pay when the game starts (a challenge takes nothing until it's accepted); the winner takes the pot, a draw gives it back. Against Airi, Airi matches your bet.
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { WORLD } = require('../../lib/world'); // v1.3: players, pets, badges… are global
const { query } = require('../../db');
const games = require('../../lib/games');

const AIRI = 'airi';
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const winner = (b) => { for (const [a, c, d] of LINES) if (b[a] !== '-' && b[a] === b[c] && b[a] === b[d]) return b[a]; return b.includes('-') ? null : 'draw'; };
const turnOf = (b) => ((b.match(/x/g) || []).length > (b.match(/o/g) || []).length ? 'o' : 'x');
const who = (id) => (id === AIRI ? 'Airi' : `<@${id}>`);

// Airi: win if she can, block you if she must, else centre, corners, anything. Sometimes she gets distracted by her latte.
function airiMove(b) {
  const free = [...b].map((c, i) => (c === '-' ? i : -1)).filter((i) => i >= 0);
  if (Math.random() < 0.15) return free[Math.floor(Math.random() * free.length)];
  for (const mark of ['o', 'x']) for (const i of free) { const t = b.split(''); t[i] = mark; if (winner(t.join('')) === mark) return i; }
  if (b[4] === '-') return 4;
  const corners = [0, 2, 6, 8].filter((i) => b[i] === '-');
  if (corners.length) return corners[Math.floor(Math.random() * corners.length)];
  return free[Math.floor(Math.random() * free.length)];
}

function view(x, o, bet, b, note) {
  const w = winner(b);
  const rows = [0, 1, 2].map((r) => new ActionRowBuilder().addComponents([0, 1, 2].map((c) => {
    const i = r * 3 + c; const v = b[i];
    const btn = new ButtonBuilder().setCustomId(`ttt:m:${x}:${o}:${bet}:${b}:${i}`)
      .setStyle(v === 'x' ? ButtonStyle.Danger : v === 'o' ? ButtonStyle.Primary : ButtonStyle.Secondary).setDisabled(v !== '-' || Boolean(w));
    if (v === '-') btn.setLabel('·'); else btn.setEmoji(v === 'x' ? '❌' : '⭕');
    return btn;
  })));
  const pot = bet > 0 ? ` · pot **${bet * 2}** credits` : '';
  const status = note ?? (w ? '' : `${turnOf(b) === 'x' ? `❌ ${who(x)}` : `⭕ ${who(o)}`}'s turn`);
  return { content: `🎮 **Tic-tac-toe** · ❌ ${who(x)} vs ⭕ ${who(o)}${pot}\n${status}`, components: rows, allowedMentions: { parse: [] } };
}

const pay = (gid, uid, n) => query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ($1, $2, $3)
  ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $3`, [WORLD, uid, n]);
const take = async (gid, uid, n) => (await query('UPDATE wallets SET credits = credits - $3 WHERE guild_id = $1 AND user_id = $2 AND credits >= $3 RETURNING 1', [WORLD, uid, n])).rowCount > 0;

// The game ended: money, stats, rewards. Returns the line to show.
async function settle(interaction, x, o, bet, b) {
  const gid = interaction.guildId; const w = winner(b);
  if (w === 'draw') {
    if (bet) { await pay(gid, x, bet); if (o !== AIRI) await pay(gid, o, bet); else await query('UPDATE cafes SET till = GREATEST(0, till - $2) WHERE guild_id = $1', [gid, bet]).catch(() => {}); }
    for (const p of [x, o]) if (p !== AIRI) await games.played(gid, p, 'ttt', false);
    return `🤝 **A draw!**${bet ? ' Bets returned.' : ''}`;
  }
  const win = w === 'x' ? x : o; const lose = w === 'x' ? o : x;
  if (lose !== AIRI) await games.played(gid, lose, 'ttt', false);
  if (win === AIRI) return `☕ **Airi wins!**${bet ? ` Your ${bet} credits go into the café till.` : ''} Rematch?`;
  if (bet) await pay(gid, win, bet * 2);
  await games.played(gid, win, 'ttt', true);
  const got = await games.reward(interaction.client, gid, win, { mult: o === AIRI ? 0.7 : 1 });
  if (bet && lose === AIRI) await query('UPDATE cafes SET till = GREATEST(0, till - $2) WHERE guild_id = $1', [gid, bet * 2]).catch(() => {}); // your stake back + Airi's
  return `🏆 **${who(win)} wins!**${bet ? ` +${bet * 2} credits from the pot` : ''}${got ? ` · +${got} credits for the win` : ''}`;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('tictactoe')
    .setDescription('Tic-tac-toe against a friend or against Airi 🎮')
    .setDMPermission(false)
    .addUserOption((o) => o.setName('opponent').setDescription('Who to play (Airi if empty)'))
    .addIntegerOption((o) => o.setName('bet').setDescription('Credits each player puts in (winner takes all)').setMinValue(1).setMaxValue(500)),

  async execute(interaction) {
    const gid = interaction.guildId; const me = interaction.user.id;
    const opp = interaction.options.getUser('opponent');
    const bet = interaction.options.getInteger('bet') ?? 0;
    const o = !opp || opp.id === interaction.client.user.id ? AIRI : opp.id;
    if (opp && opp.bot && o !== AIRI) return interaction.reply({ content: '🤖 That bot can\'t play. Try a person, or play me!', flags: MessageFlags.Ephemeral });
    if (o === me) return interaction.reply({ content: '🎮 You need someone else to play with (or play me!).', flags: MessageFlags.Ephemeral });
    if (o === AIRI) {
      if (bet && !(await take(gid, me, bet))) return interaction.reply({ content: `🪙 You don't have **${bet}** credits to bet.`, flags: MessageFlags.Ephemeral });
      if (bet) await query('UPDATE cafes SET till = till + $2 WHERE guild_id = $1', [gid, bet]).catch(() => {});
      return interaction.reply(view(me, AIRI, bet, '---------'));
    }
    return interaction.reply({
      content: `🎮 <@${o}>, **${interaction.member.displayName}** challenges you to tic-tac-toe${bet ? ` for **${bet}** credits each` : ''}!`,
      components: [new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`ttt:yes:${me}:${o}:${bet}`).setLabel('Play!').setEmoji('🎮').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`ttt:no:${me}:${o}:${bet}`).setLabel('No thanks').setStyle(ButtonStyle.Secondary))],
      allowedMentions: { users: [o] },
    });
  },

  components: {
    ttt: async (interaction, [action, x, o, betS, b, cell]) => {
      const gid = interaction.guildId; const uid = interaction.user.id; const bet = Number(betS) || 0;
      if (action === 'no' || action === 'yes') {
        if (uid !== o && !(action === 'no' && uid === x)) return interaction.reply({ content: 'This challenge isn\'t for you!', flags: MessageFlags.Ephemeral });
        if (action === 'no') return interaction.update({ content: '🎮 Challenge declined. Maybe next time!', components: [] });
        // bets are taken when the game starts
        if (bet && !(await take(gid, o, bet))) return interaction.reply({ content: `🪙 You need **${bet}** credits to accept.`, flags: MessageFlags.Ephemeral });
        if (bet && !(await take(gid, x, bet))) { await pay(gid, o, bet); return interaction.update({ content: `🪙 <@${x}> doesn't have the **${bet}** credits anymore. Challenge off!`, components: [], allowedMentions: { parse: [] } }); }
        return interaction.update(view(x, o, bet, '---------'));
      }
      // a move
      if (winner(b)) return interaction.reply({ content: 'This game is over!', flags: MessageFlags.Ephemeral });
      const mark = turnOf(b);
      const player = mark === 'x' ? x : o;
      if (uid !== player) return interaction.reply({ content: uid === x || uid === o ? 'Wait for your turn!' : 'You\'re not in this game. Start one with **/tictactoe**!', flags: MessageFlags.Ephemeral });
      let board = b.split(''); board[Number(cell)] = mark; board = board.join('');
      if (!winner(board) && o === AIRI) { const t = board.split(''); t[airiMove(board)] = 'o'; board = t.join(''); }
      const w = winner(board);
      if (!w) return interaction.update(view(x, o, bet, board));
      await interaction.deferUpdate();
      return interaction.editReply(view(x, o, bet, board, await settle(interaction, x, o, bet, board)));
    },
  },
};
