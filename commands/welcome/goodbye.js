const { SlashCommandBuilder, ChannelType, AttachmentBuilder } = require('discord.js');
const Goodbye = require('../../database/Goodbye');
const { formatGoodbyeText } = require('../../utils/goodbyeText');
const { createGoodbyeCard } = require('../../utils/canvasGoodbye');
const { P, EPH, reply } = require('../../utils/ui');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('goodbye')
    .setDescription('Görüşürüz / ayrılış sistemini yönetir')
    .setDefaultMemberPermissions(P.Administrator)
    .addSubcommand((sub) =>
      sub
        .setName('ayarla')
        .setDescription('Ayrılış kanalını, mesajını ve kart ayarını yapılandırır')
        .addChannelOption((opt) =>
          opt
            .setName('kanal')
            .setDescription('Ayrılış mesajının gönderileceği metin kanalı')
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
        .addBooleanOption((opt) =>
          opt
            .setName('kart')
            .setDescription('Canvas ayrılış kartı kullanılsın mı? (Varsayılan: Evet)')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('test')
        .setDescription('Ayarlanan ayrılış kartını ve mesajını test eder')
    )
    .addSubcommand((sub) =>
      sub
        .setName('kapat')
        .setDescription('Goodbye sistemini devre dışı bırakır')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'ayarla') {
      const channel = interaction.options.getChannel('kanal');
      const message = interaction.options.getString('mesaj');
      const useCard = interaction.options.getBoolean('kart');

      const update = {
        channelId: channel.id,
        ...(message !== null && { message }),
        ...(useCard !== null && { useCard }),
      };

      await Goodbye.findOneAndUpdate(
        { guildId: interaction.guildId },
        { $set: update },
        { upsert: true, new: true }
      );

      return reply(interaction, `✅ Goodbye sistemi <#${channel.id}> kanalı için güncellendi.`, { flags: EPH });
    }

    if (sub === 'test') {
      const cfg = await Goodbye.findOne({ guildId: interaction.guildId });
      if (!cfg) {
        return reply(interaction, 'Önce `/goodbye ayarla` ile sistemi kurmalısın.', { flags: EPH });
      }

      const ch = await interaction.guild.channels.fetch(cfg.channelId).catch(() => null);
      if (!ch || !ch.isTextBased()) {
        return reply(interaction, 'Ayarlanan kanal bulunamadı.', { flags: EPH });
      }

      await interaction.deferReply({ flags: EPH });
      const formatted = formatGoodbyeText(cfg.message, interaction.member);

      if (cfg.useCard !== false) {
        const buffer = await createGoodbyeCard(interaction.member, formatted);
        const file = new AttachmentBuilder(buffer, { name: 'goodbye-test.png' });
        await ch.send({ content: `${interaction.member.user.username} ayrıldı.`, files: [file] });
      } else {
        await ch.send({ content: formatted });
      }

      return interaction.editReply(`🧪 Test mesajı <#${ch.id}> kanalına gönderildi.`);
    }

    if (sub === 'kapat') {
      await Goodbye.deleteOne({ guildId: interaction.guildId });
      return reply(interaction, '🛑 Goodbye sistemi kapatıldı.', { flags: EPH });
    }
  },
};