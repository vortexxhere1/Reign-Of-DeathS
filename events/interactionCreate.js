const { Events } = require('discord.js');
const { reply } = require('../utils/ui');

module.exports = {
  name: Events.InteractionCreate,
  async execute(i) {
    if (!i.inGuild()) return;
    try {
      if (i.isChatInputCommand()) {
        await i.client.commands.get(i.commandName)?.execute(i);
      } else if (i.customId) {
        // customId: önek:işlem:argüman (oyun butonları kendi collector'larında)
        const [prefix, ...args] = i.customId.split(':');
        await i.client.components.get(prefix)?.(i, args);
      }
    } catch (e) {
      console.error(`[${i.commandName ?? i.customId}]`, e);
      await reply(i, '⚠️ Bir hata oluştu. Botun yetkilerini ve rol sıralamasını kontrol et.').catch(() => {});
    }
  },
};