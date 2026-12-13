const { Events, AttachmentBuilder, EmbedBuilder } = require('discord.js');
const Goodbye = require('../database/Goodbye');
const { formatGoodbyeText } = require('../utils/goodbyeText');
const { createGoodbyeCard } = require('../utils/canvasGoodbye');

module.exports = {
  name: Events.GuildMemberRemove,
  async execute(member) {
    if (member.user?.bot) return;

    const cfg = await Goodbye.findOne({ guildId: member.guild.id });
    if (!cfg) return;

    const channel = await member.guild.channels.fetch(cfg.channelId).catch(() => null);
    if (!channel || !channel.isTextBased()) return;

    const text = formatGoodbyeText(cfg.message, member);

    if (cfg.useCard !== false) {
      try {
        const buffer = await createGoodbyeCard(member, text);
        const file = new AttachmentBuilder(buffer, { name: 'goodbye.png' });
        await channel.send({ content: `**${member.user.username}** sunucudan ayrıldı.`, files: [file] });
        return;
      } catch (err) {
        console.error('[goodbye:canvas]', err);
      }
    }

    const embed = new EmbedBuilder()
      .setColor(0xed4245)
      .setTitle('👋 Görüşürüz!')
      .setDescription(text)
      .setThumbnail(member.user.displayAvatarURL({ size: 256 }))
      .setFooter({ text: `Kalan Üye: ${member.guild.memberCount}` })
      .setTimestamp();

    await channel.send({ embeds: [embed] }).catch((err) => {
      console.error('[goodbye:send]', err);
    });
  },
};