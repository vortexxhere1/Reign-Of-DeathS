const { SlashCommandBuilder, ChannelType, StringSelectMenuBuilder, AttachmentBuilder } = require('discord.js');
const { TicketConfig, Ticket } = require('../../database/Ticket');
const { P, EPH, ButtonStyle, embed, reply, btn, row, modal, send } = require('../../utils/ui');

const TYPES = ['Genel Destek', 'Yetkili Başvurusu', 'Ban Appeal (İtiraz)', 'Şikayet & Öneri'];
const creating = new Set();
const log = (i, cfg, title, text, color) => send(i.guild, cfg.logChannel, { embeds: [embed(title, text, color)] });
const say = (i, content) => (i.deferred || i.replied ? i.editReply(content) : reply(i, content));

async function transcript(channel) {
  const all = [];
  let before;
  for (;;) {
    const batch = await channel.messages.fetch({ limit: 100, before });
    all.push(...batch.values());
    if (batch.size < 100) break;
    before = batch.last().id;
  }
  const text = all
    .reverse()
    .map((m) => `[${m.createdAt.toISOString()}] ${m.author.tag}: ${m.content}${m.attachments.map((a) => ` ${a.url}`).join('')}${m.embeds.map((e) => ` [embed: ${e.title ?? ''} ${e.description ?? ''}]`).join('')}`)
    .join('\n');
  return new AttachmentBuilder(Buffer.from(text || 'Mesaj yok'), { name: `${channel.name}.txt` });
}

module.exports = {
  commands: [
    {
      data: new SlashCommandBuilder()
        .setName('ticketayarla')
        .setDescription('Ticket sistemini yapılandırır')
        .setDefaultMemberPermissions(P.Administrator)
        .addStringOption((o) => o.setName('mesaj').setDescription('Karşılama mesajı').setRequired(true).setMaxLength(2000))
        .addChannelOption((o) => o.setName('log_kanali').setDescription('Log').addChannelTypes(ChannelType.GuildText).setRequired(true))
        .addChannelOption((o) => o.setName('kategori').setDescription('Ticket kategorisi').addChannelTypes(ChannelType.GuildCategory).setRequired(true))
        .addRoleOption((o) => o.setName('yetkili_rolü').setDescription('Ticket yetkilisi').setRequired(true)),
      async execute(i) {
        await TicketConfig.updateOne(
          { guildId: i.guildId },
          {
            message: i.options.getString('mesaj'),
            logChannel: i.options.getChannel('log_kanali').id,
            category: i.options.getChannel('kategori').id,
            staffRole: i.options.getRole('yetkili_rolü').id,
          },
          { upsert: true }
        );
        await reply(i, '✅ Ayarlandı. Şimdi panel kanalında /ticketsetup kullan.');
      },
    },
    {
      data: new SlashCommandBuilder()
        .setName('ticketsetup')
        .setDescription('Ticket panelini bu kanala gönderir')
        .setDefaultMemberPermissions(P.Administrator),
      async execute(i) {
        const cfg = await TicketConfig.findOne({ guildId: i.guildId });
        if (!cfg) return reply(i, 'Önce /ticketayarla kullan.');
        const menu = new StringSelectMenuBuilder()
          .setCustomId('ticket:type')
          .setPlaceholder('Destek türü seç')
          .addOptions(TYPES.map((t, n) => ({ label: t, value: String(n) })));
        await i.channel.send({ embeds: [embed('🎫 Destek', cfg.message)], components: [row(menu)] });
        await reply(i, 'Panel gönderildi.');
      },
    },
  ],
  components: {
    async ticket(i, [action, arg]) {
      const cfg = await TicketConfig.findOne({ guildId: i.guildId });
      if (!cfg) return reply(i, 'Ticket sistemi ayarlı değil.');

      if (action === 'type') {
        return i.showModal(
          modal(`ticket:form:${i.values[0]}`, TYPES[i.values[0]], [
            ['reason', 'Sebep', { long: true, max: 1000 }],
            ['priority', 'Önem (Düşük / Orta / Yüksek)', { max: 20 }],
          ])
        );
      }

      if (action === 'form') {
        await i.deferReply({ flags: EPH });
        const key = `${i.guildId}:${i.user.id}`;
        if (creating.has(key)) return say(i, 'Ticket açılıyor, bekle.');
        creating.add(key);
        try {
          const open = await Ticket.findOne({ guildId: i.guildId, ownerId: i.user.id, closed: false });
          if (open && i.guild.channels.cache.has(open.channelId)) {
            return say(i, `Zaten açık ticket'ın var: <#${open.channelId}>`);
          }

          const lastTicket = await Ticket.findOne({ guildId: i.guildId }).sort({ ticketNumber: -1 });
          const ticketNumber = lastTicket && typeof lastTicket.ticketNumber === 'number' ? lastTicket.ticketNumber + 1 : 1;

          const allow = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles];
          const ch = await i.guild.channels.create({
            name: `ticket-${String(ticketNumber).padStart(3, '0')}-${i.user.username}`,
            parent: cfg.category,
            permissionOverwrites: [
              { id: i.guildId, deny: [P.ViewChannel] },
              { id: i.user.id, allow },
              { id: cfg.staffRole, allow },
              { id: i.client.user.id, allow: [...allow, P.ManageChannels] },
            ],
          });

          const type = TYPES[arg] ?? TYPES[0];
          const reason = i.fields.getTextInputValue('reason');
          const priority = i.fields.getTextInputValue('priority');

          await Ticket.create({
            guildId: i.guildId,
            ticketNumber,
            channelId: ch.id,
            ownerId: i.user.id,
            type,
            reason,
            priority,
          });

          const info = `**Ticket #:** ${ticketNumber}\n**Tür:** ${type}\n**Açan:** ${i.user}\n**Derece:** ${priority}\n**Sebep:** ${reason}`;
          await ch.send({
            content: `${i.user}`,
            embeds: [embed('🎫 Ticket', info)],
            components: [
              row(
                btn('ticket:claim', 'Üstlen', ButtonStyle.Primary, '🙋‍♂️'),
                btn('ticket:close', 'Kapat', ButtonStyle.Danger, '🔒'),
                btn('ticket:save', 'Geçmişi Kaydet', ButtonStyle.Secondary, '📥'),
                btn('ticket:freeze', 'Geçici Kapat / Aç', ButtonStyle.Secondary, '⏸️')
              ),
            ],
          });

          await log(i, cfg, 'Ticket açıldı', `${info}\n**Kanal:** ${ch}`, 0x57f287);
          return say(i, `✅ Ticket açıldı: ${ch}`);
        } finally {
          creating.delete(key);
        }
      }

      const t = await Ticket.findOne({ channelId: i.channelId, closed: false });
      if (!t) return reply(i, 'Ticket kaydı bulunamadı.');

      const staff = i.member.roles.cache.has(cfg.staffRole) || i.memberPermissions.has(P.Administrator);
      if (!staff && !(action === 'close' && t.ownerId === i.user.id)) {
        return reply(i, 'Bunun için Ticket Yetkilisi olmalısın.');
      }

      await i.deferReply();
      const tag = `${i.channel.name} • ${i.user}`;

      if (action === 'claim') {
        if (t.claimedBy) return i.editReply(`Zaten <@${t.claimedBy}> üstlendi.`);
        t.claimedBy = i.user.id;
        await t.save();
        await log(i, cfg, 'Ticket üstlenildi', tag);
        return i.editReply(`🙋‍♂️ ${i.user} ticket'ı üstlendi.`);
      }

      if (action === 'freeze') {
        t.frozen = !t.frozen;
        await t.save();
        await i.channel.permissionOverwrites.edit(t.ownerId, { SendMessages: !t.frozen });
        await log(i, cfg, t.frozen ? 'Ticket donduruldu' : 'Ticket tekrar açıldı', tag, 0xfee75c);
        return i.editReply(t.frozen ? '⏸️ Ticket geçici olarak kapatıldı.' : '▶️ Ticket tekrar açıldı.');
      }

      const file = await transcript(i.channel);
      const sent = await send(
        i.guild,
        cfg.logChannel,
        {
          embeds: [
            embed(
              action === 'close' ? 'Ticket kapatıldı' : 'Geçmiş kaydedildi',
              `${tag}\n**Açan:** <@${t.ownerId}>\n**Üstlenen:** ${t.claimedBy ? `<@${t.claimedBy}>` : '—'}`,
              action === 'close' ? 0xed4245 : 0x5865f2
            ),
          ],
          files: [file],
        }
      );

      if (action === 'save') return i.editReply(sent ? '📥 Geçmiş log kanalına kaydedildi.' : 'Log kanalına gönderilemedi.');
      if (!sent) return i.editReply('Geçmiş kaydedilemediği için kanal silinmedi. Log kanalı izinlerini kontrol et.');

      t.closed = true;
      await t.save();
      await i.editReply('🔒 Ticket 5 saniye içinde kapatılıyor...');
      setTimeout(() => i.channel.delete().catch(() => {}), 5000);
    },
  },
};