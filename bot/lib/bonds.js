// Bonds between two people in a server: a partner (/marry, one each) and besties (/bestie, up to 3 each).
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { WORLD } = require('./world'); // v1.3: players, pets, badges… are global
const { query } = require('../db');
const interact = require('./interact');

const RULES = { ring: 100, maxBesties: 3, askMin: 10 };
const pair = (x, y) => (x < y ? [x, y] : [y, x]);

async function partnerOf(guildId, userId) {
  const r = await query("SELECT CASE WHEN a = $2 THEN b ELSE a END AS id, since FROM bonds WHERE guild_id = $1 AND kind = 'partner' AND (a = $2 OR b = $2)", [guildId, userId]);
  return r.rows[0] ?? null;
}
async function bestiesOf(guildId, userId) {
  return (await query("SELECT CASE WHEN a = $2 THEN b ELSE a END AS id, since FROM bonds WHERE guild_id = $1 AND kind = 'bestie' AND (a = $2 OR b = $2) ORDER BY since", [guildId, userId])).rows;
}

// Why the two can't bond (or null)
async function blocked(guildId, kind, x, y) {
  if (kind === 'partner') {
    if (await partnerOf(guildId, x)) return { you: true, text: 'You\'re already married here. 💍' };
    if (await partnerOf(guildId, y)) return { text: 'They\'re already married here. 💍' };
  } else {
    const [a, b] = pair(x, y);
    if ((await query("SELECT 1 FROM bonds WHERE guild_id = $1 AND a = $2 AND b = $3 AND kind = 'bestie'", [guildId, a, b])).rowCount) return { text: 'You\'re already besties! 🫶' };
    if ((await bestiesOf(guildId, x)).length >= RULES.maxBesties) return { you: true, text: `You already have ${RULES.maxBesties} besties. Remove one first with **/bestie remove**.` };
    if ((await bestiesOf(guildId, y)).length >= RULES.maxBesties) return { text: `They already have ${RULES.maxBesties} besties.` };
  }
  return null;
}

// The question with Accept / Decline (customId bond:yes|no:<kind>:<asker>:<target>:<time>)
async function ask(interaction, kind, target) {
  const me = interaction.user;
  if (target.bot) return interaction.reply({ content: '🤖 Bots can\'t say yes (they\'re shy).', flags: MessageFlags.Ephemeral });
  if (target.id === me.id) return interaction.reply({ content: kind === 'partner' ? '💍 Self-love is great, but this needs two people!' : '🫶 You\'re your own bestie already!', flags: MessageFlags.Ephemeral });
  const no = await blocked(interaction.guildId, kind, me.id, target.id);
  if (no) return interaction.reply({ content: no.text, flags: MessageFlags.Ephemeral });
  if (kind === 'partner') {
    const w = (await query('SELECT credits FROM wallets WHERE guild_id = $1 AND user_id = $2', [WORLD, me.id])).rows[0];
    if ((w?.credits ?? 0) < RULES.ring) return interaction.reply({ content: `💍 A ring costs **${RULES.ring}** credits. Save up a little first!`, flags: MessageFlags.Ephemeral });
  }
  const id = (a) => `bond:${a}:${kind}:${me.id}:${target.id}:${Date.now()}`;
  return interaction.reply({
    content: kind === 'partner'
      ? `💍 <@${target.id}>, **${interaction.member.displayName}** is down on one knee by the counter… Will you marry them?`
      : `🫶 <@${target.id}>, **${interaction.member.displayName}** wants to be your bestie!`,
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(id('yes')).setLabel(kind === 'partner' ? 'Yes, I do!' : 'Yes!').setEmoji(kind === 'partner' ? '💍' : '🫶').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(id('no')).setLabel('No thanks').setStyle(ButtonStyle.Secondary))],
    allowedMentions: { users: [target.id] },
  });
}

async function onButton(interaction, [answer, kind, asker, target, at]) {
  if (!['partner', 'bestie'].includes(kind)) return;
  if (interaction.user.id !== target) return interaction.reply({ content: 'Only the person who was asked can answer 💌', flags: MessageFlags.Ephemeral });
  if (Date.now() - Number(at) > RULES.askMin * 60e3) return interaction.update({ content: '⌛ That question expired. Ask again!', components: [] });
  if (answer === 'no') return interaction.update({ content: `💌 <@${target}> said no thanks. Still friends!`, components: [], allowedMentions: { parse: [] } });
  await interaction.deferUpdate();
  const gid = interaction.guildId;
  const no = await blocked(gid, kind, asker, target);
  if (no) return interaction.editReply({ content: `💌 ${no.text.replace('You\'re', 'One of you is').replace('You already', 'Someone already')}`, components: [] });
  if (kind === 'partner') {
    const paid = await query('UPDATE wallets SET credits = credits - $3 WHERE guild_id = $1 AND user_id = $2 AND credits >= $3 RETURNING 1', [WORLD, asker, RULES.ring]);
    if (!paid.rowCount) return interaction.editReply({ content: `💍 Oh no, <@${asker}> can't afford the ring anymore (${RULES.ring} credits).`, components: [], allowedMentions: { parse: [] } });
  }
  const [a, b] = pair(asker, target);
  await query('INSERT INTO bonds (guild_id, a, b, kind) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING', [gid, a, b, kind]);
  const g = interaction.guild;
  const [ua, ub] = await Promise.all([g.members.fetch(asker).catch(() => null), g.members.fetch(target).catch(() => null)]);
  const ka = kind === 'partner' ? 'marry' : 'bestie';
  const pic = await interact.card(ka, interact.who(ua, ua?.user ?? await interaction.client.users.fetch(asker)), interact.who(ub, interaction.user), null,
    kind === 'partner' ? 'Congratulations, you two!' : 'Besties now!');
  const text = kind === 'partner' ? `💍 <@${asker}> and <@${target}> are married! Congratulations!` : `🫶 <@${asker}> and <@${target}> are besties now!`;
  await interaction.editReply(pic ? { content: `-# ${text}`, files: [pic], components: [], allowedMentions: { parse: [] } } : { content: text, components: [], allowedMentions: { parse: [] } });
  if (kind === 'partner') require('./cafelog').log(interaction.client, gid, { content: `-# 💍 **${ua?.displayName ?? 'Someone'}** and **${ub?.displayName ?? 'someone'}** just got married at the café! 🎉`, allowedMentions: { parse: [] }, airi: `${ua?.displayName ?? 'Two regulars'} and ${ub?.displayName ?? 'their sweetheart'} just got married right here in the café.` }).catch(() => {});
}

async function end(guildId, x, y, kind) {
  const [a, b] = pair(x, y);
  return (await query('DELETE FROM bonds WHERE guild_id = $1 AND a = $2 AND b = $3 AND kind = $4 RETURNING 1', [guildId, a, b, kind])).rowCount > 0;
}

module.exports = { RULES, partnerOf, bestiesOf, ask, onButton, end };
