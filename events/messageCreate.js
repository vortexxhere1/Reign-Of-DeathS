const { Events } = require('discord.js');
const Guild = require('../database/Guild');
const { addXp } = require('../utils/xp');

const cooldown = new Map();
const tr = (s) => s.trim().toLocaleLowerCase('tr');

async function wordGame(message, cfg) {
  const word = tr(message.content);
  if (!/^\p{L}{2,}$/u.test(word)) return;
  const warn = async (text) => {
    await message.react('❌').catch(() => {});
    const m = await message.reply(text);
    setTimeout(() => m.delete().catch(() => {}), 5000);
  };
  if (cfg.lastWordUser === message.author.id) return warn('Üst üste iki kelime yazamazsın.');
  if (cfg.lastWord) {
    const need = cfg.lastWord.replace(/ğ+$/u, '').slice(-1); // Türkçede ğ ile kelime başlamaz
    if (!word.startsWith(need)) return warn(`Kelime **${need.toLocaleUpperCase('tr')}** harfiyle başlamalı.`);
  }
  if (cfg.usedWords.includes(word)) return warn('Bu kelime zaten kullanıldı.');
  await Guild.updateOne({ guildId: cfg.guildId }, { lastWord: word, lastWordUser: message.author.id, $push: { usedWords: { $each: [word], $slice: -500 } } });
  await message.react('✅').catch(() => {});
}

module.exports = {
  name: Events.MessageCreate,
  async execute(message) {
    if (!message.guild || message.author.bot || !message.member) return;
    const cfg = await Guild.get(message.guild.id);
    if (cfg.wordChannel === message.channelId) await wordGame(message, cfg);

    const auto = cfg.autoReplies.find((a) => a.trigger === tr(message.content));
    if (auto) await message.channel.send(auto.mention ? `${auto.reply} ${message.author}` : auto.reply);

    const key = `${message.guild.id}:${message.author.id}`;
    if (Date.now() - (cooldown.get(key) ?? 0) < 4000) return;
    cooldown.set(key, Date.now());
    await addXp(message.member, 4, { messages: 1 });
  },
};
