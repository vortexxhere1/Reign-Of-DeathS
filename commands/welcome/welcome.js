const { SlashCommandBuilder, ChannelType, AttachmentBuilder } = require('discord.js');
const Welcome = require('../../database/Welcome');
const { formatWelcomeText } = require('../../utils/welcomeText');
const { createWelcomeCard } = require('../../utils/canvasWelcome');
const { P, EPH, reply } = require('../../utils/ui');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('welcome')
    .setDescription('Hoş geldin sistemini yönetir')
    .setDefaultMemberPermissions(P.Administrator)
    .addSubcommand((sub) =>
      sub
        .setName('ayarla')
        .setDescription('Hoş geldin kanalını, mesajını ve otomatik rolü ayarlar')
        .addChannelOption((opt) =>
          opt
            .setName('kanal')
            .setDescription('Hoş geldin mesajının gönderileceği metin kanalı')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName('mesaj')
            .setDescription('Değişkenler: {user}, {username}, {server}, {memberCount}')
            .setMaxLength(1500)
            .setRequired(false)
        )
        .addRoleOption((opt) =>
          opt
            .setName('otorol')
            .setDescription('Yeni gelene otomatik verilecek rol')
            .setRequired(false)
        )
        .addBooleanOption((opt) =>
          opt
            .setName('kart')
            .setDescription('Canvas hoş geldin kartı kullanılsın mı? (Varsayılan: Evet)')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('test')
        .setDescription('Ayarlanan hoş geldin kartını ve mesajını test eder')
    )
    .addSubcommand((sub) =>
      sub
        .setName('kapat')
        .setDescription('Hoş geldin sistemini devre dışı bırakır')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'ayarla') {
      const channel = interaction.options.getChannel('kanal');
      const message = interaction.options.getString('mesaj');
      const autoRole = interaction.options.getRole('otorol');
      const useCard = interaction.options.getBoolean('kart');

      const update = {
        channelId: channel.id,
        ...(message !== null && { message }),
        ...(autoRole !== null && { autoRoleId: autoRole.id }),
        ...(useCard !== null && { useCard }),
      };

      await Welcome.findOneAndUpdate(
        { guildId: interaction.guildId },
        { $set: update },
        { upsert: true, new: true }
      );

      return reply(interaction, `✅ Welcome sistemi <#${channel.id}> kanalı için güncellendi.`, { flags: EPH });
    }

    if (sub === 'test') {
      const cfg = await Welcome.findOne({ guildId: interaction.guildId });
      if (!cfg) {
        return reply(interaction, 'Önce `/welcome ayarla` ile sistemi kurmalısın.', { flags: EPH });
      }

      const ch = await interaction.guild.channels.fetch(cfg.channelId).catch(() => null);
      if (!ch || !ch.isTextBased()) {
        return reply(interaction, 'Ayarlanan kanal bulunamadı.', { flags: EPH });
      }

      await interaction.deferReply({ flags: EPH });
      const formatted = formatWelcomeText(cfg.message, interaction.member);

      if (cfg.useCard !== false) {
        const buffer = await createWelcomeCard(interaction.member, formatted);
        const file = new AttachmentBuilder(buffer, { name: 'welcome-test.png' });
        await ch.send({ content: `${interaction.member}`, files: [file] });
      } else {
        await ch.send({ content: formatted });
      }

      return interaction.editReply(`🧪 Test mesajı <#${ch.id}> kanalına gönderildi.`);
    }

    if (sub === 'kapat') {
      await Welcome.deleteOne({ guildId: interaction.guildId });
      return reply(interaction, '🛑 Welcome sistemi kapatıldı.', { flags: EPH });
    }
  },
};