const { Events } = require('discord.js');
const Guild = require('../database/Guild');
const TempChannel = require('../database/TempChannel');
const voice = require('../utils/voiceManager');
const { addXp } = require('../utils/xp');
const { startRotatingBio } = require('../utils/rotatingBio');

module.exports = {
  name: Events.ClientReady,
  once: true,
  async execute(client) {
    const body = client.commands.map((c) => c.data.toJSON());
    // Eski komutları temizleyip sadece bu botun komutlarını kaydeder
    if (process.env.GUILD_ID) {
      await client.application.commands.set([]); // eski global komutları siler
      await client.application.commands.set(body, process.env.GUILD_ID);
    } else {
      for (const guild of client.guilds.cache.values()) await guild.commands.set([]);
      await client.application.commands.set(body);
    }
    console.log(`${client.user.tag} hazır — ${body.length} komut yüklendi.`);

    for (const guild of client.guilds.cache.values()) {
      await voice.restore(guild).catch((e) => console.error('[ses]', e.message));
      const invites = await guild.invites.fetch().catch(() => null);
      if (invites) {
        await Guild.updateOne(
          { guildId: guild.id },
          { invites: Object.fromEntries(invites.map((v) => [v.code, v.uses])) },
          { upsert: true }
        );
      }
    }

    // Bot kapalıyken boşalan geçici odaları temizle
    for (const record of await TempChannel.find()) {
      const ch = await client.channels.fetch(record.channelId).catch(() => null);
      if (!ch || !ch.members.size) {
        await ch?.delete().catch(() => {});
        await record.deleteOne().catch(() => {});
      }
    }

    // 15 saniyede bir bot biyografisini güncelle
    startRotatingBio(client, {
      intervalMs: 15_000,
      guildId: process.env.BIO_GUILD_ID || process.env.GUILD_ID,
    });

    // Ses XP: dakikada 1.5
    setInterval(async () => {
      for (const guild of client.guilds.cache.values()) {
        for (const state of guild.voiceStates.cache.values()) {
          const m = state.member;
          if (!state.channelId || !m || m.user.bot || state.deaf || state.channelId === guild.afkChannelId) continue;
          await addXp(m, 1.5, { voiceMinutes: 1 }).catch((e) => console.error('[sesxp]', e.message));
        }
      }
    }, 60_000);
  },
};