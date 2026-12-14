const {
  SlashCommandBuilder,
  ChannelType,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  UserSelectMenuBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  PermissionFlagsBits,
} = require('discord.js');
const TempChannel = require('../../database/TempChannel');
const TempVoiceConfig = require('../../database/TempVoiceConfig');
const tv = require('../../utils/tempVoice');
const { P, EPH, embed, reply, send } = require('../../utils/ui');

const RENAME_COOLDOWN = 5 * 60_000;

function makeTextModal(customId, title, label, placeholder, maxLength) {
  const input = new TextInputBuilder()
    .setCustomId('v')
    .setLabel(label)
    .setStyle(TextInputStyle.Short)
    .setPlaceholder(placeholder)
    .setMaxLength(maxLength)
    .setRequired(true);

  return new ModalBuilder()
    .setCustomId(customId)
    .setTitle(title)
    .addComponents(new ActionRowBuilder().addComponents(input));
}

async function handleTvInteraction(i, subArgs = []) {
  // Hem router'dan gelen subArgs'i hem dogrudan customId'yi ("tv:name", "tv:setname" vb.) yakalar
  const rawAction =
    (Array.isArray(subArgs) && subArgs.length ? subArgs.join(':') : null) ||
    (typeof i.customId === 'string' && i.customId.startsWith('tv:')
      ? i.customId.slice(3)
      : i.customId);

  const action = String(rawAction || '').trim().toLowerCase();

  if (!action) {
    return reply(i, 'Bilinmeyen işlem.');
  }

  const channel = i.member?.voice?.channel;
  const record = channel ? await TempChannel.findOne({ channelId: channel.id }) : null;
  if (!channel || !record) {
    return reply(i, 'Önce kendi özel ses odanda olmalısın.');
  }

  // 1) SAHİPLEN
  if (action === 'claim') {
    if (channel.members.has(record.ownerId)) {
      return reply(i, 'Oda sahibi hâlâ odada.');
    }
    await i.deferReply({ flags: EPH });
    await tv.setOwner(channel, record, i.user.id);
    return reply(i, '👑 Oda artık senin.');
  }

  // 2) SOHBET / ODA BİLGİSİ
  if (action === 'chat') {
    await i.deferReply({ flags: EPH });
    const lockState = record.locked ? 'Kilitli' : 'Açık';
    const hideState = record.hidden ? 'Gizli' : 'Görünür';
    const limitState = record.userLimit
      ? `${channel.members.size}/${record.userLimit}`
      : `${channel.members.size}/∞`;
    return reply(i, {
      embeds: [
        embed(
          `💬 ${channel.name} — Oda Bilgisi`,
          `**Oda Kanalı:** ${channel}\n**Sahip:** <@${record.ownerId}>\n**Üye:** ${limitState}\n**Durum:** ${lockState} / ${hideState}\n**Bitrate:** ${Math.round(channel.bitrate / 1000)} kbps`
        ),
      ],
    });
  }

  // Buradan sonrasi sadece oda sahibine ozel
  if (record.ownerId !== i.user.id) {
    return reply(i, 'Bu işlemi sadece oda sahibi yapabilir.');
  }

  // 3) İSİM MODAL AÇ
  if (action === 'name') {
    if (record.renamedAt && Date.now() - new Date(record.renamedAt).getTime() < RENAME_COOLDOWN) {
      return reply(i, 'İsim değişikliği için 5 dakika beklemelisin.');
    }
    return i.showModal(makeTextModal('tv:setname', 'Oda Adı', 'Yeni Oda Adı', 'Örn: Sohbet Odası', 90));
  }

  // 4) LİMİT MODAL AÇ
  if (action === 'limit') {
    return i.showModal(makeTextModal('tv:setlimit', 'Kişi Limiti', 'Limit (0-99)', '0 = sınırsız', 2));
  }

  // 5) BİTRATE MENÜ AÇ
  if (action === 'bitrate') {
    const menu = new StringSelectMenuBuilder()
      .setCustomId('tv:setbitrate')
      .setPlaceholder('Ses kalitesi seç')
      .addOptions([32, 64, 96].map((k) => ({ label: `${k} kbps`, value: String(k * 1000) })));
    return reply(i, { components: [new ActionRowBuilder().addComponents(menu)] });
  }

  // 6-12) KULLANICI SEÇİM MENÜLERİ AÇ
  const userSelectActions = ['trust', 'untrust', 'invite', 'kick', 'block', 'unblock', 'transfer'];
  if (userSelectActions.includes(action)) {
    const placeholders = {
      trust: 'Güven verilecek üyeyi seç',
      untrust: 'Güveni kaldırılacak üyeyi seç',
      invite: 'Davet edilecek üyeyi seç',
      kick: 'Odadan atılacak üyeyi seç',
      block: 'Engellenecek üyeyi seç',
      unblock: 'Engeli kaldırılacak üyeyi seç',
      transfer: 'Sahipliğin devredileceği üyeyi seç',
    };
    const menu = new UserSelectMenuBuilder()
      .setCustomId(`tv:do${action}`)
      .setPlaceholder(placeholders[action]);
    return reply(i, { components: [new ActionRowBuilder().addComponents(menu)] });
  }

  // Geri kalan tum islemler deferReply ile yanitlanir
  if (!i.deferred && !i.replied) {
    await i.deferReply({ flags: EPH });
  }

  let done = '✅ Güncellendi.';

  // 13) SİL
  if (action === 'delete') {
    await record.deleteOne();
    await reply(i, '🗑️ Oda siliniyor.');
    return channel.delete().catch(() => {});
  }

  // 14) KİLİTLE
  if (action === 'lock') {
    record.locked = !record.locked;
    await channel.permissionOverwrites.edit(i.guildId, {
      Connect: record.locked ? false : null,
    });
    done = record.locked ? '🔒 Oda kilitlendi.' : '🔓 Oda kilidi açıldı.';
  }

  // 15) GİZLE
  else if (action === 'hide') {
    record.hidden = !record.hidden;
    await channel.permissionOverwrites.edit(i.guildId, {
      ViewChannel: record.hidden ? false : null,
    });
    done = record.hidden ? '👁️ Oda gizlendi.' : '🌐 Oda görünür yapıldı.';
  }

  // MODAL SONUCU: İSİM
  else if (action === 'setname') {
    if (record.renamedAt && Date.now() - new Date(record.renamedAt).getTime() < RENAME_COOLDOWN) {
      return reply(i, '5 dakika beklemelisin.');
    }
    const newName = i.fields.getTextInputValue('v').trim().slice(0, 100);
    if (!newName) return reply(i, 'Geçerli bir oda adı gir.');
    await channel.setName(newName);
    record.renamedAt = new Date();
    done = `✏️ Oda adı **${newName}** olarak güncellendi.`;
  }

  // MODAL SONUCU: LİMİT
  else if (action === 'setlimit') {
    const n = Number(i.fields.getTextInputValue('v'));
    if (!Number.isInteger(n) || n < 0 || n > 99) {
      return reply(i, '0-99 arası bir sayı gir.');
    }
    await channel.setUserLimit(n);
    record.userLimit = n;
    done = n === 0 ? '👥 Kişi limiti kaldırıldı (sınırsız).' : `👥 Kişi limiti **${n}** yapıldı.`;
  }

  // MENÜ SONUCU: BİTRATE
  else if (action === 'setbitrate') {
    const maxBitrate = i.guild.maximumBitrate ?? 96000;
    const rate = Math.min(Number(i.values[0]), maxBitrate);
    await channel.setBitrate(rate);
    done = `🎙️ Ses kalitesi **${Math.round(rate / 1000)} kbps** yapıldı.`;
  }

  // MENÜ SONUÇLARI: ÜYE İŞLEMLERİ
  else if (
    [
      'dotrust',
      'dountrust',
      'doinvite',
      'dokick',
      'doblock',
      'dounblock',
      'dotransfer',
    ].includes(action)
  ) {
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

    if (action === 'dotrust') {
      await channel.permissionOverwrites.edit(target.id, {
        ViewChannel: true,
        Connect: true,
      });
      done = `✅ ${target} üyesine oda güveni verildi.`;
    } else if (action === 'dountrust') {
      await channel.permissionOverwrites.delete(target.id).catch(() => {});
      done = `➖ ${target} üyesinden oda güveni kaldırıldı.`;
    } else if (action === 'doinvite') {
      await channel.permissionOverwrites.edit(target.id, {
        ViewChannel: true,
        Connect: true,
      });
      await target
        .send({
          embeds: [
            embed(
              '📩 Özel Oda Daveti',
              `${i.user} seni **${channel.name}** (**${i.guild.name}**) özel ses odasına davet etti.`
            ),
          ],
        })
        .catch(() => {});
      done = `📩 ${target} davet edildi ve odaya erişim izni verildi.`;
    } else if (action === 'dokick') {
      if (target.permissions.has(PermissionFlagsBits.ManageChannels)) {
        return reply(i, 'Yetkilileri atamazsın.');
      }
      if (target.voice.channelId === channel.id) {
        await target.voice.disconnect().catch(() => {});
      }
      done = `👢 ${target} odadan çıkarıldı.`;
    } else if (action === 'doblock') {
      if (target.permissions.has(PermissionFlagsBits.ManageChannels)) {
        return reply(i, 'Yetkilileri engelleyemezsin.');
      }
      await channel.permissionOverwrites.edit(target.id, {
        Connect: false,
      });
      if (target.voice.channelId === channel.id) {
        await target.voice.disconnect().catch(() => {});
      }
      done = `🚫 ${target} odadan engellendi.`;
    } else if (action === 'dounblock') {
      await channel.permissionOverwrites.delete(target.id).catch(() => {});
      done = `🔓 ${target} için oda engeli kaldırıldı.`;
    }
  } else {
    console.warn('[tempvoice:unknownAction]', { customId: i.customId, subArgs, action });
    return reply(i, `Bilinmeyen işlem: \`${action}\``);
  }

  await record.save();
  await reply(i, done);
}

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
        .setDescription('TempVoice arayüzünün ve 15 butonun gönderileceği kanal')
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

    return reply(i, {
      embeds: [
        embed(
          '✅ TempVoice Ayarları Kaydedildi',
          `**Kategori:** ${category}\n**Tetikleyici Ses Kanalı:** ${triggerChannel}\n**Bilgilendirme Kanalı:** ${infoChannel}\n\nŞimdi **\`/tempvoice-kur\`** komutu ile TempVoice arayüzünü bu kanala gönderebilirsin.`
        ),
      ],
    });
  },
};

const panelCommand = {
  data: new SlashCommandBuilder()
    .setName('tempvoice-kur')
    .setDescription('TempVoice arayüzünü ve 15 butonu bilgilendirme kanalına gönderir')
    .setDefaultMemberPermissions(P.Administrator),

  async execute(i) {
    const cfg = await tv.getSettings(i.guildId);

    if (!cfg.trigger || !cfg.panel) {
      return reply(
        i,
        'Önce **`/tempvoiceayarla`** komutu ile kategori, tetikleyici ses kanalı ve bilgilendirme kanalını ayarla.'
      );
    }

    // Canvas karti + 15 buton dogrudan bilgilendirme kanalina (interface) atilir
    const payload = await tv.interfacePayload(i.guild, i.member, 'TempVoice Arayüzü');
    const msg = await send(i.guild, cfg.panel, payload);

    await reply(
      i,
      msg
        ? `✅ TempVoice arayüzü ve 15 buton <#${cfg.panel}> kanalına gönderildi.`
        : `Bilgilendirme kanalına mesaj gönderemedim (\`<#${cfg.panel}>\`). Kanal ID'sini ve botun kanal yetkilerini kontrol et.`
    );
  },

  components: {
    tv: handleTvInteraction,
  },
};

module.exports = {
  commands: [setupCommand, panelCommand],
  components: panelCommand.components,
  handleTvInteraction,
};