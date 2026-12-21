// Owner-only lines, typed as normal messages (no slash command, so nobody else sees them):
//   airi give xp @user 500          → XP (level-ups and role rewards work as usual)
//   airi give credits @user 500     → credits
//   airi take credits @user 200     → removes credits (never below 0)
//   airi cafe max / airi cafe level 12 → sets this server's café level (20 = every unlock)
//   airi usage / airi usage 7 / airi usage 30 → Airi chat tokens and cost across all servers (today, or the last N days)
//   airi preview update log → shows the v1.1 Update Log here · airi send update log → posts it in every café's news once
//   airi visit / airi visit juniper → a regular walks into this café now
//   airi setup stats → how many servers are active, quiet, closed or never set up, the busiest and newest by name, and a CSV of every server
//   airi preview v1.2 → DMs you the v1.2 Update Log with its Send button again · airi test v1.2 on|off → v1.2 in this server before release
//   airi road finish → finishes this café's current road level · airi road level 20 → jumps the road (quietly, unlocks included)
//   airi town finish → finishes everything being built in this café's town (testing)
//   airi give materials @user 50 → 50 of every town material
//   airi hq approve|pause|revoke|resume [server id] → a Regional HQ (no id: this server) · airi hq build → rebuild this HQ's channels and roles
//   airi licence revoke|restore|strike|senior|mentor|head @user → a barista licence
//   airi mute @user [days] · airi unmute @user · airi ban @user · airi unban @user → in the whole Airi world (v1.3)
//   airi world event Double Brew Weekend 48 [x2] → a world event (×2 season points for 48 hours) · airi world event stop
//   airi devlog <text> → posts "Behind the counter" in the community server's devlog channel (and a line on the Plaza)
//   airi guest cup <name> by <artist> (+ a picture) → a guest artist's cup becomes a collectible (Season Crates)
//   airi season end → ends this season now (recap on the Plaza, the next one starts)
//   airi home setup|status|pause|resume|starter|game [trivia|scramble|number|click]|event [trivia|words|numbers]|set <slot> #channel
//     → Airi's home server only (lib/airihome.js, handled in commands/chat/airihome.js)
//   airi preview milestone [200] → shows the server-count thank-you here · airi send milestone [200] → posts it in every café's news once
const { query } = require('../../db');
const { WORLD } = require('../../lib/world'); // v1.3: players, pets, badges… are global

const LINE = /^airi,?\s+(give|take)\s+(xp|credits?)\s+<@!?(\d+)>\s+(\d{1,7})\s*$/i;
const CAFE = /^airi,?\s+caf[eé]\s+(?:level\s+)?(max|\d{1,2})\s*$/i;
const USAGE = /^airi,?\s+usage(?:\s+(\d{1,3}))?\s*$/i;
const UPDATE = /^airi,?\s+(preview|send)\s+update(?:\s+log)?\s*$/i;
const VISIT = /^airi,?\s+(?:regular|visit)(?:\s+([a-z]+))?\s*$/i;
const SETUP_STATS = /^airi,?\s+setup\s+stats\s*$/i;
const MILESTONE = /^airi,?\s+(preview|send)\s+milestone(?:\s+(\d{3,6}))?\s*$/i;
const V12 = /^airi,?\s+(preview\s+v?1\.2|test\s+v?1\.2\s+(on|off))\s*$/i;
const ROAD = /^airi,?\s+road\s+(finish|level\s+(\d{1,3}))\s*$/i;
const TOWNFIN = /^airi,?\s+town\s+finish\s*$/i;
const MATS = /^airi,?\s+give\s+materials\s+<@!?(\d+)>\s+(\d{1,4})\s*$/i;
const HQ = /^airi,?\s+hq\s+(approve|pause|revoke|resume|build)(?:\s+(\d{15,21}))?\s*$/i;
const LIC = /^airi,?\s+licen[cs]e\s+(revoke|restore|strike|senior|mentor|head|barista)\s+<@!?(\d+)>\s*$/i;
const MOD = /^airi,?\s+(mute|unmute|ban|unban)\s+<@!?(\d+)>(?:\s+(\d{1,3}))?\s*$/i;
const WEV = /^airi,?\s+world\s+event\s+(stop|(.{3,60}?)\s+(\d{1,3})(?:\s*h)?(?:\s+x(\d))?)\s*$/i;
const SEASON_END = /^airi,?\s+season\s+end\s*$/i;
const V13 = /^airi,?\s+preview\s+v?1\.3\s*$/i;
const DEVLOG = /^airi,?\s+devlog\s+([\s\S]{5,1800})$/i; // v1.3 #71
const GUEST = /^airi,?\s+guest\s+cup\s+(.{3,40}?)\s+by\s+(.{2,40}?)\s*$/i; // v1.3 #119/#68: with a picture attached
const isOwnerLine = (t) => /^airi,?\s+(home\s+|tidy\s+server|academy\s+setup|refresh\s+posts|perks\s+setup|giveaway\s+|announcements?\s+setup)/i.test(t) || DEVLOG.test(t) || GUEST.test(t) || V13.test(t) || WEV.test(t) || SEASON_END.test(t) || MOD.test(t) || HQ.test(t) || LIC.test(t) || TOWNFIN.test(t) || V12.test(t) || ROAD.test(t) || MATS.test(t) || LINE.test(t) || CAFE.test(t) || USAGE.test(t) || UPDATE.test(t) || VISIT.test(t) || MILESTONE.test(t) || SETUP_STATS.test(t);
// Claude Haiku 5.5 prices, dollars per million tokens
const PRICE = { in: 0.10, out: 0.50 };
const k = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(n));
const usd = (inT, outT) => (inT * PRICE.in + outT * PRICE.out) / 1e6;
const money = (d) => (d < 0.01 ? `$${d.toFixed(4)}` : `$${d.toFixed(2)}`);

async function usageReport(client, days) {
  const where = days ? `day > CURRENT_DATE - $1::int` : 'day = CURRENT_DATE';
  const rows = (await query(`SELECT guild_id, SUM(replies)::int AS replies, SUM(in_tokens)::bigint AS i, SUM(out_tokens)::bigint AS o
    FROM chat_usage WHERE ${where} GROUP BY guild_id HAVING SUM(replies) > 0 OR SUM(in_tokens) > 0 ORDER BY SUM(in_tokens) + 5 * SUM(out_tokens) DESC`, days ? [days] : [])).rows
    .map((r) => ({ ...r, i: Number(r.i), o: Number(r.o) }));
  const title = days ? `last ${days} day${days === 1 ? '' : 's'}` : 'today (UTC)';
  if (!rows.length) return [`📊 **Airi chat usage** · ${title}\nNo server has talked to her yet.`];
  const tot = rows.reduce((a, r) => ({ replies: a.replies + r.replies, i: a.i + r.i, o: a.o + r.o }), { replies: 0, i: 0, o: 0 });
  const lines = [
    `📊 **Airi chat usage** · ${title}`,
    `**${tot.replies}** replies in **${rows.length}** server${rows.length === 1 ? '' : 's'} · ${k(tot.i)} in / ${k(tot.o)} out tokens · ≈ **${money(usd(tot.i, tot.o))}**`,
    days ? `-# About ${money(usd(tot.i, tot.o) / days)} a day on average` : '',
    '',
  ].filter((x, i) => x || i === 3);
  const top = rows.slice(0, 15);
  for (const [i, r] of top.entries()) {
    const g = client.guilds.cache.get(r.guild_id);
    const name = g?.name ?? `a server Airi left (${r.guild_id})`;
    lines.push(`\`${String(i + 1).padStart(2)}.\` **${name.slice(0, 40)}** · ${r.replies} replies · ${k(r.i)} / ${k(r.o)} tokens · ${money(usd(r.i, r.o))}`);
    if (g) {
      const owner = g.ownerId && (client.users.cache.get(g.ownerId) ?? (await client.users.fetch(g.ownerId).catch(() => null)));
      const who = owner ? `@${owner.username} (${g.ownerId})` : g.ownerId ? `unknown user (${g.ownerId})` : 'unknown';
      lines.push(`-# ⠀⠀Owner ${who} · ${Number(g.memberCount ?? 0).toLocaleString('en-US')} members · server id ${g.id}`);
    }
  }
  if (rows.length > top.length) {
    const rest = rows.slice(top.length).reduce((a, r) => ({ replies: a.replies + r.replies, i: a.i + r.i, o: a.o + r.o }), { replies: 0, i: 0, o: 0 });
    lines.push(`-# …and ${rows.length - top.length} more servers: ${rest.replies} replies · ${money(usd(rest.i, rest.o))}`);
  }
  lines.push(`-# Prices: $${PRICE.in.toFixed(2)} in / $${PRICE.out.toFixed(2)} out per million tokens (Claude Haiku 5.5). Days are UTC. Café news comments count too.`);
  // Split into Discord-sized messages (2,000 characters), never inside a line
  const out = [''];
  for (const l of lines) {
    if ((out[out.length - 1] + '\n' + l).length > 1990) out.push('');
    out[out.length - 1] += (out[out.length - 1] ? '\n' : '') + l;
  }
  return out;
}

module.exports = {
  LINE, CAFE, USAGE, isOwnerLine, usageReport,
  setup(client) {
    client.on('messageCreate', async (message) => {
      const t = message.content?.trim(); const m = t && LINE.exec(t); const c = t && CAFE.exec(t); const u = t && USAGE.exec(t);
      const up = t && UPDATE.exec(t); const vi = t && VISIT.exec(t); const ms = t && MILESTONE.exec(t); const ss = t && SETUP_STATS.test(t);
      const v12 = t && V12.exec(t); const rd = t && ROAD.exec(t); const mt = t && MATS.exec(t); const tf = t && TOWNFIN.test(t);
      const hqm = t && HQ.exec(t); const lic = t && LIC.exec(t); const md = t && MOD.exec(t); const wev = t && WEV.exec(t); const se = t && SEASON_END.test(t); const v13 = t && V13.test(t); const gc = t && GUEST.exec(t); const dl = t && DEVLOG.exec(t);
      if (!message.guild || message.author.bot || (!m && !c && !u && !up && !vi && !ms && !ss && !v12 && !rd && !mt && !tf && !hqm && !lic && !md && !wev && !se && !v13 && !gc && !dl)) return;
      const owners = await require('./showroom').ownerIds(client).catch(() => []);
      if (!owners.includes(message.author.id)) return;
      const say = (content) => message.reply({ content, allowedMentions: { parse: [] } }).catch(() => {});
      if (dl) { await require('../../lib/community').devlog(client, dl[1].trim(), message.member?.displayName ?? message.author.username); return message.react('📓').catch(() => {}); }
      if (gc) { // v1.3: a guest artist's cup becomes a real collectible (in Season Crates from now on)
        const a = message.attachments.find((x) => /image\/png|image\/gif|image\/jpe?g/.test(x.contentType ?? ''));
        if (!a) return say('🎨 Attach the cup picture (a PNG, ideally 24×24 or 48×48 pixel art) to the same message.');
        const r = await require('../../lib/collect').addGuest(gc[1], gc[2], a.url);
        return say(r.error ? `🎨 ${r.error}` : `🎨 **${r.item.name}** by ${r.item.artist} is a collectible now (id \`${r.item.id}\`) · it drops from 🎐 Season Crates · announced on the Plaza`);
      }
      if (v13) { const ok = await require('../../lib/updatelog13').dmOwner(client, { force: true }); return message.react(ok ? '📬' : '✅').catch(() => {}); }
      if (wev) { // v1.3: world events
        const WG = require('../../lib/worldgoal');
        if (wev[1].toLowerCase() === 'stop') { await WG.check().catch(() => {}); await query("DELETE FROM bot_state WHERE key = 'world_event'"); return say('🎉 World event stopped (reached tiers were paid).'); }
        const ev = await WG.start({ name: wev[2].trim(), hours: Number(wev[3]), mult: Number(wev[4] ?? 2) });
        return say(`🎉 **${ev.name}** · goal ${ev.goal} drinks · ×${ev.mult} season points until <t:${Math.floor(ev.until / 1000)}:f>`);
      }
      if (se) {
        await query('UPDATE seasons SET ends = now() WHERE starts <= now() AND ends > now()');
        const s2 = await require('../../lib/seasons').close(client);
        return say(s2 ? `🎐 **${s2.name}** ended · recap on the Plaza · a new season started` : '-# no season to end');
      }
      if (md) { // v1.3: mute / ban in the whole Airi world
        const P = require('../../lib/players');
        const act = md[1].toLowerCase(); const uid = md[2]; const days = Number(md[3] ?? 7);
        if (act === 'mute') await P.setFlag(uid, { muted_until: new Date(Date.now() + days * 86400e3) }, message.author.id);
        if (act === 'unmute') await P.setFlag(uid, { muted_until: null }, message.author.id);
        if (act === 'ban') await P.setFlag(uid, { banned: true }, message.author.id);
        if (act === 'unban') await P.setFlag(uid, { banned: false }, message.author.id);
        return say(`🛡️ <@${uid}> · ${{ mute: `muted for ${days} days (no market, trades, gifts or public posts)`, unmute: 'unmuted', ban: 'banned from Airi everywhere', unban: 'unbanned' }[act]}`);
      }
      if (hqm) { // v1.3: Regional HQs
        const hq = require('../../lib/hq');
        const gid = hqm[2] ?? message.guild.id; const act = hqm[1].toLowerCase();
        const g = client.guilds.cache.get(gid);
        if (act === 'build') {
          if (!g) return say('-# Airi isn\'t in that server');
          if (!(await hq.get(gid))) await query("INSERT INTO hqs (guild_id, status, name, decided_at) VALUES ($1, $2, $3, now())", [gid, gid === require('../../config').supportGuildId ? 'main' : 'trial', g.name]);
          await hq.build(g, { main: gid === require('../../config').supportGuildId });
          return say('🏛️ **HQ built** · Academy, order board, events and the barista roles are ready');
        }
        if (act === 'approve') {
          if (!(await hq.get(gid))) await query("INSERT INTO hqs (guild_id, status, name, lead_id, applied_at) VALUES ($1, 'applied', $2, $3, now())", [gid, g?.name ?? null, g?.ownerId ?? null]);
          const r = await hq.approve(client, gid, message.author.id);
          return say(r.error ? `-# ${r.error}` : `✅ **${g?.name ?? gid} is an HQ (trial)**`);
        }
        await hq.setStatus(client, gid, { pause: 'paused', revoke: 'revoked', resume: 'active' }[act]);
        return say(`🏛️ **${g?.name ?? gid}** · ${{ pause: 'paused', revoke: 'no longer an HQ', resume: 'active again' }[act]}`);
      }
      if (lic) { // v1.3: barista licences
        const L = require('../../lib/licence');
        const act = lic[1].toLowerCase(); const uid = lic[2];
        if (!(await L.get(uid))) {
          if (act === 'restore' || L.TIERS[act]) await L.issue(client, uid, message.guild.id);
          else return say('-# they have no licence');
        }
        if (act === 'revoke') await L.revoke(client, uid, true);
        else if (act === 'restore') { await L.revoke(client, uid, false); await query('UPDATE licences SET suspended_until = NULL, strikes = 0 WHERE user_id = $1', [uid]); }
        else if (act === 'strike') await L.strike(client, uid);
        else await L.setTier(client, uid, act);
        const l = await L.get(uid);
        return say(`🪪 <@${uid}> · ${L.label(l)} · ${l.revoked ? 'revoked' : l.suspended_until && new Date(l.suspended_until) > new Date() ? 'suspended' : 'valid'} · ${l.strikes} strikes`);
      }
      if (v12) { // v1.2: the Send DM again, or switch this server in/out of the test
        const rel = require('../../lib/release');
        if (v12[2]) {
          await rel.setTest(client, message.guild.id, v12[2].toLowerCase() === 'on');
          return message.reply({ content: `🗺️ **v1.2 is ${v12[2].toLowerCase() === 'on' ? 'on' : 'off'} in this server** · commands updated`, allowedMentions: { parse: [] } }).catch(() => {});
        }
        const ok = await require('../../lib/updatelog12').dmOwner(client, { force: true });
        return message.react(ok ? '📬' : '✅').catch(() => {});
      }
      if (rd) { // testing the Café Road
        const road = require('../../lib/road');
        const gid = message.guild.id;
        if (!(await require('../../lib/release').isOn(gid))) return message.reply({ content: '-# v1.2 isn\'t on in this server · `airi test v1.2 on` first', allowedMentions: { parse: [] } }).catch(() => {});
        const row = await road.get(gid);
        if (rd[1].toLowerCase() === 'finish') {
          const parts = row.parts.map((p) => ({ ...p, have: p.need }));
          await query('INSERT INTO road_help (guild_id, level, user_id, amount) VALUES ($1, $2, $3, 1) ON CONFLICT DO NOTHING', [gid, row.level, message.author.id]);
          await road.complete(gid, row, parts);
          return message.react('🗺️').catch(() => {});
        }
        const to = Math.max(1, Math.min(300, Number(rd[2])));
        const stars = { ...row.stars };
        for (let x = 1; x < to; x += 1) {
          stars[x] = stars[x] ?? 2;
          const un = road.unlockAt(x); if (un) await road.addUnlock(gid, `${un.type}:${un.key}`);
          if (road.PLOT_AT[x]) await require('../../lib/town').openPlot(null, gid, road.PLOT_AT[x], { quiet: true }).catch(() => {});
          if (x % 30 === 0) { const pl = road.PLACES[x / 30]; if (pl?.regular) await road.addUnlock(gid, `npc:${pl.regular}`); }
        }
        await query('UPDATE road SET level = $2, parts = $3, stars = $4, started_at = now() WHERE guild_id = $1', [gid, to, JSON.stringify(road.goalFor(to, await road.scaleFor(gid))), JSON.stringify(stars)]);
        return message.reply({ content: `🗺️ **Road set to level ${to}** · unlocks and plots up to here are in`, allowedMentions: { parse: [] } }).catch(() => {});
      }
      if (tf) { // testing the town: finish whatever is being built
        const town = require('../../lib/town');
        const rows = (await town.buildings(message.guild.id)).filter((r) => town.building(r));
        for (const r of rows) {
          await query('INSERT INTO town_help (guild_id, building, user_id, amount) VALUES ($1, $2, $3, 1) ON CONFLICT DO NOTHING', [message.guild.id, r.building, message.author.id]);
          await town.finish(client, message.guild.id, r.building, r.building_to);
        }
        return message.reply({ content: rows.length ? `🏗️ **Finished:** ${rows.map((r) => `${town.BUILDINGS[r.building].name} lv ${r.building_to}`).join(' · ')}` : '-# nothing is being built here', allowedMentions: { parse: [] } }).catch(() => {});
      }
      if (mt) { // testing the town
        const town = require('../../lib/town');
        for (const k of town.MAT_KEYS) await town.giveMaterial(message.guild.id, mt[1], k, Number(mt[2]));
        return message.react('🧱').catch(() => {});
      }
      if (up) { // the v1.1 Update Log: preview here, or send to every café's news once
        const log = require('../../lib/updatelog');
        if (up[1].toLowerCase() === 'preview') return message.channel.send(log.message()).catch(() => {});
        await message.reply({ content: '📣 Sending the Update Log to every café… I\'ll tell you when it\'s done.', allowedMentions: { parse: [] } }).catch(() => {});
        const r = await log.sendAll(client, (s2, f2, total) => message.channel.send({ content: `-# 📣 ${s2 + f2}/${total}…` }).catch(() => {}));
        return message.reply({ content: `📣 **Update Log sent** to ${r.sent} café${r.sent === 1 ? '' : 's'}${r.failed ? ` · ${r.failed} couldn't be reached (no channel or no permission)` : ''}`, allowedMentions: { parse: [] } }).catch(() => {});
      }
      if (ss) { // how many servers got their café going
        const out = await require('../../lib/onboard').stats(client).catch((e) => ({ content: `⚠️ ${e.message}` }));
        return message.reply({ ...out, allowedMentions: { parse: [] } }).catch(() => {});
      }
      if (ms) { // the server-count milestone thank-you: preview here, or send to every café's news once
        const M = require('../../lib/milestones');
        const n = ms[2] ? Number(ms[2]) : Math.max(M.FIRST, M.reached(client.guilds.cache.size));
        if (n % M.STEP || n < M.FIRST) return message.reply({ content: `-# milestones are every ${M.STEP} servers from ${M.FIRST}`, allowedMentions: { parse: [] } }).catch(() => {});
        if (ms[1].toLowerCase() === 'preview') { const a = await M.ownerAsk(n); return message.channel.send(a.preview).catch(() => {}); }
        await message.reply({ content: `📣 Sending the ${n} servers thank-you to every café… I'll tell you when it's done.`, allowedMentions: { parse: [] } }).catch(() => {});
        const r = await M.sendAll(client, n, (s2, f2, total) => message.channel.send({ content: `-# 📣 ${s2 + f2}/${total}…` }).catch(() => {}));
        return message.reply({ content: `🎉 **Thank-you sent** to ${r.sent} café${r.sent === 1 ? '' : 's'}${r.failed ? ` · ${r.failed} couldn't be reached (no channel or no permission)` : ''}`, allowedMentions: { parse: [] } }).catch(() => {});
      }
      if (vi) { // a regular walks in right now (for testing and the showroom)
        const npcs = require('../../lib/npcs');
        const key = vi[1]?.toLowerCase();
        if (key && !npcs.NPC[key]) return message.reply({ content: `-# regulars: ${npcs.KEYS.join(', ')}`, allowedMentions: { parse: [] } }).catch(() => {});
        const r = await npcs.visit(client, message.guild.id, { force: true, npcKey: key ?? null }).catch((e) => ({ error: e.message }));
        return message.react(r && !r.error ? '☕' : '⚠️').catch(() => {});
      }
      if (u) {
        const days = u[1] ? Math.max(1, Math.min(365, Number(u[1]))) : 0;
        const parts = await usageReport(client, days).catch((e) => [`⚠️ ${e.message}`]);
        await message.reply({ content: parts[0], allowedMentions: { parse: [] } }).catch(() => {});
        for (const p of parts.slice(1)) await message.channel.send({ content: p, allowedMentions: { parse: [] } }).catch(() => {});
        return;
      }
      if (c) {
        const lv = c[1].toLowerCase() === 'max' ? 20 : Math.max(1, Math.min(99, Number(c[1])));
        await query('INSERT INTO cafes (guild_id) VALUES ($1) ON CONFLICT DO NOTHING', [message.guild.id]);
        await query('UPDATE cafes SET level = $2, xp = 0 WHERE guild_id = $1', [message.guild.id, lv]);
        const p = require('../../lib/cafelevel').perks(lv);
        return message.reply({ content: `☕ This café is now **level ${lv}**: ${p.customDrinks} house drink${p.customDrinks === 1 ? '' : 's'}, trays hold ${p.trayMax}, rush hours last ${p.rushMinutes} min.${p.customDrinks ? '\n-# Design the drinks with /house-drinks.' : ''}`, allowedMentions: { parse: [] } }).catch(() => {});
      }
      const [, verb, what, uid, num] = m; const n = Number(num); const gid = message.guild.id;
      const take = verb.toLowerCase() === 'take';
      const member = await message.guild.members.fetch(uid).catch(() => null);
      const name = member?.displayName ?? 'them';
      if (member?.user.bot) return message.reply('🤖 Bots don\'t need that!').catch(() => {});
      try {
        if (/^xp$/i.test(what)) {
          if (take) return message.reply('XP can only be given, not taken.').catch(() => {});
          const levels = require('../../lib/levels');
          await require('../../lib/economy').touchWallet(gid, uid);
          await levels.check(client, gid, uid); // first time: quietly records their start level
          await query('UPDATE wallets SET xp = xp + $3 WHERE guild_id = $1 AND user_id = $2', [WORLD, uid, n]);
          const r = await levels.check(client, gid, uid);
          return message.reply({ content: `✨ **${name}** got **${n} XP**.${r ? ` Now level **${r.level}** (+${r.credits} credits${r.roles.length ? `, role ${r.roles.join(', ')}` : ''}).` : ''}`, allowedMentions: { parse: [] } });
        }
        const r = await query(
          `INSERT INTO wallets (guild_id, user_id, credits) VALUES ($1, $2, GREATEST(0, $3::int))
           ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = GREATEST(0, wallets.credits + $3::int) RETURNING credits`,
          [WORLD, uid, take ? -n : n]);
        return message.reply({ content: `🪙 ${take ? `Took **${n}** credits from` : `Gave **${n}** credits to`} **${name}**. They have **${r.rows[0].credits}** now.`, allowedMentions: { parse: [] } });
      } catch (e) {
        console.error('[owner line]', e);
        return message.reply('⚠️ That didn\'t work, check the logs.').catch(() => {});
      }
    });
  },
};
