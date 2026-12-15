const { SlashCommandBuilder, ChannelType } = require('discord.js');
const Ally = require('../../database/Ally');
const { P, embed, reply, EPH } = require('../../utils/ui');

const listEmbed = (guild, allies) => embed('🤝 Canlı Ally Listesi',
  allies.map((a, n) => `**${n + 1}.** [${a.name}](${a.link}) — <@${a.ownerId}>`).join('\n') || 'No allies added yet.')
  .setThumbnail(guild.iconURL());

async function refresh(guild, data) {
  if (!data.channelId || !data.messageId) return false; // panel henüz kurulmamış
  const ch = await guild.channels.fetch(data.channelId).catch(() => null);
  const msg = await ch?.messages?.fetch(data.messageId).catch(() => null);
  await msg?.edit({ embeds: [listEmbed(guild, data.allies)] });
  return !!msg;
}

module.exports = {
  commands: [
    {
      data: new SlashCommandBuilder().setName('allysetup').setDescription('Canlı ally panelini kurar')
        .setDefaultMemberPermissions(P.Administrator)
        .addChannelOption((o) => o.setName('kanal').setDescription('Ally kanalı').addChannelTypes(ChannelType.GuildText).setRequired(true)),
      async execute(i) {
        const data = await Ally.findOneAndUpdate({ guildId: i.guildId }, {}, { upsert: true, new: true });
        const msg = await i.options.getChannel('kanal').send({ embeds: [listEmbed(i.guild, data.allies)] });
        data.channelId = msg.channelId; data.messageId = msg.id;
        await data.save();
        await reply(i, '✅ Ally paneli kuruldu.');
      },
    },
    {
      data: new SlashCommandBuilder().setName('ally').setDescription('Müttefik yönetimi')
        .addSubcommand((s) => s.setName('ekle').setDescription('Müttefik ekle')
          .addUserOption((o) => o.setName('owner').setDescription('Klan sahibi').setRequired(true))
          .addStringOption((o) => o.setName('isim').setDescription('Klan adı').setRequired(true).setMaxLength(60))
          .addStringOption((o) => o.setName('link').setDescription('Davet linki').setRequired(true).setMaxLength(100)))
        .addSubcommand((s) => s.setName('sil').setDescription('Müttefik sil')
          .addStringOption((o) => o.setName('isim').setDescription('Klan adı').setRequired(true)))
        .addSubcommand((s) => s.setName('liste').setDescription('Listeyi göster')),
      async execute(i) {
        const sub = i.options.getSubcommand();
        const data = await Ally.findOneAndUpdate({ guildId: i.guildId }, {}, { upsert: true, new: true });
        if (sub === 'liste') return i.reply({ embeds: [listEmbed(i.guild, data.allies)] });
        if (!i.memberPermissions.has(P.ManageGuild)) return reply(i, 'Bunun için Sunucuyu Yönet yetkisi gerekli.');
        await i.deferReply({ flags: EPH });
        const name = i.options.getString('isim').replace(/[[\]()]/g, '').trim();
        const idx = data.allies.findIndex((a) => a.name.toLocaleLowerCase('tr') === name.toLocaleLowerCase('tr'));
        if (sub === 'ekle') {
          const link = i.options.getString('link').trim();
          if (!/^https:\/\/(discord\.gg|discord\.com\/invite)\/[\w-]+$/.test(link)) return reply(i, 'Geçerli bir Discord davet linki gir.');
          if (idx >= 0) return reply(i, 'Bu isim zaten listede.');
          const owner = i.options.getMember('owner');
          data.allies.push({ name, link, ownerId: i.options.getUser('owner').id });
          const role = i.guild.roles.cache.find((r) => r.name === 'Ally')
            ?? await i.guild.roles.create({ name: 'Ally' }).catch(() => null);
          if (owner && role) await owner.roles.add(role).catch(() => {});
        } else {
          if (idx < 0) return reply(i, 'Bu isimde bir müttefik yok.');
          data.allies.splice(idx, 1);
        }
        await data.save();
        const ok = await refresh(i.guild, data);
        return reply(i, ok ? '✅ Liste güncellendi.' : '✅ Kaydedildi. Canlı panel için önce /allysetup kullan.');
      },
    },
  ],
};