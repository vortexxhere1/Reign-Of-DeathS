const { SlashCommandBuilder, ChannelType, StringSelectMenuBuilder } = require('discord.js');
const { TryoutConfig, TryoutResult, TryoutEvent } = require('../../database/Tryout');
const { stages, tiers } = require('../../config');
const { P, EPH, ButtonStyle, embed, reply, btn, row, send, canAct } = require('../../utils/ui');

const power = (stage, tier) => (stages.length - stages.indexOf(stage)) * 10 + (tiers.length - tiers.indexOf(tier));
const allRoleNames = stages.flatMap((s) => tiers.map((t) => `${s} ${t}`));
const getCfg = (i) => TryoutConfig.findOne({ guildId: i.guildId });

async function isStaff(i) {
  const cfg = await getCfg(i);
  if (!cfg) { await reply(i, 'Önce /tryout-kur çalıştırılmalı.'); return null; }
  if (!i.member.roles.cache.has(cfg.staffRole) && !i.memberPermissions.has(P.Administrator)) {
    await reply(i, 'Tryout yetkin yok.'); return null;
  }
  return cfg;
}

async function stripRoles(member, extra = []) {
  const ids = member.roles.cache.filter((r) => allRoleNames.includes(r.name) || extra.includes(r.id)).map((r) => r.id);
  if (ids.length) await member.roles.remove(ids);
}

async function saveResult(i, cfg, member, stage, tier, label = 'TSB tryout sonucun') {
  if (!member || member.user.bot) return 'Üye bulunamadı.';
  if (member.id === i.user.id && !i.memberPermissions.has(P.Administrator)) return 'Kendine sonuç giremezsin.';
  const name = `${stage} ${tier}`;
  const role = i.guild.roles.cache.find((r) => r.name === name)
    ?? await i.guild.roles.create({ name, reason: 'Tryout rolü' });
  await stripRoles(member);
  await member.roles.add([role.id, cfg.fixedRole]);
  await TryoutResult.updateOne({ guildId: i.guildId, userId: member.id },
    { stage, tier, power: power(stage, tier), testerId: i.user.id }, { upsert: true });
  await send(i.guild, cfg.logChannel, { content: `${member} ${label}: **${name}**\nYetkili: <@${i.user.id}>` });
  return `✅ ${member} → **${name}**`;
}

const select = (id, placeholder, values) => row(new StringSelectMenuBuilder().setCustomId(id)
  .setPlaceholder(placeholder).addOptions(values.map((v) => ({ label: v, value: v }))));

const PAGE = 10;
async function board(guildId, page, stage) {
  const filter = { guildId, ...(stage ? { stage } : {}) };
  const count = await TryoutResult.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(count / PAGE));
  page = Math.min(Math.max(page, 0), pages - 1);
  const rows = await TryoutResult.find(filter).sort({ power: -1, updatedAt: 1 }).skip(page * PAGE).limit(PAGE);
  const medals = ['🥇', '🥈', '🥉'];
  const text = rows.map((r, n) => {
    const rank = page * PAGE + n;
    return `${medals[rank] ?? ''} **#${rank + 1}** <@${r.userId}> — ${r.stage} ${r.tier}`;
  }).join('\n') || 'Kayıt yok.';
  const s = stage ? stages.indexOf(stage) : -1;
  return {
    embeds: [embed(`🏆 TSB Leaderboard${stage ? ` — ${stage}` : ''}`, text, 0xfee75c).setFooter({ text: `Sayfa ${page + 1}/${pages}` })],
    components: [row(btn(`lb:${page - 1}:${s}:p`, 'Önceki Sayfa').setDisabled(page === 0),
      btn(`lb:${page + 1}:${s}:n`, 'Sonraki Sayfa').setDisabled(page >= pages - 1),
      btn(`lb:${page}:${s}:r`, 'Yenile', ButtonStyle.Primary, '🔄'))],
  };
}

const cmd = (n, d) => new SlashCommandBuilder().setName(n).setDescription(d);
const person = (b) => b.addUserOption((o) => o.setName('kişi').setDescription('Oyuncu').setRequired(true));
const choices = (a) => a.map((v) => ({ name: v, value: v }));

module.exports = {
  commands: [
    {
      data: cmd('tryout-kur', 'Tryout sistemini kurar').setDefaultMemberPermissions(P.Administrator)
        .addChannelOption((o) => o.setName('log_kanali').setDescription('Sonuç logu').addChannelTypes(ChannelType.GuildText).setRequired(true))
        .addChannelOption((o) => o.setName('duyuru_kanali').setDescription('Duyuru').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true))
        .addRoleOption((o) => o.setName('sabit_rol').setDescription('Tryout geçen herkese verilir').setRequired(true))
        .addRoleOption((o) => o.setName('yetkili_rolu').setDescription('Tryout yetkilisi').setRequired(true)),
      async execute(i) {
        await TryoutConfig.updateOne({ guildId: i.guildId }, {
          logChannel: i.options.getChannel('log_kanali').id, announceChannel: i.options.getChannel('duyuru_kanali').id,
          fixedRole: i.options.getRole('sabit_rol').id, staffRole: i.options.getRole('yetkili_rolu').id,
        }, { upsert: true });
        await reply(i, '✅ Tryout sistemi kuruldu.');
      },
    },
    {
      data: cmd('tryout-baslat', 'Tryout duyurusu açar')
        .addStringOption((o) => o.setName('saat').setDescription('Saat').setRequired(true).setMaxLength(50))
        .addStringOption((o) => o.setName('bolge').setDescription('Bölge').setRequired(true).setMaxLength(50))
        .addStringOption((o) => o.setName('not').setDescription('Not').setMaxLength(500)),
      async execute(i) {
        const cfg = await isStaff(i);
        if (!cfg) return;
        const card = embed('⚔️ TSB Tryout', null, 0xed4245).addFields(
          { name: 'Saat', value: i.options.getString('saat'), inline: true },
          { name: 'Bölge', value: i.options.getString('bolge'), inline: true },
          { name: 'Not', value: i.options.getString('not') ?? '—' },
          { name: 'Katılımcılar (0)', value: '—' });
        const msg = await send(i.guild, cfg.announceChannel, { embeds: [card], components: [row(btn('tryjoin', 'Katıl / Ayrıl', ButtonStyle.Success))] });
        if (!msg) return reply(i, 'Duyuru kanalına mesaj gönderemedim.');
        await TryoutEvent.create({ messageId: msg.id, participants: [] });
        await reply(i, '✅ Duyuru gönderildi.');
      },
    },
    {
      data: person(cmd('tryout-results', 'Menüyle sonuç gir')),
      async execute(i) {
        if (!await isStaff(i)) return;
        const user = i.options.getUser('kişi');
        await reply(i, { content: `${user} için Stage seç:`, components: [select(`tres:${user.id}`, 'Stage', stages)] });
      },
    },
    {
      data: person(cmd('tryoutekle', 'Hızlı tryout sonucu ekle'))
        .addStringOption((o) => o.setName('stage').setDescription('Stage').setRequired(true).addChoices(...choices(stages)))
        .addStringOption((o) => o.setName('derece').setDescription('Derece').setRequired(true).addChoices(...choices(tiers))),
      async execute(i) {
        const cfg = await isStaff(i);
        if (!cfg) return;
        await i.deferReply({ flags: EPH });
        await reply(i, await saveResult(i, cfg, i.options.getMember('kişi'), i.options.getString('stage'), i.options.getString('derece')));
      },
    },
    {
      data: person(cmd('tryout-edit', 'Tryout kaydını düzenle'))
        .addStringOption((o) => o.setName('düzeltilcek').setDescription('Örn: Stage 4 High').setRequired(true)),
      async execute(i) {
        const cfg = await isStaff(i);
        if (!cfg) return;
        const m = /^\s*(stage\s*([1-5])|weak)\s+(high|mid|low)\s*$/i.exec(i.options.getString('düzeltilcek'));
        if (!m) return reply(i, 'Format: `Stage 4 High`, `Stage 2 Mid`, `Weak Low`');
        const member = i.options.getMember('kişi');
        if (!member || !await TryoutResult.exists({ guildId: i.guildId, userId: member.id })) return reply(i, 'Bu oyuncunun kaydı yok.');
        await i.deferReply({ flags: EPH });
        const stage = m[2] ? `Stage ${m[2]}` : 'Weak';
        const tier = m[3][0].toUpperCase() + m[3].slice(1).toLowerCase();
        await reply(i, await saveResult(i, cfg, member, stage, tier, 'tryout kaydın düzenlendi'));
      },
    },
    {
      data: person(cmd('tryout-sil', 'Tryout kaydını sil')),
      async execute(i) {
        const cfg = await isStaff(i);
        if (!cfg) return;
        await i.deferReply({ flags: EPH });
        const user = i.options.getUser('kişi');
        const r = await TryoutResult.deleteOne({ guildId: i.guildId, userId: user.id });
        if (!r.deletedCount) return reply(i, 'Bu oyuncunun kaydı yok.');
        const member = i.options.getMember('kişi');
        if (member) await stripRoles(member, [cfg.fixedRole]);
        await send(i.guild, cfg.logChannel, { content: `🗑️ ${user} tryout kaydı <@${i.user.id}> tarafından silindi.` });
        await reply(i, '✅ Kayıt silindi.');
      },
    },
    {
      data: cmd('tryout-leaderboard', 'Stage sıralaması')
        .addStringOption((o) => o.setName('stage').setDescription('Filtre').addChoices(...choices(stages))),
      async execute(i) { await i.reply(await board(i.guildId, 0, i.options.getString('stage'))); },
    },
  ],
  components: {
    async tryjoin(i) {
      let ev = await TryoutEvent.findOneAndUpdate({ messageId: i.message.id, participants: { $ne: i.user.id } },
        { $push: { participants: i.user.id } }, { new: true });
      if (!ev) ev = await TryoutEvent.findOneAndUpdate({ messageId: i.message.id }, { $pull: { participants: i.user.id } }, { new: true });
      if (!ev) return reply(i, 'Bu duyuru artık geçerli değil.');
      const card = embed().setTitle(i.message.embeds[0].title).setColor(0xed4245).addFields(
        ...i.message.embeds[0].fields.slice(0, 3),
        { name: `Katılımcılar (${ev.participants.length})`, value: ev.participants.map((id) => `<@${id}>`).join(' ').slice(0, 1024) || '—' });
      await i.update({ embeds: [card] });
    },
    async tres(i, [userId, stage]) {
      const cfg = await isStaff(i);
      if (!cfg) return;
      if (!stage) {
        const s = i.values[0];
        return i.update({ content: `<@${userId}> — **${s}**, derece seç:`, components: [select(`tres:${userId}:${s}`, 'Derece', tiers)] });
      }
      await i.deferUpdate();
      const member = await i.guild.members.fetch(userId).catch(() => null);
      await i.editReply({ content: await saveResult(i, cfg, member, stage, i.values[0]), components: [] });
    },
    async lb(i, [page, s]) { await i.update(await board(i.guildId, Number(page), stages[Number(s)])); },
  },
};
