const { SlashCommandBuilder, ChannelType } = require('discord.js');
const Guild = require('../../database/Guild');
const { roles } = require('../../config');
const { P, embed, reply, send, canAct } = require('../../utils/ui');

const make = (name, desc, adding) => ({
  data: new SlashCommandBuilder().setName(name).setDescription(desc).setDefaultMemberPermissions(P.ModerateMembers)
    .addUserOption((o) => o.setName('kullanici').setDescription('Üye').setRequired(true))
    .addStringOption((o) => o.setName(adding ? 'sebep' : 'neden').setDescription('Sebep').setRequired(true).setMaxLength(500)),
  async execute(i) {
    const target = i.options.getMember('kullanici');
    const reason = i.options.getString(adding ? 'sebep' : 'neden');
    if (!target) return reply(i, 'Bu kullanıcı sunucuda değil.');
    if (!canAct(i, target)) return reply(i, 'Bu üye üzerinde işlem yapamazsın (rol sıralamasını kontrol et).');
    const has = target.roles.cache.has(roles.blacklist);
    if (!adding && !has) return reply(i, 'Bu kullanıcı zaten kara listede değil.');
    if (adding && has) return reply(i, 'Bu kullanıcı zaten kara listede.');
    await target.roles[adding ? 'add' : 'remove'](roles.blacklist, reason);
    const card = embed(adding ? 'User Blacklisted' : 'User Unblacklisted', null, adding ? 0xed4245 : 0x57f287)
      .addFields(
        { name: adding ? 'Blacklisted by' : 'Unblacklisted by', value: `${i.user}` },
        { name: 'Offender', value: `${target}` },
        { name: 'Reason', value: reason });
    const cfg = await Guild.get(i.guildId);
    const sent = await send(i.guild, cfg.blacklistLog, { embeds: [card] });
    return sent ? reply(i, '✅ İşlem tamam, log kanalına gönderildi.') : i.reply({ embeds: [card] });
  },
});

module.exports = {
  commands: [
    make('blacklist', 'Üyeyi kara listeye alır', true),
    make('unblacklist', 'Üyeyi kara listeden çıkarır', false),
    {
      data: new SlashCommandBuilder().setName('blacklistsetup').setDescription('Blacklist log kanalını ayarlar')
        .setDefaultMemberPermissions(P.Administrator)
        .addChannelOption((o) => o.setName('kanal').setDescription('Log kanalı').addChannelTypes(ChannelType.GuildText).setRequired(true)),
      async execute(i) {
        const ch = i.options.getChannel('kanal');
        await Guild.updateOne({ guildId: i.guildId }, { blacklistLog: ch.id }, { upsert: true });
        await reply(i, `✅ Blacklist logları ${ch} kanalına gidecek.`);
      },
    },
  ],
};
