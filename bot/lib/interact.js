// Interactions: hug, pat, poke, bonk, kiss, cheers, latte art. Each one is a picture card (both avatars in photo
// frames on the counter, a little prop, the counts on the chalkboard) with a button to answer back.
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { query } = require('../db');
const { boardCard, seasonal, clean } = require('./boardcard');
const { wrap } = require('./profilecard');

// sweet ones fill the heart side of /hearts, cheeky ones the other side. prop: [x centre, bottom] in cells.
const ACTIONS = {
  hug: { verb: 'hugged', noun: 'hug', emoji: '🤗', back: 'Hug back', sweet: true, prop: [93, 74], line: ['So warm!', 'Squeeze!', 'The coziest hug.'] },
  pat: { verb: 'patted', noun: 'pat', emoji: '🫳', back: 'Pat back', sweet: true, prop: [128, 70], line: ['Pat pat pat.', 'Good job today!', 'There, there.'] },
  poke: { verb: 'poked', noun: 'poke', emoji: '👉', back: 'Poke back', sweet: false, prop: [124, 74], line: ['Boop!', 'Hey, you!', 'Poke poke.'] },
  bonk: { verb: 'bonked', noun: 'bonk', emoji: '🥖', back: 'Bonk back', sweet: false, prop: [124, 66], line: ['With a fresh baguette.', 'Bonk! Go to bed.', 'A crusty bonk.'] },
  kiss: { verb: 'kissed', noun: 'kiss', emoji: '💋', back: 'Kiss back', sweet: true, ask: true, prop: [93, 78], line: ['Mwah!', 'How sweet.', 'Aww!'] },
  cheers: { verb: 'clinked mugs with', noun: 'cheers', emoji: '☕', back: 'Cheers back', sweet: true, prop: [93, 116], line: ['To good coffee!', 'Cheers to us!', 'Clink!'] },
  // bonds (from /marry and /bestie), shown with the same card
  marry: { verb: 'is now married to', noun: 'wedding', emoji: '💍', bond: true, sweet: true, prop: [93, 80], line: ['Congratulations, you two!', 'A café wedding!', 'Coffee for two, forever.'] },
  bestie: { verb: 'and', noun: 'bestie', emoji: '🫶', bond: true, sweet: true, prop: [93, 116], line: ['Besties now!', 'Matching bracelets!', 'Friends for life.'] },
  latteart: { verb: 'made latte art for', noun: 'latte art', emoji: '🎨', back: 'Make one back', sweet: true, prop: [93, 118], line: ['A heart, just for you.', 'Almost too pretty to drink.', 'Made with love.'] },
};
const COOLDOWN_MS = 8000;
const last = new Map();
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// Count it. Returns { pair (both ways), given (by giver, this kind), received (by receiver, this kind) }
async function record(guildId, giver, receiver, kind) {
  await query(`INSERT INTO interactions (guild_id, giver, receiver, kind, n) VALUES ($1, $2, $3, $4, 1)
               ON CONFLICT (guild_id, giver, receiver, kind) DO UPDATE SET n = interactions.n + 1, last_at = now()`, [guildId, giver, receiver, kind]);
  const r = await query(
    `SELECT
       COALESCE(SUM(n) FILTER (WHERE (giver = $2 AND receiver = $3) OR (giver = $3 AND receiver = $2)), 0)::int AS pair,
       COALESCE(SUM(n) FILTER (WHERE giver = $2), 0)::int AS given,
       COALESCE(SUM(n) FILTER (WHERE receiver = $3), 0)::int AS received
     FROM interactions WHERE guild_id = $1 AND kind = $4`, [guildId, giver, receiver, kind]);
  return r.rows[0];
}

const nth = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

// The picture. a and b: { name, avatar }
function card(kind, a, b, counts, extra) {
  const A = ACTIONS[kind];
  return boardCard(seasonal('cards', 'interact.png'), async (g) => {
    const { LEFT: L, C } = g;
    await g.avatar(a.avatar, 34, 58, 48);
    await g.avatar(b.avatar, 104, 58, 48);
    await g.imageOn(`interact/${kind === 'marry' ? 'ring' : kind}.png`, A.prop[0], A.prop[1]);
    const head = wrap(`${clean(a.name, 18)} ${A.verb} ${clean(b.name, 18)}`, 24).slice(0, 2);
    head.forEach((l, i) => g.text(L, 31 + i * 13, l, 12, C.chalk, 154));
    const y = 31 + head.length * 13 + 2;
    g.text(L, y, extra ?? pick(A.line), 9, C.warm, 154);
    if (counts) {
      g.text(L, y + 16, `${A.noun} #${counts.pair} between you`, 8, C.chalk, 154);
      g.text(L, y + 27, `${clean(a.name, 12)} gave ${counts.given} · ${clean(b.name, 12)} got ${counts.received}`, 7, C.dim, 154);
    }
  }, `${kind}.png`);
}

const who = (member, user) => ({ name: member?.displayName ?? user.username, avatar: (member ?? user).displayAvatarURL({ extension: 'png', size: 128 }) });
const backRow = (kind, giverId) => new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId(`act:back:${kind}:${giverId}`).setLabel(ACTIONS[kind].back).setEmoji(ACTIONS[kind].emoji).setStyle(ButtonStyle.Secondary));

// Do it and build the message (used by the command, the back button and an accepted kiss)
async function perform(interaction, kind, giver, receiver) {
  const g = interaction.guild;
  const [gm, rm] = await Promise.all([g.members.fetch(giver.id).catch(() => null), g.members.fetch(receiver.id).catch(() => null)]);
  const counts = await record(g.id, giver.id, receiver.id, kind);
  const pic = await card(kind, who(gm, giver), who(rm, receiver), counts);
  const A = ACTIONS[kind];
  const text = `${A.emoji} **${gm?.displayName ?? giver.username}** ${A.verb} <@${receiver.id}>`;
  const components = receiver.id === interaction.client.user.id ? [] : [backRow(kind, giver.id)];
  return pic ? { content: `-# ${text}`, files: [pic], components, allowedMentions: { users: [receiver.id] } }
    : { content: `${text}! ${pick(A.line)} (${A.noun} #${counts.pair} between you)`, components, allowedMentions: { users: [receiver.id] } };
}

function tooSoon(userId, kind) {
  const k = `${userId}:${kind}`; const t = last.get(k) ?? 0;
  if (Date.now() - t < COOLDOWN_MS) return true;
  last.set(k, Date.now()); return false;
}

// One slash command per action (each command file is just command('hug'))
function command(kind, description) {
  const A = ACTIONS[kind];
  return {
    data: new SlashCommandBuilder().setName(kind).setDescription(description).setDMPermission(false)
      .addUserOption((o) => o.setName('user').setDescription(`Who do you want to ${kind === 'latteart' ? 'make latte art for' : kind === 'cheers' ? 'clink mugs with' : kind}?`).setRequired(true)),
    async execute(interaction) {
      const target = interaction.options.getUser('user');
      if (target.bot && target.id !== interaction.client.user.id) return interaction.reply({ content: '🤖 That bot doesn\'t do feelings. Try a person (or me!)', flags: MessageFlags.Ephemeral });
      if (tooSoon(interaction.user.id, kind)) return interaction.reply({ content: `${A.emoji} Slow down a little, one ${A.noun} at a time!`, flags: MessageFlags.Ephemeral });
      // to yourself: Airi does it to you instead
      if (target.id === interaction.user.id) {
        if (!A.sweet) return interaction.reply({ content: `${A.emoji} You can't ${kind} yourself. Airi won't let you!`, flags: MessageFlags.Ephemeral });
        await interaction.deferReply();
        return interaction.editReply(await perform(interaction, kind, interaction.client.user, interaction.user));
      }
      // a kiss asks first
      if (A.ask && target.id !== interaction.client.user.id) {
        return interaction.reply({
          content: `💋 <@${target.id}>, **${interaction.member.displayName}** would like to give you a kiss. Is that okay?`,
          components: [new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId(`act:yes:${kind}:${interaction.user.id}:${target.id}:${Date.now()}`).setLabel('Accept').setEmoji('💗').setStyle(ButtonStyle.Success),
            new ButtonBuilder().setCustomId(`act:no:${kind}:${interaction.user.id}:${target.id}:${Date.now()}`).setLabel('No thanks').setStyle(ButtonStyle.Secondary))],
          allowedMentions: { users: [target.id] },
        });
      }
      await interaction.deferReply();
      return interaction.editReply(await perform(interaction, kind, interaction.user, target));
    },
  };
}

// Buttons: act:back:<kind>:<giverId>, act:yes|no:<kind>:<asker>:<target>:<time>
async function onButton(interaction, [action, kind, a, b, at]) {
  if (!ACTIONS[kind]) return;
  if (action === 'back') {
    if (interaction.user.id === a) return interaction.reply({ content: 'That button is for the other person 😄', flags: MessageFlags.Ephemeral });
    if (tooSoon(interaction.user.id, kind)) return interaction.reply({ content: `${ACTIONS[kind].emoji} One at a time!`, flags: MessageFlags.Ephemeral });
    const giver = await interaction.client.users.fetch(a).catch(() => null);
    if (!giver) return interaction.reply({ content: 'They left the server.', flags: MessageFlags.Ephemeral });
    await interaction.deferReply();
    return interaction.editReply(await perform(interaction, kind, interaction.user, giver));
  }
  if (interaction.user.id !== b) return interaction.reply({ content: 'Only the person who was asked can answer 💌', flags: MessageFlags.Ephemeral });
  if (Date.now() - Number(at) > 10 * 60e3) return interaction.update({ content: '⌛ That question expired.', components: [] });
  if (action === 'no') return interaction.update({ content: `💌 <@${b}> said no thanks. That's okay!`, components: [], allowedMentions: { parse: [] } });
  await interaction.deferUpdate();
  const asker = await interaction.client.users.fetch(a);
  return interaction.editReply(await perform(interaction, kind, asker, interaction.user));
}

// /ship: both avatars, a heart, and a love percentage on the board
function shipCard(a, b, pct, line) {
  return boardCard(seasonal('cards', 'interact.png'), async (g) => {
    const { LEFT: L, C } = g;
    await g.avatar(a.avatar, 34, 58, 48);
    await g.avatar(b.avatar, 104, 58, 48);
    await g.imageOn('interact/hug.png', 93, 74);
    g.text(L, 30, `${clean(a.name, 14)} + ${clean(b.name, 14)}`, 11, C.chalk, 154);
    g.text(L, 52, `${pct}%`, 26, pct >= 70 ? C.pink : pct >= 40 ? C.warm : C.dim, 100);
    g.bar(L, 70, 150, 8, pct / 100, C.pink);
    wrap(line, 30).slice(0, 2).forEach((l, i) => g.text(L, 88 + i * 10, l, 8, C.warm, 154));
  }, 'ship.png');
}

module.exports = { ACTIONS, record, card, command, onButton, who, shipCard };
