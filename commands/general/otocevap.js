const { SlashCommandBuilder } = require('discord.js');
const Guild = require('../../database/Guild');
const { P, embed, reply } = require('../../utils/ui');
const norm = (s) => s.trim().toLocaleLowerCase('tr');
const base = (n, d) => new SlashCommandBuilder().setName(n).setDescription(d).setDefaultMemberPermissions(P.ManageGuild);

module.exports = {
  commands: [
    {
      data: base('otocevap', 'Otomatik cevap ekler')
        .addStringOption((o) => o.setName('mesaj').setDescription('Tetikleyici').setRequired(true).setMaxLength(100))
        .addStringOption((o) => o.setName('karsilik').setDescription('Cevap').setRequired(true).setMaxLength(1500))
        .addBooleanOption((o) => o.setName('etiketle').setDescription('Sonuna kullanıcıyı etiketle (varsayılan: evet)')),
      async execute(i) {
        const cfg = await Guild.get(i.guildId);
        const trigger = norm(i.options.getString('mesaj'));
        cfg.autoReplies = cfg.autoReplies.filter((a) => a.trigger !== trigger);
        cfg.autoReplies.push({ trigger, reply: i.options.getString('karsilik'), mention: i.options.getBoolean('etiketle') ?? true });
        await cfg.save();
        await reply(i, `✅ \`${trigger}\` kaydedildi.`);
      },
    },
    {
      data: base('otocevap-sil', 'Otomatik cevabı siler')
        .addStringOption((o) => o.setName('mesaj').setDescription('Tetikleyici').setRequired(true)),
      async execute(i) {
        const r = await Guild.updateOne({ guildId: i.guildId }, { $pull: { autoReplies: { trigger: norm(i.options.getString('mesaj')) } } });
        await reply(i, r.modifiedCount ? 'Silindi.' : 'Böyle bir tetikleyici yok.');
      },
    },
    {
      data: base('otocevap-liste', 'Otomatik cevapları listeler'),
      async execute(i) {
        const cfg = await Guild.get(i.guildId);
        await reply(i, { embeds: [embed('Otocevaplar', cfg.autoReplies.map((a) => `\`${a.trigger}\` → ${a.reply}`).join('\n') || 'Kayıt yok.')] });
      },
    },
  ],
};
