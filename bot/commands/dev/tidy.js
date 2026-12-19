// "airi tidy server" (owner only, typed in the server): folds the channels Airi built over time (showroom, community,
// HQ) into one short, simple layout. Nothing changes until the owner presses ✅ on the plan Airi shows first.
//   - for every channel in the layout, Airi keeps the one that's there (or the first of the channels it replaces)
//   - channels that only repeat another one are deleted, after every place Airi remembers them (cafés, HQ, home,
//     boards, polls, jobs…) is pointed at the channel that replaces them
//   - channels Airi doesn't recognise are left alone, and so are their categories
//   - the kept channels move into four categories (their own permissions stay as they are); empty categories go
const { ChannelType, PermissionFlagsBits: P, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { query } = require('../../db');
const config = require('../../config');

const LINE = /^airi,?\s+tidy\s+server\s*$/i;
// a channel name without emojis, accents and separators ("👋・introductions" → "introductions", "☕・café" → "cafe")
const norm = (n) => String(n ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
// cat: where it goes · keep: names that ARE this channel · merge: names folded into it (deleted) · id: a fixed channel
const LAYOUT = [
  { cat: 'start', key: 'info', keep: ['info', 'information'], merge: ['welcome', 'rules', 'faq', 'baristacode', 'readme', 'starthere'] },
  { cat: 'start', key: 'news', keep: ['news', 'announcements'], merge: ['status', 'ownernews', 'behindthecounter', 'devlog', 'updates', 'changelog', 'giveaways'] },
  { cat: 'start', key: 'roles', keep: ['roles', 'selfroles'], merge: [] },
  { cat: 'cafe', key: 'chat', id: () => config.homeChannels?.chat, keep: ['chat', 'general', 'cafechat'], merge: ['international', 'intl', 'showcase', 'petcorner', 'ownerslounge'] },
  { cat: 'cafe', key: 'cafe', keep: ['cafe'], merge: ['games'] },
  { cat: 'cafe', key: 'cafenews', keep: ['cafenews'], merge: ['baristanews', 'favorites', 'favourites', 'birthdays', 'events', 'hqevents', 'plaza', 'market', 'halloffame'] },
  { cat: 'cafe', key: 'intros', keep: ['introductions', 'intros'], merge: [] },
  { cat: 'cafe', key: 'academy', keep: ['baristaacademy', 'academy'], merge: [] },
  { cat: 'cafe', key: 'board', keep: ['orderboard'], merge: [] },
  { cat: 'cafe', key: 'ideas', keep: ['recipeideas'], merge: ['suggestions', 'storyclub'] },
  { cat: 'cafe', key: 'table', voice: true, keep: ['cafetable'], merge: ['lounge'] },
  { cat: 'cafe', key: 'study', voice: true, keep: ['studycorner'], merge: [] },
  { cat: 'help', key: 'support', keep: ['support'], merge: ['help', 'bugreports', 'setuphelp', 'feedback'] },
  { cat: 'help', key: 'tickets', keep: ['tickets'], merge: [] },
  { cat: 'team', key: 'teamchat', keep: ['teamchat', 'staffchat'], merge: ['staffannouncements'] },
  { cat: 'team', key: 'modlog', keep: ['modlog'], merge: ['ticketlog'] },
  { cat: 'team', key: 'errors', keep: ['airierrors'], merge: [] },
  { cat: 'team', key: 'applications', keep: ['hqapplications'], merge: [] },
  { cat: 'team', key: 'council', keep: ['hqcouncil'], merge: [] },
];
const CATS = {
  start: { name: '📌 Start here', match: ['starthere', 'start'] },
  cafe: { name: '☕ The café', match: ['thecafe', 'cafe', 'airihq', 'community'] },
  help: { name: '🛠️ Help', match: ['help', 'helpfeedback', 'support'] },
  team: { name: '🔒 Team', match: ['team', 'staff'], private: true },
};
const plans = new Map(); // id -> { guildId, by, keep: Map(key -> channel), drop: [{ ch, into }], at }

function plan(guild) {
  const all = [...guild.channels.cache.values()].filter((c) => c.type !== ChannelType.GuildCategory && !c.isThread?.());
  const used = new Set(); const keep = new Map(); const drop = [];
  // Discord won't delete the channels a Community server needs (rules, community updates): they always stay
  const needed = new Set([guild.rulesChannelId, guild.publicUpdatesChannelId, guild.safetyAlertsChannelId].filter(Boolean));
  const voiceOk = (c, t) => (t.voice ? [ChannelType.GuildVoice, ChannelType.GuildStageVoice].includes(c.type) : ![ChannelType.GuildVoice, ChannelType.GuildStageVoice].includes(c.type));
  for (const t of LAYOUT) { // the channel that stays: the fixed one, else one named like it, else the first it replaces
    const fixed = t.id?.() && guild.channels.cache.get(t.id());
    const k = fixed ?? all.find((c) => !used.has(c.id) && voiceOk(c, t) && t.keep.includes(norm(c.name)))
      ?? all.find((c) => !used.has(c.id) && voiceOk(c, t) && t.merge.includes(norm(c.name)));
    if (k) { keep.set(t.key, k); used.add(k.id); }
  }
  for (const t of LAYOUT) { // everything else with one of its names folds into it
    const into = keep.get(t.key); if (!into) continue;
    for (const c of all) if (!used.has(c.id) && !needed.has(c.id) && voiceOk(c, t) && [...t.keep, ...t.merge].includes(norm(c.name))) { drop.push({ ch: c, into }); used.add(c.id); }
  }
  const other = all.filter((c) => !used.has(c.id));
  return { keep, drop, other };
}

// Point everything Airi remembers about a channel at another one (channel IDs are unique, so this is safe everywhere)
async function repoint(from, to) {
  const cols = (await query(`SELECT table_name AS t, column_name AS c, data_type AS d FROM information_schema.columns
    WHERE table_schema = 'public' AND (data_type = 'jsonb' OR (data_type = 'text' AND column_name LIKE '%channel%'))`)).rows;
  let n = 0;
  for (const { t, c, d } of cols) {
    if (t === 'chat_channels') { n += (await query('DELETE FROM chat_channels WHERE channel_id = $1', [from]).catch(() => ({ rowCount: 0 }))).rowCount; continue; }
    const sql = d === 'jsonb'
      ? `UPDATE "${t}" SET "${c}" = replace("${c}"::text, $1, $2)::jsonb WHERE "${c}"::text LIKE '%' || $3 || '%'`
      : `UPDATE "${t}" SET "${c}" = $2 WHERE "${c}" = $1`;
    const args = d === 'jsonb' ? [`"${from}"`, `"${to}"`, `"${from}"`] : [from, to];
    n += (await query(sql, args).catch(() => ({ rowCount: 0 }))).rowCount;
  }
  return n;
}

function preview(guild, p) {
  const by = (cat) => LAYOUT.filter((t) => t.cat === cat && p.keep.has(t.key)).map((t) => {
    const k = p.keep.get(t.key); const merged = p.drop.filter((d) => d.into.id === k.id).map((d) => `#${d.ch.name}`);
    return `${k}${merged.length ? ` ← ${merged.join(', ')}` : ''}`;
  });
  const lines = ['🧹 **Tidy plan for this server**', '-# nothing changes until you press ✅ · ← means "folded into it": those channels are deleted (their messages too)'];
  for (const [k, c] of Object.entries(CATS)) { const l = by(k); if (l.length) lines.push(`**${c.name}**`, ...l.map((x) => `-# ${x}`)); }
  lines.push(`🗑️ **${p.drop.length} channels go** · ✅ **${p.keep.size} stay**${p.other.length ? ` · 🤍 ${p.other.length} I don't know stay as they are: ${p.other.slice(0, 12).map((c) => `#${c.name}`).join(', ')}${p.other.length > 12 ? '…' : ''}` : ''}`);
  return lines.join('\n').slice(0, 1990);
}

async function run(guild, p, say) {
  const me = guild.members.me;
  if (!me.permissions.has(P.ManageChannels)) throw new Error('I need **Manage Channels** for this.');
  let refs = 0; let gone = 0;
  for (const d of p.drop) { refs += await repoint(d.ch.id, d.into.id); }
  // the four categories (reuse a matching one), team private
  const cats = {};
  const existing = [...guild.channels.cache.values()].filter((c) => c.type === ChannelType.GuildCategory);
  for (const [k, c] of Object.entries(CATS)) {
    if (![...p.keep.values()].length) break;
    cats[k] = existing.find((x) => !Object.values(cats).includes(x) && c.match.includes(norm(x.name)))
      ?? await guild.channels.create({ name: c.name, type: ChannelType.GuildCategory, reason: 'Airi tidy',
        permissionOverwrites: c.private ? [{ id: guild.roles.everyone.id, deny: [P.ViewChannel] }, { id: me.id, allow: [P.ViewChannel, P.SendMessages, P.ManageChannels] }] : [] }).catch(() => null);
    if (cats[k] && cats[k].name !== c.name) await cats[k].setName(c.name).catch(() => {});
  }
  await say('🧹 moving the channels…');
  let pos = 0;
  for (const cat of Object.keys(CATS)) {
    for (const t of LAYOUT.filter((x) => x.cat === cat)) {
      const k = p.keep.get(t.key); if (!k || !cats[cat]) continue;
      if (k.parentId !== cats[cat].id) await k.setParent(cats[cat].id, { lockPermissions: false, reason: 'Airi tidy' }).catch(() => {});
      await k.setPosition(pos++).catch(() => {});
    }
  }
  await say(`🧹 folding ${p.drop.length} channels…`);
  for (const d of p.drop) { if (await d.ch.delete('Airi tidy: folded into another channel').then(() => true).catch(() => false)) gone += 1; }
  // empty categories go
  let cgone = 0;
  for (const c of guild.channels.cache.filter((x) => x.type === ChannelType.GuildCategory).values()) {
    if (Object.values(cats).includes(c)) continue;
    if (!guild.channels.cache.some((x) => x.parentId === c.id)) { if (await c.delete('Airi tidy: empty').then(() => true).catch(() => false)) cgone += 1; }
  }
  return { gone, cgone, refs };
}

module.exports = {
  LINE, norm, plan, repoint,
  components: {
    tidy: async (interaction, [action, id]) => {
      const p = plans.get(id);
      if (!p || p.by !== interaction.user.id) return interaction.reply({ content: '🧹 That plan is gone or isn\'t yours. Type `airi tidy server` again.', ephemeral: true });
      if (action === 'no') { plans.delete(id); return interaction.update({ content: '🧹 Okay, nothing changed.', components: [] }); }
      plans.delete(id);
      await interaction.update({ content: '🧹 Tidying up… this takes a minute.', components: [] });
      const say = (t) => interaction.editReply({ content: t }).catch(() => {});
      try {
        const r = await run(interaction.guild, plan(interaction.guild), say); // planned again now, so nothing stale gets deleted
        const ch = interaction.guild.channels.cache.get(interaction.channelId);
        const msg = `✨ **All tidy!** ${r.gone} channels folded away, ${r.cgone} empty categories removed, ${r.refs} links moved to the channels that replace them.\n-# check \`airi home status\` to see where I post now`;
        if (ch) await say(msg); else await interaction.user.send(msg).catch(() => {});
      } catch (e) { console.error('[tidy]', e); await say(`⚠️ ${e.message}`); }
      return null;
    },
  },
  setup(client) {
    client.on('messageCreate', async (message) => {
      const t = message.content?.trim();
      if (!message.guild || message.author.bot || !t || !LINE.test(t)) return;
      if (!(await require('./showroom').ownerIds(client).catch(() => [])).includes(message.author.id)) return;
      const p = plan(message.guild);
      if (!p.drop.length) return message.reply({ content: '🧹 Nothing to fold: this server is already tidy!', allowedMentions: { parse: [] } }).catch(() => {});
      const id = `${Date.now()}`; plans.set(id, { by: message.author.id, at: Date.now() });
      setTimeout(() => plans.delete(id), 10 * 60e3);
      return message.reply({ content: preview(message.guild, p), allowedMentions: { parse: [] },
        components: [new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId(`tidy:yes:${id}`).setEmoji('✅').setLabel('Tidy it').setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId(`tidy:no:${id}`).setEmoji('✖️').setLabel('Cancel').setStyle(ButtonStyle.Secondary))] }).catch(() => {});
    });
  },
};
