const { SlashCommandBuilder, ChannelType } = require('discord.js');
const Guild = require('../../database/Guild');
const { P, reply, EPH } = require('../../utils/ui');
const TYPES = ['mesaj', 'ses', 'uye', 'sunucu', 'ceza'];

module.exports = {
  data: new SlashCommandBuilder().setName('log-ayarla').setDescription('Log kanallarını ayarlar')
    .setDefaultMemberPermissions(P.Administrator)
    .addChannelOption((o) => o.setName('kanal').setDescription('Tek kanal (boşsa LOGLAR kategorisi oluşturulur)').addChannelTypes(ChannelType.GuildText)),
  async execute(i) {
    await i.deferReply({ flags: EPH });
    const single = i.options.getChannel('kanal');
    const logs = {};
    if (single) TYPES.forEach((t) => { logs[t] = single.id; });
    else {
      const overwrites = [
        { id: i.guildId, deny: [P.ViewChannel] },
        { id: i.client.user.id, allow: [P.ViewChannel, P.SendMessages, P.EmbedLinks] },
      ];
      const parent = await i.guild.channels.create({ name: 'LOGLAR', type: ChannelType.GuildCategory, permissionOverwrites: overwrites });
      for (const t of TYPES) logs[t] = (await i.guild.channels.create({ name: `${t}-log`, parent: parent.id, permissionOverwrites: overwrites })).id;
    }
    await Guild.updateOne({ guildId: i.guildId }, { logs }, { upsert: true });
    await reply(i, '✅ Log sistemi ayarlandı.');
  },
};
