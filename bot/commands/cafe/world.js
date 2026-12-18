// /world (v1.3): the Airi world. The Plaza (a shared feed of big moments and short posts from players
// everywhere), the café of the week, and (see lib/worldroad.js, lib/seasons.js) the world road, seasons and leagues.
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');
const { query } = require('../../db');
const plaza = require('../../lib/plaza');
const scheduler = require('../../lib/scheduler');
const { anywhere } = require('../../lib/install');

const eph = MessageFlags.Ephemeral;
const btn = (id, label, emoji, style = ButtonStyle.Secondary, disabled = false) => new ButtonBuilder().setCustomId(id).setLabel(label).setEmoji(emoji).setStyle(style).setDisabled(disabled);

async function plazaOff(gid) {
  if (!gid) return false;
  return (await query('SELECT plaza_on FROM cafes WHERE guild_id = $1', [gid])).rows[0]?.plaza_on === false;
}

async function plazaView(interaction, note = '') {
  const posts = await plaza.recent(10);
  const cotw = (await query("SELECT value FROM bot_state WHERE key = 'cotw'")).rows[0]?.value;
  const cg = cotw?.gid ? interaction.client.guilds.cache.get(cotw.gid) : null;
  return {
    content: [`🏙️ **The Plaza** · what's happening in the Airi world`,
      cg ? `-# 🌟 café of the week: **${cotw.name ?? cg.name}** · visit with **/visit**` : '',
      ...(posts.length ? posts.map((p) => `-# ${plaza.line(p, interaction.client)}`) : ['-# quiet right now · be the first to say hi!']),
      note ? `-# ${note}` : ''].filter(Boolean).join('\n'),
    components: [new ActionRowBuilder().addComponents(
      btn('world:post', 'Say something', '💬', ButtonStyle.Primary), btn('world:refresh', 'Refresh', '🔄'),
      ...(posts.find((p) => p.kind === 'post') ? [btn(`world:like:${posts.find((p) => p.kind === 'post').id}`, 'Like the newest post', '💗')] : []))],
    allowedMentions: { parse: [] },
  };
}

// Every Monday: the café of the week (most happy guests this week, not just the most orders)
async function pickCafeOfWeek(client) {
  const r = (await query(`SELECT o.guild_id, count(*)::int AS cups, count(DISTINCT COALESCE(o.for_user, o.user_id))::int AS guests,
      COALESCE(avg(rv.stars), 4)::float AS stars
    FROM orders o JOIN cafes c ON c.guild_id = o.guild_id
    LEFT JOIN reviews rv ON rv.order_id = o.id
    WHERE o.status = 'served' AND o.served_at > now() - interval '7 days' AND NOT c.popup AND o.npc IS NULL
    GROUP BY o.guild_id HAVING count(DISTINCT COALESCE(o.for_user, o.user_id)) >= 3
    ORDER BY (count(DISTINCT COALESCE(o.for_user, o.user_id)) * 3 + count(*)) * COALESCE(avg(rv.stars), 4) DESC LIMIT 1`)).rows[0];
  if (!r) return null;
  const g = client.guilds.cache.get(r.guild_id);
  const cafe = await require('../../lib/cafe').getCafe(r.guild_id);
  await query("INSERT INTO bot_state (key, value) VALUES ('cotw', $1) ON CONFLICT (key) DO UPDATE SET value = $1",
    [JSON.stringify({ gid: r.guild_id, name: cafe.name, at: Date.now(), cups: r.cups, guests: r.guests })]);
  await query('UPDATE cafes SET cotw = cotw + 1, till = till + 300 WHERE guild_id = $1', [r.guild_id]);
  await plaza.add('cotw', `${cafe.name}${g ? ` (${g.name})` : ''} is the café of the week! ${r.guests} happy guests, ${r.cups} cups`, { guildId: r.guild_id });
  await require('../../lib/cafelog').log(client, r.guild_id, { content: `🌟 **${cafe.name} is the café of the week in the Airi world!**\n-# ${r.guests} happy guests and ${r.cups} cups this week · +300 credits in the till · cafés everywhere can visit with **/visit**` }).catch(() => {});
  return r;
}

module.exports = {
  data: anywhere(new SlashCommandBuilder()
    .setName('world')
    .setDescription('The Airi world: the Plaza, the café of the week, seasons and the world road 🌍')
    .addSubcommand((s) => s.setName('plaza').setDescription('The Plaza: what\'s happening everywhere'))),

  plazaView, pickCafeOfWeek,

  async execute(interaction) {
    const sub = interaction.options.getSubcommand(false) ?? 'plaza';
    if (sub === 'plaza') {
      if (await plazaOff(require('../../lib/install').here(interaction) ? interaction.guildId : null)) return interaction.reply({ content: '🏙️ The staff here switched the Plaza off for this server.', flags: eph });
      return interaction.reply({ ...(await plazaView(interaction)), flags: eph });
    }
    return null;
  },

  components: {
    world: async (interaction, [action, a]) => {
      if (action === 'refresh') return interaction.update(await plazaView(interaction));
      if (action === 'like') { const ok = await plaza.like(Number(a), interaction.user.id); return interaction.update(await plazaView(interaction, ok ? '💗 liked' : 'you liked it already')); }
      if (action === 'post') {
        const why = await plaza.canPost(interaction.user.id);
        if (why) return interaction.reply({ content: `💬 ${why}`, flags: eph });
        return interaction.showModal(new ModalBuilder().setCustomId('world:send').setTitle('Say something on the Plaza').addComponents(new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('t').setLabel('Kind words only, everyone can read it').setStyle(TextInputStyle.Short).setMaxLength(plaza.MAX_LEN).setRequired(true))));
      }
      if (action === 'send') {
        const t = interaction.fields.getTextInputValue('t').trim().replace(/\s+/g, ' ');
        const why = await plaza.canPost(interaction.user.id);
        if (why) return interaction.reply({ content: `💬 ${why}`, flags: eph });
        if (require('../../lib/wordfilter').isBad(t) || /discord\.gg|https?:\/\//i.test(t)) return interaction.reply({ content: '💬 No links, and kind words only, please.', flags: eph });
        await plaza.add('post', t, { userId: interaction.user.id, guildId: require('../../lib/install').here(interaction) ? interaction.guildId : null });
        return interaction.reply({ ...(await plazaView(interaction, '✅ posted')), flags: eph });
      }
      return interaction.deferUpdate();
    },
  },

  setup(client) {
    scheduler.on('world.cotw', async (c) => {
      await pickCafeOfWeek(c).catch((e) => console.warn('[cotw]', e.message));
      const next = new Date(); next.setUTCDate(next.getUTCDate() + ((8 - next.getUTCDay()) % 7 || 7)); next.setUTCHours(12, 0, 0, 0);
      await scheduler.schedule('world.cotw', next);
    });
    client.once('ready', async () => {
      const has = await query("SELECT 1 FROM jobs WHERE kind = 'world.cotw' AND NOT done LIMIT 1").catch(() => null);
      if (has && !has.rowCount) {
        const next = new Date(); next.setUTCDate(next.getUTCDate() + ((8 - next.getUTCDay()) % 7 || 7)); next.setUTCHours(12, 0, 0, 0);
        await scheduler.schedule('world.cotw', next);
      }
    });
  },
};
