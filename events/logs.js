const { Events, AuditLogEvent: A, AttachmentBuilder, PermissionsBitField } = require('discord.js');
const Guild = require('../database/Guild');
const { serverLog } = require('../utils/serverLog');
const { embed, send } = require('../utils/ui');

const RED = 0xed4245, ORANGE = 0xe67e22, GREEN = 0x57f287, YELLOW = 0xfee75c, BLUE = 0x5865f2;
const MAX_FILE = 10 * 1024 * 1024;
const cut = (s, n = 1000) => (s || '*(boş / bot bu mesajı önceden görmemiş)*').slice(0, n);

// ---------- Sohbet: silinen ve düzenlenen mesajlar ----------
const linksIn = (text) => (text || '').match(/https?:\/\/[^\s<>]+/g) ?? [];

async function download(attachments) {
  const files = [], failed = [];
  let total = 0;
  for (const a of attachments) {
    let ok = false;
    if (files.length < 10 && total + a.size <= MAX_FILE) {
      for (const url of [a.url, a.proxyURL]) {
        const res = await fetch(url, { signal: AbortSignal.timeout(8000) }).catch(() => null);
        if (!res?.ok) continue;
        files.push(new AttachmentBuilder(Buffer.from(await res.arrayBuffer()), { name: a.name }));
        total += a.size;
        ok = true;
        break;
      }
    }
    if (!ok) failed.push(a.url);
  }
  return { files, failed };
}

async function sendMessageLog(guild, card, attachments = [], links = []) {
  const cfg = await Guild.get(guild.id);
  const { files, failed } = await download(attachments);
  if (failed.length) card.addFields({ name: 'Yüklenemeyen ekler', value: cut(failed.join('\n')) });
  await send(guild, cfg.logs?.mesaj, { embeds: [card], files });
  // GIF ve resim linkleri ayrı mesajda gönderilince Discord önizleme gösterir
  if (links.length) await send(guild, cfg.logs?.mesaj, { content: links.slice(0, 5).join('\n').slice(0, 2000) });
}

async function deletedBy(message) {
  await new Promise((r) => setTimeout(r, 1200));
  const logs = await message.guild.fetchAuditLogs({ type: A.MessageDelete, limit: 5 }).catch(() => null);
  const e = logs?.entries.find((x) => x.targetId === message.author?.id
    && x.extra.channel.id === message.channelId && Date.now() - x.createdTimestamp < 10_000);
  return e ? `<@${e.executorId}>` : 'Büyük olasılıkla üyenin kendisi';
}

// ---------- Denetim kaydı ----------
const TITLES = {
  MemberKick: 'Üye atıldı', MemberPrune: 'Üyeler temizlendi', MemberBanAdd: 'Üye yasaklandı',
  MemberBanRemove: 'Yasak kaldırıldı', MemberUpdate: 'Üye güncellendi', MemberRoleUpdate: 'Üye rolleri değişti',
  MemberMove: 'Üye seste taşındı', MemberDisconnect: 'Üye sesten atıldı', BotAdd: 'Bot eklendi',
  ChannelCreate: 'Kanal açıldı', ChannelUpdate: 'Kanal güncellendi', ChannelDelete: 'Kanal silindi',
  ChannelOverwriteCreate: 'Kanal izni eklendi', ChannelOverwriteUpdate: 'Kanal izni değişti',
  ChannelOverwriteDelete: 'Kanal izni silindi', RoleCreate: 'Rol oluşturuldu', RoleUpdate: 'Rol güncellendi',
  RoleDelete: 'Rol silindi', GuildUpdate: 'Sunucu güncellendi', InviteCreate: 'Davet oluşturuldu',
  InviteDelete: 'Davet silindi', WebhookCreate: 'Webhook oluşturuldu', WebhookDelete: 'Webhook silindi',
  EmojiCreate: 'Emoji eklendi', EmojiDelete: 'Emoji silindi', MessageBulkDelete: 'Toplu mesaj silme',
  MessagePin: 'Mesaj sabitlendi', MessageUnpin: 'Sabitleme kaldırıldı',
};
const PUNISH = ['MemberKick', 'MemberPrune', 'MemberBanAdd', 'MemberBanRemove'];

const perms = (v) => {
  try { return new PermissionsBitField(BigInt(v)).toArray().join(', ') || '—'; } catch { return String(v); }
};

// Ham değişiklik satırlarını okunur hale getirir
function describe(name, changes) {
  const isOverwrite = name.startsWith('ChannelOverwrite');
  const type = changes.find((c) => c.key === 'type');
  return changes.map((c) => {
    const val = (v) => v ?? '—';
    if (isOverwrite && c.key === 'id') return `**Rol / Üye:** ${(c.new ?? c.old) ? `${Number(type?.new ?? type?.old) === 1 ? '<@' : '<@&'}${c.new ?? c.old}>` : '—'}`;
    if (isOverwrite && c.key === 'type') return null;
    if (isOverwrite && (c.key === 'allow' || c.key === 'deny')) {
      return `**${c.key === 'allow' ? '✅ İzin verilen' : '⛔ Engellenen'}:** ${c.new != null ? perms(c.new) : '—'}${c.old != null && c.new != null ? `\n(önceden: ${perms(c.old)})` : ''}`;
    }
    if (c.key === 'permissions') return `\`permissions\`: ${c.old != null ? perms(c.old) : '—'} → ${c.new != null ? perms(c.new) : '—'}`;
    return `\`${c.key}\`: ${JSON.stringify(val(c.old))} → ${JSON.stringify(val(c.new))}`;
  }).filter(Boolean).join('\n');
}

function logType(name, changes) {
  if (PUNISH.includes(name) || changes.some((c) => c.key === 'communication_disabled_until')) return 'ceza';
  if (['MemberMove', 'MemberDisconnect'].includes(name) || changes.some((c) => c.key === 'mute' || c.key === 'deaf')) return 'ses';
  if (name.startsWith('Member') || name === 'BotAdd') return 'uye';
  if (name.startsWith('Message')) return 'mesaj';
  return 'sunucu';
}

module.exports = [
  {
    name: Events.MessageDelete,
    async execute(m) {
      if (!m.guild || m.author?.bot) return;
      const attachments = [...(m.attachments?.values() ?? [])];
      const card = embed('🗑️ Mesaj silindi', cut(m.content, 4000), RED).addFields(
        { name: 'Yazan', value: m.author ? `${m.author}` : 'Bilinmiyor', inline: true },
        { name: 'Kanal', value: `<#${m.channelId}>`, inline: true },
        { name: 'Silen', value: await deletedBy(m), inline: true });
      const stickers = m.stickers?.map((s) => s.name).join(', ');
      if (stickers) card.addFields({ name: 'Çıkartma', value: stickers });
      await sendMessageLog(m.guild, card, attachments, linksIn(m.content));
    },
  },
  {
    name: Events.MessageUpdate,
    async execute(before, after) {
      if (!after.guild || after.author?.bot || !after.editedTimestamp) return;
      if (!before.partial && before.content === after.content && before.attachments.size === after.attachments.size) return;
      const removed = [...(before.attachments?.values() ?? [])].filter((a) => !after.attachments.has(a.id));
      const card = embed('✏️ Mesaj düzenlendi', `${after.author} • ${after.channel} • [Mesaja git](${after.url})`, YELLOW)
        .addFields({ name: 'Eski', value: cut(before.content) }, { name: 'Yeni', value: cut(after.content) });
      await sendMessageLog(after.guild, card, removed, [...new Set([...linksIn(before.content), ...linksIn(after.content)])]);
    },
  },
  {
    // Diğer her şey denetim kaydından gelir
    name: Events.GuildAuditLogEntryCreate,
    async execute(entry, guild) {
      if (entry.action === A.MessageDelete) return; // yukarıda loglanıyor
      const name = A[entry.action] ?? String(entry.action);
      const changes = entry.changes ?? [];
      const type = logType(name, changes);
      const mention = { User: '<@', Channel: '<#', Role: '<@&' }[entry.targetType];
      let target = entry.targetId ? (mention ? `${mention}${entry.targetId}> (\`${entry.targetId}\`)` : `\`${entry.targetId}\``) : 'Discord belirtmiyor';
      if (name.startsWith('Message') && entry.extra?.channel) target += ` • <#${entry.extra.channel.id}>`;
      const lines = describe(name, changes);
      const admin = name === 'RoleUpdate' && changes.some((c) => c.key === 'permissions' && (BigInt(c.new ?? 0) & 8n));
      const color = type === 'ceza' ? ORANGE : name.endsWith('Delete') ? RED : name.endsWith('Create') ? GREEN : BLUE;
      await serverLog(guild, type, embed(`📋 ${TITLES[name] ?? name}`,
        `**Yapan:** <@${entry.executorId}>\n**Hedef:** ${target}\n**Sebep:** ${entry.reason ?? '—'}${admin ? '\n🚨 **Rolde Yönetici izni açık!**' : ''}\n${lines}`.slice(0, 4000), color));
    },
  },
];