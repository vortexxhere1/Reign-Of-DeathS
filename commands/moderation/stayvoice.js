const { SlashCommandBuilder, ChannelType } = require('discord.js');
const StayVoice = require('../../database/StayVoice');
const voice = require('../../utils/voiceManager');
const { P, reply } = require('../../utils/ui');
const cmd = (n, d) => new SlashCommandBuilder().setName(n).setDescription(d).setDefaultMemberPermissions(P.ManageChannels);

module.exports = {
  commands: [
    {
      data: cmd('7-24', 'Botu 7/24 ses kanalında tutar')
        .addChannelOption((o) => o.setName('ses_kanali').setDescription('Ses kanalı').addChannelTypes(ChannelType.GuildVoice).setRequired(true)),
      async execute(i) {
        const channel = i.options.getChannel('ses_kanali');
        if (!channel.joinable) return reply(i, 'Bu kanala bağlanamıyorum.');
        await StayVoice.updateOne({ guildId: i.guildId }, { channelId: channel.id }, { upsert: true });
        voice.connect(channel);
        await reply(i, `✅ ${channel} kanalında 7/24 kalacağım.`);
      },
    },
    {
      data: cmd('ses-ayril', '7/24 ses modunu kapatır'),
      async execute(i) {
        await StayVoice.deleteOne({ guildId: i.guildId });
        voice.leave(i.guildId);
        await reply(i, '👋 Ses kanalından ayrıldım.');
      },
    },
  ],
};
