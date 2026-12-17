// v1.1 style: no embeds. Every message Airi sends with an embed is turned into plain lines here, in one place:
//   bold headline (the embed title or author) · the text · fields as small sections · the footer as a grey line.
// Pictures attached to the message still show (attachment://…). /embed keeps real embeds (payload.keepEmbeds).
const MAX = 2000;

function embedToLines(e) {
  const d = typeof e?.toJSON === 'function' ? e.toJSON() : (e?.data ?? e ?? {});
  const out = [];
  const head = d.title ?? d.author?.name;
  if (head) out.push(/\*\*/.test(head) ? head : `**${head}**`);
  if (d.title && d.author?.name) out.push(`-# ${d.author.name}`);
  if (d.description) out.push(d.description);
  const fields = d.fields ?? [];
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i];
    const name = String(f.name ?? '').trim(); const value = String(f.value ?? '').trim();
    if (!name || name === '​') { if (value) out.push(value); continue; }
    out.push(value.includes('\n') ? `**${name}**\n${value}` : `**${name}** · ${value}`);
  }
  if (d.footer?.text) out.push(`-# ${d.footer.text}`);
  const img = d.image?.url;
  if (img && !img.startsWith('attachment://')) out.push(img);
  return out.join('\n');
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

module.exports = { convert, embedToLines, install, addHook };
