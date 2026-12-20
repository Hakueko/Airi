// Server-count milestones: every 100 servers from 200 on, Airi thanks every café.
// Nothing goes out by itself: when a milestone is reached the owner gets a preview in DMs with
// "Send to every café" / "Not now" (or types "airi send milestone"). Each milestone is sent once.
// The gift: a fixed 150 credits once per person (credits are global) and the 🎂 <n> Club badge per café (7 days),
// and a free crate in the café's pantry (a large pack of every ingredient on sale).
const path = require('node:path');
const { WORLD } = require('./world'); // v1.3: players, pets, badges… are global
const { AttachmentBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { query } = require('../db');

const STEP = 100;
const FIRST = 200;
const GIFT = 150;
const DAYS = 7;
const DAY = 86400000;
const reached = (count) => Math.floor(count / STEP) * STEP;
const fmtDate = (d) => d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '');

// The picture: the café cake, the number on the chalkboard in Airi's handwriting
async function picture(n) {
  const cv = require('./namecard').getCanvas();
  const base = path.join(__dirname, '..', 'assets', 'cards', 'milestone_base.png');
  if (!cv) return new AttachmentBuilder(path.join(__dirname, '..', 'assets', 'birthday.png'), { name: `airi-${n}.png` });
  try {
    const { createCanvas, loadImage } = cv;
    const img = await loadImage(base);
    const out = createCanvas(2000, 800); const ctx = out.getContext('2d');
    ctx.imageSmoothingEnabled = false; ctx.drawImage(img, 0, 0, 2000, 800);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const write = (s, y, size, color, maxw = 360) => {
      do { ctx.font = `${size}px Chalk`; if (ctx.measureText(s).width <= maxw) break; size -= 2; } while (size > 16);
      ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(2, size * 0.12); ctx.strokeStyle = 'rgba(20, 26, 24, 0.55)';
      ctx.strokeText(s, 1680, y); ctx.fillStyle = color; ctx.fillText(s, 1680, y);
    };
    write(n.toLocaleString('en-US'), 395, 92, 'rgb(240, 200, 140)');
    write('SERVERS', 465, 52, 'rgb(236, 232, 220)');
    write('~ thank you ~', 520, 30, 'rgb(240, 200, 140)');
    return new AttachmentBuilder(await out.encode('png'), { name: `airi-${n}.png` });
  } catch (e) {
    console.warn('[milestone] picture', e.message);
    return new AttachmentBuilder(path.join(__dirname, '..', 'assets', 'birthday.png'), { name: `airi-${n}.png` });
  }
}

function text(n, until) {
  return [
    `🎉 **Airi is now in ${n.toLocaleString('en-US')} servers!**`,
    '-# thank you for opening your cafés with me ☕ every order, every brew and every little pet made this happen',
    `-# 🎁 **for everyone** · ${GIFT} credits and the 🎂 **${n.toLocaleString('en-US')} Club** badge · press the button below`,
    '-# 🧺 **for your café** · a free crate in the pantry: a large pack of every basic ingredient (already added)',
    `-# open until ${fmtDate(until)} · next stop: ${(n + STEP).toLocaleString('en-US')} servers`,
  ].join('\n');
}
const giftRow = (n, disabled = false) => new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId(`ms:open:${n}`).setLabel('Open my gift').setEmoji('🎁').setStyle(ButtonStyle.Success).setDisabled(disabled));
async function message(n, until, { preview = false } = {}) {
  return { content: text(n, until), files: [await picture(n)], components: [giftRow(n, preview)], allowedMentions: { parse: [] } };
}

// A large pack of every ingredient on sale, straight into the pantry (doesn't touch the budget)
async function crate(gid, n) {
  const P = require('./pantry');
  for (const [k, g] of Object.entries(P.ING)) {
    if (!P.onSale(k)) continue;
    await query('INSERT INTO pantry (guild_id, ing, qty, expires_at, source) VALUES ($1, $2, $3, $4, \'gift\')', [gid, k, g.large[0], new Date(Date.now() + g.days * DAY)]);
  }
  await query('INSERT INTO pantry_log (guild_id, kind, what) VALUES ($1, \'gift\', $2)', [gid, `milestone ${n}`]).catch(() => {});
}

// ---------- reaching a milestone: ask the owner once ----------
async function ownerAsk(n) {
  const until = new Date(Date.now() + DAYS * DAY);
  return {
    first: {
      content: [`🎂 **Airi just reached ${n.toLocaleString('en-US')} servers!**`,
        '-# here\'s the thank-you for every café\'s news · nothing goes out until you press **Send to every café**',
        `-# the gift: ${GIFT} credits once per person, a badge in each café, a free pantry crate per café · open for ${DAYS} days from sending`].join('\n'),
      components: [new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`ms:send:${n}`).setLabel('Send to every café').setEmoji('📣').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`ms:later:${n}`).setLabel('Not now').setStyle(ButtonStyle.Secondary))],
    },
    preview: await message(n, until, { preview: true }),
  };
}

async function check(client) {
  const n = reached(client.guilds.cache.size);
  if (n < FIRST) return null;
  const r = await query('INSERT INTO milestones (n) VALUES ($1) ON CONFLICT (n) DO NOTHING RETURNING n', [n]);
  if (!r.rowCount) return null; // already asked about this one
  const ask = await ownerAsk(n);
  for (const id of await require('../commands/dev/showroom').ownerIds(client).catch(() => [])) {
    const u = await client.users.fetch(id).catch(() => null);
    if (!u) continue;
    await u.send(ask.first).catch((e) => console.warn('[milestone] dm', e.message));
    await u.send(ask.preview).catch(() => {});
  }
  console.log(`[milestone] reached ${n} servers, asked the owner`);
  return n;
}

// ---------- sending (only when the owner says so) ----------
async function sendAll(client, n, onProgress = () => {}) {
  await query('INSERT INTO milestones (n) VALUES ($1) ON CONFLICT (n) DO NOTHING', [n]);
  const row = (await query('UPDATE milestones SET sent_at = COALESCE(sent_at, now()), until = COALESCE(until, now() + ($2 || \' days\')::interval) WHERE n = $1 RETURNING until', [n, String(DAYS)])).rows[0];
  const until = new Date(row.until);
  const cafes = (await query('SELECT c.guild_id FROM cafes c WHERE c.is_open AND NOT EXISTS (SELECT 1 FROM milestone_posts p WHERE p.guild_id = c.guild_id AND p.n = $1)', [n])).rows;
  let sent = 0; let failed = 0;
  for (const c of cafes) {
    if (!client.guilds.cache.has(c.guild_id)) continue;
    const ch = await require('./cafelog').logChannel(client, c.guild_id).catch(() => null);
    let ok = false;
    if (ch) {
      ok = await ch.send(await message(n, until)).then(() => true).catch(() => false);
      if (ok) {
        await query('INSERT INTO milestone_posts (guild_id, n) VALUES ($1, $2) ON CONFLICT DO NOTHING', [c.guild_id, n]);
        await crate(c.guild_id, n).catch((e) => console.warn('[milestone] crate', e.message));
      }
    }
    if (ok) sent += 1; else failed += 1;
    if ((sent + failed) % 20 === 0) onProgress(sent, failed, cafes.length);
    await new Promise((r) => setTimeout(r, 1200));
  }
  return { sent, failed, total: cafes.length };
}

// ---------- the gift button ----------
async function claim(interaction, n) {
  const eph = (content) => interaction.reply({ content, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
  if (!interaction.guildId) return eph('🎁 **Open it in a café**\n-# this is only the preview: the real gift is in each café\'s news');
  const row = (await query('SELECT until FROM milestones WHERE n = $1', [n])).rows[0];
  if (!row?.until) return eph('🎁 **Not open yet**\n-# this is the preview: the gift opens when it\'s sent to the cafés');
  if (new Date(row.until) < new Date()) return eph(`🎁 **This gift has been put away**\n-# it was open until ${fmtDate(new Date(row.until))} · see you at ${(n + STEP).toLocaleString('en-US')} servers!`);
  const got = await query('INSERT INTO milestone_claims (guild_id, user_id, n) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING n', [interaction.guildId, interaction.user.id, n]);
  if (!got.rowCount) return eph('🎁 **You already opened yours here**\n-# one gift per person in each café');
  await require('./badges').award(interaction.guildId, interaction.user.id, `club_${n}`).catch(() => null);
  // credits are global: they come with the first gift only, wherever it was opened
  const first = await query('INSERT INTO milestone_gifts (user_id, n, guild_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING n', [interaction.user.id, n, interaction.guildId]);
  if (!first.rowCount) return eph(`🎂 **${n.toLocaleString('en-US')} Club badge added for this café!**\n-# your ${GIFT} credits came with the first gift you opened · they're the same everywhere`);
  const w = await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ($1, $2, $3::int)
    ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $3::int RETURNING credits`, [WORLD, interaction.user.id, GIFT]);
  return eph(`🎁 **Gift opened!**\n-# +${GIFT} credits · 🎂 ${n.toLocaleString('en-US')} Club badge · you now have ${w.rows[0].credits.toLocaleString('en-US')} credits`);
}

module.exports = { STEP, FIRST, GIFT, DAYS, reached, picture, text, message, crate, ownerAsk, check, sendAll, claim };
