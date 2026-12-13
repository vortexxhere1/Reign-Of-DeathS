const { Events, AuditLogEvent: A } = require('discord.js');
const Guild = require('../database/Guild');
const { serverLog } = require('../utils/serverLog');
const { embed } = require('../utils/ui');

const cut = (s) => (s || '*(boş / önbellekte yok)*').slice(0, 1000);
const RED = 0xed4245, ORANGE = 0xe67e22, GREEN = 0x57f287, YELLOW = 0xfee75c;

async function deletedBy(message) {
  await new Promise((r) => setTimeout(r, 1200));
  const logs = await message.guild.fetchAuditLogs({ type: A.MessageDelete, limit: 5 }).catch(() => null);
  const e = logs?.entries.find((x) => x.targetId === message.author?.id
    && x.extra.channel.id === message.channelId && Date.now() - x.createdTimestamp < 10_000);
  return e ? `<@${e.executorId}>` : 'Büyük olasılıkla üyenin kendisi';
}

async function findInviter(member) {
  const cfg = await Guild.get(member.guild.id);
  const invites = await member.guild.invites.fetch().catch(() => null);
  if (!invites) return null;
  const used = invites.find((v) => v.uses > (cfg.invites.get(v.code) ?? 0));
  cfg.invites = new Map(invites.map((v) => [v.code, v.uses]));
  await cfg.save();
  if (!used?.inviterId) return null;
  const total = invites.filter((v) => v.inviterId === used.inviterId).reduce((n, v) => n + v.uses, 0);
  return `<@${used.inviterId}> (\`${used.code}\`, toplam ${total} davet)`;
}

const auditTitles = {
  [A.MemberKick]: ['👢 Kick', 'ceza', ORANGE],
  [A.MemberBanAdd]: ['🔨 Ban', 'ceza', RED],
  [A.MemberBanRemove]: ['✅ Ban kaldırıldı', 'ceza', GREEN],
  [A.MemberUpdate]: ['👤 Üye güncellendi', 'uye', YELLOW],
  [A.MemberRoleUpdate]: ['🎭 Rol değişikliği', 'uye', YELLOW],
  [A.MemberMove]: ['↔️ Üye seste taşındı', 'ses', ORANGE],
  [A.MemberDisconnect]: ['⛔ Üye sesten atıldı', 'ses', ORANGE],
  [A.ChannelCreate]: ['📁 Kanal açıldı', 'sunucu', GREEN],
  [A.ChannelDelete]: ['🗑️ Kanal silindi', 'sunucu', RED],
  [A.ChannelUpdate]: ['✏️ Kanal güncellendi', 'sunucu', YELLOW],
  [A.ChannelOverwriteUpdate]: ['🔐 Kanal izni değişti', 'sunucu', YELLOW],
  [A.RoleCreate]: ['➕ Rol oluşturuldu', 'sunucu', GREEN],
  [A.RoleDelete]: ['➖ Rol silindi', 'sunucu', RED],
  [A.RoleUpdate]: ['🛡️ Rol güncellendi', 'sunucu', ORANGE],
};

module.exports = [
  {
    name: Events.MessageDelete,
    async execute(m) {
      if (!m.guild || m.author?.bot) return;
      const files = m.attachments?.map((a) => a.url).join('\n');
      const card = embed('🗑️ Mesaj silindi', cut(m.content), RED).addFields(
        { name: 'Yazan', value: m.author ? `${m.author}` : 'Bilinmiyor', inline: true },
        { name: 'Kanal', value: `<#${m.channelId}>`, inline: true },
        { name: 'Silen', value: await deletedBy(m), inline: true });
      if (files) card.addFields({ name: 'Ekler', value: cut(files) });
      await serverLog(m.guild, 'mesaj', card);
    },
  },
  {
    name: Events.MessageUpdate,
    async execute(before, after) {
      if (!after.guild || after.author?.bot || before.content === after.content) return;
      await serverLog(after.guild, 'mesaj', embed('✏️ Mesaj düzenlendi', `${after.author} • ${after.channel} • [Mesaja git](${after.url})`, YELLOW)
        .addFields({ name: 'Eski', value: cut(before.content), inline: true }, { name: 'Yeni', value: cut(after.content), inline: true }));
    },
  },
  {
    name: Events.VoiceStateUpdate,
    async execute(o, n) {
      let text;
      if (!o.channelId && n.channelId) text = `girdi: <#${n.channelId}>`;
      else if (o.channelId && !n.channelId) text = `çıktı: <#${o.channelId}>`;
      else if (o.channelId !== n.channelId) text = `değiştirdi: <#${o.channelId}> → <#${n.channelId}>`;
      if (text) await serverLog(n.guild, 'ses', embed('🎙️ Ses hareketi', `<@${n.id}> ${text}`));
    },
  },
  {
    name: Events.GuildMemberAdd,
    async execute(m) {
      const fresh = Date.now() - m.user.createdTimestamp < 7 * 864e5;
      const inviter = await findInviter(m);
      await serverLog(m.guild, 'uye', embed('📥 Üye katıldı',
        `${m} (${m.user.tag})\n**Hesap:** <t:${Math.floor(m.user.createdTimestamp / 1000)}:R>\n**Davet eden:** ${inviter ?? 'Bulunamadı'}${fresh ? '\n⚠️ **Şüpheli Yeni Hesap**' : ''}`,
        fresh ? RED : GREEN));
    },
  },
  {
    name: Events.GuildMemberRemove,
    execute: (m) => serverLog(m.guild, 'uye', embed('📤 Üye ayrıldı', `<@${m.id}> (${m.user?.tag ?? m.id})`, ORANGE)),
  },
  {
    name: Events.InviteCreate,
    async execute(inv) {
      await Guild.updateOne({ guildId: inv.guild.id }, { [`invites.${inv.code}`]: inv.uses ?? 0 }, { upsert: true });
    },
  },
  {
    // Elle yapılan işlemlerde "kim yaptı" bilgisi denetim kaydından gelir
    name: Events.GuildAuditLogEntryCreate,
    async execute(entry, guild) {
      let info = auditTitles[entry.action];
      const changes = entry.changes ?? [];
      const has = (key) => changes.find((c) => c.key === key);
      if (entry.action === A.MemberUpdate) {
        if (has('communication_disabled_until')) info = [has('communication_disabled_until').new ? '🔇 Timeout' : '🔊 Timeout kaldırıldı', 'ceza', has('communication_disabled_until').new ? ORANGE : GREEN];
        else if (has('mute') || has('deaf')) info = ['🎙️ Sunucu susturma / sağırlaştırma', 'ses', ORANGE];
      }
      if (!info) return;
      const [title, type, color] = info;
      const lines = changes.map((c) => `\`${c.key}\`: ${JSON.stringify(c.old ?? '—')} → ${JSON.stringify(c.new ?? '—')}`).join('\n');
      const prefix = type !== 'sunucu' ? '<@' : title.includes('Rol') ? '<@&' : '<#';
      const target = entry.action === A.MemberMove || entry.action === A.MemberDisconnect ? 'Denetim kaydı hedef üyeyi bildirmiyor' : `${prefix}${entry.targetId}>`;
      const critical = entry.action === A.RoleUpdate && has('permissions') && (BigInt(has('permissions').new ?? 0) & 8n) ? '\n🚨 **KRİTİK: Rolde Yönetici izni açık!**' : '';
      await serverLog(guild, type, embed(title,
        `**Yapan:** <@${entry.executorId}>\n**Hedef:** ${target}\n**Sebep:** ${entry.reason ?? '—'}${critical}\n${lines}`.slice(0, 4000), color));
    },
  },
];
