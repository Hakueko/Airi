// v1.1 style: no embeds. Every message Airi sends with an embed is turned into plain lines here, in one place:
//   bold headline (the embed title or author) · the text · fields as small sections · the footer as a grey line.
// Pictures attached to the message still show (attachment://…). /embed keeps real embeds (payload.keepEmbeds).
const MAX = 2000;

// v1.3.2: minimal and cozy. The section label (author) is a small grey line on top, the title one bold line,
// "### headings" become plain bold, and detail lines ("»» **Rounds** · …", "☕ **At the table** · …") and short fields
// become small grey lines under the text, without the decorative arrow. No stray blank lines.
const ARROW = /^<a?:arrow\w*:\d+>\s*/i;
const DETAIL = /^(?:<a?:\w+:\d+>\s*|[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}][\uFE0F\u200D\p{Extended_Pictographic}]*\s*)?\*\*[^*\n]{1,48}\*\*\s*·/u;
function tidyText(text) {
  return String(text).split('\n').map((line) => {
    const t = line.trimEnd();
    const h = /^#{1,3}\s+(.+)$/.exec(t); if (h) return /\*\*/.test(h[1]) ? h[1] : `**${h[1]}**`;
    if (ARROW.test(t)) return `-# ${t.replace(ARROW, '')}`;
    if (DETAIL.test(t)) return `-# ${t}`;
    return t;
  }).join('\n');
}
function squeeze(lines) { // no blank line twice, none at the ends, none right before a small grey line
  const out = [];
  for (const l of lines.join('\n').split('\n')) {
    if (!l.trim()) { if (out.length && out[out.length - 1] !== '') out.push(''); continue; }
    if (l.startsWith('-# ') && out[out.length - 1] === '') out.pop();
    out.push(l);
  }
  while (out.length && out[out.length - 1] === '') out.pop();
  return out.join('\n');
}

function embedToLines(e) {
  const d = typeof e?.toJSON === 'function' ? e.toJSON() : (e?.data ?? e ?? {});
  const out = [];
  const label = d.author?.name; const title = d.title;
  if (label && (title || d.description)) out.push(`-# ${label}`);
  const head = title ?? (d.description ? null : label);
  if (head) out.push(/\*\*/.test(head) ? head : `**${head}**`);
  if (d.description) out.push(tidyText(d.description));
  const fields = d.fields ?? [];
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i];
    const name = String(f.name ?? '').trim().replace(ARROW, ''); const value = String(f.value ?? '').trim();
    if (!name || name === '​') { if (value) out.push(tidyText(value)); continue; }
    if (value.includes('\n') || value.length > 90) { out.push(`**${name}**\n${tidyText(value)}`); continue; }
    // short side-by-side fields share one small line: "Level 12 · Credits 1,240"
    const prev = out[out.length - 1];
    if (f.inline && fields[i - 1]?.inline && prev?.startsWith('-# ') && prev.length < 140) out[out.length - 1] = `${prev} · **${name}** ${value}`;
    else out.push(`-# **${name}** ${f.inline ? '' : '· '}${value}`);
  }
  if (d.footer?.text) out.push(`-# ${d.footer.text}`);
  const img = d.image?.url;
  if (img && !img.startsWith('attachment://')) out.push(img);
  return squeeze(out);
}

const ids = (re, s) => [...new Set([...String(s ?? '').matchAll(re)].map((m) => m[1]))];

function convert(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return payload;
  if (payload.keepEmbeds) { const { keepEmbeds, ...rest } = payload; void keepEmbeds; return rest; }
  if (!Array.isArray(payload.embeds) || !payload.embeds.length) return payload;
  const original = payload.content ?? '';
  const text = [original, ...payload.embeds.map(embedToLines)].filter((x) => x && String(x).trim()).join('\n');
  const content = text.length > MAX ? `${text.slice(0, MAX - 1)}…` : text;
  const next = { ...payload, content, embeds: [] };
  // Mentions inside the old embed never pinged: keep it that way (only mentions from the original content may ping)
  if (!payload.allowedMentions) next.allowedMentions = { users: ids(/<@!?(\d+)>/g, original), roles: ids(/<@&(\d+)>/g, original), repliedUser: false };
  return next;
}

// Other parts can adjust what goes out (the "cafe isn't open yet" reply gets a Set up button)
const HOOKS = [];
const addHook = (fn) => HOOKS.push(fn);

// Wraps the send/reply/edit methods of discord.js once, so no embed slips through anywhere
function install(discord) {
  const wrap = (proto, names) => {
    if (!proto) return;
    for (const n of names) {
      const orig = proto[n];
      if (typeof orig !== 'function' || orig.__plain) continue;
      const fn = function (payload, ...rest) {
        let p = convert(payload);
        for (const h of HOOKS) { try { p = h(this, p) ?? p; } catch (e) { console.warn('[plain hook]', e.message); } }
        return orig.call(this, p, ...rest);
      };
      fn.__plain = true;
      proto[n] = fn;
    }
  };
  const I = ['reply', 'editReply', 'followUp', 'update'];
  for (const k of ['CommandInteraction', 'ChatInputCommandInteraction', 'MessageComponentInteraction', 'ButtonInteraction', 'StringSelectMenuInteraction', 'ModalSubmitInteraction', 'UserContextMenuCommandInteraction', 'MessageContextMenuCommandInteraction']) wrap(discord[k]?.prototype, I);
  for (const k of ['TextChannel', 'NewsChannel', 'DMChannel', 'ThreadChannel', 'VoiceChannel', 'StageChannel', 'ForumChannel']) wrap(discord[k]?.prototype, ['send']);
  wrap(discord.Message?.prototype, ['edit', 'reply']);
  wrap(discord.InteractionWebhook?.prototype, ['send', 'editMessage']);
  wrap(discord.Webhook?.prototype, ['send', 'editMessage']);
}

module.exports = { convert, embedToLines, tidyText, install, addHook };
