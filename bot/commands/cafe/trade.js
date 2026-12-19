// /trade (v1.3): a safe trade between two players, with Airi in the middle. Both put things (and credits) on
// the counter; any change un-readies both sides; when both press Ready, Airi swaps everything at once, or
// nothing at all. A 3% fee on credits (at least 1 credit each side). Trades close by themselves after 15 minutes.
const { SlashCommandBuilder, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, MessageFlags,
  ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');
const { query, tx } = require('../../db');
const C = require('../../lib/collect');
const P = require('../../lib/players');
const scheduler = require('../../lib/scheduler');

const eph = MessageFlags.Ephemeral;
const OPEN_MIN = 15;
const MAX_ITEMS = 8;
const btn = (id, label, emoji, style = ButtonStyle.Secondary, disabled = false) => new ButtonBuilder().setCustomId(id).setLabel(label).setEmoji(emoji).setStyle(style).setDisabled(disabled);
const fee = (credits) => Math.max(1, Math.round(credits * P.LIMITS.tradeFee));
const listOf = (items) => Object.entries(items ?? {}).filter(([k, n]) => C.ITEMS[k] && n > 0);

async function get(id) { return (await query('SELECT * FROM trades WHERE id = $1', [id])).rows[0] ?? null; }

async function picture(t, names) {
  return require('../../lib/pixgrid').render(200, 76, (p) => {
    C.paper(p);
    p.rect(0, 60, 200, 16, 'rgb(150, 104, 70)'); p.rect(0, 60, 200, 1, 'rgb(110, 74, 48)');
    p.rect(98, 6, 4, 54, 'rgb(220, 200, 170)');
    for (const [side, x0, its, cr, ok, name] of [['a', 6, t.a_items, t.a_credits, t.a_ok, names.a], ['b', 106, t.b_items, t.b_credits, t.b_ok, names.b]]) {
      p.text(x0, 8, name, 8, 'rgb(90, 60, 40)', 70);
      if (ok) p.right(x0 + 88, 8, 'ready', 7, 'rgb(70, 140, 70)');
      const l = listOf(its);
      l.slice(0, 6).forEach(([k, n], i) => {
        const x = x0 + (i % 3) * 30; const y = 14 + Math.floor(i / 3) * 24;
        C.drawItem(p, C.ITEMS[k], x, y);
        if (n > 1) p.right(x + 26, y + 2, `×${n}`, 5, 'rgb(120, 90, 60)');
      });
      if (!l.length && !cr) p.text(x0, 34, 'nothing yet', 7, 'rgb(170, 140, 110)', 80);
      if (side === 'a' && l.length > 6) p.right(x0 + 88, 56, `+${l.length - 6} more`, 5, 'rgb(150, 110, 80)');
      if (cr) p.text(x0, 68, `+ ${cr} credits`, 7, 'rgb(250, 230, 160)', 88);
    }
  }, 'trade.png');
}

async function view(client, t, note = '') {
  const ua = await client.users.fetch(t.a).catch(() => null); const ub = await client.users.fetch(t.b).catch(() => null);
  const nm = (u) => u?.globalName ?? u?.username ?? 'someone';
  const line = (items, cr) => [...listOf(items).map(([k, n]) => `${C.ITEMS[k].name}${n > 1 ? ` ×${n}` : ''}`), cr ? `${cr} credits` : ''].filter(Boolean).join(', ') || 'nothing yet';
  const open = t.state === 'open';
  const pic = await picture(t, { a: nm(ua), b: nm(ub) });
  return {
    content: [
      `${open ? '🤝' : t.state === 'done' ? '✅' : '✖️'} **Trade between <@${t.a}> and <@${t.b}>**${open ? '' : t.state === 'done' ? ' · done!' : ` · ${t.state}`}`,
      `-# ${t.a_ok ? '✅' : '⏳'} <@${t.a}> gives: ${line(t.a_items, t.a_credits)}`,
      `-# ${t.b_ok ? '✅' : '⏳'} <@${t.b}> gives: ${line(t.b_items, t.b_credits)}`,
      open ? `-# Airi holds everything until you're both ready · any change un-readies both · fee 3% of credits (at least 1) · closes <t:${Math.floor(new Date(t.created_at).getTime() / 1000) + OPEN_MIN * 60}:R>` : '',
      note ? `-# ${note}` : '',
    ].filter(Boolean).join('\n'),
    files: pic ? [pic] : [], attachments: [],
    components: open ? [new ActionRowBuilder().addComponents(
      btn(`trade:items:${t.id}`, 'Add things', '📦'), btn(`trade:credits:${t.id}`, 'Add credits', '🪙'),
      btn(`trade:ready:${t.id}`, 'Ready', '✅', ButtonStyle.Success), btn(`trade:cancel:${t.id}`, 'Cancel', '✖️', ButtonStyle.Danger))] : [],
    allowedMentions: { parse: [] },
  };
}

async function refresh(client, t, note) {
  const ch = t.channel_id ? await client.channels.fetch(t.channel_id).catch(() => null) : null;
  const msg = t.message_id ? await ch?.messages.fetch(t.message_id).catch(() => null) : null;
  await msg?.edit(await view(client, t, note)).catch(() => {});
}

// Both said yes: swap everything in one go (or nothing)
async function finish(client, id) {
  const r = await tx(async (q) => {
    const t = (await q("SELECT * FROM trades WHERE id = $1 AND state = 'open' AND a_ok AND b_ok FOR UPDATE", [id])).rows[0];
    if (!t) return { error: 'gone' };
    for (const [who, items, cr] of [[t.a, t.a_items, t.a_credits], [t.b, t.b_items, t.b_credits]]) {
      for (const [k, n] of listOf(items)) {
        if (C.ITEMS[k]?.bound) throw Object.assign(new Error('bound'), { soft: `${C.ITEMS[k].name} is a keepsake and can't be traded` });
        const ok = await q('UPDATE collection SET qty = qty - $3 WHERE user_id = $1 AND item = $2 AND qty >= $3 RETURNING qty', [who, k, n]);
        if (!ok.rowCount) throw Object.assign(new Error('missing'), { soft: `<@${who}> doesn't have ${C.ITEMS[k].name}${n > 1 ? ` ×${n}` : ''} anymore` });
      }
      const pay = cr + fee(cr);
      const ok = await q("UPDATE wallets SET credits = credits - $2 WHERE guild_id = '0' AND user_id = $1 AND credits >= $2 RETURNING 1", [who, pay]);
      if (!ok.rowCount) throw Object.assign(new Error('credits'), { soft: `<@${who}> needs ${pay} credits (with the fee)` });
    }
    await q('DELETE FROM collection WHERE user_id IN ($1, $2) AND qty = 0', [t.a, t.b]);
    for (const [to, items, cr] of [[t.b, t.a_items, t.a_credits], [t.a, t.b_items, t.b_credits]]) {
      for (const [k, n] of listOf(items)) {
        await q(`INSERT INTO collection (user_id, item, qty, source) VALUES ($1, $2, $3, 'trade')
          ON CONFLICT (user_id, item) DO UPDATE SET qty = collection.qty + $3`, [to, k, n]);
      }
      if (cr) await q("UPDATE wallets SET credits = credits + $2 WHERE guild_id = '0' AND user_id = $1", [to, cr]);
    }
    return { t: (await q("UPDATE trades SET state = 'done', done_at = now() WHERE id = $1 RETURNING *", [id])).rows[0] };
  }).catch((e) => ({ error: e.soft ?? 'Something went wrong, nothing was swapped.' }));
  if (r.t) {
    await require('../../lib/audit').log('trade', { actor: r.t.a, target: r.t.b, data: { a: r.t.a_items, b: r.t.b_items, ac: r.t.a_credits, bc: r.t.b_credits } });
    for (const u of [r.t.a, r.t.b]) require('../../lib/achieve').bump(u, 'trades', 1).catch(() => {});
    // sets the new things complete
    for (const [to, items] of [[r.t.b, r.t.a_items], [r.t.a, r.t.b_items]]) for (const [k] of listOf(items)) await C.completedSets(to, k).catch(() => {});
  }
  return r;
}

async function start(interaction, other) {
  const a = interaction.user.id;
  if (!interaction.guild || !interaction.channel) return interaction.reply({ content: '🤝 Start a trade in a server channel you both can see.', flags: eph });
  if (other.bot || other.id === a) return interaction.reply({ content: '🤝 Pick another player to trade with.', flags: eph });
  for (const [u, who] of [[a, 'You'], [other.id, `<@${other.id}>`]]) {
    const why = await P.canTrade(u);
    if (why) return interaction.reply({ content: `🌱 ${who === 'You' ? why : `${who} can't trade yet · ${why.split('.')[0].toLowerCase()}.`}`, flags: eph, allowedMentions: { parse: [] } });
  }
  if (!(await interaction.guild.members.fetch(other.id).catch(() => null))) return interaction.reply({ content: `🤝 <@${other.id}> isn't in this server · trade where you both are.`, flags: eph, allowedMentions: { parse: [] } });
  const today = (await query("SELECT count(*)::int AS n FROM trades WHERE (a = $1 OR b = $1) AND created_at > now() - interval '1 day'", [a])).rows[0].n;
  if (today >= P.LIMITS.tradesPerDay) return interaction.reply({ content: `🤝 That's ${P.LIMITS.tradesPerDay} trades today · more tomorrow!`, flags: eph });
  const busy = (await query("SELECT id FROM trades WHERE state = 'open' AND (a = $1 OR b = $1) LIMIT 1", [a])).rows[0];
  if (busy) return interaction.reply({ content: '🤝 You have a trade open already · finish or cancel it first.', flags: eph });
  const t = (await query('INSERT INTO trades (a, b, guild_id, channel_id) VALUES ($1, $2, $3, $4) RETURNING *', [a, other.id, interaction.guildId, interaction.channelId])).rows[0];
  const msg = await interaction.reply({ ...(await view(interaction.client, t)), content: `<@${other.id}>, <@${a}> would like to trade!\n${(await view(interaction.client, t)).content}`, allowedMentions: { users: [other.id] }, withResponse: true });
  const mid = msg?.resource?.message?.id ?? (await interaction.fetchReply?.().catch(() => null))?.id;
  await query('UPDATE trades SET message_id = $2 WHERE id = $1', [t.id, mid]);
  await scheduler.schedule('trade.expire', new Date(Date.now() + OPEN_MIN * 60e3), { id: t.id });
  return null;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('trade')
    .setDescription('Trade collectibles and credits with another player, safely 🤝')
    .addUserOption((o) => o.setName('user').setDescription('Who to trade with').setRequired(true))
    .setDMPermission(false),

  async execute(interaction) {
    return start(interaction, interaction.options.getUser('user'));
  },
  start,

  components: {
    trade: async (interaction, [action, idS]) => {
      const id = Number(idS); const uid = interaction.user.id;
      const t = await get(id);
      if (!t || t.state !== 'open') return interaction.reply({ content: '🤝 This trade is closed.', flags: eph });
      const side = uid === t.a ? 'a' : uid === t.b ? 'b' : null;
      if (!side) return interaction.reply({ content: '🤝 This trade is between two other people.', flags: eph });
      if (action === 'cancel') {
        const c = (await query("UPDATE trades SET state = 'cancelled' WHERE id = $1 AND state = 'open' RETURNING *", [id])).rows[0];
        return interaction.update(await view(interaction.client, c ?? t, `<@${uid}> cancelled it · nothing changed hands`));
      }
      if (action === 'items') {
        const have = await C.owned(uid);
        const mine = [...have.entries()].filter(([k]) => C.ITEMS[k]).sort((x, y) => C.ORDER.indexOf(C.ITEMS[y[0]].rarity) - C.ORDER.indexOf(C.ITEMS[x[0]].rarity)).slice(0, 25);
        if (!mine.length) return interaction.reply({ content: '📦 Your collection is empty · find things with **/collection crates**, errands and brewing.', flags: eph });
        const cur = t[`${side}_items`] ?? {};
        return interaction.reply({
          content: `📦 **What do you put on the counter?** (up to ${MAX_ITEMS})`,
          components: [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`trade:pick:${id}`).setPlaceholder('Pick things…').setMinValues(0).setMaxValues(Math.min(MAX_ITEMS, mine.length))
            .addOptions(mine.map(([k, n]) => ({ label: C.ITEMS[k].name.slice(0, 100), value: k, emoji: C.RARITY[C.ITEMS[k].rarity].emoji, description: `you have ${n}`, default: Boolean(cur[k]) }))))],
          flags: eph,
        });
      }
      if (action === 'pick') {
        const have = await C.owned(uid);
        const items = Object.fromEntries(interaction.values.filter((k) => have.has(k)).slice(0, MAX_ITEMS).map((k) => [k, 1]));
        const n = (await query(`UPDATE trades SET ${side}_items = $2, a_ok = false, b_ok = false WHERE id = $1 AND state = 'open' RETURNING *`, [id, JSON.stringify(items)])).rows[0];
        await refresh(interaction.client, n, `<@${uid}> changed their side`);
        return interaction.update({ content: `📦 On the counter: ${Object.keys(items).map((k) => C.ITEMS[k].name).join(', ') || 'nothing'}`, components: [] });
      }
      if (action === 'credits') {
        return interaction.showModal(new ModalBuilder().setCustomId(`trade:cr:${id}`).setTitle('Add credits').addComponents(new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('n').setLabel(`Credits (you have ${await P.credits(uid)})`).setStyle(TextInputStyle.Short).setMaxLength(6).setRequired(true).setValue(String(t[`${side}_credits`] || '')))));
      }
      if (action === 'cr') {
        const n = Math.max(0, Math.floor(Number(interaction.fields.getTextInputValue('n')) || 0));
        if (n + fee(n) > await P.credits(uid)) return interaction.reply({ content: `🪙 You need ${n + fee(n)} credits for that (with the fee).`, flags: eph });
        const u = (await query(`UPDATE trades SET ${side}_credits = $2, a_ok = false, b_ok = false WHERE id = $1 AND state = 'open' RETURNING *`, [id, n])).rows[0];
        await refresh(interaction.client, u, `<@${uid}> changed their side`);
        return interaction.reply({ content: `🪙 ${n} credits on the counter.`, flags: eph });
      }
      if (action === 'ready') {
        const u = (await query(`UPDATE trades SET ${side}_ok = NOT ${side}_ok WHERE id = $1 AND state = 'open' RETURNING *`, [id])).rows[0];
        if (!(u.a_ok && u.b_ok)) return interaction.update(await view(interaction.client, u, u[`${side}_ok`] ? `<@${uid}> is ready` : `<@${uid}> isn't ready anymore`));
        if (!listOf(u.a_items).length && !listOf(u.b_items).length && !u.a_credits && !u.b_credits) {
          await query('UPDATE trades SET a_ok = false, b_ok = false WHERE id = $1', [id]);
          return interaction.update(await view(interaction.client, { ...u, a_ok: false, b_ok: false }, 'there\'s nothing on the counter yet'));
        }
        await interaction.deferUpdate();
        const r = await finish(interaction.client, id);
        if (r.error) {
          const back = (await query('UPDATE trades SET a_ok = false, b_ok = false WHERE id = $1 RETURNING *', [id])).rows[0];
          return interaction.editReply(await view(interaction.client, back, `couldn't swap: ${r.error}`));
        }
        return interaction.editReply(await view(interaction.client, r.t, 'Airi swapped everything · enjoy! ☕'));
      }
      return interaction.deferUpdate();
    },
  },

  setup() {
    scheduler.on('trade.expire', async (client, { id }) => {
      const t = (await query("UPDATE trades SET state = 'expired' WHERE id = $1 AND state = 'open' RETURNING *", [id])).rows[0];
      if (t) await refresh(client, t, 'it took too long, so Airi gave everything back');
    });
  },
  _test: { finish },
};
