// v1.3.1 (#106): the café radio in a voice channel, with a control panel (picture, station menu, volume, pause, stop).
// Stations: "Lo-fi music" (licensed tracks added with tools/radio/add_music.py, credited on the panel) and Airi's own
// ambient stations: real recordings (tools/radio/real_ambience.py) and Airi's piano (tools/radio/make_radio.py). Each station or track is one high-quality Ogg/Opus file (192 kbps);
// the volume is changed live (inlineVolume with @discordjs/opus), so it never restarts the sound.
// Airi leaves by herself when only bots are left in the channel.
const path = require('node:path');
const fs = require('node:fs');
const {
  SlashCommandBuilder, MessageFlags, PermissionFlagsBits, ChannelType, Events,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder,
} = require('discord.js');
const { query } = require('../../db');

const DIR = path.join(__dirname, '..', '..', 'assets', 'radio');
const AMBIENT = {
  cozy: { name: 'Cozy mix', emoji: '☕', about: 'Airi\'s piano with soft rain and a little fire' },
  lofi: { name: 'Airi\'s piano', emoji: '🎹', about: 'a gentle solo piano, made by Airi' },
  rain: { name: 'Rain on the window', emoji: '🌧️', about: 'light rain and drops on the window' },
  cafe: { name: 'Café murmur', emoji: '🫖', about: 'soft chatter, cups and plates in a busy café' },
  fire: { name: 'Fireplace', emoji: '🔥', about: 'a crackling fire on a cold evening' },
  night: { name: 'Quiet night', emoji: '🌙', about: 'crickets, wind in the trees and a faraway owl' },
};
// the licensed lo-fi tracks (bot/assets/radio/music/tracks.json); the station only shows when there are some
function tracks() {
  try { return JSON.parse(fs.readFileSync(path.join(DIR, 'music', 'tracks.json'), 'utf8')).filter((t) => fs.existsSync(path.join(DIR, 'music', `${t.id}.ogg`))); } catch { return []; }
}
function stations() {
  const out = {};
  if (tracks().length) out.music = { name: 'Lo-fi music', emoji: '🎧', about: `${tracks().length} chill lo-fi tracks, shuffled` };
  return Object.assign(out, AMBIENT);
}
const LEVELS = { 1: 'quiet', 2: 'medium', 3: 'normal' };
const GAIN = { 1: 0.3, 2: 0.6, 3: 1 }; // live volume for each level
const now = new Map(); // guildId -> { player, station, level, paused, channelId, by, panel: {channelId, messageId}, track }

let V = null;
const voice = () => (V ??= require('@discordjs/voice'));

function nextTrack(s) {
  const list = tracks(); if (!list.length) return null;
  if (!s.queue?.length) { s.queue = list.map((t) => t.id).sort(() => Math.random() - 0.5); if (s.queue[0] === s.track?.id && s.queue.length > 1) s.queue.push(s.queue.shift()); }
  const id = s.queue.shift(); return list.find((t) => t.id === id) ?? list[0];
}
function resource(s, { advance = false } = {}) {
  const v = voice();
  let file;
  if (s.station === 'music') {
    if (advance || !s.track) s.track = nextTrack(s);
    file = path.join(DIR, 'music', `${s.track.id}.ogg`);
  } else { s.track = null; file = path.join(DIR, `${s.station}.ogg`); }
  const r = v.createAudioResource(fs.createReadStream(file), { inputType: v.StreamType.OggOpus, inlineVolume: true });
  r.volume.setVolume(GAIN[s.level] ?? 0.6);
  s.resource = r;
  return r;
}

function stop(guildId) {
  const s = now.get(guildId);
  now.delete(guildId);
  try { s?.player.stop(true); } catch { /* already stopped */ }
  try { voice().getVoiceConnection(guildId)?.destroy(); } catch { /* already gone */ }
  return s;
}

// ---------- the control panel ----------
async function panel(guild, s, note = '') {
  const st = stations()[s.station] ?? AMBIENT.cozy;
  const ch = guild.channels.cache.get(s.channelId);
  const pic = await require('../../lib/radiocard').radioCard({ station: s.station, name: st.name, level: s.level, paused: s.paused, channel: ch?.name }).catch(() => null);
  const credit = s.track ? (s.track.artist === 'Airi' ? `-# 🎵 **${s.track.title}** · an Airi original` : `-# 🎵 **${s.track.title}** · ${s.track.artist} · ${s.track.license}${s.track.link ? ` · <${s.track.link}>` : ''}`) : '';
  const all = stations();
  return {
    content: [
      `📻 **Café radio · ${st.emoji} ${st.name}**${s.paused ? ' · paused' : ''}`,
      `-# ${st.about} · in ${ch ?? 'the voice channel'} · volume ${LEVELS[s.level]}${note ? ` · ${note}` : ''}`,
      credit,
    ].filter(Boolean).join('\n'),
    files: pic ? [pic] : [], attachments: [], allowedMentions: { parse: [] },
    components: [
      new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('radio:station').setPlaceholder('📻 Pick a station…')
        .addOptions(Object.entries(all).map(([k, v]) => ({ label: v.name, value: k, emoji: v.emoji, description: v.about.slice(0, 100), default: k === s.station })))),
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('radio:down').setEmoji('🔉').setLabel('Quieter').setStyle(ButtonStyle.Secondary).setDisabled(s.level <= 1),
        new ButtonBuilder().setCustomId('radio:up').setEmoji('🔊').setLabel('Louder').setStyle(ButtonStyle.Secondary).setDisabled(s.level >= 3),
        new ButtonBuilder().setCustomId('radio:pause').setEmoji(s.paused ? '▶️' : '⏸️').setLabel(s.paused ? 'Play' : 'Pause').setStyle(ButtonStyle.Primary),
        ...(s.station === 'music' ? [new ButtonBuilder().setCustomId('radio:skip').setEmoji('⏭️').setLabel('Next').setStyle(ButtonStyle.Secondary)] : []),
        new ButtonBuilder().setCustomId('radio:stop').setEmoji('⏹️').setLabel('Stop').setStyle(ButtonStyle.Danger),
      ),
    ],
  };
}
// keep the posted panel in step (track changes, auto-leave)
async function refreshPanel(client, gid, off = null) {
  const s = now.get(gid) ?? off; if (!s?.panel) return;
  const ch = await client.channels.fetch(s.panel.channelId).catch(() => null);
  const msg = await ch?.messages.fetch(s.panel.messageId).catch(() => null); if (!msg) return;
  if (off) return msg.edit({ content: `📻 **Radio off** · ${off.reason ?? 'see you next time'} 🤍\n-# start it again with /radio play`, components: [], attachments: [], files: [] }).catch(() => {});
  return msg.edit(await panel(msg.guild, s)).catch(() => {});
}

async function play(channel, station, by, level = 2) {
  const v = voice();
  const gid = channel.guild.id;
  let s = now.get(gid);
  const conn = v.joinVoiceChannel({ channelId: channel.id, guildId: gid, adapterCreator: channel.guild.voiceAdapterCreator, selfDeaf: true });
  if (!s) {
    const player = v.createAudioPlayer({ behaviors: { noSubscriber: v.NoSubscriberBehavior.Pause } });
    s = { player, station, level, paused: false, channelId: channel.id, by, panel: null, track: null };
    player.on(v.AudioPlayerStatus.Idle, () => { // loop the ambient loop, or go to the next track
      const c = now.get(gid); if (!c || c.paused) return;
      c.player.play(resource(c, { advance: c.station === 'music' }));
      if (c.station === 'music') refreshPanel(channel.client, gid);
    });
    player.on('error', (e) => { console.warn('[radio]', e.message); const c = now.get(gid); if (c) setTimeout(() => c.player.play(resource(c, { advance: true })), 1000); });
    conn.on(v.VoiceConnectionStatus.Disconnected, async () => {
      try { await Promise.race([v.entersState(conn, v.VoiceConnectionStatus.Signalling, 5000), v.entersState(conn, v.VoiceConnectionStatus.Connecting, 5000)]); } catch { const o = stop(gid); if (o) refreshPanel(channel.client, gid, { ...o, reason: 'I was disconnected' }); }
    });
    now.set(gid, s);
  }
  Object.assign(s, { station, channelId: channel.id, by, paused: false });
  if (station !== 'music') s.track = null;
  conn.subscribe(s.player);
  s.player.play(resource(s, { advance: station === 'music' }));
  await v.entersState(conn, v.VoiceConnectionStatus.Ready, 15000);
  return s;
}

const humans = (ch) => ch?.members?.filter((m) => !m.user.bot).size ?? 0;
async function canControl(interaction, s) {
  if (interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) return true;
  const m = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
  return m?.voice?.channelId === s.channelId;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('radio')
    .setDescription('The café radio: lo-fi and cozy sounds in your voice channel, with a control panel')
    .setDMPermission(false)
    .addSubcommand((s) => s.setName('play').setDescription('Airi joins your voice channel and opens the radio panel')
      .addStringOption((o) => o.setName('station').setDescription('What to play first (you can change it on the panel)')
        .addChoices({ name: '🎧 Lo-fi music', value: 'music' }, ...Object.entries(AMBIENT).map(([k, v]) => ({ name: `${v.emoji} ${v.name}`, value: k })))))
    .addSubcommand((s) => s.setName('panel').setDescription('Show the radio\'s control panel here'))
    .addSubcommand((s) => s.setName('stop').setDescription('Airi stops the radio and leaves the voice channel'))
    .addSubcommand((s) => s.setName('allow').setDescription('Staff: allow the radio in this server, or turn it off')
      .addBooleanOption((o) => o.setName('on').setDescription('On or off').setRequired(true))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const g = interaction.guild;
    if (!g) return interaction.reply({ content: '📻 The radio plays in a server\'s voice channel.', flags: MessageFlags.Ephemeral });
    const staff = interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild);

    if (sub === 'allow') {
      if (!staff) return interaction.reply({ content: '📻 That\'s for the server staff (Manage Server).', flags: MessageFlags.Ephemeral });
      const on = interaction.options.getBoolean('on');
      await require('../../lib/cafe').getCafe(g.id);
      await query('UPDATE cafes SET radio_on = $2 WHERE guild_id = $1', [g.id, on]);
      if (!on) { const o = stop(g.id); if (o) await refreshPanel(interaction.client, g.id, { ...o, reason: 'the staff turned the radio off' }); }
      return interaction.reply({ content: on ? '📻 **The radio is on** · anyone in a voice channel can use /radio play' : '📻 **The radio is off** in this server', flags: MessageFlags.Ephemeral });
    }
    if (sub === 'panel') {
      const s = now.get(g.id);
      if (!s) return interaction.reply({ content: '📻 **The radio is quiet** · start it with /radio play', flags: MessageFlags.Ephemeral });
      await interaction.deferReply();
      const msg = await interaction.editReply(await panel(g, s));
      s.panel = { channelId: msg.channelId, messageId: msg.id };
      return msg;
    }

    const member = await g.members.fetch(interaction.user.id).catch(() => null);
    const ch = member?.voice?.channel;
    if (sub === 'stop') {
      const s = now.get(g.id);
      if (!s) return interaction.reply({ content: '📻 The radio isn\'t playing.', flags: MessageFlags.Ephemeral });
      if (!staff && ch?.id !== s.channelId) return interaction.reply({ content: '📻 Only people in the radio\'s voice channel (or staff) can stop it.', flags: MessageFlags.Ephemeral });
      const o = stop(g.id); await refreshPanel(interaction.client, g.id, { ...o, reason: 'see you next time' });
      return interaction.reply({ content: '📻 **Radio off** · see you next time 🤍' });
    }

    // play
    const row = (await query('SELECT radio_on FROM cafes WHERE guild_id = $1', [g.id])).rows[0];
    if (row && row.radio_on === false) return interaction.reply({ content: '📻 The staff turned the radio off in this server.', flags: MessageFlags.Ephemeral });
    if (!ch) return interaction.reply({ content: '📻 Join a voice channel first, then try again.', flags: MessageFlags.Ephemeral });
    if (ch.type === ChannelType.GuildStageVoice) return interaction.reply({ content: '📻 The radio plays in normal voice channels, not stages.', flags: MessageFlags.Ephemeral });
    const perms = ch.permissionsFor(g.members.me);
    if (!perms?.has(PermissionFlagsBits.Connect) || !perms?.has(PermissionFlagsBits.Speak)) return interaction.reply({ content: `📻 I can't join ${ch}: I need **Connect** and **Speak** there.`, flags: MessageFlags.Ephemeral });
    const cur = now.get(g.id);
    if (cur && cur.channelId !== ch.id && humans(g.channels.cache.get(cur.channelId)) > 0 && !staff) {
      return interaction.reply({ content: `📻 The radio is already playing in <#${cur.channelId}>. Join it there, or ask staff to move it.`, flags: MessageFlags.Ephemeral });
    }
    let station = interaction.options.getString('station') ?? (tracks().length ? 'music' : 'cozy');
    if (station === 'music' && !tracks().length) station = 'cozy';
    await interaction.deferReply();
    let s;
    try { s = await play(ch, station, interaction.user.id, cur?.level ?? 2); } catch (e) {
      console.warn('[radio] join:', e.message); stop(g.id);
      return interaction.editReply('📻 I couldn\'t connect to the voice channel. Try again in a moment.');
    }
    const msg = await interaction.editReply(await panel(g, s));
    if (s.panel && (s.panel.messageId !== msg.id)) refreshPanel(interaction.client, g.id, { ...s, reason: 'moved to a new panel below' });
    s.panel = { channelId: msg.channelId, messageId: msg.id };
    return msg;
  },

  components: {
    radio: async (interaction, [action]) => {
      const g = interaction.guild; const s = g && now.get(g.id);
      if (!s) return interaction.update({ content: '📻 **Radio off** · start it again with /radio play', components: [], attachments: [], files: [] }).catch(() => {});
      if (!(await canControl(interaction, s))) return interaction.reply({ content: '📻 Join the radio\'s voice channel to use the panel.', flags: MessageFlags.Ephemeral });
      await interaction.deferUpdate();
      let note = '';
      if (action === 'stop') {
        const o = stop(g.id);
        return interaction.editReply({ content: `📻 **Radio off** · stopped by ${interaction.user} 🤍\n-# start it again with /radio play`, components: [], attachments: [], files: [], allowedMentions: { parse: [] } }).then(() => o);
      }
      if (action === 'pause') {
        s.paused = !s.paused;
        if (s.paused) s.player.pause(); else s.player.unpause();
      } else if (action === 'up' || action === 'down') {
        s.level = Math.min(3, Math.max(1, s.level + (action === 'up' ? 1 : -1)));
        s.resource?.volume?.setVolume(GAIN[s.level]);
      } else if (action === 'skip' && s.station === 'music') {
        s.paused = false; s.player.play(resource(s, { advance: true }));
      } else if (action === 'station') {
        const v = interaction.values?.[0];
        if (v && stations()[v]) { s.station = v; s.paused = false; s.player.play(resource(s, { advance: v === 'music' })); }
      }
      s.panel = { channelId: interaction.channelId, messageId: interaction.message.id };
      return interaction.editReply(await panel(g, s, note));
    },
  },

  setup(client) {
    // leave when only bots are left in the radio's channel (after a short grace)
    client.on(Events.VoiceStateUpdate, (before, after) => {
      const gid = (before.guild ?? after.guild).id; const s = now.get(gid);
      if (!s) return;
      if (after.id === client.user.id && !after.channelId) { const o = stop(gid); if (o) refreshPanel(client, gid, { ...o, reason: 'I was taken out of the voice channel' }); return; }
      if (after.id === client.user.id && after.channelId && after.channelId !== s.channelId) { s.channelId = after.channelId; refreshPanel(client, gid); } // moved by staff
      setTimeout(() => {
        const c = now.get(gid); if (!c) return;
        if (humans(client.guilds.cache.get(gid)?.channels.cache.get(c.channelId)) === 0) { const o = stop(gid); refreshPanel(client, gid, { ...o, reason: 'everyone left, so I did too' }); }
      }, 30_000);
    });
  },
  STATIONS: AMBIENT, stations, tracks,
  _now: now, _panel: panel,
};
