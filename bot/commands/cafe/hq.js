// /hq (v1.3): the Airi HQs, where the Barista Academy and the global order board live.
// /hq → the list of HQs with an invite to each · /hq apply → a server asks to become a Regional HQ
// (Airi checks it first, the main HQ's staff decide with the buttons on the application).
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, PermissionFlagsBits,
  ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');
const hq = require('../../lib/hq');
const config = require('../../config');
const { anywhere } = require('../../lib/install');

const invites = new Map(); // guild → { url, at }
async function inviteFor(client, h) {
  const c = invites.get(h.guild_id);
  if (c && Date.now() - c.at < 6 * 3600e3) return c.url;
  if (h.status === 'main' && config.supportUrl) return config.supportUrl;
  const ch = h.channels?.academy ? await client.channels.fetch(h.channels.academy).catch(() => null) : null;
  const inv = await ch?.createInvite?.({ maxAge: 7 * 86400, unique: false, reason: 'Airi HQ list' }).catch(() => null);
  if (inv) invites.set(h.guild_id, { url: inv.url, at: Date.now() });
  return inv?.url ?? null;
}

// The main HQ's staff (Manage Server there) and the owner can decide on applications
async function isStaff(interaction) {
  if ((await require('../dev/showroom').ownerIds(interaction.client).catch(() => [])).includes(interaction.user.id)) return true;
  const g = interaction.client.guilds.cache.get(config.supportGuildId);
  const m = g ? await g.members.fetch(interaction.user.id).catch(() => null) : null;
  return Boolean(m?.permissions.has(PermissionFlagsBits.ManageGuild));
}

// Who may use /hq staff here: main HQ staff anywhere; a Regional HQ's admins or staff role for baristas in their HQ
async function staffScope(interaction) {
  if (await isStaff(interaction)) return 'main';
  const h = interaction.guildId ? await hq.get(interaction.guildId) : null;
  if (!hq.isLive(h)) return null;
  const m = interaction.member;
  if (interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) || (h.staff_role && m?.roles?.cache?.has(h.staff_role))) return 'regional';
  return null;
}

async function staffAction(interaction) {
  const eph = MessageFlags.Ephemeral;
  const scope = await staffScope(interaction);
  if (!scope) return interaction.reply({ content: '🏛️ This is for the HQ staff.', flags: eph });
  const L = require('../../lib/licence');
  const audit = require('../../lib/audit');
  const who = interaction.options.getUser('user');
  const act = interaction.options.getString('action');
  const l = await L.get(who.id);
  if (!l && act !== 'look') return interaction.reply({ content: `🪪 <@${who.id}> has no licence.`, flags: eph, allowedMentions: { parse: [] } });
  if (scope === 'regional') {
    if (['head', 'revoke', 'restore'].includes(act)) return interaction.reply({ content: '🏛️ Only the main HQ staff can do that · ask them in the main HQ.', flags: eph });
    const here = await interaction.guild?.members.fetch(who.id).catch(() => null);
    if (!here) return interaction.reply({ content: '🏛️ You can look after the baristas who are in your HQ.', flags: eph });
  }
  if (who.id === interaction.user.id && act !== 'look') return interaction.reply({ content: '🏛️ Someone else on the staff should do that one.', flags: eph });
  const c = interaction.client;
  if (act === 'look') {
    const hist = (await audit.about(who.id, 6)).map((a) => `-# ${new Date(a.at).toISOString().slice(0, 10)} · ${KIND[a.kind] ?? a.kind.replace(/[._]/g, ' ')}${a.actor && a.actor !== who.id ? ` by <@${a.actor}>` : ''}`);
    if (!l) return interaction.reply({ content: [`🪪 <@${who.id}> · no licence`, ...hist].join('\n'), flags: eph, allowedMentions: { parse: [] } });
    const card = await require('../../lib/licencecard').forUser(c, who.id).catch(() => null);
    return interaction.reply({ content: [`🪪 **${L.label(l)}** · <@${who.id}>`, `-# ${pl(l.brews, 'global brew')} · ${Math.round(l.shift_min / 60)} h on shift · ${pl(l.strikes, 'strike')}${l.revoked ? ' · revoked' : ''}`, ...hist].join('\n'),
      files: card ? [card] : [], flags: eph, allowedMentions: { parse: [] } });
  }
  let note = '';
  if (act === 'strike') { const r = await L.strike(c, who.id); note = r?.suspended ? 'third strike · suspended for 7 days' : `strike ${r?.strikes ?? '?'} of ${L.STRIKES_TO_SUSPEND}`; }
  if (act === 'clear') { await require('../../db').query('UPDATE licences SET strikes = 0, suspended_until = NULL WHERE user_id = $1', [who.id]); note = 'strikes cleared'; }
  if (act === 'mentor' || act === 'barista' || act === 'head') { await L.setTier(c, who.id, act); note = `now ${L.TIERS[act].name}`; }
  if (act === 'revoke') { await L.revoke(c, who.id, true); note = 'licence taken away'; }
  if (act === 'restore') { await L.revoke(c, who.id, false); note = 'licence given back'; }
  await audit.log(`licence.${act}`, { actor: interaction.user.id, target: who.id, guildId: interaction.guildId, data: { note } });
  const told = { strike: `⚠️ **A strike on your barista licence** · from the HQ staff\n-# ${note}`, mentor: '🧑‍🏫 **You\'re now a Mentor!** · the HQ staff chose you to help new baristas', head: '👑 **You\'re now a Head Barista!**', revoke: '🪪 **Your barista licence was taken away** by the HQ staff', restore: '🪪 **Your barista licence is back!**' }[act];
  if (told) await (await c.users.fetch(who.id).catch(() => null))?.send(told).catch(() => {});
  return interaction.reply({ content: `🪪 **<@${who.id}>** · ${note}`, flags: eph, allowedMentions: { parse: [] } });
}

async function infoPage(interaction) {
  const { query } = require('../../db');
  const h = interaction.guildId ? await hq.get(interaction.guildId) : null;
  if (!hq.isLive(h)) return { content: '🏛️ This server isn\'t an Airi HQ · see them all with **/hq list**' };
  const st = (await query(`SELECT
      (SELECT count(*) FROM licences WHERE hq_guild = $1)::int AS grads,
      (SELECT count(*) FROM licences WHERE hq_guild = $1 AND issued_at > now() - interval '7 days')::int AS week,
      (SELECT count(*) FROM academy_runs WHERE hq_guild = $1 AND step <> 'done')::int AS training,
      (SELECT count(*) FROM orders WHERE barista_guild = $1 AND status = 'served')::int AS brews`, [h.guild_id])).rows[0];
  const ch = h.channels ?? {};
  return {
    content: [
      `🏛️ **${h.name}** · ${require('../../lib/hqleague').badge(h) ?? STATUS[h.status] ?? h.status}${h.status === 'trial' && h.trial_until ? ` until <t:${Math.floor(new Date(h.trial_until).getTime() / 1000)}:D>` : ''}`,
      `-# 🎓 ${pl(st.grads, 'graduate')} (${st.week} this week) · ${st.training} in training · 🫖 ${pl(st.brews, 'global order')} brewed from here`,
      `-# ${ch.academy ? `<#${ch.academy}>` : 'academy'} · ${ch.board ? `<#${ch.board}>` : 'order board'} · ${ch.events ? `<#${ch.events}>` : 'events'}`,
      await leagueLine(h),
      h.staff_role ? `-# staff: <@&${h.staff_role}> · **/hq staff**` : '-# admins look after baristas with **/hq staff** · **/hq role** adds a staff role',
    ].filter(Boolean).join('\n'),
    allowedMentions: { parse: [] },
  };
}
// v1.3 #18: the monthly HQ league
async function leagueLine(h) {
  if (h.status === 'main') return '';
  const s = await require('../../lib/hqleague').standings(); const i = s.findIndex((r) => r.guild_id === h.guild_id);
  return `-# 🏆 HQ League this month: ${i >= 0 ? `#${i + 1} with ${s[i].n} global orders` : 'not placed yet'} · the winner on the 1st gets a trophy · 🎉 a café party every Saturday evening, paid by Airi`;
}

const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const KIND = { 'licence.strike': 'strike', 'licence.clear': 'strikes cleared', 'licence.mentor': 'made Mentor', 'licence.head': 'made Head Barista',
  'licence.barista': 'back to Barista', 'licence.revoke': 'licence taken away', 'licence.restore': 'licence given back', 'licence.look': 'looked up' };
const STATUS = { main: '🏛️ main HQ', trial: '🌱 trial', active: '☕ Regional HQ' };

module.exports = {
  data: anywhere(new SlashCommandBuilder()
    .setName('hq')
    .setDescription('The Airi HQs: the Barista Academy and the global order board 🏛️')
    .addSubcommand((s) => s.setName('list').setDescription('Every Airi HQ, with an invite'))
    .addSubcommand((s) => s.setName('info').setDescription('This HQ: its graduates, brews and baristas'))
    .addSubcommand((s) => s.setName('apply').setDescription('Ask for this server to become a Regional HQ (admins)'))
    .addSubcommand((s) => s.setName('staff').setDescription('HQ staff: look after a barista\'s licence')
      .addUserOption((o) => o.setName('user').setDescription('The barista').setRequired(true))
      .addStringOption((o) => o.setName('action').setDescription('What to do').setRequired(true).addChoices(
        { name: 'Look (licence and history)', value: 'look' }, { name: 'Give a strike', value: 'strike' },
        { name: 'Clear strikes', value: 'clear' }, { name: 'Make Mentor', value: 'mentor' }, { name: 'Back to Barista', value: 'barista' },
        { name: 'Make Head Barista (main HQ)', value: 'head' }, { name: 'Take the licence away (main HQ)', value: 'revoke' },
        { name: 'Give the licence back (main HQ)', value: 'restore' })))
    .addSubcommand((s) => s.setName('mute').setDescription('Head Baristas: mute someone\'s Plaza posts, notes and gifts for a while')
      .addUserOption((o) => o.setName('user').setDescription('Who').setRequired(true))
      .addIntegerOption((o) => o.setName('days').setDescription('How many days (0 = unmute)').setRequired(true).setMinValue(0).setMaxValue(30))
      .addStringOption((o) => o.setName('why').setDescription('Why (for the owner\'s log)').setMaxLength(120)))
    .addSubcommand((s) => s.setName('role').setDescription('Regional HQ admins: the role that may use /hq staff here')
      .addRoleOption((o) => o.setName('role').setDescription('Your HQ staff role').setRequired(true)))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand(false) ?? 'list';
    const eph = MessageFlags.Ephemeral;
    if (sub === 'info') return interaction.reply({ ...(await infoPage(interaction)), flags: eph });
    if (sub === 'staff') return staffAction(interaction);
    if (sub === 'mute') { // v1.3 #89: Head Baristas keep the world kind too
      const L = require('../../lib/licence');
      if (!L.perksOf(await L.tierOf(interaction.user.id)).mod) return interaction.reply({ content: '🛡️ Muting is for 👑 Head Baristas and the Airi team.', flags: eph });
      const u = interaction.options.getUser('user'); const days = interaction.options.getInteger('days');
      await require('../../lib/players').setFlag(u.id, { muted_until: days ? new Date(Date.now() + days * 86400e3) : null, reason: interaction.options.getString('why') ?? 'by a Head Barista' }, interaction.user.id);
      await require('../../lib/audit').log('mute', { actor: interaction.user.id, target: u.id, data: { days, why: interaction.options.getString('why') } });
      return interaction.reply({ content: days ? `🛡️ <@${u.id}> is muted for ${days} day${days === 1 ? '' : 's'} (Plaza, notes, postcards and gifts) · logged for the Airi team` : `🛡️ <@${u.id}> is unmuted.`, flags: eph, allowedMentions: { parse: [] } });
    }
    if (sub === 'role') {
      const h = interaction.guildId ? await hq.get(interaction.guildId) : null;
      if (!hq.isLive(h)) return interaction.reply({ content: '🏛️ This server isn\'t an Airi HQ.', flags: eph });
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) return interaction.reply({ content: '🏛️ Only server admins (Manage Server) can choose it.', flags: eph });
      const role = interaction.options.getRole('role');
      await require('../../db').query('UPDATE hqs SET staff_role = $2 WHERE guild_id = $1', [h.guild_id, role.id]);
      return interaction.reply({ content: `🏛️ **${role} can look after baristas here** · with **/hq staff**`, flags: eph, allowedMentions: { parse: [] } });
    }
    if (sub === 'apply') {
      if (!interaction.guild) return interaction.reply({ content: '🏛️ Use **/hq apply** inside the server that wants to be an HQ.', flags: eph });
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) return interaction.reply({ content: '🏛️ Only server admins (Manage Server) can apply.', flags: eph });
      const prev = await hq.get(interaction.guildId);
      if (prev?.status === 'applied') return interaction.reply({ content: '🗂️ Your application is with the Airi team already · you\'ll hear back by DM.', flags: eph });
      if (hq.isLive(prev)) return interaction.reply({ content: '🏛️ This server is already an Airi HQ!', flags: eph });
      if (prev?.status === 'declined' && Date.now() - new Date(prev.decided_at).getTime() < 30 * 86400e3) {
        return interaction.reply({ content: `🗂️ You can apply again <t:${Math.floor(new Date(prev.decided_at).getTime() / 1000 + 30 * 86400)}:R>.`, flags: eph });
      }
      const c = await hq.checks(interaction.client, interaction.guild);
      if (!c.ok) {
        return interaction.reply({ content: ['🏛️ **Not quite ready to be an HQ**', ...c.items.map((x) => `-# ${x.ok ? '✅' : '⏳'} ${x.text}`)].join('\n'), flags: eph });
      }
      const input = (id, label, style, opts = {}) => new ActionRowBuilder().addComponents(new TextInputBuilder()
        .setCustomId(id).setLabel(label).setStyle(style).setRequired(opts.required ?? true).setMaxLength(opts.max ?? 100).setPlaceholder(opts.ph ?? ''));
      return interaction.showModal(new ModalBuilder().setCustomId('hq:form').setTitle('Become an Airi HQ').addComponents(
        input('about', 'Why would your server be a good HQ?', TextInputStyle.Paragraph, { max: 900, ph: 'who you are, how you would welcome new baristas' }),
        input('lang', 'Main language', TextInputStyle.Short, { max: 30, ph: 'English, Italiano, Español…' }),
        input('tz', 'Timezone', TextInputStyle.Short, { max: 40, ph: 'Europe/Dublin' }),
        input('rules', 'Link to your rules (optional)', TextInputStyle.Short, { required: false, max: 200 }),
      ));
    }
    await interaction.deferReply({ flags: eph });
    const list = await hq.list({ live: true });
    const lines = [];
    for (const h of list) {
      const url = await inviteFor(interaction.client, h);
      lines.push(`-# ${STATUS[h.status] ?? ''} · **${h.name ?? 'an HQ'}**${h.lang ? ` · ${h.lang}` : ''}${url ? ` · ${url}` : ''}`);
    }
    return interaction.editReply({
      content: ['🏛️ **The Airi HQs**', '-# train for your barista licence in any of them with **/academy start** · their order boards brew for cafés everywhere',
        ...(lines.length ? lines : ['-# the first HQ opens soon']),
        '-# a big, friendly server? an admin can ask to become one with **/hq apply**'].join('\n'),
      allowedMentions: { parse: [] },
    });
  },

  components: {
    hq: async (interaction, [action, gid]) => {
      const eph = MessageFlags.Ephemeral;
      if (action === 'form') {
        const f = (id) => interaction.fields.getTextInputValue(id)?.trim() ?? '';
        if (require('../../lib/wordfilter').isBad(f('about'))) return interaction.reply({ content: '🗂️ Let\'s keep it friendly. Try different words?', flags: eph });
        await interaction.deferReply({ flags: eph });
        const r = await hq.apply(interaction.client, interaction.guild, interaction.user, { about: f('about'), lang: f('lang'), timezone: f('tz'), rules: f('rules') || null });
        if (r.already) return interaction.editReply('🗂️ This server already applied.');
        return interaction.editReply(`🗂️ **Application sent!**\n-# the Airi team reads every one · you'll hear back by DM${r.posted ? '' : ' (it may take a little longer)'}`);
      }
      if (!(await isStaff(interaction))) return interaction.reply({ content: '🏛️ Only the Airi HQ staff can do that.', flags: eph });
      const h = await hq.get(gid);
      if (!h) return interaction.reply({ content: '🗂️ That application is gone.', flags: eph });
      const done = (text) => interaction.message.edit({ content: `${interaction.message.content}\n${text}`, components: [], allowedMentions: { parse: [] } }).catch(() => {});
      if (action === 'approve') {
        if (h.status !== 'applied') return interaction.reply({ content: `🗂️ Already decided (${h.status}).`, flags: eph });
        await interaction.deferReply({ flags: eph });
        const r = await hq.approve(interaction.client, gid, interaction.user.id);
        if (r.error) return interaction.editReply(r.error);
        await done(`-# ✅ approved by <@${interaction.user.id}> · trial for ${hq.TRIAL_DAYS} days`);
        return interaction.editReply('✅ Approved · Airi built the HQ and told them.');
      }
      if (action === 'decline' || action === 'ask') {
        return interaction.showModal(new ModalBuilder().setCustomId(`hq:${action}send:${gid}`).setTitle(action === 'ask' ? 'Ask them a question' : 'Decline (optional reason)')
          .addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('text').setLabel(action === 'ask' ? 'Your question' : 'Reason (they will see it)')
            .setStyle(TextInputStyle.Paragraph).setMaxLength(500).setRequired(action === 'ask'))));
      }
      if (action === 'declinesend') {
        const why = interaction.fields.getTextInputValue('text')?.trim() ?? '';
        await hq.decline(interaction.client, gid, interaction.user.id, why);
        await done(`-# ✖️ declined by <@${interaction.user.id}>${why ? `: ${why}` : ''}`);
        return interaction.reply({ content: '✖️ Declined · Airi let them know kindly.', flags: eph });
      }
      if (action === 'asksend') {
        const q = interaction.fields.getTextInputValue('text').trim();
        const u = h.lead_id ? await interaction.client.users.fetch(h.lead_id).catch(() => null) : null;
        const ok = await u?.send({ content: `💬 **A question about your HQ application (${h.name})**\n> ${q.replace(/\n/g, '\n> ')}\n-# reply in the main HQ: ${config.supportUrl}`, allowedMentions: { parse: [] } }).then(() => true).catch(() => false);
        await interaction.message.reply({ content: `-# 💬 <@${interaction.user.id}> asked: ${q.slice(0, 300)}${ok ? '' : ' (their DMs are closed)'}`, allowedMentions: { parse: [] } }).catch(() => {});
        return interaction.reply({ content: ok ? '💬 Sent to them by DM.' : '💬 Their DMs are closed, so it is noted on the application only.', flags: eph });
      }
      return interaction.deferUpdate();
    },
  },

  setup(client) {
    const scheduler = require('../../lib/scheduler');
    client.once('ready', async () => {
      await hq.ensureMain(client).catch((e) => console.warn('[hq] main', e.message));
      const g = client.guilds.cache.get(config.supportGuildId);
      if (g) await hq.build(g, { main: true }).catch((e) => console.warn('[hq] build main', e.message));
      const has = await require('../../db').query("SELECT 1 FROM jobs WHERE kind = 'hq.health' AND NOT done LIMIT 1").catch(() => null);
      if (has && !has.rowCount) await scheduler.schedule('hq.health', new Date(Date.now() + 3600e3));
    });
    scheduler.on('hq.health', async (c) => {
      await hq.health(c).catch((e) => console.warn('[hq] health', e.message));
      await scheduler.schedule('hq.health', new Date(Date.now() + 86400e3));
    });
    scheduler.on('hq.trial', async (c, { gid }) => {
      const h = await hq.get(gid);
      if (h?.status !== 'trial') return;
      await hq.setStatus(c, gid, 'active');
      const u = h.lead_id ? await c.users.fetch(h.lead_id).catch(() => null) : null;
      await u?.send(`☕ **${h.name} is now a full Regional HQ!**\n-# thank you for welcoming new baristas into the Airi world 🤍`).catch(() => {});
    });
  },
};
