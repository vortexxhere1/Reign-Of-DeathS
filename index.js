require('dotenv').config();
require('./utils/keepAlive');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { Client, Collection, GatewayIntentBits: I, Partials, Options } = require('discord.js');

const client = new Client({
  intents: [
    I.Guilds,
    I.GuildMembers,
    I.GuildMessages,
    I.MessageContent,
    I.GuildVoiceStates,
    I.GuildModeration,
    I.GuildInvites,
  ],
  partials: [Partials.Message, Partials.Channel, Partials.GuildMember],
  allowedMentions: { parse: ['users'] }, // @everyone / rol etiketi kapalı
  makeCache: Options.cacheWithLimits({
    ...Options.DefaultMakeCacheSettings,
    MessageManager: 20, // kanal başına en fazla 20 mesaj cache'ler
    ReactionManager: 0,
    PresenceManager: 0,
    GuildScheduledEventManager: 0,
    StageInstanceManager: 0,
    StickerManager: 0,
  }),
  sweepers: {
    ...Options.DefaultSweeperSettings,
    messages: { interval: 1800, lifetime: 1800 }, // 30 dakikada bir eski mesajları temizle
  },
});

client.commands = new Collection();
client.components = new Collection();

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : e.name.endsWith('.js') ? [path.join(dir, e.name)] : []
  );

// Yeni komut eklemek için commands/ altına dosya koymak yeterli.
for (const file of walk(path.join(__dirname, 'commands'))) {
  const mod = require(file);
  for (const cmd of mod.commands ?? [mod]) client.commands.set(cmd.data.name, cmd);
  for (const [prefix, fn] of Object.entries(mod.components ?? {})) client.components.set(prefix, fn);
}

for (const file of walk(path.join(__dirname, 'events'))) {
  for (const ev of [require(file)].flat()) {
    client[ev.once ? 'once' : 'on'](ev.name, (...args) =>
      Promise.resolve(ev.execute(...args)).catch((e) => console.error(`[${ev.name}]`, e))
    );
  }
}

process.on('unhandledRejection', (e) => console.error('[unhandled]', e));

(async () => {
  for (const key of ['DISCORD_TOKEN', 'MONGODB_URI']) {
    if (!process.env[key]) throw new Error(`.env içinde ${key} eksik`);
  }
  await mongoose.connect(process.env.MONGODB_URI);
  await client.login(process.env.DISCORD_TOKEN);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});