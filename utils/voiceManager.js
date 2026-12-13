const { joinVoiceChannel, getVoiceConnection, entersState, VoiceConnectionStatus: V } = require('@discordjs/voice');
const StayVoice = require('../database/StayVoice');

function connect(channel) {
  const connection = joinVoiceChannel({
    channelId: channel.id, guildId: channel.guild.id, adapterCreator: channel.guild.voiceAdapterCreator,
    selfDeaf: true, selfMute: true,
  });
  if (!connection.listenerCount(V.Disconnected)) {
    connection.on('error', (e) => console.error('[ses]', e.message));
    connection.on(V.Disconnected, async () => {
      try {
        await Promise.race([entersState(connection, V.Signalling, 5000), entersState(connection, V.Connecting, 5000)]);
      } catch {
        if (connection.state.status !== V.Destroyed) connection.destroy();
        setTimeout(() => restore(channel.guild).catch((e) => console.error('[ses]', e.message)), 4000);
      }
    });
  }
  return connection;
}
async function restore(guild) {
  const data = await StayVoice.findOne({ guildId: guild.id });
  if (!data) return;
  const channel = await guild.channels.fetch(data.channelId).catch(() => null);
  if (channel) connect(channel);
}
const leave = (guildId) => getVoiceConnection(guildId)?.destroy();
module.exports = { connect, restore, leave };
