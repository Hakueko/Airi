// /guessflag: which country's flag is this? Easy (well-known flags, 4 choices), normal (all flags, 4 choices),
// hard (all flags, type the name). Streaks, a small reward per right answer, and a server leaderboard.
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, MessageFlags } = require('discord.js');
const { card } = require('../../lib/ui');
const { colors } = require('../../config');
const games = require('../../lib/games');
const { COUNTRIES, matches, flagUrl } = require('../../lib/countries');

const MULT = { easy: 0.6, normal: 1, hard: 1.6 };
const LIMIT_MS = 30_000;
const open = new Map(); // message id -> { owner, country, options, diff, at }
const pick = (a) => a[Math.floor(Math.random() * a.length)];

function newRound(diff) {
  const pool = diff === 'easy' ? COUNTRIES.filter((c) => c.easy) : COUNTRIES;
  const country = pick(pool);
  const others = pool.filter((c) => c.code !== country.code).sort(() => Math.random() - 0.5).slice(0, 3);
  return { country, options: diff === 'hard' ? null : [country, ...others].sort(() => Math.random() - 0.5), diff };
}

function view(r, owner, result) {
  const e = card(result ? (result.right ? 0x6f9a5b : 0xc0504d) : colors.main)
    .setAuthor({ name: `🚩 Guess the flag · ${r.diff}` })
    .setImage(flagUrl(r.country.code))
    .setDescription(result ? result.text : `<@${owner}>, which country is this? You have 30 seconds!`);
  const rows = [];
  if (r.options) {
    rows.push(new ActionRowBuilder().addComponents(r.options.map((c, i) => {
      const b = new ButtonBuilder().setCustomId(`flag:a:${i}`).setLabel(c.name.slice(0, 40)).setStyle(ButtonStyle.Secondary);
      if (result) { b.setDisabled(true); if (c.code === r.country.code) b.setStyle(ButtonStyle.Success); else if (i === result.picked) b.setStyle(ButtonStyle.Danger); }
      return b;
    })));
  } else if (!result) {
    rows.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('flag:type').setLabel('Type the country').setEmoji('⌨️').setStyle(ButtonStyle.Primary)));
  }
  if (result) rows.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`flag:next:${r.diff}`).setLabel('Next flag').setEmoji('🚩').setStyle(ButtonStyle.Primary)));
  return { embeds: [e], components: rows, allowedMentions: { parse: [] } };
}

async function start(interaction, diff) {
  const r = newRound(diff);
  const msg = await interaction.editReply(view(r, interaction.user.id));
  open.set(msg.id, { ...r, owner: interaction.user.id, at: Date.now() });
}
setInterval(() => { for (const [k, v] of open) if (Date.now() - v.at > 10 * 60e3) open.delete(k); }, 5 * 60e3).unref();

async function finish(interaction, s, right, picked, late) {
  open.delete(interaction.message.id);
  const st = await games.played(interaction.guildId, s.owner, 'flags', right);
  let text;
  if (right) {
    const got = await games.reward(interaction.client, interaction.guildId, s.owner, { mult: MULT[s.diff] });
    text = `✅ **${s.country.name}!** Streak **${st.streak}**${st.streak === st.best && st.best > 1 ? ' (your best!)' : ''}${got ? ` · +${got} credits` : ''}`;
  } else {
    text = `${late ? '⌛ **Too slow!**' : '❌ **Not quite.**'} It was **${s.country.name}**. Streak back to 0 (best ${st.best}).`;
  }
  return view(s, s.owner, { right, picked, text });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('guessflag')
    .setDescription('Guess the country from its flag 🚩')
    .setDMPermission(false)
    .addSubcommand((s) => s.setName('play').setDescription('Guess a flag')
      .addStringOption((o) => o.setName('difficulty').setDescription('Normal if empty')
        .addChoices({ name: 'Easy (well-known flags)', value: 'easy' }, { name: 'Normal (all flags)', value: 'normal' }, { name: 'Hard (type the name)', value: 'hard' })))
    .addSubcommand((s) => s.setName('top').setDescription('The best flag streaks in this server')),

  async execute(interaction) {
    if (interaction.options.getSubcommand() === 'top') {
      const rows = await games.top(interaction.guildId, 'flags', 'best', 10);
      return interaction.reply({
        embeds: [card(colors.main).setTitle('🚩 Best flag streaks').setDescription(rows.length ? rows.map((r, i) => `${['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`} <@${r.user_id}> · **${r.v}** in a row`).join('\n') : 'Nobody has played yet. Try **/guessflag play**!')],
        allowedMentions: { parse: [] },
      });
    }
    await interaction.deferReply();
    return start(interaction, interaction.options.getString('difficulty') ?? 'normal');
  },

  components: {
    flag: async (interaction, [action, arg]) => {
      if (action === 'next') { await interaction.deferReply(); return start(interaction, arg); }
      const s = open.get(interaction.message.id);
      if (!s) return interaction.reply({ content: '⌛ This flag is closed. Try **/guessflag play**!', flags: MessageFlags.Ephemeral });
      if (interaction.user.id !== s.owner) return interaction.reply({ content: 'This flag is someone else\'s. Get your own with **/guessflag play**!', flags: MessageFlags.Ephemeral });
      if (action === 'type') {
        return interaction.showModal(new ModalBuilder().setCustomId('flag:typed').setTitle('Which country?').addComponents(
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('c').setLabel('Country name').setStyle(TextInputStyle.Short).setMaxLength(60))));
      }
      const late = Date.now() - s.at > LIMIT_MS;
      if (action === 'typed') {
        const right = !late && matches(s.country, interaction.fields.getTextInputValue('c'));
        return interaction.update(await finish(interaction, s, right, -1, late));
      }
      const picked = Number(arg);
      return interaction.update(await finish(interaction, s, !late && s.options[picked].code === s.country.code, picked, late));
    },
  },
};
