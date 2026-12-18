const {
  SlashCommandBuilder, MessageFlags, ActionRowBuilder, StringSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle,
} = require('discord.js');
const { WORLD } = require('../../lib/world'); // v1.3: players, pets, badges… are global
const { query } = require('../../db');
const { card, bar, plural } = require('../../lib/ui');
const { stamp } = require('../../lib/time');
const { colors, emoji } = require('../../config');
const { ITEM, getCafe, closedText } = require('../../lib/cafe');
const { PETS, CARE, happinessNow, mood, getPet } = require('../../lib/pets');
const badges = require('../../lib/badges');
const { petCard: petCardImage } = require('../../lib/petcard');
const shop = require('../../lib/petshop');

const NAME_OK = /^[\p{L}\p{N} '._-]{1,20}$/u;

// The pet's card: a picture with the stats on the chalkboard, plus the live bits as two small lines (v1.1 style)
async function petView(p, owner) {
  const t = PETS[p.type];
  const life = require('../../lib/petlife');
  const h = happinessNow(p);
  const m = mood(h);
  const need = p.level * CARE.xpPerLevel;
  const next = p.fed_at ? new Date(p.fed_at).getTime() + CARE.feedCooldownMin * 60e3 : 0;
  const ownerName = owner.displayName ?? owner.username;
  const st = life.stage(p.level);
  const trip = life.onTrip(p) ? `🧭 exploring, back ${stamp(p.trip_until)}` : next > Date.now() ? `next meal ${stamp(next)}` : '**hungry now!** use /pet feed';
  const pic = await petCardImage({
    type: p.type, wearing: p.wearing, name: p.name, owner: ownerName, species: t.name, level: p.level,
    happiness: h, mood: m.label, xp: p.xp, need, fav: ITEM[t.fav].name, tricks: (p.tricks ?? []).map((k) => shop.TRICKS[k]?.name).filter(Boolean),
  });
  const lines = [
    `${t.emoji} **${p.name}** · ${st.emoji} ${st.name.toLowerCase()} ${t.name.toLowerCase()} · ${m.emoji} ${m.label.toLowerCase()}`,
    `-# ${trip}${p.job ? ` · ${life.JOBS[p.job].emoji} café ${life.JOBS[p.job].name.toLowerCase()}` : ''} · ${plural(p.meals, 'meal')} · ${p.trips ?? 0} expedition${p.trips === 1 ? '' : 's'}${(p.souvenirs ?? []).length ? ` · ${p.souvenirs.length} souvenir${p.souvenirs.length === 1 ? '' : 's'}` : ''}`,
  ];
  if (!pic) lines.push(`-# level ${p.level} · happiness ${h}% · XP ${p.xp}/${need} · loves ${ITEM[t.fav].name}`);
  return { content: lines.join('\n'), embeds: [], files: pic ? [pic] : [], allowedMentions: { parse: [] } };
}

// The shop: one menu with everything, owned things marked
async function shopView(gid, uid, p, note = '') {
  const w = await query('SELECT credits FROM wallets WHERE guild_id = $1 AND user_id = $2', [WORLD, uid]);
  const credits = w.rows[0]?.credits ?? 0;
  const owned = p.owned ?? [];
  const opts = [
    ...Object.entries(shop.SNACKS).map(([k, x]) => ({ label: `${x.name} · ${x.price} credits`, value: `snack:${k}`, emoji: x.emoji,
      description: `Snack: +${x.happy} happiness, +${x.xp} XP (you have ${p.snacks?.[k] ?? 0})` })),
    ...Object.entries(shop.TOYS).map(([k, x]) => ({ label: `${x.name} · ${owned.includes(k) ? 'owned' : `${x.price} credits`}`, value: `toy:${k}`, emoji: x.emoji,
      description: 'Toy: play with /pet play for happiness and XP' })),
    ...Object.entries(shop.WEAR).map(([k, x]) => ({ label: `${x.name} · ${owned.includes(k) ? 'owned' : `${x.price} credits`}`, value: `wear:${k}`, emoji: x.emoji,
      description: 'Wear: shows on your pet\'s card' })),
  ];
  return {
    content: [`🛍️ **Pet shop** · you have **${credits}** credits`, note, '-# Snacks feed your pet, toys are for **/pet play**, and things to wear show on the card (**/pet wear**).'].filter(Boolean).join('\n'),
    components: [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('pet:buy').setPlaceholder('Buy something…').addOptions(opts))],
  };
}

// Tricks: what's learned, what's being learned, what can be started
function trainView(p, note = '') {
  const lines = Object.entries(shop.TRICKS).map(([k, t]) => {
    if (p.tricks?.includes(k)) return `${t.emoji} **${t.name}** · learned ✅`;
    if (p.training === k) return `${t.emoji} **${t.name}** · lesson ${p.lessons}/${t.lessons}`;
    if (p.level < t.level) return `🔒 ${t.name} · needs level ${t.level}`;
    return `${t.emoji} ${t.name} · ${t.price} credits, ${t.lessons} lessons`;
  });
  const can = Object.entries(shop.TRICKS).filter(([k, t]) => !p.tricks?.includes(k) && p.level >= t.level);
  return {
    content: [`🎓 **${p.name}'s tricks**`, note, ...lines, '-# One lesson an hour. Learned tricks sometimes get shown off in the café (and earn tips!).'].filter(Boolean).join('\n'),
    components: can.length ? [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('pet:train').setPlaceholder('Give a lesson…')
      .addOptions(can.map(([k, t]) => ({ label: p.training === k ? `${t.name} (next lesson)` : `${t.name} · ${t.price} credits to start`, value: k, emoji: t.emoji }))))] : [],
  };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('pet')
    .setDescription('Adopt, feed and visit your café pet 🐾')
    .setDMPermission(false)
    .addSubcommand((s) => s.setName('view').setDescription("See your pet (or someone else's)")
      .addUserOption((o) => o.setName('user').setDescription('Whose pet? (yours if empty)')))
    .addSubcommand((s) => s.setName('adopt').setDescription('Adopt a pet for this server'))
    .addSubcommand((s) => s.setName('feed').setDescription('Feed your pet a sweet from your tray'))
    .addSubcommand((s) => s.setName('rename').setDescription('Give your pet a new name'))
    .addSubcommand((s) => s.setName('shop').setDescription('Buy snacks, toys and cute things to wear for your pet'))
    .addSubcommand((s) => s.setName('play').setDescription('Play with your pet (needs a toy from the shop)'))
    .addSubcommand((s) => s.setName('train').setDescription('Teach your pet a trick, one lesson an hour'))
    .addSubcommand((s) => s.setName('wear').setDescription('Choose what your pet wears'))
    .addSubcommand((s) => s.setName('explore').setDescription('Send your pet on an expedition: they come back with finds and a story')
      .addIntegerOption((o) => o.setName('hours').setDescription('How long').setRequired(true).addChoices({ name: '2 hours · 1 find', value: 2 }, { name: '4 hours · 2 finds', value: 4 }, { name: '8 hours · 3 finds', value: 8 }, { name: '12 hours · travel to another café, bring back a postcard', value: 12 })))
    .addSubcommand((s) => s.setName('job').setDescription('Give your pet a job in the café')
      .addStringOption((o) => o.setName('job').setDescription('Which job').setRequired(true).addChoices(
        { name: '👋 Greeter · +2 on regulars\' tips for you', value: 'greeter' }, { name: '🐭 Pantry guard · one batch keeps a day longer each morning', value: 'mouser' },
        { name: '🎶 Singer · regulars visit more often', value: 'singer' }, { name: '🛋️ No job', value: 'none' })))
    .addSubcommand((s) => s.setName('playdate').setDescription('A playdate with someone else\'s pet')
      .addUserOption((o) => o.setName('with').setDescription('Whose pet').setRequired(true))),

  async execute(interaction) {
    const cafe = await getCafe(interaction.guildId);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    const sub = interaction.options.getSubcommand();
    const gid = interaction.guildId;
    const uid = interaction.user.id;

    if (sub === 'view') {
      const user = interaction.options.getUser('user') ?? interaction.user;
      const p = await getPet(gid, user.id);
      if (!p) {
        return interaction.reply({
          content: user.id === uid ? "🐾 You don't have a pet here yet. Adopt one with **/pet adopt**!" : `🐾 **${user.username}** doesn't have a pet here yet.`,
          flags: MessageFlags.Ephemeral,
        });
      }
      await interaction.deferReply();
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      return interaction.editReply(await petView(p, member ?? user));
    }

    if (sub === 'adopt') {
      if (await getPet(gid, uid)) return interaction.reply({ content: '🐾 You already have a pet here. One is plenty of fur to brush!', flags: MessageFlags.Ephemeral });
      return interaction.reply({
        content: '🐾 Who would you like to bring home?',
        components: [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('pet:choose').setPlaceholder('Pick a pet…')
          .addOptions(Object.entries(PETS).map(([id, t]) => ({
            label: t.name, value: id, description: `${t.price ? `${t.price} credits · ` : 'free · '}loves ${ITEM[t.fav].name}`, emoji: t.emoji,
          }))))],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'rename') {
      const p = await getPet(gid, uid);
      if (!p) return interaction.reply({ content: '🐾 Adopt a pet first with **/pet adopt**!', flags: MessageFlags.Ephemeral });
      return interaction.showModal(new ModalBuilder().setCustomId('pet:rename').setTitle('A new name').addComponents(
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('name').setLabel('Name').setStyle(TextInputStyle.Short)
          .setMinLength(1).setMaxLength(20).setValue(p.name)),
      ));
    }

    if (sub === 'shop') {
      const p = await getPet(gid, uid);
      if (!p) return interaction.reply({ content: '🐾 Adopt a pet first with **/pet adopt**!', flags: MessageFlags.Ephemeral });
      return interaction.reply({ ...(await shopView(gid, uid, p)), flags: MessageFlags.Ephemeral });
    }

    if (sub === 'explore') {
      const r = await require('../../lib/petlife').startTrip(gid, uid, interaction.options.getInteger('hours'));
      return interaction.reply({ content: r.text, flags: MessageFlags.Ephemeral });
    }
    if (sub === 'job') {
      const r = await require('../../lib/petlife').setJob(gid, uid, interaction.options.getString('job'));
      return interaction.reply({ content: r.text, flags: MessageFlags.Ephemeral });
    }
    if (sub === 'playdate') {
      const other = interaction.options.getUser('with');
      if (other.id === uid) return interaction.reply({ content: '🐾 Your pet loves you, but a playdate needs a friend!', flags: MessageFlags.Ephemeral });
      const r = await require('../../lib/petlife').playdate(gid, uid, other.id);
      if (r.public) return interaction.reply({ content: r.public, allowedMentions: { users: [other.id] } });
      return interaction.reply({ content: r.text, flags: MessageFlags.Ephemeral });
    }
    if (['play', 'train', 'feed'].includes(sub)) {
      const p0 = await getPet(gid, uid);
      if (p0) require('../../lib/achieve').bump(uid, 'pet_care', 1).catch(() => {});
      if (require('../../lib/petlife').onTrip(p0)) return interaction.reply({ content: `🧭 **${p0.name}** is out exploring, back <t:${Math.floor(new Date(p0.trip_until) / 1000)}:R>.`, flags: MessageFlags.Ephemeral });
    }
    if (sub === 'play') {
      const r = await shop.play(gid, uid);
      if (r.public) await interaction.channel?.send({ content: r.public, allowedMentions: { parse: [] } }).catch(() => {});
      return interaction.reply({ content: r.text, flags: MessageFlags.Ephemeral });
    }

    if (sub === 'train') {
      const p = await getPet(gid, uid);
      if (!p) return interaction.reply({ content: '🐾 Adopt a pet first with **/pet adopt**!', flags: MessageFlags.Ephemeral });
      return interaction.reply({ ...trainView(p), flags: MessageFlags.Ephemeral });
    }

    if (sub === 'wear') {
      const p = await getPet(gid, uid);
      if (!p) return interaction.reply({ content: '🐾 Adopt a pet first with **/pet adopt**!', flags: MessageFlags.Ephemeral });
      const mine = (p.owned ?? []).filter((x) => shop.WEAR[x]);
      if (!mine.length) return interaction.reply({ content: '🎀 Nothing to wear yet. Find something cute in **/pet shop**!', flags: MessageFlags.Ephemeral });
      return interaction.reply({
        content: `🎀 What should **${p.name}** wear?`,
        components: [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('pet:wear').setPlaceholder('Pick something…')
          .addOptions([...mine.map((x) => ({ label: shop.WEAR[x].name, value: x, emoji: shop.WEAR[x].emoji, default: p.wearing === x })),
            { label: 'Nothing', value: 'none', emoji: '✖️', default: !p.wearing }]))],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'feed') {
      const p = await getPet(gid, uid);
      if (!p) return interaction.reply({ content: '🐾 Adopt a pet first with **/pet adopt**!', flags: MessageFlags.Ephemeral });
      const next = p.fed_at ? new Date(p.fed_at).getTime() + CARE.feedCooldownMin * 60e3 : 0;
      if (next > Date.now()) return interaction.reply({ content: `🐾 **${p.name}** is still full. Next meal ${stamp(next)}.`, flags: MessageFlags.Ephemeral });
      const sweets = (await query(
        'SELECT * FROM tray WHERE guild_id = $1 AND user_id = $2 AND expires_at > now() ORDER BY expires_at', [gid, uid],
      )).rows.filter((t) => ITEM[t.item]?.type === 'sweet');
      const snacks = Object.entries(p.snacks ?? {}).filter(([k, n]) => n > 0 && shop.SNACKS[k]);
      if (!sweets.length && !snacks.length) {
        return interaction.reply({ content: `🍪 Pets only eat sweets, and there are none on your tray. Order one with **/order** (${p.name} loves a ${ITEM[PETS[p.type].fav].name}!).`, flags: MessageFlags.Ephemeral });
      }
      return interaction.reply({
        content: `🐾 What should **${p.name}** have?`,
        components: [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('pet:feedpick').setPlaceholder('Pick a sweet…')
          .addOptions([...snacks.map(([k, n]) => ({ label: `${shop.SNACKS[k].name} (${n} left)`, value: `snack:${k}`, emoji: shop.SNACKS[k].emoji })),
            ...sweets.map((t) => ({
              label: ITEM[t.item].name + (t.item === PETS[p.type].fav ? ' (favourite!)' : ''), value: String(t.id), emoji: ITEM[t.item].emoji,
            }))].slice(0, 25)))],
        flags: MessageFlags.Ephemeral,
      });
    }
  },

  components: {
    pet: async (interaction, [action, type]) => {
      const gid = interaction.guildId;
      const uid = interaction.user.id;

      if (action === 'choose') {
        const t = interaction.values[0];
        const price = PETS[t]?.price ?? 0;
        if (price && (await require('../../lib/players').credits(uid)) < price) {
          return interaction.update({ content: `🐾 A ${PETS[t].name} needs **${price}** credits to adopt · the first nine pets are free!`, components: [] });
        }
        return interaction.showModal(new ModalBuilder().setCustomId(`pet:name:${t}`).setTitle(`Name your ${PETS[t].name}`).addComponents(
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('name').setLabel('Name')
            .setStyle(TextInputStyle.Short).setMinLength(1).setMaxLength(20).setPlaceholder('Biscuit')),
        ));
      }

      if (action === 'name' || action === 'rename') {
        const name = interaction.fields.getTextInputValue('name').trim();
        if (!NAME_OK.test(name)) {
          return interaction.reply({ content: '✏️ Names can be 1 to 20 letters, numbers, spaces and . \' _ -', flags: MessageFlags.Ephemeral });
        }
        if (action === 'rename') {
          await query('UPDATE pets SET name = $3 WHERE guild_id = $1 AND user_id = $2', [WORLD, uid, name]);
          return interaction.reply({ content: `✏️ Your pet is now called **${name}**!`, flags: MessageFlags.Ephemeral });
        }
        const price = PETS[type]?.price ?? 0;
        if (price) {
          const paid = await query('UPDATE wallets SET credits = credits - $3 WHERE guild_id = $1 AND user_id = $2 AND credits >= $3 RETURNING 1', [WORLD, uid, price]);
          if (!paid.rowCount) return interaction.reply({ content: `🐾 You need **${price}** credits to adopt a ${PETS[type].name}.`, flags: MessageFlags.Ephemeral });
        }
        const r = await query(
          'INSERT INTO pets (guild_id, user_id, type, name) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING *',
          [WORLD, uid, type, name],
        );
        if (!r.rowCount) {
          if (price) await query('UPDATE wallets SET credits = credits + $3 WHERE guild_id = $1 AND user_id = $2', [WORLD, uid, price]);
          return interaction.reply({ content: '🐾 You already have a pet.', flags: MessageFlags.Ephemeral });
        }
        await interaction.update({ content: '🎉 Welcome home!', components: [] }).catch(() => {});
        await interaction.followUp({ ...(await petView(r.rows[0], interaction.member)), flags: MessageFlags.Ephemeral });
        await interaction.channel?.send({
          content: `-# 🐾 **${interaction.member.displayName}** adopted **${name}** the ${PETS[type].emoji} ${PETS[type].name}! Say hi!`,
          allowedMentions: { parse: [] },
        }).catch(() => {});
        await badges.announce(interaction.channel, uid, await badges.award(gid, uid, 'pet_parent'));
        return;
      }

      if (action === 'buy') {
        await interaction.deferUpdate();
        const [kind, id] = interaction.values[0].split(':');
        const err = await shop.buy(gid, uid, kind, id);
        const p = await getPet(gid, uid);
        const it = shop.itemOf(kind, id);
        const note = err ? `⚠️ ${err}` : `${it.emoji} Bought the **${it.name.toLowerCase()}**!${kind === 'wear' ? ` ${p.name} is wearing it now.` : kind === 'toy' ? ' Play with **/pet play**.' : ' Feed it with **/pet feed**.'}`;
        return interaction.editReply({ ...(await shopView(gid, uid, p, note)) });
      }

      if (action === 'wear') {
        await interaction.deferUpdate();
        const v = interaction.values[0];
        const p = await getPet(gid, uid);
        if (!p || (v !== 'none' && !(p.owned ?? []).includes(v))) return interaction.editReply({ content: '🎀 Hmm, that didn\'t work.', components: [] });
        const r = await query('UPDATE pets SET wearing = $3 WHERE guild_id = $1 AND user_id = $2 RETURNING *', [WORLD, uid, v === 'none' ? null : v]);
        return interaction.editReply({ content: '', ...(await petView(r.rows[0], interaction.member)), components: [] });
      }

      if (action === 'train') {
        await interaction.deferUpdate();
        const r = await shop.lesson(gid, uid, interaction.values[0]);
        const p = await getPet(gid, uid);
        if (r.learned) {
          if ((p.tricks ?? []).length >= 3) await badges.announce(interaction.channel, uid, await badges.award(gid, uid, 'trickster'));
          await require('../../lib/cafelog').log(interaction.client, gid, { content: `-# 🎓 **${p.name}** learned a new trick: **${shop.TRICKS[interaction.values[0]].name}**!`, allowedMentions: { parse: [] } }).catch(() => {});
        }
        return interaction.editReply({ ...trainView(p, r.text) });
      }

      if (action === 'feedpick') {
        await interaction.deferUpdate();
        const p = await getPet(gid, uid);
        if (!p) return interaction.editReply({ content: '🐾 No pet here.', components: [] });
        const next = p.fed_at ? new Date(p.fed_at).getTime() + CARE.feedCooldownMin * 60e3 : 0;
        if (next > Date.now()) return interaction.editReply({ content: `🐾 **${p.name}** is still full. Next meal ${stamp(next)}.`, components: [] });
        if (interaction.values[0].startsWith('snack:')) {
          const k = interaction.values[0].slice(6); const sn = shop.SNACKS[k];
          const took = await query(`UPDATE pets SET snacks = jsonb_set(snacks, $3, to_jsonb((snacks->>$4)::int - 1))
            WHERE guild_id = $1 AND user_id = $2 AND COALESCE((snacks->>$4)::int, 0) > 0 RETURNING *`, [WORLD, uid, `{${k}}`, k]);
          if (!sn || !took.rowCount) return interaction.editReply({ content: '🦴 None of those left.', components: [] });
          const q = took.rows[0];
          const { xp, level } = shop.addXp(q, sn.xp);
          const r = await query(`UPDATE pets SET happiness = LEAST(100, $3), happy_at = now(), xp = $4, level = $5, fed_at = now(), meals = meals + 1
            WHERE guild_id = $1 AND user_id = $2 RETURNING *`, [WORLD, uid, happinessNow(q) + sn.happy, xp, level]);
          await interaction.channel?.send({
            content: `-# ${sn.emoji} **${q.name}** crunched a ${sn.name.toLowerCase()}${level > q.level ? ` and grew to **level ${level}**! 🎉` : ''}`,
            allowedMentions: { parse: [] },
          }).catch(() => {});
          return interaction.editReply({ content: '', ...(await petView(r.rows[0], interaction.member)), components: [] });
        }
        const eaten = (await query('DELETE FROM tray WHERE id = $1 AND user_id = $2 AND expires_at > now() RETURNING *',
          [Number(interaction.values[0]), uid])).rows[0];
        if (!eaten) return interaction.editReply({ content: '⌛ That sweet is gone.', components: [] });
        const it = ITEM[eaten.item];
        const fav = eaten.item === PETS[p.type].fav;
        const happy = Math.min(100, happinessNow(p) + CARE.happyBase + it.price + (fav ? CARE.favBonus : 0));
        let xp = p.xp + (CARE.xpBase + it.price) * (fav ? 2 : 1);
        let level = p.level;
        while (xp >= level * CARE.xpPerLevel) { xp -= level * CARE.xpPerLevel; level += 1; }
        const r = await query(
          `UPDATE pets SET happiness = $3, happy_at = now(), xp = $4, level = $5, fed_at = now(), meals = meals + 1
           WHERE guild_id = $1 AND user_id = $2 RETURNING *`,
          [WORLD, uid, happy, xp, level],
        );
        const up = level > p.level;
        await interaction.channel?.send({
          content: `-# 🐾 **${p.name}** munched ${it.emoji} ${it.name}${fav ? ' (favourite! ✨)' : ''}${up ? ` and grew to **level ${level}**! 🎉` : ''}`,
          allowedMentions: { parse: [] },
        }).catch(() => {});
        return interaction.editReply({ content: '', ...(await petView(r.rows[0], interaction.member)), components: [] });
      }
    },
  },

  setup() {
    require('../../lib/scheduler').on('pet.trip', (client, payload) => require('../../lib/petlife').endTrip(client, payload));
  },
};
