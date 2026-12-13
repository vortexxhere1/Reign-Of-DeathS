const { SlashCommandBuilder } = require('discord.js');
const { randomInt } = require('crypto');
const { roles } = require('../../config');
const roblox = require('../../utils/roblox');
const { P, ButtonStyle, embed, reply, btn, row, modal, EPH } = require('../../utils/ui');

const pending = new Map(); // guild:user -> { robloxId, name, code, expires }
const WORDS = ['elma', 'mavi', 'kedi', 'bulut', 'orman', 'deniz', 'yildiz', 'kalem', 'nehir', 'bahar',
  'kartal', 'limon', 'kaya', 'ruzgar', 'ceviz', 'liman', 'tepe', 'ayna', 'fener', 'pusula'];
// Sadece kelime: Roblox filtresi sayıları ### yapabiliyor.
const makeCode = () => Array.from({ length: 6 }, () => WORDS[randomInt(WORDS.length)]).join(' ');
// Boşluk, satır sonu, görünmez karakter ve büyük/küçük harf farklarını yok sayar
const normalize = (s) => (s || '').normalize('NFKD').toLowerCase().replace(/ı/g, 'i').replace(/[^a-z]/g, '');

const checkButton = () => [row(btn('verify:check', 'Kontrol Et', ButtonStyle.Primary, '🔍'))];

module.exports = {
  data: new SlashCommandBuilder().setName('dogrulama-kur').setDescription('Doğrulama panelini bu kanala gönderir')
    .setDefaultMemberPermissions(P.Administrator),
  async execute(i) {
    await i.channel.send({
      embeds: [embed('Roblox Doğrulama', 'Sunucuya erişmek için **Doğrula** butonuna bas.')],
      components: [row(btn('verify:start', 'Doğrula', ButtonStyle.Success, '✅'))],
    });
    await reply(i, 'Panel gönderildi.');
  },
  components: {
    async verify(i, [action]) {
      const key = `${i.guildId}:${i.user.id}`;
      if (action === 'start') {
        if (i.member.roles.cache.has(roles.verified)) return reply(i, 'Zaten doğrulanmışsın.');
        return i.showModal(modal('verify:name', 'Roblox Doğrulama', [['name', 'Roblox kullanıcı adın', { max: 20 }]]));
      }
      await i.deferReply({ flags: EPH });
      if (action === 'name') {
        const user = await roblox.findUser(i.fields.getTextInputValue('name').trim());
        if (!user) return reply(i, '❌ Bu isimde bir Roblox oyuncusu bulunamadı.');
        const code = makeCode();
        pending.set(key, { robloxId: user.id, name: user.name, code, expires: Date.now() + 600_000 });
        return i.editReply({
          content: `**${user.name}** için kodun:\n\`\`\`${code}\`\`\`\nBu kodu kopyala, Roblox profilinin **Hakkında** kısmına yapıştır, kaydet ve **Kontrol Et** butonuna bas. (10 dakika geçerli)`,
          components: checkButton(),
        });
      }
      const p = pending.get(key);
      if (!p || p.expires < Date.now()) return reply(i, 'Kodun süresi dolmuş, **Doğrula** butonundan tekrar başla.');
      const profile = await roblox.getProfile(p.robloxId);
      if (!normalize(profile.description).includes(normalize(p.code))) {
        console.log('[verify] beklenen:', p.code, '| profilde:', JSON.stringify(profile.description));
        const seen = (profile.description || '(boş)').replace(/`/g, '').slice(0, 300);
        return i.editReply({
          content: `❌ Kod henüz bulunamadı. Botun profilinde gördüğü yazı:\n\`\`\`${seen}\`\`\`\nKaydettiğinden emin ol, 1 dakika bekleyip tekrar dene.`,
          components: checkButton(),
        });
      }
      await i.member.roles.add(roles.verified);
      await i.member.roles.remove(roles.unverified).catch(() => {});
      await i.member.setNickname(p.name).catch(() => {});
      pending.delete(key);
      return reply(i, `✅ Doğrulandın: **${p.name}**. Kodu profilinden silebilirsin.`);
    },
  },
};