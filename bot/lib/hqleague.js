// v1.3 #18: what Regional HQs get on top of the Academy and the board.
// - language priority: the global board posts first in HQs that speak the guest's language, with a tag
// - the monthly HQ league: global orders brewed by each HQ's baristas; the winner gets a trophy on the 1st
// - mini events: every week a café party in each Regional HQ on Saturday evening in its own timezone (rewards paid by Airi)
// - the "Official Airi HQ" badge, on /hq info and the branch line
const { query } = require('../db');

// Rough language match between a guild's Discord locale ('it', 'es-ES', 'pt-BR'…) and the HQ form's free text
const LANGS = { en: ['english', 'en'], it: ['ital', 'it'], es: ['span', 'españ', 'espan', 'es'], pt: ['portug', 'pt', 'brasil', 'brazil'],
  fr: ['fren', 'fran', 'fr'], de: ['germ', 'deut', 'de'], nl: ['dutch', 'neder', 'nl'], pl: ['pol', 'pl'], tr: ['turk', 'tr'], ja: ['japan', 'ja', '日本'], ko: ['korea', 'ko'], ru: ['russ', 'ru'] };
function speaks(hqLang, locale) {
  if (!hqLang || !locale) return false;
  const k = String(locale).slice(0, 2).toLowerCase(); const t = String(hqLang).toLowerCase();
  return (LANGS[k] ?? [k]).some((w) => (w.length <= 2 ? new RegExp(`(^|[^a-z])${w}([^a-z]|$)`).test(t) : t.includes(w)));
}
// Sort HQs so the ones speaking the guest's language come first
function byLanguage(hqs, locale) {
  return [...hqs].sort((a, b) => Number(speaks(b.lang, locale)) - Number(speaks(a.lang, locale)));
}

const month = (d = new Date()) => d.toISOString().slice(0, 7);
async function standings(m = month()) {
  const from = `${m}-01T00:00:00Z`; const to = new Date(from); to.setUTCMonth(to.getUTCMonth() + 1);
  return (await query(`SELECT h.guild_id, h.name, count(o.id)::int AS n FROM hqs h
    LEFT JOIN orders o ON o.barista_guild = h.guild_id AND o.status = 'served' AND o.global_at IS NOT NULL AND o.served_at >= $1 AND o.served_at < $2
    WHERE h.status IN ('trial', 'active') GROUP BY 1, 2 ORDER BY n DESC, h.name LIMIT 10`, [from, to.toISOString()])).rows;
}
// The 1st: last month's winner gets the trophy, the Plaza hears about it
async function monthEnd(client) {
  const last = new Date(); last.setUTCDate(1); last.setUTCMonth(last.getUTCMonth() - 1);
  const top = (await standings(month(last))).filter((r) => r.n > 0);
  if (!top.length) return null;
  const w = top[0];
  await require('./branch').give(w.guild_id, 'hqleague', `HQ League ${month(last)}`);
  await require('./plaza').add('event', `🏆 ${w.name} won the HQ League for ${month(last)} with ${w.n} global orders brewed!`).catch(() => {});
  const ch = await require('./hq').mainChannel(client, 'fame').catch(() => null);
  await ch?.send({ content: `🏆 **HQ League · ${month(last)}**\n-# ${top.slice(0, 3).map((r, i) => `${['🥇', '🥈', '🥉'][i]} ${r.name} (${r.n})`).join(' · ')}`, allowedMentions: { parse: [] } }).catch(() => {});
  return w;
}

// Saturday 19:00 in the HQ's timezone ("UTC+2", "GMT-5", "+01:00", "Europe/Rome"…); 19:00 UTC if we can't tell
function offsetHours(tz) {
  const m = String(tz ?? '').match(/(?:utc|gmt)?\s*([+-])\s*(\d{1,2})(?::?(\d{2}))?/i);
  if (m) return (m[1] === '-' ? -1 : 1) * (Number(m[2]) + Number(m[3] ?? 0) / 60);
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' }).formatToParts(new Date());
    const o = parts.find((p) => p.type === 'timeZoneName')?.value.match(/GMT([+-]\d+)(?::(\d+))?/);
    if (o) return Number(o[1]) + Math.sign(Number(o[1])) * Number(o[2] ?? 0) / 60;
  } catch { /* not a zone name */ }
  return 0;
}
function saturdayEvening(tz, now = new Date()) {
  const d = new Date(now); d.setUTCHours(19, 0, 0, 0);
  while (d.getUTCDay() !== 6) d.setUTCDate(d.getUTCDate() + 1);
  return new Date(d.getTime() - offsetHours(tz) * 3600e3);
}
async function miniEvents(client) {
  const sch = require('./scheduler');
  const hqs = (await query("SELECT * FROM hqs WHERE status IN ('trial', 'active')")).rows;
  for (const h of hqs) {
    const at = saturdayEvening(h.timezone);
    await sch.schedule('staff.party', at, { gid: h.guild_id, by: 'airi', minutes: 60 });
    const ch = h.channels?.events ? await client.channels.fetch(h.channels.events).catch(() => null) : null;
    await ch?.send({ content: `🎉 **HQ café party this Saturday** <t:${Math.floor(at.getTime() / 1000)}:F>\n-# one hour, everyone welcome · Airi pays the buffet · /cafe events` }).catch(() => {});
  }
  return hqs.length;
}

const badge = (h) => (h?.status === 'main' ? '🏛️ Airi Main HQ' : h?.status === 'active' ? '🏛️ Official Airi HQ' : h?.status === 'trial' ? '🌱 Official Airi HQ (probation)' : null);

function setup(client) {
  const sch = require('./scheduler');
  const next = (dom, dow, h) => { const d = new Date(); d.setUTCHours(h, 5, 0, 0); if (d <= new Date()) d.setUTCDate(d.getUTCDate() + 1); if (dom) while (d.getUTCDate() !== dom) d.setUTCDate(d.getUTCDate() + 1); if (dow != null) while (d.getUTCDay() !== dow) d.setUTCDate(d.getUTCDate() + 1); return d; };
  const JOBS = { 'hq.league': [monthEnd, () => next(1, null, 12)], 'hq.mini': [miniEvents, () => next(null, 1, 11)] };
  for (const [k, [fn, nx]] of Object.entries(JOBS)) sch.on(k, async (c) => { await fn(c).catch((e) => console.warn(`[${k}]`, e.message)); await sch.schedule(k, nx()); });
  client.once('ready', async () => {
    for (const [k, [, nx]] of Object.entries(JOBS)) {
      const h = await query('SELECT 1 FROM jobs WHERE kind = $1 AND NOT done LIMIT 1', [k]).catch(() => null);
      if (h && !h.rowCount) await sch.schedule(k, nx());
    }
  });
}

module.exports = { speaks, byLanguage, standings, monthEnd, miniEvents, saturdayEvening, offsetHours, badge, setup };
