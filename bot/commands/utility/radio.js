// v1.3.1 (#106): the café radio in a voice channel. Airi joins your voice channel and plays one of her own loops
// (rain, lo-fi piano, café murmur, or all three). The loops are Ogg/Opus files made by tools/radio/make_radio.py,
// so nothing is encoded at runtime. She leaves by herself when nobody (but bots) is left in the channel.
const path = require('node:path');
const fs = require('node:fs');
const { SlashCommandBuilder, MessageFlags, PermissionFlagsBits, ChannelType, Events } = require('discord.js');
const { query } = require('../../db');

const DIR = path.join(__dirname, '..', '..', 'assets', 'radio');
const STATIONS = {
  cozy: { name: 'Cozy mix', emoji: '☕', about: 'lo-fi piano, rain and a quiet café, all together' },
  lofi: { name: 'Lo-fi piano', emoji: '🎹', about: 'soft keys and a lazy beat' },
  rain: { name: 'Rain on the window', emoji: '🌧️', about: 'rain and little drops on the glass' },
  cafe: { name: 'Café murmur', emoji: '🫖', about: 'a busy, cozy café: soft talk, cups and the espresso machine' },
};
const now = new Map(); // guildId -> { player, station, channelId, by }

let V = null;
const voice = () => (V ??= require('@discordjs/voice'));

function resource(station) {
  const v = voice();
  return v.createAudioResource(fs.createReadStream(path.join(DIR, `${station}.ogg`)), { inputType: v.StreamType.OggOpus });
}

function stop(guildId) {
  const s = now.get(guildId);
  now.delete(guildId);
  try { s?.player.stop(true); } catch { /* already stopped */ }
  try { voice().getVoiceConnection(guildId)?.destroy(); } catch { /* already gone */ }
}

async function play(channel, station, by) {
  const v = voice();
  const gid = channel.guild.id;
  let s = now.get(gid);
  const conn = v.joinVoiceChannel({ channelId: channel.id, guildId: gid, adapterCreator: channel.guild.voiceAdapterCreator, selfDeaf: true });
  if (!s) {
    const player = v.createAudioPlayer({ behaviors: { noSubscriber: v.NoSubscriberBehavior.Pause } });
    s = { player, station, channelId: channel.id, by };
    player.on(v.AudioPlayerStatus.Idle, () => { const c = now.get(gid); if (c) player.play(resource(c.station)); }); // loop forever
    player.on('error', (e) => { console.warn('[radio]', e.message); const c = now.get(gid); if (c) setTimeout(() => player.play(resource(c.station)), 1000); });
    conn.on(v.VoiceConnectionStatus.Disconnected, async () => {
      try { await Promise.race([v.entersState(conn, v.VoiceConnectionStatus.Signalling, 5000), v.entersState(conn, v.VoiceConnectionStatus.Connecting, 5000)]); } catch { stop(gid); }
    });
    now.set(gid, s);
  }
  s.station = station; s.channelId = channel.id; s.by = by;
  conn.subscribe(s.player);
  s.player.play(resource(station));
  await v.entersState(conn, v.VoiceConnectionStatus.Ready, 15000);
}

const humans = (ch) => ch?.members?.filter((m) => !m.user.bot).size ?? 0;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('radio')
    .setDescription('The café radio: Airi plays cozy sounds in your voice channel')
    .setDMPermission(false)
    .addSubcommand((s) => s.setName('play').setDescription('Airi joins your voice channel and plays the café radio')
      .addStringOption((o) => o.setName('station').setDescription('What to play (default: the cozy mix)')
        .addChoices(...Object.entries(STATIONS).map(([k, v]) => ({ name: `${v.emoji} ${v.name}`, value: k })))))
    .addSubcommand((s) => s.setName('stop').setDescription('Airi stops the radio and leaves the voice channel'))
    .addSubcommand((s) => s.setName('now').setDescription('What the radio is playing'))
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
      if (!on) stop(g.id);
      return interaction.reply({ content: on ? '📻 **The radio is on** · anyone in a voice channel can use /radio play' : '📻 **The radio is off** in this server', flags: MessageFlags.Ephemeral });
    }
    if (sub === 'now') {
      const s = now.get(g.id);
      return interaction.reply({ content: s ? `📻 **${STATIONS[s.station].emoji} ${STATIONS[s.station].name}** in <#${s.channelId}>\n-# ${STATIONS[s.station].about} · started by <@${s.by}>` : '📻 **The radio is quiet** · start it with /radio play', flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
    }

    const member = await g.members.fetch(interaction.user.id).catch(() => null);
    const ch = member?.voice?.channel;
    if (sub === 'stop') {
      const s = now.get(g.id);
      if (!s) return interaction.reply({ content: '📻 The radio isn\'t playing.', flags: MessageFlags.Ephemeral });
      if (!staff && ch?.id !== s.channelId) return interaction.reply({ content: '📻 Only people in the radio\'s voice channel (or staff) can stop it.', flags: MessageFlags.Ephemeral });
      stop(g.id);
      return interaction.reply({ content: '📻 **Radio off** · see you next time 🤍' });
    }

    // play
    const row = (await query('SELECT radio_on FROM cafes WHERE guild_id = $1', [g.id])).rows[0];
    if (row && row.radio_on === false) return interaction.reply({ content: '📻 The staff turned the radio off in this server.', flags: MessageFlags.Ephemeral });
    if (!ch) return interaction.reply({ content: '📻 Join a voice channel first, then try again.', flags: MessageFlags.Ephemeral });
    if (ch.type === ChannelType.GuildStageVoice) return interaction.reply({ content: '📻 The radio plays in normal voice channels, not stages.', flags: MessageFlags.Ephemeral });
    const me = g.members.me;
    const perms = ch.permissionsFor(me);
    if (!perms?.has(PermissionFlagsBits.Connect) || !perms?.has(PermissionFlagsBits.Speak)) return interaction.reply({ content: `📻 I can't join ${ch}: I need **Connect** and **Speak** there.`, flags: MessageFlags.Ephemeral });
    const s = now.get(g.id);
    if (s && s.channelId !== ch.id && humans(g.channels.cache.get(s.channelId)) > 0 && !staff) {
      return interaction.reply({ content: `📻 The radio is already playing in <#${s.channelId}>. Join it there, or ask staff to move it.`, flags: MessageFlags.Ephemeral });
    }
    const station = interaction.options.getString('station') ?? 'cozy';
    await interaction.deferReply();
    try {
      await play(ch, station, interaction.user.id);
    } catch (e) {
      console.warn('[radio] join:', e.message); stop(g.id);
      return interaction.editReply('📻 I couldn\'t connect to the voice channel. Try again in a moment.');
    }
    const st = STATIONS[station];
    return interaction.editReply({ content: `📻 **${st.emoji} ${st.name}** is playing in ${ch}\n-# ${st.about} · it loops until /radio stop, and I leave by myself when everyone's gone`, allowedMentions: { parse: [] } });
  },

  setup(client) {
    // leave when only bots are left in the radio's channel (after a short grace)
    client.on(Events.VoiceStateUpdate, (before, after) => {
      const gid = (before.guild ?? after.guild).id; const s = now.get(gid);
      if (!s) return;
      if (after.id === client.user.id && !after.channelId) { now.delete(gid); return; } // kicked or moved out
      if (after.id === client.user.id && after.channelId) s.channelId = after.channelId; // moved by staff
      setTimeout(() => {
        const c = now.get(gid); if (!c) return;
        if (humans(client.guilds.cache.get(gid)?.channels.cache.get(c.channelId)) === 0) stop(gid);
      }, 30_000);
    });
  },
  STATIONS,
  _now: now,
};
