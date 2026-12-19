// v1.3.1 (#106): the café radio in a voice channel, with a cozy control panel.
// Stations: "Lo-fi music" (royalty-free tracks added with tools/radio/add_music.py, credited on the panel) and the
// ambient stations: real recordings (tools/radio/real_ambience.py) and Airi's piano (tools/radio/make_radio.py).
// Each station or track is one high-quality Ogg/Opus file. Airi decodes it, mixes in an optional sound layer
// (rain under the music, say), sets the volume live and sends it on, so no setting ever restarts the sound.
// Panel settings: station, a sound under it, 5 volume steps, pause, next/previous, play order (shuffle, in order,
// repeat one) and a sleep timer (lib/scheduler). The server's last choices are kept in cafes.radio_prefs.
// Airi leaves by herself when only bots are left in the channel.
const path = require('node:path');
const fs = require('node:fs');
const { Transform } = require('node:stream');
const {
  SlashCommandBuilder, MessageFlags, PermissionFlagsBits, ChannelType, Events, EmbedBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder,
} = require('discord.js');
const { query } = require('../../db');
const config = require('../../config');
const scheduler = require('../../lib/scheduler');

const DIR = path.join(__dirname, '..', '..', 'assets', 'radio');
const AMBIENT = {
  cozy: { name: 'Cozy mix', emoji: '☕', about: 'Airi\'s piano with soft rain and a little fire' },
  lofi: { name: 'Airi\'s piano', emoji: '🎹', about: 'a gentle solo piano, made by Airi' },
  rain: { name: 'Rain on the window', emoji: '🌧️', about: 'light rain and drops on the window' },
  cafe: { name: 'Café murmur', emoji: '🫖', about: 'soft chatter, cups and plates in a busy café' },
  fire: { name: 'Fireplace', emoji: '🔥', about: 'a crackling fire on a cold evening' },
  night: { name: 'Quiet night', emoji: '🌙', about: 'crickets, wind in the trees and a faraway owl' },
};
const LAYERS = ['rain', 'fire', 'cafe', 'night']; // sounds that can play softly under any station
const LEVELS = { 1: 'whisper', 2: 'soft', 3: 'medium', 4: 'cozy loud', 5: 'full' };
const GAIN = { 1: 0.15, 2: 0.3, 3: 0.5, 4: 0.75, 5: 1 };
const LAYER_GAIN = 0.4; // the sound under the station, next to the station itself
const MODES = { shuffle: { name: 'Shuffle', emoji: '🔀' }, order: { name: 'In order', emoji: '➡️' }, repeat: { name: 'Repeat this one', emoji: '🔂' } };
const SLEEP = [0, 15, 30, 60, 90, 120];

// the royalty-free lo-fi tracks (bot/assets/radio/music/tracks.json); the station only shows when there are some
function tracks() {
  try { return JSON.parse(fs.readFileSync(path.join(DIR, 'music', 'tracks.json'), 'utf8')).filter((t) => fs.existsSync(path.join(DIR, 'music', `${t.id}.ogg`))); } catch { return []; }
}
function stations() {
  const out = {};
  const n = tracks().length;
  if (n) out.music = { name: 'Lo-fi music', emoji: '🎧', about: `${n} chill lo-fi tracks` };
  return Object.assign(out, AMBIENT);
}
const now = new Map(); // guildId -> session (player, station, level, layer, mode, sleep, panel, track…)

let V = null;
const voice = () => (V ??= require('@discordjs/voice'));
let P = null;
const prism = () => (P ??= require('prism-media'));

// ---------- sound: decode, mix the layer in, live volume ----------
function pcm(file) {
  const p = prism();
  return fs.createReadStream(file).pipe(new p.opus.OggDemuxer()).pipe(new p.opus.Decoder({ rate: 48000, channels: 2, frameSize: 960 }));
}
function stopLayer(s) {
  const L = s.layer; s.layer = null;
  try { L?.src?.destroy(); } catch { /* gone */ }
}
function startLayer(s, key) {
  stopLayer(s);
  if (!key || !AMBIENT[key]) { s.layerKey = null; return; }
  const L = { key, q: [], len: 0, src: null };
  const run = () => {
    if (s.layer !== L) return;
    L.src = pcm(path.join(DIR, `${key}.ogg`));
    L.src.on('data', (b) => { L.q.push(b); L.len += b.length; if (L.len > 192_000) L.src.pause(); });
    L.src.on('end', run); // loop it
    L.src.on('error', (e) => console.warn('[radio] layer:', e.message));
  };
  s.layer = L; s.layerKey = key; run();
}
function take(L, n) {
  const out = Buffer.alloc(n); let o = 0;
  while (o < n && L.q.length) {
    const b = L.q[0]; const k = Math.min(b.length, n - o);
    b.copy(out, o, 0, k); o += k; L.len -= k;
    if (k === b.length) L.q.shift(); else L.q[0] = b.subarray(k);
  }
  if (L.len < 96_000 && L.src?.isPaused()) L.src.resume();
  return o ? out : null;
}
function mixer(s) {
  return new Transform({
    transform(chunk, _e, cb) {
      const L = s.layer; const b = L && take(L, chunk.length);
      if (!b) return cb(null, chunk);
      const src = chunk.byteOffset % 2 ? Buffer.from(chunk) : chunk;
      const a = new Int16Array(src.buffer, src.byteOffset, src.length >> 1);
      const c = new Int16Array(b.buffer, b.byteOffset, b.length >> 1);
      const out = new Int16Array(a.length);
      for (let i = 0; i < a.length; i += 1) { const v = a[i] + c[i] * LAYER_GAIN; out[i] = v > 32767 ? 32767 : v < -32768 ? -32768 : v; }
      cb(null, Buffer.from(out.buffer));
    },
  });
}

// ---------- what plays next ----------
function nextTrack(s, back = false) {
  const list = tracks(); if (!list.length) return null;
  const at = list.findIndex((t) => t.id === s.track?.id);
  if (back) { s.history ??= []; s.history.pop(); const id = s.history.pop(); return list.find((t) => t.id === id) ?? list[(at - 1 + list.length) % list.length]; }
  if (s.mode === 'repeat' && s.track) return list.find((t) => t.id === s.track.id) ?? list[0];
  if (s.mode === 'order') return list[(at + 1) % list.length];
  if (!s.queue?.length) { s.queue = list.map((t) => t.id).sort(() => Math.random() - 0.5); if (s.queue[0] === s.track?.id && s.queue.length > 1) s.queue.push(s.queue.shift()); }
  const id = s.queue.shift(); return list.find((t) => t.id === id) ?? list[0];
}
function resource(s, { advance = false, back = false } = {}) {
  const v = voice();
  let file;
  if (s.station === 'music') {
    if (advance || back || !s.track) s.track = nextTrack(s, back);
    (s.history ??= []).push(s.track.id); if (s.history.length > 30) s.history.shift();
    file = path.join(DIR, 'music', `${s.track.id}.ogg`);
  } else { s.track = null; file = path.join(DIR, `${s.station}.ogg`); }
  const r = v.createAudioResource(pcm(file).pipe(mixer(s)), { inputType: v.StreamType.Raw, inlineVolume: true });
  r.volume.setVolume(GAIN[s.level] ?? 0.5);
  s.resource = r; s.startedAt = Date.now();
  return r;
}

function stop(guildId) {
  const s = now.get(guildId);
  now.delete(guildId);
  if (s) { stopLayer(s); s.sleep = null; }
  try { s?.player.stop(true); } catch { /* already stopped */ }
  try { voice().getVoiceConnection(guildId)?.destroy(); } catch { /* already gone */ }
  return s;
}

// ---------- the server's radio settings ----------
async function prefs(gid) {
  const r = await query('SELECT radio_on, radio_prefs FROM cafes WHERE guild_id = $1', [gid]).catch(() => ({ rows: [] }));
  return { on: r.rows[0]?.radio_on !== false, ...(r.rows[0]?.radio_prefs ?? {}) };
}
function remember(gid, s) {
  const p = { station: s.station, level: s.level, layer: s.layerKey ?? null, mode: s.mode, staffOnly: !!s.staffOnly };
  return query('UPDATE cafes SET radio_prefs = $2::jsonb WHERE guild_id = $1', [gid, JSON.stringify(p)]).catch(() => {});
}

// ---------- the control panel ----------
const bar = (n) => '▰'.repeat(n) + '▱'.repeat(5 - n);
const mins = (ms) => { const m = Math.max(1, Math.round(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`; };
async function panel(guild, s, note = '') {
  const all = stations();
  const st = all[s.station] ?? AMBIENT.cozy;
  const ch = guild.channels.cache.get(s.channelId);
  const pic = await require('../../lib/radiocard').radioCard({ station: s.station, name: st.name, level: s.level, paused: s.paused, channel: ch?.name, layer: s.layerKey }).catch(() => null);
  const music = s.station === 'music';
  const t = s.track;
  const playing = music && t
    ? `🎵 **${t.title}**\n-# by ${t.artist}${t.license ? ` · ${t.license}` : ''}${t.link ? ` · [source](<${t.link}>)` : ''}`
    : `${st.emoji} ${st.about}`;
  const layer = s.layerKey ? `${AMBIENT[s.layerKey].emoji} ${AMBIENT[s.layerKey].name}` : 'nothing';
  const sleep = s.sleep ? `⏳ off in ${mins(s.sleep.at - Date.now())}` : 'off';
  const e = new EmbedBuilder()
    .setColor(s.paused ? config.colors.dark : config.colors.main)
    .setAuthor({ name: s.paused ? 'Café radio · paused' : 'Café radio · on air' })
    .setTitle(`${st.emoji} ${st.name}`)
    .setDescription(playing)
    .addFields(
      { name: '🔊 Volume', value: `${bar(s.level)} ${LEVELS[s.level]}`, inline: true },
      { name: '🌿 Under it', value: layer, inline: true },
      { name: '🌙 Sleep timer', value: sleep, inline: true },
      ...(music ? [{ name: '🎶 Play order', value: `${MODES[s.mode].emoji} ${MODES[s.mode].name}`, inline: true }] : []),
      { name: '🎙️ Channel', value: ch ? `${ch}` : 'the voice channel', inline: true },
      { name: '🙋 Panel', value: s.staffOnly ? 'staff only' : 'anyone in the channel', inline: true },
    )
    .setFooter({ text: note || 'Everything changes live, nothing restarts 🤍' });
  if (pic) e.setImage('attachment://airi_radio.png');

  const rows = [
    new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('radio:station').setPlaceholder('📻 Pick a station')
      .addOptions(Object.entries(all).map(([k, v]) => ({ label: v.name, value: k, emoji: v.emoji, description: v.about.slice(0, 100), default: k === s.station })))),
    new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('radio:layer').setPlaceholder('🌿 Add a soft sound under it')
      .addOptions(
        { label: 'Nothing under it', value: 'none', emoji: '🤍', description: 'just the station', default: !s.layerKey },
        ...LAYERS.filter((k) => k !== s.station).map((k) => ({ label: `${AMBIENT[k].name} underneath`, value: k, emoji: AMBIENT[k].emoji, description: AMBIENT[k].about.slice(0, 100), default: s.layerKey === k })),
      )),
    new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('radio:sleep').setPlaceholder('🌙 Sleep timer')
      .addOptions(SLEEP.map((m) => ({ label: m ? `Stop in ${mins(m * 60000)}` : 'No sleep timer', value: String(m), emoji: m ? '⏳' : '☀️', default: m ? s.sleep?.minutes === m : !s.sleep })))),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('radio:down').setEmoji('🔉').setStyle(ButtonStyle.Secondary).setDisabled(s.level <= 1),
      ...(music ? [new ButtonBuilder().setCustomId('radio:back').setEmoji('⏮️').setStyle(ButtonStyle.Secondary)] : []),
      new ButtonBuilder().setCustomId('radio:pause').setEmoji(s.paused ? '▶️' : '⏸️').setLabel(s.paused ? 'Play' : 'Pause').setStyle(ButtonStyle.Primary),
      ...(music ? [new ButtonBuilder().setCustomId('radio:skip').setEmoji('⏭️').setStyle(ButtonStyle.Secondary)] : []),
      new ButtonBuilder().setCustomId('radio:up').setEmoji('🔊').setStyle(ButtonStyle.Secondary).setDisabled(s.level >= 5),
    ),
    new ActionRowBuilder().addComponents(
      ...(music ? [new ButtonBuilder().setCustomId('radio:mode').setEmoji(MODES[s.mode].emoji).setLabel(MODES[s.mode].name).setStyle(ButtonStyle.Secondary)] : []),
      new ButtonBuilder().setCustomId('radio:refresh').setEmoji('🔄').setLabel('Refresh').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('radio:stop').setEmoji('⏹️').setLabel('Stop').setStyle(ButtonStyle.Danger),
    ),
  ];
  return { content: '', embeds: [e], files: pic ? [pic] : [], attachments: [], allowedMentions: { parse: [] }, components: rows };
}
const offPanel = (text) => ({
  content: '', files: [], attachments: [], components: [],
  embeds: [new EmbedBuilder().setColor(config.colors.dark).setTitle('📻 Radio off').setDescription(`${text} 🤍`).setFooter({ text: 'Start it again with /radio play' })],
});
// keep the posted panel in step (track changes, auto-leave)
async function refreshPanel(client, gid, off = null) {
  const s = now.get(gid) ?? off; if (!s?.panel) return;
  const ch = await client.channels.fetch(s.panel.channelId).catch(() => null);
  const msg = await ch?.messages.fetch(s.panel.messageId).catch(() => null); if (!msg) return;
  if (off) return msg.edit(offPanel(off.reason ?? 'see you next time')).catch(() => {});
  return msg.edit(await panel(msg.guild, s)).catch(() => {});
}

async function play(channel, station, by, p = {}) {
  const v = voice();
  const gid = channel.guild.id;
  let s = now.get(gid);
  const conn = v.joinVoiceChannel({ channelId: channel.id, guildId: gid, adapterCreator: channel.guild.voiceAdapterCreator, selfDeaf: true });
  if (!s) {
    const player = v.createAudioPlayer({ behaviors: { noSubscriber: v.NoSubscriberBehavior.Pause } });
    s = {
      player, station, level: GAIN[p.level] ? p.level : 3, mode: MODES[p.mode] ? p.mode : 'shuffle', staffOnly: !!p.staffOnly,
      paused: false, channelId: channel.id, by, panel: null, track: null, layer: null, layerKey: null, sleep: null,
    };
    player.on(v.AudioPlayerStatus.Idle, () => { // loop the ambient station, or go to the next track
      const c = now.get(gid); if (!c || c.paused) return;
      c.player.play(resource(c, { advance: c.station === 'music' }));
      if (c.station === 'music') refreshPanel(channel.client, gid);
    });
    player.on('error', (e) => { console.warn('[radio]', e.message); const c = now.get(gid); if (c) setTimeout(() => now.get(gid) === c && c.player.play(resource(c, { advance: true })), 1000); });
    conn.on(v.VoiceConnectionStatus.Disconnected, async () => {
      try { await Promise.race([v.entersState(conn, v.VoiceConnectionStatus.Signalling, 5000), v.entersState(conn, v.VoiceConnectionStatus.Connecting, 5000)]); } catch { const o = stop(gid); if (o) refreshPanel(channel.client, gid, { ...o, reason: 'I was disconnected' }); }
    });
    now.set(gid, s);
    if (p.layer && p.layer !== station) startLayer(s, p.layer);
  }
  Object.assign(s, { station, channelId: channel.id, by, paused: false });
  if (station !== 'music') s.track = null;
  if (s.layerKey === station) startLayer(s, null);
  conn.subscribe(s.player);
  s.player.play(resource(s, { advance: station === 'music' }));
  await v.entersState(conn, v.VoiceConnectionStatus.Ready, 15000);
  return s;
}

const humans = (ch) => ch?.members?.filter((m) => !m.user.bot).size ?? 0;
async function canControl(interaction, s) {
  if (interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) return true;
  if (s.staffOnly) return false;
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
      .addBooleanOption((o) => o.setName('on').setDescription('On or off').setRequired(true))
      .addBooleanOption((o) => o.setName('staff_only_panel').setDescription('Only staff can use the panel (default: anyone in the voice channel)'))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const g = interaction.guild;
    if (!g) return interaction.reply({ content: '📻 The radio plays in a server\'s voice channel.', flags: MessageFlags.Ephemeral });
    const staff = interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild);

    if (sub === 'allow') {
      if (!staff) return interaction.reply({ content: '📻 That\'s for the server staff (Manage Server).', flags: MessageFlags.Ephemeral });
      const on = interaction.options.getBoolean('on');
      const only = interaction.options.getBoolean('staff_only_panel');
      await require('../../lib/cafe').getCafe(g.id);
      await query('UPDATE cafes SET radio_on = $2 WHERE guild_id = $1', [g.id, on]);
      if (only !== null) {
        await query('UPDATE cafes SET radio_prefs = radio_prefs || jsonb_build_object(\'staffOnly\', $2::boolean) WHERE guild_id = $1', [g.id, only]);
        const s = now.get(g.id); if (s) { s.staffOnly = only; refreshPanel(interaction.client, g.id); }
      }
      if (!on) { const o = stop(g.id); if (o) await refreshPanel(interaction.client, g.id, { ...o, reason: 'the staff turned the radio off' }); }
      const extra = only === null ? '' : only ? ' · only staff can use the panel' : ' · anyone in the voice channel can use the panel';
      return interaction.reply({ content: on ? `📻 **The radio is on**${extra}` : '📻 **The radio is off** in this server', flags: MessageFlags.Ephemeral });
    }
    if (sub === 'panel') {
      const s = now.get(g.id);
      if (!s) return interaction.reply({ content: '📻 **The radio is quiet** · start it with /radio play', flags: MessageFlags.Ephemeral });
      await interaction.deferReply();
      const old = s.panel;
      const msg = await interaction.editReply(await panel(g, s));
      s.panel = { channelId: msg.channelId, messageId: msg.id };
      if (old && old.messageId !== msg.id) refreshPanel(interaction.client, g.id, { panel: old, reason: 'the panel moved to a newer message' });
      return msg;
    }

    const member = await g.members.fetch(interaction.user.id).catch(() => null);
    const ch = member?.voice?.channel;
    if (sub === 'stop') {
      const s = now.get(g.id);
      if (!s) return interaction.reply({ content: '📻 The radio isn\'t playing.', flags: MessageFlags.Ephemeral });
      if (!staff && (s.staffOnly || ch?.id !== s.channelId)) return interaction.reply({ content: s.staffOnly ? '📻 In this server only staff can stop the radio.' : '📻 Only people in the radio\'s voice channel (or staff) can stop it.', flags: MessageFlags.Ephemeral });
      const o = stop(g.id); await refreshPanel(interaction.client, g.id, { ...o, reason: 'see you next time' });
      return interaction.reply({ content: '📻 **Radio off** · see you next time 🤍' });
    }

    // play
    const p = await prefs(g.id);
    if (!p.on) return interaction.reply({ content: '📻 The staff turned the radio off in this server.', flags: MessageFlags.Ephemeral });
    if (p.staffOnly && !staff) return interaction.reply({ content: '📻 In this server only staff can start the radio.', flags: MessageFlags.Ephemeral });
    if (!ch) return interaction.reply({ content: '📻 Join a voice channel first, then try again.', flags: MessageFlags.Ephemeral });
    if (ch.type === ChannelType.GuildStageVoice) return interaction.reply({ content: '📻 The radio plays in normal voice channels, not stages.', flags: MessageFlags.Ephemeral });
    const perms = ch.permissionsFor(g.members.me);
    if (!perms?.has(PermissionFlagsBits.Connect) || !perms?.has(PermissionFlagsBits.Speak)) return interaction.reply({ content: `📻 I can't join ${ch}: I need **Connect** and **Speak** there.`, flags: MessageFlags.Ephemeral });
    const cur = now.get(g.id);
    if (cur && cur.channelId !== ch.id && humans(g.channels.cache.get(cur.channelId)) > 0 && !staff) {
      return interaction.reply({ content: `📻 The radio is already playing in <#${cur.channelId}>. Join it there, or ask staff to move it.`, flags: MessageFlags.Ephemeral });
    }
    const all = stations();
    let station = interaction.options.getString('station') ?? (all[p.station] ? p.station : (all.music ? 'music' : 'cozy'));
    if (!all[station]) station = 'cozy';
    await interaction.deferReply();
    let s;
    try { s = await play(ch, station, interaction.user.id, cur ? { level: cur.level, mode: cur.mode, staffOnly: cur.staffOnly } : p); } catch (e) {
      console.warn('[radio] join:', e.message); stop(g.id);
      return interaction.editReply('📻 I couldn\'t connect to the voice channel. Try again in a moment.');
    }
    remember(g.id, s);
    const msg = await interaction.editReply(await panel(g, s));
    if (s.panel && (s.panel.messageId !== msg.id)) refreshPanel(interaction.client, g.id, { panel: s.panel, reason: 'the panel moved to a newer message' });
    s.panel = { channelId: msg.channelId, messageId: msg.id };
    return msg;
  },

  components: {
    radio: async (interaction, [action]) => {
      const g = interaction.guild; const s = g && now.get(g.id);
      if (!s) return interaction.update(offPanel('the radio is resting')).catch(() => {});
      if (!(await canControl(interaction, s))) {
        return interaction.reply({ content: s.staffOnly ? '📻 In this server only staff can use the radio panel.' : '📻 Join the radio\'s voice channel to use the panel.', flags: MessageFlags.Ephemeral });
      }
      await interaction.deferUpdate();
      let note = '';
      const val = interaction.values?.[0];
      if (action === 'stop') {
        const o = stop(g.id);
        return interaction.editReply(offPanel(`stopped by ${interaction.user.displayName}, see you next time`)).then(() => o);
      }
      if (action === 'pause') {
        s.paused = !s.paused;
        if (s.paused) s.player.pause(); else s.player.unpause();
      } else if (action === 'up' || action === 'down') {
        s.level = Math.min(5, Math.max(1, s.level + (action === 'up' ? 1 : -1)));
        s.resource?.volume?.setVolume(GAIN[s.level]);
      } else if ((action === 'skip' || action === 'back') && s.station === 'music') {
        s.paused = false; s.player.play(resource(s, action === 'back' ? { back: true } : { advance: true }));
      } else if (action === 'mode' && s.station === 'music') {
        const order = Object.keys(MODES); s.mode = order[(order.indexOf(s.mode) + 1) % order.length]; s.queue = [];
        note = { shuffle: 'Tracks play in a random order', order: 'Tracks play one after another', repeat: 'This track plays again and again' }[s.mode];
      } else if (action === 'station') {
        if (val && stations()[val] && val !== s.station) {
          s.station = val; s.paused = false;
          if (s.layerKey === val) startLayer(s, null);
          s.player.play(resource(s, { advance: val === 'music' }));
        }
      } else if (action === 'layer') {
        startLayer(s, val === 'none' ? null : val);
        note = s.layerKey ? `${AMBIENT[s.layerKey].name} now plays softly underneath` : 'Just the station now';
      } else if (action === 'sleep') {
        const m = Number(val) || 0;
        if (m) {
          const token = `${Date.now()}`; const at = Date.now() + m * 60000;
          s.sleep = { at, minutes: m, token };
          await scheduler.schedule('radio.sleep', at, { guildId: g.id, token }).catch((e) => console.warn('[radio] sleep:', e.message));
          note = `Good night · the radio stops in ${mins(m * 60000)}`;
        } else { s.sleep = null; note = 'Sleep timer off'; }
      }
      remember(g.id, s);
      s.panel = { channelId: interaction.channelId, messageId: interaction.message.id };
      return interaction.editReply(await panel(g, s, note));
    },
  },

  setup(client) {
    scheduler.on('radio.sleep', async (c, { guildId, token }) => {
      const s = now.get(guildId);
      if (!s || s.sleep?.token !== token) return; // stopped, or the timer was changed since
      const o = stop(guildId); await refreshPanel(c, guildId, { ...o, reason: 'the sleep timer ended, sweet dreams' });
    });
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
  STATIONS: AMBIENT, LAYERS, GAIN, stations, tracks,
  _now: now, _panel: panel, _mixer: mixer, _startLayer: startLayer,
};
