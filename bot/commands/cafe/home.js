// /home (v1.3): your home café. Decorate it (61 things in 11 spots), show your favourite collectibles on the
// shelf, let your pet nap on the rug, and visit other people's homes: a heart and a note, once a day each.
const { SlashCommandBuilder, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, MessageFlags,
  ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');
const { query } = require('../../db');
const H = require('../../lib/home');
const P = require('../../lib/players');
const { anywhere } = require('../../lib/install');

const eph = MessageFlags.Ephemeral;
const VISIT_GIFT = 5; // credits for the visitor, once a day per home
const name = (u) => u?.globalName ?? u?.username ?? 'Someone';
const btn = (id, label, emoji, style = ButtonStyle.Secondary, disabled = false) => new ButtonBuilder().setCustomId(id).setLabel(label).setEmoji(emoji).setStyle(style).setDisabled(disabled);

async function mine(user) { return (await H.get(user.id)) ?? H.open(user.id, `${name(user)}'s home café`); }

async function view(client, user, { self = true, note = '' } = {}) {
  const h = self ? await mine(user) : await H.get(user.id);
  if (!h) return { content: `🏡 **${name(user)}** hasn't opened a home café yet.`, components: [], files: [] };
  const pic = await H.picture(h, { name: name(user) });
  const notes = (await query("SELECT guest, note FROM home_visits WHERE host = $1 AND note IS NOT NULL ORDER BY day DESC LIMIT 3", [user.id])).rows;
  return {
    content: [`🏡 **${h.name ?? `${name(user)}'s home café`}**${h.open ? '' : ' · 🔒 closed to visitors'}`,
      `-# ${h.visits} visit${h.visits === 1 ? '' : 's'} · 💗 ${h.hearts} · the shelf shows ${self ? 'your' : 'their'} showcase from **/collection showcase**`,
      ...notes.map((n) => `-# 📝 <@${n.guest}>: "${n.note}"`),
      note ? `-# ${note}` : ''].filter(Boolean).join('\n'),
    files: pic ? [pic] : [], attachments: [],
    components: self ? [new ActionRowBuilder().addComponents(
      btn('home:deco', 'Decorate', '🎨', ButtonStyle.Primary), btn('home:name', 'Rename', '✏️'),
      btn('home:door', h.open ? 'Close to visitors' : 'Open to visitors', h.open ? '🔒' : '🔓'))] : [new ActionRowBuilder().addComponents(
      btn(`home:heart:${user.id}`, 'Leave a heart', '💗', ButtonStyle.Success), btn(`home:note:${user.id}`, 'Leave a note', '📝'))],
    allowedMentions: { parse: [] },
  };
}

async function decoView(user, slot = 'wall', note = '') {
  const h = await mine(user);
  const credits = await P.credits(user.id);
  const items = Object.values(H.ITEMS).filter((i) => i.slot === slot);
  const pic = await H.picture(h, { name: name(user) });
  return {
    content: [`🎨 **Decorating** · ${H.SLOTS[slot].emoji} ${H.SLOTS[slot].name}`, `-# you have **${credits}** credits · things you buy stay yours, swap them any time`, note ? `-# ${note}` : ''].filter(Boolean).join('\n'),
    files: pic ? [pic] : [], attachments: [],
    components: [
      new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('home:slot').setPlaceholder('Which spot?')
        .addOptions(Object.entries(H.SLOTS).map(([k, s]) => ({ label: s.name, value: k, emoji: s.emoji, default: k === slot })))),
      new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`home:pick:${slot}`).setPlaceholder('Pick one…')
        .addOptions(items.map((i) => ({ label: i.name, value: i.id, default: h.layout[slot] === i.id,
          description: h.owned.includes(i.id) ? (h.layout[slot] === i.id ? 'in your home now' : 'yours') : `${i.price} credits` })))),
      new ActionRowBuilder().addComponents(btn('home:back', 'Done', '✅', ButtonStyle.Success)),
    ],
  };
}

module.exports = {
  data: anywhere(new SlashCommandBuilder()
    .setName('home')
    .setDescription('Your home café: decorate it and visit other people\'s 🏡')
    .addSubcommand((s) => s.setName('view').setDescription('Your home café (or someone else\'s)').addUserOption((o) => o.setName('user').setDescription('Whose home')))
    .addSubcommand((s) => s.setName('decorate').setDescription('Decorate your home café'))
    .addSubcommand((s) => s.setName('visit').setDescription('Visit someone\'s home café').addUserOption((o) => o.setName('user').setDescription('Whose home').setRequired(true)))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand(false) ?? 'view';
    const u = interaction.options.getUser('user');
    if (sub === 'decorate') { await interaction.deferReply({ flags: eph }); return interaction.editReply(await decoView(interaction.user)); }
    if (sub === 'visit' || (u && u.id !== interaction.user.id)) {
      const host = u ?? interaction.user;
      if (host.bot) return interaction.reply({ content: '🏡 Bots live in the cloud, no home café there.', flags: eph });
      const h = await H.get(host.id);
      if (!h) return interaction.reply({ content: `🏡 **${name(host)}** hasn't opened a home café yet.`, flags: eph });
      const friends = await require('./friends').areFriends(interaction.user.id, host.id);
      if (!h.open && !friends) return interaction.reply({ content: `🔒 **${name(host)}**'s home café is open to friends only.`, flags: eph });
      await interaction.deferReply();
      const first = (await query('INSERT INTO home_visits (host, guest) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1', [host.id, interaction.user.id])).rowCount && host.id !== interaction.user.id;
      if (first) {
        await query('UPDATE homes SET visits = visits + 1 WHERE user_id = $1', [host.id]);
        await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ('0', $1, $2) ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $2`, [interaction.user.id, VISIT_GIFT]);
        require('../../lib/achieve').bump(interaction.user.id, 'visits', 1).catch(() => {});
        await require('../../lib/notes').add(host.id, `🏡 ${name(interaction.user)} visited your home café!`);
      }
      return interaction.editReply(await view(interaction.client, host, { self: false, note: first ? `you dropped by · +${VISIT_GIFT} credits for visiting` : 'you already visited today' }));
    }
    await interaction.deferReply();
    return interaction.editReply(await view(interaction.client, interaction.user));
  },

  components: {
    home: async (interaction, [action, a]) => {
      const me = interaction.user;
      if (action === 'deco') { await interaction.deferReply({ flags: eph }); return interaction.editReply(await decoView(me)); }
      if (action === 'back') { await interaction.deferUpdate(); return interaction.editReply({ ...(await view(interaction.client, me)), components: [] }); }
      if (action === 'slot') { await interaction.deferUpdate(); return interaction.editReply(await decoView(me, interaction.values[0])); }
      if (action === 'pick') {
        await interaction.deferUpdate();
        const id = interaction.values[0]; const it = H.ITEMS[id];
        if (!it || it.slot !== a) return interaction.editReply(await decoView(me, a));
        const h = await mine(me);
        let note = `✅ ${it.name} is in`;
        if (!h.owned.includes(id)) {
          const paid = await query("UPDATE wallets SET credits = credits - $2 WHERE guild_id = '0' AND user_id = $1 AND credits >= $2 RETURNING credits", [me.id, it.price]);
          if (!paid.rowCount) return interaction.editReply(await decoView(me, a, `🪙 ${it.name} costs **${it.price}** credits.`));
          await query('UPDATE homes SET owned = array_append(owned, $2) WHERE user_id = $1', [me.id, id]);
          note = `🛍️ bought ${it.name} for ${it.price} credits · ${paid.rows[0].credits} left`;
        }
        await query("UPDATE homes SET layout = layout || jsonb_build_object($2::text, $3::text) WHERE user_id = $1", [me.id, a, id]);
        return interaction.editReply(await decoView(me, a, note));
      }
      if (action === 'door') {
        await query('UPDATE homes SET open = NOT open WHERE user_id = $1', [me.id]);
        await interaction.deferUpdate();
        return interaction.editReply(await view(interaction.client, me));
      }
      if (action === 'name') {
        return interaction.showModal(new ModalBuilder().setCustomId('home:rename').setTitle('Name your home café').addComponents(new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('n').setLabel('Name').setStyle(TextInputStyle.Short).setMaxLength(40).setRequired(true).setPlaceholder('The Sleepy Fox'))));
      }
      if (action === 'rename') {
        const n = interaction.fields.getTextInputValue('n').trim();
        if (require('../../lib/wordfilter').isBad(n)) return interaction.reply({ content: '✏️ Let\'s pick a kinder name.', flags: eph });
        await mine(me); await query('UPDATE homes SET name = $2 WHERE user_id = $1', [me.id, n]);
        return interaction.reply({ content: `🏡 Your home café is now **${n}**.`, flags: eph });
      }
      if (action === 'heart') {
        if (a === me.id) return interaction.reply({ content: '💗 Hearts are for other people\'s homes!', flags: eph });
        const visited = (await query('SELECT hearted FROM home_visits WHERE host = $1 AND guest = $2 AND day = CURRENT_DATE', [a, me.id])).rows[0];
        if (!visited) return interaction.reply({ content: '💗 Visit first with **/home visit**.', flags: eph });
        const r = await query('UPDATE home_visits SET hearted = true WHERE host = $1 AND guest = $2 AND day = CURRENT_DATE AND NOT hearted RETURNING 1', [a, me.id]);
        if (!r.rowCount) return interaction.reply({ content: '💗 You already left a heart today.', flags: eph });
        await query('UPDATE homes SET hearts = hearts + 1 WHERE user_id = $1', [a]);
        return interaction.reply({ content: `💗 You left a heart at <@${a}>'s home café.`, allowedMentions: { parse: [] } });
      }
      if (action === 'note') {
        return interaction.showModal(new ModalBuilder().setCustomId(`home:notesave:${a}`).setTitle('Leave a note').addComponents(new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('n').setLabel('Your note (they\'ll see it)').setStyle(TextInputStyle.Short).setMaxLength(80).setRequired(true))));
      }
      if (action === 'notesave') {
        const n = interaction.fields.getTextInputValue('n').trim().replace(/\s+/g, ' ');
        if (require('../../lib/wordfilter').isBad(n) || await P.muted(me.id)) return interaction.reply({ content: '📝 Let\'s keep notes kind.', flags: eph });
        const r = await query('UPDATE home_visits SET note = $3 WHERE host = $1 AND guest = $2 AND day = CURRENT_DATE RETURNING 1', [a, me.id, n]);
        if (!r.rowCount) return interaction.reply({ content: '📝 Visit first with **/home visit**.', flags: eph });
        await require('../../lib/notes').add(a, `📝 ${name(me)} left a note at your home café: "${n}"`);
        return interaction.reply({ content: '📝 Note left!', flags: eph });
      }
      return interaction.deferUpdate();
    },
  },
};
