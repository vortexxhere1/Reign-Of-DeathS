const { Events } = require('discord.js');
const tv = require('../utils/tempVoice');
const voice = require('../utils/voiceManager');
const StayVoice = require('../database/StayVoice');

module.exports = [
  { name: Events.VoiceStateUpdate, execute: (o, n) => tv.onVoice(o, n) },
  {
    // Bot atılır ya da taşınırsa kayıtlı kanala geri döner
    name: Events.VoiceStateUpdate,
    async execute(o, n) {
      if (n.id !== n.client.user.id || o.channelId === n.channelId) return;
      const data = await StayVoice.findOne({ guildId: n.guild.id });
      if (data && n.channelId !== data.channelId) setTimeout(() => voice.restore(n.guild).catch(console.error), 4000);
    },
  },
];
