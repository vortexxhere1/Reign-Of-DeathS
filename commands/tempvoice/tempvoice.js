const { SlashCommandBuilder, StringSelectMenuBuilder, UserSelectMenuBuilder } = require('discord.js');
const TempChannel = require('../../database/TempChannel');
const { tempVoice: cfg } = require('../../config');
const tv = require('../../utils/tempVoice');
const { P, EPH, embed, reply, row, modal, send } = require('../../utils/ui');

const RENAME_COOLDOWN = 5 * 60_000; // Discord: kanal adı 10 dakikada 2 kez değişebilir

module.exports = {
  data: new SlashCommandBuilder().setName('tempvoice-kur').setDescription('Özel oda kontrol panelini gönderir')
    .setDefaultMemberPermissions(P.Administrator),
  async execute(i) {
    const msg = await send(i.guild, cfg.panel, {
      embeds: [embed('🔊 Özel Oda Paneli', `<#${cfg.trigger}> kanalına gir, odan otomatik açılsın. Odandayken aşağıdaki butonlarla yönet.\n\n**Oda Adı / Limit / Bitrate:** ayarlar\n**Kilitle / Gizle:** erişim\n**Devret / Sahiplen / At / Sil:** yönetim`)],
      components: tv.buttons(),
    });
    await reply(i, msg ? '✅ Panel gönderildi.' : 'Panel kanalına mesaj gönderemedim.');
  },
  components: {
    async tv(i, [action]) {
      const channel = i.member.voice.channel;
      const record = channel && await TempChannel.findOne({ channelId: channel.id });
      if (!record) return reply(i, 'Önce kendi özel odanda olmalısın.');
      if (action === 'claim') {
        if (channel.members.has(record.ownerId)) return reply(i, 'Oda sahibi hâlâ odada.');
        await i.deferReply({ flags: EPH });
        await tv.setOwner(channel, record, i.user.id);
        return reply(i, '👑 Oda artık senin.');
      }
      if (record.ownerId !== i.user.id) return reply(i, 'Bu işlemi sadece oda sahibi yapabilir.');

      if (action === 'name') {
        if (record.renamedAt && Date.now() - record.renamedAt < RENAME_COOLDOWN) return reply(i, 'İsim değişikliği için 5 dakika beklemelisin.');
        return i.showModal(modal('tv:setname', 'Oda Adı', [['v', 'Yeni ad', { max: 90 }]]));
      }
      if (action === 'limit') return i.showModal(modal('tv:setlimit', 'Kişi Limiti', [['v', '0-99 (0 = sınırsız)', { max: 2 }]]));
      if (action === 'bitrate') {
        const menu = new StringSelectMenuBuilder().setCustomId('tv:setbitrate').setPlaceholder('Ses kalitesi')
          .addOptions([32, 64, 96].map((k) => ({ label: `${k} kbps`, value: String(k * 1000) })));
        return reply(i, { components: [row(menu)] });
      }
      if (action === 'transfer' || action === 'kick') {
        const menu = new UserSelectMenuBuilder().setCustomId(`tv:do${action}`).setPlaceholder('Üye seç');
        return reply(i, { components: [row(menu)] });
      }

      await i.deferReply({ flags: EPH });
      let done = '✅ Güncellendi.';
      if (action === 'delete') {
        await record.deleteOne();
        await reply(i, 'Oda siliniyor.');
        return channel.delete();
      }
      if (action === 'lock') {
        record.locked = !record.locked;
        await channel.permissionOverwrites.edit(i.guildId, { Connect: record.locked ? false : null });
      } else if (action === 'hide') {
        record.hidden = !record.hidden;
        await channel.permissionOverwrites.edit(i.guildId, { ViewChannel: record.hidden ? false : null });
      } else if (action === 'setname') {
        if (record.renamedAt && Date.now() - record.renamedAt < RENAME_COOLDOWN) return reply(i, '5 dakika beklemelisin.');
        await channel.setName(i.fields.getTextInputValue('v'));
        record.renamedAt = new Date();
      } else if (action === 'setlimit') {
        const n = Number(i.fields.getTextInputValue('v'));
        if (!Number.isInteger(n) || n < 0 || n > 99) return reply(i, '0-99 arası bir sayı gir.');
        await channel.setUserLimit(n);
        record.userLimit = n;
      } else if (action === 'setbitrate') {
        await channel.setBitrate(Number(i.values[0]));
      } else {
        const target = await i.guild.members.fetch(i.values[0]).catch(() => null);
        if (!target || target.user.bot || target.id === i.user.id) return reply(i, 'Geçersiz üye.');
        if (action === 'dotransfer') {
          if (!channel.members.has(target.id)) return reply(i, 'Üye odada olmalı.');
          await tv.setOwner(channel, record, target.id);
          return reply(i, `👑 Sahiplik ${target} üyesine devredildi.`);
        }
        if (target.permissions.has(P.ManageChannels)) return reply(i, 'Yetkilileri atamazsın.');
        await channel.permissionOverwrites.edit(target.id, { Connect: false });
        if (target.voice.channelId === channel.id) await target.voice.disconnect();
        done = `⛔ ${target} odadan yasaklandı.`;
      }
      await record.save();
      await tv.refresh(channel, record);
      await reply(i, done);
    },
  },
};
