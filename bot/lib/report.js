// Errors from any server go to a private channel (ERROR_CHANNEL_ID in Render), so the owner hears about them first.
// The same error is sent once per 15 minutes; repeats are counted and mentioned in the next report.
const seen = new Map(); // signature -> { at, extra }

function signature(err) {
  const msg = String(err?.message ?? err).replace(/\d{6,}/g, '#').slice(0, 120);
  const frame = String(err?.stack ?? '').split('\n').find((l) => l.includes('/bot/')) ?? '';
  return `${msg}|${frame.trim().replace(/:\d+\)?$/, '')}`;
}

async function report(client, err, where = {}) {
  try {
    const id = process.env.ERROR_CHANNEL_ID;
    if (!id || !client?.isReady?.()) return;
    const sig = signature(err); const now = Date.now(); const s = seen.get(sig);
    if (s && now - s.at < 15 * 60e3) { s.extra += 1; return; }
    seen.set(sig, { at: now, extra: 0 });
    if (seen.size > 500) seen.delete(seen.keys().next().value);
    const ch = await client.channels.fetch(id).catch(() => null);
    if (!ch?.send) return;
    const stack = String(err?.stack ?? err).split('\n').filter((l, i) => i === 0 || l.includes('/bot/')).slice(0, 6).join('\n');
    const lines = [
      `⚠️ **${where.what ?? 'Error'}**${where.guild ? ` in **${where.guild.name}**` : ''}`,
      `-# ${[where.guild && `server ${where.guild.id}`, where.user && `user ${where.user}`, s?.extra ? `also happened ${s.extra} more times since the last report` : null].filter(Boolean).join(' · ') || 'no server'}`,
      '```', stack.slice(0, 1500), '```',
    ];
    await ch.send({ content: lines.join('\n'), allowedMentions: { parse: [] } });
  } catch { /* reporting must never break anything */ }
}

module.exports = { report, signature };
