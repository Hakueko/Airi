// /friends (v1.3): friends in the Airi world, across every server. Friends see each other in /friends list
// (where they last played, their level and licence), can visit each other's home café and send postcards.
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { query } = require('../../db');
const notes = require('../../lib/notes');
const { anywhere } = require('../../lib/install');

const eph = MessageFlags.Ephemeral;
const MAX = 100;

async function list(uid) {
  return (await query(`SELECT CASE WHEN a = $1 THEN b ELSE a END AS other, since FROM friends
    WHERE (a = $1 OR b = $1) AND state = 'friends' ORDER BY since`, [uid])).rows;
}
async function asked(uid) {
  return (await query("SELECT a FROM friends WHERE b = $1 AND state = 'asked' ORDER BY since", [uid])).rows.map((r) => r.a);
}
async function areFriends(x, y) {
  return (await query("SELECT 1 FROM friends WHERE ((a = $1 AND b = $2) OR (a = $2 AND b = $1)) AND state = 'friends'", [x, y])).rowCount > 0;
}

async function add(client, from, to) {
  if (to.bot || to.id === from.id) return '🫂 Pick someone else!';
  if (await areFriends(from.id, to.id)) return `🫂 You and <@${to.id}> are already friends.`;
  if ((await list(from.id)).length >= MAX) return `🫂 You have ${MAX} friends already, wow!`;
  // they already asked you: that's a yes
  const theirs = (await query("UPDATE friends SET state = 'friends', since = now() WHERE a = $2 AND b = $1 AND state = 'asked' RETURNING 1", [from.id, to.id])).rowCount;
  if (theirs) { await welcome(from.id, to.id); return `🫂 **You and <@${to.id}> are friends now!**`; }
  const r = await query("INSERT INTO friends (a, b) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1", [from.id, to.id]);
  if (!r.rowCount) return `🫂 You already asked <@${to.id}> · waiting for them.`;
  await notes.add(to.id, `🫂 ${from.globalName ?? from.username} would like to be friends · **/friends requests**`);
  void client;
  return `🫂 **Asked <@${to.id}> to be friends** · they'll see it next time they use Airi`;
}
async function welcome(a, b) {
  for (const u of [a, b]) require('../../lib/achieve').bump(u, 'friends', 1).catch(() => {});
  await notes.add(a, `🫂 <@${b}> and you are friends now!`);
}

module.exports = {
  data: anywhere(new SlashCommandBuilder()
    .setName('friends')
    .setDescription('Your friends in the Airi world 🫂')
    .addSubcommand((s) => s.setName('list').setDescription('Your friends, everywhere'))
    .addSubcommand((s) => s.setName('add').setDescription('Ask someone to be friends').addUserOption((o) => o.setName('user').setDescription('Who').setRequired(true)))
    .addSubcommand((s) => s.setName('requests').setDescription('People who asked to be your friend'))
    .addSubcommand((s) => s.setName('remove').setDescription('Stop being friends').addUserOption((o) => o.setName('user').setDescription('Who').setRequired(true)))
    .addSubcommand((s) => s.setName('postcard').setDescription('Send a friend a postcard, wherever they are')
      .addUserOption((o) => o.setName('user').setDescription('Which friend').setRequired(true))
      .addStringOption((o) => o.setName('text').setDescription('What you write').setRequired(true).setMaxLength(200))
      .addStringOption((o) => o.setName('card').setDescription('A postcard from your collection (optional)').setAutocomplete(true)))
    .addSubcommand((s) => s.setName('mailbox').setDescription('Postcards you got'))),

  async autocomplete(interaction) {
    const C = require('../../lib/collect');
    const typed = interaction.options.getFocused().toLowerCase();
    const have = await C.owned(interaction.user.id);
    await interaction.respond([...have.keys()].filter((k) => k.startsWith('card_') && C.ITEMS[k]?.name.toLowerCase().includes(typed)).slice(0, 25)
      .map((k) => ({ name: C.ITEMS[k].name, value: k }))).catch(() => {});
  },

  areFriends, add, list,

  async execute(interaction) {
    const sub = interaction.options.getSubcommand(false) ?? 'list';
    const uid = interaction.user.id;
    if (sub === 'add') return interaction.reply({ content: await add(interaction.client, interaction.user, interaction.options.getUser('user')), flags: eph, allowedMentions: { parse: [] } });
    if (sub === 'remove') {
      const o = interaction.options.getUser('user');
      const r = await query('DELETE FROM friends WHERE (a = $1 AND b = $2) OR (a = $2 AND b = $1)', [uid, o.id]);
      return interaction.reply({ content: r.rowCount ? `🍂 You and <@${o.id}> aren't friends anymore.` : `🫂 You and <@${o.id}> weren't friends.`, flags: eph, allowedMentions: { parse: [] } });
    }
    if (sub === 'postcard') {
      const to = interaction.options.getUser('user'); const text = interaction.options.getString('text').trim().replace(/\s+/g, ' ');
      const card = interaction.options.getString('card');
      const C = require('../../lib/collect');
      if (!(await areFriends(uid, to.id))) return interaction.reply({ content: `💌 Postcards are for friends · ask <@${to.id}> with **/friends add** first.`, flags: eph, allowedMentions: { parse: [] } });
      if (require('../../lib/wordfilter').isBad(text) || await require('../../lib/players').muted(uid)) return interaction.reply({ content: '💌 Let\'s keep postcards kind.', flags: eph });
      const today = (await query("SELECT count(*)::int AS n FROM postcards WHERE sender = $1 AND at > now() - interval '1 day'", [uid])).rows[0].n;
      if (today >= 10) return interaction.reply({ content: '💌 That\'s 10 postcards today · the post office closes at some point!', flags: eph });
      const useCard = card && (await C.owned(uid)).has(card) ? card : null;
      await query('INSERT INTO postcards (sender, receiver, card, text) VALUES ($1, $2, $3, $4)', [uid, to.id, useCard, text]);
      require('../../lib/achieve').bump(uid, 'postcards', 1).catch(() => {});
      const me = interaction.user.globalName ?? interaction.user.username;
      await require('../../lib/notes').add(to.id, `💌 A postcard from ${me}: "${text.slice(0, 120)}" · **/friends mailbox**`);
      const pic = useCard ? await C.itemCard(useCard, { owner: me }).catch(() => null) : null;
      await to.send({ content: `💌 **A postcard from ${me}!**\n> ${text}`, files: pic ? [pic] : [], components: [require('../../lib/invite').inviteRow(interaction.client, 'Add Airi')], allowedMentions: { parse: [] } }).catch(() => {}); // #86
      return interaction.reply({ content: `💌 **Postcard sent to <@${to.id}>!**${useCard ? `\n-# on your ${C.ITEMS[useCard].name}` : ''}`, flags: eph, allowedMentions: { parse: [] } });
    }
    if (sub === 'mailbox') {
      const box = (await query('SELECT * FROM postcards WHERE receiver = $1 ORDER BY at DESC LIMIT 8', [uid])).rows;
      await query('UPDATE postcards SET read = true WHERE receiver = $1 AND NOT read', [uid]);
      if (!box.length) return interaction.reply({ content: '📭 No postcards yet · friends can send you one with **/friends postcard**.', flags: eph });
      const C = require('../../lib/collect');
      return interaction.reply({ content: ['📬 **Your mailbox**', ...box.map((b) => `-# 💌 <@${b.sender}>${b.card && C.ITEMS[b.card] ? ` · ${C.ITEMS[b.card].name}` : ''} · <t:${Math.floor(new Date(b.at).getTime() / 1000)}:R>\n> ${b.text}`)].join('\n'), flags: eph, allowedMentions: { parse: [] } });
    }
    if (sub === 'requests') {
      const who = await asked(uid);
      if (!who.length) return interaction.reply({ content: '🫂 No friend requests right now.', flags: eph });
      return interaction.reply({
        content: `🫂 **Friend requests** · ${who.length}\n${who.slice(0, 5).map((u) => `-# <@${u}>`).join('\n')}`,
        components: who.slice(0, 5).map((u) => new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId(`friend:yes:${u}`).setLabel('Accept').setEmoji('🫂').setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId(`friend:no:${u}`).setLabel('No thanks').setStyle(ButtonStyle.Secondary))),
        flags: eph, allowedMentions: { parse: [] },
      });
    }
    await interaction.deferReply({ flags: eph });
    const fr = await list(uid);
    const pending = (await asked(uid)).length;
    if (!fr.length) return interaction.editReply(`🫂 **No friends yet**\n-# ask someone with **/friends add** · friends can visit your home café and send you postcards${pending ? `\n-# 📬 ${pending} request${pending === 1 ? '' : 's'} waiting: **/friends requests**` : ''}`);
    const info = (await query(`SELECT w.user_id, w.level, l.number, l.tier,
        (SELECT g.guild_id FROM branch_members g WHERE g.user_id = w.user_id ORDER BY g.last_seen DESC LIMIT 1) AS gid,
        (SELECT max(g.last_seen) FROM branch_members g WHERE g.user_id = w.user_id) AS seen
      FROM wallets w LEFT JOIN licences l ON l.user_id = w.user_id WHERE w.guild_id = '0' AND w.user_id = ANY($1)`, [fr.map((f) => f.other)])).rows;
    const by = new Map(info.map((r) => [r.user_id, r]));
    const lines = fr.sort((x, y) => new Date(by.get(y.other)?.seen ?? 0) - new Date(by.get(x.other)?.seen ?? 0)).slice(0, 20).map((f) => {
      const r = by.get(f.other) ?? {};
      const g = r.gid ? interaction.client.guilds.cache.get(r.gid)?.name : null;
      return `-# <@${f.other}> · level ${r.level ?? 1}${r.number ? ` · 🪪 #${String(r.number).padStart(4, '0')}` : ''}${r.seen ? ` · seen <t:${Math.floor(new Date(r.seen).getTime() / 1000)}:R>${g ? ` at ${g}` : ''}` : ''}`;
    });
    return interaction.editReply({ content: [`🫂 **Your friends** · ${fr.length}`, ...lines, fr.length > 20 ? `-# …and ${fr.length - 20} more` : '', pending ? `-# 📬 ${pending} request${pending === 1 ? '' : 's'} waiting: **/friends requests**` : ''].filter(Boolean).join('\n'), allowedMentions: { parse: [] } });
  },

  components: {
    friend: async (interaction, [action, other]) => {
      const uid = interaction.user.id;
      if (action === 'yes') {
        const r = (await query("UPDATE friends SET state = 'friends', since = now() WHERE a = $1 AND b = $2 AND state = 'asked' RETURNING 1", [other, uid])).rowCount;
        if (r) await welcome(other, uid);
        return interaction.update({ content: r ? `🫂 **You and <@${other}> are friends now!**` : '🫂 That request is gone.', components: [], allowedMentions: { parse: [] } });
      }
      if (action === 'no') {
        await query("DELETE FROM friends WHERE a = $1 AND b = $2 AND state = 'asked'", [other, uid]);
        return interaction.update({ content: '🍃 Okay, no worries.', components: [] });
      }
      if (action === 'ask') return interaction.reply({ content: await add(interaction.client, interaction.user, await interaction.client.users.fetch(other)), flags: eph, allowedMentions: { parse: [] } });
      return interaction.deferUpdate();
    },
  },
};
