// Little things that make the café feel alive: welcome-backs, a busy room, lost & found, wandering pets.
const { Events, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { WORLD } = require('../../lib/world'); // v1.3: players, pets, badges… are global
const { query } = require('../../db');
const { getCafe, ITEM } = require('../../lib/cafe');
const { touchWallet } = require('../../lib/economy');
const badges = require('../../lib/badges');

const RULES = {
  welcomeBackDays: 14,
  packed: { messages: 30, windowMin: 10, cooldownH: 6 },
  lost: { chance: 1 / 150, cooldownH: 3, min: 10, max: 25 },
  wander: { everyMin: 30, chance: 0.25, recentMin: 30 },
};
const LOST = ['a cozy knitted scarf 🧣', 'a library card 📇', 'a polka-dot umbrella ☂️', 'a single earring 💎', 'a shiny coin 🪙',
  'a little notebook 📓', 'a pair of round glasses 👓', 'a hair clip shaped like a strawberry 🍓', 'a pressed flower bookmark 🌸', 'a tiny keychain bear 🧸'];
const WANDER = [
  (pet, u) => `💤 **${pet}** fell asleep on <@${u}>'s lap`,
  (pet, u) => `🐾 **${pet}** is following <@${u}> around the café`,
  (pet, u) => `😺 **${pet}** is sitting very politely next to <@${u}>'s cup…`,
  (pet, u) => `🧶 **${pet}** found a ball of yarn under <@${u}>'s chair`,
  (pet, u) => `🌙 **${pet}** curled up by the window, watching the snow with <@${u}>`,
];

const seen = new Map(); // `${guild}:${user}` -> last time we wrote last_seen
const recent = new Map(); // guild -> [{ at, user, channel }]
const lastPacked = new Map();
const lastLost = new Map();
const cafes = new Map(); // guild -> { cafe, until }

async function cafeOf(guildId) {
  const c = cafes.get(guildId);
  if (c && c.until > Date.now()) return c.cafe;
  const cafe = await getCafe(guildId);
  cafes.set(guildId, { cafe, until: Date.now() + 60_000 });
  return cafe;
}

const pick = (a) => a[Math.floor(Math.random() * a.length)];

async function onMessage(message) {
  if (message.author.bot || !message.inGuild()) return;
  const gid = message.guildId;
  const cafe = await cafeOf(gid);
  if (!cafe.is_open) return;
  const now = Date.now();

  // Remember who's around (for the busy room and wandering pets)
  const list = (recent.get(gid) ?? []).filter((x) => now - x.at < 30 * 60e3);
  list.push({ at: now, user: message.author.id, channel: message.channelId });
  recent.set(gid, list);

  // Welcome back after a long time away
  const k = `${gid}:${message.author.id}`;
  if (now - (seen.get(k) ?? 0) > 10 * 60e3) {
    seen.set(k, now);
    await touchWallet(gid, message.author.id);
    const r = await query(
      `WITH old AS (SELECT last_seen FROM branch_members WHERE guild_id = $1 AND user_id = $2)
       INSERT INTO branch_members (guild_id, user_id, last_seen) VALUES ($1, $2, now())
       ON CONFLICT (guild_id, user_id) DO UPDATE SET last_seen = now()
       RETURNING (SELECT last_seen FROM old) AS before`, [gid, message.author.id]);
    const before = r.rows[0]?.before;
    if (before && now - new Date(before).getTime() > RULES.welcomeBackDays * 86400e3) {
      const u = (await query(
        `SELECT item, count(*)::int AS n FROM orders WHERE guild_id = $1 AND user_id = $2 AND status = 'served'
         GROUP BY item ORDER BY n DESC LIMIT 1`, [gid, message.author.id])).rows[0];
      const usual = u?.n >= 2 ? ` Your usual ${ITEM[u.item].emoji} ${ITEM[u.item].name}?` : '';
      await message.channel.send({ content: `-# ☕ Welcome back, **${message.member?.displayName ?? message.author.username}**! It's been a while, we missed you.${usual} 💛`, allowedMentions: { parse: [] } }).catch(() => {});
    }
  }

  if (message.channelId !== cafe.channel_id) return;

  // A busy room
  const inCafe = list.filter((x) => x.channel === cafe.channel_id && now - x.at < RULES.packed.windowMin * 60e3);
  if (inCafe.length >= RULES.packed.messages && now - (lastPacked.get(gid) ?? 0) > RULES.packed.cooldownH * 3600e3) {
    lastPacked.set(gid, now);
    const h = new Date().getUTCHours();
    const when = h < 5 ? 'tonight' : h < 12 ? 'this morning' : h < 18 ? 'this afternoon' : 'tonight';
    await message.channel.send({ content: `-# ☕ The café is packed ${when}! Airi is running between the tables 🏃‍♀️` }).catch(() => {});
  }

  // Lost & found
  if (Math.random() < RULES.lost.chance && now - (lastLost.get(gid) ?? 0) > RULES.lost.cooldownH * 3600e3) {
    lastLost.set(gid, now);
    const reward = RULES.lost.min + Math.floor(Math.random() * (RULES.lost.max - RULES.lost.min + 1));
    const thing = pick(LOST);
    const r = await query('INSERT INTO lost_found (guild_id, thing, reward) VALUES ($1, $2, $3) RETURNING id', [gid, thing, reward]);
    await message.channel.send({
      content: `-# 🔎 Airi found ${thing} under a table… does it belong to anyone?`,
      components: [new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`lost:claim:${r.rows[0].id}`).setLabel("That's mine!").setEmoji('🙋').setStyle(ButtonStyle.Secondary),
      )],
    }).catch(() => {});
  }
}

// Every half hour, maybe a pet wanders over to someone
async function wander(client) {
  for (const [gid, list] of recent) {
    const now = Date.now();
    const fresh = list.filter((x) => now - x.at < RULES.wander.recentMin * 60e3);
    if (fresh.length < 2 || Math.random() > RULES.wander.chance) continue;
    const cafe = await cafeOf(gid);
    if (!cafe.is_open || !cafe.channel_id) continue;
    const users = [...new Set(fresh.map((x) => x.user))];
    const pets = (await query('SELECT * FROM pets WHERE guild_id = $1 AND user_id = ANY($2)', [WORLD, users])).rows;
    if (!pets.length) continue;
    const pet = pick(pets);
    const ch = await require('../../lib/cafelog').logChannel(client, gid);
    await ch?.send({ content: `-# ${pick(WANDER)(pet.name, pick(users))}`, allowedMentions: { parse: [] } }).catch(() => {});
  }
}

module.exports = {
  components: {
    lost: async (interaction, [, id]) => {
      await interaction.deferUpdate();
      const r = await query('UPDATE lost_found SET claimed_by = $2 WHERE id = $1 AND claimed_by IS NULL RETURNING *', [Number(id), interaction.user.id]);
      if (!r.rowCount) return interaction.followUp({ content: '🔎 Someone already claimed it!', flags: MessageFlags.Ephemeral });
      const f = r.rows[0];
      await query(
        `INSERT INTO wallets (guild_id, user_id, credits) VALUES ($1, $2, $3)
         ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $3`, [WORLD, interaction.user.id, f.reward]);
      await interaction.editReply({
        content: `-# 🔎 <@${interaction.user.id}> claimed ${f.thing} and found **${f.reward}** credits in the pocket! 💛`,
        components: [], allowedMentions: { parse: [] },
      });
      await badges.announce(interaction.channel, interaction.user.id, await badges.award(f.guild_id, interaction.user.id, 'finder'));
    },
  },
  setup(client) {
    client.on(Events.MessageCreate, (m) => onMessage(m).catch((e) => console.error('[life]', e.message)));
    client.once(Events.ClientReady, () => {
      setInterval(() => wander(client).catch((e) => console.error('[wander]', e.message)), RULES.wander.everyMin * 60e3);
    });
  },
};
