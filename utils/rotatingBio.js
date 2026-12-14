const { PresenceUpdateStatus } = require('discord.js');

function startRotatingBio(client, options = {}) {
  const intervalMs = options.intervalMs ?? 15_000;
  const guildId = options.guildId ?? process.env.BIO_GUILD_ID;

  let step = 0;
  let timer = null;

  async function getGuildStats() {
    if (!guildId) {
      const totalMembers = client.guilds.cache.reduce((acc, g) => acc + (g.memberCount || 0), 0);
      return { online: null, total: totalMembers, label: 'Tüm Sunucular' };
    }

    const guild = client.guilds.cache.get(guildId) || (await client.guilds.fetch(guildId).catch(() => null));
    if (!guild) {
      return { online: null, total: 0, label: 'Sunucu Bulunamadı' };
    }

    // Aktif üyeleri saymak için GuildPresences intent'i gereklidir
    const onlineCount = guild.presences?.cache
      ? guild.presences.cache.filter(
          (p) =>
            p.user &&
            !p.user.bot &&
            [PresenceUpdateStatus.Online, PresenceUpdateStatus.Idle, PresenceUpdateStatus.DoNotDisturb].includes(
              p.status
            )
        ).size
      : null;

    return {
      online: onlineCount,
      total: guild.memberCount,
      label: guild.name,
    };
  }

  async function updateBio() {
    if (!client.application) return;

    const stats = await getGuildStats();
    const activeText =
      typeof stats.online === 'number'
        ? `🟢 Aktif: ${stats.online} | 👥 Toplam Üye: ${stats.total}`
        : `👥 Toplam Üye: ${stats.total}`;

    const slides = [
      `By, VortexxHere\n${activeText}`,
      `Reign Of Death\n${activeText}`,
      `By, VortexxHere • Reign Of Death\n${activeText}`,
    ];

    const description = slides[step % slides.length].slice(0, 190); // Discord bot biyografi sınırı
    step++;

    await client.application.edit({ description }).catch((err) => {
      if (err.code !== 50035) {
        console.error('[bio:update]', err.message);
      }
    });
  }

  // Bot hazır olduktan kısa süre sonra başlat
  setTimeout(updateBio, 3_000);
  timer = setInterval(updateBio, intervalMs);

  return () => {
    if (timer) clearInterval(timer);
  };
}

module.exports = { startRotatingBio };