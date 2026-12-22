// "airi tidy server" (owner only, typed in the server): folds the channels Airi built over time (showroom, community,
// HQ) into one short, simple layout of four categories. Nothing changes until the owner presses ✅ on the plan.
//   - every channel is recognised by its plain name or by its styled name ("airi style server"): °ฅ・🤎about-airi = info
//   - for every place in the layout Airi keeps one channel; channels that only repeat it are deleted, after every
//     place Airi remembers them (cafés, HQ, home, boards, polls, jobs…) points at the channel that stays
//   - channels Airi doesn't recognise are left alone (in their category), and so are the ones Discord requires
//   - kept channels go into the four categories in order (their own permissions stay); in a styled server the
//     categories and channels get the cozy style again, so everything matches; empty categories are removed
const { ChannelType, PermissionFlagsBits: P, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { query } = require('../../db');
const config = require('../../config');
const style = require('../../lib/serverstyle');

const LINE = /^airi,?\s+tidy\s+server\s*$/i;
// a plain channel name without emojis, accents and separators ("👋・introductions" → "introductions", "☕・café" → "cafe")
const norm = (n) => String(n ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');

// The layout. cat: its category · name: the channel's name in a styled server · keep / merge: plain names and
// styled keys (lib/serverstyle) that ARE this channel / are folded into it · voice · id: a fixed channel
const CATS = {
  start: { plain: '📌 Start here', label: 'INFO', title: 'WELCOME', emoji: '🤎', match: ['starthere', 'infowelcome'] },
  cafe: { plain: '☕ The café', label: 'CAFÉ', title: 'THE COUNTER', emoji: '☕', match: ['thecafe', 'cafethecounter'] },
  corners: { plain: '🌷 Community', label: 'COMMUNITY', title: 'CORNERS', emoji: '🌷', match: ['community', 'communitycorners'] },
  academy: { plain: '🎓 The Academy', label: 'ACADEMY', title: 'BARISTA SCHOOL', emoji: '🎓', match: ['theacademy', 'academy', 'academybaristaschool'] },
  help: { plain: '🛠️ Help', label: 'INFO', title: 'HELP DESK', emoji: '🧸', match: ['help', 'helpfeedback', 'infohelpdesk'] },
  team: { plain: '🔒 Team', label: 'STAFF', title: 'BACK ROOM', emoji: '💼', match: ['team', 'staffbackroom'], private: true },
};
const LAYOUT = [
  { cat: 'start', key: 'rules', name: 'rules', keep: ['rules'], merge: ['baristacode'] },
  { cat: 'start', key: 'info', name: 'about-airi', keep: ['info', 'information', 'aboutairi'], merge: ['welcome', 'faq', 'readme', 'starthere'] },
  { cat: 'start', key: 'news', name: 'news', keep: ['news'], merge: ['status', 'ownernews', 'behindthecounter', 'devlog', 'updates', 'changelog'] },
  { cat: 'start', key: 'announce', name: 'announcements', keep: ['announcements', 'announce'], merge: [] }, // the owner's: votes, movie nights…
  { cat: 'start', key: 'giveaway', name: 'giveaway', keep: ['giveaway', 'giveaways'], merge: [] },
  { cat: 'start', key: 'roles', name: 'roles', keep: ['roles', 'selfroles'], merge: [] },
  { cat: 'cafe', key: 'chat', name: 'chit-chat', id: () => config.homeChannels?.chat, keep: ['chat', 'chitchat', 'general', 'cafechat'], merge: ['intl', 'international', 'showcase', 'pets', 'petcorner', 'ownerchat', 'ownerslounge'] },
  { cat: 'cafe', key: 'cafe', name: 'café', keep: ['cafe'], merge: ['games'] },
  { cat: 'cafe', key: 'cafenews', name: 'café-news', keep: ['cafenews'], merge: ['baristanews', 'baristaboard', 'favorites', 'favourites', 'birthdays', 'events', 'hqevents', 'plaza', 'market', 'halloffame'] },
  { cat: 'cafe', key: 'intros', name: 'intros', keep: ['intros', 'introductions'], merge: [] },
  { cat: 'cafe', key: 'ideas', name: 'suggestions', keep: ['suggestions', 'recipeideas'], merge: ['storyclub'] },
  { cat: 'cafe', key: 'partners', name: 'partnerships', keep: ['partners', 'partnerships'], merge: [] },
  { cat: 'cafe', key: 'table', name: 'café table', voice: true, keep: ['table', 'cafetable'], merge: ['lounge'] },
  { cat: 'cafe', key: 'study', name: 'study corner', voice: true, keep: ['study', 'studycorner'], merge: [] },
  { cat: 'corners', key: 'perksguide', name: 'perks-guide', keep: ['perksguide'], merge: [] },
  { cat: 'corners', key: 'selfies', name: 'selfies', keep: ['selfies'], merge: [] },
  { cat: 'corners', key: 'petpics', name: 'pet-pics', keep: ['petpics'], merge: [] },
  { cat: 'corners', key: 'cozysnaps', name: 'cozy-snaps', keep: ['cozysnaps'], merge: [] },
  { cat: 'corners', key: 'art', name: 'art', keep: ['art'], merge: [] },
  { cat: 'corners', key: 'contests', name: 'contests', keep: ['contests', 'contest'], merge: [] },
  { cat: 'corners', key: 'entries', name: 'contest-entries', keep: ['contestentries', 'submissions'], merge: [] },
  { cat: 'corners', key: 'love', name: 'what-we-love', keep: ['whatwelove', 'recommendations', 'recs'], merge: [] },
  { cat: 'corners', key: 'lounge', name: 'cozy-lounge', keep: ['cozylounge'], merge: [] },
  { cat: 'academy', key: 'guide', name: 'academy-guide', keep: ['academyguide'], merge: [] },
  { cat: 'academy', key: 'academy', name: 'barista-academy', keep: ['baristaacademy', 'academy'], merge: [] },
  { cat: 'academy', key: 'board', name: 'order-board', keep: ['orderboard'], merge: [] },
  { cat: 'academy', key: 'students', name: 'student-lounge', keep: ['studentlounge'], merge: [] },
  { cat: 'academy', key: 'baristas', name: 'barista-lounge', keep: ['baristalounge'], merge: [] },
  { cat: 'help', key: 'support', name: 'support', keep: ['support'], merge: ['help', 'quickhelp', 'bugs', 'bugreports', 'feedback', 'ownerhelp', 'setuphelp'] },
  { cat: 'help', key: 'tickets', name: 'tickets', keep: ['tickets'], merge: [] },
  { cat: 'team', key: 'teamchat', name: 'team-chat', keep: ['teamchat', 'staffchat'], merge: ['teamnews', 'staffnews', 'staffannouncements'] },
  { cat: 'team', key: 'modlog', name: 'mod-log', keep: ['modlog'], merge: ['ticketlog'] },
  { cat: 'team', key: 'errors', name: 'airi-errors', keep: ['errors', 'airierrors'], merge: [] },
  { cat: 'team', key: 'applications', name: 'hq-applications', keep: ['hqapplications'], merge: [] },
  { cat: 'team', key: 'council', name: 'hq-council', keep: ['hqcouncil'], merge: [] },
];
const catTitle = (c) => `${c.label} ⌦ .｡.: ${c.title}`;
const isVoice = (c) => [ChannelType.GuildVoice, ChannelType.GuildStageVoice].includes(c.type);
// the names a channel answers to: its styled key (if styled) and its plain name
const ids = (c) => [style.styledKey(c.name), norm(c.name)].filter(Boolean);
const plans = new Map(); // id -> { by }

function plan(guild) {
  const all = [...guild.channels.cache.values()].filter((c) => c.type !== ChannelType.GuildCategory && !c.isThread?.());
  const needed = new Set([guild.rulesChannelId, guild.publicUpdatesChannelId, guild.safetyAlertsChannelId].filter(Boolean)); // Discord won't delete these
  const used = new Set(); const keep = new Map(); const drop = [];
  const fits = (c, t, list) => !used.has(c.id) && isVoice(c) === !!t.voice && ids(c).some((x) => list.includes(x));
  for (const t of LAYOUT) { // who stays: the fixed one, else one named like it, else the first of those it replaces
    const fixed = t.id?.() && guild.channels.cache.get(t.id());
    const k = (fixed && !used.has(fixed.id) ? fixed : null) ?? all.find((c) => fits(c, t, t.keep)) ?? all.find((c) => fits(c, t, t.merge));
    if (k) { keep.set(t.key, k); used.add(k.id); }
  }
  for (const t of LAYOUT) {
    const into = keep.get(t.key); if (!into) continue;
    for (const c of all) if (!needed.has(c.id) && fits(c, t, [...t.keep, ...t.merge])) { drop.push({ ch: c, into }); used.add(c.id); }
  }
  const other = all.filter((c) => !used.has(c.id));
  const styled = [...guild.channels.cache.values()].some((c) => c.type === ChannelType.GuildCategory && /⌦/.test(c.name));
  return { keep, drop, other, styled };
}

// Where a channel Airi wants to make (by its usual name, "🧺・market") belongs in a tidy server: the channel that
// already does that job (the market feed lives in #café-news), else the category it would go in
function spotFor(guild, name) {
  const n = norm(name);
  const t = LAYOUT.find((x) => !x.voice && (x.keep.includes(n) || x.merge.includes(n)));
  if (!t) return {};
  const all = [...guild.channels.cache.values()].filter((c) => c.type !== ChannelType.GuildCategory && !c.isThread?.() && !isVoice(c));
  const fixed = t.id?.() && guild.channels.cache.get(t.id());
  const channel = fixed ?? all.find((c) => ids(c).some((x) => t.keep.includes(x)));
  if (channel) return { channel };
  const c = CATS[t.cat]; const want = [norm(c.plain), norm(catTitle(c)), ...c.match];
  const category = [...guild.channels.cache.values()].find((x) => x.type === ChannelType.GuildCategory && want.includes(norm(x.name))) ?? null;
  return { category };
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

function preview(p) {
  const lines = ['🧹 **Tidy plan for this server**', '-# nothing changes until you press ✅ · ← means folded into it: those channels are deleted (their messages too)'];
  for (const [k, c] of Object.entries(CATS)) {
    const l = LAYOUT.filter((t) => t.cat === k && p.keep.has(t.key)).map((t) => {
      const ch = p.keep.get(t.key); const merged = p.drop.filter((d) => d.into.id === ch.id).map((d) => `#${d.ch.name}`);
      return `-# ${p.styled ? t.name : ch.name}${merged.length ? ` ← ${merged.join(', ')}` : ''}`;
    });
    if (l.length) lines.push(`**${p.styled ? catTitle(c) : c.plain}**`, ...l);
  }
  lines.push(`🗑️ **${p.drop.length} channels go** · ✅ **${p.keep.size} stay** in ${Object.keys(CATS).filter((k) => LAYOUT.some((t) => t.cat === k && p.keep.has(t.key))).length} categories${p.styled ? ', all in your server\'s style' : ''}`);
  if (p.other.length) lines.push(`🤍 left as they are: ${p.other.slice(0, 12).map((c) => `#${c.name}`).join(', ')}${p.other.length > 12 ? '…' : ''}`);
  return lines.join('\n').slice(0, 1990);
}

async function run(guild, p, say) {
  const me = guild.members.me;
  if (!me.permissions.has(P.ManageChannels)) throw new Error('I need **Manage Channels** for this.');
  let refs = 0; let gone = 0; let renamed = 0;
  for (const d of p.drop) refs += await repoint(d.ch.id, d.into.id);
  // the four categories: reuse one that matches (styled or plain), else make it; the team one is private
  const cats = {}; const taken = new Set();
  const existing = [...guild.channels.cache.values()].filter((c) => c.type === ChannelType.GuildCategory);
  for (const [k, c] of Object.entries(CATS)) {
    if (!LAYOUT.some((t) => t.cat === k && p.keep.has(t.key))) continue;
    const want = p.styled ? catTitle(c) : c.plain;
    const found = existing.find((x) => !taken.has(x.id) && (x.name === want || norm(x.name) === norm(want)))
      ?? existing.find((x) => !taken.has(x.id) && c.match.includes(norm(x.name)));
    cats[k] = found ?? await guild.channels.create({ name: want, type: ChannelType.GuildCategory, reason: 'Airi tidy',
      permissionOverwrites: c.private ? [{ id: guild.roles.everyone.id, deny: [P.ViewChannel] }, { id: me.id, allow: [P.ViewChannel, P.SendMessages, P.ManageChannels] }] : [] }).catch(() => null);
    if (cats[k]) { taken.add(cats[k].id); if (cats[k].name !== want) await cats[k].setName(want, 'Airi tidy').catch(() => {}); }
  }
  await say(`🧹 folding ${p.drop.length} channels…`);
  for (const d of p.drop) if (await d.ch.delete('Airi tidy: folded into another channel').then(() => true).catch(() => false)) gone += 1;
  await say('🧹 putting everything in its place…');
  for (const [k, c] of Object.entries(CATS)) {
    if (!cats[k]) continue;
    const list = LAYOUT.filter((t) => t.cat === k && p.keep.has(t.key)).map((t) => ({ t, ch: p.keep.get(t.key) }));
    const ordered = [...list.filter((x) => !x.t.voice), ...list.filter((x) => x.t.voice)]; // text first, voice last
    for (const [j, { t, ch }] of ordered.entries()) {
      if (ch.parentId !== cats[k].id) await ch.setParent(cats[k].id, { lockPermissions: false, reason: 'Airi tidy' }).catch(() => {});
      if (p.styled) { // the same cozy decoration pattern as "airi style server", so every name matches again
        const want = style.decorate(j, ordered.length, t.name, c.emoji);
        if (ch.name !== want) {
          const ok = await ch.setName(want, 'Airi tidy').catch(() => ch.setName(want.replace(/\s/g, '-'), 'Airi tidy').catch(() => null));
          if (ok) renamed += 1;
        }
      }
    }
    await guild.channels.setPositions(ordered.map((x, j) => ({ channel: x.ch.id, position: j }))).catch(() => {});
  }
  // empty categories go, then the four are put in order at the top
  let cgone = 0;
  for (const c of [...guild.channels.cache.values()].filter((x) => x.type === ChannelType.GuildCategory)) {
    if (Object.values(cats).includes(c)) continue;
    if (!guild.channels.cache.some((x) => x.parentId === c.id)) if (await c.delete('Airi tidy: empty').then(() => true).catch(() => false)) cgone += 1;
  }
  await guild.channels.setPositions(Object.keys(CATS).filter((k) => cats[k]).map((k, i) => ({ channel: cats[k].id, position: i }))).catch(() => {});
  return { gone, cgone, refs, renamed };
}

module.exports = {
  LINE, norm, plan, repoint, spotFor, LAYOUT, CATS, _run: run,
  components: {
    tidy: async (interaction, [action, id]) => {
      const p = plans.get(id);
      if (!p || p.by !== interaction.user.id) return interaction.reply({ content: '🧹 That plan is gone or isn\'t yours. Type `airi tidy server` again.', ephemeral: true });
      plans.delete(id);
      if (action === 'no') return interaction.update({ content: '🧹 Okay, nothing changed.', components: [] });
      await interaction.update({ content: '🧹 Tidying up… this takes a minute.', components: [] });
      const say = (t) => interaction.editReply({ content: t }).catch(() => {});
      try {
        await interaction.guild.channels.fetch();
        const r = await run(interaction.guild, plan(interaction.guild), say); // planned again now, so nothing stale gets deleted
        await say(`✨ **All tidy!** ${r.gone} channels folded away · ${r.cgone} empty categories removed · ${r.renamed} names restyled · ${r.refs} links moved to the channels that stay\n-# \`airi home status\` shows where I post now`);
      } catch (e) { console.error('[tidy]', e); await say(`⚠️ ${e.message}`); }
      return null;
    },
  },
  setup(client) {
    client.on('messageCreate', async (message) => {
      const t = message.content?.trim();
      if (!message.guild || message.author.bot || !t || !LINE.test(t)) return;
      if (!(await require('./showroom').ownerIds(client).catch(() => [])).includes(message.author.id)) return;
      await message.guild.channels.fetch().catch(() => {});
      const p = plan(message.guild);
      const id = `${Date.now()}`; plans.set(id, { by: message.author.id });
      setTimeout(() => plans.delete(id), 10 * 60e3);
      return message.reply({ content: preview(p), allowedMentions: { parse: [] },
        components: [new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId(`tidy:yes:${id}`).setEmoji('✅').setLabel('Tidy it').setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId(`tidy:no:${id}`).setEmoji('✖️').setLabel('Cancel').setStyle(ButtonStyle.Secondary))] }).catch(() => {});
    });
  },
};
