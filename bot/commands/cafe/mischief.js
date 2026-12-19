// Pet mischief: sometimes a pet knocks over a drink or steals a sweet from someone's tray.
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { WORLD } = require('../../lib/world'); // v1.3: players, pets, badges… are global
const { query } = require('../../db');
const { card } = require('../../lib/ui');
const { stamp } = require('../../lib/time');
const scheduler = require('../../lib/scheduler');
const { colors, emoji } = require('../../config');
const { ITEM, FRESH_HOURS, getCafe } = require('../../lib/cafe');
const { PETS, happinessNow } = require('../../lib/pets');

const RULES = {
  chance: 0.12, // share of served items that may get a visit
  activeHours: 6, // pets of people active this recently can show up
  answerMin: 30, // time the owner has to decide
  airiKindness: 0.5, // chance Airi replaces it for free when nobody pays (or it was your own pet)
};

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const SPILL = ['knocked over', 'bumped into', 'tipped over'];
const STEAL = ['stole', 'ran off with', 'sneakily ate'];

// Called when an order lands on a tray: maybe plan a visit from a pet
async function maybePlan(trayRow) {
  if (Math.random() > RULES.chance) return;
  const cafe = await getCafe(trayRow.guild_id);
  if (!cafe.mischief) return;
  const pets = await query(`SELECT 1 FROM pets p JOIN branch_members b ON b.user_id = p.user_id AND b.guild_id = $2
    WHERE p.guild_id = $1 AND b.last_seen > now() - interval '1 day' LIMIT 1`, [WORLD, trayRow.guild_id]);
  if (!pets.rowCount) return;
  const life = new Date(trayRow.expires_at).getTime() - Date.now();
  const at = Date.now() + 60e3 + Math.random() * Math.max(60e3, life - 5 * 60e3);
  await scheduler.schedule('pet.mischief', new Date(at), { trayId: trayRow.id });
}

async function givePlate(guildId, userId, item) {
  const expires = new Date(Date.now() + require('../../lib/cafelevel').freshMs(await getCafe(guildId), ITEM[item].type));
  await query('INSERT INTO tray (guild_id, user_id, item, made_by, expires_at) VALUES ($1, $2, $3, $4, $5)', [guildId, userId, item, 'airi', expires]);
}

// Returns null when it happened, or the reason it didn't (shown by /dev mischief)
async function strike(client, { trayId, test = false }) {
  const t = (await query('SELECT * FROM tray WHERE id = $1 AND expires_at > now()', [trayId])).rows[0];
  if (!t) return 'That tray item is gone (enjoyed, gifted or cold).'; // already enjoyed, gifted away or gone cold
  const today = await query('SELECT last_mishap FROM wallets WHERE guild_id = $1 AND user_id = $2 AND last_mishap = CURRENT_DATE', [WORLD, t.user_id]);
  if (today.rowCount && !test) return 'Already had a mishap today.'; // one mishap per person per day is plenty
  const cafe = await getCafe(t.guild_id);
  if (!cafe.is_open) return 'The café is closed.';
  if (!cafe.mischief) return 'Pet mischief is turned off for this café (turn it on in **/cafe open**).';

  // Pets of people who were around recently (their own pet included); hungrier pets are more likely
  const pets = (await query(
    `SELECT p.* FROM pets p JOIN branch_members b ON b.user_id = p.user_id AND b.guild_id = $4
     WHERE p.guild_id = $1 AND ($3 OR b.last_seen > now() - interval '1 day' OR p.user_id = $2)`,
    [WORLD, t.user_id, test, t.guild_id],
  )).rows.filter((p) => PETS[p.type]);
  if (!pets.length) return test ? 'There are no pets in this server yet. Adopt one with **/pet adopt**!' : 'No pets around.';
  const weights = pets.map((p) => 1 + (100 - happinessNow(p)) / 25);
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  const pet = pets.find((_, i) => (r -= weights[i]) <= 0) ?? pets[0];

  const gone = await query('DELETE FROM tray WHERE id = $1 RETURNING *', [trayId]);
  if (!gone.rowCount) return 'That tray item is gone.';
  await query('UPDATE wallets SET last_mishap = CURRENT_DATE WHERE guild_id = $1 AND user_id = $2', [WORLD, t.user_id]);
  await query('UPDATE pets SET mischief = mischief + 1 WHERE guild_id = $1 AND user_id = $2', [WORLD, pet.user_id]);

  const it = ITEM[t.item];
  const pt = PETS[pet.type];
  const did = it.type === 'drink' ? `${pick(SPILL)} ${it.emoji} the ${it.name} 💦` : `${pick(STEAL)} ${it.emoji} the ${it.name}`;
  const ch = cafe.channel_id ? await client.channels.fetch(cafe.channel_id).catch(() => null) : null;
  const own = pet.user_id === t.user_id;
  const m = await query(
    'INSERT INTO mishaps (guild_id, victim_id, owner_id, item, price, status) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
    [t.guild_id, t.user_id, pet.user_id, t.item, it.price, own ? 'own' : 'pending'],
  );

  if (own) {
    const kind = Math.random() < RULES.airiKindness;
    if (kind) await givePlate(t.guild_id, t.user_id, t.item);
    await ch?.send({
      content: `-# 🐾 Oh no! **${pet.name}** ${did} of <@${t.user_id}>… it was your own ${pt.kind} 😅${kind ? ' Airi felt sorry and made you a fresh one ☕' : ''}`,
      allowedMentions: { users: [t.user_id] },
    }).catch(() => {});
    return null;
  }

  await ch?.send({
    content: `-# 🐾 Oh no! <@${pet.user_id}>'s ${pt.emoji} **${pet.name}** ${did} of <@${t.user_id}>! Check your DMs, <@${pet.user_id}>…`,
    allowedMentions: { users: [t.user_id, pet.user_id] },
  }).catch(() => {});
  const owner = await client.users.fetch(pet.user_id).catch(() => null);
  const until = new Date(Date.now() + RULES.answerMin * 60e3);
  await owner?.send({
    embeds: [card(colors.pet).setAuthor({ name: `${cafe.name} · the barista` })
      .setTitle(`${pt.emoji} ${pet.name} caused a little trouble…`)
      .setDescription([
        `Your ${pt.name} **${pet.name}** ${did} that belonged to <@${t.user_id}>.`,
        '',
        `Would you like to pay **${it.price}** ${emoji.coins} so I can make them a fresh one?`,
        `-# Please decide ${stamp(until)}.`,
      ].join('\n'))],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`mishap:pay:${m.rows[0].id}`).setLabel(`Pay ${it.price} credits`).setEmoji('💸').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`mishap:refuse:${m.rows[0].id}`).setLabel("Sorry, I can't").setEmoji('🙈').setStyle(ButtonStyle.Secondary),
    )],
  }).catch(() => {});
  await scheduler.schedule('mishap.expire', until, { id: m.rows[0].id });
  return null;
}

// Nobody paid: maybe Airi steps in
async function settleUnpaid(client, mishap, why) {
  const cafe = await getCafe(mishap.guild_id);
  const ch = cafe.channel_id ? await client.channels.fetch(cafe.channel_id).catch(() => null) : null;
  const it = ITEM[mishap.item];
  if (Math.random() < RULES.airiKindness) {
    await givePlate(mishap.guild_id, mishap.victim_id, mishap.item);
    await ch?.send({ content: `-# ☕ ${why} so Airi made <@${mishap.victim_id}> a fresh ${it.emoji} ${it.name} on the house 💛`, allowedMentions: { users: [mishap.victim_id] } }).catch(() => {});
  } else {
    await ch?.send({ content: `-# 🙈 ${why} Sorry <@${mishap.victim_id}>, maybe next time!`, allowedMentions: { users: [mishap.victim_id] } }).catch(() => {});
  }
}

module.exports = {
  maybePlan,
  strike, // used by /dev mischief
  components: {
    mishap: async (interaction, [action, id]) => {
      await interaction.deferUpdate();
      const done = (text) => interaction.editReply({ components: [], content: text });
      const mm = (await query('SELECT * FROM mishaps WHERE id = $1', [Number(id)])).rows[0];
      if (!mm || mm.owner_id !== interaction.user.id) return done('This one is already settled.');
      if (action === 'pay') {
        const paid = await query(
          'UPDATE wallets SET credits = credits - $3 WHERE guild_id = $1 AND user_id = $2 AND credits >= $3 RETURNING credits',
          [WORLD, mm.owner_id, mm.price],
        );
        if (!paid.rowCount) return interaction.followUp({ content: `${emoji.coins} You don't have **${mm.price}** credits in that server right now.`, flags: MessageFlags.Ephemeral });
        const ok = await query("UPDATE mishaps SET status = 'paid' WHERE id = $1 AND status = 'pending' RETURNING *", [mm.id]);
        if (!ok.rowCount) {
          await query('UPDATE wallets SET credits = credits + $3 WHERE guild_id = $1 AND user_id = $2', [WORLD, mm.owner_id, mm.price]);
          return done('This one is already settled.');
        }
        await givePlate(mm.guild_id, mm.victim_id, mm.item);
        await query('UPDATE cafes SET till = till + $2, total_sales = total_sales + $2 WHERE guild_id = $1', [mm.guild_id, mm.price]);
        const cafe = await getCafe(mm.guild_id);
        const ch = cafe.channel_id ? await interaction.client.channels.fetch(cafe.channel_id).catch(() => null) : null;
        await ch?.send({ content: `-# 💸 <@${mm.owner_id}> paid for the damage, and <@${mm.victim_id}> got a fresh ${ITEM[mm.item].emoji} ${ITEM[mm.item].name}. So kind! 💛`, allowedMentions: { users: [mm.victim_id] } }).catch(() => {});
        return done(`💛 Thank you! You paid **${mm.price}** credits and they got a fresh ${ITEM[mm.item].name}.`);
      }
      if (action === 'refuse') {
        const ok = await query("UPDATE mishaps SET status = 'refused' WHERE id = $1 AND status = 'pending' RETURNING *", [mm.id]);
        if (!ok.rowCount) return done('This one is already settled.');
        await settleUnpaid(interaction.client, ok.rows[0], `<@${mm.owner_id}> couldn't pay this time,`);
        return done("🙈 That's okay, accidents happen!");
      }
    },
  },
  setup() {
    scheduler.on('pet.mischief', strike);
    scheduler.on('mishap.expire', async (client, { id }) => {
      const r = await query("UPDATE mishaps SET status = 'expired' WHERE id = $1 AND status = 'pending' RETURNING *", [id]);
      if (r.rowCount) await settleUnpaid(client, r.rows[0], 'Nobody answered,');
    });
  },
};
