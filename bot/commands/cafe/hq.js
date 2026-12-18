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

const STATUS = { main: '🏛️ main HQ', trial: '🌱 trial', active: '☕ Regional HQ' };

module.exports = {
  data: anywhere(new SlashCommandBuilder()
    .setName('hq')
    .setDescription('The Airi HQs: the Barista Academy and the global order board 🏛️')
    .addSubcommand((s) => s.setName('list').setDescription('Every Airi HQ, with an invite'))
    .addSubcommand((s) => s.setName('apply').setDescription('Ask for this server to become a Regional HQ (admins)'))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand(false) ?? 'list';
    const eph = MessageFlags.Ephemeral;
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
