const { Events, AttachmentBuilder, EmbedBuilder } = require('discord.js');
const Welcome = require('../database/Welcome');
const { formatWelcomeText } = require('../utils/welcomeText');
const { createWelcomeCard } = require('../utils/canvasWelcome');

module.exports = {
  name: Events.GuildMemberAdd,
  async execute(member) {
    if (member.user?.bot) return;

    const cfg = await Welcome.findOne({ guildId: member.guild.id });
    if (!cfg) return;

    if (cfg.autoRoleId) {
      await member.roles.add(cfg.autoRoleId).catch((err) => {
        console.error('[welcome:autoRole]', err);
      });
    }

    const channel = await member.guild.channels.fetch(cfg.channelId).catch(() => null);
    if (!channel || !channel.isTextBased()) return;

    const text = formatWelcomeText(cfg.message, member);

    if (cfg.useCard !== false) {
      try {
        const buffer = await createWelcomeCard(member, text);
        const file = new AttachmentBuilder(buffer, { name: 'welcome.png' });
        await channel.send({ content: `<@${member.id}>`, files: [file] });
        return;
      } catch (err) {
        console.error('[welcome:canvas]', err);
      }
    }

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('👋 Hoş Geldin!')
      .setDescription(text)
      .setThumbnail(member.user.displayAvatarURL({ size: 256 }))
      .setFooter({ text: `Üye #${member.guild.memberCount}` })
      .setTimestamp();

    await channel.send({ content: `<@${member.id}>`, embeds: [embed] }).catch((err) => {
      console.error('[welcome:send]', err);
    });
  },
};