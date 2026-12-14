const { ActivityType, PresenceUpdateStatus } = require('discord.js');

function startRotatingBio(client, options = {}) {
  const intervalMs = options.intervalMs ?? 15_000;
  const guildId = options.guildId ?? process.env.BIO_GUILD_ID ?? process.env.GUILD_ID;

  let step = 0;
  let timer = null;

  async function getGuildStats() {
    if (!guildId) {
      const total = client.guilds.cache.reduce((acc, g) => acc + (g.memberCount || 0), 0);
      return { online: 0, total };
    }

    const guild = client.guilds.cache.get(guildId) || (await client.guilds.fetch(guildId).catch(() => null));
    if (!guild) {
      return { online: 0, total: 0 };
    }

    const online = guild.presences?.cache
      ? guild.presences.cache.filter(
          (p) =>
            p.user &&
            !p.user.bot &&
            [PresenceUpdateStatus.Online, PresenceUpdateStatus.Idle, PresenceUpdateStatus.DoNotDisturb].includes(
              p.status
            )
        ).size
      : 0;

    return {
      online,
      total: guild.memberCount || 0,
    };
  }

  async function updateStatus() {
    if (!client.user) return;

    const stats = await getGuildStats();

    const texts = [
      'By, VortexxHere',
      'Reign Of Death',
      `Çevrim İçi Üyeler:${stats.online} Toplam Üye:${stats.total}`,
    ];

    const currentText = texts[step % texts.length].slice(0, 128);
    step++;

    client.user.setPresence({
      activities: [
        {
          name: currentText,
          type: ActivityType.Custom,
          state: currentText,
        },
      ],
    });
  }

  const startDelay = setTimeout(updateStatus, 2_000);
  timer = setInterval(updateStatus, intervalMs);

  return () => {
    clearTimeout(startDelay);
    if (timer) clearInterval(timer);
  };
}

module.exports = { startRotatingBio };