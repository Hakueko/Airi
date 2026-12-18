// /town (v1.2): the town around the café. The picture, the plots and buildings, bringing materials, helping build,
// the town vote, each building's own panel and the request board. setup(): loads the town and the road at start,
// closes votes when they end (scheduler), and lets the road post in café news.
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, MessageFlags, PermissionFlagsBits,
  ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');
const { query } = require('../../db');
const { getCafe, closedText } = require('../../lib/cafe');
const town = require('../../lib/town');
const road = require('../../lib/road');
const release = require('../../lib/release');
const scheduler = require('../../lib/scheduler');

const { BUILDINGS, MATERIALS, MAT_KEYS } = town;
const isStaff = (m) => Boolean(m?.permissions?.has(PermissionFlagsBits.ManageGuild));
const isBarista = (m, cafe) => isStaff(m) || (cafe.barista_role ? m?.roles?.cache?.has(cafe.barista_role) : true);
const eph = (interaction, content, extra = {}) => interaction.reply({ content, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] }, ...extra });

async function underway(gid) {
  return (await town.buildings(gid)).filter((r) => town.building(r));
}

async function panel(gid, uid) {
  const cafe = await getCafe(gid);
  const [plots, rows, r, mine] = await Promise.all([town.plots(gid), town.buildings(gid), road.get(gid), town.mats(gid, uid)]);
  const stored = await town.mats(gid, town.STORE);
  const lines = [`🏘️ **${cafe.name ?? 'The café'} · the town**`];
  const parts = [];
  for (const p of plots) {
    if (!p.building) { parts.push('🗳️ a plot is up for vote'); continue; }
    const b = rows.find((x) => x.building === p.building);
    const B = BUILDINGS[p.building];
    if (!b) continue;
    parts.push(town.building(b) ? `${B.emoji} ${B.name} ${b.level ? `lv ${b.level} → ${b.building_to}` : 'being built'} ${Math.round(town.pct(b) * 100)}%` : `${B.emoji} ${B.name} lv ${b.level}`);
  }
  lines.push(`-# ${parts.length ? parts.join(' · ') : `the first plot opens at road level 5 (the café is on level ${Math.min(r.level, 300)})`}`);
  const m = MAT_KEYS.filter((k) => mine[k]).map((k) => `${MATERIALS[k].emoji} ${mine[k]}`);
  const s = MAT_KEYS.filter((k) => stored[k]).map((k) => `${MATERIALS[k].emoji} ${stored[k]}`);
  lines.push(`-# your materials: ${m.length ? m.join(' · ') : 'none yet · /errand to gather some'}${s.length ? ` · town storage: ${s.join(' · ')}` : ''}`);
  const blend = cafe.house_blend ? ` · ☕ house blend: ${cafe.house_blend}` : '';
  lines.push(`-# everyone can bring materials and help once a day · plots open on /road${blend}`);
  const built = rows.filter((x) => x.level > 0 || town.building(x));
  const comps = [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('town:bring').setLabel('Bring materials').setEmoji('🧱').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('town:help').setLabel('Help build').setEmoji('🔨').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('town:votes').setLabel('Town vote').setEmoji('🗳️').setStyle(ButtonStyle.Secondary).setDisabled(!plots.some((p) => !p.building)),
    new ButtonBuilder().setCustomId('town:board').setLabel('Request board').setEmoji('📋').setStyle(ButtonStyle.Secondary),
  )];
  if (built.length) {
    comps.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('town:visit').setPlaceholder('Visit a building…')
      .addOptions(built.map((x) => ({ label: BUILDINGS[x.building].name, value: x.building, emoji: BUILDINGS[x.building].emoji, description: `${x.level ? `level ${x.level}` : 'being built'} · ${BUILDINGS[x.building].about}`.slice(0, 100) })))));
  }
  return { content: lines.join('\n'), files: [await require('../../lib/isotown').file(gid)].filter(Boolean), components: comps, allowedMentions: { parse: [] } };
}

async function buildingView(gid, b, member, cafe) {
  const r = await town.row(gid, b);
  const B = BUILDINGS[b];
  if (!r) return { content: '🏗️ That building isn\'t in this town yet.', components: [] };
  const lines = [`${B.emoji} **${B.name} · ${r.level ? `level ${r.level}` : 'being built'}**`, `-# ${B.about}`];
  for (let i = 0; i < 5; i += 1) {
    const mark = i < r.level ? '✓' : i === r.level && town.building(r) ? '🔨' : '·';
    lines.push(`-# ${mark} lv ${i + 1}: ${B.levels[i].does}`);
  }
  if (town.building(r)) {
    const left = town.remaining(r);
    const need = MAT_KEYS.filter((k) => left[k]).map((k) => `${MATERIALS[k].emoji} ${left[k]}`);
    const hl = Math.max(0, r.given.helps - r.helps);
    lines.push(`**Building level ${r.building_to}** · ${Math.round(town.pct(r) * 100)}%`);
    lines.push(`-# 🧱 materials: ${need.length ? `still needs ${need.join(' · ')}` : 'all in ✓'} · 🔨 helps: ${Math.min(r.helps, r.given.helps)}/${r.given.helps}${hl ? ` (everyone can press Help build once a day)` : ' ✓'}`);
  } else if (r.level < 5) {
    const { need, helps } = await town.needFor(gid, b, r.level + 1);
    lines.push(`-# next level needs ${MAT_KEYS.filter((k) => need[k]).map((k) => `${MATERIALS[k].emoji} ${need[k]}`).join(' · ')} and ${helps} helps · a barista or admin can start it`);
  } else lines.push('-# ✨ fully built');
  const top = await town.topHelpers(gid, b);
  const plate = await town.plate(gid, b);
  if (top.length) lines.push(`-# top helpers: ${top.map((t, i) => `${['🥇', '🥈', '🥉'][i]} <@${t.user_id}>`).join(' ')}${plate ? ` · 🏷️ name plate: <@${plate.user}>` : ''}`);
  if (b === 'roastery' && cafe.house_blend) lines.push(`-# ☕ house blend: **${cafe.house_blend}**`);
  const row = new ActionRowBuilder();
  if (town.building(r)) {
    row.addComponents(
      new ButtonBuilder().setCustomId(`town:bringto:${b}`).setLabel('Bring materials').setEmoji('🧱').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`town:helpat:${b}`).setLabel('Help build').setEmoji('🔨').setStyle(ButtonStyle.Primary));
  } else if (r.level < 5 && isBarista(member, cafe)) {
    row.addComponents(new ButtonBuilder().setCustomId(`town:start:${b}`).setLabel(`Start level ${r.level + 1}`).setEmoji('🏗️').setStyle(ButtonStyle.Success));
  }
  if (b === 'roastery' && r.level >= 2 && isStaff(member)) row.addComponents(new ButtonBuilder().setCustomId('town:blend').setLabel('Name the house blend').setEmoji('☕').setStyle(ButtonStyle.Secondary));
  if (b === 'roastery' && r.level >= 4 && isBarista(member, cafe)) row.addComponents(new ButtonBuilder().setCustomId('town:sell').setLabel('Sell 10 beans').setEmoji('🫘').setStyle(ButtonStyle.Secondary));
  return { content: lines.join('\n'), components: row.components.length ? [row] : [], allowedMentions: { parse: [] } };
}

async function votesView(gid, member) {
  const plots = (await town.plots(gid)).filter((p) => !p.building);
  if (!plots.length) return { content: '🗳️ **No vote right now**\n-# a new one starts when a plot opens on the road', components: [] };
  const p = plots[0];
  const taken = new Set((await town.plots(gid)).map((x) => x.building).filter(Boolean));
  const left = town.BUILD_KEYS.filter((k) => !taken.has(k));
  const t = await town.tally(gid, p.plot);
  const n = (k) => t.find((x) => x.choice === k)?.n ?? 0;
  const lines = [`🗳️ **What should we build on the new plot?**`,
    `-# the vote ends <t:${Math.floor(new Date(p.closes_at).getTime() / 1000)}:R> · most votes wins${isStaff(member) ? ' · you can also pick now as an admin' : ''}`,
    ...left.map((k) => `${BUILDINGS[k].emoji} **${BUILDINGS[k].name}** · ${BUILDINGS[k].about} · first level: ${BUILDINGS[k].levels[0].does} · **${n(k)}** vote${n(k) === 1 ? '' : 's'}`)];
  const comps = [new ActionRowBuilder().addComponents(left.map((k) => new ButtonBuilder().setCustomId(`town:vote:${p.plot}:${k}`).setLabel(BUILDINGS[k].name).setEmoji(BUILDINGS[k].emoji).setStyle(ButtonStyle.Secondary)))];
  if (isStaff(member)) comps.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`town:pick:${p.plot}`).setPlaceholder('Admin: build this now…')
    .addOptions(left.map((k) => ({ label: BUILDINGS[k].name, value: k, emoji: BUILDINGS[k].emoji })))));
  return { content: lines.join('\n'), components: comps };
}

async function boardView(gid, member, cafe) {
  const reqs = await town.requests(gid);
  const lines = ['📋 **The request board**', '-# baristas ask for what the café needs · anyone fills it from their errand basket or materials · thanks go in café news'];
  for (const q of reqs) lines.push(`#${q.id} · ${town.itemName(q.item)} · ${q.filled}/${q.qty} · asked by <@${q.user_id}>`);
  if (!reqs.length) lines.push('-# nothing on the board right now');
  const comps = [];
  if (reqs.length) comps.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('town:fill').setPlaceholder('Bring something for a request…')
    .addOptions(reqs.slice(0, 25).map((q) => ({ label: `#${q.id} · ${town.itemName(q.item).replace(/^\S+ /, '')}`, value: String(q.id), description: `${q.qty - q.filled} still needed` })))));
  if (isBarista(member, cafe)) {
    const P = require('../../lib/pantry').ING;
    const opts = [...MAT_KEYS.map((k) => ({ label: MATERIALS[k].name, value: k, emoji: MATERIALS[k].emoji })),
      ...['beans', 'milk', 'cream', 'cocoa', 'sugar', 'flour', 'butter', 'eggs', 'berries', 'lemons', 'mint', 'vanilla', 'caramel', 'tea', 'apples', 'matcha', 'floral', 'spice', 'hazelnut', 'fruit']
        .map((k) => ({ label: P[k].name, value: `ing:${k}`, emoji: P[k].emoji }))];
    comps.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('town:ask').setPlaceholder('Ask the town for something…').addOptions(opts.slice(0, 25))));
  }
  return { content: lines.join('\n'), components: comps, allowedMentions: { parse: [] } };
}

const fmtGave = (g) => MAT_KEYS.filter((k) => g[k]).map((k) => `${MATERIALS[k].emoji} ${g[k]}`).join(' · ');
async function doBring(interaction, b) {
  const gid = interaction.guildId; const uid = interaction.user.id;
  if (!b) {
    const now = await underway(gid);
    if (now.length > 1) {
      return eph(interaction, '🧱 **Which building?**', { components: [new ActionRowBuilder().addComponents(now.map((r) => new ButtonBuilder()
        .setCustomId(`town:bringto:${r.building}`).setLabel(BUILDINGS[r.building].name).setEmoji(BUILDINGS[r.building].emoji).setStyle(ButtonStyle.Secondary)))] });
    }
    if (!now.length) {
      const s = await town.store(gid, uid);
      return eph(interaction, s.total ? `📦 **Into the town storage:** ${fmtGave(s.gave)}\n-# nothing is being built right now · it goes to the next building automatically` : '🧱 **You have no materials yet**\n-# run an /errand to gather some');
    }
    b = now[0].building;
  }
  const r = await town.bring(interaction.client, gid, uid, b);
  if (r.idle) return eph(interaction, `🧱 The ${BUILDINGS[b].name} isn't being built right now.`);
  if (!r.total) return eph(interaction, `🧱 **You have nothing the ${BUILDINGS[b].name} still needs**\n-# run an /errand to gather some`);
  const row = await town.row(interaction.guildId, b);
  const allIn = row && town.building(row) && Object.values(town.remaining(row)).every((n) => n === 0);
  const hl = row ? Math.max(0, row.given.helps - row.helps) : 0;
  return eph(interaction, `🧱 **Thank you!** You brought ${fmtGave(r.gave)} to the ${BUILDINGS[b].name}${r.done ? '\n🎉 That finished it! See café news.' : allIn ? `\n-# all the materials are in ✓ · now it needs ${hl} more help${hl === 1 ? '' : 's'}: everyone can press **Help build** once a day` : ''}`);
}
async function doHelp(interaction, b) {
  const gid = interaction.guildId; const uid = interaction.user.id;
  if (!b) {
    const now = await underway(gid);
    if (now.length > 1) {
      return eph(interaction, '🔨 **Where do you want to help?**', { components: [new ActionRowBuilder().addComponents(now.map((r) => new ButtonBuilder()
        .setCustomId(`town:helpat:${r.building}`).setLabel(BUILDINGS[r.building].name).setEmoji(BUILDINGS[r.building].emoji).setStyle(ButtonStyle.Secondary)))] });
    }
    if (!now.length) {
      const c = await town.chores(gid, uid);
      return eph(interaction, c.already ? '🧹 **You already helped today**\n-# come back tomorrow' : '🧹 **You helped with the town chores** · swept the street, fixed a fence\n-# nothing is being built right now, but it counts on the road');
    }
    b = now[0].building;
  }
  const r = await town.help(interaction.client, gid, uid, b);
  if (r.idle) return eph(interaction, `🔨 The ${BUILDINGS[b].name} isn't being built right now.`);
  if (r.already) return eph(interaction, `🔨 **You already helped at the ${BUILDINGS[b].name} today**\n-# come back tomorrow`);
  return eph(interaction, `🔨 **You helped build the ${BUILDINGS[b].name}!** · ${Math.min(r.helps, r.need)}/${r.need} helps${r.done ? '\n🎉 That finished it! See café news.' : ''}`);
}

module.exports = {
  release: '1.2',
  data: new SlashCommandBuilder().setName('town').setDescription('The town around your café: buildings everyone builds together').setDMPermission(false),
  async execute(interaction) {
    const gid = interaction.guildId;
    if (!(await release.isOn(gid))) return interaction.reply({ content: '🏘️ **The town is coming soon**', flags: MessageFlags.Ephemeral });
    const cafe = await getCafe(gid);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    if (cafe.popup) return interaction.reply({ content: '🏘️ **The town opens with the café**\n-# this is a pop-up café for now · an admin can open the real café with **/cafe** → Open this café', flags: MessageFlags.Ephemeral });
    await interaction.deferReply();
    await road.get(gid);
    return interaction.editReply(await panel(gid, interaction.user.id));
  },
  components: {
    town: async (interaction, [action, a, b]) => {
      const gid = interaction.guildId;
      const cafe = await getCafe(gid);
      const member = interaction.member;
      if (action === 'bring') return doBring(interaction, null);
      if (action === 'bringto') return doBring(interaction, a);
      if (action === 'help') return doHelp(interaction, null);
      if (action === 'helpat') return doHelp(interaction, a);
      if (action === 'votes') return interaction.reply({ ...(await votesView(gid, member)), flags: MessageFlags.Ephemeral });
      if (action === 'vote') {
        const p = (await query('SELECT * FROM town_plots WHERE guild_id = $1 AND plot = $2', [gid, Number(a)])).rows[0];
        if (!p || p.building) return eph(interaction, '🗳️ This vote is already over.');
        await town.vote(gid, Number(a), interaction.user.id, b);
        return interaction.update(await votesView(gid, member));
      }
      if (action === 'pick') {
        if (!isStaff(member)) return eph(interaction, '🗳️ Only admins (Manage Server) can pick for the town.');
        const done = await town.choose(interaction.client, gid, Number(a), interaction.values[0], { by: interaction.user.id });
        return interaction.update({ content: done ? `${BUILDINGS[interaction.values[0]].emoji} **The ${BUILDINGS[interaction.values[0]].name} it is!**\n-# everyone can bring materials now` : '🗳️ This vote is already over.', components: [] });
      }
      if (action === 'visit') return interaction.reply({ ...(await buildingView(gid, interaction.values[0], member, cafe)), flags: MessageFlags.Ephemeral });
      if (action === 'start') {
        if (!isBarista(member, cafe)) return eph(interaction, '🏗️ A barista or an admin can start the next level.');
        const r = await town.row(gid, a);
        if (!r || town.building(r) || r.level >= 5) return eph(interaction, '🏗️ Nothing to start here.');
        await town.startLevel(gid, a, r.level + 1);
        await require('../../lib/cafelog').log(interaction.client, gid, { content: `🏗️ **Work starts on the ${BUILDINGS[a].name}, level ${r.level + 1}!**\n-# ${BUILDINGS[a].levels[r.level].does} · bring materials and help in **/town**`, allowedMentions: { parse: [] } }).catch(() => {});
        return interaction.update(await buildingView(gid, a, member, cafe));
      }
      if (action === 'blend') {
        if (!isStaff(member)) return eph(interaction, '☕ Only admins can name the house blend.');
        return interaction.showModal(new ModalBuilder().setCustomId('town:blendsave').setTitle('Your house blend')
          .addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('name').setLabel('Its name').setStyle(TextInputStyle.Short).setMaxLength(32).setRequired(true).setPlaceholder('Midnight Maple'))));
      }
      if (action === 'blendsave') {
        const name = interaction.fields.getTextInputValue('name').trim().replace(/\s+/g, ' ').slice(0, 32);
        if (require('../../lib/wordfilter').isBad(name)) return eph(interaction, '☕ Let\'s pick a kinder name.');
        await query('UPDATE cafes SET house_blend = $2 WHERE guild_id = $1', [gid, name]);
        return eph(interaction, `☕ **Your house blend is now "${name}"**`);
      }
      if (action === 'sell') {
        if (!isBarista(member, cafe)) return eph(interaction, '🫘 A barista or an admin can sell beans.');
        const r = await town.sellBeans(gid);
        return eph(interaction, r?.ok ? `🫘 **Sold 10 beans to the merchant** · +${r.credits} credits in the till` : '🫘 Not enough beans in the pantry (10 needed).');
      }
      if (action === 'board') return interaction.reply({ ...(await boardView(gid, member, cafe)), flags: MessageFlags.Ephemeral });
      if (action === 'ask') {
        if (!isBarista(member, cafe)) return eph(interaction, '📋 A barista or an admin can ask the town.');
        const item = interaction.values[0];
        return interaction.update({ content: `📋 **How many ${town.itemName(item)}?**`, components: [new ActionRowBuilder().addComponents([5, 10, 20, 40].map((n) => new ButtonBuilder()
          .setCustomId(`town:askn:${item}:${n}`).setLabel(String(n)).setStyle(ButtonStyle.Secondary)))] });
      }
      if (action === 'askn') {
        const q = await town.request(gid, interaction.user.id, a, Number(b));
        if (!q) return interaction.update({ content: '📋 **You already have 2 open requests**\n-# wait for one to be filled', components: [] });
        await require('../../lib/cafelog').log(interaction.client, gid, { content: `📋 <@${interaction.user.id}> asks the town for **${town.itemName(a)} ×${b}** · bring some in /town → Request board`, allowedMentions: { parse: [] } }).catch(() => {});
        return interaction.update(await boardView(gid, member, cafe));
      }
      if (action === 'fill') {
        const r = await town.fill(interaction.client, gid, interaction.user.id, Number(interaction.values[0]));
        if (r.gone) return interaction.update(await boardView(gid, member, cafe));
        if (r.none) return eph(interaction, `📋 **You don't have any ${town.itemName(r.req.item)}**\n-# ${r.req.item.startsWith('ing:') ? 'market runs and other /errand trips fill your basket' : 'run an /errand to gather some'}`);
        return interaction.update(await boardView(gid, member, cafe));
      }
      return interaction.deferUpdate();
    },
  },
  async setup(client) {
    road.setClient(client);
    require('../../lib/cafe').setClient(client); // pop-up cafés are named after their server
    scheduler.on('town.vote', async (c, { gid, plot }) => { await town.closeVote(c, gid, plot); });
    client.once('ready', async () => {
      await release.isReleased().catch(() => {});
      await release.refreshTestGuilds(client).catch(() => {});
      await town.loadAll().catch((e) => console.warn('[town] load', e.message));
    });
  },
};
