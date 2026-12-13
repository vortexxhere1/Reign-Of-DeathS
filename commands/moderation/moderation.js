const { SlashCommandBuilder } = require('discord.js');
const User = require('../../database/User');
const { serverLog } = require('../../utils/serverLog');
const { P, embed, reply, canAct } = require('../../utils/ui');

const base = (name, desc, perm) => new SlashCommandBuilder().setName(name).setDescription(desc).setDefaultMemberPermissions(perm);
const userOpt = (b) => b.addUserOption((o) => o.setName('kullanici').setDescription('Üye').setRequired(true));
const reasonOpt = (b, n = 'sebep') => b.addStringOption((o) => o.setName(n).setDescription('Sebep').setRequired(true).setMaxLength(300));
const why = (i, r) => `${r} | Yetkili: ${i.user.tag}`;
const UNITS = { s: 1e3, m: 6e4, h: 36e5, d: 864e5 };

// Hedef kontrolü yapıp işlemi çalıştırır
const act = (fn) => async (i) => {
  const target = i.options.getMember('kullanici');
  if (!canAct(i, target)) return reply(i, 'Üye bulunamadı ya da bu üye üzerinde işlem yapamazsın.');
  return fn(i, target);
};

const commands = [
  {
    data: reasonOpt(userOpt(base('timeout', 'Üyeyi geçici susturur', P.ModerateMembers))
      .addStringOption((o) => o.setName('sure').setDescription('Örn: 30s, 10m, 2h, 7d').setRequired(true))),
    execute: act(async (i, t) => {
      const m = /^(\d+)([smhd])$/i.exec(i.options.getString('sure').trim());
      const ms = m ? Number(m[1]) * UNITS[m[2].toLowerCase()] : 0;
      if (!ms || ms > 28 * UNITS.d) return reply(i, 'Geçersiz süre (en fazla 28d). Örn: 10m');
      await t.timeout(ms, why(i, i.options.getString('sebep')));
      return reply(i, `🔇 ${t} ${i.options.getString('sure')} susturuldu.`);
    }),
  },
  {
    data: reasonOpt(userOpt(base('untimeout', 'Susturmayı kaldırır', P.ModerateMembers)), 'neden'),
    execute: act(async (i, t) => {
      await t.timeout(null, why(i, i.options.getString('neden')));
      return reply(i, `🔊 ${t} susturması kaldırıldı.`);
    }),
  },
  {
    data: reasonOpt(userOpt(base('kick', 'Üyeyi sunucudan atar', P.KickMembers))),
    execute: act(async (i, t) => {
      await t.kick(why(i, i.options.getString('sebep')));
      return reply(i, `👢 ${t.user.tag} atıldı.`);
    }),
  },
  {
    data: reasonOpt(userOpt(base('ban', 'Üyeyi yasaklar', P.BanMembers)))
      .addIntegerOption((o) => o.setName('mesaj_sil').setDescription('Kaç günlük mesaj silinsin').setMinValue(0).setMaxValue(7)),
    execute: act(async (i, t) => {
      await t.ban({ reason: why(i, i.options.getString('sebep')), deleteMessageSeconds: (i.options.getInteger('mesaj_sil') ?? 0) * 86400 });
      return reply(i, `🔨 ${t.user.tag} yasaklandı.`);
    }),
  },
  {
    data: reasonOpt(base('unban', 'Yasağı ID ile kaldırır', P.BanMembers)
      .addStringOption((o) => o.setName('kullanici_id').setDescription('Kullanıcı ID').setRequired(true)), 'neden'),
    async execute(i) {
      const ok = await i.guild.bans.remove(i.options.getString('kullanici_id').trim(), why(i, i.options.getString('neden'))).catch(() => null);
      return reply(i, ok ? '✅ Yasak kaldırıldı.' : 'Bu ID için yasak bulunamadı.');
    },
  },
  {
    data: reasonOpt(userOpt(base('uyar', 'Üyeye uyarı verir', P.ModerateMembers))),
    execute: act(async (i, t) => {
      const reason = i.options.getString('sebep');
      const u = await User.findOneAndUpdate({ guildId: i.guildId, userId: t.id },
        { $push: { warnings: { reason, modId: i.user.id } } }, { upsert: true, new: true });
      await serverLog(i.guild, 'ceza', embed('⚠️ Uyarı', `**Üye:** ${t}\n**Yetkili:** ${i.user}\n**Sebep:** ${reason}\n**Toplam:** ${u.warnings.length}`, 0xfee75c));
      return reply(i, `⚠️ ${t} uyarıldı. Toplam uyarı: ${u.warnings.length}`);
    }),
  },
  {
    data: userOpt(base('uyarilar', 'Üyenin uyarılarını listeler', P.ModerateMembers)),
    async execute(i) {
      const user = i.options.getUser('kullanici');
      const u = await User.findOne({ guildId: i.guildId, userId: user.id });
      const list = u?.warnings.map((w, n) => `**${n + 1}.** ${w.reason} — <@${w.modId}> (<t:${Math.floor(w.date / 1000)}:d>)`).join('\n');
      return reply(i, { embeds: [embed(`${user.username} uyarıları`, list || 'Uyarı yok.')] });
    },
  },
  {
    data: userOpt(base('uyari-sil', 'Uyarı siler', P.ModerateMembers))
      .addIntegerOption((o) => o.setName('no').setDescription('Uyarı numarası').setRequired(true).setMinValue(1)),
    execute: act(async (i, t) => {
      const u = await User.findOne({ guildId: i.guildId, userId: t.id });
      const n = i.options.getInteger('no');
      if (!u?.warnings[n - 1]) return reply(i, 'Böyle bir uyarı yok.');
      u.warnings.splice(n - 1, 1);
      await u.save();
      await serverLog(i.guild, 'ceza', embed('✅ Uyarı silindi', `**Üye:** ${t}\n**Yetkili:** ${i.user}`, 0x57f287));
      return reply(i, 'Uyarı silindi.');
    }),
  },
  {
    data: base('clear', 'Son mesajları siler', P.ManageMessages)
      .addIntegerOption((o) => o.setName('miktar').setDescription('1-100').setRequired(true).setMinValue(1).setMaxValue(100)),
    async execute(i) {
      const done = await i.channel.bulkDelete(i.options.getInteger('miktar'), true);
      await serverLog(i.guild, 'mesaj', embed('🧹 Toplu silme', `${i.user} → ${i.channel}: ${done.size} mesaj`, 0xe67e22));
      return reply(i, `${done.size} mesaj silindi (14 günden eskiler silinemez).`);
    },
  },
  ...[['lock', 'Kanalı yazmaya kapatır', false], ['unlock', 'Kanalı yazmaya açar', null]].map(([name, desc, value]) => ({
    data: base(name, desc, P.ManageChannels),
    async execute(i) {
      await i.channel.permissionOverwrites.edit(i.guild.roles.everyone, { SendMessages: value });
      return i.reply(value === false ? '🔒 Kanal kilitlendi.' : '🔓 Kanal açıldı.');
    },
  })),
  {
    data: base('slowmode', 'Yavaş mod ayarlar', P.ManageChannels)
      .addIntegerOption((o) => o.setName('saniye').setDescription('0 = kapalı').setRequired(true).setMinValue(0).setMaxValue(21600)),
    async execute(i) {
      await i.channel.setRateLimitPerUser(i.options.getInteger('saniye'));
      return reply(i, '🐢 Yavaş mod güncellendi.');
    },
  },
  {
    data: base('userinfo', 'Üye bilgisi', P.ModerateMembers).addUserOption((o) => o.setName('kullanici').setDescription('Üye')),
    async execute(i) {
      const m = i.options.getMember('kullanici') ?? i.member;
      const u = await User.findOne({ guildId: i.guildId, userId: m.id });
      return reply(i, { embeds: [embed(m.user.tag).setThumbnail(m.user.displayAvatarURL()).addFields(
        { name: 'Katılım', value: `<t:${Math.floor(m.joinedTimestamp / 1000)}:F>` },
        { name: 'Hesap açılışı', value: `<t:${Math.floor(m.user.createdTimestamp / 1000)}:F>` },
        { name: 'Roller', value: m.roles.cache.filter((r) => r.id !== i.guildId).map(String).join(' ').slice(0, 1024) || 'Yok' },
        { name: 'Uyarı geçmişi', value: u?.warnings.map((w) => `• ${w.reason}`).join('\n').slice(0, 1024) || 'Temiz' })] });
    },
  },
  {
    data: new SlashCommandBuilder().setName('serverinfo').setDescription('Sunucu bilgisi'),
    async execute(i) {
      const g = i.guild;
      return i.reply({ embeds: [embed(g.name, `**Üye:** ${g.memberCount}\n**Kanal:** ${g.channels.cache.size}\n**Rol:** ${g.roles.cache.size}\n**Kuruluş:** <t:${Math.floor(g.createdTimestamp / 1000)}:D>\n**Sahip:** <@${g.ownerId}>`).setThumbnail(g.iconURL())] });
    },
  },
];
module.exports = { commands };
