const { SlashCommandBuilder, AttachmentBuilder } = require('discord.js');
const User = require('../../database/User');
const Guild = require('../../database/Guild');
const { rankCard, leaderboardCard } = require('../../utils/canvasRank');
const { P, reply } = require('../../utils/ui');
const png = (buf, name) => ({ files: [new AttachmentBuilder(buf, { name })] });

module.exports = {
  commands: [
    {
      data: new SlashCommandBuilder().setName('rank').setDescription('Seviye kartın')
        .addUserOption((o) => o.setName('kullanici').setDescription('Üye')),
      async execute(i) {
        const member = i.options.getMember('kullanici') ?? i.member;
        await i.deferReply();
        const data = await User.findOne({ guildId: i.guildId, userId: member.id }) ?? { xp: 0, level: 0 };
        const rank = 1 + await User.countDocuments({ guildId: i.guildId, xp: { $gt: data.xp } });
        await i.editReply(png(await rankCard(member, data, rank), 'rank.png'));
      },
    },
    {
      data: new SlashCommandBuilder().setName('leveltop').setDescription('Seviye liderlik tablosu'),
      async execute(i) {
        await i.deferReply();
        const top = await User.find({ guildId: i.guildId, xp: { $gt: 0 } }).sort({ xp: -1 }).limit(10);
        if (!top.length) return i.editReply('Henüz XP kazanan yok.');
        const entries = await Promise.all(top.map(async (data) => ({ data, user: await i.client.users.fetch(data.userId).catch(() => null) })));
        await i.editReply(png(await leaderboardCard(entries), 'top.png'));
      },
    },
    {
      data: new SlashCommandBuilder().setName('rankayarla').setDescription('Seviyeye rol ödülü tanımlar')
        .setDefaultMemberPermissions(P.Administrator)
        .addIntegerOption((o) => o.setName('seviye').setDescription('Seviye').setRequired(true).setMinValue(1).setMaxValue(500))
        .addRoleOption((o) => o.setName('rol').setDescription('Rol').setRequired(true)),
      async execute(i) {
        const level = i.options.getInteger('seviye');
        const role = i.options.getRole('rol');
        if (role.managed || !role.editable) return reply(i, 'Bu rolü veremem (bot rolünden aşağıda olmalı).');
        const cfg = await Guild.get(i.guildId);
        cfg.rankRoles = cfg.rankRoles.filter((r) => r.level !== level);
        cfg.rankRoles.push({ level, roleId: role.id });
        await cfg.save();
        await reply(i, `✅ Seviye ${level} → ${role}`);
      },
    },
  ],
};
