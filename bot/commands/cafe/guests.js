// Visiting guests: now and then someone walks in and asks for something. Bring it from your tray for a reward.
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, MessageFlags, Events } = require('discord.js');
const { WORLD } = require('../../lib/world'); // v1.3: players, pets, badges… are global
const { query } = require('../../db');
const scheduler = require('../../lib/scheduler');
const { stamp } = require('../../lib/time');
const { ITEM, getCafe } = require('../../lib/cafe');
const levels = require('../../lib/cafelevel');
const badges = require('../../lib/badges');

const RULES = { everyMin: 20, chance: 0.35, gapHours: 3, stayMin: 45, xp: 20, rewardX: 2, minReward: 10 };

const WISHES = {
  warm: { say: 'Could I have something warm to hold, please?', any: ['hot', 'warm'] },
  cold: { say: "Something cold, please. It's been a long walk!", any: ['cold'] },
  chocolate: { say: 'Anything with chocolate would make my day.', any: ['chocolate'] },
  cinnamon: { say: 'Do you have something with cinnamon?', any: ['cinnamon'] },
  fruity: { say: 'Something fruity, if you have it!', any: ['fruity', 'citrus'] },
  tea: { say: 'A nice cup of tea, please.', any: ['tea'] },
  strong: { say: 'The strongest coffee you have. Long night ahead…', any: ['strong'] },
  creamy: { say: 'Something soft and creamy, please.', any: ['creamy', 'whipped'] },
  pastry: { say: 'A pastry to go with my book?', any: ['baked'] },
  nutty: { say: 'Something nutty, please!', any: ['nutty'] },
  spiced: { say: 'Something spiced and cozy for this weather.', any: ['spiced'] },
  green: { say: 'Something green, please. I hear matcha is nice here!', any: ['green'] },
  house: { say: "Your house special, please. The one only you make!", house: true },
};
const GUESTS = [
  'a traveller with a big backpack 🎒', 'an old man with a newspaper 📰', 'a student cramming for exams 📚',
  'a painter with paint on her sleeves 🎨', 'a sleepy night-shift nurse 🩺', 'a tourist with a crumpled map 🗺️',
  'a musician with a guitar case 🎸', 'a girl and her grandma 👵', 'a writer with an old typewriter ⌨️', 'a delivery rider taking a break 🛵',
];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

const matches = (wish, item) => Boolean(item) && (wish.house ? item.custom === true : (item.tags ?? []).some((t) => wish.any.includes(t)));

async function visit(client, cafe) {
  const house = require('../../lib/housedrinks').listFor(cafe.guild_id);
  const kinds = Object.keys(WISHES).filter((k) => k !== 'house' || house.length);
  const kind = pick(kinds);
  const guest = pick(GUESTS);
  const ch = await client.channels.fetch(cafe.channel_id).catch(() => null);
  if (!ch) return;
  const until = new Date(Date.now() + RULES.stayMin * 60e3);
  const g = (await query(
    'INSERT INTO guest_requests (guild_id, kind, guest, channel_id, expires_at) VALUES ($1, $2, $3, $4, $5) RETURNING *',
    [cafe.guild_id, kind, guest, ch.id, until])).rows[0];
  const msg = await ch.send({
    content: [
      `🧳 **A guest walks in:** ${guest}`,
      `> *"${WISHES[kind].say}"*`,
      `-# Bring them something from your **/tray** · reward: twice its price and café XP · they leave ${stamp(until)}`,
    ].join('\n'),
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`guest:bring:${g.id}`).setLabel('Bring something').setEmoji('🍽️').setStyle(ButtonStyle.Secondary),
    )],
  }).catch(() => null);
  if (!msg) return;
  await query('UPDATE guest_requests SET message_id = $2 WHERE id = $1', [g.id, msg.id]);
  await scheduler.schedule('guest.leave', until, { id: g.id });
}

async function tick(client) {
  const r = await query(
    `SELECT c.* FROM cafes c WHERE c.is_open AND c.channel_id IS NOT NULL
       AND (c.last_guest IS NULL OR c.last_guest < now() - make_interval(hours => $1))
       AND EXISTS (SELECT 1 FROM branch_members b WHERE b.guild_id = c.guild_id AND b.last_seen > now() - interval '30 minutes')`,
    [RULES.gapHours]);
  for (const cafe of r.rows) {
    if (Math.random() > RULES.chance) continue;
    const ok = await query(
      'UPDATE cafes SET last_guest = now() WHERE guild_id = $1 AND (last_guest IS NULL OR last_guest < now() - make_interval(hours => $2)) RETURNING 1',
      [cafe.guild_id, RULES.gapHours]);
    if (ok.rowCount) await visit(client, cafe).catch((e) => console.error('[guests]', e.message));
  }
}

module.exports = {
  visit, // used by /dev guest
  components: {
    guest: async (interaction, [action, id, trayId]) => {
      const g = (await query('SELECT * FROM guest_requests WHERE id = $1', [Number(id)])).rows[0];
      const gone = !g || g.served_by || new Date(g.expires_at) < new Date();
      if (gone) return interaction.reply({ content: '🧳 This guest has already been looked after.', flags: MessageFlags.Ephemeral });
      const wish = WISHES[g.kind];

      if (action === 'bring') {
        const tray = (await query('SELECT * FROM tray WHERE guild_id = $1 AND user_id = $2 AND expires_at > now() ORDER BY created_at',
          [g.guild_id, interaction.user.id])).rows.filter((t) => matches(wish, ITEM[t.item]));
        if (!tray.length) {
          return interaction.reply({ content: "🍽️ Nothing on your tray fits what they asked for. Order something that does with **/order**, then come back!", flags: MessageFlags.Ephemeral });
        }
        return interaction.reply({
          content: `🧳 *"${wish.say}"*\nWhat will you bring them?`,
          components: [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`guest:give:${g.id}`)
            .setPlaceholder('Pick from your tray…')
            .addOptions(tray.slice(0, 25).map((t) => ({ label: ITEM[t.item].name, value: String(t.id), emoji: ITEM[t.item].emoji?.startsWith('<') ? undefined : ITEM[t.item].emoji }))))],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (action === 'give') {
        await interaction.deferUpdate();
        const tid = Number(interaction.values?.[0] ?? trayId);
        const t = (await query('SELECT * FROM tray WHERE id = $1 AND user_id = $2 AND expires_at > now()', [tid, interaction.user.id])).rows[0];
        if (!t || !matches(wish, ITEM[t.item])) return interaction.editReply({ content: '🍽️ That item is gone from your tray.', components: [] });
        const won = await query(
          'UPDATE guest_requests SET served_by = $2, item = $3 WHERE id = $1 AND served_by IS NULL AND expires_at > now() RETURNING *',
          [g.id, interaction.user.id, t.item]);
        if (!won.rowCount) return interaction.editReply({ content: '🧳 Someone else got there first!', components: [] });
        await query('DELETE FROM tray WHERE id = $1', [t.id]);
        const it = ITEM[t.item];
        const reward = Math.max(RULES.minReward, it.price * RULES.rewardX);
        await query(
          `UPDATE wallets SET credits = credits + $3, guests_served = guests_served + 1 WHERE guild_id = $1 AND user_id = $2`,
          [WORLD, interaction.user.id, reward]);
        const grew = await levels.gain(g.guild_id, RULES.xp, { served: false });
        const cafe = await getCafe(g.guild_id);
        levels.announce(interaction.client, cafe, grew.up).catch(() => {});
        const ch = await interaction.client.channels.fetch(g.channel_id).catch(() => null);
        const msg = await ch?.messages.fetch(g.message_id).catch(() => null);
        await msg?.edit({
          content: `🧳 ~~A guest walked in: ${g.guest}~~\n-# ✅ <@${interaction.user.id}> brought them ${it.emoji} **${it.name}**. They left with a big smile 😊 (+${reward} credits)`,
          components: [], allowedMentions: { parse: [] },
        }).catch(() => {});
        await badges.announce(ch, interaction.user.id, await badges.award(g.guild_id, interaction.user.id, 'host'));
        return interaction.editReply({ content: `😊 They loved it! You earned **${reward}** credits, and the café got ${RULES.xp} XP.`, components: [] });
      }
    },
  },

  setup(client) {
    scheduler.on('guest.leave', async (c, { id }) => {
      const g = (await query('SELECT * FROM guest_requests WHERE id = $1 AND served_by IS NULL', [id])).rows[0];
      if (!g) return;
      const ch = await c.channels.fetch(g.channel_id).catch(() => null);
      const msg = await ch?.messages.fetch(g.message_id).catch(() => null);
      await msg?.edit({ content: `🧳 ~~A guest walked in: ${g.guest}~~\n-# They finished their book and wandered off. Maybe next time!`, components: [] }).catch(() => {});
    });
    client.once(Events.ClientReady, () => {
      setInterval(() => tick(client).catch((e) => console.error('[guests]', e.message)), RULES.everyMin * 60e3);
    });
  },
};
