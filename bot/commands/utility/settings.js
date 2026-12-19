const {
  SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder,
  ChannelSelectMenuBuilder, RoleSelectMenuBuilder, ChannelType, PermissionFlagsBits, MessageFlags, ModalBuilder,
  TextInputBuilder, TextInputStyle, Events,
} = require('discord.js');
const { getSettings, setSettings, query } = require('../../db');
const { card } = require('../../lib/ui');
const { colors } = require('../../config');
const { DEFAULT_WELCOME, welcomeCard } = require('../../lib/welcome');
const { getCafe } = require('../../lib/cafe');

const P = PermissionFlagsBits;
const SECTIONS = {
  suggestions: {
    label: 'Suggestions', emoji: '💡', key: 'suggestCh',
    about: 'Members share ideas with **/suggest**. Airi posts them here with 👍 and 👎 so everyone can vote.',
    needs: [P.ViewChannel, P.SendMessages, P.EmbedLinks, P.AddReactions],
    needsText: '**Send Messages**, **Embed Links** and **Add Reactions**',
  },
  welcome: {
    label: 'Welcome cards', emoji: '👋', key: 'welcomeCh',
    about: 'Airi greets every new member with a cozy card. Use `{user}`, `{server}` and `{count}` in your message.',
    needs: [P.ViewChannel, P.SendMessages, P.EmbedLinks],
    needsText: '**Send Messages** and **Embed Links**',
  },
  favorites: {
    label: 'Café favorites', emoji: '⭐', key: 'favoritesCh',
    about: 'When a message gets enough ⭐ reactions, Airi reposts it here so the best moments are never lost.',
    needs: [P.ViewChannel, P.SendMessages, P.EmbedLinks],
    needsText: '**Send Messages** and **Embed Links**',
  },
  birthdays: {
    label: 'Birthdays', emoji: '🎂', key: 'birthdayCh',
    about: 'At midnight (UTC) Airi posts a birthday card for every member whose birthday is today. Members save theirs with **/birthday set**.',
    needs: [P.ViewChannel, P.SendMessages, P.EmbedLinks],
    needsText: '**Send Messages** and **Embed Links**',
  },
};

const status = (ch) => (ch ? `🟢 On in <#${ch}>` : '🔴 Off');

function home(guild, s, cafe = {}) {
  const lines = [
    "⚙️ **Airi's settings**",
    `-# ${cafe.is_open ? `☕ ${cafe.name} is open in <#${cafe.channel_id}> · manage it with /cafe open` : '☕ the café is closed · open it with /cafe open'} · only staff see this`,
    ...Object.values(SECTIONS).map((x) => `${x.emoji} **${x.label}** · ${status(s[x.key])}`),
    `🧺 **Pantry & regulars** · ${cafe.pantry_mode === 'managed' ? 'baristas manage the pantry' : 'Airi restocks'} · regulars ${cafe.regulars_on === false ? 'off' : 'walk in'} · barista news ${cafe.staff_channel_id ? `<#${cafe.staff_channel_id}>` : 'off'}`,
    '-# always on: polls · AFK · reminders · study café · pick a feature below to change it',
  ];
  const menu = new StringSelectMenuBuilder().setCustomId('settings:open').setPlaceholder('Choose a feature to set up…')
    .addOptions([...Object.entries(SECTIONS).map(([id, x]) => ({ label: x.label, value: id, emoji: x.emoji })),
      { label: 'Pantry, regulars & barista news', value: 'living', emoji: '🧺' }]);
  return { content: lines.join('\n'), embeds: [], components: [new ActionRowBuilder().addComponents(menu)], allowedMentions: { parse: [] } };
}

// v1.3: how a café's orders use the global order board (licensed baristas from the Airi HQs)
const MODES = {
  overflow: '🌍 when nobody here takes an order within a minute, it goes up on the global board',
  global: '🌍 every order goes up on the global board straight away (your baristas can still take them)',
  local: '🏠 orders stay in this café (your baristas, then Airi)',
};
const NEXT_MODE = { overflow: 'global', global: 'local', local: 'overflow' };
// v1.3 #57: role rewards (road places, road titles, licence tiers, league podium). Level roles stay in /levels.
async function rewardsPage(gid, pick = null, note = '') {
  const RR = require('../../lib/rolerewards'); const all = RR.choices(); const set = await RR.list(gid);
  const has = (c) => set.find((r) => r.kind === c.kind && r.key === c.key);
  const chosen = pick && all.find((c) => `${c.kind}.${c.key}` === pick);
  return {
    content: [note, '🎖️ **Role rewards** · free, given by Airi as people play',
      `-# ${set.length ? set.map((r) => { const c = all.find((x) => x.kind === r.kind && x.key === r.key); return `${c?.emoji ?? '🎖️'} ${c?.label ?? r.key} → <@&${r.role_id}>`; }).join(' · ') : 'none yet'}`,
      '-# level roles are in **/levels** · the licence role for every tier is in the page before',
      chosen ? `-# now pick the role for **${chosen.label}** (${chosen.about}) · empty = remove it` : '-# pick a reward below, then its role'].filter(Boolean).join('\n'),
    embeds: [], allowedMentions: { parse: [] },
    components: [
      new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('settings:rwpick').setPlaceholder('🎖️ What to reward…')
        .addOptions(all.slice(0, 25).map((c) => ({ label: c.label, value: `${c.kind}.${c.key}`, emoji: c.emoji, description: `${has(c) ? '✅ set · ' : ''}${c.about}`.slice(0, 100), default: chosen === c })))),
      ...(chosen ? [new ActionRowBuilder().addComponents(new RoleSelectMenuBuilder().setCustomId(`settings:rwrole:${chosen.kind}.${chosen.key}`).setPlaceholder(`Role for ${chosen.label}…`).setMinValues(0).setMaxValues(1))] : []),
      new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('settings:living').setLabel('Back').setEmoji('⬅️').setStyle(ButtonStyle.Secondary)),
    ],
  };
}
// v1.1: the pantry mode, the regulars and the private barista news channel
function living(cafe, note = '') {
  const lines = [
    note,
    '🧺 **Pantry, regulars & barista news**',
    `-# pantry: ${cafe.pantry_mode === 'managed' ? '🧑‍🍳 the baristas buy, bake and plan (sold-out items and the morning report go to the barista news)' : '🤖 Airi restocks the basics every morning, nothing ever runs out'}`,
    `-# regulars: ${cafe.regulars_on === false ? '🔴 they stay home' : '🟢 they walk in now and then and order (only when people are around)'}`,
    `-# barista news: ${cafe.staff_channel_id ? `🟢 <#${cafe.staff_channel_id}>` : '🔴 off · pick a private channel for your baristas'}`,
    `-# global order board: ${MODES[cafe.order_mode ?? 'overflow']}`,
    `-# licensed baristas: ${cafe.licence_role ? `🟢 get <@&${cafe.licence_role}> here` : '🔴 no role · pick one below to give it to everyone here with an Airi barista licence'}`,
    `-# the Plaza: ${cafe.plaza_on === false ? '🔴 hidden in this server' : '🟢 shown (the Airi world\'s shared feed)'} · visitors: ${cafe.visitors_on === false ? '🔴 not taking visitors' : '🟢 other servers can visit with /visit'}`,
    `-# Plaza in café news: ${cafe.plaza_news ? '🟢 the big moments from everywhere are posted in the café news' : '🔴 off'} · order notes: ${cafe.notes_off ? '🔴 off (guests can\'t add notes)' : '🟢 on (filtered)'}`,
    `-# welcome drink for visitors: ${cafe.welcome_drink && require('../../lib/cafe').ITEM[cafe.welcome_drink] ? require('../../lib/cafe').ITEM[cafe.welcome_drink].name : 'Airi picks one'}`,
  ].filter(Boolean);
  return {
    content: lines.join('\n'), embeds: [], allowedMentions: { parse: [] },
    components: [
      new ActionRowBuilder().addComponents(new RoleSelectMenuBuilder().setCustomId('settings:licrole').setPlaceholder('🪪 Role for licensed baristas…').setMinValues(0).setMaxValues(1)),
      new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId('settings:staff').setPlaceholder('📋 Barista news channel (private)…')
        .setChannelTypes(ChannelType.GuildText).setMinValues(0).setMaxValues(1)),
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('settings:home').setLabel('Back').setEmoji('⬅️').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('settings:pmode').setLabel(cafe.pantry_mode === 'managed' ? 'Let Airi restock' : 'Let baristas manage').setEmoji(cafe.pantry_mode === 'managed' ? '🤖' : '🧑‍🍳').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId('settings:regs').setLabel(cafe.regulars_on === false ? 'Regulars on' : 'Regulars off').setEmoji('🪑').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('settings:omode').setLabel('Global board').setEmoji('🌍').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('settings:rewards').setLabel('Role rewards').setEmoji('🎖️').setStyle(ButtonStyle.Secondary), // v1.3 #57
      ),
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('settings:plaza').setLabel(cafe.plaza_on === false ? 'Show the Plaza' : 'Hide the Plaza').setEmoji('🏙️').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('settings:visitors').setLabel(cafe.visitors_on === false ? 'Welcome visitors' : 'No visitors').setEmoji('🧳').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('settings:pnews').setLabel(cafe.plaza_news ? 'Plaza news off' : 'Plaza in news').setEmoji('🌍').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('settings:notes').setLabel(cafe.notes_off ? 'Allow notes' : 'No order notes').setEmoji('📝').setStyle(ButtonStyle.Secondary),
      ),
      new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('settings:wdrink').setPlaceholder('🥤 The welcome drink for visitors…')
        .addOptions(require('../../lib/cafe').ITEMS.filter((i) => i.type === 'drink').slice(0, 25).map((i) => ({ label: i.name, value: i.id, emoji: i.emoji, default: i.id === cafe.welcome_drink })))),
    ],
  };
}

function section(guild, s, id, note = '') {
  const x = SECTIONS[id];
  const lines = [x.about, '', `**Status:** ${status(s[x.key])}`];
  if (id === 'birthdays' && !s.birthdayCh && s._bdayCount) {
    lines.push('', `🎂 **${s._bdayCount}** members already saved their birthday here. Pick a channel to celebrate them!`);
  }
  if (id === 'favorites') lines.push(`**Stars needed:** ⭐ ${Number(s.favoritesMin) || 3}`);
  if (id === 'welcome') {
    lines.push('', '**Message**', `> ${(s.welcomeMsg || DEFAULT_WELCOME).slice(0, 300)}`);
    if (s.welcomeImg) lines.push('', '**Banner:** set ✅');
  }
  if (note) lines.push('', note);
  const embed = card(colors.dark).setTitle(`${x.emoji} ${x.label}`).setDescription(lines.join('\n'));
  const pick = new ChannelSelectMenuBuilder().setCustomId(`settings:channel:${id}`)
    .setPlaceholder('Pick the channel…').setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement);
  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('settings:home').setLabel('Back').setEmoji('⬅️').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`settings:off:${id}`).setLabel('Turn off').setEmoji('🔴').setStyle(ButtonStyle.Danger)
      .setDisabled(!s[x.key]),
  );
  if (id === 'welcome') {
    buttons.addComponents(
      new ButtonBuilder().setCustomId('settings:wedit').setLabel('Edit message').setEmoji('✏️').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('settings:wpreview').setLabel('Preview').setEmoji('👀').setStyle(ButtonStyle.Secondary),
    );
  }
  const rows = [new ActionRowBuilder().addComponents(pick)];
  if (id === 'favorites') {
    const cur = Number(s.favoritesMin) || 3;
    rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('settings:stars')
      .setPlaceholder(`Stars needed: ${cur}`)
      .addOptions([1, 2, 3, 4, 5, 6, 7, 8, 10, 15].map((n) => ({
        label: `${n} star${n === 1 ? '' : 's'}`, value: String(n), emoji: '⭐', default: n === cur,
      })))));
  }
  rows.push(buttons);
  return { content: '', embeds: [embed], components: rows };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('settings')
    .setDescription('Set up Airi for this server ⚙️')
    .setDMPermission(false)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await interaction.editReply(home(interaction.guild, await getSettings(interaction.guildId), await getCafe(interaction.guildId)));
  },

  components: {
    settings: async (interaction, [action, id]) => {
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
        return interaction.reply({ content: '✋ You need **Manage Server** for this.', flags: MessageFlags.Ephemeral });
      }
      const g = interaction.guild;

      if (action === 'wedit') {
        const s = await getSettings(g.id);
        const msg = new TextInputBuilder().setCustomId('msg').setLabel('Welcome message ({user} {server} {count})')
          .setStyle(TextInputStyle.Paragraph).setMaxLength(1000).setRequired(false).setValue(s.welcomeMsg || DEFAULT_WELCOME);
        const img = new TextInputBuilder().setCustomId('img').setLabel('Banner image link (optional)')
          .setStyle(TextInputStyle.Short).setMaxLength(500).setRequired(false).setPlaceholder('https://...');
        if (s.welcomeImg) img.setValue(s.welcomeImg);
        return interaction.showModal(new ModalBuilder().setCustomId('settings:wsave').setTitle('Welcome card').addComponents(
          new ActionRowBuilder().addComponents(msg), new ActionRowBuilder().addComponents(img)));
      }

      await interaction.deferUpdate();
      let s = await getSettings(g.id);

      if (action === 'home') return interaction.editReply(home(g, s, await getCafe(g.id)));
      if (action === 'open') {
        const id2 = interaction.values[0];
        if (id2 === 'birthdays') {
          const c = await query(
            `SELECT count(*)::int AS n FROM members m JOIN users u ON u.user_id = m.user_id
             WHERE m.guild_id = $1 AND u.birthday_month IS NOT NULL`, [g.id]);
          s._bdayCount = c.rows[0].n;
        }
        if (id2 === 'living') return interaction.editReply(living(await getCafe(g.id)));
        return interaction.editReply(section(g, s, id2));
      }
      if (action === 'staff') {
        const ch = interaction.channels.first();
        if (ch && !ch.permissionsFor(g.members.me)?.has([P.ViewChannel, P.SendMessages])) return interaction.editReply(living(await getCafe(g.id), `⚠️ I can't post in ${ch} yet. Please let me see it and send messages there.`));
        await query('UPDATE cafes SET staff_channel_id = $2 WHERE guild_id = $1', [g.id, ch?.id ?? null]);
        return interaction.editReply(living(await getCafe(g.id), ch ? `✅ Barista news goes to ${ch}. Keep it private for your baristas.` : '✅ Barista news is off.'));
      }
      if (action === 'pmode') {
        await query("UPDATE cafes SET pantry_mode = CASE WHEN pantry_mode = 'auto' THEN 'managed' ELSE 'auto' END WHERE guild_id = $1", [g.id]);
        return interaction.editReply(living(await getCafe(g.id), '✅ Saved.'));
      }
      if (action === 'rewards') return interaction.editReply(await rewardsPage(g.id));
      if (action === 'living') return interaction.editReply(living(await getCafe(g.id)));
      if (action === 'rwpick') return interaction.editReply(await rewardsPage(g.id, interaction.values[0]));
      if (action === 'rwrole') {
        const [kind, key] = String(id ?? '').split('.'); const role = interaction.roles?.first?.() ?? null;
        if (role && (role.managed || role.position >= g.members.me.roles.highest.position)) return interaction.editReply(await rewardsPage(g.id, id, `⚠️ I can't give ${role} (it's above my own role). Move my role higher first.`));
        await require('../../lib/rolerewards').set(g.id, kind, key, role?.id ?? null);
        return interaction.editReply(await rewardsPage(g.id, null, role ? `✅ Saved · members get ${role} as they earn it.` : '✅ Removed.'));
      }
      if (action === 'licrole') {
        const role = interaction.roles?.first?.() ?? null;
        if (role && (role.managed || role.position >= g.members.me.roles.highest.position)) return interaction.editReply(living(await getCafe(g.id), `⚠️ I can't give ${role} (it's above my own role). Move my role higher first.`));
        await query('UPDATE cafes SET licence_role = $2 WHERE guild_id = $1', [g.id, role?.id ?? null]);
        if (role) {
          const L = require('../../lib/licence');
          for (const l of (await query('SELECT user_id FROM licences WHERE NOT revoked')).rows) { if (g.members.cache.has(l.user_id)) await L.syncRoles(interaction.client, l.user_id).catch(() => {}); }
        }
        return interaction.editReply(living(await getCafe(g.id), role ? `✅ Licensed baristas here get ${role}.` : '✅ No licence role.'));
      }
      if (action === 'pnews' || action === 'notes') { // v1.3 #44, #58
        const col = action === 'pnews' ? 'plaza_news' : 'notes_off';
        await query(`UPDATE cafes SET ${col} = NOT ${col} WHERE guild_id = $1`, [g.id]);
        return interaction.editReply(living(await getCafe(g.id), '✅ Saved.'));
      }
      if (action === 'wdrink') { // v1.3 #45
        await query('UPDATE cafes SET welcome_drink = $2 WHERE guild_id = $1', [g.id, interaction.values[0]]);
        return interaction.editReply(living(await getCafe(g.id), '✅ Visitors get that as their welcome drink.'));
      }
      if (action === 'plaza' || action === 'visitors') {
        const col = action === 'plaza' ? 'plaza_on' : 'visitors_on';
        await query(`UPDATE cafes SET ${col} = NOT ${col} WHERE guild_id = $1`, [g.id]);
        return interaction.editReply(living(await getCafe(g.id), '✅ Saved.'));
      }
      if (action === 'omode') {
        const c = await getCafe(g.id);
        await query('UPDATE cafes SET order_mode = $2 WHERE guild_id = $1', [g.id, NEXT_MODE[c.order_mode ?? 'overflow']]);
        return interaction.editReply(living(await getCafe(g.id), '✅ Saved.'));
      }
      if (action === 'regs') {
        await query('UPDATE cafes SET regulars_on = NOT regulars_on WHERE guild_id = $1', [g.id]);
        return interaction.editReply(living(await getCafe(g.id), '✅ Saved.'));
      }

      if (action === 'channel') {
        const ch = interaction.channels.first();
        const x = SECTIONS[id];
        if (!ch.permissionsFor(g.members.me)?.has(x.needs)) {
          return interaction.editReply(section(g, s, id, `⚠️ I can't work in ${ch} yet. Please give me ${x.needsText} there, then pick it again.`));
        }
        await setSettings(g.id, { [x.key]: ch.id });
        s = await getSettings(g.id);
        let note = `✅ ${x.label} will be posted in ${ch}.`;
        if (id === 'welcome' && process.env.MEMBERS_INTENT !== 'true') {
          note += '\n⏳ Welcome cards start once the **Server Members** intent is turned on for Airi.';
        }
        return interaction.editReply(section(g, s, id, note));
      }

      if (action === 'stars') {
        await setSettings(g.id, { favoritesMin: Number(interaction.values[0]) });
        return interaction.editReply(section(g, await getSettings(g.id), 'favorites', `✅ Messages now need **${interaction.values[0]}** ⭐ to become a favorite.`));
      }

      if (action === 'off') {
        await setSettings(g.id, { [SECTIONS[id].key]: null });
        return interaction.editReply(section(g, await getSettings(g.id), id, `🔴 ${SECTIONS[id].label} turned off.`));
      }

      if (action === 'wsave') {
        const msg = interaction.fields.getTextInputValue('msg').trim();
        const img = interaction.fields.getTextInputValue('img').trim();
        const patch = { welcomeMsg: msg || null };
        let note = '✅ Welcome message saved.';
        if (!img) patch.welcomeImg = null;
        else if (/^https:\/\/\S+$/i.test(img)) patch.welcomeImg = img;
        else note += '\n⚠️ The banner must be a link starting with https://, so I kept the old one.';
        await setSettings(g.id, patch);
        return interaction.editReply(section(g, await getSettings(g.id), 'welcome', note));
      }

      if (action === 'wpreview') {
        const member = await g.members.fetch(interaction.user.id);
        return interaction.followUp({ ...(await welcomeCard(member, s)), flags: MessageFlags.Ephemeral });
      }
    },
  },

  setup(client) {
    // Welcome cards (needs the Server Members intent)
    client.on(Events.GuildMemberAdd, async (member) => {
      try {
        const s = await getSettings(member.guild.id);
        if (!s.welcomeCh || member.user.bot) return;
        const ch = await member.guild.channels.fetch(s.welcomeCh).catch(() => null);
        await ch?.send(await welcomeCard(member, s));
      } catch (err) {
        console.error('[welcome]', err.message);
      }
    });
    // Forget a server's settings when Airi is removed from it
    client.on(Events.GuildDelete, (guild) => {
      if (guild.available === false) return; // a Discord outage, not a real removal
      query('DELETE FROM guilds WHERE guild_id = $1', [guild.id]).catch(() => {});
    });
  },
};
