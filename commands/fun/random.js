const { SlashCommandBuilder, AttachmentBuilder } = require('discord.js');
const { createHash, randomInt } = require('crypto');
const { ship, poster } = require('../../utils/canvasFun');
const { rand } = require('../../utils/ui');

const cmd = (n, d) => new SlashCommandBuilder().setName(n).setDescription(d);
const who = (b, n = 'kullanici') => b.addUserOption((o) => o.setName(n).setDescription('Üye'));
// Aynı ID(ler) için hep aynı sonuç
const fixed = (key, max) => createHash('sha256').update(key).digest().readUInt32BE(0) % max;
const simple = (name, desc, fn) => ({ data: cmd(name, desc), execute: (i) => i.reply(fn(i)) });
const percent = (name, desc, label) => ({
  data: who(cmd(name, desc)),
  execute: (i) => i.reply(`${i.options.getUser('kullanici') ?? i.user} ${label}: **%${randomInt(101)}**`),
});

const commands = [
  {
    data: who(who(cmd('ship', 'Uyum ölçer'), 'kullanici1'), 'kullanici2'),
    async execute(i) {
      const a = i.options.getUser('kullanici1') ?? i.user;
      const b = i.options.getUser('kullanici2') ?? i.user;
      await i.deferReply();
      const p = fixed([a.id, b.id].sort().join(':'), 101);
      await i.editReply({ content: `${a} 💞 ${b}`, files: [new AttachmentBuilder(await ship(a, b, p), { name: 'ship.png' })] });
    },
  },
  ...['wanted', 'tweet', 'prison', 'rip', 'triggered'].map((type) => ({
    data: type === 'tweet'
      ? who(cmd(type, 'Parodi tweet görseli').addStringOption((o) => o.setName('metin').setDescription('Tweet metni').setRequired(true).setMaxLength(200)))
      : who(cmd(type, `${type} görseli`)),
    async execute(i) {
      const user = i.options.getUser('kullanici') ?? i.user;
      await i.deferReply();
      // Sahte tweet başkasının ağzından yazılamasın
      const target = type === 'tweet' ? i.user : user;
      const buf = await poster(type, target, type === 'tweet' ? i.options.getString('metin') : null);
      await i.editReply({ files: [new AttachmentBuilder(buf, { name: `${type}.png` })] });
    },
  })),
  {
    data: who(cmd('iq', 'IQ ölçer (şaka)')),
    async execute(i) {
      const u = i.options.getUser('kullanici') ?? i.user;
      const iq = 70 + fixed(u.id, 91);
      const note = iq > 140 ? 'Einstein’ın uzaktan akrabası 🔬' : iq > 115 ? 'Oldukça zeki 🧠' : iq > 90 ? 'Gayet normal 👍' : 'Bugün biraz uykulu 😴';
      await i.reply(`${u} IQ: **${iq}** — ${note}`);
    },
  },
  {
    data: cmd('8ball', 'Sihirli küre').addStringOption((o) => o.setName('soru').setDescription('Sorun').setRequired(true).setMaxLength(300)),
    execute: (i) => i.reply(`🎱 **${i.options.getString('soru')}**\n${rand(['Kesinlikle evet.', 'Bence evet.', 'Belki.', 'Sonra tekrar sor.', 'Pek sanmam.', 'Kesinlikle hayır.'])}`),
  },
  simple('zar', 'Zar at', () => `🎲 ${1 + randomInt(6)}`),
  simple('yazitura', 'Yazı tura', () => `🪙 ${rand(['Yazı', 'Tura'])}`),
  percent('gayrate', 'Rastgele yüzde (şaka)', 'gayrate'),
  percent('sans', 'Bugünkü şansın', 'bugünkü şansı'),
  { data: who(cmd('kaccm', 'Boyun kaç cm? (şaka)')), execute: (i) => i.reply(`📏 ${i.options.getUser('kullanici') ?? i.user} boyu: **${140 + randomInt(61)} cm**`) },
];
module.exports = { commands };
