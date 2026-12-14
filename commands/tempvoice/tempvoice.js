const {
  SlashCommandBuilder,
  ChannelType,
  StringSelectMenuBuilder,
  UserSelectMenuBuilder,
  PermissionFlagsBits,
} = require('discord.js');
const TempChannel = require('../../database/TempChannel');
const TempVoiceConfig = require('../../database/TempVoiceConfig');
const tv = require('../../utils/tempVoice');
const { P, EPH, embed, reply, row, modal, send } = require('../../utils/ui');

const RENAME_COOLDOWN = 5 * 60_000;

const setupCommand = {
  data: new SlashCommandBuilder()
    .setName('tempvoiceayarla')
    .setDescription('Özel oda kategori, tetikleyici ses kanalı ve bilgilendirme kanalını ayarlar')
    .setDefaultMemberPermissions(P.Administrator)
    .addChannelOption((opt) =>
      opt
        .setName('kategori')
        .setDescription('Yeni özel odaların açılacağı kategori')
        .addChannelTypes(ChannelType.GuildCategory)
        .setRequired(true)
    )
    .addChannelOption((opt) =>
      opt
        .setName('ses-kanali')
        .setDescription('Girildiğinde yeni oda açılacak ses kanalı')
        .addChannelTypes(ChannelType.GuildVoice)
        .setRequired(true)
    )
    .addChannelOption((opt) =>
      opt
        .setName('bilgilendirme-kanali')
        .setDescription('Kontrol panelinin gönderileceği bilgilendirme kanalı')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(true)
    ),

  async execute(i) {
    const category = i.options.getChannel('kategori', true);
    const triggerChannel = i.options.getChannel('ses-kanali', true);
    const infoChannel = i.options.getChannel('bilgilendirme-kanali', true);

    await TempVoiceConfig.findOneAndUpdate(
      { guildId: i.guildId },
      {
        guildId: i.guildId,
        categoryId: category.id,
        triggerChannelId: triggerChannel.id,
        panelChannelId: infoChannel.id,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    return reply(
      i,
      {
        embeds: [
          embed(
            '✅ TempVoice Ayarları Kaydedildi',
            `**Kategori:** ${category}\n**Tetikleyici Ses Kanalı:** ${triggerChannel}\n**Bilgilendirme Kanalı:** ${infoChannel}\n\nŞimdi **\`/tempvoice-kur\`** komutu ile paneli gönderebilirsin.`
          ),
        ],
      }
    );
  },
};

const panelCommand = {
  data: new SlashCommandBuilder()
    .setName('tempvoice-kur')
    .setDescription('Özel oda kontrol panelini gönderir')
    .setDefaultMemberPermissions(P.Administrator),

  async execute(i) {
    const cfg = await tv.getSettings(i.guildId);

    if (!cfg.trigger || !cfg.panel) {
      return reply(
        i,
        'Önce **`/tempvoiceayarla`** komutu ile kategori, tetikleyici ses kanalı ve bilgilendirme kanalını ayarla.'
      );
    }

    const msg = await send(i.guild, cfg.panel, {
      embeds: [
        embed(
          '🔊 Özel Oda Paneli',
          `<#${cfg.trigger}> kanalına gir, odan otomatik açılsın${cfg.category ? ` (<#${cfg.category}> kategorisinde)` : ''}. Odandayken aşağıdaki butonlarla yönet.\n\n**Oda Adı / Limit / Bitrate:** ayarlar\n**Kilitle / Gizle:** erişim\n**Devret / Sahiplen / At / Sil:** yönetim`
        ),
      ],
      components: tv.buttons(),
    });

    await reply(
      i,
      msg
        ? `✅ Panel <#${cfg.panel}> kanalına gönderildi.`
        : `Panel kanalına mesaj gönderemedim (\`<#${cfg.panel}>\`). Kanal ID'sini ve botun kanal yetkilerini kontrol et.`
    );
  },

  components: {
    async tv(i, [action]) {
      const channel = i.member?.voice?.channel;
      const record = channel ? await TempChannel.findOne({ channelId: channel.id }) : null;
      if (!channel || !record) {
        return reply(i, 'Önce kendi özel odanda olmalısın.');
      }

      if (action === 'claim') {
        if (channel.members.has(record.ownerId)) {
          return reply(i, 'Oda sahibi hâlâ odada.');
        }
        await i.deferReply({ flags: EPH });
        await tv.setOwner(channel, record, i.user.id);
        return reply(i, '👑 Oda artık senin.');
      }

      if (record.ownerId !== i.user.id) {
        return reply(i, 'Bu işlemi sadece oda sahibi yapabilir.');
      }

      if (action === 'name') {
        if (record.renamedAt && Date.now() - new Date(record.renamedAt).getTime() < RENAME_COOLDOWN) {
          return reply(i, 'İsim değişikliği için 5 dakika beklemelisin.');
        }
        return i.showModal(modal('tv:setname', 'Oda Adı', [['v', 'Yeni ad', { max: 90 }]]));
      }

      if (action === 'limit') {
        return i.showModal(modal('tv:setlimit', 'Kişi Limiti', [['v', '0-99 (0 = sınırsız)', { max: 2 }]]));
      }

      if (action === 'bitrate') {
        const menu = new StringSelectMenuBuilder()
          .setCustomId('tv:setbitrate')
          .setPlaceholder('Ses kalitesi')
          .addOptions([32, 64, 96].map((k) => ({ label: `${k} kbps`, value: String(k * 1000) })));
        return reply(i, { components: [row(menu)] });
      }

      if (action === 'transfer' || action === 'kick') {
        const menu = new UserSelectMenuBuilder()
          .setCustomId(`tv:do${action}`)
          .setPlaceholder('Üye seç');
        return reply(i, { components: [row(menu)] });
      }

      await i.deferReply({ flags: EPH });
      let done = '✅ Güncellendi.';

      if (action === 'delete') {
        await record.deleteOne();
        await reply(i, 'Oda siliniyor.');
        return channel.delete().catch(() => {});
      }

      if (action === 'lock') {
        record.locked = !record.locked;
        await channel.permissionOverwrites.edit(i.guildId, {
          Connect: record.locked ? false : null,
        });
      } else if (action === 'hide') {
        record.hidden = !record.hidden;
        await channel.permissionOverwrites.edit(i.guildId, {
          ViewChannel: record.hidden ? false : null,
        });
      } else if (action === 'setname') {
        if (record.renamedAt && Date.now() - new Date(record.renamedAt).getTime() < RENAME_COOLDOWN) {
          return reply(i, '5 dakika beklemelisin.');
        }
        const newName = i.fields.getTextInputValue('v').trim().slice(0, 100);
        if (!newName) return reply(i, 'Geçerli bir oda adı gir.');
        await channel.setName(newName);
        record.renamedAt = new Date();
      } else if (action === 'setlimit') {
        const n = Number(i.fields.getTextInputValue('v'));
        if (!Number.isInteger(n) || n < 0 || n > 99) {
          return reply(i, '0-99 arası bir sayı gir.');
        }
        await channel.setUserLimit(n);
        record.userLimit = n;
      } else if (action === 'setbitrate') {
        const maxBitrate = i.guild.maximumBitrate ?? 96000;
        const rate = Math.min(Number(i.values[0]), maxBitrate);
        await channel.setBitrate(rate);
      } else if (action === 'dotransfer' || action === 'dokick') {
        const targetId = i.values?.[0];
        const target = targetId ? await i.guild.members.fetch(targetId).catch(() => null) : null;
        if (!target || target.user?.bot || target.id === i.user.id) {
          return reply(i, 'Geçersiz üye.');
        }

        if (action === 'dotransfer') {
          if (!channel.members.has(target.id)) {
            return reply(i, 'Üye odada olmalı.');
          }
          await tv.setOwner(channel, record, target.id);
          return reply(i, `👑 Sahiplik ${target} üyesine devredildi.`);
        }

        if (target.permissions.has(PermissionFlagsBits.ManageChannels)) {
          return reply(i, 'Yetkilileri atamazsın.');
        }
        await channel.permissionOverwrites.edit(target.id, { Connect: false });
        if (target.voice.channelId === channel.id) {
          await target.voice.disconnect().catch(() => {});
        }
        done = `⛔ ${target} odadan yasaklandı.`;
      } else {
        return reply(i, 'Bilinmeyen işlem.');
      }

      await record.save();
      await tv.refresh(channel, record);
      await reply(i, done);
    },
  },
};

module.exports = {
  commands: [setupCommand, panelCommand],
  components: panelCommand.components,
};