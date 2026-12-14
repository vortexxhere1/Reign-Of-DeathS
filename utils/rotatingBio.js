const { PresenceUpdateStatus } = require('discord.js');

function startRotatingBio(client, options = {}) {
  const intervalMs = options.intervalMs ?? 15_000;
  const guildId = options.guildId ?? process.env.BIO_GUILD_ID ?? process.env.GUILD_ID;

  let step = 0;
  let timer = null;

  async function getGuildStats() {
    if (!guildId) {
      const totalMembers = client.guilds.cache.reduce((acc, g) => acc + (g.memberCount || 0), 0);
      return { online: null, total: totalMembers };
    }

    const guild = client.guilds.cache.get(guildId) || (await client.guilds.fetch(guildId).catch(() => null));
    if (!guild) {
      return { online: null, total: 0 };
    }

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
    };
  }

  async function updateBio() {
    if (!client.application) return;

    const stats = await getGuildStats();
    const liveLine =
      typeof stats.online === 'number'
        ? `Aktif: ${stats.online} | Toplam: ${stats.total}`
        : `Toplam Üye: ${stats.total}`;

    const slides = [
      `By, VortexxHere\n${liveLine}`,
      `Reign Of Death\n${liveLine}`,
      `By, VortexxHere • Reign Of Death\n${liveLine}`,
    ];

    const description = slides[step % slides.length].slice(0, 190);
    step++;

    await client.application.edit({ description }).catch((err) => {
      if (err.code !== 50035) {
        console.error('[bio:update]', err.message);
      }
    });
  }

  const startDelay = setTimeout(updateBio, 3_000);
  timer = setInterval(updateBio, intervalMs);

  return () => {
    clearTimeout(startDelay);
    if (timer) clearInterval(timer);
  };
}

module.exports = { startRotatingBio };