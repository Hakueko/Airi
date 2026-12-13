// Where Airi may talk. She chats in any channel, but she understands which ones aren't for chatting.
//   'open'   normal chat channel: she answers, reacts and joins in (depending on the mode)
//   'quiet'  people talk here, but not for chit-chat (art, counting, bot commands, vent…): she only answers when asked
//   'closed' not for members to text in (news, rules, roles, info, logs…): she never talks here
const { ChannelType, PermissionFlagsBits } = require('discord.js');

// Channel name words (emojis and separators are ignored, so "📢・announcements" and "self-roles" both match)
const CLOSED_WORDS = /^(rules?|info|information|announce\w*|news\w*|updates?|changelogs?|patch ?notes|roles?|selfroles?|reactionroles?|colou?rs?|welcome|welcomes|goodbyes?|verif\w*|logs?|audit|faq|guides?|readme|start ?here|tickets?|partners?\w*|affiliates?|boosts?|boosters?|giveaways?|polls?|starboard|hall ?of ?fame|bump\w*|server ?status|levels?|levelups?|leveling|levelling|achievements?|alerts?|feeds?)$/i;
const QUIET_WORDS = /^(staff|mods?|moderat\w*|admins?|counting|count|vent\w*|art|arts|artwork|fanart|drawings?|media|selfies?|pics|pictures?|photos?|showcase|screenshots?|clips?|memes?|music|suggest\w*|feedback|reports?|support|help|introduc\w*|intros?|commands?|bots?|botcommands|cmds?|spam|events?)$/i;
// Topic lines that say "this channel is not for chatting"
const CLOSED_TOPIC = /\b(read[- ]?only|no (chat|chatting|talking|messages|discussion)|do ?n[o']t (chat|talk|type|send)|don'?t (chat|talk|type))\b/i;
const QUIET_TOPIC = /\bonly (post|share|send|for) (your )?(art|images?|pics|pictures|photos|links|media|clips|memes|screenshots|commands)\b/i;

function words(name) {
  const plain = String(name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const list = plain.split(' ').filter(Boolean);
  // also try joined neighbours, so "self roles", "start here", "bot commands" count as one word
  return [...list, ...list.slice(1).map((w, i) => list[i] + w), plain];
}

// rules: Map(channelId -> 'allow' | 'block') from /airi channel
function kind(channel, author, rules = new Map()) {
  if (!channel) return 'closed';
  const base = channel.isThread?.() ? channel.parent ?? channel : channel;
  const own = rules.get(channel.id) ?? rules.get(base.id);
  if (own === 'block') return 'closed';
  if (own === 'allow') return 'open';
  if (base.type === ChannelType.GuildAnnouncement || channel.type === ChannelType.AnnouncementThread) return 'closed';
  const w = words(base.name);
  if (w.some((x) => CLOSED_WORDS.test(x))) return 'closed';
  if (CLOSED_TOPIC.test(base.topic ?? '')) return 'closed';
  // Read-only for members: @everyone can't post, and the person posting is staff → it's a staff board, not a chat
  const everyone = base.guild?.roles?.everyone;
  const perm = channel.isThread?.() ? PermissionFlagsBits.SendMessagesInThreads : PermissionFlagsBits.SendMessages;
  const membersCanPost = everyone ? base.permissionsFor?.(everyone)?.has(perm) !== false : true;
  const staff = author?.permissions?.has?.(PermissionFlagsBits.ManageMessages);
  if (!membersCanPost && staff) return 'closed';
  if (w.some((x) => QUIET_WORDS.test(x)) || QUIET_TOPIC.test(base.topic ?? '')) return 'quiet';
  if (base.nsfw) return 'quiet';
  return 'open';
}

module.exports = { kind, words };
